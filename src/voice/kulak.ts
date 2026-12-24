import { ParakeetFeatureExtractor, type Tensor as HfTensor } from "@huggingface/transformers";
import type { InferenceSession, Tensor, TensorConstructor } from "onnxruntime-common";

/**
 * Yalnızca Türkçe için eğitilmiş küçük konuşma tanıma modeli (ufakzeka-kulak, Apache-2.0).
 * Kodlayıcı sesi 80 ms'lik karelere çevirir; çözücü her karede bir hece parçası ve kaç kare ilerleyeceğini söyler (TDT).
 */
export const KULAK = {
  base: "https://huggingface.co/ufakai/ufakzeka-kulak/resolve/886194bb06f71460169cd741e1fd8ed515fd9d1c/sherpa-onnx-tdt/",
  encoder: "encoder.int8.onnx",
  decoder: "decoder.int8.onnx",
  joiner: "joiner.int8.onnx",
  tokens: "tokens.txt",
  bytes: 43_000_000,
};

const MELS = 80;
const HIDDEN = 640;
const BLANK = 1024;
const MAX_PER_FRAME = 10;

export interface KulakParts {
  Tensor: TensorConstructor;
  encoder: InferenceSession;
  decoder: InferenceSession;
  joiner: InferenceSession;
  tokens: string;
}

export class Kulak {
  private features = new ParakeetFeatureExtractor({ feature_size: MELS, hop_length: 160, n_fft: 512, preemphasis: 0.97, sampling_rate: 16_000, win_length: 400 } as any);
  private pieces: string[] = [];

  constructor(private m: KulakParts) {
    for (const line of m.tokens.split("\n")) {
      const at = line.lastIndexOf(" ");
      if (at > 0) this.pieces[Number(line.slice(at + 1))] = line.slice(0, at);
    }
  }

  async release(): Promise<void> {
    await Promise.all([this.m.encoder, this.m.decoder, this.m.joiner].map((s) => s.release()));
  }

  /** Sesin karelere çevrilmiş hâli; aynı ses farklı yollarla yeniden çözülebilsin diye ayrı durur. */
  async encode(speech: Float32Array): Promise<Encoded | null> {
    const audio = roomy(speech);
    const { Tensor } = this.m;
    const { input_features } = (await (this.features as any)(audio)) as { input_features: HfTensor };
    const frames = Math.floor(audio.length / 160);
    if (frames < 8) return null;
    const rows = input_features.data as Float32Array;
    const mel = new Float32Array(MELS * frames);
    for (let t = 0; t < frames; t++) for (let k = 0; k < MELS; k++) mel[k * frames + t] = rows[t * MELS + k]!;

    const encoded = await this.m.encoder.run({
      audio_signal: new Tensor("float32", mel, [1, MELS, frames]),
      length: new Tensor("int64", BigInt64Array.from([BigInt(frames)]), [1]),
    });
    const out = encoded.outputs!;
    const [, width, steps] = out.dims as [number, number, number];
    return { data: out.data as Float32Array, width, steps, length: Math.min(steps, Number((encoded.encoded_lengths!.data as BigInt64Array)[0])) };
  }

  private async predict(token: number, state: State): Promise<Predicted> {
    const { Tensor, decoder } = this.m;
    const r = await decoder.run({
      targets: new Tensor("int32", Int32Array.from([token]), [1, 1]),
      target_length: new Tensor("int32", Int32Array.from([1]), [1]),
      [decoder.inputNames[2]!]: state[0],
      [decoder.inputNames[3]!]: state[1],
    });
    return { out: r.outputs!, state: [r[decoder.outputNames[2]!]!, r[decoder.outputNames[3]!]!] };
  }

  // Boş simge başlangıçtır: çözücü ilk sözcüğü "öncesi yok" bilgisiyle seçer.
  private start(): Promise<Predicted> {
    const zero = () => new this.m.Tensor("float32", new Float32Array(HIDDEN), [1, 1, HIDDEN]) as Tensor;
    return this.predict(BLANK, [zero(), zero()]);
  }

  private async join({ data, width, steps }: Encoded, t: number, guess: Predicted): Promise<Float32Array> {
    const frame = new Float32Array(width);
    for (let k = 0; k < width; k++) frame[k] = data[k * steps + t]!;
    return (await this.m.joiner.run({ encoder_outputs: new this.m.Tensor("float32", frame, [1, width, 1]), decoder_outputs: guess.out })).outputs!.data as Float32Array;
  }

  private spell = (ids: number[]) => ids.map((i) => this.pieces[i] ?? "").join("").replaceAll("▁", " ").replace(/<\w+>/g, "").trim();

  async transcribe(audio: Float32Array): Promise<string> {
    const encoded = await this.encode(audio);
    return encoded ? this.greedy(encoded) : "";
  }

  /** Her adımda en olası parçayı alır: en hızlı yol. */
  async greedy(encoded: Encoded): Promise<string> {
    let guess = await this.start();
    const ids: number[] = [];
    let onFrame = 0;
    for (let t = 0; t < encoded.length; ) {
      const scores = await this.join(encoded, t, guess);
      const token = argmax(scores, 0, BLANK + 1);
      let skip = argmax(scores, BLANK + 1, scores.length);
      if (token !== BLANK) {
        ids.push(token);
        guess = await this.predict(token, guess.state);
        if (++onFrame >= MAX_PER_FRAME) skip = Math.max(1, skip);
      } else skip = Math.max(1, skip);
      if (skip) onFrame = 0;
      t += skip;
    }
    return this.spell(ids);
  }

