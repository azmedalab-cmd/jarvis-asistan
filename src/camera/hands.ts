/**
 * Kameradaki eli imleç, tıklama, kaydırma ve komut hareketlerine çevirir. Görüntüyle işi yoktur;
 * yalnızca elin 21 noktasını alır (MediaPipe sırası: 0 bilek, 5 işaret kökü, 8 işaret ucu ...).
 */
import { bendsOf, facingOf } from "./bones";
import { Fist } from "./fist";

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
export type HandGesture = "palm" | "swipe_left" | "swipe_right" | "swipe_up" | "swipe_down" | "thumb" | "ok" | "rock" | "call" | "fist";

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
  /** Yumruk havada yeniden açıldı. */
  opened?: boolean;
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
/**
 * Fare, klavye ya da masa üstünde dinlenen el görüntünün altındadır (gerçek elde 0,82), bilerek kaldırılan el 0,63'ü geçmez.
 * El bu yüksekliğe bir kez çıkmadan yönetmeye başlamaz; başladıktan sonra aşağı inebilir, bir an kaybolsa da sürer.
 */
const LIFT = { y: 0.78, ms: 1500 };
const LOST_MS = 250;
/** Sürüklerken hızlanan el bulanıklaşıp kaybolur (gerçek elde 0,4 saniyeye kadar); taşınan şey yarı yolda bırakılmasın. */
const DRAG_LOST_MS = 500;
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
/** Avucun gezdiği alan ekranın tamamına yayılır; kolu sonuna kadar uzatmak gerekmez. */
const REACH = { left: 0.24, right: 0.76, top: 0.315, bottom: 0.815 };
/** Komut hareketi bu kadar kıpırdamadan durunca sayılır; konuşurken oynayan el komut olmasın. */
const HOLD_MS = 550;
/** Savurmadan önce biraz duran el müziği durdurmasın. */
const PALM_MS = 1100;
/**
 * Açık elin komut sayılması için kameraya dönüklüğü. Gerçek elde bir saniyenin ortalaması bilerek tutulurken en az 0,83,
 * konuşurken en çok 0,77'dir.
 */
const TOWARD = 0.8;
const REPEAT_MS = 180;
/** Duran el bundan çok uzaklaşınca durması baştan sayılır. */
const ROAM = 0.06;
/** Gidiş, dönüşten en az bu kadar hızlıdır. */
const FLIP = 1.25;
/** Bundan hızlı giden el tıklamaz. */
const RUSH = 0.3;
/**
 * İşaret parmağı kıvrılırken başparmak orta parmağa da yaklaşıyorsa el yumruğa kapanıyor olabilir; tıklarken orta parmak
 * uzakta kalır. Tek kare ayırmaya yetmez: bu sürenin ortalamasına bakılır.
 */
const FIST = { index: 1.05, middle: 0.08, ms: 110, lean: 0.04 };
/** Hız, yolun en az bu kadarında ölçülür. */
const PACE_WAY = 0.35;
/** İmleçten, tıklamadan, kaydırmadan ya da ses ayarından sonra bu süre geçmeden yumruk sayılmaz. */
const WORKED_MS = 900;
/** Ters yöne savurma, elin geri dönüşüdür. */
const RETURN_MS = 1200;

/** El bir anda bu orandan çok küçülemez. */
const SHRINK = 0.72;

/**
 * Sağa sola giden elin gidiş ve dönüş hızı. Savurma geri dönüşten hızlıdır; hızlı el bulanıklaşıp kaybolduğundan
 * bazen yalnızca dönüşü görünür. Hangi yolun asıl savurma olduğunu bu ayırır.
 */
export class Sway {
  private path: Trace[] = [];
  private way = 0;
  private paces = new Map<number, number>();

  add(at: Trace): void {
    const last = this.path.at(-1);
    if (!last || at.at - last.at > 700) {
      this.path = [at];
      this.way = 0;
      this.paces.clear();
      return;
    }
    this.path.push(at);
    const { path, way } = this;
    // Yolun ucu: gidilen yönde en uzak yer
    const end = way ? path.reduce((far, p, i) => ((p.x - path[far]!.x) * way > 0 ? i : far), 0) : 0;
    const back = at.x - path[end]!.x;
    if (Math.abs(back) < 0.15 || back * way > 0) {
      if (path.length > 60) path.shift();
      return;
    }
    if (way) this.paces.set(way, this.mean(way, pace(path.slice(0, end + 1))));
    this.path = path.slice(end);
    this.way = Math.sign(back);
  }

