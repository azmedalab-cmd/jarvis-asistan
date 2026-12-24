/// <reference lib="webworker" />
import loader from "@mediapipe/tasks-vision/vision_wasm_module_internal.js?url";
import binary from "@mediapipe/tasks-vision/vision_wasm_module_internal.wasm?url";
import { FaceLandmarker, HandLandmarker, ObjectDetector } from "@mediapipe/tasks-vision";
import { cached } from "../voice/download";
import type { Box, Point } from "./hands";
import { expressionOf, motionBetween, type Expression, type Found } from "./see";

/** Görüntü yalnızca bu işçide işlenir: hiçbir yere gönderilmez ve saklanmaz. */
export type Look = "hands" | "face" | "things" | "motion";
export type ToVision = { type: "load"; looks: Look[] } | { type: "frame"; frame: VideoFrame; looks: Look[]; at: number };
export interface Sight {
  type: "sight";
  at: number;
  aspect: number;
  /** İşlemenin sürdüğü süre (ms) */
  took: number;
  hands?: Point[][];
  /** Yüz yoksa `null` */
  face?: Expression | null;
  things?: (Found & { box: Box })[];
  motion?: number;
}
export type FromVision = Sight | { type: "loaded" } | { type: "progress"; ratio: number } | { type: "error"; message: string };

const MODELS = "https://storage.googleapis.com/mediapipe-models/";
const FILES: Partial<Record<Look, [string, number]>> = {
  hands: ["hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task", 7_819_105],
  face: ["face_landmarker/face_landmarker/float16/1/face_landmarker.task", 3_758_596],
  things: ["object_detector/efficientdet_lite2/int8/1/efficientdet_lite2.tflite", 7_515_971],
};

// Kütüphane, kullanım istatistiklerini Google'a göndermek ister. Bu işçi model dosyaları dışında hiçbir adrese bağlanmaz.
const realFetch = self.fetch.bind(self);
self.fetch = (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input), self.location.href);
  return url.origin === self.location.origin || url.protocol === "blob:" || url.href.startsWith(MODELS) ? realFetch(input, init) : Promise.reject(new TypeError("Bu adrese bağlantı kapalı."));
};

const post = (m: FromVision) => self.postMessage(m);
let hands: HandLandmarker | undefined;
let face: FaceLandmarker | undefined;
let things: ObjectDetector | undefined;
let loading = Promise.resolve();
let files = 0;

async function load(looks: Look[]): Promise<void> {
  const ready = new Set<Look>([hands && "hands", face && "face", things && "things"].filter((x) => !!x) as Look[]);
  const need = looks.filter((x) => FILES[x] && !ready.has(x));
  const total = need.reduce((sum, x) => sum + FILES[x]![1], 0);
  let got = 0;
  for (const look of need) {
    const bytes = await cached("jarvis-kamera", MODELS + FILES[look]![0], (n) => post({ type: "progress", ratio: Math.min(1, (got += n) / total) })).catch(() => {
      throw new Error("Kamera dosyaları indirilemedi. İnternet bağlantısını kontrol edin.");
    });
    // Her model kendi örneğini kurar; aynı modül iki kez içe aktarılamadığı için adresi farklı olmalı.
    const wasm = { wasmLoaderPath: `${loader}?${files++}`, wasmBinaryPath: binary };
    const base = (delegate: "GPU" | "CPU") => ({ baseOptions: { modelAssetBuffer: bytes, delegate }, runningMode: "VIDEO" as const });
    // İki el aranır: biri faredeyken havadaki öbür el de bulunabilsin.
    if (look === "hands") hands = await fastest((d) => HandLandmarker.createFromOptions(wasm, { ...base(d), numHands: 2, minHandDetectionConfidence: 0.5, minTrackingConfidence: 0.5 }));
    else if (look === "face") face = await fastest((d) => FaceLandmarker.createFromOptions(wasm, { ...base(d), numFaces: 1, outputFaceBlendshapes: true }));
    else {
      things = await ObjectDetector.createFromOptions(wasm, { ...base("CPU"), scoreThreshold: 0.3, maxResults: 25 });
      things.detectForVideo(blank(), 1);
    }
  }
}

