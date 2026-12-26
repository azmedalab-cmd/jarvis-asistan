import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { flight, FLIGHT_MS } from "../electron/flight";
import { Orb } from "../src/orb";
import { ORB, OrbFace, type OrbPhase, type OrbTask, type Pose } from "../src/sahne/orb";
import { ownOf } from "../src/sahne/orb-own";
import { dipOf, dressOf, Stone, type Rgb } from "../src/sahne/stone";
import type { OrbLight } from "../electron/orb";

afterEach(() => void vi.unstubAllGlobals());

const PHASES: OrbPhase[] = ["off", "lost", "waiting", "hearing", "thinking", "speaking"];
/** Küre durana kadar kaç resim çizildi; durmuyorsa `limit` */
const until = (face: OrbFace, limit = 60, level = 0) => {
  for (let n = 1; n <= limit; n++) if (face.frame(level)) return n;
  return limit;
};
const poseOf = (face: OrbFace) => (face as unknown as { now: Pose }).now;
const shown = (phase: OrbPhase) => {
  const face = new OrbFace(phase);
  face.show(true);
  until(face);
  return face;
};

/** Kürenin şimdiki resmi; `at`: ortasına göre yer (yarıçapın payı, y yukarı), rengi ve saydamlığı */
const SIZE = 152;
function pictureOf(face: OrbFace, own?: Rgb, camera = false) {
  const data = new Uint8ClampedArray(SIZE * SIZE * 4);
  new Stone().draw(data, SIZE, poseOf(face), dressOf(own), [], [], camera);
  return (x: number, y: number) => {
    const r = (ORB.radius * SIZE) / ORB.size;
    const i = (Math.round(SIZE / 2 - y * r) * SIZE + Math.round(SIZE / 2 + x * r)) * 4;
    return { r: data[i]!, g: data[i + 1]!, b: data[i + 2]!, a: data[i + 3]! };
  };
}
/** Öne dönükken V'nin dibi, sol ve sağ kolunun ortası ve ucuna yakın yeri */
const DIP = [0, -0.52] as const;
const arm = (side: number, k: number) => [side * 0.5 * k, -0.6 + 1.185 * k] as const;

