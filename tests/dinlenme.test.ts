import { describe, expect, it } from "vitest";
import { beat } from "../src/sahne/beat";
import { Life } from "../src/sahne/life";
import { LOOKS } from "../src/sahne/look";

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

/** Bölümde dinlenen göz: `due` kadar beklenir, kıpırdarken saniyede 30 kez çizilir (`velmor.ts`). */
function rest(seconds: number, seed: number) {
  const life = new Life(seeded(seed));
  const look = { ...LOOKS.waiting };
  let [t, drawn] = [0, 0];
  const blinks: number[] = [];
  const jumps: number[] = [];
  let [shut, x] = [false, 0];
  while (t < seconds) {
    const due = life.due(look);
    const nap = due ? Math.max(1 / 30, due) : 0;
    if (nap) life.pass(nap - 1 / 60, look);
    const dt = nap ? 1 / 60 : 1 / 30;
    t += nap || dt;
    life.step(dt, look, 0);
    drawn++;
    if (life.lid > 0.7 !== shut && (shut = !shut)) blinks.push(t);
    if (Math.abs(life.x - x) > 4) jumps.push(t);
    x = life.x;
  }
  return { drawn: drawn / seconds, blinks, jumps };
}

describe("bölümde dinlenen göz", () => {
  it("yalnızca kıpırdayınca çizilir ama canlı kalır", () => {
    for (const seed of [3, 11, 47]) {
      const { drawn, blinks, jumps } = rest(300, seed);
      expect(drawn).toBeLessThan(7);
      // Kırpması kaçmaz: ortalama 4-5 saniyede birdir, arası 10 saniyeyi bulmaz.
      expect(blinks.length).toBeGreaterThan(45);
      expect(Math.max(...blinks.slice(1).map((b, i) => b - blinks[i]!))).toBeLessThan(10);
      expect(jumps.length).toBeGreaterThan(40);
    }
  });
  it("kırpma baştan sona çizilir: göz birden kapanmaz", () => {
    const life = new Life(seeded(5));
    const look = { ...LOOKS.waiting };
    for (let i = 0; i < 200; i++) {
      const due = life.due(look);
      if (due) life.pass(due - 1 / 60, look);
      const before = life.lid;
      life.step(1 / 60, look, 0);
      if (due) expect(life.lid - before).toBeLessThan(0.35);
    }
  });
  it("bakacağı yer varken yalnızca kırpar, oraya giderken beklemez", () => {
    const life = new Life(seeded(8));
    const look = { ...LOOKS.waiting };
    life.look(0.9, -0.5);
    expect(life.due(look)).toBe(0);
    for (let i = 0; i < 60; i++) life.step(1 / 30, look, 0);
    life.hush(5);
    expect(life.due(look)).toBeCloseTo(5, 1);
  });
});

describe("saniyede 30 kez çizenler", () => {
  it("ayrı başlasalar da aynı kareye toplanır", () => {
    const frames = Array.from({ length: 240 }, (_, i) => 1000 + (i * 1000) / 60 + (i % 3) * 0.4);
    const model: number[] = [];
    const eye: number[] = [];
    frames.forEach((t, i) => {
      if (beat(t)) model.push(t);
      // Göz sonradan ve tek karede uyanır.
      if (i >= 37 && beat(t)) eye.push(t);
    });
    expect(model.length).toBeGreaterThan(117);
    expect(model.length).toBeLessThan(123);
    expect(eye.every((t) => model.includes(t))).toBe(true);
    expect(eye.length).toBeGreaterThan(98);
  });
});
