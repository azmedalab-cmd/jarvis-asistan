import { beat } from "./beat";
import { Player, type Act, type Lever, type Trip, type Wave } from "./act";
import { BACK, DOORS, glide as slide, homeward, RETURN, RETURNED, SCAN, SLID, type Box, type Door, type Hoop, type Plan, type Seat, type Sight } from "./doors";
import { Dust } from "./dust";
import { DOZE, DREAMS, feeling, FIREFLY, type Feeling, type Tone } from "./feelings";
import { beam, beamPaint, cast, castPaint, STEAM, steam } from "./forms";
import type { Values } from "./gl";
import { Glyph } from "./glyph";
import { GAZE, Life } from "./life";
import { ball, LINES, lids, PAINT, pose, type Face, type Line } from "./lids";
import { EYE } from "./eye";
import { clamp, ease, LOOKS, mix, reach, smooth, type Look, type Mood } from "./look";
import { HOOP_GAP, HOOP_THREAD, MARK, MARK_PAINT, VEE_THREAD } from "./mark";
import { QUALITY, Scene, type Spot } from "./scene";
import { ECHO, HOLE } from "./shaders";
import { WAY } from "./shifts";
import { AWAKE, moments, SCORES, sparkAt, stage, type Moment, type ScoreName, type Stage } from "./sign";
import { bend, ROWS, strip, thread, type Paint } from "./thread";
import { PLAIN, Tint, unit as rgb, type Theme } from "./tint";
import { Wire } from "./wire";
import { WORK, type Task } from "./work";

export type { Box, Door } from "./doors";
export type { Feeling, Tone } from "./feelings";
export type { Mood } from "./look";
export type { Spot } from "./scene";
export type { Moment } from "./sign";
export { PLAIN, type Theme } from "./tint";
export type { Task } from "./work";
export type Pace = "full" | "light" | "game";

export interface VelmorOptions {
  /** Hareketsiz: ışık ve renk geçişleri kalır, başka bir şey kıpırdamaz. Verilmezse Windows'un ayarına uyar. */
  calm?: boolean;
  /** Kareyi dışarıdan `step` ile ilerletmek için `false` (video, deneme) */
  auto?: boolean;
  random?: () => number;
  /** İlk kare çizilmek üzere; o ana dek tuval simsiyahtır. */
  onready?: () => void;
  /** Ekran kartı sahneyi kuramadı; bundan sonra çizilmez. */
  onfail?: (error: unknown) => void;
}

/**
 * Kareler arası süre (ms). Ses, düşünme, kırpma ve geçişler saniyede 60 kare ister; beklerken ağır akan ışıkta 30, bir
 * süre sonra 20 kare yeter ve göze aynı görünür. Yük, çizilen kareyle aynı oranda iner.
 */
const GAP = { full: 1000 / 60, calm: 1000 / 30, quiet: 1000 / 20, light: 1000 / 12, asleep: 1000 / 8 };
const QUIET_AFTER = 12;
/**
 * Bölümde ve sohbette göz bu kadar saniye bekleyince dinlenir: ışıklar yavaşlayıp durur. Ondan sonra yalnızca göz
 * kırpınca ya da bakışı kayınca çizilir; arada en çok `NAP` saniye beklenir. Seslenince ışıklar yeniden akar.
 */
const REST_AFTER = 4;
const NAP = 20;
/** Bundan uzun aralık (ms) takılmadır. */
const STUCK = 34;
/** Gözbebeğinin dalarkenki büyüklüğü */
const WIDE = 1.12;
/** İpliklerin şeritleri: ilk üçü kapaklar, sonra kıvılcımın izi, gözün yankısı (üst ve alt), projektör, buhar, atılan iplik */
const TRAIL = 3;
const ECHO_AT = 4;
const BEAM = 6;
const STEAM_AT = 7;
const CAST = 10;
/** Kıvılcımın kuyruğu: kaç saniye önceki yerine uzanır */
const TAIL = 0.11;
/** Gözün yarı eni: yankısı bu ölçüyle büyür. */
const HALF = 344;
const WHITE: Paint = (_x, _y, out) => void out.fill(1);
/** Bölümdeki gözün uyanması ve kapanması (sn) */
const WAKE = 0.5;
const SHUT = 0.22;
/** Tıklayınca açılış bu kadar hızlanır; hiçbir şey kesilmez. */
const HURRY = 7;
/** Gözün kutusu (`#orb`) tasarımda 800x460'tır, gözbebeği (360, 230) noktasındadır. */
const seatOf = ({ x, y, w, h }: Box): Seat => ({ x: x + w * 0.45, y: y + h * 0.5, scale: w / 800 });
const part = (t: number, [a, b]: readonly [number, number]) => clamp((t - a) / (b - a));
const both = (a: () => void, b: () => void) => () => (a(), b());
/** Küçük göz: halka yerine konunca çizgileri ortadan uçlara çizilir, kapakları açılır. */
const waking = (born: number): Stage => ({ ...AWAKE, hoop: born * 2.6, cool: born * 2.6, shine: smooth((born - 0.5) * 2), flash: 0.35 * Math.sin(Math.PI * born) });

/** Kapı açılırken vazgeçilince geri dönüş bu kadar hızlıdır. */
const TURN_BACK = 1.4;

/** Gidilen ekranın kapıya söyledikleri. O ekran kapı açılırken kurulur; kutular belli olunca `sit` ile verilir. */
export interface Arrival {
  /** O ekranda gözün kutusu (`#orb`); verilmezse sol alt köşe */
  eye?: Box | undefined;
  /** Kapının kuracağı kutular: oyun kartları, sohbet paneli */
  spots?: readonly Box[] | undefined;
  /** İçerik (Atölye'de model) hazır mı; değilse kutu yerinde döner. Her karede sorulur. */
  ready?: (() => boolean) | undefined;
  /** İçerik şimdi belirmeli: ışık düzlemi alttan yukarı `time` saniyede geçiyor. */
  reveal?: ((time: number) => void) | undefined;
  /** Aynı oturumdaki sonraki girişler: aynı kapı, daha hızlı */
  quick?: boolean | undefined;
}
interface Room {
  door: Door;
  /** Gözün yeri ve süzüldüğü yer */
  seat: Seat;
  goal: Seat;
  spots: readonly Box[];
  /** Gözün açıklığı (0-1) ve saniyede açılması; kapanırken eksi */
  born: number;
  grow: number;
  /** Kapandıktan sonra uyanacağı yer */
  next?: Seat | undefined;
  /** O ekran gözü sakladı (oyun sürüyor). */
  hidden: boolean;
}
interface Way {
  /** Gidilen bölüm; ana ekrana dönüşte boş */
  door: Door | undefined;
  plan: Plan | undefined;
  to: Seat;
  spots: readonly Box[];
  speed: number;
  ready: (() => boolean) | undefined;
  reveal: ((time: number) => void) | undefined;
}
interface Pass extends Way {
  t: number;
  wait: number;
  /** Vazgeçildi: aynı yoldan geri dönülüyor. */
  back: boolean;
  from: Seat;
  /** Yarıda kalan bir önceki dönüşten artan yakınlık */
  rest: number;
  /** Yola çıkarken göz zaten içerideydi: bölümden bölüme geçiş */
  inside: boolean;
  /** Gidilen ekranda göz gizlidir (oyun hemen başladı); halka varınca söner. */
  blind: boolean;
  shown: boolean;
  done: () => void;
}

/**
 * Velmor'un canlı sahnesi: kutup ışıkları, ışık tozları ve göz, tek bir WebGL tuvalinde. Yazı ve düğmeler HTML olarak
 * üstünde durur; sahne onlara dokunmaz.
 *
 *     const velmor = createVelmor(canvas);      // WebGL2 yoksa null
 *     velmor.open();                            // açılış imzası; velmor.open("short") kısası, velmor.skip() geçer
 *     velmor.mood = "hearing";                  // hâl; geçiş kendiliğinden yumuşaktır
 *     velmor.theme = { light: [r, g, b], power: 0.6, lid: 0.4, pupil: 1.1 };   // açık mod; null: modsuz
 *     velmor.level = 0.6;                       // ses gücü 0-1 (Velmor'un ya da kullanıcının sesi)
 *     velmor.tone = "friend"; velmor.feel("joy");  // kişilik ve bir anlık duygu
 *     velmor.work("ask", point);                // iş anı: hatırlatma, arama, bulma, bitirme, onay
 *     velmor.look(0.3, -0.1);                   // bakılacak yer, -1..1; `lookAt` tuvaldeki piksel; `lookAway` bırakır
 *     await velmor.enter("oyun", { eye, spots }); // kapı (`doors.ts`); söz, öbür ekranın yazıları gelecekken biter
 *     await velmor.leave();                     // ana ekrana döner; kapı daha açılırken çağrılırsa aynı yoldan
 *     velmor.sit({ eye, spots });               // o ekranın kutuları belli oldu ya da değişti
 *     velmor.be("sohbet", eye);                 // kapısız: uygulama o ekranda açıldı
 *     velmor.hide(); velmor.wakeAt(box);        // oyun sürerken göz kapanır, sonuçta verilen kutuda uyanır
 *     velmor.guest = (wire, dt) => busy;        // bölümün ışıktan çizgileri, gözle aynı tuvale (`oyun/yaris.ts`)
 *     await velmor.close();                     // kapanış: göz işarete, işaret kıvılcıma döner
 *     velmor.pace = "light";                    // document.body.dataset.pace
 *     velmor.stop(); velmor.start(); velmor.dispose();
 *
 * Pencere gizliyken kendiliğinden durur.
 */
