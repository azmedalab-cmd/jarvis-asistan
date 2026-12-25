import { shade } from "./lids";
import { through, type Paint, type Thread } from "./thread";

/**
 * Velmor'un işareti (`../isaret-1.svg`), gözün ölçüsüne konmuş: altın halkanın ortası gözbebeğinin ortasıdır. V üst
 * kapağın, halka alt kapağın, altın halka irisin başka bir hâlidir. İşaret değişirse yalnızca bu dosya değişir.
 */
const [CX, CY] = [256, 226];
/** V: uçta sıfır, dipte en kalın. Dibi dikey kesilir, iki kolun kenarları orada gönye birleşir. */
const VEE = { tip: [34, 20], low: 496, high: 392 } as const;
const HOOP = { x: 256, y: 262, r: 210, wide: 24, from: 77, to: -29 } as const;

const half = (() => {
  // Kolun dipteki dik kalınlığı: dikey kesiğin kolun yönüne dik payı
  const [dx, dy] = [CX - VEE.tip[0], (VEE.low + VEE.high) / 2 - VEE.tip[1]];
  return ((VEE.low - VEE.high) * (dx / Math.hypot(dx, dy))) / 2;
})();
export const VEE_THREAD: Thread = through(
  [[VEE.tip[0] - CX, VEE.tip[1] - CY], [0, (VEE.low + VEE.high) / 2 - CY], [CX - VEE.tip[0], VEE.tip[1] - CY]],
  1,
  (a) => half * (1 - Math.abs(a)),
);
/** Halkanın iki yayı tek ipliktir; dipteki aralık `HOOP_GAP` ile boş bırakılır. */
export const HOOP_THREAD: Thread = through(
  Array.from({ length: 121 }, (_, i) => {
    const a = ((180 - HOOP.to + ((2 * HOOP.to - 180) * i) / 120) * Math.PI) / 180;
    return [HOOP.x - CX + HOOP.r * Math.cos(a), HOOP.y - CY + HOOP.r * Math.sin(a)] as const;
  }),
  60,
  () => HOOP.wide / 2,
);
export const HOOP_GAP = (90 - HOOP.from) / (90 - HOOP.to);
/** Altın halka: dış ve iç yarıçap */
export const CORE = { out: 41.2 + 16.8, in: 41.2 - 16.8 } as const;
/** İşaretin gözün ortasına göre dikey ortası ve ekrandaki boyu */
export const MARK = { middle: ((VEE.tip[1] + VEE.low) / 2 - CY), scale: 0.86 } as const;

const color = shade([[0, "#BBA6FF"], [1, "#6A3FE8"]]);
/** İşaretin rengi yukarıdan aşağı değişir. */
export const MARK_PAINT: Paint = (_x, y, out) => (color((y + CY - 40) / 440, out), (out[3] = 1));
