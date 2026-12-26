import { describe, expect, it, vi } from "vitest";
import { actionOf, cleanGestures, describeGestures, HAND_GESTURES } from "../src/camera/gestures";
import { Camera, type CameraDeps } from "../src/camera/camera";
import { Hands, poseOf, raised, thumbUp, type Box, type HandEvent, type Point, type Pose } from "../src/camera/hands";
import { AWAY_MS, describeDesk, describeHeld, describeRoom, expressionOf, Face, Guard, headOf, headText, motionBetween, Usual, Nod, pickCamera, Presence, Seat } from "../src/camera/see";
import { agreement, lines, readPaper, sharpness, tongue, type PaperRead } from "../src/camera/paper";
import { postureOf, typical, type Posture } from "../src/camera/posture";
import { bendsOf } from "../src/camera/bones";
import { shrink, Trail } from "../src/camera/flow";
import { ahead, angleAt, arrival, BODY, BodyTrack, Lips, Motion, StageHands, turnOf, type Side, type StageFrame, type StageInput } from "../src/camera/stage";
import { StudioHands, type StudioInput } from "../src/camera/studio";
import { DEFAULT_SETTINGS, mergeSettings } from "../src/core/store";
import type { Sheet } from "../src/core/sheet";
import type { Lang } from "../src/core/types";
import samples from "./hands.fixture.json";

const ASPECT = 4 / 3;
const SIZE = 0.2;
type Fingers = { thumb?: "side" | "index" | "middle" | "up" | "in"; open?: number[]; half?: number; tip?: number };

/** Yapay el: bilek altta, parmaklar yukarıda. `turn`: 180 derece dönük (klavyedeki el). */
function hand(cx: number, cy: number, { thumb = "in", open = [], half, tip = -1.42 }: Fingers, turn = false): Point[] {
  const p: [number, number][] = Array(21).fill([0, 0]);
  [5, 9, 13, 17].forEach((base, i) => {
    const x = (i - 1) * 0.28;
    p[base] = [x, -1];
    const out = open.includes(i);
    p[base + 1] = [x, -1.45];
    p[base + 2] = out ? [x, -1.75] : [x, -1.2];
    p[base + 3] = i === half ? [x, tip] : out ? [x, -2.0] : [x, -0.75];
  });
  const tips = { side: [-1.1, -1.0], index: [p[8]![0] - 0.05, p[8]![1] + 0.12], middle: [p[12]![0] - 0.05, p[12]![1] + 0.12], up: [-0.35, -1.75], in: [0.05, -0.85] } as const;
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
const RIGHT: Fingers = { thumb: "middle", open: [0], half: 1 };
const VOLUME: Fingers = { open: [0, 1, 2] };
const OK: Fingers = { thumb: "index", open: [1, 2, 3], half: 0 };
const ROCK: Fingers = { open: [0, 3] };
const CALL: Fingers = { thumb: "side", open: [3] };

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
  return { hands, play, events, states, moves: () => events.filter((e) => e.x !== undefined), of: (k: keyof HandEvent) => events.filter((e) => e[k] !== undefined).map((e) => e[k]) };
}

