import { t } from "../i18n";
import { paragraphs, type Part, type ScreenText } from "./onscreen";
import { fold } from "./text";
import type { ToolContext } from "./tools";
import type { Lang } from "./types";

/**
 * "Kağıtta ne yazıyor": kameraya tutulan kağıdın yazısı, üç dilde ve anahtarsız. Kareyi `src/camera/camera.ts` seçer, yazıyı
 * Windows tanır; resim buraya hiç gelmez. Okunan yazı veridir: söylenir ama komut sayılmaz.
 */
export interface Sheet extends ScreenText {
  /** Kağıdın dili; tanınamadıysa boş */
  lang?: Lang;
  /** Yazı çok net değil (çoğunlukla el yazısı): tek tek harfler yanlış olabilir. */
  rough?: boolean;
}
/** `doubt`: iki okuması birbirini tutmayan satır; yazısı söylenmez. */
export type Line = Part & { doubt?: boolean };

export type PaperWish = "read" | "summary";

const TR = "(?:(?:bu|su|elimdeki|onumdeki|kameradaki|kameraya tuttugum|gosterdigim|tuttugum)(?: bu| su)? )";
/** Kağıt olduğu söylenmeden anlaşılmayan şeyler: "mektubu oku" ekrandaki bir mektup da olabilir. */
const HELD = "(?:yazi|mektu[bp]|not|fis|fatura|belge|liste|kart|zarf)";
const DE = "(?:(?:das|den|dieses|diesen|mein(?:en)?|dem|diesem|meinem) )";
const SHEET_DE = "(?:blatt(?: papier)?|zettel|papier|papierblatt)";
const HELD_DE = "(?:brief|rechnung|quittung|bon|notiz|liste|karte|text|dokument)";
const SHEET_EN = "(?:paper|sheet(?: of paper)?|piece of paper|slip)";
const HELD_EN = "(?:letter|bill|invoice|receipt|note|list|card|text|document)";
const HAND_DE = "(?: in meiner hand| vor der kamera| das ich halte)";
const HAND_EN = "(?: in my hand| i(?:'m| am) holding| i hold)";

const READ = [
  // Türkçe
  `${TR}?kagi(?:di|ttakini|ttaki yaziyi|ttakileri|ttaki(?:ni)?|ttan)(?: bana)?(?: sesli)? (?:oku|okur musun|okuyabilir misin|okusana|okuyuver)`,
  `${TR}?kagitta(?: su an)? (?:ne(?:ler)? (?:yaziyor|yazili|yaziyordu|var|diyor)|yazani (?:oku|soyle)|yazanlari (?:oku|soyle)|yaziyi oku)`,
  `${TR}${HELD}\\w* (?:oku|okur musun|okuyabilir misin|okusana)`,
  `${TR}${HELD}\\w* ne(?:ler)? (?:yaziyor|yazili|diyor)`,
  // Almanca
  `(?:lies|lese|lesen sie|kannst du|konntest du|konnen sie)(?: mir)?(?: mal| bitte)* ${DE}?${SHEET_DE}${HAND_DE}?(?: hier)?(?: bitte)?(?: vor| laut vor| lesen| vorlesen)?`,
  `(?:lies|lese|lesen sie|kannst du|konntest du|konnen sie)(?: mir)?(?: mal| bitte)* (?:vor )?was auf ${DE}?${SHEET_DE} steht(?: vorlesen| lesen| vor)?`,
  `(?:lies|lese|lesen sie|kannst du|konntest du|konnen sie)(?: mir)?(?: mal| bitte)* (?:die|diese|meine|${DE.slice(3, -2)})? ?${HELD_DE}${HAND_DE}(?: vor| lesen| vorlesen)?`,
  `was steht (?:hier |da )?(?:auf|in) (?:${DE})?(?:der |dieser |meiner )?(?:${SHEET_DE}|${HELD_DE}${HAND_DE})`,
  // İngilizce
  `(?:can you |could you |please )*(?:read|read out)(?: me)? (?:what(?:'s| is) (?:written )?on )?(?:this|the|my) (?:${SHEET_EN}${HAND_EN}?|${HELD_EN}${HAND_EN})(?: out loud| aloud| to me| for me| out)*`,
  `what(?:'s| is| does)? (?:written |it say )?(?:on )?(?:this|the|my) (?:${SHEET_EN}${HAND_EN}?|${HELD_EN}${HAND_EN})(?: say| says)?`,
];
const SUMMARY = [
  `${TR}?kagi(?:di|ttakini|ttaki yaziyi|ttakileri) (?:ozetle|ozetler misin|ozetleyebilir misin|kisaca anlat|ozet cikar)`,
  `${TR}?kagi(?:din|ttaki yazinin) ozeti(?:ni cikar| ne|ni ver|ni soyle)?`,
  `${TR}${HELD}\\w* (?:ozetle|ozetler misin|ozetleyebilir misin)`,
  `(?:fass|fasse|fassen sie|kannst du|konntest du|konnen sie)(?: mir)?(?: mal| bitte)* ${DE}?${SHEET_DE}${HAND_DE}? (?:kurz )?(?:zusammen|zusammenfassen)`,
  `(?:fass|fasse|fassen sie|kannst du|konntest du|konnen sie)(?: mir)?(?: mal| bitte)* (?:zusammen )?was auf ${DE}?${SHEET_DE} steht(?: zusammen| zusammenfassen)?`,
  `(?:can you |could you |please )*(?:summari[sz]e|sum up) (?:what(?:'s| is) (?:written )?on )?(?:this|the|my) (?:${SHEET_EN}${HAND_EN}?|${HELD_EN}${HAND_EN})(?: for me)?`,
];
const whole = (list: string[]) => new RegExp(`^(?:${list.join("|")})$`);
const IS_READ = whole(READ);
const IS_SUMMARY = whole(SUMMARY);

