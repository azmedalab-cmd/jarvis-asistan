import { genitive } from "./about";
import { brief, pagesFor, pageUrl, sentencesOf, type Article, type Page } from "./knowledge";
import { distance, fold } from "./text";
import type { Fetcher } from "./world";

/**
 * Tek bir bilgi soran sorular: "Fransa'nın başkenti neresi?", "Everest kaç metre?", "Telefonu kim icat etti?"
 * Önce herkesin sorduğu, değişmeyen bilgilere bakar (internetsiz); sonra Vikipedi maddesinde sorunun cevabını
 * içeren cümleyi arar. Cümlede kanıt yoksa cevap vermez: uydurmaktansa bilmediğini söylemek yeğdir.
 */

// ---- Değişmeyen bilgiler ----

const CAPITALS: Record<string, string> = Object.fromEntries(
  (
    "Türkiye:Ankara|Fransa:Paris|Almanya:Berlin|İtalya:Roma|İspanya:Madrid|Portekiz:Lizbon|İngiltere:Londra|Birleşik Krallık:Londra|İskoçya:Edinburgh|İrlanda:Dublin|Hollanda:Amsterdam|Belçika:Brüksel|Lüksemburg:Lüksemburg|İsviçre:Bern|" +
    "Avusturya:Viyana|Yunanistan:Atina|Bulgaristan:Sofya|Romanya:Bükreş|Macaristan:Budapeşte|Polonya:Varşova|Çekya:Prag|Slovakya:Bratislava|Slovenya:Ljubljana|Hırvatistan:Zagreb|Sırbistan:Belgrad|Bosna Hersek:Saraybosna|Karadağ:Podgorica|" +
    "Kuzey Makedonya:Üsküp|Arnavutluk:Tiran|Kosova:Priştine|Ukrayna:Kiev|Belarus:Minsk|Moldova:Kişinev|Rusya:Moskova|Estonya:Tallinn|Letonya:Riga|Litvanya:Vilnius|Finlandiya:Helsinki|İsveç:Stockholm|Norveç:Oslo|Danimarka:Kopenhag|İzlanda:Reykjavik|" +
    "Gürcistan:Tiflis|Ermenistan:Erivan|Azerbaycan:Bakü|İran:Tahran|Irak:Bağdat|Suriye:Şam|Lübnan:Beyrut|Ürdün:Amman|Suudi Arabistan:Riyad|Katar:Doha|Kuveyt:Kuveyt|Birleşik Arap Emirlikleri:Abu Dabi|Umman:Maskat|Mısır:Kahire|Libya:Trablus|Tunus:Tunus|" +
    "Cezayir:Cezayir|Fas:Rabat|Etiyopya:Addis Ababa|Kenya:Nairobi|Nijerya:Abuja|Gana:Akra|Senegal:Dakar|Kazakistan:Astana|Özbekistan:Taşkent|Türkmenistan:Aşkabat|Kırgızistan:Bişkek|Tacikistan:Duşanbe|Afganistan:Kâbil|Pakistan:İslamabad|" +
    "Hindistan:Yeni Delhi|Nepal:Katmandu|Bangladeş:Dakka|Sri Lanka:Sri Jayawardenepura Kotte|Çin:Pekin|Japonya:Tokyo|Güney Kore:Seul|Kuzey Kore:Pyongyang|Moğolistan:Ulan Batur|Vietnam:Hanoi|Tayland:Bangkok|Malezya:Kuala Lumpur|Filipinler:Manila|" +
    "Avustralya:Canberra|Yeni Zelanda:Wellington|Kanada:Ottawa|Amerika:Washington|Amerika Birleşik Devletleri:Washington|ABD:Washington|Meksika:Meksiko|Küba:Havana|Brezilya:Brasília|Arjantin:Buenos Aires|Şili:Santiago|Peru:Lima|Kolombiya:Bogota|Venezuela:Karakas|Uruguay:Montevideo|Ekvador:Quito|KKTC:Lefkoşa"
  )
    .split("|")
    .map((x) => x.split(":") as [string, string]),
);
const COUNTRIES = Object.keys(CAPITALS).map((name) => [fold(name), name] as const);

