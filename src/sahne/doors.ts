import { IN, OUT, OVER, valueAt, type Act, type Key } from "./act";
import { EYE } from "./eye";
import { clamp, mix, smooth } from "./look";
import { bend, ROWS, thread, through, type Thread } from "./thread";
import type { Point, Wire } from "./wire";

/** Gözün içinden açılan bölümler */
export type Door = "atolye" | "spor" | "oyun" | "sohbet" | "ayarlar";
/** Ekrandaki bir kutu (CSS pikseli) */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** Gözün yeri: gözbebeğinin ortası ve ölçüsü (bir birim kaç CSS pikseli) */
export interface Seat {
  x: number;
  y: number;
  scale: number;
}
/** Kapının bir karede bildikleri. Bütün ölçüler CSS pikselidir. */
export interface Sight {
  t: number;
  w: number;
  h: number;
  /** Çıkılan ve varılan göz */
  from: Seat;
  seat: Seat;
  /** Büyük gözün gözbebeği: ortası ve yarıçapı. İçinden geçilince yarıçapı sonsuzdur. */
  hole: { x: number; y: number; r: number };
  /** Öbür ekranın, kapının kuracağı kutuları: modelin yeri, oyun kartları, sohbet paneli */
  spots: readonly Box[];
  /** Kapının bekleyerek geçirdiği süre */
  wait: number;
  /** Kapı kapanıyor: `t` geriye akar. */
  back?: boolean;
}
/** Altın halka: gözbebeğinin ses halkasıdır; odayı kurar, sonra köşedeki gözün irisi olur. */
export interface Hoop {
  x: number;
  y: number;
  out: number;
  in: number;
  show: number;
  hot: number;
  fibre: number;
}
type Span = readonly [number, number];
export interface Plan {
  /** Gözün içinden geçiş ya da gözün yeni yerine süzülmesi */
  dive?: Span;
  glide?: Span;
  /** Öbür ekranın yazıları bu saniyede gelir; o andan sonra kullanılabilir. */
  show: number;
  /** Bu saniyede öbür ekranın içi hazır değilse kapı bekler; hazır olunca içerik ışık düzlemiyle belirir. */
  hold?: number;
  /** Köşedeki gözün açılması */
  wake?: Span;
  time: number;
  /** Gözün kapı açılırkenki yüzü */
  face: Act;
  /** Kapının ışıktan çizgileri; altın halkanın o anki yerini verir. */
  draw(wire: Wire, sight: Sight): Hoop | undefined;
}

const LOOP = 46;
const LINE = 3.5;
const TAU = Math.PI * 2;
const part = (t: number, [a, b]: Span) => clamp((t - a) / (b - a));
const log = (a: number, b: number, k: number) => Math.exp(mix(Math.log(a), Math.log(b), k));
/** Çizginin yarı eni: gözün yanında gözün ölçüsüyle, odada ince */
const line = (s: Sight, k: number, thin = 1.6) => mix(LINE * s.from.scale, thin, k);

/** İki ölçünün küçüğü; birinden öbürüne geçerken sıçramaz. */
const least = (a: number, b: number) => a / (1 + (a / b) ** 4) ** 0.25;
/** Yarıçapı `r` olan bir şeyin gözbebeğinden taşmadan hedefine en çok yaklaşabildiği yer */
function within({ hole }: Sight, x: number, y: number, r: number): [number, number] {
  const far = Math.hypot(x - hole.x, y - hole.y) || 1;
  const k = least(1, Math.max(0.001, hole.r * 0.94 - r) / far);
  return [hole.x + (x - hole.x) * k, hole.y + (y - hole.y) * k];
}
/** Halka köşedeki yerine kavislenerek uçar, varırken irise dönüşür. `lift`: kavisin yüksekliği */
function fly({ t, seat }: Sight, from: Hoop, span: Span, lift: number): Hoop {
  const u = part(t, span);
  const k = mix(u, smooth(u), 0.7);
  const land = smooth((u - 0.45) / 0.55);
  return {
    x: mix(from.x, seat.x, k), y: mix(from.y, seat.y, k) - lift * 4 * k * (1 - k),
    out: mix(from.out, EYE.iris.r * seat.scale, land), in: mix(from.in, EYE.pupil.r * 1.1 * seat.scale, land),
    show: 1, hot: 0.35 * (1 - land), fibre: land,
  };
}
/** Uçan halkanın arkasındaki ışık; `path` geçmişteki yerini verir. Halka yavaşladıkça söner. */
function tail(wire: Wire, t: number, path: (t: number) => Hoop): void {
  const head = path(t);
  let [x, y] = [head.x, head.y];
  const before = path(t - 0.05);
  const fast = smooth((Math.hypot(x - before.x, y - before.y) - head.out * 0.5) / (head.out * 1.5));
  for (let i = 1; i <= 8; i++) {
    const at = path(t - i * 0.013);
    const k = 1 - i / 9;
    wire.line(at.x, at.y, x, y, head.out * 0.42 * k, head.out * 0.42 * (k + 0.11), 0.4 * k * head.show * fast, 1);
    [x, y] = [at.x, at.y];
  }
}

