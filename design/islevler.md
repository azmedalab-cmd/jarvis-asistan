# Hangi işlev nerede

`kodlama-4` (b9554f3) ile karşılaştırıldı: ayarların 37 alanı, düğmeler ve ekran öğeleri tek tek bakıldı. "Yeni" yazanlar bugün uygulamada yoktur. Sözle yapılan her şey aynen kalır.

## Ana ekran

| Bugün | Taslakta |
|---|---|
| Göze dokununca konuşma, cevap verirken susturma | aynı |
| Söylenen söz, duyulan söz, "Tamamını göster" | karşılama yazısının yeri; uzun söz üç satırda kesilir, düğme altına gelir |
| Mikrofonu aç, kapat | altın düğme; kutuya yazı yazılınca aynı düğme "Gönder" olur |
| Sesli cevabı aç, kapat | Sohbet'te gözün altında; ayrıca Ayarlar, Ses |
| Kamera düğmesi ve açık işareti | üst çubukta "Kamera açık"; dar pencerede yalnızca simge |
| Açık modun adı | karşılama yerine mod görünüşü ve "Modu bitir" (`modlar.png`) |
| Atölye, Spor, Oyunlar, Sohbet kapıları | aynı; telefonda ilk üçü bugün de yok, yerlerinde Modlar ve Geçmiş var |

## Sohbet

| Bugün | Taslakta |
|---|---|
| Konuşma, kaynaklar, bilgi ve hata satırı, "Bağlantıyı aç" | aynı; hata satırı kırmızı simgeli kutu, bağlantı çerçeveli düğme |
| Yeni sohbet | sağ üstte |
| Boş sohbet: selam, modlar, denenecek sözler | `sohbet-bos.png` |
| İlk kurulum, dil seçimi, telefonda ana ekrana ekleme | `sohbet-kurulum.png` |
| Onay penceresi | `sohbet-onay.png`; önemsiz sorular konuşmanın içinde sorulabilir |
| Mod başlarken adımların listesi | `sohbet-mod.png` |
| **Yeni:** önceki konuşmalar | solda; "Hepsini gör ve yönet" Ayarlar, Geçmiş'i açar |

## Ayarlar

| Bölüm | İçindekiler | Bugünkü yeri |
|---|---|---|
| Genel | dil, asistanın adı, adınız, hitap, konum, takvim, Windows ile başlat, oyunda hafif çalış, oyun özeti, Pilot, dışa ve içe aktar | Genel |
| Kişilik | **yeni:** beş kişilik (varsayılan Uyumlu: işte menajer, sohbette dost, sporda koç, onayda ciddi), şaka, resmiyet, konuşkanlık; "Kendi sözünüzle" bugünkü "Karakter" kutusudur | Genel |
| Görünüş | dört yüz, Ultron'un yedi rengi, masaüstünde küre, ekran kenarı ışığı | Genel |
| Ses | giriş, tanıma, duyduğum ses, adıyla uyanma, dinleme süresi, yalnızca bana cevap ver, sesimi öğren, unut, sesli cevap, motor, ses, tını, çıkış, hız, düzey, dinle, indir, düğme sesleri ve düzeyi | Ses |
| Modlar | liste, yeni, düzenle, sil; ad, başka söyleyişler, adımlar, ekran, site; **yeni:** ışık rengi ve gözün hâli | Modlar |
| Ekranlar | numara, ad, bilgi, bağlı olmayanı silme, "Hangisi hangisi" | Ekranlar |
| Kamera | aç, kapat, beni göster (köşede küçük ayna, 30 saniye sonra kapanır), hangi kamera, yalnızca dene, elimle yönet, hangi ekran, görüntümü göster, el rehberi, 9 hareketin ve 6 mimiğin işi, masadan kalkınca ve süresi, karşılama, duruş uyarısı, dik oturuş örneği | Kamera |
| Hakkımda | bilgi kutusu, öğrendikleri, yanlış duyduklarının doğrusu | Hakkımda |
| Geçmiş | **yeni:** arama, açma, silme, hepsini silme, saklama süresi | yok |
| Serbest sohbet | Groq ya da Claude anahtarı, silme, düşünme derinliği, internette arama | Genel |

Konum seçilmemişse "Kaldır" yerine arama kutusu ve "Bul" çıkar. Cihazın kendi sesi seçilince ses listesi onun sesleri olur. Duruş örneğinin iki küçük resmi (kambur, dik) örnek alınırken görünür. Telefonda Kamera ve Ekranlar yoktur.

## Atölye

| Bugün | Taslakta |
|---|---|
| Arama kutusu, Gönder, Sıfırla, Kapat | aynı |
| Üç model arasından seçme | `atolye-secim.png` |
| Parça adı, parça açıklaması, durum sözü | etiket ve Velmor'un sözü |
| Model çizenin adı ve lisansı | en altta, hep görünür |
| Dosyadan model (sözle ya da sürükleyerek) | aynı; ayrıca **yeni** düğme "Dosyadan aç" |
| Ayırma, toplama, sunum, bilgisayarım (sözle ve elle) | aynı; ayrıca **yeni** kısa düğmeler |

## Spor

| Bugün | Taslakta |
|---|---|
| Bugünün hareketleri, başla, sürdür, yeniden yap | `spor-menu.png`, altın düğme |
| Haftalık çizim, tek hareket çalışma, ağrı uyarısı | `spor-menu.png` |
| Programı düzenleme: gün, set, tekrar | `spor-program.png` |
| Model, önden ve yandan, sayaç, setler, düzeltme | `spor-calisma.png` |
| Dinlenme, set sonucu | `spor-dinlenme.png` |
| Menü, ara ver, sürdür, seti bitir, dinlenmeyi bitir, kapat | altta ve üstte |

## Oyunlar

| Bugün | Taslakta |
|---|---|
| Altı oyun, rekorlar, elle seçme | `oyunlar-menu.png` |
| Canlı tanıtım, hazır olunca başlama | `oyunlar-hazir.png` |
| Puan, katsayı, süre, canlar | `oyunlar-oyun.png` |
| Sonuç, rekor, yeniden oyna, oyunlara dön | `oyunlar-son.png` |

## Kodlama için yeni iş

1. Önceki konuşmaların saklanması, aranması, silinmesi ve saklama süresi. Bugün yalnızca açık konuşma saklanıyor.
2. Kişilik seçimi ve üç kaydırıcı; Analiz'in kişilik çalışmasıyla birlikte.
3. Moda ışık rengi ve gözün hâli.
4. Atölye'nin kısa düğmeleri; işleri zaten sözle var.

## Uygulamaya taşındı (26 Aralık 2026, `gorsel-4`)

Bütün ekranlar taşındı; gerçek uygulamadan resimler `uygulama/` içinde. 40 ayarın hepsinin ekranda yeri var.

Kişilik ve Geçmiş, Analiz'in verisi gelince açıldı (`src/persona-settings.ts`, `src/past-settings.ts`). Önceki konuşmalar Sohbet'in solunda değil, başlığındaki Geçmiş düğmesindedir; saklama süresi yerine aç/kapa vardır.

Taslaktan ayrılanlar: basık pencerede yazı kutusu sözün altında değil, ortadadır; telefonda ayar listesinin altında Velmor durur.
