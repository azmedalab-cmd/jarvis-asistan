import { fold } from "../core/text";
import type { Lang } from "../core/types";
import type { Fetcher } from "../core/world";

/** Atölye'de yazılan (ileride söylenen) sözün ne istediği */
export type Wish =
  | { do: "reset" | "close" | "split" | "join" | "pc" | "motor" | "present" | "stop" | "file" }
  | { do: "pick"; n: number }
  /** `what`: aranacak şey, kullanıcının sözüyle. `fresh`: daha önce seçilen değil, başkası */
  | { do: "show"; what: string; fresh: boolean };

const RULES: [Extract<Wish, { do: string }>["do"], RegExp][] = [
  ["reset", /^(?:(?:hepsini|hepsi|her seyi|hologramlari|modelleri|ekrani) )?(?:sifirla|temizle|kaldir|sil)$/],
  ["close", /^(?:atolyeyi |ekrani )?kapat$|^atolyeden cik$/],
  ["split", /^(?:(?:bunu|modeli|motoru|hepsini) )?(?:parcala|parcalarina ayir|parcalara ayir|dagit|ayir)$/],
  ["join", /^(?:(?:bunu|modeli|motoru|hepsini|parcalari|geri) )*(?:topla|birlestir)$/],
  ["pc", /^(?:benim )?(?:bilgisayarim|laptopum)i?$|^bilgisayarimin (?:canli )?(?:modeli|durumu)$/],
  ["motor", /^ornek motor$/],
  ["present", /^(?:sunum|sunumu baslat|sunum modu|sunum yap|(?:bunu |modeli )?(?:sun|anlat|tanit))$/],
  ["stop", /^(?:dur|yeter|sus|sunumu (?:durdur|bitir|kapat))$/],
  ["file", /^(?:bilgisayardan |bir )*(?:dosya|model) (?:ac|yukle|sec)$|^dosya$/],
];
const ORDER = ["ilk", "ikinci", "ucuncu"];
const ORDER2 = ["birinci", "iki", "uc"];
/** İsteğin kendisi; aranacak şey değildir. */
const FILLER = new Set("bana bize bir tane lutfen simdi sey goster getir bul ac ara gormek istiyorum ister isterim misin goruntule cikar yukle ekrana uc boyutlu boyutta 3d hologram hologrami modeli modelini".split(" "));

