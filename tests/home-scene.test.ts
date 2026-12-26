import { describe, expect, it } from "vitest";
import { openModeTheme } from "../src/core/mode-color";
import type { AppState } from "../src/core/types";
import { atHome, moodOf } from "../src/home-scene";

describe("ana ekranın canlı sahnesi", () => {
  it("yalnızca ana ekranda çizilir", () => {
    expect(atHome(true, {}, true)).toBe(true);
    expect(atHome(false, {}, true)).toBe(false);
    // Ayarlar gözü ödünç alır.
    expect(atHome(true, {}, false)).toBe(false);
    for (const open of ["talk", "atolye", "oyun", "spor"]) expect(atHome(true, { [open]: "" }, true), open).toBe(false);
  });

  it("uyku ve mahcupluk işin önüne geçmez", () => {
    const all = { working: true, sorry: true, asleep: true };
    for (const phase of ["hearing", "thinking", "speaking"] as const) expect(moodOf(phase, all)).toBe(phase);
    expect(moodOf("waiting", all)).toBe("thinking");
    expect(moodOf("waiting", { ...all, working: false })).toBe("error");
    const sleepy = { working: false, sorry: false, asleep: true };
    expect([moodOf("waiting", sleepy), moodOf("off", sleepy), moodOf("lost", sleepy)]).toEqual(["asleep", "asleep", "lost"]);
    expect(moodOf("off", { ...sleepy, asleep: false })).toBe("off");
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
