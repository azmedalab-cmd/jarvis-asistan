import { SITES } from "./actions";
import { SPOKEN_APPS } from "./hear";
import { common, fits, isWord, lexicon, type Stem } from "./lexicon";
import { fold, shorthand } from "./text";
import type { Lang } from "./types";

/**
 * Hızlı ve hatalı YAZILAN sözü düzeltir: "nasi lgözükücek" → "nasıl gözükecek", "saatkac" → "saat kaç", "lautstärke 30 yap" → "ses 30 yap".
 * Yalnızca hiçbir şeye uymayan cümlede çalışır (`local.ts`). Olası yazılışları ucuzdan pahalıya sıralar; hangisinin bir karşılığı
 * olduğuna çağıran bakar. Doğru yazılmış söze dokunmaz: tanınan her sözün bedeli sıfırdır, değiştirilmez.
 */
export interface Repair {
  say: string;
  /** Düzeltmelerin ve tanınmadan bırakılan sözlerin toplam bedeli; tek harf hatası ~0,5 */
  cost: number;
  /** Yalnızca düzeltmelerin toplamı: bırakılan bir ad, emin olmayı azaltmaz. */
  fixed: number;
  /** En pahalı tek düzeltme */
  worst: number;
}

// ---- Harf hataları ----

/** Alman klavyesinde yan yana duran tuşlar (Türkçe harfler sadeleştirilmiş hâliyle) */
const NEXT_TO = (() => {
  const near = new Set<string>();
  const rows = ["qwertzuiopu", "asdfghjkloa", "yxcvbnm"];
  rows.forEach((row, r) =>
    [...row].forEach((a, i) => {
      for (const b of [row[i + 1], rows[r + 1]?.[i], rows[r + 1]?.[i - 1]]) if (b) near.add(a + b).add(b + a);
    }),
  );
  // Türk Q ve İngilizce klavyede "y" ile "z" yer değiştirir: "saay" → "saat"
  for (const p of ["ty", "yu", "gy", "hy", "zx", "az", "sz"]) near.add(p).add(p[1]! + p[0]!);
  return near;
})();
const SWAPS: Record<string, number> = { iu: 0.45, ae: 0.55, ou: 0.55, ei: 0.6, ao: 0.7, yz: 0.3, cs: 0.55, gy: 0.5, dt: 0.4, bp: 0.45, gk: 0.45, vw: 0.2, cj: 0.4, sz: 0.4, kq: 0.2, mn: 0.55 };
const swapCost = (a: string, b: string): number => (a === b ? 0 : Math.min(SWAPS[a < b ? a + b : b + a] ?? 1, NEXT_TO.has(a + b) ? 0.65 : 1));
const missing = (c: string): number => (/[aeiou]/.test(c) ? 0.5 : /[ghyrnl]/.test(c) ? 0.6 : 0.7);
const extra = (typed: string, i: number): number => {
  const c = typed[i]!;
  if (c === typed[i - 1]) return 0.25;
  return NEXT_TO.has(c + (typed[i - 1] ?? "")) || NEXT_TO.has(c + (typed[i + 1] ?? "")) ? 0.55 : 0.75;
};
/** İlk harf çoğunlukla doğrudur; orada hata daha az olasıdır. */
const FIRST = 0.25;

/** `stem` sözün başına ne kadar benziyor: `k` harfe kadar olan her baş için bedel */
function prefixCosts(typed: string, stem: string, limit: number): { at: number[]; before: number[] } | null {
  const n = typed.length;
  let older: number[] = [];
  let prev = [0];
  for (let k = 1; k <= n; k++) prev[k] = prev[k - 1]! + extra(typed, k - 1) + (k === 1 ? FIRST : 0);
  for (let i = 1; i <= stem.length; i++) {
    const s = stem[i - 1]!;
    const row = [prev[0]! + missing(s) + (i === 1 ? FIRST : 0)];
    let least = row[0]!;
    for (let k = 1; k <= n; k++) {
      const c = typed[k - 1]!;
      const sub = swapCost(c, s);
      let best = Math.min(prev[k - 1]! + sub + (sub && i === 1 && k === 1 ? FIRST : 0), prev[k]! + missing(s), row[k - 1]! + extra(typed, k - 1));
      if (i > 1 && k > 1 && c === stem[i - 2] && typed[k - 2] === s && c !== s) best = Math.min(best, older[k - 2]! + 0.45 + (i === 2 && k === 2 ? FIRST / 2 : 0));
      row[k] = best;
      least = Math.min(least, best);
    }
    if (least > limit && Math.min(...prev) > limit) return null;
    older = prev;
    prev = row;
  }
  return { at: prev, before: older };
}

