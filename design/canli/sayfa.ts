/** Deneme sayfası: sahnenin kollarını düğmelere, fareye ve taklit sese bağlar. Uygulamaya taşınmaz. */
import { EdgeLight } from "./edge";
import type { Mood } from "./look";
import { PHONE, ROOMS, type Door } from "./odalar";
import { seeded } from "./paint";
import { createVelmor, PLAIN, type Box, type Feeling, type Task, type Theme, type Tone } from "./velmor";

const $ = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)!;
const query = new URLSearchParams(location.search);
const film = query.has("film");
const body = document.body.classList;
body.toggle("film", film);
body.toggle("sade", film || query.has("sade"));

const SAY: Partial<Record<Mood, [string, string, string]>> = {
  waiting: ["Bekleme", "İyi akşamlar efendim. Antrenmana yirmi dakika var, kaçış yolu görünmüyor.", "“Velmor” deyin ya da yazın"],
  hearing: ["Dinleme", "Yarın ne işim var?", "Dinliyorum"],
  thinking: ["Düşünme", "Takviminize bakıyorum.", "Bir an"],
  speaking: ["Konuşma", "Yarın iki işiniz var efendim. İlki dokuzda, o yüzden bu gece erken yatın.", "“Velmor” deyip araya girebilirsiniz"],
  error: ["Hata", "Takvime ulaşamadım. İnternetinizi kontrol eder misiniz?", "Bağlantı gelince yeniden denerim"],
  asleep: ["Uyku", "Siz gelene kadar gözlerimi dinlendiriyorum.", "Seslenince uyanırım"],
};
/** Duygunun adı ve ona yakışan bir söz. Uygulamada söz cevaptan, duygu olaydan gelir. */
const FEEL: Record<Feeling, [string, string]> = {
  joy: ["Sevinme", "Kazandınız efendim! Ben zaten biliyordum."],
  curious: ["Merak", "Elinizdeki ne, efendim?"],
  surprised: ["Şaşırma", "Saat üç mü olmuş?"],
  shy: ["Mahcupluk", "Yanlış dosyayı açmışım. Görmemiş olun."],
  proud: ["Gurur", "Masaüstünüz toplandı. Bir simge bile kaçamadı."],
  greet: ["Tanıma", "Hoş geldiniz efendim. Yeriniz hâlâ sıcak."],
  thrill: ["Heyecan", "İp koptu, efendim! Geri çekilin."],
};
/** İş anının adı ve sözü; uygulamada söz cevaptan gelir. */
const WORK: Record<Task, [string, string]> = {
  remind: ["Hatırlatma", "On dakika sonra diş hekiminiz var efendim. Cesaretinizi de alın."],
  done: ["İş bitti", "Kırk iki fotoğraf yerine yerleşti."],
  search: ["Arama", "Kira sözleşmenizi arıyorum."],
  found: ["Dosya bulundu", "Buldum: kira sözleşmesi. İndirilenler’in dibinde uyuyormuş."],
  ask: ["Onay isteme", "On iki dosya çöpe gidecek. Onaylıyor musunuz?"],
  yes: ["Onaylandı", "Silindi. Bir daha görüşmezsiniz."],
  no: ["Vazgeçildi", "Peki efendim, hepsi yerinde duruyor."],
};
const TONES: Record<Tone, string> = { manager: "Menajer", friend: "Dost", serious: "Ciddi", coach: "Koç" };

/** Görsel'in onaylanan modları (tasarim.md, "Mod açıkken"). Uygulamada bunlar mod kaydından gelir. */
const MODES: Record<string, Theme & { title: string; line: string; since: string }> = {
  Oyun: { title: "Oyun modu", line: "Discord ve Steam hazır. Kazanmak size kalmış, efendim.", since: "25 dakikadır açık", light: [226, 44, 236], power: 0.95, lid: 0, pupil: 1.14, style: "burst" },
  Film: { title: "Film modu", line: "Ekranı kıstım. Sonunu biliyorum ama söylemem.", since: "1 saat 10 dakikadır açık", light: [255, 138, 38], power: 0.6, lid: 0.42, pupil: 1, style: "dim" },
  Developer: { title: "Developer modu", line: "Editör açık, bildirimler kapalı. Noktalı virgüllere ben bakarım.", since: "3 saattir açık, bir mola iyi gelir", light: [38, 112, 255], power: 0.95, lid: 0.1, pupil: 0.74, style: "grid" },
  Yemek: { title: "Yemek modu", line: "Afiyet olsun efendim. Klavyeyi kırıntıdan uzak tutun.", since: "8 dakikadır açık", light: [24, 196, 222], power: 0.8, lid: 0.24, pupil: 1, style: "flow" },
  Kitap: { title: "Kitap modu", line: "Telefonu susturdum efendim. Sayfa çevirmek serbest.", since: "az önce açıldı", light: [255, 138, 38], power: 0.6, lid: 0.24, pupil: 1 },
};

