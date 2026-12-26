import { clockIn, dayIn } from "./reckon";
import { fold } from "./text";

/**
 * Ağızla söylenen masaüstü isteklerini, ait oldukları dosyanın tanıdığı kısa söze çevirir: "tamam yeter, fareyi bana geri ver" → "pilotu kapat",
 * "cuma ödevi teslim edicem, haber ver" → "cuma ödevi teslim etmek hatırlat". Cümle virgülden bölünmeden önce bakılır. Uymuyorsa `null`.
 */
const RULES: [RegExp, string][] = [
  // Pilot
  [/^(?=.*\b(?:mouse|fare|fareyi|imlec|imleci|kontrol|bilgisayari|programi|ekrani|direksiyon)\b)(?=.*\b(?:sende olsun|sana (?:birak\w*|ver\w*)|sen (?:kullan\w*|yonet\w*|kontrol et\w*|al|devral)|devral(?:sana|ir misin)?)\b)(?!.*\b(?:geri|ben|bana ver)\b).*$/, "pilotu aç"],
  [/^(?=.*\b(?:mouse|mouseu|fare|fareyi|imleci|kontrolu|kumandayi|direksiyonu)\b)(?=.*\b(?:bana (?:geri )?(?:ver\w*|birak\w*)|geri (?:ver\w*|al\w*|birak\w*)|birak|ben (?:kullan|al|devral)\w*)\b).*$|^(?:.* )?ben devral(?:iyorum|dim|ayim)\b.*$|^(?:.* )?kendin kullanmayi (?:kes|birak)\w*$/, "pilotu kapat"],
  [/^(?:tamam |yeter |artik )*pilot\w*(?: modu\w*)? (?:cik\w*|yeter|kapan\w*|dur\w*|kapat\w*|birak\w*)(?: artik| yeter| ya)*$/, "pilotu kapat"],
  // Ekran
  [/^(?!.*\b(?:pano\w*|kopyala\w*)\b)(?:.* )?(?:surada|surda|burada|burda|suradaki|surdaki|ekrandaki|ekranimdaki|onumdeki|ekranda|sayfada|sayfadaki)(?: ne)? (?:yazan\w*|yazi\w*|metni|metin)(?: seyi| yaziyi)?(?: (?:bana|bi|bir|sesli|yuksek sesle))* oku\w*(?: m[iu]s[iu]n)?$/, "ekranı oku"],
  [/^(?:su |bu |acik |acik olan |onumdeki |ekrandaki |ekranimdaki )+(?:sayfa|yazi|haber|makale|metin|pencere|site|belge|mail|metn|ekran)(?:yi|i|ini|ni|u|si)?(?: (?:bana|bi|bir|kisaca|hizlica))* (?:ozetle\w*|ozet (?:gec|cikar)\w*|ozetini (?:cikar|ver|gec)\w*)(?: m[iu]s[iu]n)?(?: ya| hele)*$/, "sayfayı özetle"],
  [/^(?:.* )?(?:su|bu|onumdeki|ekrandaki) (?:yazi|yazida|metin|metinde|sayfa|sayfada|mail|mailde|mesaj|mesajda|pencere|ekran|ekranda) ne (?:diyo\w*|yaziyo\w*|anlatiyo\w*|hakkinda)$/, "ekranda ne yazıyor"],
  [/^(?:.* )?(?:onumdeki|ekrandaki|ekranimdaki|acik olan|onumde acik olan) (?:pencere|sayfa|ekran|sey|program|yazi)\w*(?: (?:bi|bir))? (?:bak\w*|goz at\w*)$/, "ekranda ne var"],
  [/^(?:ben )?(?:su an |simdi )?(?:ben )?ne(?:ye|yi)? (?:bakiyorum|goruyorum|goruyosun|goruyorsun)(?: ben| ekranda| ekranimda)?$|^ekran(?:da|imda)(?: su an)? (?:ne|neler) (?:var|goruyo\w*|yaziyo\w*|acik)$|^ekranima bak(?:ip|\w*)(?: .+)?$|^(?:su an |simdi )?(?:karsimda|onumde) (?:ne|neler) (?:var|acik)(?: su an| simdi| ya)*$/, "ekranda ne var"],
  // Kısa ve dağınık yazılanlar
  [/^(?:suna|buna|sunu|bi|bir) (?:bi |bir )?bak (.+)$/, "$1"],
  [/^(?:ekrani?|parlakligi) (?:biraz |az )?(?:los|karanlik|karart\w*)(?: yap\w*| et\w*)?$/, "parlaklığı kıs"],
  [/^(?:bana )?(?:bi |bir )?hesap makin[ae]s?\w* (?:lazim|gerek\w*)(?: .+)?$/, "hesap makinesini aç"],
  [/^(?:gorusuruz|konusuruz|gorusmek uzere) (?:sonra|yarin|o zaman)$/, "sonra görüşürüz"],
  [/^(?:bana )?(?:bi |bir )?(?!.*\b(?:adi|adini|ismini)\b)((?:\S+ )?(?:dizisi|filmi|film|dizi|oyun|kitap|kitabi|oyunu)) soyle$/, "bana bir $1 öner"],
  [/^(ocak|subat|mart|nisan|mayis|haziran|temmuz|agustos|eylul|ekim|kasim|aralik) (\d{1,2}) ((?:hangi|ne) gun\w*.*)$/, "$2 $1 $3"],
  [/^(?:cok (?:bagir|yuksek|gurult)\w* |sesi? cok (?:yuksek|fazla)\w* )?(?:biraz |az )?(?:daha )?kis\w{0,3}(?: sunu| biraz| az| daha| lutfen)*$/, "sesi biraz kıs"],
  [/^(?:(?:hic |iyi )?(?:duyamiyo\w*|duyulmuyo\w*|duymuyo\w*) )(?:biraz )?(?:sesi )?(?:daha )?(?:yukselt\w*|ac\w*|artir\w*)?$/, "sesi yükselt"],
  [/^sesi? (ac|kis|yukselt|artir|azalt) (?:biraz|az|bi tik|bir tik)(?: daha)?$/, "sesi biraz $1"],
  [/^(?:muzigi?|muzik|sarkiyi?) (?:kes|sustur|kapa)(?:sene|ar misin|er misin)?$/, "müziği durdur"],
  [/^ekrani? (?:cok|fazla|asiri) parlak\w* (?:kis|azalt|dusur)\w*$/, "parlaklığı azalt"],
  [/^ekrani? kapat\w*$/, "ekranları kapat"],
  [/^(?:bana )?komik (?:bi |bir )?sey\w* (?:soyle|anlat)\w*$/, "fıkra anlat"],
  [/^(?:senin )?adin ne(?:ydi)? (?:senin|ki|ya)$/, "adın ne"],
  [/^(?:bugun )?tarih (?:ne|kac)(?: bugun)?$/, "bugünün tarihi ne"],
  [/^kac (?:saniye|dakika) gec(?:ti|mis)$/, "kronometre kaç"],
  [/^(?:neyse |hadi |tamam )+(gorusuruz|hosca ?kal|bay bay)(?: b[ay]y*e?)?$/, "$1"],
  [/^(?:bana )?hatirlatma (?:koy|kur|ekle) (.+)$/, "$1 hatırlat"],
  // Hatırlatmalar
  [/^(?:bana )?(?:neleri|neyi|ne) hatirlat\w+(?: bana| acaba)?$|^(?:hic )?(?:kurulu |kurdugum )?hatirlatma(?:m|lar|larim)? (?:var mi|neler|neydi|nelerdi)(?: hic| benim| ya| su an)*$|^(?:hangi|ne) hatirlatmalar\w*(?: var\w*)?$/, "hatırlatmalarım neler"],
  [/^(.+?) hatirlatma(?: artik)(?: .+)?$|^artik (.+?) hatirlatma$/, "$1$2 hatırlatmasını sil"],
  [/^(.+?)(?:i|yi|u|yu|si|sini)? hatirlat(?:mana|maya|mani|mak) (?:gerek|gerekmiyo\w*|luzum|istemiyorum)\b.*$/, "$1 hatırlatmasını sil"],
  // Özet, bakım, pano
  [/^(?:gunaydin )(?:.* )?(?:bugun (?:neler|ne) (?:var|oluyo\w*|yapiyo\w*)|gunum\w* (?:nasil|ozet\w*|anlat\w*)|ozet\w*|anlat\w*).*$|^(?:bana )?(?:bugun\w*|gun\w*) (?:bi |bir )?(?:ozetle\w*|ozet gec\w*|ozetini gec\w*)(?: m[iu]s[iu]n)?$|^bugun (?:beni )?(?:neler|ne) bekliyo\w*$/, "sabah özeti"],
  [/^(?:.* )?(?:disk|diskim|hafiza|depolama|c diski|bilgisayar|bilgisayarim) (?:dol\w*|sis\w*|tikli\w*)(?: .*)?$|^(?:.* )?(?:yer ac(?:alim|sana|ar misin|abilir misin)|diskte yer ac\w*)$|^(?:disk\w*|bilgisayar\w*) ne kadar (?:bos )?yer (?:kal\w*|var)(?: ya)?$/, "bilgisayar bakımı"],
  [/^bilgisayar(?:im)? acil(?:irken|inca|diginda) (?:(?:kendiliginden|otomatik) )?(?:neler|ne) (?:acil|calis|basl)\w*(?: .+)?$/, "başlangıçta ne açılıyor"],
  [/^(?:ram|rami|bellek|bellegi|hafizayi) (?:en cok )?(?:ne|kim|hangi program|neler) (?:yiyo|kullaniyo|dolduruyo|harciyo)\w*$/, "belleği ne dolduruyor"],
  [/^(?:az once |demin |son )?kopyaladigim\w*(?: sey\w*| yazi\w*)? (?:oku\w*|neydi|ne)(?: m[iu]s[iu]n)?$/, "kopyaladığımı oku"],
  [/^(?:en )?(?:son )?(?:panoda|panomda|kopyaladigim\w*) (?:ne|neler) (?:kal\w*|vardi|yaziyo\w*|varmis|var)$|^(?:en )?son ne kopyala\w*$/, "panoda ne var"],
  // Yüzen küre
  [/^(?=.*\b(?:kure\w*|yuzen \w+|yuvarlak (?:sey|top|simge)\w*)\b)(?=.*\b(?:kaldir\w*|gizle\w*|kapat\w*|gitsin|sakla\w*|yok et)\b).*$/, "küreyi gizle"],
  [/^(?=.*\b(?:kureyi|kuren|kure|yuzen (?:kure|top|yuvarlak|sey)|yuvarlak (?:sey|top|simge)\w*)\b)(?=.*\b(?:gelsin|getir\w*|goster\w*|geri gel\w*|ac|acsana|cikar\w*|nerede|nereye)\b).*$/, "küreyi göster"],
];
/** Küre sözünün başka anlamı: "yer küre", "yarım küre", "küre hacmi" */
const NOT_ORB = /\b(?:yer|yari|yarim|dunya|hacmi?|alani?|3d|modeli?\w*|kar) ?kure|\bkure\w* (?:hacmi|alani|nedir|formulu|modeli\w*)|\bkuresel/;

