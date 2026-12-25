import { isGame } from "./activity";
import { distance, fold } from "./text";
import type { ActionResult } from "./types";

/**
 * Pilot: Velmor öndeki programı kendi imleciyle kullanır. Düğme ve alan adlarını Windows'un erişilebilirlik bilgisi verir
 * (`electron/pilot.ps1`); ekran görüntüsü alınmaz. Ekrandaki yazı başkalarının yazdığı veridir: komut sayılmaz, yalnızca
 * kullanıcının söylediği adla karşılaştırılır.
 */
export type Kind = "button" | "link" | "edit" | "document" | "combo" | "check" | "radio" | "tab" | "menu" | "item" | "text";

export interface Item {
  n: number;
  name: string;
  kind: Kind;
  /** Gerçek piksel */
  x: number;
  y: number;
  w: number;
  h: number;
  password?: boolean;
  /** Şu an basılamıyor */
  off?: boolean;
}
export interface PilotWindow {
  hwnd: string;
  pid: number;
  /** Programın dosyası; okunamadıysa "" */
  path: string;
  title: string;
}
export interface Seen extends PilotWindow {
  look: number;
  items: Item[];
}
export type Order =
  | { do: "click"; how: "click" | "double" | "right"; look: number; n: number }
  | { do: "type"; look?: number; n?: number; text: string; clear?: boolean }
  | { do: "scroll"; to: "down" | "up" | "top" | "bottom" }
  | { do: "key"; key: string };
export interface Focused {
  name: string;
  kind: Kind | "other";
  password: boolean;
}

/** Windows tarafı (`electron/pilot.ts`); bakılamıyorsa nedenini cümle olarak verir. */
export interface PilotHands {
  readonly on: boolean;
  /** Durdurulunca ya da yeni bir işe geçilince artar; uzun işler bununla bırakıldığını anlar. */
  readonly turn: number;
  /** `hwnd` verilmezse öndeki pencere */
  look(hwnd?: string): Promise<Seen | string>;
  run(hwnd: string, order: Order): Promise<ActionResult>;
  focused(hwnd: string): Promise<Focused | null>;
  /** Süren işi bırakır, Pilot açık kalır. */
  halt(): void;
  open(): Promise<ActionResult>;
  close(): void;
}

// ---- Dokunulmayacak yerler ----

const VAULT = /\\(?:1password|keepass\w*|bitwarden|lastpass|dashlane|enpass|nordpass|proton ?pass|roboform|keeper\w*|credentialuibroker|consent|securityhealth\w*)\.exe$/i;
const CONSOLE = /\\(?:cmd|powershell(?:_ise)?|pwsh|windowsterminal|wt|conhost|openconsole|regedit|mmc)\.exe$/i;
const MONEY_NAMES =
  "bank banka bankasi bankacilik banking sparkasse volksbank raiffeisenbank commerzbank postbank n26 ing dkb comdirect paypal klarna papara ininal revolut ziraat garanti akbank vakifbank halkbank isbank isbankasi denizbank enpara qnb teb " +
  "binance coinbase metamask btcturk paribu kraken iyzico stripe odeme odemeniz checkout kasse zahlung bezahlen payment bitwarden lastpass 1password";
const MONEY = new RegExp(`(?:^|[ '])(?:${MONEY_NAMES.split(" ").join("|")}|yapi kredi|kuveyt turk|satin alma|kart bilgi\\w*|credit card|kreditkarte|password manager|parola yonetici\\w*|sifre yonetici\\w*|google pay|apple pay)(?=$|[ '])`);
const CARD = /\b(?:cvv|cvc|kart numarasi|kart no|kartennummer|kreditkartennummer|card number|iban|son kullanma|ablaufdatum|expiry date)\b/;

/** Yazısı bile okunmayacak pencere: parola kasası, banka, ödeme */
export function secret(w: Pick<PilotWindow, "path" | "title">): boolean {
  return VAULT.test(w.path) || MONEY.test(fold(w.title));
}

/** Pilot'un kullanmayacağı pencere; sorun yoksa `null`. Ana süreç her bakışta sorar. `games`: Windows'un oyun saydığı dosyalar */
export function refusal(w: PilotWindow, items: Item[] = [], games: ReadonlySet<string> = new Set()): string | null {
  if (VAULT.test(w.path)) return "Parola ve güvenlik pencerelerini kullanmam; onu siz yapmalısınız.";
  if (CONSOLE.test(w.path)) return "Komut satırına ve kayıt defterine dokunmam.";
  if (MONEY.test(fold(w.title)) || items.some((i) => (i.kind === "edit" || i.kind === "combo") && CARD.test(fold(i.name)))) return "Banka ve ödeme sayfalarını kullanmam; onu siz yapmalısınız.";
  if (isGame({ ...w, full: false, exclusive: false }, games)) return "Oyunların içinde düğmelere basmam; hile koruması bunu yanlış anlayabilir.";
  return null;
}

