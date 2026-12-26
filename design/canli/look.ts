import type { Face } from "./lids";

/** Uygulamadaki `Phase` adlarıyla aynıdır; hata ve uyku eklenmiştir. */
export type Mood = "off" | "lost" | "waiting" | "hearing" | "thinking" | "speaking" | "error" | "asleep";

/**
 * Bir hâlin görünüşü. Bütün değerler sayıdır: hâl değişince her biri yenisine süzülür, o yüzden hiçbir geçiş ayrıca
 * yazılmaz ve yarıda kesilen geçiş de yumuşak kalır.
 */
export interface Look extends Face {
  /** Başın eğilmesi (radyan), öne gelmesi (ölçeğe eklenir) ve kalkması (birim) */
  roll: number;
  near: number;
  rise: number;
  /** Gözbebeği: 1 olağan */
  pupil: number;
  /** Kırpma sıklığı ve kendiliğinden bakış kaymalarının büyüklüğü */
  blink: number;
  roam: number;
  /** Bakışın kendiliğinden döndüğü yer */
  gazeX: number;
  gazeY: number;
  /** Mahcubiyet: yere bakar, ara sıra kaçamak bakar, yanağı kızarır. */
  shy: number;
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
  /** Uykudaki soluk: göz ve ışıklar ağır ağır kabarıp iner. */
  breath: number;
  /** Modun göz hâline ne kadar uyar: film modunda uykulu göz, seslenince açılır. */
  bond: number;
}

const waiting: Look = {
  lid: 0, tilt: 0, smile: 0, brow: 0, roll: 0, near: 0, rise: 0, pupil: 1, blink: 1, roam: 1, gazeX: 0, gazeY: 0, shy: 0,
  spin: 0, comet: 0, glow: 0, line: 1, gather: 0, orbit: 0, push: 0, voice: 0, flow: 1, sky: 1, breath: 0, bond: 1,
};
const off: Look = { ...waiting, lid: 0.12, pupil: 0.92, blink: 0.8, roam: 0.6, line: 0.85, flow: 0.7, sky: 0.85 };

export const LOOKS: Record<Mood, Look> = {
  off,
  lost: off,
  waiting,
  hearing: { ...waiting, lid: -0.05, pupil: 1.13, blink: 0.4, roam: 0.22, glow: 0.45, line: 1.12, gather: 1, flow: 0.8, sky: 0.9, bond: 0.35 },
  thinking: { ...waiting, lid: 0.12, pupil: 0.86, blink: 0.9, roam: 0.6, gazeX: 24, gazeY: -13, spin: 1, comet: 1, glow: 0.2, orbit: 1, flow: 2.6, sky: 1.05, bond: 0.7 },
  speaking: { ...waiting, lid: 0.02, pupil: 1.02, blink: 1.1, roam: 0.45, glow: 0.3, push: 1, voice: 1, flow: 1.5, bond: 0.7 },
  // Kızgın değil mahcup: gözünü kaçırır, dış ucu düşük kapağın altından arada bir bakar.
  error: { ...waiting, lid: 0.2, tilt: 0.95, smile: 0.16, brow: 0.35, roll: 0.05, near: -0.025, rise: -6, pupil: 1.08, blink: 1.5, roam: 0.1, gazeX: -30, gazeY: 17, shy: 1, line: 0.92, flow: 0.45, sky: 0.7, bond: 0.4 },
  asleep: { ...waiting, lid: 1, smile: 0.4, brow: -0.25, near: -0.02, rise: 12, blink: 0, roam: 0, line: 0.62, flow: 0.22, sky: 0.42, breath: 1, bond: 0 },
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
