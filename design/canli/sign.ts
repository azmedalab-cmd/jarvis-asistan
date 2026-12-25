import { EYE } from "./eye";
import { clamp, mix, smooth } from "./look";
import { CORE } from "./mark";

/** Açılışın önemli anları; sesler ve yazılar bunlara bağlanır. */
export type Moment = "spark" | "core" | "hoop" | "wings" | "beat" | "awake";

/** İşaretten göze giden yolda sahnenin görünüşü. `AWAKE`: gözün kendisi */
export interface Stage {
  /** Altın halka: yer, dış ve iç yarıçap, kızgınlık, ışıma, iris dokusu, görünürlük */
  ring: { x: number; y: number; out: number; in: number; hot: number; bloom: number; fibre: number; show: number };
  /** Halkanın çizilen payı; 1'i geçince soğur. */
  hoop: number;
  /** V'nin boyu ve ucundaki kızgınlığın soğuması */
  wings: number;
  cool: number;
  /** Kıvılcımın geçtiği yolun payı (0-1); düşmüyorsa 0 */
  trail: number;
  /** V'nin kanatları yerinden ne kadar aşağıda (radyan); uçlar geriden gelir */
  fold(far: number): number;
  /** İpliğin ortasından `far` (0-1) uzaktaki yeri ne kadar göz oldu: 0 işaret, 1 göz */
  share(far: number): number;
  /** Bütün geçişin payı */
  turn: number;
  /** İşaretin üstünden geçen parıltının yeri */
  glint: number;
  /** Kameranın işarete göre payı: 1 işaret, 0 göz */
  mark: number;
  /** İrisin boyu, gözbebeği çarpanı, yansıma */
  grow: number;
  pupil: number;
  shine: number;
  /** Göz akının irisin çevresinden köşelere dolması (birim) */
  fill: number;
  /** Çizgilerin parlaması */
  flash: number;
  /** Kutup ışığının gözden dışarı açılması */
  reveal: number;
}

export const AWAKE: Stage = {
  ring: { x: 0, y: 0, out: 0, in: 0, hot: 0, bloom: 0, fibre: 0, show: 0 },
  hoop: 9, wings: 1, cool: 9, trail: 0, fold: () => 0, share: () => 1, turn: 1, glint: -9999, mark: 0, grow: 1, pupil: 1, shine: 1, fill: 999, flash: 0, reveal: 1,
};

type Span = readonly [number, number];
export interface Score {
  fall: Span;
  core: Span;
  hoop: Span;
  wings: Span;
  fold: Span;
  glint: Span;
  beat: Span;
  light: Span;
  end: number;
}
/**
 * Uzun açılış: karanlıkta altın bir kıvılcım düşer, açılıp halka olur; ışığı çevresine büyük halkayı çizer, dipten iki
 * kanat açılır. Kanatlar çırpar: V üst kapak, halka alt kapak olur, göz uyanır. Kısası aynı hareketin çabuğudur.
 */
export const SCORES = {
  full: { fall: [0.1, 0.66], core: [0.64, 1.02], hoop: [0.86, 1.42], wings: [1.2, 1.74], fold: [1.3, 1.98], glint: [1.88, 2.3], beat: [2.28, 3.02], light: [2.5, 3.7], end: 3.7 },
  short: { fall: [-0.1, 0.02], core: [0, 0.2], hoop: [0.03, 0.26], wings: [0.04, 0.26], fold: [0.05, 0.34], glint: [0.2, 0.42], beat: [0.4, 0.92], light: [0.56, 1.3], end: 1.3 },
} as const satisfies Record<string, Score>;
export type ScoreName = keyof typeof SCORES;

const part = (t: number, [a, b]: Span) => clamp((t - a) / (b - a));
/** Yerine varıp biraz geçer, geri döner. */
const back = (u: number, over: number) => 1 + (over + 1) * (u - 1) ** 3 + over * (u - 1) ** 2;
const hump = (u: number) => (u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * u) ** 2);
/** Kanadın çırpışı: ağır başlar, hızla iner, biraz fazla açılıp yerine oturur. */
const beat = (u: number) => {
  const x = clamp(u * 1.3);
  return x * x * x * (x * (6 * x - 15) + 10) + 0.045 * hump((u - 0.62) / 0.38);
};

