import { askedPerson, whoIn } from "./about";
import { clockAsked, factAsked } from "./ask";
import { exchangeOf, lifeAsked, topicOf } from "./knowledge";
import { numberAt } from "./numbers";
import { fold } from "./text";
import type { Step } from "./types";
import { askedAbout } from "./world";

/**
 * Yarım kalan soruyu önceki sorularla tamamlar: "Ne zaman doğdum?" sorusundan sonra gelen "Kaç saat kaldı?",
 * "Doğum günüme kaç saat kaldı?" olur. Cevabı burada vermez, tam cümleyi döndürür; onu her zamanki yol cevaplar.
 * Kalıplar bilerek dardır: kendi başına anlamlı bir cümleye dokunmaz.
 */
export interface Known {
  /** Hakkımda kutusu ve hafıza */
  notes: string[];
  /** Cümle bir hesapsa sonucu */
  sum(text: string): number | null;
  /** Cümle bir uygulamayı açıp kapatıyorsa adı */
  app(text: string): string | undefined;
  /** Cümle bir hatırlatıcı kuruyorsa */
  timer(text: string): boolean;
  /** Cümlenin bilgisayarda yapacağı iş */
  step?(text: string): Step | null;
}

const OPENER = /^(peki|ya|e|ee|tamam|iyi|hmm|hayir|aslinda)$/;
const FILLER = /^(yani|acaba|hani|iste|sey|lutfen|jarvis|velmor|efendim|tam|simdi)$/;
const UNIT = "saniye|dakika|saat|gun|hafta|ay";
const SPELLED: Record<string, string> = { gun: "gün" };

const LEFT = new RegExp(`^(?:daha )?(?:kac (${UNIT})|ne kadar(?: zaman| sure)?)(?: daha)? (?:kal\\w*|var)(?: (?:soyle|hesapla))?$|^(?:kac )?(${UNIT}) (?:olarak|cinsinden|ediyor|eder|yapar|yapiyor)(?: (?:kac|ne kadar|soyle|kaldi))*$|^kac (${UNIT})$`);

/** Kişi söylenmeden sorulanlar → sorunun açık hali */
const ASPECTS: [RegExp, string][] = [
  [/^(ne zaman|hangi yil(da)?|kac yilinda|hangi gun) dog(du|mus)$|^dogum (gunu|tarihi)( ne( zaman)?| nedir)?$/, "ne zaman doğdu"],
  [/^(nerede|nerde) dog(du|mus)$|^nereli$|^dogum yeri( neresi| nere)?$/, "nerede doğdu"],
  [/^(ne zaman|hangi yil(da)?|kac yilinda) (oldu|olmus|vefat et(ti|mis))$/, "ne zaman öldü"],
  [/^(nerede|nerde) (oldu|olmus|vefat et(ti|mis))$/, "nerede öldü"],
  [/^kac yasinda (oldu|olmus|vefat et(ti|mis))$/, "kaç yaşında öldü"],
  [/^kac yasinda$|^yasi (kac|ne)$/, "kaç yaşında"],
  [/^kac yasina (girecek|giriyor|girdi|basacak|basiyor)$/, "kaç yaşına girecek"],
  [/^(adi|ismi) (ne|nedir|neydi)$/, "adı ne"],
];

const DAYS: [RegExp, string][] = [
  [/^obur gun(u|ku)?\b/, "öbür gün"],
  [/^(yarin|yarina|yarinki)\b/, "yarın"],
  [/^(bugun|bugunku)\b/, "bugün"],
];

/** "Peki neden?" bir yer ya da konu adı değildir. */
const NOT_A_NAME =
  /^(neden|niye|nicin|nasil|ne|neler|kim|kime|nerede|nereye|hangi|hangisi|kac|sen|sana|seni|ben|bana|biz|siz|bu|su|o|onlar|bunlar|bunu|onu|sunu|sonra|once|simdi|tamam|evet|hayir|olur|olmaz|yok|var|baska|daha|gercekten|oyle|boyle|soyle|iyi|guzel|harika|super|tesekkurler|sagol|sag|ol|ama|anladim|anlamadim|dur|sus|bak|bir|sey|zaman|misin|musun|mi|mu|ac|kapat|baslat|oku|et|yap|dun|gecen|haftaya|hafta|ay|yil|gun)$/;

