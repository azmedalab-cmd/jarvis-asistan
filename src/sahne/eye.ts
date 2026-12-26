/**
 * Gözün çizimi: Görsel'in taslağındaki (`../ana-ekran.html`) bütün biçim, ölçü ve renkler. Göz değişince yalnızca bu
 * dosya değişir; hareketler buradaki sayılara göre kurulur. Birim: 1440x900'lük tasarımın pikseli, (0, 0) gözbebeğinin
 * ortası. Yeni göz için:
 *
 * - `shapes`: taslaktaki `BICIM`. İlk iki sayı başlangıç, sonra altışar sayılık eğriler; ilk yarısı üst, ikinci yarısı
 *   (sağdan sola) alt kenardır. Açık ve kapalı hâl aynı sayıda noktadır.
 * - `pupil.r`: `#goz-bebek` yarıçapı; `soft`: kenarının yumuşak payı.
 * - Gerisi taslaktaki `goz-ak`, `goz-iris`, `goz-isik` ve `goz-kapak-golge` çizimlerinin değerleridir.
 */
export const EYE = {
  shapes: {
    ball: [
      [-318, 26, -206, -112, -80, -146, 30, -142, 146, -136, 262, -74, 344, -44, 280, 60, 138, 122, 4, 122, -122, 122, -228, 94, -318, 26],
      [-318, 26, -226, 96, -122, 121, 4, 121, 138, 121, 281, 61, 344, -44, 280, 60, 138, 122, 4, 122, -122, 122, -228, 94, -318, 26],
    ],
    upper: [
      [-328, 32, -214, -120, -80, -156, 30, -152, 150, -146, 270, -82, 360, -44, 262, -54, 146, -122, 30, -134, -80, -138, -202, -106, -328, 32],
      [-328, 32, -240, 82, -126, 118, 4, 118, 140, 118, 286, 46, 360, -44, 292, 74, 146, 140, 4, 139, -128, 139, -240, 110, -328, 32],
    ],
    crease: [
      [-244, -76, -150, -186, -4, -212, 116, -190, 220, -170, 308, -116, 400, -92, 306, -102, 214, -158, 114, -180, -4, -202, -146, -176, -244, -76],
      [-244, -52, -150, -130, -4, -148, 116, -132, 220, -118, 308, -88, 400, -84, 306, -78, 214, -106, 114, -122, -4, -138, -146, -120, -244, -52],
    ],
    lower: [[-254, 78, -176, 126, -90, 136, 8, 135, 148, 132, 276, 66, 342, -26, 292, 76, 150, 146, 8, 147, -92, 147, -182, 136, -254, 78]],
  },
  /** Çizgilerin çevresindeki kendi rengindeki ince dış çizginin yarısı; uçları yuvarlar. */
  outline: 4.5,
  /** Çizgilerin rengi, soldan sağa (`x` aralığında) */
  lines: {
    x: [-330, 370],
    crease: [[0, "#A680FF"]],
    upper: [[0, "#8A62F0"], [0.45, "#E4DBFF"], [1, "#A684FF"]],
    lower: [[0, "#CDBEFC"]],
  },
  /** Göz akı: irisin kenarından dışarı renkler, ince ışınların rengi ve gücü */
  white: { stops: [[0, "#9A78F2"], [0.45, "#7048D6"], [1, "#3D2292"]], ray: "#B9A4F5", rays: 0.07 },
  iris: {
    r: 128,
    /** İrisin çevresindeki koyu halka */
    rim: { wide: 9, color: "#3B1C7E" },
    stops: [[0.42, "#FFF3CF"], [0.62, "#FFD27A"], [0.84, "#EBA648"], [1, "#A55F36"]],
    fibre: { dark: "#9A5320", light: "#FFECB4", deep: 0.5, power: 0.5 },
  },
  pupil: { r: 82, soft: 11, color: "#140A2C" },
  /** Işık yansımaları: yer, yarıçaplar, dönüklük, saydamlık */
  glints: [
    { x: -38, y: -44, rx: 30, ry: 24, turn: -0.7, alpha: 1 },
    { x: 36, y: 38, rx: 11, ry: 11, turn: 0, alpha: 0.85 },
  ],
  /** Üst kapağın göze düşen gölgesi */
  shade: { color: "#5A4070", alpha: 0.5, high: 120 },
  /** Yanağın kızarması; yalnızca mahcupken */
  blush: "#FF6F9C",
} as const;

export type Stops = readonly (readonly [number, string])[];
export const rgbOf = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
/** Gölgelendiriciye yazılacak renk */
export const glslOf = (hex: string): string => `vec3(${rgbOf(hex).map((x) => x.toFixed(4)).join(", ")})`;
/** Renk duraklarının gölgelendiricideki karşılığı; `at` yerin adıdır. */
export const rampOf = (stops: Stops, at: string): string =>
  stops.slice(1).reduce((made, [to, hex], i) => `mix(${made}, ${glslOf(hex)}, clamp((${at} - ${stops[i]![0].toFixed(4)}) / ${(to - stops[i]![0]).toFixed(4)}, 0.0, 1.0))`, glslOf(stops[0]![1]));
