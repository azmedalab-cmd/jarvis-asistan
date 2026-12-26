import { star } from "./balon";
import { between, clamp, mix, Round, toSegment, type Input, type Player, type Random, type Skill, type Vec } from "./kit";
import { sprite, write } from "./resim";
import { t } from "../i18n";

interface Falling extends Vec {
  what: "rock" | "star";
  r: number;
  vy: number;
  turn: number;
  spin: number;
  /** Omuz hizasını geçti: bu taştan kaçıldı. */
  passed: boolean;
}
/** Baş yüksekliğinden geçen kiriş: eğilerek kurtulunur. */
interface Beam {
  /** Alt kenarı */
  bottom: number;
  /** Başlamasına ve bitmesine kalan süre (saniye) */
  wait: number;
  stay: number;
  /** Uyarının toplam süresi */
  warn: number;
  hit: boolean;
}

const HEARTS = 5;
/** Çarpınca bu kadar süre (saniye) yeniden can gitmez. */
const SAFE_S = 1.6;
const BEAM_HIGH = 0.075;
/*
 * Canlı oyunda beşte bir hata çoktur: 25 taşta can biterdi. Zorluk burada daha yavaş artar (`hit(0.5)`); oyuncu yirmi
 * taşın on dokuzundan kaçabildiği yerde kalır.
 */

/**
 * Gökten taş yağar, oyuncu vücuduyla kaçar; baş hizasında ışın gelince eğilir, yıldızları başıyla toplar. Taşların
 * büyüklüğü ve yeri oyuncunun omuz genişliğine göredir: kameraya yakın oturan da uzakta ayakta duran da kaçabilir.
 */
export class Kacinma extends Round {
  things: Falling[] = [];
  beam?: Beam | undefined;
  override hearts = HEARTS;
  private next = 1;
  private nextBeam: number;
  private hurtAt = -Infinity;
  /** Oyuncunun dik durduğu yer: başının yüksekliği; ışın bunun hizasına gelir. */
  private tall?: { y: number; r: number };
  dodged = 0;
  stars = 0;

  constructor(skill: Skill, random?: Random) {
    super(skill, 75, random);
    this.nextBeam = between(this.random, 9, 13);
  }

  protected play({ dt, width, player }: Input): void {
    // Vücut görünmezken taşlar durur: oyuncu görmediği şeyden kaçamaz.
    if (!player) return;
    const { level } = this.skill;
    this.learn(player, dt);
    this.next -= dt;
    this.nextBeam -= dt;
    // Işın varken taş yağmaz; aynı anda iki şey istenmez.
    if (this.nextBeam <= 0 && !this.beam && this.left > 5) {
      const warn = mix(1.9, 1.15, level);
      this.beam = { bottom: this.tall!.y + this.tall!.r * 0.25, wait: warn, warn, stay: 0.7, hit: false };
      this.nextBeam = mix(13, 7, level) * between(this.random, 0.8, 1.2);
      this.sounds.push("tick");
    }
    if (this.next <= 0 && !this.beam && this.left > 1.5) {
      this.next = mix(1.8, 0.6, level) * between(this.random, 0.75, 1.25);
      this.drop(player, width);
    }
    this.things = this.things.filter((t) => this.fall(t, player, dt));
    if (this.beam) this.shoot(this.beam, player, dt);
    if (this.hearts <= 0) this.end();
  }

  /** Dik duruş yavaş öğrenilir; eğilince unutulmaz, doğrulunca hemen döner. */
  private learn(player: Player, dt: number): void {
    const { head } = player;
    const tall = (this.tall ??= { y: head.y, r: head.r });
    const k = head.y < tall.y ? dt * 4 : player.crouch < 0.2 ? dt * 0.35 : 0;
    tall.y += (head.y - tall.y) * clamp(k);
    tall.r += (head.r - tall.r) * clamp(dt);
  }

  private drop(player: Player, width: number): void {
    const { level } = this.skill;
    const { head } = player;
    const wide = Math.max(0.12, player.shoulders[1].x - player.shoulders[0].x);
    const star = this.random() < 0.27;
    // Taşların bir kısmı oyuncunun olduğu yere, gerisi çevresine düşer: duran da çarpar, kaçan da dikkat eder.
    const off = star ? between(this.random, 0.6, 1.5) * (this.random() < 0.5 ? -1 : 1) : this.random() < mix(0.38, 0.55, level) ? between(this.random, -0.25, 0.25) : between(this.random, -1.5, 1.5);
    const r = star ? Math.max(0.035, wide * 0.17) : Math.max(0.04, wide * mix(0.2, 0.27, level));
    this.things.push({
      what: star ? "star" : "rock", r,
      x: clamp(head.x + off * wide, 0.06 * width, 0.94 * width), y: -r,
      vy: mix(0.27, 0.82, level) * between(this.random, 0.9, 1.15) * (star ? 0.85 : 1),
      turn: 0, spin: between(this.random, -2, 2), passed: false,
    });
  }

