import { between, mix, pick, Round, toSegment, type Hand, type Input, type Random, type Skill, type Vec } from "./kit";
import { sprite } from "./resim";
import { t } from "../i18n";

const FRUITS = {
  karpuz: { r: 0.092, juice: "#ff4d5e", points: 1 },
  portakal: { r: 0.07, juice: "#ffa62b", points: 1 },
  elma: { r: 0.068, juice: "#ffe9a8", points: 1 },
  kivi: { r: 0.058, juice: "#9bd84a", points: 2 },
  limon: { r: 0.056, juice: "#ffe14a", points: 2 },
} as const;
type Fruit = keyof typeof FRUITS;
const NAMES = Object.keys(FRUITS) as Fruit[];

interface Flying extends Vec {
  what: Fruit | "bomba";
  r: number;
  vx: number;
  vy: number;
  turn: number;
  spin: number;
}
interface Half extends Vec {
  what: Fruit;
  r: number;
  vx: number;
  vy: number;
  turn: number;
  spin: number;
  /** Kesik yüzün yönü ve hangi yarı olduğu */
  cut: number;
  side: 1 | -1;
}

/** Bundan yavaş el kesmez (saniyede pencere boyu): meyvenin önünde duran el bıçak değildir. */
const CUTS = 0.75;
/** El bir adımda en çok bu kadar yol almış sayılır. */
const LEAP = 0.6;
/** Aynı savuruşta kesilen meyveler (saniye) */
const SWIPE_S = 0.35;
const TRAIL_MS = 170;

/** Meyveler aşağıdan fırlar, hızlı el hareketiyle kesilir. Bombaya dokunulmaz; tek savuruşta kesilen çok meyve ek puandır. */
export class Meyve extends Round {
  fruits: Flying[] = [];
  halves: Half[] = [];
  cut = 0;
  missed = 0;
  private next = 0.3;
  private stunned = 0;
  private swipe = { at: -Infinity, count: 0 };
  private trails = new Map<number, (Vec & { at: number })[]>();
  private now = 0;

  constructor(skill: Skill, random?: Random) {
    super(skill, 75, random);
  }

  private get gravity(): number {
    return mix(0.95, 1.55, this.skill.level);
  }

  protected play({ now, dt, hands, width }: Input): void {
    this.now = now;
    const { gravity } = this;
    this.next -= dt;
    this.stunned = Math.max(0, this.stunned - dt);
    if (this.next <= 0 && this.left > 2) this.wave(width);
    for (const f of [...this.fruits, ...this.halves]) {
      f.vy += gravity * dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.turn += f.spin * dt;
    }
    this.halves = this.halves.filter((h) => h.y < 1.2);
    for (const hand of hands) this.follow(hand, now);
    for (const id of this.trails.keys()) if (!hands.some((h) => h.id === id)) this.trails.delete(id);
    if (!this.stunned) for (const hand of hands) this.slash(hand);
    if (this.swipe.count > 2 && this.time - this.swipe.at > SWIPE_S) {
      this.score += this.swipe.count;
      this.effects.push({ kind: "text", x: width / 2, y: 0.3, color: "#ffcf3f", text: t`${this.swipe.count} meyve birden!` });
      this.sounds.push("gold");
      this.swipe.count = 0;
    }
    this.fruits = this.fruits.filter((f) => {
      if (f.y < 1.15 || f.vy < 0) return true;
      if (f.what !== "bomba") {
        this.missed++;
        this.skill.miss();
      }
      return false;
    });
  }

  private wave(width: number): void {
    const { level } = this.skill;
    const most = level < 0.25 ? 1 : level < 0.55 ? 2 : 3;
    const count = 1 + Math.floor(this.random() * most);
    this.next = mix(1.5, 0.85, level) * between(this.random, 0.8, 1.2);
    for (let i = 0; i < count; i++) this.throw(pick(this.random, NAMES), width);
    if (this.random() < mix(0, 0.4, level)) this.throw("bomba", width);
    this.sounds.push("whoosh");
  }

