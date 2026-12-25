import type { Camera } from "../camera/camera";
import type { StageFrame, StageWants } from "../camera/stage";
import type { PaintWish } from "../core/stage";
import type { ActionResult, GameRecord } from "../core/types";
import { h, icon } from "../dom";
import { Boyama } from "./boyama";
import { Reader } from "./eller";
import { clamp, Skill, type Hand, type Input, type Round } from "./kit";
import { GAMES, paintDemo, type Game } from "./liste";
import { DEMO } from "./ogret";
import { cursor, dropSprites, Effects, write } from "./resim";
import { Sounds, type SoundDeps } from "./sesler";

export interface OyunDeps {
  camera: Camera;
  sound: SoundDeps;
  records(): Record<string, GameRecord>;
  setRecord(id: string, record: GameRecord): void;
  savePicture(png: Uint8Array): Promise<ActionResult>;
  /** Görüntü pencere düğmelerinin altında da sürsün. */
  glass(on: boolean): Promise<void>;
  /** Ekran kapandı; bellek boşaldı. */
  closed(): void;
}

type Phase = "menu" | "ready" | "count" | "play" | "end" | "paint";

/** Saniyede ~60 kareden çok çizilmez. Ölçüldü: 60 karede el ve vücut okuması 30 karedekinden seyrek değil. */
const FRAME_MS = 1000 / 60;
/** Oyun tuvalinin en büyük boyu (piksel); büyük pencerede tarayıcı büyütür. */
const MOST_HIGH = 720;
/** Tanıtım en az bu kadar durur; oyuncu bu sürede hazırsa sayım başlar. */
const INTRO_MS = 2600;
const READY_MS = 900;
/** Oyuncu bu kadar görünmezse oyun durur. */
const AWAY_MS = 1800;
const COUNT_MS = 800;
/** Kayıttaki zorluğun bu kadarıyla başlanır: ilk saniyeler ısınmadır. */
const WARM_UP = 0.8;
/** Düğmenin bu kadar (piksel) yanı da düğme sayılır; havadaki parmak titrer. */
const SLACK = 22;
/** İki el istenir: biri kucakta dururken öbürü seçer (bkz. `Game.wants`). */
const MENU_WANTS: StageWants = { hands: 2 };
/** Oyun sürerken yalnızca bu satırdaki (piksel) düğmelere bakılır. */
const BAR_PX = 80;

/**
 * Oyun ekranı: elle boyama ve elle, vücutla oynanan oyunlar. `main.ts` yalnızca açılırken yükler; `close` her şeyi
 * bellekten çıkarır. Bütün düğmelere elle de basılır: üstüne gelip baş ve işaret parmağını birleştirerek.
 *
 * Dışarıdan kullanım: `open("boyama")`, `open("balon")` (kimlikler `liste.ts` içinde), `tell`.
 */
export class Oyun {
  private root: HTMLElement;
  private video = h("video", { muted: true, autoplay: true, playsInline: true, "aria-hidden": "true" });
  private canvas = h("canvas", { className: "oy-stage", "aria-label": "Oyun alanı" });
  private g = this.canvas.getContext("2d")!;
  private panel = h("div", { className: "oy-panel" });
  private note = h("p", { className: "oy-note", role: "status" });
  private marks = h("div", { className: "oy-marks", "aria-hidden": "true" });
  private hud = { score: h("b", {}, "0"), chain: h("span", { className: "chain" }), hearts: h("span", { className: "hearts" }), time: h("i", {}) };
  private hudBox: HTMLElement;
  private toMenu: HTMLButtonElement;

  private reader = new Reader();
  private effects = new Effects();
  private sounds: Sounds;
  private phase: Phase = "menu";
  private game?: Game | undefined;
  private round?: Round | undefined;
  private paint?: Boyama | undefined;
  private demo?: { g: CanvasRenderingContext2D; draw: Game["demo"]; from: number } | undefined;
  private bar?: HTMLElement | undefined;

