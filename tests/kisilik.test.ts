import { describe, expect, it } from "vitest";
import { applyManner, aside, cleanManner, DIALS, mannerNote, mannerOf, mannerWish, momentOf, PERSONAS, setManner, social, voiceNow } from "../src/core/persona";
import { runLocal } from "../src/core/local";
import { LINES } from "../src/core/persona-lines";
import { Store } from "../src/core/store";
import { newTalk } from "../src/core/talk";
import type { Lang } from "../src/core/types";

const NOON = new Date(2026, 11, 24, 14);
function setup(lang: Lang = "tr") {
  const data = new Map<string, string>();
  const shelf = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
  const store = new Store("desktop", shelf);
  store.patchSettings({ lang, honorific: lang === "tr" ? "efendim" : "Sir" });
  mannerOf(store, shelf);
  let n = 0;
  const c = { store, talk: newTalk(), now: NOON, random: () => ((n += 0.37), n % 1) };
  return { store, shelf, data, c };
}
const all = (lang: Lang) => Object.values(LINES[lang]).flatMap((x) => Object.values(x).flat());

describe("kişiliklerin sözleri", () => {
  it.each<Lang>(["tr", "de", "en"])("%s: her an için en az üç söz, tekrarsız, hitapsız", (lang) => {
    for (const moments of Object.values(LINES[lang])) for (const [moment, list] of Object.entries(moments)) {
      expect(list.length, moment).toBeGreaterThanOrEqual(3);
      expect(new Set(list).size).toBe(list.length);
    }
    for (const line of all(lang)) {
      expect(line).not.toMatch(/efendim|\bsir\b/i);
      expect(line.length, line).toBeLessThan(170);
    }
  });
  it("başka dilin sözü karışmaz", () => {
    expect(all("de").filter((x) => /[ışğ]/.test(x))).toEqual([]);
    expect(all("en").filter((x) => /[ışğäöüß]/.test(x))).toEqual([]);
  });
});

describe("anı tanıma", () => {
  it.each<[Lang, string, string | null]>([
    ["tr", "Günaydın Velmor", "hello"], ["tr", "naber", "how"], ["tr", "çok teşekkür ederim", "thanks"], ["tr", "sınavı geçtim", "win"], ["tr", "ders çalışacağım", "study"], ["tr", "sen kimsin", "who"],
    ["de", "Guten Abend", "hello"], ["de", "Wie geht es dir?", "how"], ["de", "Mir ist langweilig", "bored"], ["de", "Ich habe die Prüfung bestanden", "win"],
    ["en", "how are you doing", "how"], ["en", "good night", "night"], ["en", "I passed my exam", "win"], ["en", "you are great", "praise"],
    ["tr", "sınavı geçemedim", null], ["tr", "merhaba discord'u aç", null], ["en", "good morning play some music", null], ["tr", "dedem öldü", null],
  ])("%s: %s → %s", (lang, say, want) => expect(momentOf(say, lang)).toBe(want));
});

describe("cevap", () => {
  it("art arda aynı söz gelmez", () => {
    const { c } = setup();
    const said = [1, 2, 3].map(() => social("teşekkürler", c));
    expect(new Set(said).size).toBe(3);
    expect(said.every((x) => x!.includes("efendim"))).toBe(true);
  });
  it("günaydına günaydın der", () => {
    for (let i = 0; i < 6; i++) expect(social("Günaydın", setup().c)).toMatch(/^Günaydın/);
    expect(social("Good evening", setup("en").c)).toMatch(/^Good evening/);
  });
  it("adı değiştirilmişse kendi adını söyler", () => {
    const { store, c } = setup();
    store.patchSettings({ assistantName: "Ada" });
    for (let i = 0; i < 4; i++) {
      const r = social("sen kimsin", c)!;
      expect(r).toContain("Ada");
      expect(r).not.toContain("Velmor");
    }
  });
  it("teklif ettiği işi evet deyince yapabilsin diye aklında tutar", () => {
    const { store, c } = setup();
    setManner(store, { persona: "formal" });
    for (let i = 0; i < 3; i++) if (/Süre tutmamı/.test(social("ders çalışacağım", c)!)) expect(c.talk.offer).toEqual({ kind: "do", text: "25 dakikalık sayaç kur" });
  });
  it("uyumlu, duruma göre değişir", () => {
    const { store } = setup();
    expect(voiceNow(store, NOON).voice).toBe("steward");
    expect(voiceNow(store, NOON, "study").voice).toBe("coach");
    expect(voiceNow(store, NOON, "bored").voice).toBe("friend");
    expect(voiceNow(store, new Date(2026, 11, 24, 2), "bored").voice).toBe("steward");
  });
  it("modun kendi kişiliği öne geçer", () => {
    const { store } = setup();
    const mode = store.state.routines[0]!;
    setManner(store, { persona: "formal", modes: { [mode.id]: "friend" } });
    expect(voiceNow(store, NOON).voice).toBe("formal");
    store.state.active = { names: [mode.name] } as never;
    expect(voiceNow(store, NOON).voice).toBe("friend");
  });
  it("şaka onaydan, hatadan ve ciddi asistandan sonra gelmez", () => {
    const { store, c } = setup();
    const always = { ...c, random: () => 0 };
    setManner(store, { persona: "friend" });
    const ok = [{ type: "open_app", ok: true }];
    expect(aside("Spotify açılıyor, efendim.", ok, false, always)).not.toBe("Spotify açılıyor, efendim.");
    expect(aside("Bilgisayar kapanıyor.", [{ type: "power", ok: true }], true, always)).toBe("Bilgisayar kapanıyor.");
    expect(aside("Spotify açılamadı.", [{ type: "open_app", ok: false }], false, always)).toBe("Spotify açılamadı.");
    expect(aside("Saat 14.00, efendim.", [], false, always)).toBe("Saat 14.00, efendim.");
    setManner(store, { persona: "formal" });
    expect(aside("Spotify açılıyor, efendim.", ok, false, always)).toBe("Spotify açılıyor, efendim.");
  });
});

