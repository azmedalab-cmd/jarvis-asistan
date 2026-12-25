import { EXERCISES } from "../spor/exercises";
import type { ExerciseId } from "../spor/figure";
import { numberAt } from "./numbers";
import { fold } from "./text";

/**
 * Spor, oyun, boyama ve duruş takibi için söylenenler: "biceps çalışalım", "kaç tekrar yaptım", "boyama aç", "kırmızıyla çizeceğim".
 * Söz yalnızca ayrıştırılır; yapan `stage-run.ts`. İlgisi olmayan söz `null` döner ve Velmor'a kalır.
 */
export type GameId = "balon" | "meyve" | "kacinma" | "ritim" | "tkm" | "alistirma";
export const GAME_NAMES: Record<GameId, string> = { balon: "Balon patlatma", meyve: "Meyve kesme", kacinma: "Kaçınma", ritim: "Ritim", tkm: "Taş kağıt makas", alistirma: "El alıştırması" };
export type PaintWish =
  | { do: "color"; name: string }
  | { do: "tool"; tool: "brush" | "bucket" | "eraser" }
  /** 0 ince, 3 çok kalın; "daha kalın" bir büyüğü */
  | { do: "size"; size?: number; by?: number }
  | { do: "page"; page: string }
  | { do: "pages" | "undo" | "clear" | "save" };
export type StageWish =
  | { to: "spor"; do: "open" | "today" | "left" | "form" | "pause" | "resume" | "week" | "plan" | "menu" | "close" }
  /** `rest`: söz dinlenmeyi (true) ya da seti (false) bitiriyor; yoksa hangisi sürüyorsa o geçilir */
  | { to: "spor"; do: "skip"; rest?: boolean }
  | { to: "spor"; do: "one"; id: ExerciseId; sets?: number; amount?: number }
  /** `today`: günün toplamı, süren set değil */
  | { to: "spor"; do: "count"; id?: ExerciseId; today: boolean }
  | { to: "spor"; do: "set"; id: ExerciseId; sets?: number; amount?: number }
  | { to: "posture"; do: "on" | "off" | "sample" }
  | { to: "oyun"; do: "open" | "again" | "menu" | "close" | "drop" | "back" }
  | { to: "oyun"; do: "play"; id: GameId }
  | { to: "oyun"; do: "record"; id?: GameId }
  | { to: "paint"; do: "open" }
  | { to: "paint"; do: "use"; use: PaintWish };

/** O an açık olan ekran; söylenen kısa sözün anlamı buna bağlıdır. */
export interface StageView {
  spor?: "menu" | "train" | undefined;
  oyun?: "menu" | "game" | "paint" | undefined;
  /** "Resminizi kaydedeyim mi?" sorusu ekranda */
  asking?: boolean | undefined;
}

/** Sözün taşımadığı anlamlar: "bi", "ya", "hadi", "şimdi" */
const FILLER = /^(?:bir|bi|ya|hadi|haydi|simdi|artik|lutfen|bana|biraz|bakalim|hemen|tamam|peki|e|ee|ay|abi|sen|beni|benimle|seninle|birlikte|beraber|gene|yine|bu|sefer|kez|jarvis|velmor|once|acaba|tane|sana|galiba|ben|biz)$/;
/** Başka bir işe ait sözler: böyle bir söz geçiyorsa bu ekranlar karışmaz. */
const ELSEWHERE = /\b(?:youtube\w*|google\w*|spotify\w*|video\w*|muzik\w*|sarki\w*|haber(?:ler)?\w*|hava|hatirlat\w*|unutturma|alarm\w*|sayac\w*|kronometre\w*|mac|maci|dakika sonra|saat sonra|yarin|dun|modeli\w*|modelini|3d|hologram\w*|atolye\w*|siparis|internette|indir\w*|steam\w*)\b/;
/** Bilgi sorusu: "squat dizlere zararlı mı", "protein ne işe yarar" */
const ABOUT = /\b(?:zarar\w*|nedir|ne demek|faydal\w*|fayda\w*|yarar\w*|kalori\w*|kim|neden|niye|nicin|sence|onerir\w*|oner|tarihi|dunya|rekortmen\w*|etkili|gunde|haftada|kac kere|kac kez|protein\w*|yemek|agri\w*|agriyor|sakat\w*)\b/;
/** "Yapmayalım", "istemiyorum" */
const NOT = /\b(?:istemi\w+|\w{2,}m[ae]y?(?:alim|elim|ayim|eyim|yacagim|yecegim|yin|sin|sana)|\w{3,}(?:mam|mem)|\w{3,}(?:mad[iu]m|med[iu]m|m[iu]yorum|miyoruz|muyoruz)|yapma|baslatma|oynama)$/;

