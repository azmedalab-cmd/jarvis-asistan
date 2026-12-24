import { fold } from "../core/text";

/**
 * İnternetten gelen modellerin parça adları İngilizcedir. Bilinenler Türkçeye çevrilir ve ne işe yaradıkları anlatılır;
 * bilinmeyene anlam uydurulmaz. Satır: İngilizcesi | Türkçesi | açıklaması (isteğe bağlı)
 */
const ROWS = `
engine|Motor|Aracı yürüten gücü üretir
engine block|Motor bloğu|Motorun gövdesidir; silindirler bunun içindedir
cylinder head|Silindir kapağı|Silindirlerin üstünü kapatır; yakıt bunun altında yanar
cylinder|Silindir
piston|Piston|Silindirin içinde gidip gelir; yanan yakıt onu iter
piston ring|Piston segmanı|Pistonla silindir arasından gaz kaçmasını önler
connecting rod|Biyel kolu|Pistonun hareketini krank miline taşır
crankshaft|Krank mili|Pistonların gidip gelmesini dönmeye çevirir
crank|Krank mili|Pistonların gidip gelmesini dönmeye çevirir
camshaft|Eksantrik mili|Supapları tam zamanında açar
flywheel|Volan|Ağırlığıyla motorun düzgün dönmesini sağlar
valve|Supap|Açılıp kapanarak geçişi denetler
spark plug|Buji|Yakıt ile hava karışımını kıvılcımla ateşler
oil pan|Karter|Motorun yağ deposudur
oil filter|Yağ filtresi|Yağdaki kiri tutar
air filter|Hava filtresi|Motora giren havayı temizler
fuel tank|Yakıt deposu
gas tank|Yakıt deposu
fuel pump|Yakıt pompası
water pump|Su pompası|Soğutma suyunu dolaştırır
pump|Pompa
radiator|Radyatör|Motorun ısısını havaya verir
fan|Pervane|Hava akımı oluşturur
alternator|Alternatör|Motor çalışırken elektrik üretir
starter|Marş motoru|Motora ilk hareketi verir
timing belt|Zamanlama kayışı|Mil hareketlerini birbirine bağlar
belt|Kayış|Dönme hareketini bir yerden öbürüne taşır
chain|Zincir
gear|Dişli|Dönmenin hızını ve gücünü değiştirir
gearbox|Dişli kutusu|Motorun gücünü istenen hıza göre ayarlar
transmission|Şanzıman|Motorun gücünü istenen hıza göre ayarlar
clutch|Debriyaj|Motor ile şanzımanı birbirinden ayırır
turbo|Turbo|Egzoz gazıyla döner ve motora daha çok hava basar
turbocharger|Turbo|Egzoz gazıyla döner ve motora daha çok hava basar
exhaust|Egzoz|Yanmış gazı dışarı atar
exhaust manifold|Egzoz manifoldu|Silindirlerden çıkan yanmış gazı toplar
intake manifold|Emme manifoldu|Havayı silindirlere paylaştırır
intake|Hava girişi
manifold|Manifold
carburetor|Karbüratör|Yakıtı havayla karıştırır
injector|Enjektör|Yakıtı ince damlalar hâlinde püskürtür
compressor|Kompresör|Havayı sıkıştırır
compressor blade|Kompresör kanadı|Havayı içeri doğru sıkıştırır
combustion chamber|Yanma odası|Yakıt burada yanar
combustor|Yanma odası|Yakıt burada yanar
turbine|Türbin|Akan gaz ya da suyla döner
nozzle|Lüle|Gazı hızlandırarak dışarı verir
blade|Kanat
shaft|Mil|Dönme hareketini taşır
bearing|Rulman|Dönen parçanın sürtünmesini azaltır
gasket|Conta|İki parçanın arasından sızıntıyı önler
spring|Yay
bolt|Cıvata
screw|Vida
nut|Somun
washer|Pul
pipe|Boru
hose|Hortum
wire|Kablo
cable|Kablo
lever|Kol
handle|Kulp
housing|Gövde
casing|Dış gövde
cover|Kapak
cap|Kapak
lid|Kapak
frame|Şasi|Bütün parçaları taşıyan iskelettir
chassis|Şasi|Bütün parçaları taşıyan iskelettir
base|Taban
stand|Ayaklık
panel|Panel
body|Gövde
wheel|Tekerlek
tire|Lastik|Yola tutunmayı sağlar
tyre|Lastik|Yola tutunmayı sağlar
rim|Jant|Lastiğin takıldığı metal bölümdür
brake|Fren
brake disc|Fren diski|Balatalar bunu sıkınca tekerlek yavaşlar
disc|Disk
caliper|Fren kaliperi|Balataları diske bastırır
suspension|Süspansiyon|Yolun sarsıntısını yumuşatır
shock absorber|Amortisör|Sarsıntıyı söndürür
axle|Aks|Tekerlekleri birbirine bağlar
steering wheel|Direksiyon
steering|Direksiyon
dashboard|Gösterge paneli
seat|Koltuk
door|Kapı
window|Pencere
windshield|Ön cam
windscreen|Ön cam
glass|Cam
mirror|Ayna
hood|Kaput
bonnet|Kaput
trunk|Bagaj
bumper|Tampon
fender|Çamurluk
grille|Izgara
grill|Izgara
headlight|Far
light|Işık
lamp|Lamba
roof|Çatı
spoiler|Rüzgârlık|Havayı aşağı bastırarak aracı yere yapıştırır
license plate|Plaka
plate|Levha
wing|Kanat|Havada tutunmayı sağlar
tail|Kuyruk
fuselage|Uçak gövdesi|Yolcu ve yük buradadır
cockpit|Pilot kabini
canopy|Kabin camı
aileron|Kanatçık|Uçağı sağa sola yatırır
flap|Flap|Uçağın yavaşken de havada kalmasını sağlar
rudder|Dümen|Sağa sola yönelmeyi sağlar
elevator|İrtifa dümeni|Uçağın burnunu kaldırıp indirir
landing gear|İniş takımı|Uçağın yere bastığı tekerleklerdir
propeller|Pervane|Dönerek itme gücü üretir
rotor|Rotor|Dönen bölümdür
main rotor|Ana pervane|Helikopteri havada tutar
tail rotor|Kuyruk pervanesi|Helikopterin kendi çevresinde dönmesini önler
stator|Stator|Duran bölümdür
missile|Füze
booster|Yardımcı roket|Kalkışta ek itme verir
fin|Kanatçık|Düz gitmeyi sağlar
heat shield|Isı kalkanı|Atmosfere girerken yanmayı önler
solar panel|Güneş paneli|Güneş ışığından elektrik üretir
antenna|Anten|Sinyal alıp gönderir
capsule|Kapsül|Astronotlar buradadır
hull|Tekne gövdesi
deck|Güverte
mast|Direk
sail|Yelken|Rüzgârı itme gücüne çevirir
anchor|Çapa|Gemiyi yerinde tutar
turret|Kule
barrel|Namlu
track|Palet
tracks|Paletler
trigger|Tetik
magazine|Şarjör
scope|Dürbün
grip|Kabza
wall|Duvar
floor|Zemin
ceiling|Tavan
column|Sütun
pillar|Sütun
arch|Kemer
dome|Kubbe
minaret|Minare
tower|Kule
stairs|Merdiven
bridge|Köprü
chimney|Baca
gate|Büyük kapı
statue|Heykel
fountain|Çeşme
tree|Ağaç
grass|Çim
leaf|Yaprak
leaves|Yapraklar
branch|Dal
root|Kök
stem|Sap
flower|Çiçek
petal|Taç yaprağı
pot|Saksı
ground|Zemin
water|Su
rock|Kaya
stone|Taş
head|Baş
face|Yüz
hair|Saç
eye|Göz
eyes|Gözler
ear|Kulak
ears|Kulaklar
nose|Burun
mouth|Ağız
lip|Dudak
teeth|Dişler
tooth|Diş
tongue|Dil
beard|Sakal
neck|Boyun
chest|Göğüs
back|Sırt
arm|Kol
hand|El
finger|Parmak
thumb|Başparmak
leg|Bacak
legs|Bacaklar
foot|Ayak
feet|Ayaklar
horn|Boynuz
horns|Boynuzlar
claw|Pençe
claws|Pençeler
beak|Gaga
fur|Kürk
feather|Tüy
shell|Kabuk
skin|Deri
eyelid|Göz kapağı
helmet|Kask
armor|Zırh
shoulder|Omuz
knee|Diz
boots|Botlar
shoes|Ayakkabılar
belt buckle|Kemer tokası
cape|Pelerin
sword|Kılıç
shield|Kalkan
aorta|Aort|Vücudun en büyük atardamarıdır; temiz kanı bütün vücuda dağıtır
left ventricle|Sol karıncık|Temiz kanı aorta basar; kalbin en güçlü bölümüdür
right ventricle|Sağ karıncık|Kirli kanı akciğerlere gönderir
ventricle|Karıncık|Kanı kalbin dışına pompalar
left atrium|Sol kulakçık|Akciğerlerden gelen temiz kanı alır
right atrium|Sağ kulakçık|Vücuttan dönen kirli kanı alır
atrium|Kulakçık|Kalbe gelen kanı toplar
pulmonary artery|Akciğer atardamarı|Kirli kanı akciğerlere taşır
pulmonary vein|Akciğer toplardamarı|Temiz kanı kalbe getirir
superior vena cava|Üst ana toplardamar|Vücudun üst yarısından gelen kirli kanı kalbe getirir
inferior vena cava|Alt ana toplardamar|Vücudun alt yarısından gelen kirli kanı kalbe getirir
vena cava|Ana toplardamar|Kirli kanı kalbe getirir
artery|Atardamar|Kanı kalpten uzağa taşır
arteries|Atardamarlar|Kanı kalpten uzağa taşır
vein|Toplardamar|Kanı kalbe geri getirir
veins|Toplardamarlar|Kanı kalbe geri getirir
coronary artery|Koroner atardamar|Kalbin kendi kasını besler
heart|Kalp|Kanı bütün vücuda pompalar
brain|Beyin|Düşünmeyi ve hareketi yönetir
cerebrum|Büyük beyin|Düşünme, konuşma ve hareket buradan yönetilir
cerebellum|Beyincik|Dengeyi ve hareketlerin uyumunu sağlar
brain stem|Beyin sapı|Soluk alma ve kalp atışı gibi işleri düzenler
brainstem|Beyin sapı|Soluk alma ve kalp atışı gibi işleri düzenler
frontal lobe|Alın lobu|Karar verme ve planlama burada olur
parietal lobe|Yan lob|Dokunma duyusunu işler
temporal lobe|Şakak lobu|Duyma ve hafıza ile ilgilidir
occipital lobe|Artkafa lobu|Gözden gelen görüntüyü işler
spinal cord|Omurilik|Beyin ile vücut arasında haber taşır
lung|Akciğer|Havadaki oksijeni kana geçirir
lungs|Akciğerler|Havadaki oksijeni kana geçirir
trachea|Soluk borusu|Havayı akciğerlere götürür
bronchi|Bronşlar|Soluk borusunu akciğerin içine dağıtır
diaphragm|Diyafram|Kasılınca akciğerlere hava dolar
liver|Karaciğer|Kanı temizler ve besinleri işler
stomach|Mide|Yiyecekleri asitle parçalar
kidney|Böbrek|Kanı süzüp atıkları ayırır
kidneys|Böbrekler|Kanı süzüp atıkları ayırır
large intestine|Kalın bağırsak|Suyu geri emer
small intestine|İnce bağırsak|Besinler kana burada geçer
intestine|Bağırsak
bladder|İdrar kesesi
muscle|Kas
bone|Kemik
bones|Kemikler
skull|Kafatası|Beyni korur
jaw|Çene
mandible|Alt çene
spine|Omurga|Vücudu dik tutar ve omuriliği korur
vertebra|Omur
rib|Kaburga
ribs|Kaburgalar|Kalbi ve akciğerleri korur
rib cage|Göğüs kafesi|Kalbi ve akciğerleri korur
ribcage|Göğüs kafesi|Kalbi ve akciğerleri korur
sternum|Göğüs kemiği
clavicle|Köprücük kemiği
scapula|Kürek kemiği
humerus|Pazı kemiği
radius|Döner kemik
ulna|Dirsek kemiği
pelvis|Leğen kemiği
femur|Uyluk kemiği|Vücudun en uzun ve en güçlü kemiğidir
patella|Diz kapağı
tibia|Kaval kemiği
fibula|Baldır kemiği
cornea|Kornea|Gözün önündeki saydam tabakadır; ışığı kırar
iris|İris|Gözün renkli bölümüdür; içeri giren ışığı ayarlar
pupil|Göz bebeği|Işık göze buradan girer
lens|Mercek|Işığı bir noktada toplar
retina|Ağ tabaka|Işığı sinir sinyaline çevirir
optic nerve|Göz siniri|Görüntüyü beyne taşır
nucleus|Çekirdek
mitochondria|Mitokondri|Hücrenin enerjisini üretir
mitochondrion|Mitokondri|Hücrenin enerjisini üretir
cell membrane|Hücre zarı|Hücreye giren ve çıkanı denetler
golgi|Golgi aygıtı|Proteinleri paketler
ribosome|Ribozom|Protein üretir
ribosomes|Ribozomlar|Protein üretir
screen|Ekran
display|Ekran
keyboard|Klavye
key|Tuş
keys|Tuşlar
button|Düğme
buttons|Düğmeler
knob|Çevirmeli düğme
switch|Anahtar
battery|Pil
motherboard|Anakart|Bütün parçaları birbirine bağlar
cpu|İşlemci|Bütün hesabı yapar
gpu|Ekran kartı|Görüntüyü hesaplar
ram|Bellek|Açık programların verisini tutar
heatsink|Soğutucu|Isıyı havaya dağıtır
hard drive|Sabit disk|Dosyalar burada saklanır
power supply|Güç kaynağı|Prizdeki elektriği uygun hâle getirir
camera|Kamera
speaker|Hoparlör
microphone|Mikrofon
sensor|Algılayıcı
motor|Motor
dial|Kadran
clock face|Saat kadranı
hour hand|Akrep
minute hand|Yelkovan
second hand|Saniye ibresi
pendulum|Sarkaç|Eşit aralıklarla sallanarak zamanı ölçer
strings|Teller
string|Tel|Titreşerek ses çıkarır
fretboard|Klavye|Parmakların bastığı bölümdür
neck joint|Sap bağlantısı
headstock|Burguluk|Tellerin gerildiği bölümdür
tuning pegs|Burgular|Tellerin sesini ayarlar
tuners|Burgular|Tellerin sesini ayarlar
pickup|Manyetik|Telin titreşimini elektriğe çevirir
pickups|Manyetikler|Telin titreşimini elektriğe çevirir
pedal|Pedal
pedals|Pedallar
handlebar|Gidon
handlebars|Gidon
saddle|Sele
fork|Çatal
spokes|Jant telleri
leg support|Ayak
shelf|Raf
drawer|Çekmece
table|Masa
chair|Sandalye
pillow|Yastık
mattress|Yatak
rope|Halat
hook|Kanca
bucket|Kepçe
boom|Bom|Yükü kaldıran uzun koldur
cabin|Kabin
arrow|Ok
earth|Dünya
moon|Ay
sun|Güneş
sky|Gökyüzü
crater|Krater
lava|Lav
magma|Magma
crust|Kabuk
mantle|Manto
core|Çekirdek
inner core|İç çekirdek
outer core|Dış çekirdek`;

