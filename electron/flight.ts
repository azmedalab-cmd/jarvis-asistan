/**
 * Pilot'un imlecinin yolu. İmleç düz gitmez: atılmış bir iplik gibi hafifçe yukarıdan dolanır, ağır kalkıp ağır konar.
 * Penceresini `pilot.ts` bu yolda taşır; dönmesi, kanatları ve kuyruğu `public/imlec.html` içindeki CSS'tir, aynı sürede biter.
 */
export type Spot = { x: number; y: number };
export interface Flight {
  /** `part` (0-1) anındaki yer */
  at(part: number): Spot;
  /** Gövdenin yolun başındaki ve sonundaki yönü (derece): sayfadaki --from ve --to */
  from: number;
  to: number;
  /** Kürenin oyuğundaki dik duruş, `to`ya en kısa yandan: --up */
  up: number;
}
/** Uçuşun süresi (ms): kullanıcı ne yapılacağını görsün ve isterse durdursun. Sayfadaki `fly` da bu kadar sürer. */
export const FLIGHT_MS = 380;
/** Konunca gövdenin yönü; sayfadaki --rest */
const REST = 52;
/** Kürenin oyuğunda dik duran V'nin yönü */
const UP = -90;
/** Yolun kavisi, uzaklığın payı; uzun yolda bu kadar pikselle sınırlı */
const BEND = { part: 0.17, most: 120 };

/** `near` açısına en yakın eş açı: imleç konarken hep kısa yandan döner. */
const closest = (angle: number, near: number) => angle - 360 * Math.round((angle - near) / 360);

export function flight(from: Spot, to: Spot): Flight {
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const far = Math.hypot(dx, dy) || 1;
  const bend = Math.min(far * BEND.part, BEND.most) * (dx < 0 ? 1 : -1);
  // Yolun ortasındaki çekim noktası, gidişin üst yanında
  const pull = { x: (from.x + to.x) / 2 - (dy / far) * bend, y: (from.y + to.y) / 2 + (dx / far) * bend };
  const body = (a: Spot, b: Spot) => (Math.atan2(a.y - b.y, a.x - b.x) * 180) / Math.PI;
  const end = closest(body(pull, to), REST);
  return {
    at: (part) => {
      const k = 1 - (1 - part ** 1.5) ** 2.6;
      const mix = (a: number, b: number, c: number) => (1 - k) ** 2 * a + 2 * k * (1 - k) * b + k * k * c;
      return { x: mix(from.x, pull.x, to.x), y: mix(from.y, pull.y, to.y) };
    },
    from: closest(body(from, pull), end),
    to: end,
    up: closest(UP, end),
  };
}
