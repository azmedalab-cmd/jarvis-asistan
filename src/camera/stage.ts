/**
 * Müzik, Spor ve Oyun ekranlarının ortak kamerası: iki elin parmakları, bütün vücut ve dudak. Görüntüyle ve çizimle işi
 * yoktur; modellerin noktalarını alır, ekranda kullanılacak hâle getirir. Kullanımı: `Camera.openStage`.
 *
 * Gecikme: verilen yerler görüntünün geldiği ana (`at`) aittir; çizilene kadar el yol alır. Çizerken
 * `ahead(nokta, performance.now() - frame.at)` ile şimdiki yer bulunur, vuruşun ne zaman ineceğini `arrival` söyler.
 * Eller her kamera karesinde yenilenir: parmakları ve kesin yeri model okur (45-70 ms sonra), arada elin tamamı `flow.ts`
 * ile taşınır. Hızlı vuruşta modelin gözden kaçırdığı el de böyle izlenir.
 */
import { flat, gripOf, type Grip, type Point } from "./hands";
import { Trail, type Gray, type Shot } from "./flow";
import { distance, middle, palmOf, sizeOf } from "./studio";

/** Ekranın istediği bilgiler. Yalnızca istenen modeller çalışır; ekran kartı zayıftır, gereksizini istemeyin. */
export interface StageWants {
  /** En çok kaç el? Tek el iki elden iki kat hızlı izlenir; ikinci ele gerek yoksa 1 isteyin. */
  hands?: 1 | 2;
  body?: boolean;
  lips?: boolean;
}

/** Hareket eden bir nokta. Yerler 0-1 arasında ve aynalıdır: görüntü ayna gibi çizilince tam üstüne düşer. */
export interface Moving {
  x: number;
  y: number;
  /** Saniyede kaç ekran eni ve boyu yol aldığı; aşağı ve sağa artı. Yavaşlayan noktada kısılır, tahmin hedefi aşmasın. */
  vx: number;
  vy: number;
}

export type Side = "left" | "right";
export const FINGERS = ["thumb", "index", "middle", "ring", "pinky"] as const;

/** Parmak; yeri, ucunun yeridir. */
export interface Finger extends Moving {
  name: (typeof FINGERS)[number];
  /**
   * 0 dümdüz, 1 tam kapalı. Flüt tutan elde bütün parmaklar kendiliğinden yarı kapalıdır (gerçek denemede 0,4-0,7): orada
   * `open` yerine, parmağın kişinin kendi tutuşundaki `bend` değerinden ne kadar ayrıldığına bakın.
   */
  bend: number;
  open: boolean;
  /**
   * 0-1: bükülmesi ne kadar güvenilir. Yan duran elde parmaklar üst üste biner ve model yanlış parmağı kapalı gösterir;
   * o sırada `bend` ve `open` son güvenilen hâlinde kalır, bu değer düşer. Dördü birlikte açık ya da kapalıysa her yönden okunur.
   * Notayı parmak seçiyorsa kullanıcıdan elinin içini ya da tersini kameraya çevirmesini isteyin.
   */
  sure: number;
}

/** El; yeri, avucun ortasıdır. */
export interface StageHand extends Moving {
  /** El görüntüde kaldığı sürece değişmez. */
  id: number;
  /** Kullanıcının kendi sağ ya da sol eli */
  side: Side;
  /** Kameraya dönük yüzü: avuç, elin tersi ya da yandan */
  facing: "palm" | "back" | "edge";
  /** 1 avuç tam karşıda, 0 yandan, -1 elin tersi tam karşıda */
  turn: number;
  grip: Grip;
  /** Bileğin görüntüdeki dönüşü (radyan); parmaklar yukarıdayken 0, sağa yatınca artı */
  roll: number;
  /** Elin boyu (görüntünün boyuna oranı) */
  size: number;
  /** 0-1. Yarıdan azken yeni bir şey başlatmayın. */
  confidence: number;
  /** El ne modelle ne de desenle görünüyor. Hareket hâlindeyse ~0,1 saniye gidişini sürdürür (aynı vuruş iki kez sayılmasın), sonra durur. */
  lost: boolean;
  /** Baş, işaret, orta, yüzük, serçe */
  fingers: Finger[];
  /** Çizmek için 21 nokta (MediaPipe sırası) */
  points: Moving[];
}

