import { t } from "../i18n";
import { fold } from "./text";
import type { Lang } from "./types";
import type { Fetcher } from "./world";

/**
 * "Bu oyun bende çalışır mı?": bilgisayarın parçaları oyunun istediğiyle karşılaştırılır. Gereksinimler Steam'in açık
 * sayfasından gelir (hesap ve anahtar istemez); Steam'de olmayan birkaç oyununki aşağıdadır. Bilgisayarın parçaları
 * hiçbir yere gönderilmez, Steam'e yalnızca oyunun adı sorulur.
 */
export interface PcParts {
  cpu: string;
  gpus: string[];
  /** Takılı bellek (bayt) */
  memory: number;
}
export interface Need {
  text: string;
  /** Hesaplanan güç; tanınmayan parçada `null` */
  score: number | null;
}
export interface Wants {
  cpu: Need;
  gpu: Need;
  /** GB */
  memory: number | null;
}
export interface Game {
  name: string;
  /** Gereksinimin alındığı yer */
  from: string;
  min: Wants;
  best?: Wants | undefined;
}
export type Level = "great" | "ok" | "low" | "unknown";
export interface Gauge {
  part: "gpu" | "cpu" | "memory";
  level: Level;
  mine: string;
  /** Önerilenin (yoksa en azın) ne kadarı var; 1 tamdır. */
  share: number | null;
  /** En az istenen, aynı ölçekte */
  floor: number | null;
  min: string;
  best: string;
}
export interface Fit {
  game: Game;
  level: Level;
  gauges: Gauge[];
  /** 1080p, 1440p ve 4K için kabaca kare hızı; hesaplanamıyorsa boş */
  frames?: [number, number, number] | undefined;
}

// ---- Parçaların gücü ----

/**
 * Kaba oyun gücü, GTX 1060 6 GB = 100. Aynı ailenin yakın modelleri arasındaki küçük farklar önemsizdir; ölçüm değil,
 * "yeter mi" sorusu için sıralamadır.
 */
const GPUS: Record<string, string> = {
  gt: "610=3 630=5 640=8 710=5 720=6 730=7 740=12 1030=26",
  mx: "110=14 130=17 150=26 230=24 250=28 330=29 350=40 450=50 550=60 570=75",
  gts: "250=13 450=16",
  gtx: "260=17 460=22 470=30 480=34 550ti=17 560=25 560ti=28 570=33 580=37 650=17 650ti=26 660=40 660ti=46 670=52 680=57 690=80 750=33 750ti=38 760=48 770=61 780=78 780ti=92 860m=32 950=53 950m=28 960=60 960m=35 965m=45 970=95 970m=68 980=110 980ti=138 1050=48 1050ti=60 1060=100 1070=134 1070ti=148 1080=165 1080ti=210 1630=45 1650=78 1650super=102 1660=120 1660super=135 1660ti=137",
  rtx: "2050=85 2060=160 2060super=180 2070=187 2070super=207 2080=220 2080super=235 2080ti=275 3050=125 3060=175 3060ti=230 3070=265 3070ti=282 3080=350 3080ti=390 3090=400 3090ti=430 4050=170 4060=205 4060ti=255 4070=340 4070super=390 4070ti=415 4070tisuper=440 4080=510 4080super=520 4090=650 5050=170 5060=245 5060ti=290 5070=410 5070ti=500 5080=570 5090=850",
  hd: "4850=13 4870=16 5670=8 5750=12 5770=14 5830=19 5850=24 5870=29 6450=2 6570=5 6670=8 6750=11 6770=14 6790=19 6850=23 6870=27 6950=33 6970=37 7730=10 7750=17 7770=22 7790=30 7850=42 7870=52 7950=62 7970=72 7990=95",
  r5: "220=3 230=3 240=6 m330=6 m430=8",
  r7: "240=8 250=13 250x=22 260=28 260x=32 265=44 350=16 360=32 370=47",
  r9: "270=52 270x=56 280=64 280x=74 285=72 290=98 290x=106 380=76 380x=82 390=104 390x=112 fury=128",
  rx: "460=40 470=88 480=100 550=24 560=42 570=90 580=104 590=114 5300=80 5500=95 5500xt=100 5600xt=155 5700=175 5700xt=195 6300=40 6400=75 6500xt=95 6500m=80 6600=170 6600m=155 6600xt=200 6650xt=205 6700=225 6700xt=250 6750xt=265 6800=315 6800xt=365 6900xt=395 6950xt=425 7600=215 7600xt=225 7700xt=320 7800xt=385 7900gre=420 7900xt=490 7900xtx=570 9060=230 9060xt=290 9070=430 9070xt=490",
  vega: "3=10 5=14 6=16 7=24 8=20 9=22 10=24 11=26 56=140 64=156",
  arc: "a310=50 a380=72 a580=165 a750=185 a770=200 b570=205 b580=240 140v=60 140t=62",
  intel: "2500=2 3000=3 4000=5 4400=5 4600=7 5500=7 5600=8 6000=9 505=4 510=5 520=7 530=8 600=4 605=5 610=5 615=6 617=7 620=8 630=9 730=11 750=14 770=15",
  radeon: "610m=12 660m=35 680m=55 740m=32 760m=50 780m=62 840m=40 860m=55 880m=68 890m=72 8060s=190",
};
const GPU = new Map(Object.entries(GPUS).flatMap(([family, list]) => list.split(" ").map((x): [string, number] => {
  const [model, score] = x.split("=");
  return [`${family} ${model}`, Number(score)];
})));