const blank = () => {
  const canvas = new OffscreenCanvas(64, 64);
  canvas.getContext("2d");
  return canvas;
};

/** Ekran kartı bu laptopta işlemciden 2-4 kat hızlıdır. İlk kare hazırlık istediğinden boş bir resimle burada ısıtılır. */
async function fastest<T extends { detectForVideo(image: OffscreenCanvas, at: number): unknown }>(make: (delegate: "GPU" | "CPU") => Promise<T>): Promise<T> {
  for (const delegate of ["GPU", "CPU"] as const) {
    try {
      const task = await make(delegate);
      task.detectForVideo(blank(), 1);
      return task;
    } catch (e) {
      if (delegate === "CPU") throw e;
    }
  }
  throw new Error("Kamera modeli başlatılamadı.");
}

const SMALL = { width: 80, height: 45 };
let before: Uint8Array | undefined;
let raw = new Uint8Array(0);

/** Karenin parlaklık katmanı doğrudan okunur; tuvale çizip geri okumak bunun yüzlerce katı sürüyor. */
async function motion(frame: VideoFrame): Promise<number> {
  const size = frame.allocationSize();
  if (raw.length !== size) raw = new Uint8Array(size);
  const [plane] = await frame.copyTo(raw);
  // Kameralar parlaklığı ayrı katmanda verir (I420, NV12); renkli biçimlerde yeşil kanal yeterlidir.
  const step = /^(RGB|BGR)/.test(frame.format ?? "") ? 4 : 1;
  const { width, height } = frame.visibleRect!;
  const now = new Uint8Array(SMALL.width * SMALL.height);
  for (let y = 0, i = 0; y < SMALL.height; y++) {
    const row = plane!.offset + Math.floor(((y + 0.5) * height) / SMALL.height) * plane!.stride;
    for (let x = 0; x < SMALL.width; x++) now[i++] = raw[row + Math.floor(((x + 0.5) * width) / SMALL.width) * step + (step > 1 ? 1 : 0)]!;
  }
  const moved = before ? motionBetween(before, now) : 0;
  before = now;
  return moved;
}

async function look({ frame, looks, at }: Extract<ToVision, { type: "frame" }>): Promise<Sight> {
  const started = performance.now();
  const width = frame.displayWidth;
  const height = frame.displayHeight;
  const sight: Sight = { type: "sight", at, aspect: width / height, took: 0 };
  if (looks.includes("motion")) sight.motion = await motion(frame);
  if (looks.includes("hands") && hands) sight.hands = hands.detectForVideo(frame, at).landmarks.map((h) => h.map(({ x, y, z }) => ({ x, y, z })));
  if (looks.includes("face") && face) {
    const shapes = face.detectForVideo(frame, at).faceBlendshapes[0]?.categories;
    const scores = new Map(shapes?.map((c) => [c.categoryName, c.score]));
    sight.face = shapes ? expressionOf((name) => scores.get(name) ?? 0) : null;
  }
  if (looks.includes("things") && things) {
    sight.things = things.detectForVideo(frame, at).detections.flatMap((d) => {
      const c = d.categories[0];
      const b = d.boundingBox;
      return c && b ? [{ label: c.categoryName, score: c.score, box: { x: b.originX / width, y: b.originY / height, width: b.width / width, height: b.height / height } }] : [];
    });
  }
  sight.took = performance.now() - started;
  return sight;
}

const problem = (e: unknown) => post({ type: "error", message: e instanceof Error ? e.message : String(e) });

self.onmessage = ({ data }: MessageEvent<ToVision>) => {
  if (data.type === "load") {
    loading = loading.then(() => load(data.looks)).then(() => post({ type: "loaded" }), problem);
    return;
  }
  void look(data).then(post, problem).finally(() => data.frame.close());
};
