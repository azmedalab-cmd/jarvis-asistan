/// <reference lib="webworker" />
// Supertonic 3 (https://github.com/supertone-inc/supertonic, MIT kod / OpenRAIL-M model) çıkarımı.
import * as ort from "onnxruntime-web/webgpu";
import mjsUrl from "onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url";
import wasmUrl from "onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url";
import { CORES, bestDevice, type Device } from "./gpu";
import { cleanForTts } from "./tts-text";

export interface Utterance {
  text: string;
  lang: string;
  voice: string;
  speed: number;
}
export type TtsIn =
  | { type: "load"; warm: Utterance }
  | ({ type: "speak"; id: number } & Utterance)
  | { type: "cancel"; before: number };
export type TtsOut =
  | { type: "progress"; loaded: number; total: number }
  | { type: "ready"; device: Device }
  | { type: "audio"; id: number; pcm: Float32Array; sampleRate: number; ms: number }
  | { type: "error"; id?: number; message: string; fatal: boolean };

const post = (m: TtsOut, transfer: Transferable[] = []) => self.postMessage(m, { transfer });

const REPO = "https://huggingface.co/Supertone/supertonic-3/resolve/main/";
const MODELS = ["duration_predictor", "text_encoder", "vector_estimator", "vocoder"] as const;
const MODEL_BYTES = 398_100_000;
const CACHE = "jarvis-voice-v3";
/** Gürültü giderme adımı: çoğu daha temiz, azı daha hızlı. */
const STEPS = 6;

interface Loaded {
  device: Device;
  sessions: Record<(typeof MODELS)[number], ort.InferenceSession>;
  indexer: number[];
  sampleRate: number;
  chunkSize: number;
  latentDim: number;
}

let loaded: Loaded | undefined;
const styles = new Map<string, { ttl: ort.Tensor; dp: ort.Tensor }>();
let cancelledBefore = 0;

async function cached(path: string, onBytes: (n: number) => void = () => {}): Promise<Uint8Array> {
  const url = REPO + path;
  const cache = await caches.open(CACHE);
  const hit = await cache.match(url);
  if (hit) {
    const bytes = new Uint8Array(await hit.arrayBuffer());
    onBytes(bytes.length);
    return bytes;
  }
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`Ses dosyası indirilemedi (${res.status}).`);
  const expected = Number(res.headers.get("content-length")) || 0;
  const parts: Uint8Array[] = [];
  let size = 0;
  const reader = res.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    size += value.length;
    onBytes(value.length);
  }
  if (expected && !res.headers.get("content-encoding") && size !== expected) throw new Error("Ses dosyası eksik indi.");
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    bytes.set(p, at);
    at += p.length;
  }
  await cache.put(url, new Response(bytes));
  return bytes;
}

const json = async (path: string) => JSON.parse(new TextDecoder().decode(await cached(path)));

async function load(device: Device): Promise<void> {
  ort.env.wasm.wasmPaths = { mjs: new URL(mjsUrl, self.location.href).href, wasm: new URL(wasmUrl, self.location.href).href };
  ort.env.wasm.numThreads = CORES;

  let done = 0;
  const sessions = {} as Loaded["sessions"];
  for (const name of MODELS) {
    const bytes = await cached(`onnx/${name}.onnx`, (n) => {
      done += n;
      post({ type: "progress", loaded: done, total: MODEL_BYTES });
    });
    sessions[name] = await ort.InferenceSession.create(bytes, {
      executionProviders: [device],
      graphOptimizationLevel: "all",
    });
  }
  const cfg = await json("onnx/tts.json");
  loaded = {
    device,
    sessions,
    indexer: await json("onnx/unicode_indexer.json"),
    sampleRate: cfg.ae.sample_rate,
    chunkSize: cfg.ae.base_chunk_size * cfg.ttl.chunk_compress_factor,
    latentDim: cfg.ttl.latent_dim * cfg.ttl.chunk_compress_factor,
  };
}

async function style(name: string) {
  let s = styles.get(name);
  if (!s) {
    const raw = await json(`voice_styles/${name}.json`);
    const tensor = (t: { dims: number[]; data: unknown[] }) =>
      new ort.Tensor("float32", Float32Array.from(t.data.flat(Infinity) as number[]), [1, t.dims[1]!, t.dims[2]!]);
    s = { ttl: tensor(raw.style_ttl), dp: tensor(raw.style_dp) };
    styles.set(name, s);
  }
  return s;
}