  /**
   * Aynı sesin birkaç olası yazılışını, en iyisi başta olacak şekilde verir. `expected` içindeki sözler
   * (kullanıcının mod, uygulama ve kişi adları) biraz öne çekilir; ses hiç benzemiyorsa yine de seçilmez.
   */
  async alternatives(encoded: Encoded, expected: string[], { beam = 4, bonus = 0.6, count = 6 } = {}): Promise<Alternative[]> {
    interface Path {
      ids: number[];
      text: string;
      sound: number;
      total: number;
      onFrame: number;
      from: Predicted;
      last?: number;
      guess?: Predicted;
    }
    const targets = [...new Set(expected.map(plain).filter((x) => x.length >= 3))];
    const lanes: Path[][] = Array.from({ length: encoded.length + 1 }, () => []);
    lanes[0]!.push({ ids: [], text: "", sound: 0, total: 0, onFrame: 0, from: await this.start() });
    const add = (t: number, p: Path) => {
      const lane = lanes[Math.min(t, encoded.length)]!;
      const same = lane.find((x) => x.text === p.text && x.ids.length === p.ids.length);
      if (!same) lane.push(p);
      else if (p.total > same.total) lane[lane.indexOf(same)] = p;
    };
    for (let t = 0; t < encoded.length; t++) {
      const lane = lanes[t]!;
      for (let round = 0; lane.length && round < MAX_PER_FRAME * 2; round++) {
        lane.sort((a, b) => b.total - a.total);
        const now = lane.splice(0, beam);
        lane.length = 0;
        for (const p of now) {
          p.guess ??= p.last === undefined ? p.from : await this.predict(p.last, p.from.state);
          const scores = await this.join(encoded, t, p.guess);
          const tokens = best(scores, 0, BLANK + 1, 4);
          const skips = best(scores, BLANK + 1, scores.length, 2);
          for (const [token, a] of tokens) {
            if (a < -7) continue;
            for (const [skip, b] of skips) {
              if (b < -2.5) continue;
              const sound = p.sound + a + b;
              if (token === BLANK) add(t + Math.max(1, skip), { ...p, sound, total: sound + p.total - p.sound, onFrame: 0 });
              else {
                const ids = [...p.ids, token];
                const text = plain(this.spell(ids));
                const jump = p.onFrame + 1 >= MAX_PER_FRAME ? Math.max(1, skip) : skip;
                add(t + jump, { ids, text, sound, total: sound + bonus * matched(text, targets), onFrame: jump ? 0 : p.onFrame + 1, from: p.guess, last: token });
              }
            }
          }
        }
      }
    }
    const done = lanes[encoded.length]!.sort((a, b) => b.total - a.total);
    const seen = new Set<string>();
    return done.filter((p) => !seen.has(p.text) && !!seen.add(p.text)).slice(0, count).map((p) => ({ text: this.spell(p.ids), sound: p.sound, total: p.total }));
  }
}

/** Çok kısa sözde ("Adım ne?") model ortamı tanıyamaz: iki yanına sessizlik eklenince daha doğru duyar. */
const ROOM = 3 * 16_000;
function roomy(speech: Float32Array): Float32Array {
  if (speech.length >= ROOM || speech.length < 1280) return speech;
  const out = new Float32Array(ROOM);
  out.set(speech, (ROOM - speech.length) >> 1);
  return out;
}

export interface Encoded {
  data: Float32Array;
  width: number;
  steps: number;
  length: number;
}
type State = [Tensor, Tensor];
interface Predicted {
  out: Tensor;
  state: State;
}
export interface Alternative {
  text: string;
  /** Sesin bu yazılışa uygunluğu (log olasılık) */
  sound: number;
  total: number;
}

const plain = (s: string) => s.toLocaleLowerCase("tr").replace(/['’]/g, "").replace(/[^\p{L}\p{N} ]+/gu, "").replace(/\s+/g, " ").trim();

/** Metinde geçen beklenen sözlerin harf sayısı; sonda yarım kalan söz de sayılır, tamamlanmazsa puanı geri gider. */
function matched(text: string, targets: string[]): number {
  let total = 0;
  let open = 0;
  const padded = ` ${text}`;
  for (const target of targets) {
    if (padded.includes(` ${target}`)) total += target.length;
    else
      for (let n = Math.min(target.length - 1, text.length); n > Math.max(1, open); n--)
        if (padded.endsWith(` ${target.slice(0, n)}`)) {
          open = n;
          break;
        }
  }
  return total + open;
}

/** Aralıktaki en yüksek `n` değer: [aralıktaki yeri, log olasılığı] */
function best(v: Float32Array, from: number, to: number, n: number): [number, number][] {
  let max = -Infinity;
  for (let i = from; i < to; i++) max = Math.max(max, v[i]!);
  let sum = 0;
  for (let i = from; i < to; i++) sum += Math.exp(v[i]! - max);
  const norm = max + Math.log(sum);
  const top: [number, number][] = [];
  for (let i = from; i < to; i++) {
    if (top.length === n && v[i]! <= top[n - 1]![1]) continue;
    top.push([i - from, v[i]!]);
    top.sort((a, b) => b[1] - a[1]);
    if (top.length > n) top.pop();
  }
  return top.map(([i, x]) => [i, x - norm]);
}

/** [from, to) aralığındaki en yüksek puanın, aralığın başına göre yeri */
function argmax(v: ArrayLike<number>, from: number, to: number): number {
  let best = from;
  for (let i = from + 1; i < to; i++) if (v[i]! > v[best]!) best = i;
  return best - from;
}
