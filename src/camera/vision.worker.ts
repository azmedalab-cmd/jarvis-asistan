/// <reference lib="webworker" />
import loader from "@mediapipe/tasks-vision/vision_wasm_module_internal.js?url";
import binary from "@mediapipe/tasks-vision/vision_wasm_module_internal.wasm?url";
import { FaceLandmarker, HandLandmarker, ObjectDetector, PoseLandmarker } from "@mediapipe/tasks-vision";
import { cached } from "../voice/download";
import { HeadTrail, thumb, type HeadSeen } from "./gaze";
import type { Box, Point } from "./hands";
import { headOf, motionBetween, Usual, type FaceReading, type Found } from "./see";
import { mark } from "../i18n/mark";

/**
 * Görüntü yalnızca bu işçide işlenir: hiçbir yere gönderilmez ve saklanmaz.
 * Her model kendi işçisinde çalışır; yavaş olan (eşyalar) eli izlemeyi bekletmesin.
 * hands iki el arar: tek el görünürken bile ikincisini her karede yeniden aradığı için kare başına ~100 ms sürer.
 * hand bulunan tek eli izler (~37 ms); imleci gezdirirken bu kullanılır.
 * body bütün vücuttur; yalnızca onu isteyen ekran açıkken yüklenir.
 */
export type Model = "hands" | "hand" | "body" | "face" | "things";
export type Look = Model | "motion";
export type ToVision = { type: "load"; look: Model; cpu: boolean } | { type: "frame"; frame: VideoFrame; looks: Look[]; at: number; came: number; head?: HeadSeen | undefined; trail?: boolean | undefined };
export interface Sight {
  type: "sight";
  at: number;
  /** Görüntünün kameradan geldiği an; `at` ise ona bakılmaya başlanan andır. */
  came: number;
  aspect: number;
  /** İşlemenin sürdüğü süre (ms) */
  took: number;
  hands?: Point[][];
  /** Modelin her ele verdiği puan (0-1) */
  scores?: number[];
  /** Aynı ellerin metre olarak noktaları; parmak açıları kameranın bakışından etkilenmez. */
  world?: Point[][];
  /** Kullanıcının kendi sağ ya da sol eli */
  sides?: { side: "left" | "right"; score: number }[];
  /** El, tek ele bakan modelden geldi */
  solo?: boolean;
  /** Yüz yoksa `null` */
  face?: FaceReading | null;
  things?: (Found & { box: Box })[];
  /** Vücut yoksa `null` */
  body?: { points: (Point & { seen: number })[]; world: Point[] } | null;
  motion?: number;
  /** Alışılmamış kıpırtı görülen parçaların sayısı; `motion` ile gelir. */
  fresh?: number;
  /** Desenle izlenen başın ortası; `motion` bakışında gelir. */
  head?: { x: number; y: number } | undefined;
}
export type FromVision = Sight | { type: "loaded"; look: Model } | { type: "progress"; look: Model; got: number } | { type: "error"; message: string };

const MODELS = "https://storage.googleapis.com/mediapipe-models/";
const HAND = "hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
const FILES: Record<Model, string> = {
  hands: HAND,
  hand: HAND,
  face: "face_landmarker/face_landmarker/float16/1/face_landmarker.task",
  body: "pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
  things: "object_detector/efficientdet_lite2/int8/1/efficientdet_lite2.tflite",
};

// Kütüphane, kullanım istatistiklerini Google'a göndermek ister. Bu işçi model dosyaları dışında hiçbir adrese bağlanmaz.
const realFetch = self.fetch.bind(self);
self.fetch = (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input), self.location.href);
  return url.origin === self.location.origin || url.protocol === "blob:" || url.href.startsWith(MODELS) ? realFetch(input, init) : Promise.reject(new TypeError(mark("Bu adrese bağlantı kapalı.")));
};

const post = (m: FromVision) => self.postMessage(m);
/** Bir işçide yalnızca biri yüklenir. */
let hands: HandLandmarker | undefined;
let face: FaceLandmarker | undefined;
let body: PoseLandmarker | undefined;
let things: ObjectDetector | undefined;

async function load(look: Model, cpu: boolean): Promise<void> {
  if (hands || face || body || things) return;
  let got = 0;
  const bytes = await cached("jarvis-kamera", MODELS + FILES[look], (n) => post({ type: "progress", look, got: (got += n) })).catch(() => {
    throw new Error(mark("Kamera dosyaları indirilemedi. İnternet bağlantısını kontrol edin."));
  });
  // Ekran kartı kurulamazsa ikinci deneme yapılır; aynı modül iki kez içe aktarılamadığı için adresi farklı olmalı.
  let tries = 0;
  const wasm = () => ({ wasmLoaderPath: `${loader}?${tries++}`, wasmBinaryPath: binary });
  const base = (delegate: "GPU" | "CPU") => ({ baseOptions: { modelAssetBuffer: bytes.slice(), delegate }, runningMode: "VIDEO" as const });
  // İki el aranır: biri faredeyken havadaki öbür el de bulunabilsin, iki elle yakınlaştırılabilsin.
  if (look === "hands" || look === "hand") hands = await fastest((d) => HandLandmarker.createFromOptions(wasm(), { ...base(d), numHands: look === "hands" ? 2 : 1, minHandDetectionConfidence: 0.5, minTrackingConfidence: 0.5 }));
  else if (look === "face") face = await fastest((d) => FaceLandmarker.createFromOptions(wasm(), { ...base(d), numFaces: 1, outputFaceBlendshapes: true }), cpu);
  else if (look === "body") body = await fastest((d) => PoseLandmarker.createFromOptions(wasm(), { ...base(d), numPoses: 1 }));
  else {
    things = await ObjectDetector.createFromOptions(wasm(), { ...base("CPU"), scoreThreshold: 0.3, maxResults: 25 });
    things.detectForVideo(blank(), 1);
  }
}

