/**
 * Antrenör: kameradan gelen bedeni izler, tekrarı sayar, yanlışı bulur. Çizimle ve sesle işi yoktur; ekran (`spor.ts`)
 * `update` ne döndürürse onu gösterir. Emin olmadığı yere yanlış demez: görünmeyen yer renksiz kalır.
 */
import type { Body, BodyPart } from "../camera/stage";
import { EXERCISES, Reading, type Check, type Exercise, type Push, type Rest, type Segment, type View } from "./exercises";
import type { ExerciseId } from "./figure";
import { t, translated } from "../i18n";

export interface Fault {
  id: string;
  text: string;
  limbs: Segment[];
  push?: Push | null;
}
export interface Verdict {
  /** away: yerini alması bekleniyor (`hint` ne yapacağını söyler) · ready: başlayabilir · work: hareketin içinde */
  state: "away" | "ready" | "work";
  /** Kameraya göre yerini düzeltmesi için yön */
  hint: string;
  /** Hareketin neresinde (0-1); model bunu izler */
  progress: number;
  reps: number;
  /** Hatasız yapılanlar */
  clean: number;
  /** Doğru duruşta geçen süre (ms); plank için */
  held: number;
  /** Şu an yanlış olan her yer; ilki en önemlisidir ve yalnızca o söylenir. */
  faults: Fault[];
  /** Kararına güvenilen kemikler (yeşil çizilebilir) */
  sure: (s: Segment) => boolean;
  view: View;
  facing: 1 | -1;
  /** Bu karede olan */
  event?: "rep" | "half";
}

/** Yanlış bu kadar sürmeden gösterilmez: tek karelik titreme kimseyi yanıltmasın. */
const HOLD_MS = 260;
/** Kırmızı en az bu kadar kalır, titremesin; düzelen yer hemen yeşile döner. */
const SHOW_MS = 500;
/** Tekrar bitince söylenen (yarım, hızlı) bu kadar durur. */
const AFTER_MS = 2600;
/** Yanlış bu değerin altına inince düzelmiş sayılır (1: yanlış). */
const FIXED = 0.75;
/** Gereken yer bu kadar süre görünmezse sayma durur, yön verilir. */
const BLIND_MS = 700;
/** Yerini alan kişi bu kadar durunca başlanır. */
const SETTLE_MS = 700;
/** Yerinde duran, omuzları gövdesinin bu kadarından çok kaymayandır; yürürken başlanmaz. */
const STEP = 0.3;
/**
 * Baş kadrajın kenarındayken model kişiyi bırakıp duvarda küçük, ters bir beden görebiliyor. Beden bir anda bu oranın
 * altına inmez, tersinin üstüne çıkmaz; öyle kareye bakılmaz.
 */
const SHRINK = 0.68;
/** Bu kadar süren hayalette son görülen durur, tekrar bozulmaz. */
const GHOST_MS = 1800;
/** Bundan uzun süren gerçekten yaklaşmış ya da uzaklaşmıştır. */
const ADOPT_MS = 2500;
/** Tekrarın içinde bundan uzun süre görülmediyse yapılışına yarım denmez. */
const GAP_MS = 300;
/** Yer önerisi bu kadar sürmeden değişmez, yanıp sönmez. */
const TIP_MS = 1200;
/** Burnu bundan yukarıda olanın başı kadrajdan taşıyordur. */
const HEAD_TOP = 0.05;
const START = 0.2;
/** Tekrar buraya kadar yapılınca tam sayılır. */
export const FULL = 0.8;
/** Bundan azı kıpırdanmadır, yarım tekrar değil. */
const HALF = 0.4;
const HALF_MS = 600;
/** Bundan kısa süren tekrar hızlıdır: tamamı ve dönüşü (ms) */
const FAST_MS = 1300;
const FAST_BACK_MS = 500;
/** Ölçüler bu hızla yumuşatılır. */
const SMOOTH_MS = 70;
/** Plankta kısa bozulma süreyi durdurmaz. */
const GRACE_MS = 600;
/** Omuz arası / gövde: üstü karşıdan, altı yandan; arasında eski yön geçerli kalır. */
const FRONT = 0.46;
const SIDE = 0.34;
/** Gövdesi bundan çok yatık olan yerdedir (derece). */
const PRONE = 50;

const FAST: Omit<Fault, "limbs"> = translated({ id: "fast", text: "Daha yavaş yapın" });

