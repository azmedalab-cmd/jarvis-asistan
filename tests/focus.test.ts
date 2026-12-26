import { afterEach, describe, expect, it, vi } from "vitest";
import { Camera, type CameraDeps } from "../src/camera/camera";
import { Focus, FOCUS_RULES, Nudge, type Focused, type FocusNews } from "../src/camera/focus";
import { DEFAULT_SETTINGS } from "../src/core/store";

/** Çizilmiş oturum: kişinin gerçekte ne yaptığı ve kameranın gördüğü (titreyen baş, kaçan ve yanlış görülen telefon). */
type Scene = { does: Focused; for: number; yaw?: number; pitch?: number; eyes?: number; uses?: number; phone?: number; face?: boolean };
function random(seed: number): () => number {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
}
function play(scenes: Scene[], seed = 7) {
  const rnd = random(seed);
  const shake = (n: number) => (rnd() + rnd() + rnd() - 1.5) * n;
  const focus = new Focus(0);
  const news: FocusNews[] = [];
  let now = 0;
  let looks = 0;
  const said: { does: Focused; state: Focused; into: number }[] = [];
  for (const s of scenes) {
    const from = now;
    for (; now - from < s.for * 1000; now += 500) {
      if (rnd() < (s.uses ?? 0)) focus.used(now);
      if (now % 2500 === 0) focus.face(s.does === "away" || s.face === false || rnd() < 0.05 ? null : { yaw: (s.yaw ?? 0) + shake(8), pitch: (s.pitch ?? 4) + shake(6), eyes: (s.eyes ?? 0.25) + shake(0.15) }, now);
      if (focus.wants(now)) {
        looks++;
        focus.things(rnd() < (s.phone ?? 0.03) ? [{ label: "cell phone", score: 0.45 + rnd() * 0.4 }] : [{ label: "person", score: 0.9 }], now);
      }
      const told = focus.update(now, s.does !== "away");
      if (told) news.push(told);
      said.push({ does: s.does, state: focus.now.state, into: now - from });
    }
  }
  return { news, looks, said, states: news.map((n) => n.state) };
}
const WORK: Scene = { does: "screen", for: 120, uses: 0.3 };
const PHONE: Scene = { does: "phone", for: 90, pitch: 28, eyes: 0.6, phone: 0.7 };
const BOOK: Scene = { does: "desk", for: 90, pitch: 30, eyes: 0.6 };
const VIDEO: Scene = { does: "screen", for: 120 };

describe("odak bilgisi", () => {
  it("çalışmayı, telefonu, defteri, videoyu ve kalkmayı ayırır", () => {
    expect(play([WORK, PHONE, WORK, BOOK, WORK, VIDEO, { does: "away", for: 60 }, WORK]).states.filter((s) => s !== "unknown")).toEqual(["screen", "phone", "screen", "desk", "screen", "away", "screen"]);
  });

  it("çalışırken telefon hiç aranmaz; video izlerken yarım dakikada bir aranır", () => {
    expect(play([WORK]).looks).toBeLessThanOrEqual(1);
    expect(play([WORK, VIDEO]).looks).toBeLessThanOrEqual(6);
  });

  it("deftere bakan telefona dalmış sayılmaz; görüntüde yanlış telefon görülse de", () => {
    for (let seed = 1; seed <= 40; seed++) expect(play([WORK, { ...BOOK, for: 300, phone: 0.05 }], seed).states).not.toContain("phone");
  });

  it("telefon masada dururken ekrana bakan telefona dalmış sayılmaz", () => {
    for (let seed = 1; seed <= 20; seed++) expect(play([WORK, { ...VIDEO, phone: 0.9 }], seed).states).not.toContain("phone");
  });

  it("saate ya da kapıya kısa bakış hâli değiştirmez", () => {
    expect(play([WORK, { does: "screen", for: 5, pitch: 30, eyes: 0.6 }, VIDEO, { does: "screen", for: 5, yaw: 60 }, VIDEO]).states).toEqual(["screen"]);
  });

  it("kamera yan ekrandaysa ekrana bakmayı kullanırken öğrenir", () => {
    const side = { yaw: 42, pitch: 8 };
    expect(play([{ ...VIDEO, ...side, for: 40 }]).states).toEqual([]);
    expect(play([{ ...WORK, ...side }, { ...VIDEO, ...side }]).states).toEqual(["screen"]);
  });

  it("yüz görünmüyorsa ve fare boşsa bilinmiyor der", () => {
    expect(play([WORK, { does: "unknown", for: 60, face: false }]).states).toEqual(["screen", "unknown"]);
  });

  it("yirmi farklı oturumda hâlin doğru söylendiği süre", () => {
    let [right, wrong, unsure] = [0, 0, 0];
    for (let seed = 1; seed <= 20; seed++)
      for (const s of play([WORK, PHONE, WORK, BOOK, VIDEO, PHONE], seed).said) {
        // Geçişin ilk 25 saniyesi sayılmaz: telefon ancak iki kez görülünce söylenir.
        if (s.into < 25_000) continue;
        if (s.state === s.does) right++;
        else if (s.state === "unknown") unsure++;
        else wrong++;
      }
    const all = right + wrong + unsure;
    expect(right / all).toBeGreaterThan(0.85);
    expect(wrong / all).toBeLessThan(0.05);
  });

  it("oyunda ve Atölye'de hemen bilinmiyora döner", () => {
    const focus = new Focus(0);
    focus.used(0);
    focus.update(0, true);
    expect(focus.update(3000, true)?.state).toBe("screen");
    expect(focus.update(3100, true, true)?.state).toBe("unknown");
  });
});

