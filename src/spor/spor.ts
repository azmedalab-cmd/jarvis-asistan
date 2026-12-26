import type { Camera } from "../camera/camera";
import type { StageFrame } from "../camera/stage";
import { h, icon } from "../dom";
import type { SporSound } from "../ui-sounds";
import type { Verdict } from "./coach";
import { beside, drawBody, WRONG, type Area } from "./draw";
import { redress } from "./dress";
import { EXERCISES, type Segment, type View } from "./exercises";
import type { ExerciseId } from "./figure";
import { allDone, midSet, setDone, type SetDone, type SporNow } from "./hoca";
import type { P } from "./human-light";
import { amountText, blocks, Menu } from "./menu";
import { tasksOf, withSet, Workout, type SporState, type Task } from "./program";
import { Flight } from "./spark";
import { brushOf } from "./pen-gl";
import { Trainer } from "./trainer";
import { lowerFirst, t } from "../i18n";
import { boxOf } from "../home-scene";
import { beat } from "../sahne/beat";
import { showPicture } from "../camera/picture";
import { barButton, Says, vanish, workBar } from "../work";

export interface SporDeps {
  camera: Camera;
  /** Görüntü pencere düğmelerinin altında da sürer. */
  glass(on: boolean): Promise<void>;
  spor(): SporState;
  save(next: SporState): void;
  /** Yalnızca sesle söyler; sohbete yazılmaz. */
  say(text: string): void;
  speaking(): boolean;
  /** Kısık haber sesi (`ui-sounds.ts`) */
  sound: SporSound;
  /** Süren kapı bitince çözülür; kapı yoksa boştur. */
  landed(): Promise<void> | undefined;
  /** Göz buraya bakar (CSS pikseli); yer verilmezse bırakır. */
  watch(at?: { x: number; y: number }): void;
  /** Modelin ışığı göze döndü: doğduktan sonra ya da seansın sonunda. */
  lit(kind: "home" | "farewell"): void;
  /** Ekran kapandı; bellek boşaldı. */
  closed(): void;
}

/** Duran kişiye model hareketi yeniden göstermeye başlar. */
const IDLE_MS = 2500;
/** Yanlış bu kadar sürünce sesle de söylenir; aynı söz ve herhangi iki söz arasındaki en kısa süre */
const SPEAK_AFTER_MS = 600;
const SAME_MS = 11_000;
const ANY_MS = 4000;
/** Yön verme (geri çekilin) hemen söylenmez: kişi zaten yerine geçiyor olabilir. */
const HINT_AFTER_MS = 2500;
/** Düzeltme yazısı en az bu kadar durur ki okunabilsin; yanlış bu sırada düzelirse yeşile döner. */
const READ_MS = 2200;
/** Yer yazısı bu kadar sürmeden değişmez; kıpırdanınca yanıp sönmesin. */
const NOTE_MS = 400;
/** Yerinde bu kadar durunca "hazır" sesi gelir (sayma da o sıra başlar). */
const STEADY_MS = 700;
/** Modelin kutusu yer değiştirince (kamera yoksa büyür) bu sürede oraya kayar. */
const SLIDE_MS = 480;
/** Uzun arada kamera ve vücut modeli boşuna çalışmasın; sürdürünce yeniden açılır. */
const PAUSE_OFF_MS = 60_000;

/**
 * Spor ekranı. `main.ts` yalnızca açılırken yükler; `close` her şeyi bellekten çıkarır. Kamera menüde kapalıdır,
 * hareket başlayınca açılır.
 *
 * Dışarıdan kullanım (düğmeler de bunları çağırır): `today` bugünkü sporu, `one` tek hareketi başlatır; `pause`, `skip`,
 * `menu`, `close`; `count` süren setin tekrarıdır.
 */
