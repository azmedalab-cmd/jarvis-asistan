import { describe, expect, it } from "vitest";
import { Hands, poseOf, raised, thumbDown, type Box, type HandEvent, type Point } from "../src/camera/hands";
import { describeRoom, expressionOf, Face, Guard, motionBetween, pickCamera } from "../src/camera/see";

const ASPECT = 4 / 3;
const SIZE = 0.2;
type Fingers = { thumb?: "side" | "index" | "up" | "down" | "in"; open?: number[] };

/** Yapay el: bilek altta, parmaklar yukarıda. `turn`: 180 derece dönük (klavyedeki el). */
function hand(cx: number, cy: number, { thumb = "in", open = [] }: Fingers, turn = false): Point[] {
  const p: [number, number][] = Array(21).fill([0, 0]);
  [5, 9, 13, 17].forEach((base, i) => {
    const x = (i - 1) * 0.28;
    p[base] = [x, -1];
    const out = open.includes(i);
    p[base + 1] = [x, -1.45];
    p[base + 2] = out ? [x, -1.75] : [x, -1.2];
    p[base + 3] = out ? [x, -2.0] : [x, -0.75];
  });
  const tips = { side: [-1.1, -1.0], index: [p[8]![0] - 0.05, p[8]![1] + 0.12], up: [-0.35, -1.75], down: [-0.35, 0.05], in: [0.05, -0.85] } as const;
  p[1] = [-0.3, -0.25];
  p[2] = [-0.45, -0.5];
  p[3] = [-0.5, -0.75];
  p[4] = [...tips[thumb]] as [number, number];
  const s = turn ? -1 : 1;
  return p.map(([x, y]) => ({ x: cx + (s * x * SIZE) / ASPECT, y: cy + s * (y + 1) * SIZE, z: 0 }));
}
const POINT: Fingers = { open: [0] };
const PINCH: Fingers = { thumb: "index", open: [0] };
const PALM: Fingers = { thumb: "side", open: [0, 1, 2, 3] };
const SCROLL: Fingers = { open: [0, 1] };

/** Eli 20 kare/sn ile oynatır ve çıkan komutları toplar. */
function player() {
  const hands = new Hands();
  let at = 1000;
  const events: HandEvent[] = [];
  const states: string[] = [];
  const play = (frames: number, of: (i: number) => Point[][], extra: { quiet?: number; blocked?: Box[] } = {}) => {
    for (let i = 0; i < frames; i++) {
      const r = hands.update({ hands: of(i), aspect: ASPECT, at: (at += 50), quiet: extra.quiet ?? 60_000, blocked: extra.blocked ?? [] });
      if (r.event) events.push(r.event);
      states.push(r.state);
    }
  };
  return { play, events, states, moves: () => events.filter((e) => e.x !== undefined), of: (k: keyof HandEvent) => events.filter((e) => e[k] !== undefined).map((e) => e[k]) };
}

describe("el duruşları", () => {
  it.each([
    [POINT, "point"], [PINCH, "pinch"], [SCROLL, "scroll"], [PALM, "palm"],
    [{ thumb: "up" }, "up"], [{ thumb: "down" }, "rest"], [{}, "rest"], [{ open: [0, 3] }, "rest"],
  ] as [Fingers, string][])("%o → %s", (fingers, want) => expect(poseOf(hand(0.5, 0.5, fingers), ASPECT)).toBe(want));
  it("başparmak aşağı yalnızca yukarıda, belirgin yapılınca sayılır", () => {
    // Bilek yukarıda, yumruk ortada, başparmak en altta
    const down = hand(0.5, 0.4, { thumb: "up" }, true);
    expect([raised(down, ASPECT), thumbDown(down, ASPECT), poseOf(down, ASPECT)]).toEqual([false, true, "down"]);
    expect(thumbDown(hand(0.5, 0.75, { thumb: "up" }, true), ASPECT)).toBe(false);
    for (const f of [POINT, PALM, {}, { thumb: "side" }] as Fingers[]) expect(thumbDown(hand(0.5, 0.4, f, true), ASPECT)).toBe(false);
  });
  it("klavyedeki el havada sayılmaz", () => {
    expect(raised(hand(0.5, 0.5, POINT), ASPECT)).toBe(true);
    expect(raised(hand(0.5, 0.5, POINT, true), ASPECT)).toBe(false);
    expect(raised(hand(0.5, 0.97, POINT), ASPECT)).toBe(false);
  });
});

