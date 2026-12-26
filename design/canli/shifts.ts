import { OUT, OVER, type Act } from "./act";
import { CODE } from "./forms";

/** Rengin yayılışı: gözden dışarı, dıştan göze, soldan sağa, alttan yukarı (`shaders.ts`, `BACK`) */
export const WAY = { out: 0, back: 1, across: 2, up: 3 } as const;
type Span = readonly [number, number];

/** Moda geçiş: yüzün hareketi, rengin ne zaman ve nasıl yayıldığı, gözün modun hâline ne zaman geçtiği */
export interface Shift extends Act {
  light: Span;
  eye: Span;
  way: number;
  /** Rengin sınırında ışığın parlaması */
  edge: number;
  /** Modun yazısı bu saniyede gelir. */
  text: number;
}

/**
 * Geçiş biçimleri. Modülde mod adı yoktur; hangi modun hangisini kullandığını uygulama verir (`Theme.style`). Hepsi
 * Velmor'un kendi maddesiyle anlatır: göz, iplikler, kutup ışığı, toz.
 *
 * - `bloom` genel geçiştir, her renge uyar: göz bir kez kırpar, renk göz biçiminde bir yankıyla yayılır.
 * - `burst` (Oyun): göz kısılır, ışığı ve tozları içine çeker, sonra patlar; çizgileri art arda dışarı fırlar.
 * - `dim` (Film): salonun ışıkları dıştan göze doğru söner. Göz karanlıkta projektör olur, ışığı başlığa düşer; sonra
 *   renk ağır ağır yayılır.
 * - `grid` (Developer): tozlar satırlara dizilir, göz okudukça satırlar yazılır, renk okuduğu yerden değişir.
 * - `flow` (Yemek): göz keyifle kapanır, önünden buhar kıvrılarak yükselir, renk onunla alttan gelir.
 * - `back` moddan çıkıştır: renk ve yankı dıştan göze toplanır.
 */
