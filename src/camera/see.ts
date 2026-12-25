/** Kameradan gelen ham sonuçları anlamlandırır: yüz ifadesi, hareket ve odadaki eşyalar. */
import { lang, locale, t, translated, upperFirst } from "../i18n";
import type { Box } from "./hands";

// ---- Yüz ifadesi ----

export type Expression =
  | "smile" | "laugh" | "surprise" | "frown" | "sad" | "closed" | "wink" | "yawn" | "open" | "kiss" | "brows" | "brow" | "squint" | "press" | "side" | "calm";

/** Ekranda gösterilen kısa ad. Yalnızca yüzün biçimini anlatır, ne hissedildiğini değil. */
export const EXPRESSION: Record<Expression, { short: string; said: string }> = translated({
  smile: { short: "gülümseme", said: "Gülümsüyorsunuz" },
  laugh: { short: "kahkaha¦yüz", said: "Ağzınız açık, kocaman gülüyorsunuz" },
  surprise: { short: "şaşkın ifade", said: "Kaşlarınız kalkık, ağzınız açık; şaşırmış gibi görünüyorsunuz" },
  frown: { short: "çatık kaşlar", said: "Kaşlarınız çatık" },
  sad: { short: "asık yüz", said: "Dudaklarınızın kenarları aşağıda, yüzünüz biraz asık görünüyor" },
  closed: { short: "gözler kapalı", said: "Gözleriniz kapalı" },
  wink: { short: "göz kırpma", said: "Göz kırpıyorsunuz" },
  yawn: { short: "esneme¦yüz", said: "Esniyorsunuz" },
  open: { short: "ağız açık", said: "Ağzınız açık" },
  kiss: { short: "öpücük", said: "Dudaklarınızı büzdünüz, öpücük gönderir gibisiniz" },
  brows: { short: "kaşlar yukarıda", said: "Kaşlarınız yukarıda" },
  brow: { short: "tek kaş yukarıda", said: "Tek kaşınız yukarıda" },
  squint: { short: "kısık gözler", said: "Gözlerinizi kısmışsınız" },
  press: { short: "sıkılı dudaklar", said: "Dudaklarınız sıkılı" },
  side: { short: "ağız yana kaymış", said: "Ağzınızı yana kaydırmışsınız" },
  calm: { short: "sakin ifade", said: "Yüzünüz sakin görünüyor" },
});

/** MediaPipe'ın yüz kası puanlarını (0-1) ifadeye çevirir. En belirgin olandan başlanır. */
export function expressionOf(score: (name: string) => number): Expression {
  const [left, right] = [score("eyeBlinkLeft"), score("eyeBlinkRight")];
  const pair = (name: string): [number, number] => [score(`${name}Left`), score(`${name}Right`)];
  const both = (name: string) => (pair(name)[0] + pair(name)[1]) / 2;
  const jaw = score("jawOpen");
  const brow = pair("browOuterUp");
  if (both("mouthSmile") > 0.45) return jaw > 0.3 ? "laugh" : "smile";
  // Esneyen kişinin gözleri de kapanır; ağız önce gelir.
  if (jaw > 0.6 && left > 0.35 && right > 0.35) return "yawn";
  if (left > 0.55 && right > 0.55) return "closed";
  if (Math.abs(left - right) > 0.35 && Math.max(left, right) > 0.5) return "wink";
  if (jaw > 0.3 && (score("browInnerUp") > 0.35 || both("eyeWide") > 0.3)) return "surprise";
  if (jaw > 0.45) return "open";
  if (score("mouthPucker") > 0.6) return "kiss";
  if (Math.max(score("mouthLeft"), score("mouthRight")) > 0.4) return "side";
  if (Math.abs(brow[0] - brow[1]) > 0.3 && Math.max(...brow) > 0.45) return "brow";
  if (both("browDown") > 0.45) return "frown";
  if (score("browInnerUp") > 0.5 || both("browOuterUp") > 0.5) return "brows";
  if (both("mouthPress") > 0.5 || (score("mouthRollLower") > 0.45 && score("mouthRollUpper") > 0.3)) return "press";
  if (both("mouthFrown") > 0.35) return "sad";
  if (both("eyeSquint") > 0.65) return "squint";
  return "calm";
}

