import { beamAt } from "./forms";
import { clamp, mix, reach, smooth, type Look } from "./look";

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
  /** Satırlara dizilme (0-1), satırların yazıldığı yer (x) ve buhar gibi yükselme */
  order: number;
  scan: number;
  steam: number;
  /** Projektör ışığı; içindeki tozlar parlar. */
  beam: number;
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
  /** Her tozun satırdaki yeri, sözcüğünün yarı eni ve parlaklığı; dizilme başlarken verilir. */
  private nodes?: Float32Array | undefined;
  private laid = 0;
  private beamed = false;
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
    const { dt, time, look, level, left, right, top, bottom, rush, eye, waves, order, scan, steam, beam } = air;
    const { x, y, vx, vy, z, life, phase, data } = this;
    const k = reach(dt, 0.4);
    const gather = look.gather * eye;
    this.spark *= Math.exp(-dt / 0.25);
    if (order < 0.001) this.nodes = undefined;
    else if (!this.nodes || this.laid !== count) this.nodes = this.arrange(air, count);
    const { nodes } = this;
    // Projektör yanarken ekran karanlıktır: tozların bir kısmı görünmeden ışığın içine geçer, onunla söner ve başka yerde doğar.
    const lit = (i: number) => i % 5 < 2 && i % 10 > 0;
    if (beam > 0 !== this.beamed) for (let i = 0; i < count; i++) if (lit(i)) {
      if (this.beamed) this.born(i, air, true);
      else {
        y[i] = 60 + 290 * Math.sqrt(this.random());
        x[i] = beamAt(y[i]!) * (this.random() * 1.7 - 0.85);
        life[i] = 1;
        vx[i] = vy[i] = 0;
      }
    }
    this.beamed = beam > 0;
    for (let i = 0; i < count; i++) {
      const near = z[i]!;
      const p = phase[i]!;
      const [px, py] = [x[i]!, y[i]!];
      const r = Math.hypot(px, py) || 1;
      const [ux, uy] = [px / r, py / r];
      const drift = (0.35 + near) * Math.max(0, look.flow) ** 0.5;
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
      if (steam > 0.01) {
        wantX += 46 * Math.sin(py * 0.011 + time * 1.2 + p) * steam;
        wantY -= (90 + 150 * near) * steam;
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
      // Dizilme gözden dışarı doğru yürür: her toz satırdaki yerine kayar, durur, sıra ona gelince sözcük olup uzar.
      const [nodeX, nodeY, wide, bright] = nodes ? [nodes[i * 4]!, nodes[i * 4 + 1]!, nodes[i * 4 + 2]!, nodes[i * 4 + 3]!] : [0, 0, 0, 0];
      const set = nodes ? smooth(order * 1.6 - (Math.hypot(nodeX, nodeY) / 1000) * 0.6) : 0;
      const bar = set ? set * smooth((scan - nodeX) / (40 + wide * 2)) : 0;
      x[i] = px + flowX * dt * (1 - set);
      y[i] = py + flowY * dt * (1 - set);
      if (set) {
        const pull = reach(dt, 0.085) * set;
        x[i]! += (nodeX - x[i]!) * pull;
        y[i]! += (nodeY - y[i]!) * pull;
      }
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
      if (beam) {
        const cone = beamAt(y[i]!);
        const inside = cone ? Math.max(0, 1 - (x[i]! / cone) ** 2) : 0;
        // Işık dibe doğru söndüğü için küçük yazının üstündeki tozlar da sönüktür.
        light *= lit(i) ? beam * 5.4 * inside * clamp((330 - y[i]!) / 190) : 1 - beam;
      }
      const long = wide * bar;
      // Uzayan ışık gölgelendiricide seyrelir; sözcük için geri verilir. Yazılan yer bir an parlar.
      if (set) light = mix(light, bright * life[i]! * (1 + long * 0.045) * (1 + 1.3 * Math.exp(-(((nodeX + long * 2 - scan) / 70) ** 2))), set);
      // Yakındaki iri toz, dizilirken ve dağılırken görünmeden boy değiştirir.
      if (close && set) light *= (2 * set - 1) ** 2 * (set > 0.5 ? 1 : 1 - set);
      const gold = clamp(gather) * clamp((330 - now) / 220);
      light *= 1 + clamp(gather) * (close ? 0.6 : 0.9) + gold * 0.9 + Math.min(0.8, Math.abs(rush) * 0.25);
      const boy = close ? 13 + near * 9 : 1 + near * 2.1;
      // Hız uzunluğa çevrilir: uzama payı 0,02 (velmor.ts, uStreak).
      data.set([x[i]! + long, y[i]!, flowX * (1 - set) + long * 50, flowY * (1 - set), mix(boy, 1.7, set), light, bar > 0.02 ? -bar : gold], i * DUST_FLOATS);
    }
  }

  /**
   * Tozları kod satırlarına dağıtır: girintili, sözcükleri farklı boyda satırlar. Geniş ekranda gözün iki yanına, dar
   * ekranda gözün üstündeki boşluğa; göz ve yazı hep açıkta kalır. Her toz kendi yüksekliğindeki satıra gider ki yolu
   * kısa olsun; artan tozlar söner.
   */
  private arrange({ left, right, top, bottom }: Air, count: number): Float32Array {
    const { x, y, random } = this;
    this.laid = count;
    const [LINE, GAP, ROOM] = [44, 15, 455];
    const roomy = right - ROOM > 170;
    const panels = roomy ? [[Math.max(left + 44, -1050), -ROOM], [ROOM, Math.min(right - 44, 1050)]] : [[left + 40, right - 40]];
    const rows: { x: number; y: number; wide: number }[][] = [];
    for (let at = top + 78, n = 0; at < (roomy ? bottom - 70 : -240); at += LINE, n++) {
      const row: (typeof rows)[number] = [];
      for (const [i, [from, to]] of (panels as [number, number][]).entries()) {
        // Yedi satırda bir boşluk, girinti blok blok açılıp kapanır.
        if ((n + i * 3) % 7 === 6) continue;
        let here = from + 30 * [0, 1, 2, 2, 1, 1][(n + i * 2) % 6]!;
        for (const end = mix(from, to, 0.5 + 0.5 * random()); here < end; ) {
          const wide = Math.min(9 + random() * random() * 46, (to - here) / 2);
          if (wide < 7) break;
          row.push({ x: here, y: at, wide });
          here += wide * 2 + GAP;
        }
      }
      rows.push(row);
    }
    const words = rows.flat();
    // Sözcük tozdan çoksa aralardan seyreltilir.
    const kept = new Set(words.length > count ? words.filter((_, i) => Math.floor((i * count) / words.length) !== Math.floor(((i - 1) * count) / words.length)) : words);
    const nodes = new Float32Array(this.most * 4);
    const byHeight = Array.from({ length: count }, (_, i) => i).sort((a, b) => y[a]! - y[b]!);
    const spare = byHeight.filter((_, i) => (i * kept.size) % count >= kept.size);
    const used = byHeight.filter((i) => !spare.includes(i));
    let next = 0;
    for (const row of rows) {
      const mine = row.filter((w) => kept.has(w));
      used.slice(next, (next += mine.length)).sort((a, b) => x[a]! - x[b]!).forEach((i, n) => nodes.set([mine[n]!.x, mine[n]!.y, mine[n]!.wide, 0.34 + 0.42 * random() ** 2], i * 4));
    }
    for (const i of spare) nodes.set([x[i]!, y[i]!, 0, 0], i * 4);
    return nodes;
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
