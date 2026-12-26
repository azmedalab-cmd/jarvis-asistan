import { secret as saysSecret } from "./facts";
import type { Store } from "./store";
import { fold } from "./text";
import type { Lang, LogEntry } from "./types";

/**
 * Uzun hafıza: konuşmalar yalnızca bu cihazda, ay ay saklanır; "Nerede kalmıştık?", "Dün ne konuştuk?" ve eskiden söylenene
 * bağlı sorular buradan cevaplanır. Eski söz veridir: yalnızca alıntılanır, hiçbir zaman komut gibi çalıştırılmaz.
 * Parola, anahtar, kart ve ekrandan, panodan, takvimden okunanlar hiç yazılmaz.
 */
export interface Line {
  /** ms */
  at: number;
  who: "user" | "assistant";
  text: string;
}

type Shelf = Pick<Storage, "getItem" | "setItem" | "removeItem">;
interface Prefs {
  /** Konuşmalar saklansın mı */
  on: boolean;
  /** İlgili eski sözler yapay zekâya da gönderilsin mi */
  share: boolean;
  months: string[];
  /** Bu ana kadar olan kayıtlar alındı */
  seen: number;
  /** Kaç gün saklanır; 0 süresizdir */
  days: number;
  /** "Yeni konuşma"dan önceki son sözlerin anı: sonrası, araya sessizlik girmese de ayrı konuşmadır */
  cuts: number[];
}

/** Bir konuşma. Ayrıca yazılmaz, sözlerden çıkarılır: sözü silinen konuşmanın başlığı bir yerde kalmaz. */
export interface TalkRecord {
  /** İlk sözün anı; silerken ve açarken kullanılır */
  id: number;
  title: string;
  from: number;
  to: number;
  lines: readonly Line[];
}

const KEY = "velmor.past";
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Bu kadar sessizlikten sonrası ayrı bir konuşmadır. */
const PAUSE = HOUR / 2;
/** Bütün geçmiş en çok bu kadar harftir (tarayıcı deposunun sınırı ~5 milyon); dolunca en eski ay düşer. */
const ROOM = 1_500_000;
const LONGEST = 400;
const TITLE = 60;
const CUTS = 300;
/** En uzun saklama süresi (gün) */
const DAYS_MOST = 3650;
const cleanDays = (n: unknown) => (Number.isInteger(n) && (n as number) > 0 ? Math.min(n as number, DAYS_MOST) : 0);

const by = <T>(lang: Lang, tr: T, de: T, en: T): T => ({ tr, de, en })[lang];

// ---- Saklanmayanlar ----

const TOKEN = /\b(?:gsk_|sk-|ghp_|github_pat_|glpat-|AKIA|AIza|xox[abps]-|eyJ)[\w.-]{8,}|\b(?=[\w-]*\d)(?=[\w-]*[a-z])(?=[\w-]*[A-Z])[\w-]{20,}\b/;
const NUMBERS = /\b(?:\d{4}[ -]?){3,4}\d{1,4}\b|\b[1-9]\d{10}\b|\b[A-Z]{2}\d{2}(?: ?[\dA-Z]{4}){3,}/;
const NAMED = /\b(?:passwor[dt]\w*|passwoerter|kennwort\w*|passcode|pin ?code|pincode|geheimzahl|cvv|cvc|iban|(?:kredit|bank|ec) ?karte\w*|(?:credit|debit) card\w*|(?:kart|kimlik|pasaport|hesap) (?:no|numara)\w*|social security|sozialversicherungs\w*|ausweisnummer|api ?key|api ?schlussel|api anahtar\w*|gizli anahtar\w*|(?:dogrulama|onay|guvenlik) kodu\w*|verification code|bestatigungscode|sicherheitscode|tan nummer)\b/;
/** Bu söz geçmişe yazılmaz */
export const unfit = (text: string): boolean => saysSecret(text) || TOKEN.test(text) || NUMBERS.test(text) || NAMED.test(fold(text));

const asLine = (e: LogEntry): Line | null => {
  const at = Date.parse(e.at);
  return (e.who === "user" || e.who === "assistant") && Number.isFinite(at) ? { at, who: e.who, text: e.text.slice(0, LONGEST) } : null;
};
const monthOf = (at: number) => new Date(at).toISOString().slice(0, 7);

// ---- Kayıt ----

export class Past {
  private prefs: Prefs;
  private kept: Line[] = [];
  /** Kullanıcı bir şey sildikçe artar; yapay zekâ konuşmayı baştan başlatır, sileni hatırlamasın. */
  erased = 0;
  /** Süresi dolanlara en son ne zaman bakıldı */
  private swept = 0;

