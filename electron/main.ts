import Anthropic from "@anthropic-ai/sdk";
import { app, BrowserWindow, globalShortcut, ipcMain, Menu, net, powerMonitor, protocol, safeStorage, screen, session, shell, Tray } from "electron";
import type { IpcMainEvent, IpcMainInvokeEvent } from "electron";
import { existsSync } from "node:fs";
import { copyFile, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { keyProblem, streamMessage, toClaudeError, type Params, type Provider } from "../src/core/claude";
import { groqKeyProblem, isGroqKey, streamGroq } from "../src/core/groq";
import { safeUrl } from "../src/core/actions";
import type { FileOrder, FileQuery, Folder } from "../src/core/files";
import type { WindowMove } from "../src/core/layout";
import type { PageName, PcChange } from "../src/core/pc-settings";
import type { Order } from "../src/core/pilot";
import type { ActionResult, DeviceAction, Display } from "../src/core/types";
import { WORLD_HOSTS } from "../src/core/world";
import { ActivityWatch, list, PcReader } from "./activity";
import { Calendars } from "./calendar";
import { clearCopied, copied } from "./clip";
import { PcUpkeep } from "./upkeep";
import { DeviceActions, isDevice, type HandMove, type Panel } from "./devices";
import { dataFolder, fromJarvis, mendLinks, OLD_NAME } from "./home";
import { Models } from "./models";
import { Arranger } from "./arrange";
import { UserFiles } from "./files";
import { WindowsSettings } from "./pc-settings";
import { recordingFolder } from "./obs";
import { EDGE_OPTIONS, EdgeWindow } from "./edge";
import { ORB_OPTIONS, OrbWindow } from "./orb";
import { Pilot } from "./pilot";
import { Agent, WindowsActions } from "./windows";
import { onLang, setLang, t } from "../src/i18n";

/** Kullanıcı görmez. Arayüzün deposu ve indirilen sesler bu adrese bağlıdır: ad değişse de bu değişmez. */
const ORIGIN = "app://jarvis";
const ORB_PAGE = `${ORIGIN}/kure.html`;
const EDGE_PAGE = `${ORIGIN}/isik.html`;
const HOTKEY = "Control+Alt+J";
const WEB_ROOT = path.join(__dirname, "../dist");
/** Küçük boylar içinde ayrı çizilmiştir: Windows tepside ve görev çubuğunda uygun olanı seçer, büyüğü küçültmez. */
const ICON = path.join(WEB_ROOT, "icons/icon.ico");

// Her şeyden önce: tek kopya kilidi, şifreleme ve arayüzün deposu bu klasörü kullanır. Denemeler kendi klasörünü verir.
if (!app.commandLine.hasSwitch("user-data-dir")) app.setPath("userData", dataFolder(app.getPath("appData")));

// Sesin arka plandayken de algılanması için.
app.commandLine.appendSwitch("disable-background-timer-throttling");
app.commandLine.appendSwitch("disable-renderer-backgrounding");
// Velmor'un sözü Windows'ta "çalan müzik" sayılmasın; yoksa klavyenin müzik tuşları Spotify yerine ona gider.
app.commandLine.appendSwitch("disable-features", "HardwareMediaKeyHandling,MediaSessionService");

protocol.registerSchemesAsPrivileged([
  { scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } },
]);

/** Zemini saydamdır: seçilen görünüşün rengi ve arkadaki ışık altından görünür. `glass`: Atölye'de görüntü pencere düğmelerinin altında da sürer. */
const TITLE_BAR = { color: "#00000000", symbolColor: "#bdb0e2", height: 55 };
const GLASS_BAR = { ...TITLE_BAR, symbolColor: "#ffffff" };

