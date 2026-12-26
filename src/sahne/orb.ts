import { EYE } from "./eye";
import { Glyph, type GlyphName } from "./glyph";
import { ball, BALL_FLOATS, BALL_STRIP, LINES, lids, pose as draw, type Face, type Line } from "./lids";
import { clamp, mix, smooth, type Mood } from "./look";
import { seeded } from "./paint";
import { ROWS, type Thread } from "./thread";

/**
 * Yüzen küre: Velmor masaüstüne bu yuvarlak pencereden bakar. Göz, ana ekrandakiyle aynı çizgilerdir, yalnızca yakından
 * görünür; kürenin kenarı da ekranın kenar ışığıyla aynı maddeden bir ışık ipliğidir.
 *
 * Küre saniyede en çok 12 kez çizilir (uygulamada fazlası işlemciyi yorar). Elle çizilen filmlerin hızı da budur: onun
 * için burada süre değil resim sayılır. Her geçiş, tek tek seçilmiş birkaç duruştur (`INTO`, `ACTS`); arada hesaplanmış
 * ara resim yoktur, hızlı bakışta iris yana uzar (`smear`). Yarıda kalan geçişin yerine yenisi hemen başlayabilir.
 */
export const ORB = {
  /** Saniyedeki resim */
  frames: 12,
  /** Pencerenin eni ve kürenin yarıçapı (CSS pikseli); aradaki pay kenarın dalgası ve ışıması içindir. */
  size: 76,
  radius: 30,
} as const;

/** Kürenin yarıçapına sığan göz birimi ve kürenin ortasına gelen yer */
const SPAN = 226;
const MIDDLE = { x: 2, y: -22 };
/** Bu kadar yaklaşınca gözbebeği küreyi kaplar, iris altın bir kenar olarak kalır: işaretler böyle okunur. */
const DEEP = 1.92;
/** Uyurken göz geriye çekilir (`zoom` eksi): kapanan kapak bütün yayıyla görünür, yoksa düz bir çizgi gibi durur. */
const BACK = -0.4;
/** Geri çekilmiş gözün ortası */
const ASLEEP = { x: 22, y: 10 };
const TAU = Math.PI * 2;
type Rgb = readonly [number, number, number];
const LILAC: Rgb = [185, 164, 245];
const GOLD: Rgb = [255, 206, 120];

export interface Pose extends Face {
  /** Gözbebeğinin büyüklüğü, bakışın yeri (birim), irisin gittiği yöne uzaması */
  pupil: number;
  x: number;
  y: number;
  smear: number;
  /** Başın eğilmesi (radyan); bütün kürenin esnemesi (artı uzar, eksi basılır) ve kalkması (küre yarıçapının payı) */
  roll: number;
  squash: number;
  rise: number;
  /** Gözbebeğine yaklaşma, 0-1 */
  zoom: number;
  /** İşaretin görünürlüğü ve büyümesi; zilin, tokmağın salınımı; noktanın zıplaması */
  glyph: number;
  pop: number;
  swing: number;
  clap: number;
  hop: number;
  /** Kenarın parlaklığı; ışığın dipten iki yana yürümesi (0-1), kopukluğu (radyan) */
  rim: number;
  run: number;
  gap: number;
  /** Gözün sönüklüğü ve yanağın kızarması */
  dim: number;
  shy: number;
  /** Kürenin çizilmişliği: 0 yok, 1 tam */
  born: number;
}
const OPEN: Pose = {
  lid: 0.04, tilt: 0, smile: 0, brow: 0, pupil: 1, x: 0, y: 0, smear: 0, roll: 0, squash: 0, rise: 0, zoom: 0, glyph: 0, pop: 0, swing: 0, clap: 0, hop: 0,
  rim: 0.5, run: 1, gap: 0, dim: 0, shy: 0, born: 1,
};
export type OrbPhase = Exclude<Mood, "error" | "asleep">;
/** Hâlin durduğu yer. Dinlerken ve konuşurken sese göre, düşünürken dönen ışıkla bunun üstünde oynar. */
const REST: Record<OrbPhase, Pose> = {
  // Mikrofon kapalıyken gözü de kapalıdır.
  off: { ...OPEN, lid: 1, smile: 0.5, zoom: BACK, rim: 0.24, dim: 0.22 },
  // Mikrofona ulaşamıyor: iplik kopuk, bakışı mahcup.
  lost: { ...OPEN, lid: 0.3, tilt: 0.95, smile: 0.16, brow: 0.3, x: -36, y: 20, roll: 0.06, rim: 0.42, gap: 0.95, shy: 1, dim: 0.12 },
  waiting: { ...OPEN, smile: 0.12 },
  hearing: { ...OPEN, lid: -0.08, pupil: 1.22, brow: 0.35, rim: 1 },
  thinking: { ...OPEN, lid: 0.1, pupil: 0.84, x: 46, y: -25, brow: 0.2, rim: 0.34 },
  speaking: { ...OPEN, lid: 0, pupil: 1.16, glyph: 1, rim: 0.85 },
};