describe("el duruşları", () => {
  it.each([
    [POINT, "point"], [SCROLL, "scroll"], [VOLUME, "volume"], [{ open: [0, 1, 3] }, "volume"], [PALM, "palm"], [ROCK, "rock"], [CALL, "call"], [OK, "ok"], [{ thumb: "up" }, "thumb"], [{}, "rest"], [{ open: [1] }, "rest"],
  ] as [Fingers, Pose][])("%o → %s", (fingers, want) => expect(poseOf(hand(0.5, 0.5, fingers), ASPECT)).toBe(want));
  it("tıklama ve sağ tıklama yalnızca imleci gösterirken başlar", () => {
    expect([PINCH, RIGHT].map((f) => poseOf(hand(0.5, 0.5, f), ASPECT, "point"))).toEqual(["pinch", "right"]);
    expect([PINCH, RIGHT].map((f) => poseOf(hand(0.5, 0.5, f), ASPECT, "rest"))).not.toContain("pinch");
    // Öbür parmaklar açık kalsa da imleç gösteren el tıklar.
    expect(poseOf(hand(0.5, 0.5, OK), ASPECT, "point")).toBe("pinch");
  });
  it("gerçek elde ölçülen kıvrımlarda tıklamayı yumruktan, sağ tıklamayı imleçten ayırır", () => {
    const seen = (f: Fingers, now: Pose = "point") => poseOf(hand(0.5, 0.5, f), ASPECT, now);
    // Tıklarken işaret parmağının oranı 0,88'e iner; yumrukta 0,84'ü geçmez.
    expect(seen({ thumb: "index", half: 0, tip: -1.3 })).toBe("pinch");
    expect(seen({ thumb: "index", half: 0, tip: -1.18 }, "pinch")).toBe("pinch");
    expect(seen({ thumb: "index", half: 0, tip: -1.1 })).toBe("rest");
    // Yüzük parmağı kalkınca serçe de yarıya kadar kalkar (oranı 1,11); tam açık serçe açık eldir.
    const three = (tip: number): Fingers => ({ open: [0, 1, 2], half: 3, tip });
    expect([seen(three(-1.55), "rest"), seen(three(-1.62), "rest"), seen(three(-1.9), "rest")]).toEqual(["volume", "volume", "palm"]);
    // Başparmağı kapalı orta parmağın üstünde duran el imleci gösterir; orta parmak öne uzanınca sağ tıklar.
    const middle = (tip: number): Fingers => ({ thumb: "middle", open: [0], half: 1, tip });
    expect([seen(middle(-1.0)), seen(middle(-1.09)), seen(middle(-1.2)), seen(middle(-1.0), "right")]).toEqual(["point", "right", "right", "right"]);
  });
  it("modelin gerçek çıktılarında duruşları tanır", () => {
    // Çizilmiş 3B elin farklı açı ve uzaklıklarda MediaPipe'tan geçirilmiş hâli
    const read = samples.map(({ pose, view, points }) => {
      const h = Array.from({ length: 21 }, (_, i): Point => ({ x: points[i * 3]! / 1000, y: points[i * 3 + 1]! / 1000, z: points[i * 3 + 2]! / 1000 }));
      const seen = poseOf(h, ASPECT, pose === "pinch" || pose === "right" ? "point" : "rest");
      return { pose, view, seen, up: raised(h, ASPECT) || thumbUp(h, ASPECT) };
    });
    const wrong = read.filter((r) => r.seen !== r.pose || (r.pose !== "rest" && !r.up));
    expect(wrong.length / read.length, JSON.stringify(wrong)).toBeLessThan(0.12);
    // Yumruk dinlenmedir: hiçbir açıda komut sayılmaz.
    expect(read.filter((r) => r.pose === "rest" && r.seen !== "rest")).toEqual([]);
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
    // Hızla taşırken el 0,4 saniyeye kadar bulanıklaşıp kaybolur; taşınan şey yarı yolda bırakılmaz.
    p.play(8, () => []);
    expect(p.of("button")).toEqual(["down"]);
    p.play(4, () => []);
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
  it("dururken titremez, yavaş çizilen yolu izler", () => {
    let n = 7;
    const noise = () => ((n = (n * 16807) % 2147483647) / 2147483647 - 0.5) * 0.005;
    const p = player();
    p.play(20, () => [hand(0.5, 0.5, POINT)]);
    const before = p.moves().length;
    p.play(60, () => [hand(0.5 + noise(), 0.5 + noise(), POINT)]);
    const still = p.moves().slice(before).map((e) => e.x!);
    // 3 saniye boyunca elde ±1,6 piksellik oynama: imleç en çok ekranın binde altısı kadar (1920'de 12 piksel) gezer.
    expect(Math.max(0, ...still) - Math.min(1, ...still)).toBeLessThan(0.006);
    const from = p.moves().at(-1)!.x!;
    p.play(40, (i) => [hand(0.5 - i * 0.001, 0.5, POINT)]);
    // El çok yavaşken imleç yarı hızla gider: küçük düğmeye yanaşmak kolay olsun.
    const slow = p.moves().at(-1)!.x! - from;
    expect(slow).toBeGreaterThan(0.034);
    expect(slow).toBeLessThan(0.055);
  });
  it("hızlı elde imleç bire bir gider, hedefi aşmaz ve hemen yerine oturur", () => {
    const p = player();
    p.play(20, () => [hand(0.65, 0.5, POINT)]);
    const ease = (u: number) => (u >= 1 ? 1 : u * u * u * (10 - 15 * u + 6 * u * u));
    p.play(30, (i) => [hand(0.65 - 0.26 * ease((i + 1) / 10), 0.5, POINT)]);
    const path = p.moves().map((e) => e.x!);
    // Elin 0,26'lık yolu, 0,52'lik alanda ekranın yarısıdır.
    expect(path.at(-1)! - path[0]!).toBeGreaterThan(0.44);
    expect(Math.max(...path) - path.at(-1)!).toBeLessThan(0.006);
  });
  it("işaret parmağını kıvırarak tutmak da sürükler, elini yumruğa kapatmak tıklamaz", () => {
    // Gerçek elde: tutarken baş-işaret 0,17, baş-orta 0,59; yumrukta 0,13 ve 0,44.
    const curled = (x: number, far: number) => {
      const h = hand(x, 0.5, { thumb: "index", half: 0, tip: -1.0 });
      const middle = h[12]!;
      h[12] = { ...middle, x: middle.x + (far * SIZE) / ASPECT };
      return h;
    };
    const hold = player();
    hold.play(20, () => [hand(0.6, 0.5, POINT)]);
    hold.play(20, (i) => [curled(0.6 - i * 0.01, 0.35)]);
    expect(hold.of("button")).toEqual(["down"]);
    const fist = player();
    fist.play(20, () => [hand(0.6, 0.5, POINT)]);
    fist.play(20, () => [curled(0.6, 0)]);
    expect(fist.of("button")).toEqual([]);
  });
  it("tek karede görünen kısa dokunuş tıklar, az açılan parmak düğmeyi bırakır", () => {
    const p = player();
    p.play(20, () => [hand(0.5, 0.5, POINT)]);
    p.play(1, () => [hand(0.5, 0.5, PINCH)]);
    p.play(8, () => [hand(0.5, 0.5, POINT)]);
    expect(p.of("button")).toEqual(["down", "up"]);
    // Baş parmak, işaret parmağından yalnızca yarım el boyu uzaklaşır.
    p.play(4, () => [hand(0.5, 0.5, PINCH)]);
    p.play(4, () => {
      const h = hand(0.5, 0.5, PINCH);
      h[4] = { ...h[4]!, x: h[4]!.x - (0.48 * SIZE) / ASPECT };
      return [h];
    });
    expect(p.of("button")).toEqual(["down", "up", "down", "up"]);
  });
  it("parmaklar birleşirken imleç kaymaz, sürükleme sıçramadan başlar", () => {
    const p = player();
    const near = (k: number, x: number) => {
      const h = hand(x, 0.5, POINT);
      const to = hand(x, 0.5, PINCH)[4]!;
      h[4] = { x: h[4]!.x + (to.x - h[4]!.x) * k, y: h[4]!.y + (to.y - h[4]!.y) * k, z: 0 };
      return h;
    };
    p.play(20, () => [hand(0.5, 0.5, POINT)]);
    const before = p.moves().at(-1)!.x!;
    // Başparmak yaklaşırken el de biraz kayar.
    p.play(4, (i) => [near((i + 1) / 5, 0.5 - i * 0.002)]);
    p.play(4, () => [hand(0.492, 0.5, PINCH)]);
    const down = p.events.find((e) => e.button === "down")!;
    expect(Math.abs(down.x! - before)).toBeLessThan(0.012);
    const start = p.events.length;
    p.play(30, (i) => [hand(0.492 - i * 0.004, 0.5, PINCH)]);
    const path = [down.x!, ...p.events.slice(start).flatMap((e) => (e.x === undefined ? [] : [e.x]))];
    expect(Math.max(...path.slice(1).map((x, i) => x - path[i]!))).toBeLessThan(0.03);
    expect(path.at(-1)! - path[0]!).toBeGreaterThan(0.12);
  });
  it("orta parmak da başparmağa değince sürükleme kopmaz", () => {
    const p = player();
    p.play(20, () => [hand(0.6, 0.5, POINT)]);
    p.play(20, (i) => {
      const h = hand(0.6 - i * 0.01, 0.5, PINCH);
      // Taşırken orta parmak başparmağa işaretten de yakın gelir.
      if (i > 5) h[12] = { ...h[4]! };
      return [h];
    });
    expect(p.of("button")).toEqual(["down"]);
  });
  it("indirilen elin kapanan parmakları tıklamaz, el durunca tıklar", () => {
    const p = player();
    p.play(20, () => [hand(0.5, 0.35, POINT)]);
    p.play(3, (i) => [hand(0.5, 0.35 + i * 0.04, POINT)]);
    p.play(5, (i) => [hand(0.5, 0.47 + i * 0.04, PINCH)]);
    expect(p.of("button")).toEqual([]);
    p.play(8, () => [hand(0.5, 0.63, PINCH)]);
    expect(p.of("button")).toEqual(["down"]);
  });
  /** Modelin gerçek çıktısından iki duruşun arası; `shake`: noktaların okuma gürültüsü */
  const between = (to: string, k: number, y = 0.5, shake = 0) => {
    const [a, b] = ["point", to].map((pose) => samples.find((s) => s.pose === pose && s.view === "{}")!.points) as [number[], number[]];
    return Array.from({ length: 21 }, (_, i): Point => {
      const [px, py, pz] = [0, 1, 2].map((c) => (a[i * 3 + c]! - a[27 + c]! + (b[i * 3 + c]! - b[27 + c]! - a[i * 3 + c]! + a[27 + c]!) * k) / 1000) as [number, number, number];
      return { x: 0.5 + px + shake, y: y + py - shake, z: pz };
    });
  };
  it("durduğu yerde birden kapanan parmaklar tam değmese de tıklar; yavaş yaklaşan ve tam kapanmayan başparmak tıklamaz", () => {
    const quick = player();
    quick.play(15, () => [between("pinch", 0)]);
    // Değme oranı en yakın anda 0,53: eskiden 0,48'in altı istenirdi. Dokunuş iki kare sürer.
    quick.play(14, (i) => [between("pinch", [0.4, 0.82, 0.82, 0.3][i] ?? 0)]);
    expect(quick.of("button")).toEqual(["down", "up"]);
    const blink = player();
    blink.play(15, () => [between("pinch", 0)]);
    blink.play(14, (i) => [between("pinch", [0.45, 0.85, 0.4][i] ?? 0)]);
    expect(blink.of("button")).toEqual(["down", "up"]);
    const slow = player();
    slow.play(15, () => [between("pinch", 0)]);
    slow.play(60, (i) => [between("pinch", 0.8 * Math.min(1, i / 30))]);
    slow.play(20, () => [between("pinch", 0)]);
    slow.play(20, (i) => [between("pinch", [0.35, 0.6, 0.6, 0.3][i] ?? 0)]);
    expect(slow.of("button")).toEqual([]);
  });
  it("gösterirken yumruğa kapanan el tıklamaz", () => {
    for (const frames of [3, 5, 8]) {
      const p = player();
      p.play(15, () => [between("point", 0)]);
      p.play(30, (i) => [between("rest", Math.min(1, (i + 1) / frames))]);
      expect(p.of("button"), `${frames} kare`).toEqual([]);
    }
  });
  it("titreyen elde imleç yatışır, hedefe yine varır", () => {
    let n = 11;
    const noise = () => ((n = (n * 16807) % 2147483647) / 2147483647 - 0.5) * 0.016;
    const p = player();
    p.play(40, () => [hand(0.5 + noise(), 0.5 + noise(), POINT)]);
    const before = p.moves().length;
    p.play(60, () => [hand(0.5 + noise(), 0.5 + noise(), POINT)]);
    const still = p.moves().slice(before).map((e) => e.x!);
    expect(Math.max(0, ...still) - Math.min(1, ...still)).toBeLessThan(0.012);
    p.play(30, (i) => [hand(0.5 - 0.2 * Math.min(1, i / 12) + noise(), 0.5 + noise(), POINT)]);
    expect(p.moves().at(-1)!.x!).toBeGreaterThan(0.82);
  });
  it("iki kez birleştirmek aynı yere çift tıklar", () => {
    const p = player();
    p.play(20, () => [hand(0.5, 0.5, POINT)]);
    for (const x of [0.5, 0.505]) {
      p.play(4, () => [hand(x, 0.5, PINCH)]);
      p.play(4, () => [hand(x + 0.004, 0.502, POINT)]);
    }
    const clicks = p.events.filter((e) => e.button === "down");
    expect(p.of("button")).toEqual(["down", "up", "down", "up"]);
    expect([clicks[1]!.x, clicks[1]!.y]).toEqual([clicks[0]!.x, clicks[0]!.y]);
  });
  it("orta parmakla birleştirmek bir kez sağ tıklar", () => {
    const p = player();
    p.play(20, () => [hand(0.5, 0.5, POINT)]);
    p.play(20, () => [hand(0.5, 0.5, RIGHT)]);
    p.play(10, () => [hand(0.5, 0.5, POINT)]);
    expect(p.of("button")).toEqual(["right"]);
  });
  it("çift tıklarken orta parmağın yanından geçen başparmak sağ tıklamaz", () => {
    const p = player();
    p.play(12, () => [hand(0.5, 0.5, POINT)]);
    for (let n = 0; n < 2; n++) {
      p.play(5, () => [hand(0.5, 0.5, PINCH)]);
      p.play(4, () => [hand(0.5, 0.5, RIGHT)]);
    }
    p.play(10, () => [hand(0.5, 0.5, POINT)]);
    expect(p.of("button")).toEqual(["down", "up", "down", "up"]);
    // Orta parmak değmeyi sürdürürse sağ tıklama yine olur.
    p.play(6, () => [hand(0.5, 0.5, RIGHT)]);
    expect(p.of("button").at(-1)).toBe("right");
  });
  it("açık elden işarete geçerken kapanan parmaklar sağ tıklamaz", () => {
    const p = player();
    p.play(12, () => [hand(0.5, 0.5, PALM)]);
    p.play(4, () => [hand(0.5, 0.5, POINT)]);
    p.play(4, () => [hand(0.5, 0.5, RIGHT)]);
    p.play(12, () => [hand(0.5, 0.5, POINT)]);
    expect(p.of("button")).toEqual([]);
  });
  it("üç parmak yükselince sesi açar, alçalınca kısar", () => {
    const keys = (to: number) => {
      const p = player();
      p.play(20, () => [hand(0.5, 0.5, VOLUME)]);
      expect(p.events).toEqual([]);
      p.play(30, () => [hand(0.5, to, VOLUME)]);
      return p.of("key");
    };
    expect(new Set(keys(0.38))).toEqual(new Set(["volume_up"]));
    expect(new Set(keys(0.62))).toEqual(new Set(["volume_down"]));
    expect(keys(0.35).length).toBeGreaterThan(keys(0.44).length);
  });
  describe("yumruk", () => {
    const FIST: Fingers = {};
    /** Açık el durur, `way` kadar inerek kapanır, sonra bekler; çıkan hareketler */
    const close = (open: number, way = 0, from: Fingers = PALM, y = 0.45) => {
      const p = player();
      p.play(open, () => [hand(0.5, y, from)]);
      p.play(12, (i) => [hand(0.5, y + (way * Math.min(i + 1, 8)) / 8, FIST)]);
      return p;
    };
    const kinds = (p: ReturnType<typeof player>) => p.events.filter((e) => e.gesture).map((e) => e.gesture! + (e.opened ? " açıldı" : ""));
    it("havada açık duran el kapanınca durdurur, açılınca sürdürür; açık el ayrıca komut vermez", () => {
      const p = close(18);
      expect(kinds(p)).toEqual(["fist"]);
      p.play(60, () => [hand(0.5, 0.45, PALM)]);
      expect(kinds(p)).toEqual(["fist", "fist açıldı"]);
      p.play(12, () => [hand(0.5, 0.45, FIST)]);
      p.play(10, () => [hand(0.5, 0.45, PALM)]);
      expect(kinds(p)).toEqual(["fist", "fist açıldı", "fist", "fist açıldı"]);
    });
    it("inen, masada duran ve az önce kalkan elin kapanması sayılmaz", () => {
      expect([kinds(close(18, 0.3)), kinds(close(18, 0.12)), kinds(close(18, 0, PALM, 0.8)), kinds(close(9))]).toEqual([[], [], [], []]);
    });
    it("imleçten, tıklamadan, kaydırmadan ve ses ayarından çıkarken kapanan el sayılmaz", () => {
      for (const from of [POINT, PINCH, SCROLL, VOLUME]) expect(kinds(close(18, 0, from))).toEqual([]);
      const p = player();
      p.play(20, () => [hand(0.5, 0.45, POINT)]);
      p.play(10, () => [hand(0.5, 0.45, PALM)]);
      p.play(12, () => [hand(0.5, 0.45, FIST)]);
      expect(kinds(p)).toEqual([]);
    });
    it("açık el komutunu verdiyse kapanması ikinci komut olmaz", () => {
      expect(kinds(close(60))).toEqual(["palm"]);
    });
    it("yumruk yapıp indirince sürdürmez; inerken açılsa da", () => {
      const p = close(18);
      p.play(10, (i) => [hand(0.5, 0.45 + i * 0.05, i > 3 ? PALM : FIST)]);
      expect(kinds(p)).toEqual(["fist"]);
    });
    it("duran elin tek kare başka yerde görülmesi yumruğu kaçırmaz, açık elin süresini de uzatmaz", () => {
      const jump = (at: number) => (i: number) => [hand(0.5, i === at ? 0.55 : 0.45, PALM)];
      const p = player();
      p.play(24, jump(15));
      p.play(12, () => [hand(0.5, 0.45, FIST)]);
      expect(kinds(p)).toEqual(["fist"]);
      const wait = (of: (i: number) => Point[][]) => {
        const q = player();
        for (let i = 0; i < 90; i++) {
          q.play(1, () => of(i));
          if (q.events.length) return i;
        }
        return Infinity;
      };
      const calm = wait(jump(-1));
      expect([wait(jump(15)), wait(jump(calm))]).toEqual([calm, calm + 1]);
      // Gerçekten yer değiştiren elin durması baştan sayılır.
      expect(wait((i) => [hand(0.5, i < 20 ? 0.45 : 0.55, PALM)])).toBeGreaterThan(calm + 10);
    });
    it("yumruğun işi yoksa açık el eskisi gibi çalışır", () => {
      const p = player();
      (p.hands as Hands).fists = false;
      p.play(18, () => [hand(0.5, 0.45, PALM)]);
      p.play(12, () => [hand(0.5, 0.45, FIST)]);
      p.play(40, () => [hand(0.5, 0.45, PALM)]);
      expect(kinds(p)).toEqual(["palm"]);
    });
  });
  it("açık el bir kez sayılır; oynayan el sayılmaz", () => {
    const p = player();
    p.play(80, () => [hand(0.5, 0.5, PALM)]);
    expect(p.of("gesture")).toEqual(["palm"]);
    const q = player();
    q.play(80, (i) => [hand(0.5 + Math.sin(i / 3) * 0.06, 0.5, PALM)]);
    expect(q.of("gesture")).toEqual([]);
  });
  it("yana dönük açık el komut sayılmaz; avuç kameraya dönünce sayılır", () => {
    const turned = (degrees: number) => {
      const h = hand(0.5, 0.45, PALM);
      const a = (degrees * Math.PI) / 180;
      return h.map((p) => ({ x: h[0]!.x + (p.x - h[0]!.x) * Math.cos(a), y: p.y, z: (p.x - h[0]!.x) * Math.sin(a) }));
    };
    const hold = (degrees: number) => {
      const p = player();
      p.play(60, () => [turned(degrees)]);
      expect(p.states).toContain("palm");
      return p;
    };
    expect([0, 25, -25].map((d) => hold(d).of("gesture"))).toEqual([["palm"], ["palm"], ["palm"]]);
    expect([45, -50].map((d) => hold(d).of("gesture"))).toEqual([[], []]);
    const p = hold(50);
    p.play(30, () => [turned(10)]);
    expect(p.of("gesture")).toEqual(["palm"]);
  });
  it.each([
    ["swipe_right", (i: number) => [0.7 - Math.min(i, 7) * 0.05, 0.5]],
    ["swipe_left", (i: number) => [0.3 + Math.min(i, 7) * 0.05, 0.5]],
    ["swipe_up", (i: number) => [0.5, 0.75 - Math.min(i, 7) * 0.05]],
    ["swipe_down", (i: number) => [0.5, 0.4 + Math.min(i, 7) * 0.05]],
  ] as [string, (i: number) => [number, number]][])("açık eli savurmak: %s", (want, way) => {
    const p = player();
    p.play(16, () => [hand(...way(0), PALM)]);
    p.play(40, (i) => [hand(...way(i), PALM)]);
    expect(p.of("gesture")).toEqual([want]);
  });
  it("elin geri dönüşü savurma değildir, aynı yöne ikinci savurma sayılır", () => {
    const p = player();
    const at = (x: number) => [hand(x, 0.5, PALM)];
    p.play(16, () => at(0.7));
    p.play(7, (i) => at(0.7 - i * 0.055));
    p.play(3, () => at(0.37));
    p.play(8, (i) => at(0.37 + i * 0.045));
    p.play(3, () => at(0.7));
    p.play(7, (i) => at(0.7 - i * 0.055));
    p.play(6, () => at(0.37));
    expect(p.of("gesture")).toEqual(["swipe_right", "swipe_right"]);
  });
  it("hızla savrulurken görüntüde kaybolan el savurma sayılır", () => {
    const p = player();
    p.play(16, () => [hand(0.7, 0.5, PALM)]);
    p.play(1, () => [hand(0.66, 0.5, PALM)]);
    p.play(8, () => []);
    p.play(10, () => [hand(0.3, 0.5, PALM)]);
    expect(p.of("gesture")).toEqual(["swipe_right"]);
  });
  it("aşağı savrulup hemen geri dönen el bir kez sayılır", () => {
    const p = player();
    p.play(16, () => [hand(0.5, 0.3, PALM)]);
    p.play(4, (i) => [hand(0.5, 0.42 + i * 0.13, PALM)]);
    p.play(4, (i) => [hand(0.5, 0.68 - i * 0.13, PALM)]);
    p.play(30, () => [hand(0.5, 0.3, PALM)]);
    expect(p.of("gesture")).toEqual(["swipe_down"]);
  });
  // Gerçek kamerayla ölçülen yollar: [ms, x, y]; yalnızca süre olan karede el görünmedi.
  it.each([
    ["sağa, neredeyse durmadan", "swipe_right", [[0, 0.31, 0.57], [78, 0.32, 0.59], [168, 0.38, 0.55], [256], [353, 0.59, 0.56], [450], [540, 0.33, 0.63], [660], [753, 0.51, 0.6], [850, 0.31, 0.63]]],
    ["sola, giderken kaybolarak", "swipe_left", [[0, 0.94, 0.56], [100, 0.96, 0.58], [200], [300], [400], [500, 0.42, 0.6], [600], [700, 0.71, 0.63], [800, 0.75, 0.65], [900, 0.8, 0.64], [1000, 0.87, 0.68]]],
    ["yukarı, önce aşağı gerilerek", "swipe_up", [[0, 0.64, 0.53], [98, 0.64, 0.53], [194, 0.62, 0.52], [290, 0.58, 0.59], [405, 0.57, 0.72], [514, 0.58, 0.69], [597, 0.59, 0.6], [677, 0.62, 0.52], [771, 0.61, 0.52], [868, 0.59, 0.76], [979, 0.62, 0.47], [1096, 0.62, 0.4], [1172], [1267, 0.62, 0.42]]],
  ] as [string, string, number[][]][])("gerçek elin savurması: %s", (_, want, path) => {
    const hands = new Hands();
    const seen = path.map(([ms, x, y]) => hands.update({ hands: x === undefined ? [] : [hand(1 - x, y!, PALM)], aspect: ASPECT, at: 5000 + ms!, quiet: 60_000, blocked: [] }).event?.gesture);
    expect(seen.filter(Boolean)).toEqual([want]);
  });
  it("arka arkaya sola savururken yavaş geri dönüşler sağa sayılmaz", () => {
    // Gerçek kamerayla ölçüldü: gidişte el bulanıklaşıp kaybolur, çoğu kez yalnızca dönüşü görünür.
    const path: number[][] = [[0, 0.85, 0.41], [148], [291, 0.44, 0.46], [447], [592, 0.83, 0.4], [652, 0.81, 0.4], [735], [801], [901, 0.33, 0.53], [963, 0.37, 0.5], [1041], [1089], [1140], [1235, 0.75, 0.51], [1295, 0.76, 0.51], [1347, 0.75, 0.5], [1393, 0.72, 0.48], [1439], [1489], [1536], [1585], [1645, 0.24, 0.63], [1706, 0.23, 0.66], [1794, 0.3, 0.67], [1839, 0.36, 0.68], [1892, 0.41, 0.68], [1983], [2036, 0.62, 0.58], [2086, 0.62, 0.56], [2144], [2197], [2242], [2299], [2345, 0.24, 0.76], [2386, 0.24, 0.76], [2430, 0.25, 0.77], [2508], [2549], [2591], [2643], [2691, 0.66, 0.64], [2751, 0.68, 0.61], [2819, 0.68, 0.59], [2908], [2976], [3039, 0.29, 0.87], [3091, 0.3, 0.88], [3137, 0.33, 0.87], [3183, 0.38, 0.85], [3237, 0.44, 0.85], [3283], [3360], [3445, 0.65, 0.61], [3507, 0.64, 0.55], [3586], [3631], [3682, 0.22, 0.62], [3778, 0.26, 0.65], [3823, 0.31, 0.64], [3892, 0.38, 0.63], [3982, 0.43, 0.61], [4017], [4067], [4127, 0.72, 0.52], [4179, 0.73, 0.5], [4288, 0.65, 0.49], [4337], [4384], [4441, 0.27, 0.59], [4498, 0.25, 0.6], [4576, 0.32, 0.59], [4627], [4674], [4723], [4792, 0.61, 0.55], [4839, 0.68, 0.58], [4933, 0.74, 0.55], [4979, 0.73, 0.52], [5024, 0.7, 0.5], [5075], [5121], [5185, 0.26, 0.6], [5255, 0.24, 0.61], [5322, 0.25, 0.6], [5379]];
    const hands = new Hands();
    const seen = path.map(([ms, x, y]) => hands.update({ hands: x === undefined ? [] : [hand(1 - x, y!, PALM)], aspect: ASPECT, at: 5000 + ms!, quiet: 60_000, blocked: [] }).event?.gesture).filter(Boolean);
    expect(seen.slice(2).length).toBeGreaterThanOrEqual(3);
    expect(new Set(seen.slice(2))).toEqual(new Set(["swipe_left"]));
  });
  it("başparmağı orta parmağa yaslı duran imleç sağ tıklamaz", () => {
    // Gerçek elde yaslanan başparmak 0,38-0,45, sağ tıklarken 0,11-0,35 el boyu uzaktadır.
    const rest = (far: number) => {
      const h = hand(0.5, 0.5, { thumb: "middle", open: [0], half: 1, tip: -1.2 });
      h[4] = { ...h[12]!, x: h[12]!.x + (far * SIZE) / ASPECT };
      return h;
    };
    const p = player();
    p.play(20, () => [hand(0.5, 0.5, POINT)]);
    p.play(20, () => [rest(0.42)]);
    expect(p.of("button")).toEqual([]);
  });
  it("masada dinlenen açık el müziği durdurmaz", () => {
    const p = player();
    p.play(80, () => [hand(0.5, 0.83, PALM)]);
    expect(p.of("gesture")).toEqual([]);
  });
  it("alçaktan kaldırılan el yukarı savrulmuş sayılmaz", () => {
    const p = player();
    p.play(6, () => [hand(0.5, 0.88, PALM)]);
    p.play(10, (i) => [hand(0.5, 0.86 - i * 0.04, PALM)]);
    p.play(6, () => [hand(0.5, 0.48, PALM)]);
    expect(p.of("gesture")).toEqual([]);
  });
  it("iki elden biri inince kalan el savurma sayılmaz", () => {
    const p = player();
    p.play(20, () => [hand(0.63, 0.57, PALM), hand(0.17, 0.5, PALM)]);
    p.play(40, () => [hand(0.17, 0.5, PALM)]);
    expect(p.of("gesture")).toEqual([]);
  });
  it("indirilen açık el masaüstünü göstermez", () => {
    const p = player();
    p.play(12, () => [hand(0.5, 0.45, PALM)]);
    p.play(12, (i) => [hand(0.5, 0.45 + i * 0.06, PALM)]);
    p.play(20, () => []);
    expect(p.events).toEqual([]);
  });
  it.each([[OK, "ok"], [ROCK, "rock"], [CALL, "call"]] as [Fingers, string][])("%o durunca bir kez sayılır: %s", (f, want) => {
    const p = player();
    p.play(12, () => [hand(0.5, 0.5, f)]);
    expect(p.events).toEqual([]);
    p.play(40, () => [hand(0.5, 0.5, f)]);
    p.play(8, () => [hand(0.5, 0.5, {})]);
    expect(p.events).toEqual([{ gesture: want }]);
  });
  it("başparmak yukarı ilk seferden sonra tekrar olarak sürer", () => {
    const p = player();
    p.play(40, () => [hand(0.5, 0.5, { thumb: "up" })]);
    expect(p.events[0]).toEqual({ gesture: "thumb" });
    expect(p.events.length).toBeGreaterThan(3);
    expect(p.events.slice(1).every((e) => e.gesture === "thumb" && e.repeat)).toBe(true);
  });
  it("iki açık el yakınlaştırır; biri inince müzik durmaz", () => {
    const p = player();
    const two = (gap: number) => [hand(0.5 - gap, 0.5, PALM), hand(0.5 + gap, 0.5, PALM)];
    p.play(20, () => two(0.15));
    expect(p.events).toEqual([]);
    p.play(20, (i) => two(0.15 + i * 0.008));
    expect(new Set(p.of("zoom"))).toEqual(new Set([1]));
    expect(p.of("zoom").length).toBeGreaterThan(3);
    p.play(20, (i) => two(0.3 - i * 0.008));
    expect(p.of("zoom")).toContain(-1);
    const n = p.events.length;
    p.play(60, () => [hand(0.36, 0.5, PALM)]);
    expect(p.events.length).toBe(n);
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
  it("masada dinlenen el, bir kez kaldırılmadan yönetmez; kaldırıldıktan sonra aşağı inebilir", () => {
    const p = player();
    p.play(40, (i) => [hand(0.5 + i * 0.002, 0.82, POINT)]);
    expect(p.events).toEqual([]);
    expect(p.states.at(-1)).toBe("busy");
    p.play(12, (i) => [hand(0.5, 0.82 - i * 0.02, POINT)]);
    p.play(20, (i) => [hand(0.5, 0.6 + i * 0.011, POINT)]);
    const before = p.moves().length;
    expect(p.moves().at(-1)!.y!).toBeGreaterThan(0.9);
    // Alttaki düğmeye giderken bir an kaybolan el yeniden kaldırılmaz.
    p.play(8, () => []);
    p.play(20, (i) => [hand(0.5 - i * 0.01, 0.8, POINT)]);
    expect(p.moves().length).toBeGreaterThan(before);
  });
  it("bir el klavyedeyken havadaki öbür el çalışır", () => {
    const p = player();
    p.play(30, (i) => [hand(0.3, 0.7, PALM, true), hand(0.6 - i * 0.004, 0.45, POINT)]);
    expect(p.moves().length).toBeGreaterThan(10);
  });
  it("çeneyi tutan el sayılmaz, kameraya uzanan el sayılır", () => {
    const face = { x: 0.35, y: 0.1, width: 0.3, height: 0.5 };
    const events = (faceBox: Box) => {
      const hands = new Hands();
      return Array.from({ length: 30 }, (_, i) => hands.update({ hands: [hand(0.5, 0.5, POINT)], aspect: ASPECT, at: 1000 + i * 50, quiet: 60_000, blocked: [], face: faceBox }).event).filter(Boolean).length;
    };
    expect(events({ ...face, height: 0.45 })).toBe(0);
    expect(events({ ...face, height: 0.3 })).toBeGreaterThan(0);
  });
  const shrunk = (h: Point[], k: number, dy = 0.04) => h.map((q) => ({ x: h[9]!.x + (q.x - h[9]!.x) * k, y: h[9]!.y + dy + (q.y - h[9]!.y) * k, z: q.z * k }));
  it("elin üstünde sanılan yarı boydaki el sayılmaz", () => {
    // Ölçülen hayalet: görüntüde yarı boyda, derinliğiyle ölçülünce gerçek el kadar
    const ghost = shrunk(hand(0.5, 0.5, PALM), 0.6);
    ghost[0] = { ...ghost[0]!, z: 0.9 * (hand(0.5, 0.5, PALM)[0]!.y - 0.5) };
    const p = player();
    p.play(20, () => [hand(0.5, 0.5, POINT)]);
    // İkisi birlikte, sonra bir an yalnızca hayalet
    p.play(30, () => [ghost, hand(0.5, 0.5, POINT)]);
    p.play(4, () => [ghost]);
    p.play(20, () => [hand(0.5, 0.5, POINT)]);
    expect([p.of("gesture"), p.of("zoom"), p.of("button")]).toEqual([[], [], []]);
    const q = player();
    q.play(60, () => [hand(0.5, 0.5, PALM), ghost]);
    expect([q.of("gesture"), q.of("zoom")]).toEqual([["palm"], []]);
  });
  it("bilgisayar takılırken geçen süre tutma sayılmaz", () => {
    const hands = new Hands();
    let at = 1000;
    const see = (ms: number, f: Fingers) => hands.update({ hands: [hand(0.5, 0.5, f)], aspect: ASPECT, at: (at += ms), quiet: 60_000, blocked: [] }).event?.gesture;
    for (let i = 0; i < 20; i++) see(50, {});
    // Üç yanlış okuma, aralarında uzun duraklar
    expect([50, 50, 1500, 1500].map((ms) => see(ms, PALM))).toEqual([undefined, undefined, undefined, undefined]);
  });
  it("arkadaki kişinin küçük görünen eli seçilmez", () => {
    const p = player();
    const small = hand(0.8, 0.2, PALM).map((q) => ({ x: 0.8 + (q.x - 0.8) * 0.4, y: 0.2 + (q.y - 0.2) * 0.4, z: 0 }));
    p.play(30, () => [small, hand(0.5, 0.5, POINT)]);
    expect(p.of("gesture")).toEqual([]);
    expect(p.moves().length).toBeGreaterThan(0);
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
    expect(face({ mouthSmileLeft: 0.7, mouthSmileRight: 0.6, jawOpen: 0.5 })).toBe("laugh");
    expect(face({ jawOpen: 0.8, eyeBlinkLeft: 0.6, eyeBlinkRight: 0.6 })).toBe("yawn");
    expect(face({ jawOpen: 0.6 })).toBe("open");
    expect(face({ mouthPucker: 0.9 })).toBe("kiss");
    expect(face({ browInnerUp: 0.7, browOuterUpLeft: 0.6, browOuterUpRight: 0.6 })).toBe("brows");
    expect(face({ browOuterUpLeft: 0.7, browOuterUpRight: 0.1 })).toBe("brow");
    expect(face({ mouthLeft: 0.6 })).toBe("side");
    expect(face({ mouthPressLeft: 0.6, mouthPressRight: 0.6 })).toBe("press");
    expect(face({ eyeSquintLeft: 0.8, eyeSquintRight: 0.8 })).toBe("squint");
    expect(face({ mouthFrownLeft: 0.5, mouthFrownRight: 0.5 })).toBe("sad");
  });
  const seen = (shapes: Record<string, number>, head = { yaw: 0, pitch: 0, roll: 0 }) => ({ shapes, ...head });
  const SMILE = seen({ mouthSmileLeft: 0.8, mouthSmileRight: 0.8 });
  const CLOSED = seen({ eyeBlinkLeft: 0.8, eyeBlinkRight: 0.8 });
  it("tek okumalık değişimi göstermez, esneme uzun sürmelidir", () => {
    const f = new Face();
    expect([SMILE, SMILE, CLOSED, SMILE, SMILE].map((x, i) => f.update(x, i * 800))).toEqual([null, "smile", "smile", "smile", "smile"]);
    const wide = seen({ jawOpen: 0.8, eyeBlinkLeft: 0.6, eyeBlinkRight: 0.6 });
    expect([5000, 5300, 5600].map((at) => f.update(wide, at)).at(-1)).toBe("smile");
    expect(f.update(wide, 6400)).toBe("yawn");
    expect([7000, 7300].map((at) => f.update(null, at)).at(-1)).toBe(null);
  });
  it("kişinin kendi sakin yüzünü öğrenir", () => {
    // Doğuştan çatık duran kaşlar bir süre sonra "çatık" sayılmaz; belirgin çatınca yine sayılır.
    const f = new Face();
    const usual = seen({ browDownLeft: 0.5, browDownRight: 0.5 });
    expect([0, 800].map((at) => f.update(usual, at)).at(-1)).toBe("frown");
    for (let at = 1600; at < 70_000; at += 800) f.update(usual, at);
    expect(f.current).toBe("calm");
    const hard = seen({ browDownLeft: 0.9, browDownRight: 0.9 });
    expect([70_000, 70_800].map((at) => f.update(hard, at)).at(-1)).toBe("frown");
  });
  it("başın yönünü noktalardan bulur", () => {
    const points = (yaw: number, pitch = 0, roll = 0) => {
      const p = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
      const rad = Math.PI / 180;
      const put = (i: number, x: number, y: number) => {
        const [a, b, c] = [yaw * rad, pitch * rad, roll * rad];
        const [x1, z1] = [x * Math.cos(a), x * Math.sin(a) + y * Math.sin(b)];
        const y1 = y * Math.cos(b);
        p[i] = { x: 0.5 + (x1 * Math.cos(c) - y1 * Math.sin(c)) / ASPECT, y: 0.5 + x1 * Math.sin(c) + y1 * Math.cos(c), z: z1 / ASPECT };
      };
      put(234, -0.15, 0);
      put(454, 0.15, 0);
      put(10, 0, -0.2);
      put(152, 0, 0.2);
      return headOf(p, ASPECT);
    };
    expect(points(30).yaw).toBeCloseTo(30);
    expect(points(0, 20).pitch).toBeCloseTo(20);
    expect(points(0, 0, 20).roll).toBeCloseTo(20);
    expect(headText(points(35))).toBe("başınız sola dönük");
    expect(headText(points(-35))).toBe("başınız sağa dönük");
    expect(headText(points(5, 5, 3))).toBe("");
  });
  it("baş sallamayı evet ve hayır olarak okur", () => {
    const run = (of: (t: number) => { yaw: number; pitch: number }, ms = 2500) => {
      const nod = new Nod();
      for (let t = 0; t < ms; t += 90) {
        const r = nod.update({ roll: 0, ...of(t) }, t);
        if (r) return r;
      }
      return null;
    };
    const wave = (t: number, size: number) => Math.sin((t / 1000) * 2 * Math.PI * 1.6) * size;
    expect(run((t) => ({ yaw: wave(t, 1), pitch: 5 + wave(t, 7) }))).toBe("yes");
    expect(run((t) => ({ yaw: wave(t, 14), pitch: wave(t, 2) }))).toBe("no");
    // Ekrana, klavyeye ya da yana bir kez bakmak cevap değildir.
    expect(run((t) => ({ yaw: 0, pitch: t > 500 && t < 1500 ? 20 : 0 }))).toBe(null);
    expect(run((t) => ({ yaw: t > 500 && t < 1500 ? 35 : 0, pitch: 0 }))).toBe(null);
    expect(run((t) => ({ yaw: wave(t, 2), pitch: wave(t, 2) }))).toBe(null);
  });
  it("masadan kalkmayı, hiçbir iz kalmayınca anlar", () => {
    const p = new Presence(0);
    expect(p.check(AWAY_MS - 1000, 999_999)).toBe(false);
    // Kıpırdamadan yazı yazan kişi oradadır.
    expect(p.check(AWAY_MS + 1000, 500)).toBe(false);
    expect(p.check(AWAY_MS * 2 + 2000, AWAY_MS * 2)).toBe(true);
    expect(p.check(AWAY_MS * 3, AWAY_MS * 3)).toBe(false);
    // Kapanan ekranın ışığı dönüş sayılmaz.
    expect(p.sign(AWAY_MS * 2 + 4000)).toBe(false);
    expect(p.sign(AWAY_MS * 2 + 30_000)).toBe(true);
    expect(p.sign(AWAY_MS * 2 + 31_000)).toBe(false);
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
  it("eldekini ele değen eşyadan bulur; emin değilse öyle söyler, tanımadığını uydurmaz", () => {
    const hand = { x: 0.4, y: 0.4, width: 0.12, height: 0.2 };
    const phone = (score: number, x = 0.42) => ({ label: "cell phone", score, box: { x, y: 0.35, width: 0.08, height: 0.16 } });
    const ask = (...things: { label: string; score: number; box?: Box }[]) => describeHeld(Array.from({ length: 3 }, () => ({ things, hands: [hand] })));
    expect(ask(phone(0.7))).toBe("Elinizde bir telefon görüyorum.");
    expect(ask(phone(0.4))).toBe("Emin değilim, elinizdeki telefon olabilir.");
    // Masadaki telefon, arkadaki kitaplık, kişinin kendisi ve elin benzetildiği kravat elde değildir.
    const big = { x: 0.1, y: 0.1, width: 0.8, height: 0.8 };
    expect(ask(phone(0.9, 0.8), { label: "book", score: 0.9, box: big }, { label: "person", score: 0.95, box: hand }, { label: "tie", score: 0.55, box: hand })).toBe("Elinizi görüyorum ama elinizde tanıdığım bir eşya yok.");
    expect(describeHeld([{ things: [phone(0.9)], hands: [] }])).toMatch(/^Elinizi göremiyorum/);
    // Üç karenin birinde görünen yanlış okuma söylenmez.
    expect(describeHeld([phone(0.9), null, null].map((p) => ({ things: p ? [p] : [], hands: [hand] })))).toMatch(/tanıdığım bir eşya yok/);
  });
  it("masadakileri sayar, dağınık ya da toplu demez; masayı görmüyorsa söyler", () => {
    const cup = { label: "cup", score: 0.6 };
    const said = describeDesk([[cup, cup, { label: "chair", score: 0.9 }], [cup, cup], [cup]]);
    expect(said).toMatch(/^Masada iki bardak görüyorum\. Kağıt, kalem ve kablo/);
    expect(said).not.toMatch(/sandalye|toplu/);
    expect(describeDesk([[{ label: "dining table", score: 0.7 }]])).toMatch(/^Masanızı görüyorum ama/);
    expect(describeDesk([[{ label: "bed", score: 0.7 }]])).toMatch(/^Masanızı göremiyorum/);
  });
  it("önce takılı kamerayı seçer", () => {
    const list = ["OBS Virtual Camera", "Integrated Camera", "USB Camera"].map((label) => ({ label, deviceId: label }));
    expect(pickCamera(list, "")!.label).toBe("USB Camera");
    expect(pickCamera(list.slice(0, 2), "")!.label).toBe("Integrated Camera");
    expect(pickCamera(list.slice(0, 1), "")).toBeUndefined();
    expect(pickCamera(list, "yok")).toBeUndefined();
  });
});

describe("hareketlerin işi", () => {
  const own = (gestures: unknown) => mergeSettings(DEFAULT_SETTINGS, { gestures });
  it("kullanıcının seçimi, yoksa alışılmış iş", () => {
    expect(actionOf(DEFAULT_SETTINGS, "palm")).toBe("play_pause");
    expect(actionOf(DEFAULT_SETTINGS, "wink")).toBe("");
    const s = own({ palm: "", wink: "mode:abc", rock: "listen" });
    expect([actionOf(s, "palm"), actionOf(s, "wink"), actionOf(s, "rock"), actionOf(s, "thumb")]).toEqual(["", "mode:abc", "listen", "volume_up"]);
  });
  it("bozuk ya da bilinmeyen seçimleri atar", () => {
    expect(cleanGestures({ palm: "format c:", yok: "mute", rock: 5, ok: "mute" })).toEqual({ ok: "mute" });
    expect([cleanGestures(null), cleanGestures("x"), own(null).gestures, own([]).gestures]).toEqual([{}, {}, {}, {}]);
    expect(DEFAULT_SETTINGS.gestures).toEqual({});
  });
  it("hareketleri kullanıcının modlarıyla anlatır", () => {
    const text = describeGestures(own({ rock: "mode:abc", palm: "" }), [{ id: "abc", name: "Oyun modu" }]);
    expect(text).toContain("Rock işareti: Oyun modu");
    expect(text).toContain("yumruk yapmak müziği ve videoyu durdurur, yeniden açmak sürdürür");
    expect(describeGestures(own({ fist: "" }), [])).not.toContain("yumruk");
    expect(text).not.toContain("Açık eli tutmak");
  });
  it("her hareketin alışılmış işi vardır ve hiçbiri aynı değildir", () => {
    expect(new Set(HAND_GESTURES.map((g) => g.usual)).size).toBe(HAND_GESTURES.length);
  });
});

describe("Atölye", () => {
  const studio = () => {
    const hands = new StudioHands();
    let at = 1000;
    return (frames: number, of: (i: number) => Point[][], extra: Partial<StudioInput> = {}) => {
      let last = hands.update({ hands: [], aspect: ASPECT, at, busy: false, blocked: [], ...extra });
      for (let i = 0; i < frames; i++) last = hands.update({ hands: of(i), aspect: ASPECT, at: (at += 50), busy: false, blocked: [], ...extra });
      return last;
    };
  };
  const FIST: Fingers = {};
  it("iki eli aynadaki yeriyle, tutuşuyla ve güveniyle verir", () => {
    const play = studio();
    const first = play(2, () => [hand(0.3, 0.5, PALM), hand(0.7, 0.5, PINCH)]);
    expect(first.hands.every((h) => h.confidence < 0.6)).toBe(true);
    const f = play(14, () => [hand(0.3, 0.5, PALM), hand(0.7, 0.5, PINCH)], { scores: [0.98, 0.9] });
    expect(f.hands.map((h) => h.grip)).toEqual(["open", "pinch"]);
    expect(f.hands[0]!.x).toBeCloseTo(0.7, 1);
    expect(f.hands[1]!.x).toBeLessThan(0.45);
    expect(f.hands.map((h) => h.confidence)).toEqual([0.98, 0.9]);
    expect(f.hands[0]!.points).toHaveLength(21);
  });
  it("eller yer değiştirse de numaraları değişmez", () => {
    const play = studio();
    const ids = play(5, () => [hand(0.25, 0.4, PALM), hand(0.75, 0.6, FIST)]).hands.map((h) => [h.grip, h.id]);
    const after = play(20, (i) => [hand(0.75 - i * 0.025, 0.6, FIST), hand(0.25 + i * 0.025, 0.4, PALM)]).hands.map((h) => [h.grip, h.id]);
    expect(Object.fromEntries(after)).toEqual({ ...Object.fromEntries(ids), open: ids[0]![1], fist: ids[1]![1] });
  });
  it("bir an kaybolan el tuttuğunu bırakmaz, uzun kaybolan gider", () => {
    const play = studio();
    play(10, () => [hand(0.5, 0.5, PINCH)]);
    const lost = play(4, () => []).hands[0]!;
    expect([lost.lost, lost.grip]).toEqual([true, "pinch"]);
    expect(play(8, () => []).hands).toEqual([]);
  });
  it("tutarken bileğin dönüşünü ölçer, tutma başlayınca yeri sıçramaz", () => {
    const play = studio();
    const open = play(10, () => [hand(0.5, 0.5, PALM)]).hands[0]!;
    const held = play(3, () => [hand(0.5, 0.5, PINCH)]).hands[0]!;
    expect(held.grip).toBe("pinch");
    expect(Math.hypot(held.x - open.x, held.y - open.y)).toBeLessThan(0.05);
    const turned = (deg: number) => {
      const h = hand(0.5, 0.5, PINCH);
      const [c, s, o] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180), h[0]!];
      return h.map((p) => ({ x: o.x + ((p.x - o.x) * ASPECT * c - (p.y - o.y) * s) / ASPECT, y: o.y + (p.x - o.x) * ASPECT * s + (p.y - o.y) * c, z: 0 }));
    };
    const roll = play(30, (i) => [turned(-Math.min(60, i * 4))]).hands[0]!;
    // Görüntüde sola yatan el, aynada sağa yatar.
    expect(roll.roll - open.roll).toBeCloseTo(Math.PI / 3, 1);
    expect(roll.grip).toBe("pinch");
  });
  it("klavyedeki el ve fare kullanılırken görünen eller sayılmaz", () => {
    const play = studio();
    expect(play(10, () => [hand(0.5, 0.5, PALM, true)]).hands).toEqual([]);
    expect(play(10, () => [hand(0.5, 0.8, PALM)], { blocked: [{ x: 0.3, y: 0.7, width: 0.4, height: 0.2 }] }).hands).toEqual([]);
    const busy = play(5, () => [hand(0.5, 0.5, PINCH)], { busy: true });
    expect([busy.busy, busy.hands]).toEqual([true, []]);
  });
  it("açıkken Windows'a hiçbir hareket gitmez; kapanınca kamerayı bulduğu gibi bırakır", async () => {
    vi.stubGlobal("navigator", {});
    vi.stubGlobal("addEventListener", () => {});
    vi.stubGlobal("window", {});
    const sent: object[] = [];
    const deps = { settings: () => DEFAULT_SETTINGS, modes: () => [], screen: () => undefined, hand: async (move: object) => (sent.push(move), 60_000), speaking: () => false, question: () => null } as unknown as CameraDeps;
    const camera = new Camera(deps);
    const inner = camera as unknown as { state: string; quiet: number; use(s: object): Promise<void>; ask(e: object): Promise<void> };
    inner.state = "on";
    inner.quiet = 60_000;
    const got: number[] = [];
    await camera.openStudio((f) => got.push(f.hands.length));
    for (let i = 0; i < 12; i++) await inner.use({ type: "sight", at: 1000 + i * 60, aspect: ASPECT, took: 1, hands: [hand(0.3, 0.5, PALM), hand(0.7, 0.5, PINCH)] });
    await inner.ask({ x: 0.5, y: 0.5, button: "down" });
    expect(got.at(-1)).toBe(2);
    expect(sent.filter((m) => Object.keys(m).length)).toEqual([]);
    camera.closeStudio();
    // Kamera zaten açıktı; açık kalır.
    expect(camera.wanted).toBe(true);
    vi.unstubAllGlobals();
  });
});

/** Kamerası açık sayılan `Camera`; modeller yerine sahte işçi */
function open(quiet = 60_000) {
  const asked: string[] = [];
  const alive = new Set<object>();
  class FakeWorker {
    onmessage?: (e: { data: object }) => void;
    constructor() {
      alive.add(this);
    }
    postMessage(m: { type: string; look?: string; looks?: string[]; frame?: { close(): void } }) {
      if (m.type === "load") queueMicrotask(() => (asked.push(`load ${m.look}`), this.onmessage?.({ data: { type: "loaded", look: m.look } })));
      else asked.push(...m.looks!);
    }
    terminate() {
      alive.delete(this);
    }
  }
  vi.stubGlobal("navigator", {});
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("window", {});
  vi.stubGlobal("Worker", FakeWorker);
  const sent: object[] = [];
  let rest = quiet;
  const deps = { settings: () => ({ ...DEFAULT_SETTINGS, handControl: true }), modes: () => [], screen: () => undefined, hand: async (move: object) => (sent.push(move), rest), speaking: () => false, question: () => null, away: () => {} } as unknown as CameraDeps;
  const camera = new Camera(deps);
  const inner = camera as unknown as { state: string; quiet: number; cameAt: number; held?: object; stirredAt: number; eyes: Record<string, { busy: boolean; loaded: boolean }>; use(s: object): Promise<void>; ask(e: object): Promise<void>; pass(): void };
  inner.state = "on";
  inner.quiet = quiet;
  let stamp = 0;
  /** Yeni kare gelir ve bütün modeller işini bitirmiştir. Ne istendiğini döndürür. */
  const frame = () => {
    asked.length = 0;
    Object.values(inner.eyes).forEach((e) => (e.busy = false));
    const timestamp = ++stamp;
    inner.held = { timestamp, close() {}, clone: () => ({ close() {} }) };
    inner.pass();
    return [...asked];
  };
  return { camera, inner, sent, frame, alive, busy: (ms: number) => (rest = ms) };
}

describe("hafif sürekli kamera", () => {
  const [W, H] = [80, 45];
  /** Gövdesi hafifçe sallanan kişi; `hand` ise sağ üstte kalkan el */
  const picture = (i: number, hand = 0) => {
    const data = new Uint8Array(W * H).fill(120);
    const edge = 30 + (i % 2);
    for (let y = 15; y < H; y++) for (let x = edge; x < edge + 20; x++) data[y * W + x] = 60;
    for (let y = H - 5 - hand; y < H - 5; y++) for (let x = 60; x < 68; x++) data[y * W + x] = 200;
    return data;
  };

  it("sallanarak oturan kişi alışılmıştır, kalkan el hemen fark edilir", () => {
    const usual = new Usual(W, H);
    const fresh: number[] = [];
    for (let i = 1; i < 60; i++) fresh.push(usual.update(picture(i - 1), picture(i)));
    expect(motionBetween(picture(0), picture(1))).toBeGreaterThan(0.003);
    expect(fresh.slice(20).every((n) => n === 0)).toBe(true);
    expect(usual.update(picture(59), picture(60, 15))).toBeGreaterThan(0);
  });

  it("ışığın birden değişmesi alışılmamış kıpırtı sayılmaz", () => {
    const usual = new Usual(W, H);
    expect(usual.update(picture(0), picture(0).map((v) => v + 40))).toBe(0);
  });

  /** Saat elle ilerler; `see` işçinin gönderdiği okumadır. */
  const running = async (quiet = 60_000) => {
    vi.useFakeTimers({ toFake: ["performance", "Date"] });
    const kit = open(quiet);
    const { inner, frame, camera } = kit;
    for (const m of ["hands", "face"]) await (inner.eyes[m] as unknown as { load(): Promise<void> }).load();
    const run = async (seconds: number, sight: { motion: number; fresh?: number; face?: object | null }) => {
      const asked: string[] = [];
      for (let at = 0; at < seconds * 1000; at += 100) {
        vi.advanceTimersByTime(100);
        const now = performance.now();
        const looks = frame();
        asked.push(...looks);
        Object.values(inner.eyes).forEach((e) => (e.busy = false));
        if (looks.includes("motion")) await inner.use({ type: "sight", at: now, came: now, aspect: ASPECT, took: 1, motion: sight.motion, fresh: sight.fresh ?? 0 });
        if (looks.includes("face") && sight.face !== undefined) await inner.use({ type: "sight", at: now, came: now, aspect: ASPECT, took: 1, face: sight.face });
        await Promise.resolve();
      }
      return (look: string) => asked.filter((l) => l === look).length / seconds;
    };
    return { ...kit, run, camera, loaded: () => Object.entries(inner.eyes).filter(([, e]) => e.loaded).map(([m]) => m).sort() };
  };
  const FACE = { box: { x: 0.4, y: 0.3, width: 0.2, height: 0.3 }, mouth: 0.3, yaw: 0, pitch: 0, roll: 0, shapes: {} };
  const done = () => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  };

  it("oturan kişide el seyrek aranır, alışılmamış kıpırtıda hızlanır", async () => {
    const { run } = await running();
    const calm = await run(10, { motion: 0.008, face: FACE });
    expect(calm("hands")).toBeLessThanOrEqual(1.2);
    expect(calm("hands")).toBeGreaterThan(0.5);
    expect((await run(1.4, { motion: 0.03, fresh: 4, face: FACE }))("hands")).toBeGreaterThan(4);
    // Kıpırtı yokken hiç aranmaz.
    await run(3, { motion: 0, face: FACE });
    expect((await run(5, { motion: 0, face: FACE }))("hands")).toBe(0);
    done();
  });

  it("kişi gidince modeller bellekten çıkar, dönünce hazırlanır", async () => {
    const { run, loaded } = await running(1e9);
    await run(5, { motion: 0.02, fresh: 3, face: FACE });
    expect(loaded()).toEqual(expect.arrayContaining(["face", "hands"]));
    await run(90, { motion: 0, face: null });
    expect(loaded()).toEqual(["face"]);
    const alone = await run(20, { motion: 0.004, face: null });
    expect([alone("hands"), alone("face") < 0.3, alone("motion") <= 5]).toEqual([0, true, true]);
    await run(330, { motion: 0, face: null });
    expect(loaded()).toEqual([]);
    await run(1, { motion: 0.05, fresh: 9, face: FACE });
    expect(loaded()).toEqual(expect.arrayContaining(["face", "hands"]));
    done();
  });

  it("oyunda yalnızca yüz modeli kalır, oyun bitince el modeli el kalkmadan hazırlanır", async () => {
    const { camera, run, loaded } = await running();
    await run(3, { motion: 0.01, face: FACE });
    camera.pace = "game";
    const game = await run(30, { motion: 0.01, face: FACE });
    expect([loaded(), game("hands"), game("motion") <= 1]).toEqual([["face"], 0, true]);
    camera.pace = "full";
    await run(0.3, { motion: 0, face: FACE });
    expect(loaded()).toEqual(expect.arrayContaining(["face", "hands"]));
    done();
  });
});

describe("Müzik, Spor ve Oyun ekranlarının kamerası", () => {
  /** Üç boyutlu yapay el, metre. `bends`: beş parmağın kapanması (0-1) · `yaw`: 180 iken elin tersi kameraya bakar */
  function real(side: Side, bends = [0, 0, 0, 0, 0], yaw = 0): Point[] {
    const p: Point[] = [{ x: 0, y: 0, z: 0 }];
    // Sol elin avucu kameraya bakarken başparmak görüntünün solundadır.
    const bases = [[-0.35, -0.3], [-0.28, -1], [0, -1], [0.28, -0.95], [0.5, -0.85]];
    bases.forEach(([x, y], i) => {
      let at: Point = { x: x!, y: y!, z: 0 };
      p[1 + i * 4] = at;
      const first = Math.atan2(x!, -y!);
      for (let k = 1; k <= 3; k++) {
        const angle = ((k * bends[i]! * (i ? 230 : 130)) / 3 / 180) * Math.PI;
        const step = 0.35 * Math.cos(angle);
        at = { x: at.x + Math.sin(first) * step, y: at.y - Math.cos(first) * step, z: at.z - 0.35 * Math.sin(angle) };
        p[1 + i * 4 + k] = at;
      }
    });
    const [c, s, m] = [Math.cos((yaw * Math.PI) / 180), Math.sin((yaw * Math.PI) / 180), side === "left" ? 1 : -1];
    return p.map(({ x, y, z }) => ({ x: (m * x * c + z * s) * 0.1, y: y * 0.1, z: (z * c - m * x * s) * 0.1 }));
  }
  /** Aynı el, görüntüdeki yeriyle */
  const seen = (world: Point[], cx: number, cy: number) => world.map((p) => ({ x: cx + (p.x * 2) / ASPECT, y: cy + p.y * 2, z: p.z }));

  /** Elleri 20 kare/sn ile oynatır. */
  function play() {
    const stage = new StageHands();
    let at = 1000;
    const go = (frames: number, of: (i: number) => { side: Side; x: number; y?: number; yaw?: number; bends?: number[]; says?: Side; score?: number }[], extra: Partial<StageInput> = {}) => {
      for (let i = 0; i < frames; i++) {
        const list = of(i).map((h) => ({ ...h, world: real(h.side, h.bends, h.yaw) }));
        stage.update({ hands: list.map((h) => seen(h.world, h.x, h.y ?? 0.5)), world: list.map((h) => h.world), sides: list.map((h) => ({ side: h.says ?? h.side, score: h.score ?? 0.95 })), aspect: ASPECT, at: (at += 50), busy: false, ...extra });
      }
      return stage.hands;
    };
    return { stage, go, now: () => at };
  }

  it("her parmağı ayrı okur; elin tersi görünürken de", () => {
    for (const side of ["left", "right"] as const)
      for (const yaw of [0, 35, 180, 215]) {
        expect(bendsOf(real(side, [0, 0, 0, 0, 0], yaw)).every((b) => b < 0.3)).toBe(true);
        for (let i = 0; i < 5; i++) {
          const bends = bendsOf(real(side, [0, 1, 2, 3, 4].map((k) => (k === i ? 0.9 : 0)), yaw));
          expect(bends.map((b) => b > 0.6)).toEqual([0, 1, 2, 3, 4].map((k) => k === i));
        }
      }
  });
  it("avucu, elin tersini ve yandan duran eli ayırır", () => {
    for (const side of ["left", "right"] as const) {
      expect(turnOf(real(side), side)).toBeGreaterThan(0.9);
      expect(turnOf(real(side, undefined, 180), side)).toBeLessThan(-0.9);
      expect(Math.abs(turnOf(real(side, undefined, 90), side))).toBeLessThan(0.1);
    }
    const { go } = play();
    const hands = go(10, () => [{ side: "right", x: 0.3 }, { side: "left", x: 0.7, yaw: 180, bends: [0, 0, 0.9, 0, 0] }]);
    expect(hands.map((h) => [h.side, h.facing])).toEqual([["right", "palm"], ["left", "back"]]);
    expect(hands[1]!.fingers.map((f) => f.open)).toEqual([true, true, false, true, true]);
    // Aynadaki yer: görüntünün solundaki sağ el, ekranda sağdadır.
    expect(hands[0]!.x).toBeGreaterThan(0.6);
  });
  it("model bir süre öbür el sansa da taraf değişmez", () => {
    const { go } = play();
    go(30, () => [{ side: "left", x: 0.5 }]);
    expect(go(12, () => [{ side: "left", x: 0.5, says: "right", score: 0.85 }])[0]!.side).toBe("left");
    // İki eli de "sağ" sanınca daha emin olduğu sağdır.
    const both = play().go(200, () => [{ side: "left", x: 0.7, says: "right", score: 0.7 }, { side: "right", x: 0.3, score: 0.9 }]);
    expect(both.map((h) => h.side).sort()).toEqual(["left", "right"]);
    expect(both.find((h) => h.x > 0.5)!.side).toBe("right");
  });
  it("yatay ve aşağı uzanan eli de izler; hızlı vuruşta kısa kaybolan elin numarası değişmez", () => {
    const { go } = play();
    const [first] = go(10, (i) => [{ side: "right", x: 0.4, y: 0.4 + i * 0.03 }]);
    expect(first!.vy).toBeGreaterThan(0.4);
    // Kaybolan el bir an gidişini sürdürür.
    const [falling] = go(2, () => []);
    expect([falling!.lost, falling!.vy]).toEqual([true, first!.vy]);
    expect(falling!.fingers[1]!.y).toBeGreaterThan(first!.fingers[1]!.y + 0.03);
    // Sonra durur; geri de sıçramaz, yoksa aynı vuruş iki kez sayılır.
    const [lost] = go(4, () => []);
    expect([lost!.id, lost!.lost, lost!.vy, lost!.fingers[1]!.vy]).toEqual([first!.id, true, 0, 0]);
    expect(lost!.fingers[1]!.y).toBeGreaterThanOrEqual(falling!.fingers[1]!.y);
    expect(go(1, () => [{ side: "right", x: 0.4, y: 0.75 }])[0]!.id).toBe(first!.id);
    expect(go(9, () => [])).toEqual([]);
  });
  it("tek ele bakan modelin göremediği öbür el kaybolmuş sayılmaz; geç gelen eski bilgi yenisini ezmez", () => {
    const { stage, go, now } = play();
    go(5, () => [{ side: "right", x: 0.3 }, { side: "left", x: 0.7 }]);
    expect(go(3, () => [{ side: "right", x: 0.3 }], { solo: true }).map((h) => h.lost)).toEqual([false, false]);
    const [before] = go(3, () => [{ side: "right", x: 0.3 }, { side: "left", x: 0.7 }]);
    const world = real("right");
    stage.update({ hands: [seen(world, 0.4, 0.5)], world: [world], aspect: ASPECT, at: now() - 30, busy: false, solo: true });
    expect(stage.hands[0]!.x).toBe(before!.x);
    expect(stage.update({ hands: [], aspect: ASPECT, at: now() + 50, busy: true })).toEqual([]);
  });

  it("hızı ölçer, şimdiki yeri ve vuruşun ineceği anı tahmin eder", () => {
    const y = new Motion();
    for (let t = 0; t <= 300; t += 50) y.next(0.2 + t * 0.001, t);
    const p = { x: 0.5, y: y.value, vx: 0, vy: y.speed };
    expect([p.y, p.vy]).toEqual([expect.closeTo(0.5, 3), expect.closeTo(1, 2)]);
    expect(ahead(p, 60).y).toBeCloseTo(0.56, 2);
    // Uzak gelecek tahmin edilmez.
    expect(ahead(p, 5000).y).toBeLessThan(0.65);
    expect(arrival(p, 0.6)).toBeCloseTo(100, 0);
    expect(arrival(p, 0.4)).toBe(Infinity);
    expect(arrival({ ...p, vy: 0 }, 0.6)).toBe(Infinity);
  });
  it("duran noktanın titremesini siler, dönen noktanın önüne geçmez", () => {
    const still = new Motion();
    const noise = [0.003, -0.002, 0.001, -0.003, 0.002, 0.003, -0.001, -0.002];
    const out = Array.from({ length: 40 }, (_, i) => (still.next(0.5 + noise[i % 8]!, i * 50), [still.value, still.speed] as const)).slice(8);
    expect(Math.max(...out.map(([v]) => Math.abs(v - 0.5)))).toBeLessThan(0.0025);
    expect(Math.max(...out.map(([, s]) => Math.abs(s)))).toBeLessThan(0.02);
    const turning = new Motion();
    for (let i = 0; i < 6; i++) turning.next(0.3 + i * 0.05, i * 50);
    turning.next(0.5, 300);
    turning.next(0.42, 350);
    turning.next(0.34, 400);
    expect(turning.speed).toBeLessThanOrEqual(0);
    expect(turning.value).toBeLessThan(0.4);
  });

  it("vücudu aynalı verir; görüntünün dışındaki noktaya güvenmez", () => {
    const track = new BodyTrack();
    const points = Array.from({ length: 33 }, (_, i) => ({ x: 0.3, y: i === BODY.leftAnkle ? 1.2 : 0.5, z: 0, seen: 0.9 }));
    const world = Array.from({ length: 33 }, () => ({ x: 0.1, y: 0.2, z: 0.3 }));
    for (let t = 0; t < 300; t += 40) track.update({ points, world }, t);
    const body = track.body!;
    expect([body.points[0]!.x, body.world[0]!.x, body.confidence, body.lost]).toEqual([expect.closeTo(0.7), -0.1, expect.closeTo(0.9), false]);
    expect([body.points[BODY.leftAnkle]!.seen, body.points[BODY.leftKnee]!.seen]).toEqual([0, 0.9]);
    expect(track.update(null, 400)!.lost).toBe(true);
    expect(track.update(null, 1000)).toBeUndefined();
  });
  it("eklem açısını ölçer", () => {
    const at = (x: number, y: number, z = 0) => ({ x, y, z });
    expect(angleAt(at(0, 1), at(0, 0), at(0, -1))).toBeCloseTo(180);
    expect(angleAt(at(0, 1), at(0, 0), at(0, 0, 1))).toBeCloseTo(90);
  });

  it("öpücüğü kişinin sakin ağzına göre ölçer, eşikte titremez", () => {
    // Sakin ağzı dar, geniş ve büzülme puanı yüksek olan kişiler
    for (const [calm, wide] of [[0.02, 0.56], [0.3, 0.49], [0.6, 0.6]] as const) {
      const lips = new Lips();
      let at = 0;
      const go = (pucker: number | null, mouth = wide as number, frames = 1) => {
        let changes = 0;
        for (let i = 0; i < frames; i++) {
          const before = lips.kissing;
          const shake = i % 2 ? 1 : -1;
          lips.update(pucker === null ? null : { pucker: pucker + shake * 0.03, mouth: mouth + shake * 0.006 }, (at += 50));
          changes += +(before !== lips.kissing);
        }
        return changes;
      };
      const kiss = wide * 0.75;
      go(calm, wide, 60);
      expect([lips.kissing, lips.kiss < 0.15]).toEqual([false, true]);
      // Tek karede başlar, uzun tutulunca kesilmez, tek karede biter.
      go(0.95, kiss);
      expect(lips.kissing).toBe(true);
      expect(go(0.92, kiss, 200)).toBe(0);
      expect(lips.kiss).toBeGreaterThan(0.8);
      // El ağzı bir an kapatır.
      go(null, 0, 4);
      expect(lips.kissing).toBe(true);
      go(calm);
      expect(lips.kissing).toBe(false);
      go(0.95, kiss);
      go(null, 0, 10);
      expect([lips.kissing, lips.kiss]).toEqual([false, 0]);
    }
  });
  it("kapalı sakin ağzı, gülümsemeyi ve gülümsemeden sonrasını öpücük sanmaz", () => {
    const lips = new Lips();
    let at = 0;
    const go = (pucker: number, mouth: number, frames: number) => {
      let kissed = false;
      for (let i = 0; i < frames; i++) {
        lips.update({ pucker, mouth }, (at += 40));
        kissed ||= lips.kissing;
      }
      return kissed;
    };
    // Bir fotoğrafta sakin ağza verilen gerçek değerler
    expect(go(0.9, 0.487, 100)).toBe(false);
    expect(go(0, 0.8, 100)).toBe(false);
    expect(go(0.3, 0.5, 100)).toBe(false);
    expect(go(0.95, 0.38, 2)).toBe(true);
  });

  it("gerçek bir denemedeki öpücükleri ilk karesinden yakalar, sakin ağızda ve gülümsemede susar", () => {
    // [saniyenin yüzde biri, büzülme puanı %, ağız eni %]: sakin, öpücük, sakin, öpücük, gülümseme
    const read = [[0,31,48],[10,16,48],[20,18,49],[31,9,51],[40,25,49],[49,15,50],[59,10,51],[67,22,50],[75,30,50],[83,38,50],[91,46,50],[100,54,49],[108,46,50],[120,45,51],[129,66,51],[139,46,51],[148,28,52],[160,15,52],[170,26,52],[180,10,55],[188,8,54],[197,12,53],[208,17,54],[218,34,52],[228,20,53],[238,27,53],[248,35,52],[257,28,52],[267,30,53],[276,27,53],[287,39,51],[298,90,46],[308,98,44],[317,98,43],[327,98,43],[339,99,41],[350,99,41],[358,99,41],[368,99,41],[380,99,42],[389,99,42],[399,99,41],[409,99,42],[418,99,41],[429,98,43],[439,99,42],[448,99,40],[458,99,41],[468,99,41],[478,99,43],[488,99,41],[497,100,40],[507,99,40],[517,99,40],[527,96,46],[537,66,50],[546,25,51],[557,21,52],[566,8,54],[577,5,54],[587,7,54],[597,8,53],[608,12,52],[618,9,54],[629,8,54],[638,12,53],[648,14,53],[658,11,53],[666,25,52],[677,22,52],[689,12,53],[699,14,53],[709,22,53],[718,37,52],[728,38,52],[738,36,51],[748,44,51],[756,95,46],[765,99,41],[776,99,42],[785,99,42],[794,99,42],[803,100,39],[815,99,40],[824,100,40],[834,100,40],[843,99,40],[853,100,39],[865,100,39],[878,98,41],[886,99,41],[898,99,40],[906,99,41],[915,99,41],[924,100,39],[933,99,39],[944,99,40],[954,99,40],[963,100,39],[975,100,39],[986,84,49],[998,11,54],[1005,1,54],[1016,0,58],[1025,0,68],[1035,0,68],[1046,0,71],[1055,0,70],[1064,0,69],[1074,0,66],[1084,0,66],[1094,0,65],[1103,0,65],[1113,0,64],[1124,0,62],[1133,0,62],[1142,0,62],[1153,0,62],[1163,0,62],[1173,0,63],[1183,0,64],[1192,0,64],[1203,0,63],[1216,0,62],[1228,0,62],[1239,0,63]] as const;
    const lips = new Lips();
    const wrong = read.filter(([t, pucker, mouth]) => {
      lips.update({ pucker: pucker / 100, mouth: mouth / 100 }, t * 10);
      return lips.kissing !== (pucker > 90 && mouth < 47);
    });
    expect(wrong).toEqual([]);
  });
  it("loş ışıkta yavaşlayan kameranın pozlamasını kısaltır, ekran kapanınca kendi ayarına döndürür", async () => {
    const { camera, inner, frame } = open();
    const saved = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => saved.set(k, v), removeItem: (k: string) => saved.delete(k) });
    vi.stubGlobal("document", { hasFocus: () => true });
    const done: string[] = [];
    let mode = "continuous";
    const track = {
      getCapabilities: () => ({ exposureMode: ["continuous", "manual"], exposureTime: { min: 1.2, max: 5000 } }),
      getSettings: () => ({ exposureMode: mode }),
      applyConstraints: async ({ advanced: [set] }: { advanced: [{ exposureMode: string }] }) => void done.push((mode = set.exposureMode)),
      stop: () => done.push("stop"),
    };
    camera.stream = { getVideoTracks: () => [track], getTracks: () => [track] } as unknown as MediaStream;
    const hidden = camera as unknown as { gaps: number[]; stage: { hurryAt: number; opened: boolean } };
    const slow = (ms: number) => (hidden.gaps = Array(15).fill(ms));
    const later = () => {
      hidden.stage.hurryAt = 0;
      frame();
    };
    // Işık yeterken kameraya dokunulmaz.
    await camera.openStage({ hands: 2 }, () => {});
    slow(34);
    later();
    expect(done).toEqual([]);
    slow(50);
    later();
    expect([done, saved.size]).toEqual([["manual"], 1]);
    // Bilgisayar bir an takılınca kısa pozlama bırakılmaz; kareler gerçekten hızlanmadıysa bırakılır.
    slow(33);
    hidden.gaps.splice(0, 5, 400, 200, 200, 200, 200);
    later();
    slow(50);
    later();
    slow(33);
    later();
    expect(done).toEqual(["manual"]);
    slow(50);
    later();
    later();
    expect(done).toEqual(["manual", "continuous"]);
    camera.closeStage();
    done.length = 0;
    await new Promise((r) => setTimeout(r));
    inner.state = "on";
    await camera.openStage({ hands: 2 }, () => {});
    slow(95);
    later();
    // Kamerayı ekran açtıysa: önce ayar döner, sonra kamera kapanır.
    hidden.stage.opened = true;
    camera.closeStage();
    await new Promise((r) => setTimeout(r));
    expect([done, saved.size, camera.wanted]).toEqual([["manual", "continuous", "stop"], 0, false]);
    // Elle ayarlanmış kameraya hiç dokunulmaz.
    done.length = 0;
    mode = "manual";
    inner.state = "on";
    camera.stream = { getVideoTracks: () => [track], getTracks: () => [track] } as unknown as MediaStream;
    await camera.openStage({ hands: 2 }, () => {});
    slow(95);
    later();
    camera.closeStage();
    expect(done).toEqual([]);
    vi.unstubAllGlobals();
  });

  it("yalnızca istenen modelleri çalıştırır, kapanınca vücut modeli bellekten çıkar", async () => {
    const { camera, inner, frame } = open();
    const got: StageFrame[] = [];
    expect((await camera.openStage({ body: true }, (f) => got.push(f))).ok).toBe(true);
    expect([inner.eyes.body!.loaded, inner.eyes.hands!.loaded, inner.eyes.face!.loaded]).toEqual([true, false, false]);
    expect(camera.text).toContain("vücudunuzu");
    expect(frame().filter((l) => l !== "motion")).toEqual(["body"]);
    expect(frame().filter((l) => /hand|face|things/.test(l))).toEqual([]);
    expect((await camera.openStage({ hands: 2, lips: true }, (f) => got.push(f))).ok).toBe(true);
    // Tek ele bakan hızlı model ekranı bekletmez, ilk karede arkada hazırlanır.
    expect([inner.eyes.body!.loaded, inner.eyes.hands!.loaded, inner.eyes.hand!.loaded, inner.eyes.face!.loaded]).toEqual([false, true, false, true]);
    inner.stirredAt = performance.now();
    expect(frame().filter((l) => l !== "motion").sort()).toEqual(["face", "hands"]);
    await Promise.resolve();
    expect(inner.eyes.hand!.loaded).toBe(true);
    camera.closeStage();
    expect(inner.eyes.body!.loaded).toBe(false);
    // Kamera zaten açıktı; açık kalır.
    expect(camera.wanted).toBe(true);
    // Ekran kapalıyken vücut modeli ne yüklenir ne çalışır.
    for (let i = 0; i < 5; i++) {
      expect(frame()).not.toContain("body");
      await Promise.resolve();
    }
    expect(inner.eyes.body!.loaded).toBe(false);
    vi.unstubAllGlobals();
  });
  it("elleri cevap beklemeden verir, Windows'a hiçbir hareket göndermez, fare kullanılınca bırakır", async () => {
    const { camera, inner, sent, busy } = open();
    const got: StageFrame[] = [];
    await camera.openStage({ hands: 2, lips: true }, (f) => got.push(f));
    const world = real("right");
    const sight = (at: number) => ({ type: "sight", at, came: at - 5, aspect: ASPECT, took: 1, hands: [seen(world, 0.3, 0.5)], world: [world], sides: [{ side: "right", score: 0.9 }] });
    const now = performance.now();
    void inner.use(sight(now));
    // Geri çağrı aynı anda gelir: Windows yardımcısı beklenmez.
    expect(got.at(-1)).toMatchObject({ fresh: "hands", at: now - 5, busy: false });
    expect(got.at(-1)!.hands.map((h) => h.side)).toEqual(["right"]);
    void inner.use({ type: "sight", at: now, came: now, aspect: ASPECT, took: 1, face: { yaw: 0, pitch: 0, roll: 0, mouth: 0.36, shapes: { mouthPucker: 0.95 } } });
    expect([got.at(-1)!.fresh, got.at(-1)!.kissing]).toEqual(["lips", true]);
    await inner.ask({ x: 0.5, y: 0.5, button: "down" });
    expect(sent.filter((m) => Object.keys(m).length)).toEqual([]);
    busy(100);
    await inner.ask({});
    expect(got.at(-1)).toMatchObject({ busy: true, hands: [] });
    vi.unstubAllGlobals();
  });
});

describe("çömelme", () => {
  /** Metre olarak gövde (kalçaya göre, y aşağı); bacaklar görünmez. */
  const TORSO: Record<number, [number, number]> = { 0: [0, -0.72], 7: [0.08, -0.74], 8: [-0.08, -0.74], 11: [0.18, -0.5], 12: [-0.18, -0.5], 23: [0.1, 0], 24: [-0.1, 0] };
  /** `down`: kalçanın inişi, `bow`: omuzların kalçaya göre inişi (metre), `away`: kameraya uzaklık (metre) */
  const seen = ({ down = 0, bow = 0, away = 2, hips = 0.9 }) => {
    const world = Array.from({ length: 33 }, (_, i) => ({ x: TORSO[i]?.[0] ?? 0, y: (TORSO[i]?.[1] ?? 0.4) + (i < 13 ? bow : 0), z: 0 }));
    const points = world.map((p, i) => ({ x: 0.5 + p.x / away / (4 / 3), y: 0.5 + (p.y + 0.3 + down) / away, z: 0, seen: i > 24 ? 0.1 : i > 22 ? hips : TORSO[i] ? 1 : 0.3 }));
    return { points, world };
  };
  const run = (track: BodyTrack, from: number, ms: number, pose: (t: number) => Parameters<typeof seen>[0]) => {
    const all: number[] = [];
    for (let t = 0; t < ms; t += 40) all.push(track.update(seen(pose(t / ms)), from + t)!.crouch);
    return all;
  };
  const once = (t: number) => Math.sin(t * Math.PI) ** 2;

  it("ayaklar ve bel görünmeden anlaşılır", () => {
    const track = new BodyTrack();
    expect(Math.max(...run(track, 0, 1000, () => ({ hips: 0.2 })))).toBe(0);
    const squat = run(track, 1000, 2000, (t) => ({ down: 0.45 * once(t), hips: 0.2 }));
    expect(Math.max(...squat)).toBe(1);
    expect(squat.at(-1)).toBeLessThan(0.1);
    expect(Math.max(...run(track, 3000, 2000, (t) => ({ down: 0.22 * once(t), hips: 0.2 })))).toBeCloseTo(0.5, 0.9);
  });

  it("kameraya yaklaşmak ve belden eğilmek çömelmek değildir", () => {
    const track = new BodyTrack();
    run(track, 0, 1000, () => ({}));
    expect(Math.max(...run(track, 1000, 2000, (t) => ({ away: 2 - 0.8 * once(t) })))).toBeLessThan(0.1);
    expect(Math.max(...run(track, 3000, 2000, (t) => ({ bow: 0.3 * once(t) })))).toBeLessThan(0.1);
  });

  it("eğik kameraya yürüyenin omuzları görüntüde inse de çömelme sayılmaz (gerçek kayıt)", () => {
    // [ms, omuzların, kalçaların yüksekliği]: kullanıcı kameraya bir adım geldi, geri gitti
    const walk = [[0, 0.191, 0.572], [443, 0.191, 0.574], [932, 0.193, 0.575], [1277, 0.201, 0.596], [1577, 0.22, 0.663], [1899, 0.22, 0.767], [2211, 0.259, 0.916], [2519, 0.25, 0.987], [2852, 0.249, 1.11], [3139, 0.243, 1.146], [3458, 0.25, 1.211], [3748, 0.227, 1.308], [4014, 0.239, 1.38], [4254, 0.254, 1.439], [4531, 0.274, 1.447], [4789, 0.346, 1.605], [5018, 0.399, 1.72], [5240, 0.418, 1.766], [5490, 0.428, 1.795], [5727, 0.293, 1.594], [5987, 0.276, 1.491], [6235, 0.225, 1.241], [6466, 0.235, 1.076], [6701, 0.17, 0.888], [6958, 0.203, 0.843], [7181, 0.193, 0.692], [7418, 0.193, 0.626], [7636, 0.205, 0.596], [7855, 0.199, 0.533]] as const;
    const track = new BodyTrack();
    const put = (at: number, shoulders: number, hips: number) => {
      const points = Array.from({ length: 33 }, (_, i) => ({ x: 0.5 + (i % 2 ? 0.05 : -0.05), y: i < 13 ? shoulders : hips, z: 0, seen: i < 13 ? 1 : 0.4 }));
      return track.update({ points, world: points }, at)!.crouch;
    };
    expect(Math.max(...walk.map(([t, s, h]) => put(t, s, h)))).toBeLessThan(0.2);
    // Döndüğü yerde çömelince yine anlaşılır.
    for (let t = 0; t < 600; t += 50) put(9000 + t, 0.19, 0.53);
    expect(Math.max(...[0.3, 0.42, 0.5, 0.5].map((s, i) => put(9600 + i * 100, s, s + 0.27)))).toBeGreaterThan(0.8);
  });

  it("otururken başlayan, ayağa kalkınca yeniden öğrenilir; zıplamak ayakta duruşu değiştirmez", () => {
    const track = new BodyTrack();
    run(track, 0, 1000, () => ({ down: 0.45 }));
    run(track, 1000, 1500, () => ({}));
    expect(run(track, 2500, 500, () => ({})).at(-1)).toBe(0);
    run(track, 3000, 400, (t) => ({ down: -0.3 * once(t) }));
    expect(run(track, 3400, 500, () => ({})).at(-1)).toBe(0);
    expect(Math.max(...run(track, 4000, 1000, () => ({ down: 0.45 })))).toBe(1);
  });
});

describe("kameranın karesinden el izi", () => {
  it("parlaklık okunur, eller modeli beklemeden gönderilir; okunamayan kare işi bozmaz", async () => {
    const { camera } = open();
    const got: StageFrame[] = [];
    void camera.openStage({ hands: 2 }, (f) => got.push(f));
    const inner = camera as unknown as { stage: { hands: StageHands }; flowing: boolean; flow(stage: object, frame: object, at: number): Promise<void> };
    const [W, H] = [320, 240];
    let closed = 0;
    // Düz zeminde aşağı inen parlak bir el
    const frame = (y: number, broken = false) => ({
      format: "NV12",
      visibleRect: { width: W, height: H },
      allocationSize: () => (W * H * 3) / 2,
      copyTo: async (to: Uint8Array) => {
        if (broken) throw new Error("okunamadı");
        to.fill(60);
        for (let v = -40; v < 40; v++) for (let u = -30; u < 30; u++) to[(Math.round(y * H) + v) * W + W / 2 + u] = 120 + ((u * 7 + v * 5) & 63);
        return [{ offset: 0, stride: W }, { offset: W * H, stride: W }];
      },
      close: () => closed++,
    });
    const palm = (y: number) => [hand(0.5, y, PALM).map((p) => ({ ...p, z: 0 }))];
    const stage = inner.stage;
    await inner.flow(stage, frame(0.4), 0);
    stage.hands.update({ hands: palm(0.4), aspect: 4 / 3, at: 0, busy: false });
    const start = stage.hands.hands[0]!.y;
    for (let i = 1; i <= 4; i++) await inner.flow(stage, frame(0.4 + i * 0.03), i * 33);
    expect(got.at(-1)).toMatchObject({ fresh: "hands", at: 4 * 33 });
    expect(got.at(-1)!.hands[0]!.y - start).toBeCloseTo(0.12, 1.5);
    await inner.flow(stage, frame(0.6, true), 5 * 33);
    expect([got.at(-1)!.at, inner.flowing, closed]).toEqual([4 * 33, false, 6]);
    camera.closeStage();
    vi.unstubAllGlobals();
  });
});

describe("yan duran elin parmakları", () => {
  /** Metre olarak el: `closed` parmakları kapalı, dikey eksende `yaw` derece dönük */
  const hand3 = (yaw: number, closed: number[]) => {
    const points = [{ x: 0, y: 0, z: 0 }];
    for (let f = 0; f < 5; f++) {
      const p = { x: (f - 2) * 0.02, y: -0.02, z: 0 };
      let angle = 0;
      for (let k = 0; k < 4; k++) {
        if (k) angle += closed.includes(f) ? 85 : 3;
        const a = (angle * Math.PI) / 180;
        const long = k ? 0.028 : 0.05;
        if (k || f) points.push({ x: (p.x += k ? 0 : 0.0001), y: (p.y -= long * Math.cos(a)), z: (p.z -= long * Math.sin(a)) });
        else points.push({ ...p });
      }
    }
    const r = (yaw * Math.PI) / 180;
    return points.map((p) => ({ x: p.x * Math.cos(r) + p.z * Math.sin(r), y: p.y, z: p.z * Math.cos(r) - p.x * Math.sin(r) }));
  };
  const show = (stage: StageHands, at: number, yaw: number, closed: number[]) => {
    const world = hand3(yaw, closed);
    stage.update({ hands: [world.map((p) => ({ x: 0.5 + p.x * 1.5, y: 0.6 + p.y * 2, z: p.z }))], world: [world], aspect: 4 / 3, at, busy: false });
    return stage.hands[0]!.fingers.map((p) => p.open);
  };
  const run = (stage: StageHands, from: number, ms: number, yaw: number, closed: number[]) => {
    let open: boolean[] = [];
    for (let at = from; at < from + ms; at += 50) open = show(stage, at, yaw, closed);
    return open;
  };

  it("dönük elde tek parmak okunur ve güvenilir", () => {
    const stage = new StageHands();
    run(stage, 0, 500, 0, []);
    expect(run(stage, 500, 500, 0, [2])).toEqual([true, true, false, true, true]);
    expect(stage.hands[0]!.fingers.every((p) => p.sure === 1)).toBe(true);
  });

  it("el yan dönünce tek parmak kapanmış görünse de son hâli kalır, güven düşer", () => {
    const stage = new StageHands();
    run(stage, 0, 500, 0, [1]);
    expect(run(stage, 500, 1000, 82, [4])).toEqual([true, false, true, true, true]);
    expect(stage.hands[0]!.fingers[4]!.sure).toBeLessThan(0.5);
    // El yeniden dönünce parmak kısa sürede yeniden okunur.
    expect(run(stage, 1500, 500, 0, [4])).toEqual([true, true, true, true, false]);
  });

  it("yumruk yandan da okunur", () => {
    const stage = new StageHands();
    run(stage, 0, 500, 0, []);
    expect(run(stage, 500, 500, 82, [1, 2, 3, 4]).slice(1)).toEqual([false, false, false, false]);
    expect(stage.hands[0]!.fingers[4]!.sure).toBe(1);
  });
});

describe("eli iki okuma arasında izleme", () => {
  const [W, H] = [160, 120];
  /** Beş parmaklı, dik duran bir el (0-1); avucu verilen yerde */
  const handAt = (x: number, y: number) => {
    const points = [{ x, y: y + 0.12 }];
    for (let f = 0; f < 5; f++) for (let k = 1; k <= 4; k++) points.push({ x: x + (f - 2) * 0.028, y: y + 0.05 - k * (f ? 0.045 : 0.025) });
    return points;
  };
  /** O elin göründüğü parlaklık karesi; arka plan düz değildir. */
  const scene = (x: number, y: number) => {
    const data = new Uint8Array(W * H).map((_, i) => 60 + 25 * Math.sin((i % W) / 9) + 20 * Math.cos(Math.floor(i / W) / 7));
    const at = handAt(x, y);
    const dot = (px: number, py: number, light: number) => {
      for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) data[(Math.round(py * H) + v) * W + Math.round(px * W) + u] = light;
    };
    for (let f = 0; f < 5; f++)
      for (let k = 0; k < 4; k++) {
        const [a, b] = [at[k ? f * 4 + k : 0]!, at[f * 4 + k + 1]!];
        for (let t = 0; t <= 1; t += 0.05) dot(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, 170 + f * 12 - k * 8);
      }
    return { width: W, height: H, data };
  };
  /** İnen, dönen ve yükselen el: karedeki yüksekliği */
  const path = [0.3, 0.3, 0.33, 0.4, 0.49, 0.56, 0.6, 0.6, 0.55, 0.47, 0.4, 0.35];
  const input = (y: number | null, at: number): StageInput => ({ hands: y === null ? [] : [handAt(0.4, y).map((p) => ({ ...p, z: 0 }))], aspect: 4 / 3, at, busy: false });

  it("kare küçültülürken parlaklık ortalanır, satır sonundaki boşluk atlanır", () => {
    // 320 × 4 kare, satır başına 352 bayt; ilk iki sütun 100 ve 200
    const raw = new Uint8Array(10 + 352 * 4).fill(7);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 320; x++) raw[10 + y * 352 + x] = x % 2 ? 200 : 100;
    const small = shrink(raw, { offset: 10, stride: 352 }, 1, 320, 4);
    expect([small.width, small.height]).toEqual([160, 2]);
    expect(new Set(small.data)).toEqual(new Set([150]));
  });

  it("model hiç okumadan el, dönüşünde bile izlenir", () => {
    const trail = new Trail();
    trail.anchor([{ gray: scene(0.4, path[0]!), at: 0 }], handAt(0.4, path[0]!), 0);
    path.slice(1).forEach((y, i) => {
      expect(trail.follow({ gray: scene(0.4, y), at: (i + 1) * 33 })).toBe(true);
      expect(trail.moved.y).toBeCloseTo(y - path[0]!, 1.7);
      expect(Math.abs(trail.moved.x)).toBeLessThan(0.02);
    });
  });

  it("el görüntüden çıkınca iz bırakılır", () => {
    const trail = new Trail();
    trail.anchor([{ gray: scene(0.4, 0.4), at: 0 }], handAt(0.4, 0.4), 0);
    expect(trail.follow({ gray: { width: W, height: H, data: new Uint8Array(W * H).fill(20) }, at: 33 })).toBe(false);
    expect(trail.ok).toBe(false);
  });

  it("geç gelen okuma, eli eski yerine geri çekmez", () => {
    const stage = new StageHands();
    path.slice(0, 2).forEach((y, i) => stage.see(scene(0.4, y), i * 33));
    stage.update(input(path[1]!, 33));
    // Model iki kare geriden gelir: 4. karenin sonucu 6. karede.
    for (let i = 2; i <= 6; i++) stage.see(scene(0.4, path[i]!), i * 33);
    const palm = (y: number) => y + 0.018;
    const start = stage.hands[0]!.y;
    expect(start).toBeCloseTo(palm(path[6]!), 1.3);
    stage.update(input(path[4]!, 4 * 33));
    expect(stage.at).toBe(6 * 33);
    expect(Math.abs(stage.hands[0]!.y - start)).toBeLessThan(0.03);
  });

  it("bilgisayar yoğunken yarım saniye geç gelen okumada da el yerinde kalır", () => {
    const stage = new StageHands();
    // El 0,3'ten 0,6'ya iner ve orada durur; saniyede 30 kare
    const y = (i: number) => 0.3 + 0.3 * Math.min(1, i / 9);
    stage.see(scene(0.4, y(0)), 0);
    stage.update(input(y(0), 0));
    for (let i = 1; i <= 17; i++) stage.see(scene(0.4, y(i)), i * 33);
    const before = stage.hands[0]!.y;
    expect(before).toBeCloseTo(0.618, 1.3);
    // Modelin gördüğü, 15 kare önceki eldir.
    stage.update(input(y(2), 2 * 33));
    expect(Math.abs(stage.hands[0]!.y - before)).toBeLessThan(0.04);
    expect(stage.hands[0]!.lost).toBe(false);
  });

  it("modelin göremediği hızlı el kaybolmuş sayılmaz", () => {
    const stage = new StageHands();
    path.slice(0, 2).forEach((y, i) => stage.see(scene(0.4, y), i * 33));
    stage.update(input(path[1]!, 33));
    for (let i = 2; i <= 6; i++) stage.see(scene(0.4, path[i]!), i * 33);
    stage.update(input(null, 4 * 33));
    stage.update(input(null, 6 * 33));
    expect(stage.hands).toHaveLength(1);
    expect(stage.hands[0]!.lost).toBe(false);
    expect(stage.hands[0]!.y).toBeGreaterThan(0.55);
    // Kare okunamaz olursa el asılı kalmaz.
    const stale = new StageHands();
    path.slice(0, 2).forEach((y, i) => stale.see(scene(0.4, y), i * 33));
    stale.update(input(path[1]!, 33));
    for (let at = 100; at < 1200; at += 100) stale.update(input(null, at));
    expect(stale.hands).toEqual([]);
    // Desen de yoksa el kaybolmuştur.
    stage.see({ width: W, height: H, data: new Uint8Array(W * H).fill(20) }, 7 * 33);
    expect(stage.hands[0]!.lost).toBe(true);
  });
});

