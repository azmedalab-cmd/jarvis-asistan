/**
 * Gece taşı: yüzen kürenin cilalı, koyu taşı. Logo taşa oyulmuştur; V'nin içindeki altın ışık oyukta akar, taşa sızar.
 * Tasarımı Görsel'indir (`design/kure/kure.ts`, 3 numara). Resim değildir: her pikselde yüzeyin yönü bulunur, ışık oradan
 * hesaplanır; bu yüzden küçükken de yuvarlak ve keskindir.
 *
 * Üç kat iş vardır, her biri yalnızca gerektiğinde yapılır: taşın kendisi boy başına bir kez (`carve`), oyuğun yeri taş
 * dönünce (`turn`), ışık her resimde (`shine`).
 */
export type Rgb = readonly [number, number, number];

export interface Light {
  /** Taşın döndüğü yön (radyan): yana ve yukarı; başın eğilmesi; oyuğun içeri çekilmesi (0-1) */
  yaw: number;
  pitch: number;
  roll: number;
  sink: number;
  /** Işığın V'de tuttuğu yer: -1 sol uç, 0 dip, 1 sağ uç; kıyısının yumuşaklığı */
  lo: number;
  hi: number;
  soft: number;
  /** V'deki ateşin, halkanın ve yayların parlaklığı */
  heat: number;
  ring: number;
  arc: number;
  /** Oyuklarda dolaşan ışığın gücü ve turdaki yeri (0-1): sağ kol, sağ yay, sol kol, sol yay */
  chase: number;
  turn: number;
  /** Çevredeki ışıma ve konuşurken ısınması */
  halo: number;
  warm: number;
  /** Taşın uyanıklığı: 0 uyuyor, 1 uyanık; belirmişliği: 0 yalnızca havadaki ışık, 1 bütün taş */
  life: number;
  born: number;
}

/** Taşın ve ışığın renkleri (doğrusal, 0-1) */
export interface Dress {
  /** V'nin ateşi: dipte, soğurken kıyısında; taşa sızan ışığı */
  fire: Rgb;
  ember: Rgb;
  leak: Rgb;
  /** Yaylar ve taşın kenarına vuran arka ışık */
  arc: Rgb;
  edge: Rgb;
  /** Taşın kendisi */
  body: Rgb;
  /** Çevresindeki ışıma: susarken, konuşurken */
  calm: Rgb;
  loud: Rgb;
}
/** Ekran renginden (0-255) doğrusal ışığa; `tone` bunun tersidir. */
const linear = (c: Rgb): Rgb => c.map((v) => (v / 255) ** 1.45) as unknown as Rgb;
const mixed = (a: Rgb, b: Rgb, k: number): Rgb => a.map((v, i) => v + (b[i]! - v) * k) as unknown as Rgb;
const VELMOR: Dress = {
  fire: [1, 0.52, 0.09], ember: [0.95, 0.24, 0.03], leak: [1, 0.31, 0.05], arc: [0.5, 0.34, 1], edge: [0.36, 0.17, 1], body: [0.1, 0.03, 0.36], calm: [0.35, 0.16, 1], loud: [1, 0.42, 0.08],
};
/** `own`: Ultron'un ya da reaktörün rengi, Velmor'da boş; `loud`: konuşurken aldığı renk · `mode`: açık modun ışığı, yayları ve ışımayı boyar */
export function dressOf(own?: Rgb, mode?: Rgb, loud?: Rgb): Dress {
  let dress = VELMOR;
  if (own) {
    const c = linear(own);
    const top = Math.max(...c, 0.01);
    const pure = c.map((v) => v / top) as unknown as Rgb;
    const deep = pure.map((v) => v * v) as unknown as Rgb;
    const steel: Rgb = [0.3, 0.33, 0.44];
    dress = {
      fire: mixed(pure, [1, 1, 1], 0.12), ember: deep.map((v) => v * 0.9) as unknown as Rgb, leak: mixed(deep, pure, 0.35), arc: mixed(steel, pure, 0.55).map((v) => v * 0.9) as unknown as Rgb,
      edge: mixed(steel, pure, 0.45), body: mixed([0.07, 0.08, 0.13], deep, 0.12), calm: mixed(deep, pure, 0.4), loud: loud ? linear(loud) : pure,
    };
  }
  if (!mode) return dress;
  const c = linear(mode);
  return { ...dress, arc: mixed(c, [1, 1, 1], 0.24), edge: mixed(dress.edge, c, 0.75), calm: c };
}

