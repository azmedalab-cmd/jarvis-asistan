/** Konuşma olasılıklarını (32 ms'lik parçalar) cümle parçalarına çevirir. */
export const SAMPLE_RATE = 16_000;
export const CHUNK = 512;

/** Konuşma algılama modeli her parçayı öncekinin son 4 ms'siyle birlikte bekler; verilmezse kısık ve kısa sözleri kaçırır. */
const CONTEXT = 64;

/** Modele verilecek girdi: önceki parçanın sonu + bu parça */
export class VadInput {
  private tail = new Float32Array(CONTEXT);

  reset(): void {
    this.tail = new Float32Array(CONTEXT);
  }

  next(chunk: Float32Array): Float32Array {
    const input = new Float32Array(CONTEXT + chunk.length);
    input.set(this.tail);
    input.set(chunk, CONTEXT);
    this.tail = chunk.slice(-CONTEXT);
    return input;
  }
}

const START = 0.4;
const KEEP = 0.2;
/** Bu kadar sessizlikten sonra cümle bitmiş mi diye bakılabilir (~450 ms). */
export const FIRST_LOOK = 14;
/** Sessizlik sınırları: belli değilse ~1,1 sn, cümlenin devamı bekleniyorsa ~1,8 sn */
export const SILENCE = { unsure: 34, more: 56 };
const PRE_ROLL = 12; // ilk hece kesilmesin diye ~380 ms geriden al
const MIN_SPEECH = 5; // ~160 ms'den kısa sesler atılır; hızlı söylenen "Nasılsın?" ancak bu kadar sürüyor
const MAX_CHUNKS = 780; // ~25 s; Whisper'ın sınırı 30 s

export class Segmenter {
  private chunks: Float32Array[] = [];
  private speaking = false;
  private silence = 0;
  private voiced = 0;
  private limit = SILENCE.unsure;

  constructor(private onStart: () => void = () => {}) {}

  reset(): void {
    this.chunks = [];
    this.speaking = false;
    this.silence = 0;
    this.voiced = 0;
    this.limit = SILENCE.unsure;
  }

  /** Konuşma az önce durduysa o ana dek toplanan ses; durağın başına bir kez verilir. */
  atPause(): Float32Array | null {
    return this.speaking && this.silence === FIRST_LOOK && this.voiced >= MIN_SPEECH ? concat(this.chunks) : null;
  }

  /** Cümle bitmemiş görünüyorsa daha uzun bekler. */
  wait(limit: number): void {
    this.limit = limit;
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
      this.limit = SILENCE.unsure;
      this.voiced++;
    } else {
      this.silence++;
    }
    if (this.silence < this.limit && this.chunks.length < MAX_CHUNKS) return null;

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
