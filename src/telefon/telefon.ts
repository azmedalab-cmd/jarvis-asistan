import { HandLayer } from "../camera/light";
import type { StudioHand } from "../camera/studio";
import { colorOfMode, MODE_COLORS, rgbOf } from "../core/mode-color";
import type { Lang, Routine } from "../core/types";
import { h, icon } from "../dom";
import { t } from "../i18n";
import { Shelf, Steps } from "./gezinme";
import { litOf, PhoneEye } from "./goz";

export interface TelefonDeps {
  lang(): Lang;
  modes(): Routine[];
  ask(text: string): void;
  listen(): void;
  closed(): void;
}

interface Card {
  name: string;
  /** Kartın altındaki kısa söz */
  about: string;
  icon: string;
  color: string;
  run(): void;
}

/** Telefonda uygulaması yüklüyse adres onu açar, değilse sitesi gelir. */
const APPS: [name: string, icon: string, color: string, url: string][] = [
  ["YouTube", "screen", "rgb(255 62 72)", "https://www.youtube.com/"],
  ["WhatsApp", "chat", "rgb(38 201 110)", "https://wa.me/"],
  ["Spotify", "music", "rgb(40 214 120)", "https://open.spotify.com/"],
  ["Instagram", "camera", "rgb(232 66 148)", "https://www.instagram.com/"],
  ["TikTok", "headphones", "rgb(52 214 222)", "https://www.tiktok.com/"],
  ["Netflix", "screens", "rgb(226 40 50)", "https://www.netflix.com/"],
  ["Google Maps", "globe", "rgb(66 140 255)", "https://www.google.com/maps"],
  ["Gmail", "edit", "rgb(255 128 84)", "https://mail.google.com/"],
];
/** İlk açılışta seçili kart: iki yanında da kart görünsün. */
const START = 1;
/** Kendi kendine duran kaydırma bu kadar sonra bitmiş sayılır. */
const SCROLLED_MS = 130;
/** Kartlar ele doğru en çok bu kadar eğilir (derece). */
const TILT = 13;

/**
 * Telefonda elle yönetilen ekran: yatay kart sıraları. El sağa gidince seçim sağdaki karta, aşağı inince alttaki sıraya
 * geçer; baş ve işaret parmağı birleşince kart açılır, yumruk cevabı kaldırır. Parmakla kaydırma ve dokunma da çalışır.
 */
export class Telefon {
  private root: HTMLElement;
  private rows = h("div", { className: "tf-rows" });
  private note = h("p", { className: "tf-note", role: "status" });
  private said = h("p", { className: "tf-said", role: "status" });
  private link = h("div", { className: "tf-link", hidden: true });
  private retry = h("button", { type: "button", className: "tf-retry", hidden: true, onclick: () => void this.eye.open() }, t("Yeniden dene"));
  private cards: { card: Card; el: HTMLElement }[][];
  private rails: HTMLElement[] = [];
  private shelf: Shelf;
  private steps = new Steps();
  private layer = new HandLayer("tf-hand", 0.05, false);
  private hand?: StudioHand | undefined;
  private lean = { x: 0, y: 0 };
  /** Çizilen eğim; elin okumaları arasındaki yolu yumuşak alır. */
  private shown = { x: 0, y: 0 };
  private drawing = false;
  /** Kullanıcı parmağıyla kaydırıyor; seçim ortadaki karta geçer. */
  private touching = false;
  private scrolled?: ReturnType<typeof setTimeout>;
  private saidTimer?: ReturnType<typeof setTimeout>;
  private lock?: Promise<WakeLockSentinel | undefined> | undefined;
  private over = new AbortController();
  private eye = new PhoneEye({
    hand: (hand, aspect, at) => this.see(hand, aspect, at),
    changed: () => this.tellCamera(),
  });

  constructor(private deps: TelefonDeps) {
    const shelves = this.shelves();
    this.shelf = new Shelf(shelves.map((s) => s.cards.length), START);
    this.cards = shelves.map(({ name, cards }, row) => {
      const made = cards.map((card, col) => ({ card, el: this.draw(card, row, col) }));
      const rail = h("div", { className: "tf-rail" }, ...made.map((x) => x.el));
      this.rails.push(rail);
      this.rows.append(h("section", { className: "tf-row", "aria-label": name }, h("h2", {}, name), rail));
      return made;
    });
    this.root = h("div", { id: "telefon", role: "dialog", "aria-label": t("Elle gezinme"), tabIndex: -1 },
      h("header", { className: "tf-bar" },
        h("p", { className: "tf-camera" }, icon("camera"), h("span", {}, t("Kamera açık"))),
        h("button", { type: "button", className: "ghost", onclick: () => this.close() }, icon("close"), h("span", { className: "label" }, t("Kapat")))),
      this.rows,
      h("footer", { className: "tf-foot" }, this.layer.root, h("div", {}, this.said, this.link, this.note, this.retry)));
    document.body.append(this.root);
    document.body.dataset.telefon = "";
    this.listen();
    this.root.focus();
    this.focus(true);
    this.awake();
    this.tellCamera();
    void this.eye.open();
  }

