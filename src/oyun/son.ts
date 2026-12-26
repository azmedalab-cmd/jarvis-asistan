import type { Box } from "../sahne/doors";
import { clamp, mix, smooth } from "../sahne/look";
import type { Wire } from "../sahne/wire";

/** Rekor kırıldı, ilk rekor, rekora denk, altında kaldı, hiç puan yok */
export type Ending = "record" | "first" | "equal" | "miss" | "none";
/** İpin çizildiği yer: gözün tuvali ya da sahne yokken `yaris.ts` içindeki düz tuval */
export type Pen = Pick<Wire, "line">;
/** Yarışın yeri. Bütün ölçüler CSS pikselidir; rakamların kutuları mürekkeplerinindir. */
export interface Track {
  /** Süre çubuğu ve dolu kalan payı (0-1): oyun bitince ip olur. */
  bar: Box;
  lit: number;
  /** Puanın oyun sürerkenki yeri */
  from: Box;
  /** Rakamların sonuç ekranındaki yerleri, soldan sağa */
  digits: readonly Box[];
  /** Gözbebeğinin ortası; ip oradan geçerken göz uyanır. */
  eye: { x: number; y: number };
  /** İpin gerildiği yükseklik, pencerenin eni ve ipin ucundaki yazının eni */
  level: number;
  w: number;
  tag: number;
  score: number;
  /** Eski rekor; yoksa 0 */
  best: number;
}
/** Rakamın son yerinden farkı; ölçek ve eğim (radyan) tabanının ortasına göredir. */
export interface Digit {
  x: number;
  y: number;
  sx: number;
  sy: number;
  skew: number;
}

/** İpin parçaları; kopunca iki yarısı da bunun yarısı kadardır. */
const PARTS = 48;
const HALF = PARTS / 2;
/** Hesabın adımı (sn): kare hızı ne olursa olsun aynı hareket çıkar. */
const H = 1 / 1200;
/** Süre çubuğunun iki ucu ipin yerine bu arada iner (sn); ip yoksa gözün çizgisine toplanır, göz sıçrayışa yetişsin diye erken. */
const DOWN = { tape: [[0.07, 0.39], [0.14, 0.46]], eye: [[0.03, 0.27], [0.07, 0.31]] } as const;
/** Koşu ve sıçrama (sn) */
const RUN = [0.06, 0.51] as const;
const LEAP = 0.58;
/** Rakamlar birbirinin ardından koşar: aralarındaki gecikme (sn) */
const FOLLOW = 0.013;
/** Aşağıdakiler tasarımın pikseliyledir; rakamın boyu 117'dir. Yerçekimi, koşulan yer, ipe varış hızı */
const G = 5200;
const GROUND = 56;
const SPEED = { record: 760, equal: 330 };
/** İp bu kadar esneyince kopar; geri çekişi */
const SNAP = 25;
const PULL = 300;
/** Gergin ipin yarı eni, sarkması, dalgasının hızı ve sönmesi */
const REACH = 310;
const SAG = 5;
const WAVE = 5200;
const DAMP = 12;
/** Kapanmış kanatlar: rakamların çevresindeki elips ve uçlarının açısı (derece; 0 yanda, 90 altta) */
const WING = { x: 64, y: 34, low: 84, high: -32 };
const RAD = Math.PI / 180;
/** Açılmış kanatların yönü; kapanmaya başladıkları ve her şeyin durduğu an: kopuştan sonra (sn) */
const SPREAD = -54 * RAD;
const FOLD = 0.26;
const REST = 1.5;
/** Giderken (sn): uçların yolu, çizginin yerini sayfadakine bıraktığı an, son ışığın söndüğü an */
const BACK = [0, 0.32] as const;
const ARRIVE = 0.38;
const GONE = 0.54;
/** Ekran kapanınca ip bu sürede söner (sn). */
const FADE = 0.16;

const part = (t: number, [a, b]: readonly [number, number]) => clamp((t - a) / (b - a));
/** Eğri noktalardan geçer; her parçası bu kadar çizgidir. */
interface Curve {
  x: Float64Array;
  y: Float64Array;
  heat: Float32Array;
}
const FINE = 3;
/** Catmull-Rom: `i` ile sonraki nokta arasında `s` kadar ilerisi */
function between(list: Float64Array, i: number, s: number): number {
  const [p, q, r, z] = [list[Math.max(0, i - 1)]!, list[i]!, list[i + 1]!, list[Math.min(list.length - 1, i + 2)]!];
  return 0.5 * (2 * q + (r - p) * s + (2 * p - 5 * q + 4 * r - z) * s * s + (3 * q - p - 3 * r + z) * s * s * s);
}
/** Geçmişin uzunluğu (adım): en arkadaki rakamın gecikmesinden uzundur. */
const PAST = 128;

