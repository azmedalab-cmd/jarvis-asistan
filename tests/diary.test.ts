import { describe, expect, it, vi } from "vitest";
import { ActivityWatch, type ActivityNews } from "../electron/activity";
import type { Agent } from "../electron/windows";
import { agenda } from "../src/core/agenda";
import { Brain } from "../src/core/brain";
import { appName, dayKey, deedText, diaryWish, tellDiary } from "../src/core/diary";
import { desktopWish } from "../src/core/desktop";
import { Store } from "../src/core/store";
import { runTool, type ToolContext } from "../src/core/tools";

const NOW = new Date();
const newStore = () => new Store("desktop", { getItem: () => null, setItem: () => {} });
const ask = (text: string, store: Store) => tellDiary(diaryWish(text, NOW)!, store, (s) => `${s}.`);

describe("günlük sözleri", () => {
  it.each([
    ["bugün neler yaptın", "deeds"], ["dün ne yaptın", "deeds"], ["bilgisayarda neler değiştirdin", "deeds"], ["işlem günlüğünü göster", "deeds"], ["az önce ne yaptın", "last"],
    ["kullanım süresini tut", "count"], ["ekran süresini kapat", "count"], ["kullanım sürelerini sil", "forget"],
    ["bugün en çok ne kullandım", "usage"], ["bugün bilgisayarda ne kadar kaldım", "usage"], ["bu hafta en çok hangi uygulamayı kullandım", "usage"], ["Chrome'da ne kadar vakit geçirdim", "usage"], ["ekran sürem ne kadar", "usage"],
  ])("%s", (text, want) => expect(diaryWish(text, NOW)?.ask).toBe(want));
  it.each(["dün ne yaptım", "ne yapıyorsun", "bugün hava nasıl", "ekranı kapat", "ne kadar kaldı", "bugün neler var", "günlüğüme yaz"])("günlük sözü değil: %s", (text) => expect(diaryWish(text, NOW)).toBeNull());
});

it("yapılanlar saatiyle söylenir; kayıt yoksa soru sohbete kalır", () => {
  const store = newStore();
  expect(ask("bugün neler yaptın", store)).toBeNull();
  store.deed("Chrome açıldı.");
  store.deed("Chrome açıldı.");
  store.deed(deedText("İndirilenler toplandı, 9 dosya yerini buldu. “Geri al” derseniz eski hâline döner, efendim."));
  expect(store.state.deeds.map((x) => x.text)).toEqual(["Chrome açıldı.", "İndirilenler toplandı, 9 dosya yerini buldu."]);
  expect(ask("bugün neler yaptın", store)).toMatch(/^Bugün 2 iş yaptım:\n\d\d:\d\d Chrome açıldı\.\n/);
});

describe("kullanım süresi", () => {
  it("kapalıyken nasıl açılacağını söyler, açılınca sayar, silinince unutur", () => {
    const store = newStore();
    expect(store.state.settings.appTime).toBe(false);
    expect(ask("bugün en çok ne kullandım", store)).toContain("Kullanım süresini tut");
    ask("kullanım süresini tut", store);
    store.addUsage({ Chrome: 40 * 60_000, Word: 90 * 60_000, Edge: 1000 }, NOW);
    store.addUsage({ Chrome: 5 * 60_000 }, NOW);
    expect(ask("bugün en çok ne kullandım", store)).toBe("Bugün toplam 2 saat 15 dakika. En çok:\n1. Word: 1 saat 30 dakika\n2. Chrome: 45 dakika");
    expect(ask("Chrome'da ne kadar vakit geçirdim", store)).toBe("Chrome: bugün 45 dakika.");
    ask("kullanım sürelerini sil", store);
    expect(store.state.usage).toEqual({});
  });
  it("yedeğe girmez", () => {
    const store = newStore();
    store.addUsage({ Chrome: 1e6 }, NOW);
    store.deed("Gizli iş");
    expect(store.exportJson()).not.toMatch(/Chrome|Gizli iş/);
    expect(Object.keys(store.state.usage)).toEqual([dayKey(NOW)]);
  });
  it("program adları okunur", () => expect(["msedge.exe", "C:\\x\\WINWORD.EXE", "chrome.exe", "epic-games.exe"].map(appName)).toEqual(["Edge", "Word", "Chrome", "Epic Games"]));

  it("başında kimse yokken ve istenmeden saymaz", async () => {
    vi.useFakeTimers();
    let idle = 0;
    const news: ActivityNews[] = [];
    const agent = { call: async ({ cmd }: { cmd: string }) => (cmd === "games" ? [] : { pid: 1, path: "C:\\x\\chrome.exe", title: "özel başlık", full: false, exclusive: false }) } as unknown as Agent;
    const watch = new ActivityWatch(agent, (n) => news.push(n), async () => null, () => idle);
    const total = () => news.reduce((a, n) => a + (n.used?.["chrome.exe"] ?? 0), 0);
    watch.set(true, false);
    await vi.advanceTimersByTimeAsync(180_000);
    expect(total()).toBe(0);
    watch.set(false);
    watch.set(true, true);
    await vi.advanceTimersByTimeAsync(180_000);
    const counted = total();
    expect(counted).toBeGreaterThan(110_000);
    idle = 500;
    await vi.advanceTimersByTimeAsync(60_000);
    const after = total();
    await vi.advanceTimersByTimeAsync(300_000);
    expect(total()).toBe(after);
    expect(JSON.stringify(news)).not.toContain("özel başlık");
    watch.set(false);
    vi.useRealTimers();
  });
});

