import { ASKING, dateIn, kinOf, same, toYou } from "./about";
import { calendar, dayIn, longDay } from "./reckon";
import { fold } from "./text";

/**
 * Kullanıcının laf arasında söylediği kalıcı bilgileri tanır, sorulunca bulur.
 * Yeni bilgi eskisinin yerini alır: bunun için her notun neyle ilgili olduğu (`keyOf`) bilinir.
 */
export interface Learned {
  /** Hafızaya yazılacak cümle */
  text: string;
  /** Söylenecek cevap (hitap eklenmeden) */
  reply: string;
  /** Tarihi olan bir iş: sınav, randevu */
  event?: { what: string; day: Date };
  /** Sevilen ya da sevilmeyen şey */
  taste?: { what: string; likes: boolean };
}

/** Kaydedilmeyecek bilgiler: şifre, kart, kimlik ve hesap numarası */
const SECRET = /\b(sifre\w*|parola\w*|pin ?kod\w*|pinim|cvv|cvc|iban\w*|(?:banka|kredi|hesap) kart\w*|kart (?:no|numara)\w*|hesap (?:no|numara)\w*|tc (?:no|kimlik|numara)\w*|tckn|kimlik (?:no|numara)\w*|pasaport (?:no|numara)\w*|passwor[dt]\w*)\b/;
const ABOUT_SECRET = /\b(nasil|degistir|unuttum|sifirla|olustur|guclu|nedir|neden|hangi)\w*\b/;
/** Söz gizli bir bilgi veriyor mu? Yalnızca şifreden söz etmek ("şifremi nasıl değiştiririm") sayılmaz. */
export function secret(text: string): boolean {
  const t = fold(text);
  // "Şifreyi deftere yazdım" şifrenin kendisi değil, yeridir.
  const place = /\b(yazdim|koydum|sakladim|biraktim|yaziyor|duruyor)\b/.test(t) && !/\d/.test(t);
  return (SECRET.test(t) && !ABOUT_SECRET.test(t) && !place) || /\b(?:\d{4}[ -]?){3}\d{4}\b/.test(text);
}

/** "Kart numaram ne?": saklanmadığı söylenir, internette aranmaz. */
export const asksSecret = (text: string): boolean =>
  /\b(sifrem|sifremi|parolam|parolami|pinim|ibanim|(?:kart|hesap|tc|kimlik|pasaport) (?:no|numara)m[iu]?)\b.*\b(ne|nedir|neydi|kac|kacti|hatirliyor musun|biliyor musun|soyle)$/.test(fold(text));

const QUESTION =
  /(?:^| )(ne|nedir|neydi|neler|neyi|neye|neyim|neyin|nasil|neden|niye|nicin|kim|kimdir|kimdi|kimi|kime|kimin|nerede|nerde|nereye|nereden|nereli|neresi|kac|kaci|kacta|kacinci|hangi|hangisi|mi|mu|misin|musun|misiniz|musunuz|miyim|muyum|miyiz|muyuz|midir|mudur|acaba)(?: |$)/;
export const isQuestion = (text: string): boolean => /\?\s*$/.test(text) || QUESTION.test(fold(text));

// ---- Neyle ilgili ----

const KINDS =
  "futbol takimi|muzik grubu|muzik turu|bilgisayar oyunu|cizgi film|cizgi roman|youtube kanali|super kahraman|film karakteri|oyun karakteri|renk|oyun|film|dizi|kitap|sarki|sarkici|grup|muzik|yemek|tatli|icecek|meyve|sebze|takim|futbolcu|oyuncu|spor|ders|ogretmen|hayvan|mevsim|ay|gun|sehir|ulke|yazar|youtuber|yayinci|karakter|kahraman|uygulama|araba|marka|cicek|sayi|dil|yer|sey|cizer|anime|site";