type Sheet = readonly Partial<Pose>[];
/** Hâle geçerken sırayla çizilen duruşlar; yazılmayan kol o hâlin kendisidir. */
const INTO: Record<OrbPhase, Sheet> = {
  // Uyuklar: kapağı düşer, bir an direnir, sonra bırakır.
  off: [
    { lid: 0.4, y: 8, smile: 0, zoom: 0, rim: 0.42, dim: 0 }, { lid: 0.76, y: 16, smile: 0, zoom: 0, rim: 0.38, dim: 0 }, { lid: 0.46, y: 12, smile: 0, zoom: 0, rim: 0.36, dim: 0, brow: 0.6 }, { lid: 0.66, y: 14, smile: 0.1, zoom: BACK * 0.15, rim: 0.32, dim: 0.06 },
    { smile: 0.2, zoom: BACK * 0.5, rim: 0.28, dim: 0.12, squash: -0.05 }, { smile: 0.35, zoom: BACK * 0.86, dim: 0.18, squash: 0.015 },
  ],
  // İplik kopar: göz irkilir, sıkıca kırpar, sonra kaçırır.
  lost: [
    { lid: -0.2, tilt: 0, pupil: 0.72, x: 14, y: -10, brow: 1.1, gap: 0.3, squash: 0.08, shy: 0, rim: 1 }, { lid: -0.18, tilt: 0, pupil: 0.7, x: 18, y: -12, brow: 1.1, gap: 1.35, squash: 0.03, shy: 0, rim: 0.8 },
    { lid: 0.95, tilt: 0, gap: 0.8, squash: -0.06, shy: 0.3, rim: 0.6 }, { lid: 0.9, tilt: 0.3, gap: 1.05, shy: 0.6 }, { lid: 0.55, tilt: 0.8, x: -18, y: 14 }, { lid: 0.36 },
  ],
  // Yerleşir: bir kez ağır ağır kırpar, kenarın ışığı iner.
  waiting: [{ lid: 0.45, rim: 0.8 }, { lid: 1, smile: 0.25, rim: 0.7, squash: -0.02 }, { lid: 1, smile: 0.25, rim: 0.62 }, { lid: 0.55, rim: 0.56 }, { lid: 0.18, squash: 0.01 }],
  // Seslenince: önce kısılıp basılır, sonra sıçrayıp açılır; ışık dipten iki yana yürüyüp tepede kapanır.
  hearing: [{ lid: 0.42, pupil: 0.9, brow: -0.2, squash: -0.085, run: 0, rim: 0.7 }, { lid: -0.24, pupil: 1.02, brow: 1.2, squash: 0.1, rise: 0.09, run: 0.5 }, { lid: -0.16, pupil: 1.4, brow: 0.8, squash: -0.03, rise: 0.02, run: 0.92 }, { pupil: 1.27, squash: 0.012 }],
  // Bakışı önce ters yana iner, sonra yukarı sıçrar.
  thinking: [{ lid: 0.6, x: -16, y: 12, pupil: 0.96, squash: -0.03, rim: 0.7 }, { lid: 0.2, x: 20, y: -12, smear: 0.55, rim: 0.5 }, { lid: 0, x: 54, y: -28, brow: 0.7, rim: 0.4 }],
  // Işık gözbebeğine dalar, göz kırpıp ağzını açar gibi halkayı yakar.
  speaking: [{ lid: 0.55, x: 14, y: -8, smear: 0.4, glyph: 0, pupil: 0.95 }, { lid: 1, smile: 0.55, glyph: 0, squash: -0.05 }, { lid: -0.1, pupil: 1.34, brow: 0.6, glyph: 1, pop: -0.45, squash: 0.06 }, { pupil: 1.22, pop: 0.14 }],
};
/** Küre belirir: ışık dipten iki yana çizer, tepede kavuşur; kapalı göz bir an gülümser ve açılır. */
const SHOW: Sheet = [
  { born: 0.1, lid: 1, rim: 1, dim: 1 }, { born: 0.38, lid: 1, rim: 1, dim: 1 }, { born: 0.74, lid: 1, rim: 1, dim: 0.7 }, { lid: 1, smile: 0.4, rim: 1, dim: 0.2, squash: -0.05 },
  { lid: 1, smile: 0.4, rim: 0.85, squash: -0.02 }, { lid: -0.14, pupil: 0.86, brow: 0.9, squash: 0.08, rise: 0.05, rim: 0.7 }, { lid: -0.04, pupil: 1.14, brow: 0.3, squash: -0.02, rim: 0.6 },
];
/** Belirirken gözün açıldığı resim */
const OPENS = 5;
/** Oyun açılınca ya da ayar kapanınca: göz yumulur, iplik dibe toplanır, bir kıvılcım kalır. */
const HIDE: Sheet = [{ lid: 0.6, rim: 0.7 }, { lid: 1, smile: 0.4, rim: 0.8, squash: -0.04 }, { lid: 1, born: 0.68, dim: 0.6, rim: 1 }, { lid: 1, born: 0.3, dim: 1, rim: 1 }, { lid: 1, born: 0.08, dim: 1, rim: 1 }, { born: 0, dim: 1, lid: 1 }];