/** Başın yönü (derece). yaw: kişinin kendi soluna artı · pitch: aşağı artı · roll: kendi sol omzuna artı */
export interface Head {
  yaw: number;
  pitch: number;
  roll: number;
}
export interface FaceReading extends Head {
  shapes: Record<string, number>;
  box: { x: number; y: number; width: number; height: number };
  /** Ağzın eni / gözlerin dış köşeleri arası: sakin ağızda ~0,5, öpücükte bunun beşte biri kadar dar */
  mouth: number;
}

/** Yüz noktalarından başın yönü, yüzün yeri ve ağzın eni. 234 ve 454 yanaklar, 10 alın, 152 çene, 61 ve 291 ağzın, 33 ve 263 gözlerin köşeleri. */
export function headOf(p: { x: number; y: number; z: number }[], aspect: number): Head & Pick<FaceReading, "box" | "mouth"> {
  const at = (i: number) => ({ x: p[i]!.x * aspect, y: p[i]!.y, z: p[i]!.z * aspect });
  const [a, b, top, chin] = [at(234), at(454), at(10), at(152)];
  const deg = (n: number) => (n * 180) / Math.PI;
  const xs = p.map((q) => q.x);
  const ys = p.map((q) => q.y);
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  const wide = (i: number, j: number) => Math.hypot(at(i).x - at(j).x, at(i).y - at(j).y, at(i).z - at(j).z);
  return {
    // 234, görüntünün solunda kalan yanaktır (kişinin sağı). Kişi soluna dönünce sağ yanağı kameraya yaklaşır (z küçülür).
    yaw: deg(Math.atan2(b.z - a.z, b.x - a.x)),
    pitch: deg(Math.atan2(chin.z - top.z, chin.y - top.y)),
    roll: deg(Math.atan2(b.y - a.y, b.x - a.x)),
    box: { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y },
    mouth: wide(61, 291) / (wide(33, 263) || 1),
  };
}

/** Başın belirgin duruşu; düz bakıyorsa boş */
export function headText({ yaw, pitch, roll }: Head): string {
  if (Math.abs(yaw) > 25) return yaw > 0 ? t("başınız sola dönük") : t("başınız sağa dönük");
  if (Math.abs(roll) > 15) return roll > 0 ? t("başınız sola yatık") : t("başınız sağa yatık");
  if (pitch > 24) return t("başınız öne eğik");
  if (pitch < -20) return t("başınız yukarıda");
  return "";
}

/** Bu kadar süre hiç değişmeyen ifade, kişinin normal yüzüdür (doğuştan çatık kaş gibi). */
const RESTING_MS = 25_000;
const YAWN_MS = 1200;

/**
 * Yüzü izler. Herkesin sakin yüzü farklıdır: sakin haldeki puanlar öğrenilip çıkarılır.
 * Tek okumalık değişim gösterilmez: ifade iki kez üst üste görülmelidir.
 */
export class Face {
  current: Expression | null = null;
  head: Head | null = null;
  /** Şu anki ifadenin başladığı an */
  since = 0;
  private next: Expression | null = null;
  private nextAt = 0;
  private base: Record<string, number> = {};

  update(seen: Pick<FaceReading, "shapes" | "yaw" | "pitch" | "roll"> | null, at: number): Expression | null {
    this.head = seen && { yaw: seen.yaw, pitch: seen.pitch, roll: seen.roll };
    const now = seen && this.read(seen.shapes, at);
    if (now !== this.next) {
      this.next = now;
      this.nextAt = at;
    } else if (now !== this.current) {
      // Esneme uzun sürer; şarkı söyleyen ya da konuşan ağız esneme değildir.
      if (now === "yawn" && at - this.nextAt < YAWN_MS) return this.current;
      this.current = now;
      this.since = this.nextAt;
    }
    return this.current;
  }

  private read(shapes: Record<string, number>, at: number): Expression {
    const own = (name: string) => this.base[name] ?? 0;
    const now = expressionOf((name) => Math.max(0, ((shapes[name] ?? 0) - own(name)) / (1 - own(name))));
    if (now === "calm" || (now === this.current && at - this.since > RESTING_MS)) {
      for (const [name, score] of Object.entries(shapes)) this.base[name] = own(name) + 0.08 * (Math.min(score, 0.4) - own(name));
    }
    return now;
  }
}

