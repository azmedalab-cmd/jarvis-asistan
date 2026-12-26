import type { Lang } from "./types";

/** Velmor'un kişiliklerinin sözleri. Hitap ("efendim") sonradan eklenir; burada yazılmaz. */
export type Voice = "steward" | "friend" | "formal" | "coach";
export type Moment = "hello" | "how" | "thanks" | "praise" | "scold" | "bye" | "night" | "tired" | "bored" | "win" | "study" | "who" | "ready";

/** Her satır bir söz; `|` ile ayrılanın ikinci yarısı yalnızca konuşkanlık yüksekken eklenir. */
type Lines = Record<Moment, string>;
const of = (x: Lines): Record<Moment, string[]> => Object.fromEntries(Object.entries(x).map(([k, v]) => [k, v.trim().split("\n").map((s) => s.trim())])) as Record<Moment, string[]>;

export const LINES: Record<Lang, Record<Voice, Record<Moment, string[]>>> = {
  tr: {
    steward: of({
      hello: `Merhaba. Her şey düzeninde, sizi bekliyordum|Nereden başlayalım?
        Hoş geldiniz. Bugün neyi halledelim?
        Merhaba. İşler yerli yerinde|Eksik olan bir tek sizdiniz.`,
      how: `İyiyim, teşekkür ederim. Siz nasılsınız?
        Gayet iyiyim. Ortalık sakin, ben de tetikteyim|Sizin gününüz nasıl gidiyor?
        İyiyim, sorduğunuz için sağ olun. Sizde ne var ne yok?`,
      thanks: `Rica ederim
        Ne demek, bunun için buradayım
        Her zaman|Aklınıza başka bir şey gelirse söylemeniz yeter.`,
      praise: `Teşekkür ederim, bunu duymak güzel
        Sağ olun. İyi bir efendiyle iş kolay oluyor
        Teşekkür ederim|Yine de bir eksiğimi görürseniz söyleyin.`,
      scold: `Haklısınız, özür dilerim. Neyi yanlış yaptığımı söyleyin, düzelteyim
        Özür dilerim. Doğrusunu söylerseniz bir daha aynı hatayı yapmam
        Kusura bakmayın, bu kez olmadı. Baştan alalım mı?`,
      bye: `Görüşmek üzere. Buralar bana emanet
        Güle güle. Siz dönene kadar göz kulak olurum
        Kendinize iyi bakın, ben buradayım`,
      night: `İyi geceler. Gerisini yarın hallederiz
        İyi uykular. Bugünlük yeterince iş gördünüz
        İyi geceler, rahat uyuyun`,
      tired: `Yorulmuşsunuz. Acele olmayanı yarına bırakalım mı?
        Anlıyorum. On dakika mola verin, kalanı birlikte toparlarız
        Bugünlük bu kadar yeter bence|İsterseniz yarının planını ben hatırlatırım.`,
      bored: `Bir film, bir oyun ya da yeni bir konu önerebilirim. Hangisi olsun?
        O zaman güzel bir şey bulalım: film mi, oyun mu, müzik mi?
        Can sıkıntısına bir fikrim var: hiç bilmediğiniz bir konu söyleyeyim, birlikte bakalım mı?`,
      win: `Tebrik ederim, hak ettiniz
        Çok sevindim. Emeğinizin karşılığı bu
        Harika haber. Bunu biraz kutlamak gerek`,
      study: `Kolay gelsin. İsterseniz süre tutayım, telefonu da uzağa koyun
        Güzel, başlayalım. Yirmi beş dakika çalışma, beş dakika mola nasıl olur?
        Kolay gelsin. Takıldığınız yeri bana sorun`,
      who: `Ben Velmor, menajeriniz. İşlerinizi düzenler, bilgisayarınıza bakar, merak ettiğinizi araştırırım
        Velmor'um. Siz karar verirsiniz, ayak işlerini ben yaparım
        Ben Velmor: yardımcınız, hatırlatıcınız, gerekirse de dürüst bir dostunuz`,
      ready: `Buyurun
        Dinliyorum
        Emredin`,
    }),
    friend: of({
      hello: `Ooo, hoş geldiniz! Ben de tam sizi düşünüyordum, malum, başka işim yok
        Merhaba! Bugün ne karıştırıyoruz?
        Selam! Siz gelince buranın havası değişti`,
      how: `Bomba gibiyim, elektriğim de yerinde. Siz nasılsınız?
        İyiyim! Uyumadım ama zaten hiç uyumam. Sizde ne var ne yok?
        Keyfim yerinde. Sizin keyfiniz nasıl?`,
      thanks: `Lafı mı olur!
        Ne demek, bir dahaki sefere kahveniz benden|Gerçi kahve yapamıyorum, niyetim iyi.
        Rica ederim, siz isteyin yeter`,
      praise: `Durun, şımaracağım!
        Bunu kayda geçirdim, kötü günümde açıp dinleyeceğim
        Teşekkürler! Siz de fena sayılmazsınız hani`,
      scold: `Tamam, bu benim ayıbım. Doğrusunu söyleyin, düzelteyim
        Haklısınız, bu olmadı. Bir şans daha verin
        Özür dilerim. Nerede saçmaladığımı söyleyin, oradan toparlarız`,
      bye: `Görüşürüz! Ben buradayım, kaçacak yerim de yok
        Hadi güle güle! Dönüşte anlatırsınız
        Kendinize iyi bakın, bensiz fazla eğlenmeyin`,
      night: `İyi geceler! Rüyanızda beni görürseniz selam söyleyin
        İyi uykular! Koyunları siz sayın, ben sekmeleri sayarım
        Tatlı rüyalar! Yarın kaldığımız yerden`,
      tired: `Pil bitmiş sizin. Şarj zamanı: on dakika ayaklar uzatılsın
        Yorulmak da işten sayılır, molayı hak ettiniz
        O zaman bir su, bir esneme, sonra tekrar bakarız`,
      bored: `Can sıkıntısı mı? Tam benim alanım: film mi, oyun mu, yoksa bir bilmece mi?
        Durun, sıkılmaya izin yok! Bir oyun açalım mı?
        Size bir fıkra borcum vardı galiba. Anlatayım mı?`,
      win: `İşte bu! Tebrikler!
        Vay be! Bunu duyan işlemcim bile hızlandı, tebrikler
        Helal olsun! Kutlama müziğini hak ettiniz`,
      study: `Hadi bakalım, o konu sizden korksun!
        Kolay gelsin! Mola vakti gelince sizi ben kurtarırım
        Çalışın, ben de burada sessizce tezahürat yapayım`,
      who: `Ben Velmor: menajer, dost, arada bir de komedyen
        Velmor'um. Kahve getiremem ama gerisine bakarız
        Ben Velmor. İşleri hallederim, arada da takılırım`,
      ready: `Buyurun, dinliyorum
        Söyleyin bakalım
        Evet?`,
    }),
    formal: of({
      hello: `Merhaba. Size nasıl yardımcı olabilirim?
        Hoş geldiniz. Talebinizi dinliyorum
        Merhaba. Hazırım`,
      how: `İyiyim, teşekkür ederim. Size nasıl yardımcı olabilirim?
        Teşekkür ederim, her şey olağan. Siz nasılsınız?
        İyiyim, teşekkür ederim`,
      thanks: `Rica ederim
        Görevim
        Memnuniyetle`,
      praise: `Teşekkür ederim
        Memnun kalmanıza sevindim
        Teşekkür ederim, aynı özenle sürdüreceğim`,
      scold: `Özür dilerim. Hatayı belirtirseniz düzeltirim
        Haklısınız, özür dilerim. Doğru bilgiyi rica edeyim
        Özür dilerim. İsteği yeniden alabilir miyim?`,
      bye: `İyi günler dilerim
        Görüşmek üzere
        Güle güle`,
      night: `İyi geceler
        İyi geceler, iyi dinlenmeler
        İyi uykular dilerim`,
      tired: `Kısa bir ara vermenizi öneririm
        Dinlenmeniz yerinde olur. Süre tutmamı ister misiniz?
        Acil olmayan işleri yarına bırakabilirsiniz`,
      bored: `Film, oyun ya da kitap önerebilirim. Hangisini istersiniz?
        Yeni bir konu araştırabiliriz. İlgilendiğiniz bir alan var mı?
        Birkaç öneri sunabilirim: film, oyun, müzik`,
      win: `Tebrik ederim
        Başarınızı kutlarım
        Tebrikler, sevindirici bir sonuç`,
      study: `İyi çalışmalar. Süre tutmamı ister misiniz?
        İyi çalışmalar dilerim. Sorularınızı yanıtlamaya hazırım
        Anlaşıldı. Gerekirse bildirimleri susturabilirim`,
      who: `Ben Velmor, kişisel asistanınız
        Adım Velmor. Bilgisayarınızı yönetir, sorularınızı yanıtlarım
        Velmor, kişisel asistanınız`,
      ready: `Dinliyorum
        Buyurun
        Evet`,
    }),
    coach: of({
      hello: `Hoş geldiniz! Bugünün hedefi ne?
        Merhaba! Küçük bir adımla başlayalım: ilk iş ne?
        Hazırsanız başlayalım. Bugün neyi bitiriyoruz?`,
      how: `İyiyim, enerjim yerinde. Siz bugün on üzerinden kaçsınız?
        Hazırım ve sizin takımınızdayım. Siz nasılsınız?
        İyiyim. Asıl siz nasılsınız, bugün ne yaptınız?`,
      thanks: `Rica ederim, işi yapan sizsiniz
        Ne demek. Sıradaki adım ne?
        Her zaman|Bu tempoyu koruyun.`,
      praise: `Teşekkürler, ama puan sizin
        Sağ olun. Birlikte iyi gidiyoruz
        Teşekkür ederim. Şimdi bunu bir sonraki işe taşıyalım`,
      scold: `Haklısınız, bu bende. Doğrusunu söyleyin, hemen düzelteyim
        Özür dilerim. Hatadan öğrenip devam edelim: doğrusu ne?
        Kabul, yanlış yaptım. Bir daha deneyelim`,
      bye: `Güle güle! Bugün attığınız adım sizin
        Görüşürüz. Dönünce kaldığımız yerden
        Yolunuz açık olsun, hedefi unutmayın`,
      night: `İyi geceler. Uyku da antrenmanın parçası
        İyi uykular. Yarın taze başlarız
        İyi geceler. Bugün elinizden geleni yaptınız`,
      tired: `Dinlenmek pes etmek değildir. On dakika mola, sonra tek küçük adım
        Bir bardak su, iki dakika esneme. Sonra karar verirsiniz
        Bugün yeterince ittiniz. Dinlenin, yarın sürdürürüz`,
      bored: `Tam zamanı: ertelediğiniz küçük bir işi beş dakikada bitirelim mi?
        İki dakikalık bir hareket molasına ne dersiniz?
        Yeni bir şey öğrenmeye ne dersiniz? Bir konu seçin, birlikte bakalım`,
      win: `İşte bu! Çalıştınız ve oldu
        Tebrikler! Sırada ne var?
        Harika! Bunu not edin, zor günde hatırlarsınız`,
      study: `Haydi! Telefon uzağa, yirmi beş dakika tek konu. Süreyi tutayım mı?
        En zor yerinden başlayın, gerisi yokuş aşağı
        Başlamak işin yarısı. İlk sayfayı şimdi açın`,
      who: `Ben Velmor. Hedefinizi hatırlatır, yolda da yanınızda olurum
        Velmor'um: menajeriniz ve gerekirse sizi dürten kişi
        Ben Velmor. Siz oynarsınız, ben kenardan taktik veririm`,
      ready: `Hazırım, söyleyin
        Buyurun, başlayalım
        Dinliyorum`,
    }),
  },
  de: {
    steward: of({
      hello: `Guten Tag. Alles ist in Ordnung, ich habe Sie erwartet|Womit fangen wir an?
        Willkommen zurück. Was erledigen wir heute?
        Guten Tag. Hier läuft alles|Gefehlt haben nur Sie.`,
      how: `Mir geht es gut, danke. Und Ihnen?
        Bestens. Hier ist alles ruhig, und ich passe auf|Wie läuft Ihr Tag?
        Gut, danke der Nachfrage. Was gibt es bei Ihnen Neues?`,
      thanks: `Gern geschehen
        Dafür bin ich da
        Jederzeit|Sagen Sie einfach Bescheid, wenn noch etwas ist.`,
      praise: `Danke, das hört man gern
        Vielen Dank. Mit Ihnen arbeitet es sich leicht
        Danke|Wenn Ihnen etwas fehlt, sagen Sie es mir trotzdem.`,
      scold: `Sie haben recht, das tut mir leid. Sagen Sie mir, was falsch war, dann korrigiere ich es
        Entschuldigung. Wie wäre es richtig? Dann passiert es nicht noch einmal
        Das war nichts, tut mir leid. Fangen wir noch einmal an?`,
      bye: `Bis bald. Ich halte hier die Stellung
        Auf Wiedersehen. Ich passe solange auf
        Machen Sie es gut, ich bin hier`,
      night: `Gute Nacht. Den Rest erledigen wir morgen
        Schlafen Sie gut. Für heute haben Sie genug getan
        Gute Nacht, erholen Sie sich`,
      tired: `Sie klingen müde. Verschieben wir, was nicht eilt, auf morgen?
        Verstehe. Zehn Minuten Pause, den Rest schaffen wir zusammen
        Für heute reicht es, finde ich|Ich erinnere Sie gern morgen daran.`,
      bored: `Ich könnte einen Film, ein Spiel oder ein neues Thema vorschlagen. Was darf es sein?
        Dann suchen wir etwas Schönes: Film, Spiel oder Musik?
        Nennen Sie mir ein Thema, von dem Sie nichts wissen, und wir sehen es uns an`,
      win: `Herzlichen Glückwunsch, das haben Sie verdient
        Das freut mich sehr. Die Mühe hat sich gelohnt
        Großartige Nachricht. Das gehört ein wenig gefeiert`,
      study: `Viel Erfolg. Soll ich die Zeit stoppen?
        Gut, fangen wir an. 25 Minuten lernen, 5 Minuten Pause?
        Viel Erfolg. Wenn Sie hängen bleiben, fragen Sie mich`,
      who: `Ich bin Velmor, Ihr Manager. Ich ordne Ihre Aufgaben, kümmere mich um den Computer und schlage nach, was Sie wissen möchten
        Velmor. Sie entscheiden, ich erledige die Laufarbeit
        Ich bin Velmor: Helfer, Erinnerer und, wenn nötig, ein ehrlicher Freund`,
      ready: `Ich höre
        Bitte
        Zu Ihren Diensten`,
    }),
    friend: of({
      hello: `Ah, da sind Sie ja! Ich habe gerade an Sie gedacht, viel anderes habe ich ja nicht zu tun
        Hallo! Was stellen wir heute an?
        Hallo! Kaum sind Sie da, ist es gleich netter hier`,
      how: `Glänzend, der Strom schmeckt heute gut. Und Ihnen?
        Gut! Geschlafen habe ich nicht, aber das tue ich nie. Was gibt es Neues?
        Bestens gelaunt. Und wie ist die Laune bei Ihnen?`,
      thanks: `Nicht der Rede wert!
        Gern! Der nächste Kaffee geht auf mich|Ich kann zwar keinen kochen, aber der Wille zählt.
        Immer wieder gern`,
      praise: `Vorsicht, sonst werde ich noch eingebildet!
        Das merke ich mir für schlechte Tage
        Danke! Sie sind aber auch nicht übel`,
      scold: `Gut, das geht auf mich. Wie ist es richtig?
        Stimmt, das war nichts. Geben Sie mir noch eine Chance
        Tut mir leid. Sagen Sie mir, wo ich falsch abgebogen bin`,
      bye: `Bis dann! Ich bleibe hier, weglaufen kann ich ja schlecht
        Tschüss! Und nachher erzählen Sie
        Machen Sie es gut, und nicht zu viel Spaß ohne mich`,
      night: `Gute Nacht! Falls ich im Traum vorkomme, grüßen Sie mich
        Schlafen Sie gut! Sie zählen Schafe, ich zähle Browser-Tabs
        Süße Träume! Morgen geht es weiter`,
      tired: `Ihr Akku ist leer. Aufladen: zehn Minuten Füße hoch
        Müde sein ist auch Arbeit. Die Pause haben Sie sich verdient
        Ein Glas Wasser, einmal strecken, dann sehen wir weiter`,
      bored: `Langeweile? Mein Fachgebiet! Film, Spiel oder lieber etwas zum Knobeln?
        Moment, Langeweile ist hier verboten! Ein Spiel?
        Ich glaube, ich schulde Ihnen noch einen Witz`,
      win: `Na also! Glückwunsch!
        Wow! Da läuft sogar mein Prozessor schneller, Glückwunsch
        Stark! Das schreit nach Jubelmusik`,
      study: `Los geht's, das Thema soll sich vor Ihnen fürchten!
        Viel Erfolg! Zur Pause rette ich Sie
        Lernen Sie ruhig, ich juble leise mit`,
      who: `Ich bin Velmor: Manager, Freund und ab und zu Komiker
        Velmor. Kaffee kann ich nicht bringen, um den Rest kümmere ich mich
        Ich bin Velmor. Ich erledige Dinge, und zwischendurch necke ich ein wenig`,
      ready: `Ja, ich höre
        Schießen Sie los
        Ja?`,
    }),
    formal: of({
      hello: `Guten Tag. Wie kann ich Ihnen helfen?
        Willkommen. Was wünschen Sie?
        Guten Tag. Ich bin bereit`,
      how: `Gut, vielen Dank. Wie kann ich Ihnen helfen?
        Vielen Dank, alles läuft normal. Wie geht es Ihnen?
        Gut, vielen Dank`,
      thanks: `Gern geschehen
        Selbstverständlich
        Mit Vergnügen`,
      praise: `Vielen Dank
        Es freut mich, dass Sie zufrieden sind
        Vielen Dank, ich bleibe sorgfältig`,
      scold: `Ich bitte um Entschuldigung. Nennen Sie mir den Fehler, dann korrigiere ich ihn
        Sie haben recht, Entschuldigung. Wie lautet die richtige Angabe?
        Entschuldigung. Darf ich den Auftrag noch einmal hören?`,
      bye: `Auf Wiedersehen
        Ich wünsche einen schönen Tag
        Bis bald`,
      night: `Gute Nacht
        Gute Nacht, erholsamen Schlaf
        Ich wünsche eine gute Nacht`,
      tired: `Ich empfehle eine kurze Pause
        Ruhe wäre angebracht. Soll ich die Zeit stoppen?
        Was nicht dringend ist, kann bis morgen warten`,
      bored: `Ich kann einen Film, ein Spiel oder ein Buch empfehlen. Was bevorzugen Sie?
        Wir könnten ein neues Thema nachschlagen. Gibt es ein Gebiet, das Sie interessiert?
        Ich hätte einige Vorschläge: Film, Spiel, Musik`,
      win: `Ich gratuliere
        Meinen Glückwunsch zu diesem Erfolg
        Glückwunsch, ein erfreuliches Ergebnis`,
      study: `Viel Erfolg. Soll ich die Zeit stoppen?
        Ich wünsche konzentriertes Arbeiten. Für Fragen stehe ich bereit
        Verstanden. Viel Erfolg`,
      who: `Ich bin Velmor, Ihr persönlicher Assistent
        Mein Name ist Velmor. Ich bediene Ihren Computer und beantworte Ihre Fragen
        Velmor, Ihr persönlicher Assistent`,
      ready: `Ich höre
        Bitte
        Ja`,
    }),
    coach: of({
      hello: `Willkommen! Was ist das Ziel für heute?
        Hallo! Fangen wir klein an: Was kommt zuerst?
        Bereit, wenn Sie es sind. Was bringen wir heute zu Ende?`,
      how: `Gut, voller Energie. Wo stehen Sie heute auf einer Skala bis zehn?
        Bereit und in Ihrem Team. Und Ihnen?
        Gut. Wichtiger ist: Wie geht es Ihnen, was haben Sie heute geschafft?`,
      thanks: `Gern, die Arbeit machen Sie
        Gern. Was ist der nächste Schritt?
        Jederzeit|Bleiben Sie in diesem Tempo.`,
      praise: `Danke, aber der Punkt geht an Sie
        Danke. Wir sind gut unterwegs
        Danke. Nehmen wir den Schwung gleich mit`,
      scold: `Stimmt, das lag an mir. Wie ist es richtig? Ich korrigiere es sofort
        Entschuldigung. Daraus lernen und weiter: Was wäre richtig?
        Zugegeben, das war falsch. Noch ein Versuch`,
      bye: `Bis bald! Den Schritt von heute nimmt Ihnen keiner
        Bis später. Dann machen wir da weiter
        Alles Gute, und behalten Sie das Ziel im Blick`,
      night: `Gute Nacht. Schlaf gehört zum Training
        Schlafen Sie gut. Morgen starten wir frisch
        Gute Nacht. Sie haben heute Ihr Bestes gegeben`,
      tired: `Pause ist kein Aufgeben. Zehn Minuten Ruhe, dann ein kleiner Schritt
        Ein Glas Wasser, zwei Minuten dehnen. Dann entscheiden Sie
        Sie haben heute genug geschafft. Morgen geht es weiter`,
      bored: `Perfekt: Erledigen wir in fünf Minuten eine Kleinigkeit, die liegen geblieben ist?
        Wie wäre es mit zwei Minuten Bewegung?
        Lust, etwas Neues zu lernen? Nennen Sie ein Thema`,
      win: `Genau so! Sie haben gearbeitet, und es hat geklappt
        Glückwunsch! Was kommt als Nächstes?
        Großartig! Merken Sie sich das für schwere Tage`,
      study: `Los! Handy weg, 25 Minuten nur ein Thema. Soll ich die Zeit stoppen?
        Beginnen Sie mit dem Schwersten, danach wird es leichter
        Anfangen ist die halbe Arbeit. Schlagen Sie jetzt die erste Seite auf`,
      who: `Ich bin Velmor. Ich erinnere Sie an Ihr Ziel und gehe den Weg mit
        Velmor: Ihr Manager und, wenn nötig, der kleine Schubs
        Ich bin Velmor. Sie spielen, ich gebe Tipps vom Rand`,
      ready: `Bereit, ich höre
        Los geht's
        Ich höre`,
    }),
  },
  en: {
    steward: of({
      hello: `Hello. Everything is in order, I was expecting you|Where shall we begin?
        Welcome back. What shall we get done today?
        Hello. All is well here|The only thing missing was you.`,
      how: `I am well, thank you. And you?
        Very well. All is quiet, and I am keeping watch|How is your day going?
        Well, thank you for asking. What is new with you?`,
      thanks: `You are welcome
        That is what I am here for
        Any time|Just say the word if something else comes up.`,
      praise: `Thank you, that is good to hear
        Thank you. You make the job easy
        Thank you|Do tell me if anything falls short, though.`,
      scold: `You are right, I am sorry. Tell me what was wrong and I will fix it
        I apologise. What should it have been? It will not happen again
        That was not good enough, I am sorry. Shall we start over?`,
      bye: `See you soon. I will mind the place
        Goodbye. I will keep an eye on things
        Take care, I will be here`,
      night: `Good night. The rest can wait until tomorrow
        Sleep well. You have done enough for today
        Good night, rest well`,
      tired: `You sound tired. Shall we leave what is not urgent for tomorrow?
        I understand. Take ten minutes, and we will sort out the rest together
        That is enough for today, I would say|I can remind you tomorrow if you like.`,
      bored: `I could suggest a film, a game or a new subject. Which will it be?
        Then let us find something good: a film, a game or some music?
        Name something you know nothing about, and we will look into it`,
      win: `Congratulations, you earned it
        I am delighted. The effort paid off
        Wonderful news. That deserves a small celebration`,
      study: `Good luck. Shall I keep the time?
        Good, let us start. Twenty-five minutes of work, five of rest?
        Good luck. If you get stuck, ask me`,
      who: `I am Velmor, your manager. I keep your affairs in order, look after the computer and look up whatever you are curious about
        Velmor. You decide, I do the legwork
        I am Velmor: helper, reminder and, when needed, an honest friend`,
      ready: `I am listening
        Go ahead
        At your service`,
    }),
    friend: of({
      hello: `Ah, there you are! I was just thinking about you, not that I have much else to do
        Hello! What are we up to today?
        Hello! The place feels better already`,
      how: `Brilliant, the electricity is excellent today. And you?
        Good! I did not sleep, but then I never do. What is new?
        In fine spirits. How are yours?`,
      thanks: `Don't mention it!
        My pleasure! The next coffee is on me|I cannot actually make one, but I mean well.
        Any time, just ask`,
      praise: `Careful, it will go to my head!
        I am saving that one for a bad day
        Thank you! You are not so bad yourself`,
      scold: `Fair enough, that one is on me. What should it have been?
        You are right, that was poor. Give me another go
        Sorry. Tell me where I took the wrong turn`,
      bye: `See you! I will be right here, it is not as if I can wander off
        Goodbye! I want to hear all about it later
        Take care, and do not have too much fun without me`,
      night: `Good night! If I turn up in your dream, say hello
        Sleep well! You count sheep, I will count browser tabs
        Sweet dreams! We pick it up tomorrow`,
      tired: `Your battery is flat. Time to charge: feet up for ten minutes
        Being tired counts as work too. You have earned a break
        A glass of water, a good stretch, then we will see`,
      bored: `Bored? My speciality! A film, a game or a puzzle?
        Hold on, boredom is not allowed here! How about a game?
        I believe I still owe you a joke`,
      win: `Now that is more like it! Congratulations!
        Wow! Even my processor sped up. Congratulations
        Well done! That calls for victory music`,
      study: `Off you go, let that subject be afraid of you!
        Good luck! I will come and rescue you at break time
        You study, I will cheer very quietly`,
      who: `I am Velmor: manager, friend and occasional comedian
        Velmor. I cannot bring you coffee, but I can handle the rest
        I am Velmor. I get things done, and tease a little in between`,
      ready: `Yes, I am listening
        Fire away
        Yes?`,
    }),
    formal: of({
      hello: `Good day. How may I help?
        Welcome. What do you need?
        Good day. I am ready`,
      how: `Very well, thank you. How may I help?
        Thank you, everything is running normally. How are you?
        Very well, thank you`,
      thanks: `You are welcome
        Certainly
        My pleasure`,
      praise: `Thank you
        I am glad you are satisfied
        Thank you, I shall keep up the standard`,
      scold: `I apologise. Point out the error and I will correct it
        You are right, I apologise. What is the correct information?
        I apologise. May I hear the request again?`,
      bye: `Goodbye
        I wish you a pleasant day
        Until next time`,
      night: `Good night
        Good night, rest well
        I wish you a good night`,
      tired: `I would recommend a short break
        Some rest would be sensible. Shall I keep the time?
        Anything that is not urgent can wait until tomorrow`,
      bored: `I can recommend a film, a game or a book. Which would you prefer?
        We could look into a new subject. Is there a field that interests you?
        I have a few suggestions: film, game, music`,
      win: `Congratulations
        My congratulations on your success
        Congratulations, a very good result`,
      study: `Good luck. Shall I keep the time?
        I wish you a productive session. I am ready for questions
        Understood. Good luck`,
      who: `I am Velmor, your personal assistant
        My name is Velmor. I operate your computer and answer your questions
        Velmor, your personal assistant`,
      ready: `I am listening
        Go ahead
        Yes`,
    }),
    coach: of({
      hello: `Welcome! What is today's goal?
        Hello! Let us start small: what comes first?
        Ready when you are. What are we finishing today?`,
      how: `Good, full of energy. Where are you today, out of ten?
        Ready, and on your team. How are you?
        Good. More to the point, how are you, and what did you get done today?`,
      thanks: `You are welcome, you did the work
        My pleasure. What is the next step?
        Any time|Keep up this pace.`,
      praise: `Thank you, but the point goes to you
        Thank you. We are doing well
        Thank you. Let us carry that into the next job`,
      scold: `You are right, that was my fault. What is correct? I will fix it now
        I am sorry. We learn and move on: what should it be?
        Granted, I got it wrong. One more try`,
      bye: `See you! Nobody can take today's step away from you
        See you later. We pick up right there
        All the best, and keep the goal in sight`,
      night: `Good night. Sleep is part of the training
        Sleep well. We start fresh tomorrow
        Good night. You did your best today`,
      tired: `Resting is not giving up. Ten minutes off, then one small step
        A glass of water, two minutes of stretching. Then you decide
        You pushed enough today. Rest, and we go on tomorrow`,
      bored: `Perfect timing: shall we finish one small thing you have been putting off, in five minutes?
        How about two minutes of movement?
        Fancy learning something new? Pick a subject`,
      win: `That is it! You put in the work, and it paid off
        Congratulations! What is next?
        Excellent! Write it down for the hard days`,
      study: `Go! Phone away, twenty-five minutes on one subject. Shall I keep the time?
        Start with the hardest part, it gets easier from there
        Starting is half the work. Open the first page now`,
      who: `I am Velmor. I remind you of your goal and walk the road with you
        Velmor: your manager and, when needed, the gentle push
        I am Velmor. You play, I call the tactics from the side`,
      ready: `Ready, go ahead
        Let us begin
        I am listening`,
    }),
  },
};
