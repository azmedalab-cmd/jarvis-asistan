import { colorOf } from "../look-settings";
import { figureOf, skinKey, type Skin } from "../velmor";
import { clamp, mix } from "./look";
import { ORB, type OrbOwn, type OrbPhase } from "./orb";
import type { Rgb } from "./stone";

/**
 * Yüzen kürenin eski küçük çizimleri: Ultron'un yüzü ya da küresi, reaktörün halkaları. Kullanıcı her görünüşte gece
 * taşını seçtiği için şimdi kullanılmaz; `src/orb.ts` içindeki `OWN_LOOKS` açılınca o görünüşlerde taşın yerine geçer.
 * Belirmesi, sallanması ve esnemesi taşınkidir (`Pose`). Oyuğu yoktur: ışıkla anlatılanlar ve imlecin V'si görünmez.
 */
const GROUND: Rgb = [7, 12, 19];
const ICE: Rgb = [111, 216, 247];
const EMBER: Rgb = [255, 184, 92];
const OFF: Rgb = [104, 128, 154];
const BAD: Rgb = [255, 156, 145];
const TURN = Math.PI * 2;
/** Yarıçapı (CSS pikseli) */
const R = 32;

const ink = (c: Rgb, alpha = 1) => `rgba(${c.join(",")},${alpha})`;
/** `c`nin payı `k` olan koyu ton */
const deep = (c: Rgb, k: number) => ink(c.map((v, i) => Math.round(mix(GROUND[i]!, v, k))) as unknown as Rgb);

let last: { key: string; own: OrbOwn } | undefined;

/** O görünüşün kendi küçük çizimi; Velmor'da yoktur. Görünüş değişmedikçe hep aynısıdır. */
export function ownOf(skin: Skin): OrbOwn | undefined {
  if (skin.look === "velmor") return undefined;
  const key = skinKey(skin);
  if (last?.key !== key) last = { key, own: { draw: skin.look === "reactor" ? reactor() : ultron(skin) } };
  return last.own;
}

function ultron(skin: Skin): OrbOwn["draw"] {
  const figure = figureOf(skin, true)!;
  const own = (colorOf(skin).match(/\d+/g) ?? ICE).map(Number) as unknown as Rgb;
  return (g, size, pose, now) => {
    if (!now.rested) figure.step(now.phase, now.level, false, 1 / ORB.frames, now.calm);
    // Beklerken hareket yoktur: yeni hâline bir kerede geçer.
    else for (let i = 0; i < 25; i++) figure.step(now.phase, 0, false, 0.08, true);
    const color = now.phase === "off" ? OFF : now.phase === "lost" ? BAD : own;
    frame(g, size, pose, now.camera, (k) => {
      shell(g, color, deep(color, 0.16), 0.74);
      // Kendi ölçüsünü piksel olarak ister.
      const side = Math.round(2 * (R - 1) * k);
      g.scale(1 / k, 1 / k);
      g.translate(-side / 2, -side / 2);
      figure.draw(g, side, side);
    });
  };
}

function reactor(): OrbOwn["draw"] {
  const COLOR: Record<OrbPhase, Rgb> = { off: OFF, lost: BAD, waiting: ICE, hearing: ICE, thinking: ICE, speaking: EMBER };
  let clock = 0;
  return (g, size, pose, now) => {
    if (!now.rested) clock += 1 / ORB.frames;
    const { phase } = now;
    const color = COLOR[phase];
    frame(g, size, pose, now.camera, () => {
      const circle = (r: number, width: number, style: string, from = 0, to = TURN) => {
        g.beginPath();
        g.arc(0, 0, r, from, to);
        g.lineWidth = width;
        g.strokeStyle = style;
        g.stroke();
      };
      shell(g, color, "#16283a", 0.72);
      const part = (clock % 1.6) / 1.6;
      if (phase === "hearing" && !now.rested) circle((R - 1) * (0.45 + 0.55 * part), 2, ink(color, 0.8 - 0.8 * part));
      // Üstü ve altı dolu halka; düşünürken döner.
      const turn = phase === "thinking" && !now.calm ? ((clock * 250) / 360) * TURN : 0;
      for (const side of [1, 3]) circle(21.75, 2.5, ink(color, 0.85), turn + ((side - 0.5) * Math.PI) / 2, turn + ((side + 0.5) * Math.PI) / 2);
      circle(17, 1, ink(color, 0.32));
      const r = 11 * (phase === "speaking" && !now.calm ? 1 + 0.22 * Math.sin(clock * 7) : 1);
      const core = g.createRadialGradient(0, 0, 0, 0, 0, r * Math.SQRT2);
      for (const [at, style] of [[0.12, "#fff"], [0.46, ink(color)], [0.62, ink(color, 0.28)], [0.72, ink(color, 0)]] as const) core.addColorStop(at, style);
      g.globalAlpha = phase === "off" || phase === "waiting" ? 0.65 : 1;
      g.fillStyle = core;
      g.beginPath();
      g.arc(0, 0, r, 0, TURN);
      g.fill();
      g.globalAlpha = 1;
    });
  };
}

/** Ortası sıfır, birimi CSS pikseli olan kâğıt; `paint` duruşun eğikliğiyle çizer. Kameranın işareti hep yerindedir. */
function frame(g: CanvasRenderingContext2D, size: number, pose: { born: number; roll: number; sink: number }, camera: boolean, paint: (k: number) => void): void {
  g.clearRect(0, 0, size, size);
  const born = clamp(pose.born);
  if (!born) return;
  const k = size / ORB.size;
  g.save();
  g.translate(size / 2, size / 2);
  g.scale(k * born, k * born);
  g.save();
  g.rotate(pose.roll);
  g.scale(1 - 0.05 * pose.sink, 1 - 0.05 * pose.sink);
  paint(k);
  g.restore();
  if (camera) {
    g.beginPath();
    g.arc(23.5, -23.5, 5.5, 0, TURN);
    g.fillStyle = "#05020b";
    g.fill();
    g.beginPath();
    g.arc(23.5, -23.5, 3.5, 0, TURN);
    g.fillStyle = "#f1ecff";
    g.fill();
  }
  g.restore();
}

/** Koyu, yuvarlak zemin ve kenarı */
function shell(g: CanvasRenderingContext2D, color: Rgb, middle: string, reach: number): void {
  const fill = g.createRadialGradient(0, -0.16 * R, 0, 0, -0.16 * R, reach * R * Math.hypot(1, 1.16));
  fill.addColorStop(0, middle);
  fill.addColorStop(1, ink(GROUND));
  g.beginPath();
  g.arc(0, 0, R - 0.75, 0, TURN);
  g.fillStyle = fill;
  g.fill();
  g.lineWidth = 1.5;
  g.strokeStyle = deep(color, 0.55);
  g.stroke();
}
