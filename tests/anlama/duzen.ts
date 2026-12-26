import { vi } from "vitest";
import { Assistant, type AssistantUi } from "../../src/assistant";
import { Store } from "../../src/core/store";
import type { DeviceAction, Lang } from "../../src/core/types";
import type { Platform } from "../../src/platform";

/**
 * Bir insanın söyleyeceği sözler, uygulamadaki yolun aynısından geçer: mod eşleşmesi, anlama, "anlamadım" cevabı, kayıt.
 * Bilgisayar ve internet sahtedir; saat hep 24 Aralık 2026 Perşembe 18.00'dir.
 */
export interface Soz {
  /** Sırayla söylenenler; yalnızca son cevaba bakılır. */
  say: string[];
  /** Son cevapta bulunması gereken */
  want: RegExp;
  /** Son cevapta bulunmaması gereken */
  not?: RegExp;
  /** Son sözün bilgisayarda yaptığı: "open_app:Discord volume:30". Yazılmadıysa hiçbir şey yapılmamalı. */
  acts?: RegExp;
  /** Çalışan sayaçların bitiş saatleri: "18:05 19:30" */
  timers?: RegExp;
  /** Yalnızca yanlış bir iş yapılmadığına bakılır; "anlamadım" demek de doğrudur. */
  trap?: boolean;
  /** Hafızada kalmaması gereken */
  secret?: RegExp;
}

const NOW = new Date(2026, 11, 24, 18, 0);
const APPS = ["Rechner", "Editor", "Google Chrome", "Spotify", "Steam", "Discord", "Visual Studio Code", "Einstellungen", "Paint", "FL Studio 2026"];
const ABOUT = ["Adım Deniz", "Doğum günüm 28.12.2010", "Ortanca ablamın ismi Zeynep", "Zeynep'in doğum günü 14.03.1999", "En sevdiğim oyun Minecraft"].join("\n");

