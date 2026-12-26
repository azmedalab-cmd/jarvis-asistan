import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { parseAst } from "vite";
import { afterEach, describe, expect, it } from "vitest";
import { defaultRoutines, initialState, Store } from "../src/core/store";
import { AREAS, known, lang, locale, lowerFirst, onLang, setLang, t, translated, upperFirst } from "../src/i18n";
import { mark } from "../src/i18n/mark";

const ROOT = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(ROOT, file), "utf8");

/**
 * Türkçe kalması bilerek seçilen dosyalar: cevap ve anlama metinleri (Analiz'in işi; başka dilde bugün hiç çağrılmazlar),
 * Claude'a ve Groq'a giden yönergeler, Türkçe arama sözlükleri.
 */
const TURKISH_ONLY = new Set(["src/core/lexicon.ts", "src/core/typo.ts", 
  ...["about", "actions", "agenda", "apps", "ask", "brain", "chat", "clip", "facts", "feelings", "follow", "guess", "hear", "key-help", "know", "knowledge", "local", "loose", "numbers", "onscreen", "pack", "pack-facts", "pack-more", "pack-why", "pack-world", "past", "past-talk", "persona", "persona-lines", "pilot", "reckon", "relations", "reminders", "repair",
    "session", "sound", "split", "stage", "stage-run", "sums", "talk", "text", "tools", "types", "upkeep", "voice-wish", "wikidata", "world"].map((x) => `src/core/${x}.ts`),
  "src/atolye/dictionary.ts", "src/atolye/names.ts", "src/atolye/parts.ts", "src/atolye/words.ts", "src/voice/kulak.ts", "src/voice/pause.ts", "src/voice/tts-text.ts", "src/voice/tones.ts",
]);
/** Ekrana yazılmayan ya da üç dilde yan yana duran Türkçe yazılar */
const NOT_SHOWN = new Set([
  "yüksek performans", "tamam dur", "sabah özeti", "kayıt klasörünü aç", "hayır", "açılıyor", "söylendi", "Türkçe", "Mikrofon okunamadı:",
  "aeıioöuü", "bilgisayarım", "{0} hakkında daha fazla bilgi ver", "{0} 3D modelini göster", ", prize takılı",
  "Aç, kapat, başlat, etkinleştir, hatırlat, sesi yap", "Spotify'ı aç", "öffne Spotify", "zaman aşımı", "bağlanılamadı", "bağlantı kapandı",
]);
const NOT_SHOWN_LIKE = [
  // Gölgelendirici kaynağı ve onun günlüğe yazılan hatası
  /\bvec4\b/, /^Gölgelendirici: /,
  /^Akıcı, doğal İstanbul Türkçesi/, /^\{0\}\n\nİnternette arama yapamazsın/, /^## (?:Önceki konuşmanın|Hafızan)$/, /^İyi akşamlar \{0\}\. Tüm sistemler/, /^“\{0\}” modunu$/, /^\{0\} üzerind?e$/,
  /^(?:Yarın hava nasıl|Günün haberleri|10 dakikalık sayaç kur|Neler yapabilirsin|Saat kaç)/, /^(?:Yarın sabah evden|Akşam yemeğinden sonra|Bugün eve dönünce)/, /^\{0\} \/ \{1\} GB dolu$/,
  /^(?:bir|iki|üç|dört|beş|altı|yedi|sekiz|dokuz|on)$/,
];

/** Tablodaki sözü düz yazıp kullanırken `t` ile çeviren dosyalar: oda eşyaları, hazır modlar, yerdeki hareketlerin kusurları, adsız parça */
const LATER_FILES = /\/(?:camera\/see|core\/store|core\/devices|spor\/exercises|atolye\/model\.worker)\.ts$/;

interface Word {
  file: string;
  line: number;
  text: string;
  /** `t`, `mark`, `translated` ya da "" */
  by: string;
  /** Dosya yüklenirken bir kez çalışan yer */
  top: boolean;
}

const SKIP = /^(?:Import|ExportAll|TS(?!As|NonNull|Satisfies))/;
const LATER = /Function|MethodDefinition|PropertyDefinition/;

