import type { Camera } from "./camera/camera";
import { Brain, type Reply, type Source } from "./core/brain";
import { ClaudeError } from "./core/claude";
import { runLocal } from "./core/local";
import { matchRoutine, runRoutine, speechHints } from "./core/routines";
import { arrange, resolveScreen } from "./core/screens";
import { LANG_PROFILES, type Store } from "./core/store";
import { SentenceSplitter, afterWakeWord, fold, isNoise, mend, plainly, withoutName } from "./core/text";
import { tidyHeard } from "./core/hear";
import { newTalk } from "./core/talk";
import type { ToolContext } from "./core/tools";
import type { ScreenInfo } from "./core/types";
import type { Platform } from "./platform";
import { BrowserListener, MicError, WhisperEngine, WhisperListener, localModel, type Listener } from "./voice/listener";
import { Speaker, readyPhrase } from "./voice/speaker";

/** off: mikrofon kapalı · lost: mikrofona ulaşılamıyor, yeniden deneniyor · waiting: adını bekliyor · hearing: komut bekliyor */
export type Phase = "off" | "lost" | "waiting" | "hearing" | "thinking" | "speaking";

export interface AssistantUi {
  phase(phase: Phase): void;
  user(text: string): void;
  delta(text: string): void;
  done(reply: Reply | null): void;
  info(text: string): void;
  error(text: string, kind?: string): void;
  confirm(question: string): Promise<boolean>;
}

const RETRY_MS = 5000;

const STOP_WORDS = new Set(["dur", "sus", "iptal", "vazgec", "tamam dur", "stop", "stopp", "halt", "cancel", "quiet", "sei still"]);

export class Assistant {
  readonly whisper = new WhisperEngine();
  readonly speaker: Speaker;
  readonly brain: Brain;
  private listener?: Listener;
  private listening = false;
  private busy?: AbortController;
  private hearingUntil = 0;
  private hearingTimer?: ReturnType<typeof setTimeout>;
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private apps: string[] = [];
  private talkState = newTalk();
  micLevel = 0;
  /** Yalnızca masaüstünde */
  camera?: Camera;

  constructor(
    private store: Store,
    private platform: Platform,
    private ui: AssistantUi,
  ) {
    this.speaker = new Speaker(() => store.state.settings, {
      onStart: () => this.update(),
      onAudible: () => this.listener?.setMuted(true),
      onIdle: () => this.afterSpeech(),
      onError: (m) => ui.error(m),
    });
    const tools: ToolContext = {
      store,
      act: async (a) => {
        if (a.type === "camera") {
          if (!this.camera) return { ok: false, message: "Kamera yalnızca bilgisayardaki uygulamada çalışır." };
          if (a.value === "hands_on" || a.value === "hands_off") store.patchSettings({ handControl: a.value === "hands_on" });
          return this.camera.act(a.value);
        }
        if ("screen" in a && a.screen) await this.loadScreens();
        const known = resolveScreen(a, this.screens);
        return typeof known === "string" ? { ok: false, message: known } : platform.act(known);
      },
      get: (url) => platform.get(url),
      confirm: async (q) => {
        await platform.show();
        return ui.confirm(q);
      },
      say: (t) => this.say(t),
      setTimer: (seconds, label) => this.setTimer(seconds, label),
      sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
    };
    this.brain = new Brain({ store, tools, stream: (p, t, s) => platform.stream(p, t, s), appNames: () => this.apps, screens: () => this.screens });
    this.tools = tools;
    let sent = "";
    let lang = store.state.settings.lang;
    store.onChange(() => {
      // Dil konuşarak da değişebilir; her dilin ses tanıma modeli farklıdır.
      if (lang !== store.state.settings.lang) {
        lang = store.state.settings.lang;
        this.restartListening().catch((e) => ui.error(e instanceof Error ? e.message : String(e)));
      }
      const hints = this.hints();
      if (hints !== sent) this.listener?.setHints?.((sent = hints));
    });
  }

  private hints(): string {
    return speechHints(this.store.state.settings.assistantName, this.store.state.settings.lang);
  }
  private tools: ToolContext;

  async loadApps(): Promise<string[]> {
    this.apps = await this.platform.appNames().catch(() => []);
    return this.apps;
  }

  screens: ScreenInfo[] = [];

  /** Bağlı ekranları okur; yeni bir ekran takıldıysa numarasını kalıcı yapar. */
  async loadScreens(): Promise<ScreenInfo[]> {
    const saved = this.store.state.screens;
    this.screens = arrange(await this.platform.displays().catch(() => []), saved);
    if (this.screens.length !== saved.length || this.screens.some((s, i) => s.id !== saved[i]!.id)) this.store.setScreens(this.screens);
    return this.screens;
  }

  /** Kullanıcı açısından mikrofon açık mı; bağlantı kopup yeniden denenirken de açıktır. */
  get isListening(): boolean {
    return this.listening || this.retry !== undefined;
  }

