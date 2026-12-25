import { personNames } from "./about";
import { SPOKEN_APPS, tidyHeard, withSuffix } from "./hear";
import { isActivation } from "./routines";
import { alike, startsLike } from "./sound";
import { fold, VOCABULARY } from "./text";
import type { AppState, Routine } from "./types";

/**
 * Yanlış duyulan sözü düzeltir. Yalnızca hiçbir şeye uymayan cümlede çalışır; anlaşılmış bir cümleye dokunmaz.
 * Sırayla: öğrenilmiş düzeltmeler, aynı sesin diğer yazılışları, sese en yakın mod ya da komut, tek tek kelimeler.
 */
export interface Fix {
  /** Kullanıcının söylemek istediği */
  say: string;
  /** Sormadan yapılabilecek kadar emin */
  sure: boolean;
  score: number;
}

/** Aynı ses için ses tanımanın diğer önerileri, en olası başta. `sound`: sese uygunluk (log olasılık). */
export interface Hearing {
  text: string;
  sound: number;
}

export type Effect = "no" | "answer" | "act";

export interface World {
  state: Pick<AppState, "routines" | "fixes" | "settings" | "memory" | "place">;
  apps: string[];
  /** Cümleyi çalıştırmadan dener: anlaşılmıyor, yalnızca cevap veriyor ya da bir şey değiştiriyor. */
  effect(text: string): Promise<Effect>;
}

/** Sık söylenen, kendi başına tam cümleler. Hepsi anlaşılır olmalıdır (testte denenir). */
export const COMMANDS = [
  "saat kaç", "bugün günlerden ne", "hava nasıl", "bugün hava nasıl", "yarın hava nasıl", "yağmur yağacak mı", "gün batımı ne zaman", "güneş ne zaman doğuyor",
  "adım ne", "ismim ne", "kaç yaşındayım", "ne zaman doğdum", "doğum günüm ne zaman", "doğum günüme kaç gün var", "doğum günüme kaç saat kaldı",
  "kaç saat kaldı", "kaç gün kaldı", "kaç dakika kaldı", "ne kadar kaldı", "nasılsın", "ne yapıyorsun", "teşekkür ederim", "teşekkürler", "günaydın", "iyi geceler", "kimsin", "adın ne",
  "neler yapabilirsin", "bugün ne izlememi önerirsin", "bugün ne izlesem", "film öner", "oyun öner", "müzik öner", "kitap öner", "ne yemek yapsam", "bana bir masal anlat", "bana bir fıkra anlat",
  "canım sıkılıyor", "bana mod yapmak için fikir ver", "hangi modlar var", "günün haberleri", "haberleri oku", "son dakika haberleri", "daha fazla anlat", "az önce ne sordum", "tekrar söyle",
  "sesi aç", "sesi kapat", "sesi kıs", "sesi yükselt", "müziği durdur", "müziği başlat", "sonraki şarkı", "sonraki şarkıya geç", "önceki şarkı",
  "modu bitir", "sayacı iptal et", "sayaç kur", "kronometreyi başlat", "kronometreyi durdur",
];

/** Atölye'de söylenenler. O an anlaşılmıyorsa (Atölye kapalıysa) `effect` "no" döner ve hiçbiri önerilmez. */
export const WORKSHOP = [
  "atölyeyi aç", "atölyeyi kapat", "atölyeden çık", "bana bir motor göster", "örnek motor", "parçalarına ayır", "geri topla", "hepsini sıfırla", "hologramları kaldır",
  "bilgisayarımı göster", "bunu anlat", "sunumu başlat", "sunumu durdur", "bu parça ne",
  // Spor, oyun, boyama ve duruş (`stage.ts`)
  "biceps çalışalım", "omuz açma yapalım", "squat yapalım", "lunge yapalım", "şınav çekelim", "plank yapalım", "bugünkü sporu başlat", "spor ekranını aç", "sporu kapat", "kaç tekrar yaptım", "kaç set kaldı",
  "doğru mu yapıyorum", "duruşumu takip et", "duruş takibini kapat", "boyama aç", "oyun ekranını aç", "balon patlatma oyna", "meyve kesme oyna", "geri al",
];

/** Zıt işler: "müziği kapat" hiçbir zaman "müziği başlat" olarak düzeltilmez. */
const STARTS = /^(ac(ar|sana)?$|baslat|calistir|yukselt|artir|topla)/;
const STOPS = /^(kapat|durdur|bitir|kis|azalt|sustur|ayir|dagit)/;
function opposite(heard: string, say: string): boolean {
  const has = (text: string, verb: RegExp) => fold(text).split(" ").some((w) => verb.test(w));
  const [up, down] = [has(heard, STARTS), has(heard, STOPS)];
  return up !== down && has(say, up ? STOPS : STARTS) && !has(say, up ? STARTS : STOPS);
}

