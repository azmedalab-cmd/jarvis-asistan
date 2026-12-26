import { maskKeys } from "./key-help";
import type { ActiveMode, AppState, Countdown, DeviceState, GameRecord, Lang, Layout, LogEntry, Place, Routine, SavedScreen, Settings, Todo } from "./types";
import { cleanGestures } from "../camera/gestures";
import { cleanVoice } from "../voice/who";
import { OWN_VOICES, PRESETS } from "../voice/identity";
import { cleanSpor, defaultSpor, type SporState } from "../spor/program";
import { DEVICE_MODES } from "./devices";
import { DEED_DAYS, dayKey } from "./diary";
import { cleanColor } from "./mode-color";
import { STEP_ACTIONS } from "./types";
import { fold } from "./text";
import { t, tIn } from "../i18n";

/**
 * Her dilin Velmor üslubu. Filmdeki oyuncuların sesi kopyalanmaz; hitap, tempo ve
 * ses tonu o dildeki dublajın havasını (sakin, kibar, hafif alaycı) verecek şekilde ayarlanır.
 */
export const LANG_PROFILES: Record<
  Lang,
  { label: string; locale: string; whisper: string; honorific: string; voice: string; rate: number; ready: string; style: string }
> = {
  tr: {
    label: "Türkçe",
    locale: "tr-TR",
    whisper: "turkish",
    honorific: "efendim",
    voice: "gece",
    rate: 1,
    ready: "Buyurun",
    style:
      "Akıcı, doğal İstanbul Türkçesi kullan; her zaman 'siz' diye hitap et. Çeviri kokan kalıplardan kaçın. Türkçe dublajdaki gibi ağırbaşlı, hizmete hazır ve ince bir mizahla konuş.",
  },
  de: {
    label: "Deutsch",
    locale: "de-DE",
    whisper: "german",
    honorific: "Sir",
    voice: "gece",
    rate: 1,
    ready: "Zu Diensten",
    style:
      "Sprich gepflegtes, natürliches Hochdeutsch und sieze den Nutzer immer. Klinge wie in der deutschen Synchronfassung: ruhig, höflich, trocken-ironisch.",
  },
  en: {
    label: "English",
    locale: "en-GB",
    whisper: "english",
    honorific: "sir",
    voice: "gece",
    rate: 1,
    ready: "At your service",
    style: "Speak polished British English: calm, courteous, with dry understated wit.",
  },
};

export const DEFAULT_SETTINGS: Settings = {
  assistantName: "Velmor",
  userName: "",
  honorific: LANG_PROFILES.tr.honorific,
  persona: "",
  about: "",
  lang: "tr",
  effort: "low",
  webSearch: true,
  wakeWord: true,
  onlyMe: false,
  followUpSeconds: 8,
  speakReplies: true,
  sttEngine: "whisper-base",
  ttsEngine: "jarvis",
  voice: LANG_PROFILES.tr.voice,
  systemVoice: "",
  speechRate: 1,
  volume: 0.9,
  jarvisEffect: true,
  ultronVoice: false,
  uiSounds: true,
  uiVolume: 0.6,
  inputDevice: "",
  outputDevice: "",
  cameraDevice: "",
  handControl: true,
  handCursor: true,
  handScreen: "",
  gestures: {},
  awayAction: "",
  appTime: false,
  awayMinutes: 1,
  greet: false,
  postureWatch: false,
  lightMode: true,
  gameSummary: true,
  pilot: true,
  orb: true,
  edgeLight: "on",
  cameraPicture: false,
  look: "velmor",
  ultronColor: "red",
};

export function newId(): string {
  return Math.random().toString(36).slice(2, 10);
}

/** Hazır modların yazıları. Kullanıcının dokunmadığı her yazı, dil değişince o dildekiyle değişir. */
const STARTERS = [
  "Müzik modu", "müziği aç", "Müzik hazır, efendim.", "Oyun modu", "oyun zamanı", "Oyun modu etkinleştiriliyor. İyi oyunlar, efendim.",
  "Çalışma modu", "çalışma zamanı", "Çalışma modu hazır, efendim.", ...DEVICE_MODES,
];
function relabel(routines: Routine[], from: Lang, to: Lang): Routine[] {
  const now = (text: string) => {
    const key = STARTERS.find((k) => tIn(from, k) === text);
    return key ? tIn(to, key) : text;
  };
  return routines.map((r) => ({ ...r, name: now(r.name), phrases: r.phrases.map(now), steps: r.steps.map((s) => (s.action === "say" ? { ...s, value: now(s.value) } : s)) }));
}

