import { fold } from "./text";
import type { Lang } from "./types";
import type { Fetcher } from "./world";

/** Bilgi soruları ve döviz: Vikipedi ve Avrupa Merkez Bankası kurları. Ücretsiz ve anahtarsız. */

const NOT_A_TOPIC =
  /\b(masal|hikaye|fikra|siir|saka|espri|sarki|kendin\w*|kendini|geschichte|witz|gedicht|joke|story|poem|yourself)\b|^(bu|su|o|bunlar|sunlar|onlar|bunu|sunu|onu|ben|sen|biz|siz|das|dies|es|er|sie|it|this|that|he|she|they|you|adin|adim|ismin|ismim)$/;

/** "Kuantum fiziği nedir?", "Atatürk kimdir", "Bana kara delikleri anlat" → aranacak konu */
export function topicOf(text: string): string | null {
  const topic = askedTopic(text);
  return topic && !NOT_A_TOPIC.test(fold(topic)) ? topic : null;
}

function askedTopic(text: string): string | null {
  const plain = text.trim().replace(/[.!?…]+$/, "").replace(/\s+/g, " ");
  const tokens = plain.split(" ");
  const w = tokens.map(fold);
  const t = w.join(" ");
  if (w.length > 9) return null;
  const drop = (from: number, to = w.length) => tokens.slice(from, to).join(" ").replace(/['’]\p{L}+$/u, "");
  const start = /^(peki|bana|biraz|acaba|lutfen|jarvis)$/.test(w[0]!) ? 1 : 0;
  const tail: [RegExp, number][] = [
    [/ (hakkinda|ile ilgili) (kisaca )?(bilgi|bir seyler?) (ver|verir|verebilir|anlat|soyle)( misin)?$/, 0],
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
  const head = /^(was ist|wer ist|was sind|was bedeutet|erklare( mir)?|erzahl( mir)? (etwas )?(uber|von)|what is|what are|who is|who was|what does|tell me about|explain) (ein |eine |einen |der |die |das |den |a |an |the )?/.exec(t);
  if (!head) return null;
  return drop(head[0].trim().split(" ").length).replace(/ mean$/, "") || null;
}

export interface Article {
  title: string;
  text: string;
  url: string;
}

interface Page {
  title: string;
  extract?: string;
  index?: number;
  pageprops?: { disambiguation?: string };
}

/** Parantez içi okunuş ve kaynak artıklarını atar, ilk iki üç cümleyi bırakır. */
function brief(extract: string, limit: number): string {
  let t = extract;
  for (let prev = ""; prev !== t; ) {
    prev = t;
    t = t.replace(/\s*[([][^()[\]]*[)\]]/g, "");
  }
  t = t.replace(/\s+([,.;])/g, "$1").replace(/\s+/g, " ").trim();
  const sentences = t.match(/.+?(?:(?<!\b(?:d|ö|M|Dr|St|bkz|yy|\p{Lu}|\d{1,4}))[.!?](?=\s|$)|$)/gsu) ?? [t];
  let out = "";
  for (const s of sentences) {
    if (out && (out + s).length > limit) break;
    out += s;
  }
  return out.trim();
}

export async function lookUp(topic: string, lang: Lang, get: Fetcher, limit = 330): Promise<Article | null> {
  const read = async (generator: Record<string, string>): Promise<Page[]> => {
    const q = new URLSearchParams({
      action: "query", format: "json", formatversion: "2", origin: "*", redirects: "1",
      prop: "extracts|pageprops", ppprop: "disambiguation", exintro: "1", explaintext: "1", exsentences: "5", exlimit: "5",
      ...generator,
    });
    const pages = JSON.parse(await get(`https://${lang}.wikipedia.org/w/api.php?${q}`))?.query?.pages;
    return (Array.isArray(pages) ? (pages as Page[]) : [])
      .filter((p) => typeof p?.title === "string" && typeof p.extract === "string" && p.extract.length > 40 && !p.pageprops)
      .sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  };
  // Önce tam başlık ("atatürk" doğru maddeye yönlenir), olmazsa metin araması.
  let page = (await read({ generator: "prefixsearch", gpssearch: topic, gpslimit: "1" }))[0];
  if (!page) {
    const key = fold(topic).split(" ").filter((x) => x.length > 2).map((x) => x.slice(0, 4));
    page = (await read({ generator: "search", gsrsearch: topic, gsrlimit: "5" })).find((p) => {
      const about = fold(`${p.title} ${p.extract!.slice(0, 200)}`);
      return key.length > 0 && key.every((k) => about.includes(k));
    });
  }
  if (!page) return null;
  return { title: page.title, text: brief(page.extract!, limit), url: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, "_"))}` };
}

const MONEY: [RegExp, string, string][] = [
  [/^(dolar\w*|usd|dollar\w*)$/, "USD", "dolar"],
  [/^(euro\w*|avro\w*|eur)$/, "EUR", "euro"],
  [/^(lira\w*|tl\w*|try)$/, "TRY", "lira"],
  [/^(sterlin\w*|pound\w*|gbp)$/, "GBP", "sterlin"],
  [/^(frank\w*|franken|chf)$/, "CHF", "frank"],
  [/^(yen\w*|jpy)$/, "JPY", "yen"],
];

export interface Exchange {
  amount: number;
  from: [code: string, name: string];
  to: [code: string, name: string];
}

/** "Dolar kaç TL?", "100 euro kaç dolar", "euro kuru" */
export function exchangeOf(text: string): Exchange | null {
  const w = fold(text.replace(/(\d)[.,](\d)/g, "$1_$2")).split(" ");
  const t = w.join(" ");
  if (!/\bkac\b|\bkuru?\b|\bne kadar\b|\bwie viel\w*|\bhow (much|many)\b/.test(t)) return null;
  const found = w.flatMap((x) => MONEY.filter(([re]) => re.test(x.split("'")[0]!)).map(([, code, name]) => [code, name] as [string, string]));
  const from = found[0];
  if (!from || w.length > 8) return null;
  const n = /(?:^| )(\d+(?: \d+)?)(?= |$)/.exec(t)?.[1]?.replace(" ", ".");
  const to = found.find(([c]) => c !== from[0]) ?? (from[0] === "TRY" ? (["EUR", "euro"] as [string, string]) : (["TRY", "lira"] as [string, string]));
  return { amount: Number(n ?? 1), from, to };
}

export async function exchange(q: Exchange, get: Fetcher): Promise<number> {
  const rate = JSON.parse(await get(`https://api.frankfurter.dev/v1/latest?base=${q.from[0]}&symbols=${q.to[0]}`))?.rates?.[q.to[0]];
  if (!Number.isFinite(rate)) throw new Error("Kur alınamadı.");
  return q.amount * rate;
}
