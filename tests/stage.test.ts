import { describe, expect, it } from "vitest";
import { loosely } from "../src/core/loose";
import { stageWish, GAME_NAMES, type PaintWish, type StageView } from "../src/core/stage";
import { form, runStage, type OyunScreen, type SporScreen, type StageDeps } from "../src/core/stage-run";
import { initialState, Store } from "../src/core/store";
import { GAMES } from "../src/oyun/liste";
import { PAGES } from "../src/oyun/sayfalar";
import { allDone, midSet, setDone, type SporNow } from "../src/spor/hoca";
import { dayKey, defaultSpor, withSet } from "../src/spor/program";

const HOME: StageView = {};
const TRAIN: StageView = { spor: "train" };
const PAINT: StageView = { oyun: "paint" };
const GAME: StageView = { oyun: "game" };
const read = (text: string, view = HOME) => stageWish(text, view);

describe("ekran sözleri", () => {
  it.each<[string, StageView, object]>([
    ["Biceps çalışalım", HOME, { to: "spor", do: "one", id: "curl" }],
    ["bugünkü sporu başlat", HOME, { to: "spor", do: "today" }],
    ["Kaç tekrar yaptım?", HOME, { to: "spor", do: "count", today: true }],
    ["Kaç tekrar yaptım?", TRAIN, { to: "spor", do: "count", today: false }],
    ["bugün kaç squat yaptım", HOME, { to: "spor", do: "count", today: true, id: "squat" }],
    ["şınav çekelim", HOME, { to: "spor", do: "one", id: "pushup" }],
    ["3 set 12 tekrar squat yapalım", HOME, { to: "spor", do: "one", id: "squat", sets: 3, amount: 12 }],
    ["programda squat 3 set 12 tekrar olsun", HOME, { to: "spor", do: "set", id: "squat", sets: 3, amount: 12 }],
    ["Duruşumu takip et", HOME, { to: "posture", do: "on" }],
    ["duruşumu takip etmeyi bırak", HOME, { to: "posture", do: "off" }],
    ["Boyama aç", HOME, { to: "paint", do: "open" }],
    ["devam edelim", TRAIN, { to: "spor", do: "resume" }],
    ["kırmızıyla çizeceğim", PAINT, { to: "paint", do: "use", use: { do: "color", name: "Kırmızı" } }],
    ["daha kalın çiz", PAINT, { to: "paint", do: "use", use: { do: "size", by: 1 } }],
    ["kediyi boyayalım", PAINT, { to: "paint", do: "use", use: { do: "page", page: "kedi" } }],
    ["oyunu kapat", PAINT, { to: "oyun", do: "close" }],
    ["oyundan çık", PAINT, { to: "oyun", do: "close" }],
    ["bir daha oynayalım", GAME, { to: "oyun", do: "again" }],
    ["kaydetme", { oyun: "paint", asking: true }, { to: "oyun", do: "drop" }],
    ["evet kaydet", { oyun: "paint", asking: true }, { to: "paint", do: "use", use: { do: "save" } }],
  ])("%s", (text, view, wish) => expect(read(text, view)).toEqual(wish));

  // Başka bir işe ait sözler ekranlara gitmez.
  it.each([
    "oyun modunu aç", "bana bir oyun öner", "Valorant'ı aç", "yarın sınavım var", "sınav çalışalım", "squat dizlere zararlı mı", "plank ne işe yarar", "yarın 7'de spor yapmayı hatırlat",
    "YouTube'dan biceps videosu aç", "balon kaç lira", "kedi modeli göster", "spor haberleri", "kapat", "devam", "geri al", "dur", "kaydet", "spor yapmak istemiyorum", "ev ne zaman satılır", "sırtım ağrıyor ne yapayım", "motoru parçalarına ayır",
  ])("ekran kapalıyken: %s", (text) => expect(read(text)).toBeNull());
  it.each<[string, StageView]>([["saat kaç", TRAIN], ["müzik aç", TRAIN], ["yarın hava nasıl", TRAIN], ["10 dakikalık sayaç kur", TRAIN], ["gökkuşağında kaç renk var", PAINT], ["sesi kıs", GAME], ["Discord'u aç", GAME]])("ekran açıkken: %s", (text, view) => expect(read(text, view)).toBeNull());

  it("oyun ve sayfa adları ekrandakilerle aynı", () => {
    expect(GAMES.map((g) => [g.id, g.name])).toEqual(expect.arrayContaining(Object.entries(GAME_NAMES)));
    expect(Object.keys(GAME_NAMES)).toHaveLength(GAMES.length);
    for (const p of PAGES) expect(read(`${p.name} sayfasını aç`, PAINT)).toMatchObject({ use: { do: "page", page: p.id } });
  });
});