export function defaultRoutines(kind: "desktop" | "web"): Routine[] {
  if (kind === "web") {
    return [
      {
        id: newId(),
        name: "Müzik modu",
        phrases: ["müziği aç"],
        steps: [
          { action: "say", value: "Müzik hazır, efendim." },
          { action: "open_url", value: "https://open.spotify.com" },
        ],
      },
    ];
  }
  return [
    {
      id: newId(),
      name: "Oyun modu",
      phrases: ["oyun zamanı"],
      steps: [
        { action: "say", value: "Oyun modu etkinleştiriliyor. İyi oyunlar, efendim." },
        { action: "power_plan", value: "yüksek performans" },
        { action: "volume", value: "60" },
        { action: "open_app", value: "Discord" },
        { action: "open_app", value: "Steam" },
      ],
    },
    {
      id: newId(),
      name: "Çalışma modu",
      phrases: ["çalışma zamanı"],
      steps: [
        { action: "say", value: "Çalışma modu hazır, efendim." },
        { action: "power_plan", value: "dengeli" },
        { action: "volume", value: "25" },
        { action: "open_app", value: "Visual Studio Code" },
      ],
    },
  ];
}

export function initialState(kind: "desktop" | "web"): AppState {
  return {
    version: 3,
    savedAt: 0,
    listening: false,
    onboarded: false,
    modesAdded: false,
    settings:
      kind === "web"
        ? { ...DEFAULT_SETTINGS, sttEngine: "browser", ttsEngine: "system", wakeWord: false }
        : { ...DEFAULT_SETTINGS },
    routines: defaultRoutines(kind),
    memory: [],
    place: null,
    fixes: [],
    timers: [],
    stopwatch: 0,
    light: "",
    active: null,
    lastMode: "",
    screens: [],
    layouts: [],
    todos: [],
    deeds: [],
    usage: {},
    todoTold: 0,
    voice: null,
    games: {},
    spor: defaultSpor(),
    log: [],
  };
}

const ENUMS: Partial<Record<keyof Settings, readonly string[]>> = {
  lang: ["tr", "de", "en"],
  effort: ["low", "medium", "high"],
  sttEngine: ["whisper-base", "whisper-small", "browser"],
  ttsEngine: ["jarvis", "system"],
  voice: [...OWN_VOICES, ...PRESETS],
  awayAction: ["", "screens", "lock"],
  edgeLight: ["off", "on", "games"],
  look: ["velmor", "reactor", "sphere", "face"],
  ultronColor: ["red", "orange", "gold", "green", "blue", "purple", "silver"],
};

const RANGES: Partial<Record<keyof Settings, [number, number]>> = {
  followUpSeconds: [0, 60],
  speechRate: [0.7, 1.5],
  volume: [0, 1],
  uiVolume: [0, 1],
  awayMinutes: [1, 60],
};

/** Yalnızca bilinen alanları, doğru türde ve sınırlar içinde kabul eder. */
export function mergeSettings(current: Settings, patch: Record<string, unknown>): Settings {
  const next: Record<string, unknown> = { ...current };
  for (const [key, value] of Object.entries(patch)) {
    const k = key as keyof Settings;
    if (!(k in DEFAULT_SETTINGS) || typeof value !== typeof DEFAULT_SETTINGS[k]) continue;
    if (ENUMS[k] && !ENUMS[k]!.includes(value as string)) continue;
    if (RANGES[k]) {
      const [min, max] = RANGES[k]!;
      if (!Number.isFinite(value)) continue;
      next[k] = Math.min(max, Math.max(min, value as number));
      continue;
    }
    if (k === "gestures") {
      next[k] = cleanGestures(value);
      continue;
    }
    if (k === "assistantName" && !fold(value as string)) continue;
    next[k] = typeof value === "string" ? value.slice(0, 2000) : value;
  }
  // Dil değişince hitap da değişsin; kullanıcı kendi hitabını yazdıysa ona dokunma.
  const merged = next as unknown as Settings;
  const usedDefault = Object.values(LANG_PROFILES).some((p) => p.honorific === current.honorific);
  if (merged.lang !== current.lang && !("honorific" in patch) && usedDefault) {
    merged.honorific = LANG_PROFILES[merged.lang].honorific;
  }
  return merged;
}

