import { describe, expect, it } from "vitest";
import { Brain, type StreamFn } from "../src/core/brain";
import { ClaudeError, MODEL, type Params } from "../src/core/claude";
import { Store } from "../src/core/store";
import type { DeviceAction } from "../src/core/types";

type Turn = { content: any[]; stop_reason: string; text?: string } | Error;
const text = (t: string, stop = "end_turn"): Turn => ({ content: [{ type: "text", text: t }], stop_reason: stop, text: t });
const call = (name: string, input: unknown, id = "t1") => ({ type: "tool_use", id, name, input });

function setup(turns: Turn[], kind: "desktop" | "web" = "desktop", confirm = true) {
  const m = new Map<string, string>();
  const store = new Store(kind, { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) });
  const sent: Params[] = [];
  const acted: DeviceAction[] = [];
  const stream: StreamFn = async (params, onText) => {
    sent.push(structuredClone(params));
    const turn = turns.shift();
    if (!turn) throw new Error("beklenmeyen istek");
    if (turn instanceof Error) throw turn;
    if (turn.text) onText(turn.text);
    return { content: turn.content, stop_reason: turn.stop_reason, usage: { input_tokens: 10, output_tokens: 5 } } as any;
  };
  const clock = { now: new Date("2026-12-23T20:00:00") };
  const brain = new Brain({
    store,
    stream,
    appNames: () => ["Steam", "Discord"],
    now: () => clock.now,
    tools: {
      store,
      act: async (a) => (acted.push(a), { ok: true, message: "tamam" }),
      confirm: async () => confirm,
      say: () => {},
      get: async () => "",
      sleep: async () => {},
    },
  });
  const ask = (q: string) => brain.ask(q, () => {}, new AbortController().signal);
  return { store, brain, sent, acted, ask, clock };
}

/** Sonraki istek, öncekinin mesajlarını aynen içermeli; yoksa Opus 5.6 isteği reddeder. */
const isPrefix = (a: Params, b: Params) => {
  expect(b.messages.slice(0, a.messages.length)).toEqual(a.messages);
  expect(b.system).toEqual(a.system);
  expect(b.tools).toEqual(a.tools);
};