/** Vücut noktalarının sırası (MediaPipe). Sağ ve sol, kullanıcının kendi sağı ve soludur. */
export const BODY = {
  nose: 0, leftEye: 2, rightEye: 5, leftEar: 7, rightEar: 8, mouthLeft: 9, mouthRight: 10,
  leftShoulder: 11, rightShoulder: 12, leftElbow: 13, rightElbow: 14, leftWrist: 15, rightWrist: 16,
  leftPinky: 17, rightPinky: 18, leftIndex: 19, rightIndex: 20, leftThumb: 21, rightThumb: 22,
  leftHip: 23, rightHip: 24, leftKnee: 25, rightKnee: 26, leftAnkle: 27, rightAnkle: 28,
  leftHeel: 29, rightHeel: 30, leftToe: 31, rightToe: 32,
} as const;
export type BodyPart = keyof typeof BODY;

export interface BodyPoint extends Moving {
  /**
   * 0-1: nokta görünüyor mu? Görüntünün dışındaysa 0'dır. Yarıdan azsa ona göre karar vermeyin. Masadaki kamerada ayaklar
   * ayaktayken bile çoğu zaman görünmez, çömelince dizler de çıkar: çömelmeyi diz açısından değil `crouch` ile sayın.
   */
  seen: number;
}
export interface Body {
  /** 33 nokta; sırası `BODY` */
  points: BodyPoint[];
  /** Aynı noktalar metre olarak, kalçanın ortasına göre (y aşağı, z kameradan uzağa artı). Açılar buradan ölçülür: `angleAt`. */
  world: Point[];
  /**
   * 0 ayakta, 1 iyice çömelmiş (yarım çömelme ~0,5). Omuzların inişinden bulunur, bacakların görünmesi gerekmez; kameraya
   * yürümek sayılmaz. Ayakta duruş kendiliğinden öğrenilir: kullanıcı yarım saniye dik dursun. Oturmak da çömelmek gibidir.
   * Gerçek denemede çömelmeler 0,6-1,0'a çıktı, kalkınca 0'a döndü: 0,5'in üstünde inmiş, 0,2'nin altında kalkmış sayın.
   */
  crouch: number;
  /** Omuz ve kalçaların görünürlüğü (0-1) */
  confidence: number;
  /** Vücut bir an görünmüyor; bilgiler son hâlidir. */
  lost: boolean;
}

export interface StageFrame {
  /** Bu çağrıda yenilenen bilgi; öbürleri son hâlidir. */
  fresh: "hands" | "body" | "lips";
  /** Yenilenen bilginin görüntüsünün geldiği an (performance.now() ile aynı saat) */
  at: number;
  /** Görüntünün gelmesinden bu çağrıya kadar geçen süre (ms) */
  lag: number;
  /** Görüntünün eni / boyu */
  aspect: number;
  /** En çok iki el; istenmediyse boş */
  hands: StageHand[];
  /** Fare ya da klavye kullanılıyor; o sırada eller sayılmaz ve `hands` boştur. */
  busy: boolean;
  /** Kimse yoksa ya da istenmediyse boş */
  body?: Body | undefined;
  /** Öpücük hareketinin gücü (0-1) */
  kiss: number;
  /** Dudaklar öpücük yapıyor mu? Eşikte titremez: flütte ses bununla başlar ve kesilir. */
  kissing: boolean;
}

const clamp = (n: number, min = 0, max = 1) => Math.max(min, Math.min(max, n));

// ---- Hız ve tahmin ----

/** Bundan uzağı tahmin edilmez: insan eli saniyede birkaç kez yön değiştirir. */
const FAR_MS = 110;

/** Kaybolan el bu kadar süre gidişini sürdürür. */
const COAST_MS = 130;

/** Noktanın `ms` sonraki yeri */
export function ahead(p: Moving, ms: number): { x: number; y: number } {
  const s = clamp(ms, 0, FAR_MS) / 1000;
  return { x: p.x + p.vx * s, y: p.y + p.vy * s };
}

/**
 * Nokta kaç ms sonra `y` yüksekliğine iner ya da çıkar? Sayım karenin anından (`at`) başlar; oraya gitmiyorsa `Infinity`.
 * Vuruşta sesi beklemeden başlatmak için: `at + arrival(parmak, y) - performance.now()` ses kartının gecikmesinden azsa
 * çalın, ~45 ms'den uzaksa sonraki kareyi bekleyin. Yalnızca inerken (`vy` > 0,1) sayın. Çaldıktan sonra el inmeyi bırakmadan (`vy` sıfıra yakın ya da eksi)
 * yenisini beklemeyin: çizgiye varmadan çalınan vuruş, aynı inişte ikinci kez sayılır.
 * Gerçek denemede kullanıcının vuruşları ekranın yalnızca onda biri kadardı ve sabit çizginin (0,60) hemen üstünde durup
 * sayılmayanlar oldu: çalgının yüzeyi elin dinlendiği yere yakın olsun ya da inişin durması da vuruş sayılsın.
 */
export function arrival(p: Moving, y: number): number {
  const ms = ((y - p.y) / p.vy) * 1000;
  return ms >= 0 ? ms : Infinity;
}