export class Spor {
  private root: HTMLElement;
  private video = h("video", { muted: true, autoplay: true, playsInline: true, "aria-hidden": "true" });
  private canvas = h("canvas", { "aria-hidden": "true" });
  private modelCanvas = h("canvas", { "aria-hidden": "true" });
  private views = h("div", { className: "sp-views", role: "group", "aria-label": t("Modelin görünümü") });
  private model = h("figure", { className: "sp-model" }, this.modelCanvas, this.views);
  private fixPlace = h("b", {});
  private fixText = h("span", {});
  private fix = h("p", { className: "sp-fix", hidden: true, role: "status" }, this.fixPlace, this.fixText);
  /** Yanlış yer gösterilirken kullanıcının kendisi, küçük; öbür zaman görüntü bağlı değildir. */
  private you = h("video", { muted: true, autoplay: true, playsInline: true, "aria-hidden": "true" });
  private youBox = h("figure", { className: "sp-you", hidden: true }, this.you, h("figcaption", {}, t("Siz")));
  /** Dinlenirken biten setin özeti */
  private rested = h("div", { className: "sp-rest" });
  /** Sol altta Velmor ve sözü */
  private says = new Says();
  private bar = workBar(barButton(t("Kapat"), "close", () => this.close()));
  /** Biten son set ve o sette son görülen hata */
  private last?: SetDone | undefined;
  private tip = "";
  private name = h("h2", {});
  private number = h("strong", {});
  private goal = h("span", {});
  private sets = h("div", {});
  private score = h("div", { className: "sp-score" }, this.name, h("p", {}, this.number, this.goal), this.sets);
  private panel = h("div", { className: "sp-panel" });
  private pauseButton = h("button", { type: "button", className: "ghost" });
  private skipButton = h("button", { type: "button" });
  private g = this.canvas.getContext("2d")!;
  private mg = brushOf(this.modelCanvas);

  private menuPages: Menu;
  private workout?: Workout | undefined;
  private frame?: StageFrame | undefined;
  private verdict?: Verdict | undefined;
  /** Kamera yoksa kullanıcı modelle birlikte yapar, setin bittiğini kendisi söyler. */
  private blind = false;
  /** Kamera açılırken durur; o sırada gelen "kapalı" haberi kamera yok demek değildir. */
  private opening: object | undefined;
  /** Kullanıcının seçtiği görünüm; seçmediyse kendisi nasıl duruyorsa model de öyle durur. */
  private chosen?: View | undefined;
  /** Hareketi gösteren kişi; seans boyunca birdir (`trainer.ts`). */
  private trainer?: Trainer | undefined;
  /** Gözle model arasında uçan ışıklar; `birth`, modelin doğacağı yere uçandır. */
  private flights = new Set<Flight>();
  private birth?: Flight | undefined;
  private calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  /** Kullanıcının hareket ettiği son an */
  private movedAt = -Infinity;
  /** Vedalaşan modelin son hareketi */
  private leaving: ExerciseId = "squat";
  /** Modelin son çiziminden beri geçen süre (sn) */
  private owed = 0;
  private loopAt = 0;
  /** Kullanıcının tuvalinde silinecek çizgi var. */
  private marked = false;
  /** Sıradaki çizim; 0 ise çizilmiyor */
  private raf = 0;
  private rest?: ReturnType<typeof setTimeout> | undefined;
  private shown = true;
  private closed = false;
  private off: (() => void)[] = [];
  private lock?: Promise<WakeLockSentinel | undefined> | undefined;

  /** Son duyurulan saniye; aynısı iki kez çalmaz. */
  private told = -1;
  /** Ne zamandır yerinde; duyurulduysa sonsuz */
  private steady?: number | undefined;
  private warned = false;
  /** Söylenen ve düzelmesi beklenen hata */
  private corrected = "";
  /** Son ara sözün söylendiği tekrar */
  private cued = 0;
  private spoken = new Map<string, number>();
  private spokeAt = -Infinity;
  private fixed: { text: string; at: number; place?: P } = { text: "", at: -Infinity };
  private noted = { text: "", at: 0 };
  private pending?: { text: string; at: number } | undefined;

