import { clauses, isGreeting, wishLike } from "../core/split";
import { casual, distance, fold, plainly } from "../core/text";
import type { Lang } from "../core/types";
import type { Fetcher } from "../core/world";
import { ASIDE, ENGLISH, PLAIN_WORDS } from "./dictionary";

/** Atölye'de yazılan ya da söylenen sözün ne istediği */
export type Wish =
  | { do: "reset" | "close" | "split" | "join" | "pc" | "motor" | "present" | "stop" | "file" }
  | { do: "open" | "remove" }
  | { do: "pick"; n: number }
  /** Adı söylenen parça; adsızsa elin altındaki */
  | { do: "part"; name?: string }
  | { do: "zoom"; by: number }
  /** Yarım tur birim: `side` sağa, `up` öne */
  | { do: "turn"; side: number; up: number }
  /** `what`: aranacak şey, kullanıcının sözüyle. `fresh`: daha önce seçilen değil, başkası */
  | { do: "show"; what: string; fresh: boolean };

const RULES: [Extract<Wish, { do: string }>["do"], RegExp][] = [
  ["reset", /^(?:(?:hepsini|hepsi|her seyi|hologramlari|modelleri|ekrani) )?(?:sifirla|temizle|kaldir|sil)$/],
  ["close", /^(?:atolyeyi |ekrani )?kapat$|^atolyeden cik$/],
  ["split", /^(?:(?:bunu|modeli|motoru|hepsini) )?(?:parcala|parcalarina ayir|parcalara ayir|dagit|ayir)$/],
  ["join", /^(?:(?:bunu|modeli|motoru|hepsini|parcalari|geri) )*(?:topla|birlestir)$/],
  ["pc", /^(?:benim )?(?:bilgisayarim|laptopum)i?$|^bilgisayarimin (?:canli )?(?:modeli|durumu)$/],
  ["motor", /^ornek motor$/],
  ["present", /^(?:sunum|sunumu baslat|sunum modu|sunum yap|(?:bunu |modeli )?(?:sun|anlat|tanit))$/],
  ["stop", /^(?:dur|yeter|sus|sunumu (?:durdur|bitir|kapat))$/],
  ["file", /^(?:bilgisayardan |bir )*(?:dosya|model) (?:ac|yukle|sec)$|^dosya$/],
];
const ORDER = ["ilk", "ikinci", "ucuncu"];
const ORDER2 = ["birinci", "iki", "uc"];
/** İsteğin kendisi; aranacak şey değildir. */
const FILLER = new Set("bana bize bir tane lutfen simdi sey goster getir bul ac ara gormek istiyorum ister isterim misin goruntule cikar yukle ekrana uc boyutlu boyutta 3d hologram hologrami modeli modelini".split(" "));