  /** Düşen şey ekranda kalıyorsa `true` */
  private fall(t: Falling, player: Player, dt: number): boolean {
    t.y += t.vy * dt;
    t.turn += t.spin * dt;
    const { head, shoulders } = player;
    const atHead = Math.hypot(t.x - head.x, t.y - head.y) < head.r + t.r * (t.what === "star" ? 1.3 : 0.8);
    // Omzun ucunu sıyıran taş çarpmış sayılmaz; gerçek denemede kaçtığını sanan oyuncu can yitiriyordu.
    const [a, b] = shoulders;
    const inner = (from: Vec, to: Vec): Vec => ({ x: mix(from.x, to.x, 0.12), y: mix(from.y, to.y, 0.12) });
    const atShoulders = toSegment(t, inner(a, b), inner(b, a)) < t.r * 0.75;
    if (t.what === "star") {
      if (!atHead && !atShoulders) return t.y < 1.2;
      this.stars++;
      this.gain(3, t, "#ffcf3f");
      this.sounds.push("star");
      this.effects.push({ kind: "burst", x: t.x, y: t.y, color: "#ffcf3f", power: 0.4 });
      return false;
    }
    if (!t.passed && (atHead || atShoulders) && this.hurt(t)) {
      this.effects.push({ kind: "burst", x: t.x, y: t.y, color: "#c9a27a", power: 0.8 });
      return false;
    }
    // Kameraya yakın oturanın omuzları ekranın dibindedir.
    if (!t.passed && t.y - t.r > Math.min(1, Math.max(shoulders[0].y, shoulders[1].y) + 0.05)) {
      t.passed = true;
      // Az önce çarpan, içinden geçen taştan kaçmış sayılmaz.
      if (this.time - this.hurtAt >= SAFE_S) {
        this.dodged++;
        this.skill.hit(0.5);
        this.gain(1, { x: t.x, y: 0.85 });
      }
    }
    return t.y < 1.2;
  }

  private shoot(beam: Beam, player: Player, dt: number): void {
    const before = beam.wait;
    beam.wait -= dt;
    if (beam.wait > 0) return;
    if (before > 0) this.sounds.push("whoosh");
    beam.stay -= dt;
    // Başını indiren de, öne eğilen de, çömelen de kurtulur.
    const low = player.head.y - player.head.r * 0.55 > beam.bottom || player.crouch > 0.4;
    if (!low && !beam.hit) {
      beam.hit = true;
      if (this.hurt(player.head)) this.effects.push({ kind: "ring", x: player.head.x, y: player.head.y, color: "#ff5d6c" });
    }
    if (beam.stay > 0) return;
    if (!beam.hit) {
      this.dodged++;
      this.skill.hit(0.8);
      this.gain(3, player.head, "#7dffb0");
      this.sounds.push("star");
    }
    this.beam = undefined;
  }

  private hurt(at: Vec): boolean {
    if (this.time - this.hurtAt < SAFE_S) return false;
    this.hurtAt = this.time;
    this.hearts--;
    this.chain = 0;
    this.skill.miss(2.2);
    this.sounds.push("hit");
    this.effects.push({ kind: "text", x: at.x, y: at.y, color: "#ff9c91", text: t("Ah!") });
    return true;
  }

