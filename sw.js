/* 날짜 계산기 전용 오프라인 캐시. 같은 도메인의 다른 앱 캐시를 정리하지 않는다. */
'use strict';
var CACHE_NAME = 'date-calc-v7';
var ROOT = new URL('./', self.location.href);
var CORE = [
  './', './index.html', './manifest.json', './icon.svg', './icon-192.png',
  './icon-512.png', './apple-touch-icon.png', './vendor/tailwind-3.4.17-cdn.js',
  './vendor/lucide-0.469.0.min.js', './vendor/lunar-1.7.1.js'
];
self.addEventListener('install', function (event) {
  event.waitUntil(caches.open(CACHE_NAME).then(function (cache) { return cache.addAll(CORE); })
    .then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (event) {
  event.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (key) { return /^date-calc-v\d+$/.test(key) && key !== CACHE_NAME; })
      .map(function (key) { return caches.delete(key); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('message', function (event) {
  if (event.data === 'skipWaiting') self.skipWaiting();
});
self.addEventListener('fetch', function (event) {
  if (event.request.method !== 'GET') return;
  var url = new URL(event.request.url);
  if (url.origin !== ROOT.origin || url.pathname.indexOf(ROOT.pathname) !== 0) return;
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).catch(function () {
      return caches.open(CACHE_NAME).then(function (cache) {
        return cache.match('./index.html').then(function (fallback) { return fallback || Response.error(); });
      });
    }));
    return;
  }
  event.respondWith(caches.open(CACHE_NAME).then(function (cache) {
    return cache.match(event.request).then(function (hit) { return hit || fetch(event.request); });
  }));
});