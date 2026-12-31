// Incrémenter ce nom à chaque modification du shell ou des modules publics.
// Cela force l’activation du nouveau service worker et purge les modules
// précédemment mis en cache, notamment firebase-client.js.
const CACHE_PREFIX = "bleu-massawippi-cockpit-shell-";
const RELEASE = "20261230-b122";
const CACHE = "bleu-massawippi-cockpit-shell-v155";
const SHELL = [
  `./read-diagnostics.mjs?v=${RELEASE}`,
  `./versioned-content.mjs?v=${RELEASE}`,
  `./infrastructure-model.mjs?v=${RELEASE}`, `./infrastructure-ui.mjs?v=${RELEASE}`, `./infrastructure.css?v=${RELEASE}`,
  `./media-catalog.mjs?v=${RELEASE}`, `./lazy-media-preview.mjs?v=${RELEASE}`, "./media-preview-placeholder.svg",
  `./account-menu.mjs?v=${RELEASE}`, `./account-menu.css?v=${RELEASE}`,
  "./members-ui.mjs?v=20261105-v5", "./members-model.mjs?v=20261105-v5",
  "./philanthropy-opportunities.mjs?v=20261113-visual4",
  "./philanthropy-priorities.mjs?v=20261112-priority1",
  "./philanthropy-ui.mjs?v=20261207-deadline1", "./philanthropy-model.mjs?v=20261113-visual4", "./philanthropy.css?v=20261113-visual4",
  `./cache-policy.mjs?v=${RELEASE}`,
  `./auth-profile-session.mjs?v=${RELEASE}`,
  `./session-bar.css?v=${RELEASE}`,
  './annie-requests.mjs?v=20261130-v2.36', './project-list-model.mjs?v=20261130-v2.36',
  `./feedback-widget.mjs?v=${RELEASE}`, `./editorial-cycle-guard.mjs?v=${RELEASE}`,
  `./event-context-window.mjs?v=${RELEASE}`, `./paginated-schedule.mjs?v=${RELEASE}`, `./inline-media-preview.mjs?v=${RELEASE}`, `./sharepoint-video.mjs?v=${RELEASE}`,
  "./workspace-adapter.js?v=20261230-v2.41", "./workspace-v2.js?v=20261230-v2.41", "./workspace-v2.css?v=20261230-v2.41", "./workspace-model.mjs?v=20261230-v2.41",
  "./index.html", `./firebase-config.js?v=${RELEASE}`, `./theme.js?v=${RELEASE}`, `./motion.js?v=${RELEASE}`,
  `./cockpit-ui.js?v=${RELEASE}`, `./content-layout.js?v=${RELEASE}`, `./calendar-export-tools.js?v=${RELEASE}`, `./internal-project-order.js?v=${RELEASE}`, `./firebase-client.js?v=${RELEASE}`, `./project-calendar-model.mjs?v=${RELEASE}`, `./project-calendar.js?v=${RELEASE}`, `./section-navigation.js?v=${RELEASE}`, `./publication-editor-schema.mjs?v=${RELEASE}`, `./editor-studio.js?v=${RELEASE}`, `./control-hints.js?v=${RELEASE}`, `./event-context-data.js?v=${RELEASE}`, `./action-items-ui.js?v=${RELEASE}`, `./notification-recipient.js?v=${RELEASE}`, `./client-health-ui.js?v=${RELEASE}`, `./admin-lazy-data.js?v=${RELEASE}`, `./admin-activity-summary.js?v=${RELEASE}`, `./media-choice-ui.js?v=${RELEASE}`, `./task-progress-ui.js?v=${RELEASE}`, `./completed-task-history.js?v=${RELEASE}`, `./monthly-snapshot-state.js?v=${RELEASE}`, `./view-mode.js?v=${RELEASE}`, `./clarity.css?v=${RELEASE}`, `./project-calendar.css?v=${RELEASE}`, `./view-mode.css?v=${RELEASE}`,
  `./assets/brand/liquid-glass.css?v=${RELEASE}`, "./assets/brand/lac-verre.svg",
  "./manifest.webmanifest", "./icon.svg", "./icons.svg", "./assets/brand/logo-bleu-massawippi-2024.png", "./assets/brand/cockpit-bleu-massawippi-lockup.svg", "./assets/brand/cockpit-bleu-massawippi-icon-192.png", "./assets/brand/cockpit-bleu-massawippi-icon-512.png", "./assets/strategy/reperes-cockpit-2x2.webp"
];

// Only public, explicitly versioned shell assets are eligible. Never use a
// deep link (which can include private identifiers) as a cache key.
const scopeUrl = new URL(self.registration.scope);
const indexUrl = new URL("./index.html", scopeUrl);
const shellUrls = new Set(SHELL.map(resource => new URL(resource, scopeUrl).href));

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE).map((key) => caches.delete(key))))
    .then(() => self.clients.claim())
    .then(() => self.clients.matchAll({ type:"window", includeUncontrolled:true }))
    .then((clients) => clients.forEach((client) => client.postMessage({ type:"cockpit-update-ready", release:RELEASE }))));
});

self.addEventListener("message", (event) => {
  if (event.data?.type !== "cockpit-release-request") return;
  const message = { type:"cockpit-release-info", release:RELEASE };
  if (event.source?.postMessage) event.source.postMessage(message);
  else event.ports?.[0]?.postMessage?.(message);
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const requestUrl = new URL(event.request.url);
  const sameOrigin = requestUrl.origin === self.location.origin;
  if (!sameOrigin || !requestUrl.pathname.startsWith(scopeUrl.pathname)) return;
  if (event.request.headers?.has("authorization") || event.request.headers?.has("range")) return;
  const navigation = event.request.mode === "navigate";
  const shellRequest = navigation || ["script", "style", "worker"].includes(event.request.destination);
  const page = navigation && [scopeUrl.pathname, indexUrl.pathname].includes(requestUrl.pathname);
  const immutableShell = !navigation && !/\.html$/.test(requestUrl.pathname) && shellUrls.has(requestUrl.href);
  if (!shellRequest && !immutableShell) return;
  event.respondWith((async () => {
    // If the browser denies storage, keep the online application usable.
    const cache = await caches.open(CACHE).catch(() => null);
    if (immutableShell && cache) {
      const cached = await cache.match(event.request).catch(() => null);
      if (cached) return cached;
    }
    try {
      const response = await fetch(event.request, shellRequest ? { cache:"no-store" } : undefined);
      const policy = response.headers.get("Cache-Control") || "";
      if (cache && (page || immutableShell) && response.ok && !response.redirected
          && !/private|no-store/i.test(policy) && (!page || !requestUrl.search)) {
        const key = page ? indexUrl.href : event.request;
        event.waitUntil(cache.put(key, response.clone()).catch(() => {}));
      }
      return response;
    } catch {
      if (cache && navigation) {
        const cached = await cache.match(indexUrl.href).catch(() => null);
        if (cached) return cached;
      }
      return new Response("Ressource indisponible hors connexion.", {
        status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" }
      });
    }
  })());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = new URL(event.notification.data?.url || "./?notification=decisions", self.registration.scope).href;
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (windows) => {
    const existing = windows.find((client) => new URL(client.url).origin === new URL(targetUrl).origin);
    if (existing) {
      await existing.focus();
      existing.postMessage({ type: "cockpit-open-attention" });
      return;
    }
    await self.clients.openWindow(targetUrl);
  }));
});
