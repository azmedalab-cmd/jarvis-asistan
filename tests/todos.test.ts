import { describe, expect, it } from "vitest";
import { agendaWish, briefing } from "../src/core/agenda";
import type { CalendarEvent } from "../src/core/ical";
import { runLocal } from "../src/core/local";
import { Store } from "../src/core/store";
import { newTalk } from "../src/core/talk";
import { fit, lateNews, tellTodos, todoWish, type TodoContext } from "../src/core/todos";
import type { ToolContext } from "../src/core/tools";
import type { Todo } from "../src/core/types";

/** 9 Aralık 2026 Çarşamba, 15.00 */
const NOW = new Date(2026, 11, 9, 15, 0);
const day = (n: number, h = 0, m = 0) => new Date(2026, 11, 9 + n, h, m).getTime();
const todo = (id: number, text: string, due?: number, more: Partial<Todo> = {}): Todo => ({ id, text, at: day(-5) + id, ...(due !== undefined && { due }), ...more });
const LIST = [todo(1, "Matematik ödevi", day(1)), todo(2, "Annemi aramak"), todo(3, "Kütüphane kitabı", day(-2)), todo(4, "Diş fırçası almak", undefined, { done: day(0, 9) })];
const wish = (text: string) => todoWish(text, NOW, LIST);

describe("yapılacak sözleri", () => {
  it.each([
    ["yapılacaklara süt almak ekle", { text: "Süt almak" }],
    ["Yapılacaklar listesine yarın fizik sunumu ekle", { text: "Fizik sunumu", due: day(1) }],
    ["yapılacaklarıma cumaya kadar kompozisyon yaz", { text: "Kompozisyon", due: day(2) }],
    ["matematik ödevini yapılacaklara ekle", { text: "Matematik ödevi" }],
    ["annemi aramayı yapılacaklara ekler misin", { text: "Annemi aramak" }],
    ["yapılacak: Işık Hanım'a yaz", { text: "Işık Hanım'a yaz" }],
    ["yapılacaklara yarın saat 17.30'da dişçi ekle", { text: "Dişçi", due: day(1, 17, 30), timed: true }],
    ["görevlerime 3 gün sonra kargo ekle", { text: "Kargo", due: day(3) }],
  ])("ekleme: %s", (text, want) => expect(wish(text)).toEqual({ ask: "add", ...want }));

  it.each([
    ["yapılacaklarım neler", { ask: "list" }],
    ["yapılacaklar listesi", { ask: "list" }],
    ["yapılacaklar listemi göster", { ask: "list" }],
    ["bugün ne yapmam lazım", { ask: "list", from: day(0), to: day(1), name: "bugün" }],
    ["yarın yapılacaklar neler", { ask: "list", from: day(1), to: day(2), name: "yarın" }],
    ["gecikenler neler", { ask: "late" }],
    ["geciken işlerim var mı", { ask: "late" }],
    ["günümü planla", { ask: "plan", day: day(0) }],
    ["yarınımı planlar mısın", { ask: "plan", day: day(1) }],
    ["bugün için bir plan yap", { ask: "plan", day: day(0) }],
    ["günün planı", { ask: "plan", day: day(0) }],
    ["yapılacakları temizle", { ask: "clear" }],
    ["yapılacaklara ekle", { ask: "how" }],
  ])("%s", (text, want) => expect(wish(text)).toEqual(want));

  it.each([
    ["matematik ödevini bitirdim", "done", [1]],
    ["ödevi yaptım", "done", [1]],
    ["annemi aradım", null, []],
    ["2 numarayı bitirdim", "done", [1]],
    ["diş fırçası bitmedi", "undone", [4]],
    ["yapılacaklardan kütüphane kitabını sil", "drop", [3]],
    ["kitabı yarına ertele", "later", [3]],
    ["matematik ödevini cumaya ertele", "later", [1]],
  ])("%s → %s", (text, ask, ids) => {
    const w = wish(text);
    expect(w?.ask ?? null).toBe(ask);
    if (w && "which" in w) expect(w.which.map((x) => x.id)).toEqual(ids);
  });

  it.each([
    "kahvaltımı yaptım", "oyunu bitirdim", "toplantıyı yarına ertele", "bugün hava nasıl", "10 dakika ertele", "plan nedir", "bugün planım var mı", "görev yöneticisini aç", "tren gecikti mi",
    "bana bir antrenman planı yap", "yarın 9'da dişçiyi hatırlat", "listeyi temizle", "modu bitir", "yapılacak en iyi pizza",
  ])("yapılacak sözü değil: %s", (text) => expect(wish(text)).toBeNull());
});

function setup(todos: Todo[] = LIST, events: Partial<CalendarEvent>[] = [], yes = true) {
  const store = new Store("web", { getItem: () => null, setItem: () => {} });
  store.state.todos = structuredClone(todos);
  const ctx: TodoContext = { store, confirm: async () => yes, events: async () => events as CalendarEvent[] };
  return { store, ctx, say: (t: string, now = NOW) => tellTodos(todoWish(t, now, store.state.todos)!, ctx, now, (s) => s) };
}