/**
 * Oyunun sonu: eski rekor bir ışık ipidir, puan koşup onu göğüsler. İp, boşalan süre çubuğundan doğar. Koparsa iki yarısı
 * puanın kanatları olur: tepede V gibi açılıp gözle birlikte işareti kurar, inerken puanın çevresine kapanır. Kopmazsa
 * sıradaki oyunu bekler. İlk rekorda ipi puanın kendisi çizer. Buradan gidilirken (`leave`) ip, kopmuşsa birleşerek,
 * gidilen yerdeki çizgiye dönüşür: yeni oyunun çubuğuna ya da gözün kapağına.
 *
 * `step` ilerletir ve kıpırdadığı sürece `true` döner, `draw` ipi çizer; rakamlar (`digits`) HTML'dir, yerlerini sayfa
 * verir (`yaris.ts`). Yazılar baştan yerindedir: burada hiçbir bilgi beklemez.
 */
export class Finish {
  readonly ending: Ending;
  readonly digits: Digit[];
  /** İpin ucundaki eski rekor: yeri, dönüklüğü, görünürlüğü */
  readonly label = { x: 0, y: 0, turn: 0, show: 0 };
  /** Puanın ortası; göz onu izler. */
  readonly head = { x: 0, y: 0 };
  /** İp gözün yerinden geçti · ip koptu ya da ilk rekor çizildi · puan yerine oturdu · ip gittiği yere vardı */
  onwake?: (() => void) | undefined;
  onsnap?: (() => void) | undefined;
  onland?: (() => void) | undefined;
  onleft?: (() => void) | undefined;

  private t = 0;
  private owed = 0;
  /** Bir tasarım pikseli kaç CSS pikseli */
  private u: number;
  /** Rakamların son yeri: ortası, tabanı, boyu, yarı eni */
  private seat: { x: number; y: number; high: number; half: number };
  private reach: number;
  private level: number;
  /** İpin ucundaki yazı yanında değil üstünde durur. */
  private above: boolean;

  // Puan: ortası ve tabanı, hızı, ölçüsü; uzayıp kısalması ve eğilmesi yaylıdır.
  private x = 0;
  private y = 0;
  private vy = 0;
  private size = 1;
  private tall = { at: 0, v: 0 };
  private lean = { at: 0, v: 0 };
  private past = new Float32Array(PAST * 5);
  private now = 0;
  private air: "run" | "up" | "down" | "still" = "run";
  private landed = Infinity;
  /** Ne kadar gerildi (0-1); gerilince zaman ağırlaşır. */
  private strain = 0;

  // Gergin ip
  private cord = { x: new Float64Array(PARTS + 1), y: new Float64Array(PARTS + 1), v: new Float64Array(PARTS + 1), heat: new Float32Array(PARTS + 1) };
  private woke = false;
  /**
   * Kopuştan bu yana geçen süre; kopmadıysa eksi. Yarılar kopan uçtan dışa doğru parçaların yönüdür (radyan; 0 dışa,
   * artı aşağı): böyle bükülürken ne buruşur ne kırılır.
   */
  private torn = -1;
  private halves = [-1, 1].map((side) => ({
    side, turn: new Float64Array(HALF), spin: new Float64Array(HALF), long: new Float64Array(HALF), heat: new Float32Array(HALF + 1),
    x: new Float64Array(HALF + 1), y: new Float64Array(HALF + 1), met: false,
  }));
  /** Kapanmış kanadın parçaları: yönleri ve boyları */
  private folded = { turn: new Float64Array(HALF), long: new Float64Array(HALF) };
  private fall = { v: 0, spin: 0 };
  /** Giderken: varılacak çizgi, iki ucun çıktığı yer, geçen süre */
  private leaving?: { to: Box; from: readonly [x: number, y: number][]; t: number };
  /** Sönerken geçen süre; sönmüyorsa eksi */
  private fading = -1;

