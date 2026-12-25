import { isBrowser, windowsOf } from "./apps";
import { runRoutine } from "./routines";
import { fold } from "./text";
import type { ToolContext } from "./tools";
import type { ActiveMode, DeviceAction, DeviceState, DeviceStep, PcState, Routine } from "./types";

/**
 * Modu başlatmadan önce bilgisayarın hâlini not alır; "Modu bitir" denince ona geri döner:
 * modun açtıkları kapanır, kapattıkları açılır, ses ve güç modu eski değerine gelir.
 */

/** Bundan eski bir modun "öncesi" artık anlamlı değildir. */
const STALE_MS = 12 * 3_600_000;
/** Uygulamaların pencereleri geç gelir; bu anlarda yeni pencerelere bakılır (ms). */
const LOOKS = [4_000, 8_000, 12_000];

async function snapshot(ctx: ToolContext): Promise<PcState | null> {
  try {
    const r = await ctx.act({ type: "snapshot" });
    const s = r.ok ? (JSON.parse(r.message) as PcState) : null;
    return s && Array.isArray(s.windows) ? s : null;
  } catch {
    return null;
  }
}

/** Modun değiştireceği cihazların şimdiki hâli. Üst üste modlarda ilk modunki geçerlidir: `known` */
async function devicesBefore(routine: Routine, ctx: ToolContext, known: DeviceState): Promise<DeviceState> {
  const steps = (action: DeviceStep) => routine.steps.filter((s) => s.action === action);
  const of = (["brightness", "audio_output", "mic"] as const).filter((a) => steps(a).length && known[FIELD[a]] === undefined);
  const state: DeviceState = {};
  if (of.length) {
    const r = await ctx.act({ type: "device_state", of: [...of] }).catch(() => null);
    try {
      if (r?.ok) Object.assign(state, JSON.parse(r.message));
    } catch {
      // Okunamayan cihaz geri alınmaz; mod yine de başlar.
    }
  }
  if (state.brightness) {
    // Yalnızca modun dokunduğu ekranlar; "2" numarası kayıttaki sıradan kimliğe çevrilir.
    const touched = steps("brightness").map((s) => s.screen && ctx.store.state.screens[Number(s.screen) - 1]?.id);
    if (touched.every(Boolean)) state.brightness = state.brightness.filter((b) => touched.includes(b.screen));
  }
  if (steps("mouse_light").length && known.light === undefined) state.light = ctx.store.state.light;
  return { ...state, ...known };
}
const FIELD = { brightness: "brightness", audio_output: "output", mic: "mic" } as const;

/** Cihazları moddan önceki hâline döndürür; dönenleri ve dönemeyenleri söyler. */
async function restoreDevices(d: DeviceState, ctx: ToolContext): Promise<{ back: string[]; failed: string[] }> {
  const back: string[] = [];
  const failed: string[] = [];
  const undo = async (name: string, actions: DeviceAction[]) => {
    if (!actions.length) return;
    const results = await Promise.all(actions.map((a) => ctx.act(a).catch(() => ({ ok: false }))));
    (results.every((r) => r.ok) ? back : failed).push(name);
  };
  if (d.output !== undefined) await undo("ses çıkışı", [{ type: "audio_output", value: d.output }]);
  await undo("ekran parlaklığı", (d.brightness ?? []).map((b) => ({ type: "brightness", value: String(b.level), screen: b.screen })));
  if (d.mic !== undefined) await undo("mikrofon", [{ type: "mic", value: d.mic ? "mute" : "unmute" }]);
  // Velmor'un verdiği bir renk yoksa ışık, farenin kendi rengine bırakılır.
  if (d.light !== undefined) await undo("fare ışığı", [{ type: "mouse_light", value: d.light || "normal" }]);
  return { back, failed };
}

export interface ModeRun {
  done: string[];
  failed: string[];
  /** Modun geç gelen pencereleri de not alındığında biter */
  settled: Promise<void>;
}