const limitOf = (length: number): number => (length <= 2 ? 0.75 : length === 3 ? 0.75 : length === 4 ? 0.95 : length === 5 ? 1.2 : length <= 7 ? 1.5 : length <= 10 ? 1.9 : 2.4);

interface Pick {
  word: string;
  cost: number;
}

/** Ekteki tek hata: "kimdri" → "kimdir", "haberlrei" → "haberleri" */
function endings(rest: string): Map<string, number> {
  const out = new Map<string, number>();
  const put = (s: string, cost: number) => cost < (out.get(s) ?? 9) && out.set(s, cost);
  for (let i = 0; i < rest.length; i++) {
    if (i + 1 < rest.length && rest[i] !== rest[i + 1]) put(rest.slice(0, i) + rest[i + 1] + rest[i] + rest.slice(i + 2), 0.45);
    put(rest.slice(0, i) + rest.slice(i + 1), extra(rest, i));
    for (const c of "aeiu") if (/[aeiou]/.test(rest[i]!) && c !== rest[i]) put(rest.slice(0, i) + c + rest.slice(i + 1), swapCost(rest[i]!, c));
  }
  for (let i = 0; i <= rest.length; i++) for (const c of "aeiuolrnmdtyks") put(rest.slice(0, i) + c + rest.slice(i), missing(c));
  return out;
}

// ---- Yabancı sözler ----