  private shelves(): { name: string; cards: Card[] }[] {
    const ask = (text: string) => () => this.deps.ask(text);
    const mine: Card[] = [
      { name: t("Konuş"), about: t("Mikrofonu açar"), icon: "mic", color: "rgb(150 96 255)", run: () => this.deps.listen() },
      { name: t("Hava"), about: t("Yarın nasıl olacak?"), icon: "sun", color: "rgb(255 176 64)", run: ask(t("Yarın hava nasıl?")) },
      { name: t("Saat¦kart"), about: t("Şimdi kaç?"), icon: "clock", color: "rgb(72 150 255)", run: ask(t("Saat kaç?")) },
      // Haber ve şaka şimdilik yalnızca Türkçe söylenince anlaşılır.
      ...(this.deps.lang() === "tr" ? [
        { name: t("Haberler"), about: t("Günün başlıkları"), icon: "file", color: "rgb(24 196 222)", run: ask("Günün haberleri") },
        { name: t("Şaka"), about: t("Beni güldür"), icon: "smile", color: "rgb(226 84 220)", run: ask(t("Bana bir şaka yap")) },
      ] : []),
      { name: t("Yardım"), about: t("Neler yapabilirim?"), icon: "heart", color: "rgb(255 110 130)", run: ask(t("Neler yapabilirsin?")) },
    ];
    const modes = this.deps.modes().map((m): Card => ({ name: m.name, about: t("Modu başlatır"), icon: "modes", color: rgbOf(MODE_COLORS[colorOfMode(m)]), run: ask(m.name) }));
    return [
      { name: t("Uygulamalar"), cards: APPS.map(([name, icon, color, url]) => ({ name, about: t("Telefonda açar"), icon, color, run: () => this.visit(name, url) })) },
      { name: "Velmor", cards: mine },
      ...(modes.length ? [{ name: t("Modlarınız"), cards: modes }] : []),
    ];
  }

  private draw(card: Card, row: number, col: number): HTMLElement {
    return h("button", {
      type: "button", className: "tf-card", tabIndex: -1, style: `--c: ${card.color}`, "aria-label": `${card.name}. ${card.about}`,
      // Yandaki karta dokunmak onu açar; önce seçilmesi gerekmez.
      onclick: () => {
        this.go(row, col);
        this.press();
      },
    }, h("span", { className: "tf-face" }, h("span", { className: "tf-shine" }), icon(card.icon), h("span", { className: "tf-name" }, card.name), h("span", { className: "tf-about" }, card.about)));
  }

