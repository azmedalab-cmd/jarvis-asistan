import { mkdir, mkdtemp, readdir, readFile, rename, rm, stat, symlink, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { patient, safeName, safeRoot, UserFiles } from "../electron/files";
import { describe as tarif, fileWish, kindOf, rank, tellFiles, type FileQuery, type FoundFile } from "../src/core/files";
import { runLocal, understands } from "../src/core/local";
import { initialState, Store } from "../src/core/store";
import { newTalk } from "../src/core/talk";
import type { ToolContext } from "../src/core/tools";

// Buradaki testler gerçek diske yazar; bilgisayar yoğunken uzun sürebilir.
vi.setConfig({ testTimeout: 30_000 });

/** 9 Aralık 2026 Çarşamba, 15.00 */
const NOW = new Date(2026, 11, 9, 15, 0);
const day = (n: number, h = 12) => new Date(2026, 11, 9 + n, h).getTime();
const wish = (text: string, shown = false) => fileWish(text, NOW, shown);

describe("dosya sözleri", () => {
  it.each([
    ["dünkü ödevi aç", "open"], ["Dünkü matematik ödevimi açar mısın?", "open"], ["son indirdiğim dosyayı aç", "open"], ["en son indirdiğim pdf'i aç", "open"],
    ["fatura.pdf'i aç", "open"], ["geçen haftaki sunumu aç", "open"], ["fizik sunumu dosyasını aç", "open"], ["son ekran görüntüsünü aç", "open"], ["masaüstündeki notlar dosyasını aç", "open"],
    ["en büyük dosyalarım", "list"], ["bugün indirdiğim dosyalar neler", "list"], ["dünkü dosyaları göster", "list"], ["indirilenlerdeki pdf dosyaları", "list"], ["geçen hafta değişen belgeler", "list"],
    ["çok yer kaplayan dosyalar", "list"], ["tarih ödevi nerede", "show"], ["kira sözleşmesini bul", "show"], ["notlar dosyasının klasörünü aç", "show"],
    ["dünkü ekran görüntülerini sil", "trash"], ["eski notlar dosyasını sil", "trash"], ["son indirdiğim dosyayı çöpe at", "trash"],
    ["tarih ödevini belgelere taşı", "move"], ["son ekran görüntüsünü masaüstüne al", "move"], ["fatura.pdf'i Faturalar klasörüne taşı", "move"],
    ["indirilenleri topla", "tidy"], ["indirilenler klasörünü düzenle", "tidy"], ["masaüstümü toparla", "tidy"], ["masaüstünü düzenler misin", "tidy"], ["resimlerimi türlerine göre ayır", "tidy"],
    ["eski kurulum dosyalarını sil", "installers"], ["indirilenler klasörünü aç", "place"], ["belgelerimi aç", "place"], ["müzik klasörünü aç", "place"], ["indirilenleri göster", "place"],
    ["masaüstünde Tatil adında bir klasör oluştur", "folder"], ["Okul diye yeni klasör aç", "folder"],
    ["düzenlemeyi geri al", "undo"], ["sildiğin dosyayı geri getir", "undo"], ["dosyaları eski yerine geri koy", "undo"],
    ["notlar dosyasının adını Yaz Notları yap", "rename"],
  ])("%s", (text, ask) => expect(wish(text)?.ask).toBe(ask));

  it.each([
    "discord'u aç", "dünkü haberleri göster", "dünkü maçı göster", "videoyu aç", "youtube'da son videoyu aç", "sohbeti sil", "hatırlatmaları sil", "oyun modunu sil", "masaüstünü göster", "takvimi aç",
    "yarın hava nasıl", "geçici dosyaları temizle", "çöp kutusunu boşalt", "bilgisayarımı temizle", "kayıt klasörünü aç", "müziği aç", "chrome'u ikinci ekrana taşı", "son sorumu sil", "ekranı aç", "son dakika haberleri",
    "dün ne yaptım", "bugün günlerden ne", "atatürk ne zaman doğdu", "ikincisini aç", "ışığı aç", "kamerayı aç", "2", "resim nedir", "ses dosyası nedir", "ödevim var mı",
  ])("dosya sözü değil: %s", (text) => expect(wish(text)).toBeNull());

  it.each([["ikincisini aç", 1], ["2", 1], ["2.", 1], ["üçüncü", 2], ["ilki", 0], ["sonuncusunu", -1], ["1 numarayı aç", 0]])("liste gösterildikten sonra: %s", (text, index) => expect(wish(text, true)).toMatchObject({ ask: "pick", index }));
  it("adıyla seçilir", () => expect(wish("matematik olanı aç", true)).toEqual({ ask: "pick", words: ["matematik"], verb: "open" }));

  it("adlar söylendiği gibi kalır", () => {
    expect(wish("masaüstünde Yaz Tatili adında bir klasör oluştur")).toEqual({ ask: "folder", place: "desktop", name: "Yaz Tatili" });
    expect(wish("belgelerde Işık Ödevleri diye bir klasör aç")).toEqual({ ask: "folder", place: "documents", name: "Işık Ödevleri" });
    expect(wish("fatura.pdf'i Şirket Faturaları klasörüne taşı")).toMatchObject({ ask: "move" });
    expect(wish("notlar dosyasının adını Yaz Notları yap")).toMatchObject({ name: "Yaz Notları", what: "notlar" });
  });

  it("zaman ve yer", () => {
    const q = (s: string): FileQuery => tarif(s, NOW).query;
    expect(q("dunku odevi")).toEqual({ words: ["odevi"], order: "new", from: day(-1, 0), to: day(0, 0) });
    expect(q("gecen haftaki pdf")).toEqual({ words: [], kinds: ["pdf"], order: "new", from: new Date(2026, 10, 30).getTime(), to: new Date(2026, 11, 7).getTime() });
    expect(q("uc gun onceki belgeler")).toMatchObject({ from: day(-3, 0), to: day(-2, 0) });
    expect(q("pazartesi gunku sunum")).toMatchObject({ from: day(-2, 0), to: day(-1, 0), kinds: ["slides"] });
    expect(q("indirilenlerdeki en buyuk dosyalar")).toEqual({ words: [], order: "big", place: "downloads" });
    expect(q("son indirdigim resim")).toEqual({ words: [], order: "new", place: "downloads", kinds: ["image"] });
  });
});

const file = (name: string, at: number, more: Partial<FoundFile> = {}): FoundFile => ({ id: name, name, kind: kindOf(name), place: "documents", inside: "", size: 1000, changed: at, made: at, ...more });

describe("en uygun dosya", () => {
  const files = [
    file("Matematik Ödevi.docx", day(-1)), file("matematik-odev-2.pdf", day(-10)), file("Kitap listesi.xlsx", day(-3)), file("IMG_2210.jpg", day(0), { place: "pictures", size: 9e6 }),
    file("rapor.pdf", day(-1), { inside: "Okul\\Fizik" }), file("Okul", day(-1), { kind: "folder" }),
  ];
  const names = (q: Partial<FileQuery>) => rank(files, { words: [], order: "new", ...q }).map((f) => f.name);
  it("ekler, tireler ve yumuşama", () => {
    expect(names({ words: ["odevimi"] })).toEqual(["Matematik Ödevi.docx", "matematik-odev-2.pdf"]);
    expect(names({ words: ["kitabi"] })).toEqual(["Kitap listesi.xlsx"]);
    expect(names({ words: ["fizik"] })).toEqual(["rapor.pdf"]);
    expect(names({ words: ["muzik"] })).toEqual([]);
  });
  it("gün, tür ve boyut", () => {
    expect(names({ from: day(-1, 0), to: day(0, 0), kinds: ["pdf"] })).toEqual(["rapor.pdf"]);
    expect(names({ order: "big" })[0]).toBe("IMG_2210.jpg");
    expect(names({ kinds: ["folder"] })).toEqual(["Okul"]);
    expect(names({})).not.toContain("Okul");
  });
});

// ---- Gerçek dosyalarla: yalnızca bu testin açtığı klasörde ----

let base = "", home = "", bin = "";
const seen: string[] = [];
const at = (...p: string[]) => path.join(home, ...p);
const put = async (full: string, days = 2, text = "içerik") => {
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, text);
  await utimes(full, Date.now() / 1000 - days * 86_400, Date.now() / 1000 - days * 86_400);
};
const names = async (dir: string) => (await readdir(dir)).sort();
/** Dosyaların doğum günü değiştirilemediğinden saat ileri alınır. */
const make = (ahead = 40) =>
  new UserFiles(
    () => ({ desktop: at("Desktop"), documents: at("Documents"), downloads: at("Downloads"), pictures: at("yok") }),
    {
      open: async (p) => (seen.push(`aç ${path.basename(p)}`), ""),
      reveal: (p) => void seen.push(`göster ${path.basename(p)}`),
      trash: async (p) => rename(p, path.join(bin, path.basename(p))),
      restore: async (list) => (await Promise.all(list.map((p) => rename(path.join(bin, path.basename(p)), p).then(() => p, () => "")))).filter(Boolean),
    },
    path.join(base, "kayit.json"), home, [path.join(base, "Windows")], () => Date.now() + ahead * 86_400_000,
  );

