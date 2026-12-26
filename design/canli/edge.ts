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

/** Resimde boyuna bu kadar noktada bir nokta vardır, arasını tarayıcı yumuşatır. */
const STEP = 6;
/** En yakın kenara uzaklık. Köşede iki kenarın ışığı toplanmaz, biri öbürüne yumuşakça döner. */
const nearest = (a: number, b: number) => (a ** -5 + b ** -5) ** -0.2;

/** Bir kenarın yarısı kadar ışık: durağan bir resim. Işığın gücü yalnızca saydamlığıdır, o da `node` noktasından gelir. */
interface Glow {
  ink: HTMLCanvasElement;
  /** Tam parlakken saydamlık, 0-255 */
  alpha: Uint8Array;
  node: number;
}

/**
 * Tek kollu ışık: `lit` yakar ve söndürür, `level` sesin gücü, `color` modun rengi; `step` ilerletir. Sekiz küçük resim
 * yalnızca ekranın boyu ya da rengi değişince boyanır; her karede saydamlıkları değişir, onu da ekran kartı uygular.
 *
 * Ses yolun dört noktasında okunur: alt orta, alt köşeler, üst köşeler, üst orta. Komşu iki noktanın resimleri kenar
 * boyunca birbirine karışır; toplamları her yerde aynıdır, o yüzden ışık dört kenarda eşittir.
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
  private glows: Glow[] = [];
  private nodes = [0, 0.32, 0.68, 1];
  private size = "";
  private painted = "";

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
    this.paint(this.now.map(Math.round));
    for (const { ink, node } of this.glows) {
      const power = this.power(this.nodes[node]!, calm).toFixed(3);
      if (ink.style.opacity !== power) ink.style.opacity = power;
    }
    return !this.lit && !this.shown;
  }

  /** `far` uzaklığındaki noktanın saydamlığı: ortak ses ile oraya yeni varan sesin karışımı */
  private power(far: number, calm: boolean): number {
    // Yanarken ışık alt ortadan iki yana yayılıp üstte kapanır; sönerken hepsi birden söner.
    const seen = this.lit ? smooth((this.shown * 1.5 - far) / 0.5) : smooth(this.shown);
    if (calm) return seen * EDGE.still;
    const { past } = this;
    const at = this.clock - far * EDGE.echo.time;
    let i = past.length - 1;
    while (i > 0 && past[i]!.at > at) i--;
    const [a, b] = [past[i]!, past[Math.min(i + 1, past.length - 1)]!];
    const heard = mix(a.voice, b.voice, b.at > a.at ? clamp((at - a.at) / (b.at - a.at)) : 0);
    return seen * mix(EDGE.glow.quiet, EDGE.glow.loud, mix(this.voice, heard, EDGE.echo.share));
  }

  private paint(color: number[]): void {
    const key = `${this.size} ${color}`;
    if (key === this.painted) return;
    this.painted = key;
    const [r, g, b] = color as [number, number, number];
    for (const { ink, alpha } of this.glows) {
      const draw = ink.getContext("2d")!;
      const image = draw.createImageData(ink.width, ink.height);
      new Uint32Array(image.data.buffer).forEach((_, i, all) => (all[i] = r | (g << 8) | (b << 16) | (alpha[i]! << 24)));
      draw.putImageData(image, 0, 0);
    }
  }

  /** Boy değişince resimler yeniden kurulur. Köşeler üst ve alt şerittedir, yan şeritler aralarında kalır: üst üste binmez. */
  private build(): void {
    const { host } = this;
    const [w, h] = [host.clientWidth, host.clientHeight];
    const size = `${w}x${h}`;
    if (size === this.size) return;
    this.size = size;
    const deep = Math.max(1, Math.round(Math.min(w, h) * EDGE.deep));
    this.nodes = [0, w / 2 / (w + h), (w / 2 + h) / (w + h), 1];
    host.replaceChildren();
    this.glows = (["bottom", "left", "right", "top"] as const).flatMap((name) => {
      const flat = name === "top" || name === "bottom";
      const start = flat ? 0 : deep;
      const long = Math.max(1, flat ? w : h - 2 * deep);
      const many = Math.ceil(long / STEP);
      const first = name === "bottom" ? 0 : name === "top" ? 2 : 1;
      return [first, first + 1].map((node) => {
        const ink = host.ownerDocument.createElement("canvas");
        [ink.width, ink.height] = flat ? [many, deep] : [deep, many];
        ink.style.cssText = `position:absolute;${name}:0;${flat ? `left:0;width:${long}px;height:${deep}px` : `top:${deep}px;width:${deep}px;height:${long}px`};opacity:0;will-change:opacity`;
        host.append(ink);
        const alpha = Uint8Array.from({ length: ink.width * ink.height }, (_, o) => {
          const [x, y] = [o % ink.width, Math.floor(o / ink.width)];
          const across = { top: y, bottom: deep - 1 - y, left: x, right: deep - 1 - x }[name] + 0.5;
          const at = start + (((flat ? x : y) + 0.5) / many) * long;
          const d = nearest(across, Math.min(at, (flat ? w : h) - at)) / deep;
          const full = d < 1 ? (1 - d) ** EDGE.curve : 0;
          // İki noktanın arasındaki yer; bu resmin oradaki payı
          const way = { bottom: Math.abs(at - w / 2) / (w / 2), top: 1 - Math.abs(at - w / 2) / (w / 2), left: 1 - at / h, right: 1 - at / h }[name];
          const mine = smooth(node === first ? 1 - way : way);
          // Üst üste iki saydam resim toplamlarından az örter; orta güçteki açığı kapatılır. Kum, renk basamağını gizler.
          const share = mine * (1 + 0.25 * full * smooth(way) * (1 - smooth(way)));
          return full * share < 0.004 ? 0 : clamp(255 * full * share + (Math.random() - 0.5) * 4, 0, 255);
        });
        return { ink, alpha, node };
      });
    });
  }
}
