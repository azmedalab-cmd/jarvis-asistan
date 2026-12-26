/**
 * Spor modelinin kalemi. Tuvalin (`CanvasRenderingContext2D`) burada kullanılan komutlarını verir ama çizmez, üçgenlere
 * çevirir; ekran kartı hepsini tek seferde çizer (`pen-gl.ts`). Model bir karede yüzden çok küçük biçimdir: tuval her
 * birini ayrı hazırlıyor, bu da uygulamanın geri kalanından çok yoruyordu.
 *
 * Kenarlar bir piksellik, dışa doğru saydamlaşan şeritle yumuşar. Bir biçimin üst üste gelen parçaları bir kez boyanır:
 * her biçimin sırası ayrı bir derinliktir, aynı derinliğe ikinci kez yazılmaz. Bu yüzden önce içler, sonra kenarlar gelir.
 */
export type Brush = Pick<
  CanvasRenderingContext2D,
  "fillStyle" | "strokeStyle" | "lineWidth" | "lineCap" | "lineJoin" | "globalAlpha" | "beginPath" | "moveTo" | "lineTo" | "quadraticCurveTo" | "arc" | "ellipse" | "closePath" | "fill" | "stroke" | "clip" | "save" | "restore" | "clearRect" | "createLinearGradient"
> & {
  /** Yatay bir elipsin altını (`below`) ya da üstünü açık bırakır; `restore` kaldırır. */
  split?(x: number, y: number, rx: number, ry: number, below: boolean): void;
  /** Biriken biçimleri çizer; gerçek tuval zaten çizmiştir. */
  flush?(): void;
  /** Ekran kapandı: ekran kartındaki yeri hemen boşalır. */
  dispose?(): void;
};

type Ink = readonly [r: number, g: number, b: number, a: number];
const inks = new Map<string, Ink>();
/** "#rrggbb", "rgb(r g b)" ya da "rgb(r g b / a)" */
function inkOf(color: string): Ink {
  let ink = inks.get(color);
  if (!ink) {
    const [r = 0, g = 0, b = 0, a = 1] = color[0] === "#" ? [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)) : (color.match(/[\d.]+/g) ?? []).map(Number);
    inks.set(color, (ink = [r / 255, g / 255, b / 255, a]));
  }
  return ink;
}
/** İki ya da üç duraklı doğrusal geçiş */
class Ramp implements CanvasGradient {
  stops: [at: number, ink: Ink][] = [];
  constructor(readonly x0: number, readonly y0: number, readonly x1: number, readonly y1: number) {}
  addColorStop(at: number, color: string): void {
    this.stops.push([at, inkOf(color)]);
  }
}

/** Eğriler, asıllarından en çok bu kadar piksel ayrılan doğrulara bölünür. */
const LOOSE = 0.25;
const TURN = Math.PI * 2;
/** Köşenin verisi: yeri (piksel), örtmesi (0-1) ve biçimin sırası */
export const POINT = 4;
/** Biçimin verisi: geçişin başı ve ekseni; üç renk; saydamlık ve ortadaki rengin yeri */
export const OP = 16;
/** Bir seferde en çok bu kadar biçim çizilir; fazlası ikinci sefere kalır. */
export const MOST = 256;

/** Yolun bir parçası: ilk noktası, nokta sayısı, kapalı mı, dönüş yönü (`way`, dışa bakan yan için) ve alanı */
interface Piece {
  from: number;
  n: number;
  loop: boolean;
  way: number;
  area: number;
}

export class Pen implements Brush {
  fillStyle: Brush["fillStyle"] = "#000000";
  strokeStyle: Brush["strokeStyle"] = "#000000";
  lineWidth = 1;
  lineCap: CanvasLineCap = "butt";
  lineJoin: CanvasLineJoin = "miter";
  globalAlpha = 1;

