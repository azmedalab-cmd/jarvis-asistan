# Velmor tasarım notu

Kullanıcının seçtikleri: logo 1 (altın V'li mor göz), ana ekranda ilk taslaktaki altın irisli göz, siyaha yakın mor zemin (`koyuluk.png` içindeki 1 ile 2'nin ortası). Logo gözü ile ana ekrandaki göz bilerek farklıdır.

En önemli iki şey Velmor'un hareketi ve kamerasıdır. Arka planda çok hareket olsun; ama göz her zaman en parlak ve en dikkat çeken yer kalsın.

## Renkler

| Yer | Değer |
|---|---|
| Zemin | `#05020B` |
| Kutup ışığı (tek renk, değişen saydamlığı) | `rgb(128 48 255)`, ekrandaki en parlak yeri aşağı yukarı `rgb(35 13 72)` |
| Parıltı | `#C9B4FF`, ışıması `#8B5CF6` |
| Kapak çizgisi | `#6A3FD8` → `#D9CDFF` → `#8B5CF6`; kıvrım `#9E74FF`, alt `#C4B2FA` |
| Göz akı | `#6B40D6` → `#43249A` → `#1D1046` |
| Altın (iris, ana düğme) | `#F2C566`; iriste `#FFE9B4` → `#F2C566` → `#B87A2A` → `#3B1E3F` |
| Altının üstündeki yazı ve simge | `#2A1C05` |
| Yazı | `#F1ECFF`; ikincil `#CFC4F0`; ipucu `#BDB0E2` |
| Simge | `#B9A4F5` |
| Kutu zemini ve kenarı | `rgb(24 10 54 / .78)`, `rgb(185 164 245 / .36)` |

Altın yalnızca göz ve ana düğmededir. Kırmızı ve yeşil yalnızca yanlış ve doğru içindir. Arka planda mavi yoktur.

Yazı tipi: Velmor'un sözleri `Sitka Display`, öbür her şey `Segoe UI Variable`. Sitka telefonda yoktur; orada yedek olarak Georgia ve serif gelir. Kesin telefon yazısı ekran tasarımında seçilecek.

## Koyuluk

`ana-ekran.html` içinde `KOYULUK = { guc: 1.3, us: 3.2 }`. `guc` ışığın gücü, `us` büyüdükçe yalnızca ışığın tepeleri kalır. Ölçülen ortalama, iki seçeneğin ortalamasıyla aynıdır. Hareket ederken de genel parlaklık bunun belirgin üstüne çıkmasın.

`#kum` katmanı koyu geçişlerde renk basamaklarını gizler, kaldırılmamalı.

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

Tarayıcıda denemek için: `ana-ekran.html?kapak=0.5&bak=45,8&bebek=1.2`

## Uygulamaya konurken

- Perdeler ve göz akı bir kez çizilir. Hareket `transform` ve `opacity` ile yapılırsa ekran kartı yeter; tuvali her karede yeniden çizmek kasar. `velmor.kapak` yolu yeniden hesaplar, yalnızca kırparken çağrılmalı.
- `document.body.dataset.pace` "full" değilken hareket durur ya da yavaşlar; `prefers-reduced-motion` açıkken durur.
- Taslağın hareketli hâlinin hızı henüz ölçülmedi.
- Taslak 1440x900 içindir; küçük pencere ve telefon düzeni ekran tasarımında yapılacak.
- Simgeler `ikon/` içindedir. Tepside `icon-16.png` (ölçekli ekranda 20, 24, 32) kullanılmalı; büyük simge 16'ya küçültülünce V zayıf kalır.
