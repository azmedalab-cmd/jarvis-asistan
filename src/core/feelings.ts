import { address, pick } from "./chat";
import type { SocialContext } from "./persona";
import { fold } from "./text";
import type { Lang } from "./types";

/**
 * Almanca ve İngilizcede duygular, dertleşme ve fıkra; Türkçesi `chat.ts` ve `talk.ts` içindedir.
 * Ağır sıkıntı ve ölüm haberinde şaka, öneri ve kişilik olmaz.
 */
type Other = Exclude<Lang, "tr">;

const DESPAIR: Record<Other, RegExp> = {
  de: /\b(?:ich (?:will|mochte|mag|kann) (?:einfach )?(?:nicht mehr (?:leben|weiterleben)|sterben|tot sein)|ich (?:bringe|bring) mich um|mich (?:selbst )?(?:umbringen|toten|verletzen|ritzen)|mir (?:selbst )?(?:etwas|was) antun|selbstmord\w*|suizid\w*|mein leben beenden|nicht mehr leben (?:will|mochte)|ritze mich)\b/,
  en: /\b(?:i (?:want|wanna|would like) to (?:die|be dead|disappear forever)|(?:want to |going to |gonna )?(?:kill|hurt|cut|harm) myself|(?:do not|don't|dont) want to (?:live|be alive)(?: any ?more)?|end my life|suicid\w*|better off dead)\b/,
};
/** Kelimenin anlamını, bir filmi ya da haberi soruyor */
const ABOUT_IT = /\b(?:was (?:ist|bedeutet)|what (?:is|does)|film\w*|movie|serie\w*|buch|book|song|lied|squad|spiel|game|news|nachricht\w*)\b/;
const HELP: Record<Other, string> = {
  de: "Gut, dass Sie es sagen. Das klingt nach einer sehr schweren Zeit, und Sie müssen da nicht allein durch. Bitte rufen Sie jetzt jemanden an, dem Sie vertrauen, zum Beispiel jemanden aus der Familie, und bitten Sie darum, bei Ihnen zu bleiben. In Deutschland ist die TelefonSeelsorge kostenlos und rund um die Uhr da: 0800 111 0 111. Wenn Sie sich etwas antun könnten, rufen Sie sofort die 112 an.",
  en: "I am glad you told me. This sounds like a very hard time, and you do not have to carry it alone. Please call someone you trust right now, a family member or another adult, and ask them to stay with you. If you feel you might hurt yourself, call your emergency number at once; in Europe it is 112.",
};
/** Kendine zarar verme sözü, üç dilde de kişilikten ve öneriden önce gelir. */
export function despair(text: string, lang: Lang): string | null {
  const t = fold(text);
  return lang !== "tr" && DESPAIR[lang].test(t) && !ABOUT_IT.test(t) ? HELP[lang] : null;
}

const KIN: Record<Other, string> = {
  de: "(?:opa|oma|grossvater|grossmutter|vater|mutter|papa|mama|bruder|schwester|onkel|tante|freund|freundin|hund|katze|kater|hamster|\\w*tier)",
  en: "(?:grandpa|grandma|grandfather|grandmother|father|mother|dad|mom|mum|brother|sister|uncle|aunt|friend|best friend|dog|cat|hamster|pet)",
};
const FEELINGS: Record<Other, [RegExp, string[]][]> = {
  de: [
    [new RegExp(`\\bmein\\w* (?:\\w+ )?${KIN.de} (?:ist (?:\\w+ )?(?:gestorben|tot|verstorben)|lebt nicht mehr)$`), ["Mein herzliches Beileid. Das tut mir sehr leid; wenn Sie erzählen möchten, höre ich zu"]],
    [/^(?:mir geht(?: es|'s|s)? (?:heute )?(?:nicht (?:so )?gut|schlecht|mies)|ich bin (?:heute )?(?:so |sehr |total )?(?:traurig|unglucklich|niedergeschlagen|deprimiert)|ich fuhle mich (?:nicht gut|schlecht|traurig|allein|einsam))$/, ["Das tut mir leid. Möchten Sie erzählen, was los ist? Ich höre zu", "Es tut mir leid, dass es Ihnen so geht. Reden hilft oft, mit mir oder mit jemandem, dem Sie vertrauen", "Das klingt nach einem schweren Tag. Was ist passiert?"]],
    [/^(?:ich bin (?:so |total |echt )?(?:wutend|sauer|genervt|gestresst)|ich habe (?:so |viel |total )?stress)$/, ["Verständlich. Was hat Sie so geärgert?", "Dann erst einmal durchatmen. Worum geht es?", "Das klingt anstrengend. Was liegt Ihnen am meisten im Magen?"]],
    [/^(?:ich habe (?:so |grosse |total )?angst|ich bin (?:so |total )?(?:nervos|aufgeregt))(?: vor .+| wegen .+)?$/, ["Das ist normal, wenn einem etwas wichtig ist. Wovor genau?", "Atmen Sie einmal langsam aus. Was macht Ihnen am meisten Sorgen?"]],
    [/^(?:ich bin (?:heute )?(?:so |sehr |total )?(?:glucklich|frohlich|gut drauf)|mir geht(?: es|'s|s)? (?:sehr |richtig )?(?:gut|super|prima)|gut|sehr gut|alles gut)(?: danke)?$/, ["Das freut mich", "Schön zu hören. Dann nutzen wir den Schwung", "Wunderbar. So darf es bleiben"]],
    [/^ich (?:liebe|mag) dich$/, ["Das ehrt mich. Ich bin gern für Sie da", "Danke, das wärmt mir die Schaltkreise"]],
    [/^(?:tut mir leid|entschuldigung|sorry|verzeihung)$/, ["Schon vergessen", "Kein Problem"]],
  ],
  en: [
    [new RegExp(`\\bmy (?:\\w+ )?${KIN.en} (?:(?:just |has )?(?:died|passed away)|is dead)(?: \\w+)?$`), ["I am so sorry for your loss. If you would like to talk about it, I am listening"]],
    [/^i(?:'m| am| feel)(?: feeling)? (?:so |very |really )?(?:sad|unhappy|down|depressed|lonely|bad|not (?:good|well|okay|ok))(?: today)?$/, ["I am sorry to hear that. Would you like to tell me what happened? I am listening", "I am sorry you feel that way. Talking often helps, with me or with someone you trust", "That sounds like a hard day. What is going on?"]],
    [/^i(?:'m| am) (?:so |very |really )?(?:angry|mad|annoyed|stressed|stressed out)(?: today)?$/, ["Understandable. What set it off?", "Let us take a breath first. What is it about?", "That sounds exhausting. What is weighing on you most?"]],
    [/^i(?:'m| am) (?:so |very |really )?(?:scared|afraid|nervous|anxious|worried)(?: of .+| about .+)?$/, ["That is normal when something matters to you. What exactly worries you?", "Breathe out slowly once. What is the scariest part?"]],
    [/^(?:i(?:'m| am| feel) (?:so |very |really )?(?:happy|great|good|fine|well)|(?:very )?good|fine|not bad)(?: today)?(?: thanks| thank you)?$/, ["I am glad", "Good to hear. Let us make use of the momentum", "Wonderful. Long may it last"]],
    [/^i (?:love|like) you$/, ["I am honoured. I like being here for you", "Thank you, that warms my circuits"]],
    [/^(?:sorry|i(?:'m| am) sorry|my bad)$/, ["Already forgotten", "No harm done"]],
  ],
};

const JOKES: Record<Other, string[]> = {
  de: [
    "Was ist orange und geht über die Berge? Eine Wanderine",
    "Treffen sich zwei Magnete. Sagt der eine: Was soll ich heute nur anziehen?",
    "Was macht ein Pirat am Computer? Er drückt die Enter-Taste",
    "Wie nennt man einen Bumerang, der nicht zurückkommt? Stock",
    "Sagt die Null zur Acht: Schicker Gürtel",
    "Was sagt ein großer Stift zum kleinen Stift? Wachs mal, Stift",
  ],
  en: [
    "Why did the scarecrow get a promotion? He was outstanding in his field",
    "I would tell you a joke about an elevator, but it works on so many levels",
    "What do you call a boomerang that does not come back? A stick",
    "Zero says to eight: nice belt",
    "Why do bees have sticky hair? They use honeycombs",
    "Parallel lines have so much in common. It is a shame they will never meet",
  ],
};
const WANTS_JOKE: Record<Other, RegExp> = {
  de: /^(?:(?:erzahl\w*|sag)(?: mir)?(?: bitte)?(?: mal)? (?:einen|noch einen|was) (?:witz|lustiges)|(?:noch )?(?:ein(?:en)? )?witz|bring mich zum lachen)(?: bitte)?$/,
  en: /^(?:(?:tell|give) me (?:a|another|one more) (?:joke|funny one)|(?:a |another )?joke|make me laugh|say something funny)(?: please)?$/,
};

const ANOTHER = /^(?:noch (?:einen|einer|mal)|(?:und )?noch ein(?:en)? witz|another(?: one)?|one more|again|more)(?: bitte| please)?$/;

/** Duyguya karşılık ya da fıkra; başka söz için `null` */
export function feeling(text: string, c: SocialContext): string | null {
  const { lang, honorific } = c.store.state.settings;
  if (lang === "tr") return null;
  const t = fold(text).replace(/ (?:velmor|jarvis|sir)$/, "").replace(/^(?:velmor|jarvis|ach|oh|well|also) /, "");
  const again = c.talk.topic === "joke" && ANOTHER.test(t);
  c.talk.topic = undefined;
  if (again || WANTS_JOKE[lang].test(t)) {
    c.talk.topic = "joke";
    return `${pick(JOKES[lang], c.talk, c.random)}.`;
  }
  const list = FEELINGS[lang].find(([re]) => re.test(t))?.[1];
  return list ? address(pick(list, c.talk, c.random), honorific) : null;
}