export interface PartInfo {
  name: string;
  /** Ne işe yaradığı; bilinmiyorsa boş */
  note: string;
}

const PARTS = new Map(
  ROWS.trim()
    .split("\n")
    .map((row) => row.split("|"))
    .map(([en, name, note]) => [en!, { name: name!, note: note ? `${note}.` : "" }] as const),
);

/** Parçanın yanı: "Front Left Wheel" → "Sol ön tekerlek" */
const SIDES: Record<string, string> = { left: "sol", right: "sağ", front: "ön", rear: "arka", upper: "üst", lower: "alt", top: "üst", bottom: "alt", inner: "iç", outer: "dış", inside: "iç", outside: "dış", main: "ana", small: "küçük", big: "büyük", large: "büyük" };

const lookup = (words: string[]): PartInfo | undefined => {
  const text = words.join(" ");
  return PARTS.get(text) ?? PARTS.get(text.replace(/e?s$/, "")) ?? PARTS.get(text.replace(/s$/, ""));
};

/** "Oil Pan Cap", "Front Left Wheel" → Türkçe adı; sözlerden biri bilinmiyorsa `null`: yarısı çevrilmiş ad yanıltır. */
export function partInfo(name: string): PartInfo | null {
  const w = fold(name).split(" ").filter((x) => x && !/^(\d+|the|of|and|a|l|r|low|high|new|copy|mat|mesh|geo)$/.test(x));
  if (!w.length) return null;
  const whole = lookup(w);
  if (whole) return whole;
  const sides = w.filter((x) => SIDES[x]);
  const rest = w.filter((x) => !SIDES[x]);
  const known = sides.length && rest.length ? lookup(rest) : undefined;
  if (!known) return null;
  const text = `${sides.map((x) => SIDES[x]).join(" ")} ${known.name.charAt(0).toLocaleLowerCase("tr")}${known.name.slice(1)}`;
  return { name: text.charAt(0).toLocaleUpperCase("tr") + text.slice(1), note: known.note };
}
