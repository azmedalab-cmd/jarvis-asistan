import { gist, sentences } from "./onscreen";
import { fold } from "./text";

/** Pano yalnızca kullanıcı isteyince okunur; izlenmez, saklanmaz. */
export type Copied = { kind: "text"; text: string } | { kind: "image" | "files" | "secret" | "empty" };
export type ClipWish = { ask: "read" | "summary" | "more" | "all" | "count" | "clear" };

const IT = "(?:kopyaladig(?:im|imi|imin|im seyi|im yaziyi|im metni|imda|im seyde)|pano(?:yu|nun|da|daki|dakini|mdaki|mda|mdakini|m|daki yaziyi|daki metni)?|az once kopyaladigimi)";
/** "Kopyaladığımı oku", "panoda ne var", "kopyaladığımı özetle" */
export function clipWish(text: string): ClipWish | null {
  const t = fold(text).replace(/^(?:lutfen|hadi|simdi|bana|su) /, "").replace(/ (?:lutfen|hemen|bana)$/, "");
  const is = (re: string) => new RegExp(`^${IT} (?:${re})$`).test(t);
  if (is("(?:sesli )?(?:oku|okur musun|okusana|soyle)|ne(?:ydi)?|ne (?:var|yaziyor|kopyaladim)") || t === "ne kopyaladim" || t === "ne kopyalamistim") return { ask: "read" };
  if (is("(?:kisaca )?(?:ozetle|ozetler misin|ozet cikar|ozetini (?:cikar|soyle))|ne anlatiyor|kisaca anlat")) return { ask: "summary" };
  if (is("(?:devamini|gerisini) oku")) return { ask: "more" };
  if (is("(?:tamamini|hepsini) oku")) return { ask: "all" };
  if (is("kac (?:kelime|harf|karakter|sozcuk)(?: var)?")) return { ask: "count" };
  if (is("(?:temizle|sil|bosalt)")) return { ask: "clear" };
  return null;
}

/** Bir seferde sesli okunan uzunluk */
const ONCE = 700;

export function tellClip(wish: ClipWish, clip: Copied, sir: (s: string) => string): string {
  if (clip.kind !== "text")
    return sir({ empty: "Panoda bir şey yok. Önce bir yazıyı kopyalayın", secret: "Panodaki yazı gizli olarak işaretli, parola olabilir; onu okumuyorum", image: "Panoda yazı değil, bir resim var", files: "Panoda yazı değil, dosya var" }[clip.kind]);
  const text = clip.text.replace(/\s+/g, " ").trim();
  const words = text.split(" ").length;
  if (wish.ask === "count") return sir(`Kopyaladığınız yazıda ${words.toLocaleString("tr-TR")} kelime, ${text.length.toLocaleString("tr-TR")} karakter var`);
  // Uzun ve boşluksuz yazı parola ya da anahtar olabilir; sesli okunmaz.
  if (words === 1 && /^https?:\/\//i.test(text)) return `Bir bağlantı kopyalamışsınız: ${text.slice(0, 200)}`;
  if (words === 1 && text.length >= 8 && /\d/.test(text) && /[a-zçğıöşü]/i.test(text) && !/^\d+[.,\d]*[a-z%₺€$]{1,3}$/i.test(text)) return sir("Kopyaladığınız şey bir parola ya da kod gibi görünüyor, sesli okumuyorum");
  if (wish.ask === "summary" && words > 40) {
    const main = gist(clip.text.split(/\n+/).map((x) => x.trim()).filter(Boolean), "", 4);
    if (main.length) return `Kısaca: ${main.map((s) => (/[.!?…]$/.test(s) ? s : `${s}.`)).join(" ")}`;
  }
  if (wish.ask === "all" || text.length <= ONCE) return text.slice(0, 6000);
  let head = "";
  for (const s of sentences(text)) {
    if (head && head.length + s.length > ONCE) break;
    head += `${head && " "}${s}`;
  }
  head = head.slice(0, ONCE + 200);
  if (wish.ask === "more") return text.slice(head.length).trim().slice(0, 6000);
  return `${head} … ${sir("Yazı uzun; “kopyaladığımın devamını oku” ya da “kopyaladığımı özetle” diyebilirsiniz")}`;
}
