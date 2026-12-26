import { existsSync } from "node:fs";
import path from "node:path";

/** Uygulamanın 1.6'ya kadarki adı; kayıtlar hâlâ bu adlı klasörde olabilir. */
export const OLD_NAME = "JARVIS";
const NAME = "Velmor";
/** Bunlardan biri varsa klasör gerçekten kullanılmıştır: kayıtlar, sohbet anahtarları, takvim, arayüzün deposu */
const MARKS = ["kayitlar.json", "anthropic.key", "groq.key", "takvim.key", "Local Storage"];

/**
 * Kayıtların, anahtarların ve indirilen seslerin durduğu klasör. Electron bunu uygulamanın adından üretir; ad değişince
 * her şey kaybolmuş görünürdü. Taşımak yerine eski klasör olduğu gibi kullanılır: yarıda kalan bir taşıma kayıt kaybettirir,
 * gigabaytlarca ses modelini de yeniden indirtirdi. Yeni kurulan bilgisayarda klasörün adı Velmor'dur.
 */
export function dataFolder(appData: string, exists: (file: string) => boolean = existsSync): string {
  const used = (name: string) => MARKS.some((m) => exists(path.join(appData, name, m)));
  return path.join(appData, !used(NAME) && used(OLD_NAME) ? OLD_NAME : NAME);
}

/** Velmor'un ilk açılışında eski kayıttan bir kopya ayrılsın mı: yalnızca Jarvis'ten kalma, sağlam bir kayıtsa. */
export function fromJarvis(records: string | null): boolean {
  try {
    const state = JSON.parse(records ?? "null") as { version?: unknown } | null;
    return !!state && state.version === 1;
  } catch {
    return false;
  }
}

/** Kısayolları okuyup yazan eller; denemede taklit edilir (Electron'da `shell`). */
export interface LinkHands {
  read(file: string): { target: string };
  update(file: string, target: string): boolean;
}

/**
 * Kurulum, masaüstündeki ve Başlat'taki "JARVIS" kısayolunu Velmor'unkiyle değiştirir; görev çubuğuna sabitlenmiş simgeye
 * ve kullanıcının adını değiştirdiği kısayola dokunmaz. Onlar silinen programı gösterir, tıklanınca açılmazdı.
 * Yalnızca eski programı gösterenler değişir. Kaç tanesinin değiştiğini verir.
 */
export function mendLinks(files: string[], old: string, now: string, hands: LinkHands): number {
  let n = 0;
  for (const file of files) {
    try {
      if (hands.read(file).target.toLowerCase() === old.toLowerCase() && hands.update(file, now)) n++;
    } catch {
      // Okunamayan ya da yazılamayan kısayol olduğu gibi kalır.
    }
  }
  return n;
}
