import type { Lang, Place, Routine, ScreenInfo, Step } from "./types";
import { recall, span } from "./about";
import { SITES, toSite } from "./actions";
import { findApp, isBrowser } from "./apps";
import { parseDevice } from "./devices";
import type { Source } from "./brain";
import { complete, type Known } from "./follow";
import { corrected, correction, findFix, type Effect, type Hearing } from "./repair";
import { endMode, endsMode, startMode } from "./session";
import { Store } from "./store";
import { exchange, exchangeOf, lifeAsked, lifeOf, lookUp, topicOf } from "./knowledge";
import { findRoutine, matchRoutine, toAction } from "./routines";
import { screenTitle, takeScreen } from "./screens";
import { guess } from "./guess";
import { newTalk, smallTalk, YES, type Talk } from "./talk";
import { alike } from "./sound";
import { distance, fold, mend, plainly, words } from "./text";
import { runTool, type ToolContext } from "./tools";
import { askedAbout, findPlaces, forecast, headlines, newsPage, placeNames, sunText, weatherText, type Question } from "./world";

/**
 * Claude'a gitmeden anlaşılan komutlar: ücretsiz, internetsiz ve anında.
 * Kalıplar bilerek dardır; emin olunmayan cümle `null` döner ve Claude'a (varsa) bırakılır.
 */
export interface LocalContext {
  tools: ToolContext;
  apps: string[];
  screens?: ScreenInfo[];
  /** Cevabın dayandığı bağlantılar buraya eklenir. */
  sources?: Source[];
  /** Claude bağlı değilken selamlaşma, hafıza ve mod oluşturma da burada karşılanır. */
  alone: boolean;
  /** Son önerinin devamı ("evet", "başka") için oturum boyunca aynı nesne verilir. */
  talk?: Talk;
  now?: Date;
  /** Aynı sesin diğer yazılışları; yalnızca söz anlaşılmayınca istenir. */
  others?: () => Promise<Hearing[]>;
  /** Yanlış duyulan sözün ne olarak anlaşıldığı ekranda görünsün. */
  onFix?: (heard: string, say: string) => void;
  /** Düzeltilen söz bir modsa onu başlatır. */
  start?: (routine: Routine) => Promise<void>;
}

// ---- Sayılar ----

const NUMBER_WORDS: Record<string, number> = {
  sifir: 0, bir: 1, iki: 2, uc: 3, dort: 4, bes: 5, alti: 6, yedi: 7, sekiz: 8, dokuz: 9,
  on: 10, yirmi: 20, otuz: 30, kirk: 40, elli: 50, altmis: 60, yetmis: 70, seksen: 80, doksan: 90, yuz: 100,
  yarim: 0.5, ein: 1, eine: 1, einer: 1, zwei: 2, drei: 3, vier: 4, funf: 5, zehn: 10, zwanzig: 20,
  one: 1, two: 2, three: 3, four: 4, five: 5, ten: 10, twenty: 20,
};

