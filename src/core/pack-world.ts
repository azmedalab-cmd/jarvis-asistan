import { fold } from "./text";
import type { Lang } from "./types";

/**
 * İnternetsiz bilgi paketi: ülkeler ve elementler. Elle yazıldı, dışarıdan alınmadı.
 * Ülke, dil ve para adları tarayıcının kendi sözlüğünden (`Intl`) üç dilde gelir; burada yalnızca kodları durur.
 * Nüfus ve yüzölçümü yuvarlaktır (2024 dolayı); cevapta "yaklaşık" denir.
 */

/** Kod | başkent (tr/de/en; aynıysa tek) | milyon kişi | bin km² | para | kıta | diller | kara komşuları */
const ROWS = `
TR|Ankara|85|784|TRY|EA|tr|GR BG GE AM AZ IR IQ SY
DE|Berlin|84|358|EUR|E|de|DK PL CZ AT CH FR LU BE NL
AT|Viyana/Wien/Vienna|9.2|84|EUR|E|de|DE CZ SK HU SI IT CH LI
CH|Bern|9|41|CHF|E|de fr it rm|DE FR IT AT LI
LI|Vaduz|0.04|0.16|CHF|E|de|CH AT
FR|Paris|68|552|EUR|E|fr|BE LU DE CH IT MC ES AD
MC|Monako/Monaco/Monaco|0.04|0.002|EUR|E|fr|FR
AD|Andorra la Vella|0.08|0.47|EUR|E|ca|FR ES
IT|Roma/Rom/Rome|59|302|EUR|E|it|FR CH AT SI SM VA
SM|San Marino|0.03|0.06|EUR|E|it|IT
VA|Vatikan/Vatikanstadt/Vatican City|0.001|0.0004|EUR|E|it la|IT
MT|Valletta|0.55|0.32|EUR|E|mt en|
ES|Madrid|48|506|EUR|E|es|PT FR AD MA
PT|Lizbon/Lissabon/Lisbon|10.6|92|EUR|E|pt|ES
GB|Londra/London/London|68|244|GBP|E|en|IE
IE|Dublin|5.3|70|EUR|E|en ga|GB
NL|Amsterdam|18|42|EUR|E|nl|DE BE
BE|Brüksel/Brüssel/Brussels|11.8|31|EUR|E|nl fr de|NL DE LU FR
LU|Lüksemburg/Luxemburg/Luxembourg|0.67|2.6|EUR|E|lb fr de|BE DE FR
DK|Kopenhag/Kopenhagen/Copenhagen|6|43|DKK|E|da|DE
SE|Stockholm|10.6|450|SEK|E|sv|NO FI
NO|Oslo|5.6|385|NOK|E|no|SE FI RU
FI|Helsinki|5.6|338|EUR|E|fi sv|SE NO RU
IS|Reykjavik|0.39|103|ISK|E|is|
EE|Tallinn|1.4|45|EUR|E|et|LV RU
LV|Riga|1.9|65|EUR|E|lv|EE LT BY RU
LT|Vilnius|2.9|65|EUR|E|lt|LV BY PL RU
PL|Varşova/Warschau/Warsaw|37.5|313|PLN|E|pl|DE CZ SK UA BY LT RU
CZ|Prag/Prag/Prague|10.9|79|CZK|E|cs|DE PL SK AT
SK|Bratislava|5.4|49|EUR|E|sk|CZ PL UA HU AT
HU|Budapeşte/Budapest/Budapest|9.6|93|HUF|E|hu|AT SK UA RO RS HR SI
SI|Ljubljana|2.1|20|EUR|E|sl|IT AT HU HR
HR|Zagreb|3.9|57|EUR|E|hr|SI HU RS BA ME
BA|Saraybosna/Sarajevo/Sarajevo|3.2|51|BAM|E|bs hr sr|HR RS ME
RS|Belgrad/Belgrad/Belgrade|6.6|77|RSD|E|sr|HU RO BG MK XK ME BA HR
ME|Podgorica|0.62|14|EUR|E|sr|HR BA RS XK AL
XK|Priştine/Pristina/Pristina|1.6|11|EUR|E|sq sr|RS ME AL MK
AL|Tiran/Tirana/Tirana|2.4|29|ALL|E|sq|ME XK MK GR
MK|Üsküp/Skopje/Skopje|1.8|26|MKD|E|mk sq|XK RS BG GR AL
GR|Atina/Athen/Athens|10.4|132|EUR|E|el|AL MK BG TR
BG|Sofya/Sofia/Sofia|6.4|111|BGN|E|bg|RO RS MK GR TR
RO|Bükreş/Bukarest/Bucharest|19|238|RON|E|ro|UA MD BG RS HU
MD|Kişinev/Chișinău/Chișinău|2.4|34|MDL|E|ro|RO UA
UA|Kiev/Kiew/Kyiv|38|604|UAH|E|uk|PL SK HU RO MD RU BY
BY|Minsk|9.1|208|BYN|E|be ru|RU UA PL LT LV
RU|Moskova/Moskau/Moscow|144|17098|RUB|EA|ru|NO FI EE LV LT PL BY UA GE AZ KZ CN MN KP
CY|Lefkoşa/Nikosia/Nicosia|1.3|9.3|EUR|A|el tr|GB
GE|Tiflis/Tiflis/Tbilisi|3.7|70|GEL|A|ka|RU AZ AM TR
AM|Erivan/Jerewan/Yerevan|3|30|AMD|A|hy|GE AZ IR TR
AZ|Bakü/Baku/Baku|10.2|87|AZN|A|az|RU GE AM IR TR
IR|Tahran/Teheran/Tehran|89|1648|IRR|A|fa|TR IQ AM AZ TM AF PK
IQ|Bağdat/Bagdad/Baghdad|45|438|IQD|A|ar ku|TR IR KW SA JO SY
SY|Şam/Damaskus/Damascus|24|185|SYP|A|ar|TR IQ JO IL LB
LB|Beyrut/Beirut/Beirut|5.8|10|LBP|A|ar|SY IL
IL|Kudüs/Jerusalem/Jerusalem|9.9|22|ILS|A|he|LB SY JO EG
JO|Amman|11.5|89|JOD|A|ar|SY IQ SA IL
SA|Riyad/Riad/Riyadh|35|2150|SAR|A|ar|JO IQ KW QA AE OM YE
YE|Sana/Sanaa/Sana'a|40|528|YER|A|ar|SA OM
OM|Maskat/Maskat/Muscat|5.3|310|OMR|A|ar|SA AE YE
AE|Abu Dabi/Abu Dhabi/Abu Dhabi|11|84|AED|A|ar|SA OM
QA|Doha|3|12|QAR|A|ar|SA
BH|Manama|1.6|0.8|BHD|A|ar|
KW|Kuveyt/Kuwait-Stadt/Kuwait City|4.9|18|KWD|A|ar|IQ SA
KZ|Astana|20|2725|KZT|A|kk ru|RU CN KG UZ TM
UZ|Taşkent/Taschkent/Tashkent|37|449|UZS|A|uz|KZ KG TJ AF TM
TM|Aşkabat/Aschgabat/Ashgabat|7.5|488|TMT|A|tk|KZ UZ AF IR
KG|Bişkek/Bischkek/Bishkek|7.2|200|KGS|A|ky ru|KZ UZ TJ CN
TJ|Duşanbe/Duschanbe/Dushanbe|10.6|143|TJS|A|tg|KG UZ AF CN
AF|Kabil/Kabul/Kabul|42|653|AFN|A|ps fa|IR TM UZ TJ CN PK
PK|İslamabad/Islamabad/Islamabad|250|882|PKR|A|ur en|IR AF CN IN
IN|Yeni Delhi/Neu-Delhi/New Delhi|1440|3287|INR|A|hi en|PK CN NP BT BD MM
NP|Katmandu/Kathmandu/Kathmandu|30|147|NPR|A|ne|IN CN
BT|Thimphu|0.8|38|BTN|A|dz|IN CN
BD|Dakka/Dhaka/Dhaka|173|148|BDT|A|bn|IN MM
LK|Sri Jayawardenepura Kotte|22|66|LKR|A|si ta|
MV|Male/Malé/Malé|0.5|0.3|MVR|A|dv|
CN|Pekin/Peking/Beijing|1410|9597|CNY|A|zh|RU MN KZ KG TJ AF PK IN NP BT MM LA VN KP
MN|Ulan Batur/Ulaanbaatar/Ulaanbaatar|3.5|1564|MNT|A|mn|RU CN
KP|Pyongyang/Pjöngjang/Pyongyang|26|121|KPW|A|ko|CN KR RU
KR|Seul/Seoul/Seoul|52|100|KRW|A|ko|KP
JP|Tokyo/Tokio/Tokyo|124|378|JPY|A|ja|
TW|Taipei/Taipeh/Taipei|23.4|36|TWD|A|zh|
MM|Nepido/Naypyidaw/Naypyidaw|54|677|MMK|A|my|BD IN CN LA TH
TH|Bangkok|66|513|THB|A|th|MM LA KH MY
LA|Vientiane|7.7|237|LAK|A|lo|CN MM TH KH VN
KH|Phnom Penh|17.5|181|KHR|A|km|TH LA VN
VN|Hanoi|100|331|VND|A|vi|CN LA KH
MY|Kuala Lumpur|35|330|MYR|A|ms|TH ID BN
SG|Singapur/Singapur/Singapore|6|0.73|SGD|A|en ms zh ta|
ID|Cakarta/Jakarta/Jakarta|282|1905|IDR|A|id|MY PG TL
BN|Bandar Seri Begawan|0.46|5.8|BND|A|ms|MY
TL|Dili|1.4|15|USD|A|pt|ID
PH|Manila|115|300|PHP|A|fil en|
EG|Kahire/Kairo/Cairo|115|1002|EGP|F|ar|LY SD IL
LY|Trablus/Tripolis/Tripoli|7.3|1760|LYD|F|ar|EG SD TD NE DZ TN
TN|Tunus/Tunis/Tunis|12.3|164|TND|F|ar|LY DZ
DZ|Cezayir/Algier/Algiers|46.5|2382|DZD|F|ar|MA TN LY NE ML MR
MA|Rabat|38|447|MAD|F|ar|DZ ES MR
MR|Nuakşot/Nouakchott/Nouakchott|5|1031|MRU|F|ar|MA DZ ML SN
ML|Bamako|24|1240|XOF|F|fr|DZ NE BF CI GN SN MR
NE|Niamey|27|1267|XOF|F|fr|DZ LY TD NG BJ BF ML
TD|Encemine/N'Djamena/N'Djamena|19|1284|XAF|F|fr ar|LY SD CF CM NG NE
SD|Hartum/Khartum/Khartoum|50|1886|SDG|F|ar en|EG ER ET SS CF TD LY
SS|Cuba/Juba/Juba|12|620|SSP|F|en|SD ET KE UG CD CF
ER|Asmara|3.6|118|ERN|F|ti ar|SD ET DJ
DJ|Cibuti/Dschibuti/Djibouti|1.2|23|DJF|F|fr ar|ER ET SO
ET|Addis Ababa/Addis Abeba/Addis Ababa|130|1104|ETB|F|am|ER DJ SO KE SS SD
SO|Mogadişu/Mogadischu/Mogadishu|19|638|SOS|F|so ar|DJ ET KE
KE|Nairobi|56|580|KES|F|sw en|ET SO TZ UG SS
UG|Kampala|50|241|UGX|F|en sw|SS KE TZ RW CD
TZ|Dodoma|68|945|TZS|F|sw en|KE UG RW BI CD ZM MW MZ
RW|Kigali|14|26|RWF|F|rw en fr|UG TZ BI CD
BI|Gitega|14|28|BIF|F|rn fr|RW TZ CD
CD|Kinşasa/Kinshasa/Kinshasa|109|2345|CDF|F|fr|CG CF SS UG RW BI TZ ZM AO
CG|Brazzaville|6.3|342|XAF|F|fr|GA CM CF CD AO
CF|Bangui|5.3|623|XAF|F|fr sg|TD SD SS CD CG CM
CM|Yaounde/Yaoundé/Yaoundé|29|475|XAF|F|fr en|NG TD CF CG GA GQ
GQ|Malabo|1.9|28|XAF|F|es fr|CM GA
GA|Libreville|2.5|268|XAF|F|fr|GQ CM CG
ST|São Tomé|0.24|1|STN|F|pt|
NG|Abuja|232|924|NGN|F|en|BJ NE TD CM
BJ|Porto-Novo|14.5|115|XOF|F|fr|TG BF NE NG
TG|Lome/Lomé/Lomé|9.5|57|XOF|F|fr|GH BF BJ
GH|Akra/Accra/Accra|34|239|GHS|F|en|CI BF TG
CI|Yamoussoukro|32|322|XOF|F|fr|LR GN ML BF GH
BF|Ouagadougou|23.5|274|XOF|F|fr|ML NE BJ TG GH CI
LR|Monrovia|5.6|111|LRD|F|en|SL GN CI
SL|Freetown|8.6|72|SLE|F|en|GN LR
GN|Konakri/Conakry/Conakry|14.8|246|GNF|F|fr|GW SN ML CI LR SL
GW|Bissau|2.2|36|XOF|F|pt|SN GN
SN|Dakar|18.5|197|XOF|F|fr|MR ML GN GW GM
GM|Banjul|2.8|11|GMD|F|en|SN
CV|Praia|0.52|4|CVE|F|pt|
AO|Luanda|38|1247|AOA|F|pt|CD CG ZM NA
ZM|Lusaka|21|753|ZMW|F|en|CD TZ MW MZ ZW BW NA AO
ZW|Harare|16.6|391|ZWG|F|en sn nd|ZM MZ ZA BW
MW|Lilongwe|21.7|118|MWK|F|en ny|TZ MZ ZM
MZ|Maputo|34.6|799|MZN|F|pt|TZ MW ZM ZW ZA SZ
MG|Antananarivo|32|587|MGA|F|mg fr|
MU|Port Louis|1.26|2|MUR|F|en fr|
SC|Victoria|0.12|0.46|SCR|F|en fr|
KM|Moroni|0.87|1.9|KMF|F|ar fr|
ZA|Pretoria|64|1221|ZAR|F|zu xh af en|NA BW ZW MZ SZ LS
NA|Windhoek/Windhuk/Windhoek|3|825|NAD|F|en|AO ZM BW ZA
BW|Gaborone|2.5|582|BWP|F|en tn|NA ZA ZW ZM
LS|Maseru|2.3|30|LSL|F|st en|ZA
SZ|Mbabane|1.2|17|SZL|F|en ss|ZA MZ
US|Washington, D.C.|340|9834|USD|N|en|CA MX
CA|Ottawa|41|9985|CAD|N|en fr|US
MX|Meksiko/Mexiko-Stadt/Mexico City|131|1964|MXN|N|es|US GT BZ
GT|Guatemala/Guatemala-Stadt/Guatemala City|18|109|GTQ|N|es|MX BZ HN SV
BZ|Belmopan|0.4|23|BZD|N|en|MX GT
HN|Tegucigalpa|10.8|112|HNL|N|es|GT SV NI
SV|San Salvador|6.3|21|USD|N|es|GT HN
NI|Managua|6.9|130|NIO|N|es|HN CR
CR|San Jose/San José/San José|5.1|51|CRC|N|es|NI PA
PA|Panama/Panama-Stadt/Panama City|4.5|75|PAB|N|es|CR CO
CU|Havana/Havanna/Havana|11|110|CUP|N|es|
JM|Kingston|2.8|11|JMD|N|en|
HT|Port-au-Prince|11.8|28|HTG|N|ht fr|DO
DO|Santo Domingo|11.4|49|DOP|N|es|HT
BS|Nassau|0.4|14|BSD|N|en|
TT|Port of Spain|1.5|5|TTD|N|en|
BB|Bridgetown|0.28|0.43|BBD|N|en|
CO|Bogota/Bogotá/Bogotá|53|1142|COP|S|es|PA VE BR PE EC
VE|Karakas/Caracas/Caracas|28|916|VES|S|es|CO BR GY
GY|Georgetown|0.83|215|GYD|S|en|VE BR SR
SR|Paramaribo|0.63|164|SRD|S|nl|GY BR
EC|Quito|18|284|USD|S|es|CO PE
PE|Lima|34|1285|PEN|S|es qu|EC CO BR BO CL
BR|Brasilia/Brasília/Brasília|212|8516|BRL|S|pt|VE GY SR CO PE BO PY AR UY
BO|Sucre|12.4|1099|BOB|S|es qu ay|PE BR PY AR CL
PY|Asuncion/Asunción/Asunción|6.9|407|PYG|S|es gn|BO BR AR
UY|Montevideo|3.4|176|UYU|S|es|BR AR
AR|Buenos Aires|46|2780|ARS|S|es|CL BO PY BR UY
CL|Santiago/Santiago de Chile/Santiago|19.7|756|CLP|S|es|PE BO AR
AU|Canberra|27|7688|AUD|O|en|
NZ|Wellington|5.3|268|NZD|O|en mi|
PG|Port Moresby|10.6|463|PGK|O|en|ID
FJ|Suva|0.93|18|FJD|O|en fj|
SB|Honiara|0.8|29|SBD|O|en|
VU|Port Vila|0.33|12|VUV|O|bi en fr|
WS|Apia|0.22|2.8|WST|O|sm en|
TO|Nukualofa/Nukuʻalofa/Nukuʻalofa|0.1|0.75|TOP|O|to en|
`;