const OF = /^(\S+?)(?:im|um|m)?(?:'?(?:n?[iu]n))$/;
/** Sahibinin özelliği: "annemin adı", "kedimin doğum günü" */
const TRAITS = "adi|ismi|soyadi|dogum gunu|dogum tarihi|yasi|meslegi|isi|numarasi|telefonu|sinifi|okulu|burcu|memleketi|takimi|rengi|markasi|boyu|en sevdigi \\S+";
const MINE = "boyum|kilom|burcum|memleketim|meslegim|hobim|hobilerim|takimim|okulum|lakabim|soyadim|hayalim|dogum yerim|ayakkabi numaram|telefon numaram|numaram|en iyi arkadasim|en yakin arkadasim|sinifim|ogretmenim|tuttugum takim|bolumum";

const soft = (w: string) => w.split("'")[0]!.replace(/g/g, "k").replace(/b$/, "p");
const root = (w: string) => soft(w).slice(0, 5);
/** Ek almış iki kelime aynı şey mi: "rengi" ile "renk", "dişçi" ile "dişçim" */
const alike = (a: string, b: string) => {
  const [x, y] = [soft(a), soft(b)];
  const short = x.length <= y.length ? x : y;
  const long = short === x ? y : x;
  return same(a, b) || (short.length >= 3 && long.startsWith(short) && long.length - short.length <= 4) || (short.length >= 3 && short.length <= 4 && /^\w{0,3}$/.test(long.slice(short.length)) && root(long).startsWith(short.slice(0, 3)) && long.length - short.length <= 2);
};

/** Notun konusu; aynı konudaki yeni not eskisinin yerini alır. Konusu belli değilse `null`. */
export function keyOf(note: string): string | null {
  const t = fold(note).replace(/^(benim|artik|ben|bundan sonra) /, "").replace(/^(benim|artik) /, "");
  const love = new RegExp(`^en (cok )?(sevdigim|sevmedigim) (${KINDS}|\\S+) `).exec(t);
  if (love) return `en ${love[2]}:${love[3]}`;
  if (/^(adim|ismim) /.test(t)) return "ad";
  const mine = new RegExp(`^(${MINE}) `).exec(t);
  if (mine) return mine[1]!;
  if (/^dogum (gunum|tarihim)\b|\b(dogdum|dogumluyum)$/.test(t) && dateIn(note)) return "dogum";
  const trait = new RegExp(`^((?:\\S+ ){0,2}\\S+n) (${TRAITS}) `).exec(t);
  if (trait) {
    const who = trait[1]!.split(" ").map((x) => kinOf(x) ?? OF.exec(x)?.[1] ?? x).join(" ");
    return `${who}:${trait[2]!.replace("ismi", "adi").replace("tarihi", "gunu")}`;
  }
  if (/\b(sinif\w* (gidiyorum|okuyorum|gecitim|gectim)|siniftayim|sinifa basladim)$/.test(t)) return "sinif";
  if (/\byasindayim$/.test(t)) return "yas";
  if (/\b(okulunda|lisesinde|universitesinde|okuluna|lisesine|universitesine) (okuyorum|gidiyorum)$/.test(t)) return "okul";
  const taste = TASTE.exec(t);
  if (taste) return `sev:${root(taste[1]!.split(" ").at(-1)!)}`;
  const put = PUT.exec(t);
  if (put) return `yer:${root(put[1]!.split(" ").at(-1)!)}`;
  return null;
}

/** Yerine yenisi söylenmiş notlar çıkarılır. Hafıza, "Hakkımda" kutusundan sonra gelir ve daha yenidir. */
export function current(notes: string[]): string[] {
  const last = new Map<string, number>();
  const keys = notes.map((n, i) => {
    const k = keyOf(n);
    if (k) last.set(k, i);
    return k;
  });
  return notes.filter((_, i) => !keys[i] || last.get(keys[i]!) === i);
}

// ---- Öğrenme ----

const TASTE = /^(?:ben )?(.+?) (?:(?:cok|hic|gercekten|asiri|bayagi|pek) )*(severim|seviyorum|sevmem|sevmiyorum|bayilirim|bayiliyorum|nefret ederim|nefret ediyorum|hoslanirim|hoslaniyorum|hoslanmam|hoslanmiyorum)$/;
const PUT = /^(?:ben )?((?:\S+ ){0,2}\S+[iu]) (?:\S+ ){1,4}(yazdim|koydum|biraktim|sakladim|park ettim|kaldirdim|astim)$/;
const NOT_A_VALUE = /^(ne|gibi|degil|yok|var|attim|at|diye|sey|bu|su|o|cok|hic|belli|degisti)$/;
const DURABLE = /^(alerjim|kardesim|ablam|abim|agabeyim|kuzenim|ikizim|kedim|kopegim|kusum|baligim|hamsterim|tavsanim|kaplumbagam|evcil|bisikletim|motorum|arabam|gitarim|piyanom|kemanim|gozlugum|cocugum|oglum|kizim|esim|sevgilim|astimim|sekerim)$/;
const EVENT = /\b(var|olacak|yapacagim|gidecegim|gidiyorum|gidecegiz|gidiyoruz|gelecek|geliyor|geliyorlar|alacagim|alacagiz|girecegim|baslayacak|basliyor|bitiyor|bitecek|oynayacagim|oynayacagiz|bulusacagim|bulusacagiz|teslim edecegim|cikacagim)$/;

/** Fiili söylenmemiş plan: "dişçi randevum cuma saat 3'te", "yarın annemin doğum günü" */
const PLAN = /\b(randevum\w*|sinavim|yazilim|macim|macimiz|toplantim|ucusum|antrenmanim|konserim|gosterim|kampim|dogum gunu)\b/;

const strip = (s: string) => s.replace(/["“”]/g, "").replace(/[.!?…,]+$/u, "").trim();
const cap = (s: string) => s.charAt(0).toLocaleUpperCase("tr") + s.slice(1);
const low = (s: string) => (/^\p{Lu}\p{Ll}/u.test(s) && !/^\p{L}+['’]/u.test(s) ? s.charAt(0).toLocaleLowerCase("tr") + s.slice(1) : s);
/** Sondan "oldu", "artık", "-dır" gibi sözleri atar. */
const tidyValue = (tokens: string[]) => {
  let v = tokens.filter((x) => !/^(artik|oldu|olsun|yani|ya|tabii|sanirim|galiba)$/.test(fold(x)));
  // "Mavi değil yeşil" → yeşil
  const not = v.findIndex((x) => fold(x) === "degil");
  if (not >= 0) v = v.slice(not + 1);
  return strip(v.join(" ")).replace(/['’]?[dt][ıiuü]r$/u, "");
};

/** Söz kalıcı bir bilgi veriyorsa ne öğrenildiği; soruysa ya da emirse `null`. */
export function learned(text: string, now: Date): Learned | null {
  const said = strip(text);
  if (isQuestion(text)) return null;
  const tokens = said.split(/\s+/).filter((x) => fold(x));
  const drop = (n: number) => tokens.slice(n);
  let lead = 0;
  while (/^(benim|artik|bu arada|arada|bu|bak|biliyor|ama|aslinda|sey|yani|jarvis|velmor|hayir|yok)$/.test(fold(tokens[lead] ?? ""))) lead++;
  const w = tokens.slice(lead).map(fold);
  const t = w.join(" ");
  if ((w.length < 2 && !/l[iu]y[iu]m$/.test(t)) || w.length > 16) return null;
  const from = (n: number) => tidyValue(drop(lead + n));
  const ok = (v: string) => v && v.split(" ").length <= 6 && !NOT_A_VALUE.test(fold(v));

  const love = new RegExp(`^en (?:cok )?(sevdigim|sevmedigim) (${KINDS}|\\S+) .+`).exec(t);
  if (love) {
    const size = 1 + (/^en cok/.test(t) ? 1 : 0) + 1 + love[2]!.split(" ").length;
    const value = from(size);
    if (!ok(value)) return null;
    const what = tokens.slice(lead, lead + size).join(" ");
    return { text: cap(`${what} ${value}`), reply: `Aklımda: ${low(toYou(what))} ${value}` };
  }

  // "Mert benim adım"
  const turned = /^(\S+) benim (adim|ismim)$/.exec(t);
  if (turned && ok(tokens[lead]!)) return { text: `Adım ${cap(tokens[lead]!)}`, reply: `Memnun oldum, ${cap(tokens[lead]!)}. Adınızı aklımda tutacağım` };

  const name = /^(adim|ismim) (?:\S+)( \S+){0,2}$/.test(t) ? from(1) : null;
  if (name && ok(name) && !/\b(\w+dim|\w+tim|\w+yor\w*|at\w*)$/.test(fold(name))) {
    const value = name.split(" ").map(cap).join(" ");
    return { text: `Adım ${value}`, reply: `Memnun oldum, ${value}. Adınızı aklımda tutacağım` };
  }

  const team = /^(fenerbahce|galatasaray|besiktas|trabzonspor|goztepe|bursaspor|samsunspor)l[iu]y[iu]m$/.exec(t.replace(/^ben /, ""));
  if (team) {
    const word = tokens.at(-1)!.replace(/l[ıiuü]y[ıiuü]m$/iu, "");
    return { text: `Tuttuğum takım ${cap(word)}`, reply: `Aklımda: tuttuğunuz takım ${cap(word)}` };
  }

  const mine = new RegExp(`^(${MINE}) .+`).exec(t);
  if (mine) {
    const size = mine[1]!.split(" ").length;
    const value = from(size);
    // "Öğretmenim bana kızdı" bir bilgi değil, bir olaydır.
    if (!ok(value) || /\b(var|yok)$|(yor\w*|[dt][iu]|m[iu]s|[ae]c[ae]k)$/.test(t)) return null;
    const what = tokens.slice(lead, lead + size).join(" ");
    return { text: cap(`${what} ${value}`), reply: `Aklımda: ${low(toYou(`${what} ${value}`))}` };
  }

  // "Doğum günüm 28 Aralık", "14 Mart 1999'da doğdum"
  if (dateIn(said) && /^dogum (gunum|tarihim) |\b(dogdum|dogumluyum)$/.test(t)) {
    const date = /\d{1,2}[./-]\d{1,2}(?:[./-]\d{4})?|\d{1,2} \p{L}+(?: \d{4})?/u.exec(said)![0].replace(/['’].*$/u, "");
    return { text: `Doğum günüm ${date}`, reply: `Doğum gününüzü ${date} olarak aklımda tutacağım` };
  }

  const trait = new RegExp(`^((?:\\S+ ){0,2}\\S+n) (${TRAITS}) .+`).exec(t);
  if (trait && (kinOf(trait[1]!.split(" ").at(-1)!) || /\p{L}['’]n?[ıiuü]n$/u.test(tokens[lead + trait[1]!.split(" ").length - 1]!) || /m[iu]n$/.test(trait[1]!))) {
    const size = trait[1]!.split(" ").length + trait[2]!.split(" ").length;
    const value = from(size);
    if (!ok(value) || (/dogum/.test(trait[2]!) && !dateIn(value))) return null;
    const what = tokens.slice(lead, lead + size).join(" ");
    const good = /^(adi|ismi|soyadi)$/.test(trait[2]!) ? value.split(" ").map(cap).join(" ") : value;
    return { text: cap(`${what} ${good}`), reply: `Aklımda: ${low(toYou(what))} ${good}` };
  }

  if (/\b(\d+|birinci|ikinci|ucuncu|dorduncu|besinci|altinci|yedinci|sekizinci|dokuzuncu|onuncu|on birinci|on ikinci|son|hazirlik) sinif(a (gidiyorum|gectim|basladim)|tayim|ta okuyorum)$/.test(t)) {
    const what = tokens.slice(lead).join(" ");
    return { text: cap(what), reply: `Aklımda: ${low(toYou(what))}` };
  }
  if (/\b(okulunda|lisesinde|universitesinde|okuluna|lisesine|universitesine) (okuyorum|gidiyorum)$/.test(t)) {
    const what = tokens.slice(lead).join(" ");
    return { text: cap(what), reply: `Aklımda: ${toYou(what)}` };
  }
  if (/^(?:ben )?\d{1,2} yasindayim$/.test(t)) {
    const what = tokens.slice(lead).filter((x) => fold(x) !== "ben").join(" ");
    return { text: `${longDay(now).replace(/ \p{L}+$/u, "")} günü ${what}`, reply: `Aklımda: ${toYou(what)}. Doğum gününüzü de söylerseniz yaşınızı her yıl kendim hesaplarım` };
  }
  if (/\btut(uyorum|arim)$/.test(t) && w.length <= 4 && !/\b(yas|oruc|sozumu|kendimi|not)\b/.test(t)) {
    const team = tokens.slice(lead, -1).filter((x) => !/^(ben|takimini)$/.test(fold(x))).join(" ").replace(/['’].*$/u, "").replace(/(?<=saray|köy|çay)[ıiuü]$|(?<=[aeıioöuü])(?<!sara|kö|ça)y[ıiuü]$|(?<=[^aeıioöuüy])[ıiuü]$/u, "");
    if (team) return { text: `Tuttuğum takım ${cap(team)}`, reply: `Aklımda: tuttuğunuz takım ${cap(team)}` };
  }

  // Tarihi olan işler: "Yarın matematik sınavım var" → "25 Aralık 2026 Cuma: matematik sınavım var"
  const day = dayIn(said, now);
  if (day && day.date.getTime() >= new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() && (EVENT.test(t) || PLAN.test(t)) && !/\b(hava|yagmur|kar|gunes|hatirlat|uyandir|alarm)\w*\b/.test(t)) {
    const all = tokens.map(fold);
    // `dayIn` yerleri bütün cümleye göredir.
    const what = tokens.filter((_, i) => !(i >= day.from && i < day.to) && !/^(benim|bu|ben)$/.test(all[i]!)).join(" ");
    // "Yarın annemin doğum günü": tarihiyle, her yıl geçerli bir bilgi olarak yazılır.
    const born = /^(\S+) doğum günü$/iu.exec(what);
    if (born && kinOf(fold(born[1]!))) {
      const date = day.date.toLocaleDateString("tr-TR", { day: "numeric", month: "long" });
      return { text: cap(`${what} ${date}`), reply: `Aklımda: ${low(toYou(what))} ${date}`, event: { what: low(what), day: day.date } };
    }
    if (!/^(var|olacak)$/.test(fold(what)) && fold(what).split(" ").length <= 8 && !/\b(okul|is|isim)[ae]? (gidiyorum|gidecegim)$/.test(fold(what))) {
      const when = dayName(day.date, now);
      return { text: `${longDay(day.date)}: ${low(what)}`, reply: `Aklımda: ${when} ${low(toYou(what))}`, event: { what: low(what), day: day.date } };
    }
  }

  if (/\b(var|yok)$/.test(t) && !day) {
    const owner = w.at(-2)!;
    if (DURABLE.test(owner) && w.length <= 7) {
      const what = tokens.slice(lead).filter((x) => fold(x) !== "ben").join(" ");
      return { text: cap(what), reply: `Aklımda: ${low(toYou(what))}` };
    }
    return null;
  }

  const taste = TASTE.exec(t);
  if (taste && w.length <= 7) {
    const thing = taste[1]!.split(" ").filter((x) => !/^(ben|cok|hic|en|de|da)$/.test(x));
    const first = thing[0] ?? "";
    if (!first || kinOf(first) || /^(okul\w*|hayat\w*|dersler\w*|kendi\w*|seni|sizi|onu|bunu|sunu|beni|kendimi|kimseyi|herkesi|onlari|bunlari|birini|bunu|jarvis\w*|velmor\w*|seninle)$/.test(first) || /^(yap|et|ol)m/.test(first)) return null;
    const likes = !/^(sevme|sevmi|nefret|hoslanma|hoslanmi)/.test(taste[2]!);
    const what = tokens.slice(lead).filter((x) => fold(x) !== "ben").join(" ");
    return { text: cap(what), reply: `Aklımda: ${low(toYou(what))}`, taste: { what: tokens.slice(lead).filter((x) => thing.includes(fold(x))).join(" "), likes } };
  }

  if (PUT.test(t)) {
    const what = tokens.slice(lead).filter((x) => fold(x) !== "ben").join(" ");
    return { text: cap(what), reply: `Aklımda: ${low(toYou(what))}. Sorduğunuzda söylerim` };
  }
  return null;
}

/** "Bugün", "yarın" ya da "26 Aralık Cumartesi" */
function dayName(d: Date, now: Date): string {
  const days = Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86_400_000);
  return days === 0 ? "bugün" : days === 1 ? "yarın" : longDay(d, d.getFullYear() !== now.getFullYear());
}

// ---- Sorma ----

const DATED = /^(\d{1,2} \p{L}+ \d{4}) \p{L}+: (.+)$/u;
interface Dated {
  day: Date;
  what: string;
}
function dated(notes: string[]): Dated[] {
  return notes
    .flatMap((n) => {
      const m = DATED.exec(n);
      const d = m && dateIn(m[1]!);
      return d ? [{ day: new Date(d.year!, d.month - 1, d.day), what: m[2]! }] : [];
    })
    .sort((a, b) => a.day.getTime() - b.day.getTime());
}

export interface Answer {
  text: string;
  /** Bilinmiyorsa, cevabı gelince tamamlanacak cümlenin başı: "En sevdiğim renk" */
  ask?: string;
  /** Kayıtta yok; başka bir yol cevap verebiliyorsa o tercih edilir. */
  unknown?: true;
}

const meaningful = (t: string) => t.split(" ").filter((x) => x && !ASKING.test(x) && !/^(benim|ben|var|yok|su|bir|en|cok|simdi|hatirla\w*|unuttum|koydum|koymustum|biraktim|olan)$/.test(x));

/** Kişisel sorunun cevabı. Soru kişisel ama bilgi yoksa uydurmaz, söylenmesini ister. */
export function askFact(text: string, all: string[], now: Date): Answer | null {
  const notes = current(all);
  const t = fold(text).replace(/^(peki|jarvis|velmor|acaba|sence|bana soyle|soyle bakalim) /, "");
  const w = t.split(" ");
  if (w.length > 10) return null;
  const newest = [...notes].reverse();
  const tell = (list: string[]): Answer => ({ text: list.map((n) => cap(toYou(strip(n)))).join(". ") });

  // "En sevdiğim renk" yarım kaldı ya da "... mavi değil" dendi: doğrusu sorulur.
  const half = new RegExp(`^(?:benim )?(en (?:cok )?(?:sevdigim|sevmedigim) (?:${KINDS})|adim|ismim)( .+ degil)?$`).exec(t);
  if (half && (half[2] || !newest.some((n) => keyOf(n) === keyOf(`${half[1]} x`)))) {
    const what = strip(text).split(/\s+/).filter((x) => !/^(benim|peki|jarvis|velmor)$/.test(fold(x))).slice(0, half[1]!.split(" ").length).join(" ");
    return { text: `${half[2] ? "Anladım. Peki" : "Dinliyorum:"} ${low(toYou(what))} nedir`, unknown: true, ask: cap(what) };
  }
  const love = new RegExp(`^(?:benim )?en (?:cok )?(sevdigim|sevmedigim) (${KINDS}|\\S+?)(?:i|u)? (?:ne|nedir|neydi|hangisi|hangisiydi|kim|kimdi|kimdir)(?: biliyor musun)?$`).exec(t);
  if (love) {
    const found = newest.find((n) => keyOf(n) === `en ${love[1]}:${love[2]}`);
    if (found) return tell([found]);
    const raw = strip(text).split(/\s+/).filter((x) => !/^(benim|peki|jarvis|velmor)$/.test(fold(x)));
    const what = raw.slice(0, 2 + love[2]!.split(" ").length).join(" ");
    return { text: `${cap(toYou(what))} hangisi, henüz söylemediniz. Söylerseniz aklımda tutarım`, unknown: true, ask: cap(what) };
  }

  if (/^(?:ben )?(?:en cok )?(?:ne|neler|neleri|neyi|nelerden) (?:yapmayi |yapmaktan )?(?:cok )?(severim|seviyorum|sevdigimi biliyor musun|hoslanirim)$|^sevdigim seyler( ne| neler)?$/.test(t)) {
    const list = notes.filter((n) => (/^sev:/.test(keyOf(n) ?? "") && !/\b(sevme|sevmi|nefret|hoslanma|hoslanmi)\w*/.test(fold(n))) || /^en sevdigim:/.test(keyOf(n) ?? ""));
    return list.length ? tell(list) : { text: "Neleri sevdiğinizi bilmiyorum. Söylerseniz aklımda tutarım", unknown: true };
  }
  if (/^(?:ben )?(?:ne|neler|neleri|neyi) (?:yapmayi )?(sevmem|sevmiyorum|sevmedigimi biliyor musun)$/.test(t)) {
    const list = notes.filter((n) => /\b(sevme|sevmi|nefret|hoslanma|hoslanmi)\w*/.test(fold(n)));
    return list.length ? tell(list) : { text: "Neleri sevmediğinizi bilmiyorum. Söylerseniz aklımda tutarım", unknown: true };
  }

  if (/^hangi takimi tutuyorum$|^tuttugum takim (ne|hangisi)$/.test(t)) {
    const found = newest.find((n) => /^tuttugum takim /.test(fold(n)));
    return found ? tell([found]) : { text: "Hangi takımı tuttuğunuzu bilmiyorum. Söylerseniz aklımda tutarım", unknown: true, ask: "Tuttuğum takım" };
  }
  if (/\b(kacinci sinif\w*|hangi sinif\w*|kaca gidiyorum)\b/.test(t)) {
    const found = newest.find((n) => /\bsinif/.test(fold(n)) && !dated([n]).length);
    return found ? tell([found]) : { text: "Kaçıncı sınıfta olduğunuzu bilmiyorum. Söylerseniz aklımda tutarım", unknown: true };
  }
  if (/\b(hangi okul\w*|okulum(un)? (adi )?(ne|neresi|hangisi)|nerede okuyorum)\b/.test(t)) {
    const found = newest.find((n) => keyOf(n) === "okul" || keyOf(n) === "okulum");
    return found ? tell([found]) : { text: "Okulunuzu bilmiyorum. Söylerseniz aklımda tutarım", unknown: true, ask: "Okulum" };
  }
  if (/\b(neye alerjim|alerjim (var mi|ne|neydi|neye)|alerjilerim)\b/.test(t)) {
    const list = notes.filter((n) => /\balerji/.test(fold(n)));
    return list.length ? tell(list) : { text: "Bana bir alerjinizden söz etmediniz. Varsa söyleyin, aklımda tutayım", unknown: true };
  }
  if (/^kac yasindayim$/.test(t)) {
    const found = newest.find((n) => /\byasindayim$/.test(fold(n)));
    return found && !notes.some((n) => keyOf(n) === "dogum") ? tell([found]) : null;
  }

  // Yeri söylenen eşya: "Anahtar nerede?", "Anahtarı nereye koymuştum?"
  const where = /^(.+?) (?:nerede|nerde|nereye (?:koydum|koymustum|biraktim|park ettim|sakladim)|nerde kaldi|nerede kaldi|nere(?:de|ye) (?:yaziyor|yaziyordu|yazmistim|yazdim|duruyor|duruyordu))(?: hatirliyor musun| biliyor musun)?$/.exec(t);
  if (where) {
    const thing = where[1]!.split(" ").at(-1)!;
    const found = newest.find((n) => {
      const put = PUT.exec(fold(n));
      return put && alike(put[1]!.split(" ").at(-1)!, thing);
    });
    if (found) return tell([found]);
    if (/\bkoy|\bbirak|\bpark|\bsakla/.test(t)) return { text: "Nereye koyduğunuzu bana söylememiştiniz. Bir dahakine söylerseniz aklımda tutarım", unknown: true };
  }

  // Tarihi olan işler
  const events = dated(notes);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const ahead = events.filter((e) => e.day >= today);
  const list = (some: Dated[]) => ({ text: some.map((e) => `${cap(dayName(e.day, now))} ${toYou(e.what)}`).join(". ") });
  const plan = /\b(neyim var|ne var|neler var|ne yapacagim|ne yapacaktim|planim (ne|var mi|neydi)|programim (ne|nasil|var mi)|planlarim\w*|isim var mi|bir seyim var mi|bir sey var mi|ne isim var)$/.test(t);
  if (plan && (/\b(plan|program)\w*/.test(t) || dayIn(text, now) || /\b(bu hafta|yakinda)\b/.test(t)) && !/\b(film|sinema|televizyon|tv|haber|gundem)\w*\b/.test(t)) {
    const day = /\bbu hafta\b/.test(t) ? null : dayIn(text, now)?.date;
    const some = day ? ahead.filter((e) => e.day.getTime() === day.getTime()) : ahead.filter((e) => !/\bbu hafta\b/.test(t) || e.day.getTime() - today.getTime() < 7 * 86_400_000).slice(0, 5);
    return some.length ? list(some) : { text: `${day ? cap(dayName(day, now)) : /bu hafta/.test(t) ? "Bu hafta" : "Yakında"} için bana söylediğiniz bir plan yok` };
  }
  const when = /^(?:benim )?(.+?) (?:ne zaman(?:di)?|hangi gun(?:du)?|kacta(?:ydi)?|saat kacta(?:ydi)?)$/.exec(t);
  const left = /^(?:benim )?(.+?) (?:kac gun|ne kadar)(?: \S+)? (?:kaldi|var)$/.exec(t);
  if ((when || left) && !/\b(gunes|gun|hava|dog\w+)\b/.test((when ?? left)![1]!)) {
    const asked = meaningful((when ?? left)![1]!);
    const hit = (some: Dated[]) => some.filter((e) => asked.length > 0 && asked.every((a) => fold(e.what).split(" ").some((b) => alike(a, b))));
    const next = hit(ahead);
    if (next.length) {
      const days = Math.round((next[0]!.day.getTime() - today.getTime()) / 86_400_000);
      return left && days > 0 ? { text: `${days} gün var: ${list(next.slice(0, 1)).text}` } : list(next.slice(0, 3));
    }
    const past = hit(events).at(-1);
    if (past) return { text: `${cap(longDay(past.day))} günüydü, geçti` };
    // "Sınavım ne zaman?": kişisel ama söylenmemiş
    if (/^\S+ ?\S*[iu]m$/.test((when ?? left)![1]!) && !kinOf(asked.at(-1) ?? "") && !/^dogum/.test(t) && calendar(text, now) === null) return { text: "Onun tarihini bana söylememiştiniz. Söylerseniz aklımda tutarım", unknown: true };
  }

  // "Babamın adı ne?", "Burcum ne?": bilinmiyorsa söylenmesini ister.
  const trait = new RegExp(`^(?:benim )?((?:\\S+ ){0,2}\\S+n) (${TRAITS}) (?:ne|nedir|neydi|kim|hangisi|kac)$`).exec(t);
  const mine = new RegExp(`^(?:benim )?(${MINE}|adim|ismim) (?:ne|nedir|neydi|kim|kimdi|hangisi|kac|kacti|neresi)$`).exec(t);
  if (trait || mine) {
    const probe = `${trait ? `${trait[1]} ${trait[2]}` : mine![1]!.replace("ismim", "adim")} x`;
    const key = keyOf(probe);
    const found = key && newest.find((n) => keyOf(n) === key);
    // Yakınların adını `recall` daha iyi söyler.
    if (found) return { ...tell([found]), ...(trait && { unknown: true as const }) };
    if (mine?.[1] === "burcum") {
      const born = newest.map((n) => (keyOf(n) === "dogum" ? dateIn(n) : null)).find(Boolean);
      if (born) return { text: `Doğum gününüze göre burcunuz ${zodiac(born.month, born.day)}` };
    }
    if (mine || (trait && !/dogum|yasi/.test(trait[2]!) && (kinOf(trait[1]!.split(" ").at(-1)!) || /m[iu]n$/.test(trait[1]!)))) {
      const size = (trait ? `${trait[1]} ${trait[2]}` : mine![1]!).split(" ").length;
      const what = strip(text).split(/\s+/).filter((x) => !/^(benim|peki|jarvis|velmor)$/.test(fold(x))).slice(0, size).join(" ");
      return { text: `${cap(objectOf(toYou(what)))} bilmiyorum. Söylerseniz aklımda tutarım`, unknown: true, ask: cap(what) };
    }
  }

  // "Kardeşim var mı?", "Kaç kardeşim var?"
  const have = /^(?:benim )?(?:kac (?:tane )?)?(\S+m) var(?: mi)?$/.exec(t);
  if (have && isQuestion(text)) {
    const some = notes.filter((n) => /\b(var|yok)$/.test(fold(n)) && fold(n).split(" ").some((x) => alike(x, have[1]!)));
    if (some.length) return tell(some);
  }
  return null;
}

/** "Babanızın adı" → "babanızın adını" */
function objectOf(s: string): string {
  const v = s.match(/[aıeiouöü]/gi)?.at(-1)?.toLocaleLowerCase("tr") ?? "i";
  const i = { a: "ı", ı: "ı", e: "i", i: "i", o: "u", u: "u", ö: "ü", ü: "ü" }[v]!;
  return /[aıeiouöü]$/i.test(s) ? `${s}n${i}` : `${s}${i}`;
}

function zodiac(month: number, day: number): string {
  const signs: [number, string][] = [[20, "Oğlak"], [19, "Kova"], [21, "Balık"], [20, "Koç"], [21, "Boğa"], [21, "İkizler"], [23, "Yengeç"], [23, "Aslan"], [23, "Başak"], [23, "Terazi"], [22, "Akrep"], [22, "Yay"]];
  return day < signs[month - 1]![0] ? signs[month - 1]![1] : signs[month % 12]![1];
}

// ---- Unutma ----

/** "En sevdiğim rengi unut", "alerjimi hafızandan sil" → aranacak kelimeler; "her şeyi unut" → "all"; "bunu unut" → "last" */
export function forgets(text: string): string[] | "all" | "last" | null {
  const t = fold(text).replace(/^(lutfen|jarvis|velmor|artik) /, "").replace(/ (lutfen|jarvis|velmor|artik)$/, "");
  if (/^unut (bunu|onu|sunu)$/.test(t)) return "last";
  const m = /^(.+?) (?:unut|unutabilirsin|unutur musun|hafizandan sil|hafizandan cikar|aklindan cikar|aklindan sil)$/.exec(t);
  if (!m) return /^(hafizani|hafizayi) (sil|temizle|sifirla)$/.test(t) ? "all" : null;
  if (/^(hakkimdaki |hakkimda )?(her ?seyi|hepsini|hakkimda bildiklerini|bildigin her seyi)$/.test(m[1]!)) return "all";
  if (/^(bunu|onu|sunu|son soyledigimi|az once soyledigimi)$/.test(m[1]!)) return "last";
  const list = m[1]!.split(" ").filter((x) => !/^(benim|en|bilgisini|bilgiyi|oldugunu|soyledigim|soyledigimi|hakkindaki)$/.test(x));
  return list.length && list.length <= 5 ? list : null;
}

/** Notta bu kelimelerin hepsi geçiyor mu? */
export const mentions = (note: string, wanted: string[]): boolean => {
  const have = fold(note).split(" ");
  return wanted.every((x) => have.some((y) => alike(x, y)));
};
