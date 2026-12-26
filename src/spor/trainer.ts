import { FULL } from "./coach";
import type { Segment } from "./exercises";
import { add, sub, type ExerciseId, type Joints, type V } from "./figure";
import { clamp, Ease, lerp, solve, type Body, type Rig } from "./human";
import { drawBody, flatten, type View } from "./human-draw";
import { ground, hoop, lightBody, mend, split, way, type Hoop, type P, type Way } from "./human-light";
import type { Brush } from "./pen";
import { cycle, EDGES, FROM, GESTURES, HELD, LAID, lifts, PLACE, pose, tempo, type Gesture, type Live, type Place } from "./moves";

/**
 * Spor modelinin yaşamı. Her çizimde ne yapacağı söylenir (`Cue`); aradaki her şeyi kendi yapar: hareketten harekete
 * kesintisiz geçer, soluk alır, kullanıcıyla birlikte iner, set bitince sevinip dinlenir, sıradakini gösterir.
 *
 *     const trainer = new Trainer({ calm });
 *     trainer.appear();                                        // ışıktan doğar
 *     trainer.step(dt, { id, stage, lead: verdict.progress, yaw, fix });   // `lead` null: kendi temposunda gösterir
 *     trainer.draw(g, size);
 *     trainer.vanish();                                        // iki kol havada, yeniden ışık olur; `gone` bitince
 */
export interface Cue {
  id: ExerciseId;
  stage: "work" | "rest" | "paused";
  /** Kullanıcının hareketin neresinde olduğu (0-1) */
  lead: number | null;
  /** Bakış açısı (derece): 0 önden, ±80 yandan */
  yaw: number;
  /** Kullanıcının yanlış yaptığı yer */
  fix?: readonly Segment[] | undefined;
}

/** Hedefine yumuşakça giden sayı; hızı da kesilmez. `pace` büyüdükçe çabuk varır. */
class Spring {
  private v = 0;
  constructor(public x: number, private pace: number) {}
  step(to: number, dt: number): number {
    const d = this.x - to;
    const t = (this.v + this.pace * d) * dt;
    const e = Math.exp(-this.pace * dt);
    this.x = to + (d + t) * e;
    this.v = (this.v - this.pace * t) * e;
    return this.x;
  }
}
const smooth = (x: number) => {
  const k = clamp(x);
  return k * k * (3 - 2 * k);
};
const part = (t: number, from: number, to: number) => clamp((t - from) / (to - from));

/** Set bitince bu kadar dinlenir, sonra sıradaki hareketi gösterir (sn). */
const REST = 7.6;
/** Dinlenirken sırayla yaptıkları ve süreleri */
const RESTING: readonly (readonly [Gesture, number])[] = [["joy", GESTURES.joy.long], ["tired", 1.7], ["wipe", GESTURES.wipe.long], ["tired", Infinity]];
/** Doğuş (sn): iplikler çizilir, kasnak baştan yere düşer, yükselirken altını ete çevirir, göze döner. */
const BORN = { draw: [0, 0.5], fall: [0.4, 0.7], rise: [0.74, 1.46], home: [1.46, 1.66] } as const;
/** Bitiş (sn): yerdeki halka yükselir, altı ışığa döner; iplikler toplanıp kıvılcım olur. */
const GONE = { rise: [0, 0.8], fold: [0.72, 1.16], home: [1.1, 1.3] } as const;
const TOP = 1.82;

export class Trainer {
  /** Işık gözden gelir ve göze döner; aradaki uçuşu sayfa çizer (`at`, tuvalin eni 1 sayılarak). */
  onlight?: ((kind: "home" | "farewell", at: P) => void) | undefined;
  /** Bitti; artık çizilecek bir şey yok. */
  gone = true;

  private calm: boolean;
  private clock = 0;
  private stage: Cue["stage"] | "" = "";
  /** Ara verildiğinde süren evre */
  private held: Cue["stage"] | "" = "";
  private id: ExerciseId = "squat";
  private edge: Exclude<Place, "stand"> = "wide";
  private u = 0;
  private rate = 0;
  private gesture: Gesture = "rest";
  private at = 0;
  private restFor = 0;
  /** Dinlenirken kaçıncı jestte; -1 henüz başlamadı. */
  private turn = -1;
  private nodAt = -9;
  private wear: { t: number; out: boolean } | undefined;
  private leaving = false;

