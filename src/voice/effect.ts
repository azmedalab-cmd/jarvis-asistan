/** Sese önceden, arka planda işlenen efektler; çalarken bilgisayara iş kalmaz. Tarayıcının ses işleyicisini ister. */
import { loudness, scale } from "./pcm";

export type Effect = "" | "jarvis" | "ultron";

/** Velmor efektinin yankısı (sn) */
const ECHO = 0.35;
/** Ultron'un metal gövdesinin çınlaması ve arkasındaki salonun yankısı (sn) */
const METAL = 0.16;
const HALL = 0.7;
/** Ultron'un sesi bu orana iner. Ses o kadar hızlı üretilip yavaş çalınır: perdeyle birlikte gövde de büyür, süre değişmez. */
export const DEEP = 0.84;

/** Hazır sesin çalınma hızı; konuşma motorundan da ters oranda hızlı ses istenir. */
export const pitchOf = (effect: Effect): number => (effect === "ultron" ? DEEP : 1);

/** Ultron biraz ağır konuşur: motordan zaten hızlı ses istendiği için, yoksa kelimelerin sonu yutuluyor. */
export const paceOf = (effect: Effect): number => (effect === "ultron" ? 0.88 : 1);

/** Efekti işlenmiş ses; efekt yoksa sesin kendisi */
export async function withEffect(pcm: Float32Array, rate: number, effect: Effect): Promise<Float32Array[]> {
  if (!effect) return [pcm];
  const deep = effect === "ultron";
  const length = Math.ceil(pcm.length / pitchOf(effect));
  const ctx = new OfflineAudioContext(2, length + Math.ceil(rate * (deep ? HALL : ECHO)), rate);
  const buffer = ctx.createBuffer(1, pcm.length, rate);
  buffer.copyToChannel(pcm as Float32Array<ArrayBuffer>, 0);
  const source = new AudioBufferSourceNode(ctx, { buffer, playbackRate: pitchOf(effect) });
  (deep ? buildUltron : buildJarvis)(ctx, source, ctx.destination);
  source.start();
  const out = await ctx.startRendering();
  const channels = [out.getChannelData(0), out.getChannelData(1)];
  // Efekt değişince ses düzeyi değişmesin: Velmor efekti de sesi bu kadar yükseltir.
  if (deep) scale(channels, (1.2 * loudness(pcm, rate)) / Math.max(1e-4, loudness(channels[0]!.subarray(0, length), rate)));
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
