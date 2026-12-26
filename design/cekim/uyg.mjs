// Derlenmiş uygulamayı ayrı profille, sessiz ve sahte kamerayla açar, senaryoyu çalıştırır, yalnızca kendi açtığını kapatır.
// Önce: npm run build
// README resimleri: node design/cekim/uyg.mjs . design/cekim/readme.mjs --use-file-for-fake-video-capture=SQUAT.mjpeg
// Resimler ve geçici profil release/deneme içine yazılır (git'e girmez).
import { spawn, execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import path from "node:path"; import { createRequire } from "node:module"; import { pathToFileURL } from "node:url";
const [root, plan] = process.argv.slice(2).map((x) => path.resolve(x)); const sp = path.join(path.resolve(process.argv[2]), "release/deneme");
// Başka ajanın deneme penceresi açıksa kapanması beklenir (en çok 8 dakika).
const others = () => execFileSync("powershell", ["-NoProfile", "-Command", "@(Get-CimInstance Win32_Process -Filter \"Name='electron.exe'\" | Where-Object { $_.CommandLine -notmatch '--type=' }).Count"]).toString().trim();
for (let i = 0; others() !== "0"; i++) { if (i > 180) { console.log("başka deneme penceresi açık, bekleme bitti"); process.exit(2); } await new Promise((r) => setTimeout(r, 10000)); }
const profile = (mkdirSync(path.join(root, "release/deneme"), { recursive: true }), mkdtempSync(path.join(root, "release/deneme/profil-")));
const child = spawn(createRequire(import.meta.url)("electron"), [root, `--user-data-dir=${profile}`, "--remote-debugging-port=0", "--mute-audio", "--use-fake-device-for-media-stream", ...process.argv.slice(4)], { stdio: ["ignore", "pipe", "pipe"] });
const wait = (ms) => new Promise((r) => setTimeout(r, ms)); let log = "";
child.stderr.on("data", (d) => (log += d)); child.stdout.on("data", (d) => (log += d));
const stop = () => { try { execFileSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" }); } catch {} };
const guard = setTimeout(() => { console.log("zaman doldu", log.slice(-400)); stop(); process.exit(1); }, Number(process.env.SURE ?? 110) * 1000);
try {
  let port, page;
  for (let i = 0; i < 150 && !(port = /ws:\/\/127\.0\.0\.1:(\d+)/.exec(log)?.[1]); i++) await wait(200);
  for (let i = 0; i < 80 && !page; i++) { page = (await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).catch(() => [])).find((t) => t.type === "page" && /index\.html|\/$/.test(t.url.split("?")[0]) && !t.url.includes("kure")); if (!page) await wait(250); }
  const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  let id = 0; const open = new Map(), errors = [];
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { open.get(d.id)?.(d.result ?? { error: d.error }); open.delete(d.id); } else if (d.method === "Runtime.exceptionThrown") errors.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text); else if (d.method === "Log.entryAdded" && d.params.entry.level === "error") errors.push(d.params.entry.text); };
  const send = (method, params = {}) => new Promise((r) => { open.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const run = async (expression) => { const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) console.log("sayfa hatası", r.exceptionDetails.exception?.description); return r.result?.value; };
  const shot = async (name) => writeFileSync(path.join(sp, name + ".png"), Buffer.from((await send("Page.captureScreenshot", { format: "png" })).data, "base64"));
  const click = (q) => run(`(()=>{const e=document.querySelector(${JSON.stringify(q)});e?.click();return !!e})()`);
  const size = (width, height, mobile = false) => width ? send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile }) : send("Emulation.clearDeviceMetricsOverride");
  await send("Runtime.enable"); await send("Log.enable"); await send("Page.enable");
  await wait(2500);
  await (await import(pathToFileURL(path.resolve(sp, plan)))).default({ run, shot, click, size, wait, send, port });
  console.log("hatalar", JSON.stringify(errors));
} catch (e) { console.log("deneme hatası", e, log.slice(-600)); }
clearTimeout(guard); stop(); await wait(500); try { rmSync(profile, { recursive: true, force: true }); } catch {} process.exit(0);
