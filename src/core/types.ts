export type Lang = "tr" | "de" | "en";
export type Effort = "low" | "medium" | "high";
export type SttEngine = "whisper-base" | "whisper-small" | "browser";
export type TtsEngine = "jarvis" | "system";

export const STEP_ACTIONS = [
  "open_app",
  "close_app",
  "open_url",
  "volume",
  "media",
  "power_plan",
  "wait",
  "say",
] as const;
export type StepAction = (typeof STEP_ACTIONS)[number];

/** Bir komutun tek adımı. `value` her zaman metindir; anlamı `action`a göre değişir. */
export interface Step {
  action: StepAction;
  value: string;
}

/** Kullanıcının tanımladığı sesli komut, ör. "oyun modu". */
export interface Routine {
  id: string;
  name: string;
  phrases: string[];
  steps: Step[];
}

export interface MemoryItem {
  id: string;
  text: string;
  at: string;
}

export interface Settings {
  assistantName: string;
  userName: string;
  /** Asistanın kullanıcıya nasıl hitap ettiği, ör. "efendim". */
  honorific: string;
  persona: string;
  lang: Lang;
  effort: Effort;
  webSearch: boolean;
  wakeWord: boolean;
  /** Cevaptan sonra uyandırma adı gerekmeden dinlenen süre (saniye). */
  followUpSeconds: number;
  /** Cevaplar sesli okunsun mu; kapalıyken yalnızca yazılır. */
  speakReplies: boolean;
  sttEngine: SttEngine;
  ttsEngine: TtsEngine;
  /** "jarvis" motoru için M1–M5 / F1–F5. */
  voice: string;
  /** "system" motoru için speechSynthesis ses adı. */
  systemVoice: string;
  speechRate: number;
  volume: number;
  jarvisEffect: boolean;
  inputDevice: string;
  outputDevice: string;
}

export interface LogEntry {
  who: "user" | "assistant" | "info" | "error";
  text: string;
  at: string;
}

export interface AppState {
  version: 1;
  onboarded: boolean;
  settings: Settings;
  routines: Routine[];
  memory: MemoryItem[];
  log: LogEntry[];
}

export interface InstalledApp {
  name: string;
  id: string;
}

export type DeviceAction =
  | { type: "open_app"; name: string }
  | { type: "close_app"; name: string }
  | { type: "open_url"; url: string }
  | { type: "volume"; value: string }
  | { type: "media"; value: string }
  | { type: "power_plan"; value: string }
  | { type: "system"; value: "lock" | "sleep" | "shutdown" | "restart" | "cancel_shutdown" }
  | { type: "status" };

export interface ActionResult {
  ok: boolean;
  message: string;
}
