import type { Lang, Settings } from "../core/types";
import { LANG_PROFILES } from "../core/store";
import { forSpeech } from "../core/text";
import type { TtsIn, TtsOut, Utterance } from "./tts.worker";

export interface SpeakerEvents {
  onStart(): void;
  /** Ses hoparlörden çıkmaya başladı. */
  onAudible(): void;
  onIdle(): void;
  onError(message: string): void;
}

/** Yalnızca adı söylenince verdiği yanıt. */
export const readyPhrase = (s: Settings) => `${[LANG_PROFILES[s.lang].ready, s.honorific].filter(Boolean).join(", ")}.`;

/** Cümleleri sırayla seslendirir: "jarvis" cihazdaki sinirsel ses, "system" işletim sisteminin sesi. */
export class Speaker {
  private worker?: Worker;
  private loading?: Promise<void>;
  private ready = false;
  private ctx?: AudioContext;
  private input?: GainNode;
  private master?: GainNode;
  private analyser?: AnalyserNode;
  private bins = new Uint8Array(64);
  private sources = new Set<AudioBufferSourceNode>();
  private playAt = 0;
  private nextId = 1;
  private outstanding = new Set<number>();
  private speaking = false;
  private heard = false;
  private sink = "";
  private warnedAbout = "";

  constructor(
    private settings: () => Settings,
    private events: SpeakerEvents,
  ) {}

  get jarvisReady(): boolean {
    return this.ready;
  }

  /** Şu an hoparlörden ses çıkıyor mu; `active` ise sırada bekleyen sözü de kapsar. */
  get audible(): boolean {
    return this.heard;
  }

  get active(): boolean {
    return this.speaking;
  }

  loadJarvis(onProgress: (ratio: number) => void): Promise<void> {
    return (this.loading ??= new Promise<void>((resolve, reject) => {
      const worker = new Worker(new URL("./tts.worker.ts", import.meta.url), { type: "module" });
      this.worker = worker;
      worker.onmessage = (e: MessageEvent<TtsOut>) => {
        const m = e.data;
        if (m.type === "progress") onProgress(Math.min(1, m.loaded / m.total));
        else if (m.type === "ready") {
          this.ready = true;
          resolve();
        } else if (m.type === "audio") this.play(m);
        else if (m.fatal) {
          worker.terminate();
          this.worker = undefined;
          this.loading = undefined;
          for (const id of [...this.outstanding]) this.finish(id);
          reject(new Error(m.message));
        } else {
          this.events.onError(`Seslendirme hatası: ${m.message}`);
          if (m.id !== undefined) this.finish(m.id);
        }
      };
      this.send({ type: "load", warm: this.utterance(readyPhrase(this.settings())) });
    }));
  }

  private utterance(text: string): Utterance {
    const s = this.settings();
    return { text, lang: s.lang, voice: s.voice, speed: 1.05 * s.speechRate * LANG_PROFILES[s.lang].rate };
  }

  private send(m: TtsIn): void {
    this.worker?.postMessage(m);
  }

  /** Tarayıcılar sesi ancak bir dokunuştan sonra açar; ilk tıklamada çağrılır. */
  unlock(): void {
    void this.audio().resume();
  }

  speak(text: string): void {
    const clean = forSpeech(text);
    const s = this.settings();
    if (!/[\p{L}\p{N}]/u.test(clean) || s.volume === 0) return;
    const id = this.nextId++;
    this.outstanding.add(id);
    if (!this.speaking) {
      this.speaking = true;
      this.events.onStart();
    }
    // Yüklenirken söylenenler işçinin sırasında bekler ve hazır olunca okunur.
    if (s.ttsEngine === "jarvis" && this.loading) {
      this.send({ type: "speak", id, ...this.utterance(clean) });
    } else {
      this.systemSpeak(id, clean, s);
    }
  }

  stop(): void {
    this.send({ type: "cancel", before: this.nextId });
    this.outstanding.clear();
    for (const s of this.sources) {
      s.onended = null;
      s.stop();
    }
    this.sources.clear();
    this.playAt = 0;
    window.speechSynthesis?.cancel();
    this.settle();
  }

  private finish(id: number): void {
    this.outstanding.delete(id);
    this.settle();
  }

  private sounding(): void {
    if (this.heard) return;
    this.heard = true;
    this.events.onAudible();
  }

  private settle(): void {
    if (this.speaking && !this.outstanding.size) {
      this.speaking = false;
      this.heard = false;
      this.events.onIdle();
    }
  }

  // ---- Jarvis sesi ----

  private audio(): AudioContext {
    if (this.ctx) return this.ctx;
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.input = ctx.createGain();
    this.master = ctx.createGain();
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 128;
    this.master.connect(this.analyser).connect(ctx.destination);
    this.applySettings();
    return ctx;
  }

