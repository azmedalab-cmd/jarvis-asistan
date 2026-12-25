import { randomBytes } from "node:crypto";
import { lstat, readdir, realpath, rename, rm } from "node:fs/promises";
import path from "node:path";
import type { Junk } from "../src/core/upkeep";

/** Windows'un kendi temizliği gibi: bu kadar süredir hiç dokunulmamış olan silinir (ms). */
const OLD_MS = 7 * 86_400_000;
/** Bakma süresi ve sayısı: bu kadarı yeter, gerisi bir sonrakine kalır. */
const MOST_MS = 15_000;
const MOST_FILES = 250_000;
const TOGETHER = 16;

interface Found extends Junk {
  path: string;
  dir: boolean;
}
interface Sum extends Junk {
  newest: number;
  /** İçinde başka yere giden bağlantı var, okunamayan yer var ya da süre doldu: dokunulmaz. */
  unsure: boolean;
}

/**
 * Geçici dosyalar. Klasörün en üstündeki her öge bir bütündür: içinde yeni ya da okunamayan tek bir dosya varsa hepsi kalır.
 * Kullanımda olan klasörün adı Windows'ta değiştirilemez; silmeden önce ad değiştirilerek bu denenir.
 */
export class Junkyard {
  private found: Found[] = [];
  private busy: Promise<Junk> | null = null;

  constructor(private folders: () => string[], private now: () => number = Date.now) {}

  /** Neyin silinebileceğine bakar; hiçbir şeyi değiştirmez. */
  look(): Promise<Junk> {
    return (this.busy ??= this.scan().finally(() => (this.busy = null)));
  }

  private async scan(): Promise<Junk> {
    const limit = { until: performance.now() + MOST_MS, left: MOST_FILES };
    const found: Found[] = [];
    for (const folder of this.folders()) {
      const root = await realpath(folder).catch(() => "");
      if (!root || !allowed(root)) continue;
      for (const name of await readdir(root).catch(() => [])) {
        if (performance.now() > limit.until || limit.left <= 0) break;
        const full = path.join(root, name);
        const x = await this.measure(full, limit);
        if (x && !x.sum.unsure && this.now() - x.sum.newest > OLD_MS) found.push({ path: full, dir: x.dir, size: x.sum.size, count: x.sum.count });
      }
    }
    this.found = found;
    return total(found);
  }

  private async measure(full: string, limit: { until: number; left: number }): Promise<{ dir: boolean; sum: Sum } | null> {
    try {
      const s = await lstat(full);
      const sum: Sum = { size: 0, count: 0, newest: 0, unsure: false };
      await this.add(full, s, sum, limit);
      return { dir: s.isDirectory(), sum };
    } catch {
      return null;
    }
  }

  private async add(full: string, s: Awaited<ReturnType<typeof lstat>>, sum: Sum, limit: { until: number; left: number }): Promise<void> {
    sum.newest = Math.max(sum.newest, Number(s.mtimeMs), Number(s.birthtimeMs), Number(s.ctimeMs));
    if (s.isFile()) {
      sum.size += Number(s.size);
      sum.count++;
      limit.left--;
      return;
    }
    if (!s.isDirectory()) return void (sum.unsure = true);
    // Yeni bir dosya görülünce gerisine bakmak gerekmez.
    if (this.now() - sum.newest <= OLD_MS) return;
    const names = await readdir(full).catch(() => null);
    if (!names || limit.left <= 0 || performance.now() > limit.until) return void (sum.unsure = true);
    for (let i = 0; i < names.length && !sum.unsure; i += TOGETHER) {
      await Promise.all(names.slice(i, i + TOGETHER).map(async (name) => {
        const inner = path.join(full, name);
        const x = await lstat(inner).catch(() => null);
        if (x) await this.add(inner, x, sum, limit);
        else sum.unsure = true;
      }));
    }
  }

  /** Son bakışta bulunanları siler. Bu arada değişen ya da kullanımda olan kalır. */
  async clean(): Promise<Junk> {
    const list = this.found.splice(0);
    const gone: Junk[] = [];
    const limit = { until: performance.now() + 120_000, left: MOST_FILES * 2 };
    for (const x of list) {
      const again = await this.measure(x.path, limit);
      if (!again || again.sum.unsure || again.dir !== x.dir || this.now() - again.sum.newest <= OLD_MS) continue;
      const away = path.join(path.dirname(x.path), `jarvis-sil-${randomBytes(6).toString("hex")}`);
      try {
        await rename(x.path, away);
      } catch {
        continue; // Açık dosyası var.
      }
      try {
        await rm(away, { recursive: true, force: true });
        gone.push(x);
      } catch {
        await rename(away, x.path).catch(() => {});
      }
    }
    return total(gone);
  }
}

const total = (list: Junk[]): Junk => ({ size: list.reduce((n, x) => n + x.size, 0), count: list.reduce((n, x) => n + x.count, 0) });

/** Yalnızca adı gerçekten geçici klasör olan, en az üç klasör derindeki yer: "C:\\" ya da kullanıcı klasörü hiçbir zaman silinmez. */
export function allowed(root: string): boolean {
  // Testler Linux'ta da çalışır; orada "C:\\Temp" göreli yol sanılıp başına bulunulan klasör ekleniyordu.
  const { resolve } = /^[a-z]:[\\/]/i.test(root) ? path.win32 : path;
  const parts = resolve(root).split(/[\\/]+/).filter(Boolean);
  return parts.length >= 4 && /^(?:temp|tmp|crashdumps)$/i.test(parts.at(-1)!);
}
