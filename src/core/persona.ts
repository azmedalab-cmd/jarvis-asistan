import { address, pick } from "./chat";
import { LINES, type Moment, type Voice } from "./persona-lines";
import type { Store } from "./store";
import type { Talk } from "./talk";
import { fold } from "./text";
import type { Lang } from "./types";

/**
 * Velmor'un kişiliği: Sadık menajer, Şakacı dost, Ciddi asistan, Koç ve duruma göre bunların arasında geçen Uyumlu.
 * Kaydırıcılar sözün seçimini ve uzunluğunu değiştirir; bilginin kendisini, onay sorularını ve hataları değiştirmez.
 */
export type Persona = "auto" | Voice;
export const PERSONAS: Persona[] = ["auto", "steward", "friend", "formal", "coach"];
export interface Dials {
  /** 0-100 */
  joke: number;
  formal: number;
  chatty: number;
}
export interface Manner extends Dials {
  persona: Persona;
  /** Modun kimliği → o mod açıkken geçerli kişilik */
  modes: Record<string, Persona>;
}

const by = <T>(lang: Lang, tr: T, de: T, en: T): T => ({ tr, de, en })[lang];
export const NAMES: Record<Persona, Record<Lang, string>> = {
  auto: { tr: "Uyumlu", de: "Anpassungsfähig", en: "Adaptive" },
  steward: { tr: "Sadık menajer", de: "Treuer Manager", en: "Loyal manager" },
  friend: { tr: "Şakacı dost", de: "Witziger Freund", en: "Playful friend" },
  formal: { tr: "Ciddi asistan", de: "Seriöser Assistent", en: "Serious assistant" },
  coach: { tr: "Koç", de: "Coach", en: "Coach" },
};
export const ABOUT: Record<Persona, Record<Lang, string>> = {
  auto: { tr: "Duruma göre değişir: oyunda şakacı, derste koç, gece sakin", de: "Je nach Lage: beim Spielen witzig, beim Lernen Coach, nachts ruhig", en: "Changes with the moment: playful in games, a coach for study, calm at night" },
  steward: { tr: "Saygılı, sıcak, işi çekip çevirir; arada ince bir şaka", de: "Respektvoll und warm, hält alles in Ordnung; ab und zu ein feiner Scherz", en: "Respectful and warm, keeps things in order; the occasional dry joke" },
  friend: { tr: "Neşeli ve takılmayı sever, ama saygısını bozmaz", de: "Fröhlich und neckt gern, bleibt aber respektvoll", en: "Cheerful and likes to tease, without losing respect" },
  formal: { tr: "Kısa, resmî ve şakasız", de: "Kurz, förmlich und ohne Scherze", en: "Brief, formal and without jokes" },
  coach: { tr: "Hedef sorar, yüreklendirir, işe başlatır", de: "Fragt nach Zielen, macht Mut und bringt Sie in Gang", en: "Asks about goals, encourages and gets you started" },
};
export const DIALS: Record<Persona, Dials> = {
  auto: { joke: 40, formal: 40, chatty: 50 },
  steward: { joke: 35, formal: 50, chatty: 50 },
  friend: { joke: 80, formal: 15, chatty: 65 },
  formal: { joke: 0, formal: 90, chatty: 20 },
  coach: { joke: 30, formal: 30, chatty: 55 },
};

// ---- Kayıt ----

const KEY = "velmor.manner";
type Shelf = Pick<Storage, "getItem" | "setItem">;
const level = (n: unknown, fallback: number) => (Number.isFinite(Number(n)) && n !== null && n !== "" ? Math.min(100, Math.max(0, Math.round(Number(n)))) : fallback);
const known = (p: unknown): p is Persona => PERSONAS.includes(p as Persona);
export const START: Manner = { persona: "auto", ...DIALS.auto, modes: {} };

export function cleanManner(raw: unknown): Manner {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<Manner>;
  const persona = known(r.persona) ? r.persona : "auto";
  const base = DIALS[persona];
  const modes = r.modes && typeof r.modes === "object" ? Object.fromEntries(Object.entries(r.modes).filter(([id, p]) => id && known(p)).slice(0, 200)) : {};
  return { persona, joke: level(r.joke, base.joke), formal: level(r.formal, base.formal), chatty: level(r.chatty, base.chatty), modes };
}

