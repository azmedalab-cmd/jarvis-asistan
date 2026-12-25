/**
 * Modelin iki okuması arasında eli izler. Model bir elde ~25, iki elde ~45 ms sürer ve eli önceki yerinin çevresinde arar;
 * hızlı inen el bu arada o çevreden çıkar. Burada elin üstündeki ~90 noktanın parlaklığı bir sonraki karede aranır: her
 * kamera karesinde bir kez, ekran kartı olmadan, el başına 1 ms'den kısa sürer. Yalnızca elin yerini bulur, parmakları değil.
 */

/** Küçültülmüş, yalnızca parlaklık içeren kare (~160 × 120) */
export interface Gray {
  width: number;
  height: number;
  data: Uint8Array;
}

/** İzlenen elin deseni: noktaların yeri (küçük karede piksel) ve parlaklığı */
export interface Patch {
  xs: Float32Array;
  ys: Float32Array;
  light: Float32Array;
}

export interface Shift {
  /** Elin yol aldığı piksel */
  dx: number;
  dy: number;
  /** Desenle yeni yeri arasındaki ortalama parlaklık farkı (0-40) */
  off: number;
}

const WIDTH = 160;

/** Karenin parlaklık katmanını küçültür; her nokta altındaki piksellerin ortalamasıdır, kameranın kumlanması böylece azalır. */
export function shrink(raw: Uint8Array, { offset, stride }: { offset: number; stride: number }, step: number, width: number, height: number): Gray {
  const k = Math.max(1, Math.round(width / WIDTH));
  const small = { width: Math.floor(width / k), height: Math.floor(height / k) };
  const data = new Uint8Array(small.width * small.height);
  const [area, wide] = [k * k, small.width * k * step];
  const sums = new Uint32Array(small.width);
  for (let y = 0; y < small.height; y++) {
    sums.fill(0);
    for (let r = 0; r < k; r++) {
      const row = offset + (y * k + r) * stride;
      for (let x = 0, i = 0; x < wide; i++) for (let c = 0; c < k; c++, x += step) sums[i]! += raw[row + x]!;
    }
    for (let i = 0; i < small.width; i++) data[y * small.width + i] = sums[i]! / area;
  }
  return { ...small, data };
}

/** Parmak kemikleri ve avuç; elin üstünde kalan çizgiler */
const BONES = [[0, 1], [1, 2], [2, 3], [3, 4], [5, 6], [6, 7], [7, 8], [9, 10], [10, 11], [11, 12], [13, 14], [14, 15], [15, 16], [17, 18], [18, 19], [19, 20], [0, 5], [0, 9], [0, 13], [0, 17], [5, 9], [9, 13], [13, 17]] as const;
const STEPS = 4;
/** Parmakların arası: yan yana parmaklar birbirine benzer, araları da desene girmezse iz bir parmak yana kayar. */
const GAPS = [[6, 10], [7, 11], [8, 12], [10, 14], [11, 15], [12, 16], [14, 18], [15, 19], [16, 20], [2, 5], [3, 6]] as const;
/** Beklenen yerden her piksel sapma, noktaların ortalama farkına bunu ekler. El gittiği yolda hızlanıp geri dönebilir, yana sıçramaz. */
const STRAY = 0.02;
const ASIDE = 0.2;

const at = ({ width, height, data }: Gray, x: number, y: number): number => {
  const cx = x < 0 ? 0 : x > width - 1.001 ? width - 1.001 : x;
  const cy = y < 0 ? 0 : y > height - 1.001 ? height - 1.001 : y;
  const [x0, y0] = [cx | 0, cy | 0];
  const [fx, fy] = [cx - x0, cy - y0];
  const i = y0 * width + x0;
  return (data[i]! * (1 - fx) + data[i + 1]! * fx) * (1 - fy) + (data[i + width]! * (1 - fx) + data[i + width + 1]! * fx) * fy;
};

