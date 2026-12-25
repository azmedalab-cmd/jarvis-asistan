/** Antrenörün ara sözleri: kısa, sayıya dayalı ve seyrek. Yük, ağırlık ve sağlık tavsiyesi vermez. */
import { EXERCISES } from "./exercises";
import type { ExerciseId } from "./figure";
import { dayKey, type SporState } from "./program";

export interface SetDone {
  id: ExerciseId;
  reps: number;
  clean: number;
  /** Kamera gördü; görmediyse temizliği bilinmez. */
  judged: boolean;
}

/** Süren seansın sözle sorulabilen hâli */
export interface SporNow {
  id: ExerciseId;
  resting: boolean;
  paused: boolean;
  count: number;
  amount: number;
  /** Kaçıncı set, 1'den */
  set: number;
  sets: number;
  /** Seansta kalan bütün setler; süren set de sayılır. */
  setsLeft: number;
  rest: number;
  next: ExerciseId[];
  /** Kamera yok: sayılamaz, kullanıcı modelle birlikte yapar. */
  blind: boolean;
  /** Kamera kişiyi görüyor */
  seen: boolean;
  fault: string;
  hint: string;
  reps: number;
  clean: number;
  /** Seansta en çok gereken düzeltme */
  tip: string;
}

const second = (id: ExerciseId) => EXERCISES[id].unit === "second";
export const amountOf = (id: ExerciseId, n: number) => `${n} ${second(id) ? "saniye" : "tekrar"}`;

/** Set bitince: "10 tekrar, 8'i temiz." Tek ipucu verilir. */
export function setDone(last: SetDone | undefined, tip: string): string {
  if (!last?.reps) return "Tamam.";
  const { id, reps, clean, judged } = last;
  if (second(id)) return `${reps} saniye. Güzel.`;
  if (!judged) return `${reps} tekrar. Güzel.`;
  if (clean >= reps) return `${reps} tekrar, hepsi temiz.`;
  return `${reps} tekrar, ${clean ? `${clean} tanesi temiz` : "biraz daha dikkatli yapalım"}.${tip ? ` Sonrakinde: ${tip.charAt(0).toLocaleLowerCase("tr")}${tip.slice(1)}.` : ""}`;
}

/** Set sürerken: yarısı ve sonu. `cued`: son sözün söylendiği sayı; aynı sayıda iki kez söylenmez. */
export function midSet(id: ExerciseId, count: number, amount: number, cued: number): string {
  if (!count || count <= cued) return "";
  if (second(id)) {
    if (amount >= 20 && cued < amount - 10 && count >= amount - 10 && count < amount - 5) return "Son on saniye.";
    return "";
  }
  if (amount >= 6 && amount - count === 2) return "Son iki.";
  return amount >= 10 && count === Math.ceil(amount / 2) ? "Yarısı bitti." : "";
}

/** Bugünden önce bu hareketin yapıldığı son gün */
const before = (spor: SporState, id: ExerciseId, today: string) => spor.log.filter((x) => x.id === id && x.day < today && x.reps > 0).toSorted((a, b) => a.day.localeCompare(b.day)).at(-1);

/** Seans bitince: toplam ve geçen seferle karşılaştırma. Az yapılmışsa karşılaştırılmaz. */
export function allDone(total: { sets: number; reps: number; clean: number; judged: boolean }, ids: ExerciseId[], spor: SporState, now: Date): string {
  if (!total.sets) return "Bu kadar.";
  const today = dayKey(now);
  const best = ids.flatMap((id) => {
    const old = before(spor, id, today);
    const done = spor.log.find((x) => x.day === today && x.id === id);
    const more = old && done ? done.reps - old.reps : 0;
    return more > 0 ? [{ id, more }] : [];
  }).sort((a, b) => b.more - a.more)[0];
  const better = best ? ` ${EXERCISES[best.id].name} geçen seferden ${amountOf(best.id, best.more)} fazla.` : "";
  return `Bu kadar. ${total.sets} set bitti.${better} Elinize sağlık.`;
}
