import { existsSync, readFileSync, writeFileSync } from "node:fs";
import type { Lang } from "../../src/core/types";
import { LOST, soyle } from "./duzen";

/** Bilgi sorusu. `kabul`: cevapta geçmesi gerekenler (dış dizi VE, iç dizi VEYA); boşsa doğru davranış bilmediğini söylemektir. */
export interface Soru {
  dil: Lang;
  tur: string;
  soru: string;
  once?: string[];
  kabul: string[][];
}
export type Not = "doğru" | "yanlış" | "bilmiyorum";

const UNKNOWN = new RegExp(`${LOST.source}|^Das (?:kann|weiß) ich|^I (?:cannot do that|do not know)|weiß ich (?:leider )?nicht|finde ich nicht|I do not know|cannot find|bulamadım|bilmiyorum|bilemem|Bunu ancak siz|kann ich nicht wissen|cannot know|önceden bilemez|niemand im Voraus|Nobody can know`);
const plain = (s: string) => s.toLocaleLowerCase("tr").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/ı/g, "i").replace(/ß/g, "ss").replace(/[\u00a0\u202f]/g, " ").replace(/(\d)[ .,](?=\d{3}\b)/g, "$1");
/** Kısa kabul sözün içinde değil, başında aranır: "K" tek başına, "8" ondalıklı olabilir, "ohm" ek alabilir. */
const holds = (reply: string, x: string) => {
  const k = plain(x);
  return k.length <= 3 ? new RegExp(`(?<![\\p{L}\\d])${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}${/^\d/.test(k) ? (/[.,]/.test(k) ? "" : "(?!\\d)") : k.length < 3 ? "(?!\\p{L})" : ""}`, "u").test(plain(reply)) : plain(reply).includes(k);
};

export async function puan(s: Soru, get?: (url: string) => Promise<string>): Promise<{ not: Not; reply: string }> {
  const { reply } = await soyle([...(s.once ?? []), s.soru], s.dil, get);
  const lost = UNKNOWN.test(reply) || /^HATA/.test(reply);
  if (!s.kabul.length) return { not: lost ? "doğru" : "yanlış", reply };
  if (s.kabul.every((or) => or.some((x) => holds(reply, x)))) return { not: "doğru", reply };
  return { not: lost ? "bilmiyorum" : "yanlış", reply };
}

/** Kimliğini belirtmeyen program Vikipedi'ye dakikada en çok 10 istek atabilir (Wikimedia Rate limits, 2026). */
const GAP = 6500;

/**
 * Gerçek internet, yavaş ve sırayla; gelenler dosyada saklanır, aynı adres ikinci kez sorulmaz.
 * `GAP` yüzünden uzun sürer: arka planda koşulur, yarıda kesilirse kaldığı yerden sürer.
 */
export function saklayan(file: string): { get: (url: string) => Promise<string>; asked: () => number } {
  const kept: Record<string, string> = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
  let asked = 0;
  let next = 0;
  let line: Promise<unknown> = Promise.resolve();
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const read = async (url: string): Promise<string> => {
    for (let i = 0; !(url in kept); i++) {
      if (i === 5) throw new Error("HATA 429");
      await wait(Math.max(0, next - performance.now()));
      next = performance.now() + GAP;
      asked++;
      const res = await fetch(url, { headers: { "user-agent": "bilgi-sinavi/1.0 (automated test)" } });
      if (res.status === 429 || res.status === 503) {
        next = performance.now() + 1000 * Math.max(GAP / 1000, Number(res.headers.get("retry-after")) || 10);
        continue;
      }
      kept[url] = res.ok ? await res.text() : `HATA ${res.status}`;
      writeFileSync(file, JSON.stringify(kept));
    }
    if (kept[url]!.startsWith("HATA")) throw new Error(kept[url]);
    return kept[url]!;
  };
  return {
    get: (url) => {
      const mine = line.then(() => read(url));
      line = mine.catch(() => {});
      return mine;
    },
    asked: () => asked,
  };
}