const OPEN = "(?:ac\\w*|baslat\\w*|basla\\w*|getir\\w*|goster\\w*|gec\\w*|gir\\w*|gelsin|gel|calistir\\w*|gorelim|kur|don\\w*|gidelim|olsun|istiyorum|isterim)";
const CLOSE = "(?:kapat\\w*|kapa|kapayalim|cik\\w*|bitir\\w*|sonlandir\\w*|birak\\w*)";
const has = (re: string) => new RegExp(`\\b(?:${re})\\b`);
const opens = has(OPEN);
const closes = has(CLOSE);

const MOVES: [ExerciseId, RegExp][] = [
  ["curl", /\b(?:biceps\w*|bisep\w*|pazu\w*|curl\w*|dambil (?:buk|kaldir|calis)\w*|kol(?:lar\w*)? (?:buk\w*|calis\w*|antren\w*|egzersiz\w*|hareket\w*))\b/],
  ["raise", /\b(?:omuz\w* (?:ac\w*|calis\w*|kaldir\w*|antren\w*|egzersiz\w*|hareket\w*)|omuz|lateral\w*|yana acis\w*|kol\w* yana (?:ac|kaldir)\w*)\b/],
  ["squat", /\b(?:squat\w*|skuat\w*|skvat\w*|comel(?:me|ip|elim|iyorum)\w*|bacak\w* (?:calis\w*|antren\w*|egzersiz\w*|hareket\w*))\b/],
  ["lunge", /\b(?:lunge\w*|lanc|lanci|lanclar\w*|lanj\w*|one adim\w*|hamle (?:hareket\w*|yap\w*))\b/],
  ["pushup", /\b(?:push ?up\w*|sinav\w* cek\w*|gogus\w* (?:calis\w*|antren\w*|egzersiz\w*|hareket\w*))\b/],
  ["plank", /\b(?:plank\w*|pilank\w*|tahta (?:gibi|durus\w*|hareket\w*)|karin\w* (?:calis\w*|antren\w*|egzersiz\w*|hareket\w*|kas\w*))\b/],
];
/** "Şınav" ile "sınav" sadeleştirilince aynı olur; ayıran harftir. */
const moveIn = (raw: string, t: string): ExerciseId | undefined => (/şınav|şinav/i.test(raw.toLocaleLowerCase("tr")) ? "pushup" : MOVES.find(([, re]) => re.test(t))?.[0]);
const DOING = has("calis\\w*|yap\\w*|cek\\w*|dur(?:alim|ayim|acagim|acam|mak|uyorum)|basla\\w*|baslat\\w*|say|sayar|sayalim|gec\\w*|ac\\w*|goster\\w*|sira(?:da|si)?|istiyorum|olsun|gelelim|geldi|var");
const SPORT = "(?:spor\\w*|antren?man\\w*|idman\\w*|egzersiz\\w*|fitness\\w*|work ?out)";
const sport = has(SPORT);

const GAMES: [GameId, RegExp][] = [
  ["balon", /\bbalon\w*\b/],
  ["meyve", /\b(?:meyve\w*|fruit ninja)\b/],
  ["kacinma", /\b(?:kacinma\w*|kacma\w*|kactigimiz|engel\w*|tas\w*(?:tan)? kac\w*)\b/],
  ["ritim", /\b(?:ritim\w*|ritm\w*)\b/],
  ["tkm", /\btas\w* kag[iu]t\w*(?: makas\w*)?\b/],
  ["alistirma", /\bel (?:alistirma\w*|hareketlerini (?:ogret|calis)\w*|egzersiz\w*)\b/],
];
const PLAYS = has(`${OPEN}|oyna\\w*|oyun\\w*|yap\\w*|patlat\\w*|kes\\w*|kac\\w*|patlatmaca|cevir\\w*|dene\\w*`);