describe("telefon hatırlatması", () => {
  const phone = (since: number): FocusNews => ({ state: "phone", since });
  it("aynı dalışta bir kez, sonra gittikçe seyrek", () => {
    const n = new Nudge();
    const { phone: wait, every } = FOCUS_RULES;
    expect(n.due(phone(0), wait - 1)).toBe(false);
    expect(n.due(phone(0), wait)).toBe(true);
    expect(n.due(phone(0), wait + every * 5)).toBe(false);
    const second = wait + every;
    expect(n.due(phone(second - wait), second)).toBe(true);
    expect(n.due(phone(second + 1), second + every + 1)).toBe(false);
    expect(n.due(phone(second + 1), second + every * 2)).toBe(true);
  });
  it("defter, boş masa ve bilinmeyen hâl için hatırlatmaz; eşik ayarlanır", () => {
    for (const state of ["desk", "away", "unknown", "screen"] as const) expect(new Nudge().due({ state, since: 0 }, 1e9)).toBe(false);
    expect(new Nudge({ phone: 5000, every: 60_000 }).due(phone(0), 5000)).toBe(true);
  });
});

describe("kamerada odak", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("yalnızca dinleyen varken bakar, kamerayı açmaz, kamera kapanınca bilinmiyor der", async () => {
    vi.stubGlobal("navigator", {});
    vi.stubGlobal("addEventListener", () => {});
    vi.stubGlobal("window", {});
    let quiet = 0;
    const deps = { settings: () => DEFAULT_SETTINGS, modes: () => [], screen: () => undefined, hand: async () => quiet, speaking: () => false, question: () => undefined, away: () => {} } as unknown as CameraDeps;
    const camera = new Camera(deps);
    const inner = camera as unknown as { state: string; focus?: Focus; seats: Set<unknown>; use(s: object): Promise<void>; ask(e: object): Promise<void> };
    expect(inner.focus).toBeUndefined();
    const got: Focused[] = [];
    const off = camera.onFocus((n) => got.push(n.state));
    expect(inner.state).toBe("off");
    expect(inner.seats.size).toBe(1);
    inner.state = "on";
    const real = performance.now.bind(performance);
    let ahead = 0;
    vi.stubGlobal("performance", { now: () => real() + ahead });
    for (let i = 0; i < 6; i++, ahead += 1000) {
      await inner.ask({});
      await inner.use({ at: performance.now(), came: performance.now() });
    }
    expect(got).toEqual(["screen"]);
    camera.close();
    expect(got).toEqual(["screen", "unknown"]);
    off();
    expect(inner.focus).toBeUndefined();
    expect(inner.seats.size).toBe(0);
    quiet = 60_000;
  });
});