/** Hatırlatma istediğini başka türlü söyleyen sonlar */
const REMIND_END = /[\s,]+(?:(?:bana|beni|bi|bir|sen|tut\s+da)\s+)*(?:unutturma|(?:aklıma|aklima)\s+(?:sok|getir)\S*|haber\s+ver(?:ir\s+misin|irsin|sene)?|dürt(?:ersin|er\s+misin|sene)?(?:\s+beni)?|uyar(?:ırsın|ır\s+mısın|sana)?(?:\s+beni)?|söyle(?:rsin|r\s+misin)?|hatırlat(?:ırsın|ır\s+mısın|sana|ıver)?(?:\s+bana)?|(?:aklında|aklinda)\s+(?:tut|olsun)(?:\s+(?:da|ve)\s+(?:uyar|söyle|haber\s+ver|hatırlat)\S*)?)(?:\s+(?:bana|beni|lütfen|tamam\s+mı|olur\s+mu|ya))*[.!?]*$/iu;
const HARD: Record<string, string> = { d: "t" };
/** "teslim edicem" → "teslim etmek", "ilacımı içmem lazım" → "ilacımı içmek" */
export function chore(said: string): string {
  let s = said.trim().replace(/[\s,]+$/, "").replace(/\s+(?:var|olacak|olucak)$/iu, "");
  s = s.replace(/\s+(?:lazım|lazim|gerek|gerekiyor|gerekiyo|şart)$/iu, "").replace(/(\p{L}+m)([ae])m$/iu, "$1$2k");
  const will = /^(.*?)(\p{L}{2,}?)(?:y?[ae]ca[ğg][ıi]m|y?ece[ğg]im|y?[ıiuüae]c[ae]m)$/iu.exec(s);
  if (will) {
    const root = will[2]!.replace(/^(e|gi)d$/i, (_, a: string) => a + HARD.d);
    const vowel = [...root.toLocaleLowerCase("tr")].filter((c) => "aeıioöuü".includes(c)).at(-1) ?? "e";
    s = `${will[1]}${root}m${"aıou".includes(vowel) ? "a" : "e"}k`;
  }
  return s;
}

