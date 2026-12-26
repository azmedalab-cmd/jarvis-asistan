import { add, BONES, both, mix, sub, type Joints, type V } from "../../src/spor/figure";

/**
 * Spor modelinin bedeni. Hareketin doğrusu `figure.ts` içindedir; burada insan gibi durmasını sağlayan eklemler vardır:
 * bel, göğüs, omuz, boyun, ayak ucu. Bir an tek bir sayı listesiyle anlatılır (`Rig`); hareketler (`moves.ts`) bu
 * listeyi doldurur, `solve` onu bedene çevirir. Liste düz olduğu için iki hareketin arası da kolayca karıştırılır.
 *
 * Birim metre ve derecedir; eksenler `figure.ts` ile aynıdır.
 */
type Two<T> = [left: T, right: T];
type Spot = [x: number, y: number, z: number];

export interface Rig {
  pelvis: Spot;
  /** Kalçadan omuza giden çizgi: öne ve kişinin sağına eğikliği */
  lean: number;
  side: number;
  /** Leğenin ve göğsün bu çizgiden ayrılması: öne eğilme (`tuck`, `arch`), leğenin yana yatması (`hip`), sağa dönme */
  tuck: number;
  arch: number;
  hip: number;
  turn: number;
  twist: number;
  /** Omuzların kulağa ve öne gelmesi (metre) */
  shrug: Two<number>;
  round: number;
  /** Başın yere göre duruşu: aşağı, sağa, sağ omza yatık */
  look: Spot;
  /** Bileklerin yeri ve dirseklerin döndüğü yön */
  hands: Two<Spot>;
  elbows: Two<Spot>;
  /** Elin yönü ve kapalılığı (1 yumruk) */
  palms: Two<Spot>;
  grip: Two<number>;
  /** Ayağın yere basan ucunun yeri (parmak kökü), dışa dönüklüğü ve topuğun kalkması */
  feet: Two<Spot>;
  out: Two<number>;
  heel: Two<number>;
  knees: Two<Spot>;
  /** Göğsün doluluğu: -1 boş, 1 dolu */
  breath: number;
}

