import { numberIn } from "./reckon";
import { fold } from "./text";
import type { Desk } from "./tools";

/**
 * Windows ayarları. Beşi doğrudan değişir (görünüm, Bluetooth, Wi-Fi, ekranın kapanması, uyku); önce sorulur, geri alınabilir.
 * Ötekilerin yalnızca sayfası açılır: Windows onları dışarıdan değiştirtmiyor ya da yanlışı pahalıya mal olur.
 */
export interface PcSettings {
  theme: "dark" | "light";
  /** Bu bilgisayarda yoksa ya da okunamıyorsa `null` */
  bluetooth: boolean | null;
  wifi: boolean | null;
  /** Dakika; 0: hiç. Şu an kullanılan güce göre (priz ya da pil) */
  screenOff: number | null;
  sleep: number | null;
  battery: boolean;
}
export type PcSetting = Exclude<keyof PcSettings, "battery">;
export type PcChange = { [K in PcSetting]: { name: K; value: NonNullable<PcSettings[K]> } }[PcSetting];
export interface SettingsHands {
  read(): Promise<PcSettings>;
  set(change: PcChange): Promise<boolean>;
  open(page: PageName): Promise<boolean>;
}

/** Açılabilen sayfalar: Windows adresi, cevapta geçen adı, söylenişi. Arayüzden yalnızca anahtar gelir. */
export const PAGES = {
  home: ["ms-settings:", "Windows ayarları", "windows|bilgisayar(?:in)?|sistem"],
  display: ["ms-settings:display", "Ekran ayarları", "ekran|cozunurluk|monitor"],
  sound: ["ms-settings:sound", "Ses ayarları", "windows ses|bilgisayar(?:in)? ses|sistem ses|hoparlor|ses cikis"],
  notifications: ["ms-settings:notifications", "Bildirim ayarları", "bildirim(?:ler)?|rahatsiz etme"],
  bluetooth: ["ms-settings:bluetooth", "Bluetooth ayarları", "bluetooth|blutut"],
  wifi: ["ms-settings:network-wifi", "Wi-Fi ayarları", "wi ?fi|vayfay|kablosuz(?: ag)?"],
  network: ["ms-settings:network", "Ağ ayarları", "internet|ag|ethernet"],
  vpn: ["ms-settings:network-vpn", "VPN ayarları", "vpn"],
  airplane: ["ms-settings:network-airplanemode", "Uçak modu", "ucak modu"],
  background: ["ms-settings:personalization-background", "Arka plan ayarları", "arka ?plan|duvar kagidi|masaustu resmi"],
  colors: ["ms-settings:personalization-colors", "Renk ayarları", "renk|tema|gorunum"],
  lock: ["ms-settings:lockscreen", "Kilit ekranı ayarları", "kilit ekrani"],
  taskbar: ["ms-settings:taskbar", "Görev çubuğu ayarları", "gorev cubugu"],
  night: ["ms-settings:nightlight", "Gece ışığı", "gece isigi"],
  power: ["ms-settings:powersleep", "Güç ve uyku ayarları", "guc|uyku|pil|batarya"],
  storage: ["ms-settings:storagesense", "Depolama ayarları", "depolama|disk"],
  apps: ["ms-settings:appsfeatures", "Yüklü uygulamalar", "yuklu uygulama(?:lar)?|uygulama(?:lar)?"],
  defaults: ["ms-settings:defaultapps", "Varsayılan uygulamalar", "varsayilan(?: uygulama(?:lar)?| tarayici)?"],
  mouse: ["ms-settings:mousetouchpad", "Fare ayarları", "fare|mouse"],
  touchpad: ["ms-settings:devices-touchpad", "Dokunmatik yüzey ayarları", "dokunmatik yuzey|touchpad"],
  keyboard: ["ms-settings:typing", "Klavye ayarları", "klavye|yazma"],
  printers: ["ms-settings:printers", "Yazıcılar", "yazici(?:lar)?"],
  update: ["ms-settings:windowsupdate", "Windows güncellemeleri", "guncelleme(?:ler)?|windows guncelleme(?:leri|si)?"],
  time: ["ms-settings:dateandtime", "Tarih ve saat ayarları", "tarih(?: ve saat)?|saat"],
  language: ["ms-settings:regionlanguage", "Dil ve bölge ayarları", "windows dil|bolge|klavye dili"],
  gamebar: ["ms-settings:gaming-gamebar", "Oyun çubuğu ayarları", "oyun cubugu"],
  access: ["ms-settings:easeofaccess", "Erişilebilirlik ayarları", "erisilebilirlik"],
  accounts: ["ms-settings:yourinfo", "Hesap ayarları", "hesap|kullanici"],
  signin: ["ms-settings:signinoptions", "Oturum açma seçenekleri", "oturum acma|parmak izi|yuz tanima|pin"],
  privacy: ["ms-settings:privacy", "Gizlilik ayarları", "gizlilik"],
  camera: ["ms-settings:privacy-webcam", "Kamera izinleri", "kamera izin(?:leri)?"],
  microphone: ["ms-settings:privacy-microphone", "Mikrofon izinleri", "mikrofon izin(?:leri)?"],
  clipboard: ["ms-settings:clipboard", "Pano ayarları", "pano"],
  about: ["ms-settings:about", "Bilgisayarın bilgileri", "bilgisayar(?:in)? (?:ozellik(?:leri)?|bilgi(?:leri)?)|sistem (?:ozellik(?:leri)?|bilgi(?:leri)?)"],
  security: ["windowsdefender:", "Windows Güvenliği", "windows guvenlik|windows guvenligi|guvenlik|virus(?: korumasi)?"],
} as const satisfies Record<string, readonly [uri: string, name: string, said: string]>;
export type PageName = keyof typeof PAGES;
const names = Object.keys(PAGES) as PageName[];

