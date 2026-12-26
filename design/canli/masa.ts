/** Yüzen kürenin ve Pilot imlecinin deneme sayfası: taklit bir masaüstü. Uygulamaya taşınmaz. */
import page from "./imlec.html";
import { clamp, mix, smooth } from "./look";
import { ORB, OrbFace, type OrbPhase, type OrbTask } from "./orb";
import { flight, FLIGHT_MS, type Flight, type Spot } from "./pilot";

const $ = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)!;
const query = new URLSearchParams(location.search);
const film = query.has("film");
document.body.classList.toggle("film", film);
const wait = (ms: number) => (film ? new Promise<void>((ok) => later.push([clock + ms / 1000, ok])) : new Promise<void>((ok) => setTimeout(ok, ms)));
let clock = 0;
const now = () => (film ? clock * 1000 : performance.now());
const later: [number, () => void][] = [];

// ---- Küre: yalnızca hareket varken, saniyede 12 kez çizilir ----

const orb = new OrbFace();
orb.calm = !film && matchMedia("(prefers-reduced-motion: reduce)").matches;
const home = $("#kure");
const [small, large] = [$<HTMLCanvasElement>("#kure canvas"), $<HTMLCanvasElement>("#yakin")];
/** Çizimin çözünürlüğü: gerçek boyda ekranınki, filmde yaklaşınca yaklaşma kadar */
let sharp = devicePixelRatio;
let phase: OrbPhase = "waiting";
/** Hâlin başladığı an: taklit ses oradan başlar. */
let since = 0;
/** Ölçüm: çizim sayısı ve toplam süresi (ms) */
const cost = { frames: 0, time: 0 };
function paint(): void {
  const size = Math.round(ORB.size * sharp);
  if (small.width !== size) small.width = small.height = size;
  orb.draw(small.getContext("2d")!, size);
  if (!film && !query.has("sade")) orb.draw(large.getContext("2d")!, large.width);
}
function voice(t: number): number {
  const phrase = Math.min(1, Math.max(0, Math.sin(t * 1.45 + 0.6) * 3 + 1.9));
  return phrase * Math.abs(Math.sin(t * 13.2 + Math.sin(t * 3.1) * 2)) ** 0.7 * (0.62 + 0.38 * Math.sin(t * 5.3 + 1));
}
let beat: ReturnType<typeof setInterval> | undefined;
function draw(): boolean {
  const began = performance.now();
  const rested = orb.frame(phase === "speaking" || phase === "hearing" ? voice(now() / 1000 - since + 0.2) : 0);
  paint();
  cost.time += performance.now() - began;
  cost.frames++;
  return rested;
}
/** Yeni haberle uyanır; küre dinlenince saat durur. */
let resting = false;
function wake(): void {
  resting = false;
  if (film || beat) return;
  const tick = () => {
    if (!draw()) return;
    clearInterval(beat);
    beat = undefined;
  };
  beat = setInterval(tick, 1000 / ORB.frames);
  tick();
}
function tell(next: OrbPhase): void {
  orb.tell((phase = next));
  since = now() / 1000;
  wake();
}
function work(task: OrbTask): void {
  orb.work(task);
  wake();
}
function show(on: boolean): void {
  orb.show(on);
  wake();
}
/** Kürenin masaüstündeki yeri */
const HOME = { x: 1262, y: 690 };
const at = { ...HOME };
function put(x: number, y: number): void {
  Object.assign(at, { x, y });
  home.style.transform = `translate(${x - ORB.size / 2}px,${y - ORB.size / 2}px)`;
}

put(HOME.x, HOME.y);

// ---- Pilot'un imleci ----

