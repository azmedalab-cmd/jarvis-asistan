import { Player, type Act, type Lever, type Trip, type Wave } from "./act";
import { Dust } from "./dust";
import { DOZE, DREAMS, feeling, FIREFLY, type Feeling, type Tone } from "./feelings";
import { beam, beamPaint, cast, castPaint, STEAM, steam } from "./forms";
import type { Values } from "./gl";
import { Glyph } from "./glyph";
import { GAZE, Life } from "./life";
import { ball, LINES, lids, PAINT, pose, type Face, type Line } from "./lids";
import { clamp, ease, LOOKS, mix, reach, smooth, type Look, type Mood } from "./look";
import { HOOP_GAP, HOOP_THREAD, MARK, MARK_PAINT, VEE_THREAD } from "./mark";
import { QUALITY, Scene } from "./scene";
import { ECHO } from "./shaders";
import { WAY } from "./shifts";
import { AWAKE, moments, SCORES, sparkAt, stage, type Moment, type ScoreName, type Stage } from "./sign";
import { bend, ROWS, strip, thread, type Paint } from "./thread";
import { PLAIN, Tint, unit as rgb, type Theme } from "./tint";
import { WORK, type Task } from "./work";

export type { Feeling, Tone } from "./feelings";
export type { Mood } from "./look";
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
}

/**
 * Kareler arası süre (ms). Ses, düşünme, kırpma ve geçişler saniyede 60 kare ister; beklerken ağır akan ışıkta 30, bir
 * süre sonra 20 kare yeter ve göze aynı görünür. Yük, çizilen kareyle aynı oranda iner.
 */
const GAP = { full: 1000 / 60, calm: 1000 / 30, quiet: 1000 / 20, light: 1000 / 12, asleep: 1000 / 8 };
const QUIET_AFTER = 12;
const DIVE = { in: 1.05, out: 0.95 };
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
/** Tıklayınca açılış bu kadar hızlanır; hiçbir şey kesilmez. */
const HURRY = 7;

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
 *     await velmor.enter();                     // gözün içinden geçer, bitince öbür ekran gösterilir
 *     await velmor.leave();                     // geri döner
 *     await velmor.close();                     // kapanış: göz işarete, işaret kıvılcıma döner
 *     velmor.pace = "light";                    // document.body.dataset.pace
 *     velmor.stop(); velmor.start(); velmor.dispose();
 *
 * Pencere gizliyken kendiliğinden durur.
 */