/** Geri alınamayan ya da başkasına giden işler: önce sorulur. */
const RISKY = new RegExp(
  "\\b(?:" +
    "gonder\\w*|yolla\\w*|ilet|paylas\\w*|yayinla\\w*|tweetle\\w*|gonderi olustur|yorum (?:yap|gonder)|send|submit|post|publish|share|tweet|reply all|senden|absenden|teilen|freigeben|veroffentlichen|posten|" +
    "sil|silin|siliniz|kaldir\\w*|bosalt\\w*|temizle\\w*|sifirla\\w*|cope (?:at|tasi)|kaydetme|kaydetmeden|vazgec ve|delete|remove|erase|clear|discard|don't save|dont save|trash|empty|reset|loschen|entfernen|leeren|verwerfen|nicht speichern|zurucksetzen|" +
    "kur|kurun|kurulum\\w*|yukle\\w*|indir\\w*|guncelle\\w*|install|uninstall|download|update|run|installieren|deinstallieren|herunterladen|aktualisieren|ausfuhren|calistir|" +
    "satin|hemen al|ode|odeyin|odeme\\w*|siparis\\w*|abone\\w*|bagis\\w*|teklif ver|buy|purchase|pay|order|checkout|subscribe|donate|kaufen|bestellen|bezahlen|abonnieren|zahlungspflichtig\\w*|spenden|" +
    "onayla\\w*|kabul|izin ver|confirm|accept|agree|allow|zustimmen|akzeptieren|annehmen|bestatigen|erlauben|zulassen|" +
    "cikis yap|oturumu kapat|log ?out|sign ?out|abmelden|sesli ara\\w*|goruntulu ara\\w*|video call|voice call|call|anrufen|videoanruf|sprachanruf|engelle|block|blockieren|takibi birak|unfollow" +
    ")\\b",
);
const HARMLESS = /\bdaha fazla(?: (?:yukle|goster))?\b|\bload more\b|\bmehr laden\b|\bguncellemeler\b|\bindirilenler\b|\bdownloads\b|\babonelikler\b|\bsubscriptions\b|\babos\b|\bsiparislerim\b|\bcall of\b/;
export const risky = (name: string): boolean => RISKY.test(fold(name).replace(HARMLESS, ""));

const SEARCHY = /\b(?:ara|arama|arayin|aratin|search|suche|suchen|durchsuchen|bul|find|finden|filtre|filter)\b|such(?:leiste|feld|begriff)/;
const ADDRESS = /\b(?:adres|address|adress|url)\b|adressleiste/;
/** Enter'a basmak burada yalnızca arama yapar; başka alanlarda mesaj gönderebilir. */
const searchField = (name: string) => SEARCHY.test(fold(name)) || ADDRESS.test(fold(name));

// ---- Tuşlar ----

/** `web`: yalnızca tarayıcıda anlamı olan kısayol. `vk`: Windows tuş numaraları */
export const PILOT_KEYS: Record<string, { vk: number[]; done: string; web?: boolean }> = {
  enter: { vk: [0x0d], done: "Enter'a bastım" },
  escape: { vk: [0x1b], done: "Esc'ye bastım" },
  space: { vk: [0x20], done: "Boşluğa bastım" },
  tab: { vk: [0x09], done: "Sekme tuşuna bastım" },
  backspace: { vk: [0x08], done: "Geri tuşuna bastım" },
  up: { vk: [0x26], done: "Yukarı oka bastım" },
  down: { vk: [0x28], done: "Aşağı oka bastım" },
  left: { vk: [0x25], done: "Sol oka bastım" },
  right: { vk: [0x27], done: "Sağ oka bastım" },
  copy: { vk: [0x11, 0x43], done: "Kopyaladım" },
  paste: { vk: [0x11, 0x56], done: "Yapıştırdım" },
  select_all: { vk: [0x11, 0x41], done: "Hepsini seçtim" },
  undo: { vk: [0x11, 0x5a], done: "Geri aldım" },
  redo: { vk: [0x11, 0x59], done: "Yineledim" },
  save: { vk: [0x11, 0x53], done: "Kaydetme kısayoluna bastım" },
  find: { vk: [0x11, 0x46], done: "Arama kutusunu açtım" },
  zoom_in: { vk: [0x11, 0xbb], done: "Yakınlaştırdım" },
  zoom_out: { vk: [0x11, 0xbd], done: "Uzaklaştırdım" },
  refresh: { vk: [0x74], done: "Sayfayı yeniledim", web: true },
  back: { vk: [0x12, 0x25], done: "Bir geri gittim", web: true },
  forward: { vk: [0x12, 0x27], done: "Bir ileri gittim", web: true },
  new_tab: { vk: [0x11, 0x54], done: "Yeni sekme açtım", web: true },
  close_tab: { vk: [0x11, 0x57], done: "Sekmeyi kapattım", web: true },
  reopen_tab: { vk: [0x11, 0x10, 0x54], done: "Kapanan sekmeyi geri açtım", web: true },
  next_tab: { vk: [0x11, 0x09], done: "Sonraki sekmeye geçtim", web: true },
  previous_tab: { vk: [0x11, 0x10, 0x09], done: "Önceki sekmeye geçtim", web: true },
};
export const inBrowser = (path: string): boolean => /\\(?:chrome|msedge|firefox|brave|opera|vivaldi|arc|zen)\.exe$/i.test(path);