/** Baş sallama: iki kez öne eğmek "evet", iki yana çevirmek "hayır". Tek hareket cevap sayılmaz. */
export class Nod {
  private seen: { yaw: number; pitch: number; at: number }[] = [];

  update(head: Head | null, at: number): "yes" | "no" | null {
    if (!head) {
      this.seen = [];
      return null;
    }
    this.seen = [...this.seen.filter((s) => at - s.at < 2000), { yaw: head.yaw, pitch: head.pitch, at }];
    const [yaw, pitch] = [this.seen.map((s) => s.yaw), this.seen.map((s) => s.pitch)];
    const range = (l: number[]) => Math.max(...l) - Math.min(...l);
    const answer = swings(pitch, 5) >= 3 && range(yaw) < range(pitch) * 0.8 ? "yes" : swings(yaw, 9) >= 3 && range(pitch) < range(yaw) * 0.8 ? "no" : null;
    if (answer) this.seen = [];
    return answer;
  }
}

/** En az `size` derecelik gidiş ve gelişlerin sayısı */
function swings(list: number[], size: number): number {
  let count = 0;
  let way = 0;
  /** Şu anki yönde ulaşılan en uç değer */
  let edge = list[0]!;
  for (const n of list) {
    if ((n - edge) * way > 0) edge = n;
    else if (Math.abs(n - edge) >= size) {
      count++;
      way = Math.sign(n - edge);
      edge = n;
    }
  }
  return count;
}

// ---- Masadan kalkma ----

export const AWAY_MS = 60_000;

/** Yüz, hareket ve klavye-fare bir dakika boyunca hiç yoksa kişi kalkmıştır. */
export class Presence {
  away = false;
  private awayAt = 0;
  private lastAt: number;
  constructor(now: number) {
    this.lastAt = now;
  }
  /** Kişinin orada olduğunu gösteren bir şey görüldü. Dönüşse `true`. */
  sign(now: number): boolean {
    // Kapanan ekranların ışığı görüntüyü değiştirir; bu, dönüş değildir.
    if (this.away && now - this.awayAt < 6000) return false;
    this.lastAt = now;
    const back = this.away;
    this.away = false;
    return back;
  }
  /** Klavye ve farenin boş durma süresini sormaya değer mi? */
  doubtful(now: number): boolean {
    return !this.away && now - this.lastAt > AWAY_MS;
  }
  /** Kalktıysa bir kez `true`. `quiet`: klavye ve farenin boş durduğu süre */
  check(now: number, quiet: number): boolean {
    if (!this.doubtful(now)) return false;
    if (quiet < AWAY_MS) {
      this.lastAt = now - quiet;
      return false;
    }
    this.awayAt = now;
    return (this.away = true);
  }
}

/** Yüz, el, klavye ve fare bu kadar süre yoksa kişinin orada olup olmadığına ayrıca bakılır. */
const DOUBT_MS = 15_000;
/** İki bakışta da kimse yoksa kalkmıştır. */
const LOOK_AGAIN_MS = 4000;
/** Kişi orada ama yüzü görünmüyorsa (yan ekrana bakıyor) bu aralıkla yeniden bakılır. */
const STILL_HERE_MS = 25_000;
/** Kalkan kişi mutlaka kıpırdar. Hareket olmadan görünmez olduysa (ışık söndü) uzun süre beklenir. */
const DARK_MS = 180_000;

/**
 * Kişi masada mı? Yüz, el, klavye ve fare orada olduğunu gösterir. Hiçbiri yoksa hemen karar verilmez: başını çeviren ya da
 * yan ekrana bakan kişi kalkmış değildir. Önce görüntüde bir insan aranır (`person`).
 */
