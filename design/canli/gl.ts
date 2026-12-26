/** Gölgelendiricinin sayıları; programda olmayan ad görmezden gelinir. */
export type Values = Record<string, number | readonly number[] | Float32Array>;
export interface Program {
  use(...values: Values[]): void;
  /** Derlemesi bitti mi; sormak beklemez. */
  done(): boolean;
  /** Derlemeyi bekler, hatasını söyler. */
  finish(): void;
}

/** Gölgelendiriciyi derletir ama bitmesini beklemez. `samplers`: resim adı ve birimi; her resim hep aynı birimdedir (`scene.ts`). */
export function program(gl: WebGL2RenderingContext, vertex: string, fragment: string, samplers: Record<string, number>): Program {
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
  const set = new Map<string, (value: Values[string]) => unknown>();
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
        // Değişmeyen sayı yeniden gönderilmez: her çağrı ekran kartı sürecini ayrıca yorar.
        if (type === gl.FLOAT && !list) {
          let last: number | undefined;
          set.set(name, (v) => v !== last && gl.uniform1f(at, (last = v as number)));
        } else if (put) {
          let last: number[] = [];
          set.set(list ? name.slice(0, -3) : name, (v) => {
            const now = v as number[];
            if (last.length === now.length && last.every((x, k) => x === now[k])) return;
            put.call(gl, at, now);
            last = Array.from(now);
          });
        }
      }
    },
    use: (...values) => {
      gl.useProgram(made);
      for (const group of values) for (const name in group) set.get(name)?.(group[name]!);
    },
  };
}
