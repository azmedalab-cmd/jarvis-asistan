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
    const base = { baseOptions: { modelAssetBuffer: bytes, delegate: "CPU" as const }, runningMode: "VIDEO" as const };
    if (look === "hands") hands = await HandLandmarker.createFromOptions(wasm, { ...base, numHands: 2, minHandDetectionConfidence: 0.6, minTrackingConfidence: 0.55 });
    else if (look === "face") face = await FaceLandmarker.createFromOptions(wasm, { ...base, numFaces: 1, outputFaceBlendshapes: true });
    else things = await ObjectDetector.createFromOptions(wasm, { ...base, scoreThreshold: 0.3, maxResults: 25 });
  }
}

const SMALL = { width: 80, height: 45 };
const small = new OffscreenCanvas(SMALL.width, SMALL.height).getContext("2d", { willReadFrequently: true })!;
let before: Uint8Array | undefined;

function motion(frame: VideoFrame): number {
  small.drawImage(frame, 0, 0, SMALL.width, SMALL.height);
  const { data } = small.getImageData(0, 0, SMALL.width, SMALL.height);
  const now = new Uint8Array(SMALL.width * SMALL.height);
  for (let i = 0; i < now.length; i++) now[i] = (data[i * 4]! * 77 + data[i * 4 + 1]! * 150 + data[i * 4 + 2]! * 29) >> 8;
  const moved = before ? motionBetween(before, now) : 0;
  before = now;
  return moved;
}

function look({ frame, looks, at }: Extract<ToVision, { type: "frame" }>): Sight {
  const started = performance.now();
  const width = frame.displayWidth;
  const height = frame.displayHeight;
  const sight: Sight = { type: "sight", at, aspect: width / height, took: 0 };
  if (looks.includes("motion")) sight.motion = motion(frame);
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
  try {
    post(look(data));
  } catch (e) {
    problem(e);
  } finally {
    data.frame.close();
  }
};
