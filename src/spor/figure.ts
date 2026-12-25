/**
 * Hareketi doğru yapan insan modelinin iskeleti: eklemlerin yerleri buradan gelir, çizimi `draw.ts` yapar.
 * Model yalnızca gösteri değildir: testlerde kameranın karşısındaki kişinin yerine geçer. Doğru hareketi antrenörün
 * (`coach.ts`) hatasız bulması gerekir; ikisi birbirinden ayrı düşerse test kırılır.
 *
 * Birim metredir. x: aynadaki gibi, kişinin solu eksi, sağı artı · y: yukarı · z: kişinin baktığı yön.
 */
export type V = readonly [x: number, y: number, z: number];

export const add = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a: V, b: V): V => add(a, b, -1);
export const mix = (a: V, b: V, t: number): V => add(a, sub(b, a), t);
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const long = (a: V) => Math.hypot(...a);
const unit = (a: V): V => {
  const l = long(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const rad = (deg: number) => (deg * Math.PI) / 180;
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

/** Ortalama bir yetişkinin kemik boyları (metre) */
export const BONES = { trunk: 0.5, shoulder: 0.18, hip: 0.1, upperArm: 0.29, forearm: 0.26, hand: 0.09, thigh: 0.43, shin: 0.42, neck: 0.1 } as const;

type Pair = readonly [left: V, right: V];
/** Solu (-1) ve sağı (1) aynı kuralla kurar. */
export const both = <T>(make: (side: number, i: 0 | 1) => T): readonly [T, T] => [make(-1, 0), make(1, 1)];
/** Modelin eklemleri. Çiftlerin ilki kişinin solu, ikincisi sağıdır. */
export interface Joints {
  /** Başın ortası ve gövdenin önünün baktığı yön */
  head: V;
  front: V;
  /** Kalçadan omuza doğru yön */
  up: V;
  chest: V;
  pelvis: V;
  shoulders: Pair;
  elbows: Pair;
  wrists: Pair;
  hands: Pair;
  hips: Pair;
  knees: Pair;
  ankles: Pair;
  heels: Pair;
  toes: Pair;
}

/** Kol ya da bacak: ya iki kemiğin yönü verilir ya da ucunun yeri (`to`) ve ekleminin döndüğü yön (`bend`). */
type Limb = { upper: V; lower: V } | { to: V; bend: V };
interface Pose {
  pelvis: V;
  /** Gövdenin öne eğikliği (derece); 0 dik, 90 yüzükoyun */
  lean: number;
  arms: readonly [Limb, Limb];
  legs: readonly [Limb, Limb];
  /** Ayağın topuktan parmağa yönü; verilmezse yere düz basar. */
  feet?: readonly [V, V];
  /** Elin bilekten sonraki yönü; verilmezse ön kolun devamıdır. */
  palms?: V;
}

/** Sarkan kolun öne (`ahead`) ve yana (`out`) kaldırılmış hâli (derece) */
const raised = (side: number, ahead: number, out: number): V => {
  const [f, a] = [rad(ahead), rad(out)];
  return [side * Math.sin(a), -Math.cos(a) * Math.cos(f), Math.cos(a) * Math.sin(f)];
};

/** İki kemikli kolun ucunu istenen yere götürür; dirsek ya da diz `bend` yönüne bükülür. */
function reach(from: V, limb: Limb, l1: number, l2: number): [V, V] {
  if ("upper" in limb) {
    const mid = add(from, unit(limb.upper), l1);
    return [mid, add(mid, unit(limb.lower), l2)];
  }
  const line = sub(limb.to, from);
  const d = clamp(long(line), Math.abs(l1 - l2) + 0.001, l1 + l2 - 0.0001);
  const along = unit(line);
  const side = unit(add(limb.bend, along, -dot(limb.bend, along)));
  const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const mid = add(add(from, along, x), side, Math.sqrt(Math.max(0, l1 * l1 - x * x)));
  return [mid, add(from, along, d)];
}

export function jointsOf(pose: Pose): Joints {
  const l = rad(pose.lean);
  const up: V = [0, Math.cos(l), Math.sin(l)];
  const front: V = [0, -Math.sin(l), Math.cos(l)];
  const chest = add(pose.pelvis, up, BONES.trunk);
  const shoulders = both((s): V => add(chest, [s, 0, 0], BONES.shoulder));
  const hips = both((s): V => add(pose.pelvis, [s, 0, 0], BONES.hip));
  const arms = both((_, i) => reach(shoulders[i], pose.arms[i], BONES.upperArm, BONES.forearm));
  const legs = both((_, i) => reach(hips[i], pose.legs[i], BONES.thigh, BONES.shin));
  const feet = both((_, i) => unit(pose.feet?.[i] ?? [0, 0, 1]));
  // Ayak bileği tabandan ~7 cm yukarıdadır; tabanın yönü ayağın yönüne diktir.
  const sole = both((_, i): V => [0, -feet[i][2], feet[i][1]]);
  return {
    up, front, chest, pelvis: pose.pelvis, shoulders, hips,
    head: add(add(chest, up, BONES.neck + 0.12), front, 0.02),
    elbows: both((_, i) => arms[i][0]),
    wrists: both((_, i) => arms[i][1]),
    hands: both((_, i) => add(arms[i][1], unit(pose.palms ?? sub(arms[i][1], arms[i][0])), BONES.hand)),
    knees: both((_, i) => legs[i][0]),
    ankles: both((_, i) => legs[i][1]),
    heels: both((_, i) => add(add(legs[i][1], sole[i], 0.07), feet[i], -0.05)),
    toes: both((_, i) => add(add(legs[i][1], sole[i], 0.07), feet[i], 0.17)),
  };
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const HANG = (side: number): Limb => ({ upper: raised(side, 2, 7), lower: raised(side, 8, 4) });
/** Hafif açık duran, yere düz basan bacaklar */
const STAND = both((s): Limb => ({ to: [s * 0.13, 0.08, 0], bend: [s * 0.15, 0, 1] }));
const TALL = 0.925;

/** Yerdeki hareketlerde ayak bileğinin yeri; beden onun çevresinde döner. */
const HEEL: V = [0, 0.18, -0.8];
const LEG = BONES.thigh + BONES.shin - 0.002;
const ON_TOES = {
  legs: both((s): Limb => ({ to: [s * 0.1, HEEL[1], HEEL[2]], bend: [0, -1, 0] })),
  feet: both((): V => [0, -1, 0.25]),
};
/** Omuzları `height` yüksekliğinde, dümdüz duran beden */
function prone(height: number): { hips: V; slope: number } {
  const slope = Math.asin((height - HEEL[1]) / (LEG + BONES.trunk));
  return { hips: [0, HEEL[1] + Math.sin(slope) * LEG, HEEL[2] + Math.cos(slope) * LEG], slope: (slope * 180) / Math.PI };
}

export type ExerciseId = "curl" | "squat" | "pushup" | "raise" | "lunge" | "plank";

/** Hareketin `t` anındaki doğru duruşu: 0 başlangıç, 1 en uç nokta */
export const POSES: Record<ExerciseId, (t: number) => Pose> = {
  curl: (t) => ({
    pelvis: [0, TALL, 0], lean: 0, legs: STAND,
    arms: both((s): Limb => ({ upper: raised(s, lerp(0, 6, t), 5), lower: raised(s, lerp(8, 136, t), 3) })),
  }),
  squat: (t) => ({
    pelvis: [0, lerp(TALL, 0.58, t), lerp(0, -0.32, t)], lean: lerp(2, 38, t),
    legs: both((s): Limb => ({ to: [s * 0.17, 0.08, 0], bend: [s * 0.3, 0, 1] })),
    arms: both((s): Limb => ({ upper: raised(s, lerp(4, 82, t), 4), lower: raised(s, lerp(10, 86, t), 0) })),
  }),
  // Topuktan omza dümdüz bir çizgi, ayak ucunun çevresinde iner ve kalkar.
  pushup: (t) => {
    const { hips, slope } = prone(lerp(0.585, 0.37, t));
    return {
      pelvis: hips, lean: 90 - slope, ...ON_TOES, palms: [0, -0.2, 1],
      arms: both((s): Limb => ({ to: [s * 0.29, 0.05, HEEL[2] + 1.27], bend: [s * 0.8, 0.3, -1] })),
    };
  },
  raise: (t) => ({
    pelvis: [0, TALL, 0], lean: 0, legs: STAND,
    arms: both((s): Limb => ({ upper: raised(s, 6, lerp(9, 86, t)), lower: raised(s, 12, lerp(7, 82, t)) })),
  }),
  lunge: (t) => ({
    pelvis: [0, lerp(0.84, 0.52, t), 0], lean: 3,
    legs: [{ to: [-0.1, 0.08, 0.36], bend: [0, 0.2, 1] }, { to: [0.1, lerp(0.17, 0.2, t), -0.42], bend: [0, -0.4, 1] }],
    feet: [[0, 0, 1], [0, -0.85, 0.55]],
    arms: [HANG(-1), HANG(1)],
  }),
  // Dururken yalnızca nefes alır.
  plank: (t) => {
    const { hips, slope } = prone(0.34 + t * 0.006);
    return { pelvis: hips, lean: 90 - slope, ...ON_TOES, arms: both((s): Limb => ({ upper: [0, -1, 0], lower: [s * -0.15, 0, 1] })) };
  },
};

/** Masada oturan; `bent` 0 dik, 1 kambur: gövde öne eğik, baş önde ve aşağıda */
export function seated(bent: number): Joints {
  const j = jointsOf({
    pelvis: [0, 0.52, -0.02], lean: lerp(2, 27, bent),
    legs: both((s): Limb => ({ to: [s * 0.1, 0.08, 0.42], bend: [0, 1, 0.4] })),
    arms: both((s): Limb => ({ to: [s * 0.14, lerp(0.76, 0.72, bent), 0.42], bend: [s * 0.2, -1, -0.4] })),
  });
  return { ...j, head: add(add(j.head, [0, 0, 1], 0.07 * bent), [0, -1, 0], 0.045 * bent) };
}

/** Gövdenin çevresinde döndürür: 0 karşıdan, 90 sağa bakarken yandan (ekrana doğru z artar). */
export function turned([x, y, z]: V, yaw: number): V {
  const a = rad(yaw);
  return [x * Math.cos(a) + z * Math.sin(a), y, -x * Math.sin(a) + z * Math.cos(a)];
}
