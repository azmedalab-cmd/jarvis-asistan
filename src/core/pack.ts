import { genitive } from "./about";
import { inPlace, isIt } from "./ask";
import { byCode, continentOf, countries, countryBy, countryName, elementAt, elementBy, elementOf, languageNames, moneyName, type Country } from "./pack-world";
import { INVENTIONS, MEASURES, PEOPLE, SHORT, WORKS } from "./pack-facts";
import { MORE } from "./pack-more";
import { IDIOMS, WHY } from "./pack-why";
import { tokensOf, wantedOf, type Relation, type Wanted } from "./relations";
import { fold } from "./text";
import type { Lang } from "./types";

/**
 * İnternetsiz cevap. Soru paketteki bir bilgiyi bütünüyle karşılamıyorsa `null` döner: soruda paketin tanımadığı
 * bir söz varsa ("Mars'ta gökyüzü neden mavi") yakın bir cevap verilmez, sıradaki kaynağa bakılır.
 */

const LANGS: Lang[] = ["tr", "de", "en"];
const LOCALE = { tr: "tr-TR", de: "de-DE", en: "en-GB" } as const;
const by = <T>(lang: Lang, tr: T, de: T, en: T): T => ({ tr, de, en })[lang];
const three = (x: string): Record<Lang, string> => {
  const [tr, de = tr!, en = de] = x.split("/");
  return { tr: tr!, de, en };
};
const lines = (x: string) => x.trim().split("\n");
const num = (x: number, lang: Lang) => x.toLocaleString(LOCALE[lang], { maximumFractionDigits: 2 });
const cap = (s: string, lang: Lang) => s.charAt(0).toLocaleUpperCase(LOCALE[lang]) + s.slice(1);

// ---- Anahtar kelimeyle bulunan bilgiler ----

/** Anlamı değiştirmeyen sözler */
export const STOP: Record<Lang, RegExp> = {
  tr: /^(?:acaba|peki|ya|bana|bize|misin|musun|musunuz|lutfen|biliyor|genelde|genellikle|aslinda|tam|olarak|yani|sey|ne|nedir|hangi\w*|neresi|neresidir|kim|kimdir|nerede|ve|ile|m[iu]|m[iu]d[iu]r|var|vardir|bir|bu|den[iu]yor|denir|diye|denen|denilen|denilir|tane|adet|toplam|dahil|haric|yaklasik|ortalama|olur|olmali|bulunur|gorunur|deyim\w*|atasozu\w*|sozu|kisaca|kisa|anlat\w*|acikla\w*|soyle\w*|olan|icin|de|da|bizim|kelimesi\w*|terimi\w*|kavrami\w*|edil(?:di|ir|mis\w*)|et(?:ti|mis)|meydana|gel(?:ir|di)|say[iu]l[iu]r|gecen|evde|kolayca)$/,
  de: /^(?:ich|der|die|das|den|dem|des|ein|eine|einen|einem|einer|eines|ist|sind|war|waren|wird|werden|wurde|wurden|hat|haben|hatte|es|gibt|man|wir|unser\w*|sich|in|im|am|an|auf|von|vom|zu|zum|zur|bei|beim|mit|fur|aus|um|und|oder|denn|eigentlich|genau|so|nennt|heisst|heissen|bedeutet|misst|gemessen|was|wer|wie|wo|wann|welche[rsnm]?|also|mal|bitte|mir|sag|erklar\w*|kurz|einfach|dann|ja|gleich|begriff|wort|sprichwort|redewendung|passiert|macht|tut|ungefahr|etwa|circa|rund|durchschnittlich|eigentlich|normalerweise|aussehen|sieht|kommt|kommen|sagt|uber|eine|kann|konnen|jemand\w*|sein\w*|als|wenn|gilt|entsteht|entstehen|versteht|unter|eure|ihr|ins|tut)$/,
  en: /^(?:the|a|an|how|look|looks|appear|about|roughly|approximately|average|usually|get|gets|is|are|was|were|do|does|did|of|in|on|at|to|for|from|by|it|its|there|be|been|being|has|have|had|can|could|would|you|your|we|our|i|me|please|tell|explain|briefly|exactly|actually|really|called|name|measured|what|which|who|whom|whose|when|where|that|with|and|or|s|between|so|just|about|word|phrase|idiom|saying|term|mean|means|meaning|happens|up|as|one|someone|us)$/,
};
const KIND: Record<Lang, [kind: string, re: RegExp][]> = {
  tr: [
    ["x", /\b(?:arasinda(?:ki)?|arasi)\b.*\bfark\w*(?: \w+)?|\bfark(?:i|lari)?(?: ne(?:dir|ler|lerdir)?)?$|\bfark var\b/g],
    ["w", /\b(?:neden|niye|nicin|ne sebeple|hangi nedenle|nedeni|sebebi)\b/g],
    ["h", /\bnasil(?:dir)?\b/g],
    ["d", /\b(?:ne demek(?:tir|ti)?|ne anlama gel\w*|anlami(?: ne\w*)?|ne ise yarar|ne yapar|nedir|neydi|ne|kimdir|kim|hakkinda bilgi ver\w*)$|\b(?:acikla|anlat|tanimla|ozetle)\w*(?: misin)?$/g],
  ],
  de: [
    ["x", /\b(?:unterschied\w*|unterscheide\w*)\b(?: zwischen)?/g],
    ["w", /\b(?:warum|wieso|weshalb|wofur|wodurch|wovon|woran liegt es|aus welchem grund|weswegen)\b(?: dass)?/g],
    ["h", /\bwie\b(?! (?:viel\w*|lange?|alt|schnell|weit|gross|hoch|tief|schwer|heiss\w*|nennt|oft|kalt|warm)\b)/g],
    ["d", /\b(?:was (?:ist|sind|bedeutet|heisst|macht|tut|meint man mit)|bedeutung|erklar\w*|was)\b/g],
  ],
  en: [
    ["x", /\bdifferences?\b(?: between)?|\bdiffer(?: from)?\b|\bvs\b|\bversus\b/g],
    ["w", /\b(?:why|how come|what causes|what makes|what is the reason(?: for)?|cause of|reason for)\b/g],
    ["h", /\bhow\b(?! (?:many|much|long|old|fast|far|big|large|deep|high|tall|heavy|hot|cold|often)\b)/g],
    ["d", /\b(?:what (?:is|are|does|do)|define|definition of|explain|meaning of|tell me about|what)\b/g],
  ],
};
/** Hangi yıl, hangi tarihte: cevapta yıl aranır. */
const WHEN: Record<Lang, RegExp> = {
  tr: /\b(?:ne zaman|hangi (?:yil|sene|tarih|ay)\w*|kac yilinda|kac senesinde|kacta|hangi gun|tarihi|zaman)\b/g,
  de: /\b(?:wann|(?:in )?welche[mnsr]? (?:jahr|datum|monat|tag))\b/g,
  en: /\b(?:when|(?:in )?(?:what|which) (?:year|date|month|day)|what time)\b/g,
};
const WHERE: Record<Lang, RegExp> = { tr: /\b(?:nerede|neresinde|hangi ulkede|hangi sehirde)\b/, de: /\b(?:wo|in welche[mr] (?:land|stadt))\b/, en: /\b(?:where|(?:which|what) (?:country|city))\b/ };
const WHO: Record<Lang, RegExp> = { tr: /\bkim(?:dir|di|ler)?\b/, de: /\b(?:wer|wem|wen)\b/, en: /\bwho\b/ };

