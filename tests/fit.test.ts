import { afterEach, describe, expect, it } from "vitest";
import { compare, cpuScore, findGames, fitWish, gpuScore, parseWants, readGame, sayFit, shortName, type PcParts } from "../src/core/fit";
import { setLang } from "../src/i18n";

const GB = 1024 ** 3;
const LAPTOP: PcParts = { cpu: "AMD Ryzen 5 3500U with Radeon Vega Mobile Gfx  ", gpus: ["AMD Radeon(TM) Vega 8 Graphics"], memory: 12 * GB };
const STRONG: PcParts = { cpu: "13th Gen Intel(R) Core(TM) i7-13700K", gpus: ["Intel(R) UHD Graphics 770", "NVIDIA GeForce RTX 4070"], memory: 32 * GB };
/** Steam'in gerçek cevabının kısaltılmışı (Red Dead Redemption 2) */
const RDR = {
  minimum: '<strong>Minimum:</strong><br><ul class="bb_ul"><li>Requires a 64-bit processor and operating system<br></li><li><strong>OS:</strong> Windows 10 - 64-bit<br></li><li><strong>Processor:</strong> Intel® Core™ i5-2500K / AMD FX-6300<br></li><li><strong>Memory:</strong> 8 GB RAM<br></li><li><strong>Graphics:</strong> Nvidia GeForce GTX 770 2GB / AMD Radeon R9 280 3GB<br></li></ul>',
  recommended: "<strong>Recommended:</strong><br><ul><li><strong>Processor:</strong> Intel® Core™ i7-4770K / AMD Ryzen 5 1500X<br></li><li><strong>Memory:</strong> 12 GB RAM<br></li><li><strong>Graphics:</strong> Nvidia GeForce GTX 1060 6GB / AMD Radeon RX 480 4GB<br></li></ul>",
};
const steam = (items: object[], reqs: unknown = RDR, type = "game") => async (url: string) =>
  JSON.stringify(url.includes("storesearch") ? { items } : { [new URL(url).searchParams.get("appids")!]: { data: { type, name: "Red Dead Redemption 2", pc_requirements: reqs } } });

afterEach(() => setLang("tr"));

describe("parçaların gücü", () => {
  it("ekran kartlarını yazılışından tanır", () => {
    const of = (x: string) => gpuScore(x);
    expect(of("NVIDIA GeForce GTX 1060 6GB")).toBe(100);
    expect(of("GeForce RTX 2060 SUPER")).toBe(180);
    expect(of("NVIDIA GeForce RTX 4070 Ti SUPER")).toBe(440);
    expect(of("AMD Radeon(TM) Vega 8 Graphics")).toBe(20);
    expect(of("AMD Radeon RX Vega 56")).toBe(140);
    expect(of("Radeon RX 5700 XT")).toBe(195);
    expect(of("Intel(R) UHD Graphics 620")).toBe(8);
    expect(of("Intel HD 4000")).toBe(5);
    expect(of("Intel(R) Iris(R) Xe Graphics")).toBe(28);
    expect(of("AMD Radeon 780M Graphics")).toBe(62);
    expect(of("Intel Arc A770")).toBe(200);
    expect(of("NVIDIA GeForce RTX 3060 Laptop GPU")).toBeLessThan(175);
    expect(of("DirectX 11 compatible card with 1 GB")).toBeNull();
  });
  it("birkaç kart sayılınca en zayıfı yeter", () => {
    expect(gpuScore("GeForce GTX 1060 6GB or Radeon RX 580 8GB or Arc A380")).toBe(72);
    expect(gpuScore("NVIDIA 9800 GT 1GB / AMD HD 4870 1GB (DX 10, 10.1, 11)")).toBe(16);
  });
  it("işlemcileri kuşağına ve sınıfına göre sıralar", () => {
    const order = ["Intel Core 2 Quad CPU Q6600", "Intel Core i3-540", "Intel® Core™ i5-2500K", "Core i7-6700", "Ryzen 5 3600", "Core i7-12700", "Ryzen 7 7800X3D"].map((x) => cpuScore(x)!);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(cpuScore("AMD Ryzen 5 3500U")!).toBeLessThan(cpuScore("Ryzen 5 1600")!);
    expect(cpuScore("Intel(R) Core(TM) i5-1035G1 CPU @ 1.00GHz")!).toBeLessThan(cpuScore("i5-10400")!);
    expect(cpuScore("4 hardware CPU threads - Intel® Core™ i5 750 or higher")).toBe(75);
    expect(cpuScore("Any dual core")).toBeNull();
  });
});

