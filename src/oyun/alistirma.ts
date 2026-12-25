import { VELMOR } from "../camera/isikli-el";
import { signOf, type Sign } from "./isaret";
import { between, clamp, leading, pick, Round, type Hand, type Input, type Random, type Skill, type Vec } from "./kit";
import { DEMO, go, hand as drawHand, handAt, type Shape } from "./ogret";
import { write } from "./resim";
import { t, translated } from "../i18n";

/** Görevin gördüğü: tek el (ya da fare) ve geçen süre */
interface Turn {
  hand: Hand;
  now: number;
  dt: number;
}
interface Task {
  id: string;
  /** Altta duran kısa söz */
  text: string;
  /** Biter bitmez `true` */
  step(turn: Turn): boolean;
  draw(g: CanvasRenderingContext2D): void;
  /** Köşedeki canlı çizim (480 × 270) */
  demo(g: CanvasRenderingContext2D, t: number): void;
}
interface Setup {
  random: Random;
  width: number;
}
type Maker = (s: Setup) => Task;

const near = (a: Vec, b: Vec, r: number) => Math.hypot(a.x - b.x, a.y - b.y) <= r;
/** Hedef, köşedeki çizimin ve üstteki puanın altına düşmez. */
const spot = ({ random, width }: Setup, from = 0.16, to = 0.84): Vec => ({ x: between(random, from, to) * width, y: between(random, 0.5, 0.74) });

function ball(g: CanvasRenderingContext2D, p: Vec, r: number, color: string, ring = false): void {
  g.beginPath();
  g.arc(p.x, p.y, r, 0, 7);
  if (ring) {
    g.lineWidth = 0.009;
    g.strokeStyle = color;
    g.fillStyle = "rgb(4 17 28 / 0.4)";
    g.fill();
    g.stroke();
    return;
  }
  g.fillStyle = color;
  g.fill();
  g.lineWidth = 0.006;
  g.strokeStyle = "rgb(4 17 28 / 0.7)";
  g.stroke();
}
function box(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, line: number): void {
  g.fillStyle = color;
  g.strokeStyle = "rgb(4 17 28 / 0.8)";
  g.lineWidth = line;
  g.beginPath();
  g.rect(x - r, y - r, r * 2, r * 2);
  g.fill();
  g.stroke();
  g.beginPath();
  g.moveTo(x - r, y);
  g.lineTo(x + r, y);
  g.stroke();
}
function mine(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  g.strokeStyle = "#ff5d6c";
  g.lineWidth = r * 0.24;
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    g.moveTo(x, y);
    g.lineTo(x + Math.cos((i * Math.PI) / 4) * r * 1.3, y + Math.sin((i * Math.PI) / 4) * r * 1.3);
  }
  g.stroke();
  g.fillStyle = "#333a4c";
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fill();
}
const disc = (g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) => {
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fill();
};

const click: Maker = (s) => {
  const p = spot(s);
  return {
    id: "tikla", text: t("Tıklayın: üstünde parmaklarınızı değdirin"),
    step: ({ hand }) => hand.pressed && near(hand, p, 0.12),
    draw: (g) => ball(g, p, 0.075, "#38bdf8"),
    demo(g, t) {
      const k = t % 1.8;
      if (k < 1.1) disc(g, 240, 104, 40, "#38bdf8");
      drawHand(g, 240, go(k, 0, 0.5, 150, 104), 90, k > 0.8 && k < 1.25 ? "pinch" : "open");
    },
  };
};

const twice: Maker = (s) => {
  const p = spot(s);
  let first = -Infinity;
  let clock = 0;
  return {
    id: "cift", text: t("Çift tıklayın: iki kez arka arkaya"),
    step({ hand, now }) {
      clock = now;
      if (!hand.pressed || !near(hand, p, 0.13)) return false;
      if (now - first < 750) return true;
      first = now;
      return false;
    },
    draw: (g) => box(g, p.x, p.y, 0.07, clock - first < 750 ? "#ffcf3f" : "#c98a4b", 0.007),
    demo(g, t) {
      const k = t % 2.2;
      const down = (k > 0.6 && k < 0.78) || (k > 0.96 && k < 1.14);
      if (k < 1.1) box(g, 240, 104, 40, k > 0.6 ? "#ffcf3f" : "#c98a4b", 4);
      drawHand(g, 240, 104, 90, down ? "pinch" : "open");
    },
  };
};

