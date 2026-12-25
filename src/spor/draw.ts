/** Spor ekranının çizimleri: hareketi gösteren insan modeli ve kullanıcının üstüne çizilen iskelet. */
import { ahead, BODY, type Body, type BodyPart } from "../camera/stage";
import type { Verdict } from "./coach";
import type { Segment } from "./exercises";
import { add, both, jointsOf, mix, POSES, seated, sub, turned, type ExerciseId, type Joints, type V } from "./figure";

type G = CanvasRenderingContext2D;
type P = readonly [x: number, y: number];

export const GOOD = "#6fe3a4";
export const WRONG = "#ff5d6c";
/** Emin olunmayan yer ve baş: yeşil ya da kırmızı değildir. */
const LIGHT = "#dcd1ff";
/** Işıma, çizginin altındaki aynı renkte kalın ve saydam çizgidir; bulanıklık her karede pahalıdır. */
const HALO = { more: 16, alpha: 0.2 };
/** Hareketin yolu. Beyaza yakındır: Ultron'un kırmızısında "yanlış" sanılmasın. */
const WAY = "#e6f6fc";
/** [açık, asıl, gölge] */
type Tone = readonly [string, string, string];
// Yanyana parçalar tek beden gibi görünsün diye açıkla gölge arası dardır.
const SKIN: Tone = ["#f1c4a4", "#e2aa87", "#c48a68"];
const SHIRT: Tone = ["#5fb7d6", "#3f9cc0", "#2b7896"];
const SHORTS: Tone = ["#40566d", "#2f4358", "#213143"];
/** Velmor görünüşünde model de mor giyinir. */
const VIOLET: { shirt: Tone; shorts: Tone } = { shirt: ["#9a7ce0", "#7a56c6", "#5a3c9e"], shorts: ["#4d4268", "#3a3152", "#272039"] };
const SHOE: Tone = ["#ffffff", "#dfe8ee", "#9fb0bd"];
const HAIR: Tone = ["#3f3028", "#35281f", "#2b2018"];
const CHAIR: Tone = ["#5d7185", "#42566a", "#2c3b4a"];
const STEEL: Tone = ["#c9d6df", "#8296a5", "#53636f"];

/** Hafif yukarıdan bakılır: yer ve derinlik anlaşılsın. */
const PITCH = (9 * Math.PI) / 180;

/** Ağırlıkla yapılan hareketlerde sapın yönü */
const WEIGHTS: Partial<Record<ExerciseId, "side" | "front">> = { curl: "side", raise: "front" };
const ON_FLOOR = new Set<ExerciseId>(["pushup", "plank"]);
/** Hareketin yolu bu eklemle gösterilir. */
const PATH: Partial<Record<ExerciseId, (j: Joints) => V>> = {
  curl: (j) => j.hands[0], raise: (j) => j.hands[0], squat: (j) => j.pelvis, lunge: (j) => j.pelvis, pushup: (j) => j.chest,
};

function spot(j: Joints, part: BodyPart): V {
  const [, side, name] = /^(left|right)(\w+)$/.exec(part) ?? [];
  const pairs: Record<string, readonly [V, V]> = { Shoulder: j.shoulders, Elbow: j.elbows, Wrist: j.wrists, Hip: j.hips, Knee: j.knees, Ankle: j.ankles };
  return pairs[name ?? ""]?.[side === "left" ? 0 : 1] ?? j.head;
}

function hull(points: P[]): P[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: P[]) => {
    const out: P[] = [];
    for (const p of list) {
      while (out.length > 1) {
        const [a, b] = [out.at(-2)!, out.at(-1)!];
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break;
        out.pop();
      }
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.reverse())];
}

/** Uçları yuvarlak, bir ucu öbüründen kalın çubuk; `swell` başa yakın yerdeki kas kabarıklığıdır. */
function rod(g: G, [ax, ay]: P, [bx, by]: P, ra: number, rb: number, swell = 0): void {
  const a = Math.atan2(by - ay, bx - ax);
  const [nx, ny] = [Math.sin(a), -Math.cos(a)];
  const [mx, my, r] = [ax + (bx - ax) * 0.36, ay + (by - ay) * 0.36, ra + (rb - ra) * 0.36 + swell * 2];
  g.beginPath();
  g.arc(ax, ay, ra, a + Math.PI / 2, a - Math.PI / 2);
  if (swell) g.quadraticCurveTo(mx + nx * r, my + ny * r, bx + nx * rb, by + ny * rb);
  g.arc(bx, by, rb, a - Math.PI / 2, a + Math.PI / 2);
  if (swell) g.quadraticCurveTo(mx - nx * r, my - ny * r, ax - nx * ra, ay - ny * ra);
  g.closePath();
}

