# Velmor'un canlı sahnesi

`../canli.html` çift tıklayınca tarayıcıda açılır: üstteki düğmeler hâlleri değiştirir, göz fareyi izler, alttaki kapılar gözün içinden geçirir, H tuşu düğmeleri gizler. Kaynak buradadır; değiştirince `node design/canli/yap.mjs`, tip denetimi `npx tsc -p design/canli`. Bütün hâllerin kısa videosu `../velmor-canli.mp4` (büyük olduğu için git'e girmez), resimleri `../canli.png`.

## Uygulamaya taşırken

`velmor.ts`, `look.ts`, `life.ts`, `lids.ts`, `paint.ts`, `dust.ts`, `shaders.ts` olduğu gibi `src/` içine gider; başka hiçbir şeye bağlı değildir. `sayfa.ts`, `sayfa.html` ve `yap.mjs` yalnızca denemedir. Tek bir `<canvas>` ister, yazı ve düğmeler üstünde HTML olarak durur.

| Kol | Ne |
|---|---|
| `mood` | `off`, `lost`, `waiting`, `hearing`, `thinking`, `speaking` (`assistant.ts` içindeki `Phase` ile aynı adlar) ve `error`. Geçiş kendiliğinden yumuşaktır |
| `level` | 0-1 ses gücü; dinlerken kullanıcının, konuşurken Velmor'un sesi |
| `look(x, y)`, `lookAt(px, py)`, `lookAway()` | Bakılacak yer (-1..1 ya da tuvaldeki piksel). Kamera kullanıcının yerini `look` ile verir; kişi gidince `lookAway` |
| `open()` | Açılış, 2,7 sn. Kimseyi bekletmez: yazılar ve düğmeler hemen gösterilebilir |
| `enter()`, `leave()` | Gözün içinden geçiş (1,05 ve 0,95 sn). `enter` bitince öbür ekran gösterilir; arkada ışıklar ve tozlar sürer |
| `pace` | `document.body.dataset.pace`: `light` saniyede ~12 kare, `game` son karede durur |
| `calm` | Az hareket. Verilmezse Windows'un ayarına uyar; yalnızca renk ve kapak geçişleri kalır |
| `stop()`, `start()`, `dispose()` | Durdurma, sürdürme, belleği boşaltma |

WebGL2 yoksa `createVelmor` `null` döner; o zaman `ana-ekran.png` gibi durağan bir göz gösterilmeli.

## Bozulmaması gerekenler

- **Koyuluk:** kutup ışığının ortalaması kesinleşen taslakla aynıdır (`shaders.ts`, `POWER`). Işık bir yerde kısa süre parlayabilir, ortalama yükselmez.
- **Altın yalnızca gözdedir.** Tozlar ancak irise varırken altına döner. Kırmızı yalnızca hatada.
- **Resimler işlemcide çizilir** (`paint.ts`, `willReadFrequently`): ekran kartında çizilince tarayıcı ~270 MB fazladan bellek ayırıp bırakmıyordu.
- **Gölgelendiriciler beklenmeden derlenir** (`prepare`): durumları hemen sorulursa ilk açılışta arayüz bir saniyeden uzun donuyordu.
- **Sakinken 30 kare** (`QUIET_AFTER`): 12 saniye bekleme hâlinde kalınca; göz kıpırdadığı anda yine 60.
- Yetişemeyince tuval ve toz sayısı küçülür (`QUALITY`), yoğunluk geçince geri büyür.
- Pencere gizliyken hiçbir şey çalışmaz.

## Ölçüm (25 Aralık 2026)

Ryzen 5 3500U, Vega 8, 1920x1080, Electron, tam ekran. Ölçüm sırasında bilgisayarda başka işler de sürüyordu.

| | Kare/sn | Geciken kare | Ekran kartı, kare başına | İşlemci, bir çekirdeğin yüzdesi |
|---|---|---|---|---|
| Durgun sayfa | - | - | - | 9 |
| Bekleme | 60 | 0 | 1,2 ms | 47-56 |
| Bekleme, sakin | ~34 | 0 | 1,6 ms | 32 |
| Dinleme | 60 | 0 | 1,6 ms | 46 |
| Düşünme | 60 | 0 | 1,7 ms | 46 |
| Konuşma | 60 | 0 | 1,2 ms | 49-54 |
| Giriş ve çıkış | 60 | 0 | 1,3 ms | 60 |
| Açılış | 60 | 0 | 1,2 ms | 66 |
| Hafif çalışma | ~12 | - | 1,2 ms | 16 |
| Pencere gizli | 0 | - | - | - |

Yüzde, uygulamanın bütün süreçlerinin toplamıdır; işlemcinin sekiz iş parçacığı vardır, yani 48 bütün işlemcinin %6'sı eder. Bellek: ekran kartı süreci boş sayfada 34-43 MB, sahneyle 177 MB.
