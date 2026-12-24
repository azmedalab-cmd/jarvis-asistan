import { describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  (globalThis as { window?: unknown }).window ??= globalThis;
});

import { Assistant, type AssistantUi } from "../src/assistant";
import { Store } from "../src/core/store";
import type { Platform } from "../src/platform";

type Heard = (raw: string, again: () => Promise<never[]>) => Promise<void>;

/** Uygulama listesi geç gelen, yani açılışta bir süre meşgul olan Jarvis */
function slow(wakeWord = false) {
  const data = new Map<string, string>();
  const store = new Store("web", { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) });
  store.patchSettings({ lang: "tr", speakReplies: false, wakeWord, followUpSeconds: 8 });
  const said: string[] = [];
  const asked: string[] = [];
  const nothing = () => {};
  const ui = { phase: nothing, user: (t: string) => asked.push(t), delta: nothing, done: (r: { text: string } | null) => r && said.push(r.text), info: nothing, error: nothing, confirm: async () => false } as unknown as AssistantUi;
  let ready: (names: string[]) => void = nothing;
  const platform = {
    kind: "web",
    hasKey: async () => false,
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
    const first = x.hear("5 artı 5 kaç?");
    await wait(20);
    await x.hear("3 artı 4 kaç?");
    await x.hear("20 artı 1 kaç?");
    expect(x.asked).toEqual(["5 artı 5 kaç?"]);
    x.ready();
    await first;
    await wait(500);
    expect(x.asked).toEqual(["5 artı 5 kaç?", "20 artı 1 kaç?"]);
    expect(x.said).toHaveLength(2);
    expect(x.said[1]).toContain("21");
  });

  it("Jarvis'e söylenmeyen söz bekletilmez, 'dur' bekleyeni de siler", async () => {
    const x = slow(true);
    const first = x.hear("Jarvis, 5 artı 5 kaç?");
    await wait(20);
    await x.hear("akşama ne yiyelim");
    x.ready();
    await first;
    await wait(500);
    expect(x.asked).toHaveLength(1);

    const y = slow();
    (y.jarvis as unknown as { openHearing(ms: number): void }).openHearing(5000);
    const other = y.hear("5 artı 5 kaç?");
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
