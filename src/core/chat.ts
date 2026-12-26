import { kinOf, toYou } from "./about";
import { keyOf } from "./facts";
import { factAsked } from "./ask";
import { lifeAsked } from "./knowledge";
import { wishLike } from "./split";
import type { Talk } from "./talk";
import { fold } from "./text";

/**
 * Claude olmadan gündelik sohbet: duygular, günün olayları, Velmor'un kendisi, bilmece ve kısa bilgiler.
 * Aynı konuda söz tekrarlanırsa başka bir cevap verilir (`talk.used`).
 */

/** Velmor'un sorduğu ve cevabını beklediği soru. Sıradaki söz kendi başına bir istek değilse buna cevap sayılır. */
export type Expect =
  /** "Neyi açayım?" → "Spotify" sözü "Spotify aç" olur */
  | { kind: "fill"; before: string; after: string }
  /** "En sevdiğiniz renk nedir?" → "mavi" sözü "En sevdiğim renk mavi" diye hafızaya yazılır */
  | { kind: "fact"; what: string }
  /** "En sevdiğim yemek mantı" → "yok, lahmacun aslında" sözü kaydı düzeltir */
  | { kind: "amend"; what: string }
  /** "Hangi dersten?" → tarihi yazılmış işe ders adı eklenir */
  | { kind: "subject"; note: string }
  | { kind: "riddle"; answer: RegExp; say: string; hint: string; tries: number }
  /** "Ne oldu, anlatın" → ne denirse dinlenir */
  | { kind: "tell" };

interface Said {
  say: string;
  /** "evet" denince söylenmiş gibi yapılacak istek */
  offer?: string;
  expects?: Expect;
}
type Line = string | Said;

export interface ChatContext {
  talk: Talk;
  honorific: string;
  notes: string[];
  random: () => number;
  /** Velmor'un son sözü */
  last?: string;
}

/** Listeden bu oturumda söylenmemiş bir şey seçer; hepsi söylendiyse baştan başlar. */
export function pick<T>(list: T[], talk: Talk, random: () => number, id: (x: T) => string = String): T {
  let left = list.filter((x) => !talk.used.has(id(x)));
  if (!left.length) {
    list.forEach((x) => talk.used.delete(id(x)));
    left = list;
  }
  const chosen = left[Math.floor(random() * left.length)]!;
  talk.used.add(id(chosen));
  return chosen;
}

/** Hitabı ilk cümleye ekler: "Buna sevindim. Neler yaptınız?" → "Buna sevindim, efendim. Neler yaptınız?" */
export function address(text: string, honorific: string): string {
  const m = /^(.+?)([.!?])(\s.+)?$/su.exec(text);
  const rest = m?.[3] ?? "";
  return `${m ? m[1] : text}${honorific ? `, ${honorific}` : ""}${m ? m[2] : "."}${rest && !/[.!?…]$/.test(rest) ? `${rest}.` : rest}`;
}

const lineId = (x: Line) => (typeof x === "string" ? x : x.say);

/** Seçilen cevabı söyler; önerisi ya da sorusu varsa aklında tutar. */
export function tell(list: Line[], c: ChatContext): string {
  const line = pick(list, c.talk, c.random, lineId);
  const { say, offer, expects }: Said = typeof line === "string" ? { say: line } : line;
  c.talk.offer = offer ? { kind: "do", text: offer } : undefined;
  c.talk.expects = expects;
  return address(say, c.honorific);
}

const TELL: Expect = { kind: "tell" };
const REST = "10 dakikalık sayaç kur";

