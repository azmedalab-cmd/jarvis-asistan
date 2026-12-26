import { fold } from "./text";

/**
 * Gündelik Türkçe söz varlığı. İki iş görür: doğru yazılmış sözü tanıyıp ona dokunmamak, yanlış yazılanı en yakın gerçek söze çevirmek.
 * Kökler yazılır; ekler (`NOUN_END`, `VERB_END`) hesaplanır. Liste elle yazıldı, dışarıdan alınmadı.
 */

/** Velmor'un anladığı isteklerde geçen adlar: düzeltirken öne çıkar. */
const WISH_NOUNS =
  "saat dakika saniye gün hafta ay yıl tarih takvim ajanda etkinlik toplantı randevu hava derece yağmur kar güneş rüzgar şemsiye mont konum haber gündem spor ekonomi teknoloji magazin " +
  "atatürk dünya uzay gezegen ülke şehir başkent nüfus " +
  "uygulama program site sayfa pencere sekme ekran monitör masaüstü klasör dosya ayar bildirim bilgisayar laptop telefon tarayıcı internet kamera mikrofon hoparlör kulaklık fare klavye ışık parlaklık ses düzey seviye " +
  "müzik şarkı parça liste video film dizi oyun kitap roman yemek tarif öneri fikir fıkra şaka masal hikaye bilmece şiir bilgi soru cevap mod sayaç zamanlayıcı kronometre alarm hatırlatma hatırlatıcı süre " +
  "not hafıza şifre doğum yaş isim ad özet pilot küre atölye model hologram motor sunum egzersiz tekrar set duruş hareket antrenman balon meyve ritim " +
  "pil şarj işlemci bellek disk pano başlangıç çöp güç performans tasarruf arama kutu düğme bağlantı başlık metin yazı " +
  "başkent nüfus ülke şehir para dolar euro lira kur yüzde indirim kare kök kilo gram metre kilometre mil litre santim " +
  "sınav ödev ders çalışma anahtar ilaç çamaşır su kapı ocak fırın anne baba abla kardeş arkadaş hesap makine defter";

