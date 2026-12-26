import { describe, expect, it } from "vitest";
import { BODY, BodyTrack } from "../src/camera/stage";
import { Coach, type Verdict } from "../src/spor/coach";
import { beside } from "../src/spor/draw";
import { EXERCISES, EXERCISE_IDS } from "../src/spor/exercises";
import { add, jointsOf, POSES, type ExerciseId, type Joints, type V } from "../src/spor/figure";
import { ASPECT, landmarks, seen, type View } from "./person";

interface Scene extends View {
  /** Bir tekrarın süresi (ms) */
  period?: number;
  /** Tekrarda ulaşılan en uç nokta ve dönülen en alçak yer */
  top?: number;
  bottom?: number;
  /** Eklemleri bozar; `t` hareketin neresinde olduğudur. */
  spoil?: (j: Joints, t: number) => Joints;
}

/** Önce 1,2 saniye başlangıç duruşunda bekler, sonra `reps` tekrar yapar, sonunda yine bekler. */
function perform(id: ExerciseId, reps: number, scene: Scene = {}): { last: Verdict; all: Verdict[]; faults: Set<string>; coach: Coach } {
  const coach = new Coach(id);
  const track = new BodyTrack();
  const { period = 3200, top = 1, bottom = 0 } = scene;
  const all: Verdict[] = [];
  for (let ms = 0; ms < 1200 + reps * period + 800; ms += 40) {
    const n = (ms - 1200) / period;
    const wave = n < 0 || n >= reps ? 0 : Math.sin((n % 1) * Math.PI) ** 2;
    const t = n < 0 || n >= reps ? 0 : Math.max(n > 0.5 && n < reps - 0.5 ? bottom : 0, wave * top);
    const pose = jointsOf(POSES[id](t));
    const body = track.update(seen(scene.spoil?.(pose, t) ?? pose, scene), ms, ASPECT);
    all.push(coach.update(body, ms, ASPECT));
  }
  return { last: all.at(-1)!, all, coach, faults: new Set(all.flatMap((v) => v.faults.map((f) => f.id))) };
}
const YAW = { front: 0, side: 90 } as const;

describe("insan modeli", () => {
  it("kemiklerin boyu hareket boyunca değişmez, hiçbir yer yerin altına girmez", () => {
    const far = (a: V, b: V) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    for (const id of EXERCISE_IDS) {
      for (let t = 0; t <= 1; t += 0.1) {
        const j = jointsOf(POSES[id](t));
        for (const i of [0, 1] as const) {
          expect(far(j.shoulders[i], j.elbows[i]), `${id} üst kol`).toBeCloseTo(0.29);
          expect(far(j.elbows[i], j.wrists[i]), `${id} ön kol`).toBeCloseTo(0.26);
          expect(far(j.hips[i], j.knees[i]), `${id} uyluk`).toBeCloseTo(0.43);
          expect(far(j.knees[i], j.ankles[i]), `${id} kaval`).toBeCloseTo(0.42);
        }
        expect(Math.min(...landmarks(j).map((p) => p[1])), `${id} yer`).toBeGreaterThan(-0.05);
      }
    }
  });
});