// ---- Atölye: halka bir kutuya katlanır; ışık düzlemi kutuyu alttan üste geçerken kutu silinir, model belirir. ----

export const SCAN = [1.18, 1.74] as const;
const CORNERS: readonly (readonly [number, number])[] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
function box(wire: Wire, s: Sight): Hoop | undefined {
  const { t, w, h, from, hole, spots: [place] } = s;
  const k = smooth(part(t, [0.18, 1.12]));
  // Kutu, içine gelecek modelin boyundadır; gözbebeğinin içinden taşmaz.
  const size = Math.min(w, h) * 0.38;
  const model = place ?? { x: w / 2 - size / 2, y: h * 0.43 - size / 2, w: size, h: size };
  const ring = LOOP * from.scale;
  let [wideX, high] = [log(ring / 1.42, model.w / 2.9, k), log(ring / 1.42, model.h / 2.5, k)];
  const grow = Math.max(0, OVER(part(t, [0.02, 0.15])));
  const reach = 1.12 * Math.hypot(wideX * 1.42, high);
  const fit = grow * least(1, (hole.r * 0.86) / reach);
  [wideX, high] = [wideX * fit, high * fit];
  const [cx, cy] = within(s, mix(hole.x, model.x + model.w / 2, k), mix(hole.y, model.y + model.h / 2, k), reach * fit);
  const fold = smooth(part(t, [0.13, 0.42]));
  // Hızla dönerek gelir, yerinde ağır ağır döner.
  const yaw = 0.5 + 3.3 * OUT(part(t, [0.13, 1.35])) + 0.32 * Math.max(0, t - 1) + 0.55 * s.wait;
  const tilt = 0.44 * fold;
  const [c, d, e, f] = [Math.cos(yaw), Math.sin(yaw), Math.cos(tilt), Math.sin(tilt)];
  const eye = (x: number, y: number, z: number): [number, number] => {
    const [a, b, u] = [(x * c + z * d) * wideX, (z * c - x * d) * wideX, y * high];
    const near = 1 / (1 + (u * f + b * e) / (5 * Math.max(wideX, high)));
    return [a * near, (u * e - b * f) * near];
  };
  // Katlanmadan önce bütün kenarlar halkanın üstündedir; ortadan geçenler açıldıkça belirir.
  const lay = (x: number, y: number, z: number): [number, number, number] => {
    const [px, py] = eye(x, y, z);
    const far = Math.hypot(px, py) || 1;
    return [cx + mix((px / far) * ring * grow, px, fold), cy + mix((py / far) * ring * grow, py, fold), mix(smooth((far / ring - 0.55) / 0.3), 1, smooth(fold * 1.5 - 0.3))];
  };
  const wide = line(s, k);
  const hot = 1 - smooth(part(t, [0.35, 0.95]));
  const rise = smooth(part(t, SCAN));
  const level = mix(1, -1, rise);
  // Model beklenirken altın bir ışık, düşünen gözün irisindeki gibi, kutunun tabanında dolanır.
  const busy = smooth(s.wait / 0.12) * (1 - smooth(part(t, SCAN) * 6));
  const edge = (a: Three, b: Three, side = -1) => {
    let [x, y, l] = lay(...a);
    for (let i = 1; i <= 7; i++) {
      const behind = (((s.wait * 0.85 - (side + i / 7) / 4) % 1) + 1) % 1;
      const glow = side < 0 ? 0 : busy * Math.exp(-behind * 7);
      const p = a.map((v, n) => mix(v, b[n]!, i / 7)) as unknown as Three;
      const [nx, ny, nl] = lay(...p);
      const left = rise ? 1 - smooth((p[1] - level) / 0.35 + 0.5) : 1;
      wire.line(x, y, nx, ny, wide * (1 + glow), wide * (1 + glow), Math.min(l, nl) * left * 0.95, Math.max(hot, glow * 1.5));
      [x, y, l] = [nx, ny, nl];
    }
  };
  if (rise < 1) CORNERS.forEach(([x, z], i) => {
    const [a, b] = CORNERS[(i + 1) % 4]!;
    edge([x, 1, z], [a, 1, b], i);
    edge([x, -1, z], [a, -1, b]);
    edge([x, 1, z], [x, -1, z]);
  });
  if (!rise) return;
  // Düzlem: altın bir kare ve içinde birkaç ince ışık. Tepede daralıp yeniden halka olur.
  const done = smooth(part(t, [SCAN[1] - 0.06, SCAN[1] + 0.14]));
  const seen = smooth(part(t, [SCAN[0], SCAN[0] + 0.07]));
  const small = Math.min(w, h) * 0.017;
  const top = eye(0, level, 0);
  const spot = (x: number, z: number): [number, number] => {
    const [px, py] = eye(x, level, z);
    const [dx, dy] = [px - top[0], py - top[1]];
    const far = Math.hypot(dx, dy) || 1;
    return [cx + top[0] + mix(dx, (dx / far) * small, done), cy + top[1] + mix(dy, (dy / far) * small, done)];
  };
  const last: Hoop = { x: cx + eye(0, -1, 0)[0], y: cy + eye(0, -1, 0)[1], out: small + 1.6, in: small - 1.6, show: 1, hot: 0.4, fibre: 0 };
  const away: Span = [SCAN[1] + 0.12, SCAN[1] + 0.52];
  if (t >= away[0]) {
    const path = (at: number) => fly({ ...s, t: at }, last, away, h * 0.13);
    tail(wire, t, path);
    return path(t);
  }
  CORNERS.forEach(([x, z], i) => {
    const [a, b] = CORNERS[(i + 1) % 4]!;
    let p = spot(x, z);
    for (let n = 1; n <= 6; n++) {
      const q = spot(mix(x, a, n / 6), mix(z, b, n / 6));
      wire.line(...p, ...q, 1.9, 1.9, seen, 1.5);
      p = q;
    }
  });
  for (let n = 1; n < 6; n++) {
    const x = n / 3 - 1;
    wire.line(...spot(x, -1), ...spot(x, 1), 0.9, 0.9, 0.3 * seen * (1 - done) ** 3, 1);
  }
  return undefined;
}
type Three = readonly [number, number, number];