/** Küre, tuvalin bu kadarını kaplar; kalan pay ışıması ve gölgesi içindir. */
export const FILL = 60 / 76;

const { abs, asin, atan2, cos, exp, hypot, max, min, sin, sqrt } = Math;
const sq = (x: number) => x * x;
const step = (a: number, b: number, x: number) => {
  const k = min(1, max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
/** Doğrusal ışıktan ekrana: parlak yerler yanmaz, yumuşakça beyaza gider. */
const TONE = Uint8ClampedArray.from({ length: 2048 }, (_, i) => 255 * (1 - exp((-1.7 * i) / 512)) ** (1 / 1.45));
const tone = (c: number) => TONE[c <= 0 ? 0 : c >= 3.99 ? 2047 : (c * 512) | 0]!;

// ---- Oyuk ----

/** Yüzeyde bir birim, kürenin bu kadar açısıdır. */
const SPREAD = 1.12;
const DIP = -0.72;
const TIP = { x: 0.72, y: 0.7 };
const EYE = { y: 0.16, r: 0.15 };
const BOW = { y: -0.06, r: 0.8, low: -1.28, high: 0.42 };
const ARM = hypot(TIP.x, TIP.y - DIP);
const ROUND = 2 * (ARM + BOW.r * (BOW.high - BOW.low));
/** Turda V'nin kolunun payı; kalanı yayındır. */
const ARM_PART = (2 * ARM) / ROUND;

/** Oyukların haritası: dönen taşın önden görünen yüzü. Pahalı hesap burada bir kez yapılır, taş dönünce yalnızca okunur. */
const MAP = 176;
const DEEP = 11;
let map: Float32Array | undefined;
/** V'ye uzaklık, V'nin neresi, yaya uzaklık, yayın neresi (0 üst uç, 1 alt), halkaya uzaklık; ölçüler `public/isaret.svg` ile aynıdır (512 birim → 2). */
function emblem(u: number, v: number): readonly [number, number, number, number, number] {
  const x = abs(u);
  const k = min(1, max(0, (x * TIP.x + (v - DIP) * (TIP.y - DIP)) / sq(ARM)));
  const thick = 0.012 + 0.125 * (1 - k) * (1 - 0.15 * k);
  const a = atan2(v - BOW.y, x);
  const b = min(BOW.high, max(BOW.low, a));
  const bow = b === a ? abs(hypot(u, v - BOW.y) - BOW.r) : hypot(x - BOW.r * cos(b), v - BOW.y - BOW.r * sin(b));
  return [hypot(x - TIP.x * k, v - DIP - (TIP.y - DIP) * k) - thick, k, bow - 0.05, (BOW.high - b) / (BOW.high - BOW.low), abs(hypot(u, v - EYE.y) - EYE.r) - 0.062];
}
function chart(): Float32Array {
  if (map) return map;
  map = new Float32Array(MAP * MAP * DEEP);
  const nearest = (u: number, v: number) => {
    const [a, , b, , c] = emblem(u, v);
    return min(a, b, c);
  };
  for (let j = 0, i = 0; j < MAP; j++)
    for (let k = 0; k < MAP; k++, i += DEEP) {
      let x = (2 * k) / (MAP - 1) - 1;
      let y = 1 - (2 * j) / (MAP - 1);
      const r = hypot(x, y);
      if (r > 0.995) [x, y] = [(x * 0.995) / r, (y * 0.995) / r];
      const u = atan2(x, sqrt(max(0, 1 - x * x - y * y))) * SPREAD * cos(0.45 * y);
      const v = asin(y) * SPREAD;
      const parts = emblem(u, v);
      map.set(parts, i);
      const near = min(parts[0], parts[2], parts[4]);
      map[i + 5] = hypot(u, v - EYE.y);
      // Oyuğun kıyısı: ışığa bakan duvar parlar, öbürü karanlıkta kalır.
      map[i + 6] = ((-0.6 * (nearest(u + 0.02, v) - near) + 0.8 * (nearest(u, v + 0.02) - near)) / 0.02) * exp(-sq(near / 0.035));
      // Taşa sızan ışığın ve oyuğun dibinin payı
      map[i + 7] = exp(-max(0, parts[0]) * 10);
      map[i + 8] = exp(-max(0, parts[2]) * 11);
      map[i + 9] = exp(-max(0, parts[4]) * 9);
      map[i + 10] = step(0, -0.06, parts[0]);
    }
  return map;
}
/** V'nin dibinin ekrandaki yeri (kürenin yarıçapı 1, y aşağı): Pilot'un imleci buradan çıkar. */
export function dipOf({ yaw, pitch, roll }: Pick<Light, "yaw" | "pitch" | "roll">): { x: number; y: number } {
  const low = sin(DIP / SPREAD);
  const [x1, y2, z2] = [-low * sin(roll), low * cos(roll), cos(DIP / SPREAD)];
  const [y, z1] = [y2 * cos(pitch) + z2 * sin(pitch), z2 * cos(pitch) - y2 * sin(pitch)];
  return { x: x1 * cos(yaw) + z1 * sin(yaw), y: -y };
}

/** Dolaşan ışığın kuyruğu; `behind`: başından ne kadar geride (turun payı) */
const tail = (behind: number) => (behind > 0.95 ? step(0.95, 1, behind) : exp(-behind * 7.5));

// ---- Odadaki ışık: sol üstte geniş bir pencere, sağ altta eflatun bir arka ışık ----

/** Yansımada görünen geniş, yumuşak lamba: 0-1 */
function windowIn(x: number, y: number, z: number, soft: number): number {
  const w = -0.56 * x + 0.785 * y - 0.25 * z;
  if (w <= 0) return 0;
  const u = (0.814 * x + 0.581 * y) / 0.52;
  const v = (-0.145 * x + 0.2035 * y + 0.964 * z) / 0.27;
  const d = u ** 4 + v * v;
  return d > 4 ? 0 : step(1 + 2 * soft + 0.12, 1 - 2 * soft - 0.12, d) * (0.72 + 0.28 * step(0.8, -0.8, v));
}
/** Kameranın açık olduğunu gösteren mercek: taşın sağ üstüne gömülüdür, taş dönse de yerinde kalır. */
const LENS = { x: 0.69, y: 0.5, z: sqrt(1 - 0.69 * 0.69 - 0.25), hole: 0.135, rim: 0.2 };

/** Bir pikselin değişmeyen yanı ve oyuğa göre yeri. Bir kez açılır; tek tek nesne olsa her resimde bellek ayrılırdı. */
const FIXED = 14;
const PLACE = 12;
const read = new Float32Array(DEEP);

export class Stone {
  /** Çizilen pikseller: sıra numarası ve `FIXED` değer */
  private spots = new Int32Array(0);
  private fixed = new Float32Array(0);
  private place = new Float32Array(0);
  private size = 0;
  private faced = "";

  /** `size`×`size` piksele çizer (`ImageData.data`); arkası saydamdır. `voice`: son seslerin düzeyi, V'de yukarı yürür · `waves`: taşın yüzünde yayılan halkalar, yer ve güç */
  draw(data: Uint8ClampedArray, size: number, light: Light, dress: Dress, voice: ArrayLike<number> = [], waves: readonly (readonly [at: number, power: number])[] = [], camera = false): void {
    if (size !== this.size) this.carve(size);
    const facing = [light.yaw, light.pitch, light.roll, light.sink].map((v) => v.toFixed(3)).join();
    if (facing !== this.faced) this.turn(light);
    this.faced = facing;
    data.fill(0);
    this.shine(data, light, dress, voice, waves, camera);
  }

  /** Taşın kendisi: gövdesi, cilası, gölgesi, ışımasının biçimi. */
  private carve(size: number): void {
    this.size = size;
    this.faced = "";
    const half = size / 2;
    const px = 1 / (half * FILL);
    const soft = 0.015 + 3 * px;
    const spots: number[] = [];
    const out: number[] = [];
    for (let i = 0; i < size * size; i++) {
      const x0 = ((i % size) + 0.5 - half) * px;
      const y0 = (half - ((i / size) | 0) - 0.5) * px;
      const r = hypot(x0, y0);
      if (r >= 1.27) continue;
      const cover = min(1, max(0, (1 - r) / px + 0.5));
      // Açık zeminde gölgesiyle, koyu zeminde ışımasıyla ayrılır; tuvalin kenarına varmadan biter.
      const end = step(1.25, 1.02, r) * (1 - cover);
      const fit = r > 0.999 ? 0.999 / r : 1;
      const [x, y, z] = [x0 * fit, y0 * fit, sqrt(1 - sq(min(r, 0.999)))];
      const key = max(0, -0.5 * x + 0.68 * y + 0.536 * z);
      const edge = (1 - z) ** 2.5;
      // Cilanın üstündeki yansıma: pencere, tavandan gelen soluk ışık, arka ışık
      const f = 0.045 + 0.955 * (1 - z) ** 4;
      const [rx, ry, rz] = [2 * z * x, 2 * z * y, 2 * z * z - 1];
      const glass = cover ? windowIn(rx, ry, rz, soft) * (0.75 + f) : 0;
      const sky = f * (0.1 + 0.35 * max(0, ry));
      const back = f * 1.5 * max(0, 0.62 * rx - 0.6 * ry - 0.5 * rz) ** 3;
      const lens = sqrt(max(0, 2 - 2 * (x * LENS.x + y * LENS.y + z * LENS.z)));
      spots.push(i);
      out.push(
        x, y, z, cover, end && exp(-(r - 1) * 11) * end, 0.34 * step(1.24, 0.9, hypot(x0 * 1.02, y0 + 0.07)) * end,
        0.04 + 0.16 * key + 0.3 * key * key, edge * (0.25 + 1.6 * max(0, 0.62 * x - 0.66 * y)),
        glass + 0.5 * sky + 0.62 * back, glass * 0.97 + 0.4 * sky + 0.42 * back, glass * 1.05 + sky + back,
        step(LENS.hole + px, LENS.hole - px, lens), step(LENS.rim + px, LENS.rim - px, lens), exp(-max(0, lens - LENS.hole) * 9),
      );
    }
    this.spots = Int32Array.from(spots);
    this.fixed = Float32Array.from(out);
    this.place = new Float32Array(spots.length * PLACE);
  }

  /** Oyuğun yeri: taş dönünce logo yüzeyde kayar, kıyıya gelince basıklaşır. */
  private turn({ yaw, pitch, roll, sink }: Light): void {
    const { fixed, place } = this;
    const from = chart();
    const [cx, sx, cy, sy, cr, sr] = [cos(yaw), sin(yaw), cos(pitch), sin(pitch), cos(roll), sin(roll)];
    const near = ((1 + 0.12 * sink) * (MAP - 1)) / 2;
    const mid = (MAP - 1) / 2;
    const last = MAP - 1.001;
    const thin = (0.75 * SPREAD) / ((this.size / 2) * FILL);
    for (let f = 0, p = 0; f < fixed.length; f += FIXED, p += PLACE) {
      place[p] = 0;
      place[p + 3] = 2;
      if (!fixed[f + 3]) continue;
      const x = fixed[f]!;
      const y = fixed[f + 1]!;
      const z = fixed[f + 2]!;
      const xa = x * cx - z * sx;
      const za = x * sx + z * cx;
      const ya = y * cy - za * sy;
      const zb = za * cy + y * sy;
      if (zb <= 0.12) continue;
      const xb = (xa * cr + ya * sr) * near;
      const mx = min(last, max(0, mid + xb));
      const my = min(last, max(0, mid - (ya * cr - xa * sr) * near));
      const ix = mx | 0;
      const iy = my | 0;
      const kx = mx - ix;
      const ky = my - iy;
      const a = (iy * MAP + ix) * DEEP;
      const c = a + MAP * DEEP;
      const wb = kx * (1 - ky);
      const wa = 1 - ky - wb;
      const wd = kx * ky;
      const wc = ky - wd;
      for (let n = 0; n < DEEP; n++) read[n] = from[a + n]! * wa + from[a + DEEP + n]! * wb + from[c + n]! * wc + from[c + DEEP + n]! * wd;
      const fade = step(0.12, 0.35, zb);
      const pz = thin / max(0.3, z);
      const side = xb < 0 ? -1 : 1;
      place[p] = fade;
      place[p + 1] = side * read[1]!;
      // Üst ucu 0'dır; işareti kaybolmasın.
      place[p + 2] = side * max(1e-4, read[3]!);
      place[p + 3] = read[5]!;
      place[p + 4] = step(pz, -pz, read[0]!) * fade;
      place[p + 5] = step(pz, -pz, read[2]!) * fade;
      place[p + 6] = step(pz, -pz, read[4]!) * fade;
      place[p + 7] = read[7]! * fade;
      place[p + 8] = read[8]! * fade;
      place[p + 9] = read[9]! * fade;
      place[p + 10] = read[6]! * fade;
      place[p + 11] = read[10]!;
    }
  }

  /** Işık: bir resimde değişen her şey burada, piksel piksel toplanır. */
  private shine(data: Uint8ClampedArray, l: Light, { fire, ember, leak, arc, edge, body, calm, loud }: Dress, voice: ArrayLike<number>, waves: readonly (readonly [number, number])[], camera: boolean): void {
    const { spots, fixed, place } = this;
    const alive = 0.35 + 0.65 * l.life;
    const [hr, hg, hb] = mixed(calm, loud, min(1, l.warm));
    const steps = voice.length - 1;
    const heard = (k: number) => {
      const at = min(steps - 0.001, k * steps);
      const i = at | 0;
      return voice[i]! + (voice[i + 1]! - voice[i]!) * (at - i);
    };
    // Belirirken taş, oyuğun çevresinden kenara doğru katılaşır.
    const front = l.born * 1.62 - 0.12;
    for (let n = 0, f = 0, p = 0; n < spots.length; n++, f += FIXED, p += PLACE) {
      const cover = fixed[f + 3]!;
      const halo = fixed[f + 4]! * l.halo;
      let alpha = cover;
      let r = 0;
      let g = 0;
      let b = 0;
      if (cover > 0) {
        const fade = place[p]!;
        const rho = place[p + 3]!;
        // Gövde ve kenarı
        const dark = fixed[f + 6]!;
        const rim = fixed[f + 7]! * alive;
        r = dark * body[0] + rim * edge[0];
        g = dark * body[1] + rim * edge[1];
        b = dark * body[2] + rim * edge[2];
        let solid = 1;
        if (l.born < 1) {
          solid = step(front + 0.16, front - 0.16, min(rho, 1.45));
          const seam = l.born > 0 ? exp(-sq((min(rho, 1.45) - front) / 0.1)) * 0.9 : 0;
          r = r * solid + seam * leak[0];
          g = g * solid + seam * leak[1];
          b = b * solid + seam * leak[2];
        }
        if (fade > 0) {
          const wall = place[p + 10]! * solid;
          if (wall < 0) {
            r -= 0.35 * wall * 0.6;
            g -= 0.35 * wall * 0.45;
            b -= 0.35 * wall;
          } else if (wall > 0) {
            const k = 1 - 0.5 * wall;
            r *= k;
            g *= k;
            b *= k;
          }
          const path = place[p + 1]!;
          const along = abs(path);
          const bow = place[p + 2]!;
          // V'nin ateşi: tuttuğu yerin iki kıyısı yumuşaktır, soğuyan kıyı kora döner.
          const full = step(l.hi + l.soft, l.hi - l.soft, path) * step(l.lo - l.soft, l.lo + l.soft, path);
          let heat = l.heat * full;
          if (steps > 0 && heat > 0) heat *= 1 + 0.75 * heard(along);
          let lit = l.arc;
          if (l.chase > 0) {
            // Dolaşan ışık: başı yuvarlak, kuyruğu yumuşak
            const right = path >= 0;
            const onArm = (l.turn + 3 - (right ? 0 : 0.5) - (along * ARM_PART) / 2) % 1;
            const onBow = (l.turn + 3 - (bow > 0 ? 0 : 0.5) - (ARM_PART + abs(bow) * (1 - ARM_PART)) / 2) % 1;
            heat = max(heat, 1.35 * l.chase * tail(onArm));
            lit = max(lit, 1.5 * l.chase * tail(onBow));
          }
          // Taşa sızan ışık
          const spill = 0.5 * heat * place[p + 7]!;
          const round = 0.32 * l.ring * place[p + 9]!;
          const cool = 0.5 * lit * place[p + 8]!;
          r += (spill + round) * leak[0] + cool * arc[0] * 0.6;
          g += (spill + round * 1.3) * leak[1] + cool * arc[1] * 0.35;
          b += (spill + round * 2) * leak[2] + cool * arc[2];
          for (const [at, power] of waves) {
            const w = (rho - at) / (0.045 + 0.02 * at);
            if (w > 3 || w < -3) continue;
            const e = 0.5 * power * exp(-w * w) * solid;
            r += e * loud[0];
            g += e * loud[1];
            b += e * loud[2];
          }
          const onBow = place[p + 5]!;
          if (onBow > 0) {
            const k = onBow * (0.1 * solid + 0.95 * lit);
            r = r * (1 - onBow) + k * arc[0];
            g = g * (1 - onBow) + k * arc[1];
            b = b * (1 - onBow) + k * arc[2];
          }
          const onV = place[p + 4]!;
          if (onV > 0) {
            const core = place[p + 11]!;
            const hot = min(1, heat * 1.15);
            const empty = 0.1 * max(0, 1 - heat) * solid;
            const k = heat * (0.8 + 0.6 * core);
            r = r * (1 - onV) + onV * (empty * arc[0] + k * (ember[0] + (fire[0] - ember[0]) * hot));
            g = g * (1 - onV) + onV * (empty * arc[1] + k * (ember[1] + (fire[1] - ember[1]) * hot + 0.09 * core * hot));
            b = b * (1 - onV) + onV * (empty * arc[2] + k * (ember[2] + (fire[2] - ember[2]) * hot + 0.09 * core * hot));
          }
          const onRing = place[p + 6]!;
          if (onRing > 0) {
            const empty = 0.1 * max(0, 1 - l.ring) * solid;
            const k = l.ring * 1.15;
            r = r * (1 - onRing) + onRing * (empty * arc[0] + k * fire[0]);
            g = g * (1 - onRing) + onRing * (empty * arc[1] + k * fire[1] * 1.04);
            b = b * (1 - onRing) + onRing * (empty * arc[2] + k * fire[2] * 1.1);
          }
        }
        // Cila en üsttedir.
        const gloss = (0.5 + 0.3 * alive) * solid;
        r += gloss * fixed[f + 8]!;
        g += gloss * fixed[f + 9]!;
        b += gloss * fixed[f + 10]!;
        if (camera) {
          const socket = 0.7 * fixed[f + 12]! * solid;
          const eye = fixed[f + 11]!;
          const near = 0.5 * fixed[f + 13]! * solid;
          r = (r + near * 0.6) * (1 - socket) + eye * 1.9;
          g = (g + near * 0.5) * (1 - socket) + eye * 1.75;
          b = (b + near) * (1 - socket) + eye * 2.3;
        }
        // Taş yokken havada yalnızca ışık durur.
        if (solid < 1) alpha = cover * (solid + (1 - solid) * min(1, 1.6 * max(r, g, b)));
        r *= cover;
        g *= cover;
        b *= cover;
      }
      if (cover < 1) alpha = min(1, alpha + halo + fixed[f + 5]! * l.born);
      if (alpha <= 0.002) continue;
      const i = spots[n]! * 4;
      const fit = 1 / alpha;
      data[i] = tone((r + halo * hr) * fit);
      data[i + 1] = tone((g + halo * hg) * fit);
      data[i + 2] = tone((b + halo * hb) * fit);
      data[i + 3] = 255 * alpha;
    }
  }
}
