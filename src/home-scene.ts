import type { Phase } from "./assistant";
import type { Pace } from "./core/activity";
import type { Persona } from "./core/persona";
import { $, h } from "./dom";
import type { Platform } from "./platform";
import type { Tone } from "./sahne/feelings";
import type { OrbTask } from "./sahne/orb";
import { createVelmor, type Box, type Door, type Feeling, type Mood, type Spot, type Theme, type Velmor } from "./sahne/velmor";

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
/** Sohbet açılıp kapanırken eski yerleşimin yazıları bu sürede söner, sonra yenisine geçilir. */
const FADE_MS = 100;
/** Kapısı açılan ekran bu sürede kurulamazsa göz onu beklemeden yola çıkar. */
const SET_OUT_MS = 260;
/** Gidilen ekranın parçaları bu süre içinde yerine gelir (motion.css, `data-arrive`). */
const ARRIVE_MS = 1300;
/** Arama bundan uzun sürerse Velmor oltasını atar; çabuk gelen cevapta göz kıpırdamaz. */
const SEEK_MS = 250;
/** Biten aramanın ardından bu sürede yenisi başlarsa (önce şehir, sonra hava) aynı aramadır. */
const SOUGHT_MS = 30;
/** Atılan iplik bu sürede gerilir; daha önce biten aramanın ipliği yalnızca geri sarılır. */
const CAST_MS = 500;
/** Bundan uzun süren iş bitince göz onaylar; kısasında "Evet"in kendi işareti yeter. */
const LONG_MS = 2500;
/** Sesle sorulan soruda gözbebeği en çok bu kadar soru işareti kalır. */
const WONDER_MS = 15_000;
type Voice = Exclude<Persona, "auto">;
type Point = { x: number; y: number };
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
  /** Velmor'un cevap beklediği sözlü soru ("Göstereyim mi?") */
  question?: object | undefined;
  theme: Theme | null;
}

/** Bir kapının (`sahne/doors.ts`) açtığı ekranın kapıya söyledikleri */
export interface Behind {
  /** Kapının kuracağı kutular: oyun kartları, modelin yeri (CSS pikseli). `reveal` gelecekse çağrılır. */
  spots?(): (Box | HTMLElement)[];
  /** İçerik daha hazır değil: Atölye'nin kutusu dönerek bekler. */
  loading?(): boolean;
  /** Işık düzlemi alttan yukarı `time` saniyede geçiyor; içerik şimdi belirmeli. */
  reveal?(time: number): void;
}

const SECTIONS = ["atolye", "spor", "oyun"] as const;
const isSection = (door: Door | undefined) => !!door && (SECTIONS as readonly string[]).includes(door);

/** Gözün bulunduğu ekran; ana ekranda `undefined` */
export function whereIs(data: DOMStringMap | Record<string, string | undefined>, inSettings: boolean): Door | undefined {
  return inSettings ? "ayarlar" : SECTIONS.find((k) => k in data) ?? ("talk" in data ? "sohbet" : undefined);
}
/** Kameranın görüntüsü bütün pencereyi örtüyorsa sahne arkada boşuna çizilmez. */
export const covered = (data: DOMStringMap | Record<string, string | undefined>): boolean => data.picture === "on" && ("atolye" in data || "oyun" in data);

/** Parçanın yerleşimdeki kutusu; büyüme, basma ve giriş hareketleri sayılmaz. Görünmüyorsa `undefined` */
export function boxOf(el: HTMLElement): Box | undefined {
  const { offsetWidth: w, offsetHeight: h } = el;
  if (!w || !h) return undefined;
  let [x, y] = [0, 0];
  for (let at: HTMLElement | null = el; at; at = at.offsetParent as HTMLElement | null) {
    x += at.offsetLeft + (at === el ? 0 : at.clientLeft - at.scrollLeft);
    y += at.offsetTop + (at === el ? 0 : at.clientTop - at.scrollTop);
  }
  return { x, y, w, h };
}
/** Son değişiklik ekrana çizildi. Pencere o sırada gizlendiyse çizilmez, yine de beklenmez. */
const painted = () => new Promise<void>((done) => {
  requestAnimationFrame(() => setTimeout(done));
  setTimeout(done, 60);
});
const toBox = (x: Box | HTMLElement) => (x instanceof HTMLElement ? boxOf(x) ?? [] : x);
const same = (a: Box, b: Box | undefined) => !!b && Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.w - b.w) < 0.5;
/** Ana ekranda göz, kutusunun ortasındadır. */
const spotOf = ({ x, y, w, h }: Box): Spot => ({ x: x + w / 2, y: y + h / 2, unit: Math.min(w / 800, h / 460) });

