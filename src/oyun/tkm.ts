import { VELMOR } from "../camera/isikli-el";
import { leading, mix, pick, Round, type Input, type Random, type Skill } from "./kit";
import { signOf } from "./isaret";
import { handAt, type Shape } from "./ogret";
import { write } from "./resim";
import { t, translated } from "../i18n";

export type Move = "tas" | "kagit" | "makas";
const MOVES: Move[] = ["tas", "kagit", "makas"];
const NAME: Record<Move, string> = translated({ tas: "Taş", kagit: "Kağıt", makas: "Makas" });
const SHAPE: Record<Move, Shape> = { tas: "fist", kagit: "open", makas: "scissors" };
/** Neyi ne yener */
export const BEATS: Record<Move, Move> = { tas: "kagit", kagit: "makas", makas: "tas" };

export const ROUNDS = 10;
const WORD_S = 0.6;
/** Sayım bitince el bu kadar süre okunur. */
const READ_S = 1.3;
/** Aynı şekil bu kadar süre görülünce karar verilir. */
const SURE_S = 0.16;
const SHOW_S = 1.7;

/**
 * On ellik karşılaşma. Velmor seçimini sayım başlarken yapar, elinize bakıp değiştirmez. Zorluk arttıkça yalnızca önceki
 * seçimlerinizden ne yapacağınızı tahmin eder.
 */
export class TasKagitMakas extends Round {
  played = 0;
  wins = 0;
  losses = 0;
  /** Oyuncunun ve Velmor'un son eli; `mine` sayım sürerken gizlidir. */
  yours?: Move | undefined;
  mine: Move = "tas";
  state: "count" | "read" | "show" | "again" = "count";
  private t = 0;
  private seen?: { move: Move; for: number } | undefined;
  private past: Move[] = [];
  private said = -1;

  constructor(skill: Skill, random?: Random) {
    super(skill, 60, random);
    this.chainRest = Infinity;
    this.ticking = false;
    this.mine = this.choose();
  }

  override get left(): number {
    return this.length * (1 - this.played / ROUNDS);
  }

  protected play({ dt, hands }: Input): void {
    this.t += dt;
    if (this.state === "count") {
      const word = Math.floor(this.t / WORD_S);
      if (word !== this.said && word < 3) {
        this.said = word;
        this.sounds.push("tick");
      }
      if (word >= 3) this.go("read");
    } else if (this.state === "read") {
      const hand = leading(hands);
      const move = hand && moveOf(hand);
      if (!move) this.seen = undefined;
      else if (this.seen?.move === move) this.seen.for += dt;
      else this.seen = { move, for: 0 };
      if (this.seen && this.seen.for >= SURE_S) this.decide(this.seen.move);
      else if (this.t > READ_S) this.go("again");
    } else if (this.t > SHOW_S) {
      if (this.played >= ROUNDS) return this.end();
      if (this.state === "show") this.mine = this.choose();
      this.go("count");
    }
  }

  private go(state: TasKagitMakas["state"]): void {
    this.state = state;
    this.t = 0;
    this.said = -1;
    this.seen = undefined;
  }

  private decide(yours: Move): void {
    this.yours = yours;
    this.past.push(yours);
    this.played++;
    this.go("show");
    if (yours === this.mine) {
      this.score++;
      this.sounds.push("tok");
    } else if (BEATS[this.mine] === yours) {
      this.wins++;
      this.skill.hit(6);
      this.gain(3);
      this.sounds.push("star");
    } else {
      this.losses++;
      this.skill.miss(1.2);
      this.chain = 0;
      this.sounds.push("bad");
    }
  }

  private choose(): Move {
    const last = this.past.at(-1);
    if (last && this.random() < mix(0, 0.7, this.skill.level)) {
      // Aynı elden sonra en çok ne yaptınız?
      const after = this.past.slice(1).filter((_, i) => this.past[i] === last);
      const guess = MOVES.map((m) => ({ m, n: after.filter((x) => x === m).length })).sort((a, b) => b.n - a.n)[0]!;
      if (guess.n) return BEATS[guess.m];
    }
    return pick(this.random, MOVES);
  }

  draw(g: CanvasRenderingContext2D, { width }: Input): void {
    const { state, t: s } = this;
    const [x, y] = [width * 0.76, 0.63];
    const shake = state === "count" ? Math.abs(Math.sin((s / WORD_S) * Math.PI)) * 0.07 : 0;
    handAt(g, x, y - shake, 0.3, state === "show" ? SHAPE[this.mine] : "fist", VELMOR);
    write(g, state === "show" ? `Velmor: ${NAME[this.mine]}` : "Velmor", x, 0.79, 0.055, "#b9a4f5");
    if (state === "count") write(g, NAME[MOVES[Math.min(2, Math.floor(s / WORD_S))]!], width * 0.4, 0.32, 0.13, "#ffffff", 1.1 - 0.1 * Math.min(1, (s % WORD_S) * 8));
    else if (state === "read") write(g, t("Gösterin!"), width * 0.4, 0.32, 0.13, "#ffcf3f");
    else if (state === "again") write(g, t("Elinizi okuyamadım, yineleyelim"), width * 0.4, 0.32, 0.06, "#ffffff");
    else if (this.yours) {
      const won = BEATS[this.mine] === this.yours;
      write(g, this.yours === this.mine ? t("Berabere") : won ? t("Kazandınız!") : t("Velmor kazandı"), width * 0.4, 0.32, 0.11, won ? "#7deda0" : "#ffffff", Math.min(1, 0.7 + s * 2));
      write(g, t`Siz: ${NAME[this.yours]}`, width * 0.4, 0.45, 0.055, "#ffffff");
    }
    write(g, t`Siz ${this.wins} · Velmor ${this.losses}`, width / 2, 0.92, 0.055, "#ffffff");
  }
}

function moveOf(hand: Input["hands"][number]): Move | undefined {
  switch (signOf(hand)) {
    case "acik": case "uc": return "kagit";
    case "iki": return "makas";
    case "yumruk": case "basparmak": return "tas";
    default: return undefined;
  }
}
