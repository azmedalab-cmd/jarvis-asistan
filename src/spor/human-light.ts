import type { BodyPart } from "../camera/stage";
import type { Segment } from "./exercises";
import { add, mix, type V } from "./figure";
import { dress } from "./dress";
import { clamp, lerp, type Body } from "./human";
import { flatten, type View } from "./human-draw";
import type { Brush } from "./pen";

/**
 * Modelin çevresinde ışıktan olan her şey: üstünde durduğu halka, kendisinden doğduğu ışık beden, tempo ipliği ve
 * doğrusunu gösteren iplik. İplik iki çizgidir: altında geniş ve saydam ışıması, üstünde ince çekirdeği.
 */
type G = Brush;
export type P = readonly [x: number, y: number];

/** Doğrusunu gösterir; uygulamadaki `GOOD` ile aynıdır. */
const GOOD = "#6fe3a4";
const GOOD_CORE = "#d9ffe9";

interface Strand {
  color: string;
  core: string;
  /** Çekirdeğin ve ışımanın kalınlığı (piksel) */
  thin: number;
  wide: number;
  alpha?: number;
  /** İpliğin çizilen parçası (0-1) */
  from?: number;
  to?: number;
}
/** Yolun `from`-`to` arası */
function cut(points: readonly P[], from: number, to: number): P[] {
  const steps = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i]![0], p[1] - points[i]![1]));
  const long = steps.reduce((a, b) => a + b, 0) || 1;
  const [a, b] = [from * long, to * long];
  const out: P[] = [];
  let at = 0;
  steps.forEach((step, i) => {
    const [p, q] = [points[i]!, points[i + 1]!];
    const on = (d: number): P => [lerp(p[0], q[0], clamp((d - at) / (step || 1))), lerp(p[1], q[1], clamp((d - at) / (step || 1)))];
    if (at + step >= a && at <= b) {
      if (!out.length) out.push(on(a));
      out.push(on(b));
    }
    at += step;
  });
  return out;
}
export function strand(g: G, points: readonly P[], { color, core, thin, wide, alpha = 1, from = 0, to = 1 }: Strand): void {
  if (alpha < 0.01 || to <= from) return;
  const line = from > 0 || to < 1 ? cut(points, from, to) : points;
  if (line.length < 2) return;
  g.beginPath();
  line.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.lineCap = g.lineJoin = "round";
  for (const [style, width, much] of [[color, wide, 0.13], [color, wide * 0.5, 0.22], [core, thin, 1]] as const) {
    g.strokeStyle = style;
    g.lineWidth = width;
    g.globalAlpha = much * alpha;
    g.stroke();
  }
  g.globalAlpha = 1;
}
/** İpliğin boyunca bir yer: 0 başı, 1 ucu. `strand` ile aynı ölçüyü sayar. */
export const along = (points: readonly P[], at: number): P => cut(points, 0, at).at(-1) ?? points[0]!;
/** İplikteki ışık damlası */
export function bead(g: G, [x, y]: P, r: number, color: string, core: string, alpha = 1): void {
  if (alpha < 0.01) return;
  for (const [style, k, much] of [[color, 2.6, 0.13], [color, 1.7, 0.24], [core, 1, 1]] as const) {
    g.fillStyle = style;
    g.globalAlpha = much * alpha;
    g.beginPath();
    g.arc(x, y, r * k, 0, 7);
    g.fill();
  }
  g.globalAlpha = 1;
}

const circle = (view: View, center: V, rx: number, rz: number, count = 40): P[] => {
  const flat = flatten(view);
  return Array.from({ length: count + 1 }, (_, i) => flat(add(center, [Math.cos((i / count) * Math.PI * 2) * rx, 0, Math.sin((i / count) * Math.PI * 2) * rz])).at);
};
const shape = (g: G, points: readonly P[]) => {
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
};

/**
 * Üstünde durduğu ışık halkası; yere inince (`low`) uzayıp mat olur, lunge'da (`step`) iki ayağı da içine alır. Yere
 * değen eller ve ayaklar altını karartır.
 */