export async function startMode(routine: Routine, ctx: ToolContext): Promise<ModeRun> {
  const { store } = ctx;
  const now = Date.now();
  if (store.state.lastMode !== routine.id) store.setLastMode(routine.id);
  const old = store.state.active && now - store.state.active.at < STALE_MS ? store.state.active : null;
  const [before, devices] = store.kind === "desktop" ? await Promise.all([snapshot(ctx), devicesBefore(routine, ctx, old?.devices ?? {})]) : [null, {}];
  if (!before) return { ...(await runRoutine(routine, ctx)), settled: Promise.resolve() };

  // Modun ilk sitesi kendi penceresinde açılır; yoksa kullanıcının açık penceresine sekme olarak eklenir ve geri alınamaz.
  let own = false;
  const result = await runRoutine(routine, {
    say: ctx.say,
    sleep: ctx.sleep,
    showMode: ctx.showMode,
    act: (a) => {
      const site = a.type === "open_url" || (a.type === "open_app" && a.url);
      const first = site && !own;
      own ||= !!site;
      return ctx.act(first ? { ...a, own: true } : a);
    },
  });

  const wasOpen = (name: string) => windowsOf(name, before.windows).length > 0;
  const uses = (action: string) => routine.steps.filter((s) => s.action === action).map((s) => s.value);
  const active: ActiveMode = {
    names: [...new Set([...(old?.names ?? []), routine.name])],
    at: now,
    // Üst üste açılan modlarda ilk modun öncesine dönülür.
    before: old?.before ?? before,
    opened: [...(old?.opened ?? []), ...uses("open_app").filter((n) => !old?.opened.some((o) => o.name === n)).map((name) => ({ name, was: wasOpen(name) }))],
    closed: [...new Set([...(old?.closed ?? []), ...uses("close_app").filter((n) => wasOpen(n) && !old?.opened.some((o) => o.name === n))])],
    windows: old?.windows ?? [],
    volume: !!old?.volume || uses("volume").length > 0,
    power: !!old?.power || uses("power_plan").length > 0,
    devices,
  };
  store.setActive(active);

  const known = new Set(before.windows.map((w) => w.hwnd));
  const sites = routine.steps.some((s) => s.action === "open_url" || s.url);
  let site: string | undefined;
  const opens = sites || routine.steps.some((s) => s.action === "open_app");
  const settled = (async () => {
    if (!opens) return;
    for (const ms of LOOKS) {
      await ctx.sleep(ms);
      const seen = await snapshot(ctx);
      if (!seen || store.state.active?.at !== active.at) return;
      const fresh = seen.windows.filter((w) => !known.has(w.hwnd));
      // Yalnızca ilk yeni tarayıcı penceresi modundur; bu sırada kullanıcının açtığı ikincisi onundur.
      if (sites) site ??= fresh.find(browser)?.hwnd;
      const mine = active.opened.flatMap((o) => windowsOf(o.name, fresh)).filter((w) => !browser(w)).map((w) => w.hwnd);
      const windows = [...new Set([...store.state.active.windows, ...mine, ...(site ? [site] : [])])];
      if (windows.length !== store.state.active.windows.length) store.setActive({ ...store.state.active, windows });
    }
  })();
  return { ...result, settled };
}

const browser = (w: PcState["windows"][number]) => isBrowser(`${w.process} ${w.description}`);