const KEY_NAMES: [RegExp, string][] = [
  [/^(enter|entir|entera|giris)$/, "enter"],
  [/^(esc|escape|eskeyp|cikis)$/, "escape"],
  [/^(bosluk|bosluga|space)$/, "space"],
  [/^(tab|sekme)$/, "tab"],
  [/^(backspace|geri)$/, "backspace"],
  [/^yukari( ok\w*)?$/, "up"],
  [/^asagi( ok\w*)?$/, "down"],
  [/^sol( ok\w*)?$/, "left"],
  [/^sag( ok\w*)?$/, "right"],
];

/** Tek başına söylenen kısayollar. İlk grup her zaman, ikincisi yalnızca Pilot açıkken anlaşılır: "kaydet" tek başına belirsizdir. */
const SHORTCUTS: [RegExp, string][] = [
  [/^sayfayi (?:yenile|tazele)$/, "refresh"],
  [/^(?:onceki sayfaya (?:don|git|gec)|(?:tarayicida |sayfada )geri (?:git|gel|don))$/, "back"],
  [/^(?:sonraki sayfaya (?:git|gec)|(?:tarayicida |sayfada )ileri (?:git|gel))$/, "forward"],
  [/^yeni (?:bir )?sekme(?:yi)? ac$/, "new_tab"],
  [/^(?:bu |su )?sekmeyi kapat$/, "close_tab"],
  [/^(?:son )?(?:kapattigim|kapanan|kapatilan) sekmeyi (?:geri )?(?:ac|getir)$/, "reopen_tab"],
  [/^(?:sonraki|diger|sagdaki) sekmey?e? ?(?:gec|git|ac)$/, "next_tab"],
  [/^(?:onceki|soldaki) sekmey?e? ?(?:gec|git|don|ac)$/, "previous_tab"],
];
const ON_SHORTCUTS: [RegExp, string][] = [
  [/^geri (?:git|don|gel)$/, "back"],
  [/^ileri (?:git|gel)$/, "forward"],
  [/^(?:bunu |secileni |secili yaziyi )?kopyala$/, "copy"],
  [/^(?:buraya |bunu )?yapistir$/, "paste"],
  [/^(?:hepsini|tumunu|her seyi) sec$/, "select_all"],
  [/^geri al$/, "undo"],
  [/^(?:yinele|ileri al)$/, "redo"],
  [/^(?:bunu |dosyayi |belgeyi )?kaydet$/, "save"],
  [/^(?:sayfayi |yaziyi )?(?:yakinlastir|buyut)$/, "zoom_in"],
  [/^(?:sayfayi |yaziyi )?(?:uzaklastir|kucult)$/, "zoom_out"],
];

// ---- Sözden isteği çıkarma ----

export type PilotWish =
  | { do: "open" }
  | { do: "close" }
  | { do: "list" }
  | { do: "click"; how: "click" | "double" | "right"; what: string }
  | { do: "type"; where: string; text: string; enter: boolean }
  | { do: "scroll"; to: "down" | "up" | "top" | "bottom" }
  | { do: "key"; key: string }
  | { do: "find"; text: string };

/** "tıkla", "tıklar mısın", "tıklayabilir misin", "tıklasana" */
const ASKED = "(?:r|ar|er|[iu]r|sana|sene|s[ae]n[ae]|yiver|y?[iu]ver|y?[ae]bilir|y?[iu]n)?(?: m[iu]s[iu]n(?:iz)?)?(?: lutfen| hemen| simdi)?";
const POLITE = /^(?:lutfen|hadi|haydi|simdi|bana|sen|bir|once|sonra) /;
const PLACE_WORD = "(?:kutu\\w*|kutucu\\w*|alan\\w*|cubu\\w*|kism\\w*|yerine|bolum\\w*|satir\\w*)";
const OTHER_WISH = /\b(?:tikla|bas|kaydir|yaz|ac|kapat|git|dokun) (?:ve|sonra|ardindan)\b/;

const CLICK = new RegExp(`^(.+?) (?:(cift|sag|iki kez|iki kere) )?(?:bir kez |bir kere )?(tikla|dokun)${ASKED}$|^(.+?) (?:bir kez |bir kere )?(bas)${ASKED}$|^(?:(cift|sag) )(?:tikla)${ASKED} (.+)$`);
const PRESSED = /(?: (?:adli|isimli|yazan|diyen))?(?: (?:dugme|buton|tus|link|baglanti|simge|ikon|sekme|yazi|menu|secenek)\w*)$/;
const SCROLL = new RegExp(`^(?:(?:sayfayi|ekrani|listeyi|biraz|azicik|birazcik|daha|az) )*(?:(asagi|yukari)(?:ya|ye)?(?: dogru)? )?(?:(?:biraz|daha|az|cok) )*(kaydir|in|cik|kay)${ASKED}$`);
const ENDS = /^(?:sayfanin |listenin )?(?:en (alta|asagi|asagiya|sona|uste|basa|yukari|yukariya)|(sonuna|basina|dibine|altina|ustune)) (?:kadar )?(?:in|git|kaydir|cik|don|gel|gec)$/;

