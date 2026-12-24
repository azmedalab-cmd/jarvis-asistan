import { describe, expect, it } from "vitest";
import { toYou } from "../src/core/about";
import { askFact, current, forgets, isQuestion, keyOf, learned, mentions, secret } from "../src/core/facts";

/** Perşembe, 18.00 */
const NOW = new Date(2026, 11, 24, 18, 0);
const save = (t: string) => learned(t, NOW)?.text ?? null;

describe("söylenen bilgiyi tanıma", () => {
  it.each([
    ["en sevdiğim renk mavi", "En sevdiğim renk mavi"], ["artık en sevdiğim oyun roblox", "En sevdiğim oyun roblox"], ["en sevdiğim renk artık yeşil oldu", "En sevdiğim renk yeşil"], ["en sevdiğim renk mavi değil yeşil", "En sevdiğim renk yeşil"],
    ["en sevdiğim futbol takımı Göztepe", "En sevdiğim futbol takımı Göztepe"], ["benim adım ali", "Adım Ali"], ["annemin adı Ayşe", "Annemin adı Ayşe"], ["kedimin adı pamuk", "Kedimin adı Pamuk"], ["babamın mesleği doktor", "Babamın mesleği doktor"],
    ["annemin doğum günü 5 mart 1980", "Annemin doğum günü 5 mart 1980"], ["7. sınıfa gidiyorum", "7. sınıfa gidiyorum"], ["pizzayı çok severim", "Pizzayı çok severim"], ["ben matematiği sevmiyorum", "Matematiği sevmiyorum"], ["fındığa alerjim var", "Fındığa alerjim var"],
    ["iki kardeşim var", "Iki kardeşim var"], ["anahtarı çekmeceye koydum", "Anahtarı çekmeceye koydum"], ["yarın matematik sınavım var", "25 Aralık 2026 Cuma: matematik sınavım var"], ["cumartesi günü dişçim var", "26 Aralık 2026 Cumartesi: dişçim var"],
    ["burcum oğlak", "Burcum oğlak"], ["doğum günüm 28 aralık 2010", "Doğum günüm 28 aralık 2010"], ["galatasarayı tutuyorum", "Tuttuğum takım Galatasaray"],
  ])("%s", (said, text) => expect(save(said)?.toLocaleLowerCase("tr").replace(/ı/g, "i")).toBe(text.toLocaleLowerCase("tr").replace(/ı/g, "i")));

  it("soru, komut ve sohbeti bilgi sanmaz", () => {
    for (const t of [
      "en sevdiğim renk ne", "adım ne", "annemin adı ne?", "seni seviyorum", "annemi çok seviyorum", "yarın hava güzel olacak", "yarın sınavım var mı", "bir sorum var", "okula gidiyorum", "saat kaç", "Discord'u aç", "sesi 30 yap",
      "bugün çok yoruldum", "adım attım", "annemin doğum günü ne zaman", "doğum günüme kaç gün var", "vaktim yok", "yarın yağmur var", "not tutuyorum", "doğum günüm ne zaman",
    ]) expect(save(t), t).toBeNull();
  });

  it("gizli bilgiyi ayırır", () => {
    for (const t of ["şifrem 1234", "wifi şifresi elma55", "kart numaram 4242 4242 4242 4242", "4242 4242 4242 4242", "tc kimlik numaram 12345678901"]) expect(secret(t), t).toBe(true);
    for (const t of ["şifremi unuttum", "güçlü şifre nasıl olur", "şifre nedir", "telefon numaram 0555 111 22 33", "sesi 40 yap"]) expect(secret(t), t).toBe(false);
  });
});

