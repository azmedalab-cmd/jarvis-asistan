import { between, mix, pick, Round, touches, type Input, type Random, type Skill } from "./kit";
import { sprite } from "./resim";

type Kind = "plain" | "gold" | "spiky";
interface Balloon {
  kind: Kind;
  x: number;
  y: number;
  r: number;
  color: string;
  /** Yukarı çıkış hızı (saniyede pencere boyu) ve sallanışı */
  up: number;
  sway: number;
  phase: number;
  /** Ekranda göründüğü andan beri (saniye) */
  age: number;
}

const COLORS = ["#ff5d6c", "#ff9f43", "#ffd93d", "#4cd97b", "#38bdf8", "#8b7bff", "#ff7ac6"];
const GOLD = "#ffcf3f";
/** Dikenliye yalnızca iyice girince dokunulmuş sayılır; yanından geçen el cezalandırılmasın. */
const SPIKY_TOUCH = 0.72;
/** Dikenliden sonra bu kadar süre (saniye) yenisi can yakmaz. */
const SAFE_S = 0.8;

/** Balonlar aşağıdan yükselir, elle dokununca patlar. Altın balon beş puandır, dikenlilere dokunulmaz. */
export class Balon extends Round {
  balloons: Balloon[] = [];
  private next = 0;
  private hurtAt = -Infinity;
  popped = 0;
  missed = 0;

  constructor(skill: Skill, random?: Random) {
    super(skill, 75, random);
  }

  protected play({ dt, hands, width }: Input): void {
    const { level } = this.skill;
    this.next -= dt;
    // Son saniyede çıkan balona yetişilmez.
    if (this.next <= 0 && this.left > 1.5) {
      this.next = mix(1.15, 0.42, level) * between(this.random, 0.7, 1.3);
      this.balloons.push(this.fresh(width));
    }
    for (const b of this.balloons) {
      b.age += dt;
      b.y -= b.up * dt;
      b.x += Math.cos(b.phase + b.age * 1.7) * b.sway * dt;
    }
    this.balloons = this.balloons.filter((b) => {
      if (b.y < -b.r * 1.3) {
        if (b.kind === "plain") {
          this.missed++;
          this.skill.miss();
        }
        return false;
      }
      if (!hands.some((h) => !h.lost && touches(h, b, b.r * (b.kind === "spiky" ? SPIKY_TOUCH : 1.1)))) return true;
      return this.touch(b);
    });
  }

  /** Dokunulan balon kalıyorsa `true` */
  private touch(b: Balloon): boolean {
    if (b.kind === "spiky") {
      if (this.time - this.hurtAt < SAFE_S) return true;
      this.hurtAt = this.time;
      this.skill.miss(2);
      this.lose(5, b);
      this.sounds.push("bad");
      this.effects.push({ kind: "burst", x: b.x, y: b.y, color: "#ff5d6c", power: 0.6 });
      return false;
    }
    this.popped++;
    this.skill.hit();
    this.gain(b.kind === "gold" ? 5 : 1, b, b.kind === "gold" ? GOLD : "#ffffff");
    this.sounds.push(b.kind === "gold" ? "gold" : "pop");
    this.effects.push({ kind: "burst", x: b.x, y: b.y, color: b.color, power: b.kind === "gold" ? 1 : 0.55 });
    return false;
  }

  private fresh(width: number): Balloon {
    const { level } = this.skill;
    const chance = this.random();
    const spiky = mix(0, 0.24, level);
    const kind: Kind = chance < spiky ? "spiky" : chance > 0.93 ? "gold" : "plain";
    const r = mix(0.088, 0.058, level) * between(this.random, 0.9, 1.12) * (kind === "gold" ? 0.85 : 1);
    // Üst üste binen balonlar ayrı ayrı patlatılamaz: son çıkanlardan uzak bir yer aranır.
    let x = 0;
    for (let i = 0; i < 6; i++) {
      x = between(this.random, 0.1, 0.9) * width;
      if (!this.balloons.some((b) => b.y > 0.75 && Math.abs(b.x - x) < b.r + r)) break;
    }
    return {
      kind, x, y: 1 + r * 1.2, r,
      color: kind === "gold" ? GOLD : kind === "spiky" ? "#3b4252" : pick(this.random, COLORS),
      up: mix(0.17, 0.44, level) * between(this.random, 0.85, 1.2) * (kind === "gold" ? 1.25 : 1),
      sway: between(this.random, 0.02, 0.07), phase: between(this.random, 0, 6.28), age: 0,
    };
  }