describe("yapılacaklar", () => {
  it("ekler, saati olanı saatinde hatırlatır, bitince hatırlatma da gider", async () => {
    const p = setup([]);
    expect(await p.say("yapılacaklara yarın saat 17.30'da dişçi ekle")).toBe("Yapılacaklara ekledim: Dişçi (yarın 17:30). Saatinde hatırlatırım");
    expect(p.store.state.timers).toEqual([{ label: "Dişçi", at: day(1, 17, 30), remind: true }]);
    expect(await p.say("dişçiyi hallettim")).toBe("“Dişçi” tamam. Listede başka iş kalmadı");
    expect(p.store.state.timers).toEqual([]);
  });

  it("aynı iş iki kez girmez", async () => {
    const p = setup([]);
    await p.say("yapılacaklara süt almak ekle");
    expect(await p.say("yapılacaklara yarın süt almak ekle")).toContain("zaten vardı");
    expect(p.store.state.todos).toHaveLength(1);
    expect(p.store.state.todos[0]!.due).toBe(day(1));
  });

  it("listeler: geciken önce, günsüz en sonda", async () => {
    expect(await setup().say("yapılacaklarım neler")).toBe("Listenizde 3 iş var:\n1. Kütüphane kitabı (2 gün gecikti)\n2. Matematik ödevi (yarın)\n3. Annemi aramak");
    expect(await setup().say("gecikenler neler")).toBe("Bir işiniz gecikti:\n1. Kütüphane kitabı (2 gün gecikti)");
  });

  it("birden çok iş uyarsa sorar, hiçbirini bitirmez", async () => {
    const p = setup([todo(1, "Tarih ödevi"), todo(2, "Fizik ödevi")]);
    expect(await p.say("ödevi bitirdim")).toContain("Hangisini bitirdiniz?");
    expect(p.store.state.todos.some((x) => x.done)).toBe(false);
  });

  it("hepsini silmeden sorar", async () => {
    const p = setup(LIST, [], false);
    expect(await p.say("yapılacakları temizle")).toBe("Tamam, silmedim");
    expect(p.store.state.todos).toHaveLength(4);
  });
});

describe("günün planı", () => {
  it("takvimi, hatırlatmayı ve işleri saat sırasına koyar", async () => {
    const p = setup(LIST, [{ start: day(0, 16), end: day(0, 17), title: "Dişçi", place: "", allDay: false }]);
    p.store.setTimers([{ label: "annemi aramak", at: day(0, 19), remind: true }]);
    const plan = await p.say("günümü planla");
    expect(plan.split("\n").slice(0, -1)).toEqual(["Bugün için plan:", "16:00 Dişçi (takvim)", "17:30 Kütüphane kitabı (önerim, 2 gün gecikti)", "19:00 Annemi aramak (hatırlatma)"]);
  });
  it("yapacak bir şey yoksa söyler", async () => expect(await setup([]).say("günümü planla")).toContain("planlanacak bir iş yok"));
  it("akşam geç saatte iş dayatmaz", async () => {
    const late = new Date(2026, 11, 9, 22, 0);
    expect(await setup([todo(1, "Süt almak")]).say("günümü planla", late)).toContain("Bugüne saat kalmadı");
  });
  it("öneriler dolu saatlere ve birbirine girmez", () => {
    const at = fit([todo(1, "a"), todo(2, "b"), todo(3, "c")], [{ from: day(0, 10), to: day(0, 11) }], day(0, 9, 10), day(0, 21)).map((x) => new Date(x.at).getHours() + new Date(x.at).getMinutes() / 60);
    expect(at).toEqual([11.5, 13, 14.5]);
  });
});

describe("gecikenler kendiliğinden", () => {
  it("günde bir kez, dokuzdan sonra söylenir", () => {
    const { store } = setup();
    expect(lateNews(store, new Date(2026, 11, 9, 8, 0))).toBe("");
    expect(lateNews(store, NOW)).toContain("Kütüphane kitabı");
    expect(lateNews(store, NOW)).toBe("");
    expect(lateNews(store, new Date(2026, 11, 10, 10, 0))).toContain("Kütüphane kitabı");
  });
  it("sabah özetinde de yer alır", async () => {
    const { store } = setup();
    expect(await briefing({ store, get: async () => ({}) as never }, NOW, "")).toContain("Geciken bir iş var: Kütüphane kitabı.");
  });
});

it("telefonda da çalışır ve takvimden önce gelir", async () => {
  const { store } = setup([]);
  const tools = { store, act: async () => ({ ok: true, message: "" }), confirm: async () => true, sleep: async () => {}, get: async () => ({}) } as unknown as ToolContext;
  const ctx = { tools, apps: [], talk: newTalk() } as unknown as Parameters<typeof runLocal>[1];
  expect(agendaWish("yapılacaklara yarın toplantı notları ekle", NOW)).toEqual({ ask: "write" });
  expect(await runLocal("yapılacaklara yarın toplantı notları ekle", ctx)).toContain("ekledim: Toplantı notları (yarın)");
  expect(await runLocal("yapılacaklarım neler", ctx)).toContain("1. Toplantı notları (yarın)");
});
