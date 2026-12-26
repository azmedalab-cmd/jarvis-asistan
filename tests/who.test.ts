import { describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  (globalThis as { window?: unknown }).window ??= globalThis;
});

import { Assistant, type AssistantUi } from "../src/assistant";
import { runLocal } from "../src/core/local";
import { Store } from "../src/core/store";
import type { ToolContext } from "../src/core/tools";
import type { Platform } from "../src/platform";
import { cleanVoice, isStranger, Lesson, LESSON, onlyVoice, unit, type Heard } from "../src/voice/who";

/** 64 sayılık iz; `like`: "ben"e benzerliği */
const voice = (like: number): number[] => unit(Array.from({ length: 64 }, (_, i) => (i === 0 ? like : i === 1 ? Math.sqrt(1 - like * like) : 0)));
const ME = voice(1);
const said = (like: number, seconds = 3): Heard => ({ print: voice(like), seconds });
const memory = () => {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
};

describe("söyleyen kim", () => {
  it("yalnızca kesin olarak başkasıysa yabancıdır", () => {
    expect(isStranger(ME, said(0))).toBe(true);
    expect(isStranger(ME, said(0.8))).toBe(false);
    // Arada kalan ses kullanıcının sayılır.
    expect(isStranger(ME, said(0.35))).toBe(false);
  });
  it("kısa söz için daha hoşgörülüdür, çok kısasına hiç karar vermez", () => {
    expect([isStranger(ME, said(0.15, 2)), isStranger(ME, said(0.15, 1))]).toEqual([true, false]);
    expect(isStranger(ME, said(-0.5, 0.5))).toBe(false);
  });
  it("başka modelin izi karşılaştırılmaz", () => expect(isStranger(ME, { print: unit([1, ...Array(127).fill(0)]), seconds: 3 })).toBe(false));
  it("sessiz yerler ize karışmaz", () => {
    const audio = new Float32Array(48_000).map((_, i) => (i > 16_000 && i < 32_000 ? 0.2 * Math.sin(i / 8) : 0.001 * Math.sin(i)));
    const seconds = onlyVoice(audio, 5).length / 16_000;
    expect(seconds).toBeGreaterThan(0.95);
    expect(seconds).toBeLessThan(1.2);
  });
});

describe("sesi öğretme", () => {
  const lines = LESSON.tr;
  it("üç cümleden tek iz çıkarır", () => {
    const l = new Lesson("tr");
    expect([l.add(lines[0], said(0.9)), l.add(lines[1], said(1)), l.add(lines[2], said(0.8))]).toEqual(["", "", ""]);
    expect(l.step).toBe(3);
    expect(isStranger(l.result, said(1))).toBe(false);
  });
  it("kısa, başka ya da karışan sözü yeniden ister; iki kez karışırsa baştan alır", () => {
    const l = new Lesson("tr");
    expect(l.add(lines[0], said(1, 0.8))).toContain("kısa");
    expect(l.add("şimdi reklamlar, hemen döneceğiz", said(1))).toContain("Başka bir söz");
    expect(l.add("yarın sabah evden çıkarken şemsiyemi yanımda almam", said(1))).toBe("");
    expect(l.add(lines[1], said(0))).toContain("bir daha");
    expect(l.step).toBe(1);
    expect(l.add(lines[1], said(0))).toContain("Baştan");
    expect(l.step).toBe(0);
  });
});

describe("izin saklanması", () => {
  it("yedeğe yazılmaz, yedek yüklenince silinmez; bozuk iz yok sayılır", () => {
    const store = new Store("desktop", memory());
    store.setVoice(ME);
    expect(store.state.settings.onlyMe).toBe(true);
    const backup = store.exportJson();
    expect(JSON.parse(backup)).not.toHaveProperty("voice");
    store.importJson(backup);
    expect(store.state.voice).toEqual(ME);
    expect([cleanVoice("x"), cleanVoice([1, 2]), cleanVoice([...ME.slice(1), Number.NaN])]).toEqual([null, null, null]);
  });
  it("yeniden açılınca iz durur", () => {
    const disk = memory();
    new Store("desktop", disk).setVoice(ME);
    expect(new Store("desktop", disk).state.voice).toEqual(ME);
  });
});

describe("konuşarak", () => {
  const ask = async (store: Store, text: string, teachVoice?: () => void) => {
    const tools = { store, act: async () => ({ ok: true, message: "" }), confirm: async () => true, say: () => {}, sleep: async () => {}, get: async () => Promise.reject(new Error("yok")), ...(teachVoice && { teachVoice }) } as unknown as ToolContext;
    return runLocal(text, { tools, apps: [], screens: [], alone: true });
  };
  it("“sesimi öğren” öğretmeyi başlatır, “sesimi unut” izi siler", async () => {
    const store = new Store("desktop", memory());
    const teach = vi.fn();
    for (const text of ["Sesimi öğren", "sesimi tanır mısın?", "yalnızca bana cevap ver"]) await ask(store, text, teach);
    expect(teach).toHaveBeenCalledTimes(3);
    store.setVoice(ME);
    expect(await ask(store, "Sesimi unut.")).toContain("sildim");
    expect([store.state.voice, store.state.settings.onlyMe]).toEqual([null, false]);
  });
  it("herkese ya da yalnızca bana", async () => {
    const store = new Store("desktop", memory());
    store.setVoice(ME);
    await ask(store, "herkese cevap ver");
    expect(store.state.settings.onlyMe).toBe(false);
    await ask(store, "sadece beni dinle");
    expect(store.state.settings.onlyMe).toBe(true);
  });
  it("Ultron sesi açılıp kapanır; ses düzeyi komutlarıyla karışmaz", async () => {
    const store = new Store("desktop", memory());
    await ask(store, "Ultron sesini aç");
    expect(store.state.settings.ultronVoice).toBe(true);
    await ask(store, "normal sesine dön");
    expect(store.state.settings.ultronVoice).toBe(false);
    await ask(store, "sesi aç");
    expect([store.state.settings.ultronVoice, store.state.voice]).toEqual([false, null]);
  });
});

