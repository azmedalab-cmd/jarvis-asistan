/** Spor ekranının kamerasız sayfaları: bugün ne var, bu hafta ne yapıldı, tek hareket seçimi, program ve seans sonu. */
import { h } from "../dom";
import { drawFigure } from "./draw";
import { EXERCISES, EXERCISE_IDS } from "./exercises";
import type { ExerciseId } from "./figure";
import { amountLimits, LIMITS, tasksOf, week, type SporState, type Task, type Workout } from "./program";

export const amountText = (id: ExerciseId, n: number) => `${n} ${EXERCISES[id].unit === "second" ? "saniye" : "tekrar"}`;
const DAYS = [["Pzt", "Pazartesi", 1], ["Sal", "Salı", 2], ["Çar", "Çarşamba", 3], ["Per", "Perşembe", 4], ["Cum", "Cuma", 5], ["Cmt", "Cumartesi", 6], ["Paz", "Pazar", 0]] as const;

/** Modelin tekrarı: yavaş kalkar, üstte bekler, daha yavaş iner. 0-1 arası döner. */
export function demo(ms: number): number {
  const t = (ms % 5000) / 1000;
  const ease = (x: number) => x * x * (3 - 2 * x);
  return t < 0.6 ? 0 : t < 2.1 ? ease((t - 0.6) / 1.5) : t < 2.5 ? 1 : t < 4.6 ? 1 - ease((t - 2.5) / 2.1) : 0;
}

/** Hareketin küçük resmi; üstüne gelince ya da seçilince canlanır. */
function thumb(id: ExerciseId, px: number, host?: HTMLElement): HTMLCanvasElement {
  const size = Math.round(px * Math.min(2, devicePixelRatio));
  const canvas = h("canvas", { width: size, height: size, "aria-hidden": "true", className: "sp-thumb", style: `width:${px}px;height:${px}px` });
  const g = canvas.getContext("2d")!;
  const draw = (t: number) => {
    g.clearRect(0, 0, size, size);
    drawFigure(g, id, t, size, { yaw: EXERCISES[id].view === "side" ? 78 : 0 });
  };
  draw(id === "curl" ? 0.7 : 0.9);
  let from = 0;
  let last = 0;
  const run = (now: number) => {
    if (!from || !canvas.isConnected) return;
    if (now - last > 40) draw(demo(now - from + 600)), (last = now);
    requestAnimationFrame(run);
  };
  const start = () => from || ((from = performance.now()), requestAnimationFrame(run));
  const stop = () => {
    from = 0;
    draw(id === "curl" ? 0.7 : 0.9);
  };
  host?.addEventListener("pointerenter", start);
  host?.addEventListener("focus", start);
  host?.addEventListener("pointerleave", stop);
  host?.addEventListener("blur", stop);
  return canvas;
}

/** Setler sayılabilir kutulardır: dolu yapılan, boş kalan. */
export const blocks = (done: number, left: number) =>
  h("span", { className: "sp-blocks", role: "img", "aria-label": left ? `${done} set yapıldı, ${left} set kaldı` : `${done} set yapıldı` },
    ...Array.from({ length: done + left }, (_, i) => h("i", { className: i < done ? "on" : "" })));

function weekChart(spor: SporState, today: Date): HTMLElement {
  const days = week(spor, today);
  const total = (all: { sets: number }[]) => all.reduce((sum, d) => sum + d.sets, 0);
  const [now, before] = [total(days), total(week(spor, today, 1))];
  const most = Math.max(8, ...days.map((d) => d.sets + d.left));
  return h("section", { className: "sp-card sp-week", "aria-label": "Bu hafta" },
    h("h3", {}, "Bu hafta"),
    h("div", { className: "sp-days", style: `--most: ${most}` }, ...days.map((d, i) => {
      const [short, name] = DAYS[i]!;
      const text = `${name}: ${d.sets} set yapıldı${d.left ? `, ${d.left} set planlandı` : ""}`;
      return h("div", { className: d.date.getDate() === today.getDate() ? "today" : "", title: text, role: "img", "aria-label": text },
        h("b", {}, d.sets ? String(d.sets) : ""),
        h("span", { className: "sp-stack" }, ...Array.from({ length: d.sets + d.left }, (_, k) => h("i", { className: k < d.sets ? "on" : "" }))),
        h("small", {}, short));
    })),
    h("p", { className: "sp-key" }, h("i", { className: "on" }), "yapılan set", h("i", {}), "planlanan"),
    h("p", {}, before ? `Bu hafta ${now} set, geçen hafta ${before} set.` : now ? `Bu hafta ${now} set yaptınız.` : "İlk setinizle burası dolmaya başlar."));
}

export interface MenuDeps {
  spor(): SporState;
  save(next: SporState): void;
  start(tasks: Task[]): void;
  show(nodes: Node[]): void;
}

export class Menu {
  constructor(private deps: MenuDeps) {}

