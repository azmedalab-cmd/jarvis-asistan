import { seek, type Gray, type Patch } from "./flow";
import type { Box } from "./hands";

/**
 * Velmor'un gözü kullanıcıyı izler. Yüz modeli birkaç saniyede bir bakar; aradaki karelerde baş, deseniyle izlenir
 * (`HeadTrail`, işçide, kare başına 1 ms'den kısa). Bulunan yer burada bakışa çevrilir ve yumuşatılır (`Gaze`).
 */

/** Bakılacak yer: -1 ile 1 arası, sağ ve aşağı artı, ekrana bakan kullanıcıya göre */
export interface GazePoint {
  x: number;
  y: number;
  /** Kullanıcı yeni geldi: 1'den 0'a iner. Göz o an canlanır. */
  spark: number;
}

/** Bu kadar süre görülmeyen kişi gitmiştir; göz onu bırakıp boşa bakar. */
const LOSE_MS = 2500;
/** Bundan uzun süre kimse yoktuysa gelen kişi "yeni geldi" sayılır. */
const NEW_MS = 5000;
const SPARK_MS = 1600;
/** Baş bu kadar kıpırdayınca göz yerinden oynar (görüntüye oran): nefes ve kameranın kumlanması gözü titretmesin. */
const DEAD = 0.014;
/** Göz hedefe bu sürede yumuşakça varır (saniye). */
const EASE = 0.17;
/** Oturanın başı görüntünün ortasının biraz üstündedir; göz o zaman karşıya bakar. */
const LEVEL = 0.42;
const GAIN = { x: 2.5, y: 1.7 };

const round = (v: number) => Math.tanh(v * 1.1) / Math.tanh(1.1);

interface Axis {
  /** Başın, kıpırtısı ayıklanmış yeri */
  held: number;
  now: number;
  speed: number;
}

export class Gaze {
  private x: Axis = { held: 0, now: 0, speed: 0 };
  private y: Axis = { held: 0, now: 0, speed: 0 };
  private seenAt = -Infinity;
  private newAt = -Infinity;
  private readAt = -Infinity;

  /** Baş görüldü. `p`: yüzün ortası, görüntüye oranla ve aynasız */
  see(p: { x: number; y: number }, at: number): void {
    const x = (0.5 - p.x) * GAIN.x;
    const y = (p.y - LEVEL) * GAIN.y;
    const gone = at - this.seenAt;
    if (gone > NEW_MS) this.newAt = at;
    if (gone > LOSE_MS) [this.x, this.y, this.readAt] = [{ held: x, now: x, speed: 0 }, { held: y, now: y, speed: 0 }, at];
    else {
      pull(this.x, x, DEAD * GAIN.x);
      pull(this.y, y, DEAD * GAIN.y);
    }
    this.seenAt = at;
  }

  /** `at` anında bakılacak yer; kimse yoksa boştur. Zaman geriye gitmemeli. */
  at(at: number): GazePoint | undefined {
    if (at - this.seenAt > LOSE_MS) return undefined;
    const dt = Math.min(1, Math.max(0, at - this.readAt) / 1000);
    this.readAt = Math.max(this.readAt, at);
    return { x: glide(this.x, dt), y: glide(this.y, dt), spark: Math.min(1, Math.max(0, 1 - (at - this.newAt) / SPARK_MS)) };
  }
}

/** Tutulan yer, ancak baş ondan `dead` kadar uzaklaşınca ve yalnızca aşan kadar kayar: eşikte de sıçrama olmaz. */
function pull(axis: Axis, to: number, dead: number): void {
  const d = to - axis.held;
  if (Math.abs(d) > dead) axis.held += d - Math.sign(d) * dead;
}

/** Kritik sönümlü yay: hızı da süreklidir, hedefi aşmaz. Kaç kare çizilirse çizilsin aynı yoldan gider. */
function glide(axis: Axis, dt: number): number {
  const w = 2 / EASE;
  const d = axis.now - axis.held;
  const k = (axis.speed + w * d) * dt;
  const fade = Math.exp(-w * dt);
  axis.now = axis.held + (d + k) * fade;
  axis.speed = (axis.speed - w * k) * fade;
  return round(axis.now);
}

// ---- Başın izi ----

/**
 * Başın aranacağı küçük kare (~160 × 120). `shrink` gibi her pikseli toplamaz, her noktada dördünü okur: baş büyüktür,
 * sürekli çalışan bu iz ise ucuz olmalıdır.
 */
