# Velmor

Claude Opus 5.6 ile çalışan, sesli kişisel asistan. Windows'ta Electron uygulaması, telefonda ana ekrana eklenen web uygulaması (PWA); ikisi de aynı arayüz kodunu kullanır. Kullanıcı Türkçe yazar: cevaplar, arayüz metinleri ve kod yorumları Türkçe olsun.

## Hedef

- GitHub'dan indirilip laptopa, masaüstüne ve telefona normal uygulama gibi kurulabilsin.
- Konuşarak kullanılsın; mikrofon yoksa yazarak da kullanılabilsin.
- Dil ayarlardan seçilsin (Türkçe, Almanca, İngilizce). Üslup o dildeki film dublajının havasında olsun; gerçek bir oyuncunun sesi kopyalanmaz.
- Ücretsiz olsun; Claude ile serbest sohbet isteğe bağlı ek olarak kalsın.
- Veriler (mod, ayar, hafıza, sohbet) kalıcı olsun; masaüstünde `kayitlar.json` ikinci kopyadır.
- Kullanıcı istediği kadar mod ekleyebilsin ("Velmor, oyun modunu etkinleştir" gibi).
- Ad, komutlar, ses girişi ve çıkışı ayarlanabilsin; Velmor kendi ayarlarını ve hafızasını konuşarak da güncelleyebilsin.

## İşler

Bu tabloyu yalnızca ana klasördeki sohbet günceller. Diğer sohbetler yeni iş bulursa kullanıcıya söyler.

| İş | Alan | Durum |
|---|---|---|
| Ses tanıma ve Jarvis sesini gerçek uygulamada deneme, hızlandırma | Ses | sürüyor |
| Uçtan uca deneme: gerçek insan sesi ve mikrofonla (yapay sesle denendi) | Ses | bekliyor |
| Atölye: 3D modelleri kamera görüntüsünün üstünde elle inceleme, arama, sunum, sesli komut | Atölye | bitti; 48 sözle arama denendi, eller gerçek kamerayla denendi |
| Kasmayı azaltma, oyunda hafif çalışma, oyun özeti, masaya gelince karşılama | Masaüstü | bitti; 1.4.0 ile aynı ölçümde bellek boşta 1662 → 1146 MB, kamera açıkken 2276 → 1738 MB |
| Gerçek telefonda deneme (canlı site telefon boyutunda tarayıcıda denendi: yüklenebiliyor, internetsiz açılıyor) | Yayın | bekliyor |
| Daha zeki cevaplar: Hakkımda soruları, öneriler, Vikipedi, döviz, kibar ve farklı söylenen istekler | Beyin | bitti |
| Önceki soruları aklında tutma ("Kaç saat kaldı?", "Peki yarın?", "Onu kapat") | Beyin | bitti |
| Türkçeye özel ses tanıma, sözü kesmeme, uygulama adlarını düzeltme (yapay sesle denendi) | Ses | bitti |
| Yanlış duyulan sözü düzeltme ve öğrenme (yapay sesle denendi) | Beyin, Ses | bitti |
| "Modu bitir", sayaç iptali, kronometre | Beyin, Masaüstü | bitti |
| Masadaki cihazlar: parlaklık, ses çıkışı, mikrofon, OBS, fare ışığı; "modu bitir" bunları da geri alır | Masaüstü | bitti; parlaklık gerçek ekranlarda denendi, ses çıkışı ve mikrofonun geri alınması yalnızca testte |
| Kamera ve el kontrolü | Kamera | bitti; gerçek kamerayla ve kullanıcının eliyle denendi |
| Jarvis'in sesi bilgisayar yoğunken takılıyor: 4,5 sn'de 10-29 kesinti ölçüldü, 0,1 sn'lik tamponla 1-5 (`speaker.ts`, `latencyHint`); büyük tamponda saat tutarsız, kulakla dinlenmedi | Ses | bekliyor |
| Pilot, yüzen küre, ekrandaki yazı, pano, bilgisayar bakımı, hatırlatma ve takvim | Masaüstü, Beyin | bitti; Pilot gerçek pencerede denendi (tıklama, yazma, kaydırma, "Sil" için onay, parola alanına yazmama). Gerçek takvim adresiyle kullanıcı henüz denemedi |
| Ultron sesi ve görünümü, sesini tanıma | Ses, Görünüm | bitti; "Sesimi öğren" kullanıcının mikrofonuyla denenmedi |
| Spor: altı hareket, sayma, düzeltme, program, duruş uyarısı | Kamera | bitti; altısı da çizilmiş filmle denendi, lunge, şınav, plank, omuz açma ve duruş uyarısı gerçek kişiyle denenmedi |
| Boyama ve altı oyun | Kamera | bitti; filmle denendi, 60 kare/sn. Sesleri kulakla dinlenmedi |
| Animasyon ajanının 3. tur işi (küre hâlleri, Pilot imleci, modelin doğal duruşu, oyun sonu) | Görünüm | yapılmadı; `animasyon-3` dalı hiç açılmadı |
| Windows kurulum dosyası | Masaüstü | bitti; `release/JARVIS-Kurulum.exe`, kullanıcının bilgisayarında kurulu sürüm 1.5.0 |
| Ekran seçme, moda site, konum, hava, haber, Hakkımda kutusu, yazım hatası toleransı | Beyin, Masaüstü, Görünüm | bitti |
| GitHub deposu, yayınlama, Türkçe kurulum rehberi (README) | Yayın | bitti; herkese açık: `azmedalab-cmd/jarvis-asistan`, telefon sitesi `azmedalab-cmd.github.io/jarvis-asistan`, ilk sürüm `v1.0.0`. Yeni sürüm: `package.json` sürümünü artır, `v*` etiketi gönder |

