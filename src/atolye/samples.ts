import { BoxGeometry, BufferAttribute, CylinderGeometry, EdgesGeometry, ExtrudeGeometry, Matrix4, Path, Shape, TorusGeometry, type BufferGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { PcInfo } from "../core/types";
import type { PartData } from "./types";
import { locale, t } from "../i18n";

/** Kodla üretilen modeller: internet gerekmez, her parçanın adı ve ne işe yaradığı bellidir. */
export interface SamplePart extends PartData {
  /** Dağılınca gideceği yön ve uzaklık */
  away: [number, number, number];
  note: string;
  /** Bilgisayarın canlı değerlerinden hangisini gösterdiği: "cpu", "memory", "heat" ya da "disk:C:" */
  live?: string;
}

type Spot = [number, number, number];
const HALF = Math.PI / 2;

const at = (g: BufferGeometry, [x, y, z]: Spot, turn?: Matrix4): BufferGeometry => (turn ? g.applyMatrix4(turn) : g).applyMatrix4(new Matrix4().makeTranslation(x, y, z));
const box = (w: number, h: number, d: number, p: Spot = [0, 0, 0]) => at(new BoxGeometry(w, h, d), p);
/** Boyu y ekseninde; `along` ile x ya da z eksenine yatırılır. */
const rod = (r: number, length: number, p: Spot = [0, 0, 0], along: "x" | "y" | "z" = "y", segments = 20, top = r) =>
  at(new CylinderGeometry(top, r, length, segments), p, along === "x" ? new Matrix4().makeRotationZ(HALF) : along === "z" ? new Matrix4().makeRotationX(HALF) : undefined);
const ring = (r: number, tube: number, p: Spot, along: "x" | "y" | "z" = "y") =>
  at(new TorusGeometry(r, tube, 8, 28), p, along === "x" ? new Matrix4().makeRotationY(HALF) : along === "y" ? new Matrix4().makeRotationX(HALF) : undefined);
/** Üstten bakınca dikdörtgen, içinde yuvarlak delikler olan blok */
function drilled(w: number, d: number, h: number, holes: [number, number, number][], p: Spot): BufferGeometry {
  const s = new Shape();
  s.moveTo(-w / 2, -d / 2).lineTo(w / 2, -d / 2).lineTo(w / 2, d / 2).lineTo(-w / 2, d / 2).lineTo(-w / 2, -d / 2);
  for (const [x, y, r] of holes) s.holes.push(new Path().absarc(x, y, r, 0, Math.PI * 2, true));
  return at(new ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 14 }), [p[0], p[1] - h / 2, p[2]], new Matrix4().makeRotationX(-HALF));
}

function part(name: string, geometries: BufferGeometry[], away: Spot, note: string, live?: string): SamplePart {
  const flat = geometries.map((g) => {
    const x = g.index ? g.toNonIndexed() : g;
    x.deleteAttribute("uv");
    return x;
  });
  const g = mergeGeometries(flat);
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!;
  const center: Spot = [(min.x + max.x) / 2, (min.y + max.y) / 2, (min.z + max.z) / 2];
  g.applyMatrix4(new Matrix4().makeTranslation(-center[0], -center[1], -center[2]));
  const positions = g.getAttribute("position").array as Float32Array;
  g.setIndex(null).setAttribute("position", new BufferAttribute(positions, 3));
  const edges = new EdgesGeometry(g, 28).getAttribute("position").array as Float32Array;
  const made: SamplePart = {
    name, note, away, center, positions, edges,
    normals: g.getAttribute("normal").array as Float32Array,
    index: Uint32Array.from({ length: positions.length / 3 }, (_, i) => i),
    half: [(max.x - min.x) / 2, (max.y - min.y) / 2, (max.z - min.z) / 2],
    ...(live && { live }),
  };
  for (const x of [...geometries, ...flat, g]) x.dispose();
  return made;
}

const BORES = [-0.255, -0.085, 0.085, 0.255];

