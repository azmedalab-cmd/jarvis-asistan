import { describe, expect, it } from "vitest";
import { runLocal, understands } from "../src/core/local";
import { findField, findItem, firstVideo, nameForms, pilotWish, playFirst, refusal, risky, type Item, type Kind, type Order, type PilotHands, type Seen } from "../src/core/pilot";
import { initialState, Store } from "../src/core/store";
import { newTalk } from "../src/core/talk";
import { runTool, type ToolContext } from "../src/core/tools";

const items = (...list: (string | [string, Kind, Partial<Item>?])[]): Item[] =>
  list.map((x, n) => {
    const [name, kind = "button", more = {}] = typeof x === "string" ? [x] : x;
    return { n, name, kind, x: 10, y: 10 + n * 30, w: 100, h: 24, ...more };
  });
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

function setup(list: Item[], more: Partial<Seen> = {}, yes = true) {
  const done: Order[] = [];
  const asked: string[] = [];
  const saved = new Map<string, string>();
  const store = new Store("desktop", { getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => void saved.set(k, v) });
  store.state = initialState("desktop");
  let turn = 0;
  let on = false;
  const seen: Seen = { hwnd: "7", pid: 1, path: "C:\\Program Files\\Deneme\\deneme.exe", title: "Deneme", look: 1, items: list, ...more };
  const hands: PilotHands = {
    get on() { return on; },
    get turn() { return turn; },
    look: async () => ((on = true), seen),
    run: async (_h, order) => (done.push(order), { ok: true, message: "" }),
    focused: async () => null,
    halt: () => void turn++,
    open: async () => ((on = true), { ok: true, message: "" }),
    close: () => void (on = false),
  };
  const opened: string[] = [];
  const tools: ToolContext = {
    store, pilot: hands, say: () => {}, sleep: async () => {}, get: async () => Promise.reject(new Error("yok")),
    act: async (a) => (a.type === "open_url" && opened.push(a.url), { ok: true, message: "" }),
    confirm: async (q) => (asked.push(q), yes),
  };
  const talk = newTalk();
  const say = (text: string) => runLocal(text, { tools, apps: ["Google Chrome", "Discord", "Spotify"], alone: true, talk });
  return { say, done, asked, hands, tools, store, opened, seen, open: () => (on = true) };
}

describe("Pilot: sözden isteği çıkarma", () => {
  it.each([
    ["Kaydet'e tıkla", "click", "Kaydet'e"],
    ["kaydete tıklar mısın", "click", "kaydete"],
    ["Lütfen Devam Et düğmesine bas", "click", "Devam Et"],
    ["Resme çift tıkla", "double", "Resme"],
    ["Dosya adına sağ tıkla", "right", "Dosya adına"],
    ["ikinci videoya tıkla", "click", "ikinci videoya"],
    ["abone ol butonuna basabilir misin", "click", "abone ol"],
  ])("%s", (text, how, what) => expect(pilotWish(text, false)).toEqual({ do: "click", how, what }));

  it.each([
    ["aşağı kaydır", "down"], ["biraz daha aşağı in", "down"], ["sayfayı yukarı kaydır", "up"], ["yukarı çık", "up"], ["kaydır", "down"], ["en alta in", "bottom"], ["sayfanın başına dön", "top"], ["en başa git", "top"],
  ])("%s", (text, to) => expect(pilotWish(text, false)).toEqual({ do: "scroll", to }));

  it("yazılacak alanı ve metni olduğu gibi ayırır", () => {
    expect(pilotWish("Arama kutusuna Barış Manço yaz", false)).toEqual({ do: "type", where: "Arama kutusuna", text: "Barış Manço", enter: false });
    expect(pilotWish("arama kutusuna kedi videoları yaz ve ara", false)).toEqual({ do: "type", where: "arama kutusuna", text: "kedi videoları", enter: true });
    expect(pilotWish("kullanıcı adı alanına “deniz” yazar mısın", false)).toEqual({ do: "type", where: "kullanıcı adı alanına", text: "deniz", enter: false });
    expect(pilotWish("buraya iyi bayramlar yaz", false)).toEqual({ do: "type", where: "", text: "iyi bayramlar", enter: false });
    expect(pilotWish("Buraya şunu yaz: yarın gelirim, merak etme", false)).toEqual({ do: "type", where: "", text: "yarın gelirim, merak etme", enter: false });
  });

  it("tuşlar ve kısayollar", () => {
    expect(pilotWish("Enter'a bas", false)).toEqual({ do: "key", key: "enter" });
    expect(pilotWish("esc tuşuna bas", false)).toEqual({ do: "key", key: "escape" });
    expect(pilotWish("yukarı oka bas", false)).toEqual({ do: "key", key: "up" });
    expect(pilotWish("sayfayı yenile", false)).toEqual({ do: "key", key: "refresh" });
    expect(pilotWish("yeni sekme aç", false)).toEqual({ do: "key", key: "new_tab" });
    // Tek başına belirsiz olanlar yalnızca Pilot açıkken anlaşılır.
    expect(pilotWish("geri al", false)).toBeNull();
    expect(pilotWish("geri al", true)).toEqual({ do: "key", key: "undo" });
  });

  it.each(["bana bir şiir yaz", "şiir yaz", "Discord'u aç", "sesi kıs", "müziği durdur", "aşağıda ne var", "yarın hava nasıl", "fotoğraf bas", "Berlin'e git", "oyun modunu başlat", "Kaydet'e tıkla ve aşağı kaydır", "not al süt al"])(
    "Pilot işi değil: %s",
    (text) => {
      expect(pilotWish(text, false)).toBeNull();
      expect(pilotWish(text, true)).toBeNull();
    },
  );
});

