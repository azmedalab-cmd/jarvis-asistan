import { describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  (globalThis as { window?: unknown }).window ??= globalThis;
});

import { alarmAt, cancelWish, everyday, levelIn } from "../src/core/everyday";
import { soyle } from "./anlama/duzen";

const NOW = new Date(2026, 11, 24, 18, 0);
const at = (text: string, lang: "de" | "en") => alarmAt(text, lang, NOW)?.toString().slice(4, 21);

describe("Almanca ve İngilizce günlük söyleyiş", () => {
  it("yazıyla söylenen düzeyi okur", () => {
    expect(["thirty", "thirty five", "seven", "half", "100", "a hundred"].map((x) => levelIn(x, "en"))).toEqual([30, 35, 7, 50, 100, 100]);
    expect(["dreißig", "fünfunddreißig", "sieben", "hundert", "zwölf Prozent"].map((x) => levelIn(x, "de"))).toEqual([30, 35, 7, 100, 12]);
    expect([levelIn("300", "en"), levelIn("something", "en"), levelIn("laut", "de")]).toEqual([undefined, undefined, undefined]);
  });
  it.each([
    ["en", "Please set the volume to thirty percent", "volume:30"], ["en", "Can you mute the sound, please?", "volume:mute"], ["en", "Turn it up", "volume:+15"], ["en", "Could you open Steam for me?", "open_app:Steam"],
    ["de", "Mach bitte die Lautstärke auf dreißig", "volume:30"], ["de", "Mach mal lauter", "volume:+15"], ["de", "Mach Spotify zu", "close_app:Spotify"], ["de", "Mach die Musik aus", "media:play_pause"], ["de", "Kannst du Discord starten?", "open_app:Discord"],
  ] as const)("%s: %s", async (lang, said, acts) => expect((await soyle([said], lang)).acts).toBe(acts));
  it("sorulara ve Türkçeye karışmaz", () => {
    for (const [s, l] of [["Can you swim?", "en"], ["How loud is a jet?", "en"], ["Turn left", "en"], ["Mach das Licht aus", "de"], ["Kannst du schwimmen?", "de"], ["Was ist Lautstärke?", "de"], ["Mach es", "de"], ["sesi aç", "tr"]] as const) expect(everyday(s, l), s).toBeNull();
  });
  it("alarmın saatini ve gününü bulur", () => {
    expect(at("Set an alarm for 7 am", "en")).toBe("Dec 25 2026 07:00");
    expect(at("Wake me up at quarter to seven pm", "en")).toBe("Dec 24 2026 18:45");
    expect(at("Wake me tomorrow at half past eight", "en")).toBe("Dec 25 2026 08:30");
    expect(at("Weck mich um halb acht", "de")).toBe("Dec 25 2026 07:30");
    expect(at("Stell einen Wecker auf 20 Uhr 15", "de")).toBe("Dec 24 2026 20:15");
    expect(at("Weck mich morgen um Viertel nach sechs", "de")).toBe("Dec 25 2026 06:15");
    for (const s of ["Set a timer for 7 minutes", "When is my alarm?", "Cancel the alarm for 7", "The alarm was loud"]) expect(at(s, "en"), s).toBeUndefined();
    for (const s of ["Stelle einen Timer auf 5 Minuten", "Wann klingelt der Wecker?", "Lösch den Wecker"]) expect(at(s, "de"), s).toBeUndefined();
  });
  it("kurulan alarm iptal edilir", async () => {
    expect(["Delete the alarm", "Cancel all timers", "Turn off the alarm", "What is an alarm?"].map((x) => cancelWish(x, "en"))).toEqual(["one", "all", "one", null]);
    expect(["Lösch den Wecker", "Schalte alle Wecker aus", "Stell den Wecker ab", "Stell den Wecker auf 7", "Mach einen Timer an"].map((x) => cancelWish(x, "de"))).toEqual(["one", "all", "one", null, null]);
    const r = await soyle(["Set an alarm for 7 am", "Set a timer for 5 minutes", "Cancel the timer"], "en");
    expect([r.clock, r.reply]).toEqual(["07:00", "Cancelled: the one at 18:05, sir."]);
    expect((await soyle(["Weck mich um 7 Uhr", "Lösch den Wecker"], "de")).clock).toBe("");
  });
});
