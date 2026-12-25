/** Çevirisi sonradan yapılacak cümle. Ses, kamera ve model işçileri dili bilmez: cümlenin Türkçesini gönderirler, ekrana yazan `t()` ile çevirir. */

/** İçindeki değerler cümleye bu ayraçla eklenir ki `t()` cümleyi yeniden tanısın. */
export const SEAM = "\u001f";

export function mark(text: string): string;
export function mark(parts: TemplateStringsArray, ...values: (string | number)[]): string;
export function mark(text: string | TemplateStringsArray, ...values: (string | number)[]): string {
  return typeof text === "string" ? text : [keyOf(text), ...values].join(values.length ? SEAM : "");
}

/** `…${x}…` cümlesinin tablodaki hâli: "…{0}…" */
export const keyOf = (parts: TemplateStringsArray): string => parts.map((p, i) => (i ? `{${i - 1}}` : "") + p).join("");
