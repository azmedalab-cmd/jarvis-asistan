import { clamp, mix } from "./look";

/** Görsel'in kapak biçimleri (ana-ekran.html): açık ve kapalı hâlleri; ortası gözbebeğidir. İlk yarısı üst, ikinci yarısı alt kenar. */
const SHAPES = {
  ball: [[-326, 40, -198, -122, -64, -145, 40, -135, 156, -117, 244, -66, 356, -75, 290, 52, 140, 144, 0, 146, -128, 148, -236, 116, -326, 40],
    [-326, 40, -230, 112, -100, 143, 40, 140, 164, 134, 290, 46, 356, -75, 290, 52, 140, 144, 0, 146, -128, 148, -236, 116, -326, 40]],
  crease: [[-250, -62, -140, -186, 20, -204, 140, -168, 230, -140, 310, -116, 420, -134, 306, -104, 226, -130, 136, -160, 20, -196, -136, -178, -250, -62],
    [-250, -34, -140, -126, 20, -136, 140, -108, 230, -88, 310, -84, 420, -122, 306, -72, 226, -78, 136, -100, 20, -128, -136, -118, -250, -34]],
  upper: [[-336, 46, -206, -128, -64, -152, 40, -142, 156, -126, 246, -72, 372, -78, 250, -50, 156, -108, 40, -128, -64, -138, -196, -116, -336, 46],
    [-336, 46, -236, 122, -104, 148, 40, 144, 166, 138, 296, 46, 372, -78, 300, 62, 168, 152, 40, 158, -104, 162, -242, 136, -336, 46]],
  lower: [[-262, 98, -180, 152, -90, 164, 6, 160, 150, 152, 284, 66, 352, -52, 300, 78, 152, 168, 6, 170, -92, 172, -186, 160, -262, 98]],
} as const;

const STEPS = 26;
/** Bir şeritteki köşe sayısı */
export const STRIP = (STEPS * 2 + 1) * 2;
export const BALL_FLOATS = 4;
export const LINE_FLOATS = 10;
/** Çizginin çevresindeki ışımanın genişliği */
const HALO = 26;

type Rgb = readonly [number, number, number];
const hex = (s: string): Rgb => [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16) / 255) as unknown as Rgb;
const blend = (a: Rgb, b: Rgb, t: number): Rgb => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const [LEFT, MIDDLE, RIGHT] = [hex("6A3FD8"), hex("D9CDFF"), hex("8B5CF6")];
const LINES: { name: "crease" | "upper" | "lower"; color(x: number): Rgb; alpha: number }[] = [
  { name: "crease", color: () => hex("9E74FF"), alpha: 0.95 },
  { name: "lower", color: () => hex("C4B2FA"), alpha: 0.9 },
  { name: "upper", color: (x) => (x < -15 ? blend(LEFT, MIDDLE, clamp((x + 330) / 315)) : blend(MIDDLE, RIGHT, clamp((x + 15) / 385))), alpha: 1 },
];

/** Kapağın `t` kadar kapalı hâlinde iki kenarın karşılıklı noktaları: üst x, y, alt x, y */
function edges(name: keyof typeof SHAPES, t: number): number[][] {
  const [open, shut = open] = SHAPES[name] as readonly (readonly number[])[];
  const p = open!.map((v, i) => mix(v, shut![i]!, t));
  const at = (start: number, k: number) => {
    const q = 1 - k;
    const [a, b, c, d] = [q * q * q, 3 * q * q * k, 3 * q * k * k, k * k * k];
    return [0, 1].map((o) => a * p[start + o]! + b * p[start + 2 + o]! + c * p[start + 4 + o]! + d * p[start + 6 + o]!);
  };
  const rows: number[][] = [];
  for (let i = 0; i <= STEPS * 2; i++) {
    const [segment, k] = i <= STEPS ? [0, i / STEPS] : [1, i / STEPS - 1];
    rows.push([...at(segment * 6, k), ...at((3 - segment) * 6, 1 - k)]);
  }
  return rows;
}

/** Kapakların arasında görünen yer. Köşe: x, y, üstten alta 0-1, o yerdeki açıklık */
export function ball(t: number, out: Float32Array): void {
  edges("ball", t).forEach(([ax, ay, bx, by], i) => {
    const gap = Math.hypot(bx! - ax!, by! - ay!);
    out.set([ax!, ay!, 0, gap, bx!, by!, 1, gap], i * 2 * BALL_FLOATS);
  });
}

/** Üç kapak çizgisi arka arkaya. Köşe: x, y, çizginin ortasına uzaklık, yarı kalınlık, uç payı, boyunca -1..1, renk (4) */
export function lines(t: number, out: Float32Array): void {
  LINES.forEach(({ name, color, alpha }, line) => {
    const rows = edges(name, t);
    const middle = rows.map(([ax, ay, bx, by]) => [(ax! + bx!) / 2, (ay! + by!) / 2] as const);
    rows.forEach(([ax, ay, bx, by], i) => {
      const [before, after] = [middle[Math.max(0, i - 1)]!, middle[Math.min(rows.length - 1, i + 1)]!];
      const [dx, dy] = [after[0] - before[0], after[1] - before[1]];
      const long = Math.hypot(dx, dy) || 1;
      const [nx, ny] = [-dy / long, dx / long];
      const half = Math.abs((bx! - ax!) * nx + (by! - ay!) * ny) / 2;
      const along = i / STEPS - 1;
      const [r, g, b] = color(middle[i]![0]);
      for (const side of [-1, 1]) {
        const s = side * (half + HALO);
        out.set([middle[i]![0] + nx * s, middle[i]![1] + ny * s, s, half, clamp((1 - Math.abs(along)) * 5), along, r, g, b, alpha], (line * STRIP + i * 2 + (side + 1) / 2) * LINE_FLOATS);
      }
    });
  });
}
export const LINE_COUNT = LINES.length;
