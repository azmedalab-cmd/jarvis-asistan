import { spaced } from "./numbers";
import { tokensOf } from "./relations";
import { fold } from "./text";
import type { Lang } from "./types";

/**
 * Hesap, birim ve tarih: üç dilde. Türkçede önce `reckon.ts` bakar, burası onun tanımadığını tamamlar
 * ("900'ün üçte ikisi"); Almanca ve İngilizcenin tamamı buradadır. Anlaşılmayan söz `null` döner.
 */

const LOCALE = { tr: "tr-TR", de: "de-DE", en: "en-GB" } as const;
const by = <T>(lang: Lang, tr: T, de: T, en: T): T => ({ tr, de, en })[lang];
const show = (x: number, lang: Lang, digits = 4) => (Math.round(x * 1e9) / 1e9).toLocaleString(LOCALE[lang], { maximumFractionDigits: Math.abs(x) < 0.01 ? 8 : digits });

// ---- Söylenen sayılar ----

const EN: Record<string, number> = Object.fromEntries("zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ").map((x, i) => [x, i]));
"twenty thirty forty fifty sixty seventy eighty ninety".split(" ").forEach((x, i) => (EN[x] = 20 + i * 10));
const DE: Record<string, number> = Object.fromEntries("null eins zwei drei vier funf sechs sieben acht neun zehn elf zwolf dreizehn vierzehn funfzehn sechzehn siebzehn achtzehn neunzehn".split(" ").map((x, i) => [x, i]));
"zwanzig dreissig vierzig funfzig sechzig siebzig achtzig neunzig".split(" ").forEach((x, i) => (DE[x] = 20 + i * 10));
DE.ein = 1;

function german(word: string): number | undefined {
  if (word in DE) return DE[word];
  const thousand = /^(.*)tausend(.*)$/.exec(word);
  if (thousand) return part(thousand[1]!, 1, 1000, thousand[2]!);
  const hundred = /^(.*)hundert(?:und)?(.*)$/.exec(word);
  if (hundred) return part(hundred[1]!, 1, 100, hundred[2]!);
  const tens = /^(.+)und(.+)$/.exec(word);
  const [a, b] = tens ? [DE[tens[1]!], DE[tens[2]!]] : [];
  return a !== undefined && b !== undefined && a < 10 && b >= 20 ? a + b : undefined;
}
function part(head: string, none: number, size: number, tail: string): number | undefined {
  const a = head ? german(head) : none;
  const b = tail ? german(tail) : 0;
  return a === undefined || b === undefined ? undefined : a * size + b;
}

/** Sayı sözlerini rakama çevirir: "dreiundzwanzig" → "23", "one hundred and five" → "105" */
function digits(w: string[], lang: Lang): string[] {
  if (lang === "tr") return w;
  const out: string[] = [];
  for (let i = 0; i < w.length; i++) {
    if (lang === "de") {
      // "ein Drittel", "eine Hälfte" ve "ein Pulli" sayı değildir.
      const n = w[i] === "ein" ? undefined : german(w[i]!);
      out.push(n === undefined ? w[i]! : String(n));
      continue;
    }
    let total = 0;
    let group = 0;
    let j = i;
    for (let last = 1000; j < w.length; j++) {
      const x = w[j]!;
      const v = EN[x];
      if (v !== undefined && (j === i || v < last)) {
        group += v;
        last = v >= 20 ? 10 : 0;
      } else if (x === "hundred" && j > i) [group, last] = [(group || 1) * 100, 100];
      else if (/^(?:thousand|million)$/.test(x) && j > i) [total, group, last] = [total + (group || 1) * (x === "million" ? 1e6 : 1e3), 0, 1000];
      else if (x === "and" && last === 100 && EN[w[j + 1] ?? ""] !== undefined) continue;
      else break;
    }
    if (j > i) {
      out.push(String(total + group));
      i = j - 1;
    } else out.push(w[i]!);
  }
  return out;
}

