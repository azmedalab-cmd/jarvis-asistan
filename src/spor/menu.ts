/** Spor ekranının kamerasız sayfaları: bugün ne var, bu hafta ne yapıldı, tek hareket seçimi, program ve seans sonu. */
import { h, icon } from "../dom";
import { EXERCISES, EXERCISE_IDS } from "./exercises";
import type { ExerciseId } from "./figure";
import { tempo } from "./moves";
import { amountLimits, LIMITS, tasksOf, week, type SporState, type Task, type Workout } from "./program";
import { drawMove } from "./still";
import { t, translated } from "../i18n";

const setsOf = ({ id, sets, amount }: Task) => t`${sets} set, ${amountText(id, amount)}`;
export const amountText = (id: ExerciseId, n: number) => EXERCISES[id].unit === "second" ? t`${n} saniye` : t`${n} tekrar`;
const DAYS = translated([["Pzt", "Pazartesi", 1], ["Sal", "Salı", 2], ["Çar", "Çarşamba", 3], ["Per", "Perşembe", 4], ["Cum", "Cuma", 5], ["Cmt", "Cumartesi", 6], ["Paz", "Pazar", 0]] as const);

/** Çizilmeyi bekleyen küçük resimler */
const waiting: (() => unknown)[] = [];
/** Kapı açılırken menü daha görünmez: resimler birer birer çizilir ki kapı takılmasın. */
function paint(): void {
  waiting.shift()?.();
  if (waiting.length) "pass" in document.body.dataset ? requestAnimationFrame(paint) : paint();
}

/** Hareketin küçük resmi. Üstüne gelince ya da seçilince durduğu yerden yürür, bırakılınca yine orada durur. */
function thumb(id: ExerciseId, px: number, host?: HTMLElement): HTMLCanvasElement {
  const size = Math.round(px * Math.min(2, devicePixelRatio));
  const canvas = h("canvas", { width: size, height: size, "aria-hidden": "true", className: "sp-thumb", style: `width:${px}px;height:${px}px` });
  const g = canvas.getContext("2d")!;
  const draw = (t: number) => {
    g.clearRect(0, 0, size, size);
    drawMove(g, id, t, size, EXERCISES[id].view === "side" ? 78 : 0);
  };
  const still = id === "curl" ? 0.7 : 0.9;
  waiting.push(() => canvas.isConnected && draw(still));
  if (!host) return canvas;
  /** Hareketin kaçıncı saniyesinde; dururken boş */
  let at: number | undefined;
  let last = 0;
  let on = false;
  const run = (now: number) => {
    if (!canvas.isConnected || at === undefined) return void (at = undefined);
    requestAnimationFrame(run);
    if (now - last < 32) return;
    const before = tempo(id, at);
    at += Math.min(0.1, (now - last) / 1000);
    last = now;
    const t = tempo(id, at);
    if (!on && before < still && t >= still) draw(still), (at = undefined);
    else draw(t);
  };
  const go = (to: boolean) => () => {
    on = to;
    if (!on || at !== undefined) return;
    // En uçtan dönerken durduğu yere geldiği an
    for (at = 0; tempo(id, at) < 1; ) at += 0.02;
    while (tempo(id, at) > still) at += 0.02;
    last = performance.now();
    requestAnimationFrame(run);
  };
  for (const kind of ["pointerenter", "focus"]) host.addEventListener(kind, go(true));
  for (const kind of ["pointerleave", "blur"]) host.addEventListener(kind, go(false));
  return canvas;
}

/** Setler sayılabilir kutulardır: dolu yapılan, boş kalan. */
export const blocks = (done: number, left: number) =>
  h("span", { className: "sp-blocks", role: "img", "aria-label": left ? t`${done} set yapıldı, ${left} set kaldı` : t`${done} set yapıldı` },
    ...Array.from({ length: done + left }, (_, i) => h("i", { className: i < done ? "on" : "" })));