/** Gündelik adlar ve sıfatlar: doğru yazılınca tanınır, düzeltirken geride kalır. */
const NOUNS =
  "abi adam adres ağaç ağız ağrı aile akıl akşam alan alışveriş altın amaç amca an anı anlam ara araba aralık arka armağan artık asker aşk at ateş avukat ayak ayakkabı ayna ayrıntı " +
  "bacak bahar bahçe bakım bakkal balık banka banyo bardak barış baş başarı başkan batı bayram bayrak beden bel belge ben beyaz beyin bilim bilet bina birey biçim bisiklet bitki bluz boğaz borç boş boy boya boyut bölge bölüm börek böcek buz burun burç bulut büro büyük " +
  "cadde cam can cep ceza ceket cins cuma cumartesi cümle cüzdan çaba çağ çakmak çanta çarşamba çarşı çay çatal çerçeve çevre çiçek çift çiftlik çikolata çizgi çizim çocuk çorap çorba çöl çözüm " +
  "dağ daire dal dalga damla dayı deniz denge deney dere dergi deri derin dernek dert destek detay devlet dış diş dil din dinlenme diyet doktor dolap dost doğa doğu doğru dönem dua dudak durak durum duvar duygu dünya düğün düşman düşünce düzen " +
  "eczane efendi eğitim ekmek ekim elbise elektrik elma emek enerji engel erkek eser esnaf eşya eş et etek ev evrak eylül eylem eğlence ekip ekipman el " +
  "fabrika fark fatura fayda fakülte fotoğraf fırsat fırtına fincan fiyat form futbol fuar garaj gazete gece gelecek gelir gemi genç gerçek geri gezegen gezi göl gömlek görev görüntü görüş göz gözlük grup gül güven güney gürültü güzel gölge gider gitar " +
  "hak hal hala halı halk hamur harf harita hasta hastane hastalık hata hayal hayat hayvan haziran hece hedef hedefler hediye hemşire hırsız hız his hikaye hizmet hoca hukuk hücre horoz " +
  "ırmak ısı iç içecek içerik ihtiyaç iklim ilgi ilk iletişim ilişki imza inanç insan iplik irade iş işlem istek ikiz istasyon istanbul ishal işaret iyilik izin " +
  "kadın kağıt kahvaltı kahve kalabalık kalem kalp kan kanal kanat kanun kapak kar karar karanlık kardeş karı kart kartal karın karton kasa kasım kaş kat kavga kaza kazak kedi kelime kemer kemik kenar kent kere kesim kimlik kir kira kış kısım kız kitaplık kol koltuk komşu konser konu konuk konuşma koku kopya koridor korku koyun köpek köprü köşe köy kulak kum kural kurs kurum kuş kutu kuzen kuzey kültür kütüphane küçük kaynak kaynana kargo kaset " +
  "lamba limon lise lokanta liman maaş maç madde mağaza mahalle makarna mahkeme makale market marş masa mart mavi mayıs maymun mektup meslek mesele mesaj mesafe metal mevsim meydan meyve mide millet millî minder misafir miktar moral mutfak mutluluk mutlu mühendis müdür müşteri müze mor " +
  "nefes neden nehir nisan nokta numara nine nesne ocak oda odun ofis oğul okul okur olay omuz orman orta ortak ortam otel otobüs otomobil oyuncak oyuncu " +
  "ödül ödeme öfke öğle öğrenci öğretmen ölüm ömür ön önem örnek örümcek öğrenim özel özellik özgürlük " +
  "pahalı paket palto pantolon park parmak parti pasta patates patron pazar pazartesi pembe perde perşembe peynir pilav pirinç plan plaj polis politika portakal posta proje puan problem " +
  "radyo rakam rapor renk resim ressam rol ruh rüya rahat roket saç saha sahil sahip sahne sakin salata salı salon sanat sanatçı sandalye saray sarı savaş sayfa sayı sebep sebze seçenek seçim sene serin servis sevgi sevinç seyahat sıcak sıkıntı sınıf sınır sıra sistem siyah sıcaklık soğuk soğan sokak son sonuç sorun sorumluluk soyadı söz sözlük stres strateji suç süt sürpriz sürücü şans şapka şarap şart şeker şey şirket şoför şubat " +
  "tabak tablo takım tane taraf tarih tarla taş taşıt tatil tat tatlı tavan tavuk taze tebrik teknik tekerlek tehlike tel temel temizlik tepe ter terlik test teyze tıp ticaret top toplam toprak torun trafik tren tuz tuvalet tür türk tüketim " +
  "uçak uçuş uyku uyum uzay uzman uzun ücret ülkü ümit ürün üst üye üniversite üzüm vakit vapur vatan vergi vücut yabancı yakın yalan yalnız yan yanlış yaprak yarar yarı yarış yardım yastık yasa yatak yavaş yaz yağ yatırım yeğen yemin yer yeşil yetenek yıldız yol yolcu yolculuk yorgun yorum yön yöntem yumurta yurt yüz yüzük yüzey yük yürek yaşam " +
  "zaman zar zarar zarf zeka zemin zengin zeytin zil ziyaret zor zorluk " +
  "tünel kule deprem volkan okyanus ada kıta sınır anayasa cumhurbaşkanı başbakan padişah imparatorluk savaş antlaşma icat keşif buluş atom molekül element hücre gezegen yıldız galaksi uydu ışın dalga frekans hız kuvvet kütle ağırlık hacim basınç sıcaklık enerji elektrik mıknatıs " +
  "kaplan aslan fil zürafa balina köpekbalığı yunus kelebek arı karınca yılan kaplumbağa penguen ayı kurt tilki tavşan fare inek koyun keçi at eşek deve kartal baykuş papağan " +
  "türkiye almanya fransa italya japonya ispanya amerika ingiltere rusya çin hindistan yunanistan kanada brezilya mısır istanbul ankara izmir berlin münih hamburg köln frankfurt paris londra viyana roma tokyo antalya bursa new york " +
  "akl karn burn ağz omz oğl şehr ism resm vakt fikr nehr şekl boyn göğs beyn izn ömr metn aln zehr keşf kayb hâl " +
  "keyif keyf belgesel gezegen inek öğün muayene fahrenhayt santigrat mililitre santimetre kilogram ton hız uydu sanatçı dedektif çizgi film robot kod şifre parola bölüm konser stadyum çöl orman uygarlık mililitre santim metrekare gram jüpiter mars venüs satürn uranüs neptün merkür plüton galaksi gökyüzü zeki sıkkın haklı haksız delik bozuk kral kilit sır rekor direksiyon tahta kambur çekmece alerji karekök yılbaşı komedi matematik pizza robot kupa arife voleybol basketbol tenis protein yamuk badana eşofman ritim alıştırma butonu vefat fetih boya yapım aptal salak akıllı tembel çalışkan cesur korkak sinirli heyecanlı meraklı canlı kapı menajer beste tercih çeviri tercüme çevirmen bekleme kaldırım " +
  "menajer asistan menü seçenek reklam abone kanal yayın bölüm sezon oyuncu yönetmen yazar şair ressam besteci futbolcu şampiyon lig kupa gol puan skor takım animasyon görsel logo tasarım sürüm güncelleme hata kod proje sohbet mesaj ajan anlama";