let win: BrowserWindow | undefined;
let tray: Tray | undefined;
let quitting = false;
// Paketli uygulamada .ps1 dosyası asar arşivinin dışında durmalıdır; PowerShell arşivin içini okuyamaz.
const script = (name: string) => path.join(__dirname, name).replace("app.asar" + path.sep, "app.asar.unpacked" + path.sep);
const windows = new WindowsActions(script("agent.ps1"), (url) => shell.openExternal(url), middleOf);
// Ayrı yardımcı: monitör yavaş cevap verirken uygulama açma ve ses komutları beklemesin.
const deviceAgent = new Agent(script("devices.ps1"), undefined, () => devices.recover());
const devices: DeviceActions = new DeviceActions(deviceAgent, panels, dim, pointOn, app.getPath("appData"), path.join(app.getPath("userData"), "imlec"));

const recordings = () => recordingFolder(app.getPath("appData"), app.getPath("videos"));
const activity = new ActivityWatch(windows.agent, (news) => win?.webContents.send("activity", news), recordings, () => powerMonitor.getSystemIdleTime());
const pc = new PcReader(windows.agent);
const orb = new OrbWindow((news) => win?.webContents.send("orb:light", news));
const pilot = new Pilot(script("pilot.ps1"), (on, why) => win?.webContents.send("pilot", on, why), () => activity.games, orb);
const edge = new EdgeWindow();
const upkeep = new PcUpkeep(() => windows.agent);
const arranger = new Arranger(() => windows.agent, { middleOf, ids: () => screen.getAllDisplays().map((d) => String(d.id)) });
const settings = new WindowsSettings(() => windows.agent);
const files = new UserFiles(
  () => Object.fromEntries((["desktop", "documents", "downloads", "pictures", "videos", "music"] as const).map((x) => [x, app.getPath(x)])),
  {
    open: (full) => shell.openPath(full),
    reveal: (full) => shell.showItemInFolder(full),
    trash: (full) => shell.trashItem(full),
    restore: async (paths) => list(await windows.agent.call<string | string[] | null>({ cmd: "undelete", paths })),
  },
  path.join(app.getPath("userData"), "duzenlemeler.json"),
  app.getPath("home"),
  ["SystemRoot", "ProgramFiles", "ProgramFiles(x86)", "ProgramData"].map((x) => process.env[x] ?? ""),
);
const calendars = new Calendars(() => path.join(app.getPath("userData"), "takvim.key"));
let models: Models | undefined;

const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval' blob:",
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "media-src 'self' blob:",
  // storage.googleapis.com yalnızca kamera modellerini indirmek için; görüntü hiçbir yere gönderilmez.
  "connect-src 'self' blob: data: https://huggingface.co https://*.huggingface.co https://*.hf.co https://storage.googleapis.com/mediapipe-models/",
  "object-src 'none'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
].join("; ");

function serveApp(): void {
  protocol.handle("app", async (request) => {
    const url = new URL(request.url);
    const file = path.normalize(path.join(WEB_ROOT, decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname)));
    if (url.host !== "jarvis" || !file.startsWith(WEB_ROOT + path.sep)) return new Response("Not found", { status: 404 });
    const res = await net.fetch(pathToFileURL(file).href).catch(() => null);
    if (!res) return new Response("Not found", { status: 404 });
    const headers = new Headers(res.headers);
    headers.set("Content-Security-Policy", CSP);
    headers.set("Cross-Origin-Opener-Policy", "same-origin");
    headers.set("Cross-Origin-Embedder-Policy", "require-corp");
    headers.set("Cross-Origin-Resource-Policy", "same-origin");
    if (file.endsWith(".wasm")) headers.set("Content-Type", "application/wasm");
    if (/\.m?js$/.test(file)) headers.set("Content-Type", "text/javascript");
    return new Response(res.body, { status: res.status, headers });
  });
}

