import { h } from "../dom";
import { boxOf, type HomeScene } from "../home-scene";
import { t } from "../i18n";
import type { Box } from "../sahne/doors";
import { mix } from "../sahne/look";
import { WIRES } from "../sahne/wire";
import { Finish, type Pen, type Track } from "./son";

/** Gözün sahnesi: ipi gözle aynı tuvale çizer; gözü uyandırır, puana baktırır, sevindirir. */
export type Stage = Pick<HomeScene, "guest" | "hold" | "watch" | "feel" | "lit">;
/** Sonuç ekranının parçaları */
export interface Page {
  panel: HTMLElement;
  /** Gözün durduğu kutu, başlık ve puanın rakamları */
  eye: HTMLElement;
  title: HTMLElement;
  digits: readonly HTMLElement[];
  /** Düğmelerin üstündeki, tıklamayı geçiren katman */
  layer: HTMLElement;
  /** Oyundaki süre çubuğu: ip ilk kez çizilene kadar yerinde durur, arada boş kare kalmaz. */
  bar: HTMLElement;
}
/** Oyunun bittiği an: puan, eski rekor (yoksa 0), puanın ve süre çubuğunun yeri, çubuğun dolu payı */
export type Start = Pick<Track, "score" | "best" | "from" | "bar" | "lit">;

/** Takılan karede hareket atlamaz, kaldığı yerden sürer: bir karede en çok bu kadar (sn) ilerler. */
const MOST = 1 / 30;
/** Çizim durduysa puan bu kadar sonra yine yerine oturur, yazılar gelir. */
const LATE_MS = 3000;
/** İp, gözün altı ile başlığın arasındaki boşluğun bu kadarında gerilir. */
const LEVEL = 0.4;

/** Hareket istenmiyorsa, pencere görünmüyorsa ya da öne başka bir iş geçtiyse ekran hemen son hâlini alır. */
export const lively = (): boolean => !document.hidden && (document.body.dataset.pace || "full") === "full" && !matchMedia("(prefers-reduced-motion: reduce)").matches;

let pen: CanvasRenderingContext2D | undefined;
/** Rakamın mürekkebinin kutusu: ip satıra değil rakama değer. Rakamlar büyük harf boyundadır (`lining-nums`); tuval onları eski biçimiyle ölçerdi. */
export function inkOf(el: HTMLElement): Box | undefined {
  const box = boxOf(el);
  if (!box) return undefined;
  pen ??= document.createElement("canvas").getContext("2d")!;
  const { fontWeight, fontSize, fontFamily } = getComputedStyle(el);
  pen.font = `${fontWeight} ${fontSize} ${fontFamily}`;
  const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down, actualBoundingBoxAscent: high } = pen.measureText("H");
  const side = parseFloat(fontSize) * 0.045;
  return { x: box.x + side, y: box.y + (box.h - up - down) / 2 + up - high, w: box.w - side * 2, h: high };
}

/**
 * Oyun biter: puan koşup eski rekorun ipini göğüsler (`son.ts`). Burada o hareket sayfaya bağlanır: rakamlar HTML'dir, ip
 * gözün tuvaline çizilir. Sahne ekranda değilse (öbür görünüşler, arkada kamera görüntüsü) aynı ip düz tuvale çizilir.
 * Başlık puan yerine oturunca gelir; düğmeler baştan çalışır.
 */
export class Race {
  private run: Finish;
  private label: HTMLElement;
  private ink?: Ink | undefined;
  private late?: ReturnType<typeof setTimeout> | undefined;
  private moving = true;
  private leaving = false;
  private gone = false;

  /** Yerleşim daha ölçülemiyorsa `undefined`: ekran hareketsiz durur. `still`: hemen son hâli */
  static start(page: Page, start: Start, scene: Stage, still: boolean, onsnap: () => void): Race | undefined {
    const label = h("p", { className: "oy-old", "aria-hidden": "true" }, t("Rekor"), h("b", {}, String(start.best || start.score)));
    page.layer.prepend(label);
    const track = measure(page, start, label.offsetWidth);
    if (track) return new Race(page, start, scene, still, onsnap, label, track);
    label.remove();
    return undefined;
  }
  private constructor(private page: Page, private from: Start, private scene: Stage, private still: boolean, onsnap: () => void, label: HTMLElement, track: Track) {
    this.label = label;
    const run = (this.run = new Finish(track));
    const won = from.score > from.best;
    // Göz, süre çubuğundan inen ip oradan geçince uyanır; sahne o sırada çiziliyordur, çizim bitince haber verilir.
    scene.hold(true);
    run.onwake = () => queueMicrotask(() => scene.hold(false));
    run.onsnap = () => {
      onsnap();
      scene.feel("thrill", true);
    };
    run.onland = () => {
      clearTimeout(this.late);
      if (this.page.panel.dataset.race) this.page.panel.dataset.race = "done";
      if (won) scene.feel("joy", true);
      else scene.lit();
    };
    if (!still) {
      page.bar.style.visibility = "visible";
      page.panel.dataset.race = "run";
      this.late = setTimeout(() => this.settle(), LATE_MS);
    }
    if (!scene.guest(this.frame)) this.ink = new Ink(page.layer);
    if (still) this.settle();
    else this.show();
  }