export type SettingsWish = { ask: "page"; page: PageName; why?: "night" | "notifications" | "airplane" } | { ask: "set"; change: PcChange } | { ask: "read"; name: PcSetting } | { ask: "undo" };

const ON = "ac(?:ar misin|abilir misin)?|etkinlestir|calistir|baslat";
const OFF = "kapat(?:ir misin|abilir misin)?|devre disi birak|durdur";
const GO = "(?:gec|al|don|gecir|dondur|yap|ayarla|ac|olsun|kullan)";
const DARK = "karanlik|koyu|siyah";
const LIGHT = "aydinlik|acik|beyaz";
const PC = "(?:windowsu?|windows'u|bilgisayari|bilgisayarimi|bilgisayarin|sistemi)";
const BLUE = "(?:bluetooth|blutut)(?:'?[iu]|'?y[iu]|umu)?";
const WIFI = "(?:wi ?fi|vayfay|kablosuz agi?|kablosuz interneti?)(?:'?y?[iu]|m[iu])?";

/** "10 dakika", "yarım saat", "1 saat" → dakika */
function minutes(t: string): number | null {
  if (/\byarim saat\b/.test(t)) return 30;
  const n = numberIn(t.replace(/^.*?(?=\b(?:\d|bir|iki|uc|dort|bes|alti|yedi|sekiz|dokuz|on|yirmi|otuz|kirk|elli|altmis|yarim)\b)/, ""));
  if (!n) return null;
  const m = /\bsaat\b/.test(t) ? n * 60 : /\b(?:dakika|dk)\b/.test(t) ? n : null;
  return m && m >= 1 && m <= 600 ? Math.round(m) : null;
}

