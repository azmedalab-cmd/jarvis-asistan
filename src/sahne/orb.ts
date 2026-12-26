import { clamp, mix, smooth, type Mood } from "./look";
import { dipOf, dressOf, FILL, Stone, type Dress, type Light, type Rgb } from "./stone";

/**
 * Yüzen küre: Velmor'un masaüstündeki gece taşı (`stone.ts`). Her şeyi oyuğundaki ışıkla anlatır: ışık V'de erimiş altın
 * gibi durur; seslenince uçlara yürür, düşünürken oyukları dolaşır, taş eğilince yana akar. "Evet"te V'nin yalnızca kısa
 * ve uzun kolu yanar, logo bir onay işaretine döner. Taşın üstüne ayrıca simge konmaz.
 *
 * Küre saniyede en çok 12 kez çizilir (uygulamada fazlası işlemciyi yorar). Elle çizilen filmlerin hızı da budur: onun
 * için burada süre değil resim sayılır. Her geçiş, tek tek seçilmiş birkaç duruştur (`INTO`, `ACTS`); `k`, o resimde eski
 * duruştan yenisine ne kadar varıldığıdır. Yarıda kalan geçişin yerine yenisi hemen başlayabilir.
 */
export const ORB = {
  /** Saniyedeki resim */
  frames: 12,
  /** Pencerenin eni ve kürenin yarıçapı (CSS pikseli); aradaki pay ışıması ve gölgesi içindir. */
  size: 76,
  radius: (76 / 2) * FILL,
} as const;

export interface Pose extends Light {
  /** Bütün kürenin esnemesi (artı uzar, eksi basılır) ve kalkması (yarıçapın payı) */
  squash: number;
  rise: number;
  /** O resimde halkadan yayılmaya başlayan dalganın gücü */
  toll: number;
}
export type OrbPhase = Exclude<Mood, "error" | "asleep">;
/** Taşın yerine konabilen başka bir çizim (`orb-own.ts`). `rested`: hareketi bitti, sonra çizilmeyecek */
export interface OrbOwn {
  draw(g: CanvasRenderingContext2D, size: number, pose: Pose, now: { phase: OrbPhase; level: number; camera: boolean; calm: boolean; rested: boolean }): void;
}

const WAITING: Pose = {
  yaw: 0.12, pitch: 0.105, roll: 0, sink: 0, lo: -0.525, hi: 0.525, soft: 0.25, heat: 0.75, ring: 0.75, arc: 0.45, chase: 0, turn: 0, halo: 0.25, warm: 0, life: 1, born: 1, squash: 0, rise: 0, toll: 0,
};
/** Hâlin durduğu yer. Dinlerken ve konuşurken sese göre, düşünürken dolaşan ışıkla bunun üstünde oynar. */
const REST: Record<OrbPhase, Pose> = {
  // Mikrofon kapalı: ışığı sönmüş, logo öne düşmüştür.
  off: { ...WAITING, yaw: 0.075, pitch: -0.225, lo: 0, hi: 0, heat: 0, ring: 0, arc: 0, halo: 0, life: 0 },
  // Mikrofona ulaşamıyor: ışık yalnızca bir kola, o da yarıya kadar çıkabilir.
  lost: { ...WAITING, yaw: -0.16, pitch: -0.1, roll: 0.14, lo: -0.5, hi: -0.02, soft: 0.16, heat: 0.5, ring: 0.06, arc: 0.12, halo: 0.12, life: 0.5 },
  waiting: WAITING,
  hearing: { ...WAITING, yaw: 0, pitch: 0, lo: -1.05, hi: 1.05, heat: 0.95, ring: 0.9, arc: 0.9, halo: 0.34 },
  thinking: { ...WAITING, yaw: 0, pitch: 0, lo: -0.3, hi: 0.3, heat: 0.55, ring: 0.8, arc: 0.4, chase: 1, halo: 0.27 },
  speaking: { ...WAITING, yaw: 0, pitch: 0, lo: -0.74, hi: 0.74, heat: 1.05, ring: 1.05, arc: 0.6, halo: 0.42, warm: 0.7 },
};

