/**
 * Havada açık duran elin yumruğa kapanması ve yeniden açılması. İnen, dinlenen ya da başka bir işten çıkan elin kapanması
 * sayılmaz: yanlışlıkla durdurmak, kaçırmaktan kötüdür.
 */
export interface Clench {
  /** Avucun yeri, görüntünün boyuyla ölçülür */
  x: number;
  y: number;
  /** ms */
  at: number;
  /** Elin boyu, aynı ölçüyle */
  size: number;
  /** Avucun hızı (saniyede görüntü boyu) */
  speed: number;
  /** Açık el bu kadar süredir yerinde duruyor (ms). Başka bir iş yapan ya da komutunu vermiş elde boştur. */
  stood?: number | undefined;
  hand: "open" | "shut" | "other";
}

/** Yumruktan önce açık elin durması gereken süre. Daha kısası, konuşurken açılıp kapanan eli yumruk sanıyor. */
const STOOD_MS = 200;
/** Açık elden yumruğa geçiş bundan uzun sürmez. */
const CLOSE_MS = 500;
/** Yumruğun yerinde durması gereken süre. İnen el bu sürede yerinden ayrılır (gerçek elde 0,1 saniyede yarım el boyu). */
const HOLD_MS = 300;
const OPEN_MS = 180;
/** Yumruk bir an yanlış okunabilir; bundan uzun süren başka duruş yumruğu bitirir. */
const STRAY_MS = 450;
/** Bundan aşağıdaki el dinleniyordur. */
const LOW = 0.74;
/** Kapanırken el, boyunun bu kadarından çok kaymaz. */
const DRIFT = 0.35;
/** Aşağı kayan el daha çabuk sayılmaz: iniyor olabilir. */
const FALL = 0.25;
/** Duran elin hızı bunu geçmez. */
const CALM = 0.15;

export class Fist {
  private ready?: { x: number; y: number; at: number };
  private shutAt?: number | undefined;
  private frames = 0;
  private openAt?: number | undefined;
  private strayAt?: number | undefined;
  /** Yumruk yapıldı ve el hâlâ havada kapalı */
  held = false;
  /** Yumruktan yeniden açılan el; ayrıca açık el komutu vermez. */
  reopened = false;

  reset(): void {
    this.ready = undefined;
    this.shutAt = this.openAt = this.strayAt = undefined;
    this.held = this.reopened = false;
  }

  /** El kapanıyor ya da yumruk; bakışlar seyrekleşmesin. */
  get watching(): boolean {
    return this.held || this.shutAt !== undefined;
  }

  /** Bilgisayar takıldıysa aradaki süre "durma" sayılmaz. */
  skip(ms: number): void {
    if (this.ready) this.ready.at += ms;
    if (this.shutAt !== undefined) this.shutAt += ms;
    if (this.openAt !== undefined) this.openAt += ms;
  }

  /** "shut": şimdi durdur · "open": şimdi sürdür */
  see(c: Clench): "shut" | "open" | undefined {
    if (c.y > LOW) {
      this.reset();
      return undefined;
    }
    if (this.held) return this.wait(c);
    if (c.hand === "open") {
      this.shutAt = undefined;
      if (c.stood === undefined) this.ready = undefined;
      else if (c.stood >= STOOD_MS && c.speed < CALM) this.ready = { x: c.x, y: c.y, at: c.at };
      return undefined;
    }
    const { ready } = this;
    if (!ready) return undefined;
    const away = Math.hypot(c.x - ready.x, c.y - ready.y) > c.size * DRIFT || c.y - ready.y > c.size * FALL;
    if (away || (this.shutAt === undefined && c.at - ready.at > CLOSE_MS)) {
      this.ready = this.shutAt = undefined;
      return undefined;
    }
    if (c.hand !== "shut") {
      this.shutAt = undefined;
      return undefined;
    }
    this.frames = this.shutAt === undefined ? 1 : this.frames + 1;
    this.shutAt ??= c.at;
    if (c.at - this.shutAt < HOLD_MS || this.frames < 3 || c.speed > CALM) return undefined;
    this.reset();
    this.held = true;
    return "shut";
  }

  private wait(c: Clench): "open" | undefined {
    if (c.hand !== "open") this.openAt = undefined;
    if (c.hand !== "other") this.strayAt = undefined;
    else if (c.at - (this.strayAt ??= c.at) > STRAY_MS) this.reset();
    if (c.hand !== "open") return undefined;
    // İndirilirken açılan el "sürdür" demek değildir.
    if (c.speed > CALM) this.openAt = undefined;
    else if (c.at - (this.openAt ??= c.at) >= OPEN_MS) {
      this.reset();
      this.reopened = true;
      return "open";
    }
    return undefined;
  }
}