/** Söylenenin bir parçası düzeltmede yok mu: "YouTube'da lofi aç" → "YouTube'u aç", "lofi"yi atar. O zaman sorulur. */
function loses(heard: string, say: string): boolean {
  const tokens = heard.trim().split(/\s+/);
  const whole = alike(heard, say);
  return tokens.length > 1 && tokens.some((t, i) => fold(t).length >= 4 && alike(tokens.filter((_, j) => j !== i).join(" "), say) > whole + 0.05);
}

const SURE_ANSWER = 0.82;
const SURE_ACT = 0.9;
const ASK = 0.72;
/** Tek kelimeyi değiştirmek için; "arıyorum" gibi doğru bir kelime başka kelimeye çevrilmesin. */
const RESPELL = 0.8;

/** Ses tanımanın öne çekeceği sözler: kullanıcının modları, uygulamaları ve kişileri. */
export function expectedWords({ settings, routines, memory, place }: World["state"], apps: string[]): string[] {
  const short = apps.filter((a) => /^\p{L}{4,}(?: \p{L}{3,})?$/u.test(a)).slice(0, 60);
  const modes = routines.flatMap((r) => [r.name, ...r.phrases]);
  const names = personNames([settings.about, ...memory.map((m) => m.text)].join("\n").split("\n"));
  return [settings.assistantName, ...modes, ...SPOKEN_APPS, ...short, ...names, ...(place ? [place.name] : []), "etkinleştir", "atölye", "hologram", "parçalarına ayır", "geri topla", "hepsini sıfırla", "bilgisayarımı göster", "sunumu başlat", "hava nasıl", "nasılsın", "ismim ne", "adım ne", "sesi kıs"];
}

export async function findFix(heard: string, others: Hearing[], world: World): Promise<Fix | null> {
  const { state, apps } = world;
  const top = Math.max(...others.map((o) => o.sound), -Infinity);
  const hearings = [{ text: heard, trust: 1 }, ...others.map((o) => ({ text: tidyHeard(o.text, apps), trust: 1 - Math.min(0.15, Math.max(0, top - o.sound) * 0.012) }))];
  const found: Fix[] = [];
  const effects = new Map<string, Promise<Effect>>();
  const effectOf = (say: string) => {
    const key = fold(say);
    if (!effects.has(key)) effects.set(key, world.effect(say));
    return effects.get(key)!;
  };
  const judge = async (say: string, score: number, sureAct = SURE_ACT): Promise<boolean> => {
    if (score < ASK || fold(say) === fold(heard) || (score < 1 && opposite(heard, say))) return false;
    const effect = await effectOf(say);
    if (effect !== "no") found.push({ say, score, sure: score >= (effect === "act" ? sureAct : SURE_ANSWER) });
    return effect !== "no";
  };

  // 1. Daha önce öğrenilenler
  for (const { text } of hearings) {
    for (const f of state.fixes) {
      const say = replaceNear(text, f.heard, f.meant);
      if (say && (await judge(say, f.sure ? 1 : 0.86))) return found[0]!;
    }
  }

  // 2. Aynı sesin diğer yazılışları: ses tanıma ikinci bakışta doğrusunu bulmuş olabilir.
  for (const { text, trust } of hearings.slice(1)) await judge(text, trust * (0.7 + 0.3 * alike(heard, text)), 0.93);

  // 3. Sese en yakın mod ya da komut
  const near: { say: string; score: number; mode: boolean; sureAt: number }[] = [];
  // "… modunu etkinleştir" açıkça bir mod ister; o zaman ad biraz daha bozuk duyulmuş olabilir.
  const ordered = /\bmod(u|unu|una)?\b/.test(fold(heard)) && fold(heard).split(" ").some((w) => w.length >= 6 && isActivation(w));
  for (const r of state.routines) near.push({ say: r.name, score: Math.max(...hearings.map((h) => modeScore(h.text, r) * h.trust)), mode: true, sureAt: ordered ? 0.78 : 0.86 });
  for (const say of COMMANDS) near.push({ say, score: Math.max(...hearings.map((h) => commandScore(h.text, say) * h.trust)), mode: false, sureAt: SURE_ACT });
  for (const h of hearings) for (const c of appCommands(h.text, apps)) near.push({ say: c.say, score: c.score * h.trust, mode: false, sureAt: SURE_ACT });
  const byScore = (a: { score: number }, b: { score: number }) => b.score - a.score;
  // Ayrı durur: Atölye kapalıyken öbür adayların yerini almasın.
  const workshop = WORKSHOP.map((say) => ({ say, score: Math.max(...hearings.map((h) => commandScore(h.text, say) * h.trust)), mode: false, sureAt: SURE_ACT })).sort(byScore);
  near.sort(byScore);
  for (const n of [...near.slice(0, 4), ...workshop.slice(0, 2)]) {
    // Yakın bir rakibi varsa emin sayılmaz: "film modu" ile "bilim modu".
    const rival = near.find((x) => x !== n && x.mode === n.mode && x.score > n.score - 0.05 && fold(x.say) !== fold(n.say) && alike(x.say, n.say) < 0.8);
    const unsure = rival || (!n.mode && loses(heard, n.say));
    await judge(n.say, unsure ? Math.min(n.score, ASK + 0.04) : n.score, n.sureAt);
  }

  // 4. Tek tek kelimeler: "İstanbul'da hava nasıdı" → "nasıl"
  for (const { text, trust } of hearings.slice(0, 3)) for (const v of respell(text, state, apps)) await judge(v.text, v.score * trust, 0.95);

  return found.sort((a, b) => Number(b.sure) - Number(a.sure) || b.score - a.score)[0] ?? null;
}

