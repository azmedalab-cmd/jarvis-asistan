/** Türkçe/Almanca/İngilizce konuşma metnini karşılaştırma için sadeleştirir. */
export function fold(text: string): string {
  return text
    .toLocaleLowerCase("tr")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ı/g, "i")
    .replace(/ß/g, "ss")
    .replace(/['’`´]/g, "'")
    .replace(/[^\p{L}\p{N}' ]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function words(text: string): string[] {
  return fold(text).split(" ").filter(Boolean);
}

/** Uyandırma adı için ses benzerliği: Whisper "Jarvis"i "Çarvis", "Carvis", "Djarvis" yazabiliyor. */
export function phonetic(word: string): string {
  return fold(word)
    .replace(/'.*$/, "") // Velmor'a → velmor
    .replace(/dsch|dj|tsch|sch/g, "c")
    .replace(/j/g, "c")
    .replace(/w/g, "v")
    .replace(/ph/g, "f")
    .replace(/y/g, "i")
    .replace(/q|ck/g, "k")
    .replace(/x/g, "ks")
    .replace(/z/g, "s")
    .replace(/(.)\1+/g, "$1");
}

/** Harf farkı sayısı; yan yana iki harfin yer değiştirmesi ("discrod") tek hata sayılır. */
export function distance(a: string, b: string): number {
  if (a === b) return 0;
  let older: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(
        prev[j]! + 1,
        row[j - 1]! + 1,
        prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j]!, older[j - 2]! + 1);
    }
    older = prev;
    prev = row;
  }
  return prev[b.length]!;
}

/** Komutlarda geçen kelimeler; yazım hatası bunlardan en yakınına düzeltilir. */
export const VOCABULARY = (
  "kapat baslat calistir etkinlestir aktiflestir olustur kaydet hatirlat hatirla goster soyle listele artir azalt yukselt sessize durdur duraklat devam " +
  "sonraki onceki sarki sarkiyi muzik muzigi video ekran ekranda ekranimda ekrana ekranima birinci ikinci ucuncu soldaki sagdaki diger " +
  "hava havalar nasil durumu olacak derece yagmur yagacak yagiyor yarin bugun gunes dogumu batimi doguyor batiyor zaman kacta kac " +
  "haber haberler haberleri hakkinda ilgili gunun dakika saniye saat sonra zamanlayici alarm bilgisayari yeniden kilitle tasi " +
  "konumum yasiyorum oturuyorum modu modunu modlar komutlar hangi neler yapabilirsin yapabiliyorsun hatirliyorsun biliyorsun unutma " +
  "merhaba selam tesekkurler tesekkur ederim nasilsin gunaydin geceler aksamlar gunlerden sarj internette arastir konus yavas hizli " +
  "parlakligi parlakligini ekranlari monitoru mikrofonu kamera kamerayi isigini kirmizi kulakliga hoparlore kaydini " +
  "turkce almanca ingilizce carpi bolu arti eksi sesi chrome firefox tarayicida youtube google " +
  "oner onerir onerirsin tavsiye fikir fikri verebilir misin izlesem izlememi izlemeliyim oynasam oynamami dinlesem okusam okumami film dizi kitap yemek nedir kimdir yasinda yasindayim dogum anlat"
).split(" ").filter((w) => w.length >= 4);
const KNOWN = new Set(VOCABULARY);
/** Komut kelimesine benzeyen ama kendisi de doğru olan sözler: "demek" yemek sanılmasın. */
const CORRECT = new Set(
  "seyi seyin seyler gunum gunumu gunume zamanim demek yemekte derecede nerede neresi neler neden saatte saatin sesin sesini sesimi haberin haberim yarim yarisi kadar zamanda ayarla ekrani dakikada baslar kapatma hasta hava filmi filmin dizide anlam anlami yardim dogru doktor kanal kasim gecen gelecek bende sende onlar karar ankara hayat".split(" "),
);
const ENDING = /^(?:n?[iu]n|l[ae]r\w{0,4}|[dt][ae]n?|[yns]?[iuae]|l[iu]k?|m[iu]z?|c[ae])$/;
/** Bilinen kelimenin doğru ek almış hali: "derece-de", "bilgisayar-ın" */
const inflected = (w: string) => CORRECT.has(w) || VOCABULARY.some((v) => v.length >= 4 && w.startsWith(v) && ENDING.test(w.slice(v.length)));
/** Bitişik yazılmış soru eki: "yağacakmı", "açarmısın" */
const ASKING_SUFFIX = /^(.{2,}(?:[aeiu]r|yor|c[ae]k|d[iu]|t[iu])|var|yok|\w*var)(m[iu](?:s[iu]n(?:iz)?)?)$/;

/** Mesajlaşırken kullanılan kısaltmalar */
const SHORTHAND: Record<string, string> = {
  trh: "tarih", suan: "şu an", yarn: "yarın", gnyd: "günaydın", hyr: "hayır", evt: "evet", tmmdr: "tamam", krds: "kardeş", snr: "sonra", dha: "daha", cok: "çok",
  mrb: "merhaba", mrhb: "merhaba", slm: "selam", nbr: "naber", nslsn: "nasılsın", nslsin: "nasılsın", hva: "hava", nasl: "nasıl", nsl: "nasıl", tmm: "tamam", tsk: "teşekkürler", tskler: "teşekkürler", bi: "bir", yrn: "yarın", yrin: "yarın",
  bgn: "bugün", grsrz: "görüşürüz", gorusrz: "görüşürüz", ful: "full", fulle: "full", dk: "dakika", dklik: "dakikalık", sn: "saniye", snlik: "saniyelik", nekadar: "ne kadar", nezaman: "ne zaman", neyapiyorsun: "ne yapıyorsun", birsey: "bir şey", hicbir: "hiçbir", tesekur: "teşekkür", tesekurler: "teşekkürler", tskr: "teşekkürler", eyw: "teşekkürler", eyv: "teşekkürler", nslsnz: "nasılsınız", gnydn: "günaydın", iyigeceler: "iyi geceler", iyiaksamlar: "iyi akşamlar", aksm: "akşam", sbh: "sabah", bgun: "bugün", ltfn: "lütfen", plz: "lütfen", pls: "lütfen", hrkse: "herkese", kac: "kaç", lutfn: "lütfen", bilmyrm: "bilmiyorum", naptin: "ne yaptın", cnm: "canım", kib: "kendine iyi bak", bn: "ben", bide: "bir de",
};

export const shorthand = (w: string): string | undefined => (Object.hasOwn(SHORTHAND, w) ? SHORTHAND[w] : undefined);

/**
 * Hızlı ve hatalı yazılmış komutu düzeltir: "hava nasl olcak", "haberlri oku".
 * Yalnızca bilinen komut kelimelerine çok yakın olanlara dokunur; ad ve konular olduğu gibi kalır.
 */
export function mend(text: string): string {
  return text
    .trim()
    .split(/\s+/)
    .flatMap((token) => {
      const w = fold(token);
      const short = Object.hasOwn(SHORTHAND, w) ? SHORTHAND[w] : undefined;
      if (short) return short.split(" ");
      // "yarimsaat", "birdakika"
      const span = /^(yarim|bir|iki|uc|dort|bes|on|yirmi|otuz)(saat|dakika|saniye|gun|hafta)(l[iu]k)?$/.exec(w);
      if (span) return [span[1]!, span[2]! + (span[3] ?? "")];
      const split = ASKING_SUFFIX.exec(w);
      return split && !KNOWN.has(w) ? [split[1]!, split[2]!] : [token];
    })
    .map((token) => {
      const w = fold(token);
      if (w.length < 4 || w.includes("'") || KNOWN.has(w) || inflected(w)) return token;
      const allowed = w.length >= 8 ? 2 : 1;
      const near = VOCABULARY.map((v) => [distance(w, v), v] as const).filter(([d, v]) => d <= allowed && (d < 2 || v.slice(0, 2) === w.slice(0, 2))).sort((a, b) => a[0] - b[0]);
      const tie = near.length > 1 && near[0]![0] === near[1]![0] && near[0]![1].slice(0, 4) !== near[1]![1].slice(0, 4);
      return near.length && !tie ? near[0]![1] : token;
    })
    .join(" ");
}

/** "Hey Velmor" çoğu kez tek söz duyulur: "Heybelmor", "Eyvelmor". */
const GLUED = /^[htp]?e[iy](?=.{4})/;
/**
 * "Velmor"un yanlış duyulan hâlleri: Felmor, Belmor, Fermor, Velmar, Wellmore. Harf saymak burada yetmiyor: "Delmor", "Velimor"
 * ve "evvel mor" da bir harf uzaktadır ama başka sözlerdir. Biçim, üç dilde yapay seslerle ölçülerek seçildi.
 */
const VELMOR = /^(?:[vfb](?:[ea][lr]m(?:[oau]+re?|or[td])|elmer)|selmor)$/;

function soundsLike(heard: string, name: string, pieces = 1): boolean {
  if (heard === name) return true;
  if (name === "velmor") {
    const rest = heard.replace(GLUED, "");
    // "Hey"in y'si adın ilk harfini yutabiliyor: "Heyelmor".
    if (rest !== heard && rest === "elmor") return true;
    // Ayrı iki söz ("ver mor") ancak "vel mor" ise addır.
    return pieces > 1 && rest === heard ? /^[vf]elmor$/.test(rest) : VELMOR.test(rest);
  }
  const allowed = name.length >= 9 ? 2 : name.length >= 5 ? 1 : 0;
  return distance(heard, name) <= allowed;
}

const MAX_WORDS_BEFORE_NAME = 3;
const GREETINGS = new Set(["hey", "hei", "ey", "hi", "ok", "okay", "tamam", "selam", "merhaba", "hallo", "hello", "alo", "sevgili"]);

/** Velmor'un eski adı: alışkanlıkla söylenince bir süre daha uyandırır. Almancadaki "Felmor" zaten bir harf uzaktadır. */
const FORMER = "Jarvis";
export const namesOf = (name: string): string[] => (phonetic(name) === "velmor" ? [name, FORMER] : [name]);

/** "Jarvis görünümüne geç", "Velmor sesine dön": ad seslenme değil, sözün parçasıdır. */
const partOfWish = (rest: string): boolean => /^(?:gorunum\w*|gorunus\w*) (?:ac|don|gec|goster|sec|kullan|getir)$|^sesi(?:ne|nle|ni) (?:don|gec|konus|kullan)$/.test(fold(rest).replace(/[.!?]+$/, ""));

/**
 * Metinde asistanın adı geçiyorsa addan sonraki komutu döndürür.
 * `null`: ad yok. `""`: yalnızca ad söylenmiş.
 */
export function afterWakeWord(text: string, name: string): string | null {
  for (const n of namesOf(name)) {
    const command = afterName(text, n);
    if (command !== null) return partOfWish(command) ? text.trim() : command;
  }
  return null;
}

function afterName(text: string, name: string): string | null {
  const tokens = text.split(/\s+/).filter((t) => /[\p{L}\p{N}]/u.test(t));
  const nameTokens = name.split(/\s+/).filter(Boolean);
  if (!nameTokens.length) return null;
  const target = phonetic(nameTokens.join(""));

  const lastStart = tokens.length - 1;
  for (let i = 0; i <= Math.min(MAX_WORDS_BEFORE_NAME, lastStart); i++) {
    // Whisper tek kelimelik adı ikiye bölebilir ("Jar vis") ya da iki kelimeyi birleştirebilir.
    const sizes = new Set([nameTokens.length, nameTokens.length + 1, nameTokens.length - 1]);
    for (const size of sizes) {
      if (size < 1 || i + size > tokens.length) continue;
      const heard = phonetic(tokens.slice(i, i + size).join(""));
      if (soundsLike(heard, target, size)) {
        const after = tokens
          .slice(i + size)
          .join(" ")
          .replace(/^[\s,.;:!?-]+/, "")
          .trim();
        // "Müziği kapat Velmor": ad sondaysa komut önündedir. "Hey Velmor" ise yalnızca sesleniştir.
        const before = tokens.slice(0, i).filter((t) => !GREETINGS.has(fold(t)));
        return after || before.join(" ").replace(/[\s,;:-]+$/, "");
      }
    }
  }

  // "Oyun modunu etkinleştir Velmor" gibi adın sonda söylendiği kısa cümleler.
  if (tokens.length > nameTokens.length && tokens.length <= 12) {
    const tail = tokens.slice(-nameTokens.length);
    if (soundsLike(phonetic(tail.join("")), target)) {
      return tokens
        .slice(0, -nameTokens.length)
        .join(" ")
        .replace(/[\s,;:-]+$/, "");
    }
  }
  return null;
}

/** Yazılan cümleden baştaki ya da sondaki seslenişi atar; ortadaki ad cümlenin parçasıdır: "Oyun modunda Velmor ne söylesin?" */
export function withoutName(text: string, name: string): string {
  const tokens = text.trim().split(/\s+/);
  const n = Math.max(1, name.split(/\s+/).filter(Boolean).length);
  const isName = (part: string[]) => part.length > 0 && afterWakeWord(part.join(" "), name) === "";
  let from = 0;
  while (from < tokens.length - 1 && GREETINGS.has(fold(tokens[from]!))) from++;
  if (isName(tokens.slice(from, from + n)) && tokens.length > from + n) {
    const rest = tokens.slice(from + n).join(" ").replace(/^[\s,.;:!?-]+/, "");
    return partOfWish(rest) ? tokens.slice(from).join(" ") : rest;
  }
  if (tokens.length > n && isName(tokens.slice(-n))) return tokens.slice(0, -n).join(" ").replace(/[\s,;:-]+$/, "");
  return text.trim();
}

/** Whisper'ın sessizlikte uydurduğu bilinen kalıplar. */
const HALLUCINATIONS = [
  "altyazi m k",
  "altyazi mk",
  "altyazi",
  "izlediginiz icin tesekkurler",
  "izlediginiz icin tesekkur ederim",
  "abone olmayi unutmayin",
  "bir sonraki videoda gorusmek uzere",
  "untertitel der amara org community",
  "untertitelung des zdf",
  "vielen dank furs zuschauen",
  "thanks for watching",
  "thank you for watching",
];

export function isNoise(text: string): boolean {
  if (/^\s*[[(*♪].*[\])*♪]\s*$/u.test(text)) return true; // [Müzik], (gülme)
  const f = fold(text).replace(/'/g, "");
  if (f.length < 2) return true;
  if (HALLUCINATIONS.some((h) => f === h || f.startsWith(h + " "))) return true;
  const w = f.split(" ");
  return w.length >= 6 && new Set(w).size <= 2; // "ve ve ve ve ve ve"
}

/** Akan metinden seslendirilmeye hazır cümleleri ayırır. */
export class SentenceSplitter {
  private buffer = "";

  push(delta: string): string[] {
    this.buffer += delta;
    const out: string[] = [];
    for (;;) {
      const m = /([.!?…]["'”’)]*)\s+|\n+/.exec(this.nextSearchable());
      if (!m) break;
      const end = this.offset + m.index + (m[1]?.length ?? 0);
      const sentence = this.buffer.slice(0, end).trim();
      const rest = this.buffer.slice(this.offset + m.index + m[0].length);
      if (sentence && isAbbreviation(sentence, rest)) {
        this.offset += m.index + m[0].length;
        continue;
      }
      this.buffer = rest;
      this.offset = 0;
      if (sentence) out.push(sentence);
    }
    return out;
  }

  flush(): string[] {
    const last = this.buffer.trim();
    this.buffer = "";
    this.offset = 0;
    return last ? [last] : [];
  }

  private offset = 0;
  private nextSearchable(): string {
    return this.buffer.slice(this.offset);
  }
}

/** "Dr. Ayşe", "3. sırada" gibi yerlerde cümleyi bölme. */
function isAbbreviation(sentence: string, rest: string): boolean {
  if (/(^|\s)(dr|prof|doç|sn|bkz|vb|vs|örn|no|mr|mrs|ms|z\.b|ca|bzw)\.$/i.test(sentence)) return true;
  return /(^|\s)\d{1,4}\.$/.test(sentence) && /^\p{Ll}/u.test(rest);
}

/** Seslendirmeden önce markdown kalıntılarını ve bağlantıları temizler. */
export function forSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/^\s*(?:[-*•]|#{1,6})\s+/gm, "")
    .replace(/[*_`]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const VERBS =
  "ac kapat baslat calistir etkinlestir aktiflestir yap ayarla durdur duraklat devam oynat cal gec artir arttir yukselt kis azalt dusur alcalt sustur " +
  "kilitle uyut tasi al gotur gecir gonder koy goster oku soyle say listele kaydet sil ekle olustur hazirla ara arastir bul hatirlat hatirla kur degistir anlat oner ver git gir konus";
const COMMAND = new Set(VERBS.split(" "));
/** Kibar ve dolaylı istek ekleri: aç-abilir, aç-sana, aç-manı (istiyorum), aç-ar, aç-ıver, aç-ın */
const VERB_FORM = new RegExp(
  `^(${VERBS.split(" ").sort((a, b) => b.length - a.length).join("|")})` +
    "(?:y?[ae]bil(?:ir|iyor|ecek)(?:sen|seniz)?|s[ae]n[ae]|s[ae]n(?:iz)?|y?[iu]ver(?:ir|sene)?|m[ae]n(?:iz)?[iu]?|[aeiu]?r(?:s[ae]n(?:iz)?)?|r|y?[iu]n(?:iz)?|[iu]yor|y?[ae]r)$",
);
const AFTER_VERB = /^(misin|misiniz|musun|musunuz|mi|istiyorum|isterim|istesem|rica|ederim|lutfen|sevinirim|lazim|gerek|gerekiyor|gerekli|mumkun|iyi|olur|bakalim|hemen|artik|benim|icin|bana)$/;

/** Söze anlam katmayan hitap ve dolgular */
const FILLER = /^(ya+|yaw|be|oh+|of+|uf+|ay|aa+|ee+|hmm*|kanka|kankam|kanki|kral|kralim|hocam|abi|reis|moruk|dostum|valla|vallahi|bakalim|acaba|iste|hele|yav|lan|canim benim)$/;
const PAST_ASK: Record<string, string> = {
  arat: "ara", kessene: "kes",
  kimdi: "kimdir", neydi: "ne", hangisiydi: "hangisi", neresiydi: "neresi", nerde: "nerede", nerdeydi: "nerede", neredeydi: "nerede", kacti: "kaç", zamandi: "zaman", yildaydi: "yılda", nasildi: "nasıl",
  dimi: "değil mi", bisey: "bir şey", bisi: "bir şey", birsey: "bir şey", napiyim: "ne yapayım", napsam: "ne yapsam", napcam: "ne yapacağım", niye: "neden", simdik: "şimdi",
};

/**
 * Günlük ağzı yazı diline yaklaştırır: "sen de uyuyo musun ya" → "sen uyuyor musun", "einstein kimdi ya" → "einstein kimdir".
 * Asıl söz anlaşılmayınca denenir.
 */
export function casual(text: string): string {
  let tokens = text.trim().replace(/[.!?…]+$/, "").split(/\s+/).filter((x) => fold(x));
  const asking = tokens.some((x) => /^(ne|kim|kac|nerede|nerde|hangi|neden|nasil|zaman|yilda|yasinda)$/.test(fold(x)));
  // "Bana yarın kar yağacak mı söyle" → "yarın kar yağacak mı"
  if (tokens.length > 3 && /^(soyle|soyler|bakiver|bak)$/.test(fold(tokens.at(-1)!)) && tokens.some((x) => /^(mi|mu|ne|neler|kac|nasil|kim|var)$/.test(fold(x)))) {
    tokens = tokens.slice(0, -1);
    if (/^(bir|bi)$/.test(fold(tokens.at(-1)!))) tokens = tokens.slice(0, -1);
    if (fold(tokens[0]!) === "bana") tokens = tokens.slice(1);
  }
  // "Google'da ara en iyi kulaklık" → "Google'da en iyi kulaklık ara"
  const w = tokens.map(fold);
  const at = w.indexOf("ara");
  if (at > 0 && at < w.length - 1 && /^(g[o]{1,2}gle|google|youtube|yutub)/.test(w[0]!) && w.slice(1, at).every((x) => /^[dt][ae]$/.test(x))) {
    tokens = [`${w[0]!.startsWith("g") ? "Google'da" : "YouTube'da"}`, ...tokens.slice(at + 1), "ara"];
  }
  while (tokens.length > 1 && /^(artik|simdi|hemen|hadi|ama|iste|peki)$/.test(fold(tokens.at(-1)!))) tokens = tokens.slice(0, -1);
  tokens = tokens.filter((x) => !FILLER.test(fold(x)) && !/^(de|da)$/.test(fold(x)));
  const last = tokens.length - 1;
  const out = tokens.map((x, i) => {
      const f = fold(x);
      if (Object.hasOwn(PAST_ASK, f)) return PAST_ASK[f]!;
      // "Kim çizmiş" → "kim çizdi", "nerede doğmuştu" → "nerede doğdu"
      const told = asking && i === last ? /^(.{2,}?)m([ıiuü])\2?ş(?:t[ıiuü])?$/iu.exec(x) : null;
      if (told) return `${told[1]}${/[fstkçşhp]$/i.test(told[1]!) ? "t" : "d"}${told[2]}`;
      // "biliyosun" → "biliyorsun", "uyuyo" → "uyuyor", "yapıyom" → "yapıyorum"
      const m = /^(.*[ıiuü]yo)(sun|sunuz|m|z|lar|du|dum|dun|dunuz|)$/iu.exec(x);
      return m ? `${m[1]}r${{ m: "um", z: "uz" }[m[2]!] ?? m[2]}` : x;
    });
  return out.length ? out.join(" ") : text.trim();
}

/**
 * Kibar isteği yalın komuta çevirir: "Chrome'u kapatabilir misin?" → "Chrome'u kapat".
 * Fiil cümlenin sonunda değilse ("açabilir" ortadaysa) dokunmaz.
 */
export function plainly(text: string): string {
  const tokens = text.trim().replace(/[.!?…]+$/, "").split(/\s+/);
  let end = tokens.length;
  while (end > 1 && AFTER_VERB.test(fold(tokens[end - 1]!))) end--;
  const last = fold(tokens[end - 1]!);
  const verb = VERB_FORM.exec(last)?.[1] ?? (end < tokens.length && end > 1 && COMMAND.has(last) ? tokens[end - 1]! : undefined);
  if (!verb) return text.trim();
  return [...tokens.slice(0, end - 1), verb].join(" ").replace(/^(?:acaba|rica etsem|zahmet olmazsa|mumkunse|mümkünse|lütfen|lutfen|bana bir)[, ]+/i, "");
}
