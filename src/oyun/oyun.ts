import type { Camera } from "../camera/camera";
import type { StageFrame, StageWants } from "../camera/stage";
import type { GameRecord } from "../core/types";
import { $, h, icon } from "../dom";
import { HandLayer, LightHands, type LitHand } from "../camera/light";
import { Reader } from "./eller";
import { clamp, Skill, type Hand, type Input, type Round } from "./kit";
import { GAMES, type Game } from "./liste";
import { DEMO } from "./ogret";
import { cursor, dropSprites, Effects, write } from "./resim";
import { Sounds, type SoundDeps } from "./sesler";
import { t } from "../i18n";
import { showPicture } from "../camera/picture";
import { boxOf, type Behind } from "../home-scene";
import type { Box } from "../sahne/doors";
import { barButton, lend, Says, vanish, workBar } from "../work";
import { inkOf, lively, Race, type Stage } from "./yaris";

export interface OyunDeps {
  camera: Camera;
  sound: SoundDeps;
  /** Gözün sahnesi: oyun biterken eski rekorun ipi oraya çizilir (`yaris.ts`). */
  scene: Stage;
  records(): Record<string, GameRecord>;
  setRecord(id: string, record: GameRecord): void;
  /** Görüntü pencere düğmelerinin altında da sürsün. */
  glass(on: boolean): Promise<void>;
  /** "Bu oyun bende çalışır mı?" ekranını açar. */
  fit(): void;
  /** Ekran kapandı; bellek boşaldı. */
  closed(): void;
}

type Phase = "menu" | "ready" | "count" | "play" | "end";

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
/** Önceki bölümün yazıları ve biten oyunun son karesi bu sürede kaybolur (motion.css). */
const GONE_MS = 140;
const AWAY_ANIM_MS = 330;

/** Basılan düğmenin karşılığı hemen yola çıkar; kendiliğinden kalkan çubuk ağırdan. */
const GLIDE = { card: { duration: 520, easing: "cubic-bezier(0.16, 1, 0.3, 1)" }, bar: { duration: 620, easing: "cubic-bezier(0.45, 0, 0.1, 1)" } };
/** Parça eski yerinden yenisine süzülür; boyu da birlikte değişir. */
function glide(el: HTMLElement, from: Box | undefined, how: keyof typeof GLIDE): boolean {
  const to = boxOf(el);
  if (!from || !to || !lively()) return false;
  const transform = `translate(${from.x - to.x}px, ${from.y - to.y}px) scale(${from.w / to.w}, ${from.h / to.h})`;
  el.animate([{ transformOrigin: "0 0", transform }, { transformOrigin: "0 0", transform: "none" }], GLIDE[how]);
  return true;
}

/**
 * Oyun ekranı: elle ve vücutla oynanan oyunlar. `main.ts` yalnızca açılırken yükler; `close` her şeyi
 * bellekten çıkarır. Bütün düğmelere elle de basılır: üstüne gelip baş ve işaret parmağını birleştirerek.
 *
 * Dışarıdan kullanım: `open("balon")` (kimlikler `liste.ts` içinde), `tell`.
 */
const lit = (x: Hand): LitHand => ({ id: x.id, points: x.points, pinch: x.down, faint: x.lost || x.sure < 0.4 });

export class Oyun implements Behind {
  private root: HTMLElement;
  private video = h("video", { muted: true, autoplay: true, playsInline: true, "aria-hidden": "true" });
  private canvas = h("canvas", { className: "oy-stage", "aria-label": t("Oyun alanı") });
  private g = this.canvas.getContext("2d")!;
  private panel = h("div", { className: "oy-panel" });
  private note = h("p", { className: "oy-note", role: "status" });
  private marks = h("div", { className: "oy-marks", "aria-hidden": "true" });
  private hud = { score: h("b", {}, "0"), chain: h("span", { className: "chain" }), hearts: h("span", { className: "hearts" }), time: h("i", {}) };
  private hudBox: HTMLElement;
  private toMenu = barButton(t("Oyunlar"), "oy-grid", () => this.menu());
  private bar = workBar(barButton(t("Bende çalışır mı?"), "screen", () => this.deps.fit()), this.toMenu, barButton(t("Kapat"), "close", () => this.close()));
  /** Seçim ekranında sol altta Velmor ve sözü; öbür bölümlerde söz alttaki satırda yazar. */
  private says = new Says();
  /** Sonuçta göz, puanın üstüne geçer; puan eski rekorun ipine koşar. */
  private eyeBack?: (() => void) | undefined;
  private race?: Race | undefined;