function noise(length: number): Float32Array {
  const out = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    out[i] = Math.sqrt(-2 * Math.log(Math.max(1e-4, Math.random()))) * Math.cos(2 * Math.PI * Math.random());
  }
  return out;
}

async function synthesize({ text, lang, voice, speed }: Utterance): Promise<Float32Array> {
  const { sessions: s, indexer, sampleRate, chunkSize, latentDim } = loaded!;
  const { ttl, dp } = await style(voice);
  const tagged = `<${lang}>${cleanForTts(text)}</${lang}>`;
  const ids = BigInt64Array.from(Array.from({ length: tagged.length }, (_, i) => BigInt(indexer[tagged.charCodeAt(i)] ?? -1)));
  const text_ids = new ort.Tensor("int64", ids, [1, ids.length]);
  const text_mask = new ort.Tensor("float32", new Float32Array(ids.length).fill(1), [1, 1, ids.length]);

  const { duration } = await s.duration_predictor.run({ text_ids, style_dp: dp, text_mask });
  const seconds = (duration!.data[0] as number) / speed;
  const { text_emb } = await s.text_encoder.run({ text_ids, style_ttl: ttl, text_mask });

  const samples = Math.floor(seconds * sampleRate);
  const frames = Math.ceil(samples / chunkSize);
  const latent_mask = new ort.Tensor("float32", new Float32Array(frames).fill(1), [1, 1, frames]);
  const total_step = new ort.Tensor("float32", Float32Array.of(STEPS), [1]);
  let latent = new ort.Tensor("float32", noise(latentDim * frames), [1, latentDim, frames]);
  for (let step = 0; step < STEPS; step++) {
    const out = await s.vector_estimator.run({
      noisy_latent: latent,
      text_emb: text_emb!,
      style_ttl: ttl,
      latent_mask,
      text_mask,
      current_step: new ort.Tensor("float32", Float32Array.of(step), [1]),
      total_step,
    });
    latent = out.denoised_latent as typeof latent;
  }
  const { wav_tts } = await s.vocoder.run({ latent });
  return (wav_tts!.data as Float32Array).slice(0, samples);
}

/** Sık söylenen kısa cümleler ("Buyrun, efendim.") yeniden üretilmesin. */
const recent = new Map<string, Float32Array>();
const RECENT = 24;

async function voiceOf(u: Utterance): Promise<Float32Array> {
  const key = JSON.stringify([u.text, u.lang, u.voice, u.speed]);
  let pcm = recent.get(key);
  if (!pcm) {
    try {
      pcm = await synthesize(u);
    } catch (e) {
      if (loaded?.device !== "webgpu") throw e;
      // Ekran kartı uyku ya da sürücü yenilemesinden sonra kopabilir; işlemciyle devam et.
      console.warn("Seslendirme ekran kartında başarısız, işlemciye geçiliyor:", e);
      await load("wasm");
      pcm = await synthesize(u);
    }
  }
  recent.delete(key);
  if (u.text.length <= 80) recent.set(key, pcm);
  if (recent.size > RECENT) recent.delete(recent.keys().next().value!);
  return pcm.slice();
}

async function handle(m: TtsIn): Promise<void> {
  if (m.type === "load") {
    const device = await bestDevice();
    await load(device).catch((e) => {
      if (device === "wasm") throw e;
      console.warn("Jarvis sesi ekran kartında açılamadı, işlemciye geçiliyor:", e);
      return load("wasm");
    });
    // Isınma: ilk seslendirme birkaç saniye sürer, bunu ilk yanıt beklemesin.
    await voiceOf(m.warm);
    return post({ type: "ready", device: loaded!.device });
  }
  if (m.type !== "speak" || m.id < cancelledBefore) return;
  const t = performance.now();
  const pcm = await voiceOf(m);
  if (m.id < cancelledBefore) return;
  post({ type: "audio", id: m.id, pcm, sampleRate: loaded!.sampleRate, ms: performance.now() - t }, [pcm.buffer]);
}

let queue = Promise.resolve();
self.onmessage = (e: MessageEvent<TtsIn>) => {
  const m = e.data;
  if (m.type === "cancel") {
    cancelledBefore = m.before;
    return;
  }
  queue = queue
    .then(() => handle(m))
    .catch((err) =>
      post({ type: "error", id: m.type === "speak" ? m.id : undefined, message: err instanceof Error ? err.message : String(err), fatal: m.type === "load" }),
    );
};
