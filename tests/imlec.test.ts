import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Pointer, type Nest } from "../electron/pilot";
import { FLIGHT_MS, type Spot } from "../electron/flight";

/** Sahte Windows: fare durur, pencere yalnızca nereye konduğunu, duruşunu ve görünüp görünmediğini yazar. */
const desk = vi.hoisted(() => ({ mouse: { x: 500, y: 400 }, page: Promise.resolve(), win: undefined as unknown as { spot: Spot; pose: string; visible: boolean; gone: boolean } }));
vi.mock("electron", () => {
  class BrowserWindow {
    spot: Spot = { x: 0, y: 0 };
    pose = "";
    visible = false;
    gone = false;
    closed: (() => void)[] = [];
    webContents = { executeJavaScript: async (code: string) => ((this.pose = /b\.className="([^"]*)"\}$/.exec(code)![1]!), desk.page) };
    constructor() {
      desk.win = this;
    }
    // İmlecin ucu, 160 noktalık penceresinin ortasındadır.
    setBounds = ({ x, y }: Spot) => void (this.spot = { x: x + 80, y: y + 80 });
    showInactive = () => void (this.visible = true);
    hide = () => void (this.visible = false);
    destroy = () => ((this.gone = true), (this.visible = false), this.closed.forEach((tell) => tell()));
    isVisible = () => this.visible;
    isDestroyed = () => this.gone;
    loadURL = async () => {};
    setIgnoreMouseEvents() {}
    setAlwaysOnTop() {}
    moveTop() {}
    on = (_: "closed", tell: () => void) => void this.closed.push(tell);
  }
  return { BrowserWindow, screen: { getCursorScreenPoint: () => desk.mouse, screenToDipPoint: (at: Spot) => at } };
});

const HOME = { x: 1200, y: 700 };
const run = (ms: number) => vi.advanceTimersByTimeAsync(ms);

describe("Pilot'un imleci", () => {
  /** Yuvasının yeri ve kürenin duydukları */
  let orb: { at: Spot | null; heard: string[] };
  let answer: Promise<void>;
  let pointer: Pointer;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
    orb = { at: HOME, heard: [] };
    answer = desk.page = Promise.resolve();
    const nest: Nest = {
      at: () => orb.at,
      leave: async () => (orb.heard.push("çıktı"), await answer, orb.at),
      follow: () => {},
      back: (caught) => void orb.heard.push(caught ? "oturdu" : "söndü"),
    };
    pointer = new Pointer(nest);
  });
  afterEach(() => void vi.useRealTimers());

  /** Küreden çıkıp hedefe konar; işini bitirir, bekler ve dönmeye başlar. */
  const returning = async () => {
    const there = pointer.glide({ x: 300, y: 200 });
    await run(FLIGHT_MS + 20);
    expect(await there).toBe("there");
    expect(desk.win.spot).toEqual({ x: 300, y: 200 });
    pointer.rest();
    await run(1200 + FLIGHT_MS / 2);
    expect(desk.win.pose).toBe("fly home");
  };

  it("küreden çıkar, işi bitince V'sine oturur ve gizlenir", async () => {
    await returning();
    await run(FLIGHT_MS);
    expect(desk.win.spot).toEqual(HOME);
    expect(desk.win.visible).toBe(false);
    expect(orb.heard).toEqual(["çıktı", "oturdu"]);
  });

  it("dönerken küre sürüklenirse V ona yetişir", async () => {
    await returning();
    orb.at = { x: 1000, y: 500 };
    await run(FLIGHT_MS);
    expect(desk.win.spot).toEqual(orb.at);
    expect(orb.heard).toEqual(["çıktı", "oturdu"]);
  });

  it("dönerken küre gizlenirse olduğu yerde söner", async () => {
    await returning();
    orb.at = null;
    await run(FLIGHT_MS + 300);
    expect(desk.win).toMatchObject({ pose: "gone", visible: false });
    expect(orb.heard).toEqual(["çıktı", "söndü"]);
  });

  it("daha görünmeden durdurulursa V'si küreye geri verilir: oyuğu karanlık kalmaz", async () => {
    let come = () => {};
    answer = new Promise((done) => (come = done));
    const there = pointer.glide({ x: 300, y: 200 });
    await pointer.close(false);
    expect(orb.heard).toEqual(["çıktı", "söndü"]);
    expect(desk.win.gone).toBe(true);
    come();
    expect(await there).toBe("left");
    expect(orb.heard).toHaveLength(2);
  });

  it("sayfası cevap verirken kapanırsa iş askıda kalmaz", async () => {
    desk.page = new Promise(() => {});
    const there = pointer.glide({ x: 300, y: 200 });
    await run(5);
    expect(desk.win).toMatchObject({ pose: "fly rise", visible: false });
    await pointer.close(false);
    expect(await there).toBe("left");
    expect(orb.heard).toEqual(["çıktı", "söndü"]);
  });

  it("işteyken durdurulursa olduğu yerde söner, sonra penceresi kapanır", async () => {
    const there = pointer.glide({ x: 300, y: 200 });
    await run(FLIGHT_MS / 2);
    const closed = pointer.close(false);
    expect(desk.win.gone).toBe(false);
    await run(300);
    await closed;
    expect(await there).toBe("left");
    expect(desk.win).toMatchObject({ pose: "gone", gone: true });
    expect(orb.heard).toEqual(["çıktı", "söndü"]);
  });
});
