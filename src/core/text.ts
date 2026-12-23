/** Türkçe/Almanca/İngilizce konuşma metnini karşılaştırma için sadeleştirir. */
export function fold(text: string): string {
  return text
    .toLocaleLowerCase("tr")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ı/g, "i")
    .replace(/ß/g, "ss")
    .replace(/['’`´]/g, "'")
    .replace(/[^\p{L}\p{N}' ]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function words(text: string): string[] {
  return fold(text).split(" ").filter(Boolean);
}

/** Uyandırma adı için ses benzerliği: Whisper "Jarvis"i "Çarvis", "Carvis", "Djarvis" yazabiliyor. */
export function phonetic(word: string): string {
  return fold(word)
    .replace(/'.*$/, "") // Jarvis'e → jarvis
    .replace(/dsch|dj|tsch|sch/g, "c")
    .replace(/j/g, "c")
    .replace(/w/g, "v")
    .replace(/ph/g, "f")
    .replace(/y/g, "i")
    .replace(/q|ck/g, "k")
    .replace(/x/g, "ks")
    .replace(/z/g, "s")
    .replace(/(.)\1+/g, "$1");
}

export function distance(a: string, b: string): number {
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(
        prev[j]! + 1,
        row[j - 1]! + 1,
        prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    prev = row;
  }
  return prev[b.length]!;
}

function soundsLike(heard: string, name: string): boolean {
  if (heard === name) return true;
  const allowed = name.length >= 9 ? 2 : name.length >= 5 ? 1 : 0;
  return distance(heard, name) <= allowed;
}

const MAX_WORDS_BEFORE_NAME = 3;
const GREETINGS = new Set(["hey", "hei", "ey", "hi", "ok", "okay", "tamam", "selam", "merhaba", "hallo", "hello", "alo", "sevgili"]);

/**
 * Metinde asistanın adı geçiyorsa addan sonraki komutu döndürür.
 * `null`: ad yok. `""`: yalnızca ad söylenmiş.
 */
export function afterWakeWord(text: string, name: string): string | null {
  const tokens = text.split(/\s+/).filter((t) => /[\p{L}\p{N}]/u.test(t));
  const nameTokens = name.split(/\s+/).filter(Boolean);
  if (!nameTokens.length) return null;
  const target = phonetic(nameTokens.join(""));

  const lastStart = tokens.length - 1;
  for (let i = 0; i <= Math.min(MAX_WORDS_BEFORE_NAME, lastStart); i++) {
    // Whisper tek kelimelik adı ikiye bölebilir ("Jar vis") ya da iki kelimeyi birleştirebilir.
    const sizes = new Set([nameTokens.length, nameTokens.length + 1, nameTokens.length - 1]);
    for (const size of sizes) {
      if (size < 1 || i + size > tokens.length) continue;
      const heard = phonetic(tokens.slice(i, i + size).join(""));
      if (soundsLike(heard, target)) {
        const after = tokens
          .slice(i + size)
          .join(" ")
          .replace(/^[\s,.;:!?-]+/, "")
          .trim();
        // "Müziği kapat Jarvis": ad sondaysa komut önündedir. "Hey Jarvis" ise yalnızca sesleniştir.
        const before = tokens.slice(0, i).filter((t) => !GREETINGS.has(fold(t)));
        return after || before.join(" ").replace(/[\s,;:-]+$/, "");
      }
    }
  }

  // "Oyun modunu etkinleştir Jarvis" gibi adın sonda söylendiği kısa cümleler.
  if (tokens.length > nameTokens.length && tokens.length <= 12) {
    const tail = tokens.slice(-nameTokens.length);
    if (soundsLike(phonetic(tail.join("")), target)) {
      return tokens
        .slice(0, -nameTokens.length)
        .join(" ")
        .replace(/[\s,;:-]+$/, "");
    }
  }
  return null;
}

/** Whisper'ın sessizlikte uydurduğu bilinen kalıplar. */
const HALLUCINATIONS = [
  "altyazi m k",
  "altyazi mk",
  "altyazi",
  "izlediginiz icin tesekkurler",
  "izlediginiz icin tesekkur ederim",
  "abone olmayi unutmayin",
  "bir sonraki videoda gorusmek uzere",
  "untertitel der amara org community",
  "untertitelung des zdf",
  "vielen dank furs zuschauen",
  "thanks for watching",
  "thank you for watching",
];

export function isNoise(text: string): boolean {
  if (/^\s*[[(*♪].*[\])*♪]\s*$/u.test(text)) return true; // [Müzik], (gülme)
  const f = fold(text).replace(/'/g, "");
  if (f.length < 2) return true;
  if (HALLUCINATIONS.some((h) => f === h || f.startsWith(h + " "))) return true;
  const w = f.split(" ");
  return w.length >= 6 && new Set(w).size <= 2; // "ve ve ve ve ve ve"
}

/** Akan metinden seslendirilmeye hazır cümleleri ayırır. */
export class SentenceSplitter {
  private buffer = "";

  push(delta: string): string[] {
    this.buffer += delta;
    const out: string[] = [];
    for (;;) {
      const m = /([.!?…]["'”’)]*)\s+|\n+/.exec(this.nextSearchable());
      if (!m) break;
      const end = this.offset + m.index + (m[1]?.length ?? 0);
      const sentence = this.buffer.slice(0, end).trim();
      const rest = this.buffer.slice(this.offset + m.index + m[0].length);
      if (sentence && isAbbreviation(sentence, rest)) {
        this.offset += m.index + m[0].length;
        continue;
      }
      this.buffer = rest;
      this.offset = 0;
      if (sentence) out.push(sentence);
    }
    return out;
  }

  flush(): string[] {
    const last = this.buffer.trim();
    this.buffer = "";
    this.offset = 0;
    return last ? [last] : [];
  }

  private offset = 0;
  private nextSearchable(): string {
    return this.buffer.slice(this.offset);
  }
}

/** "Dr. Ayşe", "3. sırada" gibi yerlerde cümleyi bölme. */
function isAbbreviation(sentence: string, rest: string): boolean {
  if (/(^|\s)(dr|prof|doç|sn|bkz|vb|vs|örn|no|mr|mrs|ms|z\.b|ca|bzw)\.$/i.test(sentence)) return true;
  return /(^|\s)\d{1,4}\.$/.test(sentence) && /^\p{Ll}/u.test(rest);
}

/** Seslendirmeden önce markdown kalıntılarını ve bağlantıları temizler. */
export function forSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/^\s*(?:[-*•]|#{1,6})\s+/gm, "")
    .replace(/[*_`]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