/** İşaret gösterirken göz, hâli ne olursa olsun açık, düz ve parlaktır. */
const PLAIN: Partial<Pose> = { lid: -0.1, tilt: 0, smile: 0, brow: 0, x: 0, y: 0, dim: 0, shy: 0 };
const near = (more: Partial<Pose>): Partial<Pose> => ({ ...PLAIN, lid: -0.05, zoom: 1, glyph: 1, pupil: 1.22, ...more });
/** Bekleyen onayda durduğu yer */
const ASKING = near({ roll: -0.1, rim: 0.5 });
const IN: Sheet = [{ ...PLAIN, zoom: 0.16, glyph: 0, squash: -0.07 }, { ...PLAIN, zoom: 0.62, glyph: 0.5, pop: -0.5, pupil: 1.2 }];
/** İşaretten çekilir, kırpar, açılır. Sonunda kapalı duracak göz açılmaz (`shuts`). */
const AWAY: Sheet = [{ ...PLAIN, zoom: 0.7, glyph: 0.8, pop: -0.3, pupil: 1.2 }, { ...PLAIN, zoom: 0.18, glyph: 0, lid: 0.4 }, { lid: 1, smile: 0.4 }, { lid: 0.3 }];
const shuts = (phase: OrbPhase) => REST[phase].lid >= 1;
const still = (more: Partial<Pose>, frames: number): Sheet => Array.from({ length: frames }, () => near(more));
/** Işığını fırlatır: gövdesi ters yana teper, sonra gözü ışığın ardında kalır. Uçuş ilk resimle birlikte başlar. */
const THROW: Sheet = [{ lid: -0.2, pupil: 0.86, brow: 0.9, squash: 0.09, rise: 0.05, rim: 1 }, { lid: -0.06, pupil: 0.92, squash: -0.045, rise: -0.04, rim: 0.5 }, { squash: 0.015, rim: 0.36 }];
/** Işığı geri gelir: çarpınca ezilir, göz kırpar, kenar bir an parlar. */
const CATCH: Sheet = [{ lid: 0.3, squash: -0.09, rise: -0.05, rim: 1 }, { lid: 1, smile: 0.5, squash: -0.03, rim: 0.9 }, { lid: 0.2, smile: 0.5, squash: 0.05, rim: 0.7 }];
export type OrbTask = "remind" | "ask" | "yes" | "no" | "done";
/** Kısa işler. `glyphs`: hangi resimde neye döner, kaç resimde; `true` ise kalemle yazılır. */
const ACTS: Record<OrbTask, { sheet: Sheet; glyphs: readonly (readonly [frame: number, name: GlyphName, frames: number, written?: boolean])[] }> = {
  // Zil: küre de zil gibi sallanır.
  remind: {
    glyphs: [[1, "bell", 2]],
    sheet: [
      ...IN, near({ swing: 0.42, clap: -0.3, roll: 0.13, rise: 0.05, squash: 0.05 }), near({ swing: 0.12, clap: 0.38, roll: 0.05 }), near({ swing: -0.38, clap: 0.42, roll: -0.12 }), near({ swing: -0.1, clap: -0.3, roll: -0.03 }), near({ swing: 0.32, clap: -0.4, roll: 0.09 }),
      near({ swing: 0.08, clap: 0.26, roll: 0.02 }), near({ swing: -0.24, clap: 0.32, roll: -0.06 }), near({ swing: -0.05, clap: -0.18 }), near({ swing: 0.14, clap: -0.2, roll: 0.03 }), near({ clap: 0.1 }), ...still({}, 3), ...AWAY,
    ],
  },
  // Soru işareti çizilir, noktası iki kez zıplar; cevaba kadar durur, o sırada hiç çizilmez.
  ask: {
    glyphs: [[1, "ask", 3]],
    sheet: [...IN, near({ pop: 0.12 }), near({ roll: -0.04 }), near({ hop: -15, roll: -0.12 }), near({ hop: -9, roll: -0.12 }), near({ roll: -0.1 }), near({ hop: -7, roll: -0.1 })],
  },
  yes: { glyphs: [[0, "check", 3, true]], sheet: [near({}), near({}), near({}), near({ rise: -0.07, pop: 0.14, squash: -0.05 }), near({ rise: 0.05, squash: 0.03 }), ...still({}, 4), ...AWAY] },
  no: { glyphs: [[0, "flat", 3]], sheet: [near({}), near({ roll: 0.05 }), near({ roll: -0.05 }), near({ roll: 0.02 }), ...still({}, 3), ...AWAY] },
  done: { glyphs: [[1, "check", 3, true]], sheet: [...IN, near({}), near({}), near({ rise: -0.07, pop: 0.14, squash: -0.05 }), near({ rise: 0.05, squash: 0.03 }), ...still({}, 4), ...AWAY] },
};

