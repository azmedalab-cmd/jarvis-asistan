import { describe, expect, it } from "vitest";
import type { Point } from "../src/camera/hands";
import { Hush } from "../src/camera/hush";
import samples from "./hands.fixture.json";

const ASPECT = 4 / 3;
const drawn = (pose: string): Point[] => {
  const { points } = (samples as { pose: string; points: number[] }[]).find((s) => s.pose === pose)!;
  return Array.from({ length: 21 }, (_, i) => ({ x: points[i * 3]! / 1000, y: points[i * 3 + 1]! / 1000, z: points[i * 3 + 2]! / 1000 }));
};
/** Elin ortası verilen yere taşınır. */
const at = (pose: string, x: number, y: number): Point[] => {
  const h = drawn(pose), c = h[9]!;
  return h.map((p) => ({ x: p.x - c.x + x, y: p.y - c.y + y, z: p.z }));
};
/** Saniyede ~15 bakış; susturduğu an, yoksa `null` */
function when(look: (ms: number) => Point[][], ms = 2000, hush = new Hush(), from = 0): number | null {
  for (let t = 0; t <= ms; t += 66) if (hush.see(look(t), ASPECT, from + t)) return t;
  return null;
}

describe("avuç gösterince susma", () => {
  it("açık el yarım saniyede susturur", () => {
    const t = when(() => [at("palm", 0.5, 0.45)]);
    expect(t).toBeGreaterThan(350);
    expect(t).toBeLessThan(600);
  });
  it("tek karelik kayıp saymayı bozmaz; el inmeden ikinci kez susturmaz", () => {
    const hush = new Hush();
    expect(when((t) => (t === 198 ? [] : [at("palm", 0.5, 0.45)]), 2000, hush)).toBeLessThan(600);
    expect(when(() => [at("palm", 0.5, 0.45)], 1000, hush, 700)).toBeNull();
    when(() => [], 700, hush, 1800);
    expect(when(() => [at("palm", 0.5, 0.45)], 1000, hush, 2600)).toBeLessThan(600);
  });
  it("bakışlar seyrekken de susturur", () => {
    const hush = new Hush();
    expect([0, 300, 600].map((t) => hush.see([at("palm", 0.5, 0.45)], ASPECT, t))).toEqual([false, false, true]);
  });
  it("başka duruş, masadaki el ve sallanan el susturmaz", () => {
    for (const pose of ["point", "rest", "ok", "thumb"]) expect(when(() => [at(pose, 0.5, 0.45)])).toBeNull();
    expect(when(() => [at("palm", 0.5, 0.82)])).toBeNull();
    expect(when((t) => [at("palm", 0.5 + 0.25 * Math.sin(t / 120), 0.45)])).toBeNull();
    expect(when((t) => (t < 200 ? [at("palm", 0.5, 0.45)] : []))).toBeNull();
  });
});