/**
 * Jarvis'ten kalan kayıt ya da yedek: yalnızca "Jarvis" olan ad Velmor olur, kullanıcının koyduğu ad kalır; reaktör
 * görünüşü de Velmor'un gözü olur, Ultron seçilmişse kalır. Bir kez yapılır; kullanıcı sonradan eskisini seçerse ona dokunulmaz.
 */
function renamed(old: Partial<Settings> | undefined): Partial<Settings> {
  return {
    ...(typeof old?.assistantName === "string" && fold(old.assistantName) === "jarvis" && { assistantName: DEFAULT_SETTINGS.assistantName }),
    ...(old?.look === "reactor" && { look: DEFAULT_SETTINGS.look }),
  };
}

/** Diskten ya da yedek dosyasından gelen veriyi doğrular; bozuk kısımlar varsayılana döner. */
export function reviveState(raw: unknown, kind: "desktop" | "web"): AppState {
  const base = initialState(kind);
  if (!raw || typeof raw !== "object") return base;
  const r = raw as Partial<AppState>;
  const text = (v: unknown): v is string => typeof v === "string";
  return {
    version: 3,
    savedAt: Number(r.savedAt) || 0,
    listening: r.listening === true,
    onboarded: r.onboarded === true,
    modesAdded: r.modesAdded === true,
    settings: mergeSettings(base.settings, {
      honorific: base.settings.honorific,
      ...((r.settings ?? {}) as unknown as Record<string, unknown>),
      ...(!(Number(r.version) >= 2) && renamed(r.settings)),
      // 2.0.1: eski varsayılan sesle kalan bir kez Velmor'un kendi sesine geçer; sonradan yine M1'i seçene dokunulmaz.
      ...(!(Number(r.version) >= 3) && r.settings?.voice === "M1" && { voice: DEFAULT_SETTINGS.voice }),
    }),
    routines: Array.isArray(r.routines)
      ? r.routines
          .filter((x) => x && text(x.name) && Array.isArray(x.steps))
          .map((x) => ({
            id: text(x.id) ? x.id : newId(),
            name: x.name,
            phrases: Array.isArray(x.phrases) ? x.phrases.filter(text) : [],
            steps: x.steps
              .filter((s) => s && STEP_ACTIONS.includes(s.action) && text(s.value))
              .map((s) => ({ action: s.action, value: s.value, ...(text(s.screen) && { screen: s.screen }), ...(text(s.url) && { url: s.url }) })),
            ...(cleanColor(x.color) && { color: cleanColor(x.color)! }),
          }))
      : base.routines,
    memory: Array.isArray(r.memory)
      ? r.memory.filter((m) => m && text(m.text)).map((m) => ({ id: text(m.id) ? m.id : newId(), text: m.text, at: text(m.at) ? m.at : "" }))
      : [],
    place: r.place && text(r.place.name) && Number.isFinite(r.place.lat) && Number.isFinite(r.place.lon)
      ? { name: r.place.name, region: text(r.place.region) ? r.place.region : "", lat: r.place.lat, lon: r.place.lon }
      : null,
    fixes: Array.isArray(r.fixes)
      ? r.fixes.filter((x) => x && text(x.heard) && text(x.meant)).map((x) => ({ heard: x.heard, meant: x.meant, sure: x.sure === true })).slice(-FIX_LIMIT)
      : [],
    timers: Array.isArray(r.timers) ? r.timers.filter((x) => x && Number.isFinite(x.at)).map((x) => {
          const every = Array.isArray(x.every) ? x.every.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6) : [];
          return { label: text(x.label) ? x.label : "", at: x.at, ...(x.remind === true && { remind: true as const }), ...(every.length && { every }), ...(x.run === "briefing" && { run: "briefing" as const }) };
        }) : [],
    stopwatch: Number(r.stopwatch) || 0,
    light: text(r.light) ? r.light.slice(0, 40) : "",
    active: reviveMode(r.active),
    lastMode: text(r.lastMode) ? r.lastMode : "",
    screens: Array.isArray(r.screens)
      ? r.screens.filter((x) => x && text(x.id)).map((x) => ({ id: x.id, label: text(x.label) ? x.label : "", name: text(x.name) ? x.name.slice(0, 40) : "" }))
      : [],
    layouts: cleanLayouts(r.layouts),
    todos: cleanTodos(r.todos),
    deeds: cleanDeeds(r.deeds),
    usage: cleanUsage(r.usage),
    todoTold: Number(r.todoTold) || 0,
    voice: cleanVoice(r.voice),
    games: reviveGames(r.games),
    spor: cleanSpor(r.spor),
    log: Array.isArray(r.log) ? r.log.filter((e) => e && text(e.text) && text(e.who)).slice(-LOG_LIMIT) : [],
  };
}