/** Sıra dört silindirli bir motor */
export function motor(): SamplePart[] {
  // Dört pistonun ikisi yukarıdayken ikisi aşağıdadır.
  const lift = (i: number) => (i === 0 || i === 3 ? 0.07 : -0.05);
  const throwOf = (i: number) => (i === 0 || i === 3 ? 0.06 : -0.06);
  return [
    part(t("Motor bloğu"), [drilled(0.72, 0.27, 0.32, BORES.map((x) => [x, 0, 0.066]), [0, 0, 0]), box(0.72, 0.05, 0.31, [0, -0.15, 0])], [0, 0, 0], t("Motorun gövdesidir. Pistonlar içindeki dört silindirde çalışır; duvarlarının arasından soğutma suyu geçer.")),
    part(t("Silindir kapağı"), [drilled(0.72, 0.27, 0.09, BORES.map((x) => [x, 0, 0.03]), [0, 0.21, 0])], [0, 0.26, 0], t("Silindirlerin üstünü kapatır. Yakıtın yandığı oda, bu kapakla piston arasında kalan boşluktur.")),
    part(t("Supaplar"), BORES.flatMap((x) => [-0.06, 0.06].flatMap((z) => [rod(0.007, 0.13, [x, 0.22, z], "y", 8), rod(0.026, 0.012, [x, 0.158, z], "y", 14, 0.014)])), [0, 0.44, 0], t("Açılıp kapanan kapıcıklardır: biri temiz havayı içeri alır, öbürü yanmış gazı dışarı bırakır.")),
    part(t("Eksantrik milleri"), [-0.06, 0.06].flatMap((z) => [rod(0.014, 0.74, [0, 0.3, z], "x", 12), ...BORES.map((x) => rod(0.027, 0.028, [x, 0.306, z], "x", 14))]), [0, 0.58, 0], t("Dönerken üstündeki çıkıntılar supapları tam zamanında açar.")),
    part(t("Külbütör kapağı"), [box(0.7, 0.05, 0.23, [0, 0.35, 0]), box(0.6, 0.025, 0.12, [0, 0.385, 0]), rod(0.03, 0.025, [0.2, 0.41, 0])], [0, 0.76, 0], t("En üstteki kapaktır; milleri örter ve yağın dışarı sıçramasını önler. Motor yağı buradan konur.")),
    part(t("Bujiler"), BORES.flatMap((x) => [rod(0.011, 0.12, [x, 0.27, 0], "y", 8), rod(0.018, 0.03, [x, 0.25, 0], "y", 6)]), [0, 0.34, 0.42], t("Yakıt ile hava karışımını küçük bir kıvılcımla ateşler.")),
    ...BORES.map((x, i) => part(t`${i + 1}. piston`, [rod(0.062, 0.075, [x, lift(i), 0], "y", 24), ring(0.0625, 0.004, [x, lift(i) + 0.022, 0]), ring(0.0625, 0.004, [x, lift(i) + 0.008, 0])], [(i - 1.5) * 0.09, 0.02, 0.46], t("Yanan yakıt pistonu aşağı iter; motorun gücü burada doğar."))),
    part(t("Biyel kolları"), BORES.flatMap((x, i) => [box(0.02, lift(i) - (-0.22 + throwOf(i)), 0.034, [x, (lift(i) - 0.22 + throwOf(i)) / 2, 0]), ring(0.028, 0.009, [x, -0.22 + throwOf(i), 0], "x")]), [0, -0.12, 0.4], t("Pistonun iniş çıkışını krank miline taşır.")),
    part(t("Krank mili"), [rod(0.024, 0.8, [0, -0.22, 0], "x", 16), ...BORES.flatMap((x, i) => [-0.026, 0.026].map((d) => box(0.014, 0.15, 0.07, [x + d, -0.22 + throwOf(i) * 0.35, 0])))], [0, -0.36, 0], t("Pistonların iniş çıkışını dönme hareketine çevirir; tekerlekler gücünü buradan alır.")),
    part(t("Volan"), [rod(0.17, 0.035, [-0.43, -0.2, 0], "x", 40), rod(0.06, 0.05, [-0.45, -0.2, 0], "x", 20), ring(0.17, 0.012, [-0.43, -0.2, 0], "x")], [-0.34, -0.05, 0], t("Ağır bir disktir. Ateşlemeler arasında motorun düzgün dönmesini sağlar.")),
    part(t("Zamanlama kayışı"), [rod(0.045, 0.03, [0.41, -0.22, 0], "x", 20), ...[-0.06, 0.06].map((z) => rod(0.055, 0.03, [0.41, 0.3, z], "x", 20)), box(0.018, 0.52, 0.012, [0.41, 0.04, 0.082], ), box(0.018, 0.52, 0.012, [0.41, 0.04, -0.082])], [0.34, 0, 0], t("Krank mili ile üstteki milleri birbirine bağlar; supaplarla pistonların zamanı şaşmaz.")),
    part(t("Emme manifoldu"), [rod(0.045, 0.62, [0, 0.2, -0.29], "x", 18), ...BORES.map((x) => rod(0.026, 0.13, [x, 0.2, -0.2], "z", 14))], [0, 0.06, -0.36], t("Temiz havayı silindirlere paylaştırır.")),
    part(t("Egzoz manifoldu"), [rod(0.034, 0.62, [0, 0.13, 0.25], "x", 18), ...BORES.map((x) => rod(0.024, 0.1, [x, 0.16, 0.19], "z", 14)), rod(0.036, 0.2, [0.2, 0.03, 0.25])], [0, 0.1, 0.74], t("Yanmış gazı toplayıp egzoz borusuna gönderir.")),
    part(t("Karter"), [box(0.7, 0.05, 0.29, [0, -0.29, 0]), box(0.44, 0.09, 0.22, [0.1, -0.355, 0])], [0, -0.58, 0], t("Alttaki yağ deposudur. Yağ buradan pompalanır, işini bitirince yine buraya süzülür.")),
  ];
}

