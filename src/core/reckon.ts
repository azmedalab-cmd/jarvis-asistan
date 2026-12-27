import { dateIn, span } from "./about";
import { firstNumber, numberAt, spaced, spokenNumber } from "./numbers";
import { fold } from "./text";

/** Hesap, birim çevirme, takvim ve saat. Hepsi internetsizdir; anlaşılmayan söz `null` döner. */

// ---- Hesap ----

const NOISE = /^(kac|kadar|kactir|eder|yapar|ediyor|yapiyor|ne|sonucu|sonuc|hesapla|hesaplar|misin|esittir|esit|peki|acaba|lutfen|hadi|bitte|please|was|ist|what|is|what's|durch)$/;
const PRODUCT: Record<string, (a: number, b: number) => number> = {
  carpi: (a, b) => a * b, kere: (a, b) => a * b, defa: (a, b) => a * b, bolu: (a, b) => a / b,
  mal: (a, b) => a * b, times: (a, b) => a * b, geteilt: (a, b) => a / b,
};
const SUM: Record<string, (a: number, b: number) => number> = { arti: (a, b) => a + b, eksi: (a, b) => a - b, plus: (a, b) => a + b, minus: (a, b) => a - b };
const MONEY_WORD = /^(lira\w*|tl\w*|dolar\w*|euro\w*|kilo\w*|kisi\w*|puan\w*|soru\w*)$/;

/** "12 çarpı 7", "200'ün yüzde 15'i", "144'ün karekökü", "(3+5)*2"; hesap değilse `null`. */
export function calculate(text: string): number | null {
  const plain = spaced(text)
    .replace(/(^|[\s(])-(?=\d)/g, "$1eksi")
    .replace(/\(/g, " parantezac ")
    .replace(/\)/g, " parantezkapa ")
    .replace(/(\d|kapa)\s*[x×*]\s*(?=\d|parantez)/g, "$1 carpi ")
    .replace(/(\d|kapa)\s*\+\s*(?=\d|parantez)/g, "$1 arti ")
    .replace(/(\d|kapa)\s*-\s*(?=\d|parantez)/g, "$1 eksi ")
    .replace(/(\d|kapa)\s*[÷/]\s*(?=\d|parantez)/g, "$1 bolu ");
  const w = fold(plain).split(" ").filter((x) => x && !NOISE.test(x));
  if (w.length < 2 || w.length > 24) return null;
  const result = named(w) ?? evaluate(w);
  return result !== null && Number.isFinite(result) ? result : null;
}

/** İşlemi sonda söylenen: "5 ile 7'yi çarp", "100'den 37 çıkar", "20'yi 4'e böl" */
function named(w: string[]): number | null {
  const op = /^(carp|topla|ekle|cikar|bol|carpim|toplam|fark|bolum)(?:i|u)?(?:ar?sak|er?sek|irsak|unce|inca|ince|arsam|ersem)?$/.exec(w.at(-1)!)?.[1];
  if (!op) return null;
  const said = w.slice(0, -1).filter((x) => !/^(ile|ve|la|le)$/.test(x));
  const list: { value: number; from: boolean }[] = [];
  for (let i = 0; i < said.length; ) {
    const n = numberAt(said, i) ?? (spokenNumber(said[i]!) === undefined ? null : { value: spokenNumber(said[i]!)!, size: 1 });
    if (!n) return null;
    i += n.size;
    // "100'den", "yüz den"
    const apart = /^[dt][ae]n$/.test(said[i] ?? "");
    list.push({ value: n.value, from: apart || /[dt][ae]n$/.test(said[i - 1]!) });
    if (apart || /^(e|a|ye|ya|i|u|yi|yu|in|un|nin|nun)$/.test(said[i] ?? "")) i++;
  }
  if (list.length < 2) return null;
  const [a, b] = [list[0]!.value, list[1]!.value];
  if (/^(topla|ekle|toplam)/.test(op)) return list.reduce((s, x) => s + x.value, 0);
  if (/^carp/.test(op)) return list.reduce((s, x) => s * x.value, 1);
  if (list.length > 2) return null;
  if (/^bol/.test(op)) return a / b;
  return list[1]!.from && !list[0]!.from ? b - a : a - b;
}

function evaluate(w: string[]): number | null {
  let i = 0;
  let used = false;
  const value = (): number | null => {
    if (w[i] === "parantezac") {
      i++;
      const v = sum();
      return v !== null && w[i++] === "parantezkapa" ? v : null;
    }
    if (w[i] === "eksi" || w[i] === "minus") {
      i++;
      const v = value();
      return v === null ? null : -v;
    }
    if (/^(kare)?kok$/.test(w[i] ?? "")) {
      i++;
      const v = value();
      used = true;
      return v === null ? null : Math.sqrt(v);
    }
    const n = numberAt(w, i);
    if (n) {
      i += n.size;
      return n.value;
    }
    const loose = spokenNumber(w[i] ?? "");
    if (loose === undefined) return null;
    i++;
    return loose;
  };
  const power = (): number | null => {
    let v = value();
    if (v === null) return null;
    for (;;) {
      if (/^(in|un|nin|nun|i|u|si|su)$/.test(w[i] ?? "")) i++;
      if (MONEY_WORD.test(w[i] ?? "") && w[i + 1] === "yuzde") i++;
      const x = w[i] ?? "";
      const times = numberAt(w, i);
      if (/^(uzeri|ussu|uslu)$/.test(x)) {
        i++;
        const p = value();
        if (p === null) return null;
        v = v ** p;
        used = true;
        continue;
      }
      if (/^kare(si|sini)$/.test(x)) v = v * v;
      else if (/^kup(u|unu)$/.test(x)) v = v ** 3;
      else if (/^kare ?kok(u|unu)$|^kok(u|unu)$/.test(x)) v = Math.sqrt(v);
      else if (/^yari(si|sini)$/.test(x)) v = v / 2;
      else if (/^ceyre(gi|gini)$/.test(x)) v = v / 4;
      else if (x === "yuzde") {
        i++;
        const p = value();
        if (p === null) return null;
        v = (v * p) / 100;
        used = true;
        continue;
      } else if (times && /^kat(i|ini)$/.test(w[i + times.size] ?? "")) {
        v = v * times.value;
        i += times.size;
      } else return v;
      i++;
      used = true;
    }
  };
  const chain = (next: () => number | null, ops: typeof SUM) => (): number | null => {
    let v = next();
    while (v !== null && ops[w[i] ?? ""]) {
      const op = ops[w[i++]!]!;
      const b = next();
      used = true;
      v = b === null ? null : op(v, b);
    }
    return v;
  };
  const product = chain(power, PRODUCT);
  const sum = chain(product, SUM);
  const result = sum();
  return used && i === w.length ? result : null;
}

const CURRENCY: [RegExp, string][] = [[/^(lira|tl)/, "lira"], [/^euro/, "euro"], [/^dolar/, "dolar"], [/^sterlin/, "sterlin"]];

/** "45 euroluk oyun yüzde 30 indirimde kaça gelir", "200 lira yüzde 18 KDV" */
export function discount(text: string): string | null {
  const w = fold(spaced(text)).split(" ");
  const at = w.indexOf("yuzde");
  const rate = at < 0 ? null : numberAt(w, at + 1);
  const off = w.some((x) => /^indirim/.test(x));
  if (!rate || w.length > 16 || (!off && !w.some((x) => /^(zam|kdv|vergi)/.test(x)))) return null;
  for (let i = 0; i < w.length; i++) {
    if (i >= at && i <= at + rate.size) continue;
    const n = numberAt(w, i);
    if (!n) continue;
    const unit = CURRENCY.find(([re]) => re.test(w[i + n.size] ?? ""))?.[1];
    const by = (n.value * rate.value) / 100;
    const total = off ? n.value - by : n.value + by;
    const money = (x: number) => `${x.toLocaleString("tr-TR", { minimumFractionDigits: Number.isInteger(x) ? 0 : 2, maximumFractionDigits: 2 })}${unit ? ` ${unit}` : ""}`;
    return `${money(total)} eder; ${off ? "indirim" : "fark"} ${money(by)}`;
  }
  return null;
}

/** "3 arkadaş 47 euro 70 sentlik hesabı bölüşeceğiz, kişi başı ne düşüyor" */
export function share(text: string): string | null {
  const t = fold(spaced(text));
  if (!/\bkisi basi\w*\b|\bbolus\w*|\bbolus/.test(t)) return null;
  const w = t.split(" ");
  let people: number | undefined, whole: number | undefined, part = 0, unit = "";
  for (let i = 0; i < w.length; i++) {
    const n = numberAt(w, i);
    if (!n) continue;
    const next = w[i + n.size] ?? "";
    const money = CURRENCY.find(([re]) => re.test(next));
    if (/^(kisi|arkadas|insan)/.test(next)) people ??= n.value;
    else if (/^(sent|kurus|cent)/.test(next)) part = n.value / 100;
    else if (money) [whole, unit] = [n.value, money[1]];
    i += n.size - 1;
  }
  if (!people || !whole || !Number.isInteger(people)) return null;
  const each = (whole + part) / people;
  return `Kişi başı ${each.toLocaleString("tr-TR", { minimumFractionDigits: Number.isInteger(each) ? 0 : 2, maximumFractionDigits: 2 })} ${unit}`;
}

// ---- Birimler ----

type Dim = "uzunluk" | "agirlik" | "hacim" | "sure" | "veri" | "alan" | "ay";
const YEAR = 365 * 86400;
const UNITS: [string, Dim, number, string][] = [
  ["milimetre|mm", "uzunluk", 0.001, "milimetre"], ["santimetre|santim|cm", "uzunluk", 0.01, "santimetre"], ["kilometre|km", "uzunluk", 1000, "kilometre"],
  ["metre|m", "uzunluk", 1, "metre"], ["inc|inch", "uzunluk", 0.0254, "inç"], ["fit|feet|foot", "uzunluk", 0.3048, "fit"], ["yarda", "uzunluk", 0.9144, "yarda"], ["mil|mile", "uzunluk", 1609.344, "mil"],
  ["miligram|mg", "agirlik", 1e-6, "miligram"], ["gram|gr|g", "agirlik", 0.001, "gram"], ["kilogram|kilo|kg", "agirlik", 1, "kilogram"], ["ton", "agirlik", 1000, "ton"], ["pound|libre", "agirlik", 0.45359237, "pound"], ["ons", "agirlik", 0.0283495, "ons"],
  ["mililitre|ml", "hacim", 0.001, "mililitre"], ["santilitre|cl", "hacim", 0.01, "santilitre"], ["litre|lt|l", "hacim", 1, "litre"], ["metrekup", "hacim", 1000, "metreküp"], ["galon", "hacim", 3.78541, "galon"],
  ["saniye|sn", "sure", 1, "saniye"], ["dakika|dk", "sure", 60, "dakika"], ["saat", "sure", 3600, "saat"], ["gun", "sure", 86400, "gün"], ["hafta", "sure", 604800, "hafta"], ["yil|sene", "sure", YEAR, "yıl"], ["yuzyil|asir", "sure", 100 * YEAR, "yüzyıl"], ["ay", "ay", 1, "ay"],
  ["kilobayt|kb", "veri", 1, "kilobayt"], ["megabayt|mb", "veri", 1024, "megabayt"], ["gigabayt|gb|giga", "veri", 1024 ** 2, "gigabayt"], ["terabayt|tb|tera", "veri", 1024 ** 3, "terabayt"],
  ["metrekare", "alan", 1, "metrekare"], ["kilometrekare", "alan", 1e6, "kilometrekare"], ["donum", "alan", 1000, "dönüm"], ["hektar", "alan", 1e4, "hektar"],
];
/** Ek yalnızca uzun adlara bitişik gelebilir: "gün" sözü "g-ün" (gram) değildir. */
const UNIT_RE = UNITS.map(([names, dim, size, say]) => {
  const long = names.split("|").filter((x) => x.length > 2);
  const end = "(?:[dt][ae]|n?[iu]n|[iu]|y?[ae])";
  return { re: new RegExp(`^(?:${names})(?:'${end})?$${long.length ? `|^(?:${long.join("|")})${end}$` : ""}`), dim, size, say };
});
const unitOf = (word: string | undefined) => UNIT_RE.find((u) => u.re.test(word ?? ""));
const say = (x: number) => x.toLocaleString("tr-TR", { maximumFractionDigits: Math.abs(x) < 1 ? 6 : 2 });

/** "3 saat kaç dakika", "100 fahrenheit kaç derece", "bir yılda kaç gün var" */
export function convert(text: string): string | null {
  const w = fold(spaced(text)).split(" ").filter((x) => !/^(peki|acaba|tam|olarak|tane|eder|yapar|ediyor|yapiyor|olur|var|vardir|bulunur|icinde|kactir)$/.test(x));
  const at = w.indexOf("kac");
  if (at < 0 || w.length > 7 || !w[at + 1]) return null;
  const rest = [...w.slice(0, at), ...w.slice(at + 2)];
  const n = numberAt(rest, 0);
  const amount = n?.value ?? 1;
  const unit = rest.slice(n?.size ?? 0).join(" ");
  const target = w[at + 1]!;
  const heat = (x: string) => (/^fahrenheit\w*$/.test(x) ? "F" : /^(derece|santigrat|celsius|selsiyus)( (santigrat|celsius))?\w*$/.test(x) ? "C" : undefined);
  if (n && heat(unit) && heat(target) && heat(unit) !== heat(target)) {
    const c = heat(unit) === "F";
    return `${say(amount)} ${c ? "fahrenheit" : "derece"} ${say(Math.round((c ? ((amount - 32) * 5) / 9 : (amount * 9) / 5 + 32) * 10) / 10)} ${c ? "derece" : "fahrenheit"} eder`;
  }
  if (unit.includes(" ")) return null;
  const from = unitOf(unit);
  const to = unitOf(target);
  if (!from || !to || from === to) return null;
  const years = from.say === "yıl" ? amount : from.say === "yüzyıl" ? amount * 100 : undefined;
  if (to.dim === "ay") return years ? `${say(amount)} ${from.say} ${say(years * 12)} ay eder` : null;
  if (from.dim === "ay") {
    if (to.say === "gün") return amount === 1 ? "Bir ay 28 ile 31 gün arasında sürer; çoğu ay 30 ya da 31 gündür" : `${say(amount)} ay yaklaşık ${say(Math.round(amount * 30.44))} gün eder`;
    if (to.say === "hafta") return `${say(amount)} ay yaklaşık ${say(Math.round(amount * 4.35 * 10) / 10)} hafta eder`;
    return to.say === "yıl" ? `${say(amount)} ay ${say(amount / 12)} yıl eder` : null;
  }
  if (from.dim !== to.dim) return null;
  if (years === 1 && to.say === "gün") return "Bir yılda 365 gün var; dört yılda bir gelen artık yıllarda 366";
  if (years === 1 && to.say === "hafta") return "Bir yılda 52 hafta ve 1 gün var";
  return `${say(amount)} ${from.say} ${say((amount * from.size) / to.size)} ${to.say} eder`;
}

// ---- Takvim ----

const DAY = 86_400_000;
const WEEK = ["pazar", "pazartesi", "sali", "carsamba", "persembe", "cuma", "cumartesi"];
const at = (d: Date, days: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
const between = (a: Date, b: Date) => Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / DAY);
export const longDay = (d: Date, year = true) => d.toLocaleDateString("tr-TR", { day: "numeric", month: "long", ...(year && { year: "numeric" }), weekday: "long" });

/** Sözde geçen gün: "yarın", "cumartesi günü", "3 gün sonra", "25 Ocak'ta". `from`, `to`: kapladığı kelimeler. */
export function dayIn(text: string, now: Date): { date: Date; from: number; to: number } | null {
  const w = fold(text).split(" ");
  const found = (date: Date, from: number, size: number) => {
    let to = from + size;
    if (/^gun(u|leri)?$/.test(w[to] ?? "")) to++;
    return { date, from, to };
  };
  for (let i = 0; i < w.length; i++) {
    const x = w[i]!;
    const bare = x.split("'")[0]!;
    if (/^bugun(ku)?$/.test(x)) return { date: at(now, 0), from: i, to: i + 1 };
    if (/^yarin(ki)?$/.test(x)) return { date: at(now, 1), from: i, to: i + 1 };
    if (x === "dun") return { date: at(now, -1), from: i, to: i + 1 };
    if (/^(obur|ertesi)$/.test(x) && /^gun/.test(w[i + 1] ?? "")) return { date: at(now, 2), from: i, to: i + 2 };
    if (/^(evvelki|evvelsi)$/.test(x) && /^gun/.test(w[i + 1] ?? "")) return { date: at(now, -2), from: i, to: i + 2 };
    const n = numberAt(w, i);
    const step = n && /^(gun|hafta|ay|yil|sene)$/.exec(w[i + n.size] ?? "")?.[1];
    const way = step ? /^(sonra|sonraki|sonrasi|once|onceki)\w*$/.exec(w[i + n!.size + 1] ?? "")?.[1] : undefined;
    if (n && step && way && Number.isInteger(n.value)) {
      const by = n.value * (/^once/.test(way) ? -1 : 1);
      const date =
        step === "gun" || step === "hafta"
          ? at(now, by * (step === "hafta" ? 7 : 1))
          : new Date(now.getFullYear() + (step === "ay" ? 0 : by), now.getMonth() + (step === "ay" ? by : 0), now.getDate());
      return { date, from: i, to: i + n.size + 2 };
    }
    const next = /^(haftaya|gelecek|onumuzdeki|bu|gecen)$/.test(x);
    const name = (y: string | undefined) => WEEK.findIndex((d) => new RegExp(`^${d}(?:ya|ye|yi|si|a|e|i|n?[iu]n|da|de|ta)?$`).test((y ?? "").split("'")[0]!));
    const day = name(next ? w[i + 1] : x);
    // "Pazar" alışveriş yeri de olabilir: "pazara gidiyorum" gün sayılmaz.
    if (day >= 0 && !(day === 0 && /^pazara$/.test(bare))) {
      const ahead = (day - now.getDay() + 7) % 7;
      const by = x === "gecen" ? ahead - 7 : x === "haftaya" ? ahead + (ahead + ((now.getDay() + 6) % 7) < 7 ? 7 : 0) : ahead || (x === "bu" ? 0 : 7);
      return found(at(now, by), i, next ? 2 : 1);
    }
    if (x === "haftaya") return found(at(now, 7), i, 1);
    if (x === "ayin") {
      const d = numberAt(w, i + 1);
      if (d && Number.isInteger(d.value) && d.value >= 1 && d.value <= 31) {
        const month = d.value >= now.getDate() ? now.getMonth() : now.getMonth() + 1;
        return found(new Date(now.getFullYear(), month, d.value), i, 1 + d.size);
      }
    }
  }
  const exact = dateIn(text);
  if (!exact) return null;
  const size = exact.year ? 3 : 2;
  const from = w.findIndex((x) => Number(x) === exact.day);
  let date = new Date(exact.year ?? now.getFullYear(), exact.month - 1, exact.day);
  if (!exact.year && date < at(now, 0)) date = new Date(now.getFullYear() + 1, exact.month - 1, exact.day);
  return found(date, Math.max(0, from), size);
}

/** Bilinen günler: sözdeki ad → bir sonraki tarihi. Dini bayramlar takvimden hesaplanır, bir gün oynayabilir. */
const nth = (year: number, month: number, day: number, n: number) => new Date(year, month, 1 + ((day - new Date(year, month, 1).getDay() + 7) % 7) + 7 * (n - 1));
const fixed = (month: number, day: number) => (y: number) => new Date(y, month - 1, day);
const SPECIAL: [RegExp, string, (year: number) => Date][] = [
  [/\byil ?bas\w*|\byeni yil\w*/, "Yılbaşına", fixed(1, 1)],
  [/\bsevgililer gun\w*/, "Sevgililer Günü'ne", fixed(2, 14)],
  [/\bkadinlar gun\w*/, "Kadınlar Günü'ne", fixed(3, 8)],
  [/\bcocuk bayram\w*/, "Çocuk Bayramı'na", fixed(4, 23)],
  [/\bgenclik (ve spor )?bayram\w*/, "Gençlik Bayramı'na", fixed(5, 19)],
  [/\bzafer bayram\w*/, "Zafer Bayramı'na", fixed(8, 30)],
  [/\bcumhuriyet bayram\w*/, "Cumhuriyet Bayramı'na", fixed(10, 29)],
  [/\bogretmenler gun\w*/, "Öğretmenler Günü'ne", fixed(11, 24)],
  [/\bnoel\w*/, "Noel'e", fixed(12, 25)],
  [/\bcadilar bayram\w*/, "Cadılar Bayramı'na", fixed(10, 31)],
  [/\banneler gun\w*/, "Anneler Günü'ne", (y) => nth(y, 4, 0, 2)],
  [/\bbabalar gun\w*/, "Babalar Günü'ne", (y) => nth(y, 5, 0, 3)],
  [/\b(ilk ?bahar|bahar)\w*/, "İlkbahara", fixed(3, 21)],
  [/\bson ?bahar\w*/, "Sonbahara", fixed(9, 23)],
  [/\byaza\b|\byaz (mevsimi|tatili)\w*/, "Yaza", fixed(6, 21)],
  [/\bkisa\b|\bkis mevsimi\w*/, "Kışa", fixed(12, 21)],
];

/** Ramazan (10. ayın 1'i) ve Kurban (12. ayın 10'u) bayramının bir sonraki ilk günü */
function eid(now: Date, month: number, day: number): Date | undefined {
  try {
    const f = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", { month: "numeric", day: "numeric" });
    for (let i = 0; i < 385; i++) {
      const d = at(now, i);
      const p = f.formatToParts(d);
      if (Number(p.find((x) => x.type === "month")?.value) === month && Number(p.find((x) => x.type === "day")?.value) === day) return d;
    }
  } catch {
    // Bu takvimi bilmeyen tarayıcı
  }
  return undefined;
}

const SEASONS = ["kış", "kış", "ilkbahar", "ilkbahar", "ilkbahar", "yaz", "yaz", "yaz", "sonbahar", "sonbahar", "sonbahar", "kış"];
const cap = (s: string) => s.charAt(0).toLocaleUpperCase("tr") + s.slice(1);
const COUNTING = /\b(?:kac (saniye|dakika|saat|gun|hafta|ay)|ne kadar)(?: \S+){0,2} (?:var|kal\w+)$|\b(?:kac (saniye|dakika|saat|gun|hafta|ay)|ne kadar)$/;

/** Takvim soruları: "3 gün sonra günlerden ne", "29 Ekim hangi güne denk geliyor", "yılbaşına kaç gün var" */
export function calendar(text: string, now: Date): string | null {
  const t = fold(text).replace(/^(peki|acaba|simdi) /, "");
  if (t.split(" ").length > 10) return null;
  if (/^(hangi yil(dayiz|da yasiyoruz)?|(bu )?yil(imiz)? kac|bu yil hangi yil|kac yilindayiz)$/.test(t)) return `${now.getFullYear()} yılındayız`;
  if (/^(hangi aydayiz|hangi ay|kacinci aydayiz)$/.test(t)) return `${cap(now.toLocaleDateString("tr-TR", { month: "long" }))} ayındayız`;
  if (/^hangi mevsim(deyiz)?$/.test(t)) return `${cap(SEASONS[now.getMonth()]!)} mevsimindeyiz`;
  if (/^hangi gun(deyiz)?$/.test(t)) return `Bugün ${longDay(now)}`;

  // "2030 yılına kaç yıl var"
  const until = /^(\d{4}) (?:yilina|senesine)? ?kac (?:yil|sene) (?:var|kaldi)$/.exec(t);
  if (until && Number(until[1]) > now.getFullYear()) return `${until[1]} yılına ${Number(until[1]) - now.getFullYear()} yıl var`;

  // "Noel ne zaman?", "Ramazan ne zaman başlıyor?"
  const when = /^(?:bu yil |bu sene )?(.+?) (?:ne zaman|hangi gun|ayin kacinda|kacinda)(?: basliyor| basliyo| baslar| baslayacak| bitiyor)?$/.exec(t)?.[1];
  if (when) {
    const kurban = /^kurban( bayrami)?$/.test(when);
    const fast = /^ramazan( ayi)?$/.test(when);
    if (kurban || fast || /^(ramazan|seker) bayrami$/.test(when)) {
      const date = eid(now, kurban ? 12 : fast ? 9 : 10, kurban ? 10 : 1);
      return date ? `${kurban ? "Kurban Bayramı" : fast ? "Ramazan" : "Ramazan Bayramı"} yaklaşık olarak ${longDay(date)} günü başlıyor` : null;
    }
    const day = when.split(" ").length <= 4 ? SPECIAL.find(([re]) => re.test(when)) : undefined;
    if (day) {
      const next = [day[2](now.getFullYear()), day[2](now.getFullYear() + 1)].find((d) => between(now, d) >= 0)!;
      const left = between(now, next);
      return `${longDay(next)}${left > 1 ? `, ${left} gün var` : left ? ", yani yarın" : ", yani bugün"}`;
    }
  }

  const counting = COUNTING.exec(t);
  if (counting) {
    const unit = counting[1] ?? counting[2];
    const left = (date: Date, whose: string, rough = false) => {
      const days = between(now, date);
      if (days < 0) return null;
      if (days === 0) return `${whose.replace(/['’]?(n|y)?[ae]$/u, "")} bugün`;
      const by = !unit || unit === "gun" ? `${days} gün` : span(date.getTime() - now.getTime(), unit);
      return `${whose} ${rough ? "yaklaşık " : ""}${by} var`;
    };
    if (/\bhafta ?sonu\w*/.test(t)) {
      return now.getDay() === 6 || now.getDay() === 0 ? "Zaten hafta sonundayız" : left(at(now, 6 - now.getDay()), "Hafta sonuna");
    }
    if (/\b(ramazan|seker) bayram\w*/.test(t) || /\bkurban bayram\w*/.test(t)) {
      const kurban = /\bkurban/.test(t);
      const date = eid(now, kurban ? 12 : 10, kurban ? 10 : 1);
      return date ? left(date, kurban ? "Kurban Bayramı'na" : "Ramazan Bayramı'na", true) : null;
    }
    const day = SPECIAL.find(([re]) => re.test(t));
    if (day) {
      const [, whose, on] = day;
      const next = [on(now.getFullYear()), on(now.getFullYear() + 1)].find((d) => between(now, d) >= 0)!;
      return left(next, whose);
    }
    const said = clockIn(text);
    if (said && !/\b(dogum|yas)\w*/.test(t)) {
      const target = clockAt(said, now);
      return `Saat ${hhmm(target)} için ${span(target.getTime() - now.getTime(), unit)} var`;
    }
    const date = /\b(dogum|yas)\w*/.test(t) ? null : dayIn(text, now);
    if (date && between(now, date.date) > 0) return `${longDay(date.date, false)} gününe ${!unit || unit === "gun" ? `${between(now, date.date)} gün` : span(date.date.getTime() - now.getTime(), unit)} var`;
    return null;
  }

  const later = /^(.+) (sonra|once) saat kac\w*( olur| olacak)?$/.exec(t);
  if (later) {
    const w = later[1]!.split(" ");
    const n = numberAt(w, 0);
    const unit = n && /^(saat|dakika|dk)$/.exec(w[n.size] ?? "")?.[1];
    if (n && unit && w.length === n.size + 1) return `Saat ${hhmm(new Date(now.getTime() + n.value * (unit === "saat" ? 3600e3 : 60e3) * (later[2] === "once" ? -1 : 1)))}`;
  }

  const wants = /\b(gunlerden (ne|neydi|hangi\w*)|hangi gun\w*( \S+){0,2}|ayin kac\w*|tarih\w* (ne|kac|nedir)|hangi tarih\w*|ne gunu)$/.test(t);
  if (!wants) return null;
  const day = dayIn(text, now);
  if (!day) return null;
  const first = fold(text).split(" ")[day.from]!;
  if (!dateIn(text)) return `${first.startsWith("yarin") ? "Yarın " : first === "dun" ? "Dün " : ""}${longDay(day.date)}`;
  return `${day.date.toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" })} ${day.date.toLocaleDateString("tr-TR", { weekday: "long" })} gününe denk geliyor`;
}

// ---- Saat ----

export interface Clock {
  hour: number;
  minute: number;
  /** "sabah", "akşam" gibi bir söz ya da 13'ten büyük saat, günün hangi yarısı olduğunu belli eder. */
  half?: "am" | "pm";
  from: number;
  to: number;
}

/** "19.30" noktalamada ikiye bölünmesin. */
const joined = (text: string) => text.replace(/\b([01]?\d|2[0-3])[:.]([0-5]\d)(?![.\d])/g, "$1x$2");

export const hhmm = (d: Date): string => d.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });

