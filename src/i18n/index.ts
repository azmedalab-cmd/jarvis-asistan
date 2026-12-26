/**
 * Arayüzün dili. Koddaki Türkçe cümle anahtardır; Almancası ve İngilizcesi yanında duran tablolardadır.
 *
 *   t("Kamera açık")            t`${ad} açıldı.`            t("Kapat¦cihaz")  (aynı sözün başka anlamı)
 *
 * Çevirisi olmayan cümle Türkçe kalır; `tests/i18n.test.ts` eksikleri yakalar.
 * Çeviride `{0}` değerin yeridir; `{0|bir|çok}` değer 1 ise ilkini, değilse ikincisini yazar.
 */
import type { Lang } from "../core/types";
import anahtar from "./anahtar";
import atolye from "./atolye";
import ayarlar from "./ayarlar";
import beyin from "./beyin";
import ekran from "./ekran";
import kamera from "./kamera";
import { keyOf, SEAM } from "./mark";
import masaustu from "./masaustu";
import menajer from "./menajer";
import ortak from "./ortak";
import oyun from "./oyun";
import ses from "./ses";
import spor from "./spor";
import telefon from "./telefon";
import uyum from "./uyum";

/** Türkçe cümle: [Almanca, İngilizce] */
export type Words = Record<string, readonly [de: string, en: string]>;
type Value = string | number;

export const AREAS: Record<string, Words> = { ortak, ekran, ses, ayarlar, kamera, spor, oyun, atolye, masaustu, menajer, anahtar, beyin, telefon, uyum };
const WORDS = new Map(Object.values(AREAS).flatMap((area) => Object.entries(area)));
const LOCALE: Record<Lang, string> = { tr: "tr-TR", de: "de-DE", en: "en-GB" };

let current: Lang = "tr";
const watchers = new Set<() => void>();

export const lang = (): Lang => current;
/** Cümle tabloda var mı? */
export const known = (text: string): boolean => WORDS.has(text);
export const locale = (): string => LOCALE[current];

export function setLang(next: Lang): void {
  if (next === current) return;
  current = next;
  for (const fn of watchers) fn();
}

/** Dil değişince çağrılır; ekranda duran yazılar kendini yeniler. */
export function onLang(fn: () => void): () => void {
  watchers.add(fn);
  return () => watchers.delete(fn);
}

const ID = /^[a-z0-9_-]+$/;
const HOLE = /\{(\d+)(?:\|((?:[^{}|]|\{\d+\})*)\|((?:[^{}|]|\{\d+\})*))?\}/g;

function fill(text: string, values: readonly Value[]): string {
  return text.replace(HOLE, (_, i: string, one?: string, many?: string) => (one === undefined ? String(values[+i] ?? "") : fill(Number(values[+i]) === 1 ? one : many!, values)));
}

export function t(text: string): string;
export function t(parts: TemplateStringsArray, ...values: Value[]): string;
export function t(text: string | TemplateStringsArray, ...values: Value[]): string {
  let key: string;
  if (typeof text !== "string") key = keyOf(text);
  else if (text.includes(SEAM)) [key, ...values] = text.split(SEAM) as [string, ...string[]];
  else key = text;
  const line = tIn(current, key);
  return values.length ? fill(line, values) : line;
}

/** Cümlenin belirli bir dildeki karşılığı */
export const tIn = (to: Lang, key: string): string => (to === "tr" ? undefined : WORDS.get(key)?.[to === "de" ? 0 : 1]) ?? key.replace(/¦.*$/s, "");

/**
 * Dosya yüklenirken kurulan listeler için: içindeki cümleler her okunuşta o anki dilde gelir.
 * Tabloda olmayan yazılara ve kimlik gibi duranlara ("ekran", "off") dokunmaz; tek küçük sözcük kullanıldığı yerde `t()` ister. Listeyi `{ ...liste }` ile kopyalamak dili dondurur.
 */
export function translated<T>(list: T): T {
  if (!list || typeof list !== "object") return list;
  for (const [key, value] of Object.entries(list)) {
    if (typeof value === "string") {
      if (!ID.test(value) && WORDS.has(value)) Object.defineProperty(list, key, { enumerable: true, configurable: true, get: () => t(value) });
    } else translated(value);
  }
  return list;
}

/** Cümlenin ortasına giren söz. Almancada adlar her yerde büyük harfle başlar. */
export const lowerFirst = (s: string): string => (current === "de" ? s : s.charAt(0).toLocaleLowerCase(locale()) + s.slice(1));
export const upperFirst = (s: string): string => s.charAt(0).toLocaleUpperCase(locale()) + s.slice(1);
