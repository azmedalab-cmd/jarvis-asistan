import { describe, expect, it } from "vitest";
import { ageOf, dateIn, daysUntil, genitive, recall, toYou } from "../src/core/about";
import { guess } from "../src/core/guess";
import { exchangeOf, lookUp, topicOf } from "../src/core/knowledge";
import { runLocal } from "../src/core/local";
import { Store } from "../src/core/store";
import { newTalk } from "../src/core/talk";
import type { DeviceAction } from "../src/core/types";

const APPS = ["Google Chrome", "Discord", "Minecraft Launcher", "FL Studio 2026", "Editor"];
const NOW = new Date(2026, 11, 23, 23, 10);
const NOTES = [
  "Adım Deniz",
  "Doğum günüm 28.12.2010",
  "Ortanca ablamın ismi Zeynep",
  "Zeynep'in doğum günü 14.03.1999",
  "Büyük ablam Azize",
  "Azize'nin doğum günü 2 Ocak 2001",
  "En sevdiğim oyun Minecraft",
];

const page = (title: string, extract: string, more = {}) => ({ title, extract, index: 1, ...more });
const answer = (url: string): string => {
  const u = new URL(url);
  if (u.hostname.includes("frankfurter")) return JSON.stringify({ rates: { [u.searchParams.get("symbols")!]: 51.463 } });
  const topic = u.searchParams.get("gpssearch") ?? u.searchParams.get("gsrsearch") ?? "";
  const prefix = u.searchParams.has("gpssearch");
  if (/kuantum/i.test(topic) && prefix) return JSON.stringify({ query: { pages: [page("Kuantum mekaniği", "Kuantum mekaniği (İngilizce: quantum (fizik) mechanics), atom altı parçacıkları inceleyen bir fizik dalıdır. 20. yüzyılda gelişti.")] } });
  if (/kara delik/i.test(topic) && !prefix) return JSON.stringify({ query: { pages: [page("Bambaşka bir madde", "Konuyla hiçbir ilgisi olmayan uzunca bir açıklama metni burada."), page("Kara delik", "Kara delik, kütle çekimi çok güçlü olan bir gök cismidir ve ışık bile kaçamaz.")] } });
  return JSON.stringify({ query: {} });
};

function setup(about = NOTES.join("\n")) {
  const data = new Map<string, string>();
  const store = new Store("desktop", { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) });
  store.patchSettings({ about });
  store.state.routines = [];
  const acts: DeviceAction[] = [];
  const sources: { title: string; url: string }[] = [];
  const tools = {
    store,
    act: async (a: DeviceAction) => (acts.push(a), { ok: true, message: "tamam" }),
    confirm: async () => true,
    say: () => {},
    setTimer: () => {},
    get: async (url: string) => answer(url),
    sleep: async () => {},
  };
  const talk = newTalk();
  return { store, acts, sources, ask: (t: string) => runLocal(t, { tools, apps: APPS, sources, alone: true, talk, now: NOW }) };
}