/** Sözü yapılacak işe çevirir; anlamsızsa `null`. `choosing`: ekranda seçenek var, "ikinci" onu seçer. */
export function readWish(text: string, choosing = false): Wish | null {
  // Türkçe harfler aramada gerekir; komutlar harfsiz hâliyle tanınır.
  const words = text.trim().replace(/[“”"!?.,;:]+/g, " ").split(/\s+/).filter(Boolean);
  const plain = words.map(fold).filter((w) => w !== "lutfen" && w !== "bana").join(" ").replace(/ (?:goster|getir|ac)$/, (x) => (/(?:dosya|model) ac$/.test(words.map(fold).join(" ")) ? x : ""));
  if (!plain) return null;
  if (choosing) {
    const n = /^[1-3]$/.test(plain) ? Number(plain) : Math.max(ORDER.findIndex((o) => plain.startsWith(o)), ORDER2.findIndex((o) => plain.startsWith(o))) + 1;
    if (n) return { do: "pick", n };
  }
  for (const [what, rule] of RULES) if (rule.test(plain)) return { do: what } as Wish;
  const fresh = /^baska\b/.test(plain);
  const what = words.filter((w, i) => !FILLER.has(fold(w)) && !(fresh && i === 0)).join(" ").replace(/['’]\S+$/, "");
  return what ? { do: "show", what, fresh } : null;
}

/** "motoru", "uçağı", "kalbi", "arabasını", "uçakları" → "motor", "uçak", "kalp", "araba" */
function stems(word: string): string[] {
  const out = [word];
  const add = (w: string) => (w.length > 2 || ENGLISH.has(w)) && !out.includes(w) && out.push(w);
  const hard = (w: string) => w.replace(/g$/, "k").replace(/b$/, "p").replace(/d$/, "t").replace(/c$/, "c");
  for (let i = 0; i < out.length && i < 12; i++) {
    const w = out[i]!;
    // Önce uzun ek: "arabasini" → "arabasi" → "araba"
    for (const end of [/(?<=[iu])n[iu]n?$/, /(?<=[aeiou])[sy][iu]$/, /(?<=[aeiou])n[iu]n$/, /(?<=[^aeiou])[iu]n$/, /(?<=[^aeiou])[iu]$/, /l[ae]r$/]) {
      const bare = w.replace(end, "");
      if (bare === w) continue;
      add(bare);
      add(hard(bare));
      // "burnu" → "burun", "beyni" → "beyin"
      if (/[aeiou][^aeiou][nlrmz]$/.test(bare) && end.source.includes("[iu]$")) for (const v of "iu") add(bare.slice(0, -1) + v + bare.slice(-1));
    }
  }
  return out;
}

const known = (phrase: string[]): string | undefined => {
  for (const last of stems(phrase.at(-1)!)) {
    const hit = ENGLISH.get([...phrase.slice(0, -1), last].join(" "));
    if (hit) return hit;
  }
  return undefined;
};

/** Sözlükle çevirir: "kırmızı spor arabası" → "sports car", "v8 motoru" → "v8 engine". `all`: her sözün karşılığı bulundu */
export function byDictionary(what: string): { queries: string[]; all: boolean } | null {
  // Hologramın rengi yoktur; "güzel" de aranacak şeyi değiştirmez.
  const said = fold(what).split(" ");
  const w = said.filter((x) => said.length === 1 || !PLAIN_WORDS.test(x));
  if (!w.length) return null;
  // "Mavi balina" bir türdür; "mavi araba"nın rengi ise atılır.
  const whole = known(said) ?? known(w);
  if (whole) return { queries: whole.split("/"), all: true };
  const out: string[] = [];
  const missed: string[] = [];
  let head = "";
  for (let i = 0; i < w.length; ) {
    let size = Math.min(3, w.length - i);
    // "İşletim", "dağı" gibi tek başına aranmayacak sözlerin karşılığı yalnızca başka sözün yanında kullanılır.
    let hit: string | undefined;
    for (; size > 0 && !hit; size--) {
      const aside = size === 1 ? stems(w[i]!).map((x) => ASIDE.get(x)).find((x) => x !== undefined) : undefined;
      // Sıfat yerinde "mısır" ülke, sonda bitkidir.
      hit = i + size < w.length ? aside ?? known(w.slice(i, i + size)) : known(w.slice(i, i + size)) ?? aside;
    }
    if (hit !== undefined) {
      size++;
      if (hit) out.push(hit.split("/")[0]!.replace(/ planet$/, w.length > 1 ? "" : " planet"));
      head = hit;
    } else {
      size = 1;
      missed.push(w[i]!);
      out.push(w[i]!);
      head = "";
    }
    i += size;
  }
  if (missed.length === w.length) return null;
  // "v8 motoru" → "v8 engine" + "engine"
  const phrase = out.join(" ").replace(/\b(\w+) \1\b/g, "$1");
  return { queries: [phrase, ...(head && !missed.length && head.includes("/") ? [[...out.slice(0, -1), head.split("/")[1]!].join(" ")] : [])], all: !missed.length };
}

/** Kaynakta aranacak sözler, en uygunu başta. İlki bir şey bulursa kalanlara bakılmaz. */
export interface Wanted {
  queries: string[];
  /** Hiçbiri çıkmazsa "bulamadım, bunlar yakın olabilir" diye sorulacak daha genel söz */
  near?: string;
}

const upper = (x: string) => x.replace(/(^|\s)(\p{L})/gu, (_, a: string, b: string) => a + b.toLocaleUpperCase("tr"));
/** "f-16" → "f16" ve tersi: adlar iki türlü de yazılıyor. */
const joined = (q: string): string[] => {
  const one = q.replace(/\b([a-z]{1,3})[ -]?(\d+)\b/gi, "$1$2");
  const two = q.replace(/\b([a-z]{1,3})[ -]?(\d+)\b/gi, "$1 $2");
  return [one, two];
};
/** "Porsche 911 (classic)" → "Porsche 911" */
const tidy = (title: string) => title.replace(/\s*\(.*\)$/, "").slice(0, 80);

interface WikiPage {
  title: string;
  missing?: boolean;
  index?: number;
  pageprops?: object;
  langlinks?: { title: string }[];
}

/**
 * Türkçe sözün İngilizce madde adı. Önce tam o başlık, sonra başı uyan ya da yazımı yakın olan aranır. `cut`: madde, sözün
 * son kelimesi atılınca bulundu.
 */
async function byWikipedia(what: string, lang: Lang, get: Fetcher): Promise<{ title: string; cut: boolean } | null> {
  const ask = async (more: Record<string, string>) => {
    const q = new URLSearchParams({ action: "query", format: "json", formatversion: "2", redirects: "1", prop: "langlinks|pageprops", ppprop: "disambiguation", lllang: "en", lllimit: "20", origin: "*", ...more });
    const data = JSON.parse(await get(`https://${lang}.wikipedia.org/w/api.php?${q}`))?.query;
    return { pages: (Array.isArray(data?.pages) ? data.pages : []) as WikiPage[], moved: [...(data?.normalized ?? []), ...(data?.redirects ?? [])] as { from: string; to: string }[] };
  };
  const english = (p?: WikiPage) => (p && !p.missing && !p.pageprops && p.langlinks?.[0]?.title ? tidy(p.langlinks[0].title) : null);

  const text = what.replace(/['’]\p{L}+$/u, "");
  const bare = text.replace(/(?<=\p{L}{3}[ıiuü])n[ıiuü]$/iu, "").replace(/(?<=\p{L}{3}[^aeıioöuü\s])[ıiuü]$/iu, "").replace(/(?<=\p{L}{2}[aeıioöuü])y[ıiuü]$/iu, "");
  // "Satürn V roketi" maddesinin adı "Satürn V"tir.
  const short = text.includes(" ") && known([fold(text.split(" ").at(-1)!)]) ? text.split(" ").slice(0, -1).join(" ") : "";
  const titles = [...new Set([text, bare, short].filter((x) => x.length > 2).flatMap((x) => [x, upper(x)]))];
  const exact = await ask({ titles: titles.join("|") });
  for (const t of titles) {
    let at = t;
    for (const { from, to } of [...exact.moved, ...exact.moved]) if (from === at) at = to;
    const hit = english(exact.pages.find((p) => p.title === at));
    if (hit) return { title: hit, cut: !!short && fold(t) === fold(short) };
  }
  const want = fold(bare);
  const like = await ask({ generator: "prefixsearch", gpssearch: bare, gpslimit: "5", gpsprofile: "fuzzy" });
  const page = like.pages.sort((a, b) => (a.index ?? 0) - (b.index ?? 0)).find((p) => {
    const title = fold(tidy(p.title));
    return english(p) && (title === want || title.startsWith(`${want} `) || (want.length >= 5 && distance(title, want) <= (want.length > 8 ? 2 : 1)));
  });
  const title = english(page);
  return title ? { title, cut: false } : null;
}

/** "motoru", "uçağı", "Eyfel Kulesini" → "motor", "uçak", "Eyfel Kulesi". "Kedi" ve "gemi" olduğu gibi kalır. */
function nominative(what: string): string {
  const words = what.split(" ");
  const last = words.at(-1)!;
  const has = (w: string) => ENGLISH.has(fold([...words.slice(0, -1), w].join(" "))) || ENGLISH.has(fold(w));
  if (has(last)) return what;
  const bare = last.replace(/(?<=[ıiuü])n[ıiuü]n?$/iu, "").replace(/(?<=[aeıioöuü])y[ıiuü]$/iu, "");
  if (bare !== last) return [...words.slice(0, -1), bare].join(" ");
  const cut = last.replace(/(?<=[^aeıioöuü])[ıiuü]n?$/iu, "");
  const hard = cut.replace(/ğ$/, "k").replace(/b$/, "p").replace(/d$/, "t").replace(/c$/, "ç");
  const split = cut.replace(/([^aeıioöuü])([nlrmz])$/iu, (_, a: string, b: string) => a + last.at(-1)! + b);
  const found = [cut, hard, split].find((x) => x !== last && has(x));
  return found ? [...words.slice(0, -1), found].join(" ") : what;
}

/** Aranacak sözü İngilizceye çevirir: önce sözlük, sonra Vikipedi'nin İngilizce maddesi. Bulamazsa olduğu gibi bırakır. */
export async function toEnglish(what: string, lang: Lang, get: Fetcher): Promise<Wanted> {
  if (lang === "en") return { queries: [what] };
  const word = lang === "tr" ? byDictionary(what) : null;
  if (word?.all) return { queries: [...new Set(word.queries)], ...nearOf(what, word.queries) };
  // İnternet yoksa kayıtlı modeller olduğu gibi aranır.
  const wiki = await byWikipedia(what, lang, get).catch(() => null);
  const said = word?.queries ?? [];
  // "Minecraft kılıcı" için bulunan "Minecraft" maddesi kılıcı anlatmaz: önce sözün tamamı aranır.
  const queries = [...new Set([...(wiki?.cut ? [...said, wiki.title] : [wiki?.title, ...said]), what].filter((x): x is string => !!x).flatMap((q) => [q, ...joined(q)]))];
  return { queries: queries.slice(0, 5), ...nearOf(what, queries) };
}

/** "itfaiye helikopteri" bulunamazsa "helikopter" önerilir. */
function nearOf(what: string, queries: string[]): { near?: string } {
  const w = fold(what).split(" ");
  const head = w.length > 1 && known([w.at(-1)!])?.split("/")[0];
  return head && !queries.includes(head) ? { near: head } : {};
}

// ---- Konuşarak ----

/** Ekranda ne var: sözün Atölye'ye mi Velmor'a mi söylendiği buna bakılarak anlaşılır. */
export interface View {
  open: boolean;
  /** Seçenek kartları duruyor */
  choosing: boolean;
  /** Son dokunulan modelin adları: kullanıcının sözü, başlığı */
  shown: string[];
  parts: string[];
}
export const CLOSED: View = { open: false, choosing: false, shown: [], parts: [] };

const SHOW = /^(.+) (goster|getir|goruntule|cagir|gormek (?:istiyorum|isterim)|gorebilir miyim|gorelim)$/;
/** Başka işlerin de fiili olan sözler: yalnızca bilinen bir şey ya da "3D model" denince */
const FETCH = /^(.+) (ac|bul|ara|yukle|cikar|yap|olustur|ciz|indir|yansit)$/;
const SOLID = /\b(3d|3 boyutlu|uc boyutlu|hologram\w*|atolye\w*|sunum\w*)\b|\bmodel(?:i|ini|lerini)? (?:goster|getir|ac|bul|ara|yukle|cikar|gor\w*)\b/;
/** Ekranda gösterilen ama model olmayan şeyler */
const NOT_A_THING =
  /\b(haber\w*|hava\w*|saat\w*|takvim\w*|tarih\w*|sayac\w*|alarm\w*|kronometre\w*|liste\w*|not|notu\w*|notlar\w*|hafiza\w*|mod|modu\w*|modlar\w*|ayar\w*|ekran\w*|masaustu\w*|pencere\w*|video\w*|resim\w*|resmi\w*|foto\w*|film\w*|dizi\w*|sarki\w*|muzik\w*|muzig\w*|site\w*|sayfa\w*|youtube\w*|google\w*|spotify\w*|internet\w*|dosya\w*|klasor\w*|yol|yolu|harita\w*|kamera\w*|uygulama\w*|program\w*|tarif\w*|mesaj\w*|mail\w*|kur|kuru|dolar\w*|euro\w*|fiyat\w*|sonuc\w*|mac|maci|maclar\w*|skor\w*|kendini|kendi|kendin|bunu|sunu|onu|nasil\w*|neler\w*|ne|kim|bana|yapabil\w*|komut\w*|yardim\w*|ornek|sey|seyi|gun|gunu|gundem\w*|yarin\w*|bugun\w*|dun|dunku)\b/;
/** Tek başına söylenince aranacak bir şey olmayan sözler */
const CHAT = /\b(evet|hayir|tamam|olur|olmaz|peki|harika|super|guzel\w*|iyi\w*|kotu\w*|tesekkur\w*|sagol|vay|vay be|wow|jarvis|velmor|efendim|aynen|bravo|aferin|mukemmel|muhtesem|inanilmaz|devam|bitti|oldu|gorusuruz)\b/;
const PRONOUN = /^(bunu|bunun|bu|onu|onun|sunu|sunun|modeli|modelin|hologrami|hologramin|hepsini|her|seyi|geri|tekrar|yeniden|yine|bir|daha|biraz|guzelce|detayli|ayrintili|kisaca|bana|bize|lutfen|simdi|ekrandaki|ekrandakini|artik|hadi|sunum|modunda|seklinde|olarak|sirayla|tek|hakkinda)$/;

/** Anlama bir şey katmayan sözler */
const NOISE = /^(lutfen|bana|bize|jarvis|velmor|hadi|haydi|tamam|peki|ya|yaa|be|artik|simdi|bakalim|kanka|hocam|iste|sey|de|da|bi)$/;
/** Modele yapılan işlerin fiilleri; "dağıt şunu" ve "biraz büyüt şunu" sırası düzeltilir. */
const DOING = /^(goster|getir|parcala|dagit|ayir|patlat|topla|birlestir|kaldir|sil|sifirla|temizle|anlat|tanit|acikla|buyut|yaklastir|yakinlastir|kucult|ufalt|uzaklastir|cevir|dondur)$/;

function bareWords(text: string): string[] {
  const all = text.trim().replace(/[“”"!?.,;:]+/g, " ").split(/\s+/).filter((w) => fold(w));
  const kept = all.filter((w) => !NOISE.test(fold(w)));
  const at = kept.findIndex((w) => DOING.test(fold(w)));
  const after = kept.length - 1 - at;
  if (at >= 0 && after > 0 && after <= 2 && !kept.slice(at + 1).some((w) => DOING.test(fold(w)) || /^(misin|musun|istiyorum|ne|ve|sonra|gorelim)$/.test(fold(w)))) kept.push(...kept.splice(at, 1));
  return kept;
}

/** Sözden aranacak şeyi bırakır: "bana 3 boyutlu bir uçak motoru modelini" → "uçak motoru" */
const thing = (words: string[]): string =>
  words.filter((w) => !FILLER.has(fold(w)) && !/^(3|uc|boyutlu|hologram\w*|atolye\w*|hocam|kanka|canli|gercek|tane|olsun|sunum\w*|modunda|hakkinda|olarak|seklinde|ayrilmis|parcalarina|parcalara|da|de|ve|sonra|hadi|bi|su|bu|o)$/.test(fold(w))).join(" ").replace(/['’]\S+$/, "");

const same = (a: string, b: string) => {
  const [x, y] = [fold(a).split(" "), fold(b).split(" ")];
  return x.length === y.length && x.every((w, i) => w === y[i] || (i === x.length - 1 && stems(w).some((s) => stems(y[i]!).includes(s))));
};

/** Sözün Atölye'de yapılacak işleri; Atölye'yle ilgisi yoksa `null`. `sure`: sormadan yapılabilir */
export function spoken(text: string, view: View): { wishes: Wish[]; sure: boolean } | null {
  // "Beni göster" kamerayı ister, "ben" adlı bir modeli değil
  if (/^(?:(?:beni|kendimi|yuzumu) (?:bana )?(?:goster|gizle)|ayna(?:yi)? (?:ac|goster|kapat|gizle))$/.test(fold(text))) return null;
  // Masaüstünde yüzen küre, "küre" modeli değil
  if (/^(?:masaustu\w* )?(?:yuzen |kucuk )?kureyi (?:goster|ac|getir|geri getir)$/.test(fold(text))) return null;
  const whole = spokenOne(text, view);
  if (whole?.sure) return whole;
  // "Motor göster ve parçalarına ayır", "çok küçük kaldı, yaklaştır": anlaşılan parçalar yapılır. Anlaşılmayan parça başka bir
  // istekse ("müziği kapat, geri topla") hepsi Velmor'a kalır; yalnızca açıklamaysa atlanır.
  const list = clauses(text);
  if (list.length < 2) return whole;
  const wishes: Wish[] = [];
  let now = view;
  for (const part of list) {
    const one = spokenOne(part, now, true);
    if (!one) {
      if (wishLike(part) || forJarvis(part)) return whole;
      continue;
    }
    wishes.push(...one.wishes.filter((w) => JSON.stringify(w) !== JSON.stringify(wishes.at(-1))));
    const last = one.wishes.at(-1)!;
    now = { open: true, choosing: false, shown: last.do === "show" ? [last.what] : now.shown, parts: last.do === "show" ? [] : now.parts };
  }
  return wishes.length ? { wishes, sure: true } : whole;
}

/** "ayırır mısın", "temizleyebilir misin", "anlatsana", "büyütün" → yalın emir */
const POLITE = /^(göster|getir|ayır|temizle|sıfırla|anlat|büyüt|küçült|çevir|döndür|kaldır|topla|birleştir|parçala|dağıt|tanıt|açıkla|yaklaştır|uzaklaştır|kapat|sil|bul|aç)(?:(?:y?[ae]bilir|[aeıiuü]?r)|s[ae]n[ae]|[ıiuü]n(?:[ıiuü]z)?|s[ae]n[ıi]z[ae]?)?$/iu;
function polite(text: string): string {
  const tokens = text.trim().replace(/[.!?…]+$/u, "").split(/\s+/);
  if (tokens.length > 1 && /^m[ıiuü]s[ıiuü]n(?:[ıiuü]z)?$/iu.test(tokens.at(-1)!)) tokens.pop();
  const verb = POLITE.exec(tokens.at(-1)!)?.[1];
  return verb ? [...tokens.slice(0, -1), verb].join(" ") : text;
}

/** `strict`: sözün bir parçası; tek başına bir ad burada istek sayılmaz. */
function spokenOne(text: string, view: View, strict = false) {
  const loose = casual(text);
  for (const said of new Set([text, plainly(text), polite(text), loose, plainly(loose), polite(loose)])) {
    const one = single(said, view, strict);
    if (one && (one.sure || !strict)) return one;
  }
  return null;
}

/** İşin adı ve öznesi: "motoru parçalarına ayır" → "motoru" + split */
const ON_MODEL: ["split" | "join" | "present" | "remove", RegExp][] = [
  ["split", /^(.*?) ?(?:parcala|parcalarina (?:ayir|bol|ayrilsin)|parcalara (?:ayir|bol)|dagit|ayir|patlat|parcalarini (?:goster|ayir|ac)|icini (?:goster|ac|gorelim)|icinde ne var(?: gorelim)?|ic yapisini goster)$/],
  ["join", /^(.*?) ?(?:(?:geri )?(?:topla|birlestir)|parcalari (?:topla|birlestir|geri tak)|(?:parcalari )?(?:geri |yerine )(?:tak|koy|yerlestir)|eski haline getir)$/],
  ["present", /^(.*?) ?(?:sunumu(?:nu)? (?:baslat|yap)|sunum (?:yap|baslat|modu|modunu (?:ac|baslat)|modunda (?:anlat|goster|tanit))|sun|anlat|tanit|acikla)$/],
  ["remove", /^(.*?) ?(?:kaldir|sil|yok et)$/],
];

function single(text: string, view: View, strict: boolean): { wishes: Wish[]; sure: boolean } | null {
  const words = bareWords(text);
  const t = words.map(fold).join(" ");
  if (!t || words.length > 10) return null;
  const yes = (...wishes: Wish[]) => ({ wishes, sure: true });

  if (/^(?:3d )?at[oe]lye(?:yi|ye|m[iı]|sini|ekranini|modunu)?(?: ekrani(?:ni)?| modu(?:nu|na)?)?(?: (?:ac|gec|gir|git|baslat|gecelim|gidelim|acilsin))?$/.test(t)) return yes({ do: "open" });
  if (/^ornek motor(?:u|unu)?(?: (?:goster|getir|ac))?$/.test(t)) return yes({ do: "motor" });
  if (/^(?:benim )?(?:bilgisayarim|laptopum)(?:i|in (?:canli )?(?:modelini|icini|parcalarini|hologramini|3d modelini))(?: canli)? (?:goster|getir|ac)$/.test(t)) return yes({ do: "pc" });

  if (view.open) {
    const open = inside(t, view);
    if (open) return yes(open);
  }

  for (const [what, rule] of ON_MODEL) {
    const m = rule.exec(t);
    if (!m) continue;
    const rest = words.slice(0, m[1] ? m[1].split(" ").length : 0);
    const named = nominative(thing(rest.filter((w) => !PRONOUN.test(fold(w)))));
    const about = !named || view.shown.some((s) => same(s, named));
    if (view.open && about) return yes({ do: what });
    // "Birinci pistonu anlat"
    const part = view.open && what === "present" && partCalled(named, view.parts);
    if (part) return yes({ do: "part", name: part });
    // "Kalbi sunum modunda anlat", "bir motoru parçalarına ayır": önce getirilir. "Kalbi anlat" bir bilgi sorusudur.
    const solid = what === "present" ? /\bsunum/.test(t) : what === "split" && /\bparcala|\bic(?:ini| yapisini)\b/.test(t);
    if (named && solid && !NOT_A_THING.test(fold(named)) && (view.open || byDictionary(named))) return yes({ do: "show", what: named, fresh: false }, { do: what });
    return null;
  }

  const m = SHOW.exec(t) ?? FETCH.exec(t);
  if (!m) {
    // Atölye açıkken yalnızca adı: "Eyfel Kulesi", "bir kalp"
    const name = !strict && view.open && words.length <= 4 && !forJarvis(text) ? nominative(thing(words)) : "";
    if (!name || NOT_A_THING.test(fold(name)) || CHAT.test(fold(name))) return null;
    return { wishes: [{ do: "show", what: name, fresh: false }], sure: !!byDictionary(name)?.all };
  }
  const loose = SHOW.test(t);
  const solid = SOLID.test(t);
  const what = nominative(thing(words.slice(0, words.length - m[2]!.split(" ").length)));
  if (!what) return null;
  const plain = fold(what);
  // "Ekran kartı" ve "sıcak hava balonu" bir şeydir; "ekranı göster" değildir.
  const thingy = plain.includes(" ") && !!byDictionary(what)?.all;
  if (!solid && !thingy && (NOT_A_THING.test(plain) || plain.split(" ").length > 4)) return null;
  const apart: Wish[] = /\bparcalar(?:in)?a ayrilmis\b/.test(t) ? [{ do: "split" }] : [];
  const show: Wish = { do: "show", what, fresh: false };
  if (solid) return yes(show, ...apart);
  // Ekrandaki modelin bir parçası: "pistonu göster"
  const part = view.open && partCalled(what, view.parts);
  if (part) return yes({ do: "part", name: part });
  const sure = !!byDictionary(what)?.all;
  if (!loose) return view.open && sure ? yes(show, ...apart) : null;
  return { wishes: [show, ...apart], sure: sure || view.open };
}

/** Yalnızca Atölye açıkken anlamı olan sözler */
function inside(t: string, view: View): Wish | null {
  if (view.choosing) {
    const bare = t.replace(/ (?:goster|getir|sec|ac|olsun|al|istiyorum|yukle|model|modeli|olan|olani)\b/g, "").replace(/^(?:sen |o )/, "");
    const at = [/^(?:1|bir|ilk\w*|birinci\w*|soldaki\w*|en soldaki\w*)$/, /^(?:2|iki|ikinci\w*|ortadaki\w*|ortanca\w*)$/, /^(?:3|uc|ucuncu\w*|sagdaki\w*|en sagdaki\w*|son|sonuncu\w*)$/].findIndex((re) => re.test(bare));
    if (at >= 0) return { do: "pick", n: at + 1 };
    // "Üç numara", "ortadaki daha iyi duruyor"
    const first = [/^(?:(?:1|bir) numara|(?:ilk|birinci|(?:en )?soldaki))/, /^(?:(?:2|iki) numara|(?:ikinci|ortadaki|ortanca))/, /^(?:(?:3|uc) numara|(?:ucuncu|(?:en )?sagdaki|sonuncu))/].findIndex((re) => re.test(t));
    if (first >= 0 && t.split(" ").length <= 5 && !forJarvis(t)) return { do: "pick", n: first + 1 };
  }
  if (/^(?:atolyeyi |atolyeden )?(?:kapat|cik)$|^atolyeyi bitir$/.test(t)) return { do: "close" };
  if (/^(?:hepsini|hepsi|her seyi|tumunu|(?:ekrandaki )?(?:butun |tum )?(?:hologramlari|modelleri)|ekrandakileri|ekrandaki her seyi|ekrani|atolyeyi) (?:sifirla|temizle|kaldir|sil|kapat|gonder|yok et)$|^(?:sifirla|temizle|bastan baslayalim|bastan basla)$/.test(t)) return { do: "reset" };
  if (/^(?:dur|yeter|sus|(?:sunumu|anlatmayi) (?:durdur|bitir|kapat|kes|birak))$/.test(t)) return { do: "stop" };
  if (/^(?:peki )?(?:bu|su|o)(?:nun|radaki)?(?: parca(?:nin)?)?(?: adi)? (?:ne|nedir|neymis|ne ise yarar|ne ise yariyor|ne is yapar|ne yapar|ne yapiyor)$|^(?:bu|su) parcayi (?:anlat|acikla|tanit)$|^(?:su |bu )?(?:elimdeki|tuttugum|gosterdigim|dokundugum|isaret ettigim)(?: bu| su)?(?: parca| sey)? (?:ne|nedir|ne ise yar\w*|ne yap\w*)$/.test(t)) return { do: "part" };
  // "Bu motor nasıl çalışıyor (anlat)"
  const works = /^(?:bu|su|o)(?: (.+?))? nasil (?:calis\w*|isliyor|isler)(?: anlat)?$/.exec(t);
  if (works && (!works[1] || view.shown.some((s) => same(s, works[1]!)))) return { do: "present" };
  const where = /^(.+?)(?: parcasi| dedigin(?: sey)?| denen(?: sey)?)? (?:nerede|hangisi|neresi|hangi parca|ne|nedir|ne ise yar\w*|ne yap\w*|ne is yapar)(?: ki)?$/.exec(t);
  const part = where && partCalled(where[1]!, view.parts);
  if (part) return { do: "part", name: part };
  const act = t.replace(/\b(?:bunu|sunu|onu|modeli|hologrami) ?/g, "").trim();
  const zoom = /^(?:(biraz|cok|iyice) )?(?:daha )?(buyut|yaklastir|yakinlastir|kucult|ufalt|uzaklastir)$/.exec(act);
  if (zoom) {
    const by = { biraz: 1.25, cok: 2.2, iyice: 2.2 }[zoom[1] ?? ""] ?? 1.6;
    return { do: "zoom", by: /^(buyut|y)/.test(zoom[2]!) ? by : 1 / by };
  }
  const turn = /^(?:cevir )?(?:(saga|sola|yukari|asagi|arkasini|tersini|altini|ustunu) )?(?:dogru )?(?:cevir|dondur|goster|gorelim)$/.exec(act);
  if (turn && (turn[1] || !/(goster|gorelim)$/.test(act))) {
    const [side, up] = { saga: [0.5, 0], sola: [-0.5, 0], yukari: [0, -0.4], asagi: [0, 0.4], altini: [0, -0.5], ustunu: [0, 0.5] }[turn[1] ?? ""] ?? [1, 0];
    return { do: "turn", side: side!, up: up! };
  }
  return null;
}

/** "pistonu", "krank milini" → ekrandaki parçanın tam adı */
function partCalled(said: string, parts: string[]): string | undefined {
  const ORDINAL: Record<string, string> = { birinci: "1", ilk: "1", ikinci: "2", ucuncu: "3", dorduncu: "4" };
  const want = fold(said).split(" ").map((w) => ORDINAL[w] ?? w);
  const ends = (name: string[]) => want.length <= name.length && want.every((w, i) => {
    const n = name[name.length - want.length + i]!;
    return w === n || stems(w).some((s) => stems(n).includes(s));
  });
  return parts.find((p) => ends(fold(p).split(" ")));
}

/** Yazı kutusuna yazılan bu söz aranacak bir şey değil de Velmor'a bir soru ya da istek mi? */
export const forJarvis = (text: string): boolean => /\?\s*$/.test(text) || /\b(kim\w{0,3}|ne|neydi|nedir|neymis|neden|nicin|nasil\w*|kac\w{0,3}|hangi\w*|nere\w*|mi|mu|misin|musun)\b/.test(fold(text)) || wishLike(text) || isGreeting(text);