export class Coach {
  readonly exercise: Exercise;
  private view: View;
  private facing: 1 | -1 = 1;
  /** Baktığı yönün oyları; arada bir ters okunan burun modeli çevirmesin. */
  private vote = 0;
  private at?: number;
  private settledAt?: number | undefined;
  private blindAt?: number | undefined;
  private started = false;
  private hint = "";
  private stood?: { x: number; y: number } | undefined;
  /** Bedenin ekrandaki alışılmış boyu */
  private size?: number | undefined;
  private oddAt?: number | undefined;
  private tip = { text: "", at: -Infinity };
  private rest: Rest = { lean: 0, tilt: 0 };
  private p = 0;
  private reps = 0;
  private clean = 0;
  private held = 0;
  private badAt?: number | undefined;
  /** Süren tekrar: `low` dönüşte inilen en düşük yer */
  private rep?: { at: number; peak: number; topAt: number; full: boolean; low: number; flawed: boolean; gap: boolean } | undefined;
  private watch = new Map<string, { value: number; since?: number | undefined; on: boolean; at: number }>();
  private after?: { fault: Fault; until: number } | undefined;
  private last: Verdict;

  constructor(id: ExerciseId) {
    this.exercise = EXERCISES[id];
    this.view = this.exercise.view;
    this.last = this.verdict("away", [], () => false);
  }

  /** `body` boşsa kimse görünmüyordur. */
  update(body: Body | undefined, at: number, aspect: number): Verdict {
    const passed = Math.min(200, at - (this.at ?? at));
    this.at = at;
    if (!body || body.lost) return this.blind(at, t("Sizi göremiyorum. Kameranın karşısına geçin."), !body);
    if (this.ghost(new Reading(body, aspect), at, passed)) return this.blind(at, t("Sizi göremiyorum. Kameranın karşısına geçin."), false);
    const r = this.read(body, aspect);
    const hint = this.place(r);
    if (hint) return this.blind(at, hint, false, r);
    if (this.rep && this.blindAt !== undefined && at - this.blindAt > GAP_MS) this.rep.gap = true;
    this.blindAt = undefined;
    this.hint = "";

    const { exercise, view } = this;
    const raw = exercise.progress(r, view);
    this.p += (raw - this.p) * (1 - Math.exp(-passed / SMOOTH_MS));
    if (!this.started) {
      // Kollar havadayken ya da yürürken başlanmaz: önce başlangıç duruşu.
      const still = this.stands(r) && (exercise.unit === "second" || this.p < START + 0.05);
      this.settledAt = still ? (this.settledAt ?? at) : undefined;
      this.learn(r, 1);
      if (this.settledAt === undefined || at - this.settledAt < SETTLE_MS) {
        return (this.last = this.verdict("away", [], this.trust(r), { hint: `${exercise.start}.` }));
      }
      this.started = true;
    }
    if (this.p < START && !this.rep) this.learn(r, 1 - Math.exp(-passed / 1500));

    const event = exercise.unit === "rep" ? this.count(at) : undefined;
    const faults = this.judge(r, at, passed);
    if (faults.length && this.rep) this.rep.flawed = true;
    if (exercise.unit === "second") this.hold(faults.length > 0, at, passed);
    if (this.after && at < this.after.until && !faults.some((f) => f.id === this.after!.fault.id)) faults.push(this.after.fault);
    const extra = { ...(event && { event }), hint: this.rep || this.p >= START ? "" : this.suggest(r, at) };
    return (this.last = this.verdict(this.rep || exercise.unit === "second" ? "work" : "ready", faults, this.trust(r), extra));
  }

  /** Ara verildi: süren tekrar düşer, sayılanlar kalır. Dönünce yeniden yerini alması beklenir. */
  pause(): void {
    this.rep = this.settledAt = this.after = this.stood = undefined;
    this.tip = { text: "", at: -Infinity };
    this.started = false;
    this.watch.clear();
  }

  private read(body: Body, aspect: number): Reading {
    const first = new Reading(body, aspect);
    const { breadth } = first;
    if (Math.abs(breadth) > FRONT) this.view = "front";
    else if (Math.abs(breadth) < SIDE) this.view = "side";
    // Yerde başın kalçaya göre yeri, ayakta burnun kulağa göre yeri baktığı yönü söyler.
    const lying = Math.abs(first.at("leftShoulder").x - first.at("leftHip").x) > Math.abs(first.at("leftShoulder").y - first.at("leftHip").y);
    const ears = (first.at("leftEar").x + first.at("rightEar").x) / 2;
    const ahead = (lying ? first.at("leftShoulder").x - first.at("leftHip").x : (first.at("nose").x - ears) * 3) / first.trunk;
    // Tekrarın ortasında yön değişmez.
    if (!this.rep) this.vote = Math.max(-1, Math.min(1, this.vote * 0.8 + Math.max(-1, Math.min(1, ahead * 4)) * 0.4));
    if (Math.abs(this.vote) > 0.3) this.facing = this.vote > 0 ? 1 : -1;
    return this.facing === 1 ? first : new Reading(body, aspect, this.facing);
  }

