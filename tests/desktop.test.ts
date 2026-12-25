import { describe, expect, it } from "vitest";
import { runLocal } from "../src/core/local";
import { initialState, Store } from "../src/core/store";
import { newTalk } from "../src/core/talk";
import type { ToolContext } from "../src/core/tools";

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
