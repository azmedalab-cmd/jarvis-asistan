/** Mikrofonun hızındaki (44,1 ya da 48 kHz) sesi parça parça 16 kHz'e indirir. Parça sınırları sonucu değiştirmez. */
const HALF = 12; // sinc'in her yandaki sıfır geçişi sayısı

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

export class Resampler {
  private readonly up: number;
  private readonly down: number;
  private readonly reach: number;
  private readonly kernels: Float32Array[];
  private rest: Float32Array;
  /** Sıradaki çıkış örneğinin yeri: `rest` içinde 1/up adımlarıyla */
  private at: number;

  constructor(from: number, to: number) {
    const g = gcd(from, to);
    this.up = to / g;
    this.down = from / g;
    const ratio = Math.max(1, from / to);
    this.reach = Math.ceil(HALF * ratio);
    // Yeni hızın taşıyamayacağı tiz sesler süzülmezse konuşmanın içine cızırtı olarak katlanır.
    const cut = 0.94 / ratio;
    this.kernels = Array.from({ length: this.up }, (_, phase) => {
      const k = new Float32Array(2 * this.reach + 1);
      let sum = 0;
      for (let i = 0; i < k.length; i++) {
        const x = i - this.reach - phase / this.up;
        const window = Math.abs(x) > this.reach ? 0 : 0.5 + 0.5 * Math.cos((Math.PI * x) / this.reach);
        const y = Math.PI * x * cut;
        k[i] = (Math.abs(y) < 1e-9 ? 1 : Math.sin(y) / y) * window;
        sum += k[i]!;
      }
      return k.map((v) => v / sum);
    });
    this.rest = new Float32Array(this.reach);
    this.at = this.reach * this.up;
  }

  push(input: Float32Array): Float32Array {
    const data = new Float32Array(this.rest.length + input.length);
    data.set(this.rest);
    data.set(input, this.rest.length);
    const out: number[] = [];
    let { at } = this;
    for (; Math.floor(at / this.up) + this.reach < data.length; at += this.down) {
      const center = Math.floor(at / this.up);
      const kernel = this.kernels[at % this.up]!;
      let sum = 0;
      for (let i = 0; i < kernel.length; i++) sum += kernel[i]! * data[center - this.reach + i]!;
      out.push(sum);
    }
    const drop = Math.max(0, Math.floor(at / this.up) - this.reach);
    this.rest = data.slice(drop);
    this.at = at - drop * this.up;
    return Float32Array.from(out);
  }
}

/** Gelen örnekleri eşit boylu parçalara böler. */
export class Chunker {
  private chunk: Float32Array;
  private filled = 0;

  constructor(
    private size: number,
    private onChunk: (chunk: Float32Array) => void,
  ) {
    this.chunk = new Float32Array(size);
  }

  push(samples: Float32Array): void {
    for (const v of samples) {
      this.chunk[this.filled++] = v;
      if (this.filled < this.size) continue;
      const full = this.chunk;
      this.chunk = new Float32Array(this.size);
      this.filled = 0;
      this.onChunk(full);
    }
  }
}
