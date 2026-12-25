import { describe, expect, it } from "vitest";
import { runLocal } from "../src/core/local";
import { daysText, nextOn, ringing, thing } from "../src/core/reminders";
import { initialState, Store } from "../src/core/store";
import { newTalk } from "../src/core/talk";
import { runTool, type ToolContext } from "../src/core/tools";
import type { Countdown } from "../src/core/types";

/** 25 Aralık 2026 Cuma, 16.30 */
const NOW = new Date(2026, 11, 25, 16, 30);
const at = (day: number, h: number, m = 0, month = 11, year = 2026) => new Date(year, month, day, h, m).getTime();
function setup(yes = true) {
  const store = new Store("desktop", { getItem: () => null, setItem: () => {} });
  store.state = initialState("desktop");
  const asked: string[] = [];
  const tools: ToolContext = { store, say: () => {}, sleep: async () => {}, get: async () => Promise.reject(new Error("yok")), act: async () => ({ ok: true, message: "" }), confirm: async (q) => (asked.push(q), yes) };
  const talk = newTalk();
  return { store, tools, asked, say: (text: string, now = NOW) => runLocal(text, { tools, apps: ["Google Chrome", "Discord"], alone: true, talk, now }), timers: () => store.state.timers };
}

describe("hatırlatma kurma", () => {
  it.each<[string, string, number]>([
    ["7'de annemi aramayı hatırlat", "annemi aramak", at(25, 19)],
    ["bana saat 8 buçukta ilaç içmemi hatırlat", "ilaç içmek", at(25, 20, 30)],
    ["akşam 7'de çöpü çıkarmayı hatırlatır mısın", "çöpü çıkarmak", at(25, 19)],
    ["yarın 9'da dişçiyi hatırlat", "dişçi", at(26, 9)],
    ["pazartesi 10'da toplantıyı hatırlat", "toplantı", at(28, 10)],
    ["19.30'da maçı hatırlat", "maç", at(25, 19, 30)],
    ["5 Ocak'ta saat 14'te dişçi randevumu hatırlat", "dişçi randevum", at(5, 14, 0, 0, 2027)],
    ["20 dakika sonra çayı hatırlat", "çay", NOW.getTime() + 1_200_000],
    ["yarın annemi aramayı hatırlat", "annemi aramak", at(26, 9)],
  ])("%s", async (text, label, when) => {
    const x = setup();
    expect(await x.say(text)).toMatch(/hatırlatacağım: /);
    expect(x.timers()).toEqual([{ label, at: when, remind: true }]);
  });
  it.each<[string, string, number[], number]>([
    ["her gün 9'da ilacımı hatırlat", "ilacım", [0, 1, 2, 3, 4, 5, 6], at(26, 9)],
    ["her akşam 8'de günlük yazmayı hatırlat", "günlük yazmak", [0, 1, 2, 3, 4, 5, 6], at(25, 20)],
    ["hafta içi her gün 7'de çantamı hazırlamayı hatırlat", "çantamı hazırlamak", [1, 2, 3, 4, 5], at(28, 7)],
    ["her pazartesi ve çarşamba 18'de sporu hatırlat", "spor", [1, 3], at(28, 18)],
    ["salı günleri saat 17'de kursu hatırlat", "kurs", [2], at(29, 17)],
    ["her sabah ilacımı hatırlat", "ilacım", [0, 1, 2, 3, 4, 5, 6], at(26, 8)],
  ])("yinelenen: %s", async (text, label, every, when) => {
    const x = setup();
    expect(await x.say(text)).toMatch(/hatırlatacağım: /);
    expect(x.timers()).toEqual([{ label, at: when, remind: true, every }]);
  });
  it("ne dediği anlaşılır", async () => {
    expect(await setup().say("7'de annemi aramayı hatırlat")).toBe("Bugün saat 19:00 hatırlatacağım: annemi aramak, efendim.");
    expect(await setup().say("yarın annemi aramayı hatırlat")).toMatch(/^Yarın saat 09:00 .*Başka bir saat/);
    expect(await setup().say("hafta içi her gün 7'de çantamı hatırlat")).toMatch(/^Hafta içi her gün saat 07:00 hatırlatacağım: çantam, efendim\. İlki /);
  });
  it("saati söylenmezse sorulur, cevabıyla kurulur", async () => {
    const x = setup();
    expect(await x.say("annemi aramayı hatırlat")).toMatch(/Ne zaman/);
    expect(x.timers()).toEqual([]);
    await x.say("yarın 10'da");
    expect(x.timers()).toEqual([{ label: "annemi aramak", at: at(26, 10), remind: true }]);
  });
  it("sayaç ve alarm eskisi gibi çalışır", async () => {
    const x = setup();
    await x.say("5 dakika sayaç kur");
    await x.say("sabah 7'de beni uyandır");
    expect(x.timers().map((t) => t.remind)).toEqual([undefined, undefined]);
    expect(await x.say("bunu hatırla: anahtar çekmecede")).not.toMatch(/hatırlatacağım/);
  });
  it.each([["annemi aramayı", "annemi aramak"], ["Ahmet'i", "Ahmet"], ["kitabı", "kitap"], ["ekmeği", "ekmek"], ["su içmeyi", "su içmek"], ["ödev", "ödev"], ["çöpü", "çöp"]])("%s → %s", (said, name) => expect(thing(said)).toBe(name));
});

