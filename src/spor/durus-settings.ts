/** Ayarlar, Kamera: duruş uyarısının dik oturuş örneği. Nasıl oturulacağı çizimle gösterilir. */
import type { Camera } from "../camera/camera";
import type { Store } from "../core/store";
import { h, icon } from "../dom";
import { uprightOf } from "./durus";
import { t } from "../i18n";

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function postureSettings(store: Store, camera: Camera): { node: HTMLElement; sample(): Promise<void> } {
  const taken = () => store.state.spor.upright !== null;
  const note = h("p", { className: "hint", role: "status" }, taken() ? t("Dik oturuşunuz örnek alındı. Kameranın ya da koltuğun yeri değişirse yeniden alın.") : t("Uyarının çalışması için önce dik oturuşunuzu bir kez görmem gerekiyor."));
  const button = h("button", { type: "button", className: "ghost", onclick: () => void sample() }, taken() ? t("Örneği yenile") : t("Dik oturuşumu örnek al"));
  const picture = (bent: number, glyph: string, text: string) => {
    const canvas = h("canvas", { width: 280, height: 280, "aria-hidden": "true" });
    // Çizim kodu yalnızca bu bölüm açılınca yüklenir.
    void import("./still").then(({ drawSeated }) => drawSeated(canvas.getContext("2d")!, bent, 280));
    return h("figure", { className: bent ? "bad" : "good" }, canvas, h("figcaption", {}, icon(glyph), text));
  };
  let busy = false;
  async function sample(): Promise<void> {
    if (busy) return;
    if (camera.state !== "on") return void (note.textContent = t("Önce bu sayfanın başındaki düğmeyle kamerayı açın, sonra örneği alın."));
    // Düğme `disabled` yapılmaz: odak kaçınca Ayarlar yeniden çizilir ve geri sayım kaybolur.
    busy = true;
    try {
      for (let n = 3; n; n--) {
        note.textContent = t`Resimdeki gibi dik oturun, ekrana bakın: ${n}`;
        await pause(1000);
      }
      note.textContent = t("Böyle kalın, bakıyorum.");
      const seen = await camera.posture();
      if (!seen) return void (note.textContent = t("Başınızı ve iki omzunuzu birlikte göremedim. Kameraya dönük oturup yeniden deneyin."));
      store.setSpor({ ...store.state.spor, upright: uprightOf(seen) });
      note.textContent = store.state.settings.postureWatch ? t("Oldu. Uzun süre kambur oturursanız haber veririm.") : t("Örnek alındı. Uyarıyı yukarıdaki kutuyla açabilirsiniz.");
      button.textContent = t("Örneği yenile");
    } finally {
      busy = false;
    }
  }
  return { node: h("div", { className: "posture" }, h("div", {}, picture(1, "close", t("Kambur")), picture(0, "check", t("Dik"))), h("div", {}, note, button)), sample };
}
