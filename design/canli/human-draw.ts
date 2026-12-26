import { add, mix, sub, turned, type V } from "../../src/spor/figure";
import { clamp, dot, lerp, unit, type Body, type Frame } from "./human";

/**
 * Bedeni çizer. Her parça ayrı boyanır ve uzaktan yakına sıralanır; gölgeli kenara ince mor bir ışık vurur, böylece model
 * Velmor'un kutup ışığının içinde durur. Bulanıklık yoktur: her karede pahalıdır.
 */
type G = CanvasRenderingContext2D;
type P = readonly [x: number, y: number];
/** [açık, asıl, gölge] */
export type Tone = readonly [string, string, string];

const SKIN: Tone = ["#f3c8aa", "#e0a783", "#b9795c"];
const SHIRT: Tone = ["#a287e8", "#7a56c6", "#4f3390"];
/** Kolun gölgesi gövdeninkinden açıktır: omuz ayrı bir parça gibi durmaz. */
const SLEEVE: Tone = ["#a287e8", "#8462d0", "#6242a8"];
const SHORTS: Tone = ["#50456e", "#3a3152", "#231c3a"];
const SHOE: Tone = ["#ffffff", "#dcd8ec", "#948fb4"];
const HAIR: Tone = ["#4a382f", "#35281f", "#221813"];
const PLATE: Tone = ["#6b5f8c", "#443a60", "#292240"];
const STEEL: Tone = ["#f1eefb", "#a9a3c2", "#6d6788"];
const RIM = "#cbb8ff";
const DARK = "#0b0618";

/** Hafif yukarıdan bakılır: yer ve derinlik anlaşılsın. */
const PITCH = (9 * Math.PI) / 180;
/** Asıl ışık sol üstten, kenar ışığı sağ arkadan gelir (ekranda yön). */
const LIGHT: P = [-0.6, -0.8];
const EDGE: P = [0.88, -0.47];

export interface View {
  /** Bakış açısı (derece): 0 önden, 90 sağa dönük, -90 sola dönük */
  yaw: number;
  /** Tuvalin eni, bir metrenin kaç piksel olduğu ve tuvalin ortasına gelen yer */
  size: number;
  scale: number;
  center: V;
}
export type Flat = (p: V) => { at: P; z: number };
export const flatten = ({ yaw, size, scale, center }: View): Flat => {
  const [cos, , back] = turned([1, 0, 0], yaw);
  const [up, tilt] = [Math.cos(PITCH), Math.sin(PITCH)];
  return (p) => {
    const [x, y, z] = [p[0] - center[0], p[1] - center[1], p[2] - center[2]];
    const depth = x * back + z * cos;
    return { at: [size / 2 + (x * cos - z * back) * scale, size / 2 - (y * up - depth * tilt) * scale], z: depth };
  };
};

// ---- Biçimler ----

/** Noktaları saran dışbükey çizgi. Bir çizimde kırk kez kurulur: noktalar az olduğundan araya sokarak sıralamak yeter. */
function hull(points: readonly P[]): P[] {
  const list = [...points];
  for (let i = 1; i < list.length; i++) {
    const p = list[i]!;
    let k = i - 1;
    for (; k >= 0 && (list[k]![0] > p[0] || (list[k]![0] === p[0] && list[k]![1] > p[1])); k--) list[k + 1] = list[k]!;
    list[k + 1] = p;
  }
  const out: P[] = [];
  let start = 0;
  const reach = (p: P) => {
    while (out.length > start + 1) {
      const a = out[out.length - 2]!;
      const b = out[out.length - 1]!;
      if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break;
      out.pop();
    }
    out.push(p);
  };
  for (let i = 0; i < list.length; i++) reach(list[i]!);
  start = out.length - 1;
  for (let i = list.length - 2; i >= 0; i--) reach(list[i]!);
  out.pop();
  return out;
}
/** Kesitin köşeleri: hep aynı açılardadır, bir kez hesaplanır. */
const around = new Map([8, 12, 14].map((count) => [count, Array.from({ length: count }, (_, i): P => [Math.cos((i / count) * Math.PI * 2), Math.sin((i / count) * Math.PI * 2)])]));
const mix2 = (a: P, b: P, k: number): P => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
const smoothLine = (g: G, points: readonly P[]): void => {
  for (let i = 1; i < points.length - 1; i++) {
    const [p, q] = [points[i]!, points[i + 1]!];
    const end = i === points.length - 2 ? q : ([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] as const);
    g.quadraticCurveTo(p[0], p[1], end[0], end[1]);
  }
};