const list = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} ve ${names.at(-1)}` : (names[0] ?? ""));

/** Açık modu bitirir ve ne yaptığını söyler; açık mod yoksa `null`. */
export async function endMode(ctx: ToolContext): Promise<string | null> {
  const { store } = ctx;
  const active = store.state.active;
  if (!active) return null;
  const { before } = active;
  const now = await snapshot(ctx);
  store.setActive(null);
  if (!now) return `${list(active.names)} bitti, ama açık pencerelere ulaşamadım.`;

  const said: string[] = [];
  const old = new Set(before.windows.map((w) => w.hwnd));
  const owner = (hwnd: string) => {
    const w = now.windows.find((x) => x.hwnd === hwnd)!;
    return active.opened.find((o) => windowsOf(o.name, [w]).length)?.name ?? (w.description || w.process);
  };
  const targets = [
    ...active.opened.filter((o) => !o.was).flatMap((o) => windowsOf(o.name, now.windows)).map((w) => w.hwnd),
    // Pencere numarası sonradan başka bir uygulamaya geçmiş olabilir: yalnızca modun uygulamaları ve tarayıcı.
    ...now.windows.filter((w) => active.windows.includes(w.hwnd) && (browser(w) || active.opened.some((o) => windowsOf(o.name, [w]).length))).map((w) => w.hwnd),
  ];
  const hwnds = [...new Set(targets)].filter((h) => !old.has(h));
  if (hwnds.length && (await ctx.act({ type: "close_windows", hwnds })).ok) said.push(`${list([...new Set(hwnds.map(owner))])} kapatıldı`);

  const back: string[] = [];
  for (const name of active.closed) {
    if (windowsOf(name, now.windows).length) continue;
    if ((await ctx.act({ type: "open_app", name })).ok) back.push(name);
  }
  if (back.length) said.push(`${list(back)} yeniden açıldı`);

  // Ses düzeyi o an seçili çıkışa aittir; bu yüzden önce çıkış geri alınır.
  const devices = await restoreDevices(active.devices ?? {}, ctx);

  if (active.volume) {
    await ctx.act({ type: "volume", value: String(before.level) });
    if (before.mute) await ctx.act({ type: "volume", value: "mute" });
    said.push(before.mute ? "ses yeniden kapatıldı" : `ses ${before.level} oldu`);
  }
  if (active.power && before.plan) {
    const r = await ctx.act({ type: "restore_power", plan: before.plan, overlay: before.overlay });
    if (r.ok) devices.back.unshift("güç modu");
  }
  if (devices.back.length) said.push(`${list(devices.back)} eski hâline döndü`);
  if (devices.failed.length) said.push(`${list(devices.failed)} geri alınamadı`);
  const kept = active.opened.filter((o) => o.was && windowsOf(o.name, now.windows).some((w) => old.has(w.hwnd))).map((o) => o.name);
  const text = said.join(", ");
  const { honorific } = store.state.settings;
  return [
    `${list(active.names)} bitti${honorific ? `, ${honorific}` : ""}.`,
    text && `${text.charAt(0).toLocaleUpperCase("tr")}${text.slice(1)}.`,
    kept.length && `${list(kept)} moddan önce de açıktı, ${kept.length > 1 ? "onlara" : "ona"} dokunmadım.`,
  ]
    .filter(Boolean)
    .join(" ");
}

/** "Modu bitir", "Oyun modunu kapat", "Moddan çık" → istenen modun adı; ad söylenmediyse "" */
export function endsMode(text: string): string | null {
  const t = fold(text).replace(/^(?:lutfen|hadi|haydi|simdi|artik|tamam) | (?:lutfen|artik|hemen)$/g, "");
  const m =
    /^(?:(?:bu|su|acik) )?(?:(.+?) )?(?:mod(?:u|unu|um|umu|dan|undan)?)(?: (?:artik|simdi|hemen))? (?:bitir|bitirir|bitti|bitsin|bit|kapat|kapatir|kapansin|sonlandir|durdur|cik|cikalim|devre disi birak|iptal et|deaktif et)(?: m[iu]s[iu]n(?:iz)?)?$/.exec(t);
  if (m) return m[1] ?? "";
  if (/^(?:den |diesen )?modus (?:beenden|aus)$|^(?:beende|stopp) (?:den |diesen )?modus$|^(?:end|stop|exit) (?:the |this )?mode$/.test(t)) return "";
  return /^(?:her seyi )?(?:normale|eski haline|eski hale|eskiye|eskisi gibi) (?:don|dondur|getir|al|yap)$/.test(t) ? "" : null;
}