/** Araya karışan Almanca ve İngilizce sözlerin Türkçesi; ek alabilirler: "lautstärkeyi" */
const FOREIGN: Record<string, string> = {
  lautstärke: "ses", volume: "ses", sound: "ses", ton: "ses", licht: "ışık", light: "ışık", helligkeit: "parlaklık", brightness: "parlaklık", wetter: "hava", weather: "hava",
  morgen: "yarın", tomorrow: "yarın", heute: "bugün", today: "bugün", gestern: "dün", yesterday: "dün", jetzt: "şimdi", now: "şimdi", abend: "akşam", regen: "yağmur", rain: "yağmur", regenschirm: "şemsiye",
  minuten: "dakika", minute: "dakika", minutes: "dakika", stunden: "saat", stunde: "saat", hours: "saat", hour: "saat", sekunden: "saniye", seconds: "saniye", uhr: "saat", uhrzeit: "saat", wecker: "alarm", timer: "sayaç", stoppuhr: "kronometre", stopwatch: "kronometre",
  musik: "müzik", music: "müzik", lied: "şarkı", song: "şarkı", nächstes: "sonraki", nächste: "sonraki", nächster: "sonraki", next: "sonraki", vorheriges: "önceki", previous: "önceki", film: "film", movie: "film", spiel: "oyun", game: "oyun", buch: "kitap", book: "kitap", essen: "yemek", rezept: "tarif",
  nachrichten: "haberler", news: "haberler", bildschirm: "ekran", screen: "ekran", monitor: "ekran", mikro: "mikrofon", mic: "mikrofon", rechner: "hesap makinesi", taschenrechner: "hesap makinesi", calculator: "hesap makinesi", einstellungen: "ayarlar", settings: "ayarlar", modus: "modu", mode: "modu",
  witz: "fıkra", joke: "fıkra", geschichte: "masal", rätsel: "bilmece", riddle: "bilmece", reminder: "hatırlatma", reminders: "hatırlatmalar", erinnerung: "hatırlatma", erinnerungen: "hatırlatmalar", notiz: "not", note: "not", geburtstag: "doğum günü", birthday: "doğum günü", datum: "tarih", date: "tarih",
  prozent: "yüzde", percent: "yüzde", rabatt: "indirim", discount: "indirim", mal: "çarpı", times: "çarpı", plus: "artı", minus: "eksi", geteilt: "bölü", hauptstadt: "başkent", capital: "başkent", langweilig: "sıkıldım", gaming: "oyun", termin: "randevu", sport: "spor", schule: "okul", hausaufgaben: "ödev", wasser: "su", müll: "çöp",
  montag: "pazartesi", dienstag: "salı", mittwoch: "çarşamba", donnerstag: "perşembe", freitag: "cuma", samstag: "cumartesi", sonntag: "pazar",
  deutschland: "Almanya", germany: "Almanya", frankreich: "Fransa", france: "Fransa", italien: "İtalya", italy: "İtalya", spanien: "İspanya", spain: "İspanya", japan: "Japonya", england: "İngiltere", türkei: "Türkiye", turkey: "Türkiye", russland: "Rusya", griechenland: "Yunanistan", österreich: "Avusturya", schweiz: "İsviçre", polen: "Polonya",
  hallo: "selam", hello: "selam", hi: "selam", danke: "teşekkürler", thanks: "teşekkürler", bitte: "lütfen", please: "lütfen", tschüss: "görüşürüz", bye: "görüşürüz",
  mein: "", meine: "", mach: "", mal2: "",
};
const FOREIGN_VERBS: Record<string, string> = {
  öffnen: "aç", öffne: "aç", aufmachen: "aç", open: "aç", an: "aç", on: "aç", anmachen: "aç", einschalten: "aç", schließen: "kapat", schließe: "kapat", zumachen: "kapat", close: "kapat", aus: "kapat", off: "kapat", ausmachen: "kapat", ausschalten: "kapat", mute: "kapat", stumm: "kapat",
  starten: "başlat", start: "başlat", play: "başlat", abspielen: "çal", stopp: "durdur", stop: "durdur", stoppen: "durdur", pause: "durdur", anhalten: "durdur", lauter: "sesi yükselt", louder: "sesi yükselt", leiser: "sesi kıs", quieter: "sesi kıs", heller: "parlaklığı artır", dunkler: "parlaklığı azalt",
  suchen: "ara", suche: "ara", search: "ara", zeigen: "göster", zeig: "göster", show: "göster", vorlesen: "oku", erinnern: "hatırlat", erinnere: "hatırlat", erinner: "hatırlat", remind: "hatırlat", löschen: "sil", delete: "sil", empfehlen: "öner", empfiehl: "öner", recommend: "öner", erzähl: "anlat", tell: "anlat", arat: "ara", beenden: "bitir", beende: "bitir", stopen: "durdur",
};
/** Bütün olarak çevrilenler */
const PHRASES: [RegExp, string][] = [
  [/\bwie ?(?:viel uhr|spat)(?: ist es)?(?: su an| jetzt| saat| simdi)?\b|\bwhat time(?: is it)?\b/, "saat kaç"],
  [/\bwie geht'?s?(?: es)?(?: dir)?\b|\bhow are you\b/, "nasılsın"],
  [/\b(\d+) ?(?:prozent|percent|%) (?:rabatt|discount|off) (\d+) (\S+)(?: (?:kac|ne kadar)\w*)?/, "$2 $3 yüzde $1 indirim"],
  [/\b(?:erinner\w*|remind) (?:mich|me)(?: an| to| in)?\b/, "hatırlat"],
  [/\bwas ist (?:auf )?(?:mein\w* )?(?:screen|bildschirm)\w*\b.*|\bwhat'?s on my screen\b.*/, "ekranımda ne var"],
  [/\b(?:hauptstadt von|capital of) (\S+)(?: (?:ne|neresi|nedir))?/, "$1 başkenti ne"],
  [/\bguten morgen\b|\bgood morning\b/, "günaydın"],
  [/\bgute nacht\b|\bgood night\b/, "iyi geceler"],
  // "Öffnen yap", "mute yap": yabancı fiile eklenen yardımcı fiil
  [/\b(offnen|offne|open|aufmachen|zumachen|schliessen|close|starten|start|stop\w*|pause|mute|stumm|aus|off|an|on|play|lauter|leiser|heller|dunkler|suchen|search|loschen|delete)(?:'?[iu])? (?:yap|et|eder|yapar)(?: ?m[iu]s[iu]n)?\b/, "$1"],
];

/** Almanca ya da İngilizce konuşulurken düzeltilecek sözler: o dilde anlaşılan isteklerin sözcükleri */
const OWN: Record<"de" | "en", string> = {
  de: "wie spät ist es wieviel uhr viel welcher tag heute morgen übermorgen gestern wird das wetter wettervorhersage regnet regen regnen sonne sonnenaufgang sonnenuntergang wann geht die unter auf nachrichten neuigkeiten öffne schließe starte beende suche nach stell stelle einen eine ein den der dem timer wecker auf für in minuten minute stunden stunde sekunden erinnere mich an lautstärke lauter leiser ton stumm musik lied nächstes nächste vorheriges pausiere spiele stopp weiter computer herunter neu sperre fahre bildschirm helligkeit dunkler heller merk dir merke dass ich wohne wer was wo ist war sind bist du kannst kannst danke hallo guten gute abend nacht geht dir hauptstadt von wieviele viele einwohner hat hoch erzähl erzähle mir witz mal plus minus geteilt durch und oder mit zu im am um bitte modus aktiviere rechner sprich deutsch englisch türkisch lang kurz sieht aus",
  en: "what time is it which day today tomorrow yesterday weather forecast will rain raining sunrise sunset when does the sun set rise news headlines open close start quit launch search for on set a an timer alarm to in minutes minute hours hour seconds remind me volume louder quieter mute unmute up down turn music song next previous track pause play resume stop computer restart shut lock screen brightness dim remember that the i live who are you how can do thanks thank hello good morning evening night capital of population tall high tell joke times plus minus divided by and or with at please mode activate calculator speak english german turkish much many many was were",
};

// ---- Aday sözler ----

const PLAIN_SITES = Object.keys(SITES);
/** Kısaca yazılan adlar */
const NICK: Record<string, string> = { yt: "YouTube", yutup: "YouTube", yutub: "YouTube", youtub: "YouTube", notepad: "Not Defteri", notpad: "Not Defteri", gugle: "Google", dc: "Discord", insta: "Instagram", wp: "WhatsApp", spoti: "Spotify", vsc: "Visual Studio Code", gugıl: "Google", krom: "Chrome", google: "Google", wikipedia: "Vikipedi", wiki: "Vikipedi" };
const nameStem = (spell: string): Stem => ({ spell, key: fold(spell).replace(/[^\p{L}\p{N}]/gu, ""), end: "noun", wish: true });

const FOREIGN_STEMS: Stem[] = [
  ...Object.entries(FOREIGN).map(([k, spell]): Stem => ({ spell, key: fold(k.replace(/\d/, "")), end: "noun", wish: true })),
  ...Object.entries(FOREIGN_VERBS).map(([k, spell]): Stem => ({ spell, key: fold(k), end: "none", wish: true })),
];
const NAMES: Stem[] = [...new Set([...SPOKEN_APPS, ...PLAIN_SITES.filter((s) => !SPOKEN_APPS.some((a) => fold(a) === s))])].map(nameStem);
const NICKS: Stem[] = Object.entries(NICK).map(([k, spell]) => ({ ...nameStem(spell), key: fold(k) }));
const ownStems = (lang: "de" | "en"): Stem[] => [...new Set(OWN[lang].split(" "))].map((spell) => ({ spell, key: fold(spell), end: "none", wish: true }));

/** Cümleyi oluşturabilecek sözler: sözlük, uygulama ve mod adları. `names`: bu kullanıcıya özgü adlar */
const letters = (w: string): number => [...w].reduce((m, c) => m | (1 << (c.charCodeAt(0) - 97)), 0);
const bits = (m: number): number => {
  let n = 0;
  for (; m; m &= m - 1) n++;
  return n;
};

/** Ünlü uyumu yalnızca düzeltilen ekte aranır: "modnu" → "modunu", "modanu" değil. */
function harmony(s: Stem, rest: string): number {
  const last = [...s.spell.toLocaleLowerCase("tr")].findLast((c) => "aeıioöuü".includes(c));
  const v = /[aeiu]/.exec(rest)?.[0];
  if (!last || !v) return 0;
  const want = "ae".includes(v) ? ("aıou".includes(last) ? "a" : "e") : "ouöü".includes(last) ? "u" : "i";
  return v === want ? 0 : 0.35;
}

class Speller {
  private seen = new Map<string, Pick[]>();
  private stems: Stem[];
  private exact: Map<string, Stem>;

  /** Harfleri, uzunluğu ve ilk harfi baştan hesaplanmış kökler */
  private masks: number[];

  constructor(names: string[], private lang: Lang) {
    const own = names.flatMap((n) => [n, ...n.split(/\s+/)]).filter((n) => fold(n).replace(/ /g, "").length >= 3).map(nameStem);
    this.stems = [...own, ...NAMES, ...(lang === "tr" ? lexicon() : ownStems(lang))];
    this.stems = this.stems.filter((s) => s.spell && s.key.length >= 2);
    this.masks = this.stems.map((s) => letters(s.key));
    this.exact = new Map([...(lang === "tr" ? [...FOREIGN_STEMS, ...NICKS] : []), ...own, ...NAMES].map((s) => [s.key, s]));
  }

  /** Olduğu gibi doğru */
  known(w: string): boolean {
    if (this.lang === "tr" ? isWord(w) : this.stems.some((s) => s.key === w)) return true;
    return this.stems.length > 0 && this.named(w);
  }

  private named(w: string): boolean {
    for (const s of this.exact.values()) if (!FOREIGN_STEMS.includes(s) && !NICKS.includes(s) && w.startsWith(s.key) && fits(s, w.slice(s.key.length))) return true;
    return false;
  }

  /** En yakın gerçek sözler, ucuzdan pahalıya */
  near(w: string): Pick[] {
    const old = this.seen.get(w);
    if (old) return old;
    const best = new Map<string, number>();
    const put = (word: string, cost: number) => cost < (best.get(word) ?? 9) && best.set(word, cost);
    const limit = limitOf(w.length);
    // Yabancı söz ve kısaltma: kendisi hata değildir, yalnızca çevrilir.
    if (this.lang === "tr") {
      for (const s of FOREIGN_STEMS) {
        if (w.startsWith(s.key) && (w === s.key || (s.key.length >= 4 && fits(s, w.slice(s.key.length))))) put(join(s, w.slice(s.key.length)), 0.2);
        else if (s.key.length >= 6 && Math.abs(s.key.length - w.length) <= 2) {
          const c = prefixCosts(w, s.key, limit)?.at[w.length];
          if (c !== undefined && c <= limit) put(join(s, ""), c + 0.3);
        }
      }
      for (const s of NICKS) if (w.startsWith(s.key) && fits(s, w.slice(s.key.length))) put(join(s, w.slice(s.key.length)), 0.2);
    }
    const short = shorthand(w);
    if (this.lang === "tr" && short) put(short, 0.15);
    // Ünlüleri atılmış söz: "trh" → "tarih", "yrn" → "yarın"
    if (this.lang === "tr" && w.length >= 3 && !/[aeiou]/.test(w)) for (const x of common()) if (x.length <= w.length + 3 && x.replace(/[aeiou]/g, "") === w) put(lexicon().find((s) => s.key === x)!.spell, 0.4);
    const mask = letters(w);
    const strange = Math.ceil(limit / 0.6);
    for (let n = 0; n < this.stems.length; n++) {
      const s = this.stems[n]!;
      // Kök, sözden çok uzunsa ya da hiç benzemiyorsa hesaplanmaz.
      if (s.key.length > w.length + 2 || bits(this.masks[n]! & ~mask) > strange) continue;
      if (s.key[0] !== w[0] && s.key[0] !== w[1] && s.key[1] !== w[0] && !NEXT_TO.has(s.key[0]! + w[0]!)) continue;
      const costs = prefixCosts(w, s.key, limit);
      if (!costs) continue;
      const rank = common().has(s.key) && s.end === "none" ? 0 : s.wish ? 0.1 : 0.3;
      for (let k = Math.max(1, s.key.length - 2); k <= w.length; k++) {
        const cost = costs.at[k]!;
        const rest = w.slice(k);
        // Kökün son harfi ile ekin ilk harfi yer değiştirmiş: "baskenit" → "baskent-i"
        if (rest && s.key.length >= 4 && w[k] === s.key.at(-1) && w[k - 1] !== w[k] && costs.before[k - 1]! < 0.01 && fits(s, w[k - 1]! + w.slice(k + 1))) put(join(s, w[k - 1]! + w.slice(k + 1)), 0.45 + rank);
        // Kısa kök, bozuk hâliyle her sözün başına benzer.
        if (cost > limit || (rest && cost > 0 && s.key.length < 3 && k < 2)) continue;
        if (fits(s, rest)) put(join(s, rest), cost + rank + (rest && cost ? 0.1 : 0));
        else if (cost === 0 && rest && s.key.length >= (rest.length > 1 ? 3 : 4) - (s.end === "verb" ? (rest.length > 1 ? 1 : 2) : 0) && s.end !== "none") for (const [r, c] of endings(rest)) if (fits(s, r)) put(join(s, r), c + rank + 0.05 + harmony(s, r));
      }
    }
    const list = [...best].map(([word, cost]) => ({ word, cost })).filter((x) => x.cost <= limit + 0.2 && fold(x.word) !== w).sort((a, b) => a.cost - b.cost).slice(0, 6);
    if (this.seen.size > 3000) this.seen.clear();
    this.seen.set(w, list);
    return list;
  }
}

/** Kök ile eki birleştirir; çevrilen sözün sonu değişmiş olabilir: "lautstärke-yi" → "ses-i" */
function join(s: Stem, rest: string): string {
  if (!rest || !s.spell) return s.spell;
  const last = fold(s.spell).at(-1)!;
  const soft = /[aeiou]/.test(last);
  let r = rest;
  if (!soft && /^[yn][aeiu]/.test(r)) r = r.slice(1);
  if (soft && /^[aeiu]/.test(r)) r = `y${r}`;
  const stem = /k$/.test(s.spell) && /^[aeiu]/.test(r) && s.spell.length > 3 ? `${s.spell.slice(0, -1)}ğ` : s.spell;
  return /^\p{Lu}/u.test(s.spell) ? `${s.spell}'${r}` : stem + r;
}

// ---- Cümle ----

interface Token {
  /** Yazıldığı gibi */
  raw: string;
  key: string;
  /** Kesme işaretinden sonraki ek */
  tail: string;
}
interface Path {
  words: string[];
  cost: number;
  fixed: number;
  worst: number;
}

const JOIN = 0.35;
const SHIFT = 0.4;
const SPLIT = 0.4;
/** Tanınmayan sözü olduğu gibi bırakmanın bedeli: konu ya da özel ad olabilir. */
const UNKNOWN = 1.1;
const WIDTH = 14;

/** Sözlük ve bulunan yakınlıklar, adlar değişmedikçe saklanır. */
let last: { key: string; speller: Speller } | undefined;

/** `names`: kullanıcının uygulamaları, modları, kişileri. Sözün kendisi listede yoktur. */
export function repairs(text: string, names: string[], lang: Lang = "tr", most = 10): Repair[] {
  const plain = text.trim().replace(/[!?…]+/g, " ").replace(/(\p{L})[.,;:]+(?=\s|$)/gu, "$1").replace(/(\d)(?=[\p{L}]{2})/gu, "$1 ").replace(/(\p{L}{3})(?=\d)/gu, "$1 ").trim();
  const key = `${lang}|${names.join("|")}`;
  if (last?.key !== key) last = { key, speller: new Speller(names, lang) };
  const { speller } = last;
  const list = decode(plain, speller, most, 0);
  if (plain.replace(/\s+/g, " ") !== text.trim().replace(/[.!?…]+$/, "")) list.push({ say: plain, cost: 0.1, fixed: 0.1, worst: 0.1 });
  if (lang === "tr") {
    let t = fold(plain);
    let hit = 0;
    for (const [re, to] of PHRASES) if (re.test(t)) (t = t.replace(re, to).trim()), hit++;
    if (hit) list.push({ say: t, cost: 0.2 * hit, fixed: 0.2 * hit, worst: 0.2 }, ...decode(t, speller, most, 0.2 * hit));
  }
  const seen = new Set([fold(text)]);
  return list
    .sort((a, b) => a.cost - b.cost)
    .filter((r) => !seen.has(fold(r.say)) && seen.add(fold(r.say)))
    .slice(0, most);
}

function decode(text: string, speller: Speller, most: number, start: number): Repair[] {
  const tokens: Token[] = text.split(/\s+/).filter(Boolean).map((raw) => {
    const [head = "", ...tail] = raw.split(/['’]/);
    return { raw, key: fold(head), tail: tail.join("") };
  });
  const n = tokens.length;
  if (!n || n > 14) return [];
  const fixed = tokens.map((x) => /\d/.test(x.raw) || x.raw.includes(".") || x.raw.includes("/") || !x.key || /[^a-z]/.test(x.key));
  const known = tokens.map((x, i) => fixed[i] || speller.known(x.key));
  const best: Path[][] = Array.from({ length: n + 1 }, () => []);
  best[0] = [{ words: [], cost: start, fixed: start, worst: 0 }];
  const add = (at: number, from: Path, words: string[], cost: number) => best[at]!.push({ words: [...from.words, ...words.filter(Boolean)], cost: from.cost + cost, fixed: from.fixed + cost, worst: Math.max(from.worst, cost) });
  /** Sözün kendisi ya da en yakınları */
  const options = (w: string, count = 3): Pick[] => (w.length >= 2 && speller.known(w) ? [{ word: w, cost: 0 }] : w.length >= 2 ? speller.near(w).slice(0, count) : []);
  for (let i = 0; i < n; i++) {
    const paths = best[i]!.sort((a, b) => a.cost - b.cost).slice(0, WIDTH);
    const a = tokens[i]!;
    const b = tokens[i + 1];
    const singles = known[i] ? [] : speller.near(a.key);
    // Hiçbir söze pek benzemeyen, büyük olasılıkla bir konu ya da özel addır: "mona lisa"
    const odd = Math.max(0.4, UNKNOWN - Math.max(0, (singles[0]?.cost ?? 2) - 0.6) * 2);
    const keep = known[i] ? 0 : a.key.length <= 2 ? 0.7 : /^\p{Lu}/u.test(a.raw) && i > 0 ? Math.min(0.5, odd) : odd;
    const splits = known[i] || a.key.length < 4 || a.tail ? [] : splitUp(a.key, options, (w) => speller.known(w));
    const joined = b && !fixed[i] && !fixed[i + 1] && !a.tail && !(known[i] && known[i + 1]) ? options(a.key + b.key) : [];
    const shifted: Pick[] = [];
    if (b && !fixed[i] && !fixed[i + 1] && !a.tail && !(known[i] && known[i + 1])) {
      const whole = a.key + b.key;
      for (const s of [-2, -1, 1, 2]) {
        const cut = a.key.length + s;
        if (cut < 2 || whole.length - cut < 2) continue;
        if (!speller.known(whole.slice(0, cut)) && !speller.known(whole.slice(cut))) continue;
        for (const x of options(whole.slice(0, cut), 2)) for (const y of options(whole.slice(cut), 2)) shifted.push({ word: `${x.word} ${y.word}`, cost: x.cost + y.cost + SHIFT * Math.abs(s) });
      }
    }
    for (const p of paths) {
      // Bırakılan yabancı söz "düzeltme" değildir; `worst` yalnızca değişenlere bakar.
      best[i + 1]!.push({ words: [...p.words, a.raw], cost: p.cost + keep, fixed: p.fixed, worst: p.worst });
      for (const c of singles) add(i + 1, p, [a.tail ? `${c.word.replace(/'.*$/, "")}'${a.tail}` : c.word], c.cost);
      for (const c of splits) add(i + 1, p, [c.word], c.cost);
      for (const c of joined) add(i + 2, p, [b!.tail ? `${c.word}'${b!.tail}` : c.word], c.cost + JOIN);
      for (const c of shifted) add(i + 2, p, [c.word], c.cost);
    }
  }
  return best[n]!.filter((p) => p.worst > 0).sort((a, b) => a.cost - b.cost).slice(0, most * 2).map((p) => ({ say: p.words.join(" "), cost: p.cost, fixed: p.fixed, worst: p.worst }));
}

/** Bitişik yazılmış sözler: "saatkac" → "saat kaç", "havanasilbugun" → üç söz. En fazla bir parçası bozuk olabilir. */
function splitUp(w: string, options: (w: string, count?: number) => Pick[], known: (w: string) => boolean, depth = 0): Pick[] {
  const out: Pick[] = [];
  for (let i = 2; i <= w.length - 2; i++) {
    const rest = w.slice(i);
    // Bir yarısı doğru olmayan bölme denenmez.
    const right = known(rest);
    if (!right && !known(w.slice(0, i))) continue;
    const heads = options(w.slice(0, i), 1);
    if (!heads.length) continue;
    const tails = [...options(rest, 2), ...(depth < 1 && rest.length >= 5 && !heads[0]!.cost ? splitUp(rest, options, known, depth + 1) : [])];
    for (const h of heads) for (const t of tails) if (!h.cost || !t.cost) out.push({ word: `${h.word} ${t.word}`, cost: h.cost + t.cost + SPLIT + (i === 2 || w.length - i === 2 ? 0.2 : 0) });
  }
  return out.sort((a, b) => a.cost - b.cost).slice(0, 4);
}
