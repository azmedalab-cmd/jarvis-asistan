import { describe, expect, it } from "vitest";
import type { ExerciseId } from "../src/spor/figure";
import { OP, Pen, POINT } from "../src/spor/pen";
import { Trainer } from "../src/spor/trainer";

/** Çizileni ekran kartına göndermek yerine saklar. */
class Sheet extends Pen {
  sent: { points: Float32Array; indexes: Uint32Array; shapes: Float32Array }[] = [];
  override flush(): void {
    this.sent.push({ points: this.points.slice(0, this.count * POINT), indexes: this.indexes.slice(0, this.faces), shapes: this.shapes.slice(0, this.ops * OP) });
    super.flush();
  }
}
const drawn = (draw: (g: Sheet) => void) => {
  const g = new Sheet();
  draw(g);
  g.flush();
  const { points, indexes } = g.sent[0]!;
  const at = (i: number) => [points[i * POINT]!, points[i * POINT + 1]!, points[i * POINT + 2]!] as const;
  /** Üçgenlerin alanı, örtmesiyle çarpılmış: boyanan yer */
  let ink = 0;
  for (let i = 0; i < indexes.length; i += 3) {
    const [a, b, c] = [at(indexes[i]!), at(indexes[i + 1]!), at(indexes[i + 2]!)];
    ink += (Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2) * ((a[2] + b[2] + c[2]) / 3);
  }
  const used = [...new Set(indexes)].map(at);
  return { ink, used, xs: used.map((p) => p[0]), ys: used.map((p) => p[1]) };
};
const near = (got: number, want: number, off: number) => expect(Math.abs(got - want), `${got} ~ ${want}`).toBeLessThanOrEqual(off);

describe("Kalem", () => {
  it("dolgunun boyadığı yer biçimin alanı kadardır", () => {
    near(drawn((g) => (g.beginPath(), g.arc(60, 60, 40, 0, 7), g.fill())).ink, Math.PI * 1600, 45);
    // İçbükey köşe: L biçimi
    const corner = (g: Sheet) => {
      g.beginPath();
      for (const [x, y] of [[10, 10], [70, 10], [70, 30], [30, 30], [30, 90], [10, 90]] as const) g.lineTo(x, y);
      g.closePath();
      g.fill();
    };
    near(drawn(corner).ink, 60 * 20 + 20 * 60, 3);
  });

  it("yönü ters çizilen biçim de aynı görünür", () => {
    const way = (back: boolean) => drawn((g) => (g.beginPath(), g.ellipse(60, 60, 40, 22, 0.5, 0, Math.PI * 2, back), g.fill()));
    near(way(true).ink, way(false).ink, 0.5);
    near(Math.min(...way(true).xs), Math.min(...way(false).xs), 0.05);
  });

  it("çizginin kalınlığı ve uçları doğrudur", () => {
    const line = (cap: CanvasLineCap) =>
      drawn((g) => {
        g.lineWidth = 8;
        g.lineCap = cap;
        g.beginPath();
        g.moveTo(10, 40);
        g.lineTo(50, 40);
        g.stroke();
      });
    near(line("butt").ink, 320, 0.5);
    expect([Math.min(...line("butt").xs), Math.max(...line("butt").xs)]).toEqual([10, 50]);
    const round = line("round");
    near(round.ink, 320 + Math.PI * 16, 5);
    near(Math.min(...round.xs), 5.5, 0.3);
    near(Math.max(...round.xs), 54.5, 0.3);
    near(Math.max(...round.ys), 44.5, 0.01);
  });

  it("keskin köşe dıştan yuvarlanır, iki yöne dönerken de", () => {
    for (const side of [1, -1]) {
      const { used } = drawn((g) => {
        g.lineWidth = 8;
        g.beginPath();
        g.moveTo(100, 100 + 40 * side);
        g.lineTo(100, 100);
        g.lineTo(140, 100);
        g.stroke();
      });
      // Köşenin dışına bakan yönde en uzak nokta yarıçap kadar ötededir: ne eksik kalır ne sivrilir.
      near(Math.max(...used.map(([x, y]) => (100 - x + (100 - y) * side) / Math.SQRT2)), 4.5, 0.3);
    }
  });

  it("bir pikselden ince çizgi kalınlaşmaz, solar", () => {
    const thin = drawn((g) => ((g.lineWidth = 0.4), g.beginPath(), g.moveTo(10, 10), g.lineTo(60, 10), g.stroke()));
    near(thin.ink, 20, 1);
    expect(Math.max(...thin.used.map((p) => p[2]))).toBeLessThan(0.7);
  });

  it("iç içe geçen parçaların arasında ek yeri olmaz", () => {
    const { used } = drawn((g) => {
      g.beginPath();
      for (const x of [40, 70]) {
        g.moveTo(x + 30, 50);
        g.arc(x, 50, 30, 0, Math.PI * 2);
      }
      g.fill();
    });
    // Ortak yerin ortasında solan kenar yoktur.
    expect(used.filter(([x, y, cover]) => !cover && Math.abs(x - 55) < 8 && Math.abs(y - 50) < 15)).toEqual([]);
  });

  it("çok biçim olunca kendiliğinden ikinci kez çizer", () => {
    const g = new Sheet();
    for (let i = 0; i < 300; i++) g.beginPath(), g.arc(50, 50, 10, 0, 7), g.fill();
    g.flush();
    expect(g.sent.map((s) => s.shapes.length / OP)).toEqual([256, 44]);
  });

  it("modelin altı hareketinde bozuk köşe çıkmaz", () => {
    for (const id of ["curl", "raise", "squat", "lunge", "pushup", "plank"] as ExerciseId[]) {
      const t = new Trainer();
      const g = new Sheet();
      t.appear(0);
      for (let i = 0; i < 300; i++) {
        t.step(1 / 30, { id, stage: "work", lead: null, yaw: 40 });
        if (i % 12 === 0) t.draw(g, 578);
      }
      g.sent = g.sent.filter((s) => s.shapes.length);
      expect(g.sent.length).toBeGreaterThan(20);
      for (const { points, indexes, shapes } of g.sent) {
        expect([points, shapes].map((list) => list.findIndex((v) => !Number.isFinite(v)))).toEqual([-1, -1]);
        expect(indexes.findIndex((i) => i >= points.length / POINT)).toBe(-1);
      }
    }
  });
});