export function createVelmor(canvas: HTMLCanvasElement, options: VelmorOptions = {}): Velmor | null {
  // Ekran kartı yoksa işlemciyle çizilirdi ve bilgisayarı yorardı; o zaman da `null` döner.
  // Tuval saydam değildir ve kenar yumuşatması gölgelendiricidedir: zayıf ekran kartında ikisi de yük olur.
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "low-power", failIfMajorPerformanceCaveat: true });
  return gl && new Velmor(canvas, gl, options);
}

export class Velmor {
  /** 0-1; her karede okunur. */
  level = 0;
  /** Kişilik: duyguların büyüklüğü ve hızı ona göredir. */
  tone: Tone = "manager";
  /** Açılışın anları; yazılar ve sesler buna bağlanabilir. */
  onmoment?: ((moment: Moment) => void) | undefined;

  private to: Mood = "waiting";
  private now: Look = { ...LOOKS.waiting };
  /** Hâlin görünüşü, modun göz hâliyle birlikte */
  private pose: Look = { ...LOOKS.waiting };
  private tint = new Tint(PLAIN);
  private acts = new Player();
  private life: Life;
  private dust: Dust;
  private scene: Scene;
  private random: () => number;
  private reduced = matchMedia("(prefers-reduced-motion: reduce)");
  private forced?: boolean | undefined;
  private rhythm: Pace = "full";

  private quality = 0;
  /** Yavaş kaldığı kaliteler: ne zaman ve kaç saniye sonra yeniden denenir */
  private tired = new Map<number, { until: number; wait: number }>();
  private pace_ = { sum: 0, frames: 0 };

  private raf = 0;
  private nap: ReturnType<typeof setTimeout> | undefined;
  private on = false;
  private last = 0;
  private before = 0;
  private hot = false;
  private steady = false;
  private clock = 0;
  private skyClock = 40;
  private voice = 0;
  private echo = new Float32Array(ECHO);
  private echoAt = 0;
  private inner = 0;
  private outer = 0;
  private spin = 0;
  private comet = 0;
  private pulse = 0;
  private flares = [0, 1].map(() => ({ x: 0.2, wide: 0.1, at: 99, rise: 1, fall: 3, power: 0, move: 0 }));
  private nextFlare = 2.5;
  /** Gözden dışarı yayılan dalgalar: kutup ışığını parlatır, tozları iter. */
  private waves = [0, 1, 2].map(() => ({ at: 99, speed: 1, wide: 1, power: 0, push: 0, fade: 1, from: 0, line: 0 }));
  /** Buharın yükselmeye başlamasından bu yana geçen süre */
  private steaming = 0;
  /** Süren açılış (`way` 1) ya da kapanış (-1) */
  private sign?: { score: ScoreName; at: number; way: 1 | -1; speed: number; hurry: boolean; done: () => void } | undefined;
  /** Açık bölüm ve gözün oradaki yeri; ana ekranda boş */
  private room: Room | undefined;
  /** Süren kapı, altın halkasının son yeri ve kapı bitince gelecek duygu */
  private pass: Pass | undefined;
  private hoop: Hoop | undefined;
  private later: (() => void) | undefined;
  private awaited: (() => void)[] = [];
  /** Bölümdeyken ışıkların kısılması */
  private hush = 0;
  private wire = new Wire();
  /** Bölümün çizgileri; son karede kıpırdıyorsa `hosting` */
  private guest_: ((wire: Wire, dt: number) => boolean) | undefined;
  private hosting = false;
  private deep = 1;
  /** Kutup ışığının o anki rengi; gözün camında yansır. */
  private lamp: readonly number[] = PLAIN.light;
  /** Bekleme hâlinde geçen süre (sn) */
  private idle = 0;
  /** Işıkların akışı: 1 olağan, 0 göz bölümde dinlenirken */
  private drift = 1;
  /** Son çizimden sonra göz kıpırdayana kadar beklendi. */
  private napped = false;
  /** Sıradaki kare bölümün öbür çizimleriyle birlikte beklenir (`beat.ts`). */
  private paired = false;
  /** Duran kutup ışığının resmi hazır; yeniden çizilmez. */
  private skyStill = false;
  /** Göz yeni yerine süzülüyor. */
  private settling = false;
  /** Kendiliğinden gelen küçük anlara kalan süre: uyanıkken ateşböceği, uyurken düş */
  private nextWhim = 45;

  private lids = lids();
  private drawn = { upper: thread(), lower: thread(), crease: thread() } satisfies Record<Line, unknown>;
  private trail = thread();
  private glyph = new Glyph();
  /** Kıvılcımın gittiği ya da geldiği yer (CSS pikseli), varınca haber verilen ve yola çıktığı açı */
  private aim?: { x: number; y: number } | undefined;
  private touched?: (() => void) | undefined;
  private from = 0;
  private reel = 0;
  private long: Record<Line, number> = { crease: 300, lower: 300, upper: 380 };
  /** Çizilmiş kapakların yüzü; değişmedikçe yeniden hesaplanmaz. */
  private face: Face = { lid: NaN, tilt: 0, smile: 0, brow: 0 };
  private off: (() => void)[] = [];
  /** Ölçüm için: son çizimlerin aralıkları (ms) */
  readonly gaps: number[] = [];

  constructor(canvas: HTMLCanvasElement, private gl: WebGL2RenderingContext, private options: VelmorOptions) {
    this.random = options.random ?? Math.random;
    this.forced = options.calm;
    this.life = new Life(this.random);
    this.scene = new Scene(canvas, gl);
    this.rebuild();
    this.dust = new Dust(QUALITY[0].dust, this.random, this.bounds());
    const listen = (target: EventTarget, type: string, fn: (e: Event) => void) => {
      target.addEventListener(type, fn);
      this.off.push(() => target.removeEventListener(type, fn));
    };
    listen(canvas, "webglcontextlost", (e) => (e.preventDefault(), this.halt()));
    listen(canvas, "webglcontextrestored", () => (this.rebuild(), this.wake()));
    listen(document, "visibilitychange", () => (document.hidden ? this.halt() : this.wake()));
    listen(this.reduced, "change", () => this.wake());
    const size = new ResizeObserver(() => this.fit(this.quality));
    size.observe(canvas);
    this.off.push(() => size.disconnect());
    if (options.auto !== false) this.start();
  }
  /** Tuvalin boyu değişince içi silinir; aynı karede yeniden çizilmezse bir an kararır. */
  private fit(quality: number): void {
    this.quality = quality;
    this.scene.measure(quality);
    this.skyStill = false;
    if (this.scene.ready && this.on && !document.hidden && !this.lost) this.draw(0);
    this.wake();
  }
  private rebuild(): void {
    const { scene } = this;
    scene.build();
    scene.measure(this.quality);
    this.skyStill = false;
    // Yankı hep açık gözün biçimidir; o ve projektör bir kez hazırlanır.
    const awake = lids();
    pose({ lid: 0, tilt: 0, smile: 0, brow: 0 }, awake);
    strip(awake.upper, WHITE, scene.threads, ECHO_AT);
    strip(awake.lower, WHITE, scene.threads, ECHO_AT + 1);
    beam(this.trail);
    strip(this.trail, beamPaint, scene.threads, BEAM);
    this.face.lid = NaN;
  }

  // ---- Dışarıdan verilenler ----