// ---- Spor: gözbebeği kalp gibi atar, halka ışıktan bir koşucunun başı olur; koşucu köşeye sıçrar, büzülür, göz olur. ----

/** Bedenin parçaları, boyuna göre */
const BODY = { torso: 0.29, neck: 0.115, head: 0.072, arm: 0.155, fore: 0.15, thigh: 0.24, shin: 0.235, foot: 0.075 } as const;
interface Pose {
  lean: number;
  /** Omuz ve dirsek açıları; ön kol, arka kol */
  arms: readonly (readonly [number, number])[];
  /** Kalça ve diz açıları; ön bacak, arka bacak */
  legs: readonly (readonly [number, number])[];
  /** Kalçanın yerden yüksekliği, boyuna göre */
  hip: number;
}
const STRIDE = 2.5;
const swing = (t: number) => t * TAU * STRIDE;
/** Koşu: kalça sinüsle gidip gelir, öne savrulan bacağın dizi kapanır, kollar ters yöne sallanır. */
function run(t: number): Pose {
  const a = swing(t);
  const leg = (p: number) => [0.18 + 0.82 * Math.sin(p), 0.28 + 1.5 * Math.max(0, Math.cos(p + 0.35)) ** 1.4] as const;
  const arm = (p: number) => [-0.1 - 0.85 * Math.sin(p), 1.45 + 0.25 * Math.sin(p)] as const;
  return { lean: 0.24, legs: [leg(a), leg(a + Math.PI)], arms: [arm(a), arm(a + Math.PI)], hip: 0.455 + 0.028 * Math.cos(2 * a + 0.5) };
}
const LEAP: Pose = { lean: 0.3, legs: [[1.35, 0.45], [-0.95, 0.5]], arms: [[-1.2, 0.5], [2.3, 0.35]], hip: 0.46 };
const TUCK: Pose = { lean: 0.95, legs: [[2.25, 2.35], [2.05, 2.3]], arms: [[1.3, 1.7], [1.1, 1.7]], hip: 0.46 };
const pair = (a: readonly (readonly [number, number])[], b: typeof a, k: number) => a.map(([x, y], i) => [mix(x, b[i]![0], k), mix(y, b[i]![1], k)] as const);
const between = (a: Pose, b: Pose, k: number): Pose => ({ lean: mix(a.lean, b.lean, k), legs: pair(a.legs, b.legs, k), arms: pair(a.arms, b.arms, k), hip: mix(a.hip, b.hip, k) });

