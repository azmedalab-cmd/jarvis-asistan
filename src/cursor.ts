/**
 * Velmor'un kendi fare imleci: logonun V'si, ucu yukarı bakar; altın nokta iki kanadın arasındadır. Yalnızca Velmor'un
 * penceresinde görünür, başka programlarda kullanıcının oku kalır. Resim değil çizimdir: her ekran ölçeğinde keskindir ve
 * çizmek işlemciye yük olmaz. Hangi yerde hangisinin görüneceği `cursor.css` içindedir.
 */

/** Kanatların üst ve alt tonu, noktanın rengi */
export type Ink = { top: string; bottom: string; dot: string };

const DARK = "#0d0420";
/** Dokunulan yer, resmin içinde */
const TIP = 4;
const MIDDLE = 16;

const svg = (body: string, { top, bottom }: Ink) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient></defs>${body}</svg>`;

const wings = (ink: Ink, wide: number, dot: string) => {
  const outline = `M0 0L${wide} 22.5L0 15.5L${-wide} 22.5Z`;
  return svg(`<g transform="translate(${TIP} ${TIP}) rotate(-22)"><path d="${outline}" fill="${DARK}" stroke="${DARK}" stroke-width="3" stroke-linejoin="round"/><path d="M-.5 1.5V14.6L${-wide} 22.5ZM.5 1.5V14.6L${wide} 22.5Z" fill="url(#g)"/>${dot}</g>`, ink);
};
const dot = (ink: Ink, r: number) => `<circle cy="20.4" r="${r + 1.3}" fill="${DARK}"/><circle cy="20.4" r="${r}" fill="${ink.dot}"/>`;

const DRAWN: Record<string, { at: number; spare: string; draw: (ink: Ink) => string }> = {
  arrow: { at: TIP, spare: "default", draw: (ink) => wings(ink, 8.2, dot(ink, 2)) },
  // Basılabilen yerde kanatlar açılır, nokta parlar.
  link: { at: TIP, spare: "pointer", draw: (ink) => wings(ink, 10, `<circle cy="20.4" r="6" fill="${ink.dot}" opacity=".35"/>${dot(ink, 3.3)}`) },
  text: {
    at: MIDDLE,
    spare: "text",
    draw: (ink) => {
      const bar = "M16 7V25M12.5 5.5Q16 5.5 16 8Q16 5.5 19.5 5.5M12.5 26.5Q16 26.5 16 24Q16 26.5 19.5 26.5";
      return svg(`<path d="${bar}" fill="none" stroke="${DARK}" stroke-width="4" stroke-linecap="round"/><path d="${bar}" fill="none" stroke="${ink.top}" stroke-width="1.6" stroke-linecap="round"/>`, ink);
    },
  },
  grab: { at: MIDDLE, spare: "grab", draw: (ink) => ring(ink, 9) },
  hold: { at: MIDDLE, spare: "grabbing", draw: (ink) => ring(ink, 5.5) },
};
/** Tutulan şey: logonun iki yayı; basınca kapanır. */
const ring = (ink: Ink, r: number) => {
  const arcs = `M16 ${16 - r}A${r} ${r} 0 0 1 16 ${16 + r}M16 ${16 + r}A${r} ${r} 0 0 1 16 ${16 - r}`;
  const gap = (Math.PI * r).toFixed(2);
  const dash = `stroke-dasharray="${(Math.PI * r * 0.72).toFixed(2)} ${gap}" stroke-dashoffset="${(-Math.PI * r * 0.14).toFixed(2)}" stroke-linecap="round" fill="none"`;
  return svg(`<path d="${arcs}" ${dash} stroke="${DARK}" stroke-width="5"/><path d="${arcs}" ${dash} stroke="${ink.top}" stroke-width="2.4"/><circle cx="16" cy="16" r="3.3" fill="${DARK}"/><circle cx="16" cy="16" r="2.1" fill="${ink.dot}"/>`, ink);
};

/** CSS değerleri: çizim, dokunulan yer ve çizim açılamazsa görünecek Windows imleci */
export const cursors = (ink: Ink): [name: string, value: string][] =>
  Object.entries(DRAWN).map(([name, { at, spare, draw }]) => [`--cursor-${name}`, `url("data:image/svg+xml,${encodeURIComponent(draw(ink))}") ${at} ${at}, ${spare}`]);

/** Velmor morla altın; öteki görünüşler kendi ışığının renginde. */
export const inkOf = (color: string | undefined): Ink =>
  color ? { top: `color-mix(in srgb, ${color} 45%, #fff)`, bottom: color, dot: "#fff" } : { top: "#e4daff", bottom: "#9068f5", dot: "#f2c566" };

export function applyCursor(color: string | undefined): void {
  for (const [name, value] of cursors(inkOf(color))) document.body.style.setProperty(name, value);
}

/** Windows'taki yardımcı da son haberden bu kadar sonra oku geri getirir (`devices.ps1`, `KEEP_MS`). */
let hand: ReturnType<typeof setTimeout> | undefined;
/** El fareyi yönetirken Windows'un imleci altın dairedir; Velmor'un penceresinde de o görünsün diye V çekilir. */
export function handDrives(on: boolean, keep = 500): void {
  clearTimeout(hand);
  if (!on) delete document.body.dataset.hand;
  else {
    document.body.dataset.hand = "";
    hand = setTimeout(() => handDrives(false), keep);
  }
}
