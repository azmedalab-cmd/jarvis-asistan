import { EVEN, IN, OUT, type Act } from "./act";
import { DREAMING, FAN } from "./forms";

/** Bir anlık duygular. `greet` kullanıcıyı görüp tanımaktır; uyku bir hâldir (`look.ts`, `asleep`). */
export type Feeling = "joy" | "curious" | "surprised" | "shy" | "proud" | "greet" | "thrill";
/** Kişilikler: sadık menajer, şakacı dost, ciddi asistan, koç */
export type Tone = "manager" | "friend" | "serious" | "coach";

/** Kişiliğin duyguyu yaşayışı: hareketin büyüklüğü ve hızı */
const TONES: Record<Tone, { size: number; speed: number }> = {
  manager: { size: 0.85, speed: 1 },
  friend: { size: 1.12, speed: 1.05 },
  serious: { size: 0.45, speed: 0.9 },
  coach: { size: 1.1, speed: 1.28 },
};

/**
 * Duyguların çizelgeleri. Hepsinin kuruluşu aynıdır: kısa bir hazırlık, hareket, yerine oturma. Değerler olağan hâlin
 * üstüne eklenir. `seeX`, `roll` ve `sway` hareketin yönüne göre aynalanır (`Velmor.feel`).
 */
const ACTS = {
  /** Gözü güler: çömelip bir kez sıçrar, tozlar çevresinde bir tur atar. */
  smile: {
    time: 1.7,
    keys: {
      squash: [[0.1, -0.05], [0.26, 0.06, OUT], [0.44, -0.032], [0.62, 0]],
      rise: [[0.1, 8], [0.28, -22, OUT], [0.46, 3], [0.64, 0]],
      smile: [[0.12, 0.25], [0.3, 1.25, OUT], [1.1, 1.15], [1.7, 0]],
      lid: [[0.12, 0.12], [0.3, 0.14], [1.1, 0.12], [1.6, 0]],
      brow: [[0.3, 0.8, OUT], [1, 0.5], [1.6, 0]],
      pupil: [[0.1, -0.06], [0.34, 0.17, OUT], [1.1, 0.13], [1.7, 0]],
      glow: [[0.12, 0], [0.3, 1.3, OUT], [1.7, 0]],
      orbit: [[0.12, 0], [0.32, 2.6], [1, 1.6], [1.7, 0]],
    },
    waves: [[0.2, { speed: 1050, wide: 180, power: 1.2, push: 260, line: 0.55 }]],
  },
  /** Bir kez sıçrar, gözünü sevinçle yumar, gülümseyerek açar. */
  delight: {
    time: 2,
    keys: {
      squash: [[0.1, -0.055], [0.26, 0.06, OUT], [0.46, -0.035], [0.66, 0]],
      rise: [[0.1, 8], [0.28, -26, OUT], [0.48, 4], [0.68, 0]],
      lid: [[0.1, 0.12], [0.24, 1, OUT], [0.86, 1], [1.1, -0.07, OUT], [2, 0]],
      smile: [[0.1, 0.5], [0.26, 3, OUT], [0.84, 3], [1.08, 1], [1.5, 0.85], [2, 0]],
      brow: [[0.28, 0.9, OUT], [0.9, 0.6], [2, 0]],
      pupil: [[0.8, 0], [1.1, 0.16], [2, 0]],
      glow: [[0.8, 0], [1.1, 1.3], [2, 0]],
      line: [[0.12, 0], [0.28, 0.18, OUT], [1.4, 0]],
      orbit: [[0.12, 0], [0.32, 2.4], [0.9, 1.6], [1.8, 0]],
      sky: [[0.12, 0], [0.4, 0.3], [1.8, 0]],
    },
    waves: [[0.2, { speed: 1100, wide: 180, power: 1.2, push: 320, line: 0.65 }]],
  },
  /** Sevinçten kapanan göz: kapaklar yukarı kavislenir, iki kez zıplar, sonra ışıl ışıl açılır. */
  beam: {
    time: 2.1,
    keys: {
      squash: [[0.1, -0.065], [0.25, 0.075, OUT], [0.45, -0.05], [0.6, 0.05, OUT], [0.79, -0.035], [0.98, 0]],
      rise: [[0.1, 10], [0.28, -34, OUT], [0.46, 5], [0.62, -20, OUT], [0.8, 3], [0.98, 0]],
      roll: [[0.1, 0], [0.28, -0.055], [0.62, 0.055], [1, 0]],
      lid: [[0.1, 0.12], [0.22, 1, OUT], [1.12, 1], [1.4, -0.09, OUT], [2.1, 0]],
      smile: [[0.1, 0.5], [0.24, 3, OUT], [1.1, 3], [1.38, 0.8], [2.1, 0]],
      brow: [[0.26, 1, OUT], [1.1, 0.7], [2.1, 0]],
      pupil: [[1, 0], [1.4, 0.18], [2.1, 0]],
      glow: [[1.05, 0], [1.4, 1.5], [2.1, 0]],
      line: [[0.12, 0], [0.28, 0.22, OUT], [1.6, 0]],
      orbit: [[0.12, 0], [0.32, 3], [1.1, 2], [2, 0]],
      sky: [[0.12, 0], [0.4, 0.35], [1.9, 0]],
    },
    waves: [[0.2, { speed: 1150, wide: 180, power: 1.4, push: 420, line: 0.7 }], [0.55, { speed: 1000, wide: 170, power: 0.8, push: 200, line: 0.4 }]],
  },
  /** Başını eğip yaklaşır, bir bakar; sonra gözünü kısıp bir daha, daha dikkatli bakar. */
  curious: {
    time: 2,
    keys: {
      see: [[0.06, 1], [1.4, 1], [1.75, 0]],
      seeX: [[0.07, 66, OUT], [0.66, 66], [0.72, 34, OUT], [1.4, 34], [1.75, 0]],
      seeY: [[0.07, -8, OUT], [0.66, -8], [0.71, 6, OUT], [1.4, 6], [1.75, 0]],
      roll: [[0.32, 0.1], [0.64, 0.1], [0.95, -0.045], [1.4, -0.045], [1.9, 0]],
      near: [[0.36, 0.055], [0.66, 0.055], [1, 0.1], [1.4, 0.1], [1.95, 0]],
      brow: [[0.16, 1.25, OUT], [0.66, 1.1], [0.9, 0.35], [1.4, 0.35], [1.9, 0]],
      lid: [[0.16, -0.08], [0.66, -0.08], [0.86, 0.17], [1.4, 0.17], [1.8, 0]],
      pupil: [[0.3, 0.16], [0.66, 0.16], [0.9, -0.14], [1.4, -0.14], [1.9, 0]],
      glow: [[0.3, 0.5], [1.4, 0.6], [1.9, 0]],
      wind: [[0.3, 110], [0.7, 90], [1.4, 30], [1.9, 0]],
    },
  },
  /** Yerinden sıçrar, gözbebeği küçülür; gördüğüne inanamayıp iki kez kırpar. */
  surprised: {
    time: 1.5,
    keys: {
      lid: [[0.06, -0.21, OUT], [0.42, -0.2], [1.2, 0]],
      brow: [[0.07, 1.9, OUT], [0.5, 1.5], [1.4, 0]],
      squash: [[0.07, 0.095, OUT], [0.2, -0.03], [0.34, 0]],
      near: [[0.07, 0.075, OUT], [0.5, 0.035], [1.4, 0]],
      rise: [[0.07, -16, OUT], [0.5, -7], [1.3, 0]],
      pupil: [[0.07, -0.44, OUT], [0.34, -0.38], [0.85, 0.16], [1.5, 0]],
      line: [[0.06, 0.4, OUT], [0.7, 0]],
      glow: [[0.06, 1.2, OUT], [1.2, 0]],
      sky: [[0.06, 0.5, OUT], [1.2, 0]],
      flow: [[0.1, 1], [0.24, -0.95], [0.85, -0.95], [1.4, 0]],
    },
    waves: [[0.01, { speed: 1800, wide: 200, power: 1.3, push: 1300, fade: 0.42, line: 0.7 }]],
    blinks: [[0.5, 0.8], [0.82, 0.8]],
  },
  /** Önünde bir ip kopar: gözü açılır, geri çekilir, tozlar savrulur. Kısadır; ardından `joy` gelir. */
  thrill: {
    time: 0.95,
    keys: {
      lid: [[0.05, -0.16, OUT], [0.42, -0.13], [0.95, 0]],
      brow: [[0.06, 1.6, OUT], [0.45, 1.1], [0.95, 0]],
      near: [[0.07, 0.045, OUT], [0.45, 0.03], [0.95, 0]],
      rise: [[0.07, -34, OUT], [0.45, -20], [0.95, 0]],
      pupil: [[0.06, -0.3, OUT], [0.3, -0.24], [0.95, 0]],
      glow: [[0.06, 1.4, OUT], [0.95, 0]],
      line: [[0.06, 0.3, OUT], [0.6, 0]],
      sky: [[0.08, 0.7, OUT], [0.95, 0]],
    },
    waves: [[0.01, { speed: 1700, wide: 210, power: 1.6, push: 1100, fade: 0.45 }]],
  },
  /** Gözünü kaçırır, yanağı kızarır, bir ara kaçamak bakar, tatlı tatlı gülümser. */
  shy: {
    time: 2.4,
    keys: {
      shy: [[0.35, 1], [1.7, 1], [2.4, 0]],
      see: [[0.08, 1], [1.85, 1], [2.2, 0]],
      seeX: [[0.1, -36, OUT], [0.98, -36], [1.04, 3, OUT], [1.36, 3], [1.42, -31, OUT], [1.85, -31], [2.2, 0]],
      seeY: [[0.1, 19, OUT], [0.98, 19], [1.04, -1, OUT], [1.36, -1], [1.42, 17, OUT], [1.85, 17], [2.2, 0]],
      lid: [[0.25, 0.3], [0.98, 0.34], [1.08, 0.16], [1.36, 0.18], [1.5, 0.34], [2.3, 0]],
      tilt: [[0.35, 0.95], [1.7, 0.95], [2.3, 0]],
      smile: [[0.5, 0.35], [1, 0.4], [1.3, 0.75], [1.8, 0.6], [2.4, 0]],
      brow: [[0.35, 0.3], [1.05, 0.7], [1.5, 0.3], [2.3, 0]],
      roll: [[0.4, 0.055], [1.7, 0.055], [2.3, 0]],
      near: [[0.35, -0.035], [1.7, -0.035], [2.4, 0]],
      rise: [[0.35, 10], [1.7, 9], [2.4, 0]],
      sky: [[0.4, -0.25], [1.6, -0.25], [2.4, 0]],
      flow: [[0.4, -0.45], [1.6, -0.45], [2.4, 0]],
      fall: [[0.4, 60], [1.5, 44], [2.3, 0]],
    },
  },
  /** Doğrulup göğsünü gerer; tozlar arkasında tavus kuşu gibi açılır, üstünden bir parıltı geçer. Ağır, hoşnut bir kırpma. */
  proud: {
    time: 3.1,
    form: FAN,
    keys: {
      rise: [[0.14, 5], [0.62, -15], [1.9, -14], [2.6, 0]],
      near: [[0.14, -0.012], [0.62, 0.04], [1.9, 0.04], [2.6, 0]],
      squash: [[0.14, -0.02], [0.6, 0.02], [1.9, 0.02], [2.5, 0]],
      lid: [[0.5, 0.29], [1.9, 0.29], [2.6, 0]],
      smile: [[0.55, 0.62], [1.95, 0.62], [2.6, 0]],
      tilt: [[0.5, -0.3], [1.9, -0.3], [2.5, 0]],
      brow: [[0.55, 0.65], [1.9, 0.6], [2.6, 0]],
      order: [[0.1, 0], [0.75, 1], [1.8, 1], [3, 0]],
      scan: [[0.62, -1000], [1.4, 1000, EVEN], [3.1, 1000]],
      glint: [[0.78, 0], [1.24, 1, EVEN], [1.25, 0]],
      glow: [[0.6, 1], [1.9, 0.9], [2.6, 0]],
      sky: [[0.7, 0.3], [1.8, 0.3], [2.6, 0]],
    },
    blinks: [[1.42, 1.9]],
  },
  /** Kullanıcıyı görür: kapağı titreyip açılır, göz onu bulur, gözbebeği büyür, ışıklar gözden dışarı yanar. */
  greet: {
    time: 2.4,
    keys: {
      lid: [[0.08, 0.1], [0.2, 0.36], [0.3, 0], [0.42, 0.32], [0.57, -0.14, OUT], [1.1, -0.04], [2.2, 0]],
      brow: [[0.42, 0], [0.57, 1.15, OUT], [1.1, 0.45], [2.2, 0]],
      pupil: [[0.44, -0.24], [0.66, -0.22], [1.1, 0.22], [1.8, 0.2], [2.4, 0]],
      smile: [[0.75, 0], [1.15, 0.85], [1.8, 0.8], [2.4, 0]],
      near: [[0.5, 0], [0.7, 0.06, OUT], [1.6, 0.045], [2.4, 0]],
      rise: [[0.5, 3], [0.66, -17, OUT], [1, -4], [2, 0]],
      squash: [[0.5, -0.035], [0.65, 0.055, OUT], [0.86, 0]],
      glow: [[0.5, 0], [0.7, 1.5, OUT], [2.3, 0]],
      sky: [[0.5, 0], [0.78, 0.55], [2.3, 0]],
      gather: [[0.1, 1.5], [0.44, 1.5], [0.54, 0]],
    },
    waves: [[0.55, { speed: 1250, wide: 200, power: 1.8, push: 460, line: 0.9 }]],
    // Kedinin sevgisi gibi: ağır bir kırpma
    blinks: [[1.4, 1.7]],
  },
} as const satisfies Record<string, Act>;