  constructor(private deps: SporDeps) {
    this.root = h("section", { id: "spor", "aria-label": t("Spor") },
      h("div", { className: "sp-seen" }, this.video, this.canvas), this.model, this.score, this.rested, this.youBox, this.fix, this.panel, this.bar.root,
      h("div", { className: "sp-foot" }, this.says.root,
        h("div", { className: "sp-tools" }, h("button", { type: "button", className: "ghost", onclick: () => this.menu() }, icon("modes"), t("Menü")), this.pauseButton, this.skipButton)));
    this.pauseButton.addEventListener("click", () => this.pause());
    this.skipButton.addEventListener("click", () => this.skip());
    for (const [view, label] of [["front", t("Önden")], ["side", t("Yandan")]] as const) {
      const b = h("button", { type: "button", onclick: () => ((this.chosen = view), this.wake()) }, label);
      b.dataset.view = view;
      this.views.append(b);
    }
    document.body.append(this.root);
    document.body.dataset.spor = "open";
    redress();
    this.menuPages = new Menu({
      spor: deps.spor, save: deps.save, start: (tasks) => this.start(tasks),
      say: (text) => {
        this.says.idle(text);
        this.says.tip(t("Kamera yalnızca hareket sırasında açılır; görüntünüz bilgisayardan çıkmaz ve kaydedilmez. Ağrı hissederseniz hemen durun."));
      },
      show: (nodes, end) => {
        if (!end) this.dismiss();
        if (end) this.root.dataset.end = this.trainer && !this.trainer.gone && !this.calm ? "model" : "";
        else delete this.root.dataset.end;
        this.panel.replaceChildren(...nodes);
        this.panel.scrollTop = 0;
      },
    });
    const on = (target: EventTarget, type: string, fn: (e: any) => void, options?: AddEventListenerOptions) => {
      target.addEventListener(type, fn, options);
      this.off.push(() => target.removeEventListener(type, fn, options));
    };
    // Ana ekranın Esc tuşu (konuşmayı kes) araya girmesin.
    on(window, "keydown", (e: KeyboardEvent) => {
      if (document.querySelector("dialog[open]")) return;
      if (e.key === "Escape") this.close();
      else if (e.code === "Space" && this.workout) this.pause();
      else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    }, { capture: true });
    const size = new ResizeObserver(() => this.resize());
    size.observe(this.canvas);
    // Kutu dinlenirken büyür, menüde ise hiç yer kaplamaz.
    size.observe(this.modelCanvas);
    this.off.push(() => size.disconnect(), deps.camera.onChange(() => this.showCamera()));
    void deps.glass(true);
    this.menu();
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.says.stop();
    this.bar.off();
    this.sleep();
    this.off.forEach((fn) => fn());
    this.stopCamera();
    this.deps.watch();
    delete document.body.dataset.spor;
    vanish(this.root, () => this.mg.dispose?.());
    void this.deps.glass(false);
    this.deps.closed();
  }

  /** Pencere gizlenince spor kendiliğinden ara verir; kamera ve çizim durur, sürdürünce yeniden açılır. */
  visible(on: boolean): void {
    this.shown = on;
    if (!on && !this.workout) this.dismiss();
    if (!this.workout) return;
    if (on) return this.wake();
    this.pause(true);
    this.stopCamera();
    this.sleep();
  }

  /** Bugünkü spor; programda bugün için bir şey yoksa `false` */
  today(): boolean {
    const tasks = tasksOf(this.deps.spor(), new Date());
    if (tasks.length) this.start(tasks);
    return tasks.length > 0;
  }

  /** `own`: sözle istenen set ve tekrar; programı değiştirmez. */
  one(id: ExerciseId, own: { sets?: number; amount?: number } = {}): void {
    const { sets, amount } = this.deps.spor().plan.find((p) => p.id === id)!;
    this.start([{ id, sets, amount, ...own, done: 0 }]);
  }

  menu(): void {
    this.workout = undefined;
    this.sleep();
    this.stopCamera();
    this.root.dataset.view = "menu";
    this.says.tell("", 0);
    this.menuPages.home();
  }

  pause(on = !this.workout?.paused): void {
    const { workout } = this;
    if (!workout || workout.stage === "done" || on === workout.paused) return;
    workout.pause(on);
    this.verdict = undefined;
    clearTimeout(this.rest);
    if (on) this.rest = setTimeout(() => this.stopCamera(), PAUSE_OFF_MS);
    else if (this.deps.camera.state === "off") void this.openCamera();
    this.showStage();
  }

  /** Dinlenmeyi ya da seti bitirir. */
  skip(): void {
    const { workout } = this;
    if (!workout) return;
    if (workout.paused) this.pause(false);
    if (workout.stage === "rest") workout.next();
    else workout.finish(this.blind ? workout.task.amount : undefined);
    this.moved();
  }

  /** Süren setin tekrarı (plankta saniye) */
  get count(): number | null {
    return this.workout?.stage === "work" ? this.workout.count : null;
  }

  /** Süren seans; menüde `null` */
  get now(): SporNow | null {
    const { workout, verdict } = this;
    if (!workout) return null;
    const { task, stage, paused, count, left, tasks } = workout;
    const sets = tasks.reduce((sum, t) => sum + t.sets - t.done, 0);
    return {
      id: task.id, resting: stage === "rest", paused, count, amount: task.amount, set: task.done + 1, sets: task.sets, setsLeft: sets, rest: Math.max(0, Math.ceil(left / 1000)),
      next: tasks.slice(tasks.indexOf(task) + 1).filter((t) => t.done < t.sets).map((t) => t.id),
      blind: this.blind, seen: !this.blind && !!verdict && verdict.state !== "away", fault: verdict?.faults[0]?.text ?? "", hint: verdict?.hint ?? "", reps: verdict?.reps ?? 0, clean: verdict?.clean ?? 0, tip: this.tip,
    };
  }

