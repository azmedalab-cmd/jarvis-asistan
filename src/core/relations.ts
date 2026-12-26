import { fold } from "./text";
import type { Lang } from "./types";

/**
 * Tek bir bilgi soran sorular, üç dilde: "Fransa'nın başkenti neresi", "Wer hat Faust geschrieben", "how tall is Everest".
 * Burada yalnızca neyin sorulduğu bulunur; cevap paketten (`pack.ts`) ya da Vikiveri'den (`wikidata.ts`) gelir.
 */
export type Relation =
  | "capital" | "capitalOf" | "people" | "money" | "speaks" | "continent" | "area" | "borders"
  | "symbol" | "symbolOf" | "atomic"
  | "author" | "painter" | "director" | "performer" | "composer" | "inventor" | "founder"
  | "born" | "bornIn" | "died" | "diedIn" | "age" | "spouse"
  | "height" | "length" | "depth" | "speed" | "weight" | "country" | "founded" | "published" | "invented"
  | "president" | "leader" | "works";

export interface Wanted {
  rel: Relation;
  /** Hakkında sorulan şeyin olası adları, en olası olan önce */
  names: string[];
}

type Case = "gen" | "acc" | "loc" | "abl" | "dat" | "";
/** Türkçede konu ek alır; hangi eki alabileceği kuralda yazar. */
type Rule = [rel: Relation, re: RegExp, kase?: Case];
const rules = (list: [Relation, string, Case?][]): Rule[] => list.map(([rel, re, kase]) => [rel, new RegExp(`^(?:${re.replaceAll("S ", "(?<s>.+?) ").replaceAll(" S", " (?<s>.+?)")})$`), kase ?? ""]);

const Q = "(?: (?:ne|nedir|neresi|neresidir|hangisi|hangisidir|hangi sehir|kim|kimdir|kimdi|neydi|kac|kactir|ne kadar|ne kadardir|kac metre|kac kilometre|soyle))?";
const WHEN = "(?:ne zaman|hangi yil(?:da)?|hangi tarihte|hangi sene(?:de)?|kac yilinda|kacta|kac senesinde)";

