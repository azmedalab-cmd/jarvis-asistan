import { clamp, mix, smooth } from "./look";
import { bend, ROWS, thread, type Thread } from "./thread";

/**
 * Gözbebeğindeki altın işaret. Konuşurken yanan ses halkasının kendisidir: bükülüp zile, soru işaretine ya da sayfaya
 * döner; onay işaretini kıvılcım yazar. Ölçüsü gözünkidir, (0, 0) gözbebeğinin ortası.
 */
export type GlyphName = keyof typeof SHAPES;

/** Kalınlığı bu olan yer çizilmez: kalem kalkmıştır. */
const UP = -99;
const LINE = 3.5;
/** Çizgileri (yol ve nokta sayısı; toplamı `ROWS`), köşeleri ve varsa noktası: yer ve yarıçap */
interface Drawing {
  lines: readonly (readonly [path: string, points: number])[];
  corners?: readonly (readonly [number, number])[];
  width?: (along: number) => number;
  dot?: readonly [number, number, number];
}
const SHAPES = {
  /** Sesin halkası */
  loop: { lines: [["M0 46A46 46 0 0 1 0 -46A46 46 0 0 1 0 46", ROWS]] },
  bell: {
    lines: [["M0 25H-41C-31 17 -28 7 -28 -9C-28 -28 -16 -41 0 -41V-51V-41C16 -41 28 -28 28 -9C28 7 31 17 41 25H0", ROWS]],
    corners: [[-41, 25], [0, -51], [41, 25]],
    dot: [0, 39, 7.5],
  },
  /** Velmor'un V'si gibi: dibi kalın, uçları ince */
  check: { lines: [["M-40 -2L-11 29L43 -35", ROWS]], corners: [[-11, 29]], width: (k) => mix(k < 0.32 ? 3.4 : 2.2, 6.6, k < 0.32 ? (k / 0.32) ** 1.4 : ((1 - k) / 0.68) ** 1.2) },
  ask: { lines: [["M-26 -23C-26 -41 -14 -51 1 -51C17 -51 27 -40 27 -26C27 -7 1 -7 1 15", ROWS]], dot: [1, 39, 6.8] },
  page: {
    lines: [["M0 43H-32V-43H9L32 -20V43H0", 31], ["M9 -43V-20H32", 8], ["M-15 4H15", 7], ["M-15 21H6", 7]],
    corners: [[-32, 43], [-32, -43], [9, -43], [32, -20], [32, 43], [9, -20]],
  },
  /** Vazgeçilince: halka düz bir çizgiye iner. */
  flat: { lines: [["M-38 0H38", ROWS]], width: (k) => 3.2 * Math.sin(Math.PI * k) ** 0.6 },
} as const satisfies Record<string, Drawing>;

const made = new Map<GlyphName, Thread>();
/** İşaretin noktaları; ilk istenince hazırlanır. */
export function shapeOf(name: GlyphName): Thread {
  const old = made.get(name);
  if (old) return old;
  const { lines, corners = [], width = () => LINE }: Drawing = SHAPES[name];
  const out = thread();
  let n = 0;
  lines.forEach(([d, count], line) => {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", d);
    const all = path.getTotalLength();
    // Çizgiden çizgiye geçerken kalem kalkar: başta ve sonda aynı yerde birer nokta daha vardır.
    const [lead, tail] = [line ? 1 : 0, line < lines.length - 1 ? 1 : 0];
    const steps = count - 1 - lead - tail;
    const first = n;
    for (let i = 0; i < count; i++, n++) {
      const { x, y } = path.getPointAtLength((all * clamp(i - lead, 0, steps)) / steps);
      [out.x[n], out.y[n]] = [x, y];
      out.w[n] = i < lead || i > steps + lead ? UP : width(n / (ROWS - 1));
    }
    for (const [x, y] of corners) {
      let near = first;
      for (let i = first; i < n; i++) if (Math.hypot(out.x[i]! - x, out.y[i]! - y) < Math.hypot(out.x[near]! - x, out.y[near]! - y)) near = i;
      if (Math.hypot(out.x[near]! - x, out.y[near]! - y) < all / steps) [out.x[near], out.y[near]] = [x, y];
    }
  });
  made.set(name, out);
  return out;
}
/** İşareti yazan kalemin ucu; `u` yazılan pay */
export function penAt(name: GlyphName, u: number): [number, number] {
  const { x, y } = shapeOf(name);
  const at = clamp(u) * (ROWS - 1);
  const i = Math.min(ROWS - 2, Math.floor(at));
  return [mix(x[i]!, x[i + 1]!, at - i), mix(y[i]!, y[i + 1]!, at - i)];
}

