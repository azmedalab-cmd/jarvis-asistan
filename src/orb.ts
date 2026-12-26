import type { Phase } from "./assistant";
import type { Bridge } from "../electron/preload";
import type { ReactorState } from "./reactor";
import { colorOf } from "./look-settings";
import { ORB, OrbFace, type OrbTask } from "./sahne/orb";
import { figureOf, skinKey, type Figure } from "./velmor";
import { translated } from "./i18n";

/**
 * Masaüstünde yüzen küre: her zaman üstte duran küçük Velmor. Tıklanınca dinler (cevap sırasında susturur), sürüklenir,
 * sağ tıklanınca Velmor'un penceresi açılır. Penceresi ana pencereyle aynı süreçte açılır, bu yüzden ayrı bir tarayıcı
 * süreci kadar bellek istemez. Velmor'un gözü (`sahne/orb.ts`) ve Ultron sayfadaki tuvale çizilir, reaktör
 * `public/kure.html` içindedir. Saniyede en çok `ORB.frames` kez çizilir; hareketi bitince saati durur.
 */
const PLACE_KEY = "jarvis.kure";
/** Bundan az oynayan basış tıklamadır (nokta). */
const DRAG = 5;
/** Ultron ve reaktör yalnızca bu hâllerde kıpırdar. */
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

interface OrbState extends Pick<ReactorState, "skin" | "level"> {
  camera: boolean;
  /** Açık modun ışığı: kenarı o renkte olur. */
  light?: readonly [number, number, number] | undefined;
}

export class Orb {
  private page?: Window | undefined;
  private phase: Phase = "off";
  /** Küre ekranda olmalı mı; sayfa daha açılıyorsa açılınca bakılır. */
  private wanted = false;
  private shown = false;
  /** Ayardan kapatıldı: çekilince penceresi de kapanır. */
  private closing = false;
  private beat?: ReturnType<typeof setInterval> | undefined;
  /** Çizilecek hareket kalmadı; saat sıradaki vuruşta durur. */
  private rested = true;
  private face?: OrbFace | undefined;
  private figure?: Figure | undefined;
  private worn = "";
  /** Tutulup sürüklenirken farenin yeri: şimdi ve son çizimde */
  private grip?: { now: Place; last: Place } | undefined;
  /** Pilot'un imlecinin yönü; imleç küredeyken boş */
  private aim?: Place | undefined;

  constructor(
    private bridge: Pick<Bridge, "orbPlace" | "orbDrag" | "orbShow" | "orbLeft" | "onOrbLight" | "show">,
    private talk: () => unknown,
    private state: () => OrbState,
  ) {
    bridge.onOrbLight((news) => ("to" in news ? this.follow(news.to, news.first) : this.take(news.caught)));
  }

  /** `on`: ayarda açık mı · `rest`: oyun ya da tam ekran uygulama önde, küre çekilsin */
  update(on: boolean, rest: boolean): void {
    this.wanted = on && !rest;
    if (!this.page || this.page.closed) return this.wanted ? this.open() : undefined;
    this.closing = !on;
    this.show(this.wanted);
    this.draw();
  }

  tell(phase: Phase): void {
    this.phase = phase;
    this.face?.tell(phase);
    this.draw();
  }
  /** Hatırlatma, onay ve biten iş; yalnızca Velmor'un gözü gösterir. */
  work(task: OrbTask | "release"): void {
    if (task === "release") this.face?.release();
    else this.face?.work(task);
    this.draw();
  }

