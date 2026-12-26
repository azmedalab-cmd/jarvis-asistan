/** Ham sesle (PCM) yapılan işler. Tarayıcıya bağlı değildir; işçide de testte de çalışır. */

const FRAME = 0.01;
/** Velmor'un cümlelerinin ortak düzeyi (konuşulan yerlerin ortalaması) ve tepe sınırı */
const LOUDNESS = 0.11;
const PEAK = 0.89;

function frameLevels(pcm: Float32Array, size: number): Float32Array {
  const out = new Float32Array(Math.ceil(pcm.length / size));
  for (let f = 0; f < out.length; f++) {
    const end = Math.min(pcm.length, (f + 1) * size);
    let sum = 0;
    for (let i = f * size; i < end; i++) sum += pcm[i]! * pcm[i]!;
    out[f] = Math.sqrt(sum / (end - f * size));
  }
  return out;
}

/** Konuşulan yerlerin ortalama düzeyi; aradaki sessizlikler sayılmaz. */
function voicedMean(levels: Float32Array): number {
  const loudest = levels.reduce((a, b) => Math.max(a, b), 0);
  const voiced = levels.filter((x) => x > loudest * 0.15);
  return voiced.length ? Math.sqrt(voiced.reduce((a, b) => a + b * b, 0) / voiced.length) : 0;
}

export const loudness = (pcm: Float32Array, rate: number): number => voicedMean(frameLevels(pcm, Math.round(rate * FRAME)));

/** Bütün kanalları aynı oranda yükseltir ya da kısar; tepeler sınırı aşmaz. */
export function scale(channels: Float32Array[], gain: number): void {
  let peak = 1e-6;
  for (const pcm of channels) for (const x of pcm) peak = Math.max(peak, Math.abs(x));
  const g = Math.min(gain, PEAK / peak);
  for (const pcm of channels) for (let i = 0; i < pcm.length; i++) pcm[i]! *= g;
}

/**
 * Üretilen cümleyi çalınmaya hazırlar: baştaki ve sondaki boşluğu atar, bütün cümleleri aynı düzeye getirir,
 * uçlarını yumuşatır. Boşluk cümleden cümleye değiştiği için aralar uzuyor, uçlar da çıtlıyordu.
 */
export function polish(pcm: Float32Array, rate: number): Float32Array {
  const size = Math.round(rate * FRAME);
  const levels = frameLevels(pcm, size);
  const loudest = levels.reduce((a, b) => Math.max(a, b), 0);
  if (loudest < 1e-4) return pcm;
  const heard = (x: number) => x > Math.max(0.0008, loudest * 0.02);
  // Söz başı 20 ms, sondaki "f", "s" gibi sönük sesler için 60 ms pay bırakılır.
  const from = Math.max(0, levels.findIndex(heard) - 2) * size;
  const to = Math.min(pcm.length, (levels.findLastIndex(heard) + 7) * size);

  const mean = voicedMean(levels);
  const out = pcm.slice(from, to);
  const peak = out.reduce((a, b) => Math.max(a, Math.abs(b)), 0);
  const gain = Math.min(PEAK / peak, Math.max(0.4, Math.min(4, LOUDNESS / mean)));
  for (let i = 0; i < out.length; i++) out[i]! *= gain;
  return softEdges(out, rate, 0.005, 0.02);
}

/** Cümlenin içindeki duraklar (en az bu kadar sn) uzar; en çok `REST` sn eklenir. */
const PAUSE = 0.09;
const REST = 0.16;

/** Acele etmeyen konuşma: sözlere dokunmadan yalnızca aralarındaki duraklar yarı yarıya uzatılır. */
export function calm(pcm: Float32Array, rate: number): Float32Array {
  const size = Math.round(rate * FRAME);
  const levels = frameLevels(pcm, size);
  const quiet = levels.reduce((a, b) => Math.max(a, b), 0) * 0.02;
  const parts: Float32Array[] = [];
  let from = 0;
  for (let f = 0; f < levels.length; f++) {
    if (levels[f]! > quiet) continue;
    let to = f;
    while (to < levels.length && levels[to]! <= quiet) to++;
    // Baştaki ve sondaki sessizlik durak değildir.
    if (f > 0 && to < levels.length && (to - f) * FRAME >= PAUSE) {
      const middle = Math.floor((f + to) / 2) * size;
      parts.push(pcm.subarray(from, middle), new Float32Array(Math.round(rate * Math.min(REST, (to - f) * FRAME * 0.5))));
      from = middle;
    }
    f = to;
  }
  parts.push(pcm.subarray(from));
  const out = new Float32Array(parts.reduce((a, p) => a + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** Uçları sıfırdan başlatıp sıfırda bitirir; aksi hâlde çıt sesi duyulur. */
export function softEdges(pcm: Float32Array, rate: number, start: number, end: number): Float32Array {
  const a = Math.min(pcm.length >> 1, Math.round(rate * start));
  const b = Math.min(pcm.length >> 1, Math.round(rate * end));
  const curve = (x: number) => 0.5 - 0.5 * Math.cos(Math.PI * x);
  for (let i = 0; i < a; i++) pcm[i]! *= curve(i / a);
  for (let i = 0; i < b; i++) pcm[pcm.length - 1 - i]! *= curve(i / b);
  return pcm;
}

/** Reaktör sesle birlikte oynasın diye: saniyede `perSecond` kez tepe değer (0-1) */
export function envelope(pcm: Float32Array, rate: number, perSecond: number): Float32Array {
  const size = Math.round(rate / perSecond);
  const out = new Float32Array(Math.ceil(pcm.length / size));
  for (let i = 0; i < pcm.length; i++) {
    const at = Math.floor(i / size);
    out[at] = Math.max(out[at]!, Math.abs(pcm[i]!));
  }
  return out;
}

/** 16 bitlik WAV dosyası */
export function wav(channels: Float32Array[], rate: number): Blob {
  const n = channels[0]!.length;
  const step = channels.length * 2;
  const head = new DataView(new ArrayBuffer(44));
  const word = (at: number, text: string) => [...text].forEach((c, i) => head.setUint8(at + i, c.charCodeAt(0)));
  word(0, "RIFF");
  head.setUint32(4, 36 + n * step, true);
  word(8, "WAVEfmt ");
  head.setUint32(16, 16, true);
  head.setUint16(20, 1, true);
  head.setUint16(22, channels.length, true);
  head.setUint32(24, rate, true);
  head.setUint32(28, rate * step, true);
  head.setUint16(32, step, true);
  head.setUint16(34, 16, true);
  word(36, "data");
  head.setUint32(40, n * step, true);
  const body = new Int16Array(n * channels.length);
  channels.forEach((pcm, c) => {
    for (let i = 0, at = c; i < n; i++, at += channels.length) body[at] = Math.max(-1, Math.min(1, pcm[i]!)) * 32767;
  });
  return new Blob([head, body], { type: "audio/wav" });
}