const keys = (): BufferGeometry[] => Array.from({ length: 5 }, (_, r) => box(0.82, 0.008, 0.052, [0, 0.036, -0.22 + r * 0.064]));
const chip = (w: number, d: number, p: Spot) => [box(w, 0.012, d, p), box(w * 0.6, 0.012, d * 0.6, [p[0], p[1] + 0.01, p[2]])];
const fan = (p: Spot): BufferGeometry[] => [ring(0.085, 0.008, p), rod(0.024, 0.018, p, "y", 16), ...Array.from({ length: 9 }, (_, i) => at(at(new BoxGeometry(0.055, 0.012, 0.004), [0.05, 0, 0]), p, new Matrix4().makeRotationY((i * Math.PI * 2) / 9)))];

/** Kullanıcının bilgisayarı: diskleri gerçek sayıdadır. Pili olan laptop, olmayan kasa olarak çizilir. */
export function computer(info: PcInfo, laptop: boolean): SamplePart[] {
  const disks = info.disks.slice(0, 4);
  const inside = [
    part(t("Anakart"), [box(0.86, 0.01, 0.34, [0, 0, -0.12]), ...[-0.3, -0.12, 0.22].map((x) => box(0.05, 0.014, 0.05, [x, 0.01, 0]))], [0, 0, 0], t("Bütün parçaları birbirine bağlar.")),
    part(t("İşlemci"), chip(0.13, 0.13, [-0.05, 0.012, -0.14]), [0, 0.17, 0], t("Bilgisayarın beynidir; bütün hesabı o yapar."), "cpu"),
    part(t("Soğutma"), [...fan([-0.31, 0.014, -0.19]), box(0.24, 0.008, 0.026, [-0.16, 0.026, -0.2]), box(0.09, 0.02, 0.03, [-0.31, 0.014, -0.3])], [-0.12, 0.3, 0], t("İşlemcinin ısısını dışarı atar."), "heat"),
    part(t("Bellek"), [0, 1].flatMap((i) => [box(0.24, 0.008, 0.055, [0.2, 0.012, -0.1 - i * 0.075]), ...[-0.08, -0.03, 0.03, 0.08].map((x) => box(0.036, 0.006, 0.034, [0.2 + x, 0.018, -0.1 - i * 0.075]))]), [0.12, 0.24, 0], t("Açık olan her şey burada durur. Dolunca bilgisayar yavaşlar."), "memory"),
    ...disks.map((d, i) => part(t`Disk ${d.name}`, [box(0.2, 0.01, 0.055, [0.19 - (i % 2) * 0.24, 0.012, 0.02 + (i >> 1) * 0.07]), box(0.08, 0.008, 0.04, [0.16 - (i % 2) * 0.24, 0.02, 0.02 + (i >> 1) * 0.07])], [0.2 - (i % 2) * 0.42, 0.12, 0.22 + (i >> 1) * 0.12], t("Dosyalarınız burada saklanır."), `disk:${d.name}`)),
  ];
  if (!laptop)
    return [
      ...inside.map((p) => ({ ...p, note: p.note })),
      part(t("Güç kaynağı"), [box(0.24, 0.1, 0.2, [0.32, 0.02, 0.24]), ring(0.06, 0.005, [0.32, 0.072, 0.24])], [0.2, 0.05, 0.2], t("Prizdeki elektriği parçalara uygun hâle getirir.")),
      part(t("Kasa"), [box(1, 0.012, 0.76, [0, -0.04, 0]), box(0.012, 0.2, 0.76, [-0.5, 0.055, 0]), box(0.012, 0.2, 0.76, [0.5, 0.055, 0]), box(1, 0.2, 0.012, [0, 0.055, -0.38])], [0, -0.26, 0], t("Bütün parçaları taşır ve korur.")),
    ];
  const tilt = new Matrix4().makeRotationX(-0.28);
  return [
    part(t("Ekran"), [at(new BoxGeometry(1, 0.62, 0.012), [0, 0.33, -0.44], tilt), at(new BoxGeometry(0.94, 0.55, 0.004), [0, 0.335, -0.43], tilt)], [0, 0.34, -0.2], t("Gördüğünüz her şeyi çizer.")),
    part(t("Klavye"), [drilled(1, 0.7, 0.012, [], [0, 0.03, 0]), ...keys(), box(0.28, 0.006, 0.17, [0, 0.036, 0.22])], [0, 0.52, 0.1], t("Yazdıklarınızı ve dokunduğunuzu bilgisayara iletir.")),
    ...inside,
    part(t("Pil"), [0, 1, 2].map((i) => box(0.27, 0.018, 0.16, [-0.29 + i * 0.29, 0.004, 0.24])), [0, 0.02, 0.36], t("Priz yokken bilgisayarı çalıştırır.")),
    part(t("Alt kapak"), [box(1, 0.012, 0.7, [0, -0.02, 0])], [0, -0.24, 0], t("Parçaları alttan korur; ince yarıklarından hava girer.")),
  ];
}

