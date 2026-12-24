/// <reference lib="webworker" />
import { wav } from "./pcm";
import { TONES, TONE_RATE, render, type Tone } from "./tones";

/** Arayüz seslerini arka planda bir kez hesaplar ve kapanır. Açılışın sesi hemen gerektiği için önce o gelir. */
export type ToneOut = { tone: Tone; sound: Blob };

for (const tone of ["boot", ...TONES.filter((t) => t !== "boot")] as Tone[]) {
  self.postMessage({ tone, sound: wav(render(tone), TONE_RATE) } satisfies ToneOut);
}
self.close();
