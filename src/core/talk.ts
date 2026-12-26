import { toYou } from "./about";
import { findApp, isBrowser } from "./apps";
import { askRiddle, chat, pick, serious, tellFact, type Expect } from "./chat";
import { keyOf } from "./facts";
import type { Known } from "./know";
import { fold } from "./text";
import type { Routine, Step } from "./types";

/**
 * Claude ve sohbet modeli olmadan da cevaplanan sohbet: öneriler, mod fikirleri, küçük konuşmalar.
 * Öneriler herkesin izleyip oynayabileceği şeylerdir.
 */

/** Son önerinin devamı: "evet" ya da "başka" denince ne olacağı. */
export interface Talk {
  offer?: { kind: "mode"; name: string; steps: Step[] } | { kind: "search"; query: string } | /** "evet" denince söylenmiş gibi yapılır */ { kind: "do"; text: string } | { kind: "command"; text: string; /** Yanlış duyulan söz; "evet" denince öğrenilir */ heard?: string };
  topic?: Topic | "mode" | "joke" | "riddle" | "fact";
  /** Son önerilen filmin, oyunun adı: "konusu ne", "fragmanını aç" */
  shown?: string;
  /** Velmor'un sorduğu soru; sıradaki söz onun cevabı olabilir. */
  expects?: Expect;
  /** Yarım sorunun önceki sorularla tamamlanmış hâli; cevap bulunamazsa internette bu aranır. */
  asked?: string;
  /** Süresi söylenmeden sayaç istendi: sıradaki söz süredir. */
  wantsTime?: boolean;
  /** Zamanı söylenmeden hatırlatma istendi: neyin hatırlatılacağı */
  remind?: string;
  /** Son bilgi cevabı: "daha fazla anlat", "özetle" */
  known?: Known;
  /** Son soru için internette Vikipedi ve Vikiveri'ye bakıldı mı? */
  looked?: boolean;
  /** Bu oturumda söylenenler tekrar edilmesin. */
  used: Set<string>;
}
export const newTalk = (): Talk => ({ used: new Set() });

type Topic = "film" | "game" | "music" | "book" | "food" | "activity";

const IDEAS: Record<Topic, string[]> = {
  film: [
    "Örümcek-Adam: Örümcek Evreninde. Çizimleri bir çizgi romanın içindeymişsiniz gibi hissettirir",
    "Ejderhanı Nasıl Eğitirsin. Macera, mizah ve çok güzel bir dostluk hikâyesi",
    "Geleceğe Dönüş. Zaman yolculuğu, hızlı bir araba ve bolca kahkaha",
    "Demir Adam. Tarafsız olamam, oradaki asistanı pek beğenirim",
    "Yıldızlararası. Uzun ama uzay seviyorsanız unutamazsınız",
    "Ters Yüz. Duyguların kafamızın içindeki hâlini anlatır, hem komik hem dokunaklı",
    "WALL-E. Az konuşan ama çok şey anlatan bir robot",
    "Harry Potter ve Felsefe Taşı. Kış akşamlarına çok yakışır",
    "Hababam Sınıfı. Türk sinemasının en neşeli klasiklerinden",
    "Paddington. Kibar bir ayı ve sıcacık bir macera",
    "Kayıp Balık Nemo. Denizin altında kısa bir tatil gibi",
    "Karate Kid. Çalışmanın ve sabrın karşılığını gösterir",
    "Coraline. Hafif ürpertici ama çok yaratıcı bir animasyon",
  ],
  game: [
    "Minecraft'ta hayalinizdeki üssü kurabilirsiniz; küçük başlayın, sonra büyütün",
    "Rocket League. Beş dakikalık maçlar, araya sıkıştırmak kolay",
    "Bir bulmaca oyunu. On dakika satranç da zihni güzel açar",
    "Roblox'ta arkadaşlarınızla yeni bir dünya deneyebilirsiniz",
    "Geometry Dash. Ritmi yakalayınca bırakması zor",
    "Portal. Zekâ isteyen, esprili bir bulmaca oyunu",
  ],
  music: [
    "Çalışacaksanız lofi, hareketlenecekseniz elektronik müzik öneririm",
    "Hans Zimmer'in film müzikleri. Sıradan bir işi bile göreve çevirir",
    "Barış Manço'dan “Gülpembe”. Eskimeyen bir klasik",
    "Biraz AC/DC. Tony Stark'ın atölyesinde hep işe yarardı",
    "Sakinleşmek için yağmur sesi ya da piyano",
  ],
  book: [
    "Küçük Prens. Kısa ama her yaşta başka bir şey anlatır",
    "Harry Potter ve Felsefe Taşı. Elinizden bırakmak zor",
    "Sherlock Holmes hikâyeleri. Tek oturuşta bir gizem çözersiniz",
    "Otostopçunun Galaksi Rehberi. Uzay ve kuru mizah, tam bana göre",
    "Denizler Altında Yirmi Bin Fersah. Kaptan Nemo ile uzun bir yolculuk",
  ],
  food: [
    "Menemen. On dakikada hazır, yanında taze ekmek yeter",
    "Fırında peynirli makarna. Akşama çok yakışır",
    "Tost ve sıcak çorba. Basit ama hiç üzmez",
    "Mercimek çorbası. Limonu unutmayın",
    "Yoğurtlu meyve kâsesi. Hafif ve hızlı",
  ],
  activity: [
    "On dakika temiz havaya çıkın, dönünce size kısa bir film seçeyim",
    "Yeni bir mod tasarlayalım. “Bana mod fikri ver” demeniz yeterli",
    "Bir arkadaşınıza yazın; uzun zamandır konuşmadığınız biri olsun",
    "Yarım saat bir şey çizin ya da müzik yapın. Kötü olması serbest",
    "Odanın bir köşesini on beş dakikada toplayın, süreyi ben tutarım",
  ],
};

