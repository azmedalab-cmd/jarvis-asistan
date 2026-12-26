/**
 * Üretilen paketi denetler; `npm run dist` sonunda çalışır. Disk doluyken derleme hata vermeden boş dosya yazabiliyor,
 * yeni bir Windows yardımcısı da pakete eklenmeyi bekliyor: ikisi de ancak kurulu uygulamada fark ediliyordu.
 */
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";

const APP = "release/win-unpacked", SETUP = "release/Velmor-Kurulum.exe";
const wrong = [];
const walk = async (dir) => (await readdir(dir, { recursive: true, withFileTypes: true })).filter((x) => x.isFile()).map((x) => path.join(x.parentPath, x.name));
const size = (file) => stat(file).then((s) => s.size, () => -1);

let count = 0;
for (const dir of ["dist", "dist-electron", APP])
  for (const file of await walk(dir)) {
    count++;
    if (!(await size(file))) wrong.push(`Boş dosya: ${file}`);
  }

// Arşivin başındaki liste: her dosyanın boyu, derlenenle aynı olmalı.
const asar = await readFile(`${APP}/resources/app.asar`);
const tree = JSON.parse(asar.subarray(16, 16 + asar.readUInt32LE(12)).toString("utf8"));
for (const dir of ["dist", "dist-electron"])
  for (const file of await walk(dir)) {
    const packed = file.split(path.sep).reduce((node, name) => node?.files?.[name], tree);
    if (packed?.size !== (await size(file))) wrong.push(`Pakette yok ya da farklı: ${file}`);
  }

for (const name of (await readdir("electron")).filter((x) => x.endsWith(".ps1"))) {
  const own = await size(`electron/${name}`);
  if (own !== (await size(`${APP}/resources/app.asar.unpacked/dist-electron/${name}`))) wrong.push(`Yardımcı arşivin dışında değil: ${name} (scripts/build-electron.mjs ve electron-builder.yml)`);
}
if ((await size(SETUP)) < 80e6) wrong.push(`Kurulum dosyası eksik ya da yarım: ${SETUP}`);

if (wrong.length) {
  console.error(`Paket bozuk, kurmayın:\n${wrong.join("\n")}`);
  process.exit(1);
}
console.log(`Paket sağlam: ${count} dosya, boş dosya yok, kurulum ${Math.round((await size(SETUP)) / 1e6)} MB`);
