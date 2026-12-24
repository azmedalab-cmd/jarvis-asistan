# JARVIS ajanları

Altı sohbet aynı projede çalışır. Her ajan önce `CLAUDE.md` dosyasını, sonra buradaki **Ortak kurallar** ile kendi bölümünü okur. Dosya sahipliğinde bu belge geçerlidir (`CLAUDE.md` içindeki alan tablosunun yerine).

## Sıra

1. **Kodlama** elindeki işi bitirir, `cihaz-kamera` dalını ana dala alır, sonra diğer dört sohbete "Başla" yazar.
2. **Kamera, Ses, Görsel, Animasyon** "Başla" mesajı gelince aynı anda çalışır. Mesaj gelmeden dosya değiştirmez.
3. **Pürüzsüzleştirme** en sondadır. Onu Kodlama değil, dördü de bitince kullanıcı başlatır.

## Ortak kurallar

- **Kendi dalında çalış.** Başlarken ana klasörde `git worktree add .claude/worktrees/<dal> -b <dal> main` çalıştır ve yalnızca o klasörde değişiklik yap. Dallar: `kamera`, `ses`, `gorsel`, `animasyon`. `npm install` gerekmez.
- **Kendi dosyalarında kal.** Başka ajanın dosyasında bir şey gerekiyorsa en fazla birkaç satır ekle, var olanı yeniden yazma ve bunu commit mesajında belirt. Daha büyüğü gerekiyorsa dosyanın sahibine yaz.
- **Var olan `id` ve sınıf adlarını değiştirme** (`index.html`, `styles.css`): kod, animasyonlar ve testler onlara bağlı.
- **Yayınlama yok.** `main` dalına birleştirmeyi, GitHub'a göndermeyi ve sürüm etiketini yalnızca Pürüzsüzleştirme yapar. İstisna: Kodlama, `cihaz-kamera` dalını başta yerel `main`'e alır, ama göndermez.
- **Bilgisayar zayıf** (tümleşik ekran kartı, işlemci sık sık %100). Pencere gizliyken ya da Jarvis boştayken hiçbir şey boşuna çalışmasın. Yeni paket ekleme; gerçekten gerekiyorsa önce kullanıcıya sor.
- **Denemeler sırayla.** Uygulamayı açmadan önce başka bir ajanın deneme penceresi (`electron.exe`) açık mı bak, açıksa bekle. Kendi denemeni ayrı `--user-data-dir` ve `--remote-debugging-port=0` ile aç, kapı numarasını kendi sürecinin çıktısından oku. Yalnızca kendi açtığın süreci kapat.
- **Kullanıcının açık JARVIS uygulamasını kapatma.** Gerçek kamerayı ya da mikrofonu açmadan, ses çalmadan ve dosya indirmeden önce sor.
- **Bitirme.** `npm run typecheck` ve `npm test` geçer, uygulamada denenir, kendi dalına commit edilir. Son mesaj şunları söyler: dal adı, ne değişti, ne denendi, ne denenemedi, kullanıcının neye bakması gerekiyor.

## Kodlama

**Görev:** Ana işler, eklentiler, uygulamanın sorunsuz çalışması ve bilgisayar kontrolü.

**Dosyalar:** `src/core/` (`hear.ts`, `sound.ts`, `repair.ts` hariç), `electron/`, `src/platform/`, `scripts/`, `src/main.ts`, `src/assistant.ts`, `package.json`, `package-lock.json`, `electron-builder.yml`, `CLAUDE.md`, bunların testleri

1. Elindeki işi bitir, testleri geçir, ana klasörde commit et. Bu dosyayı da ekle ve `CLAUDE.md` içinde ona bir satırla işaret et.
2. `cihaz-kamera` dalını yerel `main`'e al. İçinde kamera, ekran parlaklığı, ses çıkışı, mikrofon, OBS ve fare ışığı var. `assistant.ts`, `types.ts`, `store.ts`, `local.ts`, `routines.ts`, `tools.ts`, `text.ts`, `settings.ts`, `windows.ts` ve `package.json` çakışabilir: iki tarafın özelliğini de koru. Sonra ana klasörde `npm install` çalıştır (`@mediapipe/tasks-vision` eklendi).
3. "Modu bitir" yeni adımları da geri alsın: parlaklık, ses çıkışı, mikrofon, fare ışığı.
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

## Pürüzsüzleştirme

**Görev:** Son adım. Her şeyi birleştirmek, tek tek denemek, sorunları düzeltmek ve sürümü yayınlamak. Bu aşamada bütün dosyalar senindir.

1. Kullanıcı yazınca başla. Dört sohbetin de bittiğini ve dallarının commit edildiğini doğrula; biri sürüyorsa kullanıcıya söyle.
2. `son` adında bir dal aç. Sırayla `kamera`, `ses`, `gorsel`, `animasyon` ve varsa `kodlama` dallarını al. Her birinden sonra testleri çalıştır.
3. Uygulamayı baştan sona dene: ilk açılış, yazarak ve konuşarak komut, her mod ve "modu bitir", sayaç, ayarların her sekmesi, kamera, ekran parlaklığı, ses çıkışı, OBS, kapatıp açınca verilerin durması, telefon boyutu, internetsiz kullanım.
4. Sorunları düzelt ve aynı şeyi yeniden dene. Takılma, geç cevap ve boşta işlemci kullanımını ölç.
5. Yayınla: `package.json` sürümünü artır, `README.md` ve `CLAUDE.md` iş tablosunu güncelle, `npm run dist` ile kurulum dosyasını dene. Sonra `main`'e birleştir, GitHub'a gönder ve `v*` etiketini at. Depo herkese açıktır: göndermeden önce anahtar, kişisel bilgi ve kişisel yol kalmadığını kontrol et.
6. GitHub Actions'ın bittiğini, kurulum dosyasının Releases sayfasında ve telefon sitesinin güncel olduğunu gör.
7. Kullanıcıya kısa bir özet yaz: yenilikler, düzeltilenler, denenemeyenler. Yeni sürümü bilgisayarına kurmadan önce açık Jarvis'i kapatmasını iste.
