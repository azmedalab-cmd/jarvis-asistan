import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { statfs } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { findApp, launchable, windowsOf, type OpenWindow } from "../src/core/apps";
import { fold } from "../src/core/text";
import type { ActionResult, DeviceAction, InstalledApp } from "../src/core/types";
import { parseVolume, safeUrl } from "../src/core/actions";

const TIMEOUT_MS = 20_000;

/** Arka planda açık duran tek bir PowerShell yardımcısı; her komutta yeniden başlatmaktan çok daha hızlıdır. */
class Agent {
  private child?: ChildProcessWithoutNullStreams;
  private nextId = 1;
  private waiting = new Map<number, { resolve(v: any): void; reject(e: Error): void }>();

  constructor(private script: string) {}

  private start(): ChildProcessWithoutNullStreams {
    const child = spawn(
      path.join(process.env.SystemRoot ?? "C:\\Windows", "System32\\WindowsPowerShell\\v1.0\\powershell.exe"),
      ["-NoLogo", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", this.script],
      { windowsHide: true },
    );
    readline.createInterface({ input: child.stdout }).on("line", (line) => {
      try {
        const reply = JSON.parse(line);
        const w = this.waiting.get(reply.id);
        this.waiting.delete(reply.id);
        if (reply.ok) w?.resolve(reply.result);
        else w?.reject(new Error(reply.error));
      } catch {
        // JSON olmayan satır: PowerShell'in kendi uyarısı.
      }
    });
    const died = () => {
      if (this.child === child) this.child = undefined;
      for (const w of this.waiting.values()) w.reject(new Error("Windows yardımcısı kapandı."));
      this.waiting.clear();
    };
    child.on("exit", died);
    child.on("error", died);
    child.stdin.on("error", () => {});
    return child;
  }

  call<T>(body: Record<string, unknown>): Promise<T> {
    this.child ??= this.start();
    const id = this.nextId++;
    // Yalnızca ASCII gönder: konsol kod sayfasından bağımsız olsun.
    const line = JSON.stringify({ id, body }).replace(/[^\x20-\x7e]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiting.delete(id);
        reject(new Error("Windows zamanında cevap vermedi."));
      }, TIMEOUT_MS);
      this.waiting.set(id, {
        resolve: (v) => (clearTimeout(timer), resolve(v)),
        reject: (e) => (clearTimeout(timer), reject(e)),
      });
      this.child!.stdin.write(line + "\n");
    });
  }

  stop(): void {
    this.child?.kill();
  }
}

const MEDIA_KEYS: Record<string, number> = { play_pause: 0xb3, next: 0xb0, previous: 0xb1, stop: 0xb2 };

const POWER: { match: RegExp; name: string; plan: string; overlay: string }[] = [
  { match: /yuksek|performans|high|hoch|oyun/, name: "yüksek performans", plan: "8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c", overlay: "ded574b5-45a0-4f42-8737-46345c09c238" },
  { match: /tasarruf|saver|spar|sessiz/, name: "tasarruf", plan: "a1841308-3541-4fab-bc81-f71556f20b4a", overlay: "961cc777-2547-4f9d-8174-7d86181b8a7a" },
  { match: /denge|balance|ausbalanciert|normal/, name: "dengeli", plan: "381b4222-f694-41f0-9685-ff5bb260df2e", overlay: "00000000-0000-0000-0000-000000000000" },
];

const ok = (message: string): ActionResult => ({ ok: true, message });
const no = (message: string): ActionResult => ({ ok: false, message });

export class WindowsActions {
  private agent: Agent;
  private apps: InstalledApp[] = [];
  private appsAt = 0;

  constructor(
    script: string,
    private openExternal: (url: string) => Promise<void>,
  ) {
    this.agent = new Agent(script);
  }

  stop(): void {
    this.agent.stop();
  }

  async listApps(refresh = false): Promise<InstalledApp[]> {
    if (refresh || !this.apps.length || Date.now() - this.appsAt > 10 * 60_000) {
      this.apps = launchable(await this.agent.call<InstalledApp[]>({ cmd: "apps" }));
      this.appsAt = Date.now();
    }
    return this.apps;
  }

  async act(a: DeviceAction): Promise<ActionResult> {
    try {
      return await this.run(a);
    } catch (e) {
      return no(e instanceof Error ? e.message : String(e));
    }
  }