/** Az harekette işaretin durduğu resim sayısı */
const STILL = 20;
/** Düşünürken kenarda dolanan ışığın bir resimde gittiği yol ve kuyruğu (radyan): kuyruk yoldan uzundur, sıçramaz. */
const COMET = { step: TAU / 14, tail: 1.05 };
/** Sesin dipten tepeye varması kaç resim sürer */
const ECHO = 5;
/** Kopan ipliğin yeri: sağ üst */
const CUT = -0.9;
const rgb = ([r, g, b]: Rgb, a = 1) => `rgb(${Math.round(r)} ${Math.round(g)} ${Math.round(b)} / ${a.toFixed(3)})`;
const blend = (a: Rgb, b: Rgb, k: number): Rgb => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];

export class OrbFace {
  /** Açık modun ışığı: kenarın rengi. Mod yoksa Velmor'un moru */
  tint?: Rgb | undefined;
  /** Az hareket: hâller geçişsiz değişir, sesle oynamaz; işaretler durduğu yerde görünür. */
  calm = false;

  private sheet: Sheet = [];
  private at = 0;
  private task?: OrbTask | undefined;
  /** Cevap bekliyor */
  private asking = false;
  private shown = false;
  /** Işığı dışarıda: Pilot'un imleci olmuştur, kenarda dolanan yoktur. */
  private sent = false;
  private glyph = new Glyph();
  private now: Pose = { ...OPEN };
  private echo: number[] = Array(ECHO + 2).fill(0);
  private comet = -0.6;
  /** Farenin üstünde gezindiği yer (-1..1), basılması ve sürüklenirken gittiği yön */
  private aim?: { x: number; y: number } | undefined;
  private held = 0;
  private pull = { x: 0, y: 0 };

  private lids = lids();
  private edge = new Float32Array(BALL_STRIP * BALL_FLOATS);
  private art?: { size: number; iris: HTMLCanvasElement; glow: HTMLCanvasElement };

  /** Gizli başlar; `show(true)` ile belirir. */
  constructor(private phase: OrbPhase = "waiting") {}

  // ---- Söylenenler ----

  /** Hâl değişti. */
  tell(phase: OrbPhase): void {
    if (phase === this.phase) return;
    this.phase = phase;
    if (this.asking || this.task || !this.shown) return;
    this.play(INTO[phase]);
  }
  /** Hatırlatma, onay, bitti. `ask` cevabı (`yes`, `no`) ya da `release` gelene kadar durur. */
  work(task: OrbTask): void {
    if (!this.shown) return;
    // Soru küre gizliyken sorulmuştur: işareti ekranda yokken cevabı işarete bükülemez.
    if (!this.asking && task === "no") return;
    if (!this.asking && task === "yes") task = "done";
    this.asking = task === "ask";
    this.task = task;
    const { sheet, glyphs } = ACTS[task];
    this.play(this.calm ? (this.asking ? [] : still({}, STILL)) : sheet);
    if (this.calm) this.glyph.set(glyphs[0]![1], 0);
  }
  release(): void {
    if (!this.asking) return;
    this.asking = false;
    if (this.calm) this.task = undefined;
    this.play(AWAY);
  }
  /** Işığı Pilot'un imleci olarak yola çıkar. Çıktığı yeri verir: kürenin ortasına göre (CSS pikseli). */
  send(): { x: number; y: number } {
    this.sent = true;
    this.play(THROW);
    const angle = Math.PI / 2 + this.comet;
    return { x: Math.cos(angle) * ORB.radius, y: Math.sin(angle) * ORB.radius };
  }
  /** Işığı yine kendisinindir; `caught`: imleç küreye döndü, yoksa yolda söndü. */
  take(caught: boolean): void {
    this.sent = false;
    this.aim = undefined;
    if (caught && this.shown && !this.asking) this.play(CATCH);
  }
  /** Küre görünür ya da çekilir. */
  show(on: boolean): void {
    if (on === this.shown) return;
    this.shown = on;
    this.asking = false;
    this.task = undefined;
    // Gözü zaten kapalıysa açmadan belirir ve çekilir.
    const shut = shuts(this.phase);
    this.play(on ? (shut ? SHOW.slice(0, OPENS) : SHOW) : shut ? HIDE.slice(1) : HIDE);
  }
  /** Fare üstündeyken ona bakar (-1..1); verilmezse kendi hâline döner. */
  look(at?: { x: number; y: number }): void {
    this.aim = at;
  }
  /** Basılınca ezilir. */
  press(on: boolean): void {
    this.held = on ? 1 : -1;
  }
  /** Sürüklenirken gittiği yön, bir resimde alınan yol (CSS pikseli) */
  drag(x: number, y: number): void {
    const far = Math.hypot(x, y);
    const k = far ? smooth(far / 26) / far : 0;
    this.pull = { x: x * k, y: y * k };
  }
  /** Kenarında ışık dolanıyor: düşünürken; ama Pilot'un imleci dışarıdayken ve cevap beklerken değil. */
  private get roams(): boolean {
    return this.phase === "thinking" && this.shown && !this.sent && !this.asking;
  }
  private play(sheet: Sheet): void {
    this.sheet = this.calm && !this.task ? [] : sheet;
    this.at = 0;
  }