  home(): void {
    const spor = this.deps.spor();
    const today = new Date();
    const tasks = tasksOf(spor, today);
    const done = tasks.reduce((sum, t) => sum + t.done, 0);
    const left = tasks.reduce((sum, t) => sum + t.sets, 0) - done;
    this.deps.show([
      h("section", { className: "sp-card sp-today" },
        h("h2", {}, tasks.length && !left ? "Bugünkü spor bitti" : "Bugün"),
        ...(tasks.length
          ? [
              h("ul", {}, ...tasks.map((t) => h("li", { className: t.done >= t.sets ? "done" : "" },
                thumb(t.id, 64), h("span", {}, h("strong", {}, EXERCISES[t.id].name), h("small", {}, `${t.sets} set, ${amountText(t.id, t.amount)}`)), blocks(t.done, t.sets - t.done)))),
              h("button", { type: "button", className: "sp-go", onclick: () => this.deps.start(tasks) }, !left ? "Yeniden yap" : done ? "Kaldığınız yerden sürdürün" : "Başla"),
            ]
          : [h("p", {}, "Bugün programda hareket yok. Dinlenebilir ya da aşağıdan bir hareket seçebilirsiniz.")]),
        h("button", { type: "button", className: "ghost", onclick: () => this.plan() }, "Programı düzenle")),
      weekChart(spor, today),
      h("section", { className: "sp-card sp-pick" },
        h("h3", {}, "Tek hareket çalışın"),
        h("div", {}, ...EXERCISE_IDS.map((id) => {
          const { sets, amount } = spor.plan.find((p) => p.id === id)!;
          const b = h("button", { type: "button", className: "ghost", onclick: () => this.deps.start([{ id, sets, amount, done: 0 }]) });
          b.append(thumb(id, 108, b), EXERCISES[id].name);
          return b;
        }))),
      h("p", { className: "sp-care" }, "Kamera yalnızca hareket sırasında açılır; görüntünüz bilgisayardan çıkmaz ve kaydedilmez. Ağrı hissederseniz hemen durun."),
    ]);
  }

  plan(): void {
    const spor = this.deps.spor();
    const change = (fn: (s: SporState) => void) => {
      const next = structuredClone(this.deps.spor());
      fn(next);
      this.deps.save(next);
    };
    const stepper = (label: string, value: number, [min, max]: readonly [number, number], step: number, show: (n: number) => string, set: (n: number) => void) => {
      const out = h("output", {}, show(value));
      const by = (d: number) => {
        // 5'er artan değer 5'in katlarında durur.
        value = Math.min(max, Math.max(min, step > 1 ? Math.round((value + d * step) / step) * step : value + d));
        out.textContent = show(value);
        set(value);
      };
      return h("span", { className: "sp-step", role: "group", "aria-label": label },
        h("button", { type: "button", className: "ghost", "aria-label": `${label}: azalt`, onclick: () => by(-1) }, "−"), out,
        h("button", { type: "button", className: "ghost", "aria-label": `${label}: artır`, onclick: () => by(1) }, "+"));
    };
    this.deps.show([
      h("section", { className: "sp-card sp-plan" },
        h("h2", {}, "Programınız"),
        h("p", {}, "Her hareketin günlerine dokunun; ışıklı günlerde yapılır."),
        ...spor.plan.map(({ id, sets, amount, days }) => {
          const { name, unit } = EXERCISES[id];
          const edit = (fn: (p: SporState["plan"][number]) => void) => change((s) => fn(s.plan.find((p) => p.id === id)!));
          return h("div", { className: "sp-row" },
            thumb(id, 60), h("strong", {}, name),
            h("span", { className: "sp-week-days", role: "group", "aria-label": `${name} günleri` }, ...DAYS.map(([short, long, day]) => {
              const b = h("button", { type: "button", "aria-pressed": String(days.includes(day)), title: long, onclick: () => {
                const on = b.getAttribute("aria-pressed") !== "true";
                b.setAttribute("aria-pressed", String(on));
                edit((p) => (p.days = on ? [...p.days, day] : p.days.filter((d) => d !== day)));
              } }, short);
              return b;
            })),
            stepper(`${name} set`, sets, LIMITS.sets, 1, (n) => `${n} set`, (n) => edit((p) => (p.sets = n))),
            stepper(`${name} ${unit === "second" ? "saniye" : "tekrar"}`, amount, amountLimits(id), unit === "second" ? 5 : 1, (n) => amountText(id, n), (n) => edit((p) => (p.amount = n))));
        }),
        h("div", { className: "sp-row last" }, h("strong", {}, "Setler arasında dinlenme"),
          stepper("Dinlenme", spor.rest, LIMITS.rest, 5, (n) => `${n} saniye`, (n) => change((s) => (s.rest = n)))),
        h("button", { type: "button", className: "sp-go", onclick: () => this.home() }, "Tamam")),
    ]);
  }

  end({ total, tip }: Workout): void {
    const { sets, reps, clean, judged } = total;
    this.deps.show([
      h("section", { className: "sp-card sp-end" },
        h("h2", {}, sets ? "Elinize sağlık" : "Seans bitti"),
        blocks(sets, 0),
        h("p", { className: "sp-big" }, sets ? `${sets} set tamam` : "Sayılan bir set olmadı."),
        judged && h("p", {}, clean >= reps ? "Hepsi hatasızdı." : clean ? `Sayılanların ${clean} tanesi hatasızdı.` : "Bir dahaki sefere daha yavaş ve temiz yapmayı deneyin."),
        tip && h("p", { className: "sp-tip" }, "En çok şuna dikkat edin: ", h("strong", {}, tip)),
        h("button", { type: "button", className: "sp-go", onclick: () => this.home() }, "Menüye dön")),
      weekChart(this.deps.spor(), new Date()),
    ]);
  }
}
