# Velmor tasarım notu

Kullanıcının seçtikleri: logo olarak halka içinde V (`isaret-1.svg`), ana ekranda sıcak bakışlı badem göz, siyaha yakın mor zemin (`koyuluk.png` içindeki 1 ile 2'nin ortası). Logodaki altın halka gözü yalnızca sezdirir; ana ekrandaki badem göz ayrı bir çizimdir ve logo yerine kullanılmaz.

En önemli iki şey Velmor'un hareketi ve kamerasıdır. Arka planda çok hareket olsun; ama göz her zaman en parlak ve en dikkat çeken yer kalsın.

## Renkler

| Yer | Değer |
|---|---|
| Zemin | `#05020B` |
| Kutup ışığı (tek renk, değişen saydamlığı) | `rgb(128 48 255)`, ekrandaki en parlak yeri aşağı yukarı `rgb(35 13 72)` |
| Parıltı | ışığın renginin beyaza karışmışı, ışıması `#8B5CF6`; modda `--mod-isik` |
| Kapak çizgisi | `#8A62F0` → `#E4DBFF` → `#A684FF`; kıvrım `#A680FF`, alt `#CDBEFC` |
| Göz akı | `#9A78F2` → `#7048D6` → `#3D2292` |
| İris | `#FFF3CF` → `#FFD27A` → `#EBA648` → `#A55F36`; çevresi `#3B1C7E`, gözbebeği `#140A2C` |
| Altın (ana düğme) | `#F2C566` |
| Altının üstündeki yazı ve simge | `#2A1C05` |
| Yazı | `#F1ECFF`; ikincil `#CFC4F0`; ipucu `#BDB0E2` |
| Simge | `#B9A4F5` |
| Kutu zemini ve kenarı | `rgb(24 10 54 / .78)`, `rgb(185 164 245 / .36)` |

Altın yalnızca göz ve ana düğmededir. Kırmızı ve yeşil yalnızca yanlış ve doğru içindir. Mod açık değilken arka plan yalnızca mordur, mavi yoktur.

Yazı tipi: Velmor'un sözleri `Sitka Display`, öbür her şey `Segoe UI Variable`. Sitka telefonda yoktur; orada yedek olarak Georgia ve serif gelir. Kesin telefon yazısı ekran tasarımında seçilecek.

## Logo

`isaret-1.svg`: halkayı kesen, uçlara doğru incelen V; çatalda ortası boş altın halka. Kullanıcının isteğiyle altın halka ilk çizimdekinden büyük ve biraz aşağıdadır; ilk hâli `eski-logolar/isaret-1-ilk.svg`. Çizim olduğu gibi kullanılır, eğilmez, gölge ya da ışıma eklenmez.

| Kural | Değer |
|---|---|
| Renk | yukarıdan aşağı `#BBA6FF` → `#6A3FE8`, altın halka `#F2C566` |
| Tek renk | `isaret-1-beyaz.svg`; gerekirse bütünü tek koyu mor `#2B1A5E`. Altın halka da aynı renge döner |
| Boşluk payı | her yanda en az altın halkanın dış çapı kadar (logo eninin dörtte biri) |
| En küçük boy | asıl çizim 64 piksel; altında `ikon/` içindeki kalın çizimler |
| Yanındaki yazı | "Velmor"; yazı tipi henüz seçilmedi |

Küçük boylar ayrı çizilir: 40-48 için `simge-orta.svg`, 24-32 için `simge-kucuk.svg`, 16-20 için `simge-mini.svg`. Boy küçüldükçe V ve halka kalınlaşır, altın göz büyür ve çatala iner; yoksa V, kollarını açmış insana benziyor. Büyük simge küçültülerek kullanılmaz.

Hepsi `python ikon.py` ile üretilir. Kullanılmayan denemeler `eski-logolar/` içindedir.

## Koyuluk

`ana-ekran.html` içinde `KOYULUK = { guc: 1.3, us: 3.2 }`. `guc` ışığın gücü, `us` büyüdükçe yalnızca ışığın tepeleri kalır. Ölçülen ortalama, iki seçeneğin ortalamasıyla aynıdır. Hareket ederken de genel parlaklık bunun belirgin üstüne çıkmasın.

`#kum` katmanı koyu geçişlerde renk basamaklarını gizler, kaldırılmamalı.

## Mod açıkken

Resmi: `modlar.png`. Düzen, koyuluk, mor göz ve altın iris hiç değişmez. Moda göre yalnızca üç şey değişir: kutup ışığının rengi (parıltılar da ona uyar), gözün hâli ve yazı.

Karşılama yazısının yerine modun adı, kısa bir cümle, ne zamandır açık olduğu ve "Modu bitir" düğmesi gelir. Düğme açık lavantadır (`#DCD1FF`, yazısı `#1B0D3A`); altın mikrofonda kalır.

| Mod | Işık | guc | kapak | bebek |
|---|---|---|---|---|
| Oyun | mor-pembe `rgb(226 44 236)` | 0,95 | 0 | 1,14 |
| Film | kehribar `rgb(255 138 38)` | 0,6 | 0,42 | 1 |
| Developer | mavi `rgb(38 112 255)` | 0,95 | 0,1 | 0,74 |
| Yemek | turkuaz `rgb(24 196 222)` | 0,8 | 0,24 | 1 |
| Rengi seçilmemiş mod | mor `rgb(128 48 255)` | 1 | 0 | 1 |

`guc`, `KOYULUK.guc` ile çarpılır: açık renkler göze daha parlak geldiği için kısılır.

**Kullanıcının kendi modları:** Mod eklerken renk, hazır renklerden seçilir: mor, mor-pembe, kehribar, mavi, turkuaz. Serbest renk kutusu yoktur; böylece her mod aynı koyulukta kalır ve yazılar okunur. Kırmızı ve yeşil listede olmaz. Seçilmezse mor kullanılır. Gözün hâli de üç seçenektir: dikkatli (0 / 1,14), odaklı (0,1 / 0,74), rahat (0,24 / 1). Listeye yeni renk eklenirse `guc` değeri öbürleriyle yan yana bakılarak ayarlanır.

Mod başlarken ve biterken renk yavaşça geçer; perdeler yeni renkle bir kez çizilip `opacity` ile değiştirilir.

## Katmanlar, arkadan öne

| Katman | Ne | Nasıl hareket eder |
|---|---|---|
| `#zemin` | düz renk | durur |
| `#perdeler` › `#perde-arka`, `#perde-orta`, `#perde-on` | kutup ışığı; 560x300 tuval, bir kez çizilir | `transform`, `opacity`; sağa sola en çok 120 piksel kaydırılabilir, taşan pay o kadardır |
| `#pariltilar` › `.parilti` | küçük ışık noktaları | her biri ayrı; `--isik` parlaklık, `--boy` boy |
| `#kum` | ince kumlama | durur |
| `#goz` | gözün tamamı, 800x460 | `transform` (nefes alma) |
| `#goz-golge` | gözün arkasındaki koyuluk | `opacity` |
| `#goz-ic` | kapakların arasında görünen yer | `velmor.kapak` keser |
| `#goz-ak` | mor göz akı | durur |
| `#goz-bakis` › `#goz-iris`, `#goz-bebek` | iris ve gözbebeği | `velmor.bak`, `velmor.bebek`; iris ayrıca döndürülebilir |
| `#goz-kapak-golge` | üst kapağın gölgesi | `velmor.kapak` ile iner |
| `#goz-isik` | yansıma; parlak kalsın diye gölgenin üstündedir | bakışın üçte biri kadar kendiliğinden kayar |
| `#kapak-kivrim`, `#kapak-ust`, `#kapak-alt` | kapak çizgileri (SVG) | `velmor.kapak` |
| `#yazilar` › `#ust-cubuk`, `#soz`, `#komut` (`#mikrofon`), `#kapilar` | yazılar ve düğmeler | her biri ayrı |

## Gözün kolları

- `velmor.kapak(t)`: 0 açık, 1 kapalı. Kırpma, uykulu bakış ve gülümseme bundan yapılır.
- `velmor.bak(x, y)`: piksel; en çok ±70 ve ±26. Kamera kullanıcıyı gördüğünde göz buradan izler.
- `velmor.bebek(k)`: 0,7 ile 1,3 arası; dinlerken büyür. Gözbebeği artık temelde iridir: 1,2'nin üstünde iris incelir, oraya kısa süreli çıkılır.

Tarayıcıda denemek için: `ana-ekran.html?kapak=0.5&bak=45,8&bebek=1.2`, modlar için `?mod=oyun`

## Uygulamaya konurken

- Perdeler ve göz akı bir kez çizilir. Hareket `transform` ve `opacity` ile yapılırsa ekran kartı yeter; tuvali her karede yeniden çizmek kasar. `velmor.kapak` yolu yeniden hesaplar, yalnızca kırparken çağrılmalı.
- `document.body.dataset.pace` "full" değilken hareket durur ya da yavaşlar; `prefers-reduced-motion` açıkken durur.
- Taslağın hareketli hâlinin hızı henüz ölçülmedi.
- Taslak 1440x900 içindir; küçük pencere ve telefon düzeni ekran tasarımında yapılacak.
- Simgeler `ikon/` içindedir ve `public/icons` ile `build/icon.png` yerine aynı adlarla kopyalanır. Tepside `icon-16.png` (ölçekli ekranda 20, 24, 32) kullanılmalı; `electron/main.ts` şimdi 256'lığı 16'ya küçültüyor, orada ince uçlar kaybolur.

## Öbür ekranlar

Taslaklar: `ayarlar.html`, `sohbet.html`, `atolye.html`, `spor.html`, `oyunlar.html`, `kucuk.html` (telefon ve küçük pencere). Ortak biçim `ortak.css`, resimler `ekranlar/`, hangi işlevin nerede olduğu `islevler.md`. Adlar, saatler, rekorlar ve konuşmalar örnektir.

- **Velmor hep oradadır:** Ayarlar ve Sohbet'te yanda, Atölye, Spor ve Oyunlar'da sol altta küçük durur ve konuşur. Oyun sürerken gizlenir.
- **Altın** her ekranda tek düğmededir. İkinci önemli düğme lavanta dolu (`#DCD1FF`, yazısı `#1B0D3A`), öbürleri çerçeveli ya da yalındır. "Sil" kırmızı değildir; soruyu onay penceresi sorar.
- **Yazı:** başlıklar ve Velmor'un kısa sözleri Sitka Display, uzun cevaplar ve ayarlar Segoe UI. Rakamlar düz hizalıdır (`lining-nums`). En küçük yazı 14,5 piksel, telefonda 14.
- **Dokunma yeri** en az 44 piksel. Köşe: düğme tam yuvarlak, kutu 14, kart 18-24.
- **Arka plan** Ayarlar'da %42, Atölye'de %50, Spor'da %55, Oyunlar'da %60, Sohbet'te %75 görünür.
- **El ve beden** kamera görüntüsü yerine ışıklı çizgidir: el lavanta, bedende doğru yer yeşil, yanlış yer kalın kırmızı ve yazılıdır. Küçük görüntü yalnızca sporda yanlış yer gösterilirken çıkar.
- **820 pikselden dar pencere** telefon gibi alt alta dizilir; 600 pikselden basık pencerede göz solda, söz sağdadır.

### Işıklı el ve beden

| Parça | Çizim |
|---|---|
| El | kemik çizgisi yok: elin yumuşak dış hattı, içinde avuçta en açık olan parıltı, parmak uçlarında küçük sıcak ışık. Hat elin boyunun (bilek, orta parmağın kökü) %2,7'si, en az 2 piksel; bilekte `#A98BFF`, uçlarda `#F4ECFF`. Dışarıda iki kat sönük mor ışıma. Bilek keskin bitmez, söner |
| Parmak ucu | `rgb(255 236 205)`, çapı elin boyunun %28'i, ortası dolu, çevresi sönük; avuca kapanan parmakta yok |
| Tutan el | baş ve işaret parmağının ucundaki ışık büyür, elin parıltısı artar (`parlak`) |
| Kapanan parmak | kendi ucunun ince hattı avucun üstünde görünür; üstte duran başparmak onları örter |
| Emin olunmayan el | aynı el, daha soluk (`soluk`) |
| Velmor'un eli | aynı el, koyu mor: `#6D3FE0`, `#A56BFF` |
| Beden, doğru yer | `#6FE3A4`; altında aynı renk, %20 saydam, 16 piksel daha kalın |
| Beden, yanlış yer | `#FF5D6C`, bir buçuk kat kalın; yanında bölgenin adı ve ne yapılacağı yazılı |
| Beden, emin olunmayan yer | `#DCD1FF`, %55 saydam, yarı kalınlıkta; yeşil ya da kırmızı olmaz |
| Baş | `#DCD1FF` boş halka |

El `isikli-el.ts` içindedir ve uygulamaya olduğu gibi kopyalanabilir: `isikliEl(g, noktalar, { parlak, soluk, bicim })`, kameranın 21 noktasını tuvalin biriminde alır. Kamera yokken `durus("open")` gibi on hazır duruş verir; oyun menüsündeki ve öğreten çizimlerdeki eller de böyle çizilir. `isikli-el.js` ondan üretilir, elle değiştirilmez. Beden için örnek: `spor.html` içindeki `beden`.

Işıma bulanıklıkla (`blur`, `shadowBlur`) değil, kalın saydam ikinci çizgiyle verilir.

**Sade hâl** (`{ sade: true }`): yalnızca dış hat ve kapanan parmakların çizgisi; ışıma, içteki parıltı ve uç ışıkları yok (`ekranlar/el-sade.png`, soldaki tam, öbürleri sade). Ekran kartı yokken, hafif çalışırken ya da son 30 karenin ortalaması 20 ms'yi aşınca kullanılır; bir kez geçilince ekran kapanana kadar öyle kalır ki el gidip gelmesin.

| İki el, kare başına (Edge, 1920 × 1080, işlemci tam doluyken) | Tam | Sade |
|---|---|---|
| Ekran kartıyla | 4,1-4,8 ms | 2,1-2,3 ms |
| Ekran kartı olmadan | 11-18 ms | 4,8-5,2 ms |

El çizilen tuval ekran kartında kalmalı: `willReadFrequently` verilmez, `getImageData` çağrılmaz.

Kaçınma'nın tanıtımındaki kişi de aynı ışıkla çizilir (`isikliKisi`): baş, omuzlar, yumuşak bir gülüş.