const JUMP: Span = [1.4, 1.88];
function runner(wire: Wire, s: Sight): Hoop {
  /** Koşucunun `t` saniyesindeki yeri, boyu ve duruşu */
  const at = (t: number) => {
    const { w, h, from, seat, hole } = s;
    const side = seat.x < w / 2 ? -1 : 1;
    const k = smooth(part(t, [0.28, 1.04]));
    const go = part(t, [0.92, JUMP[0]]);
    const high = least(log(150 * from.scale, h * 0.44, k), hole.r * 1.62) * mix(1, 0.52, smooth(go));
    // Önce gözbebeğinde olduğu yerde koşar, göz geçilince uzaklaşarak köşeye doğru yol alır.
    const [mx, my] = within(s, mix(hole.x, w * 0.5 - side * w * 0.05, k), mix(hole.y, h * 0.58, k), high * 0.52);
    const x = mix(mx, seat.x - side * w * 0.19, go ** 1.5);
    const floor = mix(my + high * 0.5, h * 0.875, smooth(go));
    const air = part(t, JUMP);
    const pose = air > 0 ? between(LEAP, TUCK, smooth(air * 1.9 - 0.35)) : between(run(t), LEAP, smooth(part(t, [JUMP[0] - 0.09, JUMP[0]])));
    // Halkadan çıkan gövde önce aşağı uzar; sıçrayışta yeniden halkaya toplanır.
    const grow = smooth(part(t, [0.2, 0.52]));
    const curl = 1 - smooth(air * 1.7 - 0.35);
    return { side, high, x, floor, pose, grow, curl, air };
  };
  const head = (t: number): Hoop => {
    const { side, high, x, floor, pose, grow } = at(t);
    const { from, hole } = s;
    const up = high * (pose.hip + (BODY.torso + BODY.neck) * Math.cos(pose.lean) * grow);
    const out = mix(LOOP * from.scale + LINE * from.scale, BODY.head * high, grow) * Math.max(0, OVER(part(t, [0.02, 0.15])));
    // Kalp atışı: halka iki kez kabarır.
    const beat = 1 + 0.2 * valueAt(BEAT, t);
    return {
      x: mix(hole.x, x + side * high * (BODY.torso + BODY.neck) * Math.sin(pose.lean), grow), y: mix(hole.y, floor - up, grow),
      out: out * beat, in: Math.max(0, out - mix(LINE * 2 * from.scale, 0.024 * high, grow)) * beat, show: 1, hot: 0.25 * (1 - grow), fibre: 0,
    };
  };
  const { t, h } = s;
  const { side, high, x, floor, pose, grow, curl, air } = at(t);
  if (air > 0) {
    // Sıçrayış: baş önde uçar, gövde ona toplanır.
    const start = head(JUMP[0]);
    const path = (when: number) => (when < JUMP[0] ? head(when) : fly({ ...s, t: when }, start, JUMP, h * 0.1));
    const now = path(t);
    if (curl > 0.01) body(wire, { side, high, pose, x: now.x - side * high * (BODY.torso + BODY.neck) * Math.sin(pose.lean) * curl, y: now.y + high * (BODY.torso + BODY.neck) * Math.cos(pose.lean) * curl, grow: curl, light: curl });
    tail(wire, t, path);
    return now;
  }
  const hip = floor - high * pose.hip;
  if (grow > 0.02) body(wire, { side, high, pose, x, y: hip, grow, light: smooth(grow * 2) });
  // Ayağın bastığı yerde bir an ışık kalır.
  const near = smooth(part(t, [0.7, 1]));
  if (near) for (let n = 0; n < 9; n++) {
    const when = (2.7 + Math.PI * n) / (TAU * STRIDE);
    if (when > t || when < 0.6) continue;
    const step = at(when);
    const mark = 0.55 * near * Math.exp(-(t - when) / 0.17);
    const mid = step.x + side * high * 0.12;
    wire.line(mid - high * 0.09, step.floor + 3, mid, step.floor + 3, 0.2, 1.7, mark, 0);
    wire.line(mid, step.floor + 3, mid + high * 0.09, step.floor + 3, 1.7, 0.2, mark, 0);
  }
  return head(t);
}
/** Beden, gözün kapakları gibi ucuna doğru incelen beş fırça çizgisidir. `x`, `y`: kalça */
function body(wire: Wire, { side, high, pose, x, y, grow, light }: { side: number; high: number; pose: Pose; x: number; y: number; grow: number; light: number }): void {
  const reach = high * grow;
  const from = (p: Point, long: number, angle: number): Point => [p[0] + side * long * reach * Math.sin(angle), p[1] + long * reach * Math.cos(angle)];
  const hip: Point = [x, y];
  const neck = from(hip, -BODY.torso, -pose.lean);
  const shoulder = from(hip, -BODY.torso * 0.9, -pose.lean);
  const thick = high * Math.sqrt(grow);
  const leg = ([a, b]: readonly [number, number], shine: number) => {
    const knee = from(hip, BODY.thigh, a);
    const ankle = from(knee, BODY.shin, a - b);
    wire.limb(hip, knee, ankle, 0.021 * thick, 0.009 * thick, shine, 0);
    wire.line(...ankle, ...from(ankle, BODY.foot, a - b + 1.35), 0.009 * thick, 0.005 * thick, shine, 0);
  };
  const arm = ([a, b]: readonly [number, number], shine: number) => {
    const elbow = from(shoulder, BODY.arm, a);
    wire.limb(shoulder, elbow, from(elbow, BODY.fore, a + b), 0.0145 * thick, 0.006 * thick, shine, 0, 7);
  };
  // Arkadaki kol ve bacak daha sönüktür; derinlik böyle okunur.
  arm(pose.arms[1]!, 0.5 * light);
  leg(pose.legs[1]!, 0.5 * light);
  wire.limb(neck, [mix(neck[0], hip[0], 0.5) - side * 0.012 * reach, mix(neck[1], hip[1], 0.5)], hip, 0.014 * thick, 0.023 * thick, light, 0, 6);
  leg(pose.legs[0]!, light);
  arm(pose.arms[0]!, light);
}
/** Kalp atışı: iki vuruş */
const BEAT: readonly Key[] = [[0.03, 0], [0.09, 1, OUT], [0.2, -0.15], [0.25, 0], [0.32, 1.35, OUT], [0.5, -0.1], [0.6, 0]];