  draw(g: CanvasRenderingContext2D, { player, width, now }: Input): void {
    if (player) shield(g, player, this.time - this.hurtAt < SAFE_S && Math.floor(now / 110) % 2 === 0);
    for (const t of this.things) {
      g.save();
      g.translate(t.x, t.y);
      g.rotate(t.what === "star" ? Math.sin(t.turn) * 0.3 : t.turn);
      const r = t.r * 1.15;
      g.drawImage(t.what === "star" ? starImage() : rock(), -r, -r, r * 2, r * 2);
      g.restore();
    }
    const { beam } = this;
    if (!beam) return;
    const top = beam.bottom - BEAM_HIGH;
    if (beam.wait > 0) {
      const k = 1 - beam.wait / beam.warn;
      g.fillStyle = `rgb(255 93 108 / ${(0.12 + 0.2 * k).toFixed(2)})`;
      g.fillRect(0, top, width, BEAM_HIGH);
      // İki yandan yaklaşan ışık, ne zaman çarpacağını gösterir.
      g.fillStyle = "#ff5d6c";
      g.fillRect(0, top, (width / 2) * k, 0.006);
      g.fillRect(width - (width / 2) * k, top, (width / 2) * k, 0.006);
      g.fillRect(0, beam.bottom - 0.006, (width / 2) * k, 0.006);
      g.fillRect(width - (width / 2) * k, beam.bottom - 0.006, (width / 2) * k, 0.006);
      const bob = Math.sin(now / 110) * 0.012;
      write(g, t("EĞİL"), width / 2, beam.bottom + 0.09 + bob, 0.095, "#ffd9d3");
      arrow(g, width / 2 - 0.2, beam.bottom + 0.085 + bob);
      arrow(g, width / 2 + 0.2, beam.bottom + 0.085 + bob);
    } else {
      g.fillStyle = "#ff5d6c";
      g.fillRect(0, top, width, BEAM_HIGH);
      g.fillStyle = "#fff1ee";
      g.fillRect(0, top + BEAM_HIGH * 0.36, width, BEAM_HIGH * 0.28);
    }
  }
}

function arrow(g: CanvasRenderingContext2D, x: number, y: number): void {
  g.fillStyle = "#ffd9d3";
  g.beginPath();
  g.moveTo(x - 0.035, y - 0.02);
  g.lineTo(x + 0.035, y - 0.02);
  g.lineTo(x, y + 0.035);
  g.closePath();
  g.fill();
}

/** Çarpışmada sayılan yerler oyuncunun üstünde görünür: başı ve omuzları */
export function shield(g: CanvasRenderingContext2D, { head, shoulders }: Player, hurt: boolean): void {
  g.lineCap = "round";
  for (const [width, color] of [[0.012, "rgb(4 12 20 / 0.5)"], [0.006, hurt ? "#ff5d6c" : "#dcd1ff"]] as const) {
    g.lineWidth = width;
    g.strokeStyle = color;
    g.beginPath();
    g.ellipse(head.x, head.y, head.r, head.r * 1.25, 0, 0, 7);
    g.stroke();
    g.beginPath();
    g.moveTo(shoulders[0].x, shoulders[0].y);
    g.quadraticCurveTo(head.x, (shoulders[0].y + shoulders[1].y) / 2 - 0.03, shoulders[1].x, shoulders[1].y);
    g.stroke();
  }
}

function rock(): HTMLCanvasElement {
  return sprite("tas", 200, 200, (g) => {
    g.translate(100, 100);
    const edge = [88, 78, 90, 74, 86, 80, 91, 73, 84, 79];
    g.beginPath();
    edge.forEach((r, i) => g.lineTo(Math.cos((i / edge.length) * 6.283) * r, Math.sin((i / edge.length) * 6.283) * r));
    g.closePath();
    const body = g.createRadialGradient(-30, -36, 6, 0, 0, 108);
    body.addColorStop(0, "#e2b88c");
    body.addColorStop(0.45, "#94673f");
    body.addColorStop(1, "#3c2416");
    g.fillStyle = body;
    g.fill();
    g.strokeStyle = "#ffb27a";
    g.lineWidth = 6;
    g.lineJoin = "round";
    g.stroke();
    g.fillStyle = "rgb(40 20 8 / 0.42)";
    for (const [x, y, r] of [[28, -22, 17], [-22, 26, 21], [36, 34, 12], [-42, -14, 10]] as const) {
      g.beginPath();
      g.arc(x, y, r, 0, 7);
      g.fill();
    }
  });
}

function starImage(): HTMLCanvasElement {
  return sprite("yildiz", 200, 200, (g) => {
    g.translate(100, 104);
    g.lineJoin = "round";
    star(g, 0, 0, 84, 40);
    g.strokeStyle = "#a96800";
    g.lineWidth = 13;
    g.stroke();
    const body = g.createLinearGradient(0, -84, 0, 84);
    body.addColorStop(0, "#fff3b0");
    body.addColorStop(1, "#ffb81f");
    g.fillStyle = body;
    g.fill();
  });
}
