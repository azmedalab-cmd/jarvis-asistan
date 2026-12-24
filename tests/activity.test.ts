import { describe, expect, it } from "vitest";
import { iniValue } from "../electron/obs";
import { Activity, gameName, isGame, summary, type Front } from "../src/core/activity";
import { runLocal } from "../src/core/local";
import { Store } from "../src/core/store";
import { newTalk } from "../src/core/talk";
import type { DeviceAction } from "../src/core/types";

const front = (path: string, more: Partial<Front> = {}): Front => ({ pid: 5, path, title: "", full: false, exclusive: false, ...more });
const JAVA = "C:\\Oyunlar\\java\\bin\\javaw.exe";
const known = new Set([JAVA.toLowerCase(), "c:\\program files (x86)\\steam\\steamapps\\common\\bongocat\\bongocat.exe"]);
const GAME = front(JAVA, { title: "Minecraft 1.21 - Tek oyunculu" });
const CHROME = front("C:\\Program Files\\Google\\Chrome\\chrome.exe", { pid: 9 });
const MIN = 60_000;

describe("oyunu tanıma", () => {
  it.each([
    [GAME, true],
    [front("D:\\Steam\\steamapps\\common\\Portal 2\\portal2.exe"), true],
    [front("C:\\Yerel\\Roblox\\Versions\\version-1\\RobloxPlayerBeta.exe"), true],
    [front("C:\\Yerel\\Roblox\\Versions\\version-1\\RobloxStudioBeta.exe"), false],
    [front("C:\\Program Files (x86)\\Steam\\steam.exe"), false],
    [front("C:\\Program Files (x86)\\Steam\\steamapps\\common\\BongoCat\\BongoCat.exe"), false],
    [front("C:\\Riot Games\\Riot Client\\RiotClientServices.exe"), false],
    [CHROME, false],
    [{ ...CHROME, full: true }, false],
    [front("C:\\x\\bilinmeyen.exe", { full: true, exclusive: true }), true],
  ])("%o", (f, yes) => expect(isGame(f, known)).toBe(yes));

  it("adı başlıktan, yoksa dosyadan gelir", () => {
    expect(gameName(GAME)).toBe("Minecraft 1.21");
    expect(gameName(front("", { title: "The Sims™ 4" }))).toBe("The Sims 4");
    expect(gameName(front("C:\\a\\portal_2.exe"))).toBe("portal 2");
    expect(gameName(front(""))).toBe("Oyun");
  });
});

describe("oyunu izleme", () => {
  it("başka pencereye geçilince oyun sürer, kapanınca süresi bir kez söylenir", () => {
    const a = new Activity();
    let open = true;
    const look = (f: Front | null, now: number) => a.look(f, known, () => open, now);
    expect(look(CHROME, 0)).toBeNull();
    expect(a.pace).toBe("full");
    look(GAME, MIN);
    expect(a.pace).toBe("game");
    look(CHROME, 30 * MIN);
    expect(a.pace).toBe("game");
    open = false;
    expect(look(CHROME, 61 * MIN)).toBeNull();
    expect(a.pace).toBe("full");
    expect(look(CHROME, 61.5 * MIN)).toEqual({ name: "Minecraft 1.21", since: MIN, ms: 60 * MIN });
    expect(look(CHROME, 62 * MIN)).toBeNull();
  });

  it("kendini yeniden başlatan oyunun süresi bölünmez", () => {
    const a = new Activity();
    a.look(GAME, known, () => true, 0);
    a.look(CHROME, known, () => false, 10 * MIN);
    expect(a.look({ ...GAME, pid: 6 }, known, () => true, 10 * MIN + 5000)).toBeNull();
    a.look(null, known, () => false, 20 * MIN);
    expect(a.look(null, known, () => false, 21 * MIN)?.ms).toBe(20 * MIN);
  });

  it("çok kısa oyun söylenmez", () => {
    const a = new Activity();
    a.look(GAME, known, () => true, 0);
    a.look(null, known, () => false, MIN);
    expect(a.look(null, known, () => false, 2 * MIN)).toBeNull();
  });

  it("tam ekran uygulama yalnızca hafifletir", () => {
    const a = new Activity();
    a.look({ ...CHROME, full: true }, known, () => true, 0);
    expect(a.pace).toBe("light");
    a.look(CHROME, known, () => true, 1);
    expect(a.pace).toBe("full");
  });
});

describe("oyun özeti", () => {
  it("kayıt varsa klasörü önerir", () => {
    expect(summary({ name: "Minecraft", ms: 83 * MIN }, false, "efendim")).toBe("Minecraft kapandı, efendim. 1 saat 23 dakika oynadınız.");
    expect(summary({ name: "Minecraft", ms: 5 * MIN }, true, "")).toContain("Kayıt klasörünü açayım mı?");
  });

  it.each([true, false])("“evet” klasörü açar (Claude yok: %s)", async (alone) => {
    const data = new Map<string, string>();
    const store = new Store("desktop", { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) });
    const acts: DeviceAction[] = [];
    const talk = { ...newTalk(), offer: { kind: "command" as const, text: "kayıt klasörünü aç" } };
    const tools = { store, act: async (a: DeviceAction) => (acts.push(a), { ok: true, message: "Kayıt klasörü açıldı" }), confirm: async () => true, say: () => {}, get: async () => "", sleep: async () => {} };
    expect(await runLocal("evet", { tools, apps: [], screens: [], sources: [], alone, talk } as Parameters<typeof runLocal>[1])).toContain("Kayıt klasörü açıldı");
    expect(acts).toEqual([{ type: "recordings" }]);
    expect(talk.offer).toBeUndefined();
  });

  it("OBS ayarını okur", () => {
    const ini = "\uFEFF[Output]\r\nMode=Simple\r\n\r\n[SimpleOutput]\r\nFilePath=D:/Kayıtlar\r\n[AdvOut]\r\nFilePath=yanlış\r\n";
    expect(iniValue(ini, "SimpleOutput", "FilePath")).toBe("D:/Kayıtlar");
    expect(iniValue(ini, "Output", "FilePath")).toBeUndefined();
  });
});