  private phase = 0;
  /** Gösterinin kaçıncı saniyesinde; kullanıcının yeri ve modelin ona uyma payı (0-1) */
  private demo = 0;
  private lead = 0;
  private led = 0;
  private trail: { at: number; v: number }[] = [];
  private won = -1;
  /** Tempo damlasının yeri; model yola çıkınca iplik sönerken olduğu yerde kalır. */
  private mark = 0;
  private ease = new Ease();
  private source = "";
  private body?: Body;
  private view: Omit<View, "size" | "scale"> & { wide: number } = { yaw: 0, center: [0, 0.9, 0], wide: 2.08 };
  private low = 0;

  private yaw = new Spring(0, 7);
  private zoom = new Spring(0, 7);
  private breath = new Spring(0, 7);
  private effort = new Spring(0, 9);
  private weight = new Spring(0, 3.4);
  private gaze = [new Spring(0, 9), new Spring(0, 7)] as const;
  private smile = new Spring(0.3, 8);
  private guide = new Spring(0, 9);
  private barTurn = new Spring(0, 8);
  private lungs = 0;
  /** Yorgunluk: soluğu hızlandırır ve derinleştirir. */
  tired = 0;
  private blinkAt = 2;
  private fix: { segments: readonly Segment[]; drawn: number; alpha: number } = { segments: [], drawn: 0, alpha: 0 };

  constructor({ calm = false }: { calm?: boolean } = {}) {
    this.calm = calm;
  }

  /** Işıktan doğar. */
  appear(yaw = 0): void {
    this.gone = this.leaving = false;
    this.wear = this.calm ? undefined : { t: 0, out: false };
    this.u = this.rate = 0;
    this.gesture = "rest";
    this.at = 0;
    this.yaw.x = yaw;
    this.source = "";
    this.ease = new Ease();
  }
  /** Seansın sonu */
  vanish(): void {
    this.leaving = true;
    if (this.calm) this.gone = true;
  }
  /** O anki eklemleri; denemede antrenör bunlara bakar. */
  get joints(): Joints | undefined {
    return this.body;
  }
  /** Başının ortası, tuvalin eni 1 sayılarak; göze giden ve gözden gelen ışık buraya bağlanır. */
  get head(): P {
    const { yaw, center, wide } = this.view;
    const { at } = flatten({ yaw, center, size: 1, scale: 1 / wide })(this.body?.head ?? [0, 1.62, 0]);
    return at;
  }
  /** Saniyede kaç çizim yeter: geçişte 60, harekette 30, dururken 15 */
  get fps(): 60 | 30 | 15 {
    if (this.wear || this.rate || this.leaving || (this.u <= 0 && this.gesture !== "rest" && this.gesture !== "tired")) return 60;
    return this.stage === "paused" || this.u <= 0 ? 15 : 30;
  }

  step(dt: number, cue: Cue): void {
    if (this.gone || dt <= 0) return;
    this.clock += dt;
    this.turnStage(cue);
    const resting = cue.stage === "rest" && this.restFor < REST && !this.calm;
    this.restFor += dt;
    // Doğduktan sonra önce bakana döner, "hadi" der. Kullanıcı çoktan başladıysa beklemez.
    const greeting = this.gesture === "invite" && !(cue.lead !== null && cue.lead > 0.12);
    const place = this.walk(this.leaving || resting || greeting || (this.wear && !this.wear.out && this.wear.t < BORN.rise[1]) ? "stand" : PLACE[cue.id], cue, dt);
    this.gestures(place, resting, dt);
    if (this.wear) this.dress(dt);
    const live = this.live(place, cue, dt);
    const rig = this.rig(place, live);
    this.body = solve(this.calm ? rig : this.ease.step(rig, dt));
    this.frame(place, cue, dt);
  }

  private turnStage({ stage, id }: Cue): void {
    if (stage === this.stage) return;
    if (stage === "paused") this.held = this.stage;
    // Dinlenirken verilen aradan dönünce kaldığı yerden dinlenir.
    if (stage === "rest" && !(this.stage === "paused" && this.held === "rest")) {
      this.restFor = 0;
      this.turn = -1;
      this.tired = Math.max(this.tired, 0.85);
    }
    if (stage === "work" && this.stage) this.nodAt = this.clock;
    if (!this.stage) this.id = id;
    this.stage = stage;
  }

