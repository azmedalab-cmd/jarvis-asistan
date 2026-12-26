import { EYE } from "./eye";
import { mix } from "./look";

const TAU = Math.PI * 2;
/** Resimler hep aynı çıksın diye tohumlu sayı üretici */
export const seeded = (seed: number) => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;

function board(w: number, h: number, scale: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = Math.round(w * scale);
  c.height = Math.round(h * scale);
  // Ekran kartında çizilirse tarayıcı bunun için ~270 MB ayırıp bırakmıyor; bir kez çizilen resim işlemcide çizilir.
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.scale(scale, scale);
  return [c, g];
}

const { iris: IRIS, white: WHITE } = EYE;

// Göz akı, iris ve yansıma birer kez çizilir; ölçü ve renkleri `eye.ts` içindedir.

/** Göz akı, 800x460; gözbebeğinin ortası (360, 230) */
export function sclera(): HTMLCanvasElement {
  const [c, g] = board(800, 460, 1.5);
  const random = seeded(77);
  const w = g.createRadialGradient(360, 230, IRIS.r * 0.8, 360, 230, 330);
  for (const [at, color] of WHITE.stops) w.addColorStop(at, color);
  g.fillStyle = w;
  g.fillRect(0, 0, 800, 460);
  for (let i = 0; i < 150; i++) {
    const a = random() * TAU;
    const r1 = IRIS.r * (1.04 + random() * 0.1);
    const r2 = r1 + 30 + random() * 130;
    g.strokeStyle = `rgba(185,164,245,${(0.05 + random() * 0.13) * WHITE.rays})`;
    g.lineWidth = 0.8 + random();
    g.beginPath();
    g.moveTo(360 + Math.cos(a) * r1, 230 + Math.sin(a) * r1);
    g.lineTo(360 + Math.cos(a) * r2, 230 + Math.sin(a) * r2);
    g.stroke();
  }
  return c;
}

/** İris, 300x300; gözbebeği ve dış halka gölgelendiricide */
export function iris(): HTMLCanvasElement {
  const [c, g] = board(300, 300, 2.4);
  const random = seeded(4051);
  const shade = g.createRadialGradient(150, 150, 0, 150, 150, IRIS.r);
  for (const [at, color] of IRIS.stops) shade.addColorStop(at, color);
  g.fillStyle = shade;
  g.fillRect(0, 0, 300, 300);
  const { dark, light, power } = IRIS.fibre;
  for (let i = 0; i < 620; i++) {
    const a = random() * TAU;
    const bend = a + (random() - 0.5) * 0.09;
    const r1 = 34 + random() * 42;
    const r2 = IRIS.r * (0.7 + random() * 0.29);
    g.strokeStyle = random() < 0.52 ? `rgba(${dark},${(0.12 + random() * 0.32) * power})` : `rgba(${light},${(0.1 + random() * 0.4) * power})`;
    g.lineWidth = 0.6 + random() * 1.3;
    g.beginPath();
    g.moveTo(150 + Math.cos(a) * r1, 150 + Math.sin(a) * r1);
    g.quadraticCurveTo(150 + (Math.cos(bend) * (r1 + r2)) / 2, 150 + (Math.sin(bend) * (r1 + r2)) / 2, 150 + Math.cos(a) * r2, 150 + Math.sin(a) * r2);
    g.stroke();
  }
  return c;
}

/** Gözdeki ışık yansıması, 300x300 */
export function glint(): HTMLCanvasElement {
  const [c, g] = board(300, 300, 1.7);
  for (const { x, y, rx, ry, turn, alpha } of EYE.glints) {
    g.fillStyle = `rgba(255,255,255,${alpha})`;
    g.beginPath();
    g.ellipse(150 + x, 150 + y, rx, ry, turn, 0, TAU);
    g.fill();
  }
  return c;
}

/** Kutup ışığının ve kumlamanın gürültüsü, 256x256, dört ayrı kanal */
export function noise(): Uint8Array {
  const random = seeded(11);
  return Uint8Array.from({ length: 256 * 256 * 4 }, () => mix(0, 255.999, random()));
}
