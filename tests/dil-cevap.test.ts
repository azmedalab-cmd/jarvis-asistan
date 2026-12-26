import { afterEach, describe, expect, it } from "vitest";
import { runLocal } from "../src/core/local";
import { Store } from "../src/core/store";
import { newTalk } from "../src/core/talk";
import type { DeviceAction, Lang } from "../src/core/types";
import { setLang } from "../src/i18n";

afterEach(() => setLang("tr"));

function setup(lang: Lang) {
  setLang(lang);
  const data = new Map<string, string>();
  const store = new Store("desktop", { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) });
  store.patchSettings({ lang, honorific: "Sir" });
  const acts: DeviceAction[] = [];
  const asked: string[] = [];
  const tools = {
    store, desk: {}, act: async (a: DeviceAction) => (acts.push(a), { ok: true, message: "ok" }), say: () => {}, sleep: async () => {},
    confirm: async (q: string) => (asked.push(q), false),
    get: async (): Promise<string> => { throw new Error("internet yok"); },
  };
  return { store, acts, asked, ask: (text: string) => runLocal(text, { tools, apps: ["Discord"], alone: true, talk: newTalk() }) };
}

describe("Almanca ve İngilizcede Türkçe cevap çıkmaz", () => {
  it.each<[Lang, string, RegExp]>([["de", "Was kannst du?", /^Ich starte Ihre Modi/], ["de", "Hilfe", /auf Türkisch/], ["en", "What can you do?", /^I start your modes/], ["en", "help", /in Turkish/]])("%s: %s", async (lang, say, re) => {
    expect(await setup(lang).ask(say)).toMatch(re);
  });
  it.each<[Lang, string, string]>([["de", "Fahre den Computer herunter", "Den Computer herunterfahren?"], ["en", "Restart the computer", "Restart the computer?"], ["tr", "Bilgisayarı kapat", "Bilgisayar kapatılsın mı?"]])("onay o dilde sorulur, onaysız yapılmaz: %s", async (lang, say, question) => {
    const x = setup(lang);
    await x.ask(say);
    expect(x.asked).toEqual([question]);
    expect(x.acts).toEqual([]);
  });
});

describe("Almanca ve İngilizcede notlar", () => {
  it.each<[Lang, string, string, string[]]>([
    ["de", "Merk dir, dass meine Katze Pamuk heißt", "Was ist eine Katze", ["Was weißt du über mich?", "Wie heißt meine Katze?", "Wie ist der Name meiner Katze"]],
    ["en", "Remember that my cat is called Pamuk", "What is a cat", ["What do you know about me?", "What is my cat called", "what's my cat's name?"]],
  ])("%s: not alıntılanır, genel soruya karışmaz", async (lang, note, general, asks) => {
    const x = setup(lang);
    expect(await x.ask(asks[0]!)).toMatch(/noch nichts notiert|not noted anything yet/);
    await x.ask(note);
    for (const say of asks) expect(await x.ask(say)).toMatch(/[„“].*Pamuk.*[“”]/);
    expect(await x.ask(general)).not.toContain("Pamuk");
  });
});
