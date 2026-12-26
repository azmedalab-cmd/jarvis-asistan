import type { Wish } from "./atolye/words";
import type { StageWish } from "./core/stage";
import type { Camera } from "./camera/camera";
import { Brain, type Reply, type Source } from "./core/brain";
import { ClaudeError } from "./core/claude";
import { L, answersNow, runLocal, unclear, misheard, understands } from "./core/local";
import { expectedWords, type Hearing } from "./core/repair";
import { matchRoutine, speechHints } from "./core/routines";
import { isReminder, ringing } from "./core/reminders";
import { deedText } from "./core/diary";
import { arrange, resolveScreen } from "./core/screens";
import { isQuestion } from "./core/facts";
import { alike, hintsAtName, nameHeard, withoutMisheardName } from "./core/sound";
import { startMode } from "./core/session";
import { manyWishes } from "./core/split";
import { LANG_PROFILES, type Store } from "./core/store";
import { SentenceSplitter, afterWakeWord, fold, isNoise, mend, namesOf, plainly, withoutName } from "./core/text";
import { tidyHeard } from "./core/hear";
import { newTalk, YES } from "./core/talk";
import type { ToolContext } from "./core/tools";
import type { Routine, ScreenInfo } from "./core/types";
import type { Platform } from "./platform";
import { BrowserListener, MicError, WhisperEngine, WhisperListener, localModel, type Again, type Listener, type Who } from "./voice/listener";
import { Speaker, readyPhrase } from "./voice/speaker";
import { isStranger, type Heard } from "./voice/who";
import { t } from "./i18n";

/** off: mikrofon kapalı · lost: mikrofona ulaşılamıyor, yeniden deneniyor · waiting: adını bekliyor · hearing: komut bekliyor */
export type Phase = "off" | "lost" | "waiting" | "hearing" | "thinking" | "speaking";

export interface AssistantUi {
  phase(phase: Phase): void;
  user(text: string): void;
  delta(text: string): void;
  done(reply: Reply | null): void;
  info(text: string): void;
  error(text: string, kind?: string): void;
  /** `lines`: sorunun altında gösterilecek ayrıntı, ör. taşınacak dosyalar */
  confirm(question: string, lines?: string[]): Promise<boolean>;
  mode?(routine: Routine, step?: number, ok?: boolean): void;
  /** "Sesimi öğren" dendi: ayarlarda öğrenme başlasın. */
  teachVoice?(): void;
  /** Sayaç çaldı. */
  alarm?(): void;
}

/** Atölye'ye söylenenler (`main.ts` bağlar) */
export interface Studio {
  /** Sözün Atölye'deki işleri; ilgisi yoksa `null`. `sure` değilse önce sorulur. */
  read(text: string): { wishes: StudioWish[]; sure: boolean } | null;
  run(wishes: StudioWish[]): Promise<void>;
  /** "Bunu kim yaptı?" sorusunda "bunu" yerine ekrandaki modelin adını koyar. */
  about(text: string): string;
  /** Süren anlatımı bırakır. `stop`: kullanıcı "dur" dedi; spor da ara verir. */
  hush(stop?: boolean): void;
}
/** `stage`: spor, oyun ve duruş sözleri (`core/stage.ts`) */
/** `fit`: "GTA V bende çalışır mı" (`core/fit.ts`) */
export type StudioWish = Wish | { do: "stage"; stage: StageWish } | { do: "fit"; game: string };