export const SHIFTS = {
  bloom: {
    time: 1.15, light: [0.12, 0.66], eye: [0.12, 0.26], way: WAY.out, edge: 0.7, text: 0.42,
    keys: { near: [[0.14, -0.012], [0.4, 0.018, OUT], [1, 0]], glow: [[0.12, 0], [0.32, 0.6], [1.05, 0]] },
    waves: [[0.26, { speed: 1350, wide: 170, power: 1.3, push: 420, line: 0.8 }]],
    blinks: [[0, 2.1]],
  },
  burst: {
    time: 1.3, light: [0.25, 0.62], eye: [0.18, 0.28], way: WAY.out, edge: 1.6, text: 0.34,
    keys: {
      lid: [[0.2, 0.5], [0.25, 0.52], [0.32, -0.17, OUT], [0.75, 0]],
      tilt: [[0.2, -0.5], [0.31, 0]],
      brow: [[0.2, -0.6], [0.33, 1.1, OUT], [1.05, 0]],
      pupil: [[0.23, -0.36], [0.34, 0.32, OUT], [0.58, -0.07], [0.85, 0]],
      near: [[0.23, -0.07], [0.33, 0.1, OUT], [0.6, -0.014], [0.9, 0]],
      glow: [[0.23, 0.7], [0.31, 2.4, OUT], [1, 0]],
      line: [[0.23, -0.1], [0.31, 0.6, OUT], [0.95, 0]],
      spin: [[0.2, -4], [0.3, 15], [1.2, 0]],
      sky: [[0.22, -0.65], [0.34, 0.45], [1.1, 0]],
      gather: [[0.05, 3.4], [0.22, 3.4], [0.26, 0]],
    },
    waves: [
      [0.26, { speed: 2300, wide: 230, power: 3, push: 2300, fade: 0.5, line: 1 }],
      [0.33, { speed: 1900, wide: 170, power: 1, push: 500, fade: 0.45, line: 0.7 }],
      [0.41, { speed: 1500, wide: 170, power: 0.6, push: 200, fade: 0.4, line: 0.45 }],
    ],
  },
  dim: {
    time: 2.4, light: [0.5, 0.6], eye: [0.12, 0.9], way: WAY.out, edge: 0, text: 0.5,
    keys: {
      dark: [[0.5, 1], [1.2, 1], [2.3, 0]],
      beam: [[0.46, 0], [0.74, 1, OUT], [1.35, 1], [2.25, 0]],
      see: [[0.4, 1], [1.5, 1], [1.9, 0]],
      seeY: [[0.4, 8], [1.5, 8], [1.9, 0]],
      rise: [[0.5, 9], [1.3, 7], [2.2, 0]],
      pupil: [[0.55, 0.22], [1.35, 0.22], [2.1, 0]],
      smile: [[0.6, 0.36], [1.4, 0.36], [2.2, 0]],
      line: [[0.5, -0.45], [1.3, -0.45], [2.1, 0]],
      glow: [[0.46, 0], [0.72, 2, OUT], [1.35, 1.8], [2.2, 0]],
      flow: [[0.5, -0.75], [2.3, 0]],
    },
  },
  grid: {
    time: 2, light: [0.2, 1.02], eye: [0.08, 0.34], way: WAY.across, edge: 1.7, text: 0.4, form: CODE,
    keys: {
      // Göz satırı süzmez, okur gibi üç kez sıçrar; iris her sıçrayışta dişli gibi bir adım döner.
      see: [[0.08, 1], [1.06, 1], [1.28, 0]],
      seeX: [[0.13, -60, OUT], [0.36, -60], [0.4, -20, OUT], [0.6, -20], [0.64, 21, OUT], [0.84, 21], [0.88, 60, OUT], [1.06, 60], [1.28, 0]],
      seeY: [[0.13, 5, OUT], [1.06, 5], [1.28, 0]],
      spin: [[0.35, 0], [0.38, 9], [0.45, 0], [0.59, 0], [0.62, 9], [0.69, 0], [0.83, 0], [0.86, 9], [0.93, 0]],
      lid: [[0.16, 0.1], [1.04, 0.1], [1.3, 0]],
      order: [[0.06, 0], [0.42, 1, OUT], [1.5, 1], [2, 0]],
      flow: [[0.3, -0.7], [1.4, -0.7], [2, 0]],
    },
  },
  flow: {
    time: 2.4, light: [0.35, 1.6], eye: [0.55, 0.85], way: WAY.up, edge: 0.9, text: 0.5,
    keys: {
      lid: [[0.45, 1], [0.95, 1], [1.55, 0]],
      smile: [[0.45, 1], [1.05, 1], [1.9, 0]],
      rise: [[0.6, -12], [1, -12], [2, 0]],
      near: [[0.6, 0.022], [1, 0.022], [2, 0]],
      steam: [[0.02, 0], [0.4, 1], [1.5, 1], [2.4, 0]],
      flow: [[0.5, 1.1], [1.3, 1.1], [2.3, 0]],
    },
  },
  back: {
    time: 1.05, light: [0.04, 0.5], eye: [0.42, 0.56], way: WAY.back, edge: 0.8, text: 0.36,
    keys: {
      gather: [[0.12, 0.9], [0.5, 0.9], [0.62, 0]],
      glow: [[0.42, 0], [0.62, 1], [1.05, 0]],
      pupil: [[0.45, 0], [0.64, 0.12, OVER], [1.05, 0]],
    },
    waves: [[0.02, { from: 900, speed: -1900, wide: 190, power: 1, push: -300, fade: 9, line: 0.6 }]],
    blinks: [[0.38, 1.8]],
  },
} as const satisfies Record<string, Shift>;
/** Moda girişte seçilebilenler */
export type Style = Exclude<keyof typeof SHIFTS, "back">;