const TODO_LIMIT = 300;
/** Biten iş bu kadar sonra kayıttan düşer; o zamana kadar "bitmedi" denebilir. */
const DONE_MS = 14 * 86_400_000;

function cleanTodos(raw: unknown): Todo[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((x) => x && typeof x.text === "string" && x.text.trim() && Number.isInteger(x.id))
    .map((x) => ({ id: x.id, text: x.text.slice(0, 200), at: Number(x.at) || 0, ...(Number.isFinite(x.due) && { due: x.due, ...(x.timed === true && { timed: true as const }) }), ...(Number.isFinite(x.done) && { done: x.done }) }))
    .filter((x) => !x.done || Date.now() - x.done < DONE_MS)
    .slice(-TODO_LIMIT);
}

function cleanDeeds(raw: unknown): AppState["deeds"] {
  return Array.isArray(raw) ? raw.filter((x) => x && Number.isFinite(x.at) && typeof x.text === "string" && Date.now() - x.at < DEED_DAYS).map((x) => ({ at: x.at, text: x.text })).slice(-200) : [];
}

const USAGE_DAYS = 14;
function cleanUsage(raw: unknown): AppState["usage"] {
  if (!raw || typeof raw !== "object") return {};
  const days = Object.entries(raw).filter(([d, x]) => /^\d{4}-\d\d-\d\d$/.test(d) && x && typeof x === "object").sort(([a], [b]) => a.localeCompare(b)).slice(-USAGE_DAYS);
  return Object.fromEntries(days.map(([d, x]) => [d, Object.fromEntries(Object.entries(x as Record<string, number>).filter(([, ms]) => Number.isFinite(ms) && ms > 0).slice(0, 60))]));
}

const LAYOUT_LIMIT = 12;

function cleanLayouts(raw: unknown): Layout[] {
  if (!Array.isArray(raw)) return [];
  const share = (n: unknown) => typeof n === "number" && n >= 0 && n <= 1;
  return raw
    .filter((x) => x && typeof x.name === "string" && x.name.trim() && Array.isArray(x.windows))
    .map((x) => ({
      name: x.name.slice(0, 40),
      windows: (x.windows as Layout["windows"])
        .filter((w) => w && typeof w.app === "string" && typeof w.process === "string" && [w.x, w.y, w.w, w.h].every(share))
        .map((w) => ({ app: w.app.slice(0, 60), process: w.process.slice(0, 60), screen: Number.isInteger(w.screen) && w.screen > 0 ? w.screen : 1, max: w.max === true, x: w.x, y: w.y, w: w.w, h: w.h }))
        .slice(0, 12),
    }))
    .filter((x) => x.windows.length)
    .slice(-LAYOUT_LIMIT);
}

function reviveGames(raw: unknown): Record<string, GameRecord> {
  if (!raw || typeof raw !== "object") return {};
  const count = (n: unknown) => Math.max(0, Math.round(Number(n)) || 0);
  return Object.fromEntries(
    Object.entries(raw as Record<string, Partial<GameRecord> | null>)
      .filter(([id, g]) => /^[a-z]{1,20}$/.test(id) && g && typeof g === "object")
      .map(([id, g]) => [id, { best: count(g!.best), level: Math.min(1, Math.max(0, Number(g!.level) || 0)), plays: count(g!.plays) }]),
  );
}

function reviveMode(raw: unknown): ActiveMode | null {
  const m = raw as ActiveMode | null;
  const texts = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === "string");
  const ok =
    m && typeof m === "object" && texts(m.names) && texts(m.closed) && texts(m.windows) && Number.isFinite(m.at) && Array.isArray(m.opened) && m.opened.every((o) => o && typeof o.name === "string") &&
    m.before && Number.isFinite(m.before.level) && Array.isArray(m.before.windows) && typeof m.before.plan === "string" && typeof m.before.overlay === "string";
  if (!ok) return null;
  const { brightness, output, mic, light } = m.devices ?? {};
  const devices: DeviceState = {
    ...(Array.isArray(brightness) && { brightness: brightness.filter((b) => b && typeof b.screen === "string" && Number.isFinite(b.level)) }),
    ...(typeof output === "string" && { output }),
    ...(typeof mic === "boolean" && { mic }),
    ...(typeof light === "string" && { light }),
  };
  return { ...m, devices };
}