describe("duruş", () => {
  /** Masada oturan kişi: baş `up` kadar yukarıda, sağ omuz `sag` kadar aşağıda */
  const person = (up: number, { sag = 0, scale = 1, seen = 1, ears = 1 } = {}) => {
    const points = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, seen: 0 }));
    const put = (i: number, x: number, y: number, s = seen) => (points[i] = { x: 0.5 + (x * scale) / ASPECT, y: 0.7 + y * scale, z: 0, seen: s });
    // Modelin görüntüsünde kullanıcının solu sağdadır.
    put(0, 0, -up + 0.02);
    [[2, 0.03], [5, -0.03]].forEach(([i, x]) => put(i!, x!, -up - 0.02));
    [[7, 0.07], [8, -0.07]].forEach(([i, x]) => put(i!, x!, -up, ears));
    put(11, 0.2, 0);
    put(12, -0.2, sag);
    return points;
  };
  it("başın ve omuzların yerini aynalı verir; kamburu gösterir, uzaklıktan etkilenmez", () => {
    const upright = postureOf(person(0.3), ASPECT, 5)!;
    expect([upright.at, upright.head.x, upright.head.y]).toEqual([5, expect.closeTo(0.5), expect.closeTo(0.4)]);
    expect(upright.leftShoulder.x).toBeLessThan(upright.rightShoulder.x);
    expect([upright.width, upright.neck, upright.tilt]).toEqual([expect.closeTo(0.4), expect.closeTo(0.75), expect.closeTo(0)]);
    expect(postureOf(person(0.3, { scale: 0.7 }), ASPECT, 0)!.neck).toBeCloseTo(0.75);
    expect(postureOf(person(0.22), ASPECT, 0)!.neck).toBeLessThan(0.6);
    expect(postureOf(person(0.3, { sag: 0.05 }), ASPECT, 0)!.tilt).toBeCloseTo(7.1, 0);
    // Saçın kapattığı kulak yerine gözlere bakılır; görünmeyen omuz için sayı uydurulmaz.
    expect(postureOf(person(0.3, { ears: 0.1 }), ASPECT, 0)!.neck).toBeCloseTo(0.8, 1);
    expect(postureOf(person(0.3, { seen: 0.3 }), ASPECT, 0)).toBeNull();
    expect(postureOf(undefined, ASPECT, 0)).toBeNull();
    // Tek sıçrayan bakış örneği bozmaz.
    expect(typical([0.3, 0.1, 0.31, 0.29, 0.3].map((up, i) => postureOf(person(up), ASPECT, i)!))!.neck).toBeCloseTo(0.75);
  });
  it("yalnızca dinleyen varken, 10 saniyede bir bakar; oyunda, tam ekranda ve başka ekranda durup bellekten çıkar", async () => {
    vi.useFakeTimers({ toFake: ["performance", "setTimeout", "clearTimeout"] });
    try {
      const { camera, inner, frame } = open();
      const got: (Posture | null)[] = [];
      /** Geçen saniyelerde vücuda kaç kez bakıldı */
      const looks = async (seconds: number) => {
        let n = 0;
        for (let i = 0; i < seconds * 10; i++) {
          await vi.advanceTimersByTimeAsync(100);
          if (!frame().includes("body")) continue;
          n++;
          await inner.use({ type: "sight", at: performance.now(), came: performance.now(), aspect: ASPECT, took: 1, body: { points: person(0.3), world: [] } });
        }
        return n;
      };
      expect([await looks(30), inner.eyes.body!.loaded]).toEqual([0, false]);
      const stop = camera.onPosture((p) => got.push(p));
      expect(await looks(1)).toBe(1);
      expect(await looks(60)).toBe(6);
      expect(got.at(-1)!.neck).toBeCloseTo(0.75);
      // Örnek alırken sık bakılır.
      const sample = camera.posture();
      expect(await looks(2)).toBe(7);
      expect((await sample)!.neck).toBeCloseTo(0.75);
      for (const pace of ["game", "light"] as const) {
        camera.front = pace;
        expect([await looks(30), inner.eyes.body!.loaded, await camera.posture()]).toEqual([0, false, null]);
        camera.front = "full";
        expect(await looks(5)).toBeLessThanOrEqual(1);
        expect(await looks(20)).toBeGreaterThanOrEqual(1);
      }
      await camera.openStudio(() => {});
      expect([await looks(30), inner.eyes.body!.loaded]).toEqual([0, false]);
      camera.closeStudio();
      await looks(20);
      stop();
      expect([await looks(30), inner.eyes.body!.loaded]).toEqual([0, false]);
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });
});

