import type { Vec } from "./kit";

/** Kağıdın boyu (piksel); ekranda büyütülüp küçültülür, kaydedilen resim bu boydadır. */
export const PAPER = { w: 1200, h: 800 };

export type Op =
  | { kind: "stroke"; color: string; size: number; erase: boolean; points: Vec[] }
  /** Boyanan yatay parçalar: üçlüler hâlinde satır, başı ve sonu */
  | { kind: "fill"; color: string; spans: Int16Array }
  | { kind: "clear" };

/** Aynı renk sayılan en büyük fark (kanal başına) */
const NEAR = 56;
/** Boya çizginin altına bu kadar piksel girer; kenarda beyaz iz kalmasın. */
const UNDER = 2;
/** Parmak çizginin üstüne gelirse bu kadar yakındaki boş yer doldurulur. */
const SLIP = 16;

/**
 * Kovayla doldurulacak alan. `paint` boyalı katmanın pikselleri (RGBA), `walls` sayfanın çizgileri (0'dan büyükse duvar).
 * Sonuç, `Op` içindeki `spans`tır; doldurulacak yer yoksa boştur.
 */
export function flood(paint: Uint8ClampedArray, walls: Uint8Array | undefined, w: number, h: number, x: number, y: number): Int16Array {
  const start = freeNear(walls, w, h, Math.round(x), Math.round(y));
  if (start < 0) return new Int16Array();
  const px = new Uint32Array(paint.buffer, paint.byteOffset, w * h);
  const from = start * 4;
  const [r, g, b, a] = [paint[from]!, paint[from + 1]!, paint[from + 2]!, paint[from + 3]!];
  const exact = px[start]!;
  const same = (i: number): boolean => {
    if (walls?.[i]) return false;
    if (px[i] === exact) return true;
    const k = i * 4;
    // Saydam yerin rengi anlamsızdır; yalnızca saydamlığı karşılaştırılır.
    if (Math.abs(paint[k + 3]! - a) > NEAR) return false;
    return a < NEAR || (Math.abs(paint[k]! - r) <= NEAR && Math.abs(paint[k + 1]! - g) <= NEAR && Math.abs(paint[k + 2]! - b) <= NEAR);
  };
  const mask = new Uint8Array(w * h);
  const stack = [start];
  while (stack.length) {
    let i = stack.pop()!;
    if (mask[i]) continue;
    const row = Math.floor(i / w) * w;
    while (i > row && !mask[i - 1] && same(i - 1)) i--;
    let [up, down] = [false, false];
    for (; i < row + w && !mask[i] && same(i); i++) {
      mask[i] = 1;
      const above = i >= w && !mask[i - w] && same(i - w);
      if (above && !up) stack.push(i - w);
      up = above;
      const below = i + w < w * h && !mask[i + w] && same(i + w);
      if (below && !down) stack.push(i + w);
      down = below;
    }
  }
  return spansOf(mask, w, h);
}

function freeNear(walls: Uint8Array | undefined, w: number, h: number, x: number, y: number): number {
  if (x < 0 || y < 0 || x >= w || y >= h) return -1;
  if (!walls?.[y * w + x]) return y * w + x;
  for (let r = 1; r <= SLIP; r++) {
    for (let k = 0; k < 16; k++) {
      const px = Math.round(x + Math.cos((k * Math.PI) / 8) * r);
      const py = Math.round(y + Math.sin((k * Math.PI) / 8) * r);
      if (px >= 0 && py >= 0 && px < w && py < h && !walls[py * w + px]) return py * w + px;
    }
  }
  return -1;
}

/** Maskeyi her yöne `UNDER` piksel büyütüp satır parçalarına çevirir. */
function spansOf(mask: Uint8Array, w: number, h: number): Int16Array {
  const rows: [number, number][][] = Array.from({ length: h }, () => []);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      if (!mask[row + x]) continue;
      const from = x;
      while (x < w && mask[row + x]) x++;
      const span: [number, number] = [Math.max(0, from - UNDER), Math.min(w, x + UNDER)];
      for (let k = Math.max(0, y - UNDER); k <= Math.min(h - 1, y + UNDER); k++) rows[k]!.push(span);
    }
  }
  const out: number[] = [];
  rows.forEach((spans, y) => {
    spans.sort((a, b) => a[0] - b[0]);
    let now: [number, number] | undefined;
    for (const [from, to] of spans) {
      if (now && from <= now[1]) now[1] = Math.max(now[1], to);
      else {
        if (now) out.push(y, ...now);
        now = [from, to];
      }
    }
    if (now) out.push(y, ...now);
  });
  return Int16Array.from(out);
}

/** Boyanan alanın kağıda oranı (0-1) */
export function share(spans: Int16Array): number {
  let sum = 0;
  for (let i = 0; i < spans.length; i += 3) sum += spans[i + 2]! - spans[i + 1]!;
  return sum / (PAPER.w * PAPER.h);
}

/** Durunca titremeyi siler, hızlanınca geride kalmaz. `p` yeni yer, `speed` saniyede pencere boyu */
export function steady(last: Vec, p: Vec, speed: number, dt: number): Vec {
  const slow = 1 - Math.min(1, Math.max(0, (speed - 0.05) / 0.9));
  const k = 1 - Math.exp(-dt / (0.014 + 0.075 * slow));
  return { x: last.x + (p.x - last.x) * k, y: last.y + (p.y - last.y) * k };
}

/** Noktalardan geçen yumuşak çizgi. `from` sıradaki noktadan başlanır; önceki parçayla ek yeri belli olmaz. */
export function curve(g: Pick<CanvasRenderingContext2D, "beginPath" | "moveTo" | "lineTo" | "quadraticCurveTo" | "stroke">, points: Vec[], from: number, last: boolean): void {
  const first = points[Math.max(0, from - 1)];
  if (!first) return;
  const middle = (i: number) => ({ x: (points[i - 1]!.x + points[i]!.x) / 2, y: (points[i - 1]!.y + points[i]!.y) / 2 });
  g.beginPath();
  if (from < 2) g.moveTo(points[0]!.x, points[0]!.y);
  else {
    const m = middle(from - 1);
    g.moveTo(m.x, m.y);
  }
  for (let i = Math.max(1, from); i < points.length; i++) {
    const m = middle(i);
    g.quadraticCurveTo(points[i - 1]!.x, points[i - 1]!.y, m.x, m.y);
  }
  // Tek noktalı çizgi de bir benek bırakır.
  if (last || points.length === 1) g.lineTo(points.at(-1)!.x + (points.length === 1 ? 0.01 : 0), points.at(-1)!.y);
  g.stroke();
}
