/**
 * Duruş uyarısı: masada uzun süre kambur oturunca Jarvis kibarca uyarır. Bakan `Camera.onPosture`'dür (~10 saniyede bir,
 * oyunda ve tam ekranda susar); burada yalnızca karar verilir. Herkesin dik oturuşu farklı olduğundan ölçü, kullanıcının
 * kendi örneğidir. Bu bir sağlık ölçümü değildir, yalnızca hatırlatır.
 */
import type { Camera } from "../camera/camera";
import type { Posture } from "../camera/posture";
import type { Store } from "../core/store";

/** Kullanıcının dik oturuşu; yalnızca sayılar saklanır. */
export interface Upright {
  /** `Posture.neck` */
  neck: number;
  /** Omuz arası ve başın görüntüdeki yüksekliği */
  width: number;
  head: number;
}

/** Bu kadar kambur oturulmuşsa uyarılır; kısa eğilmeler sayılmaz. */
const SLOUCH_MS = 5 * 60_000;
const QUIET_MS = 30 * 60_000;
/** İki bakış arası bundan uzunsa (oyun, tam ekran, masadan kalkma) arada ne olduğu bilinmez. */
const GAP_MS = 30_000;
/** Bu kadar ara, oturuşun baştan başladığı anlamına gelir. */
const AFRESH_MS = 3 * 60_000;
/** Dik oturmak, birikeni bu hızla siler: iki dakika kambur, bir dakika dik oturan uyarılmaz. */
const RELIEF = 2;
/** Boyun, örnektekinin bu katından kısaysa baş öne düşmüştür. */
const NECK = 0.84;
/** Baş, omuz arasının bu katı kadar alçaldıysa kişi koltukta kaymış ya da çökmüştür. */
const SUNK = 0.3;
/** Kişi yaklaştıysa ya da uzaklaştıysa başın yüksekliği karşılaştırılamaz. */
const NEARLY = 0.14;

export function uprightOf(p: Posture): Upright {
  return { neck: p.neck, width: p.width, head: p.head.y };
}

export function cleanUpright(raw: unknown): Upright | null {
  const u = raw as Upright | null;
  const ok = u && [u.neck, u.width, u.head].every((n) => typeof n === "number" && Number.isFinite(n)) && u.neck > 0 && u.width > 0;
  return ok ? { neck: u.neck, width: u.width, head: u.head } : null;
}

export function slouched(p: Posture, own: Upright): boolean {
  if (p.neck < own.neck * NECK) return true;
  return Math.abs(p.width / own.width - 1) < NEARLY && p.head.y - own.head > own.width * SUNK;
}

/** Kambur geçen süreyi biriktirir; uyarma zamanı gelince `true` döndürür. */
export class PostureWatch {
  private bent = 0;
  private at = -Infinity;
  private toldAt = -Infinity;

  /** Örnek değişti ya da ayar kapandı. */
  reset(): void {
    this.bent = 0;
    this.at = -Infinity;
  }

  /** `quiet`: şu an söze girilmesin (Jarvis konuşuyor, kullanıcı bir şey soruyor); uyarı sonraki bakışa kalır. */
  see(p: Posture | null, own: Upright, now: number, quiet = false): boolean {
    const passed = now - this.at;
    // Görünmeyen kişi için ne eklenir ne silinir.
    if (!p) {
      if (passed > AFRESH_MS) this.bent = 0;
      return false;
    }
    this.at = now;
    if (passed > AFRESH_MS) this.bent = 0;
    const counted = passed > GAP_MS ? 0 : passed;
    const bent = slouched(p, own);
    this.bent = bent ? this.bent + counted : Math.max(0, this.bent - counted * RELIEF);
    if (!bent || this.bent < SLOUCH_MS || quiet || now - this.toldAt < QUIET_MS) return false;
    this.toldAt = now;
    this.bent = 0;
    return true;
  }
}

const NUDGES = [
  "Bir süredir öne eğik oturuyorsunuz. Sırtınızı dikleştirmek ister misiniz?",
  "Omuzlarınız biraz düştü. Şöyle bir doğrulup rahatlayabilirsiniz.",
  "Epeydir aynı duruştasınız. Biraz dikleşmenin tam zamanı.",
];
/** Aynı söz art arda gelmez. */
export function nudge(turn: number, honorific: string): string {
  const text = NUDGES[turn % NUDGES.length]!;
  return honorific ? `${honorific.charAt(0).toLocaleUpperCase("tr")}${honorific.slice(1)}, ${text.charAt(0).toLocaleLowerCase("tr")}${text.slice(1)}` : text;
}

export interface PostureDeps {
  camera: Pick<Camera, "onPosture">;
  store: Store;
  say(text: string): void;
  /** Jarvis konuşuyor ya da düşünüyor; araya girilmez. */
  busy(): boolean;
}

/** Ayar açık ve örnek alınmışken duruşu izler; kapalıyken vücut modeli hiç yüklenmez. */
export function followPosture({ camera, store, say, busy }: PostureDeps): void {
  const watch = new PostureWatch();
  let own: Upright | null = null;
  let off: (() => void) | undefined;
  let turn = 0;
  const update = () => {
    const { settings, spor } = store.state;
    const next = settings.postureWatch ? spor.upright : null;
    if (JSON.stringify(next) === JSON.stringify(own)) return;
    own = next;
    watch.reset();
    off?.();
    off = own ? camera.onPosture((p) => own && watch.see(p, own, performance.now(), busy()) && say(nudge(turn++, store.state.settings.honorific))) : undefined;
  };
  store.onChange(update);
  update();
}