/** Kısa ama sık fiiller; "ol", "et" gibi iki harfliler ekleriyle tanınır. */
const WISH_VERBS =
  "aç kapat başlat çalıştır etkinleştir aktifleştir oluştur kaydet hatırlat hatırla göster söyle listele artır arttır azalt yükselt düşür kıs durdur duraklat oynat çal geç değiştir oku yaz ara araştır bul anlat öner ver bitir kur iptal sil ekle kaldır sıfırla taşı kilitle uyut uyandır karart tıkla kaydır çevir topla ayır say yap ayarla aktar indir yenile konuş dinle dinlet izle oyna çalış özetle hesapla bekle sustur tekrarla unut";
const VERBS =
  "ol et git gel gir çık kal al at tut bak gör bil iste iç ye sev seç koy koş kes kır kaç kork kız yat kalk uyu uyan yürü yüz uç düş dur dön geçir getir götür gönder güldür gül ağla anla an ara at bağla bas başla bekle belirle benze besle bırak bin bit böl boz büyü bakıver çek çiz çöz çalın dağıt dayan dene denk dik diz doğ dol doldur doy dökül duy dinlen düşün düzelt düzenle " +
  "eğlen ekle emret eri es geliş gerek gerekiyor gez giy göm gönder görün görüş hazırla hisset ilgilen ilerle inan incele ince in itiraz iyileş izin kaldır kalk kapan kapla karış karşılaş karşılaştır kat katıl kay kaybet kaybol kayna kaz kazan kirlen kok konuş koru kullan kurtar kurul küs mırılda oluş onayla onar otur oyala öde öğren öğret öl ölç öp paylaş pişir planla sakla sal san sar sat satın savun seslen sevin sık sıkıl sil sinirlen soğu sok sor sun sür sürdür süsle şaşır tanı tanış tanıt taşın temizle tercih tüket uğra ulaş um unut uygula uyar uzat üret üşü üz üzül vazgeç var vur yağ yak yaklaş yan yanıtla yapış yaşa yaşlan yayınla yerleştir yet yetiş yık yıka yolla yorul yut yuvarla zıpla zorla " +
  "ağrı bat yönet devral indir uzan üşen boşver fethet acık patlat edel teslim çiz git delir şaşırt gözet kaydır özle bıktır hazırlan giyin soyun gözük geliştir kestir boyat çök don kasıl takıl buluş çağır dilen ısın ısıt kesil kapıl kaydol katla kopyala yapıştır sıkıştır hallet hallol becer dert güncelle çekil";

