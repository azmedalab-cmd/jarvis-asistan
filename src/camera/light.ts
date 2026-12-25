import { isikliEl, type Nokta } from "./isikli-el";

/**
 * Kamera görüntüsü yerine çizilen ışıklı eller: Atölye, oyunlar ve ana ekran aynı eli kullanır. Çizimin kendisi
 * `isikli-el.ts` içindedir; burada elin belirmesi, sönmesi ve parmaklar birleşince parlaması yumuşatılır.
 */
export interface LitHand {
  /** El görüntüde kaldığı sürece değişmez. */
  id: number;
  /** 21 nokta, tuvalin biriminde */
  points: readonly Nokta[];
  /** Baş ve işaret parmağı birleşik */
  pinch: boolean;
  /** El bir an görünmüyor ya da emin olunmuyor: soluk çizilir. */
  faint: boolean;
}

interface Shown {
  points: Nokta[];
  glow: number;
  fade: number;
}

/** El bu sürelerde belirir, söner ve parlar (saniye). */
const FADE = 0.09;
const GLOW = 0.05;
const FAINT = 0.38;
/**
 * Son 30 karenin ortalaması bu süreyi 60 kare boyunca aşarsa bilgisayar yetişemiyordur: elin yalnızca dış hattı çizilir.
 * Model yüklenirken görülen birkaç uzun kare bunu başlatmaz.
 */
const SLOW = { ms: 20, frames: 30, lasts: 60, hitch: 50 };

export class LightHands {
  private shown = new Map<number, Shown>();
  private last = 0;
  private frames = 0;
  private mean = 0;
  private over = 0;
  private slow = false;

  /** `ease`: noktalar yeni yerine bu sürede yumuşakça varır (saniye). Yeri her karede tahmin edilen elde 0 verilir. */
  constructor(private readonly ease = 0, private readonly live = true) {}

  /** Sade el: bilgisayar yetişemiyorsa ya da öne başka bir iş geçtiyse. Yavaşlık bir kez görülünce ekran kapanana kadar sürer; el gidip gelmesin. */
  get plain(): boolean {
    const pace = typeof document === "undefined" ? undefined : document.body?.dataset.pace;
    return this.slow || (pace ?? "full") !== "full";
  }

  /** Art arda gelen kareler sayılır; el yokken geçen süre yavaşlık değildir. */
  private clock(gap: number): void {
    if (gap <= 0 || gap > 250) return void (this.frames = this.mean = this.over = 0);
    this.mean += (Math.min(gap, SLOW.hitch) - this.mean) / Math.min(++this.frames, SLOW.frames);
    this.over = this.mean > SLOW.ms ? this.over + 1 : 0;
    if (this.over >= SLOW.lasts) this.slow = true;
  }

  /** Her karede bir kez çağrılır. Sönmekte olan el varsa `true`: çizmeyi sürdürün. */
  draw(g: CanvasRenderingContext2D, hands: readonly LitHand[], now: number): boolean {
    const shown = this.step(hands, now);
    for (const s of shown.values()) isikliEl(g, s.points, { parlak: s.glow, soluk: s.fade, sade: this.plain });
    return shown.size > 0;
  }

  /** Elleri bu ana getirir: çizilecek yerleri, parlaklıkları ve solukluklarıyla */
  step(hands: readonly LitHand[], now: number): ReadonlyMap<number, Shown> {
    const dt = Math.min(0.1, Math.max(0, now - this.last) / 1000);
    if (this.live) this.clock(now - this.last);
    this.last = now;
    const toward = (from: number, to: number, time: number) => (Math.abs(to - from) < 0.01 ? to : from + (to - from) * (1 - Math.exp(-dt / time)));
    const seen = new Set<number>();
    for (const { id, points, pinch, faint } of hands) {
      if (points.length !== 21) continue;
      seen.add(id);
      const s = this.shown.get(id);
      if (!s) {
        // Uzun aradan sonraki ilk karede geçen süre büyüktür; yeni el birden parlamasın.
        this.shown.set(id, { points: points.map(({ x, y }) => ({ x, y })), glow: 0, fade: 0.1 });
        continue;
      }
      const k = this.ease ? 1 - Math.exp(-dt / this.ease) : 1;
      s.points.forEach((p, i) => {
        p.x += (points[i]!.x - p.x) * k;
        p.y += (points[i]!.y - p.y) * k;
      });
      s.glow = toward(s.glow, +pinch, GLOW);
      s.fade = toward(s.fade, faint ? FAINT : 1, FADE);
    }
    for (const [id, s] of this.shown) {
      if (!seen.has(id) && (s.fade = toward(s.fade, 0, FADE)) === 0) this.shown.delete(id);
    }
    return this.shown;
  }

  clear(): void {
    this.shown.clear();
    this.frames = this.mean = this.over = 0;
    this.slow = false;
  }
}