const plain = (text: string) => ` ${text.toLowerCase().replace(/®|™|\((?:r|tm|c)\)/g, " ").replace(/[-_]/g, " ").replace(/\s+/g, " ")} `;

/** Yazıdaki bütün ekran kartları. "GTX 1060 6GB / RX 580" iki karttır. */
function gpusIn(text: string): number[] {
  const s = plain(text);
  const found: number[] = [];
  const add = (family: string, model: string, share = 1) => {
    const score = GPU.get(`${family} ${model.replace(/ /g, "")}`);
    if (score !== undefined) found.push(score * share);
    return score !== undefined;
  };
  const mobile = /laptop|mobile|max q/.test(s) ? 0.8 : 1;
  for (const [, family, model, more = ""] of s.matchAll(/\b(gtx|rtx|gts|gt|mx) ?(\d{3,4}m?)((?: ?(?:ti|super)\b){0,2})/g)) add(family!, model! + more, mobile) || add(family!, model!, mobile);
  for (const [, family, model, more = ""] of s.matchAll(/\b(rx|r9|r7|r5|hd) ?(?!vega)(m?\d{3,4}[mx]?|fury)((?: ?(?:xtx|xt|gre)\b)?)/g)) {
    if (family === "hd" && /intel/.test(s) && GPU.has(`intel ${model}`)) add("intel", model!);
    else add(family!, model! + more) || add(family!, model!);
  }
  for (const [, model] of s.matchAll(/\bvega ?(\d{1,2})\b/g)) add("vega", model!);
  for (const [, model] of s.matchAll(/\barc ?([ab]?\d{3}[vt]?)\b/g)) add("arc", model!);
  for (const [, model] of s.matchAll(/\bradeon (?:graphics )?(\d{3,4}[ms])\b/g)) add("radeon", model!);
  for (const [, model] of s.matchAll(/\b(?:u?hd|iris|intel)(?: plus)?(?: graphics)? (?:hd )?(\d{3,4})\b/g)) if (!found.length) add("intel", model!);
  // "GTX 1070 / 1660": ailesi yazılmayan ikinci kart
  if (!found.length && /\biris xe\b/.test(s)) found.push(28);
  else if (!found.length && /\biris plus\b/.test(s)) found.push(16);
  // Yeni Ryzen'lerin adsız tümleşik kartı
  else if (!found.length && /\bradeon graphics\b/.test(s)) found.push(20);
  return found;
}

/** Oyunlarda işlemci gücü, Core i5-2500K = 100. Modelden değil kuşaktan ve sınıftan hesaplanır. */
const INTEL = [0, 75, 100, 107, 117, 121, 130, 140, 175, 185, 200, 225, 290, 330, 340];
const RYZEN = [0, 135, 150, 180, 185, 240, 250, 310, 300, 360];
const CLASS: Record<string, number> = { i3: 0.75, i5: 1, i7: 1.2, i9: 1.35, 3: 0.75, 5: 1, 7: 1.12, 9: 1.2 };
const slow = (suffix: string) => (/^(?:g[1-7]|y)/.test(suffix) ? 0.6 : /^u/.test(suffix) ? 0.65 : /^(?:t|p)/.test(suffix) ? 0.8 : /^h|^m|^qm/.test(suffix) ? 0.87 : 1);

