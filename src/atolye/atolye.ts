import type { Bridge } from "../../electron/preload";
import type { Camera } from "../camera/camera";
import type { StudioFrame } from "../camera/studio";
import type { Lang, PcInfo } from "../core/types";
import type { Fetcher } from "../core/world";
import { h, icon } from "../dom";
import type { AtolyeSound } from "../ui-sounds";
import { Grips, LOOSE, place, type Hand } from "./grips";
import type { Hologram, HoloInfo } from "./hologram";
import { tint } from "./hologram";
import { computer, motor, reading, type SamplePart } from "./samples";
import { Stage } from "./stage";
import { narrator, type Narrate } from "./tell";
import type { FileKind, Found, ModelData, PartData, WorkerAnswer, WorkerAsk } from "./types";
import { partInfo } from "./parts";
import { forJarvis, readWish, spoken, toEnglish, type View, type Wish } from "./words";
import { t } from "../i18n";
import { mark } from "../i18n/mark";
import { HandLayer } from "../camera/light";
import { showPicture } from "../camera/picture";
import type { Behind } from "../home-scene";
import type { Box } from "../sahne/velmor";
import { barButton, Says, vanish, workBar } from "../work";

export interface AtolyeDeps {
  /** Yazı kutusuna yazılan soru ya da istek Velmor'a gider: "hava nasıl" */
  ask(text: string): void;
  camera: Camera;
  models: Pick<Bridge, "findModels" | "loadModel" | "glass" | "isLaptop">;
  lang(): Lang;
  /** Vikipedi: çeviri ve sunum anlatımı */
  get: Fetcher;
  watchPc(show: (info: PcInfo) => void): () => void;
  say(text: string): void;
  speaking(): boolean;
  silence(): void;
  sound: AtolyeSound;
  /** Sunumda söylenecekler; verilmezse parça adları ve Vikipedi kullanılır. */
  narrate?: Narrate;
  /** Ekran kapandı; bellek boşaldı. */
  closed(): void;
}

/** Ekranda en çok bu kadar model durur ve hepsi birlikte bu kadar üçgenden oluşur; bilgisayar kasmasın. */
const MAX_MODELS = 4;
const MAX_TRIANGLES = 160_000;
const PER_MODEL = 60_000;
const MAX_FILE = 200_000_000;
/** İşlemcinin anlık sıçramaları parçayı kızartmasın: son okumaların ortalaması */
const CPU_READS = 4;
const HINT = mark("Ne görmek istersiniz? (motor, Eyfel Kulesi)");
/** Dosyada adı yazmayan parça (`model.worker.ts`) */
const NAMELESS = /^(?:Parça|Teil|Part) \d+$/;
const HELP = mark("Tutup çevirin, iki elle büyütün, yumruğunuzla taşıyın. İki elinizi açınca parçalarına ayrılır.");
const HELP_MOUSE = mark("Sol tuşla çevirin, sağ tuşla taşıyın, tekerlekle büyütün. Çift tıklayınca parçalarına ayrılır.");

/** Elle de basılabilen düğmeler */
const TOUCH = ".at-cards button, .at-quick button";

/** Kapının kutusu, ortadaki modelin boyundadır (pencerenin boyuna oranı). */
const MODEL = 0.6;

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface Mark {
  model: Hologram;
  part?: number;
  el: HTMLElement;
  /** Etiketin eni ve boyu; yazısı değişince yeniden ölçülür. */
  size?: { w: number; h: number } | undefined;
}

/**
 * Atölye ekranı: 3D modelleri kamera görüntüsünün üstünde elle ya da fareyle incelemek için. `main.ts` yalnızca açılırken
 * yükler; `close` her şeyi bellekten çıkarır.
 *
 * Dışarıdan kullanım: `hear` söylenen sözün işlerini yapar ve sonucu sesli söyler; `command("bana bir motor göster")` yazılmış gibi çalışır. Ayrı ayrı: `show`, `split`, `join`,
 * `reset`, `showPc`, `present`, `partName`.
 */
export class Atolye implements Behind {
  private root: HTMLElement;
  private video = h("video", { muted: true, autoplay: true, playsInline: true, "aria-hidden": "true" });
  private canvas = h("canvas", { "aria-label": t("3D modeller") });
  private marks = h("div", { className: "at-marks", "aria-hidden": "true" });
  private cards = h("div", { className: "at-cards", hidden: true });
  private caption = h("p", { className: "at-caption", hidden: true });
  /** Sol altta Velmor ve sözü */
  private says = new Says();
  private shortcuts = h("div", { className: "at-quick" });
  private credit = h("p", { className: "at-credit" });
  private input = h("input", { type: "text", placeholder: t(HINT), autocomplete: "off", spellcheck: false, "aria-label": t("Ne görmek istersiniz?"), enterkeyhint: "send" });
  /** Arama sürerken modelin geleceği yerde dönen ışık (motion.css) */
  private wait = h("div", { className: "at-wait", "aria-hidden": "true" }, h("i", {}), h("i", {}));
  private picker = h("input", { type: "file", accept: ".glb,.obj,.stl", hidden: true });

