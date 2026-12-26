import { brief, lookUp, pagesFor, pageUrl, sentencesOf, topicOf, wholeText, type Article } from "./knowledge";
import { asked, fits, STOP } from "./pack";
import { bareNames, tokensOf, wantedOf } from "./relations";
import { sum } from "./sums";
import type { Talk } from "./talk";
import { fold } from "./text";
import type { Lang } from "./types";
import type { Fetcher } from "./world";

/** Bilgi sorularının ortak işleri: kanıtlı cümle bulma, iki şeyi karşılaştırma, konuyu sürdürme, bulunamayanı söyleme. */

const by = <T>(lang: Lang, tr: T, de: T, en: T): T => ({ tr, de, en })[lang];

// ---- Kanıtlı cümle ----

const NOT_SO: Record<Lang, RegExp> = {
  tr: /\b(?:degil\w*|ikinci|ucuncu|biri\w*|sanil\w*|yanlis\w*)\b/,
  de: /\b(?:nicht|kein\w*|zweit\w*|dritt\w*|eine[rs]? der|falschlich\w*|angeblich\w*)\b/,
  en: /\b(?:not|no|second|third|one of|falsely|mistakenly|allegedly|never)\b/,
};
/** Olumsuz cümle hiçbir soruya cevap sayılmaz; üsttekiler yalnızca "en" sorularında elenir. */
const DENIED: Record<Lang, RegExp> = { tr: /\b(?:degil\w*|sanil\w*|yanlis\w*|iddia\w*)\b/, de: /\b(?:nicht|kein\w*|falschlich\w*|angeblich\w*)\b/, en: /\b(?:not|falsely|mistakenly|allegedly|never)\b/ };
/** Cevabı bir ad olan türler: "hangi ülkenin kraliçesi" sorusunun cevabında "ülke" sözü geçmeyebilir. */
const NAMED = /^(?:ulke|sehir|sehr|kita|okyanus|deniz|takim|grup|grub|nehir|nehr|dag|gol|ada|kulub|gezegen|hanedan|imparator|land|stadt|kontinent|ozean|meer|mannschaft|verein|band|fluss|insel|planet|country|city|continent|ocean|sea|team|club|river|island|planet|state|dynasty|empire)/;
/** "Kim" sorusunun cevabı olamayan özel adlar */
const THING = /\b(?:savas\w*|cumhuriyet\w*|imparatorlu\w*|devlet\w*|universite\w*|kupa\w*|okyanus\w*|deniz\w*|birli\w*|dunya|kuzey|guney|dogu|bati|yeni|sampiyon\w*|parti\w*|kanun\w*|republic|war|empire|university|united|states|world|cup|north|south|east|west|new|party|ocean|kingdom|union|krieg\w*|reich\w*|republik|universitat|vereinigte\w*|weltkrieg|nord\w*|sud\w*|neu\w*|museum|muzesi\w*|award|prize|preis|odul\w*|january|february|march|april|may|june|july|august|september|october|november|december)\b/;
/** "Interest", "Küste", "Osten" en üstünlük sözü değildir. */
const MOST: Record<Lang, RegExp> = {
  tr: /^en$/,
  de: /^(?!(?:erst|best)$|(?:kuste|liste|kiste|gaste|wuste|kosten|westen|osten|meister|muster|schwester|kloster|minister|geister|magister|register|fasten|kasten|posten|husten|dienste\w*|kunste\w*|bundes\w+|poste\w?|piste\w?|reste\w?|feste\w?|texte|\w*(?:kuste|wuste|liste|meister|minister|osten|westen|isten|iste))n?$)\w{3,}st(?:e|en|er|es)$|^(?:meist\w*|best\w*|erst\w*)$/,
  en: /^(?!(?:inter|for|har|prot|cont|requ|gu|qu|conqu|pri|mod|hon|budap|arr|inv|sugg|dig|man|rainfor)est$)(?:most|least|first|last|\w{3,}est|best|worst)$/,
};
const CAUSE: Record<Lang, RegExp> = { tr: /\b(?:neden\w*|icin|dolayi|sebe[bp]\w*|cunku|sonucu)\b/, de: /\b(?:weil|wegen|durch|aufgrund|da|ursache|grund|denn)\b/, en: /\b(?:because|due to|caused by|since|result of|reason)\b/ };
const NUMERAL = /\d|\b(?:bir|iki|uc|dort|bes|alti|yedi|sekiz|dokuz|on|zwei|drei|vier|funf|sechs|sieben|acht|neun|zehn|elf|zwolf|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/;
const stem = (w: string, lang: Lang) => w.slice(0, Math.max(4, w.length - (lang === "tr" ? 3 : 2)));

/** Kullanıcının kendisi ve çevresi: böyle bir söz Vikipedi'ye gönderilmez. */
const OWN: Record<Lang, RegExp> = {
  tr: /\b(?:ben|beni|bana|bende|benim|biz|bizi|bize|bizim|sen|seni|sana|senin|siz|sizin|annem\w*|babam\w*|kardes(?:ler)?im\w*|abim\w*|ablam\w*|abla|kuzen\w*|dayim\w*|teyzem\w*|amcam\w*|halam\w*|dedem\w*|ninem\w*|arkadas(?:lar)?im\w*|sevgilim\w*|esim\w*|kocam\w*|karim|oglum\w*|kizim\w*|ogretmenim\w*|patronum\w*|komsum\w*|doktorum\w*|kedim\w*|kopegim\w*|sinifim\w*|evim\w*|isim(?:de|den|e)|telefonum\w*)\b|\w(?:yorum|yorsun|yoruz|[dt][iu]g[iu]m\w*|[ae]c[ae]g[iu]m|m[ae]l[iu]y[iu]m|lar[iu]m[iu]\w*|ler[iu]m[iu]\w*)\b/,
  de: /\b(?:ich|mir|mich|mein\w*|wir|uns|unser\w*|du|dir|dich|dein\w*|mama|papa|oma|opa)\b/,
  en: /\b(?:i|me|my|mine|we|us|our|you|your|mom|mum|dad|grandma|grandpa)\b/,
};
/** Dünyayla ilgili bir soru mu: "… hangi yıl …", "which country …"? Sohbet ve istek değildir. */
export const asksFact = (text: string, lang: Lang): boolean => {
  const { w } = tokensOf(text, lang);
  const t = w.join(" ");
  if (w.length < 3 || w.length > 14) return false;
  return {
    tr: /\b(?:kim|kimdir|kimdi|kimler|hangi\w*|kac\w*|nerede|neresi\w*|ne zaman|nedir|neydi|neden|niye|nicin)\b|\bne$/,
    de: /^(?:in |auf |an |von |mit |aus |zu |fur |bei )?(?:was|wer|wen|wem|wessen|wo\w*|wann|warum|wieso|weshalb|welche\w*|wie ?viele?|wie (?:lange?|weit|gross|hoch|schwer|schnell|alt|tief|heisst|heissen|nennt))\b/,
    en: /^(?:in |on |at |of |to |from |for )?(?:what|who|whom|whose|when|where|why|which|how (?:many|much|long|far|big|large|high|heavy|fast|old|deep))\b/,
  }[lang].test(t);
};

/** "Gittim", "yaptık", "gelsem": birinci kişi. "Kuantum", "matematik", "artık", "akşam" değildir: -tım yalnızca sert ünsüzden sonra gelir. */
const I_DID = /\b\w*(?:[fhkpstc]t|[aeioulmnryzvgj]d)[iu][mk]\b|\b\w{2,}s[ae]m\b/g;
const NOUN = /^(?:\w*[aeiou]stik|kostum|\w*(?:ta|r|da|la|le)ktik|\w*optik|\w*septik|yardim|kadim|sandik|findik|aksam|balsam|sesam|\w*(?:sistem|kosem))$/;
const iDid = (t: string): boolean => (t.match(I_DID) ?? []).some((x) => !NOUN.test(x));

/** `people`: hafızadaki kişilerin adları */
export const isOwn = (text: string, lang: Lang, people: string[] = []): boolean => {
  // "the US", "Elizabeth I", "World War I" kullanıcı değildir.
  const said = lang === "en" ? text.replace(/\bU\.?S\.?(?=\W|$)|\bthe us\b/g, "USA").replace(/(?<=\s\p{Lu}[\p{L}’']+ )I\b/gu, "") : text;
  const t = ` ${fold(said).replace(/'/g, " ")} `;
  return OWN[lang].test(t) || (lang === "tr" && iDid(t)) || people.some((p) => t.includes(` ${fold(p)} `));
};

/** Geniş zamanın eki atılır: "çalardı" → "çal" */
const root = (w: string, lang: Lang) => (lang === "tr" && /^(\w{3,}?)[aeiu]rd[iu]$/.exec(w)?.[1]) || stem(w, lang);
const WHICH: Record<Lang, RegExp> = { tr: /\bhangi (\w+)/, de: /\bwelche[rsnm]? (\w+)/, en: /\b(?:which|what) (?!is\b|are\b|was\b|were\b|does\b|do\b|did\b)(\w+)/ };
const MANY: Record<Lang, RegExp> = { tr: /\bkac (?!yil\b)(\w+)|\bne kadar\b/, de: /\bwie ?viele? (\w+)|\bwie (?:lange?|weit|gross|hoch|schwer|schnell|alt|tief)\b/, en: /\bhow many (\w+)|\bhow (?:much|long|far|big|large|high|heavy|fast|old|deep)\b/ };

/**
 * Sorunun cevabı olan cümle (`proof`): bütün sözleri taşır ve sorulan türden bir bilgi içerir.
 * Yakın bir cümle cevap sayılmaz; o zaman yalnızca adı geçen şeyin tanımı döner (`about`).
 */
export async function research(text: string, lang: Lang, get: Fetcher): Promise<{ proof?: Article; about?: Article }> {
  const q = asked(text, lang);
  if (!q.words.length || q.words.length > 9 || isOwn(text, lang)) return {};
  const { raw, w } = tokensOf(text, lang);
  const joined = w.join(" ");
  const most = q.words.some((x) => MOST[lang].test(x));
  const kind = WHICH[lang].exec(joined)?.[1];
  const many = MANY[lang].exec(joined);
  const words = q.words.filter((x) => !/^(?:viele?|many|much|kac|lange?|long|far|weit)$/.test(x));
  // "Nasıl" ve "ne demek" tek cümleyle kanıtlanamaz.
  const provable = q.kind !== "h" && q.kind !== "x" && !!(kind || q.who || q.when || q.where || q.kind === "w" || most || many);

  const article = (page: { title: string }, s: string): Article => ({ title: page.title, text: named(brief(s.trim(), 380), page.title), url: pageUrl(page, lang) });
  /** Yan yana yazılan ad cümlede de yan yana olmalı: "South Africa", "Southern Europe … North Africa" değildir. */
  const pairs = raw.slice(1).flatMap((x, i) => (/^\p{Lu}/u.test(x) && /^\p{Lu}/u.test(raw[i]!) && i > 0 ? [new RegExp(`\\b${stem(fold(raw[i]!), lang)}[a-z]* ${stem(fold(x), lang)}`)] : []));

  /** `known`: maddenin konusu olduğu bilinen sözler; cümlede aranmaz. */
  const best = (title: string, sentences: string[], known: string[]): string | undefined => {
    const need = words.filter((x) => !known.includes(x));
    // "Währung" ile "Wahrung" sadeleşince aynı görünür: soru noktalı harfle yazıldıysa cümlede de öyle aranır.
    const marked = lang === "de" ? raw.filter((x) => /[äöü]/i.test(x) && need.includes(fold(x))).map((x) => x.toLowerCase().slice(0, Math.max(4, x.length - 2))) : [];
    const noun = need.find((x) => kind && x.startsWith(stem(kind, lang)));
    const keys = need.filter((x) => x !== noun).map((x) => root(x, lang));
    // "Größte" sorulurken "größtenteils" sayılmaz.
    const tops = new Set(need.filter((x) => MOST[lang].test(x)).map((x) => root(x, lang)));
    if (!keys.length && !(noun && known.length)) return undefined;
    const head = fold(title).replace(/'/g, " ");
    let found: { s: string; rank: number } | undefined;
    sentences.forEach((s, order) => {
      const f = fold(s).replace(/'/g, " ");
      if (f.length > 420 || DENIED[lang].test(f) || (most && NOT_SO[lang].test(f))) return;
      const low = s.toLowerCase();
      if (marked.some((x) => !low.includes(x) && !title.toLowerCase().includes(x))) return;
      const t = f.split(" ");
      const at = (k: string) => t.findIndex((x) => (!tops.has(k) || x.length <= k.length + 2) && ((k.length > 3 ? x.startsWith(k) : fits(x, k, lang)) || (lang === "de" && k.length > 4 && x.includes(k))));
      const inHead = (k: string) => head.split(" ").some((x) => x.startsWith(k));
      const spots = keys.map(at);
      if (!spots.every((i, n) => i >= 0 || inHead(keys[n]!)) || !(known.length ? spots.every((i) => i >= 0) : spots.some((i, n) => i >= 0 && !inHead(keys[n]!)))) return;
      const seen = spots.filter((i) => i >= 0);
      if (seen.length > 1 && Math.max(...seen) - Math.min(...seen) > 14) return;
      // "Ordnungszahl 6": sayı, sorudaki komşusunun yanında olmalı.
      if (!need.every((x, n) => !/^\d{1,2}$/.test(x) || n === 0 || at(root(need[n - 1]!, lang)) < 0 || Math.abs(t.indexOf(x) - at(root(need[n - 1]!, lang))) <= 2)) return;
      if (!known.length && !pairs.every((re) => re.test(`${head} ${f}`))) return;
      const sort = noun ? at(root(noun, lang)) >= 0 : true;
      const person = [...s.matchAll(/(?<=[\s(„“"]|^)\p{Lu}[\p{L}.’-]+(?: (?:von|van|de|da|bin|ibn) )?(?: ?\p{Lu}[\p{L}.’-]+)+/gu)].some((m) => !THING.test(fold(m[0])) && ![...keys, ...known.map((x) => stem(x, lang))].some((k) => fold(m[0]).split(" ").some((x) => x.startsWith(k))));
      const fresh = [...s.matchAll(/(?<=[\s(„“"])\p{Lu}[\p{L}'’-]+/gu)].some((m) => ![...keys, ...known.map((x) => stem(x, lang))].some((k) => fold(m[0]).startsWith(k)) && !head.includes(fold(m[0]).split("'")[0]!));
      let ok: boolean;
      if (q.kind === "w") ok = CAUSE[lang].test(f);
      else if (many) {
        // Sayı, sayılan şeyin yanında olmalı.
        const of = many[1] ?? many[2];
        const i = of ? at(root(of, lang)) : -1;
        // "Karten" sorulurken "Kartenspiel für drei" sayılmaz.
        ok = of ? i >= 0 && t[i]!.length <= of.length + (lang === "tr" ? 5 : 2) && NUMERAL.test(t.slice(Math.max(0, i - 3), i + 4).join(" ")) : NUMERAL.test(f);
      } else if (q.when || /^(?:yil|sene|yuzyil|jahr|year|century|jahrhundert|tarih)/.test(kind ?? "")) {
        // Yıl, maddenin konusuna ait olmalı: "1815'te … Deutsche Bund gegründet", Kaiserreich'ın kuruluşu değildir.
        const about = [...known.map((x) => root(x, lang)), ...keys.filter(inHead)].sort((a, b) => b.length - a.length)[0];
        ok = dated(s) && (!about || order < 6 || at(about) >= 0);
      }
      else if (q.where) ok = by(lang, /\w(?:nda|nde|[dt][ae])\b|\byer al|\bbulun/, /\b(?:in|im|am|an|auf|bei)\b/, /\b(?:in|at|on|near)\b/).test(f) && fresh;
      else if (q.who) ok = person;
      else ok = fresh || (sort && !!noun) || (!known.length && !keys.some(inHead));
      if (!ok || (!sort && !(fresh && NAMED.test(kind!)) && !/^(?:yil|sene|yuzyil|jahr|year|century|tarih)/.test(kind!))) return;
      const rank = (sort ? 0 : 1000) + (s.length > 260 ? 200 : 0) + order;
      if (!found || rank < found.rank) found = { s, rank };
    });
    return found?.s;
  };

  // Önce sorunun öznesinin kendi maddesi: "Âşık Veysel hangi enstrümanı çalardı" orada yazar.
  const names = namesIn(text, lang).filter((x) => !x.split(" ").some((y) => MOST[lang].test(fold(y))));
  const title = names.length ? await titleOf(names, lang, get) : null;
  let about: Article | undefined;
  if (title) {
    const whole = await wholeText(title.title, lang, get);
    const all = whole.split(/\n+/).filter((x) => x && !x.startsWith("=")).flatMap(sentencesOf);
    const mine = fold(title.said).replace(/'/g, "").split(" ");
    const s = provable && best(title.title, all, words.filter((x) => mine.some((m) => x.startsWith(m.slice(0, Math.max(3, m.length - 1))))));
    if (s) return { proof: article(title, s) };
    if (whole.length > 40) about = { title: title.title, text: brief(whole.split(/\n+== /)[0]!, 330), url: pageUrl(title, lang) };
  }
  if (!provable || (words.length < 2 && !q.when)) return { about };
  const query = raw.filter((x) => words.includes(fold(x).replace(/'/g, ""))).map((x) => x.replace(/['’]\p{L}+$/u, "")).join(" ");
  if (!query) return { about };
  // "2002 FIFA Dünya Kupası elemeleri" sorulan kupa değildir: başlık ya sorunun içindedir ya da bambaşka bir addır.
  const near = (t: string) => {
    const parts = fold(t).replace(/ \(.*/, "").split(/[ ']/).filter((x) => x.length > 2);
    const same = parts.filter((x) => words.some((y) => x.startsWith(stem(y, lang)))).length;
    return !same || parts.length - same <= 1;
  };
  const pages = (await pagesFor({ generator: "search", gsrsearch: query, gsrlimit: "5" }, lang, get, 8)).filter((x) => near(x.title));
  for (const page of pages) {
    const s = best(page.title, sentencesOf(page.extract!), []);
    if (s) return { proof: article(page, s) };
  }
  for (const page of pages.filter((x) => x.title !== title?.title).slice(0, 2)) {
    const s = best(page.title, (await wholeText(page.title, lang, get)).split(/\n+/).filter((x) => x && !x.startsWith("=")).flatMap(sentencesOf), []);
    if (s) return { proof: article(page, s) };
  }
  return { about };
}

/** Cümlede yıl ya da yüzyıl var mı; "2.224 yolcu", "1.500 kişi" yıl değildir. */
const dated = (s: string): boolean => /(?<![\d.,])(?:1\d{3}|20\d{2})(?![\d.,]*\d|\s*(?:kişi|yolcu|km|kilomet|metre|ton|Menschen|Personen|Meter|Einwohner|people|passengers|met|feet|miles))|(?:\bMÖ|\bMS|M\.Ö\.|M\.S\.|\bBC|\bAD|\bJahre?|\byear)\s*\d{1,4}\b|\b\d{1,4}\s*(?:v\. ?Chr|n\. ?Chr|BCE?\b|CE\b|AD\b|yılı)|\d{1,2}\. (?:yüzyıl|Jahrhundert)|\d(?:st|nd|rd|th) century\b/u.test(s);

/** Tam bu adı taşıyan madde; adın bir parçası ya da benzeri olmaz. */
async function titleOf(names: string[], lang: Lang, get: Fetcher): Promise<{ title: string; said: string } | null> {
  const up = (x: string) => x.split(" ").map((y) => y.charAt(0).toLocaleUpperCase(lang) + y.slice(1)).join(" ");
  const all = [...new Set(names.flatMap((x) => [x, up(x)]))].slice(0, 12);
  const q = new URLSearchParams({ action: "query", format: "json", formatversion: "2", origin: "*", redirects: "1", prop: "pageprops", ppprop: "disambiguation", titles: all.join("|") });
  const data = JSON.parse(await get(`https://${lang}.wikipedia.org/w/api.php?${q}`))?.query ?? {};
  const pages: { title: string; missing?: boolean; pageprops?: unknown }[] = Array.isArray(data.pages) ? data.pages : [];
  const moves: { from: string; to: string }[] = [...(Array.isArray(data.normalized) ? data.normalized : []), ...(Array.isArray(data.redirects) ? data.redirects : [])];
  for (const said of all) {
    let title = said;
    for (let i = 0; i < 3; i++) title = moves.find((m) => m.from === title)?.to ?? title;
    const page = pages.find((p) => p.title === title);
    if (page && !page.missing && !page.pageprops) return { title, said };
  }
  return null;
}

/** Soruda adı geçen kişi ya da şeyin olası adları: büyük harfle yazılmış ad, Türkçede soru sözünden önce gelen */
function namesIn(text: string, lang: Lang): string[] {
  const { raw, w } = tokensOf(text, lang);
  const kind = WHICH[lang].exec(w.join(" "))?.[1];
  const runs: string[] = [];
  for (let i = 0; i < raw.length; i++) {
    if (!/^\p{Lu}/u.test(raw[i]!) || w[i] === kind || (i === 0 && lang !== "tr")) continue;
    let to = i + 1;
    // "Bertha von Suttner", "Leonardo da Vinci", "House of Cards"
    const joins = (at: number) => /^\p{Lu}/u.test(raw[at] ?? "") || (/^(?:von|van|de|da|di|del|bin|ibn|el|al|of|the|und|and|ve)$/.test(raw[at] ?? "") && /^\p{Lu}/u.test(raw[at + 1] ?? ""));
    while (to < raw.length && joins(to) && !/['’]\p{L}+$/u.test(raw[to - 1]!)) to++;
    // Türkçe cümlenin ilk sözü, ad olmasa da büyük yazılır.
    if (i > 0 || to > 1 || /['’]/.test(raw[0]!)) {
      runs.push(raw.slice(i, to).join(" "));
      // "Selma Yıldız Altın Tuş ödülünü …": art arda iki ad
      if (to - i > 3 && lang === "tr") runs.push(raw.slice(i, i + 2).join(" "));
    }
    i = to - 1;
  }
  if (lang !== "tr") return runs.sort((a, b) => b.split(" ").length - a.split(" ").length).slice(0, 3);
  const q = w.findIndex((x) => /^(?:ne|neyle|kim\w*|hangi\w*|kac\w*|nerede|nereli|neden|nasil|ilk|en)$/.test(x));
  if (!runs.length && q > 0 && q <= 3) runs.push(raw.slice(0, q).join(" "));
  return [...new Set(runs.flatMap((x) => (/['’]/.test(x) ? [x.replace(/['’]\p{L}+$/u, "")] : [x, ...bareNames(x, "gen"), ...bareNames(x, "loc"), ...bareNames(x, "acc"), ...bareNames(x, "dat")])))].slice(0, 6);
}

/** Yalnızca bir adın sorulduğu tanım sorusu: "black hole" evet, "capital of Vrendalia" hayır */
export const isName = (topic: string, lang: Lang): boolean => {
  // "Hildegard von Bingen", "House of Cards" addır.
  if (/^\p{Lu}\S* (?:von|van|of|der|de|da|the|und|and|in|im) (?:\S+ )?\p{Lu}\S*$/u.test(topic)) return !topic.split(" ").some((x) => /^(?:capital|president|king|queen|hauptstadt|konig|prasident)$/.test(fold(x)));
  const w = fold(topic).split(" ");
  // "İstiklal Marşı'nın bestecisi" ad değil, birinin nesidir.
  if (lang === "tr" && w.some((x, i) => i < w.length - 1 && /(?:'[iu]n|\wn[iu]n)$/.test(x)) && /(?:c[iu]s[iu]|r[iu]|n[iu]|s[iu])$/.test(w.at(-1)!)) return false;
  return w.length <= 4 && !w.some((x) => MOST[lang].test(x) || /^(?:of|von|der|in|im|that|which)$/.test(x));
};

/** Cümle kimden söz ettiğini kendisi söylemiyorsa başına maddenin adı eklenir. */
const named = (s: string, title: string) => (fold(title).split(/[ ']/).some((x) => x.length > 2 && fold(s).includes(x)) ? s : `${title}: ${s}`);

// ---- İki şeyin farkı ----

const DIFFERENCE: Record<Lang, RegExp[]> = {
  tr: [/^(.+?) (?:ile|ve) (.+?) (?:arasındaki farkı?|arasında ne fark|farkı|arasındaki farklar?)(?:\s.*)?$/iu, /^(.+?)(?:['’]?(?:y?la|y?le)) (.+?) (?:arasındaki farkı?|arasında ne fark|farkı)(?:\s.*)?$/iu],
  de: [/unterschied (?:zwischen|von) (?:einem |einer |dem |der )?(.+?) und (?:einem |einer |dem |der )?(.+)$/iu, /unterscheide[nt] sich (?:ein |eine |der |die |das )?(.+?) (?:von|und) (?:einem |einer |ein |eine |dem |der |die |das )?(.+)$/iu],
  en: [/differences? between (?:an? |the )?(.+?) (?:and|vs) (?:an? |the )?(.+)$/iu, /how (?:does|do|is|are) (?:an? |the )?(.+?) (?:differ|different) from (?:an? |the )?(.+)$/iu],
};
/** Hazır bir karşılaştırma yoksa ikisinin tanımı yan yana verilir. */
export async function sideBySide(text: string, lang: Lang, get: Fetcher): Promise<{ text: string; from: Article[] } | null> {
  const said = tokensOf(text, lang).raw.join(" ");
  const m = DIFFERENCE[lang].map((re) => re.exec(said)).find(Boolean);
  if (!m || [m[1]!, m[2]!].some((x) => x.split(" ").length > 4)) return null;
  const from: Article[] = [];
  for (const name of [m[1]!, m[2]!]) {
    const found = await lookUp(name, lang, get);
    // "Frosch" için "Walter Frosch" değil: başlık söylenen adla başlar.
    if (!found || !fold(found.title).startsWith(stem(fold(name).split(" ")[0]!, lang).slice(0, 4))) return null;
    from.push(found);
  }
  if (from[0]!.title === from[1]!.title) return null;
  return { text: from.map((a) => named(sentencesOf(a.text)[0]!.trim(), a.title)).join(" "), from };
}

// ---- Konuyu sürdürme ----

/** Son bilgi cevabı: "daha fazla anlat", "özetle", "und wann ist er gestorben" buna bakar. */
export interface Known {
  question: string;
  /** Neyden söz edildiği */
  about?: string;
  reply: string;
  /** Konunun ne kadarı söylendi: 0 paketteki kısa cevap, 1 maddenin başı, 2 bütün özet */
  told: 0 | 1 | 2;
  /** Kaç sözdür başka şey konuşuluyor */
  idle: number;
}

const MORE: Record<Lang, RegExp> = {
  tr: /^(?:(?:biraz )?daha (?:fazla(?:si\w*)?|detayli|ayrintili|uzun)(?: (?:anlat|bilgi|bilgi ver|soyle|acikla)\w*)?(?: misin)?|devam(?: et| edin| eder misin)?|devamini (?:anlat|soyle|getir)|baska ne (?:biliyorsun|var)|ayrintili (?:anlat|bilgi ver)|detay (?:ver|verir misin))$/,
  de: /^(?:(?:erzahl\w* (?:mir )?|sag\w* (?:mir )?)?(?:noch )?mehr(?: (?:daruber|dazu|davon|bitte|details))*(?: erzahlen)?|weiter|mach weiter|weiter so|genauer|was noch|ausfuhrlicher|fahr\w* fort)$/,
  en: /^(?:(?:tell me |say )?(?:some )?more(?: (?:about (?:it|that|him|her|them)|please|details?|info))*|go on|continue|keep going|carry on|what else|elaborate|more detail|and then)$/,
};
const SHORTER: Record<Lang, RegExp> = {
  tr: /^(?:(?:bunu |onu )?(?:kisaca |kisa )?(?:ozetle|ozet gec|ozet ver|toparla|kisalt)\w*(?: misin)?|kisaca(?: (?:anlat|soyle)\w*)?|daha kisa(?: \w+)?|tek cumleyle(?: \w+)?|kisa kes\w*)$/,
  de: /^(?:(?:fass\w* (?:das |es )?(?:bitte )?(?:kurz )?(?:zusammen)?)|kurz(?:er)?(?: bitte| gesagt)?|zusammenfassung|in einem satz|das ganze (?:kurz|in kurz)|kannst du das (?:kurz )?zusammenfassen)$/,
  en: /^(?:(?:sum|summari[sz]e|summing)\b(?: (?:that|it|this))?(?: up)?(?: briefly| please| for me)*|(?:in )?short(?:er)?(?: version| please)?|briefly|in (?:one|a) sentence|tl ?dr|keep it short|make it shorter)$/,
};

export const wantsMore = (text: string, lang: Lang) => MORE[lang].test(fold(text).replace(/ (?:velmor|jarvis|efendim|sir)$/, ""));
export const wantsLess = (text: string, lang: Lang) => SHORTER[lang].test(fold(text).replace(/ (?:velmor|jarvis|efendim|sir)$/, ""));

/** Cevabın ilk cümlesi; uzunsa virgülden sonrası da atılır. */
export function shorter(reply: string): string {
  const first = sentencesOf(reply)[0]!.trim();
  if (first.length < 170) return first;
  const cut = first.slice(0, 170).replace(/[,;:]?\s+\S*$/, "");
  return `${/[,;]/.test(cut) ? cut.replace(/[,;][^,;]*$/, "") : cut}.`;
}

const THIRD: Record<"de" | "en", [who: RegExp, whose: RegExp]> = {
  de: [/^(?:er|sie|es|ihn|ihm)$/, /^(?:sein|seine|seinen|seiner|ihr|ihre|ihren|ihrer|dessen|deren)$/],
  en: [/^(?:he|she|it|him|they|them)$/, /^(?:his|her|its|their)$/],
};
/** "Und wann ist er gestorben?", "and Italy?" → önceki soruyla tamamlanmış hâli */
export function carried(text: string, lang: Lang, known?: Known): string | null {
  if (lang === "tr" || !known || known.idle > 3) return null;
  const { raw, w } = tokensOf(text, lang);
  if (!w.length || w.length > 9) return null;
  // "und das Ganze mal drei", "and divided by 3": önceki sonuçla sürer.
  const before = sum(known.question, lang);
  const step = before !== null && by(lang, null, /^(?:und |jetzt |dann |noch )*(?:das ganze |das |davon )?(?:jetzt |dann |noch )*((?:mal|plus|minus|geteilt durch|durch|hoch) .+)$/, /^(?:and |now |then )*(?:that |it )?(?:now |then )*((?:times|plus|minus|multiplied by|divided by|to the power of) .+)$/)?.exec(w.join(" "));
  if (step) return `${lang === "de" ? String(before).replace(".", ",") : before} ${step[1]}`;
  const { about } = known;
  const [who, whose] = THIRD[lang];
  if (about && w.some((x) => who.test(x) || whose.test(x)) && !(lang === "en" && /^(?:is it|what time is it)\b/.test(w.join(" ")))) {
    const said = raw.map((x, i) => (who.test(w[i]!) ? about : whose.test(w[i]!) ? (lang === "en" ? `${about}'s` : about) : x)).join(" ");
    if (wantedOf(said, lang).length || topicOf(said)) return said;
  }
  // Yalnızca yeni konu söylendi: "and Italy", "und in Italien", "what about Spain"
  const lead = by(lang, /$^/, /^(?:und )?(?:was ist mit |wie ist es (?:mit|in) |wie sieht es (?:mit|in) )?(?:in |von |bei |mit )?/, /^(?:and )?(?:what about |how about )?(?:in |of |for |with )?/);
  const opened = by(lang, /$^/, /^\s*und\b|^\s*(?:was ist|wie ist es|wie sieht es) (?:mit|in)\b/i, /^\s*and\b|^\s*(?:what|how) about\b/i).test(text);
  if (!opened || !about) return null;
  const topic = raw.slice(w.length - w.join(" ").replace(lead, "").split(" ").length).join(" ");
  if (!topic || topic.split(" ").length > 4) return null;
  const at = known.question.toLowerCase().indexOf(about.toLowerCase());
  return at < 0 ? null : known.question.slice(0, at) + topic + known.question.slice(at + about.length);
}

/** Sorunun konusu: sıradaki "o" ve "daha fazla" bunu kasteder. */
export function subjectOf(text: string, lang: Lang, reply = ""): string | undefined {
  const [w] = wantedOf(text, lang);
  // "Dünyanın en yüksek dağı hangisi": konu cevabın içindedir, "Everest".
  const topic = topicOf(text);
  const asked = topic && !fold(topic).split(" ").some((x) => MOST[lang].test(x)) ? topic : null;
  // Cevabın verdiği ad: "… gezegeni Jüpiter'dir", "the largest planet is Jupiter"; İngilizcede ilk söz de olabilir.
  const told = by(lang, /((?:\p{Lu}\p{L}+ ){0,2}\p{Lu}\p{L}+)['’]?[dt][ıiuü]r\b/u, /\b(?:ist|war|heißt) (?:der |die |das )?(\p{Lu}\p{L}+(?: \p{Lu}\p{L}+)*)/u, /\b(?:is|was) (?:the )?(\p{Lu}\p{L}+(?: \p{Lu}\p{L}+)*)/u).exec(reply)?.[1];
  const first = lang === "en" ? /^(\p{Lu}\p{L}+(?: \p{Lu}\p{L}+)*) (?:is|was|are|has)\b/u.exec(reply)?.[1] : undefined;
  return w?.names[0] ?? asked ?? (told && !fold(text).includes(fold(told)) ? told : undefined) ?? (first && !STOP.en.test(fold(first)) && !fold(text).includes(fold(first)) ? first : undefined) ?? namesIn(reply, lang).filter((x) => !fold(text).includes(fold(x).slice(0, 5))).at(-1) ?? undefined;
}

// ---- Bilinemeyen ----

const FUTURE: Record<Lang, RegExp> = {
  tr: /\b(?:piyango\w*|loto\w*|iddaa\w*|kupon\w*|sans oyun\w*)\b.*\b(?:cikacak|kazanacak|tutacak|cikar|gelecek|numara\w*|sayi\w*)\b|\b(?:dolar\w*|euro\w*|altin\w*|bitcoin\w*|borsa\w*|hisse\w*|faiz\w*)\b.*\b(?:olacak|cikacak|dusecek|yukselecek|artacak|olur mu)\b|\b(?:kim|hangi takim) (?:kazanacak|yenecek|sampiyon olacak)\b|\bgelecegi (?:gor|bil|soyle)\w*/,
  de: /\b(?:lotto\w*|gewinnzahlen)\b.*\b(?:kommen|gewinnt|gezogen|wird|werden|nachste\w*)\b|\b(?:dollar|euro|gold|bitcoin|aktie\w*|dax)\b.*\b(?:wird|werden)\b.*|\bwer (?:wird|gewinnt) (?!.*(?:war|hat))(?=.*\b(?:gewinnen|nachste\w*|morgen|meister|weltmeister)\b)/,
  en: /\blottery\b.*\b(?:numbers|win|will|next|going)\b|\bwin the lottery\b|\b(?:dollar|euro|gold|bitcoin|stock\w*)\b.*\b(?:will|going to|next (?:year|month|week))\b|\bwho (?:will|is going to|s going to) win\b/,
};
/** Geleceği soran söz: tahmin uydurulmaz. */
export const unknowable = (text: string, lang: Lang): boolean => FUTURE[lang].test(fold(text).replace(/'/g, " "));

// ---- Bulunamayan ----

const PERSONAL: Record<Lang, RegExp> = { tr: /$^/, de: /\b(?:mein\w*|unser\w*|ich|mir|mich)\b/, en: /\b(?:my|mine|our|i|me)\b/ };
const HOW_TO: Record<Lang, RegExp> = { tr: /$^/, de: /^wie (?:\w+ )?(?:ich|man) (?!.*\bmein\w*\b)/, en: /^how (?:do|can|should|would) (?:i|we) (?!.*\bmy\b)/ };
const QUESTION: Record<Lang, RegExp> = {
  tr: /$^/,
  de: /^(?:und |also |in |auf |an |von |mit |fur |zu )?(?:was|wer|wen|wem|wessen|wie\w*|wo\w*|wann|warum|wieso|weshalb|welche\w*)\b|^(?:ist|sind|war|hat|gibt es|kann man|stimmt es)\b/,
  en: /^(?:and |so |in |on |at |of |to )?(?:what\w*|who\w*|whose|when|where|why|how\w*|which)\b|^(?:is|are|was|were|does|do|did|can|has|have) (?!you\b)/,
};
/** Almanca ve İngilizcede cevabı bulunamayan soru: nereye bakıldığı söylenir, uydurulmaz, arama önerilir. Türkçesi `chat.ts` (`clarify`) içindedir. */
export function unknown(text: string, lang: Lang, honorific: string, talk: Talk): string | null {
  const { raw, w } = tokensOf(text, lang);
  const t = w.join(" ");
  if (lang === "tr" || (!/\?\s*$/.test(text) && !QUESTION[lang].test(t)) || w.length < 2 || !w.some((x) => !STOP[lang].test(x))) return null;
  const sir = honorific ? `, ${honorific}` : "";
  // "Wie koche ich ein Ei", "how do I boil an egg": herkese göre aynıdır.
  if (PERSONAL[lang].test(t) && !HOW_TO[lang].test(t)) return by(lang, null, `Das weiß ich nicht${sir}. Das können nur Sie mir sagen.`, `I do not know that${sir}. Only you could tell me.`);
  talk.offer = { kind: "search", query: raw.join(" ") };
  const net = talk.looked;
  return by(lang, null,
    `Das weiß ich nicht sicher${sir}, und raten möchte ich nicht. ${net ? "Bei Wikipedia und Wikidata habe ich nichts Eindeutiges gefunden. " : ""}Soll ich im Internet suchen?`,
    `I do not know that for certain${sir}, and I would rather not guess. ${net ? "I found nothing clear on Wikipedia or Wikidata. " : ""}Shall I search the web?`);
}
export const AGREED = /^(?:ja|yes|yeah|yep|sure|gerne?|bitte|please|ok|okay|klar|mach das|do it|go ahead|natürlich|naturlich)(?: (?:bitte|please|gerne?|sir|velmor|jarvis|do|mach das))*$/;
export const REFUSED = /^(?:nein|no|nope|lass (?:es|mal|gut sein)|never mind|nicht notig|no need|no thanks?)(?: (?:danke|thanks|thank you|sir|velmor|jarvis))*$/;
