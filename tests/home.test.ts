import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { dataFolder, fromJarvis, mendLinks } from "../electron/home";
import { DEFAULT_SETTINGS, initialState, reviveState, STATE_KEY, Store } from "../src/core/store";
import { afterWakeWord, withoutName } from "../src/core/text";
import { withoutMisheardName } from "../src/core/sound";

const made: string[] = [];
function appData(...files: string[]): string {
  const dir = mkdtempSync(path.join(tmpdir(), "velmor-"));
  made.push(dir);
  for (const f of files) {
    mkdirSync(path.join(dir, path.dirname(f)), { recursive: true });
    writeFileSync(path.join(dir, f), "{}");
  }
  return dir;
}
afterEach(() => made.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));

/** 1.6.0'ın diske yazdığı kayıt */
function old(settings: Record<string, unknown> = {}) {
  return {
    ...initialState("desktop"), version: 1, savedAt: 5, onboarded: true, modesAdded: true,
    settings: { ...DEFAULT_SETTINGS, assistantName: "Jarvis", userName: "Deniz", honorific: "patron", speechRate: 1.2, gestures: { palm: "mode:m1" }, ...settings },
    routines: [{ id: "m1", name: "Ders modu", phrases: ["ders zamanı"], steps: [{ action: "open_app", value: "Word", screen: "2" }, { action: "say", value: "Jarvis hazır" }] }],
    memory: [{ id: "h1", text: "Kahvemi şekersiz içerim", at: "2026-12-01" }],
    fixes: [{ heard: "potifi", meant: "Spotify", sure: true }],
    games: { balon: { best: 40, level: 0.5, plays: 3 } },
  };
}

describe("Jarvis'ten Velmor'a geçiş", () => {
  it("sabitlenmiş simge Velmor'a çevrilir, başka programın kısayoluna dokunulmaz", () => {
    const links: Record<string, string> = { "a.lnk": "C:\\x\\jarvis.EXE", "b.lnk": "C:\\x\\Word.exe", "c.lnk": "C:\\baska\\JARVIS.exe" };
    const hands = {
      read: (f: string) => { if (!links[f]) throw new Error("bozuk"); return { target: links[f]! }; },
      update: (f: string, target: string) => ((links[f] = target), true),
    };
    expect(mendLinks(["bozuk.lnk", ...Object.keys(links)], "C:\\x\\JARVIS.exe", "C:\\x\\Velmor.exe", hands)).toBe(1);
    expect(links).toEqual({ "a.lnk": "C:\\x\\Velmor.exe", "b.lnk": "C:\\x\\Word.exe", "c.lnk": "C:\\baska\\JARVIS.exe" });
  });

  it("eski klasörde kayıt varsa o klasör kullanılır, yoksa Velmor açılır", () => {
    const at = (...f: string[]) => path.basename(dataFolder(appData(...f)));
    expect(at("JARVIS/kayitlar.json")).toBe("JARVIS");
    expect(at("JARVIS/groq.key")).toBe("JARVIS");
    expect(at("JARVIS/Local Storage/leveldb/000003.log")).toBe("JARVIS");
    expect(at()).toBe("Velmor");
    // Kayıt içermeyen artık klasör, yeni kurulumu eski ada bağlamaz.
    expect(at("JARVIS/lockfile")).toBe("Velmor");
    expect(at("JARVIS/kayitlar.json", "Velmor/lockfile")).toBe("JARVIS");
    expect(at("JARVIS/kayitlar.json", "Velmor/kayitlar.json")).toBe("Velmor");
  });

  it("modlar, ayarlar, hafıza ve öğrenilenler aynen kalır; yalnızca ad değişir", () => {
    const was = old();
    const now = reviveState(JSON.parse(JSON.stringify(was)), "desktop");
    expect(now.settings.assistantName).toBe("Velmor");
    expect(now).toEqual({ ...was, version: 2, settings: { ...was.settings, assistantName: "Velmor", gestures: now.settings.gestures } });
    expect(now.routines[0]!.steps[1]!.value).toBe("Jarvis hazır");
  });

  it("kullanıcının koyduğu ad korunur; sonradan istenen Jarvis geri çevrilmez", () => {
    expect(reviveState(old({ assistantName: "Cuma" }), "desktop").settings.assistantName).toBe("Cuma");
    expect(reviveState(old({ assistantName: "JARVIS" }), "desktop").settings.assistantName).toBe("Velmor");
    const box = new Map([[STATE_KEY, JSON.stringify(old())]]);
    const storage = { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v) };
    const store = new Store("desktop", storage);
    store.patchSettings({ assistantName: "Jarvis" });
    expect(new Store("desktop", storage).state.settings.assistantName).toBe("Jarvis");
  });

  it("eski yedek dosyası açılır", () => {
    const store = new Store("desktop", { getItem: () => null, setItem: () => {} });
    const { settings, routines, memory, place, fixes, spor } = old();
    store.importJson(JSON.stringify({ app: "jarvis-asistan", version: 1, settings, routines, memory, place, fixes, spor }));
    expect(store.state.settings.assistantName).toBe("Velmor");
    expect(store.state.routines.map((r) => r.name)).toEqual(["Ders modu"]);
    expect(store.state.memory).toHaveLength(1);
  });

  it("reaktör görünüşü göze döner, Ultron kalır; sonradan seçilen reaktöre dokunulmaz", () => {
    const look = (look: string, version = 1) => reviveState({ ...old(), version, settings: { ...old().settings, look } }, "desktop").settings.look;
    expect([look("reactor"), look("face"), look("reactor", 2)]).toEqual(["velmor", "face", "reactor"]);
  });

  it("yalnızca Jarvis'ten kalma sağlam kaydın kopyası ayrılır", () => {
    expect(fromJarvis(JSON.stringify(old()))).toBe(true);
    expect(fromJarvis(JSON.stringify(initialState("desktop")))).toBe(false);
    expect(fromJarvis("{bozuk")).toBe(false);
    expect(fromJarvis(null)).toBe(false);
  });
});

