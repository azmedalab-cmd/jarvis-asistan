import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { statfs } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { findApp, isBrowser, launchable, windowsOf, type OpenWindow } from "../src/core/apps";
import { fold } from "../src/core/text";
import type { ActionResult, DeviceAction, InstalledApp, PcState } from "../src/core/types";
import { parseVolume, safeUrl } from "../src/core/actions";
import { lang, t } from "../src/i18n";

const TIMEOUT_MS = 20_000;
/** Uygulama listesi boş bilgisayarda ~3 sn, işlemci doluyken ~8 sn sürer; açılışta 20 sn'yi aşabiliyor. */
const APPS_MS = 60_000;
/** Bundan eski liste yenilenir; o sırada eldeki liste kullanılır. */
const APPS_OLD_MS = 10 * 60_000;
/** Uygulamanın penceresini bu kadar süre bekler; Discord gibi önce güncelleme penceresi açanlar için uzun. */
const WATCH_MS = 25_000;
/** Cevabı en çok bu kadar geciktirir; pencere daha geç gelirse arka planda taşınır. */
const ANSWER_MS = 4_000;

type Win = OpenWindow & { pid: number };
type Point = { x: number; y: number };
interface Browser {
  name: string;
  exe: string;
  isDefault: boolean;
}

/** Arka planda açık duran tek bir PowerShell yardımcısı; her komutta yeniden başlatmaktan çok daha hızlıdır. */
export class Agent {
  private child?: ChildProcessWithoutNullStreams;
  private nextId = 1;
  private waiting = new Map<number, { resolve(v: any): void; reject(e: Error): void }>();

  private ending = false;

  /** `event`: yardımcının sorulmadan gönderdiği haber (Pilot'ta iki kez Esc). `gone`: yardımcı beklenmedik biçimde kapandı. */
  constructor(private script: string, private event?: (name: string) => void, private gone?: () => void) {}

  private start(): ChildProcessWithoutNullStreams {
    const child = spawn(
      path.join(process.env.SystemRoot ?? "C:\\Windows", "System32\\WindowsPowerShell\\v1.0\\powershell.exe"),
      ["-NoLogo", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", this.script],
      { windowsHide: true },
    );
    readline.createInterface({ input: child.stdout }).on("line", (line) => {
      try {
        const reply = JSON.parse(line);
        if (typeof reply.event === "string") return this.event?.(reply.event);
        const w = this.waiting.get(reply.id);
        this.waiting.delete(reply.id);
        if (reply.ok) w?.resolve(reply.result);
        else w?.reject(new Error(reply.error));
      } catch {
        // JSON olmayan satır: PowerShell'in kendi uyarısı.
      }
    });
    const died = () => {
      if (this.child === child) {
        this.child = undefined;
        if (!this.ending) this.gone?.();
      }
      for (const w of this.waiting.values()) w.reject(new Error(t("Windows yardımcısı kapandı.")));
      this.waiting.clear();
    };
    child.on("exit", died);
    child.on("error", died);
    child.stdin.on("error", () => {});
    return child;
  }

  call<T>(body: Record<string, unknown>, timeout = TIMEOUT_MS): Promise<T> {
    this.child ??= this.start();
    const id = this.nextId++;
    // Yalnızca ASCII gönder: konsol kod sayfasından bağımsız olsun.
    const line = JSON.stringify({ id, body }).replace(/[^\x20-\x7e]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiting.delete(id);
        reject(new Error(t("Windows zamanında cevap vermedi.")));
      }, timeout);
      this.waiting.set(id, {
        resolve: (v) => (clearTimeout(timer), resolve(v)),
        reject: (e) => (clearTimeout(timer), reject(e)),
      });
      this.child!.stdin.write(line + "\n");
    });
  }

  stop(): void {
    this.ending = true;
    this.child?.kill();
  }

  /** Öldürmek yerine girişini kapatır; yardımcı kendi işini toparlayıp çıkar. */
  finish(): void {
    this.ending = true;
    this.child?.stdin.end();
  }
}

const GUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const MEDIA_KEYS: Record<string, number> = { play_pause: 0xb3, next: 0xb0, previous: 0xb1, stop: 0xb2 };

