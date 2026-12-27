const CACHE_VERSION = "vocab-speak-offline-v3";
const SHELL_CACHE = `${CACHE_VERSION}-shell`;
const RUNTIME_CACHE = `${CACHE_VERSION}-runtime`;
const OFFLINE_URL = "/offline.html";

const IS_LOCALHOST =
  self.location.hostname === "localhost" || self.location.hostname === "127.0.0.1";

const STATIC_ASSET_PATTERNS = [
  /^\/_next\/static\//,
  /^\/manifest\.json$/,
  /^\/app-icons\//,
  /^\/favicon\//,
  /^\/icons\//,
  /^\/og\//,
  /^\/logos\//,
  /^\/sounds\//,
  /^\/resources\//,
  /^\/data\//,
  /^\/api\/audio\/(en|bn)\b/,
  /^\/api\/ielts-vocab\//,
  /^\/api\/bd-exam-vocab\/(?!mock\b)/,
  /^\/api\/ielts-mock\//,
];

const CAN_CACHE_GET = (request) => request.method === "GET";

function isSameOrigin(request) {
  return new URL(request.url).origin === self.location.origin;
}

function isStaticAsset(request) {
  if (!isSameOrigin(request)) return false;
  const pathname = new URL(request.url).pathname;
  return STATIC_ASSET_PATTERNS.some((pattern) => pattern.test(pathname));
}

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;

  const response = await fetch(request);
  if (response && response.ok) {
    const cache = await caches.open(RUNTIME_CACHE);
    cache.put(request, response.clone());
  }
  return response;
}

async function networkFirst(request) {
  try {
    const response = await fetch(request);
    if (response && response.ok) {
      const cache = await caches.open(RUNTIME_CACHE);
      cache.put(request, response.clone());
    }
    return response;
  } catch (error) {
    const cached = await caches.match(request);
    if (cached) return cached;
    if (request.mode === "navigate") {
      return caches.match(OFFLINE_URL);
    }
    throw error;
  }
}

self.addEventListener("install", (event) => {
  if (!IS_LOCALHOST) {
    event.waitUntil(
      caches.open(SHELL_CACHE).then((cache) => cache.addAll([OFFLINE_URL, "/", "/manifest.json"]))
    );
  }
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) =>
            IS_LOCALHOST
              ? key.startsWith("vocab-speak-offline-")
              : key.startsWith("vocab-speak-offline-") && key !== SHELL_CACHE && key !== RUNTIME_CACHE
          )
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  // Never intercept or cache Next.js dev chunks on localhost
  if (IS_LOCALHOST) {
    return;
  }

  const { request } = event;

  if (!CAN_CACHE_GET(request)) {
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(networkFirst(request));
    return;
  }

  if (isStaticAsset(request)) {
    event.respondWith(cacheFirst(request));
    return;
  }

  if (isSameOrigin(request) && new URL(request.url).pathname === "/") {
    event.respondWith(networkFirst(request));
  }
});

// ---------------------------------------------------------------------------
// Duolingo-style Web Push Notifications
// ---------------------------------------------------------------------------
self.addEventListener("push", (event) => {
  let payload = {
    title: "Vocab Speak",
    body: "আজকের ইংরেজি শব্দগুলো প্র্যাকটিস করার সময় হয়েছে!",
    url: "/dashboard",
    tag: "vocabspeak-reminder",
    icon: "/app-icons/icon-192x192.png",
    badge: "/favicon/favicon-96x96.png",
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = {
        ...payload,
        ...(parsed && typeof parsed === "object" ? parsed : {}),
      };
    } catch {
      const text = event.data.text();
      if (text) payload.body = text;
    }
  }

  const options = {
    body: payload.body,
    icon: payload.icon || "/app-icons/icon-192x192.png",
    badge: payload.badge || "/favicon/favicon-96x96.png",
    tag: payload.tag || "vocabspeak-reminder",
    renotify: true,
    vibrate: [120, 60, 120],
    data: {
      url: payload.url || "/dashboard",
    },
  };

  event.waitUntil(self.registration.showNotification(payload.title || "Vocab Speak", options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl =
    (event.notification && event.notification.data && event.notification.data.url) || "/dashboard";

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windowClients) => {
      const fullTarget = new URL(targetUrl, self.location.origin).href;

      for (const client of windowClients) {
        if (client.url.startsWith(self.location.origin) && "focus" in client) {
          return client.focus().then((focused) => {
            if (focused && "navigate" in focused && focused.url !== fullTarget) {
              return focused.navigate(fullTarget);
            }
            return focused;
          });
        }
      }

      if (self.clients.openWindow) {
        return self.clients.openWindow(fullTarget);
      }
      return undefined;
    })
  );
});
