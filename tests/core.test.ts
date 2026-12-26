import { describe, expect, it } from "vitest";
import { afterWakeWord, forSpeech, isNoise, SentenceSplitter, withoutName } from "../src/core/text";
import { findApp, launchable, windowsOf } from "../src/core/apps";
import { matchRoutine, runRoutine, cleanRoutine, speechHints } from "../src/core/routines";
import { parseVolume, safeUrl } from "../src/core/actions";
import { newerRecord, initialState, mergeSettings, reviveState, Store, DEFAULT_SETTINGS } from "../src/core/store";
import { concat, Segmenter } from "../src/voice/vad";
import type { Routine } from "../src/core/types";

const memoryStorage = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe("yazılan cümlede asistanın adı", () => {
  it.each([
    ["Jarvis, sesi kapat", "sesi kapat"],
    ["hey jarvis discordu aç", "discordu aç"],
    ["Discord'u aç Jarvis", "Discord'u aç"],
    ["oyun modunda jarvis bana ne söylesin", "oyun modunda jarvis bana ne söylesin"],
    ["Merhaba", "Merhaba"],
    ["Jarvis", "Jarvis"],
  ])("%s", (text, rest) => expect(withoutName(text, "Jarvis")).toBe(rest));
});

describe("uyandırma adı", () => {
  it.each([
    ["Jarvis, oyun modunu etkinleştir.", "oyun modunu etkinleştir."],
    ["Çarvis saat kaç?", "saat kaç?"],
    ["Hey Carvis! Spotify'ı aç", "Spotify'ı aç"],
    ["Jar vis hava nasıl", "hava nasıl"],
    ["Jarvis.", ""],
    ["Hey Jarvis!", ""],
    ["Müziği kapat Jarvis", "Müziği kapat"],
  ])("%s", (said, command) => expect(afterWakeWord(said, "Jarvis")).toBe(command));

  it.each(["Servis ne zaman gelir?", "Bugün hava çok güzel", "Yarın akşam yemeğe gidelim mi acaba"])("uyanmaz: %s", (said) =>
    expect(afterWakeWord(said, "Jarvis")).toBeNull(),
  );

  it("değiştirilen ada uyar", () => {
    expect(afterWakeWord("Friday, ışıkları kapat", "Friday")).toBe("ışıkları kapat");
    expect(afterWakeWord("Jarvis, ışıkları kapat", "Friday")).toBeNull();
    expect(afterWakeWord("Hey Kara Şimşek, neredesin", "Kara Şimşek")).toBe("neredesin");
  });
});

describe("ses tanıma gürültüsü", () => {
  it.each(["[Müzik]", "Altyazı M.K.", "İzlediğiniz için teşekkürler.", " ", "."])("atılır: %s", (t) => expect(isNoise(t)).toBe(true));
  it.each(["Evet", "Teşekkürler", "Saat kaç?"])("korunur: %s", (t) => expect(isNoise(t)).toBe(false));
});

describe("cümle bölme", () => {
  it("akan metni cümle cümle verir", () => {
    const s = new SentenceSplitter();
    const out = ["Elbette efen", "dim. Saat on", " iki. Dr. Ayşe 3. katta. Baş", "ka?"].flatMap((d) => s.push(d));
    expect([...out, ...s.flush()]).toEqual(["Elbette efendim.", "Saat on iki.", "Dr. Ayşe 3. katta.", "Başka?"]);
  });
  it("markdown ve bağlantıları okumaz", () => {
    expect(forSpeech("**Tamam**, [burada](https://x.com) https://a.b/c `kod`")).toBe("Tamam, burada kod");
  });
});

const routine = (name: string, ...phrases: string[]): Routine => ({ id: name, name, phrases, steps: [{ action: "say", value: "x" }] });
const routines = [routine("Oyun modu", "oyun zamanı"), routine("Çalışma modu"), routine("Oyun modu gece")];

describe("komut eşleştirme", () => {
  it.each([
    ["Oyun modunu etkinleştir", "Oyun modu"],
    ["oyun modunu açar mısın lütfen?", "Oyun modu"],
    ["Oyun zamanı!", "Oyun modu"],
    ["çalışma moduna geç", "Çalışma modu"],
    ["oyun modu gece", "Oyun modu gece"],
  ])("%s", (said, name) => expect(matchRoutine(said, routines)?.name).toBe(name));

  it.each(["oyun modunu kapat", "oyun modunu etkinleştirme", "oyun modu nedir", "oyun moduna Spotify ekle", "oyun"])("Claude'a bırakılır: %s", (said) =>
    expect(matchRoutine(said, routines)).toBeUndefined(),
  );

  it("bir adım başarısız olsa da devam eder", async () => {
    const acted: string[] = [];
    const r = cleanRoutine({ name: "Test", steps: [{ action: "open_app", value: "Yok" }, { action: "volume", value: "30" }, { action: "say", value: "bitti" }] }, "1");
    const result = await runRoutine(r, {
      act: async (a) => (acted.push(a.type), a.type === "open_app" ? { ok: false, message: "yok" } : { ok: true, message: "ses" }),
      say: () => acted.push("say"),
      sleep: async () => {},
    });
    expect(acted).toEqual(["open_app", "volume", "say"]);
    expect(result.failed).toEqual(["yok"]);
  });
});

