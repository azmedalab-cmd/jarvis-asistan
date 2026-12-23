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

export const sttSize = (store: Store) =>
  ({ "whisper-base": "80-170 MB", "whisper-small": "250-410 MB", browser: "" })[store.state.settings.sttEngine];