const FIX_LIMIT = 200;
export const LOG_LIMIT = 500;
/** Eski adla kalır: değişirse kayıtlar kaybolmuş görünür, eski yedekler açılmaz. */
export const STATE_KEY = "jarvis.state";
const BACKUP = "jarvis-asistan";

/** İki kayıttan sonuncusu. Tarayıcı deposu diske gecikmeli yazıldığından ani kapanışta eski kalabilir. */
export function newerRecord(a: string | null, b: string | null): string | null {
  const at = (json: string | null): number => {
    try {
      const v = JSON.parse(json ?? "null");
      return v ? Number(v.savedAt) || 0 : -1;
    } catch {
      return -1;
    }
  };
  return at(b) > at(a) ? b : a;
}

export class Store {
  state: AppState;
  private listeners = new Set<() => void>();

  constructor(
    readonly kind: "desktop" | "web",
    private storage: Pick<Storage, "getItem" | "setItem">,
  ) {
    let raw: unknown = null;
    try {
      raw = JSON.parse(storage.getItem(STATE_KEY) ?? "null");
    } catch {
      // Bozuk kayıt: varsayılanlarla devam et.
    }
    this.state = reviveState(raw, kind);
  }

  onChange(fn: () => void): void {
    this.listeners.add(fn);
  }

  save(): void {
    this.state.savedAt = Date.now();
    this.storage.setItem(STATE_KEY, JSON.stringify(this.state));
    this.listeners.forEach((fn) => fn());
  }

  patchSettings(patch: Record<string, unknown>): void {
    const { lang } = this.state.settings;
    this.state.settings = mergeSettings(this.state.settings, patch);
    if (this.state.settings.lang !== lang) this.state.routines = relabel(this.state.routines, lang, this.state.settings.lang);
    this.save();
  }

  upsertRoutine(routine: Routine): void {
    const key = fold(routine.name);
    const i = this.state.routines.findIndex((r) => r.id === routine.id || fold(r.name) === key);
    const old = this.state.routines[i];
    // Sözle yeniden tarif edilen modun rengi kaybolmaz.
    if (old) this.state.routines[i] = { ...(old.color && { color: old.color }), ...routine, id: old.id };
    else this.state.routines.push(routine);
    this.save();
  }

  setPlace(place: Place | null): void {
    this.state.place = place;
    this.save();
  }

  /** Yanlış duyulan sözün doğrusunu öğrenir. Onaylanmış düzeltme, tahminle öğrenilenin yerini alır. */
  learn(heard: string, meant: string, sure: boolean): void {
    const clean = (s: string) => s.trim().replace(/[.!?…]+$/, "").slice(0, 120);
    const fix = { heard: clean(heard), meant: clean(meant), sure };
    if (fold(fix.heard).length < 3 || !fold(fix.meant) || fold(fix.heard) === fold(fix.meant)) return;
    const old = this.state.fixes.find((f) => fold(f.heard) === fold(fix.heard));
    if (old?.sure && !sure) return;
    this.state.fixes = [...this.state.fixes.filter((f) => f !== old), fix].slice(-FIX_LIMIT);
    this.save();
  }

  unlearn(heard: string): void {
    this.state.fixes = this.state.fixes.filter((f) => f.heard !== heard);
    this.save();
  }

  setTimers(timers: Countdown[]): void {
    this.state.timers = timers;
    this.save();
  }

  setTodos(todos: Todo[]): void {
    this.state.todos = cleanTodos(todos);
    this.save();
  }

  /** Bilgisayarda yapılan iş günlüğe girer; aynısı üst üste yazılmaz. */
  deed(text: string): void {
    const last = this.state.deeds.at(-1);
    if (!text || (last?.text === text && Date.now() - last.at < 60_000)) return;
    this.state.deeds = cleanDeeds([...this.state.deeds, { at: Date.now(), text }]);
    this.save();
  }

  addUsage(used: Record<string, number>, now = new Date()): void {
    const key = dayKey(now);
    const day = { ...this.state.usage[key] };
    for (const [name, ms] of Object.entries(used)) day[name] = (day[name] ?? 0) + ms;
    this.state.usage = cleanUsage({ ...this.state.usage, [key]: day });
    this.save();
  }

  clearUsage(): void {
    this.state.usage = {};
    this.save();
  }

  setTodoTold(day: number): void {
    this.state.todoTold = day;
    this.save();
  }

