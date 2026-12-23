/** Konuşma olasılıklarını (32 ms'lik parçalar) cümle parçalarına çevirir. */
export const SAMPLE_RATE = 16_000;
export const CHUNK = 512;

const START = 0.4;
const KEEP = 0.2;
const SILENCE_CHUNKS = 22; // ~700 ms sessizlik cümleyi bitirir
const PRE_ROLL = 12; // ilk hece kesilmesin diye ~380 ms geriden al
const MIN_SPEECH = 7; // ~225 ms'den kısa sesler (tık, öksürük) atılır
const MAX_CHUNKS = 780; // ~25 s; Whisper'ın sınırı 30 s

export class Segmenter {
  private chunks: Float32Array[] = [];
  private speaking = false;
  private silence = 0;
  private voiced = 0;

  constructor(private onStart: () => void = () => {}) {}

  reset(): void {
    this.chunks = [];
    this.speaking = false;
    this.silence = 0;
    this.voiced = 0;
  }

  /** Cümle bittiyse sesin tamamını döndürür. */
  push(chunk: Float32Array, probability: number): Float32Array | null {
    this.chunks.push(chunk);
    if (!this.speaking) {
      if (probability < START) {
        if (this.chunks.length > PRE_ROLL) this.chunks.shift();
        return null;
      }
      this.speaking = true;
      this.onStart();
    }
    if (probability >= KEEP) {
      this.silence = 0;
      this.voiced++;
    } else {
      this.silence++;
    }
    if (this.silence < SILENCE_CHUNKS && this.chunks.length < MAX_CHUNKS) return null;

    const enough = this.voiced >= MIN_SPEECH;
    const chunks = this.chunks;
    this.reset();
    return enough ? concat(chunks) : null;
  }
}

export function concat(chunks: Float32Array[]): Float32Array {
  const out = new Float32Array(chunks.reduce((n, c) => n + c.length, 0));
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}
