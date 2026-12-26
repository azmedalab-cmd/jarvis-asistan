import { openWork, isAsking, keywords, lastTalk, lastTopic, pastOf, saysWork, search, spanOf, toldBefore, topicsIn, unfit, whenName, type Line, type Span } from "./past";
import { address, pick } from "./chat";
import type { Known } from "./know";
import { keyWish } from "./key-help";
import { mannerWish, momentOf } from "./persona";
import type { Store } from "./store";
import type { Talk } from "./talk";
import { fold } from "./text";
import type { Lang } from "./types";

/** Uzun hafızayla ilgili sözler ve cevapları; kayıt ve arama `past.ts` içindedir. */
const by = <T>(lang: Lang, tr: T, de: T, en: T): T => ({ tr, de, en })[lang];

export type PastWish =
  | { ask: "left" }
  | { ask: "go" }
  | { ask: "talked"; span?: Span; topic: string; whose: "both" | "user" | "velmor" }
  | { ask: "whether"; topic: string }
  | { ask: "when"; topic: string }
  | { ask: "show" }
  | { ask: "erase"; what: "all" | "last" | Span | string }
  | { ask: "keep"; on: boolean }
  | { ask: "days"; days: number }
  | { ask: "share"; on: boolean };

const LEFT: Record<Lang, RegExp> = {
  tr: /^(?:(?:hadi|peki|evet|tamam|en son|gecen|son|biz|dun|seninle) )*(?:ner[e]?de kal(?:mis|d[iu])\w*|ne (?:yapiyorduk|konusuyorduk|uzerinde calisiyorduk)|ne konusmustuk|yarim (?:kalan|biraktigim|biraktigimiz) (?:bir )?(?:is|konu|sey)\w*(?: ne(?:ydi|ler)?| var mi| neydi)?|yarim ne kald\w*|(?:son )?kaldigimiz yer(?:den|e)(?: devam)?(?: ed\w+| et| don\w*)?|son konumuz ne(?:ydi)?)$/,
  de: /^(?:(?:also|na|und|okay|ok|gut) )*(?:wo (?:waren|sind) wir(?: (?:stehen ?geblieben|gerade|gewesen|zuletzt))*|woran (?:haben wir|habe ich|hab ich)(?: zuletzt)? (?:gearbeitet|gesessen)|woruber haben wir zuletzt (?:gesprochen|geredet)|was (?:war|ist) noch offen|(?:machen|mach) (?:wir )?(?:da )?weiter wo wir (?:aufgehort haben|waren|stehen ?geblieben sind)|was habe ich nicht fertig (?:gemacht|bekommen))$/,
  en: /^(?:(?:so|ok|okay|now|well) )*(?:where (?:were we|did we (?:leave off|stop|get to))|what were we (?:talking about|doing|working on|discussing)(?: last(?: time)?)?|(?:let's |lets |can we )?(?:pick up|continue|carry on|go on)(?: from)? where we (?:left off|stopped)|what (?:was|is|did i leave) unfinished|what was i (?:working on|doing))$/,
};
/** "Nerede kalmıştık"ın ardından */
const GO: Record<Lang, RegExp> = {
  tr: /^(?:(?:hadi|peki|tamam|o zaman|evet) )*(?:devam edelim|surdurelim|baslayalim|oradan devam(?: edelim)?)$/,
  de: /^(?:(?:ok|okay|gut|also|ja|dann) )*(?:machen wir (?:da )?weiter|lass uns (?:weitermachen|anfangen)|weiter geht's|fangen wir an)$/,
  en: /^(?:(?:ok|okay|yes|well|then) )*(?:let(?:'s| us) (?:continue|carry on|go on|start|get started)|carry on)$/,
};
const PAST = "(?:(?:eski |onceki |butun |tum )*(?:konusma\\w*|sohbet\\w*|mesaj\\w*|yazisma\\w*|konustuk\\w*)|(?:butun |tum )?(?:konusma |sohbet )?gecmisi?(?:m|mi|miz|mizi|ni)?)";
/** Silinecek olan bütün konuşmadır: "mesajı sil" başka bir uygulamadaki mesaj da olabilir. */
const OURS = "(?:(?:eski |onceki |butun |tum )*(?:konusma(?:lar\\w*|m[iu]z\\w*|yi)|sohbet(?:ler\\w*|imiz\\w*|i)|mesajlasma\\w*|mesajlar[iu]m[iu]z\\w*|yazisma\\w*|konustuk\\w*)|(?:butun |tum )?(?:konusma |sohbet )?gecmisi?(?:m|mi|miz|mizi|ni)?)";
const MODEL = "(?:yapay zekaya|yapay zeka'ya|claude'?a|claude'?ye|groq'?a|groq'?e|modele)";

/** Baştaki ve sondaki ekleri atar: "fizik sınavı hakkında" → "fizik sınavı" */
const bare = (s: string) => s.replace(/^(?:sana|bana|seninle|biz|ben|sen|en son|daha once|gecen|peki|acaba) /g, "").replace(/ (?:hakkinda|ile ilgili|konusunda|konusu|uzerine|icin)$/, "").replace(/^(?:sana|seninle|biz|ben) /, "").trim();

const COUNT: Record<string, number> = { bir: 1, iki: 2, uc: 3, dort: 4, alti: 6, ein: 1, eine: 1, einen: 1, zwei: 2, drei: 3, sechs: 6, a: 1, one: 1, two: 2, three: 3, six: 6 };
const unitDays = (u: string) => (/^(?:gun|tag|day)/.test(u) ? 1 : /^(?:hafta|woche|week)/.test(u) ? 7 : /^(?:ay|monat|month)/.test(u) ? 30 : 365);
/** "Konuşmaları 30 gün sakla", "behalte unsere Gespräche ein Jahr"; süresiz için 0 */
function daysIn(t: string, lang: Lang): number | null {
  const span = by(lang, "(\\d+|bir|iki|uc|dort|alti) (gun|hafta|ay|yil)", "(\\d+|eine?n?|zwei|drei|sechs) (tage?|wochen?|monate?|jahre?)", "(\\d+|a|one|two|three|six) (days?|weeks?|months?|years?)");
  const m = new RegExp(by(lang,
    `^${PAST} (?:(?:en (?:cok|fazla) )?${span}(?: boyunca)?|(hep|suresiz|sonsuza kadar|sinirsiz)) (?:sakla|tut)(?:yin|r misin)?$`,
    `^(?:speicher\\w*|behalte) (?:unsere |meine |die )?(?:gesprache|chats) (?:(?:hochstens |nur )?${span}(?: lang)?|(fur immer|unbegrenzt|dauerhaft))$`,
    `^(?:keep|save|store) (?:our |my |the )?(?:conversations|chats|history|chat history) (?:for )?(?:(?:up to |only )?${span}|(forever|for good|indefinitely))$`)).exec(t);
  if (!m) return null;
  return m[3] ? 0 : (COUNT[m[1]!] ?? Number(m[1])) * unitDays(m[2]!);
}

export function pastWish(text: string, lang: Lang, now: Date): PastWish | null {
  const t = fold(text).replace(/^(?:velmor|jarvis) | (?:velmor|jarvis|efendim|lutfen|bitte|please|acaba|sir)$/g, "").trim();
  if (LEFT[lang].test(t)) return { ask: "left" };
  if (GO[lang].test(t)) return { ask: "go" };
  // Az önceki söz ve "beni hatırlıyor musun" bu konuşmaya aittir (`follow.ts`, `chat.ts`).
  if (/^(?:az once|az evvel|demin|simdi|biraz once|vorhin|gerade eben|just now)\b(?!.*\b(?:sil|unut|losch\w*|vergiss|delete|erase|forget)\b)/.test(t) || /^(?:beni|bizi) (?:hala )?(?:hatirl|taniyor)/.test(t)) return null;
  const days = daysIn(t, lang);
  if (days !== null) return { ask: "days", days };
  const span = spanOf(t, lang, now) ?? undefined;
  const rest = span?.rest ?? t;
  let m: RegExpExecArray | null;
  if (lang === "tr") {
    if (new RegExp(`^${PAST} ${MODEL} (?:gonder|ver|goster|ilet)\\w*$|^${MODEL} ${PAST} (?:gonder|ver|goster|ilet)\\w*$`).test(t)) return { ask: "share", on: !/(?:gonderme|verme|gosterme|iletme)(?:yin)?$/.test(t) };
    if (new RegExp(`^${PAST} (?:kaydetme|saklama|tutma|hatirlama|kapat|kapa|durdur)(?:yin|r misin)?$`).test(t)) return { ask: "keep", on: false };
    if (new RegExp(`^${PAST} (?:kaydet|sakla|tut|hatirla|yeniden ac|kaydetmeye basla)$|^konusma gecmisini ac$`).test(t)) return { ask: "keep", on: true };
    if (/^(?:(?:gecmisteki|sohbetteki|benimle) )?(?:son|az onceki|demin ?ki) (?:soyledigim\w*|dedigim\w*|konusma\w*|mesaj\w*|soz\w*|yazdigim\w*)(?: seyi)? (?:sil|unut)$/.test(t)) return { ask: "erase", what: "last" };
    m = new RegExp(`^(?:(.+?) )?${OURS}(?: her seyi| seyleri)? (?:sil|unut|temizle)(?:er misin)?$|^(.+?) (?:soylediklerim\\w*|dediklerim\\w*|anlattiklarim\\w*)(?: her seyi)? (?:sil|unut|temizle)$`).exec(rest);
    if (m) {
      const topic = bare(m[1] ?? m[2] ?? "").replace(/^(?:(?:butun|tum|eski|onceki) ?)+/, "");
      return { ask: "erase", what: topic && keywords(topic, lang).length ? topic : span ?? "all" };
    }
    if (new RegExp(`^${PAST} (?:goster|ac|listele|oku|gorebilir miyim|gorelim|bak\\w*)$`).test(t)) return { ask: "show" };
    if ((m = /^(?:sana )?(.+?)(?:'?(?:y|n)?[dt]?[ae]n)? (?:bahset|bahis ?et|soz et)(?:mis|miş)? ?mi(?:y?d[iu]m|y?dik)$/.exec(rest)) || (m = /^(?:sana |seninle )?(.+?) (?:soyle|anlat|konus)(?:mis|mus) ?m[iu](?:y?d[iu][mk]|yuz|yduk)$/.exec(rest))) return { ask: "whether", topic: bare(m[1]!) };
    if ((m = /^en son ne zaman (.+?)(?: (?:sordum|konustuk|konusmustuk|dedim|soyledim|bahsettim|sormustum))$/.exec(t)) || (m = /^(.+?) en son ne zaman (?:sordum|konustuk|konusmustuk|soyledim|bahsettim|sormustum)$/.exec(t))) return { ask: "when", topic: bare(m[1]!) };
    if ((m = /^(?:(.+?) )?(?:ne(?:ler)?|neyi|nelerden|neden) (?:konus(?:mus)?tuk|konusuyorduk|bahsetmistik|bahsettik)$/.exec(rest))) return { ask: "talked", ...(span && { span }), topic: bare(m[1] ?? ""), whose: "both" };
    if ((m = /^(?:(.+?) )?(?:ne(?:ler)?|neyi) (?:demistim|dedim|soylemistim|soyledim|anlatmistim|anlattim|sormustum|sordum)$/.exec(rest)) && (span || m[1])) return { ask: "talked", ...(span && { span }), topic: bare(m[1] ?? ""), whose: "user" };
    if ((m = /^(?:(.+?) )?(?:bana )?(?:ne(?:ler)?|neyi) (?:demistin|dedin|soylemistin|soyledin|anlatmistin|onermistin)$/.exec(rest)) && (span || m[1])) return { ask: "talked", ...(span && { span }), topic: bare((m[1] ?? "").replace(/ ?bana$/, "")), whose: "velmor" };
    if ((m = /^(.+?)(?:'?[yn]?[iu])? hatirliyor ?mu(?:sun|yuz)?$/.exec(rest)) && !/^(?:beni|bunu|onu|sen|hala)$/.test(m[1]!)) return { ask: "whether", topic: bare(m[1]!) };
    return null;
  }
  if (lang === "de") {
    const talks = "(?:den |unseren |meinen )?(?:ganzen )?(?:gesprachs?verlauf|chat ?verlauf|verlauf|gesprache?|alten gesprache|unsere (?:alten )?gesprache)";
    if (new RegExp(`^(?:schick\\w*|sende|gib) ${talks} (?:nicht )?(?:an die ki|an claude|an groq|der ki)$`).test(t)) return { ask: "share", on: !/ nicht /.test(t) };
    if (new RegExp(`^(?:speicher\\w*|merk\\w* dir|behalte) ${talks} nicht(?: mehr)?$|^${talks} (?:nicht (?:mehr )?speichern|ausschalten|abschalten)$`).test(t)) return { ask: "keep", on: false };
    if (new RegExp(`^(?:speicher\\w*|merk\\w* dir|behalte) ${talks}(?: wieder)?$|^${talks} (?:speichern|einschalten)$`).test(t)) return { ask: "keep", on: true };
    if (/^(?:losch\w*|vergiss) (?:das letzte|meine letzte nachricht|meinen letzten satz|was ich (?:zuletzt|gerade) gesagt habe)$/.test(t)) return { ask: "erase", what: "last" };
    if ((m = /^(?:losch\w*|vergiss) alles(?: was (?:ich|wir))? (?:uber|zu|zum|zur|von) (.+?)(?: (?:gesagt|gesprochen|erzahlt) (?:habe|haben))?$/.exec(rest))) return { ask: "erase", what: m[1]! };
    if (new RegExp(`^(?:losch\\w*|vergiss) (?:alle )?${talks}(?: von)?$|^${talks} loschen$`).test(rest)) return { ask: "erase", what: span ?? "all" };
    if (new RegExp(`^(?:zeig\\w*(?: mir)?|offne) ${talks}$`).test(t)) return { ask: "show" };
    if ((m = /^hab(?:e|en)? (?:ich|wir) (?:dir |mit dir )?(?:schon (?:mal )?|mal )?(?:von|uber|etwas uber) (?:mein\w* |dem |der |die |das |den )?(.+?) (?:erzahlt|gesprochen|geredet|gesagt)$/.exec(rest)) || (m = /^erinnerst du dich (?:noch )?an (?:mein\w* |das |die |den )?(.+)$/.exec(rest))) return { ask: "whether", topic: m[1]! };
    if ((m = /^wann (?:habe ich|haben wir) (?:zuletzt|das letzte mal) (?:nach |uber |von )?(.+?) (?:gefragt|gesprochen|geredet|erzahlt)$/.exec(t))) return { ask: "when", topic: m[1]! };
    if ((m = /^(?:was|woruber|wovon) (?:haben wir|hatten wir|hab(?:e)? ich|hast du)(?: dir| mir)?(?: noch| zuletzt)?(?: (?:uber|zu|zum|zur|von) (?:mein\w* |dem |der |die |das |den )?(.+?))? (?:besprochen|gesprochen|geredet|gesagt|erzahlt|empfohlen)$/.exec(rest)) && (span || m[1])) return { ask: "talked", ...(span && { span }), topic: m[1] ?? "", whose: /hast du/.test(t) ? "velmor" : /ich\b/.test(t) ? "user" : "both" };
    return null;
  }
  const talks = "(?:the |our |my )?(?:whole |entire |old )?(?:chat |conversation )?(?:history|chats?|conversations?)";
  if (new RegExp(`^(?:do not |don't |dont )?(?:send|share|give) ${talks} (?:to|with) (?:the ai|claude|groq)$`).test(t)) return { ask: "share", on: !/^(?:do not|don't|dont)/.test(t) };
  if (new RegExp(`^(?:do not|don't|dont|stop) (?:save|saving|keep|keeping|remember|remembering|store|storing) ${talks}$|^turn off ${talks}$`).test(t)) return { ask: "keep", on: false };
  if (new RegExp(`^(?:save|keep|remember|store) ${talks}(?: again)?$|^turn on ${talks}$`).test(t)) return { ask: "keep", on: true };
  if (/^(?:delete|erase|forget) (?:the last (?:thing|message)|my last (?:message|sentence)|what i just said)(?: i said)?$/.test(t)) return { ask: "erase", what: "last" };
  if ((m = /^(?:delete|erase|forget) everything (?:(?:i|we) (?:said|told you|talked) )?about (?:my |the )?(.+)$/.exec(rest))) return { ask: "erase", what: m[1]! };
  if (new RegExp(`^(?:delete|erase|clear|forget) (?:all )?${talks}(?: from| of)?$|^(?:delete|erase|forget) (?:everything )?(?:we talked about|i said)$`).test(rest)) return { ask: "erase", what: span ?? "all" };
  if (new RegExp(`^(?:show|open|list|read)(?: me)? ${talks}$`).test(t)) return { ask: "show" };
  if ((m = /^(?:did|have) (?:i|we) (?:ever )?(?:tell you about|told you about|mention\w*|talk\w* about|say anything about) (?:my |the |a )?(.+)$/.exec(rest)) || (m = /^do you (?:still )?remember (?:my |the |our )?(.+)$/.exec(rest))) return { ask: "whether", topic: m[1]! };
  if ((m = /^when did (?:i|we) last (?:ask about|talk about|mention|ask you about) (?:my |the )?(.+)$/.exec(t))) return { ask: "when", topic: m[1]! };
  if ((m = /^what did (?:we|i|you) (?:talk about|discuss|say|tell you|tell me|ask|recommend)(?: (?:about |on )?(?:my |the )?(.+?))?$/.exec(rest)) && (span || m[1])) return { ask: "talked", ...(span && { span }), topic: (m[1] ?? "").replace(/^about /, ""), whose: / did you /.test(` ${t}`) ? "velmor" : / did i /.test(` ${t}`) ? "user" : "both" };
  return null;
}

// ---- Cevaplar ----

const quote = (x: Line, most = 150) => {
  const s = x.text.replace(/\s+/g, " ").trim().replace(/[.!]+$/, "");
  return `“${s.length > most ? `${s.slice(0, most).replace(/\s+\S*$/, "")}…` : s}”`;
};
const upper = (s: string, lang: Lang) => s.charAt(0).toLocaleUpperCase(LOCALE[lang]) + s.slice(1);
const LOCALE: Record<Lang, string> = { tr: "tr-TR", de: "de-DE", en: "en-GB" };

export interface PastTools {
  store: Store;
  lang: Lang;
  now: Date;
  talk?: Talk | undefined;
  confirm(question: string): Promise<boolean>;
  sir(s: string): string;
}

export async function tellPast(wish: PastWish, x: PastTools): Promise<string> {
  const { lang, now, sir, store } = x;
  const past = pastOf(store);
  const say = (tr: string, de: string, en: string) => by(lang, tr, de, en);
  const when = (at: number) => whenName(at, lang, now);
  const off = !past.on ? say(" Konuşma geçmişi şu an kapalı.", " Der Gesprächsverlauf ist gerade ausgeschaltet.", " The conversation history is currently off.") : "";

  switch (wish.ask) {
    case "keep":
      past.set({ on: wish.on });
      return wish.on
        ? `${sir(say("Bundan sonra konuştuklarımızı bu cihazda saklayacağım", "Ab jetzt speichere ich unsere Gespräche auf diesem Gerät", "From now on I will keep our conversations on this device"))}`
        : `${sir(say("Bundan sonra konuştuklarımızı saklamayacağım", "Ab jetzt speichere ich unsere Gespräche nicht mehr", "I will no longer keep our conversations"))}${past.lines.length ? say(" Eskiler duruyor; silmek için “konuşma geçmişini sil” deyin.", " Die alten sind noch da; zum Löschen sagen Sie „lösche den Gesprächsverlauf“.", " The old ones are still there; say “delete the conversation history” to remove them.") : ""}`;
    case "days": {
      if (!wish.days) {
        past.set({ days: 0, on: true });
        return sir(say("Konuşmalarımızı süresiz saklıyorum; istediğinizde silebilirsiniz", "Ich behalte unsere Gespräche unbegrenzt; löschen können Sie sie jederzeit", "I will keep our conversations without a limit; you can delete them whenever you like"));
      }
      const old = past.expiring(wish.days, now.getTime());
      if (old && !(await x.confirm(say(`${wish.days} günden eski ${old} söz şimdi silinsin mi? Bu geri alınamaz.`, `${old} Sätze sind älter als ${wish.days} Tage. Jetzt löschen? Das lässt sich nicht rückgängig machen.`, `${old} lines are older than ${wish.days} days. Delete them now? This cannot be undone.`)))) return sir(say("Saklama süresini değiştirmedim", "Ich habe die Dauer nicht geändert", "I did not change how long they are kept"));
      past.set({ days: wish.days, on: true });
      return sir(say(`Konuşmalarımızı ${wish.days} gün saklayacağım, sonra kendiliğinden silinecekler`, `Ich behalte unsere Gespräche ${wish.days} Tage, danach werden sie von selbst gelöscht`, `I will keep our conversations for ${wish.days} days, then they are deleted automatically`));
    }
    case "share":
      past.set({ share: wish.on });
      return wish.on
        ? sir(say("Bağlıysa yapay zekâya, sorunuzla ilgili eski sözleri de vereceğim; ilgisizleri göndermem", "Ist eine KI verbunden, bekommt sie künftig auch frühere Sätze, die zu Ihrer Frage passen; alles andere nicht", "If an AI is connected, it will also get earlier lines related to your question, and nothing else"))
        : sir(say("Eski konuşmaları yapay zekâya göndermeyeceğim; yalnızca bu cihazda kalırlar", "Alte Gespräche gehen nicht an die KI; sie bleiben auf diesem Gerät", "Old conversations will not be sent to the AI; they stay on this device"));
    case "erase":
      return erase(wish.what, x);
    case "show": {
      if (!past.lines.length) return sir(say("Saklanmış bir konuşma yok", "Es ist kein Gespräch gespeichert", "There is no saved conversation")) + off;
      if (past.open()) return sir(say("Konuşmalarımız burada; istediğinizi silebilirsiniz", "Hier sind unsere Gespräche; Sie können einzelne löschen", "Here are our conversations; you can delete any of them"));
      const list = topicsIn(past.lines, { from: 0, to: Infinity }, lang, 6, (s) => chatter(s, lang));
      return `${sir(say(`${past.lines.length} söz saklı. Son konular`, `${past.lines.length} Sätze sind gespeichert. Zuletzt`, `${past.lines.length} lines are saved. Most recent`)).replace(/\.$/, "")}: ${list.map((l) => quote(l, 70)).join(", ")}.`;
    }
    case "go":
      if (x.talk?.used.has(TOLD_LEFT)) {
        x.talk.used.delete(TOLD_LEFT);
        x.talk.offer = timer(lang);
        return `${sir(say("Başlayalım", "Fangen wir an", "Let us begin"))} ${say("En küçük parçadan gidelim; 25 dakika süre tutayım mı?", "Nehmen wir das kleinste Stück; soll ich 25 Minuten stoppen?", "Take the smallest piece first; shall I time 25 minutes?")}`;
      }
      return tellPast({ ask: "left" }, x);
    case "left": {
      const talked = past.lines.filter((l) => l.at < now.getTime() + 1000);
      const work = openWork(talked, lang, now);
      const last = lastTopic(talked, lang);
      if (!work && !last) return sir(say("Yarım kalan bir iş hatırlamıyorum", "Ich erinnere mich an nichts Offenes", "I do not recall anything unfinished")) + off;
      x.talk?.used.add(TOLD_LEFT);
      const parts: string[] = [];
      if (work) parts.push(sir(upper(say(`${when(work.at)} ${quote(work)} demiştiniz, bittiğini söylemediniz`, `${when(work.at)} sagten Sie ${quote(work)}, und dass es fertig ist, habe ich nicht gehört`, `${when(work.at)} you said ${quote(work)}, and I have not heard that it is finished`), lang)));
      if (last && last.said !== work) {
        const asked = isAsking(last.said.text, lang);
        const line = asked ? say(`${work ? "en son da" : `${when(last.said.at)} en son`} ${quote(last.said)} diye sormuştunuz`, `${work ? "zuletzt" : `${when(last.said.at)} zuletzt`} fragten Sie ${quote(last.said)}`, `${work ? "last of all" : `${when(last.said.at)}, last of all,`} you asked ${quote(last.said)}`)
          : say(`${work ? "en son da" : `${when(last.said.at)} en son`} ${quote(last.said)} demiştiniz`, `${work ? "zuletzt" : `${when(last.said.at)} zuletzt`} sagten Sie ${quote(last.said)}`, `${work ? "last of all" : `${when(last.said.at)}, last of all,`} you said ${quote(last.said)}`);
        parts.push(work ? `${upper(line, lang)}.` : sir(upper(line, lang)));
        // "Devam et" bu konuyu sürdürür; eski söz çalıştırılmaz, yalnızca konusu internette okunur.
        if (asked && last.reply && x.talk) x.talk.known = resumed(last.said.text, last.reply.text, lang);
      }
      parts.push(say("Nereden isterseniz oradan sürdürelim.", "Machen wir weiter, wo Sie möchten.", "Let us carry on wherever you like."));
      return parts.join(" ");
    }
    case "talked": {
      const { span, topic, whose } = wish;
      const pool = past.lines.filter((l) => l.at < now.getTime() + 1000 && (!span || (l.at >= span.from && l.at < span.to)));
      const nothing = () => sir(upper(say(`${span ? `${span.name} ` : ""}${topic ? `“${topic}” üzerine ` : ""}konuştuğumuzu hatırlamıyorum`, `${span ? `${span.name} haben wir` : "Wir haben"}${topic ? ` über „${topic}“` : ""} nicht gesprochen, soweit ich weiß`, `I do not recall us talking${topic ? ` about “${topic}”` : ""}${span ? ` ${span.name}` : ""}`), lang)) + off;
      if (!topic) {
        const list = topicsIn(pool, { from: 0, to: Infinity }, lang, 5, (s) => chatter(s, lang));
        return list.length ? `${sir(upper(say(`${span?.name ?? "son konuşmamızda"} şunları konuştuk`, `${span?.name ?? "zuletzt"} ging es um Folgendes`, `${span?.name ?? "last time"} we talked about the following`), lang)).replace(/\.$/, "")}: ${list.map((l) => quote(l, 90)).join(", ")}.` : nothing();
      }
      const found = search(pool, topic, lang, 0.6).filter((f) => !sameAsNow(f.line, now) && (whose === "both" || (f.line.who === "user") === (whose === "user")));
      const said = found.filter((f) => !isAsking(f.line.text, lang) || whose === "velmor").slice(0, 3);
      const list = (said.length ? said : found.slice(0, 2)).map((f) => f.line).sort((a, b) => a.at - b.at);
      if (!list.length) return nothing();
      return upper(list.map((l, i) => {
        const day = i && when(list[i - 1]!.at) === when(l.at) ? say("sonra da", "danach", "and then") : when(l.at);
        const line = told(l, day, lang);
        return i ? `${upper(line, lang)}.` : sir(line);
      }).join(" "), lang);
    }
    case "whether": {
      const found = search(past.lines, wish.topic, lang, 0.6).map((f) => f.line).filter((l) => l.who === "user" && !sameAsNow(l, now));
      const l = found.find((y) => !isAsking(y.text, lang)) ?? found[0];
      return l ? upper(sir(`${say("evet", "ja", "yes")}: ${told(l, when(l.at), lang)}`), lang) : sir(say(`Hayır, “${wish.topic}” hakkında bir söz bulamadım`, `Nein, dazu finde ich nichts: „${wish.topic}“`, `No, I find nothing about “${wish.topic}”`)) + off;
    }
    case "when": {
      const l = search(past.lines, wish.topic, lang, 0.6).map((f) => f.line).filter((y) => y.who === "user" && !sameAsNow(y, now)).sort((a, b) => b.at - a.at)[0];
      if (!l) return sir(say(`“${wish.topic}” hakkında konuştuğumuzu hatırlamıyorum`, `Über „${wish.topic}“ haben wir nicht gesprochen, soweit ich weiß`, `I do not recall us talking about “${wish.topic}”`)) + off;
      return upper(sir(`${when(l.at)}, ${say("saat", "um", "at")} ${new Date(l.at).toLocaleTimeString(LOCALE[lang], { hour: "2-digit", minute: "2-digit" })}: ${quote(l)}`), lang);
    }
  }
}

const TOLD_LEFT = "geçmiş:nerede kaldık";
const timer = (lang: Lang) => ({ kind: "do" as const, text: by(lang, "25 dakikalık sayaç kur", "stelle einen Timer auf 25 Minuten", "set a timer for 25 minutes") });
/** Selam, kişilik ve anahtar sözleri konuşulan bir konu değildir. */
const chatter = (text: string, lang: Lang): boolean => !!(momentOf(text, lang) || mannerWish(text, lang) || keyWish(text, lang));

const WORK: Record<Lang, Record<"left" | "busy", string[]>> = {
  tr: {
    left: ["Aklımda tutuyorum. Hangi kısmı kaldı?", "Kalanı küçük parçalara bölelim. 25 dakika süre tutayım mı?", "Aklımda; “nerede kalmıştık” derseniz hatırlatırım"],
    busy: ["Kolay gelsin. Nerede kaldığınızı aklımda tutuyorum", "Kolay gelsin. 25 dakika süre tutayım mı?", "Güzel iş. Takıldığınız yeri sorun, birlikte bakalım"],
  },
  de: {
    left: ["Ich merke es mir. Welcher Teil fehlt noch?", "Teilen wir den Rest in kleine Stücke. Soll ich 25 Minuten stoppen?", "Ich merke es mir; fragen Sie einfach „Wo waren wir stehen geblieben?“"],
    busy: ["Viel Erfolg. Ich merke mir, wo Sie gerade sind", "Viel Erfolg. Soll ich 25 Minuten stoppen?", "Schönes Vorhaben. Fragen Sie, wenn Sie irgendwo hängen"],
  },
  en: {
    left: ["I will keep it in mind. Which part is left?", "Let us split the rest into small pieces. Shall I time 25 minutes?", "I will keep it in mind; just ask “where did we leave off?”"],
    busy: ["Good luck with it. I will remember where you are", "Good luck with it. Shall I time 25 minutes?", "Fine work. Ask me whenever you get stuck"],
  },
};
/** "Sunumu bitiremedim", "fizik sınavına çalışıyorum": karşılık verir; saklanmıyorsa aklında tuttuğunu söylemez. */
export function noteWork(text: string, x: Pick<PastTools, "store" | "lang"> & { talk: Talk; random: () => number }): string | null {
  const { lang, talk, store } = x;
  const work = saysWork(text, lang);
  if (!work) return null;
  const keeps = pastOf(store).on && !unfit(text);
  const said = pick(WORK[lang][work].filter((s) => keeps || !/aklımda|merke|keep it in mind|remember/i.test(s)), talk, x.random);
  talk.offer = /25/.test(said) ? timer(lang) : undefined;
  talk.expects = lang === "tr" && !talk.offer && /\?$/.test(said) ? { kind: "tell" } : undefined;
  return address(said, store.state.settings.honorific);
}

/** Sorunun kendisi de kayda girebilir; az önce söylenen, eski söz sayılmaz. */
const sameAsNow = (l: Line, now: Date) => now.getTime() - l.at < 2000;

const told = (l: Line, day: string, lang: Lang): string => {
  const asked = l.who === "user" && isAsking(l.text, lang);
  if (l.who === "assistant") return by(lang, `${day} ${quote(l, 220)} demiştim`, `${day} sagte ich ${quote(l, 220)}`, `${day} I said ${quote(l, 220)}`);
  return asked ? by(lang, `${day} ${quote(l)} diye sormuştunuz`, `${day} fragten Sie ${quote(l)}`, `${day} you asked ${quote(l)}`) : by(lang, `${day} ${quote(l)} demiştiniz`, `${day} sagten Sie ${quote(l)}`, `${day} you said ${quote(l)}`);
};

let resumed: (question: string, reply: string, lang: Lang) => Known | undefined = () => undefined;
/** `know.ts` geçmişe, geçmiş de ona bakmasın diye dışarıdan verilir. */
export const resumeWith = (fn: typeof resumed): void => void (resumed = fn);

async function erase(what: "all" | "last" | Span | string, x: PastTools): Promise<string> {
  const { lang, now, sir, store } = x;
  const past = pastOf(store);
  const say = (tr: string, de: string, en: string) => by(lang, tr, de, en);
  const none = () => sir(say("Silinecek bir konuşma bulamadım", "Ich finde kein Gespräch zum Löschen", "I find no conversation to delete"));
  const kept = () => sir(say("Silmedim", "Ich habe nichts gelöscht", "I did not delete anything"));
  const ask = (n: number, which: string) => x.confirm(say(`${which} ${n} söz silinsin mi? Bu geri alınamaz.`, `${which}: ${n} Sätze löschen? Das lässt sich nicht rückgängig machen.`, `${which}: delete ${n} lines? This cannot be undone.`));
  if (what === "all") {
    const n = Math.max(past.lines.length, store.state.log.length);
    if (!n) return none();
    if (!(await ask(n, say("Konuşma geçmişimizdeki", "Unser ganzer Gesprächsverlauf", "Our whole conversation history")))) return kept();
    past.drop(() => true);
    return sir(say("Bütün konuşma geçmişini sildim; hafızamdaki notlar duruyor", "Der ganze Gesprächsverlauf ist gelöscht; meine Notizen über Sie bleiben", "The whole conversation history is deleted; my notes about you remain"));
  }
  if (what === "last") {
    const last = past.lines.filter((l) => l.who === "user" && !sameAsNow(l, now)).at(-1);
    if (!last) return none();
    const i = past.lines.indexOf(last);
    const reply = past.lines[i + 1]?.who === "assistant" ? past.lines[i + 1] : undefined;
    past.drop((l) => (l.at === last.at && l.text === last.text) || (!!reply && l.at === reply.at && l.text === reply.text));
    return sir(say(`Sildim: ${quote(last)}`, `Gelöscht: ${quote(last)}`, `Deleted: ${quote(last)}`));
  }
  const hit = typeof what === "string" ? new Set(withReplies(past.lines, search(past.lines, what, lang, 0.99).map((f) => f.line))) : new Set(past.lines.filter((l) => l.at >= what.from && l.at < what.to));
  if (!hit.size) return none();
  const key = (l: Line) => `${l.at} ${l.who}`;
  const keys = new Set([...hit].map(key));
  if (!(await ask(hit.size, typeof what === "string" ? say(`“${what}” geçen`, `Alles mit „${what}“`, `Everything with “${what}”`) : say(`${upper(what.name, lang)} konuştuğumuz`, `Gespräch ${what.name}`, `Our talk ${what.name}`)))) return kept();
  const n = past.drop((l) => keys.has(key(l)));
  return sir(say(`${n} sözü sildim`, `${n} Sätze gelöscht`, `Deleted ${n} lines`));
}

/** Kullanıcının sözü silinince cevabı da gider. */
export const withReplies = (all: readonly Line[], some: readonly Line[]): Line[] =>
  some.flatMap((l) => {
    const next = l.who === "user" ? all[all.indexOf(l) + 1] : undefined;
    return next?.who === "assistant" && next.at - l.at < 5 * 60_000 ? [l, next] : [l];
  });

/** "Hangi filmi izleyecektim", "projeyi neyle yazıyordum", "what was I going to buy": eskiden söylediğini soruyor. */
export const asksOwnPast = (text: string, lang: Lang): boolean =>
  isAsking(text, lang) && by(lang, /\b\w+(?:[ae]c[ae]kt[iu]m|m[iu]st[iu]m|[iu]yordum|m[ae]l[iu]yd[iu]m)\b/, /\b(?:wollte ich|hatte ich|habe ich dir|was war mein\w*)\b/, /\b(?:was i (?:going to|supposed to|\w+ing)|did i (?:say|tell|want|plan))\b/).test(fold(text));

/** Kullanıcının kendi işiyle ilgili, notlarda cevabı olmayan soru: eskiden söylediği bulunursa alıntılanır. */
export function fromPast(text: string, x: Pick<PastTools, "store" | "lang" | "now" | "sir">): string | null {
  if (!isAsking(text, x.lang)) return null;
  const l = toldBefore(pastOf(x.store).lines.filter((y) => !sameAsNow(y, x.now)), text, x.lang);
  return l ? upper(x.sir(told(l, whenName(l.at, x.lang, x.now), x.lang)), x.lang) : null;
}

export { lastTalk };