const JOKES = [
  "Bilgisayar neden doktora gitmiş? Virüs kapmış",
  "Klavye neden hiç uyumaz? Çünkü iki tane “Shift”i var",
  "Matematik kitabı neden üzgünmüş? Çok fazla problemi varmış",
  "Robot neden tatile çıkmış? Pillerini şarj etmek için",
  "Wi-Fi ile modem neden ayrılmış? Aralarında bağlantı kalmamış",
];

const LEAD: Record<Topic, string> = {
  film: "Şunu izleyebilirsiniz",
  game: "Şunu deneyebilirsiniz",
  music: "Şunu dinleyebilirsiniz",
  book: "Şunu okuyabilirsiniz",
  food: "Şunu öneririm",
  activity: "Bir fikrim var",
};

const ASKS = /\b(oner\w*|tavsiye\w*|fikir\w*|fikr\w*|ne|hangi|bir sey|bir seyler)\b/;
const TOPICS: [RegExp, Topic][] = [
  [/\b(izle\w*|film\w*|dizi\w*|sinema\w*)\b/, "film"],
  [/\b(oyna\w*|oyun\w*)\b/, "game"],
  [/\b(dinle\w*|muzik\w*|muzig\w*|sarki\w*)\b/, "music"],
  [/\b(oku(sam|yayim|yabilir\w*|mami|malı|mali\w*)|kitap\w*|kitab\w*|roman\w*)\b/, "book"],
  [/\b(yemek\w*|yiyecek\w*|yesem|yiyeyim|pisir\w*|atistir\w*)\b/, "food"],
  [/\b(ne yapsam|ne yapsak|ne yapalim|ne yapayim|ne yapabilirim|canim (cok )?sikil\w*|sikildim|sikiliyorum|cok sikici)\b/, "activity"],
];