function cpusIn(text: string): number[] {
  const s = plain(text);
  const found: number[] = [];
  for (const [, kind, number, suffix = ""] of s.matchAll(/\b(i[3579]) ?(\d{3,5})([a-z]\w?)?\b/g)) {
    // Üç haneli olan ilk kuşaktır; "1035G1" gibi mobil onuncu ve on birinci kuşak dört hanelidir.
    const gen = number!.length === 3 ? 1 : number!.length === 5 || /^1[0-4]/.test(number!) ? Number(number!.slice(0, 2)) : Number(number![0]);
    const base = INTEL[gen];
    if (base) found.push(base * CLASS[kind!]! * slow(suffix));
  }
  for (const [, kind, number, suffix = ""] of s.matchAll(/\bryzen (?:ai )?([3579]) (?:pro )?(\d{4})(x3d|[a-z]{1,2})?\b/g)) {
    let gen = Number(number![0]);
    // Dizüstü Ryzen'lerin adı bir kuşak ileridedir: 3500U, masaüstündeki 2000'lerle aynıdır.
    if (/^(?:u|h|g)/.test(suffix) && gen >= 2 && gen <= 4) gen--;
    const base = RYZEN[gen];
    if (base) found.push(base * CLASS[kind!]! * (suffix === "x3d" ? 1.2 : slow(suffix)));
  }
  for (const [, kind] of s.matchAll(/\bcore ultra ([579])\b/g)) found.push(300 * (kind === "5" ? 1 : kind === "7" ? 1.1 : 1.2));
  for (const [, series] of s.matchAll(/\bfx ?(\d)\d{3}/g)) found.push({ 4: 60, 6: 75, 8: 90, 9: 100 }[series!] ?? 60);
  if (/\bquad\b|\bq[689]\d{3}\b/.test(s) && /core ?2|\bq[689]\d{3}\b/.test(s)) found.push(45);
  else if (/core ?2 duo|\be[678]\d{3}\b/.test(s)) found.push(25);
  if (/\bphenom\b/.test(s)) found.push(/\bx6\b/.test(s) ? 58 : 45);
  if (/\bathlon (?:200|220|240|3000)ge?\b/.test(s)) found.push(62);
  if (/\b(?:celeron|pentium|atom)\b/.test(s)) found.push(35);
  return found;
}

/** Oyun birkaç parça sayınca en zayıfı yeter. */
const least = (scores: number[]) => (scores.length ? Math.min(...scores) : null);
export const gpuScore = (text: string): number | null => least(gpusIn(text));
export const cpuScore = (text: string): number | null => least(cpusIn(text));

// ---- Gereksinimler ----

const need = (text: string, score: number | null): Need => ({ text, score });
const wants = (cpu: string, gpu: string, memory: number): Wants => ({ cpu: need(cpu, cpuScore(cpu)), gpu: need(gpu, gpuScore(gpu)), memory });