const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const shades = new Map<string, Tone>();
/** Uzaktaki kol ve bacak karanlığa karışır; böylece öndekiyle birbirine girmez. */
function deeper(tone: Tone, far: number): Tone {
  const k = Math.round(clamp(far) * 12);
  if (!k) return tone;
  const key = tone[1] + k;
  let found = shades.get(key);
  if (!found) {
    const dark = hex(DARK);
    found = tone.map((c) => `rgb(${hex(c).map((v, i) => Math.round(lerp(v, dark[i]!, (k / 12) * 0.46))).join(" ")})`) as unknown as Tone;
    shades.set(key, found);
  }
  return found;
}

type Row = readonly [k: number, wide: number, ahead: number, back: number];
/** Kesitlerin arasını yumuşatır: bel köşeli durmaz. */
const smooth = (rows: readonly Row[]): Row[] => rows.flatMap((b, i) => {
  const [a, c, d] = [rows[i - 1] ?? b, rows[i + 1], rows[i + 2] ?? rows[i + 1]];
  return c ? [b, b.map((v, n) => (9 * (v + c[n]!) - a[n]! - d![n]!) / 16) as unknown as Row] : [b];
});
/** Omurganın `k` yerindeki beden kesiti: yarı eni, öne ve arkaya kalınlığı */
const TORSO = smooth([[0.06, 0.155, 0.1, 0.112], [0.26, 0.143, 0.095, 0.092], [0.44, 0.138, 0.095, 0.082], [0.62, 0.154, 0.107, 0.092], [0.78, 0.169, 0.113, 0.1], [0.9, 0.17, 0.1, 0.098], [0.98, 0.156, 0.076, 0.086], [1.05, 0.11, 0.055, 0.07], [1.11, 0.06, 0.042, 0.054]]);
const PELVIS: readonly Row[] = [[-0.2, 0.128, 0.076, 0.082], [-0.1, 0.158, 0.094, 0.112], [0.04, 0.164, 0.1, 0.118], [0.17, 0.15, 0.1, 0.104]];

export interface Extra {
  /** Eldeki ağırlıklar: sapın yönü ve belirmişliği (0-1) */
  bars?: readonly { at: V; along: V; born: number }[] | undefined;
  /** Göz kapağı: 0 açık, 1 kapalı; gülümseme 0-1 */
  blink?: number;
  smile?: number;
  /** Soluk verirken aralanan ağız (0-1) */
  puff?: number;
  /** Zorlanan kasın kabarması (0-1): kol, bacak */
  strain?: number;
}

