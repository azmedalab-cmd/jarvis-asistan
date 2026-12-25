import { clamp } from "./look";

export type Rgb = readonly [number, number, number];

/** Bir modun sahneye etkisi. Değerleri uygulama verir (`design/tasarim.md`, "Mod açıkken"); burada mod adı ya da rengi yoktur. */
export interface Theme {
  /** Işığın rengi, 0-255 */
  light: Rgb;
  /** Işığın gücü: açık renkler aynı koyulukta görünsün diye kısılır. */
  power: number;
  /** Gözün hâli: kapağın duruşu (0 açık) ve gözbebeği (1 olağan) */
  lid: number;
  pupil: number;
  /** Tozların ışıması; verilmezse ışığın rengi */
  dust?: Rgb;
}

/** Mod açık değilken: Velmor'un moru */
export const PLAIN: Theme = { light: [128, 48, 255], dust: [139, 92, 246], power: 1, lid: 0, pupil: 1 };

const same = (a: Theme, b: Theme) => a === b || (a.power === b.power && a.lid === b.lid && a.pupil === b.pupil && a.light.every((x, i) => x === b.light[i]));

/** Bir renkten öbürüne geçiş. Süren geçiş yarıda kesilmez; o sırada istenen renk ardından gelir. */
export class Tint {
  from: Theme;
  to: Theme;
  /** Geçişin saniyesi */
  at = Infinity;
  private next?: Theme | undefined;

  constructor(first: Theme, private time: number) {
    this.from = this.to = first;
  }
  get busy(): boolean {
    return this.at < this.time;
  }
  /** Görünmüyorken: geçişsiz */
  jump(theme: Theme): void {
    this.from = this.to = theme;
    this.at = Infinity;
    this.next = undefined;
  }
  /** Yeni geçiş başladıysa `true` */
  set(theme: Theme): boolean {
    if (this.busy) {
      this.next = theme;
      return false;
    }
    if (same(theme, this.to)) return false;
    this.from = this.to;
    this.to = theme;
    this.at = 0;
    return true;
  }
  /** Sıradaki renge geçiş başladıysa `true` */
  step(dt: number): boolean {
    if (!this.busy) return false;
    this.at += dt;
    if (this.busy || !this.next) return false;
    const next = this.next;
    this.next = undefined;
    return this.set(next);
  }
  /** Geçişin `start` ile `end` saniyeleri arasındaki payı, 0-1 */
  part(start: number, end: number): number {
    return clamp((this.at - start) / (end - start));
  }
}
export const unit = (c: Rgb): [number, number, number] => [c[0] / 255, c[1] / 255, c[2] / 255];