/** Şakacı dost tanıyınca ve sevinince ağır kırpma yerine göz kırpar: yanağı kalkar, başı yana düşer. */
const wink = (act: Act, at: number): Act => ({
  ...act,
  blinks: [],
  keys: {
    ...act.keys,
    lid: [...act.keys.lid!.filter(([t]) => t < at), [at, 0], [at + 0.09, 1, OUT], [at + 0.26, 1], [at + 0.5, 0]],
    smile: [...act.keys.smile!.filter(([t]) => t < at), [at, 0.8], [at + 0.1, 2.7, OUT], [at + 0.26, 2.7], [at + 0.6, 0.5], [act.time, 0]],
    roll: [...(act.keys.roll ?? []).filter(([t]) => t < at), [at, 0], [at + 0.12, 0.075, OUT], [at + 0.3, 0.075], [at + 0.7, 0]],
  },
});
const WINKING = wink(ACTS.greet, 1.45);

/** Duygunun o kişilikteki hâli */
export function feeling(name: Feeling, tone: Tone): { act: Act; size: number; speed: number } {
  const { size, speed } = TONES[tone];
  // Ciddi asistan gösteriş yapmaz: yelpaze açılmaz, gözü yeter.
  if (name === "proud" && tone === "serious") return { act: { ...ACTS.proud, form: undefined }, size, speed };
  if (name === "joy") return tone === "serious" ? { act: ACTS.smile, size, speed } : { act: tone === "manager" ? ACTS.delight : ACTS.beam, size: 1, speed };
  if (name === "greet") return tone === "friend" ? { act: WINKING, size: 1, speed: 1 } : { act: ACTS.greet, size: Math.max(0.6, Math.min(1, size)), speed };
  return { act: ACTS[name], size, speed };
}

