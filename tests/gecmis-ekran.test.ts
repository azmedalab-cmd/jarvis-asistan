import { describe, expect, it, vi } from "vitest";
import { pastOf } from "../src/core/past";
import { Store } from "../src/core/store";

/** Tarayıcı olmadan yeten kadar DOM: ekranın düğmelerine gerçekten basılır. */
class El {
  kids: (El | string)[] = [];
  constructor(public tag: string, public props: Record<string, any>, kids: (El | string)[]) {
    this.append(...kids);
  }
  value = "";
  append(...kids: (El | string)[]) {
    this.kids.push(...kids);
  }
  replaceChildren(...kids: (El | string)[]) {
    this.kids = kids;
  }
  get text(): string {
    return this.kids.map((k) => (typeof k === "string" ? k : k.text)).join("|");
  }
  all(test: (e: El) => boolean): El[] {
    return this.kids.flatMap((k) => (typeof k === "string" ? [] : [...(test(k) ? [k] : []), ...k.all(test)]));
  }
}
vi.mock("../src/dom", () => ({ h: (tag: string, props = {}, ...kids: unknown[]) => new El(tag, props, kids.filter(Boolean) as El[]) }));
const { pastSettings } = await import("../src/past-settings");

const MIN = 60_000;
const DAY = 1440 * MIN;
function setup(answer = true) {
  const data = new Map<string, string>();
  const mine = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
  const store = new Store("desktop", mine);
  const past = pastOf(store, mine);
  const asked: string[] = [];
  let drawn = 0;
  const say = (ago: number, user: string, reply: string) => {
    const at = Date.now() - ago;
    store.state.log.push({ who: "user", text: user, at: new Date(at).toISOString() }, { who: "assistant", text: reply, at: new Date(at + 1000).toISOString() });
    store.save();
  };
  const fresh = () => {
    store.state.log = [];
    store.save();
  };
  const screen = () => new El("div", {}, pastSettings(store, async (q) => (asked.push(q), answer), () => drawn++) as unknown as El[]);
  return { store, past, asked, say, fresh, screen, data, drawn: () => drawn };
}
const rows = (page: El) => page.all((e) => e.tag === "details");
const button = (page: El, text: string) => page.all((e) => e.tag === "button" && e.text === text)[0]!;

describe("Ayarlar, Geçmiş", () => {
  const two = (answer?: boolean) => {
    const x = setup(answer);
    x.say(10 * MIN, "Satranç turnuvasına hazırlanıyorum", "Kolay gelsin.");
    x.fresh();
    x.say(8 * MIN, "Akşam yemeği için tarif arıyorum", "Mercimek çorbası olabilir.");
    return x;
  };
  it("“Yeni sohbet” ile ayrılan yakın iki konuşma ayrı satırdadır; silinince yalnızca seçilen gider", async () => {
    const x = two();
    const page = x.screen();
    expect(rows(page)).toHaveLength(2);
    expect(rows(page)[0]!.text).toMatch(/^[\d:]+\|Akşam yemeği/);
    await button(rows(page)[0]!, "Bu konuşmayı sil").props.onclick();
    expect(x.asked).toHaveLength(1);
    expect(x.asked[0]).toContain("Akşam yemeği");
    expect(x.past.lines.map((l) => l.text)).toEqual(["Satranç turnuvasına hazırlanıyorum", "Kolay gelsin."]);
    expect(rows(page).map((r) => r.text).join()).toMatch(/Satranç/);
    expect(rows(page)).toHaveLength(1);
    expect([...x.data.values()].join()).not.toMatch(/tarif|Mercimek/);
  });
  it("vazgeçilince hiçbir şey silinmez", async () => {
    const x = two(false);
    const page = x.screen();
    await button(rows(page)[0]!, "Bu konuşmayı sil").props.onclick();
    await button(page, "Hepsini sil").props.onclick();
    expect(x.asked).toHaveLength(2);
    expect(x.past.lines).toHaveLength(4);
  });
  it("saklama süresi eski sözleri silecekse önce sorar; vazgeçilince seçim geri döner", async () => {
    for (const answer of [false, true]) {
      const x = setup(answer);
      x.say(40 * DAY, "Gitar kursuma başladım", "Hayırlı olsun.");
      x.say(3 * DAY, "Yeni kitabımı okuyorum", "İyi okumalar.");
      const keep = x.screen().all((e) => e.tag === "select")[0]!;
      keep.value = "90";
      await keep.props.onchange();
      expect([x.asked.length, x.past.days, x.past.lines.length]).toEqual([0, 90, 4]);
      keep.value = "30";
      await keep.props.onchange();
      expect(x.asked[0]).toContain("2 söz");
      expect([x.past.days, x.past.lines.length]).toEqual(answer ? [30, 2] : [90, 4]);
      expect(keep.value).toBe(answer ? "30" : "90");
    }
  });
});