type Frame = Partial<Pose> & { k?: number };
type Sheet = readonly Frame[];
/** Işığı dibe toplar: atılmadan önceki soluk */
const GATHER: Frame = { k: 0.5, lo: -0.16, hi: 0.16, soft: 0.12, heat: 1.35, arc: 0.3, chase: 0, squash: -0.06 };
/** Hâle geçerken sırayla çizilen duruşlar; yazılmayan kol eski duruşla yeninin arasıdır. */
const INTO: Record<OrbPhase, Sheet> = {
  // Işık dibe çekilir, soğur; logo öne düşer.
  off: [{ k: 0.22 }, { k: 0.45 }, { k: 0.38, pitch: 0.02 }, { k: 0.66 }, { k: 0.84 }, { k: 0.95 }],
  // Yükselmek ister, bir kolda kırılır; bir kez daha dener.
  lost: [
    { k: 0.3, lo: -0.85, hi: 0.8, heat: 1.15, ring: 0.9, squash: 0.05 }, { k: 0.5, lo: -0.6, hi: 0.3, heat: 0.5, ring: 0.25, squash: -0.05 }, { k: 0.8, lo: -0.2, hi: 0.1, heat: 0.35 },
    { k: 0.8, lo: -0.75, hi: 0.35, heat: 0.85, ring: 0.3, squash: 0.02 }, { lo: -0.6, hi: 0.1, heat: 0.6 }, { lo: -0.4, heat: 0.42 },
  ],
  // Uçlardaki ışık ağır ağır iner, kora döner; taş kendi köşesine bakar.
  waiting: [{ k: 0.22 }, { k: 0.46 }, { k: 0.68 }, { k: 0.85 }, { k: 0.96 }],
  // Seslenince: ışık dibe toplanır, uçlara fırlar, yayları tutuşturur.
  hearing: [GATHER, { lo: -0.72, hi: 0.72, soft: 0.14, heat: 1.35, arc: 0.45, squash: 0.08, rise: 0.06 }, { lo: -1.25, hi: 1.25, heat: 1.3, ring: 1.3, arc: 1.15, halo: 0.5, squash: -0.025, toll: 0.6 }, { ring: 1.05, squash: 0.01 }],
  // Işık dibe toplanıp yola çıkar.
  thinking: [GATHER, { k: 0.8, lo: -0.2, hi: 0.2, heat: 1, chase: 0.6, squash: 0.03 }],
  speaking: [GATHER, { lo: -1.05, hi: 1.05, heat: 1.5, ring: 1.4, halo: 0.6, warm: 1, squash: 0.06, rise: 0.03, toll: 0.9 }, { heat: 1.2, squash: -0.02 }],
};
const DARK: Frame = { heat: 0, ring: 0, arc: 0, halo: 0 };
/** Belirir: havada bir kıvılcım, ondan V, V'nin çevresinde taş; ışık yayları da yakıp yerine iner. */
const SHOW: Sheet = [
  { ...DARK, born: 0, yaw: 0, pitch: 0, chase: 0, lo: -0.05, hi: 0.05, soft: 0.05, heat: 1.7 }, { ...DARK, born: 0, yaw: 0, pitch: 0, chase: 0, lo: -0.5, hi: 0.5, soft: 0.1, heat: 1.6 },
  { ...DARK, born: 0, yaw: 0, pitch: 0, chase: 0, lo: -1.25, hi: 1.25, heat: 1.5, ring: 0.5 }, { born: 0.36, yaw: 0, pitch: 0, chase: 0, lo: -1.25, hi: 1.25, heat: 1.35, ring: 1.3, arc: 0.3, halo: 0 },
  { born: 0.74, yaw: 0, pitch: 0, chase: 0, lo: -1.2, hi: 1.2, heat: 1.2, ring: 1.2, arc: 1, halo: 0, squash: 0.03 }, { yaw: 0, pitch: 0, chase: 0, lo: -1.1, hi: 1.1, heat: 1.05, ring: 1.05, arc: 1, halo: 0.5, squash: -0.04 },
  { k: 0.4, squash: 0.02 }, { k: 0.75 },
];
/** Oyun açılınca ya da ayar kapanınca: taş kenardan V'ye doğru erir, ışık dibine akıp bir kıvılcımla söner. */
const HIDE: Sheet = [
  { k: 0, yaw: 0, pitch: 0, lo: -1.1, hi: 1.1, heat: 1.15, ring: 1.1, arc: 0.8, squash: -0.03 }, { yaw: 0, pitch: 0, born: 0.72, lo: -1.2, hi: 1.2, heat: 1.3, ring: 1.1, arc: 0.6, halo: 0 },
  { ...DARK, yaw: 0, pitch: 0, born: 0.32, lo: -1.2, hi: 1.2, heat: 1.4, ring: 0.8 }, { ...DARK, yaw: 0, pitch: 0, born: 0, lo: -0.7, hi: 0.7, heat: 1.4 }, { ...DARK, yaw: 0, pitch: 0, born: 0, lo: -0.08, hi: 0.08, soft: 0.05, heat: 1.6 },
];
/** Haber verirken hâli ne olursa olsun uyanık ve öne dönüktür. */
const AWAKE: Pose = { ...WAITING, yaw: 0, pitch: 0, ring: 1, arc: 0.7, halo: 0.36 };
const awake = (more: Frame): Frame => ({ ...AWAKE, ...more });
/** Bekleyen soruda durduğu yer: başı eğik, halkası parlak, ışığı iki kolda dengede. */
const ASKING = awake({ roll: -0.22, lo: -0.62, hi: 0.62, soft: 0.12, heat: 0.95, ring: 1.45, arc: 1, halo: 0.42, warm: 0.35 }) as Pose;
/** Işık yana akar: `s` artıysa sol kol dolar, sağ kol boşalır. */
const slosh = (s: number, more: Frame = {}): Frame => awake({ lo: -0.62 - s, hi: 0.62 - s, soft: 0.14, heat: 1.1, ring: 1.1, ...more });
/** Onay işareti: V'nin sol kolunun dibe yakın yarısı ve sağ kolunun tamamı; kalemle yazılır gibi soldan sağa yürür. */
const TICK = { lo: -0.5, hi: 1.3, soft: 0.07, heat: 1.35, ring: 0.12, arc: 0.3, roll: -0.2, halo: 0.4, warm: 0.6 };
const tick = (more: Frame): Frame => awake({ ...TICK, ...more });
const WRITE: Sheet = [
  tick({ lo: -0.5, hi: -0.3, roll: -0.08 }), tick({ hi: 0.05, roll: -0.12 }), tick({ hi: 0.5, roll: -0.17 }), tick({ hi: 1.3, heat: 1.6, pitch: -0.12, squash: -0.05, toll: 1, halo: 0.6, warm: 1 }), tick({ pitch: 0.05, squash: 0.03 }),
  ...Array.from({ length: 6 }, () => tick({})),
];
const BACK: Sheet = [{ k: 0.35 }, { k: 0.7 }, { k: 0.92 }];
/** Zil gibi sallanan taş: ışığı bir resim geriden iki kola çarpar; her vuruşta halkadan bir dalga yayılır. */
const BELL: Sheet = Array.from({ length: 15 }, (_, n) => {
  const at = (m: number) => 0.34 * Math.exp(-m / 7.5) * Math.sin(((m + 1) * Math.PI) / 3);
  return slosh(1.7 * at(n - 0.8), { roll: at(n), rise: 0.12 * Math.abs(at(n)), ring: 1.1 + (n % 3 === 1 ? 0.5 : 0) * Math.exp(-n / 9), toll: n % 3 === 1 && n < 11 ? Math.exp(-n / 9) : 0, warm: 0.6 * Math.exp(-n / 9) });
});
/** Işığını Pilot'un imlecine verir: V kalkıp gider, oyuk boş kalır; taş geri teper. İlk resimde kıpırdamaz (`send`). */
const THROW: Sheet = [{ halo: 0.6, warm: 0.9, arc: 1 }, { halo: 0.42, warm: 0.4, squash: -0.07, rise: -0.06 }, { squash: 0.035, rise: 0.02 }, { squash: -0.01 }];
const GIVEN: Frame = { lo: 0, hi: 0, heat: 0, ring: 0, chase: 0, arc: 0.75, halo: 0.3, warm: 0 };
/** V yerine oturur: oyuk bir anda dolar, sonra taş ezilip toparlanır. İlk resimde imlecin V'si daha üstündedir, tam çakışırlar. */
const CATCH: Sheet = [awake({ lo: -1.25, hi: 1.25, heat: 1.6, ring: 1.5, arc: 1, halo: 0.65, warm: 1, toll: 1 }), awake({ lo: -1.15, hi: 1.15, heat: 1.35, ring: 1.3, arc: 0.95, halo: 0.5, warm: 0.6, squash: -0.08, rise: -0.05 }), { k: 0.5, squash: 0.04, rise: 0.02 }, { k: 0.85, squash: -0.01 }];

