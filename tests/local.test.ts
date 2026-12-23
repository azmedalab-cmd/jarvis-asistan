import { describe, expect, it } from "vitest";
import { parseMode, parseStep, parseTimer, runLocal } from "../src/core/local";
import { cleanRoutine } from "../src/core/routines";
import { arrange, findScreen, resolveScreen, takeScreen } from "../src/core/screens";
import { Store } from "../src/core/store";
import { plainly } from "../src/core/text";
import type { DeviceAction } from "../src/core/types";
import { headlines } from "../src/core/world";

const APPS = ["Rechner", "Editor", "Google Chrome", "Spotify", "Steam", "Discord", "Visual Studio Code", "Einstellungen", "Paint"];

const PLACES = { results: [{ name: "Berlin", latitude: 52.52, longitude: 13.41, admin1: "Land Berlin", country: "Almanya" }] };
const day = (v: unknown) => [v, v, v];
const FORECAST = {
  current: { temperature_2m: -2.6, apparent_temperature: -7, weather_code: 71, wind_speed_10m: 12 },
  daily: {
    time: day("x"), weather_code: [71, 61, 0], temperature_2m_max: [1, 9.1, 4], temperature_2m_min: [-4, 5.8, 1],
    precipitation_probability_max: [80, 100, null],
    sunrise: ["2026-12-23T08:15", "2026-12-24T08:16", "2026-12-25T08:16"], sunset: ["2026-12-23T15:55", "2026-12-24T15:56", "2026-12-25T15:56"],
  },
};
const RSS = `<rss><channel><title>Google Haberler</title>
<item><title>Roket &quot;indi&quot; &amp; döndü - TRT Haber</title><link>https://news.google.com/a?x=1&amp;y=2</link><source url="https://trt">TRT Haber</source></item>
<item><title>Kötü bağlantı</title><link>javascript:alert(1)</link></item>
<item><title><![CDATA[Seçim sonuçlandı]]></title><link>https://news.google.com/b</link></item></channel></rss>`;
const asked: string[] = [];
function answer(url: string): string {
  asked.push(url);
  if (url.includes("geocoding")) return JSON.stringify(/name=berlin/i.test(url) ? PLACES : {});
  return url.includes("open-meteo") ? JSON.stringify(FORECAST) : RSS;
}

const SCREENS = arrange(
  [
    { id: "b", label: "27M2", primary: false, x: 1536, y: 0, width: 1920, height: 1080 },
    { id: "a", label: "", primary: true, x: 0, y: 0, width: 1536, height: 864 },
  ],
  [],
);

function setup(alone = true) {
  const data = new Map<string, string>();
  const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
  const store = new Store("desktop", storage);
  const acts: DeviceAction[] = [];
  const timers: [number, string][] = [];
  const tools = {
    store,
    act: async (a: DeviceAction) => (acts.push(a), { ok: true, message: a.type === "volume" ? `Ses düzeyi %${a.value}.` : "tamam" }),
    confirm: async () => true,
    say: () => {},
    setTimer: (s: number, l: string) => void timers.push([s, l]),
    get: async (url: string) => answer(url),
    sleep: async () => {},
  };
  const now = new Date(2026, 11, 23, 21, 45);
  const sources: { title: string; url: string }[] = [];
  return { store, storage, acts, timers, sources, ask: (t: string) => runLocal(t, { tools, apps: APPS, screens: SCREENS, sources, alone, now }) };
}