describe("uygulama bulma", () => {
  const apps = launchable(
    [
      ["Steam", "S"], ["Steam Support Center", "http://support.steampowered.com/"], ["Discord", "D"], ["Visual Studio Code", "V"],
      ["Uninstall Razer Cortex", "U"], ["Razer Cortex", "R"], ["Rechner", "C"], ["Minecraft Launcher", "M"], ["VLC media player", "L"],
      ["Release Notes", "NEWS.txt"], ["WhatsApp", "W"], ["Roblox", "1"], ["Roblox", "2"],
    ].map(([name, id]) => ({ name: name!, id: id! })),
  );
  it("kaldırma araçlarını ve web kısayollarını gizler", () => {
    expect(apps.map((a) => a.name)).toEqual(["Steam", "Discord", "Visual Studio Code", "Razer Cortex", "Rechner", "Minecraft Launcher", "VLC media player", "WhatsApp", "Roblox"]);
  });
  it.each([["steam", "Steam"], ["Whats App", "WhatsApp"], ["minecraft", "Minecraft Launcher"], ["vlc", "VLC media player"], ["Diskord", "Discord"], ["studio code", "Visual Studio Code"]])(
    "%s → %s", (q, name) => expect(findApp(q, apps)?.name).toBe(name));
  it("uydurmaz", () => expect(findApp("Photoshop", apps)).toBeUndefined());

  it("tarayıcıdaki sekme yüzünden tarayıcıyı kapatmaz", () => {
    const w = (title: string, process: string, description = "") => ({ hwnd: title, title, process, description });
    const open = [w("Discord | Genel - Google Chrome", "chrome", "Google Chrome"), w("Rechner", "ApplicationFrameHost", "Application Frame Host"), w("#sohbet - Discord", "Discord", "Discord")];
    expect(windowsOf("Discord", open).map((x) => x.process)).toEqual(["Discord"]);
    expect(windowsOf("Discord", open.slice(0, 2))).toEqual([]);
    expect(windowsOf("Chrome", open).map((x) => x.process)).toEqual(["chrome"]);
    expect(windowsOf("Rechner", open)).toHaveLength(1);
  });
});

describe("güvenli bağlantılar ve ses düzeyi", () => {
  it.each([["youtube.com", "https://youtube.com/"], ["https://a.b/c?d=1", "https://a.b/c?d=1"], ["tel:+49123", "tel:+49123"], ["localhost:3000", "https://localhost:3000/"]])(
    "%s", (u, out) => expect(safeUrl(u)).toBe(out));
  it.each(["file:///C:/Windows", "javascript:alert(1)", "ms-msdt:/id", "steam://uninstall/10", "https://google.com@evil.com", "data:text/html,x"])(
    "engellenir: %s", (u) => expect(safeUrl(u)).toBeNull());
  it("ses düzeyi", () => {
    expect(parseVolume("60")).toEqual({ kind: "set", amount: 60 });
    expect(parseVolume("%30")).toEqual({ kind: "set", amount: 30 });
    expect(parseVolume("-10")).toEqual({ kind: "change", amount: -10 });
    expect(parseVolume("mute")).toEqual({ kind: "mute", mute: true });
    expect(parseVolume("500")).toBeNull();
    expect(parseVolume("çok")).toBeNull();
  });
});

describe("ayarlar", () => {
  it("bilinmeyen ve hatalı değerleri almaz", () => {
    const s = mergeSettings(DEFAULT_SETTINGS, { lang: "xx", volume: 9, speechRate: Number.NaN, assistantName: "  ", hack: 1, effort: "high" });
    expect(s).toEqual({ ...DEFAULT_SETTINGS, volume: 1, effort: "high" });
  });
  it("dil değişince varsayılan hitap da değişir, özel hitap korunur", () => {
    expect(mergeSettings(DEFAULT_SETTINGS, { lang: "de" }).honorific).toBe("Sir");
    expect(mergeSettings({ ...DEFAULT_SETTINGS, honorific: "patron" }, { lang: "de" }).honorific).toBe("patron");
  });
  it("kaydeder ve geri yükler", () => {
    const storage = memoryStorage();
    const a = new Store("desktop", storage);
    a.patchSettings({ lang: "de", assistantName: "Friday", honorific: "efendim" });
    a.remember("Kahveyi şekersiz içer");
    a.remember("kahveyi şekersiz içer");
    const b = new Store("desktop", storage);
    expect(b.state.settings).toMatchObject({ lang: "de", assistantName: "Friday", honorific: "efendim" });
    expect(b.state.memory).toHaveLength(1);
  });
  it("bozuk kayıtla açılır", () => {
    expect(reviveState({ settings: 5, routines: [null, { name: "x" }], memory: "a", log: {} }, "web").routines).toEqual([]);
    expect(new Store("desktop", { getItem: () => "{bozuk", setItem: () => {} }).state.settings.assistantName).toBe("Velmor");
    expect(initialState("web").settings).toMatchObject({ sttEngine: "browser", ttsEngine: "system" });
  });
  it("yedek telefona taşınırken cihaz ayarlarını ezmez", () => {
    const pc = new Store("desktop", memoryStorage());
    pc.patchSettings({ assistantName: "Friday", outputDevice: "hoparlor-1" });
    pc.remember("Ankaralı");
    const phone = new Store("web", memoryStorage());
    phone.importJson(pc.exportJson());
    expect(phone.state.settings).toMatchObject({ assistantName: "Friday", outputDevice: "", sttEngine: "browser", ttsEngine: "system" });
    expect(phone.state.memory[0]!.text).toBe("Ankaralı");
    expect(() => phone.importJson("{}")).toThrow();
  });
});