function show(): void {
  if (!win) return createWindow();
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

const CLOSING_MS = 1900;
let closing: ReturnType<typeof setTimeout> | undefined;
function hideWindow(): void {
  clearTimeout(closing);
  closing = undefined;
  win?.hide();
}
ipcMain.on("window:closed", () => closing && hideWindow());
// Bilgisayarla birlikte tepside başlayan pencere: arayüz dinlemeye başlayınca gizli olduğunu öğrenir, boşuna çizmez.
ipcMain.on("window:watching", (e) => process.argv.includes("--hidden") && !win?.isVisible() && e.sender.send("window:visible", false));

function createWindow(): void {
  win = new BrowserWindow({
    width: 1120,
    height: 740,
    minWidth: 380,
    minHeight: 560,
    show: false,
    backgroundColor: "#05020b",
    // Pencerenin başlık çubuğu, arayüzün üst çubuğudur (`.bar`); Windows yalnızca küçültme ve kapatma düğmelerini çizer.
    titleBarStyle: "hidden",
    titleBarOverlay: TITLE_BAR,
    title: "Velmor",
    icon: ICON,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });
  win.once("ready-to-show", () => {
    if (!process.argv.includes("--hidden")) win?.show();
  });
  win.on("close", (e) => {
    if (quitting) return;
    // Pencere kapanınca dinlemeye devam et; tamamen kapatmak için tepsi menüsü.
    e.preventDefault();
    // Önce göz kapanır (~1,4 sn). İkinci basış ya da cevap vermeyen sayfa beklenmez.
    if (closing || !win?.isVisible() || win.isMinimized()) return hideWindow();
    closing = setTimeout(hideWindow, CLOSING_MS);
    win.webContents.send("window:closing");
  });
  // backgroundThrottling kapalıyken sayfa gizlendiğini anlamaz; boşuna çizim yapmasın diye haber ver.
  const visible = (on: boolean) => () => win?.webContents.send("window:visible", on);
  win.on("show", visible(true));
  win.on("restore", visible(true));
  win.on("hide", visible(false));
  win.on("minimize", visible(false));
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url === ORB_PAGE) return { action: "allow", overrideBrowserWindowOptions: ORB_OPTIONS };
    if (url === EDGE_PAGE) return { action: "allow", overrideBrowserWindowOptions: EDGE_OPTIONS };
    const safe = safeUrl(url);
    if (safe) void shell.openExternal(safe);
    return { action: "deny" };
  });
  win.webContents.on("did-create-window", (w, { url }) => (url === EDGE_PAGE ? edge.adopt(w, url) : orb.adopt(w, ORB_PAGE)));
  // Sayfa yenilenirse küreyi ve kenar ışığını açan kod gider; yenisi kendininkini açar.
  win.webContents.on("did-navigate", () => {
    orb.close();
    edge.close();
  });
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  void win.loadURL(`${ORIGIN}/index.html`);
}

function createTray(): void {
  tray = new Tray(ICON);
  tray.setToolTip("Velmor");
  trayMenu();
  onLang(trayMenu);
  tray.on("click", show);
}

function trayMenu(): void {
  tray!.setContextMenu(
    Menu.buildFromTemplate([
      { label: t("Aç"), click: show },
      { label: t("Konuş"), accelerator: HOTKEY, click: () => win?.webContents.send("talk") },
      { type: "separator" },
      {
        label: t("Tamamen kapat"),
        click: () => {
          quitting = true;
          app.quit();
        },
      },
    ]),
  );
}

// ---- API anahtarı: Windows hesabına bağlı şifreleme (DPAPI) ile saklanır, arayüze hiç verilmez ----

const keyFile = (of: Provider) => path.join(app.getPath("userData"), of === "claude" ? "anthropic.key" : "groq.key");
/** Sohbetin bağlantısı: Claude istemcisi ya da Groq anahtarı */
let chat: Anthropic | string | undefined;

async function getChat(): Promise<Anthropic | string | undefined> {
  if (chat) return chat;
  for (const of of ["claude", "groq"] as const) {
    try {
      const key = safeStorage.decryptString(await readFile(keyFile(of)));
      return (chat = of === "claude" ? new Anthropic({ apiKey: key }) : key);
    } catch {
      // Anahtar yok ya da başka bir Windows hesabına ait.
    }
  }
  return undefined;
}

// ---- Kayıtların ikinci kopyası: arayüzün deposu bozulur ya da silinirse buradan geri yüklenir ----