/** Hız, son bu kadar okumadan geçen doğrudan bulunur; yenisi eskisinin iki katı ağırlıktadır. */
const READS = 4;
const OLD_MS = 260;
/** Bu hızın altında nokta duruyor sayılır (saniyede ekran boyu): titremesi silinir. */
const STILL = 0.05;
const MOVES = 0.25;

/**
 * Tek bir sayının yeri ve hızı. Süzgeç yalnızca duran noktayı yumuşatır; hareket eden nokta hiç geciktirilmez.
 * Yöntem, filmde ve kullanıcının gerçek el kayıtlarında ölçülen on iki yöntemin arasından seçildi.
 */
export class Motion {
  value = 0;
  speed = 0;
  private reads: { v: number; at: number }[] = [];
  private raw = 0;

  next(v: number, at: number): void {
    const last = this.reads.at(-1);
    // Aynı kareye iki model baktıysa ikincisi yalnızca yerine geçer.
    if (last && at - last.at < 8) this.reads.pop();
    this.reads = [...this.reads.filter((r) => at - r.at < OLD_MS), { v, at }].slice(-READS);
    const { reads } = this;
    if (reads.length < 2) {
      this.value = v;
      this.speed = this.raw = 0;
      return;
    }
    let [w, t, m] = [0, 0, 0];
    reads.forEach((r, i) => {
      const k = 2 ** i;
      w += k;
      t += k * (r.at - at);
      m += k * r.v;
    });
    [t, m] = [t / w, m / w];
    let [up, down] = [0, 0];
    reads.forEach((r, i) => {
      const k = 2 ** i;
      up += k * (r.at - at - t) * (r.v - m);
      down += k * (r.at - at - t) ** 2;
    });
    const slope = down ? up / down : 0;
    const speed = slope * 1000;
    const before = this.raw;
    this.raw = speed;
    const moving = clamp((Math.abs(speed) - STILL) / (MOVES - STILL));
    // Yavaşlayan ya da dönen noktanın önüne geçilmez.
    const brake = before * speed <= 0 ? 0 : Math.min(1, (speed / before) ** 2);
    this.speed = speed * moving * brake;
    const fit = m - slope * t;
    this.value += (fit - this.value) * (0.35 + 0.65 * moving);
  }

  /** Nokta görünmüyor: yeri kalır, hızı unutulur. */
  rest(): void {
    this.speed = this.raw = 0;
    this.reads = [];
  }
}

/** Elin hızı ile parmağın ele göre hızının toplamı. Giden elde ters yöne sıçrayan parmak yanlış okunmuştur; o an hızı yoktur. */
const joined = (hand: number, own: number): number => (Math.abs(hand) > MOVES / 2 && hand * (hand + own) < 0 ? 0 : hand + own);

class Spot {
  private x = new Motion();
  private y = new Motion();
  next(p: { x: number; y: number }, at: number): Moving {
    this.x.next(p.x, at);
    this.y.next(p.y, at);
    return this.now;
  }
  rest(): Moving {
    this.x.rest();
    this.y.rest();
    return this.now;
  }
  private get now(): Moving {
    return { x: this.x.value, y: this.y.value, vx: this.x.speed, vy: this.y.speed };
  }
}

// ---- Parmaklar ve elin yüzü ----

const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: Point, b: Point): Point => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const long = (a: Point) => Math.hypot(a.x, a.y, a.z);
/** İki doğrunun arası (derece); aynı yöne bakıyorlarsa 0 */
const between = (a: Point, b: Point) => (Math.acos(clamp(dot(a, b) / (long(a) * long(b) || 1), -1, 1)) * 180) / Math.PI;

/** `b` noktasındaki açı (derece): kol düzken 180. Vücudun `world` noktalarıyla kullanın; kameranın açısından etkilenmez. */
export const angleAt = (a: Point, b: Point, c: Point): number => between(sub(a, b), sub(c, b));

/** Parmağın eklemleri: kökünden ucuna */
const JOINTS = [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];
/** Eklemlerdeki bükülmelerin toplamı (derece): düz parmakta ilki, yumrukta ikincisi */
const BENDS: [number, number][] = [[35, 105], [35, 200], [30, 205], [30, 205], [35, 200]];

/** Beş parmağın kapanma oranı (0-1). Eklem açılarından bulunur; elin hangi yüzünün göründüğü fark etmez. */
export function bendsOf(hand: Point[]): number[] {
  return JOINTS.map((joints, i) => {
    const bones = [0, ...joints].map((id) => hand[id]!).map((p, k, all) => (k ? sub(p, all[k - 1]!) : p)).slice(1);
    const total = bones.slice(1).reduce((sum, bone, k) => sum + between(bones[k]!, bone), 0);
    const [straight, shut] = BENDS[i]!;
    return clamp((total - straight) / (shut - straight));
  });
}