describe("antrenör: modelin yaptığı doğrudur", () => {
  for (const id of EXERCISE_IDS.filter((x) => EXERCISES[x].unit === "rep")) {
    const e = EXERCISES[id];
    for (const [view, yaw] of e.anyView ? ([["front", 0], ["side", 90], ["side", -90]] as const) : ([[e.view, YAW[e.view]], [e.view, -YAW[e.view]]] as const)) {
      it(`${e.name}, ${view === "front" ? "önden" : yaw > 0 ? "sağa dönük" : "sola dönük"}: 5 tekrar, hata yok`, () => {
        const { last, faults } = perform(id, 5, { yaw });
        expect([last.reps, last.clean, [...faults], last.view]).toEqual([5, 5, [], view]);
        if (view === "side") expect(last.facing).toBe(yaw > 0 ? 1 : -1);
      });
    }
  }

  it("kameranın okuması titrese de hata uydurmaz, tekrar kaçırmaz", () => {
    let n = 7;
    // Her çalışmada aynı titreme
    const random = () => ((n = (n * 16807) % 2147483647) / 2147483647) * 2 - 1;
    const noise = () => (random() + random() + random()) / 1.7;
    for (const id of EXERCISE_IDS) {
      const { last, faults } = perform(id, 6, { yaw: YAW[EXERCISES[id].view], noise });
      expect([id, last.reps, [...faults]]).toEqual([id, id === "plank" ? 0 : 6, []]);
    }
  });

  it("model derinliği az tahmin edince de sayar", () => {
    for (const id of EXERCISE_IDS.filter((x) => EXERCISES[x].unit === "rep")) {
      const { last, faults } = perform(id, 3, { yaw: YAW[EXERCISES[id].view], depth: 0.45 });
      expect([id, last.reps, [...faults]]).toEqual([id, 3, []]);
    }
  });

  it("el dirseğin önüne gelip model dirseği şaşırınca yanlış demez", () => {
    // Kaydedilen gerçek okumalardan: kol bükülünce dirsek yukarı ve yana kaymış, üst kol yarı boyunda görünüyor.
    const { last, faults } = perform("curl", 3, { spoil: (j, t) => (t < 0.6 ? j : { ...j, elbows: [add(j.elbows[0], [-0.1, 0.16, 0]), add(j.elbows[1], [0.1, 0.16, 0])] }) });
    expect([last.reps, [...faults]]).toEqual([3, []]);
  });

  it("plank: doğru duruşta geçen süreyi sayar", () => {
    const { last, faults } = perform("plank", 2, { yaw: 90 });
    expect([...faults]).toEqual([]);
    // 8,4 saniyenin ilki yerini alırken geçer.
    expect(last.held).toBeGreaterThan(6500);
    expect(last.held).toBeLessThan(8400);
  });
});

