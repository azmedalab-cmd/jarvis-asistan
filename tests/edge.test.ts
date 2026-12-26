import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS } from "../src/core/store";
import { edgeAllowed, EdgeLight } from "../src/edge";
import { EDGE, EdgeLight as Light } from "../src/sahne/edge";

/** Tuval ve sayfa yerine geçer: resimlerin saydamlığını ve boyanan renkleri tutar. */
function screen() {
  const inks: { style: { opacity: string; cssText: string } }[] = [];
  const colors: string[] = [];
  const draw = {
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: ({ data }: { data: Uint8ClampedArray }) => colors.at(-1) !== `${data.slice(0, 3)}` && colors.push(`${data.slice(0, 3)}`),
  };
  const host = {
    clientWidth: 480,
    clientHeight: 270,
    replaceChildren: () => void inks.splice(0),
    append: (ink: (typeof inks)[number]) => void inks.push(ink),
    ownerDocument: { createElement: () => ({ width: 0, height: 0, style: { opacity: "", cssText: "" }, getContext: () => draw }) },
  } as unknown as HTMLElement;
  return { host, colors, glow: () => inks.map((i) => Number(i.style.opacity)) };
}

describe("ekran kenarı ışığı", () => {
  it("yalnızca başka program öndeyken yanar; oyunda ve tam ekranda ancak istenirse", () => {
    expect(DEFAULT_SETTINGS.edgeLight).toBe("on");
    const lit = (light: "off" | "on" | "games") => [edgeAllowed(light, false, "full"), edgeAllowed(light, false, "light"), edgeAllowed(light, false, "game"), edgeAllowed(light, true, "full")];
    expect(lit("off")).toEqual([false, false, false, false]);
    expect(lit("on")).toEqual([true, false, false, false]);
    expect(lit("games")).toEqual([true, true, true, false]);
  });

  it("sesle dört kenarda birden parlar, susunca tümüyle söner", () => {
    const { host, glow } = screen();
    const light = new Light(host);
    const run = (lit: boolean, level: number) => {
      Object.assign(light, { lit, level });
      return Array.from({ length: 45 }, () => light.step(1 / 15)).at(-1);
    };
    expect(run(true, 0)).toBe(false);
    for (const x of glow()) expect(x).toBeCloseTo(EDGE.glow.quiet, 2);
    run(true, 1);
    expect(glow()).toHaveLength(8);
    for (const x of glow()) expect(x).toBeCloseTo(EDGE.glow.loud, 2);
    // Kullanıcı kısık istedi: en yüksek seste bile ekranı kaplamaz.
    expect(EDGE.glow.loud).toBeLessThanOrEqual(0.4);
    expect(run(false, 1)).toBe(true);
    expect(Math.max(...glow())).toBe(0);
  });

  describe("pencere", () => {
    let pages: { closed: boolean; close(): void }[];
    let shown: boolean[];
    let paper: ReturnType<typeof screen>;
    const RED = [200, 0, 0] as const;
    const BLUE = [0, 0, 200] as const;
    let state: ReturnType<ConstructorParameters<typeof EdgeLight>[1]> = { on: true, level: 0.8, color: RED, slow: false };
    const make = () => new EdgeLight({ edgeShow: async (on) => void shown.push(on) }, () => state);
    beforeEach(() => {
      vi.useFakeTimers();
      pages = [];
      shown = [];
      paper = screen();
      state = { on: true, level: 0.8, color: RED, slow: false };
      vi.stubGlobal("matchMedia", () => ({ matches: false }));
      vi.stubGlobal("window", {
        open: () => {
          const page = { closed: false, close: () => void (page.closed = true), document: { getElementById: () => paper.host }, addEventListener: (_: string, f: () => void) => setTimeout(f, 50) };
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
      expect(paper.glow()[0]).toBeGreaterThan(0.25);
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
      state.color = BLUE;
      vi.advanceTimersByTime(3000);
      expect([paper.colors[0], paper.colors.at(-1)]).toEqual([`${RED}`, `${BLUE}`]);
      const painted = paper.colors.length;
      vi.advanceTimersByTime(3000);
      expect(paper.colors).toHaveLength(painted);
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
