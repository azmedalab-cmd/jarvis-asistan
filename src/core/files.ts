import { locale, t } from "../i18n";
import { mark } from "../i18n/mark";
import { spokenNumber } from "./numbers";
import { fold } from "./text";
import type { Desk } from "./tools";
import { num, size } from "./wording";

/**
 * Dosyaları bulma, açma, taşıma, silme ve klasör toplama. Yalnızca kullanıcının altı klasörüne bakılır (`electron/files.ts`).
 * Dosya yolu arayüze hiç gelmez: ana süreç her dosyaya bir numara verir, istekler bu numarayla yapılır.
 * Taşımadan ve silmeden önce ne olacağı gösterilip sorulur; silinen Geri Dönüşüm Kutusu'na gider; hepsi geri alınabilir.
 */
export type Folder = "desktop" | "documents" | "downloads" | "pictures" | "videos" | "music";
export type FileKind = "pdf" | "doc" | "sheet" | "slides" | "text" | "image" | "video" | "audio" | "archive" | "installer" | "shortcut" | "folder" | "other";

export interface FileQuery {
  /** Adında geçmesi istenen sözler, sadeleştirilmiş */
  words: string[];
  kinds?: FileKind[];
  /** Ekran görüntüsü aranıyor */
  shot?: boolean;
  place?: Folder;
  /** Bu aralıkta değişen ya da gelen (ms) */
  from?: number;
  to?: number;
  order: "new" | "big";
}
export interface FoundFile {
  id: string;
  name: string;
  kind: FileKind;
  place: Folder;
  /** Klasörün içindeki alt klasör; en üstteyse boş */
  inside: string;
  size: number;
  /** Son değiştiği ve bu bilgisayara geldiği an (ms) */
  changed: number;
  made: number;
}
export interface Found {
  files: FoundFile[];
  total: number;
}

export type FileOrder =
  | { do: "tidy"; place: Folder }
  | { do: "installers" }
  | { do: "move"; ids: string[]; to: Folder; folder?: string }
  | { do: "trash"; ids: string[] }
  | { do: "rename"; id: string; name: string }
  | { do: "folder"; place: Folder; name: string };

/** Yapılacakların önceden gösterilen hâli; hiçbir şey değişmemiştir. */
export interface FilePlan {
  id: string;
  /** Dosya sayısı; 0 ise yapacak bir şey yok */
  count: number;
  size: number;
  /** Klasöre göre: nereye, kaç dosya */
  groups: { to: string; count: number }[];
  names: string[];
  /** Yapılamıyorsa nedeni */
  problem?: "name" | "taken" | "gone" | "folder" | "disk";
}
/** Geri alınabilecek iş. `name`: tek dosyanın ya da klasörün adı, toplamada klasörün anahtarı */
export interface LastJob {
  do: FileOrder["do"];
  name: string;
  count: number;
  at: number;
}
export interface FileHands {
  find(query: FileQuery): Promise<Found>;
  /** "shown": çalıştırılabilir dosya açılmaz, klasöründe gösterilir. */
  open(id: string): Promise<"open" | "shown" | "gone" | "failed">;
  reveal(id: string): Promise<boolean>;
  openPlace(place: Folder): Promise<boolean>;
  plan(order: FileOrder): Promise<FilePlan>;
  /** Yalnızca gösterilen planı yapar. */
  apply(plan: string): Promise<{ done: number; left: number }>;
  /** Geri alınabilecek son iş */
  last(): Promise<LastJob | null>;
  undo(): Promise<{ done: number; left: number }>;
}

/** Az önce gösterilen liste: "ikincisini aç" */
export interface Shown {
  files: FoundFile[];
  verb: "open" | "show" | "trash" | "move";
  to?: { place: Folder; folder?: string };
  at: number;
}

export const FOLDER_NAMES: Record<Folder, string> = { desktop: mark("Masaüstü"), documents: mark("Belgeler"), downloads: mark("İndirilenler"), pictures: mark("Resimler"), videos: mark("Videolar"), music: mark("Müzik") };
const AT: Record<Folder, string> = { desktop: mark("Masaüstünde"), documents: mark("Belgeler'de"), downloads: mark("İndirilenler'de"), pictures: mark("Resimler'de"), videos: mark("Videolar'da"), music: mark("Müzik'te") };
const TO: Record<Folder, string> = { desktop: mark("Masaüstüne"), documents: mark("Belgeler'e"), downloads: mark("İndirilenler'e"), pictures: mark("Resimler'e"), videos: mark("Videolar'a"), music: mark("Müzik'e") };

