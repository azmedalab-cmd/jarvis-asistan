import { describe, expect, it } from "vitest";
import { runLocal } from "../src/core/local";
import { COMMANDS, WORKSHOP, correction, corrected, findFix, replaceNear, type Hearing } from "../src/core/repair";
import { alike } from "../src/core/sound";
import { Store, reviveState } from "../src/core/store";
import { newTalk } from "../src/core/talk";
import type { DeviceAction, Routine } from "../src/core/types";

const NOW = new Date(2026, 11, 23, 23, 10);
const mode = (name: string, ...phrases: string[]): Routine => ({ id: name, name, phrases, steps: [{ action: "say", value: "Hazır" }] });

function setup() {
  const data = new Map<string, string>();
  const store = new Store("desktop", { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) });
  store.patchSettings({ about: "Adım Deniz.\nDoğum günüm 28 Aralık 2010" });
  store.state.routines = [mode("Oyun Modu"), mode("Developer Modu", "kod zamanı"), mode("Film Modu", "sinema modu"), mode("Yemek Modu")];
  const acts: DeviceAction[] = [];
  const started: string[] = [];
  const fixed: string[] = [];
  const talk = newTalk();
  let now = NOW;
  const tools = {
    store,
    act: async (a: DeviceAction) => (acts.push(a), { ok: true, message: "tamam" }),
    confirm: async () => true,
    say: () => {},
    get: async () => Promise.reject(new Error("internet yok")),
    sleep: async () => {},
  };
  return {
    store, acts, started, fixed,
    later: (seconds: number) => void (now = new Date(now.getTime() + seconds * 1000)),
    async ask(text: string, others: Hearing[] = []) {
      const reply = await runLocal(text, {
        tools, talk, now, alone: true, apps: ["Discord", "Spotify", "Google Chrome", "Minecraft Launcher"],
        others: async () => others,
        onFix: (_, say) => void fixed.push(say),
        start: async (r) => void started.push(r.name),
      });
      store.state.log.push({ who: "user", text, at: now.toISOString() });
      return reply;
    },
  };
}

describe("ses benzerliği", () => {
  it.each([
    ["Potifi", "Spotify"], ["Diş kordu", "Discord'u"], ["Sesi kız", "sesi kıs"], ["Deven Loper", "developer"], ["Şerbis", "Jarvis"], ["Havanası", "hava nasıl"],
  ])("%s ~ %s", (a, b) => expect(alike(a, b)).toBeGreaterThan(0.8));
  it.each([["film", "oyun"], ["ders modu", "film modu"], ["kapıyı aç", "sesi aç"], ["okula gidiyorum", "günün haberleri"]])("%s ile %s ayrı", (a, b) => expect(alike(a, b)).toBeLessThan(0.7));
});