  private throw(what: Flying["what"], width: number): void {
    const from = between(this.random, 0.2, 0.8) * width;
    // Tepe noktası elin rahat uzandığı yerdedir; oradan ekranın ortasına doğru düşer.
    const top = between(this.random, 0.2, 0.42);
    const vy = -Math.sqrt(2 * this.gravity * (1.1 - top));
    const air = (-2 * vy) / this.gravity;
    const to = from + (width / 2 - from) * between(this.random, 0, 1.2) + between(this.random, -0.15, 0.15);
    this.fruits.push({ what, x: from, y: 1.1, r: what === "bomba" ? 0.066 : FRUITS[what].r, vx: (to - from) / air, vy, turn: 0, spin: between(this.random, -2.5, 2.5) });
  }

  private follow(hand: Hand, now: number): void {
    const trail = (this.trails.get(hand.id) ?? []).filter((p) => now - p.at < TRAIL_MS);
    const far = Math.hypot(hand.dx, hand.dy) > LEAP;
    this.trails.set(hand.id, far ? [{ x: hand.x, y: hand.y, at: now }] : [...trail, { x: hand.x, y: hand.y, at: now }]);
  }

  private slash(hand: Hand): void {
    if (hand.lost || hand.speed < CUTS || Math.hypot(hand.dx, hand.dy) > LEAP) return;
    const from = { x: hand.x - hand.dx, y: hand.y - hand.dy };
    this.fruits = this.fruits.filter((f) => {
      if (f.y > 1.02 || toSegment(f, from, hand) > f.r * (f.what === "bomba" ? 0.75 : 1.1)) return true;
      if (f.what === "bomba") this.boom(f);
      else this.slice(f as Flying & { what: Fruit }, Math.atan2(hand.dy, hand.dx));
      return false;
    });
  }

  private boom(f: Flying): void {
    this.stunned = 0.6;
    this.skill.miss(2);
    this.lose(5, f);
    this.sounds.push("bad");
    this.effects.push({ kind: "burst", x: f.x, y: f.y, color: "#ff8a3d", power: 1 }, { kind: "ring", x: f.x, y: f.y, color: "#ff5d6c" });
  }

  private slice(f: Flying & { what: Fruit }, cut: number): void {
    const { juice, points } = FRUITS[f.what];
    this.cut++;
    this.swipe.count = this.time - this.swipe.at < SWIPE_S ? this.swipe.count + 1 : 1;
    this.swipe.at = this.time;
    this.skill.hit();
    this.gain(points, f);
    this.sounds.push("slice");
    this.effects.push({ kind: "juice", x: f.x, y: f.y, color: juice, power: 0.6 });
    const away = { x: -Math.sin(cut) * 0.16, y: Math.cos(cut) * 0.16 };
    for (const side of [1, -1] as const) {
      this.halves.push({ what: f.what, x: f.x, y: f.y, r: f.r, cut, side, turn: 0, spin: side * between(this.random, 0.8, 2.2), vx: f.vx + away.x * side, vy: Math.min(0.1, f.vy) + away.y * side });
    }
  }

  draw(g: CanvasRenderingContext2D): void {
    for (const h of this.halves) {
      g.save();
      g.translate(h.x, h.y);
      g.rotate(h.cut + h.turn + (h.side < 0 ? Math.PI : 0));
      g.drawImage(half(h.what), -h.r * 1.1, -h.r * 0.45, h.r * 2.2, h.r * 1.65);
      g.restore();
    }
    for (const f of this.fruits) {
      g.save();
      g.translate(f.x, f.y);
      g.rotate(f.turn);
      const r = f.r * 1.2;
      g.drawImage(f.what === "bomba" ? bomb() : whole(f.what), -r, -r, r * 2, r * 2);
      g.restore();
    }
    g.lineCap = "round";
    for (const trail of this.trails.values()) {
      for (let i = 1; i < trail.length; i++) {
        const [a, b] = [trail[i - 1]!, trail[i]!];
        const k = 1 - (this.now - b.at) / TRAIL_MS;
        g.strokeStyle = this.stunned ? `rgb(255 93 108 / ${(k * 0.7).toFixed(2)})` : `rgb(190 240 255 / ${(k * 0.9).toFixed(2)})`;
        g.lineWidth = 0.003 + 0.015 * k;
        g.beginPath();
        g.moveTo(a.x, a.y);
        g.lineTo(b.x, b.y);
        g.stroke();
      }
    }
  }
}

