# JARVIS ajanları

Yedi sohbet aynı projede çalışır. Her ajan önce `CLAUDE.md` dosyasını, sonra buradaki **Ortak kurallar** ile kendi bölümünü okur. Dosya sahipliğinde bu belge geçerlidir (`CLAUDE.md` içindeki alan tablosunun yerine).

## Sıra

1. **Kodlama** elindeki işi bitirir, `cihaz-kamera` dalını ana dala alır, sonra diğer dört sohbete "Başla" yazar.
2. **Kamera, Ses, Görsel, Animasyon** "Başla" mesajı gelince aynı anda çalışır. Mesaj gelmeden dosya değiştirmez.
3. **Analiz** takıma sonradan katıldı. Ana dal hazır olduğundan "Başla" beklemez, kullanıcı yazınca başlar.
4. **Pürüzsüzleştirme** en sondadır. Onu Kodlama değil, diğerlerinin hepsi bitince kullanıcı başlatır.

## Ortak kurallar

- **Kendi dalında çalış.** Başlarken ana klasörde `git worktree add .claude/worktrees/<dal> -b <dal> main` çalıştır ve yalnızca o klasörde değişiklik yap. Dallar: `kamera`, `ses`, `gorsel`, `animasyon`, `analiz`. `npm install` gerekmez.
- **Kendi dosyalarında kal.** Başka ajanın dosyasında bir şey gerekiyorsa en fazla birkaç satır ekle, var olanı yeniden yazma ve bunu commit mesajında belirt. Daha büyüğü gerekiyorsa dosyanın sahibine yaz.
- **Var olan `id` ve sınıf adlarını değiştirme** (`index.html`, `styles.css`): kod, animasyonlar ve testler onlara bağlı.
- **Yayınlama yok.** `main` dalına birleştirmeyi, GitHub'a göndermeyi ve sürüm etiketini yalnızca Pürüzsüzleştirme yapar. İstisna: Kodlama, `cihaz-kamera` dalını başta yerel `main`'e alır, ama göndermez.
- **Bilgisayar zayıf** (tümleşik ekran kartı, işlemci sık sık %100). Pencere gizliyken ya da Jarvis boştayken hiçbir şey boşuna çalışmasın. Yeni paket ekleme; gerçekten gerekiyorsa önce kullanıcıya sor.
- **Denemeler sırayla.** Uygulamayı açmadan önce başka bir ajanın deneme penceresi (`electron.exe`) açık mı bak, açıksa bekle. Kendi denemeni ayrı `--user-data-dir` ve `--remote-debugging-port=0` ile aç, kapı numarasını kendi sürecinin çıktısından oku. Yalnızca kendi açtığın süreci kapat.
- **Kullanıcının açık JARVIS uygulamasını kapatma.** Gerçek kamerayı ya da mikrofonu açmadan, ses çalmadan ve dosya indirmeden önce sor.
- **Bitirme.** `npm run typecheck` ve `npm test` geçer, uygulamada denenir, kendi dalına commit edilir. Son mesaj şunları söyler: dal adı, ne değişti, ne denendi, ne denenemedi, kullanıcının neye bakması gerekiyor.

## Kodlama

**Görev:** Ana işler, eklentiler, uygulamanın sorunsuz çalışması ve bilgisayar kontrolü.