  /** Duyulan söz ve cevap; sohbet bu ekranın arkasında kalır. */
  tell(text: string, ms = 5000): void {
    this.says.tell(text, ms);
  }

  // ---- Seans ----

  private start(tasks: Task[]): void {
    this.last = undefined;
    this.blind = false;
    this.workout = new Workout(tasks.map((t) => ({ ...t })), this.deps.spor().rest, {
      set: (id, reps, clean) => {
        this.last = { id, reps, clean, judged: !this.blind };
        this.deps.save(withSet(this.deps.spor(), new Date(), id, reps, clean));
      },
    });
    this.root.dataset.view = "train";
    this.root.dataset.camera = "";
    delete this.root.dataset.end;
    this.panel.replaceChildren();
    this.says.tell("", 0);
    this.says.tip("");
    this.spoken.clear();
    if (!this.warned) this.speak(t("Ağrı olursa hemen durun."), 0);
    this.warned = true;
    this.moved();
    void this.openCamera();
    void this.summon();
  }

  /** Model gözün ışığından doğar. Kapı açılıyorsa onu bekler; seans ise hiçbirini beklemez. */
  private async summon(): Promise<void> {
    this.dismiss();
    const trainer = (this.trainer = new Trainer({ calm: this.calm }));
    trainer.onlight = (kind, at) => this.fly(this.inModel(at), this.eye, () => (this.deps.watch(), this.deps.lit(kind)));
    await this.deps.landed();
    if (this.closed || this.trainer !== trainer || !this.workout) return;
    this.look();
    // Işık yoldayken seans bitmiş olabilir.
    this.birth = this.fly(this.eye, this.inModel(trainer.head), () => {
      this.birth = undefined;
      this.workout ? trainer.appear(this.aim() * 0.3) : this.dismiss();
    });
    this.wake();
  }
  private dismiss(): void {
    this.trainer = undefined;
    this.deps.watch();
    if (this.root.dataset.end) this.root.dataset.end = "";
    this.birth = undefined;
    for (const flight of this.flights) flight.stop();
    this.flights.clear();
    this.mg.clearRect(0, 0, this.modelCanvas.width, this.modelCanvas.height);
  }
  /** Gözbebeğinin ve modeldeki bir yerin sayfadaki pikseli; `at`, model kutusunun eni 1 sayılarak */
  private get eye(): P {
    const { x, y, w, h: tall } = boxOf(document.getElementById("orb")!) ?? { x: 0, y: innerHeight, w: 0, h: 0 };
    return [x + w * 0.45, y + tall * 0.5];
  }
  private inModel([x, y]: P): P {
    const box = boxOf(this.modelCanvas) ?? { x: 0, y: 0, w: 0 };
    return [box.x + x * box.w, box.y + y * box.w];
  }
  /** Göz modele bakar; ışığı dönünce yine kullanıcıya. */
  private look(): void {
    if (this.calm) return;
    const [x, y] = this.inModel([0.5, 0.35]);
    this.deps.watch({ x, y });
  }
  private fly(from: P, to: P, landed: () => void): Flight | undefined {
    if (this.calm) return void landed();
    const flight = new Flight(this.root, from, to, landed);
    this.flights.add(flight);
    return flight;
  }

