import { ageOf, dateIn, type FactDate } from "./about";
import { distance, fold } from "./text";
import type { Lang } from "./types";
import type { Fetcher } from "./world";

/** Bilgi soruları ve döviz: Vikipedi ve Avrupa Merkez Bankası kurları. Ücretsiz ve anahtarsız. */

const NOT_A_TOPIC =
  /\b(masal|hikaye|fikra|siir|saka|espri|sarki|kendin\w*|kendini|geschichte|witz|gedicht|joke|story|poem|yourself)\b|\b(my|your|our|mein\w*|dein\w*|unser\w*)\b|^(bu|su|o|bunlar|sunlar|onlar|bunu|sunu|onu|ben|sen|biz|siz|das|dies|es|er|sie|it|this|that|he|she|they|you|adin|adim|ismin|ismim)$/;

/** "Kuantum fiziği nedir?", "Atatürk kimdir", "Bana kara delikleri anlat" → aranacak konu */
export function topicOf(text: string): string | null {
  const topic = askedTopic(text);
  // "Su nedir?" içilen sudur, "şu nedir?" değil.
  return topic && (/^su$/i.test(topic) || !NOT_A_TOPIC.test(fold(topic))) ? topic : null;
}

const KNOWN_FOR = [
  /^(?:peki )?(?<s>.+?) (?:neyle|ne ile|hangi \w+(?:yla|yle|iyla|iyle|la|le)|neden|niye|nicin|en cok neyle) (?:tanin\w*|bilin\w*|unlu\w*|meshur\w*)$/,
  /^(?:und )?(?:wofur|wodurch|fur was|warum) (?:ist|war|wurde) (?<s>.+?) (?:so )?(?:bekannt|beruhmt)(?: geworden)?$/,
  /^(?:and )?(?:what|why) (?:is|was|are) (?<s>.+?) (?:(?:best |most |so )?(?:known|famous)(?: for)?)$/,
];