const recordsFile = () => path.join(app.getPath("userData"), "kayitlar.json");
let saving = Promise.resolve();

/** Bu taraftaki cümleler de (tepsi, cihaz cevapları) kayıttaki dilde yazılır. */
function followLang(json: string | null): void {
  const lang = json && JSON.parse(json)?.settings?.lang;
  if (lang === "tr" || lang === "de" || lang === "en") setLang(lang);
}

function saveRecords(json: string): Promise<void> {
  followLang(json); // Bozuk veri burada hata verir; sağlam kopyanın üstüne yazılmaz.
  // Önce yanına yazıp sonra yer değiştirir: yarıda kesilirse eski kopya durur.
  return (saving = saving.catch(() => {}).then(async () => {
    await writeFile(`${recordsFile()}.yeni`, json, "utf8");
    await rename(`${recordsFile()}.yeni`, recordsFile());
  }));
}

/** Jarvis'ten Velmor'a geçişte kaydın eski hâli bir kez ayrılır; bir şey ters giderse geri konabilsin. */
async function keepOldRecords(): Promise<void> {
  const copy = `${recordsFile()}.jarvis`;
  if (fromJarvis(await readFile(recordsFile(), "utf8").catch(() => null)) && !(await readFile(copy).catch(() => null))) await copyFile(recordsFile(), copy);
}

// ---- Windows ile başlama ----

const HIDDEN = ["--hidden"];
const APP_ID = "com.jarvis.asistan";
/** Velmor'un üstüne kurulduğu eski program */
const oldExe = () => path.join(path.dirname(process.execPath), `${OLD_NAME}.exe`);
/** Eski kayıt silinen JARVIS.exe'yi gösterir; açıksa yeni programa çevrilir. */
function moveAutostart(): void {
  if (!app.isPackaged) return;
  const old = oldExe();
  if (app.getLoginItemSettings({ path: old, args: HIDDEN }).openAtLogin) app.setLoginItemSettings({ openAtLogin: true, args: HIDDEN });
}

/** Görev çubuğuna sabitlenmiş eski simge ve adı değiştirilmiş kısayollar da Velmor'u açar. */
async function moveLinks(): Promise<void> {
  if (!app.isPackaged || existsSync(oldExe())) return;
  const folders = [path.join(app.getPath("appData"), "Microsoft", "Internet Explorer", "Quick Launch", "User Pinned", "TaskBar"), app.getPath("desktop")];
  const files = await Promise.all(folders.map((d) => readdir(d).then((all) => all.filter((x) => /\.lnk$/i.test(x)).map((x) => path.join(d, x)), () => [])));
  mendLinks(files.flat(), oldExe(), process.execPath, {
    read: (file) => shell.readShortcutLink(file),
    update: (file, target) => shell.writeShortcutLink(file, "update", { target, icon: target, iconIndex: 0, appUserModelId: APP_ID }),
  });
}

// ---- Ekranlar ----

function displays(): Display[] {
  const primary = screen.getPrimaryDisplay().id;
  return screen.getAllDisplays().map((d) => ({
    id: String(d.id),
    label: d.label || (d.internal ? t("Dahili ekran") : ""),
    primary: d.id === primary,
    ...d.bounds,
  }));
}

/** Ekranın ortası, gerçek piksel olarak; ekran bağlı değilse `null`. */
function middleOf(id: string): { x: number; y: number } | null {
  const b = displays().find((d) => d.id === id);
  if (!b) return null;
  const p = screen.dipToScreenPoint({ x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) });
  return { x: Math.round(p.x), y: Math.round(p.y) };
}

function panels(): Panel[] {
  return screen.getAllDisplays().flatMap((d) => {
    const at = middleOf(String(d.id));
    return at ? [{ id: String(d.id), internal: d.internal, ...at }] : [];
  });
}