const right: Maker = (s) => {
  const p = spot(s);
  let held = 0;
  return {
    id: "sag", text: t("Sağ tıklayın: baş ve orta parmak, işaret dik"),
    step({ hand, dt }) {
      held = signOf(hand) === "sag" && near(hand, p, 0.17) ? held + dt : 0;
      return held > 0.06;
    },
    draw: (g) => mine(g, p.x, p.y, 0.055),
    demo(g, t) {
      const k = t % 1.8;
      if (k < 1) mine(g, 240, 92, 30);
      drawHand(g, 240, 92, 96, k > 0.7 && k < 1.3 ? "right" : "scissors");
    },
  };
};

const carry: Maker = (s) => {
  const flip = s.random() < 0.5;
  const ballAt = spot(s, flip ? 0.6 : 0.14, flip ? 0.86 : 0.4);
  const home = spot(s, flip ? 0.14 : 0.6, flip ? 0.4 : 0.86);
  let held = false;
  return {
    id: "tasi", text: t("Tutup yuvasına taşıyın, orada bırakın"),
    step({ hand }) {
      if (hand.pressed && near(hand, ballAt, 0.13)) held = true;
      if (held) Object.assign(ballAt, { x: hand.x, y: hand.y });
      if (!held || hand.down) return false;
      held = false;
      return near(ballAt, home, 0.12);
    },
    draw(g) {
      ball(g, home, 0.09, "#7deda0", true);
      ball(g, ballAt, 0.06, "#ffcf3f");
    },
    demo(g, t) {
      const k = t % 2.8;
      const x = go(k, 0.7, 1, 130, 350);
      disc(g, 350, 110, 44, "rgb(125 237 160 / 0.35)");
      disc(g, x, 110, 30, "#ffcf3f");
      drawHand(g, x, 110, 90, k > 0.45 && k < 1.95 ? "pinch" : "open");
    },
  };
};

/** Sapan: geriye çekilen top, çekildiği yönün tersine uçar. */
const PULL = 0.3;
const FORCE = 6.5;
const GRAVITY = 1.1;
const sling: Maker = ({ random, width }) => {
  const home = { x: width * 0.32, y: 0.62 };
  const target = { x: width * between(random, 0.62, 0.84), y: between(random, 0.48, 0.72) };
  let at: Vec = { ...home };
  let held = false;
  let fly: Vec | undefined;
  let past: (Vec & { now: number })[] = [];
  const speed = (p: Vec): Vec => ({ x: (home.x - p.x) * FORCE, y: (home.y - p.y) * FORCE });
  return {
    id: "sapan", text: t("Topu tutup geriye çekin, nişan alıp bırakın"),
    step({ hand, now, dt }) {
      if (fly) {
        const before = { ...at };
        fly.y += GRAVITY * dt;
        at = { x: at.x + fly.x * dt, y: at.y + fly.y * dt };
        if (near(at, target, 0.145) || near({ x: (at.x + before.x) / 2, y: (at.y + before.y) / 2 }, target, 0.145)) return true;
        if (at.y > 1.05 || at.x > width + 0.1 || at.x < -0.1) [at, fly] = [{ ...home }, undefined];
        return false;
      }
      if (hand.pressed && near(hand, at, 0.14)) [held, past] = [true, []];
      if (!held) return false;
      if (hand.down) {
        const [dx, dy] = [hand.x - home.x, hand.y - home.y];
        const k = Math.min(1, PULL / (Math.hypot(dx, dy) || 1));
        at = { x: home.x + dx * k, y: home.y + dy * k };
        past.push({ ...at, now });
        return false;
      }
      held = false;
      // Parmaklar ayrılırken el kayar; nişan, ayrılmanın başladığı andaki yerdir.
      at = { ...(past.findLast((p) => p.now <= now - hand.late) ?? at) };
      if (near(at, home, 0.05)) at = { ...home };
      else fly = speed(at);
      return false;
    },
    draw(g) {
      ball(g, target, 0.08, "#ff5d6c", true);
      ball(g, target, 0.035, "#ff5d6c");
      if (!fly) {
        g.strokeStyle = "rgb(255 255 255 / 0.8)";
        g.lineWidth = 0.008;
        g.beginPath();
        g.moveTo(home.x, home.y - 0.05);
        g.lineTo(at.x, at.y);
        g.lineTo(home.x, home.y + 0.05);
        g.stroke();
        const v = speed(at);
        g.fillStyle = "#ffffff";
        if (held) for (let t = 0.06; t < 0.9; t += 0.06) g.fillRect(at.x + v.x * t - 0.004, at.y + v.y * t + (GRAVITY * t * t) / 2 - 0.004, 0.008, 0.008);
      }
      ball(g, at, 0.045, "#ffcf3f");
    },
    demo(g, t) {
      const k = t % 2.8;
      const pull = go(k, 0.5, 0.8, 0, 1);
      const free = Math.max(0, k - 1.6);
      const [x, y] = [190 - pull * 90, 120 + pull * 36];
      disc(g, 400, 104, 26, "#ff5d6c");
      if (free < 0.42) disc(g, free ? x + free * 720 : x, free ? y - free * 124 : y, 20, "#ffcf3f");
      drawHand(g, x, y, 84, k > 0.35 && k < 1.6 ? "pinch" : "open");
    },
  };
};

