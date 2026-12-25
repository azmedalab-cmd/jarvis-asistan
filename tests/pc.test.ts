import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Bridge } from "../electron/preload";
import type { PcInfo } from "../src/core/types";
import { desktopPlatform } from "../src/platform/desktop";

const INFO: PcInfo = { cpu: 12, memory: { used: 1, total: 2 }, disks: [{ name: "C:", used: 1, total: 2 }], temperature: null };

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("bilgisayarın canlı bilgisi", () => {
  it("yalnızca izleyen varken, kaç izleyen olursa olsun tek okumayla okunur", async () => {
    let reads = 0;
    const platform = desktopPlatform({ onText: () => {}, onPilot: () => {}, pcInfo: async () => (reads++, INFO) } as unknown as Bridge);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(reads).toBe(0);
    const seen: PcInfo[] = [];
    const stop = [platform.watchPc((x) => seen.push(x)), platform.watchPc((x) => seen.push(x))];
    await vi.advanceTimersByTimeAsync(4_100);
    expect(reads).toBe(3);
    expect(seen).toHaveLength(6);
    expect(seen[0]!.temperature).toBeNull();
    stop.forEach((f) => f());
    await vi.advanceTimersByTimeAsync(20_000);
    expect(reads).toBeLessThanOrEqual(4);
    const before = reads;
    platform.watchPc((x) => seen.push(x))();
    platform.watchPc((x) => seen.push(x));
    await vi.advanceTimersByTimeAsync(10);
    expect(reads).toBe(before + 1);
  });

  it("okuma hata verirse izleme sürer", async () => {
    let reads = 0;
    const platform = desktopPlatform({ onText: () => {}, onPilot: () => {}, pcInfo: async () => { if (!reads++) throw new Error("yok"); return INFO; } } as unknown as Bridge);
    const seen: PcInfo[] = [];
    platform.watchPc((x) => seen.push(x));
    await vi.advanceTimersByTimeAsync(2_100);
    expect(seen).toHaveLength(1);
  });
});
