// Generated into sw.js by the production build. No application records enter CacheStorage.
export function workerSource(version: string, files: string[]) {
  return `"use strict";
const SCOPE = self.registration.scope;
const PREFIX = "stacks-shell:" + encodeURIComponent(SCOPE) + ":";
const CACHE = PREFIX + ${JSON.stringify(version)};
const FILES = ${JSON.stringify(files)};
const urls = new Set(FILES.map(file => new URL(file, SCOPE).href));
const root = new URL("./", SCOPE);
const index = new URL("index.html", SCOPE).href;

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    try {
      await cache.addAll(FILES.map(file => new Request(new URL(file, SCOPE), {cache: "reload"})));
    } catch (error) {
      await caches.delete(CACHE);
      throw error;
    }
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(PREFIX) && key !== CACHE).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("message", event => {
  if (event.data?.type !== "CHECK_SHELL" || !event.ports[0]) return;
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const hits = await Promise.all([...urls].map(url => cache.match(url)));
    event.ports[0].postMessage(hits.every(Boolean));
  })());
});

// No skipWaiting: an update activates after existing clients close, avoiding mixed builds.
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== root.origin) return;
  if (request.mode === "navigate" && (url.pathname === root.pathname || url.pathname === new URL(index).pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      return (await cache.match(index)) || fetch(request);
    })());
    return;
  }
  // Vite preview may vary on Origin; immutable scope-matched assets have identical bytes.
  if (!urls.has(url.href)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    return (await cache.match(url.href, {ignoreVary:true})) || fetch(request);
  })());
});
`;
}
