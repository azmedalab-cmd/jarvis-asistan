import { describe, expect, it } from "vitest";
import { openModeTheme } from "../src/core/mode-color";
import type { AppState } from "../src/core/types";
import { covered, moodOf, whereIs } from "../src/home-scene";

describe("ana ekranın canlı sahnesi", () => {
  it("gözün bulunduğu ekran sayfadan anlaşılır", () => {
    expect(whereIs({}, false)).toBeUndefined();
    expect(whereIs({ talk: "" }, false)).toBe("sohbet");
    // Bölüm sohbetin üstünde açılır; Ayarlar gözü hepsinden ödünç alır.
    for (const section of ["atolye", "spor", "oyun"]) {
      expect(whereIs({ talk: "", [section]: "open" }, false)).toBe(section);
      expect(whereIs({ [section]: "open" }, true)).toBe("ayarlar");
    }
  });

  it("kamera görüntüsünün arkasında çizilmez", () => {
    expect(covered({ picture: "on", atolye: "open" })).toBe(true);
    expect(covered({ picture: "on", oyun: "open" })).toBe(true);
    // Spor'da görüntü pencerenin yalnızca bir kısmındadır.
    expect(covered({ picture: "on", spor: "open" })).toBe(false);
    expect(covered({ picture: "on" })).toBe(false);
    expect(covered({ atolye: "open" })).toBe(false);
  });

  it("uyku ve mahcupluk işin önüne geçmez", () => {
    const all = { working: true, sorry: true, asleep: true };
    for (const phase of ["hearing", "thinking", "speaking"] as const) expect(moodOf(phase, all)).toBe(phase);
    expect(moodOf("waiting", all)).toBe("thinking");
    expect(moodOf("waiting", { ...all, working: false })).toBe("error");
    const sleepy = { working: false, sorry: false, asleep: true };
    expect([moodOf("waiting", sleepy), moodOf("off", sleepy), moodOf("lost", sleepy)]).toEqual(["asleep", "asleep", "lost"]);
    expect(moodOf("off", { ...sleepy, asleep: false })).toBe("off");
    // Onay beklerken göz düşünür gibi dönmez, kullanıcıya bakar.
    expect([moodOf("thinking", { ...sleepy, asking: true }), moodOf("speaking", { ...sleepy, asking: true })]).toEqual(["waiting", "speaking"]);
  });

  it("modun geçişi adından bilinir, tanınmayan mod genel geçişle gelir", () => {
    const theme = (name: string, color?: "blue") => {
      const routines = [{ id: "1", name, steps: [], ...(color && { color }) }] as unknown as AppState["routines"];
      return openModeTheme({ routines, lastMode: "1", active: { names: [name] } as AppState["active"] });
    };
    expect(["Oyun modu", "Filmabend", "Developer mode", "Yemek"].map((n) => theme(n)!.style)).toEqual(["burst", "dim", "grid", "flow"]);
    expect(theme("Oyun modu", "blue")).toMatchObject({ style: "burst", light: [38, 112, 255] });
    expect(theme("Ders modu")).toMatchObject({ lid: 0, pupil: 1, light: [128, 48, 255] });
    expect(theme("Ders modu")!.style).toBeUndefined();
    expect(openModeTheme({ routines: [], lastMode: "", active: null })).toBeNull();
  });
});
