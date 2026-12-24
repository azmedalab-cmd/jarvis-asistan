import { describe, expect, it } from "vitest";
import { digits, nameApps, tidyHeard } from "../src/core/hear";
import { FIRST_LOOK, SILENCE, Segmenter } from "../src/voice/vad";
import { pauseAfter } from "../src/voice/pause";

describe("duyulan uygulama adları", () => {
  it.each([
    ["Yutubu aç", "YouTube'u aç"],
    ["ikinci ekranımda yu tubu aç.", "ikinci ekranımda YouTube'u aç."],
    ["Potifi aç.", "Spotify'i aç."],
    ["krom'u kapat", "Chrome'u kapat"],
    ["Google Chrome'ı kapat.", "Google Chrome'ı kapat."],
    ["diskortu açar mısın", "Discord'u açar mısın"],
    ["vatsapı aç", "WhatsApp'ı aç"],
  ])("%s", (said, text) => expect(nameApps(said)).toBe(text));

  it.each(["oyun modunu aç", "ışığı aç", "sesi aç", "kapıyı aç", "müziği kapat", "bu konuyu aç", "haberleri aç", "ekranı kapat", "ders modunu başlat", "bir film aç", "yarın hava nasıl"])("dokunmaz: %s", (t) => expect(nameApps(t)).toBe(t));

  it("bilgisayardaki uygulamaları da tanır", () => expect(nameApps("blendırı aç", ["Blender", "Paint 3D"])).toBe("Blender'ı aç"));
});

describe("yazıyla duyulan sayılar", () => {
  it.each([
    ["Otuz yedi artı doksan altı kaç eder?", "37 artı 96 kaç eder?"],
    ["iki yüz elli bölü beş", "250 bölü beş"],
    ["bin dokuz yüz seksen dört", "1984"],
    ["iki bin yirmi altı", "2026"],
    ["yüz yirmi", "120"],
    ["bana bir film öner", "bana bir film öner"],
    ["beş on dakika", "beş on dakika"],
    ["saat on bir, uyan", "saat 11, uyan"],
  ])("%s", (said, text) => expect(digits(said)).toBe(text));
  it.each(["parçalarını ayır", "parçaların ayır.", "motoru parçalarını ayırır mısın"])("%s: parçalarına ayır", (said) => expect(tidyHeard(said)).toContain("parçalarına ay"));
  it("ikisini birlikte yapar", () => expect(tidyHeard("yirmi beş dakika sonra yutubu aç")).toBe("25 dakika sonra YouTube'u aç"));
});

describe("cümle bitti mi", () => {
  it.each(["Google Chrome'u kapat.", "Oyun modunu etkinleştir", "Yarın hava nasıl olacak?", "Beş çarpı beş kaç eder", "Evet", "Discord'u açar mısın", "sesi yüzde elli yap", "Doğum günüme kaç gün var?", "parçalarına ayır", "geri topla", "hepsini sıfırla", "ikincisini seç", "bu parça ne?", "bir motor getir", "modeli büyüt"])("biter: %s", (t) => expect(pauseAfter(t)).toBe("done"));
  it.each(["Otuz yedi çarpı", "Otuz yedi çarpı dok", "Otuz yedi", "Google Chrome'u", "oyun modunu", "sesi yüzde", "bana", "bana bir", "Jarvis,", "ikinci ekranımda"])("sürer: %s", (t) => expect(pauseAfter(t)).toBe("more"));
  it.each(["Jarvis", "bugün okulda çok yoruldum", ""])("belli değil: %s", (t) => expect(pauseAfter(t)).toBe("unsure"));

  it("devamı beklenen sözde daha uzun bekler, konuşma sürünce sınır eskiye döner", () => {
    const s = new Segmenter();
    const feed = (p: number, n: number) => Array.from({ length: n }, () => s.push(new Float32Array(512), p)).filter(Boolean);
    feed(0.9, 20);
    feed(0, FIRST_LOOK);
    expect(s.atPause()!.length / 512).toBe(20 + FIRST_LOOK);
    s.wait(SILENCE.more);
    expect(feed(0, SILENCE.unsure)).toHaveLength(0);
    expect(s.atPause()).toBeNull();
    feed(0.9, 10);
    expect(feed(0, SILENCE.unsure)).toHaveLength(1);
  });
});