const began = performance.now();
const made = createVelmor($<HTMLCanvasElement>("#sahne"), { auto: !film, ...(film && { random: seeded(Number(query.get("film")) || 5), calm: false }) });
if (!made) throw new Error("Bu bilgisayarda WebGL2 yok.");
const velmor = made;
const edge = new EdgeLight($("#kenar"));

const pressed = (kind: "mode" | "mood" | "tone", value: string) => {
  for (const b of document.querySelectorAll<HTMLElement>(`#deneme button[data-${kind}]`)) b.setAttribute("aria-pressed", String(b.dataset[kind] === value));
};

function mode(name: string | null): void {
  const m = name ? MODES[name]! : null;
  velmor.theme = m;
  document.body.style.setProperty("--gelis", `${velmor.textIn}s`);
  edge.color = (m ?? PLAIN).dust ?? m!.light;
  body.remove("acilis", "modda");
  $("#mod").replaceChildren();
  pressed("mode", name ?? "");
  if (!m) return say(velmor.mood);
  const make = (tag: string, text: string) => Object.assign(document.createElement(tag), { textContent: text });
  const row = document.createElement("div");
  const end = make("button", "Modu bitir") as HTMLButtonElement;
  end.onclick = () => mode(null);
  row.append(make("time", m.since), end);
  $("#mod").append(make("p", m.title), make("span", m.line), row);
  body.add("modda");
}
/** Başka program öndeymiş gibi: ana ekran görünmez, Velmor konuşunca kenarlar ışır. */
let glowing: ReturnType<typeof setInterval> | undefined;
function desk(on: boolean): void {
  edge.lit = on;
  if (on) body.add("masada");
  velmor.mood = on ? "speaking" : "waiting";
  hear();
  if (film || glowing || !on) return;
  let last = performance.now();
  glowing = setInterval(() => {
    const now = performance.now();
    if (edge.step((now - last) / 1000)) {
      clearInterval(glowing);
      glowing = undefined;
      body.remove("masada");
    }
    last = now;
  }, 1000 / 15);
}
for (const window_ of document.querySelectorAll("#masa section")) for (let i = 0; i < 15; i++) {
  const line = document.createElement("i");
  line.style.setProperty("--en", `${30 + ((i * 37 + window_.childElementCount * 11) % 55)}%`);
  window_.append(line);
}

const say = (mood: Mood) => tell(...SAY[mood]!, mood === "speaking" ? "230ms" : "28ms");
function tell(name: string, text: string, small = SAY.waiting![2], gap = "28ms"): void {
  $("#hal").textContent = name;
  $("#soz p").replaceChildren(...text.split(" ").flatMap((word, i) => {
    const el = document.createElement("span");
    el.textContent = word;
    el.style.setProperty("--i", String(i));
    return [el, " "];
  }));
  $("#soz").style.setProperty("--ara", gap);
  $("#soz small").textContent = small;
}
function set(mood: Mood): void {
  velmor.mood = mood;
  body.remove("soruyor", "yandi");
  body.remove("acilis");
  say(mood);
  hear();
  pressed("mood", mood);
}

