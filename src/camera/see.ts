/** Kameradan gelen ham sonuçları anlamlandırır: yüz ifadesi, hareket ve odadaki eşyalar. */

// ---- Yüz ifadesi ----

export type Expression = "smile" | "surprise" | "frown" | "sad" | "closed" | "wink" | "open" | "calm";

/** Ekranda gösterilen kısa ad. Yalnızca yüzün biçimini anlatır, ne hissedildiğini değil. */
export const EXPRESSION: Record<Expression, { short: string; said: string }> = {
  smile: { short: "gülümseme", said: "Gülümsüyorsunuz" },
  surprise: { short: "şaşkın ifade", said: "Kaşlarınız kalkık, ağzınız açık; şaşırmış gibi görünüyorsunuz" },
  frown: { short: "çatık kaşlar", said: "Kaşlarınız çatık" },
  sad: { short: "asık yüz", said: "Yüzünüz biraz asık görünüyor" },
  closed: { short: "gözler kapalı", said: "Gözleriniz kapalı" },
  wink: { short: "göz kırpma", said: "Göz kırpıyorsunuz" },
  open: { short: "ağız açık", said: "Ağzınız açık" },
  calm: { short: "sakin ifade", said: "Yüzünüz sakin görünüyor" },
};

/** MediaPipe'ın yüz kası puanlarını (0-1) ifadeye çevirir. */
export function expressionOf(score: (name: string) => number): Expression {
  const both = (name: string) => (score(`${name}Left`) + score(`${name}Right`)) / 2;
  const [left, right] = [score("eyeBlinkLeft"), score("eyeBlinkRight")];
  if (both("mouthSmile") > 0.45) return "smile";
  if (left > 0.55 && right > 0.55) return "closed";
  if (Math.abs(left - right) > 0.35 && Math.max(left, right) > 0.5) return "wink";
  if (score("jawOpen") > 0.3 && (score("browInnerUp") > 0.35 || both("eyeWide") > 0.3)) return "surprise";
  if (score("jawOpen") > 0.45) return "open";
  if (both("browDown") > 0.45) return "frown";
  if (both("mouthFrown") > 0.35) return "sad";
  return "calm";
}

/** Tek karelik değişimleri göstermez: ifade iki kez üst üste görülmelidir. */
export class Face {
  current: Expression | null = null;
  private next: Expression | null = null;
  update(seen: Expression | null): Expression | null {
    if (seen === this.next) this.current = seen;
    this.next = seen;
    return this.current;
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
    if (!this.seen.length) return "Nöbet bitti. Hiç hareket görmedim.";
    const last = clock(this.seen.at(-1)!);
    return this.seen.length === 1 ? `Nöbet bitti. Bir kez hareket gördüm, saat ${last}.` : `Nöbet bitti. ${this.seen.length} kez hareket gördüm, sonuncusu saat ${last}.`;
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

/** Birkaç karenin ortak sonucu: tek karede bir an görünen yanlış okuma söylenmez. */
export function describeRoom(frames: Found[][]): string {
  const counts = new Map<string, number[]>();
  frames.forEach((frame, i) => {
    for (const { label, score } of frame) {
      if (score < 0.4 || !THINGS[label]) continue;
      const row = counts.get(label) ?? counts.set(label, Array(frames.length).fill(0)).get(label)!;
      row[i]!++;
    }
  });
  const items = [...counts]
    .map(([label, row]) => ({ label, count: [...row].sort((a, b) => b - a)[Math.floor(frames.length / 3)] ?? 0 }))
    .filter((x) => x.count > 0)
    .sort((a, b) => Number(FURNITURE.has(b.label)) - Number(FURNITURE.has(a.label)) || b.count - a.count)
    .map(({ label, count }) => `${NUMBER[count] ?? count} ${THINGS[label]}`);
  if (!items.length) return "Tanıdığım bir eşya göremedim. Kamerayı odaya çevirip ışığı artırınca yeniden deneyin.";
  const all = items.length > 1 ? `${items.slice(0, -1).join(", ")} ve ${items.at(-1)}` : items[0]!;
  return `${all.charAt(0).toLocaleUpperCase("tr")}${all.slice(1)} görüyorum.`;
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
