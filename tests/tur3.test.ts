import { describe, expect, it } from "vitest";
import { runLocal } from "../src/core/local";
import { stageWish, type StageView, type StageWish } from "../src/core/stage";
import { initialState, Store } from "../src/core/store";
import { newTalk } from "../src/core/talk";
import type { ToolContext } from "../src/core/tools";
import list from "./anlama/tur3.json";

/** Kodu görmeyen birinin yazdığı 227 söz: her biri doğru işe gitmeli, tuzaklar ekranlara gitmemeli. */
const VIEW: Record<string, StageView> = { ana: {}, spor: { spor: "train" }, boyama: { oyun: "paint" }, oyun: { oyun: "game" } };
const DESKTOP = /^(pilot|ekran|hatirlat|ozet|takvim|bakim|pano|kure)/;

function stageLabel(w: StageWish | null): string {
  if (!w) return "jarvis";
  if (w.to === "posture") return { on: "durus-ac", off: "durus-kapat", sample: "durus-ornek" }[w.do];
  if (w.to === "spor") {
    if (w.do === "one") return `spor-hareket:${w.id}`;
    const names: Record<string, string> = { open: "ac", today: "bugun", count: "sayi", left: "kalan", pause: "dur", resume: "devam", skip: "gec", week: "hafta", plan: "program", close: "kapat" };
    return `spor-${names[w.do] ?? w.do}`;
  }
  if (w.to === "oyun") return w.do === "play" ? `oyun:${w.id}` : `oyun-${{ open: "ac", again: "tekrar", record: "rekor", close: "kapat", menu: "menu", drop: "birak", back: "don" }[w.do]}`;
  if (w.do === "open") return "boyama";
  const { use } = w;
  if (use.do === "color") return `boya-renk:${use.name.toLocaleLowerCase("tr").replace("koyu ", "")}`;
  if (use.do === "tool") return `boya-${{ eraser: "silgi", brush: "firca", bucket: "kova" }[use.tool]}`;
  return `boya-${{ undo: "geri", clear: "temizle", save: "kaydet", size: "kalinlik", page: "sayfa", pages: "sayfalar" }[use.do]}`;
}

const NOW = new Date(2026, 11, 25, 15);
async function desktopLabel(text: string, wanted: string): Promise<string> {
  const store = new Store("desktop", { getItem: () => null, setItem: () => {} });
  store.state = initialState("desktop");
  store.patchSettings({ orb: wanted !== "kure-ac" });
  store.setTimers([{ label: "annemi aramak", at: +NOW + 4 * 3_600_000, remind: true }, { label: "dişçi", at: +NOW + 50 * 3_600_000, remind: true }]);
  const hit: string[] = [];
  const t = (x: string) => void hit.push(x);
  const tools = {
    store, say: () => {}, sleep: async () => {}, get: async () => Promise.reject(new Error("yok")), confirm: async () => true,
    act: async (a) => (t(a.type), { ok: true, message: "" }),
    clipboard: { read: async () => (t("pano"), { kind: "empty" as const }), clear: async () => t("pano") },
    upkeep: new Proxy({}, { get: () => async () => (t("bakim"), []) }) as NonNullable<ToolContext["upkeep"]>,
    events: async () => (t("takvim"), []),
    readScreen: async () => (t("ekran"), "x"),
    pilot: { on: wanted === "pilot-kapat", turn: 0, look: async () => (t("pilot-is"), "x"), run: async () => ({ ok: true, message: "" }), focused: async () => null, open: async () => (t("pilot-ac"), { ok: true, message: "" }), halt: () => {}, close: () => t("pilot-kapat") },
  } satisfies ToolContext;
  const orb = store.state.settings.orb;
  const reply = (await runLocal(text, { tools, apps: ["Discord"], alone: true, talk: newTalk(), now: NOW })) ?? "";
  const { timers, settings } = store.state;
  if (timers.length !== 2) return timers.length > 2 ? (timers.at(-1)!.remind ? "hatirlat" : "sayac") : "hatirlat-sil";
  if (settings.orb !== orb) return settings.orb ? "kure-ac" : "kure-kapat";
  if (/Bugün 25 Aralık/.test(reply)) return "ozet";
  return /hatırlatma var/.test(reply) ? "hatirlat-liste" : (hit[0] ?? "-");
}

describe("3. turun sözleri", () => {
  it("spor, oyun, boyama, duruş ve tuzaklar", () => {
    const wrong = list.flatMap(({ durum, soz, beklenen }) => {
      const got = stageLabel(stageWish(soz, VIEW[durum]!));
      return got === (DESKTOP.test(beklenen) ? "jarvis" : beklenen) ? [] : [`${soz} → ${got}, beklenen ${beklenen}`];
    });
    expect(wrong).toEqual([]);
  });
  it("Pilot, ekran, hatırlatma, özet, bakım, pano, küre", async () => {
    const wrong: string[] = [];
    for (const { soz, beklenen } of list.filter((x) => DESKTOP.test(x.beklenen))) {
      const got = await desktopLabel(soz, beklenen);
      if (got !== beklenen) wrong.push(`${soz} → ${got}, beklenen ${beklenen}`);
    }
    expect(wrong).toEqual([]);
  }, 60_000);
});