/** `fresh`: bugünün az önce biten setleri; çizelgeye birer birer iner. */
function weekChart(spor: SporState, today: Date, fresh = 0): HTMLElement {
  const days = week(spor, today);
  const total = (all: { sets: number }[]) => all.reduce((sum, d) => sum + d.sets, 0);
  const [now, before] = [total(days), total(week(spor, today, 1))];
  const most = Math.max(8, ...days.map((d) => d.sets + d.left));
  return h("section", { className: "sp-week", "aria-label": t("Bu hafta") },
    h("h3", {}, t("Bu hafta")),
    h("div", { className: "sp-days", style: `--most: ${most}` }, ...days.map((d, i) => {
      const [short, name] = DAYS[i]!;
      const text = t`${name}: ${d.sets} set yapıldı${d.left ? t`, ${d.left} set planlandı` : ""}`;
      const now = d.date.getDate() === today.getDate();
      const old = now ? d.sets - fresh : d.sets;
      return h("div", { className: now ? "today" : "", title: text, role: "img", "aria-label": text },
        h("b", {}, d.sets ? String(d.sets) : ""),
        h("span", { className: "sp-stack" }, ...Array.from({ length: d.sets + d.left }, (_, k) => h("i", k >= old && k < d.sets ? { className: "on new", style: `--n: ${k - old}` } : { className: k < d.sets ? "on" : "" }))),
        h("small", {}, short));
    })),
    h("p", { className: "sp-key" }, h("i", { className: "on" }), t("yapılan set"), h("i", {}), t("planlanan"), h("span", {}, before ? t`Bu hafta ${now} set, geçen hafta ${before} set.` : now ? t`Bu hafta ${now} set yaptınız.` : t("İlk setinizle burası dolmaya başlar."))));
}

export interface MenuDeps {
  spor(): SporState;
  save(next: SporState): void;
  start(tasks: Task[]): void;
  /** `end`: seansın sonu; yanında model vedalaşır. */
  show(nodes: Node[], end?: boolean): void;
  /** Sol alttaki Velmor'un bu sayfadaki sözü */
  say(text: string): void;
}

export class Menu {
  constructor(private deps: MenuDeps) {}

  private show(nodes: Node[], end = false): void {
    this.deps.show(nodes, end);
    paint();
  }

