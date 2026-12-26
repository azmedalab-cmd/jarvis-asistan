/**
 * Kameraya tutulan kağıdın yazısı. Yazıyı Windows'un kendi yazı tanıması okur (`electron/pilot.ps1`); burada en net kare
 * seçilir ve okunanın yazı mı, uydurma harf mi olduğuna karar verilir. Görüntü bilgisayardan çıkmaz, saklanmaz.
 */
import type { Part, ScreenText } from "../core/onscreen";
import { t } from "../i18n";

/** Aynı kare iki boyda okunur: `parts` iki kat büyütülmüş, `again` olduğu gibi. */
export interface PaperRead {
  parts: Part[];
  again: Part[];
}

/** Kağıt, bu çözünürlükte okunur; el ve yüz için yeten 640x480'de 30 cm uzaktaki yazı seçilemiyor. */
export const PAPER_SIZE = { width: 1920, height: 1080 };
/** Bulanık karede yazı tanıma harf uydurur, ama iki okumada farklı uydurur. Ölçümde doğru okunanlar 77'nin üstünde, uydurmalar 61'in altındaydı. */
const AGREE = 0.7;
const FEW_LETTERS = 6;
/** Satır yüksekliği (kameranın noktasıyla) bunun altındaysa kağıt uzaktır. */
const SMALL = 11;

const TILES = 8;
/** Karenin netliği: en çok ayrıntı taşıyan bölgelerdeki keskinlik. Arkadaki bulanık oda sonucu düşürmez. */
export function sharpness(gray: Uint8Array, from: number, stride: number, step: number, width: number, height: number): number {
  const sum = new Float64Array(TILES * TILES);
  const count = new Uint32Array(TILES * TILES);
  for (let y = 2; y < height - 2; y += 3) {
    const row = Math.floor((y * TILES) / height) * TILES;
    for (let x = 2; x < width - 2; x += 2) {
      const i = from + y * stride + x * step;
      const edge = 4 * gray[i]! - gray[i - step]! - gray[i + step]! - gray[i - stride]! - gray[i + stride]!;
      const tile = row + Math.floor((x * TILES) / width);
      sum[tile]! += edge * edge;
      count[tile]!++;
    }
  }
  const best = [...sum].map((s, i) => s / Math.max(1, count[i]!)).sort((a, b) => b - a).slice(0, TILES);
  return best.reduce((a, b) => a + b, 0) / best.length;
}

const words = (parts: Part[]): string => parts.map((p) => p.t).join(" ").replace(/\s+/g, " ").trim();
const letters = (text: string): number => text.match(/[\p{L}\d]/gu)?.length ?? 0;

/** İki okumanın benzerliği (0-1): birini öbürüne çevirmek için değişmesi gereken harflerin payından. */
export function agreement(a: string, b: string): number {
  // Uzun sayfada başı yeter; bütün sayfayı karşılaştırmak yarım saniye sürerdi.
  const [p, q] = [a.slice(0, 1500), b.slice(0, 1500)];
  if (!p || !q) return 0;
  let row = Uint16Array.from({ length: q.length + 1 }, (_, i) => i);
  for (let i = 1; i <= p.length; i++) {
    const next = new Uint16Array(q.length + 1);
    next[0] = i;
    for (let j = 1; j <= q.length; j++) next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (p[i - 1] === q[j - 1] ? 0 : 1));
    row = next;
  }
  return 1 - row[q.length]! / Math.max(p.length, q.length);
}

/** Okunan yazıya güvenilir mi? */
export const sure = (read: PaperRead): boolean => letters(words(read.parts)) >= FEW_LETTERS && agreement(words(read.parts), words(read.again)) >= AGREE;

/** Okunamadıysa kullanıcının ne yapacağı. */
export function advice(read: PaperRead): string {
  if (letters(words(read.parts)) < FEW_LETTERS) return t("Kağıtta yazı göremiyorum. Yazılı yüzünü kameraya çevirip biraz yaklaştırın.");
  const tall = read.parts.map((p) => (p.h ?? 0) / 2).sort((a, b) => a - b)[read.parts.length >> 1]!;
  return tall < SMALL ? t("Yazı bana küçük geliyor. Kağıdı kameraya biraz yaklaştırın.") : t("Yazıyı net göremiyorum. Kağıdı sabit tutup ışığa çevirin.");
}

/**
 * Kağıdı okur. Eğik tutulanı Windows kendisi düzeltir (40 dereceye kadar denendi); yan ya da baş aşağı tutulan
 * burada çevrilip yeniden okunur. Okunamadıysa nedeni döner; emin olunmayan harfler söylenmez.
 */
export async function readPaper(read: (turn: number) => Promise<PaperRead | string>): Promise<ScreenText | string> {
  let first: PaperRead | undefined;
  for (const turn of [0, 180, 90, 270]) {
    const seen = await read(turn);
    if (typeof seen === "string") return seen;
    if (sure(seen)) return { path: "", title: t("kağıt"), parts: seen.parts, pictured: true };
    first ??= seen;
  }
  return advice(first!);
}
