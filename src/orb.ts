import type { Phase } from "./assistant";
import type { Bridge } from "../electron/preload";
import type { ReactorState } from "./reactor";
import { colorOf } from "./look-settings";
import { figureOf, skinKey, type Figure } from "./velmor";
import { translated } from "./i18n";

/**
 * Masaüstünde yüzen küre: her zaman üstte duran küçük Velmor. Tıklanınca dinler (cevap sırasında susturur), sürüklenir,
 * sağ tıklanınca Velmor'un penceresi açılır. Penceresi ana pencereyle aynı süreçte açılır, bu yüzden ayrı bir tarayıcı
 * süreci kadar bellek istemez. Reaktör görünüşü `public/kure.html` içindedir, öbürleri sayfadaki tuvale çizilir.
 */
const PLACE_KEY = "jarvis.kure";
/** Bundan az oynayan basış tıklamadır (nokta). */
const DRAG = 5;
/** Küre saniyede bu kadar kez çizilir; yalnızca dinlerken, düşünürken ve konuşurken. */
const FRAMES = 12;
const MOVING: Phase[] = ["hearing", "thinking", "speaking"];

const HINT: Record<Phase, string> = translated({
  off: "Mikrofon kapalı. Tıklayınca dinler.",
  lost: "Mikrofona ulaşamıyorum.",
  waiting: "Tıklayınca dinler, sürükleyince yer değiştirir. Sağ tık pencereyi açar.",
  hearing: "Sizi dinliyorum.",
  thinking: "Düşünüyorum. Durdurmak için tıklayın.",
  speaking: "Konuşuyorum. Susturmak için tıklayın.",
});

type Place = { x: number; y: number };
function savedPlace(): Place | null {
  try {
    const p = JSON.parse(localStorage.getItem(PLACE_KEY) ?? "null");
    return Number.isFinite(p?.x) && Number.isFinite(p?.y) ? { x: p.x, y: p.y } : null;
  } catch {
    return null;
  }
}

export class Orb {
  private page?: Window;
  private phase: Phase = "off";
  private shown = false;
  private beat?: ReturnType<typeof setInterval>;
  /** Reaktör dışındaki görünüşlerde sayfadaki tuvale çizilir. */
  private figure?: Figure | undefined;
  private worn = "";

  constructor(
    private bridge: Pick<Bridge, "orbPlace" | "orbDrag" | "orbShow" | "show">,
    private talk: () => unknown,
    private state: () => Pick<ReactorState, "skin" | "level"> & { camera: boolean },
  ) {}

  /** `on`: ayarda açık mı · `rest`: oyun ya da tam ekran uygulama önde, küre çekilsin */
  update(on: boolean, rest: boolean): void {
    if (!on) {
      this.page?.close();
      this.page = undefined;
      this.shown = false;
      this.move();
      return;
    }
    if (!this.page || this.page.closed) return rest ? undefined : this.open();
    this.show(!rest);
  }

  tell(phase: Phase): void {
    this.phase = phase;
    this.draw();
  }

  private open(): void {
    // Adsız açılır: sayfa yenilenirken kapanmakta olan eski küre aynı adla yeniden kullanılmasın.
    const page = window.open("kure.html", "_blank");
    if (!page) return;
    this.page = page;
    page.addEventListener("DOMContentLoaded", () => this.ready(page), { once: true });
  }

  private ready(page: Window): void {
    const button = page.document.querySelector("button");
    if (!button || page !== this.page) return;
    let from: Place | null = null;
    let dragging = false;
    button.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      from = { x: e.screenX, y: e.screenY };
      dragging = false;
      button.setPointerCapture(e.pointerId);
      void this.bridge.orbDrag("start");
    });
    button.addEventListener("pointermove", (e) => {
      if (!from) return;
      dragging ||= Math.hypot(e.screenX - from.x, e.screenY - from.y) > DRAG;
      if (dragging) void this.bridge.orbDrag("move");
    });
    const drop = async (e: PointerEvent) => {
      if (!from) return;
      from = null;
      if (!dragging) return void (e.type === "pointerup" && this.talk());
      const at = await this.bridge.orbDrag("end");
      if (at) localStorage.setItem(PLACE_KEY, JSON.stringify(at));
    };
    button.addEventListener("pointerup", (e) => void drop(e));
    button.addEventListener("pointercancel", (e) => void drop(e));
    page.document.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      void this.bridge.show();
    });
    this.draw();
    void this.bridge.orbPlace(savedPlace()).then(() => this.show(true));
  }

  private show(on: boolean): void {
    if (on === this.shown) return;
    this.shown = on;
    this.draw();
    void this.bridge.orbShow(on);
  }

  private draw(): void {
    const { body } = this.page?.document ?? {};
    if (!body) return;
    body.dataset.phase = this.phase;
    const button = body.querySelector("button");
    if (button) button.title = HINT[this.phase];
    const { skin, camera } = this.state();
    body.dataset.camera = camera ? "on" : "";
    body.dataset.look = skin.look === "reactor" ? "" : skin.look === "velmor" ? "velmor" : "ultron";
    const color = colorOf(skin);
    for (const name of ["--arc", "--ember"]) color ? body.style.setProperty(name, color) : body.style.removeProperty(name);
    if (this.worn !== skinKey(skin)) {
      this.worn = skinKey(skin);
      this.figure = figureOf(skin, true);
    }
    if (this.figure) {
      // Beklerken hareket yoktur: yeni hâline bir kerede geçer.
      if (!MOVING.includes(this.phase)) for (let i = 0; i < 25; i++) this.figure.step(this.phase, 0, false, 0.08, true);
      this.paint();
    }
    this.move();
  }

  private paint(): void {
    const canvas = this.page?.document.querySelector("canvas");
    if (!canvas || !this.figure) return;
    const size = Math.round(canvas.clientWidth * (this.page!.devicePixelRatio || 1));
    if (canvas.width !== size) canvas.width = canvas.height = size;
    const g = canvas.getContext("2d")!;
    g.clearRect(0, 0, size, size);
    this.figure.draw(g, size, size);
  }

  private tick(): void {
    if (this.figure) {
      this.figure.step(this.phase, this.state().level, false, 1 / FRAMES);
      this.paint();
    } else this.page?.document.body?.style.setProperty("--t", (performance.now() / 1000).toFixed(2));
  }

  private move(): void {
    const on = this.shown && MOVING.includes(this.phase) && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (on === !!this.beat) return;
    clearInterval(this.beat);
    this.beat = on ? setInterval(() => this.tick(), 1000 / FRAMES) : undefined;
  }
}
