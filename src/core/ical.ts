import { t } from "../i18n";
/**
 * Takvim dosyası (iCalendar, RFC 5545) okuma: yalnızca bir zaman aralığındaki etkinlikler çıkarılır. Takvime hiçbir şey yazılmaz.
 * Başlıklar başkalarının yazdığı veridir; söylenir ama komut sayılmaz.
 */
export interface CalendarEvent {
  title: string;
  /** ms */
  start: number;
  end: number;
  allDay: boolean;
  place?: string;
}

interface Fields {
  y: number;
  /** 1-12 */
  m: number;
  d: number;
  h: number;
  mi: number;
  s: number;
}
interface Moment extends Fields {
  /** "" yerel saat, "UTC" ya da bölge adı */
  zone: string;
  date: boolean;
}
interface Raw {
  uid: string;
  start: Moment;
  ms: number;
  title: string;
  place?: string;
  rule?: Record<string, string>;
  except: Set<number>;
  extra: Moment[];
  /** Yinelenen etkinliğin yalnızca bu gününün değiştirilmiş hâli */
  instead?: number;
  cancelled: boolean;
}

const DAY_MS = 86_400_000;
const WEEKDAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];

/** Outlook, bölgeleri Windows adıyla yazar. */
const WINDOWS_ZONES: Record<string, string> = {
  "W. Europe Standard Time": "Europe/Berlin", "Central Europe Standard Time": "Europe/Budapest", "Central European Standard Time": "Europe/Warsaw", "Romance Standard Time": "Europe/Paris",
  "GMT Standard Time": "Europe/London", "Greenwich Standard Time": "Atlantic/Reykjavik", "Turkey Standard Time": "Europe/Istanbul", "E. Europe Standard Time": "Europe/Chisinau", "FLE Standard Time": "Europe/Kiev",
  "GTB Standard Time": "Europe/Bucharest", "Russian Standard Time": "Europe/Moscow", "Eastern Standard Time": "America/New_York", "Central Standard Time": "America/Chicago", "Mountain Standard Time": "America/Denver", "Pacific Standard Time": "America/Los_Angeles",
  UTC: "UTC",
};
const clocks = new Map<string, Intl.DateTimeFormat | null>();
function clock(zone: string): Intl.DateTimeFormat | null {
  let c = clocks.get(zone);
  if (c === undefined) {
    try {
      c = new Intl.DateTimeFormat("en-US", { timeZone: WINDOWS_ZONES[zone] ?? zone.replace(/^\/.*?\/(?=[A-Z][a-z]+\/)/, ""), hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" });
    } catch {
      c = null; // Bilinmeyen bölge: bilgisayarın saati kabul edilir.
    }
    clocks.set(zone, c);
  }
  return c;
}

/** Bölgedeki saat → ms */
function toMs(f: Fields, zone: string): number {
  const utc = Date.UTC(f.y, f.m - 1, f.d, f.h, f.mi, f.s);
  if (zone === "UTC") return utc;
  const c = zone ? clock(zone) : null;
  if (!c) return new Date(f.y, f.m - 1, f.d, f.h, f.mi, f.s).getTime();
  const offset = (at: number) => {
    const p = Object.fromEntries(c.formatToParts(at).map((x) => [x.type, Number(x.value)]));
    return Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!, p.second!) - at;
  };
  // Yaz saati geçişinde ilk tahmin bir saat şaşabilir; ikinci bakış düzeltir.
  const guess = utc - offset(utc);
  return utc - offset(guess);
}

function moment(value: string, zone: string): Moment | null {
  const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?(Z)?)?$/.exec(value.trim());
  if (!m) return null;
  return { y: +m[1]!, m: +m[2]!, d: +m[3]!, h: +(m[4] ?? 0), mi: +(m[5] ?? 0), s: +(m[6] ?? 0), zone: m[7] ? "UTC" : zone, date: !m[4] };
}
const msOf = (x: Moment) => toMs(x, x.date ? "" : x.zone);

