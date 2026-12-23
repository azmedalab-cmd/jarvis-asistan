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
