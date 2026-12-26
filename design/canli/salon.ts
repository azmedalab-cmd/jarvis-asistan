/**
 * Spor modelinin deneme sayfası: uygulamanın spor ekranı, karşısında kamera yerine yapay bir kişi. Kişiyi uygulamanın
 * kendi antrenörü izler; model de onun söylediğine göre davranır. Uygulamaya taşınmaz.
 */
import { BodyTrack, type Body } from "../../src/camera/stage";
import { Coach, type Verdict } from "../../src/spor/coach";
import { drawBody as drawUser, WRONG, type Area } from "../../src/spor/draw";
import { EXERCISES, type Segment, type View } from "../../src/spor/exercises";
import type { ExerciseId } from "../../src/spor/figure";
import { ASPECT, seen } from "../../tests/person";
import { solve, trunkOf } from "./human";
import type { P } from "./human-light";
import { pose, STILL, tempo } from "./moves";
import { seeded } from "./paint";
import { Flight } from "./spark";
import { Trainer } from "./trainer";
import { createVelmor, type Box } from "./velmor";

const $ = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)!;
const query = new URLSearchParams(location.search);
const film = query.has("film");
document.body.classList.toggle("film", film);
document.body.classList.toggle("sade", query.has("sade"));
const calm = query.has("sakin") || (!film && matchMedia("(prefers-reduced-motion: reduce)").matches);

// ---- Yerleşim: 1440x900 tasarımın bu penceredeki ölçüsü ----

const sharp = film ? Number(query.get("keskin") ?? 1) : devicePixelRatio;
const screen_ = $("#ekran");
const [model, seenBox] = [$<HTMLCanvasElement>("#model"), $<HTMLCanvasElement>("#beden")];
const CORNER: Box = { x: 32, y: 799, w: 128, h: 73.6 };
let unit = 1;
function fit(): void {
  unit = Math.min(innerWidth / 1440, innerHeight / 900);
  for (const c of [model, seenBox]) [c.width, c.height] = [Math.round(c.clientWidth * sharp), Math.round(c.clientHeight * sharp)];
}
const inPage = ({ x, y, w, h }: Box): Box => ({ x: innerWidth / 2 + (x - 720) * unit, y: innerHeight / 2 + (y - 450) * unit, w: w * unit, h: h * unit });
fit();

// ---- Göz ve arada uçan ışık ----

const made = createVelmor($<HTMLCanvasElement>("#sahne"), { auto: !film, calm, ...(film && { random: seeded(7) }) });
if (!made) throw new Error("Bu bilgisayarda WebGL2 yok.");
const velmor = made;
void velmor.enter("spor", { eye: inPage(CORNER), quick: true });
velmor.mood = "waiting";
/** Gözbebeğinin ve modeldeki bir yerin `#ekran` içindeki pikseli */
const pupil = (): P => [(CORNER.x + CORNER.w * 0.45) * unit, (CORNER.y + CORNER.h * 0.5) * unit];
const inModel = ([x, y]: P): P => [model.offsetLeft + x * model.clientWidth, model.offsetTop + y * model.clientHeight];
const flights = new Set<Flight>();
const fly = (from: P, to: P, landed: () => void) => void (calm ? landed() : flights.add(new Flight(screen_, from, to, landed, sharp)));
const watch = () => {
  const { x, y } = screen_.getBoundingClientRect();
  const [a, b] = inModel([0.5, 0.3]);
  velmor.lookAt(x + a, y + b);
};

const trainer = new Trainer({ calm });
trainer.onlight = (kind, at) => fly(inModel(at), pupil(), () => (velmor.feel(kind === "home" ? "greet" : "joy"), velmor.blink()));
/** Göz, altın halkasını modele yollar; model onun içinden doğar. */
function light(): void {
  watch();
  fly(pupil(), inModel(trainer.head), () => trainer.appear(aim() * 0.3));
}

// ---- Seans ----

const NAMES = Object.keys(EXERCISES) as ExerciseId[];
let id: ExerciseId = "squat";
let stage: "work" | "rest" | "paused" = "work";
let view: View = "side";
let reps = 0;
let clean = 0;
let amount = 10;
let sets = [1, 3] as [done: number, all: number];
let restLeft = 0;
let coach = new Coach(id);
let track = new BodyTrack();
let body: Body | undefined;
let verdict: Verdict | undefined;
let clock = 0;
let movedAt = -9;
const aim = () => (view === "front" ? 0 : 80 * (verdict?.facing ?? 1));

