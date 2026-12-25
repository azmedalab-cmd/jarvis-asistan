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
/** Gözbebeği en çok bu kadar kayar. */
const REACH = { x: 70, y: 26 };
const TURN = Math.PI * 2;
const ALARM = "255,111,125";

/**
 * Kapakların açık ve kapalı hâli: ilk iki sayı başlangıç noktası, sonra altışar sayılık eğriler; gözbebeğinin ortasına
 * göredir. İkisi aynı sayıda noktadır, aradaki her an karışımlarıdır. Biçimler Görsel'in taslağındandır.
 */
const SHAPES = {
  inside: [
    [-326, 40, -198, -122, -64, -145, 40, -135, 156, -117, 244, -66, 356, -75, 290, 52, 140, 144, 0, 146, -128, 148, -236, 116, -326, 40],
    [-326, 40, -230, 112, -100, 143, 40, 140, 164, 134, 290, 46, 356, -75, 290, 52, 140, 144, 0, 146, -128, 148, -236, 116, -326, 40],
  ],
  upper: [
    [-336, 46, -206, -128, -64, -152, 40, -142, 156, -126, 246, -72, 372, -78, 250, -50, 156, -108, 40, -128, -64, -138, -196, -116, -336, 46],
    [-336, 46, -236, 122, -104, 148, 40, 144, 166, 138, 296, 46, 372, -78, 300, 62, 168, 152, 40, 158, -104, 162, -242, 136, -336, 46],
  ],
  crease: [
    [-250, -62, -140, -186, 20, -204, 140, -168, 230, -140, 310, -116, 420, -134, 306, -104, 226, -130, 136, -160, 20, -196, -136, -178, -250, -62],
    [-250, -34, -140, -126, 20, -136, 140, -108, 230, -88, 310, -84, 420, -122, 306, -72, 226, -78, 136, -100, 20, -128, -136, -118, -250, -34],
  ],
  lower: [[-262, 98, -180, 152, -90, 164, 6, 160, 150, 152, 284, 66, 352, -52, 300, 78, 152, 168, 6, 170, -92, 172, -186, 160, -262, 98]],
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
  hearing: { lid: 0, pupil: 1.18, glow: 0.7, dim: 0, wander: 0, spin: 0.03 },
  thinking: { lid: 0.2, pupil: 0.8, glow: 0.5, dim: 0, wander: 1, spin: 0.25 },
  speaking: { lid: 0.05, pupil: 1, glow: 0.8, dim: 0, wander: 0.15, spin: 0.04 },
};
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
  const g = c.getContext("2d")!;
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
      g.fillStyle = fade(g, x, y, IRIS * 0.8, 330, [[0, "#6b40d6"], [0.45, "#43249a"], [1, "#1d1046"]]);
      g.fillRect(0, 0, BOX.width, BOX.height);
      for (let i = 0; i < (small ? 0 : 150); i++) {
        const a = random() * TURN;
        const from = IRIS * (1.04 + random() * 0.1);
        const to = from + 30 + random() * 130;
        g.strokeStyle = `rgba(185,164,245,${0.05 + random() * 0.13})`;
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
      disc(IRIS + 9, "#150a2e");
      disc(IRIS, fade(g, 0, 0, 40, IRIS, [[0, "#ffe9b4"], [0.3, "#f2c566"], [0.68, "#b87a2a"], [1, "#3b1e3f"]]));
      // Lifler ortaya doğru uzar: gözbebeği küçülünce altında boşluk kalmaz.
      for (let i = 0; i < (small ? 90 : 620); i++) {
        const a = random() * TURN;
        const bend = a + (random() - 0.5) * 0.09;
        const from = 34 + random() * 42;
        const to = IRIS * (0.7 + random() * 0.29);
        g.strokeStyle = random() < 0.52 ? `rgba(70,30,40,${0.12 + random() * 0.32})` : `rgba(255,236,180,${0.1 + random() * 0.4})`;
        g.lineWidth = (small ? 2 : 0.6) + random() * 1.3;
        g.beginPath();
        g.moveTo(Math.cos(a) * from, Math.sin(a) * from);
        g.quadraticCurveTo((Math.cos(bend) * (from + to)) / 2, (Math.sin(bend) * (from + to)) / 2, Math.cos(a) * to, Math.sin(a) * to);
        g.stroke();
      }
    }),
    pupil: picture(124, 124, scale, (g) => {
      g.fillStyle = fade(g, 62, 62, 0, 62, [[0, "#0b0518"], [0.88, "#0b0518"], [1, "rgba(11,5,24,0)"]]);
      g.fillRect(0, 0, 124, 124);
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
    const quiet = phase === "off" || phase === "lost";
    const to = MOOD[phase];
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
      if (!quiet && this.clock > this.nextBlink) {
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
    return quiet && !working && !this.blink && Math.max(far, Math.abs(dx), Math.abs(dy)) < 0.003 && this.level < 0.01;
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
    put(parts.glow, 0, 0, 900 + 120 * level, 620 + 90 * level);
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
      put(parts.pupil, 0, 0, 124 * clamp(now.pupil + level * 0.16, 0.7, 1.35));
      g.restore();
      // Işığın yansıması gözle birlikte tam kaymaz.
      g.translate(this.x * REACH.x * 0.35, this.y * REACH.y * 0.35);
      g.fillStyle = "#fff";
      g.beginPath();
      g.ellipse(-34, -40, 14, 10, -0.7, 0, TURN);
      g.fill();
      if (!this.small) {
        // Üst kapağın gölgesi kapakla birlikte iner.
        const top = -138 + lid * 190;
        const shade = g.createLinearGradient(0, top, 0, top + 120);
        shade.addColorStop(0, "rgba(12,5,30,0.82)");
        shade.addColorStop(1, "rgba(12,5,30,0)");
        g.fillStyle = shade;
        g.fillRect(-BOX.x - 40, top, BOX.width + 80, 120);
      }
      if (now.dim > 0.01) {
        g.fillStyle = `rgba(5,2,11,${now.dim})`;
        g.fillRect(-BOX.x - 40, -BOX.y - 20, BOX.width + 80, BOX.height + 40);
      }
      g.restore();
    }

    const edge = g.createLinearGradient(-330, 0, 370, 0);
    for (const [at, color] of [[0, "#6a3fd8"], [0.45, "#d9cdff"], [1, "#8b5cf6"]] as const) edge.addColorStop(at, color);
    const lines = [[SHAPES.crease, "#9e74ff"], [SHAPES.upper, edge], [SHAPES.lower, "#c4b2fa"]] as const;
    for (const [shape, color] of lines) {
      path(shape);
      g.globalAlpha = 1 - now.dim * 0.55;
      g.fillStyle = color;
      g.fill();
      if (this.flash > 0.01) {
        g.globalAlpha = clamp(this.flash * 1.6);
        g.fillStyle = `rgb(${ALARM})`;
        g.fill();
      }
    }
    g.restore();
  }
}
