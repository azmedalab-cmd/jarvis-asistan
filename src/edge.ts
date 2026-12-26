import type { Phase } from "./assistant";
import type { Bridge } from "../electron/preload";
import type { Pace } from "./core/activity";
import type { Rgb } from "./core/mode-color";
import type { Settings } from "./core/types";
import { EDGE, EdgeLight as Light } from "./sahne/edge";

/** Susunca pencere bir süre gizli bekler: art arda cevaplarda yeniden açılmasın. */
const KEEP_MS = 20_000;

/**
 * Işık şimdi yanabilir mi? Yalnızca başka bir program öndeyken; oyunda ve tam ekranda yalnızca kullanıcı istediyse.
 * `front`: Velmor'un kendi penceresi önde
 */
export const edgeAllowed = (edgeLight: Settings["edgeLight"], front: boolean, pace: Pace): boolean => !front && (edgeLight === "games" || (edgeLight === "on" && pace === "full"));

/**
 * Ekran kenarı ışığı: başka bir program öndeyken Velmor konuşunca ekranın dört kenarı sesiyle birlikte, açık modun renginde hafifçe ışır.
 * Işığın kendisi ve ölçüleri `sahne/edge.ts` içindedir; burası penceresini açar, ne zaman yanacağını söyler.
 * Penceresi ana pencereyle aynı süreçte yaşar, yalnızca konuşurken görünür ve susunca kapanır.
 */
export class EdgeLight {
  private page?: Window | undefined;
  private ready = false;
  private speaking = false;
  private light?: Light | undefined;
  private beat?: ReturnType<typeof setTimeout> | undefined;
  private bye?: ReturnType<typeof setTimeout>;

  constructor(
    private bridge: Pick<Bridge, "edgeShow">,
    private state: () => { on: boolean; level: number; color: Rgb; slow: boolean },
  ) {}

  tell(phase: Phase): void {
    this.speaking = phase === "speaking";
    this.update();
  }

  /** Öndeki pencere ya da ayar değişince de çağrılır. */
  update(): void {
    if (this.beat || !this.speaking || !this.state().on) return;
    clearTimeout(this.bye);
    if (!this.page || this.page.closed) return this.open();
    if (!this.ready) return;
    void this.bridge.edgeShow(true);
    this.tick();
  }

  private open(): void {
    const page = window.open("isik.html", "_blank");
    if (!page) return;
    this.page = page;
    this.ready = false;
    page.addEventListener("DOMContentLoaded", () => {
      if (page !== this.page) return;
      this.ready = true;
      this.light = new Light(page.document.getElementById("kenar")!);
      this.update();
    }, { once: true });
    // Söz, sayfa açılmadan bittiyse pencere açık kalmasın.
    this.later();
  }

  private later(): void {
    clearTimeout(this.bye);
    this.bye = setTimeout(() => {
      this.page?.close();
      this.page = undefined;
    }, KEEP_MS);
  }

  private tick(): void {
    const { light, page } = this;
    const { on, level, slow, color } = this.state();
    const seconds = 1 / (slow ? EDGE.slow : EDGE.frames);
    let dark = true;
    if (light && page && !page.closed) {
      Object.assign(light, { lit: this.speaking && on, level, color, calm: matchMedia("(prefers-reduced-motion: reduce)").matches });
      dark = light.step(seconds);
    }
    if (!dark) {
      clearTimeout(this.bye);
      this.beat = setTimeout(() => this.tick(), seconds * 1000);
      return;
    }
    this.beat = undefined;
    void this.bridge.edgeShow(false);
    this.later();
  }
}
