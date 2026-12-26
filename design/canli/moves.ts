import { add, POSES, type ExerciseId, type V } from "../../src/spor/figure";
import { ballOf, clamp, lerp, path, swing, trunkOf, unit, type Rig } from "./human";

/**
 * Hareketlerin insan gibi yapılışı. Doğru duruş hep `figure.ts` içindeki `POSES`ten gelir; burada ona bedenin
 * kendiliğinden yaptıkları eklenir: belin kavisi, omuzların oynaması, bakış, topuğun kalkması, nefes ve denge.
 * Hareketlerin arası (`EDGES`) ve dinlenirken yapılanlar (`GESTURES`) zamanı verilmiş duruşlardır.
 */

type Two<T> = [T, T];
type Spot = [number, number, number];
const rad = (deg: number) => (deg * Math.PI) / 180;
const two = <T>(make: (side: number, i: 0 | 1) => T): Two<T> => [make(-1, 0), make(1, 1)];
const spot = (v: V): Spot => [v[0], v[1], v[2]];

/** O an bedenin kendiliğinden yaptıkları */
export interface Live {
  /** Göğsün doluluğu (-1..1) ve zorlanma (0-1) */
  breath: number;
  effort: number;
  /** Dengede kalmak için oynayan kalça (metre) */
  sway: readonly [x: number, z: number];
  /** Ağırlığın bir bacağa verilmesi: -1 sol, 1 sağ */
  weight: number;
  /** Bakışın eklenen payı: aşağı ve sağa (derece) */
  gaze: readonly [down: number, right: number];
}
export const STILL: Live = { breath: 0, effort: 0, sway: [0, 0], weight: 0, gaze: [0, 0] };

/** Aşağı sarkan kolun öne (`ahead`) ve yana (`out`) kaldırılmış hâli (derece) */
const raised = (side: number, ahead: number, out: number): V => {
  const [f, a] = [rad(ahead), rad(out)];
  return [side * Math.sin(a), -Math.cos(a) * Math.cos(f), Math.cos(a) * Math.sin(f)];
};

/** Ayakta, kolları yanında; öbür duruşlar bundan başlar. */
function base(): Rig {
  return {
    pelvis: [0, 0.925, 0], lean: 0, side: 0, tuck: 9, arch: -5, hip: 0, turn: 0, twist: 0, shrug: [0, 0], round: -0.004, look: [3, 0, 0],
    hands: two(() => [0, 0, 0]), elbows: two(() => [0, 0, -1]), palms: two(() => [0, -1, 0]), grip: [0.35, 0.35],
    feet: two((s) => [s * 0.13, 0.012, 0.125]), out: two((s) => s * 9), heel: [0, 0], knees: two((s) => [s * 0.15, 0, 1]), breath: 0,
  };
}
/** Bedenin kendiliğinden yaptıkları, ayakta duran duruşlara */
function alive(r: Rig, live: Live, much = 1): void {
  const { weight: w } = live;
  r.breath = live.breath;
  r.pelvis[0] += live.sway[0] * much + w * 0.042;
  r.pelvis[2] += live.sway[1] * much;
  r.pelvis[1] -= Math.abs(w) * 0.007;
  // Yük binen bacağın kalçası yükselir, omuzlar ve baş ters yana yatarak dengeler.
  r.hip -= w * 5.5;
  r.side -= w * 1.2;
  r.look[2] += w * 2.2;
  r.shrug[0] += 0.004 * live.effort - w * 0.006;
  r.shrug[1] += 0.004 * live.effort + w * 0.006;
  r.arch -= 0.9 * live.breath;
  r.look[0] += live.gaze[0];
  r.look[1] += live.gaze[1];
  // Baş uzağa bakınca göğüs de biraz döner.
  r.twist += live.gaze[1] * 0.12;
}

type Limb = { upper: V; lower: V } | { to: V; bend: V };
/** Yerdeki hareketlerde parmak kökünün yeri ve topuğun kalkması; beden onun çevresinde döner. */
const TOES = { z: -0.842, y: 0.012, heel: 78 };
/** Topuğu kalkmış ayağın bileği ve ondan omza beden boyu */
const ANKLE = 0.149;
const BODY = 0.846 + 0.5;

