import { describe, expect, it } from "vitest";
import { cursors, inkOf } from "../src/cursor";

describe("Velmor'un imleci", () => {
  it("her çizim kendi içinde bütündür ve açılamazsa Windows'un imleci görünür", () => {
    for (const [name, value] of cursors(inkOf(undefined))) {
      const m = /^url\("data:image\/svg\+xml,([^"]+)"\) (\d+) (\d+), (default|pointer|text|grab|grabbing)$/.exec(value);
      expect(m, name).not.toBeNull();
      expect(decodeURIComponent(m![1]!)).toMatch(/^<svg [^]*<\/svg>$/);
      expect(decodeURIComponent(m![1]!)).not.toMatch(/NaN|undefined/);
      expect(Number(m![2])).toBeLessThan(32);
    }
  });
  it("Velmor'da nokta altındır, öteki görünüşlerde ışığın rengi kullanılır", () => {
    expect(inkOf(undefined).dot).toBe("#f2c566");
    expect(inkOf("rgb(255 60 60)").bottom).toBe("rgb(255 60 60)");
  });
});
