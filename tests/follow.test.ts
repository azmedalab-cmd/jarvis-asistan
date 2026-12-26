import { describe, expect, it } from "vitest";
import { span } from "../src/core/about";
import { lifeAsked, lifeIn } from "../src/core/knowledge";
import { runLocal } from "../src/core/local";
import { Store } from "../src/core/store";
import { newTalk } from "../src/core/talk";
import type { DeviceAction } from "../src/core/types";

const NOW = new Date(2026, 11, 23, 23, 10);
const ABOUT = "Doğum günüm 28.12.2010\nOrtanca ablamın ismi Zeynep\nZeynep'in doğum günü 14.03.1999\nBüyük ablam Azize\nAzize'nin doğum günü 2 Ocak 2001";

const ARTICLES: Record<string, string> = {
  ataturk: "Mustafa Kemal Atatürk (1881, Selanik - 10 Kasım 1938, İstanbul), Türk mareşal ve devlet adamıdır. Türkiye'nin ilk cumhurbaşkanıdır. Laik bir ulus devlet kurulmasını sağladı.",
  einstein: "Albert Einstein (14 Mart 1879 - 18 Nisan 1955), görelilik kuramıyla tanınan teorik fizikçi ve bilim adamıdır.",
  "kara delik": `Kara delik, kütle çekimi çok güçlü olan bir gök cismidir. ${"Işık bile bu bölgeden kaçamaz ve bu yüzden doğrudan görülemez. ".repeat(6)}Yıldızların çökmesiyle oluşabilir.`,
};
const get = async (url: string): Promise<string> => {
  const u = new URL(url);
  if (u.hostname.includes("frankfurter")) return JSON.stringify({ rates: { [u.searchParams.get("symbols")!]: { USD: 40, EUR: 50, GBP: 60, TRY: 1 }[u.searchParams.get("base")!] } });
  if (u.hostname.includes("wikipedia")) {
    const topic = (u.searchParams.get("gpssearch") ?? "").toLocaleLowerCase("tr").replace(/ü/g, "u").replace("deliğ", "delik");
    const extract = ARTICLES[topic];
    return JSON.stringify({ query: extract ? { pages: [{ title: topic === "ataturk" ? "Mustafa Kemal Atatürk" : topic, extract }] } : {} });
  }
  throw new Error("internet yok");
};

function setup() {
  const data = new Map<string, string>();
  const store = new Store("desktop", { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) });
  store.patchSettings({ about: ABOUT });
  store.state.routines = [];
  const acts: DeviceAction[] = [];
  const asked: string[] = [];
  const tools = {
    store,
    act: async (a: DeviceAction) => (acts.push(a), { ok: true, message: "tamam" }),
    confirm: async () => true,
    say: () => {},
    get: (url: string) => (asked.push(decodeURIComponent(url)), get(url)),
    sleep: async () => {},
  };
  let talk = newTalk();
  let now = NOW;
  return {
    store, acts, asked,
    talk: () => talk,
    restart: () => void (talk = newTalk()),
    later: (minutes: number) => void (now = new Date(now.getTime() + minutes * 60_000)),
    async ask(...said: string[]) {
      let reply: string | null = null;
      for (const t of said) {
        reply = await runLocal(t, { tools, apps: ["Discord", "Google Chrome", "Spotify"], alone: true, talk, now });
        for (const [who, text] of [["user", t], ["assistant", reply ?? "bilmiyorum"]] as const) store.state.log.push({ who, text, at: now.toISOString() });
      }
      return reply;
    },
  };
}

