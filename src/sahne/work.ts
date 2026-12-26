import { EVEN, IN, OUT, type Act, type Route } from "./act";
import { penAt } from "./glyph";
import { clamp, mix, smooth } from "./look";

/**
 * İş anları. Kıvılcım Velmor'un elidir, gözbebeğindeki altın halka kalemi: hatırlatmada zile, onayda soru işaretine,
 * bulunan dosyada sayfaya döner. Hiçbiri 1 saniyeyi geçmez. `search` ve `ask` cevabı gelene kadar bekler; `yes` ve `no`
 * onayın cevabıdır.
 */
export type Task = "remind" | "done" | "search" | "found" | "ask" | "yes" | "no";

type Point = readonly [number, number];
const curve = (a: Point, b: Point, c: Point, d: Point, u: number): [number, number] => {
  const q = 1 - u;
  const at = (i: 0 | 1) => q * q * q * a[i] + 3 * q * q * u * b[i] + 3 * q * u * u * c[i] + u * u * u * d[i];
  return [at(0), at(1)];
};
/** Kıvılcım tepeden iner, gözbebeğine çarpıp zili çalar. */
const fall: Route = (t) => {
  const u = clamp(t / 0.17);
  return [96 * (1 - u) ** 1.7, -330 + 322 * u ** 1.55, smooth(t / 0.04) * (1 - smooth((t - 0.17) / 0.07))];
};
/** Düşünürken irisin çevresinde dönen ışık yolundan ayrılıp gözbebeğine kıvrılır ve işareti yazar. */
const PEN = [0.2, 0.42] as const;
const write: Route = (t, { angle, scale }) => {
  const show = smooth(t / 0.04) * (1 - smooth((t - PEN[1] - 0.02) / 0.1));
  if (t >= PEN[0]) return [...pen((t - PEN[0]) / (PEN[1] - PEN[0]), scale), show];
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const end = pen(0, scale);
  return [...curve([c * 131, s * 131], [c * 131 - s * 110, s * 131 + c * 110], [end[0] - 74, end[1] - 74], end, smooth(t / PEN[0])), show];
};
const pen = (u: number, scale: number): [number, number] => {
  const [x, y] = penAt("check", u);
  return [x * scale, y * scale];
};
/** Soru işaretinin noktasından sıçrayıp düğmelere iner. */
const ASKED = [0.36, 0.66] as const;
const point: Route = (t, { target, scale }) => {
  if (!target || t < ASKED[0]) return [0, 0, 0];
  const from = [scale, 39 * scale] as const;
  const side = target[0] < -30 ? -1 : 1;
  const u = clamp((t - ASKED[0]) / (ASKED[1] - ASKED[0]));
  return [...curve(from, [side * 190, -30], [target[0] + side * 90, target[1] - 230], target, u ** 1.25), smooth((t - ASKED[0]) / 0.05) * (1 - smooth((t - ASKED[1]) / 0.12))];
};
/** Basılan düğmeden göze döner. */
const BACK = 0.24;
const come: Route = (t, { target, scale }) => {
  if (!target) return [0, 0, 0];
  const side = target[0] < 0 ? -1 : 1;
  const u = clamp(t / BACK);
  return [...curve(target, [target[0] + side * 60, target[1] - 260], [side * 150, 150], [0, 20 * scale], mix(u, u * u, 0.6)), smooth(t / 0.03) * (1 - smooth((t - BACK) / 0.07))];
};