## Alanlar

Her sohbet tek alanda çalışır. Başka alanın dosyasını değiştirmek gerekiyorsa önce kullanıcıya söyle.

| Alan | Dosyalar |
|---|---|
| Ses | `src/voice/`, `src/voice-setup.ts`, `public/capture-worklet.js` |
| Beyin | `src/core/`, `tests/` |
| Masaüstü | `electron/`, `src/platform/`, `scripts/build-electron.mjs`, `electron-builder.yml` |
| Görünüm | `index.html`, `src/styles.css`, `src/reactor.ts`, `src/settings.ts`, `src/dom.ts`, `public/` (diğerleri) |
| Yayın | `.github/`, `README.md`, `build/` |

**Ortak dosyalar:** `src/main.ts`, `src/assistant.ts`, `src/core/types.ts`, `src/core/store.ts`, `package.json`, `package-lock.json`. Bunlara aynı anda yalnızca bir sohbet dokunur; değişikliği küçük tut ve son mesajında belirt.

## Birlikte çalışma

- İş bölümü, dallar ve sıra `AJANLAR.md` dosyasında yazar; dosya sahipliğinde orası geçerlidir.
- Her sohbet kendi worktree'sinde ve kendi dalında çalışır. Ana klasörün dosyalarını oradan değiştirme.
- Bitirmeden önce `npm run typecheck` ve `npm test` geçmeli; sonra işi kendi dalına commit et.
- `main` dalına birleştirmeyi ve GitHub'a göndermeyi yalnızca kullanıcı isteyince yap. `main`'e push, `.github/workflows/release.yml` yüzünden telefon uygulamasını yayınlar.
- Worktree'de `npm install` gerekmez; paketler ana klasördeki `node_modules`'tan bulunur. Yalnızca paket ekler ya da güncellersen kur.
- Aynı anda tek bir Velmor penceresi açılabilir (tek kopya kilidi). Velmor açıkken `npm start` yeni kodu değil, açık olan pencereyi gösterir. Kullanıcının açık uygulamasını kapatma; ondan iste.

## Komutlar

- `npm test`: birim testleri (beyin, komutlar, ayarlar, konuşma algılama). Ses modelleri, Electron ve arayüz bu testlerde yok; onları uygulamada dene.
- `npm run typecheck`: tip kontrolü
- `npm run dev`: tarayıcıda önizleme (telefon sürümü gibi davranır)
- `npm start`: masaüstü uygulamasını derleyip açar
- `npm run dist`: Windows kurulum dosyası, `release/` içine; sonunda paketi denetler (`scripts/check-package.mjs`: boş dosya, eksik yardımcı, yarım kurulum)