describe("masada olma", () => {
  /** Saniyede bir bakılır; `look` görüntüde insan var mı */
  const watch = (seat: Seat, from: number, secs: number, look: (s: number) => boolean) => {
    for (let s = 0; s < secs; s++) if (seat.doubtful(from + s * 1000) && seat.person(look(s), from + s * 1000)) return s;
    return undefined;
  };
  it("başını çeviren kalkmış sayılmaz, kalkan 25 saniyede anlaşılır", () => {
    const seat = new Seat(0);
    expect(seat.face(true, 1000)).toBe(false);
    // Beş dakika yan ekrana bakıyor: yüz yok ama kişi görünüyor.
    expect(watch(seat, 2000, 300, () => true)).toBeUndefined();
    expect(seat.here).toBe(true);
    seat.moved(303_000);
    const gone = watch(seat, 304_000, 60, () => false)!;
    expect(gone).toBeLessThanOrEqual(30);
    expect(seat.here).toBe(false);
  });
  it("gelişi iki kez görülen yüz ya da klavye bildirir; açılıştaki kişi gelmiş sayılmaz", () => {
    const seat = new Seat(0);
    expect(seat.sign(500)).toBe(false);
    seat.moved(1000);
    watch(seat, 2000, 60, () => false);
    expect(seat.here).toBe(false);
    expect([seat.face(true, 70_000), seat.face(false, 71_000), seat.face(true, 72_000), seat.face(true, 73_000)]).toEqual([false, false, false, true]);
    expect(seat.sign(74_000)).toBe(false);
  });
  it("kıpırtı olmadan görünmez olan kişi (ışık söndü) hemen kalkmış sayılmaz", () => {
    const seat = new Seat(0);
    seat.sign(100_000);
    expect(watch(seat, 101_000, 150, () => false)).toBeUndefined();
    expect(seat.here).toBe(true);
  });
});