export function ground(g: G, b: Body, view: View, { low, step = 0, alpha, wave = 1 }: { low: number; step?: number; alpha: number; wave?: number }): void {
  if (alpha < 0.01) return;
  const { scale } = view;
  const grow = lerp(0.8, 1, 1 - (1 - clamp(wave)) ** 3);
  const center: V = [0, 0, lerp(0.03 * step, -0.02, low)];
  const rim = circle(view, center, 0.44 * grow, lerp(0.44 + 0.22 * step, 0.945, low) * grow);
  shape(g, rim);
  g.fillStyle = dress.deep;
  g.globalAlpha = 0.085 * alpha;
  g.fill();
  const flat = flatten(view);
  const dark = (p: V, r: number, much: number) => {
    const { at } = flat([p[0], 0, p[2]]);
    g.fillStyle = "#04020a";
    for (const k of [1, 0.62]) {
      g.globalAlpha = 0.34 * much * alpha;
      g.beginPath();
      g.ellipse(at[0], at[1], r * k * scale, r * k * 0.34 * scale, 0, 0, 7);
      g.fill();
    }
  };
  for (const i of [0, 1] as const) {
    dark(mix(b.heels[i], b.toes[i], 0.5), 0.13, clamp(1 - Math.min(b.heels[i][1], b.toes[i][1]) / 0.16));
    dark(b.hands[i], 0.1, clamp(1 - b.hands[i][1] / 0.2));
    dark(b.elbows[i], 0.09, clamp(1 - b.elbows[i][1] / 0.2));
  }
  // Yere yaklaşan gövde de gölge düşürür.
  for (const k of [0, 0.5, 1]) dark(mix(b.pelvis, b.chest, k), 0.24, 0.75 * clamp(1 - mix(b.pelvis, b.chest, k)[1] / 0.75));
  g.globalAlpha = 1;
  strand(g, rim, { color: dress.line, core: dress.pale, thin: Math.max(1, 0.0042 * scale), wide: 0.03 * scale, alpha: 0.5 * alpha });
}

/** Modelin kasnağı: `flat` 0 bakana dönük halka (baş), 1 yere paralel. Yarıçapı metredir. */
export interface Hoop {
  at: V;
  r: number;
  flat: number;
  /** 0 altın, 1 iplik rengi */
  cool: number;
  alpha: number;
}
const TILT = Math.sin((9 * Math.PI) / 180);
export function hoop(g: G, view: View, h: Hoop, half: "back" | "front" | "all"): void {
  if (h.alpha < 0.01) return;
  const { scale } = view;
  const { at: [x, y] } = flatten(view)(h.at);
  const [from, to] = half === "all" ? [0, 2] : half === "front" ? [0, 1] : [1, 2];
  const points = Array.from({ length: 33 }, (_, i): P => {
    const a = Math.PI * lerp(from, to, i / 32);
    return [x + Math.cos(a) * h.r * scale, y + Math.sin(a) * h.r * lerp(1, TILT, h.flat) * scale];
  });
  const back = half === "back" ? 0.55 : 1;
  strand(g, points, { color: dress.ring, core: dress.hot, thin: 0.011 * scale, wide: 0.07 * scale, alpha: h.alpha * back * (1 - h.cool) });
  strand(g, points, { color: dress.line, core: dress.pale, thin: 0.008 * scale, wide: 0.06 * scale, alpha: h.alpha * back * h.cool });
}
/** Kasnağın bedeni ayırdığı çizginin altı ya da üstü */
export function split(g: G, view: View, y: number, below: boolean): void {
  const { size, scale } = view;
  const { at: [cx, cy] } = flatten(view)([0, y, 0]);
  const [rx, ry] = [0.26 * scale, 0.26 * TILT * scale];
  if (g.split) return g.split(cx, cy, rx, ry, below);
  g.beginPath();
  g.moveTo(0, cy);
  g.lineTo(cx - rx, cy);
  g.ellipse(cx, cy, rx, ry, 0, Math.PI, 0, true);
  g.lineTo(size, cy);
  const end = below ? size * 2 : -size;
  g.lineTo(size, end);
  g.lineTo(0, end);
  g.closePath();
  g.clip();
}

/** Işıktan beden: kapıdaki koşucunun ipleri. `drawn` baştan ayağa çizilmişliği, `head` altın halkadan kalan baş */
export function lightBody(g: G, b: Body, view: View, drawn: number, head: number, alpha = 1): void {
  const flat = flatten(view);
  const { scale } = view;
  const at = (v: V) => flat(v).at;
  const line = (points: V[], from: number, to: number) => {
    const k = clamp((drawn - from) / (to - from));
    if (k > 0) strand(g, points.map(at), { color: dress.deep, core: dress.pale, thin: 0.0135 * scale, wide: 0.07 * scale, alpha, to: k });
  };
  hoop(g, view, { at: b.head, r: 0.1, flat: 0, cool: 1, alpha: head * alpha }, "all");
  const throat = add(b.head, b.headFrame.up, -0.1);
  line([throat, ...[1.06, 0.85, 0.6, 0.35, 0.1, -0.02].map((k) => b.spine(k))], 0, 0.45);
  for (const i of [0, 1] as const) {
    line([b.spine(1.02), b.shoulders[i], b.elbows[i], b.wrists[i], b.hands[i]], 0.12, 0.7);
    line([b.spine(0), b.hips[i], b.knees[i], b.ankles[i], b.balls[i], b.toes[i]], 0.38, 1);
  }
}

// ---- Tempo ----

/** Hareketin yolu; bakanın görmesi için bedenin yanına alınır (`aside`, metre, ekranda sağa ve yukarı). */
export interface Way {
  points: readonly V[];
  aside: P;
}
/**
 * Tempo ipliği: damla hareketin neresinde olunduğunu, uçtaki halka varılacak yeri gösterir. Yeterince inince halka dolar;
 * `won` dolalı kaç saniye oldu. Kullanıcı yaparken damla onundur.
 */