  /** Köşeler, üçgenler ve biçimler; ilk `count`, `faces` ve `ops` tanesi doludur. */
  points = new Float32Array(16384 * POINT);
  indexes = new Uint32Array(65536);
  readonly shapes = new Float32Array(MOST * OP);
  count = 0;
  faces = 0;
  ops = 0;
  /** Kenar şeritlerinin üçgenleri; biçimin içi bitince eklenir. */
  private late = new Uint32Array(32768);
  private lates = 0;

  // Kurulan yol: noktalar, parçaların başları ve her noktadan sonraki kenarın yana bakan birim yönü
  private x = new Float64Array(4096);
  private y = new Float64Array(4096);
  private nx = new Float64Array(4096);
  private ny = new Float64Array(4096);
  /** O kenarın dışı başka bir parçanın içindedir: çizilmez. */
  private inner = new Uint8Array(4096);
  private n = 0;
  private starts: number[] = [];
  private shut: boolean[] = [];
  /** Yolun ölçülmüş parçaları; yol değişince boşalır. */
  private pieces: Piece[] | undefined;

  // ---- Yol ----

  beginPath(): void {
    this.n = 0;
    this.starts.length = this.shut.length = 0;
    this.pieces = undefined;
  }
  moveTo(x: number, y: number): void {
    // Yalnızca bir noktası olan parça çizilmez.
    if (this.starts.length && this.starts[this.starts.length - 1] === this.n - 1) this.n--;
    else {
      this.starts.push(this.n);
      this.shut.push(false);
    }
    this.put(x, y);
  }
  private put(x: number, y: number): void {
    if (this.n === this.x.length) for (const key of ["x", "y", "nx", "ny"] as const) this[key] = grown(this[key], this.n * 2);
    if (this.inner.length < this.x.length) this.inner = new Uint8Array(this.x.length);
    this.pieces = undefined;
    this.x[this.n] = x;
    this.y[this.n++] = y;
  }
  lineTo(x: number, y: number): void {
    if (!this.starts.length) return this.moveTo(x, y);
    // Üst üste binen noktaların yönü yoktur.
    if (Math.abs(x - this.x[this.n - 1]!) + Math.abs(y - this.y[this.n - 1]!) > 0.01) this.put(x, y);
  }
  quadraticCurveTo(cx: number, cy: number, x: number, y: number): void {
    if (!this.starts.length) this.moveTo(cx, cy);
    const ax = this.x[this.n - 1]!;
    const ay = this.y[this.n - 1]!;
    const [bx, by] = [ax - 2 * cx + x, ay - 2 * cy + y];
    const steps = Math.max(1, Math.ceil(Math.sqrt(Math.sqrt(bx * bx + by * by) / (4 * LOOSE))));
    for (let i = 1; i <= steps; i++) {
      const k = i / steps;
      this.lineTo(ax + 2 * k * (cx - ax) + k * k * bx, ay + 2 * k * (cy - ay) + k * k * by);
    }
  }
  arc(x: number, y: number, r: number, from: number, to: number, back = false): void {
    this.ellipse(x, y, r, r, 0, from, to, back);
  }
  ellipse(x: number, y: number, rx: number, ry: number, turn: number, from: number, to: number, back = false): void {
    const way = back ? from - to : to - from;
    // Ters yöne tam tur (0'dan 2π'ye) da bütün çemberdir; tuval de öyle çizer.
    const sweep = way >= TURN ? TURN : way < 0 ? TURN - (-way % TURN) : way;
    const steps = Math.max(1, Math.ceil(sweep * 1.3), Math.ceil(sweep * Math.sqrt(Math.max(rx, ry) / (8 * LOOSE))));
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    for (let i = 0; i <= steps; i++) {
      const a = from + ((back ? -1 : 1) * sweep * i) / steps;
      const u = Math.cos(a) * rx;
      const v = Math.sin(a) * ry;
      this.lineTo(x + u * cos - v * sin, y + u * sin + v * cos);
    }
  }
  closePath(): void {
    if (this.shut.length) this.shut[this.shut.length - 1] = true;
    this.pieces = undefined;
  }