const NOW: SporNow = { id: "squat", resting: false, paused: false, count: 4, amount: 10, set: 1, sets: 2, setsLeft: 3, rest: 0, next: ["plank"], blind: false, seen: true, fault: "", hint: "", reps: 4, clean: 4, tip: "" };

function stage(now: SporNow | null, desktop = true) {
  const did: string[] = [];
  const store = new Store("desktop", { getItem: () => null, setItem: () => {} });
  store.state = initialState("desktop");
  store.state.settings.honorific = "";
  const spor: SporScreen = {
    now, today: () => (did.push("today"), true), one: (id, own) => void did.push(`one ${id} ${JSON.stringify(own)}`), pause: (on) => void did.push(`pause ${on}`),
    skip: () => void did.push("skip"), menu: () => void did.push("menu"), close: () => void did.push("close"),
  };
  const oyun = { current: { id: "balon", name: "Balon patlatma" }, asking: false, painting: false, open: (id: string) => (did.push(`open ${id}`), true), again: () => true, home: () => {}, quit: () => false, answer: (x: string) => void did.push(x), draw: (w: PaintWish) => void did.push(w.do) } satisfies OyunScreen;
  const deps: StageDeps = {
    store, desktop, spor: () => (now ? spor : undefined), oyun: () => undefined, openSpor: async () => spor, openOyun: async () => oyun,
    camera: () => "off", openPosture: () => void did.push("settings"), now: () => new Date(2026, 11, 25, 18),
  };
  const say = async (text: string, view: StageView = now ? TRAIN : HOME) => runStage(stageWish(text, view)!, deps);
  return { did, store, say, deps, oyun };
}

describe("ekran sözlerini yapma", () => {
  it("süren seti sayar, kalanı ve formu söyler", async () => {
    const x = stage(NOW);
    expect(await x.say("kaç tekrar yaptım")).toBe("4 tekrar.");
    expect(await x.say("ne kadar kaldı")).toBe("Bu sette 6 tekrar kaldı. Ardından 2 set daha var. Sonra plank var.");
    expect(await x.say("doğru mu yapıyorum")).toBe("Evet, böyle devam edin.");
    expect(await x.say("bekle biraz")).toMatch(/Ara verdik/);
    expect(x.did).toEqual(["pause true"]);
  });
  it("dinlenmeyi geçmek seti, seti bitirmek dinlenmeyi bitirmez", async () => {
    const [set, rest] = [stage(NOW), stage({ ...NOW, resting: true, rest: 30 })];
    expect(await set.say("dinlenmeyi geç")).toMatch(/set sürüyor/);
    expect(await rest.say("set bitti")).toMatch(/şimdi dinleniyorsunuz/);
    expect([set.did, rest.did]).toEqual([[], []]);
    await set.say("set bitti");
    await rest.say("dinlenmeyi geç");
    await rest.say("geç");
    expect([set.did, rest.did]).toEqual([["skip"], ["skip", "skip"]]);
  });
  it("görmediği harekete doğru demez, tek hata söyler", () => {
    expect(form({ ...NOW, seen: false, hint: "Bir adım geri gidin." })).toBe("Sizi tam göremiyorum. Bir adım geri gidin.");
    expect(form({ ...NOW, blind: true, seen: false })).toMatch(/Kamera kapalı/);
    expect(form({ ...NOW, fault: "Sırtınızı dikleştirin" })).toBe("Sırtınızı dikleştirin, gerisi iyi.");
  });
  it("seans yokken günün kaydına bakar", async () => {
    const x = stage(null);
    expect(await x.say("kaç tekrar yaptım")).toBe("Bugün henüz spor yapmadınız.");
    x.store.setSpor(withSet(defaultSpor(), new Date(2026, 11, 25), "curl", 10, 8));
    expect(await x.say("kaç tekrar yaptım")).toBe("Bugün biceps curl 10 tekrar yaptınız.");
    expect(await x.say("bu hafta kaç gün spor yaptım")).toMatch(/Bu hafta 1 gün, 1 set/);
  });
  it("aşırı sayı sınırda kalır", async () => {
    const x = stage(null);
    await x.say("99 set 500 tekrar squat yapalım");
    expect(x.did).toEqual(['one squat {"sets":10,"amount":50}']);
  });
  it("duruş takibi örnek yoksa ayarı açar, kamerayı kendisi açmaz", async () => {
    const x = stage(null);
    expect(await x.say("duruşumu takip et")).toMatch(/örnek al/);
    expect(x.did).toEqual(["settings"]);
    expect(x.store.state.settings.postureWatch).toBe(true);
    expect(await x.say("duruş takibini kapat")).toMatch(/artık takip etmiyorum/);
    expect(x.store.state.settings.postureWatch).toBe(false);
  });
  it("kaydedilmemiş resim sorulur", async () => {
    const x = stage(null);
    expect(await runStage({ to: "oyun", do: "close" }, { ...x.deps, oyun: () => x.oyun })).toBe("Resminizi kaydedeyim mi?");
  });
  it("telefonda olmadığını söyler", async () => expect(await stage(null, false).say("boyama aç")).toMatch(/yalnızca bilgisayardaki/));
});

