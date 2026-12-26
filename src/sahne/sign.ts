import { EYE } from "./eye";
import { clamp, mix, smooth } from "./look";
import { CORE } from "./mark";

/** Açılışın önemli anları; sesler ve yazılar bunlara bağlanır. */
export type Moment = "spark" | "core" | "hoop" | "wings" | "beat" | "awake";

/** İşaretten göze giden yolda sahnenin görünüşü. `AWAKE`: gözün kendisi */
export interface Stage {
  /** Altın halka: dış ve iç yarıçap, kızgınlık, ışıma, iris dokusu, görünürlük */
  ring: { out: number; in: number; hot: number; bloom: number; fibre: number; show: number };
  /** Düşen kıvılcım: yolun zaman payı (1 dibe vardı, sonra izi toplanır), ışıma ve görünürlük */
  spark: { at: number; bloom: number; show: number };
  /** Halkanın çizilen payı; 1'i geçince soğur. `gap`: dipteki aralığın V'ye açılması */
  hoop: number;
  gap: number;
  /** V'nin boyu ve ucundaki kızgınlığın soğuması */
  wings: number;
  cool: number;
  /** V'nin kanatları yerinden ne kadar aşağıda (radyan); uçlar geriden gelir */
  fold(far: number): number;
  /** İpliğin ortasından `far` (0-1) uzaktaki yeri ne kadar göz oldu: 0 işaret, 1 göz */
  share(far: number): number;
  /** Bütün geçişin payı */
  turn: number;
  /** İşaretin üstünden geçen parıltının yeri */
  glint: number;
  /** Kameranın işarete göre payı: 1 işaret, 0 göz; `zoom`: kurulurken ağır ağır geri çekilmesi */
  mark: number;
  zoom: number;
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
  ring: { out: 0, in: 0, hot: 0, bloom: 0, fibre: 0, show: 0 },
  spark: { at: 0, bloom: 0, show: 0 },
  hoop: 9, gap: 1, wings: 1, cool: 9, fold: () => 0, share: () => 1, turn: 1, glint: -9999, mark: 0, zoom: 1, grow: 1, pupil: 1, shine: 1, fill: 999, flash: 0, reveal: 1,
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
 * Uzun açılış: karanlıkta altın bir kıvılcım düşer. Ortadan geçerken altın halkayı bırakır, dibe çarpıp ikiye ayrılır; iki
 * ışık çevreye büyük halkayı çizer, çarptığı yerden V iki kanat gibi kalkar. İşaret bir an durur, kanatlar çırpar: V üst
 * kapak, halka alt kapak olur, göz uyanır. `short` aynı hareketin çabuğudur; `close` geriye oynatılır: göz işarete,
 * işaret göğe dönen kıvılcıma toplanır.
 */
export const SCORES = {
  full: { fall: [0.1, 0.72], core: [0.53, 0.95], hoop: [0.72, 1.3], wings: [0.8, 1.38], fold: [0.86, 1.62], glint: [1.6, 2.04], beat: [2.02, 2.76], light: [2.24, 3.5], end: 3.5 },
  short: { fall: [-2, -1], core: [0, 0.22], hoop: [0.03, 0.27], wings: [0.04, 0.27], fold: [0.05, 0.36], glint: [0.22, 0.44], beat: [0.4, 0.94], light: [0.56, 1.3], end: 1.3 },
  close: { fall: [0, 0.4], core: [0.27, 0.5], hoop: [0.36, 0.62], wings: [0.38, 0.64], fold: [0.38, 0.76], glint: [9, 10], beat: [0.72, 1.24], light: [0.84, 1.44], end: 1.44 },
} as const satisfies Record<string, Score>;
export type ScoreName = keyof typeof SCORES;
/** Çizilen uç ipliğin sonunu bu kadar geçer (`shaders.ts`, `THREAD` ile aynı). */
export const PAST = 1.06;
/** Dibin yeri: V ile halka burada başlar. */
const FLOOR = 246;
const TOP = 340;

const part = (t: number, [a, b]: Span) => clamp((t - a) / (b - a));
/** Yerine varıp biraz geçer, geri döner. */
const back = (u: number, over: number) => 1 + (over + 1) * (u - 1) ** 3 + over * (u - 1) ** 2;
const hump = (u: number) => (u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * u) ** 2);
/** Kanadın çırpışı: ağır başlar, hızla iner, biraz fazla açılıp yerine oturur. */
const beat = (u: number) => {
  const x = clamp(u * 1.3);
  return x * x * x * (x * (6 * x - 15) + 10) + 0.045 * hump((u - 0.62) / 0.38);
};