export class Seat {
  /** Kamera açıldığında henüz bilinmez. */
  here?: boolean;
  private lastAt: number;
  private movedAt = -Infinity;
  /** Bir sonraki insan araması bundan önce yapılmaz. */
  private nextAt = -Infinity;
  private missed = 0;
  private faces = 0;
  constructor(now: number) {
    this.lastAt = now;
  }
  /** Kişinin orada olduğu kesin. Boş masaya geldiyse `true`. */
  sign(at: number): boolean {
    this.lastAt = Math.max(this.lastAt, at);
    this.missed = 0;
    const came = this.here === false;
    this.here = true;
    return came;
  }
  /** Yüz okundu. Tek okumalık yüz (duvardaki resim, geçen biri) geliş sayılmaz. */
  face(seen: boolean, at: number): boolean {
    this.faces = seen ? this.faces + 1 : 0;
    return seen && (this.here !== false || this.faces >= 2) && this.sign(at);
  }
  moved(at: number): void {
    this.movedAt = at;
  }
  /** Klavye ve farenin durumunu sormaya, ardından görüntüde insan aramaya değer mi? */
  doubtful(at: number): boolean {
    return this.here !== false && at - this.lastAt > DOUBT_MS && at >= this.nextAt;
  }
  /** Aramanın sonucu. Kalktıysa bir kez `true`. */
  person(found: boolean, at: number): boolean {
    if (!this.doubtful(at)) return false;
    const left = this.movedAt > this.lastAt - 5000;
    this.nextAt = at + (found || !left ? STILL_HERE_MS : LOOK_AGAIN_MS);
    if (found) {
      this.missed = 0;
      this.lastAt = at;
      this.here = true;
      return false;
    }
    if (++this.missed < 2 || (!left && at - this.lastAt < DARK_MS)) return false;
    const gone = this.here === true;
    this.here = false;
    this.faces = 0;
    return gone;
  }
}

// ---- Hareket ----

/** Değişen piksellerin oranı (0-1). Işığın hepsini birden açıp koyultması hareket sayılmaz. */
export function motionBetween(before: Uint8Array, now: Uint8Array): number {
  const n = Math.min(before.length, now.length);
  if (!n) return 0;
  let shift = 0;
  for (let i = 0; i < n; i++) shift += now[i]! - before[i]!;
  shift /= n;
  let moved = 0;
  for (let i = 0; i < n; i++) if (Math.abs(now[i]! - before[i]! - shift) > 18) moved++;
  return moved / n;
}

export const MOVING = 0.012;

/**
 * Alışılmış kıpırtıyı öğrenir. Görüntü küçük parçalara bölünür: nefes alan, yazı yazan ya da sallanan kişinin parçaları
 * bir süre sonra alışılmış olur; kalkan el ya da gelen kişi alışılmamış parçalarda görünür. El böylece her kıpırtıda
 * değil, yeni bir şey olunca sık aranır.
 */
export class Usual {
  private readonly cells: Float32Array;
  /** `cell`: parçanın eni ve boyu (piksel) */
  constructor(private readonly width: number, height: number, private readonly cell = { width: 8, height: 5 }) {
    this.cells = new Float32Array(Math.floor(width / cell.width) * Math.floor(height / cell.height));
  }
  /** Alışılmamış kıpırtı görülen parçaların sayısı. `share`: önceki bakıştan beri geçen süre / iki karenin arası; sık bakınca alışkanlık hızlanmasın. */
  update(before: Uint8Array, now: Uint8Array, share = 1): number {
    const { cells, cell, width } = this;
    const columns = Math.floor(width / cell.width);
    const n = Math.min(before.length, now.length);
    let shift = 0;
    for (let i = 0; i < n; i++) shift += now[i]! - before[i]!;
    shift /= n || 1;
    let fresh = 0;
    for (let c = 0; c < cells.length; c++) {
      const from = Math.floor(c / columns) * cell.height * width + (c % columns) * cell.width;
      let moved = 0;
      for (let y = 0; y < cell.height; y++) for (let x = 0; x < cell.width; x++) if (Math.abs(now[from + y * width + x]! - before[from + y * width + x]! - shift) > 18) moved++;
      moved /= cell.width * cell.height;
      if (moved > cells[c]! * 2 + 0.25) fresh++;
      cells[c]! += (moved - cells[c]!) * 0.05 * share;
    }
    return fresh;
  }
}