/** Sözü yapılacak işe çevirir; anlamsızsa `null`. `choosing`: ekranda seçenek var, "ikinci" onu seçer. */
export function readWish(text: string, choosing = false): Wish | null {
  // Türkçe harfler aramada gerekir; komutlar harfsiz hâliyle tanınır.
  const words = text.trim().replace(/[“”"!?.,;:]+/g, " ").split(/\s+/).filter(Boolean);
  const plain = words.map(fold).filter((w) => w !== "lutfen" && w !== "bana").join(" ").replace(/ (?:goster|getir|ac)$/, (x) => (/(?:dosya|model) ac$/.test(words.map(fold).join(" ")) ? x : ""));
  if (!plain) return null;
  if (choosing) {
    const n = /^[1-3]$/.test(plain) ? Number(plain) : Math.max(ORDER.findIndex((o) => plain.startsWith(o)), ORDER2.findIndex((o) => plain.startsWith(o))) + 1;
    if (n) return { do: "pick", n };
  }
  for (const [what, rule] of RULES) if (rule.test(plain)) return { do: what } as Wish;
  const fresh = /^baska\b/.test(plain);
  const what = words.filter((w, i) => !FILLER.has(fold(w)) && !(fresh && i === 0)).join(" ").replace(/['’]\S+$/, "");
  return what ? { do: "show", what, fresh } : null;
}

/**
 * Sık sorulan sözlerin İngilizcesi. Vikipedi maddesinin adı her zaman aranan şey değildir: "kalp" için kalp simgeleri
 * gelirdi. Anahtarlar `fold` ile sadeleştirilmiş hâldedir.
 */
const ENGLISH: Record<string, string> = Object.fromEntries(
  `motor=engine;araba motoru=car engine;jet motoru=jet engine;ucak motoru=jet engine;kalp=human heart;insan kalbi=human heart;beyin=human brain;iskelet=skeleton;kafatasi=skull;goz=human eye;akciger=lungs;bobrek=kidney;el=human hand;dis=tooth;insan=human body;hucre=cell;dna=dna;atom=atom;virus=virus
  araba=car;yaris arabasi=race car;spor araba=sports car;kamyon=truck;otobus=bus;tren=train;lokomotif=locomotive;motosiklet=motorcycle;bisiklet=bicycle;ucak=airplane;yolcu ucagi=airliner;savas ucagi=fighter jet;helikopter=helicopter;gemi=ship;tekne=boat;denizalti=submarine;roket=rocket;uzay mekigi=space shuttle;uydu=satellite;uzay istasyonu=space station;tank=tank;dron=drone;traktor=tractor
  ev=house;bina=building;kale=castle;kule=tower;kopru=bridge;cami=mosque;kilise=church;piramit=pyramid;tapinak=temple;degirmen=windmill;fabrika=factory;stadyum=stadium
  masa=table;sandalye=chair;koltuk=armchair;yatak=bed;lamba=lamp;saat=clock;kol saati=wristwatch;telefon=phone;bilgisayar=computer;laptop=laptop;klavye=keyboard;fare=computer mouse;ekran karti=graphics card;islemci=cpu;anakart=motherboard;televizyon=tv;kamera=camera;fotograf makinesi=camera;radyo=radio;hoparlor=speaker;kulaklik=headphones;mikrofon=microphone;mikroskop=microscope;teleskop=telescope;robot=robot;robot kol=robot arm;oyun kolu=game controller
  gitar=guitar;keman=violin;piyano=piano;davul=drum;saz=lute
  kopek=dog;kedi=cat;at=horse;aslan=lion;kaplan=tiger;fil=elephant;ayi=bear;kurt=wolf;kus=bird;kartal=eagle;baykus=owl;balik=fish;kopekbaligi=shark;balina=whale;yunus=dolphin;yilan=snake;kaplumbaga=turtle;kelebek=butterfly;ari=bee;orumcek=spider;dinozor=dinosaur;ejderha=dragon;tavuk=chicken;inek=cow
  agac=tree;cicek=flower;gul=rose;mantar=mushroom;elma=apple;muz=banana;pizza=pizza;pasta=cake;ekmek=bread;kahve=coffee cup
  kilic=sword;kalkan=shield;zirh=armor;kask=helmet;tac=crown;yuzuk=ring;anahtar=key;kilit=lock;cekic=hammer;tornavida=screwdriver;matkap=drill;testere=saw
  disli=gear;disli kutusu=gearbox;sanziman=gearbox;turbin=turbine;ruzgar turbini=wind turbine;fren=disc brake;tekerlek=wheel;pompa=pump;vana=valve;piston=piston;direksiyon=steering wheel;turbo=turbocharger;buhar makinesi=steam engine
  dunya=earth globe;ay=moon;mars=mars planet;gunes=sun;gunes sistemi=solar system;satranc=chess;satranc tahtasi=chess board;top=ball;futbol topu=soccer ball;kupa=trophy;heykel=statue;gozluk=glasses;sapka=hat;ayakkabi=shoe;canta=bag;kitap=book;kalem=pen;mum=candle;semsiye=umbrella;fincan=cup;vazo=vase`
    .split(/[;\n]\s*/)
    .map((x) => x.split("=")),
);

/** "motoru", "uçağı", "kalbi" → "motor", "uçak", "kalp" */
function stems(word: string): string[] {
  const out = [word];
  const bare = word.replace(/(?:(?<=[aeiou])[yn]|)[iu]$/, "");
  if (bare !== word && bare.length > 2) out.push(bare, bare.replace(/g$/, "k").replace(/b$/, "p").replace(/c$/, "c").replace(/d$/, "t"));
  const plural = out.at(-1)!.replace(/l[ae]r$/, "");
  if (plural.length > 2) out.push(plural);
  return [...new Set(out)];
}

/** Aranacak sözü İngilizceye çevirir: önce küçük sözlük, sonra Vikipedi'nin İngilizce maddesi. Bulamazsa olduğu gibi bırakır. */
export async function toEnglish(what: string, lang: Lang, get: Fetcher): Promise<string> {
  if (lang === "en") return what;
  if (lang === "tr") {
    const words = fold(what).split(" ");
    for (const last of stems(words.at(-1)!)) {
      const known = ENGLISH[[...words.slice(0, -1), last].join(" ")];
      if (known) return known;
    }
  }
  try {
    const q = new URLSearchParams({ action: "query", format: "json", formatversion: "2", redirects: "1", generator: "prefixsearch", gpssearch: what, gpslimit: "1", prop: "langlinks|pageprops", ppprop: "disambiguation", lllang: "en", origin: "*" });
    const page = JSON.parse(await get(`https://${lang}.wikipedia.org/w/api.php?${q}`))?.query?.pages?.[0];
    const title = !page?.pageprops && page?.langlinks?.[0]?.title;
    // "Mercury (planet)" → "Mercury"
    if (typeof title === "string") return title.replace(/\s*\(.*\)$/, "").slice(0, 80);
  } catch {
    // İnternet yoksa kayıtlı modeller olduğu gibi aranır.
  }
  return what;
}