/** `t`: hareketin neresinde (0-1). `late`: sarkan ve sallanan yerlerin biraz geriden gelen aynı değeri */
export function pose(id: ExerciseId, t: number, live: Live = STILL, late = t): Rig {
  const p = POSES[id](t);
  const r = base();
  r.pelvis = spot(p.pelvis);
  r.lean = p.lean;
  const arms = (at: number, turn: (upper: V, lower: V, s: number) => [V, V] = (a, b) => [a, b]) => {
    const limbs = POSES[id](at).arms as readonly [Limb, Limb];
    const trunk = trunkOf(r);
    two((s, i) => {
      const limb = limbs[i];
      if ("upper" in limb) swing(r, i, ...turn(limb.upper, limb.lower, s), trunk);
    });
  };
  const stance = (out: number) => {
    const legs = p.legs as readonly [Limb, Limb];
    two((s, i) => {
      const limb = legs[i];
      if (!("to" in limb)) return;
      r.out[i] = s * out;
      r.feet[i] = ballOf(limb.to, r.out[i], 0);
      r.knees[i] = spot(limb.bend);
    });
  };

  if (id === "squat") {
    // Kalça önce geriye gider, sonra iner; kalkarken aynı yoldan döner.
    r.pelvis[2] = lerp(0, -0.32, t ** 0.8);
    stance(13);
    r.knees = two((s) => [s * 0.42, 0, 1]);
    r.tuck = lerp(9, 13, t);
    r.arch = lerp(-5, -13, t);
    r.look = [lerp(3, 12, t), 0, 0];
    r.round = lerp(-0.004, 0.022, late);
    alive(r, live);
    arms(late);
    r.grip = [0.12, 0.12];
  } else if (id === "curl") {
    stance(9);
    r.lean = lerp(0, -1.4, t);
    r.look = [lerp(4, 9, t), 0, 0];
    r.round = -0.008;
    alive(r, live);
    arms(late);
    r.grip = [1, 1];
  } else if (id === "raise") {
    stance(9);
    r.lean = lerp(0, -0.8, t);
    r.shrug = two(() => lerp(0, 0.012, t));
    alive(r, live);
    arms(late);
    r.grip = [1, 1];
  } else if (id === "lunge") {
    r.lean = lerp(2, 5, t);
    r.tuck = lerp(7, 4, t);
    r.look = [lerp(4, 7, t), 0, 0];
    r.feet = [ballOf([-0.1, 0.082, 0.36], -4, 0), [0.1, 0.012, -0.4]];
    r.out = [-4, 3];
    r.heel = [0, lerp(50, 66, t)];
    r.knees = [[-0.05, 0.2, 1], [0.05, -0.4, 1]];
    alive(r, { ...live, weight: 0 }, 1.6);
    // Denge için kollar inerken yana açılır.
    arms(late, (a, b, s) => [[a[0] + s * lerp(0.02, 0.16, late), a[1], a[2]], [b[0] + s * lerp(0.02, 0.1, late), b[1], b[2] + lerp(0.05, 0.16, late)]]);
    r.grip = [0.4, 0.4];
  } else {
    const height = p.pelvis[1] + Math.cos(rad(p.lean)) * 0.5 + (id === "plank" ? 0.004 * live.breath : 0);
    // Üstte kürek kemikleri açılır, inerken birbirine yaklaşır; omuz öne geldiği kadar beden yükselir ki kol tam açılsın.
    lying(r, height + (id === "pushup" ? lerp(0.013, 0, t) : 0), live);
    if (id === "pushup") {
      r.round = lerp(0.014, -0.012, t);
      r.arch = lerp(5, -3, t);
      r.look = [r.lean - lerp(16, 9, t) + live.gaze[0], live.gaze[1], 0];
      const limbs = p.arms as readonly [Limb, Limb];
      two((s, i) => {
        const limb = limbs[i];
        if (!("to" in limb)) return;
        r.hands[i] = spot(limb.to);
        r.elbows[i] = spot(limb.bend);
        r.palms[i] = [s * 0.12, -0.32, 1];
      });
      r.grip = [0, 0];
    } else {
      r.round = 0.012;
      r.arch = 4;
      r.look = [r.lean - 9 + live.gaze[0], live.gaze[1], 0];
      arms(0);
      r.grip = [1, 1];
    }
  }
  return r;
}
/** Ayak uçlarında, omuzları `height` yüksekliğinde dümdüz duran beden */
function lying(r: Rig, height: number, live: Live): void {
  r.feet = two((s) => [s * 0.1, TOES.y, TOES.z]);
  r.out = [0, 0];
  r.heel = [TOES.heel, TOES.heel];
  const slope = Math.asin(clamp((height - ANKLE) / BODY, -1, 1));
  r.pelvis = [live.sway[0], ANKLE + Math.sin(slope) * 0.846, -0.8 + Math.cos(slope) * 0.846];
  r.lean = 90 - (slope * 180) / Math.PI;
  r.knees = two((s) => [s * 0.1, -1, 0.1]);
  r.tuck = 3;
  r.breath = live.breath;
}