describe("el kontrolü", () => {
  it("işaret parmağı imleci aynadaki gibi gezdirir", () => {
    const p = player();
    p.play(12, () => [hand(0.7, 0.5, POINT)]);
    p.play(60, (i) => [hand(0.7 - Math.min(i, 40) * 0.01, 0.5, POINT)]);
    const x = p.moves().map((e) => e.x!);
    expect(x[0]!).toBeLessThan(0.35);
    expect(x.at(-1)!).toBeGreaterThan(0.85);
    expect(p.of("button")).toEqual([]);
  });
  it("başparmakla birleştirmek yerinde tıklar", () => {
    const p = player();
    p.play(20, () => [hand(0.5, 0.5, POINT)]);
    const before = p.moves().at(-1)!;
    p.play(6, () => [hand(0.503, 0.498, PINCH)]);
    p.play(6, () => [hand(0.5, 0.5, POINT)]);
    expect(p.of("button")).toEqual(["down", "up"]);
    const down = p.events.findIndex((e) => e.button === "down");
    const up = p.events.findIndex((e) => e.button === "up");
    expect(p.events.slice(down, up).every((e) => e.x === undefined || Math.abs(e.x - before.x!) < 0.02)).toBe(true);
  });
  it("birleşik tutup gezdirmek sürükler; el kaybolursa düğme bırakılır", () => {
    const p = player();
    p.play(20, () => [hand(0.6, 0.5, POINT)]);
    p.play(20, (i) => [hand(0.6 - i * 0.01, 0.5, PINCH)]);
    expect(p.of("button")).toEqual(["down"]);
    expect(p.moves().at(-1)!.x! - p.moves()[5]!.x!).toBeGreaterThan(0.2);
    p.play(3, () => []);
    expect(p.of("button")).toEqual(["down"]);
    p.play(5, () => []);
    expect(p.of("button")).toEqual(["down", "up"]);
  });
  it("iki parmak kaydırır, yukarısı yukarı", () => {
    const p = player();
    p.play(12, () => [hand(0.5, 0.6, SCROLL)]);
    expect(p.of("wheel")).toEqual([]);
    p.play(20, () => [hand(0.5, 0.48, SCROLL)]);
    expect(p.of("wheel").length).toBeGreaterThan(3);
    expect((p.of("wheel") as number[]).every((n) => n > 0)).toBe(true);
  });
  it("açık el bir kez duraklatır, savurmak şarkı değiştirir", () => {
    const p = player();
    p.play(80, () => [hand(0.5, 0.5, PALM)]);
    expect(p.of("key")).toEqual(["play_pause"]);
    const q = player();
    q.play(12, () => [hand(0.7, 0.5, PALM)]);
    q.play(8, (i) => [hand(0.7 - i * 0.05, 0.5, PALM)]);
    q.play(30, () => [hand(0.35, 0.5, PALM)]);
    expect(q.of("key")).toEqual(["next"]);
  });
  it("başparmak sesi değiştirir", () => {
    const p = player();
    p.play(40, () => [hand(0.5, 0.5, { thumb: "up" })]);
    expect(new Set(p.of("key"))).toEqual(new Set(["volume_up"]));
    expect(p.of("key").length).toBeGreaterThan(3);
  });
});