  constructor(private track: Track) {
    const { digits, from, score, best, w, tag } = track;
    this.ending = score > best ? (best ? "record" : "first") : !score ? (best ? "miss" : "none") : score === best ? "equal" : "miss";
    const left = Math.min(...digits.map((d) => d.x));
    const right = Math.max(...digits.map((d) => d.x + d.w));
    const high = Math.max(...digits.map((d) => d.h));
    this.seat = { x: (left + right) / 2, y: Math.max(...digits.map((d) => d.y + d.h)), high, half: (right - left) / 2 };
    this.u = high / 117;
    this.level = track.level;
    // Dar pencerede ip kısalır ki ucundaki yazı sığsın; puandan da dar kalacaksa yazı ipin üstüne çıkar.
    const beside = w - this.seat.x - tag - 24 * this.u;
    this.above = beside < this.seat.half + 24 * this.u;
    this.reach = Math.min(Math.max(REACH * this.u, this.seat.half + 120 * this.u), this.above ? Math.min(this.seat.x, w - this.seat.x) - 16 : beside);
    this.digits = digits.map(() => ({ x: 0, y: 0, sx: 1, sy: 1, skew: 0 }));
    this.size = from.h / high;
    this.x = from.x + from.w / 2;
    this.y = from.y + from.h;
    this.cord.y.fill(track.bar.y + track.bar.h / 2);
    const [first, last] = [this.end(-1)[0], this.end(1)[0]];
    this.cord.x.forEach((_, i, x) => (x[i] = mix(first, last, i / PARTS)));
    for (let i = 0; i < PAST; i++) this.note();
    this.place();
  }

  /** Baştan gerili bir ip var. */
  private get taped(): boolean {
    return this.track.best > 0;
  }
  /** Son hâline hemen getirir: az hareket, gizli pencere. */
  settle(): void {
    while (this.step(0.05));
  }

  /** Işık olduğu yerde söner: ekran kapanıyor. */
  fade(): void {
    if (this.fading < 0) this.fading = 0;
  }
  /** İp ya da kanatlar bu çizgiye dönüşür. Sayfa yazıları kaldırır; çizginin kendisi `onleft`te belirir. */
  leave(to: Box): void {
    if (this.leaving) return;
    this.leaving = { to, from: this.torn < 0 ? [this.end(-1), this.end(1)] : this.halves.map(({ x, y }) => [x[0]!, y[0]!] as const), t: 0 };
    this.strain = 0;
  }
  /** İp gittiği yere vardı ya da söndü; çizilecek bir şey kalmadı. */
  get over(): boolean {
    return this.fading >= FADE || (!!this.leaving && this.leaving.t >= GONE);
  }

  step(dt: number): boolean {
    if (this.fading >= 0) {
      this.fading += dt;
      return !this.over;
    }
    if (this.leaving ? this.over : this.air === "still") return false;
    // Gerilirken zaman ağırlaşır: göz kopuşu bekler.
    this.owed += dt;
    while (this.owed > 0) {
      const slow = 1 - 0.62 * smooth(this.strain * 1.4);
      this.owed -= H / slow;
      this.tick();
    }
    if (this.leaving) return !this.over;
    this.place();
    if (this.torn >= 0 ? this.torn > REST : this.t > this.landed + 1.1) this.air = "still";
    return this.air !== "still";
  }

  private tick(): void {
    this.t += H;
    const { leaving } = this;
    if (leaving) {
      leaving.t += H;
      if (leaving.t >= ARRIVE && leaving.t - H < ARRIVE) this.onleft?.();
    } else {
      this.run();
      this.note();
    }
    if (this.torn < 0) this.pluck();
    else this.flap();
    const { heat } = this.cord;
    for (let i = 0; i <= PARTS; i++) heat[i]! *= 1 - H / 0.16;
    this.tag();
  }

  // ---- Puan ----