/** Dosyadaki bütün yazılar ve hangi çeviri işlevinin içinde durdukları */
function wordsIn(file: string): Word[] {
  const code = read(file);
  const found: Word[] = [];
  const add = (node: any, text: string, by: string, top: boolean) => found.push({ file, line: code.slice(0, node.start).split("\n").length, text, by, top });
  const quasi = (node: any) => node.quasis.map((q: any, i: number) => (i ? `{${i - 1}}` : "") + q.value.cooked).join("");
  const visit = (node: any, by: string, top: boolean, key: string): void => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) return node.forEach((x) => visit(x, by, top, key));
    if (SKIP.test(node.type)) return;
    const deep = top && !LATER.test(node.type);
    if (node.type === "Literal") return void (typeof node.value === "string" && key !== "key" && add(node, node.value, by, top));
    if (node.type === "TaggedTemplateExpression") {
      add(node, quasi(node.quasi), node.tag.name ?? "", top);
      return visit(node.quasi.expressions, "", deep, "");
    }
    if (node.type === "TemplateLiteral") {
      add(node, quasi(node), by === "translated" ? by : "", top);
      return visit(node.expressions, "", deep, "");
    }
    if (node.type === "CallExpression") {
      const name = node.callee.name ?? "";
      if (node.callee.object?.name === "console") return;
      visit(node.callee, "", deep, "");
      const inner = /^(?:t|phrase|mark|tIn)$/.test(name) ? "t" : name === "translated" ? name : "";
      // `t(kim ? "a" : "b")` de çeviridir; `translated` içindeki işlevler ayrı bakılır.
      return visit(node.arguments, inner && (inner === "t" ? name : inner), deep, "");
    }
    for (const k of Object.keys(node)) if (!/^(?:type|start|end)$/.test(k)) visit(node[k], LATER.test(node.type) ? "" : by, deep, k);
  };
  visit(parseAst(code, { lang: "ts" }), "", true, "");
  return found;
}

const files = ["src", "electron"].flatMap((dir) => readdirSync(path.join(ROOT, dir), { recursive: true, encoding: "utf8" })
  .map((x) => `${dir}/${x.replaceAll("\\", "/")}`)
  .filter((x) => x.endsWith(".ts") && !x.startsWith("src/i18n/")));
const all = files.flatMap(wordsIn);
const where = (w: Word) => `${w.file}:${w.line} ${w.text}`;

/** `index.html` içindeki görünen yazılar */
const page = [...read("index.html").replace(/<head>[\s\S]*<\/head>|<script[\s\S]*?<\/script>/g, "").matchAll(/>([^<>]+)<|(?:aria-label|title|placeholder)="([^"]+)"/g)]
  .map((m) => (m[1] ?? m[2]!).trim())
  .filter((x) => /\p{L}/u.test(x));

