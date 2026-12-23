import { Brain, type Reply } from "./core/brain";
import { ClaudeError } from "./core/claude";
import { matchRoutine, runRoutine } from "./core/routines";
import { LANG_PROFILES, type Store } from "./core/store";
import { SentenceSplitter, afterWakeWord, fold, isNoise } from "./core/text";
import type { ToolContext } from "./core/tools";
import type { Platform } from "./platform";
import { BrowserListener, WhisperEngine, WhisperListener, type Listener } from "./voice/listener";
import { Speaker } from "./voice/speaker";

/** off: mikrofon kapalı · waiting: adını bekliyor · hearing: komut bekliyor */
export type Phase = "off" | "waiting" | "hearing" | "thinking" | "speaking";

export interface AssistantUi {
  phase(phase: Phase): void;
  user(text: string): void;
  delta(text: string): void;
  done(reply: Reply | null): void;
  info(text: string): void;
  error(text: string, kind?: string): void;
  confirm(question: string): Promise<boolean>;
}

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
  micLevel = 0;

  constructor(
    private store: Store,
    private platform: Platform,
    private ui: AssistantUi,
  ) {
    this.speaker = new Speaker(() => store.state.settings, {
      onStart: () => {
        this.listener?.setMuted(true);
        this.update();
      },
      onIdle: () => this.afterSpeech(),
      onError: (m) => ui.error(m),
    });
    const tools: ToolContext = {
      store,
      act: (a) => platform.act(a),
      confirm: async (q) => {
        await platform.show();
        return ui.confirm(q);
      },
      say: (t) => this.say(t),
      setTimer: (seconds, label) => this.setTimer(seconds, label),
      sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
    };
    this.brain = new Brain({ store, tools, stream: (p, t, s) => platform.stream(p, t, s), appNames: () => this.apps });
    this.tools = tools;
  }
  private tools: ToolContext;

  async loadApps(): Promise<string[]> {
    this.apps = await this.platform.appNames().catch(() => []);
    return this.apps;
  }

  get isListening(): boolean {
    return this.listening;
  }

  phase(): Phase {
    if (this.busy) return "thinking";
    if (this.speaker.active) return "speaking";
    if (!this.listening) return "off";
    return !this.store.state.settings.wakeWord || Date.now() < this.hearingUntil ? "hearing" : "waiting";
  }

  private update(): void {
    this.ui.phase(this.phase());
  }

  // ---- Mikrofon ----

  async startListening(onProgress: (ratio: number) => void = () => {}): Promise<void> {
    if (this.listening) return;
    const s = this.store.state.settings;
    const events = {
      onText: (t: string) => void this.heard(t),
      onSpeech: () => {
        // Komut penceresi, kullanıcı konuşurken kapanmasın.
        if (this.phase() === "hearing" && s.wakeWord) this.openHearing(12_000);
      },
      onLevel: (l: number) => (this.micLevel = l),
      onError: (m: string) => {
        this.stopListening();
        this.ui.error(m);
      },
    };
    let listener: Listener;
    if (s.sttEngine === "browser") {
      listener = new BrowserListener(events);
    } else {
      await this.whisper.load(s.sttEngine, onProgress);
      listener = new WhisperListener(this.whisper, s.inputDevice, events);
    }
    listener.setLanguage(LANG_PROFILES[s.lang]);
    await listener.start();
    this.listener = listener;
    this.listening = true;
    if (this.speaker.active) listener.setMuted(true);
    this.update();
  }

  stopListening(): void {
    this.listener?.stop();
    this.listener = undefined;
    this.listening = false;
    this.hearingUntil = 0;
    this.update();
  }

  async restartListening(): Promise<void> {
    if (!this.listening) return;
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
    if (isNoise(text) || this.speaker.active) return;
    const command = afterWakeWord(text, s.assistantName);
    if (this.busy) {
      if (STOP_WORDS.has(fold(command ?? text))) this.interrupt();
      return;
    }
    if (command === null && this.phase() !== "hearing") return;
    if (command === "") {
      this.say(`${LANG_PROFILES[s.lang].ready}, ${s.honorific}.`);
      if (!s.speakReplies) this.openHearing(12_000);
      return;
    }
    await this.submit(command ?? text);
  }

  // ---- Komut ----

  interrupt(): void {
    this.busy?.abort();
    this.speaker.stop();
    this.update();
  }

  private say(text: string): void {
    this.ui.delta(text);
    this.ui.done({ text, sources: [] });
    this.store.log("assistant", text);
    if (this.store.state.settings.speakReplies) this.speaker.speak(text);
  }

  async submit(raw: string): Promise<void> {
    const s = this.store.state.settings;
    // Yazarken de "Jarvis, ..." denebilir.
    const text = afterWakeWord(raw, s.assistantName) || raw.trim();
    if (!text) return;
    if (this.busy || this.speaker.active) this.interrupt();
    this.ui.user(text);

    if (STOP_WORDS.has(fold(text))) return;

    const abort = new AbortController();
    this.busy = abort;
    this.hearingUntil = 0;
    this.update();
    try {
      const routine = matchRoutine(text, this.store.state.routines);
      if (routine) {
        // Kayıtlı komutlar Claude'a gitmeden, internetsiz ve anında çalışır.
        this.store.log("user", text);
        const { done, failed } = await runRoutine(routine, this.tools);
        if (done.length) this.ui.info(`${routine.name}: ${done.filter((d) => !d.startsWith("söylendi")).join(" ") || "tamam"}`);
        if (failed.length) this.ui.error(failed.join(" "));
        return;
      }
      await this.think(text, abort.signal);
    } finally {
      if (this.busy === abort) this.busy = undefined;
      if (!this.speaker.active) this.afterSpeech();
      this.update();
    }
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
      this.say(`${(s.honorific || " ")[0]!.toLocaleUpperCase(LANG_PROFILES[s.lang].locale)}${s.honorific.slice(1)}, ${label}`);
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