export interface Country {
  code: string;
  capital: Record<Lang, string>;
  people: number;
  area: number;
  money: string;
  continent: string;
  speaks: string[];
  borders: string[];
}

const CONTINENT: Record<string, Record<Lang, string>> = {
  E: { tr: "Avrupa", de: "Europa", en: "Europe" }, A: { tr: "Asya", de: "Asien", en: "Asia" }, F: { tr: "Afrika", de: "Afrika", en: "Africa" },
  N: { tr: "Kuzey Amerika", de: "Nordamerika", en: "North America" }, S: { tr: "Güney Amerika", de: "Südamerika", en: "South America" }, O: { tr: "Okyanusya", de: "Ozeanien", en: "Oceania" },
};
export const continentOf = (c: Country, lang: Lang): string => {
  const and = { tr: " ve ", de: " und ", en: " and " }[lang];
  return [...c.continent].map((x) => CONTINENT[x]![lang]).join(and);
};

let rows: Country[] | undefined;
export const countries = (): Country[] =>
  (rows ??= ROWS.trim().split("\n").map((line) => {
    const [code, capital, people, area, money, continent, speaks, borders] = line.split("|") as [string, string, string, string, string, string, string, string];
    const [tr, de = tr!, en = tr!] = capital.split("/");
    return { code, capital: { tr: tr!, de, en }, people: Number(people), area: Number(area), money, continent, speaks: speaks.split(" "), borders: borders ? borders.split(" ") : [] };
  }));