const EXTENSIONS: Record<Exclude<FileKind, "folder" | "other">, string> = {
  pdf: "pdf",
  doc: "doc docx odt rtf pages epub",
  sheet: "xls xlsx ods csv numbers",
  slides: "ppt pptx odp key pps ppsx",
  text: "txt md log",
  image: "jpg jpeg png gif webp bmp heic heif tif tiff svg avif psd",
  video: "mp4 mkv mov avi webm m4v wmv mpg mpeg",
  audio: "mp3 wav flac m4a ogg aac wma opus",
  archive: "zip rar 7z tar gz tgz",
  installer: "exe msi msix appx msixbundle appxbundle",
  shortcut: "lnk url",
};
const KIND_OF = new Map(Object.entries(EXTENSIONS).flatMap(([kind, list]) => list.split(" ").map((x) => [x, kind as FileKind] as const)));
export const extensionOf = (name: string): string => /[^.\s]\.([a-z0-9]{1,12})$/i.exec(name)?.[1]!.toLowerCase() ?? "";
export const kindOf = (name: string): FileKind => KIND_OF.get(extensionOf(name)) ?? "other";
const PAPERS: FileKind[] = ["pdf", "doc", "sheet", "slides", "text"];

/** Klasör toplanırken türlerin gittiği alt klasör (adı o anki dilde açılır); yazılmayan tür yerinde kalır. */
export const GROUPS: Partial<Record<FileKind, string>> = {
  pdf: mark("Belgeler"), doc: mark("Belgeler"), sheet: mark("Belgeler"), slides: mark("Belgeler"), text: mark("Belgeler"),
  image: mark("Resimler"), video: mark("Videolar"), audio: mark("Sesler"), archive: mark("Arşivler"), installer: mark("Kurulum dosyaları"),
};

// ---- Dosya adı eşleştirme ----

const SUFFIXES = "larimdaki lerimdeki larimizi lerimizi larimi lerimi larini lerini larin lerin lari leri lar ler imdaki imdeki umdaki daki deki dan den da de imi umu ini unu im um in un yi yu ni nu si su ya ye na ne i u e a m".split(" ");
/** Sözün ekleri atılmış hâlleri: "ödevimi" → "odevimi", "odev"; "kitabı" → "kitab", "kitap" */
function forms(word: string): string[] {
  const out = new Set([word]);
  for (const s of SUFFIXES) if (word.endsWith(s) && word.length - s.length >= 3) out.add(word.slice(0, -s.length));
  for (const f of [...out]) {
    const hard = { b: "p", d: "t", g: "k" }[f.at(-1)!];
    if (hard && f !== word) out.add(f.slice(0, -1) + hard);
  }
  return [...out];
}

/** 3: sözün kendisi (ekleri farklı olabilir), 2: böyle başlayan bir ad, 1: klasörünün adı ya da bir harf farkı, 0: yok */
function hit(word: string, name: string[], folder: string[]): number {
  const all = forms(word);
  const near = name.filter((t) => all.some((f) => f.length >= 3 && t.startsWith(f)));
  if (near.some((t) => forms(t).some((f) => all.includes(f)))) return 3;
  if (near.length) return 2;
  return folder.some((t) => all.some((f) => f.length >= 3 && t.startsWith(f))) ? 1 : 0;
}

const SHOT = /screenshot|ekran (?:goruntusu|alintisi|resmi)|bildschirmfoto|snipping|screen shot/;

/** Aranana uyanlar, en uygunu önce */
export function rank<T extends Omit<FoundFile, "id">>(files: T[], q: FileQuery): T[] {
  const scored: { x: T; score: number }[] = [];
  for (const x of files) {
    if (q.place && x.place !== q.place) continue;
    if (q.kinds && !q.kinds.includes(x.kind)) continue;
    if (!q.kinds && x.kind === "folder" && !q.words.length) continue;
    const inTime = (at: number) => at >= (q.from ?? -Infinity) && at < (q.to ?? Infinity);
    if (!inTime(x.changed) && !inTime(x.made)) continue;
    if (q.shot && !SHOT.test(`${fold(x.name)} ${fold(x.inside)}`)) continue;
    const name = fold(x.name).split(" "), folder = fold(x.inside).split(" ").filter(Boolean);
    const hits = q.words.map((w) => hit(w, name, folder));
    if (hits.some((h) => !h)) continue;
    scored.push({ x, score: hits.reduce((n, h) => n + h, 0) });
  }
  const when = (x: T) => Math.max(x.changed, x.made);
  return scored.sort((a, b) => b.score - a.score || (q.order === "big" ? b.x.size - a.x.size : when(b.x) - when(a.x))).map((s) => s.x);
}

// ---- Söz ----

export type FileWish =
  | { ask: "open" | "show" | "list" | "trash"; query: FileQuery; what: string; first?: boolean }
  | { ask: "move"; query: FileQuery; what: string; to: Folder; folder?: string }
  | { ask: "rename"; query: FileQuery; what: string; name: string }
  | { ask: "place" | "tidy"; place: Folder }
  | { ask: "folder"; place: Folder; name: string }
  | { ask: "installers" | "undo" }
  | { ask: "pick"; index?: number; words?: string[]; verb?: "open" | "show" | "trash" };

