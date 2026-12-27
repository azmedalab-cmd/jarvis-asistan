import { fold } from "./text";
import type { Lang } from "./types";

const ONES: Record<"de" | "en", string[]> = {
  de: "null ein zwei drei vier funf sechs sieben acht neun zehn elf zwolf dreizehn vierzehn funfzehn sechzehn siebzehn achtzehn neunzehn".split(" "),
  en: "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" "),
};
const TENS: Record<"de" | "en", string[]> = {
  de: "zwanzig dreissig vierzig funfzig sechzig siebzig achtzig neunzig".split(" "),
  en: "twenty thirty forty fifty sixty seventy eighty ninety".split(" "),
};
/** 0-100 arası düzey: "30", "thirty five", "fünfunddreißig", "half"; değilse `undefined` */
export function levelIn(said: string, lang: "de" | "en"): number | undefined {
  const s = said.toLowerCase().replace(/[%.]|\b(?:prozent|percent)\b/g, "").replace(/ß/g, "ss").replace(/ü/g, "u").replace(/ö/g, "o").replace(/-/g, " ").trim();
  if (/^\d{1,3}$/.test(s)) return Number(s) <= 100 ? Number(s) : undefined;
  if (/^(?:max\w*|full|voll|hundert|einhundert|(?:one |a )?hundred)$/.test(s)) return 100;
  if (/^(?:half|halb|die halfte)$/.test(s)) return 50;
  if (s === "eins") return 1;
  const one = ONES[lang].indexOf(s);
  if (one >= 0) return one;
  const pair = lang === "de" ? /^(?:(\w+?)und)?(\w+)$/.exec(s) : /^(\w+?)(?: (\w+))?$/.exec(s);
  const [unit, ten] = lang === "de" ? [pair?.[1], pair?.[2]] : [pair?.[2], pair?.[1]];
  const tens = TENS[lang].indexOf(ten ?? "");
  const more = unit === undefined ? 0 : ONES[lang].indexOf(unit);
  return tens < 0 || more < 0 || more > 9 ? undefined : (tens + 2) * 10 + more;
}

/**
 * Almanca ve İngilizcede aynı isteğin günlük söylenişleri, bilinen tek kalıba çevrilir: "Mach die Lautstärke auf 30",
 * "Turn it up", "Kannst du Steam öffnen". Türkçenin karşılığı `loose.ts` içindedir. Tanımadığı söz `null` döner.
 */
