/// <reference lib="webworker" />
import { Tensor, WeSpeakerFeatureExtractor, env, pipeline } from "@huggingface/transformers";
import mjsUrl from "onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url";
import wasmUrl from "onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url";
import * as calmOrt from "onnxruntime-web/wasm";
import calmMjs from "onnxruntime-web/ort-wasm-simd-threaded.mjs?url";
import calmWasm from "onnxruntime-web/ort-wasm-simd-threaded.wasm?url";
import * as ort from "onnxruntime-web/webgpu";
import type { AutomaticSpeechRecognitionPipeline } from "@huggingface/transformers";
import { cached } from "./download";
import { CORES, bestDevice, type Device } from "./gpu";
import { KULAK, Kulak, type Encoded } from "./kulak";
import type { Hearing } from "../core/repair";
import { splitWeights } from "./onnx";
import { pauseAfter } from "./pause";
import { SAMPLE_RATE, SILENCE, Gate, Segmenter, VadInput } from "./vad";
import { LEARN, LOOK, onlyVoice, unit, type Heard } from "./who";

/** kulak: yalnızca Türkçe; diğerleri çok dilli */
export type SttModel = "kulak" | "whisper-base" | "whisper-small";

export type SttIn =
  | { type: "load"; model: SttModel }
  | { type: "language"; language: string }
  /** Duyulması beklenen adlar; modele "önceki metin" olarak verilir. */
  | { type: "hints"; text: string }
  | { type: "audio"; chunk: Float32Array }
  | { type: "transcribe"; audio: Float32Array; id: number }
  /** Son cümle anlaşılmadı: aynı sese, beklenen sözleri öne çekerek bir daha bak. `of`: cümlenin numarası */
  | { type: "again"; of: number; expected: string[] }
  /** O cümleyi kim söyledi? Modeli ilk soruda bu cihazdan yükler, yoksa indirir. */
  | { type: "who"; of: number; learn: boolean }
  | { type: "who-load" }
  /** Ses öğretilirken: kısa duraklamada cümle bitmiş sayılmasın. */
  | { type: "patient"; on: boolean }
  | { type: "reset" };
export type SttOut =
  | { type: "progress"; loaded: number; total: number }
  | { type: "ready"; device: Device }
  | { type: "speech" }
  | { type: "busy" }
  | { type: "text"; text: string; ms: number; of: number; id?: number }
  | { type: "again"; of: number; list: Hearing[] }
  | { type: "who"; of: number; heard: Heard | null }
  | { type: "who-load"; loaded: number; total: number; done?: boolean; failed?: string }
  | { type: "error"; message: string; fatal: boolean };

const post = (m: SttOut) => self.postMessage(m);

let vad: ort.InferenceSession | undefined;
let asr: AutomaticSpeechRecognitionPipeline | undefined;
let kulak: Kulak | undefined;
let language = "turkish";
let hints = "";
/** Son cümlenin sesi ve numarası; ikinci bakış yalnızca bu cümle için yapılabilir. */
let last: Encoded | null = null;
let sentence = 0;
let lastAudio: Float32Array | undefined;
let patient = false;
let state: ort.Tensor;
const rate = new ort.Tensor("int64", BigInt64Array.from([BigInt(SAMPLE_RATE)]), []);
const vadInput = new VadInput();
const gate = new Gate();
const segmenter = new Segmenter(() => post({ type: "speech" }));

function resetVad(): void {
  state = new ort.Tensor("float32", new Float32Array(2 * 1 * 128), [2, 1, 128]);
  segmenter.reset();
  vadInput.reset();
  gate.reset();
}

let device: Device = "wasm";
let openOn: (on: Way) => Promise<AutomaticSpeechRecognitionPipeline>;