  // ---- Bir resim ----

  /** Bir sonraki duruşa geçer. Artık değişmeyecekse `true`: yeni bir haber gelene kadar çizmek gerekmez. */
  frame(level = 0): boolean {
    const { phase, sheet, echo, pull } = this;
    const loud = (phase === "hearing" || phase === "speaking") && this.shown && !this.calm;
    const heard = loud ? clamp(level) : 0;
    echo.pop();
    echo.unshift(heard);
    const act = !this.calm && this.task && ACTS[this.task];
    for (const [when, name, frames, written] of act ? act.glyphs : []) if (when === this.at) this.glyph.set(name, frames / ORB.frames, written);
    this.glyph.step(1 / ORB.frames);

    const rest = this.asking ? { ...REST[phase], ...ASKING } : REST[phase];
    const now: Pose = (this.now = { ...rest, ...sheet[this.at] });
    const moving = this.at < sheet.length;
    if (moving) this.at++;
    if (moving && this.task && !this.asking && this.at >= sheet.length - (shuts(phase) ? 1 : 0)) {
      this.at = sheet.length;
      this.task = undefined;
    }
    if (!this.shown && !moving) now.born = 0;
    // Görünmeyen işaret hep sesin halkasıdır; yenisi ondan bükülür.
    if (!now.glyph) this.glyph.set("loop", 0);

    // Kapalı göz ve işaretler sesle oynamaz.
    if (now.zoom === 0 && !moving) {
      if (phase === "hearing") now.pupil += 0.2 * heard;
      if (phase === "speaking") {
        now.pupil += 0.1 * heard;
        now.pop += 0.42 * heard - 0.24;
        now.squash += 0.022 * heard;
        now.smile += 0.22 * heard;
        now.brow += 0.35 * heard;
      }
    }
    if (this.roams && !this.calm) this.comet += COMET.step;
    if (this.aim && now.zoom === 0 && now.lid < 0.9) {
      now.x = this.aim.x * 62;
      now.y = this.aim.y * 34;
      now.lid = Math.min(now.lid, 0) - 0.06;
    }
    if (this.held) now.squash += this.held > 0 ? -0.1 : 0.07;
    const dragged = Math.hypot(pull.x, pull.y);
    if (dragged > 0.02 && now.lid < 0.9) {
      // Rüzgâra karşı gider gibi kısar, gittiği yere bakar.
      Object.assign(now, { x: pull.x * 66, y: pull.y * 34, lid: Math.max(now.lid, 0.22 * dragged), smile: 0.5 * dragged });
    }
    // Son duruştan sonra hâlin kendisi de bir kez çizilir.
    const rested = !moving && !loud && (!this.roams || this.calm) && !echo.some((v) => v > 0.02) && this.held >= 0 && dragged < 0.02;
    if (this.held < 0) this.held = 0;
    return rested;
  }

  // ---- Çizim ----