describe("yüzen küre", () => {
  it("beklerken, kapalıyken ve sorarken çizim durur; dinlerken, düşünürken ve konuşurken sürer", () => {
    expect(PHASES.map((phase) => until(shown(phase), 40) < 40)).toEqual([true, true, true, false, false, false]);
    // Onay beklerken hâl hâlâ "düşünüyor"dur, ama küre kullanıcıyı bekler.
    const face = shown("thinking");
    face.work("ask");
    expect(until(face, 40)).toBeLessThan(24);
    expect(poseOf(face).roll).toBeLessThan(-0.15);
    face.work("yes");
    until(face, 40);
    expect(poseOf(face)).toMatchObject({ roll: 0, chase: 1 });
  });

  it("az harekette her haberde tek resim çizilir", () => {
    const face = new OrbFace("waiting");
    face.calm = true;
    face.show(true);
    expect(until(face)).toBe(1);
    expect(PHASES.map((phase) => (face.tell(phase), until(face, 40, 0.8)))).toEqual([1, 1, 1, 1, 1, 1]);
    face.look({ x: 1, y: 0 });
    expect(until(face)).toBe(1);
    // Kısa iş sürerken imleç çıkarsa da, dönerse de oynamaz.
    for (const go of [() => face.send(), () => face.take(true)]) {
      face.work("remind");
      face.frame();
      go();
      expect(until(face)).toBe(1);
    }
  });

  it("gizliyken haberlerle görünür olmaz, sonradan gelen cevap yarıdan başlamaz", () => {
    const face = new OrbFace("waiting");
    for (const task of ["remind", "ask", "done"] as OrbTask[]) face.work(task);
    face.tell("speaking");
    face.frame();
    expect(poseOf(face)).toMatchObject({ born: 0, heat: 0 });
    face.show(true);
    until(face);
    expect(poseOf(face).born).toBe(1);
    // Soru küre gizliyken sorulmuş: "hayır" hiçbir şey yapmaz, "evet" ışığını toplayarak başlar.
    face.work("no");
    face.frame();
    expect(poseOf(face).yaw).toBe(0);
    face.work("yes");
    face.frame();
    expect(poseOf(face).hi).toBeLessThan(0.3);
  });

  it("çekilince çizimi biter ve boş kalır", () => {
    const face = shown("waiting");
    face.show(false);
    expect(until(face)).toBeLessThanOrEqual(ORB.frames);
    expect(poseOf(face)).toMatchObject({ born: 0, heat: 0 });
  });

  it("geçişler sıçramaz: belirirken küre bir daha kaybolmaz, bekleyişe dönerken ışık geri yükselmez", () => {
    const face = new OrbFace("waiting");
    face.show(true);
    const born: number[] = [];
    for (let i = 0; i < 12; i++) born.push((face.frame(), poseOf(face).born));
    expect(born).toEqual([...born].sort((a, b) => a - b));
    face.tell("speaking");
    until(face, 20, 0.6);
    face.tell("waiting");
    const reach: number[] = [];
    for (let i = 0; i < 8; i++) reach.push((face.frame(), poseOf(face).hi));
    expect(reach).toEqual([...reach].sort((a, b) => b - a));
  });

  it("imleç dışarıdayken oyuğu boştur ve ona döner; imleç gelince ışığı yerine oturur", () => {
    const face = shown("thinking");
    const from = face.send();
    expect(from.y).toBeGreaterThan(ORB.radius * 0.4);
    face.look({ x: -0.8, y: 0.2 });
    expect(until(face, 40)).toBeLessThan(20);
    expect(poseOf(face)).toMatchObject({ heat: 0, ring: 0, chase: 0 });
    expect(poseOf(face).yaw).toBeLessThan(-0.3);
    face.take(true);
    face.frame();
    expect(poseOf(face).heat).toBeGreaterThan(1);
    expect(until(face, 40)).toBe(40);
    expect(poseOf(face).chase).toBe(1);
  });
});

describe("gece taşı", () => {
  const warm = ({ r, b }: { r: number; b: number }) => r - b;

  it("beklerken V'nin dibi kor gibidir, uçları karanlık; dinlerken ışık uçlara varır; kapalıyken söner", () => {
    const look = (phase: OrbPhase) => {
      const face = shown(phase);
      Object.assign(poseOf(face), { yaw: 0, pitch: 0 });
      const at = pictureOf(face);
      const { r, g } = at(...DIP);
      return { dip: warm(at(...DIP)), light: r + g, tip: warm(at(...arm(1, 0.9))) };
    };
    const [waiting, hearing, off] = [look("waiting"), look("hearing"), look("off")];
    expect(waiting.dip).toBeGreaterThan(80);
    expect(waiting.tip).toBeLessThan(0);
    expect(hearing.light).toBeGreaterThan(waiting.light + 15);
    expect(hearing.tip).toBeGreaterThan(60);
    expect(Math.max(off.dip, off.tip)).toBeLessThan(0);
  });

  it("biten işte V'nin yalnızca kısa sol yarısı ve uzun sağ kolu yanar: onay işareti", () => {
    const face = shown("waiting");
    face.work("done");
    for (let i = 0; i < 9; i++) face.frame();
    Object.assign(poseOf(face), { roll: 0 });
    const at = pictureOf(face);
    expect([warm(at(...arm(-1, 0.25))), warm(at(...arm(1, 0.5))), warm(at(...arm(1, 0.85)))].every((v) => v > 80)).toBe(true);
    expect(warm(at(...arm(-1, 0.8)))).toBeLessThan(20);
  });

  it("ışığı seçilen görünüşün rengindedir", () => {
    const face = shown("hearing");
    const [gold, red, ice] = [undefined, [255, 74, 60], [111, 216, 247]].map((own) => pictureOf(face, own as Rgb | undefined)(...arm(1, 0.4)));
    expect(gold!.r).toBeGreaterThan(gold!.g);
    expect(gold!.g).toBeGreaterThan(gold!.b + 60);
    expect(red!.r).toBeGreaterThan(red!.g + 60);
    expect(ice!.b).toBeGreaterThan(ice!.r + 40);
  });

  it("kamera açıkken merceği her hâlde parlaktır, kapalıyken yoktur", () => {
    for (const phase of PHASES) {
      const face = shown(phase);
      const bright = (camera: boolean) => Math.min(...Object.values(pictureOf(face, undefined, camera)(0.69, 0.5)));
      expect(bright(true)).toBeGreaterThan(215);
      expect(bright(false)).toBeLessThan(170);
    }
  });

  it("belirirken önce havada yalnızca ışık vardır; taşın yeri saydamdır", () => {
    const face = new OrbFace("waiting");
    face.show(true);
    for (let i = 0; i < 3; i++) face.frame();
    const at = pictureOf(face);
    expect(at(...arm(1, 0.5)).a).toBeGreaterThan(200);
    expect(at(0.75, -0.3).a).toBeLessThan(12);
    expect(pictureOf(shown("waiting"))(0.75, -0.3).a).toBe(255);
  });

  it("V'nin dibinin yeri, taşın dönüşüyle birlikte bilinir", () => {
    const front = dipOf({ yaw: 0, pitch: 0, roll: 0 });
    expect(front.x).toBeCloseTo(0);
    expect(front.y).toBeCloseTo(0.6, 1);
    expect(dipOf({ yaw: 0.4, pitch: 0, roll: 0 }).x).toBeGreaterThan(0.25);
    expect(dipOf({ yaw: 0, pitch: 0.3, roll: 0 }).y).toBeLessThan(front.y);
  });
});

