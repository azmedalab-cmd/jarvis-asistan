import type { PaintWish } from "../core/stage";
import type { ActionResult } from "../core/types";
import { h, icon } from "../dom";
import { curve, flood, PAPER, share, steady, type Op } from "./boya";
import type { Hand, Sound, Vec } from "./kit";
import { linesOf, PAGES, thumb, type Page } from "./sayfalar";

export interface PaintDeps {
  play(sound: Sound): void;
  tell(text: string): void;
  save(png: Uint8Array): Promise<ActionResult>;
}

type Tool = "brush" | "bucket" | "eraser";
interface Pen {
  hand: number;
  pos: Vec;
  op: Extract<Op, { kind: "stroke" }>;
  /** Her noktanın çizildiği an */
  times: number[];
  /** Kağıda işlenmiş nokta sayısı; gerisi ıslak katmandadır */
  drawn: number;
}

const COLORS: [string, string][] = [
  ["#1d1d24", "Siyah"], ["#8a5a3b", "Kahverengi"], ["#e53946", "Kırmızı"], ["#ff8c2b", "Turuncu"], ["#ffd22e", "Sarı"], ["#ffd0b0", "Ten rengi"],
  ["#57c84d", "Açık yeşil"], ["#1f8a4c", "Koyu yeşil"], ["#41c7f4", "Açık mavi"], ["#2c5be0", "Mavi"], ["#8b4fd9", "Mor"], ["#ff7fbf", "Pembe"],
];
const SIZES = [8, 18, 36, 70];
/**
 * Parmakların ayrıldığı ~0,1 saniye sonra anlaşılır; o sürede el çoktan uzaklaşmıştır. Çizginin son parçası bu yüzden
 * kağıda hemen işlenmez, bırakınca fazlası atılır.
 */
const WET_MS = 200;
/** İki nokta arasındaki en az uzaklık (kağıt pikseli) */
const STEP = 2.5;
/** Bu kadar iş geri alınabilir. */
const UNDOS = 30;

const canvas = (className: string) => h("canvas", { className, width: PAPER.w, height: PAPER.h });

/** Boyama masası: kağıt, renkler ve araçlar. Parmaklar birleşince çizer, ayrılınca kalem kalkar. */
export class Boyama {
  readonly root: HTMLElement;
  /** Kaydedilmemiş bir şey var */
  dirty = false;
  private paint = canvas("by-paint");
  private wet = canvas("by-wet");
  private lines = canvas("by-lines");
  private base = canvas("");
  private g = this.paint.getContext("2d")!;
  private w = this.wet.getContext("2d")!;
  private walls?: Uint8Array | undefined;
  private ops: Op[] = [];
  private pen?: Pen | undefined;
  private tool: Tool = "brush";
  private color = COLORS[2]![0];
  private size = SIZES[1]!;
  private paper: HTMLElement;
  private desk: HTMLElement;
  private chooser: HTMLElement;
  private box = { x: 0, y: 0, w: 1, h: 1 };
  private saveButton: HTMLElement;
  /** Son hâli kaydedildi */
  private saved = false;
  private wetBox?: [number, number, number, number] | undefined;