describe("antrenör: yanlışı bulur", () => {
  const swap = (pair: readonly [V, V], by: V): readonly [V, V] => [add(pair[0], [by[0] * -1, by[1], by[2]]), add(pair[1], by)];
  const move = (keys: (keyof Joints)[], by: (t: number) => V) => (j: Joints, t: number): Joints => ({
    ...j, ...Object.fromEntries(keys.map((k) => [k, k === "head" || k === "chest" ? add(j[k], by(t)) : swap(j[k] as readonly [V, V], by(t))])),
  });
  /** Bütün kolu omuzdan öne çevirir; dirseğin açısı değişmez. */
  const swung = (angle: number) => (j: Joints, t: number): Joints => {
    const a = (angle * t * Math.PI) / 180;
    const around = (o: V, [x, y, z]: V): V => [x, o[1] + (y - o[1]) * Math.cos(a) + (z - o[2]) * Math.sin(a), o[2] + (z - o[2]) * Math.cos(a) - (y - o[1]) * Math.sin(a)];
    return { ...j, ...Object.fromEntries((["elbows", "wrists", "hands"] as const).map((k) => [k, j[k].map((p, i) => around(j.shoulders[i]!, p))])) } as Joints;
  };
  const CASES: [string, ExerciseId, Scene, string][] = [
    ["curl: dirsek yana açılıyor", "curl", { spoil: move(["elbows", "wrists", "hands"], () => [0.17, 0.06, 0]) }, "flare"],
    ["curl: dirsek öne kaçıyor", "curl", { yaw: 90, spoil: swung(42) }, "drift"],
    ["curl: gövde geriye sallanıyor", "curl", { yaw: 90, spoil: move(["head", "shoulders", "elbows", "wrists", "hands"], (t) => [0, 0, -0.17 * t]) }, "swing"],
    ["omuz açma: kollar fazla yukarıda", "raise", { top: 1.45 }, "high"],
    ["squat: dizler içe kapanıyor", "squat", { spoil: move(["knees"], (t) => [-0.17 * t, 0, 0]) }, "cave"],
    ["squat: gövde öne kapanıyor", "squat", { yaw: 90, spoil: move(["head", "shoulders", "elbows", "wrists", "hands"], (t) => [0, -0.18 * t, 0.16 * t]) }, "bow"],
    ["lunge: gövde öne eğik", "lunge", { yaw: 90, spoil: move(["head", "shoulders", "elbows", "wrists", "hands"], () => [0, -0.07, 0.28]) }, "bow"],
    ["lunge: diz öne kaçıyor", "lunge", { yaw: 90, spoil: (j, t) => ({ ...j, knees: [add(j.knees[0], [0, 0, 0.32 * t]), j.knees[1]] }) }, "knee"],
    ["şınav: kalça sarkıyor", "pushup", { yaw: 90, spoil: move(["hips"], () => [0, -0.12, 0]) }, "sag"],
    ["şınav: kalça havada", "pushup", { yaw: 90, spoil: move(["hips"], () => [0, 0.16, 0]) }, "pike"],
    ["plank: kalça sarkıyor", "plank", { yaw: -90, spoil: move(["hips"], () => [0, -0.1, 0]) }, "sag"],
    ["plank: baş sarkıyor", "plank", { yaw: 90, spoil: move(["head"], () => [0, -0.22, 0]) }, "head"],
  ];
  for (const [name, id, scene, fault] of CASES) {
    it(name, () => {
      const { last, all, faults } = perform(id, 4, scene);
      expect([...faults]).toEqual([fault]);
      expect(last.clean).toBe(0);
      const red = all.flatMap((v) => v.faults).find((f) => f.id === fault)!;
      expect(red.limbs.length).toBeGreaterThan(0);
      expect(red.text.length).toBeLessThan(45);
      if (id === "plank") expect(last.held).toBeLessThan(1500);
      else expect(last.reps).toBe(4);
    });
  }

  it("squatta çok öne eğilen aşağıdayken kalkmış sayılmaz", () => {
    const folded = (j: Joints, t: number): Joints => {
      const [o] = [j.hips[0]];
      const a = (32 * t * Math.PI) / 180;
      const turn = ([x, y, z]: V): V => [x, o[1] + (y - o[1]) * Math.cos(a) - (z - o[2]) * Math.sin(a), o[2] + (z - o[2]) * Math.cos(a) + (y - o[1]) * Math.sin(a)];
      const two = (p: readonly [V, V]): [V, V] => [turn(p[0]), turn(p[1])];
      return { ...j, head: turn(j.head), chest: turn(j.chest), shoulders: two(j.shoulders), elbows: two(j.elbows), wrists: two(j.wrists), hands: two(j.hands) };
    };
    const { last, faults } = perform("squat", 3, { yaw: 90, spoil: folded });
    expect([last.reps, last.clean, [...faults]]).toEqual([3, 0, ["bow"]]);
  });

  it("tek kol geride kalınca söyler; tek kolla çalışana karışmaz", () => {
    const lift = (t: number) => (j: Joints) => ({ ...j, ...Object.fromEntries((["elbows", "wrists", "hands"] as const).map((k) => [k, [j[k][0], jointsOf(POSES.curl(t))[k][1]]])) }) as Joints;
    expect([...perform("curl", 3, { spoil: (j, t) => lift(t * 0.6)(j) }).faults]).toEqual(["uneven"]);
    const one = perform("curl", 3, { spoil: (j) => lift(0)(j) });
    expect([one.last.reps, one.last.clean, [...one.faults]]).toEqual([3, 3, []]);
  });

  it("yanlış düzelince kırmızı hemen gider", () => {
    const { all } = perform("curl", 3, { spoil: (j, t) => move(["elbows", "wrists", "hands"], () => [0.17, 0.06, 0])(j, t) });
    const coach = new Coach("curl");
    const track = new BodyTrack();
    const at = (ms: number, bad: boolean) => {
      const j = jointsOf(POSES.curl(0));
      return coach.update(track.update(seen(bad ? move(["elbows", "wrists", "hands"], () => [0.17, 0.06, 0])(j, 0) : j, {}), ms, ASPECT), ms, ASPECT);
    };
    for (let ms = 0; ms < 1500; ms += 40) at(ms, false);
    for (let ms = 1500; ms < 2500; ms += 40) at(ms, true);
    expect(at(2500, true).faults.map((f) => f.id)).toEqual(["flare"]);
    for (let ms = 2540; ms < 3040; ms += 40) at(ms, false);
    expect(at(3040, false).faults).toEqual([]);
    expect(all.some((v) => v.faults[0]?.push?.part.endsWith("Elbow"))).toBe(true);
  });
});