const say = (text: string) => $("#soz").replaceChildren(...text.split(" ").flatMap((word, i) => {
  const part = Object.assign(document.createElement("span"), { textContent: word });
  part.style.setProperty("--i", String(i));
  return [part, " "];
}));
const put = (q: string, text: string) => {
  const node = $(q);
  if (node.textContent !== text) node.textContent = text;
};
function board(): void {
  document.body.dataset.asama = stage;
  const resting = stage === "rest";
  put("#sayi h2", resting ? `Sırada: ${EXERCISES[id].name}` : EXERCISES[id].name);
  put("#sayi strong", String(resting ? Math.ceil(restLeft) : id === "plank" ? Math.floor((verdict?.held ?? 0) / 1000) : reps));
  put("#sayi p span", resting ? "saniye dinlenme" : id === "plank" ? "/ 30 saniye" : `/ ${amount} tekrar`);
  if ($("#kutular").childElementCount !== sets[1]) $("#kutular").replaceChildren(...Array.from({ length: sets[1] }, () => document.createElement("i")));
  [...$("#kutular").children].forEach((box, i) => box.classList.toggle("dolu", i < sets[0]));
  put("#ara span", stage === "paused" ? "Sürdür" : "Ara ver");
  put("#bitir span", resting ? "Dinlenmeyi bitir" : "Seti bitir");
  for (const b of document.querySelectorAll<HTMLElement>("#yon button")) b.setAttribute("aria-pressed", String(b.dataset.yon === view));
  for (const b of document.querySelectorAll<HTMLElement>("#deneme button[data-id]")) b.setAttribute("aria-pressed", String(b.dataset.id === id));
}
/** Harekete geçer; `counted` kaldığı yerden sayar. */
function go(next: ExerciseId, counted = 0): void {
  document.body.classList.remove("bitti");
  if (next !== id || stage === "rest") (coach = new Coach(next)), (track = new BodyTrack()), (verdict = body = undefined);
  id = next;
  view = EXERCISES[id].view;
  stage = "work";
  reps = clean = counted;
  person.s = -1.2;
  person.wrong = person.bent = 0;
  board();
}
function rest(next: ExerciseId, title: string, tip: string): void {
  stage = "rest";
  restLeft = 45;
  sets[0] = Math.min(sets[1], sets[0] + 1);
  id = next;
  view = EXERCISES[id].view;
  person.on = false;
  verdict = body = undefined;
  coach = new Coach(next);
  track = new BodyTrack();
  put("#dinlen h2", title);
  put("#dinlen p", tip);
  board();
}

/** Seans biter: yazı hemen gelir, model kendi yerinde vedalaşıp göze döner. */
function end(summary: string): void {
  stage = "rest";
  person.on = false;
  verdict = body = undefined;
  put("#dinlen h2", "Elinize sağlık");
  put("#dinlen p", summary);
  document.body.classList.add("bitti");
  document.body.dataset.asama = "rest";
  trainer.vanish();
}

// ---- Yapay kişi ----

/** `s`: hareketinin kaçıncı saniyesinde · `wrong`: gövdesini ne kadar fazla eğmek istediği (`bent` şimdiki) · `pace`: hızı */
const person = { on: false, s: -1.2, wrong: 0, bent: 0, pace: 1.05 };
const shake = seeded(3);
let sightAt = 0;
/** Saniyede 30 kez: kişi kıpırdar, kamera modelinin vereceği noktalar antrenöre gider. */
function look(dt: number): void {
  sightAt += dt;
  if (sightAt < 1 / 31 || stage !== "work") return;
  const past = sightAt;
  sightAt = 0;
  if (person.on) person.s += past * person.pace;
  person.bent += (person.wrong - person.bent) * (1 - Math.exp(-past / 0.16));
  const phase = id === "plank" ? 0.5 : person.s > 0 && person.on ? tempo(id, person.s) : 0;
  const rig = pose(id, phase, { ...STILL, breath: Math.sin(clock * 1.7), sway: [0.004 * Math.sin(clock * 0.9), 0.005 * Math.sin(clock * 1.3)] });
  // Gövde eğilince kollar da omuzla birlikte gider.
  const before = trunkOf(rig).shoulders;
  rig.lean += person.bent * 27 * phase;
  const after = trunkOf(rig).shoulders;
  for (const i of [0, 1] as const) for (const k of [0, 1, 2] as const) rig.hands[i][k] += after[i][k] - before[i][k];
  const noise = () => (shake() + shake() + shake()) * 0.9 - 1.35;
  const ms = clock * 1000;
  body = track.update(seen(solve(rig), { yaw: view === "side" ? 90 : 0, noise }), ms, ASPECT);
  verdict = coach.update(body, ms, ASPECT);
  if (verdict.event === "rep") (reps++, board(), oncount?.(reps));
  else if (id === "plank") board();
}
let oncount: ((n: number) => void) | undefined;