function feel(name: Feeling, side: 1 | -1 = 1): void {
  if (velmor.mood !== "waiting") set("waiting");
  velmor.feel(name, side);
  tell(...FEEL[name]);
}
const [no, yes] = document.querySelectorAll<HTMLElement>("#onay button");
/** İş anı. Onayda düğmeler hemen basılabilir; kıvılcım varınca yalnızca aydınlanırlar. */
function work(task: Task, side: 1 | -1 = 1): void {
  const [left, right] = [no!.getBoundingClientRect(), yes!.getBoundingClientRect()];
  const asking = task === "ask";
  if (task === "search") set("thinking");
  else if (velmor.mood !== "waiting") set("waiting");
  body.toggle("soruyor", asking);
  if (!asking) body.remove("yandi");
  const y = left.top + left.height / 2;
  const at = asking ? { x: (left.right + right.left) / 2, y } : task === "yes" ? { x: right.left + right.width / 2, y } : undefined;
  void velmor.work(task, at, side).then(() => asking && body.contains("soruyor") && body.add("yandi"));
  tell(...WORK[task], task === "search" ? SAY.thinking![2] : undefined);
}
no!.onclick = () => work("no");
yes!.onclick = () => work("yes");
function tone(name: Tone): void {
  velmor.tone = name;
  pressed("tone", name);
}

