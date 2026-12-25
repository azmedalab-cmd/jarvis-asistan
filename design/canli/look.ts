/** Uygulamadaki `Phase` adlarıyla aynıdır; hata eklenmiştir. */
export type Mood = "off" | "lost" | "waiting" | "hearing" | "thinking" | "speaking" | "error";

/**
 * Bir hâlin görünüşü. Bütün değerler sayıdır: hâl değişince her biri yenisine süzülür, o yüzden hiçbir geçiş ayrıca
 * yazılmaz ve yarıda kesilen geçiş de yumuşak kalır.
 */
export interface Look {
  /** Kapağın duruşu: 0 açık, 1 kapalı, eksi biraz daha açık */
  lid: number;
  /** Gözbebeği: 1 olağan */
  pupil: number;
  /** Kırpma sıklığı ve kendiliğinden bakış kaymalarının büyüklüğü */
  blink: number;
  roam: number;
  /** Bakışın kendiliğinden döndüğü yer */
  gazeX: number;
  gazeY: number;
  /** İrisin dönüşü (radyan/sn) ve çevresinde dolanan ışık */
  spin: number;
  comet: number;
  /** İrisin ve kapak çizgilerinin parlaklığı */
  glow: number;
  line: number;
  /** Tozlar: göze toplanma, çevresinde dolanma, sesle itilme */
  gather: number;
  orbit: number;
  push: number;
  /** Gözbebeğindeki ses halkası */
  voice: number;
  /** Kutup ışığının hızı ve gücü */
  flow: number;
  sky: number;
  red: number;
  /** Modun göz hâline ne kadar uyar: film modunda uykulu göz, seslenince açılır. */
  bond: number;
}

const waiting: Look = { lid: 0, pupil: 1, blink: 1, roam: 1, gazeX: 0, gazeY: 0, spin: 0, comet: 0, glow: 0, line: 1, gather: 0, orbit: 0, push: 0, voice: 0, flow: 1, sky: 1, red: 0, bond: 1 };
const off: Look = { ...waiting, lid: 0.12, pupil: 0.92, blink: 0.8, roam: 0.6, line: 0.85, flow: 0.7, sky: 0.85 };

export const LOOKS: Record<Mood, Look> = {
  off,
  lost: off,
  waiting,
  hearing: { ...waiting, lid: -0.05, pupil: 1.2, blink: 0.4, roam: 0.22, glow: 0.45, line: 1.12, gather: 1, flow: 0.8, sky: 0.9, bond: 0.35 },
  thinking: { ...waiting, lid: 0.12, pupil: 0.84, blink: 0.9, roam: 0.6, gazeX: 24, gazeY: -13, spin: 1, comet: 1, glow: 0.2, orbit: 1, flow: 2.6, sky: 1.05, bond: 0.7 },
  speaking: { ...waiting, lid: 0.02, pupil: 1.03, blink: 1.1, roam: 0.45, glow: 0.3, push: 1, voice: 1, flow: 1.5, bond: 0.7 },
  error: { ...waiting, lid: 0.3, pupil: 0.76, blink: 0.5, roam: 0.15, gazeY: 7, line: 0.95, flow: 0.4, sky: 0.6, red: 1, bond: 0.4 },
};

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (x: number) => ((x = clamp(x)), x * x * (3 - 2 * x));
/** Kare süresinden bağımsız yaklaşma payı; `tau` saniye */
export const reach = (dt: number, tau: number) => 1 - Math.exp(-dt / tau);

/** Her değeri hedefine yaklaştırır; hepsi yerine oturduysa `true`. */
export function ease(now: Look, to: Look, k: number): boolean {
  let rested = true;
  for (const key of Object.keys(now) as (keyof Look)[]) {
    const d = to[key] - now[key];
    if (Math.abs(d) < 0.002) now[key] = to[key];
    else {
      now[key] += d * k;
      rested = false;
    }
  }
  return rested;
}