export type OrbTask = "remind" | "ask" | "yes" | "no" | "done";
/** Kısa işler */
const ACTS: Record<OrbTask, Sheet> = {
  remind: [GATHER, ...BELL, ...BACK],
  // Tartar: ışık bir kola, bir öbürüne akar, dengede durur; cevaba kadar öyle kalır ve hiç çizilmez.
  ask: [GATHER, slosh(0.55, { roll: 0.2 }), slosh(0.62, { roll: 0.24 }), slosh(-0.3, { roll: -0.08 }), slosh(-0.62, { roll: -0.27 }), slosh(-0.4, { roll: -0.27 }), slosh(0.16, { roll: -0.2, ring: 1.3 }), { squash: 0.02, toll: 0.8 }],
  yes: [{ k: 0, lo: -0.5, hi: -0.1, soft: 0.1, heat: 1.2 }, ...WRITE, ...BACK],
  // Başını sallar; ışığı uçlardan dibe çekilip söner.
  no: [slosh(0.1, { yaw: -0.36, lo: -0.6, hi: 0.5 }), slosh(0, { yaw: 0.34, lo: -0.42, hi: 0.5, heat: 0.95, ring: 0.8 }), slosh(0, { yaw: -0.26, lo: -0.34, hi: 0.24, heat: 0.8, ring: 0.5 }), slosh(0, { yaw: 0.16, lo: -0.14, hi: 0.18, heat: 0.65, ring: 0.3, arc: 0.4 }), ...Array.from({ length: 4 }, () => slosh(0, { lo: -0.02, hi: 0.02, heat: 0.4, ring: 0.1, arc: 0.25, halo: 0.2 })), ...BACK],
  done: [GATHER, ...WRITE, ...BACK],
};

