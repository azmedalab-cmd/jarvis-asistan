/**
 * İnternetsiz kısa bilgiler: eserler, buluşlar, kişiler, ölçüler ve tek cümlelik cevaplar. Elle yazıldı, dışarıdan alınmadı.
 * Üç dilde aynı olan ad bir kez, değişen ad tr/de/en sırasıyla yazılır.
 */

/** Tür (a yazar, p ressam, d yönetmen, s seslendiren, c besteci) | eser | kişi */
export const WORKS = `
a|Suç ve Ceza/Schuld und Sühne/Crime and Punishment|Fyodor Dostoyevski/Fjodor Dostojewski/Fyodor Dostoevsky
a|Karamazov Kardeşler/Die Brüder Karamasow/The Brothers Karamazov|Fyodor Dostoyevski/Fjodor Dostojewski/Fyodor Dostoevsky
a|Savaş ve Barış/Krieg und Frieden/War and Peace|Lev Tolstoy/Leo Tolstoi/Leo Tolstoy
a|Anna Karenina|Lev Tolstoy/Leo Tolstoi/Leo Tolstoy
a|Sefiller/Die Elenden/Les Misérables|Victor Hugo
a|Notre Dame'ın Kamburu/Der Glöckner von Notre Dame/The Hunchback of Notre-Dame|Victor Hugo
a|Don Kişot/Don Quijote/Don Quixote|Miguel de Cervantes
a|Romeo ve Juliet/Romeo und Julia/Romeo and Juliet|William Shakespeare
a|Hamlet|William Shakespeare
a|Macbeth|William Shakespeare
a|Küçük Prens/Der kleine Prinz/The Little Prince|Antoine de Saint-Exupéry
a|1984|George Orwell
a|Hayvan Çiftliği/Farm der Tiere/Animal Farm|George Orwell
a|Dönüşüm/Die Verwandlung/The Metamorphosis|Franz Kafka
a|Dava/Der Prozess/The Trial|Franz Kafka
a|Harry Potter|J. K. Rowling
a|Yüzüklerin Efendisi/Der Herr der Ringe/The Lord of the Rings|J. R. R. Tolkien
a|Hobbit/Der Hobbit/The Hobbit|J. R. R. Tolkien
a|Gurur ve Önyargı/Stolz und Vorurteil/Pride and Prejudice|Jane Austen
a|Frankenstein|Mary Shelley
a|Drakula/Dracula/Dracula|Bram Stoker
a|Sherlock Holmes|Arthur Conan Doyle
a|Moby Dick|Herman Melville
a|Robinson Crusoe|Daniel Defoe
a|Faust|Johann Wolfgang von Goethe
a|Genç Werther'in Acıları/Die Leiden des jungen Werthers/The Sorrows of Young Werther|Johann Wolfgang von Goethe
a|Simyacı/Der Alchimist/The Alchemist|Paulo Coelho
a|Yüzyıllık Yalnızlık/Hundert Jahre Einsamkeit/One Hundred Years of Solitude|Gabriel García Márquez
a|Bülbülü Öldürmek/Wer die Nachtigall stört/To Kill a Mockingbird|Harper Lee
a|Muhteşem Gatsby/Der große Gatsby/The Great Gatsby|F. Scott Fitzgerald
a|Alice Harikalar Diyarında/Alice im Wunderland/Alice in Wonderland|Lewis Carroll
a|Böyle Buyurdu Zerdüşt/Also sprach Zarathustra/Thus Spoke Zarathustra|Friedrich Nietzsche
a|Komünist Manifesto/Das Kommunistische Manifest/The Communist Manifesto|Karl Marx ve Friedrich Engels/Karl Marx und Friedrich Engels/Karl Marx and Friedrich Engels
a|Türlerin Kökeni/Über die Entstehung der Arten/On the Origin of Species|Charles Darwin
a|İlahi Komedya/Die Göttliche Komödie/The Divine Comedy|Dante Alighieri
a|İlyada/Ilias/The Iliad|Homeros/Homer/Homer
a|Odysseia/Odyssee/The Odyssey|Homeros/Homer/Homer
a|Momo|Michael Ende
a|Bitmeyecek Öykü/Die unendliche Geschichte/The Neverending Story|Michael Ende
a|Pippi Uzunçorap/Pippi Langstrumpf/Pippi Longstocking|Astrid Lindgren
a|Struwwelpeter/Struwwelpeter/Struwwelpeter|Heinrich Hoffmann
a|Batı Cephesinde Yeni Bir Şey Yok/Im Westen nichts Neues/All Quiet on the Western Front|Erich Maria Remarque
a|Tutunamayanlar|Oğuz Atay
a|İnce Memed/Memed mein Falke/Memed, My Hawk|Yaşar Kemal
a|Kürk Mantolu Madonna/Die Madonna im Pelzmantel/Madonna in a Fur Coat|Sabahattin Ali
a|Kuyucaklı Yusuf|Sabahattin Ali
a|Saatleri Ayarlama Enstitüsü/Das Uhrenstellinstitut/The Time Regulation Institute|Ahmet Hamdi Tanpınar
a|Huzur|Ahmet Hamdi Tanpınar
a|Masumiyet Müzesi/Das Museum der Unschuld/The Museum of Innocence|Orhan Pamuk
a|Benim Adım Kırmızı/Rot ist mein Name/My Name Is Red|Orhan Pamuk
a|Kar/Schnee/Snow|Orhan Pamuk
a|Çalıkuşu|Reşat Nuri Güntekin
a|Yaprak Dökümü|Reşat Nuri Güntekin
a|Aşk-ı Memnu|Halid Ziya Uşaklıgil
a|Araba Sevdası|Recaizade Mahmut Ekrem
a|Yaban|Yakup Kadri Karaosmanoğlu
a|Sinekli Bakkal|Halide Edib Adıvar
a|Nutuk|Mustafa Kemal Atatürk
a|Safahat|Mehmet Âkif Ersoy
a|İstiklal Marşı/Istiklal Marşı/Istiklal March|Mehmet Âkif Ersoy
a|Mesnevi/Masnawi/Masnavi|Mevlana Celaleddin-i Rumi/Rumi/Rumi
p|Mona Lisa|Leonardo da Vinci
p|Son Akşam Yemeği/Das Abendmahl/The Last Supper|Leonardo da Vinci
p|Guernica|Pablo Picasso
p|Yıldızlı Gece/Sternennacht/The Starry Night|Vincent van Gogh
p|Çığlık/Der Schrei/The Scream|Edvard Munch
p|İnci Küpeli Kız/Das Mädchen mit dem Perlenohrgehänge/Girl with a Pearl Earring|Johannes Vermeer
p|Öpücük/Der Kuss/The Kiss|Gustav Klimt
p|Gece Devriyesi/Die Nachtwache/The Night Watch|Rembrandt
p|Venüs'ün Doğuşu/Die Geburt der Venus/The Birth of Venus|Sandro Botticelli
p|Belleğin Azmi/Die Beständigkeit der Erinnerung/The Persistence of Memory|Salvador Dalí
p|Davut heykeli/Davidstatue/statue of David|Michelangelo
p|Sistina Şapeli/Sixtinische Kapelle/Sistine Chapel|Michelangelo
p|Kaplumbağa Terbiyecisi/Der Schildkrötenerzieher/The Tortoise Trainer|Osman Hamdi Bey
p|Selimiye Camii/Selimiye-Moschee/Selimiye Mosque|Mimar Sinan
p|Süleymaniye Camii/Süleymaniye-Moschee/Süleymaniye Mosque|Mimar Sinan
p|Sagrada Família|Antoni Gaudí
d|Titanic|James Cameron
d|Avatar|James Cameron
d|Terminatör/Terminator/The Terminator|James Cameron
d|Jaws/Der weiße Hai/Jaws|Steven Spielberg
d|E.T.|Steven Spielberg
d|Jurassic Park|Steven Spielberg
d|Schindler'in Listesi/Schindlers Liste/Schindler's List|Steven Spielberg
d|Başlangıç/Inception/Inception|Christopher Nolan
d|Yıldızlararası/Interstellar/Interstellar|Christopher Nolan
d|Oppenheimer|Christopher Nolan
d|Kara Şövalye/The Dark Knight/The Dark Knight|Christopher Nolan
d|Baba/Der Pate/The Godfather|Francis Ford Coppola
d|Ucuz Roman/Pulp Fiction/Pulp Fiction|Quentin Tarantino
d|Sapık/Psycho/Psycho|Alfred Hitchcock
d|Yıldız Savaşları/Star Wars/Star Wars|George Lucas
d|Forrest Gump|Robert Zemeckis
d|Matrix/Matrix/The Matrix|Lana ve Lilly Wachowski/Lana und Lilly Wachowski/Lana and Lilly Wachowski
d|Bir Zamanlar Anadolu'da/Once Upon a Time in Anatolia/Once Upon a Time in Anatolia|Nuri Bilge Ceylan
d|Kış Uykusu/Winterschlaf/Winter Sleep|Nuri Bilge Ceylan
d|Hababam Sınıfı|Ertem Eğilmez
s|Bohemian Rhapsody|Queen
s|Thriller|Michael Jackson
s|Billie Jean|Michael Jackson
s|Imagine|John Lennon
s|Yesterday|Beatles/die Beatles/the Beatles
s|Hey Jude|Beatles/die Beatles/the Beatles
s|Smells Like Teen Spirit|Nirvana
s|Hotel California|Eagles
s|99 Luftballons|Nena
s|Gülpembe|Barış Manço
s|Dönence|Barış Manço
s|Şımarık|Tarkan
s|Paramparça|Teoman
c|9. Senfoni/9. Sinfonie/Ninth Symphony|Ludwig van Beethoven
c|Ay Işığı Sonatı/Mondscheinsonate/Moonlight Sonata|Ludwig van Beethoven
c|Dört Mevsim/Die vier Jahreszeiten/The Four Seasons|Antonio Vivaldi
c|Sihirli Flüt/Die Zauberflöte/The Magic Flute|Wolfgang Amadeus Mozart
c|Türk Marşı/Türkischer Marsch/Turkish March|Wolfgang Amadeus Mozart
c|Kuğu Gölü/Schwanensee/Swan Lake|Pyotr Çaykovski/Pjotr Tschaikowski/Pyotr Tchaikovsky
c|Fındıkkıran/Der Nussknacker/The Nutcracker|Pyotr Çaykovski/Pjotr Tschaikowski/Pyotr Tchaikovsky
c|Carmen|Georges Bizet
`;

