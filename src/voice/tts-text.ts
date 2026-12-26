import { SentenceSplitter, forSpeech } from "../core/text";

const REPLACE: [RegExp, string][] = [
  [/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]+/gu, ""],
  [/[–—‑]/g, "-"],
  [/[“”„«»]/g, '"'],
  [/[‘’´`]/g, "'"],
  [/[_[\]|/#→←\\*~]/g, " "],
  [/ +([,.!?;:'])/g, "$1"],
  [/\s+/g, " "],
];

/**
 * Yazıldığı gibi okununca yanlış çıkan sözler. Türkçede "ben Velmor", "ben Belmor" ya da "Vel Mor" oluyordu; vurgu işareti
 * ilk heceyi, W baştaki sesi belirginleştirir (doğru okunan: önce 15/24, böyle 41/48). Almancada "Sir" "Zir", İngilizcede adı "Velma" okunuyordu.
 */
const SPOKEN: Partial<Record<string, [RegExp, string][]>> = {
  tr: [[/(?<!\p{L})Velmor(?!\p{L})/gu, "Wélmor"]],
  en: [[/(?<!\p{L})Velmor(?!\p{L})/gu, "Velmore"]],
  de: [[/(?<!\p{L})Sir(?!\p{L})/gu, "Sör"]],
};

/**
 * Supertonic'in beklediği sadeleştirme; sonda noktalama yoksa cümle yarım okunuyor.
 * `own`: Velmor'un kendi seslerinin okunuş düzeltmeleri. Hazır sesler ve onaylı Ultron eskisi gibi okur.
 */
export function cleanForTts(text: string, lang: string, own: boolean): string {
  let t = text;
  for (const [from, to] of [...REPLACE, ...((own && SPOKEN[lang]) || [])]) t = t.replace(from, to);
  // Çift soru işaretinde model cümlenin sonunu yükseltiyor; tekinde çoğu soru düz cümle gibi iniyordu.
  if (own) t = t.replace(/\?+/g, "??");
  t = t.trim().normalize("NFKD");
  return /[.!?;:,'")}…]$/.test(t) ? t : `${t}.`;
}

/** Soru cümlesiyle mi bitiyor? Sonu yükselerek okunur (`effect.ts`). */
export const asks = (text: string): boolean => /\?["'”’)\s]*$/.test(text);

/** Bundan uzun cümle, ilk sesi geciktirmesin diye virgülden bölünür. */
const LONG = 160;
/** İlk parça daha da kısadır: ses onunla başlar. */
const FIRST = 90;
/** İlk cümleden sonrakiler bu uzunluğa kadar birleştirilir: kısa cümlenin üretimi, okunmasından uzun sürebiliyor. */
const TOGETHER = 120;

/**
 * Söylenecek metni sırayla okunacak parçalara böler: satırlar, cümleler, çok uzun cümlede virgüller.
 * İlk cümle tek başınadır ki ses hemen başlasın; o okunurken gerisi hazırlanır.
 */
export function spokenParts(text: string): string[] {
  const out: string[] = [];
  for (const line of text.replace(/```[\s\S]*?```/g, "\n").split(/\n+/)) {
    const splitter = new SentenceSplitter();
    for (const sentence of [...splitter.push(forSpeech(line)), ...splitter.flush()]) out.push(...atCommas(sentence, out.length ? LONG : FIRST));
  }
  const [first, ...rest] = out.filter((x) => /[\p{L}\p{N}]/u.test(x));
  if (first === undefined) return [];
  const parts = [first];
  for (const next of rest) {
    const last = parts.at(-1)!;
    if (parts.length === 1 || last.length + next.length > TOGETHER) parts.push(next);
    else parts[parts.length - 1] = `${last}${/[.!?…:;,]["'”’)]*$/.test(last) ? "" : "."} ${next}`;
  }
  return parts;
}

function atCommas(sentence: string, limit: number): string[] {
  if (sentence.length <= limit) return [sentence];
  // Ortaya en yakın virgül; 3,5 gibi sayılar bölünmez.
  const cuts = [...sentence.matchAll(/[,;:]\s/g)].map((m) => m.index + 1).filter((at) => at > 30 && at < sentence.length - 30);
  if (!cuts.length) return [sentence];
  const at = cuts.reduce((a, b) => (Math.abs(b - sentence.length / 2) < Math.abs(a - sentence.length / 2) ? b : a));
  return [...atCommas(sentence.slice(0, at), limit), ...atCommas(sentence.slice(at).trim(), LONG)];
}