/** Az harekette kısa işin durduğu duruş ve resim sayısı */
const HOLD: Record<OrbTask, Frame> = { remind: slosh(0, { ring: 1.5, warm: 0.6 }), ask: {}, yes: tick({}), no: slosh(0, { lo: -0.02, hi: 0.02, heat: 0.4, ring: 0.1 }), done: tick({}) };
const STILL = 20;
/** Dolaşan ışığın bir resimde gittiği yol: turu 2,4 saniye sürer. */
const STRIDE = 1 / 29;
/** Sesin dipten uçlara varması kaç resim sürer */
const ECHO = 5;
/** Taşın yüzünde yayılan dalga: halkanın kıyısından başlar, bir resimde bu kadar gider, kenarda biter. */
const WAVE = { from: 0.34, stride: 0.115, to: 1.62, fade: 0.93 };

const between = (a: Pose, b: Pose, k: number): Pose => {
  if (k >= 1) return { ...b };
  const out = { ...b };
  for (const key of Object.keys(b) as (keyof Pose)[]) out[key] = mix(a[key], b[key], k);
  return { ...out, turn: b.turn, squash: b.squash, rise: b.rise, toll: b.toll };
};

export class OrbFace {
  /** Az hareket: hâller geçişsiz değişir, sesle oynamaz; kısa işler durduğu yerde görünür. */
  calm = false;
  /** Kamera açık: taşa gömülü mercek yanar. */
  camera = false;
  own?: OrbOwn | undefined;