export interface Look {
  /** Bakış açısı (derece): 0 önden, 90 sağa dönük, -90 sola dönük */
  yaw: number;
  /** Kullanıcının yanlış yaptığı yer; modelde doğrusu yeşil parlar. */
  glow?: readonly Segment[] | undefined;
  /** Hareketin yolu çizilsin mi */
  path?: boolean;
}

/** Modeli, hareketin `t` anında (0-1) tuvalin ortasına çizer. */
export function drawFigure(g: G, id: ExerciseId, t: number, size: number, look: Look): void {
  const floor = ON_FLOOR.has(id);
  const scale = size / (floor ? 1.95 : 2.08);
  // Yandan bakınca kişi ileri geri gider; ortada kalsın.
  const flat = draw(g, jointsOf(POSES[id](t)), size, scale, floor ? [0, 0.42, -0.02] : [0, 0.9, id === "squat" ? -0.1 : 0], look, { floor, bar: WEIGHTS[id] });
  const key = PATH[id];
  if (!look.path || !key) return;
  const way = Array.from({ length: 11 }, (_, i) => flat(key(jointsOf(POSES[id](i / 10)))).at);
  // Yol modelin yanından geçsin ki üstünü örtmesin.
  const aside = id === "squat" || id === "lunge" ? size * 0.2 * (look.yaw > 20 ? -1 : 1) : id === "curl" && Math.abs(look.yaw) < 20 ? size * -0.12 : 0;
  arrow(g, way.map(([x, y]) => [x + aside, y - (floor ? size * 0.11 : 0)]), WAY, size * 0.011, true);
}

/** Sandalyede oturan model, yandan; `bent` 0 dik, 1 kambur */
export function drawSeated(g: G, bent: number, size: number): void {
  draw(g, seated(bent), size, size / 1.62, [0, 0.68, 0.16], { yaw: 80 }, { floor: false, chair: true });
}

interface Scene {
  floor: boolean;
  bar?: "side" | "front" | undefined;
  chair?: boolean;
}

