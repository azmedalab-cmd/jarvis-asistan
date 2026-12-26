import { clamp, mix, reach, smooth, type Look } from "./look";

/** Bakışın gidebileceği en uzak yer (birim: 1440x900'lük tasarımın pikseli) */
export const GAZE = { x: 70, y: 26 };
/** Kırpma (sn): hızlı kapanır, bir an durur, ağır açılır. */
const BLINK = { shut: 0.085, hold: 0.125, open: 0.36 };
const DOUBLE = 0.16;

/**
 * Gözün canlılığı: düzensiz kırpma, sıçrayıp duran bakış, nefes alan gözbebeği. Gerçek göz süzülmez, bir yerden öbürüne
 * sıçrar ve orada durur; yalnızca hareket eden birini izlerken süzülür.
 */
export class Life {
  lid = 0;
  x = 0;
  y = 0;
  pupil = 1;
  /** Kameradan ya da fareden gelen hedef; yoksa kendi gezinir. */
  private target?: { x: number; y: number } | undefined;
  private jump = { fromX: 0, fromY: 0, toX: 0, toY: 0, at: 1, time: 1 };
  private hold = 1.2;
  private small = { x: 0, y: 0, hold: 0 };
  private blinkAt = -1;
  private nextBlink = 2.2;
  private depth = 1;
  /** 1 olağan kırpma; büyüdükçe ağırlaşır. */
  private slow = 1;
  /** Sıradaki kırpma ağırdır. */
  private gentle = false;
  /** Ürkmenin saniyesi; yoksa eksi */
  private startled = -1;
  /** Mahcupken kaçamak bakıyor */
  private peeking = false;
  private clock = 0;
  private steadyUntil = 0;
  /** Uzun süre kimse seslenmeyince büyür: bakışı daha seyrek gezinir. */
  rest = 0;

  constructor(private random: () => number) {}

  /** Kırpıyor, uzağa sıçrıyor ya da hareket eden birini izliyor; bu anlar 60 kare ister. */
  get moving(): boolean {
    const { jump, target } = this;
    const chase = target ? Math.hypot(target.x - this.x, target.y - this.y) > 9 : false;
    return this.blinkAt >= 0 || this.startled >= 0 || chase || (jump.at < jump.time && Math.hypot(jump.toX - jump.fromX, jump.toY - jump.fromY) > 30);
  }

  /** Kendiliğinden kıpırdamasına kalan süre (sn); kıpırdıyorsa 0. Yalnızca bu anlarda çizilen gözün saati (`velmor.ts`). */
  due(look: Look): number {
    const { jump, target } = this;
    if (this.moving || jump.at < jump.time) return 0;
    const blink = Math.max(this.nextBlink / look.blink, this.steadyUntil - this.clock);
    return Math.max(0, target ? blink : Math.min(blink, this.hold));
  }
  /** Çizilmeden geçen süre */
  pass(seconds: number, look: Look): void {
    this.clock += seconds;
    this.nextBlink -= seconds * look.blink;
    this.hold -= seconds;
    this.small.hold -= seconds;
  }

  /** Bakılacak yer, -1 ile 1 arası; `null` olunca kendi hâline döner. */
  look(x: number, y: number): void {
    this.target = { x: clamp(x, -1, 1) * GAZE.x, y: clamp(y, -1, 1) * GAZE.y };
  }
  release(): void {
    this.target = undefined;
    this.hold = 0.3;
  }
  blink(depth = 1): void {
    if (this.blinkAt >= 0) return;
    this.blinkAt = 0;
    this.depth = depth;
    this.slow = 1;
  }
  /** Moda girerken: ağır, tam bir kırpma. Süren kırpma varsa kaldığı yerden kapanır. */
  shift(slow: number): void {
    const closed = this.blinkAt < 0 ? 0 : this.closed();
    this.blinkAt = BLINK.shut * closed;
    this.depth = 1;
    this.slow = slow;
  }
  /** Bir şey ters gidince ürker: gözü bir an açılır, sıkıca kırpar, sonra bakışını kaçırır. */
  flinch(): void {
    this.startled = 0;
    this.peeking = true;
    this.hold = 0.42;
  }
  /** Uyanınca: kullanıcıya bakar, az sonra ağırca bir kez kırpar. */
  greet(): void {
    this.hush(0.42);
    this.gentle = true;
    this.jump.at = this.jump.time;
    this.hold = 1.6;
  }
  /** Bir hareket sürerken araya kendiliğinden kırpma girmez; başlamış kırpma kapanmadan geri açılır. */
  steady(seconds: number): void {
    this.steadyUntil = this.clock + seconds;
    if (this.blinkAt < 0 || this.blinkAt >= BLINK.hold) return;
    // Açılışın, göz o anki kadar kapalıyken geçtiği yer (`closed` tersinden)
    const open = 1 - this.closed();
    this.blinkAt = BLINK.hold + (BLINK.open - BLINK.hold) * (0.5 - Math.sin(Math.asin(1 - 2 * open) / 3)) ** 1.25;
    this.slow = 0.8;
  }
  /** Bir sonraki kırpma en erken `seconds` sonra */
  hush(seconds: number): void {
    this.blinkAt = -1;
    this.nextBlink = seconds;
  }

