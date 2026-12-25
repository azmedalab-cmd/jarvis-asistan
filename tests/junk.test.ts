import { mkdir, mkdtemp, open, readdir, rm, symlink, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { allowed, Junkyard } from "../electron/junk";

/** Yalnızca bu testin açtığı klasörde çalışır. Dosyaların doğum günü değiştirilemediğinden saat 8 gün ileri alınır. */
const LATER = Date.now() + 8 * 86_400_000;
let base = "", temp = "", out = "";
const file = async (name: string, size = 1000, recent = false) => {
  const full = path.join(temp, name);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, "x".repeat(size));
  if (recent) await utimes(full, LATER / 1000, LATER / 1000);
};
const yard = () => new Junkyard(() => [temp], () => LATER);

beforeEach(async () => {
  base = await mkdtemp(path.join(tmpdir(), "jarvis-deneme-"));
  temp = path.join(base, "a", "Temp");
  out = path.join(base, "disarida");
  await mkdir(temp, { recursive: true });
  await mkdir(out);
  await writeFile(path.join(out, "onemli.txt"), "kalsın");
});
afterEach(() => rm(base, { recursive: true, force: true }));

describe("geçici dosyalar", () => {
  it("önce sayar, hiçbir şeye dokunmaz; sonra yalnızca eskiyi siler", async () => {
    await file("eski.tmp", 5000);
    await file("kurulum/a/b.dat", 7000);
    await file("yeni.tmp", 10, true);
    await file("karisik/eski.dat", 9000);
    await file("karisik/icerde/yeni.dat", 10, true);
    const y = yard();
    expect(await y.look()).toEqual({ size: 12_000, count: 2 });
    expect(await readdir(temp)).toHaveLength(4);
    expect(await y.clean()).toEqual({ size: 12_000, count: 2 });
    expect((await readdir(temp)).sort()).toEqual(["karisik", "yeni.tmp"]);
    expect(await y.clean()).toEqual({ size: 0, count: 0 });
  });
  it("bakılmadan silinmez; arada değişen kalır", async () => {
    await file("a.tmp");
    expect(await yard().clean()).toEqual({ size: 0, count: 0 });
    const y = yard();
    await y.look();
    await file("a.tmp", 10, true);
    expect(await y.clean()).toEqual({ size: 0, count: 0 });
    expect(await readdir(temp)).toEqual(["a.tmp"]);
  });
  it("başka yere giden bağlantının ucuna dokunmaz", async () => {
    await file("klasor/x.dat");
    await symlink(out, path.join(temp, "klasor", "baglanti"), "junction");
    await symlink(out, path.join(temp, "baglanti"), "junction");
    const y = yard();
    expect(await y.look()).toEqual({ size: 0, count: 0 });
    await y.clean();
    expect(await readdir(out)).toEqual(["onemli.txt"]);
  });
  it.runIf(process.platform === "win32")("açık dosyası olan klasör kalır", async () => {
    await file("calisan/veri.dat");
    await file("bos.tmp");
    const y = yard();
    await y.look();
    const held = await open(path.join(temp, "calisan/veri.dat"), "r");
    try {
      expect(await y.clean()).toEqual({ size: 1000, count: 1 });
      expect(await readdir(temp)).toEqual(["calisan"]);
      expect(await readdir(path.join(temp, "calisan"))).toEqual(["veri.dat"]);
    } finally {
      await held.close();
    }
  });
  it("yalnızca adı geçici klasör olan yerler", () => {
    expect(allowed("C:\\Users\\Deniz\\AppData\\Local\\Temp")).toBe(true);
    for (const x of ["C:\\", "C:\\Temp", "C:\\Users\\Deniz", "C:\\Users\\Deniz\\Documents", "D:\\Oyunlar\\Temp\\Kayit\\a"]) expect(allowed(x)).toBe(false);
  });
});
