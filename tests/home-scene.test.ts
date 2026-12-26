import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openModeTheme } from "../src/core/mode-color";
import type { AppState } from "../src/core/types";
import { covered, HomeScene, moodOf, whereIs, type HomeState } from "../src/home-scene";
import type { Platform } from "../src/platform";

/** Gözün yerine geçer: yalnızca kendisinden isteneni yazar. */
const eye = vi.hoisted(() => ({ said: [] as string[], make: () => ({}) as object }));
vi.mock("../src/sahne/velmor", () => ({ createVelmor: () => eye.make() }));

describe("ana ekranın canlı sahnesi", () => {
  it("gözün bulunduğu ekran sayfadan anlaşılır", () => {
    expect(whereIs({}, false)).toBeUndefined();
    expect(whereIs({ talk: "" }, false)).toBe("sohbet");
    // Bölüm sohbetin üstünde açılır; Ayarlar gözü hepsinden ödünç alır.
    for (const section of ["atolye", "spor", "oyun"]) {
      expect(whereIs({ talk: "", [section]: "open" }, false)).toBe(section);
      expect(whereIs({ [section]: "open" }, true)).toBe("ayarlar");
    }
  });

  it("kamera görüntüsünün arkasında çizilmez", () => {
    expect(covered({ picture: "on", atolye: "open" })).toBe(true);
    expect(covered({ picture: "on", oyun: "open" })).toBe(true);
    // Spor'da görüntü pencerenin yalnızca bir kısmındadır.
    expect(covered({ picture: "on", spor: "open" })).toBe(false);
    expect(covered({ picture: "on" })).toBe(false);
    expect(covered({ atolye: "open" })).toBe(false);
  });

  it("uyku ve mahcupluk işin önüne geçmez", () => {
    const all = { working: true, sorry: true, asleep: true };
    for (const phase of ["hearing", "thinking", "speaking"] as const) expect(moodOf(phase, all)).toBe(phase);
    expect(moodOf("waiting", all)).toBe("thinking");
    expect(moodOf("waiting", { ...all, working: false })).toBe("error");
    const sleepy = { working: false, sorry: false, asleep: true };
    expect([moodOf("waiting", sleepy), moodOf("off", sleepy), moodOf("lost", sleepy)]).toEqual(["asleep", "asleep", "lost"]);
    expect(moodOf("off", { ...sleepy, asleep: false })).toBe("off");
    // Onay beklerken göz düşünür gibi dönmez, kullanıcıya bakar.
    expect([moodOf("thinking", { ...sleepy, asking: true }), moodOf("speaking", { ...sleepy, asking: true })]).toEqual(["waiting", "speaking"]);
  });

  it("modun geçişi adından bilinir, tanınmayan mod genel geçişle gelir", () => {
    const theme = (name: string, color?: "blue") => {
      const routines = [{ id: "1", name, steps: [], ...(color && { color }) }] as unknown as AppState["routines"];
      return openModeTheme({ routines, lastMode: "1", active: { names: [name] } as AppState["active"] });
    };
    expect(["Oyun modu", "Filmabend", "Developer mode", "Yemek"].map((n) => theme(n)!.style)).toEqual(["burst", "dim", "grid", "flow"]);
    expect(theme("Oyun modu", "blue")).toMatchObject({ style: "burst", light: [38, 112, 255] });
    expect(theme("Ders modu")).toMatchObject({ lid: 0, pupil: 1, light: [128, 48, 255] });
    expect(theme("Ders modu")!.style).toBeUndefined();
    expect(openModeTheme({ routines: [], lastMode: "", active: null })).toBeNull();
  });
});

