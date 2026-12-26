import type { Phase } from "./assistant";
import type { Settings } from "./core/types";
import { Ultron } from "./ultron";

/** Ana ekranın ortasındaki yüz. Reaktör bunun dışındadır, kendi kodu `reactor.ts` içindedir. */
export interface Figure {
  /** Bir adım ilerler; görünüş artık değişmeyecekse `true`. `still`: kullanıcı hareket istemiyor */
  step(phase: Phase, level: number, working: boolean, passed: number, still?: boolean): boolean;
  draw(g: CanvasRenderingContext2D, width: number, height: number): void;
  /** Bir şey ters gitti: kısa süre kırmızı yanar. */
  alert(): void;
}

export type Skin = Pick<Settings, "look" | "ultronColor">;
export const skinKey = ({ look, ultronColor }: Skin): string => `${look} ${ultronColor}`;

/** Seçilen görünüşün yüzü; reaktörde yoktur. `small`: yüzen küre gibi küçük yer */
export function figureOf({ look, ultronColor }: Skin, small = false): Figure | undefined {
  if (look === "reactor") return undefined;
  if (look === "velmor") return new VelmorEye(small);
  const ultron = new Ultron(look, ultronColor, small);
  return {
    step: (...now) => ultron.step(...now),
    alert: () => ultron.alert(),
    draw(g, width, height) {
      const size = Math.min(width, height);
      g.save();
      g.translate((width - size) / 2, (height - size) / 2);
      ultron.draw(g, size);
      g.restore();
    },
  };
}

// ---- Velmor'un gözü ----

/** Bütün ölçüler bu kutuya göredir; (`x`, `y`) gözbebeğinin ortasıdır. */
const BOX = { width: 800, height: 460, x: 360, y: 230 };
const IRIS = 128;
const PUPIL = 164;
/** Gözbebeği en çok bu kadar kayar. */
const REACH = { x: 70, y: 26 };
const TURN = Math.PI * 2;
type Rgb = readonly [number, number, number];
const GROUND: Rgb = [5, 2, 11];
const ALARM: Rgb = [255, 111, 125];
const LINES = { crease: [166, 128, 255], upper: [[138, 98, 240], [228, 219, 255], [166, 132, 255]], lower: [205, 190, 252] } as const;

/**
 * Kapakların açık ve kapalı hâli: ilk iki sayı başlangıç noktası, sonra altışar sayılık eğriler; gözbebeğinin ortasına
 * göredir. İkisi aynı sayıda noktadır, aradaki her an karışımlarıdır. Biçimler Görsel'in taslağındandır.
 */
const SHAPES = {
  inside: [
    [-318, 26, -206, -112, -80, -146, 30, -142, 146, -136, 262, -74, 344, -44, 280, 60, 138, 122, 4, 122, -122, 122, -228, 94, -318, 26],
    [-318, 26, -226, 96, -122, 121, 4, 121, 138, 121, 281, 61, 344, -44, 280, 60, 138, 122, 4, 122, -122, 122, -228, 94, -318, 26],
  ],
  upper: [
    [-328, 32, -214, -120, -80, -156, 30, -152, 150, -146, 270, -82, 360, -44, 262, -54, 146, -122, 30, -134, -80, -138, -202, -106, -328, 32],
    [-328, 32, -240, 82, -126, 118, 4, 118, 140, 118, 286, 46, 360, -44, 292, 74, 146, 140, 4, 139, -128, 139, -240, 110, -328, 32],
  ],
  crease: [
    [-244, -76, -150, -186, -4, -212, 116, -190, 220, -170, 308, -116, 400, -92, 306, -102, 214, -158, 114, -180, -4, -202, -146, -176, -244, -76],
    [-244, -52, -150, -130, -4, -148, 116, -132, 220, -118, 308, -88, 400, -84, 306, -78, 214, -106, 114, -122, -4, -138, -146, -120, -244, -52],
  ],
  lower: [[-254, 78, -176, 126, -90, 136, 8, 135, 148, 132, 276, 66, 342, -26, 292, 76, 150, 146, 8, 147, -92, 147, -182, 136, -254, 78]],
} as const satisfies Record<string, readonly (readonly number[])[]>;

