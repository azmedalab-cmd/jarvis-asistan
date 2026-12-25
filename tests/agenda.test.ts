import { describe, expect, it } from "vitest";
import { agendaWish, wantsBriefing } from "../src/core/agenda";
import { calendarAddress, calendarName, eventsIn, isCalendar, type CalendarEvent } from "../src/core/ical";
import { runLocal } from "../src/core/local";
import { initialState, Store } from "../src/core/store";
import { newTalk } from "../src/core/talk";
import type { ToolContext } from "../src/core/tools";

const NOW = new Date(2026, 11, 25, 7, 30);
const ics = (...events: string[]) => `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nX-WR-CALNAME:Deneme takvimi\r\n${events.map((e) => `BEGIN:VEVENT\r\nUID:${e.length}${e.slice(-6)}\r\n${e.replaceAll("\n", "\r\n")}\r\nEND:VEVENT\r\n`).join("")}END:VCALENDAR\r\n`;
const utc = (...x: [number, number, number, number?, number?]) => Date.UTC(x[0], x[1] - 1, x[2], x[3] ?? 0, x[4] ?? 0);
const year = [utc(2026, 1, 1), utc(2027, 1, 1)] as const;
const starts = (text: string, from = year[0], to: number = year[1]) => eventsIn(text, from, to).map((e) => new Date(e.start).toISOString().slice(0, 16));

describe("takvim dosyası", () => {
  it("saat dilimi, bütün gün, kaçışlar ve bölünmüş satır", () => {
    const text = ics("DTSTART;TZID=Europe/Berlin:20260710T100000\nDTEND;TZID=Europe/Berlin:20260710T113000\nSUMMARY:Diş hekimi\\, kontrol\n  randevusu\nLOCATION:Hauptstr. 1\\nBerlin\nBEGIN:VALARM\nSUMMARY:uyarı\nEND:VALARM", "DTSTART;VALUE=DATE:20261231\nSUMMARY:Yılbaşı");
    const [a, b] = eventsIn(text, ...year);
    expect(a).toEqual({ title: "Diş hekimi, kontrol randevusu", start: utc(2026, 7, 10, 8), end: utc(2026, 7, 10, 9, 30), allDay: false, place: "Hauptstr. 1 Berlin" });
    expect(b).toMatchObject({ title: "Yılbaşı", allDay: true, start: new Date(2026, 11, 31).getTime() });
    expect(calendarName(text)).toBe("Deneme takvimi");
  });
  it("Outlook'un Windows bölge adı da anlaşılır", () => expect(starts(ics("DTSTART;TZID=W. Europe Standard Time:20261210T090000\nSUMMARY:a"))).toEqual(["2026-12-10T08:00"]));
  it("haftalık: günler, aralık, bitiş, atlanan gün; yaz saatinde yerel saat değişmez", () => {
    expect(starts(ics("DTSTART;TZID=Europe/Berlin:20261019T180000\nRRULE:FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20261103T000000Z\nEXDATE;TZID=Europe/Berlin:20261021T180000\nSUMMARY:spor"))).toEqual(["2026-10-19T16:00", "2026-10-26T17:00", "2026-10-28T17:00", "2026-11-02T17:00"]);
    expect(starts(ics("DTSTART:20260105T100000Z\nRRULE:FREQ=WEEKLY;INTERVAL=2;COUNT=3\nSUMMARY:a"))).toEqual(["2026-01-05T10:00", "2026-01-19T10:00", "2026-02-02T10:00"]);
  });
  it("aylık ve yıllık", () => {
    expect(starts(ics("DTSTART:20260131T100000Z\nRRULE:FREQ=MONTHLY;COUNT=3\nSUMMARY:a"))).toEqual(["2026-01-31T10:00", "2026-03-31T10:00", "2026-05-31T10:00"]);
    expect(starts(ics("DTSTART:20260130T100000Z\nRRULE:FREQ=MONTHLY;BYDAY=-1FR;COUNT=2\nSUMMARY:a"))).toEqual(["2026-01-30T10:00", "2026-02-27T10:00"]);
    expect(starts(ics("DTSTART:20260130T100000Z\nRRULE:FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1;COUNT=2\nSUMMARY:a"))).toEqual(["2026-01-30T10:00", "2026-02-27T10:00"]);
    expect(starts(ics("DTSTART:20101228T100000Z\nRRULE:FREQ=YEARLY\nSUMMARY:doğum günü"))).toEqual(["2026-12-28T10:00"]);
  });
  it("değiştirilen ve iptal edilen gün", () => {
    const text = `BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:a\nDTSTART:20260105T100000Z\nRRULE:FREQ=DAILY;COUNT=3\nSUMMARY:ders\nEND:VEVENT\nBEGIN:VEVENT\nUID:a\nRECURRENCE-ID:20260106T100000Z\nDTSTART:20260106T150000Z\nSUMMARY:ders (geç)\nEND:VEVENT\nBEGIN:VEVENT\nUID:b\nDTSTART:20260107T100000Z\nSTATUS:CANCELLED\nSUMMARY:iptal\nEND:VEVENT\nEND:VCALENDAR`;
    expect(eventsIn(text, ...year).map((e) => e.title)).toEqual(["ders", "ders (geç)", "ders"]);
  });
  it("bozuk dosya ve sonsuz kural kilitlemez", () => {
    const t = performance.now();
    expect(starts(ics("DTSTART:19700101T000000Z\nRRULE:FREQ=DAILY;BYMONTH=2;BYMONTHDAY=30\nSUMMARY:a"))).toEqual([]);
    expect(starts(ics("DTSTART:20260101T000000Z\nRRULE:FREQ=SECONDLY\nSUMMARY:a"))).toEqual([]);
    expect(eventsIn("BEGIN:VCALENDAR\nBEGIN:VEVENT\nSUMMARY:yarım", ...year)).toEqual([]);
    expect(performance.now() - t).toBeLessThan(1500);
    expect(isCalendar("<html>")).toBe(false);
  });
  it("adres: yalnızca internetteki https", () => {
    expect(calendarAddress(" webcal://calendar.google.com/calendar/ical/x/basic.ics ")).toBe("https://calendar.google.com/calendar/ical/x/basic.ics");
    for (const x of ["http://a.com/x.ics", "https://localhost/x", "https://192.168.1.1/x", "https://[::1]/x", "https://nas.local/x", "https://a:b@c.com/x", "https://a.com:8080/x", "file:///c:/x.ics", "takvim"]) expect(calendarAddress(x)).toBeNull();
  });
});