/** [soru, cevap]; sorular sadeleştirilmiş, kesme işareti atılmış metinle karşılaştırılır. */
const COMMON: [RegExp, string][] = [
  [/^(dunyanin |dunyada(ki)? )?en (yuksek|buyuk) dag\w* (hangisi|neresi|ne|nedir)$/, "Dünya'nın en yüksek dağı Everest'tir; yüksekliği yaklaşık 8.849 metre."],
  [/^(dunyanin |dunyada(ki)? )?en uzun (nehir|nehri|irmak|irmagi|akarsu\w*) (hangisi|neresi|ne|nedir)$/, "Dünya'nın en uzun nehri genellikle Nil sayılır: yaklaşık 6.650 kilometre. Bazı ölçümlerde Amazon öne geçer."],
  [/^(dunyanin |dunyada(ki)? )?en (buyuk|derin) okyanus\w* (hangisi|neresi|ne|nedir)$/, "Dünya'nın en büyük ve en derin okyanusu Büyük Okyanus, diğer adıyla Pasifik'tir."],
  [/^(dunyanin |dunyada(ki)? )?en buyuk ulke\w* (hangisi|neresi|ne|nedir)$/, "Yüzölçümü en büyük ülke Rusya'dır."],
  [/^(dunyanin |dunyada(ki)? )?en kucuk ulke\w* (hangisi|neresi|ne|nedir)$/, "Dünya'nın en küçük ülkesi, Roma'nın içindeki Vatikan'dır."],
  [/^(dunyanin |dunyada(ki)? )?en kalabalik ulke\w* (hangisi|neresi|ne|nedir)$/, "En kalabalık ülke Hindistan'dır; Çin ikinci sıradadır."],
  [/^(dunyanin |dunyada(ki)? )?en buyuk kita\w* (hangisi|neresi|ne|nedir)$/, "En büyük kıta Asya'dır."],
  [/^(dunyanin |dunyada(ki)? )?en kucuk kita\w* (hangisi|neresi|ne|nedir)$/, "En küçük kıta Avustralya'dır; çevresindeki adalarla birlikte Okyanusya da denir."],
  [/^(dunyanin |dunyada(ki)? )?en (buyuk|kurak|sicak) col\w* (hangisi|neresi|ne|nedir)$/, "En büyük sıcak çöl Sahra'dır. Çok az yağış aldığı için Antarktika da çöl sayılır ve ondan daha büyüktür."],
  [/^(dunyanin |dunyada(ki)? |karada(ki)? )?en hizli (kara )?(hayvan\w*|kosan hayvan\w*) (hangisi|ne|nedir)$/, "Karada en hızlı hayvan çitadır, kısa mesafede saatte 100 kilometreyi aşabilir. Havada ise dalışa geçen gökdoğan 300 kilometreyi geçer."],
  [/^(dunyanin |dunyada(ki)? )?en (buyuk|agir) hayvan\w* (hangisi|ne|nedir)$/, "En büyük hayvan mavi balinadır; boyu 30 metreye ulaşabilir."],
  [/^(dunyanin |dunyada(ki)? )?en uzun( boylu)? hayvan\w* (hangisi|ne|nedir)$/, "Karada en uzun boylu hayvan zürafadır; boyu beş metreyi geçebilir."],
  [/^(gunes sistemin\w* |gunes sistemindeki )?en buyuk gezegen\w* (hangisi|ne|nedir)$/, "Güneş Sistemi'nin en büyük gezegeni Jüpiter'dir."],
  [/^(gunes sistemin\w* |gunes sistemindeki )?en kucuk gezegen\w* (hangisi|ne|nedir)$/, "Güneş Sistemi'nin en küçük gezegeni Merkür'dür."],
  [/^(gunes sistemin\w* |gunes sistemindeki )?en sicak gezegen\w* (hangisi|ne|nedir)$/, "En sıcak gezegen Venüs'tür; kalın atmosferi ısıyı tuttuğu için Merkür'den bile sıcaktır."],
  [/^gunese en yakin gezegen\w* (hangisi|ne|nedir)$/, "Güneş'e en yakın gezegen Merkür'dür."],
  [/^(gunes sistemin\w* |gunes sisteminde )?kac (tane )?gezegen var$/, "Güneş Sistemi'nde sekiz gezegen var: Merkür, Venüs, Dünya, Mars, Jüpiter, Satürn, Uranüs ve Neptün."],
  [/^jupiter(in)? kac (tane )?(uydusu|ayi) var$/, "Jüpiter'in 90'dan fazla bilinen uydusu var; yenileri bulundukça sayı artıyor. En büyükleri Ganymede, Callisto, Io ve Europa."],
  [/^mars(in|ta)? kac (tane )?(uydusu|ayi) var$/, "Mars'ın iki uydusu var: Phobos ve Deimos."],
  [/^(dunyanin|yer)\w* kac (tane )?(uydusu|ayi) var$/, "Dünya'nın tek doğal uydusu Ay'dır."],
  [/^(dunyada )?kac (tane )?kita var$/, "Yaygın sayıma göre yedi kıta var: Asya, Afrika, Kuzey Amerika, Güney Amerika, Antarktika, Avrupa ve Avustralya."],
  [/^(dunyada )?kac (tane )?okyanus var$/, "Beş okyanus var: Büyük Okyanus, Atlas, Hint, Güney ve Arktik Okyanusu."],
  [/^(dunyada )?(toplam )?kac (tane )?ulke var$/, "Birleşmiş Milletler'e üye 193 ülke var; tanınması tartışmalı olanlarla sayı değişir."],
  [/^su(yun)? kac derecede (kaynar|kaynamaya baslar)$|^suyun kaynama noktasi (kac\w*|ne|nedir)$/, "Su, deniz seviyesinde 100 derecede kaynar; yükseklere çıkıldıkça bu sıcaklık düşer."],
  [/^su(yun)? kac derecede donar$|^suyun donma noktasi (kac\w*|ne|nedir)$/, "Su, 0 derecede donar."],
  [/^isi[kg]\w* hizi (kac\w*|ne kadar|ne|nedir)$|^isik ne kadar hizli$/, "Işık boşlukta saniyede yaklaşık 299.792 kilometre yol alır."],
  [/^sesin hizi (kac\w*|ne kadar|ne|nedir)$|^ses ne kadar hizli$/, "Ses, havada saniyede yaklaşık 343 metre yol alır."],
  [/^ay (dunyaya |dunyadan |bize )?(ne kadar uzak\w*|kac kilometre( uzakta)?|kac km( uzakta)?)$|^ayin (dunyaya )?uzakligi (ne kadar|kac\w*)$/, "Ay'ın Dünya'ya ortalama uzaklığı yaklaşık 384.400 kilometredir."],
  [/^gunes (dunyaya |dunyadan |bize )?(ne kadar uzak\w*|kac kilometre( uzakta)?|kac km( uzakta)?)$|^gunesin (dunyaya )?uzakligi (ne kadar|kac\w*)$/, "Güneş'in Dünya'ya uzaklığı yaklaşık 150 milyon kilometredir; ışığı bize sekiz dakikada ulaşır."],
  [/^gunes dunyadan kac kat (daha )?buyuk$/, "Güneş'in çapı Dünya'nınkinin yaklaşık 109 katıdır."],
  [/^dunya(nin yasi kac| kac yasinda)$/, "Dünya yaklaşık 4,5 milyar yaşında."],
  [/^gokyuzu (neden|niye|nicin) mavi\w*$|^(neden|niye) gokyuzu mavi\w*$/, "Güneş ışığı havadaki moleküllere çarpınca saçılır; mavi ışık kırmızıdan çok daha fazla saçıldığı için gökyüzü mavi görünür."],
  [/^deniz\w* (neden|niye|nicin) (mavi|tuzlu)\w*$/, "Deniz suyu, ırmakların kayalardan çözüp taşıdığı mineraller biriktiği için tuzludur. Mavi görünmesi de suyun kırmızı ışığı daha çok soğurmasındandır."],
  [/^gokkusagi (nasil|neden) olus\w*$/, "Güneş ışığı yağmur damlalarının içinde kırılıp yansır ve renklerine ayrılır; biz de bunu gökkuşağı olarak görürüz."],
  [/^mevsimler (nasil|neden) olus\w*$/, "Mevsimler, Dünya'nın ekseni eğik olduğu için oluşur: yıl boyunca bir yarım küre Güneş ışığını daha dik alır."],
  [/^insan vucudunda kac (tane )?kemik var\w*$/, "Yetişkin bir insanın vücudunda 206 kemik bulunur; bebeklerde bu sayı daha fazladır."],
  [/^(kac kemigimiz var|insanda kac kemik var)$/, "Yetişkin bir insanda 206 kemik bulunur."],
  [/^(bir )?duzine (kac|ne kadar)\w*( tane| adet)?( eder| yapar)?$/, "Bir düzine 12 tanedir."],
  [/^(bir )?deste (kac|ne kadar)\w*( tane| adet)?( eder| yapar)?$/, "Bir deste 10 tanedir."],
  [/^turkiyede kac (tane )?(il|sehir) var$|^turkiyenin kac ili var$/, "Türkiye'de 81 il var."],
  [/^turkiyede kac (tane )?bolge var$/, "Türkiye'de yedi coğrafi bölge var."],
  [/^turkiyenin en kalabalik (sehri|ili) (hangisi|neresi)$|^turkiyenin en buyuk sehri (hangisi|neresi)$/, "Türkiye'nin en kalabalık şehri İstanbul'dur."],
  [/^turkiyenin en yuksek dagi (hangisi|neresi|ne)$/, "Türkiye'nin en yüksek dağı, 5.137 metreyle Ağrı Dağı'dır."],
  [/^turkiyenin en buyuk golu (hangisi|neresi|ne)$/, "Türkiye'nin en büyük gölü Van Gölü'dür."],
  [/^turkiyenin en uzun (nehri|irmagi|akarsuyu) (hangisi|neresi|ne)$/, "Türkiye'nin en uzun ırmağı Kızılırmak'tır."],
  [/^turkiye( cumhuriyeti)? (ne zaman|hangi yil(da)?|kac yilinda) kuruldu$|^cumhuriyet ne zaman (ilan edildi|kuruldu)$/, "Türkiye Cumhuriyeti 29 Ekim 1923'te ilan edildi."],
  [/^turkiyeyi kim kurdu$|^turkiyenin (kurucusu|ilk cumhurbaskani) kim(dir)?$/, "Türkiye Cumhuriyeti'nin kurucusu ve ilk cumhurbaşkanı Mustafa Kemal Atatürk'tür."],
  [/^istiklal marsinin bestecisi kim(dir)?$|^istiklal marsini kim besteledi$/, "İstiklal Marşı'nın bestecisi Osman Zeki Üngör'dür; sözleri Mehmet Âkif Ersoy'un."],
  [/^istiklal marsini kim yazdi$|^istiklal marsinin (sairi|yazari) kim(dir)?$/, "İstiklal Marşı'nı Mehmet Âkif Ersoy yazdı; bestesi Osman Zeki Üngör'ündür."],
  [/^istanbulu kim (fethetti|aldi)$|^istanbulu fetheden kim(dir)?$/, "İstanbul'u 29 Mayıs 1453'te Fatih Sultan Mehmed, yani II. Mehmed fethetti."],
  [/^istanbulun fethi (ne zaman|hangi yil(da)?|kac yilinda|hangi tarihte)( oldu| gerceklesti)?$/, "İstanbul'un fethi 29 Mayıs 1453'te gerçekleşti."],
  [/^istanbul (ne zaman|hangi yil(da)?|kac yilinda) fethedildi$/, "İstanbul 29 Mayıs 1453'te fethedildi."],
  [/^(aya ilk (kim|ayak basan kim\w*)( cikti| gitti| ayak basti)?|ayda ilk yuruyen kim\w*)$/, "Ay'a ilk ayak basan kişi, 1969'da Apollo 11 ile giden Neil Armstrong'dur."],
];

