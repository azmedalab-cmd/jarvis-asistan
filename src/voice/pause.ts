import { fold } from "../core/text";

/** done: cümle bitti · more: cümlenin devamı gelecek · unsure: belli değil */
export type Pause = "done" | "more" | "unsure";

const ORDER =
  /^(ac|kapat|baslat|durdur|cal|oynat|ekle|sil|kaydet|hatirlat|anlat|oku|soyle|goster|bul|arat|gonder|tasi|yukselt|kis|artir|azalt|degistir|(etkin|devre disi|aktif)\w*tir|yap|kur|oner|hesapla|kilitle|sustur|uyut|gec|kapa|ayir|parcala|dagit|topla|birlestir|sifirla|temizle|kaldir|getir|goruntule|cikar|buyut|kucult|dondur|tanit|sun|sec)(ir|ar|ur|r)?( ?m[iu]s[iu]n(iz)?)?$/;
const ASKING = /^(eder|yapar|nasil|nasilsin|nedir|kimdir|nerede|neler|kac|m[iu](s[iu]n(iz)?|y[iu]m|y[iu]z)?|var|olacak|yapabilirsin|yapabiliyorsun|onerirsin|biliyorsun)$/;
const REPLY = /^(evet|hayir|tamam|olur|olmaz|baska|iptal|vazgec|dur|sus|devam|tesekkurler|merhaba|selam|gunaydin|kimsin|nasilsin)$/;
const OPEN_END =
  /^(\d+|sifir|bir|iki|uc|dort|bes|alti|yedi|sekiz|dokuz|on|yirmi|otuz|kirk|elli|altmis|yetmis|seksen|doksan|yuz|bin|milyon|yuzde|arti|eksi|carpi|bolu|ve|veya|ya|ile|icin|bana|beni|benim|bu|su|o|en|cok|daha|kadar|sonra|once|hangi|mod\w*|sesi?|muzigi?|ekran\w*)$/;

/** Kısa bir duraksamada cümlenin bitip bitmediğini, o ana dek duyulan sözlerden tahmin eder. */
export function pauseAfter(text: string): Pause {
  const words = fold(text).split(" ").filter(Boolean);
  const last = words.at(-1);
  if (!last) return "unsure";
  if (/(,|\.\.\.|…)\s*$/.test(text) || last.includes("'") || OPEN_END.test(last)) return "more";
  // "Otuz yedi çarpı dok…": hesap, sorusu gelene kadar bitmez.
  if (words.some((w) => /^(arti|eksi|carpi|bolu)$/.test(w)) && !ASKING.test(last)) return "more";
  if (REPLY.test(last) && words.length <= 2) return "done";
  if (words.length < 2) return "unsure";
  if (/\b(parca|model|bu) ne$/.test(words.join(" "))) return "done";
  return ORDER.test(last) || ASKING.test(last) || /\?\s*$/.test(text) ? "done" : "unsure";
}