  /** Yeni set, dinlenme ya da son */
  private moved(): void {
    const { workout } = this;
    if (!workout) return;
    this.verdict = this.chosen = this.pending = undefined;
    this.fixed.text = this.corrected = "";
    this.cued = 0;
    this.told = -1;
    this.steady = undefined;
    this.movedAt = -Infinity;
    if (workout.stage === "done") {
      this.deps.sound("done");
      // Önce seans biter: kamera kapanırken düzen "kamerasız" yerleşime geçip modeli ortaya sıçratmasın.
      this.workout = undefined;
      this.stopCamera();
      const text = allDone(workout.total, workout.tasks.map((t) => t.id), this.deps.spor(), new Date());
      this.speak(text, 0);
      // Yazı hemen gelir; model yanında büyüyüp sevinir, ışığa döner.
      this.reframe(() => {
        this.root.dataset.view = "menu";
        this.menuPages.end(workout, text);
      });
      // Model hiç doğmadıysa, hareket azaltılmışsa ya da ona yer yoksa vedalaşacak kimse yoktur.
      if (!this.root.dataset.end || !boxOf(this.modelCanvas)) return this.dismiss();
      this.leaving = workout.task.id;
      this.trainer!.vanish();
      this.look();
      return this.wake();
    }
    const { name } = EXERCISES[workout.task.id];
    if (workout.stage === "rest") {
      this.deps.sound("set");
      const next = workout.task.done && this.tip ? t` Sonrakinde: ${lowerFirst(this.tip)}.` : "";
      this.rested.replaceChildren(h("h2", {}, setDone(this.last, "")), h("p", {}, `${t("Biraz dinlenin, su için.")}${next}`));
    }
    if (workout.stage === "rest") this.speak(t`${setDone(this.last, workout.task.done ? this.tip : "")} Biraz dinlenin.${workout.task.done ? "" : t` Sırada ${name} var.`}`, 0, false);
    this.last = undefined;
    if (workout.stage === "work") {
      this.tip = "";
      this.speak(`${name}. ${EXERCISES[workout.task.id].start}.`, 0);
    }
    this.showStage();
  }

  private showStage(): void {
    const { workout } = this;
    if (!workout) return;
    const { task, stage, paused } = workout;
    this.reframe(() => (this.root.dataset.stage = paused ? "paused" : stage));
    this.name.textContent = stage === "rest" ? t`Sırada: ${EXERCISES[task.id].name}` : EXERCISES[task.id].name;
    this.sets.replaceChildren(blocks(task.done, task.sets - task.done));
    this.pauseButton.replaceChildren(icon(paused ? "sp-surdur" : "sp-dur"), paused ? t("Sürdür") : t("Ara ver"));
    this.skipButton.replaceChildren(icon("check"), stage === "rest" ? t("Dinlenmeyi bitir") : t("Seti bitir"));
    this.showNumbers();
    this.wake();
  }

  private showNumbers(): void {
    const { workout } = this;
    if (!workout) return;
    const { task, stage } = workout;
    const rest = stage === "rest";
    const second = EXERCISES[task.id].unit === "second";
    const shown = String(rest ? Math.max(0, Math.ceil(workout.left / 1000)) : workout.count);
    // Sayılan her tekrarda rakam bir kez vurur; bakmadan da görülür.
    if (!rest && !second && !this.calm && Number(shown) > Number(this.number.textContent) && this.number.textContent) this.number.animate([{ scale: 1.13 }, { scale: 1 }], { duration: 320, easing: "cubic-bezier(0.16, 1, 0.3, 1)" });
    put(this.number, shown);
    put(this.goal, rest ? t("saniye dinlenme") : `/ ${amountText(task.id, task.amount)}`);
    this.score.dataset.unit = second ? "second" : "rep";
  }

  // ---- Kamera ----

  private async openCamera(): Promise<void> {
    this.lock ??= navigator.wakeLock?.request("screen").catch(() => undefined);
    const opening = (this.opening = {});
    const result = await this.deps.camera.openStage({ body: true }, (frame) => this.see(frame));
    // Bu arada yeniden açıldıysa sonucu öbürü bildirir.
    if (this.opening !== opening) return;
    this.opening = undefined;
    // Beklerken menüye dönüldüyse ya da pencere gizlendiyse kamera açık kalmasın.
    if (this.closed || !this.workout || !this.shown) return this.stopCamera();
    this.blind = !result.ok;
    this.showCamera();
  }

  private stopCamera(): void {
    this.deps.camera.closeStage();
    this.video.srcObject = null;
    this.frame = this.verdict = undefined;
    void this.lock?.then((l) => l?.release()).catch(() => {});
    this.lock = undefined;
  }

  private showCamera(): void {
    if (!this.workout) return;
    const { stream, state } = this.deps.camera;
    showPicture(this.video, stream);
    this.reframe(() => (this.root.dataset.camera = stream ? "on" : state === "opening" ? "" : "off"));
    // Kamera sonradan takıldıysa kendiliğinden sayılmaya başlanır.
    if (state === "on") this.blind = false;
    // Ara verince kamera kendiliğinden kapanır; o set yine kameranın saydığı kadardır.
    else if (state === "missing" || (state === "off" && !this.opening && !this.workout.paused)) this.blind = true;
    this.wake();
  }

  private see(frame: StageFrame): void {
    const { workout } = this;
    if (this.closed || !workout) return;
    this.frame = frame;
    const { stage } = workout;
    this.verdict = workout.see(frame.body, frame.at, frame.aspect);
    if (this.verdict) this.coach(this.verdict, workout);
    if (this.verdict && workout.stage === stage) this.signal(this.verdict, workout);
    if (workout.stage !== stage) this.moved();
    this.wake();
  }

