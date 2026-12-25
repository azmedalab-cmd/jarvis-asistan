import { Dust, DUST_FLOATS, type Air } from "./dust";
import { program, type Program, type Uniforms } from "./gl";
import { Life } from "./life";
import { ball, BALL_FLOATS, LINE_COUNT, LINE_FLOATS, lines, STRIP } from "./lids";
import { clamp, ease, LOOKS, mix, reach, smooth, type Look, type Mood } from "./look";
import { glint, iris, noise, sclera } from "./paint";
import * as glsl from "./shaders";
import { PLAIN, Tint, unit as rgb, type Theme } from "./tint";

export type { Mood } from "./look";
export type { Theme } from "./tint";
export type Pace = "full" | "light" | "game";

export interface VelmorOptions {
  /** Hareketsiz: ışık ve renk geçişleri kalır, başka bir şey kıpırdamaz. Verilmezse Windows'un ayarına uyar. */
  calm?: boolean;
  /** Kareyi dışarıdan `step` ile ilerletmek için `false` (video, deneme) */
  auto?: boolean;
  random?: () => number;
}

/** Ekran kartı yetişemeyince sırayla küçülür: tuvalin ölçeği, kutup ışığı resminin eni, toz sayısı */
const QUALITY = [
  { scale: 1, sky: 480, dust: 170 },
  { scale: 0.8, sky: 400, dust: 120 },
  { scale: 0.65, sky: 320, dust: 80 },
  { scale: 0.5, sky: 240, dust: 50 },
];
/**
 * Kareler arası en az süre (ms): saniyede 60, sakinken 30, hafif çalışmada 12. Ekran daha hızlıysa da bundan sık çizilmez.
 * Sakin: bir süredir bekleme hâlinde ve göz kıpırdamıyor. Ağır akan ışıkta fark görünmez, yük yarıya iner.
 */
const GAP = { full: 1000 / 60 - 4, quiet: 1000 / 30 - 4, light: 1000 / 12 };
const QUIET_AFTER = 12;
const OPENING = 2.7;
const DIVE = { in: 1.05, out: 0.95 };
/** Gözbebeğinin dalarkenki büyüklüğü */
const WIDE = 1.35;
/**
 * Moda giriş (sn): göz ağırca kırpar; kapanırken renk gözden yayılmaya başlar, kapalıyken gözün hâli değişir, göz
 * açıldığında ışıklar yeni renge dönmüştür.
 */
const SHIFT = { slow: 2.1, light: [0.08, 0.6], eye: [0.12, 0.26], all: 0.78 } as const;