  setLayouts(layouts: Layout[]): void {
    this.state.layouts = layouts.slice(-LAYOUT_LIMIT);
    this.save();
  }

  setStopwatch(at: number): void {
    this.state.stopwatch = at;
    this.save();
  }

  setLight(color: string): void {
    this.state.light = color;
    this.save();
  }

  setActive(active: ActiveMode | null): void {
    this.state.active = active;
    this.save();
  }

  setLastMode(id: string): void {
    this.state.lastMode = id;
    this.save();
  }

  setGame(id: string, record: GameRecord): void {
    this.state.games = { ...this.state.games, [id]: record };
    this.save();
  }

  setSpor(spor: SporState): void {
    this.state.spor = spor;
    this.save();
  }

  /** Öğrenilen ses; `null` izi siler ve Velmor yine herkese cevap verir. */
  setVoice(voice: number[] | null): void {
    this.state.voice = voice;
    this.patchSettings({ onlyMe: voice !== null });
  }

  setScreens(screens: SavedScreen[]): void {
    this.state.screens = screens.map(({ id, label, name }) => ({ id, label, name }));
    this.save();
  }

  /** Aynı adlı mod varsa kullanıcınınki kalır. */
  addModes(modes: Routine[]): void {
    this.state.routines.push(...modes.filter((m) => !this.state.routines.some((r) => fold(r.name) === fold(m.name))));
    this.state.modesAdded = true;
    this.save();
  }

  setListening(on: boolean): void {
    this.state.listening = on;
    this.save();
  }

  removeRoutine(id: string): void {
    this.state.routines = this.state.routines.filter((r) => r.id !== id);
    this.save();
  }

  remember(text: string): void {
    const clean = text.trim();
    if (!clean || this.state.memory.some((m) => fold(m.text) === fold(clean))) return;
    this.state.memory.push({ id: newId(), text: clean, at: new Date().toISOString().slice(0, 10) });
    this.save();
  }

  forget(id: string): boolean {
    const before = this.state.memory.length;
    this.state.memory = this.state.memory.filter((m) => m.id !== id);
    this.save();
    return this.state.memory.length < before;
  }

  log(who: LogEntry["who"], text: string, secret = false): void {
    this.state.log = [...this.state.log, { who, text: maskKeys(text), at: new Date().toISOString(), ...(secret && { secret: true as const }) }].slice(-LOG_LIMIT);
    this.save();
  }

  /** API anahtarı bu dosyada hiç bulunmaz; ayrı saklanır. */
  exportJson(): string {
    const { settings, routines, memory, place, fixes, spor, todos } = this.state;
    return JSON.stringify({ app: BACKUP, version: 3, settings, routines, memory, place, fixes, spor, todos }, null, 2);
  }

  importJson(json: string): void {
    const raw = JSON.parse(json) as Record<string, unknown>;
    if (raw.app !== BACKUP) throw new Error(t("Bu dosya bir Velmor yedeği değil."));
    const own = this.state.settings;
    const next = reviveState({ ...raw, todos: raw.todos ?? this.state.todos, todoTold: this.state.todoTold, layouts: this.state.layouts, deeds: this.state.deeds, usage: this.state.usage, onboarded: this.state.onboarded, modesAdded: this.state.modesAdded, listening: this.state.listening, screens: this.state.screens, voice: this.state.voice, games: this.state.games, log: this.state.log, timers: this.state.timers, stopwatch: this.state.stopwatch, light: this.state.light, active: this.state.active, lastMode: this.state.lastMode }, this.kind);
    // Dik oturuş örneği bu bilgisayarın kamerasına aittir; sporu olmayan eski yedek kaydı silmesin.
    next.spor = raw.spor ? { ...next.spor, upright: this.state.spor.upright } : this.state.spor;
    // Mikrofon, hoparlör ve ses motorları cihaza özeldir; başka cihazın ayarını alma.
    next.settings = {
      ...next.settings,
      inputDevice: own.inputDevice,
      outputDevice: own.outputDevice,
      cameraDevice: own.cameraDevice,
      handScreen: own.handScreen,
      awayAction: own.awayAction,
      appTime: own.appTime,
      awayMinutes: own.awayMinutes,
      greet: own.greet,
      postureWatch: own.postureWatch,
      systemVoice: own.systemVoice,
      sttEngine: own.sttEngine,
      ttsEngine: own.ttsEngine,
      wakeWord: own.wakeWord,
      onlyMe: own.onlyMe,
    };
    this.state = next;
    this.save();
  }
}
