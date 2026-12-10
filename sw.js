const CACHE_NAME = 'relashon-187-v128-maint';
const ICON_URL = './icon-192.png';

self.addEventListener('install', function () {
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(
          keys.filter(function (k) { return k !== CACHE_NAME; })
              .map(function (k) { return caches.delete(k); })
        );
      })
      .then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (!req || req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;

  // Network-First with Cache Fallback for HTML navigations (enables real Offline Field Mode!)
  if (req.mode === 'navigate' || /\.html?$/i.test(url.pathname) || url.pathname.endsWith('/')) {
    event.respondWith(
      fetch(req).then(function (res) {
        if (res && res.ok && res.status === 200) {
          var copy = res.clone();
          caches.open(CACHE_NAME).then(function (c) { c.put(req, copy); }).catch(function () {});
        }
        return res;
      }).catch(function () {
        return caches.match(req).then(function (hit) {
          return hit || caches.match('./mobile.html') || caches.match('./index.html');
        });
      })
    );
    return;
  }

  // Stale-While-Revalidate for static assets
  if (!/\.(?:css|js|png|svg|ico|webp|json)$/i.test(url.pathname)) return;
  event.respondWith(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.match(req).then(function (cached) {
        var net = fetch(req).then(function (res) {
          if (res && res.ok && res.status === 200) cache.put(req, res.clone());
          return res;
        }).catch(function () {
          return cached || new Response('', { status: 503, statusText: 'Offline' });
        });
        return cached || net;
      });
    })
  );
});

function showSafeNotification(title, body, url, tag) {
  var absIcon = new URL(ICON_URL, self.registration.scope).href;
  var fullOpts = {
    body: body || '׳¢׳“׳›׳•׳ ׳—׳“׳© ׳׳׳¢׳¨׳›׳× ׳׳©׳›׳× ׳—׳˜׳™׳‘׳” 187',
    icon: absIcon,
    badge: absIcon,
    dir: 'rtl',
    lang: 'he',
    tag: tag || ('relashon-' + Date.now()),
    data: { url: url || './' }
  };
  return self.registration.showNotification(title || '׳¨׳׳´׳©׳•׳ 187', fullOpts)
    .catch(function () {
      return self.registration.showNotification(title || '׳¨׳׳´׳©׳•׳ 187', {
        body: body || '',
        icon: absIcon
      });
    });
}

self.addEventListener('push', function (event) {
  var raw = {};
  if (event.data) {
    try { raw = event.data.json(); }
    catch (e) { raw = { title: '׳¨׳׳´׳©׳•׳ 187', body: event.data.text() }; }
  }
  var notif = raw.notification || {};
  var d = raw.data || {};
  var title = notif.title || d.title || raw.title || '׳¨׳׳´׳©׳•׳ 187 ג€¢ ׳”׳×׳¨׳׳” ׳—׳“׳©׳”';
  var body = notif.body || d.body || raw.body || '׳¢׳“׳›׳•׳ ׳—׳“׳© ׳׳׳¢׳¨׳›׳× ׳׳©׳›׳× ׳—׳˜׳™׳‘׳” 187';
  var link = (raw.fcmOptions && raw.fcmOptions.link) || d.url || './';
  var tag = notif.tag || d.tag || raw.tag;
  event.waitUntil(showSafeNotification(title, body, link, tag));
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var urlToOpen = (event.notification.data && event.notification.data.url) || './';
  var absUrl = self.registration.scope;
  try {
    var parsed = new URL(urlToOpen, self.registration.scope);
    if (parsed.origin === self.location.origin && parsed.href.indexOf(self.registration.scope) === 0) absUrl = parsed.href;
  } catch (e) {}
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (clientList) {
      for (var i = 0; i < clientList.length; i++) {
        var client = clientList[i];
        if (client && 'focus' in client) {
          try { client.postMessage({ type: 'RELASHON_NAVIGATE', url: absUrl }); } catch (e) {}
          return client.focus();
        }
      }
      if (clients.openWindow) return clients.openWindow(absUrl);
    })
  );
});

self.addEventListener('message', function (event) {
  var d = event.data || {};
  if (d.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }
  if (d.type === 'SHOW_NOTIFICATION') {
    var delay = Math.min(Math.max(Number(d.delayMs) || 0, 0), 15000);
    event.waitUntil(
      new Promise(function (resolve) { setTimeout(resolve, delay); }).then(function () {
        return showSafeNotification(d.title, d.body, d.url || './', d.tag);
      })
    );
  }
});
