import { afterEach, describe, expect, it } from "vitest";
import { desktopWish } from "../src/core/desktop";
import { deedText, tellDiary } from "../src/core/diary";
import type { FileHands, FoundFile } from "../src/core/files";
import type { SettingsHands } from "../src/core/pc-settings";
import { initialState, Store } from "../src/core/store";
import { lateNews, tellTodos, todoWish } from "../src/core/todos";
import type { ToolContext } from "../src/core/tools";
import type { Lang } from "../src/core/types";
import { setLang } from "../src/i18n";

const NOW = new Date(2026, 11, 26, 10, 0);
const sir = (s: string) => `${s}.`;
const TURKISH = /[ğışİĞŞ]|\b(?:dosya|bir|klasör|için|açık|kapalı|geri al)\b/;
afterEach(() => setLang("tr"));

function setup(lang: Lang, found: FoundFile[] = []) {
  const box = new Map<string, string>();
  const store = new Store("desktop", { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => void box.set(k, v) });
  store.state = initialState("desktop");
  setLang(lang);
  const asked: string[] = [];
  let last: Awaited<ReturnType<FileHands["last"]>> = null;
  const files: FileHands = {
    find: async () => ({ files: found, total: found.length }),
    open: async () => "open",
    reveal: async () => true,
    openPlace: async () => true,
    plan: async (o) => ({ id: "p", count: o.do === "tidy" ? 3 : 1, size: 5 * 1024 ** 2, groups: [{ to: "Dokumente", count: 1 }, { to: "Bilder", count: 2 }], names: ["a.exe"] }),
    apply: async () => ((last = { do: "trash", name: "not.txt", count: 1, at: Date.now() }), { done: 1, left: 2 }),
    last: async () => last,
    undo: async () => ({ done: 1, left: 0 }),
  };
  const state = { theme: "light", bluetooth: true, wifi: null, screenOff: 10, sleep: 0, battery: false } as Awaited<ReturnType<SettingsHands["read"]>>;
  const settings: SettingsHands = { read: async () => ({ ...state }), set: async (c) => (Object.assign(state, { [c.name]: c.value }), true), open: async () => true };
  const windows = { read: async () => [], apply: async () => ({ done: 0, left: 0 }), undo: async () => 0 };
  const confirm = async (q: string, lines: string[] = []) => (asked.push([q, ...lines].join(" | ")), true);
  const ctx = { store, files, settings, windows, confirm, desk: {}, say: () => {} } as unknown as ToolContext;
  return { store, asked, ctx, say: (text: string) => desktopWish(text, ctx, sir) };
}
const file = (id: string, name: string): FoundFile => ({ id, name, kind: "pdf", place: "documents", inside: "", size: 1536 * 1024, changed: Date.now(), made: Date.now() });