describe("yanlış duyulan sözü düzeltme", () => {
  it.each([
    ["Bugün ne izem mi önerirsin?", "bugün ne izlememi önerirsin"], ["adamı ne?", "adım ne"], ["Havanası.", "hava nasıl"], ["nasıl olsun?", "nasılsın"], ["Saat kaş", "saat kaç"], ["Sesi kız.", "sesi kıs"],
  ])("%s → %s", async (heard, say) => {
    const x = setup();
    expect(await x.ask(heard)).not.toBeNull();
    expect(x.fixed).toEqual([say]);
  });

  it.each([["Deven Loper.", "Developer Modu"], ["Developer.", "Developer Modu"], ["yemek mi oldu?", "Yemek Modu"], ["Kocamanı", "Developer Modu"]])("%s modu başlatır", async (heard, name) => {
    const x = setup();
    await x.ask(heard);
    expect(x.started).toEqual([name]);
  });

  it("emin değilse sorar; evet denince yapar ve bir daha sormaz", async () => {
    const x = setup();
    expect(await x.ask("Devalotlar.")).toBe("Şunu mu demek istediniz: “Developer Modu”?");
    expect(x.started).toEqual([]);
    expect(await x.ask("Evet")).toBe("");
    expect(x.started).toEqual(["Developer Modu"]);
    expect(x.store.state.fixes).toEqual([{ heard: "Devalotlar", meant: "Developer Modu", sure: true }]);
    await x.ask("devalotlar");
    expect(x.started).toHaveLength(2);
  });

  it("aynı sesin diğer yazılışında doğrusunu bulur", async () => {
    const x = setup();
    await x.ask("Vahşetli ağaç.", [{ text: "Vatsapı aç.", sound: -2 }, { text: "Vahşetli ağaç.", sound: -3 }]);
    expect(x.store.state.fixes).toEqual([]);
    const y = setup();
    await y.ask("Devalator modu etkinleştir.", [{ text: "Developer modunu etkinleştir.", sound: -4 }]);
    expect(y.started).toEqual(["Developer Modu"]);
  });

  it.each([
    "bana araba al", "kapıyı aç", "Fenerbahçe maçı kaç kaç", "annem nerede", "okula gidiyorum", "bugün okulda çok yoruldum", "yazıcıyı aç", "perdeyi kapat", "buzdolabını kapat", "servis", "Ahmet'i ara",
    "bilim modunu etkinleştir", "uyku modunu etkinleştir", "ders modunu etkinleştir", "müzik modunu aç", "okul modunu etkinleştir",
  ])("ilgisiz söz hiçbir şey çalıştırmaz: %s", async (text) => {
    const x = setup();
    await x.ask(text);
    expect([x.fixed, x.started, x.acts]).toEqual([[], [], []]);
  });

  describe("doğru duyulmuş ama bilinmeyen söz başka bir işe çevrilmez", () => {
    /** Komutların hepsi anlaşılıyormuş gibi; aday ne olursa olsun çıkar. */
    const fix = (text: string) => {
      const { state } = setup().store;
      return findFix(text, [], { state, apps: ["Discord", "Spotify"], effect: async () => "act" });
    };
    it.each(["müziği kapat", "fotoşopu aç", "fragmanını aç", "ingilizce elma ne demek"])("%s", async (text) => expect(await fix(text)).toBeNull());
    it.each([["müziği kapat", "müziği başlat"], ["sesi yükselt", "sesi kıs"], ["sayacı başlat", "sayacı iptal et"], ["parçalarına ayır", "geri topla"]])("%s zıttına dönmez", async (text, never) => expect((await fix(text))?.say).not.toBe(never));
    it("bir sözü atacaksa önce sorar", async () => expect((await fix("youtubeda lofi aç"))?.sure ?? false).toBe(false));
  });

  describe("Atölye sözleri", () => {
    const fix = (text: string, open: boolean, others: Hearing[] = []) =>
      findFix(text, others, { state: setup().store.state, apps: [], effect: async (say) => (open && WORKSHOP.includes(say) ? "act" : "no") });
    it.each([["parçaların ayır", "parçalarına ayır"], ["atelyeyi aç", "atölyeyi aç"], ["hepsini sıfır la", "hepsini sıfırla"], ["bilgisayarım göster", "bilgisayarımı göster"], ["sunum başlat", "sunumu başlat"]])("%s → %s", async (heard, say) =>
      expect((await fix(heard, true))?.say).toBe(say));
    it("Atölye kapalıyken önerilmez", async () => expect(await fix("parçaların ayır", false)).toBeNull());
    it.each(["bana bir jet motoru göster", "kalp göster", "eyfel kulesi göster"])("aranan şey komuta çevrilmez: %s", async (text) => expect((await fix(text, true))?.sure ?? false).toBe(false));
  });

  it("tek başına “Film” modu başlatmadan önce sorar", async () => {
    const x = setup();
    await x.ask("Film.");
    expect(x.started).toEqual([]);
  });

  it("denerken hiçbir şeyi gerçekten yapmaz", async () => {
    const x = setup();
    const before = JSON.stringify(x.store.state);
    let tried = 0;
    await findFix("Diş kordu kapatt", [], { state: x.store.state, apps: ["Discord"], effect: async () => (tried++, "no") });
    expect(tried).toBeGreaterThan(0);
    expect(await x.ask("Discord'u kapaat birader")).toBeDefined();
    expect(x.acts.length).toBeLessThanOrEqual(1);
    x.store.state.log = [];
    expect(JSON.parse(before).settings).toEqual(x.store.state.settings);
  });

  it("listedeki her komut anlaşılır", async () => {
    // Bunlar önceki konuşmaya bağlıdır; öncesi yoksa cevapsız kalabilir.
    const needsPast = /^(daha fazla anlat|az önce ne sordum|tekrar söyle)$/;
    for (const c of COMMANDS.filter((x) => !needsPast.test(x))) {
      const x = setup();
      const reply = await x.ask(c);
      expect([c, reply === null, x.fixed]).toEqual([c, false, []]);
      expect(reply).not.toContain("demek istediniz");
    }
  });
});