/** Harfleri sadeleştirir ama uzunluğu değiştirmez: bulunan yer, yazının aslından kesilebilir. */
const LETTERS: Record<string, string> = { ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u", â: "a", î: "i", û: "u", ä: "a", "’": "'", "`": "'" };
const flat = (text: string): string => [...text.toLocaleLowerCase("tr")].map((c) => LETTERS[c] ?? c).join("");

const PLACES: [Folder, string][] = [
  ["desktop", "masa ?ustu\\w*"],
  ["downloads", "indirilen(?:ler)?\\w*|indirme(?:ler)?\\w* klasor\\w*|downloads"],
  ["documents", "belgeler\\w*|dokumanlar\\w*"],
  ["pictures", "resimler\\w*|fotograflar\\w*"],
  ["videos", "videolar\\w*"],
  ["music", "muzik(?:ler\\w*)?"],
];
const placeOf = (t: string): Folder | undefined => PLACES.find(([, re]) => new RegExp(`^(?:${re})$`).test(t.replace(/'/g, "").replace(/(?<!indirme\w*|muzik\w*) klasor\w*$/, "")))?.[0];

/** Dosyanın adı sayılabilecek işler: "ödevi aç" bir programı değil, dosyayı ister. */
const PAPER = "odev|fatura|sozlesme|makale|dilekce|ozgecmis|rapor|dekont|makbuz|ders not|sinav|staj|tez|cv";
const KINDS: [RegExp, FileKind[]][] = [
  [/^pdf/, ["pdf"]], [/^(?:word|docx?)/, ["doc"]], [/^(?:excel|xlsx?|tablo)/, ["sheet"]], [/^(?:sunum|powerpoint|slayt|pptx?)/, ["slides"]],
  [/^(?:fotograf|foto|resim|resm|gorsel|jpe?g|png)/, ["image"]], [/^(?:video|mp4)/, ["video"]], [/^(?:mp3|ses kayd|ses kayit)/, ["audio"]],
  [/^(?:zip|rar|arsiv)/, ["archive"]], [/^(?:kurulum|setup|yukleyici)/, ["installer"]], [/^klasor/, ["folder"]], [/^(?:belge|dokuman)/, PAPERS],
];
const FILLER = /^(?:bana|benim|su|o|bu|bir|tane|olan|olanlari?|adli|isimli|adinda(?:ki)?|dosya\w*|uzerinde|ustunde|calistig\w*|actig\w*|kaydettig\w*|yaptig\w*|degisen|degistirdig\w*|gelen|indirdig\w*|indirilen|icindeki|icinde|hangi|hangileri|ne|neler|nerede|var|mi|mu|lutfen|en|son|yeni|buyuk|cok|yer|kaplayan|tutan|gun\w*|ve|ile|bilgisayar\w*|eski|tum|butun|hepsini|kac)$/;
/** Dosya olmayan "dünkü …": haber, hava, maç */
const NOT_FILE = /\b(?:haber\w*|hava\w*|mac\w*|sohbet\w*|mesaj\w*|mail\w*|sarki\w*|muzig\w*|muzik|dizi\w*|film\w*|bolum\w*|oyun\w*|mod\w*|kayit\w*|kaydi\w*|uygulama\w*|program\w*|site\w*|sayfa\w*|sekme\w*|pencere\w*|ekrani|youtube\w*|hatirlatma\w*|sayac\w*|hafiza\w*|bilgi\w*|not al\w*|model\w*|klasik|gecici|cop|takvim\w*|toplanti\w*|yapilacak\w*|gorev\w*)\b/;

const DAY = 86_400_000;
const WEEK = ["pazar", "pazartesi", "sali", "carsamba", "persembe", "cuma", "cumartesi"];
const start = (now: Date, days = 0) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days).getTime();

/** "dünkü", "geçen haftaki", "üç gün önceki", "pazartesi günkü": aralık ve sözü çıkarılmış hâli */
function timeIn(t: string, now: Date): { from: number; to: number; rest: string } | null {
  const cut = (m: RegExpExecArray, from: number, to: number) => ({ from, to, rest: `${t.slice(0, m.index)} ${t.slice(m.index + m[0].length)}`.replace(/\s+/g, " ").trim() });
  let m = /\b(evvelsi gun|onceki gun|dun|bugun)(?:ku|den|un)?\b/.exec(t);
  if (m) return cut(m, start(now, { bugun: 0, dun: -1 }[m[1]!] ?? -2), start(now, { bugun: 1, dun: 0 }[m[1]!] ?? -1));
  m = /\b(gecen|bu|onceki) (hafta|ay|yil|sene)(?:ki|dan|nin)?\b/.exec(t);
  if (m) {
    const past = m[1] !== "bu";
    const monday = -((now.getDay() + 6) % 7);
    const [y, mo] = [now.getFullYear(), now.getMonth()];
    if (m[2] === "hafta") return cut(m, start(now, monday - (past ? 7 : 0)), start(now, monday + (past ? 0 : 7)));
    if (m[2] === "ay") return cut(m, new Date(y, mo - (past ? 1 : 0), 1).getTime(), new Date(y, mo + (past ? 0 : 1), 1).getTime());
    return cut(m, new Date(y - (past ? 1 : 0), 0, 1).getTime(), new Date(y + (past ? 0 : 1), 0, 1).getTime());
  }
  m = /\b(\d+|[a-z]+) (gun|hafta) once(?:ki|den|sinin)?\b/.exec(t);
  const n = m && (Number(m[1]) || spokenNumber(m[1]!));
  if (m && n && n < 400) return m[2] === "gun" ? cut(m, start(now, -n), start(now, 1 - n)) : cut(m, start(now, -7 * n - 3), start(now, -7 * n + 4));
  m = /\bson (\d+|[a-z]+) (gun|hafta)(?:un|nin|de|deki|da|daki|luk|lik)?\b/.exec(t);
  const k = m && (Number(m[1]) || spokenNumber(m[1]!));
  if (m && k && k < 400) return cut(m, start(now, 1 - k * (m[2] === "gun" ? 1 : 7)), start(now, 1));
  m = new RegExp(`\\b(?:gecen )?(${WEEK.join("|")})(?: gun(?:u|ku))?(?:ki|nin)?\\b`).exec(t);
  if (m) {
    const back = (now.getDay() - WEEK.indexOf(m[1]!) + 7) % 7 || 7;
    return cut(m, start(now, -back), start(now, 1 - back));
  }
  return null;
}

/** Dosyanın tarifi: "dünkü matematik ödevi", "son indirdiğim pdf". `sure`: dosyadan söz edildiği açık */
export function describe(said: string, now: Date): { query: FileQuery; sure: boolean; dated: boolean } {
  let t = said.trim();
  const query: FileQuery = { words: [], order: /\b(?:en buyuk|cok yer|buyuk dosya\w*)\b/.test(t) ? "big" : "new" };
  let sure = /\b(?:dosya|klasor|belge|dokuman|pdf|docx?|xlsx?|pptx?|jpe?g|png|zip|rar|mp3|mp4)\w*\b/.test(t) || new RegExp(`\\b(?:${PAPER})`).test(t);
  const time = timeIn(t, now);
  if (time) {
    query.from = time.from;
    query.to = time.to;
    t = time.rest;
  }
  if (/\bindirdig\w*\b/.test(t)) {
    query.place = "downloads";
    sure = true;
  }
  if (/\bekran (?:goruntu|alinti|resm)\w*\b/.test(t)) {
    query.shot = true;
    sure = true;
    t = t.replace(/\bekran (?:goruntu|alinti|resm)\w*\b/, " ");
  }
  // "masaüstündeki", "indirilenlerdeki", "belgelerimde"
  t = t.replace(/\b(masa ?ustu|indirilen|belge|dokuman|resim|fotograf|video|muzik)(?:ler|lar)?(?:im|m|n)?(?:de|da|nde|deki|daki|ndeki|imdeki)\b(?: klasorunde(?:ki)?)?/, (all, name: string) => {
    if (!/(?:de|da|deki|daki)$/.test(all) && !/klasor/.test(all)) return all;
    query.place = { m: "desktop", i: "downloads", b: "documents", d: "documents", r: "pictures", f: "pictures", v: "videos" }[name[0]!] as Folder;
    if (name === "muzik") query.place = "music";
    sure = true;
    return " ";
  });
  const words = t.split(/\s+/).flatMap((x) => fold(x.replace(/'.*$/, "")).split(" ")).filter(Boolean);
  for (const w of words) {
    if (FILLER.test(w)) continue;
    const kind = KINDS.find(([re]) => re.test(w));
    if (kind) query.kinds = [...new Set([...(query.kinds ?? []), ...kind[1]])];
    else query.words.push(w);
  }
  return { query, sure, dated: !!time };
}

const OPEN = "ac(?:ar misin|abilir misin|sana)?";
const SHOW = "goster(?:ir misin|ebilir misin|sene)?|bul(?:ur musun|abilir misin|sana)?|ara|nerede|nerde|neredeydi|nereye kaydettim";
const TRASH = "sil(?:er misin|ebilir misin|sene)?|cope at|cop kutusuna at|geri donusum(?:e| kutusuna) (?:at|gonder|tasi)|kaldir";
const TIDY = "topla|toparla|duzenle|derle|derle topla|derleyip topla|duzene sok|klasorlere ayir|turlerine gore ayir";
const ORDINALS = ["birinci", "ikinci", "ucuncu", "dorduncu", "besinci", "altinci"];

/** Dosyalarla ilgili söz; değilse `null`. `shown`: az önce bir liste gösterildi. */
export function fileWish(text: string, now: Date, shown = false): FileWish | null {
  const raw = text.trim().replace(/[.!?…]+$/, "").replace(/^(?:lütfen|hadi|bana|şimdi) /i, "").replace(/ (?:lütfen|hemen|artık)$/i, "");
  const t = flat(raw).replace(/\b(topla|toparla|duzenle|derle)r mis\w+$/, "$1");
  const own = (m: RegExpExecArray, i: number) => raw.slice(...m.indices![i]!).trim().replace(/^["“”']+|["“”']+$/g, "").replace(/['’](?:[yn]?[ıiuü]|[ıiuü]n)$/, "");

  if (shown) {
    const verb = new RegExp(` (?:(${OPEN})|(${SHOW})|(${TRASH}))$`).exec(` ${t}`);
    const rest = verb ? ` ${t}`.slice(0, verb.index).trim() : t;
    const does = verb && ({ verb: verb[1] ? "open" : verb[2] ? "show" : "trash" } as const);
    const n = /^(\d)(?:\.|'?(?:[yi]?[iu]|nci\w*|inci\w*|uncu\w*))?(?: (?:numara\w*|dosya\w*|sira\w*|olan\w*))?$/.exec(rest);
    const ord = ORDINALS.findIndex((o) => new RegExp(`^${o}(?:yi|si|sini|yu|su|sunu)?(?: (?:dosya\\w*|olan\\w*|sira\\w*))?$`).test(rest));
    if (n && +n[1]! > 0) return { ask: "pick", index: +n[1]! - 1, ...does };
    if (ord >= 0) return { ask: "pick", index: ord, ...does };
    if (/^(?:ilk(?:i|ini)?|bastaki\w*)(?: dosya\w*| olan\w*)?$/.test(rest)) return { ask: "pick", index: 0, ...does };
    if (/^(?:sonuncu\w*|sondaki\w*)$/.test(rest)) return { ask: "pick", index: -1, ...does };
    const named = /^(.+?) olan(?:i|ini)?$/.exec(rest);
    if (named) return { ask: "pick", words: fold(named[1]!).split(" "), ...does };
  }

  if (/^(?:(?:son |az onceki |demin(?:ki)? )?(?:(?:dosya(?:lari|larimi)?|klasor(?:u|leri)?) )?(?:duzenlemeyi|toplamayi|tasimayi|tasidiklarini|tasidigin (?:dosyayi|dosyalari)|silmeyi|sildiklerini|sildigin (?:dosyayi|dosyalari)|sildigim (?:dosyayi|dosyalari))|dosyalari(?:mi)?(?: eski yerine| eski yerlerine)?|(?:az once|demin) sildig\w+(?: dosya\w*)?) (?:geri (?:al|getir|yukle|koy)\w*|eski haline (?:getir|dondur))$/.test(t)) return { ask: "undo" };

  let m = new RegExp(`^(.+?) (?:klasorunu |klasorumu )?(?:${TIDY})$`).exec(t);
  const tidy = m && placeOf(m[1]!);
  if (tidy) return { ask: "tidy", place: tidy };
  if (/^(?:eski |indirilenlerdeki |indirdigim )*(?:kurulum|setup|yukleyici) dosya\w* (?:sil|temizle|cope at|kaldir)\w*$/.test(t)) return { ask: "installers" };

  m = new RegExp(`^(.+?)(?: klasor\\w*)? (?:${OPEN}|goster)$`).exec(t);
  const place = m && placeOf(m[1]!);
  // "Masaüstünü göster" pencereleri küçültmektir; "videoları aç" ve "müzikleri aç" için klasör denmeli.
  if (place && (/klasor/.test(t) || (place === "desktop" ? !/goster$/.test(t) && false : place !== "videos" && place !== "music"))) return { ask: "place", place };

  // "Masaüstünde Tatil adında bir klasör oluştur"
  m = /^(?:(\S+?(?: \S*klasor\S*)?) )?(?:(?:yeni |bir )*(?:klasor (?:olustur|yap|ac)) ?:? (?:adi |ismi )(.+?)(?: olsun)?|(.+?) (?:adinda|adli|isimli|isminde|diye|adiyla)(?: yeni| bir)* klasor (?:olustur|yap|ac))$/d.exec(t);
  if (m) {
    const where = m[1] ? placeOf(m[1].replace(/'?(?:nde|de|da|te|ta|ne|e|a)$/, "")) : undefined;
    const name = own(m, m[2] ? 2 : 3);
    const full = m[1] && !where ? raw.slice(m.indices![1]![0], m.indices![m[2] ? 2 : 3]![1]).trim() : name;
    if (full && !(m[2] && m[1] && !where)) return { ask: "folder", place: where ?? "desktop", name: full.replace(/^["“”']+|["“”']+$/g, "") };
  }

  if (NOT_FILE.test(t.replace(/\bkayd(?:ettig\w*)\b/g, ""))) return null;

  m = /^(.+?) (?:dosya|klasor|belge|dokuman)\w*n[iu]n (?:adini|ismini) (.+?)(?: olarak)? (?:yap|degistir|koy)$/d.exec(t);
  if (m) {
    const { query } = describe(m[1]!, now);
    if (query.words.length || query.kinds) return { ask: "rename", query, what: own(m, 1), name: own(m, 2) };
  }

  m = /^(.+?) (?:(\S+) klasorune|(masa ?ustune|belgeler(?:im)?'?e|dokumanlar'?a|resimler(?:im)?'?e|fotograflar'?a|indirilenler'?e|videolar'?a|muzikler?'?e?)(?: klasorune)?) (?:tasi|al|koy|at|gonder)$/d.exec(t);
  if (m) {
    const { query, sure } = describe(m[1]!, now);
    const known = placeOf((m[3] ?? m[2]!).replace(/'/g, ""));
    if (sure || query.kinds || extensionOf(m[1]!.replace(/'.*$/, ""))) return { ask: "move", query, what: own(m, 1), to: known ?? query.place ?? "documents", ...(!known && { folder: own(m, 2) }) };
  }

  // "Notlar dosyasının klasörünü aç"
  m = new RegExp(`^(.+?) (?:oldugu klasor|dosya\\w*n[iu]n klasor|klasor|yer)\\w* (?:${OPEN}|goster)$`).exec(t);
  if (m && /dosyasinin|oldugu/.test(t)) {
    const { query } = describe(m[1]!.replace(/ dosya\w*$/, ""), now);
    if (query.words.length) return { ask: "show", query, what: raw.slice(0, m[1]!.length).trim() };
  }

  m = new RegExp(`^(?:(?:bilgisayarda|bilgisayarimda) )?(.+?)(?: (?:(${OPEN})|(${SHOW}|listele|say|neler|ne|hangileri|hangisi|var mi)|(${TRASH})))?$`).exec(t);
  if (!m) return null;
  const [said, open, show, trash] = [m[1]!, m[2], m[3], m[4]];
  const d = describe(said, now);
  const { query } = d;
  const first = /\bson\b(?! \S+ (?:gun|hafta))/.test(said) && !/(?:lar|ler)(?:i|im|imi)?$/.test(said);
  const named = query.words.length > 0 || d.dated || !!query.place || !!query.shot || query.order === "big" || first;
  const what = raw.slice(0, said.length).trim();
  if (trash) return d.sure && named && (query.words.length || d.dated || query.shot || first) ? { ask: "trash", query, what, first } : null;
  if (open) {
    if (d.sure ? named : d.dated && (query.words.length || query.kinds)) return { ask: "open", query, what, first };
    return null;
  }
  // "Dünkü dosyalar", "en büyük dosyalarım", "bugün indirdiklerim neler"
  if (!d.sure || !named) return null;
  if ((!show || /mi$|^ne/.test(show)) && !/^nere/.test(show ?? "") && !/(?:lar|ler)(?:i|im|imi)?$|\bdosyam?$/.test(said)) return null;
  return { ask: /^(?:nere|nerde|bul|ara)/.test(show ?? "") && query.words.length ? "show" : "list", query, what, first };
}

// ---- Cevap ----

export function ago(at: number, now: number): string {
  const days = Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / DAY);
  if (days <= 0) return t("bugün");
  if (days === 1) return t("dün");
  if (days < 7) return t`${days} gün önce`;
  const d = new Date(at);
  return d.toLocaleDateString(locale(), { day: "numeric", month: "long", ...(d.getFullYear() !== new Date(now).getFullYear() && { year: "numeric" }) });
}
const where = (f: FoundFile) => (f.inside ? `${t(FOLDER_NAMES[f.place])}, ${f.inside.replaceAll("\\", " › ")}` : t(FOLDER_NAMES[f.place]));
/** İndirilen dosyada indiği an, ötekilerde son değiştiği an (kopyalanan ödev "bugün" görünmesin) */
const newest = (f: FoundFile) => (f.place === "downloads" ? Math.max(f.changed, f.made) : f.changed);
const count = (n: number) => t`${num(n)} dosya`;
const SHOWN = 6;
const listed = (files: FoundFile[], now: number, big: boolean) =>
  files.slice(0, SHOWN).map((f, i) => `${i + 1}. ${f.name} (${where(f)}, ${big ? size(f.size) : ago(newest(f), now)})`).join("\n");

export interface FilesContext {
  files?: FileHands;
  desk?: Desk;
  confirm(question: string, lines?: string[]): Promise<boolean>;
  say(text: string): void;
}

function undoQuestion(j: LastJob): string {
  switch (j.do) {
    case "tidy": return t`${t(FOLDER_NAMES[j.name as Folder] ?? mark("Klasör"))} toplaması geri alınsın mı?`;
    case "folder": return t`“${j.name}” klasörü geri alınsın mı?`;
    case "rename": return t`“${j.name}” dosyasının yeni adı geri alınsın mı?`;
    case "move": return j.name ? t`“${j.name}” dosyasını taşımam geri alınsın mı?` : t("Dosyaları taşımam geri alınsın mı?");
    default: return j.name ? t`“${j.name}” dosyasını silmem geri alınsın mı?` : t("Dosyaları silmem geri alınsın mı?");
  }
}

const PROBLEMS: Record<NonNullable<FilePlan["problem"]>, string> = {
  name: mark("Bu ad Windows'ta kullanılamıyor"),
  taken: mark("Orada bu adda bir şey zaten var, üzerine yazmıyorum"),
  gone: mark("Dosya artık yerinde değil"),
  folder: mark("Orada böyle bir klasör bulamadım"),
  disk: mark("Klasörleri başka bir diske taşımıyorum; dosyaları tek tek taşıyabilirim"),
};

export async function tellFiles(wish: FileWish, ctx: FilesContext, sir: (s: string) => string, now = Date.now()): Promise<string | null> {
  const pc = ctx.files;
  if (!pc) return t("Dosyalara yalnızca bilgisayardaki Velmor bakabilir.");
  const desk = (ctx.desk ??= {});

  const open = async (f: FoundFile): Promise<string> => {
    const r = await pc.open(f.id);
    if (r === "shown") return sir(t`“${f.name}” bir program ya da bilmediğim bir dosya. Kendiliğimden çalıştırmıyorum, klasöründe gösterdim`);
    return sir(r === "open" ? t`“${f.name}” açılıyor` : r === "gone" ? t(PROBLEMS.gone) : t`“${f.name}” açılamadı; bu türü açan bir program olmayabilir`);
  };
  const apply = async (plan: FilePlan, question: string, lines: string[], done: (n: number) => string): Promise<string> => {
    if (plan.problem) return sir(t(PROBLEMS[plan.problem]));
    if (!(await ctx.confirm(question, lines))) return sir(t("Tamam, hiçbir şeye dokunmadım"));
    const r = await pc.apply(plan.id);
    if (r.done) desk.done = { kind: "files", at: now };
    if (!r.done) return sir(t("Windows buna izin vermedi; dosya açık olabilir"));
    return `${sir(done(r.done))}${r.left ? ` ${t`${num(r.left)} dosya açık olduğu ya da değiştiği için yerinde kaldı.`}` : ""}`;
  };
  const trash = async (files: FoundFile[]): Promise<string> => {
    const plan = await pc.plan({ do: "trash", ids: files.map((f) => f.id) });
    const one = files.length === 1 ? files[0]! : null;
    return apply(
      plan,
      one ? t`“${one.name}” silinsin mi? Geri Dönüşüm Kutusu'na gider.` : t`${num(files.length)} dosya silinsin mi? Geri Dönüşüm Kutusu'na gider.`,
      one ? [`${where(one)}, ${size(one.size)}`] : names(files.map((f) => f.name)),
      (n) => (one ? t`“${one.name}” Geri Dönüşüm Kutusu'nda. “Geri al” derseniz geri getiririm` : t`${num(n)} dosya Geri Dönüşüm Kutusu'nda. “Geri al” derseniz geri getiririm`),
    );
  };
  const move = async (files: FoundFile[], to: Folder, folder?: string): Promise<string> => {
    const plan = await pc.plan({ do: "move", ids: files.map((f) => f.id), to, ...(folder && { folder }) });
    const target = folder ? t`${folder} klasörüne` : t(TO[to]);
    if (!plan.count && !plan.problem) return sir(t`Zaten ${folder ? t`${folder} klasöründe` : t(AT[to])}`);
    const one = files.length === 1 ? files[0]! : null;
    return apply(
      plan,
      one ? t`“${one.name}” ${target} taşınsın mı?` : t`${num(files.length)} dosya ${target} taşınsın mı?`,
      one ? [t`Şu an: ${where(one)}`] : names(files.map((f) => f.name)),
      (n) => (one ? t`“${one.name}” ${target} taşındı` : t`${num(n)} dosya ${target} taşındı`),
    );
  };
  const act = (verb: Shown["verb"], f: FoundFile, to?: Shown["to"]): Promise<string> | string =>
    verb === "open" ? open(f)
      : verb === "trash" ? trash([f])
        : verb === "move" && to ? move([f], to.place, to.folder)
          : pc.reveal(f.id).then((ok) => sir(ok ? t`“${f.name}”: ${where(f)}. Klasöründe gösterdim` : t(PROBLEMS.gone)));

  /** Arananı bulur; adıyla ya da gününde yoksa en yakınını söyler. */
  const search = async (query: FileQuery): Promise<{ list: FoundFile[]; total: number; near: string }> => {
    const hit = await pc.find(query);
    if (hit.files.length || !query.words.length) return { list: hit.files, total: hit.total, near: "" };
    const { from: _f, to: _t, ...always } = query;
    const dated = query.from !== undefined;
    const other = dated ? await pc.find(always) : hit;
    if (other.files.length) return { list: other.files, total: other.total, near: t("O günden değil ama adı uyan") };
    // Adı uymasa da o gün değişen belgeler: "dünkü ödev" başka bir adla kaydedilmiş olabilir.
    const day = dated ? await pc.find({ ...query, words: [], kinds: query.kinds ?? PAPERS }) : hit;
    return { list: day.files, total: day.total, near: day.files.length ? t("Bu adda bir dosya yok; o günün belgeleri") : "" };
  };

  switch (wish.ask) {
    case "pick": {
      const last = desk.shown;
      if (!last || now - last.at > 5 * 60_000) return null;
      const found = wish.words ? rank(last.files, { words: wish.words, order: "new" })[0] : last.files.at(wish.index!);
      if (!found) return sir(t`Listede ${num(last.files.length)} dosya vardı, onu bulamadım`);
      return act(wish.verb ?? last.verb, found, last.to);
    }
    case "undo": {
      const last = await pc.last();
      if (!last) return sir(t("Geri alabileceğim bir dosya işi yok"));
      if (!(await ctx.confirm(undoQuestion(last), [[last.count ? count(last.count) : "", ago(last.at, now)].filter(Boolean).join(", ")]))) return sir(t("Tamam, böyle kalsın"));
      const r = await pc.undo();
      desk.done = undefined;
      if (!r.done) return sir(t("Geri alamadım; dosyalar sonradan taşınmış ya da silinmiş olabilir"));
      desk.undone = now;
      if (last.do === "folder") return sir(t`“${last.name}” klasörünü kaldırdım`);
      if (last.do === "rename") return sir(t`Eski adı geri geldi: “${last.name}”`);
      return `${sir(t`${num(r.done)} dosya eski yerinde`)}${r.left ? ` ${t`${num(r.left)} dosya artık bulunamadı ya da eski yerinde başka bir dosya var.`}` : ""}`;
    }
    case "place":
      return sir((await pc.openPlace(wish.place)) ? t`${t(FOLDER_NAMES[wish.place])} klasörünü açtım` : t("Klasör açılamadı"));
    case "folder": {
      const plan = await pc.plan({ do: "folder", place: wish.place, name: wish.name });
      if (plan.problem) return sir(t(PROBLEMS[plan.problem]));
      if (!(await pc.apply(plan.id)).done) return sir(t("Klasör oluşturulamadı"));
      desk.done = { kind: "files", at: now };
      return sir(t`${t(AT[wish.place])} “${wish.name}” klasörünü oluşturdum`);
    }
    case "tidy": {
      const plan = await pc.plan({ do: "tidy", place: wish.place });
      if (plan.problem) return sir(t(PROBLEMS[plan.problem]));
      if (!plan.count) return sir(t`${t(AT[wish.place])} toplanacak bir şey yok`);
      const folder = t(FOLDER_NAMES[wish.place]);
      return apply(
        plan,
        t`${folder} toplansın mı? ${num(plan.count)} dosya türüne göre alt klasörlere taşınır, hiçbiri silinmez. “Geri al” derseniz eski yerine döner.`,
        plan.groups.map((g) => `${g.to}: ${count(g.count)}`),
        (n) => t`${folder} toplandı, ${num(n)} dosya yerini buldu. “Geri al” derseniz eski hâline döner`,
      );
    }
    case "installers": {
      const plan = await pc.plan({ do: "installers" });
      if (!plan.count) return sir(t("İndirilenler'de bir aydan eski kurulum dosyası yok"));
      return apply(
        plan,
        t`${num(plan.count)} dosya silinsin mi? ${size(plan.size)} yer kaplıyor. Bir aydan eski kurulum dosyaları; kurulu programlara dokunulmaz.`,
        names(plan.names),
        (n) => t`${num(n)} dosya Geri Dönüşüm Kutusu'nda. Yer, kutuyu boşaltınca açılır`,
      );
    }
  }

  const { list, total, near } = await search(wish.query);
  if (!list.length)
    return sir(
      wish.query.place
        ? t`${t(AT[wish.query.place])} böyle bir dosya bulamadım. Masaüstü, Belgeler, İndirilenler, Resimler, Videolar ve Müzik klasörlerine baktım`
        : t("Böyle bir dosya bulamadım. Masaüstü, Belgeler, İndirilenler, Resimler, Videolar ve Müzik klasörlerine baktım"),
    );
  const big = wish.query.order === "big";
  const verb: Shown["verb"] = wish.ask === "list" ? "open" : wish.ask === "rename" ? "show" : wish.ask;
  const to = wish.ask === "move" ? { place: wish.to, ...(wish.folder && { folder: wish.folder }) } : undefined;
  const one = !near && (list.length === 1 || ("first" in wish && wish.first && wish.ask !== "list"));
  if (one && wish.ask !== "list") {
    if (wish.ask !== "rename") return act(verb, list[0]!, to);
    const f = list[0]!;
    const plan = await pc.plan({ do: "rename", id: f.id, name: wish.name });
    return apply(plan, t`“${f.name}” dosyasının adı “${plan.names[0] ?? wish.name}” olsun mu?`, [where(f)], () => t`Yeni adı “${plan.names[0] ?? wish.name}”`);
  }
  // Açıkça çoğul istenmiş silme ve taşıma: hepsi, listesi gösterilerek
  const every = !near && total === list.length && /(?:lar|ler)(?:i|im|imi|ini)?$/.test(flat(wish.what));
  if (every && wish.ask === "trash") return trash(list);
  if (every && wish.ask === "move") return move(list, wish.to, wish.folder);
  desk.shown = { files: list.slice(0, SHOWN), verb, ...(to && { to }), at: now };
  const head = near ? `${near}:` : total <= SHOWN ? `${count(list.length)}:` : big ? t`${num(total)} dosya buldum, en büyükleri:` : t`${num(total)} dosya buldum, en yenileri:`;
  const ends = { open: t("Hangisini açayım? “İkincisini aç” gibi söyleyebilirsiniz"), show: t("Hangisini göstereyim?"), trash: t("Hangisini sileyim?"), move: t("Hangisini taşıyayım?") }[verb];
  return `${head}\n${listed(list, now, big)}\n${sir(ends).replace(/\?\.$/, "?")}`;
}

/** Onay penceresinde gösterilen adlar */
const names = (list: string[]): string[] => [...list.slice(0, 8), ...(list.length > 8 ? [t`ve ${list.length - 8} dosya daha`] : [])];
