import type { Lang, Settings } from "../core/types";
import { LANG_PROFILES } from "../core/store";
import { Output } from "./output";
import { envelope, wav } from "./pcm";
import { spokenParts } from "./tts-text";
import type { TtsIn, TtsOut, Utterance } from "./tts.worker";

export interface SpeakerEvents {
  onStart(): void;
  /** Ses hoparlörden çıkmaya başladı. */
  onAudible(): void;
  onIdle(): void;
  onNote(message: string): void;
  onError(message: string): void;
}

/** Yalnızca adı söylenince verdiği yanıt. */
export const readyPhrase = (s: Settings) => `${[LANG_PROFILES[s.lang].ready, s.honorific].filter(Boolean).join(", ")}.`;

/** Cümleler arasındaki nefes (sn) ve efektin yankısı (sn) */
const BREATH = 0.15;
const ECHO = 0.35;
/** Reaktör için saniyedeki ses düzeyi sayısı */
const LEVELS = 50;
/** Ses bu sürede (ms) çalmaya başlamazsa o cümle geçilir; sıra takılı kalmasın. */
const START_MS = 5000;

interface Clip {
  id: number;
  url: string;
  /** Sırasını beklerken yüklenir; önceki cümle bitince hemen başlar. */
  el: HTMLAudioElement;
  levels: Float32Array;
  /** Sözün bittiği yer (sn); sonrası yalnızca yankıdır */
  end: number;
}

/** Cümleleri sırayla seslendirir: "jarvis" cihazdaki sinirsel ses, "system" işletim sisteminin sesi. */
export class Speaker {
  /** Arayüz sesleri de aynı hoparlörden çıkar. */
  readonly output: Output;
  /** Jarvis'in sesi duyulmaya başlarken; arayüz sesleri susar. */
  onVoice?: () => void;
  private worker?: Worker;
  private loading?: Promise<void>;
  private ready = false;
  /** Yüklenmişti ama kullanılmadığı için bellekten çıkarıldı; ilk sözde geri gelir. */
  private parked = false;
  private nextId = 1;
  private outstanding = new Set<number>();
  private speaking = false;
  private heard = false;
  private told = false;
  private warnedAbout = "";

  private rendering = Promise.resolve();
  private queue: Clip[] = [];
  private now?: { clip: Clip; timer: ReturnType<typeof setTimeout> };
  private breath?: ReturnType<typeof setTimeout>;
  private lastEnd = 0;
  private free: HTMLAudioElement[] = [];

  constructor(
    private settings: () => Settings,
    private events: SpeakerEvents,
  ) {
    this.output = new Output(() => settings().outputDevice);
  }

  get jarvisReady(): boolean {
    return this.ready || this.parked;
  }

  /** Şu an hoparlörden ses çıkıyor mu; `active` ise sırada bekleyen sözü de kapsar. */
  get audible(): boolean {
    return this.heard;
  }

  get active(): boolean {
    return this.speaking;
  }

  /** Sesi bellekten çıkarır (yüzlerce MB). Konuşurken ya da yüklenirken dokunmaz. */
  park(): void {
    if (!this.ready || this.speaking) return;
    this.worker?.terminate();
    this.worker = this.loading = undefined;
    this.ready = false;
    this.parked = true;
  }

