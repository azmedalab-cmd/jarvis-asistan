// Uygulamayı internetsiz de açar ve ses modelleri için gereken güvenlik başlıklarını ekler
// (GitHub Pages bu başlıkları kendisi gönderemez).
// Önek eski adla kalır: önceki sürümün önbelleği ancak böyle bulunup silinir.
const CACHE = "jarvis-app-v3";

// İlk açılışta sayfa bu dosya devreye girmeden yüklenir; internetsiz de açılsın diye parçalarını burada sakla.
self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const page = await fetch("./", { cache: "reload" });
      const parts = [...(await page.clone().text()).matchAll(/(?:src|href)="(\.\/[^"]+)"/g)].map((m) => m[1]);
      await cache.put("./", page);
      await Promise.all([...new Set(parts)].map((p) => cache.add(p).catch(() => {})));
    })(),
  );
});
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
      const hit = await cache.match(e.request, { ignoreSearch: true, ignoreVary: true });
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