interface Slot {
  any: string[];
  must: boolean;
}
interface Entry {
  kinds: string;
  /** Türkçe anahtarın tamamı: "nerede", "kim" sorularına uyup uymadığı buradan bilinir. */
  about: string;
  keys: Record<Lang, Slot[][]>;
  say: Record<Lang, string>;
}

const slots = (key: string, lang: Lang): Slot[] =>
  key.trim().split(/\s+/).filter(Boolean).map((x) => ({ any: x.replace(/[()]/g, "").split("/"), must: !x.startsWith("(") })).filter((x) => !x.any.every((y) => STOP[lang].test(y)));
const keysOf = (keys: string[]) => Object.fromEntries(LANGS.map((lang, i) => [lang, (keys[i] ?? "").split(";").map((k) => slots(k, lang)).filter((k) => k.some((x) => x.must))])) as Entry["keys"];

let entries: Entry[] | undefined;
function all(): Entry[] {
  if (entries) return entries;
  entries = [];
  const why = lines(WHY);
  for (let i = 0; i + 3 < why.length; i += 4) {
    const [kinds, ...keys] = why[i]!.split("|") as [string, ...string[]];
    entries.push({ kinds, about: keys[0]!, keys: keysOf(keys), say: { tr: why[i + 1]!, de: why[i + 2]!, en: why[i + 3]! } });
  }
  const short = [...lines(SHORT), ...lines(MORE)];
  for (let i = 0; i + 3 < short.length; i += 4) {
    const keys = short[i]!.split("|");
    entries.push({ kinds: "", about: keys[0]!, keys: keysOf(keys), say: { tr: short[i + 1]!, de: short[i + 2]!, en: short[i + 3]! } });
  }
  for (const lang of LANGS) {
    for (const line of lines(IDIOMS[lang])) {
      const [key, say] = line.split("|") as [string, string];
      const none = { tr: [], de: [], en: [] };
      entries.push({ kinds: "i", about: key, keys: { ...none, [lang]: key.split(";").map((k) => slots(k, lang)) }, say: { tr: say, de: say, en: say } });
    }
  }
  return entries;
}

const TAIL: Record<Lang, RegExp> = {
  tr: /^(?:(?:l[ae]r)?(?:[yns]?[iu]n?|[iu]m[iu]z)?(?:[ny]?[iu]n|[ny]?[iuae]|n?[dt][ae]n?(?:ki)?|y?l[ae])?|l[iu]k\w{0,5}|[aeiu]r(?:k[ae]n|l[ae]r)?|[iu]yor|[dt][iu]|m[iu]s|y?[ae]n|[iu]l\w{1,5}|m[ae](?:[kz]|y[ae]|kt\w*|s[iu]\w{0,4}|d[iu]\w{0,3})?|[iu]nc[ae]|[ae]bil[iu]r)$/,
  de: /^(?:e|en|n|s|es|er|em|t|te|ten)$/,
  en: /^(?:s|es|ed|d|ing|ly)$/,
};
/** Türkçe kök uzunsa ek serbesttir; kısa kökte ve öbür dillerde yalnızca bilinen ekler gelebilir. */
export const fits = (token: string, key: string, lang: Lang): boolean =>
  token === key || (lang === "tr" && /[kpt]$/.test(key) && key.length > 3 && token.length > key.length && fits(token, key.slice(0, -1) + { k: "g", p: "b", t: "d" }[key.at(-1)!], lang)) || (token.startsWith(key) && (lang === "tr" && key.length >= 4 ? token.length - key.length <= 9 : TAIL[lang].test(token.slice(key.length))));

