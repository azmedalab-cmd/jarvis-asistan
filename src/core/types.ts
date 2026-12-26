import type { SporState } from "../spor/program";
import type { ModeColor } from "./mode-color";

export type Lang = "tr" | "de" | "en";
export type Effort = "low" | "medium" | "high";
export type SttEngine = "whisper-base" | "whisper-small" | "browser";
export type TtsEngine = "jarvis" | "system";

export const STEP_ACTIONS = [
  "open_app",
  "close_app",
  "open_url",
  "volume",
  "media",
  "power_plan",
  "wait",
  "say",
  "brightness",
  "screens",
  "screen_input",
  "audio_output",
  "mic",
  "obs",
  "mouse_light",
  "camera",
  "lock",
] as const;
export type StepAction = (typeof STEP_ACTIONS)[number];

/** Fiziksel cihaz adımları; anlamları `src/core/devices.ts` içinde. */
export const DEVICE_ACTIONS = ["brightness", "screens", "screen_input", "audio_output", "mic", "obs", "mouse_light", "camera"] as const satisfies readonly StepAction[];
export type DeviceStep = (typeof DEVICE_ACTIONS)[number];
/** Ekran seçilebilen adımlar */
export const SCREEN_ACTIONS: readonly StepAction[] = ["open_app", "open_url", "brightness", "screen_input"];

/** Bir komutun tek adımı. `value` her zaman metindir; anlamı `action`a göre değişir. */
export interface Step {
  action: StepAction;
  value: string;
  /** open_app ve open_url: hangi ekranda açılsın ("2"). brightness ve screen_input: hangi ekran. */
  screen?: string;
  /** open_app: tarayıcıysa gideceği site. */
  url?: string;
}

/** Kullanıcının tanımladığı sesli komut, ör. "oyun modu". */
export interface Routine {
  id: string;
  name: string;
  phrases: string[];
  steps: Step[];
  /** Mod açıkken ışığın rengi (`mode-color.ts`); seçilmediyse yoktur */
  color?: ModeColor;
}

export interface MemoryItem {
  id: string;
  text: string;
  at: string;
}

export interface Settings {
  assistantName: string;
  userName: string;
  /** Asistanın kullanıcıya nasıl hitap ettiği, ör. "efendim". */
  honorific: string;
  persona: string;
  /** Kullanıcının kendisi hakkında yazdıkları. */
  about: string;
  lang: Lang;
  effort: Effort;
  webSearch: boolean;
  wakeWord: boolean;
  /** Yalnızca sesi öğrenilen kişiye cevap ver (`src/voice/who.ts`). */
  onlyMe: boolean;
  /** Cevaptan sonra uyandırma adı gerekmeden dinlenen süre (saniye). */
  followUpSeconds: number;
  /** Cevaplar sesli okunsun mu; kapalıyken yalnızca yazılır. */
  speakReplies: boolean;
  sttEngine: SttEngine;
  ttsEngine: TtsEngine;
  /** "jarvis" motoru için Velmor'un kendi sesi (`src/voice/identity.ts`) ya da M1–M5 / F1–F5. */
  voice: string;
  /** "system" motoru için speechSynthesis ses adı. */
  systemVoice: string;
  speechRate: number;
  volume: number;
  jarvisEffect: boolean;
  /** Velmor'un sesi derin ve metalik olsun (`src/voice/effect.ts`) */
  ultronVoice: boolean;
  /** Düğme, pencere, mod ve uyarı sesleri */
  uiSounds: boolean;
  uiVolume: number;
  inputDevice: string;
  outputDevice: string;
  /** Boşsa takılı kamera, yoksa laptopunki. */
  cameraDevice: string;
  /** Kameraya yapılan el hareketleri imleci ve müziği yönetsin mi. */
  handControl: boolean;
  /** Kameradaki el imleci yönetirken ok yerine küçük daire görünsün mü (`electron/devices.ps1`, `Ring`). */
  handCursor: boolean;
  /** El hangi ekranın imlecini yönetsin ("2"); boşsa ana ekran. */
  handScreen: string;
  /** Kullanıcının değiştirdiği hareketler: hareket → iş (`src/camera/gestures.ts`). */
  gestures: Record<string, string>;
  /** Kişi masadan kalkınca: "" hiçbir şey, "screens" ekranlar kapansın, "lock" bilgisayar kilitlensin. */
  awayAction: "" | "screens" | "lock";
  /** Hangi programda ne kadar kalındığı sayılsın mı (baştan kapalı) */
  appTime: boolean;
  /** Kalktıktan kaç dakika sonra yapılsın */
  awayMinutes: number;
  /** Masaya dönünce selam verip son modu önersin mi (kamera açıkken). */
  greet: boolean;
  /** Masada uzun süre kambur oturunca uyarsın mı (kamera açıkken, `src/spor/durus.ts`). */
  postureWatch: boolean;
  /** Oyun ya da tam ekran uygulama açıkken kamera ve animasyonlar kısılsın mı. */
  lightMode: boolean;
  /** Oyun kapanınca süresini söylesin mi. */
  gameSummary: boolean;
  /** Velmor öndeki programda düğmelere basıp yazabilsin mi (`src/core/pilot.ts`). */
  pilot: boolean;
  /** Masaüstünde her zaman üstte duran küre (`src/orb.ts`) */
  orb: boolean;
  /** Başka program öndeyken konuşunca ekranın kenarları ışısın mı (`src/edge.ts`); "games": oyunda ve tam ekranda da */
  edgeLight: "off" | "on" | "games";
  /** Atölye, Spor ve Oyunlar'ın arkasında kamera görüntüsü dursun mu; kapalıyken el ve vücut çizgiyle gösterilir. */
  cameraPicture: boolean;
  /** Ekrandaki yüzü: "velmor" gözü (`src/velmor.ts`), "reactor" Jarvis'in reaktörü, öbürleri Ultron (`src/ultron.ts`) */
  look: "velmor" | "reactor" | "sphere" | "face";
  /** Ultron görünümünün rengi */
  ultronColor: UltronColor;
}
export type UltronColor = "red" | "orange" | "gold" | "green" | "blue" | "purple" | "silver";