const SIGNS: { sign: Sign; name: string; shape: Shape }[] = translated([
  { sign: "acik", name: "Açık el", shape: "open" }, { sign: "yumruk", name: "Yumruk", shape: "fist" }, { sign: "rock", name: "Rock", shape: "rock" },
  { sign: "telefon", name: "Telefon", shape: "call" }, { sign: "basparmak", name: "Başparmak yukarı", shape: "thumb" }, { sign: "tamam", name: "Tamam¦işaret", shape: "pinch" },
]);
const HOLD_S = 0.45;
const sign: Maker = ({ random, width }) => {
  const want = pick(random, SIGNS);
  let held = 0;
  return {
    id: "isaret", text: t`İşareti yapın: ${want.name}`,
    step({ hand, dt }) {
      held = clamp(held + (signOf(hand) === want.sign ? dt : -dt * 2), 0, HOLD_S);
      return held >= HOLD_S;
    },
    draw(g) {
      handAt(g, width / 2, 0.69, 0.24, want.shape, VELMOR);
      g.strokeStyle = "#7deda0";
      g.lineWidth = 0.014;
      g.beginPath();
      g.arc(width / 2, 0.53, 0.24, -Math.PI / 2, -Math.PI / 2 + (held / HOLD_S) * Math.PI * 2);
      g.stroke();
    },
    demo: (g, t) => handAt(g, 240, 205 + Math.sin(t * 3) * 6, 110, want.shape),
  };
};

const WAYS = translated([{ name: "sağa", x: 1, y: 0 }, { name: "sola¦yön", x: -1, y: 0 }, { name: "yukarı", x: 0, y: -1 }, { name: "aşağı", x: 0, y: 1 }]);
const swipe: Maker = ({ random, width }) => {
  const way = pick(random, WAYS);
  let path: (Vec & { now: number })[] = [];
  return {
    id: "savur", text: t`Açık elinizi hızlıca ${way.name} savurun`,
    step({ hand, now }) {
      if (hand.lost || hand.open.slice(1).filter(Boolean).length < 3) return (path = []), false;
      const p = hand.touch.at(-1)!;
      path = [...path.filter((q) => now - q.now < 320), { ...p, now }];
      return path.some((q) => {
        const along = (p.x - q.x) * way.x + (p.y - q.y) * way.y;
        return along > (way.x ? 0.34 : 0.26) && along > 2 * Math.abs((p.x - q.x) * way.y + (p.y - q.y) * way.x);
      });
    },
    draw(g) {
      g.save();
      g.translate(width / 2, 0.58);
      g.rotate(Math.atan2(way.y, way.x));
      g.fillStyle = "#38bdf8";
      g.strokeStyle = "rgb(4 17 28 / 0.7)";
      g.lineWidth = 0.008;
      g.beginPath();
      for (const [x, y] of [[-0.17, -0.035], [0.03, -0.035], [0.03, -0.1], [0.17, 0], [0.03, 0.1], [0.03, 0.035], [-0.17, 0.035]] as const) g.lineTo(x, y);
      g.closePath();
      g.fill();
      g.stroke();
      g.restore();
    },
    demo(g, t) {
      const k = go(t % 1.7, 0.5, 0.28, -1, 1) - go(t % 1.7, 1.2, 0.5, 0, 2);
      drawHand(g, 225 + way.x * k * 110, 96 + way.y * k * 46, 84, "open");
    },
  };
};

