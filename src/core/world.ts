import type { Lang, Place } from "./types";
import { fold, mend } from "./text";

/**
 * Hava, güneş saatleri ve haberler. Hepsi ücretsiz ve anahtarsız: Open-Meteo ve haber kuruluşlarının RSS akışları.
 * Gelen metin başkalarının yazdığı veridir; yalnızca gösterilir ve okunur.
 */
export type Fetcher = (url: string) => Promise<string>;

/** Masaüstünde ana süreç yalnızca bu adreslere istek atar. */
export const WORLD_HOSTS = [
  "geocoding-api.open-meteo.com",
  "api.open-meteo.com",
  "feeds.bbci.co.uk",
  "www.trthaber.com",
  "rss.dw.com",
  "www.tagesschau.de",
  "news.google.com",
  "www.bing.com",
  "tr.wikipedia.org",
  "de.wikipedia.org",
  "en.wikipedia.org",
  "www.wikidata.org",
  "api.frankfurter.dev",
  // Oyunların gereksinimleri (`fit.ts`)
  "store.steampowered.com",
];

export async function findPlaces(query: string, lang: Lang, get: Fetcher): Promise<Place[]> {
  const q = new URLSearchParams({ name: query.trim(), count: "5", language: lang, format: "json" });
  const data = JSON.parse(await get(`https://geocoding-api.open-meteo.com/v1/search?${q}`));
  const rows: any[] = Array.isArray(data?.results) ? data.results : [];
  return rows
    .filter((r) => typeof r?.name === "string" && Number.isFinite(r.latitude) && Number.isFinite(r.longitude))
    .map((r) => ({
      name: r.name,
      region: [...new Set([r.admin1, r.country].filter((x) => typeof x === "string" && x !== r.name))].join(", "),
      lat: r.latitude,
      lon: r.longitude,
    }));
}

export interface Day {
  code: number;
  max: number;
  min: number;
  rain: number;
  sunrise: string;
  sunset: string;
}
export interface Forecast {
  now: { temp: number; feels: number; code: number; wind: number };
  /** Bugün, yarın, öbür gün */
  days: Day[];
}

export async function forecast(place: Place, get: Fetcher): Promise<Forecast> {
  const q = new URLSearchParams({
    latitude: String(place.lat),
    longitude: String(place.lon),
    current: "temperature_2m,apparent_temperature,weather_code,wind_speed_10m",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset",
    timezone: "auto",
    forecast_days: "3",
  });
  const d = JSON.parse(await get(`https://api.open-meteo.com/v1/forecast?${q}`));
  if (!d?.current || !Array.isArray(d?.daily?.time)) throw new Error("Hava durumu alınamadı.");
  const clock = (v: unknown) => String(v ?? "").slice(11, 16);
  return {
    now: {
      temp: Math.round(d.current.temperature_2m),
      feels: Math.round(d.current.apparent_temperature),
      code: d.current.weather_code,
      wind: Math.round(d.current.wind_speed_10m),
    },
    days: d.daily.time.map((_: unknown, i: number) => ({
      code: d.daily.weather_code[i],
      max: Math.round(d.daily.temperature_2m_max[i]),
      min: Math.round(d.daily.temperature_2m_min[i]),
      rain: Math.round(d.daily.precipitation_probability_max[i] ?? 0),
      sunrise: clock(d.daily.sunrise[i]),
      sunset: clock(d.daily.sunset[i]),
    })),
  };
}

/** WMO hava kodları */
const SKY: [number[], Record<Lang, string>][] = [
  [[0], { tr: "açık", de: "klar", en: "clear" }],
  [[1, 2], { tr: "parçalı bulutlu", de: "teils bewölkt", en: "partly cloudy" }],
  [[3], { tr: "bulutlu", de: "bewölkt", en: "overcast" }],
  [[45, 48], { tr: "sisli", de: "neblig", en: "foggy" }],
  [[51, 53, 55, 56, 57], { tr: "çisentili", de: "Nieselregen", en: "drizzle" }],
  [[61, 63, 65, 66, 67], { tr: "yağmurlu", de: "Regen", en: "rain" }],
  [[71, 73, 75, 77], { tr: "karlı", de: "Schnee", en: "snow" }],
  [[80, 81, 82], { tr: "sağanak yağışlı", de: "Regenschauer", en: "rain showers" }],
  [[85, 86], { tr: "kar sağanaklı", de: "Schneeschauer", en: "snow showers" }],
  [[95, 96, 99], { tr: "gök gürültülü fırtınalı", de: "Gewitter", en: "thunderstorms" }],
];
const sky = (code: number, lang: Lang) => SKY.find(([codes]) => codes.includes(code))?.[1][lang] ?? { tr: "değişken", de: "wechselhaft", en: "changeable" }[lang];

