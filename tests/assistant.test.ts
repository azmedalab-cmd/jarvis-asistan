import { afterEach, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  (globalThis as { window?: unknown }).window ??= globalThis;
});

import { Assistant, type AssistantUi } from "../src/assistant";
import { CLOSED, spoken, type View, type Wish } from "../src/atolye/words";
import { ClaudeError } from "../src/core/claude";
import { answersNow } from "../src/core/local";
import { Store } from "../src/core/store";
import { newTalk } from "../src/core/talk";
import type { Platform } from "../src/platform";
import { WhisperListener } from "../src/voice/listener";

type Heard = (raw: string, again: () => Promise<never[]>) => Promise<void>;

/** Uygulama listesi geç gelen, yani açılışta bir süre meşgul olan Jarvis */
function slow(wakeWord = false, kind: "web" | "desktop" = "web") {
  const data = new Map<string, string>();
  const store = new Store(kind, { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) });
  store.patchSettings({ lang: "tr", speakReplies: false, wakeWord, followUpSeconds: 8 });
  const said: string[] = [];
  const asked: string[] = [];
  const nothing = () => {};
  const ui = { phase: nothing, user: (t: string) => asked.push(t), delta: nothing, done: (r: { text: string } | null) => r && said.push(r.text), info: nothing, error: nothing, confirm: async () => false } as unknown as AssistantUi;
  let ready: (names: string[]) => void = nothing;
  const platform = {
    kind,
    hasKey: async () => null,
    appNames: () => new Promise<string[]>((r) => (ready = r)),
    displays: async () => [],
    act: async () => ({ ok: true, message: "" }),
    get: async () => "",
  } as unknown as Platform;
  const jarvis = new Assistant(store, platform, ui);
  Object.assign(jarvis, { listening: true });
  const hear = (t: string) => (jarvis as unknown as { heard: Heard }).heard(t, async () => []);
  return { jarvis, asked, said, hear, ready: () => ready(["Discord"]) };
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("meşgulken söylenen söz", () => {
  it("kaybolmaz: iş bitince son söz cevaplanır", async () => {
    const x = slow();
    (x.jarvis as unknown as { openHearing(ms: number): void }).openHearing(5000);
    const first = x.hear("Discord'u aç");
    await wait(20);
    await x.hear("3 artı 4 kaç?");
    await x.hear("20 artı 1 kaç?");
    expect(x.asked).toEqual(["Discord'u aç"]);
    x.ready();
    await first;
    await wait(500);
    expect(x.asked).toEqual(["Discord'u aç", "20 artı 1 kaç?"]);
    expect(x.said).toHaveLength(2);
    expect(x.said[1]).toContain("21");
  });

  it("Jarvis'e söylenmeyen söz bekletilmez, 'dur' bekleyeni de siler", async () => {
    const x = slow(true);
    const first = x.hear("Jarvis, Discord'u aç");
    await wait(20);
    await x.hear("akşama ne yiyelim");
    x.ready();
    await first;
    await wait(500);
    expect(x.asked).toHaveLength(1);

    const y = slow();
    (y.jarvis as unknown as { openHearing(ms: number): void }).openHearing(5000);
    const other = y.hear("Discord'u aç");
    await wait(20);
    await y.hear("3 artı 4 kaç?");
    await y.hear("dur");
    y.ready();
    await other;
    await wait(500);
    expect(y.asked).toHaveLength(1);
    expect(y.said).toHaveLength(0);
  });
});