// ---- Ayakta dururken ----

type Patch = (r: Rig) => void;
/** Ayakta rahat duruş; `edit` gövdeyi, `arms` kolları değiştirir (kollar gövdeden sonra yerleşir). */
export function stand(live: Live, edit?: Patch, arms?: Patch): Rig {
  const r = base();
  alive(r, live);
  edit?.(r);
  const trunk = trunkOf(r);
  // Kollar gövdeye uymakta biraz gecikir, hafif bükük sarkar.
  two((s, i) => swing(r, i, raised(s, 1, 9 - s * r.side), raised(s, 14, 3), trunk));
  arms?.(r);
  return r;
}
/** Eli bir yere götürür; dirsek `bend` yönüne kırılır. */
const put = (r: Rig, i: 0 | 1, to: V, bend: V, palm: V, grip = 0.35) => {
  r.hands[i] = spot(to);
  r.elbows[i] = spot(bend);
  r.palms[i] = spot(unit(palm));
  r.grip[i] = grip;
};
const onHip = (r: Rig, i: 0 | 1) => {
  const s = i ? 1 : -1;
  const { hips, pelvisFrame: f } = trunkOf(r);
  put(r, i, add(add(add(hips[i], f.right, s * 0.088), f.up, 0.1), f.front, 0.005), [s, 0.05, -0.55], [-s * 0.55, -0.5, 0.75], 0.45);
};
const bothOnHips: Patch = (r) => void two((_, i) => onHip(r, i));

/** Kolu yönleriyle kaldırır (derece): üst kol öne ve yana, ön kol öne ve yana */
const lift = (r: Rig, i: 0 | 1, upper: readonly [ahead: number, out: number], lower: readonly [ahead: number, out: number], grip: number) => {
  const s = i ? 1 : -1;
  swing(r, i, raised(s, ...upper), raised(s, ...lower));
  r.grip[i] = grip;
};
/** Parmak ucunda yükselme */
const rise = (r: Rig, deg: number) => {
  r.heel = [deg, deg];
  r.pelvis[1] += 0.125 * Math.sin(rad(deg));
  r.pelvis[2] += 0.02 * (deg / 20);
};

export interface Script {
  long: number;
  at(u: number, live: Live): Rig;
}
type Key = readonly [at: number, make: (live: Live) => Rig];
const script = (...keys: Key[]): Script => ({ long: keys.at(-1)![0], at: (u, live) => path(keys.map(([at, make]) => ({ at, rig: make(live) })), u) });

