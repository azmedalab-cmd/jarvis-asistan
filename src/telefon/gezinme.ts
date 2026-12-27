import type { Grip } from "../camera/hands";
import { middle, type StudioHand } from "../camera/studio";

/**
 * Telefonda elle gezinme: imleç yoktur, el nereye giderse seçim o yöndeki karta geçer (Apple TV'nin kumandası gibi).
 * Yalnızca hesaptır; kamerayı ve ekranı bilmez.
 */
export interface HandSeen {
  /** Değişirse başka bir eldir; aradaki uzaklık yol sayılmaz. */
  id?: number;
  /** 0-1, aynalı: kullanıcının sağı, ekranın sağıdır. */
  x: number;
  y: number;
  /** Elin boyu / görüntünün boyu */
  size: number;
  /** Görüntünün eni / boyu */
  aspect: number;
  grip: Grip;
  /** performance.now() */
  at: number;
  lost: boolean;
}

/**
 * Avucun ortası alınır, tutma noktası değil: o, parmaklar birleşince parmak ucuna gider, ayrılınca avuca döner ve
 * yavaş kamerada bu dönüş yandaki karta geçiş sanılırdı.
 */
export const handSeen = (hand: StudioHand, aspect: number, at: number): HandSeen => ({ id: hand.id, ...middle(hand), size: hand.size, aspect, grip: hand.grip, at, lost: hand.lost });

export interface Move {
  /** Kaç kart sağa (artı) ya da sola */
  dx: number;
  /** Kaç sıra aşağı (artı) ya da yukarı */
  dy: number;
  /** Seçili kart ele doğru bu kadar eğilir (-1 ile 1); 1'e varınca seçim yandaki karta geçer. */
  lean: { x: number; y: number };
  /** Parmaklar birleşti: seçili kart açılır. */
  press: boolean;
  /** Yumruk tutuldu: geri. */
  back: boolean;
}

/**
 * Bir kart için elin gideceği yol, elin kendi boyuna göre: yakındaki ve uzaktaki kullanıcı aynı kadar oynatır.
 * Yukarı aşağı daha uzundur; yana giderken kol kendiliğinden biraz inip kalkar.
 */
const STEP = { x: 0.68, y: 1 };
/** Seçim, yolun yarısı biraz geçilince değişir ve ancak o kadar geri gelince döner: sınırda titremez, eski yerine dönen el eski karta döner. */
const PASS = 0.7;
/** Yeni görülen el bu kadar beklenir: önden geçen el seçimi oynatmasın. */
const SETTLE_MS = 180;
/** Parmaklar ayrılırken ve yumruk açılırken avuç biraz kayar; o sırada seçim değişmez. */
const AFTER_GRIP_MS = 260;
/** Yumruk bu kadar tutulunca geri sayılır. */
const BACK_MS = 650;
/** El görüntünün kenarına dayanınca gidecek yeri kalmaz; orada durdukça seçim yürümeyi sürdürür. */
const EDGE = 0.13;
const EDGE_FIRST_MS = 700;
const EDGE_NEXT_MS = 330;
/** Tek karede en çok bu kadar kart geçilir. */
const MOST = 2;

const still = (): Move => ({ dx: 0, dy: 0, lean: { x: 0, y: 0 }, press: false, back: false });

export class Steps {
  /** Elin gezdiği yol, kendi boyu cinsinden. Kare kare toplanır: el yaklaşıp uzaklaşınca yalnızca boyu değişir, yeri kaymaz. */
  private spot = { x: 0, y: 0 };
  private last?: { id?: number | undefined; x: number; y: number } | undefined;
  /** Son geçişten bu yana elin başladığı yer */
  private from?: { x: number; y: number } | undefined;
  private since = 0;
  private grip: Grip = "none";
  private gripAt = 0;
  /** El en son bu anda tutuyordu. */
  private heldAt = -Infinity;
  /** Tutmayan bir el görüldü; sıkılı gelen el hiçbir şey açmaz. */
  private free = false;
  private backed = false;
  private edge?: { side: number; next: number } | undefined;

  reset(): void {
    this.from = this.edge = this.last = undefined;
    this.free = this.backed = false;
    this.grip = "none";
  }

