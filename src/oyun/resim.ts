import { clamp, type Effect, type Vec } from "./kit";

/** Hazır resimler: her şey bir kez çizilir, sonra yalnızca basılır. Ekran kapanınca bellekten çıkarlar (`dropSprites`). */
const sprites = new Map<string, HTMLCanvasElement>();

export function sprite(key: string, width: number, height: number, draw: (g: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  let canvas = sprites.get(key);
  if (!canvas) {
    canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    draw(canvas.getContext("2d")!);
    sprites.set(key, canvas);
  }
  return canvas;
}

export function dropSprites(): void {
  // Boyu sıfırlanan tuval ekran kartındaki belleğini hemen bırakır.
  for (const canvas of sprites.values()) canvas.width = canvas.height = 0;
  sprites.clear();
}

/** Yazı her zaman gerçek pikselle çizilir: pencere boyunun yüzde beşi gibi küçük yazı tipi boylarını tarayıcı yuvarlar. */
export function write(g: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: string, scale = 1): void {
  g.save();
  g.translate(x, y);
  g.scale((size / 100) * scale, (size / 100) * scale);
  g.font = "600 100px Bahnschrift, 'Segoe UI', sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineJoin = "round";
  g.lineWidth = 16;
  g.strokeStyle = "rgb(4 12 20 / 0.75)";
  g.strokeText(text, 0, 0);
  g.fillStyle = color;
  g.fillText(text, 0, 0);
  g.restore();
}

interface Spark extends Vec {
  vx: number;
  vy: number;
  r: number;
  life: number;
  /** Ömrü (saniye) */
  long: number;
  color: string;
}
interface Flying extends Vec {
  text: string;
  color: string;
  life: number;
}

const MOST = 90;

/** Patlama, meyve suyu ve uçuşan puanlar */
export class Effects {
  private sparks: Spark[] = [];
  private words: Flying[] = [];
  private rings: (Vec & { color: string; life: number })[] = [];

  get busy(): boolean {
    return this.sparks.length + this.words.length + this.rings.length > 0;
  }

  clear(): void {
    this.sparks = [];
    this.words = [];
    this.rings = [];
  }

  add(list: Effect[]): void {
    for (const e of list) {
      if (e.kind === "text") {
        // Aynı yere düşen puanlar üst üste yazılmasın.
        const near = this.words.filter((w) => w.life > 0.7 && Math.hypot(w.x - e.x, w.y - e.y) < 0.06).length;
        this.words.push({ x: e.x, y: e.y - near * 0.055, text: e.text ?? "", color: e.color, life: 1 });
        continue;
      }
      if (e.kind === "ring") {
        this.rings.push({ x: e.x, y: e.y, color: e.color, life: 1 });
        continue;
      }
      const power = e.power ?? 0.5;
      const count = Math.round(8 + power * 12);
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = (0.12 + Math.random() * 0.5) * (0.5 + power);
        this.sparks.push({ x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.12, r: (e.kind === "juice" ? 0.005 : 0.004) + Math.random() * 0.007, life: 1, long: 0.45 + Math.random() * 0.4, color: i % 4 ? e.color : "#ffffff" });
      }
    }
    if (this.sparks.length > MOST) this.sparks.splice(0, this.sparks.length - MOST);
  }

  draw(g: CanvasRenderingContext2D, dt: number): void {
    for (const s of this.sparks) {
      s.life -= dt / s.long;
      s.vy += 1.1 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      g.fillStyle = s.color;
      const r = s.r * clamp(s.life * 1.6);
      if (r > 0) g.fillRect(s.x - r, s.y - r, r * 2, r * 2);
    }
    this.sparks = this.sparks.filter((s) => s.life > 0);
    for (const r of this.rings) {
      r.life -= dt / 0.4;
      if (r.life <= 0) continue;
      g.globalAlpha = r.life;
      g.strokeStyle = r.color;
      g.lineWidth = 0.008;
      g.beginPath();
      g.arc(r.x, r.y, 0.03 + (1 - r.life) * 0.08, 0, 7);
      g.stroke();
    }
    this.rings = this.rings.filter((r) => r.life > 0);
    for (const w of this.words) {
      w.life -= dt / 0.9;
      g.globalAlpha = clamp(w.life * 2);
      write(g, w.text, w.x, w.y - 0.05 - (1 - w.life) * 0.07, 0.052, w.color, 0.8 + 0.2 * clamp((1 - w.life) * 8));
    }
    this.words = this.words.filter((w) => w.life > 0);
    g.globalAlpha = 1;
  }
}

/** Parmak ucundaki halka: açıkken ince, tutarken dolu */
export function cursor(g: CanvasRenderingContext2D, p: Vec, down: boolean, color = "#6fd8f7", r = 0.016): void {
  g.lineWidth = 0.0075;
  g.strokeStyle = "rgb(4 12 20 / 0.65)";
  g.beginPath();
  g.arc(p.x, p.y, r, 0, 7);
  g.stroke();
  g.lineWidth = 0.004;
  g.strokeStyle = "#ffffff";
  g.stroke();
  if (!down) return;
  g.fillStyle = color;
  g.beginPath();
  g.arc(p.x, p.y, r * 0.72, 0, 7);
  g.fill();
}
