const CACHE_NAME = 'relashon-187-maint-v98';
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
  if (req.mode === 'navigate' || /\.html?$/i.test(url.pathname) || url.pathname.endsWith('/')) return;
  if (!/\.(?:css|js|png|svg|ico|webp|json)$/i.test(url.pathname)) return;

  event.respondWith(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.match(req).then(function (cached) {
        var net = fetch(req).then(function (res) {
          if (res && res.ok && res.status === 200) cache.put(req, res.clone());
          return res;
        }).catch(function () { return cached; });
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
    data: { url: url || './mobile.html' }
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
  var data = {};
  if (event.data) {
    try { data = event.data.json(); }
    catch (e) { data = { title: '׳¨׳׳´׳©׳•׳ 187', body: event.data.text() }; }
  }
  event.waitUntil(
    showSafeNotification(
      data.title || '׳¨׳׳´׳©׳•׳ 187 ג€¢ ׳”׳×׳¨׳׳” ׳—׳“׳©׳”',
      data.body || '׳¢׳“׳›׳•׳ ׳—׳“׳© ׳׳׳¢׳¨׳›׳× ׳׳©׳›׳× ׳—׳˜׳™׳‘׳” 187',
      (data.data && data.data.url) || './mobile.html',
      data.tag
    )
  );
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var urlToOpen = (event.notification.data && event.notification.data.url) || './mobile.html';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (clientList) {
      for (var i = 0; i < clientList.length; i++) {
        if ('focus' in clientList[i]) return clientList[i].focus();
      }
      if (clients.openWindow) return clients.openWindow(urlToOpen);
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
        return showSafeNotification(d.title, d.body, d.url, d.tag);
      })
    );
  }
});
