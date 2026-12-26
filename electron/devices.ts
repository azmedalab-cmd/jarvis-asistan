import { spawn } from "node:child_process";
import { existsSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { INPUTS, findOutput, outputTitle, parseColor, parseInput, parseLevel, type Setup, type SoundOutput } from "../src/core/devices";
import type { ActionResult, DeviceAction, DeviceState, DeviceStep } from "../src/core/types";
import { recording } from "./obs";
import type { Agent } from "./windows";
import { t } from "../src/i18n";
import { mark } from "../src/i18n/mark";

/** Ekranın ortası gerçek piksel olarak; dahili ekranın parlaklığı başka yoldan değişir. */
export interface Panel {
  id: string;
  x: number;
  y: number;
  internal: boolean;
}

/** Kameradaki elin isteği. `x` ve `y` ekranın içindeki yer (0-1). */
export interface HandMove {
  screen?: string;
  x?: number;
  y?: number;
  button?: "down" | "up" | "right";
  wheel?: number;
  /** 1 yakınlaştırır, -1 uzaklaştırır (Ctrl + tekerlek) */
  zoom?: number;
  /** KEYS içindeki ad */
  key?: string;
  /** İmleç, ok yerine küçük daire olsun: 0 parmaklar açık, 1 birleşik. Yoksa ok geri gelir. */
  near?: number;
}

/** Gerçek fare ya da klavye kullanıldıktan sonra elin beklediği süre */
const HANDS_REST_MS = 1500;
/** El hareketlerinin basabildiği tuşlar ve kısayollar; bu listede olmayan hiçbir tuşa basılmaz. */
const KEYS: Record<string, number[]> = {
  play_pause: [0xb3], next: [0xb0], previous: [0xb1], volume_up: [0xaf], volume_down: [0xae], mute: [0xad],
  switch_window: [0x12, 0x09], task_view: [0x5b, 0x09], desktop: [0x5b, 0x44], screenshot: [0x5b, 0x2c],
  back: [0xa6], forward: [0xa7], slide_next: [0x27], slide_previous: [0x25], fullscreen: [0x7a], escape: [0x1b],
};

/** none: çalan ya da sürdürülecek bir şey yok · unknown: Windows ne çaldığını söylemedi */
export type MediaResult = "done" | "none" | "unknown";

type Device = Extract<DeviceAction, { type: DeviceStep }>;
type AskState = Extract<DeviceAction, { type: "device_state" }>;

const ok = (message: string): ActionResult => ({ ok: true, message });
const no = (message: string): ActionResult => ({ ok: false, message });
/** PowerShell tek elemanlı listeyi liste olmadan, boş listeyi `null` olarak gönderir. */
const list = <T>(x: T | T[] | null | undefined): T[] => (Array.isArray(x) ? x : x === null || x === undefined ? [] : [x]);

export function isDevice(a: DeviceAction): a is Device | AskState {
  return ["device_state", "brightness", "screens", "screen_input", "audio_output", "mic", "obs", "mouse_light"].includes(a.type);
}

const HOLD_MS = 10_000;

export class DeviceActions {
  /** Kendi parlaklığını değiştirtmeyen ekranlar: görüntüyü Velmor karartır. */
  private dimmed = new Map<string, number>();
  /** Parlaklık istekleri sırayla uygulanır; ekranlar yavaş cevap verir. */
  private turn: Promise<unknown> = Promise.resolve();
  private holding?: ReturnType<typeof setInterval>;
  /** Elin dairesi görünüyor olabilir */
  private ring = false;
  /** Son durdurulan programlar ("key": Windows söylemedi, tuşa basıldı) ve bilinen son durum */
  private paused?: string[] | "key" | undefined;
  private playing?: boolean | undefined;
  private mediaTurn: Promise<unknown> = Promise.resolve();
  private marked = false;

  constructor(
    private agent: Agent,
    private panels: () => Panel[],
    /** Ekranın görüntüsünü karartır; 100 normaldir. */
    private dim: (screen: string, level: number) => void,
    private point: (screen: string | undefined, x: number, y: number) => { x: number; y: number } | null,
    /** OBS ayarlarının durduğu klasör (%APPDATA%) */
    private appData: string,
    /** Bu dosya, daire ilk göründüğünden Velmor kapanana kadar durur; açılışta duruyorsa Velmor çökmüştür. */
    private marker?: string,
  ) {}

  async act(a: Device | AskState): Promise<ActionResult> {
    try {
      if (a.type === "device_state") return ok(JSON.stringify(await this.state(a.of)));
      return await this.run(a);
    } catch (e) {
      return no(e instanceof Error ? e.message : String(e));
    }
  }

  async setup(): Promise<Setup> {
    const [outputs, zones] = await Promise.all([this.outputs().catch(() => []), this.agent.call<number>({ cmd: "lights" }).catch(() => 0)]);
    return { outputs, light: zones > 0 };
  }

  /** Eli uygular ve gerçek farenin ya da klavyenin kaç ms'dir boş durduğunu döndürür. */
  async hand(m: HandMove): Promise<number> {
    const inside = (n: unknown): n is number => typeof n === "number" && n >= 0 && n <= 1;
    const at = inside(m.x) && inside(m.y) ? this.point(m.screen, m.x, m.y) : null;
    const wheel = typeof m.wheel === "number" && Number.isFinite(m.wheel) ? Math.round(Math.max(-600, Math.min(600, m.wheel))) : 0;
    this.ring = inside(m.near);
    if (m.key === "play_pause" && this.playing !== undefined) this.playing = !this.playing;
    if (this.ring && !this.marked && this.marker) {
      this.marked = true;
      this.mark(() => writeFileSync(this.marker!, ""));
    }
    return this.agent.call<number>({
      cmd: "pointer",
      rest: HANDS_REST_MS,
      ...(at ?? {}),
      ...((m.button === "down" || m.button === "up" || m.button === "right") && { button: m.button }),
      ...(wheel && { wheel }),
      ...((m.zoom === 1 || m.zoom === -1) && { zoom: m.zoom }),
      ...(m.key && Object.hasOwn(KEYS, m.key) && { vk: KEYS[m.key] }),
      ...(inside(m.near) && { near: m.near }),
    });
  }

  /**
   * Çalanı gerçekten durdurur; "resume" yalnızca son durdurduğunu sürdürür, "ready" yalnızca bakar (ilk bakış yavaştır).
   * Medya tuşu aç/kapa olduğundan çalmayan müziği başlatabilir; ona yalnızca Windows ne çaldığını söylemiyorsa ve çaldığı
   * bilinen son durumsa basılır.
   */
  media(what: "pause" | "resume" | "ready"): Promise<MediaResult> {
    // Çabuk açılan yumruk, durdurmanın bitmesini bekler; yoksa neyi sürdüreceğini bilmez.
    const work = this.mediaTurn.then(() => this.play(what));
    this.mediaTurn = work.catch(() => {});
    return work;
  }
  private async play(what: "pause" | "resume" | "ready"): Promise<MediaResult> {
    const { paused } = this;
    if (what === "resume" && !paused) return "none";
    try {
      if (what === "resume" && paused === "key") throw new Error("key");
      const apps = list((await this.agent.call<{ apps: string[] | string | null }>({ cmd: "media", do: what, ...(what === "resume" && { apps: paused }) })).apps);
      this.playing = what !== "pause" && apps.length > 0;
      // Bir şey çalmazken yapılan ikinci yumruk, ilkinin neyi durdurduğunu unutturmaz.
      if (what === "resume") this.paused = undefined;
      else if (what === "pause" && apps.length) this.paused = apps;
      return apps.length ? "done" : "none";
    } catch {
      if (what === "ready" || (what === "pause" && !this.playing)) return this.playing === false ? "none" : "unknown";
      await this.agent.call<number>({ cmd: "pointer", rest: 0, vk: KEYS["play_pause"] });
      this.playing = what === "resume";
      this.paused = this.playing ? undefined : "key";
      return "done";
    }
  }

  /** Yardımcı, daire görünürken kapandı. Oku asıl `cursor.ps1` geri getirir; o da kapatılmışsa burası. */
  recover(): void {
    if (this.ring) void this.agent.call({ cmd: "arrow" }).catch(() => {});
    this.ring = false;
  }

  /** Yardımcı ve `cursor.ps1` birlikte öldürüldüyse daire masaüstünde kalır; sonraki açılışta ok geri yüklenir. */
  async leftover(): Promise<void> {
    if (!this.marker || !existsSync(this.marker)) return;
    await this.agent.call({ cmd: "arrow", left: true });
    if (!this.marked) this.mark(() => rmSync(this.marker!, { force: true }));
  }

  /** Velmor kapanıyor; oku yardımcı kendisi geri getirir. */
  close(): void {
    if (this.marked) this.mark(() => rmSync(this.marker!, { force: true }));
  }

  private mark(change: () => void): void {
    try {
      change();
    } catch {
      // Yazılamayan işaret yalnızca bu ek güvenceyi kaldırır.
    }
  }

  private async outputs(): Promise<SoundOutput[]> {
    return list(await this.agent.call<SoundOutput[]>({ cmd: "outputs" }));
  }

  /** "Modu bitir" için şu anki değerler; okunamayan cihaz atlanır. */
  private async state(of: DeviceStep[]): Promise<DeviceState> {
    const read = <T>(step: DeviceStep, get: () => Promise<T>) => (of.includes(step) ? get().catch(() => undefined) : undefined);
    const [levels, outputs, mic] = await Promise.all([
      read("brightness", () => this.turn.then(() => this.agent.call<{ id: string; level?: number }>({ cmd: "brightness", screens: this.panels() })).then(list)),
      read("audio_output", () => this.outputs()),
      read("mic", () => this.agent.call<{ mute: boolean }>({ cmd: "mic" })),
    ]);
    const output = outputs?.find((o) => o.current)?.name;
    return {
      ...(levels && {
        brightness: this.panels().flatMap(({ id }) => {
          // Görüntüyü Velmor karartıyorsa ekranın kendi değeri değil, karartma geçerlidir. Hiç okunamıyorsa ekran tam parlaktır.
          const level = this.dimmed.get(id) ?? levels.find((x) => x.id === id)?.level ?? 100;
          return [{ screen: id, level }];
        }),
      }),
      ...(output && { output }),
      ...(mic && { mic: mic.mute }),
    };
  }

  private async run(a: Device): Promise<ActionResult> {
    switch (a.type) {
      case "brightness":
        return this.brightness(a);
      case "screens":
        if (a.value === "on") {
          // Ekranlar herhangi bir fare hareketiyle uyanır; imleç yerinde kalır.
          await this.agent.call({ cmd: "wake" });
          return ok(t("Ekranlar açık."));
        }
        // Komutu yazdıran tuşun bırakılması ekranları hemen geri açmasın.
        setTimeout(() => void this.agent.call({ cmd: "screensoff" }).catch(() => {}), 1200);
        return ok(t("Ekranlar kapanıyor. Fareyi oynatınca açılır."));
      case "screen_input":
        return this.input(a);
      case "audio_output": {
        const outputs = await this.outputs();
        const hit = findOutput(a.value, outputs);
        const ready = outputs.filter((o) => o.connected).map((o) => outputTitle(o.name));
        if (!hit) return no(t`“${a.value}” diye bir ses çıkışı bulamadım. Bağlı olanlar: ${ready.join(", ") || "yok"}.`);
        if (!hit.connected) return no(t`${outputTitle(hit.name)} şu an bağlı değil. Açıp bilgisayara bağlayın, sonra tekrar deneyin.`);
        await this.agent.call({ cmd: "setoutput", id: hit.id });
        return ok(t`Ses artık şuradan geliyor: ${outputTitle(hit.name)}.`);
      }
      case "mic": {
        const mute = a.value === "mute";
        const now = await this.agent.call<{ mute: boolean }>({ cmd: "mic", mute });
        if (now.mute !== mute) return no(t("Windows mikrofonu değiştirmeme izin vermedi."));
        return ok(mute ? t("Mikrofon bütün uygulamalarda kapalı. Ben de duyamam; açmak için “mikrofonu aç” yazın.") : t("Mikrofon açık."));
      }
      case "obs":
        return this.obs(a.value === "stop");
      case "mouse_light": {
        clearInterval(this.holding);
        if (a.value === "normal") return (await this.agent.call<boolean>({ cmd: "freelight" })) ? ok(t("Fare ışığı kendi rengine döndü.")) : no(t("Işığı değişebilen bir Logitech fare bulamadım."));
        const color = parseColor(a.value);
        if (!color) return no(t`Bu rengi bilmiyorum: ${a.value}`);
        const [r, g, b] = color.rgb;
        if (!(await this.agent.call<number>({ cmd: "light", r, g, b }))) return no(t("Işığı değişebilen bir Logitech fare bulamadım."));
        this.hold();
        return ok(r + g + b ? t`Fare ışığı ${color.name}.` : t("Fare ışığı kapalı."));
      }
      case "camera":
        return no(t("Kamera yalnızca Velmor'un penceresinden yönetilir."));
    }
  }

  /** Fare bir süre sonra eski rengine dönebiliyor; seçilen renk ara sıra kontrol edilir. */
  private hold(): void {
    clearInterval(this.holding);
    const timer = setInterval(() => {
      void this.agent.call<boolean>({ cmd: "holdlight" }).then((on) => !on && clearInterval(timer), () => {});
    }, HOLD_MS);
    this.holding = timer;
  }

  private async brightness(a: Device): Promise<ActionResult> {
    const v = parseLevel(a.value);
    if (!v) return no(t`Parlaklık anlaşılamadı: ${a.value}`);
    const screens = this.panels().filter((p) => !a.screen || p.id === a.screen);
    if (!screens.length) return no(t`${a.screenName ?? t("Bu ekran")} bağlı değil.`);
    const work = this.turn.then(() => Promise.all(screens.map((p) => this.level(p, v))));
    this.turn = work.catch(() => {});
    const results = await work;
    const same = results.every((x) => x === results[0]);
    return ok(same ? t`Parlaklık %${results[0]!}.` : t`Parlaklıklar: ${results.map((x) => t`%${x}`).join(", ")}.`);
  }

  private async level(p: Panel, v: { kind: "set" | "change"; amount: number }): Promise<number> {
    type Reply = { id: string; level?: number; error?: string };
    const ask = async (extra: object) => list(await this.agent.call<Reply>({ cmd: "brightness", screens: [p], ...extra }))[0]?.level;
    const now = this.dimmed.get(p.id) ?? (await ask({}).catch(() => undefined)) ?? 100;
    const want = Math.max(0, Math.min(100, v.kind === "set" ? v.amount : now + v.amount));
    if ((await ask({ set: want }).catch(() => undefined)) !== undefined) {
      // Bazı görüntü modlarında ekran yeni değeri kabul etmiş görünüp hemen eskisine döner.
      await new Promise((r) => setTimeout(r, 250));
      const held = await ask({}).catch(() => undefined);
      if (held !== undefined && Math.abs(held - want) <= 3) {
        this.dimmed.delete(p.id);
        this.dim(p.id, 100);
        return want;
      }
    }
    if (want === 100) this.dimmed.delete(p.id);
    else this.dimmed.set(p.id, want);
    this.dim(p.id, want);
    return want;
  }

  private async input(a: Device): Promise<ActionResult> {
    const wanted = parseInput(a.value);
    if (!wanted) return no(t`Bu girişi bilmiyorum: ${a.value}`);
    const panels = this.panels().filter((p) => (a.screen ? p.id === a.screen : !p.internal));
    if (!panels.length) return no(a.screen ? t`${a.screenName ?? t("Bu ekran")} bağlı değil.` : t("Harici bir monitör bağlı değil."));
    if (panels.length > 1) return no(t("Hangi monitör? Örneğin “2. ekranı HDMI 2'ye al” deyin."));
    if (panels[0]!.internal) return no(t("Laptopun kendi ekranında başka giriş yok."));
    const { done, codes } = await this.agent.call<{ done: boolean; codes: number[] | number | null }>({ cmd: "input", x: panels[0]!.x, y: panels[0]!.y, code: wanted.code });
    if (done) return ok(t`Monitör ${wanted.label} girişine geçti.`);
    const has = INPUTS.filter(([, , code]) => list(codes).includes(code)).map(([, label]) => label);
    return no(has.length ? t`Bu monitörde ${wanted.label} yok. Olanlar: ${has.join(", ")}.` : t("Bu monitör giriş değiştirmeyi desteklemiyor."));
  }

  private async obs(stop: boolean): Promise<ActionResult> {
    const { exe, running } = await this.agent.call<{ exe: string; running: boolean }>({ cmd: "obs" });
    if (!running) {
      if (stop) return no(t("OBS açık değil, süren bir kayıt yok."));
      if (!exe) return no(t("OBS Studio bu bilgisayarda bulunamadı."));
      await new Promise<void>((resolve, reject) => {
        const child = spawn(exe, ["--startrecording", "--minimize-to-tray"], { cwd: path.dirname(exe), detached: true, stdio: "ignore" });
        child.once("error", reject);
        child.once("spawn", () => (child.unref(), resolve()));
      });
      const known = await recording(this.appData, "check");
      return ok(known === "disabled" ? t`OBS açıldı, kayıt başlıyor. ${t(ENABLE_OBS)}` : t("OBS açıldı, kayıt başlıyor."));
    }
    const result = await recording(this.appData, stop ? "stop" : "start");
    if (result === "disabled") return no(t(ENABLE_OBS));
    if (result === "same") return no(stop ? t("Süren bir kayıt yok.") : t("Kayıt zaten sürüyor."));
    return result === "done" ? ok(stop ? t("Kayıt durdu ve kaydedildi.") : t("Kayıt başladı.")) : no(t("OBS cevap vermedi."));
  }
}

const ENABLE_OBS = mark("Kaydı benim durdurabilmem için bir kez OBS'te Araçlar, WebSocket Sunucu Ayarları bölümünden sunucuyu etkinleştirin.");