/** Eklemleri insana çevirir; bir yerin tuvaldeki karşılığını veren işlevi döndürür. */
function draw(g: G, j: Joints, size: number, scale: number, center: V, look: Look, { floor, bar, chair }: Scene): (p: V) => { at: P; z: number } {
  const flat = (p: V): { at: P; z: number } => {
    const [x, y, z] = turned(sub(p, center), look.yaw);
    return { at: [size / 2 + x * scale, size / 2 - (y * Math.cos(PITCH) - z * Math.sin(PITCH)) * scale], z };
  };
  const ground = floor ? 1.05 : 0.42;
  const mat = Array.from({ length: 28 }, (_, i) => (i / 28) * Math.PI * 2).map((a) => flat([Math.cos(a) * 0.42, 0, (floor ? -0.02 : 0) + Math.sin(a) * ground]).at);
  trace(g, mat);
  g.fillStyle = "rgb(170 205 224 / 0.1)";
  g.fill();
  // Ayakların altı koyudur: model havada durmaz.
  trace(g, mat.map(([x, y]): P => [size / 2 + (x - size / 2) * 0.7, mat[7]![1] + (mat[21]![1] - mat[7]![1]) / 2 + (y - (mat[7]![1] + mat[21]![1]) / 2) * 0.7]));
  g.fillStyle = "rgb(2 8 14 / 0.4)";
  g.fill();

  const { shirt, shorts } = document.body.dataset.look === "velmor" ? VIOLET : { shirt: SHIRT, shorts: SHORTS };
  const parts: { z: number; draw(): void }[] = [];
  const paint = (tone: Tone, from: P, to: P) => {
    const fill = g.createLinearGradient(from[0], from[1], to[0], to[1]);
    tone.forEach((c, i) => fill.addColorStop([0, 0.42, 1][i]!, c));
    g.fillStyle = fill;
    g.fill();
  };
  const limb = (a: V, b: V, ra: number, rb: number, tone: Tone, nearer = 0, swell = 0) => {
    const [p, q] = [flat(a), flat(b)];
    parts.push({ z: (p.z + q.z) / 2 + nearer, draw: () => {
      rod(g, p.at, q.at, ra * scale, rb * scale, swell * scale);
      // Işık sol üstten gelir; kemiğin enine doğru koyulaşır.
      const angle = Math.atan2(q.at[1] - p.at[1], q.at[0] - p.at[0]) + Math.PI / 2;
      const flip = Math.cos(angle) + Math.sin(angle) > 0 ? 1 : -1;
      const [dx, dy] = [Math.cos(angle) * ra * scale * flip, Math.sin(angle) * ra * scale * flip];
      const [cx, cy] = [(p.at[0] + q.at[0]) / 2, (p.at[1] + q.at[1]) / 2];
      paint(tone, [cx - dx, cy - dy], [cx + dx, cy + dy]);
    } });
  };
  const ring = (at: V, rx: number, rz: number): V[] =>
    Array.from({ length: 14 }, (_, i) => (i / 14) * Math.PI * 2).map((a) => add([at[0] + Math.cos(a) * rx, at[1], at[2]], j.front, Math.sin(a) * rz));
  const solid = (points: V[], tone: Tone, z: number) => {
    const seen = hull(points.map((p) => flat(p).at));
    const xs = seen.map((p) => p[0]);
    const y = seen[0]![1];
    parts.push({ z, draw: () => {
      trace(g, seen);
      paint(tone, [Math.min(...xs), y], [Math.max(...xs), y]);
    } });
  };

  const along = (k: number) => add(j.pelvis, j.up, k);
  const middle = flat(along(0.25)).z;
  solid([...ring(along(0.08), 0.15, 0.1), ...ring(along(0.2), 0.135, 0.09), ...ring(along(0.38), 0.172, 0.108), ...ring(along(0.47), 0.196, 0.08), ...ring(along(0.52), 0.165, 0.062), ...ring(along(0.55), 0.07, 0.05)], shirt, middle);
  solid([...ring(along(-0.09), 0.145, 0.098), ...ring(along(-0.02), 0.166, 0.106), ...ring(along(0.1), 0.15, 0.1)], shorts, middle - 0.01);
  limb(along(0.52), add(j.head, j.up, -0.07), 0.05, 0.046, SKIN, -0.02);

  // Baş: yandan bakınca öne doğru uzar; burun baktığı yönü gösterir.
  const skull = (k: number, up: number, back: number) => [-0.09, -0.05, 0, 0.05, 0.09].flatMap((h) => {
    const r = Math.sqrt(Math.max(0, 1 - (h / 0.115) ** 2)) * k;
    return ring(add(add(j.head, j.up, h + up), j.front, back), 0.078 * r, 0.092 * r);
  });
  const face = flat(add(j.head, j.front, 0.1));
  const skullZ = flat(j.head).z;
  solid(skull(1, 0, 0), SKIN, skullZ);
  limb(add(add(j.head, j.front, 0.085), j.up, -0.005), add(add(j.head, j.front, 0.1), j.up, -0.018), 0.012, 0.014, SKIN);
  const hair = skull(1.06, 0.022, -0.022).filter((p) => {
    const d = sub(p, j.head);
    const [u, f] = [d[0] * j.up[0] + d[1] * j.up[1] + d[2] * j.up[2], d[0] * j.front[0] + d[1] * j.front[1] + d[2] * j.front[2]];
    return u > 0.045 || (f < -0.02 && u > -0.05);
  });
  // Karşıdan bakınca saç yüzün arkasında, tepesi üstünde kalır.
  solid(hair.filter((p) => sub(p, j.head)[1] * j.up[1] + sub(p, j.head)[2] * j.up[2] > 0.045), HAIR, skullZ + 0.06);
  solid(hair, HAIR, skullZ - (face.z > skullZ + 0.05 ? 0.05 : -0.05));
  // Küçük resimde gözler yüzü kapatır.
  if (face.z > skullZ + 0.04 && scale > 75) {
    parts.push({ z: face.z + 0.05, draw: () => {
      g.fillStyle = "#3a2a22";
      for (const s of [-1, 1]) {
        const eye = flat(add(add([j.head[0] + s * 0.03, j.head[1], j.head[2]], j.up, 0.012), j.front, 0.085)).at;
        g.beginPath();
        g.arc(eye[0], eye[1], Math.max(1, 0.009 * scale), 0, 7);
        g.fill();
      }
    } });
  }

  /** Giysi, bacak ya da kol bakana doğru uzansa da onun önünde kalsın; `middle` giysinin kemikteki orta yeridir. */
  const worn = (a: V, b: V, middle: number) => (flat(b).z - flat(a).z) * (0.5 - middle) + 0.012;
  for (const i of [0, 1] as const) {
    const sleeve = mix(j.shoulders[i], j.elbows[i], 0.45);
    limb(j.shoulders[i], j.elbows[i], 0.05, 0.036, SKIN, 0, 0.006);
    limb(j.shoulders[i], sleeve, 0.061, 0.056, shirt, worn(j.shoulders[i], j.elbows[i], 0.225));
    limb(j.elbows[i], j.wrists[i], 0.037, 0.025, SKIN, 0.006, 0.007);
    limb(j.wrists[i], mix(j.wrists[i], j.hands[i], 0.85), 0.027, 0.033, SKIN, 0.008);
    limb(j.hips[i], j.knees[i], 0.078, 0.049, SKIN);
    limb(j.hips[i], mix(j.hips[i], j.knees[i], 0.6), 0.088, 0.077, shorts, worn(j.hips[i], j.knees[i], 0.3));
    limb(j.knees[i], j.ankles[i], 0.048, 0.03, SKIN, 0.004, 0.011);
    // Beyaz çorap ve ayakkabı
    limb(mix(j.knees[i], j.ankles[i], 0.84), j.ankles[i], 0.036, 0.034, SHOE, worn(j.knees[i], j.ankles[i], 0.92));
    limb(j.heels[i], j.toes[i], 0.039, 0.031, SHOE, 0.01);
    if (!bar) continue;
    const across: V = bar === "side" ? [1, 0, 0] : [0, 0, 1];
    const end = (k: number) => add(j.hands[i], across, k);
    limb(end(-0.08), end(0.08), 0.013, 0.013, STEEL, 0.05);
    for (const k of [-1, 1]) limb(end(k * 0.075), end(k * 0.11), 0.045, 0.045, STEEL, 0.052);
  }

  if (chair) {
    limb([0, 0.42, -0.14], [0, 0.42, 0.2], 0.04, 0.04, CHAIR, -0.3);
    limb([0, 0.42, -0.17], [0, 1, -0.24], 0.03, 0.03, CHAIR, -0.3);
    for (const z of [-0.14, 0.18]) limb([0, 0.4, z], [0, 0.02, z * 1.15], 0.022, 0.018, CHAIR, -0.31);
  }

  for (const [a, b] of look.glow ?? []) {
    const [p, q] = [flat(spot(j, a)), flat(spot(j, b))];
    rod(g, p.at, q.at, 0.15 * scale, 0.15 * scale);
    g.fillStyle = "rgb(69 224 138 / 0.5)";
    g.fill();
  }
  parts.sort((a, b) => a.z - b.z).forEach((p) => p.draw());

  return flat;
}