const DAY = {
  tr: ["Bugün", "Yarın", "Öbür gün"],
  de: ["Heute", "Morgen", "Übermorgen"],
  en: ["Today", "Tomorrow", "The day after tomorrow"],
} satisfies Record<Lang, string[]>;

export function weatherText(place: Place, f: Forecast, day: number, lang: Lang): string {
  // "-3" yüksek sesle "tire üç" diye okunmasın.
  const deg = (n: number) => (n < 0 ? `${{ tr: "eksi", de: "minus", en: "minus" }[lang]} ${-n}` : String(n));
  const d = f.days[day] ?? f.days[0]!;
  const now = {
    tr: `şu an ${deg(f.now.temp)} derece ve ${sky(f.now.code, lang)}, hissedilen ${deg(f.now.feels)}. `,
    de: `gerade ${deg(f.now.temp)} Grad, ${sky(f.now.code, lang)}, gefühlt ${deg(f.now.feels)}. `,
    en: `currently ${deg(f.now.temp)} degrees, ${sky(f.now.code, lang)}, feels like ${deg(f.now.feels)}. `,
  }[lang];
  const later = {
    tr: `${DAY.tr[day]} hava ${sky(d.code, lang)}, en yüksek ${deg(d.max)}, en düşük ${deg(d.min)} derece, yağış olasılığı yüzde ${d.rain}.`,
    de: `${DAY.de[day]}: ${sky(d.code, lang)}, höchstens ${deg(d.max)}, mindestens ${deg(d.min)} Grad, Regenwahrscheinlichkeit ${d.rain} Prozent.`,
    en: `${DAY.en[day]}: ${sky(d.code, lang)}, high of ${deg(d.max)}, low of ${deg(d.min)} degrees, ${d.rain} percent chance of rain.`,
  }[lang];
  return `${place.name}: ${day === 0 ? now : ""}${later}`;
}

export function sunText(place: Place, f: Forecast, day: number, which: "rise" | "set" | "both", lang: Lang): string {
  const d = f.days[day] ?? f.days[0]!;
  const rise = { tr: `gün doğumu ${d.sunrise}`, de: `Sonnenaufgang um ${d.sunrise}`, en: `sunrise at ${d.sunrise}` }[lang];
  const set = { tr: `gün batımı ${d.sunset}`, de: `Sonnenuntergang um ${d.sunset}`, en: `sunset at ${d.sunset}` }[lang];
  return `${place.name}: ${DAY[lang][day]!.toLocaleLowerCase(lang)} ${which === "rise" ? rise : which === "set" ? set : `${rise}, ${set}`}.`;
}

export interface Headline {
  title: string;
  source: string;
  url: string;
}

const EDITION = { tr: "hl=tr&gl=TR&ceid=TR:tr", de: "hl=de&gl=DE&ceid=DE:de", en: "hl=en-GB&gl=GB&ceid=GB:en" } satisfies Record<Lang, string>;

/** Haberlerin web sayfası; telefonda akış okunamadığı için doğrudan bu açılır. */
export const newsPage = (topic: string, lang: Lang): string =>
  topic ? `https://news.google.com/search?q=${encodeURIComponent(topic)}&${EDITION[lang]}` : `https://news.google.com/?${EDITION[lang]}`;