  /** Yolun parçalarını ölçer. Dolgu ve çizgi aynı yolu kullanır, bir kez ölçülür. */
  private measure(): Piece[] {
    if (this.pieces) return this.pieces;
    const { x, y, nx, ny } = this;
    const pieces = this.starts.map((from, k): Piece => {
      const all = (this.starts[k + 1] ?? this.n) - from;
      let n = all;
      // Sonu başına dönmüşse kapalıdır; o nokta sayılmaz.
      while (n > 1 && Math.abs(x[from]! - x[from + n - 1]!) + Math.abs(y[from]! - y[from + n - 1]!) < 0.01) n--;
      let twice = 0;
      for (let i = from, end = from + n; i < end; i++) {
        const j = i + 1 === end ? from : i + 1;
        const dx = x[j]! - x[i]!;
        const dy = y[j]! - y[i]!;
        const long = Math.sqrt(dx * dx + dy * dy) || 1;
        nx[i] = dy / long;
        ny[i] = -dx / long;
        twice += x[i]! * y[j]! - x[j]! * y[i]!;
      }
      return { from, n, loop: n > 2 && (n < all || this.shut[k]!), way: twice < 0 ? -1 : 1, area: Math.abs(twice) / 2 };
    });
    this.union(pieces);
    return (this.pieces = pieces);
  }
  private inside(px: number, py: number, { from, n }: Piece): boolean {
    const { x, y } = this;
    let yes = false;
    for (let i = from, j = from + n - 1; i < from + n; j = i++) {
      const ay = y[i]!;
      const by = y[j]!;
      if (ay > py !== by > py && px < ((x[j]! - x[i]!) * (py - ay)) / (by - ay) + x[i]!) yes = !yes;
    }
    return yes;
  }
  /** Birbirinin içinden geçen parçalarda (gövdenin kesitleri) içeride kalan kenarları işaretler: orada ek yeri görünmesin. */
  private union(pieces: readonly Piece[]): void {
    const { x, y, nx, ny, inner } = this;
    inner.fill(0, 0, this.n);
    if (pieces.length < 2 || !pieces.every((p) => p.loop)) return;
    const boxes = new Float64Array(pieces.length * 4);
    pieces.forEach(({ from, n }, k) => {
      let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
      for (let i = from; i < from + n; i++) {
        if (x[i]! < left) left = x[i]!;
        if (x[i]! > right) right = x[i]!;
        if (y[i]! < top) top = y[i]!;
        if (y[i]! > bottom) bottom = y[i]!;
      }
      boxes.set([left, top, right, bottom], k * 4);
    });
    pieces.forEach(({ from, n, way }, k) => {
      for (let i = from, end = from + n; i < end; i++) {
        const j = i + 1 === end ? from : i + 1;
        const px = (x[i]! + x[j]!) / 2 + nx[i]! * way * 0.75;
        const py = (y[i]! + y[j]!) / 2 + ny[i]! * way * 0.75;
        for (let m = 0, b = 0; m < pieces.length; m++, b += 4) {
          if (m === k || px < boxes[b]! || py < boxes[b + 1]! || px > boxes[b + 2]! || py > boxes[b + 3]! || !this.inside(px, py, pieces[m]!)) continue;
          inner[i] = 1;
          break;
        }
      }
    });
  }

  // ---- Boya ----

