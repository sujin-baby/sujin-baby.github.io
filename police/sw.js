/* 인강 복습 앱 서비스워커 (police/sw.js)
   · 오프라인에서도 앱이 열리도록 가벼운 앱 셸(아이콘·manifest·index.html navigate 폴백)만 기기에 저장한다
   · data.js(6.6MB)·app.js(1.2MB)·lib.js·style.css 와 mp3·pdf 같은 대용량/버전(?v=) 리소스는
     가로채지 않고 브라우저 네이티브 HTTP 로더로 바로 넘긴다 (2026-12-23)
     — 예전에는 fetch 핸들러가 큰 앱 파일까지 caches.match + r.clone() + caches.put()으로 복사해서
       iPhone Safari 저전력 모드에서 ?v=가 바뀌면 6.6MB data.js를 가로채다 끊겨 정적 0/0 화면으로 멈췄다
   · VER이 바뀌면 activate에서 예전 police-* 캐시를 지운다 */
var VER = '202612231715';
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

/* 서비스워커가 가로채지 않는 리소스 — 브라우저가 직접 받는다 */
var BYPASS_NAMES = { 'data.js': 1, 'app.js': 1, 'lib.js': 1, 'style.css': 1, 'sw.js': 1 };
var BYPASS_EXT = /\.(mp3|m4a|wav|ogg|mp4|webm|mov|pdf|zip|woff2?|ttf|otf)$/i;
function mmBypass(url) {
  var name = url.pathname.split('/').pop();
  if (BYPASS_NAMES[name]) return true;
  if (BYPASS_EXT.test(url.pathname)) return true;
  if (url.searchParams.has('v')) return true;   /* ?v= 버전 쿼리가 붙은 파일은 브라우저 HTTP 캐시에 맡긴다 */
  return false;
}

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

  /* 큰 앱 파일·버전 쿼리 리소스는 가로채지 않는다 — return만 하고 respondWith하지 않으면 브라우저가 직접 받는다 */
  if (mmBypass(url)) return;

  /* 그 밖의 가벼운 앱 셸(아이콘·manifest)만 저장본을 먼저 쓰고(빠름·오프라인), 뒤에서 조용히 갱신 */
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