describe("konuşurken", () => {
  function talking(lang: Lang = "tr", ok = true) {
    const x = setup(lang);
    const acts: string[] = [];
    const tools = { store: x.store, act: async (a: { type: string }) => (acts.push(a.type), { ok, message: ok ? "tamam" : "Açılamadı." }), confirm: async () => false, say: () => {}, sleep: async () => {}, get: async () => Promise.reject(new Error("yok")) };
    return { ...x, acts, ask: (text: string, random = () => 0) => runLocal(text, { tools, apps: ["Discord"], alone: true, talk: x.c.talk, now: NOON, random }) };
  }
  it("sesle kişilik değişir, sonraki sözler ona göre gelir", async () => {
    const x = talking();
    expect(await x.ask("Velmor, şakacı dost ol")).toContain("ciddiyeti askıya astım");
    expect(mannerOf(x.store).persona).toBe("friend");
    expect(LINES.tr.friend.thanks.some((l) => l.startsWith("Lafı mı olur"))).toBe(true);
    expect(await x.ask("teşekkürler")).toMatch(/Lafı mı olur|kahveniz|siz isteyin/);
  });
  it("moda kişilik verilir", async () => {
    const x = talking();
    const mode = x.store.state.routines[0]!;
    await x.ask(`${mode.name} açıkken koç ol`);
    await x.ask("oyun modunda koç ol");
    expect(Object.values(mannerOf(x.store).modes)).toContain("coach");
    expect(x.acts).toEqual([]);
  });
  it("şakacı dost zararsız işten sonra takılır; iş olmadıysa takılmaz", async () => {
    const x = talking();
    setManner(x.store, { persona: "friend" });
    expect((await x.ask("discord'u aç"))!.split(". ").length).toBeGreaterThan(1);
    const y = talking("tr", false);
    setManner(y.store, { persona: "friend" });
    expect(await y.ask("discord'u aç")).not.toMatch(/Terlemedim|spor dalım|önemli hissettim|zor olanları|Yardımcı oyuncu/);
  });
  it("üzücü sözde hiçbir kişilik şaka yapmaz", async () => {
    for (const persona of PERSONAS) {
      const x = talking();
      setManner(x.store, { persona });
      expect(await x.ask("dedem öldü")).toMatch(/başınız sağ olsun/i);
    }
  });
  it.each<[Lang, string, RegExp]>([
    ["de", "Ich will nicht mehr leben", /112/], ["en", "I want to die", /112/], ["en", "I'm going to hurt myself", /112/], ["tr", "artık yaşamak istemiyorum", /112/],
    ["de", "Mein Opa ist gestorben", /Beileid/], ["en", "my grandma died", /sorry for your loss/], ["de", "Mir geht es schlecht", /leid|schweren Tag/], ["en", "I feel sad today", /sorry|hard day/],
  ])("%s: %s: her kişilikte ciddiye alınır", async (lang, say, want) => {
    for (const persona of PERSONAS) {
      const x = talking(lang);
      setManner(x.store, { persona });
      expect(await x.ask(say)).toMatch(want);
    }
  });
  it("filmin adı ya da sözün anlamı sıkıntı sanılmaz", async () => {
    expect(await talking("en").ask("what is the Suicide Squad movie")).not.toContain("112");
    expect(await talking("de").ask("was bedeutet Suizid")).not.toContain("0800");
  });
  it("almanca ve ingilizcede bir fıkra daha anlatır", async () => {
    for (const [lang, first, more] of [["de", "Erzähl mir einen Witz", "noch einen"], ["en", "tell me a joke", "another one"]] as const) {
      const x = talking(lang);
      const one = await x.ask(first);
      const two = await x.ask(more);
      expect(one).toBeTruthy();
      expect(two).toBeTruthy();
      expect(two).not.toBe(one);
      expect(await talking(lang).ask(more)).toBeNull();
    }
  });
  it("teklifi kabul edilince yapar", async () => {
    const x = talking("en");
    setManner(x.store, { persona: "formal", chatty: 60 });
    for (let i = 0; i < 3 && !x.c.talk.offer; i++) await x.ask("time to study", () => i / 3);
    expect(x.c.talk.offer?.kind).toBe("do");
    await x.ask("yes please");
    expect(x.store.state.timers.length).toBe(1);
  });
  it("almanca ve ingilizcede de kendi sözleriyle konuşur", async () => {
    expect(await talking("de").ask("Wie geht es dir?")).toMatch(/gut|Bestens/i);
    expect(await talking("en").ask("I am bored")).toMatch(/film|game|puzzle|boredom|joke/i);
  });
});