  /** Hedefe giden yolda ilerler; varınca yerini, yoldayken `null` döndürür. */
  private walk(goal: Place, { lead, stage }: Cue, dt: number): Place | null {
    const chain: Place[] = [goal];
    for (let p = goal; p !== "stand"; ) chain.push((p = FROM[p]));
    const here = this.u <= 0 ? FROM[this.edge] : this.u >= EDGES[this.edge].long ? this.edge : null;
    if (here === goal) {
      this.rate = 0;
      return here;
    }
    if (here) {
      const i = chain.indexOf(here);
      const next = i > 0 ? chain[i - 1]! : here;
      if (next !== this.edge && next !== "stand") {
        this.edge = next;
        this.u = i > 0 ? 0 : EDGES[next].long;
      }
    }
    if (this.calm) {
      this.edge = goal === "stand" ? "wide" : goal;
      this.u = goal === "stand" ? 0 : EDGES[this.edge].long;
      return goal;
    }
    // Kullanıcı çoktan başladıysa oyalanmaz; set bitince de sevinmek için acele eder.
    const speed = lead !== null && lead > 0.12 ? 1.7 : stage === "rest" && this.restFor < 1.2 ? 1.5 : 1.08;
    this.rate += ((chain.includes(this.edge) ? speed : -speed) - this.rate) * (1 - Math.exp(-dt / 0.07));
    this.u = clamp(this.u + this.rate * dt, 0, EDGES[this.edge].long);
    return null;
  }

  private gestures(place: Place | null, resting: boolean, dt: number): void {
    this.at += dt;
    if (place !== "stand") {
      this.gesture = "rest";
      this.at = 0;
      return;
    }
    const start = (g: Gesture) => {
      if (this.gesture === g) return;
      this.gesture = g;
      this.at = 0;
    };
    if (this.leaving) return start("cheer");
    if (resting) {
      // Yerden kalkması uzun sürdüyse sevinci geçer; gülümsemesi zaten o an başlar.
      if (this.turn < 0) this.turn = this.restFor > 1.6 ? 1 : 0;
      else if (this.at > RESTING[this.turn]![1]) this.turn++;
      return start(RESTING[this.turn]![0]);
    }
    if (this.wear && !this.wear.out && this.wear.t > BORN.rise[1] - 0.35) return start("invite");
    if (GESTURES[this.gesture].long && this.at > GESTURES[this.gesture].long - 0.2) start("rest");
  }

  private dress(dt: number): void {
    const { wear } = this;
    if (!wear) return;
    const before = wear.t;
    wear.t += dt;
    const passed = (t: number) => before < t && wear.t >= t;
    if (wear.out) {
      if (passed(GONE.home[1])) {
        this.onlight?.("farewell", this.spot(this.hoop!.at));
        this.gone = true;
        this.wear = undefined;
      }
    } else if (passed(BORN.home[1])) {
      this.onlight?.("home", this.spot(this.hoop!.at));
      this.wear = undefined;
    }
  }
  private spot(p: V): P {
    const { yaw, center, wide } = this.view;
    return flatten({ yaw, center, size: 1, scale: 1 / wide })(p).at;
  }

