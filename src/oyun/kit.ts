/**
 * Oyunların ortak parçaları: oyuncunun ne yaptığı, süre, puan ve zorluk. Kamerayla ve sayfayla işi yoktur; testlerde
 * oyunlar buradan, uydurma ellerle oynatılır.
 *
 * Birim pencerenin boyudur: `y` 0 üstte, 1 altta; `x` 0'dan `width`e gider (pencerenin eni / boyu). Daireler yuvarlak kalır.
 */
export interface Vec {
  x: number;
  y: number;
}

/** Oyuncunun eli ya da faresi */
export interface Hand extends Vec {
  id: number;
  /** Yeri işaret parmağının ucudur; bu, son adımdan beri aldığı yol. */
  dx: number;
  dy: number;
  /** Saniyede kaç pencere boyu */
  speed: number;
  /** Baş ve işaret parmağı birleşik ya da farenin düğmesi basılı */
  down: boolean;
  /** Bu adımda birleşti, bu adımda ayrıldı */
  pressed: boolean;
  released: boolean;
  /** Parmakların ayrıldığı ilk an fark edilene kadar geçen süre (ms): çizginin sonu bu kadar geri alınır. */
  late: number;
  /** Dokunan yerler: beş parmak ucu ve avucun ortası; farede tek nokta */
  touch: Vec[];
  /** Elin çizilecek 21 noktası; farede boş */
  points: Vec[];
  /** Başparmaktan serçeye parmaklar açık mı; farede boş */
  open: boolean[];
  /** Parmaklar güvenle okunuyor mu (0-1) */
  sure: number;
  /** El, son okumadan beri görünmüyor. */
  lost: boolean;
}

/** Oyuncunun vücudu */
export interface Player {
  head: Vec & { r: number };
  /** Ekrandaki sol ve sağ omuz */
  shoulders: [Vec, Vec];
  /** 0 ayakta, 1 iyice çömelmiş */
  crouch: number;
}

export interface Input {
  /** performance.now() */
  now: number;
  /** Son adımdan beri geçen süre (saniye) */
  dt: number;
  width: number;
  hands: Hand[];
  player?: Player | undefined;
  /** Oyunun şarkısı çalıyorsa kaçıncı saniyesinde (`Round.song`) */
  song?: number | undefined;
}

export type Sound = "pop" | "gold" | "bad" | "slice" | "whoosh" | "star" | "hit" | "tick" | "go" | "win" | "end" | "brush" | "fill" | "save" | "undo" | "tok" | "zil";

/** Ekranda kısa süre uçuşan yazı ve parçacıklar için haberler; oyun mantığı onları çizmez. */
export interface Effect extends Vec {
  kind: "burst" | "text" | "juice" | "ring";
  color: string;
  text?: string;
  /** Parçacıkların sayısı ve hızı için 0-1 */
  power?: number;
}

export type Random = () => number;
export const clamp = (n: number, min = 0, max = 1): number => Math.max(min, Math.min(max, n));
export const mix = (from: number, to: number, k: number): number => from + (to - from) * k;
export const between = (random: Random, min: number, max: number): number => min + random() * (max - min);
export const pick = <T>(random: Random, list: readonly T[]): T => list[Math.min(list.length - 1, Math.floor(random() * list.length))]!;

/** `p` noktasının `a`-`b` doğru parçasına uzaklığı */
export function toSegment(p: Vec, a: Vec, b: Vec): number {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const long = dx * dx + dy * dy;
  const k = long ? clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / long) : 0;
  return Math.hypot(p.x - a.x - dx * k, p.y - a.y - dy * k);
}

/** El bir adımda en çok bu kadar yol almış sayılır; kamera eli başka yerde bulunca arada kalan her şey vurulmasın. */
const LEAP = 0.45;

/** Tek elle oynanan oyunun eli: tutan el, yoksa en yukarıdaki; öbürü kucakta duruyor olabilir. */
export function leading(hands: Hand[]): Hand | undefined {
  const seen = hands.filter((h) => h.points.length);
  return seen.find((h) => h.down) ?? seen.sort((a, b) => a.y - b.y)[0] ?? hands[0];
}

/** Elin dokunan bir yeri, bu adımda `p` merkezli `r` yarıçaplı dairenin içinden geçti mi? */
export function touches(hand: Hand, p: Vec, r: number): boolean {
  const leap = Math.hypot(hand.dx, hand.dy) > LEAP;
  return hand.touch.some((t) => toSegment(p, leap ? t : { x: t.x - hand.dx, y: t.y - hand.dy }, t) <= r);
}

/**
 * Zorluk (0-1) oyuncuyu izler: tutturunca yavaşça artar, kaçırınca daha hızlı düşer. Oyuncu on denemenin yaklaşık
 * sekizini tutturduğu yerde kalır. Son hâli kayda yazılır; sonraki oyun biraz altından başlar.
 */
export class Skill {
  constructor(public level = 0.15) {
    this.level = clamp(level);
  }
  hit(weight = 1): void {
    this.level = clamp(this.level + 0.012 * weight);
  }
  miss(weight = 1): void {
    this.level = clamp(this.level - 0.045 * weight);
  }
}

export abstract class Round {
  score = 0;
  /** Art arda tutturulanların sayısı */
  chain = 0;
  bestChain = 0;
  hearts?: number;
  over = false;
  sounds: Sound[] = [];
  effects: Effect[] = [];
  /** Son beş saniye sesle sayılır. */
  ticking = true;
  /** Bu süreden (saniye) uzun ara verince art arda vuruş sayısı sıfırlanır. */
  protected chainRest = 1.6;
  protected time = 0;
  private chainAt = -Infinity;

  constructor(
    readonly skill: Skill,
    /** Oyunun süresi (saniye) */
    readonly length: number,
    protected random: Random = Math.random,
  ) {}

  /** Kalan süre (saniye) */
  get left(): number {
    return Math.max(0, this.length - this.time);
  }
  /** Art arda vuruşların çarpanı: 1, 2, 3 … 5 */
  get times(): number {
    return Math.min(5, 1 + Math.floor(this.chain / 5));
  }

  /** Oyun boyunca çalan şarkı; saati `Input.song` ile geri gelir. */
  song?(): Float32Array;

  step(input: Input): void {
    if (this.over) return;
    this.time += input.dt;
    if (this.time - this.chainAt > this.chainRest) this.chain = 0;
    this.play(input);
    if (this.time >= this.length) this.end();
  }

  protected abstract play(input: Input): void;
  abstract draw(g: CanvasRenderingContext2D, input: Input): void;

  protected end(): void {
    this.over = true;
  }

  /** Puan ekler; `at` verilirse kazanılan orada yazar. */
  protected gain(points: number, at?: Vec, color = "#ffffff"): void {
    this.chain++;
    this.bestChain = Math.max(this.bestChain, this.chain);
    this.chainAt = this.time;
    const won = points * this.times;
    this.score += won;
    if (at) this.effects.push({ kind: "text", x: at.x, y: at.y, color, text: `+${won}` });
  }

  protected lose(points: number, at?: Vec): void {
    this.chain = 0;
    const lost = Math.min(this.score, points);
    this.score -= lost;
    if (at && lost) this.effects.push({ kind: "text", x: at.x, y: at.y, color: "#ff9c91", text: `−${lost}` });
  }
}
