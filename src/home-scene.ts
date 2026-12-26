import type { Phase } from "./assistant";
import type { Pace } from "./core/activity";
import type { Persona } from "./core/persona";
import { $, h } from "./dom";
import type { Tone } from "./sahne/feelings";
import { createVelmor, type Feeling, type Mood, type Spot, type Theme, type Velmor } from "./sahne/velmor";

/** Bu kadar süre kimse seslenmez ve dokunmazsa göz uyur. */
const SLEEP_MS = 10 * 60_000;
/** Mahcup hâl bu kadar sürer; bu kadar geciken hata artık gösterilmez. */
const ERROR_MS = 4500;
const ERROR_LATE_MS = 20_000;
/** Aynı duygu bundan sık gelmez. Oyundaki sevinç, ana ekrana bu süre içinde dönülürse gösterilir. */
const FEEL_AGAIN_MS = 5 * 60_000;
/** Ses gücü ve bakış sahneye bu aralıkla verilir; ikisi de yokken hiç uyanılmaz. */
const FEED_MS = { voice: 33, gaze: 80 };
/** Bakış bu kadar kaymadıkça yeniden çizim istenmez. */
const GAZE_MOVES = 0.025;
/** Başka programa bakılırken göz bu kadar süre sonra seyrek çizilir. */
const AWAY_MS = 8000;
/** Açılış ne olursa olsun yazılar bu kadar beklemez; gölgelendiriciler ilk seferde ~1 sn derlenir. */
const DARK_MS = 4200;
/** Gözün çizimi bu kadar kez kaybolursa (ekran kartı sıfırlanırsa) eski çizimde kalınır. */
const LOSSES = 3;
type Voice = Exclude<Persona, "auto">;
/** Seçilen kişilik duyguyu nasıl yaşar */
const TONE: Record<Voice, Tone> = { steward: "manager", friend: "friend", formal: "serious", coach: "coach" };
/** İlk açılış imzası uzundur; gösterildiyse burada yazar. */
const OPENED_KEY = "velmor.acilis";

export interface HomeState {
  phase: Phase;
  level: number;
  gaze?: { x: number; y: number } | undefined;
  /** Pencere görünüyor */
  visible: boolean;
  /** Sahne olabilir: bilgisayar ve Velmor görünüşü */
  able: boolean;
  /** Pilot çalışıyor: iris döner. */
  working: boolean;
  theme: Theme | null;
}

/** Sahne ne zaman çizilir: yalnızca bilgisayarda, ana ekranda. Sohbet, Ayarlar, Atölye, Spor ve Oyunlar'da eski, hafif göz vardır. */
export const atHome = (shown: boolean, data: DOMStringMap | Record<string, string | undefined>, eyeAtHome: boolean): boolean =>
  shown && eyeAtHome && !["talk", "atolye", "oyun", "spor"].some((k) => k in data);

/** Gözün hâli. Uyku ve mahcupluk yalnızca Velmor boştayken görünür; iş her zaman önce gelir. */
export function moodOf(phase: Phase, { working, sorry, asleep }: { working: boolean; sorry: boolean; asleep: boolean }): Mood {
  if (phase === "hearing" || phase === "thinking" || phase === "speaking") return phase;
  if (working) return "thinking";
  if (sorry) return "error";
  return asleep && phase !== "lost" ? "asleep" : phase;
}

/**
 * Velmor'un canlı sahnesini (`src/sahne/`) uygulamaya bağlar. Göz, HTML'deki göz düğmesinin (`#orb`) yerinde durur: yazı
 * uzayınca düğme küçülür, sahnedeki göz de onunla. WebGL2 yoksa ya da ekran kartı kaybolursa `on` hep `false` kalır ve
 * eski çizim (`reactor.ts`) sürer.
 */
