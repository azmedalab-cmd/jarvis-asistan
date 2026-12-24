/**
 * Kameradaki eli imleç, tıklama, kaydırma ve komut hareketlerine çevirir. Görüntüyle işi yoktur;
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
interface Spot {
  x: number;
  y: number;
}

/**
 * point: imleç · pinch: baş + işaret (tıklama) · right: baş + orta (sağ tıklama) · scroll: iki parmak · volume: üç parmak ·
 * palm: açık el · thumb: başparmak yukarı · ok: 👌 · rock: işaret + serçe · call: baş + serçe · rest: hiçbiri (yumruk)
 */
export type Pose = "point" | "pinch" | "right" | "scroll" | "volume" | "palm" | "thumb" | "ok" | "rock" | "call" | "rest";
export type HandState = "none" | "busy" | "ready" | "zoom" | Exclude<Pose, "rest">;
/** İşini kullanıcının seçebildiği hareketler */
export type HandGesture = "palm" | "swipe_left" | "swipe_right" | "swipe_up" | "swipe_down" | "thumb" | "ok" | "rock" | "call";

export interface HandEvent {
  x?: number;
  y?: number;
  /** right: sağ tıklama, tek seferde basılıp bırakılır */
  button?: "down" | "up" | "right";
  wheel?: number;
  /** Yakınlaştırma basamağı: 1 yakın, -1 uzak */
  zoom?: number;
  key?: "volume_up" | "volume_down";
  gesture?: HandGesture;
  /** Hareket sürüyor; yalnızca ses gibi üst üste yapılan işlerde kullanılır. */
  repeat?: boolean;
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
  /** Son görülen yüzün yeri */
  face?: Box;
}

/** Gerçek fare ya da klavye kullanıldıktan sonra elin beklediği süre */
export const REST_MS = 1500;
/** El bu kadar süre havada durmadan hiçbir şey yapmaz: önünden geçen el komut sayılmasın. */
const ARM_MS = 350;
/** Kamera eli kısa süre kaybederse sürükleme kopmasın. */
const LOST_MS = 250;
/** Hızla savrulan el görüntüde bulanıklaşır ve kaybolur; daha uzun kaybolan el başka yere götürülüyordur. */
const BLUR_MS = 420;
/** Tıklamadan ve imleci göstermeye başladıktan sonra sağ tıklama bu süre başlamaz. */
const PASS_MS = 400;
/** Savurma bu sürede biter. */
const SWIPE_MS = 450;
/** Aynı yöne iki savurma arası en az bu kadardır. */
const AGAIN_MS = 500;
/** İki elden biri inince kalan el bu süre savurma sayılmaz. */
const PAIR_MS = 700;
/** İki kare arası bundan uzunsa bilgisayar takılmıştır; aradaki süre "tutma" sayılmaz. */
const STALL_MS = 200;
/** Elin gezdiği alan ekranın tamamına yayılır; kolu sonuna kadar uzatmak gerekmez. */
const REACH = { left: 0.24, right: 0.76, top: 0.28, bottom: 0.78 };
/** Komut hareketi bu kadar kıpırdamadan durunca sayılır; konuşurken oynayan el komut olmasın. */
const HOLD_MS = 550;
/** Savurmadan önce biraz duran el müziği durdurmasın. */
const PALM_MS = 1100;
const REPEAT_MS = 180;
/** Ters yöne savurma, elin geri dönüşüdür. */
const RETURN_MS = 1200;

/** El bir anda bu orandan çok küçülemez. */
const SHRINK = 0.72;

const flat = (p: Point, aspect: number): Point => ({ x: p.x * aspect, y: p.y, z: p.z * aspect });
const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const far = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);
const sizeOf = (h: Point[]) => gap(h[0]!, h[9]!);
/** Elin görüntüdeki boyu, derinlik katılmadan. Yanlış sanılan el derinlikle büyük, görüntüde yarı boyda çıkar. */
const seenSize = (h: Point[], aspect: number) => far(flat(h[0]!, aspect), flat(h[9]!, aspect));

