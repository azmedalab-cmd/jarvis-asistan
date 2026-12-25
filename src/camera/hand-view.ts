import type { Camera } from "./camera";
import { HandLayer } from "./light";

/** Elin çizimi saniyede ~30 kezdir: arkada imleç gezerken ekran kartını boşuna yormasın. */
const STEP_MS = 30;

/**
 * Elle yönetirken ana ekranda, gözün yanında küçük bir ışıklı el durur: kullanıcı elinin görüldüğünü görüntüsüne bakmadan
 * anlar. El yokken hiç çizilmez. `visible`: ana ekran görünüyor mu (pencere açık, üstünde Atölye ya da oyun yok)
 */
export function handView(camera: Camera, home: HTMLElement, visible: () => boolean): void {
  const layer = new HandLayer("hand-view", 0.05, false);
  home.append(layer.root);
  let running = false;
  const step = () => {
    const now = performance.now();
    const busy = layer.draw(visible() ? camera.lit(now) : [], now);
    if (busy) setTimeout(() => requestAnimationFrame(step), STEP_MS - 16);
    else running = false;
  };
  // Kameranın sözü, el görününce ve ne yaptığı değişince değişir; döngü yalnızca o zaman başlar.
  camera.onChange(() => {
    if (running || !visible() || !camera.lit(performance.now()).length) return;
    running = true;
    requestAnimationFrame(step);
  });
}