/**
 * Elin kameraya dönük yüzü: 1 avuç, -1 elin tersi. Sağ elin avucu görünürken işaret parmağının kökü görüntünün
 * sağında, serçeninki solundadır; tersi dönünce yer değiştirirler. Sol elde tam tersidir.
 */
export function turnOf(hand: Point[], side: Side): number {
  const normal = cross(sub(hand[5]!, hand[0]!), sub(hand[17]!, hand[0]!));
  const toCamera = normal.z / (long(normal) || 1);
  return side === "right" ? -toCamera : toCamera;
}

/**
 * Yarı kapalı parmak bir açık bir kapalı görünmesin. Gerçek kamerada kullanıcının kapattığı tek parmak 0,42-0,49 okundu
 * (yumrukta 1), açık parmakların onda dokuzu 0,25'in altındaydı. Başparmak gevşekken de biraz büküktür.
 */
const CLOSES = [0.5, 0.4, 0.4, 0.4, 0.4];
const OPENS = [0.36, 0.3, 0.3, 0.3, 0.3];
const BACK = 0.3;
/** Dönüş (`turn`) ilkinin altındaysa el yandır, ikincisinin üstündeyse parmaklar tek tek okunur; güven bu sürede geri gelir. */
const SIDE = 0.35;
const FACES = 0.6;
const FACES_MS = 300;
/** Yan duran açık elin parmakları gerçek kamerada bu kadar bükülü okundu. */
const LEAN = 0.4;
/** Dört parmağın bükülmesi birbirine bundan yakınsa el birlikte açık ya da kapalıdır. */
const TOGETHER = 0.35;
/** Güvenilmeyen parmak en çok bu kadar eski hâlinde tutulur. */
const KEEP_MS = 2000;

export interface StageInput {
  hands: Point[][];
  /** Aynı ellerin metre olarak noktaları; parmak açıları buradan ölçülür. */
  world?: Point[][] | undefined;
  /** Modelin her el için söylediği taraf */
  sides?: { side: Side; score: number }[] | undefined;
  aspect: number;
  /** Görüntünün geldiği an */
  at: number;
  busy: boolean;
  /** Yalnızca tek ele bakıldı: öbür elin görünmemesi, kaybolduğu anlamına gelmez. */
  solo?: boolean | undefined;
}

/** Kısa süre görünmeyen el (hızlı vuruşta bulanıklaşan) çalgıyı bırakmasın. */
const LOST_MS = 350;
const MIN_SIZE = 0.05;
/** Bir okumanın ve bütün okumaların en çok oyu. Model emin değilken puanı yarıya yakındır ve oyu sıfıra yaklaşır. */
const VOTE = 3;
const VOTES = 60;
/** Model kararsızsa eller kesişmemiş sayılır: ekranda sağda duran el sağdır. */
const UNCROSSED = 0.5;

/** Modelin göremediği el en çok bu kadar süre desenle izlenir; sonra elin yerinde başka bir şey olabilir. */
const TRAIL_MS = 700;
/** Bu hızın üstünde (saniyede ekran boyu) model eli doğru yerde ama parmakları bulanık okur; en çok bu kadar süre. */
const FAST = 0.6;
const FAST_MS = 400;
const HOLD = 0.5;
/** Bu hızda süzgeç tamamen bırakılır. */
const LIVE = 0.3;

interface Track {
  /** Elin, modelin son okumasındaki hâli */
  hand: StageHand;
  seenAt: number;
  /** Parmakların en son güvenle okunduğu an */
  calmAt: number;
  /** Modelin son okumadan beri kaç kez göremediği */
  missed: number;
  trail: Trail;
  /** İzin hızı */
  glide: Spot;
  gliding: Moving;
  firstAt: number;
  palm: Spot;
  spots: Spot[];
  bends: Motion[];
  /** Tarafın birikmiş oyu: artı sağ, eksi sol. El yan dönerken model bir süre öbür el sanır; karar bununla değişmesin. */
  vote: number;
  /** Elin yüzü, sol el sayılırsa (`turnOf`) */
  turn: number;
  /** 0-1: el parmakları okunacak kadar kameraya dönük */
  faces: number;
  /** Her parmağın bükülmesine en son güvenilen an */
  sureAt: number[];
}

/** Ekranlar için iki elin izi. Atölye'nin aksine elin havada ya da dik durması gerekmez: tele, davula her yönden uzanılır. */
export class StageHands {
  private tracks: Track[] = [];
  private nextId = 1;
  /** İki elden biri en son bu anda kayboldu. */
  missingAt = -Infinity;
  /** Verilen yerlerin ait olduğu an */
  at = -Infinity;
  private shots: Shot[] = [];

