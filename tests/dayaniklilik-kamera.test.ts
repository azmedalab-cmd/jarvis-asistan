import { describe, expect, it } from "vitest";
import { Hands, type HandEvent, type Point } from "../src/camera/hands";
import { StudioHands } from "../src/camera/studio";
import { handSeen, Shelf, Steps, type Move } from "../src/telefon/gezinme";
import samples from "./hands.fixture.json";

/**
 * Aynı hareketler binlerce farklı el, uzaklık, açı, hız, kare hızı ve okuma gürültüsüyle: her deneme kendi numarasından
 * üretilir, bozulan deneme aynısıyla yinelenir. `DENEME=2000 npx vitest run tests/dayaniklilik-kamera.test.ts` uzun sınamadır.
 * Eller çizilmiştir (MediaPipe'ın gerçek çıktısından); gerçek kameranın yerini tutmaz.
 */
const TRIES = Number(process.env.DENEME) || 150;
/** Uzun sınama aynı anda birkaç parçada koşsun: ilk denemenin numarası */
const FIRST = Number(process.env.ILK) || 1;

function dice(seed: number) {
  let a = (seed * 2654435761) >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
  return { next, in: (from: number, to: number) => from + (to - from) * next(), int: (from: number, to: number) => from + Math.floor(next() * (to - from + 1)), one: <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)]!, odds: (p: number) => next() < p };
}
type Dice = ReturnType<typeof dice>;
type Shape = "point" | "pinch" | "right" | "scroll" | "volume" | "palm" | "rest" | "ok" | "rock" | "call" | "thumb";

/** Bilek 0'da, boy 1 iken duruşların noktaları (y yukarı eksi) */
const SHAPES = Object.fromEntries(samples.filter((s) => s.view === "{}").map((s) => {
  const p = Array.from({ length: 21 }, (_, i) => [(s.points[i * 3]! / 1000) * (4 / 3), s.points[i * 3 + 1]! / 1000, (s.points[i * 3 + 2]! / 1000) * (4 / 3)] as const);
  const size = Math.hypot(p[9]![0] - p[0]![0], p[9]![1] - p[0]![1]);
  return [s.pose, p.map((q) => [(q[0] - p[9]![0]) / size, (q[1] - p[9]![1]) / size, (q[2] - p[9]![2]) / size] as const)];
})) as Record<Shape, (readonly [number, number, number])[]>;

/** Bir kullanıcı: elinin boyu, eğikliği, hangi eli olduğu, kamerasının hızı ve gürültüsü */
class Person {
  at = 1000;
  /** Orta parmağın kökü, aynasız görüntüde */
  x: number;
  y: number;
  size: number;
  readonly tilt: number;
  readonly mirror: number;
  readonly fps: number;
  readonly noise: number;
  shape: Shape = "point";
  private from: Shape = "point";
  private turn = 1;

  constructor(readonly d: Dice, readonly aspect: number, near: [number, number] = [0.12, 0.26]) {
    this.size = d.in(...near);
    this.tilt = d.in(-0.2, 0.2);
    this.mirror = d.odds(0.5) ? -1 : 1;
    this.fps = d.in(14, 30);
    this.noise = d.in(0.004, 0.018);
    this.x = d.in(0.42, 0.58);
    this.y = d.in(0.42, 0.55);
  }
  /** Duruş değişimi birkaç kare sürer. */
  change(to: Shape): void {
    if (to === this.shape) return;
    this.from = this.shape;
    this.shape = to;
    this.turn = 0;
  }
  points(): Point[] {
    const [a, b] = [SHAPES[this.from], SHAPES[this.shape]];
    const [c, s] = [Math.cos(this.tilt), Math.sin(this.tilt)];
    return b.map((q, i) => {
      const mix = (k: 0 | 1 | 2) => a[i]![k] + (q[k] - a[i]![k]) * this.turn + (this.d.next() - 0.5) * 2 * this.noise;
      const [x, y] = [mix(0) * this.mirror, mix(1)];
      return { x: this.x + ((x * c - y * s) * this.size) / this.aspect, y: this.y + (x * s + y * c) * this.size, z: (mix(2) * this.size) / this.aspect };
    });
  }
  /** Bir sonraki kareye geçer; süreler gerçek kameradaki gibi oynar. */
  tick(): number {
    const step = (1000 / this.fps) * this.d.in(0.85, 1.15);
    this.at += step;
    this.turn = Math.min(1, this.turn + step / 110);
    return step;
  }
}