describe("beyin", () => {
  it("Opus 5.6'ya doğru istek gönderir", async () => {
    const t = setup([text("Merhaba efendim.")]);
    expect(await t.ask("merhaba")).toEqual({ text: "Merhaba efendim.", sources: [] });
    const p = t.sent[0]!;
    expect(p.model).toBe(MODEL);
    expect(MODEL).toBe("claude-opus-5-6");
    expect(p).not.toHaveProperty("temperature");
    expect(p).not.toHaveProperty("tool_choice");
    expect(p.system).toContain("Türkçe");
    expect(p.system).toContain("Steam, Discord");
    expect(p.messages.map((m) => m.role)).toEqual(["user", "system"]);
  });

  it("aracı çalıştırıp sonucu geri verir ve geçmişi yalnızca sona ekler", async () => {
    const thinking = { type: "thinking", thinking: "", signature: "imza" };
    const t = setup([{ content: [thinking, call("open_app", { name: "Steam" })], stop_reason: "tool_use" }, text("Steam açık."), text("Rica ederim.")]);
    await t.ask("steam'i aç");
    await t.ask("sağ ol");
    expect(t.acted).toEqual([{ type: "open_app", name: "Steam" }]);
    isPrefix(t.sent[0]!, t.sent[1]!);
    isPrefix(t.sent[1]!, t.sent[2]!);
    expect(t.sent[1]!.messages[2]!.content).toEqual([thinking, call("open_app", { name: "Steam" })]);
    expect(t.sent[1]!.messages[3]).toEqual({ role: "user", content: [{ type: "tool_result", tool_use_id: "t1", content: "tamam", is_error: false }] });
  });

  it("sesle ayar, komut ve hafıza değiştirir; değişikliği sonraki turda bildirir", async () => {
    const t = setup([
      {
        content: [
          call("update_settings", { assistantName: "Friday", lang: "de" }, "a"),
          call("save_routine", { name: "Film modu", steps: [{ action: "volume", value: "80" }] }, "b"),
          call("remember", { text: "Bilim kurgu sever" }, "c"),
        ],
        stop_reason: "tool_use",
      },
      text("Tamam."),
      text("Ja."),
    ]);
    await t.ask("adın Friday olsun");
    expect(t.store.state.settings).toMatchObject({ assistantName: "Friday", lang: "de", honorific: "Sir" });
    expect(t.store.state.routines.map((r) => r.name)).toContain("Film modu");
    expect(t.store.state.memory[0]!.text).toBe("Bilim kurgu sever");
    await t.ask("test");
    isPrefix(t.sent[1]!, t.sent[2]!);
    const note = t.sent[2]!.messages.at(-1)!;
    expect(note.role).toBe("system");
    expect(note.content).toContain("Adın: Friday");
    expect(note.content).toContain("Film modu");
  });

  it("hatalı araç girdisini çalıştırmaz", async () => {
    const t = setup([
      { content: [call("open_app", { name: 5 }, "a"), call("format_disk", {}, "b"), call("system_power", { value: "explode" }, "c")], stop_reason: "tool_use" },
      text("Olmadı."),
    ]);
    await t.ask("x");
    expect(t.acted).toEqual([]);
    const results = t.sent[1]!.messages.at(-1)!.content as any[];
    expect(results.map((r) => r.is_error)).toEqual([true, true, true]);
  });

  it("onaysız bilgisayarı kapatmaz", async () => {
    const turns = (): Turn[] => [{ content: [call("system_power", { value: "shutdown" })], stop_reason: "tool_use" }, text("Peki.")];
    const no = setup(turns(), "desktop", false);
    await no.ask("bilgisayarı kapat");
    expect(no.acted).toEqual([]);
    const yes = setup(turns(), "desktop", true);
    await yes.ask("bilgisayarı kapat");
    expect(yes.acted).toEqual([{ type: "system", value: "shutdown" }]);
  });

  it("telefonda masaüstü araçları yoktur", async () => {
    const t = setup([{ content: [call("open_app", { name: "Steam" })], stop_reason: "tool_use" }, text("Olmaz.")], "web");
    await t.ask("steam aç");
    expect(t.sent[0]!.tools!.map((x: any) => x.name)).not.toContain("open_app");
    expect(t.acted).toEqual([]);
  });

  it("hata olursa yarım turu geri alır, konuşma bozulmaz", async () => {
    const t = setup([text("Bir."), { content: [call("open_app", { name: "Steam" })], stop_reason: "tool_use" }, new ClaudeError("network", "koptu"), text("Üç.")]);
    await t.ask("1");
    await expect(t.ask("2")).rejects.toThrow("koptu");
    await t.ask("3");
    expect(t.sent.at(-1)!.messages.map((m) => m.role)).toEqual(["user", "system", "assistant", "user", "system"]);
    isPrefix(t.sent[0]!, t.sent.at(-1)!);
  });

  it("yarım araç çağrısını çalıştırmaz ve geçmişe yazmaz", async () => {
    const t = setup([
      { content: [{ type: "text", text: "Açıyorum" }, call("open_app", { name: "St" })], stop_reason: "max_tokens", text: "Açıyorum" },
      text("Tamam."),
    ]);
    expect((await t.ask("steam aç")).text).toBe("Açıyorum");
    await t.ask("devam");
    expect(t.acted).toEqual([]);
    expect(JSON.stringify(t.sent[1]!.messages)).not.toContain("tool_use");
  });

  it("reddedilen istekte araç çalıştırmaz; pause_turn'de sürdürür", async () => {
    const t = setup([{ content: [call("open_app", { name: "Steam" })], stop_reason: "refusal" }]);
    await expect(t.ask("x")).rejects.toBeInstanceOf(ClaudeError);
    expect(t.acted).toEqual([]);
    const p = setup([text("Bakıyorum.", "pause_turn"), text("Buldum.")]);
    expect((await p.ask("ara")).text).toBe("Bakıyorum. Buldum.");
  });

  it("uzun aradan sonra yeni konuşma açar ama son konuşmayı hatırlar", async () => {
    const t = setup([text("Not ettim."), text("Evet.")]);
    const first = t.ask("kedimin adı Pamuk");
    t.store.log("user", "kedimin adı Pamuk");
    await first;
    expect(t.sent[0]!.system).not.toContain("Pamuk");
    t.clock.now = new Date(t.clock.now.getTime() + 45 * 60_000);
    await t.ask("hatırladın mı");
    expect(t.sent[1]!.messages).toHaveLength(2);
    expect(t.sent[1]!.system).toContain("Pamuk");
  });

  it("Claude'a sorulmadan cevaplananları sıradaki turda bildirir, geçmişe dokunmaz", async () => {
    const t = setup([text("Rica ederim."), new ClaudeError("network", "koptu"), text("Discord kapandı."), text("Tamam.")]);
    const talk = async (q: string, a?: string) => {
      const reply = t.ask(q);
      t.store.log("user", q);
      await reply;
      if (a) t.store.log("assistant", a);
    };
    await talk("sağ ol", "Rica ederim.");
    t.store.log("user", "Discord'u aç");
    t.store.log("assistant", "Discord açılıyor, efendim.");
    await expect(talk("onu kapat")).rejects.toThrow("koptu");
    await talk("onu kapat", "Discord kapandı.");
    await talk("tamam");
    const note = (i: number) => String(t.sent[i]!.messages.at(-1)!.content);
    expect(note(0)).not.toContain("konuşulanlar");
    // Hata olan turdan sonra yeniden söylenir; Claude'un kendi turu söylenmez.
    for (const i of [1, 2]) expect(note(i)).toContain("Kullanıcı: Discord'u aç\nSen: Discord açılıyor, efendim.");
    expect(note(2)).not.toContain("sağ ol");
    expect(note(3)).not.toContain("konuşulanlar");
    isPrefix(t.sent[0]!, t.sent[2]!);
    isPrefix(t.sent[2]!, t.sent[3]!);
  });

  it("Ayarlar'dan değişen hafızayı bildirir, kendi kaydettiğini bildirmez", async () => {
    const t = setup([{ content: [call("remember", { text: "En sevdiği renk mavi" })], stop_reason: "tool_use" }, text("Tamam."), text("Peki."), text("Yeşil.")]);
    await t.ask("en sevdiğim renk mavi");
    await t.ask("sağ ol");
    expect(String(t.sent[2]!.messages.at(-1)!.content)).not.toContain("Hafızan değişti");
    t.store.forget(t.store.state.memory[0]!.id);
    t.store.remember("En sevdiği renk yeşil");
    await t.ask("en sevdiğim renk ne");
    expect(String(t.sent[3]!.messages.at(-1)!.content)).toMatch(/Hafızan değişti[^]*yeşil/);
    isPrefix(t.sent[2]!, t.sent[3]!);
  });

  it("kaynakları toplar", async () => {
    const t = setup([
      {
        content: [{ type: "text", text: "12 derece.", citations: [{ type: "web_search_result_location", url: "https://a.b", title: "Hava" }] }],
        stop_reason: "end_turn",
        text: "12 derece.",
      },
    ]);
    expect((await t.ask("hava")).sources).toEqual([{ title: "Hava", url: "https://a.b" }]);
  });
});