  private spring(s: { at: number; v: number }, to: number, fast: number, damp: number): void {
    s.v += ((to - s.at) * fast * fast - 2 * damp * fast * s.v) * H;
    s.at += s.v * H;
  }
  /** Koşar, çömelir, sıçrar, yerine iner. */
  private run(): void {
    const { t, u, seat, track, ending } = this;
    const ground = seat.y + GROUND * u;
    if (this.air === "run") {
      const k = smooth(part(t, RUN));
      const turn = (k * Math.PI) / 2;
      const { from } = track;
      const before = this.x;
      // Önce aşağı süzülür, sonra yerde ortaya koşar.
      this.x = mix(from.x + from.w / 2, seat.x, 1 - Math.cos(turn));
      this.y = mix(from.y + from.h, ground, Math.sin(turn));
      this.size = mix(from.h / seat.high, 1, smooth(k * 1.1));
      this.spring(this.lean, -0.3 * clamp((this.x - before) / H / (2400 * u), -1, 1), 24, 0.42);
      this.spring(this.tall, t > RUN[1] - 0.05 ? -0.24 : 0, 34, 0.6);
      if (t < LEAP) return;
      this.air = "up";
      const top = ground - seat.high - this.level;
      const rise = ending === "record" ? 0 : ending === "equal" ? 0 : ending === "first" ? top - 3 * u : top - this.gap;
      const fast = ending === "record" ? SPEED.record * u : ending === "equal" ? SPEED.equal * u : 0;
      this.vy = -Math.sqrt(fast * fast + 2 * G * u * (rise || top));
      this.tall.v += 4;
      return;
    }
    this.spring(this.lean, 0, 24, 0.42);
    const moving = this.landed === Infinity;
    this.spring(this.tall, moving ? 0.1 * clamp(Math.abs(this.vy) / (1700 * u)) : 0, moving ? 34 : 30, moving ? 0.7 : 0.42);
    if (!moving) return;
    // Kanatlar açılınca puan havada bir an asılı kalır.
    this.vy += G * u * H * (this.torn < 0 ? 1 : mix(0.22, 0.9, smooth((this.torn - 0.17) / 0.2)));
    const over = this.level - this.top(0);
    this.strain = 0;
    if (this.taped && this.torn < 0 && over > 0) {
      this.vy += PULL * over * H;
      if (ending === "record") {
        this.strain = clamp(over / (SNAP * u));
        if (this.strain === 1) this.tear();
      }
    }
    this.y += this.vy * H;
    if (this.air === "up" && this.vy >= 0) {
      this.air = "down";
      if (ending === "first") this.weave();
    }
    if (this.air === "down" && this.y >= seat.y) {
      this.tall.v -= this.vy / (170 * u);
      this.y = seat.y;
      this.vy = 0;
      this.landed = t;
      // Puan durur, kanatların ucu bir an daha iner.
      if (this.torn >= 0) for (const { spin } of this.halves) spin.forEach((v, k) => (spin[k] = v - 5 * (k / HALF)));
      this.onland?.();
    }
  }
  /** İpin altında kalan sıçrayışın ipe uzaklığı: eksik puanla orantılıdır. */
  private get gap(): number {
    const { score, best } = this.track;
    const least = this.seat.y - this.seat.high - 26 * this.u - this.level;
    return best ? mix(least, 7 * this.u, score / best) : least;
  }
  private note(): void {
    this.now = (this.now + 1) % PAST;
    this.past.set([this.x, this.y, this.size, this.tall.at, this.lean.at], this.now * 5);
  }
  /** Rakamın gecikmesi (adım): en sağdaki önde koşar. */
  private late(i: number): number {
    return Math.min(PAST - 1, Math.round(((this.digits.length - 1 - i) * FOLLOW) / H));
  }
  private at(i: number, what: number): number {
    return this.past[((this.now - this.late(i) + PAST) % PAST) * 5 + what]!;
  }
  /** `back`. rakamın üst kenarı; sağdan sayılır. */
  private top(back: number): number {
    const i = this.digits.length - 1 - back;
    return this.at(i, 1) - this.seat.high * this.at(i, 2) * (1 + this.at(i, 3));
  }
  private place(): void {
    const { seat, track, digits, head } = this;
    digits.forEach((d, i) => {
      const box = track.digits[i]!;
      const middle = box.x + box.w / 2;
      const [x, y, size, tall, lean] = [0, 1, 2, 3, 4].map((k) => this.at(i, k)) as [number, number, number, number, number];
      d.sy = size * (1 + tall);
      d.sx = size * (1 - 0.55 * tall);
      d.x = x + (middle - seat.x) * d.sx - middle;
      d.y = y - seat.y;
      d.skew = lean;
    });
    head.x = this.x;
    head.y = this.y - (seat.high * this.size) / 2;
  }

  // ---- Gergin ip ----

