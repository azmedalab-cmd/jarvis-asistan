import { describe, expect, it } from "vitest";
import { breathOf, paceOf, pitchOf, type Effect } from "../src/voice/effect";

describe("Velmor'un ses adayları", () => {
  const tones: Effect[] = ["gece", "altin", "bilge", "isilti", "yakin"];
  it("onaylı Ultron'un ve bugünkü sesin sayıları değişmez", () => {
    expect([pitchOf("ultron"), paceOf("ultron"), breathOf("ultron")]).toEqual([0.84, 0.88, 0.15]);
    expect((["", "jarvis"] as Effect[]).map((e) => [pitchOf(e), paceOf(e), breathOf(e)])).toEqual([[1, 1, 0.15], [1, 1, 0.15]]);
  });
  it("adaylar anlaşılır kalacak kadar az değiştirir", () => {
    for (const e of tones) {
      expect(pitchOf(e)).toBeGreaterThanOrEqual(0.92);
      expect(paceOf(e)).toBeGreaterThanOrEqual(0.9);
      // Motordan istenen hız: çok hızlı istenince kelime sonları yutuluyor.
      expect(paceOf(e) / pitchOf(e)).toBeLessThanOrEqual(1.05);
    }
  });
});
