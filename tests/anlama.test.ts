import { appendFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  (globalThis as { window?: unknown }).window ??= globalThis;
});

import { ANA } from "./anlama/ana-liste";
import { dene } from "./anlama/duzen";
import { SINAMA } from "./anlama/sinama-liste";
import { TARAFSIZ } from "./anlama/tarafsiz-liste";

/** Jarvis'in anladığı sözler: biri bozulursa hangisinin bozulduğu ve ne cevap verildiği görünür. */
describe("anlama", () => {
  for (const [name, list] of [["ana liste", ANA], ["ayrı liste", SINAMA], ["tarafsız liste", TARAFSIZ]] as const) {
    it(name, async () => expect(await missed(list)).toEqual([]), 120_000);
  }
});

/** Anlaşılmayan sözler. `OLCUM=<dosya>` verilirse sayılar o dosyaya da yazılır. */
async function missed(list: typeof ANA): Promise<string[]> {
  const lines: string[] = [];
  const count: string[] = [];
  for (const [kind, sozler] of Object.entries(list)) {
    const before = lines.length;
    for (const s of sozler) {
      const r = await dene(s);
      if (!r.ok) lines.push(`[${r.why}] ${s.say.join(" → ")}  ⇒  ${r.reply.slice(0, 150)}${r.acts ? `  {${r.acts}}` : ""}`);
    }
    count.push(`${kind}: ${sozler.length - (lines.length - before)}/${sozler.length}`);
  }
  if (process.env.OLCUM) appendFileSync(process.env.OLCUM, `${[...lines, ...count].join("\n")}\n\n`);
  return lines;
}
