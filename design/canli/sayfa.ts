/** Deneme sayfası: sahnenin kollarını düğmelere, fareye ve taklit sese bağlar. Uygulamaya taşınmaz. */
import { createCorners } from "./corners";
import type { Mood } from "./look";
import { seeded } from "./paint";
import { createVelmor, type Theme } from "./velmor";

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

/** Görsel'in onaylanan modları (ana-ekran.html, MODLAR). Uygulamada bunlar mod kaydından gelir. */
const MODES: Record<string, Theme & { title: string; line: string; since: string }> = {
  Oyun: { title: "Oyun modu", line: "Discord ve Steam hazır. Kazanmak size kalmış, efendim.", since: "25 dakikadır açık", light: [226, 44, 236], power: 0.95, lid: 0, pupil: 1.25 },
  Film: { title: "Film modu", line: "Ekranı kıstım. Sonunu biliyorum ama söylemem.", since: "1 saat 10 dakikadır açık", light: [255, 138, 38], power: 0.6, lid: 0.42, pupil: 1.1 },
  Developer: { title: "Developer modu", line: "Editör açık, bildirimler kapalı. Noktalı virgüllere ben bakarım.", since: "3 saattir açık, bir mola iyi gelir", light: [38, 112, 255], power: 0.95, lid: 0.12, pupil: 0.7 },
  Yemek: { title: "Yemek modu", line: "Afiyet olsun efendim. Klavyeyi kırıntıdan uzak tutun.", since: "8 dakikadır açık", light: [24, 196, 222], power: 0.8, lid: 0.24, pupil: 1 },
};

const began = performance.now();
const made = createVelmor($<HTMLCanvasElement>("#sahne"), { auto: !film, ...(film && { random: seeded(Number(query.get("film")) || 5), calm: false }) });
if (!made) throw new Error("Bu bilgisayarda WebGL2 yok.");
const velmor = made;
const corners = createCorners($<HTMLCanvasElement>("#kose"), film ? { auto: false, calm: false } : {})!;

function mode(name: string | null): void {
  const m = name ? MODES[name]! : null;
  velmor.theme = corners.theme = m;
  document.body.classList.remove("acilis", "modda");
  $("#mod").replaceChildren();
  for (const b of document.querySelectorAll<HTMLElement>("#deneme button[data-mode]")) b.setAttribute("aria-pressed", String(b.dataset.mode === (name ?? "")));
  if (!m) return say(velmor.mood);
  const make = (tag: string, text: string) => Object.assign(document.createElement(tag), { textContent: text });
  const row = document.createElement("div");
  const end = make("button", "Modu bitir") as HTMLButtonElement;
  end.onclick = () => mode(null);
  row.append(make("time", m.since), end);
  $("#mod").append(make("p", m.title), make("span", m.line), row);
  document.body.classList.add("modda");
}
/** Başka program öndeymiş gibi: ana ekran görünmez, Velmor konuşunca köşeler ışıldar. */
async function desk(on: boolean): Promise<void> {
  if (on) {
    document.body.classList.add("masada");
    velmor.mood = "speaking";
    return corners.show();
  }
  velmor.mood = "waiting";
  await corners.hide();
  document.body.classList.remove("masada");
}
for (const window_ of document.querySelectorAll("#masa section")) for (let i = 0; i < 15; i++) {
  const line = document.createElement("i");
  line.style.setProperty("--en", `${30 + ((i * 37 + window_.childElementCount * 11) % 55)}%`);
  window_.append(line);
}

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
  for (const b of document.querySelectorAll<HTMLElement>("#deneme button[data-mood]")) b.setAttribute("aria-pressed", String(b.dataset.mood === mood));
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
for (const [name, text, act] of [["", "Mod yok", () => mode(null)], ...Object.keys(MODES).map((m) => [m, m, () => mode(m)] as const), [null, "Köşe ışığı", () => void desk(!document.body.classList.contains("masada"))]] as const) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = text;
  if (name !== null) b.dataset.mode = name;
  b.onclick = act;
  $("#deneme").append(b);
}

if (film) {
  // Kareler dışarıdan ilerletilir; CSS hareketleri de aynı saatle yürür.
  const title = (text: string) => ($("#hal").textContent = text);
  const modes: [number, () => void][] = [
    [0, () => set("waiting")],
    [1.5, () => (mode("Oyun"), title("Oyun modu açılıyor"))],
    [4, () => (velmor.mood = "speaking", title("Oyun modunda konuşma"))],
    [6.4, () => (velmor.mood = "waiting")],
    [6.8, () => (mode("Film"), title("Film modu açılıyor"))],
    [9.6, () => (mode("Developer"), title("Developer modu açılıyor"))],
    [12, () => (mode("Yemek"), title("Yemek modu açılıyor"))],
    [14.2, () => (mode("Oyun"), title("Oyun modu"))],
    [15.4, () => (void desk(true), title("Başka program öndeyken: Oyun modunda konuşma"))],
    [18.8, () => (mode("Film"), title("Aynı yerde Film moduna geçiş"))],
    [21.6, () => (void desk(false), title("Konuşma bitti, ışık söner"))],
    [22.6, () => (mode(null), title("Mod bitti"))],
  ];
  const states: [number, () => void][] = [    [0, open],
    [6.6, () => set("hearing")],
    [10, () => set("thinking")],
    [13, () => set("speaking")],
    [17.3, () => set("error")],
    [19.3, () => set("waiting")],
    [20.3, () => void enter("Atölye")],
    [22.2, () => void leave()],
    [22.85, () => (document.body.dataset.yer = "ana")],
  ];
  const about = query.get("konu") === "mod";
  const plan = about ? modes : states;
  const gaze: [number, number, number][] = about ? [] : [[3.7, 0.75, 0.1], [4.7, -0.8, 0.3], [5.7, 0, 0]];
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
    corners.level = velmor.level;
    corners.step(dt);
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
  Object.assign(window, { film: { step, length: about ? 25 : 24.5, velmor, clock: () => clock } });
} else {
  set("waiting");
  if (!query.has("dur")) open();
  let last = performance.now();
  const listen = (now: number) => {
    clock += (now - last) / 1000;
    last = now;
    velmor.level = corners.level = talking();
    requestAnimationFrame(listen);
  };
  requestAnimationFrame(listen);
  addEventListener("pointermove", (e) => velmor.lookAt(e.clientX, e.clientY));
  document.documentElement.addEventListener("pointerleave", () => velmor.lookAway());
  addEventListener("keydown", (e) => {
    if (e.key === "h" || e.key === "H") document.body.classList.toggle("sade");
    if (e.key === "Escape" && document.body.dataset.yer === "oda") void leave();
  });
  Object.assign(window, { velmor, corners, deneme: { mode, desk, ready: performance.now() - began, set, open, enter, leave } });
}