  private open(): void {
    // Adsız açılır: sayfa yenilenirken kapanmakta olan eski küre aynı adla yeniden kullanılmasın.
    const page = window.open("kure.html", "_blank");
    if (!page) return;
    this.page = page;
    this.shown = this.closing = false;
    this.worn = "";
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
      this.face?.press(true);
      this.wake();
    });
    button.addEventListener("pointermove", (e) => {
      const now = { x: e.screenX, y: e.screenY };
      if (!from) this.face?.look({ x: (2 * e.offsetX) / button.offsetWidth - 1, y: (2 * e.offsetY) / button.offsetHeight - 1 });
      else {
        dragging ||= Math.hypot(now.x - from.x, now.y - from.y) > DRAG;
        if (!dragging) return;
        this.grip = { now, last: this.grip?.last ?? from };
        void this.bridge.orbDrag("move");
      }
      this.wake();
    });
    button.addEventListener("pointerleave", () => {
      this.face?.look(this.aim);
      this.wake();
    });
    const drop = async (e: PointerEvent) => {
      if (!from) return;
      from = null;
      this.grip = undefined;
      this.face?.press(false);
      this.face?.drag(0, 0);
      this.wake();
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
    this.dress();
    void this.bridge.orbPlace(savedPlace()).then(() => this.show(this.wanted));
  }

  /** Belirirken önce penceresi gelir; çekilirken penceresi, çizimi bitince gizlenir (`tick`). */
  private show(on: boolean): void {
    if (on === this.shown) return void (!on && this.closing && !this.beat && this.hide());
    this.shown = on;
    this.face?.show(on);
    if (on) void this.bridge.orbShow(true);
    this.wake();
  }
  private hide(): void {
    if (!this.closing) return void this.bridge.orbShow(false);
    this.page?.close();
    this.page = undefined;
  }

  // ---- Pilot'un imleci kürenin ışığıdır: ondan çıkar, ona döner. ----

  /** İmleç `to`ya uçuyor (kürenin ortasına göre, nokta): göz onu izler. `first`: küreden şimdi çıkıyor */
  private follow(to: Place, first: boolean): void {
    // Yakına daha az, uzağa daha çok döner.
    const far = Math.hypot(to.x, to.y) + 160;
    this.aim = { x: to.x / far, y: to.y / far };
    this.face?.look(this.aim);
    if (first) void this.bridge.orbLeft(this.face?.send() ?? { x: 0, y: 0 });
    this.wake();
  }
  private take(caught: boolean): void {
    this.aim = undefined;
    this.face?.take(caught);
    this.wake();
  }

  // ---- Çizim ----

  private draw(): void {
    this.dress();
    if (this.shown) this.wake();
  }

  /** Hâli, görünüşü ve rengi sayfaya yazar. */
  private dress(): void {
    const { body } = this.page?.document ?? {};
    if (!body) return;
    const { skin, camera, light } = this.state();
    body.dataset.phase = this.phase;
    body.dataset.camera = camera ? "on" : "";
    body.dataset.look = skin.look === "reactor" ? "" : skin.look === "velmor" ? "velmor" : "ultron";
    const button = body.querySelector("button");
    if (button) button.title = HINT[this.phase];
    const color = colorOf(skin);
    for (const name of ["--arc", "--ember"]) color ? body.style.setProperty(name, color) : body.style.removeProperty(name);
    if (this.worn !== skinKey(skin)) {
      this.worn = skinKey(skin);
      this.face = skin.look === "velmor" ? new OrbFace(this.phase) : undefined;
      this.figure = this.face ? undefined : figureOf(skin, true);
      this.face?.show(this.shown);
    }
    if (this.face) this.face.tint = light;
  }

  /** Yeni bir haber var: saat durmuşsa yeniden kurulur. Sık gelen haber çizimi sıklaştırmaz. */
  private wake(): void {
    if (!this.page) return;
    this.rested = false;
    if (this.beat) return;
    this.beat = setInterval(() => this.tick(), 1000 / ORB.frames);
    this.tick();
  }

  private tick(): void {
    if (this.rested) {
      clearInterval(this.beat);
      this.beat = undefined;
      if (!this.shown) this.hide();
      return;
    }
    const { face, figure, phase, grip } = this;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const { level } = this.state();
    if (face) {
      face.calm = still;
      if (grip) {
        face.drag(grip.now.x - grip.last.x, grip.now.y - grip.last.y);
        grip.last = grip.now;
      }
      this.rested = face.frame(level);
    } else {
      const moving = this.shown && !still && MOVING.includes(phase);
      this.rested = !moving;
      // Beklerken hareket yoktur: yeni hâline bir kerede geçer.
      if (moving) figure?.step(phase, level, false, 1 / ORB.frames);
      else for (let i = 0; i < 25; i++) figure?.step(phase, 0, false, 0.08, true);
      if (!figure && moving) this.page?.document.body?.style.setProperty("--t", (performance.now() / 1000).toFixed(2));
    }
    this.paint();
  }

  private paint(): void {
    const canvas = this.page?.document.querySelector("canvas");
    const g = canvas?.getContext("2d");
    if (!canvas || !g || !(this.face ?? this.figure)) return;
    const size = Math.round(canvas.clientWidth * (this.page!.devicePixelRatio || 1));
    if (canvas.width !== size) canvas.width = canvas.height = size;
    if (this.face) return this.face.draw(g, size);
    g.clearRect(0, 0, size, size);
    this.figure!.draw(g, size, size);
  }
}