export class HomeScene {
  /** Sahne şu an ekranda; eski çizim ve kutup ışığı o sırada durur. */
  on = false;
  /** Açılış bitince ya da açılış olmayacaksa çözülür. */
  readonly opened: Promise<void>;

  private canvas = h("canvas", { id: "scene", "aria-hidden": "true" });
  private velmor: Velmor | null | undefined;
  private lost = 0;
  private broken = false;
  private started = false;
  /** Kapanış oynadı; pencere yeniden açılınca kısa açılış gelir. */
  private closed = false;
  private closing = false;
  private opening = false;
  private inside = false;
  private asleep = false;
  private sorry = { asked: -Infinity, until: 0 };
  private felt = new Map<Feeling, number>();
  private glad = -Infinity;
  private touched = performance.now();
  private left = 0;
  private gaze?: { x: number; y: number } | undefined;
  private timers: Record<"feed" | "sleep" | "sorry" | "away" | "dark", ReturnType<typeof setTimeout> | undefined> = { feed: undefined, sleep: undefined, sorry: undefined, away: undefined, dark: undefined };
  private done!: () => void;

  /** `changed`: sahne açıldı ya da kapandı */
  constructor(private read: () => HomeState, private changed: (on: boolean) => void) {
    this.opened = new Promise((resolve) => (this.done = resolve));
    document.body.prepend(this.canvas);
    this.canvas.addEventListener("webglcontextlost", () => {
      delete this.canvas.dataset.ready;
      if (++this.lost >= LOSSES) this.broken = true;
      this.update();
    });
    this.canvas.addEventListener("webglcontextrestored", () => this.update());
    const again = () => this.update();
    new MutationObserver(again).observe(document.body, { attributes: true, attributeFilter: ["data-talk", "data-atolye", "data-oyun", "data-spor", "data-look", "data-pace"] });
    new ResizeObserver(again).observe($("orb"));
    addEventListener("resize", again);
    addEventListener("blur", () => {
      this.left = performance.now();
      this.later("away", AWAY_MS, again);
    });
    addEventListener("focus", () => (this.touch(), this.update()));
    for (const kind of ["pointerdown", "keydown"] as const) addEventListener(kind, () => (this.velmor?.skip(), this.touch()), { capture: true, passive: true });
    addEventListener("pointermove", () => this.touch(), { passive: true });
  }

  /** Hâl, mod, ekran ya da pencere değişince çağrılır. */
  update(): void {
    const { body } = document;
    const state = this.read();
    const eye = $("orb");
    const home = !this.broken && atHome(state.visible && state.able, body.dataset, !!eye.closest(".stage"));
    if (home) this.velmor ??= this.make();
    const on = home && !!this.velmor && !this.velmor.lost;
    // Telefonda, öbür görünüşte, kurulamıyorsa ya da ilk ekran sahne değilse kimse açılışı beklemez.
    if (!on && state.visible) this.done();
    if (home && !on) delete body.dataset.pass;
    if (on !== this.on) this.turn(on);
    if (!on) return;
    const velmor = this.velmor!;
    const { theme, phase, working } = state;
    const now = performance.now();
    if (phase === "hearing" || phase === "thinking" || phase === "speaking") {
      this.asleep = false;
      this.touched = now;
    } else if (now - this.sorry.asked < ERROR_LATE_MS) {
      this.sorry = { asked: -Infinity, until: now + ERROR_MS };
      this.later("sorry", ERROR_MS + 50, () => this.update());
    }
    velmor.place(this.spot(eye));
    velmor.theme = theme;
    body.style.setProperty("--mode-in", `${velmor.textIn}s`);
    velmor.mood = moodOf(phase, { working, sorry: now < this.sorry.until, asleep: this.asleep });
    const pace = (body.dataset.pace || "full") as Pace;
    // Başka programa bakılırken boşta duran göz seyrek çizilir; konuşurken ve dinlerken olağan.
    const aside = pace === "full" && !document.hasFocus() && now - this.left >= AWAY_MS && (velmor.mood === "waiting" || velmor.mood === "off" || velmor.mood === "lost");
    velmor.pace = aside ? "light" : pace;
    if (!this.started || this.closed) this.open(pace);
    this.feed();
    if (this.timers.sleep === undefined) this.watchSleep();
  }

