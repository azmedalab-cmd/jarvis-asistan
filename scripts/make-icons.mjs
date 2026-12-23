// Uygulama simgesini (ark reaktörü) çizer: node scripts/make-icons.mjs
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";

const crcTable = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
const crc = (b) => (b.reduce((c, x) => crcTable[(c ^ x) & 255] ^ (c >>> 8), 0xffffffff) ^ 0xffffffff) >>> 0;
const chunk = (type, data) => {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc(body), body.length + 4);
  return out;
};

const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
const smooth = (edge, width, x) => Math.min(1, Math.max(0, (edge - x) / width + 0.5));

/** scale: çizimin kapladığı oran; round: köşeleri yuvarlat (maskelenen simgelerde düz kalır). */
function icon(size, scale, round) {
  const px = Buffer.alloc(size * (size * 4 + 1));
  const c = size / 2;
  const aa = 1.2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x + 0.5 - c;
      const dy = y + 0.5 - c;
      const r = Math.hypot(dx, dy) / (c * scale);
      const a = (Math.atan2(dy, dx) + Math.PI * 2.5) % (Math.PI * 2);
      const e = aa / (c * scale);
      const band = (from, to) => smooth(to, e, r) * (1 - smooth(from, e, r));
      const cyan = [111, 216, 247];
      let col = mix([7, 12, 19], [20, 48, 66], Math.max(0, 1 - r));
      const sector = a / ((Math.PI * 2) / 10);
      const gap = Math.abs((sector % 1) - 0.5) < 0.36 ? 1 : 0;
      col = mix(col, cyan, 0.8 * band(0.42, 0.62) * gap);
      col = mix(col, cyan, 0.95 * band(0.8, 0.88) * (Math.abs((a / (Math.PI * 2) * 3) % 1 - 0.5) < 0.42 ? 1 : 0.15));
      col = mix(col, [255, 255, 255], smooth(0.2, e, r));
      col = mix(col, cyan, 0.85 * Math.max(0, 1 - Math.abs(r - 0.24) / 0.1) * (r > 0.2 ? 1 : 0));
      let alpha = 1;
      if (round) {
        const k = c * 0.44;
        const qx = Math.max(0, Math.abs(dx) - (c - k));
        const qy = Math.max(0, Math.abs(dy) - (c - k));
        alpha = smooth(k, aa, Math.hypot(qx, qy));
      }
      const i = y * (size * 4 + 1) + 1 + x * 4;
      px[i] = col[0]; px[i + 1] = col[1]; px[i + 2] = col[2]; px[i + 3] = alpha * 255;
    }
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(size, 0);
  head.writeUInt32BE(size, 4);
  head.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(px)), chunk("IEND", Buffer.alloc(0))]);
}

mkdirSync("public/icons", { recursive: true });
for (const [name, size, scale, round] of [
  ["icon-180", 180, 0.86, false],
  ["icon-192", 192, 0.88, true],
  ["icon-256", 256, 0.88, true],
  ["icon-512", 512, 0.88, true],
  ["maskable-512", 512, 0.72, false],
]) writeFileSync(`public/icons/${name}.png`, icon(size, scale, round));
