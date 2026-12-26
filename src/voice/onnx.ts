/**
 * Model dosyasındaki büyük ağırlıkları dosyadan ayırır. Kütüphane bütün dosyayı önce kendi belleğine alıyor, ağırlıkları
 * oradan ekran kartına kopyalıyor ve o yeri bir daha geri vermiyordu: Velmor'un sesi susarken de yüzlerce MB tutuyordu.
 * Ayrılınca ağırlıklar kopyalanmaz, `data` içindeki yerinden doğrudan ekran kartına gider.
 */
import { mark } from "../i18n/mark";

/** Ağırlıkların, küçük modelde yazan "dosya" adı */
export const WEIGHTS = "weights";
/** Bundan küçükler modelin içinde kalır: çoğu boyut bilgisidir ve işlemcide gerekir. */
const LARGE = 4096;

const MODEL_GRAPH = 7;
const GRAPH_INITIALIZER = 5;
const TENSOR_RAW = 9;
const TENSOR_EXTERNAL = 13;
const TENSOR_LOCATION = 14;
const BYTES = 2;

interface Field {
  id: number;
  wire: number;
  /** Alanın başı (etiketi), içeriğinin başı ve sonu */
  at: number;
  from: number;
  to: number;
}

function* fields(b: Uint8Array, at: number, end: number): Generator<Field> {
  let i = at;
  const varint = (): number => {
    let value = 0;
    for (let scale = 1; ; scale *= 128) {
      const c = b[i++];
      if (c === undefined) throw new Error(mark("Model dosyası bozuk."));
      value += (c & 127) * scale;
      if (c < 128) return value;
    }
  };
  while (i < end) {
    const start = i;
    const key = varint();
    const wire = key & 7;
    let from = i;
    if (wire === 0) varint();
    else if (wire === 1) i += 8;
    else if (wire === 5) i += 4;
    else if (wire === BYTES) {
      const size = varint();
      from = i;
      i += size;
    } else throw new Error(mark("Model dosyası bozuk."));
    if (i > end) throw new Error(mark("Model dosyası bozuk."));
    yield { id: Math.floor(key / 8), wire, at: start, from, to: i };
  }
}

function varintBytes(n: number): number[] {
  const out: number[] = [];
  while (n > 127) {
    out.push((n % 128) | 128);
    n = Math.floor(n / 128);
  }
  return [...out, n];
}
const size = (parts: Uint8Array[]) => parts.reduce((n, p) => n + p.length, 0);
/** Parçaları tek bir alan olarak sarar. */
const wrap = (id: number, parts: Uint8Array[]): Uint8Array[] => [Uint8Array.from([...varintBytes(id * 8 + BYTES), ...varintBytes(size(parts))]), ...parts];
const text = (id: number, s: string) => wrap(id, [new TextEncoder().encode(s)]);
const entry = (key: string, value: string) => wrap(TENSOR_EXTERNAL, [...text(1, key), ...text(2, value)]);

/** `name`: ağırlıkların küçük modelde yazan adı; iki model aynı anda açılırken adları ayrı olmalı. */
export function splitWeights(data: Uint8Array, name = WEIGHTS): { model: Uint8Array; data: Uint8Array } {
  const tensor = (f: Field): Uint8Array[] => {
    const raw = [...fields(data, f.from, f.to)].find((x) => x.id === TENSOR_RAW && x.wire === BYTES);
    if (!raw || raw.to - raw.from < LARGE) return [data.subarray(f.at, f.to)];
    return wrap(GRAPH_INITIALIZER, [
      data.subarray(f.from, raw.at),
      data.subarray(raw.to, f.to),
      ...entry("location", name),
      ...entry("offset", String(raw.from)),
      ...entry("length", String(raw.to - raw.from)),
      Uint8Array.from([TENSOR_LOCATION * 8, 1]),
    ]);
  };
  const parts: Uint8Array[] = [];
  for (const f of fields(data, 0, data.length)) {
    if (f.id !== MODEL_GRAPH || f.wire !== BYTES) parts.push(data.subarray(f.at, f.to));
    else {
      const graph: Uint8Array[] = [];
      for (const g of fields(data, f.from, f.to)) graph.push(...(g.id === GRAPH_INITIALIZER && g.wire === BYTES ? tensor(g) : [data.subarray(g.at, g.to)]));
      parts.push(...wrap(MODEL_GRAPH, graph));
    }
  }
  const model = new Uint8Array(size(parts));
  let at = 0;
  for (const p of parts) {
    model.set(p, at);
    at += p.length;
  }
  return { model, data };
}