/** Nöbet: hareketi sayar ve ne zaman haber verileceğine karar verir. */
export class Guard {
  private streak = 0;
  private toldAt = -Infinity;
  private quietSince = 0;
  readonly seen: number[] = [];
  /** `from`: odadan çıkmak için tanınan sürenin sonu (ms) */
  constructor(readonly from: number) {}
  /** Haber verilecekse `true`. Aynı hareket boyunca en çok dakikada bir. */
  update(motion: number, now: number): boolean {
    if (now < this.from) return false;
    if (motion < MOVING) {
      this.streak = 0;
      this.quietSince ||= now;
      return false;
    }
    if (++this.streak < 2) return false;
    // 10 saniyeden uzun sessizlikten sonraki hareket yeni bir olaydır.
    if (!this.seen.length || (this.quietSince && now - this.quietSince > 10_000)) this.seen.push(now);
    this.quietSince = 0;
    if (now - this.toldAt < 60_000) return false;
    this.toldAt = now;
    return true;
  }
  report(clock: (at: number) => string): string {
    if (!this.seen.length) return t("Nöbet bitti. Hiç hareket görmedim.");
    const last = clock(this.seen.at(-1)!);
    return this.seen.length === 1 ? t`Nöbet bitti. Bir kez hareket gördüm, saat ${last}.` : t`Nöbet bitti. ${this.seen.length} kez hareket gördüm, sonuncusu saat ${last}.`;
  }
}

// ---- Odadaki eşyalar ----

export interface Found {
  label: string;
  score: number;
}

/** Modelin tanıdıklarından odada olabilecekler. Dolap, raf ve lamba bu modelde yoktur. */
export const THINGS: Record<string, string> = {
  chair: "sandalye", couch: "koltuk", bed: "yatak", "dining table": "masa", tv: "ekran", laptop: "laptop", keyboard: "klavye", mouse: "fare",
  remote: "kumanda", "cell phone": "telefon", book: "kitap", clock: "saat", vase: "vazo", "potted plant": "saksı bitkisi", bottle: "şişe", cup: "bardak",
  "wine glass": "kadeh", bowl: "kase", backpack: "sırt çantası", handbag: "el çantası", suitcase: "valiz", umbrella: "şemsiye", "teddy bear": "oyuncak ayı",
  refrigerator: "buzdolabı", microwave: "mikrodalga", oven: "fırın", toaster: "tost makinesi", sink: "lavabo", toilet: "klozet", "sports ball": "top",
  skateboard: "kaykay", scissors: "makas", "hair drier": "saç kurutma makinesi", tie: "kravat", cat: "kedi", dog: "köpek", bird: "kuş", person: "kişi",
};
const FURNITURE = new Set(["chair", "couch", "bed", "dining table", "tv", "refrigerator", "oven", "sink", "toilet"]);
const NUMBER = ["", "bir", "iki", "üç", "dört", "beş", "altı", "yedi", "sekiz", "dokuz", "on"];

/** Sorunca bakılan yer: oda, eldeki eşya, masa */
export type Look = "room" | "held" | "desk";
export interface Glance {
  things: (Found & { box?: Box })[];
  /** Görülen ellerin yeri */
  hands: Box[];
}

/** Birkaç karenin ortak sonucu: tek karede bir an görünen yanlış okuma söylenmez. */
function countOf(frames: Found[][], wanted: (label: string) => boolean): string[] {
  const counts = new Map<string, number[]>();
  frames.forEach((frame, i) => {
    for (const { label, score } of frame) {
      if (score < 0.4 || !THINGS[label] || !wanted(label)) continue;
      const row = counts.get(label) ?? counts.set(label, Array(frames.length).fill(0)).get(label)!;
      row[i]!++;
    }
  });
  return [...counts]
    .map(([label, row]) => ({ label, count: [...row].sort((a, b) => b - a)[Math.floor(frames.length / 3)] ?? 0 }))
    .filter((x) => x.count > 0)
    .sort((a, b) => Number(FURNITURE.has(b.label)) - Number(FURNITURE.has(a.label)) || b.count - a.count)
    .map(({ label, count }) => (lang() === "tr" ? `${NUMBER[count] ?? count} ${THINGS[label]}` : `${count > 1 ? `${count} × ` : ""}${t(THINGS[label]!)}`));
}
const listed = (items: string[]) => new Intl.ListFormat(locale()).format(items);

export function describeRoom(frames: Found[][]): string {
  const items = countOf(frames, () => true);
  if (!items.length) return t("Tanıdığım bir eşya göremedim. Kamerayı odaya çevirip ışığı artırınca yeniden deneyin.");
  return upperFirst(t`${listed(items)} görüyorum.`);
}