  constructor(private deps: PaintDeps) {
    this.paper = h("div", { className: "by-paper" }, this.paint, this.wet, this.lines);
    const colors = h("div", { className: "by-colors", role: "group", "aria-label": "Renkler" },
      ...COLORS.map(([color, name]) => h("button", { type: "button", title: name, "aria-label": name, "data-color": color, style: `--c:${color}`, onclick: () => this.pickColor(color) })));
    const tool = (id: Tool, name: string) => h("button", { type: "button", "data-tool": id, onclick: () => this.pickTool(id) }, icon(`oy-${id}`), name);
    const act = (name: string, glyph: string, run: () => void, className = "") => h("button", { type: "button", className, onclick: run }, icon(glyph), name);
    this.saveButton = act("Kaydet", "oy-save", () => void this.save(), "wide");
    const tools = h("div", { className: "by-tools", role: "group", "aria-label": "Araçlar" },
      tool("brush", "Fırça"), tool("bucket", "Kova"), tool("eraser", "Silgi"), act("Geri al", "oy-undo", () => this.undo()),
      ...SIZES.map((size, i) => h("button", { type: "button", "data-size": size, "aria-label": `${["İnce", "Orta", "Kalın", "Çok kalın"][i]} çizgi`, style: `--d:${8 + i * 9}px`, onclick: () => this.pickSize(size) })),
      act("Temizle", "oy-clear", () => this.clear()), act("Sayfa", "oy-page", () => this.choose()),
      this.saveButton);
    this.desk = h("div", { className: "by-desk", hidden: true }, colors, this.paper, tools);
    this.chooser = h("div", { className: "oy-panel" }, h("h2", {}, "Hangi sayfayı boyayalım?"),
      h("div", { className: "by-pages" },
        this.card("Boş sayfa", h("i", { className: "blank" }), () => this.open("blank")),
        this.card("Havaya çiz", h("i", { className: "air" }), () => this.open("air")),
        ...PAGES.map((p) => this.card(p.name, thumb(p), () => this.open(p)))));
    this.root = h("div", { className: "by" }, this.desk, this.chooser);
    this.mark();
  }

  get choosing(): boolean {
    return !this.chooser.hidden;
  }

  private card(name: string, picture: HTMLElement, run: () => void): HTMLElement {
    return h("button", { type: "button", onclick: run }, picture, h("span", {}, name));
  }

  private choose(): void {
    this.finish(0, performance.now());
    if (this.dirty) this.deps.tell("Yeni sayfa seçerseniz bu resim silinir. Saklamak için önce Kaydet’e basın.");
    this.chooser.hidden = false;
    this.desk.hidden = true;
  }

  private open(page: Page | "blank" | "air"): void {
    const drawn = typeof page === "object" ? linesOf(page) : undefined;
    this.walls = drawn?.walls;
    const g = this.lines.getContext("2d")!;
    g.clearRect(0, 0, PAPER.w, PAPER.h);
    if (drawn) g.drawImage(drawn.image, 0, 0);
    this.paper.dataset.page = page === "air" ? "air" : "paper";
    this.ops = [];
    this.base.getContext("2d")!.clearRect(0, 0, PAPER.w, PAPER.h);
    this.redraw();
    this.dirty = false;
    this.keep(false);
    this.chooser.hidden = true;
    this.desk.hidden = false;
    // Boyama sayfasında ilk iş çoğu zaman alan doldurmaktır.
    this.pickTool(drawn ? "bucket" : "brush");
    this.resize();
  }

  /** Sözle söylenen araç, renk ya da iş; sayfa seçilmeden söylenirse boş sayfa açılır. */
  use(wish: PaintWish): void {
    if (wish.do === "page") {
      const page = PAGES.find((p) => p.id === wish.page) ?? (wish.page === "air" ? "air" : "blank");
      // Söz yanlış duyulmuş olabilir; çizilmiş resim sorulmadan silinmez.
      if (this.dirty && !this.choosing) return this.choose();
      return this.open(page);
    }
    if (wish.do === "pages") return this.choose();
    if (this.choosing && this.dirty) {
      this.chooser.hidden = true;
      this.desk.hidden = false;
    } else if (this.choosing) this.open("blank");
    if (wish.do === "color") this.pickColor(COLORS.find(([, name]) => name === wish.name)![0]);
    else if (wish.do === "tool") this.pickTool(wish.tool);
    else if (wish.do === "size") this.pickSize(SIZES[Math.min(3, Math.max(0, wish.size ?? SIZES.indexOf(this.size) + wish.by!))]!);
    else if (wish.do === "undo") this.undo();
    else if (wish.do === "clear") this.clear();
    else void this.save();
  }

  /** Havadan basan kişi alttaki yazıya bakmıyor; kaydedildiği düğmenin üstünde yazar. */
  private keep(saved: boolean): void {
    this.saved = saved;
    this.saveButton.lastChild!.textContent = saved ? "Kaydedildi" : "Kaydet";
  }

  resize(): void {
    const r = this.paper.getBoundingClientRect();
    this.box = { x: r.left, y: r.top, w: r.width || 1, h: r.height || 1 };
  }