/** Elin deseni; noktalar 0-1 arasında, görüntünün kendi yönündedir (aynasız). */
export function patchOf(gray: Gray, hand: { x: number; y: number }[], dx = 0, dy = 0): Patch {
  const n = BONES.length * STEPS + GAPS.length;
  const patch = { xs: new Float32Array(n), ys: new Float32Array(n), light: new Float32Array(n) };
  let j = 0;
  const take = (a: number, b: number, t: number) => {
    patch.xs[j] = (hand[a]!.x + (hand[b]!.x - hand[a]!.x) * t) * gray.width + dx;
    patch.ys[j] = (hand[a]!.y + (hand[b]!.y - hand[a]!.y) * t) * gray.height + dy;
    patch.light[j] = at(gray, patch.xs[j]!, patch.ys[j]!);
    j++;
  };
  for (const [a, b] of BONES) for (let k = 0; k < STEPS; k++) take(a, b, (k + 0.5) / STEPS);
  for (const [a, b] of GAPS) take(a, b, 0.5);
  return patch;
}

/** Deseni yeni karede arar. `gx`, `gy`: beklenen yol (piksel) · `reach`: her yöne aranan en uzak yer */
export function seek(gray: Gray, patch: Patch, gx: number, gy: number, reach: number): Shift {
  const { xs, ys, light } = patch;
  const n = xs.length;
  const speed = Math.hypot(gx, gy);
  const miss = (dx: number, dy: number, limit: number) => {
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const x = Math.round(xs[i]! + dx);
      const y = Math.round(ys[i]! + dy);
      const d = x < 0 || y < 0 || x >= gray.width || y >= gray.height ? 40 : gray.data[y * gray.width + x]! - light[i]!;
      sum += d < 0 ? (d < -40 ? 40 : -d) : d > 40 ? 40 : d;
      if (sum > limit) return sum;
    }
    const [ex, ey] = [dx - gx, dy - gy];
    if (speed < 1) return sum + n * STRAY * Math.hypot(ex, ey);
    return sum + (n * (STRAY * Math.abs(ex * gx + ey * gy) + ASIDE * Math.abs(ex * gy - ey * gx))) / speed;
  };
  let [best, bx, by] = [Infinity, 0, 0];
  for (let dy = -reach; dy <= reach; dy += 2)
    for (let dx = -reach; dx <= reach; dx += 2) {
      const m = miss(gx + dx, gy + dy, best);
      if (m < best) [best, bx, by] = [m, gx + dx, gy + dy];
    }
  for (const step of [1, 0.5]) {
    const [cx, cy] = [bx, by];
    for (const [ix, iy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]] as const) {
      const m = miss(cx + ix * step, cy + iy * step, best);
      if (m < best) [best, bx, by] = [m, cx + ix * step, cy + iy * step];
    }
  }
  return { dx: bx, dy: by, off: best / n };
}

/** Bir karede el en çok bu kadar piksel sapar (beklenenden): görüntünün boyunun yedide biri */
const REACH = 16;
/** Bundan farklıysa bulunan yer el değildir. */
const LOST_OFF = 17;
/** Tek pikselin altındaki oynama titremedir. */
const TREMBLE = 0.6;

export interface Shot {
  gray: Gray;
  at: number;
}

/** Tek elin izi: modelin son okumasından (`anchor`) en yeni kareye (`follow`) kadar aldığı yol. */
export class Trail {
  /** El desenle izleniyor. Kaybolursa model yeniden okuyana kadar `false` kalır. */
  ok = false;
  /** İzlenen en yeni karenin geldiği an */
  at = -Infinity;
  /** İzleme başladığından beri alınan yol; model okuyunca sıfırlanmaz, hız buradan ölçülür. */
  total = { x: 0, y: 0 };
  private hand: { x: number; y: number }[] = [];
  private first: Float32Array = new Float32Array(0);
  private patch?: Patch;
  private size = { width: 1, height: 1 };
  private d = { x: 0, y: 0 };
  private path: { at: number; x: number; y: number }[] = [];
  /** Piksel / ms */
  private v = { x: 0, y: 0 };

