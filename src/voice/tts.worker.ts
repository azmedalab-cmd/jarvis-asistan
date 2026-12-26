/// <reference lib="webworker" />
// Supertonic 3 (https://github.com/supertone-inc/supertonic, MIT kod / OpenRAIL-M model) çıkarımı.
import * as ort from "onnxruntime-web/webgpu";
import mjsUrl from "onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url";
import wasmUrl from "onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url";
import { cached as download } from "./download";
import { CORES, bestDevice, type Device } from "./gpu";
import type { Effect } from "./effect";
import { ALL_SOURCES, PRESETS, buildVoice, isOwn, sourcesOf, type Style } from "./identity";
import { WEIGHTS, splitWeights } from "./onnx";
import { calm, polish } from "./pcm";
import { asks, cleanForTts } from "./tts-text";

export interface Utterance {
  text: string;
  lang: string;
  voice: string;
  speed: number;
  /** Ses hazır olunca uygulanacak efekt; ses ona göre hızlı istenmiştir, bu yüzden sesle birlikte geri verilir. */
  effect: Effect;
}
export type TtsIn =
  | { type: "load"; warm: Utterance }
  | ({ type: "speak"; id: number } & Utterance)
  | { type: "cancel"; before: number };
export type TtsOut =
  | { type: "progress"; loaded: number; total: number }
  | { type: "ready"; device: Device }
  | { type: "audio"; id: number; pcm: Float32Array; sampleRate: number; ms: number; effect: Effect; asks: boolean }
  | { type: "error"; id?: number; message: string; fatal: boolean };

const post = (m: TtsOut, transfer: Transferable[] = []) => self.postMessage(m, { transfer });

const REPO = "https://huggingface.co/Supertone/supertonic-3/resolve/main/";
const MODELS = ["duration_predictor", "text_encoder", "vector_estimator", "vocoder"] as const;
const MODEL_BYTES = 398_100_000;
const CACHE = "jarvis-voice-v3";
/** Yalnızca sıradaki modele giden ara sonuçlar ekran kartında kalır: her adımda işlemciye inip geri çıkmaları ilk sesi geciktiriyordu. */
const STAYS: Partial<Record<(typeof MODELS)[number], ort.InferenceSession.SessionOptions["preferredOutputLocation"]>> = {
  text_encoder: "gpu-buffer",
  vector_estimator: "gpu-buffer",
};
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
type StyleTensors = { ttl: ort.Tensor; dp: ort.Tensor };
const styles = new Map<string, StyleTensors>();
let cancelledBefore = 0;

const cached = (path: string, onBytes?: (n: number) => void) => download(CACHE, REPO + path, onBytes);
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
    const { model, data } = splitWeights(bytes);
    sessions[name] = await ort.InferenceSession.create(model, {
      executionProviders: [device],
      graphOptimizationLevel: "all",
      externalData: [{ path: WEIGHTS, data }],
      ...(device === "webgpu" && STAYS[name] && { preferredOutputLocation: STAYS[name] }),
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

async function style(name: string): Promise<StyleTensors> {
  let s = styles.get(name);
  if (!s) {
    const sizes = { ttl: [1, 1, 1], dp: [1, 1, 1] };
    const read = async (source: string): Promise<[string, Style]> => {
      const raw = await json(`voice_styles/${source}.json`);
      const flat = (t: { dims: number[]; data: unknown[] }, key: keyof Style) => {
        sizes[key] = [1, t.dims[1]!, t.dims[2]!];
        return Float32Array.from(t.data.flat(Infinity) as number[]);
      };
      return [source, { ttl: flat(raw.style_ttl, "ttl"), dp: flat(raw.style_dp, "dp") }];
    };
    const sources = new Map(await Promise.all(sourcesOf(name).map(read)));
    const made = isOwn(name) ? buildVoice(name, sources, sizes.ttl[2]!) : sources.get(name)!;
    s = { ttl: new ort.Tensor("float32", made.ttl, sizes.ttl), dp: new ort.Tensor("float32", made.dp, sizes.dp) };
    styles.set(name, s);
  }
  return s;
}

/** Eksik stil dosyası bu kadar beklenir; inmezse bir süre yeniden denenmez ki internetsizken her cümle gecikmesin. */
const WAIT_MS = 4000;
const RETRY_MS = 60_000;
const retryAt = new Map<string, number>();

/** Seçilen sesin dosyası yoksa ve inmiyorsa (internet yok) elde olan sesle konuşulur; dosya gelince seçilen sese dönülür. */
async function nearest(voice: string): Promise<{ voice: string; style: StyleTensors }> {
  if (styles.has(voice) || Date.now() >= (retryAt.get(voice) ?? 0)) {
    const late = new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), WAIT_MS));
    try {
      return { voice, style: await Promise.race([style(voice), late]) };
    } catch {
      retryAt.set(voice, Date.now() + RETRY_MS);
    }
  }
  const cache = await caches.open(CACHE);
  for (const name of new Set([...styles.keys(), ...PRESETS])) {
    if (styles.has(name) || (await cache.match(`${REPO}voice_styles/${name}.json`))) return { voice: name, style: await style(name) };
  }
  return { voice, style: await style(voice) };
}

