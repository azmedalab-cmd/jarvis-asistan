import type { Phase } from "./assistant";
import type { UltronColor } from "./core/types";
import { translated } from "./i18n";

/**
 * Ultron görünümü: ayardan seçilen ikinci yüz. İki biçimi vardır, ikisi de burada hesaplanır; hazır görsel yoktur.
 * - Küre: birbirine bağlı sinir uçları. Konuşunca yüzeyi dalgalanır, düşününce sıkışıp hızlanır.
 * - Yüz: yatay ışık çizgilerinden bir baş. Konuşunca ağzı açılır, düşününce yana bakar.
 * Bir iş yapılırken (mod, Pilot) ikisinin de çevresinde halkalar döner.
 *
 * Çizimi `reactor.ts` sürer; hangi hızda ve ne zaman çizileceğine o karar verir. Çizgiler parlaklığına göre birkaç öbekte
 * toplanır: yüzlerce çizgi birkaç `stroke` ile biter, zayıf bilgisayarı yormaz.
 */
export type Shape = "sphere" | "face";
type Rgb = readonly [number, number, number];

export const ULTRON_COLORS: Record<UltronColor, { label: string; rgb: Rgb }> = translated({
  red: { label: "Kırmızı", rgb: [255, 74, 60] },
  orange: { label: "Turuncu", rgb: [255, 142, 56] },
  gold: { label: "Altın", rgb: [255, 206, 88] },
  green: { label: "Yeşil", rgb: [84, 226, 142] },
  blue: { label: "Mavi", rgb: [96, 164, 255] },
  purple: { label: "Mor", rgb: [184, 130, 255] },
  silver: { label: "Gümüş", rgb: [212, 226, 238] },
});

interface Mood {
  light: number;
  /** Kürenin boyu; düşünürken küçülür */
  size: number;
  spin: number;
  /** Bağlantılarda koşan ışıklar */
  spark: number;
  /** Sesin yüzeyi dalgalandırması */
  wave: number;
  /** Bağlantıların kopukluğu (mikrofon yokken) */
  broken: number;
  /** Gözlerin açıklığı ve yana bakışı */
  eyes: number;
  aside: number;
  /** Çevrede dönen halkalar */
  rings: number;
}
const MOOD: Record<Phase, Omit<Mood, "rings">> = {
  off: { light: 0.4, size: 0.8, spin: 0, spark: 0, wave: 0, broken: 0, eyes: 0.12, aside: 0 },
  lost: { light: 0.42, size: 0.84, spin: 0, spark: 0, wave: 0, broken: 1, eyes: 0.12, aside: 0 },
  waiting: { light: 0.7, size: 0.84, spin: 0.16, spark: 0.4, wave: 0, broken: 0, eyes: 0.8, aside: 0 },
  hearing: { light: 1, size: 0.9, spin: 0.26, spark: 0.7, wave: 0.55, broken: 0, eyes: 1.15, aside: 0 },
  thinking: { light: 0.95, size: 0.62, spin: 1.5, spark: 1, wave: 0, broken: 0, eyes: 0.6, aside: 1 },
  speaking: { light: 1, size: 0.84, spin: 0.3, spark: 0.7, wave: 1, broken: 0, eyes: 1, aside: 0 },
};

const TURN = Math.PI * 2;
/** Parlaklık öbekleri: [saydamlık, kalınlık çarpanı] */
const BINS = [0.09, 0.18, 0.32, 0.55, 0.95];
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const bump = (x: number, y: number, cx: number, cy: number, sx: number, sy: number) => Math.exp(-(((x - cx) / sx) ** 2) - ((y - cy) / sy) ** 2);

