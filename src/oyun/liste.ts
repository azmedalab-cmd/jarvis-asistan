import type { StageWants } from "../camera/stage";
import { Alistirma } from "./alistirma";
import { Balon, star } from "./balon";
import { Kacinma } from "./kacinma";
import type { Round, Skill } from "./kit";
import { Meyve, whole } from "./meyve";
import { DEMO, go, hand, handAt, person } from "./ogret";
import { Ritim } from "./ritim";
import { TasKagitMakas } from "./tkm";

export interface Game {
  id: string;
  name: string;
  /** Tanıtımda çizimin altında duran tek cümle */
  line: string;
  /**
   * Yalnızca gereken model çalışır; ekran kartı zayıftır. Eller hep ikidir: tek el istenince kamera kucakta duran ele
   * takılıp kaldırılanı görmeyebiliyor (gerçek denemede oldu).
   */
  wants: StageWants;
  make(skill: Skill): Round;
  /** Ne yapılacağını gösteren canlı çizim (`ogret.ts`) */
  demo(g: CanvasRenderingContext2D, t: number): void;
  /** Seçim ekranındaki durağan resmin anı (saniye) */
  still: number;
}

const disc = (g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) => {
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fill();
};

function balloon(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string): void {
  g.strokeStyle = "rgb(255 255 255 / 0.7)";
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(x, y + r);
  g.quadraticCurveTo(x + 9, y + r * 1.6, x, y + r * 2.1);
  g.stroke();
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, r * 0.88, r, 0, 0, 7);
  g.fill();
  g.fillStyle = "rgb(255 255 255 / 0.7)";
  g.beginPath();
  g.ellipse(x - r * 0.36, y - r * 0.45, r * 0.13, r * 0.24, 0.6, 0, 7);
  g.fill();
}

function burst(g: CanvasRenderingContext2D, x: number, y: number, k: number, color: string): void {
  if (k <= 0 || k >= 1) return;
  g.globalAlpha = 1 - k;
  for (let i = 0; i < 10; i++) disc(g, x + Math.cos(i * 0.628) * k * 62, y + Math.sin(i * 0.628) * k * 62, 6 * (1 - k) + 1, i % 3 ? color : "#fff");
  g.globalAlpha = 1;
}

