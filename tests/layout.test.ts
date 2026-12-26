import { describe, expect, it } from "vitest";
import { layoutWish, tellLayout, tiles, type LayoutContext, type PlacedWindow, type WindowMove } from "../src/core/layout";
import { Store } from "../src/core/store";

const put = (...items: [string, string][]) => ({ ask: "put", items: items.map(([app, at]) => expect.objectContaining({ app, at })) });

describe("pencere sözleri", () => {
  it.each([
    ["Chrome'u sola al", put(["chrome", "solda"])],
    ["Chrome'u sola, Discord'u sağa al", put(["chrome", "solda"], ["discord", "sağda"])],
    ["Chrome'u sola Discord'u sağa koy", put(["chrome", "solda"], ["discord", "sağda"])],
    ["Chrome'u sola al ve Discord'u sağa al", put(["chrome", "solda"], ["discord", "sağda"])],
    ["Spotify'ı sağ üste koy", put(["spotify", "sağ üstte"])],
    ["not defterini sol alt köşeye al", put(["not defterini", "sol altta"])],
    ["Discord'u ortaya al", put(["discord", "ortada"])],
    ["Chrome ile Discord'u yan yana koy", { ask: "side", apps: ["chrome", "discord"] }],
    ["Chrome'u ve Word'ü yan yana aç", { ask: "side", apps: ["chrome", "word"] }],
    ["pencereleri yan yana diz", { ask: "tile" }],
    ["pencereleri düzenle", { ask: "tile" }],
    ["bütün pencereleri küçült", { ask: "hide" }],
    ["masaüstünü göster", { ask: "hide" }],
    ["pencereleri geri getir", { ask: "undo" }],
    ["Chrome'u büyüt", { ask: "one", app: "chrome", to: "max" }],
    ["Discord'u küçült", { ask: "one", app: "discord", to: "min" }],
    ["bu düzeni ders diye kaydet", { ask: "save", name: "ders" }],
    ["pencere düzenini kaydet", { ask: "save", name: "" }],
    ["kayıtlı düzenlerim", { ask: "list" }],
    ["ders düzenini aç", { ask: "use", name: "ders" }],
    ["ders düzenini sil", { ask: "drop", name: "ders" }],
  ])("%s", (text, want) => expect(layoutWish(text, ["Ders"])).toEqual(want));

  it.each([
    "sesi aç", "yazıyı büyüt", "sayfayı küçült", "Discord'u 2. ekrana taşı", "Chrome'u kapat", "küreyi sağa al", "sola dön", "sağa kaydır", "bunu sola al",
    "müziği küçült", "oyun düzenini aç", "dosyaları düzenle", "masaüstünü düzenle", "fotoğrafı sağa al", "onu sağa al", "modeli büyüt",
  ])("pencere sözü değil: %s", (text) => expect(layoutWish(text, ["Ders"])).toBeNull());
});

const win = (hwnd: string, name: string, screen = "a", more: Partial<PlacedWindow> = {}): PlacedWindow => ({ hwnd, title: `gizli başlık ${hwnd}`, process: name.toLowerCase(), description: name, screen, state: "normal", spot: { x: 0.1, y: 0.1, w: 0.4, h: 0.4 }, ...more });

function setup(windows: PlacedWindow[], yes = true) {
  const store = new Store("desktop", { getItem: () => null, setItem: () => {} });
  store.state.screens = [{ id: "a", label: "", name: "" }, { id: "b", label: "", name: "" }];
  const moved: WindowMove[][] = [];
  const opened: string[] = [];
  const ctx: LayoutContext = {
    store, desk: {}, confirm: async () => yes, sleep: async () => {},
    act: async (a) => {
      if (a.type === "open_app") (opened.push(a.name), windows.push(win("yeni", a.name)));
      return { ok: true, message: "" };
    },
    windows: { read: async () => windows, apply: async (m) => (moved.push(m), { done: m.length, left: 0 }), undo: async () => moved.pop()?.length ?? 0 },
  };
  return { store, moved, opened, ctx, say: (t: string) => tellLayout(layoutWish(t, store.state.layouts.map((x) => x.name))!, ctx, (s) => `${s}.`) };
}

describe("pencere yerleştirme", () => {
  it("iki pencere aynı ekranda yan yana durur", async () => {
    const p = setup([win("1", "Chrome", "a"), win("2", "Discord", "b")]);
    expect(await p.say("Chrome'u sola, Discord'u sağa al")).toBe("Chrome solda, Discord sağda.");
    expect(await p.say("Chrome'u ortaya, Discord'u sol alta al")).toBe("Chrome ortada, Discord sol altta.");
    expect(p.moved[0]).toEqual([
      { hwnd: "1", screen: "a", to: { x: 0, y: 0, w: 0.5, h: 1 } },
      { hwnd: "2", screen: "a", to: { x: 0.5, y: 0, w: 0.5, h: 1 } },
    ]);
  });

  it("açık olmayanı söyler", async () => {
    const p = setup([win("1", "Chrome")]);
    expect(await p.say("Chrome'u sola, Discord'u sağa al")).toContain("Discord açık değildi");
    expect(await p.say("Discord'u küçült")).toBe("Discord açık değil.");
  });

  it("dizerken her ekran kendi pencereleriyle kalır, küçültülmüşe dokunmaz", async () => {
    const p = setup([win("1", "Chrome"), win("2", "Discord"), win("3", "Word", "b"), win("4", "Excel", "a", { state: "min" })]);
    await p.say("pencereleri diz");
    expect(p.moved[0]!.map((m) => [m.hwnd, m.screen, m.to === "max" ? "max" : (m.to as { x: number }).x])).toEqual([["1", "a", 0], ["2", "a", 0.5], ["3", "b", "max"]]);
    expect(p.ctx.desk?.done?.kind).toBe("windows");
  });

  it("düzen kaydında pencere başlığı yoktur; kapalı uygulama açılır", async () => {
    const list = [win("1", "Chrome"), win("2", "Discord", "b", { state: "max" })];
    const p = setup(list);
    expect(await p.say("bu düzeni ders diye kaydet")).toContain("“Ders”");
    expect(JSON.stringify(p.store.state.layouts)).not.toContain("gizli başlık");
    list.pop();
    expect(await p.say("ders düzenini aç")).toBe("“Ders” düzeni kuruldu.");
    expect(p.opened).toEqual(["Discord"]);
    expect(p.moved.at(-1)).toEqual([
      { hwnd: "1", screen: "a", to: { x: 0.1, y: 0.1, w: 0.4, h: 0.4 } },
      { hwnd: "yeni", screen: "b", to: "max" },
    ]);
  });

  it("yarımlar ekranı tam kaplar", () => {
    for (const n of [1, 2, 3, 4]) expect(tiles(n).reduce((a, s) => a + s.w * s.h, 0)).toBe(1);
  });
});
