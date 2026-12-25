import { place } from "../atolye/grips";
import { ahead, BODY, type Moving, type StageFrame, type StageHand } from "../camera/stage";
import type { Hand, Player, Vec } from "./kit";

/** Parmaklar bu kadar ayrı görülmeden bırakılmış sayılmaz: tek yanlış okuma çizgiyi bölmesin. */
const OPEN_MS = 95;
/** Görünmeyen el tuttuğunu bu kadar sürdürür. */
const GONE_MS = 180;
/** Fare bu kadar durunca yerini ellere bırakır. */
const MOUSE_MS = 2500;
const MOUSE_ID = 0;
/**
 * Baş görüntünün üst kenarındayken vücut modeli kişiyi bırakıp küçük, ters bir vücut görebiliyor ve yine de emin oluyor
 * (Spor'un gerçek denemesinde 1,4 saniye sürdü; `spor/coach.ts`, `ghost`). Boyu bir anda bu oranda değişen vücut yok
 * sayılır; bu kadar süre öyle kalırsa oyuncu gerçekten yer değiştirmiştir.
 */
const SHRINK = 0.62;
const ADOPT_MS = 2000;
/** El, pencerenin kenarını bu kadar aşınca yok sayılır. */
const EDGE = 0.02;

interface Hold {
  x: number;
  y: number;
  at: number;
  down: boolean;
  /** Parmakların ayrı görüldüğü ilk an */
  openAt?: number | undefined;
  lostAt?: number | undefined;
}

/**
 * Kameranın verdiği eller ile farenin yerini oyunların anlayacağı hâle getirir. Kamera ayrı bir hızda çalışır: çizilen her
 * karede elin o anki yeri tahmin edilir, el görüntünün arkasında kalmaz.
 */
export class Reader {
  private frame?: StageFrame | undefined;
  private body?: { player: Player; at: number } | undefined;
  /** Oyuncunun görüntüdeki boyu ve ona uymayan vücudun ilk görüldüğü an */
  private build?: { size: number; at: number; oddAt?: number | undefined } | undefined;
  private holds = new Map<number, Hold>();
  private mouse = { x: 0, y: 0, down: false, at: -Infinity };
  private last = 0;

  see(frame: StageFrame, width: number): void {
    this.frame = frame;
    if (frame.fresh !== "body") return;
    const player = playerOf(frame, width);
    if (player && !this.ghost(player, frame.at)) this.body = { player, at: frame.at };
  }

  private ghost({ head, shoulders: [a, b] }: Player, at: number): boolean {
    // Yan dönünce omuzlar daralır, eğilince baş omuzlara iner; ikisi birlikte pek değişmez.
    const size = Math.hypot(a.x - b.x, a.y - b.y, head.x - (a.x + b.x) / 2, head.y - (a.y + b.y) / 2);
    const build = (this.build ??= { size, at });
    const change = size / build.size;
    if (change > SHRINK && change < 1 / SHRINK) {
      build.size += (size - build.size) * (1 - Math.exp((build.at - at) / 400));
      build.oddAt = undefined;
    } else {
      build.oddAt ??= at;
      if (at - build.oddAt < ADOPT_MS) return true;
      this.build = { size, at };
      return false;
    }
    build.at = at;
    return false;
  }

  /** Kamera kapandı ya da başka bir bilgi istendi. */
  reset(): void {
    this.frame = this.body = this.build = undefined;
    this.holds.clear();
  }

  point(x: number, y: number, down: boolean, now: number): void {
    this.mouse = { x, y, down, at: now };
  }

