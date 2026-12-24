# Analiz: kaldığım yer (24 Aralık 2026)

Jarvis'in kodu henüz değişmedi. Yalnızca ölçüm hazır.

## Ölçüm

`ana-liste.ts` (214 söz) üzerinde çalışılır. `sinama-liste.ts` (80 söz) ayrı tutulur: düzeltmeler bitene kadar ayrıntısına bakılmaz, yalnızca toplamı okunur. Sahte bilgisayar ve internet `duzen.ts` içindedir.

Çalıştırma: `OLCUM=<dosya> npx vitest run --dir tests anlama`. Sonuç o dosyanın sonuna yazılır. `SINAMA=1` ayrı listenin ayrıntısını da yazar. Test şu an yalnızca sayar, hata vermez; iş bitince alt sınır konacak.

| Başlangıç | Ana liste | Ayrı liste |
|---|---|---|
| günlük sohbet | 8/48 | 2/18 |
| bilgi soruları | 10/30 | 1/11 |
| komutlar | 14/25 | 6/10 |
| yarım ve yazım hatalı | 13/23 | 3/8 |
| önceki söze bağlı | 8/28 | 5/10 |
| birden çok istek | 0/18 | 0/7 |
| hafıza | 3/22 | 0/9 |
| hesap, tarih ve süre | 3/20 | 0/7 |
| **toplam** | **59/214 (%28)** | **17/80 (%21)** |

Kalanların çoğunda Jarvis "bilmiyorum" ya da "Şunu mu demek istediniz" der. Ana listede 19, ayrı listede 6 söze yanlış cevap verir ya da yanlış iş yapar.

## Bulunan yanlışlar

- "sesi kıs ve şarkıyı geç" yalnızca sesi kısar, "müziği durdur ve 10 dakika sonra haber ver" yalnızca sayacı kurar; kalanı söylemez.
- "saat kaç ve hava nasıl": "saat ve" adında bir yer arar (`askedAbout`, `world.ts`). "su kaç derecede kaynar" da hava sorusu sanılır.
- "sesi sonuna kadar aç" yalnızca sesi açar (unmute).
- "fotosentez ne demek" yemek önerir: `mend`, "demek" sözünü "yemek" diye düzeltir.
- "yapay zeka ne işe yarar" Jarvis'in kendi yardımını okur.
- "en sevdiğim renk mavi" gibi sözler hafızaya yazılmaz; "adım Ali" denince eski ad kalır.
- Claude bağlıyken yerelde cevaplanan sözler Claude'a bildirilmez (`brain.ts`): "Discord'u aç" sonrası "onu kapat" neyi kastettiğini bilemez. Koddan okundu, denenmedi.

## Sıradaki işler

1. Birden çok isteği parçalara ayırma. Her parça önce yapılmadan denenir (`effectOf`); anlaşılmayan parça söylenir. Mod tarifi ve "unutma ..." bölünmez.
2. Söylenen bilgiyi hafızaya alma, eskiyeni güncelleme, "unut". "Yarın" gibi günler tarihe çevrilir. Şifre ve kart numarası yazılmaz.
3. Sohbet: duygu ve olaylara uygun cevap, aynı kalıbı yinelememe, eksik sözde kısa soru ("Neyi açayım?") ve sıradaki sözle tamamlama.
4. Önceki söze bağlı: "kapat", "biraz daha", "geri al", "iptal et", "peki Almanya'nın", son önerinin konusu ve fragmanı.
5. Hesap (çok işlemli, yüzde, kök, birim), tarih ve saatle alarm ("sabah 7'de uyandır").
6. Bilgi soruları: Vikiveri'den başkent, nüfus, yükseklik, para birimi; olmazsa Vikipedi'nin ilgili cümlesi, kanıt yoksa cevap yok.
7. `brain.ts`: yereldeki konuşmayı yeni turda bildirme.
8. Kamera ve Ses ajanlarına öneri listesi (henüz hiçbir şey gönderilmedi).

## Öğrenilenler

- Vikipedi'de sorunun tamamını aramak işe yaramıyor ("Türkiye'nin başkenti neresi" ilgisiz savaş maddeleri getiriyor). Konuyu bulup (`prefixsearch`) içinden bakmak gerekiyor.
- Başlık araması yazım hatasını düzeltmiyor: "fransn" bir buz hokeyi oyuncusunu getirdi.
- Vikiveri, Türkiye ve Japonya için başkent, nüfus ve para birimini, Everest için yüksekliği içeriyor. Art arda çok istekte "too many requests" dönüyor: soru başına istek az tutulmalı. `www.wikidata.org` adresi `WORLD_HOSTS` listesine eklenmeli (`world.ts`, Kodlama'nın dosyası).
- Bu bilgisayarda (Ryzen 5 3500U, 10 GB bellek, 3,7 GB boş, işlemci %100) küçük dil modeli önermiyorum: yavaş kalır ve bilmediğini uydurur. Hız denenmedi, bu bir değerlendirme.
