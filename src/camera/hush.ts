import { flat, poseOf, raised, type Point } from "./hands";

/** Açık el bu kadar durunca Jarvis susar; müziği durduran hareketten (1,1 sn) kısadır, çünkü geri alınması kolaydır. */
const HOLD_MS = 420;
/** El bu kadar görünmezse yeniden sayılır; ekran kartı Jarvis'in sesiyle uğraşırken iki bakışın arası uzayabilir. */
const LOST_MS = 500;
/** Bu kadar yer değiştiren el durmuyordur: el kol hareketiyle konuşan biri Jarvis'i susturmasın. */
const DRIFT = 0.12;

/** Jarvis konuşurken kameraya gösterilen açık el: "sus". Yalnızca konuşurken bakılır. */
export class Hush {
  private from?: { x: number; y: number; at: number };
  private seenAt = -Infinity;
  private spent = false;

  /** Açık el yeterince durduysa bir kez `true` */
  see(hands: Point[][], aspect: number, now: number): boolean {
    // Masada ya da kucakta dinlenen el görüntünün altındadır.
    const palm = hands.find((h) => h.length === 21 && h[9]!.y < 0.76 && raised(h, aspect) && poseOf(h, aspect) === "palm");
    if (!palm) {
      if (now - this.seenAt > LOST_MS) this.reset();
      return false;
    }
    const at = flat(palm[9]!, aspect);
    if (!this.from || now - this.seenAt > LOST_MS || Math.hypot(at.x - this.from.x, at.y - this.from.y) > DRIFT) this.from = { x: at.x, y: at.y, at: now };
    this.seenAt = now;
    if (this.spent || now - this.from.at < HOLD_MS) return false;
    return (this.spent = true);
  }

  reset(): void {
    this.from = undefined;
    this.spent = false;
  }
}