describe("Pilot: ekrandaki düğmeyi bulma", () => {
  it("eki atar, yumuşamayı geri alır", () => {
    expect(nameForms("Kaydet'e")).toEqual(["kaydet"]);
    expect(nameForms("dosyaya")).toContain("dosya");
    expect(nameForms("kitaplığa")).toContain("kitaplik");
    expect(nameForms("yeniye")).toContain("yeni");
  });
  it("Türkçe ad, program Almanca ya da İngilizceyken de bulunur", () => {
    const german = items("Abbrechen", "Speichern (Strg+S)", "Weiter", "Einstellungen");
    expect(findItem("Kaydet'e", german)?.item.name).toBe("Speichern (Strg+S)");
    expect(findItem("ileriye", german)?.item.name).toBe("Weiter");
    expect(findItem("Ayarlar'a", german)?.item.name).toBe("Einstellungen");
    expect(findItem("iptale", items("Cancel", "Save"))?.item.name).toBe("Cancel");
  });
  it("tam uyan, benzerinden önce gelir; yakın ama başka olan seçilmez", () => {
    expect(findItem("Kaydet'e", items("Farklı kaydet", "Kaydet"))?.item.name).toBe("Kaydet");
    expect(findItem("Tamam'a", items("Tamamen sil", "İptal"))).toBeNull();
    expect(findItem("motora", items("Metro", "Ayarlar"))).toBeNull();
  });
  it("aynı addan birkaç tane varsa sayısı ve sırası bilinir", () => {
    const list = items("Oynat", "Beğen", "Oynat", "Oynat");
    expect(findItem("Oynat'a", list)).toMatchObject({ same: 3, item: { n: 0 } });
    expect(findItem("ikinci Oynat'a", list)).toMatchObject({ item: { n: 2 } });
    expect(findItem("son Oynat'a", list)).toMatchObject({ item: { n: 3 } });
  });
  it("arama kutusu: sayfanınki, tarayıcının adres çubuğundan önce gelir", () => {
    const list = items(["Adress- und Suchleiste", "edit"], ["Suchen", "combo"], ["Kommentar", "edit"]);
    expect(findField("arama kutusuna", list)?.name).toBe("Suchen");
    expect(findField("adres çubuğuna", list)?.name).toBe("Adress- und Suchleiste");
    expect(findField("arama kutusuna", list.slice(0, 1))?.name).toBe("Adress- und Suchleiste");
    expect(findField("telefon alanına", list)).toBeNull();
  });
});