/** Kaç denemede ne bozuldu; ilk birkaçının numarası yazılır. */
function run(name: string, tries: number, one: (d: Dice, seed: number) => string | undefined): void {
  it(`${name} (${tries})`, () => {
    const bad: string[] = [];
    for (let seed = FIRST; seed < FIRST + tries; seed++) {
      let why: string | undefined;
      try {
        why = one(dice(seed), seed);
      } catch (e) {
        why = `hata: ${e instanceof Error ? e.message : String(e)}`;
      }
      if (why) bad.push(`#${seed} ${why}`);
    }
    expect(bad.length, bad.slice(0, 12).join("\n")).toBe(0);
  }, 300_000);
}

class Desk {
  hands = new Hands();
  events: HandEvent[] = [];
  me: Person;
  constructor(readonly d: Dice, start: Shape = "point") {
    this.me = new Person(d, 4 / 3);
    this.me.shape = start;
    this.me["from"] = start;
  }
  hold(ms: number, move: (part: number) => void = () => {}, seen: () => boolean = () => true): HandEvent[] {
    const from = this.events.length;
    const start = this.me.at;
    while (this.me.at < start + ms) {
      this.me.tick();
      move(Math.min(1, (this.me.at - start) / ms));
      const r = this.hands.update({ hands: seen() ? [this.me.points()] : [], aspect: this.me.aspect, at: this.me.at, quiet: 60_000, blocked: [] });
      if (r.event) this.events.push(r.event);
    }
    return this.events.slice(from);
  }
  go(dx: number, dy: number, ms: number): HandEvent[] {
    const [x, y] = [this.me.x, this.me.y];
    const ease = (u: number) => u * u * (3 - 2 * u);
    return this.hold(ms, (k) => {
      this.me.x = x + dx * ease(k);
      this.me.y = y + dy * ease(k);
    });
  }
}
const buttons = (events: HandEvent[]) => events.flatMap((e) => (e.button ? [e.button] : [])).join(" ");
const gestures = (events: HandEvent[]) => events.flatMap((e) => (e.gesture && !e.repeat ? [e.gesture] : [])).join(" ");
const wrong = (want: string, got: string, d: Desk) => (want === got ? undefined : `beklenen "${want}", olan "${got}" [boy ${d.me.size.toFixed(2)} eğim ${d.me.tilt.toFixed(2)} kare ${d.me.fps.toFixed(0)} gürültü ${d.me.noise.toFixed(3)}]`);

