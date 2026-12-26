import { EYE, rgbOf, type Stops } from "./eye";
import { clamp, mix } from "./look";
import { between, edges, heightAt, ROWS, thread, type Paint, type Thread } from "./thread";

/** Yüzün anlatımı: kapakların bütün kolları. Hepsi sıfırken Görsel'in çizdiği açık gözdür. */
export interface Face {
  /** 0 açık, 1 kapalı, eksi biraz daha açık */
  lid: number;
  /** Üst kapağın eğimi: artı mahcup ve yumuşak (dış ucu düşer), eksi kararlı */
  tilt: number;
  /** Alt kapağın yanakla birlikte kalkması: gülen göz */
  smile: number;
  /** Kıvrımın kalkması: şaşkınlık, merak */
  brow: number;
}

/** Üç kapak çizgisi, çizildikleri sırayla. Üst kapak en üsttedir. */
export const LINES = ["crease", "lower", "upper"] as const;
export type Line = (typeof LINES)[number];
export type Lids = Record<Line, Thread>;
export const lids = (): Lids => ({ crease: thread(), lower: thread(), upper: thread() });

export const BALL_FLOATS = 4;
/** Göz açıklığının şeridindeki köşe sayısı */
export const BALL_STRIP = ROWS * 2;

const [LEFT, RIGHT] = [EYE.shapes.upper[0][0], EYE.shapes.upper[0][12]];
const across = (x: number) => clamp((x - LEFT) / (RIGHT - LEFT));
const lean = (x: number) => Math.sin(Math.PI * across(x)) * (across(x) - 0.38) * 66;

const row = new Float32Array(ROWS * 4);

/** Kapalı kapağın çizgisi; çok gülünce bundan yukarı bakan bir yaya döner. */
const shut = thread();
edges(EYE.shapes.upper, 1, row);
between(row, 0, shut);
const arch = (x: number) => mix(EYE.shapes.upper[0][1], EYE.shapes.upper[0][13], across(x)) - 74 * (1 - (2 * across(x) - 1) ** 2);
/** Gülünce kapağın o yerde ne kadar kalktığı; köşeler yerinde kalır. 1'e kadar yanak kalkar, 3'te göz sevinçten yumulur. */
function lift(x: number, smile: number): number {
  const cheek = 56 * Math.sin(Math.PI * across(x)) ** 1.15;
  return smile <= 1 ? cheek * smile : mix(cheek, (heightAt(shut, x) ?? arch(x)) - arch(x), (smile - 1) / 2);
}

/** Yüzün üç çizgisi */
export function pose({ lid, tilt, smile, brow }: Face, out: Lids): void {
  for (const name of LINES) {
    edges(EYE.shapes[name], lid, row);
    for (let i = 0; i < ROWS * 2; i++) {
      const x = row[i * 2]!;
      const down =
        name === "lower" ? -lift(x, smile)
        : name === "upper" ? tilt * lean(x) * (1 - clamp(lid)) - lift(x, smile) * clamp(lid)
        : tilt * (across(x) - 0.4) * 46 - brow * 20 * (1 - 0.4 * Math.abs(across(x) - 0.45));
      row[i * 2 + 1]! += down;
    }
    between(row, EYE.outline, out[name]);
  }
}

/**
 * Kapakların arasında görünen yer. Köşe: x, y, üstten alta 0-1, o yerdeki açıklık. `born`: işaret göze dönerken iki
 * kapağın o anki yeri; göz V ile halkanın arasındaki boşluğu doldurur.
 */
export function ball({ lid, tilt, smile }: Face, out: Float32Array, born?: { upper: Thread; lower: Thread; rest: Thread }): void {
  edges(EYE.shapes.ball, lid, row);
  for (let i = 0; i < ROWS; i++) {
    const [ax, bx] = [row[i * 4]!, row[i * 4 + 2]!];
    let by = row[i * 4 + 3]! - lift(bx, smile);
    if (born) by = Math.max(by, by + (heightAt(born.lower, bx) ?? 0) - (heightAt(born.rest, bx) ?? heightAt(born.lower, bx) ?? 0));
    let ay = Math.min(by, row[i * 4 + 1]! + tilt * lean(ax) * (1 - clamp(lid)) - lift(ax, smile) * clamp(lid));
    if (born) ay = Math.min(by, Math.max(ay, heightAt(born.upper, ax) ?? by));
    const gap = Math.hypot(bx - ax, by - ay);
    out.set([ax, ay, 0, gap, bx, by, 1, gap], i * 2 * BALL_FLOATS);
  }
}

/** Renk durakları arasında `t` (0-1) yerindeki renk */
export function shade(stops: Stops): (t: number, out: Float32Array | number[]) => void {
  const list = stops.map(([at, hex]) => [at, rgbOf(hex)] as const);
  return (t, out) => {
    let i = 0;
    while (i < list.length - 2 && list[i + 1]![0] < t) i++;
    const [a, b] = [list[i]!, list[Math.min(i + 1, list.length - 1)]!];
    const k = clamp((t - a[0]) / (b[0] - a[0] || 1));
    for (let c = 0; c < 3; c++) out[c] = mix(a[1][c]!, b[1][c]!, k);
  };
}
const [from, to] = EYE.lines.x;
export const PAINT: Record<Line, Paint> = Object.fromEntries(LINES.map((name) => {
  const at = shade(EYE.lines[name]);
  return [name, (x: number, _y: number, out: Float32Array) => (at((x - from) / (to - from), out), (out[3] = 1))];
})) as unknown as Record<Line, Paint>;