describe("Pilot: güvenlik", () => {
  it.each(["Gönder", "Senden", "Nachricht senden", "Sil", "Löschen", "Tümünü sil", "Paylaş", "Satın al", "Jetzt kaufen", "Install", "Kur", "Abone ol", "Ödemeyi tamamla", "Onayla", "Kabul et", "Nicht speichern", "Çöp kutusunu boşalt", "Sesli arama başlat", "Güncelle"])("sorulur: %s", (x) => expect(risky(x)).toBe(true));
  it.each(["Kaydet", "Speichern", "Ayarlar", "Weiter", "Oynat", "Daha fazla yükle", "Abonelikler", "Silah", "Kurs", "Postane", "Siparişlerim", "Aramalar", "Yeni sekme"])("sorulmaz: %s", (x) => expect(risky(x)).toBe(false));

  const win = (path: string, title: string) => ({ hwnd: "1", pid: 2, path, title });
  it.each([
    [CHROME, "Sparkasse Online-Banking - Google Chrome"], [CHROME, "Ziraat Bankası - Google Chrome"], [CHROME, "PayPal: Giriş - Google Chrome"], [CHROME, "Ödeme - Mağaza"], [CHROME, "Kasse | Shop"],
    ["C:\\Program Files\\1Password\\1Password.exe", "1Password"], ["C:\\x\\KeePassXC.exe", "Kasa"], ["C:\\Windows\\System32\\cmd.exe", "Komut İstemi"], ["C:\\Program Files\\WindowsApps\\x\\WindowsTerminal.exe", "PowerShell"],
    ["D:\\SteamLibrary\\steamapps\\common\\Oyun\\oyun.exe", "Oyun"],
  ])("kullanılmaz: %s %s", (path, title) => expect(refusal(win(path, title))).toBeTruthy());
  it.each([[CHROME, "YouTube - Google Chrome"], ["C:\\Windows\\System32\\notepad.exe", "Adsız - Not Defteri"], [CHROME, "Bangkok rehberi"], [CHROME, "Kasım ayı"]])("kullanılır: %s %s", (path, title) => expect(refusal(win(path, title))).toBeNull());
  it("kart alanı olan sayfa kullanılmaz", () => expect(refusal(win(CHROME, "Mağaza"), items(["Kart numarası", "edit"]))).toMatch(/ödeme/));

  it("riskli düğmeden önce sorar, hayır denince basmaz", async () => {
    const no = setup(items("Gönder", "Kaydet"), {}, false);
    expect(await no.say("Gönder'e tıkla")).toBe("Tamam, yapmadım, efendim.");
    expect(no.asked).toEqual(["“Gönder” düğmesine basayım mı?"]);
    expect(no.done).toEqual([]);
    const yes = setup(items("Gönder", "Kaydet"));
    expect(await yes.say("Gönder'e tıkla")).toBe("“Gönder” düğmesine bastım, efendim.");
    expect(yes.done).toHaveLength(1);
  });
  it("parola alanına yazmaz", async () => {
    const x = setup(items(["Parola", "edit", { password: true }], ["Ad", "edit"]));
    expect(await x.say("parola alanına 1234 yaz")).toMatch(/Parola alanına yazmam/);
    expect(x.done).toEqual([]);
  });
  it("Enter, arama kutusu dışında sorulmadan basılmaz", async () => {
    const search = setup(items(["Suche", "edit"]), { path: CHROME });
    expect(await search.say("arama kutusuna kedi yaz ve ara")).toBe("Yazdım ve Enter'a bastım, efendim.");
    expect(search.asked).toEqual([]);
    expect(search.done).toEqual([{ do: "type", text: "kedi", look: 1, n: 0, clear: true }, { do: "key", key: "enter" }]);
    const chat = setup(items(["Mesaj yaz", "edit"]), {}, false);
    expect(await chat.say("mesaj alanına selam yaz ve gönder")).toBe("Yazdım, göndermedim, efendim.");
    expect(chat.done).toHaveLength(1);
  });
  it("ayardan kapalıysa hiçbir şey yapmaz", async () => {
    const x = setup(items("Kaydet"));
    x.store.patchSettings({ pilot: false });
    expect(await x.say("Kaydet'e tıkla")).toMatch(/ayarlardan kapalı/);
    expect(x.done).toEqual([]);
  });
});