interface Mood {
  /** Kapak: 0 açık, 1 kapalı */
  lid: number;
  /** Gözbebeğinin büyüklüğü */
  pupil: number;
  /** Gözün çevresine yayılan ışık */
  glow: number;
  /** Gözün kararması (mikrofon kapalıyken) */
  dim: number;
  /** Bakışın gezinmesi */
  wander: number;
  /** İrisin dönmesi */
  spin: number;
}
const MOOD: Record<Phase, Mood> = {
  off: { lid: 0.3, pupil: 0.95, glow: 0, dim: 0.5, wander: 0, spin: 0 },
  lost: { lid: 0.92, pupil: 0.8, glow: 0, dim: 0.62, wander: 0, spin: 0 },
  waiting: { lid: 0.1, pupil: 1, glow: 0.3, dim: 0, wander: 0.3, spin: 0.02 },
  hearing: { lid: 0, pupil: 1.12, glow: 0.7, dim: 0, wander: 0, spin: 0.03 },
  thinking: { lid: 0.2, pupil: 0.8, glow: 0.5, dim: 0, wander: 1, spin: 0.25 },
  speaking: { lid: 0.05, pupil: 1, glow: 0.8, dim: 0, wander: 0.15, spin: 0.04 },
};
/** Ana penceredeki göz mikrofon kapalıyken de canlı renktedir; kısık hâli yalnızca küçük küredir. */
const AWAKE_OFF: Mood = { lid: 0.12, pupil: 0.95, glow: 0.15, dim: 0, wander: 0, spin: 0 };
const BLINK_SECONDS = 0.24;

const clamp = (x: number, min = 0, max = 1) => Math.min(max, Math.max(min, x));

/** Her açılışta aynı çizgiler çıksın diye kendi rastgele sayıları */
function dice(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32;
}