/** "Neyle tanınır" sorusu: tek cümlelik tanım yetmeyebilir. */
export const asksWhyKnown = (text: string): boolean => {
  const t = fold(text.trim().replace(/[.!?…]+$/, "").replace(/^(what|who)['’]?s /i, "$1 is "));
  return KNOWN_FOR.some((re) => re.test(t));
};

function askedTopic(text: string): string | null {
  const plain = text.trim().replace(/[.!?…]+$/, "").replace(/\s+/g, " ").replace(/^(what|who)['’]?s /i, "$1 is ");
  const tokens = plain.split(" ");
  const w = tokens.map(fold);
  const t = w.join(" ");
  if (w.length > 9) return null;
  const drop = (from: number, to = w.length) => tokens.slice(from, to).join(" ").replace(/['’]\p{L}+$/u, "");
  const start = /^(peki|bana|biraz|acaba|lutfen|jarvis|velmor)$/.test(w[0]!) ? 1 : 0;
  // "Yunus Emre neyle tanınır", "wofür ist Zuse bekannt", "what is Hypatia known for": tanımı cevaptır.
  const known = KNOWN_FOR.map((re) => re.exec(t)?.groups?.s).find(Boolean);
  if (known) {
    const at = ` ${t} `.slice(0, ` ${t} `.indexOf(` ${known} `)).split(" ").filter(Boolean).length;
    return drop(Math.max(start, at), at + known.split(" ").length) || null;
  }
  const tail: [RegExp, number][] = [
    [/ (hakkinda|ile ilgili) (kisaca |daha fazla )?(bilgi|(?:(?:bi|bir) ?)?sey(?:ler)?) (ver|verir|verebilir|anlat|soyle)( misin)?$/, 0],
    [/ (hakkinda|ile ilgili) ne (biliyorsun|soyleyebilirsin)$/, 0],
    [/ ne ?dir$| kim ?dir$| ne demek(tir)?$| kimdi$| neydi$| kim$/, 0],
    [/ (anlat|anlatir misin|anlatabilir misin|acikla|aciklar misin|tanit)$/, 1],
  ];
  for (const [re, object] of tail) {
    const m = re.exec(t);
    if (!m) continue;
    const topic = drop(start, w.length - m[0].trim().split(" ").length);
    // "kara delikleri anlat" → "kara delikler"
    return topic ? (object ? topic.replace(/(l[ae]r)[ıi]$/u, "$1").replace(/([aeıioöuü])y[ıiuü]$/u, "$1").replace(/([ıiuü])n[ıiuü]$/u, "$1") : topic) : null;
  }
  const head = /^(was ist|wer ist|was sind|wer sind|wer war|wer waren|was war|was waren|was bedeutet|was heisst|was macht|was versteht man unter|was meint man mit|erklare?( mir)?|erzahle?( mir)? (etwas )?(uber|von)|what is|what are|who is|who are|who was|who were|what was|what were|what does|what do|define|definition of|describe|tell me about|explain) (ein |eine |einen |einem |einer |der |die |das |den |dem |a |an |the )?(eigentlich )?/.exec(t);
  if (!head) return null;
  return drop(head[0].trim().split(" ").length).replace(/ (?:mean|do)$/, "") || null;
}

export interface Article {
  title: string;
  text: string;
  url: string;
}

export interface Page {
  title: string;
  extract?: string;
  index?: number;
  pageprops?: { disambiguation?: string };
}

/** Parantez içi okunuş ve kaynak artıklarını atar, ilk iki üç cümleyi bırakır. */
export function brief(extract: string, limit: number): string {
  let out = "";
  for (const s of sentencesOf(extract)) {
    if (out && (out + s).length > limit) break;
    out += s;
  }
  return out.trim();
}

/** Parantez içleri atılmış metnin cümleleri */
export function sentencesOf(extract: string): string[] {
  let t = extract;
  for (let prev = ""; prev !== t; ) {
    prev = t;
    t = t.replace(/\s*[([][^()[\]]*[)\]]/g, "");
  }
  t = t.replace(/\s+([,.;])/g, "$1").replace(/\s+/g, " ").trim();
  return t.match(/.+?(?:(?<!\b(?:d|ö|M|Dr|St|bkz|yy|[IVX]{2,}|\p{Lu}|\d{1,4}))[.!?](?=\s|$)|$)/gsu) ?? [t];
}

/** `more`: ilk cevapta söylenenden sonrası. `titled`: yalnızca adı söylenenle başlayan madde olur, metinde aranmaz. */
export async function lookUp(topic: string, lang: Lang, get: Fetcher, more = false, titled = false, limit = 330): Promise<Article | null> {
  const page = await findPage(topic, lang, get, more ? 10 : 5, titled);
  if (!page) return null;
  const first = brief(page.extract!, limit);
  const text = more ? brief(page.extract!, 1100).slice(first.length).trim() || "Vikipedi'nin özetinde bundan fazlası yok." : first;
  return { title: page.title, text, url: pageUrl(page, lang) };
}

export const pageUrl = (page: Page, lang: Lang) => `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, "_"))}`;

/** Aramaya uyan maddeler, girişlerinin ilk cümleleriyle */
export async function pagesFor(generator: Record<string, string>, lang: Lang, get: Fetcher, sentences: number): Promise<Page[]> {
  const q = new URLSearchParams({
    action: "query", format: "json", formatversion: "2", origin: "*", redirects: "1",
    prop: "extracts|pageprops", ppprop: "disambiguation", exintro: "1", explaintext: "1", exsentences: String(sentences), exlimit: "5",
    ...generator,
  });
  const pages = JSON.parse(await get(`https://${lang}.wikipedia.org/w/api.php?${q}`))?.query?.pages;
  return (Array.isArray(pages) ? (pages as Page[]) : [])
    .filter((p) => typeof p?.title === "string" && typeof p.extract === "string" && p.extract.length > 40 && !p.pageprops)
    .sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
}

/** Maddenin bütün metni; büyük maddede bile tek istektir. */
export async function wholeText(title: string, lang: Lang, get: Fetcher): Promise<string> {
  const q = new URLSearchParams({ action: "query", format: "json", formatversion: "2", origin: "*", redirects: "1", prop: "extracts", explaintext: "1", titles: title });
  const text: unknown = JSON.parse(await get(`https://${lang}.wikipedia.org/w/api.php?${q}`))?.query?.pages?.[0]?.extract;
  return typeof text === "string" ? text.slice(0, 200_000) : "";
}

async function findPage(topic: string, lang: Lang, get: Fetcher, sentences: number, titled = false): Promise<Page | null> {
  const read = (generator: Record<string, string>) => pagesFor(generator, lang, get, sentences);
  // Önce tam başlık ("atatürk" doğru maddeye yönlenir), olmazsa metin araması.
  let page = (await read({ generator: "prefixsearch", gpssearch: topic, gpslimit: "1" }))[0];
  if (!page && titled) return null;
  if (!page) {
    const key = fold(topic).split(" ").filter((x) => x.length > 2).map((x) => x.slice(0, 4));
    page = (await read({ generator: "search", gsrsearch: topic, gsrlimit: "5" })).find((p) => {
      const title = fold(p.title);
      const about = `${title} ${fold(p.extract!.slice(0, 200))}`;
      // Konu başlıkta da geçmeli: "Bingen" maddesi "Hildegard von Bingen" değildir.
      return key.length > 0 && key.every((k) => about.includes(k)) && key.filter((k) => title.includes(k)).length * 2 >= key.length;
    });
  }
  // Yazım hatası: "fotosntez". Yalnızca başlığı söylenene çok yakın olan kabul edilir.
  if (!page && topic.length >= 5) {
    const said = fold(topic);
    page = (await read({ generator: "prefixsearch", gpssearch: topic, gpslimit: "5", gpsprofile: "fuzzy" })).find((p) => distance(fold(p.title), said) <= (said.length >= 9 ? 2 : 1));
  }
  // Vikipedi'nin kendi yazım önerisi: "barismanco" → "barış manço"
  if (!page && topic.length >= 5) {
    const q = new URLSearchParams({ action: "query", format: "json", formatversion: "2", origin: "*", list: "search", srsearch: topic, srlimit: "1", srprop: "", srinfo: "suggestion" });
    const suggestion: unknown = JSON.parse(await get(`https://${lang}.wikipedia.org/w/api.php?${q}`))?.query?.searchinfo?.suggestion;
    const flat = (x: string) => fold(x).replace(/ /g, "");
    if (typeof suggestion === "string" && distance(flat(suggestion), flat(topic)) <= (topic.length >= 9 ? 2 : 1)) page = (await read({ generator: "prefixsearch", gpssearch: suggestion, gpslimit: "1" }))[0];
  }
  return page ?? null;
}

const LIFE = /^(.+?) (?:(ne zaman|hangi yil(?:da)?|kac yilinda|nerede|nerde|kac yasinda) (dog(?:du|mus)|oldu|olmus|vefat et(?:ti|mis))|kac yasinda|nereli)$/;

/** "Atatürk ne zaman doğdu?", "Messi kaç yaşında?" → kim ve ne sorulduğu */
export function lifeAsked(text: string): { who: string; what: "when" | "where" | "age"; died: boolean; rest: string } | null {
  const tokens = text.trim().replace(/[.!?…]+$/, "").split(/\s+/).filter((x) => fold(x));
  const w = tokens.map(fold);
  const start = /^(peki|acaba|jarvis|velmor)$/.test(w[0] ?? "") ? 1 : 0;
  const m = LIFE.exec(w.slice(start).join(" "));
  if (!m || w.length > 9) return null;
  // "Fetih ne zaman oldu?" ölüm sorusu değildir; harfler Türkçe yazılmışsa ayırt edilir.
  if (/(?<!\p{L})(oldu|olmuş)(?!\p{L})/iu.test(text) && /[ığüşöçİ]/i.test(text)) return null;
  const size = m[1]!.split(" ").length;
  const who = tokens.slice(start, start + size).join(" ").replace(/['’]\p{L}+$/u, "");
  if (NOT_A_TOPIC.test(fold(who))) return null;
  const what = /yasinda/.test(m[0]) ? "age" : /nere/.test(m[0]) ? "where" : "when";
  return { who, what, died: /^(ol|v)/.test(m[3] ?? ""), rest: tokens.slice(start + size).join(" ") };
}

/** Maddenin başındaki parantezden doğum ve ölüm bilgisini okur: "(2 Ocak 1943, İstanbul - 1 Şubat 1999, İstanbul)" */
export function lifeIn(extract: string): { born: Moment; died?: Moment } | null {
  for (const [, inside] of extract.slice(0, 700).matchAll(/\(([^()]+)\)/g)) {
    const part = inside!.split(/;\s*/).find((x) => /\d{3,4}/.test(x));
    if (!part) continue;
    const [a, b] = part.split(/\s+[-–—]\s+/).map(moment);
    if (a && b) return { born: a, died: b };
    if (a && !part.match(/\s[-–—]\s/) && /^\s*(d\.|doğum)/i.test(part)) return { born: a };
  }
  return null;
}

interface Moment {
  date?: FactDate;
  year: number;
  place?: string;
}

function moment(text: string): Moment | null {
  const m = /^\s*(?:d\.|ö\.|doğum:?|ölüm:?)?\s*((?:\d{1,2} \p{L}+ )?(\d{3,4}))(?:\s*,\s*(.+))?\s*$/iu.exec(text);
  if (!m) return null;
  const date = dateIn(m[1]!);
  return { year: Number(m[2]), ...(date && { date: { ...date, year: Number(m[2]) } }), ...(m[3] && { place: m[3].trim() }) };
}

/** Kişinin doğum, ölüm ve yaş sorularını Vikipedi'den cevaplar; tarih bulunamazsa `null`. */
export async function lifeOf(q: NonNullable<ReturnType<typeof lifeAsked>>, get: Fetcher, now: Date): Promise<Article | null> {
  const page = await findPage(q.who, "tr", get, 5);
  const life = page && lifeIn(page.extract!);
  if (!life) return null;
  const { born, died } = life;
  const say = (m: Moment) => (m.date ? `${m.date.day} ${new Date(2000, m.date.month - 1, 1).toLocaleDateString("tr-TR", { month: "long" })} ${m.year}` : String(m.year));
  const at = (m: Moment) => (m.date ? new Date(m.year, m.date.month - 1, m.date.day) : new Date(m.year, 11, 31));
  const age = (end: Date) => `${born.date && (!died || died.date) ? "" : "yaklaşık "}${born.date ? ageOf(born.date, end) : end.getFullYear() - born.year}`;
  let text: string | undefined;
  if (q.what === "where") {
    const place = q.died ? died?.place : born.place;
    text = place && `${page.title}, ${q.died ? "ölüm" : "doğum"} yeri: ${place}.`;
  } else if (q.what === "age") {
    text = died ? `${page.title} ${say(died)} ${died.date ? "tarihinde" : "yılında"}, ${age(at(died))} yaşındayken vefat etti.` : `${page.title} ${age(now)} yaşında.`;
  } else if (q.died) {
    text = died ? `${page.title} ${say(died)} ${died.date ? "tarihinde" : "yılında"} vefat etti.` : `Vikipedi'de ${page.title} için bir ölüm tarihi yok.`;
  } else text = `${page.title}, ${say(born)} doğumlu.`;
  return text ? { title: page.title, text, url: pageUrl(page, "tr") } : null;
}

const MONEY: [RegExp, string, string][] = [
  [/^(dolar\w*|usd|dollars?)$/, "USD", "dolar"],
  [/^(euro\w*|avro\w*|eur)$/, "EUR", "euro"],
  [/^(lira\w*|tl\w*|try)$/, "TRY", "lira"],
  [/^(sterlin\w*|pounds?|pfund|gbp)$/, "GBP", "sterlin"],
  [/^(frank\w*|franken|francs?|chf)$/, "CHF", "frank"],
  [/^(yen\w*|jpy)$/, "JPY", "yen"],
];

/** Paranın öbür dillerdeki adı */
const MONEY_NAME: Record<string, [de: string, en: string]> = { USD: ["Dollar", "dollars"], EUR: ["Euro", "euros"], TRY: ["Lira", "lira"], GBP: ["Pfund", "pounds"], CHF: ["Franken", "francs"], JPY: ["Yen", "yen"] };
export const moneySaid = ([code, name]: [string, string], lang: Lang) => (lang === "tr" ? name : MONEY_NAME[code]![lang === "de" ? 0 : 1]);

export interface Exchange {
  amount: number;
  from: [code: string, name: string];
  to: [code: string, name: string];
}

/** "Dolar kaç TL?", "100 euro kaç dolar", "euro kuru" */
export function exchangeOf(text: string): Exchange | null {
  const w = fold(text.replace(/(\d)[.,](\d)/g, "$1_$2")).split(" ");
  const t = w.join(" ");
  if (!/\bkac\b|\bkuru?\b|\bne kadar\b|\bwie viel\w*|\bhow (much|many)\b|\bwechselkurs\b|\bexchange rate\b|^\d+(?:[_ ]\d+)? \S+ (?:in|to|nach) \S+$/.test(t)) return null;
  const found = w.flatMap((x) => MONEY.filter(([re]) => re.test(x.split("'")[0]!)).map(([, code, name]) => [code, name] as [string, string]));
  const from = found[0];
  if (!from || w.length > 8) return null;
  // "100 dolra kaç lira": tutarın yanındaki söz anlaşılmadıysa lirayı çevirmek yanlış cevap olur.
  const unit = /(?:^| )\d+(?:[_ ]\d+)?'?(?:l[iu]k)? ([a-z]+)/.exec(t)?.[1];
  if (unit && !MONEY.some(([re]) => re.test(unit)) && !/^(kac|ne|bin|milyon|milyar|yuz|adet|tane|in)$/.test(unit)) return null;
  const n = /(?:^| )(\d+(?: \d+)?)(?= |$)/.exec(t)?.[1]?.replace(" ", ".");
  const to = found.find(([c]) => c !== from[0]) ?? (from[0] === "TRY" ? (["EUR", "euro"] as [string, string]) : (["TRY", "lira"] as [string, string]));
  return { amount: Number(n ?? 1), from, to };
}

export async function exchange(q: Exchange, get: Fetcher): Promise<number> {
  const rate = JSON.parse(await get(`https://api.frankfurter.dev/v1/latest?base=${q.from[0]}&symbols=${q.to[0]}`))?.rates?.[q.to[0]];
  if (!Number.isFinite(rate)) throw new Error("Kur alınamadı.");
  return q.amount * rate;
}