// ---- Oyunlar: halka üç solukta balon gibi şişer, patlar; parçaları kartların çerçevesine sarılır, parıltısı seker. ----

const POP = 0.92;
const PUFFS = [0.15, 0.37, 0.6] as const;
const AIR: readonly Key[] = [[PUFFS[0], 0], [0.28, 0.3, OUT], [PUFFS[1], 0.25], [0.51, 0.68, OUT], [PUFFS[2], 0.62], [0.78, 1.02, OUT], [0.85, 0.99], [POP, 1.05]];
const GLEAM = { x: -0.42, y: -0.5 };
function balloon(wire: Wire, s: Sight): Hoop | undefined {
  const { t, w, h, from, hole, spots } = s;
  const k = smooth(part(t, [0.26, 0.9]));
  const r = least(log(34 * from.scale, Math.min(w, h) * 0.25, valueAt(AIR, Math.min(t, POP))), hole.r * 0.6) * Math.max(0, OVER(part(t, [0.02, 0.15])));
  const shape = smooth(part(t, [0.13, 0.37]));
  const [cx, middle] = within(s, mix(hole.x, w / 2, k), mix(hole.y, h * 0.48, k), r * 1.5);
  // İpiyle birlikte ortalanır.
  const cy = middle - 0.3 * r * shape;
  // Her solukta jöle gibi titrer; son anda fazla dolmuş gibi.
  const jelly = PUFFS.reduce((sum, at) => sum + (t > at ? Math.exp(-(t - at) / 0.13) * Math.sin((t - at) * 34) : 0), 0) * 0.055 + 0.012 * smooth(part(t, [POP - 0.12, POP])) * Math.sin(t * 150);
  /** Balonun kenarı; `a` radyan, 0 sağ, π/2 dip */
  const rim = (a: number, far = 1): Point => {
    const [x, y] = [Math.cos(a) * far, Math.sin(a) * far];
    const low = Math.max(0, y);
    return [cx + r * x * (1 - 0.2 * shape * low * low) * (1 - jelly), cy + r * y * (1 + shape * (0.07 + 0.08 * low)) * (1 + jelly)];
  };
  const wide = line(s, k, 1.9);
  const hot = 1 - smooth(part(t, [0.36, 0.86]));
  if (t < POP) {
    let p = rim(0);
    for (let i = 1; i <= 52; i++) {
      const q = rim((i / 52) * TAU);
      wire.line(...p, ...q, wide, wide, 1, hot);
      p = q;
    }
    if (shape > 0.02) {
      // Düğüm ve salınan ipi
      const [x, y] = rim(Math.PI / 2);
      const n = r * 0.075 * shape;
      wire.line(x, y, x - n, y + n * 1.4, wide, wide, shape, hot);
      wire.line(x, y, x + n, y + n * 1.4, wide, wide, shape, hot);
      wire.line(x - n, y + n * 1.4, x + n, y + n * 1.4, wide, wide, shape, hot);
      const hang = (i: number): Point => [x + Math.sin(i * 0.62 - t * 8) * r * 0.045 * Math.sqrt(i / 12), y + n * 1.4 + r * 0.05 * i * shape];
      for (let i = 1; i <= 12; i++) wire.line(...hang(i - 1), ...hang(i), wide * 0.7, wide * 0.7, 0.75 * shape, hot);
      // Parıltı: balonun yanağındaki kısa yay
      for (let i = 0; i < 8; i++) {
        const thick = (u: number) => wide * 1.5 * Math.sin(Math.PI * clamp(u)) ** 0.6;
        wire.line(...rim(-2.62 + i * 0.1, 0.76), ...rim(-2.52 + i * 0.1, 0.76), thick(i / 8), thick((i + 1) / 8), shape, 1.6);
      }
    }
    return undefined;
  }
  // Patladı: çevresinde bir anlık çizgiler; kenarın her parçası, yönündeki kartın çerçevesine sarılır.
  const snap = part(t, [POP, POP + 0.24]);
  if (snap < 1) for (let i = 0; i < 14; i++) {
    const a = ((i + 0.5) / 14) * TAU;
    const far = 1.12 + 0.55 * OUT(snap) + 0.06 * (i % 2);
    wire.line(...rim(a, far), ...rim(a, far + 0.2 * (1 - snap)), 2.4 * (1 - snap), 1.2 * (1 - snap), 1 - snap, 1.4);
  }
  const order = spots.map((b) => ({ b, a: Math.atan2(b.y + b.h / 2 - cy, b.x + b.w / 2 - cx) })).sort((m, n) => m.a - n.a);
  const slice = TAU / Math.max(1, order.length);
  order.forEach(({ b }, i) => {
    const since = t - POP - 0.03 * i;
    const u = clamp(since / 0.42);
    const mid = -Math.PI + slice * (i + 0.5);
    const up = Math.sin(mid) < 0.01;
    const arc = through(Array.from({ length: 13 }, (_, n) => rim(mid + slice * (n / 12 - 0.5))), 6, () => wide);
    const go = OUT(u);
    bend(arc, frame(b, up), (far) => smooth(go * 1.3 - far * 0.3), piece);
    // Önce dışarı savrulur, sonra kartına çekilir.
    const push = 60 * Math.sin(Math.PI * u) * (1 - u);
    for (let n = 0; n < ROWS; n++) {
      piece.x[n]! += Math.cos(mid) * push;
      piece.y[n]! += Math.sin(mid) * push;
    }
    wire.thread(piece, mix(1, 0.55, u) * (1 - smooth((since - 0.44) / 0.3)), 1.4 * (1 - smooth(u * 1.6)));
  });
  // Parıltıdan düşen halka köşeye sekerek gider.
  const [gx, gy] = [cx + r * GLEAM.x, cy + r * GLEAM.y];
  const small = Math.min(w, h) * 0.017;
  const span: Span = [POP, POP + 0.86];
  const path = (when: number): Hoop => {
    const u = part(when, span);
    const flight = fly({ ...s, t: when }, { x: gx, y: gy, out: small + 1.6, in: small - 1.6, show: 1, hot: 0.4, fibre: 0 }, span, 0);
    const hop = (v: number, high: number) => high * 4 * v * (1 - v);
    const y = u < 0.45 ? mix(gy, s.seat.y, IN(u / 0.45)) : s.seat.y - (u < 0.8 ? hop((u - 0.45) / 0.35, h * 0.16) : hop((u - 0.8) / 0.2, h * 0.035));
    return { ...flight, x: mix(gx, s.seat.x, u), y };
  };
  tail(wire, t, path);
  return path(t);
}
const piece = thread();
/**
 * Kartın çerçevesi. Ortası üst kenarın (`up` değilse alt kenarın) ortasıdır, iki ucu karşı kenarda buluşur; satırlar
 * köşelerde sıktır ki yuvarlaklığı bozulmasın.
 */
