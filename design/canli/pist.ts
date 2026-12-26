/**
 * Oyun sonunun deneme sayfası: uygulamanın Balon oyunu, kamera yerine yapay bir elle son saniyelerini oynar; sonra puan
 * eski rekorun ipine koşar (`tape.ts`). Uygulamaya taşınmaz.
 */
import { durus, yerlestir } from "../../src/camera/isikli-el";
import { LightHands } from "../../src/camera/light";
import { Balon } from "../../src/oyun/balon";
import { Skill, type Hand, type Input, type Vec } from "../../src/oyun/kit";
import { Effects } from "../../src/oyun/resim";
import type { Box } from "./doors";
import { clamp, smooth } from "./look";
import { seeded } from "./paint";
import { Finish } from "./tape";
import { createVelmor } from "./velmor";

const $ = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)!;
const query = new URLSearchParams(location.search);
const film = query.has("film");
document.body.classList.toggle("film", film);
document.body.classList.toggle("sade", query.has("sade"));
const calm = query.has("sakin") || (!film && matchMedia("(prefers-reduced-motion: reduce)").matches);
document.body.classList.toggle("dingin", calm);

const [field, over] = [$<HTMLCanvasElement>("#alan"), $<HTMLCanvasElement>("#eller")];
const sharp = film ? Number(query.get("keskin") ?? 1) : Math.min(1, 720 / innerHeight);
let unit = 1;
function fit(): void {
  unit = Math.min(innerWidth / 1440, innerHeight / 900);
  for (const c of [field, over]) [c.width, c.height] = [Math.round(innerWidth * sharp), Math.round(innerHeight * sharp)];
}
fit();
const boxOf = (el: Element): Box => {
  const { x, y, width: w, height: h } = el.getBoundingClientRect();
  return { x, y, w, h };
};
/** Rakamların mürekkebinin kutusu: ip satıra değil rakama değer. Tuval rakamı eski biçimiyle ölçer; boyları büyük harfinkidir. */
const pen = document.createElement("canvas").getContext("2d")!;
function inkOf(el: HTMLElement): Box {
  const { x, y, w, h } = boxOf(el);
  const { fontWeight, fontSize, fontFamily } = getComputedStyle(el);
  pen.font = `${fontWeight} ${fontSize} ${fontFamily}`;
  const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down, actualBoundingBoxAscent: high } = pen.measureText("H");
  const edge = parseFloat(fontSize) * 0.045;
  return { x: x + edge, y: y + (h - up - down) / 2 + up - high, w: w - edge * 2, h: high };
}

// ---- Göz ----

const made = createVelmor($<HTMLCanvasElement>("#sahne"), { auto: !film, calm, ...(film && { random: seeded(7) }) });
if (!made) throw new Error("Bu bilgisayarda WebGL2 yok.");
const velmor = made;
void velmor.enter("oyun", { eye: boxOf($("#goz")), quick: true });
velmor.mood = "waiting";

// ---- Oyun ----

let random = seeded(11);
let round = new Balon(new Skill(0.62), random);
let effects = new Effects();
let playing = false;
let clock = 0;
let endedAt = 0;
let best = 0;
let finish: Finish | undefined;

