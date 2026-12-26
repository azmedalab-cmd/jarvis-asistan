import { ROWS, type Thread } from "./thread";

/** Aynı anda çizilebilecek en çok parça */
export const WIRES = 420;
/** Parça: iki ucun yeri, yarı kalınlıkları, parlaklığı, kızgınlığı (0 Velmor'un moru, 1 altın, -1 işaretin altındaki koyu mor) */
export const WIRE_FLOATS = 8;

/** Kapılardaki ışıktan teller: kısa düz parçalar. Birimi CSS pikselidir; üst üste binen uçlar parlamaz (`scene.wire`). */
export class Wire {
  readonly data = new Float32Array(WIRES * WIRE_FLOATS);
  count = 0;

  clear(): void {
    this.count = 0;
  }
  line(ax: number, ay: number, bx: number, by: number, wa: number, wb: number, light: number, hot: number): void {
    if (light < 0.004 || this.count >= WIRES) return;
    this.data.set([ax, ay, bx, by, wa, wb, light, hot], this.count++ * WIRE_FLOATS);
  }
  /** Bükülen tek çizgi: üç eklemden geçen yay (kol, bacak). Ucuna doğru incelir. */
  limb(a: Point, joint: Point, b: Point, from: number, to: number, light: number, hot: number, steps = 9): void {
    const [cx, cy] = [2 * joint[0] - (a[0] + b[0]) / 2, 2 * joint[1] - (a[1] + b[1]) / 2];
    let [x, y, w] = [a[0], a[1], from];
    for (let i = 1; i <= steps; i++) {
      const k = i / steps;
      const q = 1 - k;
      const [nx, ny, nw] = [q * q * a[0] + 2 * q * k * cx + k * k * b[0], q * q * a[1] + 2 * q * k * cy + k * k * b[1], from + (to - from) * k];
      this.line(x, y, nx, ny, w, nw, light, hot);
      [x, y, w] = [nx, ny, nw];
    }
  }
  /** İpliğin tamamı; `light` satırın yerine göre parlaklık verebilir. */
  thread({ x, y, w }: Thread, light: number | ((i: number) => number), hot: number): void {
    for (let i = 1; i < ROWS; i++) this.line(x[i - 1]!, y[i - 1]!, x[i]!, y[i]!, w[i - 1]!, w[i]!, typeof light === "number" ? light : light(i), hot);
  }
}
export type Point = readonly [x: number, y: number];
