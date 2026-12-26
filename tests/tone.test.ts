import { describe, expect, it } from "vitest";
import { breathOf, paceOf, pitchOf, type Effect } from "../src/voice/effect";
import { calm } from "../src/voice/pcm";

const RATE = 44100;
const tone = (seconds: number) => Float32Array.from({ length: Math.round(RATE * seconds) }, (_, i) => 0.3 * Math.sin(i * 0.05));
const quiet = (seconds: number) => new Float32Array(Math.round(RATE * seconds));
const join = (...parts: Float32Array[]) => Float32Array.from(parts.flatMap((p) => [...p]));

describe("Velmor'un imzası", () => {
  it("onaylı Ultron'un ve bugünkü sesin sayıları değişmez", () => {
    expect([pitchOf("ultron"), paceOf("ultron"), breathOf("ultron")]).toEqual([0.84, 0.88, 0.15]);
    expect((["", "jarvis"] as Effect[]).map((e) => [pitchOf(e), paceOf(e), breathOf(e)])).toEqual([[1, 1, 0.15], [1, 1, 0.15]]);
  });
  it("cümle içindeki durak uzar, sözün kendisi değişmez", () => {
    const said = join(tone(0.5), quiet(0.2), tone(0.5));
    const out = calm(said, RATE);
    expect((out.length - said.length) / RATE).toBeCloseTo(0.1, 1);
    expect(out.filter((x) => x).length).toBe(said.filter((x) => x).length);
  });
  it("kısa aralık, baştaki ve sondaki sessizlik uzamaz; çok uzun durak abartılmaz", () => {
    const short = join(quiet(0.3), tone(0.4), quiet(0.05), tone(0.4), quiet(0.3));
    expect(calm(short, RATE).length).toBe(short.length);
    const long = join(tone(0.4), quiet(1), tone(0.4));
    expect((calm(long, RATE).length - long.length) / RATE).toBeLessThanOrEqual(0.161);
  });
});