describe("dinlerken", () => {
  type Listen = { heard(raw: string, again: () => Promise<never[]>, who?: () => Promise<Heard | null>): Promise<void>; openHearing(ms: number, asked?: boolean): void };
  function jarvis(known: number[] | null = ME) {
    const store = new Store("web", memory());
    store.patchSettings({ lang: "tr", speakReplies: false, wakeWord: true, followUpSeconds: 8 });
    if (known) store.setVoice(known);
    const asked: string[] = [];
    const told: string[] = [];
    const nothing = () => {};
    const ui = { phase: nothing, user: (t: string) => asked.push(t), delta: nothing, done: nothing, info: (t: string) => told.push(t), error: nothing, confirm: async () => false } as unknown as AssistantUi;
    const platform = { kind: "web", hasKey: async () => false, appNames: async () => [], displays: async () => [], act: async () => ({ ok: true, message: "" }), get: async () => "" } as unknown as Platform;
    const it = new Assistant(store, platform, ui);
    Object.assign(it, { listening: true });
    const listen = it as unknown as Listen;
    const who = vi.fn();
    const hear = (text: string, like: number | null) => listen.heard(text, async () => [], async () => (who(), like === null ? null : said(like)));
    return { it, store, listen, asked, told, hear, who };
  }

  it("başkasına cevap vermez, kullanıcıya ve emin olmadığına verir", async () => {
    const x = jarvis();
    await x.hear("Jarvis, saat kaç?", 0);
    expect(x.asked).toEqual([]);
    await x.hear("Jarvis, saat kaç?", 0.8);
    await x.hear("Jarvis, bugün günlerden ne?", 0.35);
    await x.hear("Jarvis, 3 artı 4 kaç?", null);
    expect(x.asked).toHaveLength(3);
  });
  it("haberi bir kez verir, televizyon ekranı doldurmaz", async () => {
    const x = jarvis();
    for (let i = 0; i < 5; i++) await x.hear("Jarvis, saat kaç?", 0);
    expect(x.told).toHaveLength(1);
  });
  it("Jarvis'e söylenmeyen söz için model hiç çalışmaz; özellik kapalıyken de", async () => {
    const x = jarvis();
    await x.hear("akşama ne yiyelim", 0);
    expect(x.who).not.toHaveBeenCalled();
    const y = jarvis(null);
    await y.hear("Jarvis, saat kaç?", 0);
    expect(y.who).not.toHaveBeenCalled();
    expect(y.asked).toHaveLength(1);
  });
  it("adı andıran sözde aynı sese bir daha bakar; ad orada da çıkmazsa uyanmaz", async () => {
    const x = jarvis(null);
    const look = (text: string, list: { text: string; sound: number }[]) => {
      const again = vi.fn(async () => list);
      return x.listen.heard(text, again as unknown as () => Promise<never[]>).then(() => again.mock.calls.length);
    };
    expect(await look("Vermez saat kaç", [{ text: "Velmor saat kaç", sound: -8 }, { text: "Vermez saat kaç", sound: -7.5 }])).toBe(1);
    expect(x.asked).toEqual(["saat kaç"]);
    expect(await look("Velimor kazağını giymiş", [{ text: "Velimor kazağını giymiş", sound: -4 }, { text: "Velmor kazağını giymiş", sound: -8.7 }])).toBe(1);
    expect(await look("akşama ne yiyelim", [{ text: "Velmor ne yiyelim", sound: -1 }])).toBe(0);
    expect(x.asked).toHaveLength(1);
  });
  it("televizyon konuştukça dinleme süresi uzamaz", async () => {
    const x = jarvis();
    x.listen.openHearing(150);
    x.listen.openHearing(12_000, false);
    await x.hear("ve şimdi hava durumu", 0);
    await new Promise((r) => setTimeout(r, 200));
    expect(x.it.phase()).toBe("waiting");
  });
  it("düğmeye basan dinlenir", async () => {
    const x = jarvis();
    await x.it.talk();
    await x.hear("saat kaç?", 0);
    expect(x.asked).toHaveLength(1);
  });
  it("öğretirken okunan cümle komut sayılmaz", async () => {
    const x = jarvis(null);
    const got: string[] = [];
    x.it.lesson = (text) => got.push(text);
    await x.hear("Jarvis, saat kaç?", 1);
    expect([got, x.asked]).toEqual([["Jarvis, saat kaç?"], []]);
  });
});