  private stage: Stage;
  private grips: Grips;
  private hands: Hand[] = [];
  /** Kameranın 30 karesi ekranda akıcı görünsün diye noktalar yumuşakça izlenir. */
  private lights = new HandLayer("at-lights", 0.04);
  private cursors: { el: HTMLElement; x: number; y: number; id: number }[] = [];
  private hover?: Mark;
  private labels: Mark[] = [];
  private choices: { found: Found[]; asked: string; words: string }[] = [];
  /** Yeni istek gelince eskisi sonuç verse de kullanılmaz. */
  private turn = 0;
  private showing = 0;
  private worker?: Worker;
  private jobs = new Map<number, { done(m: ModelData): void; fail(e: Error): void }>();
  private jobId = 0;
  private unwatch?: () => void;
  private reads: number[] = [];
  private toldHeat = false;
  private pc?: PcInfo;
  private closed = false;
  private off: (() => void)[] = [];
  private bar: ReturnType<typeof workBar>;

  constructor(private deps: AtolyeDeps) {
    tint(document.body.dataset.look === "velmor");
    this.bar = workBar(barButton(t("Dosyadan aç"), "file", () => this.picker.click()), barButton(t("Sıfırla"), "reset", () => this.reset()), barButton(t("Kapat"), "close", () => this.close()));
    this.root = h("section", { id: "atolye", "aria-label": t("Atölye") },
      this.video, this.canvas, this.wait, this.marks,
      this.bar.root, this.cards,
      h("div", { className: "at-foot" }, this.caption, this.says.root,
        h("div", { className: "at-ask" }, this.shortcuts,
          h("form", { onsubmit: (e: Event) => this.submit(e) }, this.input, h("button", { type: "submit", "aria-label": t("Gönder"), title: t("Gönder") }, icon("send")))), this.credit),
      this.picker);
    this.marks.append(this.lights.root);
    document.body.append(this.root);
    document.body.dataset.atolye = "open";
    this.stage = new Stage(this.canvas, {
      press: (x, y) => this.press(x, y),
      grabbed: (_, part) => {
        this.deps.sound("grab", part !== undefined);
        if (this.presenting) this.stopPresenting(t("Sunumu durdurdum."));
      },
      released: (part) => this.deps.sound("drop", part !== undefined),
      whole: (m) => this.tell(t`“${m.info.title}” tek parça, ayrılmıyor. Parçalı bir model için “örnek motor” yazın.`),
      drawn: () => this.place(),
      tick: (dt) => this.moveCursors(dt),
    });
    this.grips = new Grips(this.stage);
    this.showQuick();
    this.stage.mouse();
    this.listen();
    void this.deps.models.glass(true);
    void this.openCamera();
    this.input.focus();
  }

