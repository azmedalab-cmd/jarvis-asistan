import { Box3, BufferAttribute, BufferGeometry, EdgesGeometry, Matrix3, Vector3 } from "three";
import { MeshoptSimplifier } from "three/examples/jsm/libs/meshopt_simplifier.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OBJLoader } from "three/examples/jsm/loaders/OBJLoader.js";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";
import { slim } from "./glb";
import { readable } from "./names";
import type { ModelData, PartData, WorkerAnswer, WorkerAsk } from "./types";
import { mark } from "../i18n/mark";

/** Dosyayı parçalara çevirir ve hafifletir. Ağır iş burada yapılır; ekran bu sırada takılmaz. */

/** Bundan çok parça ayrı ayrı çizilirse ekran kartı yorulur; en küçükler yanındakine katılır. */
const MAX_PARTS = 48;
/** Kenar çizgileri model başına en çok bu kadar */
const MAX_EDGES = 24_000;
const SHARP = 32;

interface Raw {
  name: string;
  positions: Float32Array;
  normals: Float32Array | null;
  index: Uint32Array;
}

self.onmessage = async ({ data: { id, kind, bytes, budget } }: MessageEvent<WorkerAsk>) => {
  let answer: WorkerAnswer;
  try {
    answer = { id, model: await read(kind, bytes, budget) };
  } catch (e) {
    answer = { id, error: e instanceof Error ? e.message : String(e) };
  }
  const buffers = "model" in answer ? answer.model.parts.flatMap((p) => [p.positions.buffer, p.normals.buffer, p.index.buffer, p.edges.buffer]) : [];
  self.postMessage(answer, { transfer: buffers as ArrayBuffer[] });
};

async function read(kind: WorkerAsk["kind"], bytes: ArrayBuffer, budget: number): Promise<ModelData> {
  let raws: Raw[];
  if (kind === "stl") raws = [rawOf("", new STLLoader().parse(bytes))];
  else {
    const root = kind === "obj" ? new OBJLoader().parse(new TextDecoder().decode(bytes)) : (await new GLTFLoader().parseAsync(slim(new Uint8Array(bytes)).buffer as ArrayBuffer, "")).scene;
    root.updateMatrixWorld(true);
    raws = [];
    root.traverse((o) => {
      if (o.isMesh) raws.push(placed(o));
    });
  }
  raws = raws.filter((r) => r.index.length >= 3);
  if (!raws.length) throw new Error(mark("Bu dosyada gösterilecek bir model yok."));
  center(raws);
  raws = join(raws);
  const total = raws.reduce((n, r) => n + r.index.length / 3, 0);
  if (total > budget) {
    await MeshoptSimplifier.ready;
    raws = raws.map((r) => lighter(r, budget / total)).filter((r) => r.index.length >= 3);
  }
  let room = MAX_EDGES;
  const parts = raws.map((r, i): PartData => {
    const part = finish(r, i, room);
    room -= part.edges.length / 6;
    return part;
  });
  return { parts, triangles: raws.reduce((n, r) => n + r.index.length / 3, 0) };
}

function rawOf(name: string, g: BufferGeometry): Raw {
  const p = g.getAttribute("position");
  const flat = (a: BufferAttribute): Float32Array => {
    const out = new Float32Array(a.count * 3);
    for (let i = 0; i < a.count; i++) out.set([a.getX(i), a.getY(i), a.getZ(i)], i * 3);
    return out;
  };
  const n = g.getAttribute("normal");
  const index = g.index ? Uint32Array.from(g.index.array as ArrayLike<number>) : Uint32Array.from({ length: p.count - (p.count % 3) }, (_, i) => i);
  return { name, positions: flat(p), normals: n ? flat(n) : null, index };
}

/** Parçayı modelin içindeki yerine koyar; iskeletli model ilk duruşunda dondurulur. */
function placed(mesh: any): Raw {
  const raw = rawOf(mesh.name || mesh.parent?.name || "", mesh.geometry);
  const v = new Vector3();
  const { positions, normals, index } = raw;
  for (let i = 0; i < positions.length; i += 3) {
    v.set(positions[i]!, positions[i + 1]!, positions[i + 2]!);
    if (mesh.isSkinnedMesh) mesh.applyBoneTransform(i / 3, v);
    v.applyMatrix4(mesh.matrixWorld);
    positions[i] = v.x;
    positions[i + 1] = v.y;
    positions[i + 2] = v.z;
  }
  // Kemikle bükülen yüzeyin yönü değişir; yeniden hesaplanır.
  if (mesh.isSkinnedMesh) raw.normals = null;
  else if (normals) {
    const m = new Matrix3().getNormalMatrix(mesh.matrixWorld);
    for (let i = 0; i < normals.length; i += 3) {
      v.set(normals[i]!, normals[i + 1]!, normals[i + 2]!).applyMatrix3(m).normalize();
      normals[i] = v.x;
      normals[i + 1] = v.y;
      normals[i + 2] = v.z;
    }
  }
  if (mesh.matrixWorld.determinant() < 0) for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2]!, index[i + 1]!];
  return raw;
}

