import { compare, findGames, PART, POPULAR, readGame, sayFit, type Fit, type Gauge, type Hit, type Level, type PcParts } from "../core/fit";
import type { Fetcher } from "../core/world";
import { h, icon } from "../dom";
import { t } from "../i18n";

export interface UyumDeps {
  get: Fetcher;
  parts(): Promise<PcParts>;
  /** Sonuç söylenir; yalnızca sesle sorulunca */
  say(text: string): void;
  closed(): void;
}

const NS = "http://www.w3.org/2000/svg";
const svg = (tag: string, props: Record<string, string>, ...children: Element[]) => {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(props)) el.setAttribute(k, v);
  el.append(...children);
  return el;
};
/** İbrenin yayı: altı açık, 270 derece */
const R = 84;
const SWEEP = 270;
const point = (share: number, r: number) => {
  const a = ((135 + share * SWEEP) * Math.PI) / 180;
  return `${(100 + r * Math.cos(a)).toFixed(2)} ${(100 + r * Math.sin(a)).toFixed(2)}`;
};
const ARC = `M${point(0, R)}A${R} ${R} 0 1 1 ${point(1, R)}`;
/** Önerilen, ibrenin sonu değil bu noktasıdır: fazlası da görünsün. */
const FULL = 0.8;
const place = (share: number) => Math.min(1, share * FULL);

const VERDICT: Record<Level, () => string> = {
  great: () => t("Rahat çalışır"),
  ok: () => t("Çalışır, ayarları kısın"),
  low: () => t("Zorlanır"),
  unknown: () => t("Emin değilim"),
};
const WORD: Record<Level, () => string> = { great: () => t("Rahat"), ok: () => t("Yeterli"), low: () => t("Yetmiyor"), unknown: () => t("Karşılaştıramadım") };
const GLYPH: Record<Level, string> = { great: "check", ok: "check", low: "alert", unknown: "alert" };

/** "Bu oyun bende çalışır mı?" ekranı: üç ibre, tahmini kare hızı ve yetmeyen parçanın yerine ne gerektiği. */
export class Uyum {
  private root: HTMLDialogElement;
  private input = h("input", { type: "search", id: "uyum-ad", placeholder: t("Oyunun adını yazın"), autocomplete: "off", spellcheck: false, maxLength: 80 });
  private others = h("div", { className: "uy-others" });
  private stage = h("div", { className: "uy-stage", "aria-live": "polite" });
  private turn = 0;

  constructor(private deps: UyumDeps) {
    this.root = h("dialog", { id: "uyum", "aria-labelledby": "uyum-baslik" },
      h("header", { className: "uy-head" },
        h("h2", { id: "uyum-baslik" }, t("Bende çalışır mı?")),
        h("form", { className: "uy-find", onsubmit: (e: Event) => {
          e.preventDefault();
          void this.ask(this.input.value);
        } }, h("label", { className: "sr", htmlFor: "uyum-ad" }, t("Oyunun adı")), this.input, h("button", { type: "submit" }, t("Bak¦oyun"))),
        h("button", { type: "button", className: "ghost", onclick: () => this.close() }, icon("close"), h("span", { className: "label" }, t("Kapat")))),
      this.others, this.stage);
    this.root.addEventListener("close", () => {
      this.turn++;
      this.root.remove();
      deps.closed();
    });
    document.body.append(this.root);
    this.root.showModal();
    this.start();
  }

  close(): void {
    this.root.close();
  }

  private start(): void {
    this.others.replaceChildren(...POPULAR.map((name) => this.chip(name, () => void this.ask(name))));
    this.stage.replaceChildren(h("p", { className: "uy-line" }, t("Bir oyun seçin ya da adını yazın. Bilgisayarınızın parçalarına kendim bakarım.")));
    this.input.focus();
  }
  private chip = (name: string, onclick: () => void, on = false) => h("button", { type: "button", className: "ghost", "aria-pressed": String(on), onclick }, name);

  /** `aloud`: sesle soruldu, sonuç da söylensin. */
  async ask(query: string, aloud = false): Promise<void> {
    if (!query.trim()) return;
    this.input.value = query;
    const turn = ++this.turn;
    this.wait();
    try {
      const hits = await findGames(query, this.deps.get);
      if (turn !== this.turn) return;
      if (!hits.length) return this.fail(t`“${query}” adında bir oyun bulamadım. Tam adını yazmayı deneyin.`, aloud);
      await this.show(hits, 0, turn, aloud);
    } catch (e) {
      if (turn === this.turn) this.fail(t`Gereksinimleri okuyamadım: ${e instanceof Error ? e.message : String(e)}`, aloud);
    }
  }

