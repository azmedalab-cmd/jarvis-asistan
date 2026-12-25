import { clockIn, dayIn, hhmm, longDay, parseAlarm } from "./reckon";
import type { Store } from "./store";
import type { Talk } from "./talk";
import { fold } from "./text";
import { parseTimer } from "./local";
import type { Countdown } from "./types";

/**
 * "7'de annemi aramayı hatırlat", "her gün 9'da ilacımı hatırlat", "hatırlatmalarım neler". Hatırlatmalar sayaçlarla aynı
 * listede durur (`timers`): Velmor kapanıp açılsa da sürer, iptal listeden silmektir. Yinelenen, çaldıkça bir sonrakine kurulur.
 */
const DAY_MS = 86_400_000;
const WEEK = ["pazar", "pazartesi", "sali", "carsamba", "persembe", "cuma", "cumartesi"];
const WEEK_NAMES = ["pazar", "pazartesi", "salı", "çarşamba", "perşembe", "cuma", "cumartesi"];
const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];
const WORK_DAYS = [1, 2, 3, 4, 5];

const ASKS = /\b(?:hatirlat|hatirlatir|hatirlatirsin|hatirlatsana|hatirlatabilir|hatirlatmani|hatirlatmayi unutma|unutturma|aklima getir)\b/;
const RINGS = /\b(?:uyandir|uyandirir|haber ver|haber verir|alarm|uyar)\b/;
const BRIEF = /\b(?:sabah|gunun|gun) ozet\w*\b/;

/** Yinelenme sözünü ayırır; kalan söz tek seferlik gibi okunur. "her" + ay ya da yıl: `null` gün */
function repeated(text: string): { days: number[]; rest: string } | null {
  const tokens = text.trim().split(/\s+/).filter((x) => fold(x));
  const w = tokens.map((x) => fold(x).split("'")[0]!);
  const dayName = (x: string | undefined) => WEEK.findIndex((d) => new RegExp(`^${d}(?:leri|lari|nin|si)?$`).test(x ?? ""));
  const cut = (from: number, to: number, days: number[], put: string[] = []) => ({ days, rest: [...tokens.slice(0, from), ...put, ...tokens.slice(to)].join(" ") });
  const daily = (i: number) => (w[i] === "her" && w[i + 1] === "gun" ? 2 : 0);
  for (let i = 0; i < w.length; i++) {
    if (w[i] === "hafta" && /^(ici|sonu|sonlari)$/.test(w[i + 1] ?? "")) {
      const own = i > 0 && w[i - 1] === "her" ? 1 : 0;
      let to = i + 2;
      if (/^(gunleri|gunu)$/.test(w[to] ?? "")) to++;
      const more = daily(to);
      // "Hafta sonu dişçiyi hatırlat" bir kezdir; yinelensin diye "her" ya da "günleri", "sonları" denir.
      if (!own && !more && w[i + 1] === "sonu" && to === i + 2) continue;
      return cut(i - own, to + more, w[i + 1] === "ici" ? WORK_DAYS : [0, 6]);
    }
    if (w[i] === "her") {
      const next = w[i + 1] ?? "";
      if (/^(gun|gunu)$/.test(next)) return cut(i, i + 2, EVERY_DAY);
      if (/^(sabah|ogle|oglen|aksam|gece)$/.test(next)) return cut(i, i + 1, EVERY_DAY);
      if (next === "hafta" && dayName(w[i + 2]) >= 0) return cut(i, i + 3, [dayName(w[i + 2])]);
    }
    // "Her pazartesi ve çarşamba", "salı günleri"
    const days: number[] = [];
    let to = w[i] === "her" ? i + 1 : i;
    for (let d = dayName(w[to]); d >= 0 || (days.length && w[to] === "ve" && dayName(w[to + 1]) >= 0); d = dayName(w[to])) {
      if (d >= 0) days.push(d);
      to++;
    }
    const plural = /^gunleri$/.test(w[to] ?? "");
    if (days.length && (w[i] === "her" || plural)) return cut(i, to + (plural || w[to] === "gunu" ? 1 : 0), [...new Set(days)].sort((a, b) => a - b));
  }
  return null;
}

/** `days` günlerinde aynı saatte: `after`'dan sonraki ilk an */
export function nextOn(days: number[], hour: number, minute: number, after: number): number {
  const d = new Date(after);
  for (let i = 0; i < 8; i++) {
    const at = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i, hour, minute);
    if (at.getTime() > after && days.includes(at.getDay())) return at.getTime();
  }
  return after + DAY_MS;
}