  draw(g: CanvasRenderingContext2D): void {
    for (const b of this.balloons) {
      if (b.kind === "spiky") {
        g.save();
        g.translate(b.x, b.y);
        g.rotate(b.age * 0.8);
        g.drawImage(spiky(), -b.r * 1.3, -b.r * 1.3, b.r * 2.6, b.r * 2.6);
        g.restore();
      } else {
        // Balonun resmi ipiyle birlikte eninin iki katı boydadır.
        const w = b.r * 2.2;
        g.save();
        g.translate(b.x, b.y);
        g.rotate(Math.cos(b.phase + b.age * 1.7) * 0.09);
        g.drawImage(balloon(b.color, b.kind === "gold"), -w / 2, -b.r * 1.2, w, w * 2);
        g.restore();
      }
    }
  }
}

function balloon(color: string, gold: boolean): HTMLCanvasElement {
  return sprite(`balon${color}${gold}`, 200, 400, (g) => {
    g.translate(100, 109);
    g.strokeStyle = "rgb(255 255 255 / 0.75)";
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(0, 104);
    g.bezierCurveTo(26, 150, -26, 200, 4, 270);
    g.stroke();
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(-12, 114);
    g.lineTo(0, 94);
    g.lineTo(12, 114);
    g.closePath();
    g.fill();
    g.beginPath();
    g.moveTo(0, 100);
    g.bezierCurveTo(-60, 74, -90, 24, -90, -14);
    g.bezierCurveTo(-90, -66, -50, -100, 0, -100);
    g.bezierCurveTo(50, -100, 90, -66, 90, -14);
    g.bezierCurveTo(90, 24, 60, 74, 0, 100);
    g.fill();
    // Işık soldan ve üstten gelir; altı koyulaşır.
    const shade = g.createRadialGradient(-34, -48, 8, 0, 0, 128);
    shade.addColorStop(0, "rgb(255 255 255 / 0.6)");
    shade.addColorStop(0.35, "rgb(255 255 255 / 0.08)");
    shade.addColorStop(1, "rgb(0 0 30 / 0.36)");
    g.fillStyle = shade;
    g.fill();
    g.fillStyle = "rgb(255 255 255 / 0.8)";
    g.beginPath();
    g.ellipse(-40, -52, 11, 21, 0.62, 0, 7);
    g.fill();
    if (!gold) return;
    g.fillStyle = "#fff7d1";
    star(g, 0, -4, 40, 17);
    g.fill();
  });
}

export function star(g: CanvasRenderingContext2D, x: number, y: number, out: number, inner: number): void {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const r = i % 2 ? inner : out;
    g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  g.closePath();
}

function spiky(): HTMLCanvasElement {
  return sprite("dikenli", 200, 200, (g) => {
    g.translate(100, 100);
    g.fillStyle = "#ff5d6c";
    for (let i = 0; i < 12; i++) {
      g.rotate(Math.PI / 6);
      g.beginPath();
      g.moveTo(-13, -62);
      g.lineTo(0, -98);
      g.lineTo(13, -62);
      g.closePath();
      g.fill();
    }
    const body = g.createRadialGradient(-22, -26, 6, 0, 0, 74);
    body.addColorStop(0, "#737d95");
    body.addColorStop(0.5, "#333a4c");
    body.addColorStop(1, "#141824");
    g.fillStyle = body;
    g.beginPath();
    g.arc(0, 0, 70, 0, 7);
    g.fill();
    g.strokeStyle = "#ff5d6c";
    g.lineWidth = 11;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(-23, -23);
    g.lineTo(23, 23);
    g.moveTo(23, -23);
    g.lineTo(-23, 23);
    g.stroke();
  });
}
