import type { DeviceStep, Routine, ScreenInfo, Step, StepAction } from "./types";
import { parseVolume } from "./actions";
import { takeScreen } from "./screens";
import { fold } from "./text";
import { t, translated } from "../i18n";

/** Masadaki cihazlar: ekranlar, ses çıkışı, mikrofon, OBS, fare ışığı ve kamera. */

export interface SoundOutput {
  id: string;
  name: string;
  current: boolean;
  connected: boolean;
}

/** Bilgisayara bağlı, Velmor'un yönetebildiği cihazlar */
export interface Setup {
  outputs: SoundOutput[];
  /** Işığı değişebilen fare var mı */
  light: boolean;
}

// ---- Değerler ----

export const COLORS: [string, string, [number, number, number], RegExp][] = translated([
  ["mavi", "Mavi", [0, 80, 255], /^(mavi\w*|blau|blue)$/],
  ["turkuaz", "Turkuaz", [0, 220, 255], /^(turkuaz\w*|camgobegi|turkis|cyan)$/],
  ["kirmizi", "Kırmızı", [255, 0, 0], /^(kirmizi\w*|rot|red)$/],
  ["yesil", "Yeşil", [0, 255, 40], /^(yesil\w*|grun|green)$/],
  ["mor", "Mor", [140, 0, 255], /^(mor\w{0,2}|lila|purple)$/],
  ["pembe", "Pembe", [255, 40, 140], /^(pembe\w*|rosa|pink)$/],
  ["turuncu", "Turuncu", [255, 90, 0], /^(turuncu\w*|orange)$/],
  ["sari", "Sarı", [255, 190, 0], /^(sari\w{0,3}|gelb|yellow)$/],
  ["beyaz", "Beyaz", [255, 255, 255], /^(beyaz\w*|weiss|white)$/],
  ["kapat", "Kapalı", [0, 0, 0], /^(kapa\w*|sondur\w*|aus|off)$/],
]);