describe("Ultron ve reaktörün eski küçük çizimi", () => {
  it("istenince her hâlde taşın yerine çizilir; kamera açıkken işareti yanar", () => {
    let calls: unknown[][] = [];
    const g = new Proxy({}, { get: (_, key) => (...args: unknown[]) => (calls.push([key, ...args]), { addColorStop() {} }), set: () => true }) as CanvasRenderingContext2D;
    vi.stubGlobal("document", { createElement: () => ({ getContext: () => g }) });
    for (const look of ["face", "sphere", "reactor"] as const)
      for (const phase of PHASES)
        for (const camera of [false, true]) {
          const face = shown(phase);
          face.own = ownOf({ look, ultronColor: "red" });
          face.camera = camera;
          // Taş resmini hazır koyar, eski çizim kalemle çizer.
          calls = [];
          face.draw(g, ORB.size);
          const names = calls.map(([name]) => name);
          expect(names).not.toContain("putImageData");
          expect(names.filter((name) => name === "stroke").length).toBeGreaterThan(1);
          expect(calls.some(([name, x, y]) => name === "arc" && x === 23.5 && y === -23.5)).toBe(camera);
        }
  });

  it("Velmor'da yoktur; görünüş değişmedikçe aynı çizim sürer", () => {
    expect(ownOf({ look: "velmor", ultronColor: "red" })).toBeUndefined();
    const face = ownOf({ look: "face", ultronColor: "red" });
    expect(ownOf({ look: "face", ultronColor: "red" })).toBe(face);
    expect(ownOf({ look: "face", ultronColor: "blue" })).not.toBe(face);
  });
});

