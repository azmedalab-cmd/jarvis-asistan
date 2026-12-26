import { DUST_FLOATS } from "./dust";
import { program, type Program, type Values } from "./gl";
import { BALL_FLOATS, BALL_STRIP } from "./lids";
import { noise, strands } from "./paint";
import * as glsl from "./shaders";
import { STRIP, THREAD_FLOATS } from "./thread";
import { WIRE_FLOATS, WIRES, type Wire } from "./wire";

/** Ekran kartı yetişemeyince sırayla küçülür: tuvalin ölçeği, kutup ışığı resminin eni, toz sayısı */
export const QUALITY = [
  { scale: 1, sky: 480, dust: 170 },
  { scale: 0.8, sky: 400, dust: 120 },
  { scale: 0.65, sky: 320, dust: 80 },
  { scale: 0.5, sky: 240, dust: 50 },
] as const;
/** Gözbebeğinin yeri (CSS pikseli) ve bir tasarım biriminin boyu */
export interface Spot {
  x: number;
  y: number;
  unit: number;
}
/** Aynı anda çizilebilecek iplik sayısı */
export const SLOTS = 11;

/** Ekran kartı tarafı: programlar, resimler, köşeler ve sırayla çizilen katmanlar. Ne çizileceğini `velmor.ts` söyler. */
export class Scene {
  /** Tuvalin boyu (CSS pikseli), bir tasarım birimi kaç CSS pikseli, gözün ortası, ekran pikseli yoğunluğu */
  w = 1;
  h = 1;
  unit = 1;
  eye = { x: 0, y: 0 };
  /** Göze ayrılan yer; verilmezse tasarımdaki yeri */
  spot?: Spot | undefined;
  dense = 1;
  /** Gölgelendiriciler derlendi. Sürücü bunu arka planda yapar; ilk seferde bir saniyeyi bulur, arayüz bu arada donmaz. */
  ready = false;
  readonly ball = new Float32Array(BALL_STRIP * BALL_FLOATS);
  readonly threads = new Float32Array(SLOTS * STRIP * THREAD_FLOATS);

  /** Kurulumun parçaları: resimler her karede bir tane çizilir. */
  private chores: (() => void)[] = [];
  private kicked?: WebGLSync | null;
  private programs!: Record<"sky" | "back" | "ball" | "ring" | "thread" | "wire" | "dust", Program>;
  private textures: WebGLTexture[] = [];
  private buffer!: WebGLFramebuffer;
  private size = { w: 0, h: 0 };
  private meshes!: Record<"none" | "ball" | "thread" | "wire" | "dust", { vao: WebGLVertexArrayObject; buffer?: WebGLBuffer }>;

  constructor(private canvas: HTMLCanvasElement, private gl: WebGL2RenderingContext) {}

