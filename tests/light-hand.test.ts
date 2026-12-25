import { afterEach, describe, expect, it, vi } from "vitest";
import { durus, isikliEl, yerlestir } from "../src/camera/isikli-el";
import { HandLayer, LightHands } from "../src/camera/light";

vi.mock("../src/camera/isikli-el", async (real) => ({ ...(await real<object>()), isikliEl: vi.fn() }));
const draws = vi.mocked(isikliEl);
afterEach(() => draws.mockClear());

describe("ışıklı el", () => {
  const g = {} as CanvasRenderingContext2D;
  const hand = (x: number, more = {}) => ({ id: 1, points: yerlestir(durus("open"), x, 0, 1), pinch: false, faint: false, ...more });
  const last = () => ({ x: draws.mock.calls.at(-1)![1][0]!.x, ...draws.mock.calls.at(-1)![2] }) as { x: number; parlak: number; soluk: number };
  const play = (lights: LightHands, from: number, ms: number, hands: ReturnType<typeof hand>[]) => {
    let moving = false;
    for (let at = from; at <= from + ms; at += 16) moving = lights.draw(g, hands, at);
    return moving;
  };

  it("yumuşakça belirir, parmaklar birleşince parlar, görünmeyince solar ve söner", () => {
    const lights = new LightHands();
    lights.draw(g, [hand(0)], 1000);
    lights.draw(g, [hand(0)], 1016);
    expect(last().soluk).toBeLessThan(0.4);
    play(lights, 1032, 600, [hand(0)]);
    expect(last()).toMatchObject({ soluk: 1, parlak: 0 });
    play(lights, 1700, 300, [hand(0, { pinch: true })]);
    expect(last().parlak).toBe(1);
    play(lights, 2100, 600, [hand(0, { faint: true })]);
    expect(last().soluk).toBeCloseTo(0.38);
    expect(play(lights, 2800, 48, [])).toBe(true);
    // Sönünce çizim durur, boşa kare harcanmaz.
    expect(play(lights, 2850, 600, [])).toBe(false);
    draws.mockClear();
    lights.draw(g, [], 4000);
    expect(draws).not.toHaveBeenCalled();
  });

  it("yavaş gelen okumalarda yumuşakça yetişir, tahminli elde hemen yerindedir", () => {
    const [soft, exact] = [new LightHands(0.04), new LightHands()];
    for (const lights of [soft, exact]) lights.draw(g, [hand(0)], 0);
    soft.draw(g, [hand(1)], 16);
    expect(last().x).toBeGreaterThan(0.2);
    expect(last().x).toBeLessThan(0.6);
    exact.draw(g, [hand(1)], 16);
    expect(last().x).toBe(1);
  });

  it("kareler yetişmeyince yalnızca dış hattı çizer, ekran kapanana kadar öyle kalır", () => {
    const plain = () => (draws.mock.calls.at(-1)![2] as { sade: boolean }).sade;
    const run = (lights: LightHands, from: number, gap: number, frames: number) => {
      for (let i = 0; i < frames; i++) lights.draw(g, [hand(0)], from + i * gap);
    };
    const lights = new LightHands();
    run(lights, 0, 16.6, 120);
    // Tek bir takılma ve el yokken geçen süre yavaşlık değildir.
    lights.draw(g, [hand(0)], 2100);
    run(lights, 9000, 16.6, 60);
    expect(plain()).toBe(false);
    run(lights, 20_000, 34, 90);
    expect(plain()).toBe(true);
    run(lights, 23_000, 16.6, 200);
    expect(plain()).toBe(true);
    lights.clear();
    run(lights, 30_000, 16.6, 60);
    expect(plain()).toBe(false);
    // Ana ekrandaki el bilerek seyrek çizilir.
    const seldom = new LightHands(0, false);
    run(seldom, 0, 34, 90);
    expect(plain()).toBe(false);
  });

  it("noktaları eksik el (fare) çizilmez", () => {
    expect(new LightHands().draw(g, [hand(0, { points: [] })], 0)).toBe(false);
    expect(draws).not.toHaveBeenCalled();
  });
});

describe("ellerin katmanı", () => {
  /** Sayfa yerine: yalnızca katmanın kullandığı kadarı */
  class El {
    className = "";
    ariaHidden = "";
    width = 0;
    height = 0;
    style: Record<string, string> = {};
    children: El[] = [];
    clientWidth = 1000;
    clientHeight = 500;
    append = (el: El) => void this.children.push(Object.assign(el, { remove: () => (this.children = this.children.filter((c) => c !== el)) }));
    getContext = () => ({ setTransform: vi.fn(), clearRect: vi.fn() });
  }
  afterEach(() => vi.unstubAllGlobals());
  const hand = (x: number) => ({ id: 1, points: yerlestir(durus("open"), x, 0.7, 0.1), pinch: false, faint: false });

  it("şekli kamera hızında çizer, aradaki karelerde tuvali kaydırır, el gidince kaldırır", () => {
    vi.stubGlobal("document", { createElement: () => new El() });
    vi.stubGlobal("devicePixelRatio", 1);
    const layer = new HandLayer("deneme");
    const root = layer.root as unknown as El;
    const left = () => Number(/translate\((-?[\d.]+)px/.exec(root.children[0]!.style.transform!)![1]);
    layer.draw([hand(0.3)], 0);
    const from = left();
    draws.mockClear();
    layer.draw([hand(0.31)], 16);
    expect(draws).not.toHaveBeenCalled();
    expect(left() - from).toBeCloseTo(10, 0);
    layer.draw([hand(0.32)], 33);
    expect(draws).toHaveBeenCalledTimes(1);
    expect(left() - from).toBeCloseTo(20, 0);
    let at = 33;
    while (layer.draw([], (at += 16)) && at < 2000);
    expect(root.children).toHaveLength(0);
    expect(at).toBeLessThan(800);
  });
});