  private mean(way: number, now: number): number {
    const old = this.paces.get(way);
    return old === undefined ? now : (old + now) / 2;
  }

  /** `way` yönündeki yol, ters yöndekinin kaç katı hızlı? Önünde ters yol yoksa boştur. */
  ratio(way: number): number | undefined {
    const back = this.paces.get(-way);
    return this.way === way && back ? this.mean(way, pace(this.path)) / back : undefined;
  }
}

/** Yolun en hızlı kısmı; öncesindeki ve sonrasındaki bekleyiş sayılmaz. */
function pace(path: Trace[]): number {
  let best = 0;
  for (const [i, from] of path.entries()) {
    const to = path.slice(i + 1).find((p) => Math.abs(p.x - from.x) > PACE_WAY);
    if (to) best = Math.max(best, Math.abs(to.x - from.x) / Math.max(0.04, (to.at - from.at) / 1000));
  }
  return best;
}

export const flat = (p: Point, aspect: number): Point => ({ x: p.x * aspect, y: p.y, z: p.z * aspect });
const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
type Trace = { x: number; y: number; at: number };
const far = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);
const sizeOf = (h: Point[]) => gap(h[0]!, h[9]!);
/** Elin görüntüdeki boyu, derinlik katılmadan. Yanlış sanılan el derinlikle büyük, görüntüde yarı boyda çıkar. */
const seenSize = (h: Point[], aspect: number) => far(flat(h[0]!, aspect), flat(h[9]!, aspect));

/** Parmak ucunun bileğe uzaklığı / orta eklemininki: düz parmakta 1,26 ve üstü, kapalıda 1,0'ın altı (yapay elle ölçüldü). */
const reach = (h: Point[], tip: number) => gap(h[tip]!, h[0]!) / gap(h[tip - 2]!, h[0]!);
const OPEN = 1.12;
const SHUT = 1.06;

/** Atölye'de elin tutuşu */
export type Grip = "none" | "open" | "pinch" | "fist";

/** `now`: şu anki tutuş. Başlamış bir tutma, parmaklar belirgin açılmadan bitmez. */
export function gripOf(hand: Point[], aspect: number, now: Grip = "none"): Grip {
  const h = hand.map((p) => flat(p, aspect));
  const size = sizeOf(h);
  const fingers = [8, 12, 16, 20].map((tip) => reach(h, tip));
  const touch = gap(h[4]!, h[8]!) / size;
  const apart = gap(h[4]!, h[12]!) / size - touch;
  const closed = fingers.filter((r) => r < (now === "fist" ? OPEN : SHUT)).length;
  if (now === "fist" && closed >= 3) return "fist";
  // Öbür parmaklar açık ya da kapalı olabilir; yumrukta başparmak orta parmağa da yakındır.
  // Kıvrılmış işaret parmağı tutmaya gidiyordur: uçların arası 0,40 dolayında titrerken tutma kaçmasın. Düz parmakta sınır dardır.
  const bent = fingers[0]! > 0.95 && fingers[0]! < 1.2;
  if (touch < (now === "pinch" ? 0.6 : bent ? 0.47 : 0.4) && fingers[0]! > 0.7 && (apart > (now === "pinch" ? 0.2 : 0.35) || (fingers[0]! > 0.95 && apart > 0))) return "pinch";
  if (closed === 4) return "fist";
  return fingers.every((r) => r > OPEN) ? "open" : "none";
}

/** Başparmağın işaret ve orta parmağa uzaklığı / el boyu ile işaret parmağının düzlüğü */
function tipsOf(hand: Point[], aspect: number): { touch: number; middle: number; index: number } {
  const h = hand.map((p) => flat(p, aspect));
  return { touch: gap(h[4]!, h[8]!) / sizeOf(h), middle: gap(h[4]!, h[12]!) / sizeOf(h), index: reach(h, 8) };
}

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

/**
 * Dört parmağı da kapalı el. Bükülmenin ortalaması gerçek yumrukta 0,95 ve üstü, çizilmiş yumruklarda en az 0,76'dır;
 * indirilirken gevşeyip kapanan elde 0,71'i geçmez.
 */
function clenched(hand: Point[], aspect: number): boolean {
  const h = hand.map((p) => flat(p, aspect));
  return [8, 12, 16, 20].every((tip) => reach(h, tip) < SHUT) && bendsOf(h).slice(1).reduce((sum, b) => sum + b, 0) / 4 > 0.73;
}