const HARD: Record<string, string> = { b: "p", c: "ç", ğ: "k" };
/** "annemi aramayı" → "annemi aramak", "ilacımı" → "ilacım", "kitabı" → "kitap" */
export function thing(said: string): string {
  const s = said.trim().replace(/^(?:bana|beni|bir|lütfen)\s+/i, "").replace(/[,;:]+$/, "");
  const words = s.split(/\s+/);
  const last = words.pop() ?? "";
  const [name, tail] = last.split(/['’]/);
  if (tail !== undefined) return [...words, name].join(" ");
  const verb = /^(.+m)([ae])(?:y|m)[ıi]$/i.exec(last);
  if (verb && last.length > 4) return [...words, `${verb[1]}${verb[2]}k`].join(" ");
  if (/^gerekti[ğg]ini$/i.test(last)) return [...words, "gerekiyor"].join(" ");
  // "Dişçi", "sütçü": sondaki harf ek değildir.
  if (/[fstkçşhp]ç[ıiuü]$/i.test(last)) return s;
  const stem = /^(.{2,}[aeıioöuü])y[ıiuü]$/i.exec(last)?.[1] ?? (last.length > 3 ? /^(.+[^aeıioöuü])[ıiuü]$/i.exec(last)?.[1] : undefined);
  return stem ? [...words, stem.replace(/[bcğ]$/, (x) => HARD[x]!)].join(" ") : s;
}

const wanted = (text: string) => text.replace(/\s+(?:diye|konusunda)(?=\s+(?:bana\s+)?hat[ıi]rlat)/i, "").replace(/[,.!?]*$/, "");
const FILLER = /^(?:icin|bana|beni|bir|lutfen|kur|kurar|misin|musun|ver|verir|haber|hatirlat\w*|unutturma|aklima|getir|alarm|uyandir\w*|uyar|saat|saatte|olunca|gelince|tam|gunu|gun|jarvis|velmor|sunu|bunu|unutma)$/;

function whenText(at: number, now: number): string {
  const d = new Date(at);
  const days = Math.round((new Date(at).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / DAY_MS);
  return `${days === 0 ? "bugün" : days === 1 ? "yarın" : longDay(d, d.getFullYear() !== new Date(now).getFullYear())} saat ${hhmm(d)}`;
}
export function daysText(days: number[]): string {
  if (days.length === 7) return "her gün";
  if (days.join() === WORK_DAYS.join()) return "hafta içi her gün";
  if (days.join() === "0,6") return "hafta sonları";
  // Hafta pazartesiyle başlar.
  const names = days.toSorted((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => WEEK_NAMES[d]);
  return `her ${names.length > 1 ? `${names.slice(0, -1).join(", ")} ve ${names.at(-1)}` : names[0]}`;
}
const upper = (s: string) => s.charAt(0).toLocaleUpperCase("tr") + s.slice(1);
export const isReminder = (x: Countdown): boolean => !!x.remind;

/** "annemi aramak; bugün saat 19.00" */
export const reminderText = (x: Countdown, now: number): string => `${x.every ? `${daysText(x.every)} ${hhmm(new Date(x.at))}` : whenText(x.at, now)}: ${x.label}`;

/** Son çalan hatırlatma: "10 dakika ertele" */
const rung = new WeakMap<Store, { x: Countdown; at: number }>();
const SNOOZE_MS = 30 * 60_000;

const DEFAULT_HOUR = 9;

/** Hatırlatmayla ilgili söz; değilse `null`. `confirm`: hepsini silmeden önce sorulur. */
export async function remind(text: string, store: Store, talk: Talk | undefined, now: Date, confirm: (q: string) => Promise<boolean>, sir: (s: string) => string): Promise<string | null> {
  const t = fold(text).replace(/^(?:lutfen|hadi|jarvis|velmor) /, "").replace(/ (?:lutfen|bakalim)$/, "");
  const ms = now.getTime();
  const kept = () => store.state.timers.filter((x) => x.at > ms);
  const mine = () => kept().filter(isReminder).sort((a, b) => a.at - b.at);
  const add = (x: Countdown) => store.setTimers([...kept(), x]);

  // Saati sorulan hatırlatmanın cevabı
  const waiting = talk?.remind;
  if (talk) talk.remind = undefined;
  if (waiting && !ASKS.test(t) && t.split(" ").length <= 6 && (clockIn(text) || dayIn(text, now) || parseTimer(`${text} sayaç kur`))) return remind(`${text} ${waiting} hatırlat`, store, talk, now, confirm, sir);

  const last = rung.get(store);
  if (last && ms - last.at < SNOOZE_MS) {
    const again = /^(?:(.+?) )?(?:ertele|(?:sonra )?(?:yine|tekrar|bir daha|yeniden) (?:hatirlat|soyle))$/.exec(t);
    const by = again && (again[1] ? parseTimer(`${again[1].replace(/ (?:sonraya|sonra|kadar)$/, "")} sonra haber ver`)?.seconds : 600);
    if (by) {
      rung.delete(store);
      add({ label: last.x.label, at: ms + by * 1000, remind: true, ...(last.x.run && { run: last.x.run }) });
      return sir(`Tamam, saat ${hhmm(new Date(ms + by * 1000))} yeniden hatırlatacağım`);
    }
  }

  if (/^(?:(?:bugun|yarin|butun|tum|kurulu) )?(?:icin )?hatirlatma(?:lar|larim|larimi|lari|lara|m)?(?: (?:neler|ne|var mi|goster|oku|soyle|say|listele|bak|listesi))?$|^(?:bana )?(?:bugun |yarin )?ne(?:yi|leri)? hatirlata\w+$/.test(t) && t !== "hatirlatma") {
    const day = /\b(bugun|yarin)\b/.exec(t)?.[1];
    const end = new Date(ms).setHours(24, 0, 0, 0);
    const list = mine().filter((x) => !day || (day === "bugun" ? x.at < end : x.at >= end && x.at < end + DAY_MS));
    if (!list.length) return sir(`${day ? `${upper(day === "bugun" ? "bugün" : "yarın")} için hatırlatma` : "Kurulu hatırlatma"} yok`);
    return `${list.length === 1 ? "Bir hatırlatma" : `${list.length} hatırlatma`} var. ${list.slice(0, 8).map((x) => `${upper(reminderText(x, ms))}.`).join(" ")}`;
  }
  const cancel = /^(?:(.+?) )?(?:hatirlatma(?:lar|larim|larimi|lari|lara|yi|sini|mi|larin)?(?: hepsini| tumunu)?) (?:iptal(?: et)?|sil|kaldir|kapat)$|^(?:artik )?(.+?) artik hatirlatma$|^artik (.+?) hatirlatma$/.exec(t);
  if (cancel) {
    const which = (cancel[1] ?? cancel[2] ?? cancel[3] ?? "").replace(/^(?:tum|butun|hepsi|su|bu|o|kurulu)$/, "");
    const list = mine();
    if (!list.length) return kept().length ? null : sir("Kurulu hatırlatma yok");
    const stems = which.split(" ").filter((x) => x.length > 2).map((x) => x.slice(0, 4));
    let gone = which ? list.filter((x) => stems.length && stems.every((k) => ` ${fold(x.label)}`.includes(` ${k}`))) : list;
    if (which === "son") gone = [store.state.timers.filter(isReminder).at(-1)!];
    if (!gone.length) return sir(`Öyle bir hatırlatma yok. Kurulu olanlar: ${list.map((x) => x.label).join(", ")}`);
    if (gone.length > 1 && !(await confirm(`${gone.length} hatırlatma silinsin mi?`))) return sir("Tamam, silmedim");
    store.setTimers(kept().filter((x) => !gone.includes(x)));
    return sir(gone.length > 1 ? `${gone.length} hatırlatma silindi` : `“${gone[0]!.label}” hatırlatmasını sildim`);
  }

  const brief = BRIEF.test(t);
  const every = repeated(text);
  if (/\bher (?:ay|yil|sene|saat|dakika)\b/.test(t) && ASKS.test(t)) return sir("Yalnızca her gün, hafta içi, hafta sonu ya da haftanın belli günleri yineleyebiliyorum");
  if (!ASKS.test(t) && !(every && (RINGS.test(t) || brief))) return null;
  // "20 dakika sonra çayı hatırlat"
  const short = every ? null : parseTimer(text);
  if (short) {
    const label = thing(short.label);
    if (!label) return null; // "5 dakika sonra hatırlat": düz sayaç
    add({ label, at: ms + short.seconds * 1000, remind: true });
    return sir(`Saat ${hhmm(new Date(ms + short.seconds * 1000))} hatırlatacağım: ${label}`);
  }
  const clean = wanted(every?.rest ?? text);
  const words = clean.split(/\s+/).filter((x) => fold(x));
  // "Yarın" eklenince söylenen saat, günün saati olarak okunur: "her gün 9'da" sabah dokuzdur.
  const alarm = parseAlarm(`${every ? "yarın " : ""}${clean} hatırlat`, now);
  const day = every ? null : dayIn(clean, now);
  // "Yarın sabah" saattir, "akşam yemeği" değildir.
  const part = every || day ? /\b(sabah|ogle|oglen|aksam|gece)\b(?! (?:yeme|namaz|kahvalti|ders|nobet))/.exec(fold(every?.rest ?? clean))?.[1] : undefined;
  const rest = alarm
    ? alarm.label
    : words.filter((x, i) => !(day && i >= day.from && i < day.to) && !FILLER.test(fold(x)) && !(part && fold(x) === part)).join(" ");
  const label = brief ? "sabah özeti" : thing(rest.split(" ").filter((x) => !FILLER.test(fold(x))).join(" ")) || (alarm?.wake || RINGS.test(t) ? "uyanma vakti" : "");
  if (!label) return ASKS.test(t) && t.split(" ").length <= 3 ? sir("Neyi, ne zaman hatırlatayım? Örneğin “7'de annemi aramayı hatırlat” diyebilirsiniz") : null;

  let at: number;
  let guessed = false;
  if (alarm) at = alarm.at.getTime();
  else if (every || day) {
    guessed = true;
    const hour = part ? { sabah: 8, ogle: 12, oglen: 12, aksam: 20, gece: 22 }[part]! : DEFAULT_HOUR;
    at = new Date(day?.date ?? now).setHours(hour, 0, 0, 0);
    if (day && at <= ms) at = new Date(ms).setMinutes(60, 0, 0);
  } else {
    if (talk) talk.remind = rest;
    return sir(`Ne zaman hatırlatayım? Örneğin “7'de” ya da “yarın sabah” deyin`);
  }
  const clock = new Date(at);
  if (every) at = nextOn(every.days, clock.getHours(), clock.getMinutes(), ms);
  add({ label, at, remind: true, ...(every && { every: every.days }), ...(brief && { run: "briefing" as const }) });
  const when = every ? `${daysText(every.days)} saat ${hhmm(clock)}` : whenText(at, ms);
  const soon = every && at - ms > DAY_MS ? ` İlki ${whenText(at, ms)}.` : "";
  const tail = guessed ? " Başka bir saat isterseniz saatiyle birlikte yeniden söyleyin." : "";
  return `${sir(brief ? `${upper(when)} sabah özetini söyleyeceğim` : `${upper(when)} hatırlatacağım: ${label}`)}${soon}${tail}`;
}

/** Bu kadar geciken yinelenen hatırlatma söylenmez, sıradakine kurulur; tek seferlik bir hafta içinde yine söylenir. */
const LATE_AGAIN_MS = 3 * 3_600_000;
const LATE_ONCE_MS = 7 * DAY_MS;

/** Vakti gelen hatırlatmalar: söylenecek söz, yeniden kurulacaklar ve sabah özeti istenip istenmediği */
export function ringing(due: Countdown[], now: number, store: Store): { say: string; again: Countdown[]; briefing: boolean } {
  const again = due.flatMap((x) => {
    const c = new Date(x.at);
    return x.every ? [{ ...x, at: nextOn(x.every, c.getHours(), c.getMinutes(), now) }] : [];
  });
  const fresh = due.filter((x) => now - x.at < (x.every ? LATE_AGAIN_MS : LATE_ONCE_MS));
  const told = fresh.filter((x) => x.run !== "briefing");
  if (told.length) rung.set(store, { x: told.at(-1)!, at: now });
  const late = told.filter((x) => now - x.at > 10 * 60_000);
  const intime = told.filter((x) => !late.includes(x));
  const say = [
    intime.length ? `Hatırlatma: ${intime.map((x) => x.label).join(", ")}.` : "",
    ...late.map((x) => `${upper(whenText(x.at, now).replace(/^(?!bugün)(?=\d)/, ""))} hatırlatacaktım, o sırada kapalıydım: ${x.label}.`),
  ].filter(Boolean).join(" ");
  return { say, again, briefing: fresh.some((x) => x.run === "briefing") };
}