describe("hatırlatmaları sorma, silme, erteleme", () => {
  const three = async () => {
    const x = setup();
    await x.say("7'de annemi aramayı hatırlat");
    await x.say("yarın 9'da dişçiyi hatırlat");
    await x.say("her gün 9'da ilacımı hatırlat");
    await x.say("10 dakika sayaç kur");
    return x;
  };
  it("sayılır", async () => {
    const x = await three();
    expect(await x.say("hatırlatmalarım neler")).toBe("3 hatırlatma var. Bugün saat 19:00: annemi aramak. Yarın saat 09:00: dişçi. Her gün 09:00: ilacım.");
    expect(await x.say("bugün hatırlatmam var mı")).toMatch(/Bir hatırlatma var\. Bugün/);
    expect(await setup().say("hatırlatmalarımı göster")).toMatch(/yok/);
  });
  it("adıyla silinir, sayaca dokunulmaz", async () => {
    const x = await three();
    expect(await x.say("annemi arama hatırlatmasını sil")).toMatch(/“annemi aramak” hatırlatmasını sildim/);
    expect(x.timers().map((t) => t.label)).toEqual(["dişçi", "ilacım", ""]);
    expect(await x.say("köpek hatırlatmasını sil")).toMatch(/Öyle bir hatırlatma yok/);
  });
  it("hepsini silmeden önce sorulur", async () => {
    const x = await three();
    await x.say("bütün hatırlatmaları sil");
    expect(x.asked).toEqual(["3 hatırlatma silinsin mi?"]);
    expect(x.timers()).toHaveLength(1);
    const no = setup(false);
    await no.say("7'de çayı hatırlat");
    await no.say("8'de sütü hatırlat");
    await no.say("bütün hatırlatmaları sil");
    expect(no.timers()).toHaveLength(2);
  });
  it("çaldıktan sonra ertelenir", async () => {
    const x = setup();
    await x.say("7'de annemi aramayı hatırlat");
    const due = x.timers();
    const later = new Date(at(25, 19, 0) + 5000);
    expect(ringing(due, later.getTime(), x.store).say).toBe("Hatırlatma: annemi aramak.");
    x.store.setTimers([]);
    expect(await x.say("10 dakika sonra tekrar hatırlat", later)).toMatch(/yeniden hatırlatacağım/);
    expect(x.timers()).toEqual([{ label: "annemi aramak", at: later.getTime() + 600_000, remind: true }]);
  });
});

describe("vakti gelince", () => {
  const store = setup().store;
  const one = (more: Partial<Countdown>): Countdown => ({ label: "ilaç", at: at(25, 9), remind: true, ...more });
  it("yinelenen bir sonrakine kurulur", () => {
    const r = ringing([one({ every: [1, 3] , at: at(23, 9) })], at(23, 9) + 1000, store);
    expect(r.say).toBe("Hatırlatma: ilaç.");
    expect(r.again.map((x) => x.at)).toEqual([at(28, 9)]);
  });
  it("bilgisayar kapalıyken geçen tek seferlik yine söylenir, yinelenen atlanır", () => {
    expect(ringing([one({})], at(25, 16), store).say).toBe("Bugün saat 09:00 hatırlatacaktım, o sırada kapalıydım: ilaç.");
    const daily = ringing([one({ every: [0, 1, 2, 3, 4, 5, 6] })], at(25, 16), store);
    expect(daily.say).toBe("");
    expect(daily.again.map((x) => x.at)).toEqual([at(26, 9)]);
  });
  it("yaz saatinde de aynı saatte çalar", () => expect(new Date(nextOn([0, 1, 2, 3, 4, 5, 6], 9, 0, new Date(2027, 2, 27, 10).getTime())).getHours()).toBe(9));
  it("gün adları", () => {
    expect(daysText([0, 1])).toBe("her pazartesi ve pazar");
    expect(daysText([0, 6])).toBe("hafta sonları");
  });
  it("kayıttan geri gelince bozulmaz, bozuk gün atılır", () => {
    const saved = JSON.stringify({ ...initialState("desktop"), savedAt: 1, timers: [{ label: "a", at: 5, remind: true, every: [1, 9, "x"], run: "başka" }] });
    const again = new Store("desktop", { getItem: () => saved, setItem: () => {} });
    expect(again.state.timers).toEqual([{ label: "a", at: 5, remind: true, every: [1] }]);
  });
  it("Claude'un aracı geçmişe kurmaz", async () => {
    const x = setup();
    expect((await runTool("set_reminder", { text: "a", at: "2020-01-01T10:00", days: [] }, x.tools)).isError).toBe(true);
    expect((await runTool("set_reminder", { text: "a", at: "2020-01-01T10:00", days: [1] }, x.tools)).isError).toBe(false);
    expect(x.timers()[0]!.every).toEqual([1]);
  });
});
