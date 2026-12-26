import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Dust } from "../src/sahne/dust";
import { LOOKS } from "../src/sahne/look";
import { Velmor } from "../src/sahne/velmor";

/** `chores`: kurulumun daha süreceği kare, 0 ise sahne hazırdır; `skies`: gökyüzünün kaç kez çizildiği */
const rig = vi.hoisted(() => ({ chores: 0, skies: 0 }));
/** Ekran kartı yerine geçer: ölçüleri vardır, çizim istekleri boşa gider. */
vi.mock("../src/sahne/scene", () => {
  class Scene {
    w = 1200;
    h = 800;
    unit = 1;
    eye = { x: 600, y: 300 };
    dense = 1;
    ready = !rig.chores;
    ball = new Float32Array(1 << 16);
    threads = new Float32Array(1 << 18);
    prepare = () => --rig.chores <= 0;
    finish = () => void (this.ready = true);
    sky = () => void rig.skies++;
    settle = () => true;
    constructor() {
      return new Proxy(this, { get: (me, key) => (key in me ? me[key as keyof Scene] : () => undefined) });
    }
  }
  return { Scene, SLOTS: 11, QUALITY: [{ scale: 1, sky: 8, dust: 4 }, { scale: 0.8, sky: 8, dust: 4 }] };
});

let frames: ((time: number) => void)[] = [];
let now = 1000;
const live: Velmor[] = [];

/** `seconds` saniye, saniyede `hz` kez yenilenen ekranda */
async function play(seconds: number, hz = 60): Promise<void> {
  for (let t = 0; t < seconds; t += 1 / hz) {
    now += 1000 / hz;
    await vi.advanceTimersByTimeAsync(1000 / hz);
    for (const frame of frames.splice(0)) frame(now);
  }
}
function velmor(): Velmor {
  const v = new Velmor(new EventTarget() as HTMLCanvasElement, { isContextLost: () => false, getExtension: () => null } as never, { random: () => 0.5 });
  live.push(v);
  return v;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  frames = [];
  now = 1000;
  Object.assign(rig, { chores: 0, skies: 0 });
  vi.stubGlobal("requestAnimationFrame", (f: (time: number) => void) => frames.push(f));
  vi.stubGlobal("cancelAnimationFrame", () => (frames = []));
  vi.stubGlobal("matchMedia", () => Object.assign(new EventTarget(), { matches: false }));
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  const path = { setAttribute() {}, getTotalLength: () => 100, getPointAtLength: (x: number) => ({ x, y: 0 }) };
  vi.stubGlobal("document", Object.assign(new EventTarget(), { hidden: false, createElementNS: () => path }));
});
afterEach(() => {
  live.splice(0).forEach((v) => v.stop());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("sahnenin saati", () => {
  it.each([30, 60, 100, 120, 144, 180])("konuk çizim göze yer gösterirken %i Hz'te zaman gerçek hızında akar", async (hz) => {
    const v = velmor();
    v.be("oyun");
    // Göz önce dinlenir: sıradaki kareyi bölümün öbür çizimleriyle birlikte bekliyordur.
    await play(8, hz);
    let [passed, drawn] = [0, 0];
    v.guest = (_wire, dt) => {
      passed += dt;
      drawn++;
      v.lookAt(300, 200);
      return true;
    };
    await play(2, hz);
    expect(passed).toBeGreaterThan(1.9);
    expect(passed).toBeLessThan(2.1);
    // Yarış, saniyede 30 çizenlerin karesine düşmez; hızlı ekranda da boşuna çizilmez.
    expect(drawn / 2).toBeGreaterThan(Math.min(hz, 60) * 0.8);
    expect(drawn / 2).toBeLessThan(76);
  });
});

describe("bölümün içeriği kapı bitince belirir", () => {
  const enter = (v: Velmor) => {
    const reveal = vi.fn();
    void v.enter("atolye", { ready: () => true, reveal });
    return reveal;
  };
  it("girişte bir kez", async () => {
    const v = velmor();
    await play(1);
    const reveal = enter(v);
    await play(4);
    expect(reveal).toHaveBeenCalledTimes(1);
  });
  it("kapanırken yeniden açılan bölümde de", async () => {
    for (const after of [0.05, 0.2, 0.4, 0.8]) {
      const v = velmor();
      await play(1);
      const first = enter(v);
      await play(4);
      void v.leave();
      await play(after);
      const again = enter(v);
      await play(4);
      expect([first.mock.calls.length, again.mock.calls.length], `${after} sn sonra`).toEqual([1, 1]);
    }
  });
  it("vazgeçilen girişte belirmez, sonra girilince belirir", async () => {
    const v = velmor();
    await play(1);
    const given = enter(v);
    await play(0.15);
    void v.leave();
    await play(3);
    expect(given).not.toHaveBeenCalled();
    const reveal = enter(v);
    await play(4);
    expect(reveal).toHaveBeenCalledTimes(1);
  });
});

describe("oyun sürerken açılan pencere", () => {
  it("kapanıştan kalan karanlıkta durmaz", async () => {
    const v = velmor();
    await play(1);
    void v.close();
    await play(3);
    v.stop();
    v.start();
    v.pace = "game";
    rig.skies = 0;
    await v.open("short");
    expect([v.debug.sign, v.debug.running, rig.skies]).toEqual([undefined, false, 1]);
    // Oyun kapanınca kaldığı yerden sürer.
    v.pace = "full";
    await play(1);
    expect(rig.skies).toBeGreaterThan(20);
  });
  it("sahne ilk kez o sırada kurulursa tek kare çizer", async () => {
    rig.chores = 30;
    const v = velmor();
    v.pace = "game";
    await play(3);
    expect([v.debug.running, rig.skies]).toEqual([false, 1]);
  });
  it("o sırada cevaplanan sorunun işareti gözde kalmaz", async () => {
    const v = velmor();
    await play(1);
    void v.work("ask");
    await play(2);
    expect(v["acts"].waiting).toBe(true);
    v.pace = "game";
    await v.work("yes");
    v.pace = "full";
    await play(2);
    expect(v["acts"].busy).toBe(false);
  });
});

describe("duran gökyüzü", () => {
  it("kalite değişince yeniden çizilir, yoksa ışık karanlıkta kalır", async () => {
    const v = velmor();
    v.be("sohbet");
    await play(12);
    expect(v.debug.drift).toBe(0);
    rig.skies = 0;
    // Göz kırpar, bilgisayar yetişemez.
    for (let i = 0; i < 40 && !v.debug.quality; i++) {
      v.blink();
      await play(0.4, 30);
    }
    expect([v.debug.quality, v.debug.drift, rig.skies]).toEqual([1, 0, 1]);
  });
});

describe("tozlar", () => {
  it("bütün pencere gözün yakınındaysa yer aramayı bırakır", () => {
    let asked = 0;
    const random = () => {
      if (++asked > 200_000) throw new Error("yer araması bitmiyor");
      return 0.5;
    };
    const room = { left: -800, right: -500, top: -200, bottom: 90 };
    const dust = new Dust(4, random, room);
    const made = asked;
    for (let i = 0; i < 900; i++)
      dust.step({ ...room, dt: 1 / 60, time: i / 60, look: { ...LOOKS.hearing }, level: 0.5, rush: 0, eye: 1, eyeX: -650, eyeY: -50, small: 1, form: undefined, order: 0, scan: Infinity, steam: 0, beam: 0, wind: 0, fall: 0, sigh: 0, fly: [0, 0, 0], waves: [] }, 4);
    expect(asked).toBeGreaterThan(made);
  });
});