/** split: sesi ekran kartı dinler, yazıya işlemci çevirir */
type Way = Device | "split";
const WAYS = {
  webgpu: { dtype: { encoder_model: "fp16", decoder_model_merged: "q4" }, device: "webgpu" },
  split: { dtype: { encoder_model: "fp16", decoder_model_merged: "q8" }, device: { encoder_model: "webgpu", decoder_model_merged: "wasm" } },
  wasm: { dtype: { encoder_model: "q8", decoder_model_merged: "q8" }, device: "wasm" },
} as const;
/** Ekran kartını kullanan yolların dosyaları ve boyutları (bayt); indirme çubuğu toplamı baştan bilsin. */
const WHISPER_FILES: Record<Exclude<SttModel, "kulak">, Record<Exclude<Way, "wasm">, Record<string, number>>> = {
  "whisper-small": {
    webgpu: { encoder_model_fp16: 176_607_756, decoder_model_merged_q4: 233_149_327 },
    split: { encoder_model_fp16: 176_607_756, decoder_model_merged_quantized: 156_750_845 },
  },
  "whisper-base": {
    webgpu: { encoder_model_fp16: 41_332_612, decoder_model_merged_q4: 123_602_419 },
    split: { encoder_model_fp16: 41_332_612, decoder_model_merged_quantized: 53_693_315 },
  },
};
/**
 * Tarayıcı belleği yuvarlayarak söyler; 8, on küsur GB'a kadar olan bilgisayardır. 10 GB'lı, kartı belleği paylaşan
 * bilgisayarda Whisper bütünüyle kartta çalışınca Velmor 2,5 GB'ı, bölününce 1,5 GB'ı buluyor; cümle ~1 sn geç çözülür.
 */
const LITTLE_MEMORY = ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 8;

async function load(model: SttModel): Promise<void> {
  env.allowLocalModels = false;
  const wasm = env.backends.onnx.wasm!;
  // Uygulamayla gelen dosyaları kullan; yoksa kütüphane CDN'den indirmeye çalışır.
  // .mjs ayrı dosya olmalı: işlemci iş parçacıkları onu yeniden yükler, bu dosyayı yüklerlerse kilitlenirler.
  env.useWasmCache = false;
  wasm.wasmPaths = { mjs: new URL(mjsUrl, self.location.href).href, wasm: new URL(wasmUrl, self.location.href).href };
  // Türkçe model küçüktür: işlemcide hızlı çalışır, oyun ya da video ekran kartını doldurunca da yavaşlamaz.
  const turkish = model === "kulak";
  device = turkish ? "wasm" : await bestDevice();
  let way: Way = device === "wasm" ? "wasm" : LITTLE_MEMORY ? "split" : "webgpu";
  // Tanımanın hepsi ekran kartındaysa tek parçacık yeter.
  wasm.numThreads = way === "webgpu" || turkish ? 1 : CORES;

  const files = new Map<string, { loaded: number; total: number }>();
  const progress_callback = (p: any) => {
    if (p.status !== "progress") return;
    files.set(p.file, { loaded: p.loaded, total: p.total });
    let loaded = 0;
    let total = 0;
    for (const f of files.values()) {
      loaded += f.loaded;
      total += f.total;
    }
    post({ type: "progress", loaded, total });
  };

  vad ??= await openVad(wasm.numThreads > 1);
  await asr?.dispose();
  asr = undefined;
  await kulak?.release();
  kulak = undefined;
  if (turkish) {
    kulak = await openKulak((loaded) => post({ type: "progress", loaded, total: KULAK.bytes }));
    return resetVad();
  }

  openOn = async (on: Way) => {
    const { dtype, device: place } = WAYS[on];
    const parts = on === "wasm" ? undefined : await whisperParts(model, on, progress_callback);
    if (parts) Object.assign(env, { useCustomCache: true, customCache: parts.cache });
    try {
      const p = (await pipeline("automatic-speech-recognition", `onnx-community/${model}`, {
        dtype,
        device: place as Device,
        progress_callback,
        session_options: { ...REST, ...(parts && { externalData: parts.weights }) },
      })) as AutomaticSpeechRecognitionPipeline;
      // Isınma: ilk çalıştırma birkaç saniye sürer, bunu kullanıcının ilk cümlesi beklemesin.
      await decode(p, new Float32Array(SAMPLE_RATE));
      return p;
    } finally {
      parts?.drop();
      Object.assign(env, { useCustomCache: false, customCache: null });
    }
  };
  // Bölünmüş yolun dosyası eski sürümden gelen kullanıcıda yoktur; internetsizken elindeki dosyalarla dinleme sürsün.
  for (; way !== "wasm" && !asr; way = way === "split" ? "webgpu" : "wasm") {
    asr = await openOn(way).catch((e) => {
      console.warn("Ses tanıma bu yolla açılamadı, sıradaki deneniyor:", way, e);
      files.clear();
      return undefined;
    });
  }
  if (!asr) device = "wasm";
  asr ??= await openOn("wasm");
  resetVad();
}

