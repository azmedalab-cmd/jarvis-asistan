import { BODY } from "../src/camera/stage";
import { add, turned, type Joints, type V } from "../src/spor/figure";

/**
 * Kameranın karşısındaki kişi, uygulamadaki insan modelidir: doğru yapınca antrenör hiçbir şeye yanlış dememeli,
 * duruşu bilerek bozulunca tam o yanlışı bulmalı. Görüntü 4:3, kamera 1 metre yukarıda.
 */
export const ASPECT = 4 / 3;
export interface View {
  /** Dönüşü (derece): 90 ekranın sağına bakar */
  yaw?: number;
  /** Kameraya uzaklığı ve ortadan kayması (metre) */
  away?: number;
  shift?: number;
  /** Kameranın göremediği noktalar */
  hide?: number[];
  /** Okuma titremesi: görüntüde ve metrede */
  noise?: () => number;
  /** Modelin derinliği ne kadar doğru tahmin ettiği (1: tam). Gerçek model kameraya uzanan önkolu kısa sanır. */
  depth?: number;
}

export function landmarks(j: Joints): V[] {
  const all: V[] = Array.from({ length: 33 }, () => j.head);
  const side: V = [1, 0, 0];
  const face = add(j.head, j.front, 0.1);
  all[BODY.nose] = face;
  for (const [i, x] of [[1, -1], [2, -1], [3, -1], [4, 1], [5, 1], [6, 1]] as const) all[i] = add(add(add(j.head, j.front, 0.08), j.up, 0.03), side, x * 0.03);
  [all[7], all[8]] = [add(j.head, side, -0.075), add(j.head, side, 0.075)];
  [all[9], all[10]] = [add(add(face, j.up, -0.05), side, -0.02), add(add(face, j.up, -0.05), side, 0.02)];
  const put = (first: number, pair: readonly [V, V]) => ([all[first], all[first + 1]] = pair);
  put(11, j.shoulders); put(13, j.elbows); put(15, j.wrists); put(17, j.hands); put(19, j.hands); put(21, j.hands);
  put(23, j.hips); put(25, j.knees); put(27, j.ankles); put(29, j.heels); put(31, j.toes);
  return all;
}

/** Kamera modelinin vereceği noktalar (aynasız) */
export function seen(j: Joints, { yaw = 0, away = 2.6, shift = 0, hide = [], noise = () => 0, depth: guess = 1 }: View) {
  const half = Math.tan((47 / 2) * (Math.PI / 180));
  const spin = landmarks(j).map((p) => turned(p, yaw));
  const hip = add(spin[23]!, spin[24]!).map((n) => n / 2) as unknown as V;
  const far = yaw > 45 ? [14, 16, 18, 20, 22] : yaw < -45 ? [13, 15, 17, 19, 21] : [];
  const points = spin.map(([x, y, z], i) => {
    const depth = away - z;
    const mirrored = 0.5 + (x + shift) / (depth * half * 2 * ASPECT);
    return { x: 1 - mirrored + noise() * 0.004, y: 0.5 - (y - 1) / (depth * half * 2) + noise() * 0.004, z: 0, seen: hide.includes(i) ? 0.1 : far.includes(i) ? 0.3 : 0.95 };
  });
  return { points, world: spin.map(([x, y, z]) => ({ x: -(x - hip[0]) + noise() * 0.012, y: -(y - hip[1]) + noise() * 0.012, z: -(z - hip[2]) * guess + noise() * 0.03 })) };
}