const entries = Object.entries(AREAS).flatMap(([area, words]) => Object.entries(words).map(([tr, [de, en]]) => ({ area, tr, de, en })));
const holes = (s: string) => [...new Set([...s.matchAll(/\{(\d+)/g)].map((m) => m[1]))].sort().join();

afterEach(() => setLang("tr"));

describe("çeviri tabloları", () => {
  it("her cümlenin Almancası ve İngilizcesi vardır, boşlukları ve ek yerleri uyar", () => {
    const wrong = entries.filter(({ tr, de, en }) => [de, en].some((x) => !x.trim() || holes(x) !== holes(tr) || /^\s/.test(x) !== /^\s/.test(tr) || /\s$/.test(x) !== /\s$/.test(tr)));
    expect(wrong).toEqual([]);
  });
  it("bir cümle tek tabloda durur", () => {
    const seen = new Map<string, string>();
    expect(entries.filter(({ tr, area }) => seen.has(tr) || !seen.set(tr, area)).map((x) => x.tr)).toEqual([]);
  });
  it("Almancada ve İngilizcede Türkçe harf kalmaz", () => {
    expect(entries.filter(({ de, en }) => /[ğışİĞŞ]/.test(de.replace(/efendim/g, "")) || /[çğıöşüÇĞİÖŞÜ]/.test(en)).map((x) => x.tr)).toEqual([]);
  });
  it("kullanılmayan cümle yoktur", () => {
    const used = new Set([...all.map((w) => w.text), ...page]);
    expect(entries.filter(({ tr }) => !used.has(tr)).map(({ area, tr }) => `${area}: ${tr}`)).toEqual([]);
  });
});

describe("koddaki yazılar", () => {
  it("t ve mark ile yazılan her cümlenin çevirisi vardır", () => {
    expect(all.filter((w) => /^(?:t|phrase|mark)$/.test(w.by) && /\p{L}/u.test(w.text) && !known(w.text)).map(where)).toEqual([]);
  });
  it("sayfadaki her yazının çevirisi vardır", () => {
    expect(page.filter((x) => !known(x) && x !== "Velmor")).toEqual([]);
  });
  it("çevrilmeden bırakılmış Türkçe yazı yoktur", () => {
    const raw = all.filter((w) => {
      if (TURKISH_ONLY.has(w.file) || /^(?:t|phrase|mark|tIn)$/.test(w.by)) return false;
      const text = w.text.trim();
      if (!/\p{L}{3}/u.test(text) || !/[çğışÇĞİŞ]|(?<![a-zäß])[öü]/.test(text) || NOT_SHOWN.has(text) || NOT_SHOWN_LIKE.some((re) => re.test(text))) return false;
      return !known(w.text) || !(w.by === "translated" || LATER_FILES.test(w.file));
    });
    expect(raw.map(where)).toEqual([]);
  });
  it("dosya yüklenirken t çağrılmaz: o yazı dil değişince eskide kalır", () => {
    expect(all.filter((w) => w.top && /^(?:t|phrase)$/.test(w.by)).map(where)).toEqual([]);
  });
  it("biçim dosyalarında yazı durmaz", () => {
    const css = readdirSync(path.join(ROOT, "src"), { recursive: true, encoding: "utf8" }).filter((x) => x.endsWith(".css"));
    expect(css.flatMap((x) => [...read(`src/${x}`).matchAll(/content:\s*"([^"]*\p{L}[^"]*)"/gu)].map((m) => m[1]))).toEqual([]);
  });
});

describe("t", () => {
  it("dile göre yazar, değerleri yerine koyar", () => {
    expect(t("Kamera açık")).toBe("Kamera açık");
    setLang("de");
    expect(t("Kamera açık")).toBe("Kamera an");
    expect(t`Parlaklık %${40}.`).toBe("Helligkeit 40 %.");
    setLang("en");
    expect(t`Parlaklık %${40}.`).toBe("Brightness 40%.");
    expect(locale()).toBe("en-GB");
  });
  it("bir ile çok ayrılır", () => {
    setLang("de");
    expect([1, 3].map((n) => t`${n} set`)).toEqual(["1 Satz", "3 Sätze"]);
    expect([1, 3].map((n) => t`Hazır, ${n} adım yapılamadı`)).toEqual(["Bereit, ein Schritt nicht ausgeführt", "Bereit, 3 Schritte nicht ausgeführt"]);
  });
  it("aynı sözün iki anlamı ayrılır, işareti ekrana çıkmaz", () => {
    expect([t("Kapat"), t("Kapat¦cihaz")]).toEqual(["Kapat", "Kapat"]);
    setLang("en");
    expect([t("Kapat"), t("Kapat¦cihaz")]).toEqual(["Close", "Turn off"]);
  });
  it("çevirisi olmayan söz olduğu gibi kalır", () => {
    setLang("en");
    expect(t("Ders modu")).toBe("Ders modu");
  });
  it("işçiden gelen cümle, değeriyle birlikte ekranda çevrilir", () => {
    const sent = mark`Ses dosyası indirilemedi (${404}).`;
    expect(t(sent)).toBe("Ses dosyası indirilemedi (404).");
    setLang("en");
    expect(t(sent)).toBe("The voice file could not be downloaded (404).");
  });
  it("yüklenirken kurulan liste dili izler, kimliklere dokunmaz", () => {
    const list = translated([{ id: "telefon", name: "Kamera", when: ["Kapat¦cihaz"] }]);
    expect(list).toEqual([{ id: "telefon", name: "Kamera", when: ["Kapat"] }]);
    setLang("de");
    expect(list).toEqual([{ id: "telefon", name: "Kamera", when: ["Ausschalten"] }]);
  });
  it("haber verir, aynı dil için vermez", () => {
    const told: string[] = [];
    const stop = onLang(() => told.push(lang()));
    setLang("de");
    setLang("de");
    setLang("tr");
    stop();
    setLang("en");
    expect(told).toEqual(["de", "tr"]);
  });
  it("cümle ortasında Almanca adlar büyük kalır", () => {
    expect([lowerFirst("İki"), upperFirst("iki")]).toEqual(["iki", "İki"]);
    setLang("de");
    expect(lowerFirst("Rücken gerade")).toBe("Rücken gerade");
  });
});

describe("hazır modlar", () => {
  const open = () => {
    const store = new Store("desktop", { getItem: () => null, setItem: () => {} });
    store.state = initialState("desktop");
    return store;
  };
  it("dokunulmamış mod dille birlikte değişir ve geri döner", () => {
    const store = open();
    store.patchSettings({ lang: "de" });
    expect(store.state.routines.map((r) => [r.name, r.phrases[0], r.steps[0]!.value])).toEqual([
      ["Spielmodus", "Zeit zum Spielen", "Der Spielmodus startet. Viel Vergnügen, Sir."],
      ["Arbeitsmodus", "Zeit zum Arbeiten", "Der Arbeitsmodus ist bereit, Sir."],
    ]);
    store.patchSettings({ lang: "tr" });
    const plain = (list: ReturnType<typeof defaultRoutines>) => list.map(({ id: _, ...r }) => r);
    expect(plain(store.state.routines)).toEqual(plain(defaultRoutines("desktop")));
  });
  it("kullanıcının yazdıkları değişmez", () => {
    const store = open();
    store.upsertRoutine({ id: "a", name: "Ders modu", phrases: ["derse başla"], steps: [{ action: "say", value: "Kolay gelsin." }] });
    store.state.routines[0]!.steps[0]!.value = "Hadi oynayalım.";
    store.patchSettings({ lang: "en" });
    expect(store.state.routines[0]).toMatchObject({ name: "Game mode", steps: [{ value: "Hadi oynayalım." }, {}, {}, {}, {}] });
    expect(store.state.routines.at(-1)).toMatchObject({ name: "Ders modu", phrases: ["derse başla"], steps: [{ value: "Kolay gelsin." }] });
  });
});