  /** Bedenin kendiliğinden yaptıkları: soluk, denge, bakış, yüz */
  private live(place: Place | null, cue: Cue, dt: number): Live {
    const { calm, clock } = this;
    const idle = place === "stand";
    const ready = place !== null && place !== "stand" && !this.leaving;
    const before = this.phase;
    if (ready) this.follow(cue, dt);
    else {
      this.phase = this.demo = this.led = 0;
      this.trail = [];
      this.won = -1;
    }
    const v = (this.phase - before) / dt;
    const moving = ready && this.id !== "plank" && Math.abs(v) > 0.1;
    const pushing = lifts(this.id) ? v > 0 : v < 0;
    this.tired = clamp(this.tired + (moving || this.rate ? dt / 24 : -dt / 22));
    this.lungs += (dt * Math.PI * 2) / lerp(4.2, 1.55, this.tired);
    // Güç verirken üfler, dönerken içine çeker.
    const air = this.breath.step(moving ? (pushing ? -1 : 1) : Math.sin(this.lungs) * lerp(0.55, 1.5, this.tired), dt);
    const effort = this.effort.step(moving ? clamp(Math.abs(v) * (pushing ? 1.3 : 0.5)) : ready && (this.id === "plank" || (lifts(this.id) && this.phase > 0.7)) ? 0.5 : 0, dt);

    const talking = idle || this.clock - this.nodAt < 1.1;
    const pause = ready && cue.lead === null && this.demo > 0 && this.phase < 0.01 && this.between > 0.5;
    const facing = talking || pause || (!!cue.fix?.length && !moving);
    const prone = this.low > 0.5;
    const nod = Math.sin(Math.PI * part(clock - this.nodAt, 0.05, 0.55)) * 11;
    this.gaze[0].step(this.gesture === "tired" && idle ? 4 : 0, dt);
    this.gaze[1].step(facing && !calm ? clamp(-this.yaw.x * 0.85, prone ? -42 : -60, prone ? 42 : 60) : 0, dt);
    const glad = this.gesture === "joy" || this.gesture === "invite" || this.gesture === "cheer" || (cue.stage === "rest" && this.restFor < 1.6);
    this.smile.step(glad ? 1 : facing ? 0.55 : 0.15, dt);
    const side = Math.sin(clock * 0.62) > 0 ? 1 : -1;
    this.weight.step(idle && !this.wear && (this.gesture === "rest" || this.gesture === "tired") ? side * 0.85 : 0, dt);
    if (clock > this.blinkAt + 0.13) this.blinkAt = clock + 1.9 + 2.6 * Math.abs(Math.sin(clock * 7.3));

    const much = calm ? 0 : idle ? 0.006 : 0.0032;
    // Plank'te kas hafifçe titrer.
    const shake = place === "elbows" && !calm ? 0.0012 * Math.sin(clock * 57) * lerp(0.4, 1, this.tired) : 0;
    return {
      breath: calm ? 0 : air, effort: calm ? 0 : effort, weight: calm ? 0 : this.weight.x,
      sway: [(Math.sin(clock * 0.73) + 0.6 * Math.sin(clock * 1.61 + 1)) * much + shake, (Math.sin(clock * 0.91 + 2) + 0.5 * Math.sin(clock * 2.13)) * much],
      gaze: [this.gaze[0].x + (calm ? 0 : nod), this.gaze[1].x],
    };
  }

  /** Gösterimde tekrarların arasındaki uzun soluk; içindeyken kaç saniye geçtiği, dışında 0 */
  private get between(): number {
    const block = 3 * cycle(this.id) + 1.8;
    return Math.max(0, ((this.demo - 0.3) % block) - 3 * cycle(this.id));
  }
  /** Hareketin neresinde: kullanıcınınki ya da kendi temposu */
  private follow({ id, lead, stage }: Cue, dt: number): void {
    if (id !== this.id) {
      this.id = id;
      this.phase = this.demo = this.led = 0;
      this.trail = [];
    }
    // Kullanıcı başlayınca kendi hareketinden sıçramaz, sürdürürken yavaşça onunkine geçer. Arada başa döner.
    const want = stage === "paused" ? 0 : lead;
    if (id === "plank") this.phase = (this.breath.x + 1) / 2;
    else {
      if (want !== null) this.lead = this.led ? this.lead + (clamp(want) - this.lead) * (1 - Math.exp(-dt / 0.09)) : clamp(want);
      this.led = clamp(this.led + (want === null ? -dt / 0.4 : dt / 0.55));
      this.demo = this.led < 1 ? this.demo + dt : 0;
      const at = this.demo - 0.3;
      const own = at < 0 || this.between > 0 ? 0 : tempo(id, at % (3 * cycle(id) + 1.8));
      this.phase = lerp(own, this.lead, smooth(this.led));
    }
    // Kullanıcının damlası halkaya, antrenörün tekrarı tam saydığı yerde varır; model ise onunla birlikte iner.
    this.mark = id === "plank" ? (Math.sin(this.lungs) + 1) / 2 : clamp(this.phase * lerp(1, 1 / FULL, smooth(this.led)));
    this.trail.push({ at: this.clock, v: this.phase });
    while (this.trail.length > 1 && this.trail[1]!.at < this.clock - 0.085) this.trail.shift();
    const [deep, shallow] = want === null ? [this.phase > 0.94, this.phase < 0.8] : [want >= FULL, want < FULL - 0.15];
    this.won = deep && id !== "plank" ? Math.max(0, this.won) + dt : shallow || this.won < 0 ? -1 : this.won + dt;
  }

