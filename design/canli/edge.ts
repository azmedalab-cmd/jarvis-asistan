import { clamp, mix, reach, smooth } from "./look";
import type { Rgb } from "./tint";

/**
 * Ekran kenarı ışığı: başka bir program öndeyken Velmor konuşunca dört kenar birden, eşit ve ince yanar. Bütün ölçüler
 * buradadır ve uygulamadakilerle (`src/edge.ts`, `EDGE`) aynıdır; kullanıcı onları deneyip seçti.
 */
export const EDGE = {
  /** Işığın derinliği, ekranın kısa kenarının payı. İçeri doğru hızla söner: kısıkken %3 kadarı seçilir. */
  deep: 0.045,
  curve: 2.3,
  /** En dıştaki saydamlık: sessizde ve en yüksek seste */
  glow: { quiet: 0.1, loud: 0.38 },
  /** Az harekette ışık sesle oynamaz, bu saydamlıkta durur. */
  still: 0.2,
  /** Sese uyma (sn): çabuk parlar, ağır söner; ardından yanma, sönme ve mod rengine dönme */
  rise: 0.07,
  fall: 0.24,
  show: 0.55,
  hide: 0.6,
  tint: 0.3,
  /**
   * Ses alt kenarın ortasından çıkar, iki yandan dolanıp üstte buluşur: yolun süresi (sn) ve parlaklıktaki payı. Pay
   * küçüktür: ışık her an dört kenarda eşit görünür, yalnızca içinden hafif bir kabarma geçer.
   */
  echo: { time: 1.1, share: 0.35 },
  /** Saniyedeki kare; oyunda ve tam ekranda `slow` */
  frames: 15,
  slow: 6,
} as const;

/** Şerit boyuna bu kadar noktada bir hesaplanır, arasını tarayıcı yumuşatır. */
const STEP = 6;
/** En yakın kenara uzaklık. Köşede iki kenarın ışığı toplanmaz, biri öbürüne yumuşakça döner. */
const nearest = (a: number, b: number) => (a ** -5 + b ** -5) ** -0.2;

/** Bir kenar: küçük bir resim, tarayıcı boyuna gerer. `far`: her sütunun alt ortaya uzaklığı (0 yanında, 1 üst ortada) */
interface Side {
  ink: HTMLCanvasElement;
  image: ImageData;
  pixels: Uint32Array;
  /** Tam parlakken saydamlık (0-255) ve renk basamağını gizleyen kum */
  shape: Float32Array;
  grain: Float32Array;
  far: Float32Array;
  flat: boolean;
}

/**
 * Tek kollu ışık: `lit` yakar ve söndürür, `level` sesin gücü, `color` modun rengi; `step` ilerletir. WebGL ve CSS geçişi
 * yoktur; her karede yalnızca dört küçük resim yenilenir, ekranın ortasına hiç dokunulmaz.
 */
export class EdgeLight {
  lit = false;
  level = 0;
  color: Rgb = [139, 92, 246];
  /** Az hareket */
  calm = false;

  private shown = 0;
  private voice = 0;
  private clock = 0;
  private past: { at: number; voice: number }[] = [];
  private now?: number[];
  private sides: Side[] = [];
  private size = "";
  private drawn = "";

  /** `host`: ekranı kaplayan, tıklamayı geçiren kutu; başka pencerenin sayfasında da olabilir */
  constructor(private host: HTMLElement) {}

  /** `dt` saniye ilerler ve çizer; ışık bütünüyle söndüyse `true`, pencere o zaman gizlenir. */
  step(dt: number): boolean {
    const { calm, past } = this;
    const want = clamp(this.level);
    this.voice += (want - this.voice) * reach(dt, want > this.voice ? EDGE.rise : EDGE.fall);
    this.clock += dt;
    past.push({ at: this.clock, voice: this.voice });
    while (past.length > 2 && past[1]!.at < this.clock - EDGE.echo.time) past.shift();
    // Sönükken renk hemen, yanarken yumuşakça değişir.
    const from = this.shown ? this.now : undefined;
    this.now = this.color.map((c, i) => (from ? mix(from[i]!, c, Math.abs(c - from[i]!) < 2 ? 1 : reach(dt, EDGE.tint)) : c));
    this.shown = clamp(this.shown + (this.lit ? dt / EDGE.show : -dt / EDGE.hide));
    this.build();
    // Az harekette ve sessizde ışık aynı kalır; boşuna çizilmez.
    const key = [this.size, this.shown, ...this.now.map(Math.round), ...(calm ? [] : past.map((p) => Math.round(p.voice * 60)))].join();
    if (key !== this.drawn) this.draw();
    this.drawn = key;
    return !this.lit && !this.shown;
  }