function frame({ x, y, w, h }: Box, up: boolean): Thread {
  const r = Math.min(24, w / 4, h / 4);
  const out = thread();
  const [cx, cy] = [x + w / 2, y + h / 2];
  const put = (i: number, px: number, py: number) => {
    for (const [row, side] of [[i, 1], [ROWS - 1 - i, -1]] as const) {
      out.x[row] = cx + (px - cx) * side * (up ? 1 : -1);
      out.y[row] = cy + (py - cy) * (up ? 1 : -1);
    }
  };
  const round = (i: number, py: number, from: number, k: number) => put(i, x + r + r * Math.cos(from + (k * Math.PI) / 2), py + r * Math.sin(from + (k * Math.PI) / 2));
  for (let n = 0; n <= 5; n++) {
    const k = n / 5;
    put(n, mix(cx, x + r, k), y + h);
    round(5 + n, y + h - r, Math.PI / 2, k);
    round(16 + n, y + r, Math.PI, k);
    put(21 + n, mix(x + r, cx, k), y);
  }
  for (let n = 1; n < 6; n++) put(10 + n, x, mix(y + h - r, y + r, n / 6));
  out.w.fill(0.8);
  return out;
}

// ---- Sohbet: sürme kapı. Göz kapanıp yana çekilir; ucuna takılı iplik arkasından gelir, durunca panelin kenarı olur. ----