/** Ekranın içindeki yeri (0-1) gerçek piksele çevirir; ekran verilmezse ana ekran. */
function pointOn(id: string | undefined, x: number, y: number): { x: number; y: number } | null {
  const { bounds: b } = screen.getAllDisplays().find((d) => String(d.id) === id) ?? screen.getPrimaryDisplay();
  const p = screen.dipToScreenPoint({ x: Math.round(b.x + x * (b.width - 1)), y: Math.round(b.y + y * (b.height - 1)) });
  return { x: Math.round(p.x), y: Math.round(p.y) };
}

/** Kendi parlaklığını değiştirtmeyen ekranın üstüne, tıklamaları geçiren koyu bir örtü serer. */
const covers = new Map<string, BrowserWindow>();
function dim(id: string, level: number): void {
  const display = screen.getAllDisplays().find((d) => String(d.id) === id);
  const old = covers.get(id);
  if (level >= 100 || !display) {
    covers.delete(id);
    old?.destroy();
    return;
  }
  const w =
    old ??
    new BrowserWindow({
      ...display.bounds, frame: false, show: false, focusable: false, skipTaskbar: true, resizable: false, movable: false, hasShadow: false,
      enableLargerThanScreen: true, backgroundColor: "#000000", webPreferences: { sandbox: true, javascript: false },
    });
  // Tümüyle karanlık olmasın: ekran her zaman okunabilsin.
  w.setOpacity(0.85 * (1 - level / 100));
  if (old) return;
  covers.set(id, w);
  w.setIgnoreMouseEvents(true);
  w.setAlwaysOnTop(true, "screen-saver");
  w.setBounds(display.bounds);
  w.showInactive();
}