/** Bütün zorunlu sözler geçmeli, soruda karşılıksız söz kalmamalı. */
function covers(key: Slot[], words: string[], lang: Lang): boolean {
  const left = [...key];
  for (const w of words) {
    const at = left.findIndex((x) => x.must && x.any.some((k) => fits(w, k, lang)));
    if (at >= 0) left.splice(at, 1);
    // İsteğe bağlı söz birden çok kez geçebilir: "deniz seviyesinde".
    else if (!left.some((x) => !x.must && x.any.some((k) => fits(w, k, lang)))) return false;
  }
  return !left.some((x) => x.must);
}

interface Said {
  kind: string;
  words: string[];
  when: boolean;
  where: boolean;
  who: boolean;
}
export function asked(text: string, lang: Lang): Said {
  let t = tokensOf(text, lang).w.join(" ");
  const when = new RegExp(WHEN[lang].source).test(t);
  const where = WHERE[lang].test(t);
  const who = WHO[lang].test(t);
  let kind = "";
  // "Blockchain nedir kısaca"
  if (lang === "tr") t = t.replace(/ (?:kisaca|acaba|ki|ya|peki|tam olarak|sence)$/, "");
  for (const [k, re] of KIND[lang]) {
    if (!new RegExp(re.source).test(t)) continue;
    kind ||= k;
    if (k !== "d") t = t.replace(re, " ");
  }
  if (when) t = t.replace(WHEN[lang], " ");
  if (kind === "d") t = t.replace(KIND[lang].find(([k]) => k === "d")![1], " ");
  return { kind, words: t.split(/\s+/).filter((x) => x && !STOP[lang].test(x)), when, where, who };
}

/** Zorunlu sözlerin ilk harfleriyle dizin: her soruda bütün paket taranmaz. */
const index: Partial<Record<Lang, Map<string, Set<Entry>>>> = {};
function near(words: string[], lang: Lang): Entry[] {
  const map = (index[lang] ??= (() => {
    const made = new Map<string, Set<Entry>>();
    for (const e of all()) for (const k of e.keys[lang]) for (const x of k.find((s) => s.must)!.any) {
      const p = x.slice(0, 3);
      if (!made.has(p)) made.set(p, new Set());
      made.get(p)!.add(e);
    }
    return made;
  })());
  const hit = new Set(words.flatMap((w) => [1, 2, 3].flatMap((n) => [...(map.get(w.slice(0, n)) ?? [])])));
  return hit.size ? all().filter((e) => hit.has(e)) : [];
}

function keyed(text: string, lang: Lang): string | null {
  const q = asked(text, lang);
  if (!q.words.length || q.words.length > 9) return null;
  const how = { tr: "nasil", de: "wie", en: "how" }[lang];
  for (const e of near([...q.words, how], lang)) {
    const short = e.kinds === "";
    if (short) {
      if (q.kind === "x" || q.kind === "w") continue;
      if (q.where && !/nerede/.test(e.about)) continue;
      if (q.who && !/\bkim/.test(e.about)) continue;
      if (q.when && !/\d{3,4}/.test(e.say[lang])) continue;
    } else if (e.kinds === "i") {
      if (q.kind !== "d") continue;
    } else if (!q.kind || !e.kinds.includes(q.kind) || q.when || q.where) continue;
    // Kısa bilgide "nasıl" ancak anahtarda geçiyorsa sorunun parçasıdır.
    const words = short && q.kind === "h" ? [...q.words, how] : q.words;
    // "Tac Mahal nedir" yerini sormaz.
    if (short && q.kind === "d" && !q.where && /nerede/.test(e.about) && e.keys[lang].some((k) => k.filter((x) => x.must).length >= words.length)) continue;
    if (!e.keys[lang].some((k) => covers(k, words, lang) || (short && q.kind === "h" && /nefes/.test(e.about) && covers(k, q.words, lang)))) continue;
    if (e.kinds !== "i") return e.say[lang];
    const topic = tokensOf(text, lang).raw.join(" ").replace(/\s+(?:(?:deyimi|atasözü|sözü|kelimesi|terimi|kavramı)\S*\s+)?(?:ne demek\S*|ne anlama \S+|anlamı(?: ne\S*)?|nedir)$/iu, "").replace(/^(?:was (?:bedeutet|heißt|ist)|what (?:does|is)(?: it mean(?: to)?)?)\s+/iu, "").replace(/\s+mean$/iu, "");
    return `“${cap(topic.replace(/^['‘’]|['‘’]$/g, ""), lang)}”: ${e.say[lang].charAt(0).toLocaleLowerCase(LOCALE[lang])}${e.say[lang].slice(1)}.`;
  }
  return null;
}

// ---- Adlar ----

