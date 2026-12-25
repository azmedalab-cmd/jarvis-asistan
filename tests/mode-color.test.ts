import { describe, expect, it } from "vitest";
import { cleanColor, colorOfMode, MODE_COLORS, openModeLight } from "../src/core/mode-color";
import { cleanRoutine } from "../src/core/routines";
import { reviveState, Store } from "../src/core/store";
import type { ActiveMode, Routine } from "../src/core/types";

const mode = (name: string, color?: Routine["color"]): Routine => ({ id: name, name, phrases: [], steps: [{ action: "say", value: "x" }], ...(color && { color }) });
const active = (...names: string[]): ActiveMode => ({ names, at: 1, before: { level: 1, mute: false, plan: "", overlay: "", windows: [] }, opened: [], closed: [], windows: [], volume: false, power: false });

describe("modun rengi", () => {
  it("dört modun rengi adından anlaşılır, öbürleri mordur; seçilen renk hep önce gelir", () => {
    const named = ["Oyun modu", "Film modu", "Developer modu", "Yemek modu", "Spielmodus", "Game mode", "Çalışma modu", "Koyun modu"];
    expect(named.map((n) => colorOfMode(mode(n)))).toEqual(["magenta", "amber", "blue", "teal", "magenta", "magenta", "purple", "purple"]);
    expect(colorOfMode(mode("Oyun modu", "teal"))).toBe("teal");
  });

  it("eski kayıt bozulmaz, tanınmayan renk mora döner", () => {
    const saved = [mode("Oyun modu"), mode("Film modu", "blue"), { ...mode("Ders modu"), color: "kirmizi" }, { ...mode("Kötü modu"), color: "toString" }, { ...mode("Boş modu"), color: null }];
    const { routines } = reviveState({ routines: saved } as never, "desktop");
    expect(routines.map((r) => r.color)).toEqual([undefined, "blue", "purple", "purple", undefined]);
    expect(routines[0]).toEqual(mode("Oyun modu"));
    expect([cleanColor(undefined), cleanColor(5)]).toEqual([undefined, "purple"]);
  });

  it("sözle yeniden tarif edilen modun rengi kaybolmaz", () => {
    const store = new Store("desktop", { getItem: () => null, setItem: () => {} });
    store.state.routines = [mode("Ders modu", "amber")];
    const steps = [{ action: "volume" as const, value: "20" }];
    store.upsertRoutine(cleanRoutine({ name: "Ders modu", steps }, "yeni"));
    expect(store.state.routines).toEqual([{ id: "Ders modu", name: "Ders modu", phrases: [], steps, color: "amber" }]);
    store.upsertRoutine(cleanRoutine({ name: "Ders modu", steps, color: "blue" }, "yeni"));
    expect(store.state.routines[0]!.color).toBe("blue");
  });

  it("yalnızca açık modun ışığı verilir; üst üste modlarda sonuncusunun", () => {
    const routines = [mode("Oyun modu"), mode("Ders modu", "amber")];
    expect(openModeLight({ active: null, lastMode: "Oyun modu", routines })).toBeNull();
    expect(openModeLight({ active: active("Oyun modu"), lastMode: "Oyun modu", routines })).toBe(MODE_COLORS.magenta);
    expect(openModeLight({ active: active("Ders modu", "Oyun modu"), lastMode: "Ders modu", routines })).toBe(MODE_COLORS.amber);
    // Mod açıkken silinirse mor kalır.
    expect(openModeLight({ active: active("Silinen"), lastMode: "Silinen", routines })).toBe(MODE_COLORS.purple);
  });
});
