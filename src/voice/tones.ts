import { softEdges } from "./pcm";

/**
 * Arayüz sesleri. Hazır ses dosyası yoktur, hepsi burada hesaplanır.
 *
 * Ses dili, hareket diliyle (motion.css) aynıdır: önce ışık, yani kısa bir hava sesi; arkasından biçim, yani cam gibi bir nota.
 * - Açılan yükselir, kapanan alçalır; süreler o andaki animasyonun süresidir.
 * - Bütün notalar tek bir akordan gelir (re majör beşli dizi): üst üste binseler de uyumsuz çıkmazlar.
 * - Hata bu akorun dışındadır ve boğuktur; bakmadan ayırt edilir.
 */
export const TONE_RATE = 44_100;

const D3 = 146.83;
const A3 = 220;
const D4 = 293.66;
const FS4 = 369.99;
const D5 = 587.33;
const E5 = 659.26;
const FS5 = 739.99;
const A5 = 880;
const B5 = 987.77;
const D6 = 1174.66;
const FS6 = 1479.98;

/** Mod adımları sırayla bu oranlarla yükselir. */
export const LADDER = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2, 9 / 4, 5 / 2];

const TURN = Math.PI * 2;

class Sheet {
  readonly left: Float32Array;
  readonly right: Float32Array;
  private seed = 7;

  constructor(readonly seconds: number) {
    this.left = new Float32Array(Math.round(seconds * TONE_RATE));
    this.right = new Float32Array(this.left.length);
  }

  private noise(): number {
    this.seed = (this.seed * 1_103_515_245 + 12_345) & 0x7fffffff;
    return this.seed / 0x3fffffff - 1;
  }

  /** `at` anından başlayarak `length` saniye boyunca her örnek için `sample(t)`; `pan` -1 sol, 1 sağ */
  private write(at: number, length: number, pan: number, sample: (t: number) => number): void {
    const from = Math.round(at * TONE_RATE);
    const to = Math.min(this.left.length, from + Math.round(length * TONE_RATE));
    const l = Math.cos(((pan + 1) * Math.PI) / 4) * Math.SQRT2;
    const r = Math.sin(((pan + 1) * Math.PI) / 4) * Math.SQRT2;
    for (let i = from; i < to; i++) {
      const v = sample((i - from) / TONE_RATE);
      this.left[i]! += v * l;
      this.right[i]! += v * r;
    }
  }

  /** Cam gibi nota: hızlı başlar, üst sesleri önce söner. */
  glass(freq: number, at: number, amp: number, decay: number, pan = 0, attack = 0.004): this {
    return this.strike([[1, 1, 1], [2.003, 0.3, 0.55], [3.01, 0.1, 0.34], [5.42, 0.035, 0.18]], freq, at, amp, decay, pan, attack);
  }

  /** Tahtaya vurmak gibi boğuk nota. Üst sesleri katlı değildir; yoksa mikrofon onu insan sesi sanıyor. */
  wood(freq: number, at: number, amp: number, decay: number): this {
    return this.strike([[1, 1, 1], [2.76, 0.32, 0.35], [5.4, 0.1, 0.16]], freq, at, amp, decay, 0, 0.002);
  }

  private strike(partials: [ratio: number, level: number, life: number][], freq: number, at: number, amp: number, decay: number, pan: number, attack: number): this {
    for (const [ratio, level, life] of partials) {
      this.write(at, decay * life * 7, pan, (t) => {
        const rise = t < attack ? 0.5 - 0.5 * Math.cos((Math.PI * t) / attack) : 1;
        return level * amp * rise * Math.sin(TURN * freq * ratio * t) * Math.exp(-t / (decay * life));
      });
    }
    return this;
  }

  /** Bir perdeden ötekine kayan yumuşak ses; `peak`: en gür olduğu yer (0-1) */
  glide(from: number, to: number, at: number, length: number, amp: number, peak = 0.3, pan = 0): this {
    let phase = 0;
    this.write(at, length, pan, (t) => {
      const x = t / length;
      phase += (TURN * from * (to / from) ** x) / TONE_RATE;
      return (Math.sin(phase) + 0.18 * Math.sin(2 * phase)) * swell(x, peak) * amp;
    });
    return this;
  }

  /** Işığın sesi: süzgeci kayan, iki kulakta ayrı hafif hışırtı */
  air(from: number, to: number, at: number, length: number, amp: number, peak = 0.35, width = 1.6): this {
    for (const pan of [-0.7, 0.7]) {
      let low = 0;
      let band = 0;
      this.write(at, length, pan, (t) => {
        const x = t / length;
        const f = 2 * Math.sin((Math.PI * from * (to / from) ** x) / TONE_RATE);
        low += f * band;
        band += f * (this.noise() - low - band / width);
        return band * swell(x, peak) * amp;
      });
    }
    return this;
  }

