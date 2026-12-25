/** Gölgelendiricinin sayıları; programda olmayan ad görmezden gelinir. */
export type Values = Record<string, number | readonly number[] | Float32Array>;
export interface Program {
  use(...values: Values[]): void;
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
  const set = new Map<string, (value: Values[string]) => void>();
  return {
    done: () => !parallel || gl.isContextLost() || !!gl.getProgramParameter(made, parallel.COMPLETION_STATUS_KHR),
    finish: () => {
      if (!gl.getProgramParameter(made, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`Gölgelendirici: ${gl.getProgramInfoLog(made)} ${shaders.map((s) => gl.getShaderInfoLog(s)).join(" ")}`);
      for (const s of shaders) gl.deleteShader(s);
      gl.useProgram(made);
      for (const [name, at] of Object.entries(samplers)) gl.uniform1i(gl.getUniformLocation(made, name), at);
      for (let i = 0; i < (gl.getProgramParameter(made, gl.ACTIVE_UNIFORMS) ?? 0); i++) {
        const { name, type } = gl.getActiveUniform(made, i)!;
        const at = gl.getUniformLocation(made, name);
        const list = name.endsWith("[0]");
        const put = { [gl.FLOAT]: gl.uniform1fv, [gl.FLOAT_VEC2]: gl.uniform2fv, [gl.FLOAT_VEC3]: gl.uniform3fv, [gl.FLOAT_VEC4]: gl.uniform4fv }[type];
        if (type === gl.FLOAT && !list) set.set(name, (v) => gl.uniform1f(at, v as number));
        else if (put) set.set(list ? name.slice(0, -3) : name, (v) => put.call(gl, at, v as number[]));
      }
    },
    use: (...values) => {
      gl.useProgram(made);
      for (const at of Object.values(samplers)) {
        gl.activeTexture(gl.TEXTURE0 + at);
        gl.bindTexture(gl.TEXTURE_2D, textures()[at]!);
      }
      for (const group of values) for (const name in group) set.get(name)?.(group[name]!);
    },
  };
}
