import type { Assistant, Phase } from "./assistant";
import { colorOfMode, MODE_COLORS, openModeLight, rgbOf } from "./core/mode-color";
import type { Store } from "./core/store";
import type { Lang, Routine } from "./core/types";
import { $, h, icon } from "./dom";
import { stepIcon, stepParts } from "./settings";
import { lang, t } from "./i18n";

/** Durum yazısı: ilk cümle büyük, devamı küçük. Sayfanın ışığı da (`--live`) duruma göre değişir. */
export function showStatus(text: string, phase: Phase): void {
  document.body.dataset.phase = phase;
  const el = $("status");
  if (el.dataset.text === text) return;
  el.dataset.text = text;
  const [, head = text, rest = ""] = /^(.+?\.) (.+)$/s.exec(text) ?? [];
  el.replaceChildren(h("strong", {}, head), ...(rest ? [h("span", {}, rest)] : []));
}

/** Selam, günün saatine göre */
function greeting(honorific: string): string {
  const hour = new Date().getHours();
  const hello = hour < 5 ? t("İyi geceler") : hour < 12 ? t("Günaydın") : hour < 18 ? t("İyi günler") : t("İyi akşamlar");
  return `${[hello, honorific].filter(Boolean).join(", ")}.`;
}

/** Bundan uzun söz (harf) ana ekranda küçük yazılır. */
const LONG = 90;
/** Cevaptan bu kadar (ms) sonra gelen sorun, cevabı silmez; altına yazılır. */
const FRESH_MS = 8000;
/** Bu kadar (ms) arayla gelen iki söz yan yana yazılır; sonra gelen, öncekinin yerine geçer. */
const TOGETHER_MS = 1000;

/** Gözün altındaki söz: Velmor'un son cevabı, henüz yoksa selamı. Sığmayan cevabın tamamı Sohbet'tedir. */
export function setupSaid(store: Store, openTalk: () => void): { heard(text: string): void; write(text: string, bad?: boolean): void; next(): void; add(text: string): void } {
  const [box, heard, line, more] = [$("said"), $("heard"), $("said-text"), $("said-more")];
  const note = $("said-note");
  let empty = true;
  let answered = -Infinity;
  /** Uzun söz küçük yazılır; ona da sığmayanın tamamı Sohbet'te okunur. */
  const fit = () => {
    line.dataset.size = line.textContent!.length > LONG ? "small" : "";
    // Birkaç satırlık liste ortalanmaz, soldan hizalanır.
    line.toggleAttribute("data-list", line.textContent!.trim().includes("\n"));
    more.hidden = line.scrollHeight <= line.clientHeight + 2;
  };
  const greet = () => {
    if (empty) line.textContent = `${greeting(store.state.settings.honorific)} ${t("Sizin için ne yapabilirim?")}`;
  };
  const write = (text: string, bad = false) => {
    const keep = bad && performance.now() - answered < FRESH_MS;
    note.textContent = keep ? text : "";
    if (keep) return;
    empty = false;
    answered = -Infinity;
    box.dataset.bad = String(bad);
    line.textContent = text;
    fit();
  };
  more.addEventListener("click", openTalk);
  new ResizeObserver(fit).observe(line);
  store.onChange(greet);
  greet();
  return {
    write,
    heard(text) {
      heard.textContent = `“${text}”`;
      write("");
    },
    /** Yeni bir söz başlıyor. */
    next() {
      if (performance.now() - answered < TOGETHER_MS) line.append(" ");
      else write("");
    },
    add(text) {
      line.append(text);
      answered = performance.now();
      fit();
    },
  };
}

const ASKS: Record<Lang, (place: boolean) => string[]> = {
  tr: (place) => [place ? "Yarın hava nasıl?" : "Saat kaç?", "Günün haberleri", "10 dakikalık sayaç kur", "Neler yapabilirsin?"],
  de: (place) => [place ? "Wie wird das Wetter morgen?" : "Wie spät ist es?", "Was kannst du?"],
  en: (place) => [place ? "What is the weather tomorrow?" : "What time is it?", "What can you do?"],
};
/** Mod adı, adımları bittikten sonra ekranda bu kadar kalır (ms). */
const STAY = { start: 3200, end: 3200 };

export interface Look {
  /** Mod başlarken yalnızca `routine` ile, sonra biten her adım için `step` ile çağrılır. */
  mode(routine: Routine, step?: number, ok?: boolean): void;
}