/**
 * Kütüphanenin parçacıkları iş bitince uyumaz, sıradaki işi boşta dönerek bekler. Konuşma algılama durmadan çalıştığı için
 * odada ses varken üç çekirdek boşuna doluyordu. Çözüm ikisi birden: tanıma işini bitirince parçacıklar durdurulur (`REST`),
 * algılama da kütüphanenin tek parçacıklı ayrı kopyasında, kendi dosyasıyla açılır (`openVad`). Biri tek başına yetmiyor.
 */
const REST = { extra: { session: { force_spinning_stop: "1" } } };

async function openVad(apart: boolean): Promise<ort.InferenceSession> {
  const own = apart ? (calmOrt as unknown as typeof ort) : ort;
  if (apart) Object.assign(own.env.wasm, { numThreads: 1, wasmPaths: { mjs: new URL(calmMjs, self.location.href).href, wasm: new URL(calmWasm, self.location.href).href } });
  return own.InferenceSession.create(await cached(LIBRARY_CACHE, VAD_URL), { executionProviders: ["wasm"], ...REST });
}

const VAD_URL = "https://huggingface.co/onnx-community/silero-vad/resolve/main/onnx/model.onnx";

/** Kütüphanenin model dosyalarını sakladığı önbellek; aynı ad kalmalı ki indirilmiş model yeniden inmesin. */
const LIBRARY_CACHE = "transformers-cache";

/**
 * Whisper'ın ağırlıklarını modelden ayırır (`onnx.ts`): kütüphane yalnızca küçük modeli kendi belleğine alır, ağırlıklar
 * verildiği yerden yüklenir. `drop` buradaki kopyayı bırakır; bırakılmazsa yüzlerce MB dinleme boyunca durur.
 */
async function whisperParts(model: Exclude<SttModel, "kulak">, way: Exclude<Way, "wasm">, progress: (p: unknown) => void) {
  const small = new Map<string, Uint8Array>();
  const weights: { path: string; data: Uint8Array }[] = [];
  for (const [name, total] of Object.entries(WHISPER_FILES[model][way])) {
    const url = `https://huggingface.co/onnx-community/${model}/resolve/main/onnx/${name}.onnx`;
    let loaded = 0;
    const bytes = await cached(LIBRARY_CACHE, url, (n) => progress({ status: "progress", file: name, loaded: (loaded += n), total }));
    const { model: graph, data } = splitWeights(bytes, name);
    small.set(url, graph);
    weights.push({ path: name, data });
  }
  const cache = await caches.open(LIBRARY_CACHE);
  return {
    weights,
    cache: {
      match: async (key: string) => (small.has(key) ? new Response(small.get(key) as BodyInit) : cache.match(key)),
      put: (key: string, res: Response) => cache.put(key, res),
    },
    drop() {
      for (const w of weights) w.data = new Uint8Array();
      small.clear();
    },
  };
}

