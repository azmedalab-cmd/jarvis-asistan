import type { CalendarEvent } from "./ical";
import { clockIn, dayIn, hhmm, longDay } from "./reckon";
import { isReminder, reminderText } from "./reminders";
import type { Store } from "./store";
import { fold } from "./text";
import { todoLine } from "./todos";
import { forecast, headlines, weatherText, type Fetcher } from "./world";

/** Takvim soruları ve sabah özeti. Takvimi ana süreç okur (`electron/calendar.ts`); buraya yalnızca etkinlikler gelir. */
export interface AgendaContext {
  store: Store;
  get: Fetcher;
  /** Okunan etkinlikler; okunamadıysa nedeni. Telefonda yoktur. */
  events?: (from: number, to: number) => Promise<CalendarEvent[] | string>;
  desk?: { secret?: boolean };
}

/** Takvimi okur. Etkinlik geçen cevap işaretlenir ki "önceki konuşma" diye Claude'a gitmesin (`LogEntry.secret`). */
export async function readEvents(ctx: Pick<AgendaContext, "events" | "desk">, from: number, to: number): Promise<CalendarEvent[] | string> {
  const list = ctx.events ? await ctx.events(from, to) : PHONE;
  if (ctx.desk && typeof list !== "string" && list.length) ctx.desk.secret = true;
  return list;
}

export type AgendaWish = { ask: "day"; from: number; to: number; name: string } | { ask: "next" } | { ask: "when"; what: string } | { ask: "free"; from: number; to: number; name: string } | { ask: "write" };

const DAY_MS = 86_400_000;
const NOUN = /\b(?:takvim\w*|ajanda\w*|randevu\w*|etkinli[kg]\w*|toplanti\w*|gundemim\w*|programim\w*|programimiz\w*)\b/;
const start = (d: Date, plus = 0) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + plus).getTime();
const upper = (s: string) => s.charAt(0).toLocaleUpperCase("tr") + s.slice(1);

/** "Bugün takvimimde ne var", "yarın randevum var mı", "sıradaki toplantım ne", "cuma boş muyum" */
export function agendaWish(text: string, now: Date): AgendaWish | null {
  const t = fold(text).replace(/^(?:lutfen|bana|hadi) /, "").replace(/ (?:lutfen|bakalim|soyle|soyler misin|acaba)$/, "");
  const span = (): { from: number; to: number; name: string } => {
    if (/\bbu hafta\b/.test(t) && !/\bbu hafta sonu\b/.test(t)) return { from: now.getTime(), to: start(now, 7 - ((now.getDay() + 6) % 7)), name: "bu hafta" };
    if (/\b(?:gelecek|onumuzdeki|haftaya) hafta\b|\bhaftaya\b(?! \w*(?:pazar|sali|carsamba|persembe|cuma))/.test(t)) return { from: start(now, 7 - ((now.getDay() + 6) % 7)), to: start(now, 14 - ((now.getDay() + 6) % 7)), name: "gelecek hafta" };
    if (/\bhafta sonu\b/.test(t)) return { from: start(now, (6 - now.getDay() + 7) % 7), to: start(now, ((6 - now.getDay() + 7) % 7) + 2), name: "hafta sonu" };
    const day = dayIn(text, now)?.date ?? now;
    const away = Math.round((start(day) - start(now)) / DAY_MS);
    return { from: start(day), to: start(day, 1), name: away === 0 ? "bugün" : away === 1 ? "yarın" : longDay(day, false) };
  };
  if (/\b(?:takvim|ajanda|randevu|etkinli[kg]|toplanti)\w*\b.*\b(?:ekle|kaydet|olustur|koy|sil|tasi|ertele|iptal)\w*$/.test(t)) return { ask: "write" };
  if (/\b(?:bos|musait|dolu) (?:muyum|miyim)$|\b(?:isim|planim) var mi$/.test(t) && !clockIn(text)) return { ask: "free", ...span() };
  // "Bunu hatırla: yarın toplantı var", "toplantı var bilgisini unut": takvimin değil, hafızanın işi
  if (!NOUN.test(t) || /\b(?:hatirla|unut|unutma|not (?:al|et)|aklinda (?:tut|olsun|bulunsun)|haberin olsun|hafiza\w*)\b/.test(t)) return null;
  if (/^(?:bir )?(?:siradaki|sonraki|en yakin|ilk) (?:etkinli[kg]|toplanti|randevu|programim)\w*(?: (?:ne|ne zaman|hangisi|kacta|nedir))*$/.test(t)) return { ask: "next" };
  const when = /^(.+?) (?:ne zaman|saat kacta|kacta|hangi gun)$/.exec(t);
  if (when) {
    const what = when[1]!.replace(/\b(?:bugunku|yarinki|benim)\b/g, "").replace(/(randevu|toplanti|etkinli[kg])\w*$/, "").trim();
    return what ? { ask: "when", what } : { ask: "next" };
  }
  // "Yarın toplantı var" bir soru değil, haberdir.
  const asks = /\b(?:ne|neler|nasil|var (?:mi|miydi)|oku|goster|bak|say|listele|kac)\b/.test(t) || /^(?:bugunku |yarinki |bu haftaki )?(?:takvimim?|ajandam?|programim|randevularim|etkinliklerim|toplantilarim|gundemim)i?$/.test(t);
  // "Takvim uygulamasını aç" bir programdır.
  return asks && !/\b(?:uygulama|ac)\w*$/.test(t) ? { ask: "day", ...span() } : null;
}

