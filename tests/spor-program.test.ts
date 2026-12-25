import { describe, expect, it, vi } from "vitest";
import { BodyTrack } from "../src/camera/stage";
import type { Posture } from "../src/camera/posture";
import { initialState, reviveState, Store } from "../src/core/store";
import { followPosture, nudge, PostureWatch, slouched, uprightOf } from "../src/spor/durus";
import { jointsOf, POSES } from "../src/spor/figure";
import { cleanSpor, dayKey, defaultSpor, tasksOf, week, withSet, Workout, type Task } from "../src/spor/program";
import { Spor } from "../src/spor/spor";
import { ASPECT, seen } from "./person";

const FRIDAY = new Date(2026, 11, 25, 18);
const storage = () => {
  const map = new Map<string, string>();
  return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) };
};

describe("spor programı", () => {
  it("günün hareketlerini verir; yarım kalan spor kaldığı setten sürer", () => {
    let spor = defaultSpor();
    spor.plan.forEach((p) => (p.days = p.id === "curl" || p.id === "plank" ? [5] : [1]));
    expect(tasksOf(spor, FRIDAY).map((t) => [t.id, t.sets, t.done])).toEqual([["curl", 2, 0], ["plank", 2, 0]]);
    spor = withSet(withSet(spor, FRIDAY, "curl", 10, 8), FRIDAY, "curl", 9, 9);
    expect(spor.log).toEqual([{ day: "2026-12-25", id: "curl", sets: 2, reps: 19, clean: 17 }]);
    expect(tasksOf(spor, FRIDAY).map((t) => t.done)).toEqual([2, 0]);
    expect(tasksOf(spor, new Date(2027, 0, 1)).map((t) => t.done)).toEqual([0, 0]);
  });

  it("haftayı pazartesiden sayar; geçmiş günün planı boş kutu olmaz", () => {
    let spor = defaultSpor();
    spor.plan.forEach((p) => (p.days = p.id === "squat" ? [1, 5, 0] : []));
    spor = withSet(withSet(spor, new Date(2026, 11, 22), "curl", 10, 10), new Date(2026, 11, 16), "curl", 10, 10);
    const days = week(spor, FRIDAY);
    expect(days.map((d) => d.date.getDate())).toEqual([21, 22, 23, 24, 25, 26, 27]);
    expect(days.map((d) => [d.sets, d.left])).toEqual([[0, 0], [1, 0], [0, 0], [0, 0], [0, 2], [0, 0], [0, 2]]);
    expect(week(spor, FRIDAY, 1).reduce((sum, d) => sum + d.sets, 0)).toBe(1);
    // Pazar, haftanın son günüdür.
    expect(dayKey(week(spor, new Date(2026, 11, 27))[0]!.date)).toBe("2026-12-21");
  });

  it("bozuk kaydı düzeltir, bilinmeyen hareketi almaz", () => {
    expect(cleanSpor(null)).toEqual(defaultSpor());
    const spor = cleanSpor({ plan: [{ id: "curl", sets: 99, amount: -3, days: [1, 1, 9, "x"] }, { id: "uçmak", sets: 1 }], rest: "çok", log: [{ day: "dün", id: "curl" }, { day: "2026-12-25", id: "uçmak" }, { day: "2026-12-25", id: "curl", sets: 2, reps: NaN }], upright: { neck: "x" } });
    expect(spor.plan).toHaveLength(6);
    expect(spor.plan[0]).toEqual({ id: "curl", sets: 10, amount: 1, days: [1] });
    expect(spor.plan[1]!.days).toEqual([]);
    expect([spor.rest, spor.upright]).toEqual([45, null]);
    expect(spor.log).toEqual([{ day: "2026-12-25", id: "curl", sets: 2, reps: 0, clean: 0 }]);
  });

  it("kayıtta kalır; eski yedek yapılanları silmez, dik oturuş örneği başka bilgisayara taşınmaz", () => {
    const store = new Store("desktop", storage());
    const own = { neck: 0.7, width: 0.4, head: 0.3 };
    store.setSpor({ ...withSet(defaultSpor(), FRIDAY, "squat", 10, 10), upright: own });
    expect(reviveState(JSON.parse(JSON.stringify(store.state)), "desktop").spor).toEqual(store.state.spor);
    expect(initialState("desktop").settings.postureWatch).toBe(false);
    const backup = JSON.parse(store.exportJson());
    store.importJson(JSON.stringify({ ...backup, spor: undefined }));
    expect(store.state.spor.log).toHaveLength(1);
    store.importJson(JSON.stringify({ ...backup, spor: { ...backup.spor, rest: 90, upright: { neck: 9, width: 9, head: 9 } } }));
    expect([store.state.spor.rest, store.state.spor.upright]).toEqual([90, own]);
  });
});