/** "Yarım saat sonra bana çamaşırları as de" */
const TELL_ME = /^(.+?\s+sonra|.+?['’]?(?:de|da|te|ta))\s+bana\s+(.+?)\s+de(?:rsin|r\s+misin|sene)?[.!?]*$/iu;

export function loosely(text: string, now = new Date()): string | null {
  const t = fold(text).replace(/\b(?:bi|bir) (?=(?:bak|goz|oku|ozet|anlat|tikla|bas|cift|sag)\w*)/g, "").replace(/\s+/g, " ").trim();
  const words = t.split(" ").length;
  if (words > 16 || words < 2) return null;
  if (!NOT_ORB.test(t)) {
    const hit = RULES.find(([re]) => re.test(t));
    if (hit) return t.replace(...hit);
  }
  // "Şu Kaydet'e bi tıklar mısın": düğmenin adı kullanıcının yazdığı gibi kalır.
  const click = /^(?:şu|bu|şuradaki|ordaki|oradaki)?\s*(.+?)\s+(?:bi|bir)\s+((?:çift\s+|sağ\s+)?(?:tıkla|bas)\S*(?:\s+m[ıiuü]s[ıiuü]n)?)[.!?]*$/iu.exec(text.trim());
  if (click) return `${click[1]} ${click[2]}`;

  // "YouTube'da Tarkan şarkıları": arama ya da çalma isteğinin fiili yazılmamış
  const seek = /^(you ?tube|spotify|google)['’]?((?:da|de|ta|te|dan|den|tan|ten))\s+(.+?)[.!]*$/iu.exec(text.trim());
  if (seek && /(?:sarki|video|film|fragman|dizi|klip|muzi[kg]|belgesel|resim|tarif)\w*$/.test(fold(seek[3]!))) return `${seek[1]}'${seek[2]} ${seek[3]} ara`;
  const raw = text.trim().replace(/[.!?]+$/, "");
  const turn = (re: RegExp, to: string): string | null => (re.test(raw) ? raw.replace(re, to) : null);
  const turned =
    // "Klasik müzik aç YouTube'dan"
    turn(/^(.+?) (?:aç|ac|ara|çal|cal) (you ?tube|spotify|google)['’]?(?:d[ae]n?|t[ae]n?)$/iu, "$2'da $1 ara") ??
    turn(/^(?:nette|netten|webde) (.+) (?:ara\S*|bul\S*)$/iu, "Google'da $1 ara") ??
    // "Açar mısın Discord'u"
    turn(/^(aç|ac|kapat|başlat|baslat)(?:[ae]?r ?m[ıi]s[ıi]n|[ae]bilir ?misin|s[ae]n[ae]) (\S+)$/iu, "$2 $1") ??
    // "Resim çizeceğim, Paint'i başlat": önce niyet, sonra istek
    turn(/^(?:\S+ ){1,2}?\S*(?:[ae]ca[ğg][ıi]m|[ae]ce[ğg]im|[ıiuü]?c[ae]m) (\S+(?: \S+){0,2} (?:aç|ac|başlat|baslat))$/iu, "$1") ??
    // "Ders çalışacağım, modu aç" → "ders modunu aç"
    turn(/^(ders|oyun|spor|film|uyku|kitap) \S*(?:[ae]ca[ğg][ıi]m|[ae]ce[ğg]im|[ıiuü]?c[ae]m) mod\S* (aç|ac|başlat|baslat)$/iu, "$1 modunu $2") ??
    turn(/^(.{6,}?) (?:unutma|aklında tut|aklinda tut) (?:bunu|sakın|sakin)$/iu, "Şunu hatırla: $1") ??
    // "Makarna için 8 dk kur"
    turn(/^(?:.+ (?:için|icin) )?(\d+ (?:dk|dakika|sn|saniye|saat)) (?:kur|tut|say)$/iu, "$1 sayaç kur") ??
    turn(/^(.*?)(\d) ?((?:d|t)[ae]) uyand[ıi]r beni$/iu, "$1$2'$3 beni uyandır") ??
    turn(/^(.+) uyand[ıi]r beni$/iu, "$1 beni uyandır") ??
    turn(/^(?:alarm|alarmı|alarmi) (?:saat )?(\d{1,2}(?:[.:]\d{2})?)['’ ]?(?:y[ae]|[ae]) kur$/iu, "$1'e alarm kur") ??
    // "600'ü 4'e böl", "saat 18 30'da"
    turn(/^(\d+)(?:['’ ]?(?:lira\S*|euro\S*|dolar\S*|[ıiuü]|y[ıiuü]))? (\d+)['’ ]?(?:y?[ae]) (?:böl|bol)$/iu, "$1 bölü $2") ??
    turn(/\bsaat (\d{1,2}) ([0-5]\d)(?=['’ ]?[dt][ae]\b)/iu, "saat $1:$2") ??
    turn(/^(you ?tube|google|spotify) (d[ae]n?|t[ae]n?) (?=\S)/iu, "$1'$2 ") ??
    turn(/\b(saat \d{1,2}(?::\d\d)?) (d[ae]|t[ae]) /iu, "$1'$2 ");
  if (turned) return turned;
  // "20 dk sonra fırına bak de"
  const later = /^(\d+\s*\p{L}+\s+sonra)\s+(\p{L}.*?)\s+de$/iu.exec(text.trim());
  if (later && !/^bana\b/i.test(later[2]!)) return `${later[1]} ${later[2]!.split(" ").length > 1 ? `“${later[2]}”` : later[2]} hatırlat`;

  if (/\b(?:hatirlatma\w*|ne zaman|kac)\b/.test(t)) return null;
  const told = TELL_ME.exec(text.trim());
  if (told && /\d|sonra|yarim|bucuk/.test(fold(told[1]!)) && (clockIn(told[1]!) || /sonra$/i.test(told[1]!))) return `${told[1]} ${told[2]!.split(" ").length > 1 ? "“" + told[2] + "”" : told[2]} hatırlat`;
  const end = REMIND_END.exec(text.trim());
  if (!end) return null;
  const rest = text.trim().slice(0, end.index);
  // Gün ya da saat yoksa ve söz "hatırlat" değilse istek hatırlatma sayılmaz: "Bana bir şey söyle".
  if (!(dayIn(rest, now) || clockIn(rest)) || rest.split(/\s+/).length < 3) return null;
  // "Yağmur yağarsa haber ver": koşul izlenemez, hatırlatma da değildir.
  if (/(?:sa|se)$/.test(fold(rest)) || /\b(?:eger|olursa)\b/.test(fold(rest))) return null;
  if (/\b(?:mi|mu|ne|neler|kac|nasil|kim|nerede)\b/.test(fold(rest))) return null;
  const what = chore(rest);
  // "Yarın hava durumunu söyle" bugünkü bir sorudur; saatli ya da yapılacak bir iş varsa hatırlatmadır.
  if (/söyle/i.test(end[0]) && !clockIn(rest) && what === rest.trim()) return null;
  return /hat[ıi]rlat/i.test(end[0]) && !/^\s*,/.test(end[0]) && what === rest.replace(/[\s,]+$/, "") ? null : `${what} hatırlat`;
}
