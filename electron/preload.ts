import { contextBridge, ipcRenderer } from "electron";
import type { PlacedWindow, WindowMove } from "../src/core/layout";
import type { PageName, PcChange, PcSettings } from "../src/core/pc-settings";
import type { FileOrder, FilePlan, FileQuery, Folder, Found, LastJob } from "../src/core/files";
import type { Setup } from "../src/core/devices";
import type { Copied } from "../src/core/clip";
import type { Junk, Program, Startup } from "../src/core/upkeep";
import type { CalendarEvent } from "../src/core/ical";
import type { ScreenText } from "../src/core/onscreen";
import type { PaperRead } from "../src/camera/paper";
import type { Focused, Order, Seen } from "../src/core/pilot";
import type { OrbLight } from "./orb";
import type { PcParts } from "../src/core/fit";
import type { ActionResult, DeviceAction, Display, Lang, PcInfo } from "../src/core/types";
import type { ActivityNews } from "./activity";
import type { HandMove, MediaResult } from "./devices";
import type { Credit, Search } from "../src/atolye/types";

const bridge = {
  hasKey: (): Promise<"claude" | "groq" | null> => ipcRenderer.invoke("key:has"),
  setKey: (key: string): Promise<string | null> => ipcRenderer.invoke("key:set", key),
  stream: (id: string, params: unknown) => ipcRenderer.invoke("claude:stream", id, params),
  abort: (id: string): Promise<void> => ipcRenderer.invoke("claude:abort", id),
  onText: (fn: (id: string, delta: string) => void) => void ipcRenderer.on("claude:text", (_e, id, delta) => fn(id, delta)),
  /** Kayıtların diskteki ikinci kopyası. */
  loadRecords: (): Promise<string | null> => ipcRenderer.invoke("records:load"),
  saveRecords: (json: string): Promise<void> => ipcRenderer.invoke("records:save", json),
  act: (action: DeviceAction) => ipcRenderer.invoke("device:act", action),
  apps: () => ipcRenderer.invoke("device:apps"),
  setup: (): Promise<Setup> => ipcRenderer.invoke("device:setup"),
  hand: (move: HandMove): Promise<number> => ipcRenderer.invoke("device:hand", move),
  /** Çalanı durdurur; "resume" yalnızca durdurulanı sürdürür. */
  media: (what: "pause" | "resume" | "ready"): Promise<MediaResult> => ipcRenderer.invoke("device:media", what),
  get: (url: string): Promise<string> => ipcRenderer.invoke("world:get", url),
  displays: (): Promise<Display[]> => ipcRenderer.invoke("screens:list"),
  identify: (labels: { id: string; text: string }[]): Promise<void> => ipcRenderer.invoke("screens:identify", labels),
  show: (): Promise<void> => ipcRenderer.invoke("window:show"),
  getAutostart: (): Promise<boolean> => ipcRenderer.invoke("autostart:get"),
  setAutostart: (on: boolean): Promise<void> => ipcRenderer.invoke("autostart:set", on),
  /** Oyun ve tam ekran uygulama izlensin mi; haberleri `onActivity` verir. */
  watchActivity: (on: boolean, count: boolean): Promise<void> => ipcRenderer.invoke("activity:watch", on, count),
  onActivity: (fn: (news: ActivityNews) => void) => void ipcRenderer.on("activity", (_e, news) => fn(news)),
  pcInfo: (): Promise<PcInfo> => ipcRenderer.invoke("pc:info"),
  pcParts: (): Promise<PcParts> => ipcRenderer.invoke("pc:parts"),
  // Pilot: öndeki programı kullanma
  pilotOpen: (): Promise<ActionResult> => ipcRenderer.invoke("pilot:open"),
  pilotClose: (): Promise<void> => ipcRenderer.invoke("pilot:close"),
  pilotHalt: (): Promise<void> => ipcRenderer.invoke("pilot:halt"),
  pilotLook: (hwnd?: string): Promise<Seen | string> => ipcRenderer.invoke("pilot:look", hwnd),
  pilotFocused: (hwnd: string): Promise<Focused | null> => ipcRenderer.invoke("pilot:focused", hwnd),
  pilotRun: (hwnd: string, order: Order): Promise<ActionResult> => ipcRenderer.invoke("pilot:run", hwnd, order),
  onPilot: (fn: (on: boolean, why?: "idle" | "stop") => void) => void ipcRenderer.on("pilot", (_e, on, why) => fn(on, why)),
  /** Öndeki pencerenin yazısı; okunamadıysa nedeni */
  readScreen: (): Promise<ScreenText | string> => ipcRenderer.invoke("screen:read"),
  /** Kameraya tutulan kağıt; `turn`: kaç derece çevrilip okunacağı */
  readPaper: (jpeg: Uint8Array, turn: number, by?: Lang): Promise<PaperRead | string> => ipcRenderer.invoke("camera:paper", jpeg, turn, by),
  // Bilgisayar bakımı ve pano: yalnızca kullanıcı isteyince
  upkeep: {
    programs: (): Promise<Program[]> => ipcRenderer.invoke("upkeep:programs"),
    memory: (): Promise<Program[]> => ipcRenderer.invoke("upkeep:memory"),
    startup: (): Promise<Startup[]> => ipcRenderer.invoke("upkeep:startup"),
    setStartup: (id: string, on: boolean): Promise<boolean> => ipcRenderer.invoke("upkeep:set-startup", id, on),
    temp: (): Promise<Junk> => ipcRenderer.invoke("upkeep:temp"),
    cleanTemp: (): Promise<Junk> => ipcRenderer.invoke("upkeep:clean-temp"),
    bin: (): Promise<Junk> => ipcRenderer.invoke("upkeep:bin"),
    emptyBin: (): Promise<boolean> => ipcRenderer.invoke("upkeep:empty-bin"),
    open: (page: "apps" | "startup"): Promise<void> => ipcRenderer.invoke("upkeep:open", page),
  },
  // Dosyalar: arayüz yolu bilmez, ana sürecin verdiği numarayı söyler
  files: {
    find: (query: FileQuery): Promise<Found> => ipcRenderer.invoke("files:find", query),
    open: (id: string): Promise<"open" | "shown" | "gone" | "failed"> => ipcRenderer.invoke("files:open", id),
    reveal: (id: string): Promise<boolean> => ipcRenderer.invoke("files:reveal", id),
    openPlace: (place: Folder): Promise<boolean> => ipcRenderer.invoke("files:place", place),
    plan: (order: FileOrder): Promise<FilePlan> => ipcRenderer.invoke("files:plan", order),
    apply: (plan: string): Promise<{ done: number; left: number }> => ipcRenderer.invoke("files:apply", plan),
    last: (): Promise<LastJob | null> => ipcRenderer.invoke("files:last"),
    undo: (): Promise<{ done: number; left: number }> => ipcRenderer.invoke("files:undo"),
  },
  windows: {
    read: (): Promise<PlacedWindow[]> => ipcRenderer.invoke("layout:read"),
    apply: (moves: WindowMove[]): Promise<{ done: number; left: number }> => ipcRenderer.invoke("layout:apply", moves),
    undo: (): Promise<number> => ipcRenderer.invoke("layout:undo"),
  },
  settings: {
    read: (): Promise<PcSettings> => ipcRenderer.invoke("settings:read"),
    set: (change: PcChange): Promise<boolean> => ipcRenderer.invoke("settings:set", change),
    open: (page: PageName): Promise<boolean> => ipcRenderer.invoke("settings:open", page),
  },
  clipboard: {
    read: (): Promise<Copied> => ipcRenderer.invoke("clipboard:read"),
    clear: (): Promise<void> => ipcRenderer.invoke("clipboard:clear"),
  },
  // Takvim: adres verilir ama geri alınamaz
  calendarNames: (): Promise<string[]> => ipcRenderer.invoke("calendar:names"),
  calendarAdd: (address: string): Promise<string | null> => ipcRenderer.invoke("calendar:add", address),
  calendarRemove: (index: number): Promise<void> => ipcRenderer.invoke("calendar:remove", index),
  calendarEvents: (from: number, to: number): Promise<CalendarEvent[] | string> => ipcRenderer.invoke("calendar:events", from, to),
  // Masaüstünde yüzen küre
  orbPlace: (at: { x: number; y: number } | null): Promise<{ x: number; y: number } | null> => ipcRenderer.invoke("orb:place", at),
  orbDrag: (step: "start" | "move" | "end"): Promise<{ x: number; y: number } | null> => ipcRenderer.invoke("orb:drag", step),
  orbShow: (on: boolean): Promise<void> => ipcRenderer.invoke("orb:show", on),
  /** Pilot'un imleci küreden çıkınca, uçunca ve dönünce; ilkinde çıktığı yer `orbLeft` ile söylenir. */
  onOrbLight: (fn: (news: OrbLight) => void) => void ipcRenderer.on("orb:light", (_e, news) => fn(news)),
  orbLeft: (from: { x: number; y: number }): Promise<void> => ipcRenderer.invoke("orb:left", from),
  edgeShow: (on: boolean): Promise<void> => ipcRenderer.invoke("edge:show", on),
  // Atölye: 3D model arama ve indirme, camın üstünde duran pencere düğmeleri
  findModels: (words: string, fresh: boolean): Promise<Search> => ipcRenderer.invoke("models:find", words, fresh),
  loadModel: (id: string, asked: string): Promise<{ bytes: Uint8Array; credit: Credit }> => ipcRenderer.invoke("models:load", id, asked),
  isLaptop: (): Promise<boolean> => ipcRenderer.invoke("screens:laptop"),
  glass: (on: boolean): Promise<void> => ipcRenderer.invoke("window:glass", on),
  onVisible: (fn: (visible: boolean) => void) => {
    ipcRenderer.on("window:visible", (_e, on) => fn(on));
    ipcRenderer.send("window:watching");
  },
  /** Kapat düğmesine basıldı: `fn` bitince pencere gizlenir. */
  onClosing: (fn: () => Promise<void>) => void ipcRenderer.on("window:closing", () => void fn().finally(() => ipcRenderer.send("window:closed"))),
  onTalk: (fn: () => void) => void ipcRenderer.on("talk", () => fn()),
};

export type Bridge = typeof bridge;
contextBridge.exposeInMainWorld("jarvis", bridge);
