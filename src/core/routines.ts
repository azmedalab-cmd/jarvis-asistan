import type { ActionResult, DeviceAction, Lang, Routine, Step } from "./types";
import { DEVICE_ACTIONS, SCREEN_ACTIONS, STEP_ACTIONS, type DeviceStep } from "./types";
import { toSite } from "./actions";
import { isBrowser } from "./apps";
import { cleanColor } from "./mode-color";
import { distance, words } from "./text";
import { t } from "../i18n";

/**
 * Komutun çevresinde söylenebilecek "etkinleştir" anlamlı kelimeler. Bunların dışında bir kelime
 * varsa ("oyun modunu KAPAT", "oyun modu NEDİR") cümle yerel olarak çalıştırılmaz, Claude'a gider.
 */
const ACTIVATE = new Set(
  (
    "etkinlestir aktiflestir aktif et ac acar baslat baslatir calistir calistirir gec gecelim gecer gir uygula yap " +
    "misin musun lutfen hadi haydi simdi su bana hemen icin " +
    "aktiviere aktivieren starte starten an ein mach mache schalte bitte jetzt den die das " +
    "activate start enable run turn on launch please now the my"
  ).split(" "),
);

/** Ses tanıma uzun kelimede bir harf şaşabiliyor: "etkindeştir". */
const LONG_ACTIVATE = [...ACTIVATE].filter((w) => w.length >= 8);
export const isActivation = (w: string): boolean => ACTIVATE.has(w) || (w.length >= 8 && LONG_ACTIVATE.some((a) => distance(w, a) <= 1));

function sameWord(heard: string, expected: string): boolean {
  const h = heard.split("'")[0]!;
  if (h === expected) return true;
  // Türkçe ekler: "modu" → "modunu", "muzik" → "muzigi"
  if (expected.length >= 3 && h.startsWith(expected) && h.length - expected.length <= 4) return true;
  return expected.length >= 5 && distance(h, expected) <= 1;
}

function phraseMatches(spoken: string[], phrase: string[]): boolean {
  if (!phrase.length || spoken.length < phrase.length) return false;
  for (let i = 0; i + phrase.length <= spoken.length; i++) {
    if (!phrase.every((p, j) => sameWord(spoken[i + j]!, p))) continue;
    const rest = [...spoken.slice(0, i), ...spoken.slice(i + phrase.length)];
    return rest.every(isActivation);
  }
  return false;
}

/** Söylenen cümle tek başına bir komutsa onu döndürür (en uzun ifade kazanır). */
export function matchRoutine(text: string, routines: Routine[]): Routine | undefined {
  const spoken = words(text);
  let best: Routine | undefined;
  let bestLength = 0;
  for (const routine of routines) {
    for (const phrase of [routine.name, ...routine.phrases]) {
      const p = words(phrase);
      if (p.length > bestLength && phraseMatches(spoken, p)) {
        best = routine;
        bestLength = p.length;
      }
    }
  }
  return best ?? matchJoined(spoken, routines);
}

/** Kulağa yakın gelen ünsüzler: "terz" ile "ders" aynı sayılır. */
const blur = (s: string) => s.replace(/t/g, "d").replace(/z/g, "s").replace(/p/g, "b").replace(/[kq]/g, "g").replace(/j/g, "c").replace(/w/g, "v");