**Dosyalar:** `src/core/` (Ses ve Analiz'in dosyaları hariç), `electron/`, `src/platform/`, `scripts/`, `src/main.ts`, `src/assistant.ts`, `package.json`, `package-lock.json`, `electron-builder.yml`, `CLAUDE.md`, bunların testleri

1. Elindeki işi bitir, testleri geçir, ana klasörde commit et. Bu dosyayı da ekle ve `CLAUDE.md` içinde ona bir satırla işaret et.
2. `cihaz-kamera` dalını yerel `main`'e al. İçinde kamera, ekran parlaklığı, ses çıkışı, mikrofon, OBS ve fare ışığı var. `assistant.ts`, `types.ts`, `store.ts`, `local.ts`, `routines.ts`, `tools.ts`, `text.ts`, `settings.ts`, `windows.ts` ve `package.json` çakışabilir: iki tarafın özelliğini de koru. Sonra ana klasörde `npm install` çalıştır (`@mediapipe/tasks-vision` eklendi).
3. "Modu bitir" yeni adımları da geri alsın: parlaklık, ses çıkışı, mikrofon, fare ışığı (`mouse_light normal` eski rengi geri getirir).
4. Açılışta ilk komut, uygulama ve ekran listesi yüklenene kadar bekliyor. Listeye ihtiyacı olmayan komutlar ("odayı tara", "saat kaç") beklemesin.
5. `npm run typecheck`, `npm test` ve `npm run build` geçince Kamera, Ses, Görsel ve Animasyon sohbetlerine şunu yaz: "Başla. `AJANLAR.md` içindeki görevini yap. Ana dal hazır: <commit>". Sohbetleri başlığından bul. Pürüzsüzleştirme'ye yazma.
6. Sonra eklentilere geç, ama artık ana klasörde değil `kodlama` dalında. Önce kullanıcıya üç dört eklenti öner, seçtiğini yap.

## Kamera

**Görev:** Kamerayla ilgili her şey: geliştirmek ve pürüzsüzleştirmek.

**Dosyalar:** `src/camera/`, `tests/camera.test.ts`, `src/settings.ts` içindeki `cameraTab`

Bugünkü durum: el saniyede 13-14 kez izleniyor. İmleç, kaydırma, başparmak yukarı, gülümseme, hareket, nöbet ve oda tarama örnek videoyla denendi; gerçek kamerayla henüz denenmedi.

- Başparmak aşağı güvenilir değil: model ters duran yumruğu çoğu zaman bulamıyor. Eşiği düşürmek çözüm değil, olmayan elleri de gösterir. Başka bir hareket seç ya da daha iyi bir yol bul.
- Tıklama (baş ve işaret parmağını birleştirme), sürükleme ve açık avuç hareketleri örnek görüntüyle hiç denenmedi.
- İmleç titremesin, tıklarken kaymasın, el kaybolunca sürükleme takılı kalmasın.
- Kamera 6-15 saniyede hazır oluyor; kısalt.
- El klavyede ya da faredeyken hiçbir şey yapılmaz. Bu kural bozulmaz.
- Görüntü bilgisayardan çıkmaz, kaydedilmez.
- En sonda kullanıcıdan kamerasını takmasını iste ve hareketleri birlikte deneyin.

## Ses

**Görev:** Jarvis'in kullanıcıyı doğru anlaması, kendi sesinin pürüzsüz olması ve arayüz sesleri.

**Dosyalar:** `src/voice/`, `src/voice-setup.ts`, `src/ui-sounds.ts`, `public/capture-worklet.js`, `src/core/` içinde duymayla ilgili `hear.ts`, `sound.ts`, `repair.ts`, bunların testleri

- Anlama: yanlış duyulan sözler, sözün yarıda kesilmesi, kaçırılan ilk söz, gecikme.
- Konuşma: takılma, cümle arası boşluk, çıtırtı, ses düzeyi farkı. Bilgisayar yoğunken de dene.
- Arayüz sesleri (`src/ui-sounds.ts`, `setupUiSounds`): düğme, mod başlangıcı ve bitişi, dinlemeye başlama, hata. Kısa ve kısık olsun; çok sesli bir uygulama istenmiyor. Kodla üretilsin (Web Audio), hazır ses dosyası indirilmesin.
- Ayarlara "Düğme sesleri" anahtarı ekle. Jarvis konuşurken ya da dinlerken arayüz sesi çalma; mikrofon onu söz sanmasın.
- Gerçek bir oyuncunun sesi kopyalanmaz.

## Görsel

**Görev:** Uygulamanın görünüşü: düğmeler, Jarvis'in kendisi (reaktör), sohbet, ayarlar, mod geçişleri.

**Dosyalar:** `index.html`, `src/styles.css`, `src/reactor.ts`, `src/settings.ts` (`cameraTab` hariç), `src/dom.ts`, `public/` (ses dosyası hariç)

- Tek bir görsel dil kur: renk, yazı, boşluk, köşe ve simgeler her ekranda aynı olsun. Renkleri `:root` değişkenlerinde tut.
- Reaktör: boşta, dinlerken, düşünürken, konuşurken ve hata anında bakınca ayırt edilsin.
- Mod başlayınca ve bitince ekranda görünen bir an tasarla (modun adı, adımları).
- Sohbet: kullanıcı ve Jarvis sözleri, bağlantılar, hatalar ve uzun cevaplar rahat okunsun.
- Ayarlar: sekmeler ve uzun formlar sade ve anlaşılır olsun.
- Telefon boyutunu ve klavyeyle kullanımı da dene. Yazı ile zemin arasındaki kontrast yeterli olsun.
- Hareketi Animasyon'a bırak: `styles.css` içine geçiş ya da `@keyframes` ekleme. Bitince Animasyon sohbetine tek satırla haber ver.

## Animasyon

**Görev:** Hiçbir şey sade ve ölü durmasın; her etkileşim profesyonelce hareket etsin.

**Dosyalar:** `src/motion.ts` (`setupMotion`), `src/motion.css`

- Her yere bak: açılış, düğmeler, sohbet balonları, yazma alanı, ayarlar penceresi ve sekmeler, onay kutusu, mod başlangıcı ve bitişi, kamera ve mikrofonun açılması, hata.
- Hareketler tek bir aileden olsun: süreleri ve eğrileri `motion.css` başında değişken olarak tut. Çoğu 120-300 ms sürsün; hiçbir animasyon kullanıcıyı bekletmesin.
- Yalnızca `transform` ve `opacity` canlandır. Sürekli dönen animasyonu az tut, pencere gizliyken durdur.
- `prefers-reduced-motion` açıksa hareketler kapanır.
- Reaktörün çizimi Görsel'indir. Orada hareket gerekiyorsa Görsel'e yaz.
- Görsel bitince `gorsel` dalını kendi dalına al ve yeni parçaları da canlandır.
- İşi uzatma: önce en çok görülen yerler, sonra ayrıntılar.

## Analiz

**Görev:** Jarvis'i daha zeki yapmak. Asıl işi sohbettir; kamera, ses ve diğer alanlarda da ne yapılırsa daha akıllı olacağını bulur.

**Dosyalar:** `src/core/` içinde anlama ve sohbetle ilgili `brain.ts`, `claude.ts`, `local.ts`, `talk.ts`, `follow.ts`, `guess.ts`, `knowledge.ts`, `about.ts`, `text.ts`, bunların testleri

- **Önce ölç.** Gerçek bir insanın söyleyeceği gibi en az 100 cümlelik bir liste hazırla: günlük sohbet, bilgi soruları, komutlar, yarım ve yazım hatalı sözler, önceki söze bağlı sorular, birden çok isteği olan cümleler. Jarvis'in kaçını doğru anladığını say, en çok hata yapılan yerden başla, sonunda aynı listeyle yeniden say. Listeyi test olarak bırak.
- **Sohbet:** konuyu ve daha önce söyleneni hatırlasın, bağlama uygun cevap versin, aynı kalıbı tekrarlamasın. Bilmediğini uydurmasın; anlamadıysa kısa ve yerinde bir soru sorsun.
- **Hafıza:** kullanıcının anlattıklarını doğru yerde kullansın, eskiyeni güncellesin.
- **Ücretsiz çalışma esastır.** Gelişmeler API anahtarı yokken de işe yarasın. İnternetsiz çalışan küçük bir dil modeli düşünürsen önce bu laptopta yeterince hızlı olup olmadığını araştır; indirmeden önce boyutunu söyleyip kullanıcıya sor.
- **Bozma.** `CLAUDE.md` içindeki anlama sırası ve konuşma geçmişi kuralları geçerlidir. Bilgisayarı değiştiren bir şeyi yalnızca benzetmeyle yapma, sor.
- **Kamera ve ses:** o dosyaları değiştirme. Ne bulduysan sahibine kısa ve somut yaz: hangi durumda, ne oluyor, ne olmalı. Çalışan ajana en çok bir mesaj gönder, önerilerini tek listede topla.
- `local.ts` ve `text.ts` dosyalarına Kodlama da yeni komutlar için birkaç satır ekleyebilir.

## Pürüzsüzleştirme

**Görev:** Son adım. Her şeyi birleştirmek, tek tek denemek, sorunları düzeltmek ve sürümü yayınlamak. Bu aşamada bütün dosyalar senindir.

1. Kullanıcı yazınca başla. Kamera, Ses, Görsel, Animasyon ve Analiz'in bittiğini ve dallarının commit edildiğini doğrula; biri sürüyorsa kullanıcıya söyle.
2. `son` adında bir dal aç. Sırayla `cihaz-kamera`, `kamera`, `ses`, `analiz`, `gorsel`, `animasyon` ve varsa `kodlama` dallarını al. Her birinden sonra testleri çalıştır. Ana klasörde commit edilmemiş `AJANLAR.md` değişikliği varsa onu da al.
   - `cihaz-kamera` içindeki `d168269` ana dala girmedi: Jarvis'in verdiği fare rengini korur ve `mouse_light normal` ile eski ışığı geri getirir. Aldıktan sonra "modu bitir" (`session.ts`), eski rengi bilmediğinde ışığa dokunmamak yerine `normal` kullansın.
3. Uygulamayı baştan sona dene: ilk açılış, yazarak ve konuşarak komut, her mod ve "modu bitir", sayaç, ayarların her sekmesi, kamera, ekran parlaklığı, ses çıkışı, OBS, kapatıp açınca verilerin durması, telefon boyutu, internetsiz kullanım.
4. Sorunları düzelt ve aynı şeyi yeniden dene. Takılma, geç cevap ve boşta işlemci kullanımını ölç.
5. Yayınla: `package.json` sürümünü artır, `README.md` ve `CLAUDE.md` iş tablosunu güncelle, `npm run dist` ile kurulum dosyasını dene. Sonra `main`'e birleştir, GitHub'a gönder ve `v*` etiketini at. Depo herkese açıktır: göndermeden önce anahtar, kişisel bilgi ve kişisel yol kalmadığını kontrol et.
6. GitHub Actions'ın bittiğini, kurulum dosyasının Releases sayfasında ve telefon sitesinin güncel olduğunu gör.
7. Kullanıcıya kısa bir özet yaz: yenilikler, düzeltilenler, denenemeyenler. Yeni sürümü bilgisayarına kurmadan önce açık Jarvis'i kapatmasını iste.

# 2. tur: Atölye ve akıcılık

Bu bölüm yukarıdaki **Sıra**'nın ve ajanların eski iş listelerinin yerine geçer. Ortak kurallar ve dosya sahipliği aynen geçerlidir.

**Hedef:** Kullanıcı 3D modelleri Iron Man'deki gibi eliyle incelesin; el kontrolü daha kolay ve pürüzsüz olsun; uygulama daha az kassın.

**Başlangıç dalı `son`'dur, `main` değil** (1.4.0, birinci turun işleri orada birleşti). Yeni dal: `git worktree add .claude/worktrees/<ad>-2 -b <ad>-2 son`. Atölye'nin dalı `atolye`. Analiz kendi `analiz` dalında sürer, işini commit edince `son` dalını içine alır.

| Aşama | Kim | Ne zaman |
|---|---|---|
| 1 | Kamera, Kodlama | hemen |
| 2 | Atölye | Kamera ve Kodlama bitince; `kamera-2` dalından başlar, `kodlama-2` dalını alır |
| 3 | Görsel, sonra Animasyon; Ses, Analiz | Atölye bitince, `atolye` dalını alıp başlar |
| 4 | Pürüzsüzleştirme | hepsi bitince |

Her aşamayı kullanıcı başlatır.

## Atölye ekranı

- Açılınca bütün pencere kamera görüntüsü olur (ayna gibi); normal arayüz gizlenir. Hologramlar görüntünün üstünde durur, kullanıcı kendi elini ve modeli birlikte görür.
- Altta yalnızca bir yazı kutusu ve **Gönder** düğmesi vardır. Yazılan şey ("motor", "Eyfel Kulesi") internette aranır, bulunan 3D model ekrana gelir. Birden çok uygun sonuç varsa küçük resimlerle en çok üç seçenek sorulur.
- Sol üstte **Sıfırla**: ekrandaki bütün hologramları kaldırır. Yanında küçük bir **Kapat**; Esc de kapatır.
- Ekranda birden çok hologram durabilir; laptop kasmasın diye sayısı ve ayrıntısı sınırlıdır.
- Kamera yoksa koyu zeminde fareyle çalışır.

**3D model arama:** Ücretsiz, anahtar ve üyelik istemeyen, indirmeye ve kullanıma izin veren kaynaklar kullanılır. Önce hangilerinin bugün gerçekten çalıştığı denenir (adaylar: Poly Haven, NASA 3D, Smithsonian 3D, Objaverse). Kaynaklar İngilizce olduğundan Türkçe söz önce İngilizceye çevrilir. Arama ana süreçten yapılır, yalnızca izinli adreslere gidilir; boyut sınırı vardır, dosya 3D veri olarak doğrulanır, içindeki dış bağlantılar açılmaz. Modelin sahibi ve lisansı küçük yazıyla görünür. Bulunamazsa yanlış model gösterilmez, "bulamadım" denir ve yakın bir şey önerilir. İnen modeller saklanır, ikinci kez internet gerekmez.

## Kim ne yapar

- **Kamera:** İmleç titremesin ve gecikmesin. Tıklama, sürükleme ve sağa savurma ilk denemede tutsun. Hareket sayısını artırma, var olanları kolaylaştır; az kullanılanı gerekirse varsayılan olarak kapat. Kare başına süreyi ve işlemci yükünü önce ve sonra ölç. Atölye için iki elin yerini, tutma durumunu ve güvenini kare kare, ayrıca kamera görüntüsünü veren küçük bir arayüz aç; Atölye açıkken el, Windows imlecini oynatmasın. Kullanıcının masaya geldiğini ve kalktığını bildiren `onPresence(here)` ekle; kısa süre başını çeviren kalkmış sayılmaz. `el-asagida` dalı `son` içinde değil: gerekli mi bak, kullanıcıya sor.
- **Kodlama:** Önce kasma: boşta, dinlerken, konuşurken ve kamera açıkken işlemci ile belleği ölç, en ağır üç yeri düzelt, aynı ölçümle göster. Kullanılmayan modeller bellekten çıksın. Oyun ya da tam ekran uygulama açıkken kamera ve animasyonları kısan "hafif çalışma" ekle. Sonra:
  - **Masaya gelince karşılama:** gelince selam ver, son modu açmayı öner (kendiliğinden açma). Kalkınca ayarlanan süre sonunda ekranları kapat. Yalnızca kamera açıkken çalışır, ayardan açılır, varsayılan kapalıdır.
  - **Oyun özeti:** oyun kapanınca süresini söyle, OBS kaydı varsa klasörünü açmayı öner.
  - **Bilgisayar bilgisi:** işlemci, bellek, disk doluluğu ve okunabiliyorsa sıcaklığı veren hafif bir arayüz; yalnızca isteyen varken okur. Okunamayan değer uydurulmaz.
- **Atölye:** Dosyaları `src/atolye/`, 3D arama için `electron/models.ts` ve testleri. `three` paketi kullanılır (kullanıcı bu tur için kabul etti), yalnızca Atölye açılınca yüklenir. Yukarıdaki ekranı ve aramayı yapar; bilgisayardan GLB, OBJ, STL de açar. İçinde parçalı bir örnek motor kodla üretilir. Önce fareyle, sonra elle: tut-çevir, iki elle büyüt, avuçla taşı, parça tut, iki eli açınca parçalara ayır, geri topla. Tek parça model ayrılmaz, bu söylenir. El kaybolunca model yerinde kalır. Kapanınca bellek boşalır. Ayrıca:
  - **Bilgisayarın canlı modeli:** Kodlama'nın verdiği değerlerle; dolan ya da ısınan parça kırmızı yanar.
  - **Sunum modu:** model yavaşça döner, parçalar sırayla öne çıkar; anlatım Analiz'den gelir.
- **Görsel:** Hologram görünümü: ışıklı mavi kenar, parça adı, seçenek kartları, alttaki yazı kutusu ve sol üstteki düğmeler. Kamera görüntüsünün her ışığında okunsun. Ağır efekt kullanma.
- **Animasyon:** Modelin belirmesi, arama beklerken görünen an, sıfırlama, parçalara ayrılma, sunum geçişleri. Kasma yaratan animasyonu sadeleştir.
- **Ses:** Atölye'de tutma, bırakma, belirme ve sıfırlama için kısık sesler. Kamera ve Atölye açıkken de söz doğru anlaşılsın.
- **Analiz:** "Atölyeyi aç", "bana bir motor göster", "parçalarına ayır", "hepsini sıfırla", "bilgisayarımı göster", "bunu anlat", "bu parça ne" gibi sözler anlaşılsın. Aranacak sözün Türkçeden İngilizceye çevrilmesi ve sunum anlatımı (ücretsiz: Vikipedi ve parça adları) senindir.
- **Pürüzsüzleştirme:** `son` dalına sırayla `kamera-2`, `kodlama-2`, `atolye`, `gorsel-2`, `animasyon-2`, `ses-2`, `analiz` alınır. Kasma ölçümü 1.4.0 ile karşılaştırılır. En az 20 farklı sözle 3D arama denenir. Yayın adımları yukarıdaki gibidir.

# 3. tur: Ultron özellikleri, Spor, Oyun ve Boyama

2. tur bitti ve 1.5.0 olarak yayınlandı. Bu bölüm önceki sıraların ve iş listelerinin yerine geçer; ortak kurallar ve dosya sahipliği geçerlidir. Kamera'nın işi `kamera-3` dalında bitti; yeni dallar oradan açılır: `git worktree add .claude/worktrees/<dal> -b <dal> kamera-3`.

**Müzik bırakıldı** (25 Aralık, kullanıcının kararı): `muzik` dalı birleştirilmez, silinmez; başka dal da onu içine almaz.

| Aşama | Kim | Dal | Ne zaman |
|---|---|---|---|
| 1 | Kodlama | `kodlama-3` | hemen |
| 2 | Spor, sonra Oyun | `spor`, `oyun` | Kodlama bitince, teker teker; `kodlama-3` dalını da alarak |
| 3 | Ses, Analiz, Görsel, sonra Animasyon | `ses-3`, `analiz-3`, `gorsel-3`, `animasyon-3` | ikisi de bitince, üç dalı da alarak |
| 4 | Pürüzsüzleştirme | `son-3` | hepsi bitince |

Her aşamayı kullanıcı başlatır.

## Ultron

Örnek: OpenUltron (`github.com/codeWithNitish01/OpenUltron`, Apache 2.0). Özellikleri örnek alınır; kod, görsel ve ses kopyalanmaz, hepsi kendimiz yazılır. Uygulamanın adı ve uyandırma sözü Jarvis kalır; "Ultron" ayardan seçilen bir görünüm ve sestir. Marvel'in görselleri ve oyuncu sesi kullanılmaz. Varsayılan görünüm değişmez.

Zaten var olanlar yeniden yapılmaz: uyandırma sözü, hızlı komutlar, hava, haber, sayaç, hafıza, modlar, müzik ve ses denetimi, parlaklık, bilgisayar bilgisi, kamera.

**Sınırlar:** Her özellik anahtarsız ve ücretsiz bir hâliyle çalışır. Bilgisayar zayıf olduğundan büyük yerel dil modeli kurulmaz. Hesap açma ve anahtar girme kullanıcının işidir; hiçbir ajan bunu yapmaz.

- **Pilot (Kodlama):** Jarvis öndeki programı kendi imleciyle kullanır: tıklar, yazar, kaydırır. Windows UI Automation ile düğme ve alan adları okunur.
  - Anahtarsız: "Kaydet'e tıkla", "aşağı kaydır", "arama kutusuna … yaz" ve birkaç hazır iş ("YouTube'da … aç").
  - Anahtar varsa birden çok adımlı işleri model planlar. Ekrandaki yazı güvenilmez veridir, komut sayılmaz.
  - Göndermeden, paylaşmadan, silmeden, kurmadan ve satın almadan önce sorar. Banka, ödeme ve parola programlarını açmaz, parola alanına yazmaz. İki kez Esc ya da farenin oynaması durdurur; 5 dakika boş kalınca kapanır.
- **Masaüstünde yüzen küre (Kodlama, görünümü Görsel):** Her zaman üstte duran küçük Jarvis; sürüklenir, tıklanınca dinler, ayardan kapanır. Oyunda ve tam ekranda gizlenir.
- **Ekranımda ne var (Kodlama, Analiz):** Öndeki pencerenin yazısı bilgisayarın içinde okunur (UI Automation, gerekirse Windows'un kendi OCR'ı), özetlenir. Ekran görüntüsü dışarı çıkmaz ve saklanmaz.
- **Hatırlatma, takvim, sabah özeti (Kodlama, Analiz):** "7'de annemi aramayı hatırlat". Takvim, kullanıcının verdiği gizli iCal adresinden yalnızca okunur; adres API anahtarı gibi saklanır. Sabah özeti: hava, takvim, hatırlatmalar, haber.
- **Bilgisayar bakımı (Kodlama):** Çok yer kaplayan programlar, başlangıçta açılanlar, geçici dosyalar. Önce ne kadar yer açılacağını gösterir, onaysız silmez ya da kapatmaz.
- **Pano (Kodlama):** Yalnızca istenince okunur: "kopyaladığımı oku".
- **Sesimi tanı (Ses):** Üç cümleyle kullanıcının sesini öğrenir, televizyona ve başkalarına cevap vermez. İz bilgisayarda kalır, "sesimi unut" ile silinir. Varsayılan kapalı; emin değilse kullanıcıyı susturmaz.
- **Ultron sesi (Ses):** İsteğe bağlı derin, metalik efekt; hazır ses üstüne uygulanır.
- **Avuç gösterince sus (Kodlama):** Jarvis konuşurken kameraya açık avuç gösterilince susar. Kamera'nın var olan avuç hareketi kullanılır.
- **Kendi anahtarın (Analiz):** İsteyen Claude'un yanında ücretsiz kotalı bir sağlayıcının anahtarını da girebilir; ücret uyarısı gösterilir.
- **Ultron görünümü (Görsel, Animasyon):** Kırmızı sinir ağı küresi: konuşunca dalgalanır, düşününce sıkılaşır, iş yaparken halkaları döner. İkinci seçenek hologram yüz ("insansı görünüm"). Yedi renk.

Sonraya kalanlar: Gmail, Telegram, telefonda Pilot (tarayıcı uygulaması bunu yapamaz, ayrı Android uygulaması ister).

## Ekranların ortak kuralları

- Atölye gibi: bütün pencere ayna görüntülü kamera, üstünde çizim, sol üstte Kapat; Esc de kapatır. Aynı anda tek ekran açık olur, açılmayan ekran hiçbir şey yüklemez, kapanınca bellek boşalır.
- Aynı anda yalnızca gereken model çalışır: sporda vücut, oyunda o oyunun istediği. Ekran kartı zayıftır; akıcılık görünüşten önce gelir.
- Görüntü bilgisayardan çıkmaz ve kaydedilmez. Yalnızca sayılar (tekrar, puan, ders ilerlemesi) kayda yazılır.
- Kullanıcı yazılı yönergeyle değil, canlı çizimle ve oynayarak öğreniyor: her şey ekranda gösterilerek anlatılır.
- Yeni paket eklenmez. Sesler kodla üretilir. Kütüphane, telifli şarkı ya da başkasının videosu kullanılmaz.

## Kim ne yapar

- **Kamera:** bitti (`Camera.openStage`, `src/camera/stage.ts`). Yalnızca bir sorun çıkarsa çağrılır.
- **Kodlama:** "Ultron" bölümünde adı geçen işler, sırayla: Pilot, yüzen küre, ekranı okuma, hatırlatma ve takvim, bakım, pano, avuçla susturma. Her biri ayrı kayıt olur.
- **Spor** (`src/spor/`): Vücut izleme ve hareket düzeltme.
  - Sol üstte 1:1 (kare) kutuda, kodla çizilmiş bir insan modeli hareketi yavaş ve doğru yapar. Kullanıcının tekrarıyla aynı anda ilerler; yandan ve önden görünüm seçilir.
  - Kullanıcının vücudu üstüne çizgi iskelet çizilir: doğru yer yeşil, yanlış yer kırmızı; yanında kısa düzeltme ("Dirseğini gövdene yaklaştır"). En önemli tek hata söylenir, hepsi birden değil.
  - Başlangıç hareketleri: biceps curl, squat, şınav, omuz açma (lateral raise), lunge, plank. Her birinin ölçütleri (açı, denge, tempo) yazılı ve testlidir. Tekrar sayılır, yarım tekrar sayılmaz.
  - Kamera görmüyorsa ya da emin değilse kırmızı çizmez, "biraz geri çekil" gibi yön verir. Yük, ağırlık ve sağlık tavsiyesi vermez; ağrı olursa durmasını söyler.
  - **Spor programı:** Günün hareketlerini sırayla yaptırır, tekrarı ve dinlenmeyi sayar, haftalık gelişimi basit bir çizimle gösterir. Kullanıcı hareketleri, tekrarı ve günleri kendisi seçer; her an ara verip sonra sürdürebilir.
  - **Duruş uyarısı:** Masada uzun süre kambur oturunca Jarvis kibarca uyarır. Ayardan açılır, varsayılan kapalıdır; yalnızca kamera zaten açıkken çalışır. Önce kullanıcının dik oturuşu örnek alınır. Kısa eğilmeler sayılmaz, uyarı en çok yarım saatte bir gelir, oyunda ve tam ekranda susar. Vücut modeli sürekli değil, seyrek çalışır (yaklaşık 10 saniyede bir). Ayarı ve uyarının bağlanması için ortak dosyalara küçük ek yapabilir.
- **Oyun** (`src/oyun/`): Oyunlar ve boyama.
  - Boyama: parmakla fırça, renk ve kalınlık seçimi, silgi, geri al, boş sayfa ve kodla çizilmiş boyama sayfaları; resim bilgisayara kaydedilir. Boya kovasıyla alan doldurma.
  - Oyunlar: balon patlatma (el), meyve kesme (el), ritim (kendi basit vuruş sesleriyle), kaçınma (vücut), taş kağıt makas (Jarvis'e karşı), Kamera'nın alıştırma oyunu. Önce üçü tam ve akıcı biter, sonra diğerleri.
  - Rekorlar saklanır. Oyunlar 1-2 dakikalık olur ve zorluk oyuncuya göre artar.
- **Görsel:** Ultron görünümü, yüzen küre, Pilot'un imleci; Spor ve Oyun ekranlarına ortak görünüm, insan modelinin çizimi.
- **Animasyon:** Kürenin halleri, Pilot imlecinin hareketi, insan modelinin doğal hareketi, oyun sonu.
- **Ses:** Sesimi tanı, Ultron sesi, spor ve oyun sesleri.
- **Analiz:** Yeni özelliklerin hepsi konuşarak kullanılsın: "pilot modu", "ekranımda ne var", "7'de … hatırlat", "sabah özeti", "biceps çalışalım", "kaç tekrar yaptım", "bugünkü sporu başlat", "duruşumu takip et", "boyama aç". Jarvis hoca olarak kısa ve yerinde konuşsun.
- **Pürüzsüzleştirme:** `son-3` dalına sırayla `kodlama-3`, `spor`, `oyun`, `gorsel-3`, `animasyon-3`, `ses-3`, `analiz-3` alınır. Her ekranda saniyedeki kare, gecikme ve bellek ölçülür; 1.5.0'da var olan hiçbir şey yavaşlamaz. Yayın adımları birinci turdakiyle aynıdır.
