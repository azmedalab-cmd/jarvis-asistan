import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Pace } from "../src/core/activity";
import { Desk } from "../src/core/desk";
import { cleanRoutine } from "../src/core/routines";
import { DEFAULT_SETTINGS, Store } from "../src/core/store";
import type { DeviceAction, Settings } from "../src/core/types";

const MIN = 60_000;

function setup(settings: Partial<Settings>, last = "") {
  const store = new Store("desktop", { getItem: () => null, setItem: () => {} });
  store.patchSettings({ honorific: "efendim", ...settings });
  store.state.routines = [cleanRoutine({ name: "Çalışma modu", steps: [{ action: "say", value: "x" }] }, "c")];
  store.state.lastMode = last;
  const acts: string[] = [];
  const said: string[] = [];
  const offers: string[] = [];
  const it = { pace: "full" as Pace };
  const desk = new Desk({
    state: () => store.state,
    act: (a: DeviceAction) => void acts.push(`${a.type}:${(a as { value: string }).value}`),
    say: (t) => void said.push(t),
    offer: (t, command) => (said.push(t), offers.push(command)),
    pace: () => it.pace,
  });
  return { store, desk, acts, said, offers, it };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("masaya gelince", () => {
  it("karşılama baştan kapalıdır", () => {
    expect(DEFAULT_SETTINGS.greet).toBe(false);
    const { desk, acts, said } = setup({}, "c");
    desk.presence(false);
    vi.advanceTimersByTime(30 * MIN);
    desk.presence(true);
    expect([acts, said]).toEqual([[], []]);
  });

  it("selam verir, son modu önerir ama açmaz", () => {
    const { desk, acts, said, offers } = setup({ greet: true }, "c");
    desk.presence(false);
    vi.advanceTimersByTime(20 * MIN);
    desk.presence(true);
    expect(said).toEqual(["Tekrar hoş geldiniz, efendim. Son olarak Çalışma modunu kullanmıştınız. Yeniden açayım mı?"]);
    expect(offers).toEqual(["Çalışma modu"]);
    expect(acts).toEqual([]);
  });

  it("kısa ayrılıkta, silinmiş ya da açık modda önermez", () => {
    const short = setup({ greet: true }, "c");
    short.desk.presence(false);
    vi.advanceTimersByTime(MIN);
    short.desk.presence(true);
    expect(short.said).toEqual(["Tekrar hoş geldiniz, efendim."]);
    const gone = setup({ greet: true }, "silindi");
    gone.desk.presence(false);
    vi.advanceTimersByTime(20 * MIN);
    gone.desk.presence(true);
    expect(gone.offers).toEqual([]);
  });

  it("oyun sürerken söze girmez", () => {
    const { desk, said, it } = setup({ greet: true }, "c");
    it.pace = "game";
    desk.presence(false);
    vi.advanceTimersByTime(20 * MIN);
    desk.presence(true);
    expect(said).toEqual([]);
  });
});

describe("masadan kalkınca", () => {
  it("ekranlar ayarlanan sürede kapanır, dönünce açılır", () => {
    const { desk, acts, said } = setup({ awayAction: "screens", awayMinutes: 5 });
    desk.presence(false);
    vi.advanceTimersByTime(3.9 * MIN);
    expect(acts).toEqual([]);
    vi.advanceTimersByTime(0.2 * MIN);
    expect(acts).toEqual(["screens:off"]);
    vi.advanceTimersByTime(MIN);
    desk.presence(true);
    expect(acts).toEqual(["screens:off", "screens:on"]);
    expect(said).toEqual(["Tekrar hoş geldiniz, efendim."]);
  });

  it("süre dolmadan dönülürse hiçbir şey yapılmaz", () => {
    const { desk, acts } = setup({ awayAction: "screens", awayMinutes: 5 });
    desk.presence(false);
    vi.advanceTimersByTime(MIN);
    desk.presence(true);
    vi.advanceTimersByTime(30 * MIN);
    expect(acts).toEqual([]);
  });

  it("ekranların sönmesini dönüş sanmaz", () => {
    const { desk, acts } = setup({ awayAction: "screens", awayMinutes: 1 });
    desk.presence(false);
    vi.advanceTimersByTime(1000);
    desk.presence(true);
    expect(acts).toEqual(["screens:off"]);
    vi.advanceTimersByTime(10 * MIN);
    desk.presence(true);
    expect(acts).toEqual(["screens:off", "screens:on"]);
  });

  it("kamera kapanınca bekleyen iş iptal olur", () => {
    const { desk, acts } = setup({ awayAction: "lock", awayMinutes: 5 });
    desk.presence(false);
    desk.forget();
    vi.advanceTimersByTime(30 * MIN);
    expect(acts).toEqual([]);
  });
});