  /** Efekt zincirini, ses düzeyini ve hoparlörü ayarlara göre yeniden kurar. */
  applySettings(): void {
    const { ctx, input, master } = this;
    if (!ctx || !input || !master) return;
    const s = this.settings();
    master.gain.value = s.volume;
    input.disconnect();
    if (s.jarvisEffect) buildEffect(ctx, input, master);
    else input.connect(master);
    if (s.outputDevice !== this.sink && "setSinkId" in ctx) {
      this.sink = s.outputDevice;
      (ctx as any).setSinkId(s.outputDevice).catch(() => {
        this.sink = "";
        this.events.onError("Seçili hoparlör bulunamadı; varsayılan kullanılıyor.");
        void (ctx as any).setSinkId("").catch(() => {});
      });
    }
  }

  private play(m: { id: number; pcm: Float32Array; sampleRate: number }): void {
    if (!this.outstanding.has(m.id)) return;
    this.sounding();
    const ctx = this.audio();
    void ctx.resume();
    const buffer = ctx.createBuffer(1, Math.max(1, m.pcm.length), m.sampleRate);
    buffer.copyToChannel(m.pcm as Float32Array<ArrayBuffer>, 0);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.input!);
    const start = Math.max(ctx.currentTime + 0.03, this.playAt);
    source.start(start);
    this.playAt = start + buffer.duration + 0.12;
    this.sources.add(source);
    source.onended = () => {
      this.sources.delete(source);
      this.finish(m.id);
    };
  }

  level(): number {
    if (!this.speaking) return 0;
    if (!this.sources.size || !this.analyser) return window.speechSynthesis?.speaking ? 0.35 + 0.15 * Math.sin(performance.now() / 90) : 0;
    this.analyser.getByteTimeDomainData(this.bins as Uint8Array<ArrayBuffer>);
    let peak = 0;
    for (const v of this.bins) peak = Math.max(peak, Math.abs(v - 128) / 128);
    return Math.min(1, peak * 1.6);
  }

  // ---- Sistem sesi ----

  private systemSpeak(id: number, text: string, s: Settings): void {
    const synth = window.speechSynthesis;
    const voice = synth && pickSystemVoice(s.lang, s.systemVoice);
    if (!synth || (!voice && synth.getVoices().length)) {
      // Her cevapta yinelenmesin; yazılı cevap zaten ekranda.
      if (this.warnedAbout !== s.lang) this.events.onError(`Bu cihazda ${LANG_PROFILES[s.lang].label} ses yok. Ayarlar → Ses bölümünden Jarvis sesini indirin.`);
      this.warnedAbout = s.lang;
      queueMicrotask(() => this.finish(id));
      return;
    }
    const u = new SpeechSynthesisUtterance(text);
    u.lang = LANG_PROFILES[s.lang].locale;
    if (voice) u.voice = voice;
    u.rate = s.speechRate;
    u.volume = s.volume;
    u.pitch = 0.9;
    u.onstart = () => this.sounding();
    u.onend = u.onerror = () => this.finish(id);
    synth.speak(u);
  }
}

const MALE = /ahmet|tolga|cem|conrad|killian|stefan|markus|yannick|ryan|george|daniel|arthur|thomas|\bmale\b|erkek/i;

export function systemVoices(lang: Lang): SpeechSynthesisVoice[] {
  return (window.speechSynthesis?.getVoices() ?? []).filter((v) => v.lang.toLowerCase().replace("_", "-").startsWith(lang));
}

function pickSystemVoice(lang: Lang, preferred: string): SpeechSynthesisVoice | undefined {
  const voices = systemVoices(lang);
  return (
    voices.find((v) => v.name === preferred) ??
    voices.find((v) => MALE.test(v.name)) ??
    voices.find((v) => v.lang.replace("_", "-") === LANG_PROFILES[lang].locale) ??
    voices[0]
  );
}

/** Hafif "hoparlörden gelen yapay zeka" tınısı: netlik, ince bir ikizleme ve kısa bir oda yankısı. */
function buildEffect(ctx: AudioContext, input: AudioNode, output: AudioNode): void {
  const lowCut = new BiquadFilterNode(ctx, { type: "highpass", frequency: 95 });
  const presence = new BiquadFilterNode(ctx, { type: "peaking", frequency: 2900, Q: 0.9, gain: 3.5 });
  const compressor = new DynamicsCompressorNode(ctx, { threshold: -20, ratio: 3, attack: 0.004, release: 0.16 });
  input.connect(lowCut).connect(presence).connect(compressor).connect(output);

  const twin = new DelayNode(ctx, { delayTime: 0.011 });
  const twinGain = new GainNode(ctx, { gain: 0.22 });
  presence.connect(twin).connect(twinGain).connect(compressor);

  const room = new ConvolverNode(ctx, { buffer: impulse(ctx, 0.35) });
  const roomGain = new GainNode(ctx, { gain: 0.1 });
  presence.connect(room).connect(roomGain).connect(output);
}

function impulse(ctx: AudioContext, seconds: number): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3;
  }
  return buffer;
}
