import type { Random, Sound } from "./kit";

/** Oyunların sesleri. Hazır ses dosyası yoktur, hepsi burada hesaplanır. */
export const RATE = 22_050;
const TURN = Math.PI * 2;

export class Sheet {
  readonly pcm: Float32Array;
  private seed = 11;
  constructor(seconds: number) {
    this.pcm = new Float32Array(Math.round(seconds * RATE));
  }
  private add(at: number, long: number, sample: (t: number) => number): this {
    const from = Math.round(at * RATE);
    const to = Math.min(this.pcm.length, from + Math.round(long * RATE));
    for (let i = from; i < to; i++) this.pcm[i]! += sample((i - from) / RATE);
    return this;
  }
  /** Sönen nota; perdesi `from`dan `to`ya kayabilir. */
  tone(at: number, long: number, from: number, to: number, amp: number, fall = 5): this {
    let phase = 0;
    return this.add(at, long, (t) => {
      const k = t / long;
      phase += (from * (to / from) ** k) / RATE;
      return (Math.sin(phase * TURN) + 0.22 * Math.sin(phase * TURN * 2)) * amp * Math.min(1, t * 400) * Math.exp(-fall * k) * (1 - k);
    });
  }
  /** Hışırtı; `soft` 0 keskin, 1 boğuk */
  hiss(at: number, long: number, amp: number, soft: number, rise = 0.02): this {
    let last = 0;
    return this.add(at, long, (t) => {
      this.seed = (this.seed * 1_103_515_245 + 12_345) & 0x7fffffff;
      last += (this.seed / 0x3fffffff - 1 - last) * (1 - soft);
      return last * amp * Math.min(1, t / rise) * (1 - t / long) ** 2;
    });
  }
}

const MAKE: Record<Sound, () => Sheet> = {
  pop: () => new Sheet(0.16).hiss(0, 0.05, 0.6, 0.2, 0.001).tone(0, 0.14, 720, 210, 0.7, 4),
  gold: () => new Sheet(0.5).tone(0, 0.22, 988, 988, 0.4).tone(0.07, 0.24, 1319, 1319, 0.4).tone(0.14, 0.34, 1976, 1976, 0.34),
  bad: () => new Sheet(0.45).tone(0, 0.42, 190, 62, 0.9, 3).hiss(0, 0.3, 0.7, 0.82, 0.002),
  slice: () => new Sheet(0.2).hiss(0, 0.13, 0.75, 0.25, 0.012).hiss(0.05, 0.13, 0.9, 0.85, 0.004).tone(0.05, 0.1, 300, 120, 0.3),
  whoosh: () => new Sheet(0.3).hiss(0, 0.28, 0.5, 0.9, 0.12),
  star: () => new Sheet(0.4).tone(0, 0.2, 1175, 1175, 0.38).tone(0.08, 0.3, 1760, 1760, 0.36),
  hit: () => new Sheet(0.34).tone(0, 0.3, 150, 48, 1, 3.4).hiss(0, 0.12, 0.7, 0.7, 0.001),
  tick: () => new Sheet(0.12).tone(0, 0.1, 880, 880, 0.5),
  go: () => new Sheet(0.4).tone(0, 0.36, 1319, 1319, 0.5, 3),
  win: () => new Sheet(1.1).tone(0, 0.3, 587, 587, 0.4).tone(0.13, 0.3, 740, 740, 0.4).tone(0.26, 0.3, 880, 880, 0.4).tone(0.39, 0.7, 1175, 1175, 0.45, 3),
  end: () => new Sheet(0.7).tone(0, 0.3, 880, 880, 0.4).tone(0.16, 0.5, 587, 587, 0.42, 3),
  brush: () => new Sheet(0.07).hiss(0, 0.06, 0.25, 0.75, 0.01),
  // Kayan ses kullanılmaz: mikrofon onu insan sesi sanıyordu.
  fill: () => new Sheet(0.4).hiss(0, 0.12, 0.3, 0.5, 0.03).tone(0, 0.16, 587, 587, 0.4).tone(0.06, 0.18, 740, 740, 0.4).tone(0.12, 0.26, 880, 880, 0.4),
  save: () => new Sheet(0.5).tone(0, 0.2, 740, 740, 0.36).tone(0.1, 0.38, 1109, 1109, 0.38),
  undo: () => new Sheet(0.2).tone(0, 0.17, 620, 330, 0.42, 3),
  tok: () => new Sheet(0.12).tone(0, 0.1, 420, 300, 0.7, 6).hiss(0, 0.02, 0.4, 0.4, 0.001),
  zil: () => new Sheet(0.8).tone(0, 0.75, 1568, 1568, 0.4, 5).tone(0, 0.6, 3140, 3130, 0.14, 7),
};

