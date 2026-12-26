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
/** Pilot'un imlecinden küreye haber: `to`ya uçuyor (kürenin ortasına göre; `first`: küreden şimdi çıkıyor) ya da döndü */
export type OrbLight = { to: Place; first: boolean } | { caught: boolean };
/** Arayüz V'nin yerini bu sürede (ms) söylemezse imleç, öne dönük taşınkinden çıkar. */
const ANSWER_MS = 80;
/** Öne dönük taşta V'nin dibi, kürenin ortasının bu kadar altındadır (`src/sahne/stone.ts`, `dipOf`); imleç oraya konar. */
const DIP = 18;

/** Masaüstünde yüzen kürenin penceresi; sayfasını arayüz açar (`src/orb.ts`). Pilot'un imlecinin de yuvasıdır (`Nest`). */
export class OrbWindow {
  private win?: BrowserWindow;
  private grip?: Place;
  private answer?: ((from: Place) => void) | undefined;

  constructor(private tell: (news: OrbLight) => void) {}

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

  // ---- Pilot'un imleci (`pilot.ts`) kürenin V'sidir: oyuğundan çıkar, oyuğuna döner. ----

  /** Kürenin ortası; küre ekranda değilse boştur. */
  private middle(): Place | null {
    if (!this.win?.isVisible()) return null;
    const { x, y } = this.win.getBounds();
    return { x: x + SIZE.width / 2, y: y + SIZE.height / 2 };
  }
  /** İmlecin konacağı yer: V'nin dibi; küre ekranda değilse boştur. */
  at(): Place | null {
    const at = this.middle();
    return at && { x: at.x, y: at.y + DIP };
  }
  /** İmleç `to`ya uçuyor: taş ona döner. */
  follow(to: Place, first = false): void {
    const at = this.middle();
    if (at) this.tell({ to: { x: to.x - at.x, y: to.y - at.y }, first });
  }
  /** V'yi yola çıkarır; çıktığı yeri verir. */
  leave(to: Place): Promise<Place | null> {
    const at = this.middle();
    if (!at) return Promise.resolve(null);
    return new Promise((done) => {
      const late = setTimeout(() => done(this.at()), ANSWER_MS);
      this.answer = (from) => {
        clearTimeout(late);
        done({ x: at.x + from.x, y: at.y + from.y });
      };
      this.follow(to, true);
    });
  }
  /** V'nin dibi, kürenin ortasına göre `from` noktasındaydı. */
  left(from: Place): void {
    const most = SIZE.width / 2;
    if (Math.abs(from?.x) <= most && Math.abs(from?.y) <= most) this.answer?.(from);
    this.answer = undefined;
  }
  /** İmleç küreye döndü; `caught` değilse yolda söndü. */
  back(caught: boolean): void {
    this.tell({ caught });
  }
}
