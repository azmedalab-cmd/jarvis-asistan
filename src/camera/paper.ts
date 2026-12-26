/**
 * Kameraya tutulan kağıdın yazısı. Yazıyı Windows'un kendi yazı tanıması okur (`electron/pilot.ps1`); burada en net kare
 * seçilir ve okunanın yazı mı, uydurma harf mi olduğuna karar verilir. Görüntü bilgisayardan çıkmaz, saklanmaz.
 */
import { isWord } from "../core/lexicon";
import type { Part } from "../core/onscreen";
import type { Line, Sheet } from "../core/sheet";
import { fold } from "../core/text";
import type { Lang } from "../core/types";
import { t } from "../i18n";

/** Aynı kare iki boyda okunur: `parts` iki kat büyütülmüş, `again` olduğu gibi. */
export interface PaperRead {
  parts: Part[];
  again: Part[];
  /** Windows'ta yazı tanıması kurulu olan diller */
  langs?: Lang[];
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

/** Kağıtlarda en çok geçen sözler; Türkçesi `lexicon.ts` içindedir. */
const COMMON: Record<"de" | "en", Set<string>> = {
  de: new Set(("der die das den dem des ein eine einen einem einer und oder aber ist sind war wird werden hat haben kann nicht kein keine mit fur von vom zum zur auf aus bei bis nach um uhr am im wir ihr ihre ihnen sie ich du " +
    "liebe lieber sehr geehrte damen herren bitte danke vielen dank rechnung betrag summe gesamt euro zahlbar datum strasse montag dienstag mittwoch donnerstag freitag samstag sonntag januar februar marz mai juni juli oktober dezember " +
    "schule eltern termin wichtig achtung vorsicht offnungszeiten geoffnet geschlossen milch brot eier kase butter wasser tee kaffee apfel kartoffeln tomaten zwiebeln fleisch einkaufen wer was wo wann gegen beim schlussel").split(" ")),
  en: new Set(("the and or but is are was were will be been have has had can not no with for from of to at by on in we you your our they it this that these there if when what please thank thanks dear sir madam " +
    "invoice bill amount total due date price pounds dollars street monday tuesday wednesday thursday friday saturday sunday january february march april june july october december " +
    "school parents meeting important caution warning open closed milk bread eggs cheese butter water tea coffee apples potatoes tomatoes onions meat every day before after around back call office key").split(" ")),
};

/** Yazı hangi dilde? Tanıdık sözlerin sayısından; belli değilse boş */
export function tongue(text: string): Lang | undefined {
  const all = fold(text).split(" ").filter((w) => /^\p{L}{2,}$/u.test(w));
  const [de, en] = (["de", "en"] as const).map((x) => all.filter((w) => COMMON[x].has(w)).length) as [number, number];
  // Türkçe sözler eklidir ve listesi uzundur; öbür iki dilin sözleri orada sayılmaz.
  const tr = all.filter((w) => w.length > 2 && !COMMON.de.has(w) && !COMMON.en.has(w) && isWord(w)).length;
  const [best, next] = ([["tr", tr], ["de", de], ["en", en]] as [Lang, number][]).sort((a, b) => b[1] - a[1]) as [[Lang, number], [Lang, number]];
  return best[1] >= Math.max(2, all.length * 0.2) && best[1] >= next[1] * 1.5 ? best[0] : undefined;
}

/** Sözün içindeki işaret, rakam ya da yabancı harf: "Cicek/eri", "toplantl#", "øeöffne+". Yanlış dille ya da el yazısından okunurken çoğalır. */
const ODD = /\p{L}[^\p{L}\d\s'’.,:\-–]+\p{L}|\p{L}\d+\p{L}|\p{Ll}\p{Lu}|[+±#=~^*\\<>|]\p{L}|\p{L}[+±#=~^*\\<>|]|[æøåœđł]/u;
const odd = (text: string): number => {
  const all = text.split(/\s+/).filter((w) => /\p{L}/u.test(w));
  return share(all, (w) => ODD.test(w));
};
/** Okumanın ne kadar iyi göründüğü; yalnızca aynı kağıdın okumalarını karşılaştırmak için */
const worth = (read: PaperRead): number => agreement(words(read.parts), words(read.again)) - odd(words(read.parts));

export interface Reading {
  read: PaperRead;
  /** Okuyan dil */
  by: Lang;
}
/** Aynı kağıdın iki dille okunmuşundan iyisi: kağıdın dili belliyse o dilin okuması, değilse daha tutarlı olan. İlki Velmor'un dilidir. */
export function better(a: Reading, b: Reading): Reading & { lang?: Lang } {
  const [p, q] = [a, b].map((x) => tongue(words(x.read.parts)));
  // Yanlış dilin okuması sözleri bozar ama dili yine belli eder.
  const lang = p && q && p !== q ? (p === a.by ? p : q === b.by ? q : p) : (p ?? q);
  const own = [a, b].find((x) => x.by === lang && sure(x.read));
  if (own) return { ...own, lang };
  // Türkçe okuyucu öbür dillerde "ı" ve "İ" uydurur.
  if (lang && lang !== "tr") {
    const latin = [a, b].find((x) => x.by !== "tr" && sure(x.read));
    if (latin) return { ...latin, lang };
  }
  return { ...(worth(b.read) > worth(a.read) + 0.03 ? b : a), lang };
}

/** Bir satır, öbür okumaların hiçbirinde bu kadar benzer çıkmadıysa söylenmez. */
const LINE_AGREE = 0.6;
const LINE_ODD = 0.34;
/** Basılı yazıda sözün içinde bulunmayan işaretler; "km/h", "kWh" ve "Kind(er)" bozuk sayılmaz. */
const BROKEN = /\p{L}[+±#=~^*\\<>|{}[\]]+\p{L}|\p{L}{2}[+±]|[+±]\p{L}{2}|[æøåœđł]/iu;
const share = (all: string[], is: (w: string) => boolean): number => all.filter(is).length / Math.max(1, all.length);
const familiar = (w: string): boolean => COMMON.de.has(w) || COMMON.en.has(w) || (w.length > 2 && isWord(w));
/**
 * Satırları kağıdın öbür okumalarıyla karşılaştırır (`others`: öbür dilin okuması). Tanığı olmayan ya da bozuk duran satır
 * belirsizdir; bütün sözleri tanıdık olana tanık aranmaz. Yalnızca öbür okumanın gördüğü satırın yeri de boş bırakılır.
 */
export function lines({ parts, again }: PaperRead, others: PaperRead[] = []): Line[] {
  const tidy = (x: string) => fold(x) || x.trim();
  const seen = [again, ...others.flatMap((o) => [o.parts, o.again])].flatMap((list) => {
    const each = list.map((p) => tidy(p.t));
    return [...each, ...each.map((x, i) => `${x} ${each[i + 1] ?? ""}`.trim())];
  });
  const out: Line[] = parts.map((p) => {
    const text = tidy(p.t);
    const all = p.t.split(/\s+/).filter((w) => /\p{L}/u.test(w));
    const good = share(all, (w) => BROKEN.test(w)) < LINE_ODD && ((all.length > 0 && text.split(" ").every(familiar)) || seen.some((x) => agreement(text, x) >= LINE_AGREE));
    return good ? p : { ...p, doubt: true };
  });
  // `again` yarı boydadır.
  for (const p of again) {
    if (p.y === undefined || !p.h || letters(p.t) < 4) continue;
    const [top, bottom] = [p.y * 2, (p.y + p.h) * 2];
    if (parts.some((x) => x.y === undefined || !x.h || Math.min(bottom, x.y + x.h) - Math.max(top, x.y) > 0)) continue;
    const at = out.findIndex((x) => x.y! > top);
    out.splice(at < 0 ? out.length : at, 0, { ...p, x: (p.x ?? 0) * 2, y: top, w: (p.w ?? 0) * 2, h: p.h * 2, doubt: true });
  }
  return out;
}
/** Okumanın geneli bunun altındaysa tek tek harfler yanlış olabilir; kullanıcıya söylenir. Basılı yazıda 95'in altına inmedi. */
const CLEAR = 0.92;
const ROUGH = 0.04;

/** Okunamadıysa kullanıcının ne yapacağı. */
export function advice(read: PaperRead): string {
  if (letters(words(read.parts)) < FEW_LETTERS) return t("Kağıtta yazı göremiyorum. Yazılı yüzünü kameraya çevirip biraz yaklaştırın.");
  const tall = read.parts.map((p) => (p.h ?? 0) / 2).sort((a, b) => a - b)[read.parts.length >> 1]!;
  return tall < SMALL ? t("Yazı bana küçük geliyor. Kağıdı kameraya biraz yaklaştırın.") : t("Yazıyı net göremiyorum. Kağıdı sabit tutup ışığa çevirin.");
}

/**
 * Kağıdı okur. Eğik tutulanı Windows kendisi düzeltir (40 dereceye kadar denendi); yan ya da baş aşağı tutulan
 * burada çevrilip yeniden okunur. Okunamadıysa nedeni döner; emin olunmayan harfler söylenmez.
 * Önce Velmor'un diliyle (`own`) okunur. Kağıt o dilde değilse kurulu öbür dillerle de okunur ve iyi olan seçilir.
 */
export async function readPaper(read: (turn: number, by?: Lang) => Promise<PaperRead | string>, own: Lang = "tr"): Promise<Sheet | string> {
  let first: PaperRead | undefined;
  for (const turn of [0, 180, 90, 270]) {
    const seen = await read(turn, own);
    if (typeof seen === "string") return seen;
    const by = seen.langs?.length && !seen.langs.includes(own) ? seen.langs[0]! : own;
    const reads = [seen];
    let best: Reading & { lang?: Lang } = { read: seen, by, lang: tongue(words(seen.parts)) };
    // Yan duran kağıtta öbür dili denemek boşuna beklemektir: harfler hiçbir dilde tutmaz.
    if (best.lang !== own || !sure(seen)) {
      const rest = (seen.langs ?? []).filter((x) => x !== by && (sure(seen) ? best.lang === undefined || x === best.lang || best.lang === "en" : hopeful(seen)));
      for (const x of rest) {
        const more = await read(turn, x);
        if (typeof more === "string") continue;
        reads.push(more);
        best = better(best, { read: more, by: x });
      }
    }
    const { read: chosen, lang } = best;
    const parts = sure(chosen) ? lines(chosen, reads.filter((x) => x !== chosen)) : [];
    if (parts.some((p) => !p.doubt)) {
      const said = words(parts.filter((p) => !p.doubt));
      const rough = agreement(fold(words(chosen.parts)), fold(words(chosen.again))) < CLEAR || share(said.split(" "), (w) => BROKEN.test(w)) > ROUGH;
      return { path: "", title: t("kağıt"), parts, pictured: true, ...(lang && { lang }), ...(rough && { rough }) };
    }
    first ??= seen;
  }
  return advice(first!);
}

/** Yazı düz duruyor ama seçilemiyor mu? */
const hopeful = (read: PaperRead): boolean => letters(words(read.parts)) >= FEW_LETTERS && agreement(words(read.parts), words(read.again)) >= 0.45;