describe("ücretsiz komutlar: tek adım", () => {
  it.each([
    ["Spotify'ı aç.", "open_app", "Spotify"],
    ["Discordu açar mısın?", "open_app", "Discord"],
    ["Hesap makinesini aç", "open_app", "Rechner"],
    ["not defterini aç lütfen", "open_app", "Editor"],
    ["Ayarları aç", "open_app", "Einstellungen"],
    ["Chrome'u kapat", "close_app", "Google Chrome"],
    ["YouTube'u aç", "open_url", "https://www.youtube.com"],
    ["Google'da İstanbul hava durumu ara", "open_url", "https://www.google.com/search?q=%C4%B0stanbul%20hava%20durumu"],
    ["YouTube'da lofi müzik ara", "open_url", "https://www.youtube.com/results?search_query=lofi%20m%C3%BCzik"],
    ["Sesi 30 yap", "volume", "30"],
    ["Sesi yüzde otuz beş yap", "volume", null],
    ["Sesi %40 yap", "volume", "40"],
    ["Sesi otuz beş yap", "volume", "35"],
    ["sesi 10 azalt", "volume", "-10"],
    ["Sesi kıs", "volume", "-15"],
    ["Sesi kapat", "volume", "mute"],
    ["Sonraki şarkı", "media", "next"],
    ["Müziği durdur", "media", "play_pause"],
    ["Öffne Spotify", "open_app", "Spotify"],
    ["Open Steam", "open_app", "Steam"],
    ["set volume to 50", "volume", "50"],
  ])("%s", (said, action, value) => {
    const step = parseStep(said, APPS);
    expect(step?.action).toBe(action);
    if (value !== null) expect(step?.value).toBe(value);
  });

  it.each(["Kapıyı aç", "Discord nedir", "Ses nasıl oluşur", "Bugün sesi çok güzeldi", "Bu konuyu aç", "Perdeleri indir"])(
    "anlamadığını çalıştırmaz: %s",
    async (said) => {
      const x = setup();
      expect(await x.ask(said)).toBeNull();
      expect(x.acts).toEqual([]);
    },
  );
});

describe("ücretsiz komutlar: cevaplar", () => {
  it("saat, tarih ve hesap", async () => {
    const x = setup();
    expect(await x.ask("Saat kaç?")).toBe("Saat 21:45, efendim.");
    expect(await x.ask("Bugün günlerden ne?")).toContain("23 Aralık 2026 Çarşamba");
    expect(await x.ask("12 çarpı 7 kaç eder?")).toBe("84, efendim.");
    expect(await x.ask("yüz bölü 4")).toBe("25, efendim.");
    expect(await x.ask("5 bölü 0")).toBeNull();
  });

  it.each([
    ["10 dakika sonra suyu kapatmayı hatırlat", 600, "suyu kapatmayı"],
    ["Beş dakikalık zamanlayıcı kur", 300, ""],
    ["1 saat 30 dakika sonra haber ver", 5400, ""],
    ["Yarım saat sonra bana hatırlat", 1800, ""],
    ["bir buçuk saat sonra alarm kur", 5400, ""],
  ])("%s", (said, seconds, label) => expect(parseTimer(said)).toEqual({ seconds, label }));

  it("bilgisayarı kapatmak onay ister", async () => {
    const x = setup();
    await x.ask("Bilgisayarı kapat");
    expect(x.acts).toEqual([{ type: "system", value: "shutdown" }]);
  });
});