function duration(value: string): number {
  const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(value.trim());
  return m ? (m[1] === "-" ? -1 : 1) * ((+(m[2] ?? 0) * 7 + +(m[3] ?? 0)) * DAY_MS + +(m[4] ?? 0) * 3_600_000 + +(m[5] ?? 0) * 60_000 + +(m[6] ?? 0) * 1000) : 0;
}
const plain = (s: string) => s.replace(/\\n/gi, " ").replace(/\\([,;\\])/g, "$1").replace(/[\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 200);

function read(text: string): Raw[] {
  const out: Raw[] = [];
  const lines = text.replace(/\r?\n[ \t]/g, "").split(/\r?\n/);
  let now: { props: { name: string; zone: string; value: string }[] } | null = null;
  let inner = 0;
  for (const line of lines) {
    if (/^BEGIN:/i.test(line)) {
      if (/^BEGIN:VEVENT$/i.test(line.trim())) now = { props: [] };
      else if (now) inner++; // Etkinliğin içindeki uyarı (VALARM)
      continue;
    }
    if (/^END:/i.test(line)) {
      if (inner && now) inner--;
      else if (now && /^END:VEVENT$/i.test(line.trim())) {
        const raw = build(now.props);
        if (raw) out.push(raw);
        now = null;
      }
      continue;
    }
    if (!now || inner) continue;
    const m = /^([A-Z-]+)((?:;[^:"]*(?:"[^"]*"[^:"]*)*)?):(.*)$/i.exec(line);
    if (m) now.props.push({ name: m[1]!.toUpperCase(), zone: /;TZID="?([^";:]+)"?/i.exec(m[2]!)?.[1] ?? "", value: m[3]! });
  }
  return out;
}

function build(props: { name: string; zone: string; value: string }[]): Raw | null {
  const get = (name: string) => props.find((p) => p.name === name);
  const s = get("DTSTART");
  const start = s && moment(s.value, s.zone);
  if (!start) return null;
  const e = get("DTEND");
  const end = e && moment(e.value, e.zone);
  const from = msOf(start);
  const lasts = get("DURATION");
  const ms = end ? msOf(end) - from : lasts ? duration(lasts.value) : start.date ? DAY_MS : 0;
  const days = (name: string) => props.filter((p) => p.name === name).flatMap((p) => p.value.split(",").flatMap((v) => moment(v.split("/")[0]!, p.zone) ?? []));
  const rule = get("RRULE");
  const instead = get("RECURRENCE-ID");
  const place = plain(get("LOCATION")?.value ?? "");
  const at = instead && moment(instead.value, instead.zone);
  return {
    uid: get("UID")?.value ?? "",
    start,
    ms: Math.max(0, ms),
    title: plain(get("SUMMARY")?.value ?? "") || t("Adsız etkinlik"),
    ...(place && { place }),
    ...(rule && { rule: Object.fromEntries(rule.value.split(";").map((x) => x.split("=").map((y) => y.trim().toUpperCase()) as [string, string])) }),
    except: new Set(days("EXDATE").map(msOf)),
    extra: days("RDATE"),
    ...(at && { instead: msOf(at) }),
    cancelled: get("STATUS")?.value.trim().toUpperCase() === "CANCELLED",
  };
}

// ---- Yinelenen etkinlikler: günler tarih olarak (UTC gün numarası) hesaplanır, saat dilimine en son çevrilir ----

const dayNo = (y: number, m: number, d: number) => Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
const dateOf = (n: number) => {
  const d = new Date(n * DAY_MS);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), w: d.getUTCDay() };
};
const monthLength = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const MOST_STEPS = 20_000;

/** Kuralın verdiği günler, sırayla; `last`: bundan sonrası gerekmez. */
function* daysOf(rule: Record<string, string>, start: Moment, last: number): Generator<number> {
  const every = Math.max(1, Number(rule.INTERVAL) || 1);
  const first = dayNo(start.y, start.m, start.d);
  const byDay = (rule.BYDAY ?? "").split(",").flatMap((x) => {
    const m = /^([+-]?\d+)?(SU|MO|TU|WE|TH|FR|SA)$/.exec(x);
    return m ? [{ nth: Number(m[1] ?? 0), day: WEEKDAYS.indexOf(m[2]!) }] : [];
  });
  const list = (key: string) => (rule[key] ?? "").split(",").map(Number).filter((n) => n);
  const months = list("BYMONTH");
  const monthDays = list("BYMONTHDAY");
  const positions = list("BYSETPOS");
  const chosen = (days: number[]) => (positions.length ? positions.flatMap((p) => days.at(p > 0 ? p - 1 : p) ?? []).sort((a, b) => a - b) : days);
  /** Ayın kurala uyan günleri */
  const inMonth = (y: number, m: number): number[] => {
    const size = monthLength(y, m);
    const all = Array.from({ length: size }, (_, i) => ({ d: i + 1, w: dateOf(dayNo(y, m, i + 1)).w }));
    let days = all;
    if (monthDays.length) days = days.filter((x) => monthDays.some((n) => (n > 0 ? n : size + 1 + n) === x.d));
    if (byDay.length) days = days.filter((x) => byDay.some((b) => b.day === x.w && (!b.nth || (b.nth > 0 ? Math.ceil(x.d / 7) === b.nth : Math.ceil((size - x.d + 1) / 7) === -b.nth))));
    if (!monthDays.length && !byDay.length) days = days.filter((x) => x.d === start.d);
    return chosen(days.map((x) => dayNo(y, m, x.d)));
  };
  for (let step = 0; step < MOST_STEPS; step++) {
    let days: number[];
    let floor: number;
    if (rule.FREQ === "DAILY") {
      floor = first + step * every;
      const x = dateOf(floor);
      days = (!byDay.length || byDay.some((b) => b.day === x.w)) && (!months.length || months.includes(x.m)) && (!monthDays.length || monthDays.includes(x.d)) ? [floor] : [];
    } else if (rule.FREQ === "WEEKLY") {
      const begins = WEEKDAYS.indexOf(rule.WKST ?? "MO");
      const week = first - ((dateOf(first).w - begins + 7) % 7);
      floor = week + step * every * 7;
      const wanted = byDay.length ? byDay.map((b) => b.day) : [dateOf(first).w];
      days = chosen(Array.from({ length: 7 }, (_, i) => floor + i).filter((n) => wanted.includes(dateOf(n).w) && (!months.length || months.includes(dateOf(n).m))));
    } else if (rule.FREQ === "MONTHLY") {
      const at = start.y * 12 + start.m - 1 + step * every;
      const [y, m] = [Math.floor(at / 12), (at % 12) + 1];
      floor = dayNo(y, m, 1);
      days = !months.length || months.includes(m) ? inMonth(y, m) : [];
    } else if (rule.FREQ === "YEARLY") {
      const y = start.y + step * every;
      floor = dayNo(y, 1, 1);
      days = (months.length ? months.toSorted((a, b) => a - b) : [start.m]).flatMap((m) => inMonth(y, m));
    } else return;
    if (floor > last) return;
    for (const n of days) if (n >= first) yield n;
  }
}

function occurrences(e: Raw, from: number, to: number): number[] {
  const own = msOf(e.start);
  const out: number[] = [];
  const add = (at: number) => at < to && at + Math.max(e.ms, 1) > from && !e.except.has(at) && out.push(at);
  if (!e.rule) add(own);
  else {
    const until = e.rule.UNTIL ? moment(e.rule.UNTIL, e.start.zone) : null;
    const stop = until ? msOf(until) + (until.date ? DAY_MS - 1 : 0) : Infinity;
    const count = Number(e.rule.COUNT) || Infinity;
    const early = Math.floor((from - e.ms) / DAY_MS) - 2;
    let n = 0;
    for (const day of daysOf(e.rule, e.start, Math.floor(to / DAY_MS) + 1)) {
      if (++n > count) break;
      if (day < early) continue;
      const { y, m, d } = dateOf(day);
      const at = toMs({ ...e.start, y, m, d }, e.start.date ? "" : e.start.zone);
      if (at > stop) break;
      add(at);
    }
  }
  for (const x of e.extra) add(msOf(x));
  return out;
}

/** `from` ile `to` arasına değen etkinlikler, başlama sırasıyla */
export function eventsIn(text: string, from: number, to: number): CalendarEvent[] {
  const all = read(text);
  const moved = new Set(all.flatMap((e) => (e.instead === undefined ? [] : [`${e.uid}|${e.instead}`])));
  const out: CalendarEvent[] = [];
  for (const e of all) {
    if (e.cancelled) continue;
    for (const start of occurrences(e, from, to)) {
      if (e.instead === undefined && moved.has(`${e.uid}|${start}`)) continue;
      out.push({ title: e.title, start, end: start + e.ms, allDay: e.start.date, ...(e.place && { place: e.place }) });
    }
  }
  return out.sort((a, b) => a.start - b.start || Number(b.allDay) - Number(a.allDay)).slice(0, 500);
}

export const calendarName = (text: string): string => plain(/^X-WR-CALNAME(?:;[^:]*)?:(.+)$/im.exec(text.slice(0, 20_000))?.[1] ?? "");
export const isCalendar = (text: string): boolean => /^\ufeff?\s*BEGIN:VCALENDAR/i.test(text);

/** Gizli takvim adresi: yalnızca internetteki https adresleri. `webcal://` aynı şeydir. Uygun değilse `null` */
export function calendarAddress(raw: string): string | null {
  try {
    const url = new URL(raw.trim().replace(/^webcals?:/i, "https:"));
    const host = url.hostname.toLowerCase();
    if (url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443")) return null;
    if (!/^(?:[a-z0-9-]+\.)+[a-z][a-z0-9-]*$/.test(host) || /\.(?:local|localhost|internal|lan|home|test|arpa)$/.test(host)) return null;
    return url.href;
  } catch {
    return null;
  }
}