/** Ek almadan, olduğu gibi tanınan sözler */
const WORDS =
  "ve ile ama fakat ancak çünkü eğer ki de da mi mı mu mü ya yani hani işte şey bir bi bu şu o ben sen biz siz onlar bana sana ona bize size onlara beni seni onu bizi sizi onları benim senin onun bizim sizin onların bende sende onda bizde sizde benden senden ondan bizden sizden benimle seninle onunla bizimle sizinle " +
  "bunu şunu buna şuna bunun şunun bunda şunda bundan şundan bununla şununla bunlar şunlar bunları şunları böyle şöyle öyle burada şurada orada burası şurası orası buraya şuraya oraya buradan şuradan oradan burda şurda orda " +
  "ne neler neyi neye neden niçin niye nasıl nasılsın nasılsınız nerede nereye nereden neresi nere nerde kim kimi kime kimin kimler kimdir nedir kimsin hangi hangisi kaç kaçta kaçıncı kaça kadar ne zaman mısın misin musun müsün mısınız misiniz musunuz müsünüz mıyım miyim muyum müyüm mıyız miyiz mıydı miydi " +
  "bugün yarın dün şimdi sonra önce hemen artık hala hâlâ henüz bazen her hep hiç hiçbir hepsi herkes herşey bütün tüm bazı biraz birazcık çok az daha en pek fazla gayet oldukça sadece yalnız yalnızca bile tekrar yeniden gene yine belki galiba sanırım bence sence kesinlikle tabii tabi elbette evet hayır yok var değil tamam peki olur olmaz lütfen acaba keşke meğer sanki " +
  "günaydın merhaba selam naber hoşça görüşürüz teşekkür teşekkürler sağol sağ ol rica ederim eyvallah iyi kötü güzel çirkin yeni eski uzun kısa geniş dar yüksek alçak düşük hızlı yavaş kolay zor ucuz pahalı temiz kirli açık kapalı dolu boş sıcak soğuk ılık tatlı tuzlu ekşi acı erken geç yakın uzak doğru yanlış önemli gerekli lazım mümkün belli hazır mutlu üzgün yorgun hasta aç tok parlak karanlık koyu sessiz sessize gürültülü komik ilginç sıkıcı harika süper mükemmel muhteşem berbat " +
  "sıfır bir iki üç dört beş altı yedi sekiz dokuz on yirmi otuz kırk elli altmış yetmiş seksen doksan yüz bin milyon milyar yarım buçuk çeyrek birinci ikinci üçüncü dördüncü beşinci ilk son sonraki önceki sıradaki öbür diğer başka aynı farklı bazıları birkaç çeşitli " +
  "artı eksi çarpı bölü üssü içinde dışında üstünde altında yanında arasında önünde arkasında karşısında hakkında ilgili göre doğru karşı rağmen beri dolayı itibaren boyunca sırasında için üzere gibi " +
  "sabah öğlen akşam akşama sabahları akşamları gece geceler geceleri haftaya bugünlerde gününüz günler akşamlar aşağı yukarı sola sağa sol sağ soldaki sağdaki ileri geri içeri dışarı dışarısı kırmızı mavi yeşil sarı beyaz siyah mor pembe turuncu gri kahverengi " +
  "türkçe almanca ingilizce fransızca hem hadi haydi yoksa zaten birazdan devam emin kimse kimseyi kimseye off ohh aferin neyin nesi hangisiydi oldukları yapımı ezberden resmen bikere birkere bari neredeyse zorunda asla nihayet herhalde sırf ayrıca üstelik hatta hepiniz hepimiz ikimiz ikiniz kendiliğinden hoş geldin güle " +
  "atatürk einstein everest jüpiter mars venüs satürn merkür dünya güneş avrupa asya afrika osmanlı minecraft python fotosentez yapay zeka zekâ canım efendim valla vallahi aslında mesela örneğin özellikle genelde genellikle neyse demek denir denen diye dedi dedim diyor diyorum olan olarak olduğu olsun oldu olacak olmuş olur etme etmek bitti kaldı kalan yaklaşık toplam napıyorsun ne haber simge uçta " +
  "birşey bişey bir şey şeyler herhangi kendi kendim kendini kendin kendine neydi kimdi nerdeydi vardı yoktu değildi iyiyim kötüyüm kocaman küçücük şampiyonu";

const split = (list: string): string[] => [...new Set(list.split(/\s+/).filter(Boolean))];