function trace(g: G, points: readonly P[]): void {
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
}

/** Ucu oklu yol */
function arrow(g: G, way: P[], color: string, width: number, dashed = false): void {
  const [end, before] = [way.at(-1)!, way.at(-3) ?? way[0]!];
  const a = Math.atan2(end[1] - before[1], end[0] - before[0]);
  const head = width * 3.6;
  g.save();
  g.lineCap = "round";
  g.lineJoin = "round";
  for (const [stroke, extra] of [["rgb(3 12 20 / 0.7)", width * 0.9], [color, 0]] as const) {
    g.strokeStyle = g.fillStyle = stroke;
    g.lineWidth = width + extra;
    g.setLineDash(dashed ? [width * 0.1, width * 2.4] : []);
    g.beginPath();
    way.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
    g.setLineDash([]);
    g.beginPath();
    g.moveTo(end[0] + Math.cos(a) * head, end[1] + Math.sin(a) * head);
    for (const s of [2.45, -2.45]) g.lineTo(end[0] + Math.cos(a + s) * head * 0.8, end[1] + Math.sin(a + s) * head * 0.8);
    g.closePath();
    g.fill();
    if (extra) g.stroke();
  }
  g.restore();
}

// ---- Kullanıcının iskeleti ----

const sided = (a: string, b: string) => both((_, i) => [`${i ? "right" : "left"}${a}`, `${i ? "right" : "left"}${b}`] as unknown as Segment);
const SKELETON: Segment[] = [
  ["leftShoulder", "rightShoulder"], ["leftHip", "rightHip"], ...sided("Shoulder", "Hip"),
  ...sided("Shoulder", "Elbow"), ...sided("Elbow", "Wrist"), ...sided("Hip", "Knee"), ...sided("Knee", "Ankle"), ...sided("Heel", "Toe"),
];
const same = ([a, b]: Segment, [c, d]: Segment) => (a === c && b === d) || (a === d && b === c);