/** Açılış imzası. Yazılar kanat çırpışıyla gelir; tıklayınca açılış hızlanır. */
async function open(score: "full" | "short" = "full"): Promise<void> {
  velmor.mood = "waiting";
  hear();
  body.remove("kapanis", "acilis");
  body.toggle("karanlik", !velmor.calm);
  velmor.onmoment = (moment) => {
    if (moment !== "beat") return;
    body.remove("karanlik");
    body.add("acilis");
    say("waiting");
  };
  await velmor.open(score);
}
async function close(): Promise<void> {
  body.remove("acilis", "karanlik");
  body.add("kapanis");
  await velmor.close();
}
const doors = Object.keys(ROOMS) as Door[];
for (const door of doors) {
  const room = document.createElement("section");
  room.dataset.oda = door;
  room.append(...ROOMS[door].pieces.map(([x, y, w, h, late, kind]) => {
    const piece = document.createElement("i");
    if (kind) piece.className = kind;
    piece.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px;--gec:${late}ms`;
    // Panelin yalnızca kenarı vardır; ötekiler resmin kendi parçasıdır.
    if (kind !== "kutu") piece.style.background = kind === "model" ? "url(canli/odalar/model.webp) no-repeat" : `url(canli/odalar/${door}.webp) ${-x}px ${-y}px no-repeat`;
    return piece;
  }));
  $("#oda").append(room);
}
/** 1440x900 tasarımdaki kutunun bu penceredeki yeri; bölümler ortalanarak küçültülür. */
const inPage = ({ x, y, w, h }: Box): Box => {
  if (innerWidth < 700) return { x: (x * innerWidth) / 390, y: (y * innerHeight) / 844, w: (w * innerWidth) / 390, h: (h * innerWidth) / 390 };
  const k = Math.min(innerWidth / 1440, innerHeight / 900);
  return { x: innerWidth / 2 + (x - 720) * k, y: innerHeight / 2 + (y - 450) * k, w: w * k, h: h * k };
};
const fit = () => {
  document.body.style.setProperty("--olcek", String(Math.min(innerWidth / 1440, innerHeight / 900)));
  body.toggle("dar", innerWidth < 700);
};
fit();
addEventListener("resize", fit);
const place = (at: string) => (document.body.dataset.yer = at);
/** Bölüme geçiş. Atölye'nin modeli biraz geç hazır olur: kutu o zamana kadar yerinde döner. */
async function enter(door: Door): Promise<void> {
  const { eye, spots, title } = { ...ROOMS[door], ...(innerWidth < 700 && PHONE[door]) };
  body.remove("acilis", "belirdi");
  $("#hal").textContent = title;
  place("yol");
  const ready = door !== "atolye" ? undefined : film ? until(clock + 1.5) : new Promise((ok) => setTimeout(ok, 1500));
  await velmor.enter(door, { eye: inPage(eye), spots: spots.map(inPage), ready, reveal: () => body.add("belirdi") });
  place(door);
}
async function leave(): Promise<void> {
  place("yol");
  $("#hal").textContent = "Ana ekrana dönüş";
  await velmor.leave();
  place("ana");
}
/** Filmin saati ve o saati bekleyenler */
let clock = 0;
const later: [number, () => void][] = [];
const until = (at: number) => new Promise<void>((ok) => later.push([at, ok]));

/** Konuşmaya benzeyen ses gücü: heceler, kelime araları, soluklar */
function voice(t: number): number {
  const phrase = Math.min(1, Math.max(0, Math.sin(t * 1.45 + 0.6) * 3 + 1.9));
  const syllable = Math.abs(Math.sin(t * 13.2 + Math.sin(t * 3.1) * 2)) ** 0.7;
  return phrase * syllable * (0.62 + 0.38 * Math.sin(t * 5.3 + 1));
}
const talking = (t: number) => (velmor.mood === "speaking" ? voice(t) : velmor.mood === "hearing" ? voice(t * 0.9 + 3) * 0.7 : 0);
/** Uygulamada bu değer mikrofondan ve hoparlörden gelir. */
let ear: ReturnType<typeof setInterval> | undefined;
function hear(): void {
  if (film) return;
  const on = velmor.mood === "speaking" || velmor.mood === "hearing";
  if (on) ear ??= setInterval(() => (velmor.level = edge.level = talking(performance.now() / 1000)), 33);
  else {
    clearInterval(ear);
    ear = undefined;
    velmor.level = edge.level = 0;
  }
}

document.querySelectorAll<HTMLElement>("nav button").forEach((button, i) => (button.onclick = () => void enter(doors[i]!)));
const button = (text: string, act: () => void, data: Record<string, string> = {}) => {
  const b = Object.assign(document.createElement("button"), { type: "button", textContent: text, onclick: act });
  Object.assign(b.dataset, data);
  $("#deneme").append(b);
};
for (const mood of Object.keys(SAY) as Mood[]) button(SAY[mood]![0], () => set(mood), { mood });
button("Açılış", () => void open());
button("Kısa açılış", () => void open("short"));
button("Kapanış", () => void close());
button("Mod yok", () => mode(null), { mode: "" });
for (const name of Object.keys(MODES)) button(name, () => mode(name), { mode: name });
button("Kenar ışığı", () => desk(!edge.lit));
for (const name of Object.keys(FEEL) as Feeling[]) button(FEEL[name][0], () => feel(name));
button("Küçük an", () => velmor.whim());
for (const name of Object.keys(WORK) as Task[]) button(WORK[name][0], () => work(name));
for (const name of Object.keys(TONES) as Tone[]) button(TONES[name], () => tone(name), { tone: name });
tone("manager");

if (film) {
  const title = (text: string) => ($("#hal").textContent = text);
  type Plan = [number, () => void][];
  /** Filmlerin konuları; kareler dışarıdan ilerletilir, CSS hareketleri de aynı saatle yürür. */
  const FILMS: Record<string, { length: number; plan: Plan; gaze?: [number, number, number][] }> = {
    hal: {
      length: 25.5,
      plan: [
        [0, () => void open()],
        [7.6, () => set("hearing")],
        [11, () => set("thinking")],
        [14, () => set("speaking")],
        [18.3, () => set("error")],
        [21.3, () => set("waiting")],
        [22, () => void enter("sohbet")],
        [23.9, () => void leave()],
      ],
      gaze: [[4.9, 0.75, 0.1], [5.8, -0.8, 0.3], [6.7, 0, 0]],
    },
    kenar: {
      length: 17,
      plan: [
        [0, () => set("waiting")],
        [0.8, () => set("error")],
        [5, () => set("waiting")],
        [5.6, () => (mode("Oyun"), title("Oyun modu"))],
        [7.6, () => (desk(true), title("Başka program öndeyken konuşma, Oyun modunun renginde"))],
        [12, () => (mode("Film"), title("Aynı yerde Film moduna geçiş"))],
        [15.4, () => (desk(false), title("Konuşma bitti, ışık söner"))],
      ],
    },
    mod: {
      length: 19.5,
      plan: [
        [0, () => set("waiting")],
        [1, () => (mode("Oyun"), title("Oyun: enerjiyi içine çeker, patlar"))],
        [4, () => (mode("Film"), title("Film: ışıklar söner, göz projektör olur"))],
        [7.4, () => (mode("Developer"), title("Developer: göz okudukça satırlar yazılır"))],
        [10.6, () => (mode("Yemek"), title("Yemek: keyifle kapanan göz ve buhar"))],
        [13.8, () => (mode("Kitap"), title("Sizin modlarınız: göz biçiminde bir yankı"))],
        [16.4, () => (mode(null), title("Mod bitti: renk göze toplanır"))],
      ],
    },
    duygu: {
      length: 25.5,
      plan: [
        [0, () => (set("waiting"), tone((query.get("kisilik") as Tone | null) ?? "manager"))],
        [0.5, () => feel("joy")],
        [2.9, () => feel("curious")],
        [5.2, () => feel("surprised")],
        [7.1, () => feel("shy")],
        [9.9, () => feel("proud")],
        [13.2, () => (set("asleep"), title("Kimse yokken uyuyakalır, düş görür"))],
        [16.9, () => velmor.whim()],
        [22.9, () => (feel("greet"), title("Kullanıcı gelince tanır"))],
      ],
    },
    bocek: {
      length: 7,
      plan: [
        [0, () => (set("waiting"), title("Boş beklerken arada bir: gözüne takılan ateşböceği"))],
        [0.4, () => velmor.whim()],
      ],
    },
    is: {
      length: 21,
      plan: [
        [0, () => set("waiting")],
        [0.6, () => work("remind")],
        [3.2, () => (set("thinking"), tell("Görev sürüyor", "Fotoğrafları klasörüne taşıyorum.", "Bir an"))],
        [5, () => work("done")],
        [7.4, () => work("search")],
        [9.8, () => work("found")],
        [12.3, () => work("ask")],
        [14.6, () => work("yes")],
        [17, () => (work("ask"), tell("Onay isteme", "Rapor bütün ekibe gitsin mi?"), (yes!.textContent = "Evet, gönder"))],
        [18.8, () => work("no")],
      ],
    },
    kapi: {
      length: 21,
      plan: [
        [0, () => (set("waiting"), title("Ana ekran"))],
        [0.7, () => void enter("atolye")],
        [4.7, () => void leave()],
        [6.4, () => void enter("spor")],
        [9.6, () => (void enter("oyun"), title("Spor’dan doğrudan Oyunlar’a"))],
        [12.4, () => void leave()],
        [14.1, () => void enter("oyun")],
        [17, () => void leave()],
        [18.4, () => void enter("sohbet")],
        [20, () => void leave()],
      ],
    },
    imza: {
      length: 14,
      plan: [
        [0.3, () => (void open(), title("Açılış"))],
        [7, () => (void close(), title("Kapanış"))],
        [9.2, () => (void open("short"), title("Sonraki açılışlar"))],
      ],
    },
  };
  const { plan, gaze = [], length } = FILMS[query.get("konu") ?? "hal"]!;
  if (query.get("konu") === "imza") body.add("karanlik");
  body.toggle("kapida", query.get("konu") === "kapi");
  const born = new Map<Animation, number>();
  const step = async (dt: number) => {
    while (plan[0] && plan[0][0] <= clock) plan.shift()![1]();
    while (gaze[0] && gaze[0][0] <= clock) {
      const [, x, y] = gaze.shift()!;
      if (x) velmor.look(x, y);
      else velmor.lookAway();
    }
    velmor.level = edge.level = talking(clock);
    velmor.step(dt);
    if (body.contains("masada") && edge.step(dt)) body.remove("masada");
    clock += dt;
    for (const wait of later.filter(([at]) => at <= clock)) (later.splice(later.indexOf(wait), 1), wait[1]());
    await Promise.resolve();
    for (const a of document.getAnimations()) {
      if (!born.has(a)) born.set(a, clock);
      a.pause();
      a.currentTime = (clock - born.get(a)!) * 1000;
      const end = a.effect!.getComputedTiming().endTime as number;
      if ((a.currentTime as number) >= end) a.finish();
    }
  };
  Object.assign(window, { film: { step, length, velmor, edge, clock: () => clock } });
} else {
  set("waiting");
  if (!query.has("dur")) void open(query.has("kisa") ? "short" : "full");
  addEventListener("pointerdown", () => velmor.skip(), true);
  addEventListener("pointermove", (e: PointerEvent) => velmor.lookAt(e.clientX, e.clientY));
  document.documentElement.addEventListener("pointerleave", () => velmor.lookAway());
  addEventListener("keydown", (e: KeyboardEvent) => {
    velmor.skip();
    if (e.key === "h" || e.key === "H") body.toggle("sade");
    if (e.key === "Escape" && document.body.dataset.yer !== "ana") void leave();
  });
  Object.assign(window, { velmor, edge, deneme: { mode, desk, feel, work, tone, ready: performance.now() - began, set, open, close, enter, leave } });
}
