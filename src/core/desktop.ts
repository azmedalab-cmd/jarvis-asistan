import { fold } from "./text";
import type { ToolContext } from "./tools";

/**
 * Anahtarsız masaüstü sözleri: yüzen küre. Yalnızca Türkçe ve yalnızca bilgisayarda. Söz bu dosyanın işi değilse `null`.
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
  return null;
}