describe("önceki soruyu aklında tutma", () => {
  it.each<[string[], string | RegExp]>([
    [["Ne zaman doğdum?", "Tam olarak yani kaç saat kaldı?"], "Doğum gününüze 96 saat 50 dakika var, efendim."],
    [["Ne zaman doğdum?", "kac dakika kaldi"], "Doğum gününüze 5.810 dakika var, efendim."],
    [["Ne zaman doğdum?", "Tam olarak ne kadar kaldı?"], "Doğum gününüze 4 gün 50 dakika var, efendim."],
    [["Ne zaman doğdum?", "Kaç saat kaldı?", "Peki dakika olarak?"], "Doğum gününüze 5.810 dakika var, efendim."],
    [["Ne zaman doğdum?", "Kaç saat kaldı?", "Peki Zeynep'in?"], "Zeynep'in doğum gününe 1.920 saat 50 dakika var, efendim."],
    [["Ne zaman doğdum?", "Nasılsın?", "kaç saat kaldı"], "Doğum gününüze 96 saat 50 dakika var, efendim."],
    [["Ne zaman doğdum?", "Kaç yaşına gireceğim?"], "16 yaşına gireceksiniz, 5 gün kaldı, efendim."],
    [["Kaç yaşındayım?", "Peki Zeynep?"], "Zeynep 27 yaşında, efendim."],
    [["Kaç yaşındayım?", "Ya büyük ablam?"], "Azize 25 yaşında, efendim."],
    [["Zeynep ablamın doğum günü ne zaman?", "Peki benim?"], "Doğum gününüz 28 Aralık 2010, 5 gün kaldı, efendim."],
    [["Zeynep kaç yaşında?", "peki ben"], "15 yaşındasınız, efendim."],
    [["Zeynep kaç yaşında?", "Kaç yaşına gireceğim?"], "16 yaşına gireceksiniz, 5 gün kaldı, efendim."],
    [["Zeynep kaç yaşında?", "Kaç yaşına girecek?"], "Zeynep 28 yaşına girecek, 81 gün kaldı, efendim."],
    [["Zeynep ablamın doğum günü ne zaman?", "Kaç yaşında?"], "Zeynep 27 yaşında, efendim."],
    [["Ortanca ablamın adı ne?", "Ne zaman doğdu?"], "Zeynep'in doğum günü 14 Mart 1999, 81 gün kaldı, efendim."],
    [["Kaç yaşındayım?", "Peki annem?"], /Annenizin doğum tarihini bilmiyorum/],
  ])("kişi: %s", async (q, a) => {
    const reply = await setup().ask(...q);
    typeof a === "string" ? expect(reply).toBe(a) : expect(reply).toMatch(a);
  });

  it.each<[string[], string]>([
    [["37 artı 96 kaç eder?", "Çarpı 2"], "266, efendim."],
    [["37 artı 96 kaç eder?", "Bunu ikiyle çarp"], "266, efendim."],
    [["10 bölü 4", "3 ekle"], "5,5, efendim."],
    [["5 eksi 8", "artı 10"], "7, efendim."],
    [["8 çarpı 5", "yarısı", "dörde böl"], "5, efendim."],
    [["Dolar kaç TL?", "Peki euro?"], "1 euro 50 lira ediyor, efendim."],
    [["Dolar kaç TL?", "100 dolar?"], "100 dolar 4.000 lira ediyor, efendim."],
    [["100 dolar kaç TL?", "Kaç euro?"], "100 dolar 4.000 euro ediyor, efendim."],
    [["Dolar kaç TL?", "Peki 50?"], "50 dolar 2.000 lira ediyor, efendim."],
    [["Atatürk kimdir?", "Ne zaman doğdu?"], "Mustafa Kemal Atatürk, 1881 yılında Selanik'te doğdu."],
    [["Atatürk kimdir?", "O ne zaman öldü?"], "Mustafa Kemal Atatürk, 10 Kasım 1938 tarihinde öldü."],
    [["Atatürk kimdir?", "Ne zaman doğdu?", "Nerede doğdu?"], "Mustafa Kemal Atatürk Selanik'te doğdu (1881)."],
    [["Atatürk kimdir?", "Kaç yaşında öldü?", "Peki Einstein?"], "einstein 18 Nisan 1955 tarihinde, 76 yaşındayken vefat etti."],
    [["Ne zaman doğdum?", "Atatürk kimdir?", "ne zaman doğdu"], "Mustafa Kemal Atatürk, 1881 yılında Selanik'te doğdu."],
  ])("hesap, döviz ve bilgi: %s", async (q, a) => expect(await setup().ask(...q)).toBe(a));

  it("konunun devamını anlatır, söylediğini yinelemez", async () => {
    const x = setup();
    const first = (await x.ask("Kara delik nedir?"))!;
    const more = (await x.ask("Daha fazla anlat"))!;
    const rest = (await x.ask("Devam et"))!;
    expect(first).toContain("Kara delik");
    expect(more).toContain("gök cismidir");
    expect(rest).toContain("Işık bile");
    expect(rest).not.toContain("gök cismidir");
    expect(await x.ask("Daha fazla anlat")).toContain("internette arayayım mı");
  });

  it("hava ve haberde günü, yeri ve konuyu değiştirir", async () => {
    for (const [q, day, place] of [
      [["Bugün hava nasıl?", "Peki yarın İstanbul'da?"], 1, "İstanbul"],
      [["Yarın Berlin'de hava nasıl?", "Ya Ankara?"], 1, "Ankara"],
      [["Yarın Berlin'de hava nasıl?", "Yağmur yağacak mı?"], 1, "Berlin"],
      [["İstanbul'da hava nasıl?", "peki yarın"], 1, "İstanbul"],
    ] as const) {
      const x = setup();
      await x.ask(...q);
      expect(x.talk().asked, q.join(" ")).toMatch(day ? /yarın/ : /bugün/);
      expect(x.asked.at(-1), q.join(" ")).toContain(place);
    }
    const x = setup();
    await x.ask("Spor haberleri", "Peki teknoloji?");
    expect(x.talk().asked).toBe("teknoloji haberleri");
  });

  it("son açılan uygulamayı “onu” diye anlar", async () => {
    const x = setup();
    await x.ask("Discord'u aç", "Onu kapat", "geri aç");
    expect(x.acts).toEqual([{ type: "open_app", name: "Discord" }, { type: "close_app", name: "Discord" }, { type: "open_app", name: "Discord" }]);
    const y = setup();
    await y.ask("Discord'u aç", "saat kaç", "onu kapat");
    expect(y.acts).toHaveLength(1);
  });

  it("hatırlatıcıya kalan süreyi söyler", async () => {
    const x = setup();
    await x.ask("On dakika sonra çayı hatırlat");
    x.later(3);
    expect(await x.ask("Ne kadar kaldı?")).toBe("“çay” için 7 dakika kaldı, efendim.");
    x.later(8);
    expect(await x.ask("kaç dakika kaldı")).toContain("hatırlatıcı yok");
  });

  it("kapanıp açılınca da hatırlar, saatler sonra eskisine bağlamaz", async () => {
    const x = setup();
    await x.ask("Ne zaman doğdum?");
    x.restart();
    expect(await x.ask("kaç gün kaldı")).toBe("Doğum gününüze 5 gün var, efendim.");
    x.later(7 * 60);
    expect(await x.ask("kaç saat kaldı")).toContain("Neye ne kadar kaldığını");
  });

  it("ne sorulduğunu ve ne dediğini hatırlar", async () => {
    const x = setup();
    await x.ask("Kaç yaşındayım?");
    expect(await x.ask("Az önce ne sordum?")).toBe("“Kaç yaşındayım?” demiştiniz, efendim.");
    const y = setup();
    await y.ask("Kaç yaşındayım?");
    expect(await y.ask("tekrar söyle")).toBe("15 yaşındasınız, efendim.");
    expect(await y.ask("önceki sorularım neler")).toContain("“Kaç yaşındayım?”");
  });

  it("cevap yoksa internette aranacak soruyu tamamlar", async () => {
    const x = setup();
    expect(await x.ask("Kara delik nedir?", "ne zaman doğdu?")).toBeNull();
    expect(x.talk().asked).toBe("Kara delik ne zaman doğdu");
  });

  it("kendi başına anlamlı ya da ilgisiz sözleri öncekine bağlamaz", async () => {
    for (const before of ["Ne zaman doğdum?", "Yarın Berlin'de hava nasıl?", "Atatürk kimdir?", "Dolar kaç TL?", "37 artı 96", "Spor haberleri", "Discord'u aç"]) {
      for (const q of ["Saat kaç?", "Spotify'ı aç", "peki neden", "tamam", "evet", "teşekkürler", "film öner", "nasılsın", "peki sen", "müziği durdur", "sesi 30 yap", "bugün ne izlesem", "Discord'u kapat", "peki tamam", "hayır", "başka", "peki bugün ne yapsam"]) {
        const x = setup();
        await x.ask(before, q);
        expect(x.talk().asked, `${before} → ${q}`).toBeUndefined();
      }
    }
    const x = setup();
    await x.ask("kaç saat kaldı");
    expect(x.talk().asked).toBeUndefined();
    // 119 konuşma denenir; bilgisayar doluyken 5 saniyeyi aşabiliyor.
  }, 20_000);
});