/** Elin tuvali (piksel) ve şeklinin yeniden çizilme aralığı: kamera da saniyede ~30 kare verir. */
const SHEET = 360;
const SHAPE_MS = 30;

interface Sheet {
  canvas: HTMLCanvasElement;
  g: CanvasRenderingContext2D;
  at: number;
  /** Şekil çizildiğinde elin ortası, tuvalin sol üst köşesi ve ekranın bir birimine düşen tuval pikseli */
  mid: Nokta;
  corner: Nokta;
  zoom: number;
}

const middle = (points: readonly Nokta[]): Nokta => ({ x: points.reduce((sum, p) => sum + p.x, 0) / points.length, y: points.reduce((sum, p) => sum + p.y, 0) / points.length });

/**
 * Yazıların ve düğmelerin üstünde duran, tıklamayı geçiren eller. Noktalar katmana oranla (0-1) verilir. Pencere boyunda
 * bir tuval her karede silinip çizilmez: her elin kendi boyunda küçük bir tuvali vardır, aradaki karelerde o yalnızca kayar.
 */
export class HandLayer {
  readonly root = document.createElement("div");
  private readonly lights: LightHands;
  private sheets = new Map<number, Sheet>();
  private size = { w: 0, h: 0 };
  private sizedAt = -Infinity;

  /** `live`: el her ekran karesinde çizilir; bilerek seyrek çizilen el yavaşlık sayılmasın. */
  constructor(className: string, ease = 0, live = true) {
    this.root.className = `light-hands ${className}`;
    this.root.ariaHidden = "true";
    this.lights = new LightHands(ease, live);
  }

  draw(hands: readonly LitHand[], now: number): boolean {
    if (!hands.length && !this.sheets.size) return false;
    // Boyu her karede sormak sayfayı yeniden düzenletir.
    if (now - this.sizedAt > 500) {
      this.size = { w: this.root.clientWidth, h: this.root.clientHeight };
      this.sizedAt = now;
    }
    const { w, h } = this.size;
    const shown = this.lights.step(hands.map((x) => ({ ...x, points: x.points.map((p) => ({ x: p.x * w, y: p.y * h })) })), now);
    for (const [id, sheet] of this.sheets) {
      if (shown.has(id)) continue;
      sheet.canvas.remove();
      sheet.canvas.width = 0;
      this.sheets.delete(id);
    }
    for (const [id, s] of shown) {
      const sheet = this.sheets.get(id) ?? this.add(id);
      const mid = middle(s.points);
      if (now - sheet.at >= SHAPE_MS) this.shape(sheet, s, mid, now);
      const { style } = sheet.canvas;
      style.opacity = String(Math.round(s.fade * 100) / 100);
      style.transform = `translate(${(sheet.corner.x + mid.x - sheet.mid.x).toFixed(1)}px, ${(sheet.corner.y + mid.y - sheet.mid.y).toFixed(1)}px) scale(${(1 / sheet.zoom).toFixed(4)})`;
    }
    return shown.size > 0;
  }

  private add(id: number): Sheet {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = SHEET;
    this.root.append(canvas);
    const sheet: Sheet = { canvas, g: canvas.getContext("2d")!, at: -Infinity, mid: { x: 0, y: 0 }, corner: { x: 0, y: 0 }, zoom: 1 };
    this.sheets.set(id, sheet);
    return sheet;
  }

  private shape(sheet: Sheet, { points, glow }: Shown, mid: Nokta, now: number): void {
    const [xs, ys] = [points.map((p) => p.x), points.map((p) => p.y)];
    const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    // Kenarda, elin dış hattına ve ışımasına yer kalır.
    const long = Math.max(Math.hypot(points[9]!.x - points[0]!.x, points[9]!.y - points[0]!.y), 1.35 * Math.hypot(points[5]!.x - points[17]!.x, points[5]!.y - points[17]!.y));
    const side = Math.max(right - left, bottom - top) + long;
    if (!(side > 0)) return;
    const corner = { x: (left + right - side) / 2, y: (top + bottom - side) / 2 };
    // Küçük el tuvalin yalnızca kendi boyu kadarını kullanır; küçültülerek basılırsa çizgisi incelip kaybolur.
    const zoom = Math.min(SHEET / side, 1.25, devicePixelRatio);
    const { g } = sheet;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, SHEET, SHEET);
    g.setTransform(zoom, 0, 0, zoom, -corner.x * zoom, -corner.y * zoom);
    isikliEl(g, points, { parlak: glow, sade: this.lights.plain });
    Object.assign(sheet, { at: now, mid, corner, zoom });
  }

  /** Tuvaller ekran kartındaki belleğini hemen bırakır. */
  drop(): void {
    this.lights.clear();
    for (const { canvas } of this.sheets.values()) {
      canvas.remove();
      canvas.width = 0;
    }
    this.sheets.clear();
  }
}