/** Steam'de olmayan oyunlar; değerler yapımcının kendi sayfasındandır (Aralık 2026). `gb`: ekran kartı belleği, model yazmayan oyunda */
const OWN: { names: RegExp; make(): Game }[] = [
  { names: /^(?:valorant|valo)$/, make: () => ({ name: "VALORANT", from: "Riot Games", min: wants("Intel i3-540 / AMD Athlon 200GE", "Intel HD 4000 / AMD Radeon R5 220", 4), best: wants("Intel i3-4150 / AMD Ryzen 3 1200", "NVIDIA GT 730 / AMD Radeon R7 240", 4) }) },
  { names: /^(?:lol|league of legends?)$/, make: () => ({ name: "League of Legends", from: "Riot Games", min: wants("Intel Core i3-530 / AMD FX-4100", "AMD HD 6570 / Intel HD 4600", 2), best: wants("Intel Core i5-8250 / AMD Ryzen 3 1200", "NVIDIA GTX 560 / AMD Radeon HD 6950", 4) }) },
  { names: /^(?:fortnite|fortnayt)$/, make: () => ({ name: "Fortnite", from: "Epic Games", min: wants("Intel Core i3-3225", "Intel HD 4000 / AMD Radeon Vega 8", 8), best: wants("Intel Core i5-7300U / AMD Ryzen 3 3300U", "NVIDIA GTX 960 / AMD R9 280", 16) }) },
  // Minecraft model adı vermez; karşılığı bizim seçtiğimiz güçtür.
  { names: /^minecraft(?: java)?$/, make: () => ({ name: "Minecraft: Java Edition", from: "minecraft.net", min: { cpu: need(t("4 çekirdekli işlemci"), 60), gpu: need(t`${2} GB'lık ekran kartı`, 18), memory: 8 }, best: { cpu: need(t("Güncel, güçlü bir işlemci"), 180), gpu: need(t`${6} GB'lık ekran kartı`, 100), memory: 16 } }) },
];
/** Kısaltmalar ve Steam'in aramasında bulunmayan yazılışlar */
const ALIAS: [RegExp, string][] = [
  [/^gta ?(?:5|v|bes)$/, "Grand Theft Auto V"], [/^gta ?(?:4|iv)$/, "Grand Theft Auto IV"], [/^gta ?(?:6|vi)$/, "Grand Theft Auto VI"], [/^gta sa(?:n andreas)?$/, "Grand Theft Auto San Andreas"],
  [/^(?:cs|cs ?2|csgo|cs go|counter strike)$/, "Counter-Strike 2"], [/^rdr ?2$/, "Red Dead Redemption 2"], [/^(?:pubg|pabci)$/, "PUBG BATTLEGROUNDS"], [/^ets ?2$/, "Euro Truck Simulator 2"],
  [/^(?:cyberpunk|siberpunk)$/, "Cyberpunk 2077"], [/^(?:fifa|fc)$/, "EA SPORTS FC"], [/^(?:the )?witcher(?: 3)?$/, "The Witcher 3 Wild Hunt"], [/^(?:r6|siege|rainbow six)$/, "Rainbow Six Siege"], [/^cod$/, "Call of Duty"],
];
export const POPULAR = ["Fortnite", "Minecraft", "VALORANT", "Counter-Strike 2", "GTA V", "Red Dead Redemption 2", "Cyberpunk 2077", "Elden Ring"];

export interface Hit {
  /** Steam numarası; kendi listemizdeki oyunda yoktur */
  id?: number;
  name: string;
}
const EXTRA = /\b(?:soundtrack|ost|artbook|art book|dlc|demo|season pass|upgrade|bundle|skin|starter pack|expansion|currency|points|playtest|dedicated server)\b/i;
/** Steam aramasında çıkmayan ama adıyla bilinen oyunlar */
const KNOWN: [RegExp, Hit][] = [[/^grand theft auto v$/i, { id: 271590, name: "Grand Theft Auto V Legacy" }]];

/** Adı bu olan oyunlar, en uygunu başta */
export async function findGames(query: string, get: Fetcher): Promise<Hit[]> {
  const said = fold(query);
  const own = OWN.find((x) => x.names.test(said));
  if (own) return [{ name: own.make().name }];
  const name = ALIAS.find(([re]) => re.test(said))?.[1] ?? query.trim();
  const data = JSON.parse(await get(`https://store.steampowered.com/api/storesearch/?${new URLSearchParams({ term: name.slice(0, 80), cc: "tr", l: "english" })}`));
  const rows: any[] = Array.isArray(data?.items) ? data.items : [];
  const hits = rows.filter((r) => r?.type === "app" && Number.isInteger(r.id) && typeof r.name === "string" && (!EXTRA.test(r.name) || EXTRA.test(query))).map((r): Hit => ({ id: r.id, name: r.name }));
  const known = KNOWN.filter(([re, k]) => re.test(name) && !hits.some((x) => x.id === k.id)).map(([, k]) => k);
  // Tam adı söylenen oyun, benzerlerinin önüne geçer.
  const exact = (x: Hit) => Number(fold(x.name) === fold(name));
  return [...known, ...hits.sort((a, b) => exact(b) - exact(a))].slice(0, 6);
}

export async function readGame(hit: Hit, get: Fetcher): Promise<Game | null> {
  if (hit.id === undefined) return OWN.find((x) => x.make().name === hit.name)?.make() ?? null;
  const data = JSON.parse(await get(`https://store.steampowered.com/api/appdetails?${new URLSearchParams({ appids: String(hit.id), l: "english", filters: "basic" })}`))?.[hit.id]?.data;
  const min = parseWants(data?.pc_requirements?.minimum);
  const best = parseWants(data?.pc_requirements?.recommended);
  if (!min && !best) return null;
  return { name: typeof data.name === "string" ? data.name : hit.name, from: "Steam", min: min ?? best!, best: min ? best ?? undefined : undefined };
}