  get count(): number {
    return this.tracks.length;
  }
  get hands(): StageHand[] {
    return this.tracks.map((t) => this.shown(t));
  }

  reset(): void {
    this.tracks = [];
    this.shots = [];
  }

  /** Kameranın yeni karesi: eller, modelin son okumasından buraya taşınır. Taşınan el varsa `true`. */
  see(gray: Gray, at: number): boolean {
    const shot = { gray, at };
    // Sayıyla değil süreyle: bilgisayar yoğunken model 0,3 saniyeyi aşar; baktığı kare atılmışsa el eski yerine sıçrar.
    this.shots = [...this.shots.filter((s) => at - s.at < TRAIL_MS), shot];
    let any = false;
    for (const track of this.tracks) {
      if (at - track.seenAt > TRAIL_MS) track.trail.ok = false;
      if (!track.trail.follow(shot)) continue;
      any = true;
      const { total } = track.trail;
      track.gliding = track.glide.next({ x: -total.x, y: total.y }, at);
    }
    if (any) this.at = Math.max(this.at, at);
    return any;
  }

  /** Elin `at` anındaki hâli */
  private shown(track: Track): StageHand {
    const { hand, trail, gliding, seenAt, missed } = track;
    const known = Math.max(seenAt, trail.at);
    const moved = trail.at > seenAt ? trail.moved : undefined;
    // Elin tamamı desenle taşınır; parmağın ele göre hareketi modelin ölçtüğü hızla sürer.
    const s = Math.min(FAR_MS, known - seenAt) / 1000;
    const carry = <T extends Moving>(p: T): T => {
      const [vx, vy] = [p.vx - hand.vx, p.vy - hand.vy];
      return moved ? { ...p, x: p.x - moved.x + vx * s, y: p.y + moved.y + vy * s, vx: joined(gliding.vx, vx), vy: joined(gliding.vy, vy) } : p;
    };
    // Hızlı inen eli model gözden kaçırır, 0,15-0,3 saniye sonra aşağıda bulur. Desen de kaybolduysa el gidişini sürdürür:
    // son yerinde dursaydı, tahminle çalınan vuruş el bulununca bir daha sayılırdı.
    const lost = missed > 0 && !trail.ok;
    const passed = this.at - known;
    const go = <T extends Moving>(p: T): T => {
      const q = carry(p);
      return passed > 0 ? { ...q, ...ahead(q, passed), ...(lost && passed >= COAST_MS && { vx: 0, vy: 0 }) } : q;
    };
    return { ...go(hand), lost, points: hand.points.map(go), fingers: hand.fingers.map(go), confidence: hand.confidence * (lost ? 0.7 : 0.9) ** missed };
  }

  update(f: StageInput): StageHand[] {
    // Kullanıcının kendi faresi ve klavyesi önce gelir.
    if (f.busy) this.reset();
    else this.follow(f);
    return this.hands;
  }

  private follow(f: StageInput): void {
    this.at = Math.max(this.at, f.at);
    const seen = f.hands
      .map((points, i) => ({ points, world: f.world?.[i], side: f.sides?.[i], size: sizeOf(points, f.aspect), palm: palmOf(points) }))
      .filter((h) => h.points.length === 21 && h.size > MIN_SIZE)
      // Model bazen tek eli üst üste iki el sanır; büyüğü gerçektir.
      .filter((h, _i, all) => !all.some((o) => o !== h && o.size > h.size && distance(o.palm, h.palm, f.aspect) < o.size * 0.45));
    const free = new Set(seen);
    const pairs = this.tracks
      .flatMap((track) => {
        // Hızlı el bir karede çok yol alır; son yerinde değil, gittiği yerde aranır.
        const near = [ahead(track.hand, f.at - track.seenAt), this.shown(track)];
        return seen.map((h) => ({ track, h, d: Math.min(...near.map((p) => distance({ x: 1 - h.palm.x, y: h.palm.y }, p, f.aspect))) }));
      })
      .sort((a, b) => a.d - b.d);
    const done = new Set<Track>();
    for (const { track, h, d } of pairs) {
      if (done.has(track) || !free.has(h) || d > 0.32 + (f.at - track.seenAt) * 0.0006) continue;
      done.add(track);
      free.delete(h);
      // İkinci eli arayan yavaş bakışın sonucu, tek ele bakan hızlının ardında kalır; eski yer yenisini ezmesin.
      if (f.at <= track.seenAt) continue;
      const points = this.held(track, h.points, f);
      if (!points) track.calmAt = f.at;
      this.move(track, points ? { ...h, points } : h, f);
    }
    for (const track of this.tracks) {
      if (done.has(track) || f.at <= track.seenAt || (f.solo && this.tracks.length > 1)) continue;
      if (!track.missed++) [track.palm, ...track.spots].forEach((s) => s.rest());
    }
    const before = this.tracks.length;
    this.tracks = this.tracks.filter((t) => (t.trail.ok && f.at - t.seenAt < TRAIL_MS) || f.at - Math.max(t.seenAt, t.trail.at) < LOST_MS);
    if (this.tracks.length < before) this.missingAt = f.at;
    for (const h of [...free].sort((a, b) => b.size - a.size)) {
      if (this.tracks.length >= 2) break;
      const hand: StageHand = { id: this.nextId++, x: 0, y: 0, vx: 0, vy: 0, side: "right", facing: "palm", turn: 1, grip: "none", roll: 0, size: 0, confidence: 0, lost: false, fingers: [], points: [] };
      const track: Track = {
        hand, missed: 0, trail: new Trail(), glide: new Spot(), gliding: { x: 0, y: 0, vx: 0, vy: 0 },
        calmAt: f.at, seenAt: f.at, firstAt: f.at, palm: new Spot(), spots: Array.from({ length: 21 }, () => new Spot()), bends: FINGERS.map(() => new Motion()), vote: 0, turn: 0, faces: 1, sureAt: FINGERS.map(() => -Infinity),
      };
      this.move(track, h, f);
      this.tracks.push(track);
    }
    this.sides();
  }

