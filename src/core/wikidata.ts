import { genitive } from "./about";
import { inPlace, isIt } from "./ask";
import type { Article } from "./knowledge";
import { filled, listed, onDate } from "./pack";
import type { Relation, Wanted } from "./relations";
import { fold } from "./text";
import type { Lang } from "./types";
import type { Fetcher } from "./world";

/**
 * Vikiveri: tek bir bilgi sorulduğunda ("Wer hat … geschrieben", "… hangi yıl kuruldu") cevabı cümleden değil,
 * alanından okur. Ücretsiz ve anahtarsızdır. Alan boşsa cevap verilmez.
 */

const LOCALE = { tr: "tr-TR", de: "de-DE", en: "en-GB" } as const;
const by = <T>(lang: Lang, tr: T, de: T, en: T): T => ({ tr, de, en })[lang];

/** Sorulan ilişkinin Vikiveri'deki alanları; ilki boşsa sıradakine bakılır. */
const FIELD: Partial<Record<Relation, string[]>> = {
  capital: ["P36"], people: ["P1082"], money: ["P38"], speaks: ["P37"], continent: ["P30"], area: ["P2046"], borders: ["P47"],
  author: ["P50"], painter: ["P170", "P84"], director: ["P57"], performer: ["P175"], composer: ["P86"], inventor: ["P61"], founder: ["P112"],
  born: ["P569"], bornIn: ["P19"], died: ["P570"], diedIn: ["P20"], age: ["P569"], spouse: ["P26"],
  height: ["P2044", "P2048"], length: ["P2043"], depth: ["P4511"], weight: ["P2067"], country: ["P17"],
  founded: ["P571"], published: ["P577"], invented: ["P575", "P571"], president: ["P35"], leader: ["P6"], works: ["P800"],
};

interface Claim {
  rank?: string;
  mainsnak?: { datavalue?: { type: string; value: unknown } };
  qualifiers?: Record<string, { datavalue?: { type: string; value: unknown } }[]>;
}
interface Entity {
  id: string;
  title: string;
}

const ask = async (host: string, params: Record<string, string>, get: Fetcher) => JSON.parse(await get(`https://${host}/w/api.php?${new URLSearchParams({ format: "json", formatversion: "2", origin: "*", ...params })}`));