export const GAMES: Game[] = [
  {
    id: "balon", name: "Balon patlatma", line: "Elinizle balonlara dokunun. Dikenlilere dokunmayın.", still: 0.75,
    wants: { hands: 2 },
    make: (skill) => new Balon(skill),
    demo(g, time) {
      const t = time % 3.2;
      balloon(g, 380, 230 - t * 34, 32, "#38bdf8");
      if (t < 1.15) balloon(g, 236, 186 - t * 60, 38, "#ff5d6c");
      burst(g, 236, 116, (t - 1.15) / 0.6, "#ff5d6c");
      if (t < 2.45) balloon(g, 118, 252 - t * 56, 34, "#ffd93d");
      burst(g, 118, 115, (t - 2.45) / 0.6, "#ffd93d");
      const x = t < 1.6 ? go(t, 0.5, 0.65, 330, 238) : go(t, 1.7, 0.75, 238, 122);
      hand(g, x, go(t, 0.5, 0.65, 190, 122), 74, "open", -0.12);
    },
  },
  {
    id: "meyve", name: "Meyve kesme", line: "Parmağınızla hızlıca kesip geçin. Bombaya dokunmayın.", still: 0.95,
    wants: { hands: 2 },
    make: (skill) => new Meyve(skill),
    demo(g, time) {
      const t = time % 2.8;
      const cut = t > 1.05;
      const y = 270 - 190 * Math.sin(Math.min(1, t / 2.2) * Math.PI);
      const apart = cut ? (t - 1.05) * 90 : 0;
      for (const s of cut ? [-1, 1] : [0]) {
        g.save();
        g.translate(240, y);
        if (s) {
          g.translate(s * apart * 0.35, s * apart);
          g.rotate(-0.42 + s * apart * 0.006);
          g.beginPath();
          g.rect(-70, s > 0 ? 0 : -70, 140, 70);
          g.clip();
        } else g.rotate(t * 1.2);
        g.drawImage(whole("karpuz"), -64, -64, 128, 128);
        g.restore();
      }
      burst(g, 240, 96, (t - 1.05) / 0.6, "#ff4d5e");
      const k = go(t, 0.85, 0.35, 0, 1);
      const [x0, y0, x1, y1] = [112, 158, 372, 42];
      if (k > 0 && t < 1.45) {
        g.strokeStyle = `rgb(190 240 255 / ${Math.min(1, (1.45 - t) * 4).toFixed(2)})`;
        g.lineWidth = 7;
        g.lineCap = "round";
        g.beginPath();
        g.moveTo(x0, y0);
        g.lineTo(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k);
        g.stroke();
      }
      hand(g, x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, 66, "point", 0.25);
    },
  },
  {
    id: "kacinma", name: "Kaçınma", line: "Taşlardan yana kaçın, ışın gelince eğilin. Yıldızları başınızla toplayın.", still: 0.7,
    wants: { body: true },
    make: (skill) => new Kacinma(skill),
    demo(g, time) {
      const t = time % 5;
      const x = t < 2.4 ? go(t, 0.35, 0.6, 190, 300) : go(t, 4.3, 0.6, 300, 190);
      const down = t < 3.6 ? go(t, 2.75, 0.4, 0, 1) : go(t, 3.75, 0.4, 1, 0);
      if (t < 2) {
        const y = t * 175;
        g.save();
        g.translate(190, y);
        g.rotate(t * 2);
        disc(g, 0, 0, 27, "#94673f");
        disc(g, -7, -8, 9, "#c9a27a");
        disc(g, 9, 8, 6, "#5d3b22");
        g.restore();
      }
      if (t > 0.6 && t < 1.5) {
        star(g, 300, -20 + (t - 0.6) * 150, 21, 9);
        g.fillStyle = "#ffcf3f";
        g.fill();
      }
      person(g, x, 128, down, t < 1 ? go(t, 0.35, 0.3, 0, 1) - go(t, 0.65, 0.3, 0, 1) : 0);
      if (t > 2.3 && t < 3.8) {
        const on = t > 3.1;
        g.fillStyle = on ? "#ff5d6c" : `rgb(255 93 108 / ${(0.2 + 0.2 * Math.sin(t * 20)).toFixed(2)})`;
        g.fillRect(0, 98, DEMO.w, 34);
        if (on) {
          g.fillStyle = "#fff1ee";
          g.fillRect(0, 111, DEMO.w, 9);
        }
      }
    },
  },
  {
    id: "ritim", name: "Ritim", line: "Halka daireye oturduğu anda daireye dokunun.", still: 0.62,
    wants: { hands: 2 },
    make: (skill) => new Ritim(skill),
    demo(g, time) {
      const t = time % 2.4;
      for (const [x, y, at, color] of [[150, 120, 0.9, "#38bdf8"], [330, 120, 1.9, "#ff9f43"]] as const) {
        const left = at - t;
        burst(g, x, y, -left / 0.5, color);
        if (left < 0 || left > 1.2) continue;
        disc(g, x, y, 40, "rgb(4 17 28 / 0.55)");
        disc(g, x, y, 40 * (1 - left / 1.2) * 0.85, color);
        g.strokeStyle = "#fff";
        g.lineWidth = 4;
        g.beginPath();
        g.arc(x, y, 40 + left * 46, 0, 7);
        g.stroke();
      }
      hand(g, 150, go(t, 0.6, 0.3, 196, 120) + go(t, 1.2, 0.4, 0, 76), 70, "open", -0.1);
      hand(g, 330, go(t, 1.6, 0.3, 196, 120) + go(t, 2.1, 0.3, 0, 76), 70, "open", 0.1);
    },
  },
  {
    id: "tkm", name: "Taş kağıt makas", line: "Jarvis’e karşı on el. “Gösterin” yazınca elinizi gösterin.", still: 2.1,
    wants: { hands: 2 },
    make: (skill) => new TasKagitMakas(skill),
    demo(g, time) {
      const t = time % 3.4;
      const up = t < 1.5 ? Math.abs(Math.sin((t / 0.5) * Math.PI)) * 26 : 0;
      handAt(g, 140, 205 - up, 100, t < 1.5 ? "fist" : "scissors");
      handAt(g, 350, 205 - up, 100, t < 1.5 ? "fist" : "open", "#a9e6fb");
    },
  },
  {
    id: "alistirma", name: "El alıştırması", line: "Köşedeki eli taklit edin; Jarvis’in el hareketlerini öğrenin.", still: 0.9,
    wants: { hands: 2 },
    make: (skill) => new Alistirma(skill),
    demo(g, time) {
      const t = time % 4.8;
      const shape = (["pinch", "scissors", "rock", "thumb"] as const)[Math.floor(t / 1.2)]!;
      handAt(g, 130, 205, 100, shape, "#a9e6fb");
      handAt(g, 350, 205, 100, t % 1.2 < 0.45 ? "open" : shape);
      if (t % 1.2 > 0.6) burst(g, 350, 60, (t % 1.2 - 0.6) / 0.6, "#7deda0");
    },
  },
];

/** Boyamanın çizimi: parmaklar birleşince çizer, ayrılınca kalem kalkar. */
export function paintDemo(g: CanvasRenderingContext2D, time: number): void {
  const t = time % 4.4;
  const at = (k: number) => ({ x: 90 + k * 290, y: 120 - Math.sin(k * Math.PI * 2) * 48 });
  const k = go(t, 0.7, 2, 0, 1);
  g.strokeStyle = "#ff7fbf";
  g.lineWidth = 15;
  g.lineCap = g.lineJoin = "round";
  if (k > 0) {
    g.beginPath();
    for (let i = 0; i <= 40 * k; i++) g.lineTo(at(i / 40).x, at(i / 40).y);
    g.lineTo(at(k).x, at(k).y);
    g.stroke();
  }
  const lift = go(t, 3, 0.5, 0, 1) - go(t, 3.9, 0.5, 0, 1);
  const p = t > 3.9 ? at(1 - go(t, 3.9, 0.5, 0, 1)) : at(k);
  hand(g, p.x, p.y - lift * 26, 76, t > 0.5 && t < 2.85 ? "pinch" : "open", 0.1);
}