describe("konuşma algılama", () => {
  const chunk = () => new Float32Array(512);
  it("konuşmayı sessizlikle bitirir, kısa sesleri atar", () => {
    let starts = 0;
    const s = new Segmenter(() => starts++);
    const feed = (p: number, n: number) => Array.from({ length: n }, () => s.push(chunk(), p)).filter(Boolean);
    expect(feed(0.01, 50)).toHaveLength(0);
    expect(feed(0.9, 3)).toHaveLength(0);
    expect(feed(0.01, 60)).toHaveLength(0);
    feed(0.9, 30);
    const [audio] = feed(0.01, 40);
    expect(audio!.length / 512).toBe(12 + 30 + 34);
    expect(starts).toBe(2);
    expect(concat([Float32Array.of(1), Float32Array.of(2, 3)])).toEqual(Float32Array.of(1, 2, 3));
  });
});

describe("çok sayıda komut", () => {
  const many = Array.from({ length: 300 }, (_, i) => cleanRoutine({ name: `Deneme${i} modu`, steps: [{ action: "say", value: String(i) }] }, `m${i}`));
  const real = ["Oyun", "Ders", "Film", "Uyku"].map((n) => cleanRoutine({ name: `${n} modu`, steps: [{ action: "say", value: n }] }, n));

  it("yüzlerce komut saklanır ve doğru olan bulunur", () => {
    const data = new Map<string, string>();
    const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
    const store = new Store("desktop", storage);
    [...many, ...real].forEach((r) => store.upsertRoutine(r));
    const reopened = new Store("desktop", storage);
    expect(reopened.state.routines.length).toBeGreaterThanOrEqual(303);
    for (const n of ["oyun", "ders", "film", "uyku"]) {
      expect(matchRoutine(`${n} modunu etkinleştir`, reopened.state.routines)?.name.toLocaleLowerCase("tr")).toBe(`${n} modu`);
    }
  });

  it("ses tanımanın bir harf şaştığı uzun kelimeyi kabul eder, zıt anlamlısını etmez", () => {
    expect(matchRoutine("Uyku modunu etkindeştir.", real)?.id).toBe("Uyku");
    expect(matchRoutine("Uyku modunu etkisizleştir.", real)).toBeUndefined();
    expect(matchRoutine("Uyku modunu kapat.", real)).toBeUndefined();
  });

  it("bölünmüş ya da tek harfi yanlış duyulan adı tanır, başka modla karıştırmaz", () => {
    expect(matchRoutine("Der smogunu başlat", real)?.id).toBe("Ders");
    expect(matchRoutine("Oyun modunu nasıl kurarım", real)).toBeUndefined();
    expect(matchRoutine("terz modunu başlat", real)?.id).toBe("Ders");
    expect(matchRoutine("Yoga modunu aç", real)).toBeUndefined();
    expect(matchRoutine("Oyun modunu kapat", real)).toBeUndefined();
  });

  it("ses tanıma ipucu mod adı içermez", () => {
    expect(speechHints("Friday", "tr")).toMatch(/^Friday, .*etkinleştir.*\.$/);
    expect(speechHints("Friday", "tr")).not.toContain("mod");
  });
});

describe("kayıt kopyaları", () => {
  it("sonuncuyu seçer; bozuk ya da eksik kopya sağlamı ezmez", () => {
    const old = JSON.stringify({ savedAt: 1 });
    const recent = JSON.stringify({ savedAt: 2 });
    expect(newerRecord(old, recent)).toBe(recent);
    expect(newerRecord(recent, old)).toBe(recent);
    expect(newerRecord(null, old)).toBe(old);
    expect(newerRecord(old, "{bozuk")).toBe(old);
    expect(newerRecord(old, null)).toBe(old);
    expect(newerRecord(null, null)).toBeNull();
  });
});