const RULES: Record<Lang, () => Rule[]> = {
  tr: () =>
    rules([
      ["capitalOf", "S (?:hangi ulkenin|nerenin|neresinin) baskenti(?:dir)?"],
      ["capitalOf", "baskenti S olan ulke" + Q],
      ["capital", "S (?:un |in )?baskenti" + Q, "gen"],
      ["people", "S (?:toplam |guncel )?nufusu" + Q + "(?: milyon| kisi)?", "gen"],
      ["people", "S (?:toplam )?(?:kac|ne kadar)(?: milyon)? (?:kisi|insan)(?: yasiyor| var| yasar| yasamakta)?", "loc"],
      ["money", "S (?:resmi )?para ?birimi" + Q, "gen"],
      ["money", "S (?:hangi|ne) para(?: birimi)?(?:ni|yi|si)? (?:kullan\\w*|gec\\w*|var|ile \\S+)", "loc"],
      ["money", "S parasi" + Q, "gen"],
      ["speaks", "S (?:resmi |ana )?dil(?:i|leri)" + Q, "gen"],
      ["speaks", "S (?:hangi|ne) dil(?:ler)?(?:i|de|leri)? konus\\w*", "loc"],
      ["speaks", "S (?:hangi|ne) dil(?:ler)?(?:i)? (?:resmi\\w*|gecerli\\w*|kullanil\\w*)", "loc"],
      ["continent", "S hangi kita(?:da|dadir|ya ait|nin parcasi)(?: \\S+)?"],
      ["area", "S (?:yuz ?olcumu|alani)" + Q, "gen"],
      ["area", "S (?:kac kilometrekare|kac km2)"],
      ["borders", "S (?:kara |sinir )?komsu(?:lari|larini|larindan|su|su olan ulkeler|su olan ulke)(?: (?:bir|birini|bir tane|bir kac|birkac|say|soyle|kim|kimler|hangi ulke|hangi ulkeler|hangileri|ne|neler|nelerdir|kimlerdir))*", "gen"],
      ["borders", "S (?:hangi|kac) ulke(?:yle|lerle|ye|lere|ler ile|ile|nin) (?:komsu|sinir)\\w*(?: \\S+)?"],
      ["symbolOf", "(?:simgesi|sembolu) S olan (?:element|elementin adi)" + Q],
      ["symbolOf", "S hangi elementin (?:simgesi|sembolu)(?:dur|dir)?"],
      ["symbol", "S (?:elementinin )?(?:kimyasal )?(?:simgesi|sembolu|isareti)" + Q, "gen"],
      ["atomic", "S (?:elementinin )?atom numarasi" + Q, "gen"],
      ["author", "S (?:kim|kimler) (?:yazdi|yazmis|yazmistir|kaleme aldi)", "acc"],
      ["author", "S (?:yazari|sairi)" + Q, "gen"],
      ["author", "S (?:kimin (?:eseri|kitabi|romani|siiri)|kim tarafindan yazildi|kimin kaleminden|kimin)(?:dir)?"],
      ["painter", "S (?:kim|kimler) (?:cizdi|boyadi|resmetti|yapti|resmini yapti)", "acc"],
      ["painter", "S (?:ressami|heykeltirasi|mimari)" + Q, "gen"],
      ["painter", "S (?:kimin (?:tablosu|resmi|heykeli)|kim tarafindan (?:cizildi|yapildi|resmedildi))(?:dir)?"],
      ["director", "S (?:filmini |dizisini )?(?:kim|kimler) (?:yonetti|cekti)", "acc"],
      ["director", "S (?:filminin |dizisinin )?yonetmeni" + Q, "gen"],
      ["performer", "S (?:sarkisini |parcasini )?(?:kim|kimler|hangi grup|hangi sarkici) (?:soyledi|soyluyor|seslendirdi|seslendiriyor|okudu)", "acc"],
      ["performer", "S (?:sarkisi )?(?:kimin sarkisi|kimin parcasi|hangi grubun)(?:dir)?"],
      ["composer", "S (?:kim|kimler) besteledi", "acc"],
      ["composer", "S bestecisi" + Q, "gen"],
      ["inventor", "S (?:ilk )?(?:kim|kimler) (?:icat etti|icad etti|buldu|kesfetti|gelistirdi|bulmustur|icat etmistir)", "acc"],
      ["inventor", "S (?:mucidi|kasifi|kesfedeni|bulan kisi|icat eden(?: kisi)?|bulan|kesfeden(?: kisi)?)" + Q, "gen"],
      ["founder", "S (?:kim|kimler) kurdu", "acc"],
      ["founder", "S (?:kurucusu|kuruculari)" + Q, "gen"],
      ["invented", `S ${WHEN} (?:icat edildi|bulundu|kesfedildi|icat edilmistir)`],
      ["born", `S ${WHEN} dog(?:du|mus|mustur)`],
      ["born", "S dogum (?:tarihi|gunu|yili)" + Q, "gen"],
      ["bornIn", "S (?:nerede|hangi sehirde|hangi ulkede|nerde) dog(?:du|mus|mustur)"],
      ["bornIn", "S (?:nereli|nerelidir|nereliydi|hangi ulkeden|hangi milletten)"],
      ["bornIn", "S dogum yeri" + Q, "gen"],
      ["died", `S ${WHEN} (?:oldu|olmus|olmustur|vefat etti|hayatini kaybetti)`],
      ["died", "S olum (?:tarihi|yili)" + Q, "gen"],
      ["diedIn", "S (?:nerede|hangi sehirde|hangi ulkede|nerde) (?:oldu|vefat etti|hayatini kaybetti)"],
      ["age", "S kac yasinda(?:dir|ydi)?"],
      ["spouse", "S (?:esi|karisi|kocasi)" + Q, "gen"],
      ["spouse", "S kiminle evli(?:dir|ydi)?"],
      ["height", "S (?:yuksekligi|boyu|rakimi)" + Q, "gen"],
      ["height", "S (?:kac metre(?: yuksekli\\w+)?|ne kadar yuksek(?:tir)?)"],
      ["length", "S uzunlugu" + Q, "gen"],
      ["length", "S (?:kac (?:kilometre|km)(?: uzunlu\\w+)?|ne kadar uzun(?:dur)?)"],
      ["depth", "S (?:derinligi" + Q + "|ne kadar derin(?:dir)?|kac metre derin\\w*)", "gen"],
      ["speed", "S (?:saatte kac (?:km|kilometre)|ne kadar hizli)(?: hiz\\w*)?(?: \\w+)?"],
      ["speed", "S hizi" + Q, "gen"],
      ["weight", "S (?:kac (?:kilo|ton|kilogram)|ne kadar agir)\\w*(?: \\w+)?"],
      ["country", "S (?:hangi ulkede(?:dir)?|hangi ulkenin sehri|hangi ulkeye ait)"],
      ["founded", `S ${WHEN} (?:kuruldu|kurulmus|kurulmustur|insa edildi|yapildi)`],
      ["published", `S ${WHEN} (?:cikti|yayinlandi|yayimlandi|yazildi|cekildi|vizyona girdi)`],
      ["president", "S (?:cumhurbaskani|devlet baskani|baskani|krali|kralicesi)" + Q, "gen"],
      ["leader", "S (?:basbakani|sansolyesi)" + Q, "gen"],
      ["works", "S (?:hangi (?:kitaplari|eserleri|romanlari|filmleri)|(?:baska )?(?:kitaplari|eserleri|romanlari|filmleri)) ?(?:yazdi|yazmis|var|vardir|neler|nelerdir|ne|hangileri)?", "gen"],
    ]),
  de: () =>
    rules([
      ["capitalOf", "(?:von )?welche[mns]? land(?:es)? (?:ist|hat) S (?:die |als )?hauptstadt"],
      ["capitalOf", "S ist (?:die )?hauptstadt (?:von welchem|welches|welchen) land(?:es)?"],
      ["capital", "(?:was ist |wie heisst |welche stadt ist |nenne |nenn mir )?(?:die )?hauptstadt (?:von|vom|der|des|in) S"],
      ["people", "wie ?viele? (?:einwohner|menschen|leute) (?:hat|leben in|wohnen in|gibt es in) S"],
      ["people", "(?:was ist |wie gross ist |wie hoch ist )?(?:die )?(?:einwohnerzahl|bevolkerung|bevolkerungszahl) (?:von|der|des|in) S"],
      ["money", "(?:was ist |wie heisst |welche ist )?(?:die )?wahrung (?:von|in|der|des) S"],
      ["money", "welche wahrung (?:hat man in|hat|benutzt|nutzt|gibt es in|gilt in|verwendet|verwendet man in|benutzt man in|nutzt man in) S"],
      ["money", "(?:womit|mit welcher wahrung|mit was|mit welchem geld|wie) (?:bezahlt|zahlt|bezahle ich|zahle ich) (?:man )?in S"],
      ["speaks", "welche sprachen? (?:spricht man|werden|wird|sprechen die (?:menschen|leute)|spricht) in S(?: gesprochen)?"],
      ["speaks", "(?:was ist |welche ist )?(?:die )?(?:amtssprachen?|landessprache) (?:von|in|der|des) S"],
      ["continent", "(?:auf|in) welchem (?:kontinent|erdteil) (?:liegt|ist|befindet sich) S"],
      ["continent", "zu welchem (?:kontinent|erdteil) gehort S"],
      ["area", "wie gross ist (?:die )?flache (?:von|der|des) S"],
      ["area", "(?:was ist )?(?:die )?flache (?:von|der|des) S"],
      ["borders", "welche (?:lander|staaten|nachbarlander) (?:grenzen|liegen) an S"],
      ["borders", "(?:was sind |welche sind |nenne )?(?:die )?(?:nachbarlander|nachbarn|nachbarstaaten) (?:von|der|des) S"],
      ["borders", "(?:an )?welche (?:lander|nachbarlander|nachbarn|staaten) (?:grenzt|hat) S"],
      ["symbolOf", "welches (?:chemische )?element hat (?:das )?(?:chemische )?(?:zeichen|symbol|kurzel) S"],
      ["symbolOf", "(?:fur )?welches element (?:steht|ist) S"],
      ["symbol", "(?:was ist |wie lautet |wie heisst |welches ist )?(?:das )?(?:chemische[sr]? )?(?:zeichen|symbol|elementsymbol|kurzel) (?:fur|von|vom) S"],
      ["atomic", "(?:was ist |welche )?(?:die )?ordnungszahl (?:von|hat) S"],
      ["author", "wer (?:hat|schrieb|verfasste) S(?: geschrieben| verfasst)?"],
      ["author", "(?:wer ist |wer war )?(?:der |die )?(?:autor|autorin|verfasser|dichter) (?:von|des|der) S"],
      ["author", "von wem (?:ist|stammt|wurde) S(?: geschrieben)?"],
      ["painter", "wer (?:hat|malte|schuf|zeichnete) S(?: gemalt| geschaffen| gezeichnet| gebaut| entworfen)?"],
      ["director", "wer (?:hat|drehte) S (?:gedreht|inszeniert)"],
      ["director", "(?:wer ist |wer war |wer fuhrte )?(?:der |die )?(?:regisseur|regisseurin|regie) (?:von|bei|des|in) S"],
      ["performer", "(?:wer|welche band|welcher sanger|welche sangerin) (?:sang|singt|hat) S(?: gesungen)?"],
      ["performer", "von wem ist (?:das lied|der song) S"],
      ["composer", "wer (?:hat|komponierte) S(?: komponiert)?"],
      ["inventor", "wer (?:hat|erfand|entdeckte) S(?: erfunden| entdeckt| entwickelt)?"],
      ["inventor", "(?:wer ist |wer war )?(?:der |die )?(?:erfinder|erfinderin|entdecker) (?:von|des|der) S"],
      ["founder", "wer (?:hat|grundete) S(?: gegrundet)?"],
      ["founder", "(?:wer ist |wer war |wer sind )?(?:der |die )?(?:grunder) (?:von|des|der) S"],
      ["invented", "(?:wann|in welchem jahr) wurde S (?:erfunden|entdeckt)"],
      ["born", "(?:wann|in welchem jahr) (?:wurde|ist|war) S geboren"],
      ["born", "(?:wann (?:hat|ist) )?(?:der |das )?(?:geburtstag|geburtsdatum) (?:von|hat) S"],
      ["bornIn", "(?:wo|in welcher stadt|in welchem land) (?:wurde|ist|war) S geboren"],
      ["bornIn", "(?:woher|aus welchem land) (?:kommt|kam|stammt|stammte) S"],
      ["died", "(?:wann|in welchem jahr) (?:ist|starb|verstarb) S(?: gestorben| verstorben)?"],
      ["diedIn", "(?:wo|in welcher stadt) (?:ist|starb) S(?: gestorben)?"],
      ["age", "wie alt (?:ist|war|wurde) S"],
      ["spouse", "mit wem (?:ist|war) S verheiratet"],
      ["height", "wie (?:hoch|gross) ist S"],
      ["height", "(?:was ist |wie gross ist )?(?:die )?hohe (?:von|des|der) S"],
      ["length", "wie lang ist S"],
      ["length", "(?:was ist )?(?:die )?lange (?:von|des|der) S"],
      ["depth", "wie tief ist S"],
      ["speed", "wie schnell (?:ist|lauft|rennt|fliegt|fahrt|kann|schwimmt) S(?: laufen| rennen| fliegen| werden)?"],
      ["weight", "wie (?:schwer|viel) (?:ist|wird|wiegt) S(?: schwer)?"],
      ["country", "(?:wo|in welchem land) (?:liegt|ist|steht|befindet sich) S"],
      ["founded", "(?:wann|in welchem jahr) wurde S (?:gegrundet|gebaut|errichtet|erbaut)"],
      ["published", "(?:wann|in welchem jahr) (?:kam|erschien|wurde|ist) S(?: heraus| erschienen| veroffentlicht| raus| geschrieben)?"],
      ["leader", "(?:wer ist )?(?:der |die )?(?:bundeskanzler|bundeskanzlerin|kanzler|premierminister|premierministerin|ministerprasident|ministerprasidentin) (?:von|in|der|des) S"],
      ["president", "(?:wer ist )?(?:der |die )?(?:prasident|prasidentin|bundesprasident|staatsoberhaupt|konig|konigin) (?:von|in|der|des) S"],
      ["works", "welche (?:anderen )?(?:bucher|romane|werke|filme) (?:hat|schrieb) S(?: noch)?(?: geschrieben| gedreht)?"],
    ]),
  en: () =>
    rules([
      ["capitalOf", "S is (?:the )?capital of (?:which|what) country"],
      ["capitalOf", "(?:which|what) country(?:s| has| is)? S (?:the |as its |its )?(?:capital|capital of)"],
      ["capitalOf", "(?:which|what) country has S as (?:its |the )?capital"],
      ["capital", "(?:what is |what city is |which city is |name )?(?:the )?capital (?:city )?(?:of|in) S"],
      ["people", "how many people (?:live|are|are there|are living) in S"],
      ["people", "(?:what is |how big is |how large is )?(?:the )?population (?:of|in) S"],
      ["money", "(?:what is |what )?(?:the )?(?:currency|money) (?:of|in|do they use in|does|is used in|do people use in|do you use in|do you need in) S(?: use| have)?"],
      ["money", "how do (?:you|they) pay in S"],
      ["speaks", "(?:what|which) (?:language|languages) (?:do they speak in|is spoken in|are spoken in|do people speak in|does|do) S(?: speak)?"],
      ["speaks", "(?:what is |what are )?(?:the )?(?:official |main )?languages? (?:of|in|spoken in) S"],
      ["continent", "(?:which|what|on which|on what|in which|in what) continent (?:is|does) S(?: in| on| located in| located on| belong to| part of| located)?"],
      ["continent", "S is (?:in|on) (?:which|what) continent"],
      ["area", "(?:what is |how big is |how large is )?(?:the )?(?:surface |land |total )?area of S"],
      ["borders", "(?:which|what) countries (?:border|share a border with|are next to|surround|are neighbou?rs of|neighbou?r) S"],
      ["borders", "(?:which|what) countries does S (?:border|share a border with|share borders with)"],
      ["borders", "(?:what are |name |who are )?(?:the )?neighbou?rs of S"],
      ["symbolOf", "(?:which|what) (?:chemical )?element (?:has the (?:chemical )?symbol|is|has symbol) S"],
      ["symbol", "(?:what is )?(?:the )?(?:chemical |atomic )?symbol (?:for|of) S"],
      ["atomic", "(?:what is )?(?:the )?atomic number (?:for|of) S"],
      ["author", "who (?:wrote|authored|has written|is the author of|was the author of) S"],
      ["author", "(?:the )?author of S"],
      ["painter", "who (?:painted|drew|sculpted|made|created|designed|built) S"],
      ["director", "who (?:directed|is the director of|was the director of) S"],
      ["performer", "(?:who|which band|what band|which singer|which artist) (?:sang|sings|performed|performs|recorded) S"],
      ["composer", "who (?:composed|is the composer of) S"],
      ["inventor", "who (?:invented|discovered|developed|came up with|is the inventor of|was the inventor of|first discovered) S"],
      ["founder", "who (?:founded|started|established|is the founder of|are the founders of|co founded) S"],
      ["invented", "(?:when|in what year|what year|in which year) was S (?:invented|discovered)"],
      ["born", "(?:when|in what year|what year|in which year|on what date) (?:was|is) S born(?: in)?"],
      ["born", "(?:when|what) is S(?: s)? (?:birthday|date of birth)"],
      ["bornIn", "(?:where|in what city|in which city|in which country|what country|in what country|which country) (?:was|is) S (?:born|from)(?: in)?"],
      ["bornIn", "where (?:does|did) S come from"],
      ["died", "(?:when|in what year|what year|in which year) did S (?:die|pass away)(?: in)?"],
      ["diedIn", "where did S (?:die|pass away)"],
      ["age", "how old (?:is|was) S"],
      ["spouse", "who (?:is|was) S married to"],
      ["height", "how (?:tall|high) is S"],
      ["height", "(?:what is )?(?:the )?(?:height|elevation) of S"],
      ["length", "how long is S"],
      ["length", "(?:what is )?(?:the )?length of S"],
      ["depth", "how deep is S"],
      ["speed", "how fast (?:is|can|does|are|do) S(?: run| go| fly| swim| travel| move)?"],
      ["weight", "how (?:heavy (?:is|are)|much (?:does|do)) S(?: weigh)?"],
      ["country", "(?:where|in what country|in which country|which country|what country) (?:is|are) S(?: located| in| located in)?"],
      ["founded", "(?:when|in what year|what year|in which year) was S (?:founded|established|built|created|completed)"],
      ["published", "(?:when|in what year|what year|in which year) (?:was|did) S (?:released|published|written|come out|first published)"],
      ["leader", "(?:who is )?(?:the )?(?:current )?(?:prime minister|chancellor) of S"],
      ["president", "(?:who is )?(?:the )?(?:current )?(?:president|king|queen|monarch|head of state) of S"],
      ["works", "(?:what|which) (?:other )?(?:books|novels|works|films|movies) (?:did|has) S (?:write|written|make|direct)"],
    ]),
};
const made: Partial<Record<Lang, Rule[]>> = {};

