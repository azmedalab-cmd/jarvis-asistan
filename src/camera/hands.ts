/**
 * Kameradaki eli imleç, tıklama, kaydırma ve müzik komutlarına çevirir. Görüntüyle işi yoktur;
 * yalnızca elin 21 noktasını alır (MediaPipe sırası: 0 bilek, 5 işaret kökü, 8 işaret ucu ...).
 */
export interface Point {
  x: number;
  y: number;
  z: number;
}
/** Görüntünün içindeki yer, 0-1 */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type Pose = "point" | "pinch" | "scroll" | "palm" | "up" | "down" | "rest";
export type HandState = "none" | "busy" | "ready" | Exclude<Pose, "rest">;

export interface HandEvent {
  x?: number;
  y?: number;
  button?: "down" | "up";
  wheel?: number;
  key?: "play_pause" | "next" | "previous" | "volume_up" | "volume_down";
}

export interface HandFrame {
  hands: Point[][];
  /** Görüntünün eni / boyu */
  aspect: number;
  /** ms */
  at: number;
  /** Gerçek fare ya da klavyenin boş durduğu süre (ms) */
  quiet: number;
  /** Klavye ve farenin görüntüdeki yerleri */
  blocked: Box[];
}

/** Gerçek fare ya da klavye kullanıldıktan sonra elin beklediği süre */
export const REST_MS = 1500;
/** El bu kadar süre havada durmadan hiçbir şey yapmaz: önünden geçen el komut sayılmasın. */
const ARM_MS = 350;
/** Kamera eli kısa süre kaybederse sürükleme kopmasın. */
const LOST_MS = 250;
/** Elin gezdiği alan ekranın tamamına yayılır; kolu sonuna kadar uzatmak gerekmez. */
const REACH = { left: 0.24, right: 0.76, top: 0.28, bottom: 0.78 };

const flat = (p: Point, aspect: number): Point => ({ x: p.x * aspect, y: p.y, z: p.z * aspect });
const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

const sizeOf = (h: Point[]) => gap(h[0]!, h[9]!);

/** El havada ve kameraya dönük mü? Klavyedeki elde parmaklar bilekten aşağıdadır. */
export function raised(hand: Point[], aspect: number): boolean {
  const h = hand.map((p) => flat(p, aspect));
  const size = sizeOf(h);
  return size > 0.07 && (h[0]!.y - h[9]!.y) / size > 0.35 && h[9]!.y < 0.92;
}

/**
 * Başparmak aşağı: bilek yukarıda kaldığından `raised` sayılmaz. Faredeki ya da masada duran elle karışmasın diye
 * başparmak elin açıkça en alt noktası olmalı, dört parmak kapalı durmalı ve el görüntünün üst yarısında olmalıdır.
 */
export function thumbDown(hand: Point[], aspect: number): boolean {
  const h = hand.map((p) => flat(p, aspect));
  const size = sizeOf(h);
  const lowest = Math.max(...h.slice(5).map((p) => p.y), h[0]!.y);
  return size > 0.07 && h[9]!.y < 0.6 && (h[4]!.y - lowest) / size > 0.25 && [8, 12, 16, 20].every((tip) => gap(h[tip]!, h[0]!) < gap(h[tip - 2]!, h[0]!) * 1.12);
}

export function poseOf(hand: Point[], aspect: number, pinching = false): Pose {
  const h = hand.map((p) => flat(p, aspect));
  const size = sizeOf(h);
  const wrist = h[0]!;
  const open = (tip: number) => gap(h[tip]!, wrist) > gap(h[tip - 2]!, wrist) * 1.12;
  const [index, middle, ring, pinky] = [open(8), open(12), open(16), open(20)];
  const others = Number(middle) + Number(ring) + Number(pinky);

  // Yumrukta da başparmak işarete yakındır; orada işaret ucu kendi köküne kıvrılmıştır.
  if (gap(h[4]!, h[8]!) / size < (pinching ? 0.5 : 0.3) && gap(h[8]!, h[5]!) / size > 0.45) return "pinch";
  if (index && !others) return "point";
  if (index && middle && !ring && !pinky) return "scroll";
  if (index && others === 3) return "palm";
  if (!index && !others) {
    if (thumbDown(hand, aspect)) return "down";
    if (gap(h[4]!, h[9]!) / size > 0.55 && (h[5]!.y - h[4]!.y) / size > 0.45) return "up";
  }
  return "rest";
}