const host = $("#imlec").attachShadow({ mode: "open" });
const parsed = new DOMParser().parseFromString(page, "text/html");
const sheet = new CSSStyleSheet();
sheet.replaceSync(parsed.querySelector("style")!.textContent!.replaceAll(":root", ":host").replace(/html,body\{[^}]*\}/, ""));
host.adoptedStyleSheets = [sheet];
const cursor = document.createElement("div");
cursor.append(document.importNode(parsed.querySelector("svg")!, true));
cursor.hidden = true;
host.append(cursor);
let tip: Spot | undefined;
let trip: { path: Flight; from: number; done: () => void } | undefined;
const seat = (p: Spot) => ($("#imlec").style.transform = `translate(${p.x}px,${p.y}px)`);
function pose(name: string): void {
  cursor.className = "";
  void cursor.getBoundingClientRect();
  cursor.className = name;
}
/** Göz imleci izler; yakına daha az, uzağa daha çok döner. */
function follow(p: Spot): void {
  const [x, y] = [p.x - at.x, p.y - at.y];
  const far = Math.hypot(x, y) + 160;
  orb.look({ x: x / far, y: y / far });
  resting = false;
}
function carry(now: number): void {
  if (!trip) return;
  const part = clamp((now - trip.from) / FLIGHT_MS);
  seat(trip.path.at(part));
  if (part < 1) return;
  const { done } = trip;
  trip = undefined;
  done();
}
async function fly(to: Spot, kind = ""): Promise<void> {
  const start = tip ?? { x: at.x, y: at.y };
  const path = flight(start, to);
  cursor.hidden = false;
  cursor.style.setProperty("--from", `${path.from}deg`);
  cursor.style.setProperty("--to", `${path.to}deg`);
  seat(start);
  pose(`fly ${kind}`);
  tip = to;
  await new Promise<void>((done) => {
    trip = { path, from: now(), done };
    const move = () => (carry(now()), trip && requestAnimationFrame(move));
    if (!film) requestAnimationFrame(move);
  });
}
/** Küreden çıkar: kenarda dolanan ışık imleç olur. */
async function launch(to: Spot): Promise<void> {
  const off = orb.send();
  tip = { x: at.x + off.x, y: at.y + off.y };
  follow(to);
  wake();
  await fly(to, "spark");
}
async function back(): Promise<void> {
  follow({ x: at.x + (tip!.x - at.x) * 0.3, y: at.y + (tip!.y - at.y) * 0.3 });
  await fly({ x: at.x, y: at.y }, "home");
  cursor.hidden = true;
  tip = undefined;
  orb.take();
  wake();
}
const press = (kind = "") => pose(`press ${kind}`);

// ---- Taklit belge ----

const field = $("#ad");
const name = $("#ad b");
const save = $("#kaydet");
const spotOf = (el: Element, x = 0.5, y = 0.5): Spot => {
  const [box, world] = [el.getBoundingClientRect(), $("#dunya").getBoundingClientRect()];
  const k = world.width / 1440;
  return { x: (box.left + box.width * x - world.left) / k, y: (box.top + box.height * y - world.top) / k };
};
async function write(text: string): Promise<void> {
  field.className = "secili";
  name.className = "hepsi";
  await wait(160);
  name.className = "";
  for (let i = 1; i <= text.length; i++) {
    name.textContent = text.slice(0, i);
    const end = spotOf(name, 1, 0.86);
    seat((tip = { x: end.x + 3, y: end.y }));
    await wait(58);
  }
  $("#baslik").textContent = text;
}
async function scroll(by: number): Promise<void> {
  const paper = $("#kagit > div");
  const start = Number(paper.style.getPropertyValue("--kay") || 0);
  // Sayfa, imlecin her dalışında bir adım kayar.
  for (const [i, lag] of [150, 170].entries()) {
    await wait(lag);
    for (let n = 1; n <= 9; n++) {
      paper.style.setProperty("--kay", String(mix(start + by * i, start + by * (i + 1), 1 - (1 - n / 9) ** 3)));
      await wait(1000 / 60);
    }
  }
}
function clean(): void {
  name.textContent = $("#baslik").textContent = "Adsız belge";
  field.className = save.className = "";
  save.textContent = "Kaydet";
  $("#kagit > div").style.setProperty("--kay", "0");
}
async function pilot(): Promise<void> {
  clean();
  tell("thinking");
  await wait(900);
  await launch(spotOf(field, 0.1));
  pose("type");
  await write("Ocak raporu");
  await wait(180);
  field.className = "";
  follow(spotOf(save));
  await fly(spotOf(save));
  press();
  await wait(80);
  save.className = "basik";
  await wait(110);
  save.className = "tamam";
  save.textContent = "Kaydedildi";
  await wait(520);
  follow(spotOf($("#kagit"), 0.6));
  await fly(spotOf($("#kagit"), 0.6));
  pose("down");
  await scroll(150);
  await wait(420);
  await back();
  tell("waiting");
  await wait(180);
  work("done");
}

// ---- Kullanıcının eli ----