/** Seslerin tepe düzeyi (dBFS). Arayüz sesleri gibi kısıktır; sık duyulan daha da kısıktır, hepsi birbirine göre ayarlıdır. */
const LEVEL: Record<Sound, number> = {
  pop: -16, gold: -17, bad: -15, slice: -17, whoosh: -24, star: -18, hit: -14, tick: -22, go: -18, win: -14, end: -16,
  brush: -30, fill: -19, save: -18, undo: -22, tok: -16, zil: -18,
};

export function wav(pcm: Float32Array, rate = RATE): Blob {
  const out = new DataView(new ArrayBuffer(44 + pcm.length * 2));
  const text = (at: number, s: string) => [...s].forEach((c, i) => out.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF");
  out.setUint32(4, 36 + pcm.length * 2, true);
  text(8, "WAVEfmt ");
  out.setUint32(16, 16, true);
  out.setUint16(20, 1, true);
  out.setUint16(22, 1, true);
  out.setUint32(24, rate, true);
  out.setUint32(28, rate * 2, true);
  out.setUint16(32, 2, true);
  out.setUint16(34, 16, true);
  text(36, "data");
  out.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, pcm[i]!)) * 32_000, true);
  return new Blob([out.buffer], { type: "audio/wav" });
}

/** Denemede sesin gerçekten duyulur ve kırpılmamış olduğuna bakılır. */
export function pcmOf(sound: Sound): Float32Array {
  const { pcm } = MAKE[sound]();
  const gain = 10 ** (LEVEL[sound] / 20) / pcm.reduce((a, b) => Math.max(a, Math.abs(b)), 1e-6);
  return pcm.map((x) => x * gain);
}

export interface SoundDeps {
  /** Seçili hoparlöre bağlı ses öğesi (`speaker.output`) */
  element(): HTMLAudioElement;
  /** 0-1; arayüz sesleri kapalıysa 0 */
  volume(): number;
  /** Jarvis ya da kullanıcı konuşuyor: oyunun sesi araya girmesin. */
  quiet(): boolean;
}

/** Aynı ses üst üste gelebilir; her birinden bu kadar öğe tutulur. */
const COPIES = 3;
/** Ses öğeleri uygulama boyunca saklanır: her açılışta yenisi yaratılsa hoparlör listesinde birikirler. */
const players = new Map<Sound, { list: HTMLAudioElement[]; next: number }>();

/** Şarkının öğesi de bir kez yaratılır; şarkı bitince içi boşaltılır. */
let singer: HTMLAudioElement | undefined;
/** Şarkı vuruş seslerini bastırmasın. */
const SONG_GAIN = 0.22;

export class Sounds {
  private song?: string | undefined;

  constructor(private deps: SoundDeps) {}

  /** Bütün sesler toplam birkaç milisaniyede hesaplanır. */
  prepare(): void {
    for (const name of Object.keys(MAKE) as Sound[]) this.get(name);
  }

  private get(name: Sound): { list: HTMLAudioElement[]; next: number } {
    let p = players.get(name);
    if (!p) {
      const url = URL.createObjectURL(wav(pcmOf(name)));
      p = { list: Array.from({ length: COPIES }, () => Object.assign(this.deps.element(), { src: url })), next: 0 };
      for (const el of p.list) el.preservesPitch = false;
      players.set(name, p);
    }
    return p;
  }

  /** Şarkıyı hazırlar; `sing` ile başlar. */
  load(pcm: Float32Array): void {
    this.hush();
    singer ??= this.deps.element();
    singer.src = this.song = URL.createObjectURL(wav(pcm));
  }

  /** Şarkıyı sürdürür ya da durdurur. Jarvis konuşurken kısılır ama saati işler. Döndürdüğü: kaçıncı saniyede */
  sing(on: boolean): number | undefined {
    if (!this.song || !singer) return undefined;
    singer.volume = this.deps.quiet() ? 0 : Math.min(1, this.deps.volume() * SONG_GAIN);
    if (on && singer.paused && !singer.ended) void singer.play().catch(() => {});
    else if (!on && !singer.paused) singer.pause();
    return singer.currentTime || undefined;
  }

  hush(): void {
    if (!this.song) return;
    singer?.pause();
    singer?.removeAttribute("src");
    singer?.load();
    URL.revokeObjectURL(this.song);
    this.song = undefined;
  }

  play(name: Sound, { gain = 1, random = Math.random as Random, vary = 0.06 } = {}): void {
    const volume = this.deps.volume() * gain;
    if (!volume || this.deps.quiet()) return;
    const p = this.get(name);
    const el = p.list[p.next++ % COPIES]!;
    el.volume = Math.min(1, volume);
    el.playbackRate = 1 + (random() - 0.5) * 2 * vary;
    el.currentTime = 0;
    void el.play().catch(() => {});
  }
}