  /**
   * İpin ucu: süre çubuğundan ipin yerine iner, sol uç önce. İpsiz oyunda çubuk gözün çizgisine toplanır, ip sonra çizilir.
   * Giderken bulunduğu yerden varacağı çizgiye uzanır.
   */
  private end(side: number): [x: number, y: number] {
    const { track: { bar, eye }, seat, level, reach, leaving } = this;
    // Çizginin uçları yuvarlaktır, yarı kalınlığı kadar dışarı taşar.
    const tip = ({ x, y, w, h }: Box): [number, number] => [side > 0 ? x + w - h / 2 : x + h / 2, y + h / 2];
    if (leaving) {
      const [[x, y], [ex, ey]] = [leaving.from[side < 0 ? 0 : 1]!, tip(leaving.to)];
      const k = smooth(part(leaving.t, BACK));
      return [mix(x, ex, k), mix(y, ey, k)];
    }
    if (this.weaving) return [seat.x + side * reach, level];
    const [[bx, by], [x, y, half]] = [tip(bar), this.taped ? [seat.x, level, reach] : [eye.x, eye.y, 100 * this.u]];
    const k = smooth(part(this.t, DOWN[this.taped ? "tape" : "eye"][side < 0 ? 0 : 1]));
    return [mix(bx, x! + side * half!, k), mix(by, y!, k)];
  }
  private pluck(): void {
    const { cord: { x, y, v, heat }, u, t, digits, track, leaving } = this;
    const [[left, first], [right, last]] = [this.end(-1), this.end(1)];
    const step = (right - left) / PARTS;
    const pull = Math.min(((WAVE * u) / step) ** 2, 0.8 / (H * H));
    const weight = leaving ? 0 : (8 * (WAVE * u) ** 2 * SAG * u) / (4 * this.reach * this.reach);
    const damp = leaving ? 42 : DAMP;
    for (let i = 0; i <= PARTS; i++) x[i] = left + i * step;
    y[0] = first;
    y[PARTS] = last;
    let before = first;
    for (let i = 1; i < PARTS; i++) {
      const here = y[i]!;
      v[i]! += ((before - 2 * here + y[i + 1]!) * pull + weight - damp * v[i]!) * H;
      before = here;
      y[i] = here + v[i]! * H;
    }
    // Süresi biten çubuğun son ışığı soldan sağa koşar; geçtiği yer ip olur.
    const spark = t / 0.15;
    if (spark < 1.1) for (let i = 0; i <= PARTS; i++) if (Math.abs(i / PARTS - spark) < 0.03) heat[i] = 1.7;
    if (!this.woke && y[HALF]! >= track.eye.y - 3 * u) {
      this.woke = true;
      this.onwake?.();
    }
    if (leaving || this.air === "run" || !this.taped) return;
    digits.forEach((_, n) => {
      const box = track.digits[n]!;
      const top = this.top(digits.length - 1 - n) - 1.6 * u;
      const up = this.at(n, 1);
      const rising = up - this.past[((this.now - this.late(n) - 1 + PAST * 2) % PAST) * 5 + 1]!;
      const [from, to] = [Math.ceil((box.x - left) / step), Math.floor((box.x + box.w - left) / step)];
      for (let i = Math.max(1, from); i <= Math.min(PARTS - 1, to); i++) {
        // Rakamın tepesi yuvarlaktır: ip köşesine değil, tepesine yaslanır.
        const aside = ((x[i]! - box.x) / box.w) * 2 - 1;
        const limit = top + 20 * u * aside * aside;
        const near = (limit - y[i]!) / (46 * u);
        if (near < 0) {
          y[i] = limit;
          v[i] = Math.min(v[i]!, rising / H);
          heat[i] = Math.max(heat[i]!, this.ending === "record" ? 1.7 * this.strain : 1.1);
        } else if (near < 1 && rising < 0) v[i]! -= 9000 * u * (1 - near) ** 2 * H; // Yaklaşan puanın rüzgârı
      }
    });
  }
  /** İlk rekor: puan, vardığı yere ipi kendi çizer. */
  private get weaving(): boolean {
    return !this.taped && this.air !== "run" && this.wove >= 0;
  }
  private wove = -1;
  private weave(): void {
    const { cord: { y, v, heat }, u } = this;
    this.wove = this.t;
    for (let i = 0; i <= PARTS; i++) {
      const far = Math.abs(i / HALF - 1);
      y[i] = this.level + SAG * u * (1 - far * far);
      v[i] = -260 * u * Math.exp(-far * far * 9);
      heat[i] = 0;
    }
    this.onsnap?.();
  }