beforeEach(async () => {
  base = await mkdtemp(path.join(tmpdir(), "velmor-dosya-"));
  home = path.join(base, "Users", "Deniz");
  bin = path.join(base, "kutu");
  seen.length = 0;
  for (const d of [bin, at("Desktop"), at("Documents", "Okul"), at("Downloads"), path.join(base, "Users", "Baska", "Documents"), path.join(base, "Windows")]) await mkdir(d, { recursive: true });
});
afterEach(() => rm(base, { recursive: true, force: true }));
const all: FileQuery = { words: [], order: "new" };

describe("dosyaların sınırı", () => {
  it("disk kökü, Windows ve başka kullanıcı klasörü kapalı", () => {
    if (process.platform !== "win32") return;
    const h = "C:\\Users\\Deniz", sys = ["C:\\Windows", "C:\\Program Files"];
    expect(["C:\\", "C:\\Windows", "C:\\Windows\\Temp\\a", "C:\\Program Files\\x", "C:\\Users", "C:\\Users\\Deniz", "C:\\Users\\Baska\\Documents", "C:\\Users\\Deniz2\\Documents"].map((x) => safeRoot(x, h, sys))).toEqual(Array(8).fill(false));
    expect(["C:\\Users\\Deniz\\Documents", "C:\\Users\\Deniz\\OneDrive\\Belgeler", "E:\\Belgeler\\Okul"].map((x) => safeRoot(x, h, sys))).toEqual([true, true, true]);
  });
  it("adlar", () => {
    expect([" Tatil. ", "Yaz 2026"].map(safeName)).toEqual(["Tatil", "Yaz 2026"]);
    expect(["..", "a\\b", "a/b", "con", "NUL.txt", "a:b", "", "x".repeat(130), "fatura\u202efdp.exe"].map(safeName)).toEqual(Array(9).fill(null));
  });
  it("bağlantının arkasına ve gizli klasörlere bakılmaz", async () => {
    await put(path.join(base, "Users", "Baska", "Documents", "gizli.pdf"));
    await symlink(path.join(base, "Users", "Baska", "Documents"), at("Documents", "Kısayol"), "junction");
    await put(at("Documents", ".git", "config.txt"));
    await put(at("Documents", "Okul", "ders.pdf"));
    expect((await make().find(all)).files.map((f) => f.name)).toEqual(["ders.pdf"]);
  });
  it("numarası verilmemiş ya da klasör dışına çıkmış dosyaya dokunulmaz", async () => {
    const f = make();
    expect(await f.open("d1")).toBe("gone");
    expect(await f.open(at("Documents"))).toBe("gone");
    expect((await f.plan({ do: "trash", ids: [path.join(base, "Users")] })).problem).toBe("gone");
    await put(at("Documents", "ders.pdf"));
    const { files } = await f.find(all);
    await rm(at("Documents"), { recursive: true });
    await symlink(path.join(base, "Users", "Baska", "Documents"), at("Documents"), "junction");
    await put(path.join(base, "Users", "Baska", "Documents", "ders.pdf"));
    expect(await f.open(files[0]!.id)).toBe("gone");
  });
  it("program ve betik çalıştırılmaz, klasöründe gösterilir", async () => {
    for (const n of ["kur.exe", "a.bat", "b.ps1", "c.js", "d.lnk", "e.docm", "f.pdf"]) await put(at("Downloads", n));
    const f = make();
    for (const x of (await f.find(all)).files) await f.open(x.id);
    expect(seen.filter((x) => x.startsWith("aç"))).toEqual(["aç f.pdf"]);
    expect(seen.filter((x) => x.startsWith("göster"))).toHaveLength(6);
  });
});

