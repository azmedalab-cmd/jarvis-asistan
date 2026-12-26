import type { Form } from "./forms";
import { clamp, mix, smooth, type Look } from "./look";

/** Yüzün kolları dışında bir hareketin oynatabildikleri */
export interface Extra {
  /** Bakışın tutulması (0-1) ve tutulduğu yer (birim) */
  see: number;
  seeX: number;
  seeY: number;
  /** Işıkların dıştan göze doğru kararması */
  dark: number;
  /** Tozların bir biçime dizilmesi (`Act.form`, 0-1) ve biçimin çizildiği yer (`Place.when`) */
  order: number;
  scan: number;
  /** Buharın yükselmesi: iplikler ve tozlar */
  steam: number;
  /** Gözbebeğinden başlığa düşen projektör ışığı */
  beam: number;
  /** Bütün gözün yana kayması (birim) ve esnemesi: artı uzar, eksi çömelir */
  sway: number;
  squash: number;
  /** Çizgilerin üstünden geçen parıltı: 0-1 arası soldan sağa */
  glint: number;
  /** Tozları sürükleyen esinti (birim/sn): sağa ve aşağı */
  wind: number;
  fall: number;
  /** Gözün izlediği ateşböceği: parlaklığı (0-1) ve yeri */
  fly: number;
  flyX: number;
  flyY: number;
}
/** Yana bakan hareketlerde aynalanan kollar */
const SIDED: readonly Lever[] = ["seeX", "roll", "sway", "wind", "flyX"];
/** Yer ya da pay bildirenler; hareketin büyüklüğü bunları değiştirmez. */
const FIXED: readonly Lever[] = ["see", "glint", "order", "scan", "fly", "flyX", "flyY"];
export type Lever = keyof Look | keyof Extra;

type Curve = (u: number) => number;
/** Varış biçimleri: hızlı çıkıp yavaşlayan, yavaş çıkıp hızlanan, düz ve hedefini biraz geçip dönen */
export const OUT: Curve = (u) => 1 - (1 - u) ** 3;
export const IN: Curve = (u) => u * u;
export const EVEN: Curve = (u) => u;
export const OVER: Curve = (u) => 1 + 2.6 * (u - 1) ** 3 + 1.6 * (u - 1) ** 2;

/** Durak: saniye, değer, o değere varış biçimi (verilmezse iki ucu yumuşak) */
export type Key = readonly [at: number, value: number, curve?: Curve];
/** Gözden dışarı bir dalga: hızı (birim/sn), genişliği, kutup ışığını parlatması, tozları itmesi, sönmesi (sn) */
export interface Wave {
  speed: number;
  wide: number;
  power: number;
  push: number;
  fade?: number;
  /** Başladığı uzaklık; hız eksiyse dalga dıştan göze toplanır. */
  from?: number;
  /** Dalganın ucunda gözün çizgileri de yürür: göz biçiminde bir yankı. Değeri parlaklığıdır. */
  line?: number;
}
/**
 * Kısa bir hareket: her kolun olağan hâline ne kadar ekleneceğini gösteren çizelge. Kollar 0'dan çıkar ve 0'a döner; o
 * yüzden hareket hangi hâlde başlarsa başlasın üstüne biner, bitince iz bırakmaz.
 */
export interface Act {
  time: number;
  keys: Partial<Record<Lever, readonly Key[]>>;
  waves?: readonly (readonly [at: number, wave: Wave])[];
  /** Kırpma: saniyesi ve ağırlığı (1 olağan) */
  blinks?: readonly (readonly [at: number, slow: number])[];
  /** Tozların dizildiği biçim; ne kadar dizildiğini `order` söyler. */
  form?: Form;
  /** Saniyede 30 kare yeter: ağır ve yumuşak hareketler */
  slow?: boolean;
}

function valueAt(keys: readonly Key[], t: number): number {
  let from: Key = [0, 0];
  for (const to of keys) {
    if (t < to[0]) return mix(from[1], to[1], (to[2] ?? smooth)(clamp((t - from[0]) / (to[0] - from[0]))));
    from = to;
  }
  return from[1];
}

/** Yarıda kalan hareketin kalan payı bu sürede söner (sn). */
const LET_GO = 0.14;

/** Tek hareket oynatır: yenisi gelince eskisi kesilmez, kaldığı yerden sönerken yenisi başlar. */
export class Player {
  readonly now: Partial<Record<Lever, number>> = {};
  private act?: Act | undefined;
  private at = 0;
  private size = 1;
  private speed = 1;
  private side = 1;
  private left: Partial<Record<Lever, number>> = {};
  private since = 9;

  get busy(): boolean {
    return !!this.act || this.since < LET_GO * 5;
  }
  /** Yalnızca ağır bir hareket sürüyor. */
  get slow(): boolean {
    return !!this.act?.slow && this.since > LET_GO * 5;
  }
  get form(): Form | undefined {
    return this.act?.form;
  }
  /** `size`: hareketin büyüklüğü, `speed`: hızı; kişiliğe göre değişir. `side`: -1 sola aynalar. */
  play(act: Act, size = 1, speed = 1, side = 1): void {
    this.left = { ...this.now };
    this.since = 0;
    Object.assign(this, { act, size, speed, side, at: 0 });
  }
  stop(): void {
    this.act = undefined;
    this.left = {};
    this.since = 9;
    for (const k in this.now) delete this.now[k as Lever];
  }
  value(lever: Lever): number {
    return this.now[lever] ?? 0;
  }

  step(dt: number, wave: (w: Wave) => void, blink: (slow: number) => void): void {
    const { act, now, left } = this;
    this.since += dt;
    for (const k in now) delete now[k as Lever];
    const rest = Math.exp(-this.since / LET_GO);
    if (rest > 0.005) for (const k in left) now[k as Lever] = left[k as Lever]! * rest;
    if (!act) return;
    const before = this.at;
    this.at += dt * this.speed;
    for (const key in act.keys) {
      const k = key as Lever;
      now[k] = (now[k] ?? 0) + valueAt(act.keys[k]!, this.at) * (FIXED.includes(k) ? 1 : this.size) * (SIDED.includes(k) ? this.side : 1);
    }
    const due = (at: number) => at >= before && at < this.at;
    for (const [at, w] of act.waves ?? []) if (due(at)) wave({ ...w, power: w.power * this.size, push: w.push * this.size, line: (w.line ?? 0) * this.size });
    for (const [at, slow] of act.blinks ?? []) if (due(at)) blink(slow / this.speed);
    if (this.at >= act.time) this.act = undefined;
  }
}
