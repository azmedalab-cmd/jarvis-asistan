/** Spor modelinin giysisi ve çevresindeki ışık, seçilen görünüşün rengindedir: Velmor'da mor ve altın, öbürlerinde `--arc`. */
/** [açık, asıl, gölge] */
export type Tone = readonly [string, string, string];

export interface Dress {
  shirt: Tone;
  /** Kolun gölgesi gövdeninkinden açıktır: omuz ayrı bir parça gibi durmaz. */
  sleeve: Tone;
  shorts: Tone;
  shoe: Tone;
  plate: Tone;
  steel: Tone;
  /** Gölgeli kenara vuran ışık ve uzaktaki kol ile bacağın karıştığı karanlık */
  rim: string;
  dark: string;
  /** İplikler: ışıması, çekirdeği ve modelin doğduğu ışığın ışıması */
  line: string;
  pale: string;
  deep: string;
  /** Kullanıcının iskeletinde başı ve emin olunmayan yerleri: yeşil ya da kırmızı değildir. */
  soft: string;
  /** Modelin içinden doğduğu halka ve gözle arasında uçan ışık */
  ring: string;
  hot: string;
}

const VELMOR: Dress = {
  shirt: ["#a287e8", "#7a56c6", "#4f3390"], sleeve: ["#a287e8", "#8462d0", "#6242a8"], shorts: ["#50456e", "#3a3152", "#231c3a"],
  shoe: ["#ffffff", "#dcd8ec", "#948fb4"], plate: ["#6b5f8c", "#443a60", "#292240"], steel: ["#f1eefb", "#a9a3c2", "#6d6788"],
  rim: "#cbb8ff", dark: "#0b0618", line: "#b9a4f5", pale: "#efe8ff", deep: "#8a6cf0", soft: "#dcd1ff", ring: "#f2c566", hot: "#fff0cc",
};

type Rgb = readonly [number, number, number];
const NIGHT: Rgb = [24, 32, 44];
const WHITE: Rgb = [255, 255, 255];
const rgbOf = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as unknown as Rgb;

/** `arc`: görünüşün ışık rengi ("#6fd8f7") */
export function dressOf(arc: string): Dress {
  const light = rgbOf(arc);
  const toward = (goal: Rgb, k: number) => `#${light.map((v, i) => Math.round(v + (goal[i]! - v) * k).toString(16).padStart(2, "0")).join("")}`;
  const cloth = (a: number, b: number, c: number): Tone => [toward(NIGHT, a), toward(NIGHT, b), toward(NIGHT, c)];
  return {
    shirt: cloth(0.18, 0.38, 0.62), sleeve: cloth(0.18, 0.33, 0.52), shorts: cloth(0.74, 0.84, 0.93), plate: cloth(0.6, 0.76, 0.88),
    shoe: ["#ffffff", "#dfe8ee", "#94a4b1"], steel: ["#eef4f8", "#a3b1bd", "#657482"],
    // İplikler beyaza yakındır: Ultron'un kırmızısında "yanlış" sanılmasın.
    rim: toward(WHITE, 0.45), dark: "#05090f", line: toward(WHITE, 0.62), pale: toward(WHITE, 0.88), deep: arc, soft: toward(WHITE, 0.72), ring: toward(WHITE, 0.22), hot: toward(WHITE, 0.86),
  };
}

/** Modelin şu an giydiği */
export let dress = VELMOR;
/** Seçili görünüşe uydurur; spor açılırken ve Ayarlar'daki oturuş çizilirken çağrılır. */
export function redress(): void {
  const { body } = document;
  const probe = document.createElement("canvas").getContext("2d")!;
  // Renk "rgb(…)" ya da "#…" yazılmış olabilir; tuval hep "#rrggbb" verir.
  probe.fillStyle = getComputedStyle(body).getPropertyValue("--arc").trim();
  dress = body.dataset.look === "velmor" ? VELMOR : dressOf(probe.fillStyle);
}