describe("deneme kipi", () => {
  it("denerken Windows'a hiçbir hareket gitmez, basılı düğme yine bırakılır", async () => {
    vi.stubGlobal("navigator", {});
    vi.stubGlobal("addEventListener", () => {});
    vi.stubGlobal("window", {});
    const sent: object[] = [];
    const done: string[] = [];
    const deps = {
      settings: () => DEFAULT_SETTINGS, modes: () => [], screen: () => undefined,
      hand: async (move: object) => (sent.push(move), 60_000), media: async (what: string) => (done.push(what), "done"),
      listen: () => done.push("listen"), silence: () => done.push("silence"), startMode: () => done.push("mode"), answer: () => done.push("answer"), speaking: () => false, question: () => null,
    } as unknown as CameraDeps;
    const camera = new Camera(deps);
    const inner = camera as unknown as { perform(e: HandEvent): Promise<void>; ask(e: object): Promise<void> };
    const moves: HandEvent[] = [{ zoom: 1 }, { wheel: 120 }, { x: 0.5, y: 0.5, button: "right" }, { key: "volume_up" }, { gesture: "ok" }, { gesture: "palm" }, { gesture: "call" }, { gesture: "fist" }, { gesture: "fist", opened: true }];
    camera.practise(true);
    for (const e of moves) await inner.perform(e);
    // Buraya kadar gelen bir hareket olsa bile kapıda durur.
    await inner.ask({ zoom: 1 });
    expect([sent.filter((m) => Object.keys(m).length), done]).toEqual([[], []]);
    await inner.ask({ button: "up" });
    expect(sent.at(-1)).toEqual({ button: "up" });
    // Kip kapanınca aynı hareketler gider: yukarıdaki sonuç boşuna değildir.
    camera.practise(false);
    sent.length = 0;
    for (const e of moves) await inner.perform(e);
    expect(sent.length).toBeGreaterThanOrEqual(5);
    expect(done).toEqual(["listen", "pause", "resume"]);
    vi.unstubAllGlobals();
  });
});