describe("bilgisayar kamerası: el", () => {
  run("tıklama yerinde ve bir kez", TRIES, (d) => {
    const p = new Desk(d);
    p.hold(1200);
    const before = p.events.filter((e) => e.x !== undefined).at(-1);
    if (!before) return "imleç hiç gelmedi";
    p.me.change("pinch");
    p.hold(d.in(180, 500));
    p.me.change("point");
    p.hold(700);
    const down = p.events.find((e) => e.button === "down");
    if (down && Math.hypot(down.x! - before.x!, down.y! - before.y!) > 0.03) return "imleç tıklarken kaydı";
    return wrong("down up", buttons(p.events), p);
  });
  run("çift tıklama", TRIES, (d) => {
    const p = new Desk(d);
    p.hold(1200);
    for (let i = 0; i < 2; i++) {
      p.me.change("pinch");
      p.hold(d.in(200, 320));
      p.me.change("point");
      p.hold(d.in(220, 350));
    }
    p.hold(500);
    return wrong("down up down up", buttons(p.events), p);
  });
  run("gezdirmek tıklamaz, imleç elin yönüne gider", TRIES, (d) => {
    const p = new Desk(d);
    p.hold(900);
    const first = p.events.filter((e) => e.x !== undefined).at(-1);
    if (!first) return "imleç hiç gelmedi";
    const [dx, dy] = [d.in(0.08, 0.16) * d.one([-1, 1]), d.in(-0.06, 0.06)];
    p.go(dx, dy, d.in(350, 900));
    p.hold(400);
    const last = p.events.filter((e) => e.x !== undefined).at(-1)!;
    if ((last.x! - first.x!) * -Math.sign(dx) < 0.08) return `imleç gitmedi: ${(last.x! - first.x!).toFixed(3)}`;
    return wrong("", buttons(p.events) + gestures(p.events), p);
  });
  run("sürükleme kopmaz; el kaybolunca bırakılır", TRIES, (d) => {
    const p = new Desk(d);
    p.hold(1200);
    p.me.change("pinch");
    p.hold(400);
    p.go(d.in(0.08, 0.16) * d.one([-1, 1]), d.in(-0.08, 0.08), d.in(500, 1200));
    // Tek tük kare kaybolur.
    p.hold(300, undefined, () => !d.odds(0.2));
    if (buttons(p.events) !== "down") return wrong("down", buttons(p.events), p);
    if (d.odds(0.5)) {
      p.me.change("point");
      p.hold(600);
    } else p.hold(900, undefined, () => false);
    return wrong("down up", buttons(p.events), p);
  });
  run("yumruğa kapanan el tıklamaz", TRIES, (d) => {
    const p = new Desk(d);
    p.hold(1200);
    p.me.change("rest");
    p.hold(900);
    return wrong("", buttons(p.events), p);
  });
  run("sağ tıklama bir kez", TRIES, (d) => {
    const p = new Desk(d);
    p.hold(1200);
    p.me.change("right");
    p.hold(700);
    p.me.change("point");
    p.hold(500);
    return wrong("right", buttons(p.events), p);
  });
  run("iki parmak kaydırır, yönü şaşmaz", TRIES, (d) => {
    const p = new Desk(d, "scroll");
    p.me.y = 0.52;
    p.hold(900);
    const way = d.one([-1, 1]);
    p.go(0, way * 0.12, d.in(400, 900));
    const wheel = p.events.flatMap((e) => (e.wheel ? [e.wheel] : []));
    if (!wheel.length) return "hiç kaydırmadı";
    if (wheel.some((n) => Math.sign(n) !== -way)) return `yön karıştı: ${wheel.join(" ")}`;
    return wrong("", buttons(p.events) + gestures(p.events), p);
  });
  run("açık el, tamam, rock ve başparmak bir kez sayılır", TRIES, (d) => {
    const shape = d.one(["palm", "ok", "rock", "call", "thumb"] as const);
    const p = new Desk(d, shape);
    p.hold(2600);
    return wrong(`${shape}`, `${gestures(p.events)}${buttons(p.events)}`, p);
  });
  run("dinlenen ve klavyedeki el hiçbir şey yapmaz", TRIES, (d) => {
    const p = new Desk(d, d.one(["rest", "point", "palm", "pinch"] as const));
    if (p.me.shape !== "rest") p.me.y = 0.93;
    p.hold(3000, () => (p.me.x += d.in(-0.01, 0.01)));
    return p.events.length ? `olay çıktı: ${JSON.stringify(p.events[0])}` : undefined;
  });
  run("karmakarışık el: düğme takılmaz, yer ekrandan taşmaz", TRIES * 2, (d) => {
    const p = new Desk(d);
    for (let i = 0; i < 14; i++) {
      p.me.change(d.one(["point", "pinch", "right", "scroll", "volume", "palm", "rest", "ok", "rock", "call", "thumb"] as const));
      const lost = d.odds(0.15);
      const [vx, vy] = [d.in(-0.012, 0.012), d.in(-0.012, 0.012)];
      p.hold(d.in(60, 900), () => {
        p.me.x = Math.max(-0.1, Math.min(1.1, p.me.x + vx));
        p.me.y = Math.max(-0.1, Math.min(1.1, p.me.y + vy));
      }, () => !lost && !d.odds(0.05));
    }
    p.hold(1500, undefined, () => false);
    const all = p.events.filter((e) => e.button === "down" || e.button === "up").map((e) => e.button);
    if (all.some((b, i) => b !== (i % 2 ? "up" : "down")) || all.length % 2) return `düğme takıldı: ${all.join(" ")}`;
    const out = p.events.find((e) => [e.x, e.y].some((n) => n !== undefined && !(n >= 0 && n <= 1)) || (e.wheel !== undefined && !Number.isFinite(e.wheel)));
    return out ? `bozuk olay: ${JSON.stringify(out)}` : undefined;
  });
});

