import { describe, expect, it } from "vitest";
import { Gaze, HeadTrail } from "../src/camera/gaze";

describe("Velmor'un bakışı", () => {
  /** Baş 10 kez/sn görülür, göz 50 kez/sn çizilir */
  const play = (gaze: Gaze, from: number, ms: number, head: (t: number) => { x: number; y: number } | null) => {
    const out = [];
    for (let at = from; at < from + ms; at += 20) {
      const p = (at - from) % 100 === 0 ? head((at - from) / 1000) : null;
      if (p) gaze.see(p, at);
      out.push(gaze.at(at));
    }
    return out;
  };
  const still = { x: 0.5, y: 0.42 };

  it("karşıda oturana karşıdan, sağa kayana sağa bakar (görüntüde sola)", () => {
    const g = new Gaze();
    expect(play(g, 0, 1000, () => still).at(-1)).toMatchObject({ x: 0, y: 0 });
    expect(play(g, 1000, 1500, () => ({ x: 0.25, y: 0.42 })).at(-1)!.x).toBeGreaterThan(0.5);
    expect(play(g, 2500, 1500, () => ({ x: 0.75, y: 0.6 })).at(-1)).toMatchObject({ x: expect.closeTo(-0.75, 0), y: expect.closeTo(0.35, 0) });
    const far = play(g, 4000, 1500, () => ({ x: -0.2, y: 1.4 })).at(-1)!;
    expect(Math.max(Math.abs(far.x), Math.abs(far.y))).toBeLessThanOrEqual(1.25);
  });

  it("nefes ve kumlanma gözü kıpırdatmaz", () => {
    const g = new Gaze();
    const out = play(g, 0, 6000, (t) => ({ x: 0.5 + 0.006 * Math.sin(t * 2) + (t * 10) % 2 * 0.004, y: 0.42 + 0.005 * Math.sin(t * 3) }));
    expect(Math.max(...out.map((p) => Math.abs(p!.x)))).toBeLessThan(0.02);
  });

  it("birden yer değiştiren başa sıçramadan, hedefi aşmadan varır", () => {
    const g = new Gaze();
    play(g, 0, 500, () => still);
    const out = play(g, 500, 1500, () => ({ x: 0.2, y: 0.42 })).map((p) => p!.x);
    const steps = out.map((x, i) => x - (out[i - 1] ?? 0));
    expect(Math.min(...steps)).toBeGreaterThanOrEqual(-1e-9);
    expect(Math.max(...steps)).toBeLessThan(0.12);
    expect(out.findIndex((x) => x > 0.9 * out.at(-1)!) * 20).toBeLessThan(600);
  });

  it("kişi gidince bırakır; dönünce canlanır, kısa kayıpta canlanmaz", () => {
    const g = new Gaze();
    expect(g.at(0)).toBeUndefined();
    expect(play(g, 0, 100, () => still)[0]!.spark).toBe(1);
    play(g, 100, 2500, () => still);
    const gone = play(g, 2600, 3000, () => null);
    expect([gone[50] !== undefined, gone.at(-1)]).toEqual([true, undefined]);
    // 3 saniye görünmeyen kişi yeni gelmiş sayılmaz.
    expect(play(g, 5600, 1000, () => still)[0]!.spark).toBe(0);
    play(g, 6600, 9000, () => null);
    const back = play(g, 15_600, 2000, () => still);
    expect([back[0]!.spark, back.at(-1)!.spark]).toEqual([1, 0]);
  });
});

describe("başın izi", () => {
  const [W, H] = [160, 120];
  /** Desenli bir baş, düz olmayan oda */
  const scene = (x: number, y: number, head = true) => {
    const data = new Uint8Array(W * H);
    for (let v = 0; v < H; v++)
      for (let u = 0; u < W; u++) {
        const [a, b] = [(u - x * W) / 14, (v - y * H) / 19];
        data[v * W + u] = head && a * a + b * b < 1 ? 150 + 40 * Math.sin(a * 5) * Math.cos(b * 6) - 45 * +(Math.abs(b + 0.2) < 0.15 && Math.abs(Math.abs(a) - 0.4) < 0.2) : 80 + 20 * Math.sin(u / 11) + 12 * Math.cos(v / 9);
      }
    return { width: W, height: H, data };
  };
  const box = (x: number, y: number) => ({ x: x - 14 / W, y: y - 19 / H, width: 28 / W, height: 38 / H });

  it("yüz modeli bakmazken başı izler, geç gelen okuma geri çekmez", () => {
    const trail = new HeadTrail();
    const x = (i: number) => 0.4 + 0.02 * i;
    expect(trail.step(scene(x(0), 0.5), 0)).toBeUndefined();
    expect(trail.step(scene(x(1), 0.5), 100, { box: box(x(0), 0.5), at: 0 })!.x).toBeCloseTo(x(1), 1.8);
    for (let i = 2; i < 10; i++) expect(trail.step(scene(x(i), 0.5), i * 100)!.x).toBeCloseTo(x(i), 1.6);
    expect(trail.step(scene(x(10), 0.5), 1000, { box: box(x(8), 0.5), at: 800 })!.x).toBeCloseTo(x(10), 1.8);
  });

  it("baş görüntüden çıkınca bırakır; uzun süre onaylanmayan iz de bırakılır", () => {
    const trail = new HeadTrail();
    trail.step(scene(0.5, 0.5), 0);
    trail.step(scene(0.5, 0.5), 100, { box: box(0.5, 0.5), at: 0 });
    expect(trail.step(scene(0.5, 0.5, false), 200)).toBeUndefined();
    expect(trail.step(scene(0.5, 0.5), 300)).toBeUndefined();
    expect(trail.step(scene(0.5, 0.5), 400, { box: box(0.5, 0.5), at: 300 })).toBeDefined();
    expect(trail.step(scene(0.5, 0.5), 60_000)).toBeUndefined();
  });
});
