/**
 * Spor programı: hangi gün hangi hareket, kaç set, kaç tekrar; yapılanların sayıları ve seansın akışı.
 * Kayda yalnızca sayılar yazılır, görüntü ve beden ölçüsü yazılmaz.
 */
import type { Body } from "../camera/stage";
import { Coach, type Verdict } from "./coach";
import { cleanUpright, type Upright } from "./durus";
import { EXERCISES, EXERCISE_IDS } from "./exercises";
import type { ExerciseId } from "./figure";

export interface PlanItem {
  id: ExerciseId;
  sets: number;
  /** Tekrar, plankta saniye */
  amount: number;
  /** Haftanın günleri: 0 pazar */
  days: number[];
}
/** Bir günde bir hareketten yapılanların toplamı */
export interface Done {
  /** "2026-12-25" */
  day: string;
  id: ExerciseId;
  sets: number;
  reps: number;
  /** Hatasız yapılanlar */
  clean: number;
}
export interface SporState {
  plan: PlanItem[];
  /** Setler arasında dinlenme (saniye) */
  rest: number;
  log: Done[];
  /** Duruş uyarısı için kullanıcının dik oturuşu */
  upright: Upright | null;
}

export const LIMITS = { sets: [1, 10], reps: [1, 50], seconds: [5, 300], rest: [10, 300] } as const;
/** Yarım yılın kaydı yeter. */
const LOG_LIMIT = 700;

export const defaultSpor = (): SporState => ({
  plan: EXERCISE_IDS.map((id) => ({ id, sets: 2, amount: EXERCISES[id].amount, days: { curl: [1, 5], raise: [1, 5], squat: [1, 3, 5], plank: [1, 3, 5], pushup: [3], lunge: [3] }[id] })),
  rest: 45,
  log: [],
  upright: null,
});

const whole = (v: unknown, [min, max]: readonly [number, number], or: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : or);
export const amountLimits = (id: ExerciseId) => (EXERCISES[id].unit === "second" ? LIMITS.seconds : LIMITS.reps);

/** Diskten ya da yedekten gelen kaydı doğrular; bozuk kısım varsayılana döner. */
export function cleanSpor(raw: unknown): SporState {
  const base = defaultSpor();
  if (!raw || typeof raw !== "object") return base;
  const r = raw as Partial<SporState>;
  const known = (id: unknown): id is ExerciseId => EXERCISE_IDS.includes(id as ExerciseId);
  const count = (v: unknown) => whole(v, [0, 100_000], 0);
  return {
    // Listede her hareket bir kez durur; kaydı olmayan hiçbir gün seçilmemiş sayılır.
    plan: base.plan.map((item) => {
      const saved = Array.isArray(r.plan) ? r.plan.find((x) => x?.id === item.id) : item;
      return {
        id: item.id,
        sets: whole(saved?.sets, LIMITS.sets, item.sets),
        amount: whole(saved?.amount, amountLimits(item.id), item.amount),
        days: Array.isArray(saved?.days) ? [...new Set(saved.days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))] : [],
      };
    }),
    rest: whole(r.rest, LIMITS.rest, base.rest),
    log: Array.isArray(r.log)
      ? r.log.filter((x) => x && known(x.id) && /^\d{4}-\d{2}-\d{2}$/.test(x.day)).map((x) => ({ day: x.day, id: x.id, sets: count(x.sets), reps: count(x.reps), clean: count(x.clean) })).slice(-LOG_LIMIT)
      : [],
    upright: cleanUpright(r.upright),
  };
}

export const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export interface Task {
  id: ExerciseId;
  sets: number;
  amount: number;
  /** Bugün zaten yapılan setler */
  done: number;
}
/** O günün hareketleri; yarım kalan spor kaldığı setten sürsün diye yapılanlarla birlikte */
export function tasksOf(spor: SporState, date: Date): Task[] {
  const day = dayKey(date);
  return spor.plan.filter((p) => p.days.includes(date.getDay())).map(({ id, sets, amount }) => ({
    id, sets, amount, done: Math.min(sets, spor.log.find((x) => x.day === day && x.id === id)?.sets ?? 0),
  }));
}

/** Biten seti günün kaydına ekler. */
export function withSet(spor: SporState, date: Date, id: ExerciseId, reps: number, clean: number): SporState {
  const day = dayKey(date);
  const old = spor.log.find((x) => x.day === day && x.id === id);
  const next = { day, id, sets: (old?.sets ?? 0) + 1, reps: (old?.reps ?? 0) + reps, clean: (old?.clean ?? 0) + clean };
  return { ...spor, log: [...spor.log.filter((x) => x !== old), next].slice(-LOG_LIMIT) };
}

