# Velmor'un canlı sahnesi

`../canli.html` çift tıklayınca tarayıcıda açılır: üstteki düğmeler hâlleri, modları ve açılışı gösterir, "Kenar ışığı" başka program öndeymiş gibi yapar, göz fareyi izler, alttaki kapılar gözün içinden geçirir, tıklamak açılışı geçer, H tuşu düğmeleri gizler. Kaynak buradadır; değiştirince `node design/canli/yap.mjs`, tip denetimi `npx tsc -p design/canli`. Videolar büyük oldukları için git'e girmez.

Tek fikir: Velmor bir ışık ipliği ile bir altın halkadır. Logo, göz ve ekranların kapıları aynı ipliklerin başka biçimleridir (`thread.ts`); hiçbiri kaybolup yenisi gelmez, biri öbürüne bükülür.

## Uygulamaya taşırken

`sayfa.ts`, `sayfa.html` ve `yap.mjs` dışındaki bütün dosyalar olduğu gibi `src/` içine gider; başka hiçbir şeye bağlı değildir. Tek bir `<canvas>` ister, yazı ve düğmeler üstünde HTML olarak durur. WebGL2 yoksa `createVelmor` `null` döner; o zaman `ana-ekran.png` gibi durağan bir göz gösterilmeli.

| Kol | Ne |
|---|---|
| `mood` | `off`, `lost`, `waiting`, `hearing`, `thinking`, `speaking` (`assistant.ts` içindeki `Phase` ile aynı adlar) ve `error`. Geçiş kendiliğinden yumuşaktır |
| `theme` | Açık modun ışığı ve göz hâli: `{ light: [r, g, b], power, lid, pupil }`, `tasarim.md` "Mod açıkken" tablosundan; `null` modsuz. Modülde mod adı ya da rengi yoktur, uygulama verir |
| `level` | 0-1 ses gücü; dinlerken kullanıcının, konuşurken Velmor'un sesi |
| `look(x, y)`, `lookAt(px, py)`, `lookAway()` | Bakılacak yer (-1..1 ya da tuvaldeki piksel). Kamera kullanıcının yerini `look` ile verir; kişi gidince `lookAway` |
| `open()`, `open("short")`, `close()` | Açılış imzası 3,5 sn, kısası 1,3 sn, kapanış 1,4 sn. İlk açılışta uzunu, sonrakilerde kısası. Az harekette hemen biter. Komutlar bu sırada da çalışır; kapanış istenirse beklenmeden kesilebilir |
| `skip()` | Açılışı kesmeden hızlandırır (kalan ~0,5 sn sürer); tıklama ve tuş buna bağlanır |
| `onmoment` | Açılışın anları (`spark`, `core`, `hoop`, `wings`, `beat`, `awake`). Yazılar `beat` ile gelir; sesler de bunlara bağlanabilir. Az harekette hiçbiri gelmez, yazılar hemen gösterilir (`sayfa.ts`, `open`) |
| `enter()`, `leave()` | Gözün içinden geçiş (1,05 ve 0,95 sn). `enter` bitince öbür ekran gösterilir; arkada ışıklar ve tozlar sürer |
| `pace` | `document.body.dataset.pace`: `light` saniyede ~12 kare, `game` son karede durur |
| `calm` | Az hareket. Verilmezse Windows'un ayarına uyar; yalnızca renk ve kapak geçişleri kalır |
| `stop()`, `start()`, `dispose()` | Durdurma, sürdürme, belleği boşaltma |

**Moda giriş** 0,78 sn sürer: göz bir kez ağırca kırpar, renk gözden dışarı yayılır, göz açılınca ışıklar yeni renktedir. Modun yazısı 0,42. saniyede gelmeli. Geçiş sürerken istenen başka mod ardından gelir. Uygulama açık bir modla başlıyorsa `theme`, `open()`'dan önce verilir; o zaman kırpma olmaz. Seslenilince uykulu göz (Film) açılır (`look.ts`, `bond`).

## Göz ya da logo değişirse

Gözün bütün biçim, ölçü ve renkleri `eye.ts` içindedir, logonunkiler `mark.ts` içinde; hareketler bu sayılara göre kurulur. Yeni taslaktan sayıları oraya geçirmek yeter.

**Hata hâli** mahcuptur, kızgın değil: önce ürker, gözünü kaçırıp aşağı bakar, arada bir kaçamak bakar; kapağın dış ucu düşer, yanağı hafifçe kızarır (`look.ts`, `error`).

## Kenar ışığı

Başka program öndeyken Velmor konuşunca dört kenar eşit ve ince yanar (`edge.ts`). Ana sahneden bağımsızdır, WebGL kullanmaz; ekranı kaplayan, tıklamayı geçiren saydam pencerede bir kutu ister (`#kenar`, başka pencerenin sayfasında da olabilir). Ölçüler uygulamadaki `src/edge.ts` ile aynıdır (`EDGE`).

| Kol | Ne |
|---|---|
| `lit` | Konuşma sürerken `true`. Yanarken ışık alt ortadan iki yana yayılıp üstte kapanır |
| `level`, `color` | Velmor'un ses gücü ve modun rengi (tozun rengi varsa o) |
| `calm` | Az hareket: ışık sesle oynamaz, sabit ve kısık yanar |
| `step(dt)` | Saniyede `EDGE.frames` kez çağrılır (oyunda `EDGE.slow`); bütünüyle sönünce `true` döner, pencere o zaman gizlenir. Işık değişmediyse çizmez |

Ses alt ortadan çıkıp iki yandan dolaşır; payı küçüktür (`echo.share`), ışık her an dört kenarda eşit görünür.

## Bozulmaması gerekenler

- **Koyuluk:** kutup ışığının ortalaması kesinleşen taslakla aynıdır (`shaders.ts`, `POWER`). Işık bir yerde kısa süre parlayabilir, ortalama yükselmez.
- **Altın yalnızca gözde ve logonun halkasındadır.** Yeni çizilen iplik bir an altındır, hemen mora soğur. Kırmızı yoktur; mahcupken pembe.
- **Logo durduğu anda `isaret-1.svg` ile aynıdır** ve ışıması yoktur; hareket başlayınca canlanır.
- **Resimler işlemcide çizilir** (`paint.ts`, `willReadFrequently`): ekran kartında çizilince tarayıcı ~270 MB fazladan bellek ayırıp bırakmıyordu.
- **Gölgelendiriciler beklenmeden derlenir** (`prepare`): durumları hemen sorulursa ilk açılışta arayüz bir saniyeden uzun donuyordu.
- **Yük, çizilen kare kadardır** (`GAP`): ses, düşünme, kırpma ve geçişler 60 kare; beklerken 30, 12 saniye sonra 20. Kareler arasında hiçbir şey uyanmaz. Sahneyi kendi `requestAnimationFrame` döngünüzle çevirmeyin, kazanç gider.
- Yetişemeyince tuval ve toz sayısı küçülür (`QUALITY`), yoğunluk geçince geri büyür.
- Pencere gizliyken hiçbir şey çalışmaz.