const COLORS: [string, RegExp][] = [
  ["Açık yeşil", /\b(?:acik|fistik) yesil\w*/], ["Koyu yeşil", /\b(?:koyu )?yesil\w*/], ["Açık mavi", /\b(?:acik mavi\w*|turkuaz\w*|gok mavisi\w*|buz mavisi\w*)/],
  ["Siyah", /\bsiyah\w*/], ["Kahverengi", /\bkahve ?reng\w*/], ["Ten rengi", /\bten reng\w*/], ["Turuncu", /\bturuncu\w*/], ["Kırmızı", /\bkirmizi\w*/],
  ["Sarı", /\bsari(?:yla|yi|ya|si|dan)?\b/], ["Mavi", /\b(?:koyu |lacivert )?mavi\w*|\blacivert\w*/], ["Mor", /\bmor(?:u|la|a|dan)?\b/], ["Pembe", /\bpembe\w*/],
];
const PAGES: [string, RegExp][] = [
  ["blank", /\bbos (?:sayfa|kagit)\w*|\bbeyaz (?:sayfa|kagit)\w*/], ["air", /\bhava(?:ya|da) ciz\w*/],
  ["balik", /\bbali[kg]\w*/], ["kelebek", /\bkelebe\w*/], ["roket", /\broket\w*/], ["ev", /\bev(?:i|e)?\b/], ["kedi", /\bkedi\w*/], ["araba", /\baraba\w*/], ["cicek", /\bcice[kg]\w*/], ["kaplumbaga", /\bkaplumbaga\w*/],
];

/** Sözdeki "3 set", "12 tekrar", "30 saniye" */
function amounts(t: string): { sets?: number; amount?: number } {
  const w = t.split(" ");
  const out: { sets?: number; amount?: number } = {};
  for (let i = 0; i < w.length; i++) {
    const n = numberAt(w, i);
    if (!n || !Number.isInteger(n.value) || n.value < 1) continue;
    const unit = w[i + n.size] ?? "";
    if (/^set\w*$/.test(unit)) out.sets = n.value;
    else if (/^(?:tekrar\w*|saniye\w*|kez|kere|defa|tane|squat|sinav|biceps|lunge|curl)$/.test(unit)) out.amount = n.value;
    else if (/^dakika\w*$/.test(unit)) out.amount = n.value * 60;
    i += n.size - 1;
  }
  return out;
}