const LEAD: Record<Lang, RegExp> = {
  tr: /^(?:peki|acaba|velmor|jarvis|bana|soyle|sence|ya|simdi|hey|efendim|lutfen)$/,
  de: /^(?:und|also|sag|sagen|sie|mal|mir|bitte|velmor|jarvis|hey|ok|okay|weisst|weisst du|na|aber|denn|eigentlich)$/,
  en: /^(?:and|so|please|velmor|jarvis|hey|ok|okay|well|then|now|um)$/,
};

/** Kelimeler, baştaki seslenme ve sondaki soru işareti atılmış; `t` ile `raw` aynı uzunluktadır. */
export function tokensOf(text: string, lang: Lang): { raw: string[]; w: string[] } {
  let said = text.trim().replace(/[?!.…]+\s*$/, "").replace(/[“”„"«»]/g, "");
  if (lang === "en") said = said.replace(/^(what|who|where|when|how)['’]?s\b/i, "$1 is").replace(/^(what|who|where|when|how)['’]?re\b/i, "$1 are").replace(/(\p{L})['’]s\b/gu, "$1 s").replace(/^(?:can you |could you |do you know |tell me |please )+(?=(?:what|who|where|when|how|why|which)\b)/i, "").replace(/^(what) (?:was|were|are)\b/i, "$1 is");
  if (lang === "de") said = said.replace(/^(?:kannst du mir sagen|weißt du|sag mir|sagen sie mir)[, ]+/i, "");
  if (lang === "en") said = said.replace(/\bworld war (one|two)\b/i, (_, n) => `World War ${n.toLowerCase() === "one" ? 1 : 2}`);
  // "Yaklaşık kaç", "roughly": sorulanı değiştirmez.
  let raw = said.split(/\s+/).map((x) => x.replace(/^[,;:(]+|[,;:)…]+$/g, "")).filter((x) => fold(x) && !/^(?:yaklasik|kabaca|roughly|approximately|ungefahr|circa)$/.test(fold(x)));
  while (raw.length > 1 && LEAD[lang].test(fold(raw[0]!))) raw = raw.slice(1);
  while (raw.length > 1 && /^(?:acaba|biliyor|musun|lutfen|bitte|please|velmor|jarvis|efendim|eigentlich|denn|genau|exactly|sir|diye|merak|ettim)$/.test(fold(raw.at(-1)!))) raw = raw.slice(0, -1);
  return { raw, w: raw.map((x) => fold(x).replace(/'/g, "")) };
}

/** Ek almış Türkçe adın olası yalın halleri; en olası olan önce */
export function bareNames(name: string, kase: Case): string[] {
  const at = name.search(/['’](?=\p{L}+$)/u);
  if (at > 1) return [name.slice(0, at)];
  const cut: Record<Case, RegExp[]> = {
    gen: [/(?<=[aeıioöuü])n[ıiuü]n$/iu, /[ıiuü]n$/iu],
    acc: [/(?<=[aeıioöuü])y[ıiuü]$/iu, /(?<=[^aeıioöuü])[ıiuü]$/iu, /(?<=[ıiuü])n[ıiuü]$/iu],
    loc: [/[dt][ae]$/iu, /l[ıiuü]l[ae]r$/iu],
    abl: [/[dt][ae]n$/iu],
    dat: [/y?[ae]$/iu],
    "": [],
  };
  const list = cut[kase].filter((re) => re.test(name)).map((re) => name.replace(re, "")).filter((x) => x.length >= 2);
  // "kitabının" → "kitabı"; "Kızılırmak'ın" yumuşaması: "Kızılırmağın" → "Kızılırmak"
  const hard = list.flatMap((x) => (/ğ$/i.test(x) ? [x.replace(/ğ$/i, "k")] : []));
  return [...new Set([...hard, ...list, name])];
}

/** Soru sözleri ve zamirler konu değildir. */
const NOT_A_SUBJECT: Record<Lang, RegExp> = {
  tr: /\b(?:ben|benim|sen|senin|sizin|bizim|bu|su|o|bunun|onun|bunlar|bugun|yarin|dun|jarvis|velmor|kac|hangi|kim|ne|en|ilk)\b|\w+(?:imin|umun|iniz|unuz)$/,
  de: /\b(?:ich|du|sie|er|es|wir|ihr|mein\w*|dein\w*|heute|morgen|was|wer|welche\w*|erste|erster|ersten|ihn|ihm|das hier)\b|^(?:der|die|das|den)$/,
  en: /\b(?:i|you|he|she|it|we|they|my|your|his|her|their|today|tomorrow|what|who|which|first|this|that|him|them)\b/,
};

const PARTICIPLE = /(?:geschrieben|gemalt|entdeckt|erfunden|gegrundet|komponiert|gesungen|gedreht|gewonnen|gebaut|entwickelt|verfasst|veroffentlicht|gestorben|verstorben|geboren|erschienen|entworfen|geschaffen|gezeichnet|inszeniert|untergegangen|gefallen|unterzeichnet)$/;

/** Soruda ne sorulduğu; tanınmayan söz boş liste döner. Belirsiz soruda ("wer hat X …") birden çok olasılık olabilir. */
export function wantedOf(text: string, lang: Lang): Wanted[] {
  const { raw, w } = tokensOf(text, lang);
  if (w.length < 2 || w.length > 14) return [];
  const t = w.join(" ");
  const out: Wanted[] = [];
  for (const [rel, re, kase] of (made[lang] ??= RULES[lang]())) {
    const s = re.exec(t)?.groups?.s;
    if (!s || s.split(" ").length > 7) continue;
    if (NOT_A_SUBJECT[lang].test(s) && !/^(?:it|the wall|1984)$/.test(s)) continue;
    // "Wer hat das Licht angemacht" bir bilgi sorusu değildir.
    if (lang === "de" && /^wer hat /.test(t) && !PARTICIPLE.test(t)) continue;
    // "Wer hat Amerika entdeckt": fiil sonda kalmışsa bu kural değildir.
    if (lang === "de" && PARTICIPLE.test(s)) continue;
    const at = ` ${t} `.indexOf(` ${s} `);
    const from = t.slice(0, at).split(" ").filter(Boolean).length;
    let name = raw.slice(from, from + s.split(" ").length).join(" ");
    if (lang !== "tr") name = name.replace(/^(?:the|der|die|das|den|dem|des) (?=\S)/i, "").replace(/ s$/, "");
    const names = lang === "tr" ? bareNames(name, kase!) : [name];
    if (!out.some((x) => x.rel === rel)) out.push({ rel, names });
  }
  return out;
}