const RETRY_MS = 5000;
/** Kendiliğinden yapılan öneri bu kadar geçerlidir (ms). */
const OFFER_MS = 90_000;
/** Kullanılmayan ses modeli bu kadar sonra bellekten çıkar (ms). */
export const UNUSED_MS = 3 * 60_000;
/** Sözün bittiği haberi gelmezse (kısa bir gürültüyse) bu kadar sonra konuşma bitmiş sayılır (ms). */
const TALK_MS = 5000;
const NAME_LIKE = 0.78;
/** "Başka bir ses duydum" haberi en çok bu sıklıkta yazılır (ms); televizyon açıkken ekran dolmasın. */
const STRANGER_MS = 10 * 60_000;
/** Meşgulken söylenen söz bundan eskiyse artık cevaplanmaz. */
const WAITING_MS = 30_000;
/** Kapalıyken süresi dolan sayaç, bu kadar geçmediyse açılınca yine de söylenir. */
const LATE_MS = 12 * 3_600_000;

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
  private nextTimer?: ReturnType<typeof setTimeout>;
  private apps: string[] = [];
  private talkState = newTalk();
  micLevel = 0;
  private talkingUntil = 0;
  /** Kullanıcı şu an Velmor'a bir şey söylüyor; oyun ve spor sesleri susar. */
  get userTalking(): boolean {
    return Date.now() < this.talkingUntil && this.phase() === "hearing";
  }
  /** Yalnızca masaüstünde */
  camera?: Camera;
  studio?: Studio;

  constructor(
    private store: Store,
    private platform: Platform,
    private ui: AssistantUi,
  ) {
    this.speaker = new Speaker(() => store.state.settings, {
      onStart: () => this.update(),
      onAudible: () => this.listener?.setMuted(true),
      onIdle: () => this.afterSpeech(),
      onNote: (m) => ui.info(m),
      onError: (m) => ui.error(m),
    });
    const tools: ToolContext = {
      store,
      act: async (a) => {
        if (a.type === "camera") {
          if (!this.camera) return { ok: false, message: t("Kamera yalnızca bilgisayardaki uygulamada çalışır.") };
          if (a.value === "hands_on" || a.value === "hands_off") store.patchSettings({ handControl: a.value === "hands_on" });
          return this.camera.act(a.value);
        }
        if ("screen" in a && a.screen) await this.loadScreens();
        const known = resolveScreen(a, this.screens);
        if (typeof known === "string") return { ok: false, message: known };
        const result = await platform.act(known);
        if (a.type === "mouse_light" && result.ok) store.setLight(a.value);
        if (result.ok && !/^(?:snapshot|status|device_state|restore_devices|undo)$/.test(a.type)) store.deed(deedText(result.message));
        return result;
      },
      get: (url) => platform.get(url),
      confirm: async (q, lines) => {
        await platform.show();
        return ui.confirm(q, lines);
      },
      say: (t) => this.say(t, [], !!this.tools.desk?.secret),
      teachVoice: () => ui.teachVoice?.(),
      sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
      showMode: (routine, step, ok) => ui.mode?.(routine, step, ok),
      events: platform.events,
      upkeep: platform.upkeep,
      files: platform.files,
      windows: platform.windows,
      settings: platform.settings,
      desk: {},
      clipboard: platform.clipboard,
      pilot: platform.pilot,
      readScreen: platform.readScreen,
      readPaper: platform.readScreen && (async (open) => (this.camera ? this.camera.paper(open) : null)),
    };
    this.brain = new Brain({ store, tools, stream: (p, t, s) => platform.stream(p, t, s), appNames: () => this.apps, screens: () => this.screens });
    this.tools = tools;
    let sent = "";
    let lang = store.state.settings.lang;
    this.watchTimers();
    store.onChange(() => {
      this.watchTimers();
      this.speaker.applySettings();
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

  private loading?: Promise<string[]>;

  /** Açılışta ve ilk komutta aynı anda istenirse Windows'a bir kez sorulur. */
  loadApps(): Promise<string[]> {
    return (this.loading ??= this.readApps().finally(() => (this.loading = undefined)));
  }

  private async readApps(): Promise<string[]> {
    const first = !this.apps.length;
    this.apps = await this.platform.appNames().catch(() => []);
    // Windows yardımcısının ilk okuması birkaç saniye sürer; bunu ilk mod beklemesin.
    if (first && this.platform.kind === "desktop") void this.platform.act({ type: "snapshot" }).catch(() => {});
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

  /** Cevap beklenen soru; kamera, baş sallamayı buna cevap sayar. */
  get question(): object | undefined {
    return this.busy ? undefined : this.talkState.offer;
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

  /** Şu an dinlenen mikrofonun adı */
  get micName(): string {
    return this.listener?.device ?? "";
  }

  private retry?: ReturnType<typeof setTimeout>;
  /** Mikrofon bir süre kapalı kalınca ses tanıma bellekten çıkar. */
  private unused?: ReturnType<typeof setTimeout>;

  /** Kullanıcı kapatana kadar dinler: mikrofon kopar ya da bilgisayar uyursa kendiliğinden yeniden bağlanır. */
  async startListening(onProgress: (ratio: number) => void = () => {}): Promise<void> {
    clearTimeout(this.retry);
    this.retry = undefined;
    clearTimeout(this.unused);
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

  /** Süren açılış. Mikrofon düğmesine açılışta da basılabilir: ikinci mikrofon açılırsa her söz iki kez duyulup bozulur. */
  private opening?: Promise<void> | undefined;

  private openMic(onProgress: (ratio: number) => void): Promise<void> {
    if (this.listening) return Promise.resolve();
    if (this.opening) return this.opening;
    const mine: Promise<void> = this.connectMic(onProgress, () => this.opening === mine).finally(() => {
      if (this.opening === mine) this.opening = undefined;
    });
    return (this.opening = mine);
  }

  /** `current`: bu açılış hâlâ isteniyor mu; beklerken dinleme kapatılmış olabilir. */
  private async connectMic(onProgress: (ratio: number) => void, current: () => boolean): Promise<void> {
    const s = this.store.state.settings;
    const { lang } = s;
    const events = {
      onText: (t: string, again: Again, who?: Who) => {
        this.talkingUntil = 0;
        void this.heard(t, again, who);
      },
      onSpeech: () => {
        this.talkingUntil = Date.now() + TALK_MS;
        // Komut penceresi, kullanıcı konuşurken kapanmasın.
        if (this.phase() === "hearing" && s.wakeWord) this.openHearing(12_000, false);
      },
      onLevel: (l: number) => (this.micLevel = l),
      onError: (m: string) => this.ui.error(m),
      onLost: (m: string, again: boolean) => {
        this.closeMic();
        if (again) this.scheduleRetry();
        else this.update();
        this.ui.error(again ? t`${m} Yeniden deniyorum.` : m);
      },
    };
    let listener: Listener;
    if (s.sttEngine === "browser") {
      listener = new BrowserListener(events);
    } else {
      await this.whisper.load(localModel(s), onProgress);
      if (!current()) return;
      listener = new WhisperListener(this.whisper, s.inputDevice, events);
    }
    listener.setLanguage(LANG_PROFILES[s.lang]);
    listener.setHints?.(this.hints());
    await listener.start();
    if (!current()) return listener.stop();
    this.listener = listener;
    this.listening = true;
    if (this.speaker.audible) listener.setMuted(true);
    // Kişi tanıma ilk sözden önce hazır olsun, o söz bekletilmesin.
    if (s.onlyMe && this.store.state.voice && s.sttEngine !== "browser") void this.whisper.loadWho(() => {}).catch(() => {});
    this.update();
    // Model yüklenirken dil değiştiyse yanlış model açılmıştır.
    if (this.store.state.settings.lang !== lang) await this.restartListening();
  }

  stopListening(): void {
    clearTimeout(this.retry);
    this.retry = undefined;
    this.closeMic();
    clearTimeout(this.unused);
    this.unused = setTimeout(() => this.isListening || this.whisper.unload(), UNUSED_MS);
    this.update();
  }

  private closeMic(): void {
    this.opening = undefined;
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
    // Düğmeye basan bilgisayarın başındadır: sesi tanınmasa da (hastayken, uzaktan) dinlenir.
    this.trustedUntil = this.hearingUntil;
  }

  /** `asked`: süreyi Velmor ya da kullanıcı açtı; değilse yalnızca konuşma sürdüğü için uzuyordur. */
  private openHearing(ms: number, asked = true): void {
    this.hearingUntil = Date.now() + ms;
    if (asked) this.askedUntil = this.hearingUntil;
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
      this.answerWaiting();
      this.update();
    }, 250);
    this.update();
  }

  private waiting?: { raw: string; again: Again; at: number } | undefined;

  private answerWaiting(): void {
    const { waiting } = this;
    if (!waiting || this.busy) return;
    this.waiting = undefined;
    if (!this.listening || Date.now() - waiting.at > WAITING_MS) return;
    this.openHearing(1_000);
    void this.heard(waiting.raw, waiting.again);
  }

  // ---- Kim konuşuyor ----

  /** Ses öğretilirken duyulanlar komut sayılmaz, buraya verilir. */
  lesson?: ((text: string, heard: Heard | null) => void) | undefined;
  private askedUntil = 0;
  private trustedUntil = 0;
  private toldStranger = -Infinity;

  /** Yalnızca kullanıcıya cevap verilecekse ve söyleyen kesin olarak başkasıysa `true` */
  private async stranger(who?: Who): Promise<boolean> {
    const { voice, settings } = this.store.state;
    if (!settings.onlyMe || !voice || !who || Date.now() < this.trustedUntil) return false;
    const heard = await who().catch(() => null);
    if (!heard || !isStranger(voice, heard)) return false;
    // Televizyon konuştukça dinleme süresi uzayıp gitmesin.
    this.hearingUntil = Math.min(this.hearingUntil, this.askedUntil);
    this.update();
    if (performance.now() - this.toldStranger > STRANGER_MS) {
      this.toldStranger = performance.now();
      this.ui.info(t("Başka bir ses duydum, cevap vermedim. Siz söylediyseniz mikrofona dokunup yeniden söyleyin."));
    }
    return true;
  }

  /** Adı andıran ama tutmayan söz ("Vermez müziği kapat"): aynı sese adı bekleyerek bir daha bakılır. Bunu yalnızca Türkçe model yapabilir. */
  private async nameAgain(text: string, again: Again): Promise<string | null> {
    const { lang, assistantName } = this.store.state.settings;
    if (lang !== "tr" || !hintsAtName(text, assistantName)) return null;
    const found = nameHeard(await again(namesOf(assistantName)).catch(() => []), assistantName);
    return found === null ? null : afterWakeWord(found, assistantName);
  }

  private async heard(raw: string, again: Again, who?: Who): Promise<void> {
    const text = raw.trim();
    const s = this.store.state.settings;
    if (this.lesson) return void (text && this.lesson(text, (await who?.(true).catch(() => null)) ?? null));
    if (isNoise(text) || this.speaker.audible) return;
    let command = afterWakeWord(text, s.assistantName);
    if (this.busy) {
      if (STOP_WORDS.has(fold(command ?? text))) this.interrupt(true);
      // Meşgulken söylenen kaybolmaz: iş bitince son söz cevaplanır. Ad bekleniyorsa yalnızca Velmor'a söylenen.
      else if ((command !== null || !s.wakeWord) && !(await this.stranger(who))) {
        this.waiting = { raw: command ?? text, again, at: Date.now() };
        // Ses incelenirken iş bitmiş olabilir.
        this.answerWaiting();
      }
      return;
    }
    if (command === null && this.phase() !== "hearing") {
      command = await this.nameAgain(text, again);
      if (command === null || this.busy || this.speaker.audible) return;
    }
    if (await this.stranger(who)) return;
    // Zaten dinlerken tek başına söylenen "Şerbis" de addır; adını beklerken bu kadar gevşek davranılmaz.
    const called = command === null && !/\s/.test(text) && alike(text, s.assistantName) >= NAME_LIKE;
    if (command === "" || called) {
      this.say(readyPhrase(s));
      if (!s.speakReplies) this.openHearing(12_000);
      return;
    }
    if (s.lang !== "tr") return this.submit(command ?? text);
    const others = async (): Promise<Hearing[]> => {
      const list = await again(expectedWords(this.store.state, this.apps)).catch(() => []);
      return list.map((h) => ({ ...h, text: withoutMisheardName(withoutName(h.text, s.assistantName), s.assistantName) })).filter((h) => h.text);
    };
    await this.submit(tidyHeard(command ?? withoutMisheardName(text, s.assistantName), this.apps), others);
  }

  // ---- Komut ----

  interrupt(stop = false): void {
    this.waiting = undefined;
    this.studio?.hush(stop);
    this.platform.pilot?.halt();
    this.busy?.abort();
    this.speaker.stop();
    this.update();
  }

  say(text: string, sources: Source[] = [], secret = false): void {
    this.ui.delta(text);
    this.ui.done({ text, sources });
    this.store.log("assistant", text, secret);
    if (this.store.state.settings.speakReplies) this.speaker.speak(text);
  }

  /** Kendiliğinden bir öneri söyler; "evet" denince `command`, kullanıcı söylemiş gibi çalışır. */
  propose(text: string, command: string): void {
    const offer = (this.talkState.offer = { kind: "command", text: command });
    this.say(text);
    // Sorulmadan söylendi: kullanıcı orada olmayabilir. Çok sonra söylenen "evet" buna sayılmasın.
    setTimeout(() => this.talkState.offer === offer && (this.talkState.offer = undefined), OFFER_MS);
  }

  /** Modu başlatır ve yaptıklarını ekrana yazar. */
  private async start(routine: Routine): Promise<void> {
    const { done, failed } = await startMode(routine, this.tools);
    if (done.length) this.ui.info(`${routine.name}: ${done.filter((d) => !d.startsWith("söylendi")).join(" ") || "tamam"}`);
    if (failed.length) this.ui.error(failed.join(" "));
  }

  /** `others`: konuşulan söz anlaşılmazsa aynı sesin diğer yazılışları */
  async submit(raw: string, others?: () => Promise<Hearing[]>): Promise<void> {
    const s = this.store.state.settings;
    // Yazarken de "Velmor, ..." denebilir.
    const text = withoutName(raw, s.assistantName);
    if (!text) return;
    if (this.busy || this.speaker.active) this.interrupt();
    this.ui.user(text);

    if (STOP_WORDS.has(fold(text))) return this.studio?.hush(true);

    const abort = new AbortController();
    this.busy = abort;
    this.hearingUntil = 0;
    this.update();
    try {
      const { routines } = this.store.state;
      // "Oyun modunu başlat ve sesi 80 yap": ikisi de yapılsın diye bölünerek çalıştırılır.
      const routine = manyWishes(text, routines) ? undefined : matchRoutine(text, routines) ?? matchRoutine(plainly(mend(text)), routines);
      if (routine) {
        // Kayıtlı komutlar Claude'a gitmeden, internetsiz ve anında çalışır.
        this.store.log("user", text);
        return await this.start(routine);
      }
      const provider = await this.platform.hasKey();
      const connected = !!provider;
      if (await this.inStudio(text, connected)) return;
      await this.loadScreens();
      // Uygulama listesi açılışta geç gelir; "saat kaç" gibi ona ihtiyacı olmayan sözler beklemez.
      if (!this.apps.length && !(await answersNow(text, { tools: this.tools, apps: [], screens: this.screens, alone: !connected, talk: this.talkState }))) await this.loadApps();
      // Beklerken yeni bir söz geldiyse eskisi artık çalışmaz; yoksa ikisi birbirine karışır.
      if (abort.signal.aborted) return;
      const sources: Source[] = [];
      const desk = this.tools.desk!;
      desk.secret = false;
      const local = await runLocal(this.studio?.about(text) ?? text, {
        tools: this.tools,
        apps: this.apps,
        screens: this.screens,
        sources,
        alone: !connected,
        free: provider === "groq",
        talk: this.talkState,
        studio: this.studioLink(),
        others,
        onFix: (heard, say) => this.ui.info(t`“${heard}” sözünü “${say}” olarak anladım.`),
        start: (routine) => this.start(routine),
      });
      if (abort.signal.aborted) return;
      if (local === null && connected) {
        const limit = await this.think(text, abort.signal, provider === "groq");
        if (!limit) return;
        // Ücretsiz sınır doldu ya da bağlantı yok: anahtarsız Velmor cevaplar.
        this.ui.info(limit);
        const context = { tools: this.tools, apps: this.apps, screens: this.screens, sources, alone: true, talk: this.talkState, studio: this.studioLink(), start: (r: Routine) => this.start(r) };
        const own = await runLocal(text, context);
        if (!abort.signal.aborted && own !== "") this.say(own ?? this.cannot(text), sources, desk.secret);
        return;
      }
      this.store.log("user", text);
      // Boş cevap: mod kendi sözünü söyledi.
      if (local !== "") this.say(local ?? this.cannot(text), sources, desk.secret);
    } catch (e) {
      this.ui.error(e instanceof Error ? e.message : String(e));
    } finally {
      if (this.busy === abort) this.busy = undefined;
      if (!this.speaker.active) this.afterSpeech();
      this.update();
    }
  }

  /** Atölye'ye söylenen sözü orada yapar. */
  private async inStudio(text: string, connected: boolean): Promise<boolean> {
    const { offer } = this.talkState;
    // "Atölye'de göstereyim mi?" sorusuna "evet"
    const said = offer?.kind === "command" && !offer.heard && YES.test(fold(text)) ? offer.text : text;
    const seen = this.studio?.read(said);
    if (!seen) {
      this.studio?.hush();
      return false;
    }
    if (!seen.sure) {
      // "Notlarımı göster" gibi sözün başka bir karşılığı varsa Atölye'ye gidilmez; Claude bağlıysa o karar verir.
      const context = { tools: this.tools, apps: this.apps, screens: this.screens, alone: true, talk: this.talkState, studio: this.studioLink() };
      // "Geri topa" bir model adı değil, yanlış duyulmuş "geri topla"dır.
      if (connected || (await understands(text, context)) || (await misheard(text, context))) return false;
      const wish = seen.wishes[0]!;
      if (wish.do !== "show") return false;
      this.store.log("user", text);
      this.propose(t`“${wish.what}” için Atölye'de 3D model arayayım mı?`, `${wish.what} 3D modelini göster`);
      return true;
    }
    this.talkState.offer = undefined;
    this.store.log("user", text);
    this.runStudio(seen.wishes);
    return true;
  }

  /** Düzeltilmiş ya da bölünmüş söz de Atölye'de yapılabilsin. */
  private studioLink = () => ({ hears: (say: string) => !!this.studio?.read(say)?.sure, run: (say: string) => this.runStudio(this.studio!.read(say)!.wishes) });

  /** Arama sürerken yeni söz söylenebilsin diye beklenmez. */
  private runStudio(wishes: StudioWish[]): void {
    void this.studio!.run(wishes).catch((e) => this.ui.error(t`Ekran açılamadı: ${e instanceof Error ? e.message : e}`));
  }

  /** Claude bağlı değilken anlaşılmayan cümlenin cevabı: çıkmaz sokak değil, bir sonraki adım. */
  private cannot(text: string): string {
    const { lang, honorific } = this.store.state.settings;
    // Bilgi soruları internetten cevaplanır; bağlantı yokken "internette arayayım mı" demek anlamsızdır.
    if (lang === "tr" && globalThis.navigator?.onLine === false && isQuestion(text)) {
      return `${[t("Şu an internet bağlantısı yok, bunu bu yüzden öğrenemiyorum"), honorific].filter(Boolean).join(", ")}.`;
    }
    if (lang === "tr") return unclear(text, { tools: this.tools, apps: this.apps, alone: true, talk: this.talkState });
    const sorry = { de: "Das kann ich noch nicht", en: "I cannot do that yet" }[lang];
    const hint = { de: "Fragen Sie mich gern: Was kannst du?", en: "You may ask: what can you do?" }[lang];
    return `${[sorry, honorific].filter(Boolean).join(", ")}. ${hint}`;
  }

  /** `free`: ücretsiz sınıra takılınca hata göstermez, nedenini döndürür; söz anahtarsız cevaplanır. */
  private async think(text: string, signal: AbortSignal, free = false): Promise<string | undefined> {
    const speak = this.store.state.settings.speakReplies;
    const splitter = new SentenceSplitter();
    let started = false;
    const say = (sentences: string[]) => {
      if (speak && !signal.aborted) sentences.forEach((x) => this.speaker.speak(x));
    };
    try {
      const answer = this.brain.ask(
        text,
        (delta) => {
          if (signal.aborted) return;
          started = true;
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
      if (free && !started && !this.brain.acted && e instanceof ClaudeError && /^(rate|overloaded|network)$/.test(e.kind)) return e.message;
      this.speaker.stop();
      this.ui.error(e instanceof Error ? e.message : String(e), e instanceof ClaudeError ? e.kind : undefined);
    }
  }

  /** Sayaçlar kayıtta durur: Velmor kapanıp açılsa da sürer, listeden silinen çalmaz. */
  private watchTimers(): void {
    clearTimeout(this.nextTimer);
    const { timers } = this.store.state;
    if (!timers.length) return;
    // Bilgisayar uyursa bekleyen süre şaşar; bu yüzden ara ara saate bakılır.
    const wait = Math.min(30_000, Math.max(0, Math.min(...timers.map((t) => t.at)) - Date.now()));
    this.nextTimer = setTimeout(() => {
      const now = Date.now();
      const due = this.store.state.timers.filter((t) => t.at <= now);
      if (!due.length) return this.watchTimers();
      this.store.setTimers(this.store.state.timers.filter((t) => t.at > now));
      const told = ringing(due.filter(isReminder), now, this.store);
      if (told.again.length) this.store.setTimers([...this.store.state.timers, ...told.again]);
      if (told.say) {
        this.ui.alarm?.();
        const { honorific } = this.store.state.settings;
        const line = honorific ? `${honorific}, ${told.say.charAt(0).toLocaleLowerCase("tr")}${told.say.slice(1)}` : told.say;
        this.say(line.charAt(0).toLocaleUpperCase("tr") + line.slice(1));
      }
      if (told.briefing) void this.submit("sabah özeti");
      const fresh = due.filter((t) => !isReminder(t) && now - t.at < LATE_MS);
      if (!fresh.length) return;
      const { lang, honorific } = this.store.state.settings;
      const labels = fresh.map((t) => t.label).filter(Boolean);
      this.ui.alarm?.();
      this.say(`${[L[lang].up, honorific].filter(Boolean).join(", ")}${labels.length ? `: ${labels.join(", ")}` : ""}.`);
    }, wait);
  }
}