  /** Bir sorun çıktı: göz işi bitince kısa süre mahcup bakar. */
  regret(): void {
    this.sorry.asked = performance.now();
    this.update();
  }
  /** Kullanıcı masadan kalktı ya da geldi (kamera söyler). */
  presence(here: boolean): void {
    this.asleep = !here;
    this.touched = performance.now();
    this.update();
    if (here) this.feel("greet");
  }
  /** Oyunda rekor kırıldı; ana ekrana dönünce sevinir. */
  cheer(): void {
    this.glad = performance.now();
  }
  /** Aynı duygu üst üste gelmez; sahne ekranda değilken hiç gelmez. */
  feel(name: Feeling): void {
    const now = performance.now();
    if (!this.on || now - (this.felt.get(name) ?? -Infinity) < FEEL_AGAIN_MS) return;
    this.felt.set(name, now);
    this.velmor!.tone = TONE[this.voice()];
    this.velmor!.feel(name);
  }

  /** Öbür ekran yüklenirken gözün içinden geçer. Sahne ekranda değilse yalnızca yükler. */
  async through<T>(load: Promise<T>): Promise<T> {
    if (!this.on || this.velmor!.pace === "game") return load;
    this.inside = true;
    document.body.dataset.pass = "";
    try {
      const [loaded] = await Promise.all([load, this.velmor!.enter()]);
      // Öbür ekran açılınca sahne kapanır; açılmadıysa göz geri gelir.
      setTimeout(() => this.on && this.back(), 400);
      return loaded;
    } catch (error) {
      this.back();
      throw error;
    }
  }
  private back(): void {
    if (!this.inside) return;
    this.inside = false;
    // Yazılar, göz yerine otururken gelir.
    document.body.dataset.pass = "";
    setTimeout(() => delete document.body.dataset.pass, this.velmor!.calm ? 0 : 640);
    void this.velmor!.leave().then(() => {
      if (performance.now() - this.glad < FEEL_AGAIN_MS) this.feel("joy");
      this.glad = -Infinity;
    });
  }

  /** Pencere kapanırken: göz işarete, işaret kıvılcıma döner. Sahne ekranda değilse hemen biter. */
  async close(): Promise<void> {
    if (!this.on || this.closing || this.velmor!.pace === "game") return;
    this.closing = true;
    document.body.dataset.opening = "all";
    await this.velmor!.close();
  }

  private open(pace: Pace): void {
    const velmor = this.velmor!;
    const first = !this.started && !localStorage.getItem(OPENED_KEY);
    this.started = true;
    this.closed = false;
    const lit = () => {
      clearTimeout(this.timers.dark);
      delete document.body.dataset.opening;
    };
    const ended = () => {
      lit();
      this.opening = false;
      this.done();
    };
    if (velmor.calm || pace === "game") return ended();
    this.opening = true;
    // Yazılar kanat çırpışıyla gelir; o ana dek yalnızca görünmezler, düğmeler ve mikrofon çalışır.
    // Üst çubuk durur ki sahne hazırlanırken ekran boş kalmasın; uzun açılışta kıvılcım düşünce o da çekilir.
    document.body.dataset.opening = "";
    this.later("dark", DARK_MS, lit);
    velmor.onmoment = (moment) => {
      if (moment === "beat") lit();
      else if (moment === "spark" && first && "opening" in document.body.dataset) document.body.dataset.opening = "all";
    };
    void velmor.open(first ? "full" : "short").then(() => {
      // Yarıda pencere gizlendiyse görülmüş sayılmaz.
      if (this.on) localStorage.setItem(OPENED_KEY, "1");
      ended();
    });
  }