describe("eller klavyede ya da faredeyken", () => {
  it("parmaklar aşağı dönükse hiçbir şey yapmaz", () => {
    const p = player();
    p.play(60, (i) => [hand(0.4 + i * 0.003, 0.6, i % 2 ? POINT : PINCH, true), hand(0.7, 0.6, PALM, true)]);
    expect(p.events).toEqual([]);
    expect(new Set(p.states)).toEqual(new Set(["none"]));
  });
  it("gerçek fare ya da klavye kullanılırken bekler", () => {
    const p = player();
    p.play(40, () => [hand(0.5, 0.5, POINT)], { quiet: 200 });
    expect(p.events).toEqual([]);
    expect(p.states.at(-1)).toBe("busy");
  });
  it("sürüklerken fareye dokunulursa düğmeyi hemen bırakır", () => {
    const p = player();
    p.play(20, () => [hand(0.5, 0.5, POINT)]);
    p.play(6, () => [hand(0.5, 0.5, PINCH)]);
    p.play(4, () => [hand(0.5, 0.5, PINCH)], { quiet: 10 });
    expect(p.of("button")).toEqual(["down", "up"]);
  });
  it("klavyenin ya da farenin üstündeki eli saymaz", () => {
    const p = player();
    p.play(40, () => [hand(0.5, 0.6, POINT)], { blocked: [{ x: 0.3, y: 0.5, width: 0.4, height: 0.3 }] });
    expect(p.events).toEqual([]);
  });
  it("bir el klavyedeyken havadaki öbür el çalışır", () => {
    const p = player();
    p.play(30, () => [hand(0.3, 0.7, PALM, true), hand(0.6, 0.45, POINT)]);
    expect(p.moves().length).toBeGreaterThan(10);
  });
  it("önünden geçen el komut sayılmaz", () => {
    const p = player();
    p.play(6, () => [hand(0.5, 0.5, POINT)]);
    p.play(10, () => []);
    expect(p.events).toEqual([]);
  });
});

describe("yüz, hareket ve oda", () => {
  const face = (scores: Record<string, number>) => expressionOf((n) => scores[n] ?? 0);
  it("ifadeyi okur", () => {
    expect(face({ mouthSmileLeft: 0.7, mouthSmileRight: 0.6 })).toBe("smile");
    expect(face({ eyeBlinkLeft: 0.8, eyeBlinkRight: 0.7 })).toBe("closed");
    expect(face({ eyeBlinkLeft: 0.8, eyeBlinkRight: 0.1 })).toBe("wink");
    expect(face({ jawOpen: 0.5, browInnerUp: 0.6 })).toBe("surprise");
    expect(face({ browDownLeft: 0.6, browDownRight: 0.6 })).toBe("frown");
    expect(face({})).toBe("calm");
    const f = new Face();
    expect([f.update("smile"), f.update("smile"), f.update("closed"), f.update("smile"), f.update("smile")]).toEqual([null, "smile", "smile", "smile", "smile"]);
  });
  it("ışık değişimini hareket saymaz", () => {
    const a = new Uint8Array(1000).fill(80);
    expect(motionBetween(a, new Uint8Array(1000).fill(140))).toBe(0);
    expect(motionBetween(a, a.map((v, i) => (i < 100 ? 200 : v)))).toBeCloseTo(0.1);
  });
  it("nöbet: çıkış süresini bekler, dakikada bir haber verir, sayar", () => {
    const g = new Guard(20_000);
    const told: number[] = [];
    const go = (from: number, to: number, motion: number) => {
      for (let t = from; t < to; t += 300) if (g.update(motion, t)) told.push(t);
    };
    go(0, 20_000, 0.2);
    expect(told).toEqual([]);
    go(20_000, 40_000, 0);
    go(40_000, 45_000, 0.1);
    go(45_000, 200_000, 0);
    go(200_000, 201_000, 0.1);
    expect(told.length).toBe(2);
    expect(g.report((t) => String(t))).toContain("2 kez hareket gördüm");
    expect(new Guard(0).report(String)).toContain("Hiç hareket görmedim");
  });
  it("eşyaları sayar, tek karelik yanlışı atar", () => {
    const f = (...labels: string[]) => labels.map((label) => ({ label, score: 0.7 }));
    expect(describeRoom([f("chair", "chair", "bed"), f("chair", "chair", "bed", "airplane"), f("chair", "chair", "cat"), f("chair", "chair", "bed"), f("bed"), f("chair", "chair", "bed")])).toBe("İki sandalye ve bir yatak görüyorum.");
    expect(describeRoom([[], [], []])).toContain("göremedim");
  });
  it("önce takılı kamerayı seçer", () => {
    const list = ["OBS Virtual Camera", "Integrated Camera", "USB Camera"].map((label) => ({ label, deviceId: label }));
    expect(pickCamera(list, "")!.label).toBe("USB Camera");
    expect(pickCamera(list.slice(0, 2), "")!.label).toBe("Integrated Camera");
    expect(pickCamera(list.slice(0, 1), "")).toBeUndefined();
    expect(pickCamera(list, "yok")).toBeUndefined();
  });
});
