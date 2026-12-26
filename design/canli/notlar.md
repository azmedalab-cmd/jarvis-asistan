# Velmor'un canlı sahnesi

`../canli.html` çift tıklayınca tarayıcıda açılır: üstteki düğmeler hâlleri, modları ve açılışı gösterir, "Kenar ışığı" başka program öndeymiş gibi yapar, göz fareyi izler, alttaki kapılar gözün içinden geçirir, tıklamak açılışı geçer, H tuşu düğmeleri gizler. Spor modeli `../canli-spor.html`, oyun sonu `../canli-oyun.html` sayfasındadır. Değiştirince `node design/canli/yap.mjs`, tip denetimi `npx tsc -p design/canli`. Videolar büyük oldukları için git'e girmez.

Tek fikir: Velmor bir ışık ipliği ile bir altın halkadır. Logo, göz ve ekranların kapıları aynı ipliklerin başka biçimleridir (`thread.ts`); hiçbiri kaybolup yenisi gelmez, biri öbürüne bükülür.

## Uygulamada

2.1.0'dan beri hepsi uygulamadadır. **Asıl kaynak `src/`'dir;** buradaki dosyalar deneme sayfalarının kendi kopyasıdır, uygulamayı değiştirmez. Tek bir `<canvas>` ister, yazı ve düğmeler üstünde HTML olarak durur.

| Ne | Hareketin kendisi | Uygulamaya bağlayan |
|---|---|---|
| Göz, modlar, duygular, iş anları, kapılar | `src/sahne/` | `src/home-scene.ts` (`HomeScene`), onay sorusu `src/confirm.ts` |
| Kenar ışığı | `src/sahne/edge.ts` | `src/edge.ts`, `electron/edge.ts` |
| Yüzen küre | `src/sahne/orb.ts` (hareketleri), `stone.ts` (taş ve ışığı) | `src/orb.ts`, `electron/orb.ts` |
| Pilot'un imleci | `public/imlec.html`, yolu `electron/flight.ts` | `electron/pilot.ts` (`Pointer`) |
| Spor modeli | `src/spor/trainer.ts`, `human*.ts`, `moves.ts`, `still.ts`, `spark.ts` | `src/spor/spor.ts`, `menu.ts`; giysinin rengi `dress.ts` |
| Oyun sonu | `src/oyun/son.ts` (buradaki `tape.ts`) | `src/oyun/yaris.ts` (`Race`), `oyun.ts` |

WebGL2 yoksa ya da başka görünüş seçiliyse `createVelmor` kullanılmaz: eski çizim sürer, kapılar oynamaz, oyunun ipi düz tuvale çizilir (`yaris.ts`, `Ink`).

