/// <reference lib="webworker" />
import { AutoModel, Tensor, env, pipeline } from "@huggingface/transformers";
import mjsUrl from "onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url";
import wasmUrl from "onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url";
import type { AutomaticSpeechRecognitionPipeline, PreTrainedModel } from "@huggingface/transformers";
import { SAMPLE_RATE, Segmenter } from "./vad";

export type SttIn =
  | { type: "load"; model: "whisper-base" | "whisper-small"; device?: "wasm" | "webgpu"; dtype?: Record<string, string> }
  | { type: "language"; language: string }
  | { type: "audio"; chunk: Float32Array }
  | { type: "transcribe"; audio: Float32Array; id: number }
  | { type: "reset" };
export type SttOut =
  | { type: "progress"; loaded: number; total: number }
  | { type: "ready" }
  | { type: "speech" }
  | { type: "busy" }
  | { type: "text"; text: string; ms: number; id?: number }
  | { type: "error"; message: string; fatal: boolean };

const post = (m: SttOut) => self.postMessage(m);

let vad: PreTrainedModel | undefined;
let asr: AutomaticSpeechRecognitionPipeline | undefined;
let language = "turkish";
let state: Tensor | undefined;
const rate = new Tensor("int64", BigInt64Array.from([BigInt(SAMPLE_RATE)]), []);
const segmenter = new Segmenter(() => post({ type: "speech" }));

function resetVad(): void {
  state = new Tensor("float32", new Float32Array(2 * 1 * 128), [2, 1, 128]);
  segmenter.reset();
}

async function load(model: string, device: "wasm" | "webgpu" = "wasm", dtype: Record<string, string> = { encoder_model: "q8", decoder_model_merged: "q8" }): Promise<void> {
  env.allowLocalModels = false;
  const wasm = env.backends.onnx.wasm!;
  // Uygulamayla gelen dosyaları kullan; yoksa kütüphane CDN'den indirmeye çalışır.
  // .mjs ayrı dosya olmalı: işlemci iş parçacıkları onu yeniden yükler, bu dosyayı yüklerlerse kilitlenirler.
  env.useWasmCache = false;
  wasm.wasmPaths = { mjs: new URL(mjsUrl, self.location.href).href, wasm: new URL(wasmUrl, self.location.href).href };
  wasm.numThreads = self.crossOriginIsolated ? Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1)) : 1;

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

  vad ??= await AutoModel.from_pretrained("onnx-community/silero-vad", {
    config: { model_type: "custom" } as any,
    dtype: "fp32",
    device: "wasm",
    progress_callback,
  });
  await asr?.dispose();
  asr = (await pipeline("automatic-speech-recognition", `onnx-community/${model}`, {
    dtype: dtype as any,
    device,
    progress_callback,
  })) as AutomaticSpeechRecognitionPipeline;
  resetVad();
}

async function transcribe(audio: Float32Array): Promise<string> {
  const out = await asr!(audio, { language, task: "transcribe", max_new_tokens: 200 } as any);
  return (Array.isArray(out) ? out.map((o) => o.text).join(" ") : out.text).trim();
}

async function handle(m: SttIn): Promise<void> {
  switch (m.type) {
    case "load":
      await load(m.model, m.device, m.dtype);
      return post({ type: "ready" });
    case "language":
      language = m.language;
      return;
    case "reset":
      return resetVad();
    case "transcribe": {
      const t = performance.now();
      const text = await transcribe(m.audio);
      return post({ type: "text", text, ms: performance.now() - t, id: m.id });
    }
    case "audio": {
      if (!vad || !asr) return;
      const input = new Tensor("float32", m.chunk, [1, m.chunk.length]);
      const { stateN, output } = await (vad as any)({ input, sr: rate, state });
      state = stateN;
      const audio = segmenter.push(m.chunk, output.data[0]);
      if (!audio) return;
      post({ type: "busy" });
      const t = performance.now();
      const text = await transcribe(audio);
      return post({ type: "text", text, ms: performance.now() - t });
    }
  }
}

// Mesajlar sırayla işlenir: ses parçalarının sırası ve VAD'nin iç durumu bozulmamalı.
let queue = Promise.resolve();
self.onmessage = (e: MessageEvent<SttIn>) => {
  queue = queue
    .then(() => handle(e.data))
    .catch((err) => post({ type: "error", message: err instanceof Error ? err.message : String(err), fatal: e.data.type === "load" }));
};
