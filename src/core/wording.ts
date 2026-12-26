import { lang, locale, t, upperFirst } from "../i18n";
import { bytes } from "./upkeep";

/** Cevaplarda geçen sayı, saat, boyut ve gün; o anki dilin yazılışıyla. */
export const num = (n: number): string => n.toLocaleString(locale());
export const clock = (at: number): string => new Date(at).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });
export const size = (n: number): string => (lang() === "en" ? bytes(n).replace(",", ".") : bytes(n));
/** "Bugün için …": Türkçede gün cümlenin başındadır, ötekilerde ortasında ("Für heute …"). */
export const leading = (day: string): string => (lang() === "tr" ? upperFirst(t(day)) : t(day));