describe("yeni ad", () => {
  it("Velmor, Felmor ve bir süre daha Jarvis uyandırır", () => {
    for (const name of ["Velmor", "Felmor", "velmor'a", "Hey Velmor", "Vel mor", "Jarvis", "Çarvis"]) expect(afterWakeWord(`${name}, saat kaç`, "Velmor"), name).toBe("saat kaç");
    expect(afterWakeWord("müziği kapat Velmor", "Velmor")).toBe("müziği kapat");
    expect(afterWakeWord("yarın hava nasıl olacak", "Velmor")).toBeNull();
    expect(withoutName("Jarvis, oyun modu", "Velmor")).toBe("oyun modu");
    expect(withoutMisheardName("Velnur yarın hava nasıl", "Velmor")).toBe("yarın hava nasıl");
  });

  it("yanlış duyulan ad da uyandırır; ses tanımanın gerçekten yazdıkları", () => {
    for (const name of ["Vermor", "Fermor", "Belmor", "Velmar", "Velmour", "Felmer", "Selmor", "Heybelmor", "Heyelmor", "Heyvelmor", "Eyvelmor", "Heyvel mor", "Teybel Mor"]) expect(afterWakeWord(`${name}, saat kaç`, "Velmor"), name).toBe("saat kaç");
  });

  it("“mor” geçen ve ada benzeyen sözler uyandırmaz", () => {
    for (const said of ["Delmor diye bir şehir var mı", "Velimor kazağını giymiş", "Evvel mor çiçekler vardı", "Hellmor diye bir şey duymadım", "Bana ver mor olanı", "Bir el mor boya sürelim", "Formu doldur", "Selma dün geldi", "Vermeer war ein Maler", "Elmer is hunting", "Walmart is closed today", "Farmer Joe lost his cow", "Er will mehr Geld haben", "Vielmehr wollte ich dich sehen", "Fehlt mir noch etwas"])
      expect(afterWakeWord(said, "Velmor"), said).toBeNull();
  });

  it("görünüş ve ses sözünde ad atılmaz, öbürlerinde atılır", () => {
    for (const cut of [afterWakeWord, withoutName]) {
      expect(cut("Jarvis görünümüne geç", "Velmor")).toBe("Jarvis görünümüne geç");
      expect(cut("Velmor sesine dön", "Velmor")).toBe("Velmor sesine dön");
      expect(cut("Jarvis sesini aç", "Velmor")).toBe("sesini aç");
      expect(cut("Velmor görünümünü ultron yap", "Velmor")).toBe("görünümünü ultron yap");
    }
  });

  it("kullanıcının koyduğu adda Jarvis uyandırmaz", () => {
    expect(afterWakeWord("Jarvis, saat kaç", "Cuma")).toBeNull();
  });

  it("günlük sözler ad sanılmaz", () => {
    for (const w of ["verim", "vermez", "vermek", "velev", "helva", "termos", "belki", "delmek", "gelmez", "gelmiş", "bilmem", "verme", "vermiyor", "bilmiyor", "elmas", "Belma", "Selma", "falan", "werden", "welcher", "vielmehr", "vermeer", "vapor", "filmler", "filmi", "Filmmusik"])
      expect([withoutMisheardName(`${w} yarın hava nasıl`, "Velmor"), afterWakeWord(`${w} yarın hava nasıl`, "Velmor")], w).toEqual([`${w} yarın hava nasıl`, null]);
  });
});
