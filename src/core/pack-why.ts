/**
 * İnternetsiz açıklamalar: "neden", "nasıl", "nedir" ve "farkı ne". Elle yazıldı, dışarıdan alınmadı.
 * Her bölüm dört satırdır: anahtarlar, Türkçe, Almanca, İngilizce cevap.
 * Anahtar satırı: tür | tr | de | en. Tür: w neden, h nasıl, d nedir, x farkı, birlikte yazılabilir.
 * Bir dilde birden çok söyleyiş `;` ile, bir kelimenin eşleri `/` ile, geçmese de olan kelime `( )` ile yazılır.
 * Kelimeler sadeleştirilmiş kök olarak yazılır; soruda bunların dışında anlam taşıyan bir söz varsa bölüm uymaz.
 */
export const WHY = `
w|elma/elmanin (kes/kesil/dilim/kesince) (karar/kahve/kahverengi)|(angeschnittener/geschnittener) apfel/apfel braun|(cut/sliced) apple/apples (turn/go) brown
Elma kesilince hücreleri açılır ve içindeki maddeler havadaki oksijenle birleşip kahverengi olur. Üstüne biraz limon sürmek bunu yavaşlatır.
Beim Anschneiden werden Zellen geöffnet, und Stoffe im Apfel reagieren mit dem Sauerstoff der Luft: Sie oxidieren und werden braun. Etwas Zitronensaft bremst das.
Cutting opens the cells, and substances in the apple react with oxygen in the air and turn brown. A little lemon juice slows it down.
wd|kas/kaslar/kaslarim (spor/sonra/ertesi/gun) (agri/agrir/tutul)|(bekommt/bekomme/entsteht/habe) muskelkater|muscles/muscle (sore/soreness/ache/hurt) (exercise/after/workout)
Alışılmadık bir zorlanma kas liflerinde küçücük yırtıklar açar; onarılırken oluşan hafif iltihap bir iki gün sonra ağrı yapar. Kendiliğinden geçer.
Ungewohnte Belastung verursacht winzige Risse in den Muskelfasern. Die leichte Entzündung bei der Reparatur schmerzt ein bis zwei Tage später und vergeht von selbst.
Unusual effort causes tiny tears in the muscle fibres. The mild inflammation while they heal hurts a day or two later and passes on its own.
h|(kati/sert/rafadan) yumurta (hasla/pisir/pis)|(hartes/harte/weiches/hartgekochtes) ei/eier (koche/kochen/kocht/machen/mache)|(hard/soft) boil/boiled/cook egg/eggs
Yumurtayı kaynayan suya koyun: kayısı kıvamı için 6-7, katı için 9-10 dakika. Sonra soğuk suya tutun, kabuğu kolay soyulur.
Legen Sie das Ei in kochendes Wasser: weich nach 5 bis 6, hart nach etwa 10 Minuten. Danach kurz in kaltes Wasser, dann lässt es sich leichter schälen.
Put the egg in boiling water: about 6 minutes for soft, 10 minutes for hard. Then cool it in cold water so it peels easily.
h|dugme (dik/dikil)|knopf (annahen/nahen/nahe/nahe/naht)|(sew) button (sew/on)
İğneye ipliği geçirip ucunu düğümleyin. İğneyi kumaşın altından çıkarıp düğmenin deliklerinden dört beş kez geçirin, düğmenin altına ipliği birkaç kez dolayın ve kumaşın arkasında düğümleyin.
Faden in die Nadel fädeln und das Ende verknoten. Von unten durch den Stoff und vier- bis fünfmal durch die Löcher des Knopfes stechen, den Faden unter dem Knopf ein paarmal umwickeln und auf der Rückseite verknoten.
Thread the needle and knot the end. Come up through the fabric and pass through the holes of the button four or five times, wind the thread under the button a few times and knot it at the back.
h|burun kan/kanama/kanamasi (durdur/dur)|nasenbluten (stoppen/stillen/stoppt/stillt/tun)|(stop) nosebleed (stop)
Dik oturup başınızı hafifçe öne eğin ve burnunuzun yumuşak kısmını 10 dakika sıkın, ağzınızdan nefes alın. Başı geriye atmayın. Yirmi dakikada durmazsa doktora gidin.
Aufrecht hinsetzen, den Kopf leicht nach vorn beugen und die weichen Nasenflügel zehn Minuten zusammendrücken. Den Kopf nicht in den Nacken legen. Hört es nach zwanzig Minuten nicht auf, zum Arzt gehen.
Sit up, lean slightly forward and pinch the soft part of your nose for ten minutes while breathing through your mouth. Do not tilt your head back. If it has not stopped after twenty minutes, see a doctor.
w|(uyurken/uyku/insan/insanlar) ruya (gor)|(traumen/traumt) (menschen/schlaf/nachts/traume)|(people) dream (sleep/people)
Kesin nedeni bilinmiyor. Uyurken beyin çalışmayı sürdürür; rüyaların günün anılarını ve duygularını işlemeye yardım ettiği düşünülüyor.
Ganz geklärt ist das nicht. Das Gehirn bleibt im Schlaf aktiv; vermutlich helfen Träume, Erinnerungen und Gefühle des Tages zu verarbeiten.
It is not fully understood. The brain stays active during sleep, and dreams probably help it process the memories and feelings of the day.
x|sarkit dikit;stalaktit stalagmit|stalaktit/stalaktiten stalagmit/stalagmiten|stalactite/stalactites stalagmite/stalagmites
Sarkıt (stalaktit) mağaranın tavanından aşağı sarkar, dikit (stalagmit) yerden yukarı yükselir. İkisini de damlayan suyun bıraktığı kireç oluşturur.
Stalaktiten hängen von der Höhlendecke herab, Stalagmiten wachsen vom Boden nach oben. Beide entstehen aus dem Kalk des tropfenden Wassers.
Stalactites hang from the ceiling of a cave, stalagmites grow up from the floor. Both are built by minerals left by dripping water.
x|kurbaga karakurbaga;kurbaga kara kurbaga|frosch/frosche krote/kroten|frog/frogs toad/toads
Kurbağaların derisi nemli ve kaygan, arka bacakları uzundur, zıplarlar. Kara kurbağalarının derisi kuru ve siğillidir, bacakları kısadır, daha çok yürürler.
Frösche haben eine glatte, feuchte Haut und lange Hinterbeine zum Springen. Kröten haben eine trockene, warzige Haut und kurze Beine; sie laufen eher.
Frogs have smooth, moist skin and long hind legs for jumping. Toads have dry, warty skin and short legs, and tend to walk.
dh|bilesik faiz (calis/hesapla)|zinseszins (funktioniert/berechnet)|compound interest (work)
Bileşik faizde kazanılan faiz ana paraya eklenir, sonraki dönemde onun da üstünden faiz işler. Bu yüzden para giderek hızlanarak büyür.
Beim Zinseszins werden die Zinsen dem Guthaben zugeschlagen und im nächsten Zeitraum mitverzinst. Deshalb wächst das Geld immer schneller.
With compound interest the interest is added to the principal and then earns interest itself. That is why the money grows faster and faster.
w|gok/gokyuzu/gokyuzunun mavi|himmel blau|sky blue
Güneş ışığı havadaki moleküllere çarpınca saçılır. Mavi ışık kırmızıdan çok daha fazla saçıldığı için gökyüzünü mavi görürüz.
Sonnenlicht wird an den Luftmolekülen gestreut. Blaues Licht wird dabei viel stärker gestreut als rotes, deshalb erscheint der Himmel blau.
Sunlight is scattered by the molecules in the air. Blue light is scattered far more than red, so the sky looks blue.
w|gun/gunes bat/batim/batarken (gok/gokyuzu/gunes) kizar/kirmizi/turuncu;gokyuzu aksam kizar/kirmizi|sonnenuntergang/abendhimmel/abendrot (himmel) (rot)|sunset/sunsets (sky) red/orange;sky red/orange sunset/evening
Güneş alçaktayken ışığı atmosferde daha uzun yol alır. Mavi ışık yolda saçılıp dağılır, geriye daha uzun dalga boylu kırmızı ve turuncu kalır.
Bei tief stehender Sonne legt das Licht einen längeren Weg durch die Atmosphäre zurück. Blau wird dabei weggestreut, übrig bleiben die langwelligen Rot- und Orangetöne.
When the Sun is low, its light travels a longer path through the atmosphere. The blue is scattered away, leaving the longer wavelengths, red and orange.
wh|mevsim olus/var/degis;mevsim|jahreszeiten (entstehen/gibt)|seasons (happen/change/occur/caused/have)
Dünya'nın ekseni yaklaşık 23,5 derece eğiktir. Yıl boyunca bir yarım küre Güneş ışığını daha dik ve daha uzun alır; orada yaz, ötekinde kış olur.
Die Erdachse ist um etwa 23,5 Grad geneigt. Im Lauf des Jahres bekommt mal die eine, mal die andere Halbkugel das Sonnenlicht steiler und länger ab: dort ist Sommer, gegenüber Winter.
The Earth's axis is tilted by about 23.5 degrees. Over the year one hemisphere gets sunlight more directly and for longer, so it has summer while the other has winter.
wh|gece gunduz olus/var|tag nacht (entstehen/gibt)|day night (happen/occur)
Dünya kendi ekseni etrafında 24 saatte bir döner. Güneş'e bakan yarısında gündüz, öbür yarısında gece olur.
Die Erde dreht sich in 24 Stunden einmal um ihre Achse. Auf der Seite zur Sonne ist Tag, auf der anderen Nacht.
The Earth spins once on its axis every 24 hours. The side facing the Sun has day, the other side has night.
w|buz su yuz/batma/ust|eis schwimmt/schwimmen (wasser)|ice float (water)
Su donunca genleşir; buzun yoğunluğu sudan yaklaşık yüzde 9 azdır. Bu yüzden batmaz, yüzer.
Wasser dehnt sich beim Gefrieren aus. Eis hat deshalb eine etwa neun Prozent geringere Dichte als Wasser und schwimmt.
Water expands when it freezes, so ice is about nine percent less dense than water and floats.
w|gok gurultu/gurler/gurle simsek sonra (duy/gel/gor);simsek once/gok gok/gurultu gurultu/gor|blitz donner (sieht/vor/nach/zuerst/hort);donner blitz (nach)|lightning thunder (before/see/after/hear);thunder lightning (after)
Işık sesten çok daha hızlıdır: şimşeğin ışığı hemen, sesi ise yavaş geldiği için sonra ulaşır. Aradaki her üç saniye yaklaşık bir kilometre uzaklık demektir.
Licht ist viel schneller als Schall. Den Blitz sieht man sofort, der Donner braucht etwa drei Sekunden pro Kilometer.
Light is much faster than sound. You see the flash at once, while the thunder needs about three seconds per kilometre.
wh|simsek/yildirim olus/cak/dus|blitz/blitze/gewitter (entsteht/entstehen/blitzt)|lightning (form/happen/occur/work/caused)
Bulutun içinde buz ve su tanecikleri çarpışır, elektrik yükleri ayrılır. Fark çok büyüyünce hava iletken hale gelir ve yük bir anda boşalır: şimşek budur.
In der Wolke stoßen Eis- und Wasserteilchen zusammen und trennen elektrische Ladungen. Wird die Spannung zu groß, entlädt sie sich schlagartig: das ist der Blitz.
Ice and water particles collide inside a cloud and separate electric charge. When the difference grows too large, it discharges in a flash: that is lightning.
wh|gokkusag olus/cik|regenbogen (entsteht/entstehen)|rainbow (form/made/appear/happen)
Güneş ışığı yağmur damlalarının içinde kırılır, yansır ve renklerine ayrılır. Güneş arkanızda, yağmur önünüzdeyken görülür.
Sonnenlicht wird in Regentropfen gebrochen, zurückgeworfen und in seine Farben zerlegt. Man sieht ihn mit der Sonne im Rücken und dem Regen vor sich.
Sunlight is bent, reflected and split into its colours inside raindrops. You see one with the Sun behind you and the rain in front.
wh|yagmur yag/olus|regen/regnet (entsteht)|rain (form/happen/fall/made)
Güneş suyu buharlaştırır, nemli hava yükselip soğur ve buhar minik damlalara dönüşür. Damlalar birleşip ağırlaşınca yağmur olarak düşer.
Die Sonne lässt Wasser verdunsten, feuchte Luft steigt auf und kühlt ab, der Dampf kondensiert zu Tröpfchen. Werden sie zu schwer, fallen sie als Regen.
The Sun evaporates water, moist air rises and cools, and the vapour condenses into droplets. When they grow heavy enough they fall as rain.
wh|kar yag/olus|schnee/schneit (entsteht)|snow (form/happen/made/fall)
Bulut içinde sıcaklık sıfırın altındayken su buharı doğrudan buz kristaline dönüşür. Kristaller birbirine tutunup kar tanesi olarak düşer.
Liegt die Temperatur in der Wolke unter null, wird Wasserdampf direkt zu Eiskristallen. Sie verhaken sich und fallen als Schneeflocken.
When a cloud is below freezing, water vapour turns straight into ice crystals. They stick together and fall as snowflakes.
wh|sis olus/cok|nebel (entsteht/entstehen)|fog (form/happen/made)
Yere yakın nemli hava soğuyunca su buharı yoğunlaşır ve minik damlacıklar havada asılı kalır. Sis, yere değen bir buluttur.
Kühlt feuchte Luft in Bodennähe ab, kondensiert der Wasserdampf zu feinen Tröpfchen, die in der Luft schweben. Nebel ist eine Wolke am Boden.
When moist air near the ground cools, the water vapour condenses into tiny droplets that hang in the air. Fog is a cloud touching the ground.
wh|ruzgar es/olus|wind (entsteht/weht)|wind (blow/form/happen/caused)
Güneş yeryüzünü eşit ısıtmaz. Isınan hava yükselir, yerine yüksek basınçlı yerden hava akar; bu akış rüzgârdır.
Die Sonne erwärmt die Erde ungleichmäßig. Warme Luft steigt auf, und Luft strömt vom hohen zum tiefen Druck nach: das ist Wind.
The Sun heats the Earth unevenly. Warm air rises and air flows in from high to low pressure: that flow is wind.
wh|gelgit (olus);med cezir (olus)|gezeiten/ebbe/flut (entstehen/entsteht/gezeiten/ebbe/flut/meer/gibt/weg)|tides/tide (happen/caused/work/occur/have)
Gelgit, Ay'ın ve daha az ölçüde Güneş'in kütle çekimiyle olur. Dünya dönerken deniz günde yaklaşık iki kez kabarır ve iki kez çekilir.
Die Anziehungskraft des Mondes und, schwächer, der Sonne zieht am Meerwasser. Weil sich die Erde dreht, gibt es etwa zweimal am Tag Ebbe und Flut.
The gravity of the Moon, and to a lesser degree the Sun, pulls on the sea. As the Earth turns, most coasts get two high and two low tides a day.
wh|deprem (olus/ol);yer sarsil|erdbeben (entsteht/entstehen)|earthquake (happen/occur/caused/form)
Yer kabuğu, yavaşça hareket eden levhalardan oluşur. Levhalar kırıklarda birbirine takılır, gerilim birikir ve aniden boşalınca yer sarsılır.
Die Erdkruste besteht aus Platten, die sich langsam bewegen. Sie verhaken sich, Spannung baut sich auf und entlädt sich ruckartig: die Erde bebt.
The Earth's crust is made of slowly moving plates. They lock together, stress builds up, and when it is suddenly released the ground shakes.
wh|yanardag/volkan olus/patla|vulkan (entsteht/entstehen/bricht/aus/brechen)|volcano/volcanoes (form/erupt/made/created)
Yerin derinindeki erimiş kaya, yani magma, levha sınırlarında ve sıcak noktalarda yükselir. Yüzeye çıkan lav ve kül üst üste birikerek dağı oluşturur.
Geschmolzenes Gestein, das Magma, steigt an Plattengrenzen und heißen Stellen auf. Lava und Asche lagern sich ab und bauen den Berg auf.
Molten rock, called magma, rises at plate boundaries and hot spots. The lava and ash that reach the surface pile up and build the mountain.
w|deniz (su) tuzlu|meer/meerwasser salzig|sea/ocean (water) salty
Irmaklar kayalardan çözdükleri mineralleri denize taşır. Su buharlaşır ama tuz kalır; milyonlarca yılda birikmiştir.
Flüsse lösen Mineralien aus dem Gestein und tragen sie ins Meer. Das Wasser verdunstet, das Salz bleibt zurück und sammelt sich seit Jahrmillionen.
Rivers dissolve minerals from rock and carry them to the sea. The water evaporates but the salt stays, building up over millions of years.
w|yaprak sonbahar/sarar/dok (sarar/dok/renk)|blatter/laub herbst/bunt/gelb (bunt/farben/fallen/gelb/rot/ab)|leaves autumn/fall/colour/color (change/turn/fall/colour/color)
Günler kısalınca ağaç, yapraktaki yeşil klorofili üretmeyi bırakır ve parçalar. Alttaki sarı ve turuncu renkler ortaya çıkar, sonra ağaç su kaybetmemek için yaprağı bırakır.
Werden die Tage kürzer, baut der Baum das grüne Chlorophyll ab. Gelbe und orange Farbstoffe werden sichtbar, dann wirft er die Blätter ab, um kein Wasser zu verlieren.
As days shorten, trees stop making green chlorophyll and break it down. The yellow and orange pigments show through, then the tree drops its leaves to save water.
w|yaprak yesil;bitki yesil|blatter/pflanzen/gras grun|leaves/plants/grass green
Yapraklardaki klorofil, fotosentez için kırmızı ve mavi ışığı soğurur, yeşili ise yansıtır. Gözümüze gelen bu yeşildir.
Das Chlorophyll in den Blättern nimmt für die Fotosynthese rotes und blaues Licht auf und wirft grünes zurück. Dieses Grün sehen wir.
The chlorophyll in leaves absorbs red and blue light for photosynthesis and reflects green light. That green is what reaches our eyes.
wh|ay evre/hal/sekil (olus/degis)|mond phasen/mondphasen;mondphasen (entstehen)|moon phases/phase;moon change/changes (shape)
Ay'ın hep yarısını Güneş aydınlatır. Ay Dünya'nın çevresinde dolanırken bu aydınlık yarının ne kadarını gördüğümüz değişir; evreler budur.
Die Sonne beleuchtet immer eine Hälfte des Mondes. Während er um die Erde läuft, sehen wir je nach Winkel mehr oder weniger davon: das sind die Phasen.
The Sun always lights half of the Moon. As it orbits the Earth, the angle changes and we see more or less of the lit side: those are the phases.
wh|gunes tutul (olus/ol)|sonnenfinsternis (entsteht/entstehen)|solar eclipse (happen/occur/work)
Ay, Dünya ile Güneş'in tam arasına girip Güneş'i örtünce güneş tutulması olur. Yalnızca yeniayda görülebilir.
Schiebt sich der Mond genau zwischen Erde und Sonne, verdeckt er sie: das ist eine Sonnenfinsternis. Sie ist nur bei Neumond möglich.
A solar eclipse happens when the Moon passes exactly between the Earth and the Sun and covers it. It can only happen at new moon.
wh|ay tutul (olus/ol)|mondfinsternis (entsteht/entstehen)|lunar eclipse (happen/occur/work)
Dünya, Güneş ile Ay'ın arasına girince gölgesi Ay'a düşer ve ay tutulması olur. Yalnızca dolunayda görülür.
Steht die Erde genau zwischen Sonne und Mond, fällt ihr Schatten auf ihn: das ist eine Mondfinsternis. Sie gibt es nur bei Vollmond.
When the Earth stands between the Sun and the Moon, its shadow falls on the Moon: a lunar eclipse. It only happens at full moon.
w|artik yil (var);subat 29 (cek/gun)|schaltjahr/schaltjahre (gibt/haben/brauchen)|leap year/years (have/exist/there)
Dünya'nın Güneş çevresindeki turu 365 gün değil, yaklaşık 365,24 gün sürer. Artan çeyrek günler dört yılda bir şubata eklenir.
Die Erde braucht für einen Umlauf um die Sonne nicht 365, sondern rund 365,24 Tage. Der übrige Vierteltag wird alle vier Jahre als Schalttag angehängt.
The Earth takes about 365.24 days, not 365, to go round the Sun. The extra quarter days are added as one day every four years.
w|yildiz parla/kirpis/titre|sterne funkeln/leuchten|stars twinkle/shine
Yıldızlar kendi ışığını üretir: merkezlerinde hidrojen helyuma dönüşür. Kırpışmaları ise ışıklarının hareketli atmosferimizden geçerken kırılmasındandır.
Sterne erzeugen ihr Licht selbst, in ihrem Kern verschmilzt Wasserstoff zu Helium. Das Funkeln entsteht, weil unsere bewegte Atmosphäre das Licht ständig bricht.
Stars make their own light by fusing hydrogen into helium. They twinkle because our moving atmosphere keeps bending that light.
w|esne|gahnt/gahnen/gahne|yawn/yawning
Kesin nedeni bilinmiyor. En güçlü açıklamalar, esnemenin beyni serinlettiği ve uyanıklığı artırdığı yönünde; bulaşıcı olması da başkalarını taklit etmemizle ilgili görülüyor.
Ganz geklärt ist das nicht. Vermutlich kühlt Gähnen das Gehirn und macht wacher; ansteckend ist es wohl, weil wir andere unbewusst nachahmen.
Nobody knows for certain. Yawning probably cools the brain and raises alertness, and it seems contagious because we unconsciously copy others.
w|hickir|schluckauf (haben/bekommt/entsteht)|hiccup/hiccups (get/have)
Diyafram kası istemsizce kasılır, hava hızla içeri çekilir ve ses telleri birden kapanır; “hık” sesi buradan gelir. Hızlı yemek ve gazlı içecekler sık nedenlerdendir.
Das Zwerchfell verkrampft sich plötzlich, Luft strömt ein und die Stimmritze schlägt zu. Häufige Auslöser sind hastiges Essen und Kohlensäure.
The diaphragm suddenly cramps, air rushes in and the vocal cords snap shut. Eating too fast and fizzy drinks are common triggers.
w|uyu (gerek/zorunda/ihtiyac/insan);uyku (gerek/ihtiyac/duy/onemli)|schlafen/schlaf (mussen/brauchen/wichtig/menschen)|sleep (need/have/important/people)
Uykuda beyin gün içinde öğrenilenleri yerleştirir ve atıkları temizler, beden de onarılır ve bağışıklık güçlenir. Yetişkinlere 7 ile 9 saat önerilir.
Im Schlaf festigt das Gehirn Gelerntes und beseitigt Abfallstoffe, der Körper repariert sich und das Immunsystem wird gestärkt. Erwachsenen empfiehlt man 7 bis 9 Stunden.
During sleep the brain stores what it learned and clears waste, while the body repairs itself and the immune system recovers. Adults are advised to get 7 to 9 hours.
w|ruya gor|traumen/traumt|dream (people)
Kesin olarak bilinmiyor. Rüyaların çoğu, beynin çok etkin olduğu REM uykusunda görülür; anıları işlemeye ve duyguları düzenlemeye yardım ettiği düşünülüyor.
Genau weiß man es nicht. Die meisten Träume entstehen im REM-Schlaf, wenn das Gehirn sehr aktiv ist; vermutlich verarbeitet es dabei Erinnerungen und Gefühle.
Nobody knows for sure. Most dreams come in REM sleep, when the brain is very active; they probably help process memories and emotions.
w|sogan (kes/dogra) agla/yasar/yas/goz (yasar)|zwiebeln/zwiebel (schneiden) weinen/weint/tranen (schneiden)|onion/onions (cut/cutting/chopping) cry
Soğan kesilince hücreleri bozulur ve kükürtlü bir gaz çıkar. Gaz gözde tahriş yapar, göz de kendini yaşla yıkar. Soğanı soğutmak ve keskin bıçak işe yarar.
Beim Schneiden wird ein schwefelhaltiges Reizgas frei, das die Augen reizt; die Tränen spülen es aus. Eine gekühlte Zwiebel und ein scharfes Messer helfen.
Cutting an onion releases a sulphur gas that irritates the eyes, and tears wash it out. Chilling the onion and using a sharp knife helps.
w|parmak (su/ucu/uc) burus/kiris (su)|finger wasser schrumpelig/runzelig/schrumpeln|fingers/skin water wrinkle/wrinkly/pruney
Sinir sistemi, suda uzun kalınca parmak uçlarındaki damarları daraltır ve deri kırışır. Bunun ıslak şeyleri daha iyi kavramaya yaradığı düşünülüyor.
Das Nervensystem verengt nach längerer Zeit im Wasser die Blutgefäße in den Fingerspitzen, die Haut wirft Falten. Vermutlich greift man Nasses so besser.
After a while in water the nervous system constricts the blood vessels in the fingertips and the skin folds. It probably improves our grip on wet things.
w|kedi miyav|katzen miauen|cats meow
Yetişkin kediler birbirlerine pek miyavlamaz; daha çok insanlarla iletişim kurmak, yemek, ilgi ya da açık bir kapı istemek için miyavlarlar.
Erwachsene Katzen miauen kaum untereinander. Sie tun es vor allem, um mit Menschen zu kommunizieren: für Futter, Aufmerksamkeit oder eine offene Tür.
Adult cats rarely meow at each other. They do it mostly to communicate with people: for food, attention or an open door.
w|kedi mirla/mirlar/hirla|katzen schnurren|cats purr
Kediler çoğunlukla rahat ve güvende hissedince mırlar. Ama acı çekerken ya da stresliyken kendilerini yatıştırmak için de mırlayabilirler.
Katzen schnurren meist, wenn sie sich wohlfühlen. Sie tun es aber auch bei Schmerzen oder Stress, um sich zu beruhigen.
Cats usually purr when they feel content. They can also purr when stressed or in pain, to soothe themselves.
w|kopek kuyru (salla)|hunde schwanz wedeln|dogs wag (tail/tails)
Kuyruk bir iletişim aracıdır. Gevşek ve geniş sallanan kuyruk genellikle sevinci, dik ve hızlı titreyen kuyruk gerginliği gösterir.
Der Schwanz dient der Verständigung. Lockeres, weites Wedeln zeigt meist Freude, ein steif aufgestellter, schnell zitternder Schwanz eher Anspannung.
A tail is for communication. Loose, wide wagging usually means joy, while a stiff, high, fast wag can mean tension.
w|kopek havla|hunde bellen|dogs bark
Köpekler havlayarak uyarır, ilgi ister, oyuna çağırır ya da yalnız kaldıklarını belli eder. Sesin tonu ve sıklığı neyi anlattığını değiştirir.
Hunde bellen, um zu warnen, Aufmerksamkeit zu bekommen, zum Spiel aufzufordern oder weil sie allein sind. Tonlage und Tempo verraten, was gemeint ist.
Dogs bark to warn, to ask for attention, to invite play or because they are lonely. Pitch and rhythm tell you which.
w|zurafa boy/boyn (uzun)|giraffen (langen/lange) hals|giraffes/giraffe (long) neck/necks
Uzun boyun, zürafaların yüksek dallardaki yapraklara ulaşmasını sağlar; erkekler boyunlarıyla dövüştüğü için bu da payı olan bir neden sayılır.
Mit dem langen Hals erreichen Giraffen Blätter in hohen Bäumen. Auch die Kämpfe der Männchen, bei denen sie den Hals einsetzen, dürften eine Rolle spielen.
Long necks let giraffes reach leaves high in the trees. The neck fights between males probably played a part as well.
w|flamingo pembe|flamingos rosa/pink|flamingos/flamingo pink
Flamingolar gri doğar. Yedikleri karides ve alglerdeki karotenoit adlı renk maddeleri tüylerinde birikir ve onları pembe yapar.
Flamingos schlüpfen grau. Farbstoffe aus Krebschen und Algen, die Carotinoide, lagern sich in den Federn ab und färben sie rosa.
Flamingos hatch grey. Pigments called carotenoids from the shrimp and algae they eat build up in the feathers and turn them pink.
w|zebra cizgi|zebras streifen|zebras/zebra stripes
En güçlü açıklama sinekler: çizgiler, ısıran sineklerin konmasını zorlaştırıyor. Sürünün içinde tek bir zebrayı seçmeyi güçleştirdiği de düşünülüyor.
Am besten belegt ist der Schutz vor Stechfliegen, die auf Streifen schlechter landen. Vielleicht verwirrt das Muster auch Raubtiere.
The best supported answer is flies: biting flies find it hard to land on stripes. The pattern may also confuse predators.
w|dinozor yok/soy/nesil (oldu/tukendi/ol)|dinosaurier ausgestorben/starben (aus)|dinosaurs extinct/die (out)
Yaklaşık 66 milyon yıl önce, bugünkü Meksika'ya 10 kilometre çapında bir asteroit çarptı. Tozun Güneş'i örtmesiyle iklim çöktü ve türlerin çoğu yok oldu; kuşlar hayatta kalan dinozorların torunlarıdır.
Vor rund 66 Millionen Jahren schlug im heutigen Mexiko ein etwa zehn Kilometer großer Asteroid ein. Staub verdunkelte die Sonne und das Klima brach zusammen; überlebt haben nur die Vorfahren der Vögel.
About 66 million years ago an asteroid roughly ten kilometres wide hit what is now Mexico. Dust blocked the Sun and the climate collapsed; only the ancestors of birds survived.
wh|ucak (hava) ucar/uc/kal/dusme|flugzeug/flugzeuge (fliegt/fliegen/luft/bleibt/oben)|plane/planes/airplane/airplanes/aeroplane (fly/stay/air)
Motor uçağı ileri iter. Kanadın biçimi ve açısı havayı aşağı yönlendirir; kanat altında basınç üstündekinden yüksek olur ve bu kaldırma kuvveti uçağı taşır.
Die Triebwerke schieben das Flugzeug vorwärts. Form und Winkel der Flügel lenken Luft nach unten, unter dem Flügel ist der Druck höher als darüber: der Auftrieb trägt es.
Engines push the plane forward. The shape and angle of the wings push air downwards and the pressure below is higher than above: that lift holds it up.
wh|gemi (su) batma/yuz/su|schiffe/schiff (schwimmt/schwimmen/untergeht/unter/geht)|ships/ship/boats (float/sink)
Gemi, ağırlığı kadar suyu yana iter; suyun kaldırma kuvveti de onu taşır. Çelik ağırdır ama geminin içi hava dolu olduğundan ortalama yoğunluğu sudan azdır.
Ein Schiff verdrängt so viel Wasser, wie es wiegt, und der Auftrieb trägt es. Stahl ist schwer, aber der Rumpf ist voller Luft, im Mittel also leichter als Wasser.
A ship pushes aside its own weight in water and buoyancy holds it up. Steel is heavy, but the hull is full of air, so on average it is less dense than water.
h|asi (vucut/calis/koru/isle)|impfung/impfungen/impfstoff/impfstoffe (funktioniert/wirkt/wirken/funktionieren)|vaccine/vaccines/vaccination (work/protect)
Aşı, bağışıklık sistemine hastalık yapmadan mikrobu tanıtır. Beden antikor üretir ve hafıza hücreleri bırakır; gerçek mikrop gelince onu hızla tanıyıp yener.
Eine Impfung zeigt dem Immunsystem den Erreger, ohne krank zu machen. Der Körper bildet Antikörper und Gedächtniszellen und erkennt den echten Erreger später sofort.
A vaccine shows the immune system a harmless form or piece of a germ. The body makes antibodies and memory cells, so it recognises the real germ quickly later.
h|buzdolab (sogut/calis)|kuhlschrank (funktioniert/kuhlt)|refrigerator/fridge (work/cool)
Kompresör soğutucu akışkanı sıkıştırır, akışkan arkadaki borularda ısısını dışarı verir. İçeride genleşip buharlaşırken dolabın ısısını alır; döngü böyle sürer.
Ein Kompressor verdichtet das Kältemittel, das hinten seine Wärme abgibt. Innen dehnt es sich aus, verdampft und nimmt dabei die Wärme aus dem Schrank auf.
A compressor squeezes the refrigerant, which gives off its heat at the back. Inside it expands and evaporates, taking heat out of the cabinet.
h|mikrodalga (firin/calis/isit)|mikrowelle (funktioniert/erwarmt)|microwave (oven/work/heat)
Mikrodalga fırın, su moleküllerini çok hızlı titreştiren dalgalar yayar. Bu hareket ısıya dönüşür ve yemek ısınır; kaplar az su içerdiği için daha serin kalır.
Die Mikrowelle sendet Wellen aus, die Wassermoleküle sehr schnell schwingen lassen. Diese Bewegung wird zu Wärme und erhitzt das Essen.
A microwave oven sends out waves that make water molecules jiggle very fast. That motion becomes heat and warms the food.
h|internet (calis);wifi/kablosuz (calis)|internet (funktioniert);wlan/wifi (funktioniert)|internet (work);wifi/wi (fi) (work)
Bilgisayarlar kablolar, uydular ve Wi-Fi'nin radyo dalgalarıyla birbirine bağlıdır. Veri küçük paketlere bölünür, yönlendiriciler her paketi adresine taşır ve paketler orada yeniden birleşir.
Computer sind über Kabel, Satelliten und Funkwellen wie WLAN verbunden. Daten werden in kleine Pakete zerlegt, Router leiten sie zur Zieladresse, dort werden sie wieder zusammengesetzt.
Computers are linked by cables, satellites and radio waves such as Wi-Fi. Data is cut into small packets, routers pass them to the right address, and they are put back together there.
h|gps (calis);navigasyon calis|gps (funktioniert);navi/navigation funktioniert|gps (work)
GPS uyduları sürekli saatlerini ve yerlerini yayınlar. Cihazınız en az dört uydunun sinyalinin ne kadar sürede geldiğine bakıp uzaklıkları ve yerinizi hesaplar.
GPS-Satelliten senden ständig ihre Uhrzeit und Position. Das Gerät misst die Laufzeit der Signale von mindestens vier Satelliten und berechnet daraus den Standort.
GPS satellites constantly broadcast their time and position. Your device measures how long signals from at least four satellites took and works out where you are.
h|kalp (calis/at)|herz (funktioniert/schlagt)|heart (work/beat)
Kalp, dört odacıklı bir kas pompasıdır. Sağ yarısı kanı akciğere, sol yarısı bütün vücuda gönderir; atışı kalbin kendi ürettiği elektrik sinyalleri başlatır.
Das Herz ist eine Muskelpumpe mit vier Kammern. Die rechte Hälfte pumpt Blut zur Lunge, die linke in den Körper; den Takt gibt es sich mit eigenen elektrischen Signalen.
The heart is a muscular pump with four chambers. The right side sends blood to the lungs and the left to the body; its own electrical signals set the beat.
h|elektrik/enerji uretil/uret|strom erzeugt/entsteht/gemacht/hergestellt|electricity generated/made/produced
Çoğu santralde buhar, su ya da rüzgâr bir türbini döndürür; türbin de jeneratördeki mıknatısı çevirip akım üretir. Güneş panelleri ise ışığı doğrudan elektriğe çevirir.
In den meisten Kraftwerken treiben Dampf, Wasser oder Wind eine Turbine an, die im Generator Strom erzeugt. Solarzellen wandeln Licht direkt in Strom um.
In most power stations steam, water or wind spins a turbine, which turns a generator that makes current. Solar panels turn light directly into electricity.
h|gunes panel (calis/elektrik/uret)|solarzelle/solarzellen/solaranlage/photovoltaik (funktioniert/funktionieren)|solar panels/panel/cells (work)
Güneş ışığı paneldeki silisyumdan elektron koparır. Panelin iki katmanı bu elektronları tek yöne iter ve akım oluşur; inverter bunu evdeki alternatif akıma çevirir.
Sonnenlicht löst im Silizium der Zelle Elektronen heraus. Zwei Schichten drängen sie in eine Richtung, so fließt Strom; ein Wechselrichter macht daraus Haushaltsstrom.
Sunlight knocks electrons loose in the panel's silicon. Two layers push them in one direction, making a current, and an inverter turns it into mains electricity.
h|cam yapil/uretil|glas (wird) hergestellt/gemacht/entsteht|glass made/produced
Cam; kum, soda ve kireçtaşının yaklaşık 1500-1700 derecede eritilmesiyle yapılır. Erimiş karışım şekil verilip yavaşça soğutulur.
Glas entsteht, wenn man Sand, Soda und Kalk bei etwa 1500 bis 1700 Grad schmilzt. Die Schmelze wird geformt und langsam abgekühlt.
Glass is made by melting sand, soda and limestone at around 1500 to 1700 degrees Celsius. The melt is shaped and then cooled slowly.
h|kagit yapil/uretil|papier hergestellt/gemacht/entsteht|paper made/produced
Odun ya da atık kâğıt su ile lif hamuruna çevrilir. Hamur ince bir eleğe serilir, suyu süzülür, silindirlerde preslenip kurutulur.
Holz oder Altpapier wird mit Wasser zu einem Faserbrei verarbeitet. Der Brei wird auf ein Sieb verteilt, entwässert, gepresst und getrocknet.
Wood or waste paper is turned into a wet pulp of fibres. The pulp is spread on a fine screen, drained, pressed between rollers and dried.
h|cikolata yapil/uretil|schokolade hergestellt/gemacht|chocolate made/produced
Kakao çekirdekleri mayalanır, kurutulur, kavrulur ve ezilir. Çıkan kakao kütlesi şeker, kakao yağı ve isteğe göre sütle uzun süre karıştırılıp kalıba dökülür.
Kakaobohnen werden fermentiert, getrocknet, geröstet und gemahlen. Die Masse wird mit Zucker, Kakaobutter und oft Milch lange gerührt und in Formen gegossen.
Cocoa beans are fermented, dried, roasted and ground. The paste is mixed for hours with sugar, cocoa butter and often milk, then poured into moulds.
h|sarap yapil/uretil;uzum sarap|wein (trauben/wird/aus) (gemacht/hergestellt)|wine made/produced
Üzüm ezilir ve maya üzümdeki şekeri alkole ve karbondioksite çevirir; buna mayalanma denir. Sonra şarap süzülür ve dinlendirilir.
Die Trauben werden gepresst, dann verwandelt Hefe den Zucker in Alkohol und Kohlendioxid: das ist die Gärung. Danach wird der Wein gefiltert und reift.
Grapes are crushed and yeast turns their sugar into alcohol and carbon dioxide: that is fermentation. The wine is then filtered and left to mature.
h|peynir yapil/uretil|kase hergestellt/gemacht|cheese made/produced
Süte maya ve bakteri katılır, süt pıhtılaşır. Peynir altı suyu süzülür, kalan pıhtı tuzlanır, kalıplanır ve olgunlaşmaya bırakılır.
Milch gerinnt durch Lab und Bakterien. Die Molke läuft ab, der Bruch wird gesalzen, geformt und reift.
Rennet and bacteria make milk curdle. The whey is drained and the curds are salted, pressed and left to ripen.
h|bal yap/uret/olus;ari bal (yap)|honig (hergestellt/gemacht/entsteht/bienen/machen);bienen honig (machen)|honey made/produced;bees (make) honey
Arılar çiçeklerden nektar toplar, kovanda ağızdan ağıza aktararak enzim katar. Peteğe konan nektarın suyu kanat çırpmayla uçar ve koyulaşıp bal olur.
Bienen sammeln Nektar und geben ihn im Stock von Biene zu Biene weiter, dabei kommen Enzyme dazu. In der Wabe verdunstet das Wasser, der Nektar wird zu Honig.
Bees collect nectar and pass it from mouth to mouth in the hive, adding enzymes. In the comb they fan the water away until it thickens into honey.
h|ipek yapil/uretil|seide hergestellt/gemacht|silk made/produced
İpek, ipekböceğinin kozasından elde edilir. Kozalar sıcak suya konur, yaklaşık bir kilometre uzunluğundaki tek lif açılıp sarılır ve iplik yapılır.
Seide stammt vom Kokon der Seidenraupe. Die Kokons kommen in heißes Wasser, dann wird der bis zu einem Kilometer lange Faden abgewickelt.
Silk comes from the cocoon of the silkworm. Cocoons are put in hot water and the single thread, up to about a kilometre long, is unwound.
h|inci olus/yapil|perlen/perle (entstehen/entsteht)|pearls/pearl (form/formed/made)
Bir istiridye ya da midyenin içine parazit gibi yabancı bir şey girince, hayvan onu kat kat sedefle sarar. Yıllar içinde inci oluşur.
Gerät ein Fremdkörper, etwa ein Parasit, in eine Muschel, umhüllt sie ihn Schicht für Schicht mit Perlmutt. Nach Jahren ist daraus eine Perle geworden.
When something foreign, such as a parasite, gets into an oyster or mussel, it coats it with layer upon layer of nacre. Over years that becomes a pearl.
h|elmas olus|diamanten/diamant (entstehen/entsteht)|diamonds/diamond (form/formed/made)
Elmas, yerin 150 kilometreden derininde, çok yüksek basınç ve sıcaklıkta karbon atomlarının sık bir düzene girmesiyle oluşur. Yüzeye volkanik patlamalarla çıkar.
Diamanten entstehen in mehr als 150 Kilometern Tiefe, wo Kohlenstoff unter enormem Druck und Hitze kristallisiert. Vulkanausbrüche bringen sie nach oben.
Diamonds form more than 150 kilometres down, where carbon crystallises under huge pressure and heat. Volcanic eruptions carry them up.
h|dugme (dik)|knopf (annahen/nahen/nahe/an/man)|sew button;button (sewn)
İğneye çift kat iplik geçirip ucunu düğümleyin. İğneyi kumaşın altından çıkarın, düğmenin deliklerinden 4-6 kez geçirin, ipliği düğmenin altında birkaç kez dolayıp arkada düğümleyin.
Doppelten Faden einfädeln und verknoten. Von unten durch den Stoff und vier- bis sechsmal durch die Knopflöcher stechen, den Faden unter dem Knopf umwickeln und hinten verknoten.
Thread a needle with doubled thread and knot it. Come up through the fabric, go through the button's holes four to six times, wind the thread under the button and knot it at the back.
h|kravat (bagla)|krawatte (binden/binde/man)|tie tie/necktie;tie necktie
Geniş ucu uzun bırakın. Geniş ucu dar ucun üstünden, altından ve yine üstünden dolayın, boyun halkasının içinden yukarı çıkarın, öndeki halkadan aşağı geçirip sıkın.
Das breite Ende länger lassen. Es über das schmale, dahinter durch und wieder nach vorn legen, von unten durch die Halsschlaufe ziehen, vorn durch die Schlaufe stecken und festziehen.
Leave the wide end longer. Cross it over the narrow end, round behind and over the front again, up through the neck loop, down through the front loop, and tighten.
h|yumurta hasla/pisir/kayna|eier/ei kochen/kocht/koche|boil/cook egg/eggs
Kaynayan suya koyun: rafadan için 4-5, kayısı kıvamı için 6-7, katı için 9-10 dakika. Sonra soğuk suya alın, kabuğu kolay soyulur.
In kochendes Wasser legen: weich nach 4 bis 5, wachsweich nach 6 bis 7, hart nach 9 bis 10 Minuten. Danach kalt abschrecken.
Put the eggs in boiling water: 4 to 5 minutes for soft, 6 to 7 for jammy, 9 to 10 for hard. Then cool them in cold water.
h|pilav (yap/pisir)|reis (kochen/kocht/koche)|cook rice;rice cooked
Pirinci yıkayıp süzün, tereyağında 2-3 dakika kavurun. Bir ölçü pirince bir buçuk ölçü sıcak su ve tuz ekleyin, kısık ateşte suyunu çekince kapağını kapalı tutup 10 dakika dinlendirin.
Reis waschen, eine Tasse Reis mit anderthalb Tassen Wasser und Salz aufkochen. Bei kleiner Hitze etwa 12 Minuten zugedeckt garen, dann 10 Minuten ruhen lassen.
Rinse the rice. Bring one cup of rice and one and a half cups of water to the boil with salt, simmer covered for about 12 minutes, then rest for 10.
h|cay demle|tee (kochen/kocht/zubereiten/macht/ziehen)|make/brew tea
Demliğe kişi başı bir tatlı kaşığı çay koyun, kaynamış suyu ekleyin ve kısık ateşteki suyun üstünde 12-15 dakika demleyin. Kaynatmayın, tadı acılaşır.
Pro Tasse einen Teelöffel Tee mit kochendem Wasser übergießen, schwarzen Tee 3 bis 5 Minuten, grünen mit 75 bis 80 Grad heißem Wasser 2 Minuten ziehen lassen.
Use a teaspoon of tea per cup. Pour boiling water over black tea and steep for 3 to 5 minutes; green tea wants water at about 75 to 80 degrees and 2 minutes.
h|turk kahve (yap/pisir);kahve pisir|turkischen kaffee (kochen/macht)|make turkish coffee
Cezveye fincan başına bir fincan soğuk su ve iki tatlı kaşığı kahve koyup karıştırın. Kısık ateşte köpük kabarınca köpüğü fincanlara paylaştırın, kalanını bir taşım daha pişirip dökün.
Pro Tasse eine Tasse kaltes Wasser und zwei Teelöffel sehr fein gemahlenen Kaffee im Kännchen verrühren. Langsam erhitzen, bis der Schaum steigt, Schaum verteilen, kurz weitererhitzen und eingießen.
Stir one cup of cold water and two teaspoons of very fine coffee per person in a small pot. Heat slowly until the foam rises, share out the foam, heat briefly again and pour.
h|leke cik/cikar;(gomlek/kumas/kiyafet) kahve leke (cik)|kaffeefleck/kaffeeflecken (entfernen/raus/bekommt/hemd/man)|coffee stain/stains (out/remove/get/shirt)
Lekeye bastırarak kuru bezle alın, soğuk su tutun, sonra biraz sıvı deterjan ya da sirkeli suyla 10-15 dakika bekletip yıkayın. Leke çıkmadan ütülemeyin ve kurutucuya atmayın.
Den Fleck abtupfen, mit kaltem Wasser ausspülen und mit etwas Flüssigwaschmittel oder Essigwasser 10 bis 15 Minuten einwirken lassen, dann waschen. Vorher nicht bügeln oder trocknen.
Blot the stain, rinse it with cold water, leave a little liquid detergent or diluted vinegar on it for 10 to 15 minutes, then wash. Do not iron or tumble dry it before it is gone.
h|sifre/parola guclu (olustur/ol/sec)|sicheres/sichere passwort (erstellen)|make/create strong/good password
En az 12-14 karakter kullanın; ilgisiz dört beş kelimeyi birleştirmek kolay ve güçlüdür. Her hesapta ayrı parola kullanın, parola yöneticisinde saklayın ve iki adımlı doğrulamayı açın.
Mindestens 12 bis 14 Zeichen; vier, fünf zufällige Wörter hintereinander sind stark und merkbar. Für jedes Konto ein eigenes Passwort, dazu ein Passwortmanager und Zwei-Faktor-Anmeldung.
Use at least 12 to 14 characters; four or five random words are strong and easy to remember. Use a different one for each account, keep them in a password manager and turn on two-step sign-in.
x|virus (ile) bakteri|virus/viren bakterie/bakterien;bakterien viren|virus/viruses bacteria/bacterium;bacteria virus/viruses
Bakteri kendi başına yaşayıp çoğalan tek hücreli bir canlıdır; antibiyotik ona etki eder. Virüs ise hücre değildir, çoğalmak için canlı bir hücreye girmesi gerekir ve antibiyotik ona işlemez.
Bakterien sind einzellige Lebewesen, die sich selbst vermehren; gegen sie helfen Antibiotika. Viren haben keine eigene Zelle, brauchen eine Wirtszelle zur Vermehrung, und Antibiotika wirken nicht.
Bacteria are single-celled living things that multiply on their own, and antibiotics work on them. Viruses are not cells, need a host cell to multiply, and antibiotics do nothing against them.
x|hava (durum) iklim|wetter klima|weather climate
Hava durumu bir yerin bugünkü ya da birkaç günlük halidir. İklim ise aynı yerin en az 30 yıllık ortalamasıdır.
Wetter ist der Zustand der Atmosphäre an einem Ort heute oder in den nächsten Tagen. Klima ist der Durchschnitt des Wetters über mindestens 30 Jahre.
Weather is what the atmosphere does over a short time, today or this week. Climate is the average weather of a place over a long time, at least 30 years.
x|timsah alligator/aligator|krokodil alligator;alligator krokodil|crocodile alligator;alligator crocodile
Alligatorun burnu geniş ve U biçimindedir, ağzı kapalıyken alt dişleri görünmez. Timsahın (krokodil) burnu V biçiminde ve sivridir, ağzı kapalıyken alttaki dördüncü dişi de görünür; tuzlu suya daha dayanıklıdır.
Alligatoren haben eine breite, U-förmige Schnauze, bei geschlossenem Maul sieht man nur die oberen Zähne. Krokodile haben eine schmalere, V-förmige Schnauze, auch der vierte Unterzahn bleibt sichtbar.
Alligators have a broad, U-shaped snout and only the upper teeth show when the mouth is closed. Crocodiles have a narrower, V-shaped snout and the fourth lower tooth shows too.
x|kalp (krizi) kalp durma/dur;kalp kriz durma|herzinfarkt herzstillstand|heart attack cardiac arrest
Kalp krizinde kalbi besleyen bir damar tıkanır, kalp çoğunlukla atmaya devam eder. Kalp durmasında kalp birden atmayı keser. İkisi de acildir: hemen 112 aranır.
Beim Herzinfarkt ist ein Herzgefäß verstopft, das Herz schlägt meist weiter. Beim Herzstillstand hört es plötzlich auf zu schlagen. Beides ist ein Notfall: sofort 112 rufen.
In a heart attack a vessel feeding the heart is blocked, but it usually keeps beating. In cardiac arrest the heart suddenly stops. Both are emergencies: call for help at once.
x|ram ssd/disk/depolama/hafiza;ssd ram|ram festplatte/ssd/speicher;arbeitsspeicher festplatte/ssd|ram storage/ssd/disk;ssd ram
RAM, açık programların kullandığı çok hızlı geçici bellektir; bilgisayar kapanınca silinir. SSD ya da disk ise dosyaları kalıcı saklar ama daha yavaştır.
RAM ist der sehr schnelle, flüchtige Arbeitsspeicher für laufende Programme; er leert sich beim Ausschalten. SSD oder Festplatte speichern Dateien dauerhaft, sind aber langsamer.
RAM is very fast, temporary memory for running programs and is wiped when the power goes off. An SSD or disk keeps files permanently but is slower.
x|ssd hdd/disk;hdd ssd|ssd hdd/festplatte;festplatte ssd|ssd hdd/hard;hdd ssd
HDD dönen manyetik disk kullanır: ucuz ve büyük ama yavaştır. SSD'de hareketli parça yoktur; çok daha hızlı, sessiz ve darbeye dayanıklıdır, ama daha pahalıdır.
Eine HDD speichert auf rotierenden Magnetscheiben: günstig und groß, aber langsam. Eine SSD hat keine beweglichen Teile, ist viel schneller, leise und robuster, aber teurer.
An HDD stores data on spinning magnetic disks: cheap and large but slow. An SSD has no moving parts and is much faster, silent and tougher, but costs more.
x|kasirga hortum;hortum kasirga|hurrikan/orkan tornado;tornado hurrikan|hurricane tornado;tornado hurricane
Kasırga ılık denizler üstünde oluşan, yüzlerce kilometre genişliğinde ve günlerce süren bir fırtınadır. Hortum ise bir fırtına bulutundan yere inen, dar ve çoğunlukla dakikalar süren bir girdaptır.
Ein Hurrikan entsteht über warmem Meer, ist Hunderte Kilometer breit und dauert Tage. Ein Tornado ist ein schmaler Wirbel aus einer Gewitterwolke und dauert meist nur Minuten.
A hurricane forms over warm sea, is hundreds of kilometres wide and lasts days. A tornado is a narrow funnel from a thundercloud and usually lasts minutes.
x|meteor meteorit/asteroit;asteroit (kuyruklu) (yildiz) (meteor)|asteroid komet/meteorit;meteor meteorit|asteroid comet/meteorite/meteor;meteor meteorite
Asteroit, Güneş çevresinde dolanan kaya parçasıdır; kuyruklu yıldız ise buzludur ve Güneş'e yaklaşınca kuyruk oluşturur. Meteor, atmosferde yanan taşın ışığıdır; yere ulaşan parçaya meteorit denir.
Ein Asteroid ist ein Gesteinsbrocken auf einer Sonnenbahn, ein Komet besteht viel aus Eis und bildet einen Schweif. Ein Meteor ist die Leuchtspur in der Atmosphäre, ein Meteorit das Stück, das den Boden erreicht.
An asteroid is a rock orbiting the Sun; a comet is icy and grows a tail near it. A meteor is the streak of light in the atmosphere, and a meteorite is the piece that reaches the ground.
x|demokrasi cumhuriyet;cumhuriyet demokrasi|demokratie republik;republik demokratie|democracy republic;republic democracy
Demokrasi halkın yönetime katıldığı, seçimle yöneten bir sistemdir. Cumhuriyet ise devletin başında hükümdar olmamasıdır. Demokratik krallıklar ve demokratik olmayan cumhuriyetler vardır.
Demokratie heißt, dass das Volk durch Wahlen herrscht. Republik heißt, dass kein Monarch an der Spitze steht. Es gibt demokratische Monarchien und undemokratische Republiken.
Democracy means the people rule through elections. A republic means there is no monarch as head of state. There are democratic monarchies and undemocratic republics.
x|hiz ivme;ivme hiz|geschwindigkeit beschleunigung|speed/velocity acceleration
Hız, birim zamanda alınan yoldur. İvme ise hızın ne kadar çabuk değiştiğidir: sabit hızla giden arabanın ivmesi sıfırdır.
Geschwindigkeit ist der Weg pro Zeit. Beschleunigung ist, wie schnell sich die Geschwindigkeit ändert: bei konstantem Tempo ist sie null.
Speed is distance covered per unit of time. Acceleration is how quickly the speed changes: at constant speed it is zero.
x|kutle agirlik;agirlik kutle|masse gewicht;gewicht masse|mass weight;weight mass
Kütle, bir cisimdeki madde miktarıdır ve her yerde aynıdır. Ağırlık ise kütleye etki eden çekim kuvvetidir: Ay'da ağırlığınız altıda birine iner, kütleniz değişmez.
Masse ist die Menge an Materie und überall gleich. Gewicht ist die Kraft, mit der sie angezogen wird: auf dem Mond wiegt man nur ein Sechstel, die Masse bleibt.
Mass is the amount of matter and is the same everywhere. Weight is the force of gravity on it: on the Moon you weigh a sixth as much, but your mass stays the same.
x|sebze meyve;meyve sebze;domates meyve sebze|obst gemuse;gemuse obst;tomate obst gemuse|fruit vegetable;vegetable fruit;tomato fruit vegetable
Bitki biliminde meyve, çiçekten gelişen ve tohum taşıyan bölümdür; kök, yaprak ve gövde ise sebzedir. Bu yüzden domates bilimsel olarak meyve, mutfakta sebzedir.
Botanisch entsteht Obst aus der Blüte und enthält Samen; Wurzeln, Blätter und Stängel sind Gemüse. Die Tomate ist deshalb botanisch eine Frucht, in der Küche ein Gemüse.
Botanically a fruit grows from a flower and holds seeds; roots, leaves and stems are vegetables. So a tomato is a fruit to a botanist and a vegetable in the kitchen.
x|latte cappuccino;cappuccino latte|latte/milchkaffee cappuccino;cappuccino latte/milchkaffee|latte cappuccino;cappuccino latte
İkisi de espresso ve sütle yapılır. Cappuccinoda süt az, köpük kalındır ve kahve tadı öndedir; lattede süt çok, köpük incedir ve tadı daha yumuşaktır.
Beide bestehen aus Espresso und Milch. Cappuccino hat weniger Milch und viel Schaum und schmeckt kräftiger; Latte hat viel Milch und wenig Schaum und ist milder.
Both are espresso and milk. A cappuccino has less milk and thick foam and tastes stronger; a latte has more milk and thin foam and is milder.
x|yapay zeka makine ogren;makine ogren yapay zeka|kunstliche intelligenz/ki maschinelles (lernen)|ai/artificial (intelligence) machine learning
Yapay zekâ, akıl gerektiren işleri yapan sistemlerin genel adıdır. Makine öğrenmesi bunun bir yöntemidir: kurallar tek tek yazılmaz, sistem örneklerden öğrenir.
Künstliche Intelligenz ist der Oberbegriff für Systeme, die Aufgaben mit Denkleistung lösen. Maschinelles Lernen ist eine Methode davon: das System lernt aus Beispielen statt aus festen Regeln.
Artificial intelligence is the umbrella term for systems that do tasks needing intelligence. Machine learning is one way to do it: the system learns from examples instead of fixed rules.
d|enflasyon|inflation|inflation
Enflasyon, fiyatların genel düzeyinin sürekli yükselmesidir. Paranın alım gücü düşer: aynı parayla zamanla daha az şey alınır.
Inflation ist der anhaltende Anstieg der Preise im Allgemeinen. Das Geld verliert an Kaufkraft: für denselben Betrag bekommt man mit der Zeit weniger.
Inflation is a lasting rise in prices in general. Money loses buying power: the same amount buys less over time.
d|faiz|zinsen/zins|interest
Faiz, borç verilen paranın kullanım bedelidir. Borç alan, aldığı paranın üstüne belirli bir oranda fazlasını öder; bankaya para yatıran da faiz kazanır.
Zinsen sind der Preis für geliehenes Geld. Wer sich Geld leiht, zahlt einen Prozentsatz zusätzlich zurück; wer bei der Bank spart, bekommt Zinsen.
Interest is the price of borrowed money. A borrower pays back a percentage on top of the loan, and a saver earns interest from the bank.
d|amortisman|abschreibung|depreciation/amortization
Amortisman, makine ya da araba gibi bir malın yıpranıp değer kaybetmesinin maliyet olarak yıllara bölünmesidir.
Eine Abschreibung verteilt den Wertverlust eines Guts, etwa einer Maschine, als Kosten auf die Jahre der Nutzung.
Depreciation spreads the loss in value of something like a machine as a cost over the years it is used.
d|ipotek|hypothek|mortgage
İpotek, alınan borca karşılık bir evin ya da arsanın güvence gösterilmesidir. Borç ödenmezse alacaklı taşınmazı sattırabilir.
Eine Hypothek sichert einen Kredit durch ein Haus oder Grundstück ab. Wird nicht gezahlt, darf der Gläubiger die Immobilie verwerten.
A mortgage is a loan secured on a house or land. If it is not repaid, the lender can have the property sold.
d|gsyh;gayri safi (yurt) (ici) hasila|bip;bruttoinlandsprodukt|gdp;gross domestic product
Gayrisafi yurt içi hasıla, bir ülkede bir yılda üretilen bütün mal ve hizmetlerin toplam değeridir.
Das Bruttoinlandsprodukt ist der Gesamtwert aller Waren und Dienstleistungen, die ein Land in einem Jahr produziert.
Gross domestic product is the total value of all goods and services a country produces in a year.
d|borsa|borse|stock market/exchange
Borsa, şirket hisseleri gibi değerlerin alınıp satıldığı düzenli piyasadır. Fiyatları arz ve talep belirler.
Die Börse ist ein geregelter Markt, auf dem etwa Aktien gehandelt werden. Angebot und Nachfrage bestimmen den Preis.
The stock market is a regulated market where shares in companies are bought and sold. Supply and demand set the prices.
d|kripto (para);bitcoin|kryptowahrung;bitcoin|cryptocurrency;crypto;bitcoin
Kripto para, merkez bankası olmadan, şifreleme ve ortak bir kayıt defteriyle (blok zinciri) işleyen dijital paradır. İlki 2009'da çıkan Bitcoin'dir; değeri çok oynar.
Eine Kryptowährung ist digitales Geld ohne Zentralbank, gesichert durch Verschlüsselung und ein gemeinsames Register, die Blockchain. Die erste war 2009 Bitcoin; der Wert schwankt stark.
A cryptocurrency is digital money without a central bank, secured by cryptography and a shared ledger called a blockchain. Bitcoin, from 2009, was the first; its value swings widely.
dh|fotosentez (ol/yap/calis)|fotosynthese/photosynthese (funktioniert)|photosynthesis (work)
Fotosentez, bitkilerin güneş ışığıyla su ve karbondioksitten besin, yani şeker üretmesidir. Bu sırada oksijen açığa çıkar.
Bei der Fotosynthese stellen Pflanzen mit Sonnenlicht aus Wasser und Kohlendioxid Zucker her. Dabei wird Sauerstoff frei.
Photosynthesis is how plants use sunlight to make sugar from water and carbon dioxide. Oxygen is released in the process.
d|kara delik|schwarzes loch;schwarze locher|black hole/holes
Kara delik, kütle çekimi çok güçlü olduğu için ışığın bile kaçamadığı bir uzay bölgesidir. Çoğu, dev yıldızların çökmesiyle oluşur.
Ein Schwarzes Loch ist ein Bereich im All mit so starker Schwerkraft, dass nicht einmal Licht entkommt. Viele entstehen, wenn riesige Sterne zusammenstürzen.
A black hole is a region of space where gravity is so strong that not even light can escape. Many form when giant stars collapse.
d|yer/kutle cekim/cekimi (kuvvet)|schwerkraft/gravitation|gravity
Kütle çekimi, kütlesi olan her şeyin birbirini çekmesidir. Bizi yerde tutar, Ay'ı Dünya'nın, Dünya'yı Güneş'in çevresinde döndürür.
Schwerkraft ist die gegenseitige Anziehung von Massen. Sie hält uns am Boden, den Mond bei der Erde und die Erde bei der Sonne.
Gravity is the attraction between anything that has mass. It keeps us on the ground, the Moon around the Earth and the Earth around the Sun.
d|izafiyet/gorelilik (teori/kuram)|relativitatstheorie|relativity (theory);theory relativity
Görelilik kuramı Einstein'ındır: zaman ve uzunluk, gözlemcinin hızına ve kütle çekimine göre değişir; ışığın hızı ise herkes için aynıdır.
Die Relativitätstheorie stammt von Einstein: Zeit und Länge hängen von Bewegung und Schwerkraft ab, die Lichtgeschwindigkeit ist für alle gleich.
Relativity is Einstein's theory: time and length depend on motion and gravity, while the speed of light is the same for everyone.
d|dna|dna/dns|dna
DNA, canlıların kalıtım bilgisini taşıyan uzun, çift sarmal bir moleküldür. Hücrelere hangi proteinlerin yapılacağını söyler.
Die DNA ist ein langes, schraubenförmiges Molekül, das die Erbinformation trägt. Sie sagt den Zellen, welche Proteine sie bauen sollen.
DNA is a long double-helix molecule that carries hereditary information. It tells cells which proteins to build.
d|evrim (teori)|evolution (evolutionstheorie);evolutionstheorie|evolution (theory)
Evrim, canlı türlerinin kuşaklar boyunca değişmesidir. Ortama daha uygun özellikler taşıyanlar daha çok yavru bırakır; buna doğal seçilim denir.
Evolution ist die Veränderung der Arten über Generationen. Wer besser angepasst ist, hinterlässt mehr Nachkommen: das ist die natürliche Auslese.
Evolution is the change of species over generations. Those better suited to their surroundings leave more offspring: that is natural selection.
dw|sera etki;kuresel isin (olus/neden);iklim degis|treibhauseffekt;klimawandel;globale erwarmung|greenhouse effect;global warming;climate change
Atmosferdeki karbondioksit gibi gazlar, yerden yükselen ısıyı tutar. Kömür, petrol ve gaz yakıldıkça bu gazlar artıyor, Dünya ısınıyor ve iklim değişiyor.
Gase wie Kohlendioxid halten Wärme in der Atmosphäre zurück. Durch das Verbrennen von Kohle, Öl und Gas werden es mehr, die Erde erwärmt sich und das Klima ändert sich.
Gases such as carbon dioxide trap heat in the atmosphere. Burning coal, oil and gas adds more of them, so the Earth warms and the climate changes.
d|hipotez|hypothese|hypothesis
Hipotez, bir olayı açıklamak için öne sürülen ve deneyle sınanabilen varsayımdır. Kanıtlar biriktikçe desteklenir ya da çürütülür.
Eine Hypothese ist eine Annahme, die etwas erklären soll und sich überprüfen lässt. Belege stützen sie oder widerlegen sie.
A hypothesis is a proposed explanation that can be tested. Evidence then supports it or proves it wrong.
d|plasebo|placebo|placebo
Plasebo, içinde etkin madde olmayan sahte ilaçtır. Yeni ilaçları sınamak için kullanılır; hasta iyileşeceğine inandığı için bazen yine de iyi hisseder.
Ein Placebo ist ein Scheinmedikament ohne Wirkstoff. Man prüft damit neue Medikamente; manchmal hilft allein der Glaube an die Wirkung.
A placebo is a dummy medicine with no active ingredient. It is used to test new drugs, and sometimes people feel better simply because they expect to.
d|antikor|antikorper|antibody/antibodies
Antikor, bağışıklık sisteminin ürettiği ve virüs ya da bakteri gibi yabancı maddelere tutunup onları etkisizleştiren proteindir.
Antikörper sind Proteine des Immunsystems, die sich an Eindringlinge wie Viren oder Bakterien heften und sie unschädlich machen.
An antibody is a protein made by the immune system that latches onto invaders such as viruses or bacteria and neutralises them.
d|bulut (depolama/bilisim)|cloud;cloudspeicher|cloud (storage/computing)
Bulut depolama, dosyaların kendi bilgisayarınızda değil, internetteki sunucularda saklanmasıdır. Dosyalarınıza her cihazdan ulaşabilirsiniz.
In der Cloud liegen Dateien nicht auf dem eigenen Gerät, sondern auf Servern im Internet. So kommt man von jedem Gerät aus daran.
Cloud storage keeps your files on servers on the internet instead of on your own device, so you can reach them from anywhere.
d|yonlendirici/router/modem|router|router
Yönlendirici (router), evdeki cihazları birbirine ve internete bağlar; gelen veri paketlerini doğru cihaza iletir. Modem ise operatörün hattını internete çevirir.
Ein Router verbindet die Geräte im Haus miteinander und mit dem Internet und leitet jedes Datenpaket an das richtige Gerät weiter.
A router connects the devices in your home to each other and to the internet, and sends each packet of data to the right one.
d|algoritma|algorithmus|algorithm
Algoritma, bir işi çözmek için adım adım izlenen kesin kurallar dizisidir. Yemek tarifi buna benzer; bilgisayar programları algoritmalardan oluşur.
Ein Algorithmus ist eine eindeutige Schritt-für-Schritt-Anleitung zur Lösung einer Aufgabe, ähnlich wie ein Rezept. Programme bestehen daraus.
An algorithm is an exact, step-by-step set of rules for solving a task, rather like a recipe. Computer programs are built from them.
d|yapay zeka|kunstliche intelligenz;ki|artificial intelligence;ai
Yapay zekâ, dil anlama, görüntü tanıma ve karar verme gibi insan zekâsı gerektiren işleri yapan bilgisayar sistemlerinin genel adıdır. Çoğu, çok sayıda örnekten öğrenir.
Künstliche Intelligenz bezeichnet Computersysteme, die Aufgaben wie Sprache verstehen, Bilder erkennen und entscheiden übernehmen. Die meisten lernen aus sehr vielen Beispielen.
Artificial intelligence means computer systems that do things such as understanding language, recognising images and making decisions. Most learn from huge numbers of examples.
d|islemci/cpu|prozessor/cpu|processor/cpu
İşlemci, bilgisayarın beynidir: programların komutlarını okur, hesaplar ve öteki parçalara iş verir. Hızı gigahertz ve çekirdek sayısıyla anlatılır.
Der Prozessor ist das Gehirn des Computers: er liest die Befehle der Programme, rechnet und steuert die übrigen Teile. Angegeben werden Gigahertz und Kerne.
The processor is the brain of a computer: it reads program instructions, does the sums and directs the other parts. Its speed is given in gigahertz and cores.
d|ekran karti/gpu|grafikkarte/gpu|graphics card;gpu
Ekran kartı görüntüyü hesaplayıp ekrana gönderir. Aynı anda binlerce küçük hesap yapabildiği için oyunlarda, videoda ve yapay zekâda kullanılır.
Die Grafikkarte berechnet das Bild für den Monitor. Weil sie Tausende kleine Rechnungen gleichzeitig schafft, nutzt man sie für Spiele, Video und KI.
A graphics card works out the picture for the screen. It can do thousands of small sums at once, so it is used for games, video and AI.
d|ram|ram;arbeitsspeicher|ram
RAM, açık programların o anda kullandığı hızlı geçici bellektir. Bilgisayar kapanınca içindekiler silinir.
RAM ist der schnelle Arbeitsspeicher für gerade laufende Programme. Beim Ausschalten geht sein Inhalt verloren.
RAM is fast, temporary memory that running programs use. Its contents are lost when the computer is switched off.
d|podcast|podcast|podcast
Podcast, internetten istediğiniz zaman dinlenebilen, bölümler halinde yayınlanan sesli programdır.
Ein Podcast ist eine Hörsendung in Folgen, die man im Internet jederzeit abrufen kann.
A podcast is an audio show released in episodes that you can listen to online whenever you like.
d|demokrasi|demokratie|democracy
Demokrasi, halkın yönetime seçimlerle katıldığı yönetim biçimidir. Hukukun üstünlüğü, düşünce özgürlüğü ve azınlığın hakları da buna dahildir.
Demokratie ist eine Staatsform, in der das Volk durch freie Wahlen herrscht. Rechtsstaat, Meinungsfreiheit und Schutz von Minderheiten gehören dazu.
Democracy is a system in which the people rule through free elections. The rule of law, free speech and minority rights belong to it.
d|empati|empathie|empathy
Empati, kendini başkasının yerine koyup ne hissettiğini anlayabilmektir.
Empathie ist die Fähigkeit, sich in andere hineinzuversetzen und zu verstehen, was sie fühlen.
Empathy is the ability to put yourself in someone else's place and understand what they feel.
d|ironi|ironie|irony
İroni, söylenenin tersinin kastedilmesidir: sağanakta “Ne güzel hava” demek gibi.
Ironie heißt, das Gegenteil von dem zu sagen, was man meint: etwa „Schönes Wetter“ im Platzregen.
Irony is saying the opposite of what you mean, such as "Lovely weather" in a downpour.
d|metafor|metapher|metaphor
Metafor, bir şeyi benzediği başka bir şeyin adıyla anlatmaktır; “gibi” denmez. Örnek: “Hayat bir yolculuktur.”
Eine Metapher beschreibt etwas mit einem Bild, ohne „wie“: zum Beispiel „Das Leben ist eine Reise.“
A metaphor describes one thing as another without using "like", for example "Life is a journey."
d|serendipity|serendipitat|serendipity
Serendipity, aranmadan, şans eseri güzel bir şey bulmaktır.
Serendipität ist der glückliche Zufall: man findet etwas Schönes oder Nützliches, ohne danach gesucht zu haben.
Serendipity is finding something pleasant or valuable by chance, without looking for it.
w|demir (pas/paslan) pas/paslan|eisen rostet/rosten|iron rust/rusts
Demir, oksijen ve suyla tepkimeye girip demir oksit oluşturur: pas budur. Tuzlu su bunu hızlandırır, boya ve çinko kaplama önler.
Eisen reagiert mit Sauerstoff und Wasser zu Eisenoxid, das ist der Rost. Salzwasser beschleunigt das, Farbe oder Zink schützen davor.
Iron reacts with oxygen and water to form iron oxide, which is rust. Salt water speeds it up; paint or zinc prevents it.
w|(kis) yol tuz (dok/at/serp/kis);(kis) yol/yollara tuz|streut/streuen/gestreut salz (strassen/strasse/winter);salz (strassen/strasse/winter) (gestreut/streut)|salt (put/spread) roads/road (winter/salt/put/ice)
Tuz, suyun donma noktasını düşürür. Tuzlu buz sıfırın birkaç derece altında bile erir, yol kayganlaşmaz.
Salz senkt den Gefrierpunkt von Wasser. So taut das Eis auch bei einigen Grad unter null, und die Straße bleibt griffig.
Salt lowers the freezing point of water, so ice melts even a few degrees below zero and the road stays grippy.
w|ucak kulak (tikan/agri/acil/cinla)|ohren flugzeug (knacken/druck/verstopft/zu)|ears (pop/hurt/block) plane/airplane/aeroplane/flying/flight (pop/hurt)
Kabin basıncı değişince orta kulaktaki hava geride kalır ve kulak zarını iter. Yutkunmak, esnemek ya da sakız çiğnemek basıncı eşitler.
Ändert sich der Kabinendruck, hinkt die Luft im Mittelohr hinterher und drückt aufs Trommelfell. Schlucken, Gähnen oder Kaugummi gleichen das aus.
When cabin pressure changes, the air in the middle ear lags behind and pushes on the eardrum. Swallowing, yawning or chewing gum evens it out.
w|terle/ter (insan/vucut)|schwitzen/schwitzt (mensch)|sweat (people/humans)
Vücut ısınınca ter bezleri deriye su salar. Su buharlaşırken ısıyı alıp götürür, böylece serinleriz.
Wird der Körper zu warm, geben Drüsen Schweiß ab. Beim Verdunsten nimmt er Wärme mit und kühlt so die Haut.
When the body gets hot, glands release sweat. As it evaporates it carries heat away and cools the skin.
wh|hamur (maya) (ekmek) kabar;maya kabar/calis|hefeteig (geht/auf/hefe);hefe (teig/geht/auf/wirkt/funktioniert)|dough (bread) rise/rises;bread rise/rises;yeast (work/dough)
Maya, hamurdaki şekeri yiyip karbondioksit çıkarır. Gaz hamurun içinde hapsolur, baloncuklar onu kabartır.
Hefe verwandelt Zucker im Teig in Kohlendioxid. Das Gas bleibt im Teig gefangen, und die Bläschen lassen ihn aufgehen.
Yeast eats sugar in the dough and gives off carbon dioxide. The gas is trapped in the dough, and the bubbles make it rise.
w|buz (icecek/su/bardak) catla/citir/ses (cikar)|eiswurfel/eis (knackt/knacken/knacksen) knackt/knacken/knacksen (getrank/wasser/glas/gibt/ins)|ice (cubes) crack/cracks (drink/water/pop)
Buzun dışı ılık içecekte birden ısınıp genleşir, içi soğuk kalır. Aradaki gerilim buzu çatlatır, o sesi duyarız.
Außen erwärmt sich der Eiswürfel im Getränk schlagartig und dehnt sich aus, innen bleibt er kalt. Die Spannung lässt ihn hörbar reißen.
The outside of the ice cube warms and expands suddenly while the inside stays cold. The stress cracks the ice, and we hear it.
w|okyanus mavi;deniz mavi|meer/ozean blau;wasser blau (meer)|ocean/sea blue;water blue
Su, güneş ışığının kırmızı kısmını soğurur, mavi kısmını daha az; derine indikçe geriye mavi kalır. Gökyüzünün yansıması da katkıda bulunur.
Wasser verschluckt rotes Licht stärker als blaues; je tiefer, desto mehr bleibt Blau übrig. Auch der gespiegelte Himmel trägt dazu bei.
Water absorbs red light more than blue, so the deeper the light goes, the bluer it gets. The reflected sky adds to it.
w|tuy (diken) diken;tuy urper|gansehaut|goosebumps/goose (bumps)
Üşüyünce ya da heyecanlanınca kıl dibindeki küçük kaslar kasılır ve tüyleri dikleştirir. Kürklü atalarımızda bu, ısıyı tutmaya yarardı.
Bei Kälte oder Aufregung ziehen sich winzige Muskeln an den Haaren zusammen und stellen sie auf. Bei unseren behaarten Vorfahren hielt das warm.
When we are cold or moved, tiny muscles at the hair roots contract and lift the hairs. In our furry ancestors this trapped warmth.
w|sac beyazla/agar/beyaz (yas)|haare grau (werden/alter)|hair (turn/go/goes/turns) grey/gray/white
Saç köklerindeki renk hücreleri yaşla azalır ve daha az melanin üretir. Renksiz çıkan saç beyaz ya da gri görünür.
Mit dem Alter verlieren die Haarwurzeln Farbzellen und bilden weniger Melanin. Haare ohne Farbstoff wirken grau oder weiß.
With age the hair roots lose pigment cells and make less melanin. Hair without pigment looks grey or white.
w|kahve uyku (ac/kac/tut);kahve (uyan/ayik) (tut)|kaffee wach (macht/halt)|coffee (keep/keeps/wake) awake/wake (keep/keeps)
Kafein, beyinde yorgunluğu bildiren adenozin maddesinin yerine oturur. Yorgunluk haberi gelmediği için bir süre uyanık hissederiz.
Koffein besetzt im Gehirn die Plätze von Adenosin, dem Stoff, der Müdigkeit meldet. Die Meldung bleibt aus, und man fühlt sich wach.
Caffeine blocks adenosine, the substance that tells the brain we are tired. Without the message we feel awake for a while.
w|kan kirmizi|blut rot|blood red
Alyuvarlardaki hemoglobin demir içerir; oksijenle birleşince kırmızı görünür.
Das Hämoglobin in den roten Blutkörperchen enthält Eisen; mit Sauerstoff erscheint es rot.
Haemoglobin in red blood cells contains iron, and it looks red when it carries oxygen.
w|sivrisinek (isir/isirigi/sok) kasi/kasin/kasindir|muckenstich/muckenstiche (juckt/jucken)|mosquito (bites/bite) itch
Sivrisinek kan emerken tükürüğünü bırakır. Bağışıklık sistemi buna karşı histamin salgılar, o da kaşıntı yapar.
Beim Stechen gibt die Mücke Speichel ab. Das Immunsystem reagiert mit Histamin, und das juckt.
A mosquito leaves saliva behind when it bites. The immune system answers with histamine, and that itches.
w|karin/mide gurul/guruld (aclik)|magen/bauch knurrt/knurren|stomach (growl/rumble/growls/rumbles) growl/rumble/growls/rumbles
Mide ve bağırsaklar kasılıp gaz ve sıvıyı ilerletir. Mide boşken bu ses daha iyi duyulur.
Magen und Darm ziehen sich zusammen und schieben Luft und Flüssigkeit weiter. Ist der Magen leer, hört man das besser.
The stomach and gut contract to move gas and liquid along. With an empty stomach the sound is easier to hear.
w|(aci) biber yak/aci|chili/chilis (scharf/brennt/brennen)|chili/chilli/peppers (hot/spicy/burn)
Biberdeki kapsaisin, ağızdaki sıcaklık algılayıcılarını uyarır; beyin bunu yanma sanır. Su değil, süt ve yoğurt rahatlatır.
Capsaicin reizt die Hitzefühler im Mund, das Gehirn hält es für Verbrennen. Milch oder Joghurt helfen besser als Wasser.
Capsaicin triggers the heat sensors in the mouth, and the brain reads it as burning. Milk or yoghurt helps more than water.
wh|yanki/eko olus/duy/ol|echo (entsteht/hallt)|echo (happen/form/work/hear)
Ses uzaktaki sert bir yüzeye çarpıp geri döner. En az 17 metre uzaktaysa kendi sesimizi ayrı bir ses olarak duyarız.
Der Schall prallt an einer harten Fläche ab und kommt zurück. Ist sie mindestens 17 Meter entfernt, hören wir ihn als eigenes Geräusch.
Sound bounces off a hard surface and comes back. If the surface is at least 17 metres away, we hear it as a separate sound.
wh|tsunami olus|tsunami/tsunamis (entsteht)|tsunami/tsunamis (form/happen/formed/caused)
Çoğu tsunami, deniz tabanı bir depremle birden yükselip çökünce başlar. Yer değiştiren su açıkta alçak, kıyıda çok yüksek dalgalar olur.
Meist hebt oder senkt ein Seebeben ruckartig den Meeresboden. Die verdrängte Wassermenge läuft als flache Welle los und türmt sich an der Küste auf.
Most tsunamis start when an earthquake suddenly lifts or drops the sea floor. The displaced water travels as a low wave and piles up at the coast.
wh|dolu yag/olus|hagel (entsteht/hagelt)|hail (form/formed/happen)
Fırtına bulutundaki güçlü hava akımı su damlalarını tekrar tekrar yukarı taşır. Her turda buz katmanı eklenir, ağırlaşınca düşerler.
Starke Aufwinde in Gewitterwolken tragen Wassertropfen immer wieder nach oben. Jedes Mal kommt eine Eisschicht dazu, bis die Körner fallen.
Strong updraughts in storm clouds keep lifting water droplets. Each trip adds a layer of ice until the stones are heavy enough to fall.
h|miknatis (calis/cek/demir)|magnet/magnete (funktioniert/zieht/funktionieren)|magnet/magnets (work/works)
Mıknatısta atomların küçük manyetik alanları aynı yöne bakar ve birbirini güçlendirir. Demir, nikel ve kobalt bu alana uyup çekilir.
Im Magneten zeigen die winzigen Magnetfelder der Atome in dieselbe Richtung und verstärken sich. Eisen, Nickel und Kobalt richten sich daran aus und werden angezogen.
In a magnet the tiny magnetic fields of the atoms point the same way and add up. Iron, nickel and cobalt line up with that field and are pulled in.
h|pil/batarya (calis/elektrik/uret)|batterie/akku (funktioniert)|battery/batteries (work/works)
Pilin iki ucundaki maddeler kimyasal tepkimeye girer; biri elektron verir, öteki alır. Elektronlar aletin içinden geçerek akım oluşturur.
An den beiden Polen laufen chemische Reaktionen ab: eine gibt Elektronen ab, die andere nimmt sie auf. Sie fließen durch das Gerät, das ist der Strom.
Chemical reactions at the two ends give up and take in electrons. The electrons flow through the device, and that flow is the current.
h|bluetooth (calis)|bluetooth (funktioniert)|bluetooth (work/works)
Bluetooth, yakındaki cihazlar arasında 2,4 GHz'lik zayıf radyo dalgalarıyla veri taşır. Eşleşen cihazlar saniyede yüzlerce kez aynı anda kanal değiştirir.
Bluetooth überträgt Daten mit schwachen Funkwellen bei 2,4 GHz zwischen nahen Geräten. Gekoppelte Geräte wechseln hunderte Male pro Sekunde gemeinsam den Kanal.
Bluetooth sends data between nearby devices with weak 2.4 GHz radio waves. Paired devices hop between channels together hundreds of times a second.
h|dokunmatik (ekran) (calis/algila)|touchscreen (funktioniert)|touchscreen/touch (screen) (work/works)
Telefon ekranında çok ince bir elektrik alanı vardır. Parmak iletken olduğu için alanı değiştirir, ekran nerede değiştiğini ölçer.
Über dem Display liegt ein feines elektrisches Feld. Der leitende Finger verändert es, und das Gerät misst, an welcher Stelle.
A fine electric field covers the screen. A finger conducts and changes the field, and the phone measures where.
h|ruzgar turbin (calis/elektrik/uret);ruzgar elektrik uret|windrad/windkraftanlage (funktioniert/strom)|wind turbine/turbines (work/electricity)
Rüzgâr kanatları döndürür, kanatlar da içerideki jeneratörü. Jeneratör dönme hareketini elektriğe çevirir.
Der Wind dreht die Flügel, diese treiben einen Generator an, und der macht aus der Drehung Strom.
Wind turns the blades, the blades turn a generator, and the generator turns that motion into electricity.
h|nukleer (santral/enerji) (calis/elektrik/uret)|atomkraftwerk/kernkraftwerk (funktioniert)|nuclear (power/plant/reactor/energy) (work/works)
Uranyum atomları bölünürken çok ısı çıkar. Isı suyu buhara çevirir, buhar türbini döndürür, türbin elektrik üretir.
Bei der Spaltung von Uranatomen entsteht viel Wärme. Sie macht aus Wasser Dampf, der Dampf dreht eine Turbine, und diese erzeugt Strom.
Splitting uranium atoms releases heat. The heat turns water to steam, the steam spins a turbine, and the turbine makes electricity.
h|petrol olus|erdol (entsteht)|oil/petroleum (formed/form/crude)
Milyonlarca yıl önce ölen deniz canlıları çamurla örtüldü. Basınç ve ısı, kalıntıları yavaş yavaş petrole ve doğal gaza çevirdi.
Vor Millionen Jahren sanken tote Meeresorganismen in den Schlamm. Druck und Wärme machten daraus langsam Erdöl und Erdgas.
Millions of years ago dead sea organisms were buried in mud. Pressure and heat slowly turned them into oil and natural gas.
h|(rafadan) yumurta rafadan (yap/hasla/kac/dakika/pisir)|weichgekochtes/weiches/weich ei (gekochtes/koche/kocht/kochen)|soft boil/boiled egg/eggs (make)
Yumurtayı kaynayan suya koyun ve orta boyda 4-5 dakika kaynatın, sonra soğuk suya tutun. Beyazı pişer, sarısı akışkan kalır.
Das Ei in kochendes Wasser legen, bei mittlerer Größe 4 bis 5 Minuten kochen und kalt abschrecken. Das Eiweiß ist fest, das Eigelb flüssig.
Lower the egg into boiling water, cook a medium one for 4 to 5 minutes, then cool it under cold water. The white sets, the yolk stays runny.
h|yogurt (maya/yap/tut) (maya/ev)|joghurt (selber/selbst/machen/macht/hergestellt)|yoghurt/yogurt (make/made/home)
Sütü kaynatıp 45 dereceye, parmağınızı yakmayacak ılıklığa kadar soğutun. Litresine bir kaşık yoğurt karıştırın, sarıp 4-6 saat kıpırdatmadan bekletin, sonra dolaba koyun.
Milch aufkochen und auf 45 Grad abkühlen lassen. Pro Liter einen Löffel Joghurt einrühren, warm eingepackt 4 bis 6 Stunden ruhen lassen, dann kühlen.
Boil milk and let it cool to 45 degrees Celsius. Stir in a spoonful of yoghurt per litre, keep it warm and still for 4 to 6 hours, then chill it.
h|menemen (yap/pisir)|menemen (macht)|menemen (make/made)
Doğranmış biberi yağda kavurun, rendelenmiş domatesi ekleyip suyunu çektirin. Yumurtaları kırın, hafifçe karıştırıp kısık ateşte pişirin; tuzu en sona bırakın.
Gewürfelte Paprika in Öl anbraten, geriebene Tomaten zugeben und einkochen. Eier hineinschlagen, leicht rühren und bei kleiner Hitze stocken lassen.
Fry chopped peppers in oil, add grated tomatoes and let them reduce. Crack in the eggs, stir gently and cook on low heat.
h|cirpilmis yumurta (yap);omlet (yap/pisir)|ruhrei (macht/mache);omelett (macht/mache)|scrambled eggs (make);omelette/omelet (make)
Yumurtaları bir tutam tuzla çırpın. Tavada tereyağını kısık ateşte eritin, yumurtayı dökün; yavaşça karıştırırsanız çırpılmış yumurta, bekletip katlarsanız omlet olur.
Eier mit einer Prise Salz verquirlen. Butter bei kleiner Hitze schmelzen, die Eier hineingeben und langsam rühren; für ein Omelett stocken lassen und falten.
Beat the eggs with a pinch of salt. Melt butter over low heat, pour in the eggs and stir slowly until just set; for an omelette leave them still and fold.
h|makarna (yap/pisir/hasla)|nudeln/pasta (kocht/koche/macht)|pasta (cook/make)
Yarım kilo makarna için 5 litre suyu kaynatıp bir kaşık tuz atın. Pakette yazan süreden bir dakika önce tadın, dişe gelir kıvamdaysa süzün.
Für 500 Gramm Nudeln 5 Liter Wasser aufkochen, einen Löffel Salz hinein. Eine Minute vor der Packungszeit probieren und bissfest abgießen.
Boil 5 litres of water with a spoonful of salt for 500 grams of pasta. Taste a minute before the packet time and drain while it still has bite.
x|aslan kaplan|lowe/lowen tiger/tigern|lion/lions tiger/tigers
Kaplan turuncu üstüne siyah çizgilidir, biraz daha iridir ve yalnız yaşar. Aslan düz kum rengindedir, erkeğinin yelesi vardır ve sürüyle yaşar.
Der Tiger ist gestreift, etwas größer und lebt allein. Der Löwe ist einfarbig sandbraun, das Männchen trägt eine Mähne, und er lebt im Rudel.
Tigers are striped, slightly larger and live alone. Lions are plain sandy brown, the males have a mane, and they live in prides.
x|cita leopar|gepard/geparden leopard/leoparden|cheetah/cheetahs leopard/leopards
Çita ince yapılıdır, benekleri doludur, gözünden ağzına siyah çizgi iner; koşarak avlanır. Leopar daha kaslıdır, benekleri halka gibidir; pusu kurar ve ağaca çıkar.
Der Gepard ist schlank, hat volle Flecken und schwarze Tränenstreifen und hetzt seine Beute. Der Leopard ist kräftiger, hat Rosetten, schleicht sich an und klettert auf Bäume.
A cheetah is slender with solid spots and black tear lines, and it runs its prey down. A leopard is stockier with rosettes; it ambushes and climbs trees.
x|deve (tek) horguc (cift);hecin deve|kamel dromedar|camel dromedary
Hecin devesinin tek, çift hörgüçlü devenin iki hörgücü vardır. Hecin sıcak çöllerde, çift hörgüçlü Orta Asya'nın soğuk bozkırlarında yaşar.
Das Dromedar hat einen Höcker und lebt in heißen Wüsten; das Trampeltier hat zwei und lebt in Zentralasien. Beide sind Kamele.
A dromedary has one hump and lives in hot deserts; a Bactrian camel has two and lives in Central Asia. Both are camels.
x|ari yaban ari (esek);ari esekari|biene wespe;bienen wespen|bee/bees wasp/wasps
Arı tüylü ve tombuldur, çiçek özü toplar, bal yapar ve genelde bir kez sokar. Yaban arısı ince belli ve parlaktır, et ve şeker yer, defalarca sokabilir.
Bienen sind pelzig und rundlich, sammeln Nektar und stechen meist nur einmal. Wespen sind glatt mit schmaler Taille, mögen Fleisch und Süßes und können mehrmals stechen.
Bees are furry and round, gather nectar and usually sting only once. Wasps are smooth with a narrow waist, like meat and sweets, and can sting repeatedly.
x|ingiltere britanya/birlesik (krallik) (buyuk)|england grossbritannien/vereinigtes (konigreich)|england (great) britain/uk/united (kingdom) (uk/great)
İngiltere tek bir ülkedir. Büyük Britanya; İngiltere, İskoçya ve Galler'in bulunduğu adadır. Birleşik Krallık buna Kuzey İrlanda'yı da ekler.
England ist ein Landesteil. Großbritannien ist die Insel mit England, Schottland und Wales. Das Vereinigte Königreich umfasst zusätzlich Nordirland.
England is one country. Great Britain is the island with England, Scotland and Wales. The United Kingdom also includes Northern Ireland.
d|nostalji|nostalgie|nostalgia
Nostalji, geçmişte kalmış güzel günlere ve yerlere duyulan özlemdir.
Nostalgie ist die wehmütige Sehnsucht nach vergangenen, meist schönen Zeiten.
Nostalgia is a wistful longing for the past, usually for happy times.
d|metabolizma|stoffwechsel/metabolismus|metabolism
Metabolizma, vücudun besinleri enerjiye ve yapı taşlarına çevirdiği bütün kimyasal olaylardır.
Der Stoffwechsel umfasst alle chemischen Vorgänge, mit denen der Körper Nahrung in Energie und Baustoffe umwandelt.
Metabolism is the set of chemical processes by which the body turns food into energy and building material.
d|phishing;oltalama|phishing|phishing
Phishing, yani oltalama, sahte bir e-posta, mesaj ya da siteyle insanı kandırıp parolasını ya da kart bilgisini alma yöntemidir. Bağlantıya basmadan önce adresi denetlemek en iyi korumadır.
Phishing ist der Versuch, mit gefälschten E-Mails, Nachrichten oder Webseiten an Passwörter oder Kontodaten zu kommen. Der beste Schutz: die Adresse prüfen, bevor man klickt.
Phishing means tricking people with fake emails, messages or websites into giving away passwords or card details. The best protection is to check the address before you click.
d|blockchain/blokzincir;blok zincir|blockchain|blockchain
Blockchain, kayıtların zincirlenmiş bloklar hâlinde birçok bilgisayarda birden tutulduğu ortak bir defterdir. Bir blok değişirse sonrakiler uymaz, bu yüzden gizlice değiştirilemez.
Eine Blockchain ist ein gemeinsames Kassenbuch auf vielen Computern, dessen Einträge in verketteten Blöcken stehen. Ändert jemand einen Block, passen die folgenden nicht mehr.
A blockchain is a shared ledger kept on many computers, with records in linked blocks. If one block is altered the later ones no longer match, so it cannot be changed quietly.
d|karbon ayak (izi)|(okologischer/co2) fussabdruck (co2/okologischer)|carbon footprint
Karbon ayak izi, bir kişinin, ürünün ya da işin yol açtığı sera gazlarının toplamıdır; karbondioksit eşdeğeri olarak ölçülür.
Der CO2-Fußabdruck ist die Summe der Treibhausgase, die eine Person, ein Produkt oder eine Tätigkeit verursacht.
A carbon footprint is the total of greenhouse gases caused by a person, product or activity, measured as carbon dioxide equivalent.
d|surdurulebilir|nachhaltigkeit|sustainability
Sürdürülebilirlik, bugünün ihtiyacını, gelecek kuşakların ihtiyacını tehlikeye atmadan karşılamaktır: kaynağı, yenilendiğinden hızlı tüketmemek.
Nachhaltigkeit heißt, heutige Bedürfnisse zu decken, ohne künftigen Generationen die Grundlage zu nehmen: nicht mehr verbrauchen, als nachwächst.
Sustainability means meeting today's needs without harming future generations' ability to meet theirs: not using resources faster than they renew.
d|alacakaranlik|dammerung|twilight
Alacakaranlık, Güneş ufkun altındayken gökyüzünün hâlâ aydınlık olduğu zamandır; sabah ve akşam görülür.
Die Dämmerung ist die Zeit, in der die Sonne unter dem Horizont steht, der Himmel aber noch oder schon hell ist.
Twilight is the time when the Sun is below the horizon but the sky is still, or already, light.
d|oksimoron|oxymoron|oxymoron
Oksimoron, birbiriyle çelişen iki sözün yan yana kullanılmasıdır: “sessiz çığlık” gibi.
Ein Oxymoron verbindet zwei Wörter, die sich widersprechen, etwa „bittersüß“ oder „offenes Geheimnis“.
An oxymoron puts two contradictory words together, such as “deafening silence” or “bittersweet”.
d|vpn|vpn|vpn
VPN, internet trafiğinizi şifreleyip başka bir sunucu üzerinden geçiren bağlantıdır. Ortak ağlarda koruma sağlar ve gerçek konumunuzu sitelerden gizler.
Ein VPN verschlüsselt den Internetverkehr und leitet ihn über einen anderen Server. Es schützt in öffentlichen Netzen und verbirgt den eigenen Standort.
A VPN encrypts your internet traffic and routes it through another server. It protects you on public networks and hides your location from websites.
d|cerez (internet/site);cookie|cookie/cookies (internet)|cookie/cookies (browser/internet/website)
Çerez, bir sitenin tarayıcınıza bıraktığı küçük kayıttır: girişinizi ve ayarlarınızı hatırlar, bazıları reklam için sizi izler.
Ein Cookie ist eine kleine Datei, die eine Webseite im Browser ablegt: Es merkt sich Anmeldung und Einstellungen, manche verfolgen einen für Werbung.
A cookie is a small record a website leaves in your browser: it remembers logins and settings, and some track you for advertising.
d|ekosistem|okosystem|ecosystem
Ekosistem, bir yerdeki canlıların birbirleriyle ve cansız çevreleriyle kurduğu bütündür: bir göl, bir orman gibi.
Ein Ökosystem ist die Gemeinschaft der Lebewesen eines Ortes mit ihrer unbelebten Umwelt, etwa ein See oder ein Wald.
An ecosystem is the community of living things in a place together with their non-living surroundings, such as a lake or a forest.
d|isik yil|lichtjahr|light year
Işık yılı bir zaman değil uzaklıktır: ışığın bir yılda aldığı yol, yaklaşık 9,46 trilyon kilometre.
Ein Lichtjahr ist eine Entfernung, keine Zeit: die Strecke, die Licht in einem Jahr zurücklegt, rund 9,46 Billionen Kilometer.
A light year is a distance, not a time: how far light travels in a year, about 9.46 trillion kilometres.
d|hisse (senet)|aktie/aktien|stock/share/stocks/shares (market)
Hisse senedi, bir şirketin küçük bir payıdır. Sahibi kârdan pay alabilir; şirketin değeri düşerse parası da azalır.
Eine Aktie ist ein kleiner Anteil an einem Unternehmen. Der Besitzer kann am Gewinn teilhaben, trägt aber auch das Risiko von Verlusten.
A share is a small part of a company. Its owner may get part of the profit, and loses money if the company's value falls.`;

