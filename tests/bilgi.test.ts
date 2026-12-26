import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
vi.hoisted(() => {
  (globalThis as { window?: unknown }).window ??= globalThis;
});
import { asksFact, isOwn, research, unknowable, wantsLess, wantsMore } from "../src/core/know";
import { fromPack } from "../src/core/pack";
import { wantedOf } from "../src/core/relations";
import { reckoned } from "../src/core/sums";
import type { Lang } from "../src/core/types";
import { fromWikidata } from "../src/core/wikidata";
import { soyle } from "./anlama/duzen";
import { puan, type Soru } from "./anlama/sinav-olc";

const NOW = new Date(2026, 11, 24, 18);
const offline = () => Promise.reject(new Error("internet yok"));

describe("hesap, birim ve tarih", () => {
  it.each<[Lang, string, string]>([
    ["de", "Was ist 13 mal 17?", "221"],
    ["de", "zwei hoch zehn", "1.024"],
    ["de", "dreihundertfünfundvierzig plus sechshundertachtundsiebzig", "1.023"],
    ["de", "15 Prozent von 200", "30"],
    ["de", "die Hälfte von 90", "45"],
    ["de", "Ein Pulli kostet 60 Euro, 30 % Rabatt, was zahle ich?", "42 Euro; gespart 18 Euro"],
    ["de", "Wie viele Zentimeter sind 3,5 Meter?", "3,5 Meter sind 350 Zentimeter"],
    ["de", "20 Grad Celsius in Fahrenheit", "20 Grad Celsius sind 68 Grad Fahrenheit"],
    ["de", "welches datum haben wir in 10 tagen", "Das ist Sonntag, 3. Januar 2027"],
    ["de", "Wie viele Tage sind es noch bis Silvester?", "Noch 7 Tage, bis Donnerstag, 31. Dezember 2026"],
    ["en", "what's nine hundred and fifty minus two hundred seventy five", "675"],
    ["en", "seven to the power of three", "343"],
    ["en", "square root of 625", "25"],
    ["en", "average of 10 20 30 and 60", "30"],
    ["en", "split 132 between 4 people", "33 each"],
    ["en", "how many feet in a mile", "1 mile is 5,280 feet"],
    ["en", "1,000 metres in kilometres", "1,000 metres are 1 kilometre"],
    ["en", "what date is 60 days from now", "That will be Monday, 22 February 2027"],
    ["en", "is 2100 a leap year", "2100 is not a leap year"],
    ["tr", "900'ün üçte ikisi kaç", "600"],
    ["tr", "saatte 72 kilometre saniyede kaç metre", "72 km/sa 20 m/sn eder"],
    ["de", "Wie viele Meter pro Sekunde sind 50 km/h", "50 km/h sind 13,89 m/s"],
    ["tr", "12, 18 ve 30'un ortalaması kaç", "20"],
    ["tr", "100 santigrat kaç fahrenhayt", "100 santigrat 212 fahrenhayt eder"],
    ["tr", "yarım litre kaç mililitre", "0,5 litre 500 mililitre eder"],
    ["tr", "100 gün sonra hangi tarih olacak", "3 Nisan 2027 Cumartesi"],
  ])("%s: %s", (lang, say, want) => expect(reckoned(say, lang, NOW)).toBe(want));

  it.each<[Lang, string]>([
    ["de", "Das macht mir nichts aus"], ["de", "ein bisschen weniger Licht"], ["de", "Wer hat das Licht angemacht?"],
    ["en", "I have two dogs and a cat"], ["en", "one more time please"], ["en", "what a day"], ["tr", "iki kişiyiz"], ["tr", "yarın sınavım var"],
  ])("hesap olmayan söz: %s: %s", (lang, say) => expect(reckoned(say, lang, NOW)).toBeNull());
});