describe("Pilot'un imleci kürenin V'sidir", () => {
  it("sayfasındaki altın V, kürenin çizdiği V ile aynı yerde ve aynı biçimdedir", () => {
    // Küre dört kat büyük çizilir: yalnızca V yanar.
    const k = 4;
    const size = ORB.size * k;
    const data = new Uint8ClampedArray(size * size * 4);
    const front = { yaw: 0, pitch: 0, roll: 0, sink: 0 };
    new Stone().draw(data, size, { ...front, lo: -1.4, hi: 1.4, soft: 0.05, heat: 1.6, ring: 0, arc: 0, chase: 0, turn: 0, halo: 0, warm: 0, life: 1, born: 1 }, dressOf());
    const dip = dipOf(front);
    const page = readFileSync(new URL("../public/imlec.html", import.meta.url), "utf8");
    // Dik duran V: gövde yukarı bakar, kollar iki yana 23 derece açılır (`lock`, `unlock`). Kolun dibi yuvarlaktır.
    const arms = [...page.matchAll(/class="cast" d="([^"]+)A([\d.]+)/g)].map(([, d, round], i) => {
      const n = d!.match(/-?[\d.]+/g)!.map(Number);
      const turn = ((-90 + (i ? -23 : 23)) * Math.PI) / 180;
      const at = (px: number, py: number) => [size / 2 + k * (dip.x * ORB.radius + px * Math.cos(turn) - py * Math.sin(turn)), size / 2 + k * (dip.y * ORB.radius + px * Math.sin(turn) + py * Math.cos(turn))] as const;
      const [ax, ay, bx, by] = [n[0]!, n[1]!, n.at(-2)!, n.at(-1)!];
      return { line: n.flatMap((px, j) => (j % 2 ? [] : [at(px, n[j + 1]!)])), end: at((ax + bx) / 2 + Math.sqrt(Number(round) ** 2 - ((ax - bx) ** 2 + (ay - by) ** 2) / 4), (ay + by) / 2), round: Number(round) * k };
    });
    expect(arms).toHaveLength(2);
    const within = (x: number, y: number) => arms.some(({ line, end, round }) => Math.hypot(x - end[0], y - end[1]) < round || line.reduce((odd, [ax, ay], i) => {
      const [bx, by] = line[(i + 1) % line.length]!;
      return ay > y !== by > y && x < ax + ((y - ay) * (bx - ax)) / (by - ay) ? !odd : odd;
    }, false));
    // Kıyıdan bir noktadan uzak her yerde ikisi aynı şeyi söyler: içeride altın, dışarıda taş.
    const ring = Array.from({ length: 16 }, (_, a) => [k * Math.cos((a * Math.PI) / 8), k * Math.sin((a * Math.PI) / 8)] as const);
    const count = { inside: 0, outside: 0, wrong: 0 };
    for (let y = 0; y < size; y += 2)
      for (let x = 0; x < size; x += 2) {
        const here = within(x, y);
        if (ring.some(([dx, dy]) => within(x + dx, y + dy) !== here)) continue;
        count[here ? "inside" : "outside"]++;
        // Altın parlak ve sarıdır; çevresine vurduğu ışık koyu, taşın parıltısı aktır.
        const [, green, blue] = data.subarray((y * size + x) * 4);
        if ((green! > 150 && green! - blue! > 40) !== here) count.wrong++;
      }
    expect(count.inside).toBeGreaterThan(100);
    expect(count.wrong).toBe(0);
  });
});

describe("Pilot'un imlecinin yolu", () => {
  it("tam yerinden kalkar, tam yerine konar, hep ileri gider ve yolu fazla uzatmaz", () => {
    for (const to of [{ x: 900, y: 40 }, { x: -700, y: -300 }, { x: 3, y: 500 }, { x: 0, y: 0 }]) {
      const from = { x: 0, y: 0 };
      const path = flight(from, to);
      expect(path.at(0)).toEqual(from);
      expect(path.at(1).x).toBeCloseTo(to.x);
      expect(path.at(1).y).toBeCloseTo(to.y);
      let long = 0;
      for (let i = 1; i <= 50; i++) long += Math.hypot(path.at(i / 50).x - path.at((i - 1) / 50).x, path.at(i / 50).y - path.at((i - 1) / 50).y);
      const straight = Math.hypot(to.x, to.y);
      expect(long).toBeLessThanOrEqual(straight * 1.12 + 1e-6);
      // Konarken yarım turdan fazla dönmez.
      expect(Math.abs(path.to - 52)).toBeLessThanOrEqual(180);
      expect(Math.abs(path.from - path.to)).toBeLessThanOrEqual(180);
      // Kürede dik durur (yukarı bakar), dikleşirken de kısa yandan döner.
      expect((((path.up + 90) % 360) + 360) % 360).toBeCloseTo(0);
      expect(Math.abs(path.up - path.to)).toBeLessThanOrEqual(180);
    }
    expect(FLIGHT_MS).toBeLessThan(400);
  });
});