/** Parmak ucunun bileğe uzaklığı / orta eklemininki: düz parmakta 1,26 ve üstü, kapalıda 1,0'ın altı (yapay elle ölçüldü). */
const reach = (h: Point[], tip: number) => gap(h[tip]!, h[0]!) / gap(h[tip - 2]!, h[0]!);
const OPEN = 1.12;
const SHUT = 1.06;

/** El havada ve kameraya dönük mü? Klavyedeki elde parmaklar bilekten aşağıdadır. */
export function raised(hand: Point[], aspect: number): boolean {
  const h = hand.map((p) => flat(p, aspect));
  const size = sizeOf(h);
  return size > 0.07 && (h[0]!.y - h[9]!.y) / size > 0.35 && h[9]!.y < 0.92;
}

/**
 * Başparmak yukarı: kol yatay durabildiğinden `raised` sayılmayabilir. Masada duran elle karışmasın diye
 * başparmak elin açıkça en üst noktası olmalı ve dört parmak kapalı durmalıdır.
 */
export function thumbUp(hand: Point[], aspect: number): boolean {
  const h = hand.map((p) => flat(p, aspect));
  const size = sizeOf(h);
  const top = Math.min(h[0]!.y, ...h.slice(5).map((p) => p.y));
  return size > 0.07 && h[9]!.y < 0.8 && (top - h[4]!.y) / size > 0.3 && gap(h[4]!, h[9]!) / size > 0.6 && [8, 12, 16, 20].every((tip) => reach(h, tip) < SHUT);
}