export type Gesture = "rest" | "tired" | "wipe" | "joy" | "invite" | "cheer";
/** Dinlenirken ve sevinirken; uzun duranların son duruşu sürer. */
export const GESTURES: Record<Gesture, Script> = {
  rest: script([0, (l) => stand(l)]),
  /** Eller belde, soluk soluğa */
  tired: script([0, (l) => stand(l, (r) => { r.lean += 4; r.look[0] += 6; }, bothOnHips)]),
  /** Koluyla alnını siler. */
  wipe: script(
    [0, (l) => stand(l, undefined, bothOnHips)],
    // Elin önden geçtiği ara duruşlar: dirsek ancak böyle birden dönmez.
    [0.27, (l) => stand(l, (r) => { r.look[0] += 4; }, (r) => { onHip(r, 0); inFront(r); })],
    [0.52, (l) => stand(l, (r) => { r.look[0] += 8; r.look[1] -= 6; }, (r) => { onHip(r, 0); brow(r, 0.055, 0.03); })],
    [1.02, (l) => stand(l, (r) => { r.look[0] += 9; r.look[1] += 8; }, (r) => { onHip(r, 0); brow(r, -0.1, 0.045); })],
    [1.22, (l) => stand(l, (r) => { r.look[0] += 4; }, (r) => { onHip(r, 0); inFront(r); })],
    [1.68, (l) => stand(l, undefined, bothOnHips)],
  ),
  /** “Evet!”: çöker, yumruğunu kaldırır ve kaburgasına çeker. */
  joy: script(
    [0, (l) => stand(l)],
    [0.2, (l) => stand(l, (r) => { r.pelvis[1] -= 0.07; r.pelvis[2] -= 0.05; r.lean += 11; r.look[0] += 10; }, (r) => { lift(r, 0, [-22, 12], [30, 4], 0.9); lift(r, 1, [-26, 14], [58, 2], 1); })],
    [0.44, (l) => stand(l, (r) => { rise(r, 16); r.lean -= 3; r.look[0] -= 8; r.twist -= 12; }, (r) => { lift(r, 0, [-8, 18], [70, 2], 1); lift(r, 1, [104, 24], [160, 2], 1); })],
    [0.7, (l) => stand(l, (r) => { r.pelvis[1] -= 0.055; r.pelvis[2] -= 0.04; r.lean += 9; r.look[0] += 5; r.twist += 9; r.shrug = [0.012, 0.018]; }, (r) => { lift(r, 0, [-24, 17], [86, -6], 1); lift(r, 1, [-26, 20], [112, -8], 1); })],
    [1.02, (l) => stand(l, (r) => { r.pelvis[1] -= 0.03; r.pelvis[2] -= 0.02; r.lean += 5; r.look[0] += 1; r.twist += 6; r.shrug = [0.008, 0.012]; }, (r) => { lift(r, 0, [-20, 16], [80, -5], 1); lift(r, 1, [-22, 19], [106, -7], 1); })],
    [1.5, (l) => stand(l, undefined, bothOnHips)],
  ),
  /** “Hadi” der: elini bakana uzatır, başıyla çağırır. */
  invite: script(
    [0, (l) => stand(l)],
    [0.38, (l) => stand(l, (r) => { r.look[0] += 3; r.lean += 2; }, (r) => { lift(r, 1, [26, 20], [86, 12], 0.05); r.palms[1] = [0.3, 0.42, 0.86]; })],
    [0.7, (l) => stand(l, (r) => { r.look[0] += 12; r.lean += 4; }, (r) => { lift(r, 1, [31, 24], [80, 20], 0); r.palms[1] = [0.36, 0.2, 0.9]; })],
    [1.0, (l) => stand(l, (r) => { r.look[0] -= 2; r.lean += 2; }, (r) => { lift(r, 1, [28, 22], [84, 16], 0.05); r.palms[1] = [0.34, 0.34, 0.88]; })],
    [1.45, (l) => stand(l)],
  ),
  /** Seansın sonu: iki kol havada */
  cheer: script(
    [0, (l) => stand(l)],
    [0.24, (l) => stand(l, (r) => { r.pelvis[1] -= 0.08; r.pelvis[2] -= 0.06; r.lean += 13; r.look[0] += 12; }, (r) => void two((_, i) => lift(r, i, [-30, 14], [10, 8], 0.8)))],
    [0.48, (l) => stand(l, (r) => { rise(r, 14); r.lean -= 1; r.look[0] -= 4; }, (r) => void two((_, i) => lift(r, i, [92, 17], [132, 8], 0.9)))],
    [0.72, (l) => stand(l, (r) => { rise(r, 24); r.lean -= 5; r.look[0] -= 16; }, (r) => void two((_, i) => lift(r, i, [168, 34], [174, 22], 1)))],
    [1.05, (l) => stand(l, (r) => { rise(r, 5); r.lean -= 4; r.look[0] -= 12; }, (r) => void two((_, i) => lift(r, i, [168, 39], [174, 27], 1)))],
  ),
};
function inFront(r: Rig): void {
  put(r, 1, add(trunkOf(r).chest, [0.16, -0.02, 0.3]), [1, -0.4, -0.2], [-0.5, 0.2, 0.7], 0.3);
}
function brow(r: Rig, x: number, up: number): void {
  const { chest } = trunkOf(r);
  put(r, 1, add(chest, [x + 0.075, 0.235 + up, 0.125]), [1, 0.35, 0.1], [-1, 0.05, -0.12], 0.55);
}