const POWER: { match: RegExp; name: string; plan: string; overlay: string }[] = [
  { match: /yuksek|performans|high|hoch|oyun/, name: "yüksek performans", plan: "8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c", overlay: "ded574b5-45a0-4f42-8737-46345c09c238" },
  { match: /tasarruf|saver|spar|sessiz/, name: "tasarruf", plan: "a1841308-3541-4fab-bc81-f71556f20b4a", overlay: "961cc777-2547-4f9d-8174-7d86181b8a7a" },
  { match: /denge|balance|ausbalanciert|normal/, name: "dengeli", plan: "381b4222-f694-41f0-9685-ff5bb260df2e", overlay: "00000000-0000-0000-0000-000000000000" },
];

// Kullanıcının verdiği ada Türkçe ek uydurma: "2. ekranda" ama "Televizyon üzerinde".
const at = (name = "") => (lang() === "tr" && /ekran$/i.test(name) ? `${name}da` : t`${name} üzerinde`);
const onto = (name = "") => (lang() === "tr" && /ekran$/i.test(name) ? `${name}a` : t`${name} üzerine`);

const ok = (message: string): ActionResult => ({ ok: true, message });
const no = (message: string): ActionResult => ({ ok: false, message });

export class WindowsActions {
  readonly agent: Agent;
  private apps: InstalledApp[] = [];
  private appsAt = 0;
  private reading?: Promise<InstalledApp[]>;
  private lister?: Agent;

  constructor(
    script: string,
    private openExternal: (url: string) => Promise<void>,
    /** Ekranın ortası, gerçek piksel olarak; bağlı değilse `null`. */
    private middleOf: (screen: string) => Point | null,
    private helper: () => Agent = () => new Agent(script),
  ) {
    this.agent = helper();
  }

  stop(): void {
    this.agent.stop();
    this.lister?.stop();
  }

  /**
   * Yardımcı işleri sırayla yapar. Uygulama listesi aynı sırada okununca, açılışta söylenen ilk söz 14 sn bekliyordu;
   * bu yüzden listeyi, okuyup kapanan ayrı bir yardımcı okur.
   */
  async listApps(refresh = false): Promise<InstalledApp[]> {
    if (refresh || !this.apps.length) return this.readApps();
    if (Date.now() - this.appsAt > APPS_OLD_MS) void this.readApps().catch(() => {});
    return this.apps;
  }

  private readApps(): Promise<InstalledApp[]> {
    return (this.reading ??= this.fetchApps().finally(() => (this.reading = undefined)));
  }

