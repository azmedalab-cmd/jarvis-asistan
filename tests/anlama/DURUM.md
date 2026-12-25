# Analiz: durum (24 Aralık 2026)

## Ölçüm

Dört söz listesi `npx vitest run --dir tests anlama` ile koşar; biri bozulursa test kırılır. `OLCUM=<dosya>` verilirse sayılar oraya da yazılır. Sahte bilgisayar ve internet `duzen.ts` içindedir.

| Liste | Başta | İlk karşılaşma | Düzeltmeden sonra |
|---|---|---|---|
| Ana liste (214) | 59 | - | 214 |
| Ayrı liste (80) | 17 | 65 | 80 |
| Tarafsız 1 (60, kodu görmeyen yazdı, elle sayıldı) | 21 | 27 | teste alınan 44 sözün 44'ü |
| Tarafsız 2 (50, kodu görmeyen yazdı, elle sayıldı) | - | 22 | teste alınan 24 sözün 24'ü |

Gerçek konuşmadaki başarıya en yakın sayı "ilk karşılaşma" sütunudur; son sütundaki sözler görülüp düzeltildi. Son düzeltmelerden sonra yeni bir tarafsız ölçüm yapılmadı.

## Kalan işler

1. Uygulamada deneme yapılmadı. Komutlar bilgisayarda gerçekten çalışır: derlemenin kopyasında `device:act` ve `shell.openExternal` kesilerek denenmeli.
2. `split.ts`, `ask.ts`, `chat.ts`, `casual` ve `share` için ayrı birim testleri.
3. Cevaplanamayanlar: "çitalar saatte kaç km koşar", "mavi balinanın kalbi ne kadar büyük" (Vikipedi girişinde kanıt bulunamayınca bilmiyorum der).
4. "Alarm kur yarın sabah" saat yerine süre soruyor.
5. Yeni bir tarafsız liste yazdırıp ilk karşılaşmayı ölçmek.
6. Kamera dosyaları henüz incelenmedi; Kamera ajanına öneri yok.

## Ses ajanına bulgular

`findFix` (`repair.ts`) şu yanlış benzetmeleri yapıyordu. Çoğu artık `local.ts`'te daha önce yakalanıyor, ama `repair.ts` değişmedi:

- "youtubeda lofi aç" → "YouTube'u aç"
- "fotoşopu aç" → "WhatsApp'ı aç"
- "müziği kapat" → "müziği başlat"
- "fragmanını aç" → "Gmail'i aç"
- "ingilizce elma ne demek" → "… ne yemek"

## Yerel dil modeli

Önerilmiyor: Ryzen 5 3500U ve 10 GB bellekte yavaş kalır, bilmediğini uydurur. Hızı denenmedi, bu bir değerlendirme.

## Atölye (2. tur)

| Ölçüm | İlk karşılaşma | Düzeltmeden sonra |
|---|---|---|
| Tarafsız 45 söz (kodu görmeyen yazdı) | 21 | 44; kalan "atölyeyi aç ve bana bir drone göster" yine doğru işi yapar |
| Tarafsız 40 şeyin 3D modeli | 22 | 31; kalan 9'un 7'sinde yakını sorulur, 2'sinde (Antikythera düzeneği, lahmacun) "bulamadım" denir |

Model "bulundu" sayılması, modelin adının aranan şeyle eşleşmesi demektir; görüntüleri tek tek bakılmadı. Düzeltmelerden sonra yeni bir tarafsız liste denenmedi.

Uygulamada denendi (güvenli kopya, yazarak): örnek motor, ayır, topla, sıfırla, parça sorma, Eyfel Kulesi ve motor anlatımı, "dur", bilgisayar modeli, yakın seçenekler. Denenmedi: gerçek mikrofon ve Jarvis sesi, kamera ve el, yeni model indirme.

Bilinen sınır: Jarvis konuşurken mikrofon kapalıdır; anlatım sesle değil, düğme, el ya da yazıyla kesilir.

## 3. tur: spor, oyun, boyama, duruş, Pilot, ekran, hatırlatma, özet (25 Aralık 2026)

| Ölçüm | İlk karşılaşma | Düzeltmeden sonra |
|---|---|---|
| Masaüstü sözleri, 1. liste (37) | 14 | 37 |
| Spor, oyun, boyama, duruş, 1. liste (84) | bu sözleri anlayan kod yoktu | 84 |
| Tarafsız 2. liste (106, kodu görmeyen yazdı) | 87 | 106; birinin beklenen cevabı değiştirildi: süren sporda "programda daha hangi hareketler var" kalanı söyler |

Gerçek konuşmaya en yakın sayı 106'da 87'dir. 227 sözün hepsi `tur3.json` içindedir, `tests/tur3.test.ts` denetler. Düzeltmelerden sonra yeni bir tarafsız liste denenmedi.

Uygulamada denendi (güvenli kopya, yazarak, kamera kapalı): spor, oyun, boyama, duruş sözleri; Groq anahtarını girme, cevap, sınır dolması ve silme (sahte sunucuyla). Denenmedi: gerçek mikrofon, Jarvis'in sesi, kamera açıkken tekrar sayma ve hoca sözleri, gerçek Groq anahtarı; Pilot ve ekran okuma sahte cevapla denendi.
