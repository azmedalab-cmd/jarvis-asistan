import { pickMic } from "./mics";
import { onDevices } from "./output";
import { Chunker, Resampler } from "./resample";
import { CHUNK, SAMPLE_RATE } from "./vad";
import type { Hearing } from "../core/repair";
import type { Settings } from "../core/types";
import type { SttIn, SttModel, SttOut } from "./stt.worker";
import type { Heard } from "./who";
import { t } from "../i18n";

/** Cihazda çalışacak model: Türkçenin kendine özel, daha hızlı ve doğru bir modeli var. */
export const localModel = (s: Pick<Settings, "lang" | "sttEngine">): SttModel =>
  s.lang === "tr" ? "kulak" : s.sttEngine === "whisper-small" ? "whisper-small" : "whisper-base";

export type Again = (expected: string[]) => Promise<Hearing[]>;
/** Sözü söyleyenin sesi; bilinemiyorsa `null`. `learn`: öğrenmek için sözün tamamına bakar. */
export type Who = (learn?: boolean) => Promise<Heard | null>;
const NOTHING_ELSE: Again = async () => [];
const AGAIN_MS = 3000;

export interface ListenerEvents {
  /** `again`: anlaşılmazsa aynı sese bir daha bakar ve diğer olasılıkları getirir. `who`: söyleyenin sesi; cihazda tanıma yoksa verilmez. */
  onText(text: string, again: Again, who?: Who): void;
  onSpeech(): void;
  onLevel(level: number): void;
  /** Tek seferlik hata; dinleme sürer. */
  onError(message: string): void;
  /** Dinleme durdu. `retry`: kendiliğinden yeniden denenebilir. */
  onLost(message: string, retry: boolean): void;
}

/** `retry`: sorun geçici olabilir (mikrofon takılı değil ya da meşgul). */
export class MicError extends Error {
  constructor(
    message: string,
    readonly retry: boolean,
  ) {
    super(message);
  }
}

export interface Listener {
  /** Dinlenen mikrofonun adı; bilinmiyorsa boş */
  readonly device: string;
  start(): Promise<void>;
  stop(): void;
  /** Asistan konuşurken kendi sesini duymasın diye. */
  setMuted(muted: boolean): void;
  setLanguage(lang: { locale: string; whisper: string }): void;
  /** Beklenen adlar; destekleyen motorlarda doğruluğu artırır. */
  setHints?(text: string): void;
}

const micMessage = (e: unknown): string => {
  const name = e instanceof DOMException ? e.name : "";
  if (name === "NotAllowedError") return t("Mikrofon izni verilmedi. Yazarak devam edebilirsiniz.");
  if (name === "NotFoundError" || name === "OverconstrainedError") return t("Mikrofon bulunamadı. Yazarak devam edebilirsiniz.");
  if (name === "NotReadableError") return t("Mikrofon başka bir uygulama tarafından kullanılıyor.");
  return t`Mikrofon açılamadı: ${e instanceof Error ? e.message : String(e)}`;
};

const devices = async () => (await navigator.mediaDevices.enumerateDevices().catch(() => [])) ?? [];

export const baseUrl = () => new URL("./", document.baseURI).href;

/** Whisper modelini barındıran işçi; model bir kez yüklenir ve dinleme açılıp kapansa da bellekte kalır. */
export class WhisperEngine {
  private worker?: Worker;
  private model = "";
  private loading?: Promise<void>;
  onMessage: (m: SttOut) => void = () => {};

  load(model: SttModel, onProgress: (ratio: number) => void): Promise<void> {
    if (this.model === model && this.loading) return this.loading;
    // Kütüphanenin belleği küçülmez: dil değişince eski modelin yeri ancak işçiyle birlikte geri gelir.
    this.unload();
    this.model = model;
    this.worker = new Worker(new URL("./stt.worker.ts", import.meta.url), { type: "module" });
    const worker = this.worker;
    this.loading = new Promise<void>((resolve, reject) => {
      worker.onmessage = (e: MessageEvent<SttOut>) => {
        const m = e.data;
        if (m.type === "progress") onProgress(m.total ? m.loaded / m.total : 0);
        else if (m.type === "ready") resolve();
        else if (m.type === "error" && m.fatal) {
          this.model = "";
          this.loading = undefined;
          reject(new Error(t(m.message)));
        } else this.onMessage(m);
      };
      this.send({ type: "load", model });
    });
    return this.loading;
  }

