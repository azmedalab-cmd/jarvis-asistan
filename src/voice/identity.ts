/**
 * Velmor'un kendi sesleri. Her biri, konuşma modelinin hazır seslerinin stil dosyalarından kurulan yeni bir kimliktir:
 * stilin 50 satırı bölümlere ayrılır, her bölüm başka karışımdan gelir, sonra beş erkek sesin ortalamasından `push` kat uzağa
 * itilir. Yalnızca karıştırmak sesi sıradanlaştırıyordu, itmek karakterini geri verir. Sayıları kullanıcı kulağıyla onayladı.
 */
export const OWN_VOICES = ["gece", "altin", "kadife", "isilti"] as const;
export type OwnVoice = (typeof OWN_VOICES)[number];
/** Modelin hazır sesleri */
export const PRESETS = ["M1", "M2", "M3", "M4", "M5", "F1", "F2", "F3", "F4", "F5"] as const;
export const isOwn = (voice: string): voice is OwnVoice => (OWN_VOICES as readonly string[]).includes(voice);

/** Ultron'un onaylanan tınısı bu sesle dinlendi; Velmor'un kendi sesi seçiliyken de Ultron bununla konuşur. */
export const ULTRON_BASE = "M1";

/** İncesinden derinine; "daha derin konuş" bir sonrakine geçer. */
export const BY_DEPTH: readonly OwnVoice[] = ["isilti", "altin", "kadife", "gece"];

type Mix = Readonly<Record<string, number>>;
interface Recipe {
  push: number;
  /** [bu satırdan başlayarak, karışım] */
  rows: readonly (readonly [from: number, mix: Mix])[];
}

const RECIPES: Record<OwnVoice, Recipe> = {
  gece: { push: 1.4, rows: [[0, { M1: 1 }], [17, { M3: 1 }], [38, { M5: 1 }]] },
  altin: { push: 1.4, rows: [[0, { M4: 1 }], [13, { M1: 1 }], [35, { M5: 1 }]] },
  kadife: { push: 1.2, rows: [[0, { M5: 0.544, M4: 0.456 }]] },
  isilti: { push: 1.2, rows: [[0, { M4: 1 }], [16, { M3: 0.8, F5: 0.2 }], [30, { M1: 0.8, F5: 0.2 }]] },
};
const CENTER: Mix = { M1: 0.2, M2: 0.2, M3: 0.2, M4: 0.2, M5: 0.2 };
/** Tempo M1 ile M5'in arasıdır. */
const TEMPO: Mix = { M1: 0.5, M5: 0.5 };

/** Hazır bir sesin düzleştirilmiş stil dosyası */
export interface Style {
  ttl: Float32Array;
  dp: Float32Array;
}

/** Sesi kurmak için gereken hazır stiller */
export function sourcesOf(voice: string): string[] {
  if (!isOwn(voice)) return [voice];
  return [...new Set([CENTER, TEMPO, ...RECIPES[voice].rows.map(([, mix]) => mix)].flatMap((mix) => Object.keys(mix)))];
}

/** Bütün kendi seslerinin kaynakları; sesle birlikte iner ki sonra internetsiz de değiştirilebilsin. */
export const ALL_SOURCES: readonly string[] = [...new Set(OWN_VOICES.flatMap(sourcesOf))];

function blend(styles: ReadonlyMap<string, Style>, mix: Mix, key: keyof Style, at: number): number {
  let sum = 0;
  for (const [name, share] of Object.entries(mix)) sum += share * styles.get(name)![key][at]!;
  return sum;
}

/** `width`: stilin bir satırının uzunluğu */
export function buildVoice(voice: OwnVoice, styles: ReadonlyMap<string, Style>, width: number): Style {
  const { push, rows } = RECIPES[voice];
  const like = styles.get(ULTRON_BASE)!;
  const ttl = like.ttl.map((_, i) => {
    const mix = rows.findLast(([from]) => from * width <= i)![1];
    const center = blend(styles, CENTER, "ttl", i);
    return center + push * (blend(styles, mix, "ttl", i) - center);
  });
  return { ttl, dp: like.dp.map((_, i) => blend(styles, TEMPO, "dp", i)) };
}
