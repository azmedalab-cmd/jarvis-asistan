import type { Form } from "./forms";
import type { GlyphName } from "./glyph";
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
  /** Gözbebeğindeki altın işaret (`glyph.ts`): görünürlüğü, zilin ve tokmağın salınımı, noktanın zıplaması, büyümesi, makara gibi dönmesi */
  glyph: number;
  swing: number;
  clap: number;
  hop: number;
  pop: number;
  reel: number;
  /** Atılan iplik: ne kadar uzadığı (1'i geçince soğur), havada kabarması ve titremesi */
  cast: number;
  loft: number;
  pluck: number;
}
/** Yana bakan hareketlerde aynalanan kollar */
const SIDED: readonly Lever[] = ["seeX", "roll", "sway", "wind", "flyX"];
/** Yer ya da pay bildirenler; hareketin büyüklüğü bunları değiştirmez. */
const FIXED: readonly Lever[] = ["see", "glint", "order", "scan", "fly", "flyX", "flyY", "glyph", "swing", "clap", "hop", "pop", "reel", "cast", "loft", "pluck"];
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
/** Kıvılcımın yola çıktığı an bildikleri */
export interface Trip {
  /** Düşünme ışığının irisin çevresindeki açısı ve gözbebeğindeki işaretin ölçüsü */
  angle: number;
  scale: number;
  /** Gittiği ya da geldiği yer (birim): ekrandaki bir düğme */
  target?: readonly [number, number] | undefined;
}
/** Kıvılcımın yolu: hareketin saniyesinden yerine ve görünürlüğüne. Kuyruğu, birkaç an önceki yerleridir. */
export type Route = (t: number, trip: Trip) => readonly [x: number, y: number, show: number];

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
  /** Gözbebeğindeki işaret hangi saniyede neye, kaç saniyede döner; `true` ise kıvılcım yazar. */
  glyphs?: readonly (readonly [at: number, name: GlyphName, time: number, written?: boolean])[];
  spark?: Route;
  /** Kıvılcımın hedefine vardığı saniye */
  touch?: number;
  /** Bu saniyede bekler; bırakılınca (`release`) ya da yeni hareket gelince sürer. */
  hold?: number;
}
/** Hareketin zamanı gelen anlarını bekleyenler */
export interface Stagehand {
  wave(wave: Wave): void;
  blink(slow: number): void;
  glyph(name: GlyphName, time: number, written: boolean): void;
  touch(): void;
}

/** Çizelgenin `t` saniyesindeki değeri */
export function valueAt(keys: readonly Key[], t: number): number {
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
  side = 1;
  private left: Partial<Record<Lever, number>> = {};
  private since = 9;
  private held = false;

  get busy(): boolean {
    return !!this.act || this.since < LET_GO * 5;
  }
  /** Yalnızca ağır bir hareket sürüyor. */
  get slow(): boolean {
    return !!this.act && (!!this.act.slow || this.waiting) && this.since > LET_GO * 5;
  }
  /** Cevap bekleyen bir hareket, beklediği yerde duruyor. */
  get waiting(): boolean {
    return this.held && this.at >= this.act!.hold!;
  }
  playing(act: Act): boolean {
    return this.act === act;
  }
  /** Kıvılcımın `back` saniye önceki yeri */
  spark(trip: Trip, back = 0): readonly [x: number, y: number, show: number] {
    const [x, y, show] = this.act?.spark?.(Math.max(0, this.at - back), trip) ?? [0, 0, 0];
    return [x, y, show];
  }
  get form(): Form | undefined {
    return this.act?.form;
  }
  /** `size`: hareketin büyüklüğü, `speed`: hızı; kişiliğe göre değişir. `side`: -1 sola aynalar. */
  play(act: Act, size = 1, speed = 1, side = 1): void {
    this.left = { ...this.now };
    // Atılmış ipliği yeni hareket kaldığı yerden sürdürür; eskisinin payı üstüne eklenmez.
    if (act.keys.cast) delete this.left.cast;
    this.since = 0;
    Object.assign(this, { act, size, speed, side, at: 0, held: act.hold !== undefined });
  }
  /** Bekleyen hareketi bırakır. Daha bekleyeceği yere varmadıysa aradaki yolu atlar, olduğu hâlden dönmeye başlar. */
  release(): void {
    const { act, now, at } = this;
    if (!this.held) return;
    this.held = false;
    const from = act!.hold! + 0.01;
    if (at >= act!.hold!) return;
    this.left = { ...now };
    for (const key in act!.keys) this.left[key as Lever] = (now[key as Lever] ?? 0) - this.share(key as Lever, from);
    this.since = 0;
    this.at = from;
  }
  stop(): void {
    this.act = undefined;
    this.held = false;
    this.left = {};
    this.since = 9;
    for (const k in this.now) delete this.now[k as Lever];
  }
  value(lever: Lever): number {
    return this.now[lever] ?? 0;
  }

  /** Süren hareketin bir kola verdiği pay */
  private share(k: Lever, at: number): number {
    return valueAt(this.act!.keys[k]!, at) * (FIXED.includes(k) ? 1 : this.size) * (SIDED.includes(k) ? this.side : 1);
  }

  step(dt: number, hand: Stagehand): void {
    const { act, now, left } = this;
    this.since += dt;
    for (const k in now) delete now[k as Lever];
    const rest = Math.exp(-this.since / LET_GO);
    if (rest > 0.005) for (const k in left) now[k as Lever] = left[k as Lever]! * rest;
    if (!act) return;
    const before = this.at;
    this.at += dt * this.speed;
    if (this.held) this.at = Math.min(this.at, act.hold!);
    for (const key in act.keys) {
      const k = key as Lever;
      now[k] = (now[k] ?? 0) + this.share(k, this.at);
    }
    const due = (at: number) => at >= before && at < this.at;
    for (const [at, w] of act.waves ?? []) if (due(at)) hand.wave({ ...w, power: w.power * this.size, push: w.push * this.size, line: (w.line ?? 0) * this.size });
    for (const [at, slow] of act.blinks ?? []) if (due(at)) hand.blink(slow / this.speed);
    for (const [at, name, time, written = false] of act.glyphs ?? []) if (due(at)) hand.glyph(name, time / this.speed, written);
    if (act.touch !== undefined && due(act.touch)) hand.touch();
    if (this.at < act.time) return;
    this.act = undefined;
    hand.touch();
  }
}