describe("ücretsiz komutlar: kendini güncelleme", () => {
  it("konuşarak mod oluşturur ve kapatıp açınca hatırlar", async () => {
    const x = setup();
    const reply = await x.ask("Ders modu oluştur, VS Code'u aç, sesi 20 yap ve YouTube'da lofi ara");
    expect(reply).toBe("Ders modu 3 adımla kaydedildi, efendim.");
    const again = new Store("desktop", x.storage);
    expect(again.state.routines.find((r) => r.name === "Ders modu")?.steps).toEqual([
      { action: "open_app", value: "Visual Studio Code" },
      { action: "volume", value: "20" },
      { action: "open_url", value: "https://www.youtube.com/results?search_query=lofi" },
    ]);
  });

  it("anlaşılmayan adımı söyler, adımsız modu kaydetmez", () => {
    expect(parseMode("Yeni film modu ekle: Spotify'ı kapat, perdeleri indir", APPS)).toMatchObject({ name: "Film modu", steps: [{ value: "Spotify" }], unknown: ["perdeleri indir"] });
    expect(parseMode("uyku modu diye bir mod oluştur", APPS)).toMatchObject({ name: "Uyku modu", steps: [] });
    expect(parseMode("Ders modunu aç", APPS)).toBeNull();
  });

  it("ad, hitap, dil ve hafıza", async () => {
    const x = setup();
    expect(await x.ask("Artık adın Friday olsun")).toBe("Bundan sonra adım Friday, efendim.");
    expect(x.store.state.settings.assistantName).toBe("Friday");
    expect(await x.ask("Bana patron de")).toBe("Nasıl isterseniz, patron.");
    await x.ask("Şunu hatırla annemin doğum günü 5 Mart");
    expect(x.store.state.memory[0]?.text).toBe("annemin doğum günü 5 Mart");
    expect(await x.ask("Neler hatırlıyorsun?")).toContain("5 Mart");
    await x.ask("Almanca konuş");
    expect(x.store.state.settings.lang).toBe("de");
  });

  it("Claude bağlıyken sohbet ve ayar cümleleri ona kalır, basit komutlar yerelde çalışır", async () => {
    const x = setup(false);
    expect(await x.ask("Merhaba")).toBeNull();
    expect(await x.ask("Artık adın Friday olsun")).toBeNull();
    expect(await x.ask("Sesi 30 yap")).toBe("Ses düzeyi %30, efendim.");
  });
});

describe("ekranlar", () => {
  it("ana ekran 1, sonra soldan sağa; ad ve numara çıkarılıp takılınca korunur", () => {
    expect(SCREENS.map((s) => [s.number, s.id])).toEqual([[1, "a"], [2, "b"]]);
    const saved = [{ id: "b", label: "27M2", name: "Televizyon" }, { id: "a", label: "", name: "" }];
    const unplugged = arrange([{ id: "a", label: "", primary: true, x: 0, y: 0, width: 1, height: 1 }], saved);
    expect(unplugged.map((s) => [s.number, s.id, s.connected])).toEqual([[1, "b", false], [2, "a", true]]);
    const otherPort = arrange([{ id: "yeni", label: "27M2", primary: false, x: 0, y: 0, width: 1, height: 1 }], saved);
    expect(otherPort[0]).toMatchObject({ number: 1, id: "yeni", name: "Televizyon", connected: true });
  });

  it.each([
    ["2. ekranımda Discord'u aç", 2, "Discord'u aç"],
    ["2.ekranda discordu aç", 2, "discordu aç"],
    ["Discord'u ikinci ekranda aç", 2, "Discord'u aç"],
    ["iki numaralı ekranda Steam'i aç", 2, "Steam'i aç"],
    ["ana ekranda Spotify'ı aç", 1, "Spotify'ı aç"],
    ["sol ekranda Spotify'ı aç", 1, "Spotify'ı aç"],
    ["Chrome'u sağdaki ekrana taşı", 2, "Chrome'u taşı"],
    ["Diğer monitörde Paint'i aç", 2, "Paint'i aç"],
    ["Öffne Discord auf dem zweiten Bildschirm", 2, "Öffne Discord"],
    ["Open Discord on my second screen", 2, "Open Discord"],
    ["open discord on screen 2", 2, "open discord"],
  ])("%s", (text, number, rest) => {
    expect(takeScreen(text, SCREENS)).toMatchObject({ screen: { number }, rest });
  });

  it("verilen adla bulur, ekran geçmeyen cümleye karışmaz", () => {
    const named = SCREENS.map((s) => (s.number === 2 ? { ...s, name: "Televizyon" } : s));
    expect(takeScreen("Televizyonda YouTube'u aç", named)).toMatchObject({ screen: { number: 2 }, rest: "YouTube'u aç" });
    expect(takeScreen("Televizyonu kapat", named)).toBeNull();
    expect(takeScreen("ekranı kilitle", SCREENS)).toBeNull();
    expect(takeScreen("tam ekran yap", SCREENS)).toBeNull();
    expect(findScreen("televizyon", named)?.number).toBe(2);
    expect(findScreen("2. ekran", named)?.number).toBe(2);
  });

  it("uygulamayı ve siteyi istenen ekranda açar, pencereyi taşır", async () => {
    const { ask, acts } = setup();
    await ask("2. ekranımda Discord'u aç");
    await ask("Chrome'u 2. ekrana taşı");
    await ask("İkinci ekranda YouTube'u aç");
    expect(acts).toEqual([
      { type: "open_app", name: "Discord", screen: "2" },
      { type: "move_app", name: "Google Chrome", screen: "2" },
      { type: "open_url", url: "https://www.youtube.com", screen: "2" },
    ]);
    expect(await ask("3. ekranda Discord'u aç")).toContain("bulamadım");
    expect(acts).toHaveLength(3);
  });

  it("Windows'a ekranın kimliği gider; olmayan ekran açıklanır", () => {
    expect(resolveScreen({ type: "open_app", name: "Discord", screen: "2" }, SCREENS)).toMatchObject({ screen: "b", screenName: "2. ekran" });
    expect(resolveScreen({ type: "open_app", name: "Discord", screen: "5" }, SCREENS)).toContain("diye bir ekran yok");
    expect(resolveScreen({ type: "open_app", name: "Discord" }, SCREENS)).toEqual({ type: "open_app", name: "Discord" });
  });
});

