# Velmor

Konuşarak kullandığınız kişisel asistan. Windows bilgisayara normal uygulama gibi kurulur, telefonda ana ekrana eklenir. Türkçe, Almanca ve İngilizce anlar ve konuşur. Mikrofon kullanamadığınızda yazabilirsiniz.

![Velmor'un ana ekranı: ortada mor bir göz, altında sözü ve yazı kutusu](docs/ana-ekran.png)

**Ücretsizdir.** Modlar, uygulama açma, ses ve müzik, hatırlatıcılar, notlar, hesap ve Velmor sesi için hesap ya da kart gerekmez. İsterseniz her konuda serbest sohbet için [kendi anahtarınızı](#serbest-sohbet-isteğe-bağlı) girebilirsiniz: Groq'un ücretsiz kotası ya da ücretli Claude Opus 5.6.

## Bilgisayara kurma (Windows 10 ve 11)

1. [Velmor-Kurulum.exe](https://github.com/azmedalab-cmd/jarvis-asistan/releases/latest/download/Velmor-Kurulum.exe) dosyasını indirin.
2. Dosyaya çift tıklayın. Windows "Bilgisayarınızı korudu" derse **Ek bilgi**, sonra **Yine de çalıştır** deyin. Uygulama ücretli bir imza sertifikası taşımadığı için bu uyarı çıkar.
3. Masaüstündeki **Velmor** simgesine tıklayın.
4. Açılan kurulumda dilinizi seçin ve **Velmor sesini indir** düğmesine basın (bir kez, yaklaşık 400 MB).
5. **Mikrofonu aç** düğmesine basın (ses tanıma da bir kez iner, Türkçe için 45 MB).
6. "Velmor, saat kaç?" deyin.

Mikrofonu bir kez açmanız yeter. Siz yazı kutusundaki mikrofon düğmesine basıp kapatana kadar Velmor dinlemede kalır: pencereyi kapatsanız da saatin yanındaki simgede "Velmor" demenizi bekler. Bilgisayar açılınca kendiliğinden başlaması için **Ayarlar, Genel, Windows ile başlat** kutusunu işaretleyin. `Ctrl+Alt+J` ad söylemeden dinletir. Tamamen kapatmak için simgeye sağ tıklayıp **Tamamen kapat** deyin.

### Jarvis'ten geçiş

Bu uygulamanın eski adı Jarvis'ti. Bilgisayarınızda Jarvis kuruluysa kaldırmanız gerekmez: önce onu saatin yanındaki simgeden tamamen kapatın, sonra Velmor'u kurun. Modlarınız, ayarlarınız, hafızanız, anahtarınız ve indirdiğiniz sesler yerinde kalır; eski kaydın bir kopyası da ayrılır. Asistanınıza kendi verdiğiniz ad değişmez. "Jarvis" diye seslenince de bir süre daha uyanır.

## Telefona kurma

1. Telefonda [azmedalab-cmd.github.io/jarvis-asistan](https://azmedalab-cmd.github.io/jarvis-asistan/) adresini açın.
2. Android: Chrome menüsünden **Uygulamayı yükle**. iPhone: Safari'de **Paylaş**, sonra **Ana Ekrana Ekle**.

Telefonlar bir web uygulamasının diğer uygulamaları yönetmesine izin vermez. Velmor telefonda site ve bağlantı açar, hatırlatır, not alır ve cevap verir. Telefon, ekran kapanınca ya da başka uygulamaya geçince web uygulamasının mikrofonunu durdurur; arka planda dinleme yalnızca bilgisayarda çalışır.

## Ekranlar

| | |
|---|---|
| ![Sohbet](docs/sohbet.png) | ![Ayarlar, Görünüş](docs/gorunus.png) |
| **Sohbet** ana ekranın yanında açılır. | **Görünüş:** Velmor'un gözü, reaktör, Ultron küresi ya da Ultron'un yüzü. |
| ![Atölye](docs/atolye.png) | ![Spor](docs/spor.png) |
| **Atölye:** 3D modelleri elinizle ya da fareyle inceleyin. | **Spor:** tekrarınızı sayar, yanlış yeri gösterir. |
| ![Oyunlar](docs/oyunlar.png) | ![Telefon](docs/telefon.png) |
| **Oyunlar:** elle ve bedenle oynanan altı oyun. | **Telefon:** aynı asistan, ana ekranınızda. |

## Neler söyleyebilirsiniz

| İstek | Örnek |
|---|---|
| Mod çalıştırma | "Velmor, oyun modunu etkinleştir" |
| Modu bitirme | "Modu bitir", "Oyun modunu kapat" |
| Mod oluşturma | "Velmor, ders modu oluştur, VS Code'u aç, sesi 20 yap" |
| Uygulama ve site | "Spotify'ı aç", "Chrome'u kapat", "YouTube'da lofi ara" |
| Ekran seçme | "2. ekranımda Discord'u aç", "Chrome'u sol ekrana taşı" |
| Tarayıcıda site | "Chrome'da YouTube'u aç", "trendyol.com'u aç" |
| Hava ve güneş | "Yarın hava nasıl?", "İstanbul'da hava nasıl?", "Gün batımı ne zaman?" |
| Haberler | "Günün haberleri", "Uzayla ilgili haberler", "Yerel haberler" |
| Ses ve müzik | "Sesi 30 yap", "sesi kıs", "sonraki şarkı" |
| Masadaki cihazlar | "Parlaklığı 40 yap", "2. ekranı karart", "Ekranları kapat", "Sesi JBL'ye ver", "Mikrofonu kapat", "Fare ışığını mavi yap", "Ekranı kaydet" |
| Kamera | "Kamerayı aç", "El kontrolünü aç", "Odayı tara", "Nasıl görünüyorum?", "Odaya göz kulak ol" |
| Atölye (3D modeller) | "Atölyeyi aç", "Bana bir motor göster", "Eyfel Kulesi göster", "Parçalarına ayır", "Bunu anlat", "Bilgisayarımı göster", "Hepsini sıfırla" |
| Hatırlatıcı ve sayaç | "10 dakika sonra suyu kapatmayı hatırlat", "5 dakikalık sayaç kur", "Ne kadar kaldı?", "Sayacı iptal et", "Kronometreyi başlat" |
| Yinelenen hatırlatma | "7'de annemi aramayı hatırlat", "Her gün 9'da ilacımı hatırlat", "Hatırlatmalarım neler?" |
| Sabah özeti ve takvim | "Sabah özeti", "Bugün takvimimde ne var?" |
| Ekrandaki yazı ve pano | "Ekranımda ne var?", "Bu sayfayı özetle", "Kopyaladığımı oku" |
| Pilot | "Pilot modu", "Kaydet'e tıkla", "Aşağı kaydır", "Arama kutusuna hava yaz", "Pilotu kapat" |
| Spor | "Biceps çalışalım", "Bugünkü sporu başlat", "Kaç tekrar yaptım?", "Doğru mu yapıyorum?", "Ara ver", "Devam", "3 set 12 tekrar squat yapalım" |
| Görünüm ve küre | "Ultron görünümünü aç", "Ultron'un yüzünü göster", "Ultron rengi mavi olsun", "Normal görünümüne dön", "Küreyi gizle", "Küreyi göster" |
| Bilgisayar bakımı | "Bilgisayarım neden yavaş?", "En çok yer kaplayanlar neler?", "Geçici dosyaları temizle", "Başlangıçta neler açılıyor?" |
| Dosyalar | "Dünkü ödevi aç", "Kira sözleşmesi nerede?", "En büyük dosyalarım", "İndirilenleri topla", "Geri al" |
| Pencereler | "Chrome'u sola, Discord'u sağa al", "Pencereleri yan yana diz", "Bu düzeni ders diye kaydet" |
| Windows ayarları | "Karanlık temaya geç", "Ekran 10 dakika sonra kapansın", "Bluetooth ayarlarını aç" |
| Yapılacaklar ve gün planı | "Yapılacaklara yarın matematik ödevi ekle", "Ödevi bitirdim", "Gecikenler neler?", "Günümü planla" |
| Yaptıkları | "Bugün neler yaptın?", "Kullanım süresini tut", "Bugün en çok ne kullandım?" |
| Duruş | "Duruşumu takip et", "Duruş takibini kapat" |
| Oyun | "Balon patlatma oyna", "Rekorum kaç?", "Bir daha" |
| Yanlış duyunca düzeltme | "Hayır, Spotify dedim" |
| Not ve hafıza | "Şunu hatırla, annemin doğum günü 5 Mart", "Annemin doğum günü ne zaman?" |
| Bilgi | "Saat kaç?", "Pil ne kadar?", "12 çarpı 7", "Atatürk kimdir?", "Dolar kaç lira?" |
| Önceki soruyu sürdürme | "Doğum günüm ne zaman?" sonra "Kaç saat kaldı?"; "Atatürk kimdir?" sonra "Ne zaman doğdu?"; "Bugün hava nasıl?" sonra "Peki yarın?" |
| Öneri ve sohbet | "Bugün ne izlesem?", "Mod yapmak için fikir ver", "Canım sıkılıyor", "Bana bir masal anlat" |
| Kendini güncelleme | "Artık adın Friday olsun", "Bana patron de", "Almanca konuş", "Ultron sesini aç", "Normal sesine dön" |
| Yalnızca size cevap verme | "Sesimi öğren", "Herkese cevap ver", "Yalnızca bana cevap ver", "Sesimi unut" |

"Modu bitir" deyince modun açtığı uygulamalar kapanır, kapattıkları yeniden açılır, ses, güç modu, ekran parlaklığı, ses çıkışı, mikrofon ve fare ışığı eski hâline döner. Moddan önce zaten açık olan uygulamalara dokunulmaz.

Velmor bir sözü yanlış duyarsa sese en yakın komutu ya da modu bulur; emin değilse "Şunu mu demek istediniz?" diye sorar. "Evet" dediğinizde ya da "Hayır, … dedim" diye düzelttiğinizde bunu aklında tutar. Öğrendikleri Ayarlar, Hakkımda bölümünde görünür ve silinebilir.

Kamera yalnızca bilgisayarda ve siz açınca çalışır. Görüntü bilgisayarınızda işlenir, kaydedilmez ve hiçbir yere gönderilmez; ilk açılışta tanıma dosyaları bir kez iner (19 MB). Elinizle imleci gezdirebilir, tıklayabilir ve müziği yönetebilirsiniz; hareketlerin listesi **Ayarlar, Kamera** bölümündedir. Fare ışığı ışıklı Logitech farelerde, ekran kaydı OBS Studio kuruluysa çalışır.

**Atölye** (yalnızca bilgisayarda) 3D modelleri hologram gibi gösterir. Modeli elinizle tutup çevirir, iki elle büyütür, iki elinizi açarak parçalarına ayırırsınız; kamera yoksa fareyle de çalışır. Yazdığınız ya da söylediğiniz şey internette aranır, birden çok sonuç varsa en çok üç seçenek sorulur. Ekrandaki kısa düğmelerle parçalayıp toplayabilir, bilgisayarınızdaki bir model dosyasını açabilirsiniz. "Bilgisayarımı göster" işlemci, bellek ve disk durumunu canlı gösterir.

**Spor** (yalnızca bilgisayarda) biceps curl, omuz açma, squat, lunge, şınav ve plank için tekrarınızı sayar, yanlış yeri kırmızı gösterip ne yapacağınızı söyler. Haftalık programınızı siz kurarsınız. **Oyunlar** elinizle ve bedeninizle oynanır.

Atölye, Spor ve Oyunlar'da kendi görüntünüzü görmezsiniz; eliniz ve bedeniniz ışıklı çizgiyle gösterilir. Görüntünüzü görmek isterseniz **Ayarlar, Kamera** bölümünden açın.

Bir oyun ya da tam ekran uygulama açılınca Velmor kamera ve animasyonları yavaşlatır, oyun kapanınca ne kadar oynadığınızı söyler. İkisi de **Ayarlar, Genel** bölümünden kapatılabilir. Kamera açıkken masaya döndüğünüzde sizi karşılamasını **Ayarlar, Kamera** bölümünden açabilirsiniz.

Velmor konuşurken kendi sesini duymamak için dinlemez; sözünü bitirmesini bekleyin ya da `Ctrl+Alt+J` ile susturup konuşun.

İstediğiniz kadar mod ekleyebilirsiniz. Ayarlar, Modlar bölümünden de eklenip düzenlenir. Adım olarak Chrome gibi bir tarayıcı seçerseniz altında açılacak siteyi, birden çok ekranınız varsa hangi ekranda açılacağını da seçebilirsiniz.

Yazarken Türkçe harf kullanmanız gerekmez, küçük yazım hatalarını da anlar: "2 ekranimda discrodu ac". "Chrome'u kapatabilir misin?" gibi dolaylı isteklere de uyar. Emin olamazsa sorar; hiç bilmiyorsa internette aramayı önerir.

## Ayarlarda neler var

- **Genel:** ad, dil, hitap, takvim, Windows ile başlatma ve isteğe bağlı konum. Konum yalnızca hava, gün doğumu, gün batımı ve yerel haberler içindir.
- **Kişilik:** Velmor'un konuşma tarzı. Beş kişilikten birini seçin (Uyumlu, Sadık menajer, Şakacı dost, Ciddi asistan, Koç); şakasını, resmiyetini ve konuşkanlığını ayarlayın. "Şakacı dost ol" demeniz de yeter.
- **Görünüş:** Velmor'un dört görünüşü, masaüstündeki küre ve ekran kenarı ışığı.
- **Ses:** mikrofon, hoparlör, Velmor'un sesi ve hızı.
- **Modlar:** kendi komutlarınız.
- **Ekranlar:** hangi ekranın kaç numara olduğu ve adı. **Hangisi hangisi, göster** düğmesi her ekranda numarasını gösterir.
- **Kamera:** kamera seçimi, el kontrolü ve el hareketleri.
- **Hakkımda:** sizin hakkınızda bilmesi gerekenler ve konuşurken öğrendikleri.
- **Geçmiş:** önceki konuşmalarınızı arayın, okuyun, silin. "Dün ne konuştuk?" diye de sorabilirsiniz.
- **Serbest sohbet:** isteğe bağlı Groq ya da Claude anahtarı.

## Kayıtlarınız

Ayarlar, modlar, hafıza ve son 500 mesaj yalnızca kendi cihazınızda durur ve uygulama kapanınca silinmez. Başka cihaza taşımak için **Ayarlar, Genel, Dışa aktar** ve **İçe aktar** düğmelerini kullanın.

Konuşma geçmişi de yalnızca o cihazda, yazı olarak saklanır ve yedek dosyasına girmez. Parola ve kart numarası ile ekrandan, panodan ve takvimden okunanlar geçmişe yazılmaz. **Ayarlar, Geçmiş** bölümünden ne kadar saklanacağını seçebilir, saklamayı kapatabilir, tek konuşmayı ya da hepsini silebilirsiniz.

Hava durumu Open-Meteo'dan, haberler BBC, TRT Haber, DW, tagesschau, Google Haberler ve Bing'den alınır. Bilgi soruları Vikipedi'den, döviz kurları Frankfurter'dan cevaplanır. 3D modeller Sketchfab ve Objaverse'te aranır. Bu kaynaklara yalnızca sorduğunuz yer ya da konu gönderilir.

Bilgisayarda konuşmanız cihazdan çıkmadan yazıya çevrilir. Telefonda ise tarayıcının kendi ses tanıması kullanılır; ses, tarayıcının üreticisine (ör. Google ya da Apple) gidebilir.

## Serbest sohbet (isteğe bağlı)

Velmor anahtarsız çalışır. Her konuda sohbet isterseniz **Ayarlar, Serbest sohbet** bölümüne iki anahtardan birini yapıştırın; hangisi olduğunu kendisi anlar. Anahtar yalnızca o cihazda durur, bilgisayarda şifreli saklanır. Silerseniz Velmor yeniden kendi bildikleriyle çalışır.

### Groq: ücretsiz kotalı

- [console.groq.com](https://console.groq.com/keys) adresinden alınır: hesabınızı açın, “Create API Key” ile anahtar oluşturun, **Ayarlar, Serbest sohbet** bölümüne yapıştırın. Ödeme bilgisi yalnızca ücretli plana geçerken istenir. Hesap için 18 yaş gerekir; Groq bu hizmeti tüketiciler için değil, geliştiriciler için sunduğunu yazıyor.
- Dakikalık ve günlük sınırı vardır. Sınır dolunca ücret kesilmez, Velmor o sırada kendi bildikleriyle cevap verir. Groq hesabınızı ücretli plana geçirirseniz kullandıkça ödersiniz.
- Sorularınız, Hakkımda kutusu, konumunuz, modlarınız ve hafızadaki notlar Groq'a (ABD) gider. Eski konuşmalarınız yalnızca siz izin verirseniz gider. Groq'un sözleşmesine göre bunlar model eğitiminde kullanılmaz; hata ve kötüye kullanım incelemesinde en çok 30 gün saklanabilir. Ekrandaki yazı, pano, takvim, dosya adları ve kurulu uygulamalar gönderilmez.
- İnternette arama yapmaz.

### Claude: ücretli

Claude daha iyi cevap verir ve internette araştırır:

- Claude API'nin ücretsiz sürümü yoktur; kullandıkça ücretlenir.
- Claude **Max, Ultra ve Team** planlarında her ay API kredisi vardır ve kredi için ödeme yöntemi istenmez. Claude Pro bu krediyi kapsamaz. Ayrıntı: [API credits](https://platform.claude.com/docs/en/about-claude/api-credits-for-subscribers).
- Claude Opus 5.6 ile yapılan görüşmeler Anthropic'te 30 gün saklanır.

Anahtar [platform.claude.com](https://platform.claude.com/settings/keys) adresinden alınır.

## Geliştirme

Node.js 24 gerekir.

```sh
npm install
npm start          # masaüstü uygulaması
npm run dev        # tarayıcıda telefon sürümü
npm test
npm run dist       # release/Velmor-Kurulum.exe
```

## Kullanılan açık kaynaklar

- Ses: [Supertonic 3](https://huggingface.co/Supertone/supertonic-3) (kod MIT, model OpenRAIL-M). Hazır bir sestir; hiçbir oyuncunun ya da dublaj sanatçısının sesi kopyalanmamıştır.
- Türkçe ses tanıma: [ufakzeka-kulak](https://huggingface.co/ufakai/ufakzeka-kulak) (Apache 2.0). Yalnızca Türkçe için eğitilmiştir ve işlemcide çalışır.
- Almanca ve İngilizce ses tanıma: [Whisper](https://github.com/openai/whisper) (MIT) ve [Silero VAD](https://github.com/snakers4/silero-vad) (MIT), [Transformers.js](https://github.com/huggingface/transformers.js) (Apache 2.0) ile.
- Söyleyeni tanıma: [WeSpeaker ResNet34-LM](https://huggingface.co/Wespeaker/wespeaker-voxceleb-resnet34-LM) (CC BY 4.0), [ONNX hâli](https://huggingface.co/onnx-community/wespeaker-voxceleb-resnet34-LM). Yalnızca siz sesinizi öğretirseniz iner (27 MB); sesinizin izi bilgisayarınızda kalır.
- El ve yüz izleme: [MediaPipe](https://github.com/google-ai-edge/mediapipe) (Apache 2.0).
- 3D çizim: [three.js](https://threejs.org) (MIT). 3D modeller: [Sketchfab](https://sketchfab.com) araması ve [Objaverse](https://objaverse.allenai.org); her modelin yapımcısı ve lisansı ekranda yazar.
- Hava durumu ve yer arama: [Open-Meteo](https://open-meteo.com) (CC BY 4.0). Bilgi: [Vikipedi](https://tr.wikipedia.org) (CC BY-SA 4.0). Döviz: [Frankfurter](https://frankfurter.dev).

Bu proje Marvel, Disney ya da Anthropic ile bağlantılı değildir.
