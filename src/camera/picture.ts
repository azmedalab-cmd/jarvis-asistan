import { h, icon } from "../dom";
import { t } from "../i18n";
import type { Camera } from "./camera";

/** "Beni göster" görüntüsü bu kadar sonra kendiliğinden kapanır. */
const MIRROR_MS = 30_000;

/**
 * Kullanıcı kendini nadiren görmek istiyor: Atölye, Spor ve Oyunlar'ın arkasındaki kamera görüntüsü yalnızca ayardan
 * açılırsa gösterilir (`cameraPicture`). Kapalıyken görüntü videoya hiç bağlanmaz, boşuna yormaz.
 */
export function showPicture(video: HTMLVideoElement, stream: MediaStream | undefined): void {
  const shown = document.body.dataset.picture === "on" ? (stream ?? null) : null;
  video.hidden = !shown;
  if (video.srcObject !== shown) video.srcObject = shown;
}

/** "Beni göster": kameranın gördüğü, köşede küçük bir ayna olarak durur. `show(false)` kapatır. */
export function mirror(camera: () => Camera): { show(on: boolean): void } {
  const video = h("video", { muted: true, autoplay: true, playsInline: true, "aria-label": t("Kameranın gördüğü") });
  const close = h("button", { type: "button", className: "ghost", title: t("Kapat"), onclick: () => show(false) }, icon("close"));
  const box = h("figure", { id: "mirror", hidden: true }, video, close);
  document.body.append(box);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let off: (() => void) | undefined;

  function show(on: boolean): void {
    clearTimeout(timer);
    off?.();
    off = undefined;
    const { stream } = camera();
    box.hidden = !on || !stream;
    video.srcObject = box.hidden ? null : stream!;
    if (box.hidden) return;
    close.title = t("Kapat");
    timer = setTimeout(() => show(false), MIRROR_MS);
    // Kamera kapanırsa ya da değişirse donmuş görüntü kalmasın.
    off = camera().onChange(() => camera().stream !== stream && show(false));
  }
  return { show };
}