/** Kıvılcımın yolu: sağ üstten kavislenerek hızlanır, tam ortadan geçip dibe düşer. `u` geçen zamanın payıdır. */
export function sparkAt(u: number): [number, number] {
  const y = (TOP + FLOOR) * clamp(u) ** 1.55 - TOP;
  return [74 * Math.max(0, -y / TOP) ** 1.7, y];
}

/** `t` saniyesindeki sahne */
export function stage(score: Score, t: number): Stage {
  const { fall, core, hoop, wings, fold, glint, end } = score;
  const [from, to] = score.beat;
  const fell = Math.max(0, (t - fall[0]) / (fall[1] - fall[0]));
  const landed = Math.max(0, t - fall[1]);
  const open = part(t, core);
  const turn = beat(part(t, score.beat));
  // Çırpmadan önce kanatlar gerilir: biraz daha kalkar.
  const ready = 0.075 * hump(part(t, [from - 0.14, from + 0.2 * (to - from)]));
  const lag = 0.16 * (to - from);
  const share = (far: number) => beat(clamp((t - from - lag * far) / (to - from - lag))) - ready * (0.4 + 0.6 * far);
  // Halka, kapağın ardında irisle aynı anda büyür; kapak geçince iris onun yerini alır.
  const swell = smooth(part(t, [from + 0.1 * (to - from), from + 0.62 * (to - from)]));
  const grown = back(open, 1.6);
  const flash = hump(part(t, [core[0] - 0.06, core[0] + 0.34]));
  // Dipten hızla çıkar, tepeye varırken yavaşlar; ucu biraz geçer ki yuvarlak ucu görünmeden düz kesilsin.
  const drawn = (span: Span, cool: number) => PAST * (1 - (1 - part(t, span)) ** 1.7) + Math.max(0, t - span[1]) * cool;
  return {
    ring: {
      out: mix(CORE.out * grown, EYE.iris.r, swell),
      in: mix(CORE.in * smooth(part(t, [core[0] + 0.07, core[1]])), EYE.pupil.r * 1.1, swell),
      hot: Math.max(1 - open * 1.3, flash * 0.8, 0.1 * hump(part(t, glint))),
      // Işıma işaret durunca söner: logo düz hâliyle görünür.
      bloom: (1 + 0.9 * flash) * (1 - open) ** 0.7 + 0.12 * (1 - smooth(part(t, [core[1], core[1] + 0.3]))) + 0.2 * swell,
      fibre: swell,
      show: (open > 0 ? 1 : 0) * (1 - smooth(part(t, [from + 0.55 * (to - from), from + 0.8 * (to - from)]))),
    },
    spark: {
      at: fell,
      bloom: smooth(fell * 5) * (1 + 1.5 * hump(landed / 0.22 + 0.25)) * (1 + 0.06 * Math.sin(t * 21)),
      show: smooth(fell * 4) * (1 - smooth(landed / 0.16)),
    },
    hoop: t < hoop[0] ? 0 : drawn(hoop, 1.7),
    gap: smooth(part(t, [wings[0], wings[0] + 0.55 * (wings[1] - wings[0])])),
    wings: part(t, wings) ** 0.8,
    cool: 1 + Math.max(0, t - wings[1]) * 1.7,
    fold: (far) => 1.12 * (1 - back(part(t - 0.14 * (fold[1] - fold[0]) * far, fold), 1.15)),
    share,
    turn,
    glint: mix(-330, 330, part(t, glint)) + (part(t, glint) <= 0 || part(t, glint) >= 1 ? -9999 : 0),
    mark: 1 - smooth(part(t, [from + 0.05, to - 0.04])),
    zoom: 1.07 - 0.07 * smooth(part(t, [core[0], glint[0] < end ? glint[0] : from])),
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