describe("elin dairesi (ok yerine)", () => {
  it("parmaklar yaklaştıkça 1'e çıkar; yönetmeyen elde boştur", () => {
    const hands = new Hands();
    let at = 1000;
    const see = (frames: number, h: Point[] | null, quiet = 60_000) => {
      for (let i = 0; i < frames; i++) hands.update({ hands: h ? [h] : [], aspect: ASPECT, at: (at += 50), quiet, blocked: [] });
      return hands.near;
    };
    expect(see(3, hand(0.5, 0.5, POINT))).toBeUndefined();
    const open = see(12, hand(0.5, 0.5, POINT))!;
    expect(open).toBeLessThan(0.7);
    expect(see(4, hand(0.5, 0.5, PINCH))).toBe(1);
    // Yumrukta uçlar yan yanadır ama tıklama değildir.
    expect(see(12, hand(0.5, 0.5, {}))).toBe(0);
    expect(see(12, null)).toBeUndefined();
    see(12, hand(0.5, 0.5, POINT));
    expect(see(1, hand(0.5, 0.5, POINT), 100)).toBeUndefined();
  });

  it("yalnızca el bilgisayarı yönetirken istenir; el inince, denerken ve ayar kapalıyken ok kalır", async () => {
    vi.stubGlobal("navigator", {});
    vi.stubGlobal("addEventListener", () => {});
    vi.stubGlobal("window", {});
    const sent: { near?: number; x?: number }[] = [];
    let settings = { ...DEFAULT_SETTINGS };
    const deps = { settings: () => settings, modes: () => [], screen: () => undefined, hand: async (move: object) => (sent.push(move), 60_000), speaking: () => false, question: () => null, away: () => {} } as unknown as CameraDeps;
    const camera = new Camera(deps);
    const inner = camera as unknown as { state: string; quiet: number; deskKnown: boolean; follow(h: Point[][], s: object): Promise<void>; ask(e: object): Promise<void> };
    Object.assign(inner, { state: "on", quiet: 60_000, deskKnown: true });
    let at = performance.now();
    const see = async (frames: number, h: Point[][]) => {
      for (let i = 0; i < frames; i++) await inner.follow(h, { aspect: ASPECT, at: (at += 50) });
    };
    await see(20, [hand(0.5, 0.5, POINT)]);
    await inner.ask({});
    expect(sent.at(-1)!.near).toBeTypeOf("number");
    sent.length = 0;
    await see(12, []);
    // El inince bir kez, dairesiz sorulur: ok o an döner.
    expect(sent.length).toBeGreaterThan(0);
    expect(sent.at(-1)).toEqual({});
    await see(20, [hand(0.5, 0.5, POINT)]);
    settings = { ...settings, handCursor: false };
    await inner.ask({ x: 0.5, y: 0.5 });
    expect(sent.at(-1)).toEqual({ x: 0.5, y: 0.5 });
    settings = { ...settings, handCursor: true };
    camera.practise(true);
    await inner.ask({ x: 0.5, y: 0.5 });
    expect(sent.at(-1)).toEqual({});
    vi.unstubAllGlobals();
  });
});

