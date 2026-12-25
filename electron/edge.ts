import { screen, type BrowserWindow, type BrowserWindowConstructorOptions } from "electron";
import { onlyPage } from "./orb";

export const EDGE_OPTIONS: BrowserWindowConstructorOptions = {
  frame: false,
  transparent: true,
  backgroundColor: "#00000000",
  show: false,
  focusable: false,
  skipTaskbar: true,
  resizable: false,
  movable: false,
  fullscreenable: false,
  hasShadow: false,
  alwaysOnTop: true,
  enableLargerThanScreen: true,
  title: "Velmor",
};

/** Ekran kenarı ışığının penceresi: ekranı kaplar, tıklamaları geçirir, odağı almaz. Sayfasını arayüz açar (`src/edge.ts`). */
export class EdgeWindow {
  private win?: BrowserWindow;

  adopt(w: BrowserWindow, page: string): void {
    this.win?.destroy();
    this.win = w;
    w.setIgnoreMouseEvents(true);
    w.setAlwaysOnTop(true, "screen-saver");
    onlyPage(w, page);
    w.on("closed", () => this.win === w && (this.win = undefined));
  }

  /** Farenin bulunduğu ekranda görünür: kullanıcı oraya bakıyordur. */
  show(on: boolean): void {
    if (!this.win) return;
    if (!on) return this.win.hide();
    const { bounds } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    // Ölçeği farklı ekrana geçerken ilk boyut eski ekranın ölçeğiyle hesaplanır; ikincisi doğrusunu verir.
    this.win.setBounds(bounds);
    this.win.setBounds(bounds);
    this.win.showInactive();
  }

  close(): void {
    this.win?.destroy();
    this.win = undefined;
  }
}
