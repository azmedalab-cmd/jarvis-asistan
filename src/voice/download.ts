/** Model dosyasını indirir ve tarayıcı önbelleğinde saklar; ikinci sefer internet gerekmez. */
import { mark } from "../i18n/mark";
export async function cached(cacheName: string, url: string, onBytes: (n: number) => void = () => {}): Promise<Uint8Array> {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(url);
  if (hit) {
    const bytes = new Uint8Array(await hit.arrayBuffer());
    onBytes(bytes.length);
    return bytes;
  }
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(mark`Ses dosyası indirilemedi (${res.status}).`);
  const expected = Number(res.headers.get("content-length")) || 0;
  const parts: Uint8Array[] = [];
  let size = 0;
  const reader = res.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    size += value.length;
    onBytes(value.length);
  }
  if (expected && !res.headers.get("content-encoding") && size !== expected) throw new Error(mark("Ses dosyası eksik indi."));
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    bytes.set(p, at);
    at += p.length;
  }
  await cache.put(url, new Response(bytes));
  return bytes;
}
