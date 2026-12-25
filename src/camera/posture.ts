/**
 * Masada oturan kişinin baş ve omuzları. Duruş uyarısı (`src/spor/`) bunlara bakıp karar verir; burada karar verilmez.
 * Kullanımı: `Camera.onPosture` ve `Camera.posture`.
 */
import type { Point } from "./hands";

/** Yerler 0-1 arasında ve aynalıdır; sağ ve sol, kullanıcının kendi sağı ve soludur. */
export interface Posture {
  /** Görüntünün geldiği an (performance.now() ile aynı saat) */
  at: number;
  /** Başın ortası: iki kulağın arası, kulak görünmüyorsa gözlerin arası */
  head: { x: number; y: number };
  leftShoulder: { x: number; y: number };
  rightShoulder: { x: number; y: number };
  /** İki omuzun arası (görüntünün boyuna oranı). Kameraya yaklaşınca büyür. */
  width: number;
  /**
   * Başın omuz çizgisinden yüksekliği, omuz arasına bölünmüş. Kambur oturunca ya da baş öne düşünce azalır; kameraya
   * uzaklık değiştirmez. Kişiden kişiye ve kameranın yerine göre değişir: yalnızca kişinin kendi dik oturuşuyla karşılaştırın.
   */
  neck: number;
  /** Omuz çizgisinin eğikliği (derece); kullanıcının sağ omuzu aşağıdaysa artı */
  tilt: number;
  /** Baş ve omuzların en az görüneni (0-1). Yarıdan azı hiç verilmez. */
  confidence: number;
}

const SURE = 0.5;
const [NOSE, LEFT_EYE, RIGHT_EYE, LEFT_EAR, RIGHT_EAR, LEFT, RIGHT] = [0, 2, 5, 7, 8, 11, 12] as const;

/** Vücut modelinin noktalarından duruş. Omuzlar ya da baş görünmüyorsa `null`. */
export function postureOf(points: (Point & { seen: number })[] | undefined, aspect: number, at: number): Posture | null {
  if (points?.length !== 33) return null;
  const seen = (i: number) => {
    const p = points[i]!;
    return p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1 ? p.seen : 0;
  };
  const middle = (a: number, b: number) => ({ x: 1 - (points[a]!.x + points[b]!.x) / 2, y: (points[a]!.y + points[b]!.y) / 2 });
  const ears = Math.min(seen(LEFT_EAR), seen(RIGHT_EAR));
  const eyes = Math.min(seen(LEFT_EYE), seen(RIGHT_EYE), seen(NOSE));
  const confidence = Math.min(Math.max(ears, eyes), seen(LEFT), seen(RIGHT));
  if (!(confidence >= SURE)) return null;
  const head = ears >= SURE ? middle(LEFT_EAR, RIGHT_EAR) : middle(LEFT_EYE, RIGHT_EYE);
  const [l, r] = [points[LEFT]!, points[RIGHT]!];
  const [dx, dy] = [(l.x - r.x) * aspect, l.y - r.y];
  const width = Math.hypot(dx, dy);
  // Yandan duran kişinin omuz arası sıfıra yaklaşır; oran anlamını yitirir.
  if (width < 0.12) return null;
  return {
    at,
    head,
    leftShoulder: { x: 1 - l.x, y: l.y },
    rightShoulder: { x: 1 - r.x, y: r.y },
    width,
    neck: ((l.y + r.y) / 2 - head.y) / width,
    tilt: (Math.atan2(-dy, Math.abs(dx)) * 180) / Math.PI,
    confidence,
  };
}

/** Birkaç bakışın ortancası: tek bakıştaki titreme ve kısa kıpırdanma örneği bozmasın. */
export function typical(all: Posture[]): Posture | null {
  const last = all.at(-1);
  if (!last) return null;
  const mid = (of: (p: Posture) => number) => all.map(of).sort((a, b) => a - b)[all.length >> 1]!;
  const spot = (of: (p: Posture) => { x: number; y: number }) => ({ x: mid((p) => of(p).x), y: mid((p) => of(p).y) });
  return {
    at: last.at,
    head: spot((p) => p.head),
    leftShoulder: spot((p) => p.leftShoulder),
    rightShoulder: spot((p) => p.rightShoulder),
    width: mid((p) => p.width),
    neck: mid((p) => p.neck),
    tilt: mid((p) => p.tilt),
    confidence: mid((p) => p.confidence),
  };
}