describe("kürenin penceresi", () => {
  type Handler = (e: Record<string, unknown>) => void;
  /** Sahte sayfa: çizim sayılır, olaylar elle verilir. */
  function world(look: "velmor" | "reactor" = "velmor", calm = false) {
    const drawn = { frames: 0 };
    // Görünen tuvale her resimde ya bir kez hazır resim konur ya da silinip esnetilerek çizilir.
    const pen = (count: boolean) => new Proxy({}, { get: (_, key) => (count && (key === "clearRect" || key === "putImageData") ? () => void drawn.frames++ : (w: number, h: number) => (key === "createImageData" ? { data: new Uint8ClampedArray(w * h * 4) } : undefined)), set: () => true });
    const paper = pen(true);
    const draft = pen(false);
    const on: Record<string, Handler> = {};
    const listen = (name: string, fn: Handler) => (on[name] = fn);
    const canvas = { getBoundingClientRect: () => ({ width: 76 }), width: 0, height: 0, getContext: () => paper };
    const button = { offsetWidth: 64, offsetHeight: 64, title: "", addEventListener: listen, setPointerCapture: () => {} };
    const page = { closed: false, devicePixelRatio: 1, close: () => (page.closed = true), addEventListener: (_: string, fn: () => void) => (page.ready = fn), ready: () => {}, document: { addEventListener: listen, querySelector: (q: string) => (q === "canvas" ? canvas : button) } };
    vi.stubGlobal("window", { open: () => page });
    vi.stubGlobal("document", { createElement: () => ({ getContext: () => draft }) });
    vi.stubGlobal("matchMedia", () => ({ matches: calm }));
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {} });
    const calls: string[] = [];
    let light: (news: OrbLight) => void = () => {};
    const left: { x: number; y: number }[] = [];
    const talk = vi.fn();
    const orb = new Orb(
      {
        orbPlace: async () => null, orbDrag: async (step) => (calls.push(step), null), orbShow: async (x) => void calls.push(x ? "göster" : "gizle"),
        orbLeft: async (at) => void left.push(at), onOrbLight: (fn) => void (light = fn), show: async () => {},
      },
      talk,
      () => ({ skin: { look, ultronColor: "red" }, level: 0, camera: false }),
    );
    return { orb, page, calls, drawn, on, left, talk, tell: (news: OrbLight) => light(news) };
  }
  const run = (ms: number) => vi.advanceTimersByTimeAsync(ms);
  const open = async (look?: "velmor" | "reactor", calm?: boolean) => {
    const w = world(look, calm);
    w.orb.tell("waiting");
    w.orb.update(true, false);
    w.page.ready();
    await run(1500);
    return w;
  };
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("belirir, durunca hiç çizmez; konuşurken saniyede en çok 12 kez çizer", async () => {
    const w = await open();
    expect(w.calls).toEqual(["göster"]);
    w.drawn.frames = 0;
    await run(5000);
    expect(w.drawn.frames).toBe(0);
    w.orb.tell("speaking");
    await run(5000);
    expect(w.drawn.frames).toBeGreaterThan(55);
    expect(w.drawn.frames).toBeLessThanOrEqual(61);
  });

  it("az hareket isteniyorsa belirirken de oynamaz", async () => {
    const w = await open("velmor", true);
    expect(w.calls).toEqual(["göster"]);
    expect(w.drawn.frames).toBe(1);
  });

  it("üstünde hızla gezen fare çizimi sıklaştırmaz", async () => {
    const w = await open();
    w.drawn.frames = 0;
    for (let i = 0; i < 250; i++) {
      w.on.pointermove!({ screenX: i, screenY: 0, offsetX: i % 64, offsetY: 30 });
      await run(8);
    }
    expect(w.drawn.frames).toBeGreaterThan(20);
    expect(w.drawn.frames).toBeLessThanOrEqual(25);
  });

  it("oyunda çizimi bitince gizlenir, oyundayken hiç çizmez; oyun bitince geri gelir", async () => {
    const w = await open();
    w.orb.update(true, true);
    expect(w.calls).toEqual(["göster"]);
    await run(800);
    expect(w.calls).toEqual(["göster", "gizle"]);
    w.drawn.frames = 0;
    for (const phase of ["hearing", "thinking", "speaking", "waiting"] as const) {
      w.orb.tell(phase);
      w.orb.work("remind");
      await run(500);
    }
    expect([w.drawn.frames, w.calls.length]).toEqual([0, 2]);
    w.orb.update(true, false);
    expect(w.calls.at(-1)).toBe("göster");
  });

  it("ayardan kapatılınca çekilir, sonra penceresi kapanır; o arada yeniden açılırsa kapanmaz", async () => {
    const w = await open();
    w.orb.update(false, false);
    await run(200);
    expect(w.page.closed).toBe(false);
    w.orb.update(true, false);
    await run(2000);
    expect(w.page.closed).toBe(false);
    w.orb.update(false, false);
    await run(1000);
    expect(w.page.closed).toBe(true);
  });

  it("oyundayken kapatılan küre de kapanır", async () => {
    const w = await open("reactor");
    w.orb.update(true, true);
    await run(800);
    expect(w.calls).toEqual(["göster", "gizle"]);
    w.orb.update(false, true);
    expect(w.page.closed).toBe(true);
  });

  it("basınca dinler, sürükleyince yer değiştirir ama dinlemez", async () => {
    const w = await open();
    w.on.pointerdown!({ button: 0, screenX: 10, screenY: 10, pointerId: 1 });
    w.on.pointerup!({ type: "pointerup" });
    expect(w.talk).toHaveBeenCalledTimes(1);
    w.on.pointerdown!({ button: 0, screenX: 10, screenY: 10, pointerId: 1 });
    w.on.pointermove!({ screenX: 60, screenY: 10, buttons: 1 });
    w.on.pointerup!({ type: "pointerup" });
    expect(w.talk).toHaveBeenCalledTimes(1);
    expect(w.calls.slice(1)).toEqual(["start", "start", "move", "end"]);
    await run(2000);
    w.drawn.frames = 0;
    await run(1000);
    expect(w.drawn.frames).toBe(0);
  });

  it("basılıyken gizlenip bırakıldığını duymayan küre fareye yapışmaz, dinlemeye de başlamaz", async () => {
    const w = await open();
    w.on.pointerdown!({ button: 0, screenX: 10, screenY: 10, pointerId: 1 });
    w.on.pointermove!({ screenX: 60, screenY: 10, buttons: 1 });
    w.orb.update(true, true);
    await run(1000);
    w.orb.update(true, false);
    await run(2000);
    // Düğme çoktan bırakılmış; fare yalnızca üstünden geçiyor.
    for (const screenX of [40, 90, 140]) w.on.pointermove!({ type: "pointermove", screenX, screenY: 10, offsetX: 32, offsetY: 32, buttons: 0 });
    expect(w.calls.filter((call) => call === "move")).toHaveLength(1);
    expect(w.calls.at(-1)).toBe("end");
    expect(w.talk).not.toHaveBeenCalled();
  });

  it("ışık el değiştirirken sıradaki vuruş beklenmez: oyuk V kalkarken boşalır, konunca hemen dolar", async () => {
    const w = await open();
    w.orb.tell("thinking");
    await run(500);
    w.tell({ to: { x: -400, y: -300 }, first: true });
    w.drawn.frames = 0;
    await run(10);
    expect(w.drawn.frames).toBe(0);
    await run(10);
    expect(w.drawn.frames).toBe(1);
    await run(1500);
    w.drawn.frames = 0;
    w.tell({ caught: true });
    await run(1);
    expect(w.drawn.frames).toBe(1);
  });

  it("Pilot'un imleci V'nin dibinden bir kez çıkar, her görünüşte", async () => {
    for (const look of ["velmor", "reactor"] as const) {
      const w = await open(look);
      w.tell({ to: { x: -400, y: -300 }, first: true });
      expect(w.left[0]!.y).toBeGreaterThan(10);
      w.tell({ to: { x: -200, y: -300 }, first: false });
      expect(w.left).toHaveLength(1);
      w.tell({ caught: true });
      await run(2000);
      w.drawn.frames = 0;
      await run(1000);
      expect(w.drawn.frames).toBe(0);
    }
  });
});