/** Tür söylenince öneriler buna göre süzülür: "komedi olsun", "uzay filmi öner" */
const KINDS: Partial<Record<Topic, [RegExp, RegExp][]>> = {
  film: [
    [/\b(korku|korkunc|korkutucu|gerilim|urpertici)\w*\b/, /^Coraline/],
    [/\b(komedi|komik|eglenceli|neseli|gulmeli)\w*\b/, /^(Hababam|Paddington|Geleceğe)/],
    [/\b(uzay|bilim ?kurgu|robot)\w*\b/, /^(Yıldızlararası|WALL-E|Geleceğe|Demir)/],
    [/\b(animasyon|cizgi)\w*\b/, /^(Örümcek|Ejderhanı|Ters|WALL-E|Kayıp)/],
    [/\b(aksiyon|super kahraman|heyecanli)\w*\b/, /^(Demir|Örümcek|Karate)/],
    [/\b(macera|fantastik|buyu)\w*\b/, /^(Harry|Ejderhanı|Geleceğe|Paddington)/],
    [/\b(duygusal|dram|huzunlu|aglat\w*)\w*\b/, /^(Ters|WALL-E|Yıldızlararası|Karate)/],
    [/\b(yerli|turk)\b/, /^Hababam/],
  ],
  game: [
    [/\b(araba|yaris|futbol|mac)\w*\b/, /^Rocket/],
    [/\b(zeka|bulmaca|zihin)\w*\b/, /^(Portal|Bir bulmaca)/],
    [/\b(insa|yapi|kurma|hayatta kalma)\w*\b/, /^Minecraft/],
  ],
  music: [
    [/\b(sakin|huzurlu|yavas|rahatlat\w*|uyku)\w*\b/, /^(Sakin|Hans)/],
    [/\b(hareketli|enerjik|rock|spor)\w*\b/, /^(Biraz AC|Çalışacak)/],
    [/\b(turkce|yerli|turk)\b/, /^Barış/],
  ],
};
/** Kullanıcının hafızadaki sevdiği şey: önce o önerilir. */
const FAVORITE: Partial<Record<Topic, [key: RegExp, say: (note: string) => string]>> = {
  food: [/^en sevdigim:(yemek|tatli)$/, (n) => `${n}. Bugün ona ne dersiniz?`],
};

// ---- Mod fikirleri ----

interface ModeIdea {
  name: string;
  about: string;
  steps(has: (name: string) => string | undefined): Step[];
}

const app = (name: string | undefined): Step[] => (name ? [{ action: "open_app", value: name }] : []);
const search = (q: string): Step => ({ action: "open_url", value: `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}` });

const MODES: ModeIdea[] = [
  {
    name: "Oyun modu",
    about: "bilgisayarı hızlandırır, sesi 60 yapar ve oyun uygulamalarınızı açar",
    steps: (has) => [
      { action: "say", value: "Oyun modu etkinleştirildi. İyi oyunlar, efendim." },
      { action: "power_plan", value: "yüksek performans" },
      { action: "volume", value: "60" },
      ...app(has("Discord")),
      ...app(has("Steam") ?? has("Epic Games Launcher") ?? has("Minecraft Launcher") ?? has("Roblox Player") ?? has("Roblox")),
    ],
  },
  {
    name: "Ders modu",
    about: "Discord'u kapatır, sesi 15 yapar ve sakin müzik açar",
    steps: (has) => [
      { action: "say", value: "Ders modu hazır. İyi çalışmalar, efendim." },
      ...(has("Discord") ? [{ action: "close_app" as const, value: "Discord" }] : []),
      { action: "volume", value: "15" },
      search("lofi ders müziği"),
    ],
  },
  {
    name: "Film modu",
    about: "sesi 70 yapar ve Netflix'i açar",
    steps: () => [
      { action: "say", value: "Film modu hazır. İyi seyirler, efendim." },
      { action: "volume", value: "70" },
      { action: "open_url", value: "https://www.netflix.com" },
    ],
  },
  {
    name: "Stüdyo modu",
    about: "müzik programınızı açar ve bilgisayarı hızlandırır",
    steps: (has) => {
      const daw = has("FL Studio") ?? has("Ableton Live") ?? has("Audacity");
      return daw ? [{ action: "say", value: "Stüdyo hazır, efendim." }, { action: "power_plan", value: "yüksek performans" }, ...app(daw)] : [];
    },
  },
  {
    name: "Uyku modu",
    about: "sesi 10'a indirir ve yağmur sesi açar",
    steps: () => [
      { action: "say", value: "İyi geceler, efendim." },
      { action: "volume", value: "10" },
      { action: "power_plan", value: "tasarruf" },
      search("yağmur sesi"),
    ],
  },
  {
    name: "Sabah modu",
    about: "günaydın der, sesi 30 yapar ve günün haberlerini açar",
    steps: () => [
      { action: "say", value: "Günaydın, efendim. Yeni bir gün sizi bekliyor." },
      { action: "volume", value: "30" },
      { action: "open_url", value: "https://www.trthaber.com" },
    ],
  },
  {
    name: "Sohbet modu",
    about: "Discord ile WhatsApp'ı açar ve sesi 50 yapar",
    steps: (has) => {
      const chats = [...app(has("Discord")), ...app(has("WhatsApp"))];
      return chats.length ? [{ action: "say", value: "Arkadaşlarınız bekliyor, efendim." }, { action: "volume", value: "50" }, ...chats] : [];
    },
  },
  {
    name: "Mola modu",
    about: "müziği duraklatır ve sizi biraz dinlendirir",
    steps: () => [
      { action: "say", value: "Mola zamanı, efendim. Biraz su için ve gözlerinizi dinlendirin." },
      { action: "volume", value: "20" },
      search("doğa sesleri"),
    ],
  },
];