  /** Göğüste hissedilen kısa, tok vuruş */
  thump(from: number, to: number, at: number, length: number, amp: number): this {
    let phase = 0;
    this.write(at, length, 0, (t) => {
      const x = t / length;
      phase += (TURN * (to + (from - to) * Math.exp(-7 * x))) / TONE_RATE;
      return Math.sin(phase) * Math.min(1, t / 0.006) * (1 - x) ** 2 * amp;
    });
    return this;
  }

  /** Küçük bir odanın yankısı: sesler havada asılı kalmaz, bir yere ait olur. */
  room(amount: number): this {
    for (const [ms, gain] of [[23, 0.5], [41, 0.36], [67, 0.24], [97, 0.15]] as const) {
      const d = Math.round((ms / 1000) * TONE_RATE);
      for (let i = this.left.length - 1; i >= d; i--) {
        this.left[i]! += this.right[i - d]! * gain * amount;
        this.right[i]! += this.left[i - d]! * gain * amount;
      }
    }
    return this;
  }
}

/** Yumuşak yükselip alçalan zarf; en gür yeri `peak` */
const swell = (x: number, peak: number) => (x < peak ? Math.sin((Math.PI / 2) * (x / peak)) ** 2 : Math.cos((Math.PI / 2) * ((x - peak) / (1 - peak))) ** 2);

interface Recipe {
  /** Tepe düzeyi (dBFS) */
  db: number;
  /** Yanındaki hareketin `motion.css` içindeki adı */
  motion: string;
  make(): Sheet;
}

