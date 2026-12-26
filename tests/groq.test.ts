import { describe, expect, it, vi } from "vitest";
import { Brain } from "../src/core/brain";
import { ClaudeError, type Params } from "../src/core/claude";
import { groqKeyProblem, isGroqKey, streamGroq, toGroq } from "../src/core/groq";
import { Store } from "../src/core/store";

const sse = (...list: object[]) => new Response([...list.map((x) => `data: ${JSON.stringify(x)}\n\n`), "data: [DONE]\n\n"].join(""), { status: 200 });
const says = (...parts: string[]) => sse(...parts.map((content) => ({ choices: [{ delta: { content } }] })), { choices: [{ delta: {}, finish_reason: "stop" }], usage: { prompt_tokens: 50, completion_tokens: 5 } });
const fails = (status: number, headers: Record<string, string> = {}) => new Response(JSON.stringify({ error: { message: "olmadı" } }), { status, headers });

function talk(...answers: Response[]) {
  const sent: any[] = [];
  const get = vi.fn(async (_url: any, init?: any) => (init?.body && sent.push(JSON.parse(init.body)), answers.shift() ?? fails(500))) as unknown as typeof fetch;
  const store = new Store("desktop", { getItem: () => null, setItem: () => {} });
  const acted: string[] = [];
  const heard: string[] = [];
  const brain = new Brain({
    store, appNames: () => ["Gizli Uygulama"],
    stream: (params, onText, signal) => streamGroq("gsk_deneme", params, onText, signal, get),
    tools: { store, act: async (a) => (acted.push(a.type), { ok: true, message: "tamam" }), confirm: async () => true, say: () => {}, get: async () => "", sleep: async () => {} },
  });
  return { sent, get, brain, acted, heard, store, ask: (q: string) => brain.ask(q, (d) => void heard.push(d), new AbortController().signal) };
}