const NOT_SET = "Takviminiz bağlı değil. Ayarlar, Genel bölümündeki Takvim alanına takviminizin gizli iCal adresini ekleyebilirsiniz";
const PHONE = "Takvimi yalnızca bilgisayardaki Velmor okuyabiliyor";

function line(e: CalendarEvent, from: number, days: boolean): string {
  const d = new Date(Math.max(e.start, from));
  const day = days ? `${d.toLocaleDateString("tr-TR", { weekday: "long" })} ` : "";
  return `${day}${e.allDay ? "bütün gün" : hhmm(new Date(e.start))} ${e.title}`.trim();
}

/** Takvim sorusunun cevabı */
export async function agenda(wish: AgendaWish, ctx: AgendaContext, now: Date, sir: (s: string) => string): Promise<string> {
  if (wish.ask === "write") return sir("Takviminizi yalnızca okuyabiliyorum. İsterseniz “yarın 9'da dişçiyi hatırlat” gibi bir hatırlatma kurabilirim");
  const ms = now.getTime();
  if (wish.ask === "next" || wish.ask === "when") {
    const list = await readEvents(ctx, ms, ms + 366 * DAY_MS);
    if (typeof list === "string") return sir(list);
    const stems = wish.ask === "when" ? wish.what.split(" ").filter((x) => x.length > 2).map((x) => x.slice(0, 4)) : [];
    const found = list.find((e) => e.end > ms && stems.every((k) => ` ${fold(e.title)}`.includes(` ${k}`)));
    if (!found) return sir(wish.ask === "when" ? `Takviminizde “${wish.what}” ile ilgili bir şey bulamadım` : "Takviminizde yaklaşan bir etkinlik yok");
    const away = Math.round((start(new Date(found.start)) - start(now)) / DAY_MS);
    const day = found.start <= ms ? "Şu an sürüyor" : away === 0 ? "Bugün" : away === 1 ? "Yarın" : longDay(new Date(found.start), away > 300);
    return `${day}${found.allDay || found.start <= ms ? "" : ` saat ${hhmm(new Date(found.start))}`}: ${sir(`${found.title}${found.place ? ` (${found.place})` : ""}`)}`;
  }
  const { from, to, name } = wish;
  const reminders = ctx.store.state.timers.filter((x) => isReminder(x) && x.at >= Math.max(from, ms) && x.at < to).sort((a, b) => a.at - b.at);
  const said = reminders.length ? ` Hatırlatmalar: ${reminders.map((x) => reminderText(x, ms)).join("; ")}.` : "";
  const list = await readEvents(ctx, from, to);
  if (typeof list === "string") return `${sir(list)}${said}`;
  if (!list.length) return `${sir(wish.ask === "free" ? `${upper(name)} takviminiz boş` : `${upper(name)} takviminizde bir şey yok`)}${said}`;
  const more = list.length > 8 ? ` Ayrıca ${list.length - 8} etkinlik daha var.` : "";
  return `${upper(name)} ${list.length === 1 ? "bir etkinliğiniz" : `${list.length} etkinliğiniz`} var: ${list.slice(0, 8).map((e) => line(e, from, to - from > DAY_MS * 1.5)).join("; ")}.${more}${said}`;
}

