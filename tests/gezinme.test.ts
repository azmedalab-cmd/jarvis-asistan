import { describe, expect, it } from "vitest";
import type { Grip } from "../src/camera/hands";
import { Shelf, Steps, type HandSeen, type Move } from "../src/telefon/gezinme";

const ASPECT = 0.75;
const SIZE = 0.2;

/** Eli kareler boyunca yürütür; `x` ve `y` elin boyu cinsindendir. */
class Hand {
  at = 0;
  steps = new Steps();
  x = 0.5;
  y = 0.5;
  constructor(readonly size = SIZE) {
    this.hold(300);
  }
  private frame(grip: Grip, lost = false): Move {
    this.at += 33;
    const seen: HandSeen = { x: this.x, y: this.y, size: this.size, aspect: ASPECT, grip, at: this.at, lost };
    return this.steps.update(seen);
  }
  hold(ms: number, grip: Grip = "open"): Move[] {
    return Array.from({ length: Math.ceil(ms / 33) }, () => this.frame(grip));
  }
  go(dx: number, dy: number, ms = 300, grip: Grip = "open"): Move[] {
    const n = Math.ceil(ms / 33);
    return Array.from({ length: n }, () => {
      this.x += (dx * this.size) / ASPECT / n;
      this.y += (dy * this.size) / n;
      return this.frame(grip);
    });
  }
}
const sum = (moves: Move[]) => [moves.reduce((n, m) => n + m.dx, 0), moves.reduce((n, m) => n + m.dy, 0)];

describe("telefonda elle gezinme", () => {
  it("el sağa gidince sağdaki karta, geri gelince eskisine geçer", () => {
    const hand = new Hand();
    expect(sum(hand.go(0.7, 0))).toEqual([1, 0]);
    expect(sum(hand.go(-0.7, 0))).toEqual([-1, 0]);
  });
  it("uzağa giden el kart kart ilerler, yakın ve uzak kullanıcıda aynı kadar", () => {
    expect(sum(new Hand(0.2).go(1.3, 0))).toEqual([2, 0]);
    expect(sum(new Hand(0.12).go(1.3, 0))).toEqual([2, 0]);
  });
  it("nereye giderse gitsin eski yerine dönen el eski karta döner", () => {
    for (const far of [0.6, 1, 1.5, 1.7, 2]) {
      const hand = new Hand();
      // Kenara dayanmasın: orada seçim kendiliğinden yürür.
      hand.steps.reset();
      hand.x = 0.25;
      hand.hold(300);
      const [there] = sum(hand.go(far, 0, 900));
      expect(there).toBeGreaterThan(0);
      expect(sum([...hand.hold(300), ...hand.go(-far, 0, 900)])[0]).toBe(-there!);
    }
  });
  it("aşağı inen el alttaki sıraya geçer, çapraz kayma sırayı değiştirmez", () => {
    expect(sum(new Hand().go(0, 0.95))).toEqual([0, 1]);
    expect(sum(new Hand().go(1.3, 0.5))).toEqual([2, 0]);
  });
  it("titreyen el seçimi oynatmaz, kart yalnızca eğilir", () => {
    const hand = new Hand();
    const moves = Array.from({ length: 20 }, (_, i) => hand.go(i % 2 ? 0.22 : -0.22, 0, 100)).flat();
    expect(sum(moves)).toEqual([0, 0]);
    expect(hand.go(0.3, 0).at(-1)!.lean.x).toBeGreaterThan(0.4);
  });
  it("parmaklar birleşince bir kez açar; tutarken ve bırakınca seçim kaymaz", () => {
    const hand = new Hand();
    const held = [...hand.hold(100, "pinch"), ...hand.go(1.5, 0, 400, "pinch")];
    expect(held.filter((m) => m.press)).toHaveLength(1);
    expect(sum([...held, ...hand.go(0.7, 0, 150)])).toEqual([0, 0]);
    expect(hand.hold(100, "pinch").filter((m) => m.press)).toHaveLength(1);
  });
  it("sıkılı gelen el hiçbir şey açmaz ve geri götürmez", () => {
    for (const grip of ["pinch", "fist"] as const) {
      const steps = new Steps();
      const moves = Array.from({ length: 60 }, (_, i) => steps.update({ x: 0.5, y: 0.5, size: SIZE, aspect: ASPECT, grip, at: i * 33, lost: false }));
      expect(moves.some((m) => m.press || m.back)).toBe(false);
    }
  });
  it("yumruk tutulunca bir kez geri gider, kısa yumruk sayılmaz", () => {
    const hand = new Hand();
    expect(hand.hold(300, "fist").some((m) => m.back)).toBe(false);
    hand.hold(200);
    expect(hand.hold(2000, "fist").filter((m) => m.back)).toHaveLength(1);
  });
  it("kenara dayanan el seçimi yürütür, ortadaki el yürütmez", () => {
    const hand = new Hand();
    hand.hold(3000);
    hand.x = 0.8;
    hand.hold(100);
    hand.go(0.35, 0, 100);
    expect(hand.x).toBeGreaterThan(0.87);
    const [dx] = sum(hand.hold(1500));
    expect(dx).toBeGreaterThanOrEqual(3);
    expect(dx).toBeLessThanOrEqual(4);
    expect(sum(new Hand().hold(3000))).toEqual([0, 0]);
  });
  it("inip yeniden kalkan el kaldığı yerden sürer", () => {
    const hand = new Hand();
    hand.go(1.3, 0);
    hand.steps.update(undefined);
    hand.x = 0.4;
    expect(sum(hand.hold(500))).toEqual([0, 0]);
  });
});

describe("kart sıraları", () => {
  it("sonda durur, her sıra yerini unutmaz", () => {
    const shelf = new Shelf([8, 3, 1], 1);
    expect(shelf.move(2, 0)).toBe(true);
    expect(shelf.col).toBe(3);
    shelf.move(0, 1);
    expect([shelf.row, shelf.col]).toEqual([1, 1]);
    shelf.move(9, 0);
    expect(shelf.col).toBe(2);
    expect(shelf.move(1, 0)).toBe(false);
    shelf.move(0, 1);
    expect([shelf.row, shelf.col]).toEqual([2, 0]);
    expect(shelf.move(0, 1)).toBe(false);
    shelf.move(0, -2);
    expect(shelf.col).toBe(3);
  });
});