/** Telefon: model çıktısı → el izi → kart geçişi, uygulamadaki sırayla */
class Phone {
  studio = new StudioHands();
  steps = new Steps();
  me: Person;
  grips = new Set<string>();
  constructor(readonly d: Dice) {
    this.me = new Person(d, d.one([3 / 4, 9 / 16, 4 / 3]), [0.13, 0.24]);
    this.me.shape = "palm";
    this.me["from"] = "palm";
    this.me.x = 0.5;
  }
  hold(ms: number, move: (part: number) => void = () => {}, seen: () => boolean = () => true): Move[] {
    const out: Move[] = [];
    const start = this.me.at;
    while (this.me.at < start + ms) {
      this.me.tick();
      move(Math.min(1, (this.me.at - start) / ms));
      const { hands } = this.studio.update({ hands: seen() ? [this.me.points()] : [], scores: [0.95], aspect: this.me.aspect, at: this.me.at, busy: false, blocked: [] });
      const h = hands.find((x) => !x.lost) ?? hands[0];
      this.grips.add(h?.grip ?? "yok");
      out.push(this.steps.update(h && handSeen(h, this.me.aspect, this.me.at)));
    }
    return out;
  }
  /** Elin boyu cinsinden yol; artı kullanıcının sağıdır. */
  go(dx: number, dy: number, ms: number): Move[] {
    const [x, y] = [this.me.x, this.me.y];
    const ease = (u: number) => u * u * (3 - 2 * u);
    return this.hold(ms, (k) => {
      this.me.x = x - (dx * this.me.size * ease(k)) / this.me.aspect;
      this.me.y = y + dy * this.me.size * ease(k);
    });
  }
}
const sum = (moves: Move[]) => moves.reduce(([x, y], m) => [x! + m.dx, y! + m.dy], [0, 0]) as [number, number];
const about = (p: Phone) => `[boy ${p.me.size.toFixed(2)} kare ${p.me.fps.toFixed(0)} gürültü ${p.me.noise.toFixed(3)} en/boy ${p.me.aspect.toFixed(2)}]`;