## Bozulmaması gerekenler

- **Konuşma geçmişi yalnızca sona eklenir** (`src/core/brain.ts`). Opus 5.6, değiştirilmiş geçmişi reddeder. Sistem metni ve araç listesi konuşma boyunca sabit kalır; değişen ayarlar yeni turda bildirilir.
- **API anahtarı** masaüstünde ana süreçte şifreli durur ve arayüze verilmez. Ayar kaydına, yedek dosyasına, loga ya da git'e yazılmaz. Sohbete yazılan anahtar da saklanmaz ve yapay zekâya gitmez (`src/core/key-help.ts`).
- **Modelden gelen araç girdisi güvenilmezdir:** `validate` ve `safeUrl` atlanmaz. Bilgisayarı kapatma, yeniden başlatma ve uyutma ekranda onay ister.
- **Ekrana yazılan metin** `h()` ile metin olarak eklenir, `innerHTML` kullanılmaz.
- **Ücretsiz kullanım esastır.** Kullanıcı projeye para harcamak istemiyor: API anahtarı isteğe bağlıdır, anahtar yokken `src/core/local.ts` komutları karşılar ve hiçbir akış anahtar istemez.
- **Mikrofon doğrudan okunur** (`listener.ts`, `readTrack`), AudioContext'ten geçmez: o, hoparlörün saatiyle ilerliyor ve bilgisayar meşgulken mikrofon sesinin yarısından çoğu kayboluyordu; sözler bu yüzden yanlış duyuluyordu. Yedek yol da hoparlöre bağlanmaz (`sinkId: none`).
- **Söyleyeni tanıma** (`src/voice/who.ts`) yalnızca emin olunca susturur; eşikler gerçek kişilerle ölçüldü. Model yalnızca Velmor'a söylenen söz için çalışır (söz başına ~0,5 sn), mikrofon düğmesine basan hiç denetlenmez. Sesin izi yedeğe ve Claude'a gitmez.
- **Ultron sesi** (`src/voice/effect.ts`): motordan hızlı ses istenir, yavaş çalınır; `pitchOf` iki yerde de aynı efektle kullanılmalı, yoksa konuşma hızı bozulur.
- **Spor ve oyun sesleri mikrofon açıkken de çalar**, kullanıcı konuşurken susar (`userTalking`). Perdesi kayan ses eklenmez: konuşma algılama modeli onu insan sesi sanıyor.
- **Mikrofon kullanıcı kapatana kadar açık kalır**, pencere gizliyken de. Kopan mikrofon kendiliğinden yeniden bağlanır (`src/assistant.ts`, `scheduleRetry`).
- **Ses tanıma ipucunda mod adı olmaz** (`speechHints`): model, olmayan modu listedekine benzetip yanlışını çalıştırıyor.
- **Türkçede ses tanıma `kulak` modelidir** (`src/voice/kulak.ts`), işlemcide çalışır. Whisper yalnızca Almanca ve İngilizce içindir: ekran kartı doluyken bir cümle yarım dakika sürebiliyor.
- **Cümle sonu** sözlere bakılarak bulunur (`src/voice/pause.ts`): bitmiş komut ~0,5 sn, yarım kalan söz ~1,8 sn bekler.
- **Claude yokken anlama sırası** (`runLocal`): "… dedim" düzeltmesi, önceki soruyla tamamlama (`follow.ts`), kalıplar, kibar ekleri atılmış hali, yazım düzeltmesi, yanlış duyulanı düzeltme (`repair.ts`), Vikipedi/döviz, benzetme (`guess.ts`). Bilgisayarı değiştiren benzetme hep sorulur.
- **Yanlış duyulan söz yalnızca anlaşılmayınca düzeltilir** (`repair.ts`, `sound.ts`): anlaşılmış cümleye dokunulmaz. Aynı sese ikinci bakış (`Kulak.alternatives`) mod adlarını öne çekebilir, çünkü ilk duyulan hiçbir şeye uymamıştır. Aday sözler `effectOf` ile yapılmadan denenir; bilgisayarı değiştiren yalnızca çok emin olunca sorulmadan yapılır. Emin olunmadan öğrenilen düzeltme ilk seferde sorulur.
- **Yanlış duyulan ad yalnızca zaten dinlerken atılır** (`sound.ts`, `withoutMisheardName`): "Carbesi yarın hava nasıl". Eşik 0,75; "Paris", "Barış" bunun altında kalır, "servis" istisnadır.
- **"Modu bitir"** (`session.ts`): mod başlamadan önceki ses, güç ve pencereler kayda yazılır (`active`). Moddan önce açık olan pencere kapatılmaz. Üst üste modlarda ilk modun öncesine dönülür. Açık tarayıcıya sekme eklenmesin diye modun ilk sitesi kendi penceresinde açılır.
- **"Modu bitir" cihazları da geri alır** (`devicesBefore`, `restoreDevices`): yalnızca modun değiştirdikleri okunur (`device_state`). Önce ses çıkışı, sonra ses düzeyi döner; düzey seçili çıkışa aittir. Farenin rengi okunamaz, Velmor'un son verdiği renk kayıttadır (`light`).
- **Uygulama listesi gelmeden** ona ihtiyacı olmayan söz hemen cevaplanır (`answersNow`): söz yapılmadan denenir, listeye bakarsa beklenir.
- **Uygulama listesi ayrı bir Windows yardımcısında okunur** (`electron/windows.ts`, `readApps`): Windows meşgulken 26 sn sürebiliyor. Asıl yardımcının sırasına girerse pencere, ayar ve dosya komutları onu bekler.
- **Velmor meşgulken söylenen söz atılmaz** (`answerWaiting`): son söz, iş bitince cevaplanır.
- **Konuşma algılama modeli önceki parçanın son 64 örneğini de ister** (`VadInput`); verilmezse kısık ve kısa sözleri kaçırır.
- **Eski ad değişmeyen yerlerde bilerek durur:** `app://jarvis`, `jarvis.state` ve öbür kayıt anahtarları, önbellek adları, `appId`, paketin `name`'i, yedek dosyasının işareti. Biri değişirse kullanıcının kayıtları, anahtarları ya da indirdiği modeller kaybolur (`tests/home.test.ts`).
- **Veri klasörü** (`electron/home.ts`): Jarvis klasörü kullanılmışsa Velmor onu kullanmayı sürdürür, taşımaz; `Velmor` adlı klasör yalnızca yeni kurulumda açılır. İlk açılışta eski kaydın kopyası ayrılır. Kayıt sürümü 2'dir; Jarvis'ten kalanı bir kez çeviren `renamed`'dir (`store.ts`).
- **Eski kısayollar ilk açılışta onarılır** (`home.ts`, `mendLinks`): kurulum masaüstü ve Başlat kısayolunu kendisi değiştirir, görev çubuğuna sabitlenene dokunmaz. Yalnızca silinen `JARVIS.exe`'yi gösterenler değişir; kaynak koddan ya da ayrı klasörden açılan deneme hiçbirine dokunmaz.
- **Arayüz yazıları** `t("…")` ile yazılır (`src/i18n/`): Türkçesi anahtardır, Almanca ve İngilizcesi alanının tablosundadır. Aynı söz iki anlama geliyorsa `¦bağlam` eklenir. Modül yüklenirken `t` çağrılmaz, `translated` kullanılır; işçilerde ve ana süreçten gelen hatalarda `mark`. Eksik çeviriyi `tests/i18n.test.ts` yakalar. Beynin cevapları daha Türkçedir.
- **Kamera görüntüsü bilgisayardan çıkmaz** ve kaydedilmez. Kullanıcı açana kadar kamera kapalıdır.
- **Kamera arka planda çalışan duyudur, kullanıcı kendini görmez:** ana ekranda görüntü olmaz. Atölye, Spor ve Oyunlar görüntüyü yalnızca `showPicture` ile bağlar (`cameraPicture` ayarı, varsayılan kapalı). "Beni göster" yarım dakikalık küçük ayna açar (`src/camera/picture.ts`). Kamera açıkken işareti her ekranda ve yüzen kürede görünür.
- **Velmor'un gözü** (`src/velmor.ts`): değişmeyen parçalar bir kez çizilir. Kutup ışığının (`src/aurora.ts`) kendi saati yoktur, gözün karelerinde ilerler. Altın renk yalnızca gözde ve gönder düğmesindedir (`--gold`).
- **Uygulamanın kendi sözü `tell` ile yazılır** (`main.ts`), yalnızca `append` ile değil: sohbet kapalıyken hata görünmez kalır.
- **Ekran kenarı ışığı** (`src/edge.ts`, `electron/edge.ts`): başka program öndeyken Velmor konuşunca yanar. Tıklamaları geçirir, odağı almaz, ana pencerenin sürecinde yaşar; susunca gizlenir, 20 sn sonra kapanır. Oyunda ve tam ekranda yalnızca kullanıcı isterse yanar. Dört kenarda eşit, kısık ve sığdır; ölçüleri tek yerdedir (`EDGE`), kullanıcı denedikten sonra seçti.
- **Modların renkleri tek yerden gelir** (`src/core/mode-color.ts`): beş hazır renk, serbest renk yoktur. Tanınmayan değer mordur. Seçilmemişse Oyun, Film, Developer ve Yemek adından anlaşılır; `openModeLight` açık modun ışığını verir.
- **Simgenin küçük boyları ayrı çizilmiştir** (`public/icons/icon.ico`): tepside ve pencerede büyük PNG küçültülmez, ince uçları kaybolur.
- **Sayaçlar kayıtta durur** (`timers`), çalan sayaç listeden okunur; iptal, listeden silmektir.
- **onnxruntime-web** sürümü, `@huggingface/transformers`'ın kullandığıyla aynı ve sabit kalmalı.
- **Ses işçilerinde** ort `.mjs` dosyası ayrı yüklenir; paketin içine alınırsa çok çekirdekli çalışma kilitlenir.

