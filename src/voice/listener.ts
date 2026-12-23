import { CHUNK, SAMPLE_RATE } from "./vad";
import type { Settings } from "../core/types";
import type { SttIn, SttModel, SttOut } from "./stt.worker";

/** Cihazda çalışacak model: Türkçenin kendine özel, daha hızlı ve doğru bir modeli var. */
export const localModel = (s: Pick<Settings, "lang" | "sttEngine">): SttModel =>
  s.lang === "tr" ? "kulak" : s.sttEngine === "whisper-small" ? "whisper-small" : "whisper-base";

export interface ListenerEvents {
  onText(text: string): void;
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
  if (name === "NotAllowedError") return "Mikrofon izni verilmedi. Yazarak devam edebilirsiniz.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "Mikrofon bulunamadı. Yazarak devam edebilirsiniz.";
  if (name === "NotReadableError") return "Mikrofon başka bir uygulama tarafından kullanılıyor.";
  return `Mikrofon açılamadı: ${e instanceof Error ? e.message : String(e)}`;
};

export const baseUrl = () => new URL("./", document.baseURI).href;

/** Whisper modelini barındıran işçi; model bir kez yüklenir ve dinleme açılıp kapansa da bellekte kalır. */
export class WhisperEngine {
  private worker?: Worker;
  private model = "";
  private loading?: Promise<void>;
  onMessage: (m: SttOut) => void = () => {};

  load(model: SttModel, onProgress: (ratio: number) => void): Promise<void> {
    if (this.model === model && this.loading) return this.loading;
    this.model = model;
    this.worker ??= new Worker(new URL("./stt.worker.ts", import.meta.url), { type: "module" });
    const worker = this.worker;
    this.loading = new Promise<void>((resolve, reject) => {
      worker.onmessage = (e: MessageEvent<SttOut>) => {
        const m = e.data;
        if (m.type === "progress") onProgress(m.total ? m.loaded / m.total : 0);
        else if (m.type === "ready") resolve();
        else if (m.type === "error" && m.fatal) {
          this.model = "";
          this.loading = undefined;
          reject(new Error(m.message));
        } else this.onMessage(m);
      };
      this.send({ type: "load", model });
    });
    return this.loading;
  }

  send(m: SttIn, transfer: Transferable[] = []): void {
    this.worker?.postMessage(m, transfer);
  }
}

const SILENT_STREAM_MS = 12_000;

export class WhisperListener implements Listener {
  private lastChunk = 0;
  private watchdog?: ReturnType<typeof setInterval>;
  private ctx?: AudioContext;
  private stream?: MediaStream;
  private muted = false;

  constructor(
    private engine: WhisperEngine,
    private deviceId: string,
    private events: ListenerEvents,
  ) {}

  async start(): Promise<void> {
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
      this.stream = await navigator.mediaDevices.getUserMedia(audio(this.deviceId)).catch((e) => {
        // Seçili mikrofon çıkarılmışsa varsayılana dön.
        if (this.deviceId && e instanceof DOMException && e.name !== "NotAllowedError") return navigator.mediaDevices.getUserMedia(audio());
        throw e;
      });
    } catch (e) {
      throw new MicError(micMessage(e), !(e instanceof DOMException && e.name === "NotAllowedError"));
    }
    this.stream.getAudioTracks()[0]!.onended = () => {
      this.events.onLost("Mikrofon bağlantısı kesildi.", true);
    };

    this.ctx = new AudioContext({ sampleRate: SAMPLE_RATE });
    await this.ctx.audioWorklet.addModule(new URL("capture-worklet.js", baseUrl()));
    const node = new AudioWorkletNode(this.ctx, "capture", { numberOfOutputs: 0 });
    this.ctx.createMediaStreamSource(this.stream).connect(node);
    this.engine.onMessage = (m) => {
      if (m.type === "text") this.events.onText(m.text);
      else if (m.type === "speech") this.events.onSpeech();
      else if (m.type === "error") this.events.onError(m.message);
    };
    this.engine.send({ type: "reset" });
    // Bilgisayar uykudan dönünce ya da sürücü takılınca akış hata vermeden susabiliyor.
    this.lastChunk = Date.now();
    this.watchdog = setInterval(() => {
      if (Date.now() - this.lastChunk > SILENT_STREAM_MS) this.events.onLost("Mikrofondan ses gelmiyor.", true);
    }, 5000);
    node.port.onmessage = (e: MessageEvent<Float32Array>) => {
      this.lastChunk = Date.now();
      const chunk = e.data;
      let sum = 0;
      for (let i = 0; i < CHUNK; i++) sum += chunk[i]! * chunk[i]!;
      this.events.onLevel(this.muted ? 0 : Math.min(1, Math.sqrt(sum / CHUNK) * 6));
      if (!this.muted) this.engine.send({ type: "audio", chunk }, [chunk.buffer]);
    };
  }

  stop(): void {
    clearInterval(this.watchdog);
    this.stream?.getTracks().forEach((t) => {
      t.onended = null;
      t.stop();
    });
    void this.ctx?.close();
    this.ctx = undefined;
    this.stream = undefined;
    this.events.onLevel(0);
  }

  setMuted(muted: boolean): void {
    if (muted && !this.muted) this.engine.send({ type: "reset" });
    this.muted = muted;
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
  private rec?: SpeechRecognitionLike;
  private active = false;
  private muted = false;
  private locale = "tr-TR";
  private failures = 0;

  constructor(private events: ListenerEvents) {}

  async start(): Promise<void> {
    if (!recognitionClass()) throw new Error("Bu tarayıcı ses tanımayı desteklemiyor. Yazarak devam edebilir ya da Chrome/Safari kullanabilirsiniz.");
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
        if (e.results[i].isFinal) this.events.onText(e.results[i][0].transcript);
      }
    };
    rec.onerror = (e) => {
      if (e.error === "no-speech" || e.error === "aborted") return;
      this.failures++;
      if (e.error === "not-allowed" || e.error === "service-not-allowed" || e.error === "audio-capture" || this.failures >= 3) {
        const network = e.error === "network";
        this.events.onLost(network ? "Ses tanıma için internet gerekiyor." : "Mikrofona erişilemiyor. Yazarak devam edebilirsiniz.", network);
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