/** Buluş (eş adları `+` ile) | kişi | yıl */
export const INVENTIONS = `
telefon/Telefon/telephone+phone|Alexander Graham Bell|1876
matbaa+baskı makinesi/Buchdruck+Buchdruck mit beweglichen Lettern/printing press|Johannes Gutenberg|1450
buhar makinesi+buharlı makine/Dampfmaschine/steam engine|Thomas Newcomen, James Watt (geliştiren/verbessert/improved)|1712
radyo/Radio/radio|Guglielmo Marconi|1895
dinamit/Dynamit/dynamite|Alfred Nobel|1867
penisilin/Penicillin/penicillin|Alexander Fleming|1928
röntgen+röntgen ışınları+x ışınları/Röntgenstrahlen/x rays+x ray|Wilhelm Conrad Röntgen|1895
radyum/Radium/radium|Marie ve Pierre Curie/Marie und Pierre Curie/Marie and Pierre Curie|1898
otomobil+araba/Auto+Automobil/car+automobile|Carl Benz|1886
dizel motor/Dieselmotor/diesel engine|Rudolf Diesel|1893
uçak/Flugzeug+Motorflugzeug/airplane+aeroplane+plane|Wright Kardeşler/Brüder Wright/Wright brothers|1903
televizyon/Fernseher+Fernsehen/television+tv|John Logie Baird, Philo Farnsworth|1926
bilgisayar/Computer/computer|Konrad Zuse (Z3)|1941
world wide web+web/World Wide Web/world wide web+web|Tim Berners-Lee|1989
ampul+elektrik ampulü/Glühbirne+Glühlampe/light bulb+lightbulb|Thomas Edison (kullanışlı ilk ampul/erste brauchbare/first practical one)|1879
fonograf/Phonograph/phonograph|Thomas Edison|1877
pil+elektrik pili/Batterie/battery|Alessandro Volta|1800
teleskop/Teleskop+Fernrohr/telescope|Hans Lippershey|1608
termometre+cıvalı termometre/Quecksilberthermometer/mercury thermometer|Daniel Gabriel Fahrenheit|1714
paratoner/Blitzableiter/lightning rod|Benjamin Franklin|1752
çiçek aşısı/Pockenimpfung/smallpox vaccine|Edward Jenner|1796
kuduz aşısı/Tollwutimpfung/rabies vaccine|Louis Pasteur|1885
pastörizasyon/Pasteurisierung/pasteurization+pasteurisation|Louis Pasteur|1864
helikopter/Hubschrauber/helicopter|Igor Sikorsky|1939
mors alfabesi/Morsealphabet+Morsecode/morse code|Samuel Morse|1838
braille alfabesi+körler alfabesi/Blindenschrift+Brailleschrift/braille|Louis Braille|1825
yerçekimi+yer çekimi/Schwerkraft/gravity|Isaac Newton (yasasını yazan/beschrieb das Gesetz/described the law)|1687
basketbol/Basketball/basketball|James Naismith|1891
dna yapısı+dnanın yapısı/Struktur der DNA/structure of dna|James Watson, Francis Crick, Rosalind Franklin|1953
periyodik tablo/Periodensystem/periodic table|Dmitri Mendeleyev/Dmitri Mendelejew/Dmitri Mendeleev|1869
amerika/Amerika/america|Kristof Kolomb/Christoph Kolumbus/Christopher Columbus|1492
facebook/Facebook/facebook|Mark Zuckerberg|2004
linux/Linux/linux|Linus Torvalds|1991
python/Python/python|Guido van Rossum|1991
minecraft/Minecraft/minecraft|Markus Persson (Notch)|2009
tetris/Tetris/tetris|Aleksey Pajitnov/Alexei Paschitnow/Alexey Pajitnov|1984
`;

/** Ad (eş adları `+` ile) | doğum | ölüm | doğduğu yer | kim olduğu */
export const PEOPLE = `
Mustafa Kemal Atatürk+Atatürk+Mustafa Kemal|1881|10.11.1938|Selanik/Thessaloniki/Thessaloniki|Türkiye Cumhuriyeti'nin kurucusu ve ilk cumhurbaşkanı/der Gründer und erste Präsident der Republik Türkei/the founder and first president of the Republic of Türkiye
Albert Einstein+Einstein|14.3.1879|18.4.1955|Ulm|görelilik kuramını kuran, 1921 Nobel ödüllü fizikçi/der Physiker, der die Relativitätstheorie aufstellte und 1921 den Nobelpreis erhielt/the physicist who developed the theory of relativity and won the 1921 Nobel Prize
Marie Curie+Curie|7.11.1867|4.7.1934|Varşova/Warschau/Warsaw|radyoaktivite üzerine çalışan, radyumu ve polonyumu bulan, iki Nobel ödüllü bilim insanı/die Physikerin und Chemikerin, die Radium und Polonium entdeckte und zwei Nobelpreise bekam/the physicist and chemist who discovered radium and polonium and won two Nobel Prizes
Isaac Newton+Newton|4.1.1643|31.3.1727|Woolsthorpe, İngiltere/Woolsthorpe, England/Woolsthorpe, England|hareket ve kütle çekimi yasalarını yazan fizikçi ve matematikçi/der Physiker und Mathematiker, der die Gesetze von Bewegung und Schwerkraft formulierte/the physicist and mathematician who set out the laws of motion and gravity
Nikola Tesla+Tesla|10.7.1856|7.1.1943|Smiljan, bugünkü Hırvatistan/Smiljan, heute Kroatien/Smiljan, in today's Croatia|alternatif akım üzerine çalışan mucit/der Erfinder, der die Wechselstromtechnik prägte/the inventor who shaped alternating current technology
Leonardo da Vinci+da Vinci|15.4.1452|2.5.1519|Vinci, İtalya/Vinci, Italien/Vinci, Italy|Mona Lisa'yı yapan İtalyan ressam, mühendis ve bilim insanı/der italienische Maler, Ingenieur und Forscher, der die Mona Lisa malte/the Italian painter, engineer and scientist who painted the Mona Lisa
Ludwig van Beethoven+Beethoven|17.12.1770|26.3.1827|Bonn|sağır olduktan sonra da beste yapmayı sürdüren Alman besteci/der deutsche Komponist, der auch nach seiner Ertaubung weiterkomponierte/the German composer who went on composing after losing his hearing
Wolfgang Amadeus Mozart+Mozart|27.1.1756|5.12.1791|Salzburg|600'den fazla eser bırakan Avusturyalı besteci/der österreichische Komponist mit mehr als 600 Werken/the Austrian composer of more than 600 works
Johann Sebastian Bach+Bach|31.3.1685|28.7.1750|Eisenach|Barok dönemin en önemli bestecilerinden biri/einer der wichtigsten Komponisten des Barock/one of the most important composers of the Baroque
William Shakespeare+Shakespeare|1564|23.4.1616|Stratford-upon-Avon|Hamlet ve Romeo ve Juliet'i yazan İngiliz oyun yazarı ve şair/der englische Dramatiker und Dichter von „Hamlet“ und „Romeo und Julia“/the English playwright and poet of Hamlet and Romeo and Juliet
Johann Wolfgang von Goethe+Goethe|28.8.1749|22.3.1832|Frankfurt|Faust'u yazan Alman şair ve yazar/der deutsche Dichter, der „Faust“ schrieb/the German poet who wrote Faust
Friedrich Schiller+Schiller|10.11.1759|9.5.1805|Marbach|Haydutlar'ı yazan Alman şair ve oyun yazarı/der deutsche Dichter und Dramatiker von „Die Räuber“/the German poet and playwright of The Robbers
Vincent van Gogh+van Gogh|30.3.1853|29.7.1890|Zundert, Hollanda/Zundert, Niederlande/Zundert, the Netherlands|Yıldızlı Gece'yi yapan Hollandalı ressam/der niederländische Maler der „Sternennacht“/the Dutch painter of The Starry Night
Pablo Picasso+Picasso|25.10.1881|8.4.1973|Málaga, İspanya/Málaga, Spanien/Málaga, Spain|kübizmin öncüsü İspanyol ressam/der spanische Maler und Mitbegründer des Kubismus/the Spanish painter who helped found Cubism
Frida Kahlo|6.7.1907|13.7.1954|Mexico City, Meksika/Mexiko-Stadt, Mexiko/Mexico City, Mexico|otoportreleriyle tanınan Meksikalı ressam/die mexikanische Malerin, bekannt für ihre Selbstporträts/the Mexican painter known for her self-portraits
Michelangelo|6.3.1475|18.2.1564|Caprese, İtalya/Caprese, Italien/Caprese, Italy|Davut heykelini ve Sistina Şapeli'nin tavanını yapan sanatçı/der Künstler, der den David und die Decke der Sixtinischen Kapelle schuf/the artist who made David and painted the Sistine Chapel ceiling
Galileo Galilei+Galileo|15.2.1564|8.1.1642|Pisa|teleskopla Jüpiter'in uydularını bulan İtalyan gökbilimci/der italienische Astronom, der mit dem Fernrohr die Jupitermonde entdeckte/the Italian astronomer who found Jupiter's moons with a telescope
Charles Darwin+Darwin|12.2.1809|19.4.1882|Shrewsbury, İngiltere/Shrewsbury, England/Shrewsbury, England|doğal seçilimle evrim kuramını ortaya koyan doğa bilimci/der Naturforscher, der die Evolution durch natürliche Auslese erklärte/the naturalist who explained evolution by natural selection
Alan Turing+Turing|23.6.1912|7.6.1954|Londra/London/London|bilgisayar biliminin kurucularından, Enigma şifresinin çözülmesinde payı büyük olan matematikçi/der Mathematiker, der die Informatik mitbegründete und half, die Enigma zu entschlüsseln/the mathematician who helped found computer science and break the Enigma code
Ada Lovelace|10.12.1815|27.11.1852|Londra/London/London|ilk bilgisayar programı sayılan algoritmayı yazan matematikçi/die Mathematikerin, die das wohl erste Computerprogramm schrieb/the mathematician who wrote what is considered the first computer program
Konrad Zuse+Zuse|22.6.1910|18.12.1995|Berlin|1941'de ilk çalışan programlanabilir bilgisayarı, Z3'ü yapan mühendis/der Ingenieur, der 1941 mit der Z3 den ersten funktionsfähigen programmierbaren Computer baute/the engineer who built the Z3, the first working programmable computer, in 1941
Stephen Hawking+Hawking|8.1.1942|14.3.2018|Oxford|kara delikler üzerine çalışan İngiliz fizikçi/der britische Physiker, der Schwarze Löcher erforschte/the British physicist who studied black holes
Neil Armstrong+Armstrong|5.8.1930|25.8.2012|Wapakoneta, ABD/Wapakoneta, USA/Wapakoneta, USA|20 Temmuz 1969'da Ay'a ilk ayak basan astronot/der Astronaut, der am 20. Juli 1969 als erster Mensch den Mond betrat/the astronaut who on 20 July 1969 became the first person on the Moon
Yuri Gagarin+Gagarin/Juri Gagarin+Gagarin/Yuri Gagarin+Gagarin|9.3.1934|27.3.1968|Kluşino, Rusya/Kluschino, Russland/Klushino, Russia|12 Nisan 1961'de uzaya çıkan ilk insan/der Kosmonaut, der am 12. April 1961 als erster Mensch ins All flog/the cosmonaut who on 12 April 1961 became the first human in space
Fatih Sultan Mehmet+Fatih Sultan Mehmed+Fatih/Mehmed II.+Mehmed der Eroberer/Mehmed II+Mehmed the Conqueror|30.3.1432|3.5.1481|Edirne|1453'te İstanbul'u fetheden Osmanlı padişahı/der osmanische Sultan, der 1453 Konstantinopel eroberte/the Ottoman sultan who conquered Constantinople in 1453
Kanuni Sultan Süleyman+Kanuni/Süleyman der Prächtige/Suleiman the Magnificent|6.11.1494|6.9.1566|Trabzon|en uzun süre tahtta kalan Osmanlı padişahı/der am längsten regierende osmanische Sultan/the longest-reigning Ottoman sultan
Mimar Sinan/Sinan/Mimar Sinan+Sinan|1488|1588|Kayseri|Süleymaniye ve Selimiye camilerini yapan Osmanlı baş mimarı/der osmanische Hofarchitekt der Süleymaniye- und der Selimiye-Moschee/the Ottoman chief architect of the Süleymaniye and Selimiye mosques
Orhan Pamuk|7.6.1952||İstanbul/Istanbul/Istanbul|2006'da Nobel Edebiyat Ödülü'nü alan Türk yazar/der türkische Schriftsteller, der 2006 den Literaturnobelpreis erhielt/the Turkish novelist who won the 2006 Nobel Prize in Literature
Aziz Sancar|8.9.1946||Savur, Mardin|DNA onarımı çalışmasıyla 2015 Nobel Kimya Ödülü'nü alan Türk bilim insanı/der türkische Forscher, der 2015 für seine Arbeit zur DNA-Reparatur den Chemienobelpreis erhielt/the Turkish scientist who shared the 2015 Nobel Prize in Chemistry for his work on DNA repair
Nazım Hikmet|15.1.1902|3.6.1963|Selanik/Thessaloniki/Thessaloniki|modern Türk şiirinin öncülerinden şair/der Dichter, der die moderne türkische Lyrik prägte/the poet who shaped modern Turkish poetry
Yaşar Kemal|6.10.1923|28.2.2015|Osmaniye|İnce Memed'in yazarı/der Autor von „Memed mein Falke“/the author of Memed, My Hawk
Barış Manço|2.1.1943|1.2.1999|İstanbul/Istanbul/Istanbul|Anadolu rock müziğinin öncülerinden şarkıcı ve televizyon yapımcısı/der Sänger und Fernsehmacher, der den Anadolu-Rock mitbegründete/the singer and TV host who helped found Anatolian rock
Sabiha Gökçen|22.3.1913|22.3.2001|Bursa|dünyanın ilk kadın savaş pilotu sayılan havacı/die Fliegerin, die als erste Kampfpilotin der Welt gilt/the aviator regarded as the world's first female fighter pilot
Cahit Arf|24.10.1910|26.12.1997|Selanik/Thessaloniki/Thessaloniki|Arf değişmeziyle tanınan Türk matematikçi/der türkische Mathematiker, bekannt für die Arf-Invariante/the Turkish mathematician known for the Arf invariant
Halide Edib Adıvar+Halide Edip Adıvar+Halide Edip+Halide Edib|1884|9.1.1964|İstanbul/Istanbul/Istanbul|Sinekli Bakkal ve Ateşten Gömlek'in yazarı, Kurtuluş Savaşı'na da katılan romancı/die Schriftstellerin, die auch am türkischen Befreiungskrieg teilnahm/the novelist who also took part in the Turkish War of Independence
Amelia Earhart|24.7.1897|2.7.1937|Atchison, ABD/Atchison, USA/Atchison, USA|1932'de Atlas Okyanusu'nu tek başına uçakla geçen ilk kadın pilot; 1937'de kayboldu/die Pilotin, die 1932 als erste Frau allein über den Atlantik flog; 1937 verschwand sie/the pilot who in 1932 became the first woman to fly solo across the Atlantic; she vanished in 1937
Mahatma Gandhi+Gandhi|2.10.1869|30.1.1948|Porbandar, Hindistan/Porbandar, Indien/Porbandar, India|Hindistan'ı şiddetsiz direnişle bağımsızlığa götüren önder/der Anführer des gewaltlosen Widerstands für Indiens Unabhängigkeit/the leader of India's non-violent struggle for independence
Martin Luther King+Martin Luther King Jr|15.1.1929|4.4.1968|Atlanta|ABD'de siyahların eşit hakları için mücadele eden önder/der Anführer der Bürgerrechtsbewegung in den USA/the leader of the American civil rights movement
Nelson Mandela+Mandela|18.7.1918|5.12.2013|Mvezo, Güney Afrika/Mvezo, Südafrika/Mvezo, South Africa|ırk ayrımına karşı mücadele eden ve 1994'te Güney Afrika'nın ilk siyahi cumhurbaşkanı olan önder/der Kämpfer gegen die Apartheid und 1994 erste schwarze Präsident Südafrikas/the anti-apartheid leader who in 1994 became South Africa's first Black president
Abraham Lincoln+Lincoln|12.2.1809|15.4.1865|Hodgenville, ABD/Hodgenville, USA/Hodgenville, USA|köleliğin kaldırılmasını sağlayan 16. ABD başkanı/der 16. Präsident der USA, der die Sklaverei abschaffte/the 16th US president, who abolished slavery
George Washington|22.2.1732|14.12.1799|Virginia|ABD'nin ilk başkanı/der erste Präsident der USA/the first president of the United States
Napolyon+Napolyon Bonapart/Napoleon+Napoleon Bonaparte/Napoleon+Napoleon Bonaparte|15.8.1769|5.5.1821|Ajaccio, Korsika/Ajaccio, Korsika/Ajaccio, Corsica|Avrupa'nın büyük bölümünü ele geçiren Fransız imparatoru/der französische Kaiser, der große Teile Europas eroberte/the French emperor who conquered much of Europe
Konrad Adenauer+Adenauer|5.1.1876|19.4.1967|Köln/Köln/Cologne|Federal Almanya'nın ilk başbakanı/der erste Bundeskanzler der Bundesrepublik Deutschland/the first chancellor of West Germany
Steve Jobs|24.2.1955|5.10.2011|San Francisco|Apple'ın kurucularından iş insanı/der Mitgründer von Apple/the co-founder of Apple
Bill Gates|28.10.1955||Seattle|Microsoft'un kurucularından iş insanı/der Mitgründer von Microsoft/the co-founder of Microsoft
Elon Musk|28.6.1971||Pretoria, Güney Afrika/Pretoria, Südafrika/Pretoria, South Africa|SpaceX'in kurucusu ve Tesla'nın yöneticisi/der Gründer von SpaceX und Chef von Tesla/the founder of SpaceX and head of Tesla
Kristof Kolomb/Christoph Kolumbus+Kolumbus/Christopher Columbus+Columbus|1451|20.5.1506|Cenova/Genua/Genoa|1492'de Atlas Okyanusu'nu geçip Amerika'ya ulaşan denizci/der Seefahrer, der 1492 über den Atlantik nach Amerika gelangte/the navigator who crossed the Atlantic to the Americas in 1492
Cengiz Han/Dschingis Khan/Genghis Khan|1162|1227|Moğolistan/Mongolei/Mongolia|Moğol İmparatorluğu'nun kurucusu/der Gründer des Mongolischen Reiches/the founder of the Mongol Empire
Kleopatra+Kleopatra VII/Kleopatra/Cleopatra|MÖ 69/69 v. Chr./69 BC|MÖ 30/30 v. Chr./30 BC|İskenderiye/Alexandria/Alexandria|Eski Mısır'ın son firavunu/die letzte Pharaonin des alten Ägypten/the last pharaoh of ancient Egypt
Sokrates/Sokrates/Socrates|MÖ 470/470 v. Chr./470 BC|MÖ 399/399 v. Chr./399 BC|Atina/Athen/Athens|soru sorarak düşündüren Yunan filozof, Platon'un öğretmeni/der griechische Philosoph, Lehrer Platons/the Greek philosopher who taught Plato
Aristoteles/Aristoteles/Aristotle|MÖ 384/384 v. Chr./384 BC|MÖ 322/322 v. Chr./322 BC|Stagira|mantığın kurucusu Yunan filozof, Büyük İskender'in öğretmeni/der griechische Philosoph, Begründer der Logik und Lehrer Alexanders des Großen/the Greek philosopher who founded logic and taught Alexander the Great
Sigmund Freud+Freud|6.5.1856|23.9.1939|Příbor, bugünkü Çekya/Příbor, heute Tschechien/Příbor, in today's Czechia|psikanalizin kurucusu Avusturyalı hekim/der österreichische Arzt, der die Psychoanalyse begründete/the Austrian doctor who founded psychoanalysis
Johannes Gutenberg+Gutenberg|1400|3.2.1468|Mainz|Avrupa'da hareketli harflerle baskıyı geliştiren usta/der Erfinder des Buchdrucks mit beweglichen Lettern in Europa/the man who introduced printing with movable type to Europe
Hypatia/Hypatia/Hypatia|360|415|İskenderiye/Alexandria/Alexandria|İskenderiyeli matematikçi, gökbilimci ve filozof/die Mathematikerin, Astronomin und Philosophin aus Alexandria/the mathematician, astronomer and philosopher of Alexandria
Lionel Messi+Messi|24.6.1987||Rosario, Arjantin/Rosario, Argentinien/Rosario, Argentina|2022 Dünya Kupası'nı kazanan Arjantinli futbolcu/der argentinische Fußballer, Weltmeister 2022/the Argentine footballer who won the 2022 World Cup
Cristiano Ronaldo+Ronaldo|5.2.1985||Funchal, Portekiz/Funchal, Portugal/Funchal, Portugal|beş Altın Top sahibi Portekizli futbolcu/der portugiesische Fußballer mit fünf Ballons d'Or/the Portuguese footballer with five Ballons d'Or
Michael Jackson|29.8.1958|25.6.2009|Gary, ABD/Gary, USA/Gary, USA|“Popun Kralı” diye anılan şarkıcı/der Sänger, bekannt als „King of Pop“/the singer known as the King of Pop
`;