describe("kağıt okuma", () => {
  const read = (parts: string, again: string, h = 34): PaperRead => ({ parts: parts.split("|").map((x, i) => ({ t: x, x: 10, y: i * 60, w: 400, h })), again: again.split("|").map((x) => ({ t: x })) });
  const LIST = "ALIŞVERİŞ LİSTESİ|Süt, yoğurt ve iki ekmek|Toplam 384,50 TL";

  it("iki okuma birbirini tutunca yazıyı verir", async () => {
    const turns: number[] = [];
    const seen = await readPaper(async (turn) => (turns.push(turn), read(LIST, LIST.replace("Süt,", "Süt."))));
    expect(turns).toEqual([0]);
    expect(seen).toMatchObject({ pictured: true, parts: [{ t: "ALIŞVERİŞ LİSTESİ" }, { t: "Süt, yoğurt ve iki ekmek" }, { t: "Toplam 384,50 TL" }] });
  });

  it("baş aşağı tutulan kağıdı çevirip okur", async () => {
    const turns: number[] = [];
    const seen = await readPaper(async (turn) => (turns.push(turn), turn === 180 ? read(LIST, LIST) : read("ewınun ıÂeweuŞn aKaqnğ", "ewıuun Âewe uşn 9e aqng")));
    expect(turns).toEqual([0, 180]);
    expect(typeof seen).toBe("object");
  });

  it("uydurma harfleri okumaz, ne yapılacağını söyler", async () => {
    expect(await readPaper(async () => read("AUŞvERtŞ ÜSTESİ 50 n", "ALJŞ Cura 18 su rgt"))).toBe("Yazıyı net göremiyorum. Kağıdı sabit tutup ışığa çevirin.");
    expect(await readPaper(async () => read("AUŞvERtŞ ÜSTESİ 50 n", "ALJŞ Cura 18 su rgt", 14))).toBe("Yazı bana küçük geliyor. Kağıdı kameraya biraz yaklaştırın.");
    expect(await readPaper(async () => ({ parts: [], again: [] }))).toBe("Kağıtta yazı göremiyorum. Yazılı yüzünü kameraya çevirip biraz yaklaştırın.");
    expect(await readPaper(async () => "yardımcı yok")).toBe("yardımcı yok");
  });

  it("benzerliği harf harf ölçer", () => {
    expect(agreement("kitap", "kitap")).toBe(1);
    expect(agreement("kitap", "kitep")).toBeCloseTo(0.8);
    expect(agreement("kitap", "")).toBe(0);
  });

  it("en net kareyi seçer; arkası boş olsa da", () => {
    const [w, h] = [160, 120];
    const page = (soft: boolean) => {
      const g = new Uint8Array(w * h).fill(90);
      for (let y = 40; y < 80; y++) for (let x = 50; x < 110; x++) g[y * w + x] = soft ? 150 + 20 * Math.sin(x / 2) : x % 4 < 2 ? 40 : 230;
      return g;
    };
    expect(sharpness(page(false), 0, w, 1, w, h)).toBeGreaterThan(5 * sharpness(page(true), 0, w, 1, w, h));
  });

  it("kamera kapalıyken ve telefonda nedenini söyler", async () => {
    vi.stubGlobal("navigator", {});
    vi.stubGlobal("addEventListener", () => {});
    const deps = { settings: () => DEFAULT_SETTINGS, modes: () => [] } as unknown as CameraDeps;
    vi.stubGlobal("window", {});
    expect(await new Camera(deps).paper()).toBe("Kağıdı yalnızca bilgisayardaki Velmor okuyabilir.");
    // Kapalı kamera kendiliğinden açılmaz: soracak olan `sheet.ts`'tir.
    expect(await new Camera({ ...deps, paper: async () => "" }).paper()).toBeNull();
    vi.unstubAllGlobals();
  });

  describe("kağıt için açılan kamera", () => {
    function borrowed(over: Partial<Record<"connect", (run: number) => Promise<boolean>>> = {}) {
      vi.stubGlobal("navigator", {});
      vi.stubGlobal("addEventListener", () => {});
      vi.stubGlobal("window", {});
      const seen: string[] = [];
      const deps = { settings: () => ({ ...DEFAULT_SETTINGS, handControl: true }), modes: () => [], hand: async () => 0, speaking: () => false, paper: async () => (seen.push(camera.wanted ? "açıkken" : "kapandıktan sonra"), read(LIST, LIST)) } as unknown as CameraDeps;
      const camera = new Camera(deps);
      const inner = camera as unknown as { state: string; run: number; steering: boolean; connect(run: number): Promise<boolean>; sheet(): Promise<Uint8Array>; warm(): Promise<void> };
      inner.connect = over.connect ?? (async () => ((inner.state = "on"), true));
      inner.sheet = async () => (seen.push(`kare, eller ${inner.steering ? "aranıyor" : "aranmıyor"}`), new Uint8Array(200));
      inner.warm = async () => {};
      return { camera, inner, seen };
    }

    it("kare alınınca hemen kapanır, eller hiç aranmaz", async () => {
      const x = borrowed();
      expect(await x.camera.paper(true)).toMatchObject({ parts: [{ t: "ALIŞVERİŞ LİSTESİ" }, {}, {}] });
      expect(x.seen).toEqual(["kare, eller aranmıyor", "kapandıktan sonra"]);
      expect(x.camera.wanted).toBe(false);
      vi.unstubAllGlobals();
    });

    it("zaten açık kamera açık kalır", async () => {
      const x = borrowed();
      await x.camera.act("on");
      expect(await x.camera.paper(true)).toMatchObject({ pictured: true });
      expect(x.seen).toEqual(["kare, eller aranıyor", "açıkken"]);
      expect(x.camera.wanted).toBe(true);
      vi.unstubAllGlobals();
    });

    it("kullanıcı o sırada kamerayı açtırırsa kapanmaz, kapattırırsa okunmaz", async () => {
      const x = borrowed();
      x.inner.sheet = async () => (await x.camera.act("on"), new Uint8Array(200));
      expect(await x.camera.paper(true)).toMatchObject({ pictured: true });
      expect(x.camera.wanted).toBe(true);
      const y = borrowed();
      y.inner.sheet = async () => (y.camera.close(), new Uint8Array(200));
      expect(await y.camera.paper(true)).toBe("Kamera kapandı.");
      expect(y.seen).toEqual([]);
      vi.unstubAllGlobals();
    });

    it("o sırada Atölye açılırsa kamera onunla birlikte kapanır", async () => {
      const x = borrowed();
      x.inner.sheet = async () => (await x.camera.openStudio(() => {}), new Uint8Array(200));
      expect(await x.camera.paper(true)).toMatchObject({ pictured: true });
      expect(x.camera.wanted).toBe(true);
      x.camera.closeStudio();
      expect(x.camera.wanted).toBe(false);
      vi.unstubAllGlobals();
    });

    it("kamera takılı değilse nedenini söyler, takılmasını beklemez", async () => {
      const x = borrowed({ connect: async () => ((x.inner.state = "missing"), false) });
      expect(await x.camera.paper(true)).toBe("Bağlı bir kamera bulamadım.");
      expect(x.camera.wanted).toBe(false);
      vi.unstubAllGlobals();
    });
  });

  describe("iki dilde okuma", () => {
    const GOOD = "Yarım kilo kıyma, üç soğan|Çamaşır deterjanı|Cuma akşamı saat 18:30'da";
    const BAD = "Yarm kilo klyma, üG sogan|Camaslr deterjan|Cuma aksaml saat 18:30'da";
    const LETTER = "Liebe Eltern, am Donnerstag findet|in der Schule ein Elternabend statt.|Bitte geben Sie uns Bescheid.";
    const by = (one: Partial<Record<Lang, string>>, asked: string[], langs: Lang[] = ["tr", "de"]) => async (turn: number, lang?: Lang) => (asked.push(`${turn}${lang}`), { ...read(one[lang!] ?? "x", one[lang!] ?? "y"), langs });

    it("Almanca Velmor Türkçe kağıdı Türkçe okur ve dilini söyler", async () => {
      const asked: string[] = [];
      const seen = (await readPaper(by({ tr: GOOD, de: BAD }, asked), "de")) as Sheet;
      expect(asked).toEqual(["0de", "0tr"]);
      expect(seen.lang).toBe("tr");
      expect(seen.parts.map((p) => p.t).join("|")).toBe(GOOD);
    });

    it("kağıt Velmor'un dilindeyse ikinci kez okunmaz", async () => {
      const asked: string[] = [];
      expect(await readPaper(by({ de: LETTER, tr: LETTER }, asked), "de")).toMatchObject({ lang: "de" });
      expect(asked).toEqual(["0de"]);
    });

    it("İngilizce kurulu değilse Türkçe okuyucunun ı ve İ harfleri yerine Almanca okuma alınır", async () => {
      const asked: string[] = [];
      const seen = (await readPaper(by({ tr: "ELECTRICITY BİLL|Due date 12 January|Please pay the total amount", de: "ELECTRICITY BILL|Due date 12 January|Please pay the total amount" }, asked), "tr")) as Sheet;
      expect(seen.lang).toBe("en");
      expect(seen.parts[0]!.t).toBe("ELECTRICITY BILL");
    });

    it("yazının dilini tanıdık sözlerden bilir; az sözde susar", () => {
      expect(tongue("Anahtarı komşuya bıraktım. Akşam 8 gibi dönerim.")).toBe("tr");
      expect(tongue("Bitte die Blumen gießen und den Schlüssel mitnehmen")).toBe("de");
      expect(tongue("Please water the flowers and call the office")).toBe("en");
      expect(tongue("12345 KG 77")).toBeUndefined();
    });

    it("tutmayan ve bozuk satır belirsiz kalır, öbür okumanın gördüğü satırın yeri boş bırakılır", () => {
      const r: PaperRead = {
        parts: [{ t: "ELEKTRİK FATURASI", x: 0, y: 0, w: 9, h: 30 }, { t: "Turhm G3BAo xq", x: 0, y: 100, w: 9, h: 30 }, { t: "kundendiens+ +äolich øeöffne+", x: 0, y: 200, w: 9, h: 30 }, { t: "Tüketim 214 kWh", x: 0, y: 300, w: 9, h: 30 }],
        again: [{ t: "ELEKTRİK FATURASI", x: 0, y: 0, w: 9, h: 15 }, { t: "Tutar 638,40 TL", x: 0, y: 50, w: 9, h: 15 }, { t: "kundendiens+ +äolich øeöffne+", x: 0, y: 100, w: 9, h: 15 }, { t: "Tüketim 214 kWh", x: 0, y: 150, w: 9, h: 15 }, { t: "Son ödeme tarihi", x: 0, y: 200, w: 9, h: 15 }],
      };
      expect(lines(r).map((p) => !!p.doubt)).toEqual([false, true, true, false, true]);
    });
  });
});