  /** Sahne yokken oyunun kendi karesinde ilerler. */
  tick(dt: number): void {
    const { ink } = this;
    if (!ink || !this.moving) return;
    this.frame(ink, dt);
    ink.flush();
  }
  /** Son hâline hemen gelir: hareket istenmiyor, pencere gizlendi ya da çizim durdu. */
  settle(): void {
    if (!this.moving) return;
    this.run.settle();
    // Çizim durduysa sıradaki kare gelmez: rakamlar ve süre çubuğu onu beklemez.
    this.page.bar.style.visibility = "";
    this.show();
    this.redraw();
  }
  /** Pencerenin boyu değişti ya da yazılar kaydırıldı. */
  fit(): void {
    this.settle();
    if (this.leaving) return;
    this.page.digits.forEach((d) => (d.style.transform = ""));
    const track = measure(this.page, this.from, this.label.offsetWidth);
    if (!track) return;
    this.run = new Finish(track);
    this.run.settle();
    this.ink?.fit();
    this.redraw();
  }
  /** Yeni oyun: ip bekleme çubuğuna dönüşür; `arrived` çubuğu gösterir. */
  toBar(bar: HTMLElement, arrived: () => void): void {
    this.leave(boxOf(bar), arrived);
  }
  /** Oyunlara dönüş: ip, köşede uyanacak gözün kapağı olur. Sahne yoksa olduğu yerde söner. */
  toEye(eye: HTMLElement): void {
    const box = this.ink ? undefined : boxOf(eye);
    this.leave(box && { ...box, y: box.y + box.h / 2 - 1, h: 2 }, () => queueMicrotask(() => this.scene.hold(false)), true);
  }
  /** Işık olduğu yerde söner. */
  drop(): void {
    if (this.gone) return;
    this.detach();
    if (this.still) return this.end();
    this.run.fade();
    this.wake();
  }

  /** `held`: göz, ip varana kadar kapalı kalır. */
  private leave(to: Box | undefined, arrived: () => void, held = false): void {
    if (this.leaving || this.still || !to) {
      arrived();
      return this.drop();
    }
    this.detach(held);
    this.run.onleft = arrived;
    this.run.leave(to);
    this.late = setTimeout(() => this.settle(), LATE_MS);
    this.wake();
  }
  /** Koşu yarıda kaldıysa artık kimseye haber vermez. */
  private detach(held = false): void {
    const { run, scene } = this;
    clearTimeout(this.late);
    run.onwake = run.onsnap = run.onland = run.onleft = undefined;
    this.leaving = true;
    scene.watch();
    scene.hold(held);
  }
  private wake(): void {
    this.moving = true;
    if (!this.ink) this.scene.guest(this.frame);
  }
  private redraw(): void {
    if (this.ink) {
      this.moving = true;
      return this.tick(0);
    }
    this.scene.guest(this.frame);
  }
  private end(): void {
    clearTimeout(this.late);
    this.gone = true;
    this.moving = false;
    this.page.bar.style.visibility = "";
    this.label.remove();
    this.ink?.drop();
    if (!this.ink) this.scene.guest(undefined);
  }

