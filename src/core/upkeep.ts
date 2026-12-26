import { fold } from "./text";
import type { Store } from "./store";

/**
 * Bilgisayar bakımı: çok yer kaplayan programlar, belleği dolduranlar, başlangıçta açılanlar, geçici dosyalar, çöp kutusu.
 * Önce ne kadar yer açılacağı söylenir; sorulmadan hiçbir şey silinmez, kapatılmaz. Program kaldırmaz.
 */
export interface Program {
  name: string;
  /** Bayt */
  size: number;
}
export interface Startup {
  /** Kayıttaki adı; değiştirirken bununla bulunur. */
  id: string;
  name: string;
  on: boolean;
  /** Bütün kullanıcılar için kurulu: yönetici izni gerektiğinden yalnızca Windows ayarlarından değişir. */
  locked: boolean;
}
export interface Junk {
  /** Bayt */
  size: number;
  count: number;
}
export interface Upkeep {
  programs(): Promise<Program[]>;
  memory(): Promise<Program[]>;
  startup(): Promise<Startup[]>;
  setStartup(id: string, on: boolean): Promise<boolean>;
  /** 7 gündür dokunulmamış geçici dosyalar; hiçbir şey silmez. */
  temp(): Promise<Junk>;
  /** Yalnızca son `temp()` ile bulunanları siler; silinen kadarını döndürür. */
  cleanTemp(): Promise<Junk>;
  bin(): Promise<Junk>;
  emptyBin(): Promise<boolean>;
  /** Windows ayarlarının sayfası */
  open(page: "apps" | "startup"): Promise<void>;
}

export type UpkeepWish =
  | { ask: "programs" | "memory" | "startup" | "temp" | "cleanTemp" | "bin" | "emptyBin" | "all" | "openApps" | "openStartup" }
  | { ask: "startupOff" | "startupOn"; name: string };

const PROGRAM = "(?:program|uygulama|oyun)(?:lar|lari|larim|larimi)?";
const TEMP = "(?:gecici|temp|gereksiz|cop) dosya(?:lar|lari|larimi|larim|larin)?";
const BIN = "(?:geri donusum|cop) kutu(?:su|sunu|sunda|mu|yu)?";
const WIPE = "(?:temizle|sil|kaldir|bosalt|temizler|siler)(?: (?:misin|misiniz))?";

/** "Çok yer kaplayan programlar", "başlangıçta ne açılıyor", "geçici dosyaları temizle", "bilgisayar bakımı yap" */
export function upkeepWish(text: string): UpkeepWish | null {
  const t = fold(text).replace(/^(?:lutfen|hadi|simdi|bana|bilgisayarimda|bilgisayarda|bilgisayarimdaki|bilgisayardaki) /, "").replace(/ (?:lutfen|hemen|acaba)$/, "");
  const is = (re: string) => new RegExp(`^(?:${re})$`).test(t);
  if (is(`${TEMP} ${WIPE}`)) return { ask: "cleanTemp" };
  if (is(`${TEMP}(?: (?:ne kadar(?: yer (?:kapliyor|tutuyor|kapliyo))?|kac (?:gb|gigabayt|mb)|var mi|goster|bak|boyutu))?`)) return { ask: "temp" };
  if (is(`${BIN} ${WIPE}`)) return { ask: "emptyBin" };
  if (is(`${BIN}(?: (?:ne kadar(?: (?:dolu|yer kapliyor))?|ne var|dolu mu|bos mu|kac (?:gb|mb)))?`)) return { ask: "bin" };
  if (is(`(?:yuklu|kurulu) ${PROGRAM} (?:ac|ayarlarini ac)|${PROGRAM} kaldirma (?:ekranini|sayfasini) ac`)) return { ask: "openApps" };
  if (is(`baslangic (?:ayarlarini|uygulamalarini|programlarini) ac`)) return { ask: "openStartup" };
  if (is(`(?:en )?cok (?:yer|alan) (?:kaplayan|tutan|kullanan)(?:lar)?(?: ${PROGRAM})?(?: (?:ne|neler|hangileri|hangisi|goster|listele|bul|soyle))?|(?:en )?(?:cok yeri?|cok alani?) (?:ne|hangi ${PROGRAM}|hangisi|kim) (?:kapliyor|tutuyor|kullaniyor)|(?:hangi ${PROGRAM}|ne|neler) (?:en )?cok (?:yer|alan) (?:kapliyor|tutuyor|kullaniyor)|en buyuk ${PROGRAM}(?: (?:ne|neler|hangileri|hangisi|goster))?|disk(?:i|imi|te)? (?:ne|neler|hangi ${PROGRAM}) (?:dolduruyor|kapliyor)`)) return { ask: "programs" };
  if (is(`(?:en )?cok (?:bellek|ram|hafiza|bellegi) (?:kullanan|yiyen|harcayan)(?:lar)?(?: ${PROGRAM})?(?: (?:ne|neler|hangileri|hangisi|goster|listele))?|(?:ramimi|rami|ram|bellegi|bellegimi) (?:ne|neler|hangi ${PROGRAM}|kim) (?:dolduruyor|yiyor|kullaniyor)|(?:hangi ${PROGRAM}|ne) (?:en )?cok (?:bellek|ram) (?:kullaniyor|yiyor|harciyor)|(?:bilgisayari|bilgisayarimi|pcyi|bilgisayar) (?:ne|neler|hangi ${PROGRAM}) (?:yavaslatiyor|kastiriyor|yoruyor)|(?:(?:bu )?(?:bilgisayar|laptop|pc)\\w* (?:neden|niye|nicin)|(?:neden|niye|nicin) (?:bu )?(?:bilgisayar|laptop|pc)\\w*) (?:(?:bu kadar|boyle|cok) )?(?:yavas\\w*|kasiyor|donuyor|agir\\w*)`)) return { ask: "memory" };
  const start = "(?:baslangicta|acilista|bilgisayar acilinca|bilgisayar acilirken|windows acilinca|windowsla)";
  if (is(`${start} (?:(?:otomatik|kendiliginden) )?(?:(?:hangi ${PROGRAM}|ne|neler) (?:aciliyor|calisiyor|basliyor)|(?:acilan|calisan|baslayan)(?:lar|lari)?(?: ${PROGRAM})?(?: (?:ne|neler|hangileri|goster|listele|soyle))?)|baslangic (?:${PROGRAM}|ogeleri|listesi)(?: (?:ne|neler|goster|listele))?`)) return { ask: "startup" };
  const off = new RegExp(`^(.+?)(?:'?(?:[yn]?[iu]))? (?:baslangictan|acilistan) (?:kaldir|cikar|sil|kapat)$|^(.+?) ${start} (?:acilmasin|calismasin|baslamasin)$`).exec(t);
  if (off) return { ask: "startupOff", name: (off[1] ?? off[2])! };
  const on = new RegExp(`^(.+?)(?:'?(?:[yn]?[iu]))? baslangica (?:ekle|geri ekle|koy)$|^(.+?) ${start} (?:acilsin|calissin|baslasin)$`).exec(t);
  if (on) return { ask: "startupOn", name: (on[1] ?? on[2])! };
  if (is(`(?:bilgisayar(?:in|imin)?|pc) bakimi?(?:ni)?(?: (?:yap|baslat))?|bakim yap|(?:bilgisayari|bilgisayarimi|pcyi|diski) (?:temizle|toparla|rahatlat|hizlandir)|(?:diskte |bilgisayarda )?yer ac|nasil yer acarim|diskim? dol(?:u|du)`)) return { ask: "all" };
  return null;
}

