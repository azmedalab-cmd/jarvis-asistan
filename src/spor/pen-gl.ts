import { MOST, OP, Pen, POINT, type Brush } from "./pen";

const VERTEX = `#version 300 es
layout(location = 0) in vec4 aPoint;
uniform vec2 uSize;
uniform highp sampler2D uShapes;
out vec3 vAt;
out float vCover;
flat out vec4 vFrom;
flat out vec4 vMid;
flat out vec3 vTo;
void main() {
  int shape = int(aPoint.w);
  vec4 axis = texelFetch(uShapes, ivec2(0, shape), 0);
  vFrom = texelFetch(uShapes, ivec2(1, shape), 0);
  vMid = texelFetch(uShapes, ivec2(2, shape), 0);
  vTo = texelFetch(uShapes, ivec2(3, shape), 0).rgb;
  vAt = vec3(aPoint.xy, dot(aPoint.xy - axis.xy, axis.zw));
  vCover = aPoint.z;
  // Sonraki biçim öndedir; aynı biçimin ikinci kez denk geldiği yer yazılmaz.
  gl_Position = vec4(aPoint.x / uSize.x * 2.0 - 1.0, 1.0 - aPoint.y / uSize.y * 2.0, 1.0 - 2.0 * (aPoint.w + 1.0) / ${(MOST + 2).toFixed(1)}, 1.0);
}`;
const FRAGMENT = `#version 300 es
precision highp float;
in vec3 vAt;
in float vCover;
flat in vec4 vFrom;
flat in vec4 vMid;
flat in vec3 vTo;
uniform vec4 uSplit;
out vec4 color;
void main() {
  float cover = vCover;
  if (uSplit.z > 0.0) {
    float side = (vAt.x - uSplit.x) / uSplit.z;
    float edge = uSplit.y + abs(uSplit.w) * sqrt(max(0.0, 1.0 - side * side));
    cover *= clamp((vAt.y - edge) * sign(uSplit.w) + 0.5, 0.0, 1.0);
  }
  if (cover < 0.004) discard;
  float k = vAt.z;
  vec3 paint = k < vMid.w ? mix(vFrom.rgb, vMid.rgb, clamp(k / vMid.w, 0.0, 1.0)) : mix(vMid.rgb, vTo, clamp((k - vMid.w) / max(0.0001, 1.0 - vMid.w), 0.0, 1.0));
  float solid = vFrom.a * cover;
  color = vec4(paint * solid, solid);
}`;

/** Kalemin çizdikleri ekran kartına tek seferde gider; yalnızca kasnağın böldüğü yerde ikiye ayrılır. */
export class GlPen extends Pen {
  private program!: WebGLProgram;
  private size!: WebGLUniformLocation | null;
  private where!: WebGLUniformLocation | null;
  private vertices!: WebGLBuffer;
  private faceList!: WebGLBuffer;
  /** Ekran kartındaki alanın boyu (bayt) */
  private held = [0, 0];
  private ready = false;
  private half: readonly [x: number, y: number, rx: number, ry: number] = [0, 0, 0, 0];

  constructor(private gl: WebGL2RenderingContext) {
    super();
    this.build();
    gl.canvas.addEventListener("webglcontextlost", (e) => e.preventDefault());
    gl.canvas.addEventListener("webglcontextrestored", () => this.build());
  }
  /** Derleme arka planda sürer; bittiğine ilk çizimde bakılır. */
  private build(): void {
    const { gl } = this;
    this.ready = false;
    this.held = [0, 0];
    this.program = gl.createProgram()!;
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(this.program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(this.program);
    this.vertices = gl.createBuffer()!;
    this.faceList = gl.createBuffer()!;
    gl.bindVertexArray(gl.createVertexArray());
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vertices);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.faceList);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, POINT, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, OP / 4, MOST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  override clearRect(): void {
    const { gl } = this;
    this.empty();
    gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  }
  split(x: number, y: number, rx: number, ry: number, below: boolean): void {
    this.flush();
    this.half = [x, y, rx, below ? ry : -ry];
  }
  override restore(): void {
    if (!this.half[2]) return;
    this.flush();
    this.half = [0, 0, 0, 0];
  }
  override flush(): void {
    const { gl, count, faces, ops } = this;
    this.empty();
    if (!faces || gl.isContextLost()) return;
    if (!this.ready) {
      if (!gl.getProgramParameter(this.program, gl.LINK_STATUS)) throw new Error(`Modelin kalemi: ${gl.getProgramInfoLog(this.program)}`);
      this.ready = true;
      gl.useProgram(this.program);
      this.size = gl.getUniformLocation(this.program, "uSize");
      this.where = gl.getUniformLocation(this.program, "uSplit");
    }
    gl.uniform2f(this.size, gl.canvas.width, gl.canvas.height);
    gl.uniform4f(this.where, ...this.half);
    this.send(gl.ARRAY_BUFFER, 0, this.points, count * POINT);
    this.send(gl.ELEMENT_ARRAY_BUFFER, 1, this.indexes, faces);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, OP / 4, ops, gl.RGBA, gl.FLOAT, this.shapes);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.drawElements(gl.TRIANGLES, faces, gl.UNSIGNED_INT, 0);
  }
  private send(target: number, k: 0 | 1, data: Float32Array | Uint32Array, length: number): void {
    const { gl, held } = this;
    if (data.byteLength > held[k]!) gl.bufferData(target, (held[k] = data.byteLength), gl.DYNAMIC_DRAW);
    gl.bufferSubData(target, 0, data, 0, length);
  }
  dispose(): void {
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}

/** Tuvalin kalemi; WebGL2 yoksa tuvalin kendisi çizer. */
export function brushOf(canvas: HTMLCanvasElement): Brush {
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: false, depth: true, stencil: false, powerPreference: "low-power" });
  return gl ? new GlPen(gl) : canvas.getContext("2d")!;
}
