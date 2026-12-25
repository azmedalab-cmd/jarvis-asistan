import type { Phase } from "./assistant";
import type { Bridge } from "../electron/preload";
import type { Pace } from "./core/activity";
import type { Settings } from "./core/types";

/** Saniyede bu kadar kez güncellenir; oyunda ve tam ekranda seyrek. */
const FRAMES = 15;
const SLOW_FRAMES = 6;
/**
 * Işığın bütün ölçüleri. Kullanıcı denedikten sonra seçti: dört kenarda eşit, kısık ve sığ.
 * `quiet` ve `loud`: ses yokken ve en yüksekken saydamlık. `calm`: az hareket istenince değişmeyen saydamlık.
 * `deep`: ekranın kısa kenarının yüzdesi. Işık içeri doğru hızla azalır (`isik.html`): kısıkken ~%3'ü, en yüksek seste
 * tamamı seçilir; bu yüzden derinlik ayrıca değiştirilmez.
 */
export const EDGE = { quiet: 0.1, loud: 0.38, calm: 0.2, deep: 4.5 } as const;
/** Susunca pencere bir süre gizli bekler: art arda cevaplarda yeniden açılmasın. */
const KEEP_MS = 20_000;

/**
 * Işık şimdi yanabilir mi? Yalnızca başka bir program öndeyken; oyunda ve tam ekranda yalnızca kullanıcı istediyse.
 * `front`: Velmor'un kendi penceresi önde
 */
export const edgeAllowed = (edgeLight: Settings["edgeLight"], front: boolean, pace: Pace): boolean => !front && (edgeLight === "games" || (edgeLight === "on" && pace === "full"));

/** Bir sonraki saydamlık: sesle hızla yükselir, yavaş söner. `still`: kullanıcı hareket istemiyor */
export function nextGlow(now: number, on: boolean, level: number, seconds: number, still = false): number {
  const to = on ? (still ? EDGE.calm : EDGE.quiet + (EDGE.loud - EDGE.quiet) * Math.min(1, Math.max(0, level))) : 0;
  const next = now + (to - now) * Math.min(1, seconds * (to > now ? 10 : 5));
  return next < 0.008 && !on ? 0 : next;
}

/**
 * Ekran kenarı ışığı: başka bir program öndeyken Velmor konuşunca ekranın dört kenarı sesiyle birlikte, açık modun renginde hafifçe ışır.
 * Penceresi ana pencereyle aynı süreçte yaşar, yalnızca konuşurken görünür ve susunca kapanır.
 */
export class EdgeLight {
  private page?: Window | undefined;
  private ready = false;
  private speaking = false;
  private glow = 0;
  private painted = "";
  private beat?: ReturnType<typeof setTimeout> | undefined;
  private bye?: ReturnType<typeof setTimeout>;

  constructor(
    private bridge: Pick<Bridge, "edgeShow">,
    private state: () => { on: boolean; level: number; color: string; slow: boolean },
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
    this.page.document.documentElement.style.setProperty("--deep", `${EDGE.deep}vmin`);
    this.paint();
    void this.bridge.edgeShow(true);
    this.tick();
  }

  private open(): void {
    const page = window.open("isik.html", "_blank");
    if (!page) return;
    this.page = page;
    this.painted = "";
    this.ready = false;
    page.addEventListener("DOMContentLoaded", () => {
      if (page !== this.page) return;
      this.ready = true;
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

  /** Mod konuşurken açılır ya da kapanırsa renk yavaşça geçer (`isik.html`). */
  private paint(): void {
    const { color } = this.state();
    if (this.painted === color) return;
    this.painted = color;
    this.page?.document.documentElement.style.setProperty("--c", color);
  }

  private tick(): void {
    const { on, level, slow } = this.state();
    const seconds = 1 / (slow ? SLOW_FRAMES : FRAMES);
    const lit = this.speaking && on;
    this.paint();
    this.glow = nextGlow(this.glow, lit, level, seconds, matchMedia("(prefers-reduced-motion: reduce)").matches);
    for (const side of this.page?.document.querySelectorAll<HTMLElement>("i") ?? []) side.style.opacity = this.glow.toFixed(3);
    if (this.glow && this.page && !this.page.closed) {
      clearTimeout(this.bye);
      this.beat = setTimeout(() => this.tick(), seconds * 1000);
      return;
    }
    this.glow = 0;
    this.beat = undefined;
    void this.bridge.edgeShow(false);
    this.later();
  }
}