export function parseColor(value: string): { name: string; rgb: [number, number, number] } | null {
  const hex = /^#?([0-9a-f]{6})$/i.exec(value.trim());
  if (hex) return { name: `#${hex[1]!.toLowerCase()}`, rgb: [0, 2, 4].map((i) => parseInt(hex[1]!.slice(i, i + 2), 16)) as [number, number, number] };
  const w = fold(value).split(" ");
  const hit = COLORS.find(([, , , re]) => w.some((x) => re.test(x.replace(/'.*$/, ""))));
  return hit ? { name: hit[1].toLocaleLowerCase("tr"), rgb: hit[2] } : null;
}

/** Ekranın giriş numaraları (VESA MCCS, 0x60) */
export const INPUTS: [string, string, number][] = [
  ["hdmi1", "HDMI 1", 17],
  ["hdmi2", "HDMI 2", 18],
  ["dp1", "DisplayPort 1", 15],
  ["dp2", "DisplayPort 2", 16],
  ["usbc", "USB-C", 27],
];

export function parseInput(value: string): { label: string; code: number } | null {
  const v = fold(value);
  const second = /\b(2|iki|ikinci|zwei|two)\b/.test(v) || /[a-z]2\b/.test(v);
  const id = /hdmi/.test(v) ? `hdmi${second ? 2 : 1}` : /^dp|display ?port/.test(v) ? `dp${second ? 2 : 1}` : /usb ?c|type ?c/.test(v) ? "usbc" : "";
  const hit = INPUTS.find(([x]) => x === id);
  return hit ? { label: hit[1], code: hit[2] } : null;
}

/** 0-100, +10 ya da -10 */
export function parseLevel(value: string): { kind: "set" | "change"; amount: number } | null {
  const v = parseVolume(value);
  return v && v.kind !== "mute" ? v : null;
}

/** Windows'un parantezli adından kısa ad: "Lautsprecher (JBL Charge 5)" → "JBL Charge 5" */
export function outputTitle(name: string): string {
  const inner = /\((.+)\)$/.exec(name)?.[1] ?? name;
  return /high definition audio|hdmi|display audio/i.test(inner) ? name.replace(/\s*\(.+\)$/, "").replace(/^\d+\s*-\s*/, "") : inner;
}

const isMonitor = (o: SoundOutput) => /high definition audio|hdmi|display audio/i.test(o.name) && !/realtek/i.test(o.name);
const isHeadset = (o: SoundOutput) => /kopfhorer|headphone|headset|kulaklik|earphone/.test(fold(o.name));
const isBuiltIn = (o: SoundOutput) => /realtek|conexant|cirrus|high definition audio device\)$/i.test(o.name) && !isMonitor(o);

/** "JBL", "kulaklık", "monitör", "laptop" → ses çıkışı; bağlı olan ve daha kısa adlı olan önce. */
export function findOutput(said: string, outputs: SoundOutput[]): SoundOutput | undefined {
  const key = fold(said).replace(/'.*$/, "");
  if (!key) return undefined;
  const list = [...outputs].sort((a, b) => Number(b.connected) - Number(a.connected) || a.name.length - b.name.length);
  const exact = list.find((o) => fold(o.name) === fold(said) || fold(outputTitle(o.name)) === key);
  if (exact) return exact;
  if (/^(monitor|ekran|bildschirm|televizyon|tv)/.test(key)) return list.find(isMonitor);
  if (/^(kulaklig|kulaklik|kopfhorer|headset|headphone)/.test(key)) return list.find((o) => isHeadset(o) && !isBuiltIn(o)) ?? list.find(isHeadset);
  if (/^(laptop|bilgisayar|dahili|hoparlor|lautsprecher|speaker)/.test(key)) return list.find((o) => isBuiltIn(o) && !isHeadset(o)) ?? (/^hoparlor|^lautsprecher|^speaker/.test(key) ? list.find((o) => !isMonitor(o) && !isHeadset(o)) : undefined);
  const w = key.split(" ").filter((x) => x.length > 1 || /\d/.test(x));
  const has = (o: SoundOutput, x: string) => fold(o.name).split(" ").some((n) => n === x || (x.length >= 3 && x.startsWith(n) && n.length >= 3 && x.length - n.length <= 4));
  return list.find((o) => w.every((x) => has(o, x))) ?? list.find((o) => w[0]!.length >= 2 && has(o, w[0]!));
}

// ---- Mod düzenleyicideki adları ----

export const DEVICE_LABEL: Record<DeviceStep | "lock", string> = translated({
  brightness: "Ekran parlaklığı",
  screens: "Ekranları kapat / aç",
  screen_input: "Monitör girişi",
  audio_output: "Ses çıkışı",
  mic: "Mikrofon (Windows)",
  obs: "Ekran kaydı (OBS)",
  mouse_light: "Fare ışığı",
  camera: "Kamera",
  lock: "Bilgisayarı kilitle",
});

export const DEVICE_CHOICES: Partial<Record<StepAction, [string, string][]>> = translated({
  screens: [["off", "Kapat (fareyi oynatınca açılır)"], ["on", "Aç¦cihaz"]],
  screen_input: INPUTS.map(([id, label]) => [id, label]),
  mic: [["mute", "Kapat¦cihaz"], ["unmute", "Aç¦cihaz"]],
  obs: [["start", "Kaydı başlat"], ["stop", "Kaydı durdur"]],
  mouse_light: [...COLORS.map(([id, label]): [string, string] => [id, label]), ["normal", "Farenin kendi rengi"]],
  camera: [["on", "Aç¦cihaz"], ["off", "Kapat¦cihaz"], ["hands_on", "El kontrolünü aç"], ["hands_off", "El kontrolünü kapat"], ["guard_on", "Nöbet tut"], ["guard_off", "Nöbeti bitir"]],
  lock: [["now", "Şimdi kilitle"]],
});

// ---- Söylenen cümle ----

const UP = /\b(artir\w*|arttir\w*|yukselt\w*|aydinlat\w*|ac|heller|brighter)$/;
const DOWN = /\b(azalt\w*|kis|dusur\w*|karart\w*|los\w*|dunkler|dimmer)$/;
const MAKE = "(?:yap|ayarla|al|getir|olsun|indir|cikar|gec|gecir|degistir|cevir)";
/** Sona eklenen kibar sözler ve soru ekleri */
const tidy = (text: string) =>
  fold(text)
    .replace(/^(?:lutfen|hadi|haydi|simdi|bana|bitte|please|once|sonra|ve) /, "")
    .replace(/ (?:lutfen|bitte|please|hemen|simdi)$/, "")
    .replace(/ (?:misin|misiniz)$/, "")
    .replace(/\b(yap|kapat|durdur|baslat|degistir|gecir|karart|aydinlat|artir|azalt|sustur|ac|al|ver|tara)(?:ar|ir|er|r)$/, "$1");

const PERCENT: Record<string, number> = { on: 10, yirmi: 20, otuz: 30, kirk: 40, elli: 50, altmis: 60, yetmis: 70, seksen: 80, doksan: 90, yuz: 100, sifir: 0, yari: 50, yariya: 50, yarisina: 50 };

function percent(t: string): number | undefined {
  for (const w of t.split(" ")) {
    const digits = /^(\d{1,3})(?:'.*)?$/.exec(w);
    const n = digits ? Number(digits[1]) : PERCENT[w.replace(/'.*$/, "")];
    if (n !== undefined && n <= 100) return n;
  }
  return undefined;
}

function brightness(text: string, screens: ScreenInfo[]): Step | null {
  const whole = tidy(text);
  if (!/\bparlakli\w*|\bhelligkeit\b|\bbrightness\b|\b(ekran|monitor)\w*(?:'\w+)? (?:biraz |daha |cok |iyice )*(?:karart|aydinlat|kis)\w*$/.test(whole)) return null;
  const on = takeScreen(text, screens);
  // Olmayan bir ekran söylendiyse sessizce hepsini değiştirme; genel akış "bulamadım" desin.
  if (on && !on.screen) return null;
  const t = on ? tidy(on.rest) : whole;
  const screen = on ? { screen: String(on.screen!.number) } : {};
  const step = (value: string): Step => ({ action: "brightness", value, ...screen });
  if (/\b(sonuna kadar|en yuksek|en fazla|tam|maksimum|maximum|full)\b/.test(t)) return step("100");
  if (/\b(en dusuk|en az|en kisik|minimum)\b/.test(t)) return step("0");
  const n = percent(t);
  const down = DOWN.test(t);
  const up = UP.test(t);
  if (n !== undefined) return step(/\b(kadar|daha)\b/.test(t) && (up || down) ? `${down ? "-" : "+"}${n}` : /'(?:e|a|ye|ya)\b|\byap\b|\bolsun\b|\bayarla\b/.test(t) || (!up && !down) ? String(n) : `${down ? "-" : "+"}${n}`);
  return down ? step("-20") : up ? step("+20") : null;
}

const NOT_A_PLACE = /^(biraz|daha|cok|az|en|yuzde|kis|ac|kapat|sessiz\w*|yari\w*|tam|sonuna|normal\w*|geri|bana|ses\w*)\b/;

function audio(t: string): Step | null {
  const m =
    /^(?:(?:bilgisayarin )?ses(?:i|leri)?|muzigi|sarkiyi) (.+?) (?:ver|al|gecir|aktar|gonder|yonlendir|cal|gelsin|ciksin)$/.exec(t) ??
    /^(?:ses cikisini|cikis cihazini|ses cihazini|ses cikisi) (.+?) (?:yap|al|gecir|degistir|olsun|sec|ayarla)$/.exec(t) ??
    /^(?:den ton|ton|sound) (?:auf|uber|to) (.+?)(?: (?:schalten|ausgeben|umschalten))?$/.exec(t);
  // "Sesi 30'a al" ses düzeyidir.
  if (!m || /^\d|^yuz\b/.test(m[1]!) || NOT_A_PLACE.test(m[1]!) || PERCENT[m[1]!.replace(/'.*$/, "")] !== undefined) return null;
  const said = m[1]!.replace(/'.*$/, "").replace(/ (?:uzerinden|tarafina|hoparlorune|hoparlorunden|kulakligina)$/, "").trim();
  // Kesme işareti konmamış ek: "jbl den", "monitore", "kulakliga"
  const name = said.replace(/ (?:den|dan|ten|tan|e|a|ye|ya)$/, "").replace(/^(monitor|hoparlor|laptop|bilgisayar)(?:e|a|u|den|dan|tan)$/, "$1").replace(/^kulakli(?:ga|gi|gima|ktan|gimdan)$/, "kulaklik");
  return name ? { action: "audio_output", value: name } : null;
}

/** Cihaz komutunu mod adımına çevirir; cihazla ilgisi yoksa `null`. */
export function parseDevice(text: string, screens: ScreenInfo[] = []): Step | null {
  // Birden çok istek ya da mod tarifi: her parçası ayrıca okunur.
  if (/[,;]\s|\sve\s/i.test(text.trim())) return null;
  const t = tidy(text);
  const step = (action: StepAction, value: string): Step => ({ action, value });

  const light = brightness(text, screens);
  if (light) return light;
  if (/^(?:butun |tum |iki )?(?:ekranlari|ekrani|monitorleri|monitoru|ekranlarin hepsini)(?: da)? (?:kapat|sondur)$|^(?:bildschirme? aus|turn off the (?:screens?|monitors?))$/.test(t)) return step("screens", "off");
  if (/^(?:butun |tum )?(?:ekranlari|monitorleri|ekrani|monitoru) (?:ac|uyandir)$/.test(t)) return step("screens", "on");

  if (/\b(hdmi|display ?port|dp ?[12]|usb ?c|type ?c)/.test(t) && (/\b(giris\w*|kaynag\w*|monitor\w*|ekran\w*|eingang|input)\b/.test(t) || new RegExp(`^(?:hdmi|display ?port|dp).*\\b${MAKE}$`).test(t))) {
    // "HDMI 2'ye" içindeki sayı ekran numarası sanılmasın.
    const on = takeScreen(text.replace(/\b(hdmi|display ?port|dp) ?[12](?:['’]\p{L}+)?/giu, "$1"), screens);
    const input = parseInput(t.replace(/\b\d\.? (?=ekran|monitor)/g, ""));
    if (input) return { ...step("screen_input", INPUTS.find(([, , code]) => code === input.code)![0]), ...(on?.screen && { screen: String(on.screen.number) }) };
  }

  const sound = audio(t);
  if (sound) return sound;

  if (/^(?:mikrofon\w*|mic|mikrofon)(?: beni)? (?:kapat|sustur|sessize al|kis|aus|mute|off)$|^mute (?:the )?mic\w*$/.test(t)) return step("mic", "mute");
  if (/^(?:mikrofon\w*|mic)(?: geri)? (?:ac|sesini ac|an|unmute|on)$|^unmute (?:the )?mic\w*$/.test(t)) return step("mic", "unmute");

  if (/^(?:obs )?(?:ekran |video )?(?:kaydi|kaydini|kayda|kayit|aufnahme|recording) (?:almaya )?(?:baslat|basla|al|ac|starten)$|^(?:ekrani|oyunu) kaydet(?:meye basla)?$|^start recording$/.test(t)) return step("obs", "start");
  if (/^(?:obs )?(?:ekran |video )?(?:kaydi|kaydini|kayit|aufnahme|recording) (?:durdur|bitir|kapat|kes|sonlandir|stoppen)$|^stop recording$/.test(t)) return step("obs", "stop");

  if (/^(?:fare\w*|mouse\w*|maus\w*)(?:'\w+)? /.test(t) && /\b(isi[gk]\w*|reng\w*|renk\w*|led\w*|farbe|light|colou?r)\b/.test(t)) {
    if (/\b(normal\w*|eski\w*|kendi\w*|varsayilan\w*|geri al|zuruck|default|reset)\b/.test(t)) return step("mouse_light", "normal");
    const color = parseColor(t.replace(/^\S+ /, ""));
    if (color) return step("mouse_light", COLORS.find(([, , rgb]) => rgb === color.rgb)![0]);
  }

  return camera(t);
}

const CAMERA: [RegExp, string][] = [
  [/^(?:web ?)?kamera(?:yi|mi)? (?:ac|baslat|etkinlestir|aktiflestir|calistir)$|^(?:kamera an|camera on|turn on the camera)$/, "on"],
  [/^(?:web ?)?kamera(?:yi|mi)? (?:kapat|durdur|devre disi birak)$|^(?:kamera aus|camera off|turn off the camera)$/, "off"],
  [/^(?:el|hareket|jest)(?:le)? (?:kontrolunu|kontrol|hareketlerini|algilamayi|modunu) (?:ac|baslat|etkinlestir)$|^el hareketlerimi izle$/, "hands_on"],
  [/^(?:el|hareket|jest)(?:le)? (?:kontrolunu|kontrol|hareketlerini|algilamayi|modunu) (?:kapat|durdur)$|^el hareketlerimi izleme$/, "hands_off"],
  [/^(?:nobet tut|nobete basla|nobeti baslat|(?:odaya|odama) (?:goz kulak ol|bak|dikkat et)|(?:odayi|odami) (?:izle|koru|gozetle))$/, "guard_on"],
  [/^(?:nobeti (?:bitir|birak|durdur|kapat)|(?:odayi|odami) izlemeyi birak)$/, "guard_off"],
  [/^(?:(?:odayi|odami|mobilyalari|esyalari|mobilyalarimi|esyalarimi|etrafi)(?: \S+)? (?:tara|incele)|(?:odada|odamda|etrafta|kamerada)(?: hangi)? (?:ne|neler|esyalar|mobilyalar)(?: \S+)? (?:var|goruyorsun|gorunuyor)|(?:ne|neler) goruyorsun)$/, "scan"],
  [/^(?:beni|kendimi|yuzumu) (?:bana )?goster$|^kendimi gormek istiyorum$|^ayna(?:yi)? (?:ac|goster)$|^(?:zeig mich|show me myself|open the mirror)$/, "show"],
  [/^(?:beni|kendimi|yuzumu) (?:gizle|gosterme)$|^ayna(?:yi)? (?:kapat|gizle)$|^(?:close the mirror|spiegel aus)$/, "hide"],
  [/^(?:nasil gorunuyorum|yuzum nasil(?: gorunuyor)?|(?:mimigim|yuz ifadem|suratim) nasil|(?:yuzume|mimigime|suratima) bak|gulumsuyor muyum)$/, "face"],
  [/^(?:(?:hangi|ne|tum|butun) )?(?:el )(?:hareket|isaret)(?:leri|lerini|lerin|ler)? (?:neler|nelerdir|ne|var|say|anlat|goster|listele)$|^(?:hangi|ne tur|tum) el (?:hareket|isaret)(?:leri|lerini|ler|i)? (?:var|taniyorsun|biliyorsun|anliyorsun|yapabilirim)$/, "moves"],
  [/^(?:beni gor(?:uyor|ebiliyor) musun|(?:(?:odada|kamerada) )?kimse var mi|(?:odada|kamerada) (?:kim var|(?:biri|birisi|hareket) var mi))$/, "who"],
];

function camera(t: string): Step | null {
  const hit = CAMERA.find(([re]) => re.test(t));
  return hit ? { action: "camera", value: hit[1] } : null;
}

// ---- Hazır modlar ----

/** İki modun yazıları; `store.ts` dil değişince bunları da çevirir. */
export const DEVICE_MODES = ["Sistemleri uyandır", "sistemler uyansın", "geri geldim", "Tüm sistemler çevrimiçi, efendim.", "Ben çıkıyorum", "ben gidiyorum", "ben kaçtım", "Görüşmek üzere, efendim."];

/** Bir kez eklenen iki mod; kullanıcı düzenleyebilir ya da silebilir. Adımlar bilgisayardaki cihazlara göredir. */
export function setupModes(setup: Setup, id: () => string): Routine[] {
  // Ses yalnızca kayıtlı bir Bluetooth hoparlöre alınır; hangisi olduğu adından anlaşılır.
  const speaker = setup.outputs.find((o) => /\b(jbl|bose|marshall|soundlink|soundcore|megaboom|sonos|harman)\b/i.test(o.name));
  const light = (value: string): Step[] => (setup.light ? [{ action: "mouse_light", value }] : []);
  return [
    {
      id: id(),
      name: t("Sistemleri uyandır"),
      phrases: [t("sistemler uyansın"), t("geri geldim")],
      steps: [
        { action: "screens", value: "on" },
        { action: "brightness", value: "100" },
        ...light("mavi"),
        ...(speaker ? [{ action: "audio_output", value: outputTitle(speaker.name) } as Step] : []),
        { action: "say", value: t("Tüm sistemler çevrimiçi, efendim.") },
      ],
    },
    {
      id: id(),
      name: t("Ben çıkıyorum"),
      phrases: [t("ben gidiyorum"), t("ben kaçtım")],
      steps: [
        { action: "say", value: t("Görüşmek üzere, efendim.") },
        { action: "media", value: "stop" },
        ...light("kapat"),
        { action: "wait", value: "3" },
        { action: "lock", value: "now" },
        { action: "wait", value: "2" },
        { action: "screens", value: "off" },
      ],
    },
  ];
}