const fixed = { text: "", place: "", at: -9 };
function drawPerson(): void {
  const g = seenBox.getContext("2d")!;
  const { width: w, height: h } = seenBox;
  g.clearRect(0, 0, w, h);
  if (stage === "rest" || !body || !verdict) return void ($("#duzelt").style.visibility = "hidden");
  const width = Math.min(w, h * ASPECT);
  const area: Area = { x: (w - width) / 2, y: (h - width / ASPECT) / 2, width, height: width / ASPECT };
  const at = drawUser(g, body, verdict, area, 0, clock * 1000);
  const [fault] = verdict.faults;
  if (fault) Object.assign(fixed, { text: fault.text, place: "Sırt", at: clock });
  const box = $("#duzelt");
  const on = !!fault || clock - fixed.at < 1.9;
  box.style.visibility = on ? "visible" : "hidden";
  if (!on) return;
  box.classList.toggle("tamam", !fault);
  put("#duzelt b span", fault ? fixed.place : "Düzeldi");
  put("#duzelt>span", fixed.text);
  if (!at) return;
  // Yazı, yanlış yerin yanında durur; ince kesik çizgi ona bağlar (uygulamadaki `placeFix`).
  const [x, y] = [at[0] / sharp - box.offsetWidth - 80 * unit, at[1] / sharp - box.offsetHeight - 10 * unit];
  box.style.transform = `translate(${seenBox.offsetLeft + x}px,${seenBox.offsetTop + y}px)`;
  g.strokeStyle = WRONG;
  g.lineWidth = 2 * sharp * unit;
  g.setLineDash([4 * sharp * unit, 7 * sharp * unit]);
  g.beginPath();
  const from = [(x + box.offsetWidth + 8) * sharp, (y + box.offsetHeight / 2) * sharp] as const;
  g.moveTo(...from);
  g.quadraticCurveTo(at[0], from[1], ...at);
  g.stroke();
  g.setLineDash([]);
}

// ---- Döngü ----

const cost = { frames: 0, time: 0, worst: 0 };
let owed = 1;
function tick(dt: number): void {
  clock += dt;
  if (stage === "rest" && !document.body.classList.contains("bitti")) {
    restLeft = Math.max(0, restLeft - dt);
    put("#sayi strong", String(Math.ceil(restLeft)));
  }
  look(dt);
  for (const flight of flights) if (flight.step(dt)) flights.delete(flight);
  // Kullanıcı hareketteyken model onunla ilerler, durunca doğrusunu yeniden gösterir (uygulamadaki `drawModel`).
  const v = stage === "work" ? verdict : undefined;
  if (v && v.state !== "away" && EXERCISES[id].unit === "rep" && (v.state === "work" || v.progress > 0.12)) movedAt = clock;
  const lead = v && clock - movedAt < 2.5 ? v.progress : null;
  owed += dt;
  if (owed < 1 / trainer.fps - 0.002) return;
  const began = performance.now();
  trainer.step(Math.min(owed, 0.1), { id, stage, lead, yaw: aim(), fix: v?.faults.flatMap((f): readonly Segment[] => f.limbs) });
  trainer.draw(model.getContext("2d")!, model.width);
  const took = performance.now() - began;
  cost.frames++;
  cost.time += took;
  cost.worst = Math.max(cost.worst, took);
  owed = 0;
  drawPerson();
}

// ---- Deneme düğmeleri ----

const press = (text: string, act: () => void, name?: string) => {
  const b = Object.assign(document.createElement("button"), { type: "button", textContent: text, onclick: act });
  if (name) b.dataset.id = name;
  $("#deneme").append(b);
};
for (const name of NAMES) press(EXERCISES[name].name, () => (go(name), trainer.gone && light(), say("Önce ben göstereyim.")), name);
press("Işıktan doğsun", () => (go(id), light()));
press("Işığa dönsün", () => end("3 hareket, 32 tekrar."));
press("Kişi yapsın", () => ((person.on = !person.on), (person.s = -0.6)));
press("Eğilsin", () => (person.wrong = person.wrong ? 0 : 1));
$("#bitir").onclick = () => (stage === "rest" ? go(id) : rest(NAMES[(NAMES.indexOf(id) + 1) % NAMES.length]!, `${reps} tekrar, ${clean || reps} tanesi temiz`, "Biraz dinlenin, su için."));
$("#ara").onclick = () => ((stage = stage === "paused" ? "work" : "paused"), board());
for (const b of document.querySelectorAll<HTMLElement>("#yon button")) b.onclick = () => ((view = b.dataset.yon as View), board());

