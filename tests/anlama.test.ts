import { appendFileSync } from "node:fs";
import { describe, it, vi } from "vitest";

vi.hoisted(() => {
  (globalThis as { window?: unknown }).window ??= globalThis;
});

import { ANA } from "./anlama/ana-liste";
import { dene } from "./anlama/duzen";
import { SINAMA } from "./anlama/sinama-liste";

describe("ölçüm", () => {
  it("ana liste", () => say(ANA, true), 120_000);
  it("ayrı liste", () => say(SINAMA, process.env.SINAMA === "1"), 120_000);
});

async function say(list: typeof ANA, details: boolean) {
  let all = 0, good = 0, wrong = 0;
  const lines: string[] = [];
  for (const [kind, sozler] of Object.entries(list)) {
    let ok = 0;
    for (const s of sozler) {
      const r = await dene(s);
      if (r.ok) ok++;
      else {
        if (r.why !== "anlamadı") wrong++;
        if (details) lines.push(`   ✗ [${r.why}] ${s.say.join(" → ")}  ⇒  ${r.reply.slice(0, 150)}${r.acts ? `  {${r.acts}}` : ""}`);
      }
    }
    lines.push(`${kind}: ${ok}/${sozler.length}`);
    all += sozler.length;
    good += ok;
  }
  if (process.env.OLCUM) appendFileSync(process.env.OLCUM, `${lines.join("\n")}\nTOPLAM ${good}/${all} (%${Math.round((good / all) * 100)}), yanlış cevap ya da iş: ${wrong}\n\n`);
}