  private async show(hits: Hit[], at: number, turn: number, aloud: boolean): Promise<void> {
    this.others.replaceChildren(...(hits.length > 1 ? hits.map((x, i) => this.chip(x.name, () => {
      const next = ++this.turn;
      this.wait();
      void this.show(hits, i, next, false).catch((e) => next === this.turn && this.fail(t`Gereksinimleri okuyamadım: ${e instanceof Error ? e.message : String(e)}`, false));
    }, i === at)) : POPULAR.map((name) => this.chip(name, () => void this.ask(name), name === hits[0]!.name))));
    const [game, pc] = await Promise.all([readGame(hits[at]!, this.deps.get), this.deps.parts()]);
    if (turn !== this.turn) return;
    if (!game) return this.fail(t`${hits[at]!.name} için yapımcı gereksinim yazmamış.`, aloud);
    const fit = compare(game, pc);
    this.draw(fit);
    if (aloud) this.deps.say(sayFit(fit));
  }

  private wait(): void {
    this.stage.replaceChildren(h("p", { className: "uy-line" }, t("Bakıyorum.")));
  }
  private fail(text: string, aloud: boolean): void {
    this.stage.replaceChildren(h("p", { className: "uy-line" }, text));
    if (aloud) this.deps.say(text);
  }

  private draw(fit: Fit): void {
    const { game, level, gauges, frames } = fit;
    const weak = gauges.filter((g) => g.level === "low" || g.level === "ok");
    this.stage.replaceChildren(
      h("div", { className: "uy-verdict", "data-level": level }, h("p", {}, game.name), h("strong", {}, VERDICT[level]())),
      h("div", { className: "uy-gauges" }, ...gauges.map((g, i) => this.gauge(g, i))),
      h("div", { className: "uy-more" },
        frames ? h("section", {}, h("h3", {}, t("Tahmini kare hızı")),
          h("dl", {}, ...(["1080p", "1440p", "4K"] as const).map((name, i) => h("div", {}, h("dt", {}, name), h("dd", {}, `~${frames[i]!}`)))),
          h("small", {}, t("Saniyedeki kare, önerilen ayarlarda. Kaba tahmindir; düşük ayarda artar."))) : null,
        weak.length ? h("section", {}, h("h3", {}, t("Rahat oynamak için")),
          h("ul", {}, ...weak.map((g) => h("li", {}, h("b", {}, PART[g.part]()), h("span", {}, g.best || g.min))))) : null),
      h("small", { className: "uy-from" }, t`Gereksinimler: ${game.from}. Parçaların gücü yaklaşık karşılaştırılır.`));
  }

  private gauge(g: Gauge, i: number): HTMLElement {
    const share = g.share === null ? 0 : place(g.share);
    const dial = svg("svg", { viewBox: "0 0 200 176", "aria-hidden": "true" },
      svg("path", { class: "track", d: ARC, pathLength: "1" }),
      ...(g.share === null ? [] : [svg("path", { class: "fill", d: ARC, pathLength: "1", style: `--share: ${share.toFixed(4)}` })]),
      // Çentikler: kısa olan en az istenen, uzun olan önerilen
      ...(g.floor !== null && g.best && g.floor < 0.98 ? [svg("path", { class: "tick", d: `M${point(place(g.floor), 72)}L${point(place(g.floor), 60)}` })] : []),
      ...(g.share === null ? [] : [svg("path", { class: "tick full", d: `M${point(FULL, 72)}L${point(FULL, 54)}` })]));
    const percent = g.share === null ? "–" : `%${Math.min(999, Math.round(g.share * 100))}`;
    return h("section", { className: "uy-gauge", "data-level": g.level, style: `--i: ${i}` },
      h("div", { className: "uy-dial" }, dial as unknown as Node, h("div", {}, h("b", {}, percent), h("span", {}, icon(GLYPH[g.level]), WORD[g.level]()))),
      h("h3", {}, PART[g.part]()), h("p", { className: "mine" }, g.mine || t("Okunamadı")),
      h("dl", {}, h("dt", {}, t("En az")), h("dd", {}, g.min || "–"), h("dt", {}, t("Önerilen¦oyun")), h("dd", {}, g.best || "–")));
  }
}
