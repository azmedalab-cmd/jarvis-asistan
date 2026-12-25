import { clipWish, tellClip } from "./clip";
import { screenWish, tellScreen } from "./onscreen";
import { fold } from "./text";
import type { ToolContext } from "./tools";
import { tellUpkeep, upkeepWish } from "./upkeep";

/**
 * Anahtarsız masaüstü sözleri: yüzen küre, ekrandaki yazı, bilgisayar bakımı, pano. Yalnızca Türkçe ve yalnızca bilgisayarda. Söz bu dosyanın işi değilse `null`.
 * `sir`: cümlenin sonuna hitap ekler.
 */
export async function desktopWish(text: string, ctx: ToolContext, sir: (s: string) => string): Promise<string | null> {
  const t = fold(text).replace(/^(?:lutfen|hadi|simdi) /, "").replace(/ (?:lutfen|hemen|artik)$/, "");

  const orb = /^(?:masaustu\w* )?(?:yuzen |kucuk )?(?:kureyi|kuren\w*) (?:(goster|ac|getir|geri getir)|gizle|kapat|kaldir|sakla)$/.exec(t);
  if (orb) {
    const on = !!orb[1];
    if (ctx.store.state.settings.orb === on) return sir(on ? "Küre zaten masaüstünde" : "Küre zaten gizli");
    ctx.store.patchSettings({ orb: on });
    return sir(on ? "Küre masaüstünde" : "Küreyi gizledim. “Küreyi göster” deyince geri gelir");
  }

  const screen = screenWish(text);
  if (screen) {
    if (!ctx.readScreen) return "Ekranı yalnızca bilgisayardaki Jarvis okuyabilir.";
    const seen = await ctx.readScreen();
    return typeof seen === "string" ? seen : tellScreen(screen, seen, sir);
  }

  const upkeep = upkeepWish(text);
  if (upkeep) return tellUpkeep(upkeep, ctx, sir);

  const clip = clipWish(text);
  if (clip) {
    if (!ctx.clipboard) return "Panoyu yalnızca bilgisayardaki Jarvis okuyabilir.";
    if (clip.ask !== "clear") return tellClip(clip, await ctx.clipboard.read(), sir);
    await ctx.clipboard.clear();
    return sir("Panoyu temizledim");
  }
  return null;
}
