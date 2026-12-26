import { describe, expect, it } from "vitest";
import { BodyTrack } from "../src/camera/stage";
import { Coach, type Verdict } from "../src/spor/coach";
import { dressOf } from "../src/spor/dress";
import { EXERCISES, EXERCISE_IDS } from "../src/spor/exercises";
import type { ExerciseId, Joints, V } from "../src/spor/figure";
import { solve } from "../src/spor/human";
import { cycle, pose } from "../src/spor/moves";
import { Trainer, type Cue } from "../src/spor/trainer";
import { ASPECT, seen } from "./person";

const DT = 1 / 50;
const cue = (id: ExerciseId, more: Partial<Cue> = {}): Cue => ({ id, stage: "work", lead: null, yaw: 0, ...more });
/** `secs` saniye yaşatır; her adımdan sonra `each` çağrılır. */
const live = (trainer: Trainer, secs: number, at: Cue | ((t: number) => Cue), each?: () => void) => {
  for (let t = 0; t < secs; t += DT) {
    trainer.step(DT, typeof at === "function" ? at(t) : at);
    each?.();
  }
};

/** Modeli antrenör izler: gösterdiği hareketi kullanıcıdan istediği gibi yapmalı. */
function judged(id: ExerciseId, yaw: number, tired: number): Verdict & { seen: Set<string> } {
  // Hep aynı titreme gelsin
  let n = 7;
  const random = () => ((n = (n * 16807) % 2147483647) / 2147483647) * 2 - 1;
  const noise = () => (random() + random() + random()) / 1.7;
  const trainer = new Trainer();
  trainer.appear();
  const coach = new Coach(id);
  const track = new BodyTrack();
  const faults = new Set<string>();
  const at = cue(id, { yaw: yaw * 0.89 });
  // Doğar, selamlar, yerini alır.
  live(trainer, 7, at);
  // Üç tekrar ve arkasından bir soluk
  let last!: Verdict;
  for (let ms = 7000, step = 0; ms < 7000 + (id === "plank" ? 14_000 : (3 * cycle(id) + 1.8) * 1000); ms += DT * 1000, step++) {
    trainer.tired = tired;
    trainer.step(DT, at);
    if (step % 2) continue;
    last = coach.update(track.update(seen(trainer.joints!, { yaw, noise }), ms, ASPECT), ms, ASPECT);
    for (const f of last.faults) faults.add(f.id);
  }
  return { ...last, seen: faults };
}