/** Başlık ve kişi adları karşılaştırılırken tanımlık, kesme işareti ve "filmi, şarkısı" gibi sözler sayılmaz. */
const plain = (s: string): string =>
  fold(s).replace(/['-]/g, "").replace(/^(?:(?:der|die|das|den|dem|des|the|a|an|ein|eine) )?(?:(?:film|movie|song|book|novel|painting|opera|play|lied|buch|roman|bild|gemalde|oper|stuck) )?(?:(?:der|die|das|den|the) )?(?=\S)/, "").replace(/ (?:filmi|dizisi|romani|kitabi|kitaplari|romanlari|serisi|filmleri|sarkisi|parcasi|tablosu|eseri|siiri|heykeli|operasi|adli eser)(?:ni|nin)?$/, "").trim();

interface Named {
  names: Set<string>;
  title: Record<Lang, string>;
}
/** "Albert Einstein+Einstein/…" → aranacak adlar ve ekrana yazılacak ad */
function named(x: string): Named {
  const t = three(x);
  return { names: new Set(LANGS.flatMap((l) => t[l].split("+")).map(plain)), title: Object.fromEntries(LANGS.map((l) => [l, t[l].split("+")[0]!])) as Record<Lang, string> };
}

interface Person extends Named {
  born: string;
  died: string;
  place: Record<Lang, string>;
  what: Record<Lang, string>;
}
let people: Person[] | undefined;
const allPeople = () =>
  (people ??= lines(PEOPLE).map((x) => {
    const [name, born, died, place, what] = x.split("|") as [string, string, string, string, string];
    return { ...named(name), born, died, place: three(place), what: three(what) };
  }));
export const personBy = (name: string): Person | undefined => allPeople().find((p) => p.names.has(plain(name)));

interface Work extends Named {
  kind: string;
  maker: Record<Lang, string>;
}
let works: Work[] | undefined;
const allWorks = () => (works ??= lines(WORKS).map((x) => { const [kind, title, maker] = x.split("|") as [string, string, string]; return { kind, ...named(title), maker: three(maker) }; }));
let inventions: (Named & { who: Record<Lang, string>; year: string })[] | undefined;
const allInventions = () => (inventions ??= lines(INVENTIONS).map((x) => {
  const [thing, who, year] = x.split("|") as [string, string, string];
  const note = /^(.*)\((.+\/.+\/.+)\)$/.exec(who);
  return { ...named(thing), who: note ? (Object.fromEntries(LANGS.map((l) => [l, `${note[1]}(${three(note[2]!)[l]})`])) as Record<Lang, string>) : three(who), year };
}));
interface Measure extends Named {
  kind: string;
  value: number;
}
let measures: Measure[] | undefined;
/** Söylenen ada uyan ölçüler */
let byName: Map<string, ReturnType<typeof allMeasures>> | undefined;
function measuresOf(name: string): ReturnType<typeof allMeasures> {
  if (!byName) {
    byName = new Map();
    for (const m of allMeasures()) for (const n of m.names) byName.set(n, [...(byName.get(n) ?? []), m]);
  }
  return byName.get(plain(name)) ?? [];
}
const allMeasures = () => (measures ??= lines(MEASURES).map((x) => { const [kind, name, value] = x.split("|") as [string, string, string]; return { kind, ...named(name), value: Number(value) }; }));

/** "14.3.1879" → "14 Mart 1879"; "1162" ve "MÖ 69/69 v. Chr./69 BC" olduğu gibi */
function dateText(x: string, lang: Lang): string {
  const m = /^(\d+)\.(\d+)\.(\d{4})$/.exec(x);
  return m ? new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])).toLocaleDateString(LOCALE[lang], { day: "numeric", month: "long", year: "numeric" }) : three(x)[lang];
}
export const onDate = (x: string, lang: Lang): string => {
  const d = dateText(x, lang);
  const full = /^\d+\.\d+\./.test(x);
  return by(lang, `${d} ${full ? "tarihinde" : "yılında"}`, full ? `am ${d}` : `${/^\d+$/.test(x) ? "im Jahr " : ""}${d}`, full ? `on ${d}` : `in ${d}`);
};

export function aboutPerson(name: string, lang: Lang): string | null {
  const p = personBy(name);
  if (!p) return null;
  const life = [`${dateText(p.born, lang)}, ${p.place[lang]}`, p.died && dateText(p.died, lang)].filter(Boolean).join(" – ");
  return `${p.title[lang]} (${p.died ? "" : by(lang, "doğumu ", "geboren ", "born ")}${life}): ${p.what[lang]}.`;
}

/** Kişinin doğumu, ölümü, yaşı */
function lifeAnswer(rel: Relation, names: string[], lang: Lang, now: Date): string | null {
  const p = names.map(personBy).find(Boolean);
  if (!p) return null;
  const n = p.title[lang];
  const year = (x: string) => Number(/(\d{4})$/.exec(x)?.[1] ?? NaN);
  switch (rel) {
    case "born": return by(lang, `${n}, ${onDate(p.born, lang)} ${inPlaces(p.place.tr)} doğdu.`, `${n} wurde ${onDate(p.born, lang)} in ${p.place.de} geboren.`, `${n} was born ${onDate(p.born, lang)} in ${p.place.en}.`);
    case "bornIn": return by(lang, `${n} ${inPlaces(p.place.tr)} doğdu (${dateText(p.born, lang)}).`, `${n} wurde in ${p.place.de} geboren, ${onDate(p.born, lang)}.`, `${n} was born in ${p.place.en}, ${onDate(p.born, lang)}.`);
    case "died": return p.died ? by(lang, `${n}, ${onDate(p.died, lang)} öldü.`, `${n} starb ${onDate(p.died, lang)}.`, `${n} died ${onDate(p.died, lang)}.`) : null;
    case "age": {
      if (Number.isNaN(year(p.born))) return null;
      const born = /^(\d+)\.(\d+)\.(\d+)$/.exec(p.born);
      const end = p.died ? /^(\d+)\.(\d+)\.(\d+)$/.exec(p.died) : ["", String(now.getDate()), String(now.getMonth() + 1), String(now.getFullYear())];
      if (!born || !end) return null;
      const age = Number(end[3]) - Number(born[3]) - (Number(end[2]) * 31 + Number(end[1]) < Number(born[2]) * 31 + Number(born[1]) ? 1 : 0);
      return p.died ? by(lang, `${n} ${age} yaşında öldü (${dateText(p.born, lang)} – ${dateText(p.died, lang)}).`, `${n} wurde ${age} Jahre alt (${dateText(p.born, lang)} – ${dateText(p.died, lang)}).`, `${n} lived to be ${age} (${dateText(p.born, lang)} – ${dateText(p.died, lang)}).`) : by(lang, `${n} ${age} yaşında; ${dateText(p.born, lang)} doğumlu.`, `${n} ist ${age} Jahre alt, geboren ${onDate(p.born, lang)}.`, `${n} is ${age} years old, born ${onDate(p.born, lang)}.`);
    }
    default: return null;
  }
}
/** "Ulm" → "Ulm'da"; "Zundert, Hollanda" → "Hollanda'nın Zundert kentinde" */
function inPlaces(place: string): string {
  const [town, land] = place.split(", ") as [string, string?];
  return land && !/^bugünkü/.test(land) ? `${genitive(land)} ${town} kentinde` : `${inPlace(town)}${land ? ` (${land})` : ""}`;
}