/** Karşılaştırma: tür | ad (tr/de/en, eş adları `+` ile) | değer. Aynı türdekiler karşılaştırılır. */
export const MEASURES = `
cap|Merkür/Merkur/Mercury|4879
cap|Venüs/Venus/Venus|12104
cap|Dünya+yer/Erde/Earth|12742
cap|Mars|6779
cap|Jüpiter/Jupiter/Jupiter|139820
cap|Satürn/Saturn/Saturn|116460
cap|Uranüs/Uranus/Uranus|50724
cap|Neptün/Neptun/Neptune|49244
cap|Plüton/Pluto/Pluto|2377
cap|Ay/Mond/Moon|3474
cap|Güneş/Sonne/Sun|1392700
gunes|Merkür/Merkur/Mercury|58
gunes|Venüs/Venus/Venus|108
gunes|Dünya/Erde/Earth|150
gunes|Mars|228
gunes|Jüpiter/Jupiter/Jupiter|778
gunes|Satürn/Saturn/Saturn|1434
gunes|Uranüs/Uranus/Uranus|2871
gunes|Neptün/Neptun/Neptune|4495
nehir|Nil/Nil/Nile|6650
nehir|Amazon/Amazonas/Amazon|6400
nehir|Yangtze/Jangtse/Yangtze|6300
nehir|Mississippi|3770
nehir|Tuna/Donau/Danube|2850
nehir|Volga/Wolga/Volga|3530
nehir|Fırat/Euphrat/Euphrates|2800
nehir|Dicle/Tigris/Tigris|1900
nehir|Kızılırmak|1355
nehir|Sakarya|824
nehir|Ren/Rhein/Rhine|1230
nehir|Elbe|1094
nehir|Sen/Seine/Seine|777
nehir|Thames/Themse/Thames|346
nehir|Weser|452
dag|Everest+Everest Dağı/Everest+Mount Everest/Everest+Mount Everest|8849
dag|K2|8611
dag|Ağrı Dağı+Ağrı/Ararat/Ararat+Mount Ararat|5137
dag|Kilimanjaro/Kilimandscharo/Kilimanjaro|5895
dag|Mont Blanc+Mont Blanc Dağı|4806
dag|Matterhorn|4478
dag|Zugspitze|2962
dag|Uludağ|2543
dag|Erciyes+Erciyes Dağı|3917
dag|Fuji+Fuji Dağı/Fuji/Fuji+Mount Fuji|3776
dag|Olimpos+Olimpos Dağı/Olymp/Olympus+Mount Olympus|2917
yapi|Eyfel Kulesi/Eiffelturm/Eiffel Tower|330
yapi|Burç Halife+Burj Khalifa/Burj Khalifa/Burj Khalifa|828
yapi|Özgürlük Heykeli/Freiheitsstatue/Statue of Liberty|93
yapi|Galata Kulesi/Galataturm/Galata Tower|63
yapi|Pisa Kulesi/Schiefer Turm von Pisa/Leaning Tower of Pisa|56
yapi|Keops Piramidi/Cheops-Pyramide/Great Pyramid of Giza|139
yapi|Empire State Binası/Empire State Building/Empire State Building|443
yapi|Kölner Dom+Köln Katedrali/Kölner Dom/Cologne Cathedral|157
yapi|Big Ben|96
yapi|Berlin Televizyon Kulesi/Berliner Fernsehturm+Fernsehturm/Berlin TV Tower|368
hiz|ışık/Licht/light|1079252849
hiz|ses/Schall/sound|1235
hiz|çita/Gepard/cheetah|100
hiz|aslan/Löwe/lion|80
hiz|at/Pferd/horse|70
hiz|tavşan/Hase/hare+rabbit|70
hiz|insan/Mensch/human|45
hiz|kedi/Katze/cat|48
hiz|köpek/Hund/dog|45
hiz|gökdoğan+şahin/Wanderfalke/peregrine falcon|320
hiz|kaplan/Tiger/tiger|60
hiz|zürafa/Giraffe/giraffe|60
hiz|fil/Elefant/elephant|40
hiz|kaplumbağa/Schildkröte/tortoise+turtle|1
hiz|yolcu uçağı+uçak/Flugzeug/plane+airplane|900
kilo|mavi balina+balina/Blauwal/blue whale+whale|150000
kilo|fil/Elefant/elephant|6000
kilo|gergedan/Nashorn/rhino+rhinoceros|2300
kilo|su aygırı/Nilpferd+Flusspferd/hippo+hippopotamus|1500
kilo|zürafa/Giraffe/giraffe|1200
kilo|at/Pferd/horse|500
kilo|ayı/Bär/bear|300
kilo|kutup ayısı/Eisbär/polar bear|450
kilo|aslan/Löwe/lion|190
kilo|kaplan/Tiger/tiger|220
kilo|goril/Gorilla/gorilla|160
kilo|köpek balığı+büyük beyaz köpek balığı/Weißer Hai+Hai/great white shark+shark|1100
yogun|altın/Gold/gold|19.3
yogun|gümüş/Silber/silver|10.5
yogun|kurşun/Blei/lead|11.3
yogun|demir/Eisen/iron|7.9
yogun|bakır/Kupfer/copper|9
yogun|alüminyum/Aluminium/aluminium+aluminum|2.7
yogun|su/Wasser/water|1
okyanus|Pasifik+Büyük Okyanus/Pazifik+Pazifischer Ozean/Pacific+Pacific Ocean|165
okyanus|Atlantik+Atlas Okyanusu/Atlantik/Atlantic+Atlantic Ocean|106
okyanus|Hint Okyanusu/Indischer Ozean/Indian Ocean|70
kita|Asya/Asien/Asia|44.6
kita|Afrika/Afrika/Africa|30.4
kita|Kuzey Amerika/Nordamerika/North America|24.7
kita|Güney Amerika/Südamerika/South America|17.8
kita|Antarktika/Antarktis/Antarctica|14
kita|Avrupa/Europa/Europe|10.2
sehir|İstanbul/Istanbul/Istanbul|15.7
sehir|Ankara|5.9
sehir|İzmir/Izmir/Izmir|4.5
sehir|Berlin|3.7
sehir|Hamburg|1.9
sehir|Münih/München/Munich|1.5
sehir|Köln/Köln/Cologne|1.1
sehir|Londra/London/London|9
sehir|Paris|2.1
sehir|New York|8.3
sehir|Tokyo/Tokio/Tokyo|14
sehir|Moskova/Moskau/Moscow|13
sehir|Roma/Rom/Rome|2.8
sehir|Madrid|3.4
sehir|Viyana/Wien/Vienna|2
`;