/** Yapay el: en yakın balona uzanır; `aim` parmak uçlarının ortası, birimi pencere boyu */
const hand = { x: 1, y: 0.7, vx: 0, vy: 0, turn: 0, goal: undefined as Vec | undefined };
const OPEN = durus("open");
const lights = new LightHands(0, false);
function reach(dt: number): Hand {
  const { balloons } = round;
  const width = innerWidth / innerHeight;
  let goal: Vec = { x: width * 0.62, y: 0.62 };
  if (playing) {
    // Uzaktakini bırakır: süre bitince ekranda birkaç balon kalsın.
    const near = balloons.filter((b) => b.kind !== "spiky" && b.y < 0.86 && b.y > 0.12 && Math.hypot(b.x - hand.x, b.y - hand.y) < 0.62);
    const pick = near.sort((a, b) => Math.hypot(a.x - hand.x, a.y - hand.y) - Math.hypot(b.x - hand.x, b.y - hand.y))[0];
    if (pick) goal = { x: pick.x, y: pick.y - pick.up * 0.12 };
  } else goal = { x: hand.x + 0.02, y: 1.7 };
  const k = playing ? 74 : 30;
  hand.vx += ((goal.x - hand.x) * k - 2 * Math.sqrt(k) * 0.8 * hand.vx) * dt;
  hand.vy += ((goal.y - hand.y) * k - 2 * Math.sqrt(k) * 0.8 * hand.vy) * dt;
  const [dx, dy] = [hand.vx * dt, hand.vy * dt];
  hand.x += dx;
  hand.y += dy;
  hand.turn += (clamp(hand.vx * 0.16, -0.4, 0.4) - hand.turn) * (1 - Math.exp(-dt / 0.09));
  // Orta parmağın ucu gidilen yerdedir; bilek altında kalır.
  const size = 0.135;
  const points = yerlestir(OPEN, hand.x - Math.sin(hand.turn) * size * 1.6, hand.y + Math.cos(hand.turn) * size * 1.6, size, { don: hand.turn, ters: true });
  const tips = [4, 8, 12, 16, 20].map((i) => points[i]!);
  return { id: 1, x: points[8]!.x, y: points[8]!.y, dx, dy, speed: Math.hypot(dx, dy) / (dt || 1), down: false, pressed: false, released: false, late: 0, touch: [...tips, points[9]!], points, open: [true, true, true, true, true], sure: 1, lost: hand.y > 1.4 };
}
/** Oyunu son `left` saniyesinden, bu puanla başlatır. `left` verilmezse oyun baştan başlar. */
function play(left: number | undefined, score: number, record: number, seed = 11, level = 0.62): void {
  random = seeded(seed);
  round = new Balon(new Skill(level), random);
  effects = new Effects();
  // Çubuğa dönen ip, yeni oyunun ilk anında söner.
  if (!leaving) velmor.guest = undefined;
  // Geçiş sürerken başka yere gidilirse bekleyen oyun başlamaz.
  if (finish) finish.onleft = undefined;
  finish = undefined;
  velmor.hide();
  best = record;
  playing = true;
  document.body.classList.remove("indi", "gidiyor");
  document.body.classList.toggle("yeni", leaving);
  document.body.dataset.asama = "oyun";
  for (const d of $("#toplam").children) (d as HTMLElement).style.transform = "";
  Object.assign(hand, { x: 1, y: left ? 0.6 : 1.7, vx: 0, vy: 0 });
  if (left) {
    // Ekranda balonlar varken başlar.
    Object.assign(round, { time: round.length - left - 5 });
    for (let i = 0; i < 300; i++) step(1 / 60);
  }
  round.score = score;
  round.effects.length = round.sounds.length = 0;
  hud();
}
function step(dt: number): Hand {
  const it = reach(dt);
  if (!round.over) round.step({ now: clock * 1000, dt, width: innerWidth / innerHeight, hands: [it] } satisfies Input);
  return it;
}
let shown = -1;
function hud(): void {
  if (round.score !== shown) $("#puan b").textContent = String((shown = round.score));
  const times = round.times > 1 ? `×${round.times}` : "";
  if ($("#puan span").textContent !== times) $("#puan span").textContent = times;
  $("#sure i").style.transform = `scaleX(${(round.left / round.length).toFixed(3)})`;
}

// ---- Son ----