describe("toplama, taşıma, silme ve geri alma", () => {
  it("indirilenler türüne göre ayrılır, geri alınca eskisi gibi olur", async () => {
    for (const n of ["a.pdf", "b.docx", "c.jpg", "d.png", "tek.mp3", "yarim.crdownload", "bilinmez.xyz", "kisayol.lnk", ".gizli.pdf"]) await put(at("Downloads", n));
    await mkdir(at("Downloads", "Klasörüm"));
    const before = await names(at("Downloads"));
    const f = make();
    const plan = await f.plan({ do: "tidy", place: "downloads" });
    expect(plan).toMatchObject({ count: 4, groups: [{ to: "Belgeler", count: 2 }, { to: "Resimler", count: 2 }] });
    expect(await names(at("Downloads"))).toEqual(before); // yalnızca gösterdi
    expect(await f.apply(plan.id)).toEqual({ done: 4, left: 0 });
    expect(await names(at("Downloads", "Belgeler"))).toEqual(["a.pdf", "b.docx"]);
    expect(await names(at("Downloads"))).toEqual([".gizli.pdf", "Belgeler", "Klasörüm", "Resimler", "bilinmez.xyz", "kisayol.lnk", "tek.mp3", "yarim.crdownload"].sort());
    expect(await f.apply(plan.id)).toEqual({ done: 0, left: 0 }); // aynı plan ikinci kez yapılmaz
    // Velmor kapanıp açılsa da geri alınabilir.
    expect(await make().undo()).toEqual({ done: 4, left: 0 });
    expect(await names(at("Downloads"))).toEqual(before);
  });
  it("bir an tutulan dosyada hemen vazgeçilmez, gerçek engelde vazgeçilir", async () => {
    const failing = (code: string, times: number) => {
      let n = 0;
      return { work: async () => { if (n++ < times) throw Object.assign(new Error(code), { code }); return n; }, tries: () => n };
    };
    expect(await patient(failing("EBUSY", 2).work)).toBe(3);
    const open = failing("EPERM", 9), gone = failing("ENOENT", 9);
    await expect(patient(open.work)).rejects.toThrow("EPERM");
    await expect(patient(gone.work)).rejects.toThrow("ENOENT");
    expect([open.tries(), gone.tries()]).toEqual([3, 1]);
  });
  it("az önce inen dosya yerinde kalır", async () => {
    for (const n of ["a.pdf", "b.pdf"]) await put(at("Downloads", n), 0);
    expect((await make(0).plan({ do: "tidy", place: "downloads" })).count).toBe(0);
  });
  it("üzerine yazılmaz: aynı adlıya numara verilir", async () => {
    await put(at("Downloads", "not.txt"), 2, "yeni");
    await put(at("Documents", "not.txt"), 2, "eski");
    const f = make();
    const id = (await f.find({ ...all, place: "downloads" })).files[0]!.id;
    await f.apply((await f.plan({ do: "move", ids: [id], to: "documents" })).id);
    expect(await readFile(at("Documents", "not.txt"), "utf8")).toBe("eski");
    expect(await readFile(at("Documents", "not (2).txt"), "utf8")).toBe("yeni");
    // Eski yerine bu arada başka bir dosya geldiyse geri alma da üzerine yazmaz.
    await put(at("Downloads", "not.txt"), 1, "başkası");
    expect(await f.undo()).toEqual({ done: 0, left: 1 });
    expect(await readFile(at("Downloads", "not.txt"), "utf8")).toBe("başkası");
  });
  it("gösterildikten sonra değişen dosyaya dokunulmaz", async () => {
    await put(at("Documents", "tez.docx"));
    const f = make();
    const plan = await f.plan({ do: "trash", ids: [(await f.find(all)).files[0]!.id] });
    await writeFile(at("Documents", "tez.docx"), "yeni yazılanlar");
    expect(await f.apply(plan.id)).toEqual({ done: 0, left: 1 });
    expect(await names(at("Documents"))).toContain("tez.docx");
  });
  it("silinen kutuya gider ve geri gelir", async () => {
    await put(at("Documents", "Okul", "tez.docx"));
    const f = make();
    const { files } = await f.find({ ...all, words: ["tez"] });
    await f.apply((await f.plan({ do: "trash", ids: files.map((x) => x.id) })).id);
    expect([await names(at("Documents", "Okul")), await names(bin)]).toEqual([[], ["tez.docx"]]);
    expect(await f.last()).toMatchObject({ do: "trash", name: "tez.docx", count: 1 });
    expect(await f.undo()).toEqual({ done: 1, left: 0 });
    expect(await names(at("Documents", "Okul"))).toEqual(["tez.docx"]);
    expect(await f.last()).toBeNull();
  });
  it("klasör açma, adıyla klasöre taşıma, ad değiştirme", async () => {
    await put(at("Downloads", "fatura.pdf"));
    const f = make();
    await f.apply((await f.plan({ do: "folder", place: "documents", name: "Faturalar" })).id);
    expect((await f.plan({ do: "folder", place: "documents", name: "Faturalar" })).problem).toBe("taken");
    const id = async () => (await f.find({ ...all, words: ["fatura"], kinds: ["pdf"] })).files[0]!.id;
    await f.apply((await f.plan({ do: "move", ids: [await id()], to: "documents", folder: "faturalar" })).id);
    expect(await names(at("Documents", "Faturalar"))).toEqual(["fatura.pdf"]);
    const plan = await f.plan({ do: "rename", id: await id(), name: "Aralık faturası" });
    expect(plan.names).toEqual(["Aralık faturası.pdf"]);
    await f.apply(plan.id);
    expect(await names(at("Documents", "Faturalar"))).toEqual(["Aralık faturası.pdf"]);
    expect((await f.plan({ do: "rename", id: (await f.find({ ...all, words: ["aralik"] })).files[0]!.id, name: "../kac" })).problem).toBe("name");
    await f.undo();
    await f.undo();
    await f.undo();
    expect([await names(at("Downloads")), await names(at("Documents"))]).toEqual([["fatura.pdf"], ["Okul"]]);
  });
  it("yalnızca bir aydan eski kurulum dosyaları", async () => {
    await put(at("Downloads", "eski.exe"), 60);
    await put(at("Downloads", "not.pdf"), 60);
    expect((await make().plan({ do: "installers" })).names).toEqual(["eski.exe"]);
    expect((await make(3).plan({ do: "installers" })).count).toBe(0); // bilgisayara bir ay önce gelmemiş
  });
});