  private reader = new Reader();
  private effects = new Effects();
  private sounds: Sounds;
  private phase: Phase = "menu";
  private game?: Game | undefined;
  private round?: Round | undefined;
  private demo?: { g: CanvasRenderingContext2D; draw: Game["demo"]; from: number } | undefined;
  private fill?: HTMLElement | undefined;

  private wants?: StageWants | undefined;
  private wanted = 0;
  private size = { w: 1, h: 1, scale: 1 };
  private cursors: HTMLElement[] = [];
  /** Oyun sırasında eller oyunun kendi tuvaline, seçim ekranında düğmelerin üstüne çizilir. */
  private lights = new LightHands();
  private overlay = new HandLayer("oy-lights");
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
  private lives = 0;
  private asleep = false;
  private closed = false;
  private off: (() => void)[] = [];
  private noteTimer?: ReturnType<typeof setTimeout>;

  constructor(private deps: OyunDeps) {
    this.sounds = new Sounds(deps.sound);
    this.hudBox = h("div", { className: "oy-hud", hidden: true }, h("div", {}, this.hud.score, this.hud.chain), h("div", { className: "time" }, this.hud.time), this.hud.hearts);
    this.says.tip(t("Seçmek için parmağınızı üstüne getirin, baş ve işaret parmağınızı birleştirin. Fareyle de seçebilirsiniz."));
    this.root = h("section", { id: "oyun", "aria-label": t("Oyun") },
      this.video, this.canvas, this.hudBox, this.panel,
      this.bar.root, h("div", { className: "oy-foot" }, this.says.root),
      this.note, this.marks);
    this.marks.append(this.overlay.root);
    document.body.append(this.root);
    document.body.dataset.oyun = "open";
    this.listen();
    this.resize();
    void deps.glass(true);
    this.menu();
    this.raf = requestAnimationFrame(this.tick);
    setTimeout(() => !this.closed && void this.sounds.prepare(), 400);
  }