// ---- Kim yaptı? ----

const MAKES: Partial<Record<Relation, string>> = { author: "acs", painter: "pd", director: "d", performer: "sa", composer: "cs", inventor: "p" };
const ROLE: Record<string, Record<Lang, string>> = {
  a: { tr: "yazarı", de: "Autor", en: "author" }, p: { tr: "yapanı", de: "Schöpfer", en: "creator" }, d: { tr: "yönetmeni", de: "Regisseur", en: "director" }, s: { tr: "seslendireni", de: "Interpret", en: "performer" }, c: { tr: "bestecisi", de: "Komponist", en: "composer" },
};

/** Soru kelimesinin yerine cevabı koyar: "Faust'u kim yazdı" → "Faust'u Goethe yazdı." */
export function filled(text: string, who: string, lang: Lang): string | null {
  const said = tokensOf(text, lang).raw.join(" ");
  const re = { tr: /(?<![\p{L}\p{N}])(?:kimdir|kimler|kimdi|kim|hangi grup|hangi şarkıcı)(?![\p{L}\p{N}])/iu, de: /^(?:wer|welche band|welcher sänger)(?= )/iu, en: /^(?:who|which band|what band|which singer|which artist)(?= )/iu }[lang];
  if (!re.test(said) || (lang === "de" && / und |, /.test(who)) || (lang !== "tr" && /^\S+ (?:is|was|ist|war) /i.test(said))) return null;
  return `${cap(said.replace(re, () => who), lang)}.`;
}

function maker(w: Wanted, text: string, lang: Lang): string | null {
  const kinds = MAKES[w.rel];
  // "Matbaayı Avrupa'da kim geliştirdi", "the steam engine that powered …"
  const keys = w.names.map((x) => plain(x).replace(/ (?:in )?(?:avrupada|avrupa|europa|europe|ilk|dunyada)$/, "").replace(/ (?:that|which) .+$/, "")).flatMap((x) => [x, x.replace(/(?<=[aeiou])y[iu]$|(?<=[^aeiou])[iu]$/, "")]);
  const work = kinds && allWorks().find((x) => kinds.includes(x.kind) && keys.some((k) => x.names.has(k)));
  if (work) return filled(text, work.maker[lang], lang) ?? by(lang, `${genitive(work.title.tr)} ${ROLE[work.kind]!.tr} ${work.maker.tr}.`, `„${work.title.de}“, ${ROLE[work.kind]!.de}: ${work.maker.de}.`, `“${work.title.en}”, ${ROLE[work.kind]!.en}: ${work.maker.en}.`);
  if (!/^(?:inventor|invented|founder|painter|founded)$/.test(w.rel)) return null;
  const thing = allInventions().find((x) => keys.some((k) => x.names.has(k) || x.names.has(k.replace(/(?:ler|lar|s)$/, ""))));
  if (!thing) return null;
  const who = thing.who[lang];
  return w.rel === "invented" || w.rel === "founded"
    ? `${cap(thing.title[lang], lang)}: ${thing.year}, ${who}.`
    : `${filled(text, who, lang)?.replace(/\.$/, "") ?? `${cap(thing.title[lang], lang)}: ${who}`} (${thing.year}).`;
}

function worksBy(names: string[], lang: Lang): string | null {
  const keys = names.map(plain).filter((x) => x.length > 3);
  const list = allWorks().filter((x) => LANGS.some((l) => keys.some((k) => plain(x.maker[l]) === k || plain(x.maker[l]).endsWith(` ${k}`))));
  return list.length ? `${list[0]!.maker[lang]}: ${list.map((x) => x.title[lang]).join(", ")}.` : null;
}

// ---- Ölçüler ve karşılaştırma ----