  /** `size`: tuvalin eni (piksel); küre ortasındadır. */
  draw(g: CanvasRenderingContext2D, size: number): void {
    const { now } = this;
    g.clearRect(0, 0, size, size);
    if (now.born <= 0) return;
    const { glow } = this.paint(size);
    const px = size / ORB.size;
    const r = ORB.radius * px;
    g.save();
    g.translate(size / 2, size / 2 - now.rise * r);
    g.rotate(now.roll * (now.zoom > 0 ? 1 : 0.5));
    const { x, y } = this.pull;
    const far = Math.hypot(x, y);
    const way = Math.atan2(y, x);
    g.scale(1 - 0.7 * now.squash, 1 + now.squash);
    if (far > 0.02) {
      // Sürüklenince gittiği yöne uzar.
      g.rotate(way);
      g.scale(1 + 0.09 * far, 1 - 0.07 * far);
      g.rotate(-way);
    }
    const loud = this.echo[0]!;
    g.globalAlpha = clamp((0.16 + 0.4 * now.rim + 0.3 * loud) * smooth(now.born * 1.4));
    g.drawImage(glow, -size / 2, -size / 2, size, size);
    g.globalAlpha = smooth((now.born - 0.3) / 0.6);
    this.eye(g, r);
    g.globalAlpha = 1;
    this.rim(g, r, px);
    g.restore();
  }

  private eye(g: CanvasRenderingContext2D, r: number): void {
    const { now, lids: line, edge } = this;
    const { iris } = this.art!;
    g.save();
    g.beginPath();
    g.arc(0, 0, r, 0, TAU);
    g.clip();
    const back = g.createRadialGradient(0, -r * 0.15, 0, 0, -r * 0.15, r * 1.1);
    back.addColorStop(0, "#1c0e3d");
    back.addColorStop(1, "#06030d");
    g.fillStyle = back;
    g.fillRect(-r, -r, 2 * r, 2 * r);
    const k = (r / SPAN) * mix(1, DEEP, now.zoom);
    const [far, to] = now.zoom < 0 ? [now.zoom / BACK, ASLEEP] : [now.zoom, { x: 0, y: 0 }];
    g.scale(k, k);
    g.translate(-mix(MIDDLE.x, to.x, far), -mix(MIDDLE.y, to.y, far));
    draw(now, line);
    if (now.lid < 0.97) {
      ball(now, edge);
      g.save();
      g.beginPath();
      for (let i = 0; i < ROWS; i++) g.lineTo(edge[i * 8]!, edge[i * 8 + 1]!);
      for (let i = ROWS - 1; i >= 0; i--) g.lineTo(edge[i * 8 + 4]!, edge[i * 8 + 5]!);
      g.clip();
      const { white, pupil, iris: ring, shade } = EYE;
      const fill = g.createRadialGradient(now.x, now.y, ring.r * 0.8, now.x, now.y, 330);
      for (const [at, color] of white.stops) fill.addColorStop(at, color);
      g.fillStyle = fill;
      g.fillRect(-420, -260, 860, 460);
      const disc = (radius: number, color: string) => {
        g.fillStyle = color;
        g.beginPath();
        g.arc(0, 0, radius, 0, TAU);
        g.fill();
      };
      g.save();
      g.translate(now.x, now.y);
      const turn = Math.atan2(now.y, now.x);
      g.rotate(turn);
      g.scale(1 + now.smear, 1 - 0.28 * now.smear);
      g.rotate(-turn);
      disc(ring.r + ring.rim.wide, ring.rim.color);
      g.drawImage(iris, -150, -150, 300, 300);
      disc(pupil.r * now.pupil, pupil.color);
      if (now.glyph > 0.02) this.sign(g);
      g.restore();
      // Üst kapağın gölgesi
      const top = mix(-146, 122, clamp(now.lid));
      const dark = g.createLinearGradient(0, top, 0, top + shade.high);
      dark.addColorStop(0, "rgb(26 11 64 / 0.4)");
      dark.addColorStop(1, "rgb(26 11 64 / 0)");
      g.fillStyle = dark;
      if (now.zoom < 0.5) g.fillRect(-420, top - 40, 860, shade.high + 40);
      g.fillStyle = "#fff";
      const shine = 1 - smooth(now.zoom * 2.2);
      for (const { x, y, rx, ry, turn: lean, alpha } of EYE.glints) {
        if (!shine) break;
        g.globalAlpha = alpha * shine;
        g.beginPath();
        // Küçükken seçilsin diye biraz iridir.
        g.ellipse(now.x * 0.35 + x, now.y * 0.35 + y, rx * 1.12, ry * 1.12, lean, 0, TAU);
        g.fill();
      }
      g.restore();
    }
    for (const name of LINES) this.brush(g, line[name], name);
    if (now.dim > 0.01) {
      g.globalAlpha *= now.dim;
      g.fillStyle = "#06030d";
      g.fillRect(-900, -900, 1800, 1800);
    }
    g.restore();
  }
  /** Gözbebeğindeki altın işaret */
  private sign(g: CanvasRenderingContext2D): void {
    const { now, glyph } = this;
    glyph.lay(clamp(now.pupil / 1.08, 0.5, 1.2) * (1 + now.pop), now.swing, now.clap, now.hop, 0, 0);
    const { data, dot } = glyph;
    g.save();
    g.globalAlpha *= clamp(now.glyph);
    g.strokeStyle = g.fillStyle = rgb(GOLD);
    g.lineCap = "round";
    // Uzaktan okunsun diye çizgisi ana ekrandakinden kalındır.
    const bold = mix(1.7, 1.55, clamp(now.zoom));
    for (let i = 1; i < ROWS; i++) {
      const [a, b] = [(i - 1) * 3, i * 3];
      if (data[a + 2]! <= 0 || data[b + 2]! <= 0) continue;
      g.lineWidth = (data[a + 2]! + data[b + 2]!) * bold;
      g.beginPath();
      g.moveTo(data[a]!, data[a + 1]!);
      g.lineTo(data[b]!, data[b + 1]!);
      g.stroke();
    }
    if (dot[2]! > 0) {
      g.beginPath();
      g.arc(dot[0]!, dot[1]!, dot[2]! * 1.25, 0, TAU);
      g.fill();
    }
    g.restore();
  }
  /** Bir kapak çizgisi: ucuna doğru incelen fırça izi */
  private brush(g: CanvasRenderingContext2D, { x, y, w }: Thread, name: Line): void {
    const { stops, from, to } = PAINTS[name];
    const color = g.createLinearGradient(from, 0, to, 0);
    for (const [at, hex] of stops) color.addColorStop(at, hex);
    g.fillStyle = name === "lower" && this.now.shy ? "#efb0dd" : color;
    g.beginPath();
    for (const side of [1, -1]) for (let n = 0; n < ROWS; n++) {
      const i = side > 0 ? n : ROWS - 1 - n;
      const [a, b] = [Math.max(0, i - 1), Math.min(ROWS - 1, i + 1)];
      const [dx, dy] = [x[b]! - x[a]!, y[b]! - y[a]!];
      const d = Math.hypot(dx, dy) || 1;
      g.lineTo(x[i]! - (dy / d) * w[i]! * side, y[i]! + (dx / d) * w[i]! * side);
    }
    g.fill();
  }

