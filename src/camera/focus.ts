/**
 * Odak bilgisi: kullanıcı ekrana mı, masasına mı, telefona mı bakıyor, yoksa masada değil mi? Yalnızca bir odak süresi
 * açıkken ve kamera zaten açıkken çalışır (`Camera.onFocus`). Hiçbir şey kaydedilmez; emin olunmayan "unknown" kalır.
 * Uyarıp uyarmamaya burada karar verilmez, `Nudge` yalnızca zamanını söyler.
 */
import type { Box } from "./hands";

/** desk: başı öne eğik ama telefon görünmüyor; defter, kitap ya da klavye olabilir, dikkat dağınıklığı sayılmaz. */
export type Focused = "away" | "screen" | "desk" | "phone" | "unknown";
export interface FocusNews {
  state: Focused;
  /** Bu hâlin başladığı an (performance.now() ile aynı saat) */
  since: number;
}

/** Başın yönü (derece) ve gözlerin aşağı bakışı (0-1) */
export interface FacePose {
  yaw: number;
  pitch: number;
  eyes: number;
}

/** Fare ya da klavye bu kadar yakın zamanda kullanıldıysa kişi bilgisayar başındadır. */
const USED_MS = 4000;
/** Bundan eski yüz okumasına bakılmaz. */
const FACE_OLD_MS = 12_000;
/** Telefon bu süre içindeki bakışlarda aranır; tek bakıştaki yanlış sayılmaz. */
const PHONE_MS = 45_000;
const PHONE_SCORE = 0.4;
/** Yeni hâl bu kadar sürmeden söylenmez: saate bakmak, başını çevirmek hâli değiştirmesin. */
const SETTLE_MS: Record<Focused, number> = { away: 0, screen: 2500, desk: 8000, phone: 8000, unknown: 8000 };
/** Ekrana bakan baş: yana dönüşün sınırları, alışılmış eğiklik ve göz */
interface Usual {
  from: number;
  to: number;
  pitch: number;
  eyes: number;
}
/** Örnek yokken: laptopun üstündeki kameraya göre */
const USUAL: Usual = { from: -28, to: 28, pitch: 4, eyes: 0.25 };
const ASIDE = 14;
const DOWN = 14;
const EYES_DOWN = 0.3;
const SAMPLES = 40;
const ENOUGH = 6;
const SAMPLE_MS = 3000;

function usualOf(samples: FacePose[]): Usual {
  if (samples.length < ENOUGH) return USUAL;
  const sorted = (of: (p: FacePose) => number) => samples.map(of).sort((a, b) => a - b);
  const yaws = sorted((p) => p.yaw);
  // Uçtaki tek örnekler (o an kapıya bakmak) aralığı genişletmesin.
  const cut = Math.floor(yaws.length * 0.1);
  const half = samples.length >> 1;
  return { from: yaws[cut]! - ASIDE, to: yaws[yaws.length - 1 - cut]! + ASIDE, pitch: sorted((p) => p.pitch)[half]!, eyes: sorted((p) => p.eyes)[half]! };
}

export class Focus {
  private news: FocusNews;
  private next: FocusNews;
  private here?: boolean;
  private usedAt = -Infinity;
  private pose: (FacePose & { at: number }) | null = null;
  /** Fare ve klavye kullanılırkenki baş yönleri: kamera yan ekranda da dursa ekrana bakmanın ne demek olduğu buradan bilinir. */
  private samples: FacePose[] = [];
  private usual = USUAL;
  private sampledAt = -Infinity;
  private looks: { phone: boolean; at: number }[] = [];
  private lookedAt = -Infinity;

  constructor(now: number) {
    this.news = this.next = { state: "unknown", since: now };
  }

  /** Gerçek fare ya da klavye en son bu anda kullanıldı. */
  used(at: number): void {
    this.usedAt = Math.max(this.usedAt, at);
  }

  face(pose: FacePose | null, at: number): void {
    if (!pose) {
      if (this.pose && at - this.pose.at > FACE_OLD_MS) this.pose = null;
      return;
    }
    this.pose = { ...pose, at };
    if (at - this.usedAt > USED_MS || at - this.sampledAt < SAMPLE_MS) return;
    this.sampledAt = at;
    this.samples = [...this.samples.slice(1 - SAMPLES), pose];
    this.usual = usualOf(this.samples);
  }