const decode = (s: string): string =>
  s
    .replace(/^<!\[CDATA\[|\]\]>$/g, "")
    .replace(/&#(x?)([0-9a-f]+);/gi, (_, hex, n) => String.fromCodePoint(parseInt(n, hex ? 16 : 10) || 32))
    .replace(/&(lt|gt|quot|apos|nbsp);/g, (_, e: string) => ({ lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " })[e]!)
    .replace(/&amp;/g, "&")
    .trim();

/** Genel gündem birden çok kuruluştan karışık verilir; tek kaynağın bakışı ya da kesintisi belirleyici olmasın. */
const FEEDS: Record<Lang, [string, string][]> = {
  tr: [
    ["BBC Türkçe", "https://feeds.bbci.co.uk/turkce/rss.xml"],
    ["TRT Haber", "https://www.trthaber.com/manset_articles.rss"],
    ["DW Türkçe", "https://rss.dw.com/rdf/rss-tur-all"],
  ],
  de: [
    ["tagesschau", "https://www.tagesschau.de/index~rss2.xml"],
    ["DW", "https://rss.dw.com/rdf/rss-de-all"],
  ],
  en: [
    ["BBC News", "https://feeds.bbci.co.uk/news/rss.xml"],
    ["DW", "https://rss.dw.com/rdf/rss-en-all"],
  ],
};

function readFeed(xml: string, name = ""): Headline[] {
  const list: Headline[] = [];
  for (const [, item] of xml.matchAll(/<item[\s>]([\s\S]*?)<\/item>/g)) {
    const tag = (t: string) => decode(new RegExp(`<${t}(?:\\s[^>]*)?>\\s*([\\s\\S]*?)\\s*</${t}>`).exec(item!)?.[1] ?? "");
    const source = tag("source") || tag("News:Source") || name;
    let title = tag("title");
    if (source && title.endsWith(` - ${source}`)) title = title.slice(0, -source.length - 3);
    // Bing bağlantıyı sarar; asıl adres `url` parametresindedir.
    const wrapped = /^https?:\/\/www\.bing\.com\/.*[?&]url=([^&]+)/.exec(tag("link"));
    const url = wrapped ? decodeURIComponent(wrapped[1]!) : tag("link");
    if (title && /^https?:\/\//.test(url)) list.push({ title, source, url });
  }
  return list;
}

export async function headlines(topic: string, lang: Lang, get: Fetcher, limit = 5): Promise<Headline[]> {
  const read = (url: string, name?: string) => get(url).then((xml) => readFeed(xml, name));
  let lists: Headline[][];
  if (topic) {
    // "when:7d": aramada yıllar öncesinin haberi en üste çıkabiliyor.
    const google = `https://news.google.com/rss/search?q=${encodeURIComponent(`${topic} when:7d`)}&${EDITION[lang]}`;
    const bing = `https://www.bing.com/news/search?q=${encodeURIComponent(topic)}&format=rss&setlang=${lang}`;
    const first = await read(google).catch(() => []);
    lists = [first.length ? first : await read(bing)];
  } else {
    lists = await Promise.all(FEEDS[lang].map(([name, url]) => read(url, name).catch(() => [])));
    if (lists.every((l) => !l.length)) throw new Error("Haber kaynaklarına ulaşılamadı.");
  }
  const mixed: Headline[] = [];
  for (let i = 0; mixed.length < limit && lists.some((l) => i < l.length); i++) {
    for (const l of lists) {
      const x = l[i];
      if (x && mixed.length < limit && !mixed.some((m) => fold(m.title) === fold(x.title))) mixed.push(x);
    }
  }
  return mixed;
}

// ---- Sorudan ne istendiğini çıkarma ----

const FILL = {
  weather:
    /^(hava|havalar|nasil|durumu|durum|ne|bugun|bugunku|yarin|yarinki|obur|gun|kac|derece|olacak|olur|oluyor|mi|mu|yagmur|yagmurlu|kar|karli|yagacak|yagiyor|yagar|disarida|disarda|disari|su|an|simdi|var|soyle|soguk|sicak|semsiye|almali|miyim|lazim|gerekir|gerek|icin|wie|ist|wird|das|wetter|es|heute|morgen|ubermorgen|in|regnet|regnen|schneit|der|die|regen|grad|viel|viele|sind|what's|what|is|the|weather|like|today|tomorrow|will|it|rain|raining|how|for|be|temperature|day|after)$/,
  sun: /^(gunes|gunesin|gun|dogumu|dogusu|batimi|batisi|dogumunu|batimini|ne|zaman|saat|kacta|kac|dogar|doguyor|dogacak|batar|batiyor|batacak|bugun|yarin|obur|ve|mi|soyle|wann|geht|die|sonne|auf|unter|ist|sonnenaufgang|sonnenuntergang|heute|morgen|in|when|is|the|sunrise|sunset|does|sun|rise|set|what|time|today|tomorrow)$/,
  news: /^(haber|haberi|haberler|haberleri|haberlerini|haberlerde|son|dakika|gunun|bugunun|bugun|bugunku|oku|soyle|ver|goster|ac|ne|neler|var|oldu|oluyor|hakkinda|hakkindaki|ile|ilgili|uzerine|dair|anlat|getir|bana|guncel|genel|onemli|ara|mansetler|mansetleri|dunyada|nachrichten|die|der|aktuelle|aktuellen|neuesten|uber|zu|schlagzeilen|von|heute|gibt|es|was|news|the|about|on|latest|today's|headlines|what's|any|read|me|tell|show)$/,
};

/** Dolgu kelimeleri atınca kalan özgün metin: "Yarın İstanbul'da hava nasıl?" → "İstanbul'da". */
function leftover(text: string, fill: RegExp): string[] {
  return text.trim().replace(/[.!?]+$/, "").split(/\s+/).filter((x) => fold(x) && !fill.test(fold(x)));
}

export type Question =
  | { kind: "weather"; day: number; place: string }
  | { kind: "sun"; day: number; place: string; which: "rise" | "set" | "both" }
  | { kind: "news"; topic: string; local: boolean };

const WEATHER =
  /\bhava(lar)?( \S+){0,3} (nasil|durumu|kac derece|olacak)\b|\bhava durumu$|\bkac derece\b|\byagmur\w* (yagacak|yagiyor|yagar|var)\b|\bkar (yagacak|yagiyor)\b|\bsemsiye\b|\bwetter\b|\bregnet\b|\bregnen\b|\bschneit\b|\bweather\b|\bwill it rain\b|\bis it raining\b/;
const SUN = /\bgunes\w* .*(dog|bat)\w*|\bgun (dogumu|batimi|batisi|dogusu)\w*|\bsonnen(auf|unter)gang\b|\bsonne (auf|unter)\b|\bsunrise\b|\bsunset\b|\bsun (rise|set)\b/;
const NEWS = /\bhaber(i|ler\w*)?$|\bhaber(i|ler\w*)? (oku|soyle|ver|goster|ac|neler|var|anlat|getir|ara|ne)( mi)?$|\bneler oldu$|^(die |aktuelle )?nachrichten\b|\bnachrichten$|^(the |latest |today's |any )*news\b|\bnews$|\bschlagzeilen$|\bheadlines$/;

export function askedAbout(text: string): Question | null {
  const t = fold(text);
  const count = t.split(" ").length;
  // "Ne haber?" haberleri değil, hâl hatır sorar.
  if (count > 10 || /\bhaber ver$|^(selam |merhaba |hey )?ne haber( ya| kanka| dostum)?$/.test(t)) return null;
  const day = /\bobur gun\b|\bubermorgen\b|\bday after tomorrow\b/.test(t) ? 2 : /\byarin\w*\b|\bmorgen\b|\btomorrow\b/.test(t) ? 1 : 0;
  if (SUN.test(t)) {
    const rise = /dogum|dogus|dogar|doguyor|dogacak|aufgang|\bauf\b|rise/.test(t);
    const set = /bati|batar|batacak|untergang|\bunter\b|\bset\b|sunset/.test(t);
    const place = leftover(mend(text), FILL.sun);
    return place.length > 3 ? null : { kind: "sun", day, place: place.join(" "), which: rise === set ? "both" : rise ? "rise" : "set" };
  }
  if (WEATHER.test(t)) {
    const place = leftover(mend(text), FILL.weather);
    return place.length > 3 ? null : { kind: "weather", day, place: place.join(" ") };
  }
  if (NEWS.test(t)) {
    // "uzayla ilgili" → uzay, "yapay zekayla ilgili" → yapay zeka
    const bare = (x: string) => {
      const plain = x.replace(/['’]\p{L}+$/u, "");
      if (plain !== x || !/\S+l[ae] ilgili\b/.test(t) || /\bile ilgili\b/.test(t)) return plain;
      return /(uzay|saray|olay|köy|çay)l[ae]$/i.test(x) ? x.slice(0, -2) : x.replace(/(?<=\p{L}{3})y?l[ae]$/u, "");
    };
    const topic = leftover(text, FILL.news).map((x, n, all) => (n === all.length - 1 ? bare(x) : x));
    const local = topic.length === 1 && /^(yerel|lokale?|local)$/.test(fold(topic[0]!));
    return { kind: "news", topic: local ? "" : topic.join(" "), local };
  }
  return null;
}

/** "İstanbul'da" → ["İstanbul"], "berlinde" → ["berlinde", "berlin"] */
export function placeNames(spoken: string): string[] {
  const base = spoken.replace(/['’]\p{L}+$/u, "").trim();
  return base === spoken.trim() ? [...new Set([base, base.replace(/[dt][ae]$/i, "")])] : [base];
}