  /** Kenar: dipten iki yana uzanan tek iplik. Sesle dalgalanır, düşünürken üstünde bir ışık dolanır, kopunca uçları açılır. */
  private rim(g: CanvasRenderingContext2D, r: number, px: number): void {
    const { now, echo, comet, tint = LILAC } = this;
    const roaming = this.roams && now.born === 1;
    // Dipte ve tepede eğimi sıfırdır; iki yarı köşe yapmadan birleşir.
    const heard = (far: number) => {
      const at = ((1 - Math.cos(Math.PI * far)) / 2) * ECHO;
      const i = Math.min(ECHO, Math.floor(at));
      return mix(echo[i]!, echo[i + 1]!, at - i);
    };
    // Sabun köpüğü gibi titrer: iki ayrı dalga, sesin son resimlerdeki değişmesiyle.
    const [ring, second] = [echo[0]! - echo[2]!, echo[1]! - echo[3]!];
    const round = (a: number) => a - TAU * Math.round(a / TAU);
    const light = g.createConicGradient(Math.PI / 2, 0, 0);
    const soft = g.createConicGradient(Math.PI / 2, 0, 0);
    const base = blend(tint, GOLD, clamp(now.zoom) * 0.75);
    const STOPS = 48;
    for (let i = 0; i <= STOPS; i++) {
      // Dipten başlayıp soldan dolanır; `far` dibe uzaklık.
      const a = (i / STOPS) * TAU;
      const far = 1 - Math.abs(1 - i / (STOPS / 2));
      const lit = smooth((now.run * 1.3 - far) / 0.3);
      const head = now.run < 1 && now.run > 0 ? Math.exp(-(((far - now.run) / 0.12) ** 2)) : 0;
      const tip = now.born < 1 ? Math.exp(-(((far - now.born) / 0.1) ** 2)) : 0;
      const behind = (((comet - a) % TAU) + TAU) % TAU;
      const tail = roaming ? Math.exp(-behind / COMET.tail) : 0;
      const power = clamp(mix(Math.min(now.rim, 0.34), now.rim, lit) + 0.45 * heard(far) * lit + head + tail + tip);
      const warm = clamp(Math.max(head * 0.7, tip, tail ** 1.6));
      const color = blend(blend(base, [240, 232, 255], 0.55 * power ** 2), GOLD, warm);
      light.addColorStop(i / STOPS, rgb(color, 0.28 + 0.72 * power));
      soft.addColorStop(i / STOPS, rgb(color, 0.34 * power));
    }
    g.beginPath();
    const N = 96;
    let up = true;
    for (let i = 0; i <= N; i++) {
      const t = (i / N) * 2 - 1;
      const far = Math.abs(t);
      const angle = Math.PI / 2 + t * Math.PI;
      const cut = Math.abs(round(angle - CUT)) - now.gap / 2;
      if (far > now.born || (now.gap && cut < 0)) {
        up = true;
        continue;
      }
      // Kopan uçlar dışarı kıvrılır.
      const curl = now.gap ? 0.2 * Math.exp(-cut / 0.16) : 0;
      const wave = 0.075 * heard(far) + 0.03 * ring * Math.cos(2 * Math.PI * far) + 0.022 * second * Math.cos(3 * Math.PI * far);
      const reach = r * (1 + (now.born < 1 ? 0 : wave) + curl);
      const [x, y] = [Math.cos(angle) * reach, Math.sin(angle) * reach];
      if (up) g.moveTo(x, y);
      else g.lineTo(x, y);
      up = false;
    }
    if (now.born === 1 && !now.gap) g.closePath();
    g.lineJoin = g.lineCap = "round";
    // Açık renk zeminde de seçilsin diye en altta koyu bir iplik vardır.
    g.strokeStyle = `rgb(6 3 13 / ${0.55 * smooth(now.born * 1.5)})`;
    g.lineWidth = 3.4 * px;
    g.stroke();
    g.strokeStyle = soft;
    g.lineWidth = 5 * px;
    g.stroke();
    g.strokeStyle = light;
    g.lineWidth = mix(1.5, 1.9, now.rim) * px;
    g.stroke();
    if (!roaming) return;
    // Dolanan ışığın başı
    const angle = Math.PI / 2 + comet;
    const [x, y] = [Math.cos(angle) * r, Math.sin(angle) * r];
    for (const [wide, alpha] of [[4.2, 0.28], [1.9, 1]] as const) {
      g.fillStyle = rgb([255, 222, 150], alpha);
      g.beginPath();
      g.arc(x, y, wide * px, 0, TAU);
      g.fill();
    }
  }