function boxOf(r: Raw): Box3 {
  const box = new Box3();
  const v = new Vector3();
  for (const i of r.index) box.expandByPoint(v.set(r.positions[i * 3]!, r.positions[i * 3 + 1]!, r.positions[i * 3 + 2]!));
  return box;
}

function center(raws: Raw[]): void {
  const all = new Box3();
  for (const r of raws) {
    const b = boxOf(r);
    all.expandByPoint(b.min).expandByPoint(b.max);
  }
  const middle = all.getCenter(new Vector3());
  const size = all.getSize(new Vector3());
  const longest = Math.max(size.x, size.y, size.z);
  if (!(longest > 0) || !Number.isFinite(longest)) throw new Error("3D model bozuk.");
  for (const { positions: p } of raws) for (let i = 0; i < p.length; i += 3) {
    p[i] = (p[i]! - middle.x) / longest;
    p[i + 1] = (p[i + 1]! - middle.y) / longest;
    p[i + 2] = (p[i + 2]! - middle.z) / longest;
  }
}

/** En küçük parçalar, ortası en yakın olan büyük parçaya katılır. */
function join(raws: Raw[]): Raw[] {
  if (raws.length <= MAX_PARTS) return raws;
  const rows = raws.map((raw) => {
    const box = boxOf(raw);
    return { raw, at: box.getCenter(new Vector3()), size: box.getSize(new Vector3()).length(), more: [] as Raw[] };
  }).sort((a, b) => b.size - a.size);
  const big = rows.slice(0, MAX_PARTS);
  for (const r of rows.slice(MAX_PARTS)) big.reduce((a, b) => (b.at.distanceToSquared(r.at) < a.at.distanceToSquared(r.at) ? b : a)).more.push(r.raw);
  return big.map(({ raw, more }) => (more.length ? merged(raw.name, [raw, ...more]) : raw));
}

function merged(name: string, raws: Raw[]): Raw {
  for (const r of raws) r.normals ??= normalsOf(r);
  const vertices = raws.reduce((n, r) => n + r.positions.length, 0);
  const out: Raw = { name, positions: new Float32Array(vertices), normals: new Float32Array(vertices), index: new Uint32Array(raws.reduce((n, r) => n + r.index.length, 0)) };
  let [v, i] = [0, 0];
  for (const r of raws) {
    out.positions.set(r.positions, v);
    out.normals!.set(r.normals!, v);
    for (const x of r.index) out.index[i++] = x + v / 3;
    v += r.positions.length;
  }
  return out;
}

function normalsOf(r: Raw): Float32Array {
  const g = new BufferGeometry().setAttribute("position", new BufferAttribute(r.positions, 3)).setIndex(new BufferAttribute(r.index, 1));
  g.computeVertexNormals();
  return g.getAttribute("normal").array as Float32Array;
}

function lighter(r: Raw, keep: number): Raw {
  const target = Math.max(36, Math.floor((r.index.length * keep) / 3) * 3);
  if (r.index.length <= target) return r;
  let [index] = MeshoptSimplifier.simplify(r.index, r.positions, 3, target, 0.03);
  // Birbirine değmeyen binlerce parçacık böyle azalmaz; o zaman biçim kabaca korunur.
  if (index.length > target * 1.6) [index] = MeshoptSimplifier.simplifySloppy(r.index, r.positions, 3, null, target, 0.1);
  const small = index.slice();
  const [remap, count] = MeshoptSimplifier.compactMesh(small);
  const pick = (from: Float32Array) => {
    const out = new Float32Array(count * 3);
    remap.forEach((to, i) => to !== 0xffffffff && out.set(from.subarray(i * 3, i * 3 + 3), to * 3));
    return out;
  };
  return { name: r.name, positions: pick(r.positions), normals: r.normals && pick(r.normals), index: small };
}

function finish(r: Raw, i: number, room: number): PartData {
  const box = boxOf(r);
  const middle = box.getCenter(new Vector3());
  const { positions } = r;
  for (let k = 0; k < positions.length; k += 3) {
    positions[k]! -= middle.x;
    positions[k + 1]! -= middle.y;
    positions[k + 2]! -= middle.z;
  }
  let edges = new Float32Array(0);
  if (room > 0) {
    const g = new BufferGeometry().setAttribute("position", new BufferAttribute(positions, 3)).setIndex(new BufferAttribute(r.index, 1));
    const lines = new EdgesGeometry(g, SHARP).getAttribute("position").array as Float32Array;
    // Çizgisi çok olan parçada (kabartma, yaprak) çizgiler yüzeyi örter; o parça çizgisiz kalır.
    if (lines.length / 6 <= Math.min(room, r.index.length / 5)) edges = Float32Array.from(lines);
  }
  return {
    name: readable(r.name) ?? `Parça ${i + 1}`,
    positions, index: r.index, edges, normals: r.normals ?? normalsOf(r),
    center: middle.toArray(),
    half: box.getSize(new Vector3()).multiplyScalar(0.5).toArray(),
  };
}
