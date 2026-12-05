/* ================================================================
 * 올인원 날짜 계산기 — 서비스 워커 (PWA 오프라인 캐시)
 * GitHub Pages 하위 경로(/date/)와 file:// 더블클릭 모두 대응하도록
 * 앱 자체 경로는 상대 경로(./)로 지정합니다.
 * ================================================================ */
'use strict';

var CACHE_NAME = 'date-calc-v4';
var CDN_ORIGINS = ['https://cdn.tailwindcss.com', 'https://cdn.jsdelivr.net'];
/* 핵심 자산: 앱 자체 + CDN 라이브러리(스타일·아이콘·음력)를 함께 캐시 → 첫 방문 후 오프라인 동작 */
var CORE_ASSETS = [
  './', './index.html', './manifest.json', './icon.svg',
  './icon-192.png', './icon-512.png', './apple-touch-icon.png',
  'https://cdn.tailwindcss.com',
  'https://cdn.jsdelivr.net/npm/lucide@0.469.0/dist/umd/lucide.min.js',
  'https://cdn.jsdelivr.net/npm/lunar-javascript@1.7.1/lunar.js'
];

function cacheCore(cache) {
  // 일시적 CDN 오류 하나가 전체 설치를 막지 않도록 자산별로 캐시
  return Promise.all(CORE_ASSETS.map(function (url) {
    return cache.add(url).catch(function () {});
  }));
}

/* 설치: 핵심 자산을 미리 캐시하고 즉시 새 버전으로 교체 */
self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cacheCore)
      .then(function () { return self.skipWaiting(); })
  );
});

/* 활성화: 이전 버전 캐시 정리 + 바로 제어 */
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

/* 새 서비스 워커가 대기하지 않고 바로 활성화되도록 (페이지에서 skipWaiting 요청 시) */
self.addEventListener('message', function (event) {
  if (event.data === 'skipWaiting') self.skipWaiting();
});

function isCacheable(urlStr) {
  if (urlStr.indexOf(self.location.origin) === 0) return true;
  return CDN_ORIGINS.some(function (origin) { return urlStr.indexOf(origin) === 0; });
}

/* ================================================================
 * 요청 처리
 * - 내비게이션(페이지 자체): 네트워크 우선 → 배포 후 설치형 PWA도
 *   항상 최신 index.html 을 받아오도록 보장. 실패 시 캐시로 폴백(오프라인).
 * - 그 외 자산(CDN 등): 캐시 우선, 없으면 네트워크 → 성공 시 캐시에 저장.
 * ================================================================ */
self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).then(function (res) {
        if (!res.ok) throw new Error('bad response');
        if (isCacheable(req.url)) {
          var copy = res.clone();
          caches.open(CACHE_NAME).then(function (cache) { cache.put(req, copy); });
        }
        return res;
      }).catch(function () {
        return caches.match(req).then(function (hit) {
          return hit || caches.match('./index.html').then(function (fallback) {
            return fallback || Response.error();
          });
        });
      })
    );
    return;
  }
  event.respondWith(
    caches.match(req).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) {
        if (res.ok && isCacheable(req.url)) {
          var copy = res.clone();
          caches.open(CACHE_NAME).then(function (cache) { cache.put(req, copy); });
        }
        return res;
      }).catch(function () {
        return Response.error();
      });
    })
  );
});
