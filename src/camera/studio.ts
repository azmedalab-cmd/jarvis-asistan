/**
 * Atölye ekranının elleri: iki elin yeri, tutup tutmadığı ve ne kadar güvenilir olduğu. Görüntüyle ve hologramlarla
 * işi yoktur; el noktalarını alır, ekranda kullanılacak hâle getirir. Kullanımı: `Camera.openStudio`.
 */
import { covered, flat, gripOf, raised, Smooth, type Box, type Grip, type Point } from "./hands";

export type { Grip };

/** Bütün yerler 0-1 arasındadır ve aynalıdır: görüntü ayna gibi çizilince elin tam üstüne düşer. */
export interface StudioHand {
  /** El görüntüde kaldığı sürece değişmez. */
  id: number;
  /** Tutma noktası: parmak ucuyla tutarken baş ve işaret parmağının arası, yoksa avucun ortası */
  x: number;
  y: number;
  /** open: açık el · pinch: baş ve işaret parmağıyla tutuyor · fist: avucuyla tutuyor · none: hiçbiri */
  grip: Grip;
  /** Bileğin görüntüdeki dönüşü (radyan); parmaklar yukarıdayken 0, sağa yatınca artı */
  roll: number;
  /** Elin boyu (görüntünün boyuna oranı). El kameraya yaklaşınca büyür. */
  size: number;
  /** 0-1. Yarıdan azken yeni bir şey tutmaya başlamayın. */
  confidence: number;
  /** El bir an görünmüyor; yeri ve tutuşu son hâlidir. */
  lost: boolean;
  /** Çizmek için 21 nokta (MediaPipe sırası) */
  points: { x: number; y: number }[];
}

export interface StudioFrame {
  /** performance.now() */
  at: number;
  /** Görüntünün eni / boyu */
  aspect: number;
  /** En çok iki el */
  hands: StudioHand[];
  /** Fare ya da klavye kullanılıyor; o sırada eller sayılmaz ve `hands` boştur. */
  busy: boolean;
}

export interface StudioInput {
  hands: Point[][];
  /** Modelin her ele verdiği puan (0-1) */
  scores?: number[] | undefined;
  aspect: number;
  at: number;
  busy: boolean;
  blocked: Box[];
  /** Yalnızca tek ele bakıldı: öbür elin görünmemesi, kaybolduğu anlamına gelmez. */
  solo?: boolean | undefined;
}

/** Kısa süre görünmeyen el tuttuğunu bırakmasın. */
const LOST_MS = 450;
const MIN_SIZE = 0.07;

interface Track {
  hand: StudioHand;
  seenAt: number;
  firstAt: number;
  x: Smooth;
  y: Smooth;
  roll: Smooth;
  next: { grip: Grip; at: number };
  /** Tutuş değişince tutma noktası avuçtan parmak ucuna geçer; aradaki fark eriyerek kapanır, model sıçramaz. */
  shift: { x: number; y: number };
}

export class StudioHands {
  private tracks: Track[] = [];
  private nextId = 1;
  private at = 0;

  /** Şu an izlenen el sayısı */
  get count(): number {
    return this.tracks.length;
  }

  reset(): void {
    this.tracks = [];
  }

  update(f: StudioInput): StudioFrame {
    const dt = Math.min(0.2, Math.max(0, f.at - this.at) / 1000);
    this.at = f.at;
    // Kullanıcının kendi faresi ve klavyesi önce gelir.
    if (f.busy) this.reset();
    else this.follow(f, dt);
    return { at: f.at, aspect: f.aspect, hands: this.tracks.map((t) => t.hand), busy: f.busy };
  }