  createLinearGradient(x0: number, y0: number, x1: number, y1: number): CanvasGradient {
    return new Ramp(x0, y0, x1, y1);
  }
  /** Yeni biçim: rengi yazılır, sırası verilir. */
  private begin(style: Brush["fillStyle"]): void {
    if (this.ops === MOST) this.flush();
    const { shapes, globalAlpha } = this;
    const at = this.ops * OP;
    let [a, b, c]: Ink[] = [];
    let mid = 0.5;
    shapes.fill(0, at, at + 4);
    if (style instanceof Ramp) {
      const [first, second, third] = style.stops;
      a = first![1];
      b = second![1];
      c = (third ?? second!)[1];
      mid = third ? second![0] : 1;
      const [dx, dy] = [style.x1 - style.x0, style.y1 - style.y0];
      const long = dx * dx + dy * dy || 1;
      shapes[at] = style.x0;
      shapes[at + 1] = style.y0;
      shapes[at + 2] = dx / long;
      shapes[at + 3] = dy / long;
    } else a = b = c = inkOf(style as string);
    shapes.set(a!, at + 4);
    shapes[at + 7] = a![3] * globalAlpha;
    shapes.set(b!, at + 8);
    shapes[at + 11] = mid;
    shapes.set(c!, at + 12);
  }
  /** Biçimin içi bitti; kenarları eklenir. */
  private end(): void {
    const { late, lates } = this;
    if (this.faces + lates > this.indexes.length) this.indexes = grown(this.indexes, this.faces + lates);
    const { indexes } = this;
    for (let i = 0, at = this.faces; i < lates; i++) indexes[at++] = late[i]!;
    this.faces += lates;
    this.lates = 0;
    this.ops++;
  }
  /** Bu kadar köşeye ve kenara yer açar. */
  private room(points: number, faces: number): void {
    const { count, faces: used, lates } = this;
    if ((count + points) * POINT > this.points.length) this.points = grown(this.points, (count + points) * POINT);
    if (used + faces * 3 > this.indexes.length) this.indexes = grown(this.indexes, used + faces * 3);
    if (lates + faces * 6 > this.late.length) this.late = grown(this.late, lates + faces * 6);
  }
  private point(x: number, y: number, cover: number): number {
    const { points } = this;
    const at = this.count * POINT;
    points[at] = x;
    points[at + 1] = y;
    points[at + 2] = cover;
    points[at + 3] = this.ops;
    return this.count++;
  }
  private face(a: number, b: number, c: number): void {
    const { indexes, faces } = this;
    indexes[faces] = a;
    indexes[faces + 1] = b;
    indexes[faces + 2] = c;
    this.faces = faces + 3;
  }
  /** Kenar şeridinin bir parçası: `a`-`b` içeride, `c`-`d` dışarıda */
  private edge(a: number, b: number, c: number, d: number): void {
    const { late, lates } = this;
    late[lates] = a;
    late[lates + 1] = b;
    late[lates + 2] = d;
    late[lates + 3] = b;
    late[lates + 4] = c;
    late[lates + 5] = d;
    this.lates = lates + 6;
  }

