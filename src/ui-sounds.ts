import type { Assistant, Phase } from "./assistant";
import type { Store } from "./core/store";
import { $ } from "./dom";
import { fadeOut } from "./voice/speaker";
import { LADDER, TONES, type Tone } from "./voice/tones";
import type { ToneOut } from "./voice/tones.worker";
import workerUrl from "./voice/tones.worker?worker&url";
import { t } from "./i18n";

/** Bundan kısa süren düşünme duyurulmaz; ücretsiz komutlar anında cevaplanır. */
const THINK_MS = 450;
/** Art arda gelen adım ve kaydırıcı sesleri arasındaki en kısa süre (ms) */
const GAP_MS = 75;
/** Bundan kısa tutuş (boş tıklama, elin titremesi) bırakma sesi çıkarmaz (ms). */
const HELD_MS = 160;
/** Açılış sesi en çok bu kadar (sn) geç başlayabilir; daha da gecikirse hiç çalmaz. */
const LATE = 0.7;
/** Cevaptan sonra yeniden dinlemeye geçince ses daha kısıktır; her cevapta duyulur. */
const AGAIN = 0.45;

const early: ToneOut[] = [];
let take = (tone: ToneOut): void => void early.push(tone);

/**
 * Sesler bir kez hesaplanıp saklanır: açılışta işlemci zaten doludur, hesap iki saniye sürüp açılış animasyonunu kaçırıyordu.
 * İşçinin adı içeriğiyle birlikte değişir; tarifler değişince sesler yeniden hesaplanır.
 */
async function loadTones(): Promise<void> {
  // Geliştirirken saklanmaz: orada işçinin adı değişmez, eski sesler çalardı.
  const store = import.meta.env.DEV ? undefined : await caches.open("jarvis-tones").catch(() => undefined);
  const key = (tone: string) => `https://jarvis.invalid/${workerUrl.split("/").at(-1)}/${tone}`;
  const saved = (await Promise.all(TONES.map(async (tone) => ({ tone, sound: await (await store?.match(key(tone)))?.blob() })))).filter((x): x is ToneOut => !!x.sound);
  saved.forEach((x) => take(x));
  if (saved.length === TONES.length) return;
  for (const old of (await store?.keys()) ?? []) await store!.delete(old);
  new Worker(workerUrl, { type: "module" }).onmessage = ({ data }: MessageEvent<ToneOut>) => {
    take(data);
    void store?.put(key(data.tone), new Response(data.sound)).catch(() => {});
  };
}
// Uygulama açılırken hemen başlar, arayüzün kurulmasını beklemez.
void loadTones();

export interface UiSounds {
  /** Sayaç çaldı; arayüz sesleri kapalıyken de duyulur. */
  alarm(): void;
  atolye: AtolyeSound;
  spor: SporSound;
}

/** Atölye'de olan şey. `fine`: modelin tamamı değil, tek parçası; sesi daha incedir. */
export type AtolyeSound = (what: "in" | "grab" | "drop" | "clear", fine?: boolean) => void;

/** Sporda olan şey. `at`: setin neresinde (0-1); tekrar sesi set boyunca yükselir. */
export type SporSound = (what: "ready" | "rep" | "half" | "tick" | "set" | "done", at?: number) => void;
const SPOR: Record<Parameters<SporSound>[0], Tone> = { ready: "sporReady", rep: "sporRep", half: "sporHalf", tick: "sporTick", set: "sporSet", done: "sporDone" };

/**
 * Düğme ve arayüz sesleri. Bu dosya Ses ajanınındır (bkz. AJANLAR.md); `main.ts` açılışta bir kez çağırır.
 * Sesler ekrandaki değişimi izler, tıpkı `motion.ts` gibi: animasyon ne zaman başlarsa ses de o zaman başlar.
 * Velmor konuşurken ve kullanıcıyı dinlerken arayüz sessizdir.
 */