/** Gözün hâli. Uyku ve mahcupluk yalnızca Velmor boştayken görünür; iş her zaman önce gelir. `asking`: onay bekleniyor */
export function moodOf(phase: Phase, { working, sorry, asleep, asking }: { working: boolean; sorry: boolean; asleep: boolean; asking?: boolean }): Mood {
  if (asking && phase === "thinking") return "waiting";
  if (phase === "hearing" || phase === "thinking" || phase === "speaking") return phase;
  if (working) return "thinking";
  if (sorry) return "error";
  return asleep && phase !== "lost" ? "asleep" : phase;
}

/**
 * Velmor'un canlı sahnesini (`src/sahne/`) uygulamaya bağlar. Göz, HTML'deki göz düğmesinin (`#orb`) yerinde durur: yazı
 * uzayınca düğme küçülür, sahnedeki göz de onunla. Düğme başka ekrana geçince (`lend`) göz de kapıdan oraya geçer.
 *
 * - Atölye, Spor ve Oyunlar `through` ile açılır: ekran kapı açılırken gizlice kurulur, kapı bitince görünür.
 * - Sohbet `slide` ile açılıp kapanır; Ayarlar'ın açıldığı ve ekranların kapandığı sayfadan anlaşılır (`update`).
 *
 * WebGL2 yoksa ya da ekran kartı kaybolursa `on` hep `false` kalır ve eski çizim (`reactor.ts`) sürer.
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
  /** Gözün bulunduğu ya da gitmekte olduğu ekran, oradaki kutusu ve kutunun içinde olduğu parça */
  private door: Door | undefined;
  private box: Box | undefined;
  private host: Element | null = null;
  /** Kapısı açılan ekran daha kuruluyor. */
  private making = false;
  /** Sahne yeni göründü: yer değiştiyse kapısız geçilir. */
  private fresh = true;
  /** Her geçişin numarası; yenisi başlayınca eskisinin bitişi sayılmaz. */
  private turn_ = 0;
  private seen = new Set<Door>();
  /** Sohbetin bekleyen yerleşim değişikliği */
  private switching: (() => void) | undefined;
  private asleep = false;
  private sorry = { asked: -Infinity, until: 0 };
  private felt = new Map<Feeling, number>();
  private glad = -Infinity;
  private touched = performance.now();
  private left = 0;
  private gaze?: { x: number; y: number } | undefined;
  /** Göz bir bölümün gösterdiği yere bakıyor; kullanıcının yüzünü izlemez. */
  private pointed = false;
  /** Göz, bölüm izin verene kadar kapalı: kutusu yokmuş gibi davranılır. */
  private held = false;
  /** Onay penceresinin sorusu; gözün altındaysa kıvılcımın ineceği yer. Sahne hazır olunca bir kez oynar. */
  private asking: { at?: Point | undefined; lit: () => void; shown: boolean } | undefined;
  private question: object | undefined;
  /** Süren aramalar ve oltanın atıldığı an; atılmadıysa 0 */
  private seeking = 0;
  private thrown = 0;
  private timers: Partial<Record<"feed" | "sleep" | "sorry" | "away" | "dark" | "arrive" | "seek" | "sought" | "wonder", ReturnType<typeof setTimeout> | undefined>> = {};
  private done!: () => void;
  private observe: (host: Element | null | undefined) => void;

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
    new MutationObserver(again).observe(document.body, { attributes: true, attributeFilter: ["data-talk", "data-atolye", "data-oyun", "data-spor", "data-look", "data-pace", "data-picture"] });
    const size = new ResizeObserver(again);
    size.observe($("orb"));
    // Bölümde göz, yanındaki yazı uzayınca yer değiştirir ama boyu aynı kalır.
    this.observe = (host) => (size.disconnect(), size.observe($("orb")), host && size.observe(host));
    addEventListener("resize", again);
    addEventListener("scroll", ({ target }) => this.on && this.door && target instanceof Element && target.contains($("orb")) && this.update(), { capture: true, passive: true });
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
    const able = !this.broken && state.visible && state.able;
    if (able) this.velmor ??= this.make();
    // Kapı açılırken sahne görünmelidir; görüntü ondan sonra örter.
    const hidden = covered(body.dataset) && !("pass" in body.dataset);
    const on = able && !hidden && !!this.velmor && !this.velmor.lost;
    // Telefonda, öbür görünüşte, kurulamıyorsa ya da ilk ekran sahne değilse kimse açılışı beklemez.
    if (!on && state.visible) this.done();
    if (able && !on) delete body.dataset.pass;
    if (!able) this.fresh = true;
    if (on !== this.on) this.turn(on);
    if (!on) return this.wonder(state.question);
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
    this.follow(whereIs(body.dataset, !!eye.closest("#settings")), eye);
    // Atölye, Spor ve Oyunlar'da kullanıcı işinin başındadır: göz orada uyumaz.
    if (isSection(this.door)) {
      this.asleep = false;
      this.touched = now;
    }
    velmor.theme = theme;
    body.style.setProperty("--mode-in", `${velmor.textIn}s`);
    velmor.mood = moodOf(phase, { working, sorry: now < this.sorry.until, asleep: this.asleep, asking: !!this.asking });
    const pace = (body.dataset.pace || "full") as Pace;
    // Başka programa bakılırken boşta duran göz seyrek çizilir; konuşurken ve dinlerken olağan.
    const aside = pace === "full" && !document.hasFocus() && now - this.left >= AWAY_MS && (velmor.mood === "waiting" || velmor.mood === "off" || velmor.mood === "lost");
    velmor.pace = aside ? "light" : pace;
    if (!this.started || this.closed) this.open(pace);
    this.wonder(state.question);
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
    this.asleep = !here && !isSection(this.door);
    this.touched = performance.now();
    this.update();
    if (here) this.feel("greet");
  }
  /** Oyunda rekor kırıldı; ana ekrana dönünce sevinir. */
  cheer(): void {
    this.glad = performance.now();
  }
  /** Aynı duygu üst üste gelmez (`again`: gelir); sahne ekranda değilken hiç gelmez. */
  feel(name: Feeling, again = false): void {
    const now = performance.now();
    if (!this.on || (!again && now - (this.felt.get(name) ?? -Infinity) < FEEL_AGAIN_MS)) return;
    this.felt.set(name, now);
    this.velmor!.tone = TONE[this.voice()];
    this.velmor!.feel(name);
  }

  /** Göz sayfadaki bir yere bakar (spor modeli, koşan puan); yer verilmezse yine kullanıcıya döner. */
  watch(at?: Point): void {
    this.pointed = !!at;
    if (!this.on) return;
    if (at) this.velmor!.lookAt(at.x, at.y);
    else this.velmor!.lookAway();
  }
  /** Göz kırpar: bir ışık döndü, puan yerine oturdu. Duygusu verilirse ve izin varsa onu da gösterir. */
  lit(name?: Feeling): void {
    if (this.on) this.velmor!.blink();
    if (name) this.feel(name);
  }
  /** Oyun biterken göz, `false` denene kadar kapalı kalır: ip oradan geçince uyanır. Başka ekrana geçilince unutulur. */
  hold(on: boolean): void {
    if (this.held === on) return;
    this.held = on;
    this.update();
  }
  /** Bölümün ışıktan çizgileri gözle aynı tuvale çizilir (`Velmor.guest`); boş verilirse biter. Sahne ekranda değilse `false` döner, bölüm kendisi çizer. */
  guest(draw: Velmor["guest"]): boolean {
    if (draw && !this.on) return false;
    if (this.velmor) this.velmor.guest = draw;
    return true;
  }

  // ---- İş anları (`sahne/work.ts`) ----

  /** Hatırlatma çaldı. */
  remind(): void {
    this.orb("remind");
    if (this.on) void this.velmor!.work("remind");
  }
  /** Onay penceresinin yeri: ana ekrandaki gözün alt kenarı. Göz orada değilse boştur. */
  get under(): number | undefined {
    if (!this.on || this.door || this.velmor!.pace === "game" || "pass" in document.body.dataset) return undefined;
    const box = boxOf($("orb"));
    return box && box.y + box.h;
  }
  /** Onay soruldu. `at`: soru gözün altındaysa kıvılcımın ineceği yer; inince `lit` çağrılır. */
  ask(at: Point | undefined, lit: () => void): void {
    this.orb("ask");
    this.asking = { at, lit, shown: false };
    this.update();
    // Sahne o arada kapandıysa düğmeler yine aydınlanır.
    if (!this.on) lit();
  }
  /** Onay cevaplandı; `at`: "Evet" düğmesi. */
  answered(yes: boolean, at?: Point): void {
    const { asking } = this;
    this.asking = undefined;
    this.orb(yes ? "yes" : "no");
    if (asking?.shown && this.on) void this.velmor!.work(yes ? "yes" : "no", at);
    // Soru beklerken pencere gizlendiyse işareti gözde kalmasın.
    else this.velmor?.release();
    this.update();
  }
  /** Bekleyen soruyu gözde gösterir: onay penceresininki kıvılcımla, sözlü olan yalnızca işaretle. */
  private wonder(question: object | undefined): void {
    const { asking } = this;
    if (this.on && asking?.at && !asking.shown && !this.opening) {
      asking.shown = true;
      void this.velmor!.work("ask", asking.at).then(() => this.asking === asking && asking.lit());
    }
    if (asking || question === this.question) return;
    this.question = question;
    this.later("wonder");
    // Pencere gizliyken de bırakılır; yoksa geri gelince gözde soru işareti durur.
    const release = () => {
      this.orb("release");
      this.velmor?.release();
    };
    if (!question) return release();
    this.orb("ask");
    if (this.on) void this.velmor!.work("ask");
    this.later("wonder", WONDER_MS, release);
  }
  /**
   * Aynı platform, ama işleri gözde de görünür: internette, dosyalarda ve takvimde uzayan arama, biten uzun iş. Cevap göze
   * bakmaz, hemen verilir.
   */
  watched(platform: Platform): Platform {
    const { get, files, events, upkeep } = platform;
    return {
      ...platform,
      get: (url) => this.seek(get(url)),
      ...(events && { events: (from, to) => this.seek(events(from, to), (list) => typeof list !== "string" && !!list.length) }),
      ...(files && {
        files: {
          ...files,
          find: (query) => this.seek(files.find(query), ({ total }) => !!total),
          apply: (plan) => this.finish(files.apply(plan), ({ done, left }) => !!done && !left),
          undo: () => this.finish(files.undo(), ({ done, left }) => !!done && !left),
        },
      }),
      ...(upkeep && { upkeep: { ...upkeep, cleanTemp: () => this.finish(upkeep.cleanTemp(), ({ count }) => !!count), emptyBin: () => this.finish(upkeep.emptyBin(), (ok) => ok) } }),
    };
  }
  /** `ok`: iş bütünüyle yapıldı mı; yarım kalan iş onaylanmaz. */
  private finish<T>(job: Promise<T>, ok: (result: T) => boolean): Promise<T> {
    const from = performance.now();
    const done = (x: T) => {
      if (!ok(x) || performance.now() - from < LONG_MS) return;
      this.orb("done");
      if (this.on) void this.velmor!.work("done");
    };
    job.then(done, () => {});
    return job;
  }
  /** `hit`: aranan bulundu mu; bulunan sayfa göze gelir. İnternetten gelenin ne olduğu daha bilinmez, iplik yalnızca toplanır. */
  private seek<T>(job: Promise<T>, hit: (found: T) => boolean = () => false): Promise<T> {
    this.later("sought");
    this.seeking++;
    if (!this.timers.seek && !this.thrown) this.later("seek", SEEK_MS, () => this.cast());
    const end = (found: boolean) => void (--this.seeking || this.later("sought", SOUGHT_MS, () => this.reel(found)));
    job.then((x) => end(hit(x)), () => end(false));
    return job;
  }
  private cast(): void {
    // Yalnızca sorulan söz için. Bölümlerin kendi bekleyişi vardır, oradaki göz de küçüktür.
    if (!this.on || (this.door && this.door !== "sohbet") || this.read().phase !== "thinking") return;
    this.thrown = performance.now();
    // Sohbette iplik yazıların arkasından geçmesin diye boş yana atılır.
    void this.velmor!.work("search", undefined, this.door ? -1 : 1);
  }
  private reel(found: boolean): void {
    this.later("seek");
    const { thrown } = this;
    this.thrown = 0;
    // Aramanın cevabı bir soruysa göz artık onu gösterir.
    if (!thrown || !this.on || this.question || this.asking) return;
    if (found && performance.now() - thrown > CAST_MS) void this.velmor!.work("found");
    else this.velmor!.release();
  }

  // ---- Kapılar ----

  /**
   * Bölümün kapısı: göz açılırken `make` o ekranı kurar, ekran kapı bitene kadar görünmez (`data-pass`). Söz, ekran kurulunca
   * biter; içinde yapılacaklar kapıyı beklemez. Sahne ekranda değilse yalnızca kurar.
   */
  async through<T extends object>(door: Door, make: () => Promise<T>): Promise<T> {
    const velmor = this.velmor;
    if (!this.on || velmor!.pace === "game" || this.door === door || document.querySelector("dialog[open]")) return make();
    let room: (T & Behind) | undefined;
    let open = false;
    let shown: Promise<void> | undefined;
    this.switching?.();
    this.making = true;
    const turn = this.depart(door, "");
    const quick = this.seen.has(door);
    const go = (): Promise<void> | undefined => {
      if (shown || turn !== this.turn_) return shown;
      this.seen.add(door);
      return (shown = velmor!.enter(door, {
        ready: () => !!room && !room.loading?.(),
        reveal: (time) => {
          open = true;
          room?.reveal?.(time);
        },
        quick,
      }));
    };
    const late = setTimeout(go, SET_OUT_MS);
    try {
      // Önce yazılar sönmeye başlar, sonra ekran kurulur: o ~0,1 sn'de sayfa donar. Göz ardından yola çıkar, hareketi takılmaz.
      await painted();
      room = await make();
      // Ekran geç kurulduysa ana ekranın yazıları o gelmeden geri dönmez.
      void go()?.then(() => this.land(turn));
    } finally {
      clearTimeout(late);
      if (turn === this.turn_) {
        this.making = false;
        // Kurulamadıysa göz geldiği ekrana döner.
        if (!room) delete document.body.dataset.pass;
        this.update();
      }
    }
    const sit = () => {
      if (turn === this.turn_ && !open) velmor!.sit({ spots: (room!.spots?.() ?? []).flatMap(toBox) });
    };
    sit();
    // Sözle istenen iş ekranı hemen değiştirebilir: doğrudan bir oyun açılır.
    requestAnimationFrame(sit);
    return room;
  }
  /** Süren kapı bitince çözülür, kapı yoksa boştur: ekran kartını dolduran hazırlık kapının ortasına gelmesin. */
  calm(): Promise<void> | undefined {
    return this.on ? this.velmor!.landing : undefined;
  }
  /** Sohbetin kapısı. `change` yerleşimi değiştirir; önce eski yazılar söner. */
  slide(door: "sohbet" | undefined, change: () => void): void {
    this.switching?.();
    const { velmor } = this;
    const eye = $("orb");
    if (!this.on || velmor!.calm || velmor!.pace === "game" || (this.door && this.door !== "sohbet") || this.door === door || "opening" in document.body.dataset) return change();
    // Yeni yerler, bir an geçilip ölçülerek bulunur; ekrana çizilmeden geri dönülür.
    const { body } = document;
    const before = "talk" in body.dataset;
    const talk = document.querySelector<HTMLElement>(".talk")!;
    const old = boxOf(talk);
    body.toggleAttribute("data-talk", !!door);
    const [box, panel] = [boxOf(eye), door ? boxOf(talk) : old];
    body.toggleAttribute("data-talk", before);
    // Kapanırken iplik, panelin şimdiki kenarından geri çekilir.
    if (!door && panel) velmor!.sit({ spots: [panel] });
    this.go(door, box, panel && [panel], "slide");
    const timer = setTimeout(() => this.switching?.(), FADE_MS);
    this.switching = () => {
      clearTimeout(timer);
      this.switching = undefined;
      change();
    };
  }
  /** Gözün gittiği ekran sayfadakiyle aynı mı bakar; değilse oraya geçirir, aynıysa kutusunu izler. */
  private follow(to: Door | undefined, eye: HTMLElement): void {
    if (this.making || this.switching) return;
    const velmor = this.velmor!;
    if (to !== this.door) this.held = false;
    const box = this.held ? undefined : boxOf(eye);
    const host = eye.parentElement;
    // Ayarlar bir bölümün üstünde açılırsa kapı yoktur: göz köşesinde kapanır, Ayarlar'daki yerinde uyanır.
    const over = to === "ayarlar" && isSection(this.door);
    const moved = to !== this.door && !over;
    if (host !== this.host) this.observe(to && host?.parentElement);
    if (moved && (this.fresh || isSection(to))) {
      velmor.be((this.door = to), box);
      if (!to) velmor.place(box ? spotOf(box) : null, true);
    } else if (moved) this.go(to, box);
    else if (!to) velmor.place(box ? spotOf(box) : null);
    else if (!box) {
      if (this.box) velmor.hide();
    } else if (host !== this.host || !this.box) velmor.wakeAt(box);
    else if (!same(box, this.box)) velmor.sit({ eye: box });
    this.fresh = false;
    this.box = box;
    this.host = host;
  }
  private go(to: Door | undefined, box: Box | undefined, spots: Box[] = [], pass: "" | "slide" | undefined = isSection(this.door) ? "" : undefined): void {
    const velmor = this.velmor!;
    const turn = this.depart(to, pass);
    if (!to) velmor.place(box ? spotOf(box) : null, true);
    void (to ? velmor.enter(to, { eye: box, spots }) : velmor.leave()).then(() => this.land(turn));
    if (to) return;
    // Oyundaki rekorun sevinci, göz yerine oturunca gelir.
    if (performance.now() - this.glad < FEEL_AGAIN_MS) this.feel("joy");
    this.glad = -Infinity;
  }
  /** Yola çıkılır: `pass` boşsa bütün ekran, "slide" ise yalnızca sohbetle ana ekranın yazıları kapı bitene kadar görünmez. */
  private depart(to: Door | undefined, pass: "" | "slide" | undefined): number {
    const { dataset } = document.body;
    this.door = to;
    if (pass === undefined) delete dataset.pass;
    else dataset.pass = pass;
    this.later("arrive");
    dataset.arrive = to ?? "ana";
    return ++this.turn_;
  }
  private land(turn: number): void {
    if (turn !== this.turn_) return;
    this.switching?.();
    const { dataset } = document.body;
    delete dataset.pass;
    this.later("arrive", ARRIVE_MS, () => delete dataset.arrive);
    this.update();
  }

  /** Pencere kapanırken: göz işarete, işaret kıvılcıma döner. Bölümde, Ayarlar'da ve sahne ekranda değilken hemen biter. */
  async close(): Promise<void> {
    if (!this.on || this.closing || this.velmor!.pace === "game" || (this.door && this.door !== "sohbet")) return;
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
      if (this.asking) this.update();
    };
    if (velmor.calm || pace === "game") {
      // Açılış oynamaz, ama kapanışın bıraktığı karanlık yine kalkar.
      void velmor.open("short");
      return ended();
    }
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
    } else {
      // Kapanıştan ya da görülmeden kesilen açılıştan sonra pencere gelince kısa açılış oynar.
      this.closed ||= this.closing || this.opening;
      this.closing = this.opening = false;
      for (const name of ["feed", "sleep", "sorry", "away"] as const) this.later(name);
      if (this.asking) this.asking.shown = false;
      this.velmor?.stop();
      this.later("arrive");
      for (const name of ["opening", "pass", "arrive"]) delete document.body.dataset[name];
    }
    this.changed(on);
  }

  /** Ses konuşurken ve dinlerken, bakış kamera açıkken okunur. */
  private feed(): void {
    clearTimeout(this.timers.feed);
    const velmor = this.velmor!;
    if (velmor.pace === "game") return;
    const { phase, level, gaze } = this.read();
    const loud = phase === "hearing" || phase === "speaking";
    velmor.level = loud ? level : 0;
    if (this.pointed) this.gaze = undefined;
    else if (gaze) {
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
  /** Kamera açık mı, şu anki kişilik ve iş anlarını da oynayan yüzen küre; `main.ts` verir. */
  watching: () => boolean = () => false;
  voice: () => Voice = () => "steward";
  orb: (task: OrbTask | "release") => void = () => {};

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