  constructor(private store: Store, private shelf: Shelf) {
    let raw: Partial<Prefs> = {};
    try {
      raw = JSON.parse(shelf.getItem(KEY) ?? "{}") ?? {};
    } catch {
      // Bozuk ayar: baştan başlanır, aylar okunabildiği kadar okunur.
    }
    // Ayar okunamasa da aylar yerindedir: son on yıla bakılır, yoksa yeni söz eskilerin üstüne yazılırdı.
    const now = new Date();
    const months = Array.isArray(raw.months) ? raw.months.filter((m) => /^\d{4}-\d\d$/.test(m))
      : Array.from({ length: 121 }, (_, i) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1 - i, 1)).toISOString().slice(0, 7)).filter((m) => shelf.getItem(`${KEY}.${m}`));
    this.prefs = { on: raw.on !== false, share: raw.share === true, months: [...new Set(months)].sort(), seen: Number(raw.seen) || 0, days: cleanDays(raw.days), cuts: Array.isArray(raw.cuts) ? raw.cuts.filter(Number.isFinite).slice(-CUTS) : [] };
    for (const m of this.prefs.months) this.kept.push(...this.read(m));
    this.kept.sort((a, b) => a.at - b.at);
    this.follow();
    this.sweep();
    store.onChange(() => {
      this.follow();
      if (Date.now() - this.swept > HOUR) this.sweep();
    });
  }

  get on(): boolean {
    return this.prefs.on;
  }
  get share(): boolean {
    return this.prefs.share;
  }
  /** Kaç gün saklanır; 0 süresizdir */
  get days(): number {
    return this.prefs.days;
  }
  get lines(): readonly Line[] {
    return this.kept;
  }

  /** Konuşmalar, en yenisi önce. `words` verilirse yalnızca bu sözlerin geçtikleri. */
  talks(lang: Lang, words = ""): TalkRecord[] {
    const keys = fold(words).split(" ").filter(Boolean);
    return talksOf(this.kept, this.prefs.cuts)
      .filter((lines) => !keys.length || keys.every((k) => lines.some((x) => fold(x.text).includes(k))))
      .map((lines) => ({ id: lines[0]!.at, title: titleOf(lines, lang), from: lines[0]!.at, to: lines.at(-1)!.at, lines }))
      .reverse();
  }

  /** Bir konuşmayı bütün sözleriyle siler; uzun hafıza da aynı kaydı okuduğu için oradan da silinir. */
  dropTalk(id: number): number {
    const lines = new Set<string>(talksOf(this.kept, this.prefs.cuts).find((x) => x[0]!.at === id)?.map((x) => `${x.at} ${x.who} ${x.text}`));
    return lines.size ? this.drop((x) => lines.has(`${x.at} ${x.who} ${x.text}`)) : 0;
  }

  /** Bu saklama süresi seçilirse hemen silinecek sözlerin sayısı; seçmeden önce sormak için */
  expiring(days: number, now = Date.now()): number {
    const most = cleanDays(days);
    return most ? this.kept.filter((x) => x.at < now - most * DAY).length : 0;
  }

  /** Süresi dolan sözleri siler. */
  sweep(now = Date.now()): void {
    this.swept = Date.now();
    if (this.prefs.days) this.drop((x) => x.at < now - this.prefs.days * DAY);
  }

  set(patch: { on?: boolean; share?: boolean; days?: number }): void {
    this.prefs = { ...this.prefs, ...patch, days: patch.days === undefined ? this.prefs.days : cleanDays(patch.days) };
    this.savePrefs();
    if (patch.days !== undefined) this.sweep();
  }

  private read(month: string): Line[] {
    try {
      const raw = JSON.parse(this.shelf.getItem(`${KEY}.${month}`) ?? "[]");
      return Array.isArray(raw) ? raw.flatMap((x) => (Array.isArray(x) && Number.isFinite(x[0]) && typeof x[2] === "string" ? [{ at: x[0], who: x[1] ? ("user" as const) : ("assistant" as const), text: x[2].slice(0, LONGEST) }] : [])) : [];
    } catch {
      return [];
    }
  }

  private savePrefs(): void {
    try {
      this.shelf.setItem(KEY, JSON.stringify(this.prefs));
    } catch {
      // Depo dolu: konuşma yine sürer, yalnızca kalıcı olmaz.
    }
  }

  private write(months: Iterable<string>): void {
    for (const m of new Set(months)) {
      const mine = this.kept.filter((x) => monthOf(x.at) === m);
      try {
        if (mine.length) this.shelf.setItem(`${KEY}.${m}`, JSON.stringify(mine.map((x) => [x.at, x.who === "user" ? 1 : 0, x.text])));
        else this.shelf.removeItem(`${KEY}.${m}`);
      } catch {
        // Depo dolu.
      }
    }
    this.prefs.months = [...new Set(this.kept.map((x) => monthOf(x.at)))].sort();
    this.savePrefs();
  }

  /** Sohbet kaydına yeni eklenenleri alır. */
  private follow(): void {
    const { log } = this.store.state;
    // Tarihi okunamayan satır atlanır.
    const last = log.reduce((most, e) => Math.max(most, Date.parse(e.at) || 0), 0);
    // "Yeni konuşma" sohbet kaydını boşaltır.
    const end = this.kept.at(-1)?.at;
    if (!log.length && end !== undefined && this.prefs.cuts.at(-1) !== end) {
      this.prefs.cuts = [...this.prefs.cuts, end].slice(-CUTS);
      this.savePrefs();
    }
    if (last <= this.prefs.seen) return;
    const from = log.findIndex((e) => Date.parse(e.at) > this.prefs.seen);
    const added: Line[] = [];
    const have = new Set(this.kept.filter((x) => x.at > this.prefs.seen).map((x) => `${x.at} ${x.who}`));
    let hush = false;
    for (const [i, e] of log.entries()) {
      const line = i >= from ? asLine(e) : null;
      if (!line) continue;
      // Gizli sözün cevabı da gizlidir: "şifrem 1234" → "1234'ü yazmadım".
      if (line.who === "user") hush = unfit(e.text);
      if (this.prefs.on && !hush && !e.secret && !unfit(e.text) && !have.has(`${line.at} ${line.who}`)) added.push(line);
    }
    this.prefs.seen = last;
    if (!added.length) return this.savePrefs();
    this.kept.push(...added);
    let size = this.kept.reduce((n, x) => n + x.text.length + 24, 0);
    const dropped: string[] = [];
    while (size > ROOM && this.prefs.months.length > 1) {
      const old = this.prefs.months.shift()!;
      dropped.push(old);
      this.kept = this.kept.filter((x) => monthOf(x.at) !== old || ((size -= x.text.length + 24), false));
    }
    this.write([...dropped, ...added.map((x) => monthOf(x.at))]);
  }

  /** Görme ve silme penceresini açar (`src/past-panel.ts`); pencere yoksa `false`. */
  open(): boolean {
    const page = globalThis as { dispatchEvent?: (e: Event) => boolean };
    return typeof CustomEvent === "function" && page.dispatchEvent?.(new CustomEvent(SHOW_PAST, { cancelable: true })) === false;
  }

  /** Siler; ekrandaki sohbet kaydının kalıcı kopyasından da çıkarır. Kaç söz silindiğini döndürür. */
  drop(which: (line: Line) => boolean): number {
    const gone = this.kept.filter(which);
    const log = this.store.state.log.filter((e) => {
      const line = asLine(e);
      return !line || !which(line);
    });
    const shown = this.store.state.log.length - log.length;
    if (gone.length) {
      const away = new Set(gone);
      this.kept = this.kept.filter((x) => !away.has(x));
      this.write(gone.map((x) => monthOf(x.at)));
    }
    if (shown) {
      this.store.state.log = log;
      this.store.save();
    }
    if (gone.length || shown) this.erased++;
    return Math.max(gone.length, shown);
  }
}

