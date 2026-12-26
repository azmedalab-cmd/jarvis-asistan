import { t } from "../i18n";
import { mark } from "../i18n/mark";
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
  home: ["ms-settings:", mark("Windows ayarları"), "windows|bilgisayar(?:in)?|sistem"],
  display: ["ms-settings:display", mark("Ekran ayarları"), "ekran|cozunurluk|monitor"],
  sound: ["ms-settings:sound", mark("Ses ayarları"), "windows ses|bilgisayar(?:in)? ses|sistem ses|hoparlor|ses cikis"],
  notifications: ["ms-settings:notifications", mark("Bildirim ayarları"), "bildirim(?:ler)?|rahatsiz etme"],
  bluetooth: ["ms-settings:bluetooth", mark("Bluetooth ayarları"), "bluetooth|blutut"],
  wifi: ["ms-settings:network-wifi", mark("Wi-Fi ayarları"), "wi ?fi|vayfay|kablosuz(?: ag)?"],
  network: ["ms-settings:network", mark("Ağ ayarları"), "internet|ag|ethernet"],
  vpn: ["ms-settings:network-vpn", mark("VPN ayarları"), "vpn"],
  airplane: ["ms-settings:network-airplanemode", mark("Uçak modu"), "ucak modu"],
  background: ["ms-settings:personalization-background", mark("Arka plan ayarları"), "arka ?plan|duvar kagidi|masaustu resmi"],
  colors: ["ms-settings:personalization-colors", mark("Renk ayarları"), "renk|tema|gorunum"],
  lock: ["ms-settings:lockscreen", mark("Kilit ekranı ayarları"), "kilit ekrani"],
  taskbar: ["ms-settings:taskbar", mark("Görev çubuğu ayarları"), "gorev cubugu"],
  night: ["ms-settings:nightlight", mark("Gece ışığı"), "gece isigi"],
  power: ["ms-settings:powersleep", mark("Güç ve uyku ayarları"), "guc|uyku|pil|batarya"],
  storage: ["ms-settings:storagesense", mark("Depolama ayarları"), "depolama|disk"],
  apps: ["ms-settings:appsfeatures", mark("Yüklü uygulamalar"), "yuklu uygulama(?:lar)?|uygulama(?:lar)?"],
  defaults: ["ms-settings:defaultapps", mark("Varsayılan uygulamalar"), "varsayilan(?: uygulama(?:lar)?| tarayici)?"],
  mouse: ["ms-settings:mousetouchpad", mark("Fare ayarları"), "fare|mouse"],
  touchpad: ["ms-settings:devices-touchpad", mark("Dokunmatik yüzey ayarları"), "dokunmatik yuzey|touchpad"],
  keyboard: ["ms-settings:typing", mark("Klavye ayarları"), "klavye|yazma"],
  printers: ["ms-settings:printers", mark("Yazıcılar"), "yazici(?:lar)?"],
  update: ["ms-settings:windowsupdate", mark("Windows güncellemeleri"), "guncelleme(?:ler)?|windows guncelleme(?:leri|si)?"],
  time: ["ms-settings:dateandtime", mark("Tarih ve saat ayarları"), "tarih(?: ve saat)?|saat"],
  language: ["ms-settings:regionlanguage", mark("Dil ve bölge ayarları"), "windows dil|bolge|klavye dili"],
  gamebar: ["ms-settings:gaming-gamebar", mark("Oyun çubuğu ayarları"), "oyun cubugu"],
  access: ["ms-settings:easeofaccess", mark("Erişilebilirlik ayarları"), "erisilebilirlik"],
  accounts: ["ms-settings:yourinfo", mark("Hesap ayarları"), "hesap|kullanici"],
  signin: ["ms-settings:signinoptions", mark("Oturum açma seçenekleri"), "oturum acma|parmak izi|yuz tanima|pin"],
  privacy: ["ms-settings:privacy", mark("Gizlilik ayarları"), "gizlilik"],
  camera: ["ms-settings:privacy-webcam", mark("Kamera izinleri"), "kamera izin(?:leri)?"],
  microphone: ["ms-settings:privacy-microphone", mark("Mikrofon izinleri"), "mikrofon izin(?:leri)?"],
  clipboard: ["ms-settings:clipboard", mark("Pano ayarları"), "pano"],
  about: ["ms-settings:about", mark("Bilgisayarın bilgileri"), "bilgisayar(?:in)? (?:ozellik(?:leri)?|bilgi(?:leri)?)|sistem (?:ozellik(?:leri)?|bilgi(?:leri)?)"],
  security: ["windowsdefender:", mark("Windows Güvenliği"), "windows guvenlik|windows guvenligi|guvenlik|virus(?: korumasi)?"],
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

const span = (m: number) => (m % 60 === 0 ? t`${m / 60} saat` : t`${m} dakika`);
const missing = (name: PcSetting, other: string) => (name === "bluetooth" || name === "wifi" ? t`Bu bilgisayarda ${name === "wifi" ? t("Wi-Fi") : "Bluetooth"} bulamadım` : other);