const vowelOf = (s: string) => s.toLocaleLowerCase("tr").match(/[aıeiouöü]/g)?.at(-1) ?? "i";
const HARD = /[fstkçşhp]$/i;
/** Paris → Paris'tir, Ankara → Ankara'dır */
export const isIt = (name: string) => `${name}'${HARD.test(name) ? "t" : "d"}${{ a: "ı", ı: "ı", e: "i", i: "i", o: "u", u: "u", ö: "ü", ü: "ü" }[vowelOf(name)]}r`;
/** Tokyo → Tokyo'da, New York → New York'ta */
export const inPlace = (name: string) => `${name}'${HARD.test(name) ? "t" : "d"}${/[aıou]/.test(vowelOf(name)) ? "a" : "e"}`;

/** Ek almış adın olası yalın halleri; en olası olan önce. */
function stems(name: string, kase: Case): string[] {
  if (/['’]/.test(name)) return [name.replace(/['’].*$/u, "")];
  const cut: Record<Case, RegExp[]> = {
    gen: [/(?<=[aeıioöuü])n[ıiuü]n$/iu, /[ıiuü]n$/iu],
    acc: [/(?<=[aeıioöuü])y[ıiuü]$/iu, /(?<=l[ae]r)[ıi]$/iu, /(?<=[^aeıioöuü])[ıiuü]$/iu],
    loc: [/[dt][ae]$/iu],
    "": [],
  };
  const list = cut[kase].filter((re) => re.test(name)).map((re) => name.replace(re, ""));
  // "Çitalar", "Python dilini", "Nil nehri": maddenin adı daha kısadır.
  const more = [...list, name].flatMap((x) => [x.replace(/ (?:dili|nehri|oyunu|programı|gezegeni|kulesi|adası)$/iu, ""), x.replace(/(?<=\p{L}{3})l[ae]r$/iu, "")]);
  return [...new Set([...list, ...more, name])].filter((x) => x.length >= 2);
}