  build(): void {
    const { gl } = this;
    this.ready = false;
    this.kicked = null;
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const paint = [() => null, noise, strands];
    this.textures = paint.map(() => gl.createTexture()!);
    this.chores = paint.map((make, i) => () => {
      const image = make();
      // Her resim kendi biriminde kalır; çizerken yeniden bağlanmaz.
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, this.textures[i]!);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, image instanceof HTMLCanvasElement);
      if (image instanceof Uint8Array) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, image);
      else if (image) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image);
      // Lifler çepeçevre döner; dikey yönde kenarları vardır.
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, image ? gl.REPEAT : gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, image instanceof Uint8Array ? gl.REPEAT : gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, i > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      if (i > 1) gl.generateMipmap(gl.TEXTURE_2D);
    });
    // Kutup ışığının resmi boştur; boyu hemen verilir.
    this.chores.shift()!();
    this.size = { w: 0, h: 0 };
    this.buffer = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.buffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.textures[0]!, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    const make = (vertex: string, fragment: string, samplers: Record<string, number>) => program(gl, vertex, fragment, samplers);
    this.programs = {
      sky: make(glsl.FULL, glsl.SKY, { uNoise: 1 }),
      back: make(glsl.FULL, glsl.BACK, { uSky: 0, uNoise: 1 }),
      ball: make(glsl.BALL_VERTEX, glsl.BALL, { uNoise: 1, uStrands: 2 }),
      ring: make(glsl.RING_VERTEX, glsl.RING, { uStrands: 2 }),
      thread: make(glsl.THREAD_VERTEX, glsl.THREAD, {}),
      wire: make(glsl.WIRE_VERTEX, glsl.WIRE, {}),
      dust: make(glsl.DUST_VERTEX, glsl.DUST, {}),
    };
    this.meshes = {
      none: { vao: gl.createVertexArray()! },
      ball: this.mesh(this.ball.byteLength, [4]),
      thread: this.mesh(this.threads.byteLength, [2, 4, 4]),
      wire: this.mesh(WIRES * WIRE_FLOATS * 4, [4, 4], 1),
      dust: this.mesh(QUALITY[0].dust * DUST_FLOATS * 4, [4, 3], 1),
    };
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

  /** Kurulumu bir adım ilerletir; bittiyse `true`. Ekran kartına soru, o işini bitirene kadar sorulmaz: sormak bekletir. */
  prepare(): boolean {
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
  finish(): void {
    for (const chore of this.chores.splice(0)) chore();
    for (const p of Object.values(this.programs)) p.finish();
    this.ready = true;
  }

  measure(quality: number): void {
    const { canvas, gl } = this;
    this.w = Math.max(1, canvas.clientWidth);
    this.h = Math.max(1, canvas.clientHeight);
    this.settle(1);
    const { scale, sky } = QUALITY[quality]!;
    this.dense = Math.min(devicePixelRatio || 1, 1.5) * scale;
    canvas.width = Math.round(this.w * this.dense);
    canvas.height = Math.round(this.h * this.dense);
    this.dense = canvas.width / this.w;
    const size = { w: Math.round(sky * Math.min(1, this.w / this.h)), h: Math.round(sky * Math.min(1, this.h / this.w)) };
    if (size.w === this.size.w && size.h === this.size.h) return;
    this.size = size;
    gl.activeTexture(gl.TEXTURE0);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, size.w, size.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  }

  /** Gözü yerine yaklaştırır; vardıysa `true`. Uzun cevap yer isteyince göz sıçramaz, süzülür. */
  settle(share: number): boolean {
    const { w, h, eye } = this;
    // Tasarım 1440x900; dar ekranda göz enine sığar.
    const to = this.spot ?? { x: w / 2, y: h * (312 / 900), unit: Math.min(w / 900, h / 900) };
    const far = Math.max(Math.abs(to.x - eye.x), Math.abs(to.y - eye.y), Math.abs(to.unit - this.unit) * 400);
    const k = far < 0.3 ? 1 : share;
    eye.x += (to.x - eye.x) * k;
    eye.y += (to.y - eye.y) * k;
    this.unit += (to.unit - this.unit) * k;
    return k === 1;
  }

  // ---- Katmanlar, arkadan öne ----

  sky(values: Values): void {
    const { gl } = this;
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.meshes.none.vao);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.buffer);
    gl.viewport(0, 0, this.size.w, this.size.h);
    this.programs.sky.use(values);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  back(place: Values, values: Values): void {
    const { gl, canvas } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    this.programs.back.use(place, values);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND);
  }
  ring(place: Values, values: Values): void {
    const { gl } = this;
    this.programs.ring.use(place, values);
    gl.bindVertexArray(this.meshes.none.vao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  /** Değişen köşeleri ekran kartına gönderir. */
  shape(...names: ("ball" | "thread")[]): void {
    const { gl } = this;
    for (const name of names) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.meshes[name].buffer!);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, name === "ball" ? this.ball : this.threads);
    }
  }
  eyeball(place: Values, values: Values): void {
    const { gl } = this;
    this.programs.ball.use(place, values);
    gl.bindVertexArray(this.meshes.ball.vao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, BALL_STRIP);
  }
  thread(slot: number, ...values: Values[]): void {
    const { gl } = this;
    this.programs.thread.use(...values);
    gl.bindVertexArray(this.meshes.thread.vao);
    gl.drawArrays(gl.TRIANGLE_STRIP, slot * STRIP, STRIP);
  }
  /** Teller en parlağı kalacak biçimde karışır: eklemlerde ve kesiştikleri yerde fazladan parlamazlar. */
  wire({ data, count }: Wire): void {
    if (!count) return;
    const { gl, canvas } = this;
    const { vao, buffer } = this.meshes.wire;
    this.programs.wire.use({ uRes: [canvas.width, canvas.height], uScale: this.dense });
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer!);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, count * WIRE_FLOATS);
    gl.blendEquation(gl.MAX);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
    gl.blendEquation(gl.FUNC_ADD);
    gl.bindVertexArray(null);
  }
  dust(data: Float32Array, count: number, place: Values, values: Values): void {
    const { gl } = this;
    const { vao, buffer } = this.meshes.dust;
    this.programs.dust.use(place, values);
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer!);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, count * DUST_FLOATS);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
    gl.bindVertexArray(null);
  }
}
