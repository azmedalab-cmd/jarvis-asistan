import { describe, expect, it } from "vitest";
import { runLocal } from "../src/core/local";
import { endMode, endsMode, startMode } from "../src/core/session";
import { Store, reviveState } from "../src/core/store";
import { newTalk } from "../src/core/talk";
import type { DeviceAction, PcState, Routine } from "../src/core/types";

type Win = PcState["windows"][number];
const win = (hwnd: string, process: string, title = process): Win => ({ hwnd, title, process, description: process });

/** Uygulamaları, sesi ve gücü olan sahte bir bilgisayar */
function pc(open: Win[], level = 40, mute = false) {
  const data = new Map<string, string>();
  const make = () => new Store("desktop", { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) });
  const x = { store: make(), windows: [...open], level, mute, plan: "denge", overlay: "yok", next: 100, said: [] as string[], acts: [] as DeviceAction[] };
  const act = async (a: DeviceAction) => {
    x.acts.push(a);
    const add = (p: string) => void x.windows.push(win(String(x.next++), p));
    const ok = (message = "tamam") => ({ ok: true, message });
    if (a.type === "snapshot") return ok(JSON.stringify({ level: x.level, mute: x.mute, plan: x.plan, overlay: x.overlay, windows: x.windows }));
    if (a.type === "open_app") {
      if (a.url || !x.windows.some((w) => w.process === a.name)) add(a.name);
    } else if (a.type === "open_url") {
      if (a.own) add("Google Chrome");
    } else if (a.type === "close_app") {
      const before = x.windows.length;
      x.windows = x.windows.filter((w) => w.process !== a.name);
      if (x.windows.length === before) return { ok: false, message: "açık değil" };
    } else if (a.type === "close_windows") x.windows = x.windows.filter((w) => !a.hwnds.includes(w.hwnd));
    else if (a.type === "volume") a.value === "mute" ? (x.mute = true) : ((x.level = Number(a.value)), (x.mute = false));
    else if (a.type === "power_plan") x.plan = a.value;
    else if (a.type === "restore_power") (x.plan = a.plan), (x.overlay = a.overlay);
    return ok();
  };
  const tools = () => ({ store: x.store, act, confirm: async () => true, say: (t: string) => void x.said.push(t), get: async () => "", sleep: async () => {} });
  const talk = newTalk();
  return Object.assign(x, {
    tools,
    reopen: () => void (x.store = make()),
    names: () => x.windows.map((w) => w.process).sort(),
    start: async (r: Routine) => (await startMode(r, tools())).settled,
    ask: (t: string) => runLocal(t, { tools: tools(), talk, alone: true, apps: ["Discord", "Spotify", "Steam", "Google Chrome"] }),
  });
}

const GAME: Routine = {
  id: "o", name: "Oyun Modu", phrases: [],
  steps: [
    { action: "say", value: "İyi oyunlar" }, { action: "power_plan", value: "yüksek performans" }, { action: "volume", value: "60" },
    { action: "open_app", value: "Steam" }, { action: "open_app", value: "Discord" }, { action: "close_app", value: "Spotify" }, { action: "open_url", value: "https://www.youtube.com" },
  ],
};

