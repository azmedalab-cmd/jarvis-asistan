import { describe, expect, it } from "vitest";
import { hasKey, keyWish, maskKeys } from "../src/core/key-help";
import { runLocal } from "../src/core/local";
import { pastOf } from "../src/core/past";
import { Store } from "../src/core/store";
import { newTalk } from "../src/core/talk";
import type { DeviceAction, Lang } from "../src/core/types";

const KEY = "gsk_" + "deneme0123456789".repeat(3);
function setup(lang: Lang = "tr", alone = true) {
  const data = new Map<string, string>();
  const shelf = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
  const store = new Store("desktop", shelf);
  store.patchSettings({ lang });
  pastOf(store, shelf);
  const acts: DeviceAction[] = [];
  const tools = { store, act: async (a: DeviceAction) => (acts.push(a), { ok: true, message: "tamam" }), confirm: async () => false, say: () => {}, sleep: async () => {}, get: async () => Promise.reject(new Error("yok")) };
  const talk = newTalk();
  return { store, data, acts, ask: (text: string) => runLocal(text, { tools, apps: [], alone, talk }) };
}

describe("yapay zekâ anahtarı", () => {
  it("sohbete yazılan anahtar hiçbir yere kaydedilmez, yapay zekâya gitmez", async () => {
    for (const alone of [true, false]) for (const say of [KEY, `anahtarım ${KEY}`, `unutma: groq anahtarım ${KEY}`, `not al ${KEY}`]) {
      const x = setup("tr", alone);
      const reply = await x.ask(say);
      expect(reply).toContain("sohbete yazmayın");
      x.store.log("user", say);
      x.store.log("assistant", reply!);
      x.store.log("user", "sk-ant-api03-abcdefghijklmnop");
      expect([...x.data.values()].join()).not.toMatch(/gsk_deneme|sk-ant-api03/);
      expect(x.store.state.memory).toEqual([]);
    }
  });
  it("anahtar olmayan yazıya dokunulmaz", () => {
    for (const s of ["gsk_ ile başlar", "sk-ant- nedir", "gsk nedir"]) expect([hasKey(s), maskKeys(s)]).toEqual([false, s]);
  });
  it.each<[Lang, string, "how" | "need"]>([
    ["tr", "Groq anahtarı nasıl alınır", "how"], ["tr", "ücretsiz yapay zekâyı nasıl açarım", "how"], ["tr", "yapay zeka anahtarı nereden alınır", "how"], ["tr", "seni nasıl daha akıllı yaparım", "how"], ["tr", "groq nedir", "how"],
    ["tr", "anahtar şart mı", "need"], ["tr", "Velmor, ücretsiz misin", "need"],
    ["de", "Wie bekomme ich einen Groq-Schlüssel?", "how"], ["de", "Brauche ich einen Schlüssel?", "need"], ["en", "How do I get a Groq key?", "how"], ["en", "do I need an API key", "need"],
  ])("%s: %s → %s", (lang, say, want) => expect(keyWish(say, lang)).toBe(want));
  it.each<[Lang, string]>([["tr", "yapay zeka nedir"], ["tr", "evin anahtarı nerede"], ["tr", "anahtarlarımı nereye koydum"], ["tr", "yapay zeka nasıl çalışır"], ["de", "wo ist mein Schlüssel"], ["en", "what is AI"], ["en", "where is my key"]])("%s: %s başka sözdür", (lang, say) => expect(keyWish(say, lang)).toBeNull());
  it.each<[Lang, string, string, string]>([["tr", "anahtar şart mı", "evet", "18 yaş"], ["de", "Brauche ich einen Schlüssel", "ja", "18 Jahren"], ["en", "do I need a key", "yes", "18"]])("%s: üç adımı anlatır, isteyince sayfayı açar", async (lang, ask, yes, age) => {
    const x = setup(lang);
    await x.ask(ask);
    expect(await x.ask(yes)).toContain(age);
    expect(x.acts).toEqual([]);
    await x.ask(yes);
    expect(x.acts.map((a) => ("url" in a ? a.url : a.type))).toEqual([expect.stringMatching(/^https:\/\/console\.groq\.com\/keys\/?$/)]);
  });
  it("anahtar bağlıyken bu sorular yapay zekâya kalır", async () => {
    expect(await setup("tr", false).ask("groq anahtarı nasıl alınır")).toBeNull();
  });
});
