import { fold } from "./text";
import { translated } from "../i18n";
import type { AppState, Routine } from "./types";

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

/** Rengi hiç seçilmemiş modlardan bu dördünün rengi adından anlaşılır (Türkçe, Almanca, İngilizce). */
const BY_NAME: [RegExp, ModeColor][] = [
  [/^(oyun|spiel|gaming|game)/, "magenta"],
  [/^(film|sinema|kino|movie)/, "amber"],
  [/^(developer|yazilimci|entwickler)/, "blue"],
  [/^(yemek|essen|food|dinner)/, "teal"],
];

/** Kayıttan ya da modelden gelen değer: tanınmayan renk mordur, hiç yoksa yok kalır. */
export function cleanColor(raw: unknown): ModeColor | undefined {
  if (raw === undefined || raw === null) return undefined;
  return typeof raw === "string" && Object.hasOwn(MODE_COLORS, raw) ? (raw as ModeColor) : "purple";
}

export const colorOfMode = ({ name, color }: Pick<Routine, "name" | "color">): ModeColor => color ?? BY_NAME.find(([re]) => re.test(fold(name).trim()))?.[1] ?? "purple";

/** Açık olan modun ışığı; açık mod yoksa `null`. Üst üste açılan modlarda son açılanındır. */
export function openModeLight({ active, lastMode, routines }: Pick<AppState, "active" | "lastMode" | "routines">): ModeLight | null {
  if (!active) return null;
  const mode = routines.find((r) => r.id === lastMode && active.names.includes(r.name)) ?? routines.find((r) => r.name === active.names.at(-1));
  return MODE_COLORS[mode ? colorOfMode(mode) : "purple"];
}