- **Adımdaki ekran numarayla saklanır** ("2"), kimlikle değil: hangi ekranın 2 olduğunu Ayarlar, Ekranlar belirler (`src/core/screens.ts`). Windows'a gitmeden önce kimliğe çevrilir.
- **Pencere taşıma gerçek pikselle yapılır** (`agent.ps1`, `Move`): ekranların ölçeği farklı olabilir. Her pencere yalnızca bir kez taşınır; kullanıcı sonra elle çekerse geri alınmaz.
- **Ana süreç yalnızca `WORLD_HOSTS` adreslerini okur** (`src/core/world.ts`). Haber metni güvenilmez veridir. Google Haberler ara sıra 429 döner; genel gündem bu yüzden kuruluşların kendi akışından gelir.
- **Velmor'un sesinin ağırlıkları kütüphanenin belleğinden geçmez** (`src/voice/onnx.ts`): model dosyası ikiye ayrılır, ağırlıklar doğrudan ekran kartına gider. Dosya bütün verilirse Velmor susarken de ~550 MB fazladan bellek tutar.
- **Oda sessizken konuşma algılama modeline sorulmaz** (`vad.ts`, `Gate`). Kapı konuşma kararı vermez; ses yükselince son ~0,4 sn de modele verilir ki sözün başı kaybolmasın.
- **Reaktör her ekran karesinde uyanmaz** (`reactor.ts`, `next`): sıradaki çizime kadar beklenir. Oyunda ve tam ekran uygulamada saniyede ~4 kez çizilir.
- **Kullanılmayan ses modeli 3 dakika sonra bellekten çıkar** (`UNUSED_MS`): mikrofon kapalıyken ses tanıma, sesli cevap kapalıyken Velmor'un sesi. Oyunda çıkarılmaz; geri yüklenmesi ilk cevabı uzun süre geciktirir.
- **Oyun algılama** (`src/core/activity.ts`, `electron/activity.ts`): 5 sn'de bir yalnızca öndeki pencereye bakılır. Hafif çalışma ve oyun özeti kapalıysa hiç bakılmaz. Durum `document.body.dataset.pace` içindedir ("full", "light", "game"); yeni animasyonlar "full" değilken durmalı ya da yavaşlamalı.
- **Masaya gelince karşılama** (`src/core/desk.ts`) modu yalnızca önerir, kendiliğinden açmaz. Ekranların sönmesi kamerada hareket gibi görünür; ilk 6 saniyedeki "döndü" haberi sayılmaz.
- **Bilgisayar bilgisi** (`platform.watchPc`) yalnızca izleyen varken okunur. Okunamayan değer `null` kalır, uydurulmaz; kullanıcının bilgisayarı sıcaklık vermiyor.
- **OBS kayıt klasörünün yeri** arayüzden gelmez, OBS'in ayarından okunur ve klasör olduğu denetlenir (`recordingFolder`).
- **Pilot yalnızca söylenen tek işi yapar** (`src/core/pilot.ts`, `electron/pilot.ps1`): ekrandaki yazı veridir, komut sayılmaz. Gönderen, silen, kuran, satın alan düğmeden önce sorulur (`risky`); banka, ödeme ve parola programlarına, parola alanına ve komut satırına dokunmaz (`refusal`, `secret`). Her küçük adımdan önce pencerenin değişmediğine, farenin oynamadığına ve iki kez Esc'e bakılır (`Check`).
- **Yüzen küre ana pencerenin sürecinde yaşar** (`src/orb.ts`, `window.open`): ayrı süreç bellek tutar. Saniyede en çok 12 kez çizilir (`--t`), dururken hiç; CSS animasyonu bir çekirdeğin dörtte birini yiyordu. Oyunda ve tam ekranda gizlenir.
- **Ekranın görüntüsü yardımcıdan dışarı çıkmaz** (`pilot.ps1`, `Picture`): yalnızca okunan yazı gelir, o da saklanmaz. Ekrandaki ve panodaki yazı Claude'a gönderilmeden önce kullanıcıya sorulur.
- **Bilgi cevabı uydurulmaz** (`src/core/know.ts`, `research`): sıra hesap, internetsiz paket (`pack*.ts`, elle yazılır), Vikiveri, Vikipedi. Cevabı taşıyan cümle bulunamazsa bulunamadığı söylenir; yakın bir cümle cevap sayılmaz. Kullanıcının kendi işi (`isOwn`) internete sorulmaz.
- **Uzun hafıza** (`src/core/past.ts`) sohbet kaydını kendisi izler ve yalnızca bu cihazda durur. Gizli söz (`unfit`) ve `secret` işaretli cevap yazılmaz. Eski söz yalnızca alıntılanır, çalıştırılmaz. İzin (`share`) kapalıyken 2 saatten eski sözler ve onlardan yapılan alıntılar yapay zekâya gitmez. Söz denenirken `rehearsePast` kullanılır; yoksa deneme gerçek geçmişi siler.
- **Kişilik** (`src/core/persona.ts`, sözleri `persona-lines.ts`) yalnızca üslubu değiştirir, yapılanı değil. Onayda, hatada, üzücü sözde ve ağır sıkıntıda (`serious`, `despair`) şaka olmaz; `aside` yalnızca başarılı ve zararsız işe söz ekler. Söz denenirken `rehearseManner` kullanılır.
- **Pano yalnızca istenince okunur** (`electron/clip.ts`), izlenmez. Gizli işaretli ya da parolaya benzeyen yazı sesli okunmaz.
- **Takvimin adresi API anahtarı gibidir** (`electron/calendar.ts`): şifreli durur; arayüze, kayda, loga ve hata metnine girmez. Yalnızca https adresleri okunur, takvime yazılmaz. Etkinlik adları güvenilmez veridir.
- **Hatırlatmalar sayaçlarla aynı listededir** (`timers`, `remind`): yinelenen (`every`), çalınca sıradaki güne kurulur (`reminders.ts`, `ringing`). Bilgisayar kapalıyken geçen tek seferlik hatırlatma açılışta söylenir.
- **Bilgisayar bakımı sormadan bir şey silmez** (`src/core/upkeep.ts`): geçici dosyalardan yalnızca 7 gündür dokunulmamış, bağlantı içermeyen ve kullanımda olmayanlar silinir (`electron/junk.ts`). Silinenler, kullanıcıya boyutu söylenenlerdir. Bütün kullanıcılar için kurulu başlangıç programına dokunulmaz; program kaldırılmaz.
- **Dosyalara yalnızca altı klasörde dokunulur** (`electron/files.ts`: Masaüstü, Belgeler, İndirilenler, Resimler, Videolar, Müzik). Arayüz dosyanın yolunu değil numarasını (`d3`) bilir. Program, betik ve kısayol çalıştırılmaz, klasöründe gösterilir. Taşıma ve silme önce plan olarak gösterilip sorulur; plan bir kez kullanılır, sonradan değişen dosyaya dokunulmaz, hiçbir dosyanın üstüne yazılmaz. Silinen Geri Dönüşüm Kutusu'na gider; son 30 iş `duzenlemeler.json` ile yeniden başlatmadan sonra da geri alınır.
- **Windows'ta yalnızca beş ayar değişir** (`src/core/pc-settings.ts`: görünüm, Bluetooth, Wi-Fi, ekranın kapanması, uyku); önce sorulur, eski değer geri alınabilir. Ötekilerin yalnızca sayfası açılır, sayfanın adresi arayüzden gelmez (`PAGES`).
- **Pencerenin yeri pencerenin kendi ölçü biriminde verilir** (`agent.ps1`, `Place`, `Placements`, `Unplace`): Windows her köşeyi ayrı çevirir, ekranların ölçeği farklıyken eski programların genişliği yoksa bozulur. Kayıtlı düzende pencere başlığı durmaz.
- **Ekrandan, panodan, takvimden ve dosyalardan söylenen cevap Claude'a gitmez** (`Desk.secret`, `LogEntry.secret`): "önceki konuşma" notunda da içeriği yerine bir açıklama gider. Böyle bir cevap üreten yeni söz `desktop.ts` içinde `hide()` çağırmalı.
- **Kullanım süresi baştan kapalıdır** (`appTime`): yalnızca programın adı sayılır, pencere başlığına bakılmaz; işlem günlüğüyle birlikte yalnızca bu bilgisayarda durur, yedeğe girmez.
- **Günün planı bir öneridir** (`src/core/todos.ts`): takvime yazmaz, işleri değiştirmez. Saati olan yapılacak aynı anda hatırlatmadır; iş bitince ya da ertelenince hatırlatması da değişir.
- **Avuçla susturma** (`src/camera/hush.ts`): eller elle yönetme kapalıyken de aranır, ama yalnızca Velmor konuşurken. Susturan el 4 saniye boyunca müziği durdurmaz.
- **Konuşma algılama tek iş parçacığıyla çalışır** (ekran kartı varken): sürekli dinlerken çok parçacık işlemciyi boşuna yorar.

