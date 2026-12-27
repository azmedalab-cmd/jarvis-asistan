import type { Lang, Place, Routine, ScreenInfo, Step } from "./types";
import { recall, span } from "./about";
import { AGREED, asksFact, carried, type Known as Told, isName, isOwn, REFUSED, research, shorter, sideBySide, subjectOf, unknowable, unknown, wantsLess, wantsMore } from "./know";
import { aboutPerson, fromPack } from "./pack";
import { applyManner, aside, mannerWish, rehearseManner, social } from "./persona";
import { keywords, kin, pastOf, rehearsePast, search } from "./past";
import { asksOwnPast, fromPast, noteWork, pastWish, resumeWith, tellPast, withReplies } from "./past-talk";
import { wantedOf } from "./relations";
import { alarmAt, cancelWish, everyday } from "./everyday";
import { reckoned } from "./sums";
import { fromWikidata } from "./wikidata";
import { clockAsked, clockOf, commonFact, factAsked, factOf } from "./ask";
import { aboutEvent, birthday, clarify, forbids, homeWish, listen, solve, unfinished, wrongGuess, type ChatContext, type Expect } from "./chat";
import { SITES, toSite } from "./actions";
import { findApp, isBrowser } from "./apps";
import { agenda, agendaWish, briefing, wantsBriefing } from "./agenda";
import { desktopWish, rehearsal } from "./desktop";
import { answerPaper } from "./sheet";
import { tellTodos, todoWish } from "./todos";
import { parseDevice } from "./devices";
import type { Source } from "./brain";
import { askFact, asksSecret, current, forgets, isQuestion, keyOf, learned, mentions, secret } from "./facts";
import { complete, type Known } from "./follow";
import { firstNumber, numberAt, spaced } from "./numbers";
import { calculate, calendar, convert, discount, hhmm, longDay, parseAlarm, share } from "./reckon";
import { corrected, correction, findFix, replaceNear, type Effect, type Hearing } from "./repair";
import { endMode, endsMode, startMode } from "./session";
import { Store } from "./store";
import { exchange, exchangeOf, lifeAsked, lifeOf, asksWhyKnown, lookUp, moneySaid, topicOf, type Article } from "./knowledge";
import { findRoutine, matchRoutine, toAction } from "./routines";
import { screenTitle, takeScreen } from "./screens";
import { despair, feeling } from "./feelings";
import { guess } from "./guess";
import { hasKey, KEY_TYPED, keyWish, tellKey } from "./key-help";
import { newTalk, smallTalk, YES, type Talk } from "./talk";
import { alike } from "./sound";
import { isWord } from "./lexicon";
import { repairs } from "./typo";
import { personNames } from "./about";
import { asideOff, borrowed, clauses, isGreeting, manyWishes, runOn, wishLike } from "./split";
import { casual, distance, fold, mend, plainly } from "./text";
import { loosely } from "./loose";
import { pilotWish } from "./pilot";
import { remind } from "./reminders";
import { NOT_CONFIRMED, pilot, playFirstVideo, runTool, type ToolContext } from "./tools";
import { askedAbout, findPlaces, forecast, headlines, newsPage, placeNames, sunText, weatherText, type Question } from "./world";
import { voiceWish } from "./voice-wish";
import { t as phrase } from "../i18n";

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
  /** Bağlı olan Claude değil, ücretsiz sohbet: kağıttaki yazıyı okuyan araç ona verilmez. */
  free?: boolean;
  /** Söz seçimi; testlerde sabitlenir. */
  random?: () => number;
  /** Son önerinin devamı ("evet", "başka") için oturum boyunca aynı nesne verilir. */
  talk?: Talk;
  now?: Date;
  /** Aynı sesin diğer yazılışları; yalnızca söz anlaşılmayınca istenir. */
  others?: () => Promise<Hearing[]>;
  /** Yanlış duyulan sözün ne olarak anlaşıldığı ekranda görünsün. */
  onFix?: (heard: string, say: string) => void;
  /** Düzeltilen söz bir modsa onu başlatır. */
  start?: (routine: Routine) => Promise<void>;
  /** Aynı cümlede daha önce söylenen parçalar; kayıtta henüz yoktur. */
  earlier?: string[];
  /** Söz öncekilere bakılmadan, tek başına anlaşılsın. */
  fresh?: boolean;
  /** Atölye: düzeltilmiş ya da bölünmüş söz de orada yapılabilsin. */
  studio?: { hears(text: string): boolean; run(text: string): void };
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
const VOLUME = /^(?:bilgisayarin )?(?:sesi?|sesini|ses seviyesini|ses duzeyini|lautstarke|volume|set volume|ton)\b/;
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
  if (/\b(sonuna|sonuna kadar|full|fulle|tam|maksimum|en yuksek\w*|en yukseg\w*)\b/.test(t)) return "100";
  if (/\b(yariya|yarisina|yari)\b/.test(t)) return "50";
  if (up) return "+15";
  if (down) return "-15";
  if (/\b(kapat|sustur|sessize al|aus|mute|off)$/.test(t)) return "mute";
  if (/\b(biraz|az|bir tik|bi tik|daha) (daha )?ac$/.test(t)) return "+15";
  return /\b(ac|an|on|unmute)$/.test(t) ? "unmute" : null;
}

function mediaOf(t: string): string | null {
  if (!MEDIA.test(t) || t.split(" ").length > 5) return null;
  if (/\b(sonraki\w*|siradaki\w*|gec|degistir|nachste\w*|next|skip)\b/.test(t)) return "next";
  if (/\b(onceki\w*|vorherige\w*|letzte\w*|previous)\b/.test(t)) return "previous";
  return /\b(durdur|duraklat|baslat|devam|oynat|cal|kapat|kes|sustur|pause|pausiere|stopp?|weiter|resume|play|spiele)\b/.test(t) ? "play_pause" : null;
}

const SEARCH = /^(google'?d[ae]n?|youtube'?d[ae]n?|internette|internetten|webde) .+ (?:ara|arat|arastir|bul)$/;

function searchUrl(raw: string): string | null {
  const tokens = raw.trim().replace(/[.!?]+$/, "").split(/\s+/);
  const t = tokens.map(fold).join(" ");
  const go = (site: string, q: string) =>
    (/youtube/.test(site) ? "https://www.youtube.com/results?search_query=" : "https://www.google.com/search?q=") + encodeURIComponent(q);
  // "YouTube'da lofi aç", "Spotify'dan Barış Manço çal"
  const on = /^(youtube|spotify|netflix)'?[dt][ae]n? (?:bana )?(.+) (?:ac|cal|oynat|izle|dinle|baslat|goster|bul|ara|arat)$/.exec(t);
  if (on) {
    const first = on[0].split(" ").length - on[2]!.split(" ").length - 1;
    const q = tokens.slice(first, -1).join(" ");
    return on[1] === "youtube" ? go("youtube", q) : `${on[1] === "spotify" ? "https://open.spotify.com/search/" : "https://www.netflix.com/search?q="}${encodeURIComponent(q)}`;
  }
  const play = /^(?:bana |biraz |simdi )*(.+?) (?:cal|calsana|calar misin)$/.exec(t);
  if (play && !MEDIA.test(play[1]!) && play[1]!.split(" ").length <= 4 && !/^(bir sey|bir seyler|onu|bunu|sunu|devam|tekrar|yeniden|kapi\w*|zil\w*)$/.test(play[1]!)) {
    const from = tokens.findIndex((x) => fold(x) === play[1]!.split(" ")[0]);
    return go("youtube", tokens.slice(from, from + play[1]!.split(" ").length).join(" "));
  }
  const m = SEARCH.exec(t);
  if (m) return go(m[1]!, tokens.slice(1, -1).join(" "));
  const other = /^(?:suche|search)(?: (?:auf|bei|on))?(?: (google|youtube))?(?: (?:nach|for))? /.exec(t);
  return other ? go(other[1] ?? "", tokens.slice(other[0].trim().split(" ").length).join(" ")) : null;
}