| Kol | Ne |
|---|---|
| `mood` | `off`, `lost`, `waiting`, `hearing`, `thinking`, `speaking` (`assistant.ts` içindeki `Phase` ile aynı adlar), `error` ve `asleep`. Geçiş kendiliğinden yumuşaktır |
| `feel(ad, yan)` | Bir anlık duygu: `joy`, `curious`, `surprised`, `shy`, `proud`, `greet`, `thrill` (önünde ip kopar). O anki hâlin üstüne biner, 1,5-3 saniyede kendiliğinden geçer, cevabı bekletmez. `yan` -1 ise sola bakar |
| `work(iş, yer)` | İş anı: `remind`, `done`, `search`, `found`, `ask`, `yes`, `no`. En çok 1 saniye; döndürdüğü söz kıvılcım varınca biter, hiçbir iş onu beklememeli |
| `release()` | Bekleyen iş anını (`search`, `ask`) bırakır |
| `tone` | Kişilik: `manager` (sadık menajer ve uyumlu), `friend`, `serious`, `coach` |
| `theme` | Açık modun ışığı, göz hâli ve geçişinin biçimi: `{ light: [r, g, b], power, lid, pupil, style }`, `tasarim.md` "Mod açıkken" tablosundan; `null` modsuz. Modülde mod adı ya da rengi yoktur, uygulama verir |
| `textIn` | Son istenen modun yazısı kaç saniye sonra gelmeli (0,34-0,5; az harekette 0) |
| `level` | 0-1 ses gücü; dinlerken kullanıcının, konuşurken Velmor'un sesi |
| `look(x, y)`, `lookAt(px, py)`, `lookAway()` | Bakılacak yer (-1..1 ya da tuvaldeki piksel). Kamera kullanıcının yerini `look` ile verir; kişi gidince `lookAway` |
| `open()`, `open("short")`, `close()` | Açılış imzası 3,5 sn, kısası 1,3 sn, kapanış 1,4 sn. İlk açılışta uzunu, sonrakilerde kısası. Az harekette hemen biter. Komutlar bu sırada da çalışır; kapanış istenirse beklenmeden kesilebilir |
| `skip()` | Açılışı kesmeden hızlandırır (kalan ~0,5 sn sürer); tıklama ve tuş buna bağlanır |
| `onmoment` | Açılışın anları (`spark`, `core`, `hoop`, `wings`, `beat`, `awake`). Yazılar `beat` ile gelir; sesler de bunlara bağlanabilir. Az harekette hiçbiri gelmez, yazılar hemen gösterilir (`sayfa.ts`, `open`) |
| `enter()`, `leave()` | Gözün içinden geçiş (1,05 ve 0,95 sn). `enter` bitince öbür ekran gösterilir; arkada ışıklar ve tozlar sürer |
| `hide()`, `wakeAt(kutu)` | Bölümdeki göz kapanır (0,22 sn), verilen kutuda uyanır (0,5 sn). Oyun sürerken ekranda göz yoktur |
| `guest` | Bölümün ışıktan çizgileri: her çizimde çağrılır, kıpırdadığı sürece `true` döner. Oyun sonunun ipi böyle çizilir |
| `pace` | `document.body.dataset.pace`: `light` saniyede ~12 kare, `game` son karede durur |
| `calm` | Az hareket. Verilmezse Windows'un ayarına uyar; yalnızca renk ve kapak geçişleri kalır |
| `stop()`, `start()`, `dispose()` | Durdurma, sürdürme, belleği boşaltma |

## Mod geçişleri

Her modun kendi hareketi vardır (`shifts.ts`); hepsi Velmor'un kendi maddesiyle anlatır: göz, iplikler, kutup ışığı, toz. Hangi modun hangisini kullandığını uygulama `style` ile verir.

| `style` | Mod | Ne olur |
|---|---|---|
| `burst` | Oyun | Göz kısılır, ışığı ve tozları içine çeker, patlar; çizgileri üç dalga hâlinde dışarı fırlar |
| `dim` | Film | Işıklar dıştan göze doğru söner, göz projektör olur: ışığı başlığa düşer, içinde tozlar parlar; renk sonra yayılır |
| `grid` | Developer | Tozlar satırlara dizilir, göz üç sıçrayışta okudukça sözcükler yazılır, renk soldan sağa yürür |
| `flow` | Yemek | Göz keyifle kapanır, buhar kıvrılarak yükselir, renk alttan gelir |
| yok | Kullanıcının kendi modları | Göz bir kez kırpar, renk göz biçiminde bir yankıyla yayılır; beş renge de uyar |
| (`null`) | Mod bitti | Yankı ve renk dıştan göze toplanır |

Göz ve renk en çok 1,6 saniyede yerine oturur, yazı beklemez. Geçiş sürerken istenen başka mod, renk yerine oturunca başlar; arada istenenlerden yalnızca sonuncusu gelir. Uygulama açık bir modla başlıyorsa `theme`, `open()`'dan önce verilir; o zaman geçiş olmaz. Seslenilince uykulu göz (Film) açılır (`look.ts`, `bond`).

Yeni bir hareket yazmak, bir çizelge yazmaktır (`act.ts`, `Act`): her kolun hangi saniyede ne kadar oynayacağı. Kollar olağan hâlin üstüne eklenir ve 0'a döner; o yüzden hareket her hâlde ve her modda çalışır, iz bırakmaz.

## Duygular

Çizelgeleri `feelings.ts` içindedir. Duyguyu cevabın metni değil, olan biten seçer:

