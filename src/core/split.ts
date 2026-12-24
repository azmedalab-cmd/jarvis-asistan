import { fold, plainly } from "./text";
import type { Routine } from "./types";

/**
 * Tek cümlede söylenen birden çok isteği parçalara ayırır: "Discord'u aç, sonra sesi 30 yap".
 * Burada yalnızca nereden bölünebileceği bulunur; parçaların anlaşılıp anlaşılmadığına `local.ts` bakar.
 */

const TIME = /^(saniye|sn|dakika|dk|saat|gun|hafta|ay|yil)$/;
const NUMERIC = /^(\d|bir$|iki$|uc$|dort$|bes$|alti$|yedi$|sekiz$|dokuz$|on$|yirmi$|otuz$|kirk$|elli$|yarim$|bucuk$|ceyrek$)/;
const GREETING = /^(merhaba|selam|gunaydin|tesekkurler|sagol|iyi (aksamlar|gunler|geceler)|sag ol|tesekkur ederim|cok tesekkurler|hey)$/;
const VERB = /^(ac|kapat|baslat|calistir|durdur|duraklat|yap|kis|artir|arttir|yukselt|azalt|dusur|gec|cal|oynat|kilitle|kur|ara|bul|anlat|oku|oner|soyle|ver|indir|sustur|ayarla|etkinlestir|tasi|gonder|iptal|hatirlat|uyandir|yaz|sil|sor|at|ekle|goster|bitir|unut|yak|sondur|cevir|ogren|bak)$/;
const QUESTION_END = /(?:^| )(saat kac|nasil|nedir|kimdir|neresi|gunlerden ne|ayin kaci|var mi|yok mu|kac derece|kac lira|kac tl|kac eder|ne zaman)$/;

/** Söz bir istek ya da soru gibi mi bitiyor? "Bugün çok yoruldum" değildir. */
export function wishLike(text: string): boolean {
  const t = fold(plainly(text));
  return VERB.test(t.split(" ").at(-1)!) || QUESTION_END.test(t) || /(?:^| )(ne|kim|kac|hangi\w*|nerede|neden|mi|mu)(?: \S+)?$/.test(t);
}
export const isGreeting = (text: string): boolean => GREETING.test(fold(text));

/** Açık ayraçlardan böler: virgül, nokta, "ve", "sonra", "ardından", "bir de", "ayrıca", "hem ... hem" */
export function clauses(text: string): string[] {
  const tokens = text.trim().split(/\s+/);
  const w = tokens.map(fold);
  const parts: string[] = [];
  let now: string[] = [];
  const cut = () => {
    if (now.some((x) => fold(x))) parts.push(now.join(" "));
    now = [];
  };
  for (let i = 0; i < tokens.length; i++) {
    const x = w[i]!;
    const before = w[i - 1] ?? "";
    const next = w[i + 1] ?? "";
    // "10 dakika sonra", "2 saat ve 10 dakika" ayraç değildir.
    const timed = TIME.test(before.replace(/(dan|den|lik)$/, "")) || /^(biraz|az|az|bundan|den|dan)$/.test(before);
    if (x === "bir" && /^(de|da)$/.test(next)) {
      cut();
      i++;
      continue;
    }
    if (/^(ondan|bundan|daha|en)$/.test(x) && /^sonra(sinda)?$/.test(next) && now.length > 1) {
      cut();
      i++;
      continue;
    }
    // "Discord'u aç ama sesi kıs"
    const but = /^(ama|fakat)$/.test(x) && wishLike(now.join(" ")) && wishLike(tokens.slice(i + 1).join(" "));
    if (but || x === "ve" ? !(timed && NUMERIC.test(next)) : /^(sonra|sonrasinda|ardindan|ayrica|hem|akabinde)$/.test(x) && !timed) {
      cut();
      if (/^(de|da)$/.test(next)) i++;
      continue;
    }
    if (x === "once" && !now.length) continue;
    const token = tokens[i]!;
    // "7. sınıf", "19.30" ve "Dr." cümle sonu değildir.
    const ends = /[,;]$/.test(token) || (/[!?…]$/.test(token) || (/\.$/.test(token) && !/^\d+\.$/.test(token) && token.length > 4));
    now.push(ends ? token.replace(/[,;.!…]+$/, "") : token);
    if (ends) cut();
  }
  cut();
  return parts;
}

/** Bağlaçsız söylenenler: "saat kaç hava nasıl", "steam'i aç discord'u aç". Fiilden, sorudan ya da selamdan sonra böler. */
export function runOn(text: string): string[] {
  const tokens = text.trim().split(/\s+/);
  const w = tokens.map(fold);
  const parts: string[] = [];
  let from = 0;
  for (let i = 0; i < tokens.length - 1; i++) {
    const said = w.slice(from, i + 1).join(" ");
    const next = w[i + 1]!;
    if (/^(misin|misiniz|musun|musunuz|mi|mu|m[iu]yim|lutfen|artik|hemen|oldu|olacak|bana|bir|et|ederim|icin)$/.test(next)) continue;
    if (GREETING.test(said) || (i > from && (VERB.test(w[i]!) || /^(misin|musun|misiniz)$/.test(w[i]!) || QUESTION_END.test(said)))) {
      parts.push(tokens.slice(from, i + 1).join(" "));
      from = i + 1;
    }
  }
  parts.push(tokens.slice(from).join(" "));
  return parts.length > 1 && parts.every((x) => x.includes(" ") || isGreeting(x) || isGreeting(parts[0]!)) ? parts : [text];
}

/** Ortak fiili dağıtır: "discord", "spotify'ı aç" → "discord aç". En kısa ortak son denenir. */
export function borrowed(part: string, next: string): string[] {
  const tokens = next.split(/\s+/);
  return tokens.slice(1).map((_, i) => `${part} ${tokens.slice(tokens.length - 1 - i).join(" ")}`);
}

/** Birden çok istek söylendi mi? Mod adı bunlardan yalnızca biriyse mod tek başına çalışmasın diye bakılır. */
export function manyWishes(text: string, routines: Routine[]): boolean {
  const t = fold(text);
  if (routines.some((r) => [r.name, ...r.phrases].some((p) => fold(p) === t))) return false;
  return clauses(text).filter(wishLike).length > 1;
}
