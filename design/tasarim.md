# Velmor tasarım notu

Kullanıcının seçtikleri: logo 1 (altın V'li mor göz), ana ekranda ilk taslaktaki altın irisli göz, siyaha yakın mor zemin (`koyuluk.png` içindeki 1 ile 2'nin ortası). Logo gözü ile ana ekrandaki göz bilerek farklıdır.

En önemli iki şey Velmor'un hareketi ve kamerasıdır. Arka planda çok hareket olsun; ama göz her zaman en parlak ve en dikkat çeken yer kalsın.

## Renkler

| Yer | Değer |
|---|---|
| Zemin | `#05020B` |
| Kutup ışığı (tek renk, değişen saydamlığı) | `rgb(128 48 255)`, ekrandaki en parlak yeri aşağı yukarı `rgb(35 13 72)` |
| Parıltı | ışığın renginin beyaza karışmışı, ışıması `#8B5CF6`; modda `--mod-isik` |
| Kapak çizgisi | `#6A3FD8` → `#D9CDFF` → `#8B5CF6`; kıvrım `#9E74FF`, alt `#C4B2FA` |
| Göz akı | `#6B40D6` → `#43249A` → `#1D1046` |
| Altın (iris, ana düğme) | `#F2C566`; iriste `#FFE9B4` → `#F2C566` → `#B87A2A` → `#3B1E3F` |
| Altının üstündeki yazı ve simge | `#2A1C05` |
| Yazı | `#F1ECFF`; ikincil `#CFC4F0`; ipucu `#BDB0E2` |
| Simge | `#B9A4F5` |
| Kutu zemini ve kenarı | `rgb(24 10 54 / .78)`, `rgb(185 164 245 / .36)` |

Altın yalnızca göz ve ana düğmededir. Kırmızı ve yeşil yalnızca yanlış ve doğru içindir. Mod açık değilken arka plan yalnızca mordur, mavi yoktur.

Yazı tipi: Velmor'un sözleri `Sitka Display`, öbür her şey `Segoe UI Variable`. Sitka telefonda yoktur; orada yedek olarak Georgia ve serif gelir. Kesin telefon yazısı ekran tasarımında seçilecek.

## Koyuluk

`ana-ekran.html` içinde `KOYULUK = { guc: 1.3, us: 3.2 }`. `guc` ışığın gücü, `us` büyüdükçe yalnızca ışığın tepeleri kalır. Ölçülen ortalama, iki seçeneğin ortalamasıyla aynıdır. Hareket ederken de genel parlaklık bunun belirgin üstüne çıkmasın.

`#kum` katmanı koyu geçişlerde renk basamaklarını gizler, kaldırılmamalı.

## Mod açıkken

Resmi: `modlar.png`. Düzen, koyuluk, mor göz ve altın iris hiç değişmez. Moda göre yalnızca üç şey değişir: kutup ışığının rengi (parıltılar da ona uyar), gözün hâli ve yazı.

Karşılama yazısının yerine modun adı, kısa bir cümle, ne zamandır açık olduğu ve "Modu bitir" düğmesi gelir. Düğme açık lavantadır (`#DCD1FF`, yazısı `#1B0D3A`); altın mikrofonda kalır.

| Mod | Işık | guc | kapak | bebek |
|---|---|---|---|---|
| Oyun | mor-pembe `rgb(226 44 236)` | 0,95 | 0 | 1,25 |
| Film | kehribar `rgb(255 138 38)` | 0,6 | 0,42 | 1,1 |
| Developer | mavi `rgb(38 112 255)` | 0,95 | 0,12 | 0,7 |
| Yemek | turkuaz `rgb(24 196 222)` | 0,8 | 0,24 | 1 |
| Rengi seçilmemiş mod | mor `rgb(128 48 255)` | 1 | 0 | 1 |

`guc`, `KOYULUK.guc` ile çarpılır: açık renkler göze daha parlak geldiği için kısılır.

**Kullanıcının kendi modları:** Mod eklerken renk, hazır renklerden seçilir: mor, mor-pembe, kehribar, mavi, turkuaz. Serbest renk kutusu yoktur; böylece her mod aynı koyulukta kalır ve yazılar okunur. Kırmızı ve yeşil listede olmaz. Seçilmezse mor kullanılır. Gözün hâli de üç seçenektir: dikkatli (0 / 1,25), odaklı (0,12 / 0,7), rahat (0,24 / 1). Listeye yeni renk eklenirse `guc` değeri öbürleriyle yan yana bakılarak ayarlanır.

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
| `#goz-isik` | yansıma | bakışın üçte biri kadar kendiliğinden kayar |
| `#goz-kapak-golge` | üst kapağın gölgesi | `velmor.kapak` ile iner |
| `#kapak-kivrim`, `#kapak-ust`, `#kapak-alt` | kapak çizgileri (SVG) | `velmor.kapak` |
| `#yazilar` › `#ust-cubuk`, `#soz`, `#komut` (`#mikrofon`), `#kapilar` | yazılar ve düğmeler | her biri ayrı |

## Gözün kolları

- `velmor.kapak(t)`: 0 açık, 1 kapalı. Kırpma, uykulu bakış ve gülümseme bundan yapılır.
- `velmor.bak(x, y)`: piksel; en çok ±70 ve ±26. Kamera kullanıcıyı gördüğünde göz buradan izler.
- `velmor.bebek(k)`: 0,7 ile 1,3 arası; dinlerken büyür.

Tarayıcıda denemek için: `ana-ekran.html?kapak=0.5&bak=45,8&bebek=1.2`, modlar için `?mod=oyun`

## Uygulamaya konurken

- Perdeler ve göz akı bir kez çizilir. Hareket `transform` ve `opacity` ile yapılırsa ekran kartı yeter; tuvali her karede yeniden çizmek kasar. `velmor.kapak` yolu yeniden hesaplar, yalnızca kırparken çağrılmalı.
- `document.body.dataset.pace` "full" değilken hareket durur ya da yavaşlar; `prefers-reduced-motion` açıkken durur.
- Taslağın hareketli hâlinin hızı henüz ölçülmedi.
- Taslak 1440x900 içindir; küçük pencere ve telefon düzeni ekran tasarımında yapılacak.
- Simgeler `ikon/` içindedir. Tepside `icon-16.png` (ölçekli ekranda 20, 24, 32) kullanılmalı; büyük simge 16'ya küçültülünce V zayıf kalır.