  // ---- Kanatlar ----

  private tear(): void {
    const { cord, u, seat, reach, folded } = this;
    this.torn = 0;
    this.strain = 0;
    this.vy *= 0.5;
    const at = (k: number): [number, number] => {
      const a = mix(WING.high, WING.low, k / HALF) * RAD;
      return [(seat.half + WING.x * u) * Math.cos(a), (seat.high / 2 + WING.y * u) * Math.sin(a)];
    };
    for (let k = 0; k < HALF; k++) {
      const [[ax, ay], [bx, by]] = [at(k), at(k + 1)];
      folded.turn[k] = Math.atan2(by - ay, bx - ax);
      folded.long[k] = Math.hypot(bx - ax, by - ay);
    }
    for (const half of this.halves) {
      for (let k = 0; k <= HALF; k++) {
        const i = HALF + half.side * k;
        half.heat[k] = 0.35 + 1.65 * Math.exp(-k / 6);
        if (k === HALF) break;
        const drop = cord.y[i + half.side]! - cord.y[i]!;
        half.turn[k] = Math.atan2(drop, reach / HALF);
        half.long[k] = Math.hypot(drop, reach / HALF);
        half.spin[k] = 0;
      }
    }
    this.root = { x: 0, y: cord.y[HALF]! - this.y };
    Object.assign(this.fall, { v: -90 * u, spin: 1.4 });
    this.onsnap?.();
  }
  /** Kanadın kökü: puanın ortasından ve tabanından uzaklığı. Önce üst köşede, kapanınca yanda durur. */
  private root = { x: 0, y: 0 };
  private flap(): void {
    const { u, seat, folded, root, leaving } = this;
    this.torn += H;
    const { torn } = this;
    const shut = smooth((torn - FOLD + 0.04) / 0.34);
    const wide = (seat.half + WING.x * u) * Math.cos(WING.high * RAD);
    const goal = { x: mix(seat.half * 0.62, wide, shut), y: mix(-seat.high - 6 * u, -seat.high / 2 + (seat.high / 2 + WING.y * u) * Math.sin(WING.high * RAD), shut) };
    const near = 1 - Math.exp(-H / mix(0.035, 0.012, shut));
    root.x += (goal.x - root.x) * near;
    root.y += (goal.y - root.y) * near;
    for (const half of this.halves) {
      const { side, turn, spin, long, heat, x, y } = half;
      [x[0], y[0]] = leaving ? this.end(side) : [this.x + side * root.x, this.y + root.y];
      for (let k = 0; k < HALF; k++) {
        const far = k / HALF;
        // Kök önce döner, uç arkasından savrulur. Giderken ikisi de içeri uzanıp ortada birleşir.
        const open = torn < FOLD + 0.05 * far;
        const [to, fast, damp] = leaving ? [Math.PI, mix(34, 24, far), 0.9] : open ? [SPREAD, mix(30, 17, far), mix(0.8, 0.62, far)] : [folded.turn[k]!, mix(25, 15.5, far), mix(0.8, 0.78, far)];
        spin[k]! += ((to - turn[k]!) * fast * fast - 2 * damp * fast * spin[k]!) * H;
        turn[k]! += spin[k]! * H;
        long[k]! += (leaving ? leaving.to.w / PARTS - long[k]! : (folded.long[k]! - long[k]!) * shut) * 0.02;
        heat[k]! *= 1 - H / 0.26;
        x[k + 1] = x[k]! + side * Math.cos(turn[k]!) * long[k]!;
        y[k + 1] = y[k]! + Math.sin(turn[k]!) * long[k]!;
      }
      heat[HALF]! *= 1 - H / 0.26;
      if (!leaving) continue;
      // İki yarı ortada birleşir, birbirini geçmez; birleştiği yer bir an kızarır.
      const [room, run] = [(this.end(-side)[0] - x[0]!) / 2, x[HALF]! - x[0]!];
      if (run / room < 1) continue;
      for (let k = 1; k <= HALF; k++) x[k] = x[0]! + ((x[k]! - x[0]!) * room) / run;
      if (!half.met) for (let k = 0; k <= HALF; k++) heat[k] = Math.max(heat[k]!, 1.8 * Math.exp((k - HALF) / 5));
      half.met = true;
    }
  }

