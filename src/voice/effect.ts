/** Sese önceden, arka planda işlenen efektler; çalarken bilgisayara iş kalmaz. Tarayıcının ses işleyicisini ister. */
import { loudness, scale } from "./pcm";

export type Effect = "" | "jarvis" | "ultron" | Tone;

/** Velmor'un yeni ses adayları; kullanıcı kulağıyla seçene kadar ayarlarda yoktur. */
export type Tone = "gece" | "altin" | "bilge" | "isilti" | "yakin";

interface ToneShape {
  /** Çalınma hızı (perde ve gövde) ile konuşma temposu; `pitchOf` ve `paceOf` buradan okur */
  pitch: number;
  pace: number;
  /** Gövde, boğukluk, netlik ve en tiz yer (dB) */
  warm: number;
  mud: number;
  clear: number;
  air: number;
  /** Odanın süresi (sn), düzeyi ve kutup ışığı gibi arkadan açılan parıltının düzeyi */
  room: number;
  wet: number;
  glow: number;
}

/**
 * Örneklerde kullanılan sesler: gece M3 (süreleri M1'den), altin M1 ile M3 yarı yarıya, bilge M5, isilti M4,
 * yakin 0,6 M3 ile 0,4 M5. Karışım seçilirse `tts.worker.ts` içindeki `style` onu da kurmalı.
 */
const TONES: Record<Tone, ToneShape> = {
  gece: { pitch: 1, pace: 0.96, warm: 1.5, mud: -2, clear: 2.5, air: -1.5, room: 0.6, wet: 0.16, glow: 0.05 },
  altin: { pitch: 0.96, pace: 0.95, warm: 2, mud: -2, clear: 3, air: 0, room: 0.45, wet: 0.13, glow: 0.03 },
  bilge: { pitch: 1, pace: 1, warm: 0.5, mud: -2, clear: 6, air: 2, room: 0.6, wet: 0.14, glow: 0.04 },
  isilti: { pitch: 1, pace: 0.98, warm: 0, mud: -1.5, clear: 7, air: 5, room: 0.9, wet: 0.22, glow: 0.14 },
  yakin: { pitch: 1, pace: 0.94, warm: 1, mud: -1.5, clear: 4, air: 0, room: 0.25, wet: 0.07, glow: 0 },
};
const toneOf = (effect: Effect): ToneShape | undefined => TONES[effect as Tone];

/** Velmor efektinin yankısı (sn) */
const ECHO = 0.35;
/** Ultron'un metal gövdesinin çınlaması ve arkasındaki salonun yankısı (sn) */
const METAL = 0.16;
const HALL = 0.7;
/** Ultron'un sesi bu orana iner. Ses o kadar hızlı üretilip yavaş çalınır: perdeyle birlikte gövde de büyür, süre değişmez. */
export const DEEP = 0.84;

/** Hazır sesin çalınma hızı; konuşma motorundan da ters oranda hızlı ses istenir. */
export const pitchOf = (effect: Effect): number => (effect === "ultron" ? DEEP : (toneOf(effect)?.pitch ?? 1));

/** Ultron biraz ağır konuşur: motordan zaten hızlı ses istendiği için, yoksa kelimelerin sonu yutuluyor. */
export const paceOf = (effect: Effect): number => (effect === "ultron" ? 0.88 : (toneOf(effect)?.pace ?? 1));

/** Cümleler arasındaki nefes (sn); yeni adaylar daha sakin konuşur. */
export const breathOf = (effect: Effect): number => (toneOf(effect) ? 0.26 : 0.15);

/** Efekti işlenmiş ses; efekt yoksa sesin kendisi */
export async function withEffect(pcm: Float32Array, rate: number, effect: Effect): Promise<Float32Array[]> {
  if (!effect) return [pcm];
  const deep = effect === "ultron";
  const tone = toneOf(effect);
  const length = Math.ceil(pcm.length / pitchOf(effect));
  const ctx = new OfflineAudioContext(2, length + Math.ceil(rate * (deep ? HALL : (tone?.room ?? ECHO))), rate);
  const buffer = ctx.createBuffer(1, pcm.length, rate);
  buffer.copyToChannel(pcm as Float32Array<ArrayBuffer>, 0);
  const source = new AudioBufferSourceNode(ctx, { buffer, playbackRate: pitchOf(effect) });
  if (tone) buildVelmor(ctx, source, ctx.destination, tone);
  else (deep ? buildUltron : buildJarvis)(ctx, source, ctx.destination);
  source.start();
  const out = await ctx.startRendering();
  const channels = [out.getChannelData(0), out.getChannelData(1)];
  // Efekt değişince ses düzeyi değişmesin: Velmor efekti de sesi bu kadar yükseltir.
  if (deep || tone) scale(channels, (1.2 * loudness(pcm, rate)) / Math.max(1e-4, loudness(channels[0]!.subarray(0, length), rate)));
  return channels;
}

