import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GameRecord } from "../src/core/types";
import { Oyun } from "../src/oyun/oyun";

/** Sonuç ekranının kullandığı kadar belge: kamera, ses ve çizim yok */
class Node {
  className = "";
  children: (Node | string)[] = [];
  constructor(readonly tag: string) {}
  append(...more: (Node | string)[]): void {
    this.children.push(...more);
  }
  prepend(...more: (Node | string)[]): void {
    this.children.unshift(...more);
  }
  before(): void {}
  replaceWith(): void {}
  replaceChildren(...all: (Node | string)[]): void {
    this.children = all;
  }
  addEventListener(): void {}
  setAttribute(): void {}
  get text(): string {
    return this.children.map((x) => (typeof x === "string" ? x : x.text)).join("");
  }
}

beforeEach(() => vi.stubGlobal("document", { createElement: (tag: string) => new Node(tag), createComment: () => new Node("#"), getElementById: () => new Node("div") }));
afterEach(() => vi.unstubAllGlobals());

/** Oyunu `score` puanla bitirir; ekrandaki yazılar ve yazılan rekor döner. */
function finish(score: number, before?: GameRecord, bestChain = 0) {
  const records: Record<string, GameRecord> = before ? { balon: before } : {};
  const panel = new Node("div");
  const phases: string[] = [];
  const screen = {
    game: { id: "balon" }, round: { score, bestChain, skill: { level: 0.2 } }, panel,
    deps: { records: () => records, setRecord: (id: string, r: GameRecord) => void (records[id] = r) },
    go: (phase: string) => phases.push(phase), want: async () => {}, sounds: { play: () => {} },
  };
  (Oyun.prototype as unknown as { finish(this: unknown): void }).finish.call(screen);
  const [, title, total, line, row] = panel.children as Node[];
  return { phases, title: title?.text, total: total?.text, line: line?.text, buttons: row?.children.map((x) => (x as Node).text), record: records.balon };
}

describe("oyunun sonucu", () => {
  const buttons = ["Yeniden oyna", "Oyunlar"];
  it("ilk oyun 0 puanla bitse de sonuç ve düğmeler gelir, rekor satırı yazılmaz", () => {
    expect(finish(0)).toEqual({ phases: ["end"], title: "Süre bitti", total: "0", line: "", buttons, record: { best: 0, level: 0.2, plays: 1 } });
  });
  it("eski rekor 0 ise de rekor satırı yazılmaz", () => {
    expect(finish(0, { best: 0, level: 0.1, plays: 2 })).toMatchObject({ title: "Süre bitti", line: "", buttons, record: { best: 0, plays: 3 } });
    expect(finish(0, undefined, 4).line).toBe("Art arda en çok 4.");
  });
  it("rekor varken yazılanlar değişmez", () => {
    const before = { best: 12, level: 0.3, plays: 5 };
    expect(finish(7, before)).toMatchObject({ title: "Süre bitti", line: "Rekorunuz 12.", buttons, record: { best: 12 } });
    expect(finish(20, before, 5)).toMatchObject({ title: "Yeni rekor!", line: "Eskisi 12 idi. Art arda en çok 5.", record: { best: 20 } });
    expect(finish(3)).toMatchObject({ title: "İlk rekorunuz!", line: "", record: { best: 3 } });
  });
});
