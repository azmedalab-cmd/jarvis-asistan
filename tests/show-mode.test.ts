import { describe, expect, it } from "vitest";
import { runRoutine } from "../src/core/routines";
import type { Routine } from "../src/core/types";
import { stepParts } from "../src/settings";

const GAME: Routine = {
  id: "o", name: "Oyun modu", phrases: [],
  steps: [{ action: "say", value: "İyi oyunlar" }, { action: "wait", value: "1" }, { action: "open_app", value: "Steam" }, { action: "open_app", value: "Discord" }],
};

describe("mod anı", () => {
  it("mod başlarken bir kez, sonra biten her adımda sırayla haber verilir", async () => {
    const seen: string[] = [];
    await runRoutine(GAME, {
      act: async (a) => ({ ok: a.type === "open_app" && a.name === "Steam", message: "" }),
      say: () => {},
      sleep: async () => {},
      showMode: (r, step, ok) => void seen.push(step === undefined ? r.name : `${step} ${ok}`),
    });
    expect(seen).toEqual(["Oyun modu", "0 true", "1 true", "2 true", "3 false"]);
  });

  it("adımlar okunur yazılır", () => {
    expect(stepParts({ action: "wait", value: "3" })).toEqual(["Bekle", "3 saniye"]);
    expect(stepParts({ action: "volume", value: "60" })).toEqual(["Ses düzeyi", "%60"]);
    expect(stepParts({ action: "volume", value: "+10" })).toEqual(["Ses düzeyi", "+10"]);
    expect(stepParts({ action: "open_url", value: "https://www.youtube.com/" })).toEqual(["Site aç", "youtube.com"]);
    expect(stepParts({ action: "open_app", value: "Google Chrome", url: "https://www.youtube.com/", screen: "2" })).toEqual(["Uygulama aç", "Google Chrome (youtube.com), 2. ekranda"]);
    expect(stepParts({ action: "lock", value: "now" })[1]).toBe("");
  });
});
