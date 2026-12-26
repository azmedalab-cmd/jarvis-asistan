import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Race, type Stage } from "../src/oyun/yaris";
import { Finish, type Ending, type Track } from "../src/oyun/son";
import { WIRES } from "../src/sahne/wire";

/** 1440 × 900'lük pencerede sonuç ekranı */
function track(score: number, best: number, more: Partial<Track> = {}): Track {
  const n = String(score).length;
  const wide = 92;
  return {
    bar: { x: 460, y: 123, w: 520, h: 11 }, lit: 0, from: { x: 32, y: 105, w: 34 * n, h: 42 },
    digits: Array.from({ length: n }, (_, i) => ({ x: 720 - (n * wide) / 2 + i * wide + 8, y: 490, w: wide - 16, h: 117 })),
    eye: { x: 720, y: 262 }, level: 348, w: 1440, tag: 90, score, best, ...more,
  };
}
type Line = [ax: number, ay: number, bx: number, by: number, wa: number, wb: number, light: number, hot: number];
function draw(run: Finish): Line[] {
  const lines: Line[] = [];
  run.draw({ line: (...x) => void lines.push(x) });
  return lines;
}
/** Sonuna kadar oynatır; her karede ne olduğunu verir. */
function play(where: Track, dt = 1 / 60) {
  const run = new Finish(where);
  const events: [name: string, at: number][] = [];
  let t = 0;
  for (const name of ["onwake", "onsnap", "onland"] as const) run[name] = () => events.push([name, t]);
  const frames: { t: number; lines: Line[]; tops: number[]; x: number[] }[] = [];
  for (let going = true; going && t < 6; ) {
    t += dt;
    going = run.step(dt);
    frames.push({ t, lines: draw(run), tops: run.digits.map((d, i) => where.digits[i]!.y + where.digits[i]!.h + d.y - where.digits[i]!.h * d.sy), x: run.digits.map((d) => d.x) });
  }
  return { run, events, frames, t };
}
const CASES: [Ending, number, number][] = [["record", 433, 420], ["first", 188, 0], ["equal", 460, 460], ["miss", 404, 460], ["miss", 0, 460], ["none", 0, 0], ["record", 1236, 990], ["first", 7, 0], ["record", 12, 4]];