  loadJarvis(onProgress: (ratio: number) => void): Promise<void> {
    this.parked = false;
    return (this.loading ??= new Promise<void>((resolve, reject) => {
      const worker = new Worker(new URL("./tts.worker.ts", import.meta.url), { type: "module" });
      this.worker = worker;
      worker.onmessage = (e: MessageEvent<TtsOut>) => {
        const m = e.data;
        if (m.type === "progress") onProgress(Math.min(1, m.loaded / m.total));
        else if (m.type === "ready") {
          this.ready = true;
          resolve();
        } else if (m.type === "audio") this.rendering = this.rendering.then(() => this.prepare(m)).catch(() => this.finish(m.id));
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

  /** Telefonlar sesi ancak bir dokunuştan sonra açar; ilk tıklamada çağrılır. */
  unlock(): void {
    if (this.unlocked || window.jarvis) return;
    this.unlocked = true;
    const silence = URL.createObjectURL(wav([new Float32Array(400)], 8000));
    // İki tane: bir cümlenin yankısı sürerken sıradaki başlar.
    while (this.free.length < 2) this.free.push(this.output.element());
    // Sonuç beklenmez: dokunuş sırasında başlatılan öğe artık açıktır, sessizlik sürerken de kullanılabilir.
    for (const el of this.free) {
      el.src = silence;
      el.play().catch((e: DOMException) => {
        if (e.name === "NotAllowedError") this.unlocked = false;
      });
    }
  }
  private unlocked = false;

  speak(text: string): void {
    const s = this.settings();
    const parts = spokenParts(text);
    if (!parts.length || s.volume === 0) return;
    if (this.parked && s.ttsEngine === "jarvis") void this.loadJarvis(() => {}).catch((e: Error) => this.events.onError(`Jarvis sesi yüklenemedi: ${e.message}`));
    if (!this.speaking) {
      this.speaking = true;
      this.events.onStart();
    }
    // Uzun cevap cümle cümle okunur: ilk cümle hazır olunca hemen başlar.
    for (const part of parts) {
      const id = this.nextId++;
      this.outstanding.add(id);
      // Yüklenirken söylenenler işçinin sırasında bekler ve hazır olunca okunur.
      if (s.ttsEngine === "jarvis" && this.loading) this.send({ type: "speak", id, ...this.utterance(part) });
      else this.systemSpeak(id, part, s);
    }
  }

  stop(): void {
    this.send({ type: "cancel", before: this.nextId });
    this.outstanding.clear();
    clearTimeout(this.breath);
    this.breath = undefined;
    for (const { url, el } of this.queue.splice(0)) {
      URL.revokeObjectURL(url);
      this.free.push(el);
    }
    if (this.now) {
      const { clip, timer } = this.now;
      clearTimeout(timer);
      this.now = undefined;
      fadeOut(clip.el);
    }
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
    this.onVoice?.();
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

  /** Ses düzeyi ve hoparlör hemen, efekt sıradaki cümlede değişir. */
  applySettings(): void {
    if (this.now) this.now.clip.el.volume = this.settings().volume;
    void this.output.route();
  }

  private async prepare(m: { id: number; pcm: Float32Array; sampleRate: number }): Promise<void> {
    if (!this.outstanding.has(m.id)) return;
    const channels = this.settings().jarvisEffect ? await withEffect(m.pcm, m.sampleRate) : [m.pcm];
    if (!this.outstanding.has(m.id)) return;
    const el = this.free.pop() ?? this.output.element();
    const url = URL.createObjectURL(wav(channels, m.sampleRate));
    el.src = url;
    this.queue.push({
      id: m.id,
      url,
      el,
      levels: envelope(m.pcm, m.sampleRate, LEVELS),
      end: m.pcm.length / m.sampleRate,
    });
    this.next();
  }

  private next(): void {
    if (this.now || this.breath !== undefined || !this.queue.length) return;
    const wait = this.lastEnd + BREATH * 1000 - performance.now();
    if (wait > 5) {
      this.breath = setTimeout(() => {
        this.breath = undefined;
        this.next();
      }, wait);
      return;
    }
    const clip = this.queue.shift()!;
    const { el } = clip;
    // Yankı bitince ya da ses yarıda kesilince öğe yeniden kullanılır.
    const release = () => {
      el.onplaying = el.onended = el.onpause = el.onerror = null;
      URL.revokeObjectURL(clip.url);
      this.free.push(el);
    };
    const done = () => {
      if (this.now?.clip !== clip) return;
      clearTimeout(this.now.timer);
      this.now = undefined;
      this.lastEnd = performance.now();
      this.finish(clip.id);
      this.next();
    };
    const watch = () => {
      if (this.now?.clip !== clip) return;
      const left = clip.end - el.currentTime;
      if (left < 0.01) done();
      else this.now.timer = setTimeout(watch, left * 1000);
    };
    const late = () => {
      // Geç başlayıp sonraki cümlenin üstüne binmesin.
      el.pause();
      done();
    };
    this.now = { clip, timer: setTimeout(late, START_MS) };
    el.onplaying = () => {
      if (this.now?.clip !== clip) return;
      clearTimeout(this.now.timer);
      this.sounding();
      watch();
    };
    el.onended = el.onerror = () => {
      release();
      done();
    };
    // Bitince de "duraklatıldı" denir; o zaman `onended` ilgilenir.
    el.onpause = () => el.ended || release();
    el.volume = this.settings().volume;
    el.play().catch(() => {
      if (this.now?.clip !== clip) return;
      release();
      done();
    });
    if (this.output.missing && !this.told) this.events.onNote("Seçtiğiniz hoparlör takılı değil; takılana kadar Windows'un varsayılan hoparlöründen konuşuyorum.");
    this.told = this.output.missing;
  }

  level(): number {
    if (!this.speaking) return 0;
    if (!this.now) return window.speechSynthesis?.speaking ? 0.35 + 0.15 * Math.sin(performance.now() / 90) : 0;
    return Math.min(1, (this.now.clip.levels[Math.floor(this.now.clip.el.currentTime * LEVELS)] ?? 0) * 1.6);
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

/** Aniden kesilen ses çıtlar; çok kısa sürede kısılarak susar. */
export function fadeOut(el: HTMLAudioElement): void {
  const step = el.volume / 5;
  const down = () => {
    if (el.volume > step) {
      el.volume -= step;
      setTimeout(down, 10);
    } else el.pause();
  };
  down();
}

/** Sesi önceden, arka planda işler; çalarken bilgisayara iş kalmaz. */
async function withEffect(pcm: Float32Array, rate: number): Promise<Float32Array[]> {
  const ctx = new OfflineAudioContext(2, pcm.length + Math.ceil(rate * ECHO), rate);
  const buffer = ctx.createBuffer(1, pcm.length, rate);
  buffer.copyToChannel(pcm as Float32Array<ArrayBuffer>, 0);
  const source = new AudioBufferSourceNode(ctx, { buffer });
  buildEffect(ctx, source, ctx.destination);
  source.start();
  const out = await ctx.startRendering();
  return [out.getChannelData(0), out.getChannelData(1)];
}

/** Hafif "hoparlörden gelen yapay zeka" tınısı: netlik, ince bir ikizleme ve kısa bir oda yankısı. */
function buildEffect(ctx: BaseAudioContext, input: AudioNode, output: AudioNode): void {
  const lowCut = new BiquadFilterNode(ctx, { type: "highpass", frequency: 95 });
  const presence = new BiquadFilterNode(ctx, { type: "peaking", frequency: 2900, Q: 0.9, gain: 3.5 });
  const compressor = new DynamicsCompressorNode(ctx, { threshold: -20, ratio: 3, attack: 0.004, release: 0.16 });
  input.connect(lowCut).connect(presence).connect(compressor).connect(output);

  const twin = new DelayNode(ctx, { delayTime: 0.011 });
  const twinGain = new GainNode(ctx, { gain: 0.22 });
  presence.connect(twin).connect(twinGain).connect(compressor);

  const room = new ConvolverNode(ctx, { buffer: impulse(ctx, ECHO) });
  const roomGain = new GainNode(ctx, { gain: 0.1 });
  presence.connect(room).connect(roomGain).connect(output);
}

function impulse(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3;
  }
  return buffer;
}
