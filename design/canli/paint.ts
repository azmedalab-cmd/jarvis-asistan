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

/** İrisin yarıçapı; çevresinde 9 birimlik koyu halka vardır. */
export const IRIS = 128;

// Aşağıdaki üç resim Görsel'in ana ekran taslağından gelir; bir kez çizilir.

/** Göz akı, 800x460; gözbebeğinin ortası (360, 230) */
export function sclera(): HTMLCanvasElement {
  const [c, g] = board(800, 460, 1.5);
  const random = seeded(77);
  const w = g.createRadialGradient(360, 230, IRIS * 0.8, 360, 230, 330);
  w.addColorStop(0, "#6B40D6");
  w.addColorStop(0.45, "#43249A");
  w.addColorStop(1, "#1D1046");
  g.fillStyle = w;
  g.fillRect(0, 0, 800, 460);
  for (let i = 0; i < 150; i++) {
    const a = random() * TAU;
    const r1 = IRIS * (1.04 + random() * 0.1);
    const r2 = r1 + 30 + random() * 130;
    g.strokeStyle = `rgba(185,164,245,${0.05 + random() * 0.13})`;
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
  const shade = g.createRadialGradient(150, 150, 40, 150, 150, IRIS);
  shade.addColorStop(0, "#FFE9B4");
  shade.addColorStop(0.3, "#F2C566");
  shade.addColorStop(0.68, "#B87A2A");
  shade.addColorStop(1, "#3B1E3F");
  g.fillStyle = shade;
  g.fillRect(0, 0, 300, 300);
  for (let i = 0; i < 620; i++) {
    const a = random() * TAU;
    const bend = a + (random() - 0.5) * 0.09;
    const r1 = 34 + random() * 42;
    const r2 = IRIS * (0.7 + random() * 0.29);
    g.strokeStyle = random() < 0.52 ? `rgba(70,30,40,${0.12 + random() * 0.32})` : `rgba(255,236,180,${0.1 + random() * 0.4})`;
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
  g.save();
  g.beginPath();
  g.arc(150, 150, 122, 0, TAU);
  g.clip();
  g.filter = "blur(10px)";
  g.lineCap = "round";
  g.strokeStyle = "rgba(214,190,255,.3)";
  g.lineWidth = 11;
  g.beginPath();
  g.arc(150, 156, 92, Math.PI * 1.18, Math.PI * 1.5);
  g.stroke();
  g.restore();
  g.fillStyle = "#fff";
  g.beginPath();
  g.ellipse(116, 110, 14, 10, -0.7, 0, TAU);
  g.fill();
  g.fillStyle = "rgba(255,255,255,.55)";
  g.beginPath();
  g.arc(180, 181, 4, 0, TAU);
  g.fill();
  return c;
}

/** Kutup ışığının ve kumlamanın gürültüsü, 256x256, dört ayrı kanal */
export function noise(): Uint8Array {
  const random = seeded(11);
  return Uint8Array.from({ length: 256 * 256 * 4 }, () => mix(0, 255.999, random()));
}
