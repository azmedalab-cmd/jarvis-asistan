/** Söylenen ve yazılan sayılar: "otuz beş", "iki bin yirmi altı", "8 buçuk", "200'ün". Kelimeler `fold` edilmiş olmalıdır. */

const NUMBER_WORDS: Record<string, number> = {
  sifir: 0, bir: 1, iki: 2, uc: 3, dort: 4, bes: 5, alti: 6, yedi: 7, sekiz: 8, dokuz: 9,
  on: 10, yirmi: 20, otuz: 30, kirk: 40, elli: 50, altmis: 60, yetmis: 70, seksen: 80, doksan: 90, yuz: 100,
  yarim: 0.5, ceyrek: 0.25, ein: 1, eine: 1, einer: 1, zwei: 2, drei: 3, vier: 4, funf: 5, zehn: 10, zwanzig: 20,
  one: 1, two: 2, three: 3, four: 4, five: 5, ten: 10, twenty: 20,
};
const SCALES: Record<string, number> = { bin: 1e3, milyon: 1e6, milyar: 1e9 };

/** Sayıya yapışan ek: "200ün", "7de", "9'a", "15i" */
const SUFFIX = "n?[iu]n(?:[aei]|d[ae]n?)?|[iuae]|[ysn][iuae]|[dt][ae](?:n|ki)?|y?l[ae]|l[iu]k";
const DIGITS = new RegExp(`^(eksi)?(\\d+(?:virgul\\d+)?)(?:'.*|${SUFFIX})?$`);

/** `i` konumunda başlayan sayıyı ve kapladığı kelime sayısını bulur: "otuz beş" → 35, 2. */
export function numberAt(w: string[], i: number): { value: number; size: number } | null {
  const digits = DIGITS.exec(w[i] ?? "");
  let value = 0;
  let size = 0;
  if (digits) {
    value = Number(digits[2]!.replace("virgul", ".")) * (digits[1] ? -1 : 1);
    size = 1;
    const scale = SCALES[w[i + 1] ?? ""];
    if (scale) {
      value *= scale;
      size++;
    }
  } else {
    // Basamaklar büyükten küçüğe gider: yüzler (2), onlar (1), birler (0). "İki üç" iki ayrı sayıdır.
    let group = 0;
    let stage = 3;
    for (let j = i; ; j++) {
      const [plain, tail] = (w[j] ?? "").split("'") as [string, string?];
      const scale = SCALES[plain];
      const v = NUMBER_WORDS[plain];
      if (scale && (size || plain === "bin") && !(size && stage === 3)) {
        value += (group || 1) * scale;
        group = 0;
        stage = 3;
      } else if (v === undefined) break;
      else if (v === 0 || v < 1) {
        if (size) break;
        return { value: v, size: 1 };
      } else if (v === 100 && (stage === 3 || (stage === 0 && group < 10))) {
        group = (group || 1) * 100;
        stage = 2;
      } else if (v >= 10 && v < 100 && stage >= 2) {
        group += v;
        stage = 1;
      } else if (v < 10 && stage >= 1) {
        group += v;
        stage = 0;
      } else break;
      size++;
      if (tail !== undefined) break;
    }
    if (!size) return null;
    value += group;
  }
  if (w[i + size] === "bucuk") {
    value += 0.5;
    size++;
  }
  return { value, size };
}

export function firstNumber(w: string[]): number | undefined {
  for (let i = 0; i < w.length; i++) {
    const n = numberAt(w, i);
    if (n) return n.value;
  }
  return undefined;
}

/** Ek almış sayı kelimesi: "beşi", "dörde", "altıya". Zamir olabilenler ("onu", "ona", "biri") sayı sayılmaz. */
export function spokenNumber(word: string): number | undefined {
  if (/^(on[aiu]\w*|onda\w*|bir\w+|yuz[dlu]\w*)$/.test(word)) return undefined;
  for (const bare of [word, word.replace(/(?:[yn]?[iu]n|y?l[ae]|[yns]?[aeiu]|[dt][ae]n?)$/, "")]) {
    const v = NUMBER_WORDS[bare] ?? NUMBER_WORDS[bare.replace(/d$/, "t")];
    if (v !== undefined) return v;
  }
  return undefined;
}

/** "5dk", "10km", "%15", "1.000" gibi yazımları kelimelere ayırır; sayılar `numberAt` ile okunabilir hale gelir. */
export function spaced(text: string): string {
  return text
    .replace(/%\s*(\d+)/g, "yüzde $1")
    .replace(/(\d)\s*%/g, "yüzde $1")
    .replace(/(\d)\.(?=\d{3}(?!\d))/g, "$1")
    .replace(/(\d)[.,](?=\d)/g, "$1virgul")
    .replace(/(\d)(?=(?:dk|sn|sa|saat|dakika|saniye|gün|gun|hafta|yıl|yil|tl|lira|dolar|euro|km|cm|mm|kg|gr|gram|kilo|litre|lt|ml|metre|mil|gb|mb|tb|kb|derece)\p{L}{0,6}(?!\p{L}))/giu, "$1 ");
}