/** Ad ekleri: çoğul, iyelik, durum, bildirme. Sıra gerçekteki gibidir, uyum aranmaz (yazılış sadeleştirilmiştir). */
const POSS = "(?:y?[iu]m|n?[iu]n|s?[iu]|[iu]m[iu]z|[iu]n[iu]z|m|n|m[iu]z|n[iu]z|l[ae]r[iu])";
const CASE = "(?:n?[iu]n?|y?[iu]|n?[ae]|y?[ae]|n?[dt][ae]n?|y?l[ae]|n?c[ae]|ki(?:ler)?|[dt][ae]ki(?:ler)?|d[iu]r|t[iu]r|yd[iu]|[dt][iu]|m[iu]s|s[iu]z|l[iu]|l[iu]k|c[iu])";
const NOUN_END = new RegExp(`^(?:l[iu]k?|s[iu]z|c[iu]|c[iu]k)?(?:l[ae]r)?${POSS}?${CASE}{0,2}(?:y?[iu]m|y?[iu]z|s[iu]n(?:[iu]z)?|d[iu]r)?$`);
/** Fiil ekleri: çatı, olumsuzluk, yeterlik, zaman, kişi ve sık ulaçlar */
const PERSON = "(?:[iu]m|y[iu]m|s[iu]n|s[iu]n[iu]z|[iu]z|y[iu]z|l[ae]r|m|n|k|n[iu]z)?";
/** "yap-ma-dım" ve "yap-ama-dım", "anla-yama-dım", "gel-eme-m" */
const NEG = "(?:(?:y?[ae])?(?:m[aeiu]|m[ae]z))?";
const TENSE =
  `(?:[iu]?yor(?:d[iu]|m[iu]s|sa)?|[iu]yo|yo|y?[ae]c[ae][kg](?:t[iu])?|[ae]?r(?:d[iu]|s[ae])?|[iu]r(?:d[iu]|s[ae])?|[dt][iu]|m[iu]s(?:t[iu])?|s[ae](?:yd[iu])?|m[ae]l[iu]|y?[ae]|z|c[ae])`;
const GERUND = "(?:y?[ae]m[ae]m|m[ae]k?(?:t[ae]n?|l[ae]|s[iu]|m|y[iu]|y[ae]|n[iu]z?|s[iu]n[iu]|m[iu]z?|n)?|y?[iu]nc[ae]|y?[ae]r[ae]k|y?[iu]p|y?[ae]n(?:l[ae]r)?(?:[iu]|[ae]|d[ae]n?)?|d[iu][kg](?:[iu]m|[iu]n|[iu])?(?:[ae]|d[ae]n?|[iu])?|t[iu][kg](?:[iu]m|[iu]n|[iu])?(?:[ae]|d[ae]n?|[iu])?|y?[iu]n(?:[iu]z)?|s[ae]n[ae]|s[iu]n(?:l[ae]r)?|y?[ae]l[iu]m|y?[ae]y[iu]m|y?[iu]ver|y?[iu]s|m[ae]d[ae]n)";
const VERB_END = new RegExp(`^(?:y?[ae]bil|t|[iu]?l|[iu]n|t[iu]r|d[iu]r)?${NEG}(?:(?:y?[ae]bil)?${TENSE}${PERSON}|${GERUND})?$`);

/** En sık yazılan tam sözler: düzeltirken en yakın olan bunlardan aranır. Tek başına ek almazlar. */
const COMMON =
  "eder ediyor ediyo oluyo yazıyo eden etti oldu olur oluyor olacak olsun olmuş var yok saat kaç nasıl nasılsın ne neden niye neler nedir kim kimdir nerede neresi hangi hangisi zaman kadar bugün yarın şimdi sonra önce akşam sabah gece geceler günaydın " +
  "söyle anlat göster aç kapat başlat durdur kapa kur çal ara bul oku yaz sil ekle öner hatırlat hatırla unutma listele tekrar devam bitir geç gönder yükselt artır azalt kıs kes bekle yap ver bak gel git dur " +
  "bana beni benim sana seni senin bunu şunu onu biraz daha çok az en iyi güzel yeni eski büyük küçük yüksek parlak karanlık bir iki üç dört beş altı yedi sekiz dokuz on yirmi otuz kırk elli yüz bin yarım buçuk çeyrek " +
  "çarpı bölü artı eksi yüzde yüzü hava yağmur tarih gün ay yıl yıldayız günlerden dakika saniye saatlik dakikalık müzik şarkı ses sesi ışık ekran ekranı ekranları mikrofonu kamerayı modu modunu hakkında ile ilgili için gibi ama " +
  "yatıyorum gidiyorum geliyorum istiyorum biliyorsun biliyor musun misin mısın müsün miyim lazım gerek teşekkürler merhaba selam görüşürüz lütfen tamam evet hayır geçti kaldı bitti icat etti çizdi yazdı buldu yaptı keyfin adın adım";
