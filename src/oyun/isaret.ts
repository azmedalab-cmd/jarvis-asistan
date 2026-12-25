import type { Hand } from "./kit";

export type Sign = "acik" | "yumruk" | "isaret" | "iki" | "uc" | "rock" | "telefon" | "basparmak" | "tamam" | "sag";

/** Elin yaptığı işaret. Parmakların açık olup olmadığı kameradan hazır gelir; farede ve belirsiz elde boştur. */
export function signOf(hand: Hand): Sign | undefined {
  const { points: p, open } = hand;
  if (p.length < 21 || open.length < 5 || hand.lost) return undefined;
  const gap = (a: number, b: number) => Math.hypot(p[a]!.x - p[b]!.x, p[a]!.y - p[b]!.y);
  const size = gap(0, 9) || 1;
  const [index, middle, ring, pinky] = open.slice(1) as [boolean, boolean, boolean, boolean];
  const touch = gap(4, 8) / size;
  if (middle && ring && pinky && touch < 0.45) return "tamam";
  // Gösterirken başparmak kapalı orta parmağa yaslanabilir; sağ tıklamada orta parmak öne uzanır (`hands.ts`, `poseOf`).
  if (index && !ring && !pinky && gap(4, 12) / size < 0.4 && touch > 0.7 && gap(12, 0) / gap(10, 0) > 0.75) return "sag";
  if (index && middle && ring) return pinky ? "acik" : "uc";
  if (index && middle && !ring && !pinky) return "iki";
  if (index && !middle && !ring) return pinky ? "rock" : "isaret";
  if (index || middle || ring) return undefined;
  if (pinky) return gap(4, 17) / size > 1 ? "telefon" : undefined;
  const top = Math.min(...p.slice(5).map((q) => q.y), p[0]!.y);
  return (top - p[4]!.y) / size > 0.25 ? "basparmak" : "yumruk";
}