describe("hoca sözleri", () => {
  it("set sonunda sayı, temizlik ve tek ipucu", () => {
    expect(setDone({ id: "curl", reps: 10, clean: 10, judged: true }, "")).toBe("10 tekrar, hepsi temiz.");
    expect(setDone({ id: "curl", reps: 10, clean: 7, judged: true }, "Dirseğinizi gövdenize yaklaştırın")).toBe("10 tekrar, 7 tanesi temiz. Sonrakinde: dirseğinizi gövdenize yaklaştırın.");
    expect(setDone({ id: "curl", reps: 10, clean: 0, judged: false }, "")).toBe("10 tekrar. Güzel.");
    expect(setDone(undefined, "")).toBe("Tamam.");
  });
  it("ara söz seyrektir", () => {
    const said = Array.from({ length: 10 }, (_, i) => midSet("curl", i + 1, 10, i)).filter(Boolean);
    expect(said).toEqual(["Yarısı bitti.", "Son iki."]);
    expect(midSet("curl", 8, 10, 8)).toBe("");
    expect(midSet("plank", 21, 30, 0)).toBe("Son on saniye.");
  });
  it("geçen seferle yalnızca daha iyiyse karşılaştırır", () => {
    const today = new Date(2026, 11, 25);
    const old = withSet(defaultSpor(), new Date(2026, 11, 23), "squat", 8, 8);
    const total = { sets: 1, reps: 12, clean: 12, judged: true };
    expect(allDone(total, ["squat"], withSet(old, today, "squat", 12, 12), today)).toBe("Bu kadar. 1 set bitti. Squat geçen seferden 4 tekrar fazla. Elinize sağlık.");
    expect(allDone(total, ["squat"], withSet(old, today, "squat", 5, 5), today)).not.toMatch(/geçen/);
    expect(dayKey(today)).toBe("2026-12-25");
  });
});

describe("ağızla söylenen masaüstü istekleri", () => {
  const now = new Date(2026, 11, 25, 15);
  it.each([
    ["tamam yeter, fareyi bana geri ver", "pilotu kapat"],
    ["bi süre mouse sende olsun, programı sen kullan", "pilotu aç"],
    ["şu Kaydet'e bi tıklar mısın", "Kaydet'e tıklar mısın"],
    ["şu an neye bakıyorum ben", "ekranda ne var"],
    ["akşam dokuz buçukta ilacımı içmem lazım, söylersin", "akşam dokuz buçukta ilacımı içmek hatırlat"],
    ["cuma günü ödevi teslim edicem, haber ver", "cuma günü ödevi teslim etmek hatırlat"],
    ["neleri hatırlatacaktın bana", "hatırlatmalarım neler"],
  ])("%s", (text, say) => expect(loosely(text, now)).toBe(say));
  it.each(["yarın yağmur yağarsa haber ver", "bana yarın hava nasıl söyle", "bana bir şey söyle", "yarın hava durumunu söyle", "yarım küre nedir", "küresel ısınma neden oluyor", "sesi kıs", "7'de annemi aramayı hatırlat", "fare nasıl beslenir"])("dokunulmaz: %s", (text) => expect(loosely(text, now)).toBeNull());
});