describe("telefon kamerası: karttan karta", () => {
  run("bir kart yana ya da aşağı, sonra geri", TRIES, (d) => {
    const p = new Phone(d);
    p.hold(600);
    const [x, y] = d.one([[1, 0], [-1, 0], [0, 1], [0, -1]] as const);
    const far = x ? 0.8 : 1;
    const there = sum([...p.go(x * far, y * far, d.in(250, 600)), ...p.hold(350)]);
    const back = sum([...p.go(-x * far, -y * far, d.in(250, 600)), ...p.hold(350)]);
    return `${there}` === `${[x, y]}` && `${back}` === `${[-x || 0, -y || 0]}` ? undefined : `istenen ${[x, y]}, giden ${there}, dönen ${back} ${about(p)}`;
  });
  run("duran el seçimi oynatmaz", TRIES, (d) => {
    const p = new Phone(d);
    const moves = p.hold(5000);
    return moves.some((m) => m.dx || m.dy || m.press || m.back) ? `kendiliğinden oynadı ${about(p)}` : undefined;
  });
  run("yaklaşıp uzaklaşan el seçimi kaydırmaz", TRIES, (d) => {
    const p = new Phone(d);
    p.me.x = d.in(0.3, 0.7);
    p.hold(600);
    const [size, grow] = [p.me.size, d.one([0.75, 1.35])];
    const moves = p.hold(d.in(500, 1500), (k) => (p.me.size = size * (1 + (grow - 1) * k)));
    return moves.some((m) => m.dx || m.dy || m.press) ? `kaydı ${sum(moves)} ${about(p)}` : undefined;
  });
  run("parmak birleşince bir kez açar, seçim kaymaz", TRIES, (d) => {
    const p = new Phone(d);
    p.me.shape = p.me["from"] = d.one(["palm", "point"] as const);
    p.hold(700);
    p.me.change("pinch");
    const held = p.hold(d.in(250, 700));
    p.me.change("palm");
    const all = [...held, ...p.go(d.in(-0.55, 0.55), d.in(-0.4, 0.4), 180), ...p.hold(600)];
    const n = all.filter((m) => m.press).length;
    return n === 1 && !all.some((m) => m.dx || m.dy || m.back) ? undefined : `açılış ${n}, kayma ${sum(all)} ${about(p)}`;
  });
  run("yumruk bir kez geri gider, hiçbir şey açmaz", TRIES, (d) => {
    const p = new Phone(d);
    p.hold(700);
    p.me.change("rest");
    const held = [...p.hold(1500)];
    p.me.change("palm");
    // Yumruk açılırken avuç da kayar.
    held.push(...p.go(d.in(-0.55, 0.55), d.in(-0.4, 0.4), 180), ...p.hold(600));
    if (held.some((m) => m.dx || m.dy)) return `açılırken kaydı ${sum(held)} ${about(p)}`;
    const [back, press] = [held.filter((m) => m.back).length, held.filter((m) => m.press).length];
    return back === 1 && !press ? undefined : `geri ${back}, açılış ${press} ${about(p)}`;
  });
  run("karmakarışık el: seçim hep bir kartın üstünde", TRIES * 2, (d) => {
    const p = new Phone(d);
    const sizes = [8, d.int(4, 6), d.int(0, 9)].filter(Boolean);
    const shelf = new Shelf(sizes, 1);
    for (let i = 0; i < 14; i++) {
      p.me.change(d.one(["palm", "palm", "pinch", "rest", "point"] as const));
      const lost = d.odds(0.2);
      const [vx, vy] = [d.in(-0.03, 0.03), d.in(-0.03, 0.03)];
      for (const m of p.hold(d.in(60, 800), () => {
        p.me.x = Math.max(0, Math.min(1, p.me.x + vx));
        p.me.y = Math.max(0.1, Math.min(0.9, p.me.y + vy));
      }, () => !lost)) {
        if (![m.dx, m.dy, m.lean.x, m.lean.y].every(Number.isFinite) || Math.abs(m.lean.x) > 1 || Math.abs(m.lean.y) > 1 || Math.abs(m.dx) > 2) return `bozuk geçiş ${JSON.stringify(m)}`;
        shelf.move(m.dx, 0);
        shelf.move(0, m.dy);
        if (!(shelf.row >= 0 && shelf.row < sizes.length && shelf.col >= 0 && shelf.col < sizes[shelf.row]!)) return `kart dışında: ${shelf.row},${shelf.col}`;
      }
    }
    return undefined;
  });
});
