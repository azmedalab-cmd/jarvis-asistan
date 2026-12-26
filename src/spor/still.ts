/** Modelin duran resimleri: menüdeki küçük hareketler ve Ayarlar'daki oturuş örneği. */
import type { ExerciseId, V } from "./figure";
import { dress, redress } from "./dress";
import { ballOf, lerp, solve, type Rig } from "./human";
import { drawBody, flatten, type View } from "./human-draw";
import { ground, strand } from "./human-light";
import { pose } from "./moves";

type G = CanvasRenderingContext2D;

/** Hareketin `t` anı (0-1). Tuvali silmez. */
export function drawMove(g: G, id: ExerciseId, t: number, size: number, yaw: number): void {
  const floor = id === "pushup" || id === "plank";
  const wide = floor ? 1.95 : 2;
  const view: View = { yaw, size, scale: size / wide, center: floor ? [0, 0.42, -0.02] : [0, 0.88, id === "squat" ? -0.1 : 0] };
  const body = solve(pose(id, t));
  ground(g, body, view, { low: floor ? 1 : 0, step: id === "lunge" ? 1 : 0, alpha: 1 });
  const turned = id === "curl";
  const bars = id === "curl" || id === "raise" ? ([0, 1] as const).map((i) => ({ at: body.hands[i], along: (turned ? [i ? 1 : -1, 0, 0] : [0, 0, 1]) as V, born: 1 })) : undefined;
  drawBody(g, body, view, { bars, smile: 0.4 });
}

/** Sandalyede oturan model, yandan; `bent` 0 dik, 1 kambur */
export function drawSeated(g: G, bent: number, size: number): void {
  redress();
  const two = <T>(make: (s: number) => T): [T, T] => [make(-1), make(1)];
  const rig: Rig = {
    pelvis: [0, 0.53, lerp(-0.05, 0.02, bent)], lean: lerp(1, 13, bent), side: 0, tuck: lerp(4, -26, bent), arch: lerp(-6, 27, bent), hip: 0, turn: 0, twist: 0,
    shrug: [0.012 * bent, 0.012 * bent], round: lerp(-0.006, 0.05, bent), look: [lerp(2, 16, bent), 0, 0],
    hands: two((s) => [s * 0.13, lerp(0.77, 0.74, bent), lerp(0.36, 0.42, bent)]), elbows: two((s) => [s * 0.25, -1, -0.6]), palms: two(() => [0, -0.15, 1]), grip: [0.15, 0.15],
    feet: two((s) => ballOf([s * 0.1, 0.075, 0.4], s * 7, 0)), out: two((s) => s * 7), heel: [0, 0], knees: two((s) => [s * 0.05, 1, 0.4]), breath: lerp(0.4, -0.6, bent),
  };
  const view: View = { yaw: 80, size, scale: size / 1.62, center: [0, 0.68, 0.16] };
  const flat = flatten(view);
  const body = solve(rig);
  ground(g, body, { ...view, center: [0, 0.68, -0.01] }, { low: 0.15, alpha: 1 });
  const rail = (points: V[], thick: number) => {
    const line = points.map((p) => flat(p).at);
    strand(g, line, { color: dress.shorts[1], core: dress.shorts[1], thin: thick * view.scale, wide: 0 });
    strand(g, line, { color: dress.shirt[1], core: dress.shirt[1], thin: 0.008 * view.scale, wide: 0 });
  };
  // Sandalye: arkalık, oturak, ayaklar
  rail([[0, 0.45, -0.2], [0, 0.72, -0.235], [0, 0.99, -0.24]], 0.05);
  rail([[0, 0.4, -0.13], [0, 0.015, -0.18]], 0.032);
  rail([[0, 0.4, 0.17], [0, 0.015, 0.21]], 0.032);
  rail([[0, 0.415, -0.18], [0, 0.415, 0.2]], 0.062);
  drawBody(g, body, view, { smile: lerp(0.4, 0, bent) });
}