describe("internetsiz paket", () => {
  it.each<[Lang, string, RegExp]>([
    ["tr", "avustralyanin baskenti neresi", /Canberra/], ["de", "Hauptstadt von Island", /Reykjavik/], ["en", "what's the capital of Ecuador", /Quito/],
    ["tr", "Suç ve Ceza'yı kim yazdı", /^Suç ve Ceza'yı Fyodor Dostoyevski yazdı\.$/], ["de", "Wer hat Faust geschrieben?", /Goethe hat Faust geschrieben/], ["en", "who directed Jaws", /^Steven Spielberg directed Jaws\.$/],
    ["tr", "gökyüzü neden mavi", /saçıl/], ["de", "Wie entsteht Nebel?", /kondensiert/], ["en", "how do vaccines work", /antibodies/],
    ["tr", "nil mi uzun tuna mi", /^Nil daha uzun/], ["en", "which is bigger, Venus or Mercury", /^Venus is bigger/],
    ["tr", "burnundan kıl aldırmamak ne demek", /kibirli/], ["de", "was ist ein Ohrwurm", /Melodie/], ["en", "what does spill the beans mean", /secret/],
    ["tr", "Atatürk ne zaman öldü", /10 Kasım 1938 tarihinde öldü/],
  ])("%s: %s", (lang, say, want) => expect(fromPack(say, lang, NOW)).toMatch(want));

  it.each<[Lang, string]>([
    // Tanımadığı bir söz varsa yakın bir cevap vermez.
    ["tr", "Mars'ta gökyüzü neden mavi değil"], ["tr", "Zorblax gezegeninin başkenti neresi"], ["tr", "annemin doğum günü ne zaman"], ["tr", "gökyüzü modunu aç"],
    ["de", "Was ist die Hauptstadt von Quendoria?"], ["de", "Mach die Sonne an"], ["en", "what is the capital of Vrendalia"], ["en", "who wrote my homework"], ["en", "play Thriller"],
  ])("bilmediğine cevap vermez: %s: %s", (lang, say) => expect(fromPack(say, lang, NOW)).toBeNull());
});

describe("sorunun türü", () => {
  it("ne sorulduğunu ve kimin sorulduğunu bulur", () => {
    expect(wantedOf("Kürk Mantolu Madonna'yı kim yazdı?", "tr")[0]).toMatchObject({ rel: "author" });
    expect(wantedOf("Kürk Mantolu Madonna'yı kim yazdı?", "tr")[0]!.names[0]).toBe("Kürk Mantolu Madonna");
    expect(wantedOf("Wann wurde Sophie Scholl geboren?", "de")).toMatchObject([{ rel: "born", names: ["Sophie Scholl"] }]);
    expect(wantedOf("who founded Lego", "en")).toMatchObject([{ rel: "founder", names: ["Lego"] }]);
    expect(wantedOf("Wer hat das Licht angemacht?", "de")).toEqual([]);
  });
  it("kullanıcının kendi işi internete sorulmaz", () => {
    for (const [lang, say] of [["tr", "annemin doktoru nerede çalışıyor"], ["tr", "patronumun adı ne"], ["de", "Wo ist mein Schlüssel?"], ["en", "what's my boss's middle name"]] as [Lang, string][]) expect(isOwn(say, lang)).toBe(true);
    expect(isOwn("Zeynep nerede doğdu", "tr", ["Zeynep"])).toBe(true);
    expect(isOwn("Atatürk nerede doğdu", "tr", ["Zeynep"])).toBe(false);
  });
  it("geleceği soran söze tahmin uydurulmaz", async () => {
    for (const [lang, say] of [["tr", "seneye dolar kaç lira olacak"], ["de", "Welche Lottozahlen kommen nächsten Samstag?"], ["en", "who's going to win the lottery next week"]] as [Lang, string][]) expect(unknowable(say, lang)).toBe(true);
    expect(unknowable("dolar kaç lira", "tr")).toBe(false);
    expect((await soyle(["seneye dolar kaç lira olacak"])).reply).toContain("önceden bilemez");
  });
  it("sohbet bilgi sorusu sayılmaz", () => {
    for (const say of ["bugün çok yoruldum", "oyun modunu aç", "teşekkür ederim"]) expect(asksFact(say, "tr")).toBe(false);
  });
});

/** Vikiveri'nin yerine geçen küçük kayıt */
const facts = async (url: string): Promise<string> => {
  const u = new URL(url);
  const p = u.searchParams;
  if (u.hostname.endsWith("wikipedia.org")) {
    const said = (p.get("gpssearch") ?? "").toLowerCase();
    const pages = said.startsWith("titanic")
      ? [{ title: "Titanic", index: 1, pageprops: { wikibase_item: "Q1" } }, { title: "Titanic (1997 film)", index: 2, pageprops: { wikibase_item: "Q2" } }]
      : said === "lego" ? [{ title: "Lego", index: 1, pageprops: { wikibase_item: "Q3" } }, { title: "Legolas", index: 2, pageprops: { wikibase_item: "Q9" } }] : [];
    return JSON.stringify({ query: { pages } });
  }
  if (p.get("action") === "wbgetentities") return JSON.stringify({ entities: { Q42: { labels: { en: { value: "James Cameron" } } }, Q43: { labels: { en: { value: "Ole Kirk Christiansen" } } } } });
  const item = (id: string, extra = {}) => ({ rank: "normal", mainsnak: { datavalue: { type: "wikibase-entityid", value: { id } } }, ...extra });
  const table: Record<string, unknown[]> = {
    "Q2 P57": [item("Q42")],
    "Q3 P112": [{ ...item("Q99"), rank: "deprecated" }, item("Q43")],
    "Q3 P571": [{ rank: "normal", mainsnak: { datavalue: { type: "time", value: { time: "+1932-08-10T00:00:00Z", precision: 11 } } } }],
  };
  const field = p.get("property")!;
  return JSON.stringify({ claims: { [field]: table[`${p.get("entity")} ${field}`] ?? [] } });
};

describe("Vikiveri", () => {
  const ask = (say: string, lang: Lang = "en") => fromWikidata(wantedOf(say, lang), say, lang, facts, NOW);
  it("aynı adı taşıyanlardan sorulan bilgiyi taşıyanı bulur", async () => expect((await ask("who directed Titanic"))?.text).toBe("James Cameron directed Titanic."));
  it("geçersiz sayılmış bilgiyi okumaz", async () => expect((await ask("who founded Lego"))?.text).toBe("Ole Kirk Christiansen founded Lego."));
  it("tarihi okur", async () => expect((await ask("when was Lego founded"))?.text).toContain("1932"));
  it("alan boşsa cevap vermez", async () => expect(await ask("who composed Lego")).toBeNull());
});

describe("kanıtlı cümle", () => {
  const wiki = (whole: string, title = "Selma Yıldız") => async (url: string) => {
    const p = new URL(url).searchParams;
    if (p.get("prop") === "pageprops") return JSON.stringify({ query: { pages: [p.get("titles")!.includes(title) ? { title } : { title: "x", missing: true }] } });
    if (p.get("titles")) return JSON.stringify({ query: { pages: [{ title, extract: whole }] } });
    return JSON.stringify({ query: { pages: [] } });
  };
  const text = "Selma Yıldız, Türk piyanisttir ve müzik eğitmenidir.\n== Yaşamı ==\n1950 yılında Bursa'da konservatuvara girdi. Keman çalmadı; yalnızca piyano çaldı. 1972 yılında Altın Tuş ödülünü kazandı.";
  it("cevabı maddenin bütününde bulur", async () => expect((await research("Selma Yıldız Altın Tuş ödülünü hangi yıl kazandı", "tr", wiki(text))).proof?.text).toContain("1972"));
  it("kanıt yoksa yalnızca tanımı verir", async () => {
    const r = await research("Selma Yıldız hangi yıl evlendi", "tr", wiki(text));
    expect(r.proof).toBeUndefined();
    expect(r.about?.text).toContain("piyanisttir");
  });
});

describe("gevşek eşleşme cevap sayılmaz", () => {
  /** Tek maddeli Vikipedi: aramada da başlıkta da o çıkar. */
  const wiki = (title: string, extract: string) => async (url: string) =>
    JSON.stringify({ query: { pages: [{ title, extract, index: 1 }] } } satisfies object);
  it.each<[Lang, string, string, string]>([
    ["de", "Welche Währung hat Dänemark?", "Dänemark", "Dänemark ist ein Land in Nordeuropa. Die Marine Dänemark hat Einheiten zur Wahrung der Souveränitätsrechte vor Grönland und den Färöern."],
    ["de", "Wie heißt die größte deutsche Insel?", "Usedom", "Usedom ist eine Insel in der Ostsee, die größtenteils zu Deutschland und zum kleinen Teil zu Polen gehört, eine deutsche Insel."],
    ["de", "Wie viele Karten hat ein Quartettblatt?", "Quartettblatt", "Ein Quartettblatt gehört zu einem Kartenspiel für drei oder mehr Personen in jedem Alter."],
    ["tr", "Titanik hangi yıl battı", "Titanik", "Titanik battı ve gemideki tahmini 2.224 yolcudan yaklaşık 1.500 kişi hayatını kaybetti."],
  ])("%s: %s", async (lang, say, title, extract) => expect((await research(say, lang, wiki(title, extract))).proof).toBeUndefined());
  it("yıl gerçekten yazıyorsa bulunur", async () =>
    expect((await research("Titanik hangi yıl battı", "tr", wiki("Titanik", "Titanik, 15 Nisan 1912 sabahı bir buzdağına çarparak battı."))).proof?.text).toContain("1912"));
  it("herkese göre aynı olan nasıl sorusu kişisel sanılmaz", async () => {
    expect((await soyle(["wie koche ich ein hartes ei"], "de", offline)).reply).toContain("Minuten");
    expect((await soyle(["how do I sharpen a katana"], "en", offline)).reply).not.toContain("Only you");
    expect((await soyle(["wo ist mein Schlüssel"], "de", offline)).reply).toContain("nur Sie");
  });
});

describe("konuyu sürdürme", () => {
  it("daha fazla ve özet isteğini tanır", () => {
    for (const [lang, say] of [["tr", "daha fazla anlat"], ["tr", "devam et"], ["de", "erzähl mir mehr"], ["en", "tell me more about it"]] as [Lang, string][]) expect(wantsMore(say, lang)).toBe(true);
    for (const [lang, say] of [["tr", "kısaca özetle"], ["de", "Fass das kurz zusammen"], ["en", "sum that up briefly"]] as [Lang, string][]) expect(wantsLess(say, lang)).toBe(true);
    expect(wantsMore("müziğe devam et", "tr")).toBe(false);
  });
  it("almancada ve ingilizcede önceki soruyu tamamlar", async () => {
    expect((await soyle(["Wer war Beethoven?", "Und wann ist er gestorben?"], "de", offline)).reply).toContain("1827");
    expect((await soyle(["what is the capital of France", "and Italy?"], "en", offline)).reply).toContain("Rome");
  });
  it("bulamayınca nereye baktığını söyler, istenirse arar", async () => {
    const r = await soyle(["Wann wurde der Blumtrick-Vertrag von Ostheimlingen unterzeichnet?"], "de");
    expect(r.reply).toContain("Wikipedia");
    expect(r.reply).toContain("Soll ich im Internet suchen?");
    expect((await soyle(["what is the capital of Vrendalia", "yes please"], "en")).acts).toContain("open_url");
    expect((await soyle(["what is the capital of Vrendalia", "no thanks"], "en")).acts).toBe("");
  });
});

describe("bilgi sınavı", () => {
  it("internetsiz doğru cevaplar azalmaz, yanlış artmaz", async () => {
    const list = (JSON.parse(readFileSync("tests/anlama/sinav.json", "utf8")) as Soru[]).filter((_, i) => i % 7 === 0);
    const say = { doğru: 0, yanlış: 0, bilmiyorum: 0 };
    for (const s of list) say[(await puan(s, offline)).not]++;
    expect(say.doğru / list.length).toBeGreaterThan(0.6);
    expect(say.yanlış / list.length).toBeLessThan(0.06);
  }, 60_000);
});