  update(hand: HandSeen | undefined): Move {
    const move = still();
    if (!hand) {
      this.reset();
      return move;
    }
    const { at, grip } = hand;
    const last = this.last && this.last.id === hand.id ? this.last : hand;
    if (!hand.lost) {
      this.spot = { x: this.spot.x + ((hand.x - last.x) * hand.aspect) / hand.size, y: this.spot.y + (hand.y - last.y) / hand.size };
      this.last = { id: hand.id, x: hand.x, y: hand.y };
    }
    const { spot } = this;
    if (!this.from) {
      this.from = spot;
      this.since = this.gripAt = at;
      this.grip = grip;
      return move;
    }
    if (hand.lost) return move;
    if (grip !== this.grip) {
      this.grip = grip;
      this.gripAt = at;
      this.backed = false;
      if (grip === "pinch" && this.free && at - this.since > SETTLE_MS) move.press = true;
    }
    if (grip === "pinch" || grip === "fist") {
      this.heldAt = at;
      if (grip === "fist" && this.free && !this.backed && at - this.gripAt >= BACK_MS) this.backed = move.back = true;
      this.from = spot;
      this.edge = undefined;
      return move;
    }
    this.free = true;
    if (at - this.since < SETTLE_MS || at - this.heldAt < AFTER_GRIP_MS) {
      this.from = spot;
      return move;
    }

    const x = (spot.x - this.from.x) / STEP.x;
    const y = (spot.y - this.from.y) / STEP.y;
    // Çapraz giden elde büyük olan yön sayılır; öbürü sıfırdan başlar.
    if (Math.abs(x) >= PASS && Math.abs(x) >= Math.abs(y)) {
      const way = Math.sign(x) * Math.max(1, Math.round(Math.abs(x)));
      move.dx = Math.sign(way) * Math.min(MOST, Math.abs(way));
      this.from = { x: Math.abs(way) > MOST ? spot.x : this.from.x + way * STEP.x, y: spot.y };
    } else if (Math.abs(y) >= PASS) {
      move.dy = Math.sign(y);
      this.from = { x: spot.x, y: this.from.y + move.dy * STEP.y };
    } else this.push(hand, spot, x, move);
    move.lean = { x: clamp((spot.x - this.from.x) / STEP.x / PASS), y: clamp((spot.y - this.from.y) / STEP.y / PASS) };
    return move;
  }

  private push(hand: HandSeen, spot: { x: number; y: number }, x: number, move: Move): void {
    const side = hand.x < EDGE ? -1 : hand.x > 1 - EDGE ? 1 : 0;
    if (!side) return void (this.edge = undefined);
    if (this.edge?.side !== side) return void (this.edge = { side, next: hand.at + EDGE_FIRST_MS });
    // Kenardan dönmeye başlayan el beklemeden bırakır.
    if (x * side < -0.1) return void (this.edge.next = hand.at + EDGE_FIRST_MS);
    if (hand.at < this.edge.next) return;
    this.edge.next = hand.at + EDGE_NEXT_MS;
    move.dx = side;
    this.from = spot;
  }
}

const clamp = (n: number) => Math.max(-1, Math.min(1, n));

/** Seçili kartın yeri. Her sıra kendi yerini unutmaz: aşağı inip çıkınca aynı karta dönülür. */
export class Shelf {
  row = 0;
  private cols: number[];

  constructor(private sizes: number[], start = 0) {
    this.cols = sizes.map((n) => Math.min(start, Math.max(0, n - 1)));
  }

  get col(): number {
    return this.cols[this.row] ?? 0;
  }
  at(row: number): number {
    return this.cols[row] ?? 0;
  }

  /** Yer değiştiyse `true`; sıranın sonunda başa dönülmez. */
  move(dx: number, dy: number): boolean {
    return this.go(this.row + dy, dy ? undefined : this.col + dx);
  }

  go(row: number, col?: number): boolean {
    const before = [this.row, this.col];
    this.row = Math.max(0, Math.min(this.sizes.length - 1, row));
    if (col !== undefined) this.cols[this.row] = Math.max(0, Math.min(this.sizes[this.row]! - 1, col));
    return before[0] !== this.row || before[1] !== this.col;
  }
}
