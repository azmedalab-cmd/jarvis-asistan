import { describe, expect, it } from "vitest";
import { Chunker, Resampler } from "../src/voice/resample";
import { VadInput } from "../src/voice/vad";

const tone = (hz: number, rate: number, seconds: number) => Float32Array.from({ length: Math.round(rate * seconds) }, (_, i) => Math.sin((2 * Math.PI * hz * i) / rate));
const level = (x: Float32Array) => Math.sqrt(x.slice(800, -800).reduce((s, v) => s + v * v, 0) / (x.length - 1600));

describe("mikrofon sesini 16 kHz'e indirme", () => {
  it.each([48_000, 44_100, 16_000])("%i Hz: konuşma sesleri korunur, süre aynı kalır", (rate) => {
    for (const hz of [200, 1000, 5000]) {
      const out = new Resampler(rate, 16_000).push(tone(hz, rate, 1));
      expect(Math.abs(out.length - 16_000)).toBeLessThan(40);
      expect(level(out)).toBeGreaterThan(0.66);
      expect(level(out)).toBeLessThan(0.74);
      const want = tone(hz, 16_000, 1);
      for (let i = 2000; i < 2050; i++) expect(Math.abs(out[i]! - want[i]!)).toBeLessThan(0.05);
    }
  });

  it("taşınamayacak tiz ses süzülür", () => {
    expect(level(new Resampler(48_000, 16_000).push(tone(11_000, 48_000, 1)))).toBeLessThan(0.02);
  });

  it("parça boyu sonucu değiştirmez", () => {
    const input = tone(700, 44_100, 0.5);
    const whole = new Resampler(44_100, 16_000).push(input);
    const r = new Resampler(44_100, 16_000);
    const parts: number[] = [];
    for (let i = 0; i < input.length; i += 441) parts.push(...r.push(input.slice(i, i + 441)));
    expect(parts.length).toBe(whole.length);
    expect(Math.max(...parts.map((v, i) => Math.abs(v - whole[i]!)))).toBeLessThan(1e-6);
  });

  it("eşit parçalara böler", () => {
    const got: number[][] = [];
    const c = new Chunker(4, (x) => got.push([...x]));
    c.push(Float32Array.from([1, 2, 3]));
    c.push(Float32Array.from([4, 5, 6, 7, 8, 9]));
    expect(got).toEqual([[1, 2, 3, 4], [5, 6, 7, 8]]);
  });
});

it("konuşma algılamaya her parça öncekinin sonuyla birlikte verilir", () => {
  const v = new VadInput();
  const part = (from: number) => Float32Array.from({ length: 512 }, (_, i) => from + i);
  expect([...v.next(part(1000)).slice(0, 65)]).toEqual([...new Array(64).fill(0), 1000]);
  const second = v.next(part(2000));
  expect(second.length).toBe(576);
  expect([second[0], second[63], second[64]]).toEqual([1448, 1511, 2000]);
  v.reset();
  expect(v.next(part(0))[0]).toBe(0);
});