/** Steam'in gereksinim yazısı (HTML). İçinden yalnızca üç satır düz metin olarak alınır. */
export function parseWants(html: unknown): Wants | null {
  if (typeof html !== "string") return null;
  const lines = html.slice(0, 20_000).replace(/<br\s*\/?>|<\/?(?:li|ul|p)[^>]*>/gi, "\n").replace(/<[^>]*>/g, "").replace(/&amp;/g, "&").replace(/&nbsp;/g, " ").replace(/&(?:reg|trade);|[®™]/g, "").split("\n");
  const line = (label: RegExp) => lines.map((x) => label.exec(x.trim())?.[1]?.replace(/\s+/g, " ").trim()).find(Boolean)?.slice(0, 140) ?? "";
  const cpu = line(/^(?:processor|cpu)\s*:\s*(.+)$/i);
  const gpu = line(/^(?:graphics|video card|gpu|video)\s*:\s*(.+)$/i);
  const [, amount, unit] = /(\d+(?:[.,]\d+)?)\s*(gb|mb)/i.exec(line(/^(?:memory|ram)\s*:\s*(.+)$/i)) ?? [];
  if (!cpu && !gpu && !amount) return null;
  return { cpu: need(cpu, cpuScore(cpu)), gpu: need(gpu, gpuScore(gpu)), memory: amount ? Number(amount.replace(",", ".")) / (/mb/i.test(unit!) ? 1024 : 1) : null };
}

// ---- Karşılaştırma ----

/** Önerilene bu kadar yakın olan da rahattır: güçler kabadır. */
const NEAR = 0.93;

function gauge(part: Gauge["part"], mine: string, have: number | null, min: number | null, best: number | null, texts: [string, string]): Gauge {
  const full = best ?? min;
  const level: Level = have === null || full === null ? "unknown" : best !== null && have >= best * NEAR ? "great" : min === null ? "low" : have >= min * NEAR ? (best === null && have >= min * 1.6 ? "great" : "ok") : "low";
  return { part, level, mine, share: have === null || full === null ? null : have / full, floor: min === null || full === null ? null : Math.min(1, min / full), min: texts[0], best: texts[1] };
}

const gb = (n: number | null | undefined) => (n == null ? "" : `${Number(n.toFixed(1))} GB`);
/** Kartın adındaki fazlalıklar */
export const shortName = (name: string) => name.replace(/\((?:R|TM|C)\)|®|™/gi, "").replace(/\s+(?:with Radeon.*|CPU.*|\d+-Core Processor.*|@.*)$/i, "").replace(/\s+/g, " ").trim();

export function compare(game: Game, pc: PcParts): Fit {
  const { min, best } = game;
  // İki kartlı dizüstünde oyunu güçlü olan çalıştırır.
  const [card] = pc.gpus.map((name) => ({ name, score: gpuScore(name) })).sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
  const gpu = card?.score ?? null;
  const cpu = cpuScore(pc.cpu);
  // Takılı bellek 1024'lük birimdedir, oyunlar da öyle yazar.
  const memory = pc.memory ? Math.round((pc.memory / 1024 ** 3) * 10) / 10 : null;
  const gauges = [
    gauge("gpu", shortName(card?.name ?? ""), gpu, min.gpu.score, best?.gpu.score ?? null, [min.gpu.text, best?.gpu.text ?? ""]),
    gauge("cpu", shortName(pc.cpu), cpu, min.cpu.score, best?.cpu.score ?? null, [min.cpu.text, best?.cpu.text ?? ""]),
    gauge("memory", gb(memory), memory, min.memory, best?.memory ?? null, [gb(min.memory), gb(best?.memory)]),
  ];
  const has = (level: Level) => gauges.some((g) => g.level === level);
  // Ekran kartı bilinmeden "çalışır" denmez.
  const level: Level = has("low") ? "low" : gauges[0]!.level === "unknown" ? "unknown" : has("ok") || has("unknown") ? "ok" : "great";
  return { game, level, gauges, frames: framesOf(gauges, !!best?.gpu.score) };
}

