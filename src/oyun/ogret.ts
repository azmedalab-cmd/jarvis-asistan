import { durus, isikliEl, isikliKisi, KULLANICI, yerlestir, type Durus, type ElBicimi } from "../camera/isikli-el";
import { mix } from "./kit";
import { sprite } from "./resim";

/**
 * Ne yapılacağını gösteren canlı çizimler: kullanıcı yazılı yönergeyle değil, görerek öğreniyor. Her çizim 480 × 270'lik
 * bir alana, `t` saniyesine göre yapılır ve kendi kendini yineler.
 */
export const DEMO = { w: 480, h: 270 };

export type Shape = Durus;

/** Çizimlerdeki el boyu avucu kısa bir ele göredir; ışıklı elin parmakları gerçek el gibi uzundur. */
const PALM = 0.66;
/** Hazır resim: elin boyu ve bileğin yeri (piksel) */
const SHEET = { w: 420, h: 490, size: 150, x: 212, y: 395 };

/** Işıklı el. (x, y) işaret parmağının ucudur; `size` bilekten parmak köküne uzunluk */
export function hand(g: CanvasRenderingContext2D, x: number, y: number, size: number, shape: Shape, turn = 0, look: ElBicimi = KULLANICI): void {
  const image = sprite(`el-${shape}-${look.uc}`, SHEET.w, SHEET.h, (p) => isikliEl(p, yerlestir(durus(shape), SHEET.x, SHEET.y, SHEET.size), { bicim: look }));
  const long = size * PALM;
  const k = long / SHEET.size;
  const tip = durus(shape)[8]!;
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.translate(-tip.x * long, -tip.y * long);
  g.drawImage(image, -SHEET.x * k, -SHEET.y * k, SHEET.w * k, SHEET.h * k);
  g.restore();
}

/** Aynı el, bu kez (x, y) bileğidir: şekil değişince el yerinden oynamaz. */
export function handAt(g: CanvasRenderingContext2D, x: number, y: number, size: number, shape: Shape, look?: ElBicimi): void {
  const tip = durus(shape)[8]!;
  hand(g, x + tip.x * size * PALM, y + tip.y * size * PALM, size, shape, 0, look);
}

/** Yarım gövdeli oyuncu: başı ve omuzları. `down` 0 dik, 1 eğilmiş */
export const person = (g: CanvasRenderingContext2D, x: number, y: number, down: number, lean = 0): void => isikliKisi(g, x, y, down, lean);

/** 0-1 arasında yumuşak gidiş */
export const ease = (k: number): number => {
  const x = Math.max(0, Math.min(1, k));
  return x * x * (3 - 2 * x);
};
/** `t` anında `from`dan `to`ya, `start` saniyesinde başlayıp `long` saniye süren gidiş */
export const go = (t: number, start: number, long: number, from: number, to: number): number => mix(from, to, ease((t - start) / long));