  /** El o karede hızlıysa: avucun yeri yeni okumadan, parmakların avuca göre yeri son sakin okumadan */
  private held({ hand, trail, calmAt }: Track, points: Point[], f: StageInput): Point[] | undefined {
    if (!trail.ok || f.at - calmAt > FAST_MS || (trail.then(f.at)?.speed ?? 0) < FAST) return undefined;
    const [now, then] = [middle({ points }), middle({ points: hand.points })];
    return points.map((p, i) => ({ ...p, x: p.x + (now.x - (hand.points[i]!.x - then.x) - p.x) * HOLD, y: p.y + (now.y + (hand.points[i]!.y - then.y) - p.y) * HOLD }));
  }

  private move(track: Track, h: { points: Point[]; world: Point[] | undefined; side: { side: Side; score: number } | undefined; size: number }, f: StageInput): void {
    const { hand } = track;
    // Süzgeç, son okumalardan geçen doğruyu izler; ani dönen elde o doğru eli ıskalar. El hareketliyken okunan yer olduğu gibi alınır.
    const live = clamp((track.trail.then(f.at)?.speed ?? 0) / LIVE);
    const read = h.points.map((p) => ({ x: 1 - p.x, y: p.y }));
    const center = middle({ points: read });
    const smooth = track.palm.next(center, f.at);
    const palm = { ...smooth, x: smooth.x + (center.x - smooth.x) * live, y: smooth.y + (center.y - smooth.y) * live };
    // Parmaklar avuca göre süzülür: bir okumada sıçrayan parmak elin hızıyla karışmasın.
    const points = track.spots.map((s, i): Moving => {
      const p = s.next({ x: read[i]!.x - center.x, y: read[i]!.y - center.y }, f.at);
      return { x: palm.x + p.x, y: palm.y + p.y, vx: joined(palm.vx, p.vx), vy: joined(palm.vy, p.vy) };
    });
    if (h.side) {
      const { side, score } = h.side;
      const vote = clamp(Math.log(score / Math.max(1e-3, 1 - score)), 0, VOTE);
      track.vote = clamp(track.vote + (side === "right" ? vote : -vote), -VOTES, VOTES);
    }
    const shape = h.world ?? h.points.map((p) => flat(p, f.aspect));
    track.turn = turnOf(shape, "left");
    track.faces = Math.min(clamp((Math.abs(track.turn) - SIDE) / (FACES - SIDE)), track.faces + (f.at - track.seenAt) / FACES_MS);
    const lean = LEAN * (1 - track.faces);
    const bends = bendsOf(shape).map((bend) => clamp((bend - lean) / (1 - lean)));
    const four = bends.slice(1);
    const together = Math.max(...four) - Math.min(...four) < TOGETHER;
    const fingers = bends.map((bend, i): Finger => {
      const motion = track.bends[i]!;
      const sure = together && i ? 1 : track.faces;
      if (sure >= 0.5) track.sureAt[i] = f.at;
      if (f.at - track.sureAt[i]! < KEEP_MS && sure < 0.5) motion.rest();
      else motion.next(bend, f.at);
      const now = clamp(motion.value);
      const open = hand.fingers[i]?.open ?? now < CLOSES[i]!;
      return { name: FINGERS[i]!, ...points[JOINTS[i]![3]!]!, bend: now, open: now < (open ? CLOSES : OPENS)[i]!, sure };
    });
    const [wrist, base] = [flat(h.points[0]!, f.aspect), flat(h.points[9]!, f.aspect)];
    // Yeni görülen ele hemen güvenilmez: önünden geçen el tele vurmasın.
    const known = Math.min(1, 0.4 + (f.at - track.firstAt) / 400);
    track.seenAt = f.at;
    track.missed = 0;
    if (!track.trail.ok) track.glide.rest();
    track.trail.anchor(this.shots, h.points, f.at);
    track.hand = {
      ...hand,
      ...palm,
      grip: gripOf(h.points, f.aspect, hand.grip),
      roll: Math.atan2(wrist.x - base.x, wrist.y - base.y),
      size: h.size,
      confidence: Math.min(h.side?.score ?? 1, known),
      lost: false,
      fingers,
      points,
    };
  }