// ---- Resimler ----

const circle = (g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) => {
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fill();
};

const SKIN: Record<Fruit, string> = { karpuz: "#2f9e4f", portakal: "#ff9320", elma: "#e8384f", kivi: "#8a6a3c", limon: "#ffd92e" };

function shape(g: CanvasRenderingContext2D, what: Fruit): void {
  g.beginPath();
  if (what === "limon") {
    g.moveTo(-98, 0);
    g.bezierCurveTo(-70, -22, -60, -74, 0, -74);
    g.bezierCurveTo(60, -74, 70, -22, 98, 0);
    g.bezierCurveTo(70, 22, 60, 74, 0, 74);
    g.bezierCurveTo(-60, 74, -70, 22, -98, 0);
  } else if (what === "elma") {
    g.moveTo(0, -62);
    g.bezierCurveTo(40, -96, 96, -66, 90, -4);
    g.bezierCurveTo(86, 58, 44, 100, 0, 82);
    g.bezierCurveTo(-44, 100, -86, 58, -90, -4);
    g.bezierCurveTo(-96, -66, -40, -96, 0, -62);
  } else if (what === "kivi") g.ellipse(0, 0, 90, 76, 0, 0, 7);
  else g.arc(0, 0, 90, 0, 7);
}

export function whole(what: Fruit): HTMLCanvasElement {
  return sprite(`meyve-${what}`, 240, 240, (g) => {
    g.translate(120, 120);
    shape(g, what);
    g.fillStyle = SKIN[what];
    g.fill();
    g.save();
    g.clip();
    if (what === "karpuz") {
      g.strokeStyle = "#17622f";
      g.lineWidth = 13;
      for (const x of [-66, -34, 0, 34, 66]) {
        g.beginPath();
        g.moveTo(x * 0.35, -96);
        for (let y = -72; y <= 96; y += 24) g.lineTo(x * Math.sqrt(Math.max(0.12, 1 - (y / 96) ** 2)) * 1.1 + (y % 48 ? 6 : -6), y);
        g.stroke();
      }
    }
    if (what === "portakal") {
      g.fillStyle = "rgb(190 80 0 / 0.35)";
      for (let i = 0; i < 46; i++) g.fillRect(Math.cos(i * 2.4) * i * 1.9, Math.sin(i * 2.4) * i * 1.9, 4, 4);
    }
    const shade = g.createRadialGradient(-34, -40, 6, 0, 0, 112);
    shade.addColorStop(0, "rgb(255 255 255 / 0.55)");
    shade.addColorStop(0.35, "rgb(255 255 255 / 0.05)");
    shade.addColorStop(1, "rgb(20 0 20 / 0.38)");
    g.fillStyle = shade;
    g.fillRect(-120, -120, 240, 240);
    g.restore();
    if (what === "elma" || what === "portakal") {
      g.strokeStyle = "#6b4423";
      g.lineWidth = 8;
      g.lineCap = "round";
      g.beginPath();
      g.moveTo(0, what === "elma" ? -58 : -84);
      g.quadraticCurveTo(4, -86, 12, -104);
      g.stroke();
      g.fillStyle = "#58c25a";
      g.beginPath();
      g.ellipse(36, -96, 25, 11, -0.35, 0, 7);
      g.fill();
    }
  });
}

