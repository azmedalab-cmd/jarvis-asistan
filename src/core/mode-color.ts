import { fold } from "./text";
import { translated } from "../i18n";
import type { AppState, Routine } from "./types";
import type { Theme } from "../sahne/tint";

export type Rgb = readonly [number, number, number];
/** `power`: açık renkler göze daha parlak gelir; yan yana aynı koyulukta görünsünler diye kısılır. */
export interface ModeLight {
  light: Rgb;
  power: number;
}

/**
 * Modların hazır renkleri, tek yerden: kenar ışığı, ana ekran ve mod düzenleyicisi buradan okur. Değerler Görsel'in
 * tasarım notundandır. Kırmızı ve yeşil yoktur: onlar yanlış ve doğru demektir.
 */
export const MODE_COLORS = {
  purple: { light: [128, 48, 255], power: 1 },
  magenta: { light: [226, 44, 236], power: 0.95 },
  amber: { light: [255, 138, 38], power: 0.6 },
  blue: { light: [38, 112, 255], power: 0.95 },
  teal: { light: [24, 196, 222], power: 0.8 },
} as const satisfies Record<string, ModeLight>;
export type ModeColor = keyof typeof MODE_COLORS;
/** CSS için */
export const rgbOf = ({ light }: ModeLight): string => `rgb(${light.join(" ")})`;

export const MODE_COLOR_NAMES: Record<ModeColor, string> = translated({ purple: "Mor", magenta: "Mor-pembe", amber: "Kehribar", blue: "Mavi", teal: "Turkuaz" });

/**
 * Bu dört mod adından anlaşılır (Türkçe, Almanca, İngilizce): rengi seçilmemişse rengi, her zaman da ana ekrandaki geçişi
 * ve gözün hâli (`design/tasarim.md`, "Mod açıkken").
 */
const BY_NAME: [RegExp, ModeColor, Pick<Theme, "style" | "lid" | "pupil">][] = [
  [/^(oyun|spiel|gaming|game)/, "magenta", { style: "burst", lid: 0, pupil: 1.14 }],
  [/^(film|sinema|kino|movie)/, "amber", { style: "dim", lid: 0.42, pupil: 1 }],
  [/^(developer|yazilimci|entwickler)/, "blue", { style: "grid", lid: 0.1, pupil: 0.74 }],
  [/^(yemek|essen|food|dinner)/, "teal", { style: "flow", lid: 0.24, pupil: 1 }],
];
const named = (name: string) => BY_NAME.find(([re]) => re.test(fold(name).trim()));

/** Kayıttan ya da modelden gelen değer: tanınmayan renk mordur, hiç yoksa yok kalır. */
export function cleanColor(raw: unknown): ModeColor | undefined {
  if (raw === undefined || raw === null) return undefined;
  return typeof raw === "string" && Object.hasOwn(MODE_COLORS, raw) ? (raw as ModeColor) : "purple";
}

export const colorOfMode = ({ name, color }: Pick<Routine, "name" | "color">): ModeColor => color ?? named(name)?.[1] ?? "purple";

/** Açık olan modun ışığı; açık mod yoksa `null`. Üst üste açılan modlarda son açılanındır. */
export function openModeLight(state: OpenMode): ModeLight | null {
  if (!state.active) return null;
  const mode = openMode(state);
  return MODE_COLORS[mode ? colorOfMode(mode) : "purple"];
}
type OpenMode = Pick<AppState, "active" | "lastMode" | "routines">;
const openMode = ({ active, lastMode, routines }: OpenMode) => routines.find((r) => r.id === lastMode && active!.names.includes(r.name)) ?? routines.find((r) => r.name === active!.names.at(-1));

/** Açık modun ana ekrana etkisi: ışığı, gözün hâli ve geçişi. Adı tanınmayan mod genel geçişle gelir. */
export function openModeTheme(state: OpenMode): Theme | null {
  const light = openModeLight(state);
  if (!light) return null;
  return { ...light, lid: 0, pupil: 1, ...named(openMode(state)?.name ?? "")?.[2] };
}