  get mood(): Mood {
    return this.to;
  }
  set mood(mood: Mood) {
    if (mood === this.to) return;
    this.to = mood;
    // Arama yalnızca düşünürken sürer; onay, cevabı söylenirken de bekler.
    if (mood !== "thinking" && this.acts.playing(WORK.search)) this.release();
    if (!this.calm) {
      if (mood === "error") this.life.flinch();
      if (mood === "asleep") this.act(DOZE);
      this.nextWhim = mood === "asleep" ? 10 : 45;
    }
    this.wake();
  }
  /** Bir anlık duygu; hangi hâlde olursa olsun üstüne biner, sonra kendiliğinden geçer. `side`: -1 sola bakarak */
  feel(name: Feeling, side: 1 | -1 = 1): void {
    if (this.pass && !this.calm) this.later = () => this.feel(name, side);
    if (this.calm || this.sign || this.pass) return;
    const { act, size, speed } = feeling(name, this.tone);
    this.act(act, size, speed, side);
    this.idle = 0;
    this.wake();
  }
  /**
   * İş anı (`work.ts`); en çok bir saniye sürer, hiçbir işi bekletmez. `search` ile `ask` cevabı gelene ya da `release`
   * çağrılana kadar bekler. `at`: kıvılcımın gittiği yer (`ask`) ya da geldiği düğme (`yes`), tuvalde CSS pikseli. Söz,
   * kıvılcım varınca biter; çizim duruyorsa ya da az harekette hemen.
   */
  work(task: Task, at?: { x: number; y: number }, side: 1 | -1 = 1): Promise<void> {
    const act: Act = WORK[task];
    if (this.calm || this.sign || this.pass || (this.options.auto !== false && !this.running)) {
      // Cevap çizilmese de soru işareti kalkar: oyun sürerken verilen cevaptan sonra gözde takılı kalmasın.
      if (act.hold === undefined) this.acts.release();
      return Promise.resolve();
    }
    this.arrived();
    // Bulunan şey, atılan ipliğin olduğu yandan gelir.
    this.act(act, this.tone === "serious" ? 0.6 : 1, 1, task === "found" && this.acts.playing(WORK.search) ? this.acts.side : side);
    this.aim = at;
    this.from = this.comet;
    // Görünen işaret (soru işareti) yenisine bükülür; görünmüyorsa her şey sesin halkasından başlar.
    if (this.acts.value("glyph") < 0.05) this.glyph.set("loop", 0);
    this.idle = 0;
    this.wake();
    return new Promise((done) => (this.touched = done));
  }
  /** Bekleyen iş anını bırakır: arama bitti ya da onay başka yoldan verildi. */
  release(): void {
    this.acts.release();
    this.wake();
  }
  private arrived(): void {
    const { touched } = this;
    this.touched = undefined;
    touched?.();
  }
  /** Kendiliğinden gelen küçük an: uyurken bir düş, uyanıkken gözün izlediği ateşböceği. Deneme sayfası elle çağırır. */
  whim(): void {
    if (this.calm || this.acts.busy || this.room || this.pass) return;
    const { random } = this;
    const asleep = this.to === "asleep";
    if (asleep) this.act(DREAMS[Math.floor(random() * DREAMS.length)]!);
    else this.act(FIREFLY, 1, 1, random() < 0.5 ? -1 : 1);
    this.nextWhim = asleep ? 22 + random() * 25 : 110 + random() * 130;
    this.wake();
  }
  /** Açık modun ışığı, göz hâli ve geçişinin biçimi (`shifts.ts`); `null` modsuz. */
  set theme(theme: Theme | null) {
    // İlk kareden önce: uygulama açık bir modla başlıyorsa açılış doğrudan o renkle yapılır.
    if (!this.scene.ready || (this.sign && this.sign.at < 1)) this.tint.jump(theme ?? PLAIN);
    else if (this.tint.set(theme ?? PLAIN)) this.shift();
  }
  private shift(): void {
    if (!this.calm && !this.sign) this.act(this.tint.shift);
    this.idle = 0;
    this.wake();
  }
  private act(act: Act, size = 1, speed = 1, side = 1): void {
    this.acts.play(act, size, speed, side);
    this.life.steady((act.hold ?? act.time) / speed + 0.5);
  }
  /** Son istenen modun yazısı bu kadar saniye sonra gelmeli; az harekette hemen. */
  get textIn(): number {
    return this.calm || this.sign ? 0 : this.tint.shift.text;
  }
  get calm(): boolean {
    return this.forced ?? this.reduced.matches;
  }
  set calm(on: boolean | undefined) {
    this.forced = on;
    this.wake();
  }
  get pace(): Pace {
    return this.rhythm;
  }
  /** "light": saniyede ~12 kare; "game": son karede durur. Sahne daha hiç çizilmediyse önce hazırlanır, tek kare çizer. */
  set pace(pace: Pace) {
    if (pace === this.rhythm) return;
    this.rhythm = pace;
    if (pace === "game" && this.scene.ready) this.halt();
    else this.wake();
  }
  /** Bölümün ışıktan çizgileri: her karede çağrılır, tele yazdığı gözün arkasına çizilir. Kıpırdadığı sürece `true` döner. */
  set guest(draw: ((wire: Wire, dt: number) => boolean) | undefined) {
    this.guest_ = draw;
    this.wake();
  }
  /** Bakılacak yer: -1 sol/üst, 1 sağ/alt. Kamera kullanıcının yerini buraya verir. */
  look(x: number, y: number): void {
    this.life.look(x, y);
    this.wake();
  }
  /** Tuvaldeki bir noktaya bakar (CSS pikseli). */
  lookAt(px: number, py: number): void {
    const { w, h } = this.scene;
    const eye = this.seat;
    const soft = (d: number, far: number) => d / Math.hypot(d, far);
    this.look(soft(px - eye.x, w * 0.3), soft(py - eye.y, h * 0.4));
  }
  /** Gözün ana ekrandaki yeri; ilk seferde, az harekette ve `now` ise hemen, sonra süzülerek. `null` tasarımdaki yeri */
  place(spot: Spot | null, now = false): void {
    const { scene } = this;
    if (!now && spot?.x === scene.spot?.x && spot?.y === scene.spot?.y && spot?.unit === scene.spot?.unit) return;
    const first = now || !scene.spot || !scene.ready || this.calm;
    scene.spot = spot ?? undefined;
    if (first) scene.settle(1);
    this.wake();
  }
  lookAway(): void {
    this.life.release();
    this.wake();
  }
  blink(): void {
    if (this.calm) return;
    this.life.blink();
    this.wake();
  }

  /**
   * Açılış imzası: kıvılcım, altın halka, işaret, uyanan göz. "full" 3,7 sn, "short" 1,3 sn. Göz uyanınca biter; az
   * harekette hemen. Kullanıcıyı bekletmez: `skip` hızlandırır, komutlar bu sırada da çalışabilir.
   */
  open(score: "full" | "short" = "full"): Promise<void> {
    return this.play(score, 1);
  }
  /** Kapanış, açılışın tersi. Bitince ekran karanlıktır; `open` yeniden uyandırır. */
  close(): Promise<void> {
    return this.play("close", -1);
  }
  /** Açılışı kesmeden hızlandırır. */
  skip(): void {
    if (this.sign?.way === 1) this.sign.hurry = true;
  }
  private play(score: ScoreName, way: 1 | -1): Promise<void> {
    this.sign?.done();
    this.sign = undefined;
    this.idle = 0;
    this.face.lid = NaN;
    if (this.calm || this.rhythm === "game") {
      this.refresh();
      return Promise.resolve();
    }
    return new Promise((done) => {
      this.sign = { score, at: way > 0 ? 0 : SCORES[score].end, way, speed: 1, hurry: false, done };
      this.life.hush(way > 0 ? 9 : 99);
      this.wake();
    });
  }