function modeIdea(talk: Talk, apps: string[], routines: Routine[], honorific: string, random: () => number): string {
  const list = apps.map((name) => ({ name }));
  const has = (name: string) => {
    const found = findApp(name, list)?.name;
    return found && !isBrowser(found) ? found : undefined;
  };
  const free = MODES.filter((m) => !routines.some((r) => fold(r.name) === fold(m.name)) && m.steps(has).length > 1);
  if (!free.length) return `Bütün fikirlerimi zaten kullanmışsınız${honorific ? `, ${honorific}` : ""}. Kendi modunuzu şöyle kurabilirsiniz: “Yarış modu oluştur, Steam'i aç, sesi 60 yap”.`;
  const name = pick(free.map((m) => m.name), talk, random);
  const idea = free.find((m) => m.name === name)!;
  talk.topic = "mode";
  talk.offer = { kind: "mode", name, steps: idea.steps(has).map((s) => (honorific && s.action === "say" ? { ...s, value: s.value.replace("efendim", honorific) } : s)) };
  return `${name} güzel olur: ${idea.about}. Ekleyeyim mi?`;
}

/** Modda söylenecek söz: "Oyun modunda Velmor bana ne söylesin?" */
const LINES: [RegExp, string[]][] = [
  [/oyun/, ["Oyun modu etkinleştirildi. İyi oyunlar, efendim.", "Tüm sistemler hazır, efendim. Bol şans.", "Oyun modu devrede. Rakipleriniz için üzgünüm, efendim."]],
  [/ders|calis|okul|odev/, ["Ders modu hazır. İyi çalışmalar, efendim.", "Dikkat dağıtan her şeyi susturdum, efendim. Başlayabilirsiniz."]],
  [/film|dizi|sinema/, ["Film modu hazır. İyi seyirler, efendim.", "Işıkları siz kısın, gerisi bende, efendim."]],
  [/uyku|gece/, ["İyi geceler, efendim. Ben buradayım.", "Sistemler dinlenmeye geçiyor. İyi uykular, efendim."]],
  [/muzik|studyo/, ["Müzik hazır, efendim.", "Stüdyo sizi bekliyor, efendim."]],
  [/sabah/, ["Günaydın, efendim. Yeni bir gün sizi bekliyor."]],
  [/./, ["Mod hazır, efendim.", "Emriniz üzerine her şey hazır, efendim."]],
];