/** `now`: şu anki durum, `is`: istenen zaten öyleyse, `ask`: soru, `done`: değişince */
function said(c: PcChange, battery: boolean): { now: string; is: string; ask: string; warn?: string; done: string } {
  const on = battery ? t("pildeyken") : t("prizdeyken");
  switch (c.name) {
    case "theme":
      return c.value === "dark"
        ? { now: t("Windows koyu görünümde"), is: t("Windows zaten koyu görünümde"), ask: t("Windows koyu görünüme geçsin mi?"), done: t("Windows artık koyu görünümde") }
        : { now: t("Windows açık görünümde"), is: t("Windows zaten açık görünümde"), ask: t("Windows açık görünüme geçsin mi?"), done: t("Windows artık açık görünümde") };
    case "bluetooth":
      return c.value
        ? { now: t("Bluetooth açık"), is: t("Bluetooth zaten açık"), ask: t("Bluetooth açılsın mı?"), done: t("Bluetooth açık") }
        : { now: t("Bluetooth kapalı"), is: t("Bluetooth zaten kapalı"), ask: t("Bluetooth kapatılsın mı?"), warn: t("Bluetooth ile bağlı kulaklık, klavye ve farenin bağlantısı kesilir."), done: t("Bluetooth kapalı. “Bluetooth'u aç” derseniz sormadan açarım") };
    case "wifi":
      return c.value
        ? { now: t("Wi-Fi açık"), is: t("Wi-Fi zaten açık"), ask: t("Wi-Fi açılsın mı?"), done: t("Wi-Fi açık") }
        : { now: t("Wi-Fi kapalı"), is: t("Wi-Fi zaten kapalı"), ask: t("Wi-Fi kapatılsın mı?"), warn: t("Kablo takılı değilse internet kesilir."), done: t("Wi-Fi kapalı. “Wi-Fi'yi aç” derseniz sormadan açarım") };
    case "screenOff": {
      const after = span(c.value);
      return c.value
        ? { now: t`Ekran ${after} sonra kapanıyor`, is: t`Ekran zaten ${after} sonra kapanıyor`, ask: t`Bilgisayar ${on} ekran ${after} sonra kapansın mı?`, done: t`Ekran ${on} ${after} kullanılmayınca kapanacak` }
        : { now: t("Ekran kendiliğinden kapanmıyor"), is: t("Ekran zaten kendiliğinden kapanmıyor"), ask: t`Bilgisayar ${on} ekran kendiliğinden hiç kapanmasın mı?`, done: t`Ekran ${on} kendiliğinden kapanmayacak` };
    }
    case "sleep": {
      const after = span(c.value);
      return c.value
        ? { now: t`Bilgisayar ${after} sonra uyuyor`, is: t`Bilgisayar zaten ${after} sonra uyuyor`, ask: t`Bilgisayar ${on} ${after} sonra uykuya geçsin mi?`, done: t`Bilgisayar ${on} ${after} kullanılmayınca uyuyacak` }
        : { now: t("Bilgisayar kendiliğinden uyumuyor"), is: t("Bilgisayar zaten kendiliğinden uyumuyor"), ask: t`Bilgisayar ${on} kendiliğinden hiç uyumasın mı?`, ...(battery && { warn: t("Pil daha çabuk biter.") }), done: t`Bilgisayar ${on} kendiliğinden uyumayacak` };
    }
  }
}

export interface SettingsContext {
  settings?: SettingsHands;
  desk?: Desk;
  confirm(question: string, lines?: string[]): Promise<boolean>;
}

const NO_API: Record<NonNullable<Extract<SettingsWish, { ask: "page" }>["why"]>, string> = {
  night: mark("Gece ışığını Windows dışarıdan değiştirtmiyor; sayfasını açtım"),
  notifications: mark("Bildirimleri Windows dışarıdan değiştirtmiyor; sayfasını açtım"),
  airplane: mark("Uçak modunu Windows dışarıdan değiştirtmiyor; sayfasını açtım"),
};

export async function tellSettings(wish: SettingsWish, ctx: SettingsContext, sir: (s: string) => string, now = Date.now()): Promise<string> {
  const pc = ctx.settings;
  if (!pc) return t("Windows ayarlarına yalnızca bilgisayardaki Velmor ulaşabilir.");
  const desk = (ctx.desk ??= {});
  if (wish.ask === "page") return sir((await pc.open(wish.page)) ? (wish.why ? t(NO_API[wish.why]) : t`${t(PAGES[wish.page][1])} açıldı`) : t("Windows ayarları açılamadı"));

  const read = await pc.read();
  if (wish.ask === "read") {
    const v = read[wish.name];
    if (v === null) return sir(missing(wish.name, t("Windows bu süreyi vermedi")));
    return sir(said({ name: wish.name, value: v } as PcChange, read.battery).now);
  }
  const back = wish.ask === "undo" ? desk.settings : undefined;
  if (wish.ask === "undo" && !back) return sir(t("Geri alabileceğim bir ayar değişikliği yok"));
  const change = wish.ask === "set" ? wish.change : back!;
  const before = read[change.name];
  if (before === null) return sir(missing(change.name, t("Windows bu ayarı değiştirtmiyor")));
  const say = said(change, read.battery);
  if (before === change.value) return sir(say.is);
  // Açmak zararsızdır. Bluetooth fare ve klavye kopmuşken soruya cevap da verilemez.
  const harmless = (change.name === "bluetooth" || change.name === "wifi") && change.value === true;
  if (!harmless && !(await ctx.confirm(say.ask, say.warn ? [say.warn] : []))) return sir(t("Tamam, değiştirmedim"));
  if (!(await pc.set(change))) return sir(t("Windows buna izin vermedi"));
  desk.settings = wish.ask === "undo" ? undefined : ({ name: change.name, value: before } as PcChange);
  desk.done = wish.ask === "undo" ? undefined : { kind: "settings", at: now };
  if (wish.ask === "undo") desk.undone = now;
  return sir(say.done);
}