/** Kesilen meyvenin yarısı: düz kenarı üstte, içi görünür */
function half(what: Fruit): HTMLCanvasElement {
  return sprite(`yarim-${what}`, 240, 180, (g) => {
    g.translate(120, 49);
    g.save();
    g.beginPath();
    g.rect(-120, 0, 240, 131);
    g.clip();
    shape(g, what);
    g.fillStyle = SKIN[what];
    g.fill();
    g.clip();
    const shade = g.createLinearGradient(0, 0, 0, 96);
    shade.addColorStop(0, "rgb(255 255 255 / 0.15)");
    shade.addColorStop(1, "rgb(20 0 20 / 0.4)");
    g.fillStyle = shade;
    g.fillRect(-120, 0, 240, 131);
    g.restore();
    // Kesik yüz, biraz yukarıdan bakılan bir elips gibi görünür.
    const face = (rx: number, ry: number, color: string) => {
      g.fillStyle = color;
      g.beginPath();
      g.ellipse(0, 0, rx, ry, 0, 0, 7);
      g.fill();
    };
    if (what === "karpuz") {
      face(90, 34, "#2f9e4f");
      face(83, 30, "#eafbd8");
      face(76, 26, "#ff4d5e");
      for (let i = 0; i < 9; i++) circle(g, Math.cos(i * 0.7) * 46, Math.sin(i * 0.7) * 15, 4, "#2b1216");
    } else if (what === "portakal" || what === "limon") {
      const [pith, flesh] = what === "limon" ? ["#fff7c2", "#ffe14a"] : ["#ffe6bd", "#ffa62b"];
      face(what === "limon" ? 94 : 90, 34, SKIN[what]);
      face(83, 30, pith);
      face(76, 26, flesh);
      g.strokeStyle = pith;
      g.lineWidth = 4;
      for (let i = 0; i < 8; i++) {
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(Math.cos((i * Math.PI) / 4) * 78, Math.sin((i * Math.PI) / 4) * 27);
        g.stroke();
      }
    } else if (what === "kivi") {
      face(90, 34, "#8a6a3c");
      face(82, 30, "#9bd84a");
      face(28, 10, "#f4fbd7");
      for (let i = 0; i < 16; i++) circle(g, Math.cos(i * 0.393) * 42, Math.sin(i * 0.393) * 15, 3.4, "#23310c");
    } else {
      face(90, 34, "#e8384f");
      face(84, 30, "#fff4cf");
      for (const x of [-13, 13]) {
        g.fillStyle = "#6b4423";
        g.beginPath();
        g.ellipse(x, 0, 9, 5, 0, 0, 7);
        g.fill();
      }
    }
  });
}

function bomb(): HTMLCanvasElement {
  return sprite("bomba", 240, 240, (g) => {
    g.translate(120, 126);
    g.strokeStyle = "#d9b27c";
    g.lineWidth = 9;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(28, -78);
    g.quadraticCurveTo(44, -112, 74, -100);
    g.stroke();
    circle(g, 78, -99, 19, "rgb(255 138 61 / 0.55)");
    circle(g, 78, -99, 10, "#fff3a8");
    g.fillStyle = "#4b5366";
    g.save();
    g.rotate(0.35);
    g.fillRect(-19, -97, 38, 26);
    g.restore();
    const body = g.createRadialGradient(-28, -32, 6, 0, 0, 92);
    body.addColorStop(0, "#808aa2");
    body.addColorStop(0.4, "#30374a");
    body.addColorStop(1, "#0e121c");
    g.fillStyle = body;
    g.beginPath();
    g.arc(0, 0, 84, 0, 7);
    g.fill();
    g.strokeStyle = "#ff5d6c";
    g.lineWidth = 6;
    g.stroke();
    // Kuru kafa yerine herkesin anladığı çarpı
    g.lineWidth = 14;
    g.beginPath();
    g.moveTo(-26, -26);
    g.lineTo(26, 26);
    g.moveTo(26, -26);
    g.lineTo(-26, 26);
    g.stroke();
  });
}