/** Sözdeki saat: "sabah 7'de", "saat 8 buçukta", "19.30'da", "9'a çeyrek kala". "7 dakika" saat değildir. */
export function clockIn(text: string): Clock | null {
  const w = fold(joined(text)).split(" ");
  const find = (re: RegExp) => w.findIndex((x) => re.test(x));
  const night = find(/^geceyarisi\w*$/) >= 0 ? find(/^geceyarisi\w*$/) : w.findIndex((x, i) => x === "gece" && /^yarisi\w*$/.test(w[i + 1] ?? ""));
  if (night >= 0) return { hour: 0, minute: 0, half: "am", from: night, to: night + (w[night] === "gece" ? 2 : 1) };
  for (let i = 0; i < w.length; i++) {
    const digital = /^(\d{1,2})x(\d\d)(?:'?[a-z]{1,3})?$/.exec(w[i]!);
    const loose = spokenNumber(w[i]!);
    const first = digital ? { value: Number(digital[1]), size: 1 } : (numberAt(w, i) ?? (loose === undefined ? null : { value: loose, size: 1 }));
    // "On ikide", "on birde": eki sonraki sözcük taşır.
    const ones = first?.size === 1 && !/^\d/.test(w[i]!) && (first.value === 10 || first.value === 20) ? spokenNumber(w[i + 1] ?? "") : undefined;
    const n = first && ones && ones < 10 ? { value: first.value + ones, size: 2 } : first;
    if (!n || n.value < 0 || n.value > 24) continue;
    const said = w[i - 1] === "saat";
    const part = w.slice(0, i).filter((x) => x !== "saat").at(-1) ?? "";
    const day = /^(sabah|sabahleyin|sabahin)$/.test(part) ? "sabah" : /^(ogle|oglen|ogleden|ikindi|aksam|aksamleyin|aksamustu)$/.test(part) ? "aksam" : part === "sonra" && w.includes("ogleden") ? "aksam" : /^gece(leyin)?$/.test(part) ? "gece" : "";
    const last = w[i + n.size - 1]!;
    const after = w[i + n.size] ?? "";
    // Saat olduğu bir ipucundan anlaşılmalı: "saat" sözü, gün parçası, "7'de", "8 buçukta", "9'a kadar".
    const locative = /^bucu(?:k|g)?(?:ta|a)$/.test(after) || /(?:\d|x\d\d)'?(?:[dt][ae]|y?[ae])$/.test(last) || (!/^\d/.test(last) && spokenNumber(last) !== undefined && /[ae]$/.test(last));
    if (!digital && !said && !day && !locative) continue;
    // "8'de günlük yaz": ekli sayı miktar değil saattir.
    if (!/\d'?[dt][ae]$/.test(last) && /^(dakika\w*|dk|saniye\w*|saatlik|saat|gun\w*|hafta\w*|ay|yil\w*|kisi\w*|tane|derece\w*|lira\w*|kat|sinif\w*|yas\w*)$/.test(after)) continue;
    let hour = Math.floor(n.value);
    let minute = digital ? Number(digital[2]) : Math.round((n.value - hour) * 60);
    let to = i + n.size;
    if (/^bucu(?:k|g)?(?:ta|a|u)$/.test(after)) {
      minute = 30;
      to++;
    }
    // "9'a çeyrek var", "8'i on geçe"
    const m = numberAt(w, to);
    const dir = m && /^(kala|var|gece|geciyor|gecerken)$/.exec(w[to + m.size] ?? "")?.[1];
    if (m && dir) {
      const by = m.value === 0.25 ? 15 : m.value;
      const total = hour * 60 + (/^(kala|var)$/.test(dir) ? -by : by);
      hour = Math.floor(((total + 1440) % 1440) / 60);
      minute = (total + 1440) % 60;
      to += m.size + 1;
    }
    if (hour === 24) hour = 0;
    const half = hour > 12 || hour === 0 ? (hour === 0 ? "am" : "pm") : day === "sabah" ? "am" : day === "aksam" ? "pm" : day === "gece" ? (hour >= 8 && hour < 12 ? "pm" : "am") : undefined;
    let from = i;
    while (from > 0 && /^(saat|sabah\w*|ogle\w*|ikindi|aksam\w*|gece\w*|sonra)$/.test(w[from - 1]!)) from--;
    return { hour: half === "pm" && hour < 12 ? hour + 12 : half === "am" && hour === 12 ? 0 : hour, minute, ...(half && { half }), from, to };
  }
  return null;
}

/** Saatin bir sonraki gelişi. Yarısı söylenmediyse önce hangisi gelecekse o. `day`: söylenen gün. */
export function clockAt(c: Clock, now: Date, day?: Date, morning = false): Date {
  const on = (d: Date, hour: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), hour, c.minute);
  const hours = c.half ? [c.hour] : [c.hour % 12, (c.hour % 12) + 12];
  if (day && between(now, day) > 0) return on(day, c.half ? c.hour : morning || c.hour >= 7 ? c.hour : c.hour + 12);
  const list = (morning && !c.half ? [c.hour] : hours).flatMap((h) => [on(now, h), on(at(now, 1), h)]);
  return list.filter((d) => d > now).sort((a, b) => a.getTime() - b.getTime())[0]!;
}

const WAKE = /\b(uyandir\w*|kaldir beni|beni kaldir)\b/;
const ALARM = /\b(alarm\w*|hatirlat\w*|haber ver\w*|uyar\w*|zamanlayici\w*)\b/;
const ALARM_FILLER = /^(icin|bana|beni|bir|lutfen|kur|kurar|misin|ayarla|ver|haber|hatirlat\w*|alarm\w*|uyandir\w*|uyar\w*|kaldir|zamanlayici\w*|saat|sabah|aksam|olunca|gelince|tam|gunu|gun|jarvis|velmor)$/;

/** "Sabah 7'de beni uyandır", "saat 8 buçukta ilaç içmemi hatırlat" */
export function parseAlarm(text: string, now: Date): { at: Date; label: string; wake: boolean } | null {
  const t = fold(text);
  const wake = WAKE.test(t);
  if (!wake && !ALARM.test(t)) return null;
  const c = clockIn(text);
  if (!c) return null;
  const day = dayIn(joined(text), now);
  const tokens = text.trim().replace(/[.!?]+$/, "").split(/\s+/).filter((x) => fold(x));
  // Saat ve gün kelimeleri "19.30" gibi yazımlarda da aynı sırada kalır.
  const label = tokens.filter((x, i) => !(i >= c.from && i < c.to) && !(day && i >= day.from && i < day.to) && !ALARM_FILLER.test(fold(x))).join(" ");
  return { at: clockAt(c, now, day?.date, wake), label: label || (wake ? "uyanma vakti" : ""), wake };
}

/** Sözde bir sayı varsa; hiç yoksa `undefined` */
export const numberIn = (text: string): number | undefined => firstNumber(fold(spaced(text)).split(" "));
