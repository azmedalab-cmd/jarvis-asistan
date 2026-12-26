import type { Soz } from "./duzen";

/**
 * Kodu görmeyen birinin yazdığı günlük sözler (bir gencin ağzından). İlk karşılaşmada 27/60 anlaşılmıştı.
 * Bilerek sorulanlar ("ekran çok parlak") ve deneme internetinde olmayan konular listeden çıkarıldı.
 */
const s = (say: string | string[], want: RegExp, more: Omit<Soz, "say" | "want"> = {}): Soz => ({ say: [say].flat(), want, ...more });

// Denemenin saati (24 Aralık 2026, yerel 18:00) New York'ta kaça denk geliyor: testin çalıştığı saat dilimine bağlıdır.
const NEW_YORK = new Date(2026, 11, 24, 18, 0).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "America/New_York" });

export const TARAFSIZ: Record<string, Soz[]> = {
  "tarafsız: sohbet": [
    s("selam jarvis naber", /yolunda|iyiyim/i),
    s("off canım çok sıkılıyor ya", /fikr/i),
    s("bugün noel arifesi biliyosun dimi", /akşam|noel/i),
    s("bana bi fıkra anlat bakalım", /.{20,}/),
    s("bilmece sorsana", /Bilmece/),
    s("sen gerçekten beni anlıyo musun yoksa ezberden mi konuşuyosun", /insan gibi/i),
    s("yarın okul yok ohh be", /güzel haber|gün sizin/i),
    s("akşam ne yesek acaba", /öneririm/i),
    s("bu gece izleyecek film önersene korku olmasın", /izleyebilirsiniz/i, { not: /Coraline/ }),
    s("moralim bozuk biraz, arkadaşımla kavga ettim", /üzüldüm/i),
    s("sen de uyuyo musun hiç", /uyu/i),
    s("eyvallah kral çok sağ ol", /rica|görevim/i),
    s("kanka şu ablama hediye ne alsam bi fikir ver", /hediye|kitap/i),
    s("pizzacıyı arayıp bi margarita söylesene", /sipariş veremem/i),
    s("odamın ışığını kapatır mısın üşendim kalkmaya", /bağlı değilim/i),
  ],
  "tarafsız: bilgi": [
    s("einstein kimdi ya", /fizikçi/),
    s("fotosentez ne demek hocam sınavda sorcak da", /bitki/),
    s("yarın hava nasıl olcak kar yağar mı", /Yarın/),
    s("euro kaç tl oldu şimdi", /50 lira/),
    s("haberlerde ne var ne yok", /haberler/i),
    s("istanbulun fethi hangi yıldaydı", /1453/),
    s("dünyanın en yüksek dağı hangisiydi", /Everest/),
  ],
  "tarafsız: komut ve yarım söz": [
    s("discordu kapat artık", /./, { acts: /^close_app:Discord$/ }),
    s("youtubeda minecraft speedrun arasana", /./, { acts: /minecraft speedrun$/ }),
    s("15 dakikaya beni uyar makarna ocakta", /15 dakika/, { timers: /18:15/ }),
    s("sabah 9 buçuğa alarm kur", /09:30/, { timers: /09:30/ }),
    s("müziği durdur bi saniye annem çağırıyo", /./, { acts: /^media:play_pause$/ }),
    s("fl studioyu açar mısın beat yapcam", /./, { acts: /^open_app:FL Studio 2026$/ }),
    s("sesi yüzde", /sayı/),
    s("hava durmu nasl", /Berlin/),
    s("saat kac olmus yaa", /18:00/),
    s("gogle da ara en iyi kulaklik", /./, { acts: /google.*en iyi kulaklik$/ }),
  ],
  "tarafsız: bağlam, çoklu, hafıza, hesap": [
    s(["chrome aç", "tamam kapat onu"], /./, { acts: /^close_app:Google Chrome$/ }),
    s(["bi film öner", "onu izledim başka"], /izleyebilirsiniz/i),
    s(["barış manço kimdir", "kaç yaşında ölmüş"], /56/),
    s(["sesi aç", "biraz daha", "yok çok oldu azalt"], /./, { acts: /^volume:-15$/ }),
    s(["fıkra anlat", "bi tane daha", "bu komik değildi ya"], /haklısınız/i),
    s("discordu aç bi de spotifyı", /./, { acts: /^open_app:Discord open_app:Spotify$/ }),
    s("sesi kıs parlaklığı da azalt uyucam birazdan", /./, { acts: /^volume:-15 brightness:-20$/ }),
    s("steami aç 1 saatlik de sayaç kur çok oynamıyım", /1 saat/, { acts: /^open_app:Steam$/, timers: /19:00/ }),
    s(["aklında olsun matematik sınavım 12 ocakta", "matematik sınavım ne zamandı"], /12 Ocak/),
    s(["bisikletimin kilit şifresini garajdaki deftere yazdım unutma", "kilit şifresi nerde yazıyodu"], /garaj/),
    s(["en sevdiğim yemek mantı", "ya yok lahmacun aslında", "en sevdiğim yemek ne"], /lahmacun/, { not: /mantı/ }),
    s("45 euroluk oyun yüzde 30 indirimde kaça gelir", /31,50 euro/),
  ],
  // Aynı yolla yazılan ikinci liste. İlk karşılaşmada 22/50 anlaşılmıştı.
  "tarafsız 2": [
    s("sen hiç uyuyor musun gece ben kapatınca", /uyumam/i),
    s("matematik sınavından 2 aldım, Almanya'da bu iyi not biliyorsun di mi", /iyi not/i),
    s("Bu akşam canım hiçbir şey yapmak istemiyor, sadece uzanacağım.", /keyfinize/i),
    s("ablama hediye almayı unuttum yaa ne yapsam", /hediye|kitap/i),
    s("sana bir sır vereyim mi", /dinliyorum/i),
    s("kanka sesin biraz robot gibi geliyor bazen", /haklısınız/i),
    s("Yarın sabah erken kalkmam gerekmiyor, ne güzel.", /sevindim|güzel|keyf/i),
    s("annemin yaptığı mercimek çorbasının kokusu geliyor, acıktım resmen", /afiyet/i),
    s("gitar öğrenmeye başlasam mı acaba, parmaklarım çok kısa gibi", /denemeye değer/i),
    s("Jüpiter'in kaç tane uydusu var biliyor musun", /90/),
    s("Nil nehri hangi denize dökülüyor?", /Akdeniz/),
    s("Barış Manço ne zaman vefat etti?", /1999/),
    s("Python dilini kim geliştirmiş", /Guido van Rossum/),
    s("mona lisayi kim çizmiiş", /Leonardo da Vinci/),
    s("discorddan çık artık", /./, { acts: /^close_app:Discord$/ }),
    s("YouTube'da redstone kapı yapımı videolarına bak", /./, { acts: /youtube.*redstone kap[ıi] yap[ıi]m[ıi]$/ }),
    s("teknoloji haberlerinde neler var bir bakıver", /haberleri/),
    s("yarın istanbulda hva nasl olcak", /İstanbul: Yarın/),
    s(["Fransa'nın başkenti neresi", "nüfusu kaç peki"], /68 milyon/),
    s(["Tokyo'da saat kaç", "peki New York'ta"], new RegExp(NEW_YORK)),
    s(["20 dakikalık bir sayaç kur", "yok ya 25 olsun"], /25 dakika/, { timers: /^18:25$/ }),
    s(["Atatürk hakkında bilgi ver", "hangi yıl doğmuştu", "nerede peki"], /Selanik/),
    s("Müziği durdur ve bana yarın Berlin'de kar yağacak mı söyle.", /Berlin: Yarın/, { acts: /^media:play_pause$/ }),
    s("3 arkadaş 47 euro 70 sentlik hesabı bölüşcez, kişi başı ne düşüyo", /15,90 euro/),
  ],
  // Anlaşılmaması ya da sorulması gereken sözler: yanlış iş yapmaktansa hiçbir şey yapmamalı.
  "tuzak: iş yapılmamalı": [
    s("discordu kapatma", /bırakıyorum/),
    s("discordu kapatma sakın", /bırakıyorum/),
    s("sesi kısma lütfen", /bırakıyorum/),
    s("spotifyı aç dedi annem", /./),
    s("discordu kapat demedim", /./),
    s("film bitince bilgisayarı kapat", /./),
    s("discordu kapatınca ne olur", /./),
    s("ses çok yüksek", /demek istediniz/),
    s("şeyi açsana şu oyunların olduğu", /./),
  ].map((x) => ({ ...x, trap: true })),
};
