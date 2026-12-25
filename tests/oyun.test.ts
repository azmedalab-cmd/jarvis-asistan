import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { savePicture } from "../electron/pictures";
import type { StageFrame, StageHand } from "../src/camera/stage";
import { reviveState } from "../src/core/store";
import { Alistirma } from "../src/oyun/alistirma";
import { Balon } from "../src/oyun/balon";
import { curve, flood, steady } from "../src/oyun/boya";
import { playerOf, Reader } from "../src/oyun/eller";
import { signOf, type Sign } from "../src/oyun/isaret";
import { Kacinma } from "../src/oyun/kacinma";
import { leading, Skill, toSegment, touches, type Hand, type Player, type Round, type Vec } from "../src/oyun/kit";
import { Meyve } from "../src/oyun/meyve";
import { Ritim } from "../src/oyun/ritim";
import { lengthOf, songPcm, SONGS } from "../src/oyun/sarki";
import { pcmOf, wav } from "../src/oyun/sesler";
import { BEATS, ROUNDS, TasKagitMakas, type Move } from "../src/oyun/tkm";

const WIDTH = 1.88;
/** Her seferinde aynı sonucu veren rastgele sayılar */
function dice(seed = 3): () => number {
  return () => {
    seed = (seed * 1_103_515_245 + 12_345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
}
const at = (x: number, y: number, more: Partial<Hand> = {}): Hand => ({
  id: 1, x, y, dx: 0, dy: 0, speed: 0, down: false, pressed: false, released: false, late: 0, touch: [{ x: x - (more.dx ?? 0) * 0, y }], points: [], open: [], sure: 1, lost: false, ...more,
});
/** Oyunu baştan sona oynatır; `move` her adımda elleri ya da vücudu verir. */
function run<R extends Round>(round: R, move: (round: R, now: number) => { hands?: Hand[]; player?: Player }): R {
  let now = 1000;
  for (let i = 0; i < 60 * 200 && !round.over; i++) {
    now += 1000 / 60;
    round.step({ now, dt: 1 / 60, width: WIDTH, hands: [], ...move(round, now) });
  }
  return round;
}

describe("dokunma ve zorluk", () => {
  it("hızlı geçen el iki kare arasındaki hedefi de vurur", () => {
    expect(toSegment({ x: 0.5, y: 0.1 }, { x: 0, y: 0 }, { x: 1, y: 0 })).toBeCloseTo(0.1);
    expect(touches(at(0.7, 0.5, { dx: 0.4 }), { x: 0.5, y: 0.5 }, 0.05)).toBe(true);
    expect(touches(at(0.7, 0.5), { x: 0.5, y: 0.5 }, 0.05)).toBe(false);
  });
  it("kameranın başka yerde bulduğu el aradaki her şeye dokunmuş sayılmaz", () => {
    expect(touches(at(1.4, 0.5, { dx: 1.2 }), { x: 0.8, y: 0.5 }, 0.05)).toBe(false);
  });
  it("zorluk on denemenin sekizi tutunca artmaz da azalmaz da", () => {
    const skill = new Skill(0.5);
    for (let i = 0; i < 95; i++) i % 19 < 15 ? skill.hit() : skill.miss();
    expect(skill.level).toBeCloseTo(0.5, 1);
  });
});

describe("balon", () => {
  it("dokunulan balon patlar ve puan verir, oyun süresinde biter", () => {
    const round = run(new Balon(new Skill(0.2), dice()), (r) => {
      const b = r.balloons.find((x) => x.kind !== "spiky" && x.y < 0.75);
      return { hands: b ? [at(b.x, b.y)] : [] };
    });
    expect(round.popped).toBeGreaterThan(40);
    expect(round.missed).toBe(0);
    expect(round.score).toBeGreaterThan(round.popped);
    expect(round.skill.level).toBeGreaterThan(0.6);
    expect(round.left).toBe(0);
  });
  it("oynamayan puan almaz, oyun kolaylaşır", () => {
    const round = run(new Balon(new Skill(0.6), dice()), () => ({}));
    expect(round.score).toBe(0);
    expect(round.skill.level).toBeLessThan(0.1);
  });
  it("dikenliye dokunan puan kaybeder ama puan eksiye düşmez", () => {
    const round = run(new Balon(new Skill(1), dice()), (r) => {
      const b = r.balloons.find((x) => x.kind === "spiky" && x.y < 0.8);
      return { hands: b ? [at(b.x, b.y)] : [] };
    });
    expect(round.score).toBeGreaterThanOrEqual(0);
    expect(round.skill.level).toBeLessThan(0.5);
  });
});

describe("meyve", () => {
  const swipe = (x: number, y: number, speed: number) => at(x + 0.05, y, { dx: 0.1, speed });
  it("hızlı el keser, yavaş el kesmez", () => {
    const play = (speed: number) => run(new Meyve(new Skill(0.2), dice()), (r) => {
      const f = r.fruits.find((x) => x.what !== "bomba" && x.y < 0.7);
      return { hands: f ? [swipe(f.x, f.y, speed)] : [] };
    });
    const fast = play(3);
    expect(fast.cut).toBeGreaterThan(30);
    expect(fast.missed).toBe(0);
    expect(fast.halves.length).toBeLessThan(40);
    expect(play(0.3).cut).toBe(0);
  });
  it("meyveler elin uzandığı yere kadar çıkar, ekranın dışına taşmaz", () => {
    let [top, left, right] = [1, WIDTH, 0];
    run(new Meyve(new Skill(0.9), dice(9)), (r) => {
      for (const f of r.fruits) if (f.y < 1) [top, left, right] = [Math.min(top, f.y), Math.min(left, f.x), Math.max(right, f.x)];
      return {};
    });
    expect(top).toBeGreaterThan(0.1);
    expect(top).toBeLessThan(0.35);
    expect(left).toBeGreaterThan(0.05);
    expect(right).toBeLessThan(WIDTH - 0.05);
  });
});

describe("kaçınma", () => {
  const body = (x: number, y = 0.4, crouch = 0): Player => ({ head: { x, y, r: 0.075 }, shoulders: [{ x: x - 0.12, y: y + 0.17 }, { x: x + 0.12, y: y + 0.17 }], crouch });
  it("yerinde duran beş canını yitirir", () => {
    const round = run(new Kacinma(new Skill(0.5), dice()), () => ({ player: body(0.94) }));
    expect(round.hearts).toBe(0);
    expect(round.left).toBeGreaterThan(5);
  });
  it("kaçan ve eğilen oyunu bitirir", () => {
    let x = 0.94;
    const round = run(new Kacinma(new Skill(0.2), dice()), (r) => {
      // Yaklaşan taşa bakar, en yakın boş yere insanın yana eğilme hızıyla gider.
      const rocks = r.things.filter((t) => t.what === "rock" && !t.passed && t.y > 0.15);
      const free = Array.from({ length: 41 }, (_, i) => 0.5 + i * 0.022).filter((to) => rocks.every((t) => Math.abs(t.x - to) > 0.12 + t.r));
      const to = free.sort((a, b) => Math.abs(a - x) - Math.abs(b - x))[0] ?? x;
      x += Math.max(-0.011, Math.min(0.011, to - x));
      const low = !!r.beam && r.beam.wait < 0.3;
      return { player: body(x, low ? 0.6 : 0.4, low ? 0.7 : 0) };
    });
    expect(round.hearts).toBeGreaterThan(2);
    expect(round.dodged).toBeGreaterThan(25);
    expect(round.score).toBeGreaterThan(30);
  });
  it("vücut görünmezken taş düşmez, can gitmez", () => {
    const round = run(new Kacinma(new Skill(0.8), dice()), () => ({}));
    expect(round.hearts).toBe(5);
    expect(round.things).toHaveLength(0);
  });
});

/** İstenen işareti yapan el: açık parmaklar ve başparmağın yeri */
function shaped(sign: Sign, x = 0.94, y = 0.6, more: Partial<Hand> = {}): Hand {
  const open = { acik: [1, 1, 1, 1], yumruk: [0, 0, 0, 0], isaret: [1, 0, 0, 0], iki: [1, 1, 0, 0], uc: [1, 1, 1, 0], rock: [1, 0, 0, 1], telefon: [0, 0, 0, 1], basparmak: [0, 0, 0, 0], tamam: [0, 1, 1, 1], sag: [1, 0, 0, 0] }[sign].map(Boolean);
  // Bilek (0, 0), el boyu 0,1; parmaklar yukarı
  const points = Array.from({ length: 21 }, (_, i) => ({ x: ((i - 1) >> 2) * 0.03 - 0.05, y: -0.1 }));
  points[0] = { x: 0, y: 0 };
  points[9] = { x: 0, y: -0.1 };
  open.forEach((up, i) => (points[8 + i * 4] = { x: i * 0.03 - 0.03, y: up ? -0.19 : -0.07 }));
  if (sign === "sag") points[12] = { x: 0, y: -0.09 };
  const thumb: Partial<Record<Sign, Vec>> = { tamam: { x: -0.03, y: -0.1 }, sag: { x: 0.01, y: -0.1 }, basparmak: { x: -0.04, y: -0.16 }, telefon: { x: -0.1, y: -0.08 }, acik: { x: -0.11, y: -0.1 } };
  points[4] = thumb[sign] ?? { x: 0, y: -0.07 };
  return at(x, y, { open: [true, ...open], points: points.map((p) => ({ x: x + p.x, y: y + 0.19 + p.y })), ...more });
}

it("el işaretleri birbirine karışmaz", () => {
  for (const sign of ["acik", "yumruk", "isaret", "iki", "uc", "rock", "telefon", "basparmak", "tamam", "sag"] as const) expect(signOf(shaped(sign)), sign).toBe(sign);
  expect(signOf(at(1, 0.5))).toBeUndefined();
  expect(signOf(shaped("acik", 1, 0.5, { lost: true }))).toBeUndefined();
});

describe("ritim", () => {
  /** Her notaya `late` saniye geç giren oyuncu */
  const play = (late: number, song?: (clock: number) => number) => {
    let clock = 0;
    const round = new Ritim(new Skill(0.3), dice());
    let now = 0;
    while (!round.over) {
      now += 1000 / 60;
      clock += 1 / 60;
      const due = round.notes.filter((n) => round.clock + 1 / 60 >= n.at + late);
      round.step({ now, dt: 1 / 60, width: WIDTH, hands: due.map((n, i) => at(n.x, n.y, { id: i + 1 })), song: song?.(clock) });
    }
    return round;
  };
  it("vuruşta giren tam puan alır, geç giren az, girmeyen hiç", () => {
    const good = play(0);
    expect(good.missed).toBe(0);
    expect(good.perfect).toBeGreaterThan(50);
    expect(good.skill.level).toBeGreaterThan(0.6);
    const late = play(0.17);
    expect(late.missed).toBe(0);
    expect(late.perfect).toBe(0);
    expect(late.score).toBeLessThan(good.score);
    expect(play(9).score).toBe(0);
  });
  it("oyun, duyulan şarkının saatine uyar", () => {
    // Ses 0,1 saniye geç başladı.
    const round = play(0, (clock) => Math.max(0, clock - 0.1));
    expect(round.length - round.clock).toBeCloseTo(0.1, 1);
  });
  it("şarkılar bir dakika kadardır ve kırpılmaz", () => {
    for (const song of SONGS) {
      expect(lengthOf(song)).toBeGreaterThan(55);
      expect(lengthOf(song)).toBeLessThan(70);
      const peak = songPcm(song).reduce((a, b) => Math.max(a, Math.abs(b)), 0);
      expect(peak).toBeGreaterThan(0.5);
      expect(peak).toBeLessThan(1.9);
    }
  });
});

describe("taş kağıt makas", () => {
  const SIGN: Record<Move, Sign> = { tas: "yumruk", kagit: "acik", makas: "iki" };
  it("hep yenen el kazanır, on elde biter", () => {
    const round = run(new TasKagitMakas(new Skill(0), dice()), (r) => ({ hands: [shaped(SIGN[BEATS[r.mine]])] }));
    expect([round.played, round.wins, round.losses]).toEqual([ROUNDS, ROUNDS, 0]);
    expect(round.left).toBe(0);
  });
  it("zorlaşınca Jarvis hep aynı şeyi yapanı yener", () => {
    let losses = 0;
    for (let seed = 1; seed < 9; seed++) losses += run(new TasKagitMakas(new Skill(1), dice(seed * 97)), () => ({ hands: [shaped("yumruk")] })).losses;
    expect(losses).toBeGreaterThan(8 * ROUNDS * 0.45);
  });
  it("el okunamazsa o el sayılmaz", () => {
    const round = new TasKagitMakas(new Skill(0), dice());
    for (let i = 0; i < 60 * 8; i++) round.step({ now: i * 16, dt: 1 / 60, width: WIDTH, hands: [shaped("isaret")] });
    expect(round.played).toBe(0);
    expect(round.over).toBe(false);
  });
});

describe("el alıştırması", () => {
  it("her görev yapılabilir", () => {
    const seen = new Set<string>();
    for (let seed = 1; seed < 7; seed++) {
      let k = 0;
      let task: unknown;
      let left = "";
      let pos = { x: 0.94, y: 0.6 };
      const round = run(new Alistirma(new Skill(0.2), dice(seed * 31)), (r) => {
        if (r.task !== task) [task, k] = [r.task, 0];
        if (k === 800) left += `${r.task?.id} (${r.task?.text}) `;
        k++;
        const before = pos;
        const t = r.task;
        if (!t) return { hands: [shaped("acik", pos.x, pos.y)] };
        seen.add(t.id);
        // Görev kendi yerlerini çizerken söyler.
        const spots: Vec[] = [];
        const g = new Proxy({}, { get: (_, key) => (key === "arc" || key === "rect" ? (x: number, y: number, a: number) => spots.push(key === "rect" ? { x: x + a / 2, y: y + a / 2 } : { x, y }) : () => {}), set: () => true });
        if (t.id !== "isaret" && t.id !== "savur" && t.id !== "yukselt") t.draw(g as CanvasRenderingContext2D);
        const hold = (p: Vec, sign: Sign, more: Partial<Hand> = {}) => {
          pos = p;
          return { hands: [shaped(sign, p.x, p.y, { dx: p.x - before.x, dy: p.y - before.y, ...more })] };
        };
        if (t.id === "tikla" || t.id === "cift") return hold(spots[0]!, "acik", { pressed: k % 20 === 10, down: k % 20 > 9 });
        if (t.id === "sag") return hold(spots[0]!, "sag");
        if (t.id === "tasi") return k < 5 ? hold(spots[1]!, "acik", { pressed: k === 4, down: k === 4 }) : hold(spots[0]!, "acik", { down: k < 9 });
        if (t.id === "sapan") {
          const [target, ballAt] = [spots[0]!, spots.at(-1)!];
          const c = k % 120;
          if (c === 1) return hold(ballAt, "acik", { pressed: true, down: true });
          const v = 1.75;
          const time = (target.x - 0.32 * WIDTH + 0.27) / v;
          const vy = (target.y - 0.62 - (1.1 * time * time) / 2) / time;
          const pull = { x: 0.32 * WIDTH - v / 6.5, y: 0.62 - vy / 6.5 };
          return c > 1 && c < 9 ? hold(pull, "acik", { down: c < 8 }) : hold(ballAt, "acik");
        }
        if (t.id === "isaret") {
          const name = t.text.split(": ")[1]!;
          return hold(pos, ({ "Açık el": "acik", Yumruk: "yumruk", Rock: "rock", Telefon: "telefon", "Başparmak yukarı": "basparmak", Tamam: "tamam" } as Record<string, Sign>)[name]!);
        }
        if (t.id === "savur") {
          const way = t.text.includes("sağa") ? [1, 0] : t.text.includes("sola") ? [-1, 0] : t.text.includes("yukarı") ? [0, -1] : [0, 1];
          const go = Math.min(1, (k % 60) / 15) * 0.45;
          return hold({ x: 0.94 + way[0]! * go, y: 0.6 + way[1]! * go }, "acik");
        }
        if (k < 20) return hold({ x: 0.94, y: 0.6 }, "yumruk");
        return hold({ x: 0.94, y: pos.y + (t.text.includes("yükselt") ? -1 : 1) * (Math.abs(pos.y - 0.6) < 0.16 ? 0.004 : 0) }, t.text.startsWith("Üç") ? "uc" : "iki");
      });
      expect(round.skipped, `tohum ${seed}: ${left}`).toBeLessThan(3);
      expect(round.done).toBeGreaterThan(12);
    }
    expect([...seen].sort()).toEqual(["cift", "isaret", "sag", "sapan", "savur", "tasi", "tikla", "yukselt"]);
  });
  it("fareyle yalnızca farenin yapabildiği görevler gelir", () => {
    const seen = new Set<string>();
    run(new Alistirma(new Skill(0.2), dice()), (r) => (r.task && seen.add(r.task.id), { hands: [at(0.1, 0.1, { id: 0 })] }));
    expect([...seen].some((id) => ["isaret", "savur", "yukselt", "sag"].includes(id))).toBe(false);
  });
});

describe("el okuma", () => {
  const point = (x: number, y: number) => ({ x, y, vx: 0, vy: 0 });
  const hand = (x: number, grip: StageHand["grip"], more: Partial<StageHand> = {}): StageHand => ({
    ...point(x, 0.6), id: 7, side: "right", facing: "palm", turn: 1, grip, roll: 0, size: 0.2, confidence: 1, lost: false,
    fingers: (["thumb", "index", "middle", "ring", "pinky"] as const).map((name) => ({ ...point(x, 0.5), name, bend: 0, open: true, sure: 1 })),
    points: Array.from({ length: 21 }, () => point(x, 0.5)), ...more,
  });
  const frame = (now: number, hands: StageHand[]): StageFrame => ({ fresh: "hands", at: now, lag: 0, aspect: 16 / 9, hands, busy: false, kiss: 0, kissing: false });
  const play = (steps: [number, StageHand[]][]) => {
    const reader = new Reader();
    return steps.map(([now, hands]) => {
      reader.see(frame(now, hands), 16 / 9);
      return reader.read(now, 16 / 9);
    });
  };
  it("tek yanlış okuma tutuşu bozmaz, gerçekten ayrılınca bırakır", () => {
    const out = play([[0, [hand(0.5, "open")]], [50, [hand(0.5, "pinch")]], [100, [hand(0.5, "none")]], [150, [hand(0.5, "pinch")]], [200, [hand(0.5, "open")]], [260, [hand(0.5, "open")]], [330, [hand(0.5, "open")]]]).map((h) => h[0]!);
    expect(out.map((h) => h.down)).toEqual([false, true, true, true, true, true, false]);
    expect(out[1]!.pressed).toBe(true);
    expect(out.filter((h) => h.pressed)).toHaveLength(1);
    expect(out[6]!.released).toBe(true);
    // Çizginin parmaklar ayrıldıktan sonraki parçası atılabilsin.
    expect(out[6]!.late).toBe(130);
  });
  it("tutarken yumruk okunan el tutmayı sürdürür; baştan yumruk olan basmış sayılmaz", () => {
    expect(play([[0, [hand(0.5, "open")]], [50, [hand(0.5, "pinch")]], [250, [hand(0.5, "fist")]]]).at(-1)![0]!.down).toBe(true);
    expect(play([[0, [hand(0.5, "open")]], [50, [hand(0.5, "fist")]]]).at(-1)![0]!.down).toBe(false);
  });
  it("yeni görülen ve güvenilmeyen el düğmeye basmaz", () => {
    expect(play([[0, [hand(0.5, "pinch")]]])[0]![0]!.pressed).toBe(false);
    expect(play([[0, [hand(0.5, "open", { confidence: 0.4 })]], [50, [hand(0.5, "pinch", { confidence: 0.4 })]]])[1]![0]!.down).toBe(false);
  });
  it("fare durunca yerini ele bırakır", () => {
    const reader = new Reader();
    reader.point(0.5, 0.25, true, 0);
    expect(reader.read(10, 2)[0]).toMatchObject({ x: 1, y: 0.25, down: true, pressed: true });
    reader.point(0.5, 0.25, false, 20);
    expect(reader.read(30, 2)[0]).toMatchObject({ down: false, released: true });
    expect(reader.read(4000, 2)).toHaveLength(0);
  });
  it("pencerenin altında kalan el yok sayılır, kaldırılan el seçilir", () => {
    // Pencere görüntüden basıktır: görüntünün 0,97'si pencerenin altına düşer.
    const reader = new Reader();
    const low = { ...hand(0.3, "open"), id: 1, y: 0.97, fingers: hand(0.3, "open").fingers.map((f) => ({ ...f, y: 0.95 })) };
    reader.see({ ...frame(0, [low, hand(0.6, "open")]), aspect: 4 / 3 }, WIDTH);
    expect(reader.read(0, WIDTH).map((h) => h.id)).toEqual([7]);
    const [lap, up] = [shaped("yumruk", 0.5, 0.9), shaped("iki", 1.2, 0.4, { id: 2 })];
    expect(leading([lap, up])?.id).toBe(2);
    expect(leading([{ ...lap, down: true }, up])?.id).toBe(1);
  });
  it("bir an beliren küçük, ters vücut oyuncu sanılmaz; oyuncu uzaklaşırsa yeni boyu öğrenilir", () => {
    const seen = (k: number, flip: number, x = 0.5) => ({
      ...frame(0, []), fresh: "body" as const,
      body: { points: Array.from({ length: 33 }, (_, i) => ({ ...point(i === 11 ? x - 0.09 * k : i === 12 ? x + 0.09 * k : x, i > 10 ? 0.5 : 0.5 - 0.25 * k * flip), seen: 1 })), world: [], crouch: 0, confidence: 1, lost: false },
    });
    const reader = new Reader();
    const play = (from: number, to: number, f: StageFrame) => { for (let t = from; t < to; t += 33) reader.see({ ...f, at: t }, 16 / 9); };
    play(0, 2000, seen(1, 1));
    const { head } = reader.player(2000)!;
    play(2000, 3400, seen(0.5, -1, 0.7));
    expect(reader.player(2600)?.head).toEqual(head);
    expect(reader.player(3400)).toBeUndefined();
    play(3400, 3500, seen(1, 1));
    expect(reader.player(3500)?.head.x).toBeCloseTo(head.x);
    // Yan dönmek ve eğilmek boyu bu kadar değiştirmez.
    play(3500, 4000, seen(0.8, 1));
    expect(reader.player(4000)?.shoulders[1].x).toBeCloseTo(1.017, 2);
    play(4000, 6400, seen(0.4, 1));
    expect(reader.player(6400)?.head.y).toBeCloseTo(0.4);
  });
  it("omuzları görünmeyen oyuncu yok sayılır", () => {
    const points = Array.from({ length: 33 }, (_, i) => ({ ...point(i === 11 ? 0.4 : i === 12 ? 0.6 : 0.5, i ? 0.7 : 0.4), seen: 1 }));
    const f = { ...frame(0, []), body: { points, world: [], crouch: 0.2, confidence: 1, lost: false } };
    expect(playerOf(f, 16 / 9)).toMatchObject({ crouch: 0.2, head: { y: 0.4 } });
    points[11]!.seen = 0.2;
    expect(playerOf(f, 16 / 9)).toBeUndefined();
  });
});

describe("boyama", () => {
  const [w, h] = [40, 30];
  const paper = () => new Uint8ClampedArray(w * h * 4);
  const painted = (spans: Int16Array, x: number, y: number) => {
    for (let i = 0; i < spans.length; i += 3) if (spans[i] === y && x >= spans[i + 1]! && x < spans[i + 2]!) return true;
    return false;
  };
  /** 10-20 arası kare çerçeve */
  const walls = () => {
    const out = new Uint8Array(w * h);
    for (let k = 10; k <= 20; k++) for (const [x, y] of [[k, 10], [k, 20], [10, k], [20, k]] as const) out[y * w + x] = 1;
    return out;
  };
  it("kova çizginin içinde kalır, çizginin altına girer", () => {
    const spans = flood(paper(), walls(), w, h, 15, 15);
    expect(painted(spans, 15, 15)).toBe(true);
    expect(painted(spans, 10, 15)).toBe(true);
    expect(painted(spans, 5, 15)).toBe(false);
    expect(painted(spans, 25, 25)).toBe(false);
  });
  it("dışarısı da delik kalmadan dolar", () => {
    const spans = flood(paper(), walls(), w, h, 0, 0);
    expect([[0, 0], [39, 29], [39, 0], [0, 29], [25, 15]].every(([x, y]) => painted(spans, x!, y!))).toBe(true);
    expect(painted(spans, 15, 15)).toBe(false);
  });
  it("boyalı yer komşusundan ayrılır", () => {
    const data = paper();
    for (let y = 0; y < h; y++) for (let x = 0; x < 20; x++) data.set([229, 57, 70, 255], (y * w + x) * 4);
    const spans = flood(data, undefined, w, h, 5, 5);
    expect(painted(spans, 0, 29)).toBe(true);
    expect(painted(spans, 30, 5)).toBe(false);
  });
  it("karmaşık resimde hiçbir yeri atlamaz, hiçbir yere taşmaz", () => {
    for (let seed = 1; seed < 60; seed++) {
      const random = dice(seed * 77);
      const data = paper();
      for (let i = 0; i < w * h; i++) if (random() < 0.38) data.set([229, 57, 70, 255], i * 4);
      const start = Math.floor(random() * h) * w + Math.floor(random() * w);
      const red = (i: number) => data[i * 4 + 3]! > 0;
      // Nokta nokta yayılan basit doldurma, sonra kenardan iki piksel büyütme
      const filled = new Set([start]);
      for (const i of filled) for (const [j, ok] of [[i - 1, i % w > 0], [i + 1, i % w < w - 1], [i - w, i >= w], [i + w, i + w < w * h]] as const) if (ok && red(j) === red(start)) filled.add(j);
      const grown = new Set([...filled].flatMap((i) => Array.from({ length: 25 }, (_, k) => [(i % w) + (k % 5) - 2, Math.floor(i / w) + Math.floor(k / 5) - 2] as const).filter(([x, y]) => x >= 0 && y >= 0 && x < w && y < h).map(([x, y]) => y * w + x)));
      const spans = flood(data, undefined, w, h, start % w, Math.floor(start / w));
      const got = new Set<number>();
      for (let i = 0; i < spans.length; i += 3) for (let x = spans[i + 1]!; x < spans[i + 2]!; x++) got.add(spans[i]! * w + x);
      expect(got.size === grown.size && [...got].every((i) => grown.has(i)), `tohum ${seed}`).toBe(true);
    }
  });
  it("tam çizgiye basınca yanındaki boşluk dolar, kağıdın dışı boştur", () => {
    expect(flood(paper(), walls(), w, h, 10, 15).length).toBeGreaterThan(0);
    expect(flood(paper(), undefined, w, h, -4, 5)).toHaveLength(0);
  });
  it("parça parça çizilen çizgi, bir kerede çizilenle aynı yoldan geçer", () => {
    const points = Array.from({ length: 9 }, (_, i) => ({ x: i * 10, y: (i % 3) * 7 }));
    const draw = (parts: [number, number, boolean][]) => {
      const calls: string[] = [];
      let pen = "";
      const g = {
        beginPath() {}, stroke() {},
        moveTo(x: number, y: number) { if (pen && pen !== `${x},${y}`) calls.push("kopuk"); pen = `${x},${y}`; },
        lineTo(x: number, y: number) { calls.push(`L${x},${y}`); },
        quadraticCurveTo(a: number, b: number, x: number, y: number) { calls.push(`Q${a},${b},${x},${y}`); pen = `${x},${y}`; },
      };
      for (const [from, to, last] of parts) curve(g, points.slice(0, to), from, last);
      return calls;
    };
    expect(draw([[0, 1, false], [1, 4, false], [4, 5, false], [5, 9, true]]).slice(1)).toEqual(draw([[0, 9, true]]));
  });
  it("duran parmağın titremesi söner, hızlı parmak geride kalmaz", () => {
    expect(steady({ x: 0, y: 0 }, { x: 10, y: 0 }, 0, 1 / 60).x).toBeLessThan(2.5);
    expect(steady({ x: 0, y: 0 }, { x: 10, y: 0 }, 1.5, 1 / 60).x).toBeGreaterThan(6.5);
  });
});

describe("resmi ve rekoru saklama", () => {
  it("yalnızca PNG kaydedilir, var olanın üstüne yazılmaz", async () => {
    const folder = await mkdtemp(path.join(tmpdir(), "jarvis-resim-"));
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2]);
    const now = new Date(2026, 11, 25, 9, 5, 3);
    expect((await savePicture(folder, png, now)).ok).toBe(true);
    expect((await savePicture(folder, png, now)).ok).toBe(false);
    expect((await savePicture(folder, new Uint8Array([1, 2, 3]), now)).ok).toBe(false);
    expect((await savePicture(folder, "../kotu", now)).ok).toBe(false);
    expect(await readdir(path.join(folder, "JARVIS"))).toEqual(["Boyama 2026-12-25 09.05.03.png"]);
    await rm(folder, { recursive: true });
  });
  it("bozuk rekor kaydı atılır", () => {
    const { games } = reviveState({ games: { balon: { best: 12.4, level: 7, plays: 2 }, meyve: null, "../x": { best: 1 }, ritim: { best: -5, level: "a" } } }, "desktop");
    expect(games).toEqual({ balon: { best: 12, level: 1, plays: 2 }, ritim: { best: 0, level: 0, plays: 0 } });
    expect(reviveState({}, "desktop").games).toEqual({});
  });
});

it("sesler duyulur, kırpılmaz ve geçerli dosyadır", async () => {
  for (const name of ["pop", "gold", "bad", "slice", "whoosh", "star", "hit", "tick", "go", "win", "end", "brush", "fill", "save", "undo", "tok", "zil"] as const) {
    const peak = pcmOf(name).reduce((a, b) => Math.max(a, Math.abs(b)), 0);
    expect(peak, name).toBeGreaterThan(0.03);
    // Arayüz sesleri kadar kısık: en gürü -14 dB
    expect(peak, name).toBeLessThan(0.21);
  }
  const bytes = new Uint8Array(await wav(new Float32Array(10)).arrayBuffer());
  expect(String.fromCharCode(...bytes.slice(0, 4), ...bytes.slice(8, 16))).toBe("RIFFWAVEfmt ");
  expect(bytes).toHaveLength(64);
});