/** Aynı küre her açılışta aynı görünsün. */
function dice(seed: number): () => number {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

interface Net {
  /** Uçların yeri (birim küre), üçer üçer */
  at: Float32Array;
  links: Uint16Array;
  /** Her ucun bağlantıları: ışık bir bağlantıdan ötekine geçer */
  near: number[][];
}
function net(count: number): Net {
  const random = dice(7);
  const points: number[][] = [];
  for (let i = 0; i < count; i++) {
    // Eşit aralıklı dağılımın biraz bozulmuş hâli: canlı dokusu verir.
    const y = 1 - (2 * (i + 0.5)) / count;
    const r = Math.sqrt(1 - y * y);
    const a = i * 2.39996 + random() * 0.3;
    points.push([Math.cos(a) * r, y, Math.sin(a) * r]);
  }
  const inner = Math.round(count / 6);
  for (let i = 0; i < inner; i++) {
    const y = 1 - (2 * (i + 0.5)) / inner;
    const r = Math.sqrt(1 - y * y);
    const k = 0.42 + random() * 0.18;
    points.push([Math.cos(i * 2.39996) * r * k, y * k, Math.sin(i * 2.39996) * r * k]);
  }
  const far = (a: number[], b: number[]) => (a[0]! - b[0]!) ** 2 + (a[1]! - b[1]!) ** 2 + (a[2]! - b[2]!) ** 2;
  const seen = new Set<number>();
  const links: number[] = [];
  points.forEach((p, i) => {
    const order = points.map((q, j) => [far(p, q), j] as const).filter(([, j]) => j !== i).sort((a, b) => a[0] - b[0]);
    const close = i < count ? order.slice(0, 4) : order.slice(0, 5);
    for (const [, j] of close) {
      const key = Math.min(i, j) * 4096 + Math.max(i, j);
      if (seen.has(key)) continue;
      seen.add(key);
      links.push(i, j);
    }
  });
  const near: number[][] = points.map(() => []);
  for (let k = 0; k < links.length; k += 2) {
    near[links[k]!]!.push(k);
    near[links[k + 1]!]!.push(k);
  }
  return { at: Float32Array.from(points.flat()), links: Uint16Array.from(links), near };
}

/** Yüzün yüksekliğe göre yarı eni ve orta derinliği; y: -1 tepe, 1 çene */
const WIDE: [number, number][] = [[-1, 0], [-0.97, 0.21], [-0.9, 0.38], [-0.78, 0.52], [-0.6, 0.615], [-0.42, 0.635], [-0.2, 0.615], [0.02, 0.62], [0.16, 0.605], [0.36, 0.53], [0.55, 0.475], [0.7, 0.4], [0.83, 0.3], [0.94, 0.19], [1, 0.06]];
const DEEP: [number, number][] = [[-1, 0], [-0.9, 0.36], [-0.7, 0.58], [-0.45, 0.68], [-0.2, 0.7], [0.1, 0.66], [0.4, 0.66], [0.7, 0.64], [0.9, 0.56], [1, 0.42]];
function curve(table: [number, number][], y: number): number {
  const i = table.findIndex(([v]) => v >= y);
  if (i <= 0) return table[i < 0 ? table.length - 1 : 0]![1];
  const [[a, p], [b, q]] = [table[i - 1]!, table[i]!];
  const t = (y - a) / (b - a);
  return p + (q - p) * t * t * (3 - 2 * t) * 0.5 + (q - p) * t * 0.5;
}
const EYE = { x: 0.255, y: -0.1, wide: 0.135, high: 0.05 };
const MOUTH = 0.5;
function depth(x: number, y: number): number {
  const w = curve(WIDE, y) || 0.001;
  const u = clamp(Math.abs(x) / w);
  const side = Math.abs(x);
  return curve(DEEP, y) * (1 - u ** 2.4) ** 0.6
    + 0.055 * bump(side, y, 0.24, -0.23, 0.2, 0.06) // kaş
    - 0.12 * bump(side, y, EYE.x, EYE.y, 0.15, 0.085) // göz çukuru
    + clamp((y + 0.26) / 0.5) * 0.2 * bump(side, y, 0, 0.14, 0.075, 0.17) // burun
    + 0.03 * bump(side, y, 0.085, 0.25, 0.05, 0.045)
    + 0.07 * bump(side, y, 0.36, 0.1, 0.13, 0.1) // elmacık
    - 0.07 * bump(side, y, 0.33, 0.4, 0.13, 0.14)
    + 0.05 * bump(side, y, 0, MOUTH - 0.055, 0.17, 0.04) // dudaklar
    + 0.055 * bump(side, y, 0, MOUTH + 0.06, 0.14, 0.045)
    + 0.06 * bump(side, y, 0, 0.83, 0.15, 0.1); // çene
}

interface Mask {
  rows: number;
  cols: number;
  /** x, y, z ve yüzeyin yönü (x, y); beşer beşer */
  at: Float32Array;
}
function mask(rows: number, cols: number): Mask {
  const at = new Float32Array(rows * cols * 5);
  for (let r = 0; r < rows; r++) {
    const y = -0.975 + (1.955 * r) / (rows - 1);
    const w = curve(WIDE, y);
    for (let c = 0; c < cols; c++) {
      // Kenarda sıklaşır: yüzey orada bakandan döner.
      const x = w * Math.sin(((c / (cols - 1)) * 2 - 1) * (Math.PI / 2));
      const e = 0.012;
      at.set([x, y, depth(x, y), (depth(x - e, y) - depth(x + e, y)) / (2 * e), (depth(x, y - e) - depth(x, y + e)) / (2 * e)], (r * cols + c) * 5);
    }
  }
  return { rows, cols, at };
}

/** Yüzün üstündeki ek yerleri: [x, y] noktaları; öbür yanı aynasıdır */
const SEAMS: [number, number][][] = [
  [[0, -0.93], [0.02, -0.72], [0.1, -0.56], [0.13, -0.4]],
  [[0.42, -0.62], [0.47, -0.36], [0.47, -0.12], [0.41, 0.02], [0.43, 0.22], [0.36, 0.42], [0.24, 0.62], [0.19, 0.8]],
];

export class Ultron {
  private now: Mood = { ...MOOD.off, rings: 0 };
  private clock = 0;
  private yaw = 0.5;
  private level = 0;
  private flash = 0;
  private net?: Net;
  private mask?: Mask;
  /** Ekrandaki yerler; her karede yeniden kullanılır */
  private flat = new Float32Array(0);
  private sparks: { link: number; from: number; t: number; speed: number }[] = [];
  private glow?: HTMLCanvasElement;
  private random = dice(21);
  private bins: number[][] = BINS.map(() => []);

  /** `small`: yüzen küre gibi küçük yerde daha az uçla çizilir (`sahne/orb-own.ts`) */
  constructor(readonly shape: Shape, readonly color: UltronColor, private small = false) {}

  alert(): void {
    this.flash = 1;
  }

  /** Bir adım ilerler; görünüş artık değişmeyecekse `true`. `still`: kullanıcı hareket istemiyor */
  step(phase: Phase, level: number, working: boolean, passed: number, still = false): boolean {
    const dt = Math.max(0, passed);
    const quiet = phase === "off" || phase === "lost";
    const to: Mood = { ...MOOD[phase], rings: working ? 1 : 0 };
    const { now } = this;
    let far = this.flash;
    const ease = Math.min(1, dt * 6);
    for (const key of Object.keys(now) as (keyof Mood)[]) {
      const d = to[key] - now[key];
      now[key] = Math.abs(d) < 0.003 ? to[key] : now[key] + d * ease;
      far = Math.max(far, Math.abs(d));
    }
    this.level += ((quiet ? 0 : level) - this.level) * Math.min(1, dt * 14);
    this.flash = Math.max(0, this.flash - dt / 1.2);
    if (!still) {
      this.clock += dt;
      this.yaw = (this.yaw + dt * now.spin) % TURN;
      if (this.shape === "sphere" && !quiet) this.run(dt);
    }
    if (quiet) this.sparks.length = 0;
    return quiet && !working && far < 0.003 && this.level < 0.01;
  }

  /** Işıklar bir uçtan ötekine koşar, vardığı uçtan yenisine geçer. */
  private run(dt: number): void {
    const { links, near } = (this.net ??= net(this.small ? 60 : 300));
    const want = Math.round(this.now.spark * (this.small ? 4 : 16));
    while (this.sparks.length < want) {
      const link = Math.floor(this.random() * (links.length / 2)) * 2;
      this.sparks.push({ link, from: links[link]!, t: this.random(), speed: 1.4 + this.random() * 1.6 });
    }
    if (this.sparks.length > want) this.sparks.length = want;
    for (const s of this.sparks) {
      s.t += dt * s.speed * (1 + this.now.spin);
      if (s.t < 1) continue;
      s.t = 0;
      s.from = links[s.link]! === s.from ? links[s.link + 1]! : links[s.link]!;
      const ways = near[s.from]!;
      s.link = ways[Math.floor(this.random() * ways.length)]!;
    }
  }

  draw(g: CanvasRenderingContext2D, size: number): void {
    const R = (size / 2) * 0.96;
    const { now, flash } = this;
    const rgb = ULTRON_COLORS[this.color].rgb;
    const tone = (white: number) => rgb.map((v) => Math.round(v + (255 - v) * clamp(white + flash * 0.7))).join(",");
    g.save();
    g.translate(size / 2, size / 2);
    g.globalCompositeOperation = "lighter";
    g.lineCap = "round";
    this.shape === "sphere" ? this.sphere(g, R, tone) : this.face(g, R, tone);
    if (now.rings > 0.01) this.rings(g, R, tone);
    g.restore();
  }

  /** Işıma bir kez küçük bir resme çizilir; her karede yeniden hesaplanmaz. */
  private shine(g: CanvasRenderingContext2D, x: number, y: number, r: number, alpha: number): void {
    if (!this.glow) {
      const c = (this.glow = document.createElement("canvas"));
      c.width = c.height = 128;
      const k = c.getContext("2d")!;
      const rgb = ULTRON_COLORS[this.color].rgb.join(",");
      const fade = k.createRadialGradient(64, 64, 0, 64, 64, 64);
      for (const [at, a] of [[0, 0.95], [0.25, 0.42], [0.6, 0.1], [1, 0]] as const) fade.addColorStop(at, `rgba(${rgb},${a})`);
      k.fillStyle = fade;
      k.fillRect(0, 0, 128, 128);
    }
    g.globalAlpha = clamp(alpha);
    g.drawImage(this.glow, x - r, y - r, r * 2, r * 2);
    g.globalAlpha = 1;
  }

  // ---- Küre ----

  private sphere(g: CanvasRenderingContext2D, R: number, tone: (white: number) => string): void {
    const { at, links } = (this.net ??= net(this.small ? 60 : 300));
    const { now, clock, level, small } = this;
    const count = at.length / 3;
    if (this.flat.length < count * 3) this.flat = new Float32Array(count * 3);
    const { flat, bins } = this;
    const breath = now.spin && now.spin < 0.25 ? 0.015 * Math.sin(clock * 1.5) : 0;
    const size = R * (now.size + breath);
    const [cy, sy] = [Math.cos(this.yaw), Math.sin(this.yaw)];
    const tilt = 0.36 + 0.1 * Math.sin(clock * 0.31);
    const [cx, sx] = [Math.cos(tilt), Math.sin(tilt)];
    const push = now.wave * level * 0.24;
    for (let i = 0; i < count; i++) {
      const [x, y, z] = [at[i * 3]!, at[i * 3 + 1]!, at[i * 3 + 2]!];
      const swell = 1 + push * (Math.sin(x * 4.2 + clock * 7) * Math.cos(y * 3.6 - clock * 5.2) + 0.5 * Math.sin(z * 6.5 + clock * 9));
      const [a, b] = [x * cy + z * sy, z * cy - x * sy];
      flat[i * 3] = a * swell * size;
      flat[i * 3 + 1] = (y * cx - b * sx) * swell * size;
      flat[i * 3 + 2] = b * cx + y * sx;
    }

    this.shine(g, 0, 0, size * 1.16, 0.1 + 0.2 * now.light);
    for (const b of bins) b.length = 0;
    for (let k = 0; k < links.length; k += 2) {
      // Mikrofon yokken bağlantıların üçte ikisi kopuktur.
      if (now.broken > 0.5 && k % 6) continue;
      const near = (flat[links[k]! * 3 + 2]! + flat[links[k + 1]! * 3 + 2]!) / 4 + 0.5;
      // En arkadaki, neredeyse görünmeyen bağlantıların yarısı çizilmez.
      if (near < 0.2 && k % 4) continue;
      bins[Math.min(4, Math.floor(clamp(near) * 5))]!.push(k);
    }
    const thin = Math.max(small ? 1 : 0.8, R * 0.0046);
    bins.forEach((list, b) => {
      if (!list.length) return;
      g.strokeStyle = `rgba(${tone(b * 0.05)},${(BINS[b]! * now.light).toFixed(3)})`;
      g.lineWidth = thin * (0.7 + b * 0.16);
      g.beginPath();
      for (const k of list) {
        const [i, j] = [links[k]! * 3, links[k + 1]! * 3];
        g.moveTo(flat[i]!, flat[i + 1]!);
        g.lineTo(flat[j]!, flat[j + 1]!);
      }
      g.stroke();
    });
    const dot = R * (small ? 0.03 : 0.0095);
    for (const front of [false, true]) {
      g.fillStyle = `rgba(${tone(front ? 0.45 : 0)},${((front ? 0.95 : 0.35) * now.light).toFixed(3)})`;
      g.beginPath();
      for (let i = 0; i < count; i++) {
        const z = flat[i * 3 + 2]!;
        if (z > 0.1 !== front) continue;
        const r = dot * (0.75 + 0.5 * z) * (i % 7 ? 1 : 1.8);
        const [x, y] = [flat[i * 3]!, flat[i * 3 + 1]!];
        // Arkadaki sönük uçlarda kare ile yuvarlak ayırt edilmez; kare çok daha ucuzdur.
        if (!front) g.rect(x - r, y - r, r * 2, r * 2);
        else {
          g.moveTo(x + r, y);
          g.arc(x, y, r, 0, TURN);
        }
      }
      g.fill();
    }

    for (const s of this.sparks) {
      const [i, j] = [s.from * 3, (links[s.link]! === s.from ? links[s.link + 1]! : links[s.link]!) * 3];
      const z = flat[i + 2]! + (flat[j + 2]! - flat[i + 2]!) * s.t;
      this.shine(g, flat[i]! + (flat[j]! - flat[i]!) * s.t, flat[i + 1]! + (flat[j + 1]! - flat[i + 1]!) * s.t, R * (small ? 0.12 : 0.06), 0.55 + 0.45 * z);
    }

    // Çekirdek: sesle büyüyen ışık
    const heart = size * (0.2 + 0.1 * now.light + 0.16 * level * Math.max(now.wave, 0.3));
    this.shine(g, 0, 0, heart * 2, 0.9 * now.light);
    g.fillStyle = `rgba(${tone(0.8)},${(0.3 * now.light * now.light).toFixed(3)})`;
    for (const k of [0.46, 0.36, 0.26]) {
      g.beginPath();
      g.arc(0, 0, heart * k, 0, TURN);
      g.fill();
    }
  }

  // ---- Yüz ----

  private face(g: CanvasRenderingContext2D, R: number, tone: (white: number) => string): void {
    const { rows, cols, at } = (this.mask ??= this.small ? mask(24, 15) : mask(74, 33));
    const { now, clock, level, small } = this;
    const count = rows * cols;
    if (this.flat.length < count * 3) this.flat = new Float32Array(count * 3);
    const { flat, bins } = this;
    const H = R * 0.86;
    const lift = -0.17;
    const alive = now.eyes > 0.3 ? 1 : 0;
    const yaw = alive * (0.2 * Math.sin(clock * 0.43) + 0.3 * now.aside);
    const pitch = alive * (0.05 * Math.sin(clock * 0.6) - 0.1 * now.aside) + 0.2;
    const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
    const open = clamp(now.wave > 0.8 ? level * 1.25 : 0) * 0.085;
    /** Çene ağızla birlikte iner; yanaklar yarılmadan esner. */
    const jaw = (x: number, y: number) => (open && y > MOUTH ? open * clamp((y - MOUTH) / (0.02 + 1.3 * Math.max(0, Math.abs(x) - 0.12))) : 0);
    const place = (x: number, y: number, z: number): [number, number] => {
      const v = y + jaw(x, y);
      return [(x * cy + z * sy) * H, (v * cp + (z * cy - x * sy) * sp + lift) * H];
    };

    this.shine(g, 0, lift * H, H * 1.15, 0.08 + 0.17 * now.light);
    // Işık bakanın sol üstünden gelir; yüzey ondan döndükçe söner, kenarda yeniden parlar.
    for (const b of bins) b.length = 0;
    for (let i = 0; i < count; i++) {
      const o = i * 5;
      const [x, y, z] = [at[o]!, at[o + 1]!, at[o + 2]!];
      flat[i * 3] = (x * cy + z * sy) * H;
      flat[i * 3 + 1] = ((y + jaw(x, y)) * cp + (z * cy - x * sy) * sp + lift) * H;
      const [nx, ny] = [at[o + 3]!, at[o + 4]!];
      const long = Math.hypot(nx, ny, 1);
      const front = (cy - nx * sy) / long;
      const lit = (-0.42 * (nx * cy + sy) - 0.5 * ny + 0.76) / long;
      flat[i * 3 + 2] = front < 0 ? 0 : clamp(0.05 + 0.95 * Math.max(0, lit * 1.12) ** 2.2 + 0.6 * (1 - front) ** 4);
    }
    for (let r = 0; r < rows; r++) {
      if (now.broken > 0.5 && r % 5 > 2) continue;
      for (let c = 0; c < cols - 1; c++) {
        const i = r * cols + c;
        const b = (flat[i * 3 + 2]! + flat[i * 3 + 5]!) / 2;
        if (b > 0.04) bins[Math.min(4, Math.floor(b * 5.2))]!.push(i);
      }
    }
    bins.forEach((list, b) => {
      if (!list.length) return;
      g.strokeStyle = `rgba(${tone(b * 0.07)},${(BINS[b]! * now.light).toFixed(3)})`;
      g.lineWidth = Math.max(small ? 1 : 0.8, R * 0.0078);
      g.beginPath();
      let last = -2;
      for (const i of list) {
        if (i !== last + 1 || i % cols === 0) g.moveTo(flat[i * 3]!, flat[i * 3 + 1]!);
        g.lineTo(flat[i * 3 + 3]!, flat[i * 3 + 4]!);
        last = i;
      }
      g.stroke();
    });

    const on = (x: number, y: number) => place(x, y, depth(x, y) + 0.01);
    if (!small) {
      g.strokeStyle = `rgba(${tone(0.25)},${(0.5 * now.light).toFixed(3)})`;
      g.lineWidth = Math.max(1, R * 0.007);
      g.lineJoin = "round";
      g.beginPath();
      for (const seam of SEAMS) for (const s of [-1, 1]) seam.forEach(([x, y], i) => (i ? g.lineTo(...on(x * s, y)) : g.moveTo(...on(x * s, y))));
      g.stroke();
      // Boyun: aşağı doğru sönen birkaç çizgi
      for (let i = 0; i < 6; i++) {
        const y = 0.92 + i * 0.05;
        const w = 0.27 + 0.012 * i * i;
        g.strokeStyle = `rgba(${tone(0)},${(0.3 * (1 - i / 6) * now.light).toFixed(3)})`;
        g.beginPath();
        g.moveTo(...place(-w, y + 0.03, 0));
        g.quadraticCurveTo(...place(0, y + 0.13, 0.3), ...place(w, y + 0.03, 0));
        g.stroke();
      }
    }

    // Gözler: arada bir kırpılır
    const blink = alive && clock % 4.7 < 0.14 ? 0.15 : 1;
    const wide = now.eyes * blink;
    for (const s of [-1, 1]) {
      const [ex, ey] = on(s * EYE.x + 0.02 * now.aside, EYE.y);
      if (alive) this.shine(g, ex, ey, H * (0.17 + 0.05 * level), 0.75 * now.light * wide);
      const high = EYE.high * wide;
      g.fillStyle = `rgba(${tone(0.7)},${(0.25 + 0.75 * now.light * Math.min(1, wide)).toFixed(3)})`;
      g.beginPath();
      // Dış köşesi biraz yukarıda, badem biçimli
      const corner = (k: number) => on(s * (EYE.x + k * EYE.wide), EYE.y - k * 0.022);
      g.moveTo(...corner(-1));
      g.quadraticCurveTo(...on(s * EYE.x, EYE.y - high * 1.7), ...corner(1));
      g.quadraticCurveTo(...on(s * EYE.x, EYE.y + high * 1.5), ...corner(-1));
      g.fill();
    }

    // Ağız: kapalıyken ince çizgi, konuşurken ışıklı aralık
    const lip = 0.18 - open * 0.3;
    const left = place(-lip, MOUTH - 0.004, depth(lip, MOUTH));
    const right = place(lip, MOUTH - 0.004, depth(lip, MOUTH));
    const [mx, my] = place(0, MOUTH - 0.004, depth(0, MOUTH));
    g.beginPath();
    g.moveTo(...left);
    g.quadraticCurveTo(mx, my - open * 0.7 * H, ...right);
    g.quadraticCurveTo(mx, my + open * 2.1 * H, ...left);
    g.fillStyle = `rgba(${tone(0.1)},${(clamp(open * 14) * 0.55).toFixed(3)})`;
    g.fill();
    g.strokeStyle = `rgba(${tone(0.45)},${(0.75 * now.light).toFixed(3)})`;
    g.lineWidth = Math.max(1, R * 0.008);
    g.stroke();
  }

  // ---- İş yaparken dönen halkalar ----

  private rings(g: CanvasRenderingContext2D, R: number, tone: (white: number) => string): void {
    const { clock, now, small } = this;
    for (let i = 0; i < (small ? 2 : 3); i++) {
      const lean = [1.12, -1.02, 0.25][i]!;
      const roll = [0.42, -0.5, 0.1][i]!;
      const r = R * [0.97, 0.93, 0.99][i]! * (0.8 + 0.2 * now.rings);
      const from = clock * [1.7, -1.35, 1][i]!;
      g.save();
      g.rotate(roll);
      g.scale(1, Math.max(0.12, Math.abs(Math.cos(lean))));
      g.lineWidth = Math.max(1.2, R * 0.012);
      for (const [start, length, alpha] of [[0, 2.3, 0.95], [2.7, 1.2, 0.5], [4.4, 1.3, 0.75]] as const) {
        g.strokeStyle = `rgba(${tone(0.3)},${(alpha * now.rings).toFixed(3)})`;
        g.beginPath();
        g.arc(0, 0, r, from + start, from + start + length);
        g.stroke();
      }
      g.restore();
    }
  }
}
