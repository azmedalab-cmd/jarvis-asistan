// Uygulamayı internetsiz de açar ve ses modelleri için gereken güvenlik başlıklarını ekler
// (GitHub Pages bu başlıkları kendisi gönderemez).
const CACHE = "jarvis-app-v1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("jarvis-app-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  ),
);

function isolate(res) {
  if (!res || res.type === "opaque" || res.type === "opaqueredirect") return res;
  const headers = new Headers(res.headers);
  headers.set("Cross-Origin-Opener-Policy", "same-origin");
  headers.set("Cross-Origin-Embedder-Policy", "require-corp");
  headers.set("Cross-Origin-Resource-Policy", "same-origin");
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  // Yalnızca uygulamanın kendi dosyaları; Claude istekleri ve model indirmeleri buradan geçmez.
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const hit = await cache.match(e.request, { ignoreSearch: true });
      // Adında özet (hash) olan dosyalar değişmez; onları doğrudan önbellekten ver.
      if (hit && (url.pathname.includes("/assets/"))) return isolate(hit);
      try {
        const res = await fetch(e.request);
        if (res.ok) await cache.put(e.request, res.clone());
        return isolate(res);
      } catch (err) {
        if (hit) return isolate(hit);
        throw err;
      }
    })(),
  );
});
