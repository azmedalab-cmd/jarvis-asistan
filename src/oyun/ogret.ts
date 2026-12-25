import { mix, type Vec } from "./kit";
import { sprite } from "./resim";

/**
 * Ne yapılacağını gösteren canlı çizimler: kullanıcı yazılı yönergeyle değil, görerek öğreniyor. Her çizim 480 × 270'lik
 * bir alana, `t` saniyesine göre yapılır ve kendi kendini yineler.
 */
export const DEMO = { w: 480, h: 270 };

export type Shape = "open" | "point" | "pinch" | "fist" | "scissors";

/** Parmak uçları (el boyu 1; bilek 0,0; parmaklar yukarı) */
const TIPS: Record<Shape, Vec[]> = {
  open: [{ x: -0.62, y: -0.62 }, { x: -0.34, y: -1.2 }, { x: -0.03, y: -1.3 }, { x: 0.26, y: -1.2 }, { x: 0.52, y: -0.98 }],
  point: [{ x: -0.1, y: -0.52 }, { x: -0.26, y: -1.24 }, { x: 0.02, y: -0.5 }, { x: 0.17, y: -0.48 }, { x: 0.3, y: -0.45 }],
  pinch: [{ x: -0.46, y: -0.94 }, { x: -0.44, y: -0.98 }, { x: 0.02, y: -1.16 }, { x: 0.28, y: -1.1 }, { x: 0.5, y: -0.92 }],
  fist: [{ x: 0.02, y: -0.5 }, { x: -0.2, y: -0.5 }, { x: -0.02, y: -0.48 }, { x: 0.15, y: -0.47 }, { x: 0.3, y: -0.45 }],
  scissors: [{ x: 0.02, y: -0.5 }, { x: -0.36, y: -1.2 }, { x: 0.1, y: -1.26 }, { x: 0.16, y: -0.48 }, { x: 0.3, y: -0.45 }],
};
const ROOTS: Vec[] = [{ x: -0.26, y: -0.22 }, { x: -0.23, y: -0.68 }, { x: -0.03, y: -0.72 }, { x: 0.15, y: -0.68 }, { x: 0.31, y: -0.6 }];

/** Çizgi eldiven. (x, y) işaret parmağının ucudur; `size` bilekten parmak köküne uzunluk */
export function hand(g: CanvasRenderingContext2D, x: number, y: number, size: number, shape: Shape, turn = 0, color = "#ffe0c2"): void {
  const image = sprite(`el-${shape}-${color}`, 240, 260, (p) => {
    p.translate(112, 214);
    p.scale(130, 130);
    p.lineCap = p.lineJoin = "round";
    const parts = () => {
      p.beginPath();
      p.moveTo(0.04, 0.2);
      p.lineTo(0.04, -0.02);
      p.stroke();
      p.beginPath();
      p.moveTo(-0.14, -0.14);
      p.lineTo(-0.2, -0.6);
      p.lineTo(0.26, -0.55);
      p.lineTo(0.2, -0.12);
      p.closePath();
      p.stroke();
      p.fill();
    };
    const finger = (i: number) => {
      const [root, tip] = [ROOTS[i]!, TIPS[shape][i]!];
      p.beginPath();
      p.moveTo(root.x, root.y);
      // Baş ve işaret parmağı birleşirken bükülür.
      if (shape === "pinch" && i < 2) p.quadraticCurveTo(i ? -0.18 : -0.62, i ? -1.12 : -0.56, tip.x, tip.y);
      else p.lineTo(tip.x, tip.y);
      p.stroke();
    };
    for (const [ink, extra] of [["#2a1a12", 0.075], [color, 0]] as const) {
      p.strokeStyle = p.fillStyle = ink;
      p.lineWidth = 0.3 + extra;
      parts();
      p.lineWidth = 0.2 + extra;
      for (let i = 4; i >= 1; i--) finger(i);
      if (ink === "#2a1a12" || shape !== "fist") finger(0);
    }
    // Kapalı parmakların arasındaki çizgiler
    p.strokeStyle = "rgb(90 50 30 / 0.55)";
    p.lineWidth = 0.028;
    TIPS[shape].forEach((tip, i) => {
      if (!i || tip.y < -0.6) return;
      p.beginPath();
      p.moveTo(tip.x + 0.08, -0.66);
      p.lineTo(tip.x + 0.08, -0.42);
      p.stroke();
    });
    if (shape === "fist" || shape === "scissors") {
      p.strokeStyle = "#2a1a12";
      p.lineWidth = 0.2;
      p.beginPath();
      p.moveTo(-0.24, -0.26);
      p.lineTo(0.06, -0.34);
      p.stroke();
      p.strokeStyle = color;
      p.lineWidth = 0.15;
      p.stroke();
    }
  });
  const k = size / 130;
  const tip = TIPS[shape][1]!;
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.translate(-tip.x * size, -tip.y * size);
  g.drawImage(image, -112 * k, -214 * k, 240 * k, 260 * k);
  g.restore();
}

/** Yarım gövdeli oyuncu: başı ve omuzları. `down` 0 dik, 1 eğilmiş */
export function person(g: CanvasRenderingContext2D, x: number, y: number, down: number, lean = 0): void {
  g.save();
  g.translate(x, y + down * 62);
  g.lineCap = g.lineJoin = "round";
  g.fillStyle = "#2f6fae";
  g.strokeStyle = "#10202e";
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(-62, 170);
  g.bezierCurveTo(-66, 70, -58, 52, -16, 46);
  g.lineTo(16, 46);
  g.bezierCurveTo(58, 52, 66, 70, 62, 170);
  g.closePath();
  g.fill();
  g.stroke();
  g.rotate(lean * 0.2);
  g.fillStyle = "#ffe0c2";
  g.beginPath();
  g.ellipse(0, 8, 28, 35, 0, 0, 7);
  g.fill();
  g.stroke();
  g.fillStyle = "#4a3021";
  g.beginPath();
  g.arc(0, -4, 31, Math.PI, 0);
  g.quadraticCurveTo(10, -16, -31, -4);
  g.fill();
  g.fillStyle = "#10202e";
  for (const s of [-1, 1]) {
    g.beginPath();
    g.arc(s * 11, 9, 3.4, 0, 7);
    g.fill();
  }
  g.lineWidth = 3.4;
  g.beginPath();
  g.arc(0, 15, 10, 0.4, Math.PI - 0.4);
  g.stroke();
  g.restore();
}

/** 0-1 arasında yumuşak gidiş */
export const ease = (k: number): number => {
  const x = Math.max(0, Math.min(1, k));
  return x * x * (3 - 2 * x);
};
/** `t` anında `from`dan `to`ya, `start` saniyesinde başlayıp `long` saniye süren gidiş */
export const go = (t: number, start: number, long: number, from: number, to: number): number => mix(from, to, ease((t - start) / long));
