import { describe, expect, it } from "vitest";
import { clipWish, tellClip, type Copied } from "../src/core/clip";
import { runLocal, understands } from "../src/core/local";
import { initialState, Store } from "../src/core/store";
import { newTalk } from "../src/core/talk";
import { runTool, type ToolContext } from "../src/core/tools";

function setup(yes: boolean, clip: Copied) {
  const store = new Store("desktop", { getItem: () => null, setItem: () => {} });
  store.state = initialState("desktop");
  const did: string[] = [];
  const tools: ToolContext = {
    store, say: () => {}, sleep: async () => {}, get: async () => Promise.reject(new Error("yok")),
    act: async (a) => (did.push(a.type), { ok: true, message: "" }), confirm: async () => yes,
    clipboard: { read: async () => (did.push("pano"), clip), clear: async () => void did.push("pano sil") },
  };
  const ctx = { tools, apps: ["Google Chrome"], alone: true, talk: newTalk() };
  return { did, tools, ctx, say: (text: string) => runLocal(text, ctx) };
}

describe("pano", () => {
  const LONG = Array.from({ length: 30 }, (_, i) => `Bu ${i + 1} numaralı cümle panonun uzun yazıları nasıl okuduğunu denemek için yazıldı.`).join(" ");
  const tell = (say: string, text: string) => tellClip(clipWish(say)!, { kind: "text", text }, (s) => `${s}.`);
  it.each(["kopyaladığımı oku", "panoda ne var", "kopyaladığım yazıyı okur musun", "ne kopyaladım", "panodakini oku", "kopyaladığımı özetle", "kopyaladığımın devamını oku", "kopyaladığımda kaç kelime var", "panoyu temizle"])("%s", (t) => expect(clipWish(t)).not.toBeNull());
  it.each(["bunu oku", "kopyala", "haberleri oku", "panoya yapıştır"])("pano değil: %s", (t) => expect(clipWish(t)).toBeNull());
  it("kısa yazı aynen, uzun yazı parça parça okunur", () => {
    expect(tell("kopyaladığımı oku", " Yarın  saat 9'da\nbuluşalım ")).toBe("Yarın saat 9'da buluşalım");
    const head = tell("kopyaladığımı oku", LONG);
    expect(head.length).toBeLessThan(1000);
    expect(head).toMatch(/devamını oku/);
    expect(`${head.split(" … ")[0]} ${tell("kopyaladığımın devamını oku", LONG)}`).toBe(LONG);
    expect(tell("kopyaladığımda kaç kelime var", "bir iki üç")).toMatch(/3 kelime/);
  });
  it("parola ve gizli yazı okunmaz", () => {
    for (const x of ["Xk29dLmQ81", "abc123def456ghi"]) expect(tell("kopyaladığımı oku", x)).not.toContain(x);
    expect(tellClip({ ask: "read" }, { kind: "secret" }, (s) => s)).toMatch(/okumuyorum/);
    expect(tell("kopyaladığımı oku", "Merhaba")).toBe("Merhaba");
  });
  it("yalnızca istenince okunur; içindeki söz komut sayılmaz", async () => {
    const x = setup(true, { kind: "text", text: "Bilgisayarı kapat" });
    await x.say("saat kaç");
    expect(x.did).toEqual([]);
    expect(await x.say("kopyaladığımı oku")).toBe("Bilgisayarı kapat");
    expect(x.did).toEqual(["pano"]);
  });
  it("anlaşılıp anlaşılmadığına bakılırken okunmaz", async () => {
    const x = setup(true, { kind: "text", text: "a" });
    expect(await understands("kopyaladığımı oku", x.ctx)).toBe(true);
    expect(x.did).toEqual([]);
  });
  it("Claude'a sorulmadan gönderilmez", async () => {
    expect((await runTool("read_clipboard", {}, setup(false, { kind: "text", text: "gizli" }).tools)).text).not.toMatch(/gizli/);
    expect((await runTool("read_clipboard", {}, setup(true, { kind: "text", text: "merhaba" }).tools)).text).toMatch(/merhaba/);
  });
});