  /** Bir bölümün kapısı. Söz, o ekranın yazıları gelecekken biter; kapı arkada tamamlanır. */
  enter(door: Door, { eye, spots = [], ready, reveal, quick }: Arrival = {}): Promise<void> {
    return this.go({ door, plan: DOORS[door], to: this.corner(eye), spots, ready, reveal, speed: quick ? 1.35 : 1 });
  }
  /** Süren kapı bitince çözülür; kapı yoksa boştur. */
  get landing(): Promise<void> | undefined {
    return this.pass && new Promise((done) => this.awaited.push(done));
  }
  leave(): Promise<void> {
    return this.go({ door: undefined, plan: undefined, to: this.home, spots: [], ready: undefined, reveal: undefined, speed: 1 });
  }
  /** Kapısız: uygulama o ekranda açıldı ya da pencere gizliyken oraya geçildi. */
  be(door: Door | undefined, eye?: Box): void {
    this.arrive();
    const seat = this.corner(eye);
    this.room = door && { door, seat, goal: seat, spots: [], born: 1, grow: 0, hidden: false };
    this.hush = door && !DOORS[door].glide ? 1 : 0;
    this.refresh();
  }
  /** Bölümün kutuları belli oldu ya da değişti; göz yeni yerine süzülür. */
  sit({ eye, spots }: Pick<Arrival, "eye" | "spots">): void {
    const { pass, room } = this;
    if (pass && !pass.back) {
      if (eye && pass.door) pass.to = seatOf(eye);
      if (spots) pass.spots = spots;
    } else if (room) {
      if (spots) room.spots = spots;
      if (eye) room.goal = seatOf(eye);
      if (this.calm || !room.born || !this.running) room.seat = room.goal;
    }
    this.refresh();
  }
  /** Bölümdeki göz kapanır: çizgileri ortaya toplanır. Oyun sürerken ekranda yalnızca oyun vardır. */
  hide(): void {
    if (this.pass?.door) this.pass.blind = true;
    else if (this.room) this.unfurl(this.room, undefined, false);
  }
  /** Bölümdeki göz verilen kutuda uyanır; başka yerde açıksa önce orada kapanır. */
  wakeAt(eye: Box): void {
    if (this.pass?.door) Object.assign(this.pass, { to: seatOf(eye), blind: false });
    else if (this.room) this.unfurl(this.room, seatOf(eye), true);
  }
  private unfurl(room: Room, seat: Seat | undefined, open: boolean): void {
    const away = seat && room.born > 0 && Math.hypot(seat.x - room.seat.x, seat.y - room.seat.y) > 1;
    if (seat && !away) room.seat = room.goal = seat;
    room.hidden = !open;
    room.next = away ? seat : undefined;
    room.grow = open && !away ? 1 / WAKE : -1 / SHUT;
    if (this.calm || (this.options.auto !== false && !this.running)) while (room.grow) this.unveil(1);
    this.refresh();
  }
  private unveil(dt: number): void {
    const { room } = this;
    if (!room) return;
    const { seat, goal } = room;
    if (seat !== goal) {
      const k = reach(dt, 0.13);
      const near = Math.hypot(goal.x - seat.x, goal.y - seat.y) < 0.3 && Math.abs(goal.scale / seat.scale - 1) < 0.002;
      room.seat = near ? goal : { x: mix(seat.x, goal.x, k), y: mix(seat.y, goal.y, k), scale: mix(seat.scale, goal.scale, k) };
    }
    if (!room.grow) return;
    room.born = clamp(room.born + room.grow * dt);
    if (room.born !== (room.grow > 0 ? 1 : 0)) return;
    room.grow = room.next ? 1 / WAKE : 0;
    room.seat = room.goal = room.next ?? room.goal;
    room.next = undefined;
  }
  private get home(): Seat {
    const { eye, unit } = this.scene;
    return { x: eye.x, y: eye.y, scale: unit };
  }
  private corner(eye: Box | undefined): Seat {
    return seatOf(eye ?? { x: 32, y: this.scene.h - 110, w: 128, h: 73.6 });
  }
  /** Gözün şimdiki yeri */
  private get seat(): Seat {
    return this.stance().seat;
  }
  private go(way: Way): Promise<void> {
    const { pass, room } = this;
    if (pass) {
      const [to, from] = pass.back ? [room?.door, pass.door] : [pass.door, room?.door];
      if (way.door === to) return pass.shown ? Promise.resolve() : new Promise((done) => (pass.done = both(pass.done, done)));
      // Kapı açılırken vazgeçilirse aynı yoldan dönülür; dönerken yeniden istenirse kaldığı yerden sürer.
      if (way.door === from && (pass.back || !pass.shown)) {
        pass.done();
        if (pass.back) Object.assign(pass, way);
        // Bölüm kapanırken yeniden açıldı: yolun sonunda bu kez onun içeriği belirir.
        else Object.assign(pass, { ready: way.ready, reveal: way.reveal });
        Object.assign(pass, { back: !pass.back, shown: false });
        return new Promise((done) => (pass.done = done));
      }
    } else if (room?.door === way.door) return Promise.resolve();
    const { from, rest } = pass ? this.cut(pass) : { from: this.seat, rest: 0 };
    return new Promise((done) => {
      const next: Pass = { ...way, t: 0, wait: 0, back: false, from, rest, inside: !!this.room && !DOORS[this.room.door].glide, blind: false, shown: false, done };
      this.pass = next;
      this.idle = 0;
      this.arrived();
      // Çizim durmuşken (gizli pencere, oyun) ve az harekette bekletmez.
      if (this.calm || (this.options.auto !== false && !this.running)) return this.arrive();
      const face = way.plan ? way.plan.face : next.inside ? undefined : RETURN;
      if (face) this.act(face, 1, way.speed);
      this.wake();
    });
  }
  /** Süren kapı yarıda bırakılır; yeni yol gözün ya da halkanın o anki yerinden başlar. `rest`: gözün hâlâ ne kadar yakın olduğu */
  private cut(pass: Pass): Pick<Pass, "from" | "rest"> {
    const { room } = this;
    const { seat, at, born, corner } = this.stance();
    const ring = this.ring(pass);
    this.arrive();
    if (!pass.back && !pass.plan && pass.inside) return { from: pass.to, rest: 1 - part(pass.t, BACK.dive) };
    // Gözün içine daha girilmemişti: çıkılan ekranda sayılır.
    if (pass.plan?.dive && !corner) this.room = room;
    else if (corner && born < 1 && this.room) {
      this.room.born = 0;
      return { from: ring, rest: 0 };
    }
    return { from: seat, rest: at };
  }
  /** Halkanın o anki yeri; halka bir kutuya katlanmışsa kutunun ortası */
  private ring({ spots: [spot] }: Pass): Seat {
    const { hoop, scene: { w, h } } = this;
    if (hoop) return { x: hoop.x, y: hoop.y, scale: hoop.out / EYE.iris.r };
    return { x: spot ? spot.x + spot.w / 2 : w / 2, y: spot ? spot.y + spot.h / 2 : h * 0.43, scale: (Math.min(w, h) * 0.017) / EYE.iris.r };
  }
  /** Süren kapı hemen biter. */
  private arrive(): void {
    const { pass } = this;
    if (!pass) return;
    this.settleIn(pass);
    this.refresh();
  }
  /** Gözün yanından geçilip içeri girilen bölüm mü; sohbette göz yerinde kalır. */
  private get within(): boolean {
    const { pass, room } = this;
    if (pass) return pass.plan ? !pass.plan.glide && pass.t >= (pass.inside ? 0 : pass.plan.dive![1]) : pass.inside && pass.t < BACK.dive[0];
    return !!room && !DOORS[room.door].glide;
  }
  /**
   * Gözün o anki yeri, içine dalmanın payı (0-1) ve açıklığı (köşede yeniden doğarken). `hub`: dalgaların yayıldığı yer,
   * `corner`: çizilen göz köşedeki küçük gözdür
   */
  private stance(): { seat: Seat; at: number; born: number; hub: { x: number; y: number }; glide: number; corner: boolean } {
    const { pass, room, scene, home } = this;
    if (!pass) return { seat: room?.seat ?? home, at: 0, born: room?.born ?? 1, hub: room?.seat ?? home, glide: 0, corner: !!room };
    const { t, plan, from, to, inside } = pass;
    const middle = { x: scene.w / 2, y: scene.h * 0.42 };
    const glide = plan?.glide ?? (!plan && !inside ? DOORS.sohbet.glide : undefined);
    const rest = pass.rest * (1 - smooth(t / 0.35));
    if (glide && !inside) {
      const seat = slide(from, to, part(t, glide), scene.h);
      return { seat, at: rest, born: 1, hub: seat, glide: part(t, glide), corner: false };
    }
    // Oyun sürerken göz kapalıdır; bölümden çıkarken bir an açılmaz.
    const shut = (room?.born ?? 1) * (1 - part(t, BACK.shut));
    if (!plan) {
      const born = shut;
      return born ? { seat: from, at: 0, born, hub: from, glide: 0, corner: true } : { seat: to, at: 1 - part(t, BACK.dive), born: 1, hub: to, glide: 0, corner: false };
    }
    if (inside) {
      const born = shut;
      if (born) return { seat: from, at: 0, born, hub: middle, glide: 0, corner: true };
    } else {
      const at = Math.max(rest, part(t, plan.dive!));
      if (at < 1) return { seat: from, at, born: 1, hub: from, glide: 0, corner: false };
    }
    // Bölümden sohbete geçerken göz orada doğar.
    const born = pass.blind ? 0 : part(t, plan.wake ?? [0.2, 0.5]);
    return { seat: to, at: 0, born, hub: born ? to : middle, glide: 0, corner: true };
  }

