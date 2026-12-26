import { appendFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  (globalThis as { window?: unknown }).window ??= globalThis;
});

import { fits, isWord, lexicon } from "../src/core/lexicon";
import { repairs } from "../src/core/typo";
import sozler from "./anlama/yazim.json";
import { karar, type Karar, type Yazim } from "./anlama/yazim-olc";

/**
 * Hızlı ve hatalı yazılmış sözler: sonuç, düzgün yazılmışınkiyle karşılaştırılır. Tuzaklar anlaşılmamalı, hiçbir iş yapılmamalı.
 * Her koşuda üçte biri denenir; hepsi için `YAZIM=tam`. `OLCUM=<dosya>` verilirse sayılar ve yanlışlar o dosyaya da yazılır.
 */
describe("yanlış yazılanı anlama", () => {
  const list = (sozler as Yazim[]).filter((x, i) => process.env.YAZIM === "tam" || x.tur === "tuzak" || i % 3 === 1);
  const count: Record<string, Partial<Record<Karar, number>>> = {};
  const wrong: string[] = [];
  it("sözler", async () => {
    for (const x of list) {
      const { karar: k, got, want } = await karar(x);
      const c = (count[x.tur] ??= {});
      c[k] = (c[k] ?? 0) + 1;
      if (k !== "doğru") wrong.push(`[${k}] ${x.tur}: ${x.yanlis} (${x.dogru})  ⇒  ${got.reply.slice(0, 130)} {${got.acts} ${got.clock ?? ""}}  ≠  ${want?.reply.slice(0, 110) ?? ""}`);
    }
    if (process.env.OLCUM) appendFileSync(process.env.OLCUM, `${JSON.stringify(count, null, 1)}\n${wrong.join("\n")}\n\n`);
    const { doğru: right = 0, ölçülemedi: unknown = 0, "yanlış anladı": bad = 0 } = count.yazim!;
    const all = Object.values(count.yazim!).reduce((a, b) => a + b, 0) - unknown;
    expect(right / all, wrong.join("\n")).toBeGreaterThan(0.88);
    expect(bad / all, wrong.join("\n")).toBeLessThan(0.07);
  }, 240_000);
  it("sıradan cümle iş sanılmaz", () => expect(wrong.filter((x) => /\] tuzak:/.test(x))).toEqual([]));
});

describe("yazım düzeltme", () => {
  const first = (s: string, names: string[] = [], lang: "tr" | "de" | "en" = "tr") => repairs(s, names, lang)[0]?.say;
  it("kaymış boşluk, bitişik söz, yer değiştirmiş ve eksik harf", () => {
    expect(first("saatkac")).toBe("saat kac");
    expect(first("havanasilbugun")).toBe("hava nasil bugun");
    expect(first("krom kapt")).toBe("Chrome kapat");
    expect(first("italyanin baskenit")).toBe("italyanin başkenti");
    expect(first("trh ne")).toBe("tarih ne");
    expect(first("12 carpi7")).toBe("12 carpi 7");
  });
  it("araya karışan Almanca ve İngilizce", () => {
    expect(first("lautstärkeyi 30 yap")).toBe("sesi 30 yap");
    expect(first("chrome zumachen")).toBe("chrome kapat");
    expect(first("wie spät")).toBe("saat kaç");
  });
  it("kullanıcının adları sözlüktedir", () => {
    expect(first("yayin modnu ac", ["Yayın modu"])).toMatch(/modunu ac$/);
    expect(first("stell einen tiemr", [], "de")).toBe("stell einen timer");
  });
  it("doğru yazılmış cümleye dokunmaz", () => {
    for (const s of ["defterimi okulda unuttum", "bugün hava nasıl", "saat kaç", "annemi yarın arayacağım", "kitabı masaya koydum"]) expect(repairs(s, []), s).toEqual([]);
  });
  it("ek kuralı: iki ünlü yan yana gelmez", () => {
    const stem = lexicon().find((s) => s.key === "sarki")!;
    expect([fits(stem, "yi"), fits(stem, "lar"), fits(stem, "i")]).toEqual([true, true, false]);
    expect([isWord("şarkıları"), isWord("sarkii"), isWord("gceler")]).toEqual([true, false, false]);
  });
});