  /** Bir kare: ilerler, rakamları taşır, ipi çizer. Kıpırdadığı sürece `true` */
  private frame = (pen: Pen, dt: number): boolean => {
    const { run, scene, leaving, page } = this;
    if (page.bar.style.visibility) page.bar.style.visibility = "";
    const going = run.step(Math.min(dt, MOST));
    this.show();
    if (going && !leaving) scene.watch(run.head);
    else if (this.moving) scene.watch();
    this.moving = going;
    run.draw(pen);
    if (run.over) this.end();
    return going;
  };
  private show(): void {
    const { run, label, page } = this;
    if (!this.leaving) run.digits.forEach(({ x, y, sx, sy, skew }, i) => (page.digits[i]!.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) skewX(${skew.toFixed(4)}rad) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`));
    const { x, y, turn, show } = run.label;
    label.style.opacity = show.toFixed(3);
    label.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translateY(-50%) rotate(${turn.toFixed(3)}rad)`;
  }
}

/** Yazılar yerindeyken ölçülür: rakamların, gözün ve ipin yeri. */
function measure({ eye, title, digits }: Page, start: Start, tag: number): Track | undefined {
  // Ayarlar açıkken göz oradadır; yerini kutusu söyler.
  const [ball, head] = [boxOf((eye.firstElementChild ?? eye) as HTMLElement), boxOf(title)];
  const inks = digits.map(inkOf);
  if (!ball || !head || !inks.length || inks.includes(undefined)) return undefined;
  // Rakam tabanının ortasından büyür ve eğilir.
  digits.forEach((d, i) => (d.style.transformOrigin = `50% ${inks[i]!.y + inks[i]!.h - boxOf(d)!.y}px`));
  return { ...start, digits: inks as Box[], eye: { x: ball.x + ball.w * 0.45, y: ball.y + ball.h / 2 }, level: mix(ball.y + ball.h, head.y, LEVEL), w: innerWidth, tag };
}

/** Işıması: kalınlık (piksel) ve parlaklık; en geniş en soluk */
const HALO = [[20, 0.07], [9, 0.16]] as const;
/** Bir parçanın sayıları: iki ucu, kalınlığı, ışığı, sıcaklığı */
const LONG = 7;
/** Kalınlığı, ışığı ve sıcaklığı bu kadar yakın komşu parçalar tek çizgide çizilir: her çizgi ekran kartında ayrı iştir. */
const ALIKE = [0.35, 0.05, 0.08] as const;
/** Telin (`sahne/wire.ts`) düz tuvaldeki karşılığı: çizgiler görünüşün ışık rengindedir, kızgın yeri aklaşır. */
class Ink implements Pen {
  private canvas = h("canvas", { className: "oy-rope" });
  private g = this.canvas.getContext("2d")!;
  private list = new Float32Array(WIRES * LONG);
  private count = 0;
  private cold: string;
  private warm: string;

  constructor(private host: HTMLElement) {
    host.prepend(this.canvas);
    const style = getComputedStyle(document.body);
    this.cold = style.getPropertyValue("--arc").trim();
    this.warm = style.getPropertyValue("--gold").trim() || "#ffffff";
    this.fit();
  }
  fit(): void {
    [this.canvas.width, this.canvas.height] = [this.host.clientWidth, this.host.clientHeight];
  }
  line(ax: number, ay: number, bx: number, by: number, wa: number, wb: number, light: number, hot: number): void {
    if (light <= 0.004 || this.count === WIRES) return;
    const { list } = this;
    let at = this.count++ * LONG;
    list[at++] = ax;
    list[at++] = ay;
    list[at++] = bx;
    list[at++] = by;
    list[at++] = wa + wb;
    list[at++] = Math.min(1, light);
    list[at] = Math.min(1, Math.max(0, hot));
  }
  /** `i`. parça öncekinin bittiği yerden başlıyor mu? */
  private joined(i: number): boolean {
    const { list } = this;
    const at = i * LONG;
    return i > 0 && i < this.count && list[at] === list[at - LONG + 2] && list[at + 1] === list[at - LONG + 3];
  }
  /** Toplanan çizgileri çizer. */
  flush(): void {
    const { g, canvas, list, count, cold, warm } = this;
    g.globalAlpha = 1;
    g.clearRect(0, 0, canvas.width, canvas.height);
    if (!count) return;
    g.lineCap = g.lineJoin = "round";
    g.strokeStyle = cold;
    // Işıma tek çizgidir: parça parça çizilse ekleri boncuk boncuk parlardı.
    let mean = 0;
    g.beginPath();
    for (let i = 0, at = 0; i < count; i++, at += LONG) {
      mean += list[at + 5]! / count;
      if (!this.joined(i)) g.moveTo(list[at]!, list[at + 1]!);
      g.lineTo(list[at + 2]!, list[at + 3]!);
    }
    for (const [wide, light] of HALO) {
      g.globalAlpha = light * mean;
      g.lineWidth = wide;
      g.stroke();
    }
    for (let i = 0; i < count; ) {
      const first = i * LONG;
      const [wide, light, hot] = [list[first + 4]!, list[first + 5]!, list[first + 6]!];
      g.beginPath();
      g.moveTo(list[first]!, list[first + 1]!);
      do {
        g.lineTo(list[i * LONG + 2]!, list[i * LONG + 3]!);
        i++;
      } while (this.joined(i) && ALIKE.every((most, k) => Math.abs(list[i * LONG + 4 + k]! - list[first + 4 + k]!) < most));
      // Soluk çizginin yuvarlak uçları üst üste binince parlar.
      g.lineCap = light > 0.6 ? "round" : "butt";
      g.lineWidth = wide;
      g.strokeStyle = cold;
      g.globalAlpha = light;
      g.stroke();
      if (hot < 0.02) continue;
      g.strokeStyle = warm;
      g.globalAlpha = light * hot;
      g.stroke();
    }
    this.count = 0;
  }
  drop(): void {
    this.canvas.remove();
    this.canvas.width = this.canvas.height = 0;
  }
}
