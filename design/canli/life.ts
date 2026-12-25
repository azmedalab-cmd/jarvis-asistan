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
  private shock = 0;
  private clock = 0;

  constructor(private random: () => number) {}

  /** Kırpıyor, sıçrıyor ya da birini izliyor; bu anlar 60 kare ister. */
  get moving(): boolean {
    const chase = this.target ? Math.hypot(this.target.x + this.small.x - this.x, this.target.y + this.small.y - this.y) > 1.5 : false;
    return this.blinkAt >= 0 || this.jump.at < this.jump.time || chase;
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
  /** Hata anında irkilir: yarım kırpar, başını iki yana sallar gibi bakar. */
  flinch(): void {
    this.shock = 1;
    this.blinkAt = -1;
    this.blink(0.6);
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
    this.lid = 1 - (1 - rest) * (1 - this.shut(dt, look));
  }

  private shut(dt: number, look: Look): number {
    if (this.blinkAt < 0) {
      this.nextBlink -= dt * look.blink;
      if (this.nextBlink > 0) return 0;
      this.blink();
    }
    this.blinkAt += dt / this.slow;
    if (this.blinkAt >= BLINK.open) {
      this.blinkAt = -1;
      this.nextBlink = this.random() < DOUBLE ? 0.12 : Math.min(9, 1.6 - Math.log(1 - this.random()) * 2.8);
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
      if (this.hold <= 0) {
        const far = random() < 0.38 ? 1 : 0.28;
        const angle = random() * Math.PI * 2;
        this.hold = 0.7 + random() * random() * 3.6;
        this.leap(look.gazeX + Math.cos(angle) * 50 * far * look.roam, look.gazeY + Math.sin(angle) * 15 * far * look.roam);
      }
    }
    if (!this.shock) return;
    this.shock = Math.max(0, this.shock - dt / 0.6);
    this.x += Math.sin(this.shock * 21) * 5.5 * this.shock * (dt * 60);
  }

  private leap(x: number, y: number): void {
    const far = Math.hypot(x - this.x, y - this.y);
    this.jump = { fromX: this.x, fromY: this.y, toX: clamp(x, -GAZE.x, GAZE.x), toY: clamp(y, -GAZE.y, GAZE.y), at: 0, time: 0.05 + far * 0.0011 };
    // Büyük bakış değişimine çoğu zaman bir kırpma eşlik eder.
    if (far > 40 && this.random() < 0.4) this.blink(0.9);
  }
}