  /** Ses tanıma işçisinde kişi tanıma modelini hazırlar; ilk seferinde indirir. */
  loadWho(onProgress: (ratio: number) => void): Promise<void> {
    return new Promise((resolve, reject) => {
      const { worker } = this;
      if (!worker) return reject(new Error(t("Önce mikrofonu açın.")));
      const take = ({ data: m }: MessageEvent<SttOut>) => {
        if (m.type !== "who-load") return;
        onProgress(Math.min(1, m.loaded / m.total));
        if (!m.done && m.failed === undefined) return;
        worker.removeEventListener("message", take);
        if (m.done) resolve();
        else reject(new Error(t(m.failed!)));
      };
      worker.addEventListener("message", take);
      this.send({ type: "who-load" });
    });
  }

  /** Modeli bellekten çıkarır; sıradaki `load` onu bu cihazdaki kopyadan yeniden yükler. */
  unload(): void {
    this.worker?.terminate();
    this.worker = this.loading = undefined;
    this.model = "";
  }

  send(m: SttIn, transfer: Transferable[] = []): void {
    this.worker?.postMessage(m, transfer);
  }
}

const SILENT_STREAM_MS = 12_000;
/** Bu kadar parça (~20 sn) boyunca tek bir ses kırıntısı bile gelmezse mikrofon kapalı ya da sessizdedir. */
const DEAD_CHUNKS = 625;
/** Velmor susar susmaz söylenen sözün başı: kapalıyken gelen son ~160 ms, açılınca işlenir. */
const HELD_CHUNKS = 5;

interface TrackReader {
  read(): Promise<{ done: boolean; value?: AudioData }>;
  cancel(): Promise<void>;
}
type TrackProcessor = new (o: { track: MediaStreamTrack; maxBufferSize: number }) => { readable: { getReader(): TrackReader } };

/** Bilgisayar meşgulken bekletilebilecek ses: ~4 sn (10 ms'lik parçalar) */
const WAITING_PIECES = 400;

/**
 * Mikrofonu arada ses hattı olmadan okur (Chromium). AudioContext varsayılan olarak hoparlörün saatiyle ilerler; bilgisayar
 * meşgulken o saat geride kalıyor ve mikrofon sesinin yarısından çoğu sessizce kayboluyordu. Burada kayıp olmaz, yalnızca beklenir.
 */
function readTrack(track: MediaStreamTrack, onChunk: (chunk: Float32Array) => void): (() => void) | null {
  const Processor = (globalThis as { MediaStreamTrackProcessor?: TrackProcessor }).MediaStreamTrackProcessor;
  if (!Processor) return null;
  const reader = new Processor({ track, maxBufferSize: WAITING_PIECES }).readable.getReader();
  const chunker = new Chunker(CHUNK, onChunk);
  let resampler: Resampler | undefined;
  let rate = 0;
  let stopped = false;
  void (async () => {
    while (!stopped) {
      const { done, value } = await reader.read();
      if (done || !value) return;
      const samples = new Float32Array(value.numberOfFrames);
      value.copyTo(samples, { planeIndex: 0, format: "f32-planar" });
      if (value.sampleRate !== rate) resampler = new Resampler((rate = value.sampleRate), SAMPLE_RATE);
      value.close();
      if (!stopped) chunker.push(resampler!.push(samples));
    }
  })().catch((e) => console.warn("Mikrofon okunamadı:", e));
  return () => {
    stopped = true;
    void reader.cancel().catch(() => {});
  };
}

/** Doğrudan okuma yoksa: hoparlörün saatine bağlı olmayan ses hattı. */
function quietContext(): AudioContext {
  const options = { sampleRate: SAMPLE_RATE, sinkId: { type: "none" } } as AudioContextOptions;
  try {
    return new AudioContext(options);
  } catch {
    return new AudioContext({ sampleRate: SAMPLE_RATE });
  }
}

export class WhisperListener implements Listener {
  device = "";
  private micId = "";
  private dead = 0;
  private held: Float32Array[] = [];
  private offDevices?: () => void;
  private lastChunk = 0;
  private watchdog?: ReturnType<typeof setInterval>;
  private stopReading?: () => void;
  private stream?: MediaStream;
  private muted = false;

  constructor(
    private engine: WhisperEngine,
    private deviceId: string,
    private events: ListenerEvents,
  ) {}

