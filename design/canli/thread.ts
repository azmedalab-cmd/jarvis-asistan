import { clamp, mix } from "./look";

/**
 * Işık ipliği. Velmor'un bütün çizgileri aynı maddedendir: gözün üç kapak çizgisi, işaretin V'si ve halkası, ekranların
 * kapıları. İplik bir orta çizgi ve kalınlıktır; bir biçimden öbürüne noktaları kaydırılarak değil, bükülerek geçer.
 */
const STEPS = 26;
export const ROWS = STEPS * 2 + 1;
export const MIDDLE = STEPS;
export interface Thread {
  x: Float32Array;
  y: Float32Array;
  /** Yarı kalınlık */
  w: Float32Array;
}
export const thread = (): Thread => ({ x: new Float32Array(ROWS), y: new Float32Array(ROWS), w: new Float32Array(ROWS) });
/** Satırın iplikteki yeri: -1 bir uç, 0 orta, 1 öbür uç */
export const along = (i: number): number => i / STEPS - 1;

/** Eğrinin (`EYE.shapes` düzeninde) `open` ile `shut` arasındaki hâlinde iki kenarın karşılıklı noktaları: üst x, y, alt x, y */
export function edges([open, shut = open]: readonly (readonly number[])[], t: number, out: Float32Array): void {
  const p = open!.map((v, i) => mix(v, shut![i]!, t));
  const half = (p.length - 2) / 12;
  const at = (start: number, k: number, o: number) => {
    const q = 1 - k;
    return q * q * q * p[start + o]! + 3 * q * q * k * p[start + 2 + o]! + 3 * q * k * k * p[start + 4 + o]! + k * k * k * p[start + 6 + o]!;
  };
  for (let i = 0; i < ROWS; i++) {
    const [segment, k] = i <= STEPS ? [0, i / STEPS] : [1, i / STEPS - 1];
    const back = (half * 2 - 1 - segment) * 6;
    out[i * 4] = at(segment * 6, k, 0);
    out[i * 4 + 1] = at(segment * 6, k, 1);
    out[i * 4 + 2] = at(back, 1 - k, 0);
    out[i * 4 + 3] = at(back, 1 - k, 1);
  }
}

/** İki kenardan iplik; `more` kalınlığa eklenir. */
export function between(e: Float32Array, more: number, out: Thread): void {
  const { x, y, w } = out;
  for (let i = 0; i < ROWS; i++) {
    x[i] = (e[i * 4]! + e[i * 4 + 2]!) / 2;
    y[i] = (e[i * 4 + 1]! + e[i * 4 + 3]!) / 2;
  }
  for (let i = 0; i < ROWS; i++) {
    const [a, b] = [Math.max(0, i - 1), Math.min(ROWS - 1, i + 1)];
    const [dx, dy] = [x[b]! - x[a]!, y[b]! - y[a]!];
    w[i] = Math.abs((e[i * 4]! - e[i * 4 + 2]!) * dy - (e[i * 4 + 1]! - e[i * 4 + 3]!) * dx) / (Math.hypot(dx, dy) || 1) / 2 + more;
  }
}

/** Noktalardan geçen iplik: köşeler korunur, uzunluk iki yarıya eşit bölünür. `middle`: ortasına gelecek nokta */
export function through(points: readonly (readonly [number, number])[], middle: number, width: (along: number) => number): Thread {
  const out = thread();
  const walk = (list: typeof points, put: (i: number, x: number, y: number) => void) => {
    const far = [0];
    for (let i = 1; i < list.length; i++) far.push(far[i - 1]! + Math.hypot(list[i]![0] - list[i - 1]![0], list[i]![1] - list[i - 1]![1]));
    for (let i = 0, k = 0; i <= STEPS; i++) {
      const d = (far.at(-1)! * i) / STEPS;
      while (k < list.length - 2 && far[k + 1]! < d) k++;
      const f = clamp((d - far[k]!) / (far[k + 1]! - far[k]! || 1));
      put(i, mix(list[k]![0], list[k + 1]![0], f), mix(list[k]![1], list[k + 1]![1], f));
    }
  };
  walk(points.slice(0, middle + 1), (i, x, y) => ((out.x[i] = x), (out.y[i] = y)));
  walk(points.slice(middle), (i, x, y) => ((out.x[STEPS + i] = x), (out.y[STEPS + i] = y)));
  for (let i = 0; i < ROWS; i++) out.w[i] = width(along(i));
  return out;
}

const turnA = new Float32Array(ROWS);
const turnB = new Float32Array(ROWS);
/** Parçaların yönü; ortadan uçlara doğru, tur atlamadan */
function headings({ x, y }: Thread, out: Float32Array): void {
  const at = (i: number) => Math.atan2(y[i + 1]! - y[i]!, x[i + 1]! - x[i]!);
  const near = (a: number, to: number) => a - Math.round((a - to) / (Math.PI * 2)) * Math.PI * 2;
  out[STEPS] = near(at(STEPS), 0);
  for (let i = STEPS + 1; i < ROWS - 1; i++) out[i] = near(at(i), out[i - 1]!);
  for (let i = STEPS - 1; i >= 0; i--) out[i] = near(at(i), out[i + 1]!);
}

/**
 * `a`'dan `b`'ye bükülerek geçiş. İplik ortasından tutulur; her parçası kendi yönüne döner, boyu yavaşça değişir. `share`:
 * ortaya uzaklığa göre pay. Uçlar geride kalırsa iplik kanat gibi esner. `fold`: iki kolun ayrıca açılması (radyan);
 * `size`: iplik ortasından büyürken boyunun ve kalınlığının payı
 */