/** Parantezli açıklaması atılmış başlık: "Titanic (1997 film)" → "Titanic" */
const short = (title: string) => title.replace(/ \([^)]*\)$/, "");
const key = (s: string) => fold(short(s)).replace(/['.,:!?-]/g, " ").replace(/\b(?:the|der|die|das)\b/g, " ").replace(/\s+/g, " ").trim();

/** Adı söylenenle aynı olan maddeler; aynı adı taşıyan birden çok şey olabilir (gemi ve film). */
async function entities(name: string, lang: Lang, get: Fetcher): Promise<Entity[]> {
  const { query } = await ask(`${lang}.wikipedia.org`, { action: "query", generator: "prefixsearch", gpssearch: name, gpslimit: "5", redirects: "1", prop: "pageprops", ppprop: "wikibase_item|disambiguation" }, get);
  const pages: { title: string; index?: number; pageprops?: { wikibase_item?: string; disambiguation?: string } }[] = Array.isArray(query?.pages) ? query.pages : [];
  const via: { from: string; to: string }[] = Array.isArray(query?.redirects) ? query.redirects : [];
  const said = key(name);
  const words = said.split(" ");
  const same = (title: string) => key(title) === said || via.some((r) => r.to === title && key(r.from) === said);
  // "Einstein" → "Albert Einstein": bütün sözleri taşıyan başlık da olur, ama aynı adlılardan sonra gelir.
  const holds = (title: string) => words.every((x) => key(title).split(" ").includes(x)) && key(title).split(" ").length <= words.length + 2;
  return pages
    .filter((p) => /^Q\d+$/.test(p.pageprops?.wikibase_item ?? "") && p.pageprops?.disambiguation === undefined && (same(p.title) || holds(p.title)))
    .sort((a, b) => Number(same(b.title)) - Number(same(a.title)) || (a.index ?? 0) - (b.index ?? 0))
    .slice(0, 3)
    .map((p) => ({ id: p.pageprops!.wikibase_item!, title: p.title }));
}

async function claims(id: string, field: string, get: Fetcher): Promise<Claim[]> {
  const all: Claim[] = (await ask("www.wikidata.org", { action: "wbgetclaims", entity: id, property: field }, get))?.claims?.[field] ?? [];
  const real = all.filter((c) => c.rank !== "deprecated" && c.mainsnak?.datavalue);
  const best = real.some((c) => c.rank === "preferred") ? real.filter((c) => c.rank === "preferred") : real;
  // Görevi biten başkan, eski para birimi: bitişi yazılı olan bugünün cevabı değildir.
  const now = best.filter((c) => !c.qualifiers?.P582);
  return /^(?:P35|P6|P36|P38|P37|P17|P1082)$/.test(field) ? now : now.length ? now : best;
}

const itemOf = (c: Claim) => (c.mainsnak!.datavalue!.value as { id?: string }).id;
interface Time {
  y: number;
  m: number;
  d: number;
}
function timeOf(value: unknown): Time | null {
  const { time, precision } = (value ?? {}) as { time?: string; precision?: number };
  const m = /^([+-])(\d+)-(\d\d)-(\d\d)T/.exec(time ?? "");
  if (!m || (precision ?? 0) < 9) return null;
  return { y: Number(m[2]) * (m[1] === "-" ? -1 : 1), m: precision! >= 10 ? Number(m[3]) : 0, d: precision! >= 11 ? Number(m[4]) : 0 };
}
/** Paketin tarih yazısı: "14.3.1879" ya da "1879" */
const packed = (t: Time) => (t.d ? `${t.d}.${t.m}.${t.y}` : String(t.y));

const UNIT: Record<string, [tr: string, de: string, en: string]> = {
  Q11573: ["metre", "Meter", "metres"], Q828224: ["kilometre", "Kilometer", "kilometres"], Q174728: ["santimetre", "Zentimeter", "centimetres"], Q174789: ["milimetre", "Millimeter", "millimetres"],
  Q3710: ["fit", "Fuß", "feet"], Q253276: ["mil", "Meilen", "miles"], Q712226: ["kilometrekare", "Quadratkilometer", "square kilometres"], Q25343: ["metrekare", "Quadratmeter", "square metres"], Q35852: ["hektar", "Hektar", "hectares"],
  Q11570: ["kilogram", "Kilogramm", "kilograms"], Q191118: ["ton", "Tonnen", "tonnes"], Q41803: ["gram", "Gramm", "grams"], Q100995: ["pound", "Pfund", "pounds"],
};
function amountOf(value: unknown, lang: Lang): string | null {
  const { amount, unit } = (value ?? {}) as { amount?: string; unit?: string };
  const n = Number(amount);
  const id = /Q\d+$/.exec(unit ?? "")?.[0];
  if (!Number.isFinite(n) || (id && !UNIT[id])) return null;
  const say = (x: number) => x.toLocaleString(LOCALE[lang], { maximumFractionDigits: 2 });
  return `${say(n)}${id ? ` ${UNIT[id]![by(lang, 0, 1, 2)]}` : ""}`;
}

async function labels(ids: string[], lang: Lang, get: Fetcher): Promise<string[]> {
  if (!ids.length) return [];
  const found = (await ask("www.wikidata.org", { action: "wbgetentities", ids: ids.slice(0, 12).join("|"), props: "labels", languages: lang, languagefallback: "1" }, get))?.entities ?? {};
  return ids.flatMap((id) => (typeof found[id]?.labels?.[lang]?.value === "string" ? [found[id].labels[lang].value as string] : []));
}

/** Sorulan bilginin cümlesi */
function sentence(rel: Relation, title: string, said: string[], text: string, lang: Lang): string | null {
  const v = listed(said, lang);
  const of = lang === "tr" ? genitive(title) : title;
  const plural = said.length > 1;
  switch (rel) {
    case "capital": return by(lang, `${of} başkenti ${isIt(v)}.`, `Die Hauptstadt ist ${v}.`, `The capital of ${title} is ${v}.`);
    case "people": return by(lang, `${of} nüfusu yaklaşık ${v}.`, `${title} hat rund ${v} Einwohner.`, `${title} has about ${v} people.`);
    case "money": return by(lang, `${of} para birimi: ${v}.`, `${title}, Währung: ${v}.`, `${title}, currency: ${v}.`);
    case "speaks": return by(lang, `${of} resmî ${plural ? "dilleri" : "dili"}: ${v}.`, `${title}, Amtssprache${plural ? "n" : ""}: ${v}.`, `${title}, official language${plural ? "s" : ""}: ${v}.`);
    case "continent": return by(lang, `${title}: ${v}.`, `${title}: ${v}.`, `${title}: ${v}.`);
    case "area": return by(lang, `${of} yüzölçümü ${v}.`, `${title} hat eine Fläche von ${v}.`, `${title} covers ${v}.`);
    case "borders": return by(lang, `${of} komşuları: ${v}.`, `${title} grenzt an: ${v}.`, `${title} borders: ${v}.`);
    case "bornIn": return by(lang, `${title}, doğum yeri: ${v}.`, `${title} wurde in ${v} geboren.`, `${title} was born in ${v}.`);
    case "diedIn": return by(lang, `${title}, ölüm yeri: ${v}.`, `${title} starb in ${v}.`, `${title} died in ${v}.`);
    case "spouse": return by(lang, `${title}, evlilikleri: ${v}.`, `${title}, verheiratet mit: ${v}.`, `${title}, married to: ${v}.`);
    case "height": return by(lang, `${title}: ${v}.`, `${title}: ${v}.`, `${title}: ${v}.`);
    case "length": return by(lang, `${of} uzunluğu ${v}.`, `${title}, Länge: ${v}.`, `${title}, length: ${v}.`);
    case "depth": return by(lang, `${of} derinliği ${v}.`, `${title}, Tiefe: ${v}.`, `${title}, depth: ${v}.`);
    case "weight": return by(lang, `${title}, ağırlığı: ${v}.`, `${title}, Gewicht: ${v}.`, `${title}, weight: ${v}.`);
    case "country": return by(lang, `${title} ${inPlace(v)}.`, `${title}: ${v}.`, `${title} is in ${v}.`);
    case "president": return by(lang, `${of} devlet başkanı ${isIt(v)}.`, `Staatsoberhaupt von ${title}: ${v}.`, `The head of state of ${title} is ${v}.`);
    case "leader": return by(lang, `${of} hükûmet başkanı ${isIt(v)}.`, `Regierungschef von ${title}: ${v}.`, `The head of government of ${title} is ${v}.`);
    case "works": return by(lang, `${title}, öne çıkan eserleri: ${v}.`, `${title}, bekannte Werke: ${v}.`, `${title}, notable works: ${v}.`);
    default: return filled(text, v, lang) ?? `${title}: ${v}.`;
  }
}

function dated(rel: Relation, title: string, t: Time, died: Time | null, lang: Lang, now: Date): string | null {
  const when = onDate(packed(t), lang);
  switch (rel) {
    case "born": return by(lang, `${title}, ${when} doğdu.`, `${title} wurde ${when} geboren.`, `${title} was born ${when}.`);
    case "died": return by(lang, `${title}, ${when} öldü.`, `${title} starb ${when}.`, `${title} died ${when}.`);
    case "founded": return by(lang, `${title}, kuruluşu: ${packed(t)}.`, `${title}, gegründet ${when}.`, `${title} dates from ${t.y}.`);
    case "published": return by(lang, `${title}, çıkışı: ${packed(t)}.`, `${title} erschien ${when}.`, `${title} came out ${when}.`);
    case "invented": return by(lang, `${title}: ${t.y}.`, `${title}: ${t.y}.`, `${title}: ${t.y}.`);
    case "age": {
      const end = died ?? { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() };
      if (!t.d || !end.d) return null;
      const age = end.y - t.y - (end.m * 31 + end.d < t.m * 31 + t.d ? 1 : 0);
      // Ölümü yazılmamış çok eski bir kişinin yaşı söylenmez.
      if (age < 0 || age > 115) return null;
      return died ? by(lang, `${title} ${age} yaşında öldü.`, `${title} wurde ${age} Jahre alt.`, `${title} lived to be ${age}.`) : by(lang, `${title} ${age} yaşında.`, `${title} ist ${age} Jahre alt.`, `${title} is ${age} years old.`);
    }
    default: return null;
  }
}

/** Sorulan bilgi Vikiveri'de yazılıysa cevabı; değilse `null`. Soru başına en çok yedi istek atılır. */
export async function fromWikidata(wanted: Wanted[], text: string, lang: Lang, get: Fetcher, now: Date): Promise<Article | null> {
  const asked = wanted.filter((w) => FIELD[w.rel]).slice(0, 2);
  const names = asked[0]?.names.slice(0, 2) ?? [];
  let list: Entity[] = [];
  for (const name of names) {
    if (list.length) break;
    list = await entities(name, lang, get);
  }
  for (const { id, title: full } of list) {
    for (const { rel } of asked) {
      for (const field of FIELD[rel]!) {
        const found = await claims(id, field, get);
        if (!found.length) continue;
        const title = short(full);
        const article = (t: string | null): Article | null => (t ? { title: full, text: t, url: `https://www.wikidata.org/wiki/${id}` } : null);
        const value = found[0]!.mainsnak!.datavalue!;
        if (value.type === "time") {
          const times = found.map((c) => timeOf(c.mainsnak!.datavalue!.value)).filter((x) => x !== null).sort((a, b) => a.y - b.y || a.m - b.m || a.d - b.d);
          // Kaynaklar ayrı yıllar yazıyorsa doğum yılı kesin değildir.
          if (!times.length || (/^(?:born|died|age)$/.test(rel) && times.some((x) => x.y !== times[0]!.y))) continue;
          const died = rel === "age" ? timeOf((await claims(id, "P570", get))[0]?.mainsnak?.datavalue?.value) : null;
          const exact = times.find((x) => x.d) ?? times[0]!;
          return article(dated(rel, title, /^(?:born|died|age)$/.test(rel) ? exact : times[0]!, died, lang, now));
        }
        if (value.type === "quantity") {
          const latest = field === "P1082" ? [...found].sort((a, b) => (timeOf(b.qualifiers?.P585?.[0]?.datavalue?.value)?.y ?? 0) - (timeOf(a.qualifiers?.P585?.[0]?.datavalue?.value)?.y ?? 0))[0]! : found[0]!;
          const v = amountOf(latest.mainsnak!.datavalue!.value, lang);
          if (v) return article(sentence(rel, title, [v], text, lang));
          continue;
        }
        const ids = found.map(itemOf).filter((x) => typeof x === "string");
        const said = await labels([...new Set(ids)].slice(0, rel === "borders" || rel === "works" ? 12 : 4), lang, get);
        if (said.length) return article(sentence(rel, title, said, text, lang));
      }
    }
  }
  return null;
}