  private listen(): void {
    const on = <T extends EventTarget>(target: T, type: string, fn: (e: any) => void, options?: AddEventListenerOptions) => {
      target.addEventListener(type, fn, options);
      this.off.push(() => target.removeEventListener(type, fn, options));
    };
    const size = new ResizeObserver(() => this.stage.resize());
    size.observe(this.root);
    this.off.push(() => size.disconnect(), this.deps.camera.onChange(() => this.showCamera()));
    // Ana ekranın Esc tuşu (konuşmayı kes) araya girmesin.
    on(window, "keydown", (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector("dialog[open]")) return;
      e.stopImmediatePropagation();
      this.close();
    }, { capture: true });
    on(this.root, "dragover", (e: DragEvent) => e.preventDefault());
    on(this.root, "drop", (e: DragEvent) => {
      e.preventDefault();
      const file = e.dataTransfer?.files[0];
      if (file) void this.openFile(file);
    });
    on(this.picker, "change", () => {
      const file = this.picker.files?.[0];
      this.picker.value = "";
      if (file) void this.openFile(file);
    });
    on(this.canvas, "pointermove", (e: PointerEvent) => {
      if (e.buttons) return;
      const { x, y } = this.stage.under(e);
      this.point(x, y);
    });
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.turn++;
    this.stopPresenting();
    this.unwatch?.();
    this.off.forEach((fn) => fn());
    this.says.stop();
    this.bar.off();
    this.deps.camera.closeStudio();
    this.video.srcObject = null;
    this.stopWorker();
    this.stage.sleep(true);
    this.lights.drop();
    delete document.body.dataset.atolye;
    vanish(this.root, () => this.stage.dispose());
    void this.deps.models.glass(false);
    this.deps.closed();
  }

  // ---- Kapı (`home-scene.ts`): ışıktan bir kutu döner, ışık düzlemi alttan geçerken kutu silinir, model belirir ----

  spots(): Box[] {
    const { clientWidth: w, clientHeight: high } = this.root;
    const { x, y } = this.stage.entry;
    const long = Math.min(w, high) * MODEL;
    this.stage.hold();
    this.root.dataset.door = "";
    return [{ x: x * w - long / 2, y: y * high - long / 2, w: long, h: long }];
  }
  loading(): boolean {
    return "busy" in this.root.dataset;
  }
  reveal(time: number): void {
    delete this.root.dataset.door;
    this.stage.reveal(time);
  }

  /** Pencere gizlenince ne çizilir ne de kamera kullanılır; geri gelince sürer. */
  visible(on: boolean): void {
    if (this.closed) return;
    this.stage.sleep(!on);
    if (on) return void this.openCamera();
    this.stopPresenting();
    this.deps.camera.closeStudio();
    this.setHands([]);
  }

  // ---- Kamera ve eller ----

  private async openCamera(): Promise<void> {
    const result = await this.deps.camera.openStudio((frame) => this.see(frame));
    if (this.closed) return this.deps.camera.closeStudio();
    this.showCamera();
    // Kamera geç hazır olduysa süren aramanın ya da sorunun yazısı silinmesin.
    if ("busy" in this.root.dataset || !this.cards.hidden || this.presenting) return;
    this.tell(result.ok ? "" : result.message, 12_000);
  }

  private showCamera(): void {
    const { stream, state, text } = this.deps.camera;
    showPicture(this.video, stream);
    this.root.dataset.camera = stream ? "on" : "off";
    this.root.dataset.picture = this.video.hidden ? "off" : "on";
    const seeing = state === "on";
    this.says.tip(t(seeing ? HELP : HELP_MOUSE));
    if (state === "opening") this.tell(text, 60_000);
    if (state !== "on" && this.hands.length) this.setHands([]);
  }

  private see(frame: StudioFrame): void {
    if (this.closed) return;
    const { aspect } = this.stage;
    this.setHands(frame.hands.map(({ id, grip, roll, confidence, lost, points, ...hand }) => ({ id, grip, roll, confidence, lost, points: points.map((p) => place(frame, p, aspect)), ...place(frame, hand, aspect) })), frame.at);
  }

  /** Elleri uygular; denemede kamera yerine buradan verilir. */
  setHands(hands: Hand[], at = performance.now()): void {
    this.hands = hands;
    if (hands.length) this.stage.source = "hand";
    this.grips.update(hands, at, this.stage.aspect);
    const free = hands.find((x) => x.grip !== "pinch" && x.grip !== "fist" && !x.lost);
    if (free && !this.grips.holding) this.point(free.x, free.y);
    else if (!hands.length) this.setHover(null);
    this.aim(free);
    this.stage.wake();
  }

  /** Elin üstünde durduğu seçenek kartı ya da kısa düğme, fareyle gelinmiş gibi aydınlanır. */
  private aim(hand?: Hand): void {
    const over = hand && this.cardAt(hand.x, hand.y);
    for (const b of this.root.querySelectorAll(TOUCH)) b.classList.toggle("aim", b === over);
  }

  private moveCursors(dt: number): boolean {
    const { hands, cursors } = this;
    while (cursors.length < hands.length) {
      const el = h("i", { className: "at-hand" });
      this.marks.append(el);
      cursors.push({ el, x: 0, y: 0, id: -1 });
    }
    while (cursors.length > hands.length) cursors.pop()!.el.remove();
    const k = 1 - Math.exp(-dt / 0.045);
    let moving = this.lights.draw(hands.map((x) => ({ id: x.id, points: x.points ?? [], pinch: x.grip === "pinch", faint: x.lost || x.confidence < 0.4 })), performance.now());
    hands.forEach((hand, i) => {
      const c = cursors[i]!;
      if (c.id !== hand.id) Object.assign(c, { id: hand.id, x: hand.x, y: hand.y });
      if (Math.abs(hand.x - c.x) + Math.abs(hand.y - c.y) > 0.0005) moving = true;
      c.x += (hand.x - c.x) * k;
      c.y += (hand.y - c.y) * k;
      const grip = hand.lost ? "lost" : hand.grip;
      if (c.el.dataset.grip !== grip) c.el.dataset.grip = grip;
      this.put(c.el, c);
    });
    return moving;
  }

  private put(el: HTMLElement, { x, y }: { x: number; y: number }): void {
    el.style.transform = `translate(${(x * this.root.clientWidth).toFixed(1)}px, ${(y * this.root.clientHeight).toFixed(1)}px)`;
  }

  /** Elle bir seçenek kartına ya da kısa düğmeye dokunma */
  private press(x: number, y: number): boolean {
    const el = this.cardAt(x, y);
    el?.click();
    return !!el;
  }
  private cardAt(x: number, y: number): HTMLButtonElement | null | undefined {
    return document.elementFromPoint(x * this.root.clientWidth, y * this.root.clientHeight)?.closest<HTMLButtonElement>(TOUCH);
  }

  // ---- Etiketler ----

  /** Elin ya da farenin üstünde durduğu parça aydınlanır, dağılmışsa adı yazar. */
  private point(x: number, y: number): void {
    if (this.presenting) return;
    const hit = this.stage.at(x, y);
    const model = hit && this.stage.byId(hit.model);
    this.setHover(model ? { model, part: model.spread >= LOOSE ? hit.part : undefined } : null);
  }

  private setHover(to: { model: Hologram; part?: number | undefined } | null): void {
    if (this.hover?.model === to?.model && this.hover?.part === to?.part) return;
    if (this.hover) this.shine(this.hover.model, this.hover.part, 0);
    this.hover?.el.remove();
    this.hover = undefined;
    if (!to) return;
    this.shine(to.model, to.part, 0.3);
    const p = to.part === undefined ? undefined : to.model.parts[to.part];
    const el = h("span", { className: "at-label" }, p && !this.labels.some((l) => l.model === to.model) ? p.name : "");
    if (!el.textContent) el.hidden = true;
    this.marks.append(el);
    this.hover = { model: to.model, ...(to.part !== undefined && { part: to.part }), el };
    this.place();
  }

  private shine(model: Hologram, part: number | undefined, glow: number): void {
    if (model.held) return;
    model.parts.forEach((p, i) => (p.glow.to = part === undefined || i === part ? glow : 0));
    this.stage.wake();
  }

  private place(): void {
    if (this.hover) this.put(this.hover.el, this.stage.spot(this.hover.model, this.hover.part));
    if (this.labels.length) this.placeLabels();
  }

  /** Etiketler birbirini örtmez: aşağıdaki yerinde kalır, üstüne binen yukarı kayar. */
  private placeLabels(): void {
    const { clientWidth, clientHeight } = this.root;
    const shown = this.labels.filter((l) => !l.el.hidden).map((l) => {
      const at = this.stage.spot(l.model, l.part);
      const { w, h } = (l.size ??= { w: l.el.offsetWidth, h: l.el.offsetHeight });
      return { l, x: at.x * clientWidth, y: at.y * clientHeight, w, h };
    }).sort((a, b) => b.y - a.y);
    shown.forEach((a, i) => {
      for (let k = 0; k < i; k++) {
        const b = shown[k]!;
        if (Math.abs(a.x - b.x) >= (a.w + b.w) / 2 + 4 || a.y <= b.y - b.h - 4 || a.y - a.h - 4 >= b.y) continue;
        a.y = b.y - b.h - 4;
        k = -1;
      }
      this.put(a.l.el, { x: a.x / clientWidth, y: a.y / clientHeight });
    });
  }

  /** Elin altındaki ya da tutulan parçanın adı; "bu parça ne?" sorusu için */
  get partName(): string | null {
    const { hover } = this;
    return hover?.part === undefined ? null : hover.model.parts[hover.part]!.name;
  }

  // ---- Sözler ----

  private submit(e: Event): void {
    e.preventDefault();
    const text = this.input.value.trim();
    if (!text) return;
    this.input.value = "";
    const said = spoken(text, this.view);
    if (said?.sure) void this.run(said.wishes);
    else if (!this.view.choosing && forJarvis(text)) this.deps.ask(text);
    else void this.command(text);
  }

  /** Yazılan ya da söylenen sözü yapar; Atölye'yle ilgisi yoksa `false`. */
  async command(text: string): Promise<boolean> {
    const wish = readWish(text, !this.cards.hidden);
    if (!wish) return false;
    await this.act(wish);
    return true;
  }

  /** Ekranda ne olduğu; söylenen sözün kime söylendiği buna bakılarak anlaşılır. */
  get view(): View {
    const m = this.stage.focus;
    return { open: !this.closed, choosing: !this.cards.hidden, shown: m ? [m.info.title, m.info.asked ?? "", ...(m.info.kind === "motor" ? ["motor"] : m.info.kind === "pc" ? ["bilgisayarım", "bilgisayar"] : [])].filter(Boolean) : [], parts: m?.parts.map((p) => p.name) ?? [] };
  }

  /** Söylenen işleri sırayla yapar; sonuç da sesli söylenir. */
  async hear(wishes: Wish[]): Promise<void> {
    this.aloud++;
    try {
      await this.run(wishes);
    } finally {
      this.aloud--;
    }
  }
  /** Konuşarak istenen kaç iş sürüyor */
  private aloud = 0;
  /** Arkasından başka iş gelecekse seçenek sorulmaz, en uygunu getirilir. */
  private quick = false;

  private async run(wishes: Wish[]): Promise<void> {
    for (const [i, wish] of wishes.entries()) {
      const before = this.stage.focus;
      this.quick = i < wishes.length - 1;
      await this.act(wish).finally(() => (this.quick = false));
      // Model gelmediyse "parçalarına ayır" eskisine yapılmasın.
      if (this.closed || (wish.do === "show" && this.stage.focus === before)) return;
    }
  }

  /** Konuşarak istenmişse sonucu söyler, her durumda yazar. */
  private answer(text: string, ms?: number): void {
    this.tell(text, ms);
    if (this.aloud && !this.closed) this.deps.say(text);
  }

  /** "Bunu kim yaptı?" → "Eyfel Kulesi kim yaptı?": soru, ekrandaki modele sorulmuştur. */
  about(text: string): string {
    const { info } = this.stage.focus ?? {};
    const name = info?.kind === "web" ? info.asked : info?.kind === "motor" ? "motor" : undefined;
    if (!name) return text;
    if (/^(biraz )?(daha )?(fazla|detaylı|ayrıntılı)( bilgi)?( (ver|anlat|söyle))?[.!?]*$|^daha (çok )?anlat[.!]*$/i.test(text.trim())) return `${name} hakkında daha fazla bilgi ver`;
    const m = /^(?:peki )?(?:bunu|bunun|onu|onun|bu|o) (?=.*(?:kim|ne|nere|hangi|kaç|nasıl|neden|m[ıiuü])(?:\p{L}|\b))/iu.exec(text.trim());
    if (!m) return text;
    const of = /(?:bun|on)un $/i.test(m[0]);
    return `${name}${of ? possessive(name) : ""} ${text.trim().slice(m[0].length)}`;
  }

  async act(wish: Wish): Promise<void> {
    if (wish.do !== "present" && wish.do !== "stop") this.stopPresenting();
    if (wish.do === "show") return this.show(wish.what, wish.fresh);
    if (wish.do === "pick") return this.pick(wish.n - 1);
    if (wish.do === "reset") return this.reset();
    if (wish.do === "close") return this.close();
    if (wish.do === "split") return this.split();
    if (wish.do === "join") return this.join();
    if (wish.do === "pc") return this.showPc();
    if (wish.do === "motor") return this.showMotor();
    if (wish.do === "file") return this.picker.click();
    if (wish.do === "present") return this.present();
    if (wish.do === "open") return this.answer(t("Atölye açık. Ne görmek istersiniz?"));
    if (wish.do === "part") return this.showPart(wish.name);
    const m = this.stage.focus;
    if (wish.do === "remove" || wish.do === "zoom" || wish.do === "turn") {
      if (!m) return this.answer(t("Ekranda model yok. Görmek istediğinizi söyleyin."));
      m.stop();
      if (wish.do === "turn") m.turn(wish.side * Math.PI, wish.up * Math.PI, 0, 0);
      else if (wish.do === "zoom") m.zoom(wish.by);
      else return this.drop(m);
      return this.stage.wake();
    }
    this.stopPresenting(t("Durdum."));
    this.deps.silence();
  }

  /** Ekrana kısa süre yazar. Sunum sürerken altyazı zaten yazar. */
  tell(text: string, ms = 9000): void {
    if (this.presenting && !this.caption.hidden && text === this.caption.textContent) return;
    this.says.tell(text, ms);
  }

  /** Söz söylemeden de yapılabilsin diye kısa düğmeler: o an işe yarayanlar görünür. Söz yokken modelin adı yazar. */
  private showQuick(): void {
    const m = this.stage.focus;
    this.says.idle(m ? m.info.title : t("Ne görmek istersiniz?"));
    const list: [string, Wish][] = this.presenting
      ? [[t("Durdur"), { do: "stop" }]]
      : [
          ...(m?.splits ? [[t("Parçala"), { do: "split" }], [t("Topla"), { do: "join" }]] as [string, Wish][] : []),
          ...(m ? [[t("Anlat"), { do: "present" }]] as [string, Wish][] : [[t("Örnek motor"), { do: "motor" }]] as [string, Wish][]),
          ...(m?.info.kind === "pc" ? [] : [[t("Bilgisayarımı göster"), { do: "pc" }]] as [string, Wish][]),
        ];
    this.shortcuts.hidden = !this.cards.hidden;
    this.shortcuts.replaceChildren(...list.map(([text, wish]) => h("button", { type: "button", className: "ghost", onclick: () => void this.act(wish) }, text)));
  }

  /** Yeni istek: süren arama, seçenekler ve sunum bırakılır. */
  private begin(): number {
    this.stopPresenting();
    this.choose([], "");
    delete this.root.dataset.busy;
    return ++this.turn;
  }

  private busy(): void {
    this.put(this.wait, this.stage.next);
    this.root.dataset.busy = "";
  }

  reset(): void {
    this.begin();
    this.grips.release();
    if (this.stage.models.length) this.deps.sound("clear");
    this.setHover(null);
    [...this.stage.models].forEach((m, i) => this.drop(m, i * 0.07));
    this.tell("");
    this.input.focus();
  }

  split(): void {
    const m = this.stage.focus;
    if (!m) return this.answer(t("Ekranda model yok. Görmek istediğinizi söyleyin ya da yazın."));
    if (!m.splits) return this.aloud ? this.answer(t("Bu model tek parça, ayrılmıyor. Parçalı bir model isterseniz “örnek motor” deyin.")) : this.stage.whole(m.id);
    m.stop();
    this.stage.spread(m.id, 1);
  }
  join(): void {
    if (this.stage.focus) this.stage.spread(this.stage.focus.id, 0);
  }

  private lit?: ReturnType<typeof setTimeout>;

  /** Adı söylenen ya da elin altındaki parçayı öne çıkarır ve ne işe yaradığını söyler. */
  showPart(name?: string): void {
    const model = name === undefined && this.hover ? this.hover.model : this.stage.focus;
    if (!model) return this.answer(t("Ekranda model yok. Görmek istediğinizi söyleyin."));
    const at = name === undefined ? this.hover?.part : model.parts.findIndex((p) => p.name === name);
    const p = at === undefined ? undefined : model.parts[at];
    if (!p) {
      const title = model.info.asked ?? model.info.title;
      return this.answer(t`Bu, ${title}. ${model.splits ? t("Bir parçayı sormak için elinizi ya da fareyi üstüne getirin.") : t("Tek parça bir model.")}`);
    }
    this.answer(p.known ? `${p.name}. ${p.note || t("Ne işe yaradığını bilmiyorum.")}` : NAMELESS.test(p.name) ? t("Bu parçanın adı dosyada yazmıyor.") : t`Dosyada adı “${p.name}” olarak geçiyor; ne işe yaradığını bilmiyorum.`);
    // Farenin altındaki başka parçanın adı ekranda kalmasın.
    if (name !== undefined) this.setHover({ model, part: at });
    this.spotlight(model, at, false);
    clearTimeout(this.lit);
    this.lit = setTimeout(() => this.closed || this.presenting || !this.stage.models.includes(model) || this.spotlight(model), 6000);
  }

  // ---- Modeller ----

  private drop(m: Hologram, wait = 0): void {
    this.grips.forget(m.id);
    if (this.hover?.model === m) this.setHover(null);
    this.labels = this.labels.filter((l) => l.model !== m || void l.el.remove());
    this.stage.remove(m, wait);
    if (m.info.kind === "pc") {
      this.unwatch?.();
      this.unwatch = undefined;
    }
    this.showCredit();
  }

  private put3d(info: HoloInfo, all: (PartData | SamplePart)[]): Hologram {
    const parts = all.map((p) => (NAMELESS.test(p.name) ? { ...p, name: t`Parça ${p.name.split(" ")[1]!}` } : p));
    const size = parts.reduce((n, p) => n + p.index.length / 3, 0);
    const { models } = this.stage;
    let gone = 0;
    while (models.length && (models.length >= MAX_MODELS || this.stage.triangles + size > MAX_TRIANGLES)) {
      this.drop(models[0]!);
      gone++;
    }
    if (gone) this.tell(t`Bilgisayar yavaşlamasın diye en eski ${gone > 1 ? t`${gone} modeli¦eski` : t("modeli¦eski")} kaldırdım.`);
    const model = this.stage.add(info, parts);
    this.deps.sound("in");
    this.showCredit();
    return model;
  }

  private showCredit(): void {
    const lines = this.stage.models.flatMap(({ info: { credit } }) => (credit ? [`${credit.name}, ${credit.author || t("adı yok")} (${credit.license}, Sketchfab)`] : []));
    this.credit.textContent = [...new Set(lines)].join(" · ");
    this.showQuick();
  }

  /** `what`: kullanıcının sözüyle aranacak şey */
  async show(what: string, fresh = false): Promise<void> {
    const turn = this.begin();
    const { aloud, quick } = this;
    this.tell(t`“${what}” aranıyor.`, 60_000);
    this.busy();
    try {
      const { queries, near: wider } = await toEnglish(what, this.deps.lang(), this.deps.get);
      if (turn !== this.turn) return;
      const slow = setTimeout(() => turn === this.turn && this.tell(t`“${what}” aranıyor. İlk aramada model listesi de iniyor (20 MB), biraz sürebilir.`, 120_000), 4500);
      let words = queries[0]!;
      let found: Found[] = [];
      let near: Found[] = [];
      try {
        // İlk uyan söz yeter; yakın sonuçlar yalnızca hiçbiri uymazsa sorulur.
        for (const q of queries) {
          const got = await this.deps.models.findModels(q, fresh);
          if (turn !== this.turn) return;
          found = got.found;
          if (found.length || !near.length) words = q;
          if (found.length) break;
          if (!near.length) near = got.near;
        }
        if (!found.length && wider) {
          const got = await this.deps.models.findModels(wider, false);
          if (turn !== this.turn) return;
          if (got.found.length) [near, words] = [got.found, wider];
        }
      } finally {
        clearTimeout(slow);
      }
      if (found.length === 1 || (found.length && quick)) return await this.load(found[0]!, what, words, turn);
      if (found.length) {
        this.answer(aloud ? t`${found.length === 2 ? t("İki") : t("Üç")} model buldum. Hangisini getireyim?` : t("Hangisini getireyim?"), 60_000);
        return this.choose(found, what, words);
      }
      if (!near.length) return this.answer(t`“${what}” için 3D model bulamadım. Daha genel bir söz deneyin${what === words || aloud ? "" : t` (İngilizcesiyle aradım: ${words})`}.`, 15_000);
      this.answer(t`“${what}” modelini bulamadım. Bunlar yakın olabilir.`, 60_000);
      this.choose(near, what, words);
    } catch (e) {
      if (turn !== this.turn) return;
      console.error(e);
      if (/^(?:araba )?motor/i.test(what)) {
        this.showMotor();
        return this.answer(t("Model kaynağına ulaşamadım, kendi örnek motorumu getirdim."), 15_000);
      }
      this.answer(t`Model kaynağına ulaşamadım. İnternetinizi kontrol edip yeniden deneyin.`, 15_000);
    } finally {
      if (turn === this.turn) delete this.root.dataset.busy;
    }
  }

  private choose(found: Found[], asked: string, words = ""): void {
    this.choices = found.length ? [{ found, asked, words }] : [];
    this.cards.hidden = !found.length;
    this.cards.replaceChildren(...found.map((f) =>
      h("button", { type: "button", onclick: () => void this.load(f, asked, words, this.begin()) },
        f.thumb ? h("img", { src: f.thumb, alt: "" }) : h("span", { className: "blank" }),
        h("strong", {}, f.name),
        h("span", {}, `${f.parts > 1 ? t`${f.parts} parça` : t("Tek parça")}${f.author ? `, ${f.author}` : ""}`))));
    this.showQuick();
  }

  private async pick(n: number): Promise<void> {
    const { found, asked, words } = this.choices[0] ?? {};
    const f = found?.[n];
    if (!f) return this.answer(t("O sırada bir seçenek yok."));
    return this.load(f, asked!, words!, this.begin());
  }

  private async load(f: Found, asked: string, words: string, turn: number): Promise<void> {
    this.choose([], "");
    this.tell(f.saved ? t`${f.name} açılıyor.` : t`${f.name} indiriliyor.`, 60_000);
    this.busy();
    try {
      const { bytes, credit } = await this.deps.models.loadModel(f.id, words);
      if (turn !== this.turn) return;
      const data = await this.parse("glb", bytes.slice().buffer as ArrayBuffer);
      if (turn !== this.turn) return;
      this.tell("");
      // Bilinen parça adları Türkçe yazılır.
      const parts = this.deps.lang() === "tr" ? data.parts.map((p) => ({ ...p, ...partInfo(p.name) })) : data.parts;
      this.put3d({ title: f.name, credit, asked, words, kind: "web" }, parts);
      if (this.aloud && !this.quick) this.answer(t`İşte burada${parts.length > 1 ? t`; ${parts.length} parçalı` : ""}.`);
      if (!f.saved && data.parts.length === 1) this.tell(t("Bu model tek parça; çevirebilir ve büyütebilirsiniz ama parçalarına ayrılmaz."));
    } catch (e) {
      if (turn === this.turn) this.answer(messageOf(e), 15_000);
    } finally {
      if (turn === this.turn) delete this.root.dataset.busy;
    }
  }

  async openFile(file: File): Promise<void> {
    const kind = file.name.split(".").at(-1)?.toLowerCase();
    if (kind !== "glb" && kind !== "obj" && kind !== "stl") return this.tell(t("Yalnızca GLB, OBJ ve STL dosyalarını açabilirim."));
    if (file.size > MAX_FILE) return this.tell(t("Bu dosya çok büyük; en çok 200 MB olabilir."));
    const turn = this.begin();
    this.tell(t`${file.name} açılıyor.`, 60_000);
    this.busy();
    try {
      const data = await this.parse(kind, await file.arrayBuffer());
      if (turn !== this.turn) return;
      this.tell("");
      this.put3d({ title: file.name.replace(/\.\w+$/, ""), kind: "file" }, data.parts);
    } catch (e) {
      if (turn === this.turn) this.tell(messageOf(e), 15_000);
    } finally {
      if (turn === this.turn) delete this.root.dataset.busy;
    }
  }

  private parse(kind: FileKind, bytes: ArrayBuffer): Promise<ModelData> {
    this.worker ??= this.startWorker();
    const id = ++this.jobId;
    return new Promise((done, fail) => {
      this.jobs.set(id, { done, fail });
      this.worker!.postMessage({ id, kind, bytes, budget: PER_MODEL } satisfies WorkerAsk, [bytes]);
    });
  }
  private startWorker(): Worker {
    const worker = new Worker(new URL("./model.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<WorkerAnswer>) => {
      const job = this.jobs.get(data.id);
      this.jobs.delete(data.id);
      if ("model" in data) job?.done(data.model);
      else job?.fail(new Error(t(data.error)));
      // Büyük dosyanın belleği işçiyle birlikte boşalır.
      if (!this.jobs.size) this.stopWorker();
    };
    worker.onerror = () => {
      const jobs = [...this.jobs.values()];
      this.stopWorker();
      for (const j of jobs) j.fail(new Error(t("Model açılamadı.")));
    };
    return worker;
  }
  private stopWorker(): void {
    this.worker?.terminate();
    this.worker = undefined;
    this.jobs.clear();
  }

  showMotor(): void {
    this.begin();
    this.tell(t("Parçalarına ayırmak için iki elinizi açın ya da Parçala düğmesine basın."));
    this.put3d({ title: t("Örnek motor"), kind: "motor" }, motor());
  }

  // ---- Bilgisayarın canlı modeli ----

  async showPc(): Promise<void> {
    const turn = this.begin();
    const old = this.stage.models.find((m) => m.info.kind === "pc");
    if (old) this.drop(old);
    this.tell(t("Bilgisayarınızın bilgileri okunuyor."), 20_000);
    this.toldHeat = false;
    this.reads = [];
    const laptop = await this.deps.models.isLaptop().catch(() => true);
    let model: Hologram | undefined;
    if (turn !== this.turn || this.closed) return;
    this.unwatch?.();
    this.unwatch = this.deps.watchPc((info) => {
      if (this.closed || (model && !this.stage.models.includes(model))) return;
      if (!model) {
        if (turn !== this.turn) return;
        model = this.put3d({ title: t("Bilgisayarınız"), kind: "pc" }, computer(info, laptop));
        this.stage.spread(model.id, 1);
        this.labels = model.parts.flatMap((p, part) => {
          if (!p.live) return [];
          const el = h("span", { className: "at-label live" }, h("b", {}, p.name), h("span", {}));
          this.marks.append(el);
          return [{ model: model!, part, el }];
        });
        this.tell(t("Değerler canlı. Dolan ya da ısınan parça kırmızı yanar."));
      }
      this.read(info);
    });
  }

  private read(info: PcInfo): void {
    this.reads = [...this.reads, info.cpu].slice(-CPU_READS);
    this.pc = { ...info, cpu: Math.round(this.reads.reduce((a, b) => a + b, 0) / this.reads.length) };
    for (const label of this.labels) {
      const { model, part, el } = label;
      const p = model.parts[part!]!;
      const now = reading(p.live!, this.pc);
      el.hidden = !now;
      if (!now) continue;
      if (el.lastElementChild!.textContent !== now.text) {
        el.lastElementChild!.textContent = now.text;
        label.size = undefined;
      }
      el.classList.toggle("hot", now.heat > 0.5);
      p.heat.to = now.heat;
    }
    if (info.temperature === null && !this.toldHeat) {
      this.toldHeat = true;
      this.tell(t("Değerler canlı. Bu bilgisayar sıcaklığını vermiyor, o yüzden göstermiyorum."));
    }
    this.place();
    this.stage.wake();
  }

  // ---- Sunum ----

  private presenting = 0;

  /** Model yavaşça döner, parçaları sırayla öne çıkar ve anlatılır. */
  async present(): Promise<void> {
    const model = this.stage.focus;
    if (!model) return this.answer(t("Önce bir model getirin, sonra anlatayım. Örneğin “bana bir motor göster” deyin."));
    this.stopPresenting();
    const run = (this.presenting = ++this.showing);
    const on = () => this.presenting === run && !this.closed;
    this.setHover(null);
    this.root.dataset.presenting = "";
    this.showQuick();
    this.stage.spinning = model;
    model.presented = true;
    this.stage.wake();
    const lines = await (this.deps.narrate ?? narrator(this.deps.lang, this.deps.get))(model, this.pc);
    for (const line of lines) {
      if (!on()) return;
      this.spotlight(model, line.part);
      this.caption.textContent = line.text;
      this.caption.hidden = false;
      this.caption.dataset.enter = "rise";
      this.deps.say(line.text);
      // Sesli cevap kapalıysa okuyacak kadar beklenir; ses varsa bitmesi.
      const until = performance.now() + Math.max(2600, line.text.length * 60);
      await pause(900);
      while (on() && (this.deps.speaking() || performance.now() < until)) await pause(150);
    }
    if (on()) this.stopPresenting();
  }

  private spotlight(model: Hologram, part?: number, bring = true): void {
    if (part !== undefined && model.splits && model.spread < 1) this.stage.spread(model.id, 1);
    model.parts.forEach((p, i) => {
      p.glow.to = i === part ? 1 : 0;
      p.fade.to = part === undefined || i === part ? 1 : 0.35;
      p.hold.set(0, 0, 0);
    });
    if (bring) this.stage.front = part;
    this.stage.wake();
  }

  stopPresenting(text?: string): void {
    if (!this.presenting) return;
    this.presenting = 0;
    const model = this.stage.spinning;
    this.stage.spinning = this.stage.front = undefined;
    delete this.root.dataset.presenting;
    this.caption.hidden = true;
    this.showQuick();
    this.deps.silence();
    if (model) {
      model.presented = false;
      this.spotlight(model);
      // Bilgisayarın değerleri dağılmışken okunur; öbürleri toplanır.
      if (model.info.kind !== "pc" && !text) this.stage.spread(model.id, 0);
    }
    if (text) this.tell(text);
  }

  /** Denemede bakılır. */
  get debug() {
    const { stage } = this;
    return { models: stage.models, triangles: stage.triangles, stats: stage.stats, quality: stage.quality, pc: this.pc };
  }
}

/** "Eyfel Kulesi" → "'nin": son ünlüye uyar */
function possessive(name: string): string {
  const vowel = [...name.toLocaleLowerCase("tr")].filter((c) => "aeıioöuü".includes(c)).at(-1) ?? "e";
  const close = { a: "ı", ı: "ı", e: "i", i: "i", o: "u", u: "u", ö: "ü", ü: "ü" }[vowel]!;
  return `'${/[aeıioöuü]$/i.test(name) ? "n" : ""}${close}n`;
}

const messageOf = (e: unknown) => (e instanceof Error ? e.message.replace(/^Error invoking remote method '[^']+': (?:Error: )?/, "") : String(e));