/** Boş sohbet ekranı, açık mod etiketi ve mod anı */
export function setupLook(store: Store, assistant: Assistant): Look {
  const send = (text: string) => {
    assistant.speaker.unlock();
    void assistant.submit(text);
  };

  // ---- Boş sohbet ----

  const welcome = $("welcome");
  let drawn = "";
  function drawWelcome(): void {
    const { routines, place, settings } = store.state;
    const hello = greeting(settings.honorific);
    const modes = routines.slice(0, 6);
    const key = JSON.stringify([hello, modes, !!place, settings.lang]);
    if (key === drawn) return;
    drawn = key;
    welcome.replaceChildren(
      h("div", {}, h("h2", {}, hello), h("p", {}, t("Sizin için ne yapabilirim?"))),
      ...(modes.length ? [h("div", {}, h("h3", {}, t("Modlarınız")), h("div", { className: "modes" }, ...modes.map((r) =>
        h("button", { type: "button", "aria-label": t`${r.name}, başlat`, onclick: () => send(r.name) },
          h("span", { className: "name", style: `--c: ${rgbOf(MODE_COLORS[colorOfMode(r)])}` }, r.name),
          h("span", { className: "icons" }, ...[...new Set(r.steps.map((s) => stepIcon(s.action)))].slice(0, 3).map(icon))))))] : []),
      h("div", {}, h("h3", {}, t("Deneyin")), h("div", { className: "asks" }, ...ASKS[settings.lang](!!place).map((text) =>
        h("button", { type: "button", onclick: () => send(text) }, text)))),
    );
  }

  // ---- Yazı kutusundaki mikrofon: kutu boşken Gönder'in yerinde durur, asıl düğmeyle aynı işi yapar ----

  const [mic, listen] = [$("mic"), $("listen")];
  const mirror = () => {
    listen.setAttribute("aria-pressed", mic.getAttribute("aria-pressed")!);
    listen.setAttribute("aria-label", mic.textContent!);
    listen.title = mic.textContent!;
  };
  new MutationObserver(mirror).observe(mic, { attributes: true, attributeFilter: ["aria-pressed"], childList: true });
  mirror();
  listen.addEventListener("click", () => mic.click());

  // ---- Mod anı ----

  const moment = $("moment");
  let rows: HTMLElement[] = [];
  let hide: ReturnType<typeof setTimeout> | undefined;
  const close = () => {
    clearTimeout(hide);
    moment.hidden = true;
  };
  const closeAfter = (ms: number) => {
    clearTimeout(hide);
    hide = setTimeout(close, ms);
  };
  moment.addEventListener("click", close);

  const state = h("p", { className: "state" });
  function open(kind: "start" | "end", name: string, text: string, ...more: HTMLElement[]): void {
    moment.dataset.state = kind;
    state.textContent = text;
    moment.replaceChildren(h("div", { className: "card" }, h("h2", {}, name), state, ...more));
    moment.hidden = false;
  }

  function mode(routine: Routine, step?: number, ok = true): void {
    if (step === undefined) {
      rows = routine.steps.map((x) => {
        const [what, value] = stepParts(x);
        return h("li", {}, icon(stepIcon(x.action)), h("span", { className: "what" }, x.action === "say" ? `“${value}”` : [what, value].filter(Boolean).join(": ")), h("span", { className: "icon mark" }));
      });
      clearTimeout(hide);
      open("start", routine.name, t("Başlıyor"), h("ol", {}, ...rows));
    } else {
      const row = rows[step];
      if (!row) return;
      row.dataset.state = ok ? "ok" : "bad";
      row.lastElementChild!.setAttribute("style", `--icon: var(--i-${ok ? "check" : "alert"})`);
    }
    const next = rows[step === undefined ? 0 : step + 1];
    if (next) {
      next.dataset.state = "now";
      next.scrollIntoView({ block: "nearest" });
      return;
    }
    const failed = rows.filter((r) => r.dataset.state === "bad").length;
    state.textContent = failed ? t`Hazır, ${failed} adım yapılamadı` : t("Hazır");
    closeAfter(STAY.start);
  }

  // ---- Açık mod ----

  const chip = $("mode-chip");
  let names = "";
  let shown = lang();
  function drawChip(): void {
    const now = store.state.active?.names.join(", ") ?? "";
    const light = openModeLight(store.state);
    if (light) chip.style.setProperty("--c", rgbOf(light));
    if (now === names && shown === lang()) return;
    shown = lang();
    if (!now && names) {
      open("end", names, t("Bitti"));
      closeAfter(STAY.end);
    }
    names = now;
    chip.hidden = !now;
    chip.setAttribute("aria-label", t`${now} açık. Bitir`);
    chip.replaceChildren(h("span", { className: "name" }, now), h("span", { className: "end" }, t("Bitir")));
  }
  chip.addEventListener("click", () => send(t("Modu bitir")));

  const draw = () => {
    drawWelcome();
    drawChip();
  };
  store.onChange(draw);
  draw();
  return { mode };
}