describe("hakkımda bilgilerini anlama", () => {
  it.each([
    ["Zeynep ablamın doğum günü ne zaman?", "Zeynep'in doğum günü 14 Mart 1999, 81 gün kaldı, efendim."],
    ["Zeynep ablamın doğum günün ne zaman?", "Zeynep'in doğum günü 14 Mart 1999, 81 gün kaldı, efendim."],
    ["zeynep alamın doğum günü ne zaman?", "Zeynep'in doğum günü 14 Mart 1999, 81 gün kaldı, efendim."],
    ["zeynep dogum gunu ne zaman", "Zeynep'in doğum günü 14 Mart 1999, 81 gün kaldı, efendim."],
    ["ortanca ablamın doğum günü ne zaman", "Zeynep'in doğum günü 14 Mart 1999, 81 gün kaldı, efendim."],
    ["Büyük ablam kaç yaşında?", "Azize 25 yaşında, efendim."],
    ["Doğum günüm ne zaman?", "Doğum gününüz 28 Aralık 2010, 5 gün kaldı, efendim."],
    ["Doğum günüme kaç gün var?", "Doğum gününüze 5 gün var, efendim."],
    ["Kaç yaşındayım?", "15 yaşındasınız, efendim."],
    ["Zeynep kim?", "Zeynep ortanca ablanız, doğum günü 14 Mart 1999, efendim."],
    ["Zeynep ablamın...", "Zeynep ortanca ablanız, doğum günü 14 Mart 1999, efendim."],
    ["Ortanca ablamın adı ne?", "Ortanca ablanızın adı Zeynep, efendim."],
    ["En sevdiğim oyun ne?", "En sevdiğiniz oyun Minecraft, efendim."],
    ["Annemin doğum günü ne zaman?", "Annenizin doğum tarihini bilmiyorum, efendim. Söylerseniz aklımda tutarım."],
  ])("%s", async (q, a) => expect(await setup().ask(q)).toBe(a));

  it("iki abla varken ikisini de söyler, başkasının tarihini kendininki sanmaz", () => {
    expect(recall("Ablamın doğum günü ne zaman?", NOTES, NOW, "")).toBe("Zeynep'in doğum günü 14 Mart 1999, 81 gün kaldı. Azize'nin doğum günü 2 Ocak 2001, 10 gün kaldı.");
    expect(recall("Doğum günüm ne zaman?", ["Zeynep'in doğum günü 14.03.1999"], NOW, "")).toContain("bilmiyorum");
    expect(recall("Kaç yaşındayım?", ["Annemin doğum günü 5 Mart 1980"], NOW, "")).toContain("bilmiyorum");
    expect(recall("Discord'u aç", NOTES, NOW, "")).toBeNull();
    expect(recall("Bugün hava nasıl", NOTES, NOW, "")).toBeNull();
  });

  it("tarih, yaş ve ekler", () => {
    expect(dateIn("14.03.1999 doğumlu")).toEqual({ day: 14, month: 3, year: 1999 });
    expect(dateIn("5 Mart'ta")).toEqual({ day: 5, month: 3 });
    expect(dateIn("99.99.2006")).toBeNull();
    expect(daysUntil({ day: 23, month: 12 }, NOW)).toBe(0);
    expect(daysUntil({ day: 22, month: 12 }, NOW)).toBe(364);
    expect(ageOf({ day: 24, month: 12, year: 2010 }, NOW)).toBe(15);
    expect(["Esra", "Zeynep", "Onur", "Gülsüm", "Ayşe"].map(genitive)).toEqual(["Esra'nın", "Zeynep'in", "Onur'un", "Gülsüm'ün", "Ayşe'nin"]);
    expect(toYou("Annemin doğum günü 5 Mart, okulum yakın")).toBe("Annenizin doğum günü 5 Mart, okulunuz yakın");
  });
});

describe("öneri ve sohbet", () => {
  it.each([
    ["bugün ne izlememi önerirsin?", "izleyebilirsiniz"],
    ["bugün en izlememi önerirsin", "izleyebilirsiniz"],
    ["bana film oner", "izleyebilirsiniz"],
    ["hangi oyunu oynasam", "deneyebilirsiniz"],
    ["ne dinlesem", "dinleyebilirsiniz"],
    ["canım sıkılıyor", "Bir fikrim var"],
    ["ne yemek yapsam", "öneririm"],
    ["saat geç ama neler yapabilirsin şu anlık?", "Bu saatte"],
    ["neler yapabilirsin", "Modlarınızı"],
    ["yardım et", "Modlarınızı"],
    ["bana bir fıkra anlat", "?"],
    ["naber", "yolunda"],
    ["moralim bozuk", "üzüldüm"],
    ["oyun modunda jarvis bana ne söylesin", "yazabilirsiniz"],
  ])("%s", async (q, part) => {
    const x = setup();
    expect(await x.ask(q)).toContain(part);
    expect(x.acts).toEqual([]);
  });

  it("mod fikri verir, evet denince kaydeder, başka denince yenisini bulur", async () => {
    const x = setup();
    const first = await x.ask("bana mod yapmak için bir fikir verebilir misin?");
    expect(first).toContain("Ekleyeyim mi?");
    const second = await x.ask("başka");
    expect(second).toContain("Ekleyeyim mi?");
    expect(second).not.toBe(first);
    expect(x.store.state.routines).toHaveLength(0);
    expect(await x.ask("evet ekle")).toContain("hazır, efendim");
    expect(x.store.state.routines).toHaveLength(1);
    expect(second).toContain(x.store.state.routines[0]!.name);
    expect(await x.ask("evet")).toBeNull();
  });

  it("öneriyi yinelemez, hayır denince bırakır", async () => {
    const x = setup();
    const films = [await x.ask("film öner"), await x.ask("başka"), await x.ask("bunu izledim"), await x.ask("bir tane daha")];
    expect(new Set(films).size).toBe(4);
    expect(await x.ask("hayır")).toContain("Nasıl isterseniz");
    expect(await x.ask("başka")).toBeNull();
  });

  it("komutları öneri sanmaz", async () => {
    const x = setup();
    await x.ask("Discord'u aç");
    await x.ask("müziği durdur");
    expect(x.acts).toEqual([{ type: "open_app", name: "Discord" }, { type: "media", value: "play_pause" }]);
    for (const q of ["film nasıl çekilir", "oyun nasıl yapılır", "müzik neden güzel"]) expect(await x.ask(q)).toBeNull();
  });
});