describe("Steam gereksinimleri", () => {
  it("üç satırı düz metin olarak alır", () => {
    const min = parseWants(RDR.minimum)!;
    expect(min.cpu.text).toBe("Intel Core i5-2500K / AMD FX-6300");
    expect(min.gpu.text).toBe("Nvidia GeForce GTX 770 2GB / AMD Radeon R9 280 3GB");
    expect(min.memory).toBe(8);
    expect(parseWants("<li><strong>Memory:</strong> 512 MB RAM</li>")!.memory).toBe(0.5);
    expect(parseWants([])).toBeNull();
    expect(parseWants("<p>yok</p>")).toBeNull();
  });
  it("oyunu bulur; müziği ve ek paketi öne almaz", async () => {
    const get = steam([{ type: "app", id: 2, name: "Elden Ring Soundtrack" }, { type: "app", id: 3, name: "ELDEN RING NIGHTREIGN" }, { type: "app", id: 1, name: "ELDEN RING" }, { type: "app", id: "x", name: "Bozuk" }]);
    expect(await findGames("elden ring", get)).toEqual([{ id: 1, name: "ELDEN RING" }, { id: 3, name: "ELDEN RING NIGHTREIGN" }]);
  });
  it("kısaltmayı açar, Steam'de olmayanı kendi listesinden bilir", async () => {
    let asked = "";
    const hits = await findGames("gta 5", async (url) => ((asked = new URL(url).searchParams.get("term")!), JSON.stringify({ items: [{ type: "app", id: 3240220, name: "Grand Theft Auto V Enhanced" }] })));
    expect(asked).toBe("Grand Theft Auto V");
    expect(hits.map((x) => x.id)).toEqual([271590, 3240220]);
    const offline = async () => { throw new Error("yok"); };
    for (const name of ["Fortnite", "valorant", "LoL", "Minecraft"]) expect(await readGame((await findGames(name, offline))[0]!, offline)).toMatchObject({ min: { gpu: { score: expect.any(Number) }, cpu: { score: expect.any(Number) } } });
  });
  it("gereksinim yazılmamışsa boş döner", async () => {
    expect(await readGame({ id: 5, name: "x" }, steam([], []))).toBeNull();
  });
});

describe("karşılaştırma", () => {
  const rdr = () => readGame({ id: 1174180, name: "RDR 2" }, steam([]));
  it("zayıf laptopta neyin yetmediğini söyler", async () => {
    const fit = compare((await rdr())!, LAPTOP);
    expect(fit.level).toBe("low");
    expect(fit.gauges.map((g) => g.level)).toEqual(["low", "ok", "great"]);
    expect(fit.gauges[0]!.mine).toBe("AMD Radeon Vega 8 Graphics");
    expect(sayFit(fit)).toBe("Red Dead Redemption 2 bu bilgisayarda zorlanır. Yetmeyen: Ekran kartı.");
    expect(fit.frames![0]).toBeLessThan(30);
  });
  it("güçlü bilgisayarda rahattır ve iki karttan güçlüsünü sayar", async () => {
    const fit = compare((await rdr())!, STRONG);
    expect(fit.level).toBe("great");
    expect(fit.gauges[0]!.mine).toBe("NVIDIA GeForce RTX 4070");
    expect(fit.frames![0]).toBeGreaterThan(fit.frames![2]);
  });
  it("tanımadığı kartta çalışır demez", async () => {
    const fit = compare((await rdr())!, { ...STRONG, gpus: ["Bilinmeyen Kart"] });
    expect(fit.level).toBe("unknown");
    expect(fit.frames).toBeUndefined();
    setLang("en");
    expect(sayFit(fit)).toContain("not sure");
  });
  it("parça adını sadeleştirir", () => {
    expect(shortName(LAPTOP.cpu)).toBe("AMD Ryzen 5 3500U");
    expect(shortName("Intel(R) Core(TM) i5-1035G1 CPU @ 1.00GHz")).toBe("Intel Core i5-1035G1");
  });
});

describe("söz", () => {
  it.each([
    ["GTA V bende çalışır mı?", "gta v"], ["Peki Elden Ring bu bilgisayarda çalışır mı", "elden ring"], ["Bilgisayarım Cyberpunk'ı kaldırır mı?", "cyberpunk"],
    ["Bu bilgisayar Red Dead Redemption 2'yi açar mı", "red dead redemption 2"], ["Fortnite oyunu bilgisayarımda rahat çalışır mı", "fortnite"], ["Bu oyun bende çalışır mı", ""],
  ])("%s", (said, name) => expect(fitWish(said, "tr")).toBe(name));
  it.each(["Mikrofon bende çalışır mı", "Yarın hava nasıl", "GTA V'yi aç", "Bilgisayarım neden kasıyor", "Bilgisayarı kapatır mısın", "Oyun modunu aç"])("ilgisiz: %s", (said) => expect(fitWish(said, "tr")).toBeNull());
  it("Almanca ve İngilizce", () => {
    expect(fitWish("Läuft GTA V auf meinem PC?", "de")).toBe("gta v");
    expect(fitWish("Schafft mein PC Elden Ring?", "de")).toBe("elden ring");
    expect(fitWish("Can I run Fortnite?", "en")).toBe("fortnite");
    expect(fitWish("Will Minecraft run on my computer?", "en")).toBe("minecraft");
  });
});