describe("düzeltmeyi öğrenme", () => {
  it.each([
    ["Hayır, Spotify dedim", "Spotify"], ["Developer modu demek istedim.", "Developer modu"], ["yok ben Discord'u kapat dedim", "Discord'u kapat"], ["Az önce ne dedim", null], ["Öyle demedim", null], ["öyle dedim", null],
  ])("%s", (text, meant) => expect(correction(text)).toBe(meant));

  it("sözün yalnızca yanlış yerini değiştirir", () => {
    expect(corrected("Botify kapat.", "Spotify")).toEqual({ say: "Spotify kapat", heard: "Botify", meant: "Spotify" });
    expect(corrected("Çın", "Nasılsın")).toEqual({ say: "Nasılsın", heard: "Çın", meant: "Nasılsın" });
    expect(replaceNear("lütfen botifi aç", "Botify", "Spotify")).toBe("lütfen Spotify aç");
    expect(replaceNear("kapıyı aç", "Botify", "Spotify")).toBeNull();
  });

  it("“Hayır, … dedim” deyince doğrusunu yapar ve hatırlar", async () => {
    const x = setup();
    expect(await x.ask("Kırmızı balık.")).toBeNull();
    expect(await x.ask("Hayır, hava nasıl dedim")).toContain("konum");
    expect(x.store.state.fixes).toEqual([{ heard: "Kırmızı balık", meant: "hava nasıl", sure: true }]);
    expect(await x.ask("Kırmızı balık")).toContain("konum");
  });

  it("hemen ardından doğru tekrarlanan sözü kendiliğinden öğrenir ama ilk seferde sorar", async () => {
    const x = setup();
    await x.ask("Vahşetli apaç");
    x.later(20);
    await x.ask("WhatsApp'ı aç");
    const [learned] = x.store.state.fixes;
    if (learned) expect(learned.sure).toBe(false);
    const y = setup();
    await y.ask("Vahşetli apaç");
    y.later(300);
    await y.ask("WhatsApp'ı aç");
    expect(y.store.state.fixes).toEqual([]);
  });

  it("öğrenilenler kapanıp açılınca ve yedekte durur, bozuk kayıt atılır", () => {
    const { store } = setup();
    store.learn("Potifi.", "Spotify", true);
    store.learn("Potifi", "Netflix", false);
    expect(reviveState(JSON.parse(JSON.stringify(store.state)), "desktop").fixes).toEqual([{ heard: "Potifi", meant: "Spotify", sure: true }]);
    expect(JSON.parse(store.exportJson()).fixes).toHaveLength(1);
    expect(reviveState({ fixes: [{ heard: 1 }, null, "x"] }, "desktop").fixes).toEqual([]);
    store.unlearn("Potifi");
    expect(store.state.fixes).toEqual([]);
  });
});