/** "Sabah özeti", "günün özeti", "bugün neler var" */
export const wantsBriefing = (text: string): boolean =>
  /^(?:gunaydin )?(?:bana )?(?:bugunun |gunluk )?(?:(?:sabah|gunun|gun|aksam) (?:ozet|brifing)\w*|gunluk (?:ozet|brifing)\w*|brifing\w*|bugunun ozeti|bugun neler var|bugun beni (?:ne|neler) bekliyor|gune hazirla)(?: (?:ver|soyle|oku|cikar|anlat|istiyorum|gec|yap|al))?(?: (?:misin|lutfen))?$/.test(fold(text));

/** Tarih, hava, takvim, hatırlatmalar ve haber. Ulaşılamayan bölüm atlanır, ötekiler söylenir. */
export async function briefing(ctx: AgendaContext, now: Date, honorific: string, sources?: { title: string; url: string }[]): Promise<string> {
  const { state } = ctx.store;
  const { place } = state;
  const ms = now.getTime();
  const [weather, events, news] = await Promise.all([
    place ? forecast(place, ctx.get).then((f) => weatherText(place, f, 0, "tr"), () => "") : "",
    ctx.events ? readEvents(ctx, ms, start(now, 1)).catch(() => "") : "",
    ctx.store.kind === "desktop" ? headlines("", "tr", ctx.get, 3).catch(() => []) : [],
  ]);
  const h = now.getHours();
  const parts = [`${[h >= 4 && h < 11 ? "Günaydın" : h >= 4 && h < 18 ? "İyi günler" : "İyi akşamlar", honorific].filter(Boolean).join(", ")}. Bugün ${longDay(now, false)}.`];
  if (weather) parts.push(weather);
  else if (!place) parts.push("Havayı da söylememi isterseniz “Berlin'de yaşıyorum” gibi yerinizi söyleyin.");
  if (typeof events !== "string") parts.push(events.length ? `Takviminizde ${events.length === 1 ? "bir etkinlik" : `${events.length} etkinlik`} var: ${events.slice(0, 6).map((e) => line(e, ms, false)).join("; ")}.` : "Takviminiz bugün boş.");
  const reminders = state.timers.filter((x) => isReminder(x) && x.run !== "briefing" && x.at > ms && x.at < start(now, 1)).sort((a, b) => a.at - b.at);
  if (reminders.length) parts.push(`Hatırlatmalar: ${reminders.map((x) => `${hhmm(new Date(x.at))} ${x.label}`).join("; ")}.`);
  const todos = todoLine(state.todos, ms);
  if (todos) parts.push(todos);
  if (news.length) {
    sources?.push(...news.map((x) => ({ title: x.source || x.title, url: x.url })));
    parts.push(`Haberlerden: ${news.map((x) => (/[.!?…]$/.test(x.title) ? x.title : `${x.title}.`)).join(" ")}`);
  }
  return parts.join(" ");
}

export { NOT_SET as CALENDAR_NOT_SET };