function countryOf(names: string[]): string | undefined {
  const keys = names.map(fold);
  const exact = COUNTRIES.find(([k]) => keys.includes(k));
  if (exact) return exact[1];
  const near = COUNTRIES.filter(([k]) => k.length >= 5 && keys.some((x) => x.length >= 5 && x[0] === k[0] && distance(x, k) <= 1));
  return near.length === 1 ? near[0]![1] : undefined;
}

// ---- Soruyu çözme ----

type Case = "gen" | "acc" | "loc" | "";
type Kind = "number" | "length" | "who" | "when" | "where" | "why" | "name" | "use";
interface Rule {
  re: RegExp;
  kind: Kind;
  kase: Case;
  /** Cevap cümlesinde geçmesi gereken kök */
  root?: RegExp;
  /** Konunun kendi maddesinde cevap yoksa birlikte aranacak söz */
  noun?: string;
}

const IS = "(?:ne|nedir|neresi|neresidir|hangisi|hangisidir|hangi sehir|kac|kactir|ne kadar|ne kadardir|kim|kimdir|kac milyon|kac kisi)";
/** Aynı işin "kim yaptı" ve "ne zaman yapıldı" soruları */
const verb = (did: string, done: string, root: RegExp, noun = ""): Rule[] => [
  { re: new RegExp(`^(.+?) (?:kim|kimler) (?:${did})$`), kind: "who", kase: "acc", root, noun },
  { re: new RegExp(`^(.+?) (?:kim|kimler) tarafindan (?:${done})$`), kind: "who", kase: "", root, noun },
  { re: new RegExp(`^(.+?) (?:ne zaman|hangi yil(?:da)?|kac yilinda) (?:${done})$`), kind: "when", kase: "", root, noun },
];
const RULES: Rule[] = [
  { re: new RegExp(`^(.+?) baskenti ${IS}$`), kind: "name", kase: "gen", root: /baskent/ },
  { re: new RegExp(`^(.+?) nufusu ${IS}$`), kind: "number", kase: "gen", root: /nufus/ },
  { re: /^(.+?) kac kisi yasiyor$/, kind: "number", kase: "loc", root: /nufus/ },
  { re: new RegExp(`^(.+?) para birimi ${IS}$`), kind: "name", kase: "gen", root: /para birim/ },
  { re: new RegExp(`^(.+?) (?:resmi )?dili ${IS}$`), kind: "name", kase: "gen", root: /\bdil/ },
  { re: /^(.+?) hangi dil(?:i)? konusul\w*$/, kind: "name", kase: "loc", root: /\bdil/ },
  { re: new RegExp(`^(.+?) (?:yuzolcumu|alani) ${IS}$`), kind: "number", kase: "gen", root: /yuzolcum|kilometrekare|km2|km²/ },
  { re: new RegExp(`^(.+?) (?:yuksekligi|uzunlugu|derinligi|boyu|capi) ${IS}(?: metre| kilometre)?$`), kind: "length", kase: "gen" },
  { re: /^(.+?) (?:kac (?:metre|kilometre|km|santim\w*)(?: \S+)?|ne kadar (?:yuksek|uzun|derin)(?:tir|dur)?)$/, kind: "length", kase: "" },
  { re: /^(.+?) \S+(?:[ae]|[dt][ae]n) (?:ne kadar uzak\w*|kac kilometre uzak\w*)$/, kind: "length", kase: "", root: /uzakli/ },
  { re: /^(.+?) \S+[dt][ae]n kac kat (?:daha )?\S+$/, kind: "number", kase: "", root: /\bkat/ },
  { re: /^(.+?) (?:hangi (?:denize|okyanusa|gole)|nereye) dokul\w*$/, kind: "name", kase: "", root: /dokul/ },
  { re: /^(.+?) (?:saatte kac (?:km|kilometre)|ne kadar hizli|saatte ne kadar)(?: hiz\w*)?(?: \S+)?$/, kind: "number", kase: "", root: /saatte|hiz/ },
  { re: /^(.+?) kac derecede (?:kaynar|donar|erir)$/, kind: "number", kase: "", root: /derece/ },
  { re: /^(.+?) kac \S+ var(?:dir)?$/, kind: "number", kase: "loc" },
  // Cümlede yalnızca bir ad geçmesi yetmez, sorulan iş de geçmeli.
  ...([["kurucusu", /\bkur(?:ucu|ul|du|an|mus)/], ["yazari", /\byaz/], ["yonetmeni", /\byonet/], ["mucidi", /\bmuci|\bicat/], ["ressami", /\bressam|\bresm|\bciz/], ["bestecisi", /\bbeste/], ["yapimcisi", /\byapim/], ["sahibi", /\bsahi[bp]/], ["baskani", /\bbaskan/]] as const).map(([role, root]) => ({ re: new RegExp(`^(.+?) ${role} ${IS}$`), kind: "who" as const, kase: "gen" as const, root })),
  ...verb("fethetti|aldi", "fethedildi|alindi", /feth|fetih|ele gecir/, "fethi"),
  ...verb("icat etti|buldu|kesfetti", "icat edildi|bulundu|kesfedildi", /icat|icad|patent|gelistir|mucit|bulun|buldu|bulus|kesf|kesif/, "icadı"),
  ...verb("yapti|gelistirdi|tasarladi|yaratti|uretti|insa etti|cizdi", "yapildi|gelistirildi|tasarlandi|uretildi|insa edildi|cizildi", /yap|gelistir|tasarla|insa|yarat|ureti|ciz/),
  ...verb("kurdu", "kuruldu", /kurul|kurucu|kurdu|kurmus/, "kuruluşu"),
  ...verb("yazdi|besteledi|yonetti|soyledi", "yazildi|bestelendi|cekildi", /yaz|beste|yonet|soyle/),
  { re: /^(.+?) (?:ne zaman|hangi yil(?:da)?|kac yilinda) (?:cikti|yayinlandi|yayimlandi|basladi|bitti|oldu|gerceklesti|acildi)$/, kind: "when", kase: "", root: /cik|yayin|yayim|basla|bit|son|surum|tarih|yilinda|acil/ },
  { re: /^(.+? (?:fethi|savasi|kurulusu|icadi|ilani|devrimi|muharebesi|antlasmasi|depremi|yangini)) (?:ne zaman|hangi yil(?:da)?|kac yilinda)(?: oldu| yapildi| gerceklesti)?$/, kind: "when", kase: "" },
  { re: /^(.+?) (?:nerede|nerededir|neresi|neresidir|hangi (?:ulkede|kitada|sehirde))$/, kind: "where", kase: "" },
  { re: /^(.+?) (?:neden|niye|nicin) (.+)$/, kind: "why", kase: "" },
  { re: /^(.+?) (?:ne ise yarar|nerede kullanilir|nerelerde kullanilir|ne icin kullanilir|ne yapar)$/, kind: "use", kase: "" },
];