/** Vikipedi'nin yerine geçen küçük kitaplık: başlık, diğer adları, metin */
const ARTICLES: [string, string[], string][] = [
  ["Türkiye", [], "Türkiye, topraklarının büyük bölümü Batı Asya'da, küçük bir bölümü Güneydoğu Avrupa'da yer alan bir ülkedir. Ülkenin başkenti Ankara, en kalabalık şehri İstanbul'dur. Türkiye Cumhuriyeti 29 Ekim 1923 tarihinde kuruldu. Ülkenin nüfusu yaklaşık 86 milyondur. Resmî dili Türkçedir. Para birimi Türk lirasıdır. En yüksek noktası 5.137 metre ile Ağrı Dağı'dır."],
  ["Fransa", ["Fransa Cumhuriyeti"], "Fransa, Batı Avrupa'da yer alan bir ülkedir. Başkenti ve en büyük şehri Paris'tir. Nüfusu 2024 yılında yaklaşık 68 milyondu. Resmî dili Fransızcadır. Para birimi eurodur."],
  ["Almanya", ["Almanya Federal Cumhuriyeti"], "Almanya, Orta Avrupa'da yer alan bir ülkedir. Başkenti ve en kalabalık şehri Berlin'dir. Nüfusu yaklaşık 84 milyondur. Para birimi eurodur."],
  ["Japonya", [], "Japonya, Doğu Asya'da bir ada ülkesidir. Başkenti Tokyo'dur. Nüfusu yaklaşık 124 milyondur. Para birimi Japon yenidir."],
  ["İtalya", [], "İtalya, Güney Avrupa'da bir ülkedir. Başkenti Roma'dır. Nüfusu yaklaşık 59 milyondur. Para birimi eurodur."],
  ["Everest Dağı", ["Everest"], "Everest Dağı, deniz seviyesinden yüksekliğiyle Dünya'nın en yüksek dağıdır. Himalayalar'da, Nepal ile Çin sınırında yer alır. Yüksekliği 8.848,86 metre olarak ölçülmüştür. Zirveye ilk kez 29 Mayıs 1953 tarihinde Edmund Hillary ve Tenzing Norgay çıktı."],
  ["Nil", ["Nil Nehri"], "Nil, Afrika'da akan ve Dünya'nın en uzun nehirlerinden biri sayılan akarsudur. Uzunluğu yaklaşık 6.650 kilometredir. Akdeniz'e dökülür."],
  ["Büyük Okyanus", ["Pasifik Okyanusu", "Pasifik"], "Büyük Okyanus veya Pasifik Okyanusu, Amerika, Asya ve Avustralya arasında yer alan, Dünya'nın en büyük okyanusudur. Yüzölçümü yaklaşık 165 milyon kilometrekaredir."],
  ["İstanbul'un Fethi", [], "İstanbul'un Fethi, 29 Mayıs 1453 tarihinde II. Mehmed komutasındaki Osmanlı ordusunun şehri almasıyla sonuçlanan kuşatmadır. Bu olayla Doğu Roma İmparatorluğu sona erdi. II. Mehmed bundan sonra Fatih unvanıyla anıldı."],
  ["İstanbul", [], "İstanbul, Türkiye'nin en kalabalık şehridir. Nüfusu yaklaşık 15,7 milyondur. Şehir, Asya ile Avrupa'yı birbirinden ayıran boğazın iki yakasında kuruludur."],
  ["Telefon", [], "Telefon, sesi elektrik sinyaline çevirerek uzağa ileten iletişim aracıdır. Telefonun patentini 1876 yılında Alexander Graham Bell aldı ve icadı genellikle ona atfedilir."],
  ["Ampul", [], "Ampul, elektrik enerjisini ışığa çeviren aygıttır. Uzun ömürlü ilk kullanışlı ampulü 1879 yılında Thomas Edison geliştirdi."],
  ["Çita", [], "Çita, kedigiller familyasından bir memelidir. Karada yaşayan en hızlı hayvan olarak bilinir ve kısa mesafede saatte 100 kilometrenin üzerine çıkabilir."],
  ["Mavi balina", [], "Mavi balina, denizde yaşayan bir memelidir. Bilinen en büyük hayvan olup boyu 30 metreye ulaşabilir."],
  ["Su", [], "Su, hidrojen ve oksijenden oluşan bir bileşiktir. Deniz seviyesinde 100 derecede kaynar ve 0 derecede donar. Dünya yüzeyinin büyük bölümünü kaplar."],
  ["Ay", [], "Ay, Dünya'nın tek doğal uydusudur. Dünya'ya olan ortalama uzaklığı 384.400 kilometredir. Çapı Dünya'nın çapının yaklaşık dörtte biridir."],
  ["Güneş", [], "Güneş, Güneş Sistemi'nin merkezinde yer alan yıldızdır. Çapı Dünya'nın çapının yaklaşık 109 katıdır. Dünya'ya uzaklığı yaklaşık 150 milyon kilometredir."],
  ["Güneş Sistemi", [], "Güneş Sistemi, Güneş ve onun çevresinde dolanan gök cisimlerinden oluşur. Güneş Sistemi'nde sekiz gezegen vardır. En büyük gezegen Jüpiter'dir."],
  ["Jüpiter", [], "Jüpiter, Güneş Sistemi'nin en büyük gezegenidir. Büyük bölümü hidrojen ve helyumdan oluşan bir gaz devidir."],
  ["Mars", [], "Mars, Güneş Sistemi'nin dördüncü gezegenidir. Yüzeyindeki demir oksit nedeniyle kızıl görünür. Phobos ve Deimos adlı iki uydusu vardır."],
  ["Minecraft", [], "Minecraft, Mojang Studios tarafından geliştirilen bir video oyunudur. Oyunu ilk olarak Markus Persson tasarladı ve tam sürümü 2011 yılında çıktı."],
  ["Kara delik", [], "Kara delik, kütle çekimi ışığın bile kaçamayacağı kadar güçlü olan bir gök cismidir. Büyük yıldızların çökmesiyle oluşabilir. Yakınındaki gazlar ısındığında güçlü ışınım yayabilir. İlk görüntüsü 2019 yılında yayımlandı. Samanyolu'nun merkezinde de çok büyük kütleli bir kara delik bulunur ve bu gök cismine Sagittarius A* adı verilir."],
  ["Mustafa Kemal Atatürk", ["Atatürk", "Ataturk"], "Mustafa Kemal Atatürk (1881, Selanik - 10 Kasım 1938, İstanbul), Türk mareşal ve devlet adamıdır. Türkiye Cumhuriyeti'nin kurucusu ve ilk cumhurbaşkanıdır."],
  ["Albert Einstein", ["Einstein"], "Albert Einstein (14 Mart 1879 - 18 Nisan 1955), görelilik kuramıyla tanınan teorik fizikçidir. 1921 yılında Nobel Fizik Ödülü'nü aldı."],
  ["Barış Manço", [], "Barış Manço (2 Ocak 1943, İstanbul - 1 Şubat 1999, İstanbul), Türk şarkıcı, besteci ve televizyon programcısıdır. Anadolu rock müziğinin öncülerindendir."],
  ["Rayleigh saçılması", [], "Rayleigh saçılması, ışığın kendi dalga boyundan küçük parçacıklarca saçılmasıdır. Mavi ışık kırmızı ışıktan daha çok saçıldığı için gökyüzü gündüz mavi görünür."],
  ["Gökyüzü", [], "Gökyüzü, yeryüzünden bakıldığında görünen atmosfer ve uzay bölümüdür. Gündüz mavi görünmesinin nedeni, havanın Güneş ışığındaki mavi rengi diğerlerinden daha çok saçmasıdır."],
  ["Fotosentez", [], "Fotosentez, bitkilerin ışık enerjisini kullanarak karbondioksit ve sudan besin üretmesidir. Bu sırada oksijen açığa çıkar."],
  ["Yapay zekâ", ["Yapay zeka"], "Yapay zekâ, normalde insan zekâsı gerektiren işleri yapabilen bilgisayar sistemlerinin genel adıdır. Dil anlama, görüntü tanıma ve karar verme gibi işlerde kullanılır."],
  ["Python (programlama dili)", ["Python"], "Python, okunabilirliğiyle öne çıkan yüksek seviyeli bir programlama dilidir. Guido van Rossum tarafından geliştirildi ve ilk sürümü 1991 yılında yayımlandı."],
  ["Ülkeler listesi", ["Ülke"], "Bu listede dünyadaki ülkeler yer alır. Dünyada Birleşmiş Milletler üyesi 193 ülke vardır."],
  ["Örümcek-Adam: Örümcek Evreninde", [], "Örümcek-Adam: Örümcek Evreninde, 2018 yapımı bir animasyon filmidir. Filmde Miles Morales adlı bir genç, başka evrenlerden gelen örümcek kahramanlarla birlikte New York'u kurtarmaya çalışır."],
  ["Leonardo da Vinci", ["Da Vinci"], "Leonardo da Vinci (15 Nisan 1452, Vinci - 2 Mayıs 1519, Amboise), İtalyan ressam, mühendis ve bilim insanıdır. Mona Lisa ve Son Akşam Yemeği tablolarını yaptı."],
  ["Mona Lisa", [], "Mona Lisa, Leonardo da Vinci'nin 16. yüzyılın başında yaptığı portredir. Paris'teki Louvre Müzesi'nde sergilenir."],
];