export function everyday(text: string, lang: Lang): string | null {
  if (lang === "tr") return null;
  const de = lang === "de";
  const bare = text.trim().replace(/[,.!?]+(?=\s|$)/g, "").trim();
  const cut = (s: string) => (de ? s.replace(/^(?:bitte|hey) /i, "").replace(/ (?:bitte|mal|für mich|jetzt)$/i, "") : s.replace(/^(?:please|hey) /i, "").replace(/ (?:please|for me|now|right now)$/i, ""));
  let s = cut(cut(bare));
  // "Kannst du Steam öffnen", "Can you open Steam"
  const ask = (de ? /^(?:kannst|könntest|würdest|kannste|willst) (?:du )?(?:bitte |mal |mir )*(.+)$/i : /^(?:can|could|would|will) you (?:please )?(.+)$/i).exec(s);
  if (ask) s = cut(ask[1]!);
  const f = fold(s);
  const level = (rest: string) => levelIn(rest, de ? "de" : "en");

  if (de) {
    const verb = /^(.+) (öffnen|starten|aufmachen|schließen|schliessen|beenden|zumachen)$/i.exec(s);
    if (verb && ask) return `${/^(?:öffnen|starten|aufmachen)$/i.test(verb[2]!) ? "starte" : "beende"} ${verb[1]}`;
    const door = /^mach (?!die lautst|den ton|musik|die musik|es |das |licht|das licht)(.+) (auf|zu)$/i.exec(s);
    if (door) return `${door[2]!.toLowerCase() === "auf" ? "starte" : "beende"} ${door[1]!.replace(/^(?:mir|mal|bitte) /i, "")}`;
    const to = /^(?:stell\w*|mach\w*|setz\w*|dreh\w*|regel\w*)?(?: bitte| mal)? ?(?:die lautstarke|den ton|lautstarke|ton) (?:auf|zu) (.+?)(?: (?:stellen|setzen|machen|drehen))?$/.exec(f);
    const n = to && level(to[1]!);
    if (n !== undefined && n !== null) return `Lautstärke ${n}`;
    const way = /^(?:(?:mach|stell|dreh)\w* )?(?:bitte |mal )?(?:(?:es|das|die musik|musik|den ton|die lautstarke|dich) )?(?:bitte |mal )?(?:(?:etwas|ein bisschen|ein wenig|noch) )?(lauter|leiser)(?: (?:machen|stellen|drehen))?$/.exec(f);
    if (way) return `Lautstärke ${way[1]}`;
    if (/^(?:stumm(?: ?schalten| ?stellen)?|(?:schalt|stell|mach)\w* (?:den ton |es |das |dich )?(?:stumm|aus)|(?:schalt|mach|stell)\w* den ton (?:aus|ab)|ton (?:aus|ab))$/.test(f) && /ton|stumm/.test(f)) return "Lautstärke aus";
    if (/^(?:stummschaltung (?:aus|aufheben)|(?:(?:schalt|mach|stell)\w* )?(?:den )?ton (?:wieder )?an)$/.test(f)) return "Lautstärke an";
    if (/^(?:mach|schalt|stell)\w* (?:die )?musik (?:aus|ab)$/.test(f)) return "Musik pausieren";
    if (/^was gibt(?: es|'?s| s)? neues(?: in der welt)?$/.test(f)) return "Nachrichten";
    const tell = ask && /^mir (.+) (erzählen|sagen|zeigen|vorlesen)$/i.exec(s);
    if (tell) return `${{ erzählen: "erzähl", sagen: "sag", zeigen: "zeig", vorlesen: "lies" }[tell[2]!.toLowerCase()]} mir ${tell[1]}`;
    const tube = /^such(?:e|en)?(?: mir)?(?: nach)? (.+) (?:auf|bei|in) (youtube|google)$/i.exec(s);
    if (tube) return `suche auf ${tube[2]} nach ${tube[1]}`;
  } else {
    const n = /^(?:set|turn|put|change|make|bring) (?:the |my )?(?:volume|sound)(?: level)?(?: up| down)? (?:to|at) (.+)$/.exec(f);
    const to = n && level(n[1]!);
    if (to !== undefined && to !== null) return `volume ${to}`;
    const way = /^(?:turn|crank|bring|put) (up|down)(?: (?:the |my )?(?:volume|sound|music|it))?$/.exec(f) ?? /^turn (?:it|the volume|the sound|the music|volume) (up|down)(?: a (?:bit|little))?$/.exec(f);
    if (way) return `volume ${way[1]}`;
    const loud = /^(?:(?:make|turn) (?:it|the music|the volume|the sound) )?(?:a (?:bit|little) )?(louder|quieter|softer)$/.exec(f) ?? /^(increase|raise|decrease|lower|reduce) (?:the )?(?:volume|sound)$/.exec(f);
    if (loud) return `volume ${/^(?:louder|increase|raise)$/.test(loud[1]!) ? "up" : "down"}`;
    if (/^mute(?: (?:it|the (?:sound|volume|computer|pc|audio)|everything))?$|^turn (?:off the sound|the sound off)$/.test(f)) return "volume mute";
    if (/^unmute(?: (?:it|the (?:sound|volume|computer|pc|audio)))?$|^turn (?:on the sound|the sound (?:back )?on)$/.test(f)) return "volume unmute";
    const tube = /^search(?: for)? (.+) (?:on|in) (youtube|google)$/i.exec(s);
    if (tube) return `search on ${tube[2]} for ${tube[1]}`;
  }
  return ask && /^(?:open|start|launch|close|quit|play|pause|stop|lock|tell|read|give|show|set|search|remind|wake|note|remember)\b/i.test(s) ? s : null;
}

/** "Lösch den Wecker", "Cancel all timers": hangisi iptal edilecek; söz bu değilse `null` */
export function cancelWish(text: string, lang: Lang): "one" | "all" | null {
  if (lang === "tr") return null;
  const f = fold(text);
  const what = lang === "de" ? /\b(?:wecker|timer|alarme?|erinnerung(?:en)?)\b/ : /\b(?:alarms?|timers?|reminders?)\b/;
  const off = lang === "de" ? /^(?:bitte )?(?:losch|stopp|brich|schalt|stell|mach|entfern)\w*\b(?!.* (?:auf|um|fur) )|\b(?:abbrechen|ausschalten|loschen|stoppen)$/ : /^(?:please )?(?:cancel|delete|remove|stop|clear|turn off|dismiss)\b/;
  if (!what.test(f) || !off.test(f)) return null;
  if (lang === "de" && /^(?:bitte )?(?:schalt|stell|mach|brich)/.test(f) && !/\b(?:aus|ab)\b/.test(f)) return null;
  return /\b(?:all|alle|every|everything)\b/.test(f) ? "all" : "one";
}

/** "Wake me up at 7 am", "Weck mich morgen um halb acht": saati söylenen alarm; değilse `null` */
export function alarmAt(text: string, lang: Lang, now: Date): Date | null {
  if (lang === "tr") return null;
  const f = text.toLowerCase().replace(/[.!?]+$/, "").replace(/ä/g, "a").replace(/ö/g, "o").replace(/ü/g, "u").replace(/ß/g, "ss").replace(/\s+/g, " ").trim();
  const wants = lang === "de" ? /\b(?:weck\w*|wecker|alarm)\b/.test(f) && /\b(?:mich|stell\w*|setz\w*|mach\w*|neuen?|wecker|alarm)\b/.test(f) : /\bwake me\b|\balarm\b/.test(f);
  // Kapatma ve soru alarm kurmaz.
  if (!wants || /\b(?:losch\w*|aus|ausschalten|abbrechen|cancel|delete|remove|stop|off|wann|when|which|welche\w*)\b/.test(f)) return null;
  const words: Record<string, number> = lang === "de"
    ? { ein: 1, eins: 1, zwei: 2, drei: 3, vier: 4, funf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwolf: 12 }
    : { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, noon: 12 };
  const NUM = `(\\d{1,2}|${Object.keys(words).join("|")})`;
  const value = (s: string) => words[s] ?? Number(s);
  let h: number;
  let m = 0;
  let half = "";
  const part = lang === "de"
    ? new RegExp(`\\b(halb|viertel nach|viertel vor) ${NUM}\\b`).exec(f)
    : new RegExp(`\\b(half past|quarter past|quarter to) ${NUM}\\b(?: ?(am|pm|a\\.m\\.?|p\\.m\\.?))?`).exec(f);
  if (part) {
    h = value(part[2]!);
    if (/nach|past/.test(part[1]!)) m = part[1]!.startsWith("half") ? 30 : 15;
    else [h, m] = [h - 1, part[1] === "halb" ? 30 : 45];
    half = part[3] ?? "";
  } else {
    const at = lang === "de"
      ? new RegExp(`\\b(?:um|auf|fur|gegen) ${NUM}(?:[:.](\\d\\d)| uhr (\\d{1,2}))?(?: uhr)?(?!\\d| ?(?:min|sek|stund))`).exec(f)
      : new RegExp(`\\b(?:at|for|to) ${NUM}(?:[:.](\\d\\d))?(?!\\d| ?(?:min|sec|hour))(?: ?(?:o'?clock))?(?: ?(am|pm|a\\.m\\.?|p\\.m\\.?))?`).exec(f);
    if (!at) return null;
    h = value(at[1]!);
    m = Number(at[2] ?? (lang === "de" ? at[3] : 0) ?? 0) || 0;
    half = lang === "en" ? at[3] ?? "" : "";
  }
  const late = half.startsWith("p") || /\b(?:abends?|nachmittags?|evening|afternoon|tonight)\b/.test(f);
  if (late && h < 12) h += 12;
  if (half.startsWith("a") && h === 12) h = 0;
  if (h < 0) h += 24;
  if (h > 23 || m > 59) return null;
  const tomorrow = lang === "de" ? /\bmorgen\b/.test(f) && !/\b(?:heute|guten) morgen\b/.test(f) : /\btomorrow\b/.test(f);
  const when = new Date(now);
  when.setHours(h, m, 0, 0);
  if (tomorrow) when.setDate(now.getDate() + 1);
  else if (when <= now) when.setDate(when.getDate() + 1);
  return when;
}
