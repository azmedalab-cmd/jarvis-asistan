import { describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS, Store } from "../src/core/store";
import type { UltronColor } from "../src/core/types";
import { Ultron, ULTRON_COLORS, type Shape } from "../src/ultron";

const memory = () => {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
};

/** Çizilen her sayıyı toplayan sahte tuval */
function paper() {
  const numbers: number[] = [];
  const g: any = new Proxy({}, {
    get: (_, key) => (...args: unknown[]) => {
      numbers.push(...args.filter((x): x is number => typeof x === "number"));
      return key === "createRadialGradient" ? { addColorStop() {} } : undefined;
    },
    set: () => true,
  });
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => g }) });
  return { g: g as CanvasRenderingContext2D, numbers };
}

describe("Ultron görünümü", () => {
  it("varsayılan görünüş değişmedi, bilinmeyen değer kabul edilmez", () => {
    expect(DEFAULT_SETTINGS.look).toBe("reactor");
    const store = new Store("desktop", memory());
    store.patchSettings({ look: "face", ultronColor: "gold" });
    store.patchSettings({ look: "marvel", ultronColor: "url(x)" } as never);
    expect(store.state.settings).toMatchObject({ look: "face", ultronColor: "gold" });
  });

  it("yedi rengi vardır ve hepsi ayara yazılabilir", () => {
    const colors = Object.keys(ULTRON_COLORS) as UltronColor[];
    expect(colors).toHaveLength(7);
    const store = new Store("desktop", memory());
    for (const ultronColor of colors) {
      store.patchSettings({ ultronColor });
      expect(store.state.settings.ultronColor).toBe(ultronColor);
    }
  });

  it.each<[Shape, boolean]>([["sphere", false], ["face", false], ["sphere", true], ["face", true]])("%s her hâlde çizilir (küçük: %s)", (shape, small) => {
    const { g, numbers } = paper();
    const ultron = new Ultron(shape, "red", small);
    for (const phase of ["off", "lost", "waiting", "hearing", "thinking", "speaking"] as const) {
      for (let i = 0; i < 20; i++) ultron.step(phase, 1, phase === "thinking", 0.05);
      ultron.draw(g, small ? 64 : 400);
    }
    expect(numbers.length).toBeGreaterThan(500);
    expect(numbers.every(Number.isFinite)).toBe(true);
  });

  it("kapalıyken durulur ki boşuna çizilmesin; iş varken durulmaz", () => {
    const ultron = new Ultron("sphere", "red");
    const settle = (working: boolean) => Array.from({ length: 60 }, () => ultron.step("off", 0, working, 0.05)).at(-1);
    expect(settle(false)).toBe(true);
    expect(settle(true)).toBe(false);
    expect(ultron.step("waiting", 0, false, 0.05)).toBe(false);
  });

  it("saat bir an geri gitse de çizim durmaz", () => {
    const ultron = new Ultron("sphere", "red");
    expect(() => ultron.step("speaking", 0, false, -0.05)).not.toThrow();
  });
});
