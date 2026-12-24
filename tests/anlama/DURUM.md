# Analiz: durum (24 Aralık 2026)

## Ölçüm

Dört söz listesi `npx vitest run --dir tests anlama` ile koşar; biri bozulursa test kırılır. `OLCUM=<dosya>` verilirse sayılar oraya da yazılır. Sahte bilgisayar ve internet `duzen.ts` içindedir.

| Liste | Başta | İlk karşılaşma | Düzeltmeden sonra |
|---|---|---|---|
| Ana liste (214) | 59 | - | 214 |
| Ayrı liste (80) | 17 | 65 | 80 |
| Tarafsız 1 (60, kodu görmeyen yazdı, elle sayıldı) | 21 | 27 | teste alınan 44 sözün 44'ü |
| Tarafsız 2 (50, kodu görmeyen yazdı, elle sayıldı) | - | 22 | kalıcı teste eklenmedi |

Gerçek konuşmadaki başarıya en yakın sayı "ilk karşılaşma" sütunudur; son sütundaki sözler görülüp düzeltildi. Son düzeltmelerden sonra yeni bir tarafsız ölçüm yapılmadı.

## Kalan işler

1. Uygulamada deneme yapılmadı. Komutlar bilgisayarda gerçekten çalışır: derlemenin kopyasında `device:act` ve `shell.openExternal` kesilerek denenmeli.
2. Tarafsız 2'nin sözlerini `tarafsiz-liste.ts`'e eklemek; `split.ts`, `ask.ts`, `chat.ts`, `casual` ve `share` için ayrı birim testleri.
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
