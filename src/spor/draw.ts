/** Kullanıcının üstüne çizilen iskelet: doğru yer yeşil, yanlış yer kırmızı. Hareketi gösteren model `trainer.ts` içindedir. */
import { ahead, BODY, type Body, type BodyPart } from "../camera/stage";
import type { Verdict } from "./coach";
import { dress } from "./dress";
import type { Segment } from "./exercises";
import { both } from "./figure";

type G = CanvasRenderingContext2D;
type P = readonly [x: number, y: number];

export const GOOD = "#6fe3a4";
export const WRONG = "#ff5d6c";
/** Işıma, çizginin altındaki aynı renkte kalın ve saydam çizgidir; bulanıklık her karede pahalıdır. */
const HALO = { more: 16, alpha: 0.2 };

/** Ucu oklu yol */
function arrow(g: G, way: P[], color: string, width: number): void {
  const [end, before] = [way.at(-1)!, way.at(-3) ?? way[0]!];
  const a = Math.atan2(end[1] - before[1], end[0] - before[0]);
  const head = width * 3.6;
  g.save();
  g.lineCap = "round";
  g.lineJoin = "round";
  for (const [stroke, extra] of [["rgb(3 12 20 / 0.7)", width * 0.9], [color, 0]] as const) {
    g.strokeStyle = g.fillStyle = stroke;
    g.lineWidth = width + extra;
    g.beginPath();
    way.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
    g.beginPath();
    g.moveTo(end[0] + Math.cos(a) * head, end[1] + Math.sin(a) * head);
    for (const s of [2.45, -2.45]) g.lineTo(end[0] + Math.cos(a + s) * head * 0.8, end[1] + Math.sin(a + s) * head * 0.8);
    g.closePath();
    g.fill();
    if (extra) g.stroke();
  }
  g.restore();
}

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
  g.strokeStyle = dress.soft;
  g.lineWidth = thick * 0.5;
  g.beginPath();
  g.arc(...middle, wide, 0, 7);
  g.stroke();
}

/**
 * Yeri belli olmayan sözün (“Daha yavaş yapın”) sol üst köşesi: kişinin arkasında, omuz hizasında; sığmazsa önünde, o da
 * olmazsa başının üstünde. `wide`: çizim alanının eni · `w`, `h`: yazının boyu
 */
export function beside(body: Body, area: Area, wide: number, w: number, h: number): P {
  const seen = body.points.filter((p) => p.seen > 0.2);
  const xs = seen.map((p) => area.x + p.x * area.width);
  const top = area.y + Math.min(...seen.map((p) => p.y)) * area.height;
  const gap = 56;
  const [right, left] = [Math.max(...xs) + gap, Math.min(...xs) - gap - w];
  const x = (p: BodyPart) => body.points[BODY[p]]!.x;
  const sides = x("nose") > (x("leftEar") + x("rightEar")) / 2 ? [left, right] : [right, left];
  const side = sides.find((at) => at >= 20 && at + w <= wide - 14);
  return side === undefined ? [(wide - w) / 2, top - h - gap] : [side, top + 40];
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
    g.strokeStyle = bad ? WRONG : known ? GOOD : dress.soft;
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