const UNITS = "km cm mm kg gr ml lt cl tl mb gb tb kb kw fit inç mil yarda pound ons libre derece dk sn usd eur tv pc usb cd";

export interface Stem {
  /** Doğru yazılışı */
  spell: string;
  key: string;
  end: "noun" | "verb" | "none";
  /** Velmor'un anladığı isteklerde geçer */
  wish: boolean;
  /** Yalnızca belirli bir ekle görülen kök: "ışığ-ı", "başl-ıyor" */
  only?: RegExp;
}

/** Yumuşama: ışık → ışığ-ı, kitap → kitab-ı, git → gid-iyor. Sadeleşince ç ile c aynıdır. */
const SOFT: Record<string, [string, string]> = { k: ["g", "ğ"], p: ["b", "b"], t: ["d", "d"] };
function stems(list: string, end: Stem["end"], wish: boolean): Stem[] {
  return split(list).flatMap((spell) => {
    const key = fold(spell);
    const out: Stem[] = [{ spell, key, end, wish }];
    const soft = SOFT[key.at(-1)!];
    if (soft && end !== "none" && key.length > 2) out.push({ spell: spell.slice(0, -1) + soft[1], key: key.slice(0, -1) + soft[0], end, wish, only: /^[aeiu]/ });
    // "Başla" → "başlıyor", "söyle" → "söylüyor"
    if (end === "verb" && /[ae]$/.test(key) && key.length > 2) out.push({ spell: spell.slice(0, -1), key: key.slice(0, -1), end, wish, only: /^[iu]yo/ });
    return out;
  });
}

let all: Stem[] | undefined;
let first: Map<string, Stem[]> | undefined;
export const common = (): Set<string> => (often ??= new Set(COMMON.split(" ").map(fold)));
let often: Set<string> | undefined;
export function lexicon(): Stem[] {
  return (all ??= [...stems(WISH_VERBS, "verb", true), ...stems(WISH_NOUNS, "noun", true), ...stems(COMMON, "none", true), ...stems(UNITS, "none", false), ...stems(WORDS, "none", false), ...stems(VERBS, "verb", false), ...stems(NOUNS, "noun", false)]);
}

const VOWEL = /[aeiou]/;
/** Türkçede iki ünlü yan yana gelmez; "y", "n", "s", "m" kaynaştırması yalnızca ünlüden sonradır. "sarkii", "sinavmi" bu yüzden söz sayılmaz. */
function joins(stem: Stem, rest: string): boolean {
  if (/[aeiou]{2}/.test(rest)) return false;
  const next = rest[0]!;
  if (VOWEL.test(stem.key.at(-1)!)) return !VOWEL.test(next) && next !== "t";
  if (/[yz]/.test(next)) return false;
  if (stem.end === "verb") return !/[nkrl]/.test(next) && rest !== "t";
  return next !== "n" && (next !== "m" || /^m[iu]s/.test(rest)) && !/^s[iu]$/.test(rest) && !/^s[iu]n/.test(rest);
}
export const fits = (stem: Stem, rest: string): boolean => stem.only && !stem.only.test(rest) ? false : !rest || (stem.end !== "none" && joins(stem, rest) && (stem.end === "noun" ? NOUN_END : VERB_END).test(rest));

const seen = new Map<string, boolean>();
/** Doğru yazılmış gündelik bir söz mü? Kısa kökler ("aç", "at") uzun eklerle her şeye benzemesin diye sınırlıdır. */
export function isWord(word: string): boolean {
  const w = fold(word);
  const known = seen.get(w);
  if (known !== undefined) return known;
  if (!first) {
    first = new Map();
    for (const s of lexicon()) first.set(s.key.slice(0, 2), [...(first.get(s.key.slice(0, 2)) ?? []), s]);
  }
  const yes = (first.get(w.slice(0, 2)) ?? []).some((s) => w.startsWith(s.key) && fits(s, w.slice(s.key.length)));
  if (seen.size > 4000) seen.clear();
  seen.set(w, yes);
  return yes;
}
