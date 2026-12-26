import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flight, FLIGHT_MS } from "../electron/flight";
import { Orb } from "../src/orb";
import { ORB, OrbFace, type OrbPhase, type OrbTask } from "../src/sahne/orb";
import type { OrbLight } from "../electron/orb";

/** İşaretlerin çizgisi tarayıcıda ölçülür; burada düz bir çizgidir. */
const line = { setAttribute: () => {}, getTotalLength: () => 100, getPointAtLength: (x: number) => ({ x, y: 0 }) };
beforeEach(() => void vi.stubGlobal("document", { createElementNS: () => line }));
afterEach(() => void vi.unstubAllGlobals());

const PHASES: OrbPhase[] = ["off", "lost", "waiting", "hearing", "thinking", "speaking"];
/** Küre durana kadar kaç resim çizildi; durmuyorsa `limit` */
const until = (face: OrbFace, limit = 60, level = 0) => {
  for (let n = 1; n <= limit; n++) if (face.frame(level)) return n;
  return limit;
};
const poseOf = (face: OrbFace) => (face as unknown as { now: Record<string, number> }).now;
const shown = (phase: OrbPhase) => {
  const face = new OrbFace(phase);
  face.show(true);
  until(face);
  return face;
};

describe("yüzen kürenin gözü", () => {
  it("beklerken, kapalıyken ve sorarken çizim durur; dinlerken, düşünürken ve konuşurken sürer", () => {
    expect(PHASES.map((phase) => until(shown(phase), 40) < 40)).toEqual([true, true, true, false, false, false]);
    // Onay beklerken hâl hâlâ "düşünüyor"dur, ama küre kullanıcıyı bekler.
    const face = shown("thinking");
    face.work("ask");
    expect(until(face, 40)).toBeLessThan(20);
    expect(poseOf(face)).toMatchObject({ glyph: 1, zoom: 1 });
    face.work("yes");
    until(face, 40);
    expect(poseOf(face)).toMatchObject({ glyph: 0, zoom: 0 });
  });

  it("az harekette her haberde tek resim çizilir", () => {
    const face = new OrbFace("waiting");
    face.calm = true;
    face.show(true);
    expect(until(face)).toBe(1);
    expect(PHASES.map((phase) => (face.tell(phase), until(face, 40, 0.8)))).toEqual([1, 1, 1, 1, 1, 1]);
  });

  it("gizliyken haberlerle görünür olmaz, sonradan gelen cevap işareti kesik başlatmaz", () => {
    const face = new OrbFace("waiting");
    for (const task of ["remind", "ask", "done"] as OrbTask[]) face.work(task);
    face.tell("speaking");
    face.frame();
    expect(poseOf(face).born).toBe(0);
    face.show(true);
    until(face);
    expect(poseOf(face)).toMatchObject({ born: 1, zoom: 0 });
    // Soru küre gizliyken sorulmuş: "hayır" hiçbir şey yapmaz, "evet" işaretine yaklaşarak başlar.
    face.work("no");
    face.frame();
    expect(poseOf(face).zoom).toBe(0);
    face.work("yes");
    face.frame();
    expect(poseOf(face).zoom).toBeLessThan(0.3);
  });

  it("çekilince çizimi biter ve boş kalır", () => {
    const face = shown("waiting");
    face.show(false);
    expect(until(face)).toBeLessThanOrEqual(ORB.frames);
    expect(poseOf(face).born).toBe(0);
  });

  it("imleç dışarıdayken kenarında ışık dolanmaz, ona bakar; dönünce kendi hâline geçer", () => {
    const face = shown("thinking");
    const from = face.send();
    expect(Math.hypot(from.x, from.y)).toBeCloseTo(ORB.radius);
    face.look({ x: -0.8, y: 0.2 });
    expect(until(face, 40)).toBeLessThan(10);
    expect(poseOf(face).x).toBeLessThan(-40);
    face.take(true);
    expect(until(face, 40)).toBe(40);
    expect(poseOf(face).x).toBeGreaterThan(0);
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
    }
    expect(FLIGHT_MS).toBeLessThan(400);
  });
});

describe("kürenin penceresi", () => {
  type Handler = (e: Record<string, unknown>) => void;
  /** Sahte sayfa: çizim sayılır, olaylar elle verilir. */
  function world(look: "velmor" | "reactor" = "velmor") {
    const drawn = { frames: 0 };
    const paper = new Proxy({}, { get: (_, key) => (key === "clearRect" ? () => void drawn.frames++ : () => (/Gradient/.test(String(key)) ? { addColorStop: () => {} } : undefined)), set: () => true });
    const on: Record<string, Handler> = {};
    const listen = (name: string, fn: Handler) => (on[name] = fn);
    const canvas = { clientWidth: 76, width: 0, height: 0, getContext: () => paper };
    const button = { offsetWidth: 64, offsetHeight: 64, title: "", addEventListener: listen, setPointerCapture: () => {} };
    const style = { setProperty: () => {}, removeProperty: () => {} };
    const body = { dataset: {} as Record<string, string>, style, querySelector: () => button };
    const page = { closed: false, devicePixelRatio: 1, close: () => (page.closed = true), addEventListener: (_: string, fn: () => void) => (page.ready = fn), ready: () => {}, document: { body, addEventListener: listen, querySelector: (q: string) => (q === "canvas" ? canvas : button) } };
    vi.stubGlobal("window", { open: () => page });
    vi.stubGlobal("document", { createElement: () => ({ getContext: () => paper }), createElementNS: () => line });
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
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
    return { orb, page, body, calls, drawn, on, left, talk, tell: (news: OrbLight) => light(news) };
  }
  const run = (ms: number) => vi.advanceTimersByTimeAsync(ms);
  const open = async (look?: "velmor" | "reactor") => {
    const w = world(look);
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

  it("oyundayken kapatılan küre de kapanır; reaktör görünüşü beklemeden gizlenir", async () => {
    const w = await open("reactor");
    w.orb.update(true, true);
    await run(100);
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
    w.on.pointermove!({ screenX: 60, screenY: 10 });
    w.on.pointerup!({ type: "pointerup" });
    expect(w.talk).toHaveBeenCalledTimes(1);
    expect(w.calls.slice(1)).toEqual(["start", "start", "move", "end"]);
    await run(2000);
    w.drawn.frames = 0;
    await run(1000);
    expect(w.drawn.frames).toBe(0);
  });

  it("Pilot'un imleci kürenin kenarından çıkar; reaktörde ortasından", async () => {
    const w = await open();
    w.tell({ to: { x: -400, y: -300 }, first: true });
    expect(Math.hypot(w.left[0]!.x, w.left[0]!.y)).toBeCloseTo(ORB.radius);
    w.tell({ to: { x: -200, y: -300 }, first: false });
    expect(w.left).toHaveLength(1);
    w.tell({ caught: true });
    await run(1000);
    const r = await open("reactor");
    r.tell({ to: { x: -400, y: -300 }, first: true });
    expect(r.left).toEqual([{ x: 0, y: 0 }]);
  });
});