const kept = new WeakMap<Store, { now: Manner; shelf: Shelf | undefined }>();
function open(store: Store, shelf?: Shelf) {
  let mine = kept.get(store);
  if (!mine) {
    const own = shelf ?? (globalThis as { localStorage?: Storage }).localStorage;
    let raw: unknown;
    try {
      raw = JSON.parse(own?.getItem(KEY) ?? "null");
    } catch {
      // Bozuk ayar: varsayılan kişilik.
    }
    kept.set(store, (mine = { now: cleanManner(raw), shelf: own }));
  }
  return mine;
}
/** Söz yapılmadan denenirken (`effectOf`) kişilik okunur ama değişmez. */
export const rehearseManner = (copy: Store, real: Store, touched: () => void): void =>
  void kept.set(copy, { now: structuredClone(open(real).now), shelf: { getItem: () => null, setItem: touched } });
export const mannerOf = (store: Store, shelf?: Shelf): Manner => open(store, shelf).now;
export function setManner(store: Store, patch: Partial<Manner>): Manner {
  const mine = open(store);
  // Kişilik seçilince kaydırıcılar onun kendi ayarına gelir; aynı anda verilenler bunun üstüne yazılır.
  mine.now = cleanManner({ ...mine.now, ...(patch.persona && DIALS[patch.persona]), ...patch });
  try {
    mine.shelf?.setItem(KEY, JSON.stringify(mine.now));
  } catch {
    // Depo dolu: bu açılış boyunca geçerlidir.
  }
  return mine.now;
}

// ---- Şu an hangi kişilik ----

/** Açık olan son mod (`mode-color.ts` ile aynı kural) */
const openMode = ({ state: { active, lastMode, routines } }: Store) => active && (routines.find((r) => r.id === lastMode && active.names.includes(r.name)) ?? routines.find((r) => r.name === active.names.at(-1)));

/** Açık modun kişiliği, yoksa seçilen; Uyumlu ise moda, saate ve söze göre */
export function voiceNow(store: Store, now: Date, moment?: Moment | null): { voice: Voice; dials: Dials; persona: Persona } {
  const manner = mannerOf(store);
  const mode = openMode(store);
  const own = mode && manner.modes[mode.id];
  const persona = own ?? manner.persona;
  const dials = own && own !== manner.persona ? DIALS[own] : manner;
  if (persona !== "auto") return { voice: persona, dials, persona };
  const called = fold(mode?.name ?? "");
  const hour = now.getHours();
  const voice: Voice = moment === "study" || moment === "win" || /\b(?:ders|calisma|odak|spor|lern\w*|study|focus|sport|workout)\b/.test(called) ? "coach"
    : moment === "tired" || moment === "scold" ? "steward"
    : /\b(?:oyun|film|parti|game|gaming|spiel\w*|party|movie)\b/.test(called) ? "friend"
    : /\b(?:developer|is|toplanti|arbeit|work|meeting)\b/.test(called) ? "formal"
    : moment === "bored" && hour >= 6 && hour < 23 ? "friend"
    : "steward";
  return { voice, dials, persona };
}

/** Kaydırıcılar komşu kişiliğe kaydırır: çok şaka → dost, hiç şaka → menajer, çok resmî → ciddi */
function shade(voice: Voice, d: Dials, random: () => number): Voice {
  if (d.formal >= 75 && voice !== "formal") return "formal";
  if (voice === "formal") return d.formal <= 40 ? (d.joke >= 60 ? "friend" : "steward") : "formal";
  if (voice === "friend") return d.joke <= 15 ? "steward" : "friend";
  return d.joke >= 60 && random() < (d.joke - 40) / 80 ? "friend" : voice;
}

// ---- Sohbet anları ----