  private async run(a: DeviceAction): Promise<ActionResult> {
    switch (a.type) {
      case "open_app": {
        const app = findApp(a.name, await this.listApps()) ?? findApp(a.name, await this.listApps(true));
        if (!app) return no(`"${a.name}" bu bilgisayarda bulunamadı.`);
        await this.agent.call({ cmd: "launch", id: app.id });
        return ok(`${app.name} açıldı.`);
      }
      case "close_app": {
        const own = process.pid;
        const windows = (await this.agent.call<(OpenWindow & { pid: number })[]>({ cmd: "windows" })).filter(
          // Kendini, masaüstünü ve görev çubuğunu asla kapatma.
          (w) => w.pid !== own && !(fold(w.process) === "explorer" && /^(program manager|)$/i.test(w.title)),
        );
        const targets = windowsOf(a.name, windows);
        if (!targets.length) return no(`"${a.name}" adında açık bir pencere yok.`);
        await this.agent.call({ cmd: "close", hwnds: targets.map((w) => w.hwnd) });
        return ok(`${a.name} için kapatma isteği gönderildi (${targets.length} pencere).`);
      }
      case "open_url": {
        const url = safeUrl(a.url);
        if (!url) return no("Bu bağlantı türü açılamaz.");
        await this.openExternal(url);
        return ok(`Bağlantı açıldı: ${url}`);
      }
      case "volume": {
        const v = parseVolume(a.value);
        if (!v) return no(`Ses düzeyi anlaşılamadı: ${a.value}`);
        if (v.kind === "mute") {
          await this.agent.call({ cmd: "setvolume", mute: v.mute });
          return ok(v.mute ? "Ses kapatıldı." : "Ses açıldı.");
        }
        const current = v.kind === "change" ? (await this.agent.call<{ level: number }>({ cmd: "getvolume" })).level * 100 : 0;
        const level = Math.min(100, Math.max(0, Math.round(current + v.amount)));
        await this.agent.call({ cmd: "setvolume", level: level / 100, mute: false });
        return ok(`Ses düzeyi %${level}.`);
      }
      case "media": {
        const vk = MEDIA_KEYS[a.value];
        if (!vk) return no(`Bilinmeyen medya komutu: ${a.value}`);
        await this.agent.call({ cmd: "key", vk });
        return ok("Medya komutu gönderildi.");
      }
      case "power_plan": {
        const p = POWER.find((x) => x.match.test(fold(a.value)));
        if (!p) return no(`Bilinmeyen güç planı: ${a.value}`);
        try {
          await this.agent.call({ cmd: "powerplan", plan: p.plan, overlay: p.overlay, balanced: p.name === "dengeli" });
        } catch {
          return no("Bu bilgisayar güç planı değiştirmeyi desteklemiyor.");
        }
        return ok(`Güç planı: ${p.name}.`);
      }
      case "system":
        return this.system(a.value);
      case "status":
        return ok(await this.status());
    }
  }

  private async system(value: string): Promise<ActionResult> {
    const shutdown = (...args: string[]) =>
      new Promise<ActionResult>((resolve) => {
        const p = spawn("shutdown.exe", args, { windowsHide: true });
        p.on("error", (e) => resolve(no(e.message)));
        p.on("exit", (code) => resolve(code === 0 ? ok("Tamam. 15 saniye içinde iptal edilebilir.") : no("Windows isteği reddetti.")));
      });
    switch (value) {
      case "lock":
        await this.agent.call({ cmd: "lock" });
        return ok("Bilgisayar kilitlendi.");
      case "sleep":
        // Uyku çağrısı bilgisayar uyanınca döner; bekleme.
        void this.agent.call({ cmd: "sleep" }).catch(() => {});
        return ok("Bilgisayar uyku moduna geçiyor.");
      case "shutdown":
        return shutdown("/s", "/t", "15");
      case "restart":
        return shutdown("/r", "/t", "15");
      case "cancel_shutdown": {
        const r = await shutdown("/a");
        return r.ok ? ok("Kapatma iptal edildi.") : no("İptal edilecek bir kapatma yok.");
      }
      default:
        return no("Bilinmeyen sistem komutu.");
    }
  }

  private async status(): Promise<string> {
    const cpu = () => os.cpus().reduce((s, c) => ({ idle: s.idle + c.times.idle, all: s.all + Object.values(c.times).reduce((x, y) => x + y, 0) }), { idle: 0, all: 0 });
    const a = cpu();
    const [battery, disk] = await Promise.all([
      this.agent.call<{ percent: number; charging: boolean } | null>({ cmd: "battery" }).catch(() => null),
      statfs("C:\\"),
      new Promise((r) => setTimeout(r, 500)),
    ]);
    const b = cpu();
    const gb = (n: number) => Math.round(n / 1e8) / 10;
    return JSON.stringify({
      pil: battery ? `%${battery.percent}${battery.charging ? ", prize takılı" : ""}` : "yok",
      islemci: `%${Math.round(100 * (1 - (b.idle - a.idle) / Math.max(1, b.all - a.all)))}`,
      bellek: `${gb(os.totalmem() - os.freemem())} / ${gb(os.totalmem())} GB dolu`,
      c_diski_bos: `${gb(disk.bavail * disk.bsize)} GB`,
      acik_kalma: `${Math.round(os.uptime() / 3600)} saat`,
    });
  }
}