const RECIPES = {
  /** Düğmeye basınca: tırnakla cama dokunmak gibi */
  press: { db: -20, motion: "button:active", make: () => new Sheet(0.06).air(3600, 1900, 0, 0.018, 1, 0.1).glass(D6, 0.002, 0.35, 0.012) },
  on: { db: -17, motion: "pop, flare", make: () => new Sheet(0.42).air(900, 3400, 0, 0.13, 0.25).glass(A5, 0, 0.8, 0.05, -0.2).glass(FS6, 0.055, 0.7, 0.07, 0.2).room(0.3) },
  off: { db: -19, motion: "dim", make: () => new Sheet(0.34).air(2600, 700, 0, 0.13, 0.25, 0.15).glass(A5, 0, 0.6, 0.035, 0.2).glass(D5, 0.055, 0.8, 0.055, -0.2).room(0.25) },
  /** Reaktöre dokununca */
  orb: { db: -15, motion: "#orb:active", make: () => new Sheet(0.4).thump(120, 55, 0, 0.12, 0.8).glass(D5, 0.01, 0.6, 0.06).air(700, 2400, 0, 0.16, 0.2).room(0.3) },
  /** Dinlemeye başlayınca, dışarı yayılan dalga */
  listen: { db: -18, motion: "wave-out", make: () => new Sheet(0.62).air(700, 3000, 0, 0.3, 0.22, 0.25).glass(D5, 0, 0.6, 0.08, -0.25, 0.012).glass(A5, 0.075, 0.8, 0.1, 0.25, 0.012).room(0.4) },
  /** Düşünmeye başlayınca, içeri toplanan dalga */
  think: { db: -24, motion: "wave-in", make: () => new Sheet(0.62).air(4200, 1300, 0, 0.6, 0.5, 0.7).glass(D6, 0.06, 0.25, 0.05, -0.5, 0.03).glass(A5, 0.2, 0.35, 0.06, 0.4, 0.03).glass(D5, 0.34, 0.5, 0.07, 0, 0.03).room(0.3) },
  /** Yazılan mesaj uçup gidince */
  send: { db: -20, motion: "launch", make: () => new Sheet(0.36).air(800, 5200, 0, 0.2, 0.7, 0.45).glide(D5, D6, 0, 0.13, 0.35, 0.4).glass(D6, 0.1, 0.3, 0.04).room(0.25) },
  /** Sessiz modda cevap gelince */
  reply: { db: -18, motion: "msg assistant", make: () => new Sheet(0.6).glass(FS5, 0, 0.7, 0.08, -0.2, 0.01).glass(B5, 0.07, 0.8, 0.11, 0.2, 0.01).room(0.4) },
  /** Hata: sarsıntıyla aynı üç vuruş, dizinin dışında ve boğuk */
  error: { db: -17, motion: "jolt", make: () => new Sheet(0.46).wood(523.25, 0, 1, 0.022).wood(466.16, 0.105, 0.9, 0.022).wood(392, 0.21, 0.85, 0.03).room(0.15) },
  open: { db: -21, motion: "dialog[open]", make: () => new Sheet(0.46).air(500, 3000, 0, 0.26, 0.8, 0.45).glass(D5, 0.03, 0.35, 0.07, -0.2).glass(A5, 0.09, 0.35, 0.08, 0.2).room(0.35) },
  close: { db: -23, motion: "dialog (kapanırken)", make: () => new Sheet(0.26).air(2600, 500, 0, 0.15, 0.8, 0.2).glass(D5, 0.02, 0.35, 0.035).room(0.25) },
  /** Onay sorusu: cevap bekleyen, havada kalan iki nota */
  ask: { db: -14, motion: "#confirm[open]", make: () => new Sheet(0.8).glass(A5, 0, 0.8, 0.1, -0.15).glass(E5, 0.13, 0.7, 0.1, 0.15).glass(B5, 0.26, 0.8, 0.14).room(0.4) },
  /** Ayar bölümleri arasında kayınca */
  tab: { db: -22, motion: "glide", make: () => new Sheet(0.2).air(1500, 2800, 0, 0.1, 0.5, 0.35).glide(D5, FS5, 0, 0.09, 0.45, 0.3).room(0.2) },
  /** Kaydırıcının her çentiği */
  notch: { db: -27, motion: "input[type=range]", make: () => new Sheet(0.03).glass(A5, 0, 1, 0.005, 0, 0.001) },
  /** Mod başlıyor: iki ışık dalgası ve açılan akor */
  modeStart: {
    db: -12,
    motion: "shock",
    make: () => {
      const s = new Sheet(1.7).thump(130, 42, 0, 0.55, 1).thump(110, 46, 0.14, 0.45, 0.55).air(260, 5200, 0, 0.6, 0.32, 0.4);
      for (const [i, f] of [D3, A3, D4, FS4].entries()) s.glide(f, f * 1.002, 0.02, 1.5, 0.13, 0.22, i % 2 ? 0.5 : -0.5);
      return s.glass(D5, 0.14, 0.22, 0.16, -0.4).glass(A5, 0.21, 0.2, 0.18, 0.4).glass(D6, 0.28, 0.16, 0.2).room(0.45);
    },
  },
  /** Modun adımı yapıldı; her adımda bir basamak yükselir (`LADDER`) */
  step: { db: -19, motion: "#moment li .mark", make: () => new Sheet(0.3).glass(D5, 0, 1, 0.05).room(0.25) },
  stepBad: { db: -17, motion: "#moment li jolt", make: () => new Sheet(0.28).wood(466.16, 0, 1, 0.022).wood(392, 0.07, 0.8, 0.026).room(0.15) },
  /** "Hazır" */
  modeReady: { db: -14, motion: "#moment .state", make: () => new Sheet(1.1).glass(D5, 0, 0.6, 0.18, -0.4).glass(FS5, 0.03, 0.5, 0.18, 0.3).glass(A5, 0.06, 0.5, 0.2, -0.2).glass(D6, 0.1, 0.5, 0.24, 0.2).room(0.45) },
  /** Mod bitti: ışık içeri çekilip söner */
  modeEnd: { db: -13, motion: "shutdown", make: () => new Sheet(1).air(3600, 900, 0, 0.55, 0.2, 0.2).glass(D6, 0, 0.45, 0.06, 0.4).glass(A5, 0.14, 0.5, 0.07, -0.4).glass(D5, 0.3, 0.6, 0.1).thump(70, 36, 0.3, 0.45, 0.8).room(0.35) },
  /** Açılış: reaktör tutuşur */
  boot: { db: -14, motion: "ignite", make: () => new Sheet(1.5).air(900, 5200, 0, 0.8, 0.22, 0.6).thump(76, 38, 0, 0.7, 0.8).glass(D5, 0.1, 0.4, 0.16, 0.3).glass(A5, 0.22, 0.4, 0.17, -0.4).glass(D6, 0.34, 0.4, 0.2, 0.4).glass(FS6, 0.46, 0.34, 0.24).room(0.45) },
  /** Pencere geri gelince */
  wake: { db: -20, motion: "ignite 500ms", make: () => new Sheet(0.7).air(400, 3000, 0, 0.36, 0.5, 0.5).glass(D5, 0.1, 0.4, 0.09, -0.3).glass(A5, 0.17, 0.4, 0.11, 0.3).room(0.4) },
  /** Atölye: hologram belirince; ışık yükselir, biçim üstünde toplanır */
  holoIn: { db: -18, motion: "atölye: belirme", make: () => new Sheet(1).air(500, 4600, 0, 0.5, 0.4, 0.6).thump(90, 45, 0, 0.3, 0.3).glass(D5, 0.06, 0.35, 0.08, 0, 0.02).glass(A5, 0.16, 0.4, 0.09, -0.4, 0.02).glass(D6, 0.26, 0.4, 0.11, 0.4, 0.02).glass(FS6, 0.38, 0.3, 0.15, 0, 0.02).room(0.4) },
  /** Atölye: tutunca; kısa bir kavrama. Sık duyulur, bu yüzden en kısıklardandır. */
  holoGrab: { db: -24, motion: "atölye: tutma", make: () => new Sheet(0.18).thump(150, 80, 0, 0.07, 0.7).glass(A5, 0.004, 0.6, 0.022).glass(D6, 0.03, 0.45, 0.026).room(0.15) },
  /** Atölye: bırakınca; aynı ses, tersine */
  holoDrop: { db: -26, motion: "atölye: bırakma", make: () => new Sheet(0.24).air(2400, 900, 0, 0.09, 0.3, 0.2).glass(A5, 0, 0.45, 0.024).glass(D5, 0.04, 0.6, 0.036).room(0.2) },
  /** Atölye: hepsi kaldırılınca; ışık dağılır */
  holoClear: { db: -19, motion: "atölye: sıfırlama", make: () => new Sheet(0.8).air(4400, 600, 0, 0.45, 0.5, 0.2).glass(D6, 0, 0.45, 0.05, 0.4).glass(A5, 0.09, 0.45, 0.06, -0.4).glass(D5, 0.19, 0.5, 0.09).room(0.35) },
  // Spor: kullanıcı ekrandan uzaktadır, ses neyin sayıldığını söyler. Mikrofon açıkken de çaldığı için yalnızca cam ve tahta sesi vardır.
  /** Yerini aldı, başlayabilir */
  sporReady: { db: -17, motion: "spor: hazır", make: () => new Sheet(0.5).glass(D5, 0, 0.6, 0.06, -0.2).glass(A5, 0.09, 0.8, 0.1, 0.2).room(0.3) },
  /** Tekrar sayıldı; set ilerledikçe yükselir (`LADDER`) */
  sporRep: { db: -19, motion: "spor: sayı", make: () => new Sheet(0.24).glass(D5, 0, 1, 0.04).glass(D6, 0.004, 0.25, 0.02).room(0.2) },
  /** Yarım tekrar, sayılmadı */
  sporHalf: { db: -20, motion: "spor: düzeltme", make: () => new Sheet(0.2).wood(392, 0, 1, 0.028).room(0.15) },
  /** Dinlenmenin ve sürenin son saniyeleri */
  sporTick: { db: -23, motion: "spor: sayı", make: () => new Sheet(0.12).glass(A5, 0, 1, 0.018).room(0.15) },
  /** Set bitti */
  sporSet: { db: -16, motion: "spor: set", make: () => new Sheet(0.8).glass(D5, 0, 0.6, 0.08, -0.3).glass(FS5, 0.08, 0.6, 0.09, 0.1).glass(A5, 0.16, 0.8, 0.14, 0.3).room(0.35) },
  /** Günün sporu bitti */
  sporDone: { db: -14, motion: "spor: son", make: () => new Sheet(1.3).glass(D5, 0, 0.6, 0.12, -0.4).glass(A5, 0.12, 0.6, 0.14, 0.3).glass(D6, 0.24, 0.6, 0.18, -0.2).glass(FS6, 0.38, 0.5, 0.24, 0.2).room(0.45) },
  /** Sayaç çaldı; arayüz sesleri kapalıyken de duyulur */
  alarm: {
    db: -7,
    motion: "-",
    make: () => {
      const s = new Sheet(1.7);
      for (const at of [0, 0.62]) s.glass(D5, at, 0.7, 0.14, -0.2).glass(A5, at + 0.12, 0.8, 0.16, 0.2).glass(D6, at + 0.24, 0.8, 0.2);
      return s.room(0.4);
    },
  },
} satisfies Record<string, Recipe>;

export type Tone = keyof typeof RECIPES;
export const TONES = Object.keys(RECIPES) as Tone[];
export const motionOf = (tone: Tone): string => RECIPES[tone].motion;
export const peakOf = (tone: Tone): number => 10 ** (RECIPES[tone].db / 20);

export function render(tone: Tone): [Float32Array, Float32Array] {
  const { left, right } = RECIPES[tone].make();
  let peak = 0;
  for (const side of [left, right]) for (const v of side) peak = Math.max(peak, Math.abs(v));
  const gain = peakOf(tone) / peak;
  for (const side of [left, right]) {
    for (let i = 0; i < side.length; i++) side[i]! *= gain;
    softEdges(side, TONE_RATE, 0.0005, Math.min(0.08, side.length / TONE_RATE / 4));
  }
  return [left, right];
}