| Duygu | Ne zaman | Ne olur |
|---|---|---|
| `joy` | Oyun ya da hedef kazanıldı, iyi haber, teşekkür | Sıçrar, gözünü sevinçle yumar, tozlar çevresinde döner |
| `curious` | Yeni bir şey gösterildi, soru soracak | Yana bakar, başını eğip yaklaşır, gözünü kısıp bir daha bakar |
| `surprised` | Beklenmedik sonuç, geç saat | Gözü büyür, gözbebeği küçülür, tozlar savrulup donar, iki kez kırpar |
| `shy` | Yanlış yaptı, özür diliyor | Kızarır, gözünü kaçırır, kaçamak bakar. Bağlantı gibi süren sorunlar için `mood = "error"` |
| `proud` | Uzun iş bitti, seri rekoru | Tozlar gözün arkasında tavus kuşu gibi açılır; ağır, hoşnut bir kırpma |
| `greet` | Kamera kullanıcıyı yeniden gördü | Önce `mood = "waiting"`, hemen ardından `feel("greet")`: kapağı titreyip açılır, ışığı dışarı yayılır |

Kişilik duygunun boyunu değiştirir: menajer ölçülüdür, dost gözünü yumup iki kez zıplar ve tanıyınca göz kırpar, koç hızlıdır, ciddi asistan yalnızca bakışıyla belli eder. Aynı duygu üst üste gelmesin: arada en az birkaç dakika olsun, günlük işlerde hiç gelmesin.

**Uyku** (`mood = "asleep"`): masada kimse yokken ya da uzun süre kimse seslenmeyince. Uyuklar, irkilip toparlanır, uyur; soluk alıp verir. Arada bir düş görür: tozlar yıldız gibi dizilip koyun, kahve, kâğıt uçak, ay ya da roket çizer, o da gülümser. Seslenince doğrudan `hearing` verilir. Boş beklerken de birkaç dakikada bir gözüne bir ateşböceği takılır. İkisi de kendiliğinden gelir (`whim`), arka plandayken gelmez.

## İş anları

Çizelgeleri `work.ts`, işaretleri `glyph.ts` içindedir. Gözbebeğindeki altın halka (konuşurken sesle dalgalanan halka) Velmor'un kalemi, açılışta düşen altın kıvılcım elidir.

| İş | Ne zaman | Ne olur |
|---|---|---|
| `remind` | Hatırlatma ya da sayaç çaldı | Kıvılcım tepeden düşer, halka zil olur; göz de zil gibi sallanır |
| `done` | Uzun iş bitti | Düşünürken irisin çevresinde dönen ışık yolundan ayrılıp gözbebeğine onay işaretini yazar |
| `search` | Dosya, Vikipedi, haber, takvim aranıyor; `mood = "thinking"` ile birlikte | Ucunda kıvılcım olan iplik ekranın dışına atılır, gergin bekler, üstünden ışık damlaları göze akar. Hâl değişince kendiliğinden çekilir |
| `found` | Aranan dosya bulundu | İplik çekilir, kıvılcım sayfayı gözbebeğine getirir |
| `ask` | Onay isteniyor | Halka soru işaretine açılır, başını yana eğer; noktasından sıçrayan kıvılcım düğmelerin arasına iner. Cevaba kadar öyle durur |
| `yes`, `no` | Onayın cevabı | Işık basılan düğmeden göze döner, soru işareti onay olur; vazgeçilince düz bir çizgiye inip söner |

- **Düğmeler kıvılcımı beklemez:** soru gelir gelmez basılabilirler, kıvılcım varınca yalnızca aydınlanırlar (`sayfa.ts`, `work`). `yer`, tuvalde CSS pikselidir: `ask` için iki düğmenin arası, `yes` için basılan düğme.
- Az harekette, oyunda ve pencere gizliyken hiçbiri oynamaz, söz hemen biter; bilgi yazıda ve seste zaten vardır.
- Yeni bir işaret eklemek `glyph.ts` içine bir SVG yolu yazmaktır.

## Kapılar

Bölümlere gözün içinden girilir (`doors.ts`). Hepsinde kural aynıdır: gözbebeğindeki altın halka önden gider, odayı kurar, sonra köşeye uçup oradaki küçük gözün irisi olur. Velmor hiç kaybolmaz.

| Kapı | Gözbebeğinde | İçeride |
|---|---|---|
| `atolye` | Halka katlanıp tel kutu olur | Kutu model hazır olana kadar döner; altın bir düzlem alttan yükselirken kutuyu siler, modeli açar |
| `spor` | Gözbebeği iki kez kalp gibi atar, halka bir koşucunun başı olur | Koşucu köşeye doğru koşar, sıçrayıp büzülür |
| `oyun` | Halka üç solukta balon gibi şişer | Balon patlar, parçaları kartların çerçevesine sarılır, parıltısı seker |
| `sohbet` | Göz kırpıp yana süzülür, içine girilmez | Ucuna taktığı ışık ipini çeker; ip titreyip panelin kenarı olur |
| `ayarlar` | Göz kırpıp yeni yerine süzülür | Başka bir şey olmaz; orada iş hızlı görülmeli |