async function openKulak(onProgress: (loaded: number) => void): Promise<Kulak> {
  let done = 0;
  const get = (file: string) => cached("jarvis-kulak-v1", KULAK.base + file, (n) => onProgress((done += n)));
  const open = async (file: string) => ort.InferenceSession.create(await get(file), { executionProviders: ["wasm"], graphOptimizationLevel: "all" });
  const model = new Kulak({
    Tensor: ort.Tensor,
    encoder: await open(KULAK.encoder),
    decoder: await open(KULAK.decoder),
    joiner: await open(KULAK.joiner),
    tokens: new TextDecoder().decode(await get(KULAK.tokens)),
  });
  await model.transcribe(new Float32Array(SAMPLE_RATE));
  return model;
}

const START_OF_PREVIOUS = 50361; // <|startofprev|>, çok dilli Whisper modellerinde
const MAX_HINT_TOKENS = 120;

async function decode(p: AutomaticSpeechRecognitionPipeline, audio: Float32Array): Promise<string> {
  const { model, tokenizer, processor } = p as any;
  const g = model.generation_config;
  const code = ({ turkish: "tr", german: "de", english: "en" } as Record<string, string>)[language] ?? "en";
  const prefix: number[] = [g.decoder_start_token_id, g.lang_to_id[`<|${code}|>`], g.task_to_id.transcribe, g.no_timestamps_token_id];
  if (hints) {
    const ids: number[] = tokenizer.encode(` ${hints}`, { add_special_tokens: false }).map(Number);
    prefix.unshift(START_OF_PREVIOUS, ...ids.slice(-MAX_HINT_TOKENS));
  }
  const { input_features } = await processor(audio);
  const seconds = audio.length / SAMPLE_RATE;
  const out = await model.generate({
    inputs: input_features,
    decoder_input_ids: prefix,
    // Küçük model gürültüde aynı kelimeyi sonsuza dek yineleyebiliyor: konuşma süresine göre sınırla.
    max_new_tokens: Math.min(200, Math.ceil(seconds * 10) + 8),
    no_repeat_ngram_size: 5,
  });
  const tokens = out[0].tolist().map(Number).slice(prefix.length);
  return tokenizer.decode(tokens, { skip_special_tokens: true }).trim();
}

/** Sesten kişiyi ayıran model (WeSpeaker ResNet34-LM, CC-BY-4.0). İşlemcide, yalnızca sorulunca çalışır; küçültülmüş hâli 10 kat yavaştır. */
const WHO = {
  url: "https://huggingface.co/onnx-community/wespeaker-voxceleb-resnet34-LM/resolve/6a61a1833ff2583aabeba044f5c8221f00b67ceb/onnx/model.onnx",
  bytes: 26_535_549,
};
let who: Promise<ort.InferenceSession> | undefined;
const voiceFeatures = new WeSpeakerFeatureExtractor({ feature_size: 80, num_mel_bins: 80, sampling_rate: SAMPLE_RATE, min_num_frames: 9, fbank_centering_span: null } as any);

function openWho(onBytes?: (n: number) => void): Promise<ort.InferenceSession> {
  who ??= cached("jarvis-kim-v1", WHO.url, onBytes).then((bytes) => ort.InferenceSession.create(bytes, { executionProviders: ["wasm"], graphOptimizationLevel: "all" }));
  who.catch(() => (who = undefined));
  return who;
}

async function identify(audio: Float32Array, learn: boolean): Promise<Heard | null> {
  const speech = onlyVoice(audio, learn ? LEARN : LOOK);
  if (speech.length < SAMPLE_RATE / 4) return null;
  const session = await openWho();
  const { input_features } = (await (voiceFeatures as any)(speech)) as { input_features: Tensor };
  const out = await session.run({ [session.inputNames[0]!]: new ort.Tensor("float32", input_features.data as Float32Array, input_features.dims) });
  return { print: unit(out[session.outputNames[0]!]!.data as Float32Array), seconds: speech.length / SAMPLE_RATE };
}

