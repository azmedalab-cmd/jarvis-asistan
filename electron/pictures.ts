import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { ActionResult } from "../src/core/types";

const MOST = 20_000_000;
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const two = (n: number) => String(n).padStart(2, "0");

/**
 * Boyama ekranında yapılan resmi Resimler klasöründeki Velmor klasörüne yazar. Yer ve ad arayüzden gelmez; yalnızca PNG
 * kabul edilir, var olan dosyanın üstüne yazılmaz.
 */
export async function savePicture(pictures: string, bytes: unknown, now = new Date()): Promise<ActionResult> {
  if (!(bytes instanceof Uint8Array) || bytes.length > MOST || !PNG.every((b, i) => bytes[i] === b)) return { ok: false, message: "Resim kaydedilemedi: dosya geçerli değil." };
  const folder = path.join(pictures, "Velmor");
  const day = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())} ${two(now.getHours())}.${two(now.getMinutes())}.${two(now.getSeconds())}`;
  try {
    await mkdir(folder, { recursive: true });
    await writeFile(path.join(folder, `Boyama ${day}.png`), bytes, { flag: "wx" });
    return { ok: true, message: "Resminiz kaydedildi: Resimler klasörü, Velmor." };
  } catch (e) {
    return { ok: false, message: `Resim kaydedilemedi: ${(e as NodeJS.ErrnoException).code === "ENOSPC" ? "diskte yer yok." : (e as Error).message}` };
  }
}