export function way(g: G, { points, aside }: Way, view: View, phase: number, won: number, alpha: number): void {
  if (alpha < 0.01) return;
  const flat = flatten(view);
  const { scale } = view;
  const line = points.map((p): P => {
    const { at } = flat(p);
    return [at[0] + aside[0] * scale, at[1] - aside[1] * scale];
  });
  const [thin, wide] = [0.0085 * scale, 0.05 * scale];
  strand(g, line, { color: dress.line, core: dress.line, thin: thin * 0.8, wide: wide * 0.7, alpha: 0.34 * alpha });
  strand(g, line, { color: dress.line, core: dress.pale, thin, wide, alpha: 0.95 * alpha, to: phase });
  const end = line.at(-1)!;
  const full = won >= 0 ? 1 - (1 - clamp(won / 0.18)) ** 2 : 0;
  const r = 0.03 * scale;
  g.beginPath();
  g.arc(end[0], end[1], r, 0, 7);
  g.fillStyle = GOOD;
  g.globalAlpha = 0.85 * full * alpha;
  g.fill();
  g.strokeStyle = full ? GOOD : dress.pale;
  g.lineWidth = thin;
  g.globalAlpha = lerp(0.75, 1, full) * alpha;
  g.stroke();
  // Dolunca bir halka açılıp söner.
  const wave = clamp(won / 0.5);
  if (won >= 0 && wave < 1) {
    g.beginPath();
    g.arc(end[0], end[1], r * (1 + 1.5 * (1 - (1 - wave) ** 2)), 0, 7);
    g.lineWidth = thin * (1 - wave);
    g.globalAlpha = 0.7 * (1 - wave) * alpha;
    g.stroke();
  }
  g.globalAlpha = 1;
  bead(g, cut(line, 0, Math.max(0.002, phase)).at(-1) ?? line[0]!, 0.0185 * scale, dress.line, "#ffffff", alpha);
}

// ---- Düzeltme ----

const spot = (b: Body, part: BodyPart): V => {
  const [, side, name] = /^(left|right)(\w+)$/.exec(part) ?? [];
  const pairs: Partial<Record<string, readonly [V, V]>> = { Shoulder: b.shoulders, Elbow: b.elbows, Wrist: b.wrists, Hip: b.hips, Knee: b.knees, Ankle: b.ankles, Heel: b.heels, Toe: b.toes };
  return pairs[name ?? ""]?.[side === "left" ? 0 : 1] ?? b.head;
};
/** Doğrusunu gösteren yeşil iplik: yanlış yapılan yerin modeldeki karşılığı boyunca akar. Sırtta omurgayı izler. */
export function mend(g: G, b: Body, view: View, segments: readonly Segment[], { drawn, alpha, clock }: { drawn: number; alpha: number; clock: number }): void {
  if (alpha < 0.01) return;
  const flat = flatten(view);
  const { scale, yaw } = view;
  const aside = Math.abs(Math.sin((yaw * Math.PI) / 180));
  const chains: { key: string; points: V[]; end: BodyPart }[] = [];
  for (const [a, c] of segments) {
    if (/Shoulder/.test(a + c) && /Hip/.test(a + c)) {
      const i = /left/.test(a) ? 0 : 1;
      // Yandan bakınca iki yan üst üste biner: tek iplik sırttan geçer.
      if (aside > 0.7 && chains.some((x) => x.key === "back")) continue;
      const row = [0.02, 0.25, 0.5, 0.75, 0.98].map((k) => add(add(b.spine(k), b.chestFrame.right, (i ? 1 : -1) * lerp(0.1, 0.15, k) * (1 - aside)), b.chestFrame.front, -0.112 * aside));
      chains.push({ key: "back", points: row, end: a });
      continue;
    }
    // Omuzdan omuza ve kalçadan kalçaya giden kemik yandan bakınca bir noktadır.
    if (aside > 0.7 && /^left(\w+),right\1$/.test(`${a},${c}`)) continue;
    const last = chains.find((x) => x.end === a && x.key !== "back");
    if (last) last.points.push(spot(b, c)), (last.end = c);
    else chains.push({ key: "limb", points: [spot(b, a), spot(b, c)], end: c });
  }
  for (const { points } of chains) {
    const line = points.map((p) => flat(p).at);
    strand(g, line, { color: GOOD, core: GOOD, thin: 0.02 * scale, wide: 0.13 * scale, alpha, to: drawn });
    // İpliğin üstünden ağır ağır geçen ışık, gidilecek yönü gösterir.
    const at = (clock % 1.7) / 1.2;
    if (drawn >= 1 && at < 1.3) strand(g, line, { color: GOOD_CORE, core: GOOD_CORE, thin: 0.012 * scale, wide: 0.05 * scale, alpha: alpha * 0.9, from: clamp(at - 0.3), to: clamp(at) });
  }
}