  async start(): Promise<void> {
    await this.open();
    this.engine.onMessage = (m) => {
      if (m.type === "text") this.events.onText(m.text, (expected) => this.again(m.of, expected), (learn = false) => this.who(m.of, learn));
      else if (m.type === "who") this.asked.get(m.of)?.(m.heard);
      else if (m.type === "again") this.waiting.get(m.of)?.(m.list);
      else if (m.type === "speech") this.events.onSpeech();
      else if (m.type === "error") this.events.onError(t(m.message));
    };
    this.engine.send({ type: "reset" });
    // Bilgisayar uykudan dönünce ya da sürücü takılınca akış hata vermeden susabiliyor.
    this.lastChunk = Date.now();
    this.watchdog = setInterval(() => {
      if (Date.now() - this.lastChunk > SILENT_STREAM_MS) this.events.onLost(t("Mikrofondan ses gelmiyor."), true);
    }, 5000);
    this.offDevices = onDevices(() => void this.follow());
  }

  /** Seçili mikrofon geri takılınca ya da Windows'un varsayılanı değişince ona geçer. */
  private async follow(): Promise<void> {
    const best = pickMic(this.deviceId, await devices());
    if (!this.stream || !best.label || (best.id === this.micId && best.label === this.device)) return;
    this.closeStream();
    await this.open().catch((e: Error) => this.offDevices && this.events.onLost(e.message, true));
    // Geçiş sürerken kullanıcı mikrofonu kapattıysa yenisi de açık kalmasın.
    if (!this.offDevices) this.closeStream();
  }