describe("ana sahnenin olay sırası", () => {
  class Part extends EventTarget {
    dataset: Record<string, string> = {};
    style = { setProperty() {} };
    parentElement: Part | null = null;
    [name: string]: unknown;
    constructor(readonly box = [0, 0, 0, 0]) {
      super();
      [this.offsetLeft, this.offsetTop, this.offsetWidth, this.offsetHeight] = box;
    }
    toggleAttribute(name: string, on: boolean) {
      if (on) this.dataset[name.slice(5)] ??= "";
      else delete this.dataset[name.slice(5)];
    }
    setAttribute() {}
    append() {}
    prepend() {}
    closest() {
      return null;
    }
  }
  let body: Part;
  let state: HomeState;

  beforeEach(() => {
    vi.useFakeTimers();
    eye.said = [];
    const say = (what: string, ms = 0) => (eye.said.push(what), new Promise<void>((done) => setTimeout(done, ms)));
    const quiet = Object.fromEntries(["be", "place", "sit", "hide", "wakeAt", "look", "lookAt", "lookAway", "blink", "feel", "start", "stop"].map((name) => [name, () => {}]));
    eye.make = () => ({
      ...quiet, mood: "waiting", pace: "full", calm: false, lost: false, textIn: 0,
      open: (score: string) => say(`açılış ${score}`), close: () => say("kapanış"), work: (task: string) => say(task), release: () => void say("bırak"),
      enter: (door: string) => say(`kapı ${door}`, 700), leave: () => say("dönüş", 700),
    });
    body = new Part();
    const orb = new Part([400, 100, 400, 230]);
    orb.parentElement = new Part();
    state = { phase: "waiting", level: 0, visible: true, able: true, working: false, theme: null };
    const stubs = {
      document: { body, createElement: () => new Part(), getElementById: () => orb, querySelector: () => null, hasFocus: () => true },
      localStorage: { getItem: () => "1", setItem() {} },
      addEventListener() {}, requestAnimationFrame: (f: () => void) => setTimeout(f, 16),
      HTMLElement: Part, MutationObserver: class { observe() {} }, ResizeObserver: class { observe() {} disconnect() {} },
    };
    for (const [name, x] of Object.entries(stubs)) vi.stubGlobal(name, x);
  });
  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);
  async function open() {
    const scene = new HomeScene(() => state, () => {});
    scene.update();
    await pass(10);
    eye.said = [];
    const set = (next: Partial<HomeState>) => (Object.assign(state, next), scene.update());
    return { scene, set };
  }

  it.each([["bulunamadıysa", false], ["bulunduysa", true]] as const)("aranan %s ve cevap bir soruysa gözde soru işareti kalır", async (_, found) => {
    const { scene, set } = await open();
    const { files } = scene.watched({ files: { find: () => new Promise((done) => setTimeout(done, 900, { total: Number(found) })) } } as unknown as Platform);
    set({ phase: "thinking" });
    void files!.find({} as never).then(() => set({ phase: "waiting", question: {} }));
    await pass(1200);
    expect(eye.said).toEqual(["search", "ask"]);
  });
  it("aramanın cevabı soru değilse iplik toplanır", async () => {
    const { scene, set } = await open();
    const { files } = scene.watched({ files: { find: () => new Promise((done) => setTimeout(done, 900, { total: 0 })) } } as unknown as Platform);
    set({ phase: "thinking" });
    void files!.find({} as never).then(() => set({ phase: "waiting" }));
    await pass(1200);
    expect(eye.said).toEqual(["search", "bırak"]);
  });
  it("pencere gizliyken geçen soru, geri gelince gözde durmaz", async () => {
    const { scene, set } = await open();
    set({ question: {} });
    set({ visible: false });
    set({ question: undefined });
    expect(eye.said).toEqual(["ask", "bırak"]);
    // Onay penceresininki de.
    set({ visible: true });
    await pass(10);
    eye.said = [];
    scene.ask({ x: 500, y: 600 }, () => {});
    set({ visible: false });
    scene.answered(true);
    expect(eye.said).toEqual(["ask", "bırak"]);
  });
  it("kapatılan pencere oyun sürerken açılırsa göz yine uyanır", async () => {
    const { scene, set } = await open();
    void scene.close();
    await pass(10);
    set({ visible: false });
    body.dataset.pace = "game";
    set({ visible: true });
    expect(eye.said).toEqual(["kapanış", "açılış short"]);
    expect("opening" in body.dataset).toBe(false);
  });
  it.each([100, 3000])("bölüm %i ms'de kurulursa ana ekranın yazıları o gelene kadar dönmez", async (ms) => {
    const { scene } = await open();
    const made = scene.through("spor", () => new Promise<object>((done) => setTimeout(() => ((body.dataset.spor = "open"), done({})), ms)));
    let bare = false;
    for (let t = 0; t < ms + 900; t += 20) {
      await pass(20);
      bare ||= !("pass" in body.dataset) && !("spor" in body.dataset);
    }
    await made;
    expect([bare, "pass" in body.dataset, body.dataset.arrive]).toEqual([false, false, "spor"]);
    expect(eye.said).toEqual(["kapı spor"]);
  });
});