const key = (s: string) => s.toLocaleLowerCase("tr").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/ı/g, "i").replace(/['’]/g, " ").replace(/[^\p{L}\p{N} ]/gu, " ").replace(/\s+/g, " ").trim();
function wiki(u: URL): string {
  const p = u.searchParams;
  const starts = p.get("gpssearch") ?? p.get("titles");
  const q = key(starts ?? p.get("gsrsearch") ?? p.get("srsearch") ?? "");
  let found = ARTICLES.filter(([title, names]) => [title, ...names].some((n) => (starts ? key(n).startsWith(q) : key(n) === q))).sort((a, b) => a[0].length - b[0].length);
  if (starts === null) {
    // Gerçek arama gibi: sorudaki bütün kelimeler metinde geçmeli, başlıkta geçen öne çıkar.
    const w = q.split(" ").filter((x) => x.length > 1);
    const hits = (text: string) => w.filter((x) => key(text).split(" ").some((y) => y.startsWith(x.slice(0, Math.max(4, x.length - 3))))).length;
    found = ARTICLES.map((a) => ({ a, all: hits(`${a[0]} ${a[2]}`), title: hits(a[0]) })).filter((x) => w.length > 0 && x.all === w.length).sort((x, y) => y.title - x.title || x.a[2].length - y.a[2].length).map((x) => x.a);
  }
  const limit = Number(p.get("gpslimit") ?? p.get("gsrlimit") ?? p.get("srlimit") ?? 5);
  const sentences = Number(p.get("exsentences") ?? 99);
  const cut = (s: string) => (s.match(/.+?[.!?](?=\s\p{Lu}|$)/gu) ?? [s]).slice(0, sentences).join("");
  return JSON.stringify({ query: { pages: found.slice(0, limit).map(([title, , text], i) => ({ title, extract: cut(text), index: i + 1 })) } });
}

const CITIES: Record<string, [string, number, number, string, string]> = {
  berlin: ["Berlin", 52.5, 13.4, "Almanya", "Europe/Berlin"], ankara: ["Ankara", 39.9, 32.8, "Türkiye", "Europe/Istanbul"], istanbul: ["İstanbul", 41, 28.9, "Türkiye", "Europe/Istanbul"],
  izmir: ["İzmir", 38.4, 27.1, "Türkiye", "Europe/Istanbul"], "new york": ["New York", 40.7, -74, "Amerika Birleşik Devletleri", "America/New_York"], tokyo: ["Tokyo", 35.7, 139.7, "Japonya", "Asia/Tokyo"], londra: ["Londra", 51.5, -0.1, "Birleşik Krallık", "Europe/London"],
};
const three = (v: unknown[]) => v;
export async function internet(url: string): Promise<string> {
  const u = new URL(url);
  if (u.hostname.startsWith("geocoding")) {
    const c = CITIES[key(u.searchParams.get("name") ?? "")];
    return JSON.stringify(c ? { results: [{ name: c[0], latitude: c[1], longitude: c[2], country: c[3], timezone: c[4] }] } : {});
  }
  if (u.hostname.includes("open-meteo")) {
    return JSON.stringify({
      current: { temperature_2m: 3.2, apparent_temperature: 0.4, weather_code: 3, wind_speed_10m: 14 },
      daily: { time: ["a", "b", "c"], weather_code: three([3, 61, 71]), temperature_2m_max: [5, 7, 1], temperature_2m_min: [0, 2, -3], precipitation_probability_max: [10, 90, 60], sunrise: ["2026-12-24T08:16", "2026-12-25T08:16", "2026-12-26T08:16"], sunset: ["2026-12-24T15:56", "2026-12-25T15:57", "2026-12-26T15:58"] },
    });
  }
  if (u.hostname.includes("frankfurter")) return JSON.stringify({ rates: { [u.searchParams.get("symbols")!]: { USD: 42, EUR: 50, GBP: 58, TRY: 0.02 }[u.searchParams.get("base")!] } });
  if (u.hostname.includes("wikipedia")) return wiki(u);
  if (/bbci|trthaber|dw\.com|news\.google|bing/.test(u.hostname)) return `<rss><item><title>Uzay istasyonuna yeni ekip ulaştı</title><link>https://ornek.com/1</link></item><item><title>Kış turnuvası başladı</title><link>https://ornek.com/2</link></item></rss>`;
  throw new Error("internet yok");
}

/** "İyi" ile /iyi/ eşleşsin: JavaScript büyük İ'yi küçük i saymaz. */
const has = (re: RegExp, text: string) => re.test(text) || re.test(text.toLocaleLowerCase("tr"));

/** Anlaşılmayınca verilen genel cevap ve "Şunu mu demek istediniz" doğru sayılmaz. */
export const LOST = /henüz bilmiyorum|Şunu mu demek istediniz|Bunun cevabını bilmiyorum|Bunu anlayamadım|derken ne istediğinizi/;

export interface Sonuc {
  ok: boolean;
  why: string;
  reply: string;
  acts: string;
}

/** Sözler sırayla söylenince olanlar */
export interface Olan {
  /** Son cevap */
  reply: string;
  acts: string;
  clock: string;
  memory: string;
  /** Yazım düzeltilince ne anlaşıldığı */
  info: string[];
}

export async function soyle(say: string[], lang: Lang = "tr", get = internet): Promise<Olan> {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  const random = vi.spyOn(Math, "random").mockReturnValue(0.01);
  try {
    const data = new Map<string, string>();
    const store = new Store("desktop", { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) });
    store.patchSettings({ lang, speakReplies: false, wakeWord: false, about: ABOUT });
    store.setPlace({ name: "Berlin", region: "Almanya", lat: 52.5, lon: 13.4 });
    store.state.routines = [
      { id: "oyun", name: "Oyun modu", phrases: ["oyun zamanı"], steps: [{ action: "say", value: "Oyun modu etkin." }, { action: "volume", value: "60" }, { action: "open_app", value: "Steam" }] },
      { id: "ders", name: "Ders modu", phrases: [], steps: [{ action: "say", value: "Ders modu hazır." }, { action: "volume", value: "15" }] },
    ];
    let acts: string[] = [];
    let said: string[] = [];
    let info: string[] = [];
    const nothing = () => {};
    const ui = { phase: nothing, user: nothing, delta: nothing, done: (r: { text: string } | null) => r && said.push(r.text), info: (t: string) => info.push(t), error: (t: string) => said.push(`HATA ${t}`), confirm: async () => true } as unknown as AssistantUi;
    const platform = {
      kind: "desktop",
      show: async () => {},
      hasKey: async () => null,
      appNames: async () => APPS,
      displays: async () => [{ id: "a", label: "", primary: true, x: 0, y: 0, width: 1536, height: 864 }],
      act: async (a: DeviceAction) => {
        if (a.type !== "snapshot" && a.type !== "device_state") acts.push(a.type === "open_app" || a.type === "close_app" ? `${a.type}:${a.name}${"url" in a && a.url ? `>${a.url}` : ""}` : a.type === "open_url" ? `open_url:${decodeURIComponent(a.url)}` : a.type === "status" ? "status" : `${a.type}:${"value" in a ? a.value : ""}`);
        return { ok: true, message: a.type === "volume" ? `Ses düzeyi ${a.value}` : a.type === "snapshot" ? "" : a.type === "status" ? "Pil yüzde 80." : "Tamam" };
      },
      get,
    } as unknown as Platform;
    const jarvis = new Assistant(store, platform, ui);
    await jarvis.loadApps();
    const replies: string[] = [];
    for (const t of say) {
      acts = [];
      info = [];
      said = [];
      await jarvis.submit(t);
      replies.push(said.join(" "));
    }
    jarvis.interrupt();
    const reply = replies.at(-1)!;
    const did = acts.join(" ");
    const clock = store.state.timers.map((x) => new Date(x.at).toTimeString().slice(0, 5)).join(" ");
    store.setTimers([]);
    return { reply, acts: did, clock, memory: JSON.stringify(store.state.memory), info };
  } finally {
    random.mockRestore();
    vi.useRealTimers();
  }
}

export async function dene(s: Soz): Promise<Sonuc> {
  const { reply, acts: did, clock, memory } = await soyle(s.say);
    const why = !s.trap && LOST.test(reply)
      ? "anlamadı"
      : !has(s.want, reply)
        ? "yanlış cevap"
        : s.not && has(s.not, reply)
          ? "olmaması gereken söz"
          : !(s.acts ?? /^$/).test(did)
            ? "yanlış iş"
            : s.timers && !s.timers.test(clock)
              ? `sayaç: ${clock || "yok"}`
              : s.secret?.test(memory)
                ? "gizli bilgi kaydedildi"
                : "";
    return { ok: !why, why, reply, acts: did };
}
