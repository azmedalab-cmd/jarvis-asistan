import { clamp, mix, smooth } from "./look";
import { ROWS, type Paint, type Thread } from "./thread";

/** İpliklerin göz ve işaret dışında aldığı biçimler. Birim gözle aynıdır: (0, 0) gözbebeğinin ortası. */

/** Buhar: yemek modunda gözün altından yükselip savrulan üç iplik. Yeri, dalgasının başlangıcı, savrulduğu yön, gecikmesi (sn) */
export const STEAM = [[-196, 0.4, -1, 0.1], [38, 2.7, 1, 0], [262, 4.5, 1, 0.24]] as const;
const FROM = 226;
const HIGH = 690;

/** `t` saniye önce yükselmeye başlayan buhar: önce ucu çıkar, sonra dibi kopar ve ardından gelir. */
export function steam(which: number, t: number, out: Thread): void {
  const [x, phase, hand, late] = STEAM[which]!;
  const age = t - late;
  const head = 1 - (1 - clamp(age / 2)) ** 1.8;
  const tail = smooth((age - 0.5) / 1.9);
  // Kısayken incedir; uzadıkça yayılır.
  const full = smooth((head - tail) / 0.42);
  for (let i = 0; i < ROWS; i++) {
    const k = i / (ROWS - 1);
    const up = mix(tail, head, k);
    const y = FROM - HIGH * up;
    out.x[i] = x + hand * ((12 + 92 * up) * Math.sin(y * 0.0115 + phase + t * 1.5) + 60 * up * up);
    out.y[i] = y;
    out.w[i] = (12 + 46 * up) * full * Math.sin(Math.PI * k) ** 0.8;
  }
}

/** Projektör ışığı: film modunda gözbebeğinden başlığa düşen koni. Yarı eni, gözbebeğinden `y` kadar aşağıda */
const LENS = { top: 4, high: 380, from: 20, to: 300 } as const;
export const beamAt = (y: number): number => (y < LENS.top || y > LENS.top + LENS.high ? 0 : mix(LENS.from, LENS.to, (y - LENS.top) / LENS.high));
export function beam(out: Thread): void {
  for (let i = 0; i < ROWS; i++) {
    out.x[i] = 0;
    out.y[i] = LENS.top + (LENS.high * i) / (ROWS - 1);
    out.w[i] = beamAt(out.y[i]!);
  }
}
/** Işık mercekte en güçlü, dibe varırken sönüktür. */
export const beamPaint: Paint = (_x, y, out) => {
  const k = (y - LENS.top) / LENS.high;
  out.fill(1);
  out[3] = smooth(k * 9) * (1 - k) ** 1.2;
};
