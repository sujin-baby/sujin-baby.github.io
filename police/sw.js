/* 인강 복습 앱 서비스워커 (police/sw.js)
   · 오프라인에서도 앱이 열리도록 앱 셸을 기기에 저장한다
   · data.js·app.js·style.css 는 index.html 에서 ?v=버전 을 붙여 부르므로,
     새 버전을 배포하면 URL 이 달라져 자동으로 새 파일을 받는다(예전 캐시는 activate에서 청소)
   · 수진 님 12/03: "sw.js 404 뜨지 않게 하고 오프라인 캐시도 되게" */
<<<<<<< Updated upstream
<<<<<<< Updated upstream
var VER = '202612032645';
=======
var VER = '20261204000117';
>>>>>>> Stashed changes
=======
var VER = '20261204000205';
>>>>>>> Stashed changes
var CACHE = 'police-' + VER;
var SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon.svg',
  './icon-180.png',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      /* 한 파일이 없어도 설치는 계속한다 */
      return Promise.all(SHELL.map(function (u) {
        return c.add(u).catch(function () {});
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (ks) {
      return Promise.all(ks.filter(function (k) {
        return k.indexOf('police-') === 0 && k !== CACHE;
      }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (x) { return; }
  if (url.origin !== location.origin) return;

  /* 페이지 이동은 네트워크 우선 → 새로 배포한 화면이 바로 보인다 */
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then(function (r) {
        if (r && r.ok) { var cp = r.clone(); caches.open(CACHE).then(function (c) { c.put(req, cp); }); }
        return r;
      }).catch(function () {
        return caches.match(req).then(function (m) { return m || caches.match('./index.html'); });
      })
    );
    return;
  }

  /* 앱 파일은 저장본을 먼저 쓰고(빠름·오프라인), 뒤에서 새 파일로 조용히 갱신 */
  e.respondWith(
    caches.match(req).then(function (hit) {
      var net = fetch(req).then(function (r) {
        if (r && r.ok) { var cp = r.clone(); caches.open(CACHE).then(function (c) { c.put(req, cp); }); }
        return r;
      }).catch(function () { return hit; });
      return hit || net;
    })
  );
});
