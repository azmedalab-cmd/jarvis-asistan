import { beamAt, type Form, type Room } from "./forms";
import { clamp, mix, reach, smooth, type Look } from "./look";

/** Tozun köşe verisi: x, y, hız x, y, boy, parlaklık, altın payı */
export const DUST_FLOATS = 7;
/** Tozun yaşadığı alan, göze göre; ekrandan taşar ki kenarda belirmesin. */
const EDGE = 60;
/** Dizilen tozun yeri: `forms.ts`, `Place` alanları, yönü iki sayıyla; sonuncusu yeri olduğunu söyler. */
const NODE = 10;

export interface Air extends Room {
  dt: number;
  time: number;
  look: Look;
  level: number;
  /** Gözün içine girerken tozların akış hızı; çıkarken eksi */
  rush: number;
  /** Göz ekrandaysa 1; tasarımdaki yerinden uzaklığı ve küçüklüğü */
  eye: number;
  eyeX: number;
  eyeY: number;
  small: number;
  /** Dizildikleri biçim, dizilmenin payı (0-1) ve biçimin çizildiği yer (`Place.when`) */
  form: Form | undefined;
  order: number;
  scan: number;
  /** Buhar gibi yükselme; esinti (birim/sn); uykudaki soluğun hızı, dışarı artı */
  steam: number;
  wind: number;
  fall: number;
  sigh: number;
  /** Ateşböceği: parlaklığı ve yeri */
  fly: readonly [show: number, x: number, y: number];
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
  private nowhere: Float32Array;
  /** Tozların dizildiği yerler; dizilme başlarken verilir. */
  private laid?: { form: Form; count: number; nodes: Float32Array } | undefined;
  private beamed = false;
  /** Ateşböceğinin önceki yeri; hızı buradan bulunur. */
  private fx = 0;
  private fy = 0;
  /** İrise varan tozların verdiği ışık */
  spark = 0;