/** Bedeni çizer. Yer, gölge ve ışıktan olan her şey ayrıdır (`human-light.ts`). */
export function drawBody(g: G, b: Body, view: View, extra: Extra = {}): void {
  const flat = flatten(view);
  const { scale } = view;
  const middle = flat(mix(b.pelvis, b.chest, 0.5)).z;
  const parts: { z: number; draw(): void }[] = [];
  const away = (z: number) => clamp((middle - z - 0.05) / 0.32);

  const paint = (tone: Tone, from: P, to: P) => {
    const fill = g.createLinearGradient(from[0], from[1], to[0], to[1]);
    fill.addColorStop(0, tone[0]);
    fill.addColorStop(0.45, tone[1]);
    fill.addColorStop(1, tone[2]);
    g.fillStyle = fill;
  };
  /** Altta kalan parçaya düşen gölge; parçalar birbirinden böyle ayrılır. */
  const under = (much = 0.34) => {
    g.strokeStyle = `rgb(9 4 22 / ${much})`;
    g.lineWidth = 0.02 * scale;
    g.lineJoin = "round";
    g.stroke();
  };
  const rim = (points: readonly P[], much: number) => {
    if (much < 0.05 || points.length < 3) return;
    g.beginPath();
    g.moveTo(...points[0]!);
    smoothLine(g, points);
    g.strokeStyle = RIM;
    g.globalAlpha = Math.min(1, much) * 0.66;
    g.lineWidth = Math.max(0.8, 0.0062 * scale);
    g.lineCap = "round";
    g.stroke();
    g.globalAlpha = 1;
  };

  /**
   * Bir kemiğin eti: `radii` baştan uca yarıçaplar, `more` bir yana (`way`) eklenen kas. `cut` ise ucu düz kesilir
   * (giysi); `start`, yanlardaki gölgenin başladığı yer, `lit` kenar ışığının gücüdür.
   */
  const bone = (a: V, c: V, radii: readonly number[], tone: Tone, { near = 0, way, more, shadow, cut = false, start = 0.15, lit: edgeLit = 1 }: { near?: number; way?: V; more?: readonly number[]; shadow?: number; cut?: boolean; start?: number; lit?: number } = {}) => {
    const [p, q] = [flat(a), flat(c)];
    const z = (p.z + q.z) / 2;
    parts.push({ z: z + near, draw: () => {
      const [dx, dy] = [q.at[0] - p.at[0], q.at[1] - p.at[1]];
      const long = Math.hypot(dx, dy) || 1e-6;
      const n: P = [dy / long, -dx / long];
      const angle = Math.atan2(dy, dx);
      // Kasın ekranda hangi yana düştüğü
      const side = way ? (() => {
        const w = flat(add(a, way)).at;
        return ((w[0] - p.at[0]) * n[0] + (w[1] - p.at[1]) * n[1]) / scale;
      })() : 0;
      const edge = (s: number): P[] => radii.map((r, i) => {
        const k = i / (radii.length - 1);
        const wide = (r + (more ? more[i]! * Math.max(0, side * s) : 0)) * scale;
        return [p.at[0] + dx * k + n[0] * s * wide, p.at[1] + dy * k + n[1] * s * wide];
      });
      const [one, other] = [edge(1), edge(-1)];
      const [r0, r1] = [radii[0]! * scale, radii[radii.length - 1]! * scale];
      if (shadow !== 0) {
        // Eklemlerde halka olmasın diye gölge yalnızca iki yandan ve giysinin ucundan düşer.
        g.beginPath();
        const from = [one, other].map((side) => {
          const x = start * (side.length - 1);
          const n = Math.floor(x);
          return [mix2(side[n]!, side[n + 1]!, x - n), ...side.slice(n + 1)];
        });
        g.moveTo(...from[0]![0]!);
        smoothLine(g, from[0]!);
        if (cut) smoothLine(g, [from[0]!.at(-1)!, ...[...from[1]!].reverse()]);
        else {
          g.moveTo(...from[1]![0]!);
          smoothLine(g, from[1]!);
        }
        under(shadow);
      }
      g.beginPath();
      g.arc(p.at[0], p.at[1], r0, angle + Math.PI / 2, angle - Math.PI / 2);
      g.lineTo(...one[0]!);
      smoothLine(g, one);
      if (cut) g.lineTo(...other[other.length - 1]!);
      else g.arc(q.at[0], q.at[1], r1, angle - Math.PI / 2, angle + Math.PI / 2);
      smoothLine(g, [...other].reverse());
      g.closePath();
      const wide = Math.max(...radii) * scale;
      const lit = n[0] * LIGHT[0] + n[1] * LIGHT[1] > 0 ? 1 : -1;
      const c2: P = [p.at[0] + dx / 2, p.at[1] + dy / 2];
      paint(deeper(tone, away(z)), [c2[0] + n[0] * wide * lit, c2[1] + n[1] * wide * lit], [c2[0] - n[0] * wide * lit, c2[1] - n[1] * wide * lit]);
      g.fill();
      const back = n[0] * EDGE[0] + n[1] * EDGE[1];
      const inset = 0.0035 * scale * Math.sign(back);
      rim((back > 0 ? one : other).map(([x, y]): P => [x - n[0] * inset, y - n[1] * inset]), (Math.abs(back) - 0.35) * 1.5 * edgeLit * (1 - 0.5 * away(z)));
    } });
  };

  /** Beden kesiti: `f` yönüne `ahead`, tersine `back` kadar uzanan elips. İzdüşüm doğrusaldır; ortası ve iki ekseni yeter. */
  const ring = (at: V, f: Frame, wide: number, ahead: number, back = ahead, count = 14): P[] => {
    const [c, r, q] = [flat(at).at, flat(add(at, f.right, wide)).at, flat(add(at, f.front, 1)).at];
    const [rx, ry, fx, fy] = [r[0] - c[0], r[1] - c[1], q[0] - c[0], q[1] - c[1]];
    return around.get(count)!.map(([x, y]) => {
      const out = y * (y > 0 ? ahead : back);
      return [c[0] + x * rx + out * fx, c[1] + x * ry + out * fy];
    });
  };
  /** `more`: aynı parçaya eklenen dışbükey biçimler; `round`: bütünü dışbükeydir (baş, saç) */
  const solid = (rings: P[][], tone: Tone, z: number, { far = 0, shadow = 0.34, lit = 1, more, round = false }: { far?: number; shadow?: number; lit?: number; more?: P[][]; round?: boolean } = {}) => parts.push({ z, draw: () => {
    // Kesitlerin arası tek tek sarılır: içbükey yerler (bel, boyun) böyle çıkar.
    const all = round ? hull(rings.flat()) : rings.flat();
    g.beginPath();
    const wrap = (line: readonly P[]) => {
      g.moveTo(line[0]![0], line[0]![1]);
      for (let i = 1; i < line.length; i++) g.lineTo(line[i]![0], line[i]![1]);
      g.closePath();
    };
    if (round) wrap(all);
    else for (let i = 1; i < rings.length; i++) wrap(hull([...rings[i - 1]!, ...rings[i]!]));
    more?.forEach((points) => wrap(hull(points)));
    if (shadow) under(shadow);
    const across = (p: P) => p[0] * -LIGHT[0] + p[1] * -LIGHT[1] * 0.35;
    let [low, high] = [all[0]!, all[0]!];
    let [least, most] = [across(low), across(high)];
    for (const p of all) {
      const k = across(p);
      if (k < least) [low, least] = [p, k];
      if (k > most) [high, most] = [p, k];
    }
    const mid = (low[1] + high[1]) / 2;
    paint(deeper(tone, far), [low[0], mid - (high[0] - low[0]) * 0.2], [high[0], mid + (high[0] - low[0]) * 0.2]);
    g.fill();
    if (!lit) return;
    const out = (p: P) => p[0] * EDGE[0] + p[1] * EDGE[1];
    let edge = rings.map((r) => r.reduce((m, p) => (out(p) > out(m) ? p : m)));
    if (round) {
      const c = all.reduce((s, p): P => [s[0] + p[0] / all.length, s[1] + p[1] / all.length], [0, 0] as P);
      const from = all.reduce((m, p, i) => (out(p) < out(all[m]!) ? i : m), 0);
      edge = [...all.slice(from), ...all.slice(0, from)].filter((p) => out([p[0] - c[0], p[1] - c[1]]) > 0.6 * Math.hypot(p[0] - c[0], p[1] - c[1]));
    } else if (Math.hypot(edge[0]![0] - edge.at(-1)![0], edge[0]![1] - edge.at(-1)![1]) < 0.3 * scale) return;
    rim(edge.map(([x, y]): P => [x - 0.0035 * scale, y + 0.001 * scale]), lit * (1 - 0.5 * far));
  } });

  // ---- Gövde ----
  const { pelvisFrame: hip, chestFrame: top } = b;
  const full = 1 + 0.03 * b.breath;
  const at = (k: number): Frame => ({ right: unit(mix(hip.right, top.right, clamp(k))), up: unit(mix(hip.up, top.up, clamp(k))), front: unit(mix(hip.front, top.front, clamp(k))) });
  const trunk = (rows: readonly Row[]) => rows.map(([k, wide, ahead, back]) => {
    const chest = k > 0.5 ? full : 1;
    return ring(b.spine(k), at(k), wide * (1 + (chest - 1) * 0.6), ahead * chest, back);
  });
  // Omuz, boyundan kola kesiksiz iner.
  const yoke = trunk([[1, 0.1, 0.06, 0.074]])[0]!;
  const caps = b.shoulders.map((v) => {
    const { at: c } = flat(v);
    return [...yoke, ...Array.from({ length: 12 }, (_, n): P => [c[0] + Math.cos((n / 6) * Math.PI) * 0.055 * scale, c[1] + Math.sin((n / 6) * Math.PI) * 0.055 * scale])];
  });
  solid(trunk(TORSO), SHIRT, middle, { more: caps });
  solid(trunk(PELVIS), SHORTS, middle - 0.04);

  // ---- Boyun ve baş ----
  const { headFrame: h } = b;
  const facing = turned(h.front, view.yaw)[2] * Math.cos(PITCH) + h.front[1] * Math.sin(PITCH);
  // Yaka hep aynı yerdedir: karşıdan bakınca biraz açık, yandan bakınca kapalı.
  const nape = add(add(b.neck, top.up, lerp(-0.004, -0.02, clamp(facing))), top.front, 0.012);
  const jaw = add(b.head, h.up, -0.055);
  bone(nape, jaw, [0.052, 0.049, 0.05], SKIN, { near: Math.max(0, middle + 0.006 - (flat(nape).z + flat(jaw).z) / 2), shadow: 0.2 });
  const skull = (up: number, wide: number, ahead: number, back: number, grow = 0) => ring(add(b.head, h.up, up), h, wide + grow, ahead + grow, -back + grow);
  const z = flat(b.head).z;
  const face = [skull(-0.112, 0.024, 0.066, 0.02), skull(-0.092, 0.043, 0.08, -0.004), skull(-0.05, 0.06, 0.084, -0.04), skull(0, 0.071, 0.083, -0.075), skull(0.045, 0.073, 0.083, -0.088), skull(0.08, 0.062, 0.066, -0.08), skull(0.106, 0.036, 0.03, -0.046)];
  solid(face, SKIN, z + 0.02, { lit: 0.5, round: true, shadow: 0.16 });
  const on = (x: number, up: number, ahead: number): V => add(add(add(b.head, h.right, x), h.up, up), h.front, ahead);
  bone(on(0, 0.012, 0.074), on(0, -0.02, 0.094), [0.008, 0.012, 0.0135], SKIN, { near: 0.03, shadow: 0, lit: 1 - 2 * facing });

  // Saçın arkada kalanı kafatasının ardında, bakana dönük yanı üstündedir; baş dönerken kendiliğinden akar.
  const cap = [skull(-0.066, 0.043, -0.044, -0.056, 0.003), skull(-0.03, 0.062, -0.026, -0.074, 0.004), skull(0.008, 0.071, -0.002, -0.084, 0.004), skull(0.04, 0.074, 0.01, -0.092, 0.006)];
  const crown = [skull(0.052, 0.074, 0.08, -0.09, 0.008), skull(0.085, 0.064, 0.07, -0.084, 0.009), skull(0.112, 0.04, 0.034, -0.05, 0.007), skull(0.122, 0.015, 0.008, -0.02, 0.004)];
  const back = [...cap, skull(0.06, 0.074, 0.04, -0.09, 0.008)];
  solid(back, HAIR, z - 0.03, { shadow: 0, lit: 0 });
  const [rightZ, frontZ] = [turned(h.right, view.yaw)[2], turned(h.front, view.yaw)[2]];
  /** Kafanın arka yarısında kalıp bakana dönük olan köşeler */
  const seen = around.get(14)!.map(([x, y]) => y < 0.05 && x * rightZ + y * frontZ > 0.03);
  if (seen.filter(Boolean).length > 1) solid(back.map((r) => r.filter((_, i) => seen[i])), HAIR, z + 0.021, { shadow: 0, lit: 0 });
  // Alın çizgisi yana doğru yükselir.
  solid(crown.map((r, i) => r.concat(i ? [] : [flat(on(-0.05, 0.066, 0.072)).at, flat(on(0.052, 0.074, 0.07)).at])), HAIR, z + 0.024, { shadow: 0, lit: 0.8, round: true });

  for (const s of [-1, 1] as const) {
    const outward = turned(h.right, view.yaw)[2] * s;
    if (outward > 0.12) bone(on(s * 0.074, 0.012, -0.01), on(s * 0.073, -0.022, -0.004), [0.013, 0.016, 0.009], SKIN, { near: 0.12, shadow: 0.25 });
  }
  if (scale > 75) parts.push({ z: z + 0.16, draw: () => {
    const { blink = 0, smile = 0 } = extra;
    for (const s of [-1, 1] as const) {
      // Yüzün eğriliği: baş yana dönünce uzaktaki göz kaybolur.
      const out = unit(add([...h.front] as V, h.right, s * 0.42));
      const open = turned(out, view.yaw)[2];
      if (open < 0.1) continue;
      const eye = flat(on(s * 0.03, 0.008, 0.079)).at;
      const [w, tall] = [Math.max(0.9, 0.0098 * scale) * clamp(open * 1.35, 0.35, 1), Math.max(0.35, 0.0112 * scale * (1 - blink) * (1 - 0.6 * clamp(smile - 0.55)))];
      g.fillStyle = "#33211c";
      g.beginPath();
      g.ellipse(eye[0], eye[1], w, tall, Math.atan2(h.right[1], h.right[0]) * -1, 0, 7);
      g.fill();
      g.strokeStyle = "#4a3329";
      g.lineCap = "round";
      g.lineWidth = Math.max(0.8, 0.0062 * scale);
      const brow = [on(s * 0.016, 0.034, 0.083), on(s * 0.031, 0.0395, 0.079), on(s * 0.046, 0.034, 0.07)].map((v) => flat(v).at);
      g.globalAlpha = clamp(open * 2);
      g.beginPath();
      g.moveTo(...brow[0]!);
      g.quadraticCurveTo(...brow[1]!, ...brow[2]!);
      g.stroke();
      g.globalAlpha = 1;
    }
    if (facing < 0.05) return;
    // Zorlanırken ağzından soluk verir.
    if (extra.puff && extra.puff > 0.25) {
      const mouth = flat(on(0, -0.058, 0.083)).at;
      g.fillStyle = "#7d4236";
      g.beginPath();
      g.ellipse(mouth[0], mouth[1], 0.0085 * scale * clamp(facing * 1.4, 0.4, 1), 0.0075 * scale * extra.puff, 0, 0, 7);
      return g.fill();
    }
    const [half, up] = [0.018 + 0.009 * smile, -0.057 + 0.009 * smile];
    const [a, low, c] = [on(-half, up, 0.073), on(0, -0.0605 - 0.009 * smile - 0.012 * clamp((smile - 0.6) * 3), 0.085), on(half, up, 0.073)].map((v) => flat(v).at) as [P, P, P];
    g.beginPath();
    g.moveTo(...a);
    g.quadraticCurveTo(...low, ...c);
    // Sevinince dişleri görünür.
    const teeth = clamp((smile - 0.6) * 3);
    if (teeth) {
      g.quadraticCurveTo(...flat(on(0, lerp(-0.0675, -0.052, teeth), 0.085)).at, ...a);
      g.fillStyle = "#fff6ee";
      g.fill();
    }
    g.strokeStyle = "#8e4e3f";
    g.lineWidth = Math.max(0.7, lerp(0.0055, 0.0035, teeth) * scale);
    g.lineJoin = "round";
    g.stroke();
  } });

  // ---- Kollar ve bacaklar ----
  const { strain = 0 } = extra;
  /** Giysi, bacak ya da kol bakana doğru uzansa da onun önünde kalsın; `middle` giysinin kemikteki orta yeridir. */
  const worn = (a: V, c: V, half: number) => (flat(c).z - flat(a).z) * (0.5 - half) + 0.014;
  for (const i of [0, 1] as const) {
    const [shoulder, elbow, wrist, hipAt, knee, ankle] = [b.shoulders[i], b.elbows[i], b.wrists[i], b.hips[i], b.knees[i], b.ankles[i]];
    const upper = unit(sub(elbow, shoulder));
    const lower = unit(sub(wrist, elbow));
    const bent = clamp((1 - dot(upper, lower)) / 1.6);
    /** Dirseğin önü: pazının olduğu yan */
    const inner = unit(add(lower, upper, -dot(lower, upper) - 0.001));
    // Omuz gövdenin ortasıyla aynı uzaklıktayken kol öndedir.
    const over = 0.05;
    bone(shoulder, elbow, [0.05, 0.05, 0.045, 0.037], SKIN, { near: over, way: inner, more: [0, 0.004 + 0.018 * bent, 0.003 + 0.014 * bent, 0] });
    const sleeve = mix(shoulder, elbow, 0.5);
    bone(shoulder, sleeve, [0.057, 0.064, 0.063, 0.061], SLEEVE, { near: over + worn(shoulder, elbow, 0.25), cut: true, start: 0.42 });
    bone(elbow, wrist, [0.037, 0.041, 0.034, 0.025], SKIN, { near: over + 0.006, way: inner, more: [0, 0.004 + 0.004 * strain, 0, 0] });
    const palm = b.palms[i];
    const fist = b.grip[i];
    bone(wrist, add(wrist, palm, lerp(0.092, 0.06, fist)), [0.0245, lerp(0.034, 0.037, fist), lerp(0.031, 0.04, fist), lerp(0.018, 0.033, fist)], SKIN, { near: over + 0.012 });
    // Baş parmak öne bakar.
    const front = unit(add(inner, palm, -dot(inner, palm)));
    bone(add(add(wrist, palm, 0.02), front, 0.018), add(add(wrist, palm, lerp(0.056, 0.05, fist)), front, lerp(0.034, 0.03, fist)), [0.012, 0.012, 0.01], SKIN, { near: over + 0.02, shadow: 0.25 });

    const thigh = unit(sub(knee, hipAt));
    const shin = unit(sub(ankle, knee));
    /** Baldırın arkası, dizin tersi */
    const calf = unit(add(thigh, shin, -dot(thigh, shin) - 0.001));
    const behind = dot(thigh, shin) > 0.9995 ? unit(add([-b.front[0], -b.front[1], -b.front[2]], shin, dot(b.front, shin))) : ([-calf[0], -calf[1], -calf[2]] as V);
    const ahead = [-behind[0], -behind[1], -behind[2]] as V;
    // Bacak dik dururken tişörtün eteği şortun üstünde kalır; çömelince bacak öne geçer.
    const leg = mix(hipAt, knee, 0.1);
    const legZ = (flat(leg).z + flat(mix(hipAt, knee, 0.62)).z) / 2;
    const flexed = -dot(thigh, b.up) < 0.7;
    const near = flexed ? worn(hipAt, knee, 0.31) : Math.min(worn(hipAt, knee, 0.31), middle - 0.02 - legZ);
    const bare = mix(hipAt, knee, 0.42);
    bone(bare, knee, [0.074, 0.069, 0.061, 0.052], SKIN, { near: legZ + near - 0.004 - (flat(bare).z + flat(knee).z) / 2, way: ahead, more: [0.004, 0.006 + 0.004 * strain, 0.004, 0] });
    bone(leg, mix(hipAt, knee, 0.62), [0.086, 0.093, 0.088, 0.083], SHORTS, { near, way: ahead, more: [0, 0.006, 0.004, 0.002], cut: true, start: 0.45 });
    bone(knee, ankle, [0.05, 0.05, 0.04, 0.031], SKIN, { near: 0.004, way: behind, more: [0, 0.018, 0.008, 0] });
    // Çorap ve ayakkabı
    bone(mix(knee, ankle, 0.8), ankle, [0.0385, 0.0375, 0.036], SHOE, { near: worn(knee, ankle, 0.9) });
    const [heel, ball, toe] = [b.heels[i], b.balls[i], b.toes[i]];
    const upward = unit(sub(ankle, mix(heel, ball, 0.3)));
    const forward = unit(sub(ball, heel));
    const sole = { up: forward, front: upward, right: unit([upward[1] * forward[2] - upward[2] * forward[1], upward[2] * forward[0] - upward[0] * forward[2], upward[0] * forward[1] - upward[1] * forward[0]]) };
    const tip = { ...sole, front: unit(add(unit(sub(toe, ball)), upward, 1)) };
    /** Ayakkabının kesiti: tabandan `tall` kadar yüksek, `wide` kadar enli */
    const cross = (p: V, tall: number, wide: number, f: Frame = sole) => ring(add(p, upward, 0.008 + tall / 2), f, wide, tall / 2, tall / 2, 12);
    const footZ = flat(mix(heel, toe, 0.5)).z;
    const collar = ring(add(ankle, upward, 0.004), { ...sole, up: upward, front: forward }, 0.037, 0.04, 0.04, 12);
    const [heelBack, heelTop, instep, widest] = [cross(add(heel, forward, -0.004), 0.046, 0.027), cross(add(heel, forward, 0.016), 0.068, 0.036), cross(mix(heel, ball, 0.62), 0.068, 0.039), cross(ball, 0.05, 0.047)];
    // Taban, ayakkabının altından ince bir mor çizgi olarak görünür.
    const under2 = (p: V, wide: number, f: Frame = sole) => ring(add(p, upward, 0.006), f, wide, 0.008, 0.006, 8);
    solid([under2(add(heel, forward, -0.008), 0.028), under2(add(heel, forward, 0.02), 0.038), under2(ball, 0.05), under2(mix(ball, toe, 0.7), 0.046, tip), under2(add(toe, tip.up, 0.02), 0.03, tip)], SHIRT, footZ + 0.0118, { far: away(footZ), lit: 0 });
    solid([heelBack, heelTop, collar, instep, heelTop, instep, widest, cross(mix(ball, toe, 0.7), 0.041, 0.044, tip), cross(add(toe, tip.up, 0.016), 0.028, 0.03, tip)], SHOE, footZ + 0.012, { far: away(footZ), shadow: 0, lit: 0 });
  }

  for (const { at: c, along, born } of extra.bars ?? []) {
    if (born <= 0) continue;
    const end = (k: number) => add(c, along, k * born);
    bone(end(-0.085), end(0.085), [0.0125, 0.0125], STEEL, { near: 0.1, shadow: 0.3 });
    for (const s of [-1, 1]) {
      bone(end(s * 0.066), end(s * 0.094), [0.047, 0.047, 0.047], PLATE, { near: 0.102 + 0.004 * s });
      bone(end(s * 0.094), end(s * 0.112), [0.036, 0.036, 0.035], PLATE, { near: 0.103 + 0.004 * s, shadow: 0.2 });
    }
  }

  parts.sort((p, q) => p.z - q.z).forEach((p) => p.draw());
}