/** Yavaş harekette titremeyi siler, hızlı harekette gecikmez (One Euro süzgeci). */
class Smooth {
  private value?: number;
  private speed = 0;
  constructor(
    private cutoff = 1.1,
    private beta = 14,
  ) {}
  next(x: number, dt: number): number {
    if (this.value === undefined || dt <= 0) return (this.value = x);
    const alpha = (hz: number) => 1 / (1 + 1 / (2 * Math.PI * hz * dt));
    this.speed += alpha(1) * ((x - this.value) / dt - this.speed);
    return (this.value += alpha(this.cutoff + this.beta * Math.abs(this.speed)) * (x - this.value));
  }
}

const clamp = (n: number) => Math.max(0, Math.min(1, n));
const covered = (p: { x: number; y: number }, b: Box) => p.x > b.x - 0.03 && p.x < b.x + b.width + 0.03 && p.y > b.y - 0.05 && p.y < b.y + b.height + 0.03;

export class Hands {
  private since = 0;
  private seenAt = 0;
  private last?: { x: number; y: number };
  private pose: Pose = "rest";
  private poseAt = 0;
  private next: Pose = "rest";
  private down = false;
  private x = new Smooth();
  private y = new Smooth();
  private cursor = { x: 0.5, y: 0.5 };
  private grab?: { x: number; y: number };
  private anchor = { x: 0, y: 0 };
  private trail: { x: number; y: number; at: number }[] = [];
  private spent = false;
  private wheel = 0;
  private repeatAt = 0;
  private frameAt = 0;

  /** Basılı kalan düğmeyi bırakır ve baştan başlar. */
  reset(): HandEvent | null {
    const held = this.down;
    this.down = false;
    this.since = 0;
    this.last = undefined;
    this.pose = this.next = "rest";
    this.x = new Smooth();
    this.y = new Smooth();
    this.grab = undefined;
    return held ? { button: "up" } : null;
  }

  update(f: HandFrame): { state: HandState; event: HandEvent | null } {
    const dt = Math.min(0.2, Math.max(0, (f.at - this.frameAt) / 1000));
    this.frameAt = f.at;
    if (f.quiet < REST_MS) return { event: this.reset(), state: f.hands.length ? "busy" : "none" };

    const hand = this.choose(f);
    if (!hand) {
      if (this.since && f.at - this.seenAt < LOST_MS) return { event: null, state: this.shown(f.at) };
      return { event: this.reset(), state: "none" };
    }
    if (!this.since) this.since = f.at;
    this.seenAt = f.at;
    const palm = hand[9]!;
    this.last = { x: palm.x, y: palm.y };
    // Ayna: elin sağa gitmesi imleci sağa götürür.
    const at = { x: 1 - palm.x, y: palm.y, at: f.at };
    if (f.at - this.since < ARM_MS) return { event: null, state: "ready" };

    this.settle(poseOf(hand, f.aspect, this.down), f.at, at);
    return { event: this.play(hand, f.at, dt, at), state: this.shown(f.at) };
  }

  private shown(at: number): HandState {
    return at - this.since < ARM_MS || this.pose === "rest" ? "ready" : this.pose;
  }