  /** Eski rekorun yazısı ipin sağ ucundadır; ip kopunca düşer. */
  private tag(): void {
    const { label, track, u, t, fall, torn, leaving } = this;
    if (leaving) return void (label.show = Math.max(0, label.show - H / 0.1));
    if (torn >= 0) {
      if (!label.show) return;
      fall.v += 2600 * u * H;
      label.y += fall.v * H;
      label.turn += fall.spin * H;
      label.show = Math.max(0, label.show - H / 0.3);
      return;
    }
    const [x, y] = this.end(1);
    label.x = this.above ? x - track.tag : x + 15 * u;
    label.y = this.above ? y - 17 * u : y;
    label.show = this.taped ? smooth((t - 0.36) / 0.16) : this.wove >= 0 ? smooth((t - this.wove - 0.2) / 0.16) : 0;
  }

  // ---- Çizim ----

  /** Gittiği çizgiye ne kadar döndü (0-1), yarı kalınlığı ve ışığının ne kadarı kaldı */
  private get home(): [back: number, half: number, left: number] {
    const { leaving } = this;
    const left = 1 - smooth(clamp(this.fading / FADE));
    if (!leaving) return [0, 0, left];
    return [smooth(part(leaving.t, [ARRIVE - 0.2, ARRIVE])), leaving.to.h / 2, left * (1 - smooth(part(leaving.t, [ARRIVE + 0.03, GONE])))];
  }
  draw(wire: Pen): void {
    if (this.over) return;
    if (this.torn >= 0) return this.halves.forEach((half) => this.drawHalf(wire, half));
    const { u, t, track, weaving } = this;
    if (!this.taped && !weaving && t > DOWN.eye[1][1]) return;
    const [back, thick, left] = this.home;
    const shown = weaving ? 1 - (1 - clamp((t - this.wove) / 0.3)) ** 3 : 1;
    const fade = left * (this.taped || weaving ? 1 : 1 - smooth((t - DOWN.eye[1][1] + 0.08) / 0.08));
    const aside = (k: number) => Math.abs(k * 2 - 1);
    this.trace(wire, this.cord,
      // Uçları incelerek biter.
      (k) => mix(mix(track.bar.h / 2, mix(1.75, 0.2, smooth((aside(k) - 0.78) / 0.22)) * u, smooth((t - k * 0.15) / 0.2)), thick, back),
      (k) => (aside(k) > shown ? 0 : fade * mix(k < track.lit ? 0.92 : 0.2, 0.92, smooth((t / 0.15 - k) * 6))),
      (k, heat) => (weaving && shown < 1 ? Math.max(heat, 1.7 * smooth((aside(k) - shown + 0.12) / 0.12)) : heat));
  }
  private drawHalf(wire: Pen, half: (typeof this.halves)[number]): void {
    const { u, torn } = this;
    const shut = smooth((torn - FOLD) / 0.4);
    const [back, thick, left] = this.home;
    this.trace(wire, half,
      // Açıkken kökü kalın, ucu incedir (işaretin V'si); kapanınca iki ucu da incelir.
      (k) => mix(mix(mix(1.75 * (1 - 0.55 * k ** 3), mix(3.3, 0.9, k), smooth(torn / 0.14)), 0.7 + 2 * Math.sin(Math.PI * (0.02 + k * 0.86)), shut) * u, thick, back),
      () => 0.92 * left,
      // Soğurken işaretin renklerine iner: üstü açık, altı koyu mor.
      (k, heat) => mix(-0.75 * k * shut * (1 - back), heat, smooth(heat / 0.3)));
  }
  /** Eğriyi yumuşatarak tele yazar; yarı kalınlık, ışık ve sıcaklık eğrinin yerine göredir (0 başı, 1 sonu). */
  private trace(wire: Pen, { x, y, heat }: Curve, wide: (k: number) => number, light: (k: number) => number, hot: (k: number, heat: number) => number): void {
    const n = x.length - 1;
    let [px, py, pw] = [x[0]!, y[0]!, wide(0)];
    for (let i = 0; i < n; i++) for (let j = 1; j <= FINE; j++) {
      const s = j / FINE;
      const k = (i + s) / n;
      const [nx, ny, nw] = [between(x, i, s), between(y, i, s), wide(k)];
      wire.line(px, py, nx, ny, pw, nw, light(k), hot(k, mix(heat[i]!, heat[i + 1]!, s)));
      [px, py, pw] = [nx, ny, nw];
    }
  }
}