// ---- Hareketlerin arası ----

/** Bir hareketin başlangıç duruşu. Ağırlıklı iki hareket aynı yerden, ötekiler kendi yerinden başlar. */
export type Place = "stand" | "wide" | "arms" | "split" | "top" | "elbows";
export const PLACE: Record<ExerciseId, Place> = { squat: "wide", curl: "arms", raise: "arms", lunge: "split", pushup: "top", plank: "elbows" };
/** Her yere yalnızca bir yerden gelinir; bu yüzden yol hep bellidir. */
export const FROM: Record<Exclude<Place, "stand">, Place> = { wide: "stand", arms: "stand", split: "stand", top: "stand", elbows: "top" };

/** Adım: ayak havadayken geçtiği yer */
const foot = (r: Rig, i: 0 | 1, x: number, y: number, z: number, heel: number, out = r.out[i]) => {
  r.feet[i] = [x, y, z];
  r.heel[i] = heel;
  r.out[i] = out;
};
const from = (id: ExerciseId, edit?: Patch) => (l: Live) => {
  const r = pose(id, 0, l);
  edit?.(r);
  return r;
};
const HANDS = { x: 0.29, y: 0.05, z: 0.47 };
const planted = (r: Rig, i: 0 | 1) => put(r, i, [i ? HANDS.x : -HANDS.x, HANDS.y, HANDS.z], [(i ? 1 : -1) * 0.8, 0.3, -1], [(i ? 1 : -1) * 0.12, -0.32, 1], 0);
/** Eller yerdeyken gövde */
const crouch = (l: Live, pelvis: Spot, lean: number, look: number, edit?: Patch): Rig => {
  const r = base();
  r.pelvis = [pelvis[0] + l.sway[0], pelvis[1], pelvis[2]];
  r.lean = lean;
  r.tuck = 4;
  r.arch = 6;
  r.look = [look, 0, 0];
  r.breath = l.breath;
  r.round = 0.02;
  edit?.(r);
  return r;
};
/** Yerdeki ağırlığın yeri; el onu burada kavrar. */
export const LAID: V = [0.3, 0.047, 0.1];
/** Ağırlık bu andan sonra eldedir. */
export const HELD = 0.74;