  private async fetchApps(): Promise<InstalledApp[]> {
    // Asıl yardımcının birkaç saniyelik hazırlığı da şimdi, listeyle aynı anda başlasın.
    if (!this.apps.length) void this.agent.call({ cmd: "front" }).catch(() => {});
    const lister = (this.lister = this.helper());
    try {
      this.apps = launchable(await lister.call<InstalledApp[]>({ cmd: "apps" }, APPS_MS));
      this.appsAt = Date.now();
      return this.apps;
    } finally {
      lister.stop();
    }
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
        if (!app) return no(t`"${a.name}" bu bilgisayarda bulunamadı.`);
        const url = a.url ? safeUrl(a.url) : null;
        if (a.url && !url) return no(t("Bu bağlantı türü açılamaz."));
        const browser = url && isBrowser(app.name) ? await this.browser(app.name) : undefined;
        if (url && !browser) {
          await this.openExternal(url);
          return ok(t`${app.name} bu siteyle açılamadı; site varsayılan tarayıcıda açıldı.`);
        }
        const what = url ? t`${new URL(url).hostname.replace(/^www\./, "")} ${app.name} içinde` : app.name;
        const start = () => (browser ? this.browse(browser, url!, !!a.screen || !!a.own) : this.agent.call({ cmd: "launch", id: app.id }));
        return this.openOn(what, app.name, a, start);
      }
      case "move_app": {
        const to = a.screen ? this.middleOf(a.screen) : null;
        if (!to) return no(t`${a.screenName ?? t("Bu ekran")} bağlı değil.`);
        const targets = windowsOf(a.name, await this.others());
        if (!targets.length) return no(t`"${a.name}" adında açık bir pencere yok.`);
        const moved = await Promise.all(targets.map((w) => this.move(w, to)));
        return moved.some(Boolean) ? ok(t`${a.name} ${onto(a.screenName)} taşındı.`) : no(t`Windows ${a.name} penceresini taşımaya izin vermedi.`);
      }
      case "close_app": {
        const targets = windowsOf(a.name, await this.others());
        if (!targets.length) return no(t`"${a.name}" adında açık bir pencere yok.`);
        await this.agent.call({ cmd: "close", hwnds: targets.map((w) => w.hwnd) });
        return ok(t`${a.name} için kapatma isteği gönderildi (${targets.length} pencere).`);
      }
      case "open_url": {
        const url = safeUrl(a.url);
        if (!url) return no(t("Bu bağlantı türü açılamaz."));
        const browser = (a.screen || a.own) && url.startsWith("http") ? await this.browser() : undefined;
        if (!browser) {
          await this.openExternal(url);
          return ok(t`Bağlantı açıldı: ${url}`);
        }
        return this.openOn(new URL(url).hostname.replace(/^www\./, ""), browser.name, a, () => this.browse(browser, url, true));
      }
      case "volume": {
        const v = parseVolume(a.value);
        if (!v) return no(t`Ses düzeyi anlaşılamadı: ${a.value}`);
        if (v.kind === "mute") {
          await this.agent.call({ cmd: "setvolume", mute: v.mute });
          return ok(v.mute ? t("Ses kapatıldı.") : t("Ses açıldı."));
        }
        const current = v.kind === "change" ? (await this.agent.call<{ level: number }>({ cmd: "getvolume" })).level * 100 : 0;
        const level = Math.min(100, Math.max(0, Math.round(current + v.amount)));
        await this.agent.call({ cmd: "setvolume", level: level / 100, mute: false });
        return ok(t`Ses düzeyi %${level}.`);
      }
      case "media": {
        const vk = MEDIA_KEYS[a.value];
        if (!vk) return no(t`Bilinmeyen medya komutu: ${a.value}`);
        await this.agent.call({ cmd: "key", vk });
        return ok(t("Medya komutu gönderildi."));
      }
      case "power_plan": {
        const p = POWER.find((x) => x.match.test(fold(a.value)));
        if (!p) return no(t`Bilinmeyen güç planı: ${a.value}`);
        try {
          await this.agent.call({ cmd: "powerplan", plan: p.plan, overlay: p.overlay, balanced: p.name === "dengeli" });
        } catch {
          return no(t("Bu bilgisayar güç planı değiştirmeyi desteklemiyor."));
        }
        return ok(t`Güç planı: ${p.name}.`);
      }
      case "snapshot": {
        const [sound, power, windows] = await Promise.all([
          this.agent.call<{ level: number; mute: boolean }>({ cmd: "getvolume" }),
          this.agent.call<{ plan: string; overlay: string }>({ cmd: "getpower" }).catch(() => ({ plan: "", overlay: "" })),
          this.others(),
        ]);
        const state: PcState = {
          level: Math.round(sound.level * 100),
          mute: sound.mute,
          ...power,
          windows: windows.map(({ hwnd, title, process, description }) => ({ hwnd, title, process, description })),
        };
        return ok(JSON.stringify(state));
      }
      case "restore_power":
        if (!GUID.test(a.plan) || !GUID.test(a.overlay)) return no(t("Eski güç modu bilinmiyor."));
        await this.agent.call({ cmd: "restorepower", plan: a.plan, overlay: a.overlay });
        return ok(t("Güç modu eski hâline döndü."));
      case "close_windows": {
        // Velmor'un kendisi ve masaüstü listede yoktur; yalnızca hâlâ açık olanlar kapanır.
        const open = new Set((await this.others()).map((w) => w.hwnd));
        const hwnds = a.hwnds.filter((h) => open.has(h));
        if (!hwnds.length) return no(t("Kapatılacak pencere yok."));
        await this.agent.call({ cmd: "close", hwnds });
        return ok(t`${hwnds.length} pencere kapatıldı.`);
      }
      case "system":
        return this.system(a.value);
      case "status":
        return ok(await this.status());
      default:
        return no(t("Bilinmeyen komut."));
    }
  }

  /** Velmor'un kendisi, masaüstü ve görev çubuğu dışındaki açık pencereler; en üstteki önce. */
  private async others(): Promise<Win[]> {
    const all = await this.agent.call<Win[]>({ cmd: "windows" });
    return all.filter((w) => w.pid !== process.pid && !(fold(w.process) === "explorer" && /^(program manager|)$/i.test(w.title)));
  }

  private move(w: Win, to: Point): Promise<boolean> {
    return this.agent.call<boolean>({ cmd: "move", hwnd: w.hwnd, ...to }).catch(() => false);
  }

  /** Ad verilmezse varsayılan tarayıcı */
  private async browser(name?: string): Promise<Browser | undefined> {
    const all = await this.agent.call<Browser[]>({ cmd: "browsers" }).catch(() => []);
    return name ? findApp(name, all) : all.find((b) => b.isDefault);
  }

  private browse(browser: Browser, url: string, ownWindow: boolean): Promise<void> {
    return new Promise((resolve, reject) => {
      const child = spawn(browser.exe, [...(ownWindow ? ["--new-window"] : []), url], { detached: true, stdio: "ignore" });
      child.once("error", reject);
      child.once("spawn", () => (child.unref(), resolve()));
    });
  }

  /** Aynı anda kaç pencere bekleniyor; birden fazlaysa yabancı pencereler tahminle taşınmaz. */
  private watching = 0;

  /** Uygulamayı başlatır ve istenmişse açılan pencerelerini seçilen ekrana alır. */
  private async openOn(what: string, app: string, on: { screen?: string; screenName?: string }, start: () => Promise<unknown>): Promise<ActionResult> {
    if (!on.screen) {
      await start();
      return ok(t`${what} açıldı.`);
    }
    const to = this.middleOf(on.screen);
    if (!to) {
      await start();
      return ok(t`${what} açıldı, ama ${on.screenName ?? ""} bağlı değil.`);
    }
    const before = await this.others();
    await start();
    const placed = this.place(app, before, to);
    const soon = await Promise.race([placed.first, new Promise<undefined>((r) => setTimeout(r, ANSWER_MS))]);
    if (soon === false) return ok(t`${what} açıldı, ama Windows penceresini taşımaya izin vermedi.`);
    return ok(soon ? t`${what} ${at(on.screenName)} açıldı.` : t`${what} açılıyor; penceresi gelince ${onto(on.screenName)} alacağım.`);
  }

  /** Pencereleri izler ve her birini bir kez taşır; `first` ilk pencere taşınınca sonuçlanır. */
  private place(app: string, before: Win[], to: Point): { first: Promise<boolean> } {
    const known = new Set(before.map((w) => w.hwnd));
    const processes = new Set(before.map((w) => w.pid));
    const done = new Set<string>();
    let report: (moved: boolean) => void = () => {};
    const first = new Promise<boolean>((r) => (report = r));
    const started = Date.now();
    this.watching++;
    const look = async (): Promise<void> => {
      const age = Date.now() - started;
      const now = await this.others().catch((): Win[] => []);
      const fresh = now.filter((w) => !known.has(w.hwnd));
      let targets = windowsOf(app, fresh);
      // Zaten açıksa yeni pencere gelmez, eskisi öne çıkar: en üsttekini taşı.
      if (!targets.length && !done.size && age > 2_000) targets = windowsOf(app, now).slice(0, 1);
      // Penceresinin adı uygulamanınkine benzemeyenler (oyunlar): yeni başlayan sürecin penceresi.
      if (!targets.length && !done.size && age > 3_000 && this.watching === 1) targets = fresh.filter((w) => !processes.has(w.pid));
      for (const w of targets) {
        if (done.has(w.hwnd)) continue;
        done.add(w.hwnd);
        report(await this.move(w, to));
      }
      if (Date.now() - started < WATCH_MS) setTimeout(() => void look(), 400);
      else this.watching--;
    };
    void look();
    return { first };
  }

  private async system(value: string): Promise<ActionResult> {
    const shutdown = (...args: string[]) =>
      new Promise<ActionResult>((resolve) => {
        const p = spawn("shutdown.exe", args, { windowsHide: true });
        p.on("error", (e) => resolve(no(e.message)));
        p.on("exit", (code) => resolve(code === 0 ? ok(t("Tamam. 15 saniye içinde iptal edilebilir.")) : no(t("Windows isteği reddetti."))));
      });
    switch (value) {
      case "lock":
        await this.agent.call({ cmd: "lock" });
        return ok(t("Bilgisayar kilitlendi."));
      case "sleep":
        // Uyku çağrısı bilgisayar uyanınca döner; bekleme.
        void this.agent.call({ cmd: "sleep" }).catch(() => {});
        return ok(t("Bilgisayar uyku moduna geçiyor."));
      case "shutdown":
        return shutdown("/s", "/t", "15");
      case "restart":
        return shutdown("/r", "/t", "15");
      case "cancel_shutdown": {
        const r = await shutdown("/a");
        return r.ok ? ok(t("Kapatma iptal edildi.")) : no(t("İptal edilecek bir kapatma yok."));
      }
      default:
        return no(t("Bilinmeyen sistem komutu."));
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