if (film) {
  type Plan = [at: number, act: () => void][];
  const FILMS: Record<string, { length: number; plan: Plan }> = {
    /** Doğuş, gösterme, birlikte yapma, düzeltme, dinlenme */
    birlikte: {
      length: 20,
      plan: [
        [0, () => (go("squat", 8), (sets = [1, 3]), board(), say("Efendim, size birini getiriyorum."))],
        [0.5, light],
        [2.7, () => say("Önce o göstersin, sonra birlikte.")],
        [6.2, () => ((person.on = true), (person.s = -0.2))],
        [6.6, () => say("Güzel, sizinle birlikte iniyor.")],
        [10.3, () => (person.wrong = 1)],
        [11.5, () => ((person.pace = 0.12), say("Göğsü biraz yukarı, yere bakmayın."))],
        [12.7, () => (person.wrong = 0)],
        [13.4, () => (person.pace = 1.05)],
        [14.5, () => (rest("curl", "10 tekrar, 9 tanesi temiz", "Sonrakinde göğsünüzü dik tutun. Biraz dinlenin, su için."), velmor.feel("joy"), say("Kaçmadınız, bunu yazıyorum."))],
      ],
    },
    /** Hareketten harekete ve seansın sonu */
    gecis: {
      length: 20,
      plan: [
        [0, () => (rest("curl", "10 tekrar, hepsi temiz", "Biraz dinlenin, su için."), (sets = [2, 3]), (restLeft = 3), board(), say("Hazırsanız ağırlıklara geçiyoruz."))],
        [1.6, () => (go("curl", 11), (amount = 12), board())],
        [3.5, () => ((person.on = true), (person.s = 0))],
        [4.2, () => say("Dirsekler gövdede. Tam böyle.")],
        [7.3, () => ((person.on = false), go("pushup", 9), (amount = 10), board(), say("Şimdi yere. Halı sizi özlemişti."))],
        [10.5, () => ((person.on = true), (person.s = 0))],
        [14, () => (end("3 hareket, 32 tekrar. Geçen haftadan 6 fazla."), say("Bugünlük bu kadar efendim. Koltuk sizi bekliyor."))],
      ],
    },
  };
  const { plan, length } = FILMS[query.get("konu") ?? "birlikte"]!;
  const born = new Map<Animation, number>();
  // Film başlamadan göz köşesine yerleşmiş olur.
  for (let i = 0; i < 200; i++) velmor.step(1 / 60);
  if (query.get("konu") === "gecis") {
    // İkinci film dinlenmenin ortasında başlar.
    const { onlight } = trainer;
    trainer.onlight = undefined;
    trainer.appear();
    for (let i = 0; i < 660; i++) trainer.step(1 / 60, { id: "curl", stage: i < 220 ? "work" : "rest", lead: i < 220 ? 0 : null, yaw: 0 });
    trainer.onlight = onlight;
  }
  const step = async (dt: number) => {
    while (plan[0] && plan[0][0] <= clock) plan.shift()![1]();
    velmor.step(dt);
    tick(dt);
    await Promise.resolve();
    for (const a of document.getAnimations()) {
      if (!born.has(a)) born.set(a, clock);
      a.pause();
      a.currentTime = (clock - born.get(a)!) * 1000;
      const end = a.effect!.getComputedTiming().endTime as number;
      if ((a.currentTime as number) >= end) a.finish();
    }
  };
  Object.assign(window, { film: { step, length, velmor, trainer, clock: () => clock } });
} else {
  addEventListener("resize", () => (fit(), velmor.sit({ eye: inPage(CORNER) })));
  addEventListener("keydown", (e: KeyboardEvent) => {
    if (e.key === "h" || e.key === "H") document.body.classList.toggle("sade");
  });
  let last = performance.now();
  const loop = (now: number) => {
    // Arka planda kalan sekme dönünce aradaki süre bir anda geçmez.
    tick(Math.min(0.1, (now - last) / 1000));
    last = now;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  go("squat");
  say("Önce o göstersin, sonra birlikte.");
  if (!query.has("dur")) setTimeout(light, calm ? 0 : 900);
}
Object.assign(window, { salon: { go, rest, light, person, trainer, velmor, cost, stage: (s: typeof stage) => ((stage = s), board()) } });