const names = (lang: Lang, type: "region" | "currency" | "language"): Intl.DisplayNames => new Intl.DisplayNames(lang, { type });
const nameTables = new Map<string, Intl.DisplayNames>();
const named = (lang: Lang, type: "region" | "currency" | "language", code: string): string => {
  const key = lang + type;
  if (!nameTables.has(key)) nameTables.set(key, names(lang, type));
  return nameTables.get(key)!.of(code) ?? code;
};
const SPOKEN: Record<string, Partial<Record<Lang, string>>> = { US: { tr: "Amerika Birleşik Devletleri", de: "die USA", en: "the United States" }, GB: { tr: "Birleşik Krallık", de: "das Vereinigte Königreich", en: "the United Kingdom" }, CZ: { tr: "Çekya", de: "Tschechien", en: "Czechia" }, MM: { tr: "Myanmar", de: "Myanmar", en: "Myanmar" }, CN: { tr: "Çin" }, CD: { tr: "Demokratik Kongo Cumhuriyeti", de: "die Demokratische Republik Kongo", en: "the Democratic Republic of the Congo" }, CG: { tr: "Kongo Cumhuriyeti", de: "die Republik Kongo", en: "the Republic of the Congo" }, NL: { de: "die Niederlande", en: "the Netherlands" }, PH: { de: "die Philippinen", en: "the Philippines" }, TR: { tr: "Türkiye", de: "die Türkei", en: "Türkiye" }, CH: { de: "die Schweiz" }, SK: { de: "die Slowakei" }, UA: { de: "die Ukraine" }, MN: { de: "die Mongolei" }, AE: { de: "die Vereinigten Arabischen Emirate", en: "the United Arab Emirates" }, VA: { tr: "Vatikan", de: "die Vatikanstadt", en: "Vatican City" } };
export const countryName = (c: Country, lang: Lang): string => SPOKEN[c.code]?.[lang] ?? named(lang, "region", c.code);
export const moneyName = (c: Country, lang: Lang): string => (c.money === "EUR" ? { tr: "euro", de: "Euro", en: "euro" }[lang] : c.money === "TRY" ? { tr: "Türk lirası", de: "Türkische Lira", en: "Turkish lira" }[lang] : named(lang, "currency", c.money));
export const languageNames = (c: Country, lang: Lang): string[] => c.speaks.map((x) => named(lang, "language", x));