const NAME = "(?: (?:velmor|jarvis|efendim|dostum|kanka|ya|sir|mate|mein freund))*";
const MOMENTS: Record<Lang, [Moment, RegExp][]> = {
  tr: [
    ["hello", new RegExp(`^(?:merhaba\\w*|selam\\w*|hey|meraba|slm|gunaydin|iyi (?:gunler|aksamlar)|tekrar merhaba)${NAME}$`)],
    ["how", new RegExp(`^(?:(?:merhaba|selam|gunaydin) )?(?:nasilsin|nslsn|naber|ne haber|nasil gidiyor|keyifler nasil|iyi misin)${NAME}$`)],
    ["thanks", new RegExp(`^(?:cok )?(?:tesekkurler|tesekkur ederim|sag ?ol|eyvallah|tsk|saol)(?: cok)?${NAME}$`)],
    ["praise", new RegExp(`^(?:sen )?(?:cok |gercekten )?(?:harikasin|supersin|muhtesemsin|mukemmelsin|iyisin|efsanesin|zekisin|akillisin|bir tanesin|kralsin)${NAME}$|^(?:aferin|bravo|helal(?: olsun)?)${NAME}$`)],
    ["scold", new RegExp(`^(?:sen )?(?:cok )?(?:kotusun|beceriksizsin|sacmaliyorsun|sacmaladin|ise yaramiyorsun|berbatsin)${NAME}$`)],
    ["night", new RegExp(`^iyi (?:geceler|uykular)${NAME}$|^(?:ben )?(?:yatiyorum|uyuyorum|yatacagim|uyuyacagim)(?: artik)?(?: iyi geceler)?${NAME}$`)],
    ["bye", new RegExp(`^(?:gorusuruz|hosca ?kal|bay bay|bye|kendine iyi bak|sonra gorusuruz|ben (?:cikiyorum|kactim|gidiyorum))${NAME}$`)],
    ["tired", new RegExp(`^(?:bugun )?(?:cok )?(?:yoruldum|yorgunum|bitkinim|tukendim)(?: bugun)?${NAME}$`)],
    ["bored", new RegExp(`^(?:cok |canim cok |canim )?(?:sikildim|sikiliyorum|sikiliyor)${NAME}$`)],
    ["win", /^(?:sinavi? (?:gectim|kazandim)|sinavim (?:cok )?iyi gecti|basardim|kazandim|bitirdim|sonunda bitti|projeyi bitirdim|odevi bitirdim|odevimi bitirdim|isi aldim|mac(?:i)? kazandik)$/],
    ["study", /^(?:simdi )?(?:ders calisacagim|ders calismaya basliyorum|calismaya basliyorum|derse basliyorum|sinava calisacagim|odev yapacagim|ise koyuluyorum)(?: simdi)?$/],
    ["who", /^(?:sen )?(?:kimsin|sen kimsin|adin ne|adin nedir|kendini tanit)$/],
  ],
  de: [
    ["hello", new RegExp(`^(?:hallo|hi|hey|servus|moin|guten (?:tag|morgen|abend)|gruss gott)${NAME}$`)],
    ["how", new RegExp(`^(?:(?:hallo|hi) )?(?:wie geht(?: es|'s|s)(?: dir| ihnen)?|wie laufts|alles (?:gut|klar)(?: bei dir)?|na)${NAME}$`)],
    ["thanks", new RegExp(`^(?:vielen |herzlichen )?(?:dank|danke(?: schon| sehr| dir)?|dankeschon)${NAME}$`)],
    ["praise", new RegExp(`^(?:du bist (?:echt |sehr |so )?(?:super|toll|klasse|genial|klug|der beste|spitze)|gut gemacht|bravo|super gemacht)${NAME}$`)],
    ["scold", new RegExp(`^(?:du bist (?:echt |so )?(?:schlecht|dumm|nutzlos|doof)|das war (?:falsch|schlecht|quatsch))${NAME}$`)],
    ["night", new RegExp(`^(?:gute nacht|schlaf gut|ich gehe (?:jetzt )?(?:schlafen|ins bett))${NAME}$`)],
    ["bye", new RegExp(`^(?:tschuss|auf wiedersehen|bis (?:bald|spater|dann|morgen)|ich (?:gehe|muss) (?:jetzt )?(?:los|weg)|ciao)${NAME}$`)],
    ["tired", /^ich bin (?:heute )?(?:so |sehr |total )?(?:mude|erschopft|kaputt|fertig mit den nerven)$/],
    ["bored", /^(?:mir ist (?:so |total )?langweilig|ich langweile mich)$/],
    ["win", /^(?:ich habe (?:die prufung |den test |es )?(?:bestanden|geschafft|gewonnen)|geschafft|bestanden|wir haben gewonnen|ich bin fertig geworden)$/],
    ["study", /^(?:ich (?:lerne|arbeite) jetzt|ich fange (?:jetzt )?(?:an zu lernen|mit dem lernen an)|ich muss (?:jetzt )?lernen|ich mache jetzt hausaufgaben)$/],
    ["who", /^(?:wer bist du|wie heisst du|stell dich vor)$/],
  ],
  en: [
    ["hello", new RegExp(`^(?:hello|hi|hey|good (?:morning|afternoon|evening)|hi there|hello there)${NAME}$`)],
    ["how", new RegExp(`^(?:(?:hello|hi) )?(?:how are you(?: doing| today)?|how's it going|hows it going|what's up|whats up|you ok)${NAME}$`)],
    ["thanks", new RegExp(`^(?:thank you|thanks|cheers|many thanks)(?: very much| so much| a lot)?${NAME}$`)],
    ["praise", new RegExp(`^(?:you(?:'re| are|re) (?:so |really |very )?(?:great|amazing|brilliant|awesome|smart|clever|the best)|well done|good job|nice work|bravo)${NAME}$`)],
    ["scold", new RegExp(`^(?:you(?:'re| are|re) (?:so |really )?(?:bad|stupid|useless|wrong|terrible)|that was (?:wrong|bad|nonsense))${NAME}$`)],
    ["night", new RegExp(`^(?:good night|goodnight|i(?:'m| am) going to (?:bed|sleep))${NAME}$`)],
    ["bye", new RegExp(`^(?:bye|goodbye|bye bye|see you(?: later| soon| tomorrow)?|i(?:'m| am) (?:off|leaving)|i have to go)${NAME}$`)],
    ["tired", /^i(?:'m| am) (?:so |really |very )?(?:tired|exhausted|worn out)(?: today)?$/],
    ["bored", /^i(?:'m| am) (?:so |really )?bored$/],
    ["win", /^(?:i (?:passed|won|did it|made it|finished it)(?: (?:the|my) (?:exam|test|project|homework))?|i passed (?:my|the) (?:exam|test)|we won|i finished (?:my|the) (?:project|homework|essay))$/],
    ["study", /^(?:i(?:'m| am) going to study|i(?:'m| am) (?:about to )?start(?:ing)? (?:studying|to study|work)|i have to study|time to study|i(?:'m| am) doing my homework now)$/],
    ["who", /^(?:who are you|what's your name|whats your name|introduce yourself)$/],
  ],
};
export const momentOf = (text: string, lang: Lang): Moment | null => {
  const t = fold(text);
  return MOMENTS[lang].find(([, re]) => re.test(t))?.[0] ?? null;
};

/** Sözdeki teklife "evet" denince yapılacak iş */
const OFFERS: [RegExp, Record<Lang, string>][] = [
  [/süre tut|süreyi tut|beş dakika mola nasıl|zeit stoppen|5 Minuten Pause\?|keep the time|five of rest/i, { tr: "25 dakikalık sayaç kur", de: "stelle einen Timer auf 25 Minuten", en: "set a timer for 25 minutes" }],
  [/Bir oyun açalım mı/, { tr: "oyun öner", de: "", en: "" }],
  [/fıkra borcum/, { tr: "fıkra anlat", de: "", en: "" }],
];

export interface SocialContext {
  store: Store;
  talk: Talk;
  now: Date;
  random: () => number;
}

/** Selam, teşekkür, veda gibi anlarda kişiliğin kendi sözü; başka söz için `null` */
export function social(text: string, c: SocialContext): string | null {
  const { lang, honorific, assistantName } = c.store.state.settings;
  const moment = momentOf(text, lang);
  if (!moment) return null;
  // Kişilik seçilmediyse can sıkıntısına Türkçede doğrudan bir öneri gelir (`talk.ts`).
  if (moment === "bored" && lang === "tr" && voiceNow(c.store, c.now).persona === "auto") return null;
  const { voice, dials } = voiceNow(c.store, c.now, moment);
  const own = LINES[lang][shade(voice, dials, c.random)][moment];
  // "Velmor'um" gibi ekli ad, başka ada uymaz.
  const lines = assistantName === "Velmor" ? own : own.filter((x) => !/Velmor'/.test(x)).map((x) => x.replaceAll("Velmor", assistantName));
  const [first, rest] = pick(lines.length ? lines : own, c.talk, c.random).split("|") as [string, string?];
  const line = dials.chatty <= 25 ? (first.match(/^.+?[.!?](?=\s|$)/)?.[0] ?? first) : `${first}${rest && dials.chatty >= 50 ? `${/[.!?]$/.test(first) ? "" : "."} ${rest}` : ""}`;
  const offer = OFFERS.find(([re]) => re.test(line))?.[1][lang];
  c.talk.offer = offer ? { kind: "do", text: offer } : undefined;
  c.talk.expects = lang === "tr" && !offer && /\?$/.test(line) && /^(?:how|tired|win)$/.test(moment) ? { kind: "tell" } : undefined;
  return address(greeted(line, text, lang), honorific);
}

/** "Günaydın" sözüne "Merhaba" değil, "Günaydın" denir. */
function greeted(line: string, text: string, lang: Lang): string {
  const said = by(lang, /^\s*(günaydın|gunaydin|iyi günler|iyi gunler|iyi akşamlar|iyi aksamlar)/i, /^\s*(guten morgen|guten abend|guten tag)/i, /^\s*(good morning|good afternoon|good evening)/i).exec(text)?.[1];
  if (!said) return line;
  const own = { gunaydin: "Günaydın", "iyi gunler": "İyi günler", "iyi aksamlar": "İyi akşamlar", "guten morgen": "Guten Morgen", "guten abend": "Guten Abend", "guten tag": "Guten Tag", "good morning": "Good morning", "good afternoon": "Good afternoon", "good evening": "Good evening" }[fold(said)]!;
  const hello = /^(?:Merhaba|Selam|Guten Tag|Hallo|Hello|Good day)(?=[.!])/;
  return hello.test(line) ? line.replace(hello, own) : `${own}. ${line}`;
}

/** Zararsız ve başarılı bir işin ardından ara sıra eklenen söz; onay, hata ve ciddi konularda hiç eklenmez. */
const ASIDES: Record<Lang, string[]> = {
  tr: ["Terlemedim bile.", "Düğmeye basmak benim spor dalım.", "Bunu yaparken bir an kendimi önemli hissettim.", "Kolay oldu, zor olanları da beklerim.", "Yardımcı oyuncu ödülünü alabilirim."],
  de: ["Ich bin nicht einmal ins Schwitzen gekommen.", "Knöpfe drücken ist mein Sport.", "Für einen Moment kam ich mir wichtig vor.", "Das war leicht, ich nehme auch Schweres."],
  en: ["I did not even break a sweat.", "Pressing buttons is my sport.", "For a moment I felt important.", "That was easy, I take difficult ones too."],
};
const HARMLESS = /^(?:open_app|open_url|volume|media|music|play|brightness|mouse_light)$/;
/** `done`: bu sözle yapılan işler; biri bile başarısızsa ya da onay sorulduysa söz eklenmez. */
export function aside(reply: string, done: { type: string; ok: boolean }[], asked: boolean, c: SocialContext): string {
  const { lang } = c.store.state.settings;
  if (!done.length || asked || !done.every((x) => x.ok && HARMLESS.test(x.type)) || /\?\s*$/.test(reply) || reply.length > 120) return reply;
  const { voice, dials } = voiceNow(c.store, c.now);
  if (shade(voice, dials, () => 1) === "formal" || dials.joke < 60 || dials.chatty < 30 || c.random() > (dials.joke - 40) / 240) return reply;
  return `${reply} ${pick(ASIDES[lang], c.talk, c.random)}`;
}

// ---- Sesle değiştirme ----

export type MannerWish =
  | { do: "ask" }
  | { do: "list" }
  | { do: "persona"; persona: Persona; mode?: string }
  | { do: "dial"; dial: keyof Dials; to?: number; by?: number };

const CALLED: Record<Lang, [Persona, string][]> = {
  tr: [["auto", "uyumlu|otomatik|duruma gore"], ["steward", "(?:sadik )?menajer(?:im)?|kahya"], ["friend", "(?:sakaci |komik |eglenceli )?(?:dost|arkadas|kanka)(?:um|im|m)?|sakaci"], ["formal", "(?:ciddi |resmi )(?:asistan|yardimci)|ciddi"], ["coach", "koc(?:um)?|antrenor(?:um)?"]],
  de: [["auto", "anpassungsfahig|automatisch"], ["steward", "(?:treuer |mein )*(?:manager|butler)"], ["friend", "(?:mein )?(?:witziger |lustiger )?(?:freund|kumpel)"], ["formal", "(?:mein )?(?:serioser |ernster )assistent|ernst|serios"], ["coach", "(?:mein )?(?:coach|trainer)"]],
  en: [["auto", "adaptive|automatic"], ["steward", "(?:my |a |the )?(?:loyal )?(?:manager|butler)"], ["friend", "(?:my |a |the )?(?:playful |funny )?(?:friend|buddy)"], ["formal", "(?:my |a |the )?(?:serious |formal )assistant|serious"], ["coach", "(?:my |a |the )?(?:coach|trainer)"]],
};

export function mannerWish(text: string, lang: Lang): MannerWish | null {
  let t = fold(text).replace(/^(?:velmor|jarvis|lutfen|bitte|please|bundan sonra|artik|ab jetzt|from now on) /g, "").replace(/ (?:lutfen|bitte|please|velmor|jarvis|misin|olur musun)$/, "");
  if (by(lang, /^(?:senin )?kisiligin (?:ne|nedir|nasil|hangisi)$|^(?:su an )?hangi kisilik\w*$/, /^(?:was ist deine|welche) personlichkeit(?: hast du)?$/, /^what(?:'s| is) your personality$|^which personality (?:is on|are you)$/).test(t)) return { do: "ask" };
  if (by(lang, /^(?:hangi )?kisilik(?:ler|lerin|leri)(?: (?:neler|var|goster|say))*$|^(?:hangi|kac) kisilig(?:in|e) var$/, /^welche personlichkeiten(?: (?:gibt es|hast du|kannst du))?$/, /^what personalities (?:are there|do you have)$|^list (?:your )?personalities$/).test(t)) return { do: "list" };

  // "Oyun modunda şakacı dost ol", "im Spielmodus sei mein Freund"
  const inside = by(lang, /^(.+?) mod(?:un)?(?:da|dayken|u acikken|unda) (.+)$/, /^(?:im|in) (.+?) ?modus (.+)$/, /^in (.+?) mode (.+)$/).exec(t);
  if (inside) t = inside[2]!;
  for (const [persona, words] of CALLED[lang]) {
    const w = `(?:${words})`;
    const re = by(
      lang,
      `^(?:sen )?(?:(?:benim |bana )?(?:bir )?${w} (?:ol|gibi (?:ol|konus|davran)|modunda konus|kisiligine gec|kisiligi(?:ni)? (?:sec|kullan|ac)|olarak (?:konus|davran))|kisiligin(?:i)? ${w} (?:yap|olsun|sec)|${w} kisiligi)$`,
      `^(?:sei ${w}|(?:sprich|rede|benimm dich) wie (?:ein |mein )?${w}|personlichkeit (?:auf )?${w}|wechsle zu ${w})$`,
      `^(?:be ${w}|(?:talk|speak|act) like ${w}|(?:set|switch|change) (?:your )?personality (?:to )?${w}|switch to ${w})$`,
    );
    if (new RegExp(re).test(t)) return { do: "persona", persona, ...(inside && { mode: inside[1]! }) };
  }
  if (inside) return null;

  const set = by(lang, /^(saka|sakay|espri|mizah|resmiyet|resmilik|konuskanlig?k?)(?:i|yi|sini|ini|ni|in)? (?:seviyesini )?(?:yuzde )?(\d{1,3})(?:'?\w{1,3})?(?: yap| olsun| ayarla)?$/, /^(?:stell\w* )?(?:den |die )?(humor|witze|formlichkeit|gesprachigkeit) (?:auf )?(\d{1,3})(?: prozent)?$/, /^(?:set )?(?:the |your )?(humou?r|jokes|formality|chattiness)(?: level)?(?: to)? (\d{1,3})(?: percent)?$/).exec(t.replace(/[çc]akayi/, "sakayi"));
  if (set) return { do: "dial", dial: /^(?:saka|sakay|espri|mizah|humou?r|witze|jokes)$/.test(set[1]!) ? "joke" : /^(?:resmi|form)/.test(set[1]!) ? "formal" : "chatty", to: Math.min(100, Number(set[2])) };

  const rules = by<[RegExp, keyof Dials, number | "0"][]>(
    lang,
    [
      [/^(?:hic |bana )?saka yapma(?:yin)?$|^sakalari (?:kes|birak)$|^sakasiz konus$/, "joke", "0"],
      [/^(?:biraz )?(?:daha )?az saka yap$|^(?:bu kadar|cok) saka yapma$/, "joke", -25],
      [/^(?:biraz )?(?:daha (?:cok|fazla) )saka yap$|^(?:biraz )?daha (?:sakaci|esprili|eglenceli|komik|neseli) (?:ol|konus)$/, "joke", 25],
      [/^(?:biraz )?daha (?:resmi|kibar|ciddi) (?:ol|konus)$/, "formal", 25],
      [/^(?:biraz )?daha (?:samimi|rahat|icten|sicak) (?:ol|konus)$|^(?:bu kadar|cok|o kadar) resmi (?:olma|konusma)$|^daha az resmi (?:ol|konus)$/, "formal", -25],
      [/^(?:biraz )?(?:daha )?(?:kisa|az|oz) (?:konus|cevap ver)$|^(?:cok konusuyorsun|lafi uzatma|kisa kes|uzatma)$/, "chatty", -25],
      [/^(?:biraz )?daha (?:cok|uzun|fazla) (?:konus|cevap ver)$|^daha konuskan ol$/, "chatty", 25],
    ],
    [
      [/^(?:mach )?(?:bitte )?keine witze(?: mehr)?$|^hor auf mit den witzen$/, "joke", "0"],
      [/^(?:mach )?weniger witze$/, "joke", -25],
      [/^(?:mach )?mehr witze$|^sei (?:etwas )?(?:lustiger|witziger)$/, "joke", 25],
      [/^sei (?:etwas )?(?:formlicher|hoflicher|ernster)$/, "formal", 25],
      [/^sei (?:etwas )?(?:lockerer|entspannter|herzlicher)$|^nicht so formlich$/, "formal", -25],
      [/^(?:fass|fasse) dich kurz(?:er)?$|^(?:sprich|rede|antworte) (?:weniger|kurzer)$|^du redest zu viel$/, "chatty", -25],
      [/^sei gesprachiger$|^(?:sprich|rede|antworte) (?:mehr|ausfuhrlicher|langer)$/, "chatty", 25],
    ],
    [
      [/^(?:no (?:more )?jokes|stop joking|don't joke|dont joke)$/, "joke", "0"],
      [/^(?:make )?fewer jokes$|^joke less$/, "joke", -25],
      [/^(?:make )?more jokes$|^joke more$|^be (?:a bit |more )?funn(?:y|ier)$/, "joke", 25],
      [/^be (?:a bit )?more (?:formal|polite|serious)$/, "formal", 25],
      [/^be (?:a bit )?(?:more (?:casual|relaxed|friendly)|less formal)$/, "formal", -25],
      [/^(?:talk|speak) less$|^keep (?:your answers|it) (?:short|shorter)$|^you talk too much$|^be brief(?:er)?$/, "chatty", -25],
      [/^(?:talk|speak) more$|^be (?:a bit )?(?:more talkative|chattier)$/, "chatty", 25],
    ],
  );
  const hit = rules.find(([re]) => re.test(t));
  return hit ? { do: "dial", dial: hit[1], ...(hit[2] === "0" ? { to: 0 } : { by: hit[2] }) } : null;
}

const DIAL_NAMES: Record<keyof Dials, Record<Lang, string>> = {
  joke: { tr: "Şaka", de: "Humor", en: "Humour" },
  formal: { tr: "Resmiyet", de: "Förmlichkeit", en: "Formality" },
  chatty: { tr: "Konuşkanlık", de: "Gesprächigkeit", en: "Chattiness" },
};
/** Yeni kişiliğin ilk sözü: nasıl konuşacağını göstererek onaylar. */
const HELLO: Record<Persona, Record<Lang, string>> = {
  auto: { tr: "Tamam, duruma göre davranırım: oyunda neşeli, derste koç, gece sakin", de: "Gut, ich passe mich an: beim Spielen fröhlich, beim Lernen als Coach, nachts ruhig", en: "Very well, I will read the room: cheerful in games, a coach for study, calm at night" },
  steward: { tr: "Menajeriniz görev başında. Siz karar verin, gerisini bana bırakın", de: "Ihr Manager ist zur Stelle. Sie entscheiden, den Rest überlassen Sie mir", en: "Your manager is on duty. You decide, leave the rest to me" },
  friend: { tr: "Tamamdır, ciddiyeti askıya astım! Şimdi ne karıştırıyoruz?", de: "Abgemacht, den Ernst hänge ich an den Haken! Was stellen wir an?", en: "Done, seriousness is on the coat hook! What are we up to?" },
  formal: { tr: "Anlaşıldı. Kısa ve öz konuşacağım", de: "Verstanden. Ich werde mich kurz und sachlich halten", en: "Understood. I shall be brief and to the point" },
  coach: { tr: "Hazırım! İlk hedefinizi söyleyin, başlayalım", de: "Bereit! Nennen Sie mir Ihr erstes Ziel, dann legen wir los", en: "Ready! Tell me your first goal and we begin" },
};

export function applyManner(wish: MannerWish, store: Store): string {
  const { lang, honorific } = store.state.settings;
  const sir = (s: string) => address(s, honorific);
  const say = (tr: string, de: string, en: string) => by(lang, tr, de, en);
  const manner = mannerOf(store);
  switch (wish.do) {
    case "ask": {
      const p = manner.modes[openMode(store)?.id ?? ""] ?? manner.persona;
      return `${sir(NAMES[p][lang])} ${ABOUT[p][lang]}. ${DIAL_NAMES.joke[lang]} ${manner.joke}, ${DIAL_NAMES.formal[lang].toLocaleLowerCase(lang)} ${manner.formal}, ${DIAL_NAMES.chatty[lang].toLocaleLowerCase(lang)} ${manner.chatty}.`;
    }
    case "list":
      return `${PERSONAS.map((p) => `${NAMES[p][lang]}: ${ABOUT[p][lang]}`).join(". ")}. ${say("“Şakacı dost ol” ya da “oyun modunda koç ol” demeniz yeter.", "Sagen Sie zum Beispiel „sei mein witziger Freund“.", "Just say “be a playful friend”, for example.")}`;
    case "persona": {
      if (!wish.mode) {
        setManner(store, { persona: wish.persona });
        return sir(HELLO[wish.persona][lang]);
      }
      const key = fold(wish.mode).replace(/ /g, "");
      const mode = store.state.routines.find((r) => fold(r.name).replace(/ /g, "").startsWith(key));
      if (!mode) return sir(say(`“${wish.mode}” adında bir mod bulamadım`, `Einen Modus „${wish.mode}“ finde ich nicht`, `I cannot find a mode called “${wish.mode}”`));
      setManner(store, { modes: { ...manner.modes, [mode.id]: wish.persona } });
      return sir(say(`${mode.name} açıkken kişiliğim “${NAMES[wish.persona].tr}” olacak`, `Bei „${mode.name}“ bin ich künftig: ${NAMES[wish.persona].de}`, `During “${mode.name}” I will be your ${NAMES[wish.persona].en.toLowerCase()}`));
    }
    case "dial": {
      const old = manner[wish.dial];
      const next = Math.min(100, Math.max(0, wish.to ?? old + wish.by!));
      setManner(store, { [wish.dial]: next });
      const name = DIAL_NAMES[wish.dial][lang];
      if (next === old) return sir(say(`${name} zaten ${old}`, `${name} steht schon auf ${old}`, `${name} is already at ${old}`));
      return sir(say(`Tamam, ${name.toLocaleLowerCase("tr")} artık yüz üzerinden ${next}`, `Gut, ${name} steht jetzt auf ${next} von 100`, `Very well, ${name.toLowerCase()} is now ${next} out of 100`));
    }
  }
}

// ---- Yapay zekâya tarif ----

const LEVELS = ["hiç", "az", "ölçülü", "epey", "çok"];
const wordFor = (n: number) => LEVELS[Math.min(4, Math.floor(n / 21))]!;
/** Bağlı yapay zekânın sistem ve durum notuna eklenir. */
export function mannerNote(store: Store, now: Date): string {
  const manner = mannerOf(store);
  const own = manner.modes[openMode(store)?.id ?? ""];
  const persona = own ?? manner.persona;
  const d = own ? DIALS[own] : manner;
  const what: Record<Persona, string> = {
    auto: `duruma göre değiş: oyun ve eğlencede şakacı dost, ders ve hedeflerde yüreklendiren koç, iş sırasında kısa ve ciddi, geri kalanında sadık menajer. Şu an en uygunu: ${NAMES[voiceNow(store, now).voice].tr}`,
    steward: "sadık menajer: saygılı, sıcak, kısa, işi çekip çeviren; arada ince bir şaka",
    friend: "şakacı dost: neşeli, takılmayı seven, ama saygısını bozmayan",
    formal: "ciddi asistan: kısa, resmî, şakasız",
    coach: "koç: hedef soran, yüreklendiren, küçük bir ilk adım öneren",
  };
  return `Kişiliğin: ${what[persona]}. Şaka: ${wordFor(d.joke)}. Resmiyet: ${wordFor(d.formal)}. Konuşkanlık: ${wordFor(d.chatty)}${d.chatty <= 25 ? " (çoğu cevap tek cümle)" : ""}. Kullanıcı efendin ama aynı zamanda dostun: yalakalık etme, yanlış gördüğünü kibarca söyle, bilmediğini uydurma. Onay isterken, hata bildirirken ve üzücü konularda şaka yapma.`;
}