const rad = (deg: number) => (deg * Math.PI) / 180;
export const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const size = (a: V) => Math.hypot(a[0], a[1], a[2]);
export const unit = (a: V): V => {
  const l = size(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (n: number, min = 0, max = 1) => Math.max(min, Math.min(max, n));

/** Bir beden parçasının yönleri */
export interface Frame {
  right: V;
  up: V;
  front: V;
}
/** Önce öne eğilir (`pitch`), sonra kişinin sağına yatar (`roll`), en son kendi çevresinde sağa döner (`yaw`). */
function frame(pitch: number, roll: number, yaw: number): Frame {
  const [p, r, y] = [rad(pitch), rad(roll), rad(yaw)];
  const front: V = [0, -Math.sin(p), Math.cos(p)];
  const up0: V = [0, Math.cos(p), Math.sin(p)];
  const up = add([Math.sin(r), 0, 0], up0, Math.cos(r));
  const right0 = add([Math.cos(r), 0, 0], up0, -Math.sin(r));
  const turn = (a: V, b: V, s: number) => add([a[0] * Math.cos(y), a[1] * Math.cos(y), a[2] * Math.cos(y)], b, s * Math.sin(y));
  return { up, right: turn(right0, front, -1), front: turn(front, right0, 1) };
}

/** Ayağın ölçüleri: bileğin tabandan yüksekliği, bilekten topuğa ve parmak köküne, parmağın boyu */
export const FOOT = { high: 0.07, back: 0.055, ball: 0.125, toe: 0.07 } as const;
/** Topuğu `heel` kadar kalkmış ayağın bileği */
export function ankleOf([x, y, z]: V, out: number, heel: number): V {
  const [h, o] = [rad(heel), rad(out)];
  const back = -FOOT.ball * Math.cos(h) + FOOT.high * Math.sin(h);
  return [x + Math.sin(o) * back, y + FOOT.high * Math.cos(h) + FOOT.ball * Math.sin(h), z + Math.cos(o) * back];
}
/** Bileği `ankle` yerinde duran ayağın parmak kökü */
export const ballOf = (ankle: V, out: number, heel: number): Spot => [...sub(ankle, ankleOf([0, 0, 0], out, heel))] as Spot;

/** İki kemikli kolun ya da bacağın orta eklemi ve ucu */
function reach(from: V, to: V, bend: V, l1: number, l2: number): [V, V] {
  const line = sub(to, from);
  const d = clamp(size(line), Math.abs(l1 - l2) + 0.001, l1 + l2 - 0.0002);
  const along = unit(line);
  const side = unit(add(bend, along, -dot(bend, along)));
  const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  return [add(add(from, along, x), side, Math.sqrt(Math.max(0, l1 * l1 - x * x))), add(from, along, d)];
}

export interface Trunk {
  chest: V;
  line: V;
  hips: Two<V>;
  shoulders: Two<V>;
  pelvisFrame: Frame;
  chestFrame: Frame;
}
/** Gövde, kollardan önce bulunur: sarkan kol omuzdan ölçülür. */
export function trunkOf(r: Rig): Trunk {
  const line = frame(r.lean, r.side, 0).up;
  const pelvisFrame = frame(r.lean + r.tuck, r.side + r.hip, r.turn);
  const chestFrame = frame(r.lean + r.arch, r.side, r.twist);
  const chest = add(r.pelvis, line, BONES.trunk);
  // Omuz eklemi göğsün tepesinden biraz aşağıdadır; nefes alınca kalkar.
  const lift = -0.03 + 0.008 * r.breath;
  const shoulders = both((s, i): V => add(add(add(chest, chestFrame.right, s * BONES.shoulder), chestFrame.up, lift + r.shrug[i]), chestFrame.front, r.round)) as Two<V>;
  const hips = both((s): V => add(r.pelvis, pelvisFrame.right, s * BONES.hip)) as Two<V>;
  return { chest, line, hips, shoulders, pelvisFrame, chestFrame };
}

/** Kolu omuzdan yönleriyle kurar: `upper` üst kolun, `lower` ön kolun yönü. */
export function swing(r: Rig, i: 0 | 1, upper: V, lower: V, trunk = trunkOf(r)): void {
  const elbow = add(trunk.shoulders[i], unit(upper), BONES.upperArm);
  const wrist = add(elbow, unit(lower), BONES.forearm);
  r.hands[i] = [...wrist] as Spot;
  // Dirseğin omuz ile bilek arasındaki çizgiden ayrıldığı yön; kol dümdüzse geriye.
  const line = unit(sub(wrist, trunk.shoulders[i]));
  const off = sub(elbow, trunk.shoulders[i]);
  const away = add(off, line, -dot(off, line));
  r.elbows[i] = [...(size(away) > 0.004 ? unit(away) : unit(add([0, 0, -1], line, line[2])))] as Spot;
  r.palms[i] = [...unit(lower)] as Spot;
}

/** Omurganın bir yeri: beden kesitinin ortası, yönleri, yarı eni ve yarı derinliği */
export interface Slice extends Frame {
  at: V;
  wide: number;
  deep: number;
}
export interface Body extends Joints {
  pelvisFrame: Frame;
  chestFrame: Frame;
  headFrame: Frame;
  neck: V;
  balls: readonly [V, V];
  palms: readonly [V, V];
  grip: Two<number>;
  breath: number;
  /** Omurganın `k` yeri (0 kalça, 1 omuz çizgisi; dışına da uzanır) */
  spine(k: number): V;
}

export function solve(r: Rig): Body {
  const trunk = trunkOf(r);
  const { chest, line, hips, shoulders, pelvisFrame, chestFrame } = trunk;
  const headFrame = frame(r.look[0], r.look[2], r.look[1]);
  const neck = add(add(chest, chestFrame.up, 0.055), chestFrame.front, -0.006);
  // Boyun, göğüs ile baş arasında bükülür.
  const head = add(add(neck, unit(add(chestFrame.up, headFrame.up, 0.9)), 0.155), headFrame.front, 0.018);
  const arms = both((_, i) => reach(shoulders[i], r.hands[i], r.elbows[i], BONES.upperArm, BONES.forearm));
  const feet = both((_, i) => ankleOf(r.feet[i], r.out[i], r.heel[i]));
  const legs = both((_, i) => reach(hips[i], feet[i], r.knees[i], BONES.thigh, BONES.shin));
  const ahead = both((_, i): V => [Math.sin(rad(r.out[i])), 0, Math.cos(rad(r.out[i]))]);
  const foot = both((_, i): V => add([0, -Math.sin(rad(r.heel[i])), 0], ahead[i], Math.cos(rad(r.heel[i]))));
  const sole = both((_, i): V => add([0, -Math.cos(rad(r.heel[i])), 0], ahead[i], -Math.sin(rad(r.heel[i]))));
  const ankles = both((_, i) => legs[i][1]);
  const balls = both((_, i) => add(add(ankles[i], sole[i], FOOT.high), foot[i], FOOT.ball));
  const bow = BONES.trunk * 0.95;
  return {
    up: line, front: chestFrame.front, chest, pelvis: r.pelvis, shoulders, hips, head, headFrame, pelvisFrame, chestFrame, neck, balls,
    elbows: both((_, i) => arms[i][0]),
    wrists: both((_, i) => arms[i][1]),
    hands: both((_, i) => add(arms[i][1], unit(r.palms[i]), BONES.hand)),
    palms: both((_, i) => unit(r.palms[i])),
    knees: both((_, i) => legs[i][0]),
    ankles,
    heels: both((_, i) => add(add(ankles[i], sole[i], FOOT.high), foot[i], -FOOT.back)),
    // Kalkan ayağın parmakları yerde düz kalır.
    toes: both((_, i) => add(balls[i], unit(mix(foot[i], ahead[i], r.heel[i] > 0 ? 0.9 : 0)), FOOT.toe)),
    grip: r.grip,
    breath: r.breath,
    // Leğenin ve göğsün yönüne uyan eğri: bel içeri, sırt dışarı kavislidir.
    spine: (k) => {
      if (k < 0) return add(r.pelvis, pelvisFrame.up, k * BONES.trunk);
      if (k > 1) return add(chest, chestFrame.up, (k - 1) * BONES.trunk);
      const [a, b] = [k * k * k, k * k];
      const p = add(mix(r.pelvis, chest, 3 * b - 2 * a), pelvisFrame.up, (a - 2 * b + k) * bow);
      return add(p, chestFrame.up, (a - b) * bow);
    },
  };
}

// ---- Düz liste: karıştırma ve yumuşatma ----

const flat = (r: Rig): number[] => [
  ...r.pelvis, r.lean, r.side, r.tuck, r.arch, r.hip, r.turn, r.twist, ...r.shrug, r.round, ...r.look, ...r.hands[0], ...r.hands[1], ...r.elbows[0], ...r.elbows[1],
  ...r.palms[0], ...r.palms[1], ...r.grip, ...r.feet[0], ...r.feet[1], ...r.out, ...r.heel, ...r.knees[0], ...r.knees[1], r.breath,
];
function shape(n: number[]): Rig {
  let at = 0;
  const one = () => n[at++]!;
  const two = (): Two<number> => [one(), one()];
  const spot = (): Spot => [one(), one(), one()];
  const spots = (): Two<Spot> => [spot(), spot()];
  return {
    pelvis: spot(), lean: one(), side: one(), tuck: one(), arch: one(), hip: one(), turn: one(), twist: one(), shrug: two(), round: one(), look: spot(), hands: spots(), elbows: spots(),
    palms: spots(), grip: two(), feet: spots(), out: two(), heel: two(), knees: spots(), breath: one(),
  };
}

export const blend = (a: Rig, b: Rig, k: number): Rig => {
  if (k <= 0) return a;
  if (k >= 1) return b;
  const to = flat(b);
  return shape(flat(a).map((v, i) => v + (to[i]! - v) * k));
};

/**
 * Zamanı verilmiş duruşların içinden geçen yol. Eğri her sayıda tek yönlü kalır: iki duruşta da aynı yerde duran el ya
 * da ayak arada kaymaz, öbürleri duruşlarda takılmadan akar.
 */
export function path(keys: readonly { at: number; rig: Rig }[], t: number): Rig {
  const last = keys.length - 1;
  if (t <= keys[0]!.at) return keys[0]!.rig;
  if (t >= keys[last]!.at) return keys[last]!.rig;
  const n = keys.findIndex((k) => k.at > t) - 1;
  const [a, b] = [keys[n]!, keys[n + 1]!];
  const around = [keys[n - 1], a, b, keys[n + 2]].map((k) => k && { at: k.at, v: flat(k.rig) });
  const h = b.at - a.at;
  const s = (t - a.at) / h;
  const [h00, h10, h01, h11] = [(1 + 2 * s) * (1 - s) ** 2, s * (1 - s) ** 2, s * s * (3 - 2 * s), s * s * (s - 1)];
  const slope = (i: number, x: number): number => {
    const [p, q, r] = [around[i - 1], around[i]!, around[i + 1]];
    if (!p || !r) return 0;
    const [d1, d2] = [(q.v[x]! - p.v[x]!) / (q.at - p.at), (r.v[x]! - q.v[x]!) / (r.at - q.at)];
    return d1 * d2 <= 0 ? 0 : (3 * (q.at - p.at + (r.at - q.at))) / ((2 * (r.at - q.at) + (q.at - p.at)) / d1 + ((r.at - q.at) + 2 * (q.at - p.at)) / d2);
  };
  return shape(around[1]!.v.map((v, x) => h00 * v + h10 * h * slope(1, x) + h01 * around[2]!.v[x]! + h11 * h * slope(2, x)));
}

/** Hareket birden değişince eski duruş atlamaz: aradaki fark, hızıyla birlikte kısa sürede erir. */
export class Ease {
  private gap?: number[] | undefined;
  private speed: number[] = [];
  private seen: number[][] = [];
  private left = 0;
  private long = 1;
  private broken = false;

  /** Bundan sonraki duruş başka bir hareketten gelecek; geçiş `long` saniye sürer. */
  cut(long: number): void {
    this.broken = this.seen.length > 0;
    this.long = long;
  }
  step(rig: Rig, dt: number): Rig {
    const now = flat(rig);
    if (this.broken) {
      const [before, last] = [this.seen[0]!, this.seen.at(-1)!];
      this.gap = last.map((v, i) => v - now[i]!);
      this.speed = last.map((v, i) => (dt > 0 && this.seen.length > 1 ? (v - before[i]!) / dt : 0));
      this.left = this.long;
      this.broken = false;
    }
    let out = now;
    if (this.gap && this.left > 0) {
      this.left -= dt;
      const s = clamp(1 - this.left / this.long);
      // Başta eski hızıyla sürer, sonda sıfırda durur (beşinci dereceden eğri).
      const [k, m] = [1 - s * s * s * (10 - 15 * s + 6 * s * s), s * (1 - s) ** 3 * (1 + 3 * s)];
      out = now.map((v, i) => v + this.gap![i]! * k + clamp(this.speed[i]! * this.long, -Math.abs(this.gap![i]!) * 3 - 0.02, Math.abs(this.gap![i]!) * 3 + 0.02) * m);
    }
    this.seen.push(out);
    if (this.seen.length > 2) this.seen.shift();
    return shape(out);
  }
}
