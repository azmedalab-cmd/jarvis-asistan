import { clamp, lerp } from "./human";
import { bead, GOLD, strand, type P } from "./human-light";

/** Uçuşun süresi ve izinin ışığın ne kadar ardından geldiği (sn) */
export const FLY = 0.46;
const TAIL = 0.14;
/** Yolun neresinde: kalkışı ve varışı yumuşak */
const way = (t: number) => {
  const u = clamp(t / FLY);
  return u * u * (3 - 2 * u);
};

/**
 * Gözden modele, modelden göze uçan altın ışık. Yalnızca iki nokta arasını kaplayan küçük bir tuvalde uçar, varınca
 * tuval kaldırılır. Yolun iki ucu `host` içindeki piksellerdir.
 */
export class Flight {
  private canvas = document.createElement("canvas");
  private g = this.canvas.getContext("2d")!;
  private points: P[];
  private t = 0;

  constructor(host: HTMLElement, from: P, to: P, private landed?: () => void, sharp = devicePixelRatio) {
    // Yay: önce yukarı, sonra hedefe; düz giden ışık cansız durur.
    const bow: P = [lerp(from[0], to[0], from[1] > to[1] ? 0.02 : 0.98), lerp(from[1], to[1], from[1] > to[1] ? 0.62 : 0.38)];
    const curve = Array.from({ length: 25 }, (_, i): P => {
      const k = i / 24;
      const [a, b, c] = [(1 - k) ** 2, 2 * k * (1 - k), k * k];
      return [a * from[0] + b * bow[0] + c * to[0], a * from[1] + b * bow[1] + c * to[1]];
    });
    const edge = 26;
    const [left, top] = [Math.min(...curve.map((p) => p[0])) - edge, Math.min(...curve.map((p) => p[1])) - edge];
    const [w, h] = [Math.max(...curve.map((p) => p[0])) + edge - left, Math.max(...curve.map((p) => p[1])) + edge - top];
    this.points = curve.map(([x, y]) => [x - left, y - top]);
    Object.assign(this.canvas, { width: Math.ceil(w * sharp), height: Math.ceil(h * sharp) });
    this.canvas.setAttribute("aria-hidden", "true");
    this.canvas.style.cssText = `position:absolute;left:${left}px;top:${top}px;width:${w}px;height:${h}px;pointer-events:none`;
    this.g.scale(sharp, sharp);
    host.append(this.canvas);
  }

  /** Bitince `true` döndürür. */
  step(dt: number): boolean {
    this.t += dt;
    const { t, g, points, canvas } = this;
    const at = way(t);
    if (at >= 1 && this.landed) (this.landed(), (this.landed = undefined));
    g.clearRect(0, 0, canvas.width, canvas.height);
    if (t > FLY + TAIL) {
      canvas.remove();
      return true;
    }
    strand(g, points, { color: GOLD, core: "#fff0cc", thin: 1.6, wide: 9, from: way(t - TAIL), to: at, alpha: 0.75 });
    if (at < 1) {
      const k = at * (points.length - 1);
      const [a, b] = [points[Math.floor(k)]!, points[Math.min(points.length - 1, Math.floor(k) + 1)]!];
      bead(g, [lerp(a[0], b[0], k % 1), lerp(a[1], b[1], k % 1)], 3.4, GOLD, "#fff6e0", clamp(t / 0.06));
    }
    return false;
  }
}