const SLIDE: Span = [0.07, 0.52];
/** Dönüşte kapı aynı yoldan kapanır: bu toplamdan geçen süre çıkarılır. */
export const SLID = SLIDE[0] + SLIDE[1];
/** İpliğin göze takıldığı yer: kapalı kapağın sağ ucu ya da (telefonda, panel alttayken) alt kapağın dibi */
const TIP = { x: 366, y: -44 };
const LOW = { x: 8, y: 160 };
const eased = (u: number) => smooth(mix(u, smooth(u), 0.5));
/** Göz yana süzülürken hafif bir yay çizer. */
export function glide(from: Seat, to: Seat, u: number, h: number): Seat {
  const k = eased(u);
  return { x: mix(from.x, to.x, k), y: mix(from.y, to.y, k) + 0.05 * h * Math.sin(Math.PI * k), scale: log(from.scale, to.scale, k) };
}
function panel(wire: Wire, { t, w, h, from, seat, spots: [spot], back }: Sight): undefined {
  const far = smooth(part(t, [0.04, 0.36])) * (w + h) * 0.75;
  if (!spot || far <= 0) return;
  const left = 1 - smooth(part(t, [0.58, 0.8]));
  // Dar ekranda panel gözün altındadır: iplik yataydır ve yukarı çekilir.
  const flat = spot.x < 2;
  const at = flat ? LOW : TIP;
  const tip = (when: number): Point => {
    const u = part(when, SLIDE);
    const eye = glide(from, seat, u, h);
    const gap = (flat ? spot.y - seat.y - at.y * seat.scale : spot.x - seat.x - at.x * seat.scale) * eased(u);
    return [eye.x + at.x * eye.scale + (flat ? 0 : gap), eye.y + at.y * eye.scale + (flat ? gap : 0)];
  };
  const [x0, y0] = tip(t);
  // Uzaktaki parçalar geç kalır, durunca iplik gerilmiş tel gibi bir an titrer.
  const since = Math.max(0, t - SLIDE[1]);
  const pluck = back ? 0 : 26 * Math.sin(since * 46) * Math.exp(-since / 0.075);
  const size = flat ? w * 0.7 : h;
  const pulled = (d: number) => tip(t + (back ? 0.14 : -0.14) * Math.min(1, d / size) ** 1.3)[flat ? 1 : 0] + pluck * Math.sin(Math.PI * clamp(d / (size * 0.55)));
  const thick = (d: number) => mix(0.8, 3.4 * from.scale, Math.exp(-d / 90) * (1 - smooth(part(t, [0.2, 0.5]))));
  const run = (points: readonly Point[]) => {
    let [[px, py], d] = [points[0]!, 0];
    for (const [qx, qy] of points.slice(1)) {
      const next = d + Math.hypot(qx - px, qy - py);
      const fresh = Math.exp(-Math.max(0, far - next) / 170) * (1 - smooth(part(t, [0.34, 0.56])));
      wire.line(px, py, qx, qy, thick(d), thick(next), smooth((far - d) / 50) * left, 1.5 * fresh);
      [px, py, d] = [qx, qy, next];
    }
  };
  const steps = 22;
  const line = (to: number): Point[] => Array.from({ length: steps + 1 }, (_, i) => {
    const along = mix(flat ? x0 : y0, to, i / steps);
    const p = pulled((Math.abs(to - (flat ? x0 : y0)) * i) / steps);
    return flat ? [along, p] : [p, along];
  });
  if (flat) {
    run(line(spot.x));
    run(line(spot.x + spot.w));
    return undefined;
  }
  const r = 34;
  const up = line(spot.y + r);
  const corner = up.at(-1)![0];
  const round = Array.from({ length: 8 }, (_, i): Point => [corner + r - r * Math.cos(((i + 1) / 8) * (Math.PI / 2)), spot.y + r - r * Math.sin(((i + 1) / 8) * (Math.PI / 2))]);
  const end = Math.max(corner + r, Math.min(w, spot.x + spot.w));
  run([...up, ...round, ...Array.from({ length: 14 }, (_, i): Point => [mix(corner + r, end, (i + 1) / 14), spot.y])]);
  run(line(Math.min(h, spot.y + spot.h)));
  return undefined;
}

