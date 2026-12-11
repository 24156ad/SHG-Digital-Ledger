// The only place the offline service worker is registered. It never runs in previews,
// inside the editor frame or in development, and `?sw=off` switches it off.
const PREVIEW_SUFFIXES = [".lovable.app", ".gpt-eng.com", ".gptengineer.run"];
const PREVIEW_LABEL = /^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/;
const DEV_LABEL = /^project--.+-dev$/;
const APP_PAGES = [
  "/",
  "/money",
  "/loans",
  "/meetings",
  "/members",
  "/more",
  "/learn",
  "/report",
  "/settings",
];

function isPreviewHost(host: string): boolean {
  const label = host.split(".")[0] ?? "";
  if (
    PREVIEW_SUFFIXES.some((s) => host.endsWith(s)) &&
    (PREVIEW_LABEL.test(label) || DEV_LABEL.test(label))
  )
    return true;
  return ["lovableproject.com", "lovableproject-dev.com", "beta.lovable.dev"].some(
    (d) => host === d || host.endsWith(`.${d}`),
  );
}

function inFrame(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

async function unregisterAppWorkers() {
  const regs = await navigator.serviceWorker.getRegistrations();
  await Promise.all(
    regs
      .filter((r) =>
        [r.active, r.waiting, r.installing].some((w) => w?.scriptURL.endsWith("/sw.js")),
      )
      .map((r) => r.unregister()),
  );
}

export async function registerOffline(): Promise<void> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  const host = window.location.hostname.toLowerCase();
  const refuse =
    !import.meta.env.PROD ||
    inFrame() ||
    isPreviewHost(host) ||
    new URLSearchParams(window.location.search).get("sw") === "off";
  try {
    if (refuse) {
      await unregisterAppWorkers();
      return;
    }
    const reg = await navigator.serviceWorker.register("/sw.js");
    await navigator.serviceWorker.ready;
    // Keep every screen ready for opening without internet, not only the ones already visited.
    const cache = await caches.open(`workbox-runtime-${reg.scope}`);
    for (const path of new Set([window.location.pathname, ...APP_PAGES])) {
      if (!(await cache.match(path))) await cache.add(path).catch(() => undefined);
    }
  } catch {
    /* offline support is best-effort */
  }
}