const blank = () => {
  const canvas = new OffscreenCanvas(64, 64);
  canvas.getContext("2d");
  return canvas;
};

/** Ekran kartı bu laptopta işlemciden 2-4 kat hızlıdır. İlk kare hazırlık istediğinden boş bir resimle burada ısıtılır. */
async function fastest<T extends { detectForVideo(image: OffscreenCanvas, at: number): unknown }>(make: (delegate: "GPU" | "CPU") => Promise<T>, cpu = false): Promise<T> {
  for (const delegate of cpu ? (["CPU"] as const) : (["GPU", "CPU"] as const)) {
    try {
      const task = await make(delegate);
      task.detectForVideo(blank(), 1);
      return task;
    } catch (e) {
      if (delegate === "CPU") throw e;
    }
  }
  throw new Error(mark("Kamera modeli başlatılamadı."));
}

const SMALL = { width: 80, height: 45 };
/** Hareket, en az bu kadar arayla gelen iki kareden ölçülür; baş daha sık izlenirken yavaş kıpırtı gözden kaçmasın. */
const MOTION_MS = 170;
/** Son kareler: kalkan el hemen fark edilsin diye alışılmamış kıpırtı her bakışta, bu kadar önceki kareyle karşılaştırılır. */
let recent: { gray: Uint8Array; at: number }[] = [];
let motionAt = -Infinity;
let raw = new Uint8Array(0);
const trail = new HeadTrail();
const usual = new Usual(SMALL.width, SMALL.height);

/** Karenin parlaklık katmanı doğrudan okunur; tuvale çizip geri okumak bunun yüzlerce katı sürüyor. */
async function motion(frame: VideoFrame, came: number, seen?: HeadSeen, tracking = false): Promise<Pick<Sight, "motion" | "fresh" | "head">> {
  const size = frame.allocationSize();
  if (raw.length !== size) raw = new Uint8Array(size);
  const [plane] = await frame.copyTo(raw);
  // Kameralar parlaklığı ayrı katmanda verir (I420, NV12); renkli biçimlerde yeşil kanal yeterlidir.
  const step = /^(RGB|BGR)/.test(frame.format ?? "") ? 4 : 1;
  const { width, height } = frame.visibleRect!;
  // Kimse yokken baş izlenmez.
  const head = tracking ? trail.step(thumb(raw, { offset: plane!.offset + (step > 1 ? 1 : 0), stride: plane!.stride }, step, width, height), came, seen) : undefined;
  const now = new Uint8Array(SMALL.width * SMALL.height);
  for (let y = 0, i = 0; y < SMALL.height; y++) {
    const row = plane!.offset + Math.floor(((y + 0.5) * height) / SMALL.height) * plane!.stride;
    for (let x = 0; x < SMALL.width; x++) now[i++] = raw[row + Math.floor(((x + 0.5) * width) / SMALL.width) * step + (step > 1 ? 1 : 0)]!;
  }
  const last = recent.at(-1);
  const before = recent.findLast((r) => came - r.at >= MOTION_MS);
  recent = [...(before ? [before] : []), ...recent.filter((r) => came - r.at < MOTION_MS), { gray: now, at: came }];
  const fresh = before ? usual.update(before.gray, now, Math.min(1, (came - last!.at) / MOTION_MS)) : 0;
  // Hareketin kendisi art arda sayılır (nöbet, masadan kalkma); aynı kıpırtı iki kez sayılmasın.
  if (came - motionAt < MOTION_MS) return { fresh, head };
  motionAt = came;
  return { motion: before ? motionBetween(before.gray, now) : 0, fresh, head };
}

const plain = ({ x, y, z }: Point): Point => ({ x, y, z });

async function look({ frame, looks, at, came, head, trail: tracking }: Extract<ToVision, { type: "frame" }>): Promise<Sight> {
  const started = performance.now();
  const width = frame.displayWidth;
  const height = frame.displayHeight;
  const aspect = width / height;
  const sight: Sight = { type: "sight", at, came, aspect, took: 0 };
  if (looks.includes("motion")) Object.assign(sight, await motion(frame, came, head, tracking));
  if ((looks.includes("hands") || looks.includes("hand")) && hands) {
    const found = hands.detectForVideo(frame, at);
    sight.hands = found.landmarks.map((h) => h.map(plain));
    sight.scores = found.handedness.map((h) => h[0]?.score ?? 0);
    sight.world = found.worldLandmarks.map((h) => h.map(plain));
    sight.sides = found.handedness.map((h) => ({ side: h[0]?.categoryName === "Left" ? "left" : "right", score: h[0]?.score ?? 0 }));
  }
  if (looks.includes("hand")) sight.solo = true;
  if (looks.includes("face") && face) {
    const found = face.detectForVideo(frame, at);
    const shapes = found.faceBlendshapes[0]?.categories;
    const points = found.faceLandmarks[0];
    sight.face = shapes && points ? { shapes: Object.fromEntries(shapes.map((c) => [c.categoryName, c.score])), ...headOf(points, aspect) } : null;
  }
  if (looks.includes("body") && body) {
    const found = body.detectForVideo(frame, at);
    const points = found.landmarks[0];
    const world = found.worldLandmarks[0];
    sight.body = points && world ? { points: points.map((p) => ({ ...plain(p), seen: p.visibility })), world: world.map(plain) } : null;
    found.close();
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
  if (data.type === "load") return void load(data.look, data.cpu).then(() => post({ type: "loaded", look: data.look }), problem);
  void look(data).then(post, problem).finally(() => data.frame.close());
};