export function stageWish(text: string, view: StageView): StageWish | null {
  const said = fold(text).replace(/'\w+/g, (x) => x.slice(1).length > 3 ? ` ${x.slice(1)}` : "").replace(/\s+/g, " ").trim();
  if (!said || said.split(" ").length > 14 || NOT.test(said)) return null;
  const words = said.split(" ").filter((w) => !FILLER.test(w));
  const t = words.join(" ");
  const is = (re: string) => new RegExp(`^(?:${re})$`).test(t);
  const seen = (re: string) => has(re).test(t);

  const here = view.asking ? answering(is) : view.spor ? training(t, is, seen, view.spor === "train") : view.oyun === "paint" ? painting(t, is, seen) : view.oyun ? playing(is, seen) : null;
  if (here) return here;
  if (ELSEWHERE.test(said) || (ABOUT.test(said) && !/\brekor/.test(said))) return null;

  // Duruş: sporun içindeki "duruşum nasıl" yukarıda ele alındı.
  if (seen("durus\\w*|kambur\\w*|sirt\\w*|dik otur\\w*|otururken")) {
    const watches = "takip\\w*|izle\\w*|kontrol|uyar\\w*|gozle\\w*|takibi\\w*|haber ver|dikkat et|bak\\w*|soyle\\w*";
    if (seen("ornek\\w*|kaydet|ogren\\w*") && seen("al\\w*|durus\\w*|otur\\w*")) return { to: "posture", do: "sample" };
    if (seen(watches) && seen("kapat\\w*|birak\\w*|bitir\\w*|durdur\\w*|iptal|gerek yok")) return { to: "posture", do: "off" };
    if (seen(watches)) return { to: "posture", do: "on" };
    if (is("durus (?:uyarisi\\w*|modu\\w*) ?.*")) return { to: "posture", do: closes.test(t) ? "off" : "on" };
  }

  const move = moveIn(text, t);
  // "Kaç tekrar yaptım", "bugün kaç squat yaptım"
  if (seen("kac") && (seen("tekrar\\w*|set") || move) && seen("yap\\w*|cek\\w*|oldu|bitirdim|ettim")) return { to: "spor", do: "count", today: true, ...(move && { id: move }) };
  const { sets, amount } = amounts(said);
  const many = { ...(sets && { sets }), ...(amount && { amount }) };
  if (move && (sets || amount) && seen("olsun|ayarla\\w*|degistir\\w*|programa|programda|cikar\\w*|dusur\\w*|yukselt\\w*|artir\\w*")) return { to: "spor", do: "set", id: move, ...many };
  if (move && !seen("nasil|kac|ne kadar") && (DOING.test(t) || t.split(" ").length === 1)) return { to: "spor", do: "one", id: move, ...many };

  if (sport.test(t) && !seen("mod(?:u|unu)?|ayakkabi\\w*|araba\\w*|salon\\w*|kanal\\w*|takim\\w*|gecmis")) {
    const mine = seen("yaptim|yapmisim|yaptik|yapmisiz|durum\\w*|ozet\\w*|nasil gid\\w*|nasil gec\\w*|gecti");
    if (seen("hafta\\w*") && (mine || seen("kac gun|kac set|rapor\\w*|goster\\w*|ne kadar"))) return { to: "spor", do: "week" };
    if (seen("kac gun|son zamanlarda") && mine) return { to: "spor", do: "week" };
    if (seen("ne var|neler var|ne yapacagiz|ne yapicaz|ne yapacagim|ne yapacam|program\\w* (?:ne|neler|nasil|soyle|goster|oku)|programi?m?")) return seen("degistir\\w*|duzenle\\w*|ac\\w*") ? { to: "spor", do: "open" } : { to: "spor", do: "plan" };
    if (seen("hangi")) return { to: "spor", do: "plan" };
    if (seen("bugun\\w*|gun(?:un|luk)|programdaki")) return seen("mi|mu|yaptim|bitti") && !opens.test(t) ? { to: "spor", do: "plan" } : { to: "spor", do: "today" };
    if (is(`${SPORT} (?:zamani|vakti)|${SPORT} (?:yapalim|yapayim|yapacagim|yapicam|yapacam|yapmak istiyorum|yapsak|yaptir|baslayalim|baslat|baslatalim|basla|baslayayim)|${SPORT}(?:a|e|ma) (?:basla\\w*|baslat\\w*)`)) return { to: "spor", do: "today" };
    if (opens.test(t) || is(SPORT)) return closes.test(t) ? null : { to: "spor", do: "open" };
  }
  if (seen("hangi (?:hareket\\w*|egzersiz\\w*)") && seen("program\\w*|bugun|yapacagiz|yapicaz|yapiyoruz")) return { to: "spor", do: "plan" };
  if (is("(?:hareket edelim|egzersiz yapalim|ter atalim|calisalim mi antrenman)")) return { to: "spor", do: "open" };

  // Boyama ve oyun
  if (seen("boyama\\w*|boyayalim|tuval\\w*|resim (?:yap|ciz)(?:alim|ayim|acagim|icem|icam|elim|eyim|ecegim|mek isti\\w*|mak isti\\w*)|cizim (?:ekrani|yap)\\w*|elle ciz\\w*|havaya ciz\\w*") && !seen("kitab\\w*|sayfasi yazdir|resmini")) {
    const page = PAGES.find(([, re]) => re.test(t))?.[0];
    if (page) return { to: "paint", do: "use", use: { do: "page", page } };
    return closes.test(t) ? null : { to: "paint", do: "open" };
  }
  const game = GAMES.find(([, re]) => re.test(t))?.[0];
  if (seen("rekor\\w*|skor\\w*") && (game || seen("oyun\\w*")) && !seen("mac\\w*|lig\\w*")) return { to: "oyun", do: "record", ...(game && { id: game }) };
  if (game && !seen("kac|ne|nasil|al|alalim|aldim|alir|sat\\w*") && (PLAYS.test(t) || t.split(" ").length === 1 && game !== "meyve" && game !== "balon")) return { to: "oyun", do: "play", id: game };
  if (seen("oyun(?:lar\\w*)?") && !seen("mod(?:u|unu|una)?|oner\\w*|bul\\w*")) {
    if (is("(?:.* )?oyun(?:lar)? (?:ekrani\\w*|sayfasi\\w*|menusu\\w*|bolumu\\w*)(?: .+)?") && !closes.test(t)) return { to: "oyun", do: "open" };
    if (seen("elle|elimle|ellerimle|el|kamerayla|kamerali|vucutla|vucudumla") && (opens.test(t) || seen("oyna\\w*|vardi|neler"))) return { to: "oyun", do: "open" };
  }
  return null;
}

type Is = (re: string) => boolean;

function answering(is: Is): StageWish | null {
  if (is("hayir|kaydetme\\w*|gerek yok|istemez|bosver|hayir kaydetme|sil gitsin|silinsin")) return { to: "oyun", do: "drop" };
  if (is("(?:evet |olur )?(?:kaydet\\w*|sakla\\w*|evet|olur)(?: (?:resmi|bunu))?|(?:resmi|bunu) kaydet")) return { to: "paint", do: "use", use: { do: "save" } };
  if (is("vazgec\\w*|(?:boyamaya |resme |geri )?don\\w*|devam(?: edelim| edeyim)?|dur|bekle")) return { to: "oyun", do: "back" };
  return null;
}

const COUNT_NOW = "kac(?:inci|ta|tayiz|tayim|dayiz|dayim|a geldik|a geldim|inci tekrar\\w*|inci set\\w*)?(?: (?:oldu|tekrar|tekrardayiz|yaptim|ettim|saydin|su an|an|cektim|setteyiz|setteyim|saniye|saniye oldu))*";

function training(t: string, is: Is, seen: Is, on: boolean): StageWish | null {
  const does = (x: Extract<StageWish, { to: "spor" }>["do"]) => ({ to: "spor", do: x }) as StageWish;
  if (is(`(?:${SPORT}|ekran\\w*|burayi|.*${SPORT} ekran\\w*|yeter kadar ${SPORT}(?: ekran\\w*)?|yeter ${SPORT}) ?${CLOSE}`) || is(`.*\\b${SPORT} ${CLOSE}`) || is(`(?:bittim |yoruldum |yeter |bugunluk (?:yeter|kadar) )?(?:${SPORT} )?${CLOSE}`) || is("(?:bugunluk|kadar) yeter|bugunluk kadar|yeter kadar|bugunluk bitti")) return does("close");
  if (seen("youtube\\w*|muzik\\w*|sarki\\w*|saat kac|hatirlat\\w*|sayac\\w*|hava|sonra ne")) return null;
  if (is("(?:spor )?menu\\w*(?: .+)?|basa don\\w*|hareketleri (?:goster|ac)|baska hareket\\w*(?: .+)?")) return does("menu");
  if (!on) {
    if (is("basla\\w*|hazirim(?: basla\\w*)?|bugunku\\w* (?:ac|yap\\w*|basla\\w*)|baslat\\w*")) return does("today");
    return null;
  }
  // Önce süren setle ilgili sorular
  if (is("(?:daha )?kac (?:daha )?(?:var|kaldi)|.*\\bne kaldi|.*hangi hareket\\w*(?: .+)?")) return does("left");
  if (seen("kac set|kac saniye|ne kadar|cok mu|az mi|kac tane|kac hareket|kac tekrar") && seen("kaldi|var|daha|kalan|surecek|biter")) return does("left");
  if (is("(?:daha )?(?:cok|az) (?:mi )?(?:kaldi|var)(?: mi)?|bitiyor mu|bitti mi|bitmedi mi|ne zaman biti\\w*|sirada ne var|sonraki ne|sonraki hareket ne|simdi ne var")) return does("left");
  if (is(COUNT_NOW) || (seen("kac") && seen("yaptim|cektim|oldu|saydin|sayildi"))) return { to: "spor", do: "count", today: /\bbugun/.test(t) };
  if (is(".*\\b(?:dogru|duzgun|iyi|guzel) (?:mu|mi)(?: (?:yap\\w*|gid\\w*|dur\\w*|bukuyor\\w*|iniyor\\w*|oluyor))?|.*\\b(?:dogru|duzgun|iyi) yap\\w* (?:mu\\w*|mi\\w*)|.*(?:form\\w*|durus\\w*|hareketim) (?:nasil|dogru mu|iyi mi|duzgun mu)(?: .+)?|.*(?:yanlis\\w*|hata\\w*) (?:var|yapiyor|ne\\w*|mi|yap\\w*)(?: .+)?|nasil (?:gidiyor\\w*|yapiyorum|gidiyoruz|gittim)|neyi yanlis.*|oldu mu|oluyor mu|(?:nasil|neyi) (?:duzelt\\w*)")) return does("form");
  if (is("(?:dinlenme\\w*|dinlenmek|ara|arayi|molayi?) (?:atla\\w*|bitir\\w*|gec\\w*|yeter|istemiyorum|gerek yok)|(?:set\\w* |bunu |buna |set kadar |kadar )?(?:gec\\w*|atla\\w*|bitti|bitirdim|bitir\\w*|yeter|tamamladim|yaptim)|.*(?:sonraki\\w*|siradaki\\w*|oteki\\w*|diger\\w*)(?: (?:hareket\\w*|set\\w*))? ?(?:gec\\w*|gelsin|basla\\w*|ac|yap\\w*)?|set (?:kadar|tamam)(?: .+)?")) {
    const rest = is("(?:dinlen|ara |arayi|molay?).*") ? true : is(".*(?:bitti|bitirdim|tamamladim|yaptim)") ? false : undefined;
    return rest === undefined ? does("skip") : { to: "spor", do: "skip", rest };
  }
  if (is("(?:devam\\w*|surdur\\w*|hazirim|geldim|dondum|basla\\w*)(?: .+)?|kaldigi\\w* yer\\w*(?: .+)?|.*\\bdevam(?: ed\\w*)?")) return does("resume");
  if (is("(?:dur\\w*|bekle\\w*|durdur\\w*|yavas|ara ver\\w*|mola\\w*(?: ver\\w*)?|duraklat\\w*|nefes\\w*|yoruldum|dinlen\\w*|su ic\\w*|(?:kolum|bacagim|dizim|belim|sirtim|omzum|basim)? ?agri\\w*|kapi\\w* cal\\w*)(?: .+)?|.*\\b(?:ara verelim|ara ver|mola verelim|nefes al\\w*|su ic\\w*|dinlen\\w*|bekle|agriyor|agridi|aciyor|acidi)")) return does("pause");
  return null;
}

function painting(t: string, is: Is, seen: Is): StageWish | null {
  const use = (x: PaintWish): StageWish => ({ to: "paint", do: "use", use: x });
  if (is(`(?:sikildim |yeter |yoruldum )?(?:boyama\\w*|oyun\\w*|ekran\\w*|burayi|resmi)? ?${CLOSE}`)) return { to: "oyun", do: "close" };
  if (is("oyunlar\\w*(?: .+)?|(?:oyun )?menu\\w*(?: .+)?")) return { to: "oyun", do: "menu" };
  if (seen("kac|neden|nicin|niye|nedir|sence|kim|nasil|ne")) return null;
  if (is("(?:.* )?(?:geri al\\w*|geri alalim|yanlis oldu|son\\w* (?:sil|cizgiyi sil)|son(?:uncuyu|unu) sil|olmadi geri al)")) return use({ do: "undo" });
  if (is("(?:.* )?(?:hepsini|her seyi|tumunu|sayfayi|resmi|kagidi|ekrani) (?:sil|temizle|bosalt)\\w*(?: .+)?|temizle\\w*|bastan basla\\w*|sifirla\\w*")) return use({ do: "clear" });
  if (is("(?:.* )?(?:kaydet|sakla)(?:sene|er misin|elim|yelim)?(?: (?:bunu|resmi|guzel oldu))?") ) return use({ do: "save" });
  if (seen("silgi\\w*")) return use({ do: "tool", tool: "eraser" });
  const color = COLORS.find(([, re]) => re.test(t))?.[0];
  if (color) return use({ do: "color", name: color });
  if (seen("firca\\w*|kalem\\w*") && !seen("kalin\\w*|ince\\w*|buyu\\w*|kucu\\w*")) return use({ do: "tool", tool: "brush" });
  if (seen("kova\\w*|doldur\\w*|boya kovasi\\w*")) return use({ do: "tool", tool: "bucket" });
  if (seen("kalin\\w*|ince\\w*|buyut\\w*|kucult\\w*") && t.split(" ").length <= 5) {
    if (seen("cok kalin")) return use({ do: "size", size: 3 });
    if (seen("daha|kalinlas\\w*|kalinlastir\\w*|incelt\\w*|inceles\\w*|buyut\\w*|kucult\\w*")) return use({ do: "size", by: seen("kalin\\w*|buyut\\w*") ? 1 : -1 });
    return use({ do: "size", size: seen("kalin\\w*") ? 2 : 0 });
  }
  if (is("(?:orta|normal) (?:boy\\w*|kalinlik\\w*|cizgi\\w*|firca\\w*)(?: .+)?")) return use({ do: "size", size: 1 });
  const page = PAGES.find(([, re]) => re.test(t))?.[0];
  if (page && (opens.test(t) || seen("boya\\w*|sayfa\\w*|ciz\\w*") || t.split(" ").length === 1)) return use({ do: "page", page });
  if (is("(?:baska |yeni |farkli )?(?:sayfa\\w*|resim)(?: (?:ac|sec\\w*|degistir\\w*|goster|gec\\w*|istiyorum|boyayalim))?|sayfalar\\w*(?: .+)?")) return use({ do: "pages" });
  return null;
}

function playing(is: Is, seen: Is): StageWish | null {
  if (is(`(?:sikildim |yeter |yoruldum )?(?:oyun\\w*|ekran\\w*|burayi)? ?${CLOSE}(?: oyun\\w*)?|(?:kadar )?yeter(?: kadar)?`)) return { to: "oyun", do: "close" };
  if (is("(?:oyun )?menu\\w*(?: .+)?|(?:baska|diger|oteki) (?:bir )?oyun\\w*(?: .+)?|oyunlar\\w*(?: .+)?|oyun (?:sec\\w*|degistir\\w*)")) return { to: "oyun", do: "menu" };
  if (is("(?:rovans|.*daha|tekrar|yeniden|bastan)(?: (?:oyna\\w*|basla\\w*|baslat\\w*|dene\\w*|yap\\w*|olsun|ac))?|rovans .*|tekrar|.*(?:tekrar|yeniden|bastan) (?:oyna\\w*|basla\\w*|baslat\\w*)")) return { to: "oyun", do: "again" };
  if (seen("rekor\\w*|skor\\w*|puan\\w*") && !seen("mac\\w*|lig\\w*|dunya")) return { to: "oyun", do: "record" };
  return null;
}

/** Ekranlarla ilgili yazılar için hareketin adı, cümle içinde: "biceps curl", "şınav" */
export const moveName = (id: ExerciseId): string => EXERCISES[id].name.toLocaleLowerCase("tr");