const UNIT: Record<string, { rel?: Relation; unit: Record<Lang, string>; what: Record<Lang, string> }> = {
  cap: { unit: three("kilometre/Kilometer/kilometres"), what: three("çapı/Durchmesser/diameter") },
  gunes: { unit: three("milyon kilometre/Millionen Kilometer/million kilometres"), what: three("Güneş'e uzaklığı/Abstand zur Sonne/distance from the Sun") },
  nehir: { rel: "length", unit: three("kilometre/Kilometer/kilometres"), what: three("uzunluğu/Länge/length") },
  dag: { rel: "height", unit: three("metre/Meter/metres"), what: three("yüksekliği/Höhe/height") },
  yapi: { rel: "height", unit: three("metre/Meter/metres"), what: three("yüksekliği/Höhe/height") },
  hiz: { rel: "speed", unit: { tr: "kilometre", de: "km/h", en: "km/h" }, what: three("hızı saatte/Tempo/speed") },
  kilo: { rel: "weight", unit: three("kilo/Kilogramm/kilograms"), what: three("ağırlığı/Gewicht/weight") },
  yogun: { unit: { tr: "gram", de: "Gramm", en: "grams" }, what: three("santimetreküpü/ein Kubikzentimeter/one cubic centimetre") },
  okyanus: { rel: "area", unit: three("milyon kilometrekare/Millionen Quadratkilometer/million square kilometres"), what: three("yüzölçümü/Fläche/area") },
  kita: { rel: "area", unit: three("milyon kilometrekare/Millionen Quadratkilometer/million square kilometres"), what: three("yüzölçümü/Fläche/area") },
  sehir: { rel: "people", unit: three("milyon/Millionen/million"), what: three("nüfusu/Einwohner/population") },
  alan: { unit: three("bin kilometrekare/Tausend Quadratkilometer/thousand square kilometres"), what: three("yüzölçümü/Fläche/area") },
  nufus: { unit: three("milyon/Millionen/million"), what: three("nüfusu/Einwohner/population") },
};
const ADJ: [re: Record<Lang, RegExp>, kinds: string[], more: boolean, say: Record<Lang, string>][] = [
  [{ tr: /^kalabalik$/, de: /^(?:mehr|bevolkerungsreicher)$/, en: /^(?:populous|crowded|more)$/ }, ["nufus", "sehir"], true, three("daha kalabalık/hat mehr Einwohner/has more people")],
  [{ tr: /^buyuk$/, de: /^(?:grosser|gross|grossere|grossere[rs])$/, en: /^(?:bigger|larger|big|large|greater)$/ }, ["cap", "alan", "kita", "okyanus", "sehir", "kilo"], true, three("daha büyük/ist größer/is bigger")],
  [{ tr: /^kucuk$/, de: /^(?:kleiner|klein|kleinere)$/, en: /^(?:smaller|small)$/ }, ["cap", "alan", "kita", "okyanus", "sehir", "kilo"], false, three("daha küçük/ist kleiner/is smaller")],
  [{ tr: /^uzun$/, de: /^(?:langer|lang|langere)$/, en: /^(?:longer|long)$/ }, ["nehir"], true, three("daha uzun/ist länger/is longer")],
  [{ tr: /^kisa$/, de: /^(?:kurzer|kurz)$/, en: /^(?:shorter|short)$/ }, ["nehir", "yapi"], false, three("daha kısa/ist kürzer/is shorter")],
  [{ tr: /^(?:yuksek|uzun)$/, de: /^(?:hoher|hoch|hohere)$/, en: /^(?:higher|taller|high|tall)$/ }, ["dag", "yapi"], true, three("daha yüksek/ist höher/is higher")],
  [{ tr: /^(?:alcak|kisa)$/, de: /^(?:niedriger)$/, en: /^(?:lower)$/ }, ["dag", "yapi"], false, three("daha alçak/ist niedriger/is lower")],
  [{ tr: /^hizli$/, de: /^(?:schneller|schnell)$/, en: /^(?:faster|fast|quicker)$/ }, ["hiz"], true, three("daha hızlı/ist schneller/is faster")],
  [{ tr: /^yavas$/, de: /^(?:langsamer|langsam)$/, en: /^(?:slower|slow)$/ }, ["hiz"], false, three("daha yavaş/ist langsamer/is slower")],
  [{ tr: /^agir$/, de: /^(?:schwerer|schwer)$/, en: /^(?:heavier|heavy|denser)$/ }, ["kilo", "yogun"], true, three("daha ağır/ist schwerer/is heavier")],
  [{ tr: /^hafif$/, de: /^(?:leichter|leicht)$/, en: /^(?:lighter|light)$/ }, ["kilo", "yogun"], false, three("daha hafif/ist leichter/is lighter")],
  [{ tr: /^uzak$/, de: /^(?:weiter|entfernter)$/, en: /^(?:farther|further)$/ }, ["gunes"], true, three("daha uzak/ist weiter entfernt/is farther away")],
  [{ tr: /^yakin$/, de: /^(?:naher)$/, en: /^(?:closer|nearer)$/ }, ["gunes"], false, three("daha yakın/ist näher/is closer")],
];
const COMPARING: Record<Lang, RegExp> = {
  tr: /^(?:daha|hangisi|hangisidir|yoksa|gunese|dunyaya|yer|hayvan|gezegen|nehir|nehri|dagi|sehri|ulkesi|kosar|kosuyor|gider|mu?|mi)$/,
  de: /^(?:als|einwohner|menschen|leute|wohnen|leben|sonne|zur|lauft|liegt|lebt|vergleich\w*)$/,
  en: /^(?:than|people|live|population|sun|run|runs|planet|river|mountain|country|compare|compared)$/,
};