/** Velmor'da iki parmak sayfayı kaydırır, üç parmak sesi ayarlar. Burada yalnızca çubuk oynar. */
const level: Maker = ({ random, width }) => {
  const three = random() < 0.5;
  const goal = pick(random, [0.15, 0.85]);
  let value = 0.5;
  let held = 0;
  let good = 0;
  return {
    id: "yukselt", text: t`${three ? t("Üç¦parmak") : t("İki¦parmak")} parmağınızı açıp elinizi ${goal > 0.5 ? t("yükseltin") : t("alçaltın")}`,
    step({ hand, dt }) {
      // Parmak bir an yanlış okunursa çubuk durmaz.
      held = signOf(hand) === (three ? "uc" : "iki") ? 0.2 : held - dt;
      if (held > 0) value = clamp(value - hand.dy * 2.2);
      good = Math.abs(value - goal) < 0.09 ? good + dt : 0;
      return good > 0.35;
    },
    draw(g) {
      const [x, top, high] = [width / 2, 0.34, 0.46];
      const y = (v: number) => top + (1 - v) * high;
      g.fillStyle = "rgb(4 17 28 / 0.7)";
      g.fillRect(x - 0.05, top, 0.1, high);
      g.fillStyle = "rgb(125 237 160 / 0.55)";
      g.fillRect(x - 0.05, y(goal + 0.09), 0.1, high * 0.18);
      g.fillStyle = "#ffcf3f";
      g.fillRect(x - 0.075, y(value) - 0.01, 0.15, 0.02);
    },
    demo(g, t) {
      const k = go(t % 2.2, 0.5, 0.9, 1, -1) * (goal > 0.5 ? 1 : -1);
      drawHand(g, 235, 96 + k * 34, 92, three ? "three" : "scissors");
    },
  };
};

/** Kolaydan zora; oyun ilerledikçe yenileri açılır. Farede yalnızca `MOUSE` olanlar gelir. */
const MAKERS: Maker[] = [click, sign, carry, swipe, twice, sling, level, right];
const MOUSE: Maker[] = [click, carry, twice, sling];
/** Bu sürede yapılamayan görev atlanır. */
const MOST_S = 14;
const REST_S = 0.45;

/** Velmor'un el hareketlerini kısa görevlerle çalıştırır: her görevin nasıl yapıldığı köşede canlı çizilir. */
export class Alistirma extends Round {
  task?: Task | undefined;
  done = 0;
  skipped = 0;
  private maker?: Maker;
  private from = 0;
  private rest = 0.2;

  constructor(skill: Skill, random?: Random) {
    super(skill, 90, random);
    this.chainRest = Infinity;
  }

  protected play({ now, dt, hands, width }: Input): void {
    const hand = leading(hands);
    if (!this.task) {
      this.rest -= dt;
      if (this.rest > 0 || !hand) return;
      const list = hand.points.length ? MAKERS.slice(0, 3 + this.done + this.skipped) : MOUSE;
      this.maker = pick(this.random, list.filter((m) => m !== this.maker));
      this.task = this.maker({ random: this.random, width });
      this.from = this.time;
      return;
    }
    const took = this.time - this.from;
    if (hand && this.task.step({ hand, now, dt })) {
      this.done++;
      this.skill.hit(3);
      this.gain(Math.max(1, Math.round(6 - took)), { x: width / 2, y: 0.4 }, "#7deda0");
      this.sounds.push("star");
      this.effects.push({ kind: "burst", x: hand.x, y: hand.y, color: "#7deda0", power: 0.7 });
    } else if (took > MOST_S) {
      this.skipped++;
      this.skill.miss();
      this.chain = 0;
      this.sounds.push("undo");
    } else return;
    this.task = undefined;
    this.rest = REST_S;
  }

  draw(g: CanvasRenderingContext2D, { width }: Input): void {
    const { task } = this;
    if (!task) return;
    task.draw(g);
    write(g, task.text, width / 2, 0.92, 0.056, "#ffffff");
    const k = 0.3 / DEMO.h;
    g.save();
    g.translate(width - DEMO.w * k - 0.02, 0.09);
    g.fillStyle = "rgb(20 52 74 / 0.92)";
    g.fillRect(0, 0, DEMO.w * k, DEMO.h * k);
    g.beginPath();
    g.rect(0, 0, DEMO.w * k, DEMO.h * k);
    g.clip();
    g.scale(k, k);
    task.demo(g, this.time - this.from);
    g.restore();
  }
}