/** Zil bu noktadan asılıdır. */
const PIVOT = -51;
const NONE = [0, 0, UP] as const;

export class Glyph {
  /** Gölgelendiriciye giden köşeler: x, y, yarı kalınlık */
  readonly data = new Float32Array(ROWS * 3);
  readonly dot = new Float32Array(3);
  private now = thread();
  private from = thread();
  private spot: readonly [number, number, number] = NONE;
  private old: readonly [number, number, number] = NONE;
  private name: GlyphName = "loop";
  private at = 0;
  private time = 0;
  private written = false;

  constructor() {
    this.set("loop", 0);
  }
  /** Yeni biçime `time` saniyede bükülür; `written` ise baştan, kalemle yazılır. */
  set(name: GlyphName, time: number, written = false): void {
    for (const k of ["x", "y", "w"] as const) this.from[k].set(this.now[k]);
    this.old = this.spot;
    Object.assign(this, { name, time, written, at: 0 });
    this.step(0);
  }
  step(dt: number): void {
    const { now, from, time, name, written } = this;
    if (this.at > time) return;
    this.at += dt;
    const u = time ? clamp(this.at / time) : 1;
    const to = shapeOf(name);
    if (written) {
      const tip = u * (ROWS - 1);
      const [px, py] = penAt(name, u);
      for (let i = 0; i < ROWS; i++) [now.x[i], now.y[i], now.w[i]] = i <= tip ? [to.x[i]!, to.y[i]!, to.w[i]!] : [px, py, to.w[Math.floor(tip)]!];
    } else if (u >= 1) for (const k of ["x", "y", "w"] as const) now[k].set(to[k]);
    else bend(from, to, (far) => smooth(u * 1.3 - far * 0.3), now);
    const dot = "dot" in SHAPES[name] ? (SHAPES[name] as Drawing).dot! : NONE;
    // Nokta, işaretin ucundan damlar.
    const k = smooth(u * 1.6 - 0.6);
    const [a, b] = [this.old, dot];
    this.spot = a === b ? b : a[2] === UP && b[2] === UP ? NONE : [mix(a[2] === UP ? b[0] : a[0], b[0], k), mix(a[2] === UP ? now.y[ROWS - 1]! : a[1], b[1], k), mix(Math.max(0, a[2]), Math.max(0, b[2]), k) || UP];
  }
  /**
   * Köşeleri hazırlar. `scale`: gözbebeğine sığan ölçü; `swing` ve `clap`: zilin ve tokmağın salınımı (radyan); `hop`:
   * noktanın zıplaması; `reel`: halkanın makara gibi dönmesi ve açısı
   */
  lay(scale: number, swing: number, clap: number, hop: number, reel: number, turn: number): void {
    const { now, data, dot, spot } = this;
    const spin = (x: number, y: number, a: number): [number, number] => [x * Math.cos(a) - (y - PIVOT) * Math.sin(a), PIVOT + x * Math.sin(a) + (y - PIVOT) * Math.cos(a)];
    for (let i = 0; i < ROWS; i++) {
      const [x, y] = swing ? spin(now.x[i]!, now.y[i]!, swing) : [now.x[i]!, now.y[i]!];
      const w = now.w[i]!;
      data.set([x * scale, y * scale, w <= 0 ? w : w * scale * (1 + reel * 0.75 * Math.sin((i / (ROWS - 1)) * Math.PI * 2 - turn))], i * 3);
    }
    const [x, y] = swing || clap ? spin(spot[0], spot[1], clap) : spot;
    dot.set([x * scale, (y + hop) * scale, spot[2] <= 0 ? UP : spot[2] * scale]);
  }
}