/** Hava, güneş saatleri ve yerel haberler için seçilen yer. */
export interface Place {
  name: string;
  region: string;
  lat: number;
  lon: number;
}

/** Windows'un bildirdiği ekran; konum ve boyut ölçekli pikseldir. */
export interface Display {
  id: string;
  label: string;
  primary: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
}
/** Kayıtlı sıra: listedeki yeri ekranın numarasıdır. */
export interface SavedScreen {
  id: string;
  label: string;
  name: string;
}
export interface ScreenInfo extends Display {
  number: number;
  name: string;
  connected: boolean;
}

export interface LogEntry {
  who: "user" | "assistant" | "info" | "error";
  text: string;
  at: string;
  /** Ekrandan, panodan, takvimden ya da dosyalardan söylendi; içeriği Claude'a gönderilmez. */
  secret?: true;
}

export interface HeardFix {
  heard: string;
  meant: string;
  /** Kullanıcı onayladı ya da kendisi düzeltti: sorulmadan uygulanır */
  sure: boolean;
}

export interface Countdown {
  label: string;
  at: number;
  /** "… hatırlat" ile kuruldu (`reminders.ts`) */
  remind?: true;
  /** Yinelenen hatırlatmanın günleri (0 pazar); çalınca sıradaki güne kurulur. */
  every?: number[];
  /** Çalınca söz yerine sabah özeti söylenir. */
  run?: "briefing";
}

/** Bir oyunun kaydı (`src/oyun/`) */
export interface GameRecord {
  best: number;
  /** Oyuncuya göre ayarlanan zorluk (0-1) */
  level: number;
  plays: number;
}

export interface ActiveMode {
  names: string[];
  /** Başladığı an (ms) */
  at: number;
  before: PcState;
  /** Modun açtığı uygulamalar; `was`: mod başlamadan önce de açıktı */
  opened: { name: string; was: boolean }[];
  /** Modun kapattığı ve öncesinde açık olan uygulamalar */
  closed: string[];
  /** Mod başladıktan hemen sonra gelen, moda ait pencereler */
  windows: string[];
  /** Mod sesi ya da güç modunu değiştirdi mi; değiştirmediyse geri alınmaz */
  volume: boolean;
  power: boolean;
  /** Modun değiştirdiği cihazların önceki hâli */
  devices?: DeviceState;
}

/** Masadaki cihazların moddan önceki hâli; yalnızca modun değiştirdikleri */
export interface DeviceState {
  brightness?: { screen: string; level: number }[];
  /** Ses çıkışının Windows'taki adı */
  output?: string;
  /** Mikrofon kapalı mıydı */
  mic?: boolean;
  /** Farenin rengi; bilinmiyorsa "" */
  light?: string;
}

/** Bilgisayarın moddan önceki hâli */
export interface PcState {
  /** 0-100 */
  level: number;
  mute: boolean;
  plan: string;
  overlay: string;
  windows: { hwnd: string; title: string; process: string; description: string }[];
}