describe("konuşarak", () => {
  const setup = async (yes = true) => {
    const store = new Store("desktop", { getItem: () => null, setItem: () => {} });
    store.state = initialState("desktop");
    const asked: string[] = [];
    const tools: ToolContext = {
      store, say: () => {}, sleep: async () => {}, get: async () => Promise.reject(new Error("yok")), act: async (a) => (seen.push(a.type), { ok: true, message: "" }),
      confirm: async (q, lines) => (asked.push([q, ...(lines ?? [])].join("|")), yes), files: make(), desk: {},
    };
    const ctx = { tools, apps: ["Google Chrome"], alone: true, talk: newTalk() };
    return { asked, ctx, say: (text: string) => runLocal(text, ctx) };
  };
  it("tek uyan açılır; birden çoksa sorulur ve sırasıyla seçilir", async () => {
    await put(at("Documents", "Okul", "Tarih ödevi.docx"));
    await put(at("Documents", "Fizik ödevi.docx"), 3);
    const v = await setup();
    expect(await v.say("fizik ödevini aç")).toMatch(/“Fizik ödevi\.docx” açılıyor/);
    const list = (await v.say("ödev dosyasını aç"))!;
    expect(list).toMatch(/2 dosya:\n1\. .*\n2\. .*\nHangisini açayım/);
    const second = /2\. (.+?) \(/.exec(list)![1];
    seen.length = 0;
    await v.say("ikincisini aç");
    expect(seen).toEqual([`aç ${second}`]);
  });
  it("silmeden önce sorar, hayır denince dokunmaz; geri al getirir", async () => {
    await put(at("Documents", "eski notlar.txt"));
    const no = await setup(false);
    expect(await no.say("notlar dosyasını sil")).toMatch(/dokunmadım/);
    expect(no.asked[0]).toMatch(/“eski notlar\.txt” silinsin mi\? Geri Dönüşüm Kutusu'na gider\.\|Belgeler/);
    expect(await names(at("Documents"))).toContain("eski notlar.txt");
    const v = await setup();
    expect(await v.say("notlar dosyasını sil")).toMatch(/Geri Dönüşüm Kutusu'nda/);
    expect(await names(at("Documents"))).toEqual(["Okul"]);
    expect(await v.say("geri al")).toMatch(/1 dosya eski yerinde/);
    expect(await names(at("Documents"))).toContain("eski notlar.txt");
  });
  it("sözü denemek hiçbir şeyi değiştirmez", async () => {
    await put(at("Documents", "notlar.txt"));
    const v = await setup();
    for (const s of ["notlar dosyasını sil", "indirilenleri topla", "masaüstünde Tatil adında bir klasör oluştur", "notlar dosyasını aç"]) expect(await understands(s, v.ctx)).toBe(true);
    expect([v.asked, seen, await names(at("Documents")), await names(at("Desktop"))]).toEqual([[], [], ["Okul", "notlar.txt"], []]);
  });
  it("adı uymazsa o günün belgeleri gösterilir", async () => {
    await put(at("Documents", "Belge1.docx"), 1);
    const v = await setup();
    const now = Date.now();
    expect(await tellFiles(fileWish("dünkü ödevi aç", new Date(now))!, v.ctx.tools, (s) => `${s}.`, now)).toMatch(/Bu adda bir dosya yok; o günün belgeleri: *\n1\. Belge1\.docx/);
    expect(await stat(at("Documents", "Belge1.docx"))).toBeTruthy();
  });
});