function setup(events: CalendarEvent[] | string) {
  const store = new Store("desktop", { getItem: () => null, setItem: () => {} });
  store.state = initialState("desktop");
  const tools: ToolContext = { store, say: () => {}, sleep: async () => {}, get: async () => Promise.reject(new Error("yok")), act: async () => ({ ok: true, message: "" }), confirm: async () => true, events: async (from, to) => (typeof events === "string" ? events : events.filter((e) => e.end > from && e.start < to)) };
  return { store, say: (text: string) => runLocal(text, { tools, apps: ["Google Chrome"], alone: true, talk: newTalk(), now: NOW }) };
}
const event = (title: string, day: number, h: number, hours = 1): CalendarEvent => ({ title, start: new Date(2026, 11, day, h).getTime(), end: new Date(2026, 11, day, h + hours).getTime(), allDay: false });
const LIST = [event("Toplantı", 25, 10), event("Diş hekimi", 28, 14)];

describe("takvim soruları", () => {
  it.each(["bugün takvimimde ne var", "yarın randevum var mı", "takvimim", "bu hafta programım ne", "bugünkü etkinliklerimi söyle", "cuma günü boş muyum", "yarın işim var mı", "sıradaki toplantım ne", "diş randevum ne zaman"])("anlaşılır: %s", (t) => expect(agendaWish(t, NOW)).not.toBeNull());
  it.each(["bugün hava nasıl", "programları göster", "takvim uygulamasını aç", "bugün günlerden ne", "müzik programı aç", "boş ver", "toplantı modunu başlat"])("takvim sorusu değil: %s", (t) => expect(agendaWish(t, NOW)).toBeNull());
  it("cevaplar", async () => {
    const x = setup(LIST);
    expect(await x.say("bugün takvimimde ne var")).toBe("Bugün bir etkinliğiniz var: 10:00 Toplantı.");
    expect(await x.say("yarın randevum var mı")).toBe("Yarın takviminizde bir şey yok, efendim.");
    expect(await x.say("diş hekimi randevum ne zaman")).toBe("28 Aralık Pazartesi saat 14:00: Diş hekimi, efendim.");
    expect(await x.say("sıradaki etkinliğim ne")).toBe("Bugün saat 10:00: Toplantı, efendim.");
    expect(await x.say("takvimime toplantı ekle")).toMatch(/yalnızca okuyabiliyorum/);
    expect(await setup("Takviminiz bağlı değil").say("takvimim")).toMatch(/bağlı değil/);
  });
});

describe("sabah özeti", () => {
  it.each(["sabah özeti", "günün özetini ver", "bugün neler var", "günaydın sabah özetini söyle"])("%s", (t) => expect(wantsBriefing(t)).toBe(true));
  it("internet yokken bile takvimi ve hatırlatmaları söyler", async () => {
    const x = setup(LIST);
    await x.say("akşam 7'de annemi aramayı hatırlat");
    expect(await x.say("sabah özeti")).toBe("Günaydın, efendim. Bugün 25 Aralık Cuma. Havayı da söylememi isterseniz “Berlin'de yaşıyorum” gibi yerinizi söyleyin. Takviminizde bir etkinlik var: 10:00 Toplantı. Hatırlatmalar: 19:00 annemi aramak.");
  });
  it("her sabah kendiliğinden söylenebilir", async () => {
    const x = setup([]);
    expect(await x.say("her sabah 8'de sabah özetini söyle")).toBe("Her gün saat 08:00 sabah özetini söyleyeceğim, efendim.");
    expect(x.store.state.timers).toEqual([{ label: "sabah özeti", at: new Date(2026, 11, 25, 8).getTime(), remind: true, every: [0, 1, 2, 3, 4, 5, 6], run: "briefing" }]);
  });
});

describe("haber verilen toplantı takvim sorusu değildir", () => {
  it.each(["bunu hatırla: yarın toplantı var", "yarın toplantı var", "unutma yarın doktor randevum var", "yarın toplantı var bilgisini unut"])("%s", (said) => expect(agendaWish(said, NOW)).toBeNull());
  it.each(["yarın toplantım var mı", "yarın ne var takvimimde", "bugün takvimimde ne var"])("%s: takvime bakılır", (said) => expect(agendaWish(said, NOW)).toMatchObject({ ask: "day" }));
});