/** Günlük konuşmadaki adlar */
const ALSO: Record<string, string> = {
  US: "amerika|abd|usa|us|america|vereinigte staaten|vereinigten staaten|united states|united states of america|amerika birlesik devletleri", GB: "ingiltere|england|britanya|buyuk britanya|grossbritannien|great britain|britain|uk|united kingdom|birlesik krallik|vereinigtes konigreich", CZ: "cek cumhuriyeti|cekya|tschechien|czech republic|czechia",
  NL: "hollanda|holland|niederlande|niederlanden|netherlands", KR: "guney kore|sudkorea|south korea|kore|korea", KP: "kuzey kore|nordkorea|north korea", AE: "bae|birlesik arap emirlikleri|vae|uae|emirates", BY: "beyaz rusya|weissrussland", MM: "burma|birma|myanmar", CI: "fildisi sahili|fildisi kiyisi|elfenbeinkuste|ivory coast",
  CD: "kongo|congo|dr kongo|drc|demokratik kongo", VA: "vatikan|vatican|vatikanstadt", SZ: "svaziland|esvatini|swasiland|swaziland", MK: "makedonya|mazedonien|macedonia", TL: "dogu timor|osttimor|east timor", CV: "yesil burun adalari|kap verde", BA: "bosna|bosnien|bosnia", TR: "turkiye|turkei|turkey", CH: "isvicre|schweiz|switzerland", SK: "slovakei|slowakei", RU: "rusya|russland|russia",
};
const plain = (s: string): string => fold(s).replace(/'.*$/, "").replace(/^(?:die|der|das|the|den|dem) /, "").trim();
/** Sadeleştirilmiş bütün adlar → ülke */
let keys: Map<string, Country> | undefined;
function allKeys(): Map<string, Country> {
  if (keys) return keys;
  keys = new Map();
  for (const c of countries()) {
    for (const lang of ["tr", "de", "en"] as const) for (const n of [named(lang, "region", c.code), countryName(c, lang)]) keys.set(plain(n), c);
    for (const n of ALSO[c.code]?.split("|") ?? []) keys.set(n, c);
  }
  return keys;
}
export const countryBy = (name: string): Country | undefined => allKeys().get(plain(name));
export const byCode = (code: string): Country | undefined => countries().find((c) => c.code === code);

/** Simge | numara | tr | de | en */
const ELEMENTS = `H|1|hidrojen|Wasserstoff|hydrogen
He|2|helyum|Helium|helium
Li|3|lityum|Lithium|lithium
Be|4|berilyum|Beryllium|beryllium
B|5|bor|Bor|boron
C|6|karbon|Kohlenstoff|carbon
N|7|azot|Stickstoff|nitrogen
O|8|oksijen|Sauerstoff|oxygen
F|9|flor|Fluor|fluorine
Ne|10|neon|Neon|neon
Na|11|sodyum|Natrium|sodium
Mg|12|magnezyum|Magnesium|magnesium
Al|13|alüminyum|Aluminium|aluminium
Si|14|silisyum|Silicium|silicon
P|15|fosfor|Phosphor|phosphorus
S|16|kükürt|Schwefel|sulfur
Cl|17|klor|Chlor|chlorine
Ar|18|argon|Argon|argon
K|19|potasyum|Kalium|potassium
Ca|20|kalsiyum|Calcium|calcium
Ti|22|titanyum|Titan|titanium
Cr|24|krom|Chrom|chromium
Mn|25|mangan|Mangan|manganese
Fe|26|demir|Eisen|iron
Co|27|kobalt|Cobalt|cobalt
Ni|28|nikel|Nickel|nickel
Cu|29|bakır|Kupfer|copper
Zn|30|çinko|Zink|zinc
As|33|arsenik|Arsen|arsenic
Br|35|brom|Brom|bromine
Kr|36|kripton|Krypton|krypton
Ag|47|gümüş|Silber|silver
Cd|48|kadmiyum|Cadmium|cadmium
Sn|50|kalay|Zinn|tin
I|53|iyot|Iod|iodine
Xe|54|ksenon|Xenon|xenon
Ba|56|baryum|Barium|barium
W|74|volfram|Wolfram|tungsten
Pt|78|platin|Platin|platinum
Au|79|altın|Gold|gold
Hg|80|cıva|Quecksilber|mercury
Pb|82|kurşun|Blei|lead
Rn|86|radon|Radon|radon
Ra|88|radyum|Radium|radium
U|92|uranyum|Uran|uranium
Pu|94|plütonyum|Plutonium|plutonium`;
export interface Element {
  symbol: string;
  number: number;
  name: Record<Lang, string>;
}
let elements: Element[] | undefined;
const allElements = () => (elements ??= ELEMENTS.split("\n").map((x) => x.split("|") as [string, string, string, string, string]).map(([symbol, n, tr, de, en]) => ({ symbol, number: Number(n), name: { tr, de, en } })));
export const elementBy = (name: string): Element | undefined => {
  const k = fold(name);
  return allElements().find((e) => Object.values(e.name).some((n) => fold(n) === k)) ?? (/^(sulphur|jod|kohlenstoff)$/.test(k) ? allElements().find((e) => e.symbol === { sulphur: "S", jod: "I", kohlenstoff: "C" }[k]) : undefined);
};
export const elementAt = (n: number): Element | undefined => allElements().find((e) => e.number === n);
export const elementOf = (symbol: string): Element | undefined => allElements().find((e) => e.symbol === symbol);