/** Sözleri konuşmalara ayırır, sırasıyla. */
function talksOf(lines: readonly Line[], cuts: readonly number[]): Line[][] {
  const ends = new Set(cuts);
  const talks: Line[][] = [];
  for (const line of lines) {
    const before = talks.at(-1)?.at(-1);
    if (before && line.at - before.at < PAUSE && !(ends.has(before.at) && line.at > before.at)) talks.at(-1)!.push(line);
    else talks.push([line]);
  }
  return talks;
}

/** Kısa başlık: konuşulan ilk konu; yalnızca selam ve komut varsa ilk söz */
export function titleOf(lines: readonly Line[], lang: Lang): string {
  const mine = lines.filter((x) => x.who === "user");
  const said = (mine.find((x) => worth(x.text, lang)) ?? mine[0] ?? lines[0])?.text.replace(/\s+/g, " ").trim().replace(/[.,;:!]+$/, "") ?? "";
  const short = said.length > TITLE ? `${said.slice(0, TITLE).replace(/\s+\S*$/, "")}…` : said;
  return short.charAt(0).toLocaleUpperCase({ tr: "tr-TR", de: "de-DE", en: "en-GB" }[lang]) + short.slice(1);
}

/** Pencere bu olayı yakalar ve durdurur. */
export const SHOW_PAST = "velmor:past";