function noise(length: number): Float32Array {
  const out = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    out[i] = Math.sqrt(-2 * Math.log(Math.max(1e-4, Math.random()))) * Math.cos(2 * Math.PI * Math.random());
  }
  return out;
}

async function synthesize({ text, lang, speed }: Utterance, { ttl, dp }: StyleTensors): Promise<Float32Array> {
  const { sessions: s, indexer, sampleRate, chunkSize, latentDim } = loaded!;
  const tagged = `<${lang}>${cleanForTts(text, lang)}</${lang}>`;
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
    latent.dispose();
    latent = out.denoised_latent as typeof latent;
  }
  const { wav_tts } = await s.vocoder.run({ latent });
  latent.dispose();
  text_emb!.dispose();
  return polish((wav_tts!.data as Float32Array).slice(0, samples), sampleRate);
}

/** Sık söylenen kısa cümleler ("Buyrun, efendim.") yeniden üretilmesin. */
const recent = new Map<string, Float32Array>();
const RECENT = 24;

async function voiceOf(u: Utterance): Promise<Float32Array> {
  const found = await nearest(u.voice);
  const key = JSON.stringify([u.text, u.lang, found.voice, u.speed]);
  let pcm = recent.get(key);
  if (!pcm) {
    try {
      pcm = await synthesize(u, found.style);
    } catch (e) {
      if (loaded?.device !== "webgpu") throw e;
      // Ekran kartı uyku ya da sürücü yenilemesinden sonra kopabilir; işlemciyle devam et.
      console.warn("Seslendirme ekran kartında başarısız, işlemciye geçiliyor:", e);
      await load("wasm");
      pcm = await synthesize(u, found.style);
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
      console.warn("Velmor sesi ekran kartında açılamadı, işlemciye geçiliyor:", e);
      return load("wasm");
    });
    // Isınma: ilk seslendirme birkaç saniye sürer, bunu ilk yanıt beklemesin.
    await voiceOf(m.warm);
    post({ type: "ready", device: loaded!.device });
    // Öteki seslerin küçük dosyaları da insin; internetsizken de ses değiştirilebilsin.
    void Promise.allSettled(ALL_SOURCES.map((name) => cached(`voice_styles/${name}.json`)));
    return;
  }
  if (m.type !== "speak" || m.id < cancelledBefore) return;
  const t = performance.now();
  const said = await voiceOf(m);
  const pcm = m.effect === "velmor" ? calm(said, loaded!.sampleRate) : said;
  if (m.id < cancelledBefore) return;
  post({ type: "audio", id: m.id, pcm, sampleRate: loaded!.sampleRate, ms: performance.now() - t, effect: m.effect, asks: asks(m.text) }, [pcm.buffer]);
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