  private make(): Velmor | null {
    const velmor = createVelmor(this.canvas, {
      onready: () => (this.canvas.dataset.ready = ""),
      onfail: (error) => {
        console.error("Velmor'un sahnesi kurulamadı, eski çizim sürüyor.", error);
        this.broken = true;
        this.update();
      },
    });
    if (!velmor) this.broken = true;
    return velmor;
  }
  private turn(on: boolean): void {
    this.on = on;
    document.body.toggleAttribute("data-scene", on);
    if (on) {
      this.gaze = undefined;
      this.velmor!.start();
      if (this.inside) this.back();
    } else {
      // Kapanıştan ya da görülmeden kesilen açılıştan sonra pencere gelince kısa açılış oynar.
      this.closed ||= this.closing || this.opening;
      this.closing = this.opening = false;
      for (const name of ["feed", "sleep", "sorry", "away"] as const) this.later(name);
      this.velmor?.stop();
      delete document.body.dataset.opening;
      // Öbür ekran açılırken kalır: dönüşte yazılar gözün önünde bir an görünmesin.
      if (!this.inside) delete document.body.dataset.pass;
    }
    this.changed(on);
  }

  /** Göz düğmesinin ortası; büyüme ve basma hareketleri sayılmaz. */
  private spot(eye: HTMLElement): Spot | null {
    const { offsetLeft, offsetTop, offsetWidth, offsetHeight, offsetParent } = eye;
    if (!offsetWidth || !offsetHeight || !offsetParent) return null;
    const box = offsetParent.getBoundingClientRect();
    return { x: box.left + offsetLeft + offsetWidth / 2, y: box.top + offsetTop + offsetHeight / 2, unit: Math.min(offsetWidth / 800, offsetHeight / 460) };
  }

  /** Ses konuşurken ve dinlerken, bakış kamera açıkken okunur. */
  private feed(): void {
    clearTimeout(this.timers.feed);
    const velmor = this.velmor!;
    if (velmor.pace === "game") return;
    const { phase, level, gaze } = this.read();
    const loud = phase === "hearing" || phase === "speaking";
    velmor.level = loud ? level : 0;
    if (gaze) {
      if (!this.gaze) velmor.blink();
      if (!this.gaze || Math.hypot(gaze.x - this.gaze.x, gaze.y - this.gaze.y) > GAZE_MOVES) velmor.look((this.gaze = { x: gaze.x, y: gaze.y }).x, gaze.y);
    } else if (this.gaze) {
      this.gaze = undefined;
      velmor.lookAway();
    }
    // Kişi görünmüyorken de kamera açıksa yoklanır; `gaze` o zaman boştur.
    const watching = gaze || this.watching();
    if (loud || watching) this.later("feed", loud ? FEED_MS.voice : FEED_MS.gaze, () => this.feed());
  }
  /** Kamera açık mı ve şu anki kişilik; `main.ts` verir. */
  watching: () => boolean = () => false;
  voice: () => Voice = () => "steward";

  private touch(): void {
    this.touched = performance.now();
    if (!this.asleep) return;
    this.asleep = false;
    this.update();
  }
  /** Karşısında biri varken uyumaz. */
  private watchSleep(): void {
    const wait = this.gaze ? SLEEP_MS : SLEEP_MS - (performance.now() - this.touched);
    this.later("sleep", Math.max(1000, wait), () => {
      if (!this.gaze && !this.asleep && performance.now() - this.touched >= SLEEP_MS) {
        this.asleep = true;
        this.update();
      }
      this.watchSleep();
    });
  }
  private later(name: keyof HomeScene["timers"], ms?: number, act?: () => void): void {
    clearTimeout(this.timers[name]);
    this.timers[name] = act && setTimeout(() => {
      this.timers[name] = undefined;
      act();
    }, ms);
  }
}