/**
 * Önerilen parçalarla 1080p'de ~60, en az istenenle ~30 kare varsayılır; yapımcıların çoğu gereksinimi buna göre yazar.
 * Gerçek hız ayarlara ve sahneye göre değişir, ekranda da böyle denir.
 */
function framesOf([gpu, cpu]: Gauge[], known: boolean): Fit["frames"] {
  if (gpu!.share === null) return undefined;
  const base = known ? 60 : 30;
  const limit = cpu!.share === null ? Infinity : base * 1.5 * cpu!.share;
  const at = (k: number) => tidy(Math.min(240, limit, base * gpu!.share! * k));
  return [at(1), at(0.67), at(0.36)];
}
const tidy = (n: number) => (n < 20 ? Math.max(1, Math.round(n)) : Math.round(n / 5) * 5);

/** Velmor'un söyleyeceği tek cümle */
export function sayFit({ game, level, gauges }: Fit): string {
  const weak = gauges.filter((g) => g.level === "low").map((g) => PART[g.part]());
  if (level === "great") return t`${game.name} bu bilgisayarda rahat çalışır.`;
  if (level === "ok") return t`${game.name} çalışır, ama ayarları biraz kısmanız gerekir.`;
  if (level === "unknown") return t`${game.name} için emin olamadım: ekran kartını karşılaştıramadım.`;
  return weak.length > 1 ? t`${game.name} bu bilgisayarda zorlanır. Yetmeyenler: ${weak.join(", ")}.` : t`${game.name} bu bilgisayarda zorlanır. Yetmeyen: ${weak[0]!}.`;
}
export const PART: Record<Gauge["part"], () => string> = { gpu: () => t("Ekran kartı¦parça"), cpu: () => t("İşlemci¦parça"), memory: () => t("Bellek¦parça") };

// ---- Söz ----

const PC = "(?:bende|benim bilgisayar\\w*|bu bilgisayar\\w*|bilgisayar\\w*|bu laptop\\w*|laptop\\w*|pc\\w*|bu pc\\w*|sistemim\\w*)";
const RUNS = "(?:calisir|calistirir|acilir|acar|kaldirir|oynanir|oynatir|gider|kasar|ceker|oynayabilir)";
const ASKED: Record<Lang, RegExp[]> = {
  tr: [new RegExp(`^(.*?) ?${PC} (?:rahat |iyi |akici )?${RUNS} ?m[iu]\\w*$`), new RegExp(`^${PC} (.+?) (?:rahat |iyi |akici )?${RUNS} ?m[iu]\\w*$`)],
  de: [/^(?:lauft|funktioniert|geht) (.+?) (?:auf (?:meinem|diesem) (?:pc|computer|rechner|laptop)|bei mir)$/, /^(?:schafft|packt) (?:mein|dieser) (?:pc|computer|rechner|laptop) (.+)$/],
  en: [/^can (?:i|my (?:pc|computer|laptop)|this (?:pc|computer|laptop)) run (.+)$/, /^(?:will|does|can) (.+?) run on (?:my|this) (?:pc|computer|laptop)$/],
};
/** Bilgisayarın kendi parçaları ve genel sözler oyun adı değildir. */
const NOT_GAME = /^(?:(?:mikrofon|kamera|yazici|klavye|fare|mouse|kulaklik|hoparlor|internet|wifi|bluetooth|ses|velmor|jarvis|windows|bu program|bu uygulama|discord|spotify|chrome)\w*)$/;
const NONE = /^(?:|bu|bu oyun|bir oyun|oyun|hangi oyun|this|this game|a game|dieses spiel|das spiel|das)$/;

/** Sözdeki oyunun adı; oyun söylenmediyse boş yazı, söz bununla ilgili değilse `null` */
export function fitWish(text: string, lang: Lang): string | null {
  const said = fold(text).replace(/^(?:peki|acaba|velmor|jarvis|efendim|ya) /, "").replace(/ acaba\b/, "");
  for (const re of ASKED[lang]) {
    const name = re.exec(said)?.[1]?.replace(/^(?:peki|acaba) /, "").replace(/'\w{1,4}$/, "").replace(/ (?:oyunu\w*|game|spiel)$/, "").trim();
    if (name === undefined || NOT_GAME.test(name)) continue;
    return NONE.test(name) ? "" : name;
  }
  return null;
}
