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

  async transcribe(audio: Float32Array): Promise<string> {
    const { Tensor } = this.m;
    const { input_features } = (await (this.features as any)(audio)) as { input_features: HfTensor };
    const frames = Math.floor(audio.length / 160);
    if (frames < 8) return "";
    const rows = input_features.data as Float32Array;
    const mel = new Float32Array(MELS * frames);
    for (let t = 0; t < frames; t++) for (let k = 0; k < MELS; k++) mel[k * frames + t] = rows[t * MELS + k]!;

    const encoded = await this.m.encoder.run({
      audio_signal: new Tensor("float32", mel, [1, MELS, frames]),
      length: new Tensor("int64", BigInt64Array.from([BigInt(frames)]), [1]),
    });
    const out = encoded.outputs!;
    const [, width, steps] = out.dims as [number, number, number];
    const data = out.data as Float32Array;
    const length = Math.min(steps, Number((encoded.encoded_lengths!.data as BigInt64Array)[0]));

    const zero = () => new Tensor("float32", new Float32Array(HIDDEN), [1, 1, HIDDEN]) as Tensor;
    let state: [Tensor, Tensor] = [zero(), zero()];
    const predict = async (token: number) => {
      const r = await this.m.decoder.run({
        targets: new Tensor("int32", Int32Array.from([token]), [1, 1]),
        target_length: new Tensor("int32", Int32Array.from([1]), [1]),
        [this.m.decoder.inputNames[2]!]: state[0],
        [this.m.decoder.inputNames[3]!]: state[1],
      });
      return { out: r.outputs!, state: [r[this.m.decoder.outputNames[2]!]!, r[this.m.decoder.outputNames[3]!]!] as [Tensor, Tensor] };
    };
    // Boş simge başlangıçtır: çözücü ilk sözcüğü "öncesi yok" bilgisiyle seçer.
    let guess = await predict(BLANK);
    const ids: number[] = [];
    let onFrame = 0;
    for (let t = 0; t < length; ) {
      const frame = new Float32Array(width);
      for (let k = 0; k < width; k++) frame[k] = data[k * steps + t]!;
      const scores = (await this.m.joiner.run({ encoder_outputs: new Tensor("float32", frame, [1, width, 1]), decoder_outputs: guess.out })).outputs!.data as Float32Array;
      const token = argmax(scores, 0, BLANK + 1);
      let skip = argmax(scores, BLANK + 1, scores.length);
      if (token !== BLANK) {
        ids.push(token);
        state = guess.state;
        guess = await predict(token);
        if (++onFrame >= MAX_PER_FRAME) skip = Math.max(1, skip);
      } else skip = Math.max(1, skip);
      if (skip) onFrame = 0;
      t += skip;
    }
    return ids.map((i) => this.pieces[i] ?? "").join("").replaceAll("▁", " ").replace(/<\w+>/g, "").trim();
  }
}

/** [from, to) aralığındaki en yüksek puanın, aralığın başına göre yeri */
function argmax(v: ArrayLike<number>, from: number, to: number): number {
  let best = from;
  for (let i = from + 1; i < to; i++) if (v[i]! > v[best]!) best = i;
  return best - from;
}