describe("tekrar sayma", () => {
  it("yarım tekrarı saymaz, ne yapılacağını söyler", () => {
    for (const [id, top] of [["curl", 0.62], ["raise", 0.62], ["squat", 0.5], ["pushup", 0.4], ["lunge", 0.5]] as const) {
      const { last, all } = perform(id, 3, { yaw: YAW[EXERCISES[id].view], top });
      expect([id, last.reps]).toEqual([id, 0]);
      expect(all.filter((v) => v.event === "half").length, id).toBe(3);
      expect(all.some((v) => v.faults.some((f) => f.text === EXERCISES[id].short)), id).toBe(true);
    }
  });
  it("tam indirmeden kaldırılan sayılmaz", () => {
    const { last, faults } = perform("curl", 4, { bottom: 0.38 });
    expect(faults.has("back")).toBe(true);
    // Yalnızca sonuncusunda kol tam iner.
    expect(last.reps).toBe(1);
  });
  it("hızlı tekrarı sayar ama temiz saymaz, yavaşlatır", () => {
    const { last, faults } = perform("curl", 5, { period: 1000 });
    expect([last.reps, last.clean, [...faults]]).toEqual([5, 0, ["fast"]]);
  });
});

describe("emin değilse kırmızı çizmez, yön verir", () => {
  const hintOf = (id: ExerciseId, scene: Scene) => {
    const { last, faults } = perform(id, 1, scene);
    expect([...faults]).toEqual([]);
    expect(last.state).toBe("away");
    return last.hint;
  };
  it("kimse yoksa", () => {
    expect(new Coach("curl").update(undefined, 0, ASPECT).hint).toMatch(/göremiyorum/);
  });
  it("çok yakındaysa geri, kenardaysa ortaya çağırır", () => {
    expect(hintOf("lunge", { yaw: 90, away: 1.4 })).toMatch(/geri çekilin/);
    expect(hintOf("raise", { shift: -1.25 })).toMatch(/sağa gelin/);
    expect(hintOf("raise", { shift: 1.25 })).toMatch(/sola gelin/);
  });
  it("yanlış yöne bakana ve yere yatması gerekene söyler", () => {
    expect(hintOf("raise", { yaw: 90 })).toMatch(/dönün/);
    expect(hintOf("lunge", { yaw: 0 })).toBe("Yan dönün.");
    const coach = new Coach("pushup");
    const track = new BodyTrack();
    let v!: Verdict;
    for (let ms = 0; ms < 1000; ms += 40) v = coach.update(track.update(seen(jointsOf(POSES.curl(0)), { yaw: 90 }), ms, ASPECT), ms, ASPECT);
    expect(v.hint).toMatch(/şınav duruşuna/);
  });
  it("gizlenen kola yanlış demez; araya giren kısa kesinti sayımı silmez", () => {
    const { last, faults } = perform("curl", 2, { hide: [BODY.leftElbow, BODY.leftWrist], spoil: (j) => ({ ...j, elbows: [add(j.elbows[0], [-0.2, 0, 0]), j.elbows[1]] }) });
    expect([[...faults], last.reps]).toEqual([[], 0]);
    const coach = new Coach("curl");
    const track = new BodyTrack();
    let v!: Verdict;
    for (let ms = 0; ms < 8000; ms += 40) {
      const t = ms < 1200 ? 0 : Math.sin((((ms - 1200) / 3000) % 1) * Math.PI) ** 2;
      const gone = ms > 2600 && ms < 3000;
      v = coach.update(track.update(gone ? null : seen(jointsOf(POSES.curl(t)), {}), ms, ASPECT), ms, ASPECT);
    }
    expect(v.reps).toBe(2);
  });
  it("squatta bacaklar görünmese de sayar, dizlere karışmaz", () => {
    const { last, faults, all } = perform("squat", 3, { hide: [25, 26, 27, 28, 29, 30, 31, 32] });
    expect([last.reps, [...faults]]).toEqual([3, []]);
    expect(all.some((v) => /bacaklarınızı/.test(v.hint))).toBe(true);
    expect(last.sure(["leftHip", "leftKnee"])).toBe(false);
  });
});