  private async open(): Promise<void> {
    const mic = pickMic(this.deviceId, await devices());
    try {
      const audio = (deviceId?: string): MediaStreamConstraints => ({
        audio: {
          deviceId: deviceId ? { exact: deviceId } : undefined,
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      this.stream = await navigator.mediaDevices.getUserMedia(audio(mic.id)).catch((e) => {
        // Seçilen mikrofon açılamıyorsa varsayılana dön.
        if (mic.id && e instanceof DOMException && e.name !== "NotAllowedError") return navigator.mediaDevices.getUserMedia(audio());
        throw e;
      });
    } catch (e) {
      throw new MicError(micMessage(e), !(e instanceof DOMException && e.name === "NotAllowedError"));
    }
    const track = this.stream.getAudioTracks()[0]!;
    track.onended = () => {
      this.events.onLost(t("Mikrofon bağlantısı kesildi."), true);
    };
    this.micId = mic.id;
    this.device = mic.label && track.label.endsWith(mic.label) ? mic.label : track.label;
    this.dead = 0;
    const onChunk = (chunk: Float32Array) => {
      this.lastChunk = Date.now();
      let sum = 0;
      for (let i = 0; i < CHUNK; i++) sum += chunk[i]! * chunk[i]!;
      this.events.onLevel(this.muted ? 0 : Math.min(1, Math.sqrt(sum / CHUNK) * 6));
      this.dead = sum ? 0 : this.dead + 1;
      if (this.dead === DEAD_CHUNKS) this.warnDead();
      if (!this.muted) return this.engine.send({ type: "audio", chunk }, [chunk.buffer]);
      this.held.push(chunk);
      if (this.held.length > HELD_CHUNKS) this.held.shift();
    };
    this.stopReading = readTrack(track, onChunk) ?? (await this.readByContext(this.stream, onChunk));
  }

  private static warned = new Set<string>();
  private warnDead(): void {
    const name = this.device || t("Mikrofon");
    if (WhisperListener.warned.has(name)) return;
    WhisperListener.warned.add(name);
    this.events.onError(t`${name}: hiç ses gelmiyor. Kapalı ya da sessizde olabilir; başka bir mikrofonu Ayarlar, Ses bölümünden seçebilirsiniz.`);
  }

  private async readByContext(stream: MediaStream, onChunk: (chunk: Float32Array) => void): Promise<() => void> {
    const ctx = quietContext();
    await ctx.audioWorklet.addModule(new URL("capture-worklet.js", baseUrl()));
    const node = new AudioWorkletNode(ctx, "capture", { numberOfOutputs: 0 });
    ctx.createMediaStreamSource(stream).connect(node);
    node.port.onmessage = (e: MessageEvent<Float32Array>) => onChunk(e.data);
    return () => {
      node.port.onmessage = null;
      void ctx.close();
    };
  }

  private waiting = new Map<number, (list: Hearing[]) => void>();
  private again(of: number, expected: string[]): Promise<Hearing[]> {
    return new Promise<Hearing[]>((resolve) => {
      this.waiting.set(of, resolve);
      // İşçi yanıt vermezse (dinleme kapandı, model değişti) cevap beklemesin.
      setTimeout(resolve, AGAIN_MS, []);
      this.engine.send({ type: "again", of, expected });
    }).finally(() => this.waiting.delete(of));
  }

  private asked = new Map<number, (heard: Heard | null) => void>();
  private who(of: number, learn: boolean): Promise<Heard | null> {
    return new Promise<Heard | null>((resolve) => {
      this.asked.set(of, resolve);
      setTimeout(resolve, learn ? 3 * AGAIN_MS : AGAIN_MS, null);
      this.engine.send({ type: "who", of, learn });
    }).finally(() => this.asked.delete(of));
  }

  stop(): void {
    clearInterval(this.watchdog);
    this.offDevices?.();
    this.offDevices = undefined;
    this.closeStream();
    this.events.onLevel(0);
  }

  private closeStream(): void {
    this.stream?.getTracks().forEach((t) => {
      t.onended = null;
      t.stop();
    });
    this.stopReading?.();
    this.stopReading = undefined;
    this.stream = undefined;
  }

  setMuted(muted: boolean): void {
    if (muted && !this.muted) this.engine.send({ type: "reset" });
    this.muted = muted;
    for (const chunk of this.held.splice(0)) if (!muted) this.engine.send({ type: "audio", chunk }, [chunk.buffer]);
  }

  setLanguage(lang: { whisper: string }): void {
    this.engine.send({ type: "language", language: lang.whisper });
  }

  setHints(text: string): void {
    this.engine.send({ type: "hints", text });
  }
}

interface SpeechRecognitionLike extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  abort(): void;
  onresult: ((e: any) => void) | null;
  onerror: ((e: any) => void) | null;
  onend: (() => void) | null;
  onspeechstart: (() => void) | null;
}

const recognitionClass = (): (new () => SpeechRecognitionLike) | undefined =>
  (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;

export const browserSpeechAvailable = () => !!recognitionClass();

/** Telefonda tarayıcının kendi ses tanıması: indirme gerektirmez, Türkçesi iyidir. */
export class BrowserListener implements Listener {
  readonly device = "";
  private rec?: SpeechRecognitionLike;
  private active = false;
  private muted = false;
  private locale = "tr-TR";
  private failures = 0;

  constructor(private events: ListenerEvents) {}

  async start(): Promise<void> {
    if (!recognitionClass()) throw new Error(t("Bu tarayıcı ses tanımayı desteklemiyor. Yazarak devam edebilir ya da Chrome/Safari kullanabilirsiniz."));
    this.active = true;
    this.failures = 0;
    this.open();
  }

  private open(): void {
    if (!this.active || this.muted || this.rec) return;
    const rec = new (recognitionClass()!)();
    this.rec = rec;
    rec.lang = this.locale;
    rec.continuous = true;
    rec.interimResults = false;
    rec.onspeechstart = () => {
      this.events.onSpeech();
      this.events.onLevel(0.5);
    };
    rec.onresult = (e) => {
      this.failures = 0;
      this.events.onLevel(0.1);
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) this.events.onText(e.results[i][0].transcript, NOTHING_ELSE);
      }
    };
    rec.onerror = (e) => {
      if (e.error === "no-speech" || e.error === "aborted") return;
      this.failures++;
      if (e.error === "not-allowed" || e.error === "service-not-allowed" || e.error === "audio-capture" || this.failures >= 3) {
        const network = e.error === "network";
        this.events.onLost(network ? t("Ses tanıma için internet gerekiyor.") : t("Mikrofona erişilemiyor. Yazarak devam edebilirsiniz."), network);
      }
    };
    rec.onend = () => {
      if (this.rec === rec) this.rec = undefined;
      // Tarayıcı bir süre sonra dinlemeyi kendisi bitirir; açık kaldığı sürece yeniden başlat.
      if (this.active && !this.muted) setTimeout(() => this.open(), 250);
    };
    try {
      rec.start();
    } catch {
      this.rec = undefined;
      setTimeout(() => this.open(), 500);
    }
  }

  private close(): void {
    const rec = this.rec;
    this.rec = undefined;
    rec?.abort();
    this.events.onLevel(0);
  }

  stop(): void {
    this.active = false;
    this.close();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) this.close();
    else this.open();
  }

  setLanguage(lang: { locale: string }): void {
    if (this.locale === lang.locale) return;
    this.locale = lang.locale;
    if (this.rec) this.close(), this.open();
  }
}