  /** Tarafı ve elin yüzünü belirler. İki elden biri sağ, öbürü soldur; oyu yüksek olan sağdır. */
  private sides(): void {
    const [a, b] = this.tracks;
    if (a && b) {
      // İkisi birden "sağ" sanılıyorsa aradaki fark kalır.
      const apart = a.hand.x - b.hand.x;
      const half = clamp((a.vote - b.vote) / 2 + (Math.abs(apart) > 0.1 ? Math.sign(apart) * UNCROSSED : 0), -VOTES, VOTES);
      a.vote = half;
      b.vote = -half;
    }
    for (const track of this.tracks) {
      const other = this.tracks.find((t) => t !== track);
      const side = track.vote > (other?.vote ?? 0) || (track.vote === other?.vote && track.hand.id < other.hand.id) ? "right" : "left";
      const turn = side === "left" ? track.turn : -track.turn;
      track.hand = { ...track.hand, side, turn, facing: turn > BACK ? "palm" : turn < -BACK ? "back" : "edge" };
    }
  }
}

// ---- Vücut ----

const TRUNK = [BODY.leftShoulder, BODY.rightShoulder, BODY.leftHip, BODY.rightHip];
/** Bir an görünmeyen vücut tekrarı bölmesin. */
const BODY_LOST_MS = 500;

/** Gövdenin görüntüdeki yeri: omuzların ve kalçaların yüksekliği, ikisinin arası (ekran boyu) */
interface Trunk {
  shoulders: number;
  hips: number;
  long: number;
}
/** Omuzdan kalçaya yaklaşık uzunluk (metre) */
const TRUNK_M = 0.5;
/** Ayakta duranın bu kadar oynaması çömelme değildir (metre). */
const STANDS = 0.05;
/** İyice çömelenin omuzları bu kadar iner. */
const SQUAT = 0.4;

/**
 * Ayakta duruşu öğrenir, omuzların ondan kaç metre indiğini söyler. Omuzların yeri tek başına yetmez: gerçek kamera hafif
 * eğik durur, kameraya yürüyenin omuzları da görüntüde iner. Ayıran gövdenin boyudur: yaklaşınca uzar, çömelince uzamaz.
 */
class Standing {
  private base?: Trunk;
  private lastAt = 0;
  /** Bundan yüksekte durulmaya başlanan an ve o sıradaki en alçak yer */
  private higher?: { at: number; low: Trunk } | undefined;

  next(now: Trunk, at: number): number {
    const base = (this.base ??= now);
    const passed = at - this.lastAt;
    this.lastAt = at;
    const meter = base.long / TRUNK_M || 1;
    const down = (now.shoulders - base.shoulders) / meter;
    const hips = (now.hips - base.hips) / meter;
    // Yürüyen: yaklaşırken gövde uzar, uzaklaşırken kısalır ve kalça görüntüde yükselir.
    if (now.long > base.long * 1.15 || (now.long < base.long * 0.87 && hips < -0.03)) {
      [this.base, this.higher] = [now, undefined];
      return 0;
    }
    if (down < -STANDS) {
      const low = this.higher && this.higher.low.shoulders > now.shoulders ? this.higher.low : now;
      this.higher = { at: this.higher?.at ?? at, low };
      // Zıplayan yarım saniye havada kalmaz; kalan, ayağa kalkmıştır.
      if (at - this.higher.at > 500) [this.base, this.higher] = [low, undefined];
      return 0;
    }
    this.higher = undefined;
    if (down < STANDS) {
      const k = Math.min(1, passed / 3000);
      const near = (a: number, b: number) => a + (b - a) * k;
      this.base = { shoulders: near(base.shoulders, now.shoulders), hips: near(base.hips, now.hips), long: near(base.long, now.long) };
    }
    // Öne eğilenin omuzları iner, kalçası yerinde kalır.
    return Math.min(down, hips * 1.3 + STANDS);
  }
}

export class BodyTrack {
  body?: Body | undefined;
  private standing = new Standing();
  private spots = Array.from({ length: 33 }, () => new Spot());
  private seenAt = -Infinity;