/** `i` konumunda başlayan sayıyı ve kapladığı kelime sayısını bulur: "otuz beş" → 35, 2. */
function numberAt(w: string[], i: number): { value: number; size: number } | null {
  const digits = /^(eksi)?(\d+(?:virgul\d+)?)(?:'.*)?$/.exec(w[i] ?? "");
  let value = digits ? Number(digits[2]!.replace("virgul", ".")) * (digits[1] ? -1 : 1) : NUMBER_WORDS[(w[i] ?? "").split("'")[0]!];
  if (value === undefined) return null;
  let size = 1;
  const unit = NUMBER_WORDS[w[i + 1] ?? ""];
  if (!digits && value >= 10 && unit !== undefined && unit >= 1 && unit <= 9) {
    value += unit;
    size++;
  }
  if (w[i + size] === "bucuk") {
    value += 0.5;
    size++;
  }
  return { value, size };
}

function firstNumber(w: string[]): number | undefined {
  for (let i = 0; i < w.length; i++) {
    const n = numberAt(w, i);
    if (n) return n.value;
  }
  return undefined;
}

// ---- Uygulama ve siteler ----

/** Windows'un dili ne olursa olsun Türkçe söylenebilsin. */
const APP_ALIASES: Record<string, string[]> = {
  "hesap makinesi": ["Hesap Makinesi", "Calculator", "Rechner"],
  "not defteri": ["Not Defteri", "Notepad", "Editor"],
  ayarlar: ["Ayarlar", "Settings", "Einstellungen"],
  "dosya gezgini": ["Dosya Gezgini", "File Explorer", "Explorer"],
  dosyalar: ["Dosya Gezgini", "File Explorer", "Explorer"],
  "gorev yoneticisi": ["Görev Yöneticisi", "Task Manager", "Task-Manager"],
  kamera: ["Kamera", "Camera"],
  takvim: ["Takvim", "Calendar", "Kalender"],
  fotograflar: ["Fotoğraflar", "Photos", "Fotos"],
  "hava durumu": ["Hava Durumu", "Weather", "Wetter"],
  tarayici: ["Google Chrome", "Firefox", "Brave", "Opera", "Microsoft Edge"],
  "vs code": ["Visual Studio Code"],
};

/** "spotify'ı", "discordu", "hesap makinesini" → eksiz adayları da dener. */
function stems(name: string): string[] {
  const base = name.replace(/'.*$/, "").trim();
  return [...new Set([base, base.replace(/(?:[yn])?[iu]$/, ""), base.replace(/(?:[yn])?[ea]$/, "")])].filter((x) => x.length >= 2);
}

function appNamed(name: string, apps: string[]): string | undefined {
  const list = apps.map((a) => ({ name: a }));
  for (const stem of stems(name)) {
    const alias = Object.entries(APP_ALIASES).find(([k]) => k === stem || (k.length >= 6 && distance(k, stem) <= 1))?.[1];
    for (const a of alias ?? []) {
      const exact = apps.find((x) => fold(x) === fold(a));
      if (exact) return exact;
    }
    const found = findApp(stem, list);
    if (found) return found.name;
  }
  return undefined;
}

const siteNamed = (name: string) => stems(name).map((s) => SITES[s.replace(/ /g, "")]).find(Boolean);

// ---- Tek adımlık komutlar ----

const POLITE = /^(?:lutfen|hadi|haydi|simdi|bana|bitte|please|can you|could you|kannst du|once|sonra|ve) | (?:lutfen|bitte|please|misin|misiniz|musun|musunuz|hemen|simdi)$/g;

function tidy(text: string): string {
  let t = fold(text);
  for (let prev = ""; prev !== t; ) {
    prev = t;
    t = t.replace(POLITE, "").trim();
  }
  return t.replace(/\b(acar|kapatir|baslatir|calistirir|yapar)$/, (m) => ({ acar: "ac", kapatir: "kapat", baslatir: "baslat", calistirir: "calistir", yapar: "yap" })[m]!);
}

const OPEN = /^(.+?) (?:uygulamasini |oyununu |sitesini )?(?:ac|baslat|calistir)$|^(?:offne|starte|open|start|launch) (.+)$/;
const CLOSE = /^(.+?) (?:uygulamasini |oyununu )?kapat$|^(?:schliesse|beende|close|quit) (.+)$/;
const VOLUME = /^(?:bilgisayarin )?(?:sesi?|ses seviyesini|ses duzeyini|lautstarke|volume|set volume|ton)\b/;
const MEDIA = /\b(?:muzi\w*|sarki\w*|parca\w*|video\w*|musik|lied|song|music|track|video)\b/;

function volumeOf(t: string): string | null {
  if (!VOLUME.test(t)) return null;
  const n = firstNumber(t.replace(VOLUME, "").trim().split(" "));
  const up = /\b(artir|arttir|yukselt|lauter|up|louder|increase)\b/.test(t);
  const down = /\b(kis|azalt|dusur|alcalt|leiser|down|quieter|decrease)\b/.test(t);
  if (n !== undefined) {
    if (n > 100 || !Number.isInteger(n)) return null;
    return up ? `+${n}` : down ? `-${n}` : String(n);
  }
  if (up) return "+15";
  if (down) return "-15";
  if (/\b(kapat|sustur|sessize al|aus|mute|off)$/.test(t)) return "mute";
  return /\b(ac|an|on|unmute)$/.test(t) ? "unmute" : null;
}

function mediaOf(t: string): string | null {
  if (!MEDIA.test(t) || t.split(" ").length > 5) return null;
  if (/\b(sonraki\w*|siradaki\w*|gec|degistir|nachste\w*|next|skip)\b/.test(t)) return "next";
  if (/\b(onceki\w*|vorherige\w*|letzte\w*|previous)\b/.test(t)) return "previous";
  return /\b(durdur|duraklat|baslat|devam|oynat|cal|pause|pausiere|stopp?|weiter|resume|play|spiele)\b/.test(t) ? "play_pause" : null;
}

const SEARCH = /^(google'?d[ae]n?|youtube'?d[ae]n?|internette|internetten|webde) .+ (?:ara|arat|arastir|bul)$/;

function searchUrl(raw: string): string | null {
  const tokens = raw.trim().replace(/[.!?]+$/, "").split(/\s+/);
  const t = tokens.map(fold).join(" ");
  const go = (site: string, q: string) =>
    (/youtube/.test(site) ? "https://www.youtube.com/results?search_query=" : "https://www.google.com/search?q=") + encodeURIComponent(q);
  const m = SEARCH.exec(t);
  if (m) return go(m[1]!, tokens.slice(1, -1).join(" "));
  const other = /^(?:suche|search)(?: (?:auf|bei|on))?(?: (google|youtube))?(?: (?:nach|for))? /.exec(t);
  return other ? go(other[1] ?? "", tokens.slice(other[0].trim().split(" ").length).join(" ")) : null;
}

const IN_BROWSER = /^(chrome|firefox|edge|opera|brave|vivaldi|tarayici)(?:'?(?:n?d[ae]n?|t[ae]n?|y?l[ae]))$/;
const GO = /\b(ac|git|gir|open|offne|visit|besuche)\b/;

/** "Chrome'da YouTube'u aç", "Chrome'u aç trendyol.com'a gir" */
function parseBrowse(text: string, apps: string[]): Step | null {
  const tokens = text.trim().replace(/[.!?]+$/, "").split(/\s+/);
  const w = tokens.map(fold);
  if (!GO.test(w.join(" "))) return null;
  let at = w.findIndex((x) => IN_BROWSER.test(x));
  let from = at;
  if (at < 0) {
    // "open youtube in chrome", "chrome'u aç youtube'a git"
    at = w.findIndex((x) => isBrowser(x.replace(/'.*$/, "")));
    if (at < 0) return null;
    from = /^(in|on|mit|im)$/.test(w[at - 1] ?? "") ? at - 1 : at;
    if (from === at && !/^[dt][ae]n?$/.test(w[at + 1] ?? "") && w.filter((x) => GO.test(x)).length < 2) return null;
  }
  // Eki ayrı yazılmış olabilir: "chrome da youtube aç"
  const end = /^[dt][ae]n?$/.test(w[at + 1] ?? "") ? at + 2 : at + 1;
  const app = appNamed(w[at]!.replace(IN_BROWSER, "$1"), apps);
  if (!app || !isBrowser(app)) return null;
  const rest = [...tokens.slice(0, from), ...tokens.slice(end)].filter((x) => !GO.test(fold(x)) && !/^(ve|sonra|and|und|google|sitesini|sitesine)$/.test(fold(x)));
  const url = siteIn(rest);
  return url ? { action: "open_app", value: app, url } : null;
}

/** Kelimelerden site bulur: "YouTube'u", "trendyol.com'a", "hepsi burada.com" değil. */
function siteIn(tokens: string[]): string | undefined {
  const typed = tokens.map((x) => toSite(x.replace(/['’]\p{L}*$/u, ""))).find(Boolean);
  return typed ?? siteNamed(tokens.map(fold).join(" "));
}

/** Cümleyi mod adımına çevirir; mod oluştururken de tek başına komutta da kullanılır. */
export function parseStep(text: string, apps: string[], screens: ScreenInfo[] = []): Step | null {
  const device = parseDevice(text, screens);
  if (device) return device;
  const on = takeScreen(text, screens);
  if (on) {
    const step = on.screen ? parseStep(on.rest, apps) : null;
    return step && (step.action === "open_app" || step.action === "open_url") ? { ...step, screen: String(on.screen!.number) } : null;
  }
  const browse = parseBrowse(text, apps);
  if (browse) return browse;
  const url = searchUrl(text);
  if (url) return { action: "open_url", value: url };
  const t = tidy(text);

  const volume = volumeOf(t);
  if (volume) return { action: "volume", value: volume };
  const media = mediaOf(t);
  if (media) return { action: "media", value: media };
  const plan = /^(?:bilgisayari )?(yuksek performans|dengeli|tasarruf|guc tasarrufu|pil tasarrufu)(?: modu\w*)?(?:na)?(?: (?:yap|ac|gec|al|ayarla))?$/.exec(t);
  if (plan) return { action: "power_plan", value: plan[1] === "yuksek performans" ? "yüksek performans" : plan[1] === "dengeli" ? "dengeli" : "tasarruf" };
  const wait = /^(.+) (?:saniye|sekunden?|seconds?) (?:bekle|warten?|wait)$/.exec(t);
  const seconds = wait && firstNumber(wait[1]!.split(" "));
  if (seconds) return { action: "wait", value: String(seconds) };
  const said = /^(.+?)["”']? (?:de|soyle)$/i.exec(text.trim().replace(/[.!]+$/, ""));
  if (said) return { action: "say", value: said[1]!.replace(/^["“']/, "") };

  const open = OPEN.exec(t);
  if (open) {
    const name = (open[1] ?? open[2])!;
    const app = appNamed(name, apps);
    if (app) return { action: "open_app", value: app };
    const site = siteNamed(name) ?? siteIn(text.trim().replace(/[.!?]+$/, "").split(/\s+/).filter((x) => /\p{L}\.\p{L}/u.test(x)));
    return site ? { action: "open_url", value: site } : null;
  }
  const close = CLOSE.exec(t);
  const app = close && appNamed((close[1] ?? close[2])!, apps);
  return app ? { action: "close_app", value: app } : null;
}

// ---- Zamanlayıcı, saat, hesap ----

const UNITS: [RegExp, number][] = [
  [/^(saniye\w*|sekunden?|seconds?)$/, 1],
  [/^(dakika\w*|dk|minuten?|minutes?)$/, 60],
  [/^(saat|saatlik|saatligine|stunden?|hours?)$/, 3600],
];
const TIMER = /\b(hatirlat\w*|zamanlayici\w*|alarm\w*|haber ver|sayac\w*|geri say\w*|sure tut|(?:saniye|dakika|saat) (?:tut|say)|timer|wecker|erinnere?|remind)\b/;
const TIMER_FILLER = /^(sonra|icin|sonraya|sonrasina|geri|say\w*|sure|sureli|tut|lutfen|bir|bana|beni|kur|baslat|ayarla|ver|haber|in|me|mich|an|to|a|set|stelle|einen|auf|for|den|zamanlayici\w*|alarm\w*|sayac\w*|timer|wecker|hatirlat\w*|remind|erinnere?)$/;

export function parseTimer(text: string): { seconds: number; label: string } | null {
  const tokens = text.trim().replace(/[.!?]+$/, "").split(/\s+/);
  const w = tokens.map(fold);
  if (!TIMER.test(w.join(" "))) return null;
  let seconds = 0;
  const used = new Set<number>();
  for (let i = 0; i < w.length; i++) {
    const n = numberAt(w, i);
    const unit = n && UNITS.find(([re]) => re.test(w[i + n.size] ?? ""));
    if (!n || !unit) continue;
    seconds += n.value * unit[1];
    for (let j = i; j <= i + n.size; j++) used.add(j);
    i += n.size;
  }
  if (seconds < 1 || seconds > 86400) return null;
  const label = tokens.filter((_, i) => !used.has(i) && !TIMER_FILLER.test(w[i]!)).join(" ");
  return { seconds: Math.round(seconds), label };
}

const OPERATORS: Record<string, (a: number, b: number) => number> = {
  arti: (a, b) => a + b, eksi: (a, b) => a - b, carpi: (a, b) => a * b, bolu: (a, b) => a / b,
  plus: (a, b) => a + b, minus: (a, b) => a - b, mal: (a, b) => a * b, times: (a, b) => a * b, geteilt: (a, b) => a / b,
};

function calculate(text: string): number | null {
  const w = words(text.replace(/(^|\s)-(?=\d)/g, "$1eksi").replace(/(\d),(?=\d)/g, "$1virgul").replace(/(\d)\s*[x×*]\s*(?=\d)/g, "$1 carpi ").replace(/(\d)\s*\+\s*(?=\d)/g, "$1 arti ").replace(/(\d)\s*[÷/]\s*(?=\d)/g, "$1 bolu "))
    .filter((x) => !/^(kac|eder|yapar|ne|was|ist|what|is|what's|durch|hesapla|esittir)$/.test(x));
  const a = numberAt(w, 0);
  const op = a && OPERATORS[w[a.size] ?? ""];
  const b = op && numberAt(w, a.size + 1);
  if (!a || !op || !b || a.size + 1 + b.size !== w.length) return null;
  const result = op(a.value, b.value);
  return Number.isFinite(result) ? result : null;
}

// ---- Cevaplar ----

export const L = {
  tr: { time: "Saat", noted: "Not aldım", timer: "Tamam, süre dolunca haber veririm", up: "Süre doldu", language: "Artık Türkçe konuşuyorum" },
  de: { time: "Es ist", noted: "Notiert", timer: "Gut, ich melde mich, wenn die Zeit um ist", up: "Die Zeit ist um", language: "Ab jetzt spreche ich Deutsch" },
  en: { time: "It is", noted: "Noted", timer: "Very well, I shall let you know when time is up", up: "Time is up", language: "I shall speak English from now on" },
} satisfies Record<Lang, Record<string, string>>;

const DONE = {
  tr: { open: (x: string) => `${x} açılıyor`, close: (x: string) => `${x} kapatılıyor`, ok: "Hemen" },
  de: { open: (x: string) => `${x} wird geöffnet`, close: (x: string) => `${x} wird geschlossen`, ok: "Sofort" },
  en: { open: (x: string) => `Opening ${x}`, close: (x: string) => `Closing ${x}`, ok: "Right away" },
};

const LOCALE = { tr: "tr-TR", de: "de-DE", en: "en-GB" } as const;

/**
 * Anlaşıldıysa söylenecek cevabı döndürür, anlaşılmadıysa `null`.
 * Claude yokken anlaşılmayan cümle bir de kibar ekleri atılıp yazım hataları düzeltilerek denenir; Claude bozuk yazımı zaten anlar.
 */
export async function runLocal(text: string, ctx: LocalContext): Promise<string | null> {
  if (!ctx.alone) {
    // Jarvis'in kendiliğinden sorduğu sorunun cevabı; Claude o soruyu bilmez.
    const { offer } = ctx.talk ?? {};
    if (offer?.kind === "command" && YES.test(fold(text))) {
      ctx.talk!.offer = undefined;
      return run(offer.text, ctx);
    }
    return understand(text, ctx);
  }
  const { store } = ctx.tools;
  const heard = lastMiss.get(store);
  lastMiss.delete(store);
  const reply = await answer(text, ctx);
  const at = (ctx.now ?? new Date()).getTime();
  if (reply === null || ctx.talk?.offer?.kind === "command") {
    lastMiss.set(store, { text, at });
  } else if (heard && at - heard.at < REPEAT_MS && !correction(text) && alike(heard.text, text) >= 0.6) {
    // Anlaşılmayan söz hemen ardından anlaşılır biçimde tekrarlandı: demek ki o kastedilmişti.
    store.learn(heard.text, text, false);
  }
  return reply;
}

/** Son anlaşılmayan söz */
const lastMiss = new WeakMap<Store, { text: string; at: number }>();
const REPEAT_MS = 90_000;

async function answer(text: string, ctx: LocalContext): Promise<string | null> {
  const talk = (ctx.talk ??= newTalk());
  const meant = ctx.tools.store.state.settings.lang === "tr" && correction(text);
  const right = meant && (await corrects(meant, ctx));
  if (typeof right === "string") return right;
  const full = completed(text, ctx);
  talk.asked = full ?? undefined;
  if (full) return (await understand(full, ctx)) ?? (await lookedUp(full, ctx)) ?? (await understand(text, ctx));
  for (const said of new Set([text.trim(), plainly(text), plainly(mend(text))])) {
    const reply = await understand(said, ctx);
    if (reply !== null) return reply;
  }
  const { store } = ctx.tools;
  if (store.state.settings.lang !== "tr") return lookedUp(text, ctx);
  if (store.kind === "web" && onlyOnPc(text)) return `Bunu yalnızca bilgisayardaki Jarvis yapabilir${store.state.settings.honorific ? `, ${store.state.settings.honorific}` : ""}.`;
  const fix = await findFix(text, (await ctx.others?.()) ?? [], { state: store.state, apps: ctx.apps, effect: (say) => effectOf(say, ctx) });
  if (fix?.sure) {
    ctx.onFix?.(text, fix.say);
    return run(fix.say, ctx);
  }
  const found = await lookedUp(text, ctx);
  if (found) return found;
  const near = guess(text);
  if (near?.sure) return understand(near.say, ctx);
  const say = fix && (!near || fix.score >= 0.8) ? fix.say : near?.say;
  if (!say) return null;
  talk.offer = { kind: "command", text: say, ...(fix?.say === say && { heard: text }) };
  return `Şunu mu demek istediniz: “${say}”?`;
}

/** Cümleyi kullanıcı söylemiş gibi çalıştırır; mod da olabilir. Mod kendi sözünü söylediği için cevabı boştur. */
async function run(text: string, ctx: LocalContext): Promise<string | null> {
  const routine = matchRoutine(text, ctx.tools.store.state.routines);
  if (routine) {
    await (ctx.start ? ctx.start(routine) : startMode(routine, ctx.tools));
    return "";
  }
  const full = completed(text, ctx);
  return (full && (await understand(full, ctx))) || understand(text, ctx);
}

/** "Hayır, Spotify dedim": önceki sözü düzeltir, öğrenir ve bu kez doğrusunu yapar. */
async function corrects(meant: string, ctx: LocalContext): Promise<string | null> {
  const { store } = ctx.tools;
  const now = (ctx.now ?? new Date()).getTime();
  const before = store.state.log.filter((x) => x.who === "user" && now - Date.parse(x.at) < REPEAT_MS * 2).at(-1)?.text;
  const fixed = before ? corrected(before, meant) : null;
  if (fixed) store.learn(fixed.heard, fixed.meant, true);
  const say = fixed?.say ?? meant;
  const reply = (await run(say, ctx)) ?? (say === meant ? null : await run(meant, ctx));
  if (reply !== null) return reply;
  return fixed ? `Aklımda tuttum: “${fixed.heard}” duyarsam “${fixed.meant}” anlayacağım.` : null;
}

/** Cümlenin ne yapacağına bakar ama yapmaz: hiçbir uygulama açılmaz, kayıt değişmez, internete çıkılmaz. */
async function effectOf(text: string, ctx: LocalContext): Promise<Effect> {
  const { store } = ctx.tools;
  if (matchRoutine(text, store.state.routines) || endsMode(text) !== null || placeSaid(text)) return "act";
  let acts = false;
  const touched = () => void (acts = true);
  const copy = new Store(store.kind, { getItem: () => null, setItem: touched });
  copy.state = structuredClone({ ...store.state, log: store.state.log.slice(-8) });
  const tools: ToolContext = {
    store: copy,
    act: async () => (touched(), { ok: true, message: "" }),
    confirm: async () => (touched(), false),
    say: touched,
    sleep: async () => {},
    get: async () => Promise.reject(new Error("deneme")),
  };
  const dry: LocalContext = { ...ctx, tools, sources: [], talk: { ...(ctx.talk ?? newTalk()), used: new Set(ctx.talk?.used) } };
  const reply = await understand(completed(text, dry) ?? text, dry);
  return reply === null ? "no" : acts ? "act" : "answer";
}

/** Telefonda anlaşılan ama tarayıcının izin vermediği istek: parlaklık, ses düzeyi, mod bitirme... */
function onlyOnPc(text: string): boolean {
  return [text, plainly(text)].some((x) => {
    const step = parseStep(x, []);
    return endsMode(x) !== null || (!!step && toAction(step) !== null && step.action !== "open_url" && step.action !== "open_app" && step.action !== "close_app");
  });
}

/** Uygulama listesi gelmeden cevaplanabilir mi? Söz yapılmadan denenir; listeye bakılırsa ya da anlaşılmazsa beklemek gerekir. */
export async function answersNow(text: string, ctx: LocalContext): Promise<boolean> {
  let looked = false;
  const apps = new Proxy<string[]>([], { get: (list, key) => ((looked = true), Reflect.get(list, key)) });
  const effect = await effectOf(text, { ...ctx, apps });
  return effect !== "no" && !looked;
}

const notesOf = ({ settings, memory }: ToolContext["store"]["state"]): string[] =>
  [...settings.about.split(/\n+|(?<=[.!?])\s+/), ...memory.map((m) => m.text)].map((n) => n.trim()).filter(Boolean);

const MEMORY_MS = 6 * 3_600_000;

/** Yarım soruyu son saatlerdeki sorulara bakarak tamamlar. Sorular kayıttan okunur; Jarvis kapanıp açılsa da unutulmaz. */
function completed(text: string, ctx: LocalContext): string | null {
  const { state } = ctx.tools.store;
  if (state.settings.lang !== "tr") return null;
  const now = (ctx.now ?? new Date()).getTime();
  const known: Known = {
    notes: notesOf(state),
    sum: calculate,
    timer: (x) => parseTimer(x) !== null,
    app: (x) => {
      const step = parseStep(x, ctx.apps, ctx.screens);
      return step?.action === "open_app" || step?.action === "close_app" ? step.value : undefined;
    },
  };
  const history: string[] = [];
  for (const e of state.log.filter((x) => x.who === "user" && now - Date.parse(x.at) < MEMORY_MS).slice(-8)) history.unshift(complete(e.text, history, known) ?? e.text);
  return complete(text, history, known) ?? complete(mend(text), history, known);
}

/** "Az önce ne sordum?", "Ne dedin?" */
function remembered(text: string, ctx: LocalContext, sir: (s: string) => string): string | null {
  const t = fold(text);
  const said = (who: "user" | "assistant") => ctx.tools.store.state.log.filter((x) => x.who === who).map((x) => x.text);
  if (/^(ne dedin|ne demistin|son ne dedin|az once ne dedin|anlamadim|duyamadim|tekrar (et|soyle|eder misin|soyler misin)|tekrarla|tekrarlar misin|bir daha soyle\w*)( jarvis)?$/.test(t)) return said("assistant").at(-1) ?? null;
  if (/\b(onceki|eski|son) (sorularim|sorduklarim)\b|\bneler sor(dum|mustum)\b/.test(t)) {
    const list = said("user").slice(-5);
    return list.length ? `Son sorduklarınız: ${list.map((x) => `“${x}”`).join(", ")}.` : null;
  }
  if (/\b(az once|demin|en son|son olarak|once) ne (sor|de|soyle)(dim|dum|mistim|mustum)\b|\b(son|onceki) sorum (ne|neydi|nedir)$|^ne (sormustum|demistim)$/.test(t)) {
    const last = said("user").at(-1);
    return last ? sir(`“${last}” demiştiniz`) : null;
  }
  return null;
}

async function understand(text: string, ctx: LocalContext): Promise<string | null> {
  const { store } = ctx.tools;
  const { lang, honorific } = store.state.settings;
  const sir = (s: string) => `${[s.replace(/[.!]+$/, ""), honorific].filter(Boolean).join(", ")}.`;
  const tool = async (name: string, input: unknown) => (await runTool(name, input, ctx.tools)).text;
  const t = tidy(text);
  const now = ctx.now ?? new Date();

  if (/^(?:su an(?:da)? |simdi )?(?:saat(?:in)? kac(?:ti|tir)?(?: oldu| su an| simdi)?|saati (?:soyle\w*|ogren\w*)|saate bak\w*|saat ne|saat)$|^wie spat ist es$|^wieviel uhr ist es$|^what time is it$|^what's the time$/.test(t)) {
    return sir(`${L[lang].time} ${now.toLocaleTimeString(LOCALE[lang], { hour: "2-digit", minute: "2-digit" })}`);
  }
  if (/^bugun (gunlerden ne|ayin kaci|hangi gun|tarih ne)$|^(bugunun tarihi|tarih)( ne| nedir)?$|^welcher tag ist heute$|^what day is it( today)?$/.test(t)) {
    return sir(now.toLocaleDateString(LOCALE[lang], { weekday: "long", day: "numeric", month: "long", year: "numeric" }));
  }
  const running = () => store.state.timers.filter((x) => x.at > now.getTime());
  const asked = ctx.talk?.wantsTime ? parseTimer(`${text} sayaç kur`) : null;
  if (ctx.talk) ctx.talk.wantsTime = false;
  const timer = parseTimer(text) ?? asked;
  if (timer) {
    const { seconds, label } = timer;
    store.setTimers([...running(), { label, at: now.getTime() + seconds * 1000 }]);
    return sir(lang === "tr" ? `${span(seconds * 1000)} sonra haber vereceğim` : L[lang].timer);
  }
  if (lang === "tr") {
    const counted = counting(t, now.getTime(), ctx);
    if (counted) return sir(counted);
    const ending = store.kind === "desktop" ? endsMode(text) : null;
    if (ending !== null) return finish(ending, ctx, sir);
  }
  const sum = calculate(text);
  if (sum !== null) return sir(sum.toLocaleString(LOCALE[lang], { maximumFractionDigits: 4 }));

  const device = store.kind === "desktop" ? parseDevice(text, ctx.screens) : null;
  if (device) {
    const result = await ctx.tools.act(toAction(device)!);
    return result.ok ? sir(result.message) : result.message;
  }

  if (store.kind === "desktop") {
    if (/^(bilgisayarin durumu|sistem durumu|durum raporu|systemstatus|system status|status report)( ne| nasil| nedir)?$|^(pil|sarj|batarya|akku|battery)\w*( \w+)?( ne kadar| kac| durumu)?( kaldi)?$/.test(t)) {
      return tool("get_device_status", {});
    }
    const power: [RegExp, string][] = [
      [/^(bilgisayari )?(kapatmayi iptal et|kapanmayi iptal et)$/, "cancel_shutdown"],
      [/^bilgisayari yeniden baslat$|^starte den computer neu$|^restart the computer$/, "restart"],
      [/^bilgisayari kapat$|^fahre den computer herunter$|^shut down the computer$/, "shutdown"],
      [/^bilgisayari (uyut|uyku moduna al)$/, "sleep"],
      [/^(bilgisayari|ekrani) kilitle$|^sperre den computer$|^lock the computer$/, "lock"],
    ];
    if (/^(?:son )?(?:obs |ekran |oyun )?kayit(?:lar)?(?:in|im|imin|larin|larimin)? klasor\w* (?:ac|goster)$|^(?:obs )?kayitlar(?:i|imi|ini) (?:ac|goster)$/.test(t)) {
      const { ok, message } = await ctx.tools.act({ type: "recordings" });
      return ok ? sir(message) : message;
    }
    const hit = power.find(([re]) => re.test(t));
    if (hit) return tool("system_power", { value: hit[1] });
  }

  const place = placeSaid(text);
  if (place) return sir(await tool("set_location", { place }));
  const question = askedAbout(text);
  if (question) {
    const reply = await world(question, ctx);
    if (reply !== null) return reply;
  }

  const screens = ctx.screens ?? [];
  const on = takeScreen(text, screens);
  if (on && store.kind === "web") return sir("Ekran seçme yalnızca bilgisayarda çalışır");
  if (on && !on.screen) return `${sir(`${on.asked.replace(/(ekran|monitör)\S*$/i, "$1")} diye bir ekran bulamadım`)} Bağlı ekranlar: ${screens.filter((s) => s.connected).map(screenTitle).join(", ")}.`;
  const move = on && MOVE.exec(tidy(on.rest));
  const moved = move && (appNamed((move[1] ?? move[2])!, ctx.apps) ?? move[1] ?? move[2]);
  if (moved) {
    const result = await ctx.tools.act({ type: "move_app", name: moved, screen: String(on!.screen!.number) });
    return result.ok ? sir(result.message) : result.message;
  }

  if (ctx.alone) {
    const reply = await alone(text, t, ctx, sir, tool);
    if (reply !== null) return reply;
  }

  const step = parseStep(text, ctx.apps, screens);
  const action = step && toAction(step);
  if (!action || (store.kind === "web" && action.type !== "open_url")) return null;
  const result = await ctx.tools.act(action).catch((e: unknown) => ({ ok: false, message: e instanceof Error ? e.message : String(e) }));
  if (!result.ok) return result.message;
  const said = DONE[lang];
  if ("screen" in action && action.screen && lang === "tr") return sir(result.message);
  if (action.type === "open_app") return sir(said.open(action.url ? new URL(action.url).hostname.replace(/^www\./, "") : action.name));
  if (action.type === "close_app") return sir(said.close(action.name));
  return sir(action.type === "open_url" || action.type === "media" ? said.ok : result.message);
}

/** Çalışan sayaçlar ve kronometre: kurma dışındaki her şey. `t`: sadeleştirilmiş söz */
function counting(t: string, now: number, ctx: LocalContext): string | null {
  const { store } = ctx.tools;
  const left = store.state.timers.filter((x) => x.at > now).sort((a, b) => a.at - b.at);
  const wait = /^(?:sure|sayac|zamanlayici|hatirlatici|alarm)\w*(?: tam)?(?: bitmesine)? (?:kac (saniye|dakika|saat|gun)|ne kadar)(?: sure| zaman)? (?:kaldi|var)$/.exec(t);
  if (wait || /^(?:(?:hangi|calisan|acik|kurulu) )?(?:sayac|zamanlayici|hatirlatici)(?:lar\w*)?(?: var(?: mi)?| neler| goster| soyle)$/.test(t)) {
    if (!left.length) return "Şu an çalışan bir sayaç ya da hatırlatıcı yok";
    return left.map((x) => `${x.label ? `“${x.label}” için ` : ""}${span(x.at - now, wait?.[1])} kaldı`).join(". ");
  }
  const cancel = /^(?:(.+?) )?(?:sayac|zamanlayici|hatirlatici|hatirlatma|alarm|geri sayim)\w* (?:iptal(?: et| eder| edin)?|durdur|kapat|sil|kaldir|bitir|sifirla|vazgec)$/.exec(t);
  if (cancel) {
    if (!left.length) return "Çalışan bir sayaç yok";
    const which = (cancel[1] ?? "").replace(/^(?:tum|butun|hepsi|son|su|bu)$/, "");
    const named = which ? left.filter((x) => x.label && (fold(x.label).includes(which) || which.includes(fold(x.label)))) : [];
    const gone = named.length ? named : /^son /.test(t) ? [store.state.timers.filter((x) => x.at > now).at(-1)!] : left;
    store.setTimers(left.filter((x) => !gone.includes(x)));
    return gone.length > 1 ? `${gone.length} sayaç iptal edildi` : "Sayaç iptal edildi";
  }
  if (/^(?:(?:bir|yeni) )?(?:sayac|zamanlayici|geri sayim|alarm)\w* (?:kur|baslat|ayarla|ac|olustur)$/.test(t)) {
    (ctx.talk ??= newTalk()).wantsTime = true;
    return "Ne kadar süre? Örneğin “5 dakika” deyin";
  }
  if (!/\bkronometre\w*\b/.test(t)) return null;
  const since = store.state.stopwatch;
  if (/\b(?:baslat|ac|kur|calistir|sifirla|yeniden)$/.test(t)) return store.setStopwatch(now), "Kronometre başladı";
  if (!since) return "Kronometre çalışmıyor. “Kronometreyi başlat” diyebilirsiniz";
  const passed = span(Math.max(1000, now - since));
  if (/\b(?:durdur|bitir|kapat|dur|iptal et)$/.test(t)) return store.setStopwatch(0), `Kronometre durdu: ${passed}`;
  return `${passed} oldu`;
}

/** "Modu bitir", "Oyun modunu kapat". `named`: söylenen mod adı, söylenmediyse "" */
async function finish(named: string, ctx: LocalContext, sir: (s: string) => string): Promise<string | null> {
  const { store } = ctx.tools;
  const { active, routines } = store.state;
  const wanted = named && (active?.names.find((n) => fold(n).startsWith(named)) ?? findRoutine(`${named} modu`, routines)?.name);
  // "Uçak modunu kapat" gibi Jarvis'in bilmediği bir mod
  if (named && !wanted) return null;
  if (!active) return sir(`${wanted ? `${wanted} şu an açık değil` : "Şu an açık bir mod yok"}. Bir modu başlattıktan sonra “modu bitir” derseniz her şeyi eski hâline döndürürüm`);
  if (wanted && !active.names.includes(wanted)) {
    (ctx.talk ??= newTalk()).offer = { kind: "command", text: "modu bitir" };
    return `Şu an ${wanted} değil, ${active.names.join(" ve ")} açık. Onu bitireyim mi?`;
  }
  return endMode(ctx.tools);
}

const MOVE = /^(.+?) (?:penceresini |uygulamasini )?(?:tasi|al|gotur|gecir|gonder|at|koy)$|^(?:verschiebe|bewege|move|put|send) (.+)$/;

/** "Konumum Berlin", "Berlin'de yaşıyorum" */
function placeSaid(text: string): string | null {
  const t = fold(text);
  const m =
    /^(?:benim )?(?:konumum|konumumu|yasadigim yer|sehrim) (?:artik )?(.+?)(?: olarak)?(?: (?:yap|olsun|ayarla|degistir|kaydet))?$/.exec(t) ??
    /^(?:ben )?(.+) (?:yasiyorum|oturuyorum)$/.exec(t) ??
    /^(?:ich wohne in|mein standort ist|i live in|my location is) (.+)$/.exec(t);
  if (!m || /^(ne|nedir|nerede|neresi)$/.test(m[1]!)) return null;
  const wanted = m[1]!.split(" ");
  const tokens = text.trim().replace(/[.!?]+$/, "").split(/\s+/);
  const at = tokens.map(fold).findIndex((_, i, all) => wanted.every((x, j) => all[i + j] === x));
  return at < 0 || wanted.length > 3 ? null : tokens.slice(at, at + wanted.length).join(" ");
}

const ASK_PLACE = {
  tr: "Bunun için konumunuzu bilmem gerek. “Konumum Berlin” diyebilir ya da Ayarlar, Genel bölümünden ekleyebilirsiniz.",
  de: "Dafür brauche ich Ihren Standort. Sagen Sie zum Beispiel: Ich wohne in Berlin.",
  en: "I need your location for that. You may say: I live in London.",
} satisfies Record<Lang, string>;

/** Hava, güneş saatleri ve haberler. Bilinmeyen yer adını (varsa) Claude'a bırakır. */
async function world(q: Question, ctx: LocalContext): Promise<string | null> {
  const { store, get } = ctx.tools;
  const { place: home, settings } = store.state;
  const { lang } = settings;
  try {
    if (q.kind === "news") {
      if (q.local && !home) return ASK_PLACE[lang];
      const topic = q.local ? home!.name : q.topic;
      if (store.kind === "web") {
        await ctx.tools.act({ type: "open_url", url: newsPage(topic, lang) });
        return { tr: "Haberleri açıyorum.", de: "Ich öffne die Nachrichten.", en: "Opening the news." }[lang];
      }
      const list = await headlines(topic, lang, get);
      if (!list.length) return { tr: `${topic} hakkında yeni haber bulamadım.`, de: `Zu ${topic} finde ich nichts Neues.`, en: `I found no recent news about ${topic}.` }[lang];
      ctx.sources?.push(...list.map((x) => ({ title: x.source || x.title, url: x.url })));
      const intro = topic
        ? { tr: `${topic} haberleri`, de: `Nachrichten zu ${topic}`, en: `News about ${topic}` }[lang]
        : { tr: "Öne çıkan haberler", de: "Die wichtigsten Nachrichten", en: "Top stories" }[lang];
      return `${intro}. ${list.map((x) => (/[.!?…]$/.test(x.title) ? x.title : `${x.title}.`)).join(" ")}`;
    }
    let place: Place | null | undefined = home;
    if (q.place) {
      place = undefined;
      for (const name of placeNames(q.place)) place ??= (await findPlaces(name, lang, get))[0];
      if (!place) return ctx.alone ? { tr: `“${q.place}” adında bir yer bulamadım.`, de: `Einen Ort namens ${q.place} finde ich nicht.`, en: `I cannot find a place called ${q.place}.` }[lang] : null;
    }
    if (!place) return ASK_PLACE[lang];
    const f = await forecast(place, get);
    return q.kind === "sun" ? sunText(place, f, q.day, q.which, lang) : weatherText(place, f, q.day, lang);
  } catch {
    return { tr: "Bilgiye ulaşamadım. İnternet bağlantısını kontrol edin.", de: "Ich erreiche die Quelle nicht. Bitte prüfen Sie die Internetverbindung.", en: "I cannot reach the source. Please check the internet connection." }[lang];
  }
}

/** Başka hiçbir şeye uymayan bilgi soruları: "Kuantum fiziği nedir?", "Dolar kaç TL?" */
async function lookedUp(text: string, ctx: LocalContext): Promise<string | null> {
  const { store, get } = ctx.tools;
  const { lang, honorific } = store.state.settings;
  try {
    const money = exchangeOf(text);
    if (money) {
      const n = (x: number) => x.toLocaleString(LOCALE[lang], { maximumFractionDigits: 2 });
      return `${n(money.amount)} ${money.from[1]} ${n(await exchange(money, get))} ${money.to[1]}${{ tr: " ediyor", de: "", en: "" }[lang]}${honorific ? `, ${honorific}` : ""}.`;
    }
    const life = lang === "tr" ? lifeAsked(text) : null;
    const topic = topicOf(text);
    const found = life ? await lifeOf(life, get, ctx.now ?? new Date()) : topic && (await lookUp(topic, lang, get, /\bdaha fazla\b/.test(fold(text))));
    if (!found) return null;
    ctx.sources?.push({ title: `Vikipedi: ${found.title}`, url: found.url });
    return found.text;
  } catch {
    return null; // İnternet yoksa ya da kaynak cevap vermiyorsa sıradaki yol denensin.
  }
}

/** Claude bağlı değilken: ayarlar, hafıza, mod oluşturma ve kısa selamlaşmalar. */
async function alone(
  text: string,
  t: string,
  ctx: LocalContext,
  sir: (s: string) => string,
  tool: (name: string, input: unknown) => Promise<string>,
): Promise<string | null> {
  const { store } = ctx.tools;
  const { settings, routines } = store.state;
  const tokens = text.trim().replace(/[.!?]+$/, "").split(/\s+/);

  const notes = notesOf(store.state);

  const mode = parseMode(text, ctx.apps, ctx.screens);
  if (mode) {
    if (!mode.steps.length) return `${mode.name} için ne yapayım? Şöyle söyleyebilirsiniz: “${mode.name} oluştur, Spotify'ı aç, sesi 30 yap”.`;
    await tool("save_routine", { name: mode.name, steps: mode.steps });
    const missed = mode.unknown.length ? ` Şunu anlayamadım: ${mode.unknown.join(", ")}. Ayarlar, Modlar bölümünden ekleyebilirsiniz.` : "";
    return sir(`${mode.name} ${mode.steps.length} adımla kaydedildi`) + missed;
  }
  if (/^(hangi|ne) (modlar|komutlar)\w*( var)?$|^(modlari|komutlari|modlarimi|komutlarimi) (say|listele|goster|soyle)$/.test(t)) {
    return routines.length ? `Kayıtlı ${routines.length} mod var: ${routines.map((r) => r.name).join(", ")}.` : sir("Henüz kayıtlı mod yok");
  }
  const remove = /^(.+ mod)\w* sil$/.exec(t);
  const target = remove && findRoutine(`${remove[1]}u`, routines);
  if (target) {
    if (!(await ctx.tools.confirm(`“${target.name}” silinsin mi?`))) return sir("Silmedim");
    return sir(await tool("delete_routine", { name: target.name }));
  }

  const note = /^(unutma|sunu unutma|aklinda tut|sunu hatirla|hafizana kaydet|sunu not al|not al|merk dir|remember that|remember) /.exec(t + " ");
  if (note && tokens.length > note[1]!.split(" ").length) {
    await tool("remember", { text: tokens.slice(note[1]!.split(" ").length).join(" ") });
    return sir(L[settings.lang].noted);
  }
  if (/^(hafizanda ne var|neler hatirliyorsun|ne hatirliyorsun|(benim )?hakkimda ne biliyorsun)$/.test(t)) {
    return notes.length ? `Hatırladıklarım: ${notes.map((n) => n.replace(/[.!]+$/, "")).join(". ")}.` : sir("Hafızamda henüz bir şey yok");
  }
  const known = recall(text, notes, ctx.now ?? new Date(), settings.honorific);
  if (known) return known;

  const name = /^(?:bundan sonra |artik )?(?:senin )?(?:yeni )?adin (?:artik )?(.+?)(?: olsun)?$/.exec(t);
  if (name && !/^(ne|nedir)$/.test(name[1]!)) {
    const at = tokens.map(fold).findIndex((x) => x === "adin") + 1;
    const chosen = tokens.slice(at).filter((x) => !/^(artik|olsun)$/.test(fold(x))).join(" ");
    await tool("update_settings", { assistantName: chosen });
    return sir(`Bundan sonra adım ${chosen}`);
  }
  const title = /^bana (.+) (de|diye hitap et|diye seslen)$/.exec(fold(text));
  if (title) {
    const chosen = tokens.slice(1, 1 + title[1]!.split(" ").length).join(" ");
    await tool("update_settings", { honorific: chosen });
    return `Nasıl isterseniz, ${chosen}.`;
  }
  const speech = /^(turkce|almanca|ingilizce) (?:konus|cevap ver)$|^(?:sprich|speak|rede) (turkisch|deutsch|englisch|turkish|german|english)$/.exec(t);
  if (speech) {
    const l = (speech[1] ?? speech[2])!;
    const next: Lang = /^(turk)/.test(l) ? "tr" : /^(alman|deutsch|german)/.test(l) ? "de" : "en";
    await tool("update_settings", { lang: next });
    return `${L[next].language}, ${store.state.settings.honorific}.`;
  }
  const pace = /^(?:biraz )?(?:daha )?(yavas|hizli) konus$/.exec(t);
  if (pace) {
    await tool("update_settings", { speechRate: Math.round((settings.speechRate + (pace[1] === "hizli" ? 0.15 : -0.15)) * 100) / 100 });
    return sir("Böyle nasıl");
  }

  if (/^(merhaba|selam|hey|gunaydin|iyi gunler|iyi aksamlar|hallo|guten (tag|morgen|abend)|hello|hi|good (morning|evening))$/.test(t)) {
    const h = (ctx.now ?? new Date()).getHours();
    const part = h < 5 ? 2 : h < 11 ? 0 : h < 18 ? 1 : 2;
    const greet = { tr: ["Günaydın", "İyi günler", "İyi akşamlar"], de: ["Guten Morgen", "Guten Tag", "Guten Abend"], en: ["Good morning", "Good afternoon", "Good evening"] };
    return sir(greet[settings.lang][part]!);
  }
  if (/^(iyi geceler|gute nacht|good night)$/.test(t)) return sir({ tr: "İyi geceler", de: "Gute Nacht", en: "Good night" }[settings.lang]);
  if (/^nasilsin$|^wie geht's$|^wie geht es dir$|^how are you$/.test(t)) {
    return sir({ tr: "Tüm sistemler kusursuz çalışıyor, teşekkür ederim", de: "Alle Systeme laufen einwandfrei, danke der Nachfrage", en: "All systems are running flawlessly, thank you" }[settings.lang]);
  }
  if (/^(cok )?(tesekkurler|tesekkur ederim|sag ol|sagol|danke|thanks|thank you)$/.test(t)) return sir({ tr: "Rica ederim", de: "Stets zu Diensten", en: "My pleasure" }[settings.lang]);
  if (/^(sen )?(kimsin|adin ne|adin nedir)$|^wer bist du$|^who are you$/.test(t)) {
    return sir({ tr: `Ben ${settings.assistantName}, kişisel asistanınız`, de: `Ich bin ${settings.assistantName}, Ihr persönlicher Assistent`, en: `I am ${settings.assistantName}, your personal assistant` }[settings.lang]);
  }
  if (settings.lang === "tr") {
    const said = await smallTalk(text, {
      talk: (ctx.talk ??= newTalk()),
      apps: ctx.apps,
      routines,
      honorific: settings.honorific,
      assistantName: settings.assistantName,
      now: ctx.now ?? new Date(),
      desktop: store.kind === "desktop",
      run: (command, heard) => {
        if (heard) store.learn(heard, command, true);
        return run(command, ctx);
      },
      saveMode: (name, steps) => tool("save_routine", { name, steps }),
      search: async (q) => void (await ctx.tools.act({ type: "open_url", url: `https://www.google.com/search?q=${encodeURIComponent(q)}` })),
    });
    const again = said ?? remembered(text, ctx, sir);
    if (again !== null) return again;
    const howLong = /^(?:tam )?(?:olarak )?(?:daha )?(kac (?:saniye|dakika|saat|gun|hafta|ay)|ne kadar)(?: zaman| sure)? (?:kaldi|kalmis)$/.exec(t);
    if (howLong) {
      // Çalışan sayaç varsa kastedilen odur; yoksa tahmin etmek yerine sorar.
      const now = (ctx.now ?? new Date()).getTime();
      const left = store.state.timers.some((x) => x.at > now) ? counting(`sure ${howLong[1]} kaldi`, now, ctx) : null;
      return left ? sir(left) : "Neye ne kadar kaldığını soruyorsunuz? Örneğin “Doğum günüme kaç saat kaldı?” diyebilirsiniz.";
    }
  }
  if (/\b(ne|neler)( \S+){0,2} (yapabil(iyor|ir)\w*|yaparsin)$|^yardim( et| eder misin)?$|\bne ise yar\w*|\bwas kannst du\b|\bwhat can you do\b|^help$|^hilfe$/.test(t)) return sir(HELP);
  return null;
}

export const HELP =
  "Modlarınızı çalıştırır, uygulama ve site açıp kapatır, ses ve müziği ayarlar, saati, tarihi ve pili söyler, " +
  "ekran parlaklığını, ses çıkışını ve fare ışığını değiştirir, kamerayla el hareketlerinizi izler, havayı ve haberleri okur, sayaç ve hatırlatıcı kurar, hesap yapar, not alır, film, oyun ve mod önerir, merak ettiğiniz konuları araştırırım";

/** "Ders modu oluştur, VS Code'u aç, sesi 20 yap" */
export function parseMode(text: string, apps: string[], screens: ScreenInfo[] = []): { name: string; steps: Step[]; unknown: string[] } | null {
  const [head, ...rest] = text
    .trim()
    .replace(/[.!]+$/, "")
    .split(/\s*[,;]\s*|:\s+|\s+(?:ve|sonra)\s+/)
    .filter(Boolean);
  const tokens = (head ?? "").split(/\s+/);
  const w = tokens.map(fold);
  if (!/\b(olustur|ekle|kaydet|hazirla)$/.test(w.join(" "))) return null;
  const at = w.findIndex((x) => /^mod(u|unu|u'nu)?$/.test(x));
  const first = w[0] === "yeni" ? 1 : 0;
  if (at <= first) return null;
  const plain = tokens.slice(first, at).join(" ");
  const steps: Step[] = [];
  const unknown: string[] = [];
  for (const clause of rest) {
    const step = parseStep(clause, apps, screens);
    if (step) steps.push(step);
    else unknown.push(clause);
  }
  return { name: `${plain.charAt(0).toLocaleUpperCase("tr")}${plain.slice(1)} modu`, steps, unknown };
}