const made = new WeakMap<Store, Past>();
/** Söz yapılmadan denenirken (`effectOf`) geçmiş okunur ama hiçbir şey yazılmaz, silinmez. */
export function rehearsePast(copy: Store, real: Store, touched: () => void): void {
  made.set(copy, Object.create(pastOf(real), { set: { value: touched }, drop: { value: () => (touched(), 0) }, dropTalk: { value: () => (touched(), 0) }, sweep: { value: () => {} }, open: { value: () => (touched(), true) } }));
}
/** Kaydın geçmişi; ilk istendiğinde açılır ve o andan sonra kaydı kendisi izler. */
export function pastOf(store: Store, shelf?: Shelf): Past {
  let past = made.get(store);
  if (!past) {
    const data = new Map<string, string>();
    const own: Shelf = shelf ?? (globalThis as { localStorage?: Storage }).localStorage ?? { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
    made.set(store, (past = new Past(store, own)));
  }
  return past;
}

// ---- Arama ----

const EMPTY: Record<Lang, RegExp> = {
  tr: /^(?:acaba|peki|ya|bana|sana|ben|sen|biz|bizim|benim|senin|misin|musun|miydim|muydum|miydi|miyim|lutfen|ne|neler|neyi|neydi|nedir|hangi\w*|kim|kimdi|kimi|nerede|nereye|nasil|neden|niye|kac|kaci|zaman|en|son|cok|daha|ve|ile|icin|gibi|ama|bir|bu|su|o|da|de|mi|mu|var|yok|hakkinda|ilgili|konusunda|konu\w*|soz|sozu|sey|seyi|seyler|demis\w*|demistim|demistin|dedim|dedin|dedi|diye|soyle\w*|anlat\w*|bahset\w*|sor\w*|hatirl\w*|efendim|velmor|jarvis|evet|hayir|tamam|simdi|sonra|once|bugun|dun|yarin|gecen|hafta|gun|biraz|artik|bile|olarak|olan|oldu|olacak|olsun|idi|ise|kadar|her|hic|bi|yani|iste|hani|galiba|sanirim|bence)$/,
  de: /^(?:der|die|das|den|dem|des|ein|eine|einen|einem|einer|und|oder|aber|ich|du|er|sie|es|wir|ihr|mir|dir|mich|dich|uns|mein\w*|dein\w*|ist|sind|war|waren|hat|habe|haben|hast|hatte\w*|was|wer|wie|wo|wann|welche\w*|warum|uber|von|vom|zu|zum|zur|mit|bei|fur|auf|an|am|im|in|aus|nicht|noch|schon|mal|denn|so|dass|gesagt|gesprochen|geredet|erzahlt|besprochen|gefragt|erinnerst|erinnere|letzte\w*|heute|gestern|morgen|woche|sir|velmor|jarvis|ja|nein|bitte|sache|thema|wollte|will)$/,
  en: /^(?:the|a|an|and|or|but|i|you|he|she|it|we|they|me|my|your|our|us|is|are|was|were|am|be|been|do|does|did|have|has|had|what|who|how|where|when|which|why|about|of|to|in|on|at|for|with|from|that|this|not|yet|so|said|say|tell|told|talk\w*|discuss\w*|mention\w*|ask\w*|remember|last|today|yesterday|tomorrow|week|sir|velmor|jarvis|yes|no|please|thing|topic|want\w*|will|would|ever|again)$/,
};
export const keywords = (text: string, lang: Lang): string[] => [...new Set(fold(text).replace(/'\w*/g, "").split(" ").filter((x) => (x.length > 2 || /^\d+$/.test(x)) && !EMPTY[lang].test(x)))];

/** Aynı sözün ekli hâlleri: "sınavım", "sınavdan"; "kitap", "kitabı" */
export function kin(a: string, b: string): boolean {
  if (a === b) return true;
  const short = Math.min(a.length, b.length);
  let p = 0;
  while (p < short && a[p] === b[p]) p++;
  if (p === 3) return short === 3 && Math.max(a.length, b.length) <= 6;
  // Uzun ortak kök yeter: "izleyecektim", "izleyeceğim"
  return p >= 4 && (p >= short - 2 || p >= 7) && p / Math.max(a.length, b.length) >= 0.5;
}

/** Bilgisayara verilen komut, selam, kısa onay: "nerede kalmıştık"ta anılmaz. */
const ORDER: Record<Lang, RegExp> = {
  tr: /\b(?:\w+[aeiu]r ?m[iu]s[iu]n(?:iz)?|ac|acar misin|kapat\w*|baslat\w*|durdur\w*|kis\w*|yukselt\w*|artir\w*|azalt\w*|sustur|kilitle\w*|oynat\w*|gec|geri al|sil|yaz|tikla|goster|kur|hatirlat\w*|calistir\w*|etkinlestir\w*|tasi|yap|ver|oku|onar|temizle|bitir)$|^(?:saat|hava|haber\w*|tarih)(?: \S+){0,2}$|^(?:bugun ayin|merhaba|selam|gunaydin|iyi (?:geceler|aksamlar|gunler)|nasilsin|naber|ne haber|tesekkur\w*|sag ?ol\w*|evet|hayir|tamam|olur|peki|dur|sus|devam)\b/,
  de: /^(?:offne|schliess\w*|starte|stopp\w*|mach\w*|spiel\w*|stell\w*|schalte|zeig\w*|erinner\w*|wie spat|wie viel uhr|wetter|hallo|guten|danke\w*|ja|nein|okay|gut)\b/,
  en: /^(?:open|close|start|stop|play|pause|turn|set|show|mute|remind|what time|weather|hello|hi|good (?:morning|evening|night)|thank\w*|yes|no|ok|okay|sure)\b/,
};
const RECALL = /\b(?:nerede kal\w*|nerde kal\w*|ne konus\w*|neler konus\w*|gecmis\w*|stehen ?geblieben|leave off|left off|where were we|talk about|besprochen)\b/;
const asking: Record<Lang, RegExp> = {
  tr: /\?\s*$|(?:^| )(?:ne|nedir|neler|neyi|neden|niye|nasil|kim|kimdir|kimin|nerede|nereye|neresi|kac|kacta|hangi|hangisi|mi|mu|misin|musun|miyim|miydi)(?: |$)/,
  de: /\?\s*$|^(?:was|wer|wie|wo|wann|warum|wieso|welche\w*|wem|wen|ist|sind|war|hat|kann\w*)\b/,
  en: /\?\s*$|^(?:what|who|how|where|when|why|which|whose|is|are|was|did|does|do|can|could)\b/,
};
export const isAsking = (text: string, lang: Lang): boolean => asking[lang].test(text.trim()) || asking[lang].test(fold(text));
/** Anılmaya değer söz */
const worth = (text: string, lang: Lang): boolean => {
  const t = fold(text);
  return t.split(" ").length >= 3 && !ORDER[lang].test(t) && !RECALL.test(t) && keywords(text, lang).length > 0;
};

export interface Found {
  line: Line;
  /** 0-1: sorulan sözlerin ne kadarı geçiyor (seyrek sözler ağır basar) */
  score: number;
}

/** İlgili eski sözler, en ilgilisi başta */
export function search(lines: readonly Line[], text: string, lang: Lang, least = 0.5): Found[] {
  const keys = keywords(text, lang);
  if (!keys.length) return [];
  const bags = lines.map((x) => fold(x.text).replace(/'\w*/g, "").split(" "));
  const weigh = keys.map((k) => Math.log(1 + lines.length / (1 + bags.filter((b) => b.some((w) => kin(w, k))).length)));
  const all = weigh.reduce((a, b) => a + b, 0);
  return lines
    .map((line, i) => ({ line, score: keys.reduce((n, k, j) => n + (bags[i]!.some((w) => kin(w, k)) ? weigh[j]! : 0), 0) / all }))
    .filter((x) => x.score >= least)
    .sort((a, b) => b.score - a.score || b.line.at - a.line.at);
}

// ---- Zaman ----

const DAYS: Record<Lang, RegExp[]> = {
  tr: ["pazar", "pazartesi", "sali", "carsamba", "persembe", "cuma", "cumartesi"].map((x) => new RegExp(`\\b${x}(?: gunu| aksami| gecesi)?\\b`)),
  de: ["sonntag", "montag", "dienstag", "mittwoch", "donnerstag", "freitag", "samstag"].map((x) => new RegExp(`\\b(?:am )?(?:letzten )?${x}\\b`)),
  en: ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"].map((x) => new RegExp(`\\b(?:on )?(?:last )?${x}\\b`)),
};
const LOCALE: Record<Lang, string> = { tr: "tr-TR", de: "de-DE", en: "en-GB" };
export interface Span {
  from: number;
  to: number;
  name: string;
}

/** "Dün", "geçen hafta", "salı günü", "3 gün önce"; yoksa null. `rest`: zaman sözü çıkarılmış metin */
export function spanOf(text: string, lang: Lang, now: Date): (Span & { rest: string }) | null {
  const t = fold(text);
  const day = (back: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - back).getTime();
  const cut = (re: RegExp, from: number, to: number, name: string) => ({ from, to, name, rest: t.replace(re, " ").replace(/\s+/g, " ").trim() });
  const rules: [RegExp, () => [number, number, string]][] = by<[RegExp, () => [number, number, string]][]>(
    lang,
    [
      [/\b(?:evvelsi|evvelki|onceki) gun\b/, () => [day(2), day(1), "evvelsi gün"]],
      [/\bdun(?:ku)?(?: aksam\w*| gece\w*| sabah\w*)?\b/, () => [day(1), day(0) + 4 * HOUR, "dün"]],
      [/\bbugun(?:ku)?\b/, () => [day(0), Infinity, "bugün"]],
      [/\bgecen hafta(?:ki)?\b/, () => [day(13), day(0), "geçen hafta"]],
      [/\bbu hafta(?:ki)?\b/, () => [day((now.getDay() + 6) % 7), Infinity, "bu hafta"]],
      [/\bgecen ay(?:ki)?\b/, () => [new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime(), new Date(now.getFullYear(), now.getMonth(), 1).getTime(), "geçen ay"]],
      [/\bbu ay(?:ki)?\b/, () => [new Date(now.getFullYear(), now.getMonth(), 1).getTime(), Infinity, "bu ay"]],
    ],
    [
      [/\bvorgestern\b/, () => [day(2), day(1), "vorgestern"]],
      [/\bgestern(?: abend| nacht| morgen)?\b/, () => [day(1), day(0) + 4 * HOUR, "gestern"]],
      [/\bheute\b/, () => [day(0), Infinity, "heute"]],
      [/\b(?:letzte|vorige|vergangene)[nr]? woche\b/, () => [day(13), day(0), "letzte Woche"]],
      [/\bdiese[rn]? woche\b/, () => [day((now.getDay() + 6) % 7), Infinity, "diese Woche"]],
      [/\b(?:letzten|vorigen) monat\b/, () => [new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime(), new Date(now.getFullYear(), now.getMonth(), 1).getTime(), "letzten Monat"]],
    ],
    [
      [/\bday before yesterday\b/, () => [day(2), day(1), "the day before yesterday"]],
      [/\byesterday(?: evening| night| morning)?\b|\blast night\b/, () => [day(1), day(0) + 4 * HOUR, "yesterday"]],
      [/\btoday\b/, () => [day(0), Infinity, "today"]],
      [/\blast week\b/, () => [day(13), day(0), "last week"]],
      [/\bthis week\b/, () => [day((now.getDay() + 6) % 7), Infinity, "this week"]],
      [/\blast month\b/, () => [new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime(), new Date(now.getFullYear(), now.getMonth(), 1).getTime(), "last month"]],
    ],
  );
  for (const [re, make] of rules) if (re.test(t)) return cut(re, ...make());
  const ago = by(lang, /\b(\d+|bir|iki|uc|dort|bes) gun once(?:ki)?\b/, /\bvor (\d+|einem|zwei|drei|vier|funf) tag(?:en)?\b/, /\b(\d+|one|two|three|four|five) days? ago\b/).exec(t);
  if (ago) {
    const n = Number(ago[1]) || 1 + by(lang, ["bir", "iki", "uc", "dort", "bes"], ["einem", "zwei", "drei", "vier", "funf"], ["one", "two", "three", "four", "five"]).indexOf(ago[1]!);
    return cut(new RegExp(ago[0]), day(n), day(n - 1), whenName(day(n), lang, now));
  }
  const weekday = DAYS[lang].findIndex((re) => re.test(t));
  if (weekday < 0) return null;
  const back = (now.getDay() - weekday + 7) % 7 || 7;
  return cut(DAYS[lang][weekday]!, day(back), day(back - 1), whenName(day(back), lang, now));
}

const MONTH_AT = ["Ocak'ta", "Şubat'ta", "Mart'ta", "Nisan'da", "Mayıs'ta", "Haziran'da", "Temmuz'da", "Ağustos'ta", "Eylül'de", "Ekim'de", "Kasım'da", "Aralık'ta"];
/** Cümle içinde: "bugün", "dün", "salı günü", "3 Aralık'ta" */
export function whenName(at: number, lang: Lang, now: Date): string {
  const d = new Date(at);
  const days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / DAY);
  if (days <= 0) return by(lang, "bugün", "heute", "today");
  if (days === 1) return by(lang, "dün", "gestern", "yesterday");
  const weekday = d.toLocaleDateString(LOCALE[lang], { weekday: "long" });
  if (days < 7) return by(lang, `${weekday.toLocaleLowerCase("tr")} günü`, `am ${weekday}`, `on ${weekday}`);
  const date = d.toLocaleDateString(LOCALE[lang], { day: "numeric", month: "long", ...(d.getFullYear() !== now.getFullYear() && { year: "numeric" }) });
  return by(lang, d.getFullYear() === now.getFullYear() ? `${d.getDate()} ${MONTH_AT[d.getMonth()]}` : `${date} günü`, `am ${date}`, `on ${date}`);
}

// ---- Yarım kalan iş ----

/** Süren ya da sonraya bırakılan iş */
const OPEN: Record<Lang, RegExp> = {
  tr: /\b(?:bitmedi|bitiremedim|bitirem\w*|yarim (?:kaldi|birakt\w*|biraktim)|yetismedi|yetistiremedim|devam (?:edecegim|edecegiz|ederiz|edeyim|edelim)|sonra (?:bakar\w*|hallede\w*|yapar\w*|devam\w*|bitir\w*)|(?:yarin|aksama|haftaya|sonra) (?:bitir\w*|devam\w*|tamamla\w*)|kaldigim|(?:uzerinde|uzerine|icin) calisiyor\w*|calisiyorum|hazirliyor(?:um|uz)|yaziyor(?:um|uz)|tasarliyor(?:um|uz)|gelistiriyor(?:um|uz)|ogreniyorum|arastiriyor(?:um|uz)|hazirlaniyor(?:um|uz)|ugrasiyor(?:um|uz)|tamamlayamadi[mk]|(?:kismi|bolumu|tarafi|sonu|ozeti|girisi|sunumu|odevi) kaldi|yapmaya (?:calisiyor\w*|basladi\w*)|\w+meye basladi[mk]|\w+maya basladi[mk]|bitirmem (?:lazim|gerek)|yapmam (?:lazim|gerek)|\w{3,}m[ae]m (?:lazim|gerek\w*)|\w{3,}m[ae]liyim)\b/,
  de: /\b(?:noch nicht fertig|nicht fertig geworden|fehl(?:t|en) (?:mir )?noch|nicht geschafft|halb fertig|mache? (?:ich )?(?:morgen|spater) weiter|spater weiter|morgen weiter|arbeite (?:gerade |noch )?an|schreibe (?:gerade |noch )?an|bereite \w+ \w* ?vor|lerne (?:gerade |noch )?(?:fur|an)|muss (?:noch|ich noch)|ich muss)\b/,
  en: /\b(?:not (?:finished|done) yet|unfinished|half done|continue (?:tomorrow|later)|finish (?:it )?(?:tomorrow|later)|working on|writing (?:a|an|my|the)|preparing|studying for|learning (?:for|to)|still (?:have|need) to|i (?:have|need) to|haven't finished|havent finished|(?:couldn't|could not|couldnt) finish)\b/,
};
/** Şu an söylenen söz yarım kalan ("left") ya da süren ("busy") bir iş mi? `OPEN`dan dardır: "gitmem lazım" iş değildir. */
const NOW: Record<Lang, ["left" | "busy", RegExp][]> = {
  tr: [["left", /\b(?:bitmedi|bitiremedi[mk]|tamamlayamadi[mk]|yarim (?:kaldi|birakt\w*)|yetismedi|yetistiremedi[mk]|(?:kismi|bolumu|tarafi|sonu|ozeti|girisi|sunumu|odevi) kaldi)$/], ["busy", /\b(?:calisiyorum|hazirliyorum|hazirlaniyorum|yaziyorum|tasarliyorum|gelistiriyorum|ogreniyorum|arastiriyorum|ugrasiyorum)$/]],
  de: [["left", /\b(?:noch nicht fertig|nicht fertig geworden|nicht geschafft|halb fertig|fehl(?:t|en) (?:mir )?noch)\b/], ["busy", /\bich (?:arbeite|schreibe|lerne|recherchiere|programmiere|baue|bereite)\b/]],
  en: [["left", /\b(?:not (?:finished|done)(?: yet)?|unfinished|half done|(?:haven't|havent|have not|couldn't|couldnt|could not) finish(?:ed)?|still (?:have|need) to)\b/], ["busy", /\bi(?:'m| am) (?:working on|writing|preparing|studying for|researching|building|learning)\b/]],
};
export function saysWork(text: string, lang: Lang): "left" | "busy" | null {
  const t = fold(text).replace(/[.!…]+$/, "").replace(lang === "tr" ? / (?:daha|hala|henuz|ya|maalesef)$/ : /$^/, "");
  // "Ödevimi bitiremedim" iki sözle de bellidir; "film bitmedi" değildir.
  const least = lang === "tr" && /(?:bitir|tamamlay|yetistir)[ae]m[ae]di[mk]$/.test(t) ? 2 : 3;
  if (t.split(" ").length < least || isAsking(text, lang) || !keywords(text, lang).length) return null;
  return NOW[lang].find(([, re]) => re.test(t))?.[0] ?? null;
}
const DONE: Record<Lang, RegExp> = {
  tr: /\b(?:bitti|bitirdi[mk]|hallettim|hallettik|tamamladi[mk]|tamamlandi|vazgecti[mk]|iptal ettim|teslim ettim|cozdum|gecti bile|yaptim bitti)\b/,
  de: /\b(?:fertig geworden|ist fertig|bin fertig|erledigt|geschafft|abgegeben|aufgegeben)\b/,
  en: /\b(?:finished|is done|am done|done with|completed|handed (?:it )?in|gave up|solved)\b/,
};
const NOT_YET = /\b(?:nicht|not|bitmedi|havent|haven't|yet)\b/;

/** Bittiği söylenmemiş son iş */
export function openWork(lines: readonly Line[], lang: Lang, now: Date): Line | undefined {
  const mine = lines.filter((x) => x.who === "user" && now.getTime() - x.at < 21 * DAY);
  const over = (work: Line, i: number) => {
    const keys = keywords(work.text, lang);
    return mine.slice(i + 1).some((x) => {
      const t = fold(x.text);
      if (!DONE[lang].test(t) || (lang !== "tr" && NOT_YET.test(t))) return false;
      const said = keywords(x.text, lang).filter((w) => !DONE[lang].test(w));
      // "Bitirdim" tek başına, hemen önceki işi anlatır.
      return said.some((w) => keys.some((k) => kin(k, w))) || (!said.length && x.at - work.at < DAY);
    });
  };
  for (let i = mine.length - 1; i >= 0; i--) {
    const x = mine[i]!;
    if (OPEN[lang].test(fold(x.text)) && !isAsking(x.text, lang) && !RECALL.test(fold(x.text)) && keywords(x.text, lang).length && !over(x, i)) return x;
  }
  return undefined;
}

/** Bundan önceki konuşmada (ya da bu konuşmanın başında) en son neyden söz edildiği */
export function lastTopic(lines: readonly Line[], lang: Lang): { said: Line; reply?: Line } | undefined {
  for (let i = lines.length - 1; i >= 0; i--) {
    const x = lines[i]!;
    if (x.who !== "user" || !worth(x.text, lang)) continue;
    const next = lines[i + 1];
    return { said: x, ...(next?.who === "assistant" && next.at - x.at < 5 * 60_000 && { reply: next }) };
  }
  return undefined;
}

/** Bir zaman aralığında konuşulan başlıca sözler, sırasıyla */
export function topicsIn(lines: readonly Line[], span: Pick<Span, "from" | "to">, lang: Lang, most = 5, skip: (text: string) => boolean = () => false): Line[] {
  const mine = lines.filter((x) => x.who === "user" && x.at >= span.from && x.at < span.to && worth(x.text, lang) && !skip(x.text));
  const apart = mine.filter((x, i) => !mine.slice(0, i).some((y) => search([y], x.text, lang, 0.7).length));
  return apart.slice(-most);
}

/** Konuşma, aralarında yarım saatten çok sessizlik olmayan sözlerdir. */
export function lastTalk(lines: readonly Line[]): readonly Line[] {
  let i = lines.length - 1;
  while (i > 0 && lines[i]!.at - lines[i - 1]!.at < PAUSE) i--;
  return lines.slice(Math.max(0, i));
}

/** Kullanıcının eskiden söylediği, bu soruya cevap olabilecek söz: "Projeyi neyle yazıyordum?" → "Projeyi Flutter ile yazıyorum" */
export function toldBefore(lines: readonly Line[], text: string, lang: Lang): Line | undefined {
  const keys = keywords(text, lang);
  const mine = lines.filter((x) => x.who === "user" && !isAsking(x.text, lang) && fold(x.text).split(" ").length >= 3 && !RECALL.test(fold(x.text)));
  const best = search(mine, text, lang, keys.length > 1 ? 0.6 : 1);
  // Yeni söz eskisinden doğrudur: aynı güçteki eşleşmelerden sonuncusu.
  return best[0]?.line;
}

/** Yapay zekâya verilecek ilgili eski sözler; yalnızca kullanıcı izin verdiyse çağrılır. */
export function forModel(lines: readonly Line[], text: string, lang: Lang, now: Date, before: number, most = 6): string {
  const old = lines.filter((x) => x.at < before);
  const found = search(old, text, lang, 0.4).slice(0, most).map((x) => x.line).sort((a, b) => a.at - b.at);
  return found.map((x) => `- ${new Date(x.at).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: now.getFullYear() === new Date(x.at).getFullYear() ? undefined : "numeric" })}, ${x.who === "user" ? "kullanıcı" : "sen"}: ${x.text.replace(/\s+/g, " ").slice(0, 240)}`).join("\n");
}