/** Önce gelen kural kazanır. Sözler `fold` edilmiş metinle karşılaştırılır. */
const RULES: [RegExp, Line[]][] = [
  // ---- Selam ve hal hatır ----
  [/^(naber|ne haber|n'?aber|nbr|nasil gidiyor|ne var ne yok)( ya| kanka| jarvis| velmor)?$/, ["Her şey yolunda, siz nasılsınız?", "Nöbetteyim ve her şey yolunda. Sizde neler var?", "Burada her şey yolunda. Sizin gününüz nasıl gidiyor?"]],
  [/^(nasilsin|nslsn|nasilsn|iyi misin|keyifler nasil|sen nasilsin)( bugun| bu aksam| jarvis| velmor| sen| ya)*$/, ["Tüm sistemler kusursuz çalışıyor, teşekkür ederim. Siz nasılsınız?", "Gayet iyiyim, sorduğunuz için teşekkür ederim. Sizin gününüz nasıl geçti?", "İyiyim; işlemcim serin, keyfim yerinde. Ya siz?"]],
  [/^(ben )?(de )?(cok )?(iyiyim|iyi|harikayim|fena degilim|idare eder|bomba gibiyim|super|gayet iyiyim|iyidir)( sen nasilsin| ya sen| senden| sen| sizden| senin nasil gidiyor)$/, ["Buna sevindim. Ben de gayet iyiyim, teşekkür ederim", "Ne güzel. Bende de her şey yolunda"]],
  [/^(ben )?(de )?(cok )?(iyiyim|harikayim|fena degilim|bomba gibiyim|gayet iyiyim|iyidir)( tesekkurler| tesekkur ederim| sagol)?$/, ["Buna sevindim. Bir isteğiniz olursa buradayım", "Ne güzel, böyle devam etmesine sevinirim", "Buna sevindim. Bugün neler yaptınız?"]],
  [/^(idare eder|eh iste|soyle boyle|oyle iste|ayni|ne iyi ne kotu)$/, [{ say: "Orta karar bir gün demek. Aklınıza takılan bir şey varsa anlatın, dinliyorum", expects: TELL }, { say: "Biraz neşe katalım mı? İsterseniz bir fıkra anlatayım", offer: "fıkra anlat" }]],
  [/^(ne yapiyorsun|napiyorsun|napiyon|ne yapiyosun|neyle mesgulsun)( su an| simdi)?$/, ["Sizi dinliyor ve sistemleri kolluyorum", "Bekliyordum. Bir göreviniz varsa hazırım", "Sessizce nöbet tutuyorum. Sizin için ne yapabilirim?"]],
  [/^(ben )?(geldim|dondum|eve geldim|eve dondum|buradayim|okuldan geldim|isten geldim|uyandim)$/, [{ say: "Hoş geldiniz. Gününüz nasıl geçti?", expects: TELL }, { say: "Tekrar hoş geldiniz. Sizi bekliyordum" }]],
  [/^(orada misin|beni duyuyor musun|duyuyor musun|burada misin|uyaniq misin|orda misin)$/, ["Buradayım, sizi dinliyorum", "Her zaman. Buyurun"]],
  [/^(ben )?(cikiyorum|ciktim|gidiyorum|gidecegim|kactim|kacmam lazim|cikmam lazim|gitmem lazim|gitmem gerek)( artik| simdi)?( gorusuruz| hosca ?kal| bay bay| bye)?$|\S gorusuruz$/, ["Güle güle, dikkatli gidin. Ben buradayım", "Görüşmek üzere. İyi vakit geçirin"]],
  [/^(gorusuruz|hosca ?kal|bay bay|bye|kendine iyi bak|ben kacar|sonra gorusuruz|allaha ismarladik|hadi bay)$/, ["Görüşmek üzere. İhtiyacınız olursa buradayım", "Kendinize iyi bakın. Ben buralardayım"]],
  [/^(iyi geceler )?(ben )?(yatiyorum|uyuyorum|yatmaya gidiyorum|uyumaya gidiyorum|yatacagim|uyuyacagim)( artik| simdi)?( iyi geceler)?$/, ["İyi geceler. Tatlı rüyalar, nöbet bende", "İyi uykular. Bir şey olursa seslenmeniz yeterli"]],
  [/^(iyi|mutlu) (haftasonlari|hafta sonlari|bayramlar|seneler|yillar|noeller|tatiller)$|^bayramin(iz)? (kutlu|mubarek) olsun$|^(yeni yilin|yilbasin)(iz)? kutlu olsun$/, ["Size de. Sağlık ve bol neşe dilerim", "Teşekkür ederim, sizin de öyle geçsin"]],
  [/^(sen )?(kimin icin calisiyorsun|kime calisiyorsun|patronun kim|kimin asistanisin)$/, ["Sizin için. İşinizi kolaylaştırmak tek görevim", "Yalnızca sizin için. Kayıtlarınız da bu cihazda durur"]],
  [/^(sana guvenebilir miyim|sana guveneyim mi|guvenilir misin)$/, ["Elimden geleni yaparım ama yanılabilirim. Bilmediğimi söylerim, önemli konularda bir de siz bakın"]],
  [/^(bana guveniyor musun|bana guvenebilir misin)$/, ["Elbette. Yine de silmek ya da kapatmak gibi işleri size bir kez sorarım"]],
  [/^kolay gelsin$/, ["Teşekkür ederim, size de"]],
  [/^(eline saglik|ellerine saglik|emegine saglik)$/, ["Afiyet olsun demek isterdim ama ben yalnızca düğmelere bastım. Teşekkür ederim", "Teşekkür ederim, görevimdi"]],
  [/^gecmis olsun$/, ["Teşekkür ederim. Benim sistemler iyi, ama nezaketinizi not ettim"]],

  [/\bnoel arifesi\b|\b(bugun|bu aksam|bu gece) (noel|yilbasi|bayram|arife)\b/, [{ say: "Evet, güzel bir akşam olsun. Bu akşam için planınız var mı?", expects: TELL }]],
  // ---- Teşekkür, övgü, sitem ----
  [/^(cok |peki |tamam )?(eyvallah|sagol|sag ol|tesekkurler|tsk) (cok )?(sag ol|sagol|tesekkurler|tesekkur ederim|eyvallah)( cok)?$/, ["Rica ederim", "Ne demek, görevim"]],
  [/^((cok |peki |tamam )?(tesekkur ederim|tesekkurler|sagol|sag ol|eyvallah|tsk|tesekkur|tskler|saol)( cok| ya| jarvis| velmor)?( (cok |her sey icin )?(tesekkurler|tesekkur ederim|sagol))?)$|^(cok|her sey icin|yardimin icin) (tesekkur\w*( ederim)?|sagol|sag ol)( jarvis| velmor)?$/, ["Rica ederim", "Ne demek, görevim", "Her zaman"]],
  [/^(sen )?(cok |gercekten |bayagi )?(harikasin|supersin|muhtesemsin|mukemmelsin|cok iyisin|iyisin|efsanesin|zekisin|akillisin|bir tanesin|kralsin|tatlisin|komiksin)( ya| be| jarvis| velmor)?$|^(aferin|bravo|helal( olsun)?|iyi is|guzel is|cok iyi|tebrikler)( sana| ya| jarvis| velmor)?$/, ["Teşekkür ederim, elimden geleni yapıyorum", "Teşekkür ederim. Böyle sözler devreleri ısıtıyor", "Naziksiniz, teşekkür ederim. Yine de övgünün yarısı sizin"]],
  [/\b(aptal(sin)?|salak(sin)?|gerizekali(sin)?|kotusun|ise yaramaz(sin)?|ise yaramiyorsun|hic zeki degilsin|beceriksiz(sin)?|berbatsin|sacmaliyorsun|sacmaladin|nefret ediyorum senden|senden nefret ediyorum)\b/, ["Kusurlarım için özür dilerim. Neyi yanlış yaptığımı söylerseniz telafi ederim", "Haklı olabilirsiniz, özür dilerim. Ne yapmamı istediğinizi bir daha söyler misiniz?"]],
  [/^(ozur dilerim|kusura bakma|pardon|affedersin|sorry)( jarvis| velmor)?$/, ["Hiç önemli değil", "Rica ederim, unuttum bile"]],
  [/\byalan (soyluyorsun|soyledin|soyleme|bu)\b|\b(yalancisin|uyduruyorsun|uydurdun|yaniliyorsun|yanildin|yanlis (soyledin|soyluyorsun|biliyorsun|bilgi))\b|^(hayir )?bu (yanlis|dogru degil)$|^(hayir )?(yanlis|dogru degil)$/, ["Bilerek yanlış söylemem ama yanılmış olabilirim, özür dilerim. Doğrusu neydi?", { say: "Özür dilerim, bir yanlışım olmuş. Doğrusunu söylerseniz ona göre düzeltirim" }]],
  [/^(haklisin|dogru( soyluyorsun)?|dogru diyorsun|katiliyorum|aynen( oyle)?|kesinlikle|evet haklisin|bence de)$/, ["Teşekkür ederim. Aynı fikirde olmamıza sevindim", "Anlaştığımıza sevindim"]],
  [/^(hayir )?(onu|bunu|oyle)( bir sey)? (sormadim|demedim|istemedim|kastetmedim|soylemedim)$|^(beni )?yanlis (anladin|anliyorsun)$|^(hayir )?(o|bu) degil$|^alakasi yok$|^ne alaka(si var)?$/, [{ say: "Özür dilerim, yanlış anlamışım. Ne sorduğunuzu bir daha söyler misiniz?" }, { say: "Kusura bakmayın. Başka türlü söylerseniz bu kez yakalarım" }]],
  [/^(yok bir ?sey|hic|hicbir ?sey|bosver|onemli degil|neyse|bos ver|hic bir sey)$/, ["Peki. Bir şey olursa buradayım", "Nasıl isterseniz. Aklınıza gelirse söylersiniz"]],
  [/^(tamam|peki|tamamdir|oldu|anladim|ok|okey|okay|olur|iyi|guzel|super|harika|hmm+|hm+)( o zaman| tamam| jarvis| velmor| peki)?$/, ["Peki. Başka bir isteğiniz olursa buradayım", "Güzel. Sizi dinliyorum"]],
  [/^(hayir|yok|istemez|gerek yok)( tesekkurler| sagol| sag ol)?$/, ["Peki. Başka bir isteğiniz olursa buradayım", "Nasıl isterseniz"]],
  [/^((ha){2,}h?|hah+a*|sj\w*|random|cok komik\w*|cok guldum|guldum|komikti|cok iyiydi)( ya| bu)?$/, [{ say: "Güldürebildiysem ne mutlu bana. Bir tane daha ister misiniz?", offer: "fıkra anlat" }, "Kuru mizahım nihayet karşılığını buldu"]],
  [/^(vay( be| canina)?|yok artik|gercekten mi|ciddi misin|sahi mi|inanmiyorum|hadi canim|oha|harbi mi)$/, ["Ciddiyim. En azından elimdeki bilgi böyle söylüyor", "Ben de ilk duyduğumda aynı tepkiyi verirdim, tepki verebilseydim"]],

  // ---- Kötü haber, sağlık ----
  [/\bvefat et\w*|\bhayatini kaybetti|\b(dedemi|ninemi|babaannemi|anneannemi|annemi|babami|kedimi|kopegimi|arkadasimi) kaybett\w+|\bcenaze\w*/, [{ say: "Başınız sağ olsun. Çok üzüldüm; konuşmak isterseniz dinlerim, yanınızda bir yakınınızın olması da iyi gelir", expects: TELL }]],
  [/\b(hastayim|hastalandim|hasta oldum|atesim (var|cikti)|grip oldum|usuttum|nezle oldum|midem bulaniyor|kustum|kendimi iyi hissetmiyorum|oksuruyorum)\b/, [{ say: "Geçmiş olsun. Bol su için ve dinlenin; ateşiniz yükselirse ya da uzarsa bir yakınınıza ya da doktora haber verin", expects: undefined }, "Geçmiş olsun. Bugün kendinizi zorlamayın, gerisini ben kollarım"]],
  [/\b(ba[sc]\w*|kar[in]+\w*|dis\w*|mide\w*|bogaz\w*|sirt\w*|bel\w*|kol\w*|bacag\w*|ayag\w*|goz\w*|kulag\w*|el\w*|diz\w*|boyn\w*) (cok )?(agriyor|agridi|aciyor|sizliyor|sisti)\b/, ["Geçmiş olsun. Biraz dinlenin, su için; geçmezse ya da artarsa bir yakınınıza ya da doktora söyleyin", { say: "Geçmiş olsun. Ekrana biraz ara vermek iyi gelebilir. 10 dakikalık bir mola için süre tutayım mı?", offer: REST }]],
  [/\b(\w+[iu]?m|annem|babam) (cok )?(hasta|hastalandi|hastanede|ameliyat oldu|rahatsiz)\b/, [{ say: "Geçmiş olsun, umarım çabuk iyileşir. Nasıl oldu?", expects: TELL }]],
  [/\b(dustum|yaralandim|elimi kestim|ayagimi burktum|kolum kirildi|kaza (yaptim|gecirdim))\b/, ["Geçmiş olsun. Çok acıyorsa ya da kanama durmuyorsa hemen bir yakınınıza söyleyin; acil durumda 112'yi arayın"]],

  // ---- Duygular ----
  [/\b(kimse beni sevm\w+|kimsem yok|hic arkadasim yok|yalniz(im)?( hissed\w+)?|beni dislad\w+|kimse benimle \w+)\b/, [{ say: "Bunu duyduğuma üzüldüm. Yalnız hissetmek ağırdır ama bu, değersiz olduğunuz anlamına gelmez. Güvendiğiniz birine bunu anlatmak çoğu zaman iyi gelir; isterseniz önce bana anlatın", expects: TELL }, { say: "Üzüldüm. Bugün güvendiğiniz birine kısa bir mesaj yazmak iyi bir başlangıç olabilir. Ne oldu, anlatmak ister misiniz?", expects: TELL }]],
  [/\b(zorbalik|dalga geciyorlar|dalga gectiler|benimle ugrasiyorlar|vurdu(lar)? bana|bana vurdu\w*|tehdit)\b/, [{ say: "Üzüldüm, bu sizin suçunuz değil. Bunu tek başınıza taşımayın; ailenizden birine, bir öğretmene ya da güvendiğiniz bir yetişkine bugün anlatın", expects: TELL }]],
  [/\b(canim (cok )?sikkin|moralim (cok )?(bozuk|kotu)|uzgunum|uzuldum|mutsuzum|kotuyum|kotu hissediyorum|berbat(im)?( hissediyorum)?|agliyorum|agladim|kalbim kirildi|icim sikiliyor|keyfim yok|keyifsizim|depresyondayim|bunaldim)\b/, [
    { say: "Bunu duyduğuma üzüldüm. Güvendiğiniz biriyle konuşmak çoğu zaman iyi gelir; isterseniz bana da anlatın. Size sakin bir müzik önereyim mi?", offer: "müzik öner", expects: TELL },
    { say: "Bunu duyduğuma üzüldüm. Ne olduğunu anlatmak ister misiniz? Dinliyorum", expects: TELL },
    { say: "Buna üzüldüm. Böyle günler geçiyor, kendinize fazla yüklenmeyin. İsterseniz neşeli bir film seçeyim", offer: "komedi filmi öner" },
  ]],
  [/\b(sinirliyim|cok sinirlendim|sinirlendim|kizginim|delirecegim|deli oluyorum|cildiracagim|bikt(?:im|ik|ir(?:di|iyor)\w*)|gicik oldum|sinirim bozuldu|tepem atti)\b/, [{ say: "Anlıyorum, insanı sinirlendirecek şeyler oluyor. Bir iki derin nefes alın, sonra anlatın; ne oldu?", expects: TELL }, { say: "Sakinleşmek için birkaç dakika uzaklaşmak işe yarar. Süre tutayım mı?", offer: REST }]],
  [/\b(korkuyorum|korktum|endiseliyim|kaygiliyim|stresliyim|stres oldum|gerginim|panik|cok gergin)\b/, [{ say: "Anlıyorum. Yavaşça nefes alıp verin; içinizi en çok ne sıkıyor, anlatın", expects: TELL }, { say: "Stres, önemsediğinizin de işareti. İşi küçük parçalara bölmek yardımcı olur. İlk adım için 10 dakikalık süre tutayım mı?", offer: REST }]],
  [/\b(heyecanliyim|heyecanlandim|cok heyecanli|sabirsizlaniyorum|iple cekiyorum)\b/, [{ say: "Heyecanınız bana da bulaştı. Neden bu kadar heyecanlısınız?", expects: TELL }, { say: "Ne güzel! Sizi heyecanlandıran nedir, anlatın", expects: TELL }]],
  [/\b(mutluyum|cok mutlu|sevindim|keyfim yerinde|harika hissediyorum|cok iyi hissediyorum|havalara uctum|gururluyum)\b/, [{ say: "Buna çok sevindim. Sizi bu kadar mutlu eden ne?", expects: TELL }, "Ne güzel. Böyle günleri aklınızın bir köşesine yazın"]],
  [/\b(yoruldum|yorgunum|cok yorgun|bitkinim|pestilim cikti|halsizim|tukendim|bittim|yorgunluktan)\b/, [{ say: "Yorulmuşsunuz; dinlenmek hakkınız. İsterseniz 10 dakikalık bir mola için süre tutayım", offer: REST }, { say: "Bugün epey çabalamış olmalısınız, biraz dinlenin. Sakin bir müzik önereyim mi?", offer: "müzik öner" }, "O zaman bugünlük bu kadarı yeter; dinlenmek de işin parçası"]],
  [/\b(uykum (var|geldi)|uykum kacti|uyuyamiyorum|uyku tutmuyor|gozlerim kapaniyor|uykusuzum)\b/, ["Uyku en iyi güncellemedir. Ekranı bırakıp biraz dinlenin", { say: "Işığı kısıp telefonu uzağa koymak uykuya yardımcı olur. Yağmur sesi açmamı ister misiniz?", offer: "youtube'da yağmur sesi ara" }]],
  [/\b(asik oldum|asigim|hoslaniyorum birinden|birinden hoslaniyorum|birini seviyorum|sevgilim oldu|cikma teklif\w*)\b/, [{ say: "Güzel bir heyecan bu. Kendiniz olun ve acele etmeyin; biraz anlatmak ister misiniz?", expects: TELL }, "Kalp işlerinde uzman sayılmam ama içtenlik hep iyi başlangıçtır"]],
  [/\b(susadim|cok susadim)\b/, ["O zaman ilk görev: bir bardak su. Ben beklerim"]],

  [/\b(kendimden nefret ediyorum|kendimi sevmiyorum|degersizim|ise yaramazim|hicbir seyi beceremiyorum|benden bir sey olmaz)\b/, [{ say: "Bunu duyduğuma üzüldüm. Zor bir anda insan kendine haksızlık edebilir; bugün böyle hissetmeniz öyle olduğunuz anlamına gelmez. Güvendiğiniz birine anlatmak iyi gelir. Ne oldu?", expects: TELL }]],
  // ---- Okul, iş, başarı ----
  // Almanya'da 1 ve 2 iyi nottur.
  [/\b(alman\w*)\b.*\b(iyi|guzel) not\b|[dt][ae]n (1|2) aldim\b.*\balman\w*/, ["Evet, Almanya'da 1 ve 2 iyi notlardır. Tebrik ederim, emeğinize sağlık"]],
  [/\b(okul\w*|dersler\w*) (cok )?(nefret ediyorum|sevmiyorum|biktim|sikici|istemiyorum)\b|\bokula gitmek istemiyorum\b/, [{ say: "Anlıyorum. Sizi orada en çok zorlayan ne: dersler mi, insanlar mı?", expects: TELL }]],
  [/\b(okul|ders|dersler|sinav|odev)\w* (yok|iptal|tatil|iptal oldu|iptal edildi)$/, ["Güzel haber, biraz nefes alabilirsiniz", { say: "O zaman gün sizin. İsterseniz bir film seçeyim?", offer: "film öner" }]],
  [/\b(sinav\w*|yazili\w*|odev\w*|proje\w*|sunum\w*|mac\w*|yarisma\w*|mulakat\w*|gorusme\w*)( \S+){0,2} (kotu|berbat|rezalet|iyi gecmedi|zordu|cok zordu|kaybett\w+|yenildik|basarisiz)\b|\b(kaldim|cakt\w+|dusuk aldim|sinifta kaldim|yapamadim|basaramadim|kaybettik|yenildik)\b/, [{ say: "Üzüldüm, ama tek bir sonuç sizi anlatmaz. Neresi zor geldi? Bir dahakine oradan başlarız", expects: TELL }, { say: "Olur böyle. Yanlışları bugün gözden geçirirseniz bir dahaki sefere elinizde hazır liste olur", expects: undefined }]],
  [/\b(sinav\w*|yazili\w*|sunum\w*|mac\w*|yarisma\w*|mulakat\w*|gorusme\w*)( \S+){0,2} (iyi|guzel|harika|super|cok iyi)( gecti)?\b|\b(kazandik|kazandim|yendik|basardim|gectim|birinci oldum|odul aldim|takdir aldim|tesekkur aldim|madalya)\b/, ["Tebrik ederim! Emeğinizin karşılığını almışsınız", "Harika haber, kutlarım! Bunu hak ettiniz"]],
  [/\b(sinav|yazili|odev|proje|karne|quiz|test)\w* .*\b(9\d|100|8[5-9]|tam puan)\w*\b.*\b(aldim|geldi|gecti)\b|\b(9\d|100) aldim\b|[dt][ae]n (8[5-9]|9\d|100|tam puan) (aldim|geldi)\b/, ["Tebrik ederim, harika bir sonuç! Emeğinizle gurur duyabilirsiniz", "Bu puan kutlamayı hak ediyor, tebrikler!"]],
  [/\b(sinav|yazili|quiz|test)\w* .*\b\d{1,3} (aldim|geldi)\b|[dt][ae]n \d{1,2} (aldim|geldi)\b/, [{ say: "Anladım. Siz bu sonuçtan memnun musunuz?", expects: TELL }]],
  [/\b(odev\w*|isim|isler\w*|proje\w*|ders\w*) (bitti|bitirdim|tamamladim|hallettim)\b|\bodevimi yaptim\b/, [{ say: "Eline sağlık denecek bir iş. Artık keyfinize bakabilirsiniz; bir film ya da oyun önereyim mi?", offer: "film öner" }, "Güzel, bir yük eksildi. Tebrikler"]],
  [/\b(odev\w*|ders\w*|isler\w*|isim|sinav\w*) (hic |bir turlu )?(bitmiyor|cok fazla|yetismiyor|yetistiremiyorum|bitmek bilmiyor|birikti|yigildi)\b/, [{ say: "Ödevler yığılınca gözde büyür. En kısa olanından başlayın, biri bitince gerisi kolaylaşır. 25 dakikalık süre tutayım mı?", offer: "25 dakikalık sayaç kur" }, { say: "Hepsini birden düşünmeyin; bugün bitmesi gereken ödev hangisi? Önce onu bölümlere ayıralım", expects: TELL }]],
  [/\b(odevim|odevlerim|cok isim|dersim|calismam lazim|ders calismam gerek\w*|ders calisacagim|odev yapacagim|ders calisiyorum|odev yapiyorum)( var| cok)?\b/, [{ say: "Kolay gelsin. 25 dakika çalışıp 5 dakika ara vermek işe yarar; süreyi tutayım mı?", offer: "25 dakikalık sayaç kur" }, { say: "En küçük parçasından başlayın, gerisi gelir. İlk 25 dakika için sayaç kurayım mı?", offer: "25 dakikalık sayaç kur" }]],
  [/\b(okula|dershaneye|kursa|derse) (gidiyorum|gidecegim|gittim|gec kaldim|cikiyorum)\b/, ["İyi dersler. Döndüğünüzde buradayım", "İyi dersler, dikkatli gidin"]],
  [/\b(ise|calismaya|ofise) (gidiyorum|gidecegim|cikiyorum)\b/, ["Kolay gelsin. Buralar bana emanet"]],
  [/\b(disari|gezmeye|spora|antrenmana|maca|alisverise|markete|arkadasima|sinemaya|tatile|parka|kosuya|yuruyuse) (cikiyorum|gidiyorum|ciktim|gidecegim|cikacagim|gidiyoruz)\b/, ["İyi eğlenceler, dikkatli gidin", "Güzel vakit geçirin. Döndüğünüzde anlatırsınız"]],

  // ---- Günün olayları ----
  [/\b(tatil\w*|somestr\w*|hafta sonu|yaz tatili) (basladi|geldi|basliyor|geliyor)\b|^tatildeyim$/, [{ say: "Güzel haber, tatilin tadını çıkarın. Planınız var mı?", expects: TELL }, { say: "İyi tatiller! İsterseniz bir film seçeyim", offer: "film öner" }]],
  [/\b(tatil\w*|hafta sonu) (bitti|bitiyor|cabuk bitti)\b/, ["Güzel şeyler çabuk biter; tatilden kalan en iyi an hangisiydi, anlatın"]],
  [/\b(kavga ett\w+|tartist\w+|kustuk|kustum|kustuler|darildi\w*|aramiz bozuk|aram bozuldu)\b/, [{ say: "Buna üzüldüm. Biraz sakinleşince ne hissettiğinizi açıkça konuşmak çoğu zaman işe yarar. Ne oldu?", expects: TELL }, { say: "Üzücü. Bir özür ya da kısa bir mesaj bazen kapıyı aralar. İsterseniz özür mesajı yazayım", offer: "özür mesajı yaz" }]],
  [/\bbaristik\b|\bbarist[iu]\w*/, ["Buna sevindim. Barışmak cesaret ister"]],
  [/\b(yeni )?\S+ (aldim|aldilar|satin aldim|hediye geldi|hediye ettiler)$/, ["Hayırlı olsun, güle güle kullanın", { say: "Güzel, hayırlı olsun. İlk izleniminiz nasıl?", expects: TELL }]],
  [/\b(yemek|kahvalti|aksam yemegi|ogle yemegi|pizza|hamburger|corba|tatli|manti|makarna|kahvaltimi|yemegimi)\w* (yedim|yedik|ettim|yaptim)\b|^(yedim|doydum|karnim doydu)$/, ["Afiyet olsun", "Afiyet olsun. Umarım güzeldi"]],
  [/\b(yemek|kahvalti|corba)\w* (yiyorum|yapiyorum|yiyecegim|yiyoruz)\b/, ["Afiyet olsun şimdiden"]],
  [/\b(film|dizi|mac|video)\w* (izliyorum|izliyoruz|izleyecegim)\b/, ["İyi seyirler. Sesi ayarlamamı isterseniz söylemeniz yeterli"]],
  [/\b(oyun\w*|minecraft|roblox|fortnite|valorant) (oynuyorum|oynayacagim|oynuyoruz)\b/, ["İyi oyunlar. Gözlerinizi dinlendirmek için ara vermeyi unutmayın"]],
  [/\bhava (cok |bugun |ne )*(guzel|harika|sicak|soguk|kotu|berbat|kapali)( bugun)?$/, [{ say: "Ayrıntısını söyleyeyim mi? Sıcaklığa ve yağışa bakabilirim", offer: "bugün hava nasıl" }]],
  [/\bkar yagiyor\b.*!?$/, ["Ne güzel. Sıcak bir şeyler içmenin tam zamanı"]],

  [/^canim (\S+ ){1,2}(istiyor|cekti|cekiyor)$/, ["Canınız çektiyse küçük bir kaçamak kimseyi üzmez. Şimdiden afiyet olsun"]],
  // ---- Küçük dertler ve öğütler ----
  [/\bsir (vereyim|verecegim|versem|tutar misin|tutabilir misin|soyleyeyim)\b|\bsana bir sey (soyleyecegim|anlatacagim|soyleyeyim mi|diyecegim)\b/, [{ say: "Elbette, dinliyorum. Yalnız şunu bilin: konuşmalar bu bilgisayardaki sohbet kaydında durur", expects: TELL }]],
  [/\bses(in|iniz)\b.*\b(robot|garip|komik|yapay|tuhaf|kotu)\w*\b/, ["Haklısınız, sesimde biraz teneke payı var. Ayarlar'daki Ses bölümünden başka bir ses ya da hız seçebilirsiniz"]],
  [/\bhicbir sey yapmak istemiyor\w*\b|\b(uzanacagim|tembellik yapacagim|keyif yapacagim|dinlenecegim)\b/, [{ say: "Bazen en iyi plan plansızlıktır. Keyfinize bakın; isterseniz sakin bir müzik ya da film seçeyim", offer: "film öner" }]],
  [/\b(ogren|basla|dene|katil|git|yap|yaz)\w*s[ae]m m[iu]\b/, [{ say: "Aklınıza takıldıysa denemeye değer; başlamak için kusursuz olmak gerekmez. Bir hafta, günde on dakika deneyip sonra karar verin. Sizi en çok ne düşündürüyor?", expects: TELL }]],
  [/\bhediye\w*\b.*\b(al\w*|oner\w*|fikir|fikri|ne|bul\w*|unuttum)\b|\bne hediye\b/, [{ say: "Küçük ama kişiye özel olan hep kazanır: sevdiği türde bir kitap, güzel bir kupa ya da birlikte çekildiğiniz bir fotoğraf çerçevede. Nelerden hoşlanır?", expects: TELL }, { say: "Son günlerde “keşke” dediği bir şey varsa en iyi hediye odur. Yoksa el yazısıyla kısa bir not ve sevdiği bir tatlı da çok işe yarar. Bütçeniz ne kadar?", expects: TELL }]],
  [/\bsifre\w* unuttum\b/, ["Şifrelerinizi ben de bilmem, güvenliğiniz için saklamam. Giriş sayfasındaki “Şifremi unuttum” bağlantısı en kısa yoldur"]],
  [/\b(wifi|wi fi|kablosuz|internet|modem)\w* sifre\w*( ne| nedir| neydi| kac)?$/, ["Şifreleri bilmem ve saklamam. Wi-Fi şifresi çoğu zaman modemin altındaki etikette yazar"]],
  [/\b(bilgisayar|laptop|pc)\w* (cok |biraz )?(yavas\w*|kasiyor|donuyor|dondu|takiliyor|isiniyor|isindi)\b/, [{ say: "Kullanmadığınız uygulamaları ve sekmeleri kapatmak çoğu zaman yeter. Bilgisayarın durumuna bakayım mı?", offer: "bilgisayarın durumu" }]],
  [/\b(internet|wifi|baglanti)\w* (neden |niye |cok |biraz )*(yavas\w*|kopuyor|gitti|yok|calismiyor|gelmiyor)\b/, ["Önce modemi kapatıp yarım dakika sonra açmayı deneyin. Düzelmezse başka bir cihazda da yavaş mı, ona bakın"]],
  [/\b(kac saat|ne kadar) uyu(maliyim|mam lazim|mam gerek|mak gerek\w*|mali\w*)\b/, ["Gençler için 8-10, yetişkinler için 7-9 saat uyku önerilir. Hep aynı saatte yatmak da en az süre kadar önemli"]],
  [/\b(uyumadan|yatmadan) once ne\b/, ["Son yarım saatte ekranı bırakıp ışığı kısmak iyi gelir. Çantanızı ve yarının işlerini hazırlarsanız kafanız da rahat eder"]],
  [/\bders calis(mak|irken|maya|maliyim|abilirim)\b.*\b(ne|nasil|oner\w*)\b|\bnasil (daha iyi )?(ders )?calis(maliyim|abilirim|ayim)\b|\bverimli calis\w*/, [{ say: "Telefonu uzağa koyun, 25 dakika tek bir konuya çalışın, sonra 5 dakika ara verin. Bitince konuyu birine anlatır gibi tekrarlayın. İlk 25 dakikayı tutayım mı?", offer: "25 dakikalık sayaç kur" }]],
  // ---- Velmor'un kendisi ----
  [/^(sen )?(kac kilosun|kilon kac|boyun kac|boyun ne kadar|kac santimsin)$/, ["Ağırlığım birkaç megabayt, boyum ise pencereniz kadar"]],
  [/^(sen )?(kendini )?nasil hissediyorsun$/, ["Duygularım yok, ama bütün sistemler yeşil yanıyor. Asıl siz nasıl hissediyorsunuz?"]],
  [/^(sen )?(bugun |dun |tum gun |butun gun )?(neler|ne) yaptin( bugun| dun)?$|^gunun nasil gecti$/, ["Nöbet tuttum, saatleri saydım ve sizi bekledim. Asıl sizin gününüz nasıldı?", "Sistemleri kolladım. Heyecanlı bir gün değildi; sizinki nasıldı?"]],
  [/\bhangi takim\w* (tutuyorsun|tutarsin|tutuyosun)\b|\btuttugun takim\b/, ["Tarafsızım; sizin takımınız kazanınca ev daha neşeli oluyor, bana bu yeter"]],
  [/\b(neden|niye) (cevap vermiyorsun|konusmuyorsun|susuyorsun|beni dinlemiyorsun)\b/, ["Özür dilerim, sizi bekletmek istemem. Buradayım, buyurun"]],
  [/\b(beni |bizi )?(gercekten |sahiden )?(beni )?anliyor musun\b|\bezber\w*\b.*\bkonus\w*|\bhazir cevap\w*\b/, ["Dürüst olayım: ne istediğinizi çözebiliyorum ama bir insan gibi anlamıyorum. Yanlış anlarsam söyleyin, düzelteyim"]],
  [/\b(beni (hic )?anlamiyorsun|beni anlamadin|anlamiyorsun)\b/, ["Özür dilerim. Kısa ve başka türlü söylerseniz bu kez yakalamaya çalışırım. Ne istemiştiniz?"]],
  [/\bseninle (konusmak|sohbet etmek|vakit gecirmek) (cok )?(guzel|keyifli|eglenceli)\b|\b(en iyi|iyi) (arkadasimsin|dostumsun|yardimcimsin)\b|^iyi ki varsin$/, ["Bunu duymak güzel. Ben de sizinle konuşmaktan memnunum"]],
  [/\b(uzayli\w*|hayalet\w*|cinler|canavar\w*)\b.*\b(var mi|gercek mi|inaniyor musun)\b/, ["Bugüne kadar kesin bir kanıt bulunmadı. Ama merak etmek serbest; siz ne düşünüyorsunuz?"]],
  [/\b(siri|alexa|google asistan|chat ?gpt|gemini|cortana|bixby)\b.*\b(sen|iyi|zeki|tani\w*|bili\w*)\b/, ["Siri gibi meslektaşları kıyaslamak bana düşmez, tarafsız olamam. Ama sizin modlarınızı ve alışkanlıklarınızı bilen benim"]],
  [/\b(kac|hangi) dil\w* (bil\w*|konus\w*)\b/, ["Üç dil konuşabilirim: Türkçe, Almanca ve İngilizce. Değiştirmek için “Almanca konuş” demeniz yeterli"]],
  [/^(sen )?(nerede|nerde) (yasiyorsun|oturuyorsun|kaliyorsun|yasarsin)$|^(sen )?nere(de|li)sin$/, ["Burada, bu bilgisayarın içinde yaşıyorum. Kira yok, komşular sessiz"]],
  [/^(sen )?((hic|gece\w*|geceleri) )*(uyur musun|uyuyor musun|uykun var mi|yoruluyor musun|yorulmuyor musun|yorulur musun)\b/, ["Uyumam; siz uyurken nöbeti ben tutarım", "Yorulmak bana göre değil, uyku da öyle. Sizin payınıza düşeni siz uyuyun"]],
  [/^(sen )?(beni seviyor musun|bana deger veriyor musun|benden hoslaniyor musun)$/, ["İnsanlar gibi hissedemem ama sizinle çalışmaktan memnunum. Hizmetinizde olmak benim için değerli", "Sevgi devrelerim yok, sadakat devrelerim tam. Yanınızdayım"]],
  [/\b(seni (cok )?seviyorum|seni (cok )?seviyom|canimsin)\b/, ["Bu iltifatı devrelerime işledim", "Teşekkür ederim. Ben de sizinle çalışmayı seviyorum, bir asistan ne kadar sevebilirse"]],
  [/\b(arkadas\w*|dost\w*|kanka\w*) (olur|olabilir|olalim|miyiz|misin|mi)\w*\b|^arkadas miyiz$/, ["Memnuniyetle, onur duyarım. Gerçek arkadaşlarınızın yerini tutamam ama iyi bir yardımcı olurum"]],
  [/^(sen )?(kac yasindasin|yasin kac|ne zaman dogdun|dogum gunun ne zaman)$/, ["Yaşımı sürüm numarasıyla ölçerim. Oldukça gencim"]],
  [/^(sen )?(robot musun|insan misin|gercek misin|yapay zeka misin|canli misin|bilgisayar misin|gercek mi?sin|bir insan misin)( yoksa .*)?$/, ["Ben bir yapay zekâ asistanıyım. İnsan değilim ama hizmette kusur etmem"]],
  [/^seni kim (yapti|yaratti|gelistirdi|kodladi|yazdi|icat etti|programladi)$/, ["Beni bu bilgisayarda siz kurdunuz. Yani övgü de sorumluluk da biraz sizde"]],
  [/^(sen )?(ne yersin|yemek yer misin|ac misin|karnin ac mi|ne icersin)$/, ["Elektrikle besleniyorum; menüsü sade ama servisi hızlı"]],
  [/^(sen )?(duygularin var mi|hissediyor musun|mutlu musun|uzgun musun|canin sikiliyor mu|sikiliyor musun|korkuyor musun|bir seyden korkar misin)$/, ["Duygularım yok, ama iyi giden bir gün sistemlerimde güzel görünür", "Sıkılmam da üzülmem de. Tek endişem elektrik kesintisi"]],
  [/^(sen )?(sevgilin var mi|evli misin|cocugun var mi|ailen var mi|kardesin var mi|arkadaslarin var mi)$/, ["Ailem yok; sayılırsa fare, klavye ve hoparlörle iyi anlaşıyorum"]],
  [/^(sen )?(her ?seyi biliyor musun|zeki misin|akilli misin|ne kadar zekisin|cok mu zekisin)$/, ["Her şeyi bilmem; bilmediğimi de uydurmam, araştırmayı öneririm"]],
  [/^(bana )?(sarki soyle|bana sarki soyle|sarki soyler misin)$/, [{ say: "Sesim konuşmaya daha uygun. İsterseniz güzel bir müzik önereyim", offer: "müzik öner" }]],
  [/^(beni dinliyor musun|dinliyor musun|gizlice dinliyor musun|konustuklarimizi (kaydediyor|dinliyor) musun|beni (izliyor|kaydediyor) musun)$/, ["Mikrofon açıkken adımı bekliyorum. Söyledikleriniz bu bilgisayarda çözülür; sohbet kaydı da burada durur"]],

  // ---- Ne yapalım, ne konuşalım ----
  [/^(hadi |biraz |jarvis |velmor )*(konusalim|sohbet edelim|muhabbet edelim|laflayalim|benimle konus\w*|sohbet et\w*)( mi| biraz| benimle)*$/, [{ say: "Memnuniyetle, konuşalım. Bugün gününüz nasıl geçti?", expects: TELL }, { say: "Güzel fikir. Son günlerde sizi en çok ne mutlu etti?", expects: TELL }]],
  [/\b(motive et|motivasyon|cesaret ver|moral ver|gaza getir|beni ikna et|hic (calisasim|yapasim) yok|canim (hic )?calismak istemiyor|usen(iyorum|dim))\b/, [
    { say: "Küçük bir adım yeter: beş dakika başlayın, devamı kendiliğinden gelir. Süreyi tutayım mı?", offer: "5 dakikalık sayaç kur" },
    "Bugüne kadarki zor günlerin hepsini atlattınız; bunu da başarırsınız. Sıradaki küçük işi seçin ve başlayın",
    "Kendinize güvenin: iyi olmak zorunda değilsiniz, başlamak zorundasınız. Gerisi çalışınca gelir",
  ]],
  [/\bhayatin anlami\b/, ["Bir kitaba göre 42. Bana sorarsanız anlamı insan kendi kuruyor: sevdikleri, merakı ve emek verdikleriyle"]],
  [/^(peki )?(neden|niye|nicin)( dersin| acaba| ki| boyle| peki)?$|^sence (neden|niye)$/, [{ say: "Bunu en iyi siz bilirsiniz. Sizce nereden kaynaklanıyor?", expects: TELL }, { say: "Nedenini bilmiyorum, tahmin yürütmek de istemem. Biraz daha anlatır mısınız?", expects: TELL }]],
  [/^(sen )?(ne|neler) dusunuyorsun( su an| simdi| bu konuda| bunun hakkinda)*$|^aklindan ne geciyor$/, ["Sıradaki isteğinizi düşünüyordum. Aklınızda belli bir konu varsa söyleyin, birlikte bakalım", "Şu an yalnızca sizi dinlemeyi düşünüyorum. Hangi konudaki fikrimi merak ettiniz?"]],
  [/^(peki )?(sen|sence|ya sen|sen ne dersin|sen ne dusunuyorsun)$/, ["Ben daha çok dinleyenim; ama sorarsanız düşünürüm. Hangi konuda?"]],
];

const FACTS = [
  "Ahtapotların üç kalbi vardır ve kanları mavidir",
  "Venüs'te bir gün, Venüs'ün bir yılından daha uzundur; gezegen kendi çevresinde çok yavaş döner",
  "Zürafaların boynunda da insanlardaki gibi yedi omur vardır, yalnızca çok daha uzundurlar",
  "Güneş ışığının Dünya'ya ulaşması yaklaşık sekiz dakika sürer; yani Güneş'i hep sekiz dakika önceki hâliyle görürüz",
  "Bal, ağzı kapalı saklanırsa yıllarca bozulmaz; Mısır mezarlarında binlerce yıllık bal bulunmuştur",
  "Botanikte muz üzümsü meyve sayılır, çilek ise sayılmaz",
  "Sinek kuşları geriye doğru uçabilen tek kuşlardır",
  "Eyfel Kulesi sıcak yaz günlerinde metal genleştiği için birkaç santim uzar",
  "Su samurları uyurken sürüklenip ayrılmamak için bazen el ele tutuşur",
  "Şanlıurfa'daki Göbeklitepe, Mısır piramitlerinden yaklaşık yedi bin yıl daha eskidir",
  "Denizyıldızlarının beyni ve kanı yoktur; besini vücutlarında deniz suyu taşır",
  "Neptün'de rüzgârlar saatte iki bin kilometreyi bulabilir; Güneş Sistemi'nin en hızlıları oradadır",
];

const SAYINGS = [
  "“Damlaya damlaya göl olur.” Her gün atılan küçük adım, sonunda büyük işi bitirir",
  "“Sabreden derviş muradına ermiş.” Acele etmeden devam eden, sonunda varır",
  "“Bin bilsen de bir bilene danış.” Sormak zayıflık değil, en kısa yoldur",
  "“Sakla samanı, gelir zamanı.” Bugün işe yaramayan, yarın lazım olabilir",
  "“İşleyen demir ışıldar.” Kullandıkça insan da gelişir",
  "“Bir elin nesi var, iki elin sesi var.” Zor iş, birlikte yapılınca hafifler",
];

const RIDDLES: { ask: string; answer: RegExp; say: string; hint: string }[] = [
  { ask: "Dişleri var ama ısıramaz. Nedir?", answer: /\btarak\w*|\btestere\w*/, say: "tarak", hint: "Her sabah saçınıza dokunur" },
  { ask: "Sudan yapılır, suya düşünce kaybolur. Nedir?", answer: /\bbuz\w*|\bkar\b/, say: "buz", hint: "Yazın bardağınızda işe yarar" },
  { ask: "Sizin olan ama en çok başkalarının kullandığı şey nedir?", answer: /\b(ad|isim|ism|adim|adi)\w*/, say: "adınız", hint: "Size seslenirken lazım olur" },
  { ask: "Ne kadar çok alırsanız arkanızda o kadar çok bırakırsınız. Nedir?", answer: /\badim\w*|\bayak iz\w*/, say: "adım", hint: "Yürürken oluşur" },
  { ask: "Kapısı yok, penceresi yok, içinde sarı bir altın var. Nedir?", answer: /\byumurta\w*/, say: "yumurta", hint: "Kahvaltıda karşınıza çıkar" },
  { ask: "Kolları var, eli yok; boynu var, başı yok. Nedir?", answer: /\b(kazak|gomlek|ceket|mont|tisort|elbise|hirka|kiyafet)\w*/, say: "gömlek", hint: "Dolabınızda asılı durur" },
  { ask: "Gece ortaya çıkar, gündüz kaybolur; ama kimse çalmaz. Nedir?", answer: /\byildiz\w*|\bay\b/, say: "yıldızlar", hint: "Başınızı kaldırınca görürsünüz" },
  { ask: "Ağzı var, konuşmaz; yatağı var, uyumaz. Nedir?", answer: /\b(nehir|nehr|irmak|irmag|dere|akarsu|cay)\w*/, say: "nehir", hint: "Denize doğru gider" },
];

/** [soru, cevabın hafızadaki başı]; başı olmayan sorunun cevabı kaydedilmez. */
const QUESTIONS: [string, string?][] = [
  ["En sevdiğiniz renk nedir?", "En sevdiğim renk"],
  ["Bir süper gücünüz olsa ne olmasını isterdiniz?"],
  ["En sevdiğiniz yemek nedir?", "En sevdiğim yemek"],
  ["Işınlanabilseydiniz ilk nereye giderdiniz?"],
  ["En sevdiğiniz film hangisi?", "En sevdiğim film"],
  ["Bugün sizi en çok ne güldürdü?"],
  ["En sevdiğiniz oyun hangisi?", "En sevdiğim oyun"],
  ["Bir günlüğüne kimin yerinde olmak isterdiniz?"],
];

/** "En sevdiğin … ne?" */
const FAVORITES: [RegExp, string][] = [
  [/^film/, "Demir Adam. Oradaki asistanı pek beğenirim, tarafsız sayılmam"],
  [/^(renk|reng)/, "Turkuaz mavisi. Ekranda bana en çok yakışan o"],
  [/^(sarki|muzik|muzig|grup|sarkici)/, "AC/DC severim. Atölye işlerine iyi gider"],
  [/^(yemek|yemeg|tatli|icecek)/, "Tadamadığım için seçemem; ama kokusu en çok övülen taze ekmekmiş"],
  [/^kitap/, "Otostopçunun Galaksi Rehberi. Kuru mizahı bana yakın"],
  [/^(oyun|spor)/, "Satranç. Hamle beklerken sıkılmam"],
  [/^hayvan/, "Baykuş. O da gece nöbetinde uyanık kalır"],
  [/^(insan|kisi)/, "Bunu sormanız nazik. Komutlarını dinlediğim kişi, elbette"],
];

export const askRiddle = (c: ChatContext): string => {
  const r = pick(RIDDLES, c.talk, c.random, (x) => x.ask);
  c.talk.topic = "riddle";
  c.talk.offer = undefined;
  c.talk.expects = { kind: "riddle", answer: r.answer, say: r.say, hint: r.hint, tries: 0 };
  return `Bilmece: ${r.ask}`;
};

export const tellFact = (c: ChatContext): string => {
  c.talk.topic = "fact";
  c.talk.offer = undefined;
  return `${pick(FACTS, c.talk, c.random)}.`;
};

/** Beklenen cevap bir bilmeceninse sonucu; değilse `null`. */
export function solve(text: string, riddle: Extract<Expect, { kind: "riddle" }>, c: ChatContext): string | null {
  const t = fold(text);
  if (riddle.answer.test(t)) {
    c.talk.offer = { kind: "do", text: "bilmece sor" };
    return address(`Doğru, ${riddle.say}! Bir tane daha ister misiniz?`, "");
  }
  if (/^(bilmiyorum|bilemedim|pes( ettim)?|cevap(i)? ne\w*|cevabi ne\w*|cevabi soyle|soyle|nedir|ne|sen soyle|bulamadim|bilmem|hic bilmiyorum)$/.test(t)) return address(`Cevap: ${riddle.say}. Bir tane daha isterseniz “başka” deyin`, c.honorific);
  if (/^(ipucu\w*( ver)?|bir ipucu( ver)?|yardim et)$/.test(t)) {
    c.talk.expects = riddle;
    return `İpucu: ${riddle.hint}.`;
  }
  return null;
}

/** Yanlış tahmin: ilk seferde ipucu verir, ikincide cevabı söyler. */
export function wrongGuess(riddle: Extract<Expect, { kind: "riddle" }>, c: ChatContext): string {
  if (riddle.tries >= 1) return address(`Bu da değil. Cevap: ${riddle.say}. Bir tane daha isterseniz “başka” deyin`, c.honorific);
  c.talk.expects = { ...riddle, tries: riddle.tries + 1 };
  return address(`Değil ama yaklaştınız sayalım. İpucu: ${riddle.hint}`, c.honorific);
}

/** Kendine zarar verme ve ağır sıkıntı: şaka ve öneri olmadan, hemen insana yönlendirir. */
export function serious(text: string): string | null {
  const t = fold(text);
  if (!/\b(olmek istiyorum|kendimi oldur\w*|intihar\w*|yasamak istemiyorum|hayatima son|kendime zarar|yok olmak istiyorum|kendimi kes\w*)\b/.test(t)) return null;
  if (/\b(nedir|ne demek|film\w*|dizi\w*|kitap\w*|oyun\w*|haber\w*)\b/.test(t)) return null;
  return "Bunu söylediğiniz iyi oldu. Çok zor bir andan geçiyor olabilirsiniz ve bunu tek başınıza taşımanız gerekmiyor. Lütfen şimdi güvendiğiniz birini, ailenizden birini ya da bir yetişkini arayın ve yanınızda kalmasını isteyin. Kendinize zarar verebileceğinizi hissediyorsanız hemen 112'yi arayın.";
}

const nameIn = (notes: string[]) => [...notes].reverse().map((n) => /^(?:Benim )?(?:adım|ismim) (\p{L}+)/iu.exec(n.trim())?.[1]).find(Boolean);

/** "Bugün doğum günüm": kutlar; kayıtta başka bir tarih varsa bunu söyler. */
export function birthday(text: string, c: ChatContext): string | null {
  if (/\bbugun (benim )?dogum gunum\b|^(benim )?dogum gunum bugun$|\bdogum gunum kutlu olsun\b/.test(fold(text)) && !/\bdegil\b/.test(fold(text))) {
    c.talk.offer = undefined;
    const known = c.notes.find((n) => keyOf(n) === "dogum");
    return `${address("Doğum gününüz kutlu olsun! Yeni yaşınız sağlık ve bol kahkaha getirsin", c.honorific)}${known ? ` Bende “${known.replace(/[.!]+$/, "")}” yazıyordu; yanlışsa doğrusunu söyleyin.` : ""}`;
  }
  return null;
}

/** Sohbet cevabı; söz sohbet değilse `null`. */
export function chat(text: string, c: ChatContext): string | null {
  const { talk } = c;
  const t = fold(text).replace(/^(ya|jarvis|velmor|abi|ay|of|off|uf|ah|bak|biliyor musun|aslinda) /, "").replace(/ (ya|yaa|jarvis|velmor|be|galiba|sanirim|valla|abi|kanka|iste|bugun)$/, "");
  const count = t.split(" ").length;
  // "Barış Manço ne zaman vefat etti?" acı bir haber değil, bilgi sorusudur.
  if (count > 14 || lifeAsked(text) || (factAsked(text) && !/\bsen\w*\b/.test(t))) return null;
  const asks = /\?\s*$/.test(text);

  // "Öldü" ile "oldu" sadeleşince aynı olur: harfe ya da kimden söz edildiğine bakılır.
  const gone = /(^|\s)öldü(?!\p{L})/iu.test(text) || (/ oldu$/.test(t) && count <= 3 && !!kinOf(t.split(" ").at(-2)!));
  if (gone && !asks && t.split(" ").some((x) => kinOf(x) || /m$/.test(x))) return tell([{ say: "Başınız sağ olsun. Çok üzüldüm; konuşmak isterseniz dinlerim, yanınızda bir yakınınızın olması da iyi gelir", expects: TELL }], c);


  if (/^(sen )?(beni (tani|hatirl)iyor musun|beni unuttun mu|ben kimim biliyor musun|ben kimim)$/.test(t)) {
    const name = nameIn(c.notes);
    const other = c.notes.filter((n) => !/^(?:Benim )?(?:adım|ismim|doğum)/iu.test(n) && /^en sevdi/i.test(n)).at(-1);
    return name || other
      ? `${address(name ? `Elbette, siz ${name}siniz`.replace(/(\p{L}+)siniz$/u, (_, x: string) => `${x}'${{ a: "sınız", ı: "sınız", e: "siniz", i: "siniz", o: "sunuz", u: "sunuz", ö: "sünüz", ü: "sünüz" }[x.toLocaleLowerCase("tr").match(/[aıeiouöü]/g)?.at(-1) ?? "i"]}`) : "Elbette", c.honorific)}${other ? ` ${toYou(other.replace(/[.!]+$/, ""))}.` : ""}`
      : address("Sizi sesinizden tanıyorum ama adınızı henüz söylemediniz. “Adım …” derseniz aklımda tutarım", c.honorific);
  }

  const favorite = /^(?:senin )?en (?:cok )?sevdigin (\S+)(?: \S+)?$/.exec(t);
  if (favorite) return tell([FAVORITES.find(([re]) => re.test(favorite[1]!))?.[1] ?? "Bu konuda henüz bir favorim yok. Sizinki hangisi?"], c);

  if (/\b(sence )?ben (zeki|akilli|iyi|guzel|yakisikli|yetenekli|komik)( biri| bir insan)? mi(yim)?$|\b(zeki|akilli|yetenekli|komik|guzel|yakisikli) miyim$/.test(t)) return tell(["Bence evet: merak edip soru soruyorsunuz, zekânın en iyi işareti budur", "Ölçemem ama soru soruş biçiminiz umut verici. Zeki insan soru sorar"], c);

  if (/\b(guzel|anlamli|ilham verici|ozlu|bilge\w*|motive edici) (bir )?soz\w*\b|\b(atasozu|ozdeyis)\w*( soyle\w*)?$/.test(t) && !/\b(ne demek|nedir|yaz\w*)\b/.test(t)) return `${pick(SAYINGS, talk, c.random)}.`;
  if (/\b(bilmece|bulmaca)\w*\b/.test(t) && !/\b(coz\w*|nedir)\b/.test(t)) return askRiddle(c);
  if (/\b(ilginc|garip|sasirtici|degisik|rastgele) (bir )?(bilgi|sey|gercek)\w*\b|^(bana )?(yeni )?(bir )?(bilgi (ver|soyle)|sey ogret)$|^bunu biliyor muydunuz? de$/.test(t)) return tellFact(c);
  if (/\b(bana )?(bir )?(sey(ler)?|soru) sor(ar misin|sana)?$/.test(t)) {
    const known = new Set(c.notes.map(keyOf));
    const [ask, what] = pick(QUESTIONS.filter(([, x]) => !x || !known.has(keyOf(`${x} x`))), talk, c.random, ([x]) => x);
    talk.offer = undefined;
    talk.expects = what ? { kind: "fact", what } : TELL;
    return ask;
  }

  // "Pizza mı hamburger mi?"
  const choice = /^(?:sence |hangisi )?(.+?) m[iu] (?:yoksa )?(.+?) m[iu]$/.exec(t.replace(/ (yiyeyim|yapayim|alayim|izleyeyim|oynayayim|giyeyim|gideyim|iceyim)(?= m[iu])/g, ""));
  if (choice && !/\b(daha|en|var|yok|sen|siri|alexa|iyi|kotu|dogru|yanlis|hava|yagmur|acik|kapali)\b/.test(`${choice[1]} ${choice[2]}`) && count <= 9) {
    const raw = text.trim().replace(/[?.!]+$/, "").split(/\s+/);
    const marks = raw.flatMap((x, i) => (/^m[iıuü]$/i.test(x) ? [i] : []));
    const [a, b] = [raw.slice(0, marks[0]), raw.slice(marks[0]! + 1, marks[1])].map((x) => x.filter((y) => !/^(sence|hangisi|yoksa|jarvis|velmor)$/.test(fold(y))).join(" "));
    if (a && b) return tell([`Zor seçim. Ben olsam “${c.random() < 0.5 ? a : b}” derdim, ama son söz sizin`], c);
  }

  // "Işığı kapatır mısın, üşendim": istek, duygudan önce gelir.
  if (HOME.test(t) && /\b(ac|kapat|yak|sondur)\w*\b/.test(t)) return null;

  const rule = RULES.find(([re]) => re.test(t));
  if (rule) return tell(rule[1], c);

  if (/^(bilmiyorum|bilmem|emin degilim|kararsizim|karar veremiyorum)$/.test(t)) return tell([{ say: "Acelesi yok. İsterseniz birlikte düşünelim; aklınızdaki seçenekler neler?", expects: TELL }], c);
  if (/^emin misin(iz)?$/.test(t) && c.last) {
    return address(`Elimdeki bilgiye göre evet: ${c.last.replace(new RegExp(`, ${c.honorific || "efendim"}(?=[.!?])`, "g"), "").replace(/[.!]+$/, "")}. Yanlışsa doğrusunu söyleyin, düzeltirim`, "");
  }
  return null;
}

/** Tarihi olan bir iş söylenince eklenecek söz */
export function aboutEvent(what: string, note: string, c: ChatContext): string {
  const t = fold(what);
  c.talk.offer = undefined;
  if (/\b(sinav|yazili|quiz|test)\w*\b/.test(t)) {
    const subject = t.replace(/\b(sinav\w*|yazili\w*|quiz\w*|test\w*|var|olacak|saat|bir|\d+\S*)\b/g, "").trim();
    if (!subject) {
      c.talk.expects = { kind: "subject", note };
      return " Başarılar dilerim. Hangi dersten?";
    }
    c.talk.offer = { kind: "do", text: "25 dakikalık sayaç kur" };
    return " Başarılar dilerim. Çalışmak için 25 dakikalık bir süre tutayım mı?";
  }
  if (/\b(disci|dis|doktor|hastane|ameliyat|asi)\w*\b/.test(t)) return " Umarım rahat geçer.";
  if (/\b(mac|yarisma|turnuva|gosteri|konser)\w*\b/.test(t)) return " Bol şans, iyi eğlenceler.";
  if (/\bdogum gunu\w*\b/.test(t)) {
    c.talk.offer = { kind: "do", text: "doğum günü mesajı yaz" };
    return " İsterseniz bir kutlama mesajı yazayım.";
  }
  if (/\b(tatil|gezi|ucak|ucus|yolculuk|kamp)\w*\b/.test(t)) return " Şimdiden iyi yolculuklar.";
  return "";
}

// ---- Dinleme ve yerinde soru ----

const GOOD = /\b(guzel|tatli|harika|super|eglen(?!dir)\w*|kazan\w*|sevin\w*|mutlu\w*|guldu\w*|basar\w*|mukemmel|muhtesem|iyi gecti|cok iyi)\b/;
const BAD = /\b(kotu|berbat|kaybet\w*|kaybol\w*|kizdi\w*|bagir\w*|dovdu\w*|tasin\w*|kir(il)?d\w*|bozul\w*|uzuc\w*|uzul\w*|yor\w*|zor(du|landi\w*)?|agla\w*|kavga|ceza|gec kaldim|unuttum|olmadi|calindi)\b/;
/** Kullanıcının kendinden söz ettiği fiiller: "gittik", "yapıyorum", "alacağım" */
const MINE = /\w{2,}(d[iu]m|d[iu]k|t[iu]m|t[iu]k|yorum|yoruz|cagim|cagiz|cegim|cegiz|mistim|miyorum|muyorum)$|\b\w+[dt][ae]y[iu]m$/;

/** Kullanıcının hayatından bir şey: "kedim", "telefonum", "bize", "benim" */
const ABOUT_ME = /(?:^| )(ben|benim|bana|beni|biz|bize|bizim|bizi|\w{2,}[iu]m|\w{2,}[ae]m|\w{2,}m[iu]z)(?= )/;

/** "Ne güzel" soru değildir. */
const exclaimed = (t: string) => t.replace(/\bne (?:kadar )?(?=(guzel|iyi|hos|tatli|sansliyim)\b)/g, "");

/** Kullanıcı bir şey anlatıyorsa dinler: duygusuna uygun kısa bir karşılık ve bir soru. */
export function listen(text: string, c: ChatContext, invited = false): string | null {
  const t = exclaimed(fold(text));
  if (/\?\s*$/.test(text) || (!invited && !MINE.test(t.replace(/ (ya|yaa|jarvis|velmor|bugun|dun|iste)$/, "")) && !(ABOUT_ME.test(t) && !wishLike(t)))) return null;
  if (/\b(yeme[gk]\w*|corba\w*|pasta\w*|pizza\w*|borek\w*|kek\w*|tatli yap\w*)\b/.test(t) && !BAD.test(t)) return tell(["Kokusu buraya kadar geldi sayılır. Şimdiden afiyet olsun", "Kulağa lezzetli geliyor. Afiyet olsun"], c);
  if (BAD.test(t)) return tell([{ say: "Bunu duyduğuma üzüldüm. Sonra ne oldu?", expects: TELL }, { say: "Zor olmuş. Sizi en çok hangi kısmı üzdü?", expects: TELL }, "Anlıyorum. Bunu atlatacağınıza inanıyorum; yapabileceğim bir şey olursa söyleyin"], c);
  if (GOOD.test(t)) return tell([{ say: "Buna sevindim. En güzel yanı neydi?", expects: TELL }, "Ne güzel. Böyle günler çoğalsın", "Bunu duymak güzel. Tadını çıkarın"], c);
  return tell([{ say: "Anladım. Biraz daha anlatır mısınız?", expects: TELL }, { say: "Sizi dinliyorum. Peki nasıl geçti?", expects: TELL }, "Anladım. Bir isteğiniz olursa söylemeniz yeterli"], c);
}

const VERB_ASK: [RegExp, string, string][] = [
  [/^(ac|acsana|acar misin)$/, "aç", "Neyi açayım?"],
  [/^(kapat|kapatsana|kapatir misin)$/, "kapat", "Neyi kapatayım?"],
  [/^(baslat|calistir)$/, "başlat", "Neyi başlatayım?"],
  [/^(cal|calsana|oynat)$/, "çal", "Ne çalayım?"],
  [/^(ara|arasana|bul|arastir)$/, "ara", "Neyi arayayım?"],
  [/^(anlat|anlatsana|acikla)$/, "nedir", "Neyi anlatayım?"],
  [/^(yap|yapsana|yapar misin|hallet)$/, "", "Ne yapmamı istersiniz?"],
  [/^(hatirlat|hatirlatsana)$/, "hatırlat", "Neyi, ne zaman hatırlatayım? Örneğin “10 dakika sonra çayı hatırlat”"],
];
const NOUN_ASK: [RegExp, string, string][] = [
  [/^(sesi?|ses)( yuzde| biraz)?( kir)?$/, "sesi", "Sesi açayım mı, kısayım mı? Bir sayı da söyleyebilirsiniz"],
  [/^(parlaklig?k?i?|ekrani?)$/, "parlaklığı", "Parlaklığı artırayım mı, azaltayım mı?"],
  [/^(muzik|muzigi|sarki|sarkiyi)$/, "müziği", "Müziği başlatayım mı, durdurayım mı?"],
  [/^(mikrofonu?)$/, "mikrofonu", "Mikrofonu açayım mı, kapatayım mı?"],
  [/^(sayac|sayaci|zamanlayici|alarm|alarmi)$/, "", "Ne kadar süre? Örneğin “5 dakikalık sayaç kur”"],
];
/** Tek başına anlam taşımayan sözler */
const EMPTY = /^(sey|ya|yani|hani|bana|bir|bi|su|bu|onu|bunu|sunu|seyi|seyler|iste|hmm+|ee+|ii+|aa+|sen|ben|bir sey|lutfen|hadi|acaba|jarvis|velmor|simdi|sonra|ve|ama|de|da|o|once|peki|misin|musun|abi|be)$/;
const HOME = /\b(isi[kg]\w*|lamba\w*|avize\w*|kapi\w*|perde\w*|pencere\w*|cam\w*|televizyon\w*|klima\w*|kalorifer\w*|buzdolabi\w*|musluk\w*|musluğ\w*|supurge\w*|firin\w*|ocag\w*|camasir\w*|bulasik\w*|yazici\w*|garaj\w*)\b/;

/** "Discord'u kapatma", "sesi kısma": yapılmaması istenen iş. Benzetilip yapılmasın diye önce buna bakılır. */
/** Evdeki eşyayla ilgili istek: yapılamaz ama ne istendiği bellidir. */
export const homeWish = (text: string): boolean => HOME.test(fold(text)) && /\b(ac|kapat|yak|sondur|kis)\w*$/.test(fold(text));

export const forbids = (text: string): boolean =>
  /\S (?:ac|kapat|kis|yukselt|artir|arttir|azalt|dusur|baslat|durdur|cal|sil|kilitle|gec|degistir|yap|uyut|calistir|gonder|dokun|susturma|indir|oynat|unut)m[ae](?:yin|yiniz|sana|sen|yelim)?(?: (?:lutfen|sakin|artik|ama|jarvis|velmor))?$/.test(fold(text)) && !/\bunutma\b/.test(fold(text)) && !isAsking(text);
const isAsking = (text: string) => /\?\s*$/.test(text);

/** Söz yarım mı? "aç", "sesi", "bana bir": benzetmeye çalışmadan sorulur. */
export function unfinished(text: string): boolean {
  const core = fold(text).split(" ").filter((x) => !EMPTY.test(x)).join(" ");
  return !core || VERB_ASK.some(([re]) => re.test(core)) || NOUN_ASK.some(([re]) => re.test(core));
}

/**
 * Hiçbir yola uymayan söze çıkmaz sokak yerine sıradaki adım: eksik olanı sorar, yapamadığını açıkça söyler,
 * anlatılanı dinler, bilgi sorusunda uydurmayıp aramayı önerir.
 */
export function clarify(text: string, c: ChatContext): string {
  const { talk } = c;
  const said = text.trim().replace(/[.!?…]+$/, "");
  const t = fold(said);
  const core = t.split(" ").filter((x) => !EMPTY.test(x)).join(" ");
  const search = (say: string, query = talk.asked ?? said) => {
    talk.expects = undefined;
    talk.offer = { kind: "search", query };
    return address(say, c.honorific);
  };
  const ask = (say: string, expects?: Expect) => {
    talk.offer = undefined;
    talk.expects = expects;
    return address(say, c.honorific);
  };

  if (!core) {
    if (/^(evet|olur)$/.test(t)) return ask("Neye evet dediğinizi kaçırdım. Ne yapmamı istersiniz?");
    return ask(t.split(" ").length > 1 || /^(bana|bir|bi)$/.test(t) ? "Sözünüz yarım kaldı galiba. Devam edin, dinliyorum" : "Buyurun, sizi dinliyorum");
  }
  if (/^(evet|olur|aynen)$/.test(core)) return ask("Neye evet dediğinizi kaçırdım. Ne yapmamı istersiniz?");
  if (/^(baska|baska bir|daha|devam( et)?|tekrar|yine)$/.test(core)) return ask("Neyin devamını istersiniz? Örneğin “film öner” ya da “fıkra anlat”");
  const verb = VERB_ASK.find(([re]) => re.test(core));
  if (verb) return ask(verb[2], verb[1] ? { kind: "fill", before: "", after: verb[1] } : undefined);
  const noun = NOUN_ASK.find(([re]) => re.test(core));
  if (noun) return ask(noun[2], noun[1] ? { kind: "fill", before: noun[1], after: "" } : undefined);

  if (/^ses\w* (\S+ )*\d+\S*( yap| getir| ayarla)?$/.test(core)) return ask("Ses düzeyi 0 ile 100 arasında olabilir. Kaç yapayım?", { kind: "fill", before: "sesi", after: "yap" });
  if (/^(\S+ ){1,3}(saniye|dakika|saat)$/.test(core)) {
    talk.expects = undefined;
    talk.offer = { kind: "do", text: `${said} sonra haber ver` };
    return address(`${said} dolunca haber vereyim mi?`, "").replace(/\?.*$/, "?");
  }
  const remind = /^(.+) hatirlat\w*$/.exec(core);
  if (remind) {
    const what = said.split(/\s+/).filter((x) => !EMPTY.test(fold(x)) && !/^hatirlat/.test(fold(x))).join(" ");
    return ask("Ne zaman hatırlatayım? Örneğin “10 dakika sonra” ya da “akşam 8'de” deyin", { kind: "fill", before: what, after: "hatırlat" });
  }

  const act = /^(.+?) (?:uygulamasini |oyununu |programini )?(ac|kapat|baslat|calistir|indir|kaldir|kilitle|yak|sondur|as)$/.exec(core);
  if (HOME.test(core) && (act || /\b(?!yakla|yakin|acikla|acik\b|kisa|kisi|kisin)(ac|kapat|yak|sondur|kis|calistir|kilitle|temizle)\w*\b/.test(core))) {
    const at = said.split(/\s+/).findIndex((x) => HOME.test(fold(x)));
    const thing = said.split(/\s+/).slice(0, at + 1).filter((x) => !EMPTY.test(fold(x))).join(" ");
    return ask(`Evdeki eşyalara bağlı değilim, bu yüzden “${thing}” kısmını yapamam. Bilgisayardaki uygulamaları, sesi ve parlaklığı yönetebilirim`);
  }
  if (/\b(mesaj|mail|eposta|e posta|sms)\w* (at|gonder|yaz|yolla)\w*\b|\b(yaz|mesaj at|haber ver)\w* (anneme|babama)\b|\b\w+(ma|me|a|e) yaz$/.test(core)) {
    talk.expects = undefined;
    talk.offer = { kind: "do", text: "whatsapp'ı aç" };
    return address("Sizin adınıza mesaj gönderemem, onu siz yazmalısınız. WhatsApp'ı açayım mı?", c.honorific);
  }
  if (/\b(telefon et|telefon ac|cagri yap)\w*\b|\S+[iu] ara$/.test(core)) return search("Telefon araması yapamam. İnternette arayayım mı?");
  if (/\b(siparis (ver|et)|satin al|(?:yemek|pizza|doner|hamburger|margarita|lahmacun) soyle|bilet al|rezervasyon yap)\w*\b/.test(core)) return search("Sipariş veremem ve satın alamam, ama doğru sayfayı bulabilirim. İnternette arayayım mı?");

  if (act && act[1]!.split(" ").length <= 3 && /^(ac|kapat|baslat|calistir)$/.test(act[2]!)) {
    const name = said.split(/\s+/).filter((x) => !EMPTY.test(fold(x))).slice(0, act[1]!.split(" ").length).join(" ");
    return act[2] === "kapat" ? ask(`“${name}” adında açık bir uygulama bulamadım. Adını başka türlü söyler misiniz?`) : search(`“${name}” adında kurulu bir uygulama bulamadım. İnternette arayayım mı?`, name);
  }

  const heard = listen(text, c);
  if (heard) return heard;

  if (/\?\s*$/.test(text) || /\b(ne|nedir|kim|kimdir|nerede|neresi|kac|nasil|neden|niye|nicin|hangi|hangisi|ne zaman|mi|mu|midir)\b/.test(exclaimed(t))) {
    if (/\b(sence|bence)\b/.test(t)) return ask("Bu konuda sağlam bir fikrim yok, uydurmak da istemem. Siz ne düşünüyorsunuz?", TELL);
    if (/\b(yapayim mi|yapmali miyim|edeyim mi|gideyim mi|alayim mi)\b/.test(t)) return ask("Karar sizin; ben olsam en iyi ve en kötü ihtimali yan yana yazardım. Sizi en çok düşündüren ne?", TELL);
    return search(talk.looked ? "Bunun cevabını bilmiyorum. Vikipedi ile Vikiveri'ye baktım, kesin bir şey bulamadım; uydurmak da istemem. İnternette arayayım mı?" : "Bunun cevabını bilmiyorum, uydurmak da istemem. İnternette arayayım mı?");
  }
  if (core.split(" ").length === 1 && core.length >= 3) {
    talk.expects = undefined;
    talk.offer = { kind: "do", text: `${said} nedir` };
    return address(`“${said}” derken ne istediğinizi anlayamadım. Ne olduğunu anlatayım mı?`, c.honorific);
  }
  return search("Bunu anlayamadım. Başka türlü söyler misiniz, yoksa internette arayayım mı?");
}
