import type { ActionResult, DeviceAction, Routine, Step } from "./types";
import { STEP_ACTIONS } from "./types";
import { distance, words } from "./text";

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
    return rest.every((w) => ACTIVATE.has(w));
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
  return best;
}

export function findRoutine(name: string, routines: Routine[]): Routine | undefined {
  const key = words(name).join(" ");
  return routines.find((r) => words(r.name).join(" ") === key) ?? matchRoutine(name, routines);
}

export function toAction(step: Step): DeviceAction | null {
  switch (step.action) {
    case "open_app":
    case "close_app":
      return { type: step.action, name: step.value };
    case "open_url":
      return { type: "open_url", url: step.value };
    case "volume":
    case "media":
    case "power_plan":
      return { type: step.action, value: step.value };
    default:
      return null;
  }
}

export interface RoutineDeps {
  act(action: DeviceAction): Promise<ActionResult>;
  say(text: string): void;
  sleep(ms: number): Promise<void>;
}

export const MAX_WAIT_SECONDS = 120;

/** Adımları sırayla çalıştırır; bir adımın başarısız olması diğerlerini durdurmaz. */
export async function runRoutine(routine: Routine, deps: RoutineDeps): Promise<{ done: string[]; failed: string[] }> {
  const done: string[] = [];
  const failed: string[] = [];
  for (const step of routine.steps) {
    if (step.action === "say") {
      deps.say(step.value);
      done.push(`söylendi: ${step.value}`);
      continue;
    }
    if (step.action === "wait") {
      const seconds = Number(step.value.replace(",", "."));
      if (Number.isFinite(seconds) && seconds > 0) await deps.sleep(Math.min(seconds, MAX_WAIT_SECONDS) * 1000);
      continue;
    }
    const result = await deps
      .act(toAction(step)!)
      .catch((e: unknown): ActionResult => ({ ok: false, message: e instanceof Error ? e.message : String(e) }));
    (result.ok ? done : failed).push(result.message);
  }
  return { done, failed };
}

export function cleanRoutine(input: { name: string; phrases?: string[]; steps: Step[] }, id: string): Routine {
  const name = input.name.trim();
  if (!name) throw new Error("Komutun bir adı olmalı.");
  const steps = input.steps
    .map((s) => ({ action: s.action, value: String(s.value ?? "").trim() }))
    .filter((s) => STEP_ACTIONS.includes(s.action) && s.value);
  if (!steps.length) throw new Error("Komutun en az bir adımı olmalı.");
  const phrases = [...new Set((input.phrases ?? []).map((p) => p.trim()).filter(Boolean))];
  return { id, name, phrases, steps };
}
