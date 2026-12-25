import type { Assistant } from "./assistant";
import type { Store } from "./core/store";
import { localModel } from "./voice/listener";

const FLAG = "jarvis.voice-downloaded";

/** Daha önce indirilen Velmor sesi açılışta kendiliğinden yüklenir. */
export const voiceDownloaded = () => localStorage.getItem(FLAG) === "1";

export async function loadVoice(assistant: Assistant, onProgress: (ratio: number) => void): Promise<void> {
  await navigator.storage?.persist?.().catch(() => false);
  await assistant.speaker.loadJarvis(onProgress);
  localStorage.setItem(FLAG, "1");
}

export const sttSize = (store: Store) =>
  store.state.settings.sttEngine === "browser" ? "" : { kulak: "45 MB", "whisper-base": "80-170 MB", "whisper-small": "250-410 MB" }[localModel(store.state.settings)];