  fill(): void {
    const pieces = this.measure();
    if (!pieces.some((p) => p.area > 0.05)) return;
    this.begin(this.fillStyle);
    for (const p of pieces) if (p.area > 0.05) this.flesh(p);
    this.end();
  }
  private flesh({ from, n, way, area }: Piece): void {
    const { x, y, nx, ny, inner } = this;
    this.room(n * 2, n);
    const end = from + n;
    let round = 0;
    for (let i = from; i < end; i++) {
      const j = i + 1 === end ? from : i + 1;
      round += Math.abs(x[j]! - x[i]!) + Math.abs(y[j]! - y[i]!);
    }
    // Bir pikselden ince biçim içeri çekilemez; o kadar soluk çizilir.
    const half = (1.9 * area) / round;
    const pull = Math.min(0.5, half * 0.6);
    const cover = Math.min(1, half * 2);
    const first = this.count;
    for (let i = from, before = end - 1; i < end; before = i++) {
      // Köşe iki kenarının ortasına doğru çekilir; içeride kalan kenar sayılmaz.
      let mx = 0;
      let my = 0;
      if (!inner[before]) [mx, my] = [nx[before]!, ny[before]!];
      if (!inner[i]) {
        const k = inner[before] ? 1 : 1 / Math.max(0.4, 1 + mx * nx[i]! + my * ny[i]!);
        mx = (mx + nx[i]!) * k;
        my = (my + ny[i]!) * k;
      }
      mx *= way;
      my *= way;
      this.point(x[i]! - mx * pull, y[i]! - my * pull, cover);
      this.point(x[i]! + mx * 0.5, y[i]! + my * 0.5, 0);
    }
    this.carve(from, n, way, first);
    for (let i = 0; i < n; i++) {
      if (inner[from + i]) continue;
      const a = first + 2 * i;
      const b = first + 2 * (i + 1 === n ? 0 : i + 1);
      this.edge(a, b, b + 1, a + 1);
    }
  }
  /** `a`-`b`-`c` köşesinin dönüşü: dışbükeyde artı */
  private bend(a: number, b: number, c: number, way: number): number {
    const { x, y } = this;
    return way * ((x[b]! - x[a]!) * (y[c]! - y[a]!) - (y[b]! - y[a]!) * (x[c]! - x[a]!));
  }
  /** Çokgeni üçgenlere böler: dışbükeyse yelpaze, değilse kulak kesilerek. */
  private carve(from: number, n: number, way: number, first: number): void {
    const { nx, ny } = this;
    const bent: number[] = [];
    // Yönlerin çarpımı, köşenin dönüşüyle aynı işaretlidir.
    for (let i = from, before = from + n - 1; i < from + n; before = i++) if (way * (nx[before]! * ny[i]! - ny[before]! * nx[i]!) < -1e-6) bent.push(i);
    if (!bent.length) {
      for (let i = 2; i < n; i++) this.face(first, first + 2 * (i - 1), first + 2 * i);
      return;
    }
    const at = (p: number) => first + 2 * (p - from);
    const ring = Array.from({ length: n }, (_, i) => from + i);
    for (let i = 0, tries = 0; ring.length > 3 && tries <= ring.length; ) {
      if (i >= ring.length) i = 0;
      const [a, b, c] = [ring[i ? i - 1 : ring.length - 1]!, ring[i]!, ring[i + 1 === ring.length ? 0 : i + 1]!];
      const ear = this.bend(a, b, c, way) > 0 && !bent.some((p) => p !== a && p !== b && p !== c && this.bend(a, b, p, way) >= 0 && this.bend(b, c, p, way) >= 0 && this.bend(c, a, p, way) >= 0);
      if (!ear) {
        i++;
        tries++;
        continue;
      }
      this.face(at(a), at(b), at(c));
      ring.splice(i, 1);
      if (bent.includes(b)) bent.splice(bent.indexOf(b), 1);
      tries = 0;
    }
    // Kendini kesen biçimde kulak kalmaz: gerisi yelpazedir.
    for (let i = 2; i < ring.length; i++) this.face(at(ring[0]!), at(ring[i - 1]!), at(ring[i]!));
  }

