import { brief, sentencesOf } from "../core/knowledge";
import { fold } from "../core/text";
import type { Lang, PcInfo } from "../core/types";
import type { Fetcher } from "../core/world";
import type { Hologram } from "./hologram";
import { partInfo } from "./parts";
import { reading } from "./samples";
import { t, translated, upperFirst } from "../i18n";
import { mark } from "../i18n/mark";

/** Sunumun bir adımı: öne çıkacak parça (yoksa modelin tamamı) ve söylenecek söz */
export interface Line {
  part?: number;
  text: string;
}
/** Sunumda ne anlatılacağını hazırlar. `pc`: bilgisayar modelinin son okunan değerleri */
export type Narrate = (model: Hologram, pc?: PcInfo) => Promise<Line[]>;

/** İnternetten gelen modelde en çok bu kadar parça öne çıkar. */
const MAX_PARTS = 7;
const RETRY_MS = 1200;

export const narrator = (lang: () => Lang, get: Fetcher): Narrate => async (model, pc) => {
  const { info, parts } = model;
  if (info.kind === "motor") return aboutMotor(model);
  if (info.kind === "pc") return aboutPc(model, pc);

  let reached = true;
  const read = () => storyOf(info.asked!, info.words ?? "", lang(), get);
  // Vikipedi art arda istekte bir süre cevap vermez; biraz bekleyip bir kez daha denenir.
  const story = info.asked ? await read().catch(() => new Promise((r) => setTimeout(r, RETRY_MS)).then(read)).catch(() => ((reached = false), null)) : null;
  const shown = lang() === "tr" ? named(model) : [];
  const lines: Line[] = story ? story.first.map((text) => ({ text })) : [{ text: t`${info.asked ? upperFirst(info.asked) : info.title}. ${reached ? t("Bunun hakkında güvenilir bir bilgi bulamadım") : t("Vikipedi'ye şu an ulaşamadım")}; modelin kendisini göstereyim.` }];
  if (shown.length) {
    lines.push({ text: t`Model ${parts.length} parçadan oluşuyor. Öne çıkanlara bakalım.` });
    lines.push(...shown.map(({ part, name, note }) => ({ part, text: note ? `${name}. ${note}` : `${name}.` })));
  } else if (parts.length > 1) lines.push({ text: t`Model ${parts.length} parçadan oluşuyor, ama çizen kişi parçalara tanıdığım adlar vermemiş; o yüzden tek tek anlatmıyorum.` });
  if (story) lines.push(...story.rest.map((text) => ({ text })));
  return lines;
};

/** Adı bilinen parçalar; en büyükler önce, aynı adlılar bir kez */
function named({ parts }: Hologram): { part: number; name: string; note: string }[] {
  const seen = new Set<string>();
  return parts
    .map((p, part) => ({ part, size: p.box.max.length(), known: p.known ? { name: p.name, note: p.note } : partInfo(p.name) }))
    .filter((x) => x.known && parts.length > 1)
    // Ne işe yaradığı bilinen parça, yalnızca adı bilinenden önce gelir.
    .sort((a, b) => Number(!!b.known!.note) - Number(!!a.known!.note) || b.size - a.size)
    .filter((x) => !seen.has(x.known!.name) && seen.add(x.known!.name))
    .slice(0, MAX_PARTS)
    .map(({ part, known }) => ({ part, ...known! }));
}

const MOTOR_START = mark("Bu, dört silindirli bir motor. İşi, yakıtın içindeki enerjiyi dönme hareketine çevirmek.");
const MOTOR_END = translated([
  "Hepsi birlikte dört adımda çalışır: hava ve yakıt emilir, sıkıştırılır, ateşlenir ve yanmış gaz dışarı atılır.",
  "Dört piston sırayla ateşlendiği için güç hiç kesilmez; motor dakikada binlerce kez bu döngüyü tekrarlar.",
]);
const PISTON = /\bpiston\b|\bkolben$/i;

function aboutMotor({ parts }: Hologram): Line[] {
  const pistons = parts.filter((p) => PISTON.test(p.name)).length;
  let told = false;
  return [
    { text: t(MOTOR_START) },
    ...parts.flatMap((p, part): Line[] => {
      if (!PISTON.test(p.name)) return [{ part, text: `${p.name}. ${p.note}` }];
      // Aynı cümle her piston için yinelenmez.
      if (told) return [];
      told = true;
      return [{ part, text: `${pistons > 1 ? t("Pistonlar") : t("Piston")}. ${p.note}` }];
    }),
    ...MOTOR_END.map((text) => ({ text })),
  ];
}