/** Sayılar rakamla, noktalar `.` ile yazılmış, sadeleştirilmiş kelimeler */
function read(text: string, lang: Lang): string[] {
  let t = text.replace(/[’`´]/g, "'").replace(/^(what|how|who)'s\b/i, "$1s").replace(/(\d)\s*[x×*]\s*(?=\d)/gi, "$1 * ").replace(/(\d)\s*([+/÷:^])\s*(?=\d)/g, (_, a, o) => `${a} ${o === "÷" || o === ":" ? "/" : o} `).replace(/(\d)\s*-\s*(?=\d)/g, "$1 - ").replace(/(\d)\s*(?:%|percent\b|prozent\b)/gi, "$1 prozent ");
  // İngilizcede 1,000 bindir; Türkçe ve Almancada 1.000 bindir.
  t = lang === "en" ? t.replace(/(\d),(?=\d{3}(?!\d))/g, "$1").replace(/(\d),(?=\d)/g, "$1.") : t.replace(/(\d)\.(?=\d{3}(?!\d))/g, "$1").replace(/(\d),(?=\d)/g, "$1.");
  t = t.replace(/(\d)(?=[a-zäöü°€$])/gi, "$1 ").replace(/[€]/g, " euro ").replace(/[$]/g, " dollar ").replace(/°/g, " ").replace(/²/g, "2").replace(/³/g, "3");
  // `fold` noktayı ve işlem işaretlerini siler: onlar önce söze çevrilir.
  t = t.replace(/(\d)\.(\d)/g, "$1nokta$2").replace(/ \* /g, " zmal ").replace(/ \+ /g, " zplus ").replace(/ - /g, " zminus ").replace(/ \/ /g, " zdurch ").replace(/ \^ /g, " zhoch ");
  const w = fold(t).split(" ").filter(Boolean).map((x) => x.replace(/^(\d+)nokta(\d+)/, "$1.$2"));
  return digits(w, lang);
}

// ---- Hesap ----

/** Yalnızca sayı ve + - * / ^ √ ( ) içeren metnin değeri */
function evaluate(expression: string): number | null {
  const t = expression.match(/\d+(?:\.\d+)?|[-+*/^√()]/g);
  if (!t || t.join("") !== expression.replace(/\s+/g, "")) return null;
  let i = 0;
  const atom = (): number => {
    const x = t[i++];
    if (x === "(") {
      const v = sum();
      return t[i++] === ")" ? v : NaN;
    }
    if (x === "√") return Math.sqrt(atom());
    if (x === "-") return -atom();
    return x === undefined ? NaN : Number(x);
  };
  const power = (): number => {
    const v = atom();
    return t[i] === "^" ? (i++, v ** power()) : v;
  };
  const product = (): number => {
    let v = power();
    while (t[i] === "*" || t[i] === "/") v = t[i++] === "*" ? v * power() : v / power();
    return v;
  };
  const sum = (): number => {
    let v = product();
    while (t[i] === "+" || t[i] === "-") v = t[i++] === "+" ? v + product() : v - product();
    return v;
  };
  const v = sum();
  return i === t.length && Number.isFinite(v) ? v : null;
}

const N = "(\\d+(?:\\.\\d+)?)";
const re = (s: string) => new RegExp(s.replaceAll("#", N), "g");
const PARTS: Record<string, number> = { drittel: 3, viertel: 4, funftel: 5, sechstel: 6, achtel: 8, zehntel: 10, third: 3, thirds: 3, quarter: 4, quarters: 4, fourth: 4, fourths: 4, fifth: 5, fifths: 5, sixth: 6, eighth: 8, eighths: 8, tenth: 10, tenths: 10 };
const PART = Object.keys(PARTS).join("|");
const TR_PARTS: Record<string, number> = { ucte: 3, dortte: 4, beste: 5, altida: 6, yedide: 7, sekizde: 8, dokuzda: 9, onda: 10 };
const TR_COUNT: Record<string, number> = { biri: 1, ikisi: 2, ucu: 3, dordu: 4, besi: 5, altisi: 6, yedisi: 7, sekizi: 8, dokuzu: 9 };

/** Söz → işlem; sırayla uygulanır. */
const RULES: Record<Lang, [RegExp, string | ((...m: string[]) => string)][]> = {
  tr: [],
  de: [
    [re("# (?:zum|im|hoch) quadrat|# quadriert"), (_, a, b) => `(${a ?? b}^2)`],
    [re("quadrat von #"), "($1^2)"],
    [re("# (?:hoch|zhoch) #"), "($1^$2)"],
    [re("(?:quadrat)?wurzel (?:aus|von) #"), "(√$1)"],
    [re("# prozent (?:von|der|des) #"), "($1/100*$2)"],
    [re("(?:halfte|halbe) (?:von|der) #"), "($1/2)"],
    [re(`(?:#|ein|eine) (${PART}) (?:von|der) #`), (_, n, p, x) => `(${n ?? 1}/${PARTS[p!]}*${x})`],
    [re("(?:doppelte?|zweifache) (?:von|der) #"), "($1*2)"],
    [/\b(?:mal|zmal|multipliziert mit)\b/g, "*"], [/\b(?:geteilt durch|dividiert durch|zdurch|durch)\b/g, "/"], [/\b(?:plus|zplus|und)\b/g, "+"], [/\b(?:minus|zminus|weniger)\b/g, "-"],
  ],
  en: [
    [re("# squared"), "($1^2)"],
    [re("(?:the )?square of #"), "($1^2)"],
    [re("# cubed"), "($1^3)"],
    [re("# (?:to the power of|raised to(?: the power of)?|to the|zhoch) #(?:th|rd|nd)?(?: power)?"), "($1^$2)"],
    [re("(?:the )?(?:square )?root of #"), "(√$1)"],
    [re("# prozent of #"), "($1/100*$2)"],
    [re("half (?:of )?#"), "($1/2)"],
    [re(`(?:#|a|one) (${PART}) (?:of )#`), (_, n, p, x) => `(${n ?? 1}/${PARTS[p!]}*${x})`],
    [re("(?:double|twice) #"), "($1*2)"],
    [re("(?:subtract|take) # from #"), "($2-$1)"],
    [re("(?:add) # (?:and|to) #"), "($1+$2)"],
    [re("multiply # (?:by|and|with) #"), "($1*$2)"],
    [re("divide # by #"), "($1/$2)"],
    [/\b(?:times|zmal|multiplied by)\b/g, "*"], [/\b(?:divided by|zdurch|over)\b/g, "/"], [/\b(?:plus|zplus|and|added to)\b/g, "+"], [/\b(?:minus|zminus|less)\b/g, "-"],
  ],
};
const ASKING: Record<Lang, RegExp> = {
  tr: /^$/,
  de: /^(?:und |also )*(?:was (?:ist|sind|ergibt|macht|gibt)|wie ?viel (?:ist|sind|ergibt|macht|gibt)|rechne|berechne|rechne mal|die|der|das)?(?: (?:die|der|das))? ?(?=[\d(√])|(?: gleich| ist gleich| ergibt| macht| ist)?$/g,
  en: /^(?:and |so )*(?:what (?:is|are|does)|whats|how much (?:is|are)|calculate|compute|work out|the)?(?: the)? ?(?=[\d(√])|(?: equals?| is| make)?$/g,
};

export function sum(text: string, lang: Lang): number | null {
  const w = read(text, lang);
  if (w.length < 2 || w.length > 26) return null;
  let t = w.join(" ");
  const numbers = (t.match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
  // Ortalama ve toplam
  const mean = by(lang, /\bortalama/, /\b(?:durchschnitt|mittelwert|mittel)\b/, /\b(?:average|mean)\b/);
  const total = by(lang, /\btoplam\w* (?:kac|ne)|\btoplami$/, /\bsumme\b/, /\bsum of\b/);
  const only = t.replace(/\d+(?:\.\d+)?(?:'\w+)?/g, " ").replace(/\b(?:ve|ile|un|in|nun|nin|ortalama\w*|toplam\w*|kac\w*|nedir|ne|eder|sayilar\w*|von|aus|der|die|das|und|was|ist|durchschnitt|mittelwert|mittel|summe|zahlen|wie|gross|hoch|the|of|and|what|is|average|mean|sum|numbers|whats)\b/g, " ").trim();
  if (numbers.length > 1 && !only && (mean.test(t) || total.test(t))) {
    const all = numbers.reduce((a, b) => a + b, 0);
    return mean.test(t) ? all / numbers.length : all;
  }
  if (lang === "tr") {
    const m = /^(\d+(?:\.\d+)?)(?:'?\w*)? (?:lira\w* |tl\w* |euro\w* |kilo\w* )?(ucte|dortte|beste|altida|yedide|sekizde|dokuzda|onda) (\w+?)(?:n[iu])?(?: kac\w*| ne kadar| nedir| eder| yapar)*$/.exec(t);
    const n = m && TR_COUNT[m[3]!];
    if (m && n) return (Number(m[1]) * n) / TR_PARTS[m[2]!]!;
    const cube = /^(\d+(?:\.\d+)?)(?:'?\w*)? kup kok\w*(?: kac\w*| nedir| ne)*$/.exec(t) ?? /^kup kok (\d+(?:\.\d+)?)$/.exec(t);
    if (cube) return Number(Math.cbrt(Number(cube[1])).toFixed(6));
    // "3/4 ile 1/8 toplarsak", "2/3 artı 1/6"
    const f = text.toLocaleLowerCase("tr").replace(/ı/g, "i").replace(/ü/g, "u").replace(/ö/g, "o").replace(/ç/g, "c").match(/(\d+)\s*\/\s*(\d+)\s*(?:'?\w{1,3} )?(ile|ve|arti|eksi|carpi|bolu|\+|-|x|\*)\s*(\d+)\s*\/\s*(\d+)\S*\s*(topla\w*|cikar\w*|carp\w*|bol\w*)?/);
    const op = f && (f[6] ?? f[3]!);
    if (f && op && !/^(?:ile|ve)$/.test(op) && Number(f[2]) && Number(f[5])) {
      const [a, b] = [Number(f[1]) / Number(f[2]), Number(f[4]) / Number(f[5])];
      return /^(?:topla|arti|\+)/.test(op) ? a + b : /^(?:cikar|eksi|-)/.test(op) ? a - b : /^(?:carp|x|\*)/.test(op) ? a * b : a / b;
    }
    // "Bir sayının yüzde 20'si 50 ise sayı kaç"
    const whole = /^(?:hangi |bir )?sayinin yuzde (\d+(?:\.\d+)?)(?:'?\w*)? (\d+(?:\.\d+)?)(?:'?\w*)?(?: ise| eder| yapar)?(?: (?:bu )?sayi(?:nin kendisi)?)?(?: kac\w*| nedir)?$/.exec(fold(spaced(text)).replace(/(\d)virgul(\d)/g, "$1.$2"));
    return whole ? (Number(whole[2]) * 100) / Number(whole[1]) : null;
  }
  const whole = by(lang, null, /^(\d+(?:\.\d+)?) prozent von (?:welcher zahl|was) (?:ist|sind) (\d+(?:\.\d+)?)$/, /^(\d+(?:\.\d+)?) (?:is|are) (\d+(?:\.\d+)?) prozent of (?:what|which)(?: number)?$/)?.exec(t);
  if (whole) return lang === "de" ? (Number(whole[2]) * 100) / Number(whole[1]) : (Number(whole[1]) * 100) / Number(whole[2]);
  for (const [from, to] of RULES[lang]) t = typeof to === "string" ? t.replace(from, to) : t.replace(from, to as (...m: string[]) => string);
  t = t.replace(ASKING[lang], "").trim();
  return /[-+*/^√]/.test(t) ? evaluate(t) : null;
}

/** "split 132 between 4 people", "87,50 Euro, wir sind zu fünft", "120 lirayı 4 kişiye böl" */
const GROUP: Record<string, string> = { zweit: "2", dritt: "3", viert: "4", funft: "5", sechst: "6", siebt: "7", acht: "8", neunt: "9", zehnt: "10" };
export function shared(text: string, lang: Lang): string | null {
  if (lang === "tr") return null;
  const w = read(text, lang);
  const t = w.map((x, i) => (w[i - 1] === "zu" ? (GROUP[x] ?? x) : x)).join(" ");
  const people = by(lang, /$^/, /\b(\d+) (?:personen|leute|freunde|kopfe)\b|\bzu (\d+)\b/, /\b(\d+) (?:people|persons|friends|ways|of us)\b/).exec(t);
  if (!people || !by(lang, /$^/, /\b(?:pro (?:person|kopf|nase)|jeder|teil\w*|aufteil\w*)\b/, /\b(?:split|divide|share|each|per (?:person|head))\b/).test(t)) return null;
  const rest = t.replace(people[0], " ").match(/\d+(?:\.\d+)?/g);
  const heads = Number(people[1] ?? people[2]);
  if (rest?.length !== 1 || !heads) return null;
  const each = Number(rest[0]) / heads;
  return by(lang, "", `${each.toLocaleString("de-DE", { maximumFractionDigits: 2 })} pro Person`, `${each.toLocaleString("en-GB", { maximumFractionDigits: 2 })} each`);
}

/** "Ein Pulli kostet 60 Euro, 30 % Rabatt", "20% off 80 dollars" */
export function reduced(text: string, lang: Lang): string | null {
  if (lang === "tr") return null;
  const t = read(text, lang).join(" ");
  const off = by(lang, /$^/, /\b(?:rabatt|nachlass|reduziert|gunstiger|billiger)\b/, /\b(?:off|discount|reduced|sale)\b/).test(t);
  const more = by(lang, /$^/, /\b(?:mehrwertsteuer|mwst|aufschlag|teurer|trinkgeld)\b/, /\b(?:tax|vat|tip|increase|more expensive)\b/).test(t);
  const rate = /(\d+(?:\.\d+)?) prozent/.exec(t);
  if (!rate || off === more) return null;
  const price = t.replace(rate[0], " ").match(/\d+(?:\.\d+)?/g);
  if (price?.length !== 1) return null;
  const part = (Number(price[0]) * Number(rate[1])) / 100;
  const unit = /\beuros?\b/.test(t) ? " Euro" : /\bdollars?\b/.test(t) ? by(lang, "", " Dollar", " dollars") : /\bpounds?\b|\bpfund\b/.test(t) ? by(lang, "", " Pfund", " pounds") : "";
  const money = (x: number) => `${x.toLocaleString(LOCALE[lang], { minimumFractionDigits: Number.isInteger(x) ? 0 : 2, maximumFractionDigits: 2 })}${lang === "en" ? unit.toLowerCase() : unit}`;
  const all = off ? Number(price[0]) - part : Number(price[0]) + part;
  return by(lang, "", `${money(all)}; ${off ? "gespart" : "dazu kommen"} ${money(part)}`, `${money(all)}; ${off ? "you save" : "that adds"} ${money(part)}`);
}

// ---- Birimler ----

/** Tür | büyüklük | tr | de | en; eş yazılışlar `+` ile, ilki ekranda yazılandır. */
const UNITS = `
uzunluk|0.001|milimetre+mm|Millimeter+mm|millimetres+millimeters+millimetre+millimeter+mm
uzunluk|0.01|santimetre+santim+cm|Zentimeter+cm|centimetres+centimeters+centimetre+centimeter+cm
uzunluk|1|metre+m|Meter+m|metres+meters+metre+meter+m
uzunluk|1000|kilometre+km|Kilometer+km|kilometres+kilometers+kilometre+kilometer+km
uzunluk|0.0254|inç+inch|Zoll+inch|inches+inch
uzunluk|0.3048|fit+feet+foot+ayak|Fuß+feet|feet+foot+ft
alan|0.09290304|fit kare|Quadratfuß|square feet+square foot+sq ft
alan|0.83612736|yarda kare|Quadratyards|square yards+square yard
uzunluk|0.9144|yarda+yard|Yard+yards|yards+yard
uzunluk|1609.344|mil+mile|Meilen+meile|miles+mile
uzunluk|1852|deniz mili|Seemeilen+seemeile|nautical miles+nautical mile
uzunluk|9460730472580800|ışık yılı|Lichtjahre+lichtjahr|light years+light year
agirlik|0.000001|miligram+mg|Milligramm+mg|milligrams+milligram+mg
agirlik|0.001|gram+gr+g|Gramm+g|grams+gram+g
agirlik|1|kilogram+kilo+kg|Kilogramm+kilo+kilos+kg|kilograms+kilogram+kilos+kilo+kg
agirlik|1000|ton|Tonnen+tonne|tonnes+tons+tonne+ton
agirlik|0.5|yarım kilo|Pfund|half kilos
agirlik|0.45359237|pound+libre+pound|Pounds+lbs|pounds+pound+lbs+lb
agirlik|0.028349523|ons|Unzen+unze|ounces+ounce+oz
hacim|0.001|mililitre+ml|Milliliter+ml|millilitres+milliliters+millilitre+milliliter+ml
hacim|0.01|santilitre+cl|Zentiliter+cl|centilitres+centiliters+cl
hacim|1|litre+lt+l|Liter+l|litres+liters+litre+liter+l
hacim|1000|metreküp|Kubikmeter|cubic metres+cubic meters+cubic metre+cubic meter
hacim|3.785411784|galon|Gallonen+gallone|gallons+gallon
hacim|0.236588|su bardağı+bardak|Tassen+tasse|cups+cup
hacim|0.015|yemek kaşığı|Esslöffel+el|tablespoons+tablespoon+tbsp
hacim|0.005|çay kaşığı|Teelöffel+tl|teaspoons+teaspoon+tsp
sure|0.001|milisaniye|Millisekunden+millisekunde|milliseconds+millisecond
sure|1|saniye+sn|Sekunden+sekunde|seconds+second
sure|60|dakika+dk|Minuten+minute|minutes+minute
sure|3600|saat|Stunden+stunde|hours+hour
sure|86400|gün|Tage+tag+tagen|days+day
sure|604800|hafta|Wochen+woche|weeks+week
sure|31536000|yıl+sene|Jahre+jahr+jahren|years+year
sure|315360000|on yıl|Jahrzehnte+jahrzehnt|decades+decade
sure|3153600000|yüzyıl+asır|Jahrhunderte+jahrhundert|centuries+century
ay|1|ay|Monate+monat+monaten|months+month
veri|0.125|bit|Bit+bits|bits+bit
veri|1|bayt+byte|Byte+bytes|bytes+byte
veri|1024|kilobayt+kb|Kilobyte+kb|kilobytes+kilobyte+kb
veri|1048576|megabayt+mb|Megabyte+mb|megabytes+megabyte+mb
veri|1073741824|gigabayt+gb+giga|Gigabyte+gb|gigabytes+gigabyte+gb+gigs
veri|1099511627776|terabayt+tb+tera|Terabyte+tb|terabytes+terabyte+tb
alan|0.0001|santimetrekare|Quadratzentimeter|square centimetres+square centimeters
alan|1|metrekare+m2|Quadratmeter+qm+m2|square metres+square meters+square metre+square meter+m2
alan|1000|dönüm|Dekar|decares
alan|4046.8564|akre|Acre+acres|acres+acre
alan|10000|hektar|Hektar|hectares+hectare
alan|1000000|kilometrekare+km2|Quadratkilometer+km2|square kilometres+square kilometers+square kilometre+square kilometer+km2
hiz|0.2777778|km/sa+kmh|km/h+kmh+stundenkilometer|km/h+kmh+kph
hiz|0.44704|mil/sa+mph|mph|mph
hiz|0.5144444|deniz mili/sa+knot|Knoten|knots+knot
enerji|1|kalori+kcal|Kalorien+kilokalorien+kcal|calories+kcal+kilocalories
enerji|0.2390057|kilojul+kj|Kilojoule+kj|kilojoules+kj
ısı|1|santigrat+derece+celsius+selsiyus+santigrat derece+derece celsius+derece santigrat|Grad Celsius+celsius+grad|degrees Celsius+celsius+centigrade+degrees celsius+c
ısı|2|fahrenhayt+fahrenheit+fahrenhayt derece+derece fahrenhayt+derece fahrenheit|Grad Fahrenheit+fahrenheit|degrees Fahrenheit+fahrenheit+degrees fahrenheit+f
ısı|3|kelvin|Kelvin|kelvin+kelvins
adet|1|tane+adet|Stück|pieces
adet|12|düzine|Dutzend|dozen+dozens`;
interface Unit {
  dim: string;
  size: number;
  say: string;
  keys: string[];
}
const units: Partial<Record<Lang, Unit[]>> = {};
const unitsOf = (lang: Lang): Unit[] =>
  (units[lang] ??= UNITS.trim().split("\n").map((line) => {
    const p = line.split("|") as [string, string, string, string, string];
    const names = p[by(lang, 2, 3, 4)]!.split("+");
    return { dim: p[0], size: Number(p[1]), say: names[0]!, keys: names.map(fold) };
  }));

const TR_END = /^(?:'?(?:[dt][ae]n?|n?[iu]n|[iu]|y?[ae]|s[iu]|y?l[ae]))?$/;
/** `i` konumundaki birim ve kapladığı kelime sayısı */
function unitAt(w: string[], i: number, lang: Lang): { unit: Unit; size: number } | null {
  let best: { unit: Unit; size: number } | null = null;
  for (const unit of unitsOf(lang)) {
    for (const key of unit.keys) {
      const size = key.split(" ").length;
      const said = w.slice(i, i + size).join(" ");
      if (best && size <= best.size) continue;
      if (said === key || (lang === "tr" && key.length > 2 && said.startsWith(key) && TR_END.test(said.slice(key.length))) || (lang === "de" && key.length > 3 && said === `${key}n`)) best = { unit, size };
    }
  }
  return best;
}

const GOAL: Record<Lang, RegExp> = { tr: /^(?:kac)$/, de: /^(?:viele?|wieviele?|in|sind)$/, en: /^(?:many|much|in|to|into)$/ };
const EMPTY: Record<Lang, RegExp> = {
  tr: /^(?:kac|kactir|eder|yapar|ediyor|yapiyor|var|vardir|bulunur|icinde|cevir|cevirir|cinsinden|olarak|peki|bir|ne|kadar|kadardir|tane|tam|misin|olur|esittir|toplam|acaba|hesapla|simdi)$/,
  de: /^(?:wie|viele?|wieviele?|sind|ist|hat|haben|ein|eine|einem|einer|eines|der|die|das|den|in|im|gibt|es|umgerechnet|entsprechen|entspricht|passen|also|was|bitte|umrechnen|rechne|um|von|nach|knoten|knotens|pro|ungefahr)$/,
  en: /^(?:how|many|much|is|are|there|a|an|the|in|of|to|into|does|do|have|has|convert|what|make|makes|per|equal|equals|one|roughly|about|whats|fit|long)$/,
};

/** "Saatte 72 kilometre saniyede kaç metre", "wie viel Meter pro Sekunde sind 50 km/h" */
function speeds(text: string, lang: Lang): string | null {
  const t = text.toLocaleLowerCase(lang).replace(/(\d)\.(?=\d{3}\b)/g, "$1").replace(/(\d),(?=\d)/g, "$1.");
  const perHour = /(?:saatte|saatteki)\s+(\d+(?:\.\d+)?)\s*(?:km|kilometre)|(\d+(?:\.\d+)?)\s*(?:km\/(?:sa|h)|kmh|kph|kilometer pro stunde|stundenkilometer|kilomet(?:re|er)s? (?:per|an) hour)/.exec(t);
  const perSecond = /saniyede\s+(\d+(?:\.\d+)?)\s*(?:m|metre)\b|(\d+(?:\.\d+)?)\s*(?:m\/(?:sn|s)|meter pro sekunde|met(?:re|er)s? (?:per|a) second)\b/.exec(t);
  const say = (a: number, one: string, b: number, two: string) => `${show(a, lang)} ${one} ${by(lang, "", "sind ", "is ")}${show(Math.round(b * 100) / 100, lang)} ${two}${by(lang, " eder", "", "")}`;
  const h = by(lang, "km/sa", "km/h", "km/h");
  const m = by(lang, "m/sn", "m/s", "m/s");
  if (perHour && !perSecond && /saniyede kaç m(?:etre)?\b|m\/sn?\b|(?:meter pro|in der) sekunde|met(?:re|er)s? (?:per|a) second/.test(t)) return say(Number(perHour[1] ?? perHour[2]), h, Number(perHour[1] ?? perHour[2]) / 3.6, m);
  if (perSecond && !perHour && /saatte kaç k|km\/|kmh|kilometer pro stunde|kilomet(?:re|er)s? (?:per|an) hour/.test(t)) return say(Number(perSecond[1] ?? perSecond[2]), m, Number(perSecond[1] ?? perSecond[2]) * 3.6, h);
  return null;
}

/** "Wie viele Zentimeter sind 3,5 Meter", "how many feet in a mile", "100 santigrat kaç fahrenhayt" */
export function inUnits(text: string, lang: Lang): string | null {
  const fast = speeds(text, lang);
  if (fast) return fast;
  const w = read(text, lang).map((x) => x.replace(/^yarim$/, "0.5").replace(/^bucuk$/, "0.5").replace(/^(?:halbe[rns]?)$/, "0.5"));
  if (w.length < 3 || w.length > 14) return null;
  let amount: number | undefined;
  const hits: { unit: Unit; goal: boolean; counted: boolean }[] = [];
  for (let i = 0; i < w.length; ) {
    if (/^\d+(?:\.\d+)?$/.test(w[i]!) || /^\d+(?:\.\d+)?'/.test(w[i]!)) {
      const n = Number(w[i]!.split("'")[0]);
      // "iki buçuk": "2 0.5"
      if (amount !== undefined && n !== 0.5) return null;
      amount = (amount ?? 0) + n;
      i++;
      continue;
    }
    if (lang === "en" && w[i] === "half" && amount === undefined) {
      amount = 0.5;
      i++;
      continue;
    }
    const at = unitAt(w, i, lang);
    if (at && !(lang === "de" && w[i] === "knoten" && w.includes("seemeile"))) {
      hits.push({ unit: at.unit, goal: GOAL[lang].test(w[i - 1] ?? ""), counted: /^\d/.test(w[i - 1] ?? "") || /^(?:half|a|an|one|ein|eine[rmn]?|bir)$/.test(w[i - 1] ?? "") });
      i += at.size;
    } else if (EMPTY[lang].test(w[i]!)) i++;
    else {
      if (lang !== "tr" || numberWord(w, i) === undefined) return null;
      amount = (amount ?? 0) + numberWord(w, i)!;
      i++;
    }
  }
  if (hits.length !== 2) return null;
  const [a, b] = hits as [(typeof hits)[0], (typeof hits)[0]];
  const from = a.counted !== b.counted ? (a.counted ? a : b) : a.goal && !b.goal ? b : b.goal && !a.goal ? a : /^(?:how many|wie ?viele)/.test(w.join(" ")) ? b : a;
  const to = from === a ? b : a;
  const n = amount ?? 1;
  if (from.unit === to.unit) return null;
  const name = (u: Unit) => u.say;
  const done = (x: number, rough = false) => by(lang, `${show(n, lang)} ${name(from.unit)} ${rough ? "yaklaşık " : ""}${show(x, lang)} ${name(to.unit)} eder`, `${show(n, lang)} ${singular(from.unit, n, lang)} ${n === 1 ? "ist" : "sind"} ${rough ? "etwa " : ""}${show(x, lang)} ${singular(to.unit, x, lang)}`, `${show(n, lang)} ${singular(from.unit, n, lang)} ${n === 1 ? "is" : "are"} ${rough ? "about " : ""}${show(x, lang)} ${singular(to.unit, x, lang)}`);
  if (from.unit.dim === "ısı" && to.unit.dim === "ısı") {
    if (amount === undefined) return null;
    const c = from.unit.size === 1 ? n : from.unit.size === 2 ? ((n - 32) * 5) / 9 : n - 273.15;
    return done(Math.round((to.unit.size === 1 ? c : to.unit.size === 2 ? (c * 9) / 5 + 32 : c + 273.15) * 100) / 100);
  }
  // Ayın gün sayısı değişir: yıl ile tam, gün ile yaklaşık çevrilir.
  const year = 31536000;
  if (from.unit.dim === "ay" && to.unit.dim === "sure") return to.unit.size === year ? done(n / 12) : done(Math.round(((n * year) / 12 / to.unit.size) * 10) / 10, true);
  if (to.unit.dim === "ay" && from.unit.dim === "sure") return from.unit.size >= year ? done((n * from.unit.size * 12) / year) : done(Math.round(((n * from.unit.size * 12) / year) * 10) / 10, true);
  if (from.unit.dim !== to.unit.dim) return null;
  if (from.unit.size === year && n === 1 && to.unit.size === 604800) return by(lang, "Bir yılda 52 hafta ve 1 gün var", "Ein Jahr hat 52 Wochen und einen Tag", "A year has 52 weeks and one day");
  if (from.unit.size === year && n === 1 && to.unit.size === 86400) return by(lang, "Bir yılda 365 gün var; artık yıllarda 366", "Ein Jahr hat 365 Tage, ein Schaltjahr 366", "A year has 365 days, or 366 in a leap year");
  const x = (n * from.unit.size) / to.unit.size;
  return done(x, !Number.isInteger(Math.round(x * 1e4) / 1e4) && /^(?:0\.45359237|0\.028349523|1609\.344|0\.236588|3\.785411784)$/.test(String(from.unit.size)));
}
const singular = (u: Unit, n: number, lang: Lang): string => {
  if (n !== 1 || lang === "tr") return u.say;
  const one: Record<string, string> = { Tage: "Tag", Wochen: "Woche", Jahre: "Jahr", Monate: "Monat", Stunden: "Stunde", Minuten: "Minute", Sekunden: "Sekunde", Meilen: "Meile", Seemeilen: "Seemeile", Tonnen: "Tonne", Unzen: "Unze", Tassen: "Tasse", feet: "foot", inches: "inch", centuries: "century" };
  return one[u.say] ?? (lang === "en" && /s$/.test(u.say) && !/Celsius/.test(u.say) ? u.say.replace(/s$/, "") : u.say);
};
const TR_NUMBER: Record<string, number> = { iki: 2, uc: 3, dort: 4, bes: 5, alti: 6, yedi: 7, sekiz: 8, dokuz: 9, on: 10, yirmi: 20, otuz: 30, kirk: 40, elli: 50, altmis: 60, yetmis: 70, seksen: 80, doksan: 90, yuz: 100, bin: 1000 };
const numberWord = (w: string[], i: number): number | undefined => TR_NUMBER[w[i]!];

// ---- Takvim (Almanca ve İngilizce; Türkçesi `reckon.ts` içinde) ----

const MONTHS = { de: "januar februar marz april mai juni juli august september oktober november dezember", en: "january february march april may june july august september october november december", tr: "ocak subat mart nisan mayis haziran temmuz agustos eylul ekim kasim aralik" };
const add = (d: Date, days: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
const gap = (a: Date, b: Date) => Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 86_400_000);
const longDate = (d: Date, lang: Lang) => d.toLocaleDateString(LOCALE[lang], { weekday: "long", day: "numeric", month: "long", year: "numeric" });

/** Paskalya pazarı (Gauss yöntemi) */
function easter(y: number): Date {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return new Date(y, Math.floor(n / 31) - 1, (n % 31) + 1);
}
const DAYS: [RegExp, (y: number) => Date][] = [
  [/^(?:weihnachten|heiligabend|heilig abend|christmas eve)$/, (y) => new Date(y, 11, 24)],
  [/^(?:christmas|christmas day|xmas)$/, (y) => new Date(y, 11, 25)],
  [/^(?:silvester|new years eve)$/, (y) => new Date(y, 11, 31)],
  [/^(?:neujahr|new year|new years|new years day|the new year)$/, (y) => new Date(y, 0, 1)],
  [/^(?:halloween)$/, (y) => new Date(y, 9, 31)],
  [/^(?:valentinstag|valentines|valentines day)$/, (y) => new Date(y, 1, 14)],
  [/^(?:ostern|ostersonntag|easter|easter sunday)$/, easter],
  [/^(?:nikolaus)$/, (y) => new Date(y, 11, 6)],
  [/^(?:tag der deutschen einheit)$/, (y) => new Date(y, 9, 3)],
];

/** "3. März 2027", "March 3rd 2027", "the 3rd of March" */
function dateSaid(t: string, lang: Lang, now: Date): { date: Date; exact: boolean } | null {
  const months = MONTHS[lang].split(" ");
  const name = `(${months.join("|")})`;
  const m = new RegExp(`^(?:der |den |dem |the |on )*(\\d{1,2})(?:st|nd|rd|th|ter|ten|te)? (?:of )?${name}(?: (\\d{4}))?$`).exec(t);
  const us = lang === "en" ? new RegExp(`^${name} (?:the )?(\\d{1,2})(?:st|nd|rd|th)?(?: (\\d{4}))?$`).exec(t) : null;
  const [day, month, year] = m ? [m[1], m[2], m[3]] : us ? [us[2], us[1], us[3]] : [];
  if (!day || !month) return null;
  const at = (y: number) => new Date(y, months.indexOf(month), Number(day));
  if (year) return { date: at(Number(year)), exact: true };
  return { date: gap(now, at(now.getFullYear())) >= 0 ? at(now.getFullYear()) : at(now.getFullYear() + 1), exact: false };
}

export function dates(text: string, lang: Lang, now: Date): string | null {
  const w = read(text, lang).join(" ").split(" ").filter((x) => !/^(?:bitte|eigentlich|denn|please|exactly|genau|now|jetzt|velmor|jarvis)$/.test(x) || /from now/.test(text));
  let t = w.join(" ").replace(/'/g, "").replace(/^(?:und|also|and|so|sag mir|tell me) /, "");
  const leap = by(lang, /^(\d{4}) artik yil m\w+$/, /^(?:ist|war|wird) (?:das jahr )?(\d{4}) ein schaltjahr$/, /^(?:is|was|will) (?:the year )?(\d{4}) (?:be )?a leap year$/).exec(t);
  if (leap) {
    const y = Number(leap[1]);
    const yes = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    return by(lang, `${yes ? "Evet, " : "Hayır, "}${y} artık yıl${yes ? ": şubat 29 gün" : " değil: şubat 28 gün"}`, `${y} ist ${yes ? "" : "k"}ein Schaltjahr`, `${y} is ${yes ? "" : "not "}a leap year`);
  }
  const months = MONTHS[lang].split(" ").join("|");
  const size = by(lang, new RegExp(`^(${months})(?: ayi)?(?:nda|da|de|ta)? kac gun(?: \\w+)?$`), new RegExp(`^wie ?viele tage hat (?:der (?:monat )?)?(${months})(?: (\\d{4}))?$`), new RegExp(`^how many days (?:are (?:there )?in|in|does|are in) (${months})(?: (\\d{4}))?(?: have)?$`)).exec(t);
  if (size) {
    const m = months.split("|").indexOf(size[1]!);
    const name = new Date(2026, m, 1).toLocaleDateString(LOCALE[lang], { month: "long" });
    if (m === 1 && !size[2]) return by(lang, "Şubat 28 gün çeker, artık yıllarda 29", "Der Februar hat 28 Tage, in Schaltjahren 29", "February has 28 days, or 29 in a leap year");
    const n = new Date(Number(size[2] ?? 2026), m + 1, 0).getDate();
    return by(lang, `${name} ${n} gün çeker`, `Der ${name} hat ${n} Tage`, `${name} has ${n} days`);
  }
  if (lang === "tr") {
    // "1 ocağa kaç gün kaldı", "29 ekim 2027 hangi gün"
    const months = MONTHS.tr.split(" ");
    const until = new RegExp(`^(\\d{1,2}) (${months.map((x) => (x === "aralik" ? "arali[kg]" : x === "ocak" ? "oca[kg]" : x)).join("|")})(?:a|e|ya|ye|ina|ine)?(?: (\\d{4}))?(?:'?[ae])? (?:(?:tam )?kac gun (?:kaldi|var|kalmis)|ne kadar (?:kaldi|var))$`).exec(t);
    if (until) {
      const month = months.findIndex((x) => x.slice(0, 3) === until[2]!.slice(0, 3));
      const at = (y: number) => new Date(y, month, Number(until[1]));
      const date = until[3] ? at(Number(until[3])) : gap(now, at(now.getFullYear())) >= 0 ? at(now.getFullYear()) : at(now.getFullYear() + 1);
      const n = gap(now, date);
      return n < 0 ? null : n === 0 ? "Bugün o gün" : `${n} gün kaldı: ${longDate(date, lang)}`;
    }
    const m = /^(?:bugunden )?(?:tam )?(\d+|bir) (gun|hafta|ay|yil|sene) (sonra|once)(?:si|ki)? (?:hangi (?:tarih\w*|gun\w*|gunde)|tarih(?:i)? (?:ne|kac)|ne gunu|ayin kaci|gunlerden ne)(?: (?:olacak|olur|oluyor|idi|ydi|oldu|olmus|dir))?$/.exec(t);
    if (!m) return null;
    const n = (Number(m[1]) || 1) * (m[3] === "once" ? -1 : 1);
    const u = m[2]!;
    const date = u === "gun" ? add(now, n) : u === "hafta" ? add(now, n * 7) : new Date(now.getFullYear() + (u === "ay" ? 0 : n), now.getMonth() + (u === "ay" ? n : 0), now.getDate());
    return longDate(date, lang);
  }
  const de = lang === "de";
  if ((de ? /^(?:welches jahr (?:haben wir|ist es|ist)|in welchem jahr (?:sind|leben) wir)(?: gerade)?$/ : /^what year (?:is it|are we in|is this)$/).test(t)) return de ? `Wir haben das Jahr ${now.getFullYear()}` : `It is ${now.getFullYear()}`;
  if ((de ? /^welche[nr]? monat (?:haben wir|ist es|ist)(?: gerade)?$/ : /^what month (?:is it|are we in|is this)$/).test(t)) return de ? `Es ist ${now.toLocaleDateString("de-DE", { month: "long" })}` : `It is ${now.toLocaleDateString("en-GB", { month: "long" })}`;

  // Geri sayım: "Wie viele Tage sind es noch bis Weihnachten?"
  const until = (de ? /^(?:wie ?viele (tage|wochen)|wie lange) (?:sind es |ist es |dauert es )?(?:noch )?bis (?:zu |zum |zur )?(.+?)$/ : /^how (?:many (days|weeks)|long) (?:are (?:there |left )?|is it |left )?(?:until|till|to|before) (.+?)$/).exec(t);
  if (until) {
    const special = DAYS.find(([x]) => x.test(until[2]!));
    const date = special ? [special[1](now.getFullYear()), special[1](now.getFullYear() + 1)].find((d) => gap(now, d) >= 0) : dateSaid(until[2]!, lang, now)?.date;
    if (!date) return null;
    const n = gap(now, date);
    if (n < 0) return null;
    if (n === 0) return de ? "Das ist heute" : "That is today";
    const when = longDate(date, lang);
    if (/^(?:wochen|weeks)$/.test(until[1] ?? "")) return de ? `Noch ${show(Math.round((n / 7) * 10) / 10, lang)} Wochen, bis ${when}` : `${show(Math.round((n / 7) * 10) / 10, lang)} weeks, until ${when}`;
    return de ? `Noch ${n} ${n === 1 ? "Tag" : "Tage"}, bis ${when}` : `${n} ${n === 1 ? "day" : "days"}, until ${when}`;
  }

  // Gün ya da tarih sorusu
  const day = de
    ? /^(?:(?:auf )?(?:(?:welche[rns]?|was fur ein) (?:wochentag|tag|datum)|der wievielte|den wievielten|was))(?: (?:ist|war|haben wir|hatten wir|wird|ist es|wird es|sein|wird sein|ist das|fallt|fallt auf|fiel))*(?: (.+?))?(?: sein| fur ein tag| fur ein datum)?$/.exec(t)
    : /^(?:what|which)(?: is)?(?: (?:the|day|date|weekday|of|week|day is|date is))*(?: (?:is|was|will|did|does|it|be|today is))*(?: (.+?))?(?: be| fall on| on)?$/.exec(t.replace(/^whats/, "what is").replace(/\btodays date\b/, "date today"));
  if (!day || !(de ? /\b(?:wochentag|tag|datum|wievielten?)\b/ : /\b(?:day|date|weekday)\b/).test(t)) return null;
  const said = (day[1] ?? "").replace(/^(?:am|on|es|it|is|the date|date|day) (?=\S)/, "").trim();
  if (!said || /^(?:heute|today|es|it|es heute|it today)$/.test(said)) return de ? `Heute ist ${longDate(now, lang)}` : `Today is ${longDate(now, lang)}`;
  const NEAR: Record<string, number> = { morgen: 1, tomorrow: 1, gestern: -1, yesterday: -1, ubermorgen: 2, "day after tomorrow": 2, "the day after tomorrow": 2, vorgestern: -2, "day before yesterday": -2, "the day before yesterday": -2 };
  if (said in NEAR) return de ? `${{ 1: "Morgen ist", [-1]: "Gestern war", 2: "Übermorgen ist", [-2]: "Vorgestern war" }[NEAR[said]!]} ${longDate(add(now, NEAR[said]!), lang)}` : longDate(add(now, NEAR[said]!), lang);
  const step = de ? /^(in|vor) (\d+|einer|einem) (tage?n?|wochen?|monate?n?|jahre?n?)$/.exec(said) : /^(?:(in) )?(\d+|a) (days?|weeks?|months?|years?)(?: (from now|from today|ago|later))?$/.exec(said);
  if (step) {
    if (!de && !step[1] && !step[4]) return null;
    const back = step[1] === "vor" || step[4] === "ago";
    const n = (Number(step[2]) || 1) * (back ? -1 : 1);
    const u = step[3]!;
    const date = /^(?:tag|day)/.test(u) ? add(now, n) : /^w/.test(u) ? add(now, n * 7) : new Date(now.getFullYear() + (/^[jy]/.test(u) ? n : 0), now.getMonth() + (/^m/.test(u) ? n : 0), now.getDate());
    return de ? `Das ${back ? "war" : "ist"} ${longDate(date, lang)}` : `That ${back ? "was" : "will be"} ${longDate(date, lang)}`;
  }
  const special = DAYS.find(([x]) => x.test(said));
  const exact = special ? { date: [special[1](now.getFullYear()), special[1](now.getFullYear() + 1)].find((d) => gap(now, d) >= 0)!, exact: false } : dateSaid(said, lang, now);
  if (!exact) return null;
  const past = gap(now, exact.date) < 0;
  return de ? `Das ${past ? "war" : "ist"} ${longDate(exact.date, lang)}` : `That ${past ? "was" : "is"} ${longDate(exact.date, lang)}`;
}

/** Hesap, indirim, birim ya da tarih; hiçbiri değilse `null` */
export function reckoned(text: string, lang: Lang, now: Date): string | null {
  const said = lang === "tr" ? text : tokensOf(text.replace(/\?+$/, ""), lang).raw.join(" ") || text;
  const day = dates(said, lang, now) ?? dates(text, lang, now);
  if (day) return day;
  const cheaper = shared(text, lang) ?? reduced(text, lang);
  if (cheaper) return cheaper;
  const n = sum(text, lang);
  return inUnits(text, lang) ?? (n === null ? null : show(n, lang));
}