describe("oyunun sonu", () => {
  it.each(CASES)("%s: %i puan, eski rekor %i", (ending, score, best) => {
    for (const dt of [1 / 144, 1 / 60, 1 / 30]) {
      const where = track(score, best);
      const { run, events, frames, t } = play(where, dt);
      expect(run.ending).toBe(ending);
      expect(events.map(([name]) => name)).toEqual(ending === "record" || ending === "first" ? ["onwake", "onsnap", "onland"] : ["onwake", "onland"]);
      // Yazılar iki saniyeyi beklemez.
      expect(events.at(-1)![1]).toBeLessThan(1.9);
      expect(t).toBeLessThan(4);
      for (const d of run.digits) {
        expect(Math.hypot(d.x, d.y)).toBeLessThan(0.6);
        expect([d.sx, d.sy, d.skew]).toEqual([expect.closeTo(1, 1), expect.closeTo(1, 1), expect.closeTo(0, 1)]);
      }
      for (const { lines } of frames) {
        expect(lines.length).toBeLessThan(WIRES);
        expect(lines.flat().every(Number.isFinite)).toBe(true);
      }
      // Hareket sıçramaz: rakam bir karede en çok hızı kadar yol alır.
      for (let i = 1; i < frames.length; i++) frames[i]!.x.forEach((x, k) => expect(Math.abs(x - frames[i - 1]!.x[k]!)).toBeLessThan(3400 * dt + 1));
    }
  });
  it("altında kalan puan ipe değmez, eşit olan değer ama koparmaz", () => {
    // Puan oyundaki yerinden, yukarıdan gelir; sıçrayışı koşudan sonradır.
    const top = (score: number) => Math.min(...play(track(score, 460)).frames.filter((f) => f.t > 0.6).flatMap((f) => f.tops));
    expect(top(404)).toBeGreaterThan(350);
    expect(top(130)).toBeGreaterThan(top(404));
    expect(top(460)).toBeLessThan(350);
    expect(play(track(460, 460)).run.label.show).toBe(1);
  });
  it("ip, süre çubuğunun durduğu yerden ve dolu payıyla başlar", () => {
    const { bar } = track(1, 2);
    const first = draw(new Finish(track(433, 420, { lit: 0.4 })));
    expect([first[0]![0] - bar.h / 2, first.at(-1)![2] + bar.h / 2]).toEqual([expect.closeTo(bar.x), expect.closeTo(bar.x + bar.w)]);
    expect(first.every((l) => Math.abs(l[1] - bar.y - bar.h / 2) < 0.01 && l[4] === bar.h / 2)).toBe(true);
    const light = (k: number) => first[Math.floor(k * first.length)]![6];
    expect([light(0.2), light(0.7)]).toEqual([expect.closeTo(0.92), expect.closeTo(0.2)]);
  });
  it.each(CASES)("%s: ip yeni oyunun çubuğuna dönüşür (%i / %i)", (_ending, score, best) => {
    // Koşu bitince de, daha sürerken de gidilebilir.
    for (const after of [0, 0.3, 0.7, 1, 3]) {
      const run = new Finish(track(score, best));
      for (let t = 0; t < after; t += 1 / 60) run.step(1 / 60);
      const to = { x: 550, y: 742, w: 340, h: 11 };
      let left = 0;
      let last: Line[] = [];
      run.onleft = () => left++;
      run.leave(to);
      let t = 0;
      for (; run.step(1 / 60) && t < 2; t += 1 / 60) {
        const lines = draw(run);
        expect(lines.flat().every(Number.isFinite)).toBe(true);
        if (t > 0.38 && !last.length) last = lines;
      }
      expect([left, run.over, t < 0.6, draw(run).length]).toEqual([1, true, true, 0]);
      if (!last.length) continue;
      const xs = last.flatMap((l) => [l[0], l[2]]);
      expect([Math.min(...xs) - to.h / 2, Math.max(...xs) + to.h / 2]).toEqual([expect.closeTo(to.x, 0), expect.closeTo(to.x + to.w, 0)]);
      for (const l of last) expect(Math.abs(l[1] - to.y - to.h / 2)).toBeLessThan(7);
    }
  });
  it("ekran kapanınca ışık hemen söner", () => {
    const { run } = play(track(433, 420));
    const lit = draw(run)[20]![6];
    run.fade();
    run.step(0.08);
    expect(draw(run)[20]![6]).toBeLessThan(lit * 0.6);
    expect(run.step(0.09)).toBe(false);
    expect([run.over, draw(run)]).toEqual([true, []]);
  });
  it("dar pencerede ipin ucundaki yazı dışarıda kalmaz", () => {
    // Telefon boyunda yazı ipin yanına sığmaz, üstüne çıkar.
    for (const [w, wide, above] of [[360, 88, true], [412, 88, true], [412, 46, false], [800, 92, false]] as const) {
      const digits = [0, 1, 2].map((i) => ({ x: w / 2 + (i - 1.5) * wide, y: 400, w: wide - 8, h: 117 }));
      const { run } = play(track(404, 460, { w, digits, tag: 66, eye: { x: w / 2, y: 220 }, level: 280, bar: { x: 90, y: 80, w: w - 180, h: 11 } }));
      const xs = draw(run).flatMap((l) => [l[0], l[2]]);
      expect([Math.min(...xs) > 8, Math.max(...xs) < w - 8, run.label.x > 8, run.label.x + 66 < w - 8]).toEqual([true, true, true, true]);
      expect([run.label.x < Math.max(...xs), run.label.y < 270]).toEqual([above, above]);
    }
  });
});

/** Yalnızca yeri ve biçimi olan parça */
class Part {
  style: Record<string, string> = {};
  dataset: Record<string, string> = {};
  offsetParent = null;
  children: Part[] = [];
  constructor(public offsetLeft = 0, public offsetTop = 0, public offsetWidth = 40, public offsetHeight = 20) {}
  get firstElementChild() {
    return this.children[0];
  }
  setAttribute(): void {}
  append(): void {}
  prepend(...x: Part[]): void {
    this.children.unshift(...x);
  }
  remove = vi.fn();
}

