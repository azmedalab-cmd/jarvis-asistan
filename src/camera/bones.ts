/** Elin ve vücudun kemikleri arasındaki açılar */
import type { Point } from "./hands";

export const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y + a.z * b.z;
export const cross = (a: Point, b: Point): Point => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
export const long = (a: Point) => Math.hypot(a.x, a.y, a.z);
/** İki doğrunun arası (derece); aynı yöne bakıyorlarsa 0 */
export const between = (a: Point, b: Point) => (Math.acos(Math.max(-1, Math.min(1, dot(a, b) / (long(a) * long(b) || 1)))) * 180) / Math.PI;

/** El düzleminin kameraya dönüklüğü: 0 yandan; ucu (1 ya da -1) tam karşıdan, işareti elin hangi yüzünün göründüğünü söyler. */
export function facingOf(hand: Point[]): number {
  const normal = cross(sub(hand[5]!, hand[0]!), sub(hand[17]!, hand[0]!));
  return normal.z / (long(normal) || 1);
}

/** Parmağın eklemleri: kökünden ucuna */
export const JOINTS = [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];
/** Eklemlerdeki bükülmelerin toplamı (derece): düz parmakta ilki, yumrukta ikincisi */
const BENDS: [number, number][] = [[35, 105], [35, 200], [30, 205], [30, 205], [35, 200]];

/** Beş parmağın kapanma oranı (0-1). Eklem açılarından bulunur; elin hangi yüzünün göründüğü fark etmez. */
export function bendsOf(hand: Point[]): number[] {
  return JOINTS.map((joints, i) => {
    const bones = [0, ...joints].map((id) => hand[id]!).map((p, k, all) => (k ? sub(p, all[k - 1]!) : p)).slice(1);
    const total = bones.slice(1).reduce((sum, bone, k) => sum + between(bones[k]!, bone), 0);
    const [straight, shut] = BENDS[i]!;
    return Math.max(0, Math.min(1, (total - straight) / (shut - straight)));
  });
}