  private wants?: StageWants | undefined;
  private wanted = 0;
  private size = { w: 1, h: 1, scale: 1 };
  private cursors: HTMLElement[] = [];
  private aimed = new Set<Element>();
  private raf = 0;
  private last = 0;
  private phaseAt = 0;
  private seenAt = -Infinity;
  private awayAt = -Infinity;
  private paused = false;
  private counted = 0;
  private lastTick = 0;
  private shownScore = -1;
  private asleep = false;
  private closed = false;
  private off: (() => void)[] = [];
  private noteTimer?: ReturnType<typeof setTimeout>;

  constructor(private deps: OyunDeps) {
    this.sounds = new Sounds(deps.sound);
    const button = (text: string, glyph: string, onclick: () => void) => h("button", { type: "button", className: "ghost", onclick }, icon(glyph), text);
    this.toMenu = button("Oyunlar", "oy-grid", () => this.leave(() => this.menu()));
    this.hudBox = h("div", { className: "oy-hud", hidden: true }, h("div", {}, this.hud.score, this.hud.chain), h("div", { className: "time" }, this.hud.time), this.hud.hearts);
    this.root = h("section", { id: "oyun", "aria-label": "Oyun" },
      this.video, this.canvas, this.hudBox, this.panel,
      h("div", { className: "oy-bar" }, button("Kapat", "close", () => this.leave(() => this.close())), this.toMenu),
      this.note, this.marks);
    document.body.append(this.root);
    document.body.dataset.oyun = "open";
    this.listen();
    this.resize();
    void deps.glass(true);
    this.menu();
    this.raf = requestAnimationFrame(this.tick);
    setTimeout(() => !this.closed && this.sounds.prepare(), 400);
  }