/** Görüntünün ekranda kapladığı yer */
export interface Area {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Baş boş bir halkadır: kulakların ortasında, omuz genişliğine göre. */
function drawHead(g: G, body: Body, point: (p: BodyPart) => P, thick: number): void {
  if ((["nose", "leftEar", "rightEar"] as const).some((p) => body.points[BODY[p]]!.seen < 0.3)) return;
  const [nose, a, b] = [point("nose"), point("leftEar"), point("rightEar")];
  const middle: P = [(a[0] + b[0] + nose[0]) / 3, (a[1] + b[1] + nose[1]) / 3];
  // Yandan görünen kişide kulaklar üst üste gelir; burun ile kulağın arası o zaman başın enini verir.
  const wide = Math.max(Math.hypot(a[0] - b[0], a[1] - b[1]) * 0.62, Math.hypot(nose[0] - (a[0] + b[0]) / 2, nose[1] - (a[1] + b[1]) / 2) * 1.05, thick * 1.8);
  g.strokeStyle = LIGHT;
  g.lineWidth = thick * 0.5;
  g.beginPath();
  g.arc(...middle, wide, 0, 7);
  g.stroke();
}

/** İskeleti çizer; en önemli yanlışın yanına yazılacak yeri döndürür. */
export function drawBody(g: G, body: Body, v: Verdict, area: Area, late: number, now: number): P | null {
  const point = (p: BodyPart): P => {
    const { x, y } = ahead(body.points[BODY[p]]!, late);
    return [area.x + x * area.width, area.y + y * area.height];
  };
  const long = Math.hypot(...(["leftShoulder", "leftHip"] as const).map(point).reduce((a, b) => [a[0] - b[0], a[1] - b[1]])) || 1;
  const thick = Math.max(5, Math.min(17, long * 0.075));
  const wrong = v.faults.flatMap((f) => f.limbs);
  const bones = SKELETON.filter(([a, b]) => Math.min(body.points[BODY[a]]!.seen, body.points[BODY[b]]!.seen) > 0.2)
    .map((s) => ({ s, bad: wrong.some((w) => same(w, s)), sure: v.sure(s) }))
    // Kırmızı her şeyin üstünde kalsın.
    .sort((a, b) => Number(a.bad) - Number(b.bad));
  g.lineCap = "round";
  for (const { s, bad, sure } of bones) {
    const [a, b] = [point(s[0]), point(s[1])];
    const known = bad || (sure && v.state !== "away");
    const width = bad ? thick * 1.5 : known ? thick : thick * 0.5;
    g.strokeStyle = bad ? WRONG : known ? GOOD : LIGHT;
    g.beginPath();
    g.moveTo(...a);
    g.lineTo(...b);
    if (known) {
      g.globalAlpha = HALO.alpha;
      g.lineWidth = width + HALO.more * (area.height / 830);
      g.stroke();
    }
    g.globalAlpha = known ? 1 : 0.55;
    g.lineWidth = width;
    g.stroke();
  }
  g.globalAlpha = 1;
  drawHead(g, body, point, thick);
  const [main] = v.faults;
  if (!main?.push) return main?.limbs[0] ? point(main.limbs[0][1]) : null;
  const from = point(main.push.part);
  // Ok ileri geri gider: oraya doğru götürülecek.
  const go = 0.2 + 0.25 * ((now / 700) % 1);
  const [dx, dy] = [main.push.x * long, main.push.y * long];
  arrow(g, [0, 0.25, 0.5].map((k): P => [from[0] + dx * (go + k), from[1] + dy * (go + k)]), GOOD, thick * 0.75);
  return from;
}