export const WORK = {
  /** Kıvılcım göze düşer, halka zil olur; göz de zil gibi iki yana sallanır. */
  remind: {
    time: 1,
    spark: fall,
    glyphs: [[0.15, "bell", 0.17], [0.84, "loop", 0.16]],
    keys: {
      see: [[0.03, 1], [0.8, 1], [1, 0]],
      seeX: [[0.05, 22, OUT], [0.17, 0], [1, 0]],
      seeY: [[0.05, -24, OUT], [0.17, 3], [1, 0]],
      lid: [[0.05, -0.06], [0.17, -0.1], [0.23, -0.16, OUT], [0.75, -0.1], [1, 0]],
      brow: [[0.06, 0.6], [0.24, 1.25, OUT], [0.75, 0.7], [1, 0]],
      pupil: [[0.15, 0], [0.24, 0.24, OUT], [0.84, 0.22], [1, 0]],
      roll: [[0.17, 0], [0.27, 0.062, OUT], [0.43, -0.052], [0.59, 0.036], [0.74, -0.018], [0.95, 0]],
      squash: [[0.16, 0], [0.2, -0.05, OUT], [0.3, 0.035], [0.42, 0]],
      rise: [[0.16, 0], [0.21, 9, OUT], [0.34, -5], [0.6, 0]],
      glow: [[0.16, 0], [0.24, 1, OUT], [0.98, 0]],
      glyph: [[0.15, 0], [0.2, 1], [0.88, 1], [1, 0]],
      swing: [[0.18, 0], [0.28, 0.36, OUT], [0.44, -0.32], [0.6, 0.24], [0.76, -0.12], [0.9, 0]],
      clap: [[0.2, 0], [0.33, -0.34], [0.49, 0.46], [0.65, -0.36], [0.8, 0.16], [0.92, 0]],
      pop: [[0.14, -0.9], [0.24, 0.12, OUT], [0.36, 0]],
    },
    waves: [[0.17, { speed: 1250, wide: 170, power: 1.4, push: 340, line: 0.8 }], [0.45, { speed: 1100, wide: 160, power: 0.8, push: 160, line: 0.5 }]],
  },
  /** Kıvılcım gözbebeğine onay işaretini yazar; göz başını sallayıp gülümser. */
  done: {
    time: 1,
    spark: write,
    glyphs: [[PEN[0], "check", PEN[1] - PEN[0], true]],
    keys: {
      see: [[0.05, 1], [0.8, 1], [1, 0]],
      seeX: [[0.16, -9], [0.3, -4], [0.42, 8], [0.55, 0]],
      seeY: [[0.16, 0], [0.3, 4], [0.42, -4], [0.55, 0]],
      pupil: [[0.17, 0.24, OUT], [0.82, 0.22], [1, 0]],
      lid: [[0.18, 0.05], [0.42, 0.05], [0.52, -0.05, OUT], [0.95, 0]],
      rise: [[0.4, 0], [0.5, 11, OUT], [0.66, -4], [0.82, 0]],
      squash: [[0.4, 0], [0.48, -0.03, OUT], [0.6, 0.015], [0.74, 0]],
      smile: [[0.42, 0], [0.56, 0.7, OUT], [0.8, 0.6], [1, 0]],
      brow: [[0.42, 0], [0.52, 0.6, OUT], [0.98, 0]],
      glow: [[0.4, 0], [0.48, 1, OUT], [1, 0]],
      glyph: [[PEN[0] + 0.02, 0], [PEN[0] + 0.04, 1], [0.84, 1], [1, 0]],
      pop: [[0.42, 0], [0.5, 0.16, OUT], [0.64, 0]],
    },
    waves: [[0.43, { speed: 1250, wide: 160, power: 1, push: 260, line: 0.55 }]],
  },
  /** Oltayı atar: gözbebeğindeki halka makara olur, ucunda kıvılcım olan iplik ekranın dışına uçar. İplik gergin bekler. */
  search: {
    time: 1.3,
    hold: 0.95,
    keys: {
      see: [[0.05, 1], [0.95, 1], [1.25, 0]],
      seeX: [[0.1, -16], [0.2, 58, OUT], [0.95, 46], [1.25, 0]],
      seeY: [[0.1, 4], [0.2, -20, OUT], [0.55, -14], [0.95, -14], [1.25, 0]],
      squash: [[0.09, -0.045], [0.18, 0.05, OUT], [0.32, 0]],
      roll: [[0.1, -0.04], [0.19, 0.055, OUT], [0.5, 0.022], [0.95, 0.022], [1.25, 0]],
      lid: [[0.1, -0.05], [0.24, -0.06], [0.6, 0.13], [0.95, 0.13], [1.25, 0]],
      brow: [[0.2, 0.7], [0.6, 0.15], [0.95, 0.15], [1.25, 0]],
      pupil: [[0.12, 0.12], [0.95, 0.12], [1.25, 0]],
      glyph: [[0.05, 1], [0.95, 1], [1.05, 1], [1.28, 0]],
      pop: [[0.001, -0.9], [0.13, 0.06, OUT], [0.2, 0], [1.1, 0], [1.28, -0.6]],
      reel: [[0.1, 0], [0.18, 1], [0.95, 0.75], [1.2, 0]],
      cast: [[0.11, 0], [0.46, 1.06, OUT], [0.95, 2.2], [0.96, 1.06], [1.24, 0, IN]],
      loft: [[0.1, 0.4], [0.18, 1.15], [0.38, 1], [0.64, 0.5], [0.8, 0.68], [0.94, 0.62], [1.1, 0.3], [1.24, 0]],
      pluck: [[0.6, 0], [0.64, 0.7], [0.95, 0.12], [1.24, 0]],
    },
  },
  /** İplik çekilir, ucundaki kıvılcım bulduğunu gözbebeğine getirir: halka sayfaya döner. */
  found: {
    time: 1,
    glyphs: [[0, "loop", 0.05], [0.4, "page", 0]],
    keys: {
      see: [[0.02, 1], [0.8, 1], [1, 0]],
      seeX: [[0.18, 58], [0.4, 0, IN], [1, 0]],
      seeY: [[0.18, -15], [0.4, 0, IN], [1, 0]],
      lid: [[0.08, -0.15, OUT], [0.4, -0.1], [0.8, -0.05], [1, 0]],
      brow: [[0.08, 1.4, OUT], [0.4, 0.7], [0.8, 0.5], [1, 0]],
      roll: [[0.1, 0.05, OUT], [0.4, -0.02], [0.6, 0]],
      squash: [[0.37, 0], [0.42, -0.05, OUT], [0.52, 0.03], [0.64, 0]],
      pupil: [[0.1, -0.05], [0.38, 0.05], [0.46, 0.24, OUT], [0.84, 0.22], [1, 0]],
      smile: [[0.42, 0], [0.56, 0.6, OUT], [0.82, 0.5], [1, 0]],
      glow: [[0.36, 0], [0.44, 1.3, OUT], [1, 0]],
      glyph: [[0.06, 1], [0.86, 1], [1, 0]],
      reel: [[0.05, 1], [0.34, 1], [0.42, 0]],
      // Halka ipliği sardıkça küçülür, kıvılcım varınca sayfa olup açılır.
      pop: [[0.24, 0], [0.395, -0.85, IN], [0.405, -0.85], [0.52, 0.14, OUT], [0.66, 0]],
      cast: [[0.001, 1.6], [0.12, 1.06], [0.4, 0, IN]],
      loft: [[0.03, 0.1], [0.09, -0.25, OUT], [0.4, 0]],
      pluck: [[0.04, 1.3, OUT], [0.2, 0.5], [0.4, 0]],
    },
    waves: [[0.4, { speed: 1150, wide: 160, power: 1, push: 240, line: 0.5 }]],
  },
  /** Halka soru işaretine açılır, başını yana eğer; noktasından sıçrayan kıvılcım düğmelere iner. Cevabı bekler. */
  ask: {
    time: 1.3,
    hold: 1,
    spark: point,
    touch: ASKED[1],
    glyphs: [[0.03, "ask", 0.24]],
    keys: {
      see: [[0.08, 1], [0.86, 1], [1, 0]],
      seeY: [[0.34, 0], [0.62, 22], [0.7, 22], [0.84, 0]],
      roll: [[0.12, -0.012], [0.32, 0.075, OUT], [1, 0.062], [1.3, 0]],
      brow: [[0.1, 0.2], [0.28, 1.25, OUT], [1, 0.9], [1.3, 0]],
      lid: [[0.24, -0.07], [1, -0.05], [1.3, 0]],
      near: [[0.3, 0.03], [1, 0.03], [1.3, 0]],
      pupil: [[0.18, 0.24, OUT], [1, 0.22], [1.3, 0]],
      glyph: [[0.06, 1], [1, 1], [1.05, 1], [1.28, 0]],
      pop: [[0.001, -0.7], [0.16, 0.08, OUT], [0.28, 0]],
      hop: [[0.2, -16], [0.28, 0, IN], [0.35, -11, OUT], [0.43, 0, IN]],
      sky: [[0.4, -0.22], [1, -0.22], [1.3, 0]],
      flow: [[0.4, -0.4], [1, -0.4], [1.3, 0]],
    },
  },
  /** Onaylandı: ışık düğmeden göze döner, soru işareti doğrulup onay olur. */
  yes: {
    time: 0.95,
    spark: come,
    glyphs: [[BACK - 0.02, "check", 0.18]],
    keys: {
      see: [[0.05, 1], [0.8, 1], [0.95, 0]],
      seeY: [[0.06, 22, OUT], [BACK, 2], [0.95, 0]],
      pupil: [[0.3, 0.25], [0.8, 0.22], [0.95, 0]],
      lid: [[0.1, 0.03], [BACK, 0.03], [0.34, -0.07, OUT], [0.9, 0]],
      rise: [[BACK, 0], [0.34, 11, OUT], [0.5, -4], [0.66, 0]],
      squash: [[BACK, 0], [0.31, -0.035, OUT], [0.44, 0.02], [0.58, 0]],
      smile: [[BACK, 0], [0.4, 0.7, OUT], [0.76, 0.6], [0.95, 0]],
      brow: [[BACK, 0.3], [0.36, 0.7, OUT], [0.92, 0]],
      glow: [[BACK - 0.02, 0], [0.32, 1.2, OUT], [0.95, 0]],
      glyph: [[0.02, 1], [0.8, 1], [0.95, 0]],
      pop: [[0.3, 0], [0.42, 0.16, OUT], [0.56, 0]],
    },
    waves: [[BACK, { speed: 1250, wide: 160, power: 1, push: 260, line: 0.55 }]],
  },
  /** Vazgeçildi: soru işareti düz bir çizgiye iner ve söner; göz iki yana belli belirsiz başını sallar. */
  no: {
    time: 0.75,
    glyphs: [[0, "flat", 0.26]],
    keys: {
      sway: [[0.12, -9], [0.26, 8], [0.4, -4], [0.54, 0]],
      roll: [[0.12, -0.016], [0.26, 0.014], [0.4, 0]],
      lid: [[0.2, 0.16], [0.4, 0.12], [0.75, 0]],
      brow: [[0.2, -0.2], [0.7, 0]],
      pupil: [[0.02, 0.22], [0.3, 0.1], [0.7, 0]],
      glyph: [[0.02, 1], [0.26, 1], [0.5, 0, EVEN]],
      sky: [[0.02, -0.2], [0.7, 0]],
    },
  },
} as const satisfies Record<Task, Act>;