  // ---- Söz ----

  /** Ekrana bakmadan yapılabilsin: yerini alınca, her tekrarda ve plankın son saniyelerinde kısa bir ses. */
  private signal(v: Verdict, { task, count }: Workout): void {
    const now = performance.now();
    this.steady = v.state === "away" ? undefined : (this.steady ?? now);
    // Bir kez duyurulur; yerinden ayrılıp dönerse yeniden.
    if (now - (this.steady ?? now) > STEADY_MS) {
      this.steady = Infinity;
      this.deps.sound("ready");
    }
    if (v.event) this.deps.sound(v.event, v.reps / task.amount);
    if (EXERCISES[task.id].unit === "second") this.tick(task.amount - count);
  }

  /** Son üç saniye */
  private tick(left: number): void {
    if (left === this.told || left < 1 || left > 3) return;
    this.told = left;
    this.deps.sound("tick");
  }

  /** Antrenörün gördüğünü kısa ve seyrek söyler. */
  private coach(v: Verdict, workout: Workout): void {
    const now = performance.now();
    const text = v.faults[0]?.text ?? (v.state === "away" ? v.hint : "");
    if (this.pending?.text !== text) this.pending = { text, at: now };
    if (text && now - this.pending!.at > (v.faults.length ? SPEAK_AFTER_MS : HINT_AFTER_MS)) this.speak(text);
    // Söylenen hata düzelince bir kez onaylanır; hangi hareketin doğru olduğu böyle anlaşılır.
    if (v.faults[0]) this.tip = v.faults[0].text;
    if (v.faults[0] && this.spoken.has(v.faults[0].text)) this.corrected = v.faults[0].text;
    else if (this.corrected && v.event === "rep" && !v.faults.length) {
      this.corrected = "";
      return this.speak(t("Evet, böyle."), 0);
    }
    const cue = midSet(workout.task.id, workout.count, workout.task.amount, this.cued);
    if (!cue) return;
    this.cued = workout.count;
    this.speak(cue, 0);
  }

  /** Sesle söyler ve yazar. Yanlışın kendisi zaten yanlış yerin yanında yazar. */
  private speak(text: string, gap = ANY_MS, write = true): void {
    const now = performance.now();
    if (now - this.spokeAt < gap || now - (this.spoken.get(text) ?? -Infinity) < SAME_MS || (gap && this.deps.speaking())) return;
    this.spokeAt = now;
    this.spoken.set(text, now);
    this.deps.say(text);
    if (write && text !== this.fixed.text && text !== this.verdict?.faults[0]?.text) this.tell(text, 3000 + text.length * 50);
  }

  // ---- Çizim ----