/** Gerçek kamerayla denerken görülenler */
describe("gerçek kamerada", () => {
  /** `scene` her kare için kişinin yerini ve hareketin neresinde olduğunu verir. */
  function film(id: ExerciseId, ms: number, scene: (ms: number) => View & { t?: number; ghost?: boolean }): Verdict[] {
    const coach = new Coach(id);
    const track = new BodyTrack();
    const all: Verdict[] = [];
    for (let at = 0; at < ms; at += 40) {
      const { t = 0, ghost, ...view } = scene(at);
      const found = seen(jointsOf(POSES[id](t)), view);
      // Model kişiyi bırakıp duvarda küçük, ters bir beden görür.
      if (ghost) for (const p of found.points) Object.assign(p, { x: 0.65 + (p.x - 0.5) * 0.5, y: 0.35 - (p.y - 0.3) * 0.5 });
      all.push(coach.update(track.update(found, at, ASPECT), at, ASPECT));
    }
    return all;
  }
  const wave = (ms: number) => (ms < 1500 ? 0 : Math.sin((((ms - 1500) / 3200) % 1) * Math.PI) ** 2);
  const faults = (all: Verdict[]) => [...new Set(all.flatMap((v) => v.faults.map((f) => f.id)))];

  it("hareketin ortasında bir an başka bir şeyi beden sanınca kırmızı olmaz, tekrar yanmaz", () => {
    const all = film("curl", 1500 + 3 * 3200 + 600, (ms) => ({ t: ms < 1500 + 3 * 3200 ? wave(ms) : 0, ghost: ms > 5500 && ms < 6900 }));
    expect([faults(all), all.at(-1)!.reps]).toEqual([[], 3]);
  });

  it("gerçekten uzaklaşan kişiyi hayalet sanıp bırakmaz", () => {
    const all = film("curl", 12_000, (ms) => (ms < 2000 ? { away: 2 } : { away: 4, t: ms < 6500 ? 0 : wave(ms) }));
    expect(all.at(-1)!.reps).toBeGreaterThan(0);
  });

  it("yürürken hazır demez, durunca der", () => {
    const all = film("curl", 5000, (ms) => ({ shift: ms < 3000 ? -0.7 + ms / 2500 : 0.5, away: 3.4 }));
    expect(all.slice(0, 74).every((v) => v.state === "away")).toBe(true);
    expect(all.at(-1)!.state).toBe("ready");
  });

  it("çok kısa kıpırdanmaya yarım tekrar demez", () => {
    const all = film("curl", 4000, (ms) => ({ t: ms > 2000 && ms < 2320 ? 0.5 : 0 }));
    expect([faults(all), all.at(-1)!.reps]).toEqual([[], 0]);
  });

  it("squatta karşıya dönük durana yan dönmesini önerir, yan durana önermez", () => {
    const tip = (yaw: number) => film("squat", 3000, () => ({ yaw, away: 3.2 })).at(-1)!;
    expect([tip(0).state, tip(0).hint]).toEqual(["ready", EXERCISES.squat.turn]);
    expect(tip(90).hint).toBe("");
  });

  it("başı kadrajdan taşana geri çekilmesini söyler ama saymayı bırakmaz", () => {
    const all = film("curl", 1500 + 3200 + 600, (ms) => ({ t: ms < 4700 ? wave(ms) : 0, away: 1.45 }));
    expect([all.at(-1)!.hint, all.at(-1)!.reps]).toEqual(["Biraz geri çekilin, başınız da görünsün.", 1]);
  });
});

describe("yeri belli olmayan düzeltme (“Daha yavaş yapın”)", () => {
  it("bedenin üstüne yazılmaz: arkasında, sığmazsa önünde, o da olmazsa başının üstünde durur", () => {
    const area = { x: 60, y: 0, width: 850 * ASPECT, height: 850 };
    const [w, h] = [220, 44];
    const spots = new Set<string>();
    for (const id of EXERCISE_IDS)
      for (const yaw of [0, 90, -90])
        for (const wide of [area.width + 120, 640]) {
          const body = new BodyTrack().update(seen(jointsOf(POSES[id](0)), { yaw }), 0, ASPECT)!;
          const [x, y] = beside(body, area, wide, w, h);
          const points = body.points.filter((p) => p.seen > 0.2).map((p) => [area.x + p.x * area.width, area.y + p.y * area.height] as const);
          const where = points.every(([px]) => px < x) ? "sağda" : points.every(([px]) => px > x + w) ? "solda" : points.every(([, py]) => py > y + h) ? "üstte" : "üstünde";
          spots.add(where);
        }
    expect(spots).toEqual(new Set(["sağda", "solda", "üstte"]));
  });
});