  /** Başlamadan önce düzeltilecek şey; her şey yerindeyse boş */
  private place(r: Reading): string {
    const { exercise } = this;
    const { x, y } = { x: (r.at("leftShoulder").x + r.at("rightShoulder").x) / 2, y: (r.at("leftShoulder").y + r.at("rightShoulder").y) / 2 };
    if (r.trunk < 0.1) return t("Biraz yaklaşın.");
    const lean = Math.abs(r.lean);
    // Yerde ve ayakta olmak, sayım başlamadan ayırt edilir; squatta öne eğilen yere yatmış sayılmaz.
    if (exercise.floor && lean < PRONE) return `${exercise.start}.`;
    if (!exercise.floor && lean > PRONE + 25) return t("Ayağa kalkın.");
    if (!exercise.floor && this.view === "front" && r.breadth < 0) return t("Yüzünüzü kameraya dönün.");
    if (!exercise.anyView && this.view !== exercise.view) return exercise.view === "side" ? t("Yan dönün.") : t("Yüzünüzü kameraya dönün.");
    const missing = exercise.needs(r, this.view).filter((p) => !r.sure(p));
    if (!missing.length) return "";
    const { points } = r.body;
    const aspect = r.at("nose").x / (points[0]!.x || 1e-6);
    if (missing.some((p) => /Ankle|Knee|Hip/.test(p)) || y < 0.12) return t("Biraz geri çekilin.");
    if (x < aspect * 0.25) return t("Biraz sağa gelin.");
    if (x > aspect * 0.75) return t("Biraz sola gelin.");
    return missing.some((p) => /Wrist|Elbow/.test(p)) ? t("Biraz geri çekilin, kollarınızı göreyim.") : t("Biraz geri çekilin.");
  }

  /** Görmediği sürece hiçbir şeye yanlış demez; kısa kesinti tekrarı bozmaz. */
  private blind(at: number, hint: string, gone: boolean, r?: Reading): Verdict {
    this.blindAt ??= at;
    if (this.started && !gone && at - this.blindAt < (this.oddAt === undefined ? BLIND_MS : GHOST_MS)) return (this.last = { ...this.last, event: undefined } as Verdict);
    // Yerini alırken tek tük kaçan kare beklemeyi baştan başlatmaz; yoksa ilk tekrar sayılmadan geçer.
    if (!this.started && !gone && this.settledAt !== undefined && at - this.blindAt < GAP_MS) return (this.last = { ...this.last, event: undefined } as Verdict);
    this.pause();
    if (gone) this.size = this.oddAt = undefined;
    this.p = 0;
    this.hint = hint;
    return (this.last = this.verdict("away", [], r ? this.trust(r) : () => false));
  }

  /** Beden bir anda küçüldü ya da büyüdü: model kişiyi bırakıp başka bir şeyi beden sanmıştır. */
  private ghost(r: Reading, at: number, passed: number): boolean {
    const size = Math.hypot(1, r.breadth) * r.trunk;
    const change = size / (this.size ?? size);
    if (change > SHRINK && change < 1 / SHRINK) {
      this.oddAt = undefined;
      this.size = (this.size ?? size) + (size - (this.size ?? size)) * (1 - Math.exp(-passed / 400));
      return false;
    }
    this.oddAt ??= at;
    if (at - this.oddAt < ADOPT_MS) return true;
    this.oddAt = undefined;
    this.size = size;
    return false;
  }

  private stands(r: Reading): boolean {
    const [l, right] = [r.at("leftShoulder"), r.at("rightShoulder")];
    const spot = { x: (l.x + right.x) / 2, y: (l.y + right.y) / 2 };
    if (this.stood && Math.hypot(spot.x - this.stood.x, spot.y - this.stood.y) < STEP * r.trunk) return true;
    this.stood = spot;
    return false;
  }

  /** Saymayı engellemeyen, daha iyi görmek için öneri */
  private suggest(r: Reading, at: number): string {
    const { exercise, tip } = this;
    const wants = exercise.wants?.(r) ?? [];
    const text =
      wants.length && !r.sure(...wants) ? t("Biraz geri çekilin, bacaklarınızı da göreyim.")
      : !exercise.floor && r.at("nose").y < HEAD_TOP ? t("Biraz geri çekilin, başınız da görünsün.")
      : exercise.turn && this.view !== exercise.view ? exercise.turn
      : "";
    if (text === tip.text) tip.at = at;
    else if (at - tip.at >= TIP_MS) this.tip = { text, at };
    return this.tip.text;
  }

