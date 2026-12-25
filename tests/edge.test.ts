import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS } from "../src/core/store";
import { EDGE, edgeAllowed, EdgeLight, nextGlow } from "../src/edge";

describe("ekran kenarı ışığı", () => {
  it("yalnızca başka program öndeyken yanar; oyunda ve tam ekranda ancak istenirse", () => {
    expect(DEFAULT_SETTINGS.edgeLight).toBe("on");
    const lit = (light: "off" | "on" | "games") => [edgeAllowed(light, false, "full"), edgeAllowed(light, false, "light"), edgeAllowed(light, false, "game"), edgeAllowed(light, true, "full")];
    expect(lit("off")).toEqual([false, false, false, false]);
    expect(lit("on")).toEqual([true, false, false, false]);
    expect(lit("games")).toEqual([true, true, true, false]);
  });

  it("sesle parlar, susunca tümüyle söner", () => {
    const run = (from: number, on: boolean, level: number) => Array.from({ length: 45 }).reduce<number>((g) => nextGlow(g, on, level, 1 / 15), from);
    expect(run(0, true, 0)).toBeCloseTo(EDGE.quiet, 2);
    expect(run(0, true, 1)).toBeCloseTo(EDGE.loud, 2);
    expect(run(EDGE.loud, false, 1)).toBe(0);
    // Kullanıcı kısık istedi: en yüksek seste bile ekranı kaplamaz.
    expect(EDGE.loud).toBeLessThanOrEqual(0.4);
  });

  describe("pencere", () => {
    const strips = Array.from({ length: 4 }, () => ({ style: { opacity: "" } }));
    let pages: { closed: boolean; close(): void }[];
    let shown: boolean[];
    let colors: string[];
    let state = { on: true, level: 0.8, color: "red", slow: false };
    const make = () => new EdgeLight({ edgeShow: async (on) => void shown.push(on) }, () => state);
    beforeEach(() => {
      vi.useFakeTimers();
      pages = [];
      shown = [];
      colors = [];
      state = { on: true, level: 0.8, color: "red", slow: false };
      vi.stubGlobal("matchMedia", () => ({ matches: false }));
      vi.stubGlobal("window", {
        open: () => {
          const page = { closed: false, close: () => void (page.closed = true), document: { documentElement: { style: { setProperty: (name: string, value: string) => name === "--c" && colors.push(value) } }, querySelectorAll: () => strips }, addEventListener: (_: string, f: () => void) => setTimeout(f, 50) };
          pages.push(page);
          return page;
        },
      });
    });
    afterEach(() => (vi.useRealTimers(), vi.unstubAllGlobals()));

    it("konuşunca açılır, susunca gizlenir, bir süre sonra kapanır", () => {
      const edge = make();
      edge.tell("thinking");
      expect(pages).toHaveLength(0);
      edge.tell("speaking");
      vi.advanceTimersByTime(1500);
      expect(shown).toEqual([true]);
      expect(Number(strips[0]!.style.opacity)).toBeGreaterThan(0.25);
      edge.tell("waiting");
      vi.advanceTimersByTime(3000);
      expect([shown, pages[0]!.closed]).toEqual([[true, false], false]);
      edge.tell("speaking");
      vi.advanceTimersByTime(30_000);
      expect([pages.length, pages[0]!.closed, shown]).toEqual([1, false, [true, false, true]]);
      edge.tell("off");
      vi.advanceTimersByTime(25_000);
      expect([pages[0]!.closed, vi.getTimerCount()]).toEqual([true, 0]);
    });

    it("konuşurken Velmor öne gelirse söner, başka programa geçilince yeniden yanar", () => {
      const edge = make();
      edge.tell("speaking");
      vi.advanceTimersByTime(1000);
      state.on = false;
      vi.advanceTimersByTime(3000);
      expect(shown).toEqual([true, false]);
      state.on = true;
      edge.update();
      expect(shown).toEqual([true, false, true]);
    });

    it("konuşurken mod açılırsa rengi alır, renk aynıyken yeniden yazılmaz", () => {
      const edge = make();
      edge.tell("speaking");
      vi.advanceTimersByTime(1000);
      state.color = "blue";
      vi.advanceTimersByTime(1000);
      expect(colors).toEqual(["red", "blue"]);
    });

    it("söz sayfa açılmadan bittiyse pencere kalmaz", () => {
      const edge = make();
      edge.tell("speaking");
      edge.tell("waiting");
      vi.advanceTimersByTime(25_000);
      expect([shown, pages[0]!.closed, vi.getTimerCount()]).toEqual([[], true, 0]);
    });
  });
});