  private listen(): void {
    const on = <T extends EventTarget>(target: T, type: string, fn: (e: any) => void, options?: AddEventListenerOptions) => {
      target.addEventListener(type, fn, options);
      this.off.push(() => target.removeEventListener(type, fn, options));
    };
    const size = new ResizeObserver(() => this.resize());
    size.observe(this.root);
    this.off.push(() => size.disconnect(), this.deps.camera.onChange(() => this.showCamera()));
    // Ana ekranın Esc tuşu (konuşmayı kes) araya girmesin.
    on(window, "keydown", (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector("dialog[open]")) return;
      e.stopImmediatePropagation();
      this.leave(() => this.close());
    }, { capture: true });
    const point = (e: PointerEvent) => {
      const onButton = e.target instanceof Element && !!e.target.closest("button");
      this.reader.point(e.clientX / this.size.w, e.clientY / this.size.h, (e.buttons & 1) === 1 && !onButton, performance.now());
    };
    for (const type of ["pointermove", "pointerdown", "pointerup", "pointercancel"]) on(this.root, type, point);
  }

  private resize(): void {
    const { clientWidth: w, clientHeight: high } = this.root;
    if (!w || !high) return;
    const scale = Math.min(1, MOST_HIGH / high);
    this.size = { w, h: high, scale };
    this.canvas.width = Math.round(w * scale);
    this.canvas.height = Math.round(high * scale);
    this.paint?.resize();
  }

  // ---- Kamera ----

  private async want(wants: StageWants): Promise<void> {
    const same = this.wants && (["hands", "body", "lips"] as const).every((k) => this.wants![k] === wants[k]);
    if (same || this.asleep) return void (this.wants = wants);
    this.wants = wants;
    this.reader.reset();
    const turn = ++this.wanted;
    const result = await this.deps.camera.openStage(wants, (frame) => this.see(frame, turn));
    if (this.closed || turn !== this.wanted) return;
    this.showCamera();
    if (!result.ok) this.tell(`${result.message} ${wants.body ? "Bu oyun için kamera gerekir." : "Fareyle de oynayabilirsiniz."}`, 9000);
  }

  private see(frame: StageFrame, turn: number): void {
    if (!this.closed && turn === this.wanted) this.reader.see(frame, this.size.w / this.size.h);
  }

  private showCamera(): void {
    const { stream, state, text } = this.deps.camera;
    if (this.video.srcObject !== (stream ?? null)) this.video.srcObject = stream ?? null;
    this.root.dataset.camera = stream ? "on" : "off";
    if (state === "opening") this.tell(text, 60_000);
    else if (this.note.dataset.opening) this.tell("");
    if (state === "opening") this.note.dataset.opening = "1";
    else delete this.note.dataset.opening;
  }

  /** Pencere gizlenince ne çizilir ne de kamera kullanılır; geri gelince sürer. */
  visible(on: boolean): void {
    if (this.closed || on === !this.asleep) return;
    this.asleep = !on;
    if (!on) this.sounds.sing(false);
    cancelAnimationFrame(this.raf);
    this.reader.reset();
    if (!on) {
      this.wanted++;
      return this.deps.camera.closeStage();
    }
    const wants = this.wants ?? MENU_WANTS;
    this.wants = undefined;
    void this.want(wants);
    this.last = 0;
    this.raf = requestAnimationFrame(this.tick);
  }

  // ---- Bölümler ----

  /** Kimliğiyle bir oyunu ya da boyamayı açar; yoksa `false` */
  open(id: string): boolean {
    if (id === "boyama") return this.startPaint(), true;
    const game = GAMES.find((x) => x.id === id);
    if (game) this.leave(() => this.ready(game));
    return !!game;
  }

  // ---- Sözle kullanma (`core/stage-run.ts`) ----

  get current(): Game | null {
    return this.game ?? null;
  }
  get painting(): boolean {
    return this.phase === "paint";
  }
  /** "Resminizi kaydedeyim mi?" sorusu ekranda */
  get asking(): boolean {
    return this.phase === "paint" && !this.panel.hidden;
  }
  again(): boolean {
    if (this.game) this.ready(this.game);
    return !!this.game;
  }
  home(): void {
    if (this.phase !== "menu") this.leave(() => this.menu());
  }
  quit(): boolean {
    this.leave(() => this.close());
    return !this.asking;
  }
  answer(how: "save" | "drop" | "back"): void {
    if (this.asking) this.panel.querySelector<HTMLButtonElement>(`[data-answer="${how}"]`)?.click();
  }
  draw(wish: PaintWish): void {
    this.paint?.use(wish);
  }

  private go(phase: Phase): void {
    this.phase = phase;
    this.root.dataset.phase = phase;
    this.phaseAt = performance.now();
    this.demo = this.bar = undefined;
    this.aimed.clear();
    this.panel.hidden = phase === "count" || phase === "play" || phase === "paint";
    this.hudBox.hidden = phase !== "count" && phase !== "play";
    this.toMenu.hidden = phase === "menu";
    if (phase !== "count" && phase !== "play") this.sounds.hush();
    if (phase !== "paint") {
      this.paint?.dispose();
      this.paint = undefined;
    }
    this.clear();
  }

  private menu(): void {
    this.round = this.game = undefined;
    this.go("menu");
    void this.want(MENU_WANTS);
    const records = this.deps.records();
    const card = (name: string, note: string, demo: Game["demo"], still: number, run: () => void) => {
      const picture = h("canvas", { width: DEMO.w, height: DEMO.h });
      demo(picture.getContext("2d")!, still);
      return h("button", { type: "button", onclick: run }, picture, h("strong", {}, name), h("span", {}, note));
    };
    this.panel.replaceChildren(h("h2", {}, "Ne oynayalım?"),
      h("div", { className: "oy-cards" },
        card("Boyama", "Parmağınızla resim yapın", paintDemo, 2.2, () => this.startPaint()),
        ...GAMES.map((g) => card(g.name, records[g.id]?.best ? `Rekorunuz ${records[g.id]!.best}` : "Henüz oynamadınız", g.demo, g.still, () => this.ready(g)))),
      h("p", { className: "how" }, "Seçmek için parmağınızı üstüne getirin, baş ve işaret parmağınızı birleştirin."));
  }

  private startPaint(): void {
    this.round = this.game = undefined;
    this.go("paint");
    void this.want(MENU_WANTS);
    this.paint = new Boyama({ play: (s) => this.sounds.play(s), tell: (t) => this.tell(t, 6000), save: this.deps.savePicture });
    this.root.insertBefore(this.paint.root, this.panel);
  }

  /** Tanıtım: ne yapılacağı canlı çizimle gösterilir; oyuncu görününce oyun kendiliğinden başlar. */
  private ready(game: Game): void {
    this.game = game;
    this.go("ready");
    void this.want(game.wants);
    const picture = h("canvas", { className: "demo", width: DEMO.w, height: DEMO.h });
    this.bar = h("i", {});
    this.panel.replaceChildren(h("h2", {}, game.name), picture, h("p", { className: "line" }, game.line), h("div", { className: "oy-wait" }, h("div", {}, this.bar), h("p", {}, "")));
    this.demo = { g: picture.getContext("2d")!, draw: game.demo, from: performance.now() };
    this.seenAt = Infinity;
  }

  private count(): void {
    const saved = this.deps.records()[this.game!.id];
    this.round = this.game!.make(new Skill(saved ? saved.level * WARM_UP : undefined));
    this.go("count");
    const song = this.round.song?.();
    if (song) this.sounds.load(song);
    this.counted = 0;
    this.lastTick = Infinity;
    this.awayAt = Infinity;
    this.paused = false;
    this.shownScore = -1;
    this.showHud();
  }

  private finish(): void {
    const { game, round } = this;
    if (!game || !round) return;
    const before = this.deps.records()[game.id];
    const best = round.score > (before?.best ?? 0);
    this.deps.setRecord(game.id, { best: Math.max(before?.best ?? 0, round.score), level: round.skill.level, plays: (before?.plays ?? 0) + 1 });
    this.go("end");
    this.sounds.play(best ? "win" : "end", { vary: 0 });
    // Vücut oyununda eller izlenmez; düğmelere basılabilsin diye ele geçilir.
    void this.want(MENU_WANTS);
    const button = (text: string, className: string, run: () => void) => h("button", { type: "button", className, onclick: run }, text);
    this.panel.replaceChildren(
      h("h2", {}, best && before?.best ? "Yeni rekor!" : best ? "İlk rekorunuz!" : "Süre bitti"),
      h("p", { className: "total" }, String(round.score)),
      h("p", { className: "line" }, [best ? before?.best && `Eskisi ${before.best} idi` : `Rekorunuz ${before!.best}`, round.bestChain > 2 && `Art arda en çok ${round.bestChain}`].filter(Boolean).join(" · ")),
      h("div", { className: "row" }, button("Yeniden oyna", "again", () => this.ready(game)), button("Oyunlar", "ghost", () => this.menu())));
  }

  /** Kaydedilmemiş resim varsa önce sorulur; ikinci kez istenince gidilir. */
  private leave(then: () => void): void {
    if (!this.paint?.dirty || !this.panel.hidden) return then();
    const button = (text: string, answer: string, run: () => void) => h("button", { type: "button", className: answer === "save" ? "again" : "ghost", "data-answer": answer, onclick: run }, text);
    const back = () => {
      this.panel.hidden = true;
      this.paint!.root.inert = false;
    };
    this.paint.root.inert = true;
    this.panel.hidden = false;
    this.panel.replaceChildren(h("h2", {}, "Resminizi kaydedeyim mi?"),
      h("div", { className: "row" },
        button("Kaydet", "save", () => void this.paint!.save().then((ok) => (ok ? then() : back()))),
        button("Kaydetme", "drop", then), button("Boyamaya dön", "back", back)));
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.wanted++;
    cancelAnimationFrame(this.raf);
    this.off.forEach((fn) => fn());
    clearTimeout(this.noteTimer);
    this.paint?.dispose();
    this.sounds.hush();
    if (!this.asleep) this.deps.camera.closeStage();
    this.video.srcObject = null;
    this.canvas.width = this.canvas.height = 0;
    dropSprites();
    this.root.remove();
    delete document.body.dataset.oyun;
    void this.deps.glass(false);
    this.deps.closed();
  }

  /** Alttaki tek satır; sohbet arkada kaldığı için Velmor'un sözleri de burada görünür. */
  tell(text: string, ms = 5000): void {
    if (this.closed) return;
    clearTimeout(this.noteTimer);
    this.note.textContent = text;
    if (text) this.noteTimer = setTimeout(() => (this.note.textContent = ""), ms);
  }

  // ---- Her kare ----

  private tick = (now: number): void => {
    this.raf = requestAnimationFrame(this.tick);
    // Ekranın yenilenmesi tam bölünmez; bir milisaniye için kare atlanmasın.
    if (now - this.last < FRAME_MS - 3) return;
    const dt = this.last ? Math.min(0.06, (now - this.last) / 1000) : 0;
    this.last = now;
    const { w, h: high } = this.size;
    const width = w / high;
    // Kare başındaki saat değil şimdiki an: elin yeri çizildiği ana göre tahmin edilir.
    const at = performance.now();
    const hands = this.reader.read(at, width);
    const { phase } = this;
    if (phase === "count" || phase === "play") {
      this.showCursors([]);
      this.useButtons(hands.filter((x) => x.y * high < BAR_PX));
      if (this.closed || (this.phase !== "count" && this.phase !== "play")) return;
      return this.playing({ now: at, dt, width, hands, player: this.reader.player(at) });
    }
    const used = this.useButtons(hands);
    if (this.phase === "paint" && this.panel.hidden) this.paint?.frame(hands, at, dt, high, used);
    this.showCursors(hands);
    if (this.phase === "ready") this.waiting(hands, at);
    if (this.demo) this.showDemo(at);
  };

  private showDemo(at: number): void {
    const { g, draw, from } = this.demo!;
    g.clearRect(0, 0, DEMO.w, DEMO.h);
    draw(g, (at - from) / 1000);
  }

  private here(hands: Hand[], at: number): boolean {
    return this.game!.wants.body ? !!this.reader.player(at) : hands.some((x) => !x.lost);
  }

  private waiting(hands: Hand[], at: number): void {
    const here = this.here(hands, at);
    if (!here) this.seenAt = Infinity;
    else if (this.seenAt === Infinity) this.seenAt = at;
    const k = here ? Math.min((at - this.seenAt) / READY_MS, (at - this.phaseAt) / INTRO_MS) : 0;
    this.bar!.style.transform = `scaleX(${clamp(k).toFixed(3)})`;
    const text = here ? "Sizi görüyorum, başlıyoruz." : this.game!.wants.body ? "Başınız ve omuzlarınız görünsün: biraz geri çekilin." : "Elinizi kameraya gösterin.";
    const line = this.bar!.parentElement!.nextElementSibling!;
    if (line.textContent !== text) line.textContent = text;
    if (k >= 1) this.count();
  }

  private playing(input: Input): void {
    const { round, g, size } = this;
    if (!round) return;
    const here = this.here(input.hands, input.now);
    this.awayAt = here ? Infinity : Math.min(this.awayAt, input.now);
    this.paused = input.now - this.awayAt > AWAY_MS;
    this.clear();
    g.setTransform(size.h * size.scale, 0, 0, size.h * size.scale, 0, 0);
    if (this.phase === "count") return this.counting(input, here);
    input.song = this.sounds.sing(!this.paused);
    if (!this.paused) round.step(input);
    this.drain(round);
    round.draw(g, input);
    this.effects.draw(g, input.dt);
    for (const x of input.hands) if (!x.lost) cursor(g, x, x.down);
    if (this.paused) write(g, this.game!.wants.body ? "Sizi göremiyorum" : "Elinizi göremiyorum", input.width / 2, 0.5, 0.08, "#ffffff");
    else if (round.ticking && round.left < 5.05 && Math.ceil(round.left) !== this.lastTick && round.left > 0) {
      this.lastTick = Math.ceil(round.left);
      this.sounds.play("tick", { vary: 0 });
    }
    this.showHud();
    if (round.over) this.finish();
  }

  private counting(input: Input, here: boolean): void {
    // Sayım, oyuncu görünürken ilerler.
    if (here) this.counted += input.dt * 1000;
    const step = Math.floor(this.counted / COUNT_MS);
    const g = this.g;
    if (step >= 3) {
      this.sounds.play("go", { vary: 0 });
      this.phase = this.root.dataset.phase = "play";
      this.lastTick = 0;
      return;
    }
    if (step !== this.lastTick) {
      this.lastTick = step;
      this.sounds.play("tick", { vary: 0 });
    }
    const k = (this.counted % COUNT_MS) / COUNT_MS;
    g.globalAlpha = clamp((1 - k) * 3);
    write(g, String(3 - step), input.width / 2, 0.46, 0.3, "#ffffff", 1.15 - 0.15 * clamp(k * 5));
    g.globalAlpha = 1;
    for (const x of input.hands) if (!x.lost) cursor(g, x, x.down);
  }

  private drain(round: Round): void {
    for (const sound of round.sounds.splice(0)) this.sounds.play(sound);
    this.effects.add(round.effects.splice(0));
  }

  private showHud(): void {
    const round = this.round!;
    const { score, chain, hearts, time } = this.hud;
    if (round.score !== this.shownScore) score.textContent = String((this.shownScore = round.score));
    const times = round.times > 1 ? `×${round.times}` : "";
    if (chain.textContent !== times) chain.textContent = times;
    const left = round.hearts === undefined ? "" : "♥".repeat(round.hearts);
    if (hearts.textContent !== left) hearts.textContent = left;
    time.style.transform = `scaleX(${(round.left / round.length).toFixed(3)})`;
  }

  private clear(): void {
    this.g.setTransform(1, 0, 0, 1, 0, 0);
    this.g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    if (this.phase !== "play") this.effects.clear();
  }

  // ---- Elle basılan düğmeler ----

  private useButtons(hands: Hand[]): Set<number> {
    const used = new Set<number>();
    const aimed = new Set<Element>();
    for (const x of hands) {
      // Farenin kendi tıklaması vardır.
      if (!x.points.length || x.lost) continue;
      const button = this.under(x);
      if (!button) continue;
      aimed.add(button);
      if (!x.pressed) continue;
      used.add(x.id);
      button.click();
    }
    for (const b of this.aimed) if (!aimed.has(b)) b.classList.remove("aim");
    for (const b of aimed) b.classList.add("aim");
    this.aimed = aimed;
    return used;
  }

  private under(p: Hand): HTMLButtonElement | undefined {
    const [x, y] = [p.x * this.size.h, p.y * this.size.h];
    for (const [dx, dy] of [[0, 0], [0, -SLACK], [0, SLACK], [-SLACK, 0], [SLACK, 0]] as const) {
      const el = document.elementFromPoint(x + dx, y + dy);
      const button = el?.closest<HTMLButtonElement>("#oyun button");
      if (button && !button.disabled) return button;
      // Kağıdın kenarında çizerken yandaki düğme kapılmasın.
      if (el?.closest(".by-paper")) return undefined;
    }
    return undefined;
  }

  private showCursors(hands: Hand[]): void {
    const { cursors } = this;
    const shown = hands.filter((x) => x.points.length);
    while (cursors.length < shown.length) {
      const el = h("i", { className: "oy-hand" });
      this.marks.append(el);
      cursors.push(el);
    }
    while (cursors.length > shown.length) cursors.pop()!.remove();
    shown.forEach((x, i) => {
      const el = cursors[i]!;
      const grip = x.lost ? "lost" : x.down ? "down" : "open";
      if (el.dataset.grip !== grip) el.dataset.grip = grip;
      el.style.transform = `translate(${(x.x * this.size.h).toFixed(1)}px, ${(x.y * this.size.h).toFixed(1)}px)`;
    });
  }
}