export interface DaySum {
  date: Date;
  /** Yapılan setler */
  sets: number;
  /** Bugün ve sonrası için programda kalan setler */
  left: number;
}
/** Haftanın yedi günü, pazartesiden; `back`: kaç hafta önce */
export function week(spor: SporState, today: Date, back = 0): DaySum[] {
  const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - ((today.getDay() + 6) % 7) - back * 7);
  const now = dayKey(today);
  return Array.from({ length: 7 }, (_, i) => {
    const date = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    const key = dayKey(date);
    const sets = spor.log.filter((x) => x.day === key).reduce((sum, x) => sum + x.sets, 0);
    return { date, sets, left: key < now ? 0 : tasksOf(spor, date).reduce((sum, t) => sum + t.sets - t.done, 0) };
  });
}

// ---- Seansın akışı ----

export interface WorkoutEvents {
  /** Set bitti; sayıları kayda yazılır. */
  set(id: ExerciseId, reps: number, clean: number): void;
}

/** Hareketleri sırayla yaptırır: set, dinlenme, sıradaki. Ara verilince olduğu yerde durur. */
export class Workout {
  stage: "work" | "rest" | "done" = "work";
  paused = false;
  coach!: Coach;
  verdict?: Verdict | undefined;
  /** Dinlenmenin kalanı (ms) */
  left = 0;
  /** Seansta biten setler ve tekrarlar */
  total = { sets: 0, reps: 0, clean: 0, judged: false };
  /** Hangi düzeltme kaç kez gerekti */
  private fixes = new Map<string, number>();
  private showing = new Set<string>();
  private index = 0;
  private at?: number | undefined;

  constructor(
    readonly tasks: Task[],
    private rest: number,
    private on: WorkoutEvents,
  ) {
    // Bugün hepsi bittiyse kullanıcı yeniden yapmak istiyordur.
    if (tasks.every((t) => t.done >= t.sets)) tasks.forEach((t) => (t.done = 0));
    this.index = tasks.findIndex((t) => t.done < t.sets);
    this.coach = new Coach(this.task.id);
  }

  /** Yapılan ya da dinlenirken sıradaki hareket */
  get task(): Task {
    return this.tasks[Math.min(this.index, this.tasks.length - 1)]!;
  }

  /** Setin sayılanı: tekrar ya da saniye */
  get count(): number {
    const { verdict, coach } = this;
    return coach.exercise.unit === "second" ? Math.floor((verdict?.held ?? 0) / 1000) : (verdict?.reps ?? 0);
  }

  see(body: Body | undefined, at: number, aspect: number): Verdict | undefined {
    if (this.stage !== "work" || this.paused) return undefined;
    this.verdict = this.coach.update(body, at, aspect);
    const now = new Set(this.verdict.faults.map((f) => f.text));
    for (const text of now) if (!this.showing.has(text)) this.fixes.set(text, (this.fixes.get(text) ?? 0) + 1);
    this.showing = now;
    if (this.count >= this.task.amount) this.finish();
    return this.verdict;
  }

  /** Dinlenmeyi sayar; saniyede birkaç kez çağrılır. */
  tick(at: number): void {
    const passed = at - (this.at ?? at);
    this.at = at;
    if (this.stage !== "rest" || this.paused) return;
    this.left -= passed;
    if (this.left <= 0) this.next();
  }

  pause(on: boolean): void {
    if (this.stage === "done") return;
    this.paused = on;
    if (on) this.coach.pause();
  }

  /** Seti bitirir. `count`: kamera yokken kullanıcının yaptığını söylediği tekrar; hiç tekrar yoksa set yazılmaz. */
  finish(count = this.count): void {
    if (this.stage !== "work") return;
    const { task, coach } = this;
    const reps = coach.exercise.unit === "second" ? count : Math.max(count, this.verdict?.reps ?? 0);
    const clean = coach.exercise.unit === "second" ? count : (this.verdict?.clean ?? 0);
    task.done++;
    if (reps > 0) {
      const { total, verdict } = this;
      // Kamera görmediyse hataları da bilinmez.
      this.total = { sets: total.sets + 1, reps: total.reps + reps, clean: total.clean + clean, judged: total.judged || !!verdict?.reps || !!verdict?.held };
      this.on.set(task.id, reps, clean);
    }
    if (task.done >= task.sets) this.index = this.tasks.findIndex((t) => t.done < t.sets);
    if (this.index < 0) {
      this.index = this.tasks.length - 1;
      this.stage = "done";
      return;
    }
    this.stage = "rest";
    this.left = this.rest * 1000;
    this.verdict = undefined;
    this.showing.clear();
    this.coach = new Coach(this.task.id);
  }

  /** Dinlenmeyi bitirir. */
  next(): void {
    if (this.stage === "rest") this.stage = "work";
  }

  /** En çok gereken düzeltme; seans temizse boş */
  get tip(): string {
    return [...this.fixes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
  }
}
