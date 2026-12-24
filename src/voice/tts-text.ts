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

/** Supertonic'in beklediği sadeleştirme; sonda noktalama yoksa cümle yarım okunuyor. */
export function cleanForTts(text: string): string {
  let t = text;
  for (const [from, to] of REPLACE) t = t.replace(from, to);
  t = t.trim().normalize("NFKD");
  return /[.!?;:,'")}…]$/.test(t) ? t : `${t}.`;
}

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