export const EDGES: Record<Exclude<Place, "stand">, Script> = {
  /** Ayaklarını sırayla açar. */
  wide: script(
    [0, (l) => stand(l)],
    [0.2, (l) => stand({ ...l, weight: 0.75 }, (r) => foot(r, 0, -0.16, 0.04, 0.125, 16, -11))],
    [0.38, (l) => stand({ ...l, weight: 0.1 }, (r) => foot(r, 0, -0.198, 0.012, 0.122, 0, -13))],
    [0.56, (l) => stand({ ...l, weight: -0.7 }, (r) => { foot(r, 0, -0.198, 0.012, 0.122, 0, -13); foot(r, 1, 0.165, 0.04, 0.125, 16, 11); })],
    [0.82, from("squat")],
  ),
  /** Çömelip iki yandaki ağırlıkları alır, sırtı düz kalkar. */
  arms: script(
    [0, (l) => stand(l)],
    [0.3, (l) => stand(l, bend(0.5), (r) => void two((_, i) => lift(r, i, [-6, 13], [4, 10], 0.2)))],
    [0.6, (l) => stand(l, bend(1), (r) => void two((s, i) => put(r, i, [s * LAID[0], 0.15, LAID[2]], [s * 0.4, 0, -1], [0, -1, 0.05], 0.1)))],
    [HELD, (l) => stand(l, bend(1), (r) => void two((s, i) => put(r, i, [s * LAID[0], 0.137, LAID[2]], [s * 0.4, 0, -1], [0, -1, 0.05], 1)))],
    [1.06, (l) => stand(l, bend(0.52), (r) => void two((_, i) => lift(r, i, [-3, 11], [0, 11], 1)))],
    [1.6, from("curl")],
  ),
  /** Bir ayak öne, öbürü arkaya: iki adımda lunge */
  split: script(
    [0, (l) => stand(l)],
    [0.24, (l) => stand({ ...l, weight: 0.85 }, (r) => { foot(r, 0, -0.125, 0.07, 0.27, 24, -6); r.pelvis[2] += 0.03; r.lean += 2; }, (r) => { lift(r, 0, [-10, 9], [6, 3], 0.4); lift(r, 1, [16, 9], [34, 2], 0.4); })],
    [0.5, (l) => stand({ ...l, weight: -0.1 }, (r) => { foot(r, 0, -0.11, 0.012, 0.485, 0, -4); foot(r, 1, 0.13, 0.012, 0.125, 34); r.pelvis = [r.pelvis[0], 0.865, 0.17]; r.lean += 3; }, (r) => { lift(r, 0, [-14, 9], [2, 3], 0.4); lift(r, 1, [20, 9], [38, 2], 0.4); })],
    [0.76, (l) => stand({ ...l, weight: -0.7 }, (r) => { foot(r, 0, -0.11, 0.012, 0.485, 0, -4); foot(r, 1, 0.115, 0.075, -0.14, 52, 5); r.pelvis = [r.pelvis[0] * 0.8, 0.875, 0.16]; r.lean += 5; }, (r) => { lift(r, 0, [4, 12], [20, 3], 0.4); lift(r, 1, [2, 14], [18, 3], 0.4); })],
    [1.05, from("lunge", (r) => { r.pelvis[2] += 0.05; r.pelvis[1] += 0.012; })],
    [1.3, from("lunge")],
  ),
  /** Çömelir, ellerini yere koyar, ayaklarını sırayla geriye atar. */
  top: script(
    [0, (l) => stand(l)],
    [0.5, (l) => crouch(l, [0, 0.52, -0.17], 47, 34, (r) => {
      r.feet = two((s) => [s * 0.13, 0.012, 0.125]);
      r.heel = [22, 22];
      r.knees = two((s) => [s * 0.45, 0, 1]);
      two((s, i) => put(r, i, [s * 0.26, 0.4, 0.41], [s * 0.7, 0.2, -1], [0, -0.75, 0.6], 0.05));
    })],
    [0.86, (l) => crouch(l, [0, 0.45, -0.05], 76, 62, (r) => {
      r.feet = two((s) => [s * 0.13, 0.012, 0.125]);
      r.heel = [48, 48];
      r.knees = two((s) => [s * 0.5, -0.1, 1]);
      two((_, i) => planted(r, i));
    })],
    [1.12, (l) => crouch(l, [0.03, 0.505, -0.035], 82, 68, (r) => {
      r.feet = [[-0.12, 0.1, -0.33], [0.13, 0.012, 0.125]];
      r.heel = [66, 54];
      r.knees = [[-0.2, -0.6, 0.6], [0.5, -0.1, 1]];
      two((_, i) => planted(r, i));
    })],
    [1.36, (l) => crouch(l, [0.025, 0.478, -0.035], 79, 66, (r) => {
      r.feet = [[-0.1, TOES.y, TOES.z], [0.13, 0.012, 0.125]];
      r.heel = [TOES.heel, 58];
      r.knees = [[-0.1, -1, 0.2], [0.45, -0.2, 1]];
      two((_, i) => planted(r, i));
    })],
    [1.62, (l) => crouch(l, [-0.025, 0.48, -0.03], 78, 65, (r) => {
      r.feet = [[-0.1, TOES.y, TOES.z], [0.12, 0.1, -0.36]];
      r.heel = [TOES.heel, 68];
      r.knees = [[-0.1, -1, 0.15], [0.2, -0.7, 0.5]];
      two((_, i) => planted(r, i));
    })],
    [1.88, from("pushup", (r) => { r.pelvis[1] += 0.022; r.pelvis[2] -= 0.01; r.tuck += 5; })],
    [2.2, from("pushup")],
  ),
  /** Kolları sırayla yere indirir; tersi, plank'ten sırayla ellerinin üstüne kalkmaktır. */
  elbows: script(
    [0, from("pushup")],
    [0.34, onOne(0.53, 6, 0.028, (r) => { put(r, 0, [-0.235, 0.14, 0.62], [-0.7, 0.2, -1], [0.1, -0.25, 1], 0.4); planted(r, 1); })],
    [0.68, onOne(0.425, 13, 0.02, (r, down) => { down(0); planted(r, 1); })],
    [1.0, onOne(0.375, 5, -0.022, (r, down) => { down(0); put(r, 1, [0.22, 0.13, 0.64], [0.8, 0.1, -1], [-0.1, -0.25, 1], 0.6); })],
    [1.36, from("plank")],
  ),
};
/** Yerdekine çömelme (0-1): sırt düz, topuk yerde */
const bend = (k: number): Patch => (r) => {
  r.pelvis = [r.pelvis[0], lerp(0.925, 0.388, k), lerp(0, -0.25, k ** 0.75) + r.pelvis[2]];
  r.lean = lerp(0, 53, k ** 0.8);
  r.tuck = lerp(9, 6, k);
  r.arch = lerp(-5, -9, k);
  r.look = [lerp(6, 34, k), 0, 0];
  r.round = 0.014 * k;
  r.knees = two((s) => [s * lerp(0.15, 0.6, k), 0, 1]);
};
/** Yüzükoyun, omuzlar `height` yüksekliğinde, göğüs bir yana dönük; `down` o kolun ön kolunu yere koyar. */
function onOne(height: number, twist: number, x: number, edit: (r: Rig, down: (i: 0 | 1) => void) => void): (l: Live) => Rig {
  return (l) => {
    const r = base();
    lying(r, height, l);
    r.pelvis[0] += x;
    r.twist = twist;
    r.turn = twist * 0.35;
    r.round = 0.015;
    r.arch = 3;
    r.look = [r.lean - 12, 0, 0];
    const plank = pose("plank", 0, l);
    edit(r, (i) => put(r, i, plank.hands[i], plank.elbows[i], plank.palms[i], 1));
    return r;
  };
}