/** Kısa bilgiler. Anahtar satırı: tr | de | en (yazımı \`pack-why.ts\` ile aynı), sonra üç cevap. */
export const SHORT = `
dunya/yer kac/kat uydu/ay|erde wie/viele monde|earth many moons
Dünya'nın tek doğal uydusu Ay'dır.
Die Erde hat einen natürlichen Mond.
The Earth has one natural moon.
satur (en) buyuk uydu|grosster (mond) saturn|largest/biggest moon saturn
Satürn'ün en büyük uydusu Titan'dır.
Der größte Mond des Saturn ist Titan.
Saturn's largest moon is Titan.
jupiter (en) buyuk uydu|grosster (mond) jupiter|largest/biggest moon jupiter
Jüpiter'in ve Güneş Sistemi'nin en büyük uydusu Ganymede'dir.
Der größte Mond des Jupiter und des Sonnensystems ist Ganymed.
Jupiter's largest moon, and the largest in the solar system, is Ganymede.
gunes/gunese (en) uzak gezegen|planet weitesten sonne (entfernt/weg);entferntester/ausserster planet (sonne/sonnensystem)|farthest/furthest planet (sun)
Güneş'e en uzak gezegen Neptün'dür.
Am weitesten von der Sonne entfernt ist der Planet Neptun.
The planet farthest from the Sun is Neptune.
gunes/gunese (en) yakin gezegen|planet nachsten sonne;nachster planet sonne|closest/nearest planet sun
Güneş'e en yakın gezegen Merkür'dür.
Der sonnennächste Planet ist Merkur.
The planet closest to the Sun is Mercury.
gunes/gunese (en) yakin yildiz;(en) yakin yildiz (dunya)|nachster stern (sonne/erde)|closest/nearest star (sun/earth)
Bize en yakın yıldız Güneş'tir; ondan sonra 4,2 ışık yılı uzaktaki Proxima Centauri gelir.
Der nächste Stern ist die Sonne, danach kommt Proxima Centauri in 4,2 Lichtjahren Entfernung.
The nearest star is the Sun; after it comes Proxima Centauri, 4.2 light years away.
(en) buyuk gezegen (gunes) (sistem)|grosster/grosste planet (sonnensystem)|largest/biggest planet (solar) (system)
En büyük gezegen Jüpiter'dir; çapı Dünya'nınkinin yaklaşık 11 katıdır.
Der größte Planet ist Jupiter, sein Durchmesser ist etwa elfmal so groß wie der der Erde.
The largest planet is Jupiter, about eleven times as wide as the Earth.
(en) kucuk gezegen (gunes) (sistem)|kleinster/kleinste planet (sonnensystem)|smallest planet (solar) (system)
En küçük gezegen Merkür'dür.
Der kleinste Planet ist Merkur.
The smallest planet is Mercury.
(en) sicak gezegen (gunes) (sistem)|heissester/heisseste planet (sonnensystem)|hottest planet (solar) (system)
En sıcak gezegen Venüs'tür: kalın atmosferi ısıyı tuttuğu için yüzeyi yaklaşık 465 derecedir.
Der heißeste Planet ist Venus: die dichte Atmosphäre hält die Wärme, an der Oberfläche sind es rund 465 Grad.
The hottest planet is Venus: its thick atmosphere traps heat and the surface is about 465 degrees Celsius.
kizil/kirmizi gezegen|(rote/roter) planet;rote planet|red planet
Kızıl Gezegen denilen Mars'tır; rengi yüzeyindeki demir pasından gelir.
Der Rote Planet ist der Mars; die Farbe kommt vom Eisenoxid an der Oberfläche.
The Red Planet is Mars; its colour comes from iron rust on the surface.
halka gezegen|planet ringe/ringen|planet rings
Halkalarıyla ünlü gezegen Satürn'dür. Jüpiter, Uranüs ve Neptün'ün de sönük halkaları var.
Der Planet mit den berühmten Ringen ist Saturn. Auch Jupiter, Uranus und Neptun haben schwache Ringe.
The planet famous for its rings is Saturn. Jupiter, Uranus and Neptune have faint ones too.
kac gezegen (var) (gunes) (sistem);gezegen (say/isim/ad) (gunes) (sistem)|viele planeten (gibt) (sonnensystem);planeten (sonnensystem)|many planets (solar) (system);planets solar (system)
Güneş Sistemi'nde sekiz gezegen var: Merkür, Venüs, Dünya, Mars, Jüpiter, Satürn, Uranüs ve Neptün.
Im Sonnensystem gibt es acht Planeten: Merkur, Venus, Erde, Mars, Jupiter, Saturn, Uranus und Neptun.
There are eight planets in the solar system: Mercury, Venus, Earth, Mars, Jupiter, Saturn, Uranus and Neptune.
dunya gunes (etraf/cevre) kac/kadar (gun/zaman/sure) (dolas/don/tur/tamamla)|erde (lange) (braucht) (sonne) umlauf/umkreist/umrundet/umrunden|long earth (take) (orbit/around/round/go) sun
Dünya, Güneş'in çevresini yaklaşık 365,24 günde dolaşır.
Die Erde braucht für einen Umlauf um die Sonne rund 365,24 Tage.
The Earth takes about 365.24 days to orbit the Sun.
ay dunya (etraf/cevre) kac/kadar gun/zaman/sure (dolas/don/tur)|mond (lange) (braucht) erde (umlauf/umkreist/umrundet)|long moon (take) (orbit/around/go) earth
Ay, Dünya'nın çevresini yaklaşık 27,3 günde dolaşır.
Der Mond umkreist die Erde in rund 27,3 Tagen.
The Moon orbits the Earth in about 27.3 days.
gunes isi/isigi/isik dunya (kac/kadar) (dakika/zaman/sure) (gel/ulas)|lange (braucht) licht sonne (erde)|long light sun (take/earth/reach/get)
Güneş ışığı Dünya'ya yaklaşık 8 dakika 20 saniyede ulaşır.
Das Licht der Sonne braucht etwa 8 Minuten und 20 Sekunden bis zur Erde.
Sunlight takes about 8 minutes and 20 seconds to reach the Earth.
isik hiz/hizi;isik saniye (kac/kilometre/km/metre/yol/al/git)|lichtgeschwindigkeit;schnell licht;geschwindigkeit licht|speed light;fast light (travel)
Işık boşlukta saniyede yaklaşık 299.792 kilometre yol alır.
Licht legt im Vakuum rund 299.792 Kilometer pro Sekunde zurück.
Light travels about 299,792 kilometres per second in a vacuum.
ses hiz/hizi|schallgeschwindigkeit;schnell schall;geschwindigkeit schall|speed sound;fast sound (travel)
Ses havada saniyede yaklaşık 343 metre, yani saatte 1.235 kilometre yol alır.
Schall legt in der Luft etwa 343 Meter pro Sekunde zurück, das sind 1.235 Kilometer pro Stunde.
Sound travels about 343 metres per second in air, or 1,235 kilometres per hour.
ay uzak (dunya) (kadar/kac);ay dunya uzak/mesafe (kadar/kac)|weit mond (entfernt/weg/erde);entfernung mond (erde)|far moon (away/earth);distance moon (earth)
Ay'ın Dünya'ya ortalama uzaklığı yaklaşık 384.400 kilometredir.
Der Mond ist im Mittel rund 384.400 Kilometer von der Erde entfernt.
The Moon is on average about 384,400 kilometres from the Earth.
gunes uzak (dunya) (kadar/kac);gunes dunya uzak/mesafe (kadar/kac)|weit sonne (entfernt/weg/erde);entfernung sonne (erde)|far sun (away/earth);distance sun (earth)
Güneş'in Dünya'ya uzaklığı yaklaşık 150 milyon kilometredir.
Die Sonne ist rund 150 Millionen Kilometer von der Erde entfernt.
The Sun is about 150 million kilometres from the Earth.
dunya (kac) yas/yasinda|alt erde|old earth
Dünya yaklaşık 4,5 milyar yaşında.
Die Erde ist rund 4,5 Milliarden Jahre alt.
The Earth is about 4.5 billion years old.
evren (kac) yas/yasinda|alt universum/weltall|old universe
Evren yaklaşık 13,8 milyar yaşında.
Das Universum ist rund 13,8 Milliarden Jahre alt.
The universe is about 13.8 billion years old.
gunes yildiz/gezegen (mi)|sonne stern/planet|sun star/planet
Güneş bir yıldızdır: kendi ışığını üreten dev bir gaz küresi.
Die Sonne ist ein Stern, eine riesige Gaskugel, die selbst leuchtet.
The Sun is a star: a huge ball of gas that makes its own light.
uzay (cik/git) ilk (insan/kisi/adam/kim)|erster/erste mensch (weltraum/weltall/all)|first person/human/man space
Uzaya çıkan ilk insan, 12 Nisan 1961'de Yuri Gagarin oldu.
Der erste Mensch im Weltraum war am 12. April 1961 Juri Gagarin.
The first human in space was Yuri Gagarin, on 12 April 1961.
ilk kadin uzay/kozmonot/astronot (cik/kim)|erste frau (weltraum/weltall/all)|first woman space
Uzaya çıkan ilk kadın, 1963'te Valentina Tereşkova oldu.
Die erste Frau im Weltraum war 1963 Walentina Tereschkowa.
The first woman in space was Valentina Tereshkova, in 1963.
ay/aya/ayda (ilk) (kim/insan/kisi) (cik/git/bas/ayak/yuru) ilk/cikti/basti (ayak/insan/kisi/kim)|erster/erste mensch mond|first person/human/man moon
Ay'a ilk ayak basan insan, 20 Temmuz 1969'da Neil Armstrong'dur.
Der erste Mensch auf dem Mond war am 20. Juli 1969 Neil Armstrong.
The first person on the Moon was Neil Armstrong, on 20 July 1969.
ay/aya zaman/yil (ilk) (cikil/gidil/ayak/cikti/gitti) (basil)|mondlandung (wann/war)|moon landing (when/first)
İnsanlar Ay'a ilk kez 20 Temmuz 1969'da, Apollo 11 ile indi.
Die erste bemannte Mondlandung war am 20. Juli 1969 mit Apollo 11.
People first landed on the Moon on 20 July 1969, with Apollo 11.
su (kimyasal) formul|(chemische) formel wasser|(chemical) formula water
Suyun formülü H2O'dur: iki hidrojen, bir oksijen atomu.
Die Formel von Wasser ist H2O: zwei Wasserstoffatome und ein Sauerstoffatom.
The formula of water is H2O: two hydrogen atoms and one oxygen atom.
tuz (sofra/kimyasal) formul;sofra tuz (kimyasal) formul|(chemische) formel (kochsalz/salz/speisesalz) (salz/kochsalz)|(chemical) formula salt (table);formula table salt
Sofra tuzunun formülü NaCl, yani sodyum klorürdür.
Kochsalz ist Natriumchlorid, NaCl.
Table salt is sodium chloride, NaCl.
karbondioksit formul|formel kohlendioxid/kohlenstoffdioxid|formula carbon dioxide
Karbondioksitin formülü CO2'dir.
Kohlendioxid hat die Formel CO2.
Carbon dioxide is CO2.
su kac/derece/nokta kayna (derece/deniz/seviye/nokta)|temperatur wasser kocht/siedet;siedepunkt wasser;grad wasser kocht|temperature water boil;boiling point water;water boil (temperature)
Su, deniz seviyesinde 100 °C'de, yani 212 °F'de kaynar; yükseklere çıkıldıkça bu sıcaklık düşer.
Wasser siedet auf Meereshöhe bei 100 °C, das sind 212 °F; in der Höhe schon bei weniger.
At sea level water boils at 100 °C, or 212 °F; higher up it boils at a lower temperature.
su kac/derece/nokta don (derece/nokta)|temperatur wasser gefriert/friert;gefrierpunkt wasser;grad wasser gefriert|temperature water freeze;freezing point water (fahrenheit/celsius);water freeze (temperature)
Su 0 °C'de, yani 32 °F'de donar.
Wasser gefriert bei 0 °C, das sind 32 °F.
Water freezes at 0 °C, or 32 °F.
atmosfer/hava (en) (cok) gaz (hangi/bulunan/oran);hava/atmosfer hangi gaz (olus)|luft/atmosphare gas (meisten/hauptsachlich/besteht)|gas (most/makes/common/abundant/main) air/atmosphere
Havanın yaklaşık yüzde 78'i azot, yüzde 21'i oksijendir.
Die Luft besteht zu etwa 78 Prozent aus Stickstoff und zu 21 Prozent aus Sauerstoff.
Air is about 78 percent nitrogen and 21 percent oxygen.
elmas (hangi) (element/madde/ne) (olus/yapil)|diamant (element) (besteht)|diamond/diamonds (element) made
Elmas, saf karbondan oluşur.
Diamant besteht aus reinem Kohlenstoff.
Diamond is made of pure carbon.
(en) sert madde/mineral/mineral/tas/maden (dogal/dogadaki)|harteste/hartestes/hartester (naturliche/naturliches) (stoff/material/mineral)|hardest (natural) (substance/material/mineral)
Doğadaki en sert madde elmastır.
Der härteste natürliche Stoff ist Diamant.
The hardest natural substance is diamond.
elektrik/elektriksel direnc birim;direnc birim|einheit (elektrischen/elektrische) widerstand|unit (electrical/electric) resistance
Elektrik direncinin birimi ohmdur (Ω).
Die Einheit des elektrischen Widerstands ist das Ohm (Ω).
The unit of electrical resistance is the ohm (Ω).
elektrik akim birim;akim birim|einheit (elektrische) stromstarke/strom|unit (electric/electrical) current
Elektrik akımının birimi amperdir (A).
Die Einheit der Stromstärke ist das Ampere (A).
The unit of electric current is the ampere (A).
gerilim/voltaj birim|einheit spannung|unit voltage
Elektrik geriliminin birimi volttur (V).
Die Einheit der elektrischen Spannung ist das Volt (V).
The unit of voltage is the volt (V).
kuvvet birim|einheit kraft|unit force
Kuvvetin birimi newtondur (N).
Die Einheit der Kraft ist das Newton (N).
The unit of force is the newton (N).
guc birim|einheit leistung|unit power
Gücün birimi watttır (W).
Die Einheit der Leistung ist das Watt (W).
The unit of power is the watt (W).
enerji birim|einheit energie|unit energy
Enerjinin birimi juldür (J); gıdada kalori, elektrikte kilovatsaat de kullanılır.
Die Einheit der Energie ist das Joule (J); üblich sind auch Kalorie und Kilowattstunde.
The unit of energy is the joule (J); calories and kilowatt-hours are also used.
barometre (ne) (olc/yara)|(misst) barometer (misst)|barometer (measure)
Barometre hava basıncını ölçer.
Ein Barometer misst den Luftdruck.
A barometer measures air pressure.
deprem olc/buyukluk (cihaz/alet/ne/olcek)|misst erdbeben;starke erdbeben (gemessen)|measure earthquakes
Depremi sismograf ölçer; büyüklüğü Richter ya da moment büyüklüğü ölçeğiyle verilir.
Erdbeben misst ein Seismograf; die Stärke gibt man als Magnitude an, etwa auf der Richterskala.
Earthquakes are measured with a seismograph; their size is given as a magnitude, as on the Richter scale.
(insan) (vucut/vucudunda) (en) buyuk organ|grosste/grosstes organ (mensch/menschen/korper)|largest/biggest organ (human/body)
İnsanın en büyük organı deridir.
Das größte Organ des Menschen ist die Haut.
The largest organ of the human body is the skin.
(insan) (vucut) (en) uzun kemik|langste/langster knochen (mensch/menschen/korper)|longest bone (human/body)
En uzun kemiğimiz uyluk kemiğidir (femur).
Der längste Knochen ist der Oberschenkelknochen, der Femur.
The longest bone is the thigh bone, the femur.
(insan) (vucut) (en) kucuk kemik|kleinste/kleinster knochen (mensch/menschen/korper)|smallest bone (human/body)
En küçük kemiğimiz orta kulaktaki üzengi kemiğidir; yaklaşık 3 milimetredir.
Der kleinste Knochen ist der Steigbügel im Mittelohr, etwa drei Millimeter groß.
The smallest bone is the stapes in the middle ear, about three millimetres long.
(insan) (vucut/yetiskin) kac kemik (var/bulunur)|viele knochen (hat/mensch/erwachsener/menschen)|many bones (human/body/adult/person/there)
Yetişkin bir insanda 206 kemik bulunur; bebeklerde bu sayı daha fazladır.
Ein erwachsener Mensch hat 206 Knochen, Babys haben mehr.
An adult human has 206 bones; babies have more.
(insan) (yetiskin) kac dis (var/olur/yirmilik)|viele zahne (hat/mensch/erwachsener)|many teeth (human/adult/person)
Yetişkin bir insanda yirmilik dişlerle birlikte 32 diş olur; çocuklarda 20 süt dişi vardır.
Ein Erwachsener hat mit Weisheitszähnen 32 Zähne, Kinder haben 20 Milchzähne.
An adult has 32 teeth including wisdom teeth; children have 20 milk teeth.
(insan) kalp kac oda/odacik/bolme|viele kammern (hat) (menschliche/menschliches) herz|many chambers (human) heart
İnsan kalbinde dört odacık vardır: iki kulakçık, iki karıncık.
Das menschliche Herz hat vier Kammern: zwei Vorhöfe und zwei Hauptkammern.
The human heart has four chambers: two atria and two ventricles.
insan/vucut (kac) (litre) kan (litre/kadar/kac)|viel/liter blut (mensch/korper/hat)|much blood (human/body/person)
Yetişkin bir insanda yaklaşık 5-6 litre kan bulunur.
Ein Erwachsener hat etwa fünf bis sechs Liter Blut.
An adult has about five to six litres of blood.
insulin (nerede) (organ) (uretil/salgila)|insulin (organ) produziert/hergestellt/gebildet|insulin (organ) produce/produced/produces/made
İnsülin pankreasta üretilir.
Insulin wird in der Bauchspeicheldrüse gebildet, dem Pankreas.
Insulin is made in the pancreas.
safra (nerede) (organ) (uretil/salgila/yapil)|galle (organ) produziert/hergestellt/gebildet|bile (organ) produced/made/produces
Safra karaciğerde üretilir, safra kesesinde depolanır.
Galle wird in der Leber gebildet und in der Gallenblase gespeichert.
Bile is made in the liver and stored in the gallbladder.
(hangi/ne) (organ) kan temizle/suz|organ (filtert/reinigt) blut|organ filters/cleans blood
Kanı böbrekler süzer; karaciğer de zararlı maddeleri parçalar.
Die Nieren filtern das Blut, die Leber baut Giftstoffe ab.
The kidneys filter the blood, and the liver breaks down harmful substances.
(kan) (kirmizi/alyuvar) (hucre) oksijen tasi (protein/ozellik/madde/ver)|protein/eiweiss (rote/roten) (blutkorperchen/blutzellen) sauerstoff (transportiert);transportiert sauerstoff blut|(protein) carries/carry/transports oxygen blood (red) (cells)
Kanda oksijeni, alyuvarlardaki hemoglobin adlı protein taşır.
Den Sauerstoff transportiert das Protein Hämoglobin in den roten Blutkörperchen.
Oxygen in the blood is carried by haemoglobin (hemoglobin), a protein in red blood cells.
(insan) normal vucut sicaklik/isi (kac)|normale korpertemperatur|normal body temperature
Normal vücut sıcaklığı yaklaşık 36,5-37 °C'dir; 38'in üstü ateş sayılır.
Die normale Körpertemperatur liegt bei etwa 36,5 bis 37 °C; ab 38 spricht man von Fieber.
Normal body temperature is about 36.5 to 37 °C; above 38 counts as a fever.
orumcek kac bacak/ayak|viele beine (hat/haben) spinne/spinnen|many legs spider/spiders
Örümceklerin 8 bacağı vardır; bu yüzden böcek değil, eklem bacaklılardan örümceğimsidirler.
Spinnen haben 8 Beine und sind deshalb keine Insekten, sondern Spinnentiere.
Spiders have 8 legs, which is why they are arachnids, not insects.
bocek kac bacak/ayak|viele beine (hat/haben) insekt/insekten|many legs insect/insects
Böceklerin 6 bacağı vardır.
Insekten haben 6 Beine.
Insects have 6 legs.
ahtapot kac kol/bacak|viele arme (hat) krake/oktopus/tintenfisch|many arms/legs octopus
Ahtapotun 8 kolu vardır.
Ein Krake hat 8 Arme.
An octopus has 8 arms.
ahtapot kac kalp|viele herzen (hat) krake/oktopus/tintenfisch|many hearts octopus
Ahtapotun 3 kalbi vardır.
Ein Krake hat 3 Herzen.
An octopus has 3 hearts.
solucan kac kalp|viele herzen (hat) regenwurm|many hearts earthworm (pairs/aortic/arches)
Solucanın gerçek bir kalbi yoktur; kalp gibi çalışan 5 çift damar yayı vardır.
Ein Regenwurm hat kein echtes Herz, sondern 5 Paar Gefäßbögen, die wie Herzen pumpen.
An earthworm has no true heart but 5 pairs of aortic arches that pump like hearts.
balina/yunus (nasil) nefes (al) (solungac/akciger)|(wie) atmen wale/delfine;wale/delfine atmen|(how) whales/dolphins breathe
Balinalar ve yunuslar memelidir, akciğerle solur; nefes almak için yüzeye çıkarlar.
Wale und Delfine sind Säugetiere und atmen mit Lungen; dafür tauchen sie auf.
Whales and dolphins are mammals and breathe with lungs, so they come up for air.
balina/yunus memeli/balik (mi)|wal/wale/delfin saugetier/fisch/saugetiere/fische|whale/whales/dolphin/dolphins mammal/fish/mammals
Balinalar ve yunuslar balık değil memelidir: akciğerle solur ve yavrularını emzirirler.
Wale und Delfine sind keine Fische, sondern Säugetiere: sie atmen mit Lungen und säugen ihre Jungen.
Whales and dolphins are mammals, not fish: they breathe air and nurse their young.
yarasa memeli/kus (mi)|fledermaus/fledermause saugetier/vogel/saugetiere|bat/bats mammal/bird/mammals
Yarasa kuş değil, uçabilen tek memelidir.
Fledermäuse sind Säugetiere, die einzigen, die aktiv fliegen können.
Bats are mammals, the only ones that can truly fly.
penguen (nerede) (yasa/yasar)|pinguine leben|penguins live
Penguenler güney yarım kürede yaşar: Antarktika'da, Güney Afrika, Güney Amerika ve Yeni Zelanda kıyılarında.
Pinguine leben auf der Südhalbkugel: in der Antarktis und an den Küsten Südafrikas, Südamerikas und Neuseelands.
Penguins live in the southern hemisphere: in Antarctica and on the coasts of South Africa, South America and New Zealand.
kutup ayi (nerede) (yasa/yasar)|eisbaren leben|polar bears live
Kutup ayıları Kuzey Kutbu çevresinde yaşar; Antarktika'da kutup ayısı yoktur.
Eisbären leben rund um den Nordpol, in der Antarktis gibt es keine.
Polar bears live around the Arctic; there are none in Antarctica.
(en) buyuk hayvan (dunya)|grosste/grosstes tier (welt/erde)|largest/biggest animal (world/earth)
Dünyanın en büyük hayvanı mavi balinadır; boyu 30 metreye ulaşabilir.
Das größte Tier der Welt ist der Blauwal, er wird bis zu 30 Meter lang.
The largest animal in the world is the blue whale, up to 30 metres long.
(en) buyuk kara hayvan (dunya)|grosste/grosstes landtier (welt)|largest/biggest land animal (world)
Karada yaşayan en büyük hayvan Afrika filidir.
Das größte Landtier ist der Afrikanische Elefant.
The largest land animal is the African elephant.
(en) uzun (boylu) hayvan (dunya)|hochste/hochstes/grosste tier (hals)|tallest animal (world)
En uzun boylu hayvan zürafadır; boyu 5 metreyi geçebilir.
Das höchste Tier ist die Giraffe, sie wird über fünf Meter hoch.
The tallest animal is the giraffe, over five metres tall.
(en) hizli (kara) hayvan (dunya)|schnellste/schnellstes tier (welt/land)|fastest (land) animal (world)
Karada en hızlı hayvan çitadır, saatte 100 kilometreyi aşabilir. En hızlısı ise dalışta 300 kilometreyi geçen gökdoğandır.
An Land ist der Gepard mit über 100 km/h am schnellsten. Das schnellste Tier überhaupt ist der Wanderfalke mit über 300 km/h im Sturzflug.
On land the cheetah is fastest, at over 100 km/h. The fastest of all is the peregrine falcon, diving at over 300 km/h.
(en) hizli kus (dunya/dalis)|schnellste/schnellster vogel (welt)|fastest bird (world)
En hızlı kuş gökdoğandır (alaca doğan); dalışta saatte 300 kilometreyi geçer.
Der schnellste Vogel ist der Wanderfalke mit über 300 km/h im Sturzflug.
The fastest bird is the peregrine falcon, which dives at over 300 km/h.
(en) buyuk kus (dunya)|grosste/grosster vogel (welt)|largest/biggest bird (world)
Dünyanın en büyük kuşu devekuşudur; uçamaz ama saatte 70 kilometre koşar.
Der größte Vogel der Welt ist der Strauß; er kann nicht fliegen, läuft aber bis zu 70 km/h.
The largest bird in the world is the ostrich; it cannot fly but runs at up to 70 km/h.
(en) kucuk kus (dunya)|kleinste/kleinster vogel (welt)|smallest bird (world)
En küçük kuş, yaklaşık 6 santimetrelik arı kolibrisidir.
Der kleinste Vogel ist die Bienenelfe, ein etwa sechs Zentimeter kleiner Kolibri.
The smallest bird is the bee hummingbird, about six centimetres long.
(en) buyuk surungen (yasayan/dunya)|grosste/grosstes reptil (welt/lebende/lebendes)|largest/biggest (living) reptile (world)
Yaşayan en büyük sürüngen tuzlu su timsahıdır.
Das größte lebende Reptil ist das Leistenkrokodil, auch Salzwasserkrokodil genannt.
The largest living reptile is the saltwater crocodile.
(en) buyuk balik (dunya)|grosste/grosster fisch (welt)|largest/biggest fish (world)
En büyük balık balina köpek balığıdır; 12 metreyi geçebilir.
Der größte Fisch ist der Walhai, er wird über zwölf Meter lang.
The largest fish is the whale shark, more than twelve metres long.
(en) yuksek dag (dunya)|hochster/hochste berg (welt/erde)|highest/tallest mountain (world/earth)
Dünyanın en yüksek dağı 8.849 metreyle Everest'tir.
Der höchste Berg der Welt ist mit 8.849 Metern der Mount Everest.
The highest mountain in the world is Mount Everest, at 8,849 metres.
(en) yuksek dag almanya|hochster/hochste berg deutschlands/deutschland|highest/tallest mountain germany
Almanya'nın en yüksek dağı 2.962 metreyle Zugspitze'dir.
Der höchste Berg Deutschlands ist mit 2.962 Metern die Zugspitze.
The highest mountain in Germany is the Zugspitze, at 2,962 metres.
(en) yuksek dag avrupa|hochster/hochste berg europas/europa|highest/tallest mountain europe
Avrupa'nın en yüksek dağı 5.642 metreyle Kafkaslar'daki Elbruz'dur; Alpler'de ise 4.806 metreyle Mont Blanc'dır.
Der höchste Berg Europas ist der Elbrus im Kaukasus mit 5.642 Metern; in den Alpen ist es der Mont Blanc mit 4.806 Metern.
The highest mountain in Europe is Elbrus in the Caucasus, at 5,642 metres; in the Alps it is Mont Blanc, at 4,806.
(en) yuksek dag turkiye|hochster/hochste berg turkei|highest/tallest mountain turkey/turkiye
Türkiye'nin en yüksek dağı 5.137 metreyle Ağrı Dağı'dır.
Der höchste Berg der Türkei ist mit 5.137 Metern der Ararat.
The highest mountain in Türkiye is Mount Ararat, at 5,137 metres.
(en) buyuk gol turkiye|grosster/grosste see turkei|largest/biggest lake turkey/turkiye
Türkiye'nin en büyük gölü Van Gölü'dür.
Der größte See der Türkei ist der Vansee.
The largest lake in Türkiye is Lake Van.
(en) buyuk gol almanya|grosster/grosste see deutschlands/deutschland|largest/biggest lake germany
Almanya'nın en büyük gölü Konstanz Gölü'dür (Bodensee).
Der größte See Deutschlands ist der Bodensee.
The largest lake in Germany is Lake Constance.
(en) buyuk gol (dunya)|grosster/grosste see (welt)|largest/biggest lake (world)
Dünyanın en büyük gölü Hazar Denizi'dir; tatlı su göllerinde en geniş olanı Superior Gölü'dür.
Der größte See der Welt ist das Kaspische Meer; unter den Süßwasserseen hat der Obere See die größte Fläche.
The largest lake in the world is the Caspian Sea; the largest freshwater lake by area is Lake Superior.
(en) derin gol (dunya)|tiefster/tiefste see (welt)|deepest lake (world)
Dünyanın en derin gölü, 1.642 metreyle Rusya'daki Baykal Gölü'dür.
Der tiefste See der Welt ist mit 1.642 Metern der Baikalsee in Russland.
The deepest lake in the world is Lake Baikal in Russia, at 1,642 metres.
(en) derin yer/nokta/cukur (okyanus/deniz/dunya)|tiefste/tiefster (stelle/punkt) (meer/meeres/ozean/welt)|deepest point/place/part (ocean/sea/world)
Dünyanın en derin yeri, Büyük Okyanus'taki Mariana Çukuru'dur; yaklaşık 10.935 metre.
Die tiefste Stelle der Erde ist der Marianengraben im Pazifik mit rund 10.935 Metern.
The deepest point on Earth is in the Mariana Trench in the Pacific, about 10,935 metres down.
(en) buyuk/derin okyanus (dunya)|grosster/tiefster/grosste/tiefste ozean (welt)|largest/biggest/deepest ocean (world)
En büyük ve en derin okyanus Büyük Okyanus'tur (Pasifik).
Der größte und tiefste Ozean ist der Pazifik.
The largest and deepest ocean is the Pacific.
(en) uzun nehir/nehri/irmak/irmagi (dunya)|langster/langste fluss (welt/erde)|longest river (world)
Dünyanın en uzun nehri genellikle 6.650 kilometreyle Nil sayılır; bazı ölçümlerde Amazon öne geçer.
Als längster Fluss der Welt gilt meist der Nil mit 6.650 Kilometern; nach manchen Messungen ist es der Amazonas.
The Nile is usually considered the longest river in the world, at 6,650 kilometres; some measurements put the Amazon ahead.
(en) uzun nehir/nehri/irmak/irmagi avrupa|langster/langste fluss europas/europa|longest river europe
Avrupa'nın en uzun nehri 3.530 kilometreyle Volga'dır.
Der längste Fluss Europas ist mit 3.530 Kilometern die Wolga.
The longest river in Europe is the Volga, at 3,530 kilometres.
(en) uzun nehir/nehri/irmak/irmagi turkiye|langster/langste fluss turkei|longest river turkey/turkiye
Türkiye'nin en uzun ırmağı 1.355 kilometreyle Kızılırmak'tır.
Der längste Fluss, der ganz in der Türkei liegt, ist mit 1.355 Kilometern der Kızılırmak.
The longest river lying wholly in Türkiye is the Kızılırmak, at 1,355 kilometres.
(yuzolcum) (en) buyuk/genis ulke (dunya/yuzolcum)|grosstes/grosste land (welt/erde/flache)|largest/biggest country (world/area)
Yüzölçümü en büyük ülke Rusya'dır.
Das flächenmäßig größte Land ist Russland.
The largest country by area is Russia.
(en) kucuk ulke (dunya)|kleinstes/kleinste land (welt/erde)|smallest country (world)
Dünyanın en küçük ülkesi Vatikan'dır.
Das kleinste Land der Welt ist die Vatikanstadt.
The smallest country in the world is Vatican City.
(en) kalabalik ulke (dunya);nufus (en) cok/fazla/buyuk ulke|bevolkerungsreichstes/bevolkerungsreichste land (welt/erde);land meisten einwohnern/einwohner/menschen|most populous country (world);country largest/biggest/most population/people
En kalabalık ülke, yaklaşık 1,4 milyar kişiyle Hindistan'dır; Çin ikinci sıradadır.
Das bevölkerungsreichste Land ist mit gut 1,4 Milliarden Menschen Indien, knapp vor China.
The most populous country is India, with over 1.4 billion people, just ahead of China.
(en) buyuk kita|grosster/grosste kontinent|largest/biggest continent
En büyük kıta Asya'dır.
Der größte Kontinent ist Asien.
The largest continent is Asia.
(en) kucuk kita|kleinster/kleinste kontinent|smallest continent
En küçük kıta Avustralya'dır (Okyanusya).
Der kleinste Kontinent ist Australien.
The smallest continent is Australia.
kac kita (var/dunya)|viele kontinente (gibt)|many continents (there)
Yaygın sayıma göre yedi kıta var: Asya, Afrika, Kuzey Amerika, Güney Amerika, Antarktika, Avrupa ve Avustralya.
Nach üblicher Zählung gibt es sieben Kontinente: Asien, Afrika, Nordamerika, Südamerika, Antarktika, Europa und Australien.
There are seven continents by the usual count: Asia, Africa, North America, South America, Antarctica, Europe and Australia.
kac okyanus (var/dunya)|viele ozeane (gibt)|many oceans (there)
Beş okyanus var: Büyük Okyanus, Atlas, Hint, Güney ve Arktik Okyanusu.
Es gibt fünf Ozeane: Pazifik, Atlantik, Indischer Ozean, Südlicher Ozean und Arktischer Ozean.
There are five oceans: the Pacific, Atlantic, Indian, Southern and Arctic.
(dunya) kac ulke (var)|viele lander/staaten (gibt) (welt/erde)|many countries (there) (world)
Birleşmiş Milletler'e üye 193 ülke var; tanınması tartışmalı olanlarla sayı değişir.
Die Vereinten Nationen haben 193 Mitgliedstaaten; je nach Zählung sind es etwas mehr.
The United Nations has 193 member countries; depending on how you count there are a few more.
almanya kac eyalet (var)|viele bundeslander (hat/deutschland)|many states germany
Almanya'da 16 eyalet var.
Deutschland hat 16 Bundesländer.
Germany has 16 federal states.
amerika/abd kac eyalet (var)|viele bundesstaaten (hat) (usa/amerika)|many states usa/us/america/united (states)
Amerika Birleşik Devletleri'nde 50 eyalet var.
Die USA haben 50 Bundesstaaten.
The United States has 50 states.
avrupa birlig kac ulke/uye|viele (lander/mitglieder/staaten) (hat) (eu/europaische/europaischen) (union)|many (countries/members) (european/eu) (union)
Avrupa Birliği'nin 27 üyesi var.
Die Europäische Union hat 27 Mitgliedstaaten.
The European Union has 27 member states.
turkiye kac il/sehir (var)|viele provinzen (hat) turkei|many provinces turkey/turkiye
Türkiye'de 81 il var.
Die Türkei hat 81 Provinzen.
Türkiye has 81 provinces.
(ulke) guney afrika (icinde/cevrili/tamamen/etraf/ulke) (cevrili) ulke|land (vollstandig) sudafrika umschlossen/umgeben|country (completely/entirely) surrounded south africa
Tamamen Güney Afrika'nın içinde kalan ülke Lesotho'dur.
Ganz von Südafrika umschlossen ist Lesotho.
The country completely surrounded by South Africa is Lesotho.
(en) buyuk/genis col (dunya/sicak)|grosste/grosster wuste (welt)|largest/biggest desert (world/hot)
En büyük sıcak çöl Sahra'dır. Çok az yağış aldığı için Antarktika da çöl sayılır ve ondan daha büyüktür.
Die größte heiße Wüste ist die Sahara. Zählt man Kältewüsten mit, ist die Antarktis größer.
The largest hot desert is the Sahara. Counting cold deserts, Antarctica is larger.
(en) buyuk ada (dunya)|grosste insel (welt/erde)|largest/biggest island (world)
Dünyanın en büyük adası Grönland'dır.
Die größte Insel der Welt ist Grönland.
The largest island in the world is Greenland.
(en) yuksek selale (dunya)|hochster/hochste wasserfall (welt)|highest/tallest waterfall (world)
Dünyanın en yüksek şelalesi, 979 metreyle Venezuela'daki Angel Şelalesi'dir.
Der höchste Wasserfall der Welt ist mit 979 Metern der Salto Ángel in Venezuela.
The highest waterfall in the world is Angel Falls in Venezuela, at 979 metres.
(en) yuksek bina/yapi/gokdelen (dunya)|hochstes/hochste gebaude/bauwerk (welt)|tallest/highest building (world)
Dünyanın en yüksek binası, 828 metreyle Dubai'deki Burç Halife'dir.
Das höchste Gebäude der Welt ist mit 828 Metern der Burj Khalifa in Dubai.
The tallest building in the world is the Burj Khalifa in Dubai, at 828 metres.
(en) kalabalik/buyuk sehir turkiye|grosste/grosster stadt turkei|largest/biggest city turkey/turkiye
Türkiye'nin en kalabalık şehri, 15 milyondan fazla kişiyle İstanbul'dur.
Die größte Stadt der Türkei ist Istanbul mit über 15 Millionen Einwohnern.
The largest city in Türkiye is Istanbul, with over 15 million people.
(en) kalabalik/buyuk sehir almanya|grosste/grosster stadt deutschlands/deutschland|largest/biggest city germany
Almanya'nın en kalabalık şehri, yaklaşık 3,7 milyon kişiyle Berlin'dir.
Die größte Stadt Deutschlands ist Berlin mit rund 3,7 Millionen Einwohnern.
The largest city in Germany is Berlin, with about 3.7 million people.
istanbul feth/alin/fatih (kim);istanbul fatih|eroberung konstantinopel/konstantinopels/istanbul/istanbuls;konstantinopel erobert|conquest constantinople/istanbul;constantinople fall/conquered/fell
İstanbul, 29 Mayıs 1453'te Fatih Sultan Mehmed tarafından fethedildi.
Konstantinopel wurde am 29. Mai 1453 von Sultan Mehmed II. erobert.
Constantinople was conquered by Sultan Mehmed II on 29 May 1453.
cumhuriyet (turkiye) ilan/kurul (yil/zaman/tarih)|republik turkei gegrundet/ausgerufen;turkei gegrundet|turkey/turkiye founded (republic);republic turkey/turkiye founded
Türkiye Cumhuriyeti 29 Ekim 1923'te ilan edildi.
Die Republik Türkei wurde am 29. Oktober 1923 ausgerufen.
The Republic of Türkiye was proclaimed on 29 October 1923.
canakkale (deniz/zafer/savas) (zafer/savas) (tarih/zaman/yil/bas/ol/kazan)|schlacht (gallipoli/dardanellen) (von)|battle/campaign gallipoli
Çanakkale Deniz Zaferi 18 Mart 1915'te kazanıldı; kara savaşları Ocak 1916'ya kadar sürdü.
Der Seesieg an den Dardanellen war am 18. März 1915; die Kämpfe auf Gallipoli dauerten bis Januar 1916.
The naval victory at the Dardanelles was on 18 March 1915; the Gallipoli campaign lasted until January 1916.
malazgirt (savas) (zaman/yil/tarih/ol/yap)|schlacht manzikert|battle manzikert
Malazgirt Savaşı 26 Ağustos 1071'de oldu; Alp Arslan Bizans ordusunu yendi.
Die Schlacht bei Manzikert war am 26. August 1071; Alp Arslan schlug das byzantinische Heer.
The Battle of Manzikert was on 26 August 1071; Alp Arslan defeated the Byzantine army.
lozan (antlasma/baris/anlasma) (antlasma/anlasma) (yil/zaman/tarih/imza)|vertrag lausanne (unterzeichnet)|treaty lausanne (signed)
Lozan Antlaşması 24 Temmuz 1923'te imzalandı.
Der Vertrag von Lausanne wurde am 24. Juli 1923 unterzeichnet.
The Treaty of Lausanne was signed on 24 July 1923.
(birinci/1) dunya savas (birinci/1) basla (yil/zaman/tarih)|ersten/erste/1 weltkrieg (begann/beginn/anfang/ausgebrochen/angefangen/begonnen);beginn ersten weltkriegs|first world war start/begin/break/started/began;world war 1/i/one start/begin/break/started
Birinci Dünya Savaşı 28 Temmuz 1914'te başladı, 11 Kasım 1918'de bitti.
Der Erste Weltkrieg begann am 28. Juli 1914 und endete am 11. November 1918.
The First World War began on 28 July 1914 and ended on 11 November 1918.
birinci/1/i dunya savas (bit/son/yil/zaman/tarih/ara/arasi)|erste/ersten/erster/1 weltkrieg/weltkriegs (endete/ende/zu/vorbei/war)|first world war (end/over/finish);world war 1/i/one (end/over)
Birinci Dünya Savaşı 28 Temmuz 1914'te başladı, 11 Kasım 1918'de bitti.
Der Erste Weltkrieg begann am 28. Juli 1914 und endete am 11. November 1918.
The First World War began on 28 July 1914 and ended on 11 November 1918.
ikinci/2/ii dunya savas (basla/bit/son/yil/zaman/tarih/ara/arasi)|zweite/zweiten/zweiter/2 weltkrieg/weltkriegs (begann/beginn/endete/ende/zu/vorbei/war/angefangen/ausgebrochen)|second world war (start/begin/end/over/finish/break/started/began);world war 2/ii/two (start/begin/end/over/started/began)
İkinci Dünya Savaşı 1 Eylül 1939'da başladı; Avrupa'da 8 Mayıs 1945'te, tümüyle 2 Eylül 1945'te bitti.
Der Zweite Weltkrieg begann am 1. September 1939; er endete in Europa am 8. Mai 1945 und weltweit am 2. September 1945.
The Second World War began on 1 September 1939; it ended in Europe on 8 May 1945 and worldwide on 2 September 1945.
fransiz devrim/ihtilal (yil/zaman/tarih/ol/basla)|franzosische/franzosischen revolution (begann/war/beginn)|french revolution (start/begin/happen/began/started)
Fransız Devrimi 1789'da başladı; 14 Temmuz'da Bastille basıldı.
Die Französische Revolution begann 1789; am 14. Juli wurde die Bastille gestürmt.
The French Revolution began in 1789; the Bastille was stormed on 14 July.
berlin duvar (yikil/yil/zaman/tarih)|berliner mauer (fiel/fall/gefallen/mauerfall);mauerfall;fall (berliner) mauer|berlin wall (fall/come/down/fell)
Berlin Duvarı 9 Kasım 1989'da yıkıldı; 1961'de yapılmıştı.
Die Berliner Mauer fiel am 9. November 1989; gebaut wurde sie 1961.
The Berlin Wall fell on 9 November 1989; it was built in 1961.
almanya (yeniden) birles (yil/zaman/tarih)|(deutsche/deutschen) wiedervereinigung (deutschland/deutschlands);tag (deutschen/deutsche) einheit|german reunification;germany reunified/reunited
Almanya 3 Ekim 1990'da yeniden birleşti.
Die deutsche Wiedervereinigung war am 3. Oktober 1990.
Germany was reunified on 3 October 1990.
cernobil (kaza/patla/felaket) (yil/zaman/tarih/ol)|tschernobyl (unfall/katastrophe/unglucks/ungluck) (passiert/war)|chernobyl (disaster/accident/explosion/explode/happen) (happen)
Çernobil nükleer kazası 26 Nisan 1986'da oldu.
Das Unglück von Tschernobyl geschah am 26. April 1986.
The Chernobyl disaster happened on 26 April 1986.
titanic (gemi) (bat/yil/zaman/tarih)|titanic (untergegangen/gesunken/sank/untergang/unter/ging)|titanic (sink/sank/month/hit/iceberg)
Titanic 14 Nisan 1912 gecesi buz dağına çarptı ve 15 Nisan'ın ilk saatlerinde battı.
Die Titanic rammte in der Nacht des 14. April 1912 einen Eisberg und sank am frühen Morgen des 15. April.
The Titanic hit an iceberg on the night of 14 April 1912 and sank in the early hours of 15 April.
amerika kesf/kesif/kesfed (yil/zaman/tarih)|amerika entdeckt|america discovered
Kristof Kolomb Amerika'ya 12 Ekim 1492'de ulaştı; yerli halklar binlerce yıldır oradaydı, Vikingler de yaklaşık bin yılında gelmişti.
Christoph Kolumbus erreichte Amerika am 12. Oktober 1492; dort lebten längst Menschen, und die Wikinger kamen schon um das Jahr 1000.
Christopher Columbus reached the Americas on 12 October 1492; people already lived there, and Vikings had come around the year 1000.
(amerika/amerikan/abd) bagimsizlik (bildirge) (yil/zaman/tarih/ilan)|(amerikanische/amerikanischen) unabhangigkeitserklarung (usa)|(american/us) declaration independence (adopted/signed);america independence
Amerikan Bağımsızlık Bildirgesi 4 Temmuz 1776'da kabul edildi.
Die amerikanische Unabhängigkeitserklärung wurde am 4. Juli 1776 angenommen.
The American Declaration of Independence was adopted on 4 July 1776.
(bati) roma (imparatorluk) (yikil/cok/son/yil/zaman)|(westromische/romische/westromischen/romischen) reich (unter/ging/untergegangen/ende/untergang)|(western) roman empire (fall/end/collapse/fell)
Batı Roma İmparatorluğu 476'da yıkıldı; Doğu Roma, yani Bizans, 1453'e kadar sürdü.
Das Weströmische Reich ging 476 unter; Ostrom, also Byzanz, bestand bis 1453.
The Western Roman Empire fell in 476; the Eastern, or Byzantine, Empire lasted until 1453.
waterloo (savas) (yil/zaman/tarih)|(schlacht) waterloo|(battle) waterloo
Waterloo Savaşı 18 Haziran 1815'te oldu; Napolyon kesin olarak yenildi.
Die Schlacht bei Waterloo war am 18. Juni 1815; Napoleon wurde endgültig besiegt.
The Battle of Waterloo was on 18 June 1815; Napoleon was finally defeated.
londra yangin (buyuk/yil/zaman/tarih)|(grosse/grosser) brand london|(great) fire london
Büyük Londra Yangını 2-6 Eylül 1666'da oldu.
Der Große Brand von London war vom 2. bis 6. September 1666.
The Great Fire of London burned from 2 to 6 September 1666.
11 eylul (saldiri) (yil/zaman/tarih/ne)|11 september (anschlag/anschlage) (terror)|(september) 11 (september) attacks;9 11
11 Eylül saldırıları 2001'de oldu; kaçırılan uçaklar New York'ta İkiz Kuleler'e ve Pentagon'a çarptı.
Die Anschläge vom 11. September waren 2001; entführte Flugzeuge trafen das World Trade Center und das Pentagon.
The September 11 attacks were in 2001; hijacked planes hit the World Trade Center and the Pentagon.
osmanli (imparatorluk/devlet/beylik) kurul/kurd/kurucu (kim)|osmanische/osmanisches reich gegrundet|ottoman empire founded/start
Osmanlı Beyliği'ni 1299 dolayında Osman Bey kurdu.
Das Osmanische Reich wurde um 1299 von Osman I. gegründet.
The Ottoman Empire was founded around 1299 by Osman I.
osmanli (imparatorluk/devlet) yikil/bit/son (yil/zaman/tarih)|osmanische/osmanisches reich (unter/ende/untergegangen/endete/ging)|ottoman empire (end/fall/collapse/fell)
Osmanlı saltanatı 1 Kasım 1922'de kaldırıldı ve imparatorluk sona erdi.
Das Osmanische Reich endete am 1. November 1922 mit der Abschaffung des Sultanats.
The Ottoman Empire ended on 1 November 1922, when the sultanate was abolished.
ilk (abd/amerika) baskan/cumhurbaskan (abd/amerika) abd/amerika (kim)|erster/erste prasident (usa/amerika/amerikas/amerikanische/amerikanischer/vereinigten/staaten)|first (us/american/usa) president (us/usa/america/united/states)
ABD'nin ilk başkanı George Washington'dı (1789-1797).
Der erste Präsident der USA war George Washington, von 1789 bis 1797.
The first president of the United States was George Washington, from 1789 to 1797.
ilk (federal) almanya basbakan/sansolye (kim)|erster/erste (deutscher/deutsche) bundeskanzler/kanzler (bundesrepublik/deutschland/deutschlands)|first chancellor (germany/german/west/federal/republic)
Federal Almanya'nın ilk başbakanı Konrad Adenauer'di (1949-1963).
Der erste Bundeskanzler der Bundesrepublik war Konrad Adenauer, von 1949 bis 1963.
The first chancellor of the Federal Republic of Germany was Konrad Adenauer, from 1949 to 1963.
futbol/futbolda (takim/takimda) kac kisi/oyuncu (sahada/takim/var/oyna)|viele spieler (hat/fussballmannschaft/fussball/mannschaft/fussballteam) (fussball/mannschaft)|many players (football/soccer) team (football/soccer)
Futbolda her takım sahaya kaleciyle birlikte 11 oyuncuyla çıkar.
Beim Fußball stehen pro Mannschaft 11 Spieler auf dem Feld, mit Torwart.
In football each team has 11 players on the pitch, including the goalkeeper.
basketbol (takim) kac kisi/oyuncu (sahada/takim/oyna)|viele spieler (basketball/basketballmannschaft/mannschaft/team) (basketball)|many players basketball (team)
Basketbolda her takım sahada 5 oyuncuyla oynar.
Beim Basketball spielen pro Mannschaft 5 Spieler auf dem Feld.
In basketball each team has 5 players on the court.
voleybol (takim) kac kisi/oyuncu (sahada/takim/oyna)|viele spieler (volleyball/volleyballmannschaft/mannschaft/team) (volleyball)|many players volleyball (team)
Voleybolda her takım sahada 6 oyuncuyla oynar.
Beim Volleyball spielen pro Mannschaft 6 Spieler auf dem Feld.
In volleyball each team has 6 players on the court.
hentbol (takim) kac kisi/oyuncu (sahada/takim/oyna)|viele spieler handball/handballmannschaft (feld/mannschaft)|many players handball (team)
Hentbolda her takım sahada kaleciyle birlikte 7 oyuncuyla oynar.
Beim Handball spielen pro Mannschaft 7 Spieler, mit Torwart.
In handball each team has 7 players, including the goalkeeper.
tavla (oyuncu/kisi/her) kac pul/tas (oyuncu/kisi)|viele steine (hat/spieler) backgammon|many checkers/pieces backgammon
Tavlada her oyuncunun 15 pulu olur.
Beim Backgammon hat jeder Spieler 15 Steine.
In backgammon each player has 15 checkers.
satranc (tahta) kac kare/tas|viele felder/figuren (hat/schachbrett/schach)|many squares/pieces (chess/chessboard) (board)
Satranç tahtasında 64 kare vardır; her oyuncu 16 taşla başlar.
Ein Schachbrett hat 64 Felder; jeder Spieler beginnt mit 16 Figuren.
A chessboard has 64 squares; each player starts with 16 pieces.
piyano kac tus|viele tasten (hat) klavier|many keys piano
Bir piyanoda 88 tuş vardır: 52 beyaz, 36 siyah.
Ein Klavier hat 88 Tasten: 52 weiße und 36 schwarze.
A piano has 88 keys: 52 white and 36 black.
gitar kac tel|viele saiten (hat) gitarre|many strings guitar
Klasik bir gitarda 6 tel vardır.
Eine normale Gitarre hat 6 Saiten.
A standard guitar has 6 strings.
alfabe (turk) kac harf (turk/alfabe)|viele buchstaben (hat) (deutsche/das) alphabet|many letters (english) alphabet
Türk alfabesinde 29 harf vardır: 8 ünlü, 21 ünsüz.
Das deutsche Alphabet hat 26 Buchstaben, dazu kommen ä, ö, ü und ß.
The English alphabet has 26 letters.
2014 (futbol) dunya (kupa/sampiyon) (kazan/kim/sampiyon)|2014 (fussball) (weltmeister/fussballweltmeister/wm) (gewonnen/gewann/wurde)|2014 (football/soccer) world cup/champion (win/won/champions)
2014 Dünya Kupası'nı Almanya kazandı; finalde Arjantin'i 1-0 yendi.
2014 wurde Deutschland Fußballweltmeister, mit einem 1:0 im Finale gegen Argentinien.
Germany won the 2014 World Cup, beating Argentina 1-0 in the final.
2018 (futbol) dunya (kupa/sampiyon) (kazan/kim/sampiyon)|2018 (fussball) (weltmeister/fussballweltmeister/wm) (gewonnen/gewann/wurde)|2018 (football/soccer) world cup/champion (win/won/champions)
2018 Dünya Kupası'nı Fransa kazandı; finalde Hırvatistan'ı 4-2 yendi.
2018 wurde Frankreich Fußballweltmeister, mit einem 4:2 im Finale gegen Kroatien.
France won the 2018 World Cup, beating Croatia 4-2 in the final.
2022 (futbol) dunya (kupa/sampiyon) (kazan/kim/sampiyon)|2022 (fussball) (weltmeister/fussballweltmeister/wm) (gewonnen/gewann/wurde)|2022 (football/soccer) world cup/champion (win/won/champions)
2022 Dünya Kupası'nı Arjantin kazandı; finalde Fransa'yı penaltılarla yendi.
2022 wurde Argentinien Fußballweltmeister, im Elfmeterschießen gegen Frankreich.
Argentina won the 2022 World Cup, beating France on penalties.
2016 (yaz) olimpiyat (nerede/ulke/sehir) (yapil)|2016 (olympische/olympischen) (sommerspiele/spiele/olympia) (wo/stattgefunden)|2016 (country/city) (summer) olympics/olympic (games/hosted/host/held)
2016 Yaz Olimpiyatları Brezilya'nın Rio de Janeiro kentinde yapıldı.
Die Olympischen Sommerspiele 2016 fanden in Rio de Janeiro in Brasilien statt.
The 2016 Summer Olympics were held in Rio de Janeiro, Brazil.
2024 (yaz) olimpiyat (hangi/nerede/ulke/sehir) (yapil)|2024 (olympische/olympischen) (sommerspiele/spiele/olympia) (wo/stattgefunden)|2024 (country/city) (summer) olympics/olympic (games/hosted/host/held)
2024 Yaz Olimpiyatları Paris'te yapıldı.
Die Olympischen Sommerspiele 2024 fanden in Paris statt.
The 2024 Summer Olympics were held in Paris.
(hem) (ot/bitki) (et) (yiyen) hepcil/omnivor;hem et hem ot/bitki (yiyen/yiyenler/hayvan)|tier/tiere (nennt) (pflanzen) fleisch (pflanzen) (frisst/fressen/essen)|(call) animal/animals (eats/eat) (plants) meat plants/both (meat/plants)
Hem bitki hem et yiyen hayvanlara hepçil (omnivor) denir; ayı ve domuz buna örnektir.
Tiere, die Pflanzen und Fleisch fressen, heißen Allesfresser (Omnivoren), zum Beispiel Bären und Schweine.
An animal that eats both plants and meat is an omnivore; bears and pigs are examples.
|mannliche/mannliches/mannlicher schwein|male pig
Erkek domuzun Türkçede yaygın, ayrı bir adı yoktur.
Das männliche Schwein heißt Eber; das weibliche ist die Sau, das Junge das Ferkel.
A male pig is called a boar; a female is a sow and a young one a piglet.
(erkek) inek erkek;inek (esi/erkegi)|mannliche/mannliches rind|male cow/cattle
İneğin erkeği boğadır; iğdiş edilmişine öküz, yavrusuna buzağı denir.
Das männliche Rind heißt Bulle oder Stier, kastriert Ochse; das Junge ist das Kalb.
A male is called a bull, or an ox or steer if castrated; the young is a calf.
komodo ejder (tur/hayvan/ne)|komodowaran (tier/art)|(type/kind) (animal) komodo dragon
Komodo ejderi, yaşayan en büyük kertenkeledir; Endonezya'da yaşar ve bir sürüngendir.
Der Komodowaran ist die größte lebende Echse, ein Reptil aus Indonesien.
The Komodo dragon is the largest living lizard, a reptile from Indonesia.
gokkusag (kac/hangi) renk|farben (hat/viele) regenbogen;regenbogen farben|colours/colors (many) rainbow
Gökkuşağında yedi renk sayılır: kırmızı, turuncu, sarı, yeşil, mavi, lacivert ve mor.
Man zählt meist sieben Regenbogenfarben: Rot, Orange, Gelb, Grün, Blau, Indigo und Violett.
A rainbow is said to have seven colours: red, orange, yellow, green, blue, indigo and violet.
(ana) renk ana (hangi)|grundfarben/primarfarben|primary colours/colors
Boyada ana renkler kırmızı, sarı ve mavidir; ekranlarda ise kırmızı, yeşil ve mavi.
Beim Malen sind die Grundfarben Rot, Gelb und Blau, bei Bildschirmen Rot, Grün und Blau.
In painting the primary colours are red, yellow and blue; on screens they are red, green and blue.
pi (sayi) (kac)|(zahl/kreiszahl) pi (wert)|(value/number) pi
Pi sayısı yaklaşık 3,14159'dur: bir çemberin çevresinin çapına oranı.
Pi ist ungefähr 3,14159: das Verhältnis von Umfang zu Durchmesser eines Kreises.
Pi is about 3.14159: the ratio of a circle's circumference to its diameter.
`;