describe("tarayıcıda site", () => {
  it.each([
    ["Chrome'da YouTube'u aç", "https://www.youtube.com"],
    ["Chromeda youtube aç", "https://www.youtube.com"],
    ["YouTube'u Chrome'da aç", "https://www.youtube.com"],
    ["Tarayıcıda trendyol.com'u aç", "https://trendyol.com/"],
    ["Chrome'u aç, YouTube'a git", "https://www.youtube.com"],
    ["Open YouTube in Chrome", "https://www.youtube.com"],
  ])("%s", (text, url) => {
    expect(parseStep(text, APPS)).toEqual({ action: "open_app", value: "Google Chrome", url });
  });

  it("yalnız tarayıcı ve yalnız site eskisi gibi çalışır", () => {
    expect(parseStep("Chrome'u aç", APPS)).toEqual({ action: "open_app", value: "Google Chrome" });
    expect(parseStep("trendyol.com'u aç", APPS)).toEqual({ action: "open_url", value: "https://trendyol.com/" });
  });

  it("modda site ve ekran saklanır; tarayıcı olmayana site eklenmez", () => {
    const steps = [
      { action: "open_app" as const, value: "Google Chrome", url: "youtube", screen: "2" },
      { action: "open_app" as const, value: "Discord", url: "youtube", screen: "" },
      { action: "open_url" as const, value: "trendyol.com" },
    ];
    expect(cleanRoutine({ name: "Film modu", steps }, "x").steps).toEqual([
      { action: "open_app", value: "Google Chrome", url: "https://www.youtube.com", screen: "2" },
      { action: "open_app", value: "Discord" },
      { action: "open_url", value: "https://trendyol.com/" },
    ]);
    expect(() => cleanRoutine({ name: "x", steps: [{ action: "open_app", value: "Google Chrome", url: "bilmem ne" }] }, "x")).toThrow("Site adresi");
    const mode = parseMode("Film modu oluştur, 2. ekranda Chrome'da YouTube'u aç, sesi 40 yap", APPS, SCREENS);
    expect(mode?.steps).toEqual([{ action: "open_app", value: "Google Chrome", url: "https://www.youtube.com", screen: "2" }, { action: "volume", value: "40" }]);
  });
});