export interface Reading {
  text: string;
  /** 0: rahat, 1: dolmuş ya da çok ısınmış */
  heat: number;
}

const ramp = (x: number, from: number, to: number) => Math.min(1, Math.max(0, (x - from) / (to - from)));
const gb = (bytes: number) => (bytes / 2 ** 30).toLocaleString(locale(), { maximumFractionDigits: bytes < 100 * 2 ** 30 ? 1 : 0 });
const share = (x: { used: number; total: number }) => (x.total > 0 ? (100 * x.used) / x.total : 0);

/** Parçanın yanında yazan değer. Okunamayan değer uydurulmaz: `null` döner. */
export function reading(live: string, info: PcInfo): Reading | null {
  if (live === "cpu") return { text: t`%${info.cpu}`, heat: ramp(info.cpu, 75, 95) };
  if (live === "memory") return { text: `${gb(info.memory.used)} / ${gb(info.memory.total)} GB`, heat: ramp(share(info.memory), 80, 95) };
  if (live === "heat") return info.temperature === null ? null : { text: `${Math.round(info.temperature)}°`, heat: ramp(info.temperature, 75, 95) };
  const disk = info.disks.find((d) => `disk:${d.name}` === live);
  return disk ? { text: t`%${Math.round(share(disk))} dolu, ${gb(disk.total - disk.used)} GB boş`, heat: ramp(share(disk), 85, 97) } : null;
}