describe("farklı söylenen cümleler", () => {
  it.each([
    ["akşama ne seyretsek", "izleyebilirsiniz"],
    ["oynayacak yeni bir oyun lazım", "deneyebilirsiniz"],
    ["karnım çok aç", "öneririm"],
    ["sana neler sorabilirim", "Modlarınızı"],
    ["komik bişey anlat", "?"],
    ["bana bir masal anlat", "Bir varmış"],
    ["arkadaşıma doğum günü mesajı yazar mısın", "yi ki"],
  ])("%s", async (q, part) => expect(await setup().ask(q)).toContain(part));

  it("emin değilse sorar, evet denince yapar; bilgisayarı değiştiren işi hep sorar", async () => {
    const x = setup();
    expect(await x.ask("okuyacak kitap arıyorum")).toBe("Şunu mu demek istediniz: “kitap öner”?");
    expect(await x.ask("evet")).toContain("okuyabilirsiniz");
    expect(await x.ask("ses çok yüksek")).toContain("sesi kıs");
    expect(x.acts).toEqual([]);
    await x.ask("evet");
    expect(x.acts).toEqual([{ type: "volume", value: "-15" }]);
  });

  it("ilgisiz cümleyi bir şeye benzetmez", () => {
    for (const t of ["kapı nerede", "ödevimi yap", "köpeğim hasta", "yarın sınavım var", "gökyüzü neden mavi", "bilgisayarım yavaş", "whatsapp'tan mesaj at", "bugün sesi çok güzeldi"]) expect(guess(t)).toBeNull();
  });
});

describe("bilgi soruları", () => {
  it.each([
    ["Kuantum fiziği nedir?", "Kuantum fiziği"],
    ["Bana kuantum fiziğini anlat", "kuantum fiziği"],
    ["kara delikleri anlatır mısın", "kara delikler"],
    ["Atatürk kimdir", "Atatürk"],
    ["Fotosentez ne demek?", "Fotosentez"],
    ["Mars hakkında bilgi ver", "Mars"],
    ["Was ist ein Vulkan?", "Vulkan"],
    ["Who is Ada Lovelace?", "Ada Lovelace"],
    ["Bana bir masal anlat", null],
    ["Bu nedir?", null],
    ["Discord'u aç", null],
  ])("%s", (q, topic) => expect(topicOf(q)).toBe(topic));

  it("Vikipedi'den kısa cevap ve kaynak verir, ilgisiz maddeyi okumaz", async () => {
    const x = setup();
    expect(await x.ask("Kuantum fiziği nedir?")).toBe("Kuantum mekaniği, atom altı parçacıkları inceleyen bir fizik dalıdır. 20. yüzyılda gelişti.");
    expect(x.sources[0]).toEqual({ title: "Vikipedi: Kuantum mekaniği", url: "https://tr.wikipedia.org/wiki/Kuantum_mekani%C4%9Fi" });
    expect((await lookUp("kara delik", "tr", async (u) => answer(u)))?.title).toBe("Kara delik");
    expect(await x.ask("Zırtapozluk nedir?")).toBeNull();
  });

  it("döviz", async () => {
    expect(exchangeOf("Dolar kaç TL?")).toMatchObject({ amount: 1, from: ["USD", "dolar"], to: ["TRY", "lira"] });
    expect(exchangeOf("2,5 euro kaç dolar")).toMatchObject({ amount: 2.5, from: ["EUR", "euro"], to: ["USD", "dolar"] });
    expect(exchangeOf("lira ne güzel")).toBeNull();
    expect(await setup().ask("100 dolar kaç lira")).toBe("100 dolar 5.146,3 lira ediyor, efendim.");
  });
});