describe("konum, hava, güneş ve haberler", () => {
  it("konumu sorar, sözle kaydeder, sonra cevap verir", async () => {
    const { ask, store } = setup();
    expect(await ask("Hava nasıl?")).toContain("konumunuzu");
    expect(await ask("Berlin'de yaşıyorum")).toContain("Berlin");
    expect(store.state.place).toMatchObject({ name: "Berlin", lat: 52.52 });
    expect(await ask("Bugün hava nasıl?")).toBe("Berlin: şu an eksi 3 derece ve karlı, hissedilen eksi 7. Bugün hava karlı, en yüksek 1, en düşük eksi 4 derece, yağış olasılığı yüzde 80.");
    expect(await ask("Yarın hava nasıl olacak?")).toContain("Yarın hava yağmurlu, en yüksek 9");
    expect(await ask("Yarın yağmur yağacak mı?")).toContain("yüzde 100");
    expect(await ask("Gün batımı ne zaman?")).toBe("Berlin: bugün gün batımı 15:55.");
    expect(await ask("Yarın güneş kaçta doğuyor?")).toBe("Berlin: yarın gün doğumu 08:16.");
  });

  it("başka şehir de sorulabilir; bilinmeyen yerde uydurmaz", async () => {
    const { ask } = setup();
    expect(await ask("Berlin'de hava nasıl?")).toContain("Berlin: şu an");
    expect(await ask("berlinde hava nasıl")).toContain("Berlin: şu an");
    expect(await ask("Zzyx hava durumu")).toBe("“Zzyx” adında bir yer bulamadım.");
  });

  it("genel ve konulu haberleri okur, bağlantıları ekler", async () => {
    const { ask, sources } = setup();
    expect(await ask("Günün haberleri neler?")).toBe('Öne çıkan haberler. Roket "indi" & döndü. Seçim sonuçlandı.');
    expect(sources).toEqual([{ title: "TRT Haber", url: "https://news.google.com/a?x=1&y=2" }, { title: "BBC Türkçe", url: "https://news.google.com/b" }]);
    for (const [q, topic] of [["Galatasaray hakkında haberler", "Galatasaray"], ["Uzayla ilgili haberleri oku", "Uzay"], ["Türkiye'den haberler", "Türkiye"], ["spor haberleri", "spor"], ["yapay zeka ile ilgili haberler", "yapay zeka"]]) {
      asked.length = 0;
      await ask(q!);
      expect(asked[0]).toContain(`/search?q=${encodeURIComponent(`${topic} when:7d`)}&`);
    }
  });

  it("genel gündemi kaynaklardan sırayla karıştırır, konuda Google olmazsa Bing'e geçer", async () => {
    const item = (t: string, link: string) => `<item rdf:about="x">  <title>${t}</title> <link>${link}</link></item>`;
    const get = async (url: string) => {
      if (url.includes("google")) throw new Error("429");
      if (url.includes("bing")) return item("Roket", "http://www.bing.com/news/apiclick.aspx?ref=x&amp;url=https%3a%2f%2fa.com%2fb&amp;c=1");
      return url.includes("bbci") ? item("A1", "https://a/1") + item("A2", "https://a/2") : url.includes("trt") ? item("B1", "https://b/1") : "";
    };
    expect((await headlines("", "tr", get)).map((h) => `${h.source}: ${h.title}`)).toEqual(["BBC Türkçe: A1", "TRT Haber: B1", "BBC Türkçe: A2"]);
    expect(await headlines("uzay", "tr", get)).toEqual([{ title: "Roket", source: "", url: "https://a.com/b" }]);
  });

  it("zamanlayıcı ve uygulama komutlarıyla karışmaz", async () => {
    const { ask, timers } = setup();
    await ask("10 dakika sonra bana haber ver");
    expect(timers).toHaveLength(1);
  });
});

describe("hakkımda kutusu", () => {
  it("sorulan bilgiyi bulur, bilmediğini uydurmaz", async () => {
    const { ask, store } = setup();
    store.patchSettings({ about: "Annemin doğum günü 5 Mart.\nEn sevdiğim oyun Minecraft" });
    expect(await ask("Annemin doğum günü ne zaman?")).toContain("Annenizin doğum günü 5 Mart, ");
    expect(await ask("En sevdiğim oyun ne?")).toBe("En sevdiğiniz oyun Minecraft, efendim.");
    expect(await ask("Babamın doğum günü ne zaman?")).toContain("bilmiyorum");
    expect(await ask("Hakkımda ne biliyorsun?")).toContain("Minecraft");
  });
});

