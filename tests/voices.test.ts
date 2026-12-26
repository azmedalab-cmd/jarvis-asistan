import { describe, expect, it } from "vitest";
import { runLocal } from "../src/core/local";
import { DEFAULT_SETTINGS, Store, initialState, reviveState } from "../src/core/store";
import type { ToolContext } from "../src/core/tools";
import type { Settings } from "../src/core/types";
import { ALL_SOURCES, OWN_VOICES, buildVoice, sourcesOf, type Style } from "../src/voice/identity";
import { effectOf, voiceOf } from "../src/voice/speaker";
import { asks, cleanForTts } from "../src/voice/tts-text";

const memory = () => {
  const kept = new Map<string, string>();
  return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
};
const set = (x: Partial<Settings>): Settings => ({ ...DEFAULT_SETTINGS, ...x });

describe("kayıttaki ses", () => {
  const voice = (voice: string, version?: number) =>
    reviveState({ ...initialState("desktop"), version, settings: { ...initialState("desktop").settings, voice } }, "desktop").settings.voice;
  it("eski varsayılanla kalan bir kez Gece'ye geçer, başka ses seçene dokunulmaz", () => {
    expect([voice("M1", 2), voice("M1", 1), voice("M1")]).toEqual(["gece", "gece", "gece"]);
    expect([voice("M3", 2), voice("F1", 2), voice("kadife", 2)]).toEqual(["M3", "F1", "kadife"]);
  });
  it("sonradan yine M1 seçilirse öyle kalır; tanınmayan ses varsayılana döner", () => {
    expect(voice("M1", 3)).toBe("M1");
    expect(voice("yok", 3)).toBe("gece");
  });
  it("eski yedek de aynı kurala uyar", () => {
    const store = new Store("desktop", memory());
    const { settings } = store.state;
    store.importJson(JSON.stringify({ app: "jarvis-asistan", version: 2, settings: { ...settings, voice: "M1" } }));
    expect(store.state.settings.voice).toBe("gece");
    store.patchSettings({ voice: "M1" });
    store.importJson(store.exportJson());
    expect(store.state.settings.voice).toBe("M1");
  });
});

describe("tını", () => {
  it("kendi seslerinin kendi imzası vardır, sadede imza yoktur", () => {
    expect(OWN_VOICES.map((voice) => effectOf(set({ voice })))).toEqual(["velmor", "velmor", "velmor", "velmor"]);
    expect(effectOf(set({ voice: "gece", jarvisEffect: false }))).toBe("");
    expect(effectOf(set({ voice: "M2" }))).toBe("jarvis");
  });
  it("onaylı Ultron aynı sesle konuşur; elle seçilen hazır ses eskisi gibi kalır", () => {
    expect(OWN_VOICES.map((voice) => voiceOf(set({ voice, ultronVoice: true })))).toEqual(["M1", "M1", "M1", "M1"]);
    expect([effectOf(set({ voice: "gece", ultronVoice: true })), voiceOf(set({ voice: "M3", ultronVoice: true })), voiceOf(set({ voice: "kadife" }))]).toEqual(["ultron", "M3", "kadife"]);
  });
});

describe("sesin kurulması", () => {
  const styles = new Map<string, Style>(ALL_SOURCES.map((n, k) => [n, { ttl: Float32Array.from({ length: 200 }, (_, i) => Math.sin(i * (k + 1))), dp: Float32Array.from({ length: 8 }, (_, i) => k + i) }]));
  it("dört ses birbirinden ve hazır seslerden farklıdır, sayıları sonludur", () => {
    const made = OWN_VOICES.map((v) => buildVoice(v, styles, 4));
    for (const { ttl, dp } of made) expect([ttl.length, dp.length, [...ttl, ...dp].every(Number.isFinite)]).toEqual([200, 8, true]);
    expect(new Set([...made, ...styles.values()].map((s) => s.ttl.join())).size).toBe(4 + styles.size);
  });
  it("bölümler kendi satırından başlar", () => {
    const gece = buildVoice("gece", styles, 4).ttl;
    const at = (name: string, i: number) => {
      const center = ["M1", "M2", "M3", "M4", "M5"].reduce((a, n) => a + 0.2 * styles.get(n)!.ttl[i]!, 0);
      return center + 1.4 * (styles.get(name)!.ttl[i]! - center);
    };
    for (const [i, name] of [[16 * 4 + 3, "M1"], [17 * 4, "M3"], [38 * 4 - 1, "M3"], [38 * 4, "M5"]] as const) expect(gece[i]).toBeCloseTo(at(name, i), 5);
  });
  it("hazır ses yalnızca kendi dosyasını ister", () => {
    expect(sourcesOf("F2")).toEqual(["F2"]);
    expect(sourcesOf("gece")).toContain("M2");
  });
});