  /** Değişmeyen resimler: iris ve ışıma. Boy değişince yeniden çizilir; işlemcide, ekran kartının belleğini tutmasın. */
  private paint(size: number) {
    if (this.art?.size === size) return this.art;
    const k = (size / ORB.size) * (ORB.radius / SPAN) * DEEP;
    const board = (wide: number) => {
      const c = document.createElement("canvas");
      c.width = c.height = Math.max(8, Math.round(wide));
      return [c, c.getContext("2d", { willReadFrequently: true })!] as const;
    };
    const { r, stops, fibre } = EYE.iris;
    const [iris, g] = board(300 * k);
    g.scale(iris.width / 300, iris.width / 300);
    g.translate(150, 150);
    const fill = g.createRadialGradient(0, 0, 0, 0, 0, r);
    for (const [at, color] of stops) fill.addColorStop(at, color);
    g.fillStyle = fill;
    g.beginPath();
    g.arc(0, 0, r, 0, TAU);
    g.fill();
    // Küçükken az ve kalın lif: çoğu birbirine karışıp bulanırdı.
    const random = seeded(4051);
    const many = Math.round(mix(70, 420, smooth(k)));
    const tint = (alpha: number) => Math.round(alpha * 255).toString(16).padStart(2, "0");
    for (let i = 0; i < many; i++) {
      const a = random() * TAU;
      const [from, to] = [34 + random() * 42, r * (0.7 + random() * 0.27)];
      g.strokeStyle = random() < 0.52 ? `${fibre.dark}${tint(0.05 + random() * 0.13)}` : `${fibre.light}${tint(0.04 + random() * 0.17)}`;
      g.lineWidth = (0.6 + random() * 1.3) * mix(2.6, 1, smooth(k));
      g.beginPath();
      g.moveTo(Math.cos(a) * from, Math.sin(a) * from);
      g.lineTo(Math.cos(a) * to, Math.sin(a) * to);
      g.stroke();
    }
    const [glow, h] = board(size);
    const half = size / 2;
    const [inner, outer] = [((ORB.radius - 1) / ORB.size) * size, half];
    const light = h.createRadialGradient(half, half, inner, half, half, outer);
    for (const [at, alpha] of [[0, 0.75], [0.35, 0.3], [0.7, 0.08], [1, 0]] as const) light.addColorStop(at, `rgb(139 92 246 / ${alpha})`);
    h.fillStyle = light;
    h.fillRect(0, 0, size, size);
    // İçi boştur: küre henüz çizilirken arkasında bir daire görünmez.
    h.globalCompositeOperation = "destination-out";
    h.beginPath();
    h.arc(half, half, inner, 0, TAU);
    h.fill();
    return (this.art = { size, iris, glow });
  }
}

const PAINTS = Object.fromEntries(LINES.map((name) => [name, { stops: EYE.lines[name], from: EYE.lines.x[0], to: EYE.lines.x[1] }])) as unknown as Record<Line, { stops: readonly (readonly [number, string])[]; from: number; to: number }>;
