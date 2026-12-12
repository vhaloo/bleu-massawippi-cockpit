// Incrémenter ce nom à chaque modification du shell ou des modules publics.
// Cela force l’activation du nouveau service worker et purge les modules
// précédemment mis en cache, notamment firebase-client.js.
const CACHE_PREFIX = "bleu-massawippi-cockpit-shell-";
const RELEASE = "20261211-b120";
const CACHE = "bleu-massawippi-cockpit-shell-v153";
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
  "./workspace-adapter.js?v=20261211-v2.39", "./workspace-v2.js?v=20261211-v2.39", "./workspace-v2.css?v=20261211-v2.39", "./workspace-model.mjs?v=20261211-v2.39",
  "./", "./index.html", `./firebase-config.js?v=${RELEASE}`, `./theme.js?v=${RELEASE}`, `./motion.js?v=${RELEASE}`,
  `./cockpit-ui.js?v=${RELEASE}`, `./content-layout.js?v=${RELEASE}`, `./calendar-export-tools.js?v=${RELEASE}`, `./internal-project-order.js?v=${RELEASE}`, `./firebase-client.js?v=${RELEASE}`, `./project-calendar-model.mjs?v=${RELEASE}`, `./project-calendar.js?v=${RELEASE}`, `./section-navigation.js?v=${RELEASE}`, `./publication-editor-schema.mjs?v=${RELEASE}`, `./editor-studio.js?v=${RELEASE}`, `./control-hints.js?v=${RELEASE}`, `./event-context-data.js?v=${RELEASE}`, `./action-items-ui.js?v=${RELEASE}`, `./notification-recipient.js?v=${RELEASE}`, `./client-health-ui.js?v=${RELEASE}`, `./admin-lazy-data.js?v=${RELEASE}`, `./admin-activity-summary.js?v=${RELEASE}`, `./media-choice-ui.js?v=${RELEASE}`, `./task-progress-ui.js?v=${RELEASE}`, `./completed-task-history.js?v=${RELEASE}`, `./monthly-snapshot-state.js?v=${RELEASE}`, `./view-mode.js?v=${RELEASE}`, `./clarity.css?v=${RELEASE}`, `./project-calendar.css?v=${RELEASE}`, `./view-mode.css?v=${RELEASE}`,
  `./assets/brand/liquid-glass.css?v=${RELEASE}`, "./assets/brand/lac-verre.svg",
  "./manifest.webmanifest", "./icon.svg", "./icons.svg", "./assets/brand/logo-bleu-massawippi-2024.png", "./assets/brand/cockpit-bleu-massawippi-lockup.svg", "./assets/brand/cockpit-bleu-massawippi-icon-192.png", "./assets/brand/cockpit-bleu-massawippi-icon-512.png", "./assets/strategy/reperes-cockpit-2x2.webp"
];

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
  // Authenticated Microsoft/Firebase traffic never goes through a public cache.
  if (!sameOrigin) return;
  const shellRequest = sameOrigin && (event.request.mode === "navigate" || ["script", "style", "worker"].includes(event.request.destination));
  const immutableShell = event.request.mode !== 'navigate' && !/\.html$/.test(requestUrl.pathname)
    && SHELL.some(resource => new URL(resource,self.registration.scope).href === requestUrl.href);
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (immutableShell) { const cached = await cache.match(event.request); if (cached) return cached; }
    return fetch(event.request, shellRequest ? { cache:"no-store" } : undefined).then((response) => {
    if (response.ok && sameOrigin) {
      const copy = response.clone();
      event.waitUntil(cache.put(event.request, copy).catch(()=>{}));
    }
    return response;
  }).catch(async () => {
    const cached = await cache.match(event.request);
    if (cached) return cached;
    if (event.request.mode === "navigate") { const page = await cache.match("./index.html"); if (page) return page; }
    return new Response("Ressource indisponible hors connexion.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  });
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
