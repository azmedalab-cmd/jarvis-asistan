/**
 * İnternetten ya da bilgisayardan gelen GLB dosyasını doğrular ve yalnızca biçimini alır: resim, malzeme, animasyon ve
 * dış bağlantı atılır. Dosyanın tamamı gerekmez; hangi baytların okunacağını `plan` söyler. Dosya güvenilmezdir.
 */
import { mark } from "../i18n/mark";

export interface View {
  /** Dosyadaki yeri */
  from: number;
  length: number;
  /** Yeni dosyadaki yeri */
  to: number;
}
export interface Plan {
  json: object;
  views: View[];
  /** Okunacak toplam bayt */
  bytes: number;
  triangles: number;
  /** Ayrı parça sayısı */
  parts: number;
}

export const HEAD = 20;
const MAX_TRIANGLES = 3_000_000;
const MAX_NODES = 20_000;
const SIZE: Record<number, number> = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const WIDTH: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };
/** Üçgen, şerit ve yelpaze; nokta ve çizgiler atılır. */
const SOLID = new Set([4, 5, 6]);

const bad = (why: string): never => {
  throw new Error(why);
};
const list = (x: unknown): any[] => (Array.isArray(x) ? x : []);
const whole = (x: unknown): x is number => Number.isSafeInteger(x) && (x as number) >= 0;

/** İlk 20 bayttan açıklama bölümünün uzunluğu */
export function jsonLength(head: Uint8Array): number {
  const v = new DataView(head.buffer, head.byteOffset, head.byteLength);
  if (head.byteLength < HEAD || v.getUint32(0, true) !== 0x46546c67 || v.getUint32(4, true) !== 2 || v.getUint32(16, true) !== 0x4e4f534a) bad(mark("Bu dosya bir 3D model değil."));
  const length = v.getUint32(12, true);
  return length > 0 && length < 32_000_000 ? length : bad("3D model bozuk.");
}