/** Uykuya dalış: kapağı düşer, irkilip toparlar, bir daha düşer ve kapanır (`asleep` hâli kapağı kapatır, bu onu tutar). */
export const DOZE: Act = {
  time: 3.6,
  keys: {
    lid: [[0.35, -0.62], [0.9, -0.5], [1.35, -0.2], [1.52, -0.62, OUT], [1.9, -0.5], [2.6, -0.16], [2.8, -0.24], [3.6, 0]],
    rise: [[0.35, -10], [1.35, 3], [1.52, -15, OUT], [1.9, -10], [2.7, 3], [3.6, 0]],
    roll: [[0.5, 0], [1.35, 0.035], [1.52, 0, OUT], [2.7, 0.03], [3.6, 0]],
    line: [[0.4, 0.3], [1.6, 0.25], [3.4, 0]],
    sky: [[0.4, 0.45], [1.6, 0.3], [3.6, 0]],
  },
};
/** Uyurken ara sıra bir düş: tozlar yıldız olup dizilir, aralarındaki çizgiler çekilir, resim ortaya çıkınca gülümser. */
export const DREAMS: readonly Act[] = DREAMING.map((form) => ({
  time: 8,
  slow: true,
  form,
  keys: {
    order: [[0.1, 0], [2, 1], [6, 1], [7.6, 0]],
    scan: [[1.7, -60, EVEN], [3.9, 1080], [8, 1080]],
    smile: [[3.7, 0], [4.5, 1], [5.9, 0.9], [7, 0]],
    rise: [[3.8, 0], [4.6, -7], [6, -5], [7.4, 0]],
    brow: [[1.6, 0], [2.3, 0.35], [6, 0.3], [7.4, 0]],
  },
}));