/**
 * Velmor'un canlı sahnesi: kutup ışıkları, ışık tozları ve göz, tek bir WebGL tuvalinde. Yazı ve düğmeler HTML olarak
 * üstünde durur; sahne onlara dokunmaz.
 *
 *     const velmor = createVelmor(canvas);      // WebGL2 yoksa null
 *     velmor.open();                            // açılış
 *     velmor.mood = "hearing";                  // hâl; geçiş kendiliğinden yumuşaktır
 *     velmor.theme = { light: [r, g, b], power: 0.6, lid: 0.4, pupil: 1.1 };   // açık mod; null: modsuz
 *     velmor.level = 0.6;                       // ses gücü 0-1 (Velmor'un ya da kullanıcının sesi)
 *     velmor.look(0.3, -0.1);                   // bakılacak yer, -1..1; `lookAt` tuvaldeki piksel; `lookAway` bırakır
 *     await velmor.enter();                     // gözün içinden geçer, bitince öbür ekran gösterilir
 *     await velmor.leave();                     // geri döner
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

  private to: Mood = "waiting";
  private now: Look = { ...LOOKS.waiting };
  /** Hâlin görünüşü, modun göz hâliyle birlikte */
  private pose: Look = { ...LOOKS.waiting };
  private tint = new Tint(PLAIN, SHIFT.all);
  private life: Life;
  private dust!: Dust;
  private random: () => number;
  private reduced = matchMedia("(prefers-reduced-motion: reduce)");
  private forced?: boolean | undefined;
  private rhythm: Pace = "full";

  private w = 1;
  private h = 1;
  /** Bir tasarım birimi kaç CSS pikseli; gözün ortası (CSS pikseli) */
  private unit = 1;
  private eye = { x: 0, y: 0 };
  private quality = 0;
  /** Yavaş kaldığı kaliteler: ne zaman ve kaç saniye sonra yeniden denenir */
  private tired = new Map<number, { until: number; wait: number }>();
  private pace_ = { sum: 0, frames: 0 };

  private raf = 0;
  private on = false;
  private last = 0;
  private clock = 0;
  private skyClock = 40;
  private voice = 0;
  private echo = new Float32Array(glsl.ECHO);
  private echoAt = 0;
  private inner = 0;
  private outer = 0;
  private spin = 0;
  private comet = 0;
  private pulse = 0;
  private flares = [0, 1].map(() => ({ x: 0.2, wide: 0.1, at: 99, rise: 1, fall: 3, power: 0, move: 0 }));
  private nextFlare = 2.5;
  /** Açılışın saniyesi; bitince `OPENING` */
  private opening = OPENING;
  private dive = { at: 0, way: 0 as -1 | 0 | 1, done: undefined as (() => void) | undefined };
  private deep = 1;
  private lidDrawn = NaN;
  /** Gölgelendiriciler derlendi. Sürücü bunu arka planda yapar; ilk seferde bir saniyeyi bulur, arayüz bu arada donmaz. */
  private ready = false;
  /** Kurulumun parçaları: resimler her karede bir tane çizilir. */
  private chores: (() => void)[] = [];
  private kicked?: WebGLSync | null;
  /** Bekleme hâlinde geçen süre (sn) */
  private idle = 0;

  private programs!: Record<"sky" | "back" | "ball" | "line" | "dust", Program>;
  private textures: WebGLTexture[] = [];
  private skyBuffer!: WebGLFramebuffer;
  private skySize = { w: 0, h: 0 };
  private meshes!: Record<"none" | "ball" | "line" | "dust", { vao: WebGLVertexArrayObject; buffer?: WebGLBuffer }>;
  private ballData = new Float32Array(STRIP * BALL_FLOATS);
  private lineData = new Float32Array(LINE_COUNT * STRIP * LINE_FLOATS);
  private off: (() => void)[] = [];
  /** Ölçüm için: son çizimlerin aralıkları (ms) */
  readonly gaps: number[] = [];

  constructor(private canvas: HTMLCanvasElement, private gl: WebGL2RenderingContext, private options: VelmorOptions) {
    this.random = options.random ?? Math.random;
    this.forced = options.calm;
    this.life = new Life(this.random);
    this.build();
    this.measure();
    this.dust = new Dust(QUALITY[0]!.dust, this.random, this.bounds());
    const listen = (target: EventTarget, type: string, fn: (e: Event) => void) => {
      target.addEventListener(type, fn);
      this.off.push(() => target.removeEventListener(type, fn));
    };
    listen(canvas, "webglcontextlost", (e) => (e.preventDefault(), this.halt()));
    listen(canvas, "webglcontextrestored", () => (this.build(), this.measure(), this.wake()));
    listen(document, "visibilitychange", () => (document.hidden ? this.halt() : this.wake()));
    listen(this.reduced, "change", () => this.wake());
    const size = new ResizeObserver(() => (this.measure(), this.wake()));
    size.observe(canvas);
    this.off.push(() => size.disconnect());
    if (options.auto !== false) this.start();
  }

  // ---- Dışarıdan verilenler ----

  get mood(): Mood {
    return this.to;
  }
  set mood(mood: Mood) {
    if (mood === this.to) return;
    this.to = mood;
    if (mood === "error" && !this.calm) this.life.flinch();
    this.wake();
  }
  /** Açık modun ışığı ve göz hâli; `null` modsuz. Moda girerken ve çıkarken göz bir kez kırpar. */
  set theme(theme: Theme | null) {
    // İlk kareden önce: uygulama açık bir modla başlıyorsa açılış doğrudan o renkle yapılır.
    if (!this.ready) this.tint.jump(theme ?? PLAIN);
    else if (this.tint.set(theme ?? PLAIN)) this.shift();
  }
  private shift(): void {
    if (!this.calm) this.life.shift(SHIFT.slow);
    this.idle = 0;
    this.wake();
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
    if (this.calm) this.wake();
  }
  /** Tuvaldeki bir noktaya bakar (CSS pikseli). */
  lookAt(px: number, py: number): void {
    const soft = (d: number, far: number) => d / Math.hypot(d, far);
    this.look(soft(px - this.eye.x, this.w * 0.3), soft(py - this.eye.y, this.h * 0.4));
  }
  lookAway(): void {
    this.life.release();
    if (this.calm) this.wake();
  }
  blink(): void {
    if (!this.calm) this.life.blink();
  }

  /** Açılış: ışıktan bir çizgi, açılan göz, ortadan yayılan kutup ışığı. Kullanıcıyı bekletmez; yazılar hemen gösterilebilir. */
  open(): void {
    if (!this.calm) {
      this.idle = this.opening = 0;
      this.lidDrawn = NaN;
    }
    this.wake();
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
      if (this.options.auto !== false && !this.raf) this.arrive();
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
    this.off.forEach((fn) => fn());
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
  /** Denemede bakılır. */
  get debug() {
    return { quality: this.quality, quiet: this.quiet, running: !!this.raf, scale: QUALITY[this.quality]!.scale, lid: this.life.lid, x: this.life.x, y: this.life.y, pupil: this.life.pupil };
  }

  // ---- Döngü ----

  private wake(): void {
    if (this.raf || !this.on || document.hidden || this.rhythm === "game" || this.gl.isContextLost()) return;
    this.last = 0;
    this.raf = requestAnimationFrame(this.tick);
  }
  private halt(): void {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    if (this.dive.way) this.arrive();
  }
  private tick = (time: number): void => {
    this.raf = requestAnimationFrame(this.tick);
    if (!this.ready && !this.prepare()) return;
    const gap = this.last ? time - this.last : 0;
    const pace = this.rhythm === "light" ? "light" : this.quiet ? "quiet" : "full";
    if (gap && gap < GAP[pace]) return;
    this.last = time;
    const rested = this.step(clamp(gap / 1000 || 1 / 60, 0, 0.1));
    if (gap && pace === "full") this.judge(gap);
    // Hareketsizken geçiş bitince bir daha çizilmez.
    if (rested && this.calm) this.halt();
  };

  /** Kurulumu bir adım ilerletir; bittiyse `true`. Ekran kartına soru, o işini bitirene kadar sorulmaz: sormak bekletir. */
  private prepare(): boolean {
    const { gl, chores } = this;
    if (chores.length) {
      chores.shift()!();
      return false;
    }
    this.kicked ??= gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    if (this.kicked && gl.getSyncParameter(this.kicked, gl.SYNC_STATUS) !== gl.SIGNALED) return false;
    return Object.values(this.programs).every((p) => p.done());
  }

  private get quiet(): boolean {
    return this.idle > QUIET_AFTER && !this.dive.way && !this.tint.busy && !this.life.moving;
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
    this.measure();
  }

  /** `dt` saniye ilerler ve çizer; görünüş yerine oturduysa `true`. */
  step(dt: number): boolean {
    if (!this.ready) {
      for (const chore of this.chores.splice(0)) chore();
      for (const p of Object.values(this.programs)) p.finish();
      this.ready = true;
    }
    const { calm, now, life } = this;
    const rested = ease(now, LOOKS[this.to], reach(dt, calm ? 0.12 : 0.24));
    const level = clamp(this.level);
    this.idle = rested && !level && (this.to === "waiting" || this.to === "off" || this.to === "lost") ? this.idle + dt : 0;
    this.voice += (level - this.voice) * reach(dt, level > this.voice ? 0.035 : 0.11);
    if (this.tint.step(dt)) this.shift();
    const eye = smooth(this.tint.part(...SHIFT.eye));
    const { from, to } = this.tint;
    const pose = Object.assign(this.pose, now);
    pose.lid += mix(from.lid, to.lid, eye) * now.bond;
    pose.pupil *= 1 + (mix(from.pupil, to.pupil, eye) - 1) * now.bond;
    if (calm) life.still(pose);
    else {
      this.clock += dt;
      this.skyClock += dt * now.flow;
      life.step(dt, pose, this.voice);
      this.turn(dt);
      this.sing(dt);
      this.flash(dt);
      this.travel(dt);
      this.opening = Math.min(OPENING, this.opening + dt);
    }
    this.draw(calm ? 0 : dt);
    return rested && !this.tint.busy && Math.abs(level - this.voice) < 0.01;
  }

  /** Düşünürken irisin iki halkası ayrı yöne döner; bitince birbirine yeniden kenetlenir. */
  private turn(dt: number): void {
    const { now } = this;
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
    const loud = this.voice * this.now.voice;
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
    this.nextFlare -= dt * this.now.flow;
    if (this.nextFlare > 0) return;
    this.nextFlare = 4 + random() * 8;
    const f = this.flares.reduce((a, b) => (b.at > a.at ? b : a));
    // Kenarlara yakın parlar; ortası gözündür.
    const side = random() < 0.5 ? 0.04 + random() * 0.24 : 0.72 + random() * 0.24;
    Object.assign(f, { x: side, wide: 0.07 + random() * 0.09, at: 0, rise: 0.9 + random() * 0.8, fall: 1.6 + random() * 1.4, power: 1.1 + random() * 1.2, move: (random() - 0.5) * 0.05 });
  }

  private travel(dt: number): void {
    const { dive } = this;
    if (!dive.way) return;
    dive.at = clamp(dive.at + (dive.way * dt) / (dive.way > 0 ? DIVE.in : DIVE.out));
    if (dive.at === (dive.way > 0 ? 1 : 0)) this.arrive();
  }

  // ---- Yerleşim ----

  private measure(): void {
    const { canvas, gl } = this;
    this.w = Math.max(1, canvas.clientWidth);
    this.h = Math.max(1, canvas.clientHeight);
    // Tasarım 1440x900; dar ekranda göz enine sığar.
    this.unit = Math.min(this.w / 900, this.h / 900);
    this.eye = { x: this.w / 2, y: this.h * (312 / 900) };
    const { scale, sky } = QUALITY[this.quality]!;
    const dense = Math.min(devicePixelRatio || 1, 1.5) * scale;
    canvas.width = Math.round(this.w * dense);
    canvas.height = Math.round(this.h * dense);
    const size = { w: Math.round(sky * Math.min(1, this.w / this.h)), h: Math.round(sky * Math.min(1, this.h / this.w)) };
    if (size.w !== this.skySize.w || size.h !== this.skySize.h) {
      this.skySize = size;
      gl.bindTexture(gl.TEXTURE_2D, this.textures[0]!);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, size.w, size.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    }
  }
  private bounds(): Pick<Air, "left" | "right" | "top" | "bottom"> {
    const { unit, eye } = this;
    return { left: -eye.x / unit, right: (this.w - eye.x) / unit, top: -eye.y / unit, bottom: (this.h - eye.y) / unit };
  }

  // ---- Çizim ----

  private draw(dt: number): void {
    const { gl, now, life, unit, canvas, clock, voice } = this;
    const dense = canvas.width / this.w;
    const t = this.opening;
    // Açılış: çizgi uzar, göz iki kez davranıp açılır, ışık ortadan yayılır.
    const drawn = smooth(t / 0.6);
    const shut = t < 0.55 ? 1 : t < 0.85 ? mix(1, 0.62, smooth((t - 0.55) / 0.3)) : t < 1 ? mix(0.62, 0.8, smooth((t - 0.85) / 0.15)) : mix(0.8, 0, smooth((t - 1) / 0.5));
    const reveal = smooth((t - 0.95) / 1.7);
    const flash = t >= OPENING ? 0 : 0.7 * Math.exp(-(((t - 0.32) / 0.28) ** 2)) + 0.55 * Math.exp(-(((t - 1.3) / 0.25) ** 2));

    // Dalış: gözbebeği bütün ekranı örtene kadar üstel büyür. Girerken hızlanır, dönerken yavaşlayarak yerine oturur.
    const { way, at } = this.dive;
    const go = at ** 2.4;
    const cover = Math.hypot(Math.max(this.eye.x, this.w - this.eye.x), Math.max(this.h / 2, 1)) / (54 * WIDE * unit);
    const zoom = Math.exp(Math.log(cover * 1.12) * go) * (1 - 0.035 * Math.sin(Math.PI * clamp(at * 4)) * (way > 0 ? 1 : 0));
    const deep = 1 / (1 + 0.45 * go);
    const rush = dt ? clamp((this.deep / deep - 1) / dt, -3, 3) * 2.4 : 0;
    this.deep = deep;
    const visible = at < 1;

    const float = this.calm ? 0 : Math.sin(clock * 0.8) * 2.2;
    const center: [number, number] = [this.eye.x * dense, mix(this.eye.y + float * unit, this.h / 2, smooth(go)) * dense];
    const scale = unit * dense * zoom * (1 + (this.calm ? 0 : 0.006 * Math.sin(clock * 0.8 + 0.9)) + 0.012 * voice * now.voice);
    const look = 1 - smooth(at * 2.5);
    const eyeUv: [number, number] = [this.eye.x / this.w, this.eye.y / this.h];

    if (dt) this.dust.step({ dt, time: clock, look: now, level: voice, ...this.bounds(), rush, eye: visible ? 1 - smooth(at * 1.6) : 0 }, QUALITY[this.quality]!.dust);

    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.meshes.none.vao);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.skyBuffer);
    gl.viewport(0, 0, this.skySize.w, this.skySize.h);
    let u = this.programs.sky.use();
    gl.uniform1f(u("uTime"), this.skyClock);
    gl.uniform1f(u("uGain"), now.sky * (1 + 0.9 * smooth(at)) * (1 + 0.12 * Math.sin(this.skyClock * 0.31)));
    gl.uniform1f(u("uReveal"), reveal * 1.6);
    gl.uniform1f(u("uPulse"), now.gather * (0.25 + 0.5 * voice));
    gl.uniform1f(u("uPulseAt"), this.pulse * 0.5);
    gl.uniform4fv(u("uFlare"), this.flares.flatMap((f) => [f.x, f.wide, f.power * (f.at < f.rise ? smooth(f.at / f.rise) : Math.exp(-(f.at - f.rise) / f.fall)), 0]));
    gl.uniform2f(u("uEye"), ...eyeUv);
    gl.uniform2f(u("uSize"), this.w / unit, this.h / unit);
    this.echoes(u);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    const frame = (u: Uniforms, size: number) => {
      gl.uniform2f(u("uRes"), canvas.width, canvas.height);
      gl.uniform2f(u("uCenter"), ...center);
      gl.uniform1f(u("uScale"), size);
    };
    u = this.programs.back.use();
    frame(u, scale);
    gl.uniform2f(u("uEye"), ...eyeUv);
    gl.uniform1f(u("uDeep"), deep);
    const { tint } = this;
    const turn = smooth(tint.part(...SHIFT.light));
    // Az harekette renk yayılmaz, olduğu yerde değişir.
    const [from, next] = [rgb(tint.from.light), rgb(tint.to.light)];
    const flat = from.map((x, i) => mix(x, next[i]!, turn));
    const power = mix(tint.from.power, tint.to.power, turn);
    gl.uniform3fv(u("uLight"), this.calm ? flat : from);
    gl.uniform3fv(u("uNext"), this.calm ? flat : next);
    gl.uniform2f(u("uPower"), this.calm ? power : tint.from.power, this.calm ? power : tint.to.power);
    gl.uniform1f(u("uTurn"), turn);
    gl.uniform1f(u("uShade"), visible ? reveal * (1 - smooth(at * 1.8)) : 0);
    gl.uniform1f(u("uRed"), now.red);
    gl.uniform1f(u("uHalo"), visible ? (0.02 * now.glow + 0.075 * voice * now.voice + 0.05 * now.red + 0.12 * flash) * (1 - smooth(at * 1.8)) : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.BLEND);
    if (visible) {
      const lid = Math.max(life.lid * look, t < OPENING ? shut : 0);
      if (Math.abs(lid - this.lidDrawn) > 0.0005 || Number.isNaN(this.lidDrawn)) this.shape((this.lidDrawn = lid));
      const open = clamp((1 - lid) * 10) * drawn;
      if (open > 0) {
        u = this.programs.ball.use();
        frame(u, scale);
        gl.uniform2f(u("uGaze"), life.x * look, life.y * look);
        gl.uniform1f(u("uPupil"), mix(life.pupil * (1 + 0.28 * (1 - smooth((t - 1.2) / 0.9))), WIDE, smooth(at * 1.7)));
        gl.uniform1f(u("uInner"), this.inner);
        gl.uniform1f(u("uOuter"), this.outer);
        gl.uniform1f(u("uComet"), now.comet);
        gl.uniform1f(u("uCometAt"), this.comet);
        gl.uniform1f(u("uGlow"), now.glow);
        gl.uniform1f(u("uLevel"), voice);
        gl.uniform1f(u("uVoice"), now.voice);
        gl.uniform1f(u("uTime"), clock);
        gl.uniform1f(u("uRed"), now.red);
        gl.uniform1f(u("uSpark"), this.dust.spark);
        gl.uniform1f(u("uWindow"), smooth((at - 0.12) / 0.5));
        gl.uniform1f(u("uOpen"), open);
        gl.bindVertexArray(this.meshes.ball.vao);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, STRIP);
      }
      u = this.programs.line.use();
      frame(u, scale);
      gl.uniform1f(u("uLine"), now.line);
      gl.uniform1f(u("uRed"), now.red);
      gl.uniform1f(u("uFlash"), flash);
      gl.uniform1f(u("uPulse"), now.gather * (0.5 + voice));
      gl.uniform1f(u("uPulseAt"), this.pulse);
      this.echoes(u);
      gl.bindVertexArray(this.meshes.line.vao);
      // Kıvrım ve alt çizgi, göz açılırken belirir.
      gl.uniform1f(u("uDraw"), smooth((t - 0.6) / 0.7));
      for (let i = 0; i < LINE_COUNT - 1; i++) gl.drawArrays(gl.TRIANGLE_STRIP, i * STRIP, STRIP);
      gl.uniform1f(u("uDraw"), drawn);
      gl.drawArrays(gl.TRIANGLE_STRIP, (LINE_COUNT - 1) * STRIP, STRIP);
    }

    u = this.programs.dust.use();
    // Tozlar gözle birlikte büyümez; yanından akıp geçer.
    frame(u, unit * dense);
    const [old, fresh] = [rgb(tint.from.dust ?? tint.from.light), rgb(tint.to.dust ?? tint.to.light)];
    gl.uniform3fv(u("uLight"), old.map((x, i) => mix(x, fresh[i]!, turn)));
    gl.uniform1f(u("uStreak"), 0.02 + 0.05 * Math.min(1, Math.abs(rush)));
    const { vao, buffer } = this.meshes.dust;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer!);
    const count = QUALITY[this.quality]!.dust;
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.dust.data, 0, count * DUST_FLOATS);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
    gl.bindVertexArray(null);
  }

  private echoes(u: Uniforms): void {
    this.gl.uniform1fv(u("uEcho[0]"), this.echo);
    this.gl.uniform1f(u("uEchoAt"), this.echoAt);
  }

  /** Kapağın yeni biçimi; yalnızca kapak kıpırdayınca hesaplanır. */
  private shape(lid: number): void {
    const { gl, meshes } = this;
    ball(lid, this.ballData);
    lines(lid, this.lineData);
    for (const [mesh, data] of [[meshes.ball, this.ballData], [meshes.line, this.lineData]] as const) {
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer!);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
    }
  }

  // ---- Kurulum ----

  private build(): void {
    const { gl } = this;
    this.ready = false;
    this.kicked = null;
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const paint = [() => null, noise, sclera, iris, glint];
    this.textures = paint.map(() => gl.createTexture()!);
    this.chores = paint.map((make, i) => () => {
      const image = make();
      gl.bindTexture(gl.TEXTURE_2D, this.textures[i]!);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, image instanceof HTMLCanvasElement);
      if (image instanceof Uint8Array) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, image);
      else if (image) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image);
      const wrap = image instanceof Uint8Array ? gl.REPEAT : gl.CLAMP_TO_EDGE;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, i > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      if (i > 1) gl.generateMipmap(gl.TEXTURE_2D);
    });
    // Kutup ışığının resmi boştur; boyu hemen verilir.
    this.chores.shift()!();
    this.skySize = { w: 0, h: 0 };
    this.skyBuffer = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.skyBuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.textures[0]!, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    const make = (vertex: string, fragment: string, samplers: Record<string, number>) => program(gl, vertex, fragment, samplers, () => this.textures);
    this.programs = {
      sky: make(glsl.FULL, glsl.SKY, { uNoise: 1 }),
      back: make(glsl.FULL, glsl.BACK, { uSky: 0, uNoise: 1 }),
      ball: make(glsl.BALL_VERTEX, glsl.BALL, { uWhite: 2, uIris: 3, uGlint: 4 }),
      line: make(glsl.LINE_VERTEX, glsl.LINE, {}),
      dust: make(glsl.DUST_VERTEX, glsl.DUST, {}),
    };
    this.meshes = {
      none: { vao: gl.createVertexArray()! },
      ball: this.mesh(this.ballData.byteLength, [4]),
      line: this.mesh(this.lineData.byteLength, [4, 2, 4]),
      dust: this.mesh(QUALITY[0]!.dust * DUST_FLOATS * 4, [4, 3], 1),
    };
    this.lidDrawn = NaN;
  }

  private mesh(bytes: number, sizes: number[], every = 0) {
    const { gl } = this;
    const vao = gl.createVertexArray()!;
    const buffer = gl.createBuffer()!;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, bytes, gl.DYNAMIC_DRAW);
    const stride = sizes.reduce((a, b) => a + b) * 4;
    sizes.reduce((offset, size, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, stride, offset);
      gl.vertexAttribDivisor(i, every);
      return offset + size * 4;
    }, 0);
    gl.bindVertexArray(null);
    return { vao, buffer };
  }
}
