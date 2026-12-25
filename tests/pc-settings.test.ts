import { describe, expect, it } from "vitest";
import { PAGES, settingsWish, tellSettings, type PcChange, type PcSettings, type SettingsContext } from "../src/core/pc-settings";

const set = (name: string, value: unknown) => ({ ask: "set", change: { name, value } });
const page = (p: string) => expect.objectContaining({ ask: "page", page: p });

describe("Windows ayarı sözleri", () => {
  it.each([
    ["Windows'u karanlık moda al", set("theme", "dark")],
    ["koyu temaya geç", set("theme", "dark")],
    ["açık temaya geç", set("theme", "light")],
    ["karanlık modu aç", set("theme", "dark")],
    ["karanlık modu kapat", set("theme", "light")],
    ["Bluetooth'u aç", set("bluetooth", true)],
    ["bluetoothu kapat", set("bluetooth", false)],
    ["Wi-Fi'yi kapat", set("wifi", false)],
    ["wifi aç", set("wifi", true)],
    ["Bluetooth açık mı", { ask: "read", name: "bluetooth" }],
    ["ekran 10 dakika sonra kapansın", set("screenOff", 10)],
    ["ekranım yarım saat sonra kapansın", set("screenOff", 30)],
    ["ekran hiç kapanmasın", set("screenOff", 0)],
    ["bilgisayar uyumasın", set("sleep", 0)],
    ["bilgisayar 1 saat sonra uyusun", set("sleep", 60)],
    ["bilgisayar iki saat kullanılmazsa uykuya geçsin", set("sleep", 120)],
    ["ekran kaç dakikada kapanıyor", { ask: "read", name: "screenOff" }],
    ["bilgisayar ne zaman uyuyor", { ask: "read", name: "sleep" }],
    ["gece ışığını aç", page("night")],
    ["bildirimleri kapat", page("notifications")],
    ["ekran ayarlarını aç", page("display")],
    ["Windows ayarlarını aç", page("home")],
    ["bilgisayarın ayarlarını aç", page("home")],
    ["Bluetooth ayarlarını aç", page("bluetooth")],
    ["Windows ses ayarlarını aç", page("sound")],
    ["duvar kağıdını değiştir", page("background")],
    ["güncellemeleri denetle", page("update")],
    ["ayarı geri al", { ask: "undo" }],
  ])("%s", (text, want) => expect(settingsWish(text)).toEqual(want));

  it.each([
    "ayarları aç", "ses ayarlarını aç", "gece modunu aç", "oyun modunu aç", "ışığı aç", "ekranı kapat", "bilgisayarı kapat", "bilgisayarı uyut", "ekranın parlaklığını azalt",
    "Discord'u kapat", "yarım saat sonra beni uyar", "saat kaç", "interneti araştır", "ders modunu kapat", "bilgisayarı 10 dakika sonra kapat", "mikrofonu kapat",
  ])("Windows ayarı değil: %s", (text) => expect(settingsWish(text)).toBeNull());

  it("her sayfanın adresi Windows'un kendi sayfasıdır", () => {
    for (const [uri] of Object.values(PAGES)) expect(uri).toMatch(/^(ms-settings:[a-z-]*|windowsdefender:)$/);
  });
});

function pc(start: Partial<PcSettings> = {}, yes = true) {
  let now: PcSettings = { theme: "light", bluetooth: true, wifi: null, screenOff: 10, sleep: 30, battery: false, ...start };
  const asked: string[] = [];
  const done: PcChange[] = [];
  const ctx: SettingsContext = {
    desk: {},
    confirm: async (q, lines = []) => (asked.push([q, ...lines].join(" ")), yes),
    settings: { read: async () => now, set: async (c) => (done.push(c), (now = { ...now, [c.name]: c.value }), true), open: async () => true },
  };
  return { asked, done, ctx, say: (text: string) => tellSettings(settingsWish(text)!, ctx, (s) => `${s}.`), now: () => now };
}

describe("Windows ayarı değiştirme", () => {
  it("sorar, değiştirir, geri alır", async () => {
    const p = pc();
    expect(await p.say("karanlık moda geç")).toBe("Windows artık koyu görünümde.");
    expect(p.asked).toEqual(["Windows koyu görünüme geçsin mi?"]);
    expect(p.ctx.desk?.done?.kind).toBe("settings");
    await p.say("ayarı geri al");
    expect(p.now().theme).toBe("light");
    expect(await p.say("ayarı geri al")).toContain("geri alabileceğim".replace("g", "G"));
  });

  it("hayır denince dokunmaz", async () => {
    const p = pc({}, false);
    expect(await p.say("bilgisayar uyumasın")).toBe("Tamam, değiştirmedim.");
    expect(p.done).toEqual([]);
  });

  it("Bluetooth kapanmadan önce uyarır, açılırken sormaz", async () => {
    const p = pc();
    await p.say("bluetooth'u kapat");
    expect(p.asked[0]).toContain("klavye ve farenin bağlantısı kesilir");
    await p.say("bluetooth'u aç");
    expect(p.asked).toHaveLength(1);
    expect(p.now().bluetooth).toBe(true);
  });

  it("zaten öyleyse ya da cihaz yoksa söyler", async () => {
    const p = pc();
    expect(await p.say("ekran 10 dakika sonra kapansın")).toContain("zaten 10 dakika");
    expect(await p.say("wifi'yi kapat")).toContain("bulamadım");
    expect(p.done).toEqual([]);
  });
});