/** `total`: dosyanın tamamının boyu */
export function plan(jsonBytes: Uint8Array, total: number): Plan {
  let doc: any;
  try {
    doc = JSON.parse(new TextDecoder().decode(jsonBytes));
  } catch {
    bad("3D model bozuk.");
  }
  if (list(doc?.extensionsRequired).some((x) => /draco|meshopt|gaussian/i.test(String(x)))) bad(mark("Bu model sıkıştırılmış, açamıyorum."));
  if (list(doc.buffers)[0]?.uri !== undefined) bad(mark("Bu modelin parçaları başka dosyalarda duruyor, açamıyorum."));
  const binAt = HEAD + jsonBytes.byteLength + 8;

  const views: View[] = [];
  const newViews: object[] = [];
  const viewIds = new Map<number, number>();
  let bytes = 0;
  const useView = (i: number): number => {
    const known = viewIds.get(i);
    if (known !== undefined) return known;
    const v = list(doc.bufferViews)[i];
    const offset = v?.byteOffset ?? 0;
    if (!v || (v.buffer ?? 0) !== 0 || !whole(offset) || !whole(v.byteLength) || !v.byteLength || binAt + offset + v.byteLength > total) bad("3D model bozuk.");
    if (v.byteStride !== undefined && !(whole(v.byteStride) && v.byteStride >= 4 && v.byteStride <= 252)) bad("3D model bozuk.");
    views.push({ from: binAt + offset, length: v.byteLength, to: bytes });
    newViews.push({ buffer: 0, byteOffset: bytes, byteLength: v.byteLength, ...(v.byteStride && { byteStride: v.byteStride }) });
    bytes = (bytes + v.byteLength + 3) & ~3;
    viewIds.set(i, newViews.length - 1);
    return newViews.length - 1;
  };

  const newAccessors: any[] = [];
  const accessorIds = new Map<number, number>();
  const useAccessor = (i: unknown, type: string): number => {
    const known = accessorIds.get(i as number);
    if (known !== undefined) return known;
    const a = whole(i) ? list(doc.accessors)[i] : undefined;
    const size = SIZE[a?.componentType];
    if (!a || !size || a.type !== type || !whole(a.count) || !a.count || !whole(a.bufferView)) bad("3D model bozuk.");
    if (a.sparse) bad(mark("Bu modelin biçimini tanımıyorum."));
    const v = list(doc.bufferViews)[a.bufferView];
    const item = size! * WIDTH[type]!;
    const offset = a.byteOffset ?? 0;
    if (!whole(offset) || !v || offset + (v.byteStride ?? item) * (a.count - 1) + item > v.byteLength) bad("3D model bozuk.");
    newAccessors.push({ bufferView: useView(a.bufferView), byteOffset: offset, componentType: a.componentType, count: a.count, type, ...(a.normalized === true && { normalized: true }), ...(numbers(a.min, 3) && numbers(a.max, 3) && { min: a.min, max: a.max }) });
    accessorIds.set(i as number, newAccessors.length - 1);
    return newAccessors.length - 1;
  };

  const sizes: { triangles: number; parts: number }[] = [];
  const meshes = list(doc.meshes).map((m) => {
    const sum = { triangles: 0, parts: 0 };
    const primitives = list(m?.primitives).flatMap((p) => {
      const mode = p?.mode ?? 4;
      if (!SOLID.has(mode) || p.attributes?.POSITION === undefined) return [];
      const at = p.attributes;
      const attributes: Record<string, number> = { POSITION: useAccessor(at.POSITION, "VEC3") };
      if (at.NORMAL !== undefined) attributes.NORMAL = useAccessor(at.NORMAL, "VEC3");
      if (at.JOINTS_0 !== undefined && at.WEIGHTS_0 !== undefined) Object.assign(attributes, { JOINTS_0: useAccessor(at.JOINTS_0, "VEC4"), WEIGHTS_0: useAccessor(at.WEIGHTS_0, "VEC4") });
      const indices = p.indices === undefined ? undefined : useAccessor(p.indices, "SCALAR");
      const corners = newAccessors[indices ?? attributes.POSITION!].count;
      sum.triangles += mode === 4 ? Math.floor(corners / 3) : Math.max(0, corners - 2);
      sum.parts++;
      return [{ attributes, mode, ...(indices !== undefined && { indices }) }];
    });
    sizes.push(sum);
    return { ...named(m), primitives };
  });

  const count = list(doc.nodes).length;
  if (count > MAX_NODES) bad(mark("Bu model çok karmaşık, bilgisayarı yorar."));
  const node = (i: unknown) => whole(i) && i < count;
  let triangles = 0;
  let parts = 0;
  const nodes = list(doc.nodes).map((n) => {
    const mesh = whole(n?.mesh) && meshes[n.mesh]?.primitives.length ? n.mesh : undefined;
    if (mesh !== undefined) {
      triangles += sizes[mesh]!.triangles;
      parts += sizes[mesh]!.parts;
    }
    return {
      ...named(n),
      ...(mesh !== undefined && { mesh }),
      ...(mesh !== undefined && whole(n.skin) && n.skin < list(doc.skins).length && { skin: n.skin }),
      ...(list(n?.children).some(node) && { children: list(n.children).filter(node) }),
      ...(numbers(n?.matrix, 16) && { matrix: n.matrix }),
      ...(numbers(n?.translation, 3) && { translation: n.translation }),
      ...(numbers(n?.rotation, 4) && { rotation: n.rotation }),
      ...(numbers(n?.scale, 3) && { scale: n.scale }),
    };
  });
  if (!triangles) bad(mark("Bu dosyada gösterilecek bir model yok."));
  if (triangles > MAX_TRIANGLES) bad(mark("Bu model çok ayrıntılı, bilgisayarı yorar."));
  // Kendine dönen bir dal, modeli açarken sonsuz döngüye girerdi.
  const seen = new Set<number>();
  const walk = (roots: number[]) => {
    const todo = [...roots];
    while (todo.length) {
      const i = todo.pop()!;
      if (seen.has(i)) bad("3D model bozuk.");
      seen.add(i);
      todo.push(...((nodes[i] as { children?: number[] }).children ?? []));
    }
  };
  const roots = list(list(doc.scenes)[whole(doc.scene) ? doc.scene : 0]?.nodes).filter(node);
  walk(roots.length ? roots : (bad(mark("Bu dosyada gösterilecek bir model yok.")) as never));

  const skins = list(doc.skins).map((s) => ({
    joints: list(s?.joints).filter(node),
    ...(s?.inverseBindMatrices !== undefined && { inverseBindMatrices: useAccessor(s.inverseBindMatrices, "MAT4") }),
  }));
  const json = { asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: roots }], nodes, meshes, ...(skins.length && { skins }), accessors: newAccessors, bufferViews: newViews, buffers: [{ byteLength: bytes }] };
  return { json, views, bytes, triangles, parts };
}

/** `read`, dosyanın verilen yerindeki baytları verir. */
export function build(p: Plan, read: (view: View) => Uint8Array): Uint8Array {
  const text = new TextEncoder().encode(JSON.stringify(p.json));
  const jsonSize = (text.length + 3) & ~3;
  const out = new Uint8Array(HEAD + jsonSize + 8 + p.bytes);
  const v = new DataView(out.buffer);
  [0x46546c67, 2, out.length, jsonSize, 0x4e4f534a].forEach((x, i) => v.setUint32(i * 4, x, true));
  out.fill(0x20, HEAD, HEAD + jsonSize);
  out.set(text, HEAD);
  const bin = HEAD + jsonSize + 8;
  v.setUint32(bin - 8, p.bytes, true);
  v.setUint32(bin - 4, 0x004e4942, true);
  for (const view of p.views) out.set(read(view), bin + view.to);
  return out;
}

/** Elde tamamı bulunan dosya için ikisi birden */
export function slim(file: Uint8Array): Uint8Array {
  const length = jsonLength(file);
  return build(plan(file.subarray(HEAD, HEAD + length), file.byteLength), (v) => file.subarray(v.from, v.from + v.length));
}

const named = (x: any) => (typeof x?.name === "string" && x.name ? { name: x.name.slice(0, 80) } : {});
const numbers = (x: unknown, n: number): x is number[] => Array.isArray(x) && x.length === n && x.every(Number.isFinite);