## Birlikte değişen yerler

- **Yeni arayüz yazısı ya da menajer cevabı:** `src/i18n/` içindeki tablo (Almanca ve İngilizce). Cümle parçalardan eklenmez, bütün yazılır: Almancada ve İngilizcede sıra değişir.
- **Yeni ayar:** `types.ts` (`Settings`), `store.ts` (`DEFAULT_SETTINGS`, gerekiyorsa `ENUMS`/`RANGES`), `settings.ts`; sesle de değişecekse `tools.ts` (`update_settings`).
- **Yeni anahtarsız masaüstü sözü:** `src/core/desktop.ts` (`desktopWish`); bir şey yapıyorsa `local.ts` içindeki `effectOf` taklidi de gerekir, yoksa söz denenirken gerçekten yapılır. Claude da yapacaksa `tools.ts`. Yeni bir Windows işi eklenirse `desktop.ts` içindeki `rehearsal` de boş karşılığını vermeli.
- **Yeni Windows yardımcısı dosyası (`.ps1`):** `scripts/build-electron.mjs` ve `electron-builder.yml`; eklenmezse kurulu uygulamada çalışmaz.
- **Yeni cihaz işlemi:** `types.ts` (`DeviceAction`), `electron/windows.ts`, gerekiyorsa `electron/agent.ps1`, `tools.ts`.
- **Modlarda kullanılacak yeni adım:** yukarıdakilere ek olarak `types.ts` (`STEP_ACTIONS`), `routines.ts` (`toAction`), `tools.ts` (`STEP_SCHEMA`), `settings.ts` (`STEP_LABEL`, `STEP_HINT`).
