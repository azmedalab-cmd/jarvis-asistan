import { between, clamp, mix, pick, Round, touches, type Input, type Random, type Skill, type Vec } from "./kit";
import { write } from "./resim";
import { beatOf, lengthOf, SONGS, songPcm, type Song } from "./sarki";

interface Note extends Vec {
  /** Şarkının kaçıncı saniyesinde */
  at: number;
  color: string;
  /** El şu an içinde mi? */
  inside: boolean;
}

const LEFT = "#38bdf8";
const RIGHT = "#ff9f43";
const R = 0.085;
/** Vuruşa bu kadar (saniye) yakın giren el tam, bu kadar yakın giren iyi sayılır. Kameranın gecikmesi için geniştir. */
const PERFECT = 0.1;
const GOOD = 0.24;
/** Yerler: sol yarı soldaki elin, sağ yarı sağdakinin (enin oranı) */
const SPOTS: [number, number][] = [[0.17, 0.34], [0.33, 0.3], [0.15, 0.62], [0.34, 0.6]];

/** Halka daralıp daireye oturunca daireye dokunulur. Zamanında giren el çok, içinde bekleyen el bir puan alır. */
export class Ritim extends Round {
  readonly music: Song;
  notes: Note[] = [];
  perfect = 0;
  missed = 0;
  /** Şarkının saati (saniye) */
  clock = 0;
  /** Sıradaki notanın vuruşu; ilk ölçü sayımdır. */
  private beat = 4;
  private side = 0;
  private pulse = 0;

  constructor(skill: Skill, random: Random = Math.random) {
    const music = pick(random, SONGS);
    super(skill, lengthOf(music), random);
    this.music = music;
  }

  override song(): Float32Array {
    return songPcm(this.music);
  }

  protected play({ dt, hands, width, song }: Input): void {
    this.clock += dt;
    // Duyulan şarkının saati esastır; küçük fark yavaşça kapanır, daireler sıçramaz.
    if (song) {
      const off = song - this.clock;
      this.clock += Math.abs(off) > 0.15 ? off : off * 0.1;
    }
    const beat = beatOf(this.music);
    this.pulse = 1 - ((this.clock / beat) % 1);
    while (this.beat * beat < this.clock + this.lead && this.beat < this.music.bars * 4 - 3) this.write(beat, width);
    this.notes = this.notes.filter((n) => {
      const off = this.clock - n.at;
      const inside = hands.some((h) => !h.lost && touches(h, n, R * 1.1));
      const entered = inside && !n.inside;
      n.inside = inside;
      if (entered && Math.abs(off) <= GOOD) return this.hit(n, Math.abs(off) <= PERFECT ? 3 : 2);
      if (inside && off >= 0) return this.hit(n, 1);
      if (off <= GOOD) return true;
      this.missed++;
      this.skill.miss();
      this.chain = 0;
      return false;
    });
  }

  private hit(n: Note, points: number): boolean {
    if (points === 3) this.perfect++;
    this.skill.hit();
    this.gain(points, n, points === 3 ? "#ffcf3f" : "#ffffff");
    this.sounds.push("tok");
    this.effects.push({ kind: points === 3 ? "burst" : "ring", x: n.x, y: n.y, color: n.color, power: 0.35 });
    return false;
  }

  /** Halkanın daralma süresi (saniye) */
  private get lead(): number {
    return mix(1.5, 1, this.skill.level);
  }

  /** Bir notayı (zorlaşınca iki eli birden) yazar ve sıradaki vuruşa geçer. */
  private write(beat: number, width: number): void {
    const { level } = this.skill;
    const at = this.beat * beat;
    this.side = this.random() < 0.8 ? 1 - this.side : this.side;
    const both = level > 0.45 && this.beat % 4 === 0 && this.random() < level;
    for (const side of both ? [0, 1] : [this.side]) {
      const free = SPOTS.map(([x, y]) => ({ x: (side ? 1 - x : x) * width, y })).filter((p) => this.notes.every((n) => Math.hypot(n.x - p.x, n.y - p.y) > R * 2.1));
      if (free.length) this.notes.push({ ...pick(this.random, free), at, color: side ? RIGHT : LEFT, inside: false });
    }
    const step = level < 0.25 ? 2 : level > 0.6 && !both && between(this.random, 0, 1) < level - 0.35 ? 0.5 : 1;
    // Yarım vuruştan sonra yeniden tam vuruşa dönülür.
    this.beat += this.beat % 1 ? 0.5 : step;
  }

  draw(g: CanvasRenderingContext2D, { width }: Input): void {
    for (const n of [...this.notes].reverse()) {
      const left = n.at - this.clock;
      const near = clamp(1 - left / this.lead);
      g.globalAlpha = clamp(near * 4) * (left < 0 ? 0.6 : 1);
      g.fillStyle = "rgb(4 17 28 / 0.55)";
      g.beginPath();
      g.arc(n.x, n.y, R, 0, 7);
      g.fill();
      g.fillStyle = g.strokeStyle = n.color;
      g.lineWidth = 0.009;
      g.stroke();
      g.beginPath();
      g.arc(n.x, n.y, R * clamp(near) * 0.82, 0, 7);
      g.fill();
      g.lineWidth = 0.006;
      g.strokeStyle = "#ffffff";
      g.beginPath();
      g.arc(n.x, n.y, R * (1 + Math.max(0, left / this.lead) * 1.5), 0, 7);
      g.stroke();
    }
    g.globalAlpha = 1;
    const count = 4 - Math.floor(this.clock / beatOf(this.music));
    if (count > 0) write(g, String(count), width / 2, 0.46, 0.2, "#ffffff", 0.9 + 0.15 * this.pulse);
  }
}
