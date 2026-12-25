import { h } from "./dom";

/** Işığın rengi ve gücü; `sharp` büyüdükçe yalnızca tepeleri kalır. Kullanıcı bu koyuluğu seçti. */
const LIGHT = { color: [128, 48, 255], power: 1.36, sharp: 3.2 } as const;
const SIZE = { width: 560, height: 300 };
/** Perdeler, arkadan öne. `way`: ne kadar (px) ve ne hızla süzüldüğü */
const CURTAINS = [
  { base: 118, wave: 17, often: 4.1, from: 4.4, tall: 120, power: 0.8, way: [60, 0.021] },
  { base: 178, wave: 20, often: 5.2, from: 0.4, tall: 175, power: 1.05, way: [90, 0.034] },
  { base: 216, wave: 15, often: 6.4, from: 2.6, tall: 135, power: 0.86, way: [115, 0.047] },
] as const;

/** Işık saniyede birkaç piksel kayar; bundan sık yer değiştirmek görünmez ama bütün pencereyi yeniden birleştirtir. */
const STEP_SECONDS = 0.2;

const clamp = (x: number) => Math.min(1, Math.max(0, x));

function paint({ base, wave, often, from, tall, power }: (typeof CURTAINS)[number], random: () => number): HTMLCanvasElement {
  const { width, height } = SIZE;
  const noise = () => {
    const v = Array.from({ length: 202 }, random);
    return (x: number) => {
      const at = Math.abs(x);
      const i = Math.floor(at);
      const f = at - i;
      return v[i]! + (v[i + 1]! - v[i]!) * f * f * (3 - 2 * f);
    };
  };
  const [a, b] = [noise(), noise()];
  // Sütunlar önce keskin çizilir, sonra bir kez bulanıklaşır: her sütunu ayrı bulanıklaştırmak açılışta çok yoruyordu.
  const [sharp, soft] = [0, 1].map(() => Object.assign(document.createElement("canvas"), SIZE).getContext("2d", { willReadFrequently: true })!) as [CanvasRenderingContext2D, CanvasRenderingContext2D];
  for (let x = 0; x < width; x++) {
    const u = (x - 40) / 480;
    const y = base + wave * Math.sin(u * often + from) + wave * 0.45 * Math.sin(u * often * 2.3 + from * 2);
    const ray = 0.45 + 0.55 * a(u * 60) * b(u * 21) * 1.5;
    const high = tall * (0.55 + 0.7 * b(u * 9));
    // Ortası sönüktür: göz ve yazılar en parlak yer kalsın.
    const side = Math.min(1, 0.25 + Math.abs(u - 0.5) * 2.1);
    const fade = sharp.createLinearGradient(0, y - high, 0, y + 9);
    for (const [at, alpha] of [[0, 0], [0.45, 0.55], [0.84, 1], [0.95, 0.7], [1, 0]] as const) fade.addColorStop(at, `rgba(255,255,255,${Math.min(1, alpha * ray * side * power)})`);
    sharp.fillStyle = fade;
    sharp.fillRect(x, y - high, 1, high + 9);
  }
  soft.filter = "blur(3px)";
  soft.drawImage(sharp.canvas, 0, 0);
  const image = soft.getImageData(0, 0, width, height);
  const { data } = image;
  for (let y = 0, i = 0; y < height; y++) {
    const end = 1 - clamp((y - 175) / 80);
    for (let x = 0; x < width; x++, i += 4) {
      [data[i], data[i + 1], data[i + 2]] = LIGHT.color;
      // Üst: taslakta ayrı ayrı bulanıklaşan sütunların üst üste binmesiyle aynı koyuluk
      data[i + 3] = 255 * (1 - Math.exp(-data[i + 3]! / 255)) ** LIGHT.sharp * LIGHT.power * end + random() - 0.5;
    }
  }
  const canvas = h("canvas", { ...SIZE });
  canvas.getContext("2d")!.putImageData(image, 0, 0);
  return canvas;
}

/**
 * Arkadaki kutup ışığı. Perdeler bir kez çizilir, sonra yalnızca yer değiştirir. Kendi saati yoktur: gözün çizildiği
 * karelerde ilerler (`reactor.ts`), böylece pencere gizliyken ve mikrofon kapalıyken hiç çalışmaz.
 */
export class Aurora {
  private box = h("div", { className: "aurora", "aria-hidden": "true" });
  private curtains: HTMLCanvasElement[] = [];
  private moved = -Infinity;

  constructor() {
    document.body.prepend(this.box);
  }

  show(on: boolean): void {
    this.box.hidden = !on;
    if (!on || this.curtains.length) return;
    let s = 11;
    const random = () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32;
    this.curtains = CURTAINS.map((c) => paint(c, random));
    this.box.append(...this.curtains);
    this.move(0);
  }

  move(seconds: number): void {
    if (this.box.hidden || Math.abs(seconds - this.moved) < STEP_SECONDS) return;
    this.moved = seconds;
    this.curtains.forEach((el, i) => {
      const [far, speed] = CURTAINS[i]!.way;
      el.style.transform = `translateX(${(far * Math.sin(seconds * speed + i * 2)).toFixed(1)}px)`;
      el.style.opacity = (0.82 + 0.18 * Math.sin(seconds * speed * 2.7 + i)).toFixed(3);
    });
  }
}