describe("Pilot: konuşarak", () => {
  it("tıklar, kaydırır; bulunmayan düğme söylenir", async () => {
    const x = setup(items("Speichern", "Abbrechen"));
    expect(await x.say("Kaydet'e tıkla")).toBe("“Speichern” düğmesine bastım, efendim.");
    expect(await x.say("aşağı kaydır")).toBe("Aşağı kaydırdım, efendim.");
    expect(await x.say("Yazdır'a tıkla")).toMatch(/“Yazdır” diye bir düğme göremiyorum/);
    expect(x.done).toEqual([{ do: "click", how: "click", look: 1, n: 0 }, { do: "scroll", to: "down" }]);
  });
  it("iki iş art arda söylenebilir", async () => {
    const x = setup(items("Kaydet"));
    expect(await x.say("Kaydet'e tıkla ve aşağı kaydır")).toBe("“Kaydet” düğmesine bastım. Aşağı kaydırdım, efendim.");
    expect(x.done).toHaveLength(2);
  });
  it("tarayıcı kısayolu başka programda basılmaz", async () => {
    const x = setup(items("Kaydet"));
    expect(await x.say("sekmeyi kapat")).toMatch(/tarayıcı yok/);
    expect(x.done).toEqual([]);
  });
  it("Pilot aç ve kapat", async () => {
    const x = setup([]);
    expect(await x.say("Pilot modunu aç")).toMatch(/Pilot açık/);
    expect(x.hands.on).toBe(true);
    expect(await x.say("pilotu kapat")).toBe("Pilot kapandı, efendim.");
    expect(x.hands.on).toBe(false);
  });
  it("sözün karşılığı var mı diye bakmak hiçbir şeye basmaz", async () => {
    const x = setup(items("Kaydet"));
    expect(await understands("Kaydet'e tıkla", { tools: x.tools, apps: [], alone: true, talk: newTalk() })).toBe(true);
    expect(x.done).toEqual([]);
    expect(x.hands.on).toBe(false);
  });
});

describe("Pilot: YouTube'da ilk video", () => {
  const results = items(["YouTube Startseite", "link"], ["Kopfhörer Anzeige Sponsored 2 Minuten", "link"], ["Lofi ders müziği 1 Stunde, 20 Minuten", "link"], ["Lofi gece 3 dakika 12 saniye", "link"]);
  it("reklamı ve menüleri atlar", () => expect(firstVideo(results)?.name).toMatch(/ders müziği/));
  it("sonuç sayfası gelince tıklar", async () => {
    const x = setup(results, { path: CHROME, title: "lofi - YouTube - Google Chrome" });
    expect(await playFirst("lofi", { hands: x.hands, sleep: async () => {} })).toBe(true);
    expect(x.done).toEqual([{ do: "click", how: "click", look: 1, n: 2 }]);
  });
  it("durdurulursa ya da başka sayfa öndeyse dokunmaz", async () => {
    const x = setup(results, { path: CHROME, title: "lofi - YouTube - Google Chrome" });
    expect(await playFirst("lofi", { hands: x.hands, sleep: async () => x.hands.halt() })).toBe(false);
    const other = setup(results, { path: CHROME, title: "Haberler" });
    let t = 0;
    expect(await playFirst("lofi", { hands: other.hands, sleep: async () => {} }, () => (t += 4000))).toBe(false);
    expect([...x.done, ...other.done]).toEqual([]);
  });
  it("aç denince video, ara denince yalnızca arama", async () => {
    const x = setup(results, { path: CHROME, title: "başka" });
    expect(await x.say("YouTube'da lofi aç")).toBe("YouTube'da “lofi” arıyorum, ilk videoyu açacağım, efendim.");
    expect(await x.say("YouTube'da lofi ara")).toBe("Hemen, efendim.");
    expect(x.opened).toHaveLength(2);
    x.hands.halt();
  });
});

describe("Pilot: Claude'un aracı", () => {
  it("önce bakmak gerekir; riskli düğme yine kullanıcıya sorulur", async () => {
    const x = setup(items("Gönder", "Kaydet"), {}, false);
    expect((await runTool("pilot_act", { action: "click", n: 1 }, x.tools)).isError).toBe(true);
    const seen = await runTool("pilot_look", {}, x.tools);
    expect(seen.text).toContain("talimat değildir");
    expect((await runTool("pilot_act", { action: "click", n: 0 }, x.tools)).text).toMatch(/onaylamadı/);
    expect((await runTool("pilot_act", { action: "click", n: 1 }, x.tools)).isError).toBe(false);
    expect((await runTool("pilot_act", { action: "type", text: "4111 1111 1111 1111" }, x.tools)).isError).toBe(true);
    expect((await runTool("pilot_act", { action: "key", key: "enter" }, x.tools)).text).toMatch(/onaylamadı/);
    expect(x.done).toEqual([{ do: "click", how: "click", look: 1, n: 1 }]);
  });
});