describe("seansın akışı", () => {
  /** Modelin kendisi yapar: her `see` 40 ms sürer. */
  function train(tasks: Task[], rest = 20) {
    const set = vi.fn();
    const workout = new Workout(tasks, rest, { set });
    const track = new BodyTrack();
    let now = 0;
    let from = 0;
    const run = (ms: number) => {
      for (const end = now + ms; now < end; now += 40) {
        const { stage, task } = workout;
        const n = (now - from - 1200) / 3000;
        const t = stage !== "work" || workout.paused || n < 0 ? 0 : Math.sin((n % 1) * Math.PI) ** 2;
        const yaw = task.id === "plank" ? 90 : 0;
        workout.see(track.update(seen(jointsOf(POSES[task.id](t)), { yaw }), now, ASPECT), now, ASPECT);
        workout.tick(now);
        if (workout.stage !== stage) from = now;
      }
    };
    return { workout, set, run, restart: () => (from = now) };
  }
  const task = (id: Task["id"], sets: number, amount: number, done = 0): Task => ({ id, sets, amount, done });

  it("seti sayar, dinlendirir, sıradakine geçer, sonunda biter", () => {
    const { workout, set, run } = train([task("curl", 2, 2), task("raise", 1, 2)]);
    run(8000);
    expect([workout.stage, workout.task.id, workout.task.done]).toEqual(["rest", "curl", 1]);
    expect(set).toHaveBeenLastCalledWith("curl", 2, 2);
    run(22_000);
    expect(workout.stage).toBe("work");
    run(7000);
    expect([workout.stage, workout.task.id]).toEqual(["rest", "raise"]);
    workout.next();
    run(100);
    run(9000);
    expect([workout.stage, workout.total]).toEqual(["done", { sets: 3, reps: 6, clean: 6, judged: true }]);
    expect(workout.tip).toBe("");
  });

  it("ara verilince sayılanlar ve dinlenmenin kalanı durur", () => {
    const { workout, run, restart } = train([task("curl", 2, 3)]);
    run(5000);
    expect(workout.count).toBe(1);
    workout.pause(true);
    run(60_000);
    expect([workout.stage, workout.verdict?.reps]).toEqual(["work", 1]);
    workout.pause(false);
    restart();
    run(9000);
    expect(workout.stage).toBe("rest");
    const { left } = workout;
    workout.pause(true);
    run(60_000);
    expect(workout.left).toBe(left);
    workout.pause(false);
    run(left + 100);
    expect(workout.stage).toBe("work");
  });

  it("plankta saniye sayar; bugün yapılmış setlerden sonrasından başlar", () => {
    const { workout, run, set } = train([task("curl", 2, 10, 2), task("plank", 1, 5)]);
    expect(workout.task.id).toBe("plank");
    run(7000);
    expect(workout.stage).toBe("done");
    expect(set).toHaveBeenCalledWith("plank", 5, 5);
  });

  it("kamera yokken kullanıcı bitirir; hiç yapılmayan set yazılmaz", () => {
    const { workout, set } = train([task("curl", 3, 10)]);
    workout.finish(10);
    expect([set.mock.calls, workout.total.judged]).toEqual([[["curl", 10, 0]], false]);
    workout.next();
    workout.finish();
    expect(set).toHaveBeenCalledTimes(1);
    expect(workout.task.done).toBe(2);
  });
});