function picture(width: number, height: number, scale: number, paint: (g: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = Math.round(width * scale);
  c.height = Math.round(height * scale);
  // Resimler işlemcide çizilir: ekran kartında çizilince tarayıcı ~250 MB fazladan bellek ayırıp bırakmıyordu.
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.scale(scale, scale);
  paint(g);
  return c;
}

interface Pictures {
  white: HTMLCanvasElement;
  iris: HTMLCanvasElement;
  pupil: HTMLCanvasElement;
  glow: HTMLCanvasElement;
}

/** Gözün değişmeyen parçaları bir kez çizilir; her karede yalnızca yerlerine konur. */
function paintParts(small: boolean): Pictures {
  const scale = small ? 0.3 : 1.6;
  const random = dice(77);
  const fade = (g: CanvasRenderingContext2D, x: number, y: number, from: number, to: number, stops: [number, string][]) => {
    const f = g.createRadialGradient(x, y, from, x, y, to);
    for (const [at, color] of stops) f.addColorStop(at, color);
    return f;
  };
  return {
    white: picture(BOX.width, BOX.height, scale, (g) => {
      const { x, y } = BOX;
      g.fillStyle = fade(g, x, y, IRIS * 0.8, 330, [[0, "#9a78f2"], [0.45, "#7048d6"], [1, "#3d2292"]]);
      g.fillRect(0, 0, BOX.width, BOX.height);
      for (let i = 0; i < (small ? 0 : 150); i++) {
        const a = random() * TURN;
        const from = IRIS * (1.04 + random() * 0.1);
        const to = from + 30 + random() * 130;
        g.strokeStyle = `rgba(185,164,245,${(0.05 + random() * 0.13) * 0.6})`;
        g.lineWidth = 0.8 + random();
        g.beginPath();
        g.moveTo(x + Math.cos(a) * from, y + Math.sin(a) * from);
        g.lineTo(x + Math.cos(a) * to, y + Math.sin(a) * to);
        g.stroke();
      }
    }),
    iris: picture(280, 280, scale, (g) => {
      g.translate(140, 140);
      const disc = (r: number, fill: string | CanvasGradient) => {
        g.fillStyle = fill;
        g.beginPath();
        g.arc(0, 0, r, 0, TURN);
        g.fill();
      };
      disc(IRIS + 9, "#3b1c7e");
      disc(IRIS, fade(g, 0, 0, 0, IRIS, [[0.42, "#fff3cf"], [0.62, "#ffd27a"], [0.84, "#eba648"], [1, "#a55f36"]]));
      // Lifler ortaya doğru uzar: gözbebeği küçülünce altında boşluk kalmaz.
      for (let i = 0; i < (small ? 90 : 620); i++) {
        const a = random() * TURN;
        const bend = a + (random() - 0.5) * 0.09;
        const from = 34 + random() * 42;
        const to = IRIS * (0.7 + random() * 0.29);
        g.strokeStyle = random() < 0.52 ? `rgba(154,83,32,${(0.12 + random() * 0.32) * 0.32})` : `rgba(255,236,180,${(0.1 + random() * 0.4) * 0.32})`;
        g.lineWidth = (small ? 2 : 0.6) + random() * 1.3;
        g.beginPath();
        g.moveTo(Math.cos(a) * from, Math.sin(a) * from);
        g.quadraticCurveTo((Math.cos(bend) * (from + to)) / 2, (Math.sin(bend) * (from + to)) / 2, Math.cos(a) * to, Math.sin(a) * to);
        g.stroke();
      }
    }),
    pupil: picture(PUPIL, PUPIL, scale, (g) => {
      const half = PUPIL / 2;
      g.fillStyle = fade(g, half, half, 0, half, [[0, "#140a2c"], [0.866, "#140a2c"], [1, "rgba(20,10,44,0)"]]);
      g.fillRect(0, 0, PUPIL, PUPIL);
    }),
    glow: picture(128, 128, 1, (g) => {
      g.fillStyle = fade(g, 64, 64, 0, 64, [[0, "rgba(139,92,246,0.55)"], [0.45, "rgba(139,92,246,0.2)"], [1, "rgba(139,92,246,0)"]]);
      g.fillRect(0, 0, 128, 128);
    }),
  };
}

/**
 * Altın irisli mor göz. Hareketin kolları: kapak, bakış ve gözbebeği (`Mood`, `gaze`). Kamera kullanıcıyı görünce göz
 * onu `gaze` ile izler.
 */
export class VelmorEye implements Figure {
  /** Nereye bakacağı, -1 ile 1 arası (sağ ve aşağı artı); boşsa kendisi gezinir. */
  gaze?: { x: number; y: number } | undefined;

  private now: Mood = { ...MOOD.off };
  private parts?: Pictures;
  private x = 0;
  private y = 0;
  private level = 0;
  private flash = 0;
  private clock = 0;
  private angle = 0;
  private blink = 0;
  private nextBlink = 3;

  constructor(private small = false) {}

  alert(): void {
    this.flash = 1;
  }

  step(phase: Phase, level: number, working: boolean, passed: number, still = false): boolean {
    const dt = Math.max(0, passed);
    const { now } = this;
    // Mikrofon kapalıyken de kamera açıksa göz kullanıcıya bakar, ama kırpmaz: kişi kıpırdamıyorsa çizim durulabilsin.
    // Kopan mikrofonda ortada durur.
    const calm = phase === "off" || phase === "lost";
    const quiet = phase === "lost" || (calm && !this.gaze);
    const to = phase === "off" && !this.small ? AWAKE_OFF : MOOD[phase];
    const ease = Math.min(1, dt * 7);
    let far = this.flash;
    for (const key of Object.keys(now) as (keyof Mood)[]) {
      const d = to[key] - now[key];
      now[key] = Math.abs(d) < 0.003 ? to[key] : now[key] + d * ease;
      far = Math.max(far, Math.abs(d));
    }
    this.level += ((quiet ? 0 : level) - this.level) * Math.min(1, dt * 14);
    this.flash = Math.max(0, this.flash - dt / 1.6);
    if (!still) {
      this.clock += dt;
      this.angle = (this.angle + dt * (working ? 1.1 : now.spin)) % TURN;
      this.blink = Math.max(0, this.blink - dt / BLINK_SECONDS);
      if (!calm && this.clock > this.nextBlink) {
        this.blink = 1;
        this.nextBlink = this.clock + 3 + Math.random() * 6;
      }
    }
    // Düşünürken yukarıda bir şey arar gibi gezinir, beklerken ara sıra yana kayar.
    const t = still ? 0 : this.clock;
    const aim = quiet ? { x: 0, y: 0 } : (this.gaze ?? { x: now.wander * Math.sin(t * 0.8) * Math.sin(t * 0.31 + 1), y: now.wander * (0.3 * Math.sin(t * 0.53) - (phase === "thinking" ? 0.6 : 0)) });
    const [dx, dy] = [clamp(aim.x, -1, 1) - this.x, clamp(aim.y, -1, 1) - this.y];
    this.x += dx * Math.min(1, dt * 5);
    this.y += dy * Math.min(1, dt * 5);
    return calm && !working && !this.blink && Math.max(far, Math.abs(dx), Math.abs(dy)) < 0.003 && this.level < 0.01;
  }

  draw(g: CanvasRenderingContext2D, width: number, height: number): void {
    const { now, level } = this;
    const parts = (this.parts ??= paintParts(this.small));
    const scale = Math.min(width / (BOX.width + 20), height / (BOX.height + 10));
    // Kırpma: hızla kapanır, biraz yavaş açılır.
    const lid = clamp(Math.max(now.lid, Math.sin(Math.PI * this.blink ** 1.4)));
    const path = (shapes: readonly (readonly number[])[]) => {
      const [open, shut = open] = shapes;
      const p = open!.map((v, i) => v + (shut![i]! - v) * lid);
      g.beginPath();
      g.moveTo(p[0]!, p[1]!);
      for (let i = 2; i < p.length; i += 6) g.bezierCurveTo(p[i]!, p[i + 1]!, p[i + 2]!, p[i + 3]!, p[i + 4]!, p[i + 5]!);
    };
    const put = (image: HTMLCanvasElement, x: number, y: number, w: number, h = w) => g.drawImage(image, x - w / 2, y - h / 2, w, h);

    g.save();
    // Kutunun ortası tuvalin ortasına gelir; sonra bütün çizim gözbebeğinin ortasına göredir.
    g.translate(width / 2, height / 2);
    g.scale(scale, scale);
    g.translate(BOX.x - BOX.width / 2, BOX.y - BOX.height / 2);

    g.globalAlpha = clamp(now.glow * 0.7 + level * 0.5);
    // Tuvalden taşmaz, yoksa kenarda düz bir çizgiyle kesilir.
    put(parts.glow, BOX.width / 2 - BOX.x, BOX.height / 2 - BOX.y, BOX.width + 20, BOX.height + 10);
    g.globalAlpha = 1;

    if (lid < 0.99) {
      g.save();
      path(SHAPES.inside);
      g.clip();
      g.drawImage(parts.white, -BOX.x, -BOX.y, BOX.width, BOX.height);
      g.save();
      g.translate(this.x * REACH.x, this.y * REACH.y);
      g.rotate(this.angle);
      put(parts.iris, 0, 0, 280);
      put(parts.pupil, 0, 0, PUPIL * clamp(now.pupil + level * 0.12, 0.7, 1.24));
      g.restore();
      if (!this.small) {
        // Üst kapağın gölgesi kapakla birlikte iner.
        const top = -146 + lid * 190;
        const shade = g.createLinearGradient(0, top, 0, top + 120);
        shade.addColorStop(0, "rgba(26,11,64,0.38)");
        shade.addColorStop(1, "rgba(26,11,64,0)");
        g.fillStyle = shade;
        g.fillRect(-BOX.x - 40, top, BOX.width + 80, 120);
      }
      // Işığın yansıması gölgenin üstündedir, parlak kalır; gözle birlikte tam kaymaz.
      g.save();
      g.translate(this.x * REACH.x * 0.35, this.y * REACH.y * 0.35);
      g.fillStyle = "#fff";
      g.beginPath();
      g.ellipse(-38, -44, 30, 24, -0.7, 0, TURN);
      g.fill();
      g.fillStyle = "rgba(255,255,255,0.85)";
      g.beginPath();
      g.arc(36, 38, 11, 0, TURN);
      g.fill();
      g.restore();
      if (now.dim > 0.01) {
        g.fillStyle = `rgba(5,2,11,${now.dim})`;
        g.fillRect(-BOX.x - 40, -BOX.y - 20, BOX.width + 80, BOX.height + 40);
      }
      g.restore();
    }

    // Kararma ve hata renge karışır, saydamlıkla yapılmaz: saydam dolgu ile kenar çizgisi üst üste binince çift çizgi görünür.
    const flash = clamp(this.flash * 1.6);
    const mix = (from: Rgb, to: Rgb, t: number) => from.map((v, i) => v + (to[i]! - v) * t) as unknown as Rgb;
    const tone = (color: Rgb) => `rgb(${mix(mix(color, GROUND, now.dim * 0.55), ALARM, flash).map(Math.round).join(" ")})`;
    const upper = g.createLinearGradient(-330, 0, 370, 0);
    [0, 0.45, 1].forEach((at, i) => upper.addColorStop(at, tone(LINES.upper[i]!)));
    const lines = [[SHAPES.crease, tone(LINES.crease)], [SHAPES.upper, upper], [SHAPES.lower, tone(LINES.lower)]] as const;
    // Kendi renginde ince çizgi kapak uçlarını yuvarlar.
    g.lineWidth = 9;
    g.lineJoin = "round";
    for (const [shape, color] of lines) {
      path(shape);
      g.fillStyle = g.strokeStyle = color;
      g.fill();
      g.stroke();
    }
    g.restore();
  }
}
