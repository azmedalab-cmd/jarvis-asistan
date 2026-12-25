import { clamp, reach, type Look } from "./look";

/** Tozun köşe verisi: x, y, hız x, y, boy, parlaklık, altın payı */
export const DUST_FLOATS = 7;
/** Tozun yaşadığı alan, göze göre; ekrandan taşar ki kenarda belirmesin. */
const EDGE = 60;

export interface Air {
  dt: number;
  time: number;
  look: Look;
  level: number;
  /** Göze göre ekranın kenarları (birim) */
  left: number;
  right: number;
  top: number;
  bottom: number;
  /** Gözün içine girerken tozların akış hızı; çıkarken eksi */
  rush: number;
  /** Göz ekrandaysa 1 */
  eye: number;
  /** Gözden yayılan dalgalar: yarıçap, genişlik, itme */
  waves: readonly { r: number; wide: number; push: number }[];
}

/**
 * Derinlikli ışık tozları. Yakındakiler büyük, bulanık ve hızlı; uzaktakiler küçük ve ağırdır. Dinlerken göze akar ve
 * irise varınca altına döner, düşünürken çevresinde dolanır, konuşurken sesle dışarı itilir.
 */
export class Dust {
  readonly data: Float32Array;
  private x: Float32Array;
  private y: Float32Array;
  private vx: Float32Array;
  private vy: Float32Array;
  private z: Float32Array;
  private life: Float32Array;
  private phase: Float32Array;
  /** İrise varan tozların verdiği ışık */
  spark = 0;

  constructor(readonly most: number, private random: () => number, air: Pick<Air, "left" | "right" | "top" | "bottom">) {
    const make = () => new Float32Array(most);
    [this.x, this.y, this.vx, this.vy, this.z, this.life, this.phase] = [make(), make(), make(), make(), make(), make(), make()];
    this.data = new Float32Array(most * DUST_FLOATS);
    for (let i = 0; i < most; i++) {
      this.x[i] = air.left + random() * (air.right - air.left);
      this.y[i] = air.top + random() * (air.bottom - air.top);
      // Çoğu uzakta; her on tozdan biri yakın ve bulanık.
      this.z[i] = i % 10 === 0 ? 0.86 + random() * 0.14 : 0.12 + random() * 0.6;
      this.phase[i] = random() * 6.283;
      this.life[i] = random();
    }
  }

  step(air: Air, count: number): void {
    const { dt, time, look, level, left, right, top, bottom, rush, eye, waves } = air;
    const { x, y, vx, vy, z, life, phase, data } = this;
    const k = reach(dt, 0.4);
    const gather = look.gather * eye;
    this.spark *= Math.exp(-dt / 0.25);
    for (let i = 0; i < count; i++) {
      const near = z[i]!;
      const p = phase[i]!;
      const [px, py] = [x[i]!, y[i]!];
      const r = Math.hypot(px, py) || 1;
      const [ux, uy] = [px / r, py / r];
      const drift = (0.35 + near) * look.flow ** 0.5;
      let wantX = (7 * Math.sin(py * 0.006 + time * 0.13 + p) + 5) * drift;
      let wantY = (6 * Math.sin(px * 0.005 - time * 0.11 + p * 2) - 7) * drift;
      if (gather > 0.01) {
        const pull = -(70 + 26_000 / (r + 60)) * (0.6 + near * 0.8) * (1 + level * 0.7) * gather;
        wantX += ux * pull - uy * pull * 0.42;
        wantY += uy * pull + ux * pull * 0.42;
      }
      if (look.orbit > 0.01) {
        const turn = (Math.min(r, 700) * 0.2 + 34) * look.orbit * (0.5 + near * 0.8);
        wantX += -uy * turn * 1.25 + ux * (330 - r) * 0.12 * look.orbit;
        wantY += ux * turn * 0.8 + uy * (330 - r) * 0.12 * look.orbit;
      }
      if (look.push > 0.01) {
        const push = (level * 150 * look.push * (0.4 + near)) / (1 + r / 520);
        wantX += ux * push;
        wantY += uy * push;
      }
      vx[i]! += (wantX - vx[i]!) * k;
      vy[i]! += (wantY - vy[i]!) * k;
      for (const wave of waves) {
        const d = (r - wave.r) / wave.wide;
        if (!wave.push || d * d > 6) continue;
        // Dalga geçerken bir kez iter; sonra akış tozu yavaşça geri alır.
        const kick = wave.push * (0.4 + near) * Math.exp(-d * d) * Math.min(1, dt * 9);
        vx[i]! += ux * kick;
        vy[i]! += uy * kick;
      }
      const flowX = vx[i]! + px * rush * (0.5 + near);
      const flowY = vy[i]! + py * rush * (0.5 + near);
      x[i] = px + flowX * dt;
      y[i] = py + flowY * dt;
      life[i] = Math.min(1, life[i]! + dt / 1.1);

      const now = Math.hypot(x[i]!, y[i]!);
      if (gather > 0.3 && now < 74) {
        // İrise vardı: ışığını verir, uzaktan yeniden doğar.
        this.spark = Math.min(1, this.spark + 0.16);
        this.born(i, air, true);
      } else if (x[i]! < left - EDGE || x[i]! > right + EDGE || y[i]! < top - EDGE || y[i]! > bottom + EDGE) this.born(i, air, false);
      else if (rush < -0.2 && now < 60) this.born(i, air, true);

      const twinkle = 0.62 + 0.38 * Math.sin(time * (0.6 + (p % 1.3)) + p * 7);
      const close = near > 0.8;
      let light = (close ? 0.075 : 0.16 + near * 0.62) * twinkle * life[i]!;
      // Beklerken göz temiz kalır; toplanırken tozlar gözün üstünden irise varır.
      light *= 1 - eye * (1 - clamp(gather * 1.4)) * (1 - clamp((Math.hypot(x[i]! * 0.62, y[i]!) - 170) / 90));
      const gold = gather * clamp((330 - now) / 220);
      light *= 1 + gather * (close ? 0.6 : 0.9) + gold * 0.9 + Math.min(0.8, Math.abs(rush) * 0.25);
      data.set([x[i]!, y[i]!, flowX, flowY, close ? 13 + near * 9 : 1 + near * 2.1, light, gold], i * DUST_FLOATS);
    }
  }

  private born(i: number, air: Air, anywhere: boolean): void {
    const { random, x, y } = this;
    const { left, right, top, bottom, rush, look } = air;
    this.life[i] = 0;
    this.vx[i] = this.vy[i] = 0;
    if (rush > 0.2) {
      // İçeri dalarken tozlar ortadan doğup kenarlara akar.
      const a = random() * 6.283;
      const r = 40 + random() * 200;
      x[i] = Math.cos(a) * r;
      y[i] = Math.sin(a) * r;
      this.life[i] = 0.4;
      return;
    }
    if (anywhere || look.gather > 0.3 || rush < -0.2) {
      do {
        x[i] = left + random() * (right - left);
        y[i] = top + random() * (bottom - top);
      } while (Math.hypot(x[i]!, y[i]!) < 300);
      return;
    }
    // Akış sağa ve yukarı: sol ya da alt kenardan girer.
    if (random() < 0.5) {
      x[i] = left - EDGE * 0.8;
      y[i] = top + random() * (bottom - top);
    } else {
      x[i] = left + random() * (right - left);
      y[i] = bottom + EDGE * 0.8;
    }
  }
}