/** Hazır kısa metinler */
const TEXTS: [RegExp, string[]][] = [
  [/\bdogum gunu\w*\b/, [
    "Doğum günün kutlu olsun! Yeni yaşın sana sağlık, bol kahkaha ve güzel sürprizler getirsin. İyi ki varsın.",
    "İyi ki doğdun! Umarım bu yıl istediğin her şey tek tek gerçek olur. Seninle arkadaş olduğum için çok şanslıyım.",
  ]],
  [/\b(yilbasi|yeni yil)\w*\b/, ["Yeni yılın kutlu olsun! Sağlık, huzur ve bol neşe dolu bir yıl diliyorum."]],
  [/\bozur\w*\b/, ["Seni üzdüğüm için özür dilerim. Söylediklerimi düşündüm ve haksız olduğumu anladım. Konuşmak istersen buradayım."]],
  [/\btesekkur\w*\b/, ["Yardımın için çok teşekkür ederim. Zaman ayırman benim için gerçekten değerliydi."]],
  [/\bmasal\w*\b|\b(hikaye|oyku)\w*\b/, [
    "Bir varmış bir yokmuş, geceden korkan küçük bir deniz feneri varmış. Bir akşam fırtınada yolunu kaybeden bir kayık görmüş ve bütün cesaretiyle ışığını yakmış. Kayık kıyıya ulaşınca kaptan ona el sallamış. O günden sonra fener karanlıktan hiç korkmamış, çünkü ışığın kendisi olduğunu öğrenmiş.",
    "Bir varmış bir yokmuş, hep acele eden bir tavşan ile hep soru soran bir kirpi varmış. Tavşan ormanın sonunu bulmak için koşmuş, kirpi ise her ağaca adını sormuş. Akşam olunca tavşan kaybolmuş; kirpi ağaçlara sora sora onu bulup eve getirmiş. Tavşan o gün, yavaş gidenin de çok yol bildiğini anlamış.",
  ]],
  [/\bsiir\w*\b/, [
    "Gece iner sessizce şehrin üstüne, bir ışık kalır pencerende. Yorulsan da bugünün yükünde, yarın yeniden başlar gülüşünle.",
    "Rüzgâr bir şarkı taşır uzaktan, yapraklar dinler, dallar dinler. Küçük bir umut doğar topraktan, en uzun kış bile bir gün biter.",
  ]],
];

export const YES = /^(evet|olur|tamam|ekle|kaydet|kur|ara|aynen|tabii?|lutfen|hadi|isterim|yap|olsun|ok|okey|okay)( (evet|ekle|kaydet|lutfen|olur|olsun|ara|yap|kur|onu|bunu|efendim|jarvis|velmor))*$|^(bunu|onu|bu modu|o modu) (ekle|kaydet|kur)$/;
const MORE = /^(baska|baska bir (sey|tane|film|oyun|fikir)|baska (film|oyun|fikir|oner|var mi)|bir (tane )?daha|bunu (izledim|oynadim|okudum|begenmedim)|begenmedim|daha)( (oner|soyle|ver|var mi|anlat))?$/;
const NO = /^(hayir|yok|istemiyorum|istemem|gerek yok|bosver|kalsin|vazgec)( (tesekkurler|sag ol|jarvis|velmor))?$/;

export interface TalkContext {
  talk: Talk;
  apps: string[];
  routines: Routine[];
  honorific: string;
  assistantName: string;
  now: Date;
  desktop: boolean;
  saveMode(name: string, steps: Step[]): Promise<string>;
  search(query: string): Promise<void>;
  /** YouTube'da arar. */
  watch?(query: string): Promise<void>;
  /** Önerilen komutu, kullanıcı söylemiş gibi çalıştırır. */
  run(command: string, heard?: string): Promise<string | null>;
  random?: () => number;
  /** Hakkımda kutusu ve hafıza */
  notes?: string[];
  /** Velmor'un son sözü */
  last?: string;
  /** Bir konuyu Vikipedi'den anlatır. */
  look?(topic: string): Promise<string | null>;
}

/** Önerilen kitapların yazarları */
const AUTHORS: [string, string][] = [
  ["Küçük Prens", "Antoine de Saint-Exupéry"],
  ["Harry Potter", "J. K. Rowling"],
  ["Sherlock Holmes", "Arthur Conan Doyle"],
  ["Otostopçunun", "Douglas Adams"],
  ["Denizler Altında", "Jules Verne"],
];

