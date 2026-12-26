import { mix } from "./look";

/** Resimler hep aynı çıksın diye tohumlu sayı üretici */
export const seeded = (seed: number) => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;

/** Haritanın boyu: irisin çevresi 4K ekranda da bu kadar piksel değildir. */
const [LONG, HIGH] = [2048, 128];
/**
 * İrisin lifleri ve göz akının ince ışınları, açılmış hâlde: eni açı, boyu gözbebeğinin kenarından (üst) irisin kenarına.
 * Kırmızı aydınlık lifler, yeşil aralarındaki derinlik, mavi göz akının ışınları. Renk ve ışık gölgelendiricidedir
 * (`shaders.ts`); harita böylece küçük kalır, büyük ekranda da keskindir.
 */
export function strands(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  [c.width, c.height] = [LONG, HIGH];
  // Ekran kartında çizilirse tarayıcı bunun için ~270 MB ayırıp bırakmıyor; bir kez çizilen resim işlemcide çizilir.
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.fillRect(0, 0, LONG, HIGH);
  g.globalCompositeOperation = "lighter";
  const random = seeded(4051);
  const between = (a: number, b: number) => mix(a, b, random());
  /** Ortası kalın, iki ucu sivri lif; haritanın kenarını geçerse öbür yandan da çizilir. */
  const strand = (color: string, alpha: number, x: number, y0: number, y1: number, lean: number, wide: number) => {
    g.fillStyle = color;
    g.globalAlpha = alpha;
    const [top, low, half] = [y0 * HIGH, y1 * HIGH, ((y0 + y1) / 2) * HIGH];
    for (const at of [x, x < LONG / 2 ? x + LONG : x - LONG]) {
      g.beginPath();
      g.moveTo(at, top);
      g.quadraticCurveTo(at + lean * 0.3 - wide, half, at + lean, low);
      g.quadraticCurveTo(at + lean * 0.3 + wide, half, at, top);
      g.fill();
    }
  };
  const [light, deep, ray] = ["#ff0000", "#00ff00", "#0000ff"];
  // Derindeki geniş aralıklar, sonra üstteki ince lifler
  for (let i = 0; i < 74; i++) strand(deep, between(0.22, 0.5), ((i + random() * 0.8) / 74) * LONG, between(0.38, 0.5), between(0.72, 0.98), between(-9, 9), between(7, 15));
  for (let i = 0; i < 300; i++) strand(deep, between(0.16, 0.42), random() * LONG, between(-0.4, 0.42), between(0.5, 1.05), between(-7, 7), between(1.6, 3.6));
  for (let i = 0; i < 420; i++) strand(light, between(0.14, 0.46), random() * LONG, between(-0.5, -0.05), between(0.26, 0.5), between(-4, 4), between(1.4, 3.2));
  for (let i = 0; i < 560; i++) strand(light, between(0.12, 0.44), random() * LONG, between(0.28, 0.5), between(0.74, 1.08), between(-10, 10), between(1.8, 4.6));
  // Liflerin düğümlendiği ince çelenk
  const knots = Array.from({ length: 58 }, (_, i) => ({ x: ((i + random() * 0.7) / 58) * LONG, y: between(0.34, 0.47) * HIGH }));
  g.lineCap = "round";
  for (const [color, alpha, wide, down] of [[deep, 0.2, 8, 7], [light, 0.13, 7, 0], [light, 0.1, 3, 0]] as const) {
    g.strokeStyle = color;
    g.globalAlpha = alpha;
    g.lineWidth = wide;
    g.beginPath();
    for (const at of [-LONG, 0, LONG]) knots.forEach(({ x, y }, i) => {
      const next = knots[(i + 1) % knots.length]!;
      const to = next.x + (i === knots.length - 1 ? LONG : 0);
      g.moveTo(at + x, y + down);
      g.quadraticCurveTo(at + (x + to) / 2, Math.max(y, next.y) + down + 11, at + to, next.y + down);
    });
    g.stroke();
  }
  for (let i = 0; i < 190; i++) strand(ray, between(0.15, 0.6), random() * LONG, between(-0.05, 0.15), between(0.4, 1.1), between(-7, 7), between(2.4, 8));
  return c;
}

/** Kutup ışığının ve kumlamanın gürültüsü, 256x256, dört ayrı kanal */
export function noise(): Uint8Array {
  const random = seeded(11);
  return Uint8Array.from({ length: 256 * 256 * 4 }, () => mix(0, 255.999, random()));
}