function end(score = round.score): void {
  playing = leaving = false;
  endedAt = clock;
  const from = inkOf($("#puan b"));
  const bar = boxOf($("#sure"));
  const won = score > best;
  $("#sonuc h2").textContent = won && best ? "Yeni rekor!" : won ? "İlk rekorunuz!" : "Süre bitti";
  $("#sonuc .satir").textContent = [best && (won ? `Eskisi ${best} idi` : `Rekorunuz ${best}`), round.bestChain > 2 && `Art arda en çok ${round.bestChain}`].filter(Boolean).map((x) => `${x}.`).join(" ");
  $("#eski b").textContent = String(best || score);
  const digits = [...String(score)].map((text) => Object.assign(document.createElement("span"), { textContent: text }));
  $("#toplam").setAttribute("aria-label", String(score));
  $("#toplam").replaceChildren(...digits);
  document.body.dataset.asama = "son";
  const eye = boxOf($("#goz"));
  const inks = digits.map(inkOf);
  digits.forEach((d, i) => (d.style.transformOrigin = `50% ${inks[i]!.y + inks[i]!.h - boxOf(d).y}px`));
  const run = new Finish({ bar, from, digits: inks, eye: { x: eye.x + eye.w * 0.45, y: eye.y + eye.h * 0.5 }, level: eye.y + eye.h + 18 * unit, w: innerWidth, tag: boxOf($("#eski")).w, score, best });
  finish = run;
  run.onwake = () => velmor.wakeAt(eye);
  run.onsnap = () => velmor.feel("thrill");
  run.onland = () => {
    document.body.classList.add("indi");
    if (won) velmor.feel("joy");
    else velmor.blink();
  };
  const show = () => {
    run.digits.forEach(({ x, y, sx, sy, skew }, i) => (digits[i]!.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) skewX(${skew.toFixed(4)}rad) scale(${sx.toFixed(4)},${sy.toFixed(4)})`));
    const { x, y, turn, show } = run.label;
    const page = $("#ekran").getBoundingClientRect();
    Object.assign($("#eski").style, { opacity: String(show), transform: `translate(${(x - page.x).toFixed(1)}px,${(y - page.y - 11 * unit).toFixed(1)}px) rotate(${turn.toFixed(3)}rad)` });
  };
  if (calm) run.settle();
  show();
  // Yazı ışığa bağlı kalmasın: çizim durursa sonuç yine görünür.
  if (!film) setTimeout(() => finish === run && !document.body.classList.contains("indi") && (run.settle(), show()), 3000);
  velmor.guest = (wire, dt) => {
    const going = run.step(dt);
    if (going) show();
    if (going && !leaving && clock - endedAt < 1.9) velmor.lookAt(run.head.x, run.head.y);
    else velmor.lookAway();
    run.draw(wire);
    if (run.over) {
      leaving = false;
      velmor.guest = undefined;
    }
    return going;
  };
}
/** Yeniden oyna: ip süre çubuğuna döner, yazılar ve göz çekilir; çubuk yerine varınca oyun başlar. */
let leaving = false;
function again(next: () => void): void {
  if (!finish || calm) return next();
  leaving = true;
  document.body.classList.add("gidiyor");
  velmor.hide();
  finish.onleft = next;
  finish.leave(boxOf($("#sure")));
}

// ---- Döngü ----

const g = field.getContext("2d")!;
const h = over.getContext("2d")!;
function tick(dt: number): void {
  clock += dt;
  const it = step(dt);
  const { width: w, height: high } = field;
  const gone = playing ? 0 : clamp((clock - endedAt) / 0.32);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, w, high);
  if (gone < 1) {
    g.setTransform(high, 0, 0, high, 0, 0);
    effects.add(round.effects.splice(0));
    round.sounds.length = 0;
    round.draw(g);
    effects.draw(g, dt);
  }
  // Oyun biter bitmez balonlar bırakılmış gibi yukarı kaçar.
  field.style.opacity = String(1 - smooth(gone));
  field.style.transform = `translateY(${(-9 * gone * gone).toFixed(2)}vh)`;
  h.setTransform(1, 0, 0, 1, 0, 0);
  h.clearRect(0, 0, w, high);
  h.setTransform(high, 0, 0, high, 0, 0);
  lights.draw(h, it.lost ? [] : [{ id: 1, points: it.points, pinch: false, faint: false }], clock * 1000);
  if (!playing) return;
  hud();
  if (round.over) end();
}

// ---- Deneme düğmeleri ----

const SCENES: Record<string, () => void> = {
  "Yeni rekor": () => play(2, 440, 420),
  "Kıl payı": () => play(2, 404, 460, 23),
  "Uzak kaldı": () => play(2, 130, 460, 5),
  "Eşit": () => (play(0.4, 0, 460, 3), (round.score = 460)),
  "İlk rekor": () => play(2, 188, 0, 31),
  "Dört haneli": () => play(2, 1236, 990, 8),
};
for (const [text, act] of Object.entries(SCENES)) $("#deneme").append(Object.assign(document.createElement("button"), { type: "button", textContent: text, onclick: act }));

if (film) {
  /** Ne zaman ne olur; `cut` araya kararma koyar: süre atlanmıştır. */
  type Plan = [at: number, act: () => void, cut?: true][];
  const FILMS: Record<string, { length: number; plan: Plan }> = {
    son: {
      length: 17.8,
      plan: [
        [0, () => play(3, 410, 420, 430, 0.86)],
        [6.3, () => again(() => play(undefined, 0, 433, 126, 0.86))],
        [8.2, () => play(1.6, 419, 433, 816, 0.86), true],
        [13, () => play(1.6, 186, 0, 675, 0.86), true],
      ],
    },
    rekor: { length: 6, plan: [[0, () => play(1, 440, 420)]] },
    yeniden: { length: 5, plan: [[0, () => play(0.4, 440, 420)], [2.8, () => again(() => play(undefined, 0, 440, 126, 0.86))]] },
    ipten: { length: 5, plan: [[0, () => play(0.4, 404, 460, 23)], [2.8, () => again(() => play(undefined, 0, 460, 126, 0.86))]] },
    kil: { length: 5, plan: [[0, () => play(0.6, 404, 460, 23)]] },
    ilk: { length: 5, plan: [[0, () => play(0.6, 188, 0, 31)]] },
    esit: { length: 5, plan: [[0, SCENES["Eşit"]!]] },
    uzak: { length: 5, plan: [[0, () => play(0.6, 130, 460, 5)]] },
    dort: { length: 5, plan: [[0, () => play(0.6, 1236, 990, 8)]] },
  };
  const { plan, length } = FILMS[query.get("konu") ?? "son"]!;
  const cuts = plan.filter(([, , cut]) => cut).map(([at]) => at);
  const born = new Map<Animation, number>();
  for (let i = 0; i < 240; i++) velmor.step(1 / 60);
  velmor.hide();
  for (let i = 0; i < 60; i++) velmor.step(1 / 60);
  const next = async (dt: number) => {
    while (plan[0] && plan[0][0] <= clock + 1e-6) plan.shift()![1]();
    velmor.step(dt);
    tick(dt);
    const near = Math.min(...cuts.map((at) => Math.abs(clock - at)), 9);
    $("#perde").style.opacity = String(1 - smooth(near / 0.22));
    await Promise.resolve();
    for (const a of document.getAnimations()) {
      if (!born.has(a)) born.set(a, clock);
      a.pause();
      a.currentTime = (clock - born.get(a)!) * 1000;
      const last = a.effect!.getComputedTiming().endTime as number;
      if ((a.currentTime as number) >= last) a.finish();
    }
  };
  Object.assign(window, { film: { step: next, length, velmor, clock: () => clock, finish: () => finish } });
} else {
  addEventListener("resize", fit);
  addEventListener("keydown", (e: KeyboardEvent) => {
    if (e.key === "h" || e.key === "H") document.body.classList.toggle("sade");
  });
  let turn = 0;
  $(".yeniden").onclick = () => again(Object.values(SCENES)[(turn = (turn + 1) % 6)]!);
  let last = performance.now();
  const loop = (now: number) => {
    tick(Math.min(0.06, (now - last) / 1000));
    last = now;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  play(5, 432, 420);
}
Object.assign(window, { pist: { play, step, again, end, velmor, scenes: SCENES, finish: () => finish, round: () => round } });
