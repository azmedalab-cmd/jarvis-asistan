import { program, type Program } from "./gl";
import { clamp, reach, smooth } from "./look";
import { noise } from "./paint";
import { CORNERS, ECHO, FULL } from "./shaders";
import { PLAIN, Tint, unit, type Theme } from "./tint";
import type { Pace } from "./velmor";

/** Tuval ekranın üçte biri boyunda çizilir; yumuşak ışıkta fark görünmez. */
const SMALL = 3;
const TURN = 0.55;
/** Kareler arasındaki en az süre (ms): 60 ve 30 kare */
const GAP = { full: 1000 / 60 - 4, light: 1000 / 30 - 4, game: 1000 / 30 - 4 } as const;

/**
 * Başka program öndeyken Velmor konuşunca ekranın köşelerinden çıkan ışık. Kendi saydam penceresinde, tek tuvalde yaşar.
 * Köşede en güçlüdür, kenar boyunca ortaya doğru kaybolur; ses köşeden ortaya yürür.
 *
 *     const corners = createCorners(canvas);   // WebGL2 yoksa null
 *     corners.theme = mode ? themeOf(mode) : null;
 *     corners.show();                          // konuşma başlarken; önce pencere gösterilir
 *     corners.level = 0.6;                     // her ses parçasında, 0-1
 *     corners.pace = "game";                    // document.body.dataset.pace; "full" değilse saniyede 30 kare
 *     await corners.hide();                    // ışık söner; bitince pencere gizlenir
 *
 * Işık söndükten sonra hiçbir şey çizilmez.
 */
export function createCorners(canvas: HTMLCanvasElement, options: { calm?: boolean; auto?: boolean } = {}): Corners | null {
  const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: "low-power" });
  return gl && new Corners(canvas, gl, options);
}

export class Corners {
  level = 0;
  pace: Pace = "full";
  private tint = new Tint(PLAIN, TURN);
  private shown = 0;
  private wanted = 0;
  private voice = 0;
  private echo = new Float32Array(ECHO);
  private echoAt = 0;
  private clock = 0;
  private raf = 0;
  private last = 0;
  private ready = false;
  private paint!: Program;
  private texture!: WebGLTexture;
  private waiting: (() => void)[] = [];
  private reduced = matchMedia("(prefers-reduced-motion: reduce)");
  private lost = (e: Event) => {
    e.preventDefault();
    this.halt();
  };
  private back = () => {
    this.build();
    this.wake();
  };

  constructor(private canvas: HTMLCanvasElement, private gl: WebGL2RenderingContext, private options: { calm?: boolean; auto?: boolean }) {
    canvas.addEventListener("webglcontextlost", this.lost);
    canvas.addEventListener("webglcontextrestored", this.back);
    this.build();
  }

  /** Açık modun rengi; `null` Velmor'un moru. Yanarken değişirse yeni renk köşeden ortaya yayılır. */
  set theme(theme: Theme | null) {
    if (this.shown) this.tint.set(theme ?? PLAIN);
    else this.tint.jump(theme ?? PLAIN);
  }
  /** Az harekette ışık sesle oynamaz; sakin yanar. */
  private get calm(): boolean {
    return this.options.calm ?? this.reduced.matches;
  }
  show(): void {
    this.wanted = 1;
    this.wake();
  }
  /** Işık sönünce biter. */
  hide(): Promise<void> {
    this.wanted = 0;
    if (!this.shown || (this.options.auto !== false && !this.raf)) return Promise.resolve(this.end());
    return new Promise((done) => this.waiting.push(done));
  }
  dispose(): void {
    this.halt();
    this.canvas.removeEventListener("webglcontextlost", this.lost);
    this.canvas.removeEventListener("webglcontextrestored", this.back);
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
  get running(): boolean {
    return !!this.raf;
  }

  private wake(): void {
    if (this.raf || this.options.auto === false || this.gl.isContextLost() || (!this.wanted && !this.shown)) return;
    this.last = 0;
    this.raf = requestAnimationFrame(this.tick);
  }
  private halt(): void {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.end();
  }
  private end(): void {
    for (const done of this.waiting.splice(0)) done();
  }
  private tick = (time: number): void => {
    this.raf = requestAnimationFrame(this.tick);
    if (!this.ready && !this.paint.done()) return;
    const gap = this.last ? time - this.last : 0;
    if (gap && gap < GAP[this.pace]) return;
    this.last = time;
    this.step(clamp(gap / 1000 || 1 / 60, 0, 0.1));
  };

  step(dt: number): void {
    const { gl, canvas, tint, calm } = this;
    if (!this.ready) {
      this.paint.finish();
      this.ready = true;
    }
    this.clock += calm ? 0 : dt;
    tint.step(dt);
    this.shown += (this.wanted - this.shown) * reach(dt, this.wanted ? 0.12 : 0.2);
    if (Math.abs(this.wanted - this.shown) < 0.012) this.shown = this.wanted;
    // Yanıp sönme göz almasın: ışık çabuk yükselir, ağır iner ve konuşurken hiç bütünüyle sönmez (gölgelendiricide taban).
    const level = calm ? 0.35 : clamp(this.level);
    this.voice += (level - this.voice) * reach(dt, level > this.voice ? 0.05 : 0.2);
    this.echoAt -= dt * 30;
    while (this.echoAt < 0) {
      this.echo.copyWithin(1, 0);
      this.echoAt += 1;
    }
    this.echo[0] = this.voice;

    const [w, h] = [Math.max(1, canvas.clientWidth), Math.max(1, canvas.clientHeight)];
    const [cw, ch] = [Math.ceil(w / SMALL), Math.ceil(h / SMALL)];
    if (canvas.width !== cw || canvas.height !== ch) [canvas.width, canvas.height] = [cw, ch];
    gl.viewport(0, 0, cw, ch);
    const u = this.paint.use();
    gl.uniform2f(u("uSize"), w, h);
    gl.uniform1f(u("uUnit"), Math.min(w / 1440, h / 900));
    gl.uniform1f(u("uTime"), this.clock);
    gl.uniform1f(u("uShow"), this.shown);
    gl.uniform1f(u("uLevel"), this.voice);
    gl.uniform1f(u("uTurn"), smooth(tint.part(0, TURN)));
    gl.uniform3fv(u("uLight"), unit(tint.from.light));
    gl.uniform3fv(u("uNext"), unit(tint.to.light));
    gl.uniform1fv(u("uEcho[0]"), this.echo);
    gl.uniform1f(u("uEchoAt"), this.echoAt);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!this.wanted && !this.shown) this.halt();
  }

  private build(): void {
    const { gl } = this;
    this.ready = false;
    this.texture = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, noise());
    for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT]] as const) gl.texParameteri(gl.TEXTURE_2D, name, value);
    this.paint = program(gl, FULL, CORNERS, { uNoise: 0 }, () => [this.texture]);
  }
}