/**
 * Boş beklerken: bir ateşböceği dolanır, göz onu izler. Önüne gelince şaşı bakar, kapağına konunca irkilip kırpar,
 * uçup gidenin ardından gülümser.
 */
export const FIREFLY: Act = {
  time: 6,
  keys: {
    fly: [[0.5, 1], [3.45, 1], [3.6, 1.3], [5.2, 1], [5.8, 0]],
    flyX: [[0.01, -640], [1.1, -250], [1.9, 210], [2.6, 60], [3.3, 6], [3.62, 6], [4.2, 240, OUT], [5.8, 720]],
    flyY: [[0.01, 90], [0.6, -30], [1.3, 130], [2, -80], [2.6, 20], [3.3, -160, OUT], [3.62, -157], [4.1, -215, OUT], [4.9, -60], [5.8, -260]],
    see: [[0.3, 0], [0.7, 1], [5.1, 1], [5.7, 0]],
    lid: [[1, 0], [2.5, -0.07], [3.1, -0.05], [3.5, 0.03], [3.6, 0.03], [3.7, 0], [3.95, -0.14], [4.6, 0.02], [5.8, 0]],
    brow: [[1, 0.2], [2.6, 0.7], [3.4, 0.9], [3.62, 0.3], [3.95, 1.2], [5.8, 0]],
    pupil: [[1.2, 0], [2.5, -0.12], [3.3, -0.3], [3.6, -0.3], [4, 0.14], [5.8, 0]],
    roll: [[0.8, -0.018], [1.9, 0.03], [2.7, 0], [4.3, 0.035], [5.8, 0]],
    squash: [[3.6, 0], [3.68, -0.05, IN], [3.86, 0.045, OUT], [4.05, 0]],
    smile: [[4, 0], [4.5, 0.75], [5.2, 0.6], [5.9, 0]],
  },
  blinks: [[3.6, 1]],
};