  /** Görüntüde tanınan eşyalar */
  things(list: { label: string; score: number; box?: Box }[], at: number): void {
    this.lookedAt = at;
    this.looks = [...this.looks.filter((l) => at - l.at < PHONE_MS), { phone: list.some((x) => x.label === "cell phone" && x.score >= PHONE_SCORE), at }].slice(-4);
  }

  /** Telefon aransın mı? Çalışırken hiç aranmaz; baş ekranda değilken sık, fare uzun süredir boşken seyrek aranır. */
  wants(now: number): boolean {
    if (now - this.lookedAt < 4000 || this.here === false || now - this.usedAt < 2 * USED_MS || !this.pose || now - this.pose.at > FACE_OLD_MS) return false;
    const often = this.looks.filter((l) => now - l.at < PHONE_MS).length < 3 ? 4000 : 12_000;
    return now - this.lookedAt >= (this.facing(this.pose) ? 30_000 : often);
  }

  /** Baş ekrana mı dönük? */
  private facing(p: FacePose): boolean {
    return p.yaw > this.usual.from && p.yaw < this.usual.to && !this.down(p);
  }
  private down(p: FacePose): boolean {
    const { pitch, eyes } = this.usual;
    return p.pitch > pitch + DOWN || (p.pitch > pitch + DOWN / 2 && p.eyes > eyes + EYES_DOWN);
  }

  private guess(now: number): Focused {
    if (this.here === false) return "away";
    if (now - this.usedAt < USED_MS) return "screen";
    if (!this.pose || now - this.pose.at > FACE_OLD_MS) return "unknown";
    const looks = this.looks.filter((l) => now - l.at < PHONE_MS);
    const phones = looks.filter((l) => l.phone).length;
    // Haksız uyarı, kaçırmaktan kötüdür: başlaması için bakışların çoğunda, sürmesi için birinde görülmesi yeter.
    const phone = this.news.state === "phone" ? phones > 0 : phones >= 2 && phones * 2 > looks.length;
    // Ekrana dönükken görünen telefon masada duruyor ya da göz hizasında tutuluyor olabilir; ayırt edilemez.
    if (this.facing(this.pose)) return phone ? "unknown" : "screen";
    if (phone) return "phone";
    return this.down(this.pose) && looks.length >= 2 && !phones ? "desk" : "unknown";
  }

  /** `blind`: şu an bakılamıyor (oyun, Atölye, ortak ekran). Hâl değiştiyse yenisi, yoksa boş. */
  update(now: number, here: boolean | undefined, blind = false): FocusNews | undefined {
    this.here = here;
    const state = blind ? "unknown" : this.guess(now);
    if (state !== this.next.state) this.next = { state, since: now };
    if (state === this.news.state || now - this.next.since < (blind ? 0 : SETTLE_MS[state])) return undefined;
    return (this.news = this.next);
  }

  get now(): FocusNews {
    return this.news;
  }
}

/** Uyarının eşikleri; ayarlanabilir. */
export interface FocusRules {
  /** Telefona bu kadar bakınca hatırlatılır (ms) */
  phone: number;
  /** İki hatırlatma arası en az (ms) */
  every: number;
}
export const FOCUS_RULES: FocusRules = { phone: 60_000, every: 10 * 60_000 };

/**
 * Telefona dalana ne zaman hatırlatılacağı. Aynı dalışta bir kez hatırlatılır; her hatırlatmadan sonra ara iki katına
 * çıkar (en çok dört kat), ısrar edilmez. Masadan kalkmak, deftere bakmak ve bilinmeyen hâl için hiç hatırlatılmaz.
 */
export class Nudge {
  private at = -Infinity;
  private told = 0;
  private since = NaN;
  constructor(private rules: FocusRules = FOCUS_RULES) {}

  due(news: FocusNews, now: number): boolean {
    if (news.state !== "phone" || news.since === this.since || now - news.since < this.rules.phone) return false;
    if (now - this.at < this.rules.every * 2 ** Math.min(2, Math.max(0, this.told - 1))) return false;
    this.at = now;
    this.told++;
    this.since = news.since;
    return true;
  }
}
