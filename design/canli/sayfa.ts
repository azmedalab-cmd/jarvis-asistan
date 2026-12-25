/** Deneme sayfası: sahnenin kollarını düğmelere, fareye ve taklit sese bağlar. Uygulamaya taşınmaz. */
import type { Mood } from "./look";
import { seeded } from "./paint";
import { createVelmor } from "./velmor";

const $ = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)!;
const query = new URLSearchParams(location.search);
const film = query.has("film");
document.body.classList.toggle("film", film);
document.body.classList.toggle("sade", film || query.has("sade"));

const SAY: Partial<Record<Mood, [string, string, string]>> = {
  waiting: ["Bekleme", "İyi akşamlar efendim. Antrenmana yirmi dakika var, kaçış yolu görünmüyor.", "“Velmor” deyin ya da yazın"],
  hearing: ["Dinleme", "Yarın ne işim var?", "Dinliyorum"],
  thinking: ["Düşünme", "Takviminize bakıyorum.", "Bir an"],
  speaking: ["Konuşma", "Yarın iki işiniz var efendim. İlki dokuzda, o yüzden bu gece erken yatın.", "“Velmor” deyip araya girebilirsiniz"],
  error: ["Hata", "Takvime ulaşamadım. İnternetinizi kontrol eder misiniz?", "Bağlantı gelince yeniden denerim"],
};

const began = performance.now();
const made = createVelmor($<HTMLCanvasElement>("#sahne"), { auto: !film, ...(film && { random: seeded(Number(query.get("film")) || 5), calm: false }) });
if (!made) throw new Error("Bu bilgisayarda WebGL2 yok.");
const velmor = made;

function say(mood: Mood): void {
  const [name, text, small] = SAY[mood]!;
  $("#hal").textContent = name;
  $("#soz p").replaceChildren(...text.split(" ").flatMap((word, i) => {
    const el = document.createElement("span");
    el.textContent = word;
    el.style.setProperty("--i", String(i));
    return [el, " "];
  }));
  $("#soz").style.setProperty("--ara", mood === "speaking" ? "230ms" : "28ms");
  $("#soz small").textContent = small;
}
function set(mood: Mood): void {
  velmor.mood = mood;
  document.body.classList.remove("acilis");
  say(mood);
  for (const b of document.querySelectorAll<HTMLElement>("#deneme button")) b.setAttribute("aria-pressed", String(b.dataset.mood === mood));
}
function open(): void {
  velmor.mood = "waiting";
  document.body.classList.add("acilis");
  say("waiting");
  velmor.open();
}
async function enter(name: string): Promise<void> {
  $("#oda h1").textContent = name;
  document.body.classList.remove("acilis");
  document.body.dataset.yer = "yol";
  await velmor.enter();
  document.body.dataset.yer = "oda";
}
async function leave(): Promise<void> {
  document.body.dataset.yer = "yol";
  const back = velmor.leave();
  if (!film) setTimeout(() => (document.body.dataset.yer = "ana"), 640);
  await back;
  document.body.dataset.yer = "ana";
}

/** Konuşmaya benzeyen ses gücü: heceler, kelime araları, soluklar */
function voice(t: number): number {
  const phrase = Math.min(1, Math.max(0, Math.sin(t * 1.45 + 0.6) * 3 + 1.9));
  const syllable = Math.abs(Math.sin(t * 13.2 + Math.sin(t * 3.1) * 2)) ** 0.7;
  return phrase * syllable * (0.62 + 0.38 * Math.sin(t * 5.3 + 1));
}
const talking = () => (velmor.mood === "speaking" ? voice(clock) : velmor.mood === "hearing" ? voice(clock * 0.9 + 3) * 0.7 : 0);
let clock = 0;

for (const button of document.querySelectorAll<HTMLElement>("nav button")) button.onclick = () => void enter(button.textContent!.trim());
$("#oda button").onclick = () => void leave();
for (const mood of Object.keys(SAY) as Mood[]) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = SAY[mood]![0];
  b.dataset.mood = mood;
  b.onclick = () => set(mood);
  $("#deneme").append(b);
}
{
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = "Açılış";
  b.onclick = open;
  $("#deneme").append(b);
}

if (film) {
  // Kareler dışarıdan ilerletilir; CSS hareketleri de aynı saatle yürür.
  const plan: [number, () => void][] = [
    [0, open],
    [6.6, () => set("hearing")],
    [10, () => set("thinking")],
    [13, () => set("speaking")],
    [17.3, () => set("error")],
    [19.3, () => set("waiting")],
    [20.3, () => void enter("Atölye")],
    [22.2, () => void leave()],
    [22.85, () => (document.body.dataset.yer = "ana")],
  ];
  const gaze: [number, number, number][] = [[3.7, 0.75, 0.1], [4.7, -0.8, 0.3], [5.7, 0, 0]];
  const born = new Map<Animation, number>();
  const step = async (dt: number) => {
    while (plan[0] && plan[0][0] <= clock) plan.shift()![1]();
    while (gaze[0] && gaze[0][0] <= clock) {
      const [, x, y] = gaze.shift()!;
      if (x) velmor.look(x, y);
      else velmor.lookAway();
    }
    velmor.level = talking();
    velmor.step(dt);
    clock += dt;
    await Promise.resolve();
    for (const a of document.getAnimations()) {
      if (!born.has(a)) born.set(a, clock);
      a.pause();
      a.currentTime = (clock - born.get(a)!) * 1000;
      const end = a.effect!.getComputedTiming().endTime as number;
      if ((a.currentTime as number) >= end) a.finish();
    }
  };
  Object.assign(window, { film: { step, length: 24.5, velmor, clock: () => clock } });
} else {
  set("waiting");
  if (!query.has("dur")) open();
  let last = performance.now();
  const listen = (now: number) => {
    clock += (now - last) / 1000;
    last = now;
    velmor.level = talking();
    requestAnimationFrame(listen);
  };
  requestAnimationFrame(listen);
  addEventListener("pointermove", (e) => velmor.lookAt(e.clientX, e.clientY));
  document.documentElement.addEventListener("pointerleave", () => velmor.lookAway());
  addEventListener("keydown", (e) => {
    if (e.key === "h" || e.key === "H") document.body.classList.toggle("sade");
    if (e.key === "Escape" && document.body.dataset.yer === "oda") void leave();
  });
  Object.assign(window, { velmor, deneme: { ready: performance.now() - began, set, open, enter, leave } });
}