  /** Hareketsiz hâli: kapak ve gözbebeği hâle uyar, gerisi durur. */
  still(look: Look): void {
    this.lid = look.lid;
    this.pupil = look.pupil;
    this.x = this.target?.x ?? 0;
    this.y = this.target?.y ?? 0;
  }

  step(dt: number, look: Look, level: number): void {
    this.clock += dt;
    this.gaze(dt, look);
    const t = this.clock;
    const breath = 0.022 * Math.sin(t * 1.35) + 0.014 * Math.sin(t * 2.9 + 1);
    const want = look.pupil * (1 + breath) + level * (0.09 * look.gather + 0.06 * look.voice);
    // Gözbebeği ışıkta çabuk küçülür, karanlıkta ağır büyür.
    this.pupil += (want - this.pupil) * reach(dt, want < this.pupil ? 0.13 : 0.3);
    const rest = look.lid + (this.y / GAZE.y) * 0.07 - level * 0.035 * look.voice;
    this.lid = Math.min(1, 1 - (1 - rest) * (1 - this.shut(dt, look))) - this.startle(dt);
  }

  private startle(dt: number): number {
    if (this.startled < 0) return 0;
    const before = this.startled;
    this.startled += dt;
    if (before < 0.16 && this.startled >= 0.16) this.blink(1);
    if (this.startled > 0.3) this.startled = -1;
    return this.startled < 0 ? 0 : 0.13 * Math.sin(Math.PI * clamp(this.startled / 0.3));
  }

  private shut(dt: number, look: Look): number {
    if (this.blinkAt < 0) {
      this.nextBlink -= dt * look.blink;
      if (this.nextBlink > 0 || this.clock < this.steadyUntil) return 0;
      this.blink();
      if (this.gentle) this.slow = 1.6;
      this.gentle = false;
    }
    this.blinkAt += dt / this.slow;
    if (this.blinkAt >= BLINK.open) {
      this.blinkAt = -1;
      this.nextBlink = this.slow < 1.3 && this.random() < DOUBLE ? 0.12 : Math.min(9, 1.6 - Math.log(1 - this.random()) * 2.8);
      return 0;
    }
    return this.closed();
  }
  private closed(): number {
    const { shut, hold, open } = BLINK;
    const t = this.blinkAt;
    return this.depth * (t < shut ? smooth(t / shut) : t < hold ? 1 : 1 - smooth(Math.pow((t - hold) / (open - hold), 0.8)));
  }

  private gaze(dt: number, look: Look): void {
    const { target, jump, small, random } = this;
    small.hold -= dt;
    if (small.hold <= 0) Object.assign(small, { x: (random() - 0.5) * 7, y: (random() - 0.5) * 4, hold: 0.5 + random() * 1.4 });
    if (jump.at < jump.time) {
      jump.at += dt;
      const k = smooth(jump.at / jump.time);
      this.x = mix(jump.fromX, jump.toX, k);
      this.y = mix(jump.fromY, jump.toY, k);
    } else if (target) {
      const [x, y] = [target.x + small.x, target.y + small.y];
      if (Math.hypot(x - this.x, y - this.y) > 16) this.leap(x, y);
      else {
        const k = reach(dt, 0.14);
        this.x += (x - this.x) * k;
        this.y += (y - this.y) * k;
      }
    } else {
      this.hold -= dt;
      if (this.hold <= 0 && look.shy > 0.5) {
        this.peeking = !this.peeking;
        this.hold = this.peeking ? 0.45 + random() * 0.4 : 1.1 + random() * 1.3;
        this.leap(this.peeking ? 4 : look.gazeX + (random() - 0.5) * 10, this.peeking ? 0 : look.gazeY + (random() - 0.5) * 5);
      } else if (this.hold <= 0) {
        const far = random() < 0.38 ? 1 : 0.28;
        const angle = random() * Math.PI * 2;
        this.hold = (0.7 + random() * random() * 3.6) * (1 + this.rest);
        this.leap(look.gazeX + Math.cos(angle) * 50 * far * look.roam, look.gazeY + Math.sin(angle) * 15 * far * look.roam);
      }
    }
  }

  private leap(x: number, y: number): void {
    const far = Math.hypot(x - this.x, y - this.y);
    this.jump = { fromX: this.x, fromY: this.y, toX: clamp(x, -GAZE.x, GAZE.x), toY: clamp(y, -GAZE.y, GAZE.y), at: 0, time: 0.05 + far * 0.0011 };
    // Büyük bakış değişimine çoğu zaman bir kırpma eşlik eder.
    if (far > 40 && this.clock > this.steadyUntil && this.random() < 0.4) this.blink(0.9);
  }
}