/** Windows ayarıyla ilgili söz; değilse `null` */
export function settingsWish(text: string): SettingsWish | null {
  const t = fold(text).replace(/^(?:lutfen|hadi|simdi|bana) /, "").replace(/ (?:lutfen|hemen|artik)$/, "").replace(/\bwi fi\b/g, "wifi");
  const is = (re: string) => new RegExp(`^(?:${re})$`).test(t);

  if (is("(?:(?:son|windows|bilgisayar) )?ayar(?:i|lari|larini|imi) (?:geri al|eski haline (?:getir|dondur))")) return { ask: "undo" };

  const tone = new RegExp(`^(?:${PC} )?(${DARK}|${LIGHT}) (?:mod|tema|gorunum)\\w*(?: (${GO}|${ON}|${OFF}))?$|^${PC} (${DARK}|${LIGHT}) (?:yap|olsun)$`).exec(t);
  if (tone) {
    const dark = new RegExp(`^(?:${DARK})$`).test(tone[1] ?? tone[3]!);
    const off = new RegExp(`^(?:${OFF})$`).test(tone[2] ?? "");
    return { ask: "set", change: { name: "theme", value: dark !== off ? "dark" : "light" } };
  }
  for (const [name, re] of [["bluetooth", BLUE], ["wifi", `${WIFI}|(?:kablosuz )?interneti`]] as const) {
    if (is(`(?:${re}) (?:${ON})`)) return { ask: "set", change: { name, value: true } };
    if (is(`(?:${re}) (?:${OFF})`)) return { ask: "set", change: { name, value: false } };
    if (is(`(?:${re}) (?:acik mi|kapali mi|bagli mi|ne durumda)`) && !/^interneti/.test(t)) return { ask: "read", name };
  }

  const screen = "ekran(?:im|lar|larim)?(?:in)?|monitor(?:ler)?(?:in)?";
  const pc = "bilgisayar(?:im|in|imin)?|laptop(?:um)?|windows";
  for (const [name, who, does, noun] of [["screenOff", screen, "kapan|sonsun|sonme|karar", "kapanma|sonme|kararma"], ["sleep", pc, "uyu(?!t)|uykuya", "uyuma|uyku|uykuya gecme"]] as const) {
    if (is(`(?:${who}) (?:hic |asla |kendiliginden )*(?:kapanmasin|sonmesin|kararmasin|uyumasin|uykuya gecmesin)`) && new RegExp(`^(?:${who}) .*(?:${name === "sleep" ? "uyu|uyku" : "kapan|son|karar"})`).test(t)) return { ask: "set", change: { name, value: 0 } };
    if (is(`(?:${who}) (?:kac dakika(?:da| sonra)|ne zaman) (?:kapaniyor|sonuyor|karariyor|uyuyor|uykuya geciyor)`) && new RegExp(name === "sleep" ? "uyu|uyku" : "kapan|son").test(t)) return { ask: "read", name };
    const told = new RegExp(`^(?:${who}) .*(?:${does})\\w*(?: gecsin)?$`).test(t) && /(?:sin|sun)$/.test(t);
    const set = new RegExp(`^(?:${who}) (?:${noun}) suresini .*(?:yap|ayarla|olsun|cikar|dusur)$`).test(t);
    const value = told || set ? minutes(t) : null;
    if (value) return { ask: "set", change: { name, value } };
  }

  if (is(`gece isigini? (?:${ON}|${OFF})`)) return { ask: "page", page: "night", why: "night" };
  if (is(`(?:windows )?bildirimler(?:i|ini|imi) (?:${ON}|${OFF}|sustur|sessize al)|rahatsiz etme(?:yi| modunu)? (?:${ON}|${OFF})`)) return { ask: "page", page: "notifications", why: "notifications" };
  if (is(`ucak modu(?:nu|na)? (?:${ON}|${OFF}|gec)`)) return { ask: "page", page: "airplane", why: "airplane" };
  if (is("(?:windows )?guncelleme(?:leri|lerini|si|yi)? (?:var mi|denetle|kontrol et|bak)|windowsu guncelle|windows guncel mi")) return { ask: "page", page: "update" };
  if (is("(?:duvar kagidi(?:ni|mi)|arka ?plan(?:i|imi)|masaustu resmini) degistir")) return { ask: "page", page: "background" };
  const page = /^(?:windows(?:'?un|'?ta(?:ki)?)? )?(.+?) (?:ayar(?:i|lari|larini|larina)|sayfasini|seceneklerini)(?: (?:ac|goster|gir|git)\w*)$/.exec(t) ?? /^(windows|bilgisayar) ayarlarini ac$/.exec(t);
  if (page) {
    // "Ses ayarlarını aç" Velmor'un kendi ayarı da olabilir; Windows denmişse Windows'unki.
    const said = page[1]!;
    const full = /^windows/.test(t) ? `windows ${said}` : said;
    const hit = names.find((n) => new RegExp(`^(?:${PAGES[n][2]})$`).test(full)) ?? names.find((n) => new RegExp(`^(?:${PAGES[n][2]})$`).test(said));
    if (hit) return { ask: "page", page: hit };
  }
  return null;
}

// ---- Cevap ----

const TOLD: Record<PcSetting, string> = { theme: "Görünüm", bluetooth: "Bluetooth", wifi: "Wi-Fi", screenOff: "Ekranın kapanma süresi", sleep: "Uyku süresi" };
const span = (m: number) => (m === 0 ? "hiç" : m % 60 === 0 ? `${m / 60} saat` : `${m} dakika`);