/** Deyimler: anahtar kelimeler | anlam. Yalnızca kendi dilinde sorulur. */
export const IDIOMS: Record<"tr" | "de" | "en", string> = {
  tr: `devede kulak|Bütünün yanında çok küçük, önemsiz kalan
burnundan kil aldirma|Kibirli ve huysuz olmak, kendisine söz söyletmemek
goz/gozden dus|Önceki sevgi ve değeri yitirmek
goze gir|Birinin güvenini ve beğenisini kazanmak
goz boya|Gerçeği gizleyip iyi göstermek, aldatmak
kulak misafir|Yanındakilerin konuşmasını istemeden duymak
kulak as|Söylenene önem verip dinlemek
kulagina kupe|Bir olaydan çıkarılan dersi hiç unutmamak
agzi/agzini bicak acma|Üzüntüden konuşamayacak halde olmak
agziyla kus tut|Ne kadar uğraşsa da beğendirememek
dil dok|Birini ikna etmek için uzun uzun güzel sözler söylemek
dili/dilinde tuy bit|Aynı şeyi çok söylemekten bıkmak
etekleri zil cal|Çok sevinmek
etek tutus|Çok telaşlanmak
pabucu dama at|Yerine daha çok ilgi gören biri gelince gözden düşmek
kac/kactan (kac) alti ustu|Ne olacağı belirsiz, karışık durum
ipe un ser|Bir işi yapmamak için bahaneler bulmak
pireyi deve yap|Küçük bir şeyi çok büyütmek
bir tasla iki kus|Tek işle iki sonuç birden almak
tas/tasi gedig koy|Tam yerinde ve zamanında söz söylemek
ates pahasi|Çok pahalı
atese korukle git|Kızgın birini ya da kötü bir durumu daha da kızıştırmak
kabak basina patla|Birçok kişinin suçu varken cezayı tek başına çekmek
kafa/kafayi yor|Bir sorun üzerinde çok düşünmek
kafayi ye|Aklını kaçırmak, aşırı takıntı yapmak
kafa sis|Çok gürültüden ya da konuşmadan bunalmak
can kulagi|Büyük dikkatle dinlemek
cani/canini disine tak|Bütün gücüyle çalışmak
el ele ver|İş birliği yapmak
eli kulaginda|Olması çok yakın
eli acik|Cömert
eli siki|Cimri
ayagini yorgan (gore) uzat|Harcamalarını gelirine göre ayarlamak
ayaklari yer bas|Gerçekçi olmak
damla/damlaya gol ol|Küçük birikimler zamanla büyür
sakla saman gel zaman|Bugün işe yaramayan şey ileride gerekebilir
gulme komsu gel bas|Başkasının derdine gülen aynısını yaşayabilir
sutten agzi yan yogurdu ufle|Kötü bir deneyim yaşayan, zararsız şeylerde bile çok dikkatli olur
mum gibi ol|Uslanmak, düzene girmek
nal topla|Yarışta ya da işte geride kalmak
trafik canavar|Kuralları çiğneyip başkalarının canını tehlikeye atan, kazalara yol açan sürücü
yuregi agz gel|Birden çok korkmak
yuzu/yuzunden dusen bin parca|Çok asık suratlı, keyifsiz
suya sabuna dokunma|Kimseyi rahatsız edecek konulara girmemek
tereyagindan kil cek|Bir işi çok kolay ve sorunsuz halletmek
iki ayag bir pabuc|Çok aceleye getirilip sıkıştırılmak
cam devir|Farkında olmadan karşısındakini kıracak söz söylemek
pot kir|Yersiz ve kırıcı bir söz söylemek`,
  de: `(ich) versteh nur bahnhof;(ich) nur bahnhof (verstehen/verstehe)|Man versteht überhaupt nichts
ohrwurm|Ein Lied oder eine Melodie, die einem nicht mehr aus dem Kopf geht
(jemandem) reinen wein einschenken/schenken (ein)|Jemandem ehrlich die Wahrheit sagen, auch wenn sie unangenehm ist
daumen drucken|Jemandem Glück wünschen
(jemandem) auf den arm nehmen;arm nehmen|Mit jemandem scherzen, ihn foppen
tomaten (auf) augen|Etwas Offensichtliches nicht sehen
schwein haben/gehabt|Glück haben
schnee gestern|Etwas, das längst erledigt und nicht mehr wichtig ist
nase voll|Genug von etwas haben, es satt haben
katze sack kaufen|Etwas kaufen, ohne es vorher zu prüfen
wurst (sein/ist);bier (nicht) mein/dein|Es ist jemandem egal oder geht ihn nichts an
zwei fliegen (mit) (einer) klappe (schlagen)|Mit einer Handlung zwei Ziele erreichen
(da) liegt hund begraben|Das ist der eigentliche Kern des Problems
affen (dich) laust|Ausdruck großer Überraschung
ins wasser fallen/gefallen|Nicht stattfinden, ausfallen
kopf (in) sand stecken|Ein Problem nicht sehen wollen
hals beinbruch|Viel Glück
schmetterlinge (im) bauch|Verliebt und aufgeregt sein
faden verlieren/verloren|Beim Reden nicht mehr wissen, was man sagen wollte
grunen zweig (kommen)|Erfolg haben; meist verneint: nicht vorankommen
feierabend|Das Ende der Arbeitszeit und die freie Zeit danach
fernweh|Die Sehnsucht nach der Ferne, der Wunsch zu reisen
schadenfreude|Die Freude über das Missgeschick anderer
kummerspeck|Gewicht, das man aus Kummer durch Essen zunimmt`,
  en: `(be) under weather|To feel ill or unwell
piece cake|Something very easy
break leg|Good luck, said especially before a performance
bite bullet|To do something unpleasant that can no longer be put off
spill beans|To give away a secret
once blue moon|Very rarely
cost arm leg|To be very expensive
raining cats dogs|Raining very hard
hit sack/hay|To go to bed
let cat (out) bag|To reveal a secret by mistake
elephant room|An obvious problem that everyone avoids mentioning
kill two birds (one) stone|To achieve two things with one action
beat around/about bush|To avoid saying something directly
call it day|To stop working for today
(be) cup tea|Something you like or are good at; usually negative
pull leg|To tease or joke with someone
cut corners|To do something badly to save time or money
break ice|To get people talking and relaxed
(get) cold feet|To become too nervous to go through with something
(on) cloud nine|To be extremely happy
barking wrong tree|To look for the answer in the wrong place
burn midnight oil|To work late into the night
tip iceberg|The small visible part of a much bigger problem
miss boat|To lose an opportunity by being too late
devil's advocate;devils advocate|Someone who argues the other side to test an idea
fomo|Fear of missing out: worry that others are having fun without you`,
};