  private rig(place: Place | null, live: Live): Rig {
    const [source, long] = place === null ? [`yol ${this.edge}`, 0.45] : place === "stand" ? [`dur ${this.gesture}`, this.gesture === "cheer" ? 0.25 : 0.5] : [`hareket ${this.id}`, 0.35];
    if (source !== this.source) {
      if (this.source) this.ease.cut(long);
      this.source = source;
    }
    if (place === null) return EDGES[this.edge].at(this.u, live);
    if (place === "stand") return GESTURES[this.gesture].at(this.at, live);
    return pose(this.id, this.phase, live, this.trail[0]?.v ?? this.phase);
  }

  /** Bakış, kadraj ve ışıktan olanların görünürlüğü */
  private frame(place: Place | null, cue: Cue, dt: number): void {
    const long = EDGES[this.edge].long;
    const along = smooth(this.u / long);
    this.low = this.edge === "top" ? along : this.edge === "elbows" ? 1 : 0;
    const standing = place === "stand" || (this.low < 0.4 && this.rate < 0 && (cue.stage === "rest" || this.leaving));
    // Dinlenirken bakana döner.
    const yaw = this.yaw.step(standing ? clamp(cue.yaw * 0.3, -24, 24) : cue.yaw, dt);
    const back = this.edge === "wide" ? -0.1 * along : 0;
    const zoom = this.zoom.step(this.gesture === "cheer" ? 1 : 0, dt);
    this.view = { yaw, center: [0, lerp(0.9, 0.42, this.low) + 0.12 * zoom, lerp(back, -0.02, this.low)], wide: lerp(2.08, 1.95, this.low) + 0.32 * zoom };
    const ready = place !== null && place !== "stand" && !this.leaving;
    this.guide.step(ready && cue.stage !== "paused" ? 1 : 0, dt);
    if (this.edge === "arms") this.barTurn.step(this.id === "curl" ? smooth((this.u - HELD) / 0.5) : 0, dt);
    const { fix } = this;
    const wrong = ready && !!cue.fix?.length;
    if (wrong && String(cue.fix) !== String(fix.segments)) {
      if (fix.alpha < 0.05) fix.drawn = 0;
      fix.segments = cue.fix!;
    }
    fix.alpha = clamp(fix.alpha + (wrong ? dt / 0.12 : -dt / 0.3));
    fix.drawn = clamp(fix.drawn + (wrong || fix.alpha > 0 ? dt / 0.42 : 0));
    if (this.leaving && place === "stand" && !this.wear && this.at > 0.88) this.wear = { t: 0, out: true };
  }

  /** Doğarken ve giderken kasnağın yeri */
  private get hoop(): Hoop | null {
    const { wear, body } = this;
    if (!wear || !body) return null;
    const head = add(body.head, body.headFrame.up, 0.005);
    if (wear.out) {
      const y = lerp(0, 2.16, smooth(part(wear.t, ...GONE.rise)));
      const fold = smooth(part(wear.t, GONE.fold[0] + 0.1, GONE.fold[1]));
      const spark = smooth(part(wear.t, ...GONE.home));
      return { at: [0, lerp(y, 1.72, fold), 0], r: lerp(lerp(0.44, 0.34, smooth(part(wear.t, 0, 0.3))), 0.028, Math.max(fold * 0.75, spark)), flat: 1 - fold, cool: 1 - smooth(part(wear.t, 0.1, 0.5)), alpha: 1 };
    }
    const fall = part(wear.t, ...BORN.fall);
    const rise = smooth(part(wear.t, ...BORN.rise));
    const home = smooth(part(wear.t, ...BORN.home));
    if (wear.t < BORN.rise[0]) {
      const pop = part(wear.t, 0, 0.2);
      const y = lerp(head[1], 0.004, fall * fall);
      return { at: [lerp(head[0], 0, fall), y, lerp(head[2], 0, fall)], r: lerp(0.1 * (0.25 + 0.75 * pop + 0.35 * Math.sin(Math.PI * pop)), 0.34, smooth(fall * 1.4)), flat: smooth(fall * 1.5), cool: 0, alpha: 1 };
    }
    return { at: [0, lerp(0.004, TOP, rise), 0], r: lerp(lerp(0.34, 0.3, rise), 0.028, home), flat: 1 - 0.8 * home, cool: 0, alpha: 1 };
  }