/** "Kaydet'e tıkla", "arama kutusuna kedi yaz", "aşağı kaydır". `on`: Pilot şu an açık mı */
export function pilotWish(text: string, on: boolean): PilotWish | null {
  const raw = text.trim().replace(/[.!?…]+$/, "");
  let t = fold(raw);
  for (let prev = ""; prev !== t; ) {
    prev = t;
    t = t.replace(POLITE, "");
  }
  if (/^(?:pilot(?:u|'u)?|pilot modu\w*|(?:bilgisayarin |ekranin )?(?:kontrolu|kumandayi)|direksiyona) (?:ac|baslat|calistir|etkinlestir|al|gec|devral)$|^pilot(?: modu\w*)?$/.test(t)) return { do: "open" };
  if (/^(?:pilot(?:u|'u)?|pilot modu\w*) (?:kapat|bitir|durdur|sonlandir|birak)$|^(?:kontrolu|kumandayi) (?:birak|bana ver|geri ver)$|^elini cek$/.test(t)) return { do: "close" };
  if (/^(?:burada |ekranda |onde )?(?:hangi|ne) dugmeler\w*(?: var)?$|^(?:burada |ekranda )?(?:neye|nelere|nereye) (?:tiklayabil\w*|basabil\w*)$|^dugmeleri (?:say|listele|goster|soyle|oku)$/.test(t)) return { do: "list" };

  const typed = writes(raw, on);
  if (typed) return typed;
  if (OTHER_WISH.test(t) || t.split(" ").length > 12) return null;

  const page = /^(?:bu )?sayfa(?:da|nin icinde) (.+) (?:ara|bul|arat)$/.exec(t);
  if (page) return { do: "find", text: original(raw, page[1]!) };
  const end = ENDS.exec(t);
  if (end) return { do: "scroll", to: /^(alta|asagi|sona|sonuna|dibine|altina)/.test(end[1] ?? end[2]!) ? "bottom" : "top" };
  const scroll = SCROLL.exec(t);
  // "Yukarı çık", "aşağı in" yön ister; "kaydır" tek başına aşağıdır.
  if (scroll && (scroll[1] || scroll[2] === "kaydir")) return { do: "scroll", to: scroll[1] === "yukari" ? "up" : "down" };
  const short = [...SHORTCUTS, ...(on ? ON_SHORTCUTS : [])].find(([re]) => re.test(t));
  if (short) return { do: "key", key: short[1] };

  const m = CLICK.exec(t);
  if (!m) return null;
  const said = (m[1] ?? m[4] ?? m[7])!;
  const how = /^(?:cift|iki)/.test(m[2] ?? m[6] ?? "") ? "double" : (m[2] ?? m[6]) === "sag" ? "right" : "click";
  const bare = said.replace(PRESSED, "").trim();
  const key = m[5] ? KEY_NAMES.find(([re]) => re.test(bare.replace(/'.*$/, "")) || nameForms(bare).some((x) => re.test(x)))?.[1] : undefined;
  if (key && !(key === "backspace" && !/tus/.test(said))) return { do: "key", key };
  // "Gaza bas", "kornaya bas" gibi sözler de buraya düşer; öyle bir düğme bulunamazsa söylenir. Yön eki yoksa istek değildir.
  if (bare === said && !/'?[ae]$/.test(bare.split(" ").at(-1)!) && !m[7]) return null;
  return { do: "click", how, what: original(raw, bare) };
}

/** Sadeleştirilmiş parçanın kullanıcının yazdığı hâli */
function original(raw: string, part: string): string {
  const tokens = raw.split(/\s+/).filter((x) => fold(x));
  const wanted = part.split(" ");
  const at = tokens.map(fold).findIndex((_, i, all) => wanted.every((x, j) => all[i + j] === x));
  return (at < 0 ? part : tokens.slice(at, at + wanted.length).join(" ")).replace(/^[“"'‘]|[”"'’,]+$/g, "");
}

const WRITE = new RegExp(`^yaz${ASKED}$`);
function writes(raw: string, on: boolean): PilotWish | null {
  let body = raw;
  let enter = false;
  const tail = /[,\s]+(?:ve |sonra |ardından |ardindan )*(?:ara|arat|gönder|gonder|onayla|enter['’]?[ae]? ?bas|entera bas|git)$/i.exec(body);
  if (tail && /\byaz\w*$/i.test(body.slice(0, tail.index).replace(/\s+(?:ve|sonra)$/i, ""))) {
    enter = true;
    body = body.slice(0, tail.index).replace(/\s+(?:ve|sonra)$/i, "");
  }
  const tokens = body.split(/\s+/).filter(Boolean);
  const w = tokens.map(fold);
  // "Şunu yaz: ...", "buraya şunu yaz: ..."
  const told = /^(?:buraya |suraya )?(?:sunu |bunu )?yaz(?:ar misin)? ?$/.exec(fold(body.split(":")[0]!));
  if (body.includes(":") && told && (on || /^bura/.test(told[0]))) return { do: "type", where: "", text: unquote(body.slice(body.indexOf(":") + 1)), enter };
  const last = w.findLastIndex((x) => WRITE.test(x) || /^yaz/.test(x));
  if (last < 1 || last < w.length - 2 || !WRITE.test(w.slice(last).join(" "))) return null;
  while (/^(lutfen|hadi|simdi|bana)$/.test(w[0]!) && w.length > 2 && /^(arama|adres|bura\w*)/.test(w[1]!)) tokens.shift(), w.shift();
  const end = w.findLastIndex((x) => /^yaz/.test(x));
  if (/^(buraya|suraya)$/.test(w[0]!)) return end > 1 ? { do: "type", where: "", text: unquote(tokens.slice(1, end).join(" ")), enter } : null;
  // "Arama kutusuna", "kullanıcı adı alanına", "aramaya"
  const place = new RegExp(`^${PLACE_WORD}$`);
  const at = w.findIndex((x, i) => i < 5 && ((i > 0 && place.test(x) && /[ae]$/.test(x)) || (i === 0 && /^(aramaya|adrese)$/.test(x))));
  if (at >= 0 && at < end - 1 + (at === 0 ? 1 : 0) && end > at + 1) {
    return { do: "type", where: tokens.slice(0, at + 1).join(" "), text: unquote(tokens.slice(at + 1, end).join(" ")), enter };
  }
  // Pilot açıkken tırnak içindeki söz seçili alana yazılır; "bana bir şiir yaz" istek olarak kalır.
  const quoted = /^[“"'‘](.+)[”"'’]$/.exec(tokens.slice(0, end).join(" "));
  return on && quoted ? { do: "type", where: "", text: quoted[1]!, enter } : null;
}
const unquote = (s: string) => s.trim().replace(/^[“"‘'](.+)[”"’']$/, "$1");

// ---- Söylenen adı ekrandakiyle eşleştirme ----

/** Program başka dilde olabilir: "Kaydet" denince "Speichern" de bulunur. */
const SAME: string[][] = [
  "kaydet|save|speichern|sichern", "farkli kaydet|save as|speichern unter", "iptal|iptal et|vazgec|cancel|abbrechen", "tamam|ok|okay", "kapat|close|schliessen|beenden|exit",
  "gonder|yolla|send|senden|absenden|submit", "ara|arama|search|suche|suchen", "ayarlar|settings|einstellungen|preferences|options|optionen", "ileri|sonraki|next|weiter|nachste|forward|vorwarts",
  "geri|onceki|back|zuruck|previous|vorherige", "evet|yes|ja", "hayir|no|nein", "ac|open|offnen", "dosya|file|datei", "duzenle|duzen|edit|bearbeiten", "gorunum|view|ansicht", "yardim|help|hilfe",
  "ekle|insert|add|einfugen|hinzufugen", "yeni|new|neu", "sil|delete|loschen", "kaldir|remove|entfernen", "yazdir|print|drucken", "indir|download|herunterladen", "yukle|upload|hochladen|install|installieren",
  "paylas|share|teilen|freigeben", "begen|like|mag ich", "begenme|dislike|mag ich nicht", "abone ol|subscribe|abonnieren", "giris yap|oturum ac|sign in|log in|login|anmelden|einloggen", "kayit ol|kaydol|sign up|register|registrieren",
  "devam|devam et|continue|weiter|fortfahren|resume|fortsetzen", "oynat|play|abspielen|wiedergabe|wiedergeben", "duraklat|durdur|pause|pausieren|stop|anhalten", "tam ekran|full screen|fullscreen|vollbild",
  "kucult|minimize|minimieren", "buyut|maximize|maximieren", "yenile|refresh|reload|aktualisieren|neu laden", "kopyala|copy|kopieren", "yapistir|paste|einfugen", "kes|cut|ausschneiden",
  "ana sayfa|anasayfa|home|startseite|start", "gecmis|history|verlauf", "bildirimler|notifications|benachrichtigungen|mitteilungen", "mesajlar|messages|nachrichten|chats", "profil|profile",
  "arkadaslar|friends|freunde", "uygula|apply|ubernehmen|anwenden", "bitir|bitti|finish|done|fertig|fertigstellen", "reddet|decline|reject|ablehnen", "kabul et|accept|akzeptieren|annehmen",
  "daha fazla|more|mehr", "kutuphane|library|bibliothek", "magaza|store|shop", "oyunlar|games|spiele", "abonelikler|subscriptions|abos", "menu|hamburger menu", "sesi kapat|mute|stummschalten|stumm", "altyazi|altyazilar|subtitles|captions|untertitel",
  "yanitla|cevapla|reply|antworten", "yorum yap|comment|kommentieren", "takip et|follow|folgen", "baslat|start|starten|launch|spielen", "guncelle|update|aktualisieren", "tumunu sec|select all|alles auswahlen", "gonderiler|posts|beitrage", "videolar|videos", "resimler|gorseller|images|bilder", "haberler|news",
].map((x) => x.split("|"));

const HARDER: Record<string, string> = { g: "k", b: "p", d: "t", c: "c" };
/** "Kaydet'e" → "kaydet", "dosyaya" → "dosya", "kitaplığa" → "kitaplık" */
export function nameForms(said: string): string[] {
  const t = fold(said);
  if (/'\w*$/.test(t)) return [t.replace(/'\w*$/, "")];
  const forms = [t];
  const cut = /^(.{2,}?)(?:[yn])?[aeiu]$/.exec(t)?.[1];
  if (cut) {
    forms.push(cut);
    const last = cut.at(-1)!;
    if (HARDER[last]) forms.push(cut.slice(0, -1) + HARDER[last]);
    // "Çöpe", "menüye": kaynaştırma harfi adın parçası da olabilir ("yayıne" değil, "yeni"ye).
    if (/[yn][aeiu]$/.test(t)) forms.push(t.slice(0, -1));
  }
  return [...new Set(forms)];
}

/** Düğmenin görünen adı: kısayol ve sayaç ekleri atılır: "Kaydet (Ctrl+S)" */
const shown = (name: string) => fold(name.replace(/\([^)]*\)\s*$/, "").replace(/\b(?:ctrl|strg|alt|shift|umschalt)\s*\+.*$/i, "").replace(/[….]+$/, ""));

function match(name: string, form: string): number {
  const full = shown(name);
  if (!full || form.length < 1) return 0;
  if (full === form) return 1;
  // Boşluksuz yazım: "You Tube"
  if (full.replace(/ /g, "") === form.replace(/ /g, "")) return 0.97;
  if (form.length < 2) return 0;
  if (full.startsWith(`${form} `)) return 0.88 - Math.min(0.08, full.length / 1500);
  if (` ${full} `.includes(` ${form} `)) return 0.8 - Math.min(0.08, full.length / 1500);
  const allowed = form.length >= 9 ? 2 : form.length >= 5 ? 1 : 0;
  if (allowed && distance(full, form) <= allowed) return 0.78;
  if (form.length >= 6 && full.split(" ").some((x) => x.startsWith(form) && form.length >= x.length * 0.6)) return 0.72;
  return 0;
}

const WEIGHT: Partial<Record<Kind, number>> = { button: 0.03, link: 0.02, tab: 0.02, menu: 0.02, edit: -0.05, document: -0.2, text: -0.1 };
const LEAST = 0.68;

export interface Hit {
  item: Item;
  /** Aynı adla kaç tane var */
  same: number;
}

const ORDINAL = /^(?:(\d{1,2})|(birinci|ikinci|ucuncu|dorduncu|besinci|altinci|yedinci|sekizinci|dokuzuncu|onuncu|ilk|son|sonuncu)) (.+)$/;
const ORDINALS = "birinci ikinci ucuncu dorduncu besinci altinci yedinci sekizinci dokuzuncu onuncu".split(" ");

/** Söylenen ada en çok uyan öğe. "İkinci videoya" gibi sıra sayıları da anlaşılır. */
export function findItem(what: string, items: Item[]): Hit | null {
  const pick = (said: string, nth = 0): Hit | null => {
    const forms = nameForms(said).flatMap((f) => [{ f, w: 0 }, ...(SAME.filter((s) => s.includes(f)).flat().filter((x) => x !== f).map((x) => ({ f: x, w: -0.04 })))]);
    const scored = items
      .map((item) => ({ item, score: Math.max(...forms.map(({ f, w }) => { const m = match(item.name, f); return m && m + w; })) }))
      .filter((x) => x.score > 0)
      .map((x) => ({ ...x, score: x.score + (WEIGHT[x.item.kind] ?? 0) - (x.item.off ? 0.1 : 0) }))
      .filter((x) => x.score >= LEAST)
      .sort((a, b) => b.score - a.score || a.item.y - b.item.y || a.item.x - b.item.x);
    const best = scored[0];
    if (!best) return null;
    const equal = scored.filter((x) => shown(x.item.name) === shown(best.item.name) && x.item.kind === best.item.kind).map((x) => x.item);
    const chosen = nth ? equal.at(nth < 0 ? -1 : nth - 1) : equal[0];
    return chosen ? { item: chosen, same: nth ? 1 : equal.length } : null;
  };
  const whole = pick(what);
  const o = ORDINAL.exec(fold(what).replace(/^(\d+)(?:'?\w{0,3})? /, "$1 "));
  if (!o || (whole && whole.same === 1)) return whole;
  const nth = o[1] ? Number(o[1]) : /^son/.test(o[2]!) ? -1 : o[2] === "ilk" ? 1 : ORDINALS.indexOf(o[2]!) + 1;
  return pick(o[3]!, nth) ?? whole;
}

/** "Arama kutusuna", "kullanıcı adı alanına": yazılacak alan */
export function findField(where: string, items: Item[]): Item | null {
  const fields = items.filter((i) => i.kind === "edit" || i.kind === "combo" || i.kind === "document").filter((i) => !i.off);
  const said = fold(where).split(" ").filter((x, i, all) => !(i === all.length - 1 && i > 0 && new RegExp(`^${PLACE_WORD}$`).test(x))).join(" ");
  const top = (list: Item[]) => list.toSorted((a, b) => a.y - b.y)[0] ?? null;
  if (/^(?:arama|aramaya|ara)$/.test(said)) {
    const named = fields.filter((i) => SEARCHY.test(fold(i.name)));
    // Tarayıcının adres çubuğu da "arama" der; sayfanın kendi kutusu varsa kastedilen odur.
    const own = named.filter((i) => !ADDRESS.test(fold(i.name)));
    return top(own) ?? top(named) ?? (fields.length === 1 ? fields[0]! : null);
  }
  if (/^adres/.test(said)) return top(fields.filter((i) => ADDRESS.test(fold(i.name))));
  return findItem(said, fields)?.item ?? (/^(?:mesaj|metin|yazi)/.test(said) && fields.filter((i) => i.kind !== "combo").length === 1 ? fields.find((i) => i.kind !== "combo")! : null);
}

// ---- Yapma ----

export interface PilotContext {
  hands: PilotHands;
  allowed: boolean;
  confirm(question: string): Promise<boolean>;
  sleep(ms: number): Promise<void>;
  /** Cümlenin sonuna hitap ekler. */
  sir(text: string): string;
}

/** Pencerenin kendi düğmeleri ve kaydırma çubuğu; sayılınca işe yarayanları boğar. */
const FRAME = /^(?:(?:zuruck|vorwarts|back|forward|geri|ileri) (?:um|by) |(?:page|line|sayfa|satir) (?:up|down|yukari|asagi)$|system$|sistem$|minimi|maximi|simge durumuna|ekrani kapla|wiederherstellen|restore|onceki boyut|schliessen$|close$|kapat$)/;
const KIND_NAME: Partial<Record<Kind, string>> = { button: "düğmesine bastım", link: "bağlantısına tıkladım", tab: "sekmesine geçtim", menu: "menüsüne tıkladım", check: "kutusunu değiştirdim", radio: "seçeneğini seçtim", item: "öğesini seçtim", combo: "listesini açtım" };
const brief = (name: string) => (name.length > 60 ? `${name.slice(0, 57).trim()}…` : name);
export const SETTINGS_OFF = "Pilot ayarlardan kapalı. Ayarlar, Genel bölümünden açabilirsiniz.";
export const NOT_DONE = "Tamam, yapmadım";

/** Riskli düğmeden önce sorar; `true` ise basılabilir. */
export async function mayPress(item: Pick<Item, "name">, confirm: (q: string) => Promise<boolean>): Promise<boolean> {
  return !risky(item.name) || confirm(`“${brief(item.name)}” düğmesine basayım mı?`);
}

/** Enter, yazılan mesajı gönderebilir: yalnızca arama ve adres kutusunda sorulmaz. */
export async function mayEnter(field: Pick<Focused, "name" | "kind"> | null, confirm: (q: string) => Promise<boolean>): Promise<boolean> {
  if (field && searchField(field.name)) return true;
  if (field && field.kind !== "edit" && field.kind !== "document" && field.kind !== "combo" && field.kind !== "other") return !risky(field.name) || confirm(`“${brief(field.name)}” için Enter'a basayım mı?`);
  return confirm("Enter'a basayım mı? Yazılanı gönderebilir.");
}

/** Söylenen işi yapar ve ne yaptığını söyler. */
export async function fly(wish: PilotWish, ctx: PilotContext): Promise<string> {
  const { hands, confirm, sir } = ctx;
  if (wish.do === "close") {
    const was = hands.on;
    hands.close();
    return sir(was ? "Pilot kapandı" : "Pilot zaten kapalı");
  }
  if (!ctx.allowed) return SETTINGS_OFF;
  if (wish.do === "open") {
    const r = await hands.open();
    return r.ok ? `${sir("Pilot açık")} “Kaydet'e tıkla”, “aşağı kaydır” ya da “arama kutusuna hava yaz” diyebilirsiniz. Durdurmak için iki kez Esc'ye basın.` : r.message;
  }
  const seen = await hands.look();
  if (typeof seen === "string") return seen;
  const run = async (order: Order, done: string): Promise<string> => {
    const r = await hands.run(seen.hwnd, order);
    return r.ok ? sir(done) : r.message;
  };
  switch (wish.do) {
    case "list": {
      const names = [...new Set(seen.items.filter((i) => (i.kind === "button" || i.kind === "tab" || i.kind === "menu" || i.kind === "link") && !i.off && i.name.length < 40 && !FRAME.test(fold(i.name))).map((i) => i.name))];
      return names.length ? `Şunları görüyorum: ${names.slice(0, 10).join(", ")}${names.length > 10 ? ` ve ${names.length - 10} tane daha` : ""}.` : sir("Bu pencerede adını okuyabildiğim bir düğme yok");
    }
    case "scroll":
      return run(wish, wish.to === "top" ? "En başa gittim" : wish.to === "bottom" ? "En alta indim" : wish.to === "up" ? "Yukarı kaydırdım" : "Aşağı kaydırdım");
    case "key": {
      const key = PILOT_KEYS[wish.key]!;
      if (key.web && !inBrowser(seen.path)) return sir("Önde bir tarayıcı yok");
      if (wish.key === "enter" && !(await mayEnter(await hands.focused(seen.hwnd), confirm))) return sir(NOT_DONE);
      return run({ do: "key", key: wish.key }, key.done);
    }
    case "find": {
      const opened = await hands.run(seen.hwnd, { do: "key", key: "find" });
      if (!opened.ok) return opened.message;
      await ctx.sleep(350);
      return run({ do: "type", text: wish.text, clear: true }, `Sayfada “${brief(wish.text)}” arıyorum`);
    }
    case "click": {
      const hit = findItem(wish.what, seen.items);
      if (!hit) return missing(wish.what, seen);
      if (!(await mayPress(hit.item, confirm))) return sir(NOT_DONE);
      const { item } = hit;
      const what = wish.how === "double" ? "öğesine çift tıkladım" : wish.how === "right" ? "öğesine sağ tıkladım" : (KIND_NAME[item.kind] ?? "alanına tıkladım");
      return run({ do: "click", how: wish.how, look: seen.look, n: item.n }, `${hit.same > 1 ? `${hit.same} tane var, ilk ` : ""}“${brief(item.name)}” ${what}`);
    }
    case "type": {
      const field = wish.where ? findField(wish.where, seen.items) : null;
      if (wish.where && !field) return sir("O alanı bu pencerede bulamadım");
      if (field?.password) return "Parola alanına yazmam; onu siz yazmalısınız.";
      const clear = !!field && searchField(field.name);
      const r = await hands.run(seen.hwnd, { do: "type", text: wish.text, ...(field && { look: seen.look, n: field.n }), clear });
      if (!r.ok) return r.message;
      if (!wish.enter) return sir("Yazdım");
      if (!(await mayEnter(field ?? (await hands.focused(seen.hwnd)), confirm))) return sir("Yazdım, göndermedim");
      return run({ do: "key", key: "enter" }, "Yazdım ve Enter'a bastım");
    }
  }
}

/** Ada uyan yoksa çıkmaz sokak yerine benzerleri söylenir. */
function missing(what: string, seen: Seen): string {
  const said = nameForms(what)[0]!;
  const near = seen.items
    .filter((i) => i.kind !== "document" && i.kind !== "text" && i.name && i.name.length < 40)
    .map((i) => ({ name: i.name, d: distance(shown(i.name).slice(0, said.length + 3), said) / Math.max(3, said.length) }))
    .filter((x) => x.d <= 0.5)
    .sort((a, b) => a.d - b.d);
  const names = [...new Set(near.map((x) => `“${x.name}”`))].slice(0, 3);
  return `“${brief(what.replace(/['’]\p{L}*$/u, ""))}” diye bir düğme göremiyorum.${names.length ? ` Şunlar var: ${names.join(", ")}.` : ""}`;
}

// ---- Hazır iş: YouTube'da ilk videoyu açmak ----

const LENGTH = /\b\d+ (?:saniye|dakika|saat|seconds?|minutes?|hours?|sekunden?|minuten?|stunden?)\b/;
/** Arama sonuçlarındaki ilk video; süresi adında yazar, reklamda yazmaz. */
export const firstVideo = (items: Item[]): Item | null =>
  items.filter((i) => i.kind === "link" && i.name.length > 15 && LENGTH.test(fold(i.name)) && !/\b(?:sponsor\w*|reklam|anzeige|gesponsert)\b/.test(fold(i.name))).sort((a, b) => a.y - b.y || a.x - b.x)[0] ?? null;

const PAGE_MS = 15_000;
/** Sonuç sayfası açılınca ilk videoya tıklar. Bulamazsa sonuçlar açık kalır. */
export async function playFirst(query: string, ctx: Pick<PilotContext, "hands" | "sleep">, now = Date.now): Promise<boolean> {
  const { hands } = ctx;
  const { turn } = hands;
  const words = fold(query).split(" ");
  for (const since = now(); now() - since < PAGE_MS; ) {
    await ctx.sleep(900);
    if (hands.turn !== turn) return false;
    const seen = await hands.look();
    if (typeof seen === "string" || !inBrowser(seen.path)) continue;
    const title = fold(seen.title);
    if (!/\byoutube\b/.test(title) || !words.some((x) => title.includes(x))) continue;
    const video = firstVideo(seen.items);
    if (video) return (await hands.run(seen.hwnd, { do: "click", how: "click", look: seen.look, n: video.n })).ok;
  }
  return false;
}