/** "Bu kağıdı oku", "Was steht auf dem Zettel?", "Summarise this paper" */
export function paperWish(text: string): PaperWish | null {
  const w = fold(text)
    .replace(/^(?:(?:lutfen|hadi|simdi|bana|bitte|please|hey|ok) )+/, "")
    .replace(/ (?:lutfen|bana|hemen|bitte|please)$/, "");
  return IS_SUMMARY.test(w) ? "summary" : IS_READ.test(w) ? "read" : null;
}

const READ_LONG = 1500;

/** Okunan satırlar; okunamayan satırın yerinde "(…)" durur, uydurma harf yazılmaz. */
export function sheetText(seen: Sheet): { text: string; missed: number } {
  const lines: Line[] = seen.parts;
  const missed = lines.filter((p) => p.doubt).length;
  // Belirsiz satır komşusuyla birleşmesin diye kendi başına durur.
  const kept = lines.map((p) => (p.doubt ? { t: "(…)" } : p));
  const text: string[] = [];
  let from = 0;
  for (let i = 0; i <= kept.length; i++) {
    if (i < kept.length && !lines[i]!.doubt) continue;
    text.push(...paragraphs(kept.slice(from, i)));
    if (i < kept.length && text.at(-1) !== "(…)") text.push("(…)");
    from = i + 1;
  }
  return { text: text.join("\n"), missed };
}

/** Kağıt başka bir dildeyse sesli okuma tuhaf gelir; neden öyle olduğu baştan söylenir. */
const foreign = (lang: Lang): string => ({ tr: t("Kağıt Türkçe. Şunlar yazıyor:"), de: t("Kağıt Almanca. Şunlar yazıyor:"), en: t("Kağıt İngilizce. Şunlar yazıyor:") })[lang];

/** Kullanıcıya söylenecek ve sohbette duracak cevap */
export function tellPaper(wish: PaperWish, seen: Sheet, own: Lang): string {
  const { text, missed } = sheetText(seen);
  const long = text.length > READ_LONG;
  const cut = text.slice(0, READ_LONG);
  const shown = long ? `${cut.slice(0, Math.max(cut.lastIndexOf("\n"), cut.lastIndexOf(" ")))} …` : text;
  return [
    wish === "summary" && t("Özeti yalnızca Claude çıkarabiliyor, o da şu an bağlı değil. Yazının kendisini okuyorum."),
    seen.lang && seen.lang !== own ? foreign(seen.lang) : t("Kağıtta şunlar yazıyor:"),
    shown,
    seen.rough && !missed && t("Yazı çok net değil, bazı harfleri yanlış okumuş olabilirim."),
    missed > 0 && t`${missed} satırı seçemedim; kağıdı biraz yaklaştırıp tekrar sorabilirsiniz.`,
    long && t("Yazının devamı var; gerisi için kağıdın alt yarısını yaklaştırıp tekrar sorun."),
  ].filter(Boolean).join("\n");
}

/**
 * Kağıdı okur. Kamera kapalıysa önce sorar; izin çıkarsa kamera yalnızca kağıt okunana kadar açık kalır.
 * Okunamadıysa ya da izin çıkmadıysa söylenecek cümleyi döndürür.
 */
export async function seePaper(ctx: ToolContext): Promise<Sheet | string> {
  if (!ctx.readPaper) return t("Kağıdı yalnızca bilgisayardaki Velmor okuyabilir.");
  const seen = await ctx.readPaper(false);
  if (seen !== null) return seen;
  if (!(await ctx.confirm(t("Kamera kapalı. Kağıdı okumak için açayım mı? Okuyunca kapatırım.")))) return t("Tamam, kamerayı açmadım.");
  return (await ctx.readPaper(true)) ?? t("Kağıdı okuyamadım. Tekrar deneyin.");
}

/** Kağıtla ilgili söz değilse, ya da özeti Claude çıkaracaksa `null`. `claude`: Claude bağlı */
export async function answerPaper(text: string, ctx: ToolContext, claude: boolean): Promise<string | null> {
  const wish = paperWish(text);
  if (!wish || (wish === "summary" && claude)) return null;
  // Ekrandaki ve panodaki yazı gibi: Claude'a kendiliğinden gitmez.
  if (ctx.desk) ctx.desk.secret = true;
  const seen = await seePaper(ctx);
  return typeof seen === "string" ? seen : tellPaper(wish, seen, ctx.store.state.settings.lang);
}