  phase(): Phase {
    if (this.busy) return "thinking";
    if (this.speaker.active) return "speaking";
    if (!this.listening) return this.retry === undefined ? "off" : "lost";
    return !this.store.state.settings.wakeWord || Date.now() < this.hearingUntil ? "hearing" : "waiting";
  }

  private update(): void {
    this.ui.phase(this.phase());
  }

  // ---- Mikrofon ----

  private retry?: ReturnType<typeof setTimeout>;

  /** Kullanıcı kapatana kadar dinler: mikrofon kopar ya da bilgisayar uyursa kendiliğinden yeniden bağlanır. */
  async startListening(onProgress: (ratio: number) => void = () => {}): Promise<void> {
    clearTimeout(this.retry);
    this.retry = undefined;
    try {
      await this.openMic(onProgress);
    } catch (e) {
      if (e instanceof MicError && e.retry) this.scheduleRetry();
      throw e;
    }
  }

  private scheduleRetry(): void {
    this.retry = setTimeout(() => void this.startListening().catch(() => {}), RETRY_MS);
    this.update();
  }

  private async openMic(onProgress: (ratio: number) => void): Promise<void> {
    if (this.listening) return;
    const s = this.store.state.settings;
    const { lang } = s;
    const events = {
      onText: (t: string) => void this.heard(t),
      onSpeech: () => {
        // Komut penceresi, kullanıcı konuşurken kapanmasın.
        if (this.phase() === "hearing" && s.wakeWord) this.openHearing(12_000);
      },
      onLevel: (l: number) => (this.micLevel = l),
      onError: (m: string) => this.ui.error(m),
      onLost: (m: string, again: boolean) => {
        this.closeMic();
        if (again) this.scheduleRetry();
        else this.update();
        this.ui.error(again ? `${m} Yeniden deniyorum.` : m);
      },
    };
    let listener: Listener;
    if (s.sttEngine === "browser") {
      listener = new BrowserListener(events);
    } else {
      await this.whisper.load(localModel(s), onProgress);
      listener = new WhisperListener(this.whisper, s.inputDevice, events);
    }
    listener.setLanguage(LANG_PROFILES[s.lang]);
    listener.setHints?.(this.hints());
    await listener.start();
    this.listener = listener;
    this.listening = true;
    if (this.speaker.audible) listener.setMuted(true);
    this.update();
    // Model yüklenirken dil değiştiyse yanlış model açılmıştır.
    if (this.store.state.settings.lang !== lang) await this.restartListening();
  }

  stopListening(): void {
    clearTimeout(this.retry);
    this.retry = undefined;
    this.closeMic();
    this.update();
  }

  private closeMic(): void {
    this.listener?.stop();
    this.listener = undefined;
    this.listening = false;
    this.hearingUntil = 0;
  }

  async restartListening(): Promise<void> {
    if (!this.isListening) return;
    this.stopListening();
    await this.startListening();
  }

  /** Düğme ya da kısayol: ad söylemeden doğrudan dinle; konuşuyorsa sustur. */
  async talk(onProgress?: (ratio: number) => void): Promise<void> {
    if (this.busy || this.speaker.active) {
      this.interrupt();
    }
    if (!this.listening) await this.startListening(onProgress);
    this.openHearing(12_000);
  }

  private openHearing(ms: number): void {
    this.hearingUntil = Date.now() + ms;
    clearTimeout(this.hearingTimer);
    this.hearingTimer = setTimeout(() => this.update(), ms + 20);
    this.update();
  }

  private afterSpeech(): void {
    // Hoparlörde kalan son yankı mikrofona girmesin.
    setTimeout(() => {
      if (this.speaker.active) return;
      this.listener?.setMuted(false);
      const s = this.store.state.settings;
      if (this.listening && !this.busy && s.followUpSeconds > 0) this.openHearing(s.followUpSeconds * 1000);
      this.update();
    }, 250);
    this.update();
  }

  private async heard(raw: string): Promise<void> {
    const text = raw.trim();
    const s = this.store.state.settings;
    if (isNoise(text) || this.speaker.audible) return;
    const command = afterWakeWord(text, s.assistantName);
    if (this.busy) {
      if (STOP_WORDS.has(fold(command ?? text))) this.interrupt();
      return;
    }
    if (command === null && this.phase() !== "hearing") return;
    if (command === "") {
      this.say(readyPhrase(s));
      if (!s.speakReplies) this.openHearing(12_000);
      return;
    }
    await this.submit(s.lang === "tr" ? tidyHeard(command ?? text, this.apps) : (command ?? text));
  }

  // ---- Komut ----

  interrupt(): void {
    this.busy?.abort();
    this.speaker.stop();
    this.update();
  }

