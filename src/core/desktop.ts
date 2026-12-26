import { clipWish, tellClip } from "./clip";
import { deedText, diaryWish, tellDiary } from "./diary";
import { fileWish, tellFiles, type FileHands } from "./files";
import { layoutWish, tellLayout, type WindowHands } from "./layout";
import { screenWish, tellScreen } from "./onscreen";
import { settingsWish, tellSettings, type SettingsHands } from "./pc-settings";
import { fold } from "./text";
import type { ToolContext } from "./tools";
import { tellUpkeep, upkeepWish } from "./upkeep";

/** Gösterilen liste bu kadar akılda kalır. */
const SHOWN_MS = 5 * 60_000;

/** Söz denenirken gerçek işlerin yerine konur: hiçbir şey açılmaz, taşınmaz. Liste ve son iş bilinir ki "ikincisini aç" anlaşılsın. */
export function rehearsal(tools: ToolContext, touched: () => void): Partial<ToolContext> {
  const did = <T>(x: T) => async () => (touched(), x);
  const files: FileHands = {
    find: did({ files: [], total: 0 }), open: did("gone" as const), reveal: did(false), openPlace: did(false), last: did(null),
    plan: did({ id: "", count: 0, size: 0, groups: [], names: [] }), apply: did({ done: 0, left: 0 }), undo: did({ done: 0, left: 0 }),
  };
  const windows: WindowHands = { read: did([]), apply: did({ done: 0, left: 0 }), undo: did(0) };
  const settings: SettingsHands = { read: did({ theme: "dark", bluetooth: null, wifi: null, screenOff: null, sleep: null, battery: false }), set: did(false), open: did(false) };
  return { ...(tools.files && { files }), ...(tools.windows && { windows }), ...(tools.settings && { settings }), ...(tools.desk && { desk: { ...tools.desk } }) };
}

/**
 * Anahtarsız masaüstü sözleri: dosyalar, yüzen küre, kenar ışığı, ekrandaki yazı, bilgisayar bakımı, pano. Yalnızca Türkçe ve yalnızca bilgisayarda. Söz bu dosyanın işi değilse `null`.
 * `sir`: cümlenin sonuna hitap ekler.
 */
export async function desktopWish(text: string, ctx: ToolContext, sir: (s: string) => string): Promise<string | null> {
  const t = fold(text).replace(/^(?:lutfen|hadi|simdi) /, "").replace(/ (?:lutfen|hemen|artik)$/, "");

  const hide = () => ctx.desk && (ctx.desk.secret = true);
  /** Bir şeyi değiştirdiyse işlem günlüğüne girer. */
  const noted = (said: string, ask: string) => {
    if (ctx.desk?.done?.at === now || (ask === "undo" && ctx.desk && !ctx.desk.done && !/ yok\b/.test(said))) ctx.store.deed(deedText(said));
    return said;
  };

  const orb = /^(?:masaustu\w* )?(?:yuzen |kucuk )?(?:kureyi|kuren\w*) (?:(goster|ac|getir|geri getir)|gizle|kapat|kaldir|sakla)$/.exec(t);
  if (orb) {
    const on = !!orb[1];
    if (ctx.store.state.settings.orb === on) return sir(on ? "Küre zaten masaüstünde" : "Küre zaten gizli");
    ctx.store.patchSettings({ orb: on });
    return sir(on ? "Küre masaüstünde" : "Küreyi gizledim. “Küreyi göster” deyince geri gelir");
  }

  const light = /^(?:ekran(?:in|imin)? )?kenar(?:i|inin|lari|larinin|indaki|larindaki|daki|lardaki)? (?:isigini|isiklarini|isigi|isiklari) (?:(oyunda da|oyunlarda da|tam ekranda da) )?(?:(ac|yak|goster)|kapat|sondur|kaldir)$/.exec(t);
  if (light) {
    const edgeLight = !light[2] ? "off" : light[1] ? "games" : "on";
    ctx.store.patchSettings({ edgeLight });
    return sir({ off: "Kenar ışığını kapattım", on: "Kenar ışığı açık. Başka bir programdayken konuşunca ekranın kenarları ışır", games: "Kenar ışığı oyunda ve tam ekranda da açık" }[edgeLight]);
  }

  const screen = screenWish(text);
  if (screen) {
    if (!ctx.readScreen) return "Ekranı yalnızca bilgisayardaki Velmor okuyabilir.";
    hide();
    const seen = await ctx.readScreen();
    return typeof seen === "string" ? seen : tellScreen(screen, seen, sir);
  }

  const upkeep = upkeepWish(text);
  if (upkeep) return tellUpkeep(upkeep, ctx, sir);

  const now = Date.now();
  const diary = diaryWish(text, new Date(now));
  const told = diary && tellDiary(diary, ctx.store, sir);
  if (told) return told;
  const undo = /^(?:(?:bunu|son(?:uncu)? (?:isi|yaptigini)|az once yaptigini|yaptigini) )?(?:geri al|eski haline (?:getir|dondur))$/.test(t);
  const last = undo ? ctx.desk?.done?.kind : undefined;
  const setting = last === "settings" ? ({ ask: "undo" } as const) : settingsWish(text);
  if (setting) return noted(await tellSettings(setting, ctx, sir, now), setting.ask);
  const layout = last === "windows" ? ({ ask: "undo" } as const) : layoutWish(text, ctx.store.state.layouts.map((x) => x.name));
  if (layout) return noted(await tellLayout(layout, ctx, sir, now), layout.ask);
  const file = last === "files" ? ({ ask: "undo" } as const) : fileWish(text, new Date(now), !!ctx.desk?.shown && now - ctx.desk.shown.at < SHOWN_MS);
  if (file) {
    const said = await tellFiles(file, ctx, sir, now);
    if (said !== null) return hide(), noted(said, file.ask);
  }

  const clip = clipWish(text);
  if (clip) {
    if (!ctx.clipboard) return "Panoyu yalnızca bilgisayardaki Velmor okuyabilir.";
    hide();
    if (clip.ask !== "clear") return tellClip(clip, await ctx.clipboard.read(), sir);
    await ctx.clipboard.clear();
    return sir("Panoyu temizledim");
  }
  return null;
}