export function setupUiSounds(store: Store, assistant: Assistant): UiSounds {
  const { speaker } = assistant;
  const players = new Map<Tone, HTMLAudioElement>();
  const phase = () => document.body.dataset.phase as Phase | undefined;
  const opened = performance.now();
  let hidden = false;

  take = ({ tone, sound }) => {
    const el = speaker.output.element();
    el.src = URL.createObjectURL(sound);
    // Hız değişince perde de değişsin: adımlar aynı sesle yükselir.
    el.preservesPitch = false;
    el.dataset.tone = tone;
    players.set(tone, el);
    // Açılış sesi hazır olana dek animasyon ilerlemiştir; ses de oradan başlar.
    const late = (performance.now() - opened) / 1000;
    if (tone === "boot" && document.hasFocus() && late < LATE) play("boot", { from: late });
  };
  early.splice(0).forEach(take);

  function start(tone: Tone, volume: number, rate = 1, from = 0): void {
    const el = players.get(tone);
    if (!el) return;
    el.volume = volume;
    el.playbackRate = rate;
    el.currentTime = from;
    // Telefon, ekrana dokunulmadan ses çalmaz; o ses atlanır.
    void el.play().catch(() => {});
  }

  function play(tone: Tone, { gain = 1, rate = 1, from = 0, listening = false, busy = phase() === "hearing" } = {}): void {
    const { uiSounds, uiVolume } = store.state.settings;
    if (!uiSounds || !uiVolume || hidden || speaker.audible) return;
    if (busy && !listening) return;
    start(tone, uiVolume * gain, rate, from);
  }

  speaker.onVoice = () => {
    for (const el of players.values()) if (!el.paused) fadeOut(el);
  };

  // ---- Düğmeler ----

  /** Kendi sesi olan düğmeler: reaktör, ayar bölümleri ve gönderme */
  const press = (target: EventTarget | null) => {
    const button = target instanceof Element ? target.closest<HTMLButtonElement>("button") : null;
    if (!button || button.disabled || button.matches("[role=tab], #composer button")) return;
    if (button.id !== "orb") play("press", { rate: 0.97 + Math.random() * 0.06 });
    else if (phase() !== "hearing") play("orb");
  };
  // Ses, basma hareketiyle birlikte gelir; klavyeyle basılınca yalnızca `click` olur.
  document.addEventListener("pointerdown", (e) => e.button === 0 && press(e.target), true);
  document.addEventListener("click", (e) => e.isTrusted && e.detail === 0 && press(e.target), true);

  let lastNotch = 0;
  document.addEventListener("input", (e) => {
    const input = e.target as HTMLInputElement;
    if (input.type !== "range" || performance.now() - lastNotch < GAP_MS) return;
    lastNotch = performance.now();
    play("notch", { rate: 0.8 + 0.5 * ((input.valueAsNumber - Number(input.min)) / (Number(input.max) - Number(input.min))) });
  });
  document.addEventListener("change", (e) => {
    const input = e.target as HTMLInputElement;
    if (input.type === "checkbox") play(input.checked ? "on" : "off");
  });
  $("composer").addEventListener("submit", () => $<HTMLTextAreaElement>("text").value.trim() && play("send"), true);

  // ---- Ekrandaki değişimler ----

  const watch = (el: Element, options: MutationObserverInit, react: (records: MutationRecord[]) => void) => new MutationObserver(react).observe(el, options);
  const attribute = (el: Element, name: string, react: (el: HTMLElement, before: string | null) => void, subtree = false) =>
    watch(el, { attributes: true, attributeFilter: [name], attributeOldValue: true, subtree }, (records) => {
      for (const r of records) if ((r.target as Element).getAttribute(name) !== r.oldValue) react(r.target as HTMLElement, r.oldValue);
    });

  function watchScreen(): void {
    for (const box of document.querySelectorAll(".stage-actions, .bar-actions")) attribute(box, "aria-pressed", (el) => play(el.getAttribute("aria-pressed") === "true" ? "on" : "off"), true);

    let thinking: ReturnType<typeof setTimeout> | undefined;
    let spokeAt = -Infinity;
    attribute(document.body, "data-phase", (_, before) => {
      clearTimeout(thinking);
      if (before === "speaking") spokeAt = performance.now();
      if (phase() === "thinking") thinking = setTimeout(() => play("think"), THINK_MS);
      if (phase() === "hearing") play("listen", { listening: true, gain: performance.now() - spokeAt < 1000 ? AGAIN : 1 });
    });

    watch($("log"), { childList: true }, (records) => {
      const added = records.flatMap((r) => [...r.addedNodes]).filter((n) => n instanceof Element);
      const { speakReplies, volume } = store.state.settings;
      if (added.some((n) => n.matches(".msg.error"))) play("error");
      else if (added.some((n) => n.matches(".msg.assistant")) && !(speakReplies && volume)) play("reply");
    });

    for (const id of ["settings", "confirm"]) {
      attribute($(id), "open", (el) => play(!el.hasAttribute("open") ? "close" : id === "confirm" ? "ask" : "open"));
    }
    const tabs = $("tabs");
    let tab = [...tabs.children].findIndex((x) => x.getAttribute("aria-selected") === "true");
    attribute(tabs, "aria-selected", (el) => {
      const now = [...tabs.children].indexOf(el);
      if (el.getAttribute("aria-selected") !== "true" || now === tab) return;
      // Aşağıdaki bölüme inerken alçalır, yukarı çıkarken yükselir; içerik de o yönden girer.
      if ($<HTMLDialogElement>("settings").open) play("tab", { rate: now > tab ? 0.92 : 1.09 });
      tab = now;
    }, true);

    watchModes();
  }

  function watchModes(): void {
    const moment = $("moment");
    let steps = 0;
    let nextStep = 0;
    /** Sırasını bekleyen adım sesleri; yeni bir mod başlayınca ya da mod bitince çalmazlar. */
    const waiting = new Set<ReturnType<typeof setTimeout>>();
    const after = (ms: number, react: () => void) => {
      const timer = setTimeout(() => (waiting.delete(timer), react()), Math.max(0, ms));
      waiting.add(timer);
    };
    watch(moment, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-state"] }, (records) => {
      // Mod her başlayıp bittiğinde içerik baştan yazılır; ekran önceki moddan açık kalmış olsa bile.
      if (records.some((r) => r.type === "childList" && r.target === moment)) {
        waiting.forEach(clearTimeout);
        waiting.clear();
        steps = 0;
        nextStep = performance.now() + 200;
        play(moment.dataset.state === "end" ? "modeEnd" : "modeStart");
      }
      for (const row of new Set(records.filter((r) => r.type === "attributes").map((r) => r.target as HTMLElement))) {
        const { state } = row.dataset;
        if (!row.matches("li") || (state !== "ok" && state !== "bad")) continue;
        const rate = state === "ok" ? LADDER[Math.min(steps++, LADDER.length - 1)]! : 1;
        const at = Math.max(performance.now(), nextStep);
        nextStep = at + GAP_MS;
        after(at - performance.now(), () => play(state === "ok" ? "step" : "stepBad", { rate }));
      }
      const title = moment.querySelector(".state");
      if (records.some((r) => r.type === "childList" && r.target === title) && moment.dataset.state === "start" && title?.textContent !== t("Başlıyor")) {
        after(nextStep - performance.now(), () => play("modeReady"));
      }
    });
  }

  // Kayıtlı sohbet yüklenirken ses çıkmasın; `motion.ts` de aynı anda izlemeye başlar.
  setTimeout(watchScreen);

  // ---- Açılış ve pencerenin geri gelmesi ----

  let woken = performance.now();
  window.jarvis?.onVisible((on) => {
    const back = hidden && on;
    hidden = !on;
    if (back && performance.now() - woken > 1500) play("wake");
    woken = performance.now();
  });

  // ---- Atölye ----

  let grabbedAt = -Infinity;
  let droppedAt = -Infinity;
  const atolye: AtolyeSound = (what, fine = false) => {
    const now = performance.now();
    if (what === "grab") {
      // El bir an açılıp yeniden kapandıysa aynı tutuş sürüyordur.
      if (now - droppedAt < HELD_MS) return;
      grabbedAt = now;
      play("holoGrab", { rate: fine ? 1.33 : 1 });
    } else if (what === "drop") {
      droppedAt = now;
      if (now - grabbedAt >= HELD_MS) play("holoDrop", { rate: fine ? 1.33 : 1 });
    } else if (what === "in") play("holoIn");
    else {
      // Sıfırlarken eldeki model de bırakılır; yalnızca sıfırlama duyulsun.
      players.get("holoDrop")?.pause();
      play("holoClear");
    }
  };

  // Cevaptan sonraki dinleme süresinde de çalar, yoksa her düzeltmeden sonra sayılan tekrarlar duyulmazdı; söz sürerken susar.
  const spor: SporSound = (what, at = 0) => play(SPOR[what], { busy: assistant.userTalking, rate: what === "rep" ? LADDER[Math.round(Math.max(0, Math.min(1, at)) * 5)]! : 1 });

  return {
    atolye,
    spor,
    alarm: () => start("alarm", Math.max(0.5, store.state.settings.volume)),
  };
}