/** "YouTube'da lofi aç": arama yetmez, video açılsın. "… ara" ise yalnızca aramadır. */
function wantsVideo(raw: string): string | null {
  const tokens = raw.trim().replace(/[.!?]+$/, "").split(/\s+/);
  const m = /^youtube'?[dt][ae]n? (?:bana )?(.+) (?:ac|cal|oynat|izle|dinle|baslat)$/.exec(tokens.map(fold).join(" "));
  return m ? tokens.slice(-1 - m[1]!.split(" ").length, -1).join(" ") : null;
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
const TIMER = /\b(hatirlat\w*|uyar|uyarir|uyarsana|uyandir\w*|zamanlayici\w*|alarm\w*|haber ver|sayac\w*|geri say\w*|sure tut|(?:saniye|dakika|saat) (?:tut|say)|timer|wecker|erinnere?|remind)\b/;
const TIMER_FILLER = /^(sonra|uyar\w*|misin|icin|sonraya|sonrasina|geri|say\w*|sure|sureli|tut|lutfen|bir|bana|beni|kur|baslat|ayarla|ver|haber|in|me|mich|an|to|a|set|stelle|einen|auf|for|den|zamanlayici\w*|alarm\w*|sayac\w*|timer|wecker|hatirlat\w*|uyandir\w*|remind|erinnere?)$/;

export function parseTimer(text: string): { seconds: number; label: string } | null {
  const tokens = spaced(text).trim().replace(/[.!?]+$/, "").split(/\s+/);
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
export async function runLocal(raw: string, given: LocalContext): Promise<string | null> {
  // Şakacı kişilikte söz eklenebilsin diye yapılan işler ve sorulan onaylar izlenir.
  const done: { type: string; ok: boolean }[] = [];
  let asked = false;
  given.talk ??= newTalk();
  const { tools } = given;
  const reply = await heard(raw, {
    ...given,
    tools: {
      ...tools,
      act: async (a) => {
        const result = await tools.act(a);
        done.push({ type: a.type, ok: result.ok });
        return result;
      },
      confirm: (...x) => ((asked = true), tools.confirm(...x)),
    },
  });
  return reply && aside(reply, done, asked, { store: tools.store, talk: given.talk, now: given.now ?? new Date(), random: given.random ?? Math.random });
}

async function heard(raw: string, ctx: LocalContext): Promise<string | null> {
  // Sohbete yazılan anahtar saklanmaz, yapay zekâya da gitmez.
  if (hasKey(raw)) return KEY_TYPED[ctx.tools.store.state.settings.lang];
  // Uzun hafıza ilk sözde açılır, sonra sohbet kaydını kendisi izler.
  pastOf(ctx.tools.store);
  const { lang: spoken } = ctx.tools.store.state.settings;
  const text = (spoken === "tr" ? loosely(raw, ctx.now) : everyday(raw, spoken)) || raw;
  if (!ctx.alone) {
    // Velmor'un kendiliğinden sorduğu sorunun cevabı; Claude o soruyu bilmez.
    const { offer } = ctx.talk ?? {};
    if (offer?.kind === "command" && YES.test(fold(text))) {
      ctx.talk!.offer = undefined;
      return run(offer.text, ctx);
    }
    // Claude bağlıyken yalnızca tamamı burada anlaşılan çoklu istek burada yapılır.
    if (!manyWishes(text, ctx.tools.store.state.routines)) return understand(text, ctx);
    const list = await wishes(text, ctx);
    return list && !list.missed.length ? several(list, ctx) : null;
  }
  const { store } = ctx.tools;
  const missed = lastMiss.get(store);
  lastMiss.delete(store);
  const reply = await followed(text, ctx);
  const at = (ctx.now ?? new Date()).getTime();
  if (reply === null || ctx.talk?.offer?.kind === "command") {
    lastMiss.set(store, { text, at });
  } else if (missed && at - missed.at < REPEAT_MS && !correction(text) && alike(missed.text, text) >= 0.6) {
    // Anlaşılmayan söz hemen ardından anlaşılır biçimde tekrarlandı: demek ki o kastedilmişti.
    store.learn(missed.text, text, false);
  }
  return reply;
}

/** "Nerede kalmıştık"tan sonra "devam et": yalnızca bir bilgi sorusuysa konusu sürdürülür. */
resumeWith((question, reply, lang) => {
  const about = asksFact(question, lang) && !isOwn(question, lang) ? subjectOf(question, lang, reply) : undefined;
  return about ? { question, about, reply, told: 0, idle: 0 } : undefined;
});

/** Son anlaşılmayan söz */
const lastMiss = new WeakMap<Store, { text: string; at: number }>();
const REPEAT_MS = 90_000;

/** Bilgi cevabının ardı: "daha fazla anlat", "özetle", "und wann ist er gestorben"; bulunamayan sorunun aranması */
async function followed(text: string, ctx: LocalContext): Promise<string | null> {
  const talk = (ctx.talk ??= newTalk());
  const { lang, honorific } = ctx.tools.store.state.settings;
  const sir = (s: string) => `${s}${honorific ? `, ${honorific}` : ""}.`;
  const before = talk.known;
  talk.looked = false;
  turns.set(talk, { kept: new Map(), left: ASKS_MAX });
  if (lang !== "tr" && talk.offer?.kind === "do") {
    // "Soll ich die Zeit stoppen?" → "Ja"
    const { text: next } = talk.offer;
    talk.offer = undefined;
    if (AGREED.test(fold(text))) return run(next, ctx);
    if (REFUSED.test(fold(text))) return sir({ de: "Wie Sie wünschen", en: "As you wish" }[lang]);
  }
  if (lang !== "tr" && talk.offer?.kind === "search") {
    const { query } = talk.offer;
    const t = fold(text);
    if (AGREED.test(t) || REFUSED.test(t)) talk.offer = undefined;
    if (REFUSED.test(t)) return sir({ de: "Wie Sie wünschen", en: "As you wish" }[lang]);
    if (AGREED.test(t)) {
      await ctx.tools.act({ type: "open_url", url: `https://www.google.com/search?q=${encodeURIComponent(query)}` });
      return sir({ de: "Ich suche danach", en: "Searching for it" }[lang]);
    }
    talk.offer = undefined;
  }
  if (before && before.idle === 0) {
    if (wantsLess(text, lang)) return shorter(before.reply);
    if (wantsMore(text, lang)) {
      const more = await further(before, ctx);
      if (more) return more;
      talk.offer = { kind: "search", query: before.question };
      return { tr: `Bu konuda bildiğim bu kadar${honorific ? `, ${honorific}` : ""}. Devamını internette arayayım mı?`, de: `Mehr weiß ich dazu nicht${honorific ? `, ${honorific}` : ""}. Soll ich im Internet weitersuchen?`, en: `That is all I know about it${honorific ? `, ${honorific}` : ""}. Shall I search the web for more?` }[lang];
    }
  }
  const full = carried(text, lang, before);
  const reply = (full && (await answer(full, ctx))) ?? (await answer(text, ctx));
  if (reply !== null && talk.known !== before && talk.known) talk.known.reply = reply;
  else if (before) before.idle++;
  return reply ?? unknown(full ?? text, lang, honorific, talk);
}

/** Konunun ilk cevapta söylenmeyen kısmı */
async function further(known: Told, ctx: LocalContext): Promise<string | null> {
  const { store, get } = ctx.tools;
  if (!known.about || known.told === 2) return null;
  try {
    // Kısa cevap paketten geldiyse maddenin başı daha söylenmemiştir.
    const found = await lookUp(known.about, store.state.settings.lang, get, known.told === 1);
    if (!found || /^Vikipedi'nin özetinde/.test(found.text)) return null;
    ctx.talk!.known = { ...known, reply: found.text, told: known.told === 1 ? 2 : 1, idle: 0 };
    ctx.sources?.push({ title: `Vikipedi: ${found.title}`, url: found.url });
    return found.text;
  } catch {
    return null;
  }
}

async function answer(text: string, ctx: LocalContext): Promise<string | null> {
  const talk = (ctx.talk ??= newTalk());
  const meant = ctx.tools.store.state.settings.lang === "tr" && correction(text);
  const right = meant && (await corrects(meant, ctx));
  if (typeof right === "string") return right;
  const expects = talk.expects;
  talk.expects = undefined;
  if (ctx.tools.store.state.settings.lang === "tr" && forbids(text)) {
    const { honorific } = ctx.tools.store.state.settings;
    return `Peki${honorific ? `, ${honorific}` : ""}, olduğu gibi bırakıyorum.`;
  }
  const awaited = expects && (await expected(text, expects, ctx));
  if (typeof awaited === "string") return awaited;
  const { store } = ctx.tools;
  if (store.state.settings.lang === "tr") {
    const list = await wishes(text, ctx);
    if (list) return several(list, ctx);
    // Mod, çoklu istek sanıldığı için baştan denenmemiş olabilir.
    if (manyWishes(text, store.state.routines) && matchRoutine(text, store.state.routines)) return run(text, ctx);
  }
  const full = completed(text, ctx);
  talk.asked = full ?? undefined;
  if (full) {
    const reply = (await understand(full, ctx)) ?? (await lookedUp(full, ctx));
    if (reply !== null) return reply;
  }
  const start = { ...talk };
  let weak: { reply: string; talk: Talk } | undefined;
  for (const said of variants(text)) {
    const reply = await understand(said, ctx);
    if (reply === null) continue;
    if (!NOT_FOUND.test(reply)) return reply;
    weak ??= { reply, talk: { ...talk } };
    rewind(talk, start);
  }
  // Bilgi sorusunun konusu tanınmayan bir söz olabilir ("panda nedir"): önce yazıldığı gibi aranır.
  const topical = isTopic(text);
  if (!topical && !full) {
    const reply = await misspelt(text, ctx);
    if (reply !== null) return reply;
  }
  if (weak) {
    rewind(talk, weak.talk);
    return weak.reply;
  }
  if (full) return null;
  if (store.state.settings.lang !== "tr") return (await lookedUp(text, ctx)) ?? (topical ? misspelt(text, ctx) : null);
  if (store.kind === "web" && onlyOnPc(text)) return `Bunu yalnızca bilgisayardaki Velmor yapabilir${store.state.settings.honorific ? `, ${store.state.settings.honorific}` : ""}.`;
  for (const said of new Set([text.trim(), mend(text), casual(text)])) {
    const known = await lookedUp(said, ctx);
    if (known) return known;
  }
  const respelt = topical ? await misspelt(text, ctx) : null;
  if (respelt !== null) return respelt;
  // "Müziği durdur, annem çağırıyor"
  const head = asideOff(text);
  if (head) {
    for (const said of variants(head)) {
      const reply = await understand(said, ctx);
      if (reply !== null) return reply;
    }
    const known = await lookedUp(head, ctx);
    if (known) return known;
  }
  // Tek kelimeyle söylenen konu: "hava", "film"
  const topic = SHORT[fold(text)];
  if (topic) return understand(topic, ctx);
  if (absent(text, ctx) || unfinished(text)) return null;
  const heard = expects?.kind === "tell" ? listen(text, chatOf(ctx), true) : null;
  if (heard) return heard;
  // Yazılmış ve bütün sözleri doğru olan cümle yanlış yazılmış değildir: "defterimi okulda unuttum"
  const typed = !ctx.others && !store.state.fixes.length && fold(text).split(" ").every((w) => /\d/.test(w) || isWord(w.split("'")[0]!));
  const fix = typed ? null : await findFix(text, (await ctx.others?.()) ?? [], { state: store.state, apps: ctx.apps, effect: (say) => effectOf(say, ctx) });
  if (fix?.sure) {
    ctx.onFix?.(text, fix.say);
    return run(fix.say, ctx);
  }
  let near = guess(text);
  if (!near && !typed && !ctx.others) {
    // "keyfn nasl" → "keyfin nasıl"
    const [best] = repairs(text, namesFor(ctx), "tr", 1);
    if (best && best.cost <= SURE_TYPO.act && (near = guess(best.say))) ctx.onFix?.(text, best.say);
  }
  if (near?.sure) return understand(near.say, ctx);
  const say = fix && (!near || fix.score >= 0.8) ? fix.say : near?.say;
  if (!say) return null;
  talk.offer = { kind: "command", text: say, ...(fix?.say === say && { heard: text }) };
  return `Şunu mu demek istediniz: “${say}”?`;
}

function rewind(talk: Talk, to: Talk): void {
  for (const k of Object.keys(talk) as (keyof Talk)[]) if (!(k in to)) delete talk[k];
  Object.assign(talk, to);
}

/** Söz anlaşıldı ama adı geçen şey yok ya da zamanı eksik: orası yanlış yazılmış olabilir. */
const NOT_FOUND = /^Ne zaman hatırlatayım|adında (?:kurulu bir uygulama|açık bir uygulama|bir yer) bulamadım|^Einen Ort namens|^I cannot find a place/;
const isTopic = (x: string): boolean => !!(topicOf(x) || factAsked(x) || lifeAsked(x) || exchangeOf(x) || clockAsked(x) || wantedOf(x, "tr").length);

const SURE_TYPO = { act: 1.3, harmless: 2, answer: 3.2 };
/** Sayaç, hatırlatma ve arama sayfası: yanlışsa bir şey bozulmaz, ne anlaşıldığı da ekranda yazar. */
const HARMLESS = /^(?:[^{}]*@\d+|\{"type":"open_url","url":"https:\/\/www\.(?:google|youtube)\.com\/(?:search|results)[^}]*\})$/;
/** Yakın bedelli başka bir iş varsa hangisi olduğu sorulur. */
const RIVAL = 0.3;

/** Bu kullanıcının uygulamaları, modları, kişileri ve yeri: düzeltirken sözlüğe eklenir. */
function namesFor(ctx: LocalContext): string[] {
  const { settings, memory, routines, place } = ctx.tools.store.state;
  const people = personNames([settings.about, ...memory.map((m) => m.text)].join("\n").split("\n"));
  return [...ctx.apps.filter((a) => /^\p{L}[\p{L}\d ]{2,}$/u.test(a)), ...routines.flatMap((r) => [r.name, ...r.phrases]), ...people, ...(place ? [place.name] : [])];
}

/** Yanlış yazılmış söz: en az düzeltmeyle bir karşılığı olan yazılışı bulur. Bilgisayarı değiştiren tahmin emin değilse sorulur. */
async function misspelt(text: string, ctx: LocalContext): Promise<string | null> {
  const guarded = /\b(?:parola|sifre|pin|kart)/;
  const { store } = ctx.tools;
  const { lang } = store.state.settings;
  if (ctx.others || store.state.fixes.some((f) => replaceNear(text, f.heard, f.meant))) return null;
  const hits: { say: string; cost: number; fixed: number; trace: string; effect: Effect | "ask" | "home" }[] = [];
  for (const r of repairs(text, namesFor(ctx), lang)) {
    // "parlka" → "parola": söylenmemiş bir gizli bilgi konusu açılmaz.
    if (guarded.test(fold(r.say)) && !guarded.test(fold(text))) continue;
    if (r.cost > SURE_TYPO.answer || (hits[0] && r.cost > hits[0].cost + RIVAL)) break;
    for (const say of new Set(lang === "tr" ? [r.say, loosely(r.say, ctx.now) ?? r.say, plainly(r.say), casual(r.say), plainly(casual(r.say))] : [r.say])) {
      const trace: string[] = [];
      const effect = await effectOf(say, ctx, true, trace);
      const home = effect === "no" && r.fixed <= 0.6 && homeWish(say);
      if (effect === "no" && !isTopic(say) && !home) continue;
      hits.push({ say, cost: r.cost, fixed: r.fixed, trace: trace.join() || fold(say), effect: effect === "no" ? (home ? "home" : "ask") : effect });
      break;
    }
  }
  let looked = 0;
  for (const h of hits) {
    if (h.effect === "home") return unclear(h.say, ctx);
    if (h.effect === "ask") {
      const found = looked++ < 2 ? await lookedUp(h.say, ctx) : null;
      if (found === null) continue;
      ctx.onFix?.(text, h.say);
      return found;
    }
    const harmless = HARMLESS.test(h.trace);
    const rival = !harmless && hits.some((x) => x !== h && x.effect === "act" && x.trace !== h.trace);
    if (h.effect === "act" && (rival || h.fixed > (harmless ? SURE_TYPO.harmless : SURE_TYPO.act))) {
      (ctx.talk ??= newTalk()).offer = { kind: "command", text: h.say, heard: text };
      return { tr: `Şunu mu demek istediniz: “${h.say}”?`, de: `Meinten Sie „${h.say}“?`, en: `Did you mean “${h.say}”?` }[lang];
    }
    const reply = await run(h.say, ctx);
    if (reply === null) continue;
    ctx.onFix?.(text, h.say);
    return reply;
  }
  return null;
}

const SHORT: Record<string, string> = {
  hava: "bugün hava nasıl", "hava durumu": "bugün hava nasıl", film: "film öner", dizi: "film öner", oyun: "oyun öner", kitap: "kitap öner", yemek: "yemek öner",
  fikra: "fıkra anlat", saka: "fıkra anlat", haber: "günün haberleri", haberler: "günün haberleri", gundem: "günün haberleri", masal: "masal anlat",
};

/** Aynı isteğin dolaylı söylenişleri. Bilgisayarı değiştirenler ("ses çok yüksek") burada değildir: onlar sorulur (`guess.ts`). */
const REPHRASE: [RegExp, string][] = [
  [/^(?:bugun )?haber\w* (?:ne|neler) var(?: ne yok)?$/, "günün haberleri"],
  [/^(\S+) haberlerinde (?:ne|neler) var(?: ne yok)?$/, "$1 haberleri"],
  [/^(\S+?)'?[dt][ae]n cik$/, "$1 kapat"],
  [/^youtube'?da (.+?)(?: video\w*)? (?:bak|goster|izleyelim)$/, "youtube'da $1 ara"],
];
const rephrased = (text: string): string => {
  const t = fold(text);
  const hit = REPHRASE.find(([re]) => re.test(t));
  return hit ? t.replace(...hit) : text;
};

/** Sözün denenecek yazılışları: olduğu gibi, kibar ekleri atılmış, yazımı düzeltilmiş, baştaki dolgu sözü atılmış */
const variants = (text: string): Set<string> => {
  const bare = text.trim().replace(/^(?:tamam|peki|iyi|güzel|hayır|evet|ya|e|şey|hadi|bak)[,\s]+(?=\S+\s+\S)/iu, "");
  const spoken = casual(text);
  // "Bana ... söyle" kalıbında "bana" yer adı sanılmasın.
  if (/^bana .+ s[öo]yle\W*$/i.test(text.trim()) && !/^bana/i.test(spoken)) return new Set([spoken, plainly(spoken)]);
  return new Set([text.trim(), plainly(text), plainly(mend(text)), plainly(bare), plainly(mend(bare)), spoken, plainly(spoken), plainly(mend(spoken)), rephrased(spoken)]);
};

const chatOf = (ctx: LocalContext): ChatContext => {
  const { state } = ctx.tools.store;
  return { talk: (ctx.talk ??= newTalk()), honorific: state.settings.honorific, notes: notesOf(state), random: Math.random, last: state.log.filter((x) => x.who === "assistant").at(-1)?.text };
};

/** Claude yokken hiçbir yola uymayan sözün cevabı: yerinde bir soru, dürüst bir "yapamam" ya da arama önerisi */
export const unclear = (text: string, ctx: LocalContext): string => clarify(text, chatOf(ctx));

/** Kurulu olmayan bilinen programlar: benzer adlı başka bir uygulama açılmasın. */
const PROGRAMS = /^(foto ?sop|photoshop|word|excel|power ?point|premiere|after effects|illustrator|blender|unity|unreal|valorant|fortnite|league of legends|lol|gta\w*|pubg|cs ?go|counter strike|among us|telegram|zoom|teams|skype|vlc|obs|itunes|epic games|figma|canva|eclipse|pycharm|intellij|android studio)$/;
function absent(text: string, ctx: LocalContext): boolean {
  const name = OPEN.exec(tidy(plainly(text)))?.[1];
  return !!name && stems(name).some((x) => PROGRAMS.test(x)) && !appNamed(name, ctx.apps) && !siteNamed(name);
}

/** Velmor'un sorduğu sorunun cevabı. Söz kendi başına bir istekse `null`: o zaman her zamanki yol geçerlidir. */
async function expected(text: string, e: Expect, ctx: LocalContext): Promise<string | null> {
  const { store } = ctx.tools;
  const c = chatOf(ctx);
  const said = text.trim().replace(/[.!?…]+$/, "");
  const count = said.split(/\s+/).length;
  if (e.kind === "riddle") {
    const solved = solve(text, e, c);
    if (solved) return solved;
  }
  if (e.kind === "amend") {
    // "Yok, lahmacun aslında"
    if (count > 6 || isQuestion(text) || !/\b(yok|hayir|aslinda|pardon|yanlis|daha dogrusu)\b/.test(fold(said))) return null;
    const right = said.split(/\s+/).filter((x) => !/^(ya+|yok|hayir|aslinda|pardon|yanlis|soyledim|daha|dogrusu|dedim|olacak|olsun|o|degil)$/.test(fold(x))).join(" ");
    if (!right || right.split(" ").length > 3 || (await effectOf(right, { ...ctx, fresh: true })) !== "no") return null;
    await keep(`${e.what} ${right}`, ctx);
    return `Düzelttim${c.honorific ? `, ${c.honorific}` : ""}: ${right}.`;
  }
  if (e.kind === "tell" || count > 6 || isQuestion(text)) return null;
  const alone = await effectOf(text, { ...ctx, fresh: true });
  if (alone !== "no") return null;
  if (e.kind === "riddle") return count <= 4 ? wrongGuess(e, c) : null;
  if (e.kind === "fill") {
    const full = [e.before, said, e.after].filter(Boolean).join(" ");
    c.talk.asked = full;
    for (const x of variants(full)) {
      const reply = (await understand(x, ctx)) ?? (await lookedUp(x, ctx));
      if (reply !== null) return reply;
    }
    return clarify(full, c);
  }
  const value = said.replace(/^(?:bence|sanırım|galiba|benim|şey|tabii ki|tabii|kesinlikle)\s+/iu, "").replace(/\s+(?:dersi|dersinden|sanırım|galiba|tabii ki|tabii)$/iu, "");
  if (e.kind === "fact") {
    await keep(`${e.what} ${value}`, ctx);
    const sir = c.honorific ? `, ${c.honorific}` : "";
    if (keyOf(`${e.what} x`) !== "ad") return `${/^en (çok )?sevdi/i.test(e.what) ? "Güzel seçim. " : ""}Aklımda tutacağım${sir}.`;
    return `Memnun oldum, ${value.charAt(0).toLocaleUpperCase("tr")}${value.slice(1)}. Adınızı aklımda tutacağım${sir}.`;
  }
  if (count > 3) return null;
  const old = store.state.memory.find((m) => m.text === e.note);
  if (old) store.forget(old.id);
  await keep(e.note.replace(/: /, `: ${value.toLocaleLowerCase("tr")} `), ctx);
  c.talk.offer = { kind: "do", text: "25 dakikalık sayaç kur" };
  return `Aklımda: ${value.toLocaleLowerCase("tr")} sınavı${c.honorific ? `, ${c.honorific}` : ""}. Çalışmak için 25 dakikalık bir süre tutayım mı?`;
}

/** Hafızaya yazar; aynı konudaki eski not silinir. */
async function keep(text: string, ctx: LocalContext): Promise<void> {
  const { store } = ctx.tools;
  const key = keyOf(text);
  for (const m of store.state.memory.filter((x) => key && keyOf(x.text) === key)) store.forget(m.id);
  await runTool("remember", { text }, ctx.tools);
}

// ---- Birden çok istek ----

interface Wishes {
  parts: string[];
  /** Anlaşılmayan ama istek gibi görünen parçalar */
  missed: string[];
}

const ONE_WISH = /^([sb]unu (?:unutma|hatirla|not al|not et|aklinda tut)|unutma|aklinda tut|aklinda olsun|aklinda bulunsun|haberin olsun|hafizana kaydet|not al|not et|bana (bir )?(hikaye|masal|siir|mesaj)) |\bdogumu ve (gun )?batimi\b/;

/** Cümleyi, her parçası anlaşılacak biçimde böler; bölünmüyorsa `null`. Parçalar yapılmadan denenir. */
async function wishes(raw: string, ctx: LocalContext): Promise<Wishes | null> {
  const name = fold(ctx.tools.store.state.settings.assistantName);
  const text = raw.trim().split(/\s+/).filter((x) => fold(x) !== name).join(" ");
  const first = clauses(text);
  const t = fold(text);
  if ((first.length < 2 && runOn(text).length < 2) || ONE_WISH.test(`${t} `) || t.split(" ").length > 40) return null;
  if (parseMode(text, ctx.apps, ctx.screens) || parseBrowse(text, ctx.apps) || calculate(text) !== null) return null;
  // "Arama kutusuna kedi yaz ve ara" tek iştir.
  if (ctx.tools.pilot && pilotWish(text, ctx.tools.pilot.on)?.do === "type") return null;
  // Söylenen parçaların birbirini tamamlaması ("hava nasıl ve yarın") yalnızca açık ayraçla olur.
  const kind = async (part: string, before: string[], fresh: boolean): Promise<"act" | "answer" | "no"> => {
    const sub = { ...ctx, earlier: [...(ctx.earlier ?? []), ...before], fresh };
    for (const x of variants(part)) {
      const effect = await effectOf(x, sub);
      if (effect !== "no") return effect;
    }
    const full = fresh ? null : completed(part, sub);
    return ctx.alone && [part, full ?? part].some((x) => topicOf(x) || factAsked(x) || lifeAsked(x) || exchangeOf(x) || clockAsked(x)) ? "answer" : "no";
  };
  const parts: string[] = [];
  const missed: string[] = [];
  let wanted = 0;
  for (let i = 0; i < first.length; i++) {
    const part = first[i]!;
    // "Tamam", "peki" gibi dolgu sözleri cevap istemez.
    if (first.length > 1 && /^(tamam|peki|evet|hayir|sey|ya|lutfen|hadi|ok|simdi|iyi|guzel|harika|super|bak|bir)$/.test(fold(part))) continue;
    const list = runOn(part);
    if (list.length > 1) {
      const kinds: string[] = [];
      for (const x of list) kinds.push(await kind(x, [], true));
      // "Sesi kıs, parlaklığı da azalt, uyuyacağım": sondaki açıklama istek değildir.
      if (list.length > 2 && kinds.at(-1) === "no" && asideOff(`${list.at(-2)} ${list.at(-1)}`)) {
        list.pop();
        kinds.pop();
      }
      if (kinds.every((k) => k !== "no") && list.some((x, j) => !isGreeting(x) && (kinds[j] === "act" || wishLike(x) || isGreeting(list[0]!)))) {
        parts.push(...list);
        wanted += list.length;
        continue;
      }
      if (first.length < 2) return null;
    }
    if ((await kind(part, parts, false)) !== "no") {
      parts.push(part);
      if (wishLike(part) || (await kind(part, parts, false)) === "act" || topicOf(part)) wanted++;
      continue;
    }
    // Ortak fiil: "discord ve spotify'ı aç"
    // "Discord'u aç, bir de Spotify'ı": fiil önceki parçada da olabilir.
    const next = wishLike(part) ? undefined : first.slice(i + 1).find(wishLike) ?? first.slice(0, i).findLast(wishLike);
    let full: string | undefined;
    for (const x of next ? borrowed(part, next) : []) if (!full && !searchUrl(text) && (await kind(x, [], true)) !== "no") full = x;
    if (full) {
      parts.push(full);
      wanted++;
    } else if (wishLike(part)) missed.push(part);
    else return null;
  }
  if (!wanted || parts.length + missed.length < 2) return null;
  return { parts, missed };
}

/** Parçaları sırayla yapar; hitap yalnızca sonda kalır, anlaşılmayan kısım söylenir. */
async function several(list: Wishes, ctx: LocalContext): Promise<string> {
  const { honorific } = ctx.tools.store.state.settings;
  const replies: string[] = [];
  const done: string[] = [];
  for (const part of list.parts) {
    const sub: LocalContext = { ...ctx, talk: (ctx.talk ??= newTalk()), earlier: [...(ctx.earlier ?? []), ...done] };
    let reply = matchRoutine(part, ctx.tools.store.state.routines) ? await run(part, sub) : null;
    const full = reply === null ? completed(part, sub) : null;
    for (const x of reply === null ? new Set([...(full ? [full] : []), ...variants(part)]) : []) reply ??= await understand(x, sub);
    reply ??= ctx.alone ? await lookedUp(full ?? part, sub) : null;
    if (reply === null) list.missed.push(part);
    else if (reply && !replies.includes(reply)) replies.push(reply);
    done.push(part);
  }
  if (list.missed.length) replies.push(`${list.missed.map((x) => `“${x}”`).join(" ve ")} kısmını anlayamadım.`);
  const comma = honorific ? `, ${honorific}` : "";
  return replies.map((r, i) => (comma && i < replies.length - 1 ? r.split(comma).join("") : r)).join(" ");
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
async function effectOf(text: string, ctx: LocalContext, found = false, trace: string[] = []): Promise<Effect> {
  const { store } = ctx.tools;
  const mode = matchRoutine(text, store.state.routines);
  if (mode || endsMode(text) !== null || placeSaid(text)) {
    trace.push(mode ? mode.id : endsMode(text) !== null ? "modu bitir" : fold(text));
    return "act";
  }
  let acts = false;
  const touched = () => void (acts = true);
  const copy = new Store(store.kind, { getItem: () => null, setItem: touched });
  copy.state = structuredClone({ ...store.state, log: store.state.log.slice(-8) });
  rehearsePast(copy, store, touched);
  rehearseManner(copy, store, touched);
  const tools: ToolContext = {
    store: copy,
    act: async (a) => (touched(), trace.push(JSON.stringify(a)), { ok: true, message: "" }),
    confirm: async () => (touched(), false),
    say: touched,
    sleep: async () => {},
    get: async () => Promise.reject(new Error("deneme")),
    ...(ctx.tools.teachVoice && { teachVoice: touched }),
    ...(ctx.tools.clipboard && { clipboard: { read: async () => (touched(), { kind: "empty" as const }), clear: async () => touched() } }),
    ...(ctx.tools.upkeep && {
      upkeep: { programs: async () => (touched(), []), memory: async () => (touched(), []), startup: async () => (touched(), []), setStartup: async () => (touched(), false), temp: async () => (touched(), { size: 0, count: 0 }), cleanTemp: async () => (touched(), { size: 0, count: 0 }), bin: async () => (touched(), { size: 0, count: 0 }), emptyBin: async () => (touched(), false), open: async () => touched() },
    }),
    ...rehearsal(ctx.tools, touched),
    ...(ctx.tools.events && { events: async () => (touched(), []) }),
    ...(ctx.tools.readScreen && { readScreen: async () => (touched(), "") }),
    ...(ctx.tools.readPaper && { readPaper: async () => (touched(), "") }),
    ...(ctx.tools.pilot && {
      pilot: { on: ctx.tools.pilot.on, turn: 0, look: async () => (touched(), ""), run: async () => (touched(), { ok: true, message: "" }), focused: async () => null, open: async () => (touched(), { ok: true, message: "" }), halt: touched, close: touched },
    }),
  };
  const dry: LocalContext = { ...ctx, ...(ctx.studio && { studio: { hears: ctx.studio.hears, run: touched } }), tools, sources: [], talk: { ...(ctx.talk ?? newTalk()), used: new Set(ctx.talk?.used) } };
  const reply = await understand(completed(text, dry) ?? text, dry);
  trace.push(...copy.state.timers.map((x) => `${x.label}@${Math.round(x.at / 1000)}`));
  // `found`: adı bilinmeyen uygulama ya da yer karşılık sayılmaz.
  return reply === null || (found && NOT_FOUND.test(reply)) ? "no" : acts ? "act" : "answer";
}

/** Sözün burada bir karşılığı var mı? Yapılmadan denenir. */
export const understands = async (text: string, ctx: LocalContext): Promise<boolean> => (await effectOf(text, ctx)) !== "no";

/** Söz, bilinen bir isteğin yanlış duyulmuşu olabilir mi? Ses yeniden dinlenmez, yalnızca yazılışa bakılır. */
export const misheard = async (text: string, ctx: LocalContext): Promise<boolean> =>
  (await findFix(text, [], { state: ctx.tools.store.state, apps: ctx.apps, effect: (say) => effectOf(say, ctx) })) !== null;

/** Telefonda anlaşılan ama tarayıcının izin vermediği istek: parlaklık, ses düzeyi, mod bitirme... */
function onlyOnPc(text: string): boolean {
  return [text, plainly(text)].some((x) => {
    const step = parseStep(x, []);
    return endsMode(x) !== null || (!!step && toAction(step) !== null && step.action !== "open_url" && step.action !== "open_app" && step.action !== "close_app");
  });
}

/** Uygulama listesi gelmeden cevaplanabilir mi? Söz yapılmadan denenir; listeye bakılırsa ya da anlaşılmazsa beklemek gerekir. */
export async function answersNow(text: string, ctx: LocalContext): Promise<boolean> {
  // Çoklu isteğin bir parçası listeye bakabilir.
  if (clauses(text).length > 1) return false;
  let looked = false;
  const apps = new Proxy<string[]>([], { get: (list, key) => ((looked = true), Reflect.get(list, key)) });
  // Önceki söz "Discord'u aç" ise tamamlama her sözde listeye bakar; tamamlanmayan söz bu yüzden beklemesin.
  const alone = completed(text, { ...ctx, apps: [] }) === null;
  const effect = await effectOf(text, { ...ctx, apps, ...(alone && { fresh: true }) });
  return effect !== "no" && !looked;
}

/** Hakkımda kutusu ve hafıza; yenisi söylenmiş bilgiler düşer. */
const notesOf = ({ settings, memory }: ToolContext["store"]["state"]): string[] =>
  current([...settings.about.split(/\n+|(?<=[.!?])\s+/), ...memory.map((m) => m.text)].map((n) => n.trim()).filter(Boolean));

const MEMORY_MS = 6 * 3_600_000;

/** Yarım soruyu son saatlerdeki sorulara bakarak tamamlar. Sorular kayıttan okunur; Velmor kapanıp açılsa da unutulmaz. */
function completed(text: string, ctx: LocalContext): string | null {
  const { state } = ctx.tools.store;
  if (state.settings.lang !== "tr" || ctx.fresh) return null;
  const now = (ctx.now ?? new Date()).getTime();
  const known: Known = {
    notes: notesOf(state),
    sum: calculate,
    timer: (x) => (parseTimer(x) ?? parseAlarm(x, ctx.now ?? new Date())) !== null,
    step: (x) => parseStep(x, ctx.apps, ctx.screens) ?? parseStep(plainly(x), ctx.apps, ctx.screens),
    app: (x) => {
      const step = parseStep(x, ctx.apps, ctx.screens);
      return step?.action === "open_app" || step?.action === "close_app" ? step.value : undefined;
    },
  };
  const history: string[] = [];
  // Ağızla söylenen eski söz de aynı yolla tamamlanır: "hangi yıl doğmuştu" → "Atatürk hangi yıl doğdu".
  const join = (x: string) => complete(x, history, known) ?? complete(mend(x), history, known) ?? complete(casual(x), history, known);
  for (const e of state.log.filter((x) => x.who === "user" && now - Date.parse(x.at) < MEMORY_MS).slice(-8)) history.unshift(join(e.text) ?? e.text);
  for (const e of ctx.earlier ?? []) history.unshift(join(e) ?? e);
  return join(text);
}

/** "Az önce ne sordum?", "Ne dedin?" */
function remembered(text: string, ctx: LocalContext, sir: (s: string) => string): string | null {
  const t = fold(text);
  const said = (who: "user" | "assistant") => ctx.tools.store.state.log.filter((x) => x.who === who).map((x) => x.text);
  if (/^(ne dedin|ne demistin|son ne dedin|az once ne dedin|anlamadim|duyamadim|tekrar (et|soyle|eder misin|soyler misin)|tekrarla|tekrarlar misin|bir daha soyle\w*)( jarvis| velmor)?$/.test(t)) return said("assistant").at(-1) ?? null;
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

/** Almanca ve İngilizcede notlar olduğu gibi alıntılanır: "Was weißt du über mich?", "What is my cat called?" */
function fromNotes(text: string, notes: string[], lang: "de" | "en", sir: (s: string) => string): string | null {
  const t = fold(text).replace(/[?.!]+$/, "");
  const quote = (n: string) => (lang === "de" ? `„${n.replace(/[.!]+$/, "")}“` : `“${n.replace(/[.!]+$/, "")}”`);
  const all = lang === "de"
    ? /^(?:was weisst du (?:alles )?uber mich|was hast du dir (?:alles )?(?:gemerkt|notiert)|was habe ich mir notiert|(?:zeig\w*|lies)(?: mir)? (?:meine|die) notizen(?: vor)?|meine notizen)$/
    : /^(?:what do you (?:know|remember) about me|what (?:did|have) (?:i|you) noted?(?: down)?|(?:show|read)(?: me)? (?:my|the) notes|my notes)$/;
  if (all.test(t)) return notes.length ? (lang === "de" ? `Das habe ich mir notiert: ${notes.map(quote).join(", ")}.` : `This is what I have noted: ${notes.map(quote).join(", ")}.`) : sir(lang === "de" ? "Ich habe mir noch nichts notiert" : "I have not noted anything yet");
  if (!/\b(?:my|our|i|am|mein\w*|unser\w*|ich)\b/.test(t) || !(/\?\s*$/.test(text) || /^(?:w(?:as|er|ie|o|ann|elche\w*|hat|ho|here|hen|hich)|how)\b/.test(t))) return null;
  const keys = keywords(text, lang).filter((x) => !/^(?:called|names?|namen?|heiss\w*)$/.test(x));
  const note = keys.length ? [...notes].reverse().find((n) => { const have = keywords(n, lang); return keys.every((k) => have.some((h) => kin(k, h))); }) : undefined;
  return note ? sir(lang === "de" ? `Das haben Sie mir gesagt: ${quote(note)}` : `You told me: ${quote(note)}`) : null;
}

async function understand(text: string, ctx: LocalContext): Promise<string | null> {
  const { store } = ctx.tools;
  const { lang, honorific } = store.state.settings;
  const sir = (s: string) => `${[s.replace(/[.!]+$/, ""), honorific].filter(Boolean).join(", ")}.`;
  // Onaylanmayınca dönen söz Claude içindir; kullanıcıya kendi diliyle söylenir.
  const tool = async (name: string, input: unknown) => {
    const said = (await runTool(name, input, ctx.tools)).text;
    return said === NOT_CONFIRMED ? { tr: "Tamam, yapmadım.", de: "Gut, ich lasse es.", en: "Very well, I won't." }[lang] : said;
  };
  const t = tidy(text);
  const now = ctx.now ?? new Date();

  if (ctx.studio?.hears(text)) return ctx.studio.run(text), "";
  if (/^(?:su an(?:da)? |simdi )?(?:saat(?:in)? kac(?:ti|tir)?(?: oldu| olmus| su an| simdi)?|saati (?:soyle\w*|ogren\w*)|saate bak\w*|saat ne|saat)$|^wie spat ist es$|^wieviel uhr ist es$|^what time is it$|^what's the time$/.test(t)) {
    return sir(`${L[lang].time} ${now.toLocaleTimeString(LOCALE[lang], { hour: "2-digit", minute: "2-digit" })}`);
  }
  if (/^bugun (gunlerden ne|ayin kaci|hangi gun|tarih ne)$|^(bugunun tarihi|tarih)( ne| nedir)?$|^welcher tag ist heute$|^what day is it( today)?$/.test(t)) {
    return sir(now.toLocaleDateString(LOCALE[lang], { weekday: "long", day: "numeric", month: "long", year: "numeric" }));
  }
  if (lang === "tr") {
    const voice = voiceWish(t, ctx.tools, sir);
    if (voice !== null) return voice;
    const kept = await remind(text, store, (ctx.talk ??= newTalk()), now, ctx.tools.confirm, sir);
    if (kept) return kept;
    if (wantsBriefing(text)) return briefing(ctx.tools, now, honorific, ctx.sources);
    const todo = todoWish(text, now, store.state.todos);
    if (todo) return tellTodos(todo, ctx.tools, now, sir);
    const plan = agendaWish(text, now);
    if (plan) return agenda(plan, ctx.tools, now, sir);
  }
  // Eski konuşma: izin yoksa buradaki alıntılar da yapay zekâya gitmez.
  const hide = (reply: string) => {
    if (!pastOf(store).share && ctx.tools.desk) ctx.tools.desk.secret = true;
    return reply;
  };
  const manner = mannerWish(text, lang);
  if (manner) return applyManner(manner, store);
  const key = keyWish(text, lang);
  if (key && ctx.alone) {
    const { text: told, next } = tellKey(key, lang);
    (ctx.talk ??= newTalk()).offer = { kind: "do", text: next };
    return told;
  }
  const back = pastWish(text, lang, now);
  if (back) return hide(await tellPast(back, { store, lang, now, talk: ctx.talk, confirm: ctx.tools.confirm, sir }));
  const before = asksOwnPast(text, lang) ? fromPast(text, { store, lang, now, sir }) : null;
  if (before) return hide(before);
  const running = () => store.state.timers.filter((x) => x.at > now.getTime());
  const waited = !!ctx.talk?.wantsTime;
  const asked = waited ? parseTimer(`${text} sayaç kur`) : null;
  if (ctx.talk) ctx.talk.wantsTime = false;
  const day = lang === "tr" ? calendar(text, now) : null;
  if (day) return sir(day);
  const timer = parseTimer(text) ?? asked;
  if (timer) {
    const { seconds, label } = timer;
    store.setTimers([...running(), { label, at: now.getTime() + seconds * 1000 }]);
    return sir(lang === "tr" ? `${span(seconds * 1000)} sonra haber vereceğim` : L[lang].timer);
  }
  const alarm = lang === "tr" ? (parseAlarm(text, now) ?? (waited ? parseAlarm(`${text} alarm kur`, now) : null)) : null;
  if (alarm) {
    store.setTimers([...running(), { label: alarm.label, at: alarm.at.getTime() }]);
    const days = Math.round((new Date(alarm.at).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / 86_400_000);
    const when = `${days === 0 ? "Bugün" : days === 1 ? "Yarın" : longDay(alarm.at, false)} saat ${hhmm(alarm.at)}`;
    return `${sir(`${when} için ${alarm.wake ? "sizi uyandıracağım" : "haber vereceğim"}`)}${alarm.wake || days > 0 ? " Bunun için bilgisayar açık kalmalı." : ""}`;
  }
  const cancel = cancelWish(text, lang);
  if (cancel) {
    const left = running();
    if (!left.length) return sir(lang === "de" ? "Es läuft gerade kein Wecker und kein Timer" : "There is no alarm or timer running");
    // Birkaç tane varsa en son kurulan iptal edilir.
    const gone = cancel === "all" ? left : left.slice(-1);
    store.setTimers(left.filter((x) => !gone.includes(x)));
    if (gone.length > 1) return sir(lang === "de" ? `Alle ${gone.length} sind gelöscht` : `All ${gone.length} have been cancelled`);
    const time = hhmm(new Date(gone[0]!.at));
    return sir(lang === "de" ? `Gelöscht: der Alarm um ${time} Uhr` : `Cancelled: the one at ${time}`);
  }
  const wake = alarmAt(text, lang, now);
  if (wake) {
    store.setTimers([...running(), { label: "", at: wake.getTime() }]);
    const today = wake.toDateString() === now.toDateString();
    // Türkçesi yukarıdadır.
    if (lang === "de") return `${sir(`Der Wecker klingelt ${today ? "heute" : "morgen"} um ${hhmm(wake)} Uhr`)} Der Computer muss dafür eingeschaltet bleiben.`;
    return `${sir(`Your alarm is set for ${hhmm(wake)} ${today ? "today" : "tomorrow"}`)} The computer has to stay on for it.`;
  }
  if (lang === "tr") {
    const counted = counting(t, now.getTime(), ctx);
    if (counted) return sir(counted);
  }
  const ending = store.kind === "desktop" ? endsMode(text) : null;
  if (ending !== null) return lang === "tr" ? finish(ending, ctx, sir) : (await endMode(ctx.tools), sir(phrase("Bitti")));
  const units = lang === "tr" ? convert(text) : null;
  if (units) return sir(units);
  const price = lang === "tr" ? (discount(text) ?? share(text)) : null;
  if (price) return sir(price);
  const sum = calculate(text);
  const more = sum === null ? reckoned(text, lang, now) : null;
  if (more) return sir(more);
  if (sum !== null) return sir(sum.toLocaleString(LOCALE[lang], { maximumFractionDigits: 4 }));

  const device = store.kind === "desktop" ? parseDevice(text, ctx.screens) : null;
  if (device) {
    const result = await ctx.tools.act(toAction(device)!);
    return result.ok ? sir(result.message) : result.message;
  }

  const wish = lang === "tr" && store.kind === "desktop" ? pilotWish(text, ctx.tools.pilot?.on ?? false) : null;
  if (wish) return pilot(wish, ctx.tools);
  // Kağıt sözü üç dilde de anlaşılır.
  const paper = await answerPaper(text, ctx.tools, !ctx.alone && !ctx.free);
  if (paper !== null) return paper;
  const done = lang === "tr" && store.kind === "desktop" ? await desktopWish(text, ctx.tools, sir) : null;
  if (done !== null) return done;

  if (store.kind === "desktop") {
    if (/^(bilgisayarin durumu|sistem durumu|durum raporu|systemstatus|system status|status report)( ne| nasil| nedir)?$|^(pil(?!ot)|sarj|batarya|akku|battery)\w*( \w+)?( ne kadar| kac| durumu)?( kaldi)?$/.test(t)) {
      return statusLine(await tool("get_device_status", {}), /^(pil|sarj|batarya|akku|battery)/.test(t), lang, sir);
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
  const known = ctx.alone && lang === "tr" ? commonFact(text) : null;
  if (known) return noted(text, known, ctx, 0);
  if (ctx.alone && unknowable(text, lang)) return `${sir({ tr: "Bunu kimse önceden bilemez", de: "Das kann niemand im Voraus wissen", en: "Nobody can know that in advance" }[lang])} ${{ tr: "Tahmin uydurmak da istemem.", de: "Raten möchte ich nicht.", en: "I would rather not guess." }[lang]}`;
  const packed = ctx.alone ? fromPack(text, lang, now) : null;
  if (packed) return noted(text, packed, ctx, 0);
  const question = askedAbout(text);
  if (question && !(ctx.alone && lang === "tr" && factAsked(text))) {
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
  const video = lang === "tr" && action.type === "open_url" ? wantsVideo(text) : null;
  if (video && playFirstVideo(video, ctx.tools)) return sir(`YouTube'da “${video}” arıyorum, ilk videoyu açacağım`);
  const said = DONE[lang];
  if ("screen" in action && action.screen && lang === "tr") return sir(result.message);
  if (action.type === "open_app") return sir(said.open(action.url ? new URL(action.url).hostname.replace(/^www\./, "") : action.name));
  if (action.type === "close_app") return sir(said.close(action.name));
  return sir(action.type === "open_url" || action.type === "media" ? said.ok : result.message);
}

/** Bilgisayar durumu Claude için JSON gelir; burada cümleye çevrilir. */
function statusLine(json: string, batteryOnly: boolean, lang: Lang, sir: (s: string) => string): string {
  let d: Record<string, string>;
  try {
    d = JSON.parse(json) as Record<string, string>;
  } catch {
    return json;
  }
  const [, percent] = /%(\d+)/.exec(d.pil ?? "") ?? [];
  const plugged = /takılı/.test(d.pil ?? "");
  const [, cpu = "?"] = /%(\d+)/.exec(d.islemci ?? "") ?? [];
  const [, used = "?", total = "?"] = /([\d.]+) \/ ([\d.]+)/.exec(d.bellek ?? "") ?? [];
  const [free = "?"] = /[\d.]+/.exec(d.c_diski_bos ?? "") ?? [];
  const n = (x: string) => (lang === "en" ? x : x.replace(".", ","));
  const battery = {
    tr: percent ? `Pil yüzde ${percent}${plugged ? ", prize takılı" : ""}` : "Bu bilgisayarda pil görünmüyor",
    de: percent ? `Der Akku steht bei ${percent} Prozent${plugged ? " und lädt am Netz" : ""}` : "Dieser Computer hat keinen Akku",
    en: percent ? `The battery is at ${percent} percent${plugged ? ", plugged in" : ""}` : "This computer has no battery",
  }[lang];
  if (batteryOnly) return sir(battery);
  const rest = {
    tr: `İşlemci yüzde ${cpu} çalışıyor, belleğin ${n(total)} GB'ından ${n(used)} GB'ı dolu, C diskinde ${n(free)} GB boş yer var`,
    de: `Prozessor bei ${cpu} Prozent, ${n(used)} von ${n(total)} GB Arbeitsspeicher belegt, auf C sind ${n(free)} GB frei`,
    en: `The processor is at ${cpu} percent, ${n(used)} of ${n(total)} GB memory in use, and drive C has ${n(free)} GB free`,
  }[lang];
  return `${battery}. ${sir(rest)}`;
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
  // "Süreyi 10 dakika yap", "süreyi 5 dakika uzat": en son kurulan sayaç
  const change = /^sureyi (.+?) (yap|uzat|ekle|kisalt)$/.exec(t);
  const by = change && parseTimer(`${change[1]} sayaç kur`)?.seconds;
  if (change && by) {
    const recent = store.state.timers.filter((x) => x.at > now).at(-1);
    if (!recent) return "Çalışan bir sayaç yok";
    const at = change[2] === "yap" ? now + by * 1000 : Math.max(now + 1000, recent.at + (change[2] === "kisalt" ? -1 : 1) * by * 1000);
    store.setTimers(store.state.timers.map((x) => (x === recent ? { ...x, at } : x)));
    return `Tamam, ${span(at - now)} sonra haber vereceğim`;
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
    return "Ne kadar süre? Örneğin “5 dakika” ya da “sabah 8” deyin";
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
  // "Uçak modunu kapat" gibi Velmor'un bilmediği bir mod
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
  const reply = await searched(text, ctx);
  return reply && noted(text, reply, ctx);
}

/** Sıradaki "özetle", "daha fazla" ve "er / she" bu cevaba bakar. */
function noted(text: string, reply: string, ctx: LocalContext, told: Told["told"] = 1): string {
  const { lang } = ctx.tools.store.state.settings;
  if (ctx.talk) ctx.talk.known = { question: text, about: subjectOf(text, lang, reply), reply, told, idle: 0 };
  return reply;
}

/** Bir söz için en çok bu kadar istek atılır; aynı adres ikinci kez sorulmaz. */
const ASKS_MAX = 14;
const turns = new WeakMap<Talk, { kept: Map<string, Promise<string>>; left: number }>();
function sparing(ctx: LocalContext): ToolContext["get"] {
  const turn = ctx.talk && turns.get(ctx.talk);
  if (!turn) return ctx.tools.get;
  return (url) => {
    const kept = turn.kept.get(url);
    if (kept) return kept;
    if (turn.left-- <= 0) return Promise.reject(new Error("Bu söz için yeterince arandı."));
    const asked = ctx.tools.get(url);
    turn.kept.set(url, asked);
    return asked;
  };
}

async function searched(text: string, ctx: LocalContext): Promise<string | null> {
  const { store } = ctx.tools;
  const get = sparing(ctx);
  const { lang, honorific } = store.state.settings;
  const now = ctx.now ?? new Date();
  const cite = (a: Article, from = lang === "tr" ? "Vikipedi" : "Wikipedia") => {
    ctx.sources?.push({ title: `${from}: ${a.title}`, url: a.url });
    return a.text;
  };
  try {
    const money = exchangeOf(text);
    if (money) {
      const n = (x: number) => x.toLocaleString(LOCALE[lang], { maximumFractionDigits: 2 });
      return `${n(money.amount)} ${moneySaid(money.from, lang)} ${{ tr: "", de: "sind ", en: "is " }[lang]}${n(await exchange(money, get))} ${moneySaid(money.to, lang)}${{ tr: " ediyor", de: "", en: "" }[lang]}${honorific ? `, ${honorific}` : ""}.`;
    }
    const city = lang === "tr" ? clockAsked(text) : null;
    const clock = city && (await clockOf(city, get, ctx.now ?? new Date()));
    if (clock) return `${clock}${honorific ? `, ${honorific}` : ""}.`;
    const life = lang === "tr" ? lifeAsked(text) : null;
    if (lang === "tr" && !life) {
      const fact = commonFact(text) ?? fromPack(text, lang, now);
      if (fact) return fact;
    }
    const wanted = wantedOf(text, lang);
    const topic = topicOf(text);
    // Kullanıcının kendi işleri ve hafızadaki kişiler internete sorulmaz.
    const private_ = isOwn(topic ?? text, lang, personNames(notesOf(store.state)));
    const asks = life || topic || wanted.length || factAsked(text) || (!private_ && asksFact(text, lang));
    if (!asks) return null;
    if (private_) {
      const told = fromPast(text, { store, lang, now, sir: (s) => `${s}${honorific ? `, ${honorific}` : ""}.` });
      if (told && !pastOf(store).share && ctx.tools.desk) ctx.tools.desk.secret = true;
      return told;
    }
    if (ctx.talk) ctx.talk.looked = true;
    if (life) {
      const lived = await lifeOf(life, get, now);
      if (lived) return cite(lived);
    } else if (lang === "tr") {
      const article = await factOf(text, get);
      if (article) return cite(article);
    }
    const field = wanted.length ? await fromWikidata(wanted, text, lang, get, now) : null;
    if (field) return cite(field, "Vikiveri");
    const pair = await sideBySide(text, lang, get);
    if (pair) {
      for (const a of pair.from) cite(a);
      return pair.text;
    }
    // Tek bir bilgi soruldu ama kanıtı bulunamadı: konunun tanımını okumak cevap olmaz.
    const name = topic && !wanted.length ? topic : null;
    const known = name && isName(name, lang) && !life && !(lang === "tr" && factAsked(text)) ? await lookUp(name, lang, get, /\bdaha fazla\b/.test(fold(text)), false, asksWhyKnown(text) ? 620 : 330) : null;
    if (known) return cite(known);
    const { proof, about } = await research(text, lang, get);
    const found = proof ?? (name && !isName(name, lang) ? await lookUp(name, lang, get, false, true) : null);
    if (found) return cite(found);
    // Tam cevap yoksa bu açıkça söylenir; adı geçen kişinin ya da şeyin tanımı yine de işe yarayabilir.
    if (!about || life) return null;
    const sir = honorific ? `, ${honorific}` : "";
    return { tr: `Bunun kesin cevabını bulamadım${sir}. ${cite(about)}`, de: `Eine sichere Antwort darauf finde ich nicht${sir}. ${cite(about)}`, en: `I cannot find a definite answer to that${sir}. ${cite(about)}` }[lang];
  } catch {
    // İnternet yoksa ya da kaynak cevap vermiyorsa: paketteki kişi, yoksa sıradaki yol.
    const topic = topicOf(text);
    return topic && aboutPerson(topic, lang);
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
  const now = ctx.now ?? new Date();
  if (settings.lang === "tr" && asksSecret(text)) return sir("Şifre, kart ve kimlik bilgilerini güvenliğiniz için saklamam, bu yüzden bilmiyorum");
  if (settings.lang === "tr" && secret(text) && !isQuestion(text)) {
    return `${sir("Şifre, kart ve kimlik bilgilerini güvenliğiniz için hafızama yazmam")} Bunları bir parola yöneticisinde saklamanız daha doğru olur.`;
  }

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

  const note = /^([sb]unu (?:unutma|hatirla|not al|not et|aklinda tut)|unutma|aklinda tut|aklinda olsun|aklinda bulunsun|haberin olsun|hafizana kaydet|not al|not et|merk dir|remember that|remember) /.exec(t + " ");
  if (note && tokens.length > note[1]!.split(" ").length) {
    const said = tokens.slice(note[1]!.split(" ").length).join(" ");
    // "Yarın sınavım var" yarın da doğru kalsın diye tarihiyle yazılır.
    const event = settings.lang === "tr" ? learned(said, now) : null;
    await keep(event?.event ? event.text : said, ctx);
    return sir(L[settings.lang].noted);
  }
  const after = settings.lang === "tr" ? /^(.+?)[,.]? (?:bunu |sunu |onu )?(?:unutma|aklında tut|aklinda tut|hafızana kaydet|not et|not al)$/iu.exec(text.trim().replace(/[.!?]+$/, "")) : null;
  if (after && !isQuestion(after[1]!)) {
    const fact = learned(after[1]!, now);
    await keep(fact?.text ?? after[1]!, ctx);
    return sir(fact?.reply ?? L.tr.noted);
  }
  const forget = settings.lang === "tr" ? forgets(text) : null;
  if (forget) return forgetting(forget, ctx, sir);
  if (/^(hafizanda ne(?:ler)? var|neler(?:i)? hatirliyorsun|ne hatirliyorsun|(?:notlarim|notlar)(?: ne(?:ler)?| var mi)?|notlar\w* (?:goster|oku|listele|soyle)|(benim )?hakkimda ne biliyorsun)$/.test(t)) {
    return notes.length ? `Hatırladıklarım: ${notes.map((n) => n.replace(/[.!]+$/, "")).join(". ")}.` : sir("Hafızamda henüz bir şey yok");
  }
  const news = settings.lang === "tr" ? learned(text, now) : null;
  if (news) {
    await keep(news.text, ctx);
    const what = /^(En (?:çok )?sev(?:diğim|mediğim) \S+|Adım) /u.exec(news.text)?.[1];
    if (what && ctx.talk) ctx.talk.expects = { kind: "amend", what };
    if (keyOf(news.text) === "ad" && settings.userName) store.patchSettings({ userName: news.text.replace(/^Adım /, "") });
    return sir(news.reply) + (news.event ? aboutEvent(news.event.what, news.text, chatOf(ctx)) : "");
  }
  const today = settings.lang === "tr" ? birthday(text, chatOf(ctx)) : null;
  if (today) return today;
  const fact = settings.lang === "tr" ? askFact(text, notes, now) : null;
  if (fact && !fact.unknown) return sir(fact.text);
  // "Yarın sınavım yok", "sınavım iptal oldu": yazılı plan artık geçerli değildir.
  const off = settings.lang === "tr" ? /^(.+?) (?:yok(?: artik)?|iptal(?: oldu| edildi)?|ertelendi)$/.exec(fold(text)) : null;
  const plans = off ? store.state.memory.filter((m) => /^\d{1,2} \p{L}+ \d{4} \p{L}+: /u.test(m.text) && mentions(m.text, off[1]!.split(" ").filter((x) => !/^(yarin|bugun|benim|artik|o|bu|pazartesi|sali|carsamba|persembe|cuma|cumartesi|pazar|gunu|gunku|haftaya)$/.test(x)))) : [];
  if (off && plans.length && off[1]!.split(" ").some((x) => /m$|mi$/.test(x))) {
    for (const m of plans) store.forget(m.id);
    return sir("Anladım, onu planlarınızdan çıkardım");
  }
  const known = settings.lang === "tr" ? recall(text, notes, now, settings.honorific) : fromNotes(text, notes, settings.lang, sir);
  if (known) return known;
  if (fact) {
    if (fact.ask && ctx.talk) ctx.talk.expects = { kind: "fact", what: fact.ask };
    return sir(fact.text);
  }

  const name = /^(?:bundan sonra |artik )?(?:senin )?(?:yeni )?adin (?:artik )?(.+?)(?: olsun)?$/.exec(t);
  if (name && !/^(ne|nedir|neydi|kim|nasil|kac)\b/.test(name[1]!)) {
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

  const urgent = despair(text, settings.lang);
  if (urgent) return urgent;
  const mood = { store, talk: (ctx.talk ??= newTalk()), now, random: ctx.random ?? Math.random };
  const chat = social(text, mood) ?? feeling(text, mood);
  if (chat) return chat;
  if (settings.lang === "tr") {
    const said = await smallTalk(text, {
      talk: (ctx.talk ??= newTalk()),
      apps: ctx.apps,
      routines,
      honorific: settings.honorific,
      assistantName: settings.assistantName,
      now,
      notes,
      last: chatOf(ctx).last,
      look: (topic) => lookedUp(`${topic} nedir`, ctx),
      watch: async (q) => void (await ctx.tools.act({ type: "open_url", url: `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}` })),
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
  if (/\b(ne|neler)( \S+){0,2} (yapabil(iyor|ir)\w*|yaparsin)$|^yardim( et| eder misin)?$|^(sen |jarvis |velmor )*(ne ise|neye) yar\w*$|\bwas kannst du\b|\bwhat can you do\b|^help$|^hilfe$/.test(t)) return sir({ tr: HELP, de: HELP_DE, en: HELP_EN }[settings.lang]);
  return noteWork(text, { store, lang: settings.lang, talk: (ctx.talk ??= newTalk()), random: ctx.random ?? Math.random });
}

/** Hafızadan ve kullanıcı açıkça istediği için Hakkımda kutusundan siler. */
async function forgetting(what: string[] | "all" | "last", ctx: LocalContext, sir: (s: string) => string): Promise<string> {
  const { store } = ctx.tools;
  const { memory, settings } = store.state;
  if (what === "all") {
    if (!memory.length) return sir("Hafızamda silinecek bir şey yok");
    if (!(await ctx.tools.confirm(`Hafızamdaki ${memory.length} kaydın hepsi silinsin mi? Bu geri alınamaz.`))) return sir("Silmedim");
    for (const m of memory) store.forget(m.id);
    return `${sir("Hafızamdaki kayıtları sildim")}${settings.about.trim() ? " Ayarlardaki Hakkımda kutusuna dokunmadım." : ""}`;
  }
  if (what === "last") {
    const last = memory.at(-1);
    if (!last) return sir("Hafızamda silinecek bir şey yok");
    store.forget(last.id);
    return sir(`Unuttum: “${last.text}”`);
  }
  const gone = memory.filter((m) => mentions(m.text, what));
  for (const m of gone) store.forget(m.id);
  const lines = settings.about.split("\n");
  const kept = lines.filter((x) => !x.trim() || !mentions(x, what));
  if (kept.length < lines.length) store.patchSettings({ about: kept.join("\n") });
  const texts = [...gone.map((m) => m.text), ...lines.filter((x) => !kept.includes(x))];
  // Unutulması istenen, eski konuşmalarda da kalmasın.
  const past = pastOf(store);
  const topic = what.join(" ");
  const old = keywords(topic, settings.lang).length ? new Set(withReplies(past.lines, search(past.lines, topic, settings.lang, 0.99).map((x) => x.line).filter((x) => (ctx.now ?? new Date()).getTime() - x.at > 2000)).map((x) => `${x.at} ${x.who}`)) : new Set<string>();
  const gonePast = old.size && (old.size <= 4 || (await ctx.tools.confirm(`Eski konuşmalarımızda bununla ilgili ${old.size} söz de silinsin mi? Bu geri alınamaz.`))) ? past.drop((x) => old.has(`${x.at} ${x.who}`)) : 0;
  if (!texts.length) return sir(gonePast ? `Notlarımda yoktu; eski konuşmalarımızdan bununla ilgili ${gonePast} sözü sildim` : "Hafızamda buna uyan bir kayıt bulamadım");
  return `${sir(`Unuttum: ${texts.map((x) => `“${x.trim()}”`).join(", ")}`)}${gonePast ? ` Eski konuşmalardan da ${gonePast} söz sildim.` : ""}`;
}

/** Almanca ve İngilizcede yalnızca o dilde gerçekten anlaşılan işler sayılır. */
const HELP_DE =
  "Ich starte Ihre Modi, öffne und schließe Programme, öffne Webseiten, suche im Internet, regle die Lautstärke, stelle Timer, sage Uhrzeit und Wetter, lese Nachrichten vor, rechne, merke mir Notizen und beantworte Wissensfragen. " +
  "Ich erinnere mich an unsere früheren Gespräche und kann den Computer sperren oder nach Rückfrage herunterfahren. Dateien, Kalender, Erinnerungen und Aufgaben verstehe ich ohne Ihren eigenen Schlüssel bisher nur auf Türkisch";
const HELP_EN =
  "I start your modes, open and close programs, open websites, search the web, adjust the volume, set timers, tell you the time and the weather, read the news, do sums, keep notes and answer general questions. " +
  "I remember our earlier conversations, and I can lock the computer or, once you confirm, shut it down. Files, calendar, reminders and tasks I so far only understand in Turkish, unless you add your own key";

export const HELP =
  "Modlarınızı çalıştırır, uygulama ve site açıp kapatır, ses ve müziği ayarlar, öndeki programda sizin yerinize tıklayıp yazarım. " +
  "Ekranınızdaki ya da kopyaladığınız yazıyı okur, hatırlatma ve sayaç kurar, takviminize bakar, sabah özeti veririm. " +
  "Dosyalarınızı bulur, indirilenleri toplar, pencerelerinizi dizer, yapılacaklarınızı tutar ve gününüzü planlarım. " +
  "Havayı ve haberleri okur, hesap yapar, not alır, bilgisayarda yer açar, parlaklığı ve ışıkları ayarlar, film, oyun ve mod önerir, merak ettiğiniz konuları araştırırım. Bilgisayarda birlikte spor yapabilir, “oyun ekranını aç” deyince elle oynananları açabilirim";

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
