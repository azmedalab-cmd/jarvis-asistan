import type { PlacedWindow, Spot, WindowHands, WindowMove } from "../src/core/layout";
import { list } from "./activity";
import type { Agent } from "./windows";

/** Pencerenin Windows'taki yeri; geri alırken olduğu gibi verilir. */
interface Raw {
  hwnd: string;
  pid: number;
  title: string;
  process: string;
  description: string;
  state: "normal" | "min" | "max";
  /** Ekranının ortası, gerçek piksel */
  mx: number;
  my: number;
  x: number;
  y: number;
  w: number;
  h: number;
  place: number[];
}
interface Screens {
  /** Ekranın ortası, gerçek piksel; bağlı değilse `null` */
  middleOf(id: string): { x: number; y: number } | null;
  ids(): string[];
}

const UNDOS = 10;
const spotOf = (s: Spot): Spot | null => {
  const v = [s?.x, s?.y, s?.w, s?.h];
  return v.every((n) => typeof n === "number" && n >= 0 && n <= 1) && s.w >= 0.1 && s.h >= 0.1 && s.x + s.w <= 1.001 && s.y + s.h <= 1.001 ? s : null;
};

/** Pencereleri okur ve yerleştirir. Velmor'un kendi penceresi ve masaüstü listede yoktur. */
export class Arranger implements WindowHands {
  private before: { hwnd: string; place: number[] }[][] = [];

  constructor(private agent: () => Agent, private screens: Screens) {}

  private async raw(): Promise<Raw[]> {
    return list(await this.agent().call<Raw | Raw[] | null>({ cmd: "placements" })).filter((w) => w.pid !== process.pid && !(/^explorer$/i.test(w.process) && /^(?:program manager|)$/i.test(w.title)));
  }

  async read(): Promise<PlacedWindow[]> {
    const middles = this.screens.ids().map((id) => ({ id, at: this.screens.middleOf(id) }));
    return (await this.raw()).map(({ hwnd, title, process: name, description, state, mx, my, x, y, w, h }) => {
      const near = middles.map((m) => ({ id: m.id, d: m.at ? Math.hypot(m.at.x - mx, m.at.y - my) : Infinity })).sort((a, b) => a.d - b.d)[0];
      return { hwnd, title, process: name, description, state, screen: near?.id ?? "", spot: { x, y, w, h } };
    });
  }

  async apply(moves: WindowMove[]): Promise<{ done: number; left: number }> {
    const now = new Map((await this.raw()).map((w) => [w.hwnd, w]));
    const wanted = (Array.isArray(moves) ? moves : []).slice(0, 30).filter((m) => now.has(m?.hwnd));
    const touched: { hwnd: string; place: number[] }[] = [];
    // En alttaki önce: sonunda sıralama değişmesin.
    for (const m of wanted.toReversed()) {
      const w = now.get(m.hwnd)!;
      const at = (m.screen && this.screens.middleOf(m.screen)) || { x: w.mx, y: w.my };
      const spot = typeof m.to === "object" ? spotOf(m.to) : null;
      const body = spot ? { cmd: "place", hwnd: w.hwnd, ...at, spot: [spot.x, spot.y, spot.w, spot.h] } : m.to === "min" || m.to === "max" || m.to === "normal" ? { cmd: "showas", hwnd: w.hwnd, ...at, as: m.to } : null;
      if (body && (await this.agent().call<boolean>(body).catch(() => false))) touched.push({ hwnd: w.hwnd, place: w.place });
    }
    if (touched.length) this.before = [...this.before, touched].slice(-UNDOS);
    return { done: touched.length, left: (Array.isArray(moves) ? moves.length : 0) - touched.length };
  }

  async undo(): Promise<number> {
    let n = 0;
    for (const w of this.before.pop()?.toReversed() ?? []) if (await this.agent().call<boolean>({ cmd: "unplace", ...w }).catch(() => false)) n++;
    return n;
  }
}