describe("okunuş", () => {
  it("adı Türkçede vurguyla okunur, içinde geçtiği başka söz ve öteki diller değişmez", () => {
    expect(cleanForTts("Ben Velmor.", "tr", true).normalize("NFC")).toBe("Ben Wélmor.");
    expect(cleanForTts("Velmor'un sesi, Velmorlar", "tr", true).normalize("NFC")).toBe("Wélmor'un sesi, Velmorlar.");
    expect(cleanForTts("I am Velmor.", "en", true)).toBe("I am Velmor.");
    expect(cleanForTts("Guten Abend, Sir. Sirup.", "de", true).normalize("NFC")).toBe("Guten Abend, Sör. Sirup.");
  });
  it("yalnızca kendi seslerinde: Ultron ve hazır sesler eskisi gibi okur", () => {
    expect(cleanForTts("Ben Velmor, hazır mısınız?", "tr", false).normalize("NFC")).toBe("Ben Velmor, hazır mısınız?");
    expect(cleanForTts("Hazır mısınız?", "tr", true).normalize("NFC")).toBe("Hazır mısınız??");
  });
  it("soru yalnızca sona bakılarak bilinir", () => {
    expect(["Hazır mısınız?", "“Kapatayım mı?”", "Nasıl? Tamam.", "Bitti."].map(asks)).toEqual([true, true, false, false]);
  });
});

describe("konuşarak ses değiştirme", () => {
  async function ask(store: Store, text: string): Promise<string> {
    const tools = { store, act: async () => ({ ok: true, message: "" }), confirm: async () => true, say: () => {}, sleep: async () => {}, get: async () => Promise.reject(new Error("yok")) } as unknown as ToolContext;
    return (await runLocal(text, { tools, apps: [], screens: [], alone: true })) ?? "";
  }
  const start = (x: Partial<Settings> = {}) => {
    const store = new Store("desktop", memory());
    store.patchSettings(x);
    return store;
  };
  it("adıyla", async () => {
    const store = start();
    for (const [text, voice] of [["Sesini Kadife yap", "kadife"], ["Altın sesine geç", "altin"], ["Sesin Işıltı olsun", "isilti"], ["Gece sesiyle konuş", "gece"], ["kadife sesini kullan", "kadife"]] as const) {
      expect(await ask(store, text)).toContain("sesimle konuşuyorum");
      expect(store.state.settings.voice).toBe(voice);
    }
  });
  it("“sesini değiştir” sırayla dolaşır", async () => {
    const store = start({ voice: "M4" });
    const heard: string[] = [];
    for (let i = 0; i < 5; i++) heard.push((await ask(store, i % 2 ? "Başka bir sesle konuş" : "Sesini değiştir"), store.state.settings.voice));
    expect(heard).toEqual(["gece", "altin", "kadife", "isilti", "gece"]);
  });
  it("“daha derin konuş” bir basamak iner, sonunda bunu söyler", async () => {
    const store = start({ voice: "isilti" });
    const heard: string[] = [];
    for (let i = 0; i < 3; i++) heard.push((await ask(store, "Daha derin konuş"), store.state.settings.voice));
    expect(heard).toEqual(["altin", "kadife", "gece"]);
    expect(await ask(store, "daha kalın konuş")).toContain("En derin");
    await ask(store, "daha ince konuş");
    expect(store.state.settings.voice).toBe("kadife");
  });
  it("Ultron açıkken seçilen ses duyulur; ses düzeyi, hız ve modlarla karışmaz", async () => {
    const store = start({ ultronVoice: true });
    await ask(store, "Sesini kadife yap");
    expect([store.state.settings.voice, store.state.settings.ultronVoice]).toEqual(["kadife", false]);
    for (const text of ["sesini kıs", "sesi aç", "daha hızlı konuş", "gece modunu aç", "altın kaç lira", "sesini 40 yap", "ses çıkışını değiştir"]) await ask(store, text);
    expect(store.state.settings.voice).toBe("kadife");
  });
  it("cihazın kendi sesi seçiliyken bunu söyler", async () => {
    expect(await ask(start({ ttsEngine: "system" }), "sesini altın yap")).toContain("cihazın kendi sesi");
  });
});