describe("süre ve kişi bilgisi", () => {
  it("süreyi istenen birimle söyler", () => {
    const h = 3_600_000;
    expect(span(26 * h + 70_000)).toBe("1 gün 2 saat 1 dakika");
    expect(span(10 * 60_000 - 400)).toBe("10 dakika");
    expect(span(24 * h - 400)).toBe("1 gün");
    expect(span(45_000)).toBe("45 saniye");
    expect(span(0.5 * h, "saat")).toBe("30 dakika");
    expect(span(2 * h, "saniye")).toBe("7.200 saniye");
    expect(span(10 * 24 * h, "hafta")).toBe("1 hafta 3 gün");
    expect(span(3 * 24 * h, "hafta")).toBe("1 haftadan az, 3 gün");
  });

  it("Vikipedi'den doğum ve ölüm tarihini okur", () => {
    expect(lifeIn("Barış Manço (2 Ocak 1943, İstanbul - 1 Şubat 1999, İstanbul), Türk sanatçı")).toEqual({
      born: { year: 1943, date: { day: 2, month: 1, year: 1943 }, place: "İstanbul" },
      died: { year: 1999, date: { day: 1, month: 2, year: 1999 }, place: "İstanbul" },
    });
    expect(lifeIn("Elon Musk (d. 28 Haziran 1971, Pretoria, Güney Afrika), iş adamı")).toEqual({ born: { year: 1971, date: { day: 28, month: 6, year: 1971 }, place: "Pretoria, Güney Afrika" } });
    expect(lifeIn("II. Mehmed (Osmanlıca: محمد, romanize: Mehmed), bilinen adıyla Fâtih (30 Mart 1432, Edirne - 3 Mayıs 1481, Gebze), padişah. İlk kez (1444-1446)")?.born.year).toBe(1432);
    expect(lifeIn("Kara delik (1916) bir gök cismidir")).toBeNull();
  });

  it("ölüm sorusunu olay sorusundan ayırır", () => {
    expect(lifeAsked("Einstein ne zaman öldü?")).toMatchObject({ who: "Einstein", what: "when", died: true });
    expect(lifeAsked("Messi kaç yaşında")).toMatchObject({ who: "Messi", what: "age", died: false });
    expect(lifeAsked("İstanbul'un fethi ne zaman oldu?")).toBeNull();
    expect(lifeAsked("Kaç yaşındasın")).toBeNull();
  });
});