const CURRENCY = /^(\d+|yuz|bin|elli|on|yirmi|kac|eder|tane|ne|kadar|olarak|cinsinden|olsa|olursa|da|de)$/;

export function complete(text: string, history: string[], known: Known): string | null {
  if (!history.length) return null;
  const all = text.trim().split(/\s+/).map((x) => x.replace(/[.,!?…:;]+$/u, "")).filter((x) => fold(x));
  let raw = all.filter((x, i) => !FILLER.test(fold(x)) && !(fold(x) === "olarak" && fold(all[i - 1] ?? "") === "tam"));
  const exact = all.some((x) => fold(x) === "tam");
  let opened = false;
  while (raw.length > 1 && OPENER.test(fold(raw[0]!))) {
    raw = raw.slice(1);
    opened = true;
  }
  if (!raw.length || raw.length > 7) return null;
  const last = history[0]!;

  const again = lastAct(raw, last, known);
  if (again) return again;

  // "Onu kapat", "2. ekrana al onu"
  const app = known.app(last);
  if (app) {
    const w = raw.map(fold);
    const at = w.findIndex((x) => /^(onu|bunu|sunu)$/.test(x));
    if (at >= 0 && /\b(ac|kapat|tasi|al|gotur|gonder|gecir)$/.test(w.filter((_, i) => i !== at).join(" "))) {
      const order = raw.filter((_, i) => i !== at).filter((x) => !/^(geri|tekrar|yeniden)$/.test(fold(x))).join(" ");
      return `${app} ${order}`;
    }
    if (/^(geri|tekrar|yeniden) (ac|kapat)$/.test(w.join(" "))) return `${app} ${raw[1]}`;
  }

  // Hesabın devamı: "çarpı iki", "bunu 3'e böl", "yarısı"
  const sum = known.sum(last);
  if (sum !== null) {
    const next = nextSum(raw, sum, known);
    if (next) return next;
  }

  // Seslenmeyi ve zamiri at: "O ne zaman doğdu?", "Onun yaşı kaç?"
  while (raw.length > 1 && /^(o|onun|kendisi|kendisinin|bunun)$/.test(fold(raw[0]!))) raw = raw.slice(1);
  const w = raw.map(fold);
  const t = w.join(" ");
  const said = raw.join(" ");

  const left = LEFT.exec(t);
  if (left) {
    const unit = left[1] ?? left[2] ?? left[3];
    const howMany = unit ? `kaç ${SPELLED[unit] ?? unit}` : `${exact ? "tam " : ""}ne kadar`;
    for (const h of history) {
      if (known.timer(h)) return `Süreye ${howMany} kaldı`;
      const p = askedPerson(h, known.notes);
      if (p?.aspect === "birthday") return `${p.who} doğum gününe ${howMany} kaldı`;
    }
    return null;
  }

  const aspect = ASPECTS.find(([re]) => re.test(t))?.[1];
  if (aspect) {
    for (const h of history) {
      const who = askedPerson(h, known.notes)?.who ?? lifeAsked(h)?.who ?? topicOf(h);
      if (who) return `${who} ${aspect}`;
    }
    return null;
  }

  // "Tokyo'da saat kaç?" → "peki New York'ta?"
  if (clockAsked(last) && raw.length <= 3 && /[dt][ae]$/.test(t) && !raw.some((x) => NOT_A_NAME.test(fold(x)) || /\d/.test(x))) return `${said} saat kaç`;
  // "Hangi yıl doğdu?" → "nerede?"
  if (/^nere(de|li)( dogdu)?$/.test(t)) {
    const life = lifeAsked(last);
    if (life && !life.died) return `${life.who} nerede doğdu`;
  }

  // Yalnızca kişi: "Peki Zeynep?", "Ya ablamın?"
  const who = whoIn(said, known.notes);
  if (who && (fold(who) === t || /^(ben|benimki)$/.test(t))) {
    const before = askedPerson(last, known.notes) ?? (opened ? history.map((h) => askedPerson(h, known.notes)).find(Boolean) : undefined);
    if (before) return `${who} ${before.rest}`;
    return null;
  }

  // Bilgi sorusunun devamı: "Peki Almanya'nın?", "Nerede?", "Nüfusu kaç?"
  const fact = factAsked(last);
  if (fact && opened && raw.length <= 3 && !raw.some((x) => NOT_A_NAME.test(fold(x)) || /\d/.test(x)) && !factAsked(said)) return `${said} ${fact.rest}`;
  const about = fact?.names[0] ?? topicOf(last) ?? lifeAsked(last)?.who;
  const probe = about && factAsked(`Konu ${said}`);
  if (probe && probe.names[0] === "Konu" && fold(probe.rest) === t) return `${about} ${said}`;

  // Gün ve yer: "Peki yarın?", "Ya İstanbul'da?", "Yarın Berlin'de?"
  const day = DAYS.find(([re]) => re.test(t));
  const place = raw.slice(day ? (day[1] === "öbür gün" ? 2 : 1) : 0).filter((x) => !/^(icin|nasil|olacak|ki|mi)$/.test(fold(x)));
  const named = place.length > 0 && place.length <= 3 && !place.some((x) => NOT_A_NAME.test(fold(x)));
  const located = named && (/['’][dt][ae]$/u.test(place.at(-1)!) || (opened && !place.some((x) => /\d/.test(x))));
  if ((day && !place.length) || located) {
    for (const h of history) {
      const q = askedAbout(h);
      if (!q || q.kind === "news") {
        if (located && h === last) break;
        continue;
      }
      const when = day?.[1] ?? ["", "yarın", "öbür gün"][q.day]!;
      const where = named ? place.join(" ") : q.place;
      const ask = q.kind === "weather" ? "hava nasıl" : { rise: "güneş ne zaman doğuyor", set: "güneş ne zaman batıyor", both: "gün doğumu ve gün batımı ne zaman" }[q.which];
      return [when, where, ask].filter(Boolean).join(" ");
    }
  }
  // "Yarın Berlin'de hava nasıl?" sonrası "Yağmur yağacak mı?" aynı günü ve yeri sorar.
  const now = askedAbout(said);
  const before = askedAbout(last);
  if (now?.kind === "weather" && before?.kind === "weather" && !now.place && !now.day && (before.day || before.place) && !/\b(hava\w*|bugun\w*|simdi|su an)\b/.test(t)) {
    return [["", "yarın", "öbür gün"][before.day], before.place, said].filter(Boolean).join(" ");
  }

  // Döviz: "Peki euro?", "100 dolar?", "Kaç euro?"
  for (const h of history) {
    const m = exchangeOf(h);
    if (!m || raw.length > 4) continue;
    const other = w.filter((x) => !CURRENCY.test(x));
    const c = exchangeOf(`${said} kaç`);
    if (c && other.length === 1 && (/^kac\b/.test(t) || /\b(olarak|cinsinden)$/.test(t)) && !/\d/.test(t)) return `${m.amount} ${m.from[1]} kaç ${c.from[1]}`.replace(/(\d)\.(\d)/, "$1,$2");
    if (c && other.length === 1 && !/\bkac\b/.test(t)) return `${said} kaç ${c.from[0] === m.to[0] ? m.from[1] : m.to[1]}`;
    if (!other.length && /^\d+( tane)?( kac)?$/.test(t)) return `${w[0]} ${m.from[1]} kaç ${m.to[1]}`;
    break;
  }

  // Bilgi: "Daha fazla anlat", "Peki Einstein?"
  if (/^(biraz )?(daha )?(fazla|detayli|ayrintili|uzun)( bilgi)?( (ver|anlat|soyle))?$|^(biraz )?daha (anlat|soyle)$|^devam(i|ini)?( (et|anlat|ne|soyle|oku))?$|^(detay|ayrinti)(lar|lari)?( (ver|anlat|soyle))?$/.test(t)) {
    const topic = topicOf(last) ?? lifeAsked(last)?.who;
    return topic ? `${topic} hakkında daha fazla bilgi ver` : null;
  }
  if (opened && raw.length <= 3 && !raw.some((x) => NOT_A_NAME.test(fold(x)) || /\d/.test(x))) {
    const q = askedAbout(last);
    if (q?.kind === "news") return `${said} haberleri`;
    const life = lifeAsked(last);
    if (life) return `${said} ${life.rest}`;
    if (topicOf(last)) return `${said} ${/\bkim/.test(fold(last)) ? "kimdir" : "nedir"}`;
  }
  return null;
}

/** Son yapılan işin devamı: "biraz daha", "geri al", "40 yap", "discord'u da", "iptal et", "10 dakika yap" */
function lastAct(raw: string[], last: string, known: Known): string | null {
  const w = raw.map(fold);
  const t = w.join(" ");
  if (known.timer(last)) {
    // "Yok ya, 25 olsun": birim öncekinden alınır.
    const other = /^(?:(?:yok|ya|hayir|pardon|dur|aslinda) )*(\d+) (?:olsun|yap)$/.exec(t);
    const unit = other && /\b(saniye|dakika|saat)/.exec(fold(last))?.[1];
    if (unit) return `Süreyi ${other[1]} ${unit} yap`;
    if (/^(?:(?:vazgectim|bosver|neyse|yok|hayir|aslinda) )?(?:onu |bunu |sunu )?(?:iptal(?: et| edelim)?|vazgectim|vazgec|sil|durdur|gerek yok|gerek kalmadi)$/.test(t)) return "Sayacı iptal et";
    const to = /^(?:onu |sureyi )?(.+ (?:saniye|dakika|dk|saat)) ?(daha uzat|uzat|daha ekle|ekle|daha|kisalt|yap|olsun|olarak degistir)$/.exec(t);
    const n = to && numberAt(to[1]!.split(" "), 0);
    if (to && n && n.size === to[1]!.split(" ").length - 1) return `Süreyi ${to[1]} ${/uzat|ekle|daha/.test(to[2]!) ? "uzat" : to[2] === "kisalt" ? "kisalt" : "yap"}`;
  }
  const step = known.step?.(last);
  if (!step) return null;
  if (step.action === "open_app" || step.action === "close_app") {
    const open = step.action === "open_app";
    if (t === (open ? "kapat" : "ac")) return `${step.value} ${open ? "kapat" : "aç"}`;
    // "Discord'u da", "bir de Discord'u"
    const also = /^(?:bir de )?(.+?)(?: (?:da|de))?(?: (ac|kapat))?$/.exec(t);
    if (also && (/^bir de /.test(t) || / (da|de)( ac| kapat)?$/.test(t))) {
      const from = /^bir de /.test(t) ? 2 : 0;
      const say = `${raw.slice(from, from + also[1]!.split(" ").length).join(" ")} ${(also[2] ?? (open ? "ac" : "kapat")) === "ac" ? "aç" : "kapat"}`;
      return known.app(say) ? say : null;
    }
    return null;
  }
  if (step.action === "media" && step.value === "play_pause" && /^(durdur|duraklat|kapat|sustur|devam( et)?|devam ettir|oynat)$/.test(t)) return `müziği ${/^(devam|oynat)/.test(t) ? "başlat" : "durdur"}`;
  if (step.action === "volume" && /^(un)?mute$/.test(step.value) && /^(ac|kapat)$/.test(t)) return `sesi ${t === "ac" ? "aç" : "kapat"}`;
  if (step.action === "media" && step.value !== "play_pause") return /^(bir daha|tekrar|yine|bunu da( gec)?|gec|bir tane daha)$/.test(t) ? last : null;
  const what = step.action === "volume" ? "sesi" : (step.action as string) === "brightness" ? "parlaklığı" : undefined;
  if (!what) return null;
  const way = step.value.startsWith("+") || step.value === "unmute" ? 1 : step.value.startsWith("-") ? -1 : 0;
  const move = (up: boolean) => `${what} ${up ? "artır" : "azalt"}`;
  const n = numberAt(w[0] === "yuzde" ? w.slice(1) : w, 0);
  const rest = n && w.slice((w[0] === "yuzde" ? 1 : 0) + n.size).join(" ");
  if (n && /^(yap|olsun|e getir|a getir|)$/.test(rest!) && n.value >= 0 && n.value <= 100 && Number.isInteger(n.value)) return `${what} ${n.value} yap`;
  if (/^(biraz |bi tik |bir tik )?(daha )?(kis|azalt|dusur|yukselt|artir|arttir|ac)$/.test(t) && /\b(daha|biraz|tik)\b/.test(t)) return move(/(yukselt|artir|arttir|ac)$/.test(t));
  const back = /^(?:(?:yok|ya|hayir|yo|aa|dur) )*(?:biraz |cok )?(?:cok|fazla)(?: oldu| geldi| actin| kistin)? (azalt|kis|dusur|artir|yukselt|ac)$/.exec(t);
  if (back) return move(/^(artir|yukselt|ac)$/.test(back[1]!));
  if (!way) return null;
  if (/^((biraz|bir|az) )?daha( da| fazla| cok)?$|^(yine|tekrar)$|^(az oldu|yetmez|yetmedi|az geldi)( biraz daha)?$/.test(t)) return move(way > 0);
  if (/^(cok|fazla|cok fazla|biraz fazla)( oldu| geldi| kistin| actin)( geri al| duzelt)?$|^(geri al|eski haline getir|eskisi gibi (olsun|yap)|bunu geri al|onu geri al)$/.test(t)) return move(way < 0);
  return null;
}

/** Önceki sonuca uygulanan işlem; sonucu `sum` yeniden hesaplayabilsin diye cümle olarak döner. */
function nextSum(raw: string[], value: number, known: Known): string | null {
  const w = raw.map(fold).filter((x) => !/^(bunu|onu|sunu|bunun|onun|buna|ona|bundan|ondan|sonucu|sonuca|sonuctan|da|de)$/.test(x));
  const t = w.join(" ");
  const v = String(Math.round(value * 1e6) / 1e6).replace(".", ",");
  const tryIt = (s: string) => (known.sum(s) === null ? null : s);
  if (/^yarisi( kac| ne)?$|^ikiye bol$/.test(t)) return tryIt(`${v} bölü 2`);
  if (/^(iki kati|2 kati)( kac| ne)?$/.test(t)) return tryIt(`${v} çarpı 2`);
  if (/^karesi( kac| ne)?$/.test(t)) return tryIt(`${v} çarpı ${v}`);
  if (/^(arti|eksi|carpi|bolu|karekoku|kupu|yuzde|\S+ kati)\b/.test(t)) return tryIt(`${v} ${t}`);
  const m = /^(.+?)(?: (?:ile|la|le))? (carp|bol|ekle|cikar|topla)(?:(?:[aeiu]?r)?s[ae][mk]?|[iu]nc[ae])?(?: (?:kac(?: eder| olur| yapar)?|ne (?:eder|olur|kadar(?: eder)?)))?$/.exec(t);
  if (!m) return null;
  const op = { carp: "çarpı", bol: "bölü", ekle: "artı", topla: "artı", cikar: "eksi" }[m[2]!]!;
  // "ikiyle", "3'e", "dörde", "beşi"
  for (const n of [m[1]!, m[1]!.replace(/'.*$/, ""), m[1]!.replace(/(yla|yle|la|le|ya|ye|yi|a|e|i|u)$/, ""), m[1]!.replace(/de$/, "t")]) {
    const s = tryIt(`${v} ${op} ${n}`);
    if (s) return s;
  }
  return null;
}
