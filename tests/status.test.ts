import { describe, expect, it } from "vitest";
import { runLocal } from "../src/core/local";
import { Store } from "../src/core/store";
import { newTalk } from "../src/core/talk";
import type { Lang } from "../src/core/types";

const ask = (text: string, status: object, lang: Lang = "tr") => {
  const mem = new Map<string, string>();
  const store = new Store("desktop", { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) } as unknown as Storage);
  store.state.settings.lang = lang;
  const tools = { store, act: async () => ({ ok: true, message: JSON.stringify(status) }), confirm: async () => true, get: async () => "{}" } as unknown as Parameters<typeof runLocal>[1]["tools"];
  return runLocal(text, { tools, apps: [], screens: [], alone: true, talk: newTalk() });
};
const laptop = { pil: "%80, prize takılı", islemci: "%34", bellek: "6.9 / 10.6 GB dolu", c_diski_bos: "19.6 GB", acik_kalma: "9 saat" };

describe("bilgisayar durumu cümleyle söylenir", () => {
  it("pil sorusuna yalnızca pil", async () => expect(await ask("pil ne kadar", laptop)).toBe("Pil yüzde 80, prize takılı, efendim."));
  it("pilsiz bilgisayar", async () => expect(await ask("şarj ne kadar", { ...laptop, pil: "yok" })).toBe("Bu bilgisayarda pil görünmüyor, efendim."));
  it("durum raporu", async () =>
    expect(await ask("sistem durumu", laptop)).toBe("Pil yüzde 80, prize takılı. İşlemci yüzde 34 çalışıyor, belleğin 10,6 GB'ından 6,9 GB'ı dolu, C diskinde 19,6 GB boş yer var, efendim."));
  it("İngilizce", async () => expect(await ask("system status", laptop, "en")).toMatch(/^The battery is at 80 percent, plugged in\. The processor is at 34 percent/));
});

describe("not alma ve notları okuma", () => {
  const talk = async (...said: string[]) => {
    const mem = new Map<string, string>();
    const store = new Store("desktop", { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) } as unknown as Storage);
    const tools = { store, act: async () => ({ ok: true, message: "" }), confirm: async () => true, get: async () => "{}" } as unknown as Parameters<typeof runLocal>[1]["tools"];
    let reply: string | null = null;
    for (const text of said) reply = await runLocal(text, { tools, apps: [], screens: [], alone: true, talk: newTalk() });
    return { reply, notes: store.state.memory.map((m) => m.text) };
  };
  it.each(["bunu hatırla: anahtar çekmecede", "şunu not et, anahtar çekmecede", "bunu unutma anahtar çekmecede", "not al anahtar çekmecede"])("%s", async (said) =>
    expect((await talk(said)).notes).toEqual([expect.stringMatching(/^anahtar çekmecede$/i)]));
  it.each(["notlarım neler", "notlarımı oku", "neleri hatırlıyorsun", "hafızanda ne var"])("%s", async (said) => expect((await talk("şunu hatırla anahtar çekmecede", said)).reply).toMatch(/^Hatırladıklarım: anahtar çekmecede/i));
});