// ---- Tempo ----

/** Kendi temposu (saniye): inişi, en uçta bekleyişi, dönüşü, araya koyduğu soluk. Kas uzarken yavaş, kasılırken canlıdır. */
const TEMPO: Record<ExerciseId, readonly [go: number, hold: number, back: number, rest: number]> = {
  squat: [1.6, 0.12, 1.15, 0.55], curl: [1.1, 0.35, 1.9, 0.4], raise: [1.2, 0.35, 1.8, 0.45], lunge: [1.5, 0.15, 1.2, 0.55], pushup: [1.6, 0.1, 1.0, 0.45], plank: [2, 0, 2, 0],
};
/** İtmesi güçlü, sonu yumuşak; `k` büyüdükçe güç başa kayar. */
const drive = (x: number, k: number): number => {
  const y = 1 - (1 - x) ** k;
  return y * y * (3 - 2 * y);
};
export const cycle = (id: ExerciseId): number => TEMPO[id].reduce((a, b) => a + b, 0);
/** Gösterinin `s` saniyesinde hareketin neresinde (0-1) */
export function tempo(id: ExerciseId, s: number): number {
  const [go, hold, back] = TEMPO[id];
  const at = s % cycle(id);
  const lifting = id === "curl" || id === "raise";
  if (at < go) return drive(at / go, lifting ? 1.25 : 0.95);
  if (at < go + hold) return 1;
  if (at < go + hold + back) return 1 - drive((at - go - hold) / back, lifting ? 0.95 : 1.25);
  return 0;
}
/** Kas gidişte mi kasılıyor (ağırlık kaldırma) yoksa dönüşte mi (çömelme, şınav); nefes o sırada verilir. */
export const lifts = (id: ExerciseId): boolean => id === "curl" || id === "raise";