/** Kıvılcımın yolu: yukarıdan süzülerek düşer, yerine yaklaşırken yavaşlar. */
export function sparkAt(u: number): [number, number] {
  const k = (1 - u) ** 1.9;
  return [30 * Math.sin(u * 4.4 + 0.5) * k + 34 * k, -330 * k];
}

/** `t` saniyesindeki sahne */
export function stage(score: Score, t: number): Stage {
  const { fall, core, hoop, wings, fold, glint } = score;
  const [from, to] = score.beat;
  const fell = part(t, fall);
  const open = part(t, core);
  const [x, y] = sparkAt(smooth(fell) * 0.35 + fell * 0.65);
  const turn = beat(part(t, score.beat));
  // Çırpmadan önce kanatlar gerilir: biraz daha kalkar.
  const ready = 0.075 * hump(part(t, [from - 0.14, from + 0.2 * (to - from)]));
  const lag = 0.16 * (to - from);
  const share = (far: number) => beat(clamp((t - from - lag * far) / (to - from - lag))) - ready * (0.4 + 0.6 * far);
  // Halka, kapağın ardında irisle aynı anda büyür; kapak geçince iris onun yerini alır.
  const swell = smooth(part(t, [from + 0.1 * (to - from), from + 0.62 * (to - from)]));
  const grown = back(open, 1.6);
  const flash = hump(part(t, [core[0] - 0.06, core[0] + 0.34]));
  const drawn = (span: Span, cool: number) => (t < span[1] ? smooth(part(t, span)) * 0.6 + part(t, span) * 0.4 : 1.1 + (t - span[1]) * cool);
  return {
    ring: {
      x: open > 0 ? 0 : x,
      y: open > 0 ? 0 : y,
      out: t < fall[0] ? 0 : mix(mix(3.4, CORE.out, grown), EYE.iris.r, swell),
      in: mix(CORE.in * smooth(part(t, [core[0] + 0.07, core[1]])), EYE.pupil.r * 1.1, swell),
      hot: Math.max(1 - open * 1.3, flash * 0.8, 0.1 * hump(part(t, glint))),
      bloom: (0.35 + 0.65 * smooth(fell * 5)) * (1 + 0.9 * flash) * mix(1, 0.3, open) * (1 + 0.06 * Math.sin(t * 21) * (1 - open)),
      fibre: swell,
      show: smooth(part(t, [fall[0], fall[0] + 0.16])) * (1 - smooth(part(t, [from + 0.55 * (to - from), from + 0.8 * (to - from)]))),
    },
    hoop: t < hoop[0] ? 0 : drawn(hoop, 1.7),
    wings: part(t, wings) ** 0.8,
    cool: 1 + Math.max(0, t - wings[1]) * 1.7,
    trail: fell > 0 && open < 1 ? smooth(fell) * 0.35 + fell * 0.65 : 0,
    fold: (far) => 1.12 * (1 - back(part(t - 0.14 * (fold[1] - fold[0]) * far, fold), 1.15)),
    share,
    turn,
    glint: mix(-330, 330, part(t, glint)) + (part(t, glint) <= 0 || part(t, glint) >= 1 ? -9999 : 0),
    mark: 1 - smooth(part(t, [from + 0.05, to - 0.04])),
    grow: mix(CORE.out / EYE.iris.r, 1, swell),
    // Karanlıktan gelen gözbebeği büyüktür; ışıkta küçülür, sonra olağan hâline açılır.
    pupil: mix(1.24, 1, smooth(part(t, [to - 0.16, to + 0.1]))) - 0.2 * hump(part(t, [to - 0.1, to + 0.62])),
    shine: smooth(part(t, [from + 0.55 * (to - from), to])),
    fill: mix(CORE.out, 480, smooth(part(t, [from + 0.1 * (to - from), to]))),
    flash: 0.5 * hump(part(t, [from + 0.16 * (to - from), to + 0.12])),
    reveal: smooth(part(t, score.light)),
  };
}

/** Anların saniyesi */
export const moments = ({ fall, core, hoop, wings, beat: [from, to] }: Score): [number, Moment][] => [[fall[0], "spark"], [core[0], "core"], [hoop[0], "hoop"], [wings[0], "wings"], [from + 0.3 * (to - from), "beat"], [to, "awake"]];