  private listen(): void {
    const on = <T extends EventTarget>(target: T, type: string, fn: (e: any) => void, options?: AddEventListenerOptions) => {
      target.addEventListener(type, fn, options);
      this.off.push(() => target.removeEventListener(type, fn, options));
    };
    const size = new ResizeObserver(() => this.resize());
    size.observe(this.root);
    on(this.root, "scroll", () => this.race?.fit(), { capture: true, passive: true });
    this.off.push(() => size.disconnect(), this.deps.camera.onChange(() => this.showCamera()));
    // Ana ekranın Esc tuşu (konuşmayı kes) araya girmesin.
    on(window, "keydown", (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector("dialog[open]")) return;
      e.stopImmediatePropagation();
      this.close();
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
    this.race?.fit();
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
    if (!result.ok) this.tell(`${result.message} ${wants.body ? t("Bu oyun için kamera gerekir.") : t("Fareyle de oynayabilirsiniz.")}`, 9000);
  }

  private see(frame: StageFrame, turn: number): void {
    if (!this.closed && turn === this.wanted) this.reader.see(frame, this.size.w / this.size.h);
  }

  private showCamera(): void {
    const { stream, state, text } = this.deps.camera;
    showPicture(this.video, stream);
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
    if (!on) {
      this.sounds.sing(false);
      this.race?.settle();
    }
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

  /** Kimliğiyle bir oyunu açar; yoksa `false` */
  open(id: string): boolean {
    const game = GAMES.find((x) => x.id === id);
    if (game) this.ready(game);
    return !!game;
  }

  // ---- Sözle kullanma (`core/stage-run.ts`) ----

  get current(): Game | null {
    return this.game ?? null;
  }
  again(): boolean {
    if (this.game) this.ready(this.game);
    return !!this.game;
  }
  home(): void {
    if (this.phase !== "menu") this.menu();
  }

  private go(phase: Phase): void {
    this.phase = phase;
    this.root.dataset.phase = phase;
    this.phaseAt = performance.now();
    this.demo = this.fill = undefined;
    // Sahnesiz görünüşlerde göz, sonucun yazılarıyla birlikte söner; menüde köşesine süzülür.
    if (phase === "ready" && lively() && !("scene" in document.body.dataset)) setTimeout(() => this.phase === "ready" && this.giveEye(), GONE_MS);
    else this.giveEye();
    this.aimed.clear();
    const playing = phase === "count" || phase === "play";
    this.panel.hidden = playing;
    delete this.panel.dataset.enter;
    // Biten oyunun göstergeleri sonuç gelirken söner.
    this.hudBox.classList.toggle("gone", !playing);
    this.hudBox.hidden = !playing && phase !== "end";
    this.toMenu.hidden = phase === "menu";
    if (!playing) this.sounds.hush();
    if (phase !== "end" || !lively()) return this.clear();
    // Biten oyun, ipi bırakılmış balon gibi yukarı kaçar.
    this.canvas.classList.add("away");
    setTimeout(() => this.phase === "end" && this.clear(), AWAY_ANIM_MS);
  }
  private giveEye(): void {
    this.eyeBack?.();
    this.eyeBack = undefined;
  }
  /** Yeni bölümün kutusu; öncekinin yazıları olduğu yerde söner, düğmelerine artık basılmaz. */
  private turn(className = ""): void {
    const old = this.panel;
    const { dataset } = document.body;
    const soft = lively() && !!old.firstChild && !old.hidden;
    this.panel = h("div", { className: `oy-panel ${className}` });
    // Kapı açılırken yazılar zaten kapının ardından gelir. Sonuçtan çıkarken önce göz kapanır.
    if (soft && !("pass" in dataset || "arrive" in dataset)) this.panel.dataset.enter = old.dataset.race ? "late" : "";
    old.after(this.panel);
    if (!soft) return old.remove();
    old.inert = true;
    old.classList.add("gone");
    setTimeout(() => old.remove(), GONE_MS);
  }

  private menu(): void {
    const eye = $("orb");
    const from = this.eyeBack && boxOf(eye);
    this.round = this.game = undefined;
    this.go("menu");
    this.turn("menu");
    void this.want(MENU_WANTS);
    const records = this.deps.records();
    const pictures: (() => void)[] = [];
    const card = (g: Game) => {
      const picture = h("canvas", { width: DEMO.w, height: DEMO.h });
      pictures.push(() => picture.isConnected && g.demo(picture.getContext("2d")!, g.still));
      const best = records[g.id]?.best;
      return h("button", { type: "button", onclick: () => this.ready(g, picture) }, picture, h("strong", {}, g.name), h("span", {}, best ? t`Rekorunuz ${best}` : t("Henüz oynamadınız")));
    };
    this.panel.replaceChildren(h("h2", {}, t("Ne oynayalım?")), h("div", { className: "oy-cards" }, ...GAMES.map(card)));
    this.panel.scrollTop = 0;
    // Kapı açılırken kartlar daha görünmez: resimler birer birer çizilir ki kapı takılmasın.
    const draw = () => {
      pictures.shift()?.();
      if (pictures.length) "pass" in document.body.dataset ? requestAnimationFrame(draw) : draw();
    };
    draw();
    const most = GAMES.filter((g) => records[g.id]?.best).sort((a, b) => records[b.id]!.plays - records[a.id]!.plays)[0];
    this.says.idle(most ? t`${most.name} rekorunuz ${records[most.id]!.best}. Bugün kırar mısınız?` : t("İlk oyun sizden, alkış benden."));
    glide(eye, from, "card");
    this.race?.toEye(eye);
  }

  /**
   * Tanıtım: ne yapılacağı canlı çizimle gösterilir; oyuncu görününce oyun kendiliğinden başlar. `card`: seçilen oyunun
   * resmi; olduğu yerden büyür ve canlanır.
   */
  private ready(game: Game, card?: HTMLElement): void {
    const from = card && boxOf(card);
    this.game = game;
    this.go("ready");
    this.turn();
    void this.want(game.wants);
    const picture = h("canvas", { className: "demo", width: DEMO.w, height: DEMO.h });
    this.fill = h("i", {});
    const bar = h("div", {}, this.fill);
    this.panel.append(h("h2", {}, game.name), picture, h("p", { className: "line" }, game.line), h("div", { className: "oy-wait" }, bar, h("p", {}, this.hint(false))));
    this.demo = { g: picture.getContext("2d")!, draw: game.demo, from: performance.now() };
    this.seenAt = Infinity;
    if (from) {
      // Resim karta sığdırılmıştır, kutusu resimden büyük olabilir.
      const k = Math.min(from.w / DEMO.w, from.h / DEMO.h);
      const [w, high] = [DEMO.w * k, DEMO.h * k];
      if (glide(picture, { x: from.x + (from.w - w) / 2, y: from.y + (from.h - high) / 2, w, h: high }, "card")) {
        picture.style.animation = "none";
        this.demo.from -= game.still * 1000;
      }
    }
    // Gerilen ip bekleme çubuğu olur; çubuk dolunca süre çubuğuna dönüşür (`count`).
    if (this.race) bar.style.visibility = "hidden";
    this.race?.toBar(bar, () => (bar.style.visibility = ""));
  }

  private count(): void {
    const bar = boxOf(this.fill!.parentElement!);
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
    glide(this.hud.time.parentElement!, bar, "bar");
  }

  /** Süre bitti: sonuç gelir, puan eski rekorun ipine koşar. */
  private end(input: Input): void {
    const { g, size, hud } = this;
    const round = this.round!;
    const best = this.deps.records()[this.game!.id]?.best ?? 0;
    const bar = hud.time.parentElement!;
    const start = { score: round.score, best, from: inkOf(hud.score), bar: boxOf(bar), lit: round.left / round.length };
    // Son kare ellersiz çizilir: kaçan yalnızca oyundur, eller düğmelerin üstünde sürer.
    this.clear();
    g.setTransform(size.h * size.scale, 0, 0, size.h * size.scale, 0, 0);
    round.draw(g, input);
    this.effects.draw(g, 0);
    this.finish();
    const { panel, marks } = this;
    const won = round.score > best;
    const win = () => won && this.sounds.play("win", { vary: 0 });
    if (!won) this.sounds.play("end", { vary: 0 });
    const page = { panel, eye: panel.querySelector<HTMLElement>(".oy-eye")!, title: panel.querySelector("h2")!, digits: [...panel.querySelectorAll<HTMLElement>(".total span span")], layer: marks, bar };
    if (start.from && start.bar) this.race = Race.start(page, { ...start, from: start.from, bar: start.bar }, this.deps.scene, !lively(), win);
    if (!this.race) win();
  }
  /** Rekoru yazar, sonuç ekranını kurar. */
  private finish(): void {
    const { game, round } = this;
    if (!game || !round) return;
    const before = this.deps.records()[game.id];
    const best = round.score > (before?.best ?? 0);
    this.deps.setRecord(game.id, { best: Math.max(before?.best ?? 0, round.score), level: round.skill.level, plays: (before?.plays ?? 0) + 1 });
    this.go("end");
    // Vücut oyununda eller izlenmez; düğmelere basılabilsin diye ele geçilir.
    void this.want(MENU_WANTS);
    const button = (text: string, className: string, glyph: string, run: () => void) => h("button", { type: "button", className, onclick: run }, icon(glyph), text);
    const eye = h("div", { className: "oy-eye" });
    this.eyeBack = lend("orb", eye);
    this.panel.replaceChildren(eye,
      h("h2", {}, best && before?.best ? t("Yeni rekor!") : best ? t("İlk rekorunuz!") : t("Süre bitti")),
      // Rakamlar ayrı ayrı koşar; ekran okuyucu sayıyı bütün okur.
      h("p", { className: "total" }, h("span", { role: "img", "aria-label": String(round.score) }, ...[...String(round.score)].map((x) => h("span", {}, x)))),
      h("p", { className: "line" }, [before?.best && (best ? t`Eskisi ${before.best} idi` : t`Rekorunuz ${before.best}`), round.bestChain > 2 && t`Art arda en çok ${round.bestChain}`].filter(Boolean).map((x) => `${x}.`).join(" ")),
      h("div", { className: "row" }, button(t("Yeniden oyna"), "again", "reset", () => this.ready(game)), button(t("Oyunlar"), "ghost", "oy-grid", () => this.menu())));
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.wanted++;
    cancelAnimationFrame(this.raf);
    this.off.forEach((fn) => fn());
    this.race?.drop();
    this.eyeBack?.();
    this.says.stop();
    this.bar.off();
    clearTimeout(this.noteTimer);
    this.sounds.hush();
    if (!this.asleep) this.deps.camera.closeStage();
    this.video.srcObject = null;
    this.overlay.drop();
    dropSprites();
    delete document.body.dataset.oyun;
    vanish(this.root, () => (this.canvas.width = this.canvas.height = 0));
    void this.deps.glass(false);
    this.deps.closed();
  }

  /** Kapı (`home-scene.ts`): patlayan balonun parçaları kartların ya da tanıtımın çerçevesine sarılır. */
  spots(): HTMLElement[] {
    return [...this.panel.querySelectorAll<HTMLElement>(".oy-cards > button, .demo")];
  }

  /** Sohbet arkada kaldığı için Velmor'un sözleri de burada görünür: seçerken gözün yanında, oynarken alttaki satırda. */
  tell(text: string, ms = 5000): void {
    if (this.closed) return;
    clearTimeout(this.noteTimer);
    this.says.tell(text, ms);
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
    this.useButtons(hands);
    this.showCursors(hands);
    this.race?.tick(dt);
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
    this.fill!.style.transform = `scaleX(${clamp(k).toFixed(3)})`;
    const text = this.hint(here);
    const line = this.fill!.parentElement!.nextElementSibling!;
    if (line.textContent !== text) line.textContent = text;
    if (k >= 1) this.count();
  }

  private hint(here: boolean): string {
    return here ? t("Sizi görüyorum, başlıyoruz.") : this.game!.wants.body ? t("Başınız ve omuzlarınız görünsün: biraz geri çekilin.") : t("Elinizi kameraya gösterin.");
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
    this.showHands(input);
    if (this.paused) write(g, this.game!.wants.body ? t("Sizi göremiyorum") : t("Elinizi göremiyorum"), input.width / 2, 0.5, 0.08, "#ffffff");
    else if (round.ticking && round.left < 5.05 && Math.ceil(round.left) !== this.lastTick && round.left > 0) {
      this.lastTick = Math.ceil(round.left);
      this.sounds.play("tick", { vary: 0 });
    }
    this.showHud();
    if (round.over) this.end(input);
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
    this.showHands(input);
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
    // Giden can boş kalır; kaç taneydi, oyunun başında öğrenilir.
    if (this.phase === "count") this.lives = round.hearts ?? 0;
    const left = `${round.hearts ?? 0}/${this.lives}`;
    if (hearts.dataset.left !== left) {
      hearts.dataset.left = left;
      hearts.replaceChildren(...Array.from({ length: this.lives }, (_, i) => icon(i < round.hearts! ? "heart" : "heart-off")));
    }
    time.style.transform = `scaleX(${(round.left / round.length).toFixed(3)})`;
  }

  private clear(): void {
    this.g.setTransform(1, 0, 0, 1, 0, 0);
    this.g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.canvas.classList.remove("away");
    if (this.phase !== "play") this.effects.clear();
  }

  // ---- Elle basılan düğmeler ----

  /** Kameradaki el ışıklı çizgidir, fare halka. */
  private showHands({ hands, now }: Input): void {
    this.lights.draw(this.g, hands.map(lit), now);
    for (const x of hands) if (!x.points.length) cursor(this.g, x, x.down);
  }

  private useButtons(hands: Hand[]): void {
    const aimed = new Set<Element>();
    for (const x of hands) {
      // Farenin kendi tıklaması vardır.
      if (!x.points.length || x.lost) continue;
      const button = this.under(x);
      if (!button) continue;
      aimed.add(button);
      if (x.pressed) button.click();
    }
    for (const b of this.aimed) if (!aimed.has(b)) b.classList.remove("aim");
    for (const b of aimed) b.classList.add("aim");
    this.aimed = aimed;
  }

  private under(p: Hand): HTMLButtonElement | undefined {
    const [x, y] = [p.x * this.size.h, p.y * this.size.h];
    for (const [dx, dy] of [[0, 0], [0, -SLACK], [0, SLACK], [-SLACK, 0], [SLACK, 0]] as const) {
      const button = document.elementFromPoint(x + dx, y + dy)?.closest<HTMLButtonElement>("#oyun button:not(#orb)");
      if (button && !button.disabled) return button;
    }
    return undefined;
  }

  private showCursors(hands: Hand[]): void {
    const { cursors } = this;
    const shown = hands.filter((x) => x.points.length);
    const { w, h: high } = this.size;
    this.overlay.draw(shown.map((x) => ({ ...lit(x), points: x.points.map((p) => ({ x: (p.x * high) / w, y: p.y })) })), performance.now());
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