  /** `far` uzaklığındaki noktanın saydamlığı: ortak ses ile oraya yeni varan sesin karışımı */
  private glow(far: number): number {
    // Yanarken ışık alt ortadan iki yana yayılıp üstte kapanır; sönerken hepsi birden söner.
    const seen = this.lit ? smooth((this.shown * 1.5 - far) / 0.5) : smooth(this.shown);
    if (this.calm) return seen * EDGE.still;
    const { past } = this;
    const at = this.clock - far * EDGE.echo.time;
    let i = past.length - 1;
    while (i > 0 && past[i]!.at > at) i--;
    const [a, b] = [past[i]!, past[Math.min(i + 1, past.length - 1)]!];
    const heard = mix(a.voice, b.voice, b.at > a.at ? clamp((at - a.at) / (b.at - a.at)) : 0);
    return seen * mix(EDGE.glow.quiet, EDGE.glow.loud, mix(this.voice, heard, EDGE.echo.share));
  }

  private draw(): void {
    const color = this.now!.reduce((all, c, i) => all | (Math.round(c) << (8 * i)), 0);
    for (const { ink, image, pixels, shape, grain, far, flat } of this.sides) {
      const { width, height } = image;
      const glow = Array.from(far, (f) => this.glow(f));
      for (let y = 0, o = 0; y < height; y++) for (let x = 0; x < width; x++, o++) {
        const a = shape[o]! * glow[flat ? x : y]!;
        pixels[o] = color | ((a > 0.02 ? a + grain[o]! : 0) << 24);
      }
      ink.getContext("2d")!.putImageData(image, 0, 0);
    }
  }

  /** Boy değişince şeritler yeniden kurulur. Köşeler üst ve alt şerittedir, yan şeritler aralarında kalır: üst üste binmez. */
  private build(): void {
    const { host } = this;
    const [w, h] = [host.clientWidth, host.clientHeight];
    const size = `${w}x${h}`;
    if (size === this.size) return;
    this.size = size;
    const deep = Math.max(1, Math.round(Math.min(w, h) * EDGE.deep));
    const half = w + h;
    host.replaceChildren();
    this.sides = (["top", "bottom", "left", "right"] as const).map((name) => {
      const flat = name === "top" || name === "bottom";
      const start = flat ? 0 : deep;
      const long = Math.max(1, flat ? w : h - 2 * deep);
      const many = Math.ceil(long / STEP);
      const ink = host.ownerDocument.createElement("canvas");
      [ink.width, ink.height] = flat ? [many, deep] : [deep, many];
      ink.style.cssText = `position:absolute;${name}:0;${flat ? `left:0;width:${long}px;height:${deep}px` : `top:${deep}px;width:${deep}px;height:${long}px`}`;
      host.append(ink);
      const image = ink.getContext("2d", { willReadFrequently: true })!.createImageData(ink.width, ink.height);
      const pixels = new Uint32Array(image.data.buffer);
      const along = (i: number) => start + ((i + 0.5) / many) * long;
      const shape = Float32Array.from(pixels, (_, o) => {
        const [x, y] = [o % ink.width, Math.floor(o / ink.width)];
        const across = { top: y, bottom: deep - 1 - y, left: x, right: deep - 1 - x }[name] + 0.5;
        const at = along(flat ? x : y);
        const d = nearest(across, Math.min(at, (flat ? w : h) - at)) / deep;
        return d < 1 ? 255 * (1 - d) ** EDGE.curve : 0;
      });
      const far = Float32Array.from({ length: many }, (_, i) => {
        const at = along(i);
        return (flat ? (name === "bottom" ? Math.abs(at - w / 2) : half - Math.abs(at - w / 2)) : w / 2 + (h - at)) / half;
      });
      return { ink, image, pixels, shape, grain: Float32Array.from(pixels, () => Math.random()), far, flat };
    });
  }
}