  private dress: Dress = dressOf();
  private dressed = "";
  private stone = new Stone();
  private sheet: Sheet = [];
  private at = 0;
  private rested = false;
  /** Geçişin başladığı duruş */
  private from: Pose = { ...WAITING, born: 0 };
  private now: Pose = { ...WAITING, born: 0 };
  private task?: OrbTask | undefined;
  /** Cevap bekliyor */
  private asking = false;
  private shown = false;
  /** Işığı dışarıda: Pilot'un imleci olmuştur, oyuğu boştur. */
  private sent = false;
  private echo: number[] = Array(ECHO + 1).fill(0);
  private waves: [at: number, power: number][] = [];
  private comet = 0;
  /** Farenin üstünde gezindiği ya da imlecin uçtuğu yer (-1..1); taş ağırdır, oraya yumuşayarak döner (`gaze`, gücü `on`). */
  private aim?: { x: number; y: number } | undefined;
  private gaze = { x: 0, y: 0, on: 0 };
  private held = 0;
  /** Sürüklenirken istenen ve varılan yuvarlanma */
  private tug = { x: 0, y: 0 };
  private pull = { x: 0, y: 0 };
  private paper?: { size: number; canvas: HTMLCanvasElement; g: CanvasRenderingContext2D; image: ImageData } | undefined;

  /** Gizli başlar; `show(true)` ile belirir. */
  constructor(private phase: OrbPhase = "waiting") {}

  // ---- Söylenenler ----

  /** `own`: Ultron'un ya da reaktörün rengi, `loud`: konuşurken aldığı renk · `mode`: açık modun ışığı */
  wear(own?: Rgb, mode?: Rgb, loud?: Rgb): void {
    const name = [own, mode, loud].join("|");
    if (name === this.dressed) return;
    this.dressed = name;
    this.dress = dressOf(own, mode, loud);
  }
  /** Hâl değişti. */
  tell(phase: OrbPhase): void {
    if (phase === this.phase) return;
    this.phase = phase;
    if (phase === "thinking") this.comet = 0;
    if (this.asking || this.task || !this.shown || this.sent) return;
    this.play(INTO[phase]);
  }
  /** Hatırlatma, onay, bitti. `ask` cevabı (`yes`, `no`) ya da `release` gelene kadar durur. */
  work(task: OrbTask): void {
    if (!this.shown) return;
    // Soru küre gizliyken sorulmuştur: başı eğik durmuyorken cevabı veremez.
    if (!this.asking && task === "no") return;
    if (!this.asking && task === "yes") task = "done";
    this.asking = task === "ask";
    this.task = task;
    this.play(this.calm ? (this.asking ? [] : Array.from({ length: STILL }, () => HOLD[task])) : ACTS[task]);
  }
  release(): void {
    if (!this.asking) return;
    this.asking = false;
    this.task = undefined;
    this.play(BACK);
  }
  /** Işığı Pilot'un imleci olarak yola çıkar. V'nin dibinin yerini verir: kürenin ortasına göre (CSS pikseli). */
  send(): { x: number; y: number } {
    this.sent = true;
    this.quit();
    const { yaw, pitch, roll } = this.now;
    const { x, y } = dipOf(this.now);
    // Altın V, boşalan oyuğun tam üstünden kalksın: taş ilk resimde olduğu gibi durur.
    this.play([{ ...THROW[0], yaw, pitch, roll }, ...THROW.slice(1)]);
    return { x: x * ORB.radius, y: y * ORB.radius };
  }
  /** Işığı yine kendisinindir; `caught`: imleç küreye döndü, yoksa yolda söndü. */
  take(caught: boolean): void {
    this.sent = false;
    this.aim = undefined;
    this.quit();
    if (this.shown && !this.asking) this.play(caught ? CATCH : BACK);
  }
  /** Süren kısa iş yarıda kalır; soru cevabını bekler. */
  private quit(): void {
    if (!this.asking) this.task = undefined;
  }
  /** Küre görünür ya da çekilir. */
  show(on: boolean): void {
    if (on === this.shown) return;
    this.shown = on;
    this.asking = false;
    this.task = undefined;
    this.play(on ? SHOW : HIDE);
  }
  /** Fare üstündeyken ona döner (-1..1); verilmezse kendi hâline döner. */
  look(at?: { x: number; y: number }): void {
    this.aim = at;
  }
  /** Basılınca oyuk içeri çekilir, ışığı kollarda yükselir. */
  press(on: boolean): void {
    this.held = on ? 1 : -1;
  }
  /** Sürüklenirken gittiği yön, bir resimde alınan yol (CSS pikseli) */
  drag(x: number, y: number): void {
    const far = Math.hypot(x, y);
    const k = far ? smooth(far / 26) / far : 0;
    this.tug = { x: x * k, y: y * k };
  }
  /** Oyuklarında ışık dolaşıyor: düşünürken; ama ışığı dışarıdayken ve cevap beklerken değil. */
  private get roams(): boolean {
    return this.phase === "thinking" && this.shown && !this.sent && !this.asking;
  }
  private play(sheet: Sheet): void {
    this.sheet = this.calm && !this.task ? [] : sheet;
    this.at = 0;
    this.from = { ...this.now };
  }