  // ---- Araçlar ----

  private pickColor(color: string): void {
    this.color = color;
    if (this.tool === "eraser") this.tool = "brush";
    this.mark();
  }
  private pickTool(tool: Tool): void {
    this.tool = tool;
    this.mark();
  }
  private pickSize(size: number): void {
    this.size = size;
    if (this.tool === "bucket") this.tool = "brush";
    this.mark();
  }
  private mark(): void {
    const { tool, color, size } = this;
    for (const b of this.desk.querySelectorAll<HTMLButtonElement>("button")) {
      const { tool: t, color: c, size: s } = b.dataset;
      if (t ?? c ?? s) b.setAttribute("aria-pressed", String(t === tool || (c === color && tool !== "eraser") || (Number(s) === size && tool !== "bucket")));
    }
  }

  // ---- Çizme ----

  /** Her çizimde bir kez; `used` bu karede bir düğmeye basan ellerdir. */
  frame(hands: Hand[], now: number, dt: number, height: number, used: Set<number>): void {
    if (this.desk.hidden) return;
    const { box } = this;
    const onPaper = (p: Vec): Vec => ({ x: ((p.x * height - box.x) / box.w) * PAPER.w, y: ((p.y * height - box.y) / box.h) * PAPER.h });
    const holding = this.pen && hands.find((x) => x.id === this.pen!.hand);
    if (this.pen && !holding) this.finish(0, now);
    else if (holding) {
      if (holding.down) this.extend(onPaper(holding), holding.speed, now, dt);
      else this.finish(holding.late, now);
      return;
    }
    const hand = hands.find((x) => x.pressed && !used.has(x.id));
    if (!hand) return;
    const p = onPaper(hand);
    if (p.x < 0 || p.y < 0 || p.x >= PAPER.w || p.y >= PAPER.h) return;
    if (this.tool === "bucket") this.fill(p);
    else {
      const erase = this.tool === "eraser";
      this.pen = { hand: hand.id, pos: p, op: { kind: "stroke", color: this.color, size: erase ? this.size * 1.6 : this.size, erase, points: [p] }, times: [now], drawn: 0 };
      this.deps.play("brush");
      this.showWet();
    }
  }

  private extend(p: Vec, speed: number, now: number, dt: number): void {
    const pen = this.pen!;
    pen.pos = steady(pen.pos, p, speed, dt);
    const last = pen.op.points.at(-1)!;
    if (Math.hypot(pen.pos.x - last.x, pen.pos.y - last.y) >= STEP) {
      pen.op.points.push(pen.pos);
      pen.times.push(now);
    }
    const dry = pen.times.findLastIndex((t) => t < now - WET_MS) + 1;
    if (dry > pen.drawn) {
      this.ink(this.g, pen.op);
      curve(this.g, pen.op.points.slice(0, dry), pen.drawn, false);
      pen.drawn = dry;
    }
    this.showWet();
  }

  private finish(late: number, now: number): void {
    const { pen } = this;
    if (!pen) return;
    this.pen = undefined;
    this.clearWet();
    const keep = Math.max(1, pen.drawn, pen.times.findLastIndex((t) => t <= now - late) + 1);
    pen.op.points.length = keep;
    this.ink(this.g, pen.op);
    curve(this.g, pen.op.points, pen.drawn, true);
    this.did(pen.op);
  }

  private ink(g: CanvasRenderingContext2D, op: Extract<Op, { kind: "stroke" }>, wet = false): void {
    g.globalCompositeOperation = op.erase && !wet ? "destination-out" : "source-over";
    g.strokeStyle = op.erase ? "#fff" : op.color;
    g.lineWidth = op.size;
    g.lineCap = g.lineJoin = "round";
  }