describe("gizli cevaplar Claude'a gitmez", () => {
  it("pano ve dosya cevabı işaretlenir", async () => {
    const store = newStore();
    const ctx = { store, desk: {}, confirm: async () => true, clipboard: { read: async () => ({ kind: "text", text: "çok özel yazı" }), clear: async () => {} } } as unknown as ToolContext;
    await desktopWish("küreyi göster", ctx, (s) => s);
    expect(ctx.desk?.secret).toBeUndefined();
    expect(await desktopWish("kopyaladığımı oku", ctx, (s) => s)).toContain("çok özel yazı");
    expect(ctx.desk?.secret).toBe(true);
  });

  it("takvim cevabı da işaretlenir; boş takvim işaretlenmez", async () => {
    const event = { title: "Doktor", place: "", start: NOW.getTime() + 60_000, end: NOW.getTime() + 120_000, allDay: false };
    for (const [list, secret] of [[[event], true], [[], undefined]] as const) {
      const ctx = { store: newStore(), get: async () => "", desk: {} as { secret?: boolean }, events: async () => [...list] };
      await agenda({ ask: "next" }, ctx as never, NOW, (s) => s);
      expect(ctx.desk.secret).toBe(secret);
    }
  });

  it("işaretli cevabın içeriği istekte yoktur", async () => {
    const store = newStore();
    store.log("user", "kopyaladığımı oku");
    store.log("assistant", "çok özel yazı", true);
    store.log("assistant", "Saat on.");
    const sent: string[] = [];
    const brain = new Brain({ store, tools: { store } as unknown as ToolContext, stream: async (p) => (sent.push(JSON.stringify(p)), Promise.reject(new Error("dur"))), appNames: () => [] });
    await brain.ask("merhaba", () => {}, new AbortController().signal).catch(() => {});
    expect(sent.join()).toContain("Saat on.");
    expect(sent.join()).not.toContain("çok özel yazı");
  });
});

describe("Claude'un bilgisayar aracı", () => {
  const run = (name: string, request: string, ctx: ToolContext) => runTool(name, { request }, ctx);
  it("dosya adını modele vermez, kullanıcıya söyler", async () => {
    const said: string[] = [];
    const file = { id: "d1", name: "Çok özel mektup.docx", kind: "text", place: "documents", inside: "", size: 5000, changed: Date.now(), made: Date.now() };
    const files = { find: async () => ({ files: [file], total: 1 }), open: async () => "opened", reveal: async () => true };
    const ctx = { store: newStore(), desk: {}, confirm: async () => true, say: (t: string) => said.push(t), files } as unknown as ToolContext;
    const r = await run("manage_pc", "mektup dosyası nerede", ctx);
    expect(r.text).toContain("Sonuç kullanıcıya gösterildi");
    expect(JSON.stringify(r)).not.toContain("özel mektup");
    expect(said.join()).toContain("Çok özel mektup.docx");
  });
  it("yapılacaklar listesini yönetir, anlamadığını söyler", async () => {
    const store = newStore();
    const ctx = { store, desk: {}, confirm: async () => true } as unknown as ToolContext;
    expect(JSON.stringify(await run("manage_todos", "yapılacaklara süt almak ekle", ctx))).toContain("Süt almak");
    expect(store.state.todos).toHaveLength(1);
    expect(JSON.stringify(await run("manage_todos", "formatla", ctx))).toContain("anlaşılmadı");
    expect(JSON.stringify(await run("manage_pc", "C sürücüsünü biçimlendir", ctx))).toContain("anlaşılmadı");
  });
});