describe("kibar ve dolaylı istekler", () => {
  it.each([
    ["Google Chrome'u kapatabilir misin?", { type: "close_app", name: "Google Chrome" }],
    ["google chromeu kapatabilirmisin", { type: "close_app", name: "Google Chrome" }],
    ["Bana Discord'u açabilir misin", { type: "open_app", name: "Discord" }],
    ["Spotify'ı açsana", { type: "open_app", name: "Spotify" }],
    ["Discord'u kapatmanı istiyorum", { type: "close_app", name: "Discord" }],
    ["Steam'i açar mısınız lütfen", { type: "open_app", name: "Steam" }],
    ["Discord'u açarsan sevinirim", { type: "open_app", name: "Discord" }],
    ["2. ekranda Discord'u açabilir misin?", { type: "open_app", name: "Discord", screen: "2" }],
    ["Chrome'da YouTube'u açabilir misin", { type: "open_app", name: "Google Chrome", url: "https://www.youtube.com" }],
    ["Sesi 30 yapabilir misin?", { type: "volume", value: "30" }],
    ["Müziği durdurabilir misin", { type: "media", value: "play_pause" }],
  ])("%s", async (text, action) => {
    const { ask, acts } = setup();
    await ask(text);
    expect(acts).toEqual([action]);
  });

  it("mod adı da kibarca söylenebilir, soru komut sanılmaz", () => {
    expect(plainly("Oyun modunu etkinleştirebilir misin?")).toBe("Oyun modunu etkinlestir");
    for (const t of ["Neler yapabilirsin", "Discord nedir", "Bugün hava nasıl", "Kapı açık"]) expect(plainly(t)).toBe(t);
  });
});

describe("hatalı ve Türkçe harfsiz yazım", () => {
  it.each([
    ["discrodu ac", { type: "open_app", name: "Discord" }],
    ["spotfy ac", { type: "open_app", name: "Spotify" }],
    ["spotify acarmisin", { type: "open_app", name: "Spotify" }],
    ["2 ekraimda discordu ac", { type: "open_app", name: "Discord", screen: "2" }],
    ["ikinci erkanda steami ac", { type: "open_app", name: "Steam", screen: "2" }],
    ["chorme da youtube ac", { type: "open_app", name: "Google Chrome", url: "https://www.youtube.com" }],
    ["hesap makinasini ac", { type: "open_app", name: "Rechner" }],
    ["sesi 30 yap", { type: "volume", value: "30" }],
    ["sonrkai sarki", { type: "media", value: "next" }],
  ])("%s", async (text, action) => {
    const { ask, acts } = setup();
    await ask(text);
    expect(acts).toEqual([action]);
  });

  it.each([
    ["konumum berlin", "Berlin"],
    ["berlinde hava nasl", "Berlin: şu an"],
    ["berlin yarin yagmur yagcakmi", "yüzde 100"],
    ["berlin yarin hava nasl olcak", "Berlin: Yarın"],
    ["haberlri oku", "Öne çıkan"],
    ["saat kac", "21:45"],
    ["nelr yapabilyiorsun", "Modlarınızı"],
    ["merhba", "İyi akşamlar"],
    ["bugun gunlrden ne", "Çarşamba"],
  ])("%s", async (text, part) => {
    expect(await setup().ask(text)).toContain(part);
  });

  it("anlamadığını başka komuta benzetmez", async () => {
    const { ask, acts } = setup();
    for (const t of ["kuantum fizigi anlat", "odevimi yap", "kapi nerede", "masa sandalye"]) expect(await ask(t)).toBeNull();
    expect(acts).toEqual([]);
  });
});