  private listen(): void {
    const { signal } = this.over;
    this.root.addEventListener("keydown", (e) => {
      const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (way) this.move(way[0]!, way[1]!);
      else if (e.key === "Escape") this.close();
      else if (e.key === "Enter" && e.target === this.root) this.press();
      else return;
      e.preventDefault();
      e.stopPropagation();
    }, { signal });
    this.rails.forEach((rail, row) => {
      rail.addEventListener("pointerdown", () => (this.touching = true), { signal });
      rail.addEventListener("scroll", () => {
        if (!this.touching) return;
        clearTimeout(this.scrolled);
        this.scrolled = setTimeout(() => {
          this.touching = false;
          this.go(row, this.middle(row), false);
        }, SCROLLED_MS);
      }, { signal, passive: true });
    });
    // Arkada kalan sayfa kamerayı tutmaz; geri gelince el yeniden izlenir.
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) return this.eye.close();
      this.link.hidden = true;
      this.awake();
      void this.eye.open();
    }, { signal });
    addEventListener("resize", () => this.focus(true), { signal });
  }

  /** Kaydırılan sırada ortaya en yakın kart */
  private middle(row: number): number {
    const rail = this.rails[row]!;
    const mid = rail.scrollLeft + rail.clientWidth / 2;
    const far = this.cards[row]!.map(({ el }) => Math.abs(el.offsetLeft + el.offsetWidth / 2 - mid));
    return far.indexOf(Math.min(...far));
  }

  // ---- Seçim ----

  private move(dx: number, dy: number): void {
    if (!this.shelf.move(dx, dy)) return;
    this.touching = false;
    navigator.vibrate?.(8);
    this.focus();
  }
  private go(row: number, col: number, slide = true): void {
    if (this.shelf.go(row, col)) this.focus(false, slide);
  }

  private focus(jump = false, slide = true): void {
    const { row } = this.shelf;
    this.cards.forEach((cards, r) => cards.forEach(({ el }, c) => {
      const on = r === row && c === this.shelf.at(r);
      if (on) el.setAttribute("aria-current", "true");
      else {
        el.removeAttribute("aria-current");
        el.style.removeProperty("--rx");
        el.style.removeProperty("--ry");
      }
    }));
    this.rails.forEach((rail, r) => {
      rail.parentElement!.toggleAttribute("data-on", r === row);
      const { el } = this.cards[r]![this.shelf.at(r)]!;
      const left = el.offsetLeft + el.offsetWidth / 2 - rail.clientWidth / 2;
      if (jump || (slide && r === row)) rail.scrollTo({ left, behavior: jump ? "instant" : "smooth" });
    });
    // Seçili sıra ekranın ortasına gelir; hepsi sığıyorsa hiçbir şey kaymaz.
    const section = this.rails[row]!.parentElement!;
    const spare = Math.max(0, this.rows.scrollHeight - this.rows.clientHeight);
    const top = Math.max(0, Math.min(spare, section.offsetTop + section.offsetHeight / 2 - this.rows.clientHeight / 2));
    this.rows.scrollTo({ top, behavior: jump ? "instant" : "smooth" });
  }

  private press(): void {
    const { row, col } = this.shelf;
    const { card, el } = this.cards[row]![col]!;
    navigator.vibrate?.(18);
    this.link.hidden = true;
    el.classList.remove("tf-pressed");
    // Aynı kart art arda açılınca hareket baştan başlasın.
    void el.offsetWidth;
    el.classList.add("tf-pressed");
    card.run();
  }

  /** Tarayıcı, dokunma olmadan başka uygulamayı açtırmaz; o zaman tek dokunuşluk büyük düğme gelir. */
  private visit(name: string, url: string): void {
    const opened = window.open(url, "_blank");
    if (opened) {
      opened.opener = null;
      return;
    }
    this.said.textContent = "";
    this.link.replaceChildren(
      h("a", { href: url, target: "_blank", rel: "noopener noreferrer", onclick: () => (this.link.hidden = true) }, t`${name} uygulamasını aç`),
      h("small", {}, t("Telefon, başka uygulamayı açmak için bir kez dokunmanızı istiyor.")));
    this.link.hidden = false;
  }

  // ---- El ----

  private see(hand: StudioHand | undefined, aspect: number, at: number): void {
    const before = !!this.hand;
    this.hand = hand;
    const move = this.steps.update(hand && { x: hand.x, y: hand.y, size: hand.size, aspect, grip: hand.grip, at, lost: hand.lost });
    this.lean = move.lean;
    if (before !== !!hand) this.tellCamera();
    if (move.dx || move.dy) this.move(move.dx, move.dy);
    if (move.press) this.press();
    if (move.back) this.back();
    if (hand) this.layer.root.style.setProperty("--aspect", aspect.toFixed(3));
    if (!this.drawing && hand) {
      this.drawing = true;
      requestAnimationFrame(() => this.paint());
    }
  }

  /** Yumruk yalnızca cevabı ve düğmeyi kaldırır; ekranı kapatmaz, çünkü inerken kapanan el de yumruğa benzer. */
  private back(): void {
    this.link.hidden = true;
    this.said.textContent = "";
  }

  /** Eli çizer, seçili kartı ele doğru eğer. El gidip kart düzelince durur. */
  private paint(): void {
    if (this.over.signal.aborted) return;
    const { shown, lean } = this;
    shown.x += (lean.x - shown.x) * 0.22;
    shown.y += (lean.y - shown.y) * 0.22;
    const { style } = this.cards[this.shelf.row]![this.shelf.col]!.el;
    style.setProperty("--ry", (shown.x * TILT).toFixed(2));
    style.setProperty("--rx", (-shown.y * TILT).toFixed(2));
    const lit = this.layer.draw(litOf(this.hand), performance.now());
    if (lit || Math.hypot(shown.x, shown.y) > 0.01) requestAnimationFrame(() => this.paint());
    else this.drawing = false;
  }

  // ---- Sözler ----

  private tellCamera(): void {
    const { eye } = this;
    this.root.toggleAttribute("data-seeing", eye.seeing);
    this.root.toggleAttribute("data-hand", !!this.hand);
    this.retry.hidden = !eye.failed;
    this.note.textContent = eye.note || (this.hand ? t("Elinizi yana götürün, açmak için baş ve işaret parmağınızı birleştirin.") : t("Elinizi kameraya doğru kaldırın."));
  }

  /** Velmor'un cevabı kartların altında yazar. `bad`: sorun, duran cevabı silmez; altına yazılır. */
  tell(text: string, ms = 6000, bad = false): void {
    clearTimeout(this.saidTimer);
    this.said.textContent = [bad && this.said.textContent, text].filter(Boolean).join("\n");
    this.saidTimer = setTimeout(() => (this.said.textContent = ""), ms);
  }

  /** Telefon dururken ekranı sönmesin. */
  private awake(): void {
    this.lock = navigator.wakeLock?.request("screen").catch(() => undefined);
  }

  close(): void {
    if (this.over.signal.aborted) return;
    this.over.abort();
    clearTimeout(this.saidTimer);
    clearTimeout(this.scrolled);
    this.eye.close(true);
    void this.lock?.then((x) => x?.release());
    this.root.remove();
    delete document.body.dataset.telefon;
    this.deps.closed();
  }
}