  constructor(readonly most: number, private random: () => number, air: Room) {
    const make = () => new Float32Array(most);
    [this.x, this.y, this.vx, this.vy, this.z, this.life, this.phase] = [make(), make(), make(), make(), make(), make(), make()];
    this.data = new Float32Array(most * DUST_FLOATS);
    this.nowhere = new Float32Array(most * NODE);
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
    const { dt, time, look, level, left, right, top, bottom, rush, eye, eyeX, eyeY, small, waves, form, order, scan, steam, beam, wind, fall, sigh, fly } = air;
    const { x, y, vx, vy, z, life, phase, data } = this;
    const k = reach(dt, 0.4);
    const gather = look.gather * eye;
    this.spark *= Math.exp(-dt / 0.25);
    if (order < 0.001) {
      if (this.laid) this.scatter(this.laid.nodes);
      this.laid = undefined;
    }
    else if (form && (this.laid?.form !== form || this.laid.count !== count)) this.arrange(form, air, count);
    const { laid } = this;
    const nodes = laid?.nodes ?? this.nowhere;
    const pullTo = laid ? reach(dt, laid.form.tau) : 0;
    // Düş, uyuyanın soluğuyla inip kalkar.
    const bob = -7 * look.breath * Math.sin(time * 1.45);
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
      // Akış gözün o anki yerine göredir; tozun yeri tasarımdaki göze göre saklanır.
      const [px, py] = [x[i]! - eyeX, y[i]! - eyeY];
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
      // Uyurken ağır ağır çökerler ve solukla birlikte genişleyip daralırlar.
      wantX += wind * (0.5 + near) + ux * sigh * 26 * (0.4 + near);
      wantY += fall * (0.5 + near) + 9 * look.breath * (0.5 + near) + uy * sigh * 26 * (0.4 + near);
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
      // Dizilme: her toz sırası gelince yerine kayar, durur, çizim ona varınca çizgi olup uzar.
      const n = i * NODE;
      const [nodeX, nodeY, wide, dx, dy] = [nodes[n]!, nodes[n + 1]!, nodes[n + 2]!, nodes[n + 3]!, nodes[n + 4]!];
      const placed = nodes[n + 9]!;
      const set = laid && (placed || laid.form.alone) ? smooth(order * 1.6 - (placed ? nodes[n + 7]! : 0.3) * 0.6) : 0;
      const when = nodes[n + 8]!;
      const bar = placed ? set * smooth((scan - when) / (40 + wide * 2)) : 0;
      x[i]! += flowX * dt * (1 - set);
      y[i]! += flowY * dt * (1 - set);
      if (set && placed) {
        x[i]! += (nodeX - x[i]!) * pullTo * set;
        y[i]! += (nodeY - y[i]!) * pullTo * set;
      }
      life[i] = Math.min(1, life[i]! + dt / 1.1);

      const now = Math.hypot(x[i]! - eyeX, y[i]! - eyeY);
      if (gather > 0.3 && now < 74 * small) {
        // İrise vardı: ışığını verir, uzaktan yeniden doğar.
        this.spark = Math.min(1, this.spark + 0.16);
        this.born(i, air, true);
      } else if (x[i]! < left - EDGE || x[i]! > right + EDGE || y[i]! < top - EDGE || y[i]! > bottom + EDGE)
        // Savrulup çıkan toz kenarda birikmez, boşalan yerlerde yeniden belirir.
        this.born(i, air, Math.hypot(vx[i]!, vy[i]!) > 40);
      // Dönerken tozlar ortaya akar; aynı oranda bazıları boşalan kenarlarda yeniden doğar ki ortada yığılmasınlar.
      else if (rush < -0.2 && (now < 60 || this.random() < -rush * (0.5 + near) * 2 * dt)) this.born(i, air, true);

      const twinkle = 0.62 + 0.38 * Math.sin(time * (0.6 + (p % 1.3)) + p * 7);
      const close = near > 0.8;
      let light = (close ? 0.075 : 0.16 + near * 0.62) * twinkle * life[i]!;
      // Beklerken göz temiz kalır; toplanırken tozlar gözün üstünden irise varır.
      light *= 1 - eye * (1 - clamp(gather * 1.4)) * (1 - clamp((Math.hypot((x[i]! - eyeX) * 0.62, y[i]! - eyeY) / small - 170) / 90));
      // Uykuda tozlar da sönükleşir.
      light *= 0.45 + 0.55 * clamp(look.sky);
      if (beam) {
        const cone = beamAt(y[i]!);
        const inside = cone ? Math.max(0, 1 - (x[i]! / cone) ** 2) : 0;
        // Işık dibe doğru söndüğü için küçük yazının üstündeki tozlar da sönüktür.
        light *= lit(i) ? beam * 5.4 * inside * clamp((330 - y[i]!) / 190) : 1 - beam;
      }
      const long = wide * bar;
      // Uzayan ışık gölgelendiricide seyrelir; çizgi için geri verilir. Çizilen yer bir an parlar.
      if (set) light = mix(light, nodes[n + 5]! * life[i]! * (1 + long * 0.045) * (1 + 1.3 * Math.exp(-(((when + long * 2 - scan) / 70) ** 2))), set);
      // Yakındaki iri toz, dizilirken ve dağılırken görünmeden boy değiştirir.
      if (close && set) light *= (2 * set - 1) ** 2 * (set > 0.5 ? 1 : 1 - set);
      const gold = clamp(gather) * clamp((330 - now) / 220);
      light *= 1 + clamp(gather) * (close ? 0.6 : 0.9) + gold * 0.9 + Math.min(0.8, Math.abs(rush) * 0.25);
      const boy = close ? 13 + near * 9 : 1 + near * 2.1;
      // Hız uzunluğa çevrilir: uzama payı 0,02 (velmor.ts, uStreak).
      data.set([x[i]! + dx * long, y[i]! + dy * long + (placed ? bob * set : 0), flowX * (1 - set) + dx * long * 50, flowY * (1 - set) + dy * long * 50, placed ? mix(boy, nodes[n + 6]!, set) : boy, light, long > 1 ? -bar : gold], i * DUST_FLOATS);
    }
    if (fly[0] > 0) {
      const [show, fx, fy] = fly;
      data.set([fx, fy, (fx - this.fx) / dt, (fy - this.fy) / dt, 6.4, show * (1.7 + 0.35 * Math.sin(time * 9)), 0], 0);
    }
    [this.fx, this.fy] = [fly[1], fly[2]];
  }

  /**
   * Biçimin yerlerini tozlara dağıtır: biçime en yakın tozlar seçilir, sonra kendi yüksekliklerindeki yere giderler ki
   * yolları kısa olsun.
   */
  private arrange(form: Form, air: Air, count: number): void {
    const { x, y } = this;
    const places = form.places(air, count, this.random).sort((a, b) => a.y - b.y);
    const n = places.length;
    const [mx, my] = [places.reduce((s, p) => s + p.x, 0) / n, places.reduce((s, p) => s + p.y, 0) / n];
    const far = (i: number) => Math.hypot(x[i]! - mx, y[i]! - my);
    // İlk toz ateşböceğinindir.
    const used = Array.from({ length: count - 1 }, (_, i) => i + 1).sort((a, b) => far(a) - far(b)).slice(0, n).sort((a, b) => y[a]! - y[b]!);
    const nodes = new Float32Array(this.most * NODE);
    const BAND = 9;
    for (let from = 0; from < used.length; from += BAND) {
      const mine = places.slice(from, from + BAND).sort((a, b) => a.x - b.x);
      used.slice(from, from + BAND).sort((a, b) => x[a]! - x[b]!).forEach((i, k) => {
        const { x, y, long, turn, bright, size, late, when } = mine[k]!;
        nodes.set([x, y, long, Math.cos(turn), Math.sin(turn), bright, size, late, when, 1], i * NODE);
      });
    }
    this.laid = { form, count, nodes };
  }

  /** Bırakılan tozlar biçimin izini taşımasın diye her yana savrulur. */
  private scatter(nodes: Float32Array): void {
    for (let i = 0; i < this.most; i++) if (nodes[i * NODE + 9]) {
      this.vx[i]! += (this.random() - 0.5) * 260;
      this.vy[i]! += (this.random() - 0.5) * 260;
    }
  }

  private born(i: number, air: Air, anywhere: boolean): void {
    const { random, x, y } = this;
    const { left, right, top, bottom, rush, look, eyeX, eyeY } = air;
    this.life[i] = 0;
    this.vx[i] = this.vy[i] = 0;
    if (rush > 0.2) {
      // İçeri dalarken tozlar ortadan kenarlara akar; her yerde doğarlar ki dalış bitince ortada yığılmasınlar.
      const a = random() * 6.283;
      const r = 40 + Math.sqrt(random()) * Math.hypot(right - left, bottom - top) * 0.5;
      x[i] = Math.cos(a) * r;
      y[i] = Math.sin(a) * r;
      this.life[i] = 0.4;
      return;
    }
    if (rush < -0.2) {
      const [u, v] = [random() * 2 - 1, random() * 2 - 1];
      const out = (0.6 + 0.4 * random()) / Math.max(Math.abs(u), Math.abs(v), 0.01);
      x[i] = (left + right) / 2 + ((right - left) / 2) * u * out;
      y[i] = (top + bottom) / 2 + ((bottom - top) / 2) * v * out;
      this.life[i] = 0.3;
      return;
    }
    if (anywhere || look.gather > 0.3) {
      // Gözün uzağında doğar; küçülmüş pencerede öyle bir yer hiç olmayabilir.
      for (let tries = 0; tries < 12; tries++) {
        x[i] = left + random() * (right - left);
        y[i] = top + random() * (bottom - top);
        if (Math.hypot(x[i]! - eyeX, y[i]! - eyeY) >= 300) break;
      }
      return;
    }
    // Akış sağa ve yukarı: sol ya da alt kenardan girer. Uyurken üstten iner.
    if (look.breath > 0.5) {
      x[i] = left + random() * (right - left);
      y[i] = top - EDGE * 0.8;
    } else if (random() < 0.5) {
      x[i] = left - EDGE * 0.8;
      y[i] = top + random() * (bottom - top);
    } else {
      x[i] = left + random() * (right - left);
      y[i] = bottom + EDGE * 0.8;
    }
  }
}
