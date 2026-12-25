export type Uniforms = (name: string) => WebGLUniformLocation | null;
export interface Program {
  use(): Uniforms;
  /** Derlemesi bitti mi; sormak beklemez. */
  done(): boolean;
  /** Derlemeyi bekler, hatasını söyler. */
  finish(): void;
}

/** Gölgelendiriciyi derletir ama bitmesini beklemez. `samplers`: resim adı ve birimi; `textures` o birimlerdeki resimler */
export function program(gl: WebGL2RenderingContext, vertex: string, fragment: string, samplers: Record<string, number>, textures: () => WebGLTexture[]): Program {
  const made = gl.createProgram()!;
  const shaders = ([[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const).map(([type, source]) => {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(made, shader);
    return shader;
  });
  gl.linkProgram(made);
  const parallel = gl.getExtension("KHR_parallel_shader_compile");
  const known = new Map<string, WebGLUniformLocation | null>();
  const find: Uniforms = (name) => (known.has(name) ? known.get(name)! : (known.set(name, gl.getUniformLocation(made, name)), known.get(name)!));
  return {
    done: () => !parallel || gl.isContextLost() || !!gl.getProgramParameter(made, parallel.COMPLETION_STATUS_KHR),
    finish: () => {
      if (!gl.getProgramParameter(made, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`Gölgelendirici: ${gl.getProgramInfoLog(made)} ${shaders.map((s) => gl.getShaderInfoLog(s)).join(" ")}`);
      for (const s of shaders) gl.deleteShader(s);
      gl.useProgram(made);
      for (const [name, at] of Object.entries(samplers)) gl.uniform1i(find(name), at);
    },
    use: () => {
      gl.useProgram(made);
      for (const at of Object.values(samplers)) {
        gl.activeTexture(gl.TEXTURE0 + at);
        gl.bindTexture(gl.TEXTURE_2D, textures()[at]!);
      }
      return find;
    },
  };
}