/** Kelime sınırı ya da tek harf yanlış duyulmuş olabilir: "der smogunu başlat" → "Ders modu". */
function matchJoined(spoken: string[], routines: Routine[]): Routine | undefined {
  const heard = blur(spoken.filter((w) => !isActivation(w)).join("").replace(/'/g, ""));
  const hits = routines.filter((r) =>
    [r.name, ...r.phrases].some((phrase) => {
      const p = blur(words(phrase).join(""));
      return p.length >= 8 && ["", "nu", "yu", "na", "ya"].some((suffix) => distance(heard, p + suffix) <= 1);
    }),
  );
  return hits.length === 1 ? hits[0] : undefined;
}

/**
 * Ses tanımaya verilen ipucu. Mod adları bilerek yok: denemede model, listede olmayan
 * "film modunu" listedeki "oyun modunu" diye duyup yanlış modu çalıştırdı.
 * Ad bitmiş bir cümlede geçer. İpucu "… Velmor," diye bitince Whisper adı çoktan yazdığını sanıp sözün başındaki adı atlıyordu:
 * "Velmor, wie spät ist es?" → "wie spät ist es?".
 */
export function speechHints(assistantName: string, lang: Lang): string {
  const verbs = {
    tr: "Aç, kapat, başlat, etkinleştir, hatırlat, sesi yap",
    de: "Öffne, schließe, starte, aktiviere, erinnere mich, Lautstärke auf",
    en: "Open, close, start, activate, remind me, set volume to",
  }[lang];
  const open = { tr: "Spotify'ı aç", de: "öffne Spotify", en: "open Spotify" }[lang];
  return `${assistantName}, ${open}. ${verbs}.`;
}

export function findRoutine(name: string, routines: Routine[]): Routine | undefined {
  const key = words(name).join(" ");
  return routines.find((r) => words(r.name).join(" ") === key) ?? matchRoutine(name, routines);
}

export function toAction(step: Step): DeviceAction | null {
  switch (step.action) {
    case "open_app":
      return { type: "open_app", name: step.value, ...(step.url && { url: step.url }), ...(step.screen && { screen: step.screen }) };
    case "close_app":
      return { type: "close_app", name: step.value };
    case "open_url":
      return { type: "open_url", url: step.value, ...(step.screen && { screen: step.screen }) };
    case "volume":
    case "media":
    case "power_plan":
      return { type: step.action, value: step.value };
    case "lock":
      return { type: "system", value: "lock" };
    default:
      if (DEVICE_ACTIONS.includes(step.action as DeviceStep)) return { type: step.action as DeviceStep, value: step.value, ...(step.screen && { screen: step.screen }) };
      return null;
  }
}

export interface RoutineDeps {
  act(action: DeviceAction): Promise<ActionResult>;
  say(text: string): void;
  sleep(ms: number): Promise<void>;
  showMode?(routine: Routine, step?: number, ok?: boolean): void;
}

export const MAX_WAIT_SECONDS = 120;

/** Adımları sırayla çalıştırır; bir adımın başarısız olması diğerlerini durdurmaz. */
export async function runRoutine(routine: Routine, deps: RoutineDeps): Promise<{ done: string[]; failed: string[] }> {
  const done: string[] = [];
  const failed: string[] = [];
  deps.showMode?.(routine);
  for (const [i, step] of routine.steps.entries()) {
    if (step.action === "say") {
      deps.say(step.value);
      done.push(t`söylendi: ${step.value}`);
      deps.showMode?.(routine, i, true);
      continue;
    }
    if (step.action === "wait") {
      const seconds = Number(step.value.replace(",", "."));
      if (Number.isFinite(seconds) && seconds > 0) await deps.sleep(Math.min(seconds, MAX_WAIT_SECONDS) * 1000);
      deps.showMode?.(routine, i, true);
      continue;
    }
    const result = await deps
      .act(toAction(step)!)
      .catch((e: unknown): ActionResult => ({ ok: false, message: e instanceof Error ? e.message : String(e) }));
    (result.ok ? done : failed).push(result.message);
    deps.showMode?.(routine, i, result.ok);
  }
  return { done, failed };
}

/** Yalnızca adımın türüne ait alanları alır ve siteleri tam adrese çevirir. */
function cleanStep({ action, value, screen, url }: Step): Step {
  const site = (text: string): string => {
    const found = toSite(text);
    if (!found) throw new Error(t`Site adresi anlaşılamadı: ${text}. Örneğin youtube.com yazın.`);
    return found;
  };
  const step: Step = { action, value: action === "open_url" ? site(value) : value };
  if (screen?.trim() && SCREEN_ACTIONS.includes(action)) step.screen = screen.trim();
  if (url?.trim() && action === "open_app" && isBrowser(value)) step.url = site(url);
  return step;
}

export function cleanRoutine(input: { name: string; phrases?: string[]; steps: Step[]; color?: string }, id: string): Routine {
  const name = input.name.trim();
  if (!name) throw new Error(t("Komutun bir adı olmalı."));
  const steps = input.steps
    .map((s) => ({ ...s, value: String(s.value ?? "").trim() }))
    .filter((s) => STEP_ACTIONS.includes(s.action) && s.value)
    .map(cleanStep);
  if (!steps.length) throw new Error(t("Komutun en az bir adımı olmalı."));
  const phrases = [...new Set((input.phrases ?? []).map((p) => p.trim()).filter(Boolean))];
  const color = cleanColor(input.color);
  return { id, name, phrases, steps, ...(color && { color }) };
}
