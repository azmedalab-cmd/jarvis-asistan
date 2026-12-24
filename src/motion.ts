import "./motion.css";
import { $, h } from "./dom";

/** Bir seferde en çok bu kadar yeni mesaj canlanır; gerisi yerinde belirir. */
const FRESH = 3;
/** Yeni mesaj gelince en çok bu kadar eski mesaj, en çok bu kadar yol (px) kayar. */
const GLIDE = { rows: 12, by: 160 };
/** Cevap en çok bu kadar parçada ve bu kadar sürede (ms) aydınlanır. */
const INK = { pieces: 24, spread: 280 };
/** Yeni cevap, eski mesajlar kayıp yer açana kadar (ms) bekler; `motion.css` içindeki gecikmeyle aynıdır. */
const ROOM = 90;

const calm = matchMedia("(prefers-reduced-motion: reduce)");
let asleep = false;
const still = () => calm.matches || asleep;

/** `motion.css` başındaki süre (ms) ya da eğri. Derleme "220ms" yerine ".22s" yazabilir. */
const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const ms = (name: string) => parseFloat(token(name)) * (token(name).endsWith("ms") ? 1 : 1000);

/** Giriş hareketini başlatır; hareketin kendisi `motion.css` içindedir. Bitince işaret silinir. */
const enter = (el: Element | null | undefined, kind: string) => el?.setAttribute("data-enter", kind);

const watch = (el: Element, options: MutationObserverInit, react: (records: MutationRecord[]) => void) => new MutationObserver(react).observe(el, options);

/** Arayüz animasyonları. Bu dosya Animasyon ajanınındır (bkz. AJANLAR.md); `main.ts` açılışta bir kez çağırır. */
export function setupMotion(): void {
  document.addEventListener("animationend", (e) => {
    if (!e.pseudoElement) (e.target as Element).removeAttribute("data-enter");
  });

  $("orb").parentElement!.prepend(h("div", { className: "aura", "aria-hidden": "true" }, ...["off", "on", "think", "lost"].map((className) => h("i", { className }))));

  // ---- Açılış ve pencerenin geri gelmesi ----

  let settled: ReturnType<typeof setTimeout> | undefined;
  const wake = (how: "boot" | "wake") => {
    clearTimeout(settled);
    document.body.dataset.awake = how;
    settled = setTimeout(() => (document.body.dataset.awake = ""), 1400);
  };
  wake("boot");
  window.jarvis?.onVisible((on) => {
    asleep = !on;
    document.body.classList.toggle("asleep", asleep);
    if (on) wake("wake");
  });

  // Kayıtlı sohbet ve ilk yazılar açılışla birlikte gelir; tek tek canlanmasınlar diye sonra izlenir.
  setTimeout(() => {
    watchTexts();
    watchLog();
    watchMoment();
    watchSettings();
  });

  $("composer").addEventListener("submit", () => {
    if (!still() && $<HTMLTextAreaElement>("text").value.trim()) enter($("composer").querySelector("button .icon"), "launch");
  });
}

/** Durum ve kamera yazısı. Yalnızca sayısı değişen yazı ("%41", "%42") her seferinde oynamaz. */
function watchTexts(): void {
  const plain = (el: Element) => el.textContent!.replace(/\d+/g, "");
  for (const id of ["status", "camera-note"]) {
    const el = $(id);
    let last = plain(el);
    watch(el, { childList: true }, () => {
      const now = plain(el);
      if (now === last) return;
      last = now;
      if (still()) return;
      for (const x of id === "status" ? el.children : [el]) enter(x, "rise");
    });
  }
}

// ---- Sohbet ----

function watchLog(): void {
  const log = $("log");
  let done = new Set<string>();
  const titles = (card: Element) => new Set([...card.querySelectorAll("li.ok h3")].map((x) => x.textContent!));

  watch(log, { childList: true, subtree: true }, (records) => {
    const added = records.flatMap((r) => [...r.addedNodes]).filter((n) => n.isConnected);
    const rows = added.filter((n): n is HTMLElement => n.parentNode === log);
    const card = rows.find((x) => x.matches(".setup"));
    const replaced = records.some((r) => [...r.removedNodes].some((n) => n instanceof Element && n.matches(".setup")));
    const before = done;
    if (card) done = titles(card);
    if (still()) return;

    for (const x of rows.slice(-FRESH)) {
      if (x !== card) enter(x, ["user", "info", "error"].find((who) => x.classList.contains(who)) ?? "assistant");
      else if (!replaced) enter(x, "pop");
      else for (const li of x.querySelectorAll("li.ok")) if (!before.has(li.querySelector("h3")!.textContent!)) enter(li, "ok");
    }
    if (rows.length && !card) makeRoom(log, rows[0]!);
    for (const n of added) {
      if (n instanceof Text && n.parentElement?.matches(".msg.assistant")) light(n, rows.includes(n.parentElement) ? ROOM : 0);
      else if (n instanceof Element && n.matches(".sources")) enter(n, "rise");
    }
  });
}

