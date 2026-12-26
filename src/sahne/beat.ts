/** Saniyede 30 kez çizenlerin arası (ms); ekranın iki karesinden biraz kısa ki kare kaçmasın. */
const GAP = 31;
let last = -Infinity;

/**
 * Saniyede 30 kez çizen her şey aynı karede çizilir: göz, spor modeli, kullanıcının çizgileri. Ayrı karelere düşerlerse
 * ekran saniyede 60 kez yeniden kurulur ve işlemci iki kat yorulur. `time`, `requestAnimationFrame`'in verdiği andır;
 * o kare çizim karesiyse `true` döner.
 */
export function beat(time: number): boolean {
  if (time !== last && Math.abs(time - last) < GAP) return false;
  last = time;
  return true;
}