  /** Çizgi. Birbirinin içinden geçen parçaların yalnızca dıştaki kenarı çizilir: içi zaten boyanacaktır. */
  stroke(): void {
    const pieces = this.measure();
    if (!pieces.length || !(this.lineWidth > 0)) return;
    const { inner } = this;
    this.begin(this.strokeStyle);
    for (const { from, n, loop } of pieces) {
      if (n < 2) continue;
      if (!loop) {
        this.line(from, n, 0, n - 1, false);
        continue;
      }
      // Dıştaki kenarların kesintisiz parçaları
      let start = 0;
      while (start < n && !inner[from + start]) start++;
      if (start === n) this.line(from, n, 0, n, true);
      else for (let i = start + 1; i <= start + n; i++) {
        let long = 0;
        while (!inner[from + ((i + long) % n)]) long++;
        if (long) this.line(from, n, i, long, false);
        i += long;
      }
    }
    this.end();
  }
  /** `start` noktasından başlayan `long` kenar; `loop` ise sonu başına bağlanır. */
  private line(from: number, n: number, start: number, long: number, loop: boolean): void {
    const { x, y, nx, ny } = this;
    const half = this.lineWidth / 2;
    // Bir pikselden ince çizgi inceleceğine solar.
    const core = Math.max(0, half - 0.5);
    const far = half + 0.5;
    const cover = Math.min(1, this.lineWidth / far);
    /** Yuvarlak köşenin bir radyanındaki parça sayısı */
    const fine = Math.max(1, Math.sqrt(half / (8 * LOOSE)));
    this.room((long + 1) * 8 + 40, (long + 2) * 4 + 40);
    const round = !loop && this.lineCap === "round";
    let before = from + ((start + (loop ? long - 1 : 0)) % n);
    let last = -1;
    if (round) this.round(x[before]!, y[before]!, Math.atan2(ny[before]!, nx[before]!) + Math.PI, Math.PI, core, far, cover, fine);
    for (let i = 0; i <= long; i++) {
      const p = from + ((start + i) % n);
      const now = i < long || loop ? p : before;
      const [ax, ay, bx, by] = [nx[before]!, ny[before]!, nx[now]!, ny[now]!];
      const dot = ax * bx + ay * by;
      if (dot > 0.25) {
        const row = this.row(x[p]!, y[p]!, (ax + bx) / (1 + dot), (ay + by) / (1 + dot), core, far, cover);
        if (last >= 0) this.join(last, row, core);
        last = row;
      } else {
        // Keskin köşe: iki kenar ayrı biter, dışta yuvarlak bir köşe kalır.
        if (last >= 0) this.join(last, this.row(x[p]!, y[p]!, ax, ay, core, far, cover), core);
        const turn = ax * by - ay * bx;
        const side = turn < 0 ? -1 : 1;
        this.room((long + 1) * 8 + 40, (long + 2) * 4 + 40);
        this.round(x[p]!, y[p]!, Math.atan2(ay * side, ax * side), side * Math.abs(Math.atan2(turn, dot)), core, far, cover, fine);
        last = this.row(x[p]!, y[p]!, bx, by, core, far, cover);
      }
      before = now;
    }
    if (round) {
      const p = from + ((start + long) % n);
      this.round(x[p]!, y[p]!, Math.atan2(ny[before]!, nx[before]!), Math.PI, core, far, cover, fine);
    }
  }
  /** Çizginin enine bir kesiti: dış, iç, iç, dış. İnce çizgide iç tek noktadır. */
  private row(px: number, py: number, nx: number, ny: number, core: number, far: number, cover: number): number {
    const first = this.point(px + nx * far, py + ny * far, 0);
    this.point(px + nx * core, py + ny * core, cover);
    if (core) this.point(px - nx * core, py - ny * core, cover);
    this.point(px - nx * far, py - ny * far, 0);
    return first;
  }
  private join(a: number, b: number, core: number): void {
    this.edge(a + 1, b + 1, b, a);
    if (!core) return this.edge(a + 1, b + 1, b + 2, a + 2);
    this.face(a + 1, b + 1, b + 2);
    this.face(a + 1, b + 2, a + 2);
    this.edge(a + 2, b + 2, b + 3, a + 3);
  }
  /** `angle` yönünden `sweep` kadar dönen yuvarlak köşe ya da uç */
  private round(px: number, py: number, angle: number, sweep: number, core: number, far: number, cover: number, fine: number): void {
    const steps = Math.max(2, Math.ceil(Math.abs(sweep) * fine));
    this.room(steps * 2 + 3, steps + 1);
    const middle = this.point(px, py, cover);
    for (let k = 0, last = -1; k <= steps; k++) {
      const a = angle + (sweep * k) / steps;
      const cx = Math.cos(a);
      const cy = Math.sin(a);
      const now = core ? this.point(px + cx * core, py + cy * core, cover) : middle;
      const out = this.point(px + cx * far, py + cy * far, 0);
      if (last >= 0) {
        if (core) this.face(middle, last - 1, now);
        this.edge(core ? last - 1 : middle, now, out, last);
      }
      last = out;
    }
  }

  // ---- `pen-gl.ts` bunları doldurur ----

  /** Birikenleri bırakır. */
  protected empty(): void {
    this.count = this.faces = this.ops = this.lates = 0;
  }
  flush(): void {
    this.empty();
  }
  clearRect(): void {
    this.empty();
  }
  save(): void {}
  restore(): void {}
  /** Kalemde yalnızca `split` vardır. */
  clip(): void {}
}

function grown<T extends Float32Array | Float64Array | Uint32Array>(old: T, need: number): T {
  const next = new (old.constructor as new (n: number) => T)(Math.max(need, old.length * 2));
  next.set(old);
  return next;
}
