import { screen, type BrowserWindow, type BrowserWindowConstructorOptions } from "electron";

const SIZE = { width: 76, height: 76 };
/** İlk yeri: ana ekranın sağ alt köşesinden bu kadar içeride */
const MARGIN = 28;

export const ORB_OPTIONS: BrowserWindowConstructorOptions = {
  ...SIZE,
  frame: false,
  transparent: true,
  backgroundColor: "#00000000",
  show: false,
  // Tıklanınca kullanıcının yazdığı pencerenin odağını almaz.
  focusable: false,
  skipTaskbar: true,
  resizable: false,
  minimizable: false,
  maximizable: false,
  fullscreenable: false,
  hasShadow: false,
  alwaysOnTop: true,
  title: "Velmor",
  minWidth: SIZE.width,
  minHeight: SIZE.height,
};

/** Kendi sayfası dışında hiçbir yere gidemez, pencere açamaz. */
export function onlyPage(w: BrowserWindow, page: string): void {
  w.webContents.on("will-navigate", (e) => e.url !== page && e.preventDefault());
  w.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
}

type Place = { x: number; y: number };

/** Masaüstünde yüzen kürenin penceresi; sayfasını arayüz açar (`src/orb.ts`). */
export class OrbWindow {
  private win?: BrowserWindow;
  private grip?: Place;

  adopt(w: BrowserWindow, page: string): void {
    this.win?.destroy();
    this.win = w;
    w.setAlwaysOnTop(true, "screen-saver");
    onlyPage(w, page);
    w.on("closed", () => this.win === w && (this.win = undefined));
  }

  /** Verilen yere koyar; ekran çıkarılmışsa en yakın ekrana çeker. */
  place(at?: Place | null): Place | null {
    if (!this.win) return null;
    const known = at && Number.isFinite(at.x) && Number.isFinite(at.y) ? { x: Math.round(at.x), y: Math.round(at.y) } : null;
    const area = (known ? screen.getDisplayNearestPoint(known) : screen.getPrimaryDisplay()).workArea;
    const right = area.x + area.width - SIZE.width;
    const bottom = area.y + area.height - SIZE.height;
    const spot = {
      x: Math.min(right, Math.max(area.x, known?.x ?? right - MARGIN)),
      y: Math.min(bottom, Math.max(area.y, known?.y ?? bottom - MARGIN)),
    };
    // Boyut her seferinde verilir: ölçekli ekranlarda yalnızca yer değiştirmek pencereyi büyütüyor.
    this.win.setBounds({ ...spot, ...SIZE });
    return spot;
  }

  drag(step: "start" | "move" | "end"): Place | null {
    if (!this.win) return null;
    const mouse = screen.getCursorScreenPoint();
    const now = this.win.getBounds();
    if (step === "start") this.grip = { x: mouse.x - now.x, y: mouse.y - now.y };
    if (!this.grip) return null;
    const to = { x: mouse.x - this.grip.x, y: mouse.y - this.grip.y };
    if (step === "end") {
      this.grip = undefined;
      return this.place(to);
    }
    if (step === "move") this.win.setBounds({ ...to, ...SIZE });
    return null;
  }

  show(on: boolean): void {
    if (on) this.win?.showInactive();
    else this.win?.hide();
  }

  /** Bağlı ekranlar değişince görünmeyen yerde kalmasın. */
  settle(): void {
    if (this.win) this.place(this.win.getBounds());
  }

  close(): void {
    this.win?.destroy();
    this.win = undefined;
  }
}
