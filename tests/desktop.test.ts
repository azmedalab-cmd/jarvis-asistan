import { describe, expect, it } from "vitest";
import { runLocal } from "../src/core/local";
import { initialState, Store } from "../src/core/store";
import { parseDevice } from "../src/core/devices";
import { newTalk } from "../src/core/talk";
import type { ToolContext } from "../src/core/tools";
import { upkeepWish } from "../src/core/upkeep";
import { CLOSED, spoken } from "../src/atolye/words";

function desk(more: Partial<ToolContext> = {}) {
  const saved = new Map<string, string>();
  const store = new Store("desktop", { getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => void saved.set(k, v) });
  store.state = initialState("desktop");
  const tools: ToolContext = { store, say: () => {}, sleep: async () => {}, get: async () => Promise.reject(new Error("yok")), act: async () => ({ ok: true, message: "Tamam" }), confirm: async () => true, ...more };
  const talk = newTalk();
  return { store, tools, say: (text: string) => runLocal(text, { tools, apps: ["Google Chrome"], alone: true, talk }) };
}

describe("masaüstünde yüzen küre", () => {
  it("sözle gizlenir ve geri gelir", async () => {
    const x = desk();
    expect(x.store.state.settings.orb).toBe(true);
    expect(await x.say("Küreyi gizle")).toMatch(/gizledim/);
    expect(x.store.state.settings.orb).toBe(false);
    expect(await x.say("küreyi kapat")).toMatch(/zaten gizli/);
    expect(await x.say("masaüstündeki küreyi göster")).toMatch(/Küre masaüstünde/);
    expect(x.store.state.settings.orb).toBe(true);
  });
});

describe("ekran kenarı ışığı", () => {
  it("sözle açılır, kapanır, oyunda da açılır", async () => {
    const x = desk();
    for (const [text, light] of [["kenar ışığını kapat", "off"], ["Ekran kenarı ışığını aç", "on"], ["ekranın kenarındaki ışığı kapat", "off"], ["kenar ışığını oyunda da aç", "games"]] as const) {
      expect(await x.say(text), text).toMatch(/Kenar ışığı/);
      expect(x.store.state.settings.edgeLight, text).toBe(light);
    }
  });
});

describe("Ultron görünümü ve Pilot sözle", () => {
  it("görünüş, yüz ve renk", async () => {
    const x = desk();
    const look = () => [x.store.state.settings.look, x.store.state.settings.ultronColor];
    await x.say("ultron görünümünü aç");
    expect(look()).toEqual(["sphere", "red"]);
    await x.say("Ultron'un yüzünü göster");
    expect(look()).toEqual(["face", "red"]);
    await x.say("ultron rengi mavi olsun");
    expect(look()).toEqual(["face", "blue"]);
    await x.say("normal görünümüne dön");
    expect(look()).toEqual(["velmor", "blue"]);
    await x.say("Jarvis görünümüne geç");
    expect(look()).toEqual(["reactor", "blue"]);
    await x.say("Velmor görünümüne dön");
    expect(look()).toEqual(["velmor", "blue"]);
    await x.say("ultron rengini yeşil yap");
    expect(look()).toEqual(["sphere", "green"]);
  });

  it("“beni göster” aynayı açar, Atölye'de model aratmaz", () => {
    for (const [text, value] of [["beni göster", "show"], ["Kendimi göster", "show"], ["aynayı aç", "show"], ["beni gizle", "hide"], ["aynayı kapat", "hide"]] as const) {
      expect(parseDevice(text), text).toEqual({ action: "camera", value });
      expect(spoken(text, CLOSED), text).toBeNull();
    }
  });

  it("“pilot modu” pili söylemez, Pilot'u açar", async () => {
    let opened = 0;
    const x = desk({ pilot: { on: false, turn: 0, open: async () => (opened++, { ok: true, message: "açık" }) } as unknown as NonNullable<ToolContext["pilot"]> });
    x.store.state.settings.pilot = true;
    expect(await x.say("pilot modu")).not.toMatch(/Pil yüzde/);
    expect(opened).toBe(1);
  });

  it.each(["bilgisayar neden yavaş", "bilgisayarım neden bu kadar yavaş", "neden bilgisayar kasıyor"])("%s: belleği dolduranlar", (said) => expect(upkeepWish(said)).toEqual({ ask: "memory" }));
  it("“küreyi göster” Atölye'nin işi değil", () => expect(spoken("küreyi göster", { models: [] } as never)).toBeNull());
});