/** Masanın üstünde durabilenler */
const ON_DESK = new Set(["laptop", "keyboard", "mouse", "remote", "cell phone", "book", "vase", "potted plant", "bottle", "cup", "wine glass", "bowl", "backpack", "handbag", "teddy bear", "sports ball", "scissors"]);

/** Masadakileri sayar, yargıda bulunmaz: kağıt ve kabloyu görmeyen model dağınık masaya "toplu" derdi. */
export function describeDesk(frames: Found[][]): string {
  const items = countOf(frames, (label) => ON_DESK.has(label));
  if (items.length) return `${upperFirst(t`Masada ${listed(items)} görüyorum.`)} ${t("Kağıt, kalem ve kablo gibi şeyleri seçemiyorum; dağınık mı, ona siz karar verin.")}`;
  if (countOf(frames, (label) => label === "dining table").length) return t("Masanızı görüyorum ama üstündekileri seçemedim. Işığı artırıp tekrar sorun.");
  return t("Masanızı göremiyorum. Kamerayı masaya çevirip tekrar sorun.");
}

/** Elde tutulabilecek, ama eşya modelinin elin kendisini benzettiği türler: bunlar ancak çok emin olunca söylenir. */
const HAND_LIKE = new Set(["tie", "teddy bear", "sports ball"]);

/** Ele değen eşya. Emin olunmayan söylenir ama "olabilir" diye; tanınmayan uydurulmaz. */
export function describeHeld(frames: Glance[]): string {
  const seen = frames.filter((f) => f.hands.length);
  if (seen.length * 2 < frames.length || !seen.length) return t("Elinizi göremiyorum. Elinizdekini kameraya doğru kaldırıp tekrar sorun.");
  const scores = new Map<string, number>();
  for (const { things, hands } of seen) {
    const best = new Map<string, number>();
    for (const { label, score, box } of things) {
      if (!box || !THINGS[label] || label === "person" || FURNITURE.has(label) || !hands.some((h) => holds(h, box))) continue;
      best.set(label, Math.max(best.get(label) ?? 0, score));
    }
    for (const [label, score] of best) scores.set(label, (scores.get(label) ?? 0) + score / seen.length);
  }
  const [label, score] = [...scores].sort((a, b) => b[1] - a[1])[0] ?? ["", 0];
  const name = label && t(THINGS[label]!);
  if (score >= (HAND_LIKE.has(label) ? 0.7 : 0.5)) return lang() === "tr" ? `Elinizde bir ${name} görüyorum.` : t`Elinizde ${name} görüyorum.`;
  if (score >= 0.33 && !HAND_LIKE.has(label)) return t`Emin değilim, elinizdeki ${name} olabilir.`;
  return t("Elinizi görüyorum ama elinizde tanıdığım bir eşya yok.");
}

/** Elin noktalarını çevreleyen kutu */
export function boxOf(hand: readonly { x: number; y: number }[]): Box {
  const [xs, ys] = [hand.map((p) => p.x), hand.map((p) => p.y)];
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

/** Eşya ele değiyor mu? Elin arkasındaki büyük şeyler elde değildir. */
function holds(hand: Box, thing: Box): boolean {
  const [dx, dy] = [hand.width * 0.2, hand.height * 0.2];
  const across = Math.min(hand.x + hand.width + dx, thing.x + thing.width) - Math.max(hand.x - dx, thing.x);
  const down = Math.min(hand.y + hand.height + dy, thing.y + thing.height) - Math.max(hand.y - dy, thing.y);
  return across > 0 && down > 0 && thing.width * thing.height < hand.width * hand.height * 6;
}

// ---- Kamera seçimi ----

const VIRTUAL = /virtual|sanal|obs|snap camera|broadcast|droidcam source/i;
const BUILT_IN = /integrated|built-?in|dahili|integriert|facetime|laptop/i;

/** Kullanıcı seçtiyse o, yoksa takılı kamera, o da yoksa laptopunki. */
export function pickCamera<T extends { deviceId: string; label: string }>(cameras: T[], chosen: string): T | undefined {
  if (chosen) return cameras.find((c) => c.deviceId === chosen);
  const real = cameras.filter((c) => !VIRTUAL.test(c.label));
  return real.find((c) => !BUILT_IN.test(c.label)) ?? real[0];
}