describe("ücretsiz sohbet (Groq)", () => {
  it("cevabı akıtır, Claude'a özgü alanları göndermez", async () => {
    const x = talk(says("Merhaba ", "efendim."));
    expect((await x.ask("selam")).text).toBe("Merhaba efendim.");
    expect(x.heard).toEqual(["Merhaba ", "efendim."]);
    const [p] = x.sent;
    for (const key of ["betas", "fallbacks", "cache_control", "output_config", "system", "max_tokens"]) expect(p).not.toHaveProperty(key);
    expect(p.messages.map((m: any) => m.role)).toEqual(["system", "user", "system"]);
  });
  it("kurulu uygulamalar gitmez; ekran, pano, Pilot ve kapatma araçları verilmez", async () => {
    const x = talk(says("Tamam."));
    await x.ask("selam");
    expect(JSON.stringify(x.sent)).not.toContain("Gizli Uygulama");
    const names = x.sent[0].tools.map((t: any) => t.function.name);
    expect(names).toContain("set_reminder");
    for (const no of ["read_screen", "read_paper", "read_clipboard", "read_calendar", "pilot_act", "system_power", "update_settings", "web_search"]) expect(names).not.toContain(no);
    // Dakikalık ücretsiz sınıra iki istek sığmalı.
    expect(JSON.stringify(x.sent[0]).length).toBeLessThan(13_000);
  });
  it("bölünerek gelen araç çağrısını birleştirir, sonucu geri yollar", async () => {
    const x = talk(
      sse(
        { choices: [{ delta: { tool_calls: [{ index: 0, id: "c1", function: { name: "set_volume", arguments: '{"val' } }] } }] },
        { choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: 'ue":"30"}' } }] } }] },
        { choices: [{ delta: {}, finish_reason: "tool_calls" }] },
      ),
      says("Ses 30."),
    );
    expect((await x.ask("biraz kıs")).text).toBe("Ses 30.");
    expect(x.acted).toHaveLength(1);
    const [call, result] = x.sent[1].messages.slice(-2);
    expect(call).toMatchObject({ role: "assistant", tool_calls: [{ id: "c1", function: { name: "set_volume", arguments: '{"value":"30"}' } }] });
    expect(result).toMatchObject({ role: "tool", tool_call_id: "c1" });
  });
  it("verilmeyen araç ve bozuk girdi hiçbir şey yapmaz", async () => {
    const call = (name: string, args: string) => sse({ choices: [{ delta: { tool_calls: [{ index: 0, id: "c", function: { name, arguments: args } }] }, finish_reason: "tool_calls" }] });
    const x = talk(call("system_power", '{"value":"shutdown"}'));
    await expect(x.ask("kapat")).rejects.toThrow(/Boş cevap/);
    const y = talk(call("set_volume", "{bozuk"), says("Olmadı."));
    await y.ask("kıs");
    expect([...x.acted, ...y.acted]).toEqual([]);
  });
  it("sınır kısa sürede açılacaksa bekler, uzunsa nedenini söyler", async () => {
    const x = talk(fails(429, { "retry-after": "0" }), says("Buradayım."));
    expect((await x.ask("orada mısın")).text).toBe("Buradayım.");
    const y = talk(fails(429, { "retry-after": "400" }));
    await expect(y.ask("orada mısın")).rejects.toMatchObject({ kind: "rate", message: "Groq'un ücretsiz sınırı doldu; 7 dakika sonra yeniden açılır. Ücret alınmaz." });
    expect(y.get).toHaveBeenCalledTimes(1);
  });
  it("yarıda kopan cevap bitmiş sayılmaz", async () => {
    const x = talk(new Response('data: {"choices":[{"delta":{"content":"Yarım"}}]}\n\n', { status: 200 }));
    await expect(x.ask("anlat")).rejects.toBeInstanceOf(ClaudeError);
  });
  it("uzun konuşma baştan kısalır ama araç sonucu çağrısından ayrılmaz", () => {
    const long = "a".repeat(3000);
    const messages: Params["messages"] = [
      { role: "user", content: long }, { role: "assistant", content: [{ type: "tool_use", id: "t", name: "get_news", input: {} }] }, { role: "user", content: [{ type: "tool_result", tool_use_id: "t", content: long }] }, { role: "assistant", content: "tamam" },
      { role: "user", content: "peki yarın?" },
    ];
    const out = toGroq({ model: "x", max_tokens: 1, messages, system: "sistem" }).messages as { role: string }[];
    expect(out.map((m) => m.role)).toEqual(["system", "user"]);
  });
  it("dolu hafızada istek kısalırken en eski sözler düşer, son sözler ve üslup kalır", async () => {
    const x = talk(says("Tamam."));
    x.store.patchSettings({ about: "Okula gidiyorum. ".repeat(30) });
    for (let i = 0; i < 40; i++) x.store.remember(`${i}. not: ${"uzun bir ayrıntı ".repeat(6)}`);
    for (let i = 0; i < 12; i++) x.store.log(i % 2 ? "assistant" : "user", `${i}. söz, ${"biraz uzunca ".repeat(8)}`);
    await x.ask("devam edelim");
    const system = x.sent[0].messages[0].content as string;
    expect(system.length).toBeLessThan(6200);
    expect(system).toContain("11. söz");
    expect(system).toContain("39. not");
    expect(system).not.toContain("] 0. not");
    expect(system).toContain("Kişiliğin");
  });
  it("anahtar başından tanınır ve yalnızca Groq'a gönderilir", async () => {
    expect([isGroqKey("gsk_abc"), isGroqKey("sk-ant-abc")]).toEqual([true, false]);
    const get = vi.fn(async () => fails(401)) as unknown as typeof fetch;
    expect(await groqKeyProblem("gsk_x", get)).toMatch(/geçersiz/);
    expect(vi.mocked(get).mock.calls[0]![0]).toBe("https://api.groq.com/openai/v1/models");
    expect(await groqKeyProblem("gsk_x", (async () => Promise.reject(new Error("yok"))) as typeof fetch)).toBeNull();
  });
});
