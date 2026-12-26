import { clamp, mix, smooth } from "./look";
import { ROWS, type Paint, type Thread } from "./thread";

/** İpliklerin ve tozların göz ile işaret dışında aldığı biçimler. Birim gözle aynıdır: (0, 0) gözbebeğinin ortası. */

/** Buhar: yemek modunda gözün altından yükselip savrulan üç iplik. Yeri, dalgasının başlangıcı, savrulduğu yön, gecikmesi (sn) */
export const STEAM = [[-196, 0.4, -1, 0.1], [38, 2.7, 1, 0], [262, 4.5, 1, 0.24]] as const;
const FROM = 226;
const HIGH = 690;

/** `t` saniye önce yükselmeye başlayan buhar: önce ucu çıkar, sonra dibi kopar ve ardından gelir. */
export function steam(which: number, t: number, out: Thread): void {
  const [x, phase, hand, late] = STEAM[which]!;
  const age = t - late;
  const head = 1 - (1 - clamp(age / 2)) ** 1.8;
  const tail = smooth((age - 0.5) / 1.9);
  // Kısayken incedir; uzadıkça yayılır.
  const full = smooth((head - tail) / 0.42);
  for (let i = 0; i < ROWS; i++) {
    const k = i / (ROWS - 1);
    const up = mix(tail, head, k);
    const y = FROM - HIGH * up;
    out.x[i] = x + hand * ((12 + 92 * up) * Math.sin(y * 0.0115 + phase + t * 1.5) + 60 * up * up);
    out.y[i] = y;
    out.w[i] = (12 + 46 * up) * full * Math.sin(Math.PI * k) ** 0.8;
  }
}

/** Projektör ışığı: film modunda gözbebeğinden başlığa düşen koni. Yarı eni, gözbebeğinden `y` kadar aşağıda */
const LENS = { top: 4, high: 380, from: 20, to: 300 } as const;
export const beamAt = (y: number): number => (y < LENS.top || y > LENS.top + LENS.high ? 0 : mix(LENS.from, LENS.to, (y - LENS.top) / LENS.high));
export function beam(out: Thread): void {
  for (let i = 0; i < ROWS; i++) {
    out.x[i] = 0;
    out.y[i] = LENS.top + (LENS.high * i) / (ROWS - 1);
    out.w[i] = beamAt(out.y[i]!);
  }
}
/** Işık mercekte en güçlü, dibe varırken sönüktür. */
export const beamPaint: Paint = (_x, y, out) => {
  const k = (y - LENS.top) / LENS.high;
  out.fill(1);
  out[3] = smooth(k * 9) * (1 - k) ** 1.2;
};

/**
 * Atılan iplik: gözbebeğindeki halkadan (`from`) ekranın kenarının dışına. `loft`: havada kabarması, 0 gergin; `pluck`:
 * çekilince titremesi
 */
export function cast(out: Thread, from: readonly [number, number], end: readonly [number, number], loft: number, pluck: number, time: number): void {
  const [x0, y0] = from;
  const [x3, y3] = end;
  const [x1, x2] = [mix(x0, x3, 0.3), mix(x0, x3, 0.72)];
  const [y1, y2] = [mix(y0, y3, 0.3) + 16 - 190 * loft, mix(y0, y3, 0.72) + 12 - 130 * loft];
  for (let i = 0; i < ROWS; i++) {
    const k = i / (ROWS - 1);
    const q = 1 - k;
    const [a, b, c, d] = [q * q * q, 3 * q * q * k, 3 * q * k * k, k * k * k];
    out.x[i] = a * x0 + b * x1 + c * x2 + d * x3;
    out.y[i] = a * y0 + b * y1 + c * y2 + d * y3 + pluck * 10 * Math.sin(Math.PI * k) * Math.sin(k * 11 - time * 46);
    out.w[i] = 1.9;
  }
}
/** İplik halkada altındır, uzaklaştıkça Velmor'un moru */
export const castPaint: Paint = (x, y, out) => {
  const k = smooth((Math.hypot(x, y) - 50) / 90);
  out[0] = mix(0.97, 0.725, k);
  out[1] = mix(0.79, 0.643, k);
  out[2] = mix(0.42, 0.98, k);
  out[3] = 1;
};

/** Ekranın kenarları (birim) */
export interface Room {
  left: number;
  right: number;
  top: number;
  bottom: number;
}
/** Dizilen tozun yeri: çizgisinin başı, yarı boyu ve yönü (radyan), parlaklığı, kalınlığı */
export interface Place {
  x: number;
  y: number;
  long: number;
  turn: number;
  bright: number;
  size: number;
  /** Yerine geçme sırası (0-1) ve çizgiye dönüştüğü yer (`scan` buraya varınca uzar) */
  late: number;
  when: number;
}
/** Tozların dizildiği biçim. `tau`: yerine geçme süresi; büyüdükçe süzülerek gelir. `alone`: dizilmeyen tozlar söner. */
export interface Form {
  tau: number;
  alone?: boolean;
  places(room: Room, count: number, random: () => number): Place[];
}
/** Listeden eşit aralıkla en çok `count` tane */
const thin = <T>(all: T[], count: number) => (all.length <= count ? all : all.filter((_, i) => Math.floor((i * count) / all.length) !== Math.floor(((i - 1) * count) / all.length)));