let grip: { x: number; y: number; moved: boolean } | undefined;
const drag = (x: number, y: number) => (orb.drag(x, y), wake());
if (!film) {
  let last = { x: 0, y: 0 };
  home.addEventListener("pointerdown", (e) => {
    grip = { x: e.clientX - at.x, y: e.clientY - at.y, moved: false };
    last = { x: e.clientX, y: e.clientY };
    home.setPointerCapture(e.pointerId);
    orb.press(true);
    wake();
  });
  let still: ReturnType<typeof setTimeout> | undefined;
  home.addEventListener("pointermove", (e) => {
    if (!grip) {
      orb.look({ x: (e.offsetX - 38) / 38, y: (e.offsetY - 38) / 38 });
      return wake();
    }
    grip.moved ||= Math.hypot(e.clientX - grip.x - at.x, e.clientY - grip.y - at.y) > 5;
    if (!grip.moved) return;
    put(e.clientX - grip.x, e.clientY - grip.y);
    // Bir resimde alınan yol
    drag((e.clientX - last.x) * 2.5, (e.clientY - last.y) * 2.5);
    last = { x: e.clientX, y: e.clientY };
    clearTimeout(still);
    still = setTimeout(() => drag(0, 0), 90);
  });
  home.addEventListener("pointerup", () => {
    const click = !grip?.moved;
    grip = undefined;
    orb.press(false);
    drag(0, 0);
    if (click) tell(phase === "waiting" || phase === "off" ? "hearing" : phase === "hearing" ? "thinking" : phase === "thinking" ? "speaking" : "waiting");
  });
  home.addEventListener("pointerleave", () => (orb.look(), wake()));
  const button = (text: string, act: () => void) => $("#deneme").append(Object.assign(document.createElement("button"), { type: "button", textContent: text, onclick: act }));
  const phases: Record<OrbPhase, string> = { waiting: "Bekleme", hearing: "Dinleme", thinking: "Düşünme", speaking: "Konuşma", off: "Mikrofon kapalı", lost: "Mikrofona ulaşamıyor" };
  for (const p of Object.keys(phases) as OrbPhase[]) button(phases[p], () => tell(p));
  const tasks: Record<OrbTask, string> = { remind: "Hatırlatma", ask: "Onay isteme", yes: "Onaylandı", no: "Vazgeçildi", done: "İş bitti" };
  for (const t of Object.keys(tasks) as OrbTask[]) button(tasks[t], () => work(t));
  let seen = true;
  button("Göster / gizle", () => show((seen = !seen)));
  button("Pilot", () => void pilot());
  button("Çift tık", () => press("double"));
  button("Sağ tık", () => press("right"));
  button("Kaybol", () => pose("gone"));
  const fit = () => ($("#dunya").style.transform = `scale(${Math.max(innerWidth / 1440, innerHeight / 900)})`);
  if (query.has("sigdir")) fit();
  wake();
  Object.assign(window, { deneme: { orb, tell, work, show, pilot, press, pose, fly, launch, back, cost, beating: () => !!beat } });
}

// ---- Film ----