  private choose(f: HandFrame): Point[] | undefined {
    const free = f.hands.filter((h) => h.length === 21 && (raised(h, f.aspect) || thumbDown(h, f.aspect)) && !f.blocked.some((b) => covered(h[9]!, b)));
    const last = this.last;
    return free.sort((a, b) => (last ? Math.hypot(a[9]!.x - last.x, a[9]!.y - last.y) - Math.hypot(b[9]!.x - last.x, b[9]!.y - last.y) : a[9]!.y - b[9]!.y))[0];
  }

  /** Yeni duruş iki kare sürünce geçerli olur; tek karelik yanlış okuma komut olmasın. */
  private settle(seen: Pose, now: number, at: { x: number; y: number }): void {
    if (seen === this.pose) {
      this.next = seen;
      return;
    }
    // Tıklama yalnızca imleci gösterirken başlar.
    if (seen === "pinch" && this.pose !== "point") return;
    if (seen !== this.next) {
      this.next = seen;
      return;
    }
    this.pose = seen;
    this.poseAt = now;
    this.anchor = { x: at.x, y: at.y };
    this.trail = [];
    this.spent = false;
    this.wheel = 0;
    this.repeatAt = now + 350;
  }

  private play(hand: Point[], now: number, dt: number, at: { x: number; y: number; at: number }): HandEvent | null {
    if (this.pose === "point" || this.pose === "pinch") {
      // İşaret parmağının kökü izlenir: ucu, tıklarken yer değiştirir.
      const knuckle = hand[5]!;
      const x = clamp((1 - this.x.next(knuckle.x, dt) - REACH.left) / (REACH.right - REACH.left));
      const y = clamp((this.y.next(knuckle.y, dt) - REACH.top) / (REACH.bottom - REACH.top));
      const press = this.pose === "pinch";
      const event: HandEvent = {};
      if (press !== this.down) {
        this.down = press;
        event.button = press ? "down" : "up";
        this.grab = press ? { ...this.cursor } : undefined;
      }
      // Tıklarken el biraz oynar; belirgin bir hareket olmadıkça imleç yerinde durur.
      if (this.grab && Math.hypot(x - this.grab.x, y - this.grab.y) < 0.03) return event.button ? event : {};
      this.grab = undefined;
      this.cursor = { x, y };
      return { x, y, ...event };
    }
    const release: HandEvent | null = this.down ? { button: "up" } : null;
    this.down = false;
    this.grab = undefined;
    if (release) return release;

    switch (this.pose) {
      case "scroll": {
        const off = this.anchor.y - at.y;
        const push = Math.sign(off) * Math.max(0, Math.abs(off) - 0.03);
        this.wheel += push * 7000 * dt;
        if (Math.abs(this.wheel) < 40) return null;
        const wheel = Math.round(this.wheel);
        this.wheel = 0;
        return { wheel };
      }
      case "palm":
        return this.palm(now, at);
      case "up":
      case "down":
        if (now < this.repeatAt) return null;
        this.repeatAt = now + 180;
        return { key: this.pose === "up" ? "volume_up" : "volume_down" };
      default:
        return null;
    }
  }

  /** Açık el: durursa müziği durdurur ya da sürdürür, yana savrulursa şarkı değiştirir. */
  private palm(now: number, at: { x: number; y: number; at: number }): HandEvent | null {
    if (this.spent) return null;
    this.trail = [...this.trail.filter((p) => now - p.at < 450), at];
    const first = this.trail[0]!;
    const [dx, dy] = [at.x - first.x, at.y - first.y];
    if (Math.abs(dx) > 0.2 && Math.abs(dy) < Math.abs(dx) / 2) {
      this.spent = true;
      return { key: dx > 0 ? "next" : "previous" };
    }
    if (Math.hypot(at.x - this.anchor.x, at.y - this.anchor.y) > 0.05) {
      this.anchor = { x: at.x, y: at.y };
      this.poseAt = now;
    }
    if (now - this.poseAt < 900) return null;
    this.spent = true;
    return { key: "play_pause" };
  }
}