function aboutPc({ parts }: Hologram, pc?: PcInfo): Line[] {
  const now = (live?: string) => {
    const r = live && pc ? reading(live, pc) : null;
    if (!r) return "";
    if (live === "cpu") return t` Şu an yüzde ${pc!.cpu} çalışıyor${r.heat > 0.5 ? t("; epey yoğun") : ""}.`;
    if (live === "memory") return t` Şu an yüzde ${Math.round((100 * pc!.memory.used) / pc!.memory.total)} dolu${r.heat > 0.5 ? t("; birkaç programı kapatmak rahatlatır") : ""}.`;
    if (live === "heat") return t` Şu an ${Math.round(pc!.temperature!)} derece${r.heat > 0.5 ? t("; ısınmış") : ""}.`;
    const disk = pc!.disks.find((d) => `disk:${d.name}` === live)!;
    return t` Yüzde ${Math.round((100 * disk.used) / disk.total)} dolu${r.heat > 0.5 ? t("; yer açmak iyi olur") : ""}.`;
  };
  return [{ text: t("Bu sizin bilgisayarınız. Değerler canlıdır.") }, ...parts.map((p, part) => ({ part, text: `${p.name.replace(/^(?:Disk|Laufwerk) (\w):$/, (_, disk: string) => t`${disk} diski`)}. ${p.note}${now(p.live)}` }))];
}

interface Page {
  title: string;
  missing?: boolean;
  extract?: string;
  pageprops?: object;
  langlinks?: { title: string }[];
}

/**
 * Vikipedi'den modelin kısa hikâyesi: başta söylenecekler ve parçalardan sonrası. Madde, modelin arandığı İngilizce sözle
 * karşılaştırılır: "kartal" kuş olarak arandıysa Kartal ilçesi anlatılmaz.
 */
export async function storyOf(asked: string, words: string, lang: Lang, get: Fetcher): Promise<{ first: string[]; rest: string[]; title: string } | null> {
  const read = async (wiki: string, titles: string[], to: string): Promise<Page[]> => {
    const q = new URLSearchParams({
      action: "query", format: "json", formatversion: "2", redirects: "1", origin: "*", titles: titles.join("|"), prop: "extracts|langlinks|pageprops",
      ppprop: "disambiguation", exintro: "1", explaintext: "1", exlimit: String(titles.length), lllang: to, lllimit: "20",
    });
    const pages = JSON.parse(await get(`https://${wiki}.wikipedia.org/w/api.php?${q}`))?.query?.pages;
    return (Array.isArray(pages) ? (pages as Page[]) : []).filter((p) => !p.missing && !p.pageprops);
  };
  const long = (p?: Page) => (p?.extract && p.extract.length > 60 ? p : undefined);
  let page: Page | undefined;
  if (lang === "en") page = long((await read("en", [words || asked], "tr"))[0]);
  else {
    const text = asked.replace(/['’]\p{L}+$/u, "");
    const bare = text.replace(/(?<=\p{L}{2}[ıiuü])n[ıiuü]$/iu, "").replace(/(?<=\p{L}{2}[^aeıioöuü\s])[ıiuü]$/iu, "").replace(/(?<=\p{L}{2}[aeıioöuü])y[ıiuü]$/iu, "");
    const upper = (x: string) => x.replace(/(^|\s)(\p{L})/gu, (_, a: string, b: string) => a + b.toLocaleUpperCase(lang));
    const own = await read(lang, [...new Set([text, bare, upper(text), upper(bare)])], "en");
    const want = fold(words).split(" ");
    const about = (p: Page) => !words || p.langlinks?.some((l) => fold(l.title).split(" ").some((w) => want.some((x) => w === x || w === `${x}s` || x === `${w}s`)));
    page = long(own.find((p) => about(p) && long(p)));
    if (!page && words) {
      // Maddenin asıl adı başka olabilir: "human heart" → Heart → "Kalp"
      const there = await read("en", [...new Set([words, words.split(" ").at(-1)!, upper(words)])], lang);
      const title = there.flatMap((p) => p.langlinks ?? [])[0]?.title;
      if (title) page = long((await read(lang, [title], "en"))[0]);
    }
  }
  if (!page) return null;
  // Tanım cümlesi uzun olabilir; sonrakilerin uzunu dinlenmez, atlanır.
  const all = sentencesOf(page.extract!).map((s) => s.trim()).filter((s, i) => s.length > 25 && s.length < (i ? 180 : 280) && !/[|{}=]|https?:|Vikipedi/.test(s));
  if (!all.length) return { title: page.title, first: [brief(page.extract!, 300)], rest: [] };
  // Bir kerede iki cümleden çoğu söylenmez; aralarda model döner, parçalar görünür.
  const first = all.slice(0, 2);
  const rest = all.slice(2, 5).filter((_, i, list) => list.slice(0, i + 1).join(" ").length < 480);
  return { title: page.title, first, rest };
}
