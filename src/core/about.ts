import { distance, fold, words } from "./text";

/**
 * "Hakkımda" kutusunu ve hafızayı anlayarak cevap verir: "Ablamın ismi Zeynep" ve "Zeynep'in doğum günü 14.03.1999"
 * ayrı satırlardayken "Zeynep ablam kaç yaşında?" sorulabilir. Bilmediğini uydurmaz.
 */

const MONTHS = ["ocak", "subat", "mart", "nisan", "mayis", "haziran", "temmuz", "agustos", "eylul", "ekim", "kasim", "aralik"];

/** Yakınlar: kök → "sizin" hali ve onun -in hali. */
const KIN: Record<string, [string, string]> = {
  anneanne: ["anneanneniz", "anneannenizin"],
  babaanne: ["babaanneniz", "babaannenizin"],
  anne: ["anneniz", "annenizin"],
  baba: ["babanız", "babanızın"],
  abla: ["ablanız", "ablanızın"],
  agabey: ["ağabeyiniz", "ağabeyinizin"],
  abi: ["abiniz", "abinizin"],
  kardes: ["kardeşiniz", "kardeşinizin"],
  dede: ["dedeniz", "dedenizin"],
  nine: ["nineniz", "ninenizin"],
  teyze: ["teyzeniz", "teyzenizin"],
  hala: ["halanız", "halanızın"],
  dayi: ["dayınız", "dayınızın"],
  amca: ["amcanız", "amcanızın"],
  yenge: ["yengeniz", "yengenizin"],
  eniste: ["enişteniz", "eniştenizin"],
  kuzen: ["kuzeniniz", "kuzeninizin"],
  arkadas: ["arkadaşınız", "arkadaşınızın"],
  ogretmen: ["öğretmeniniz", "öğretmeninizin"],
  kedi: ["kediniz", "kedinizin"],
  kopek: ["köpeğiniz", "köpeğinizin"],
};
/** "ablam", "ablamın", "kardeşimin"; tek harf yanlış da olabilir: "alamın" */
const KIN_FORMS = Object.keys(KIN).flatMap((k) => {
  const v = /[aeiou]$/.test(k);
  const root = k === "kopek" ? "kopeg" : k;
  const last = /[ou][^aeiou]*$/.test(k) ? "u" : /[ei][^aeiou]*$/.test(k) ? "i" : "i";
  const my = v ? `${root}m` : `${root}${last}m`;
  return ["", `${last}n`, last, `${last}n${last}z`].map((s) => [my + s, k] as const);
});

