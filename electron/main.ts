import Anthropic from "@anthropic-ai/sdk";
import { app, BrowserWindow, globalShortcut, ipcMain, Menu, nativeImage, net, protocol, safeStorage, session, shell, Tray } from "electron";
import type { IpcMainEvent, IpcMainInvokeEvent } from "electron";
import { readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { keyProblem, streamMessage, toClaudeError, type Params } from "../src/core/claude";
import { safeUrl } from "../src/core/actions";
import type { DeviceAction } from "../src/core/types";
import { WindowsActions } from "./windows";

const ORIGIN = "app://jarvis";
const HOTKEY = "Control+Alt+J";
const WEB_ROOT = path.join(__dirname, "../dist");

// Sesin arka plandayken de algılanması için.
app.commandLine.appendSwitch("disable-background-timer-throttling");
app.commandLine.appendSwitch("disable-renderer-backgrounding");

protocol.registerSchemesAsPrivileged([
  { scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } },
]);

let win: BrowserWindow | undefined;
let tray: Tray | undefined;
let quitting = false;
// Paketli uygulamada .ps1 dosyası asar arşivinin dışında durmalıdır; PowerShell arşivin içini okuyamaz.
const agentScript = path.join(__dirname, "agent.ps1").replace("app.asar" + path.sep, "app.asar.unpacked" + path.sep);
const windows = new WindowsActions(agentScript, (url) => shell.openExternal(url));

const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval' blob:",
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "media-src 'self' blob:",
  "connect-src 'self' blob: data: https://huggingface.co https://*.huggingface.co https://*.hf.co",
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

function createWindow(): void {
  win = new BrowserWindow({
    width: 1120,
    height: 740,
    minWidth: 380,
    minHeight: 560,
    show: false,
    backgroundColor: "#070c13",
    title: "JARVIS",
    icon: path.join(WEB_ROOT, "icons/icon-256.png"),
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
    win?.hide();
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    const safe = safeUrl(url);
    if (safe) void shell.openExternal(safe);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  void win.loadURL(`${ORIGIN}/index.html`);
}

function createTray(): void {
  tray = new Tray(nativeImage.createFromPath(path.join(WEB_ROOT, "icons/icon-256.png")).resize({ width: 16, height: 16 }));
  tray.setToolTip("JARVIS");
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: "Aç", click: show },
      { label: "Konuş", accelerator: HOTKEY, click: () => win?.webContents.send("talk") },
      { type: "separator" },
      {
        label: "Tamamen kapat",
        click: () => {
          quitting = true;
          app.quit();
        },
      },
    ]),
  );
  tray.on("click", show);
}

// ---- API anahtarı: Windows hesabına bağlı şifreleme (DPAPI) ile saklanır, arayüze hiç verilmez ----

const keyFile = () => path.join(app.getPath("userData"), "anthropic.key");
let client: Anthropic | undefined;

async function getClient(): Promise<Anthropic | undefined> {
  if (client) return client;
  try {
    client = new Anthropic({ apiKey: safeStorage.decryptString(await readFile(keyFile())) });
  } catch {
    // Anahtar yok ya da başka bir Windows hesabına ait.
  }
  return client;
}

// ---- Arayüzle iletişim ----

function trusted(e: IpcMainEvent | IpcMainInvokeEvent): boolean {
  return e.senderFrame?.url.startsWith(`${ORIGIN}/`) ?? false;
}

function handle<A extends unknown[], R>(channel: string, fn: (...args: A) => R): void {
  ipcMain.handle(channel, (e, ...args) => {
    if (!trusted(e)) throw new Error("Yetkisiz istek.");
    return fn(...(args as A));
  });
}

const running = new Map<string, AbortController>();

function registerIpc(): void {
  handle("key:has", async () => !!(await getClient()));
  /** Sorun varsa kullanıcıya gösterilecek metni, yoksa null döndürür. */
  handle("key:set", async (key: string): Promise<string | null> => {
    if (!key) {
      client = undefined;
      await rm(keyFile(), { force: true });
      return null;
    }
    if (!safeStorage.isEncryptionAvailable()) return "Windows şifreli saklama kullanılamıyor.";
    const candidate = new Anthropic({ apiKey: key });
    const problem = await keyProblem(candidate);
    if (problem) return problem;
    await writeFile(keyFile(), safeStorage.encryptString(key));
    client = candidate;
    return null;
  });
  handle("claude:stream", async (id: string, params: Params) => {
    const c = await getClient();
    if (!c) return { error: { kind: "auth", message: "Önce Claude API anahtarını girin." } };
    const abort = new AbortController();
    running.set(id, abort);
    try {
      return { message: await streamMessage(c, params, (delta) => win?.webContents.send("claude:text", id, delta), abort.signal) };
    } catch (e) {
      const { kind, message } = toClaudeError(e);
      return { error: { kind, message } };
    } finally {
      running.delete(id);
    }
  });
  handle("claude:abort", (id: string) => running.get(id)?.abort());
  handle("device:act", (action: DeviceAction) => windows.act(action));
  handle("device:apps", () => windows.listApps());
  handle("window:show", show);
  handle("autostart:get", () => app.getLoginItemSettings({ args: ["--hidden"] }).openAtLogin);
  handle("autostart:set", (on: boolean) => app.setLoginItemSettings({ openAtLogin: on, args: ["--hidden"] }));
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.setAppUserModelId("com.jarvis.asistan");
  app.on("second-instance", show);
  app.on("before-quit", () => (quitting = true));
  app.on("will-quit", () => {
    globalShortcut.unregisterAll();
    windows.stop();
  });
  app.on("window-all-closed", () => {});

  void app.whenReady().then(() => {
    const allowed = new Set(["media", "speaker-selection", "clipboard-sanitized-write", "persistent-storage"]);
    session.defaultSession.setPermissionRequestHandler((wc, permission, done) =>
      done(wc.getURL().startsWith(`${ORIGIN}/`) && allowed.has(permission)),
    );
    session.defaultSession.setPermissionCheckHandler((_wc, permission, origin) => origin.startsWith(ORIGIN) && allowed.has(permission));
    serveApp();
    registerIpc();
    createWindow();
    createTray();
    globalShortcut.register(HOTKEY, () => win?.webContents.send("talk"));
  });
}