  /** Henüz kağıda işlenmeyen son parça */
  private showWet(): void {
    const { op, drawn } = this.pen!;
    this.clearWet();
    if (op.erase && this.paper.dataset.page === "air") return;
    this.ink(this.w, op, true);
    curve(this.w, op.points, drawn, true);
    const tail = op.points.slice(Math.max(0, drawn - 2));
    const pad = op.size / 2 + 3;
    const [xs, ys] = [tail.map((p) => p.x), tail.map((p) => p.y)];
    const [x, y] = [Math.min(...xs) - pad, Math.min(...ys) - pad];
    this.wetBox = [x, y, Math.max(...xs) + pad - x, Math.max(...ys) + pad - y];
  }
  private clearWet(): void {
    if (this.wetBox) this.w.clearRect(...this.wetBox);
    this.wetBox = undefined;
  }

  private fill(p: Vec): void {
    const { data } = this.g.getImageData(0, 0, PAPER.w, PAPER.h);
    const spans = flood(data, this.walls, PAPER.w, PAPER.h, p.x, p.y);
    if (!spans.length) return;
    const op: Op = { kind: "fill", color: this.color, spans };
    this.apply(this.g, op);
    this.did(op);
    this.deps.play("fill");
    if (this.walls === undefined && share(spans) > 0.97 && this.ops.length > 1) this.deps.tell("Boya taştı: çizginizin arasında boşluk var. Geri al ile düzeltebilirsiniz.");
  }

  private apply(g: CanvasRenderingContext2D, op: Op): void {
    if (op.kind === "clear") g.clearRect(0, 0, PAPER.w, PAPER.h);
    else if (op.kind === "stroke") {
      this.ink(g, op);
      curve(g, op.points, 0, true);
    } else {
      g.fillStyle = op.color;
      for (let i = 0; i < op.spans.length; i += 3) g.fillRect(op.spans[i + 1]!, op.spans[i]!, op.spans[i + 2]! - op.spans[i + 1]!, 1);
    }
    g.globalCompositeOperation = "source-over";
  }

  private did(op: Op): void {
    this.g.globalCompositeOperation = "source-over";
    this.ops.push(op);
    this.dirty = true;
    this.keep(false);
    // Eski işler tek resimde birleşir; geri alınamazlar ama bellek büyümez.
    while (this.ops.length > UNDOS) this.apply(this.base.getContext("2d")!, this.ops.shift()!);
  }

  private redraw(): void {
    this.g.clearRect(0, 0, PAPER.w, PAPER.h);
    this.g.drawImage(this.base, 0, 0);
    for (const op of this.ops) this.apply(this.g, op);
  }

  undo(): void {
    this.finish(0, performance.now());
    if (!this.ops.pop()) return this.deps.tell("Geri alınacak bir şey yok.");
    this.redraw();
    this.dirty = true;
    this.keep(false);
    this.deps.play("undo");
  }

  /** Temizleme de geri alınabilir; bu yüzden sorulmaz. */
  clear(): void {
    this.finish(0, performance.now());
    if (!this.ops.length) return;
    const op: Op = { kind: "clear" };
    this.apply(this.g, op);
    this.did(op);
    this.deps.play("undo");
    this.deps.tell("Sayfa temizlendi. Geri al ile geri gelir.");
  }

  /** Yalnızca resim kaydedilir; kamera görüntüsü hiçbir zaman içine girmez. */
  async save(): Promise<boolean> {
    this.finish(0, performance.now());
    if (this.saved) return this.deps.tell("Bu resim zaten kaydedildi."), true;
    const out = canvas("");
    const g = out.getContext("2d")!;
    g.fillStyle = "#fff";
    g.fillRect(0, 0, PAPER.w, PAPER.h);
    g.drawImage(this.paint, 0, 0);
    g.drawImage(this.lines, 0, 0);
    const blob = await new Promise<Blob | null>((done) => out.toBlob(done, "image/png"));
    out.width = out.height = 0;
    const result = blob ? await this.deps.save(new Uint8Array(await blob.arrayBuffer())) : { ok: false, message: "Resim hazırlanamadı." };
    if (result.ok) {
      this.dirty = false;
      this.keep(true);
      this.deps.play("save");
    }
    this.deps.tell(result.message);
    return result.ok;
  }

  dispose(): void {
    for (const c of [this.paint, this.wet, this.lines, this.base]) c.width = c.height = 0;
    this.ops = [];
    this.root.remove();
  }
}
