import { describe, expect, it } from "vitest";
import { figureOf, VelmorEye } from "../src/velmor";

/** Tuval yerine geçer; yalnızca çizime verilen sayıları toplar. */
function paper(): { g: CanvasRenderingContext2D; numbers: number[] } {
  const numbers: number[] = [];
  const g = new Proxy({}, {
    get: (_, key) => (...values: unknown[]) => {
      numbers.push(...values.filter((v): v is number => typeof v === "number"));
      return /Gradient/.test(String(key)) ? { addColorStop: () => {} } : undefined;
    },
    set: () => true,
  }) as unknown as CanvasRenderingContext2D;
  return { g, numbers };
}
globalThis.document ??= { createElement: () => ({ getContext: () => paper().g }) } as unknown as Document;

const PHASES = ["off", "lost", "waiting", "hearing", "thinking", "speaking"] as const;

describe("Velmor'un gözü", () => {
  it.each([false, true])("her hâlde çizilir (küçük: %s)", (small) => {
    const { g, numbers } = paper();
    const eye = new VelmorEye(small);
    for (const phase of PHASES) {
      for (let i = 0; i < 40; i++) eye.step(phase, 1, phase === "thinking", 0.05);
      eye.alert();
      eye.draw(g, 780, 440);
    }
    expect(numbers.length).toBeGreaterThan(300);
    expect(numbers.every(Number.isFinite)).toBe(true);
  });

  it("mikrofon kapalıyken durulur ki boşuna çizilmesin; dinlerken durulmaz", () => {
    const eye = new VelmorEye();
    const run = (phase: (typeof PHASES)[number]) => Array.from({ length: 120 }, () => eye.step(phase, 0, false, 0.05)).at(-1);
    expect([run("off"), run("waiting"), run("off")]).toEqual([true, false, true]);
  });

  it("mikrofon kapalıyken de kameranın gördüğü kişiye bakar; kopan mikrofonda ortada durur", () => {
    const eye = new VelmorEye();
    const x = () => (eye as unknown as { x: number }).x;
    const run = (phase: (typeof PHASES)[number]) => Array.from({ length: 120 }, () => eye.step(phase, 0, false, 0.05)).at(-1);
    eye.gaze = { x: 0.6, y: 0 };
    // Kişiye dönerken çizilir, dönünce durulur; kişi oynayınca yeniden çizilir.
    expect(eye.step("off", 0, false, 0.05)).toBe(false);
    expect(run("off")).toBe(true);
    expect(x()).toBeCloseTo(0.6);
    eye.gaze = { x: 0.5, y: 0 };
    expect(eye.step("off", 0, false, 0.05)).toBe(false);
    expect(run("lost")).toBe(true);
    expect(x()).toBeCloseTo(0);
    run("off");
    eye.gaze = undefined;
    expect(run("off")).toBe(true);
    expect(x()).toBeCloseTo(0);
  });

  it("eksi süre ve boş tuval bozmaz", () => {
    const eye = new VelmorEye();
    expect(() => (eye.step("speaking", 0, false, -0.05), eye.draw(paper().g, 0, 0))).not.toThrow();
  });

  it("reaktörün yüzü yoktur, öbürlerinin vardır", () => {
    expect(figureOf({ look: "reactor", ultronColor: "red" })).toBeUndefined();
    for (const look of ["velmor", "sphere", "face"] as const) expect(figureOf({ look, ultronColor: "red" }), look).toBeDefined();
  });
});