  // ---- Bir resim ----

  /** Bir sonraki duruşa geçer. Artık değişmeyecekse `true`: yeni bir haber gelene kadar çizmek gerekmez. */
  frame(level = 0): boolean {
    const { phase, sheet, echo, gaze, pull, tug, aim, waves } = this;
    const loud = (phase === "hearing" || phase === "speaking") && this.shown && !this.calm;
    const heard = loud ? clamp(level) : 0;
    const rose = heard - echo[0]!;
    echo.pop();
    echo.unshift(heard);

    const rest: Pose = this.asking ? ASKING : this.sent ? { ...REST[phase], ...GIVEN } : REST[phase];
    const moving = this.at < sheet.length;
    const { k = 1, ...own } = sheet[this.at] ?? {};
    const now: Pose = (this.now = { ...between(this.from, rest, k), ...own });
    // Seçilmiş duruştan sonra gelen ara resimler ondan başlar.
    if (moving && k >= 1) this.from = { ...now };
    if (moving) this.at++;
    if (moving && this.task && !this.asking && this.at >= sheet.length) this.task = undefined;
    if (!this.shown && !moving) now.born = now.heat = now.halo = 0;

    // Yayılan dalgalar; konuşurken her hecenin başında bir yenisi
    for (const wave of waves) {
      wave[0] += WAVE.stride;
      wave[1] *= WAVE.fade;
    }
    while (waves[0] && waves[0][0] > WAVE.to) waves.shift();
    const last = waves.at(-1)?.[0] ?? 9;
    const free = !moving && !this.task && !this.asking;
    if (now.toll && !this.calm) waves.push([WAVE.from, now.toll]);
    else if (free && phase === "speaking" && heard > 0.12 && last > WAVE.from + 3.5 * WAVE.stride && (rose > 0.08 || last > 1.2)) waves.push([WAVE.from + 0.1, 0.4 + 0.6 * heard]);
    for (const [at, power] of waves) now.halo += 0.16 * power * Math.exp(-(((at - 1.5) / 0.16) ** 2));

    if (free && !this.sent) {
      if (phase === "hearing") Object.assign(now, { lo: now.lo - 0.2 * heard, hi: now.hi + 0.2 * heard, ring: now.ring + 0.2 * heard, arc: now.arc + 0.2 * heard, halo: now.halo + 0.08 * heard });
      if (phase === "speaking") Object.assign(now, { lo: now.lo - 0.42 * heard, hi: now.hi + 0.42 * heard, heat: now.heat + 0.35 * heard, ring: now.ring + 0.4 * heard, arc: now.arc + 0.35 * heard, halo: now.halo + 0.14 * heard, warm: now.warm + 0.3 * heard, squash: 0.02 * heard });
    }
    if (this.roams && !this.task) {
      // Işık dolaşır, taş onun bulunduğu yana hafifçe döner.
      if (!this.calm && this.at > 1) this.comet = (this.comet + STRIDE) % 1;
      now.turn = this.comet;
      const a = Math.PI * (4 * this.comet - 0.4);
      const side = this.comet < 0.5 ? 1 : -1;
      if (!this.calm) Object.assign(now, { yaw: now.yaw + side * 0.17 * Math.sin(Math.PI * ((this.comet * 2) % 1)), pitch: now.pitch + 0.13 * Math.sin(a) });
    } else now.chase = 0;
    // Bakış ve yuvarlanma her resimde yolun yarısından biraz çoğunu alır; varınca durur.
    const ease = (a: number, b: number) => (this.calm || Math.abs(a - b) < 0.015 ? b : mix(a, b, 0.58));
    const turns = !!aim && now.born === 1 && !this.task && !this.asking && !(this.sent && moving && this.at === 1);
    if (turns) Object.assign(gaze, gaze.on ? { x: ease(gaze.x, aim.x), y: ease(gaze.y, aim.y) } : aim);
    gaze.on = ease(gaze.on, turns ? 1 : 0);
    Object.assign(pull, { x: ease(pull.x, tug.x), y: ease(pull.y, tug.y) });
    const turning = gaze.on !== (turns ? 1 : 0) || (turns && (gaze.x !== aim.x || gaze.y !== aim.y));
    if (gaze.on) Object.assign(now, { yaw: mix(now.yaw, 0.52 * gaze.x, gaze.on), pitch: mix(now.pitch, -0.46 * gaze.y, gaze.on) });
    if (gaze.on && !this.sent && free && phase === "waiting") Object.assign(now, { lo: now.lo - 0.16 * gaze.on, hi: now.hi + 0.16 * gaze.on, heat: now.heat + 0.12 * gaze.on, arc: now.arc + 0.2 * gaze.on });
    if (this.held && now.born === 1) {
      const k = this.held > 0 ? 1 : -0.35;
      Object.assign(now, { sink: Math.max(0, k), squash: now.squash - 0.06 * k });
      if (now.heat > 0 && k > 0) Object.assign(now, { lo: now.lo - 0.24, hi: now.hi + 0.24, heat: now.heat + 0.2 });
    }
    const dragged = Math.hypot(pull.x, pull.y);
    // Gittiği yöne yuvarlanır; ışığı geride kalan kola yığılır.
    if (dragged > 0.02) Object.assign(now, { yaw: 0.6 * pull.x, pitch: -0.5 * pull.y, roll: now.roll - 0.16 * pull.x, lo: now.lo - 0.45 * pull.x, hi: now.hi - 0.45 * pull.x });
    // Son duruştan sonra hâlin kendisi de bir kez çizilir.
    this.rested = !moving && !loud && !turning && (!this.roams || this.calm) && !waves.length && !echo.some((v) => v > 0.02) && this.held >= 0 && dragged < 0.02;
    if (this.held < 0) this.held = 0;
    return this.rested;
  }