describe("spor modeli", () => {
  for (const id of EXERCISE_IDS) {
    const e = EXERCISES[id];
    for (const yaw of e.anyView ? [0, 90, -90] : e.view === "side" ? [90, -90] : [0]) {
      it(`${e.name}, ${yaw ? (yaw > 0 ? "sağa dönük" : "sola dönük") : "önden"}: antrenör hiç yanlış görmez`, () => {
        for (const tired of [0, 1]) {
          const v = judged(id, yaw, tired);
          expect([...v.seen], `yorgunluk ${tired}`).toEqual([]);
          if (id === "plank") expect(v.held).toBeGreaterThan(9000);
          // İlk tekrar sayma başlarken geçmiş olabilir.
          else expect([v.reps >= 2, v.clean]).toEqual([true, v.reps]);
        }
      });
    }
  }

  it("kullanıcıyla birlikte iner", () => {
    const trainer = new Trainer();
    trainer.appear();
    live(trainer, 6, cue("squat", { lead: 0 }));
    live(trainer, 1.5, cue("squat", { lead: 0.6 }));
    const hips = (trainer.joints!.hips[0][1] + trainer.joints!.hips[1][1]) / 2;
    const want = solve(pose("squat", 0.6));
    expect(hips).toBeCloseTo((want.hips[0][1] + want.hips[1][1]) / 2, 1);
  });

  it("hiçbir geçişte sıçramaz", () => {
    const trainer = new Trainer();
    trainer.appear();
    const spots = (j: Joints): V[] => [j.head, ...j.wrists, ...j.hips, ...j.knees, ...j.ankles];
    let before: V[] | undefined;
    let fastest = 0;
    const watch = () => {
      const now = spots(trainer.joints!);
      if (before) fastest = Math.max(fastest, ...now.map((p, i) => Math.hypot(p[0] - before![i]![0], p[1] - before![i]![1], p[2] - before![i]![2]) / DT));
      before = now;
    };
    live(trainer, 7, cue("squat"), watch);
    live(trainer, 5, (t) => cue("squat", { lead: Math.sin(t) ** 2 }), watch);
    live(trainer, 9, cue("pushup", { stage: "rest" }), watch);
    live(trainer, 6, cue("pushup"), watch);
    live(trainer, 1, cue("pushup", { stage: "paused" }), watch);
    live(trainer, 4, cue("curl", { stage: "rest" }), watch);
    live(trainer, 5, cue("curl"), watch);
    trainer.vanish();
    live(trainer, 1, cue("curl", { stage: "rest" }), watch);
    // Sevinirken elin hızı ~5 m/sn; sıçrama bunun çok üstündedir.
    expect(fastest).toBeLessThan(8);
  });

  it("ışığı doğunca bir kez göze döner, vedalaşınca bir kez daha; sonra çizilecek bir şey kalmaz", () => {
    const trainer = new Trainer();
    const lights: string[] = [];
    trainer.onlight = (kind) => lights.push(kind);
    expect(trainer.gone).toBe(true);
    trainer.appear();
    live(trainer, 3, cue("squat"));
    expect(lights).toEqual(["home"]);
    trainer.vanish();
    live(trainer, 8, cue("squat", { stage: "rest" }));
    expect([lights, trainer.gone]).toEqual([["home", "farewell"], true]);
  });

  it("dinlenirken verilen aradan dönünce yeniden sevinmez; set ortasında bitirince sevinir", () => {
    const gestures = (trainer: Trainer, secs: number, stage: Cue["stage"]) => {
      const seen = new Set<string>();
      live(trainer, secs, cue("squat", { stage }), () => seen.add((trainer as unknown as { gesture: string }).gesture));
      return seen;
    };
    const start = () => {
      const trainer = new Trainer();
      trainer.appear();
      live(trainer, 7, cue("squat"));
      return trainer;
    };
    const resting = start();
    expect(gestures(resting, 4.5, "rest")).toContain("joy");
    gestures(resting, 1, "paused");
    const after = gestures(resting, 3, "rest");
    expect(after).not.toContain("joy");
    const working = start();
    gestures(working, 1, "paused");
    expect(gestures(working, 3, "rest")).toContain("joy");
  });
  it("hedef halkası tam antrenörün saydığı derinlikte dolar", () => {
    for (const [deepest, full] of [[0.74, false], [0.83, true], [1, true]] as const) {
      const trainer = new Trainer();
      trainer.appear();
      live(trainer, 7, cue("squat"));
      const look = trainer as unknown as { won: number; mark: number };
      let [filled, reached] = [false, 0];
      live(trainer, 6, (t) => cue("squat", { lead: Math.sin((t / 3) * Math.PI) ** 2 * deepest }), () => {
        filled ||= look.won >= 0;
        reached = Math.max(reached, look.mark);
      });
      expect([deepest, filled, reached > 0.97]).toEqual([deepest, full, full]);
      expect(look.won).toBe(-1);
    }
  });

  it("az harekette doğmaz, durur; vedası beklenmez", () => {
    const trainer = new Trainer({ calm: true });
    const lights: string[] = [];
    trainer.onlight = (kind) => lights.push(kind);
    trainer.appear();
    trainer.step(DT, cue("raise"));
    expect(trainer.gone).toBe(false);
    trainer.vanish();
    expect([trainer.gone, lights]).toEqual([true, []]);
  });
});

describe("modelin giysisi görünüşün rengindedir", () => {
  const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
  const light = (hex: string) => rgb(hex).reduce((a, b) => a + b);

  it("açık, asıl ve gölge sırayla koyulaşır, tişört rengini korur", () => {
    for (const arc of ["#6fd8f7", "#ff5a4a", "#5fe0a0", "#ffb84d"]) {
      const d = dressOf(arc);
      for (const tone of [d.shirt, d.sleeve, d.shorts, d.shoe, d.plate, d.steel]) expect(light(tone[0]) > light(tone[1]) && light(tone[1]) > light(tone[2]), `${arc} ${tone}`).toBe(true);
      const [most, shirt] = [rgb(arc), rgb(d.shirt[1])];
      expect(shirt.indexOf(Math.max(...shirt))).toBe(most.indexOf(Math.max(...most)));
    }
  });
  it("Ultron'un kırmızısında iplikler yanlışın kırmızısına benzemez", () => {
    const [r, g, b] = rgb(dressOf("#ff5a4a").line);
    expect(r - Math.min(g, b)).toBeLessThan(80);
  });
});
