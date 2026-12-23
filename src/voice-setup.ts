import type { Assistant } from "./assistant";
import type { Store } from "./core/store";

const FLAG = "jarvis.voice-downloaded";

/** Daha önce indirilen Jarvis sesi açılışta kendiliğinden yüklenir. */
export const voiceDownloaded = () => localStorage.getItem(FLAG) === "1";

export async function loadVoice(assistant: Assistant, onProgress: (ratio: number) => void): Promise<void> {
  await navigator.storage?.persist?.().catch(() => false);
  await assistant.speaker.loadJarvis(onProgress);
  localStorage.setItem(FLAG, "1");
}

const LISTEN = "jarvis.listening";
export const wasListening = () => localStorage.getItem(LISTEN) === "1";
export const setWasListening = (on: boolean) => localStorage.setItem(LISTEN, on ? "1" : "0");

export const sttSize = (store: Store) =>
  ({ "whisper-base": "80 MB", "whisper-small": "250 MB", browser: "" })[store.state.settings.sttEngine];