describe("bilgiyi güncelleme ve sorma", () => {
  const notes = ["Adım Deniz", "En sevdiğim oyun Minecraft", "Doğum günüm 28.12.2010", "Pizzayı çok severim", "Matematiği sevmiyorum", "7. sınıfa gidiyorum", "Fındığa alerjim var", "Anahtarı çekmeceye koydum", "25 Aralık 2026 Cuma: matematik sınavım var", "1 Aralık 2026 Salı: dişçim var", "En sevdiğim oyun Roblox"];
  const ask = (t: string, all = notes) => askFact(t, all, NOW)?.text ?? null;

  it("aynı konudaki yeni not eskisinin yerini alır", () => {
    expect(keyOf("Benim adım Ali")).toBe(keyOf("Adım Deniz"));
    expect(keyOf("Annemin ismi Ayşe")).toBe(keyOf("annemin adı Ayşe"));
    expect(current(notes)).not.toContain("En sevdiğim oyun Minecraft");
    expect(current(["7. sınıfa gidiyorum", "8. sınıfa gidiyorum"])).toEqual(["8. sınıfa gidiyorum"]);
    expect(current(["Pizzayı severim", "Mantıyı severim"])).toHaveLength(2);
  });

  it.each<[string, string | RegExp]>([
    ["en sevdiğim oyun ne", "En sevdiğiniz oyun Roblox"], ["ben ne severim", /Pizzayı çok seversiniz.*Roblox/], ["neyi sevmiyorum", "Matematiği sevmiyorsunuz"], ["kaçıncı sınıftayım", "7. sınıfa gidiyorsunuz"], ["neye alerjim var", "Fındığa alerjiniz var"],
    ["anahtar nerede", "Anahtarı çekmeceye koydunuz"], ["anahtarımı nereye koymuştum", "Anahtarı çekmeceye koydunuz"], ["sınavım ne zaman", "Yarın matematik sınavınız var"], ["matematik sınavına kaç gün var", /^1 gün var/], ["dişçi ne zamandı", /1 Aralık.*geçti/],
    ["yarın neyim var", "Yarın matematik sınavınız var"], ["cumartesi ne yapacağım", /bir plan yok/], ["burcum ne", /Oğlak/],
  ])("%s", (q, a) => (typeof a === "string" ? expect(ask(q)).toBe(a) : expect(ask(q)).toMatch(a)));

  it("bilmediğini uydurmaz, kişisel olmayana karışmaz", () => {
    expect(ask("babamın adı ne")).toBe("Babanızın adını bilmiyorum. Söylerseniz aklımda tutarım");
    expect(ask("en sevdiğim film ne")).toMatch(/^En sevdiğiniz film/);
    for (const q of ["everest nerede", "film ne zaman çıktı", "hava nasıl", "yarın hava nasıl", "bugün ne izlesem", "atatürk ne zaman öldü", "saat kaç", "güneş ne zaman batıyor", "doğum günüm ne zaman", "kedi nedir", "telefonum nerede üretildi"]) expect(ask(q), q).toBeNull();
  });

  it("unutma isteğini çözer", () => {
    expect(forgets("en sevdiğim rengi unut")).toEqual(["sevdigim", "rengi"]);
    expect(mentions("En sevdiğim renk mavi", ["sevdigim", "rengi"])).toBe(true);
    expect(mentions("En sevdiğim oyun Roblox", ["sevdigim", "rengi"])).toBe(false);
    expect(forgets("hakkımda her şeyi unut")).toBe("all");
    expect(forgets("bunu unut")).toBe("last");
    expect(forgets("bunu unutma")).toBeNull();
  });

  it("kendi notunu kullanıcıya göre söyler", () => {
    for (const [a, b] of [["Annemin doğum günü 5 Mart, okulum yakın", "Annenizin doğum günü 5 Mart, okulunuz yakın"], ["koydum", "koydunuz"], ["gidiyorum", "gidiyorsunuz"], ["alacağım", "alacaksınız"], ["sevmem", "sevmezsiniz"], ["yardım", "yardım"], ["Burcum oğlak", "Burcunuz oğlak"]]) expect(toYou(a!)).toBe(b);
    expect(isQuestion("kaç yaşındayım")).toBe(true);
    expect(isQuestion("nefes aldım")).toBe(false);
  });
});