  private follow(f: StudioInput, dt: number): void {
    const seen = f.hands
      .map((points, i) => ({ points, score: f.scores?.[i] ?? 1, size: sizeOf(points, f.aspect), palm: palmOf(points) }))
      .filter((h) => h.points.length === 21 && h.size > MIN_SIZE)
      // Model bazen tek eli üst üste iki el sanır; büyüğü gerçektir.
      .filter((h, _i, all) => !all.some((o) => o !== h && o.size > h.size && distance(o.palm, h.palm, f.aspect) < o.size * 0.6));
    const free = new Set(seen);
    // Her ize en yakın el verilir; en yakın çift önce, eller kesişirken numaralar karışmasın.
    const pairs = this.tracks.flatMap((track) => seen.map((h) => ({ track, h, d: distance({ x: 1 - h.palm.x, y: h.palm.y }, middle(track.hand), f.aspect) }))).sort((a, b) => a.d - b.d);
    const done = new Set<Track>();
    for (const { track, h, d } of pairs) {
      if (done.has(track) || !free.has(h) || d > 0.3 + (f.at - track.seenAt) * 0.0006) continue;
      done.add(track);
      free.delete(h);
      this.move(track, h.points, h.score, f, dt);
    }
    for (const track of this.tracks) {
      if (done.has(track)) continue;
      if (f.solo && this.tracks.length > 1) continue;
      track.hand = { ...track.hand, lost: true, confidence: track.hand.confidence * 0.7 };
    }
    this.tracks = this.tracks.filter((t) => f.at - t.seenAt < LOST_MS);
    // Yeni el havada ve kameraya dönük olmalı; klavyedeki ya da faredeki el hiçbir şeyi oynatmaz. İzlenen el istediği gibi döner.
    for (const h of [...free].sort((a, b) => b.size - a.size)) {
      if (this.tracks.length >= 2) break;
      if (!raised(h.points, f.aspect) || f.blocked.some((b) => covered(h.points[9]!, b))) continue;
      const track: Track = {
        hand: { id: this.nextId++, x: 0, y: 0, grip: "none", roll: 0, size: 0, confidence: 0, lost: false, points: [] },
        seenAt: f.at, firstAt: f.at, x: new Smooth(), y: new Smooth(), roll: new Smooth(1, 2), next: { grip: "none", at: f.at }, shift: { x: 0, y: 0 },
      };
      this.move(track, h.points, h.score, f, 0);
      this.tracks.push(track);
    }
  }

  private move(track: Track, points: Point[], score: number, f: StudioInput, dt: number): void {
    const seen = gripOf(points, f.aspect, track.hand.grip);
    const before = track.hand.grip;
    if (seen !== track.next.grip) track.next = { grip: seen, at: f.at };
    // Tek karelik yanlış okuma tutulanı bırakmasın; bırakmak için biraz daha uzun beklenir.
    const wait = before === "pinch" || before === "fist" ? 90 : 45;
    const grip = seen !== before && f.at - track.next.at >= wait ? seen : before;

    const mirrored = points.map((p) => ({ x: 1 - p.x, y: p.y }));
    const spot = grip === "pinch" ? { x: (mirrored[4]!.x + mirrored[8]!.x) / 2, y: (mirrored[4]!.y + mirrored[8]!.y) / 2 } : middle({ points: mirrored });
    const [wrist, base] = [flat(points[0]!, f.aspect), flat(points[9]!, f.aspect)];
    if (grip !== before && track.hand.points.length) track.shift = { x: track.hand.x - spot.x, y: track.hand.y - spot.y };
    else track.shift = { x: track.shift.x * 0.8, y: track.shift.y * 0.8 };
    let roll = Math.atan2(wrist.x - base.x, wrist.y - base.y);
    // Açı bir turu geçerken sıçramasın.
    const last = track.roll.value;
    if (last !== undefined) roll += Math.round((last - roll) / (2 * Math.PI)) * 2 * Math.PI;
    // Yeni görülen ele hemen güvenilmez: önünden geçen el bir şey tutmasın.
    const known = Math.min(1, 0.4 + (f.at - track.firstAt) / 500);
    track.seenAt = f.at;
    track.hand = {
      id: track.hand.id,
      x: track.x.next(spot.x + track.shift.x, dt),
      y: track.y.next(spot.y + track.shift.y, dt),
      grip,
      roll: track.roll.next(roll, dt),
      size: sizeOf(points, f.aspect),
      confidence: Math.min(score, known),
      lost: false,
      points: mirrored,
    };
  }
}

export const sizeOf = (h: Point[], aspect: number) => (h.length === 21 ? distance(h[0]!, h[9]!, aspect) : 0);
export const palmOf = (h: Point[]) => (h.length === 21 ? middle({ points: h }) : { x: 0, y: 0 });
export const distance = (a: { x: number; y: number }, b: { x: number; y: number }, aspect: number) => Math.hypot((a.x - b.x) * aspect, a.y - b.y);
export function middle({ points }: { points: { x: number; y: number }[] }): { x: number; y: number } {
  const ids = [0, 5, 9, 13, 17];
  return { x: ids.reduce((t, i) => t + points[i]!.x, 0) / ids.length, y: ids.reduce((t, i) => t + points[i]!.y, 0) / ids.length };
}