describe("modu bitir", () => {
  it.each([
    ["Modu bitir", ""], ["modu bitir lütfen", ""], ["Oyun modunu bitir.", "oyun"], ["Oyun modunu kapat", "oyun"], ["moddan çık", ""], ["Modu kapatır mısın?", ""], ["film modunu sonlandır", "film"], ["developer modundan çık", "developer"], ["her şeyi eski haline getir", ""],
    ["Oyun modunu aç", null], ["Oyun modunu sil", null], ["modu nasıl bitiririm", null], ["Discord'u kapat", null], ["oyunu bitir", null],
  ])("%s", (text, name) => expect(endsMode(text)).toBe(name));

  it("açtıklarını kapatır, kapattıklarını açar, sesi ve gücü geri alır", async () => {
    const x = pc([win("1", "Spotify"), win("2", "Google Chrome"), win("3", "Code")]);
    await x.start(GAME);
    expect(x.names()).toEqual(["Code", "Discord", "Google Chrome", "Google Chrome", "Steam"]);
    expect([x.level, x.plan]).toEqual([60, "yüksek performans"]);
    const reply = await x.ask("Modu bitir");
    expect(x.names()).toEqual(["Code", "Google Chrome", "Spotify"]);
    expect(x.windows.some((w) => w.hwnd === "2")).toBe(true);
    expect([x.level, x.mute, x.plan]).toEqual([40, false, "denge"]);
    for (const part of ["Oyun Modu bitti", "Steam", "Discord", "Spotify yeniden açıldı", "ses 40", "güç modu eski"]) expect(reply?.toLocaleLowerCase("tr")).toContain(part.toLocaleLowerCase("tr"));
    expect(x.store.state.active).toBeNull();
  });

  it("moddan önce açık olan uygulamaya dokunmaz", async () => {
    const x = pc([win("1", "Discord")]);
    await x.start(GAME);
    const reply = await x.ask("oyun modunu kapat");
    expect(x.windows.map((w) => w.hwnd)).toEqual(["1"]);
    expect(reply).toContain("Discord moddan önce de açıktı");
    expect(reply).not.toContain("Spotify"); // Spotify kapalıydı; açılmaz
  });

  it("sesi kapalıysa yine kapatır, değiştirmediği sese ve güce dokunmaz", async () => {
    const x = pc([], 25, true);
    await x.start(GAME);
    await x.ask("modu bitir");
    expect([x.level, x.mute]).toEqual([25, true]);
    const y = pc([], 25);
    await y.start({ ...GAME, steps: [{ action: "open_app", value: "Steam" }] });
    y.level = 80;
    await y.ask("modu bitir");
    expect([y.level, y.names()]).toEqual([80, []]);
    expect(y.acts.some((a) => a.type === "restore_power")).toBe(false);
  });

  it("üst üste açılan modlarda ilk modun öncesine döner; Jarvis kapanıp açılsa da unutmaz", async () => {
    const x = pc([win("1", "Spotify")]);
    await x.start(GAME);
    await x.start({ ...GAME, id: "f", name: "Film Modu", steps: [{ action: "volume", value: "80" }, { action: "close_app", value: "Steam" }] });
    x.reopen();
    const reply = await endMode(x.tools());
    expect(reply).toContain("Oyun Modu ve Film Modu bitti");
    expect([x.level, x.names()]).toEqual([40, ["Spotify"]]);
  });

  it("açık mod yoksa ya da başka mod söylenirse söyler", async () => {
    const x = pc([]);
    x.store.state.routines = [GAME, { ...GAME, id: "f", name: "Film Modu" }];
    expect(await x.ask("modu bitir")).toContain("açık bir mod yok");
    await x.start(GAME);
    expect(await x.ask("film modunu bitir")).toContain("Onu bitireyim mi?");
    expect(x.store.state.active).not.toBeNull();
    expect(await x.ask("evet")).toContain("Oyun Modu bitti");
  });

  it("bozuk kayıt atılır", () => {
    expect(reviveState({ active: { names: "x" } }, "desktop").active).toBeNull();
    expect(reviveState({ timers: [{ at: "x" }, { at: 5, label: "çay" }] }, "desktop").timers).toEqual([{ at: 5, label: "çay" }]);
  });
});

describe("sayaç, kronometre ve saat", () => {
  function clock() {
    const store = new Store("desktop", { getItem: () => null, setItem: () => {} });
    const talk = newTalk();
    let now = new Date(2026, 11, 23, 14, 5);
    const tools = { store, act: async () => ({ ok: true, message: "" }), confirm: async () => true, say: () => {}, get: async () => "", sleep: async () => {} };
    return { store, pass: (s: number) => void (now = new Date(now.getTime() + s * 1000)), ask: (t: string) => runLocal(t, { tools, talk, now, alone: true, apps: [] }) };
  }

  it.each(["Saat kaç?", "saati söyle", "Şu an saat kaç", "saati söyler misin", "saat kaç oldu", "Bana saati söyle", "saat kaçtır"])("%s", async (q) => expect(await clock().ask(q)).toBe("Saat 14:05, efendim."));

  it.each([["5 dakikalık sayaç kur", 300], ["on dakika geri sayım başlat", 600], ["2 dakika say", 120], ["30 saniye tut", 30], ["bir buçuk saatlik sayaç kur", 5400], ["Çay için 3 dakika sayaç kur", 180]])("%s", async (q, seconds) => {
    const x = clock();
    expect(await x.ask(q)).toContain("sonra haber vereceğim");
    expect(x.store.state.timers.map((t) => t.at - new Date(2026, 11, 23, 14, 5).getTime())).toEqual([seconds * 1000]);
  });

  it("süre söylenmezse sorar, kalanı söyler, iptal eder", async () => {
    const x = clock();
    expect(await x.ask("Sayaç kur")).toContain("Ne kadar süre?");
    expect(await x.ask("5 dakika")).toContain("5 dakika sonra");
    x.pass(120);
    expect(await x.ask("sayaçta ne kadar kaldı")).toBe("3 dakika kaldı, efendim.");
    await x.ask("çay için 10 dakika sayaç kur");
    expect(await x.ask("çay sayacını iptal et")).toBe("Sayaç iptal edildi, efendim.");
    expect(x.store.state.timers).toHaveLength(1);
    await x.ask("sayacı iptal eder misin");
    expect(x.store.state.timers).toEqual([]);
    expect(await x.ask("sayacı durdur")).toContain("Çalışan bir sayaç yok");
  });

  it("kronometre", async () => {
    const x = clock();
    expect(await x.ask("kronometreyi başlat")).toBe("Kronometre başladı, efendim.");
    x.pass(125);
    expect(await x.ask("kronometre kaç oldu")).toMatch(/^2 dakika( 5 saniye)? oldu/);
    expect(await x.ask("kronometreyi durdur")).toContain("Kronometre durdu: 2 dakika");
    expect(await x.ask("kronometreyi durdur")).toContain("çalışmıyor");
  });
});