export function createVelmor(canvas: HTMLCanvasElement, options: VelmorOptions = {}): Velmor | null {
  // Tuval saydam değildir ve kenar yumuşatması gölgelendiricidedir: zayıf ekran kartında ikisi de yük olur.
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "low-power" });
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
  private hot = false;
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
  private dive = { at: 0, way: 0 as -1 | 0 | 1, done: undefined as (() => void) | undefined };
  private deep = 1;
  /** Bekleme hâlinde geçen süre (sn) */
  private idle = 0;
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
    const size = new ResizeObserver(() => (this.scene.measure(this.quality), this.wake()));
    size.observe(canvas);
    this.off.push(() => size.disconnect());
    if (options.auto !== false) this.start();
  }
  private rebuild(): void {
    const { scene } = this;
    scene.build();
    scene.measure(this.quality);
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
    if (this.calm || this.sign || this.dive.at || this.dive.way) return;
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
    if (this.calm || this.sign || this.dive.at || this.dive.way || (this.options.auto !== false && !this.running)) return Promise.resolve();
    this.arrived();
    // Bulunan şey, atılan ipliğin olduğu yandan gelir.
    this.act(WORK[task], this.tone === "serious" ? 0.6 : 1, 1, task === "found" && this.acts.playing(WORK.search) ? this.acts.side : side);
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
    if (this.calm || this.acts.busy) return;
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
  /** "light": saniyede ~12 kare; "game": son karede durur. */
  set pace(pace: Pace) {
    this.rhythm = pace;
    if (pace === "game") this.halt();
    else this.wake();
  }
  /** Bakılacak yer: -1 sol/üst, 1 sağ/alt. Kamera kullanıcının yerini buraya verir. */
  look(x: number, y: number): void {
    this.life.look(x, y);
    this.wake();
  }
  /** Tuvaldeki bir noktaya bakar (CSS pikseli). */
  lookAt(px: number, py: number): void {
    const { eye, w, h } = this.scene;
    const soft = (d: number, far: number) => d / Math.hypot(d, far);
    this.look(soft(px - eye.x, w * 0.3), soft(py - eye.y, h * 0.4));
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
    if (this.calm) {
      this.wake();
      return Promise.resolve();
    }
    return new Promise((done) => {
      this.sign = { score, at: way > 0 ? 0 : SCORES[score].end, way, speed: 1, hurry: false, done };
      this.life.hush(way > 0 ? 9 : 99);
      this.wake();
    });
  }

  /** Gözbebeğinin içinden geçer. Öbür ekranın gösterileceği anda biter. */
  enter(): Promise<void> {
    return this.go(1);
  }
  leave(): Promise<void> {
    return this.go(-1);
  }
  private go(way: 1 | -1): Promise<void> {
    this.dive.done?.();
    if (this.calm) {
      this.dive = { at: way > 0 ? 1 : 0, way: 0, done: undefined };
      this.wake();
      return Promise.resolve();
    }
    return new Promise((done) => {
      this.idle = 0;
      this.dive = { at: this.dive.at, way, done };
      this.wake();
      // Çizim durmuşken (gizli pencere, oyun) bekletmez.
      if (this.options.auto !== false && !this.running) this.arrive();
    });
  }
  private arrive(): void {
    const { way, done } = this.dive;
    this.dive = { at: way > 0 ? 1 : 0, way: 0, done: undefined };
    done?.();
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
    this.dive.done?.();
    this.sign?.done();
    this.off.forEach((fn) => fn());
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
  /** Denemede bakılır. */
  get debug() {
    const { lid, x, y, pupil } = this.life;
    return { quality: this.quality, tempo: this.tempo, running: this.running, sign: this.sign?.at, lid, x, y, pupil };
  }

  // ---- Döngü ----

  private get running(): boolean {
    return !!this.raf || this.nap !== undefined;
  }
  private get stopped(): boolean {
    return !this.on || document.hidden || this.rhythm === "game" || this.gl.isContextLost();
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
  private halt(): void {
    cancelAnimationFrame(this.raf);
    clearTimeout(this.nap);
    this.nap = undefined;
    this.raf = 0;
    if (this.dive.way) this.arrive();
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
    // Hızlı ekranda da saniyede 60'tan çok çizilmez.
    if (gap && gap < GAP.full - 4) {
      this.raf = requestAnimationFrame(this.tick);
      return;
    }
    this.last = time;
    this.hot = false;
    const rested = this.step(clamp(gap / 1000 || 1 / 60, 0, 0.1));
    const { tempo } = this;
    if (gap && tempo === "full") this.judge(gap);
    // Adım sırasında biri yeni kare istemiş ya da çizimi durdurmuş olabilir. Hareketsizken geçiş bitince, kapanışta ekran
    // kararınca bir daha çizilmez.
    if (this.raf || this.stopped || (rested && (this.calm || this.asleep))) return;
    if (tempo === "full") this.raf = requestAnimationFrame(this.tick);
    else
      this.nap = setTimeout(() => {
        this.nap = undefined;
        this.raf = requestAnimationFrame(this.tick);
      }, GAP[tempo] - 12);
  };
  /** Kapanış bitti; ekran karanlık */
  private get asleep(): boolean {
    return this.sign?.way === -1 && this.sign.at <= 0;
  }
  private get tempo(): keyof typeof GAP {
    if (this.rhythm === "light") return "light";
    const { to, life, tint, acts, dive, sign, waves } = this;
    const still = to === "waiting" || to === "off" || to === "lost" || to === "asleep";
    if (acts.slow && still) return "calm";
    if (!still || this.hot || life.moving || tint.busy || acts.busy || dive.way || (sign && !this.asleep) || waves.some((w) => w.at < 1.6)) return "full";
    if (to === "asleep") return this.now.lid === 1 ? "asleep" : "full";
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
  }

  /** `dt` saniye ilerler ve çizer; görünüş yerine oturduysa `true`. */
  step(dt: number): boolean {
    if (!this.scene.ready) this.scene.finish();
    const { calm, now, life, acts } = this;
    const rested = ease(now, LOOKS[this.to], reach(dt, calm ? 0.12 : 0.24));
    const level = clamp(this.level);
    this.idle = rested && !level && (this.to === "waiting" || this.to === "off" || this.to === "lost") ? this.idle + dt : 0;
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
      this.clock += dt;
      this.skyClock += dt * look.flow;
      life.rest = clamp((this.idle - QUIET_AFTER) / 20) * 1.5;
      life.step(dt, look, this.voice);
      this.turn(dt);
      this.sing(dt);
      // Boşta geçen her saniye sayılır; başka programa bakılırken gelmez.
      if ((this.idle || this.to === "asleep") && this.rhythm === "full" && (this.nextWhim -= dt) < 0 && this.options.auto !== false) this.whim();
      this.flash(dt);
      for (const wave of this.waves) wave.at += dt;
      this.steaming = acts.value("steam") > 0.001 ? this.steaming + dt : 0;
      this.travel(dt);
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
    const { dive } = this;
    if (!dive.way) return;
    dive.at = clamp(dive.at + (dive.way * dt) / (dive.way > 0 ? DIVE.in : DIVE.out));
    if (dive.at === (dive.way > 0 ? 1 : 0)) this.arrive();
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

  private bounds() {
    const { unit, eye, w, h } = this.scene;
    return { left: -eye.x / unit, right: (w - eye.x) / unit, top: -eye.y / unit, bottom: (h - eye.y) / unit };
  }

  private draw(dt: number): void {
    const { scene, pose: now, clock, voice, tint, acts, calm } = this;
    const { unit, dense, eye, w, h } = scene;
    const { sign } = this;
    const s: Stage = sign ? stage(SCORES[sign.score], sign.at) : AWAKE;

    // Dalış: gözbebeği bütün ekranı örtene kadar üstel büyür. Girerken hızlanır, dönerken yavaşlayarak yerine oturur.
    const { way, at } = this.dive;
    const go = at ** 2.4;
    const cover = Math.hypot(Math.max(eye.x, w - eye.x), Math.max(h / 2, 1)) / (76 * WIDE * unit);
    const zoom = Math.exp(Math.log(cover * 1.12) * go) * (1 - 0.035 * Math.sin(Math.PI * clamp(at * 4)) * (way > 0 ? 1 : 0));
    const deep = 1 / (1 + 0.45 * go);
    const rush = dt ? clamp((this.deep / deep - 1) / dt, -3, 3) * 2.4 : 0;
    this.deep = deep;
    const visible = at < 1;
    const near = 1 - smooth(at * 1.8);

    // Uyanıkken hafifçe süzülür; uykuda soluk alıp verir, ışıklar da onunla kabarır.
    const breath = calm ? 0 : now.breath * Math.sin(clock * 1.45);
    const float = calm ? 0 : Math.sin(clock * 0.8) * 2.2 * (1 - now.breath) - 6 * breath;
    const squash = acts.value("squash") + 0.012 * breath;
    const home = mix(eye.y + (float + now.rise) * unit, h / 2 - MARK.middle * MARK.scale * unit, s.mark);
    const swell = (1 + now.near) * (1 + (calm ? 0 : 0.006 * Math.sin(clock * 0.8 + 0.9)) + 0.012 * voice * now.voice + 0.01 * breath);
    const place: Values = {
      uRes: [w * dense, h * dense],
      uCenter: [(eye.x + acts.value("sway") * unit) * dense, mix(home, h / 2, smooth(go)) * dense],
      uSquash: [1 - 0.6 * squash, 1 + squash],
      uRoll: [Math.cos(now.roll), Math.sin(now.roll)],
      uScale: unit * dense * zoom * mix(swell, MARK.scale * s.zoom, s.mark),
    };
    const eyeUv = [eye.x / w, eye.y / h];
    const echo: Values = { uEcho: this.echo, uEchoAt: this.echoAt };
    const waves = this.waves.map(({ at, from, speed, wide, power, push, fade }) => {
      const r = from + at * speed;
      const left = at > 6 || r < 0 ? 0 : Math.exp(-at / fade);
      return { r, wide, power: power * left, push: push * left };
    });

    const { shift } = tint;
    const turn = smooth(tint.part(shift.light));
    const reveal = s.reveal * (1 - acts.value("dark"));
    const count = QUALITY[this.quality]!.dust;
    const edges = this.bounds();
    // Kod satırları rengin sınırıyla birlikte yazılır; öteki biçimlerin çizildiği yeri hareket söyler.
    const scan = shift.way !== WAY.across || acts.form !== shift.form ? acts.value("scan") : turn < 1 ? mix(edges.left, edges.right, turn * 1.28 - 0.14) : Infinity;
    if (dt)
      this.dust.step({
        dt, time: clock, look: now, level: voice, ...edges, rush, waves, eye: visible ? (1 - smooth(at * 1.6)) * s.shine : 0,
        form: acts.form, order: acts.value("order"), scan, steam: acts.value("steam"), beam: acts.value("beam"),
        wind: acts.value("wind"), fall: acts.value("fall"), sigh: now.breath * Math.cos(clock * 1.45), fly: [acts.value("fly") * near, acts.value("flyX"), acts.value("flyY")],
      }, count);

    scene.sky({
      uTime: this.skyClock,
      uGain: now.sky * (1 + 0.3 * breath) * (1 + 0.9 * smooth(at)) * (1 + 0.12 * Math.sin(this.skyClock * 0.31)),
      uReveal: reveal * 1.6,
      uPulse: now.gather * (0.25 + 0.5 * voice),
      uPulseAt: this.pulse * 0.5,
      uFlare: this.flares.flatMap((f) => [f.x, f.wide, f.power * (f.at < f.rise ? smooth(f.at / f.rise) : Math.exp(-(f.at - f.rise) / f.fall)), 0]),
      uRipple: waves.flatMap((v) => [v.r, v.wide, v.power, 0]),
      uEye: eyeUv,
      uSize: [w / unit, h / unit],
      ...echo,
    });

    // Az harekette renk yayılmaz, olduğu yerde değişir.
    const [from, next] = [rgb(tint.from.light), rgb(tint.to.light)];
    const flat = from.map((x, i) => mix(x, next[i]!, turn));
    const power = mix(tint.from.power, tint.to.power, turn);
    scene.back(place, {
      uEye: eyeUv,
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
    if (visible) this.drawEye(s, place, echo, at);
    const beaming = acts.value("beam") * near;
    if (visible && beaming > 0) scene.thread(BEAM, place, { uOneWay: 0, uDraw: 9, uShape: [0, 1, 0, 0.6 * beaming], uGhost: [...this.pale(0.45), -1], uPulseAt: clock * 0.9 });

    const [old, fresh] = [rgb(tint.from.dust ?? tint.from.light), rgb(tint.to.dust ?? tint.to.light)];
    // Tozlar gözle birlikte büyümez; yanından akıp geçer.
    scene.dust(this.dust.data, count, { ...place, uScale: unit * dense }, { uLight: old.map((x, i) => mix(x, fresh[i]!, turn)), uStreak: 0.02 + 0.05 * Math.min(1, Math.abs(rush)), uReveal: Math.max(reveal * 1.6, 0.62 * acts.value("beam")) });
  }

  /** Göz ya da göze dönen işaret. `at`: gözün içine dalmanın payı */
  private drawEye(s: Stage, place: Values, echo: Values, at: number): void {
    const { scene, pose: now, life, acts, voice, sign, glyph } = this;
    const look = 1 - smooth(at * 2.5);
    const [see, fx, fy] = [clamp(acts.value("see")), acts.value("flyX"), acts.value("flyY")];
    // Ateşböceği varken bakış ondadır: yakınken hızla, uzaklaştıkça az döner.
    const [seeX, seeY] = acts.value("fly") ? [(GAZE.x * fx) / Math.hypot(fx, 330), (GAZE.y * fy) / Math.hypot(fy, 150)] : [acts.value("seeX"), acts.value("seeY")];
    const [x, y] = [mix(life.x, seeX, see), mix(life.y, seeY, see)];
    const lid = life.lid * look;
    this.shape(s, { lid, tilt: now.tilt * look, smile: now.smile * look, brow: now.brow * look });

    const { ring, spark } = s;
    if (ring.show > 0.003 && ring.out > 0)
      scene.ring(place, { uAt: [0, 0], uSpread: ring.out + 150, uOut: ring.out, uIn: ring.in, uHot: ring.hot, uBloom: ring.bloom, uFibre: ring.fibre, uShow: ring.show });

    const open = s.turn > 0 ? clamp((1 - lid) * 10) : 0;
    const wide = (life.pupil + acts.value("pupil")) * s.pupil;
    const shown = clamp(acts.value("glyph")) * look;
    // İşaret gözbebeğine sığar: modun gözbebeği küçükse o da küçülür.
    const fit = clamp(wide / 1.08, 0.5, 1.2);
    if (shown > 0) glyph.lay(fit * (1 + acts.value("pop")), acts.value("swing"), acts.value("clap"), acts.value("hop"), acts.value("reel"), this.reel);
    if (open > 0)
      scene.eyeball(place, {
        uGaze: [x * look * s.shine, y * look * s.shine],
        uPupil: mix(wide, WIDE, smooth(at * 1.7)),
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
      uFront: sign ? 1 : 0,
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
    else if (!sign && look === 1) this.errand(place, line, [x, y], fit, clamp(lid));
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
      const { right } = this.bounds();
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