if (film) {
  const mouse = $("#fare");
  const point = (x: number, y: number) => (mouse.style.transform = `translate(${x}px,${y}px)`);
  const say = (small_: string, words = "") => {
    $("#yazi small").textContent = small_;
    $("#yazi p").textContent = words;
  };
  /** Kamera: gösterdiği yerin ortası ve eni; kenardan taşmaz. */
  type Shot = readonly [x: number, y: number, wide: number];
  const WHOLE: Shot = [720, 450, 1440];
  const CLOSE: Shot = [HOME.x, HOME.y, 320];
  const PEN: Shot = [430, 190, 540];
  const SAVE: Shot = [880, 190, 540];
  const PAPER: Shot = [660, 390, 860];
  const cuts: { shot: Shot; from: number; time: number }[] = [{ shot: CLOSE, from: 0, time: 0 }];
  const look = (shot: Shot, time: number) => cuts.push({ shot, from: clock, time });
  const camera = () => {
    let view: number[] = [...cuts[0]!.shot];
    for (const { shot, from, time } of cuts) {
      const k = time ? smooth((clock - from) / time) : 1;
      view = view.map((v, i) => mix(v, shot[i]!, k));
    }
    const [x, y, wide] = view as [number, number, number];
    const high = (wide * 900) / 1440;
    const [cx, cy] = [clamp(x, wide / 2, 1440 - wide / 2), clamp(y, high / 2, 900 - high / 2)];
    const k = innerWidth / wide;
    $("#dunya").style.transform = `translate(${innerWidth / 2 - cx * k}px,${innerHeight / 2 - cy * k}px) scale(${k})`;
    // Gerçek boyda gerçek çözünürlük, yaklaşınca keskin
    const want = k < 1.06 ? 1 : Math.ceil(k);
    if (want !== sharp) {
      sharp = want;
      paint();
    }
  };
  const scenes = async () => {
    const pause = (s: number) => wait(s * 1000);
    point(HOME.x - 165, HOME.y - 225);
    say("Küre belirir");
    orb.show(false);
    for (let i = 0; i < 9; i++) orb.frame();
    paint();
    await pause(0.5);
    show(true);
    await pause(1.35);
    say("Dinler", "“Velmor, adını Ocak raporu yap ve kaydet.”");
    tell("hearing");
    await pause(1.75);
    say("Düşünür: ışığı kenarda dolanır");
    tell("thinking");
    await pause(0.75);
    look(WHOLE, 0.75);
    await pause(0.8);
    say("Işığı fırlar, Pilot’un imleci olur; göz onu izler");
    look(PEN, 0.9);
    await launch(spotOf(field, 0.1));
    pose("type");
    await pause(0.12);
    say("Yazarken dolma kalemdir");
    await write("Ocak raporu");
    await pause(0.25);
    field.className = "";
    follow(spotOf(save));
    say("Tıklarken kanatlarını kırpar");
    look(SAVE, 0.55);
    await fly(spotOf(save));
    press();
    await pause(0.08);
    save.className = "basik";
    await pause(0.1);
    save.className = "tamam";
    save.textContent = "Kaydedildi";
    await pause(0.5);
    say("Kaydırırken dalar");
    look(PAPER, 0.6);
    follow(spotOf($("#kagit"), 0.6, 0.42));
    await fly(spotOf($("#kagit"), 0.6, 0.42));
    pose("down");
    await scroll(150);
    look(CLOSE, 0.8);
    await pause(0.22);
    say("Işık eve döner");
    await back();
    tell("waiting");
    await pause(0.3);
    say("İş bitti");
    work("done");
    await pause(1.2);
    say("Konuşur: altın halka sesidir", "“Ocak raporu hazır efendim. Şubat kendini yazmayacak ama.”");
    tell("speaking");
    await pause(2.1);
    tell("waiting");
    await pause(0.75);
    say("Hatırlatır");
    work("remind");
    await pause(2.05);
    say("Sorar, cevabı bekler", "“On iki dosya çöpe gidecek. Onaylıyor musunuz?”");
    work("ask");
    await pause(1.7);
    say("Vazgeçilince", "“Kalsın.”");
    work("no");
    await pause(1.25);
    say("Sürüklenince");
    look([HOME.x - 50, HOME.y - 20, 440], 0.5);
    await pull();
    look(CLOSE, 0.5);
    await pause(0.35);
    say("Mikrofon kapanınca uyuklar");
    tell("off");
    await pause(1.35);
    say("Oyun açılınca çekilir");
    show(false);
    await pause(1);
  };
  /** Kullanıcı küreyi tutar, bir kavisle çeker, bırakır. */
  const pull = async () => {
    const [from, to] = [{ x: HOME.x - 165, y: HOME.y - 225 }, { x: HOME.x + 4, y: HOME.y + 10 }];
    for (let i = 1; i <= 24; i++) {
      const k = smooth(i / 24);
      point(mix(from.x, to.x, k), mix(from.y, to.y, k));
      if (i === 12) orb.look({ x: -0.6, y: -0.8 });
      if (i > 12) resting = false;
      await wait(1000 / 60);
    }
    orb.press(true);
    resting = false;
    await wait(130);
    orb.look();
    orb.press(false);
    const steps = 54;
    let last: Spot = HOME;
    for (let i = 1; i <= steps; i++) {
      const k = smooth(i / steps);
      const a = Math.PI * 2 * k;
      const spot = { x: HOME.x - 62 * (1 - Math.cos(a)), y: HOME.y - 52 * Math.sin(a) };
      put(spot.x, spot.y);
      point(spot.x + 4, spot.y + 10);
      // Kürenin bir resimde aldığı yol
      if (i % 5 === 0) {
        orb.drag(spot.x - last.x, spot.y - last.y);
        last = spot;
      }
      resting = false;
      await wait(1000 / 60);
    }
    orb.drag(0, 0);
    resting = false;
    for (let i = 1; i <= 24; i++) {
      const k = smooth(i / 24);
      point(mix(to.x, from.x, k), mix(to.y, from.y, k));
      await wait(1000 / 60);
    }
  };
  const born = new Map<Animation, number>();
  let count = 0;
  let started = false;
  let ended = false;
  const step = async (dt: number) => {
    if (!started) {
      started = true;
      void scenes().then(() => (ended = true));
    }
    clock += dt;
    carry(clock * 1000);
    for (const item of later.filter(([when]) => when <= clock + 1e-6)) {
      later.splice(later.indexOf(item), 1);
      item[1]();
    }
    // Bir söz bitince sıradaki satırlar hemen çalışsın.
    for (let i = 0; i < 6; i++) await Promise.resolve();
    camera();
    if (count++ % Math.round(1 / dt / ORB.frames) === 0 && !resting) resting = draw();
    for (const a of [...document.getAnimations(), ...host.getAnimations()]) {
      if (!born.has(a)) born.set(a, clock);
      a.pause();
      a.currentTime = (clock - born.get(a)!) * 1000;
    }
  };
  Object.assign(window, { film: { step, length: 23.4, clock: () => clock, ended: () => ended, cost } });
}