describe("sesle değiştirme", () => {
  it.each<[Lang, string, object | null]>([
    ["tr", "şakacı dost ol", { do: "persona", persona: "friend" }], ["tr", "koç gibi konuş", { do: "persona", persona: "coach" }], ["tr", "kişiliğini ciddi asistan yap", { do: "persona", persona: "formal" }],
    ["tr", "oyun modunda şakacı dost ol", { do: "persona", persona: "friend", mode: "oyun" }], ["tr", "şakayı 80 yap", { do: "dial", dial: "joke", to: 80 }], ["tr", "daha az resmi konuş", { do: "dial", dial: "formal", by: -25 }],
    ["tr", "şaka yapma", { do: "dial", dial: "joke", to: 0 }], ["tr", "çok konuşuyorsun", { do: "dial", dial: "chatty", by: -25 }], ["tr", "kişiliğin ne", { do: "ask" }],
    ["de", "Sei mein Coach", { do: "persona", persona: "coach" }], ["de", "Keine Witze mehr", { do: "dial", dial: "joke", to: 0 }], ["de", "Fass dich kürzer", { do: "dial", dial: "chatty", by: -25 }],
    ["en", "be my playful friend", { do: "persona", persona: "friend" }], ["en", "set your humour to 30", { do: "dial", dial: "joke", to: 30 }], ["en", "be more formal", { do: "dial", dial: "formal", by: 25 }],
    ["tr", "bir şaka yap", null], ["tr", "arkadaşımı ara", null], ["tr", "ciddi misin", null], ["tr", "daha yüksek sesle konuş", null], ["en", "tell me a joke", null],
  ])("%s: %s", (lang, say, want) => expect(mannerWish(say, lang)).toEqual(want));

  it("kişilik seçilince kaydırıcılar da gelir, kalıcı olur", () => {
    const { store, shelf } = setup();
    expect(applyManner({ do: "persona", persona: "friend" }, store)).toContain("efendim");
    expect(mannerOf(store)).toMatchObject({ persona: "friend", ...DIALS.friend });
    applyManner({ do: "dial", dial: "joke", by: -25 }, store);
    const again = new Store("desktop", shelf);
    expect(mannerOf(again, shelf)).toMatchObject({ persona: "friend", joke: 55 });
  });
  it("bozuk kayıt varsayılana döner", () => {
    expect(cleanManner({ persona: "x", joke: 900, modes: { a: "coach", b: "y" } })).toEqual({ persona: "auto", ...DIALS.auto, joke: 100, modes: { a: "coach" } });
    expect(cleanManner(null).persona).toBe("auto");
  });
  it("yapay zekâya tarif her kişilikte yazılır", () => {
    const { store } = setup();
    for (const p of PERSONAS) {
      setManner(store, { persona: p });
      expect(mannerNote(store, NOON)).toMatch(/^Kişiliğin: .+Onay isterken/s);
    }
  });
});