  /** Son okumadan beri alınan yol (görüntünün enine ve boyuna oran, aynasız) */
  get moved(): { x: number; y: number } {
    const still = (n: number) => Math.sign(n) * Math.max(0, Math.abs(n) - TREMBLE);
    return { x: still(this.d.x) / this.size.width, y: still(this.d.y) / this.size.height };
  }

  /** `at` anındaki karede, son okumadan beri alınan yol ve son 0,1 saniyenin en yüksek hızı (saniyede ekran boyu) */
  then(at: number): { x: number; y: number; speed: number } | undefined {
    const i = this.path.findIndex((p) => p.at === at);
    if (i < 0) return undefined;
    let speed = 0;
    for (let k = i; k > 0 && at - this.path[k - 1]!.at < 110; k--) {
      const [a, b] = [this.path[k - 1]!, this.path[k]!];
      speed = Math.max(speed, Math.hypot(b.x - a.x, b.y - a.y) / this.size.height / ((b.at - a.at) / 1000));
    }
    const { x, y } = this.path[i]!;
    return { x: x / this.size.width, y: y / this.size.height, speed };
  }

  /** Model eli `at` anındaki karede gördü; o kareden bu yana gelen karelerde izi yeniden sürülür. */
  anchor(shots: Shot[], hand: { x: number; y: number }[], at: number): void {
    const from = shots.findIndex((s) => s.at === at);
    if (from < 0) return void (this.ok = false);
    const { gray } = shots[from]!;
    this.ok = true;
    this.at = at;
    this.hand = hand;
    this.size = gray;
    // Yeni okumadan önceki hız da bilinsin diye yolun sonu saklanır.
    const old = this.path.find((p) => p.at === at);
    this.path = [...(old ? this.path.filter((p) => p.at < at).map((p) => ({ at: p.at, x: p.x - old.x, y: p.y - old.y })) : []), { at, x: 0, y: 0 }].slice(-8);
    this.d = { x: 0, y: 0 };
    // İz o karedeki hızla yeniden sürülür, en son karenin hızıyla değil: el arada dönmüş olabilir.
    const before = this.path.at(-2);
    this.v = before ? { x: -before.x / (at - before.at), y: -before.y / (at - before.at) } : { x: 0, y: 0 };
    this.patch = patchOf(gray, hand);
    this.first = this.patch.light;
    for (const shot of shots.slice(from + 1)) this.step(shot);
  }

  follow(shot: Shot): boolean {
    if (!this.ok || shot.at <= this.at) return false;
    const { x, y } = this.d;
    if (!this.step(shot)) return false;
    this.total = { x: this.total.x + (this.d.x - x) / this.size.width, y: this.total.y + (this.d.y - y) / this.size.height };
    return true;
  }

  private step({ gray, at }: Shot): boolean {
    if (!this.ok || gray.width !== this.size.width) return (this.ok = false);
    const passed = Math.max(1, at - this.at);
    const { dx, dy, off } = seek(gray, this.patch!, this.v.x * passed, this.v.y * passed, REACH);
    if (off > LOST_OFF) return (this.ok = false);
    this.d = { x: this.d.x + dx, y: this.d.y + dy };
    this.v = { x: dx / passed, y: dy / passed };
    this.at = at;
    this.path.push({ at, ...this.d });
    this.patch = patchOf(gray, this.hand, this.d.x, this.d.y);
    // Yarısı modelin gördüğü andaki desendir: yalnızca önceki kareye bakılsa iz yavaş yavaş kayardı.
    this.patch.light.forEach((n, i, light) => (light[i] = (n + this.first[i]!) / 2));
    return true;
  }
}
