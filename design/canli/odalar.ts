import type { Box, Door as Any } from "./velmor";

/** Filmde ve denemede gösterilen kapılar */
export type Door = Exclude<Any, "ayarlar">;

/** Bölümün bir parçası: 1440x900 ekrandaki kutusu ve kapı açıldıktan kaç ms sonra geldiği */
type Piece = readonly [x: number, y: number, w: number, h: number, late: number, kind?: "kart" | "model" | "kutu"];
export interface Room {
  title: string;
  /** Gözün kutusu (`#orb`) ve kapının kuracağı kutular */
  eye: Box;
  spots: readonly Box[];
  pieces: readonly Piece[];
}
const box = ([x, y, w, h]: readonly number[]): Box => ({ x: x!, y: y!, w: w!, h: h! });
const CORNER = { x: 32, y: 799, w: 128, h: 73.6 };
const CARDS = [148, 468].flatMap((y) => [32, 497, 962].map((x) => [x, y, 446, 302] as const));

/**
 * Bölümlerin yer tutucuları: gerçek uygulamanın ekran resimlerinden parçalar (`odalar/`). Kapıların neyi kurduğu burada
 * görünür; uygulamada bunların yerinde bölümlerin kendi HTML'i vardır.
 */
/** Telefonda (390x844) gözün ve kutuların yeri; resimler masaüstünün olduğu için orada yalnızca kutular görünür. */
export const PHONE: Record<Door, Pick<Room, "eye" | "spots">> = {
  atolye: { eye: { x: 14, y: 762, w: 88, h: 51 }, spots: [box([60, 170, 270, 330])] },
  spor: { eye: { x: 14, y: 762, w: 88, h: 51 }, spots: [] },
  oyun: { eye: { x: 14, y: 762, w: 88, h: 51 }, spots: [120, 326, 532].flatMap((y) => [16, 203].map((x) => box([x, y, 171, 190]))) },
  sohbet: { eye: { x: 101, y: 66, w: 188, h: 108 }, spots: [box([0, 262, 390, 582])] },
};
export const ROOMS: Record<Door, Room> = {
  atolye: {
    title: "Atölye",
    eye: CORNER,
    spots: [box([468, 86, 472, 630])],
    pieces: [[0, 0, 1440, 72, 0], [170, 790, 480, 100, 110], [880, 755, 540, 60, 160], [880, 815, 540, 70, 210], [460, 80, 490, 642, 0, "model"]],
  },
  spor: {
    title: "Spor",
    eye: CORNER,
    spots: [],
    pieces: [
      [0, 0, 1440, 72, 0], [0, 74, 640, 70, 50], [0, 150, 690, 112, 110], [0, 262, 690, 112, 160], [0, 374, 690, 112, 210], [0, 490, 690, 80, 260],
      [690, 74, 750, 262, 130], [690, 336, 750, 60, 200], [690, 396, 750, 170, 250], [690, 566, 750, 200, 310], [170, 790, 520, 100, 260],
    ],
  },
  oyun: {
    title: "Oyunlar",
    eye: CORNER,
    spots: CARDS.map(box),
    pieces: [[0, 0, 1440, 72, 0], [0, 74, 640, 70, 40], ...CARDS.map(([x, y, w, h], i) => [x, y, w, h, 130 + i * 35, "kart"] as const), [170, 790, 520, 100, 260]],
  },
  sohbet: {
    title: "Sohbet",
    eye: { x: 27, y: 265, w: 376, h: 216 },
    spots: [box([431, 72, 1009, 828])],
    pieces: [
      [0, 0, 1440, 70, 0], [0, 490, 428, 140, 300], [0, 836, 428, 50, 360], [440, 84, 400, 60, 260], [1230, 84, 200, 60, 40],
      // Sağdakiler iplik çekilirken hemen, soldakiler ipliğin ardından belirir.
      ...[336, 452, 568, 684].flatMap((y, i) => [[560, y, 760, 60, 60 + i * 25], [560, y + 60, 760, 46, 230 + i * 25]] as const),
      [431, 72, 1029, 848, 380, "kutu"],
    ],
  },
};