/** Yana süzülürken: önce gideceği yere bakar, kırpar, varınca açılan ekrana döner. */
const SIDELONG: Act = {
  time: 0.86,
  keys: {
    see: [[0.05, 1], [0.7, 1], [0.86, 0]],
    seeX: [[0.07, -46, OUT], [0.3, -46], [0.36, 52], [0.7, 52], [0.86, 0]],
    lid: [[0.11, 1], [0.36, 1], [0.52, -0.08, OUT], [0.7, 0]],
    smile: [[0.36, 0], [0.54, 0.45, OUT], [0.86, 0]],
    squash: [[0.07, 0.03], [0.24, -0.05], [0.44, -0.02], [0.53, 0.03, OUT], [0.66, 0]],
  },
};
export const DOORS: Record<Door, Plan> = {
  atolye: {
    dive: [0.2, 1.14], show: 0.98, hold: 1.16, wake: [SCAN[1] + 0.48, SCAN[1] + 0.78], time: SCAN[1] + 0.8, draw: box,
    face: {
      time: 1.2,
      keys: {
        see: [[0.06, 1], [1.2, 1]],
        pupil: [[0.12, 0.2, OUT], [1.2, 0.2]],
        lid: [[0.14, 0.05], [0.3, -0.09, OUT], [1.2, -0.05]],
        brow: [[0.16, 0.1], [0.34, 0.9, OUT], [1.2, 0.4]],
        squash: [[0.12, -0.02], [0.26, 0.02], [0.5, 0]],
        glow: [[0.3, 0.9], [1.2, 0.4]],
      },
    },
  },
  spor: {
    dive: [0.3, 1.16], show: 0.98, wake: [JUMP[1] - 0.04, JUMP[1] + 0.26], time: JUMP[1] + 0.32, draw: runner,
    face: {
      time: 1.3,
      keys: {
        see: [[0.05, 1], [1.3, 1]],
        pupil: BEAT.map(([at, v, curve]) => (curve ? [at, 0.14 + v * 0.17, curve] : [at, 0.14 + v * 0.17]) as Key),
        near: BEAT.map(([at, v, curve]) => (curve ? [at, v * 0.022, curve] : [at, v * 0.022]) as Key),
        glow: BEAT.map(([at, v, curve]) => (curve ? [at, Math.max(0, v), curve] : [at, Math.max(0, v)]) as Key),
        lid: [[0.09, -0.05, OUT], [0.24, 0], [0.32, -0.1, OUT], [1.3, 0]],
        brow: [[0.32, 0.7, OUT], [1.3, 0.3]],
      },
      waves: [[0.06, { speed: 900, wide: 130, power: 0.7, push: 120, line: 0.4 }], [0.29, { speed: 1250, wide: 170, power: 1.2, push: 320, line: 0.75 }]],
    },
  },
  oyun: {
    dive: [0.38, 1.06], show: 1.05, wake: [POP + 0.82, POP + 1.12], time: POP + 1.18, draw: balloon,
    face: {
      time: 1.1,
      keys: {
        see: [[0.05, 1], [1.1, 1]],
        // Her solukta yanaklar şişer: göz bir kısılır, bir açılır.
        lid: [[0.1, 0.3], [0.25, -0.08, OUT], [0.34, 0.24], [0.48, -0.12, OUT], [1.1, -0.12]],
        smile: [[0.1, 0.6], [0.25, 0.2], [0.34, 0.55], [0.48, 0.15], [1.1, 0]],
        pupil: [[0.1, -0.06], [0.26, 0.16, OUT], [0.34, 0.12], [0.5, 0.3, OUT], [1.1, 0.3]],
        squash: [[0.1, -0.035], [0.22, 0.03, OUT], [0.34, -0.03], [0.46, 0.035, OUT], [0.7, 0]],
        brow: [[0.1, -0.3], [0.25, 0.5, OUT], [0.34, 0.1], [0.48, 1.2, OUT], [1.1, 1]],
        near: [[0.1, -0.02], [0.25, 0.02], [0.34, -0.01], [0.5, 0.04], [1.1, 0.04]],
      },
      waves: [[POP, { speed: 2100, wide: 200, power: 1.6, push: 1500, fade: 0.5 }]],
    },
  },
  // Ayarlar: göz yalnızca kırpıp yanındaki yerine süzülür; orada iş hızlı görülmeli.
  ayarlar: { glide: SLIDE, show: 0.1, time: 0.6, draw: () => undefined, face: SIDELONG },
  sohbet: {
    glide: SLIDE, show: 0.16, time: 0.84, draw: panel, face: SIDELONG,
  },
};

/** Sohbetten ana ekrana dönerken: önce gideceği yere bakar, orada açılır. */
export const RETURN: Act = {
  time: 0.86,
  keys: {
    see: [[0.05, 1], [0.6, 1], [0.86, 0]],
    seeX: [[0.07, 46, OUT], [0.3, 46], [0.5, 0]],
    lid: [[0.11, 1], [0.36, 1], [0.52, -0.08, OUT], [0.7, 0]],
    squash: [[0.07, 0.03], [0.24, -0.05], [0.44, -0.02], [0.53, 0.03, OUT], [0.66, 0]],
  },
};
/** Sohbetten dönüşte ana ekranın yazısı, geri giden iplik üstünden geçtikten sonra gelir. */
export const RETURNED = { show: 0.4, time: 0.84 } as const;
/** Dönüş: köşedeki göz kapanır, halka ortaya uçar; bütün ekran onun çevresinde yeniden göze toplanır. */
export const BACK = { shut: [0, 0.16], fly: [0.1, 0.5], dive: [0.12, 1.02], show: 0.62, time: 1.2 } as const;
export function homeward(wire: Wire, sight: Sight): Hoop | undefined {
  const { t, h, from, seat } = sight;
  // Uçuş, gidiştekinin tersidir: iris küçülüp halka olur.
  const spot: Hoop = { x: seat.x, y: seat.y, out: (LOOP + LINE) * seat.scale, in: (LOOP - LINE) * seat.scale, show: 1, hot: 0.3, fibre: 0 };
  // Halka kapanan gözbebeğinin içinde kalır; yetişemezse irisin kenarı onu ortaya iter.
  const path = (when: number): Hoop => {
    const hoop = fly({ ...sight, t: BACK.fly[0] + BACK.fly[1] - when, from: seat, seat: from }, spot, BACK.fly, h * 0.12);
    const [x, y] = within(sight, hoop.x, hoop.y, hoop.out * 1.25);
    return { ...hoop, x, y };
  };
  const now = path(t);
  if (part(t, BACK.fly) < 1) tail(wire, t, (when) => path(Math.max(BACK.fly[0], when)));
  return { ...now, show: smooth(part(t, [0.02, 0.12])) * (1 - smooth(part(t, [0.86, 1.16]))) };
}