/** Kod satırları: girintili, sözcükleri farklı boyda. Geniş ekranda gözün iki yanında, dar ekranda üstünde; göz ve yazı açıkta kalır. */
export const CODE: Form = {
  tau: 0.085,
  alone: true,
  places({ left, right, top, bottom }, count, random) {
    const [LINE, GAP, ROOM] = [44, 15, 455];
    const roomy = right - ROOM > 170;
    const panels: [number, number][] = roomy ? [[Math.max(left + 44, -1050), -ROOM], [ROOM, Math.min(right - 44, 1050)]] : [[left + 40, right - 40]];
    const words: Place[] = [];
    for (let y = top + 78, n = 0; y < (roomy ? bottom - 70 : -240); y += LINE, n++) {
      for (const [i, [from, to]] of panels.entries()) {
        // Yedi satırda bir boşluk, girinti blok blok açılıp kapanır.
        if ((n + i * 3) % 7 === 6) continue;
        let x = from + 30 * [0, 1, 2, 2, 1, 1][(n + i * 2) % 6]!;
        for (const end = mix(from, to, 0.5 + 0.5 * random()); x < end; ) {
          const long = Math.min(9 + random() * random() * 46, (to - x) / 2);
          if (long < 7) break;
          words.push({ x, y, long, turn: 0, bright: 0.34 + 0.42 * random() ** 2, size: 1.7, late: Math.hypot(x, y) / 1000, when: x });
          x += long * 2 + GAP;
        }
      }
    }
    return thin(words, count);
  },
};

/** Tavus kuşunun yelpazesi: gururlanınca gözün arkasında açılır. Her tüy iki çizgi ve ucunda bir ışıktır. */
export const FAN: Form = {
  tau: 0.1,
  places({ right, top }, count) {
    const feathers = Math.min(27, Math.floor((count * 0.6) / 3)) | 1;
    const root = 150;
    const [wide, high] = [Math.min(right - 26, 760), Math.min(root - top - 30, 620)];
    return Array.from({ length: feathers }, (_, i) => {
      const at = i / (feathers - 1);
      const a = mix(0.13, Math.PI - 0.13, at);
      const far = 1 / Math.hypot(Math.cos(a) / wide, Math.sin(a) / high);
      const [dx, dy] = [-Math.cos(a), -Math.sin(a)];
      const place = (k: number, long: number, bright: number, size: number): Place => ({
        x: dx * far * k, y: root + dy * far * k, long, turn: Math.atan2(dy, dx), bright, size, late: Math.abs(at - 0.5) * 1.5, when: dx * far,
      });
      // Tüy gözün arkasından çıkar: kıvrıma değen çizgi dışarı kayar ve kısalır, yer kalmadıysa çizilmez.
      const line = (from: number, to: number, bright: number, size: number) => {
        while (from < to && Math.hypot((dx * far * from - 40) / 446, (root + dy * far * from) / 206) < 1) from += 0.01;
        return (to - from) * far > 14 ? [place(from, ((to - from) * far) / 2, bright, size)] : [];
      };
      return [...line(0.72, 0.78, 0.42, 1.5), ...line(0.84, 0.94, 0.6, 1.8), place(1, 0, 1, 3.4)];
    }).flat();
  },
};

/** Uykuda görülen düşler, 100x100'lük kutuda: ay, kâğıt uçak, kahve, koyun, roket */
const DREAMS = [
  "M60 8A43 43 0 1 0 92 66A35 35 0 1 1 60 8Z",
  "M4 48L96 8L64 92L46 58ZM96 8L46 58L42 84L56 74",
  "M16 42H70V68A16 16 0 0 1 54 84H32A16 16 0 0 1 16 68ZM70 50H78A9 9 0 0 1 78 70H70M32 32Q24 22 32 12M52 32Q44 22 52 12",
  "M66 60A13 13 0 0 1 42 65A13 13 0 0 1 18 58A13 13 0 0 1 14 34A14 14 0 0 1 36 21A15 15 0 0 1 62 24M62 24Q74 18 84 26Q96 38 90 52Q82 62 72 54Q62 42 62 24M68 28Q58 30 54 40M80 38L81 40M26 66V84M36 68V84M50 68V84M60 66V84",
  "M50 4Q72 26 70 58H30Q28 26 50 4ZM50 28A7 7 0 1 0 50 42A7 7 0 1 0 50 28ZM30 46L16 64V76L30 66M70 46L84 64V76L70 66M42 68L50 92L58 68",
];
const drawing = (d: string): Form => ({
  tau: 0.42,
  places({ right, top }, count, random) {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", d);
    const all = path.getTotalLength();
    const roomy = right > 700;
    const side = random() < 0.5 ? -1 : 1;
    // Gözün yanında, dar ekranda üstünde
    const [cx, cy, scale] = roomy ? [side * Math.min(right - 170, 640), -70, 2.5] : [0, Math.max(top + 150, -380), 2];
    const step = Math.max(6.4, all / Math.min(58, count * 0.6));
    const out: Place[] = [];
    for (let at = 0; at < all - step * 0.4; at += step) {
      const [a, b] = [path.getPointAtLength(at), path.getPointAtLength(at + step * 0.66)];
      const far = Math.hypot(b.x - a.x, b.y - a.y);
      // Çizginin bir parçadan öbürüne atladığı yer boş kalır.
      if (far > step) continue;
      out.push({ x: cx + (a.x - 50) * scale, y: cy + (a.y - 50) * scale, long: (far * scale) / 2, turn: Math.atan2(b.y - a.y, b.x - a.x), bright: 0.8, size: 1.5, late: (at / all) * 0.8, when: (at / all) * 1000 });
    }
    return out;
  },
});
export const DREAMING = DREAMS.map(drawing);