/** `now`: şu anki duruş. Başlamış bir tıklama, parmaklar belirgin açılmadan bitmez. */
export function poseOf(hand: Point[], aspect: number, now: Pose = "rest"): Pose {
  const h = hand.map((p) => flat(p, aspect));
  const size = sizeOf(h);
  const [index, middle, ring, pinky] = [reach(h, 8), reach(h, 12), reach(h, 16), reach(h, 20)];
  const open = [index, middle, ring, pinky].map((r) => r > OPEN);
  const shut = [index, middle, ring, pinky].map((r) => r < SHUT);
  const others = open.slice(1).filter(Boolean).length;
  const touch = gap(h[4]!, h[8]!) / size;
  const touchMiddle = gap(h[4]!, h[12]!) / size;
  const pointing = now === "point" || now === "pinch" || now === "right";

  // Yumrukta da başparmak işarete yakındır; orada işaret parmağı daha kıvrıktır (gerçek elde 0,66-0,84; tıklarken 0,88 ve üstü).
  if (pointing && index > (now === "pinch" ? 0.8 : 0.86) && touch < (now === "pinch" ? 0.65 : 0.48) && touch <= touchMiddle) return "pinch";
  // İmleci gösterirken başparmak kapalı orta parmağın üstünde durabilir (oranı 0,75'in altında); sağ tıklamada orta parmak öne uzanır.
  // Az uzatılan orta parmakta değmenin açıkça görülmesi gerekir. Sağ tıklarken başparmak işaret parmağından uzaktır
  // (gerçek elde en az 0,95 el boyu); tıklamaya giderken orta parmağın yanından geçen başparmak ise işarete yakındır.
  if (now === "right" && open[0] && middle > 0.66 && touchMiddle < 0.5) return "right";
  if (pointing && open[0] && !open[2] && !open[3] && touch > 0.7 && (middle > 0.78 ? touchMiddle < 0.43 : middle > 0.72 && touchMiddle < 0.25)) return "right";
  // Tıklarken öbür parmaklar da açılabilir; imleci gösteren el için bu yine tıklamadır.
  if (touch < (now === "ok" ? 0.65 : 0.5) && others === 3) return pointing ? "pinch" : "ok";
  if (open[0] && !others) return "point";
  if (open[0] && open[1] && !open[2] && !open[3]) return "scroll";
  // Yüzük parmağını tek başına kaldırmak zordur: serçe de yarıya kadar kalkar (açık elde yüzükten bu kadar geride kalmaz).
  // Yüzük yerine serçe de olur.
  if (open[0] && open[1] && ((open[2] && (shut[3] || (pinky < 1.18 && ring - pinky > 0.2))) || (shut[2] && open[3]))) return "volume";
  if (open[0] && others === 3) return "palm";
  if (open[0] && shut[1] && shut[2] && open[3]) return "rock";
  if (shut[0] && shut[1] && shut[2] && open[3] && gap(h[4]!, h[9]!) / size > 0.8 && gap(h[4]!, h[17]!) / size > 1.1) return "call";
  if (thumbUp(hand, aspect)) return "thumb";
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

const clamp = (n: number, min = 0, max = 1) => Math.max(min, Math.min(max, n));

/**
 * Ekrandaki imleç (0-1). Dururken kıpırdamaz; tıklarken sabitlenir ve sabitlik bitince sıçramaz:
 * aradaki fark, el gezdikçe eriyip gider.
 */
class Cursor {
  /** Bu kadar küçük oynama (1920 pikselde ~7 piksel) titremedir. */
  private static readonly STILL = 0.0035;
  private x = new Smooth();
  private y = new Smooth();
  private aim?: Spot;
  private off: Spot = { x: 0, y: 0 };
  private pin?: { aim: Spot; until: number; slack: number };
  at?: Spot;

  /** İmleci olduğu yerde tutar; el `slack` kadar uzaklaşınca ya da süre dolunca bırakır. */
  hold(until: number, slack: number): void {
    if (this.aim) this.pin = { aim: this.aim, until, slack };
  }
  get held(): boolean {
    return this.pin !== undefined;
  }

  /** İmleç oynadıysa yeni yeri */
  follow(knuckle: Point, now: number, dt: number): Spot | null {
    // Ayna: elin sağa gitmesi imleci sağa götürür.
    const aim = {
      x: (1 - this.x.next(knuckle.x, dt) - REACH.left) / (REACH.right - REACH.left),
      y: (this.y.next(knuckle.y, dt) - REACH.top) / (REACH.bottom - REACH.top),
    };
    const moved = this.aim ? far(aim, this.aim) : 0;
    this.aim = aim;
    if (!this.at) return (this.at = { x: clamp(aim.x), y: clamp(aim.y) });
    if (this.pin) {
      if (now < this.pin.until && far(aim, this.pin.aim) < this.pin.slack) return null;
      this.pin = undefined;
      this.off = { x: aim.x - this.at.x, y: aim.y - this.at.y };
    }
    const keep = Math.max(0, 1 - moved * 5);
    this.off = { x: this.off.x * keep, y: this.off.y * keep };
    const want = { x: clamp(aim.x - this.off.x), y: clamp(aim.y - this.off.y) };
    const d = far(want, this.at);
    if (d <= Cursor.STILL) return null;
    const k = 1 - Cursor.STILL / d;
    return (this.at = { x: this.at.x + (want.x - this.at.x) * k, y: this.at.y + (want.y - this.at.y) * k });
  }
}

const covered = (p: Spot, b: Box) => p.x > b.x - 0.03 && p.x < b.x + b.width + 0.03 && p.y > b.y - 0.05 && p.y < b.y + b.height + 0.03;

export class Hands {
  private since = 0;
  private seenAt = 0;
  private frameAt = 0;
  private last?: Spot;
  private size = 0;
  private pose: Pose = "rest";
  private next: { pose: Pose; at: number } = { pose: "rest", at: 0 };
  /** Duruşun başladığı ya da elin en son belirgin oynadığı an ve yer */
  private still: { x: number; y: number; at: number } = { x: 0, y: 0, at: 0 };
  /** Kaydırma ve ses, duruşun başladığı yüksekliğe göre ölçülür. */
  private anchor = 0;
  private spent = false;

  private cursor = new Cursor();
  private down = false;
  private touches: { gap: number; at: number }[] = [];

  private wheel = 0;
  private repeatAt = 0;
  /** Açık elin son yolu. Duruş yerleşmeden de tutulur: hızlı savurmada beklemeye vakit yoktur. */
  private trail: { x: number; y: number; at: number }[] = [];
  private swiped?: { gesture: HandGesture; at: number };
  /** Dikey savurma, el görüntüde durunca sayılır: indirilen el "masaüstünü göster" demek değildir. */
  private falling?: { gesture: HandGesture; at: number; from: number; end: number };
  private zoom?: { since: number; seen: number; spread: number; base: number };
  private pairAt = -Infinity;
  private pinchedAt = -Infinity;
  /** İşaret parmağının imleci göstermeye başladığı an */
  private pointedAt = -Infinity;

  /** Yalnızca tek ele bakmak yeter mi? İmleç, kaydırma ve ses tek elle yapılır; açık ele ikinci el katılabilir. */
  get solo(): boolean {
    return this.since > 0 && ["point", "pinch", "right", "scroll", "volume"].includes(this.pose);
  }
  /** `hand`, izlenen el mi? Tek ele bakan model faredeki öbür ele kayabilir. */
  same(hand: Point[] | undefined, aspect: number): boolean {
    return !!hand && !!this.last && far(hand[9]!, this.last) < 0.15 && seenSize(hand, aspect) > this.size * SHRINK;
  }

  /** Düğme şu an basılı mı? */
  get dragging(): boolean {
    return this.down;
  }

  /** Basılı kalan düğmeyi bırakır ve baştan başlar. */
  reset(): HandEvent | null {
    const held = this.down;
    this.down = false;
    this.since = 0;
    this.last = undefined;
    this.pose = "rest";
    this.next = { pose: "rest", at: 0 };
    this.cursor = new Cursor();
    this.touches = [];
    this.trail = [];
    this.swiped = this.falling = this.zoom = undefined;
    return held ? { button: "up" } : null;
  }

  update(f: HandFrame): { state: HandState; event: HandEvent | null } {
    const passed = Math.max(0, f.at - this.frameAt);
    const dt = Math.min(0.2, passed / 1000);
    this.frameAt = f.at;
    const stall = passed - STALL_MS;
    if (stall > 0 && this.since) for (const from of [this.still, this.next]) from.at += stall;
    if (f.quiet < REST_MS) return { event: this.reset(), state: f.hands.length ? "busy" : "none" };

    const free = this.free(f);
    const hand = free[0];
    if (!hand) {
      if (this.since && f.at - this.seenAt < (this.trail.length ? BLUR_MS : LOST_MS)) return { event: null, state: this.shown(f.at) };
      return { event: this.reset(), state: "none" };
    }
    if (!this.since) this.since = f.at;
    this.seenAt = f.at;
    const palm = hand[9]!;
    this.last = { x: palm.x, y: palm.y };
    this.size = seenSize(hand, f.aspect);
    // Uzaklıklar görüntünün boyuyla ölçülür; yatay ve dikey aynı birimde olsun.
    const at = { x: (1 - palm.x) * f.aspect, y: palm.y, at: f.at };
    // Bir kare açıkça görülen sağ tıklama, ikinci karede parmaklar biraz oynasa da sürer.
    let seen = poseOf(hand, f.aspect, this.next.pose === "right" && this.pose === "point" ? "right" : this.pose);
    // Tıkladıktan sonra açılan başparmak da, açık elden işarete geçerken kapanan parmaklar da bir an sağ tıklamaya benzer.
    if (seen === "pinch") this.pinchedAt = f.at;
    else if (seen === "right" && this.pose !== "right" && f.at - Math.max(this.pinchedAt, this.pointedAt) < PASS_MS) seen = "point";
    if (seen === "palm") this.trail = [...this.trail.filter((p) => f.at - p.at < 1000), at];
    if (f.at - this.since < ARM_MS) return { event: null, state: "ready" };

    const zoom = this.both(free, f);
    if (zoom !== undefined) return { event: zoom ? { zoom } : null, state: "zoom" };

    this.settle(seen, f.at, at);
    if (this.pose !== "palm" && this.pose !== "rest") this.trail = [];
    else if (seen === "palm") {
      const swipe = this.stroke(at, sizeOf(hand.map((p) => flat(p, f.aspect))));
      if (swipe || this.falling) return { event: swipe, state: this.shown(f.at) };
    }
    return { event: this.play(hand, f, dt, at), state: this.shown(f.at) };
  }

  private shown(at: number): HandState {
    if (this.zoom) return "zoom";
    return at - this.since < ARM_MS || this.pose === "rest" ? "ready" : this.pose;
  }

  /** Kullanılabilecek eller; ilki yönetendir. İzlenen el varsa o sürer, yoksa en yukarıdaki seçilir. */
  private free(f: HandFrame): Point[][] {
    const sizes = new Map(f.hands.filter((h) => h.length === 21).map((h) => [h, sizeOf(h.map((p) => flat(p, f.aspect)))]));
    const biggest = Math.max(0, ...sizes.values());
    const last = this.last;
    // Parmaklar kapanıp açılırken model, elin üstünde yarı boyda bir el daha sanabiliyor; bir an yalnız onu da görebiliyor.
    const ghost = (h: Point[]) => {
      const size = seenSize(h, f.aspect);
      if (last && f.at - this.seenAt < 400 && size < this.size * SHRINK && far(h[9]!, last) < 0.15) return true;
      return [...sizes.keys()].some((other) => {
        const big = seenSize(other, f.aspect);
        return other !== h && size < big && far(flat(h[9]!, f.aspect), flat(other[9]!, f.aspect)) < big;
      });
    };
    return [...sizes]
      .filter(([h, size]) => {
        const palm = h[9]!;
        // Arkadaki birinin eli, öndekinin yanında küçük kalır.
        if (size < biggest * 0.5 || ghost(h) || (!raised(h, f.aspect) && !thumbUp(h, f.aspect)) || f.blocked.some((b) => covered(palm, b))) return false;
        // Çeneyi tutan ya da yüzü kaşıyan el yüzle aynı uzaklıktadır; kameraya uzanan el daha büyük görünür.
        return !f.face || size > f.face.height * 0.55 || !(palm.x > f.face.x && palm.x < f.face.x + f.face.width && palm.y > f.face.y && palm.y < f.face.y + f.face.height);
      })
      .map(([h]) => h)
      .sort((a, b) => (last ? far(a[9]!, last) - far(b[9]!, last) : a[9]!.y - b[9]!.y));
  }

  /** İki açık el: araları açılınca yakınlaştırır. İki el açık değilse `undefined`. */
  private both(free: Point[][], f: HandFrame): number | undefined {
    const palms = free.filter((h) => poseOf(h, f.aspect) === "palm");
    // Model bazen tek eli üst üste iki el sanır; gerçek iki elin arası açıktır.
    const apart = palms.length > 1 && far(flat(palms[0]![9]!, f.aspect), flat(palms[1]![9]!, f.aspect)) > 1.2 * sizeOf(palms[0]!.map((p) => flat(p, f.aspect)));
    if (!apart || this.down) {
      // Ellerden biri bir an görülemezse yakınlaştırma kopmasın.
      if (this.zoom && !this.down && f.at - this.zoom.seen < LOST_MS) return 0;
      if (this.zoom) {
        this.pairAt = f.at;
        this.zoom = undefined;
        // Ellerden biri inince kalan açık el müziği durdurmasın.
        this.pose = "palm";
        this.next = { pose: "palm", at: f.at };
        this.spent = true;
      }
      return undefined;
    }
    const [a, b] = palms.map((h) => flat(h[9]!, f.aspect)) as [Point, Point];
    const spread = far(a, b);
    this.zoom ??= { since: f.at, seen: f.at, spread, base: spread };
    this.zoom.seen = f.at;
    this.zoom.spread += (spread - this.zoom.spread) * 0.5;
    if (f.at - this.zoom.since < ARM_MS) {
      this.zoom.base = this.zoom.spread;
      return 0;
    }
    const steps = Math.log(this.zoom.spread / this.zoom.base) / Math.log(1.12);
    if (Math.abs(steps) < 1) return 0;
    this.zoom.base *= 1.12 ** Math.sign(steps);
    return Math.sign(steps);
  }

  /** Yeni duruş iki kare sürünce geçerli olur; tek karelik yanlış okuma komut olmasın. */
  private settle(seen: Pose, now: number, at: Spot): void {
    if (seen === this.pose) {
      this.next = { pose: seen, at: now };
      return;
    }
    if (seen !== this.next.pose) {
      this.next = { pose: seen, at: now };
      return;
    }
    // Hızlı izlerken iki kare çok kısadır.
    if (now - this.next.at < 45) return;
    // Komut hareketinden çıkarken parmaklar bir an imleç gibi durur; imleç oraya uçmasın.
    const pointing = this.pose === "pinch" || this.pose === "right" || this.pose === "rest" || this.pose === "scroll";
    if (seen === "point" && !pointing && now - this.next.at < 250) return;
    if (seen === "point" && this.pose !== "pinch" && this.pose !== "right") this.pointedAt = now;
    this.pose = seen;
    this.still = { ...at, at: now };
    this.anchor = at.y;
    this.spent = false;
    this.falling = undefined;
    this.wheel = 0;
    this.repeatAt = now + HOLD_MS;
  }

  private play(hand: Point[], f: HandFrame, dt: number, at: { x: number; y: number; at: number }): HandEvent | null {
    const now = f.at;
    if (this.pose === "point" || this.pose === "pinch" || this.pose === "right") return this.point(hand, f, dt);
    this.touches = [];
    if (this.down) {
      this.down = false;
      this.cursor.hold(now + 450, 0.045);
      return { button: "up" };
    }
    if (far(at, this.still) > 0.06) this.still = { ...at };

    switch (this.pose) {
      case "scroll": {
        const push = this.push(at.y, 0.03);
        this.wheel += push * 7000 * dt;
        if (Math.abs(this.wheel) < 40) return null;
        const wheel = Math.round(this.wheel);
        this.wheel = 0;
        return { wheel };
      }
      case "volume": {
        // Eli yükseltmek sesi açar, indirmek kısar; uzaklaştıkça hızlanır.
        const push = this.push(at.y, 0.04);
        if (!push || now < this.repeatAt) return null;
        this.repeatAt = now + clamp(260 - Math.abs(push) * 1400, 90, 260);
        return { key: push > 0 ? "volume_up" : "volume_down" };
      }
      case "palm":
        // Masada ya da kucakta dinlenen el görüntünün altındadır (gerçek elde 0,82; bilerek tutulan el 0,63'ü geçmez).
        if (this.spent || at.y > 0.76 || now - this.still.at < PALM_MS) return null;
        this.spent = true;
        return { gesture: "palm" };
      case "thumb": {
        if (now < this.repeatAt) return null;
        this.repeatAt = now + REPEAT_MS;
        const repeat = this.spent;
        this.spent = true;
        return { gesture: "thumb", ...(repeat && { repeat }) };
      }
      case "ok":
      case "rock":
      case "call":
        if (this.spent || now - this.still.at < HOLD_MS) return null;
        this.spent = true;
        return { gesture: this.pose };
      default:
        return null;
    }
  }

  /** Elin başladığı yükseklikten farkı; küçük oynamalar sayılmaz. Yukarısı artı. */
  private push(y: number, dead: number): number {
    const off = this.anchor - y;
    return Math.sign(off) * Math.max(0, Math.abs(off) - dead);
  }

  /** İmleç, tıklama, sürükleme ve sağ tıklama */
  private point(hand: Point[], f: HandFrame, dt: number): HandEvent | null {
    const now = f.at;
    const h = hand.map((p) => flat(p, f.aspect));
    const press = this.pose === "pinch";
    // Parmaklar birleşmeye başlayınca imleç durur: tıklama, başlarken gösterilen yere gitsin.
    const touch = Math.min(gap(h[4]!, h[8]!), gap(h[4]!, h[12]!)) / sizeOf(h);
    this.touches = [...this.touches.filter((t) => now - t.at < 260), { gap: touch, at: now }];
    const closing = touch < 0.8 && Math.max(...this.touches.map((t) => t.gap)) - touch > 0.18;
    if (closing && !this.down && !this.cursor.held) this.cursor.hold(now + 300, 0.035);

    // İşaret parmağının kökü izlenir: ucu, tıklarken yer değiştirir.
    const moved = this.cursor.follow(hand[5]!, now, dt);
    if (this.pose === "right") {
      if (this.spent) return null;
      this.spent = true;
      this.cursor.hold(now + 450, 0.045);
      return { ...this.cursor.at, button: "right" };
    }
    if (press !== this.down) {
      this.down = press;
      // Basılıyken belirgin hareket sürüklemedir. Bırakınca kısa süre durur ki çift tıklama aynı yere gelsin.
      this.cursor.hold(press ? Infinity : now + 450, press ? 0.035 : 0.045);
      return { ...this.cursor.at, button: press ? "down" : "up" };
    }
    return moved && { ...moved };
  }

  /** Savurma bittiyse komutunu verir. Dikey savurma, el görüntüde durunca ya da geri dönünce sayılır. */
  private stroke(at: { x: number; y: number; at: number }, size: number): HandEvent | null {
    const now = at.at;
    if (now - this.pairAt < PAIR_MS) {
      this.trail = [];
      return null;
    }
    const before = this.trail.at(-2);
    if (this.falling && now - this.falling.at > 700) this.falling = undefined;
    if (this.falling) {
      const { gesture, from, at: since } = this.falling;
      const down = gesture === "swipe_down" ? 1 : -1;
      if ((at.y - this.falling.end) * down > 0) this.falling.end = at.y;
      const [way, back] = [Math.abs(this.falling.end - from), (this.falling.end - at.y) * down];
      const speed = before ? far(at, before) / Math.max(0.001, (now - before.at) / 1000) : 0;
      // Savurmadan önce el ters yöne biraz gerilir; asıl hareket ondan uzundur.
      const wound = back > way * 1.25;
      // Duran ya da geri dönen el görüntüden çıkmıyordur.
      if (wound || speed < 0.35 || (back > 0.03 && now - since > 180)) {
        this.falling = undefined;
        return this.swipe(wound ? (down > 0 ? "swipe_up" : "swipe_down") : gesture, at);
      }
      return null;
    }
    // Uzaktaki el görüntüde küçüktür ve daha az yol alır.
    const long = clamp(size * 1.3, 0.14, 0.3);
    for (const [i, from] of this.trail.entries()) {
      const start = now - from.at <= SWIPE_MS && this.starts(i);
      if (!start) continue;
      const [dx, dy] = [at.x - from.x, at.y - from.y];
      const across = Math.abs(dx) > long && Math.abs(dy) < Math.abs(dx) / 2;
      if (!across && !(Math.abs(dy) > long * 0.9 && Math.abs(dx) < Math.abs(dy) / 2)) continue;
      const gesture = across ? (dx > 0 ? "swipe_right" : "swipe_left") : dy > 0 ? "swipe_down" : "swipe_up";
      // Sallanan el her dönüşte ters yöne gider; ters yöne savurmak için önce durmak gerekir.
      if (start !== "still" && this.swiped && this.swiped.gesture !== gesture) continue;
      // Aşağıdan görüntüye kaldırılan el yukarı savrulmuş değildir.
      if (gesture === "swipe_up" && from.y > 0.78) continue;
      if (across) return this.swipe(gesture, at);
      this.falling = { gesture, at: now, from: from.y, end: at.y };
      return null;
    }
    return null;
  }

  /** Savurma, elin durduğu ya da yön değiştirdiği yerde başlar. Görüntüye hızla giren el savurma değildir. */
  private starts(i: number): "still" | "rest" | "turn" | undefined {
    const [before, from, after] = [this.trail[i - 1], this.trail[i]!, this.trail[i + 1]];
    if (!before || !after) return undefined;
    const near = this.trail.slice(0, i).filter((p, k, all) => from.at - p.at < 300 && all.slice(k).every((q) => far(q, from) < 0.06));
    const stood = near.length ? from.at - near[0]!.at : 0;
    if (stood >= 60) return stood >= 180 ? "still" : "rest";
    const turn = (a: number, b: number, c: number) => (b - a) * (c - b) < 0 && Math.abs(b - a) > 0.05;
    return turn(before.x, from.x, after.x) || turn(before.y, from.y, after.y) ? "turn" : undefined;
  }

  private swipe(gesture: HandGesture, at: { x: number; y: number; at: number }): HandEvent | null {
    const now = at.at;
    this.trail = [at];
    const last = this.swiped;
    if (last && now - last.at < (last.gesture === gesture ? AGAIN_MS : RETURN_MS)) return null;
    // Savrulup duran el müziği durdurmasın.
    this.pose = "palm";
    this.next = { pose: "palm", at: now };
    this.still = { ...at };
    this.spent = true;
    this.swiped = { gesture, at: now };
    return { gesture };
  }
}
