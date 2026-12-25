import type { StudioFrame, StudioHand } from "../camera/studio";

/** Ellerin ne yaptığını modellere çevirir. Çizimle işi yoktur; ne tutulduğunu `Table` söyler. */

export interface Target {
  model: number;
  part?: number;
}

/** Uzaklıklar pencerenin boyuna oranlıdır; `x` ve `y` pencerede 0-1 arası bir yerdir. */
export interface Table {
  at(x: number, y: number): Target | null;
  /** En son dokunulan model; iki açık el onu dağıtır. */
  active(): number | null;
  spreadOf(model: number): number;
  /** Birden çok parçası var mı */
  splits(model: number): boolean;
  grab(t: Target): void;
  drop(t: Target): void;
  turn(model: number, dx: number, dy: number, roll: number): void;
  move(model: number, dx: number, dy: number): void;
  zoom(model: number, factor: number): void;
  pull(t: Required<Target>, dx: number, dy: number, roll: number): void;
  spread(model: number, value: number): void;
  /** Tek parça model ayrılmak istendi. */
  whole(model: number): void;
  /** Elin altında seçilecek bir kart varsa seçer. */
  press(x: number, y: number): boolean;
}

/** Elin penceredeki yeri */
export interface Hand {
  id: number;
  x: number;
  y: number;
  grip: StudioHand["grip"];
  roll: number;
  confidence: number;
  lost: boolean;
  /** Çizilecek 21 nokta, penceredeki yerleriyle */
  points?: { x: number; y: number }[];
}

type Mode = "turn" | "move" | "part";
interface Hold extends Target {
  mode: Mode;
  x: number;
  y: number;
  roll: number;
}
interface Pair {
  since: number;
  /** Başlarken eller arası uzaklık ve dağılma */
  gap: number;
  from: number;
  model: number;
  moving: boolean;
  /** İki elin de açık görüldüğü son an */
  openAt: number;
  /** Ellerin durmaya başladığı an ve o sıradaki uzaklıkları */
  restAt: number;
  restGap: number;
  value: number;
}

/** Bundan az güvenilen el yeni bir şey tutamaz. */
const SURE = 0.5;
/** İki açık el bu kadar bekleyip bu kadar açılınca model dağılmaya başlar; elini kaldırmak dağıtmasın. */
const PAIR_MS = 180;
const PAIR_START = 0.09;
/** Eller bu kadar açılınca model tümüyle dağılmış olur; yolun bu kadarı geçilince gerisi kendiliğinden tamamlanır. */
const PAIR_FULL = 0.42;
const PAIR_DONE = 0.6;
/**
 * Modeli dağıtan eller sonra iner ve birbirine yaklaşır; bu, toplama sayılmasın (gerçek denemede hep böyle oluyordu).
 * Ters yöndeki hareket ancak eller açıkken bu kadar durunca ya da bu kadar süre açık görünmeyince sayılır.
 */
const REST_MS = 600;
const REST_MOVE = 0.05;
/** Parmakların bir an yanlış okunması hareketi kesmesin. */
const PAIR_KEEP_MS = 260;
/** Bu kadar dağılmış modelde tek tek parçalar tutulur. */
export const LOOSE = 0.3;

export class Grips {
  private holds = new Map<number, Hold>();
  /** Elin bu tutuşu işlendi; bırakıp yeniden tutana kadar başka şey tutmaz. */
  private used = new Set<number>();
  private pair?: Pair | undefined;
  /** Son biten hareketin yönü (1: dağıldı, -1: toplandı). Eller dinlenince silinir. */
  private done = 0;
  private openedAt = 0;

  constructor(private table: Table) {}

  /** Tutulan model ya da parça var mı */
  get holding(): boolean {
    return this.holds.size > 0 || !!this.pair?.moving;
  }

  /** `aspect`: pencerenin eni / boyu */
  update(hands: Hand[], at: number, aspect: number): void {
    const now = new Map(hands.map((h) => [h.id, h]));
    for (const [id, hold] of this.holds) if (!grips(now.get(id))) this.drop(id, hold);
    for (const id of this.used) if (!grips(now.get(id))) this.used.delete(id);

    for (const h of hands) {
      if (!grips(h) || h.lost || h.confidence < SURE || this.used.has(h.id) || this.holds.has(h.id)) continue;
      this.used.add(h.id);
      if (this.table.press(h.x, h.y)) continue;
      // İkinci el boşluğu tutsa da öbür elin tuttuğu modele katılır: iki elle büyütmek için modele değmek gerekmez.
      const other = [...this.holds.values()].find((x) => x.mode !== "part");
      const target = this.table.at(h.x, h.y) ?? (other && { model: other.model });
      if (!target) continue;
      const loose = target.part !== undefined && this.table.spreadOf(target.model) >= LOOSE;
      const mode: Mode = loose ? "part" : h.grip === "fist" ? "move" : "turn";
      const hold: Hold = { model: target.model, ...(loose && { part: target.part! }), mode, x: h.x, y: h.y, roll: h.roll };
      this.holds.set(h.id, hold);
      this.table.grab(hold);
    }
    this.drag(now, aspect);
    this.open(hands, at, aspect);
  }

  /** El kayboldu, fare kullanıldı ya da ekran sıfırlandı: her şey olduğu yerde kalır. */
  release(): void {
    for (const [id, hold] of this.holds) this.drop(id, hold);
    this.used.clear();
    this.pair = undefined;
    this.done = 0;
  }

  /** Model kaldırıldı */
  forget(model: number): void {
    for (const [id, hold] of this.holds) if (hold.model === model) this.holds.delete(id);
    if (this.pair?.model === model) this.pair = undefined;
  }