describe("ücretsiz sohbetin sınırı dolunca", () => {
  it("nedeni yazılır, söz anahtarsız cevaplanır; Claude'da hata görünür", async () => {
    for (const [provider, free] of [["groq", true], ["claude", false]] as const) {
      const x = slow();
      const seen: string[] = [];
      const parts = x.jarvis as unknown as { platform: Platform; ui: AssistantUi };
      Object.assign(parts.platform, { hasKey: async () => provider, appNames: async () => [], stream: async () => Promise.reject(new ClaudeError("rate", "Sınır doldu.")) });
      Object.assign(parts.ui, { info: (t: string) => seen.push("bilgi: " + t), error: () => seen.push("hata") });
      await x.jarvis.submit("bana kuantum tünelleme ile ilgili bir benzetme kur");
      expect(seen).toEqual(free ? ["bilgi: Sınır doldu."] : ["hata"]);
      expect(x.said).toHaveLength(free ? 1 : 0);
    }
  });
});

describe("uygulama listesi gelmeden", () => {
  it("önceki söz bir uygulamayı açmak olsa da yeni söz beklemez, onu tamamlayan bekler", async () => {
    const x = slow(false, "desktop");
    const { tools } = x.jarvis as unknown as { tools: Parameters<typeof answersNow>[1]["tools"] };
    tools.store.log("user", "Discord'u aç");
    const now = (text: string) => answersNow(text, { tools, apps: [], screens: [], alone: true, talk: newTalk() });
    expect([await now("saat kaç"), await now("adım ne"), await now("sesi 30 yap"), await now("onu kapat")]).toEqual([true, true, true, false]);
  });

  it("listeye ihtiyacı olmayan söz hemen cevaplanır", async () => {
    const x = slow(false, "desktop");
    await x.jarvis.submit("saat kaç");
    expect(x.said[0]).toMatch(/^Saat \d\d:\d\d/);
  });

  it.each([
    ["saat kaç", true], ["odayı tara", true], ["5 artı 5 kaç", true], ["3 dakikalık sayaç kur", true], ["modu bitir", true], ["mikrofonu kapat", true], ["parlaklığı 40 yap", true], ["bugün günlerden ne", true],
    ["Discord'u aç", false], ["Spotify'ı kapat", false], ["kırmızı balık", false],
  ])("%s → %s", async (text, now) => {
    const x = slow(false, "desktop");
    const { tools } = x.jarvis as unknown as { tools: Parameters<typeof answersNow>[1]["tools"] };
    const acted = vi.spyOn(tools, "act");
    expect(await answersNow(text, { tools, apps: [], screens: [], alone: true, talk: newTalk() })).toBe(now);
    expect(acted).not.toHaveBeenCalled();
  });
});

describe("mikrofonun açılışı", () => {
  /** Açılması süren ses tanıma; kaç mikrofonun açıldığı ve kapandığı sayılır. */
  function opening() {
    const { jarvis } = slow(true, "desktop");
    Object.assign(jarvis, { listening: false });
    const mics = { open: 0, stopped: 0 };
    let go = () => {};
    vi.spyOn(jarvis.whisper, "load").mockImplementation(() => new Promise<void>((r) => (go = r)));
    vi.spyOn(WhisperListener.prototype, "start").mockImplementation(async () => void mics.open++);
    vi.spyOn(WhisperListener.prototype, "stop").mockImplementation(() => void mics.stopped++);
    return { jarvis, mics, go: () => go() };
  }
  afterEach(() => void vi.restoreAllMocks());

  it("açılırken yeniden istenirse ikinci mikrofon açılmaz", async () => {
    const x = opening();
    const both = [x.jarvis.startListening(), x.jarvis.startListening()];
    x.go();
    await Promise.all(both);
    expect([x.mics.open, x.jarvis.isListening]).toEqual([1, true]);
  });

  it("açılırken kapatılırsa mikrofon açık kalmaz", async () => {
    const x = opening();
    const first = x.jarvis.startListening();
    x.jarvis.stopListening();
    x.go();
    await first;
    expect([x.mics.open - x.mics.stopped, x.jarvis.isListening]).toEqual([0, false]);
  });
});