/** İki adı ölçüsüyle karşılaştırır: "Mars mı büyük Dünya mı", "Was ist länger, Rhein oder Elbe" */
function compared(text: string, lang: Lang): string | null {
  const { w } = tokensOf(text, lang);
  if (w.length < 4 || w.length > 14 || !w.some((x) => ADJ.some(([re]) => re[lang].test(x)))) return null;
  const rest: string[] = [];
  const found: { kind: string; title: string; value: number }[][] = [];
  for (let i = 0; i < w.length; ) {
    let hit: { size: number; list: { kind: string; title: string; value: number }[] } | undefined;
    for (let size = Math.min(4, w.length - i); size && !hit; size--) {
      const said = w.slice(i, i + size).join(" ");
      if (STOP[lang].test(said) || (lang === "en" && size === 1 && said === "light" && !/sound/.test(w.join(" ")))) continue;
      const forms = lang === "tr" ? [said, said.replace(/[dt][ae]n$/, ""), said.replace(/(?:y[ae]|[ae])$/, ""), said.replace(/n?[iu]n$/, "")] : [said];
      const list = forms.flatMap((f) => [
        ...measuresOf(f).map((x) => ({ kind: x.kind, title: x.title[lang], value: x.value })),
        ...[countryBy(f)].flatMap((c) => (c ? [{ kind: "alan", title: countryName(c, lang), value: c.area }, { kind: "nufus", title: countryName(c, lang), value: c.people }] : [])),
      ]);
      if (list.length) hit = { size, list };
    }
    // "güneşe yakın" sorusunda Güneş karşılaştırılan değildir.
    if (hit && !(lang === "tr" && /^gunese$/.test(w[i]!)) && !(lang !== "tr" && /^(?:sonne|sun)$/.test(w[i + hit.size - 1]!) && found.length !== 1 && !found.length)) {
      found.push(hit.list);
      i += hit.size;
    } else rest.push(w[i++]!);
  }
  const sides = found.length === 3 ? found.filter((x) => !x.some((y) => /^(?:Güneş|Sonne|Sun)$/.test(y.title))) : found;
  if (sides.length !== 2) return null;
  const left = rest.filter((x) => !STOP[lang].test(x) && !COMPARING[lang].test(x));
  if (left.length !== 1) return null;
  for (const [re, kinds, more, say] of ADJ) {
    if (!re[lang].test(left[0]!)) continue;
    for (const kind of kinds) {
      const a = sides[0]!.find((x) => x.kind === kind);
      const b = sides[1]!.find((x) => x.kind === kind);
      if (!a || !b || a.title === b.title) continue;
      const [first, second] = a.value > b.value === more ? [a, b] : [b, a];
      const { unit, what } = UNIT[kind]!;
      const size = (x: number) => (x >= 1e8 ? amount(x / 1e6, lang) : num(x, lang));
      const v = (x: number) => `${size(x)} ${unit[lang]}`;
      return by(lang, `${cap(first.title, lang)} ${say.tr}: ${what.tr} yaklaşık ${v(first.value)}, ${/^\p{Ll}/u.test(second.title) ? genitive(second.title).replace("'", "") : genitive(second.title)} ${size(second.value)}.`, `${cap(first.title, lang)} ${say.de}. ${what.de}: rund ${v(first.value)} gegenüber ${size(second.value)}.`, `${cap(first.title, lang)} ${say.en}: ${what.en} about ${v(first.value)}, against ${size(second.value)}.`);
    }
  }
  return null;
}

/** "Everest kaç metre", "how long is the Danube" */
function measured(w: Wanted, lang: Lang): string | null {
  const keys = w.names.map(plain);
  const m = allMeasures().find((x) => UNIT[x.kind]!.rel === w.rel && keys.some((k) => x.names.has(k)));
  if (!m) return null;
  const { unit, what } = UNIT[m.kind]!;
  const v = `${num(m.value, lang)} ${unit[lang]}`;
  const title = m.title[lang];
  return by(lang, `${genitive(cap(title, lang))} ${what.tr} yaklaşık ${v}.`, `${cap(title, lang)}: ${what.de} rund ${v}.`, `${cap(title, lang)}: ${what.en} about ${v}.`);
}

// ---- Ülkeler ve elementler ----

const PLURAL = new Set(["US", "NL", "PH", "AE", "MV"]);
const amount = (millions: number, lang: Lang) =>
  millions >= 1000
    ? `${num(Math.round(millions / 10) / 100, lang)} ${by(lang, "milyar", "Milliarden", "billion")}`
    : millions >= 1
      ? `${num(millions, lang)} ${by(lang, "milyon", "Millionen", "million")}`
      : num(Math.round(millions * 1e6), lang);
export const listed = (x: string[], lang: Lang) => (x.length < 2 ? x.join("") : `${x.slice(0, -1).join(", ")} ${by(lang, "ve", "und", "and")} ${x.at(-1)}`);
/** Almanca ülke adı listede tanımlıksız yazılır. */
const bare = (c: Country, lang: Lang) => countryName(c, lang).replace(/^(?:die|das|the) /, "");