export interface Todo {
  id: number;
  text: string;
  /** Eklendiği an */
  at: number;
  /** Günün başı ya da `timed` ise tam saati (ms) */
  due?: number;
  timed?: true;
  /** Bittiği an */
  done?: number;
}

/** Kaydedilmiş pencere düzeni. Pencere başlıkları kayda girmez. */
export interface Layout {
  name: string;
  /** Yer, ekranın kullanılabilir alanının oranıdır (0-1); `screen`: ekranın numarası */
  windows: { app: string; process: string; screen: number; max: boolean; x: number; y: number; w: number; h: number }[];
}

export interface AppState {
  /** 1: uygulamanın adı Jarvis iken; 2: Velmor (`store.ts`, `renamed`) */
  version: 3;
  /** Son kaydın zamanı (ms). */
  savedAt: number;
  /** Mikrofon en son açık mı bırakıldı; açılışta aynı durumdan sürer. */
  listening: boolean;
  onboarded: boolean;
  /** Cihazlara göre hazırlanan modlar bir kez eklenir; kullanıcı silerse geri gelmez. */
  modesAdded: boolean;
  settings: Settings;
  routines: Routine[];
  memory: MemoryItem[];
  place: Place | null;
  /** Yanlış duyulan sözler için öğrenilen düzeltmeler */
  fixes: HeardFix[];
  /** Çalışan sayaçlar; Velmor kapanıp açılsa da sürer */
  timers: Countdown[];
  /** Kronometrenin başladığı an (ms); çalışmıyorsa 0 */
  stopwatch: number;
  /** Velmor'un fareye son verdiği renk; fareden okunamadığı için burada tutulur */
  light: string;
  /** Açık mod ve bitince geri dönülecek durum */
  active: ActiveMode | null;
  /** En son başlatılan modun kimliği */
  lastMode: string;
  screens: SavedScreen[];
  layouts: Layout[];
  todos: Todo[];
  /** Velmor'un bilgisayarda yaptıkları (son bir hafta) */
  deeds: { at: number; text: string }[];
  /** Gün (2026-12-09) → program → ms; yalnızca `appTime` açıkken sayılır */
  usage: Record<string, Record<string, number>>;
  /** Gecikenlerin en son söylendiği gün (günün başı, ms) */
  todoTold: number;
  /** Kullanıcının sesinin izi (`src/voice/who.ts`); yedek dosyasına yazılmaz. */
  voice: number[] | null;
  /** Oyun ekranındaki rekorlar; anahtarı oyunun kimliği */
  games: Record<string, GameRecord>;
  /** Spor programı ve yapılanların sayıları */
  spor: SporState;
  log: LogEntry[];
}

export interface InstalledApp {
  name: string;
  id: string;
}

/** `screen`: önce kullanıcının tarifi ("2", "sol"), Windows'a giderken ekranın kimliği. */
interface OnScreen {
  screen?: string;
  screenName?: string;
}

/** Site kendi penceresinde açılsın; mod bitince o pencere kapatılabilsin. */
interface OwnWindow {
  own?: boolean;
}

export type DeviceAction =
  | ({ type: "open_app"; name: string; url?: string } & OnScreen & OwnWindow)
  | { type: "close_app"; name: string }
  | ({ type: "move_app"; name: string } & OnScreen)
  | ({ type: "open_url"; url: string } & OnScreen & OwnWindow)
  | { type: "volume"; value: string }
  | { type: "media"; value: string }
  | { type: "power_plan"; value: string }
  /** Ses, güç modu ve açık pencereler; cevabın `message` alanı JSON'dur (`PcState`). */
  | { type: "snapshot" }
  /** Cihazların şu anki hâli; cevabın `message` alanı JSON'dur (`DeviceState`). */
  | { type: "device_state"; of: DeviceStep[] }
  | { type: "restore_power"; plan: string; overlay: string }
  | { type: "close_windows"; hwnds: string[] }
  | ({ type: DeviceStep; value: string } & OnScreen)
  | { type: "system"; value: "lock" | "sleep" | "shutdown" | "restart" | "cancel_shutdown" }
  | { type: "status" }
  /** OBS'in kayıtları koyduğu klasörü açar. */
  | { type: "recordings" };

/** Bilgisayarın o anki hâli; okunamayan değer yoktur, uydurulmaz. */
export interface PcInfo {
  /** İşlemci kullanımı (0-100) */
  cpu: number;
  /** Bayt */
  memory: { used: number; total: number };
  /** Takılı sabit diskler; `name`: "C:" */
  disks: { name: string; used: number; total: number }[];
  /** Santigrat; bu bilgisayar vermiyorsa `null` */
  temperature: number | null;
}

export interface ActionResult {
  ok: boolean;
  message: string;
}