async function transcribe(audio: Float32Array): Promise<string> {
  lastAudio = audio;
  if (kulak) {
    last = await kulak.encode(audio);
    return last ? kulak.greedy(last) : "";
  }
  try {
    return await decode(asr!, audio);
  } catch (e) {
    if (device !== "webgpu") throw e;
    // Uyku ya da sürücü yenilemesi ekran kartı bağlantısını koparabilir; dinleme işlemciyle sürsün.
    console.warn("Ses tanıma ekran kartında başarısız, işlemciye geçiliyor:", e);
    device = "wasm";
    asr = await openOn("wasm");
    return decode(asr, audio);
  }
}

async function handle(m: SttIn): Promise<void> {
  switch (m.type) {
    case "load":
      await load(m.model);
      return post({ type: "ready", device });
    case "language":
      language = m.language;
      return;
    case "hints":
      hints = m.text;
      return;
    case "reset":
      return resetVad();
    case "transcribe": {
      const t = performance.now();
      const text = await transcribe(m.audio);
      return post({ type: "text", text, ms: performance.now() - t, of: ++sentence, id: m.id });
    }
    case "again": {
      const list = kulak && last && m.of === sentence ? await kulak.alternatives(last, m.expected, { bonus: 1 }) : [];
      return post({ type: "again", of: m.of, list: list.map(({ text, sound }) => ({ text, sound })) });
    }
    case "patient":
      patient = m.on;
      return;
    case "who":
      return post({ type: "who", of: m.of, heard: lastAudio && m.of === sentence ? await identify(lastAudio, m.learn) : null });
    case "who-load": {
      let loaded = 0;
      await openWho((n) => post({ type: "who-load", loaded: (loaded += n), total: WHO.bytes })).then(
        () => post({ type: "who-load", loaded, total: WHO.bytes, done: true }),
        (e) => post({ type: "who-load", loaded, total: WHO.bytes, failed: e instanceof Error ? e.message : String(e) }),
      );
      return;
    }
    case "audio": {
      if (!vad || (!asr && !kulak)) return;
      for (const chunk of gate.next(m.chunk, segmenter.active)) await listen(chunk);
    }
  }
}

/** Bir ses parçasına bakar; cümle bittiyse yazıya çevirir. */
async function listen(chunk: Float32Array): Promise<void> {
  const samples = vadInput.next(chunk);
  const input = new ort.Tensor("float32", samples, [1, samples.length]);
  const { stateN, output } = await vad!.run({ input, sr: rate, state });
  state = stateN!;
  const speech = (output!.data as Float32Array)[0]!;
  gate.heard(chunk, speech);
  const audio = segmenter.push(chunk, speech);
  const t = performance.now();
  if (!audio) {
    // Türkçe model saniyenin çok altında çözer: konuşma durunca bak, cümle bitmişse hemen cevapla, bitmemişse sözünü kesme.
    const soFar = kulak && !patient && segmenter.atPause();
    if (!soFar) return;
    const text = await transcribe(soFar);
    const pause = pauseAfter(text);
    if (pause !== "done") return segmenter.wait(SILENCE[pause]);
    resetVad();
    return post({ type: "text", text, ms: performance.now() - t, of: ++sentence });
  }
  post({ type: "busy" });
  const text = await transcribe(audio);
  return post({ type: "text", text, ms: performance.now() - t, of: ++sentence });
}

// Mesajlar sırayla işlenir: ses parçalarının sırası ve VAD'nin iç durumu bozulmamalı.
let queue = Promise.resolve();
self.onmessage = (e: MessageEvent<SttIn>) => {
  queue = queue
    .then(() => handle(e.data))
    .catch((err) => post({ type: "error", message: err instanceof Error ? err.message : String(err), fatal: e.data.type === "load" }));
};