/** Kullanıcının kendi eşyası ve günlük nesneler ansiklopedi sorusu değildir. */
const MINE = /\b(ben|benim|sen|senin|sizin|bizim|bu|su|o|bunlar|bunun|onun|bugun|yarin|dun|simdi|jarvis|velmor|hava\w*|saat|film|filmi|oyun|mac|kac|\w+(?:[iu]m|[iu]n[iu]z))\b/;
const EVERYDAY = /^(kapi|masa|sandalye|kumanda|telefon|anahtar\w*|gozluk\w*|cuzdan\w*|canta\w*|ev|okul|market|tuvalet|kalem|defter|kedi|kopek|ses|muzik|oda|mutfak)$/;

export interface Asked {
  /** Hakkında sorulan şey; olası yalın halleri, en olası olan önce */
  names: string[];
  /** Sorunun kalanı, söylendiği gibi: "başkenti neresi" */
  rest: string;
  rule: Rule;
  /** "Neden" sorusunda açıklanması istenen: "mavi" */
  what?: string;
  /** "Kaç uydusu var" → "uydusu" */
  count?: string;
}

const strip = (text: string) => text.trim().replace(/[.!?…]+$/, "").split(/\s+/).filter((x) => fold(x));
const LEAD = /^(peki|acaba|jarvis|velmor|bana|soyle|sence)$/;