export function kinOf(word: string): string | undefined {
  const w = word.replace(/'.*$/, "");
  const exact = KIN_FORMS.find(([f]) => f === w);
  if (exact) return exact[1];
  if (w.length < 6 || !/m[iu]?n?$/.test(w)) return undefined;
  const near = [...new Set(KIN_FORMS.filter(([f]) => distance(f, w) <= 1).map(([, k]) => k))];
  return near.length === 1 ? near[0] : undefined;
}

const bare = (token: string) => token.replace(/['’].*$/u, "").replace(/[^\p{L}\p{N}-]+$/u, "");
const cap = (s: string) => s.charAt(0).toLocaleUpperCase("tr") + s.slice(1);

/** Zeynep → Zeynep'in, Esra → Esra'nın */
export function genitive(name: string): string {
  const vowels = name.toLocaleLowerCase("tr").match(/[aıeiouöü]/g);
  const v = { a: "ı", ı: "ı", e: "i", i: "i", o: "u", u: "u", ö: "ü", ü: "ü" }[vowels?.at(-1) ?? "i"]!;
  return `${name}'${/[aıeiouöü]$/i.test(name) ? "n" : ""}${v}n`;
}

export interface FactDate {
  day: number;
  month: number;
  year?: number;
}

/** "14.03.1999", "14/3", "14 Mart 1999" */
export function dateIn(text: string): FactDate | null {
  const n = /\b(\d{1,2})[./-](\d{1,2})(?:[./-](\d{4}))?\b/.exec(text);
  const w = n ? null : new RegExp(`\\b(\\d{1,2}) (${MONTHS.join("|")})\\w*(?: (\\d{4}))?`).exec(fold(text));
  const m = n ?? w;
  if (!m) return null;
  const date = { day: Number(m[1]), month: n ? Number(m[2]) : MONTHS.indexOf(m[2]!) + 1, ...(m[3] && { year: Number(m[3]) }) };
  return date.month >= 1 && date.month <= 12 && date.day >= 1 && date.day <= 31 ? date : null;
}

const dayMonth = (d: FactDate) => new Date(2000, d.month - 1, d.day).toLocaleDateString("tr-TR", { day: "numeric", month: "long" });

/** Bir sonraki yıldönümüne kalan gün; bugünse 0. */
export function daysUntil(d: FactDate, now: Date): number {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const at = (year: number) => Date.UTC(year, d.month - 1, d.day);
  const next = at(now.getFullYear()) >= today ? at(now.getFullYear()) : at(now.getFullYear() + 1);
  return Math.round((next - today) / 86_400_000);
}

const DAY = 86_400_000;

/** Kalan süre istenen birimle: "47 saat 12 dakika". `unit` yoksa gün, saat ve dakika. */
export function span(ms: number, unit?: string): string {
  const n = (x: number, name: string) => `${x.toLocaleString("tr-TR")} ${name}`;
  const both = (big: number, a: string, small: number, b: string) => [big > 0 && n(big, a), (small > 0 || big <= 0) && n(small, b)].filter(Boolean).join(" ");
  const minutes = Math.round(ms / 60_000);
  const days = Math.floor(minutes / 1440);
  if (unit === "saniye") return n(Math.floor(ms / 1000), "saniye");
  if (ms < 60_000) return n(Math.max(0, Math.ceil(ms / 1000)), "saniye");
  if (unit === "dakika") return n(minutes, "dakika");
  if (unit === "saat") return both(Math.floor(minutes / 60), "saat", minutes % 60, "dakika");
  if (unit === "hafta") return days < 7 ? `1 haftadan az, ${n(Math.ceil(ms / DAY), "gün")}` : both(Math.floor(days / 7), "hafta", days % 7, "gün");
  if (unit === "ay") return days < 30 ? `1 aydan az, ${n(Math.ceil(ms / DAY), "gün")}` : `yaklaşık ${both(Math.floor(days / 30.44), "ay", Math.floor(days % 30.44), "gün")}`;
  return [days && n(days, "gün"), Math.floor(minutes / 60) % 24 && n(Math.floor(minutes / 60) % 24, "saat"), minutes % 60 && n(minutes % 60, "dakika")].filter(Boolean).join(" ");
}

export function ageOf(d: FactDate, now: Date): number | undefined {
  if (!d.year) return undefined;
  const had = now.getMonth() + 1 > d.month || (now.getMonth() + 1 === d.month && now.getDate() >= d.day);
  return now.getFullYear() - d.year - (had ? 0 : 1);
}

/** Notlardan çıkarılan kişi. `self`: kullanıcının kendisi. */
interface Person {
  self?: boolean;
  name?: string;
  kin?: string;
  /** "ortanca", "küçük" */
  which?: string;
  birth?: FactDate;
}

const WHICH = /^(buyuk|kucuk|ortanca|en|ikiz|ilk|ikinci|birinci|ucuncu|diger|oz|uvey)$/;
const NAMED = /^(adi|ismi)$/;

function readPeople(notes: string[]): Person[] {
  const people: Person[] = [];
  const find = (p: Person) =>
    people.find((x) => (p.self ? x.self : p.name ? x.name !== undefined && fold(x.name) === fold(p.name) : p.kin !== undefined && x.kin === p.kin && x.which === p.which));
  const add = (p: Person) => {
    const known = find(p);
    if (known) Object.assign(known, Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined)));
    else people.push(p);
  };
  for (const note of notes) {
    const tokens = note.split(/\s+/).filter((t) => /[\p{L}\p{N}]/u.test(t));
    const w = tokens.map((t) => fold(t).split("'")[0]!);
    const at = w.findIndex((x) => kinOf(x));
    const kin = at < 0 ? undefined : kinOf(w[at]!);
    const which = at > 0 && WHICH.test(w[at - 1]!) ? bare(tokens[at - 1]!).toLocaleLowerCase("tr") : undefined;
    const isName = (i: number) => /^\p{Lu}\p{L}+/u.test(tokens[i] ?? "") && !kinOf(w[i]!) && !MONTHS.includes(w[i]!) && !/^(dogum|ismi|adi|en|benim|ben)$/.test(w[i]!);
    const named = w.findIndex((x, i) => NAMED.test(x) && i > at);
    let name: string | undefined;
    if (kin && named > 0 && tokens[named + 1]) name = cap(bare(tokens[named + 1]!));
    else if (kin && isName(at + 1)) name = bare(tokens[at + 1]!);
    else if (isName(0)) name = bare(tokens[0]!);

    const birth = /\bdog(um|du|mus)/.test(w.join(" ")) ? (dateIn(note) ?? undefined) : undefined;
    if (birth && !name && !kin && /\b(gunum|dogdum|tarihim|dogumluyum|dogumlu)\b/.test(w.join(" "))) add({ self: true, birth });
    else if (name && (kin || birth)) add({ name, kin, which, birth });
    else if (kin && birth) add({ kin, which, birth });
  }
  return people;
}

const called = (p: Person) => p.name ?? cap([p.which, KIN[p.kin!]![0]].filter(Boolean).join(" "));
const owner = (p: Person) => (p.name ? genitive(p.name) : cap([p.which, KIN[p.kin!]![1]].filter(Boolean).join(" ")));

const narrow = (s: string) => ({ a: "ı", ı: "ı", o: "u", u: "u", e: "i", i: "i", ö: "ü", ü: "ü" })[s.toLocaleLowerCase("tr").match(/[aıeiouöü]/g)?.at(-1) ?? "i"]!;

/** Birinci kişiyle yazılmış notu kullanıcıya söylenecek hale çevirir: "En sevdiğim oyun" → "En sevdiğiniz oyun", "koydum" → "koydunuz" */
export function toYou(note: string): string {
  return note
    .replace(/(\p{L}{2,}yor)um(?!\p{L})/gu, "$1sunuz")
    .replace(/(\p{L}{2,}[ae]c[ae])ğ([ıi])m(?!\p{L})/gu, "$1ks$2n$2z")
    .replace(/(?<!\p{L})(?!yard|ad|kad)(\p{L}{2,}[dt])([ıiuü])m(?!\p{L})/gu, "$1$2n$2z")
    .replace(/(?<!\p{L})((?:sev|bayıl|kullan|oyna|dinle|izle|oku|iç|ye|çal|yap|ed|hoşlan)[ae]?[ıiuü]?r)([ıiuü])m(?!\p{L})/gu, "$1s$2n$2z")
    .replace(/(\p{L}{2,}[dt][ae])y([ıi])m(?!\p{L})/gu, "$1s$2n$2z")
    .replace(/(\p{L}{2,}m)([ae])m(?=$|[.!,])/gu, (_, stem: string, v: string) => `${stem}${v}zs${narrow(v)}n${narrow(v)}z`)
    .replace(/(\p{L}{2,}?)([ıiuü])m(?= (?:var|yok|olacak)(?!\p{L}))/gu, "$1$2n$2z")
    .replace(/(?<!\p{L})(burcu|randevu|toplantı|antrenmanı|sınavı|maçı|boyu|kilo|memleketi|mesleği|lakabı|hayali|tarihi|soyadı|telefon numara)m(?!\p{L})/giu, (_, stem: string) => `${stem}n${narrow(stem)}z`)
    .replace(/\p{L}+/gu, (t) => {
      const f = fold(t);
      const kin = KIN_FORMS.find(([x]) => x === f)?.[1];
      if (kin) {
        const said = KIN[kin]![/[iu]n$/.test(f) ? 1 : 0];
        return /^\p{Lu}/u.test(t) ? cap(said) : said;
      }
      return t;
    })
    .replace(/(\p{L}{2,}[ıiuü]ğ)([ıiuü])m(?!\p{L})/gu, "$1$2n$2z")
    .replace(/(?<!\p{L})(günü|ad[ıi]|ism[iı]|yaş[ıi]|okulu|sınıfı|takımı|hobi(?:leri)?|numara[mı]?)m(?!\p{L})/giu, (_, s: string) => {
      const v = s.toLocaleLowerCase("tr").match(/[aıeiouöü]/g)!.at(-1)!;
      return `${s}n${({ a: "ı", e: "i" } as Record<string, string>)[v] ?? v}z`;
    });
}

export const ASKING =
  /^(ne|nedir|neydi|neler|zaman|zamandi|kim|kimdir|kimdi|nerede|nereli|kac|kacta|kaci|hangi|hangisi|nasil|mi|mu|benim|biliyor|musun|hatirliyor|soyle|soyler|misin|bana|peki|ya|acaba|tarihi|su|o|bu|was|wer|wann|wo|wie|ist|mein|meine|what|who|when|where|is|my|are)$/;
export const same = (a: string, b: string) => {
  const [x, y] = [a.split("'")[0]!, b.split("'")[0]!];
  if (x === y) return true;
  const short = Math.min(x.length, y.length);
  if (short >= 4 && x.slice(0, Math.min(5, short)) === y.slice(0, Math.min(5, short))) return true;
  return short >= 5 && distance(x, y) <= 1;
};

/** Notlarda adı geçen kişiler */
export const personNames = (notes: string[]): string[] => readPeople(notes).flatMap((p) => (p.name ? [p.name] : []));

const LEFT = /\bkac (saniye|dakika|saat|gun|gunu|hafta|ay)\b.*\b(var|kal\w+)\b|\bne kadar\b.*\b(var|kal\w+)\b/;
const BIRTHDAY = /\bdogum ?gun\w*|\bdogum tarih\w*|\bne zaman dogdu\w*|\bdogumgun\w*/;
const AGE = /\bkac yas\w*|\byasi(m|n)? (kac|ne)\b/;
const TURNING = /\bkac yasina (gir|bas)\w*/;
/** "İsmim ne?" ile "Adım Deniz" aynı bilgidir. */
const NAME = /^(adim|ismim)$/;
const NAMING = /\b(adi|ismi|isimleri|adlari) (ne|nedir|neydi)\b|\bkim(dir)?$/;
const SELF = /\b(yasim|yasindayim|gunum|gunume|gunumu|gunumun|tarihim|dogdum|girecegim|giriyorum|basacagim|basiyorum)\b/;

/** Cümlede kişiyi gösteren kelimeler, söylendiği gibi: "ortanca ablamın", "Zeynep'in", "benim" */
export function whoIn(text: string, notes: string[]): string | null {
  const names = readPeople(notes).flatMap((p) => (p.name ? [fold(p.name)] : []));
  const tokens = text.trim().split(/\s+/).map((x) => x.replace(/[.,!?…]+$/u, "")).filter((x) => fold(x));
  const w = tokens.map((x) => fold(x).split("'")[0]!);
  const person = w.map((x) => !!kinOf(x) || names.some((n) => same(x, n)));
  const who = tokens.filter((_, i) => person[i] || (WHICH.test(w[i]!) && person[i + 1]));
  if (who.length) return who.join(" ");
  return w.some((x) => /^(ben|benim|benimki)$/.test(x)) || SELF.test(w.join(" ")) ? "benim" : null;
}

/** Kişiyle ilgili sorunun kimi sorduğu ve kalanı; başka bir kişiyle yeniden sorulabilsin diye. */
export function askedPerson(text: string, notes: string[]): { who: string; aspect: "birthday" | "age" | "name"; rest: string } | null {
  const t = words(text).map((x) => x.split("'")[0]!).join(" ");
  const who = whoIn(text, notes);
  if (!who) return null;
  const left = LEFT.exec(t);
  if (BIRTHDAY.test(t)) {
    const unit = left?.[1]?.replace(/^gunu?$/, "gün");
    return { who, aspect: "birthday", rest: left ? `doğum gününe ${unit ? `kaç ${unit}` : "ne kadar"} kaldı` : "doğum günü ne zaman" };
  }
  // Yaştan sonra "kaç gün kaldı?" da doğum gününü sorar.
  if (AGE.test(t)) return { who, aspect: "birthday", rest: TURNING.test(t) ? "kaç yaşına girecek" : "kaç yaşında" };
  return NAMING.test(t) ? { who, aspect: "name", rest: /\bkim(dir)?$/.test(t) ? "kim" : "adı ne" } : null;
}

/** Sorunun cevabı; soru kişisel bilgiyle ilgili değilse `null`. */
export function recall(text: string, notes: string[], now: Date, honorific: string): string | null {
  const w = words(text).map((x) => x.split("'")[0]!);
  const t = w.join(" ");
  const sir = (s: string) => [s, honorific].filter(Boolean).join(", ") + ".";
  const people = readPeople(notes);

  const left = LEFT.exec(t);
  const birthday = BIRTHDAY.test(t);
  const age = AGE.test(t);
  const turning = TURNING.test(t);
  const naming = NAMING.test(t);

  const kins = w.map(kinOf);
  const kin = kins.find(Boolean);
  const at = kins.findIndex(Boolean);
  const which = at > 0 && WHICH.test(w[at - 1]!) ? w[at - 1] : undefined;
  const byName = people.filter((p) => p.name && w.some((x) => same(x, fold(p.name!)) && !kinOf(x)));
  const byKin = kin ? people.filter((p) => p.kin === kin && (!which || (p.which && fold(p.which) === which))) : [];
  const about = byName.length ? byName : byKin;
  const mine = !about.length && !kin && (SELF.test(t) || /\bbenim\b/.test(t));

  if (birthday || age) {
    const who = about.length ? about : mine ? people.filter((p) => p.self) : [];
    const known = who.filter((p) => p.birth && (!age || p.birth.year));
    if (known.length) {
      const said = known.map((p) => {
        const d = p.birth!;
        const days = daysUntil(d, now);
        if (turning) return `${p.self ? "" : `${called(p)} `}${days ? "" : "bugün "}${ageOf(d, now)! + (days ? 1 : 0)} yaşına ${p.self ? "gireceksiniz" : "girecek"}${days ? `, ${days} gün kaldı` : ""}`;
        if (age) return p.self ? `${ageOf(d, now)} yaşındasınız` : `${called(p)} ${ageOf(d, now)} yaşında`;
        const whose = p.self ? "Doğum gününüz" : `${owner(p)} doğum günü`;
        if (days === 0) return `${whose} bugün`;
        if (left) {
          const ms = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days).getTime() - now.getTime();
          const inDays = left[1] ? /^gun/.test(left[1]) : days > 7 && !/\btam\b/.test(t);
          return `${p.self ? "Doğum gününüze" : `${owner(p)} doğum gününe`} ${inDays ? `${days} gün` : span(ms, left[1])} var`;
        }
        return `${whose} ${dayMonth(d)}${d.year ? ` ${d.year}` : ""}, ${days} gün kaldı`;
      });
      return sir(said.join(". "));
    }
    // Kim olduğu belli ama tarihi yok: uydurma, sor.
    if (kin || about.length || mine) {
      const whose = mine ? "Doğum tarihinizi" : `${about[0] ? owner(about[0]) : cap(KIN[kin!]![1])} doğum tarihini`;
      return `${sir(`${whose} bilmiyorum`)} Söylerseniz aklımda tutarım.`;
    }
    return null;
  }

  // "Ortanca ablamın adı ne?", "Zeynep kim?" ya da yalnızca "Zeynep ablamın..."
  const rest = w.filter((x, i) => !ASKING.test(x) && !kins[i] && !WHICH.test(x) && !/^(adi|ismi|isimleri|adlari)$/.test(x) && !byName.some((p) => same(x, fold(p.name!))));
  if (about.length && !rest.length) {
    if (naming && !byName.length && about.every((p) => p.name)) return sir(about.map((p) => `${cap([p.which, KIN[p.kin!]![1]].filter(Boolean).join(" "))} adı ${p.name}`).join(". "));
    return sir(
      about
        .map((p) => {
          const parts = [p.name && p.kin ? `${p.name} ${[p.which, KIN[p.kin]![0]].filter(Boolean).join(" ")}` : called(p), p.birth && `doğum günü ${dayMonth(p.birth)}${p.birth.year ? ` ${p.birth.year}` : ""}`];
          return parts.filter(Boolean).join(", ");
        })
        .join(". "),
    );
  }

  // Diğer notlar: sorudaki bütün anlamlı kelimeleri içeren ilk cümle.
  const asked = w.filter((x) => !ASKING.test(x));
  if (!asked.length || asked.length === w.length) return null;
  // En yeni not geçerlidir.
  const note = [...notes].reverse().find((n) => {
    const have = words(n);
    return asked.every((a) => have.some((b) => same(NAME.test(a) ? "adim" : a, NAME.test(b) ? "adim" : b)));
  });
  return note ? sir(toYou(note.replace(/[.!]+$/, ""))) : null;
}