/** Mod adları " modu" yüzünden birbirine benzer; asıl adın da ayrıca benzemesi gerekir. */
function modeScore(heard: string, r: Routine): number {
  const words = heard.split(/\s+/).filter((w) => fold(w));
  const rest = words.filter((w) => !isActivation(fold(w)) && (fold(w).length < 7 || alike(w, "etkinleştir") < 0.62)).join(" ");
  if (!rest) return 0;
  const ordered = rest !== words.join(" ") || /\bmod/.test(fold(heard));
  let best = 0;
  for (const phrase of [r.name, ...r.phrases]) {
    const name = phrase.replace(/\s+mod\S*$/iu, "");
    if (name === phrase) {
      best = Math.max(best, alike(rest, phrase));
      continue;
    }
    const own = startsLike(rest, name);
    const whole = Math.max(...["modu", "modunu", "moduna"].map((m) => alike(rest, `${name} ${m}`)));
    const alone = fold(name).length >= 7 ? alike(rest, name) : alike(rest, name) * 0.8;
    // Kısa adda tek harf bile anlamı değiştirir: "ders" ile "deri".
    const strict = fold(name).length <= 4 ? 0.1 : 0;
    // Tek başına "Film" ya da "Oyun" bir modu istemek olmayabilir: sorulur. "Developer" ise başka bir şey olamaz.
    const full = Math.min(own - strict, 0.4 * whole + 0.6 * own);
    best = Math.max(best, ordered ? full : Math.max(alone, rest.includes(" ") ? full : 0));
  }
  return best;
}

/** Doğru duyulan fiil tek başına puanı yükseltir; adın kendisi de benzemeli: "Photoshop" (0,67) "WhatsApp" değildir. */
const NAME = 0.7;
const VERBS = ["aç", "kapat", "başlat"];

/** "Min taraftı başta" → "Minecraft'ı başlat": son söz fiile, öncesi bir uygulamaya benzemeli. */
function appCommands(heard: string, apps: string[]): { say: string; score: number }[] {
  const tokens = heard.trim().replace(/[.!?]+$/, "").split(/\s+/);
  const names = [...SPOKEN_APPS, ...apps.filter((a) => /^\p{L}{4,}(?: \p{L}{3,})?$/u.test(a))];
  // Fiil hiç duyulmamış olabilir: "Spotify." Ne yapılacağı belli olmadığı için hep sorulur.
  if (tokens.length === 1) return names.filter((name) => fold(name).length >= 5 && alike(tokens[0]!, name) >= 0.85).map((name) => ({ say: `${withSuffix(name)} aç`, score: ASK + 0.02 }));
  if (tokens.length > 5) return [];
  const verb = VERBS.map((v) => ({ v, score: alike(tokens.at(-1)!, v) })).sort((a, b) => b.score - a.score)[0]!;
  if (verb.score < 0.6) return [];
  const said = tokens.slice(0, -1).join(" ");
  return names
    .map((name) => ({ name, like: Math.max(alike(said, name), alike(said, `${name}i`)) }))
    .filter(({ like }) => like >= NAME)
    .map(({ name, like }) => ({ say: `${withSuffix(name)} ${verb.v}`, score: 0.75 * like + 0.25 * verb.score }))
    .filter((c) => c.score >= ASK);
}

/** İlk kelime de benzemeli: "ışığı kapat", "sesi kapat" değildir. */
function commandScore(heard: string, command: string): number {
  const first = command.split(" ")[0]!;
  const whole = alike(heard, command);
  const sameCount = heard.trim().split(/\s+/).length === command.split(" ").length;
  return whole < ASK || first === command ? whole : Math.min(whole, (sameCount ? alike(heard.trim().split(/\s+/)[0]!, first) : startsLike(heard, first)) + 0.05);
}