/** Sohbet cevabı; konu bu listede yoksa `null`. */
export async function smallTalk(text: string, c: TalkContext): Promise<string | null> {
  const { talk } = c;
  const random = c.random ?? Math.random;
  const t = fold(text);
  const count = t.split(" ").length;
  const sir = (s: string) => `${[s.replace(/[.!]+$/, ""), c.honorific].filter(Boolean).join(", ")}.`;
  const suggest = (topic: Topic) => {
    talk.topic = topic;
    talk.offer = undefined;
    talk.shown = undefined;
    const favorite = FAVORITE[topic];
    const loved = favorite && [...(c.notes ?? [])].reverse().find((n) => favorite[0].test(keyOf(n) ?? ""));
    if (loved && !talk.used.has(loved)) {
      talk.used.add(loved);
      return favorite[1](toYou(loved.replace(/[.!]+$/, "")));
    }
    const kind = KINDS[topic]?.find(([re]) => re.test(t))?.[1];
    // "Korku olmasın": istenmeyen tür listeden çıkar.
    const unwanted = /\b(olmasin|olmayan|istemiyorum|haric|degil)\b/.test(t);
    const fits = kind ? IDEAS[topic].filter((x) => kind.test(x) !== unwanted) : IDEAS[topic];
    const [what, ...why] = pick(fits.length ? fits : IDEAS[topic], talk, random).split(/(?<=[^.]{3})\. /);
    if (topic === "film" || topic === "book") talk.shown = what;
    return `${LEAD[topic]}${c.honorific ? `, ${c.honorific}` : ""}: ${what}.${why.length ? ` ${why.join(". ")}.` : ""}`;
  };

  const context = { talk, honorific: c.honorific, notes: c.notes ?? [], random, last: c.last };
  const grave = serious(text);
  if (grave) {
    talk.offer = undefined;
    talk.expects = undefined;
    talk.topic = undefined;
    return grave;
  }

  const offer = talk.offer;
  if (offer && YES.test(t)) {
    talk.offer = undefined;
    talk.expects = undefined;
    if (offer.kind === "command") return c.run(offer.text, offer.heard);
    if (offer.kind === "do") return c.run(offer.text);
    if (offer.kind === "search") {
      await c.search(offer.query);
      return sir("Arıyorum");
    }
    await c.saveMode(offer.name, offer.steps);
    return `${sir(`${offer.name} hazır`)} “${offer.name}nu aç” demeniz yeterli.`;
  }
  if ((offer || talk.topic) && NO.test(t)) {
    talk.offer = undefined;
    talk.topic = undefined;
    talk.expects = undefined;
    if (offer?.kind === "command" && offer.heard) return "Ne demek istediğinizi bir daha söyleyin, aklımda tutayım. Örneğin: “Spotify'ı aç demek istedim”.";
    return sir("Nasıl isterseniz");
  }
  // Son önerilen film ya da kitap üzerine
  if (talk.shown) {
    const about = talk.shown;
    if (/^((bu|bunun|onun|o|filmin|kitabin) )?(ne(yi)? anlatiyor|konusu (ne|nedir|neydi)|ne hakkinda|konusunu anlat|nasil bir (film|kitap)(mis)?|kim oynuyor|kac yapimi)$/.test(t)) {
      const said = await c.look?.(about);
      return said ?? sir(`“${about}” hakkında bundan fazlasını bilmiyorum`);
    }
    if (talk.topic === "book" && /^(bunun |onun |bu |kitabin )?(yazari|yazar)( kim(dir)?| kimdi)?$|^(bunu |onu |kitabi )?kim (yazmis|yazdi)$/.test(t)) {
      const author = AUTHORS.find(([title]) => about.startsWith(title))?.[1];
      return sir(author ? `Yazarı ${author}` : `“${about}” kitabının yazarını bilmiyorum`);
    }
    if (/\bfragman\w*\b/.test(t) && t.split(" ").length <= 5) {
      await c.watch?.(`${about} fragman`);
      return sir(`“${about}” fragmanını arıyorum`);
    }
    if (/^(bunu|onu|bu filmi|o filmi|bu kitabi|zaten|bunu zaten|onu zaten) (izledim|izlemistim|okudum|okumustum|biliyorum|gordum|sevmedim)( baska\w*)?( bir sey| bir film| bir kitap| oner| var mi)*$|^(izledim|izlemistim|okudum|okumustum)( zaten| onu| bunu)?( baska\w*)?( bir sey| bir film| bir kitap| oner| var mi)*$/.test(t)) return suggest(talk.topic === "book" ? "book" : "film");
  }
  if (talk.topic && talk.topic in IDEAS && count <= 5 && /\b(olsun|olabilir|tercih ederim|isterim|istiyorum|severim|bir sey)\b|^(daha |biraz )/.test(t) && KINDS[talk.topic as Topic]?.some(([re]) => re.test(t))) return suggest(talk.topic as Topic);
  if (talk.topic === "joke" && /\b(komik degil\w*|gulmedim|guldurmedi|kotuydu|cok kotu|bayat|sogukt?u?|begenmedim|anlamadim)\b/.test(t)) return `${sir("Haklısınız, bu pek parlak değildi")} Bir daha deneyeyim: ${pick(JOKES, talk, random)}.`;
  if (talk.topic && MORE.test(t)) {
    if (talk.topic === "mode") return modeIdea(talk, c.apps, c.routines, c.honorific, random);
    if (talk.topic === "joke") return `${pick(JOKES, talk, random)}.`;
    if (talk.topic === "riddle") return askRiddle(context);
    if (talk.topic === "fact") return tellFact(context);
    return suggest(talk.topic);
  }
  if (count > 14) return null;

  const line = /\bmod\w*\b/.test(t) && /\b(ne|nasil) (soyle\w*|de(sin|sen|meli)|diyebilir\w*)\b/.test(t);
  if (line) {
    const list = LINES.find(([re]) => re.test(t))![1];
    return `Şunu yazabilirsiniz: “${pick(list, talk, random).replace("efendim", c.honorific || "efendim")}” Başka isterseniz yeniden sorun.`;
  }
  if (c.desktop && /\bmod\w*\b/.test(t) && /\b(fikir\w*|fikr\w*|oner\w*|tavsiye\w*|ne modu|hangi mod\w*|nasil bir mod)\b/.test(t)) {
    return modeIdea(talk, c.apps, c.routines, c.honorific, random);
  }
  if (/\b(fikra|saka|espri)\w*\b/.test(t) || /^(beni )?guldur$/.test(t)) {
    talk.topic = "joke";
    talk.offer = undefined;
    return `${pick(JOKES, talk, random)}.`;
  }
  // "En sevdiğin yemek ne?" öneri değil, Velmor'a sorulan bir sorudur.
  const topic = /\ben (cok )?sevdigin\b|\bhediye\w*\b/.test(t) ? undefined : TOPICS.find(([re]) => re.test(t))?.[1];
  if (topic && (topic === "activity" || ASKS.test(t)) && !/\b(nedir|kimdir|kac|nasil|neden|niye|kim|kimin|adi|ismi|nerede|ne zaman|en unlu|hangi (?:yil|ulke|sehir|takim|grup|yuzyil|donem|dil)\w*)\b/.test(t)) return suggest(topic);

  const writing = /\b(yaz\w*|mesaj\w*|soz\w*|anlat\w*|oku\w*|soyle\w*|hazirla\w*)\b/.test(t) && TEXTS.find(([re]) => re.test(t))?.[1];
  if (writing) {
    talk.topic = undefined;
    return pick(writing, talk, random);
  }
  if (/\b(yazi tura|para at)\b/.test(t)) return sir(random() < 0.5 ? "Yazı" : "Tura");
  if (/\bzar at\w*\b/.test(t)) return sir(`${1 + Math.floor(random() * 6)} geldi`);
  const range = /\b(\d+) (?:ile|ve|den|dan)? ?(\d+) arasinda\b.*\bsayi\b/.exec(t);
  if (range) {
    const [a, b] = [Number(range[1]), Number(range[2])].sort((x, y) => x - y) as [number, number];
    return sir(String(a + Math.floor(random() * (b - a + 1))));
  }

  // Yardım: araya başka söz girse de ("saat geç ama neler yapabilirsin şu anlık?")
  if (/\b(ne|neler)( \S+){0,2} (yapabil(iyor|ir)\w*|yapiyorsun|yaparsin)\b|^(sen |jarvis |velmor )*(ne ise|neye) yar\w*$|\bnasil yardim\w*/.test(t) && !/\bne yapiyorsun$/.test(t)) {
    const h = c.now.getHours();
    if (/\b(simdi|su an\w*|bugun|gec|gece|aksam)\b/.test(t)) {
      const late = h >= 21 || h < 5;
      const now = late
        ? "Bu saatte size bir film seçebilir, yarının havasını söyleyebilir, uyku modu kurabilir ya da sakin bir müzik açabilirim"
        : "Şu an size film ya da oyun önerebilir, günün haberlerini okuyabilir, havayı söyleyebilir ya da birlikte yeni bir mod kurabiliriz";
      return `${sir(now)} Hangisini istersiniz?`;
    }
    return null;
  }

  return chat(text, context);
}