/** Ayarlarda "Göster" denince her ekranda numarası görünür. */
function identify(labels: { id: string; text: string }[]): void {
  for (const d of displays()) {
    const text = labels.find((l) => l.id === d.id)?.text;
    if (!text) continue;
    const width = 420;
    const height = 260;
    const w = new BrowserWindow({
      x: Math.round(d.x + (d.width - width) / 2),
      y: Math.round(d.y + (d.height - height) / 2),
      width,
      height,
      frame: false,
      show: false,
      focusable: false,
      skipTaskbar: true,
      resizable: false,
      alwaysOnTop: true,
      backgroundColor: "#070c13",
      webPreferences: { sandbox: true, javascript: false },
    });
    const safe = String(text).slice(0, 40).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
    const page = `<meta charset="utf-8"><body style="margin:0;height:100vh;display:grid;place-items:center;text-align:center;font:600 56px 'Segoe UI',sans-serif;color:#6fd9f7;border:3px solid #6fd9f7;box-sizing:border-box">${safe}`;
    w.once("ready-to-show", () => w.showInactive());
    void w.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(page)}`);
    setTimeout(() => w.destroy(), 3000);
  }
}

// ---- Hava ve haberler: arayüz yalnızca bu kaynakları okuyabilir ----

async function readWorld(address: string): Promise<string> {
  const url = new URL(address);
  if (url.protocol !== "https:" || !WORLD_HOSTS.includes(url.hostname)) throw new Error(t("Bu adres okunamaz."));
  const res = await net.fetch(url.href, { credentials: "omit", signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(t`Kaynak cevap vermedi (${res.status}).`);
  return res.text();
}

// ---- Arayüzle iletişim ----

function trusted(e: IpcMainEvent | IpcMainInvokeEvent): boolean {
  return e.senderFrame?.url.startsWith(`${ORIGIN}/`) ?? false;
}

function handle<A extends unknown[], R>(channel: string, fn: (...args: A) => R): void {
  ipcMain.handle(channel, (e, ...args) => {
    if (!trusted(e)) throw new Error(t("Yetkisiz istek."));
    return fn(...(args as A));
  });
}

/** Klasörün yeri arayüzden gelmez, OBS'in ayarından okunur. */
async function openRecordings(): Promise<ActionResult> {
  const folder = await recordings();
  if (!folder) return { ok: false, message: t("OBS'in kayıt klasörünü bulamadım.") };
  const problem = await shell.openPath(folder);
  return problem ? { ok: false, message: t`Klasör açılamadı: ${problem}` } : { ok: true, message: t("Kayıt klasörü açıldı") };
}

const running = new Map<string, AbortController>();

function registerIpc(): void {
  handle("key:has", async (): Promise<Provider | null> => {
    const c = await getChat();
    return c ? (typeof c === "string" ? "groq" : "claude") : null;
  });
  /** Sorun varsa kullanıcıya gösterilecek metni, yoksa null döndürür. */
  handle("key:set", async (key: string): Promise<string | null> => {
    if (!key) {
      chat = undefined;
      await Promise.all([rm(keyFile("claude"), { force: true }), rm(keyFile("groq"), { force: true })]);
      return null;
    }
    if (!safeStorage.isEncryptionAvailable()) return t("Windows şifreli saklama kullanılamıyor.");
    const candidate = isGroqKey(key) ? key : new Anthropic({ apiKey: key });
    const problem = typeof candidate === "string" ? await groqKeyProblem(candidate) : await keyProblem(candidate);
    if (problem) return problem;
    const of = typeof candidate === "string" ? "groq" : "claude";
    await writeFile(keyFile(of), safeStorage.encryptString(key));
    await rm(keyFile(of === "groq" ? "claude" : "groq"), { force: true });
    chat = candidate;
    return null;
  });
  handle("claude:stream", async (id: string, params: Params) => {
    const c = await getChat();
    if (!c) return { error: { kind: "auth", message: t("Önce Ayarlar'dan bir sohbet anahtarı girin.") } };
    const abort = new AbortController();
    running.set(id, abort);
    try {
      const told = (delta: string) => win?.webContents.send("claude:text", id, delta);
      return { message: typeof c === "string" ? await streamGroq(c, params, told, abort.signal) : await streamMessage(c, params, told, abort.signal) };
    } catch (e) {
      const { kind, message } = toClaudeError(e);
      return { error: { kind, message } };
    } finally {
      running.delete(id);
    }
  });
  handle("claude:abort", (id: string) => running.get(id)?.abort());
  handle("records:load", () => readFile(recordsFile(), "utf8").catch(() => null));
  handle("records:save", saveRecords);
  handle("device:act", (action: DeviceAction) => (action.type === "recordings" ? openRecordings() : isDevice(action) ? devices.act(action) : windows.act(action)));
  handle("activity:watch", (on: boolean, count: boolean) => activity.set(on === true, count === true));
  handle("pc:info", () => pc.read());
  handle("pc:parts", () => pc.parts());
  handle("device:setup", () => devices.setup());
  handle("device:hand", (move: HandMove) => devices.hand(move));
  handle("device:media", (what: "pause" | "resume" | "ready") => devices.media(what));
  handle("device:apps", () => windows.listApps());
  handle("pilot:open", () => pilot.open());
  handle("pilot:close", () => pilot.close());
  handle("pilot:halt", () => pilot.halt());
  handle("pilot:look", (hwnd?: string) => pilot.look(hwnd));
  handle("pilot:focused", (hwnd: string) => pilot.focused(hwnd));
  handle("pilot:run", (hwnd: string, order: Order) => pilot.run(hwnd, order));
  handle("screen:read", (hwnd?: string) => pilot.read(hwnd));
  handle("camera:paper", (jpeg: unknown, turn: unknown, by: unknown) => pilot.paper(jpeg, turn, by));
  handle("upkeep:programs", () => upkeep.programs());
  handle("upkeep:memory", () => upkeep.memory());
  handle("upkeep:startup", () => upkeep.startup());
  handle("upkeep:set-startup", (id: string, on: boolean) => upkeep.setStartup(id, on));
  handle("upkeep:temp", () => upkeep.temp());
  handle("upkeep:clean-temp", () => upkeep.cleanTemp());
  handle("upkeep:bin", () => upkeep.bin());
  handle("upkeep:empty-bin", () => upkeep.emptyBin());
  handle("upkeep:open", (page: "apps" | "startup") => upkeep.open(page));
  handle("files:find", (query: FileQuery) => files.find(query));
  handle("files:open", (id: string) => files.open(id));
  handle("files:reveal", (id: string) => files.reveal(id));
  handle("files:place", (place: Folder) => files.openPlace(place));
  handle("files:plan", (order: FileOrder) => files.plan(order));
  handle("files:apply", (plan: string) => files.apply(plan));
  handle("files:last", () => files.last());
  handle("files:undo", () => files.undo());
  handle("layout:read", () => arranger.read());
  handle("layout:apply", (moves: WindowMove[]) => arranger.apply(moves));
  handle("layout:undo", () => arranger.undo());
  handle("settings:read", () => settings.read());
  handle("settings:set", (change: PcChange) => settings.set(change));
  handle("settings:open", (page: PageName) => settings.open(page));
  handle("clipboard:read", () => copied());
  handle("clipboard:clear", () => clearCopied());
  handle("calendar:names", () => calendars.names());
  handle("calendar:add", (address: string) => calendars.add(address));
  handle("calendar:remove", (index: number) => calendars.remove(index));
  handle("calendar:events", (from: number, to: number) => calendars.events(from, to));
  handle("orb:place", (at: { x: number; y: number } | null) => orb.place(at));
  handle("orb:drag", (step: "start" | "move" | "end") => orb.drag(step));
  handle("orb:show", (on: boolean) => orb.show(on === true));
  handle("orb:left", (from: { x: number; y: number }) => orb.left(from));
  handle("edge:show", (on: boolean) => edge.show(on === true));
  handle("world:get", readWorld);
  handle("screens:list", displays);
  handle("screens:identify", identify);
  handle("window:show", show);
  handle("window:glass", (on: boolean) => win?.setTitleBarOverlay(on === true ? GLASS_BAR : TITLE_BAR));
  handle("screens:laptop", () => screen.getAllDisplays().some((d) => d.internal));
  const store = () => (models ??= new Models(path.join(app.getPath("userData"), "modeller")));
  handle("models:find", (words: string, fresh: boolean) => store().search(String(words), fresh === true));
  handle("models:load", (id: string, asked: string) => store().load(String(id), String(asked)));
  handle("autostart:get", () => app.getLoginItemSettings({ args: HIDDEN }).openAtLogin);
  handle("autostart:set", (on: boolean) => app.setLoginItemSettings({ openAtLogin: on, args: HIDDEN }));
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.setAppUserModelId(APP_ID);
  app.on("second-instance", show);
  app.on("before-quit", () => (quitting = true));
  app.on("will-quit", () => {
    globalShortcut.unregisterAll();
    activity.set(false);
    pilot.close();
    windows.stop();
    devices.close();
    deviceAgent.finish();
  });
  app.on("window-all-closed", () => {});

  void app.whenReady().then(async () => {
    await keepOldRecords().catch(console.error);
    followLang(await readFile(recordsFile(), "utf8").catch(() => null));
    moveAutostart();
    void moveLinks();
    const allowed = new Set(["media", "speaker-selection", "clipboard-sanitized-write", "persistent-storage", "screen-wake-lock"]);
    session.defaultSession.setPermissionRequestHandler((wc, permission, done) =>
      done(wc.getURL().startsWith(`${ORIGIN}/`) && allowed.has(permission)),
    );
    session.defaultSession.setPermissionCheckHandler((_wc, permission, origin) => origin.startsWith(ORIGIN) && allowed.has(permission));
    serveApp();
    registerIpc();
    void devices.leftover().catch(() => {});
    createWindow();
    createTray();
    // Ekran çıkarılınca ya da çözünürlüğü değişince örtü yanlış yerde kalmasın.
    screen.on("display-removed", (_e, d) => {
      dim(String(d.id), 100);
      orb.settle();
    });
    screen.on("display-metrics-changed", (_e, d) => covers.get(String(d.id))?.setBounds(d.bounds));
    globalShortcut.register(HOTKEY, () => win?.webContents.send("talk"));
  });
}