  /** Her çizimde bir kez çağrılır. */
  read(now: number, width: number): Hand[] {
    const dt = Math.max(1, now - this.last);
    this.last = now;
    const { frame, mouse } = this;
    const hands = (frame?.hands ?? []).map((h) => this.hand(h, frame!, now, width, dt)).filter((h) => {
      // Kameranın görüntüsü pencereden uzundur, üstü ve altı kesilir. Orada, çoğu zaman kucakta, duran el oyuna karışmasın.
      const palm = h.touch.at(-1)!;
      return [h, palm].some((p) => p.y > -EDGE && p.y < 1 + EDGE && p.x > -EDGE && p.x < width + EDGE);
    });
    const seen = new Set(hands.map((h) => h.id));
    if (mouse.down || now - mouse.at < MOUSE_MS) {
      seen.add(MOUSE_ID);
      hands.push(this.moved(MOUSE_ID, { x: mouse.x * width, y: mouse.y }, mouse.down, now, dt, { touch: [], points: [], open: [], sure: 1, lost: false, late: 0 }));
    }
    for (const id of this.holds.keys()) if (!seen.has(id)) this.holds.delete(id);
    return hands;
  }

  /** Vücut bir an görünmezse son hâli kısa süre geçerlidir. */
  player(now: number): Player | undefined {
    return this.body && now - this.body.at < 700 ? this.body.player : undefined;
  }

  private hand(h: StageHand, frame: StageFrame, now: number, width: number, dt: number): Hand {
    const ms = now - frame.at;
    const at = (p: Moving): Vec => {
      const q = place(frame, ahead(p, ms), width);
      return { x: q.x * width, y: q.y };
    };
    const tips = h.fingers.map(at);
    const hold = this.holds.get(h.id);
    let down = h.grip === "pinch";
    let late = 0;
    if (hold) {
      // Tutarken avuç kapanırsa (kalem tutar gibi) model yumruk okur; o da tutmaktır.
      const holds = down || (hold.down && h.grip === "fist");
      hold.openAt = holds ? undefined : (hold.openAt ?? frame.at);
      hold.lostAt = h.lost ? (hold.lostAt ?? now) : undefined;
      late = now - Math.min(hold.openAt ?? now, hold.lostAt ?? now);
      if (hold.down) down = holds || (frame.at - hold.openAt! < OPEN_MS && now - hold.openAt! < OPEN_MS * 3);
      if (hold.lostAt !== undefined && now - hold.lostAt > GONE_MS) down = false;
      // Yeni görülen, güvenilmeyen el bir şeye basmasın.
      if (!hold.down && h.confidence < 0.5) down = false;
    } else down = false;
    return this.moved(h.id, tips[1]!, down, now, dt, {
      touch: [...tips, at(h)],
      points: h.points.map(at),
      open: h.fingers.map((f) => f.open),
      sure: Math.min(h.confidence, ...h.fingers.slice(1).map((f) => f.sure)),
      lost: h.lost,
      late,
    });
  }

  private moved(id: number, p: Vec, down: boolean, now: number, dt: number, rest: Pick<Hand, "touch" | "points" | "open" | "sure" | "lost" | "late">): Hand {
    const hold = this.holds.get(id);
    const [dx, dy] = hold ? [p.x - hold.x, p.y - hold.y] : [0, 0];
    const was = hold?.down ?? false;
    this.holds.set(id, { ...hold, ...p, at: now, down });
    return { id, ...p, dx, dy, speed: (Math.hypot(dx, dy) / dt) * 1000, down, pressed: down && !was, released: was && !down, ...rest, touch: rest.touch.length ? rest.touch : [p] };
  }
}

/** Başın ve omuzların penceredeki yeri; görünmüyorlarsa boş */
export function playerOf(frame: StageFrame, width: number): Player | undefined {
  const { body } = frame;
  if (!body) return undefined;
  const seen = [BODY.nose, BODY.leftShoulder, BODY.rightShoulder].map((i) => body.points[i]!);
  if (body.lost || seen.some((p) => p.seen < 0.5)) return undefined;
  const at = (p: Moving): Vec => {
    // Vücut modeli seyrek okunur; yer, görüntünün bize geldiği ana taşınır.
    const q = place(frame, ahead(p, frame.lag), width);
    return { x: q.x * width, y: q.y };
  };
  const [nose, a, b] = seen.map(at) as [Vec, Vec, Vec];
  const wide = Math.hypot(a.x - b.x, a.y - b.y);
  return { head: { ...nose, r: Math.max(0.04, wide * 0.32) }, shoulders: a.x < b.x ? [a, b] : [b, a], crouch: body.crouch };
}