  // ---- Çizim ----

  /** `size`: tuvalin eni (piksel); küre ortasındadır. */
  draw(g: CanvasRenderingContext2D, size: number): void {
    const { now, stone, own, phase, camera, calm, rested } = this;
    const paper = this.sheetOf(size);
    if (now.born <= 0 && now.heat <= 0) return g.clearRect(0, 0, size, size);
    const { x, y } = this.pull;
    const far = Math.hypot(x, y);
    if (own) own.draw(paper.g, size, now, { phase, level: this.echo[0]!, camera, calm, rested });
    else {
      stone.draw(paper.image.data, size, now, this.dress, phase === "hearing" ? this.echo : [], this.waves, camera);
      if (!now.squash && !now.rise && far <= 0.02) return g.putImageData(paper.image, 0, 0);
      paper.g.putImageData(paper.image, 0, 0);
    }
    // Esnerken: resim ara tuvalden çekilerek çizilir.
    g.clearRect(0, 0, size, size);
    g.save();
    g.translate(size / 2, size / 2 - now.rise * (size / 2) * FILL);
    g.scale(1 - 0.7 * now.squash, 1 + now.squash);
    if (far > 0.02) {
      // Sürüklenince gittiği yöne uzar.
      const way = Math.atan2(y, x);
      g.rotate(way);
      g.scale(1 + 0.05 * far, 1 - 0.04 * far);
      g.rotate(-way);
    }
    g.drawImage(paper.canvas, -size / 2, -size / 2);
    g.restore();
  }
  /** Ara tuval: işlemcide durur, ekran kartının belleğini tutmaz. */
  private sheetOf(size: number) {
    if (this.paper?.size === size) return this.paper;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const g = canvas.getContext("2d", { willReadFrequently: true })!;
    return (this.paper = { size, canvas, g, image: g.createImageData(size, size) });
  }
}