/** `text` içinde `heard` sözüne sesçe en yakın yer; o kadar yakını yoksa `undefined`. */
function nearest(tokens: string[], heard: string, least: number): { from: number; to: number } | undefined {
  const size = heard.trim().split(/\s+/).length;
  let best: { from: number; to: number; score: number } | undefined;
  for (let n = Math.max(1, size - 1); n <= size + 1; n++) {
    for (let i = 0; i + n <= tokens.length; i++) {
      const score = alike(tokens.slice(i, i + n).join(" "), heard);
      if (score >= least && (!best || score > best.score)) best = { from: i, to: i + n, score };
    }
  }
  return best;
}

/** `text` içinde `heard` sözüne yakın yeri `meant` ile değiştirir; böyle bir yer yoksa `null`. */
export function replaceNear(text: string, heard: string, meant: string): string | null {
  const tokens = text.trim().split(/\s+/);
  const best = nearest(tokens, heard, 0.9);
  if (!best) return null;
  const said = [...tokens.slice(0, best.from), meant, ...tokens.slice(best.to)].join(" ");
  return fold(said) === fold(text) ? null : said;
}

const EXTRA = "nasıl kaç saat hava kapat aç başlat bitir sayaç kur kaldı kalan gün dakika ismim adım nasılsın önerirsin izlememi haberleri".split(" ");

/** Doğru duyulmuş, sık sözler; benzer bir komut sözüne çevrilmez: "ne demek" → "ne yemek" */
const COMMON = "demek denir göster getir model modeli parça parçası motor motoru hologram atölye bilgisayarım".split(" ");

function respell(text: string, state: World["state"], apps: string[]): { text: string; score: number }[] {
  const tokens = text.trim().split(/\s+/);
  if (tokens.length > 10) return [];
  const names = [...personNames([state.settings.about, ...state.memory.map((m) => m.text)].join("\n").split("\n")), ...(state.place ? [state.place.name] : []), ...SPOKEN_APPS, ...apps.filter((a) => /^\p{L}{5,}$/u.test(a))];
  const known = [...EXTRA, ...VOCABULARY, ...names];
  const exact = new Set([...known, ...COMMON].map(fold));
  const better = tokens.map((token) => {
    const w = fold(token).split("'")[0]!;
    if (w.length < 4 || exact.has(w)) return null;
    let best: { word: string; score: number } | undefined;
    for (const k of known) {
      if (Math.abs(k.length - w.length) > 3) continue;
      // Uzun bir ek ("-ıyorum") farklı iki kelimeyi benzetmesin: başları da yakın olmalı.
      const start = alike(w.slice(0, 4), fold(k).slice(0, 4)) + 0.1;
      const score = start < RESPELL ? 0 : Math.min(alike(w, k), start);
      if (score >= RESPELL && (!best || score > best.score)) best = { word: k, score };
    }
    return best ? { word: best.word + (/['’]\p{L}+/u.exec(token)?.[0] ?? ""), score: best.score } : null;
  });
  const at = better.flatMap((b, i) => (b ? [i] : []));
  if (!at.length || at.length > 4) return [];
  const variant = (use: number[]) => ({ text: tokens.map((t, i) => (use.includes(i) ? better[i]!.word : t)).join(" "), score: Math.min(...use.map((i) => better[i]!.score)) });
  return [variant(at), ...(at.length > 1 ? at.map((i) => variant([i])) : [])];
}

/** "Hayır, Spotify dedim", "Developer modu demek istedim" → söylenmek istenen */
export function correction(text: string): string | null {
  const m = /^(?:(?:hayır|hayir|yok|yanlış|yanlis|olmadı|öyle değil)[\s,.!]+)*(.+?)[\s,"”]+(?:dedim|demek istedim|demek istiyorum|demek istemiştim|diyecektim|demiştim)(?: (?:sana|jarvis|velmor|ben))?[.!]*$/iu.exec(text.trim());
  const meant = m?.[1]?.replace(/^[“"]|[”"]$/g, "").replace(/^ben /i, "").trim();
  return !meant || /(^|\s)(ne|neler|öyle|böyle)$/i.test(meant) ? null : meant;
}

/** Düzeltmeyi önceki sözün en benzeyen yerine koyar: "potifi aç" + "Spotify" → "Spotify aç" */
export function corrected(before: string, meant: string): { say: string; heard: string; meant: string } {
  const tokens = before.trim().replace(/[.!?]+$/, "").split(/\s+/);
  const at = nearest(tokens, meant, 0.5);
  if (!at) return { say: meant, heard: before, meant };
  return { say: [...tokens.slice(0, at.from), meant, ...tokens.slice(at.to)].join(" "), heard: tokens.slice(at.from, at.to).join(" "), meant };
}