  private resize(): void {
    const { clientWidth, clientHeight } = this.canvas;
    // Çizgiler kalındır; büyük ekranda her pikseli çizmek ekran kartını boşuna yorar.
    this.canvas.width = Math.max(1, clientWidth);
    this.canvas.height = Math.max(1, clientHeight);
    const px = Math.round(this.modelCanvas.clientWidth * Math.min(1.5, devicePixelRatio)) || 1;
    if (px !== this.modelCanvas.width) {
      this.modelCanvas.width = this.modelCanvas.height = px;
      this.trainer?.draw(this.mg, px);
    }
    this.wake();
  }
  /** `change` modelin kutusunu değiştirir; model yeni yerine sıçramaz, kayar. */
  private reframe(change: () => void): void {
    const from = boxOf(this.modelCanvas);
    change();
    const to = boxOf(this.modelCanvas);
    if (this.calm || !from || !to || !this.trainer || (from.x === to.x && from.y === to.y && from.w === to.w)) return;
    if (this.trainer.gone) {
      // Model daha doğmadı; ona uçan ışık da yeni yere döner.
      const turned = this.birth?.turn(this.inModel(this.trainer.head));
      if (!turned) return;
      this.flights.delete(this.birth!);
      this.flights.add((this.birth = turned));
      return this.look();
    }
    this.modelCanvas.animate([{ transform: `translate(${from.x - to.x}px, ${from.y - to.y}px) scale(${from.w / to.w})` }, { transform: "none" }], { duration: SLIDE_MS, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
  }

  /** Seans, vedalaşan model ya da uçan ışık varken çizilir. */
  private get busy(): boolean {
    return !!this.workout || this.flights.size > 0 || (!!this.trainer && !this.trainer.gone);
  }
  private wake(): void {
    if (!this.raf && !this.closed && this.busy && this.shown) this.raf = requestAnimationFrame(this.loop);
  }

  private sleep(): void {
    clearTimeout(this.rest);
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  private loop = (now: number): void => {
    if (!this.busy) return void (this.raf = 0);
    this.raf = requestAnimationFrame(this.loop);
    // Arada pencere gizlendiyse geçen süre bir anda oynamaz.
    const dt = Math.min(0.1, (now - this.loopAt) / 1000);
    this.loopAt = now;
    for (const flight of this.flights) if (flight.step(dt)) this.flights.delete(flight);
    // Kullanıcının iskeleti saniyede ~30 kez çizilir: vücut modeli daha hızlı bilgi vermez, ekran kartı ona kalsın.
    const due = beat(now);
    this.drawModel(now, dt, due);
    if (!this.workout || !due) return;
    const { stage } = this.workout;
    this.workout.tick(now);
    if (this.workout.stage !== stage) this.moved();
    if (!this.workout) return;
    if (this.workout.stage === "rest" && !this.workout.paused) this.tick(Math.ceil(this.workout.left / 1000));
    this.showNumbers();
    this.drawUser(now);
  };

  /** Modelin bakacağı yön (derece) */
  private aim(): number {
    const v = this.verdict;
    const exercise = EXERCISES[this.workout!.task.id];
    const view = this.chosen ?? (v && v.state !== "away" ? v.view : exercise.view);
    for (const b of this.views.children as HTMLCollectionOf<HTMLElement>) b.setAttribute("aria-pressed", String(b.dataset.view === view));
    return view === "front" ? 0 : 80 * (v?.facing ?? 1);
  }

  /** Modelin bir çizimi. Kullanıcı hareketteyken onunla ilerler, durunca doğrusunu yeniden gösterir. */
  private drawModel(now: number, dt: number, due: boolean): void {
    const { trainer, workout, verdict: v } = this;
    if (!trainer) return;
    this.owed += dt;
    // Tam ekran bir uygulama açıkken yarı sıklıkta çizilir.
    const fps = (document.body.dataset.pace || "full") === "full" ? trainer.fps : trainer.fps / 2;
    if (fps > 30 ? this.owed < 0.014 : !due || this.owed < 1 / fps - 0.012) return;
    if (v && workout && v.state !== "away" && EXERCISES[workout.task.id].unit === "rep" && (v.state === "work" || v.progress > 0.12)) this.movedAt = now;
    trainer.step(Math.min(0.1, this.owed), {
      id: workout?.task.id ?? this.leaving, stage: !workout ? "rest" : workout.paused ? "paused" : workout.stage === "rest" ? "rest" : "work",
      lead: v && now - this.movedAt < IDLE_MS ? v.progress : null, yaw: workout ? this.aim() : 0, fix: v?.faults.flatMap((f) => f.limbs),
    });
    this.owed = 0;
    trainer.draw(this.mg, this.modelCanvas.width);
    // Işığa döndü: yerine hafta çizelgesi gelir.
    if (trainer.gone && this.root.dataset.end) this.root.dataset.end = "";
  }

  /** Görüntünün ekranda kapladığı yer. Kırpılmaz: baş ve ayaklar hep görünsün. */
  private area(aspect: number): Area {
    const { width: w, height } = this.canvas;
    const width = Math.min(w, height * aspect);
    return { x: (w - width) / 2, y: (height - width / aspect) / 2, width, height: width / aspect };
  }

  private drawUser(now: number): void {
    const { g, canvas, frame, verdict: v, workout } = this;
    // Boş tuval silinmez: ekranın tamamı boşuna yeniden kurulur.
    if (this.marked) g.clearRect(0, 0, canvas.width, canvas.height);
    this.marked = !!v && !!frame?.body && !frame.body.lost;
    const spot = v && frame?.body && !frame.body.lost ? drawBody(g, frame.body, v, this.area(frame.aspect), Math.min(120, now - frame.at), now) : null;
    const fault = v?.faults[0];
    if (fault && fault.text !== this.fixed.text) this.fixed = { text: fault.text, at: now };
    const reading = !!v && v.state !== "away" && now - this.fixed.at < READ_MS;
    if (!fault && !reading) this.fixed.text = "";
    put(this.fixText, this.fixed.text);
    if (fault) put(this.fixPlace, placeOf(fault.limbs[0]));
    else if (reading) put(this.fixPlace, t("Düzeldi"));
    this.fix.hidden = !this.fixed.text;
    this.showYou(!!this.fixed.text);
    this.fix.classList.toggle("ok", !fault);
    if (fault) this.placeFix(spot);
    const note = this.noteText(workout!, v);
    if (note !== this.noted.text) this.noted = { text: note, at: now };
    if (now - this.noted.at >= NOTE_MS) this.says.idle(note);
    this.root.dataset.fault = fault ? "yes" : "";
  }

  private noteText({ paused, stage, coach, tasks }: Workout, v?: Verdict): string {
    if (paused) return t("Ara verdiniz. Sürdürmek için boşluk tuşuna basın.");
    if (stage === "rest") return t`${tasks.reduce((sum, x) => sum + x.sets - x.done, 0)} set kaldı, sonrası dinlenme.`;
    const { camera } = this.deps;
    if (camera.state === "opening" || (this.frame === undefined && camera.state === "on")) return camera.state === "on" ? t("Kamera hazırlanıyor.") : camera.text;
    if (this.blind) return t`${camera.state === "missing" ? camera.text : t("Kamerayı açamadım.")} Modelle birlikte yapın, bitince “Seti bitir”e basın.`;
    if (!v) return "";
    // Aynı anda tek söz: düzeltme dururken yer önerisi beklesin.
    if (v.state !== "away" && (v.faults.length || this.fixed.text)) return t("Devam edin, sayıyorum.");
    if (v.hint) return v.hint;
    return v.state === "ready" && !v.reps ? t("Hazır. Modelle birlikte başlayın.") : v.state === "away" ? `${coach.exercise.start}.` : t("Devam edin, sayıyorum.");
  }

  /** Kullanıcı yanlışını kendi üstünde de görsün. Büyük görüntü ayardan açıksa gerekmez. */
  private showYou(on: boolean): void {
    const stream = on && this.video.hidden ? (this.deps.camera.stream ?? null) : null;
    if (this.you.srcObject === stream) return;
    this.you.srcObject = stream;
    this.youBox.hidden = !stream;
  }

  /** Düzeltme, yanlış yerin yanında durur; bedenin ve modelin üstüne gelmez. */
  private placeFix(spot: readonly [number, number] | null): void {
    const { clientWidth: w, clientHeight: height } = this.canvas;
    const { offsetLeft: left, offsetTop: top } = this.canvas.parentElement!;
    const { offsetWidth: fw, offsetHeight: fh } = this.fix;
    const { body, aspect } = this.frame!;
    // Beden bir an görünmezse söz olduğu yerde kalır.
    if (!spot && !this.fixed.place && (!body || body.lost)) return;
    const before = !!spot && spot[0] < w / 2;
    let [x, y] = spot ? [before ? spot[0] - fw - 80 : spot[0] + 80, spot[1] - fh - 10] : (this.fixed.place ??= beside(body!, this.area(aspect), w, fw, fh));
    // Yanda yer yoksa başın üstüne çıkar.
    if (x < 20 || x > w - fw - 14) y -= 80;
    x = Math.max(20, Math.min(w - fw - 14, x));
    y = Math.max(8, Math.min(height - fh - 8, y));
    this.fix.classList.toggle("before", before);
    this.fix.style.transform = `translate(${(x + left).toFixed(0)}px, ${(y + top).toFixed(0)}px)`;
    if (!spot) return;
    // Yazıyı yanlış yere bağlayan kesik çizgi
    const { g } = this;
    const from = [before ? x + fw + 8 : x - 8, y + fh / 2] as const;
    g.save();
    g.strokeStyle = WRONG;
    g.lineWidth = 2;
    g.setLineDash([4, 7]);
    g.beginPath();
    g.moveTo(...from);
    g.quadraticCurveTo(spot[0], from[1], ...spot);
    g.stroke();
    g.restore();
  }
}

/** Yanlış yerin adı */
function placeOf(limb?: Segment): string {
  const parts = limb?.join(" ") ?? "";
  if (/Elbow|Wrist/.test(parts)) return t("Kol");
  if (/Knee|Ankle|Heel|Toe/.test(parts)) return t("Bacak");
  if (/Ear|nose/.test(parts)) return t("Baş");
  return parts ? t("Sırt") : "";
}

/** Değişmeyen yazı yeniden yazılmaz: ekran okuyucu boşuna konuşmasın, sayfa yeniden dizilmesin. */
function put(el: HTMLElement, text: string): void {
  if (el.textContent !== text) el.textContent = text;
}
