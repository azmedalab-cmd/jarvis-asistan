import { $, h, icon } from "./dom";

/**
 * Atölye, Spor ve Oyunlar'ın ortak parçaları: üst çubuk ve sol altta küçük duran, konuşan Velmor.
 *
 * Göz ve kamera işareti sayfada birer tanedir; açılan ekran onları ödünç alır, kapanınca geri verir.
 */
interface Loan {
  /** Asıl yerini tutan işaret */
  home: Comment;
  /** Ödünç alanlar; sonuncusunda durur. Ayarlar, Atölye'nin üstünde açılabilir. */
  hosts: HTMLElement[];
}
const loans = new Map<HTMLElement, Loan>();

/** Sayfadaki tek parçayı (`id`) bu kutunun başına alır. Dönen işlev onu bir önceki yerine koyar. */
export function lend(id: string, host: HTMLElement): () => void {
  const el = $(id);
  let loan = loans.get(el);
  if (!loan) {
    loan = { home: document.createComment(id), hosts: [] };
    el.before(loan.home);
    loans.set(el, loan);
  }
  const { home, hosts } = loan;
  hosts.push(host);
  host.prepend(el);
  return () => {
    const at = hosts.lastIndexOf(host);
    if (at < 0) return;
    const onTop = at === hosts.length - 1;
    hosts.splice(at, 1);
    if (!onTop) return;
    const next = hosts.at(-1);
    if (next) next.prepend(el);
    else home.after(el);
  };
}

/** Kapanan ekran bu sürede söner (motion.css). */
const GONE_MS = 200;

/** Kapanan ekranı sayfadan çıkarır, sonra `free` belleği boşaltır. Göz arkada kapıdan geçiyorsa ekran önce söner. */
export function vanish(root: HTMLElement, free: () => void = () => {}): void {
  const end = () => {
    root.remove();
    free();
  };
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || !("scene" in document.body.dataset) || document.hidden) return end();
  root.inert = true;
  root.classList.add("gone");
  setTimeout(end, GONE_MS);
}

/** Üst çubuktaki düğme; dar pencerede yalnızca simgesi görünür. */
export const barButton = (text: string, glyph: string, onclick: () => void) =>
  h("button", { type: "button", className: "ghost", title: text, onclick }, icon(glyph), h("span", { className: "label" }, text));

/** Logo, ad, kamera işareti ve ekranın düğmeleri. `off`, işareti geri verir. */
export function workBar(...buttons: HTMLElement[]): { root: HTMLElement; off(): void } {
  const actions = h("div", { className: "bar-actions" }, ...buttons);
  const root = h("header", { className: "bar work-bar" },
    h("img", { className: "mark", src: "./isaret.svg", alt: "", width: 30, height: 30 }), h("h1", {}, $("name").textContent!), actions);
  return { root, off: lend("camera-mark", actions) };
}

/** Bundan uzun söz (harf) küçük yazılır. */
const LONG = 90;

/** Küçük göz ve yanında sözü: söz yokken `idle` yazar, altındaki ipucu hep durur. */
export class Says {
  readonly root: HTMLElement;
  readonly off: () => void;
  private line = h("p", { className: "says-line", role: "status" });
  private hint = h("p", { className: "says-hint" });
  private timer?: ReturnType<typeof setTimeout> | undefined;
  private quiet = "";
  private speaking = false;

  constructor() {
    const eye = h("div", { className: "says-eye" });
    this.root = h("div", { className: "says" }, eye, h("div", { className: "says-text" }, this.line, this.hint));
    this.off = lend("orb", eye);
  }

  /** `ms` sonra yerine `idle` yazar; boş söz hemen. */
  tell(text: string, ms: number): void {
    clearTimeout(this.timer);
    this.speaking = !!text;
    this.write(text || this.quiet);
    if (text) this.timer = setTimeout(() => this.tell("", 0), ms);
  }
  idle(text: string): void {
    this.quiet = text;
    if (!this.speaking) this.write(text);
  }
  tip(text: string): void {
    if (this.hint.textContent !== text) this.hint.textContent = text;
  }
  stop(): void {
    clearTimeout(this.timer);
    this.off();
  }

  private write(text: string): void {
    if (this.line.textContent === text) return;
    this.line.textContent = text;
    this.line.dataset.size = text.length > LONG ? "small" : "";
    this.line.dataset.enter = "rise";
  }
}