- **`enter(kapı, { eye, spots, ready, reveal, quick })`**: `eye`, o ekrandaki `#orb` kutusu; `spots`, kapının kuracağı kutular (Atölye'de modelin kutusu, Oyunlar'da kartlar, Sohbet'te panel); `ready`, model hazır olunca biten söz; `reveal`, modelin alttan yukarı 0,58 sn'de açılacağı an. Söz, bölümün yazıları gelmeye başlayacakken biter (en çok ~1 sn, Sohbet ve Ayarlar'da ~0,15 sn); kapı arkada tamamlanır, düğmeler hemen çalışır.
- **`leave()`**: küçük göz kapanır, halkası büyük gözün gözbebeğine döner. Söz ana ekranın yazıları gelecekken biter (~0,6 sn).
- **`quick`**: aynı oturumda ikinci girişten sonra verin; aynı kapı 1,35 kat hızlıdır.
- **`sit({ home, eye })`**: pencere boyu değişince gözün yeni kutusu.
- Bölümden bölüme geçerken dalış yoktur, halka köşedeki gözden doğar. Az harekette, oyunda ve pencere gizliyken kapı oynamaz, söz hemen biter.
- Bölümde ve sohbette asıl iş kameranın, modelin ve yazınındır: göz yarım tempoda çizilir (`tempo`), 4 saniye bekleyince dinlenir (`REST_AFTER`). Dinlenirken yalnızca kırpınca ya da bakışı kayınca çizilir; seslenince ışıkları yeniden akar.
- Kapıların filmindeki bölümler uygulamanın gerçek ekranlarından kesilmiş resimlerdir (`odalar/`), sahne değildir.

Toza yeni bir biçim vermek için `forms.ts` içine bir çizim (SVG yolu) eklemek yeter.

## Göz ya da logo değişirse

Gözün bütün biçim, ölçü ve renkleri `eye.ts` içindedir, logonunkiler `mark.ts` içinde; hareketler bu sayılara göre kurulur. Yeni taslaktan sayıları oraya geçirmek yeter.

**Göz uygulamada yeniden çizildi** (`src/sahne/shaders.ts`; öncesi ve sonrası `../goz-once-sonra.jpg`). Biçim, ölçü ve renkler aynıdır. İrisin çukurluğu, lifleri, göz bebeğinin yumuşak kıyısı, kapağın gölgesi ve ıslak parıltılar artık resimden değil, her pikselde hesaplanır: 4K'da da keskindir. Tek resim, liflerin haritasıdır (`paint.ts`). Buradaki deneme sayfaları eski çizimi gösterir.

**Hata hâli** mahcuptur, kızgın değil: önce ürker, gözünü kaçırıp aşağı bakar, arada bir kaçamak bakar; kapağın dış ucu düşer, yanağı hafifçe kızarır (`look.ts`, `error`).

## Kenar ışığı

Başka program öndeyken Velmor konuşunca dört kenar eşit ve ince yanar (`edge.ts`). Ana sahneden bağımsızdır, WebGL kullanmaz; ekranı kaplayan, tıklamayı geçiren saydam pencerede bir kutu ister (`#kenar`, başka pencerenin sayfasında da olabilir). Ölçüler uygulamadaki `src/edge.ts` ile aynıdır (`EDGE`).

| Kol | Ne |
|---|---|
| `lit` | Konuşma sürerken `true`. Yanarken ışık alt ortadan iki yana yayılıp üstte kapanır |
| `level`, `color` | Velmor'un ses gücü ve modun rengi (tozun rengi varsa o) |
| `calm` | Az hareket: ışık sesle oynamaz, sabit ve kısık yanar |
| `step(dt)` | Saniyede `EDGE.frames` kez çağrılır (oyunda `EDGE.slow`); bütünüyle sönünce `true` döner, pencere o zaman gizlenir. Işık değişmediyse çizmez |

Ses alt ortadan çıkıp iki yandan dolaşır; payı küçüktür (`echo.share`), ışık her an dört kenarda eşit görünür. Sekiz küçük resim bir kez boyanır, sonra yalnızca saydamlıkları değişir; her karede yeniden boyamayın.

## Küre ve Pilot'un imleci

Küre "Gece taşı"dır (`src/sahne/stone.ts`, `src/sahne/orb.ts`): koyu cilalı bir taş, içine logo oyulmuş, V'sinden altın ışık sızar. Tasarımı Görsel'indir (`kure-6`, `design/kure/kure.ts`, 3 numara); bütün hâlleri `../kure-gece-tasi.jpg` resmindedir. Kaynağı yalnızca `src/`'dedir.

**Her şey oyuktaki ışıkla anlatılır,** taşın üstüne simge konmaz. Işık V'de erimiş altın gibi durur ve bir aralık tutar (`lo`, `hi`: -1 sol uç, 0 dip, 1 sağ uç):

| Durum | Işık |
|---|---|
| Bekliyor | Kor gibi kısık, dipte |
| Dinliyor | Uçlara kadar yürür, sesle yükselir |
| Düşünüyor | Kolları ve yayları dolaşır, taş ona döner |
| Konuşuyor | Her hecede yüzünden bir dalga yayılır, çevresi ısınır |
| Soruyor | Baş eğik, ışık iki kolda tartılır, dengede durur |
| Evet, bitti | Kısa ve uzun kol yanar: V onay işareti olur |
| Vazgeç | Başını sallar, ışığı dibe çekilir |
| Hatırlatma | Taş çan gibi sallanır, ışık içinde çalkalanır |
| Mikrofon kapalı | Işık söner, logo öne düşer |
| Mikrofona ulaşamıyor | Işık yalnızca bir kola, yarıya kadar çıkar |
| Kamera açık | Taşa gömülü küçük bir mercek yanar; başka hiçbir hâl onu örtmez |

**12 resimlik film.** Küre saniyede en çok 12 kez çizilebildiği için hareketler elle çizilmiş film gibi kurulur: her geçiş sırayla yazılmış birkaç duruştur (`INTO`, `ACTS`, `SHOW`, `THROW`…). Bir hareketi değiştirmek, listedeki duruşu değiştirmektir; `k` eski duruştan ne kadar uzaklaşıldığıdır.

| Kol | Ne |
|---|---|
| `tell(hâl)` | `off`, `lost`, `waiting`, `hearing`, `thinking`, `speaking` |
| `work(iş)`, `release()` | `remind`, `ask`, `yes`, `no`, `done`; `ask` cevaba kadar durur, `release` sorusuz bırakır |
| `show(açık)` | Havada bir V belirir, taş çevresinde katılaşır; çekilirken V'ye doğru erir. Pencere, çizim bitince gizlenir |
| `look({x, y})` | Bakılacak yer (-1..1): taş ağırlığıyla oraya döner; boş çağrılınca bırakır |
| `press(basılı)`, `drag(x, y)` | Basınca oyuk içeri çekilir; sürüklenince gittiği yöne yuvarlanır |
| `send()`, `take(tuttu)` | V'sini imleç olarak yola çıkarır (dibinin yerini verir), dönünce geri alır |
| `wear(renk, mod, konuşurken)` | Ultron'da ve reaktörde ışığın rengi; açık modun ışığı yayları ve çevresini boyar |
| `frame(ses)`, `draw(g, en)` | Saniyede `ORB.frames` kez sırayla çağrılır. `frame` `true` dönünce saat durur, yeni haber gelince yeniden kurulur |

- **Beklerken, kapalıyken ve sorarken hiç çizilmez.** Taş boy başına bir kez, oyuk yalnızca taş dönünce, ışık her resimde hesaplanır.
- Tuval işlemcide durur (`willReadFrequently`): ekran kartının sıkıştırması kıyısında birkaç piksellik mor leke bırakıyordu.

**İmleç** (`public/imlec.html`) kürenin altın V'sidir: oyuktan kalkar, yolda kanatlanır, dönüşte dikleşip yerine oturur. Sayfasında betik yoktur; gövdeye sınıf ve üç açı verilir, gerisi CSS'tir. Ucu 160x160 pencerenin tam ortasındadır.

| Sınıf | Ne zaman |
|---|---|
| `fly` | Yola çıkarken bir kez, `--from`, `--to` ve `--up` ile (`electron/flight.ts`). Küreden çıkıyorsa `rise`, küreye dönüyorsa `home`, küre ekranda yoksa `spark` eklenir |
| `press` (`double`, `right`) | Basınca: kanatlar bir an kapanır, uçtan logonun iki yayı yayılır; sağ tıkta yalnızca sağdaki |
| `type`, `open` | Yazarken kapanıp dolma kalem olur, ucu yazının sonunda durur; yazı bitince yeniden kanatlanır |
| `down`, `up` | Kaydırırken yüzünü yöne döner, her adımda dalar |
| `gone` | Kullanıcı fareyi oynatınca 0,2 sn'de halkasına katlanır, pencere sonra gizlenir |

- **Işık el değiştirirken ne iki V görünür ne de hiç görünmez** (`src/orb.ts`, `relay`): kalkarken oyuk, V'nin penceresi göründüğü an boşalır; konunca oyuk hemen dolar, V ancak ondan sonra gizlenir (`SEAT_MS`). O iki resimde taş kıpırdamaz.
- V'nin boyu ve biçimi kürenin çizdiğiyle aynıdır (`.cast`, `stone.ts` içindeki `emblem`); biri değişirse öbürü de değişir.
- Pencereyi yolda ana süreç taşır: her adımda `at(geçen / FLIGHT_MS)`. Yol, `fly` animasyonuyla aynı anda biter; süre değişecekse ikisi birlikte değişir.
- İmleç hiçbir işi bekletmez: 380 ms'de varır, basma ve yazma sınıfları işle aynı anda verilir. Duran imleç hiç çizilmez.

## Spor modeli

Model gözün ışığından doğar, işi bitince göze döner. Kıvılcım gözden çıkar, iplikler bedeni çizer; altın halka yere düşer, yükselirken ışığı ete çevirir. Vedada aynı yoldan ters döner.

**Doğru hareket değişmedi.** `src/spor/figure.ts` içindeki `POSES` aynıdır; doğallık çizerken eklenen bir katmandır (`moves.ts`: soluk, ağırlık aktarma, bakış, geciken kollar). Antrenör (`coach.ts`) altı hareketi, bütün bakışlarda, temiz ve titrek okumayla, dinç ve yorgunken 52 kez izledi: yanlış bulmadı, her tekrarı saydı. Bir duruşu değiştiren bunu yeniden denemeli.

| Dosya | Ne |
|---|---|
| `human.ts`, `human-draw.ts` | Beden: kalça, omurga ve ellerden eklemleri bulur; et, giysi, yüz |
| `human-light.ts` | Işıktan olanlar: iplik beden, halka, yerdeki halka, tempo ipliği, yeşil düzeltme ipliği |
| `moves.ts` | Duruşlar, jestler, hareketten harekete geçişler, tempo |
| `trainer.ts` | Yaşamı. Sayfa yalnızca bunu kullanır |
| `still.ts` | Duran resimler: menüdeki küçük hareketler (`drawMove`), Ayarlar'daki oturuş (`drawSeated`) |
| `spark.ts` | Gözle model arasında uçan ışık (`Flight`) |

| Kol | Ne |
|---|---|
| `appear(yön)`, `vanish()`, `gone` | Doğuş ve veda. `gone` olunca çizim durdurulur |
| `step(dt, { id, stage, lead, yaw, fix })` | `stage`: `work`, `rest`, `paused`. `lead` kullanıcının hareketteki yeri (0-1), `null` iken model kendi temposunda gösterir. `fix` yanlış yapılan yer: modelin aynı yerinde yeşil iplik çizilir |
| `draw(g, en)` | Kare tuval; kendisi siler |
| `fps` | O an kaç çizim yettiği: geçişte 60, harekette 30, dururken 15 |
| `onlight(ne, yer)`, `head` | Işığın göze döndüğü an ve başın yeri (tuvalin eni 1); uçuşu sayfa `Flight` ile çizer |
| `calm` | Doğuş, veda ve jestler olmaz; model yerinde durur, hareketi gösterir |

- Seans başına bir `Trainer` vardır; ne sıklıkta çizileceğini `fps` söyler, tam ekran bir uygulama öndeyken yarıya iner.
- Seans bitince yazı hemen gelir, model kendi kutusunda vedalaşır; kimse onu beklemez.
- Giysi ve iplikler seçilen görünüşün rengindedir (`src/spor/dress.ts`): Velmor'da mor ve altın, Ultron ve reaktörde `--arc`. İplikler beyaza yakın kalır ki Ultron'un kırmızısı "yanlış" sanılmasın.
- Çizim başına ~1,2 ms (425 ve 620 piksel kutuda, ekran kartında ölçüldü).

## Oyun sonu

Eski rekor bir ışık ipidir, puan koşup onu göğüsler (`tape.ts`, `Finish`). Biten süre çubuğu ip olur, gözün yerinden geçerken göz uyanır; puan köşesinden çıkıp koşar ve sıçrar.

| Sonuç | Ne olur |
|---|---|
| Yeni rekor | İp gerilir, kopar. İki yarısı puanın kanatları olur: tepede V gibi açılıp gözle birlikte işareti kurar, inerken puanın çevresine kapanır |
| Altında kaldı | Sıçrayış ipe eksik puan kadar uzak kalır. İp ucundaki rekorla durur |
| Rekora denk | Puan ipe değer, ip titrer ama kopmaz |
| İlk rekor | Ortada ip yoktur; puan sıçradığı yere kendi ipini çizer |
| Yeniden oyna | Kanatlar altın bir ışıkla birleşir, ip yeniden süre çubuğu olur (0,4 sn) |

| Kol | Ne |
|---|---|
| `new Finish(yer)` | Bütün kutular ekranda ölçülür: süre çubuğu, puanın köşedeki yeri, rakamların son yerleri (satırın değil mürekkebin kutusu, `pist.ts` içinde `inkOf`), gözbebeği |
| `step(dt)`, `draw(wire)` | `guest` içinden çağrılır. Hareket kare hızına bağlı değildir |
| `digits`, `label`, `head` | Rakamların ve rekor yazısının yeri; HTML'e sayfa yazar. Göz `head`i izler |
| `onwake`, `onsnap`, `onland` | Göz uyansın · ip koptu ya da ilk rekor çizildi (kazanma sesi burada) · puan yerine oturdu (başlık gelsin) |
| `leave(kutu)`, `onleft` | İp verilen çubuğa dönüşür; varınca çubuk ve yeni oyun başlar |
| `settle()` | Son hâl hemen: az hareket, gizli pencere |

- Kutular, oyunun göstergeleri gizlenmeden önce ölçülür (`oyun.ts`, `end`). Rakamın mürekkebi ölçülür, satırı değil (`yaris.ts`, `inkOf`).
- Düğmeler hemen basılabilir, hiçbir şey hareketi beklemez. Üç saniyede `onland` gelmezse `settle()` çağrılır: sonuç ışığa bağlı kalmaz.
- "Yeniden oyna"da ip bekleme çubuğuna, çubuk dolunca oyunun süre çubuğuna dönüşür. "Oyunlar"da ip köşede uyanacak gözün kapağı olur.
- Dar pencerede "Rekor" yazısı ipin yanına sığmaz, sağ ucunun üstünde durur.

## Bozulmaması gerekenler

- **Koyuluk:** kutup ışığının ortalaması kesinleşen taslakla aynıdır (`shaders.ts`, `POWER`). Işık bir yerde kısa süre parlayabilir, ortalama yükselmez.
- **Altın yalnızca gözde ve logonun halkasındadır.** Yeni çizilen iplik bir an altındır, hemen mora soğur. Kırmızı yoktur; mahcupken pembe.
- **Logo durduğu anda `isaret-1.svg` ile aynıdır** ve ışıması yoktur; hareket başlayınca canlanır.
- **Resimler işlemcide çizilir** (`paint.ts`, `willReadFrequently`): ekran kartında çizilince tarayıcı ~270 MB fazladan bellek ayırıp bırakmıyordu.
- **Gölgelendiriciler beklenmeden derlenir** (`prepare`): durumları hemen sorulursa ilk açılışta arayüz bir saniyeden uzun donuyordu.
- **Yük, çizilen kare kadardır** (`GAP`): ses, düşünme, kırpma ve geçişler 60 kare; beklerken 30, 12 saniye sonra 20, uykuda 8. Kareler arasında hiçbir şey uyanmaz. Sahneyi kendi `requestAnimationFrame` döngünüzle çevirmeyin, kazanç gider. Saniyede 30 çizenler aynı karede çizilir (`src/sahne/beat.ts`): ayrı karelere düşerlerse işlemci iki kat yorulur.
- Yetişemeyince tuval ve toz sayısı küçülür (`QUALITY`), yoğunluk geçince geri büyür.
- Pencere gizliyken hiçbir şey çalışmaz.