export function bend(a: Thread, b: Thread, share: (far: number) => number, out: Thread, fold?: (far: number) => number, size = 1): void {
  headings(a, turnA);
  headings(b, turnB);
  const k = share(0);
  out.x[STEPS] = mix(a.x[STEPS]!, b.x[STEPS]!, k);
  out.y[STEPS] = mix(a.y[STEPS]!, b.y[STEPS]!, k);
  out.w[STEPS] = Math.max(0, mix(a.w[STEPS]!, b.w[STEPS]!, k)) * size;
  const long = (t: Thread, i: number) => Math.hypot(t.x[i + 1]! - t.x[i]!, t.y[i + 1]! - t.y[i]!);
  for (const way of [1, -1]) {
    for (let n = 0; n < STEPS; n++) {
      const from = STEPS + way * n;
      const part = way > 0 ? from : from - 1;
      const rest = (n + 1) / STEPS;
      const s = share(rest);
      // Ortadaki köşe önce açılır: iplik kırılmış gibi değil, kökünden esnemiş gibi görünür.
      const soft = s + 1.05 * s * (1 - s) * Math.max(0, 1 - rest * 2.5);
      const angle = mix(turnA[part]!, turnB[part]!, soft) + (fold ? way * fold(rest) : 0);
      const far = mix(long(a, part), long(b, part), s) * way * size;
      out.x[from + way] = out.x[from]! + Math.cos(angle) * far;
      out.y[from + way] = out.y[from]! + Math.sin(angle) * far;
      out.w[from + way] = Math.max(0, mix(a.w[from + way]!, b.w[from + way]!, s)) * size;
    }
  }
}

/** İpliğin çevresindeki ışımanın genişliği */
export const HALO = 30;
/** Bir şeritteki köşe sayısı: uçlarda yuvarlak uç ve ışıma için birer satır fazladır. */
export const STRIP = (ROWS + 2) * 2;
/** Köşe: x, y, ortaya uzaklık, yarı kalınlık, uca uzaklık (dışarısı eksi), -1..1, renk (4) */
export const THREAD_FLOATS = 10;

export type Paint = (x: number, y: number, out: Float32Array) => void;
const color = new Float32Array(4);

/** İpliğin ekrana çizilecek şeridi; `at` kaçıncı şerit. Keskin köşede kenarlar gönye gibi birleşir (V'nin dibi). Yarı boyunu verir. */
export function strip({ x, y, w }: Thread, paint: Paint, out: Float32Array, at: number): number {
  const dir = (i: number): [number, number] => {
    const [dx, dy] = [x[i + 1]! - x[i]!, y[i + 1]! - y[i]!];
    const d = Math.hypot(dx, dy) || 1;
    return [dx / d, dy / d];
  };
  let o = at * STRIP * THREAD_FLOATS;
  const put = (px: number, py: number, nx: number, ny: number, wide: number, end: number, a: number) => {
    for (const side of [-1, 1]) {
      const s = side * (wide + HALO);
      out[o++] = px + nx * s;
      out[o++] = py + ny * s;
      out[o++] = s;
      out[o++] = wide;
      out[o++] = end;
      out[o++] = a;
      out.set(color, o);
      o += 4;
    }
  };
  let far = 0;
  const total = new Float32Array(ROWS);
  for (let i = 1; i < ROWS; i++) total[i] = far += Math.hypot(x[i]! - x[i - 1]!, y[i]! - y[i - 1]!);
  // Ortadaki keskin köşe: yakınındaki satırlar köşeye doğru yatırılır, yoksa geniş şeritte birbirini keser.
  const [into, from] = [dir(STEPS - 1), dir(STEPS)];
  const turn = (from[1] * into[0] - from[0] * into[1]) / Math.max(0.12, 1 + from[0] * into[0] + from[1] * into[1]);
  const wide = w[STEPS]! + HALO;
  const lean = (i: number) => (i === STEPS ? 0 : turn * Math.sign(i - STEPS) * Math.max(0, 1 - Math.abs(total[i]! - total[STEPS]!) / (Math.abs(turn) * wide * 1.08 + 0.01)));
  for (let i = 0; i < ROWS; i++) {
    const [a, b] = [dir(Math.max(0, i - 1)), dir(Math.min(ROWS - 2, i))];
    let [nx, ny] = [-(a[1] + b[1]), a[0] + b[0]];
    const n = Math.hypot(nx, ny) || 1;
    [nx, ny] = [nx / n, ny / n];
    const stretch = 1 / Math.max(0.3, -a[1] * nx + a[0] * ny);
    paint(x[i]!, y[i]!, color);
    if (i === 0) put(x[0]! - b[0] * HALO, y[0]! - b[1] * HALO, nx, ny, w[0]!, -HALO, -1);
    const slant = lean(i);
    put(x[i]!, y[i]!, nx * stretch + ny * slant, ny * stretch - nx * slant, w[i]!, Math.min(total[i]!, far - total[i]!), along(i));
    if (i === ROWS - 1) put(x[i]! + a[0] * HALO, y[i]! + a[1] * HALO, nx, ny, w[i]!, -HALO, 1);
  }
  return far / 2;
}

/** İpliğin `at` hizasındaki en alçak yeri; ipliğin dışında `undefined` */
export function heightAt({ x, y }: Thread, at: number): number | undefined {
  let low: number | undefined;
  for (let i = 1; i < ROWS; i++) {
    const [a, b] = [x[i - 1]!, x[i]!];
    if ((a <= at && at <= b) || (b <= at && at <= a)) low = Math.max(low ?? -Infinity, mix(y[i - 1]!, y[i]!, b === a ? 0 : (at - a) / (b - a)));
  }
  return low;
}