describe("duruş uyarısı", () => {
  const sitting = (bent: number, shift = 0): Posture => ({
    at: 0, head: { x: 0.5, y: 0.35 + bent * 0.1 + shift }, leftShoulder: { x: 0.3, y: 0.6 + shift }, rightShoulder: { x: 0.7, y: 0.6 + shift }, width: 0.4, neck: (0.25 - bent * 0.1) / 0.4, tilt: 0, confidence: 0.9,
  });
  const own = uprightOf(sitting(0));
  const MIN = 60_000;
  /** 10 saniyede bir bakar; uyarı gelen dakikaları döndürür. */
  const sit = (watch: PostureWatch, from: number, minutes: number, bent: (minute: number) => number | null, quiet = false) => {
    const told: number[] = [];
    for (let ms = from; ms < from + minutes * MIN; ms += 10_000) {
      const b = bent((ms - from) / MIN);
      if (watch.see(b === null ? null : sitting(b), own, ms, quiet)) told.push(Math.round((ms - from) / MIN));
    }
    return told;
  };

  it("kamburu ve koltukta kaymayı tanır, küçük kıpırdanmayı saymaz", () => {
    expect([slouched(sitting(0), own), slouched(sitting(0.25), own), slouched(sitting(0.6), own)]).toEqual([false, false, true]);
    expect(slouched(sitting(0, 0.14), own)).toBe(true);
    // Geriye çekilenin başı da alçalmış görünür; o sayılmaz.
    expect(slouched({ ...sitting(0, 0.14), width: 0.3 }, own)).toBe(false);
  });
  it("5 dakika kambur oturunca bir kez uyarır, en çok yarım saatte bir", () => {
    expect(sit(new PostureWatch(), 0, 60, () => 1)).toEqual([5, 35]);
  });
  it("kısa eğilmeleri saymaz, dik oturmak birikeni siler", () => {
    expect(sit(new PostureWatch(), 0, 60, (m) => (m % 5 < 1.5 ? 1 : 0))).toEqual([]);
    expect(sit(new PostureWatch(), 0, 20, (m) => (m < 4 || m > 7 ? 1 : 0))).toEqual([12]);
  });
  it("kişi yokken süre işlemez; oyun gibi uzun aradan sonra baştan başlar", () => {
    expect(sit(new PostureWatch(), 0, 12, (m) => (m < 4 ? 1 : null))).toEqual([]);
    const watch = new PostureWatch();
    sit(watch, 0, 4, () => 1);
    expect(sit(watch, 20 * MIN, 6, () => 1)).toEqual([5]);
  });
  it("Jarvis konuşurken söze girmez, sonraki bakışta söyler", () => {
    const watch = new PostureWatch();
    expect(sit(watch, 0, 6, () => 1, true)).toEqual([]);
    expect(watch.see(sitting(1), own, 6 * MIN)).toBe(true);
  });
  it("ayar kapalıyken ya da örnek yokken kamerayı hiç meşgul etmez", () => {
    const store = new Store("desktop", storage());
    const stop = vi.fn();
    const onPosture = vi.fn((_: (p: Posture | null) => void) => stop);
    const say = vi.fn();
    followPosture({ camera: { onPosture }, store, say, busy: () => false });
    store.patchSettings({ postureWatch: true });
    expect(onPosture).not.toHaveBeenCalled();
    store.setSpor({ ...store.state.spor, upright: own });
    store.save();
    expect(onPosture).toHaveBeenCalledTimes(1);
    vi.useFakeTimers();
    for (let i = 0; i < 40; i++) {
      onPosture.mock.calls[0]![0](sitting(1));
      vi.advanceTimersByTime(10_000);
    }
    vi.useRealTimers();
    expect(say.mock.calls).toEqual([[nudge(0, "efendim")]]);
    store.patchSettings({ postureWatch: false });
    expect(stop).toHaveBeenCalledTimes(1);
  });
  it("kibarca ve hitapla söyler, aynı sözü yinelemez", () => {
    expect(nudge(0, "efendim")).toBe("Efendim, bir süredir öne eğik oturuyorsunuz. Sırtınızı dikleştirmek ister misiniz?");
    expect(nudge(1, "")).toMatch(/^Omuzlarınız/);
  });
});

describe("spor sesleri", () => {
  /** Ekran kurulmadan yalnızca sesin ne zaman çalacağı */
  function listen(id: "curl" | "plank", amount: number) {
    const heard: string[] = [];
    const screen = Object.assign(Object.create(Spor.prototype), { told: -1, deps: { sound: (what: string, at?: number) => heard.push(at === undefined ? what : `${what} ${at}`) } });
    let now = 1000;
    const clock = vi.spyOn(performance, "now").mockImplementation(() => now);
    return { heard, done: () => clock.mockRestore(), see: (ms: number, v: object, count = 0) => ((now += ms), screen.signal({ state: "ready", reps: 0, ...v }, { task: { id, amount }, count })) };
  }
  it("yerini alınca bir kez, ayrılıp dönünce yeniden haber verir; kıpırdanma saymaz", () => {
    const x = listen("curl", 10);
    x.see(0, {}), x.see(300, { state: "away" }), x.see(100, {}), x.see(400, {});
    expect(x.heard).toEqual([]);
    x.see(400, {}), x.see(2000, { state: "work" });
    expect(x.heard).toEqual(["ready"]);
    x.see(100, { state: "away" }), x.see(100, {}), x.see(800, {});
    expect(x.heard).toEqual(["ready", "ready"]);
    x.done();
  });
  it("tekrar set boyunca yükselir, yarım tekrar ayrı duyulur", () => {
    const x = listen("curl", 10);
    x.see(0, { state: "work", event: "rep", reps: 1 }), x.see(100, { state: "work", event: "half", reps: 1 }), x.see(100, { state: "work", event: "rep", reps: 2 });
    expect(x.heard).toEqual(["rep 0.1", "half 0.1", "rep 0.2"]);
    x.done();
  });
  it("plankın son üç saniyesini birer kez sayar", () => {
    const x = listen("plank", 30);
    for (const count of [5, 26, 27, 27, 28, 29, 29]) x.see(10, { state: "work" }, count);
    expect(x.heard).toEqual(["tick", "tick", "tick"]);
    x.done();
  });
});