  say(text: string, sources: Source[] = []): void {
    this.ui.delta(text);
    this.ui.done({ text, sources });
    this.store.log("assistant", text);
    if (this.store.state.settings.speakReplies) this.speaker.speak(text);
  }

  async submit(raw: string): Promise<void> {
    const s = this.store.state.settings;
    // Yazarken de "Jarvis, ..." denebilir.
    const text = withoutName(raw, s.assistantName);
    if (!text) return;
    if (this.busy || this.speaker.active) this.interrupt();
    this.ui.user(text);

    if (STOP_WORDS.has(fold(text))) return;

    const abort = new AbortController();
    this.busy = abort;
    this.hearingUntil = 0;
    this.update();
    try {
      const { routines } = this.store.state;
      const routine = matchRoutine(text, routines) ?? matchRoutine(plainly(mend(text)), routines);
      if (routine) {
        // Kayıtlı komutlar Claude'a gitmeden, internetsiz ve anında çalışır.
        this.store.log("user", text);
        const { done, failed } = await runRoutine(routine, this.tools);
        if (done.length) this.ui.info(`${routine.name}: ${done.filter((d) => !d.startsWith("söylendi")).join(" ") || "tamam"}`);
        if (failed.length) this.ui.error(failed.join(" "));
        return;
      }
      const connected = await this.platform.hasKey();
      if (!this.apps.length) await this.loadApps();
      await this.loadScreens();
      // Beklerken yeni komut geldiyse eskisi sonradan çalışıp onu bozmasın.
      if (abort.signal.aborted) return;
      const sources: Source[] = [];
      const local = await runLocal(text, { tools: this.tools, apps: this.apps, screens: this.screens, sources, alone: !connected, talk: this.talkState });
      if (abort.signal.aborted) return;
      if (local === null && connected) return await this.think(text, abort.signal);
      this.store.log("user", text);
      this.say(local ?? this.cannot(text), sources);
    } catch (e) {
      this.ui.error(e instanceof Error ? e.message : String(e));
    } finally {
      if (this.busy === abort) this.busy = undefined;
      if (!this.speaker.active) this.afterSpeech();
      this.update();
    }
  }

  /** Claude bağlı değilken anlaşılmayan cümlenin cevabı: çıkmaz sokak değil, bir sonraki adım. */
  private cannot(text: string): string {
    const { lang, honorific } = this.store.state.settings;
    if (lang === "tr") this.talkState.offer = { kind: "search", query: this.talkState.asked ?? text };
    const sorry = { tr: "Bunu henüz bilmiyorum", de: "Das kann ich noch nicht", en: "I cannot do that yet" }[lang];
    const hint = { tr: "İnternette arayayım mı?", de: "Fragen Sie mich gern: Was kannst du?", en: "You may ask: what can you do?" }[lang];
    return `${[sorry, honorific].filter(Boolean).join(", ")}. ${hint}`;
  }

  private async think(text: string, signal: AbortSignal): Promise<void> {
    const speak = this.store.state.settings.speakReplies;
    const splitter = new SentenceSplitter();
    const say = (sentences: string[]) => {
      if (speak && !signal.aborted) sentences.forEach((x) => this.speaker.speak(x));
    };
    try {
      const answer = this.brain.ask(
        text,
        (delta) => {
          if (signal.aborted) return;
          this.ui.delta(delta);
          say(splitter.push(delta));
        },
        signal,
      );
      // ask() sistem metnini hemen oluşturur; bu soru "önceki konuşma" olarak ikinci kez eklenmesin diye sonra kaydedilir.
      this.store.log("user", text);
      const reply = await answer;
      say(splitter.flush());
      this.ui.done(reply);
      if (reply.text) this.store.log("assistant", reply.text);
    } catch (e) {
      this.ui.done(null);
      if (signal.aborted || (e instanceof ClaudeError && e.kind === "aborted")) return;
      this.speaker.stop();
      this.ui.error(e instanceof Error ? e.message : String(e), e instanceof ClaudeError ? e.kind : undefined);
    }
  }

  private setTimer(seconds: number, label: string): void {
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      const s = this.store.state.settings;
      chime();
      const said = s.honorific ? `${s.honorific}, ${label}` : label;
      this.say(said.charAt(0).toLocaleUpperCase(LANG_PROFILES[s.lang].locale) + said.slice(1));
    }, seconds * 1000);
    this.timers.add(timer);
  }
}

function chime(): void {
  const ctx = new AudioContext();
  [660, 880].forEach((f, i) => {
    const osc = new OscillatorNode(ctx, { frequency: f });
    const gain = new GainNode(ctx, { gain: 0 });
    osc.connect(gain).connect(ctx.destination);
    const t = ctx.currentTime + i * 0.18;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.18, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    osc.start(t);
    osc.stop(t + 0.55);
  });
  setTimeout(() => void ctx.close(), 1200);
}