export function factAsked(text: string): Asked | null {
  let tokens = strip(text);
  while (tokens.length > 1 && LEAD.test(fold(tokens[0]!))) tokens = tokens.slice(1);
  if (tokens.length > 1 && /^(acaba|soyle|biliyormusun)$/.test(fold(tokens.at(-1)!))) tokens = tokens.slice(0, -1);
  // "Almanya'nın başkenti" sözünde soru kelimesi söylenmemiştir.
  if (tokens.length > 1 && /^(baskenti|nufusu|yuzolcumu)$/.test(fold(tokens.at(-1)!))) tokens = [...tokens, "ne"];
  if (tokens.length < 2 || tokens.length > 9) return null;
  let w = tokens.map((x) => fold(x).split("'")[0]!);
  // "Kim telefonu icat etti?" → "telefonu kim icat etti"
  if (w[0] === "kim" && w.length > 2 && /(etti|[dt][iu])$/.test(w.at(-1)!)) {
    const size = w.at(-1) === "etti" ? 2 : 1;
    tokens = [...tokens.slice(1, -size), tokens[0]!, ...tokens.slice(-size)];
    w = tokens.map((x) => fold(x).split("'")[0]!);
  }
  const t = tokens.map((x) => fold(x).replace(/'/g, "")).join(" ");
  for (const rule of RULES) {
    const m = rule.re.exec(t);
    if (!m) continue;
    const size = m[1]!.split(" ").length;
    if (size > 5 || MINE.test(m[1]!)) return null;
    if (rule.kind === "where" && size === 1 && EVERYDAY.test(m[1]!)) return null;
    const raw = tokens.slice(0, size).join(" ");
    return {
      names: stems(raw, rule.kase),
      rest: tokens.slice(size).join(" "),
      rule,
      ...(rule.kind === "why" && { what: m[2]! }),
      ...(/kac \\S\+ var/.test(rule.re.source) && { count: fold(tokens.at(-2)!) }),
    };
  }
  return null;
}

interface Top {
  adj: string;
  noun: string;
  where: string;
}
/** "Afrika'nın en uzun nehri hangisi?" */
function topAsked(t: string): Top | null {
  const m = /^(?:(\S+(?: \S+)?) )?en (\S+) (\S+) (?:hangisi|hangisidir|neresi|neresidir|ne|nedir|kim|kimdir)$/.exec(t);
  return m && !/\b(sevdi\w*|iyi|guzel|yakin|son)\b/.test(m[2]!) && !MINE.test(m[1] ?? "") ? { where: m[1] ?? "", adj: m[2]!, noun: m[3]! } : null;
}

// ---- Cevabı bulma ----

const NUMBER = /\d/;
const LENGTH = /\d[\d.,]*\s*(?:m|km|cm|metre\w*|kilometre\w*|santimetre\w*)(?![\p{L}])/iu;
const DATE = /\b(\d{1,2} \p{L}+ )?\d{3,4}\b/u;
const PLACE = /\byer al|\bsinirinda|\bkiyisinda|\bkuruludur|\bulkedir|\bulkesidir|\bsehridir|\bilcesidir|\bilidir|\bbulunan (?:bir )?(?:sehir|ulke|ada|dag|gol|kasaba|il|ilce|yapi|kule)/;
const CAUSE = /\bneden|\bicin\b|\bdolayi|\bsebe[bp]|\bcunku|\bsonucu/;
const USE = /\bkullanil|\byarar|\bsaglar|\byapabil|\bamac|\baracidir|\baygit/;

/** Cümlede, maddenin başlığı dışında bir kişi ya da kurum adı geçiyor mu? */
const names = (sentence: string, title: string) =>
  [...sentence.matchAll(/(?<=[\s(]|^)\p{Lu}[\p{L}]+(?:['’]\p{L}+)?/gu)].some((m) => m.index > 0 && !fold(title).split(/[ ']/).includes(fold(m[0]).split("'")[0]!) && !/^(Dünya|Türk|Bu|Ülke|Oyun|İlk|Ocak|Şubat|Mart|Nisan|Mayıs|Haziran|Temmuz|Ağustos|Eylül|Ekim|Kasım|Aralık)$/u.test(m[0]));

function proof(q: Asked, page: Page): string | undefined {
  const { kind, root } = q.rule;
  const count = q.count ? new RegExp(`\\b${q.count.slice(0, Math.max(3, Math.min(5, q.count.length - 2)))}`) : undefined;
  const why = q.what?.split(" ").map((x) => x.slice(0, Math.max(3, x.length - 3))) ?? [];
  return sentencesOf(page.extract!).find((s) => {
    const t = fold(s);
    if (root && !root.test(t)) return false;
    switch (kind) {
      case "number": return (NUMBER.test(s) || (!!count && /\b(bir|iki|uc|dort|bes|alti|yedi|sekiz|dokuz|on)\b/.test(t))) && (!count || count.test(t));
      case "length": return LENGTH.test(s);
      case "who": return names(s, page.title);
      case "when": return DATE.test(s);
      case "where": return PLACE.test(t);
      case "why": return CAUSE.test(t) && why.every((x) => t.includes(x));
      case "use": return USE.test(t);
      default: return true;
    }
  });
}

/** Cümle kimden söz ettiğini kendisi söylemiyorsa başına maddenin adı eklenir. */
function answerFrom(sentence: string, page: Page): Article {
  const s = brief(sentence, 400);
  const known = fold(page.title).split(/[ ']/).some((x) => x.length > 2 && fold(s).includes(x));
  return { title: page.title, text: known ? s : `${page.title}: ${s}`, url: pageUrl(page, "tr") };
}

/** Değişmeyen bilgilerden cevap; internetsizdir. */
export function commonFact(text: string): string | null {
  const t = strip(text).filter((x, i) => !(i === 0 && LEAD.test(fold(x)))).map((x) => fold(x).replace(/'/g, "")).join(" ").replace(/ (biliyor musun|acaba)$/, "");
  // "Dünyanın en yüksek dağı" sözünde soru kelimesi söylenmemiştir.
  const known = COMMON.find(([re]) => re.test(t) || (/(^| )en \S+/.test(t) && re.test(`${t} hangisi`)));
  if (known) return known[1];
  const whose = /^(.+?) (?:nerenin|neresinin|hangi ulkenin) baskenti(?:dir)?$/.exec(t);
  const where = /^(.+?) (?:hangi ulkede|hangi ulkenin sehri|hangi ulkeye ait)$/.exec(t);
  const country = (whose ?? where) && Object.entries(CAPITALS).find(([, city]) => fold(city) === (whose ?? where)![1])?.[0];
  if (country) return `${CAPITALS[country]}, ${genitive(country)} başkentidir.`;
  const q = factAsked(text);
  if (q?.rule.root?.source === "baskent") {
    const of = countryOf(q.names);
    if (of) return `${genitive(of)} başkenti ${isIt(CAPITALS[of]!)}.`;
  }
  return null;
}

/** Sorunun cevabını içeren cümle; kanıt yoksa `null`. Soru başına en çok birkaç istek atılır. */
export async function factOf(text: string, get: Fetcher): Promise<Article | null> {
  const t = strip(text).map((x) => fold(x).replace(/'/g, "")).join(" ").replace(/^(peki|acaba) /, "");
  const top = topAsked(t);
  if (top) {
    const pages = await pagesFor({ generator: "search", gsrsearch: `${top.where} en ${top.adj} ${top.noun}`.trim(), gsrlimit: "5" }, "tr", get, 6);
    const claim = new RegExp(`\\ben ${top.adj.slice(0, 5)}\\w*(?: \\w+){0,2} ${top.noun.slice(0, Math.max(3, Math.min(5, top.noun.length - 1)))}`);
    for (const page of pages) {
      const s = sentencesOf(page.extract!).find((x) => {
        const f = fold(x);
        return claim.test(f) && !/\b(degil\w*|biri\w*|ikinci|ucuncu|sonra)\b/.test(f) && (!top.where || f.includes(top.where.slice(0, 4)));
      });
      if (s) return answerFrom(s, page);
    }
    return null;
  }
  const q = factAsked(text);
  if (!q) return null;
  const country = countryOf(q.names);
  for (const name of country ? [country] : q.names.slice(0, 2)) {
    const page = (await pagesFor({ generator: "prefixsearch", gpssearch: name, gpslimit: "1" }, "tr", get, 10))[0];
    const s = page && proof(q, page);
    if (s) return answerFrom(s, page);
  }
  if (!q.rule.noun && q.rule.kind !== "why" && q.rule.kind !== "who") return null;
  const search = [country ?? q.names[0], q.rule.noun || q.what].filter(Boolean).join(" ");
  for (const page of (await pagesFor({ generator: "search", gsrsearch: search, gsrlimit: "3" }, "tr", get, 8)).slice(0, 3)) {
    const about = fold(`${page.title} ${page.extract!.slice(0, 200)}`);
    const s = about.includes(fold(q.names[0]!).slice(0, 5)) && proof(q, page);
    if (s) return answerFrom(s, page);
  }
  return null;
}

// ---- Başka yerde saat ----

/** "New York'ta saat kaç?" → "New York" */
export function clockAsked(text: string): string | null {
  const tokens = strip(text).filter((x, i) => !(i === 0 && LEAD.test(fold(x))) && !/^(su|an|simdi)$/.test(fold(x)));
  const t = tokens.map((x) => fold(x).replace(/'/g, "")).join(" ");
  const m = /^(?:saat )?(.+[dt][ae])(?: saat)?(?: kac)?(?: oldu)?$/.exec(t);
  if (!m || !/\bsaat\b/.test(t) || !/\bkac\b/.test(t)) return null;
  const place = tokens.filter((x) => !/^(saat|kac|oldu)$/.test(fold(x)));
  if (place.length > 3 || /\d/.test(place.join(""))) return null;
  const name = stems(place.join(" "), "loc")[0]!;
  const country = countryOf([name]);
  return country ? (/^(Amerika|ABD)/.test(country) ? "New York" : country === "Avustralya" ? "Sidney" : CAPITALS[country]!) : name.split(" ").map((x) => x.charAt(0).toLocaleUpperCase("tr") + x.slice(1)).join(" ");
}

export async function clockOf(place: string, get: Fetcher, now: Date): Promise<string | null> {
  const q = new URLSearchParams({ name: place, count: "1", language: "tr", format: "json" });
  const found = JSON.parse(await get(`https://geocoding-api.open-meteo.com/v1/search?${q}`))?.results?.[0];
  if (typeof found?.timezone !== "string" || typeof found.name !== "string") return null;
  return `${inPlace(found.name)} saat ${now.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: found.timezone })}`;
}