/** Yeni mesaj sona eklenince eskiler yukarı atlamaz, kayar. Kullanıcı yukarıyı okuyorsa hiçbir şey kaymaz. */
function makeRoom(log: HTMLElement, first: HTMLElement): void {
  if (log.scrollHeight - log.scrollTop - log.clientHeight > 2) return;
  const end = (el: HTMLElement) => el.offsetTop + el.offsetHeight;
  const above = first.previousElementSibling as HTMLElement | null;
  if (!above) return;
  const by = Math.min(GLIDE.by, end(log.lastElementChild as HTMLElement) - end(above));
  const options: KeyframeAnimationOptions = { duration: ms("--grand"), easing: token("--arrive"), composite: "add" };
  const top = log.offsetTop + log.scrollTop;
  for (let el: HTMLElement | null = above, n = 0; el && n < GLIDE.rows && end(el) > top - by; el = el.previousElementSibling as HTMLElement | null, n++) {
    el.animate([{ transform: `translateY(${by}px)` }, { transform: "translateY(0)" }], options);
  }
}

/** Cevabın yeni yazısını parçalara böler; parçalar `from` ms sonra sırayla aydınlanır. */
function light(node: Text, from: number): void {
  const words = node.data.match(/\S+\s*|\s+/g) ?? [];
  const pieces = Math.min(INK.pieces, words.length);
  if (!pieces) return;
  const late = Math.min(18, INK.spread / pieces);
  node.replaceWith(...Array.from({ length: pieces }, (_, i) => {
    const text = words.slice(Math.round((i * words.length) / pieces), Math.round(((i + 1) * words.length) / pieces)).join("");
    return h("span", { className: "ink", style: `--late: ${Math.round(from + i * late)}ms` }, text);
  }));
}

// ---- Mod anı ----

function watchMoment(): void {
  const moment = $("moment");
  /** Işık dalgası reaktörün ortasından çıkar; dar pencerede reaktör yoksa ekranın ortasından. */
  watch(moment, { attributes: true, attributeFilter: ["hidden"] }, () => {
    if (moment.hidden) return;
    const orb = $("orb").getBoundingClientRect();
    const box = moment.getBoundingClientRect();
    const set = (name: string, value: number) => (orb.width ? moment.style.setProperty(name, `${Math.round(value)}px`) : moment.style.removeProperty(name));
    set("--orb-x", orb.left + orb.width / 2 - box.left);
    set("--orb-y", orb.top + orb.height / 2 - box.top);
    set("--orb-size", $("orb").offsetWidth);
  });
  // "Başlıyor" yerine "Hazır" yazılınca; adımların ve başlığın girişi motion.css'te kendiliğinden başlar.
  watch(moment, { childList: true, subtree: true }, (records) => {
    const state = moment.querySelector(".state");
    if (!still() && !records.some((r) => r.target === moment) && records.some((r) => r.target === state)) enter(state, "state");
  });
}

// ---- Ayarlar ----

function watchSettings(): void {
  const dialog = $<HTMLDialogElement>("settings");
  const tabs = $("tabs");
  const panel = $("panel");
  let tab = tabs.querySelector<HTMLElement>("[aria-selected=true]");

  watch(tabs, { attributes: true, attributeFilter: ["aria-selected"], subtree: true }, () => {
    const from = tab;
    const now = tabs.querySelector<HTMLElement>("[aria-selected=true]");
    if (!now || now === from) return;
    tab = now;
    // İçerik, seçilen bölümün geldiği yönden girer.
    const down = !from || !!(from.compareDocumentPosition(now) & Node.DOCUMENT_POSITION_FOLLOWING);
    dialog.style.setProperty("--from", down ? "14px" : "-14px");
    if (from && dialog.open && !still()) glide(from, now);
  });

  let shown = "";
  watch(panel, { childList: true, subtree: true }, (records) => {
    // Mod düzenleme, Modlar bölümünün içinde ayrı bir sayfadır.
    const page = `${panel.getAttribute("aria-label")}${panel.querySelector(".step") ? "+" : ""}`;
    const turned = page !== shown || !dialog.open;
    shown = page;
    if (still()) return;

    if (records.some((r) => r.target === panel)) {
      if (turned) {
        for (const x of panel.children) enter(x, "turn");
        enter($("panel-title"), "turn");
        return;
      }
      // Aynı bölüm yeniden çizildi: yalnızca yeni satır canlanır.
      const had = new Set(records.flatMap((r) => [...r.removedNodes]).flatMap((n) => (n instanceof Element ? [...n.querySelectorAll(".item")].map((x) => x.textContent) : [])));
      for (const x of panel.querySelectorAll(".item")) if (!had.has(x.textContent)) enter(x, "rise");
      return;
    }
    for (const r of records) {
      const at = r.target as Element;
      if (at.matches("[role=alert]") && at.textContent) enter(at, "jolt");
      for (const n of r.addedNodes) if (n instanceof Element && (n.matches(".step") || at.matches(".choices"))) enter(n, "rise");
    }
  });
}

/** Seçili bölümün zeminini eski yerinden yenisine kaydırır. */
function glide(from: HTMLElement, to: HTMLElement): void {
  const a = from.getBoundingClientRect();
  const b = to.getBoundingClientRect();
  if (!a.width || !b.width) return;
  to.animate(
    [{ transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scaleX(${a.width / b.width})` }, { transform: "none" }],
    { pseudoElement: "::before", duration: ms("--grand"), easing: token("--arrive") },
  );
}