/** Tıklamanın başlaması ve bitmesi için baş ve işaret parmağının arası (el boyuna oranı) */
const PRESS = 0.48;
const RELEASE = 0.65;
/** Üç parmakla tutarken baş ve işaret bundan uzaklaşınca bırakılır; yoksa taşınan şey yerinden kayar. */
const THREE = 0.38;
/** Bu kadar yakın parmaklar açıkça birleşiktir. */
const TOUCHING = 0.3;
/**
 * Durduğu yerde parmaklarını birden kapatan el, uçları tam değmese de tıklıyordur. Yavaşça yaklaşan gevşek başparmak
 * bunun dışında kalır: kapanma bu sürede en az bu kadar olmalı ve uçların arası buraya inmelidir.
 */
const DIVE = { ms: 300, drop: 0.5, near: 0.6, sure: 0.52, rush: 0.2 };

/** `now`: şu anki duruş. `limit`: parmakların arası bundan azsa tıklamadır; başlamış tıklama, parmaklar belirgin açılmadan bitmez. */
export function poseOf(hand: Point[], aspect: number, now: Pose = "rest", limit = now === "pinch" ? RELEASE : PRESS): Pose {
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
  // Üç parmakla tutanda orta parmak da başparmağa değer, bazen işaretten daha yakındır; o zaman bırakma daha erken sayılır.
  if (pointing && index > (now === "pinch" ? 0.8 : 0.86) && touch < limit && (touch <= touchMiddle + 0.05 || (now === "pinch" && touch < THREE))) return "pinch";
  // Kimi tıklarken işaret parmağını yumruktaki kadar kıvırır. Yumrukta başparmak orta parmağa da yakındır
  // (ikisinin farkı gerçek elde en çok 0,36), tıklarken yalnızca işarete (0,37-0,47).
  if (pointing && index > 0.7 && touch < Math.min(limit, TOUCHING) && touchMiddle - touch > (now === "pinch" ? 0.33 : 0.37)) return "pinch";
  // İmleci gösterirken başparmak kapalı orta parmağın üstünde durabilir (oranı 0,75'in altında); sağ tıklamada orta parmak öne uzanır.
  // Az uzatılan orta parmakta değmenin açıkça görülmesi gerekir. Sağ tıklarken başparmak işaret parmağından uzaktır
  // (gerçek elde en az 0,95 el boyu); tıklamaya giderken orta parmağın yanından geçen başparmak ise işarete yakındır.
  // İmleci gezdirirken orta parmağa yaslanan başparmak da değer gibi görünür (0,38-0,45); gerçek sağ tıklamada 0,11-0,35'tir.
  if (now === "right" && open[0] && middle > 0.66 && touchMiddle < 0.5) return "right";
  if (pointing && open[0] && !open[2] && !open[3] && touch > (touchMiddle < 0.25 ? 0.7 : 0.9) && (middle > 0.78 ? touchMiddle < 0.35 : middle > 0.72 && touchMiddle < 0.25)) return "right";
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

const clamp = (n: number, min = 0, max = 1) => Math.max(min, Math.min(max, n));

/** Yavaş harekette titremeyi siler, hızlı harekette gecikmez (One Euro süzgeci). */
export class Smooth {
  value?: number;
  /** Saniyedeki değişim */
  speed = 0;
  /** Öne geçerken güvenilecek hız: el yavaşlamaya başlayınca hemen düşer, hedef aşılmaz. */
  sure = 0;
  private last?: number;
  private before = 0;
  constructor(
    private cutoff = 1.1,
    private beta = 14,
  ) {}
  /** `calm`: 0-1, titreyen elde süzgeç ağırlaşır. */
  next(x: number, dt: number, calm = 0): number {
    if (this.value === undefined || dt <= 0) return (this.value = x);
    const alpha = (hz: number) => 1 / (1 + 1 / (2 * Math.PI * hz * dt));
    const now = (x - (this.last ?? x)) / dt;
    this.last = x;
    this.sure = now * this.speed > 0 ? Math.sign(now) * Math.min(Math.abs(now), Math.abs(this.speed)) : 0;
    this.sure *= now * this.before > 0 ? Math.min(1, Math.abs(now / this.before)) ** 2 : 0;
    this.before = now;
    this.speed += alpha(3) * ((x - this.value) / dt - this.speed);
    return (this.value += alpha(this.cutoff * (1 - 0.45 * calm) + this.beta * (1 - 0.5 * calm) * Math.abs(this.speed)) * (x - this.value));
  }
}

/** Avucun ortası: beş noktanın ortalaması tek noktadan az titrer ve parmaklar birleşirken yerinden oynamaz. */
const centre = (h: Point[]): Spot => ({ x: [0, 5, 5, 9, 13, 17].reduce((t, i) => t + h[i]!.x, 0) / 6, y: [0, 5, 5, 9, 13, 17].reduce((t, i) => t + h[i]!.y, 0) / 6 });

/**
 * Ekrandaki imleç (0-1). El yavaşken imleç elden de yavaş gider: küçük düğmelere yanaşmak kolay olur, titreme küçülür.
 * Hızlanınca eli bire bir izler ve gecikmeyi kapatmak için biraz önünden gider. Tıklarken sabitlenir ve sabitlik bitince
 * sıçramaz: aradaki fark, el gezdikçe eriyip gider.
 */
class Cursor {
  /** Bu kadar küçük oynama (1920 pikselde ~3 piksel) titremedir. */
  private static readonly STILL = 0.0015;
  /** Titremesi bundan az olan elde hiçbir şey değişmez; iki katında imleç en çok yatışır. */
  private static readonly STEADY = 0.007;
  private static readonly WIDER = 2.5;
  /** Saniyede bu kadar ekran boyu ve üstünde imleç eli bire bir izler. */
  private static readonly FAST = 0.45;
  private static readonly SLOWEST = 0.45;
  /** Süzgecin ve görüntüyü işlemenin gecikmesi (sn) */
  private static readonly LEAD = 0.05;
  private x = new Smooth();
  private y = new Smooth();
  /** Elin titremesi (ekran boyu): art arda üç yerin düz çizgiden sapması. Düzgün giden el, hızlı da olsa titriyor sayılmaz. */
  private shake = 0;
  private seen: Spot[] = [];
  private aim?: Spot;
  private off: Spot = { x: 0, y: 0 };
  private pin?: { aim: Spot; until: number; slack: number };
  private past: { spot: Spot; at: number }[] = [];
  at?: Spot;

  /** İmleci olduğu yerde tutar; el `slack` kadar uzaklaşınca ya da süre dolunca bırakır. `since`: o andaki yerine döner. */
  hold(until: number, slack: number, since?: number): void {
    if (!this.aim) return;
    const then = since === undefined ? undefined : this.past.findLast((p) => p.at <= since)?.spot;
    if (then && this.at && far(then, this.at) < slack) this.at = then;
    this.pin = { aim: this.aim, until, slack };
  }
  get held(): boolean {
    return this.pin !== undefined;
  }

  /** İmleç oynadıysa yeni yeri */
  follow(palm: Spot, now: number, dt: number): Spot | null {
    // Ayna: elin sağa gitmesi imleci sağa götürür.
    const raw = { x: (1 - palm.x - REACH.left) / (REACH.right - REACH.left), y: (palm.y - REACH.top) / (REACH.bottom - REACH.top) };
    const [a, b] = this.seen;
    if (a && b) this.shake += (Math.min(0.03, Math.hypot(raw.x - 2 * b.x + a.x, raw.y - 2 * b.y + a.y)) - this.shake) * 0.08;
    this.seen = [...this.seen.slice(-1), raw];
    const calm = clamp((this.shake - Cursor.STEADY) / Cursor.STEADY);
    this.x.next(raw.x, dt, calm);
    this.y.next(raw.y, dt, calm);
    const speed = Math.hypot(this.x.speed, this.y.speed);
    const lead = Cursor.LEAD * clamp((speed - 0.3) / 0.9);
    const aim = { x: this.x.value! + this.x.sure * lead, y: this.y.value! + this.y.sure * lead };
    const last = this.aim ?? aim;
    this.aim = aim;
    const moved = far(aim, last);
    if (!this.at) this.at = { x: clamp(aim.x), y: clamp(aim.y) };
    else if (this.pin) {
      if (now < this.pin.until && far(aim, this.pin.aim) < this.pin.slack) return null;
      this.pin = undefined;
      this.off = { x: aim.x - this.at.x, y: aim.y - this.at.y };
    } else {
      // Yavaş elin gidemediği yol `off` içinde birikir, hızlanınca erir. Çok birikirse el alanın kenarına varır, imleç varamaz.
      const share = clamp(Cursor.SLOWEST + (1 - Cursor.SLOWEST) * (speed / Cursor.FAST), 0, 1);
      this.off = { x: this.off.x + (aim.x - last.x) * (1 - share), y: this.off.y + (aim.y - last.y) * (1 - share) };
      const keep = speed > Cursor.FAST ? Math.max(0, 1 - moved * 3) : 1;
      this.off = { x: clamp(this.off.x * keep, -0.1, 0.1), y: clamp(this.off.y * keep, -0.1, 0.1) };
      const want = { x: clamp(aim.x - this.off.x), y: clamp(aim.y - this.off.y) };
      const d = far(want, this.at);
      const still = Cursor.STILL * (1 + Cursor.WIDER * calm * clamp(1 - speed / Cursor.FAST));
      if (d <= still) return null;
      const k = 1 - still / d;
      this.at = { x: this.at.x + (want.x - this.at.x) * k, y: this.at.y + (want.y - this.at.y) * k };
    }
    this.past = [...this.past.filter((p) => now - p.at < 600), { spot: this.at, at: now }];
    return this.at;
  }
}

export const covered = (p: Spot, b: Box) => p.x > b.x - 0.03 && p.x < b.x + b.width + 0.03 && p.y > b.y - 0.05 && p.y < b.y + b.height + 0.03;

export class Hands {
  private since = 0;
  private seenAt = 0;
  /** Yöneten elin son görüldüğü an; el kaybolunca silinmez. */
  private usedAt = -Infinity;
  private frameAt = 0;
  private last?: Spot;
  private size = 0;
  private pose: Pose = "rest";
  private next: { pose: Pose; at: number } = { pose: "rest", at: 0 };
  /** Duruşun başladığı ya da elin en son belirgin oynadığı an ve yer */
  private still: Trace = { x: 0, y: 0, at: 0 };
  /** Durduğu yerden bir kare uzakta görülen elin yeri */
  private stray?: Trace | undefined;
  /** Kaydırma ve ses, duruşun başladığı yüksekliğe göre ölçülür. */
  private anchor = 0;
  private spent = false;

  private cursor = new Cursor();
  private down = false;
  private touches: { gap: number; at: number }[] = [];
  /** Birleşik parmakların en yakın, ayrık parmakların en uzak hali. Açılma ve kapanma buna göre ölçülür: herkes parmağını aynı kadar açmaz. */
  private grip = 1;
  /** Son karelerde baş ve işaret parmağının arası ile işaret parmağının düzlüğü */
  private tips: { gap: number; middle: number; index: number; at: number }[] = [];

  /** Avucun son yeri ve hızı (saniyede görüntü boyu) */
  private spot?: Trace;
  private rush = 0;
  /** Elin kameraya dönüklüğü, son yarım saniyenin ortalaması */
  private toward = 0;

  private wheel = 0;
  private repeatAt = 0;
  /** Açık elin son yolu. Duruş yerleşmeden de tutulur: hızlı savurmada beklemeye vakit yoktur. */
  private trail: { x: number; y: number; at: number }[] = [];
  private swiped?: { gesture: HandGesture; at: number };
  private sway = new Sway();
  /** Dikey savurma, el görüntüde durunca sayılır: indirilen el "masaüstünü göster" demek değildir. */
  private falling?: { gesture: HandGesture; at: number; from: number; end: number };
  private zoom?: { since: number; seen: number; spread: number; base: number };
  private pairAt = -Infinity;
  private pinchedAt = -Infinity;
  /** İşaret parmağının imleci göstermeye başladığı an */
  private pointedAt = -Infinity;
  /** İmlecin, tıklamanın, kaydırmanın ya da ses ayarının son anı */
  private workedAt = -Infinity;
  private fist = new Fist();
  /** Yumruğa bir iş bağlı mı? Değilse açık el, yumruktan sonra da eskisi gibi çalışır. */
  fists = true;

  /** Yalnızca tek ele bakmak yeter mi? İki elle yakınlaştırırken yetmez. */
  get solo(): boolean {
    return this.since > 0 && !this.zoom;
  }
  /** Açık ele ikinci el katılabilir; ara sıra iki ele bakmaya değer. */
  get pairable(): boolean {
    return this.since > 0 && (this.pose === "palm" || this.next.pose === "palm");
  }
  /** İki bakış arasında beklenebilecek süre (ms). Her kare yalnızca imleçte gerekir; duran ele seyrek bakılır. */
  pause(now: number): number {
    if (["point", "pinch", "right"].includes(this.pose) || this.next.pose === "point" || this.falling) return 0;
    if (this.stray || now - this.still.at < 600 || (this.fist.watching && !this.fist.held)) return 45;
    if (this.fist.held) return 90;
    return this.pose === "rest" && this.next.pose === "rest" ? 140 : 90;
  }
  /** `hand`, izlenen el mi? Tek ele bakan model faredeki öbür ele kayabilir. */
  same(hand: Point[], aspect: number, at: number): boolean {
    if (!this.last || seenSize(hand, aspect) <= this.size * SHRINK) return false;
    const away = far(hand[9]!, this.last);
    // Savrulan el bulanıklaşıp kaybolur ve uzakta yeniden görünür; faredeki el ise havada değildir.
    return away < 0.2 || (raised(hand, aspect) && away < 0.2 + (at - this.seenAt) * 0.0015);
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
    this.grip = 1;
    this.tips = [];
    this.trail = [];
    this.swiped = this.falling = this.zoom = this.spot = this.stray = undefined;
    this.rush = 0;
    this.fist.reset();
    return held ? { button: "up" } : null;
  }

  update(f: HandFrame): { state: HandState; event: HandEvent | null } {
    const passed = Math.max(0, f.at - this.frameAt);
    const dt = Math.min(0.2, passed / 1000);
    this.frameAt = f.at;
    const stall = passed - STALL_MS;
    if (stall > 0 && this.since) {
      for (const from of [this.still, this.next]) from.at += stall;
      if (this.stray) this.stray.at += stall;
      this.fist.skip(stall);
    }
    if (f.quiet < REST_MS) return { event: this.reset(), state: f.hands.length ? "busy" : "none" };

    const free = this.free(f);
    const hand = free[0];
    if (!hand) {
      if (this.since && f.at - this.seenAt < (this.down ? DRAG_LOST_MS : this.trail.length ? BLUR_MS : LOST_MS)) return { event: null, state: this.shown(f.at) };
      return { event: this.reset(), state: "none" };
    }
    const palm = hand[9]!;
    if (!this.since && palm.y > LIFT.y && f.at - this.usedAt > LIFT.ms) return { event: null, state: "busy" };
    const facing = Math.abs(facingOf(hand.map((p) => flat(p, f.aspect))));
    this.toward = this.since ? this.toward + (facing - this.toward) * (1 - Math.exp(-dt / 0.4)) : facing;
    if (!this.since) this.since = f.at;
    this.seenAt = this.usedAt = f.at;
    this.last = { x: palm.x, y: palm.y };
    this.size = seenSize(hand, f.aspect);
    // Uzaklıklar görüntünün boyuyla ölçülür; yatay ve dikey aynı birimde olsun.
    const at = { x: (1 - palm.x) * f.aspect, y: palm.y, at: f.at };
    // Bir kare açıkça görülen sağ tıklama, ikinci karede parmaklar biraz oynasa da sürer.
    const { touch, middle, index } = tipsOf(hand, f.aspect);
    const [older, before] = [this.tips.at(-2), this.tips.at(-1)];
    const near = before?.gap ?? 1;
    this.tips = [...this.tips.filter((t) => f.at - t.at < DIVE.ms), { gap: touch, middle, index, at: f.at }];
    const pressed = this.pose === "pinch";
    this.grip = pressed ? Math.min(this.grip, touch) : Math.max(this.grip, touch);
    const open = Math.max(...this.tips.map((t) => t.gap));
    const dive = this.pose === "point" && this.rush < DIVE.rush && open - Math.min(near, touch) > DIVE.drop;
    // Uçları değmeden tutan elde bırakma da o kadar uzaktan ölçülür; yoksa titreyen parmak düğmeyi bırakır.
    const limit = pressed ? clamp(this.grip + 0.3, 0.42, Math.max(RELEASE, this.grip + 0.24)) : dive ? DIVE.near : Math.min(PRESS, this.grip - 0.15);
    let seen = poseOf(hand, f.aspect, this.next.pose === "right" && this.pose === "point" ? "right" : this.pose, limit);
    // Tıklarken el neredeyse durur (gerçek elde en çok 0,2); indirilen elin kapanan parmakları tıklama değildir.
    const speed = this.spot && passed ? far(at, this.spot) / (Math.max(20, at.at - this.spot.at) / 1000) : 0;
    this.rush += (speed - this.rush) * (1 - Math.exp(-dt / 0.08));
    this.spot = at;
    if (!this.down && this.pose === "point" && (seen === "pinch" || seen === "right") && this.rush > RUSH) seen = "point";
    // Yumruğa kapanan parmaklar da bir kare böyle görünür: kıvrık parmakta temas iki kare üst üste açıkça görülmelidir.
    const curled = index < 0.86;
    if (seen === "pinch" && !pressed && curled && near >= TOUCHING) seen = "point";
    const fist = index < FIST.index && touch > middle - FIST.middle;
    if (seen === "pinch" && !pressed && fist) {
      const bent = this.tips.slice(this.tips.findLastIndex((t) => t.index >= FIST.index) + 1);
      if (f.at - bent[0]!.at < FIST.ms || bent.reduce((sum, t) => sum + t.gap - t.middle, 0) / bent.length > FIST.lean) seen = "point";
    }
    // Çok kısa dokunuşta kapalı parmaklar tek karede görünür ya da en yakın an iki karenin arasına düşer: kapanıp hemen açılan parmak tıklamıştır.
    const tapped = dive && seen === "point" && !!older && !fist && near < DIVE.near && older.gap - near > 0.12 && touch - near > 0.12;
    if (tapped) seen = "pinch";
    const quick = dive && touch < DIVE.sure && !fist && !!older && older.gap - near > 0.1;
    // Tıkladıktan sonra açılan başparmak da, açık elden işarete geçerken kapanan parmaklar da bir an sağ tıklamaya benzer.
    if (seen === "pinch") this.pinchedAt = f.at;
    else if (seen === "right" && this.pose !== "right" && f.at - Math.max(this.pinchedAt, this.pointedAt) < PASS_MS) seen = "point";
    if (seen === "palm") this.trail = [...this.trail.filter((p) => f.at - p.at < 1000), at];
    if (f.at - this.since < ARM_MS) return { event: null, state: "ready" };

    const zoom = this.both(free, f);
    if (zoom !== undefined) return { event: zoom ? { zoom } : null, state: "zoom" };

    // Kısa dokunuş tek karede görünebilir; parmaklar açıkça birleşikse ikinci kare beklenmez.
    this.settle(seen, f.at, at, seen === "pinch" && this.pose === "point" && (tapped || quick || (touch < TOUCHING && !fist && (curled || index > 0.95))));
    if (pressed !== (this.pose === "pinch")) this.grip = touch;
    if (!["palm", "rest"].includes(this.pose)) {
      this.workedAt = f.at;
      this.fist.reopened = false;
    }
    const clench = this.fists && !this.down && this.clench(seen, hand, f, at);
    if (clench) return { event: { gesture: "fist", ...(clench === "open" && { opened: true }) }, state: this.shown(f.at) };
    if (this.pose !== "palm" && this.pose !== "rest") this.trail = [];
    else if (seen === "palm") {
      const swipe = this.stroke(at, sizeOf(hand.map((p) => flat(p, f.aspect))));
      if (swipe || this.falling) return { event: swipe, state: this.shown(f.at) };
    }
    return { event: this.play(hand, f, dt, at), state: this.shown(f.at) };
  }

  private clench(seen: Pose, hand: Point[], f: HandFrame, at: Trace): "shut" | "open" | undefined {
    const open = seen === "palm" && this.pose === "palm";
    // Komutunu vermiş (savrulmuş, müziği durdurmuş, yakınlaştırmış) el, aynı harekette yumruk da olmaz.
    const free = open && !this.spent && !this.falling && f.at - this.workedAt > WORKED_MS;
    const shut = !open && seen !== "thumb" && clenched(hand, f.aspect);
    return this.fist.see({ ...at, size: this.size, speed: this.rush, stood: free ? f.at - this.still.at : undefined, hand: open ? "open" : shut ? "shut" : "other" });
  }

  /** Baş ve işaret parmağının yakınlığı, imlecin çizimi için: 0 açık, 1 birleşik. El imleci yönetmiyorsa boştur. */
  get near(): number | undefined {
    if (!this.since || this.frameAt - this.since < ARM_MS) return undefined;
    const touch = this.pose === "point" || this.pose === "pinch" ? this.tips.at(-1)?.gap : undefined;
    return touch === undefined ? 0 : clamp((1 - touch) / (1 - PRESS), 0, 1);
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
    this.fist.reset();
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

  /** Model duran eli tek kare başka yerde görebiliyor; gerçekten giden el sonraki karede de uzaktadır. O tek karede komut verilmez. */
  private strayed(at: Trace): boolean {
    if (far(at, this.still) <= ROAM) this.stray = undefined;
    else if (this.still.at < this.since) this.still = { ...at };
    else if (!this.stray) this.stray = { ...at };
    else {
      this.still = far(at, this.stray) > ROAM ? { ...at } : this.stray;
      this.stray = undefined;
    }
    return !!this.stray;
  }

  /** Yeni duruş iki kare sürünce geçerli olur; tek karelik yanlış okuma komut olmasın. */
  private settle(seen: Pose, now: number, at: Spot, sure: boolean): void {
    if (seen === this.pose || (seen !== this.next.pose && !sure)) {
      this.next = { pose: seen, at: now };
      return;
    }
    // Hızlı izlerken iki kare çok kısadır.
    if (!sure && now - this.next.at < 45) return;
    // Komut hareketinden çıkarken parmaklar bir an imleç gibi durur; imleç oraya uçmasın.
    const pointing = this.pose === "pinch" || this.pose === "right" || this.pose === "rest" || this.pose === "scroll";
    if (seen === "point" && !pointing && now - this.next.at < 250) return;
    if (seen === "point" && this.pose !== "pinch" && this.pose !== "right") this.pointedAt = now;
    this.pose = seen;
    this.still = { ...at, at: now };
    this.stray = undefined;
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
    const stood = this.strayed(at) ? 0 : now - this.still.at;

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
        if (this.spent || this.fist.held || this.fist.reopened || at.y > 0.76 || stood < PALM_MS || this.toward < TOWARD) return null;
        this.spent = true;
        // Komutunu veren el o anda kapanıyorsa ikinci komutu vermesin.
        this.fist.reset();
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
        if (this.spent || stood < HOLD_MS) return null;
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
    // Parmaklar kapanmaya başladığındaki yer geçerlidir; o andan beri kayan imleç geri gelir.
    const began = this.touches.reduce((a, b) => (b.gap >= a.gap ? b : a)).at;
    const held = this.cursor.held;
    if (closing && !this.down && !held) this.cursor.hold(now + 300, 0.045, began);

    const moved = this.cursor.follow(centre(hand), now, dt);
    if (this.pose === "right") {
      if (this.spent) return null;
      this.spent = true;
      this.cursor.hold(now + 450, 0.045);
      return { ...this.cursor.at, button: "right" };
    }
    if (press !== this.down) {
      this.down = press;
      if (press && !held) this.cursor.hold(Infinity, 0.045, began);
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
    this.sway.add(at);
    for (const [i, from] of this.trail.entries()) {
      const start = now - from.at <= SWIPE_MS && this.starts(i);
      if (!start) continue;
      const [dx, dy] = [at.x - from.x, at.y - from.y];
      const across = Math.abs(dx) > long && Math.abs(dy) < Math.abs(dx) / 2;
      if (!across && !(Math.abs(dy) > long * 0.9 && Math.abs(dx) < Math.abs(dy) / 2)) continue;
      const gesture = across ? (dx > 0 ? "swipe_right" : "swipe_left") : dy > 0 ? "swipe_down" : "swipe_up";
      // Sallanan el her dönüşte ters yöne gider; ters yöne savurmak için önce durmak gerekir.
      const pace = across && start !== "still" ? this.sway.ratio(Math.sign(dx)) : undefined;
      if (start !== "still" && this.swiped && this.swiped.gesture !== gesture) {
        // Dönüş sanılan yol daha hızlıysa asıl savurma odur; önceki, geri dönüştü.
        if (pace === undefined || pace < FLIP) continue;
        this.swiped = undefined;
      } else if (!this.swiped && pace !== undefined && pace < 1 / FLIP) {
        // Hızlı gidiş görülmedi, yavaş dönüşü görüldü.
        return this.swipe(gesture === "swipe_right" ? "swipe_left" : "swipe_right", at);
      }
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
    this.fist.reset();
    // Savrulup duran el müziği durdurmasın.
    this.pose = "palm";
    this.next = { pose: "palm", at: now };
    this.still = { ...at };
    this.stray = undefined;
    this.spent = true;
    this.swiped = { gesture, at: now };
    return { gesture };
  }
}