  start(): void {
    this.on = true;
    this.wake();
  }
  stop(): void {
    this.on = false;
    this.halt();
  }
  dispose(): void {
    this.stop();
    this.pass?.done();
    this.sign?.done();
    this.off.forEach((fn) => fn());
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
  /** Ekran kartı sahneyi elinden aldı; geri verirse kendiliğinden sürer. */
  get lost(): boolean {
    return this.gl.isContextLost();
  }
  /** Denemede bakılır. */
  get debug() {
    const { lid, x, y, pupil } = this.life;
    return { quality: this.quality, tempo: this.tempo, drift: this.drift, running: this.running, sign: this.sign?.at, lid, x, y, pupil };
  }

  // ---- Döngü ----

  private get running(): boolean {
    return !!this.raf || this.nap !== undefined;
  }
  private get stopped(): boolean {
    return !this.on || document.hidden || (this.rhythm === "game" && this.scene.ready) || this.gl.isContextLost();
  }
  /** Çizim durduysa ya da seyrekse hemen bir kare ister. */
  private wake(): void {
    if (this.raf || this.stopped) return;
    if (this.nap === undefined) this.last = 0;
    clearTimeout(this.nap);
    this.nap = undefined;
    this.hot = true;
    this.raf = requestAnimationFrame(this.tick);
  }
  /** Yer değişti: çizim sürüyorsa sıradaki kare, oyun yüzünden durmuşsa yalnızca bir kare. */
  private refresh(): void {
    this.wake();
    if (!this.on || this.rhythm !== "game" || !this.scene.ready || document.hidden || this.lost) return;
    // Tek karede yol alınmaz: ışıklar yerine geçer, tozlar uzamaz.
    this.hush = this.within ? 1 : 0;
    this.step(0);
  }
  private halt(): void {
    cancelAnimationFrame(this.raf);
    clearTimeout(this.nap);
    this.nap = undefined;
    this.raf = 0;
    this.arrive();
    if (this.sign) this.settle();
    this.arrived();
  }
  private tick = (time: number): void => {
    this.raf = 0;
    if (!this.scene.ready && !this.scene.prepare()) {
      this.raf = requestAnimationFrame(this.tick);
      return;
    }
    const gap = this.last ? time - this.last : 0;
    // Hızlı ekranda da saniyede 60'tan çok çizilmez. Bölümde modelle aynı karede çizilir.
    if (gap && (gap < GAP.full - 4 || (this.paired && !beat(time)))) {
      this.raf = requestAnimationFrame(this.tick);
      return;
    }
    this.last = time;
    this.hot = false;
    // Çizimden önce bakılır: ölçü değişince tuval silinir. Seyrek çizimden çıkarken ilk aralık uzundur; o, yetişememek değildir.
    if (gap && this.steady) this.judge(gap);
    // Kapıda bir kerelik takılma (ekran kurulurken) atlanmaz, hareket kaldığı yerden sürer; bilgisayar hep yavaşsa zaman olduğu gibi akar.
    const most = this.pass && this.before < STUCK ? STUCK / 1000 : 0.1;
    // Dinlenirken geçen süre yalnızca gözün saatine yazılır; hareketi baştan başlar.
    const slept = this.napped ? Math.max(0, gap / 1000 - 1 / 60) : 0;
    this.napped = false;
    this.before = slept ? 0 : gap;
    if (slept) {
      this.life.pass(slept, this.pose);
      if (this.idle) this.idle += slept;
    }
    let rested = false;
    try {
      rested = this.step(slept ? 1 / 60 : clamp(gap / 1000 || 1 / 60, 0, most));
    } catch (error) {
      this.stop();
      return this.options.onfail?.(error);
    }
    // Adım sırasında yeni kare istenmiş olabilir (konuk çizim göze bakacağı yeri gösterir): saat yine bu kareden sürer,
    // yoksa hareket geçen süreyle değil ekranın hızıyla akar.
    this.last = time;
    this.paired = false;
    const { tempo } = this;
    this.steady = tempo === "full";
    // Adım sırasında biri yeni kare istemiş ya da çizimi durdurmuş olabilir. Hareketsizken geçiş bitince, kapanışta ekran
    // kararınca bir daha çizilmez.
    if (this.raf || this.stopped || (rested && (this.calm || this.asleep))) return;
    if (tempo === "full") return void (this.raf = requestAnimationFrame(this.tick));
    this.napped = tempo === "still";
    this.paired = !!this.room && (tempo === "calm" || tempo === "still");
    const wait = tempo === "still" ? Math.max(GAP.calm, Math.min(NAP, this.due) * 1000) : GAP[tempo];
    this.nap = setTimeout(() => {
      this.nap = undefined;
      this.raf = requestAnimationFrame(this.tick);
    }, wait - 12);
  };
  /** Dinlenen gözün kıpırdamasına kalan süre (sn); kapalıyken hiç kıpırdamaz. */
  private get due(): number {
    return this.room?.born && this.to !== "asleep" ? this.life.due(this.pose) : Infinity;
  }
  /** Kapanış bitti; ekran karanlık */
  private get asleep(): boolean {
    return this.sign?.way === -1 && this.sign.at <= 0;
  }
  private get tempo(): keyof typeof GAP | "still" {
    const light = this.rhythm === "light" && "light";
    const { to, life, tint, acts, pass, room, sign, waves } = this;
    if (this.hosting || room?.grow) return light || "full";
    const still = to === "waiting" || to === "off" || to === "lost" || to === "asleep";
    if (acts.slow && still) return light || "calm";
    // Bölümde asıl iş kameranın ve modelindir, göz de küçüktür: yarım tempo yeter.
    const aside = !pass && !!room && !DOORS[room.door].glide;
    const full = light || (aside ? "calm" : "full");
    if (!still || this.hot || this.settling || life.moving || tint.busy || acts.busy || pass || room?.seat !== room?.goal || (sign && !this.asleep) || waves.some((w) => w.at < 1.6)) return full;
    if (!this.drift) return this.due ? "still" : light || "calm";
    if (to === "asleep") return this.now.lid === 1 ? "asleep" : full;
    if (light || aside) return "light";
    return this.idle > QUIET_AFTER ? "quiet" : this.idle > 0 ? "calm" : "full";
  }

  /** Yarım saniyenin ortalamasına bakar: yetişemiyorsa çizimi küçültür, rahatsa geri büyütür. */
  private judge(gap: number): void {
    if (this.gaps.push(gap) > 1200) this.gaps.shift();
    this.pace_.sum += Math.min(gap, 60);
    if (++this.pace_.frames < 40) return;
    const mean = this.pace_.sum / this.pace_.frames;
    this.pace_ = { sum: 0, frames: 0 };
    const next = mean > 21 ? this.quality + 1 : mean < 17.5 ? this.quality - 1 : this.quality;
    if (next === this.quality || !QUALITY[next]) return;
    // Büyütünce yeniden yavaşlıyorsa arası her seferinde açılır; kısa bir yoğunluk ise gözü bulanık bırakmaz.
    if (next < this.quality && this.clock < (this.tired.get(next)?.until ?? 0)) return;
    if (next > this.quality) {
      const wait = Math.min(600, (this.tired.get(this.quality)?.wait ?? 7.5) * 2);
      this.tired.set(this.quality, { until: this.clock + wait, wait });
    }
    this.quality = next;
    this.scene.measure(next);
    // Boyu değişen gökyüzünün resmi boştur; göz dinlenirken de yeniden çizilir.
    this.skyStill = false;
  }

  /** `dt` saniye ilerler ve çizer; görünüş yerine oturduysa `true`. */
  step(dt: number): boolean {
    if (!this.scene.ready) {
      this.scene.finish();
      this.options.onready?.();
    }
    const { calm, now, life, acts } = this;
    this.settling = !this.scene.settle(reach(dt, 0.22));
    const rested = ease(now, LOOKS[this.to], reach(dt, calm ? 0.12 : 0.24));
    const level = clamp(this.level);
    this.idle = rested && !level && (this.to === "waiting" || this.to === "off" || this.to === "lost" || (this.room && this.to === "asleep")) ? this.idle + dt : 0;
    const resting = !!this.room && !this.pass && !this.hosting && this.idle > REST_AFTER;
    this.drift += ((resting ? 0 : 1) - this.drift) * reach(dt, resting ? 0.9 : 0.35);
    if (resting && this.drift < 0.02) this.drift = 0;
    const flow = dt * this.drift;
    this.voice += (level - this.voice) * reach(dt, level > this.voice ? 0.035 : 0.11);
    if (this.tint.step(dt)) this.shift();
    const { from, to, shift } = this.tint;
    const eye = smooth(this.tint.part(shift.eye));
    const look = Object.assign(this.pose, now);
    look.lid += mix(from.lid, to.lid, eye) * now.bond;
    look.pupil *= 1 + (mix(from.pupil, to.pupil, eye) - 1) * now.bond;
    if (calm) {
      acts.stop();
      this.arrived();
      life.still(look);
    } else {
      this.glyph.step(dt);
      acts.step(dt, {
        wave: (w) => this.wave(w),
        blink: (slow) => life.shift(slow),
        glyph: (name, time, written) => this.glyph.set(name, time, written),
        touch: () => this.arrived(),
      });
      this.reel += dt * 15 * acts.value("reel");
      // Gözbebeği `life` içinde ağır uyar; hareketin payı çizerken eklenir.
      for (const k in acts.now) if (k in look && k !== "pupil") look[k as keyof Look] += acts.value(k as Lever);
      look.lid = Math.min(1, look.lid);
      this.clock += flow;
      this.skyClock += flow * look.flow;
      // Kullanıcı başka işteyken göz daha seyrek bakınır ve kırpar.
      life.rest = Math.max(clamp((this.idle - QUIET_AFTER) / 20), 1 - this.drift) * 1.5;
      look.blink *= 1 - 0.35 * (1 - this.drift);
      life.step(dt, look, this.voice);
      this.turn(dt);
      this.sing(dt);
      // Boşta geçen her saniye sayılır; başka programa bakılırken gelmez.
      if ((this.idle || this.to === "asleep") && this.rhythm === "full" && (this.nextWhim -= dt) < 0 && this.options.auto !== false) this.whim();
      this.flash(flow);
      for (const wave of this.waves) wave.at += dt;
      this.steaming = acts.value("steam") > 0.001 ? this.steaming + dt : 0;
      this.travel(dt);
      this.unveil(dt);
      this.unfold(dt);
    }
    this.draw(calm ? 0 : dt);
    return (rested || this.asleep) && !this.tint.busy && Math.abs(level - this.voice) < 0.01;
  }

  /** Düşünürken irisin iki halkası ayrı yöne döner; bitince birbirine yeniden kenetlenir. */
  private turn(dt: number): void {
    const { pose: now } = this;
    this.spin += (now.spin - this.spin) * reach(dt, 0.35);
    this.inner += this.spin * 1.5 * dt;
    this.outer += this.spin * 0.8 * dt;
    if (this.to !== "thinking") {
      const twist = this.inner + this.outer;
      this.inner += (Math.round(twist / (2 * Math.PI)) * 2 * Math.PI - twist) * reach(dt, 0.5);
    }
    this.comet += dt * 4.2;
    this.pulse += dt * (5 + 4 * this.voice);
  }

  /** Sesin son anlarını saklar: ses gözden dışarı doğru yayılır. */
  private sing(dt: number): void {
    const loud = this.voice * this.pose.voice;
    this.echoAt -= dt * 30;
    while (this.echoAt < 0) {
      this.echo.copyWithin(1, 0);
      this.echoAt += 1;
    }
    this.echo[0] = loud;
  }

  /** Kutup ışığının ara sıra, bir yerinde parlaması */
  private flash(dt: number): void {
    const { random } = this;
    for (const f of this.flares) {
      f.at += dt;
      f.x += f.move * dt;
    }
    this.nextFlare -= dt * this.pose.flow;
    if (this.nextFlare > 0) return;
    this.nextFlare = 4 + random() * 8;
    const f = this.flares.reduce((a, b) => (b.at > a.at ? b : a));
    // Kenarlara yakın parlar; ortası gözündür.
    const side = random() < 0.5 ? 0.04 + random() * 0.24 : 0.72 + random() * 0.24;
    Object.assign(f, { x: side, wide: 0.07 + random() * 0.09, at: 0, rise: 0.9 + random() * 0.8, fall: 1.6 + random() * 1.4, power: 1.1 + random() * 1.2, move: (random() - 0.5) * 0.05 });
  }

  private wave(wave: Wave): void {
    Object.assign(this.waves.reduce((a, b) => (b.at > a.at ? b : a)), { at: 0, fade: 0.7, from: 0, line: 0 }, wave);
  }

  private travel(dt: number): void {
    const { pass, room } = this;
    const at = !pass || pass.back ? room?.door : pass.shown ? pass.door : undefined;
    this.hush += ((at && !DOORS[at].glide ? 1 : 0) - this.hush) * reach(dt, 0.4);
    if (!pass) return;
    const { plan } = pass;
    const { show, time } = plan ?? (pass.inside ? BACK : RETURNED);
    if (pass.back) {
      pass.t -= dt * TURN_BACK;
      if (!pass.shown && pass.t < show * 0.3) this.reach(pass);
      if (pass.t > 0) return;
      this.pass = undefined;
      // Yarıda kesilmiş bir gidişten dönüldüyse göz köşesinde daha açılmamıştır.
      if (room && !room.hidden && !room.born) room.grow = 1 / WAKE;
      this.bare(pass);
      return this.landed();
    }
    const held = plan?.hold !== undefined && pass.t >= plan.hold;
    if (held && pass.ready?.() === false) pass.wait += dt;
    else {
      if (held) this.bare(pass);
      pass.t += dt * pass.speed;
    }
    if (!pass.shown && pass.t >= show) this.reach(pass);
    if (pass.t >= time) this.settleIn(pass);
  }
  /** Gidilen ekranın yazıları gelsin. */
  private reach(pass: Pass): void {
    pass.shown = true;
    pass.done();
  }
  /** İçerik belirsin; yalnızca bir kez söylenir. */
  private bare(pass: Pass): void {
    pass.reveal?.((SCAN[1] - SCAN[0]) / pass.speed);
    pass.reveal = pass.ready = undefined;
  }
  private settleIn(pass: Pass): void {
    this.pass = undefined;
    const { door, to, spots, back, blind } = pass;
    if (!back) this.room = door && { door, seat: to, goal: to, spots, born: blind ? 0 : 1, grow: 0, hidden: blind };
    this.bare(pass);
    this.reach(pass);
    this.landed();
  }
  private landed(): void {
    const { later } = this;
    this.later = this.hoop = undefined;
    later?.();
    for (const done of this.awaited.splice(0)) done();
  }

  private unfold(dt: number): void {
    const { sign } = this;
    if (!sign || this.asleep) return;
    const score = SCORES[sign.score];
    const before = sign.at;
    sign.speed += ((sign.hurry ? HURRY : 1) - sign.speed) * reach(dt, 0.06);
    sign.at = clamp(sign.at + sign.way * dt * sign.speed, 0, score.end);
    if (sign.way < 0) {
      if (sign.at <= 0) sign.done();
      return;
    }
    for (const [at, moment] of moments(score)) {
      if (at < before || at >= sign.at) continue;
      if (moment === "beat") this.wave({ speed: 1050, wide: 190, power: 2.2, push: 700 });
      // Uyanınca önce kullanıcıya bakar, sonra ağırca bir kez kırpar.
      if (moment === "awake") this.life.greet();
      this.onmoment?.(moment);
    }
    if (sign.at >= score.end) this.settle();
  }
  private settle(): void {
    const { sign } = this;
    if (!sign) return;
    if (sign.way > 0) this.sign = undefined;
    else sign.at = 0;
    this.face.lid = NaN;
    sign.done();
  }

  // ---- Çizim ----

  /** Ekranın kenarları: tasarımın ölçüsüyle, tasarımdaki gözden */
  private bounds({ x, y, scale }: Seat = { ...this.scene.eye, scale: this.scene.unit }) {
    const { w, h } = this.scene;
    return { left: -x / scale, right: (w - x) / scale, top: -y / scale, bottom: (h - y) / scale };
  }

  private draw(dt: number): void {
    const { scene, pose: now, clock, voice, tint, acts, calm, pass, room, wire } = this;
    const { unit, dense, w, h } = scene;
    const { sign } = this;
    const { seat: eye, at, born, hub, glide, corner } = this.stance();
    const s: Stage = sign ? stage(SCORES[sign.score], sign.at) : born < 1 ? waking(born) : AWAKE;
    const atHome = !pass && !room;

    // Dalış: gözbebeği bütün ekranı örtene kadar üstel büyür. Girerken hızlanır, dönerken yavaşlayarak yerine oturur.
    const go = at ** 2.4;
    const cover = Math.hypot(Math.max(eye.x, w - eye.x), Math.max(h / 2, 1)) / (76 * WIDE * eye.scale);
    const zoom = Math.exp(Math.log(cover * 1.12) * go) * (1 - 0.035 * Math.sin(Math.PI * clamp(at * 4)) * (pass?.door ? 1 : 0));
    // Bölümün içindeyken ışıklar derinde kalır.
    const inner = this.within ? 1 : go;
    const deep = 1 / (1 + 0.45 * inner);
    const rush = dt ? clamp((this.deep / deep - 1) / dt, -3, 3) * 2.4 : 0;
    this.deep = deep;
    const visible = at < 1 && born > 0;
    const near = 1 - smooth(at * 1.8);

    // Uyanıkken hafifçe süzülür; uykuda soluk alıp verir, ışıklar da onunla kabarır.
    const breath = calm ? 0 : now.breath * Math.sin(clock * 1.45);
    const float = calm ? 0 : Math.sin(clock * 0.8) * 2.2 * (1 - now.breath) - 6 * breath;
    const squash = acts.value("squash") + 0.012 * breath;
    const home = mix(eye.y + (float + now.rise) * eye.scale, h / 2 - MARK.middle * MARK.scale * eye.scale, s.mark);
    const swell = (1 + now.near) * (1 + (calm ? 0 : 0.006 * Math.sin(clock * 0.8 + 0.9)) + 0.012 * voice * now.voice + 0.01 * breath);
    const place: Values = {
      uRes: [w * dense, h * dense],
      uCenter: [(eye.x + acts.value("sway") * eye.scale) * dense, mix(home, h / 2, smooth(go)) * dense],
      uSquash: [1 - 0.6 * squash, 1 + squash],
      uRoll: [Math.cos(now.roll), Math.sin(now.roll)],
      uScale: eye.scale * dense * zoom * mix(swell, MARK.scale * s.zoom, s.mark),
    };
    const echo: Values = { uEcho: this.echo, uEchoAt: this.echoAt };
    // Tozlar ekranın ortasına göre yaşar; içeri girerken onunla birlikte ortalanır. Gözün onlara göre yeri ve küçüklüğü:
    const base = { x: scene.eye.x, y: mix(scene.eye.y, h / 2, smooth(inner)), scale: unit };
    const small = eye.scale / unit;
    const [offX, offY] = [(eye.x - base.x) / unit, (mix(eye.y, h / 2, smooth(go)) - base.y) / unit];
    const waves = this.waves.map(({ at, from, speed, wide, power, push, fade }) => {
      const r = from + at * speed;
      const left = at > 6 || r < 0 ? 0 : Math.exp(-at / fade);
      return { r, wide, power: power * left, push: push * left };
    });

    const { shift } = tint;
    const turn = smooth(tint.part(shift.light));
    const reveal = s.reveal * (1 - acts.value("dark"));
    const count = QUALITY[this.quality]!.dust;
    const flow = dt * this.drift;
    const edges = this.bounds(base);
    // Kod satırları rengin sınırıyla birlikte yazılır; öteki biçimlerin çizildiği yeri hareket söyler.
    const formed = atHome ? 1 : 0;
    const scan = shift.way !== WAY.across || acts.form !== shift.form ? acts.value("scan") : turn < 1 ? mix(edges.left, edges.right, turn * 1.28 - 0.14) : Infinity;
    if (flow)
      this.dust.step({
        dt: flow, time: clock, look: now, level: voice, ...edges, rush, waves, eye: visible ? (1 - smooth(at * 1.6)) * s.shine : 0, eyeX: offX, eyeY: offY, small,
        form: acts.form, order: acts.value("order") * formed, scan, steam: acts.value("steam"), beam: acts.value("beam") * formed,
        wind: acts.value("wind"), fall: acts.value("fall"), sigh: now.breath * Math.cos(clock * 1.45), fly: [acts.value("fly") * near, acts.value("flyX"), acts.value("flyY")],
      }, count);

    if (this.drift || !this.skyStill) scene.sky({
      uTime: this.skyClock,
      uGain: now.sky * (1 + 0.3 * breath) * (1 + 0.9 * smooth(at)) * (1 - 0.4 * this.hush) * (1 + 0.12 * Math.sin(this.skyClock * 0.31)),
      uReveal: reveal * 1.6,
      uPulse: now.gather * (0.25 + 0.5 * voice),
      uPulseAt: this.pulse * 0.5,
      uFlare: this.flares.flatMap((f) => [f.x, f.wide, f.power * (f.at < f.rise ? smooth(f.at / f.rise) : Math.exp(-(f.at - f.rise) / f.fall)), 0]),
      uRipple: waves.flatMap((v) => [v.r, v.wide, v.power, 0]),
      uEye: [hub.x / w, hub.y / h],
      uSize: [w / unit, h / unit],
      ...echo,
    });
    this.skyStill = !this.drift;

    // Az harekette renk yayılmaz, olduğu yerde değişir.
    const [from, next] = [rgb(tint.from.light), rgb(tint.to.light)];
    const flat = (this.lamp = from.map((x, i) => mix(x, next[i]!, turn)));
    const power = mix(tint.from.power, tint.to.power, turn);
    scene.back(place, {
      uEye: [scene.eye.x / w, scene.eye.y / h],
      uDeep: deep,
      uLight: calm ? flat : from,
      uNext: calm ? flat : next,
      uPower: calm ? [power, power] : [tint.from.power, tint.to.power],
      uTurn: calm ? 1 : turn,
      uWay: shift.way,
      uEdge: calm ? 0 : shift.edge,
      uShade: visible ? s.shine * near : 0,
      uBlush: visible ? now.shy * near : 0,
      uHalo: visible ? (0.02 * now.glow + 0.075 * voice * now.voice + 0.16 * s.flash) * near : 0,
    });

    if (visible && !calm) this.drawBehind(place, near);
    // Kapının kurduğu şey büyük gözün gözbebeğindedir; köşede doğan gözün arkasında kalır.
    wire.clear();
    const hoop = (this.hoop = pass && !calm ? this.build(pass, place, corner ? Infinity : at) : undefined);
    this.hosting = !!this.guest_?.(wire, dt);
    const front = at > 0 || (pass && !glide && born === 1);
    if (visible && front) this.drawEye(s, place, echo, at, born);
    scene.wire(wire);
    if (hoop && hoop.show > 0.003 && hoop.out > 0.5) {
      const rest = corner ? 1 - hoop.fibre * (pass?.blind ? 1 : smooth(born * 1.7)) : 1;
      // Işıması halkayla birlikte küçülür.
      scene.ring({ uRes: [w * dense, h * dense], uCenter: [hoop.x * dense, hoop.y * dense], uSquash: [1, 1], uRoll: [1, 0], uScale: (dense * hoop.out) / 46 }, { uAt: [0, 0], uSpread: 196, uOut: 46, uIn: (46 * hoop.in) / hoop.out, uHot: hoop.hot, uBloom: 0.9, uFibre: hoop.fibre, uShow: hoop.show * rest });
    }
    if (visible && !front) this.drawEye(s, place, echo, at, born);
    const beaming = acts.value("beam") * near * formed;
    if (visible && beaming > 0) scene.thread(BEAM, place, { uOneWay: 0, uDraw: 9, uShape: [0, 1, 0, 0.6 * beaming], uGhost: [...this.pale(0.45), -1], uPulseAt: clock * 0.9 });

    const [old, fresh] = [rgb(tint.from.dust ?? tint.from.light), rgb(tint.to.dust ?? tint.to.light)];
    // Tozlar gözle birlikte büyümez; yanından akıp geçer.
    scene.dust(this.dust.data, count, { ...place, uCenter: [base.x * dense, (base.y + (atHome ? float * unit : 0)) * dense], uScale: unit * dense }, { uLight: old.map((x, i) => mix(x, fresh[i]!, turn)), uStreak: 0.02 + 0.05 * Math.min(1, Math.abs(rush)), uReveal: Math.max(reveal * 1.6, 0.62 * acts.value("beam")) });
  }

  /** Kapının telleri ve altın halkası */
  private build({ plan, t, wait, from, to, inside, spots }: Pass, place: Values, at: number): Hoop | undefined {
    const { w, h, dense } = this.scene;
    const [x, y] = (place.uCenter as number[]).map((v) => v / dense) as [number, number];
    const hole = at > 1 ? { x: from.x, y: from.y, r: Infinity } : { x, y, r: (HOLE * this.wide(at) * (place.uScale as number)) / dense };
    const sight: Sight = { t, w, h, from, seat: to, hole, spots, wait };
    if (plan) return plan.draw(this.wire, sight);
    if (inside) return homeward(this.wire, sight);
    // Sohbetten dönüş, gidişin tersidir: göz ipi geri iter, panel onun ucunda kapanır.
    if (this.room) DOORS[this.room.door].draw(this.wire, { ...sight, from: to, seat: from, t: SLID - t, back: true, spots: this.room.spots });
    return undefined;
  }
  /** Gözbebeğinin büyüklüğü; `at`: gözün içine dalmanın payı */
  private wide(at: number): number {
    return mix(this.life.pupil + this.acts.value("pupil"), WIDE, smooth(at * 1.7));
  }
  /** Göz ya da göze dönen işaret. `at`: gözün içine dalmanın payı, `born`: köşede açılmasının payı */
  private drawEye(s: Stage, place: Values, echo: Values, at: number, born: number): void {
    const { scene, pose: now, life, acts, voice, sign, glyph } = this;
    const look = 1 - smooth(at * 2.5);
    const [see, fx, fy] = [clamp(acts.value("see")), acts.value("flyX"), acts.value("flyY")];
    // Ateşböceği varken bakış ondadır: yakınken hızla, uzaklaştıkça az döner.
    const [seeX, seeY] = acts.value("fly") ? [(GAZE.x * fx) / Math.hypot(fx, 330), (GAZE.y * fy) / Math.hypot(fy, 150)] : [acts.value("seeX"), acts.value("seeY")];
    const [x, y] = [mix(life.x, seeX, see), mix(life.y, seeY, see)];
    const lid = Math.max(life.lid * look, 1 - smooth((born - 0.3) / 0.7));
    this.shape(s, { lid, tilt: now.tilt * look, smile: now.smile * look, brow: now.brow * look });

    const { ring, spark } = s;
    if (ring.show > 0.003 && ring.out > 0)
      scene.ring(place, { uAt: [0, 0], uSpread: ring.out + 150, uOut: ring.out, uIn: ring.in, uHot: ring.hot, uBloom: ring.bloom, uFibre: ring.fibre, uShow: ring.show });

    const open = s.turn > 0 ? clamp((1 - lid) * 10) : 0;
    const wide = this.wide(at) * s.pupil;
    const shown = clamp(acts.value("glyph")) * look;
    // İşaret gözbebeğine sığar: modun gözbebeği küçükse o da küçülür.
    const fit = clamp(wide / 1.08, 0.5, 1.2);
    if (shown > 0) glyph.lay(fit * (1 + acts.value("pop")), acts.value("swing"), acts.value("clap"), acts.value("hop"), acts.value("reel"), this.reel);
    if (open > 0)
      scene.eyeball(place, {
        uGaze: [x * look * s.shine, y * look * s.shine],
        uPupil: wide,
        uSign: shown,
        uFresh: clamp(acts.value("pop") * 5),
        ...(shown > 0 && { uGlyph: glyph.data, uDot: glyph.dot }),
        uGrow: s.grow,
        uInner: this.inner,
        uOuter: this.outer,
        uComet: now.comet,
        uCometAt: this.comet,
        uGlow: now.glow,
        uLevel: voice,
        uVoice: now.voice,
        uTime: this.clock,
        uBlush: now.shy,
        uLight: this.lamp,
        uSpark: this.dust.spark,
        uShine: s.shine * (1 - shown),
        uFill: s.fill,
        uWindow: smooth((at - 0.12) / 0.5),
        uOpen: open,
      });

    const shine = acts.value("glint");
    const line: Values = {
      uLine: now.line + 0.07 * now.breath * Math.sin(this.clock * 1.45),
      uBlush: now.shy,
      uFlash: s.flash,
      uPulse: now.gather * (0.5 + voice),
      uPulseAt: this.pulse,
      uGlintAt: shine > 0 ? mix(-400, 440, shine) : s.glint,
      uFront: sign || born < 1 ? 1 : 0,
      uOneWay: 0,
      uGhost: [0, 0, 0, 0],
      ...echo,
    };
    LINES.forEach((name, slot) => {
      const hoop = name === "lower";
      if (hoop ? s.hoop <= 0 : s.wings <= 0 || (name === "crease" && s.turn <= 0)) return;
      scene.thread(slot, place, line, { uDraw: hoop ? s.hoop : s.cool, uLong: this.long[name], uShape: [hoop ? HOOP_GAP * s.gap * (1 - clamp(s.turn * 2.6)) : 0, clamp(s.turn), 0, 1] });
    });
    if (spark.show) this.drawSpark(place, line, sparkAt(spark.at), spark.bloom, spark.show);
    else if (!sign && look === 1 && born === 1) this.errand(place, line, [x, y], fit, clamp(lid));
  }
  /** Kıvılcım ve arkasındaki iz (`trace`) */
  private drawSpark(place: Values, line: Values, [x, y]: readonly number[], bloom: number, show: number): void {
    const { scene } = this;
    scene.thread(TRAIL, place, line, { uDraw: 9, uLong: 200, uShape: [0, 1, 1, 0.75 * show], uOneWay: 0 });
    scene.ring(place, { uAt: [x!, y!], uSpread: 154, uOut: 3.6, uIn: 0, uHot: 1, uBloom: bloom, uFibre: 0, uShow: show });
  }
  /** İş anında gözün dışına çıkan ışıklar: yola çıkan kıvılcım ve atılan iplik */
  private errand(place: Values, line: Values, [x, y]: readonly [number, number], fit: number, lid: number): void {
    const { scene, acts, trail, aim } = this;
    const drawn = acts.value("cast");
    if (drawn > 0) {
      const { right } = this.bounds(this.seat);
      const { side } = acts;
      // Beklerken gergin bir yay gibi durur ve hafifçe salınır.
      const loft = acts.value("loft") + 0.05 * Math.sin(this.clock * 1.9);
      const rim = fit * (1 + acts.value("pop"));
      cast(trail, [x + side * 36 * rim, y - 28 * rim], [side * (right + 60), -96], loft, acts.value("pluck"), this.clock);
      const long = strip(trail, castPaint, scene.threads, CAST) * 2;
      const point = (k: number) => {
        const at = clamp(k) * (ROWS - 1);
        const i = Math.min(ROWS - 2, Math.floor(at));
        return [mix(trail.x[i]!, trail.x[i + 1]!, at - i), mix(trail.y[i]!, trail.y[i + 1]!, at - i)];
      };
      const glow = (k: number, size: number, show: number) => scene.ring(place, { uAt: point(k), uSpread: 40 + 30 * size, uOut: size, uIn: 0, uHot: 1, uBloom: 0.3 * size, uFibre: 0, uShow: show });
      scene.shape("thread");
      // Göz kapanınca iplik kapağın altında kalır.
      const under = lid > 0.3 ? (150 * smooth((lid - 0.3) / 0.5)) / long : 0;
      scene.thread(CAST, place, line, { uDraw: drawn, uLong: long, uShape: [under, 1, 0, 1], uFront: 1, uOneWay: 1, uPulse: 0 });
      if (drawn < 1) glow(drawn, 4, smooth(drawn * 12));
      // Beklerken bulunanlar damla damla göze akar.
      const busy = smooth(drawn - 1.1);
      if (busy) for (let i = 0; i < 3; i++) {
        const k = 1 - ((this.clock * 0.42 + i / 3) % 1);
        glow(k, 2.3, busy * smooth((k - under) * 14) * smooth((1 - k) * 14));
      }
    }
    const [cos, sin] = place.uRoll as number[];
    const [cx, cy] = place.uCenter as number[];
    const scale = place.uScale as number;
    // Düğmenin ekrandaki yeri, gözün eğilmesi ve süzülmesi çıkarılarak gözün ölçüsüne çevrilir.
    const [dx, dy] = aim ? [(aim.x * scene.dense - cx!) / scale, (aim.y * scene.dense - cy!) / scale] : [0, 0];
    const trip: Trip = { angle: this.from, scale: fit, target: aim && [dx * cos! + dy * sin!, dy * cos! - dx * sin!] };
    const spark = acts.spark(trip);
    if (spark[2] <= 0.003) return;
    this.trace((back) => acts.spark(trip, TAIL * back));
    scene.shape("thread");
    this.drawSpark(place, line, spark, 1.2, spark[2]);
  }

  /** Modun renginde, beyaza yaklaştırılmış ışık */
  private pale(white: number): [number, number, number] {
    const [r, g, b] = rgb(this.tint.to.light);
    return [mix(r, 1, white), mix(g, 1, white), mix(b, 1, white)];
  }
  /** Gözün arkasındaki ince ışık: dışarı yürüyen ya da göze toplanan yankısı ve buhar */
  private drawBehind(place: Values, near: number): void {
    const { scene, waves, steaming, trail, acts } = this;
    const scale = place.uScale as number;
    const ghost = (show: number, thin: number): Values => ({ uOneWay: 0, uDraw: 9, uShape: [0, 1, 0, show], uGhost: [...this.pale(0.4), thin], uPulseAt: 0 });
    for (const { at, from, speed, fade, line } of waves) {
      const far = from + at * speed;
      if (!line || far < 4 || at > 1.2) continue;
      const k = 1 + far / HALF;
      // Yankı gözden ayrılırken belirir, uzaklaştıkça incelip söner. Göze toplanan yankı tersine, vardıkça parlar.
      const show = line * near * smooth(far / 90) * (speed > 0 ? Math.exp(-at / (fade * 0.45)) : smooth(at / 0.16));
      if (show < 0.01) continue;
      const thin = (2.1 * scene.unit * scene.dense) / (scale * k);
      for (const side of [0, 1]) scene.thread(ECHO_AT + side, { ...place, uScale: scale * k }, ghost(show, thin));
    }
    if (!steaming) return;
    STEAM.forEach((_, i) => {
      steam(i, steaming, trail);
      strip(trail, WHITE, scene.threads, STEAM_AT + i);
    });
    scene.shape("thread");
    STEAM.forEach((_, i) => scene.thread(STEAM_AT + i, place, ghost(0.36 * acts.value("steam") * near, -1)));
  }

  /** Kapakların yeni biçimi; yalnızca bir şey kıpırdayınca hesaplanır. */
  private shape(s: Stage, face: Face): void {
    const { scene, lids: rest, drawn, sign } = this;
    const same = (Object.keys(face) as (keyof Face)[]).every((k) => Math.abs(face[k] - this.face[k]) < 0.0005);
    if (same && !sign) return;
    this.face = face;
    pose(face, rest);
    const shown = sign ? drawn : rest;
    if (sign) {
      bend(VEE_THREAD, rest.upper, s.share, drawn.upper, s.fold, s.wings);
      // Kıvrım V'den ayrılır: kökü aynıdır, ucu kanadın üst tüyü gibi geriden gelir.
      bend(VEE_THREAD, rest.crease, (far) => s.share(far * 1.35), drawn.crease, s.fold, s.wings);
      bend(HOOP_THREAD, rest.lower, (far) => s.share(far * 0.6), drawn.lower);
      if (s.spark.show) this.trace((back) => sparkAt(s.spark.at - sign.way * 0.2 * back));
    }
    ball(face, scene.ball, sign && { upper: drawn.upper, lower: drawn.lower, rest: rest.lower });
    LINES.forEach((name, slot) => {
      const mine = PAINT[name];
      const paint: Paint = sign ? (x, y, out) => {
        MARK_PAINT(x, y, out);
        const [r, g, b] = out;
        mine(x, y, out);
        const k = clamp(s.turn);
        out[0] = mix(r!, out[0]!, k);
        out[1] = mix(g!, out[1]!, k);
        out[2] = mix(b!, out[2]!, k);
      } : mine;
      this.long[name] = strip(shown[name], paint, scene.threads, slot);
    });
    scene.shape("ball", "thread");
  }
  /** Kıvılcımın arkasında bıraktığı iz; `path` 0'da şimdiki, 1'de izin ucundaki yeri verir. Kapanışta göğe dönerken altında kalır. */
  private trace(path: (back: number) => readonly [x: number, y: number, ...rest: number[]]): void {
    const { trail } = this;
    for (let i = 0; i < ROWS; i++) {
      const k = i / (ROWS - 1);
      [trail.x[i], trail.y[i]] = path(1 - k);
      trail.w[i] = 2.8 * k ** 1.5;
    }
    strip(trail, (_x, _y, out) => void out.set([1, 0.8, 0.45, 1]), this.scene.threads, TRAIL);
  }
}