function countryAnswer(c: Country, rel: Relation, lang: Lang): string | null {
  const n = countryName(c, lang);
  const N = cap(n, lang);
  const of = genitive(countryName(c, "tr"));
  switch (rel) {
    case "capital": return by(lang, `${of} başkenti ${isIt(c.capital.tr)}.`, `Die Hauptstadt ist ${c.capital.de}.`, `The capital of ${n} is ${c.capital.en}.`);
    case "people": return by(lang, `${of} nüfusu yaklaşık ${amount(c.people, lang)}.`, `${N} ${PLURAL.has(c.code) ? "haben" : "hat"} rund ${amount(c.people, lang)} Einwohner.`, `${N} has about ${amount(c.people, lang)} people.`);
    case "money": return by(lang, `${of} para birimi ${moneyName(c, lang)}.`, `Dort bezahlt man mit der Währung ${moneyName(c, lang)} (${c.money}).`, `The currency of ${n} is the ${moneyName(c, lang)} (${c.money}).`);
    case "speaks": return by(lang, `${inPlace(n)} konuşulan başlıca ${c.speaks.length > 1 ? "diller" : "dil"} ${listed(languageNames(c, lang), lang)}.`, `Dort spricht man vor allem ${listed(languageNames(c, lang), lang)}.`, `The main ${c.speaks.length > 1 ? "languages" : "language"} of ${n}: ${listed(languageNames(c, lang), lang)}.`);
    case "continent": case "country": return by(lang, `${n}, ${continentOf(c, lang)} ${c.continent.length > 1 ? "kıtalarında" : "kıtasında"}.`, `${N} ${PLURAL.has(c.code) ? "liegen" : "liegt"} in ${continentOf(c, lang)}.`, `${N} is in ${continentOf(c, lang)}.`);
    case "area": return by(lang, `${of} yüzölçümü yaklaşık ${num(c.area * 1000, lang)} kilometrekare.`, `${N} ${PLURAL.has(c.code) ? "sind" : "ist"} rund ${num(c.area * 1000, lang)} Quadratkilometer groß.`, `${N} covers about ${num(c.area * 1000, lang)} square kilometres.`);
    case "borders": {
      const next = c.borders.map((x) => byCode(x)).filter((x) => !!x).map((x) => bare(x, lang));
      if (!next.length) return by(lang, `${of} kara komşusu yok.`, `${N} ${PLURAL.has(c.code) ? "haben" : "hat"} keine Landgrenze.`, `${N} has no land borders.`);
      return by(lang, `${of} kara komşuları: ${listed(next, lang)}.`, `Nachbarländer: ${listed(next, lang)}.`, `${N} borders ${listed(next, lang)}.`);
    }
    default: return null;
  }
}

function related(w: Wanted, text: string, lang: Lang, now: Date): string | null {
  const country = w.names.map(countryBy).find(Boolean);
  const own = country && countryAnswer(country, w.rel === "height" && lang === "de" ? "area" : w.rel, lang);
  if (own) return own;
  if (w.rel === "capitalOf") {
    const keys = w.names.map(fold);
    const c = countries().find((x) => LANGS.some((l) => keys.includes(fold(x.capital[l]))));
    return c ? by(lang, `${c.capital.tr}, ${genitive(countryName(c, "tr"))} başkentidir.`, `${c.capital.de} ist die Hauptstadt von: ${bare(c, lang)}.`, `${c.capital.en} is the capital of ${countryName(c, lang)}.`) : null;
  }
  if (/^(?:symbol|atomic|symbolOf)$/.test(w.rel)) {
    const e = w.rel === "symbolOf" ? w.names.map((x) => elementOf(x.charAt(0).toUpperCase() + x.slice(1).toLowerCase())).find(Boolean) : w.names.map(elementBy).find(Boolean);
    if (!e) return null;
    const n = cap(e.name[lang], lang);
    return by(lang, `${n}: simgesi ${e.symbol}, atom numarası ${e.number}.`, `${n}: Zeichen ${e.symbol}, Ordnungszahl ${e.number}.`, `${n}: symbol ${e.symbol}, atomic number ${e.number}.`);
  }
  if (w.rel === "works") return worksBy(w.names, lang);
  return lifeAnswer(w.rel, w.names, lang, now) ?? measured(w, lang) ?? maker(w, text, lang);
}

/** Paketteki cevap; yoksa `null` */
const said = new Map<string, string | null>();
/** Aynı söz bir cevap aranırken defalarca sorulur; son cevaplar hatırlanır. */
export function fromPack(text: string, lang: Lang, now: Date): string | null {
  const key = `${lang} ${now.toDateString()} ${text}`;
  const kept = said.get(key);
  if (kept !== undefined) return kept;
  const reply = found(text, lang, now);
  if (said.size > 200) said.clear();
  said.set(key, reply);
  return reply;
}

function found(text: string, lang: Lang, now: Date): string | null {
  for (const w of wantedOf(text, lang)) {
    const reply = related(w, text, lang, now);
    if (reply) return reply;
  }
  return numbered(text, lang) ?? compared(text, lang) ?? keyed(text, lang);
}

/** "Atom numarası 26 olan element", "welches Element hat die Ordnungszahl 6" */
function numbered(text: string, lang: Lang): string | null {
  const t = asked(text, lang).words.join(" ");
  const m = by(lang, /^atom numara\w* (\d{1,3}) (?:olan )?element\w*$/, /^element\w* (?:hat )?ordnungszahl (\d{1,3})$/, /^element\w* (?:has |with )?atomic number (\d{1,3})$/).exec(t);
  const e = m && elementAt(Number(m[1]));
  return e ? by(lang, `Atom numarası ${e.number} olan element ${e.name.tr}, simgesi ${e.symbol}.`, `Das Element mit der Ordnungszahl ${e.number} ist ${e.name.de} (${e.symbol}).`, `The element with atomic number ${e.number} is ${e.name.en} (${e.symbol}).`) : null;
}