/** Hafif "hoparlörden gelen yapay zeka" tınısı: netlik, ince bir ikizleme ve kısa bir oda yankısı. */
function buildJarvis(ctx: BaseAudioContext, input: AudioNode, output: AudioNode): void {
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

/**
 * Derin ve metalik: iri bir metal gövdenin içinden konuşan makine. Bir oyuncuya benzetilmez, yalnızca gövdesi değişir.
 * Sözün kendisi hep en gür yoldur; çınlama ve hırıltı onun altında kalır ki her kelime anlaşılsın.
 */
function buildUltron(ctx: BaseAudioContext, input: AudioNode, output: AudioNode): void {
  const lowCut = new BiquadFilterNode(ctx, { type: "highpass", frequency: 55 });
  const body = new BiquadFilterNode(ctx, { type: "lowshelf", frequency: 190, gain: 3 });
  // Pes ses boğuk kalmasın: sessiz harfleri taşıyan yer öne çıkar.
  const clear = new BiquadFilterNode(ctx, { type: "highshelf", frequency: 2300, gain: 6 });
  const mix = new DynamicsCompressorNode(ctx, { threshold: -22, ratio: 4, attack: 0.003, release: 0.14 });
  input.connect(lowCut).connect(body).connect(clear).connect(mix).connect(output);

  // Hırıltı: sesin düzeyi saniyede 58 kez titrer.
  const growl = new GainNode(ctx, { gain: 0 });
  const motor = new OscillatorNode(ctx, { type: "triangle", frequency: 58 });
  motor.connect(new GainNode(ctx, { gain: 0.2 })).connect(growl.gain);
  motor.start();
  clear.connect(growl).connect(mix);

  // Metal gövde: katlı olmayan üst seslerle kısa bir çınlama
  const metal = new ConvolverNode(ctx, { buffer: plate(ctx, METAL) });
  clear.connect(metal).connect(new GainNode(ctx, { gain: 0.18 })).connect(mix);

  const hall = new ConvolverNode(ctx, { buffer: impulse(ctx, HALL) });
  mix.connect(hall).connect(new GainNode(ctx, { gain: 0.05 })).connect(output);
}

/**
 * Gece, altın ve kutup ışığı: sıcak gövde, yumuşak tiz, yanda küçük bir taş oda. Sözün kendisi ortada ve kurudur;
 * oda ile parıltı iki yana açılır ve hep altında kalır. İkizleme yok: birkaç milisaniyelik kopya sesi boru içi gibi yapıyordu.
 */
function buildVelmor(ctx: BaseAudioContext, input: AudioNode, output: AudioNode, tone: ToneShape): void {
  const lowCut = new BiquadFilterNode(ctx, { type: "highpass", frequency: 60 });
  const body = new BiquadFilterNode(ctx, { type: "lowshelf", frequency: 200, gain: tone.warm });
  const mud = new BiquadFilterNode(ctx, { type: "peaking", frequency: 380, Q: 0.9, gain: tone.mud });
  const clear = new BiquadFilterNode(ctx, { type: "peaking", frequency: 3000, Q: 0.6, gain: tone.clear });
  const air = new BiquadFilterNode(ctx, { type: "highshelf", frequency: 7000, gain: tone.air });
  const level = new DynamicsCompressorNode(ctx, { threshold: -22, knee: 18, ratio: 2.2, attack: 0.008, release: 0.2 });
  input.connect(lowCut).connect(body).connect(mud).connect(clear).connect(air).connect(level).connect(output);

  // Odaya bas gitmez: yankı uğuldamaz, söz berrak kalır.
  const toRoom = new BiquadFilterNode(ctx, { type: "highpass", frequency: 260 });
  level.connect(toRoom);
  toRoom.connect(new ConvolverNode(ctx, { buffer: spaceOf(ctx, tone), disableNormalization: true })).connect(output);
}

const spaces = new Map<ToneShape, AudioBuffer>();

/** Oda ile parıltı tek yankıda toplanır ve bir kez hesaplanır: iki ayrı yankı ilk sesi yarım saniye geciktiriyordu. */
function spaceOf(ctx: BaseAudioContext, tone: ToneShape): AudioBuffer {
  let space = spaces.get(tone);
  if (space?.sampleRate !== ctx.sampleRate) {
    space = chamber(ctx, tone.room);
    const glow = tone.glow ? aurora(ctx, tone.room) : undefined;
    for (let c = 0; c < 2; c++) {
      const data = space.getChannelData(c);
      const light = glow?.getChannelData(c);
      for (let i = 0; i < data.length; i++) data[i] = data[i]! * tone.wet + (light ? light[i]! * tone.glow : 0);
    }
    spaces.set(tone, space);
  }
  return space;
}

/** Her cümlede aynı sayılar: oda cümleden cümleye değişmez. */
function dice(seed: number): () => number {
  let s = seed;
  return () => ((s = (s * 48271) % 2147483647) / 2147483647) * 2 - 1;
}

/** Enerjisi 1 olan iki kanallı yanıt; düzeyi yalnızca kazanç belirler. */
function response(ctx: BaseAudioContext, seconds: number, fill: (data: Float32Array, channel: number) => void): AudioBuffer {
  const buffer = ctx.createBuffer(2, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const data = buffer.getChannelData(c);
    fill(data, c);
    const energy = Math.sqrt(data.reduce((a, x) => a + x * x, 0)) || 1;
    for (let i = 0; i < data.length; i++) data[i]! /= energy;
  }
  return buffer;
}

/** İlk yansımaların gecikmesi (ms); iki kulakta farklıdır, ses genişler. */
const WALLS = [[17, 26, 37, 53], [21, 31, 43, 59]];

/** Küçük taş oda: birkaç ilk yansıma, ardından gitgide koyulaşan kuyruk */
function chamber(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  return response(ctx, seconds, (data, c) => {
    const rnd = dice(7919 + c * 104729);
    const start = Math.floor(ctx.sampleRate * 0.022);
    let dark = 0;
    for (let i = start; i < data.length; i++) {
      const t = (i - start) / (data.length - start);
      dark += (0.55 - 0.4 * t) * (rnd() - dark);
      data[i] = dark * Math.exp(-5.5 * t) * (1 - t) * Math.min(1, (i - start) / (ctx.sampleRate * 0.01));
    }
    WALLS[c]!.forEach((ms, k) => {
      const at = Math.floor((ctx.sampleRate * ms) / 1000);
      if (at < data.length) data[at]! += (k % 2 ? -1 : 1) * 1.6 * 0.72 ** k;
    });
  });
}

/** Birbiriyle uyumlu sesler (Hz, re ile la arası); metal gibi değil, uzaktan bir koro gibi açılır. */
const LIGHTS = [587.33, 880, 1174.66, 1479.98, 1760, 2349.32, 2959.96];

function aurora(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  return response(ctx, seconds, (data, c) => {
    LIGHTS.forEach((hz, k) => {
      for (const drift of [-0.0025, 0.0019]) {
        const turn = (2 * Math.PI * hz * (1 + drift * (c ? 1 : -1.3))) / ctx.sampleRate;
        for (let i = 0; i < data.length; i++) {
          const t = i / data.length;
          data[i]! += (Math.sin(turn * i + k * 1.7 + c) * Math.sin(Math.PI * Math.sqrt(t)) ** 2) / (1 + k * 0.35);
        }
      }
    });
  });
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

/** Vurulan metal levhanın üst sesleri (Hz); iki kulakta azıcık farklıdır. */
const PARTIALS = [310, 487, 742, 1063, 1511, 2089, 2873, 3917];

function plate(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const data = buffer.getChannelData(c);
    PARTIALS.forEach((hz, k) => {
      const turn = (2 * Math.PI * hz * (1 + c * 0.012)) / ctx.sampleRate;
      const fall = (5 + k * 0.7) / length;
      for (let i = 0; i < length; i++) data[i]! += Math.sin(turn * i + k) * Math.exp(-fall * i) * (1 - i / length);
    });
  }
  return buffer;
}