  home(): void {
    const spor = this.deps.spor();
    const today = new Date();
    const tasks = tasksOf(spor, today);
    const done = tasks.reduce((sum, t) => sum + t.done, 0);
    const left = tasks.reduce((sum, t) => sum + t.sets, 0) - done;
    this.deps.say(!tasks.length ? t("Bugün dinlenme günü. İsterseniz yine de çalışırız.") : !left ? t("Bugünlük bu kadar, elinize sağlık.") : done ? t`${left} set kaldı, sonrası dinlenme.` : t`Bugün ${left} set var. Hazır olunca başlayalım.`);
    this.show([
      h("section", { className: "sp-today" },
        h("h2", {}, tasks.length && !left ? t("Bugünkü spor bitti") : t("Bugün")),
        ...(tasks.length
          ? [
              h("ul", {}, ...tasks.map((t) => h("li", { className: t.done >= t.sets ? "done" : "" },
                thumb(t.id, 96), h("span", {}, h("strong", {}, EXERCISES[t.id].name), h("small", {}, setsOf(t))), blocks(t.done, t.sets - t.done)))),
            ]
          : [h("p", {}, t("Bugün programda hareket yok. Dinlenebilir ya da tek bir hareket seçebilirsiniz."))]),
        h("div", { className: "row" },
          tasks.length > 0 && h("button", { type: "button", className: "sp-go", onclick: () => this.deps.start(tasks) }, icon("sp-surdur"), !left ? t("Yeniden yap") : done ? t("Kaldığınız yerden sürdürün") : t("Başla")),
          h("button", { type: "button", className: tasks.length ? "ghost plain" : "ghost", onclick: () => this.plan() }, icon("edit"), t("Programı düzenle")))),
      h("div", { className: "sp-side" }, weekChart(spor, today),
      h("section", { className: "sp-pick" },
        h("h3", {}, t("Tek hareket çalışın")),
        h("div", {}, ...EXERCISE_IDS.map((id) => {
          const { sets, amount } = spor.plan.find((p) => p.id === id)!;
          const b = h("button", { type: "button", className: "ghost", onclick: () => this.deps.start([{ id, sets, amount, done: 0 }]) });
          b.append(thumb(id, 104, b), EXERCISES[id].name, h("small", {}, setsOf({ id, sets, amount, done: 0 })));
          return b;
        })))),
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
        h("button", { type: "button", className: "ghost", "aria-label": t`${label}: azalt`, onclick: () => by(-1) }, "−"), out,
        h("button", { type: "button", className: "ghost", "aria-label": t`${label}: artır`, onclick: () => by(1) }, "+"));
    };
    this.deps.say(t("Değişiklikler kendiliğinden kaydedilir."));
    this.show([
      h("section", { className: "sp-plan" },
        h("h2", {}, t("Programınız")),
        h("p", {}, t("Her hareketin günlerine dokunun; dolu günlerde yapılır.")),
        ...spor.plan.map(({ id, sets, amount, days }) => {
          const { name, unit } = EXERCISES[id];
          const edit = (fn: (p: SporState["plan"][number]) => void) => change((s) => fn(s.plan.find((p) => p.id === id)!));
          return h("div", { className: "sp-row" },
            thumb(id, 68), h("strong", {}, name),
            h("span", { className: "sp-week-days", role: "group", "aria-label": t`${name} günleri` }, ...DAYS.map(([short, long, day]) => {
              const b = h("button", { type: "button", "aria-pressed": String(days.includes(day)), title: long, onclick: () => {
                const on = b.getAttribute("aria-pressed") !== "true";
                b.setAttribute("aria-pressed", String(on));
                edit((p) => (p.days = on ? [...p.days, day] : p.days.filter((d) => d !== day)));
              } }, short);
              return b;
            })),
            stepper(t`${name} set¦ayar`, sets, LIMITS.sets, 1, (n) => t`${n} set`, (n) => edit((p) => (p.sets = n))),
            stepper(unit === "second" ? t`${name} saniye¦ayar` : t`${name} tekrar¦ayar`, amount, amountLimits(id), unit === "second" ? 5 : 1, (n) => amountText(id, n), (n) => edit((p) => (p.amount = n))));
        }),
        h("div", { className: "sp-row last" }, h("strong", {}, t("Setler arasında dinlenme")),
          stepper(t("Dinlenme"), spor.rest, LIMITS.rest, 5, (n) => t`${n} saniye`, (n) => change((s) => (s.rest = n)))),
        h("button", { type: "button", onclick: () => this.home() }, icon("check"), t("Tamam"))),
    ]);
  }

  /** `said`: seansın sonunda söylenen */
  end({ total, tip }: Workout, said: string): void {
    this.deps.say(said);
    const { sets, reps, clean, judged } = total;
    this.show([
      h("section", { className: "sp-end" },
        h("h2", {}, sets ? t("Elinize sağlık") : t("Seans bitti")),
        blocks(sets, 0),
        h("p", { className: "sp-big" }, sets ? t`${sets} set tamam` : t("Sayılan bir set olmadı.")),
        judged && h("p", {}, clean >= reps ? t("Hepsi hatasızdı.") : clean ? t`Sayılanların ${clean} tanesi hatasızdı.` : t("Bir dahaki sefere daha yavaş ve temiz yapmayı deneyin.")),
        tip && h("p", { className: "sp-tip" }, t("En çok şuna dikkat edin: "), h("strong", {}, tip)),
        h("button", { type: "button", onclick: () => this.home() }, t("Menüye dön"))),
      weekChart(this.deps.spor(), new Date(), sets),
    ], true);
  }
}