function said(c: PcChange, battery: boolean): { is: string; ask: string; warn?: string; done: string } {
  const on = battery ? "pildeyken" : "prizdeyken";
  switch (c.name) {
    case "theme": {
      const tone = c.value === "dark" ? "koyu" : "açık";
      return { is: `Windows zaten ${tone} görünümde`, ask: `Windows ${tone} görünüme geçsin mi?`, done: `Windows artık ${tone} görünümde` };
    }
    case "bluetooth":
      return c.value
        ? { is: "Bluetooth zaten açık", ask: "Bluetooth açılsın mı?", done: "Bluetooth açık" }
        : { is: "Bluetooth zaten kapalı", ask: "Bluetooth kapatılsın mı?", warn: "Bluetooth ile bağlı kulaklık, klavye ve farenin bağlantısı kesilir.", done: "Bluetooth kapalı. “Bluetooth'u aç” derseniz sormadan açarım" };
    case "wifi":
      return c.value
        ? { is: "Wi-Fi zaten açık", ask: "Wi-Fi açılsın mı?", done: "Wi-Fi açık" }
        : { is: "Wi-Fi zaten kapalı", ask: "Wi-Fi kapatılsın mı?", warn: "Kablo takılı değilse internet kesilir.", done: "Wi-Fi kapalı. “Wi-Fi'yi aç” derseniz sormadan açarım" };
    case "screenOff":
      return c.value
        ? { is: `Ekran zaten ${span(c.value)} sonra kapanıyor`, ask: `Bilgisayar ${on} ekran ${span(c.value)} sonra kapansın mı?`, done: `Ekran ${on} ${span(c.value)} kullanılmayınca kapanacak` }
        : { is: "Ekran zaten kendiliğinden kapanmıyor", ask: `Bilgisayar ${on} ekran kendiliğinden hiç kapanmasın mı?`, done: `Ekran ${on} kendiliğinden kapanmayacak` };
    case "sleep":
      return c.value
        ? { is: `Bilgisayar zaten ${span(c.value)} sonra uyuyor`, ask: `Bilgisayar ${on} ${span(c.value)} sonra uykuya geçsin mi?`, done: `Bilgisayar ${on} ${span(c.value)} kullanılmayınca uyuyacak` }
        : { is: "Bilgisayar zaten kendiliğinden uyumuyor", ask: `Bilgisayar ${on} kendiliğinden hiç uyumasın mı?`, ...(battery && { warn: "Pil daha çabuk biter." }), done: `Bilgisayar ${on} kendiliğinden uyumayacak` };
  }
}

export interface SettingsContext {
  settings?: SettingsHands;
  desk?: Desk;
  confirm(question: string, lines?: string[]): Promise<boolean>;
}

const NO_API: Record<NonNullable<Extract<SettingsWish, { ask: "page" }>["why"]>, string> = {
  night: "Gece ışığını Windows dışarıdan değiştirtmiyor; sayfasını açtım",
  notifications: "Bildirimleri Windows dışarıdan değiştirtmiyor; sayfasını açtım",
  airplane: "Uçak modunu Windows dışarıdan değiştirtmiyor; sayfasını açtım",
};

export async function tellSettings(wish: SettingsWish, ctx: SettingsContext, sir: (s: string) => string, now = Date.now()): Promise<string> {
  const pc = ctx.settings;
  if (!pc) return "Windows ayarlarına yalnızca bilgisayardaki Velmor ulaşabilir.";
  const desk = (ctx.desk ??= {});
  if (wish.ask === "page") return sir((await pc.open(wish.page)) ? (wish.why ? NO_API[wish.why] : `${PAGES[wish.page][1]} açıldı`) : "Windows ayarları açılamadı");

  const read = await pc.read();
  if (wish.ask === "read") {
    const v = read[wish.name];
    if (v === null) return sir(wish.name === "bluetooth" || wish.name === "wifi" ? `Bu bilgisayarda ${TOLD[wish.name]} bulamadım` : "Windows bu süreyi vermedi");
    return sir(said({ name: wish.name, value: v } as PcChange, read.battery).is.replace(" zaten", ""));
  }
  const back = wish.ask === "undo" ? desk.settings : undefined;
  if (wish.ask === "undo" && !back) return sir("Geri alabileceğim bir ayar değişikliği yok");
  const change = wish.ask === "set" ? wish.change : back!;
  const before = read[change.name];
  if (before === null) return sir(change.name === "bluetooth" || change.name === "wifi" ? `Bu bilgisayarda ${TOLD[change.name]} bulamadım` : "Windows bu ayarı değiştirtmiyor");
  const say = said(change, read.battery);
  if (before === change.value) return sir(say.is);
  // Açmak zararsızdır. Bluetooth fare ve klavye kopmuşken soruya cevap da verilemez.
  const harmless = (change.name === "bluetooth" || change.name === "wifi") && change.value === true;
  if (!harmless && !(await ctx.confirm(say.ask, say.warn ? [say.warn] : []))) return sir("Tamam, değiştirmedim");
  if (!(await pc.set(change))) return sir("Windows buna izin vermedi");
  desk.settings = wish.ask === "undo" ? undefined : ({ name: change.name, value: before } as PcChange);
  desk.done = wish.ask === "undo" ? undefined : { kind: "settings", at: now };
  return sir(say.done);
}