export function thumb(raw: Uint8Array, { offset, stride }: { offset: number; stride: number }, step: number, width: number, height: number): Gray {
  const k = Math.max(1, Math.round(width / 160));
  const small = { width: Math.floor(width / k), height: Math.floor(height / k) };
  const data = new Uint8Array(small.width * small.height);
  const [a, b] = [Math.floor(k / 4), Math.floor((k * 3) / 4)];
  for (let y = 0, i = 0; y < small.height; y++) {
    const up = offset + (y * k + a) * stride;
    const down = offset + (y * k + b) * stride;
    for (let x = 0; x < small.width; x++, i++) {
      const [l, r] = [(x * k + a) * step, (x * k + b) * step];
      data[i] = (raw[up + l]! + raw[up + r]! + raw[down + l]! + raw[down + r]!) >> 2;
    }
  }
  return { ...small, data };
}

const [COLUMNS, ROWS] = [9, 11];
/** İki bakış arasında başın aranacağı en uzak yer (küçük karede piksel) */
const REACH = 12;
const LOST_OFF = 15;
/** Yüz modeli bu kadar süre onaylamazsa iz bırakılır: eski desen odadaki bir şeye benzeyebilir. */
const TRUST_MS = 45_000;
/** Yüzün okunduğu kare bu kadar yakın bir bakışta da görüldüyse desen oradan alınır. */
const SAME_MS = 60;
const SHOTS = 6;

/** Yüz modelinin bulduğu yer ve o karenin geldiği an */
export interface HeadSeen {
  box: Box;
  at: number;
}

export class HeadTrail {
  private patch?: Patch | undefined;
  private first = new Float32Array(0);
  private center = { x: 0, y: 0 };
  private trustAt = -Infinity;
  private shots: { gray: Gray; at: number }[] = [];

  /** Yeni kare; `seen`: yüz modelinden yeni gelen yer. Başın ortasını verir, iz yoksa ya da koptuysa boştur. */
  step(gray: Gray, at: number, seen?: HeadSeen): { x: number; y: number } | undefined {
    this.shots = [...this.shots.slice(1 - SHOTS), { gray, at }];
    if (seen) return this.anchor(seen);
    if (!this.patch || at - this.trustAt > TRUST_MS) return (this.patch = undefined);
    return this.follow(gray);
  }

  forget(): void {
    this.patch = undefined;
  }

  /** Yüz, birkaç kare önce okunmuştur; desen o kareden alınır ve sonraki karelerde yeniden izlenir. */
  private anchor({ box, at }: HeadSeen): { x: number; y: number } | undefined {
    let from = this.shots.length - 1;
    for (let i = from; i >= 0; i--) if (Math.abs(this.shots[i]!.at - at) < Math.abs(this.shots[from]!.at - at)) from = i;
    const { gray, at: shotAt } = this.shots[from]!;
    // O anın karesi elde yoksa baş arada kaymış olabilir; sıradaki okuma beklenir.
    if (Math.abs(shotAt - at) > SAME_MS && this.patch) return this.follow(this.shots.at(-1)!.gray);
    this.center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    this.trustAt = at;
    this.patch = grid(gray, box);
    this.first = this.patch.light.slice();
    let now: { x: number; y: number } | undefined = { ...this.center };
    for (const shot of this.shots.slice(from + 1)) now = now && this.follow(shot.gray);
    return now;
  }

  private follow(gray: Gray): { x: number; y: number } | undefined {
    const { patch, first } = this;
    if (!patch) return undefined;
    const { dx, dy, off } = seek(gray, patch, 0, 0, REACH);
    if (off > LOST_OFF) return (this.patch = undefined);
    this.center.x += dx / gray.width;
    this.center.y += dy / gray.height;
    for (let i = 0; i < first.length; i++) {
      patch.xs[i]! += dx;
      patch.ys[i]! += dy;
      // Yarısı yüzün okunduğu andaki desendir: iz yavaş yavaş kaymasın.
      patch.light[i] = (pixel(gray, patch.xs[i]!, patch.ys[i]!) + first[i]!) / 2;
    }
    return { ...this.center };
  }
}

const pixel = ({ width, height, data }: Gray, x: number, y: number): number =>
  data[Math.min(height - 1, Math.max(0, Math.round(y))) * width + Math.min(width - 1, Math.max(0, Math.round(x)))]!;

/** Yüzün üstüne eşit aralıkla konan noktalar; kenarda arka plan görünmesin diye kutunun içi */
function grid(gray: Gray, { x, y, width, height }: Box): Patch {
  const n = COLUMNS * ROWS;
  const patch = { xs: new Float32Array(n), ys: new Float32Array(n), light: new Float32Array(n) };
  for (let r = 0, i = 0; r < ROWS; r++)
    for (let c = 0; c < COLUMNS; c++, i++) {
      patch.xs[i] = (x + width * (0.1 + (0.8 * c) / (COLUMNS - 1))) * gray.width;
      patch.ys[i] = (y + height * (0.05 + (0.9 * r) / (ROWS - 1))) * gray.height;
      patch.light[i] = pixel(gray, patch.xs[i]!, patch.ys[i]!);
    }
  return patch;
}
