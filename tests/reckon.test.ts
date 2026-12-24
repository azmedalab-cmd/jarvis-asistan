import { describe, expect, it } from "vitest";
import { numberAt } from "../src/core/numbers";
import { calculate, calendar, clockIn, convert, dayIn, hhmm, parseAlarm } from "../src/core/reckon";
import { fold } from "../src/core/text";

/** Perşembe, 18.00 */
const NOW = new Date(2026, 11, 24, 18, 0);

describe("sayılar", () => {
  it.each([
    ["otuz beş", 35, 2], ["yüz yirmi üç", 123, 3], ["iki bin yirmi altı", 2026, 4], ["bin dokuz yüz seksen", 1980, 4], ["bir buçuk", 1.5, 2], ["5 bin", 5000, 2], ["iki üç", 2, 1], ["yarım", 0.5, 1],
  ])("%s", (said, value, size) => expect(numberAt(fold(said).split(" "), 0)).toEqual({ value, size }));
  it("sayı olmayanı sayı sanmaz", () => {
    for (const x of ["onu", "ona", "biri", "film", "milyon"]) expect(numberAt([fold(x)], 0)).toBeNull();
  });
});

describe("hesap", () => {
  it.each([
    ["12 çarpı 7 kaç eder?", 84], ["25 kere 4", 100], ["12 artı 8 artı 5", 25], ["2 artı 3 çarpı 4", 14], ["15 bölü 3 çarpı 2", 10], ["(2+3)*4", 20], ["7x8", 56], ["100-37", 63], ["-5 + 8", 3], ["eksi 5 artı 3", -2],
    ["200'ün yüzde 15'i kaç", 30], ["200ün %15i", 30], ["80 liranın yüzde yirmisi", 16], ["144ün karekökü kaç", 12], ["7nin karesi", 49], ["beşin karesi", 25], ["3'ün küpü", 27], ["50nin yarısı", 25], ["12nin 3 katı", 36],
    ["5 ile 7yi çarp", 35], ["100'den 37 çıkar", 63], ["20yi 4e böl", 5], ["12 ve 30'u topla", 42], ["1.000 bölü 4", 250], ["3,5 artı 1,5", 5], ["yüz yirmi eksi yirmi", 100],
  ])("%s", (said, value) => expect(calculate(said)).toBeCloseTo(value, 6));
  it("hesap olmayana karışmaz", () => {
    for (const x of ["5 bölü 0", "iki kere söyledim", "karesi", "14.03.1999", "sesi 30 yap", "5", "3 kere aradım", "çarpı 2", "yüzde yüz haklısın"]) expect(calculate(x), x).toBeNull();
  });
  it.each([
    ["3 saat kaç dakika", "3 saat 180 dakika eder"], ["100 fahrenheit kaç derece", "100 fahrenheit 37,8 derece eder"], ["5 mil kaç kilometre", "5 mil 8,05 kilometre eder"], ["1 kilometre kaç metre", "1 kilometre 1.000 metre eder"],
    ["yarım kilo kaç gram", "0,5 kilogram 500 gram eder"], ["2 yıl kaç ay", "2 yıl 24 ay eder"], ["bir günde kaç saat var", "1 gün 24 saat eder"], ["4 gb kaç mb", "4 gigabayt 4.096 megabayt eder"],
  ])("%s", (said, reply) => expect(convert(said)).toBe(reply));
  it("birim olmayana karışmaz", () => {
    for (const x of ["saat kaç", "dolar kaç lira", "kaç dakika kaldı", "3 saatte kaç kilometre", "yarın hava kaç derece", "2 kilo kaç metre"]) expect(convert(x), x).toBeNull();
  });
});

describe("takvim", () => {
  const day = (t: string) => dayIn(t, NOW)?.date.toLocaleDateString("tr-TR");
  it.each([
    ["yarın", "25.12.2026"], ["öbür gün gel", "26.12.2026"], ["cumartesi günü", "26.12.2026"], ["cuma", "25.12.2026"], ["perşembe", "31.12.2026"], ["haftaya cuma", "01.01.2027"], ["haftaya pazartesi", "28.12.2026"],
    ["3 gün sonra", "27.12.2026"], ["iki hafta sonra", "07.01.2027"], ["25 Ocak'ta", "25.01.2027"], ["ayın 28i", "28.12.2026"], ["ayın 5inde", "05.01.2027"], ["dün", "23.12.2026"], ["29 ekim 1923", "29.10.1923"],
  ])("%s", (said, date) => expect(day(said)).toBe(new Date(date.split(".").reverse().join("-") + "T12:00").toLocaleDateString("tr-TR")));
  it.each<[string, string | RegExp]>([
    ["yarın günlerden ne", "Yarın 25 Aralık 2026 Cuma"], ["3 gün sonra günlerden ne", /Pazar$/], ["29 ekim hangi güne denk geliyor", "29 Ekim 2027 Cuma gününe denk geliyor"], ["hangi yıldayız", "2026 yılındayız"],
    ["yılbaşına kaç gün kaldı", "Yılbaşına 8 gün var"], ["hafta sonuna kaç gün var", "Hafta sonuna 2 gün var"], ["akşam 9a ne kadar var", "Saat 21:00 için 3 saat var"], ["23 nisana kaç gün var", /120 gün var$/],
    ["anneler gününe kaç gün var", /136 gün/], ["2 saat sonra saat kaç olur", "Saat 20:00"],
  ])("%s", (said, reply) => (typeof reply === "string" ? expect(calendar(said, NOW)).toBe(reply) : expect(calendar(said, NOW)).toMatch(reply)));
  it("ramazan bayramı takvimden bulunur", () => expect(calendar("ramazan bayramına kaç gün var", NOW)).toMatch(/^Ramazan Bayramı'na yaklaşık 7[4-7] gün var$/));
  it("bilmediğine karışmaz", () => {
    for (const x of ["doğum günüme kaç gün var", "ne kadar kaldı", "hava nasıl", "yarın sınavım var", "bunun fiyatı ne kadar"]) expect(calendar(x, NOW), x).toBeNull();
  });
});

describe("saat ve alarm", () => {
  it.each([
    ["sabah 7de beni uyandır", "25 07:00", "uyanma vakti"], ["7de uyandır", "25 07:00", "uyanma vakti"], ["saat 8 buçukta ilaç içmemi hatırlat", "24 20:30", "ilaç içmemi"], ["akşam dokuzda maçı hatırlat", "24 21:00", "maçı"], ["19.30'da toplantıyı hatırlat", "24 19:30", "toplantıyı"],
    ["yarın akşam 6'da alarm kur", "25 18:00", ""], ["cumartesi 10da dişçiyi hatırlat", "26 10:00", "dişçiyi"], ["9'a çeyrek kala haber ver", "24 20:45", ""], ["saat 17:00'de alarm kur", "25 17:00", ""],
  ])("%s", (said, when, label) => {
    const a = parseAlarm(said, NOW)!;
    expect([`${a.at.getDate()} ${hhmm(a.at)}`, a.label]).toEqual([when, label]);
  });
  it("süre saat sanılmaz", () => {
    for (const x of ["10 dakika sonra haber ver", "5 dakikalık alarm kur", "2 kişi", "sesi 30a al", "saat kaç"]) expect(parseAlarm(x, NOW), x).toBeNull();
    expect(clockIn("7 dakikada hatırlat")).toBeNull();
  });
});