describe("menajerin cevapları kullanıcının dilinde", () => {
  it("dosyalar: soru, sonuç, liste ve geri alma", async () => {
    const x = setup("de", [file("1", "not.txt")]);
    expect(await x.say("notlar dosyasını sil")).toBe("„not.txt“ liegt im Papierkorb. Sagen Sie „rückgängig“, dann hole ich es zurück. 2 Dateien blieben am alten Platz: geöffnet oder inzwischen geändert.");
    expect(x.asked[0]).toBe("„not.txt“ löschen? Das kommt in den Papierkorb. | Dokumente, 2 MB");
    expect(await x.say("geri al")).toBe("Eine Datei ist wieder am alten Platz.");
    expect(x.asked[1]).toBe("Das Löschen von „not.txt“ rückgängig machen? | 1 Datei, heute");
    expect(await x.say("indirilenleri topla")).toMatch(/^„Downloads“ ist aufgeräumt, eine Datei hat ihren Platz/);
    expect(x.asked[2]).toContain("3 Dateien kommen nach Art in Unterordner");
  });
  it("İngilizcede liste ve seçme sorusu", async () => {
    const x = setup("en", [file("1", "a.pdf"), file("2", "b.pdf")]);
    expect(await x.say("bugünkü pdf'ler")).toBe("2 files:\n1. a.pdf (Documents, today)\n2. b.pdf (Documents, today)\nWhich one should I open? For example, say “open the second one”.");
    expect(await x.say("ikincisini aç")).toBe("Opening “b.pdf”.");
  });
  it("Windows ayarları: soru, durum ve olmayan aygıt", async () => {
    const x = setup("de");
    expect(await x.say("karanlık temaya geç")).toBe("Windows ist jetzt dunkel eingestellt.");
    expect(await x.say("ekran 1 saat sonra kapansın")).toBe("Der Bildschirm geht im Netzbetrieb nach 1 Stunde ohne Benutzung aus.");
    expect(await x.say("ekran kaç dakikada kapanıyor")).toBe("Der Bildschirm geht nach 1 Stunde aus.");
    expect(await x.say("wi-fi'yi kapat")).toBe("WLAN habe ich an diesem Computer nicht gefunden.");
    expect(await x.say("gece ışığını aç")).toMatch(/^Den Nachtmodus/);
    expect(x.asked).toEqual(["Windows auf dunkel umstellen?", "Soll der Bildschirm im Netzbetrieb nach 1 Stunde ausgehen?"]);
  });
  it("yapılacaklar, plan ve gecikme haberi", async () => {
    for (const [lang, added, news] of [["de", /^Auf der Aufgabenliste: Mathe \(gestern|^Auf der Aufgabenliste: Mathe \(morgen\)/, /^Eine Aufgabe ist überfällig: Mathe\. Sagen Sie/], ["en", /^Added to your to-dos: Mathe \(tomorrow\)/, /^One task is late: Mathe\. You can say/]] as const) {
      const x = setup(lang);
      const say = (s: string, at = NOW) => tellTodos(todoWish(s, at, x.store.state.todos)!, { store: x.store, confirm: async () => true }, at, sir);
      expect(await say("yapılacaklara yarın Mathe ekle")).toMatch(added);
      for (const s of ["yapılacaklarım neler", "günümü planla", "yarınımı planla", "gecikenler neler"]) expect(await say(s)).not.toMatch(TURKISH);
      expect(lateNews(x.store, new Date(2026, 11, 28, 10))).toMatch(news);
    }
  });
  it("günlük: süreler ve cümle; işin kendisi söylendiği dilde kalır", () => {
    const x = setup("en");
    const day = new Date();
    x.store.state.settings.appTime = true;
    x.store.addUsage({ "Dosya Gezgini": 2 * 3_600_000 + 60_000 });
    const days = Object.keys(x.store.state.usage);
    expect(tellDiary({ ask: "usage", days, name: "bugün" }, x.store, sir)).toBe("Today: 2 hours 1 minute in total. Most used:\n1. File Explorer: 2 hours 1 minute");
    x.store.deed("„Downloads“ ist aufgeräumt");
    expect(tellDiary({ ask: "deeds", from: new Date(day.getTime() - 1e6), to: new Date(day.getTime() + 1e6), name: "bugün" }, x.store, sir)).toMatch(/^Today I did one thing:\n/);
    expect(deedText("„a.txt“ liegt im Papierkorb. Sagen Sie „rückgängig“, dann hole ich es zurück.")).toBe("„a.txt“ liegt im Papierkorb");
  });
  it("geri alınan iş her dilde günlüğe girer, alınacak bir şey yoksa girmez", async () => {
    for (const lang of ["tr", "de", "en"] as const) {
      const x = setup(lang, [file("1", "not.txt")]);
      await x.say("son ayarı geri al");
      await x.say("pencereleri geri al");
      expect(x.store.state.deeds).toHaveLength(0);
      await x.say("notlar dosyasını sil");
      await x.say("geri al");
      expect(x.store.state.deeds).toHaveLength(2);
    }
  });
});
