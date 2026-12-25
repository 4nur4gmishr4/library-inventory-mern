type OfflineState =
  "preparing" | "ready" | "offline" | "unavailable" | "development";
let current: OfflineState = "preparing";
let updateWaiting = false;
let refreshId = 0;
const labels: Record<OfflineState, string> = {
  preparing: "Preparing offline",
  ready: "Offline ready",
  offline: "Offline mode",
  unavailable: "Offline unavailable",
  development: "Development mode",
};

export function offlineLabel() {
  return labels[current];
}
export function offlineDetail() {
  if (updateWaiting)
    return "An update is ready. Close all Stacks tabs and reopen to switch versions.";
  if (current === "ready" || current === "offline")
    return "The app shell is cached. Books and circulation remain in IndexedDB, not the cache.";
  if (current === "development")
    return "Offline caching is enabled only in the production build.";
  if (current === "unavailable")
    return "Offline access is unavailable. Keep an internet connection until this browser can cache the app.";
  return "This browser is preparing the app for offline use.";
}
function update(state: OfflineState) {
  current = state;
  document
    .querySelectorAll<HTMLElement>("[data-offline-status]")
    .forEach((node) => {
      node.textContent = offlineLabel();
      node.dataset.offlineState = state;
    });
  document
    .querySelectorAll<HTMLElement>("[data-offline-detail]")
    .forEach((node) => {
      node.textContent = offlineDetail();
    });
}
async function verifyCache(worker: ServiceWorker): Promise<boolean> {
  const channel = new MessageChannel();
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => {
      channel.port1.close();
      resolve(false);
    }, 5000);
    channel.port1.onmessage = (event) => {
      clearTimeout(timer);
      channel.port1.close();
      resolve(event.data === true);
    };
    worker.postMessage({ type: "CHECK_SHELL" }, [channel.port2]);
  });
}
async function refresh() {
  const run = ++refreshId;
  const controller = navigator.serviceWorker.controller;
  if (!controller) {
    update("preparing");
    return;
  }
  let cached = false;
  try {
    cached = await verifyCache(controller);
  } catch {
    /* cache unavailable */
  }
  if (run !== refreshId) return;
  update(cached ? (navigator.onLine ? "ready" : "offline") : "unavailable");
}
export async function enableOffline() {
  if (!import.meta.env.PROD) {
    update("development");
    return;
  }
  if (!("serviceWorker" in navigator) || !window.isSecureContext) {
    update("unavailable");
    return;
  }
  try {
    navigator.serviceWorker.addEventListener(
      "controllerchange",
      () => void refresh(),
    );
    window.addEventListener("online", () => void refresh());
    window.addEventListener("offline", () => void refresh());
    if (navigator.serviceWorker.controller) void refresh();
    const registration = await navigator.serviceWorker.register(
      new URL("./sw.js", document.baseURI),
      { scope: "./", updateViaCache: "none" },
    );
    const checkUpdate = () => {
      updateWaiting = !!registration.waiting;
      void refresh();
    };
    const watch = (worker: ServiceWorker | null) => {
      worker?.addEventListener("statechange", () => {
        checkUpdate();
        if (worker.state === "redundant" && !navigator.serviceWorker.controller)
          update("unavailable");
      });
    };
    watch(registration.installing);
    registration.addEventListener("updatefound", () =>
      watch(registration.installing),
    );
    checkUpdate();
    await navigator.serviceWorker.ready;
    await refresh();
  } catch {
    if (navigator.serviceWorker.controller) await refresh();
    else update("unavailable");
  }
}