describe("oyunun sonu sayfada", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("innerWidth", 1440);
    vi.stubGlobal("getComputedStyle", () => ({ fontWeight: "400", fontSize: "190px", fontFamily: "serif" }));
    vi.stubGlobal("document", { createElement: (tag: string) => (tag === "canvas" ? { getContext: () => ({ measureText: () => ({ fontBoundingBoxAscent: 170, fontBoundingBoxDescent: 50, actualBoundingBoxAscent: 117 }) }) } : new Part()) });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  function start(score: number, best: number, still = false) {
    const eye = new Part();
    eye.children = [new Part(603, 195, 234, 134)];
    const digits = [...String(score)].map((_, i) => new Part(560 + i * 92, 454, 92, 190));
    const page = { panel: new Part(), eye, title: new Part(560, 374, 320, 64), digits, layer: new Part(), bar: new Part(460, 123, 520, 11) };
    const held: boolean[] = [];
    const felt: (string | undefined)[] = [];
    let guest: Parameters<Stage["guest"]>[0];
    const scene: Stage = { guest: (draw) => ((guest = draw), true), hold: (on) => void held.push(on), watch: () => {}, feel: (name) => void felt.push(name), lit: () => void felt.push("blink") };
    const snap = vi.fn();
    const race = Race.start(page as never, { score, best, from: { x: 32, y: 105, w: 100, h: 42 }, bar: { x: 460, y: 123, w: 520, h: 11 }, lit: 0 }, scene, still, snap)!;
    const run = async (seconds: number) => {
      for (let t = 0; t < seconds; t += 1 / 60) guest?.({ line: () => {} } as never, 1 / 60);
      await Promise.resolve();
    };
    const lines = () => {
      const all: Line[] = [];
      guest?.({ line: (...x: Line) => void all.push(x) } as never, 1 / 60);
      return all;
    };
    return { page, race, held, felt, snap, run, lines, drawn: () => !!guest };
  }
  const text = (x: { page: { panel: Part } }) => x.page.panel.dataset.race;

  it("göz ip geçince uyanır, başlık puan yerine oturunca gelir", async () => {
    const it = start(433, 420);
    expect([text(it), it.held, it.page.bar.style.visibility]).toEqual(["run", [true], "visible"]);
    await it.run(0.6);
    expect([it.held, it.page.bar.style.visibility]).toEqual([[true, false], ""]);
    await it.run(3);
    expect([text(it), it.felt, it.snap.mock.calls.length]).toEqual(["done", ["thrill", "joy"], 1]);
  });
  it("altında kalan puanda göz yalnızca kırpar, kazanma sesi çalmaz", async () => {
    const it = start(404, 460);
    await it.run(3);
    expect([text(it), it.felt, it.snap.mock.calls.length]).toEqual(["done", ["blink"], 0]);
  });
  it("çizim durursa yazılar yine gelir, göz açılır, puan yerine oturur", async () => {
    // Hiç çizilmeden ya da koşunun ortasında durur.
    for (const after of [0, 0.4, 0.8]) {
      const it = start(433, 420);
      await it.run(after);
      await vi.advanceTimersByTimeAsync(3100);
      expect([text(it), it.held.at(-1), it.snap.mock.calls.length]).toEqual(["done", false, 1]);
      for (const d of it.page.digits) expect(d.style.transform!.match(/-?[\d.]+/g)!.map(Number)).toEqual([0, 0, 0, 1, 1].map((x) => expect.closeTo(x, 1)));
      expect(it.page.bar.style.visibility).toBe("");
    }
  });
  it("Ayarlar gözü ödünç almışken pencerenin boyu değişirse yeniden ölçülür", async () => {
    const it = start(404, 460);
    const level = () => it.lines().map((l) => l[1]).sort((a, b) => a - b)[Math.floor(WIRES / 8)]!;
    await it.run(3);
    const before = level();
    // Gözün kutusu yerindedir, içi boştur; pencere küçülünce yukarı çıkar.
    it.page.eye.children = [];
    Object.assign(it.page.eye, { offsetLeft: 603, offsetTop: 95, offsetWidth: 234, offsetHeight: 134 });
    it.race.fit();
    expect(before - level()).toBeCloseTo(60, 0);
  });
  it("az harekette hiçbir yazı beklemez", async () => {
    const it = start(433, 420, true);
    await Promise.resolve();
    expect([text(it), it.held.at(-1), it.snap.mock.calls.length]).toEqual([undefined, false, 1]);
    const arrived = vi.fn();
    it.race.toBar(new Part() as never, arrived);
    expect([arrived.mock.calls.length, it.drawn()]).toEqual([1, false]);
  });
  it("yeni oyunda çubuk her durumda görünür; ip yolda bırakılırsa söner", async () => {
    const bar = () => new Part(550, 742, 340, 11) as never;
    for (const after of [0, 0.5, 3]) {
      const it = start(433, 420);
      await it.run(after);
      const [first, second] = [vi.fn(), vi.fn()];
      it.race.toBar(bar(), first);
      await it.run(0.2);
      // İp varmadan başka yere gidilir.
      it.race.toBar(bar(), second);
      expect(second).toHaveBeenCalledOnce();
      await it.run(1);
      expect([it.drawn(), it.held.at(-1)]).toEqual([false, false]);
      it.race.toBar(bar(), second);
      expect(second).toHaveBeenCalledTimes(2);
    }
  });
  it("oyunlara dönünce göz, ip köşeye varınca uyanır", async () => {
    const it = start(404, 460);
    await it.run(3);
    it.race.toEye(new Part(32, 780, 128, 74) as never);
    expect(it.held.at(-1)).toBe(true);
    await it.run(0.6);
    expect([it.held.at(-1), it.drawn()]).toEqual([false, false]);
  });
});