  reset(): void {
    this.body = undefined;
    this.spots.forEach((s) => s.rest());
    this.standing = new Standing();
  }

  private crouch(points: BodyPoint[], aspect: number, at: number): number {
    if (Math.min(points[11]!.seen, points[12]!.seen) < 0.5) return this.body?.crouch ?? 0;
    const mid = (a: number, b: number) => ({ x: ((points[a]!.x + points[b]!.x) / 2) * aspect, y: (points[a]!.y + points[b]!.y) / 2 });
    const [shoulders, hips] = [mid(11, 12), mid(23, 24)];
    const drop = this.standing.next({ shoulders: shoulders.y, hips: hips.y, long: Math.hypot(hips.x - shoulders.x, hips.y - shoulders.y) }, at);
    return clamp((drop - STANDS) / (SQUAT - STANDS));
  }

  update(found: { points: (Point & { seen: number })[]; world: Point[] } | null, at: number, aspect = 4 / 3): Body | undefined {
    if (!found || found.points.length !== 33) {
      if (at - this.seenAt > BODY_LOST_MS) this.reset();
      else if (this.body) this.body = { ...this.body, lost: true, confidence: this.body.confidence * 0.7 };
      return this.body;
    }
    if (!this.body) this.spots = this.spots.map(() => new Spot());
    this.seenAt = at;
    const points = found.points.map((p, i): BodyPoint => {
      const inside = p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1;
      return { ...this.spots[i]!.next({ x: 1 - p.x, y: p.y }, at), seen: inside ? clamp(p.seen) : 0 };
    });
    const world = found.world.map((p) => ({ x: -p.x, y: p.y, z: p.z }));
    return (this.body = { points, world, crouch: this.crouch(points, aspect, at), confidence: TRUNK.reduce((sum, i) => sum + points[i]!.seen, 0) / TRUNK.length, lost: false });
  }
}

// ---- Dudak ----

/** Sakin yüzde de bir miktar büzülme okunur; bu kadarı kişinin kendi yüzü sayılabilir. */
const PUCKER_REST = 0.35;
/** Sakin ağzın eninin sınırları (`FaceReading.mouth`): gülerken ya da öpücükle başlayınca yanlış öğrenilmesin. */
const MOUTH_REST: [number, number] = [0.46, 0.64];
const KISS_ON = 0.5;
const KISS_OFF = 0.32;

/**
 * Öpücük hareketi. Modelin büzülme puanı tek başına yetmez: kapalı, sakin ağza da 0,9 verebiliyor. Ağzın gerçekten
 * daralması da aranır. Herkesin sakin ağzı farklıdır; iki değerin sakin hâli de öğrenilir.
 */
export class Lips {
  kiss = 0;
  kissing = false;
  private pucker?: number | undefined;
  private mouth?: number | undefined;
  private lostAt?: number | undefined;
  private at?: number | undefined;

  /** `pucker`: yüz modelinin `mouthPucker` puanı · `mouth`: ağzın eni; yüz görünmüyorsa `null` */
  update(seen: { pucker: number; mouth: number } | null, at: number): void {
    if (!seen) {
      // Flüt tutan el ağzı bir an kapatabilir; ses hemen kesilmesin.
      this.lostAt ??= at;
      if (at - this.lostAt > 300) this.kiss = 0;
    } else {
      this.lostAt = undefined;
      const pucker = (this.pucker ??= Math.min(seen.pucker, PUCKER_REST));
      const mouth = (this.mouth ??= clamp(seen.mouth, ...MOUTH_REST));
      const pursed = clamp((seen.pucker - pucker - 0.05) / (0.75 - pucker));
      const narrow = clamp((1 - seen.mouth / mouth - 0.04) / 0.1);
      this.kiss = Math.min(pursed, narrow);
      // Sakin hâl öpücük sürerken öğrenilmez. Gülerken ve konuşurken büzülme puanı sıfıra iner; ağzın o zamanki eni yavaş izlenir.
      if (!this.kissing && this.kiss < KISS_ON) {
        const passed = Math.min(500, at - (this.at ?? at));
        const toward = (from: number, to: number, ms: number) => from + (1 - Math.exp(-passed / ms)) * (to - from);
        this.pucker = Math.min(PUCKER_REST, toward(pucker, seen.pucker, seen.pucker < pucker ? 150 : 5000));
        this.mouth = clamp(toward(mouth, seen.mouth, seen.mouth > mouth ? (seen.pucker > 0.02 ? 3000 : 12_000) : pursed < 0.3 ? 600 : 15_000), ...MOUTH_REST);
      }
      this.at = at;
    }
    this.kissing = this.kiss > (this.kissing ? KISS_OFF : KISS_ON);
  }
}
