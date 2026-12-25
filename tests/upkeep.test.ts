import { describe, expect, it } from "vitest";
import { runLocal, understands } from "../src/core/local";
import { initialState, Store } from "../src/core/store";
import { newTalk } from "../src/core/talk";
import { runTool, type ToolContext } from "../src/core/tools";
import { bytes, findStartup, upkeepWish, type Startup } from "../src/core/upkeep";

const GB = 1024 ** 3;
const STARTUP: Startup[] = [
  { id: "run|Discord", name: "Discord", on: true, locked: false },
  { id: "run|Steam", name: "Steam", on: false, locked: false },
  { id: "run|Realtek", name: "Realtek HD Audio", on: true, locked: true },
];
function setup(yes = true) {
  const store = new Store("desktop", { getItem: () => null, setItem: () => {} });
  store.state = initialState("desktop");
  const did: string[] = [], asked: string[] = [];
  const tools: ToolContext = {
    store, say: () => {}, sleep: async () => {}, get: async () => Promise.reject(new Error("yok")),
    act: async (a) => (did.push(a.type), { ok: true, message: "" }), confirm: async (q) => (asked.push(q), yes),
    upkeep: {
      programs: async () => [{ name: "Büyük Oyun", size: 80 * GB }, { name: "Blender", size: 1.2 * GB }],
      memory: async () => [{ name: "Google Chrome", size: 2.5 * GB }],
      startup: async () => STARTUP,
      setStartup: async (id, on) => (did.push(`${id} ${on}`), true),
      temp: async () => ({ size: 3.2 * GB, count: 1240 }),
      cleanTemp: async () => (did.push("temizle"), { size: 3 * GB, count: 1200 }),
      bin: async () => ({ size: 0.5 * GB, count: 12 }),
      emptyBin: async () => (did.push("kutu"), true),
      open: async (p) => void did.push(`ayar ${p}`),
    },
  };
  const ctx = { tools, apps: ["Google Chrome", "Discord", "Steam"], alone: true, talk: newTalk() };
  return { did, asked, tools, ctx, say: (text: string) => runLocal(text, ctx) };
}

describe("bilgisayar bakımı sözleri", () => {
  it.each([
    ["çok yer kaplayan programlar", "programs"], ["en çok yer kaplayan programlar neler", "programs"], ["hangi programlar çok yer kaplıyor", "programs"], ["en büyük oyunlar", "programs"],
    ["en çok ram kullanan programlar", "memory"], ["bilgisayarımı ne yavaşlatıyor", "memory"], ["hangi uygulama çok ram yiyor", "memory"],
    ["başlangıçta neler açılıyor", "startup"], ["bilgisayar açılınca hangi programlar çalışıyor", "startup"], ["başlangıç programları", "startup"],
    ["geçici dosyalar", "temp"], ["geçici dosyalar ne kadar yer kaplıyor", "temp"], ["geçici dosyaları temizle", "cleanTemp"], ["gereksiz dosyaları siler misin", "cleanTemp"],
    ["çöp kutusunu boşalt", "emptyBin"], ["geri dönüşüm kutusunda ne var", "bin"], ["bilgisayar bakımı yap", "all"], ["bilgisayarımı temizle", "all"], ["yer aç", "all"],
    ["yüklü uygulamaları aç", "openApps"], ["başlangıç ayarlarını aç", "openStartup"], ["discord'u başlangıçtan kaldır", "startupOff"], ["steam başlangıçta açılsın", "startupOn"],
  ])("%s", (text, ask) => expect(upkeepWish(text)?.ask).toBe(ask));
  it.each(["discord'u aç", "ekranı temizle", "sohbeti temizle", "hafızanı sil", "programları göster", "dosyalarımı aç", "ders modunu başlat"])("bakım değil: %s", (t) => expect(upkeepWish(t)).toBeNull());
  it("boyutlar", () => expect([bytes(80 * GB), bytes(1.2 * GB), bytes(300 * 1024 ** 2)]).toEqual(["80 GB", "1,2 GB", "300 MB"]));
  it("ekli ad bulunur", () => {
    expect(findStartup(STARTUP, "discord")?.id).toBe("run|Discord");
    expect(findStartup(STARTUP, "realtek")?.id).toBe("run|Realtek");
    expect(findStartup(STARTUP, "spotify")).toBeUndefined();
  });
});

describe("önce sorar", () => {
  it("geçici dosyalar: ne kadar yer açılacağı soruda yazar; hayır denirse silinmez", async () => {
    const no = setup(false);
    expect(await no.say("geçici dosyaları temizle")).toMatch(/silmedim/);
    expect(no.asked[0]).toMatch(/3,2 GB yer açılır \(1\.240 öge\)/);
    expect(no.did).toEqual([]);
    const yes = setup();
    expect(await yes.say("geçici dosyaları temizle")).toBe("3 GB yer açtım. Kullanımda olan 40 ögeye dokunmadım, efendim.");
  });
  it("sormak ve bakmak hiçbir şeyi değiştirmez", async () => {
    const x = setup();
    for (const t of ["geçici dosyalar", "çok yer kaplayan programlar", "başlangıçta neler açılıyor", "bilgisayar bakımı yap", "çöp kutusunda ne var", "bilgisayarı ne yavaşlatıyor"]) expect(await x.say(t)).toBeTruthy();
    expect(x.did).toEqual([]);
    expect(x.asked).toEqual([]);
  });
  it("çöp kutusu ve başlangıç", async () => {
    const no = setup(false);
    await no.say("çöp kutusunu boşalt");
    await no.say("discord'u başlangıçtan kaldır");
    expect(no.asked).toHaveLength(2);
    expect(no.did).toEqual([]);
    const x = setup();
    expect(await x.say("discord başlangıçta açılmasın")).toMatch(/Discord artık başlangıçta açılmayacak/);
    expect(x.did).toEqual(["run|Discord false"]);
    expect(await x.say("realtek'i başlangıçtan kaldır")).toMatch(/Windows ayarlarından/);
    expect(x.did).toHaveLength(1);
  });
  it("Claude'un aracı da sorar", async () => {
    const no = setup(false);
    await runTool("pc_upkeep", { action: "cleanTemp", name: "" }, no.tools);
    expect(no.asked).toHaveLength(1);
    expect(no.did).toEqual([]);
  });
  it("anlaşılıp anlaşılmadığına bakılırken bir şey yapılmaz", async () => {
    const x = setup();
    expect(await understands("geçici dosyaları temizle", x.ctx)).toBe(true);
    expect(x.did).toEqual([]);
    expect(x.asked).toEqual([]);
  });
});

describe("README'deki bakım örnekleri", () => {
  it.each([["Bilgisayarım neden yavaş?", "memory"], ["En çok yer kaplayanlar neler?", "programs"], ["Geçici dosyaları temizle", "cleanTemp"], ["Başlangıçta neler açılıyor?", "startup"], ["en çok bellek kullananlar", "memory"]])("%s", (said, ask) => expect(upkeepWish(said)).toEqual({ ask }));
});