  private drop(id: number, hold: Hold): void {
    this.holds.delete(id);
    this.table.drop(hold);
  }

  private drag(now: Map<number, Hand>, aspect: number): void {
    const rows = [...this.holds].map(([id, hold]) => ({ hold, hand: now.get(id)! })).filter((r) => !r.hand.lost);
    const both = this.holds.size === 2 && [...this.holds.values()].every((h, _i, all) => h.mode !== "part" && h.model === all[0]!.model);
    if (both) {
      // Biri bir an görünmezse öbürü tek başına çevirmeye başlamasın.
      if (rows.length < 2) return;
      const [a, b] = [rows[0]!, rows[1]!];
      const was = { x: (b.hold.x - a.hold.x) * aspect, y: b.hold.y - a.hold.y };
      const is = { x: (b.hand.x - a.hand.x) * aspect, y: b.hand.y - a.hand.y };
      const { model } = a.hold;
      this.table.zoom(model, Math.max(0.05, Math.hypot(is.x, is.y)) / Math.max(0.05, Math.hypot(was.x, was.y)));
      this.table.move(model, ((a.hand.x + b.hand.x - a.hold.x - b.hold.x) / 2) * aspect, (a.hand.y + b.hand.y - a.hold.y - b.hold.y) / 2);
      this.table.turn(model, 0, 0, turnOf(Math.atan2(is.y, is.x) - Math.atan2(was.y, was.x)));
    } else {
      for (const { hold, hand } of rows) {
        const [dx, dy, roll] = [(hand.x - hold.x) * aspect, hand.y - hold.y, hand.roll - hold.roll];
        if (hold.mode === "move") this.table.move(hold.model, dx, dy);
        else if (hold.mode === "part") this.table.pull({ model: hold.model, part: hold.part! }, dx, dy, roll);
        else this.table.turn(hold.model, dx, dy, roll);
      }
    }
    for (const { hold, hand } of rows) Object.assign(hold, { x: hand.x, y: hand.y, roll: hand.roll });
  }

  /** İki açık el birbirinden uzaklaşınca model dağılır, yaklaşınca toplanır. */
  private open(hands: Hand[], at: number, aspect: number): void {
    const [a, b] = hands;
    const pair = this.pair;
    const ready = hands.length === 2 && !this.holds.size && hands.every((h) => !h.lost && h.confidence >= SURE);
    const opened = ready && hands.every((h) => h.grip === "open");
    if (at - this.openedAt > REST_MS) this.done = 0;
    if (opened) this.openedAt = at;
    if (!pair) {
      const model = opened ? this.table.active() : null;
      if (model === null) return;
      const gap = gapOf(a!, b!, aspect);
      this.pair = { since: at, gap, from: this.table.spreadOf(model), model, moving: false, openAt: at, restAt: at, restGap: gap, value: 0 };
      return;
    }
    if (opened) pair.openAt = at;
    if (this.holds.size || at - pair.openAt > PAIR_KEEP_MS) {
      if (pair.moving) this.finish(pair, settle(pair));
      this.pair = undefined;
      return;
    }
    if (!opened) return;
    const gap = gapOf(a!, b!, aspect);
    if (Math.abs(gap - pair.restGap) > REST_MOVE) Object.assign(pair, { restAt: at, restGap: gap });
    else if (at - pair.restAt > REST_MS) this.done = 0;
    if (at - pair.since < PAIR_MS) return;
    const change = gap - pair.gap;
    if (!pair.moving) {
      // Zaten dağılmışken açmak ya da toplanmışken kapamak bir şey yapmaz; başlangıç ellerle birlikte kayar.
      const back = this.done !== 0 && Math.sign(change) !== this.done;
      if (back || (change > 0 && pair.from >= 1) || (change < 0 && pair.from <= 0)) pair.gap = gap;
      else if (Math.abs(change) > PAIR_START) {
        if (!this.table.splits(pair.model)) {
          pair.gap = gap;
          return this.table.whole(pair.model);
        }
        pair.moving = true;
        pair.gap += Math.sign(change) * PAIR_START;
      }
      return;
    }
    pair.value = Math.min(1, Math.max(0, pair.from + change / PAIR_FULL));
    if (Math.abs(pair.value - pair.from) < PAIR_DONE) return this.table.spread(pair.model, pair.value);
    const to = pair.value > pair.from ? 1 : 0;
    this.finish(pair, to);
    Object.assign(pair, { from: to, gap, moving: false });
  }

  private finish(pair: Pair, to: number): void {
    if (to !== pair.from) this.done = Math.sign(to - pair.from);
    this.table.spread(pair.model, to);
  }
}

const grips = (h: Hand | undefined) => h?.grip === "pinch" || h?.grip === "fist";
const gapOf = (a: Hand, b: Hand, aspect: number) => Math.hypot((a.x - b.x) * aspect, a.y - b.y);
/** Açı bir turu geçerken sıçramasın. */
const turnOf = (a: number) => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;
/** Yarım bırakılan hareket, gittiği yöne tamamlanır. */
const settle = ({ from, value }: Pair) => (Math.abs(value - from) < 0.2 ? from : value > from ? 1 : 0);

/** Elin görüntüdeki yerini, görüntü pencereyi kaplayacak biçimde kırpılmışken penceredeki yerine çevirir. */
export function place(frame: Pick<StudioFrame, "aspect">, hand: { x: number; y: number }, aspect: number): { x: number; y: number } {
  const wide = frame.aspect / aspect;
  return wide > 1 ? { x: 0.5 + (hand.x - 0.5) * wide, y: hand.y } : { x: hand.x, y: 0.5 + (hand.y - 0.5) / wide };
}