  draw(g: Brush, size: number): void {
    g.clearRect(0, 0, size, size);
    const { body, wear } = this;
    if (this.gone || !body) return;
    const { yaw, center, wide } = this.view;
    const view: View = { yaw, center, size, scale: size / wide };
    const ring = this.hoop;
    const [t, out] = [wear?.t ?? 9, wear?.out ?? false];
    ground(g, body, view, { low: this.low, step: this.edge === "split" ? smooth(this.u / EDGES.split.long) : 0, alpha: out ? 1 - smooth(part(t, 0, 0.35)) : part(t, BORN.fall[1], BORN.fall[1] + 0.12), wave: out ? 1 : part(t, BORN.fall[1], BORN.fall[1] + 0.35) });

    const path = this.path();
    if (path) way(g, path, view, this.mark, this.won, this.guide.x);

    // Kasnağın altı et, üstü ışıktır; giderken tersi.
    const edge = wear && ring ? (out ? ring.at[1] : t < BORN.rise[0] ? -1 : ring.at[1]) : null;
    if (ring) hoop(g, view, ring, ring.flat < 0.5 ? "all" : "back");
    if (edge === null || (out ? t < GONE.rise[1] : edge > 0)) {
      g.save();
      if (edge !== null) split(g, view, edge, !out);
      this.flesh(g, view);
      g.restore();
    }
    if (edge !== null) {
      g.save();
      if (out || edge > 0) split(g, view, edge, out);
      lightBody(g, body, view, out ? 1 - smooth(part(t, ...GONE.fold)) : part(t, ...BORN.draw), out ? 1 - smooth(part(t, GONE.fold[0], GONE.fold[1] - 0.1)) : part(t, BORN.fall[0], BORN.fall[0] + 0.12));
      g.restore();
    }
    if (ring && ring.flat >= 0.5) hoop(g, view, ring, "front");
    mend(g, body, view, this.fix.segments, { drawn: smooth(this.fix.drawn), alpha: this.fix.alpha, clock: this.clock });
    g.flush?.();
  }

  private flesh(g: Brush, view: View): void {
    const { body, clock } = this;
    const blink = this.calm ? 0 : Math.sin(Math.PI * part(clock, this.blinkAt, this.blinkAt + 0.13));
    drawBody(g, body!, view, { bars: this.bars(), blink, smile: this.smile.x, strain: this.effort.x, puff: this.calm || this.smile.x > 0.65 ? 0 : clamp(-this.breath.x * lerp(0, 1.2, clamp(this.tired * 1.4))) });
  }
  /** Ağırlıklar yerde ışıktan doğar, elle birlikte kalkar. */
  private bars(): { at: V; along: V; born: number }[] | undefined {
    if (this.edge !== "arms" || this.u <= 0) return undefined;
    const a = (this.barTurn.x * Math.PI) / 2;
    return ([0, 1] as const).map((i) => {
      const s = i ? 1 : -1;
      return { at: this.u < HELD ? [s * LAID[0], LAID[1], LAID[2]] : this.body!.hands[i], along: [Math.sin(a) * s, 0, Math.cos(a)], born: smooth(this.u / 0.4) };
    });
  }

  private ways = new Map<ExerciseId, readonly V[]>();
  /** Hareketin yolu, bir kez hesaplanır. */
  private path(): Way | null {
    const { id, body } = this;
    if (this.guide.x < 0.01 || !body) return null;
    const a = (this.view.yaw * Math.PI) / 180;
    if (id === "plank") {
      // Başla topuk arasındaki düz çizgi: korunacak olan budur.
      const [heel, crown] = [add(body.ankles[0], [0, 0.24, 0]), add(body.head, [0, 0.19, 0])];
      return { points: [[0, heel[1], heel[2]], [0, crown[1], crown[2]]], aside: [0, 0] };
    }
    let points = this.ways.get(id);
    if (!points) {
      points = Array.from({ length: 13 }, (_, i): V => {
        const b = solve(pose(id, i / 12));
        if (id === "curl") return add(b.elbows[0], sub(b.hands[0], b.elbows[0]), 1.45);
        if (id === "raise") return add(b.shoulders[0], sub(b.hands[0], b.shoulders[0]), 1.27);
        return id === "pushup" ? [0, b.chest[1] + 0.27, 0.27] : b.pelvis;
      });
      this.ways.set(id, points);
    }
    const beside = id === "squat" || id === "lunge" ? 0.32 * clamp(Math.cos(a) * 1.3 - 1.2 * Math.sin(a), -1.05, 1.45) : id === "curl" ? -0.2 * Math.cos(a) : 0;
    return { points, aside: [beside, 0] };
  }
}