export function bytes(n: number): string {
  const [v, unit] = n >= 1e12 ? [n / 1024 ** 4, "TB"] : n >= 1024 ** 3 * 0.95 ? [n / 1024 ** 3, "GB"] : n >= 1024 ** 2 * 0.95 || !n ? [n / 1024 ** 2, "MB"] : [Math.max(1, n / 1024), "KB"];
  return `${v >= 10 || unit === "MB" || unit === "KB" ? Math.round(v) : v.toLocaleString("tr-TR", { maximumFractionDigits: 1 })} ${unit}`;
}
const listed = (list: Program[], n: number) => list.slice(0, n).map((p) => `${p.name} ${bytes(p.size)}`).join(", ");

/** Aynı ada en çok benzeyen başlangıç öğesi: "discord'u" → "Discord" */
export function findStartup(list: Startup[], name: string): Startup | undefined {
  const want = fold(name).replace(/'.*$/, "").replace(/ (?:uygulamasi|programi)n?i?$/, "");
  const names = list.map((x) => ({ x, n: fold(x.name) }));
  return (names.find((c) => c.n === want) ?? names.find((c) => c.n.startsWith(want)) ?? names.find((c) => want.length > 2 && (` ${c.n}`.includes(` ${want}`) || want.startsWith(c.n) && c.n.length > 2)))?.x;
}

export interface UpkeepContext {
  store: Store;
  upkeep?: Upkeep;
  confirm(question: string): Promise<boolean>;
  say(text: string): void;
}

export async function tellUpkeep(wish: UpkeepWish, ctx: UpkeepContext, sir: (s: string) => string): Promise<string> {
  const pc = ctx.upkeep;
  if (!pc) return "Bilgisayar bakımını yalnızca bilgisayardaki Velmor yapabilir.";
  switch (wish.ask) {
    case "openApps":
    case "openStartup":
      await pc.open(wish.ask === "openApps" ? "apps" : "startup");
      return sir("Windows ayarlarını açtım");
    case "programs": {
      const list = await pc.programs();
      return list.length ? `En çok yer kaplayanlar: ${listed(list, 6)}. ${sir("Birini kaldırmak isterseniz “yüklü uygulamaları aç” deyin; kaldırmayı ben yapmıyorum")}` : sir("Programların boyutunu Windows vermiyor");
    }
    case "memory": {
      const list = await pc.memory();
      return `Şu an en çok bellek kullananlar: ${listed(list, 5)}. ${sir("Kullanmadığınız varsa adını söyleyip “kapat” diyebilirsiniz")}`;
    }
    case "startup": {
      const list = await pc.startup();
      const on = list.filter((x) => x.on);
      if (!on.length) return sir("Başlangıçta açılan bir program bulamadım");
      const mine = on.find((x) => !x.locked);
      return `Bilgisayar açılınca ${on.length} program başlıyor: ${on.map((x) => x.name).join(", ")}. ${sir(mine ? `İstemediğiniz olursa “${mine.name} başlangıçta açılmasın” gibi söyleyin` : "Değiştirmek için “başlangıç ayarlarını aç” deyin")}`;
    }
    case "startupOff":
    case "startupOn": {
      const on = wish.ask === "startupOn";
      const list = await pc.startup();
      const found = findStartup(list, wish.name);
      if (!found) return sir(on ? "Bu programı başlangıç listesinde bulamadım; ilk kez eklemek için programın kendi ayarına bakın" : `Başlangıçta açılanlar arasında bunu bulamadım. Açılanlar: ${list.filter((x) => x.on).map((x) => x.name).join(", ") || "yok"}`);
      if (found.on === on) return sir(`${found.name} zaten başlangıçta ${on ? "açılıyor" : "açılmıyor"}`);
      if (found.locked) return sir(`${found.name} bütün kullanıcılar için kurulu, onu yalnızca Windows ayarlarından değiştirebilirsiniz. “Başlangıç ayarlarını aç” derseniz açarım`);
      if (!(await ctx.confirm(`${found.name} bilgisayar açılınca ${on ? "kendiliğinden açılsın" : "artık açılmasın"} mı? Program silinmez, sonra geri alabilirsiniz.`))) return sir("Tamam, değiştirmedim");
      return sir((await pc.setStartup(found.id, on)) ? `${found.name} artık başlangıçta ${on ? "açılacak" : "açılmayacak"}` : "Windows buna izin vermedi");
    }
    case "temp":
    case "cleanTemp": {
      if (wish.ask === "cleanTemp") ctx.say(sir("Geçici dosyalara bakıyorum"));
      const found = await pc.temp();
      if (found.size < 10 * 1024 ** 2) return sir("Silinecek kayda değer geçici dosya yok");
      if (wish.ask === "temp") return `Geçici dosyaları silmek ${bytes(found.size)} yer açar. ${sir("“Geçici dosyaları temizle” derseniz silmeden önce yine sorarım")}`;
      if (!(await ctx.confirm(`Geçici dosyalar silinsin mi? ${bytes(found.size)} yer açılır (${found.count.toLocaleString("tr-TR")} öge). Hepsi 7 gündür kullanılmamış. Geri alınamaz.`))) return sir("Tamam, silmedim");
      const gone = await pc.cleanTemp();
      const left = found.count - gone.count;
      return sir(`${bytes(gone.size)} yer açtım${left > 0 ? `. Kullanımda olan ${left.toLocaleString("tr-TR")} ögeye dokunmadım` : ""}`);
    }
    case "bin":
    case "emptyBin": {
      const found = await pc.bin();
      if (!found.count) return sir("Geri dönüşüm kutusu boş");
      const what = `${found.count.toLocaleString("tr-TR")} öge, ${bytes(found.size)}`;
      if (wish.ask === "bin") return sir(`Geri dönüşüm kutusunda ${what} var. Boşaltmak için “çöp kutusunu boşalt” deyin`);
      if (!(await ctx.confirm(`Geri dönüşüm kutusu boşaltılsın mı? ${what} kalıcı olarak silinir, geri alınamaz.`))) return sir("Tamam, boşaltmadım");
      return sir((await pc.emptyBin()) ? `Geri dönüşüm kutusunu boşalttım, ${bytes(found.size)} yer açıldı` : "Windows buna izin vermedi");
    }
    case "all": {
      ctx.say(sir("Bakıyorum"));
      const [programs, startup, temp, bin, memory] = await Promise.all([
        pc.programs().catch(() => []), pc.startup().catch(() => []), pc.temp().catch(() => null), pc.bin().catch(() => null), pc.memory().catch(() => []),
      ]);
      const on = startup.filter((x) => x.on);
      const parts = [
        temp && temp.size >= 10 * 1024 ** 2 ? `Geçici dosyalar silinirse ${bytes(temp.size)} yer açılır.` : temp ? "Geçici dosyalar temiz." : "",
        bin?.count ? `Geri dönüşüm kutusunda ${bytes(bin.size)} var.` : "",
        programs.length ? `En büyük programlar: ${listed(programs, 3)}.` : "",
        memory.length ? `En çok bellek kullananlar: ${listed(memory, 3)}.` : "",
        on.length ? `Başlangıçta ${on.length} program açılıyor.` : "",
      ].filter(Boolean);
      return `${parts.join(" ")} ${sir("Hiçbir şeye dokunmadım. “Geçici dosyaları temizle”, “çöp kutusunu boşalt” ya da “başlangıçta neler açılıyor” diyebilirsiniz")}`;
    }
  }
}