  private learn(r: Reading, k: number): void {
    this.rest = { lean: this.rest.lean + (r.lean - this.rest.lean) * k, tilt: this.rest.tilt + (r.tilt - this.rest.tilt) * k };
  }

  private count(at: number): Verdict["event"] | undefined {
    const { p, rep, exercise } = this;
    if (!rep) {
      if (p > START) this.rep = { at, peak: p, topAt: at, full: false, low: p, flawed: false, gap: false };
      return;
    }
    if (p > rep.peak) Object.assign(rep, { peak: p, topAt: at, low: p });
    rep.low = Math.min(rep.low, p);
    if (p >= FULL) rep.full = true;
    const half = (text: string) => {
      this.say({ id: text === exercise.back ? "back" : "short", text, limbs: [] }, at);
      return "half" as const;
    };
    // Tam indirmeden yeniden kaldırdı: önceki sayılmaz, yenisi buradan başlar.
    if (rep.full && rep.low < 0.5 && p > rep.low + 0.2) {
      this.rep = { at, peak: p, topAt: at, full: false, low: p, flawed: false, gap: false };
      return half(exercise.back ?? exercise.short);
    }
    if (p > START * 0.9) return;
    this.rep = undefined;
    // Üstü görülmeyen tekrarda kişiye inanılır.
    if (!rep.full && !(rep.gap && rep.peak >= HALF)) return rep.peak >= HALF && at - rep.at >= HALF_MS ? half(exercise.short) : undefined;
    this.reps++;
    const fast = !rep.gap && (at - rep.at < FAST_MS || at - rep.topAt < FAST_BACK_MS);
    if (fast) this.say({ ...FAST, limbs: [] }, at);
    if (!fast && !rep.flawed) this.clean++;
    return "rep";
  }

  private say(fault: Fault, at: number): void {
    this.after = { fault, until: at + AFTER_MS };
  }

  private hold(wrong: boolean, at: number, passed: number): void {
    this.badAt = wrong ? (this.badAt ?? at) : undefined;
    if (this.badAt === undefined || at - this.badAt < GRACE_MS) this.held += passed;
  }

  private judge(r: Reading, at: number, passed: number): Fault[] {
    const found: Fault[] = [];
    for (const check of this.exercise.checks) {
      if (!this.wrong(check, r, at, passed)) continue;
      found.push({ id: check.id, text: check.text, limbs: check.limbs(r), push: check.push?.(r) ?? null });
    }
    return found;
  }

  private wrong(check: Check, r: Reading, at: number, passed: number): boolean {
    const w = this.watch.get(check.id) ?? { value: 0, on: false, at: -Infinity };
    this.watch.set(check.id, w);
    const looks = (!check.view || check.view === this.view) && r.sure(...check.needs(r));
    if (!looks) {
      // Emin olunmayan yere yanlış denmez.
      Object.assign(w, { value: 0, since: undefined, on: false });
      return false;
    }
    const ripe = check.from === undefined || this.p >= check.from;
    w.value += ((ripe ? check.wrong(r, this.rest) : 0) - w.value) * (1 - Math.exp(-passed / SMOOTH_MS));
    if (w.value >= 1) {
      w.since ??= at;
      if (!w.on && at - w.since >= HOLD_MS) Object.assign(w, { on: true, at });
    } else {
      w.since = undefined;
      if (w.on && w.value < FIXED && at - w.at >= SHOW_MS) w.on = false;
    }
    return w.on;
  }

  private trust(r: Reading): (s: Segment) => boolean {
    const far = this.view === "side" ? (r.near === "left" ? "right" : "left") : undefined;
    // Yandan duranın uzaktaki kolu ve bacağı tahmindir.
    return ([a, b]) => r.sure(a, b) && !(far && [a, b].every((p: BodyPart) => p.startsWith(far)) && !this.exercise.moving(r, this.view).some(([c, d]) => c === a && d === b));
  }

  private verdict(state: Verdict["state"], faults: Fault[], sure: Verdict["sure"], extra: Partial<Verdict> = {}): Verdict {
    return {
      state, hint: this.hint, faults, sure,
      progress: Math.max(0, Math.min(1, this.p)), reps: this.reps, clean: this.clean, held: this.held, view: this.view, facing: this.facing, ...extra,
    };
  }
}