describe("telefonda", () => {
  it.each(["parlaklığı 40 yap", "modu bitir", "mikrofonu kapat", "sesi kısar mısın"])("bilgisayar işi açıkça söylenir: %s", async (text) => {
    const x = slow();
    const asked = x.jarvis.submit(text);
    await wait(20);
    x.ready();
    await asked;
    expect(x.said).toEqual(["Bunu yalnızca bilgisayardaki Velmor yapabilir, efendim."]);
  });

  it("çalışan sayaç varken 'ne kadar kaldı' sayacı söyler", async () => {
    const x = slow();
    const all = (async () => {
      for (const t of ["sayaç kur", "5 dakika", "ne kadar kaldı"]) await x.jarvis.submit(t);
    })();
    await wait(20);
    x.ready();
    await all;
    expect(x.said.at(-1)).toMatch(/^(5 dakika|4 dakika 59 saniye)\D* kaldı, efendim\.$/);
  });
});

describe("Atölye'ye söylenenler", () => {
  function studio() {
    const x = slow(false, "desktop");
    Object.assign(x.jarvis, { apps: ["Discord"] });
    const ran: Wish[][] = [];
    let view: View = CLOSED;
    const hush = vi.fn();
    x.jarvis.studio = { read: (t) => spoken(t, view), run: async (w) => void ran.push(w as Wish[]), about: (t) => t.replace(/^bunu/, "Eyfel Kulesi"), hush };
    return { ...x, ran, hush, open: () => (view = { open: true, choosing: false, shown: ["motor"], parts: [] }) };
  }

  it("anlaşılan söz Atölye'de yapılır, öbürleri Jarvis'e kalır", async () => {
    const x = studio();
    await x.jarvis.submit("Jarvis, bana bir motor göster");
    expect(x.ran).toEqual([[{ do: "show", what: "motor", fresh: false }]]);
    expect(x.said).toEqual([]);
    x.open();
    await x.jarvis.submit("parçalarına ayır");
    expect(x.ran.at(-1)).toEqual([{ do: "split" }]);
    await x.jarvis.submit("20 artı 1 kaç?");
    expect(x.said.at(-1)).toContain("21");
    expect(x.ran).toHaveLength(2);
  });

  it("tanımadığı şeyi önce sorar, 'evet' denince arar", async () => {
    const x = studio();
    await x.jarvis.submit("zorblax göster");
    expect(x.ran).toEqual([]);
    expect(x.said[0]).toContain("3D model arayayım mı");
    await x.jarvis.submit("evet");
    expect(x.ran).toEqual([[{ do: "show", what: "zorblax", fresh: false }]]);
  });

  it("yanlış duyulan söz düzeltilince de Atölye'de yapılır", async () => {
    const x = studio();
    x.open();
    await x.jarvis.submit("parça larda ayar", async () => [{ text: "parçalarına ayır", sound: 0 }]);
    if (!x.ran.length) {
      expect(x.said.at(-1)).toContain("parçalarına ayır");
      await x.jarvis.submit("evet");
    }
    expect(x.ran).toEqual([[{ do: "split" }]]);
  });

  it("Atölye kapalıyken düzeltme Atölye'ye gitmez", async () => {
    const x = studio();
    await x.jarvis.submit("parça larda ayar", async () => [{ text: "parçalarına ayır", sound: 0 }]);
    expect(x.ran).toEqual([]);
    expect(x.said.at(-1)).not.toContain("parçalarına ayır");
  });

  it("aynı cümlede başka bir iş varsa ikisi de yapılır", async () => {
    const x = studio();
    x.open();
    await x.jarvis.submit("müziği durdur ve parçalarına ayır");
    expect(x.ran).toEqual([[{ do: "split" }]]);
  });

  it("'dur' ve başka bir soru anlatımı keser", async () => {
    const x = studio();
    await x.jarvis.submit("dur");
    expect(x.hush).toHaveBeenCalledTimes(1);
    await x.jarvis.submit("20 artı 1 kaç?");
    expect(x.hush.mock.calls.length).toBeGreaterThan(1);
  });
});
