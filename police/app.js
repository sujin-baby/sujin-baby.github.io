window.__policeErrors = [];
window.addEventListener('error', function (e) { try { window.__policeErrors.push(String(e.message)); } catch (x) {} });
window.addEventListener('unhandledrejection', function (e) { try { window.__policeErrors.push('promise:' + e.reason); } catch (x) {} });
(function () {
  'use strict';
  var D = window.POLICE_DATA;
  /* 2026-12-04 지텔프 Level 2 합격 — 지텔프는 화면에서 내리고 형사법·경찰학·범죄학 3과목만 쓴다.
     data.js 안의 지텔프 문항(273개)은 참고용으로 그대로 두고, 앱이 읽는 목록에서만 뺀다.
     → 과목 탭·문제 수 집계·진도율·모의고사·검색·암기표 어디에도 지텔프가 섞이지 않는다 */
  var OFF_SUBJ = { gtelp: 1 };
  D.subjects = (D.subjects || []).filter(function (s) { return !OFF_SUBJ[s.id]; });
  /* v7.3.97: 원문 없이 풀 수 없거나 정답이 없는 문항(q.hide)은 학습·모의고사·채점·검색에서 통째로 뺀다 */
  D.questions = (D.questions || []).filter(function (q) { return !OFF_SUBJ[q.s] && !q.hide; });
  var SKEY = 'police-review-v2';
  var OLDKEY = 'police-review-v1';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };
  var dstr = function (d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  var todayStr = function () { return dstr(new Date()); };
  var ydayStr = function () { var d = new Date(); d.setDate(d.getDate() - 1); return dstr(d); };

  /* ---------- data maps ---------- */
  var SUBJ = {}, COURSE = {};
  D.subjects.forEach(function (s) {
    SUBJ[s.id] = s;
    s.courses.forEach(function (c) { c.subj = s; COURSE[c.id] = c; });
  });
  /* 2026년 2차 순경 기출 100문항: 강좌 목록에는 넣지 않고 문제 은행(COURSE)에만 등록한다.
     → 미니 모의고사·키워드 검색·오답노트·약점 단원에서 과목 기출로 함께 잡힌다. */
  (D.examCourses || []).forEach(function (c) {
    if (!SUBJ[c.sub]) return;
    c.subj = SUBJ[c.sub];
    COURSE[c.id] = c;
  });
  var QBY = {};   // course -> unit -> [q]
  D.questions.forEach(function (q) {
    /* 해설 속 [[핵심구문]] 마커는 해설 패널(expHtml)에서만 쓴다.
       검색 결과·카드 뒷면·오답노트처럼 날것으로 보이는 곳에는 대괄호가 새지 않게 q.e는 지운 글자로 둔다. */
    if (q.e && q.e.indexOf('[[') >= 0) {
      q.eh = q.e;
      q.e = q.e.replace(/\[\[|\]\]/g, '');
    }
    (QBY[q.c] = QBY[q.c] || {});
    (QBY[q.c][q.u] = QBY[q.c][q.u] || []).push(q);
  });

  /* ---------- 강좌 자체 문제 · 모의고사 회차 강의 · 주제 (2026-12-07 v5) ----------
     ① 단원에 bs(기준 문제은행 연결)가 있으면 예전에는 bs 만 열고, 그 강좌에 직접 들어 있는 문제(q.c === 강좌)는
        어떤 강의를 체크해도 열리지 않았다 (27년 각론 올인원 178 · 경찰학 기출 모의고사 77 · 형사법 기출 20 ·
        2026 동형/파이널 838문항). → unitBanks 가 자기 단원도 함께 돌려준다.
     ② 동형·실전 모의고사 강좌는 강의 = 회차 해설이다 (강의 제목 "동형 모의고사 3회 08번" = 3회 8번부터 해설).
        문항(출처의 회차 + 문항 id 끝 번호)을 그 해설 강의 번호 q.l 에 묶는다. 데이터에 q.l 이 있으면 그대로 쓴다.
     ③ q.tp = '문제은행:단원'(예 'crim_g:5' 공범) — 이 문제의 주제. 기본 강좌에서 그 주제를 배우면 열린다.
        q.tp 가 있으면 자기 단원(q.u) 대신 주제로 열고, 약점 단원·문제 태그도 주제 이름으로 보인다.
     열리는 규칙 (inScope · poolForUnit · poolForLecture 가 같은 규칙을 쓴다)
        · q.l 이 있고 그 강의를 체크했다            → 열림
        · q.tp 가 있다                            → 그 주제 단원이 열렸으면 열림
        · q.l 만 있다                             → 강의를 체크해야만 열림 (단원 q.u 는 라벨일 뿐)
        · 둘 다 없다                              → 예전처럼 자기 단원(q.c:q.u)이 열리면 열림 */
  var QL = {};   // course -> lecture -> [q]   (q.l)
  var TOPQ = {};   // 'course:unit' -> 그 단원을 '주제'로 갖는 문제 (q.tp 로 옮겨 온 것 포함, q.l 전용 문제 제외)
  (function () {
    var MOCK = /(동형|실전)\s*모의고사\s*(\d+)회(?:\s*(\d+)번)?/;
    Object.keys(QBY).forEach(function (cid) {
      var c = COURSE[cid];
      if (!c || !c.lec || c.kind === 'gp') return;
      var st = [];
      c.lec.forEach(function (L) {
        var m = String(L.t || '').match(MOCK);
        if (m) st.push({ k: m[1], r: Number(m[2]), s: m[3] ? Number(m[3]) : 1, n: L.n });
      });
      if (!st.length) return;
      Object.keys(QBY[cid]).forEach(function (u) {
        QBY[cid][u].forEach(function (q) {
          if (q.l != null) return;
          var m = String(q.src || '').match(MOCK), no = Number(String(q.i).split('-').pop());
          if (!m || !(no > 0)) return;
          var best = null;
          st.forEach(function (x) { if (x.k === m[1] && x.r === Number(m[2]) && x.s <= no && (!best || x.s > best.s)) best = x; });
          if (best) q.l = best.n;
        });
      });
    });
    D.questions.forEach(function (q) {
      if (q.gp) return;
      if (Array.isArray(q.tp)) q.tp = q.tp[0] + ':' + q.tp[1];
      if (q.tp) {
        var tp = String(q.tp).split(':'), tc = COURSE[tp[0]];
        if (!tc || !tc.units || !tc.units[Number(tp[1])]) { try { console.warn('q.tp 무시(없는 단원):', q.i, q.tp); } catch (e) {} delete q.tp; }
        else q.tp = tp[0] + ':' + Number(tp[1]);
      }
      if (q.l != null) {
        q.l = Number(q.l);
        var m = QL[q.c] || (QL[q.c] = {});
        (m[q.l] = m[q.l] || []).push(q);
      }
      var k = q.tp || (q.l == null ? q.c + ':' + q.u : '');
      if (k) (TOPQ[k] = TOPQ[k] || []).push(q);
    });
  })();

  /* ---------- 강의 정확 매핑 (2026-12-22) ----------
     범죄학(cri)·형사법(c4634·crim_g·crim_s·crim_e) 2,418문항에 q.lm = { c: 과정, l: 강의 번호 } 가 붙어 있다.
     poolForLecture 은 이 강의에 정확히 매핑된 문항(lmQs) + 그 강의 해설 문항(lecQs)만 내고,
     매핑이 0개인 강의는 단원 전체로 채우지 않고 빈 목록(준비 중)으로 둔다 — 안 들은 강의 문제가 섞이지 않게. */
  var LM_COURSE = { cri: 1, c4634: 1, crim_g: 1, crim_s: 1, crim_e: 1 };
  var LMQ = {};   // 'course:lecture' -> [q]
  D.questions.forEach(function (q) {
    if (q.lm && q.lm.c != null && q.lm.l != null) {
      var lk = q.lm.c + ':' + Number(q.lm.l);
      (LMQ[lk] = LMQ[lk] || []).push(q);
    }
  });
  function lmQs(cid, n) { return LMQ[cid + ':' + Number(n)] || []; }

  /* ---------- 시험 일정 ---------- */
  var DTARGET = '2027-08-21';            // 2027년 2차 경행경채 필기 (예상일)
  var GTELP = '2026-11-29';              // 2026-12-04 합격한 지텔프 응시일 — 화면에서는 더 쓰지 않는다
  var ENDLESS = 999;                     // [끝까지] — 체크한 진도 안에서만, 개수 상한만 없앤다(99 상한 없음)

  /* ---------- 커리큘럼 3트랙 (기본+심화 / 네친구 / 기출이론) ---------- */
  var CURRI_TRACKS = [
    { id: 'basic', n: '기본+심화', short: '기본+심화' },
    { id: 'ne4', n: '네친구 (요약)', short: '네친구' },
    { id: 'gichul', n: '기출이론', short: '기출이론' }
  ];
  var TRACK_MAP = {
    cri: { basic: 'cri', ne4: 'c3747', gichul: 'c4035' },
    crim: { basic: 'c4634', ne4: 'c4390', gichul: 'c4566' },
    pol: { basic: 'c4036', ne4: 'c4367', gichul: 'c4579' }
  };

  var RANKS = [
    { n: '순경', xp: 0, e: '👮' },
    { n: '경장', xp: 300, e: '🎖️' },
    { n: '경사', xp: 900, e: '🏅' },
    { n: '경위', xp: 2000, e: '🥇' },
    { n: '경감', xp: 4000, e: '⭐' },
    { n: '경정', xp: 8000, e: '🌟' },
    { n: '총경', xp: 15000, e: '💫' }
  ];
  var CHALLENGES = [
    { id: 'c10', t: '오늘 10문제 풀기', need: 10 },
    { id: 'combo', t: '5연속 정답 만들기', need: 5 },
    { id: 'xp', t: 'P 100 모으기', need: 100 },
    { id: 'lec', t: '강의 2개 체크하기', need: 2 }
  ];

  /* ============================================================
     📝 내 오답 공식 암기장 — 기본 14개
     수진 님이 메모장에 적어 두신 정리본(오타·띄어쓰기 교정, 시험장 팁 보강).
     t: 유형(ing 동명사 · to to부정사 · tense 시제·조동사 · link 연결어·기타)
     ============================================================ */
  var GB_BASE = [
    { id: 'b01', t: 'ing', f: 'without + ~ing', m: '~하지 않고', tip: '전치사 뒤는 무조건 동명사(~ing)' },
    { id: 'b02', t: 'ing', f: 'imagine + ~ing', m: '~하는 것을 상상하다' },
    { id: 'b03', t: 'ing', f: 'postpone + ~ing', m: '~하는 것을 연기하다' },
    { id: 'b04', t: 'ing', f: 'advise + ~ing', m: '~하는 것을 권하다', tip: '뒤에 목적어(A)가 없으면 바로 ~ing' },
    { id: 'b05', t: 'ing', f: 'be busy + ~ing', m: '~하느라 바쁘다' },
    { id: 'b06', t: 'ing', f: 'depict + ~ing', m: '~를 묘사하다' },
    { id: 'b07', t: 'to', f: 'be likely + to부정사', m: '~할 가능성이 크다' },
    { id: 'b08', t: 'to', f: 'want + to부정사', m: '~하기를 원하다' },
    { id: 'b09', t: 'to', f: 'motivate A to B', m: 'A가 B하도록 동기를 부여하다' },
    { id: 'b10', t: 'to', f: 'remind A to B', m: 'A에게 B를 상기시키다' },
    { id: 'b11', t: 'tense', f: 'at the moment / until / up until then', m: '과거 시점 단서 → 과거완료(had p.p.)', tip: 'until·up until then 뒤에 과거 시점(then·과거동사)이 오면 had been ~ing (up until then = 그때까지)' },
    { id: 'b12', t: 'tense', f: 'should vs must', m: '보기에 둘 다 같이 있으면 둘 다 오답 확률이 높아요', tip: '권고·당위는 should, 강한 의무는 must — 소거법으로 지우기' },
    { id: 'b13', t: 'link', f: '빈칸 뒤 콤마(,)', m: '접속부사 자리', tip: 'Nevertheless(그럼에도) · As a result(결과적으로) · However(하지만)' },
    { id: 'b14', t: 'link', f: '빈칸 뒤 명사 vs 주어+동사', m: '명사만 → 전치사(Despite) / S+V → 접속사(Although·Even though)', tip: 'Despite 뒤에 S+V가 오면 무조건 탈락! Supposing that = If' }
  ];
  var GB_TYPES = [
    { k: 'ing', n: '~ing', card: '동명사 ~ing' },
    { k: 'to', n: 'to부정사', card: 'to부정사' },
    { k: 'tense', n: '시제·조동사', card: '시제·조동사' },
    { k: 'link', n: '연결어', card: '연결어·기타' }
  ];

  /* ---------- state ---------- */
  var S = {
    xp: 0, streak: { n: 0, last: '', best: 0 }, checked: {}, wrong: {}, memos: {},
    ans: 0, ok: 0, muted: false, subj: 'cri', course: {}, qlen: 10, mix: false, days: {},
    dday: DTARGET, ddayNote: '예상일', unit: {}, node: {}, qok: {}, gpSeeded: false, goal: { xp: 50, q: 10 }, bestCombo: 0,
    planLog: {}, planSubj: '', planPerDay: 2, speedBest: 0,
    xpSpent: 0, shields: {}, cards: {}, gpLast: {}, bossWins: 0,
    routine: { d: '', w: 0, p: 0, o: 0 }, focus: { d: '', s: 0, len: 25 }
  };
  try {
    var raw = localStorage.getItem(SKEY);
    if (!raw) raw = localStorage.getItem(OLDKEY);       // 이전 버전 기록 이어받기
    if (raw) {
      var p = JSON.parse(raw);
      Object.keys(p).forEach(function (k) { S[k] = p[k]; });
    }
  } catch (e) {}
  function normalizeState() {
    if (!S.streak) S.streak = { n: 0, last: '', best: 0 };
    if (!S.course) S.course = {};
    if (!S.checked) S.checked = {};
    if (!S.wrong) S.wrong = {};
    /* 📝 내 메모 — 문제 id별로 적어 둔 글 (12/05) */
    if (!S.memos || typeof S.memos !== 'object') S.memos = {};
    if (!S.days) S.days = {};
    if (!S.unit) S.unit = {};
    if (!S.node) S.node = {};
    if (!S.qok) S.qok = {};
    if (!S.goal) S.goal = { xp: 50, q: 10 };
    if (!S.dday) S.dday = DTARGET;
    if (!S.planLog) S.planLog = {};
    if (!S.dayGoal) S.dayGoal = 30;   /* 오늘 목표 문제 수 (기본 30) */
    /* 🔥 오늘의 합격 루틴 진행도 · 과목별 마지막 학습일 (12/06) */
    if (!S.run || typeof S.run !== 'object') S.run = { d: '', step: 0, cur: 0 };
    if (!S.lastSubj || typeof S.lastSubj !== 'object') S.lastSubj = {};
    /* 🗓️ 문항별 풀이 기록 S.qd[id] = [마지막으로 푼 날, 푼 횟수, 마지막에 맞혔으면 1] (2026-12-07)
       → 누적 복습·오늘 강의 문제가 '안 푼 것·가장 오래 안 본 것'부터 꺼내는 데 쓴다 */
    if (!S.qd || typeof S.qd !== 'object') S.qd = {};
    /* 🎯 확신 보정 — 확신/보통으로 푼 문제의 [푼 수, 맞힌 수] (2026-12-25) */
    if (!S.cal || typeof S.cal !== 'object') S.cal = { s: [0, 0], n: [0, 0] };
    if (!Array.isArray(S.cal.s)) S.cal.s = [0, 0];
    if (!Array.isArray(S.cal.n)) S.cal.n = [0, 0];
    /* 🔤 '이 카드 안 맞아요'로 이 문항에서 숨긴 두문자 (키: '문항ID|카드ID') · 2026-12-10 */
    if (!S.mnNo || typeof S.mnNo !== 'object') S.mnNo = {};
    /* 📄 자료실 프린트 풀이 기록 — { 'lib:cr21:s08': 고른 보기 } · 2026-12-16
       창을 닫거나 날짜가 지나도 답안 표시(초록·빨강)와 고른 보기가 그대로 남는다 */
    if (!S.lans || typeof S.lans !== 'object') S.lans = {};
    /* 📄 자료실 해설 열림 상태 — { 'lib:cr21:s08': true } (카드별로 직접 접고 편 것을 기억) */
    if (!S.lopen || typeof S.lopen !== 'object') S.lopen = {};
    /* ↺ 초기화한 프린트 — { cr17: 1 } (초기화한 권은 옛 쌍둥이 기록에서 되살리지 않는다 · 12/16) */
    if (!S.lreset || typeof S.lreset !== 'object') S.lreset = {};
    /* ↺ 초기화 당시 이미 쌍둥이 기록이 있던 칸 — 다시 풀기 전까지 옛 기록으로 되살리지 않는다 */
    if (!S.lsup || typeof S.lsup !== 'object') S.lsup = {};
    /* 🎯 7일 지연 재시험 기록 { 'YYYY-MM-DD': [본 수, 맞힌 수] } */
    if (!S.ret7 || typeof S.ret7 !== 'object') S.ret7 = {};
    if (!S.memLog || typeof S.memLog !== 'object') S.memLog = {};
    /* 오늘 목표는 한 곳에서만 정한다 — 목표막대·오리 대사·오늘의 목표·결과창이 모두 같은 30문제를 본다 */
    if (!S.goal) S.goal = { xp: 50, q: 10 };
    S.goal.q = S.dayGoal;
    if (!S.miniBest) S.miniBest = {}; /* 미니 모의고사 개인 최고 */
    if (!S.miniRuns) S.miniRuns = 0;
    if (!S.miniSeen || typeof S.miniSeen !== 'object') S.miniSeen = {}; /* 문항별 모의고사 출제 기록 */
    if (!Array.isArray(S.miniHistory)) S.miniHistory = []; /* 최근 모의고사 결과 (지텔프 D-3 대시보드 연동) */
    /* 📝 오답 공식 암기장: 처음 한 번 기본 14개를 깔고, 지운 기록(del)은 계속 남겨 다시 뜨지 않게 한다 */
    if (!S.gbook || typeof S.gbook !== 'object') S.gbook = { items: [], del: {}, seeded: false };
    /* 🔤 경찰 두문자 암기장 */
    mnState();
    if (!Array.isArray(S.gbook.items)) S.gbook.items = [];
    if (!S.gbook.del || typeof S.gbook.del !== 'object') S.gbook.del = {};
    if (!S.gbook.seeded) {
      S.gbook.seeded = true;
    }
    /* 오늘 루틴 3단계 · 순공 타이머 기록 (날짜가 바뀌면 아래 renderRoutine에서 새로 시작) */
    if (!S.routine || typeof S.routine !== 'object') S.routine = { d: '', w: 0, p: 0, o: 0 };
    if (!S.focus || typeof S.focus !== 'object') S.focus = { d: '', s: 0, len: 25 };
    if (S.qlen === 99) S.qlen = ENDLESS;      /* [끝까지] 상한을 풀기 전에 저장된 선택 이어받기 */
    D.subjects.forEach(function (s) {
      if (!S.course[s.id] || !COURSE[S.course[s.id]]) S.course[s.id] = s.defaultCourse || s.courses[0].id;
    });
    /* 예전에 지텔프 탭을 골라 두었던 기록(localStorage 'gtelp')은 형사법으로 안전하게 넘긴다 */
    if (S.subj === 'gtelp') S.subj = 'crim';
    if (!SUBJ[S.subj]) S.subj = 'cri';
    /* 노베이스 시작: 이제 막 시작한 사람은 범죄학(박상민 올인원)부터 보이게 */
    /* 2026-12-04 중복 문항 병합: 지워진 문항 id에 쌓인 오답·정답 기록을 남긴 문항으로 옮긴다 */
    var ALIAS = (D.meta && D.meta.dupAlias) || {};
    Object.keys(ALIAS).forEach(function (oldId) {
      var nid = ALIAS[oldId];
      if (S.wrong && S.wrong[oldId]) { if (!S.wrong[nid]) S.wrong[nid] = S.wrong[oldId]; delete S.wrong[oldId]; }
      if (S.qok && S.qok[oldId]) { S.qok[nid] = (S.qok[nid] || 0) + S.qok[oldId]; delete S.qok[oldId]; }
      /* 문제별 메모도 남은 문항으로 옮긴다 (원문항 메모 + 그 문항에서 파생한 1줄 OX 메모 '#o번호') */
      Object.keys(S.memos || {}).forEach(function (mk) {
        if (mk !== oldId && mk.indexOf(oldId + '#') !== 0) return;
        var nk = nid + mk.slice(oldId.length);
        if (!S.memos[nk]) S.memos[nk] = S.memos[mk];
        delete S.memos[mk];
      });
    });
    if (!S.planPerDay) S.planPerDay = 2;
    if (!S.planLog) S.planLog = {};
    if (typeof S.xpSpent !== 'number') S.xpSpent = 0;
    if (!S.shields) S.shields = {};
    if (!S.cards) S.cards = {};
    if (!S.gpLast) S.gpLast = {};
    // 배분 방식이 바뀌면(업로드 반영·하루 1~2강) 예전에 저장된 오늘 몫을 버리고 다시 계산한다
    if (S.planVer !== 3) { S.planLog = {}; S.planVer = 3; }
    if (!S.planSubj) {
      S.planSubj = 'done';
      S.subj = 'cri';
      if (!S.course['cri']) S.course['cri'] = 'cri';
    }
  }
  normalizeState();

  function save() {
    scopeCache = null;
    try {
      localStorage.setItem(SKEY, JSON.stringify(S));
      flashSaved();
    } catch (e) {
      flashSaveFail();
    }
  }
  function flashSaved() {
    var el = document.getElementById('saveBadge');
    if (!el) return;
    el.classList.add('on');
    el.innerHTML = '✅ 저장됨';
    clearTimeout(el._h);
    el._h = setTimeout(function () { el.classList.remove('on'); el.innerHTML = '💾 자동저장'; }, 1300);
  }
  var _lastSaveFailT = 0;
  function flashSaveFail() {
    var el = document.getElementById('saveBadge');
    if (el) {
      el.classList.add('on');
      el.innerHTML = '⚠️ 저장 실패';
      clearTimeout(el._h);
      el._h = setTimeout(function () { el.classList.remove('on'); el.innerHTML = '💾 자동저장'; }, 3000);
    }
    var now = Date.now();
    if (now - _lastSaveFailT > 15000) {
      _lastSaveFailT = now;
      try { toast('저장 공간이 부족해 기록을 저장하지 못했어요. 내보내기로 백업해 주세요.'); } catch (e) {}
    }
  }
  /* 기록 JSON 내보내기 / 불러오기 (브라우저를 바꿔도 이어서) */
  function exportState() {
    try {
      var data = { app: 'police-review', v: 3, exportedAt: new Date().toISOString(), state: S };   /* v3: 문제별 메모(memos) 포함 */
      var blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = '경찰복습기록-' + todayStr() + '.json';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { try { URL.revokeObjectURL(a.href); a.remove(); } catch (x) {} }, 1500);
      S.lastBackup = todayStr(); save(); renderBackupNote();
      toast('기록 파일을 내보냈어요 · 새 기기에서 불러오면 그대로 이어져요');
    } catch (e) { toast('내보내기에 실패했어요'); }
  }
  /* 마지막 백업 날짜 한 줄 — 기록 탭 백업 버튼 아래 */
  function renderBackupNote() {
    var el = document.getElementById('stBackupNote');
    if (el) el.textContent = '마지막 백업: ' + (S.lastBackup || '없음') + ' · 브라우저 기록이 지워져도 이 파일로 되살릴 수 있어요';
  }
  /* 💾 백업 알림: 50문제 이상 풀었는데 7일 넘게 백업이 없으면 하루 한 번 알려 준다 */
  function backupNag() {
    if ((S.ans || 0) < 50 || S.backupNag === todayStr()) return;
    var last = S.lastBackup ? new Date(S.lastBackup + 'T00:00:00') : null;
    if (last && (Date.now() - last.getTime()) < 7 * 864e5) return;
    S.backupNag = todayStr(); save();
    setTimeout(function () { toast('💾 기록 백업한 지 일주일이 넘었어요 · 기록 탭 맨 위에서 백업해 두세요'); }, 2500);
  }
  function importState(file) {
    var r = new FileReader();
    r.onload = function () {
      var st = null;
      try {
        var p = JSON.parse(String(r.result));
        st = p && p.state ? p.state : p;
      } catch (e) { st = null; }
      if (!st || !st.checked) { toast('기록 파일을 읽을 수 없어요'); return; }
      if (!confirm('지금 기기 기록을 파일 기록으로 바꿀까요? (지금 기록은 사라져요)')) return;
      S = st;
      normalizeState();
      LROPEN = S.lopen;   /* 기록을 바꿔 오면 열림 상태 지도도 새 기록을 보게 (12/16) */
      save(); closeSheet(); renderAll(); renderBackupNote(); toast('기록을 불러왔어요');
    };
    r.readAsText(file);
  }
  function ckMap(cid) { return S.checked[cid] || (S.checked[cid] = {}); }
  function isChecked(cid, n) { return !!ckMap(cid)[n]; }
  function checkedNums(cid) { return Object.keys(ckMap(cid)).map(Number); }

  /* ---------- helpers ---------- */
  function toast(msg) {
    var t = $('#toast'); t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(t._h); t._h = setTimeout(function () { t.classList.add('hidden'); }, 2400);
  }
  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function qs(pool, n) { return shuffle(pool.slice()).slice(0, n); }
  /* 🗓️ 간격 반복을 오답만이 아니라 '배운 범위 전체'에 (2026-12-07 클로드)
     · 예전 누적 랜덤 복습은 순수 랜덤 → 어제 본 문제가 또 나오고, 한 달 전에 맞힌 문제는 시험 날까지 다시 안 나올 수도 있었다
     · 시험까지 남은 기간이 길수록 '복습 간격도 길어야' 오래 남는다 (Cepeda·Vul·Rohrer·Wixted·Pashler 2008, Psych. Science 19(11))
       → 가장 오래 안 본 문제부터 꺼내고, 처음 보는 문제와 1:1로 번갈아 넣는다 (새 진도 인출 + 옛 진도 유지)
     · 3일 안에 본 문제는 뒤로 (바로 다시 보면 기억이 아니라 잔상), 오답노트 문제는 맨 뒤로 (🩹 오답 복습이 복습일에 따로 낸다)
     · 같은 조건이면 마지막에 틀렸던 문제 먼저, 마지막엔 10개 단위로 섞어서 과목·단원이 번갈아 나오게(섞어 풀기) */
  function qdMark(q, right, opt) {
    if (!q || q.i == null) return;
    if (!S.qd) S.qd = {};
    /* 12/19 ①: 파생 1줄 OX 문장은 문장 키(oxMemoKey = q.i + '#o' + idx)로 S.qd를 따로 쌓는다 —
       부모 4지선다 문항의 S.qd[q.i] 단계를 1문장 오답이 2단계 깎지 않게 */
    var qkey = (opt && opt.key) ? opt.key : q.i;
    var r = S.qd[qkey] || [];
    /* 🎯 7일 지연 재시험 측정 — 오늘 날짜로 덮어쓰기 전에 '지난번에 본 날'을 보고 센다 */
    ret7Note(r, !!right);
    var t = todayStr();
    /* v7.3.97 학습 알고리즘 개선
       · 간격 1·3·7·21·45·90일 (기존 r[4] 단계 값은 그대로 이어받는다)
       · OX(2지선다)는 찍기 확률 50% — 2회 연속 맞혀야 1단계 (r[5] = 연속 정답 수)
       · 힌트를 본 뒤 맞힌 건 단계를 올리지 않고 다음 간격을 절반으로 (r[6] = 힌트 사용 표시)
       · 같은 문항 3회 이상 오답 이력이면 간격을 절반으로 줄여 더 자주 꺼낸다
       · 같은 날 두 번째 정답·복습일 전 정답은 단계를 올리지 않는다 (기존 규칙 유지)
       · 2026-12-19: 틀린 문제는 단계와 상관없이 다음 날 바로 다시(1일) · 1줄 OX 1회차 정답도 다음 날 2회차 검증 */
    var prevStep = Number(r[4]) || 0, early = !!(r && r[3] && t < r[3]);
    var hold = right && (r && r[0] === t || early);
    /* 12/19 ①: 4지선다 파생 OX는 q.o.length가 4라서 isOx가 false였다 → answerOx가 넘기는 opt.ox로 판정 */
    var isOx = !!(opt && opt.ox) || (q.o && q.o.length === 2) || !!q.oxs;
    var hint = !!(opt && opt.hint);
    var oxStreak = Number(r[5]) || 0;
    var step = prevStep, due, gapIdx;
    if (!right) {
      /* 12/19: 오답은 단계를 내리되(최대 2단계) 다음 복습일은 무조건 내일 — 틀린 기억 오류는 다음 날 바로 다시 인출한다 */
      step = Math.max(0, prevStep - 2); oxStreak = 0; due = srsDay(1);
    } else if (hold) {
      due = (r[3] && r[3] > t) ? r[3] : srsDay(QD_GAP[Math.min(Math.max(prevStep, 1), QD_GAP.length - 1)]);
    } else if (hint) {
      /* 힌트 사용 후 정답 → 단계 상승 없음, 다음 간격 절반 */
      oxStreak = 0; step = prevStep;
      gapIdx = Math.min(QD_GAP.length - 1, Math.max(prevStep + 1, 1));
      due = srsDay(Math.max(1, Math.ceil(QD_GAP[gapIdx] / 2)));
    } else if (isOx) {
      oxStreak = (Number(r[5]) || 0) + 1;
      if (oxStreak < 2) { step = prevStep; }
      else { oxStreak = 0; step = Math.min(QD_GAP.length, prevStep + 1); }
      var gox = QD_GAP[Math.min(Math.max(step, 1), QD_GAP.length - 1)];
      if (opt && opt.sure && step > prevStep) gox = Math.round(gox * 1.5);   /* 🎯 OX는 2연속 정답으로 단계 상승 시에만 ×1.5 */
      /* 12/19: OX 1회차 정답(oxStreak === 1, 단계 미상승)은 다음 날 바로 2회차를 본다 */
      due = srsDay(oxStreak === 1 ? 1 : gox);
    } else {
      oxStreak = 0;
      step = Math.min(QD_GAP.length, prevStep + 1);
      var w0 = S.wrong && S.wrong[q.i];
      var g = QD_GAP[Math.min(Math.max(step, 1), QD_GAP.length - 1)];
      if (w0 && (w0.c || 0) >= 3) g = Math.max(1, Math.round(g / 2));
      if (opt && opt.sure) g = Math.round(g * 1.5);
      due = srsDay(g);
    }
    S.qd[qkey] = [t, ((r && r[1]) || 0) + 1, right ? 1 : 0, due, step, oxStreak, hint ? 1 : (Number(r[6]) || 0)];
  }
  /* 자가 채점 인출(오늘의 암기·1분 되짚기·키워드 가리기·자료실 빈칸)을 간격 반복에 연결한다 (2026-12-10)
     · 맞힘: S.qd 다음 복습일을 늘리고, 오답노트에 있으면 한 단계 올린다(복습일이 된 경우)
     · 헷갈림·틀림: 오답노트에 담아 내일 다시 낸다
     · 돌려주는 note는 화면 토스트에 그대로 쓴다 */
  function rateRecall(q, knew, src) {
    if (!q || q.i == null) return '';
    qdMark(q, !!knew);
    var note = '';
    if (knew) {
      var r = clearWrongOnRight(q);
      note = srsNote(q, r) || ('다음 복습 ' + mmdd((S.qd[q.i] || [])[3] || ''));
    } else {
      addWrong(q);
      note = '내일 다시';
    }
    save();
    try { renderStats(); renderReview(); renderDash(); } catch (e) {}
    return note;
  }
  function spacedPick(pool, n) {
    var t = todayStr(), lim = addDays(t, -3), qd = S.qd || {};
    var old = [], fresh = [], recent = [], dueW = [], later = [];
    pool.forEach(function (q) {
      var w = S.wrong[q.i], r = qd[q.i];
      /* 오답노트에 있는 문제는 '🩹 오답 복습'이 자기 복습일에 따로 낸다 → 누적에서는 맨 뒤로 */
      if (w && w.c) { (wrongDue(w) ? dueW : later).push(q); return; }
      var seen = r || S.qok[q.i] || w;
      if (!seen) { fresh.push(q); return; }
      var d = r ? r[0] : '';           /* 기록 전(12/07 이전)에 푼 문제는 '아주 오래 전'으로 본다 */
      var slip = r && !r[2] ? 0 : 1;   /* 마지막에 틀렸던 문제 먼저 */
      var due = !!(r && r[3] && r[3] <= t);   /* 간격 반복 복습일이 된 문제 먼저 (12/10) */
      var o = { q: q, d: d, k: slip, z: Math.random(), due: due };
      if (d && d > lim && !due) recent.push(o); else old.push(o);
    });
    var byAge = function (a, b) {
      if (!!a.due !== !!b.due) return a.due ? -1 : 1;
      return a.d < b.d ? -1 : a.d > b.d ? 1 : (a.k - b.k) || (a.z - b.z);
    };
    old.sort(byAge); recent.sort(byAge);
    fresh = shuffle(fresh); dueW = shuffle(dueW); later = shuffle(later);
    var out = [], i = 0, j = 0;
    while (out.length < n && (i < old.length || j < fresh.length)) {
      if (i < old.length) out.push(old[i++].q);
      if (out.length < n && j < fresh.length) out.push(fresh[j++]);
    }
    for (var k = 0; out.length < n && k < recent.length; k++) out.push(recent[k].q);
    for (k = 0; out.length < n && k < dueW.length; k++) out.push(dueW[k]);
    for (k = 0; out.length < n && k < later.length; k++) out.push(later[k]);
    for (k = 0; k < out.length; k += 10) {
      var blk = shuffle(out.slice(k, k + 10));
      for (var m = 0; m < blk.length; m++) out[k + m] = blk[m];
    }
    return out;
  }
  /* ---------- 보기 순서: 개수형·조합형은 섞지 않는다 ----------
     수진 님 12/03: "1개·2개·3개"처럼 개수로만 된 보기, "㉠㉡ / ㄱ, ㄴ"처럼 기호 조합으로 된 보기는
     순서를 섞으면 보기 자체가 뜻을 잃는다(1개↔4개가 뒤집히면 곧바로 틀린 보기가 된다).
     이런 문항은 원래 순서(0,1,2,3) 그대로 출제한다. */
  var COUNT_OPT = /^(?:없음|모두|전부|해당\s*없음|[0-9]{1,2}\s*개(?:$|[^가-힣])|[0-9]{1,2}\s*가지)/;
  var COMBO_OPT = /^[㉠-㉪ㄱ-ㅎ①-⑳,·、\/+\s()]+$/;
  var COMBO_CH = /[㉠-㉪ㄱ-ㅎ①-⑳]/;
  function optText(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }
  /* 2026-12-04 클로드 병합: 숫자만('47'·'2년'·'53일'), '가, 나' 조합, '모두/없음' 보기까지 고정 범위를 넓힌다 */
  var ORDER_RE = /^\s*(?:\d+\s*(?:개|명|일|년|회|시간|월|세|%|만\s*원|원)?|[㉠-㉭ⓐ-ⓩ㈀-㉍A-Ea-e,·\s()]+|[가-라]\s*[,·]\s*[가-라].*)\s*$/;
  function keepOptOrder(q) {
    if (!q || !q.o || q.o.length < 3) return false;
    if (q.o.every(function (o) { return ORDER_RE.test(String(o)); })) return true;
    return q.o.some(function (o) {
      var s = String(o).trim();
      return /^(?:모두|전부|없음|없다|모두\s*옳|모두\s*틀|정답\s*없음)/.test(s) || /[①-④]\s*(?:과|와|,|·)\s*[①-④]/.test(s);
    });
  }
  /* 12/15 ②: 보기가 O·X 둘뿐인 문항은 섞지 않는다 — 언제나 O가 위, X가 아래 (수진 님 5가지 개선안 ②)
     · 보기가 둘이면 섞어서 얻는 게 없다. 자리가 매번 바뀌면 손에 익은 자리를 눌러 '알고도' 틀리고,
       그 가짜 오답이 오답노트·간격 복습(1·3·7·21)에 쌓여 복습 시간을 쓴다
     · 정답은 O·X 글자 자체가 말하므로 자리를 고정해도 답이 새지 않는다 */
  var OX_OPT = /^[OX](?:\s|\(|$)/;
  function isOXOptions(o) {
    if (!o || o.length !== 2) return false;
    var a = optText(o[0]), b = optText(o[1]);
    return OX_OPT.test(a) && OX_OPT.test(b) && /^O/.test(a) !== /^O/.test(b);
  }
  function fixedOptKind(q) {
    var o = q && q.o;
    if (!o || !o.length) return '';
    var t = o.map(optText);
    if (isOXOptions(o)) return 'ox';
    if (t.every(function (s) { return COUNT_OPT.test(s); })) return 'count';
    if (t.every(function (s) { return COMBO_OPT.test(s) && COMBO_CH.test(s); })) return 'combo';
    if (keepOptOrder(q)) return 'order';
    return '';
  }
  /* 보기 순서 배열 만들기 — 고정 대상이면 원래 순서 그대로(OX는 O가 늘 위), 아니면 섞는다 */
  function optOrder(q) {
    var order = q.o.map(function (_, i) { return i; });
    var kind = fixedOptKind(q);
    if (kind === 'ox') return /^O/.test(optText(q.o[0])) ? order : [1, 0];
    if (!kind) shuffle(order);
    return order;
  }
  function unitIndex(cid, n) {
    var c = COURSE[cid];
    for (var i = 0; i < c.units.length; i++) if (n >= c.units[i].a && n <= c.units[i].b) return i;
    return -1;
  }
  function unitName(cid, u) { var c = COURSE[cid]; return c.units[u] ? c.units[u].n : ''; }
  /* 문제의 '주제' — q.tp('crim_g:5')가 있으면 그것, 없으면 자기 강좌 단원 */
  function qTopic(q) {
    if (q && q.tp) { var p = q.tp.split(':'); return { cid: p[0], ui: Number(p[1]) }; }
    return { cid: q.c, ui: q.u };
  }
  function qUnitKey(q) { var t = qTopic(q); return t.cid + ':' + t.ui; }
  function qUnitName(q) { var t = qTopic(q); return unitName(t.cid, t.ui); }
  function isGP(c) { return !!(c && c.kind === 'gp'); }
  function uw(c) { return (c && c.unitWord) ? ' ' + c.unitWord : '강'; }
  function fmtDateDot(s) { return s ? String(s) : ''; }
  function srcLabel(q) {
    if (q && q.src) return q.src;
    return '';
  }
  function qLabel(q) {
    var s = SUBJ[q.s], c = COURSE[q.c];
    if (q.gp && c) return s.name + ' · G-POINT ' + q.gp + ' ' + (c.lec[q.gp - 1] ? c.lec[q.gp - 1].t : '');
    return s.name + ' · ' + (c.name ? c.name + ' · ' : '') + qUnitName(q);
  }
  /* 문제를 푸는 동안 보이는 배지: 지텔프는 G-POINT 번호·공식명을 숨긴다(스포일러 방지) */
  function qTag(q) {
    var s = SUBJ[q.s];
    if (!s) return '';
    if (q.gp) return s.name + ' · 문법 기출';
    return qLabel(q);
  }
  function gpHead(q) {
    var c = COURSE[q.c];
    var t = c && c.lec && c.lec[q.gp - 1] ? c.lec[q.gp - 1].t : '';
    return '📘 G-POINT ' + q.gp + (t ? ' · ' + t : '');
  }
  function srcBadge(q) {
    var s = srcLabel(q);
    if (s) return { k: (q.s === 'gtelp' ? 'cafe' : 'exam'), t: '📌 출처: ' + s };
    var c = COURSE[q.c];
    if (c && c.last && !isGP(c)) return { k: 'lec', t: '📅 최근 업로드 ' + c.last };
    return { k: 'book', t: '출처 미상' };
  }
  /* 📌 출처 분류 배지 (수진 님 12/05: "경행이랑 기본이론문제인지 (중요표시) 간부나 심화문제인지 잘보이게해")
     · 중요 = 경행경채·기본/기초이론·올인원·기출(순경/경행)·파이널 → ⭐
     · 심화/간부 = 심화문제·경찰간부(경위공채)·해경간부·승진 → 🔹/📌
     · 그 밖의 모의고사는 중립 표시. 어떤 src 도 빠지지 않게 순서대로 본다
     · '(원문 표기: 24년 경간)' 같은 꼬리는 빼고 본다 — 기초이론 자료가 간부로 잘못 붙지 않게 */
  function srcKind(q) {
    var s = String((q && q.src) || '').replace(/\([^)]*원문[^)]*\)/g, ' ');
    if (!s) return null;
    if (s.indexOf('심화') >= 0) return { k: 'adv', t: '🔹 심화' };
    if (/간부|경위공채|승진/.test(s)) return { k: 'adv', t: '📌 간부' };
    if (s.indexOf('기초이론') >= 0) return { k: 'imp', t: '⭐ 기초' };
    if (/기본이론|초시생/.test(s)) return { k: 'imp', t: '⭐ 기본' };
    if (s.indexOf('올인원') >= 0) return { k: 'imp', t: '⭐ 올인원' };
    if (s.indexOf('파이널') >= 0) return { k: 'imp', t: '⭐ 파이널' };
    if (s.indexOf('경행경채') >= 0) return { k: 'imp', t: '⭐ 경행' };
    if (/순경\s*공채|기출/.test(s)) return { k: 'imp', t: '⭐ 기출' };
    if (s.indexOf('단원별') >= 0) return { k: 'imp', t: '⭐ 기본' };
    if (/모의고사|모의고|동형/.test(s)) return { k: 'mock', t: '📝 모의고사' };
    return null;
  }
  /* 출처 한 줄 — [분류 배지] 📌 출처 (1줄 OX·4지선다 공통) */
  function srcChipHtml(q, withLabel) {
    var k = srcKind(q), b = srcBadge(q);
    var txt = withLabel === false ? String(b.t).replace(/^📌 출처: /, '📌 ') : b.t;
    return (k ? '<span class="src-cls ' + k.k + '">' + k.t + '</span>' : '') +
      '<span class="src-txt">' + esc(txt) + '</span>';
  }

  /* ---------- sound ---------- */
  var AC = null;
  function tone(f, t0, dur, type, vol) {
    var o = AC.createOscillator(), g = AC.createGain();
    o.type = type || 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol || 0.06, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(AC.destination); o.start(t0); o.stop(t0 + dur + 0.02);
  }
  /* ⏱ 20분마다 잠깐 쉬기 (v7.3 · 수진 님 12/09 "어플만 키면 졸려")
     · 같은 일을 오래 붙잡으면 집중이 서서히 떨어진다(경계 감소). 중간에 아주 잠깐 목표에서 벗어나면
       떨어지지 않는다 — Ariga & Lleras 2011, Cognition 118(3)
     · 그래서 문제를 쉬지 않고 20분 풀면(답 사이 간격 5분 이내) 한 번만 짧게 알려 준다. 화면은 막지 않는다.
     · 문제를 풀 때 나는 소리(ok·no)와 자료실·카드 답에서 센다 — 소리를 꺼도 센다. */
  var BRK = { start: 0, last: 0 }, BRK_RUN = 20 * 60000, BRK_GAP = 5 * 60000;
  function brkTick() {
    var now = Date.now();
    if (!BRK.last || now - BRK.last > BRK_GAP) BRK.start = now;
    BRK.last = now;
    if (now - BRK.start < BRK_RUN) return;
    BRK.start = now;
    setTimeout(function () {
      var t = $('#toast'); if (!t) return;
      t.textContent = '⏱ 20분 집중했어요 · 30초만 일어나 기지개 + 물 한 모금 → 돌아와서 이어서';
      t.classList.remove('hidden');
      clearTimeout(t._h); t._h = setTimeout(function () { t.classList.add('hidden'); }, 5200);
    }, 900);
  }
  function sfx(name) {
    if (name === 'ok' || name === 'no') brkTick();
    if (S.muted) return;
    try {
      AC = AC || new (window.AudioContext || window.webkitAudioContext)();
      if (AC.state === 'suspended') AC.resume();
      var t = AC.currentTime;
      if (name === 'ok') { tone(659, t, 0.1, 'sine', 0.06); tone(988, t + 0.07, 0.14, 'sine', 0.05); }
      else if (name === 'no') { tone(220, t, 0.16, 'square', 0.045); tone(155, t + 0.11, 0.2, 'square', 0.04); }
      else if (name === 'tap') { tone(540, t, 0.05, 'sine', 0.03); }
      else if (name === 'combo') { tone(880, t, 0.07, 'triangle', 0.05); tone(1180, t + 0.06, 0.09, 'triangle', 0.045); }
      else if (name === 'combo3') { [784, 988, 1319].forEach(function (f, i) { tone(f, t + i * 0.06, 0.12, 'triangle', 0.05); }); }
      else if (name === 'combo5') { [784, 988, 1175, 1568].forEach(function (f, i) { tone(f, t + i * 0.07, 0.16, 'triangle', 0.05); }); }
      else if (name === 'crown') { [1047, 1319, 1568].forEach(function (f, i) { tone(f, t + i * 0.08, 0.22, 'sine', 0.05); }); }
      else if (name === 'level') { [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, t + i * 0.075, 0.2, 'sine', 0.05); }); }
      else if (name === 'done') { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, t + i * 0.1, 0.22, 'sine', 0.055); }); }
    } catch (e) {}
  }

  /* ---------- confetti ---------- */
  var COLORS = ['#ffc24b', '#22c55e', '#5b7cfa', '#f97316', '#ec4899', '#14b8a6'];
  function confetti(n) {
    var fx = $('#fx');
    for (var i = 0; i < (n || 22); i++) {
      var el = document.createElement('i');
      el.className = 'conf';
      el.style.background = COLORS[Math.floor(Math.random() * COLORS.length)];
      el.style.left = (30 + Math.random() * 40) + '%';
      el.style.top = (34 + Math.random() * 12) + '%';
      fx.appendChild(el);
      var dx = (Math.random() - 0.5) * 260, dy = -60 - Math.random() * 160, rot = Math.random() * 720 - 360;
      var an = el.animate([
        { transform: 'translate(0,0) rotate(0deg)', opacity: 1 },
        { transform: 'translate(' + dx + 'px,' + dy + 'px) rotate(' + rot + 'deg)', opacity: 1, offset: 0.45 },
        { transform: 'translate(' + (dx * 1.4) + 'px,' + (dy + 320) + 'px) rotate(' + (rot * 2) + 'deg)', opacity: 0 }
      ], { duration: 1150 + Math.random() * 400, easing: 'cubic-bezier(.2,.6,.3,1)' });
      an.onfinish = (function (e) { return function () { e.remove(); }; })(el);
    }
  }

  /* ---------- D-Day ---------- */
  function daysTo(iso) {
    var t = new Date(iso + 'T00:00:00');
    var n = new Date(); n.setHours(0, 0, 0, 0);
    return Math.round((t - n) / 86400000);
  }
  function ddayLabel(iso) {
    var d = daysTo(iso);
    if (d > 0) return 'D-' + d;
    if (d === 0) return 'D-DAY';
    return 'D+' + (-d);
  }
  function weekday(iso) {
    return ['일', '월', '화', '수', '목', '금', '토'][new Date(iso + 'T00:00:00').getDay()];
  }
  function renderDday() {
    var iso = S.dday || DTARGET;
    $('#ddayNum').textContent = ddayLabel(iso).replace(/^D-/, '');
    $('#ddayTitle').textContent = '2027년 2차 경행경채 필기';
    $('#ddaySub').textContent = iso + ' (' + weekday(iso) + ') · ' + (S.ddayNote || '예상일');
    $('#ddayLeft').textContent = daysTo(iso) >= 0 ? daysTo(iso) + '일 남음' : Math.abs(daysTo(iso)) + '일 지남';
    /* 지텔프 탭의 1줄 요약에 순경 D-day 를 같이 보여 준다 */
    var gm = $('#gmDday'); if (gm) gm.textContent = ddayLabel(iso);
  }
  function openDdaySheet() {
    var iso = S.dday || DTARGET;
    $('#sheetIn').innerHTML =
      '<button class="sheet-close" data-close="1">✕</button>' +
      '<div class="sheet-num">D-DAY 설정</div>' +
      '<div class="sheet-title">2027년 2차 경행경채 필기 날짜</div>' +
      '<div class="sheet-meta">기본값 2027-08-21은 최근 3년 2차 필기일(2024.8.17 / 2025.8.30 / 2026.8.22)이 모두 8월 토요일이었던 것을 근거로 한 <b>예상일</b>입니다. 2027년 1월 경찰청 공고가 나오면 날짜를 눌러 고쳐 주세요.</div>' +
      '<input type="date" id="ddayInput" class="date-input" value="' + iso + '">' +
      '<button class="btn primary" id="ddaySave">이 날짜로 저장</button>' +
      '<button class="btn ghost" id="ddayReset">예상일(2027-08-21)로 되돌리기</button>' +
      '<button class="btn ghost" id="ddayGoal">🎯 오늘 목표: ' + (S.dayGoal || 30) + '문제 바꾸기</button>';
    $('#sheet').classList.remove('hidden');
    $('#ddaySave').onclick = function () {
      var v = $('#ddayInput').value;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) { toast('날짜를 선택해 주세요'); return; }
      S.dday = v; S.ddayNote = v === DTARGET ? '예상일' : '직접 설정'; save(); closeSheet(); renderDday(); sfx('ok');
      toast('목표일을 ' + v + '로 바꿨어요');
    };
    $('#ddayReset').onclick = function () {
      S.dday = DTARGET; S.ddayNote = '예상일'; save(); closeSheet(); renderDday(); sfx('tap');
    };
    $('#ddayGoal').onclick = function () { sfx('tap'); openGoalSheet(); };   /* 12/25: 헤더 오늘 10/30 → D-day 시트 → 오늘 목표 변경 */
  }

  /* ---------- 학습 계획 (달력형) ---------- */
  var PLAN_TARGET = '2027-08-20';        // 2차 시험 전날까지 배분
  var PLAN_BLOCKS = [
    // 1단계 기본+심화 올인원 (노베이스 순서: 범죄학 → 형사법 → 경찰학)
    { cid: 'cri', stage: 1, ab: '범' },
    { cid: 'crim_g', stage: 1, ab: '형' },
    { cid: 'crim_a', stage: 1, ab: '형' },
    { cid: 'crim_s', stage: 1, ab: '형' },
    { cid: 'crim_e', stage: 1, ab: '형' },
    { cid: 'pol', stage: 1, ab: '경' },
    // 2단계 기출·핵심요약
    { cid: 'c4035', stage: 2, ab: '범' },
    { cid: 'c3747', stage: 2, ab: '범' },
    { cid: 'c4566', stage: 2, ab: '형' },
    { cid: 'c4390', stage: 2, ab: '형' },
    { cid: 'c4579', stage: 2, ab: '경' },
    { cid: 'c4367', stage: 2, ab: '경' },
    // 3단계 실전 문제풀이·동형 모의고사·마무리 특강
    { cid: 'c4215', stage: 3, ab: '형' },
    { cid: 'c4218', stage: 3, ab: '경' },
    { cid: 'c4226', stage: 3, ab: '범' },
    { cid: 'c4270', stage: 3, ab: '형' },
    { cid: 'c4271', stage: 3, ab: '경' },
    { cid: 'c4274', stage: 3, ab: '범' }
  ];
  var PLAN_STAGES = [
    { n: 1, t: '1단계 기본+심화 올인원', d: '박상민 범죄학 → 신광은 형사법 → 장정훈 경찰학 순서로 이론을 한 바퀴 돌려요.' },
    { n: 2, t: '2단계 기출·핵심요약', d: '기출 총정리와 네친구 핵심요약으로 2차 시험 범위를 정리해요.' },
    { n: 3, t: '3단계 실전 모의고사·마무리', d: '동형 모의고사와 마무리 특강으로 시험 전 최종 점검해요.' }
  ];
  var PLAN = { month: '', sel: '', tab: 'cal', info: null };

  function dOf(iso) { return new Date(iso + 'T00:00:00'); }
  function addDays(iso, n) { var d = dOf(iso); d.setDate(d.getDate() + n); return dstr(d); }
  function dayDiff(a, b) { return Math.round((dOf(b) - dOf(a)) / 86400000); }
  function dateList(a, b) {
    var out = [], d = dOf(a), e = dOf(b);
    if (e < d) return out;
    while (d <= e) { out.push(dstr(d)); d.setDate(d.getDate() + 1); }
    return out;
  }
  function monthTitle(ym) { return ym.slice(0, 4) + '년 ' + Number(ym.slice(5, 7)) + '월'; }
  /* 학습일: 지텔프 시험일을 빼던 규칙은 지텔프 탭과 함께 없앴다 */
  function studyDays(a, b) { return dateList(a, b); }
  function planMonthMax() { return String(S.dday || DTARGET).slice(0, 7); }
  function clampMonth(ym) {
    if (ym < '2026-11') return '2026-11';
    if (ym > planMonthMax()) return planMonthMax();
    return ym;
  }
  function shortName(c) {
    var mt = /^\[([^\]]+)\]\s*(.*)$/.exec(c.name || '');
    var nm = mt ? mt[2] : (c.name || '');
    nm = nm.replace(/\s*\(2[0-9]년\s*\d{1,2}월\)\s*$/, '').replace(/\s+/g, ' ').trim();
    return nm || (c.name || '');
  }
  function planAb(cid) {
    var ab = '';
    PLAN_BLOCKS.forEach(function (b) { if (b.cid === cid) ab = b.ab; });
    return ab;
  }
  function planCourses() {
    var out = [];
    PLAN_BLOCKS.forEach(function (b) {
      var c = COURSE[b.cid];
      if (!c) return;
      out.push({ cid: b.cid, c: c, subj: SUBJ[c.sub], stage: b.stage, lane: b.lane || 'main', ab: b.ab, to: c.total });
    });
    return out;
  }
  function planRemain(lane) {
    var out = [];
    planCourses().forEach(function (b) {
      if ((b.lane === 'gp') !== (lane === 'gp')) return;
      var m = ckMap(b.cid), gp = b.lane === 'gp';
      for (var n = 1; n <= b.to; n++) {
        if (m[n]) continue;
        var L = b.c.lec[n - 1];
        out.push({
          cid: b.cid, n: n, ab: b.ab, stage: b.stage, gp: gp,
          name: shortName(b.c), color: b.subj ? b.subj.color : '#5b7cfa',
          up: !!(L && L.up)
        });
      }
    });
    return out;
  }
  /* 남은 강의를 남은 날짜에 고르게 배분 (하루 몫 = 남은 강의 / 남은 날) */
  function spread(items, days) {
    var out = {}, D = days.length, N = items.length;
    if (!D || !N) return out;
    for (var k = 0; k < N; k++) {
      var idx = Math.floor(k * D / N);
      if (idx > D - 1) idx = D - 1;
      var key = days[idx];
      if (!out[key]) out[key] = [];
      out[key].push(items[k]);
    }
    return out;
  }
  function targetDate() { return S.dday || DTARGET; }
  function planEnd() {
    var t = todayStr();
    var end = targetDate() > t ? addDays(targetDate(), -1) : PLAN_TARGET;
    return end < t ? t : end;
  }
  function keyOf(it) { return it.cid + '#' + it.n; }
  /* 업로드 반영 배분: 이미 올라온 강의를 먼저 배치하고,
     아직 안 올라온 강의는 미래인재 업로드 리듬(목·금, 회당 3강)에 맞춰 그 뒤 날짜로 미룬다. */
  var PLAN_UP_PER_DAY = 3;
  function uploadedCount(cid) {
    var c = COURSE[cid]; if (!c) return 0;
    var n = 0;
    for (var i = 0; i < c.lec.length; i++) if (c.lec[i].up) n = i + 1;
    return n;
  }
  function nextDow(iso, dow) {
    var d = dOf(iso), i = 0;
    while (d.getDay() !== dow && i < 8) { d.setDate(d.getDate() + 1); i++; }
    return dstr(d);
  }
  function uploadEta(cid, n) {
    var c = COURSE[cid], L = c && c.lec[n - 1];
    if (L && L.up) return '';
    var U = uploadedCount(cid), k = Math.max(1, n - U);
    var per = PLAN_UP_PER_DAY;
    var week = Math.floor((k - 1) / (per * 2));
    var slot = Math.floor(((k - 1) % (per * 2)) / per);      // 0 = 목요일, 1 = 금요일
    var thu = nextDow(todayStr(), 4);
    var base = slot === 0 ? thu : addDays(thu, 1);
    return addDays(base, week * 7);
  }
  /* 하루 1~2강(S.planPerDay)으로 날짜별 배분을 계산한다 (결정적 = 같은 날 같은 결과) */
  function planDaily() {
    var t = todayStr(), end = planEnd();
    var per = Math.max(1, Math.min(2, Number(S.planPerDay) || 2));
    var map = {};
    function place(items, days, cap) {
      var rest = items.slice();
      for (var di = 0; di < days.length; di++) {
        if (!rest.length) break;
        var d = days[di], slot = map[d] || [], keep = [], used = 0;
        for (var i = 0; i < rest.length; i++) {
          var it = rest[i];
          var eta = it.up ? '' : uploadEta(it.cid, it.n);
          if (used < cap && (!eta || eta <= d)) { slot.push(it); used++; }
          else keep.push(it);
        }
        rest = keep;
        if (slot.length) map[d] = slot;
      }
      return rest.length;
    }
    var mainRest = place(planRemain('main'), dateList(t, end), per);
    return { today: t, end: end, ge: '', map: map, per: per, rest: mainRest };
  }
  function planTodaySet() {
    var t = todayStr();
    if (!S.planLog) S.planLog = {};
    if (!S.planLog[t] || !S.planLog[t].length) {
      var m = planDaily().map;
      S.planLog[t] = (m[t] || []).map(keyOf);
      save();
    }
    return S.planLog[t];
  }
  function itemsByKey(keys) {
    var pool = {}, out = [];
    planRemain('gp').concat(planRemain('main')).forEach(function (it) { pool[it.cid + '#' + it.n] = it; });
    keys.forEach(function (k) { if (pool[k]) out.push(pool[k]); });
    return out;
  }
  function planAssign() {
    var daily = planDaily();
    var t = daily.today, map = daily.map;
    var todayItems = itemsByKey(planTodaySet());
    if (todayItems.length) map[t] = todayItems; else delete map[t];
    var futureDays = dateList(addDays(t, 1), daily.end);
    return {
      today: t, target: targetDate(), end: daily.end, map: map,
      gpN: planRemain('gp').length, mainN: planRemain('main').length,
      days: futureDays.length, gpDays: 0,
      avg: daily.per, per: daily.per, left: dayDiff(t, targetDate()), rest: daily.rest
    };
  }
  function groupByCourse(items) {
    var out = [], idx = {};
    (items || []).forEach(function (it) {
      var g = idx[it.cid];
      if (!g) { g = idx[it.cid] = { cid: it.cid, ab: it.ab, color: it.color, name: it.name, gp: it.gp, nums: [], pend: 0 }; out.push(g); }
      g.nums.push(it.n);
      if (!it.up) g.pend++;
    });
    out.forEach(function (g) { g.nums.sort(function (a, b) { return a - b; }); });
    return out;
  }
  function isCont(nums) {
    for (var i = 1; i < nums.length; i++) if (nums[i] !== nums[i - 1] + 1) return false;
    return true;
  }
  function rangeTxt(g) {
    var ns = g.nums, pre = g.gp ? 'G-POINT ' : '', unit = g.gp ? '' : '강';
    if (!ns.length) return '';
    if (ns.length === 1) return pre + ns[0] + unit;
    if (isCont(ns)) return pre + ns[0] + '-' + ns[ns.length - 1] + unit;
    if (ns.length <= 4) return pre + ns.join('·') + unit;
    return pre + ns[0] + unit + ' 외 ' + (ns.length - 1) + unit;
  }
  function badgeTxt(g) {
    var ns = g.nums;
    if (ns.length === 1) return g.ab + ' ' + ns[0];
    return g.ab + ' ' + ns[0] + '-' + ns[ns.length - 1];
  }
  function doneByDay() {
    var out = {};
    D.subjects.forEach(function (s) {
      s.courses.forEach(function (c) {
        var m = S.checked[c.id];
        if (!m) return;
        Object.keys(m).forEach(function (n) {
          var d = m[n];
          if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return;
          if (!out[d]) out[d] = [];
          out[d].push({ cid: c.id, n: Number(n), ab: planAb(c.id), color: s.color, name: shortName(c), gp: isGP(c), up: true });
        });
      });
    });
    Object.keys(out).forEach(function (d) {
      out[d].sort(function (a, b) { return a.cid === b.cid ? a.n - b.n : (a.cid < b.cid ? -1 : 1); });
    });
    return out;
  }
  function keyParts(k) { var p = String(k).split('#'); return { cid: p[0], n: Number(p[1]) }; }
  function missedOn(iso) {
    var log = (S.planLog && S.planLog[iso]) || [];
    return log.filter(function (k) { var p = keyParts(k); return !(S.checked[p.cid] && S.checked[p.cid][p.n]); })
      .map(function (k) {
        var p = keyParts(k), c = COURSE[p.cid], L = c && c.lec[p.n - 1];
        return { cid: p.cid, n: p.n, gp: isGP(c), up: !!(L && L.up) };
      });
  }
  function calCells(ym) {
    var y = Number(ym.slice(0, 4)), m = Number(ym.slice(5, 7));
    var first = new Date(y, m - 1, 1), pad0 = first.getDay(), last = new Date(y, m, 0).getDate();
    var cells = [], i, d;
    for (i = 0; i < pad0; i++) cells.push('');
    for (d = 1; d <= last; d++) cells.push(dstr(new Date(y, m - 1, d)));
    while (cells.length % 7) cells.push('');
    return cells;
  }
  function dayMark(iso, info, dm) {
    var t = info.today;
    if (iso > t) return '';
    var log = (S.planLog && S.planLog[iso]) || [];
    var done = (dm[iso] || []).length;
    var miss = missedOn(iso).length;
    if (iso === t) return (log.length && !miss) ? 'done' : '';
    if (log.length) {
      if (!miss) return 'done';
      if (done) return 'part';
      return 'miss';
    }
    return done ? 'done' : '';
  }
  function cellHtml(iso, info, dm) {
    var cls = 'cal-cell';
    if (iso === info.today) cls += ' today';
    if (iso === PLAN.sel) cls += ' sel';
    if (iso < info.today) cls += ' past';
    if (iso === info.target) cls += ' exam dday';
    var mark = dayMark(iso, info, dm);
    var h = '<button class="' + cls + '" data-day="' + iso + '">';
    h += '<span class="cc-d">' + Number(iso.slice(8, 10)) + '</span>';
    if (mark === 'done') h += '<i class="cc-ck">✓</i>';
    else if (mark === 'part') h += '<i class="cc-ck part">!</i>';
    else if (mark === 'miss') h += '<i class="cc-ck miss">!</i>';
    if (iso === info.target) h += '<span class="cc-exam dday">2차</span>';
    if (iso >= info.today) {
      var groups = groupByCourse(info.map[iso]);
      groups.slice(0, 2).forEach(function (g) {
        h += '<span class="cc-b" style="background:' + shade(g.color, 0.82) + ';color:' + shade(g.color, -0.32) + '">' + badgeTxt(g) + '</span>';
      });
      if (groups.length > 2) h += '<span class="cc-b more">+' + (groups.length - 2) + '</span>';
    } else if ((dm[iso] || []).length) {
      h += '<span class="cc-b past">' + (dm[iso] || []).length + '강</span>';
    }
    h += '</button>';
    return h;
  }
  function cdRow(g, doneSet) {
    var h = '<div class="cd-row"><span class="cd-dot" style="background:' + g.color + '"></span><div class="cd-body">' +
      '<b>' + esc(g.name) + '</b>' +
      '<i>' + rangeTxt(g) + (g.pend ? ' · ⏳ 업로드 예정 ' + g.pend + (g.gp ? '개' : '강') : '') + '</i>' +
      '<div class="cd-chips">';
    g.nums.forEach(function (n) {
      var got = doneSet && doneSet.indexOf(g.cid + '#' + n) >= 0;
      h += '<button class="cd-chip' + (got ? ' got' : '') + '" data-cid="' + g.cid + '" data-n="' + n + '">' +
        (g.gp ? 'G' : '') + n + (g.gp ? '' : '강') + (got ? ' ✓' : '') + '</button>';
    });
    h += '</div></div></div>';
    return h;
  }
  function detailHtml(iso, info, dm) {
    var t = info.today;
    var plan = info.map[iso] || [];
    var done = dm[iso] || [];
    var doneSet = done.map(function (it) { return it.cid + '#' + it.n; });
    var h = '<div class="cd-date"><b>' + iso.slice(0, 4) + '.' + Number(iso.slice(5, 7)) + '.' + Number(iso.slice(8, 10)) + ' (' + weekday(iso) + ')</b>';
    if (iso === t) h += '<span class="cd-pill today">오늘</span>';
    else if (iso < t) h += '<span class="cd-pill">지난 날</span>';
    else h += '<span class="cd-pill fut">' + dayDiff(t, iso) + '일 뒤</span>';
    h += '</div>';
    if (iso === info.target) h += '<div class="cd-exam red">🏁 2027년 2차 경행경채 필기 시험일 — 최종 목표</div>';
    if (done.length) {
      h += '<div class="cd-sec">✅ 이 날 들은 강의 ' + done.length + '</div>';
      groupByCourse(done).forEach(function (g) { h += cdRow(g, doneSet); });
    }
    if (plan.length && iso >= t) {
      h += '<div class="cd-sec">' + (iso === t ? '📌 오늘 들을 강의 ' : '📅 이 날 계획 ') + plan.length + '</div>';
      groupByCourse(plan).forEach(function (g) { h += cdRow(g, doneSet); });
    }
    if (iso < t) {
      var miss = missedOn(iso);
      if (miss.length) h += '<div class="cd-miss">↪ 못 들은 ' + miss.length + '강은 오늘 이후로 자동 이월돼 다시 배분됐어요</div>';
    }
    if (!done.length && !plan.length && iso !== info.target) {
      h += '<div class="cd-empty">' + (iso < t ? '이 날은 학습 기록이 없어요.' : '이 날은 배정된 강의가 없어요.') + '</div>';
    }
    return h;
  }
  function sumHtml(info) {
    var tot = 0, done = 0;
    planCourses().forEach(function (b) {
      tot += b.to;
      var m = ckMap(b.cid);
      for (var n = 1; n <= b.to; n++) if (m[n]) done++;
    });
    var rest = tot - done;
    var note = '';
    if (info.rest) note = ' · 하루 ' + info.per + '강으로는 시험 전에 다 못 넣는 강의 <b>' + info.rest + '개</b>';
    return '<div>계획 <b>' + tot + '</b>강 중 <b>' + done + '</b>강 완료 · 2차까지 <b>' + info.left + '일</b></div>' +
      '<div class="ps-sub">남은 ' + rest + '강 · 하루 <b>' + info.per + '강</b>씩 · 이미 올라온 강의 우선, 안 올라온 강의는 목·금 업로드에 맞춰 뒤로' +
      note + '</div>';
  }
  function stageHtml(info) {
    var courses = planCourses(), cur = -1;
    courses.forEach(function (b) {
      if (cur >= 0) return;
      var m = ckMap(b.cid);
      for (var n = 1; n <= b.to; n++) if (!m[n]) { cur = b.stage; return; }
    });
    var h = '';
    PLAN_STAGES.forEach(function (st) {
      var tot = 0, done = 0, rows = '';
      courses.forEach(function (b) {
        if (b.stage !== st.n) return;
        var dn = 0, m = ckMap(b.cid);
        for (var n = 1; n <= b.to; n++) if (m[n]) dn++;
        tot += b.to; done += dn;
        rows += '<button class="st-row" data-cid="' + b.cid + '"><span class="st-dot" style="background:' + (b.subj ? b.subj.color : '#5b7cfa') + '"></span><b>' + esc(shortName(b.c)) + '</b><i>' + dn + '/' + b.to + '강</i></button>';
      });
      if (!tot) return;
      var pct = Math.round(done / tot * 100);
      h += '<div class="st-card' + (st.n === cur ? ' now' : '') + '">' +
        '<div class="st-head"><b>' + st.t + '</b>' + (st.n === cur ? '<span class="st-now">지금</span>' : '') + '</div>' +
        '<div class="st-desc">' + st.d + '</div>' +
        '<div class="bar thin"><i style="width:' + pct + '%;background:' + (st.n === cur ? 'var(--c)' : '#c9d3e6') + '"></i></div>' +
        '<div class="st-meta">' + done + ' / ' + tot + '강 · ' + pct + '%</div>' +
        '<div class="st-rows">' + rows + '</div></div>';
    });
    return h;
  }
  function openPlanSheet() {
    var t = todayStr();
    PLAN.month = clampMonth(t.slice(0, 7));
    PLAN.sel = t;
    PLAN.tab = 'cal';
    $('#sheetIn').innerHTML =
      '<button class="sheet-close" data-close="1">✕</button>' +
      '<div class="sheet-num">학습 계획표</div>' +
      '<div class="sheet-title">2027년 2차 경행경채 시험까지 달력 계획</div>' +
      '<div class="plan-rate"><b>하루 강의</b>' +
      '<button class="rate-chip" data-per="1">1강</button>' +
      '<button class="rate-chip" data-per="2">2강</button>' +
      '<span class="pr-note">이미 올라온 강의만 오늘·내일 계획에 넣고, 아직 안 올라온 강의는 목·금 업로드(회당 3강)에 맞춰 뒤 날짜로 미뤄요.</span></div>' +
      '<div class="plan-sum" id="planSum"></div>' +
      '<div class="plan-tabs">' +
      '<button class="ptab on" id="ptabCal">📅 달력</button>' +
      '<button class="ptab" id="ptabStage">🗺️ 단계별</button>' +
      '</div>' +
      '<div id="calBody">' +
      '<div class="cal-nav"><button class="cal-mv" id="calPrev" aria-label="이전 달">‹</button>' +
      '<b id="calTitle">-</b>' +
      '<div class="cal-nav-r"><button class="cal-today" id="calToday">오늘</button><button class="cal-mv" id="calNext" aria-label="다음 달">›</button></div></div>' +
      '<div class="cal-dow"><span class="sun">일</span><span>월</span><span>화</span><span>수</span><span>목</span><span>금</span><span class="sat">토</span></div>' +
      '<div class="cal-grid" id="calGrid"></div>' +
      '<div class="cal-detail" id="calDetail"></div>' +
      '<div class="cal-legend"><span class="lg done"></span>다 들은 날 <span class="lg part"></span>일부만 <span class="lg miss"></span>못 들은 날 <span class="lg sel"></span>선택</div>' +
      '<div class="cal-key">범 범죄학 · 형 형사법 · 경 경찰학</div>' +
      '</div>' +
      '<div id="stageBody" class="hidden"></div>' +
      '<div class="plan-foot">' +
      '<button class="mini" id="planExp">⬇️ 기록 내보내기</button>' +
      '<button class="mini" id="planImp">⬆️ 기록 불러오기</button>' +
      '<input type="file" id="planFile" accept="application/json,.json" style="display:none">' +
      '</div>' +
      '<button class="btn ghost" data-close="1" style="margin-top:8px">닫기</button>';
    $('#sheet').classList.remove('hidden');
    $('#ptabCal').onclick = function () { planTab('cal'); };
    $('#ptabStage').onclick = function () { planTab('stage'); };
    $('#calPrev').onclick = function () { moveMonth(-1); };
    $('#calNext').onclick = function () { moveMonth(1); };
    $('#calToday').onclick = function () {
      PLAN.month = clampMonth(todayStr().slice(0, 7)); PLAN.sel = todayStr(); sfx('tap'); planPaint();
    };
    $$('.rate-chip').forEach(function (b) {
      b.onclick = function () {
        var v = Number(b.getAttribute('data-per'));
        if ((S.planPerDay || 2) === v) return;
        S.planPerDay = v;
        S.planLog[todayStr()] = [];
        save(); sfx('tap'); planPaint();
        toast('하루 ' + v + '강으로 다시 계산했어요');
      };
    });
    $('#planExp').onclick = function () { exportState(); };
    $('#planImp').onclick = function () { var f = $('#planFile'); if (f) f.click(); };
    $('#planFile').onchange = function () { if (this.files && this.files[0]) importState(this.files[0]); this.value = ''; };
    planPaint();
  }
  function planTab(k) {
    PLAN.tab = k;
    $('#ptabCal').classList.toggle('on', k === 'cal');
    $('#ptabStage').classList.toggle('on', k === 'stage');
    $('#calBody').classList.toggle('hidden', k !== 'cal');
    $('#stageBody').classList.toggle('hidden', k !== 'stage');
    sfx('tap');
  }
  function moveMonth(k) {
    var y = Number(PLAN.month.slice(0, 4)), m = Number(PLAN.month.slice(5, 7)) + k;
    while (m < 1) { m += 12; y--; }
    while (m > 12) { m -= 12; y++; }
    var ym = clampMonth(y + '-' + pad(m));
    if (ym === PLAN.month) return;
    PLAN.month = ym; sfx('tap'); planPaint();
  }
  function planPaint() {
    if (!$('#calGrid')) return;
    var info = planAssign();
    PLAN.info = info;
    var dm = doneByDay();
    var h = '';
    calCells(PLAN.month).forEach(function (iso) {
      h += iso ? cellHtml(iso, info, dm) : '<span class="cal-cell blank"></span>';
    });
    $('#calGrid').innerHTML = h;
    $('#calTitle').textContent = monthTitle(PLAN.month);
    $('#calDetail').innerHTML = detailHtml(PLAN.sel, info, dm);
    $('#planSum').innerHTML = sumHtml(info);
    $$('.rate-chip').forEach(function (b) {
      b.classList.toggle('on', Number(b.getAttribute('data-per')) === (S.planPerDay || 2));
    });
    $('#calPrev').disabled = PLAN.month <= '2026-11';
    $('#calNext').disabled = PLAN.month >= planMonthMax();
    $$('#calGrid [data-day]').forEach(function (b) {
      b.onclick = function () { PLAN.sel = b.getAttribute('data-day'); sfx('tap'); planPaint(); };
    });
    $$('#calDetail [data-cid]').forEach(function (b) {
      b.onclick = function () { sfx('tap'); openSheet(b.getAttribute('data-cid'), Number(b.getAttribute('data-n'))); };
    });
    var sb = $('#stageBody');
    if (sb) {
      sb.innerHTML = stageHtml(info);
      $$('#stageBody [data-cid]').forEach(function (b) {
        b.onclick = function () { var cid = b.getAttribute('data-cid'); sfx('tap'); openSheet(cid, nextLecture(cid)); };
      });
    }
  }
  /* 첫 화면 '오늘의 계획' 한 줄 */
  function renderTodayPlan() {
    var el = $('#todayPlanTxt');
    if (!el) return;
    var info = planAssign();
    var t = info.today;
    var plan = info.map[t] || [];
    var groups = groupByCourse(plan);
    if (!groups.length) {
      /* 체크한 강의가 하나도 없는데 '다 했어요'가 뜨면 거짓 '다 됐다' 신호가 된다 */
      var anyCk = false;
      D.subjects.forEach(function (s) { s.courses.forEach(function (c) { if (checkedNums(c.id).length) anyCk = true; }); });
      /* 문제 목표와 헷갈리지 않게 '강의' 계획이라는 걸 글자로 밝힌다 (2026-12-06) */
      el.textContent = anyCk ? '오늘 들을 강의는 끝 ✓' : '강의를 체크하면 오늘 몫이 잡혀요';
      syncGmPlan(); return;
    }
    el.textContent = groups.map(function (g) {
      var ns = g.nums;
      return g.ab + ' ' + ns[0] + (ns.length > 1 ? '-' + ns[ns.length - 1] : '');
    }).join(' · ');
    syncGmPlan();
  }
  /* 지텔프 탭 1줄 요약의 오늘 계획 */
  function syncGmPlan() {
    var gm = $('#gmPlan'), s = $('#todayPlanTxt');
    if (gm && s) gm.textContent = (/^오늘/.test(s.textContent) ? '' : '오늘 ') + s.textContent + ' ›';
  }


  /* ---------- 📘 G-POINT 1~33 요약 암기표 ----------
     2026-11-21 켈리 지텔프 최신 교재(Unit 01~07) 사진 원문 기준으로 전면 재작성.
     · Unit 01 가정법 1~2 · Unit 02 should 생략 3 · Unit 03 시제 4~10
     · Unit 04 준동사 11~20 · Unit 05 관계사 21~26 · Unit 06 조동사 27~31 · Unit 07 연결어 32~33
     · 3번은 11/26 수진 님 지시로 짧은 공식(imperative·essential·suggest 등 that절)으로 바꿨다 */
  var GP_TABLE = [
    { g: '가정법 1~2', tip: '오답 POINT: if+주어+had+명사·if+주어+could/did는 가정법 과거, if+주어+현재시제는 가정법 문제가 아니에요. 동사 뒤 if가 "~인지 아닌지"면 가정법이 아니고, 두 시제가 섞이면 혼합가정법이에요.',
      rows: [
      ['1', 'If 주어 과거동사', '주어 would / could / might + 동사원형'],
      ['2', 'If 주어 had pp (= Had 주어 pp)', '주어 would / could / might + have pp']
    ] },
    { g: 'should 생략 3', tip: 'that 절 동사 자리가 빈칸이면 (should) 생략형 — 동사원형(또는 be동사원형)이 정답이에요.', rows: [
      ['3', 'imperative·essential·suggest 등 that절', '주어 + 동사원형']
    ] },
    { g: '시제 4~10', tip: '단서 단어 뜻: now·right now·at the moment·as of this moment = 지금 이 순간 / then = 그때 / up until then = 그때까지 / by then·by the time = 그때쯤·~할 때까지 / until = ~까지 / for + 기간 = ~동안 / since = ~부터(과거 출발점) / ago = ~전에\n오답 POINT: for가 나왔다고 무조건 완료진행이 아니라 for+시간일 때만 정답, since 뒤에 과거시점이 오면 현재완료진행도 가능해요.\n⚠️ before·until·by·by the time은 뒤에 현재동사·미래면 미래(will be ~ing / will have been ~ing), 과거동사·과거면 과거(had been ~ing) — 무조건 과거/미래로 외우면 안 돼요.\n켈리쌤 진팁: ing만 정답인 문제가 꼭 나오고, 진행형 6종이 한 문제씩 출제돼요.',
      rows: [
      ['4', '주절 과거 + while(=~하는 동안) 과거', 'while절 was / were ~ing'],
      ['5', 'when(=~했을 때) 과거 + 주절 빈칸', 'was / were ~ing'],
      ['6', '현재 힌트 [now=지금, right now=바로 지금, at the moment=지금 이 순간]', 'am / are / is ~ing'],
      ['7', '미래 힌트 [tomorrow=내일, next~=다음~] + (by + 미래 / before·after·when·until·by the time + 현재동사)', 'will be ~ing (주절)'],
      ['8', '과거 힌트 [yesterday=어제, ago=~전에, last~=지난~, up until then=그때까지] + (by + 과거 / before·until·by the time + 과거동사/과거시점) + for·since', 'had been ~ing'],
      ['9', '현재 힌트 [now, right now, at the moment] + for=~동안, since=~부터', 'has / have been ~ing'],
      ['10', '미래 힌트 [tomorrow, next~, by + 미래, by the time + 현재동사] + for=~동안, since=~부터', 'will have been ~ing']
    ] },
    { g: '준동사 11~20', tip: '오답 POINT: allow, advise, encourage, recommend, require는 목적어와 목적보어의 준동사 형태가 달라요(be caught 뒤는 동명사). 켈리쌤 진팁: ing와 to부정사로 선지를 엇갈리게 내고, ing 3문제·to부정사 3문제가 나와요.',
      rows: [
      ['11', '전치사 뒤 빈칸', '~ing (동명사)'],
      ['12', '주어 자리 빈칸', '~ing (동명사)'],
      ['13', '동사 뒤 목적어 자리 빈칸', '~ing (동명사)'],
      ['14', '동사 뒤 목적어 자리 빈칸', 'to 부정사'],
      ['15', '동사 뒤 (to부정사·~ing 둘 다 가능)', '뜻이 다름 [해석 필요]'],
      ['16', "부사 자리 빈칸 ('~하기 위하여'로 해석)", 'to 부정사'],
      ['17', "형용사 자리 빈칸 ('~할, ~하는'으로 해석)", 'to 부정사'],
      ['18', '가주어 it + 진주어 자리 빈칸', 'to 부정사 (~것)'],
      ['19', '암기해야 할 to 부정사 표현 (① 목적보어 동사 ② be pp + to부정사 ③ 그 외)', 'to 부정사'],
      ['20', '동명사의 관용적 표현 (cannot help·be busy·spend time ~ing 등)', '~ing']
    ] },
    { g: '관계사 21~26', tip: '켈리쌤 진팁: , 뒤에 빈칸이 있으면 that은 소거. 빈칸 앞 단어가 사람인지 사물인지 파악하면 문제의 반은 해결돼요.', rows: [
      ['21', '사람 선행사 + 뒤에 주어 없음', '① who ② that'],
      ['22', '사람 선행사 + 뒤에 목적어 없음', '① whom ② who ③ that'],
      ['23', '사물 선행사 + 뒤에 주어나 목적어 없음', '① which ② that'],
      ['24', '선행사 존재(뒤에 나오는 주어와 소유의 관계) + 뒷문장 완전', 'whose'],
      ['25', ', 뒤', 'that은 답에서 소거'],
      ['26', '뒷문장 완전 + 선행사가 장소나 때', '관계부사 (where, when)']
    ] },
    { g: '조동사 27~31', tip: '켈리쌤 진팁: shall은 답이 아닐 가능성이 높아요. 동물이 주어면 능력의 can, "(in order) to V(~하기 위하여)"와 함께 나오면 should·must일 가능성이 높아요.', rows: [
      ['27', '능력·가능성·허락 / can보다 가능성 낮음·can의 과거', 'can / could'],
      ['28', '충고·권유·도덕성', 'should'],
      ['29', '무조건 해야 하는 의무', 'must'],
      ['30', '미래의 확실한 일·의지·고유 속성·본능·습성 / will보다 확실성 낮음·will의 과거·과거의 습관', 'will / would'],
      ['31', '약한 추측', 'may, might']
    ] },
    { g: '연결어 32~33', tip: '접속부사는 없어도 문법적 오류가 없고(해석만 필요), 접속사는 S+V가 없으면 문법적으로 오류예요.', rows: [
      ['32', '접속부사 뒤 (해석 필요 · 없어도 문법적 오류 없음)', ', S + V'],
      ['33', '접속사 뒤 (해석 필요 · 없으면 문법적 오류)', 'S + V']
    ] }
  ];
  function openGpSheet() {
    var h = '<button class="sheet-close" data-close="1">✕</button>' +
      '<div class="sheet-num">지텔프 문법</div>' +
      '<div class="sheet-title">G-POINT 1~33 요약 암기표</div>' +
      gpTableHtml(false) +
      '<button class="btn primary wide" data-close="1" style="margin-top:10px">확인</button>';
    $('#sheetIn').innerHTML = h;
    $('#sheet').classList.remove('hidden');
    bindGpRows($('#sheetIn'));
    $$('#sheetIn .gp-jbtn').forEach(function (b) {
      b.onclick = function () {
        var t = $('#gp-g' + b.getAttribute('data-goto'));
        if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
        $$('#sheetIn .gp-jbtn').forEach(function (x) { x.classList.toggle('on', x === b); });
        sfx('tap');
      };
    });
  }

  /* ============================================================
     📝 내 오답 공식 암기장 · 📊 내 약점 한눈에 (2026-11-25 신설)
     · 암기장: 기본 14개 + 틀릴 때마다 문항의 💡 3초 컷 공식이 맨 위로
     · 맞혀도 자동으로 지우지 않는다(수동 ✓ 외웠음만) — 지운 문항을 또 틀리면 복원
     · 약점: 지텔프 7단원 + 경찰 3과목 정답률 막대, 하위 2곳에 🔥 집중 보완
     ============================================================ */
  var GB = { f: 'all', formT: 'ing', undo: null, undoT: 0, notiN: 0, notiT: 0 };
  function gbClip(s, n) {
    s = String(s || '').replace(/\s+/g, ' ').trim();
    return s.length > n ? s.slice(0, n - 1) + '…' : s;
  }
  function gbTypeMeta(k) {
    for (var i = 0; i < GB_TYPES.length; i++) if (GB_TYPES[i].k === k) return GB_TYPES[i];
    return GB_TYPES[3];
  }
  function gbTypeOfGp(gp) {
    gp = Number(gp) || 0;
    if (gp === 11 || gp === 12 || gp === 13 || gp === 20) return 'ing';
    if (gp >= 14 && gp <= 19) return 'to';
    if ((gp >= 21 && gp <= 26) || gp === 32 || gp === 33) return 'link';
    return 'tense';   /* 가정법 1~2 · should 생략 3 · 시제 4~10 · 조동사 27~31 */
  }
  function gbCut(q) {
    var m = String((q && q.e) || '').match(/💡\s*3초\s*컷\s*[:：]\s*([^\n]+)/);
    return m ? m[1].trim() : '';
  }
  /* 문항 해설의 '💡 3초 컷: 단서 — 규칙 = 정답'을 카드 한 장으로 추출
     · 공식(f)은 G-POINT 표의 짧은 공식 하나로 통일하고, 카드 본문(m)은 그 문제의 실제 단서(문장 표현)만 남긴다
     · 그래서 같은 공식이 문제마다 다르게 쌓이지 않는다(2026-11-26 수진 님 지시) */
  function gbFromQ(q) {
    var cut = gbCut(q), body = cut, ans = '', cue = '';
    if (cut) {
      var eq = cut.split(/\s*=\s*/);
      if (eq.length > 1) { ans = eq.pop(); body = eq.join(' = '); }
      var dash = body.split(/\s*[—–]\s*/);
      if (dash.length > 1) cue = dash[0].trim();       /* 빈칸을 정하게 만든 실제 문장 표현 */
    }
    var row = q.gp ? gpRowOf(q.gp) : null;
    var f = row ? (row.r[1] + ' → ' + row.r[2])
                : gbClip(String(body).split(/\s*(?:→|—)\s*/)[0] || q.hint || qUnitName(q) || '핵심 공식', 44);
    var m = row ? (cue ? cue + ' 뒤' : '') : (body ? gbClip(body, 110) : (q.hint ? gbClip(q.hint, 110) : ''));
    return { t: gbTypeOfGp(q.gp), f: gbClip(f, 78), m: m, tip: ans ? ('정답 ' + gbClip(ans, 42)) : '' };
  }
  /* 같은 공식 판별 키 — G-POINT 표에서 온 공식끼리 공백·기호만 달라도 한 장으로 본다 */
  function gbKey(f) {
    return String(f || '').replace(/\s+/g, '').replace(/[·・.,:→\-–—]/g, '').toLowerCase();
  }
  /* 틀릴 때마다 호출 — 같은 공식은 새 카드로 쌓지 않고 한 장에 합친다
     · 같은 문항은 횟수만 올리고 맨 위로
     · 다른 문항이라도 공식(f)이 같으면 그 카드에 문제만 이어 붙인다(중복 카드 방지) */
  function gbookAdd(q) {
    if (!q || q.s !== 'gtelp' || !S.gbook) return '';
    var id = 'q-' + q.i, it = null, i;
    var back = !!S.gbook.del[id];       /* 예전에 직접 지운 문항이면 다시 깨운다 */
    if (back) delete S.gbook.del[id];
    for (i = 0; i < S.gbook.items.length; i++) if (S.gbook.items[i].id === id) { it = S.gbook.items[i]; break; }
    var c = gbFromQ(q), key = gbKey(c.f);
    if (!it) {
      /* 공식이 같은 카드가 이미 있으면 그 카드에 합친다 */
      for (i = 0; i < S.gbook.items.length; i++) {
        if (gbKey(S.gbook.items[i].f) === key) { it = S.gbook.items[i]; break; }
      }
    }
    if (it) {
      it.n = (it.n || 1) + 1;
      it.at = Date.now();
      it.new = true;
      var qids = (it.qids || (it.qid ? [it.qid] : [])).slice();
      if (qids.indexOf(q.i) < 0) qids.push(q.i);
      it.qids = qids;
      if (qids.length > 1) {
        it.multi = true;
        if (it.tip && it.tip.indexOf('정답 ') === 0) it.tip = '';
      }
      return 'upd';
    }
    c.id = id; c.src = 'q'; c.qid = q.i; c.qids = [q.i]; c.gp = q.gp || 0;
    c.n = 1; c.at = Date.now(); c.new = true; c.d = todayStr();
    S.gbook.items.push(c);
    return back ? 'back' : 'new';
  }
  /* 기존에 저장된 암기장 정리 — 같은 공식 카드가 여러 장이면 한 장으로 합친다(앱 켤 때 1회) */
  function gbMigrate() {
    if (!S.gbook || S.gbook.v === 3) return false;
    var items = Array.isArray(S.gbook.items) ? S.gbook.items : [], keep = {}, out = [], changed = false;
    var qCache = {};
    var qOf = function (id) {
      if (!id) return null;
      if (!(id in qCache)) qCache[id] = D.questions.filter(function (q) { return q.i === id; })[0] || null;
      return qCache[id];
    };
    items.forEach(function (it) {
      if (!it) return;
      /* 예전 텍스트로 저장된 문제 유도 카드는 지금 공식표 기준으로 다시 쓴다 */
      if (it.src === 'q' && it.qid) {
        var q = qOf(it.qid);
        if (q) {
          var fresh = gbFromQ(q);
          if (fresh.f && fresh.f !== it.f) { it.f = fresh.f; changed = true; }
          if (q.gp) { it.m = fresh.m || ''; it.t = fresh.t; }
        }
      }
      var k = gbKey(it.f);
      var qids = (it.qids || (it.qid ? [it.qid] : [])).filter(Boolean);
      if (qids.length > 1) it.qids = qids.filter(function (x, i2) { return qids.indexOf(x) === i2; });
      if (!k) { out.push(it); return; }
      var t = keep[k];
      if (!t) { keep[k] = it; out.push(it); return; }
      /* 합치기: 횟수는 더하고, 최신 기록·문제 목록은 살린다 */
      t.n = (t.n || 1) + (it.n || 1);
      if ((it.at || 0) > (t.at || 0)) { t.at = it.at; t.new = true; }
      var all = ((t.qids || (t.qid ? [t.qid] : [])).concat(qids)).filter(Boolean);
      t.qids = all.filter(function (x, i3) { return all.indexOf(x) === i3; });
      if (!t.m && it.m) t.m = it.m;
      changed = true;
    });
    /* 여러 문제가 한 카드에 모였으면 "정답 X"는 한 문제 얘기라 지운다 */
    out.forEach(function (it) {
      if (it.src === 'q' && (it.qids || []).length > 1) {
        if (it.tip && it.tip.indexOf('정답 ') === 0) { it.tip = ''; changed = true; }
        it.multi = true;
      }
    });
    if (changed) S.gbook.items = out;
    S.gbook.v = 3;
    return changed;
  }
  function gbNotify() {
    GB.notiN++;
    syncBookBadges();
    clearTimeout(GB.notiT);
    GB.notiT = setTimeout(function () {
      var n = GB.notiN; GB.notiN = 0;
      toast('📝 오답 공식 ' + n + '개를 암기장에 담았어요');
    }, 1000);
  }
  function gbCounts() {
    var c = { all: 0 };
    GB_TYPES.forEach(function (t) { c[t.k] = 0; });
    ((S.gbook && S.gbook.items) || []).forEach(function (it) { c.all++; c[it.t] = (c[it.t] || 0) + 1; });
    return c;
  }
  function gbSorted() {
    return ((S.gbook && S.gbook.items) || []).slice().sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
  }
  function gbDate(d) { return String(d || '').slice(5).replace('-', '/'); }
  function gbFootHtml(it) {
    var bits = [];
    if (it.src === 'q') {
      if (it.gp) bits.push('<b>G-POINT ' + it.gp + '</b>');
      var qids = it.qids || (it.qid ? [it.qid] : []);
      if (qids.length > 1) bits.push('관련 문제 ' + qids.length + '개');
      else if (it.qid) bits.push(esc(it.qid));
      bits.push('틀린 ' + (it.n || 1) + '번');
      if (it.d) bits.push(gbDate(it.d));
    } else if (it.src === 'custom') {
      bits.push('직접 추가');
      if (it.d) bits.push(gbDate(it.d));
    } else bits.push('기본 공식');
    return bits.join(' · ');
  }
  function gbCardHtml(it) {
    var tm = gbTypeMeta(it.t);
    return '<article class="gb-card t-' + tm.k + '">' +
      '<div class="gbc-top"><span class="gb-tag t-' + tm.k + '">' + esc(tm.card) + '</span>' +
      (it.new ? '<span class="gb-new">NEW</span>' : '') +
      '<button class="gb-del" data-del="' + esc(it.id) + '" aria-label="외운 공식 지우기">✓ 외웠음</button></div>' +
      '<b class="gb-f">' + esc(it.f) + '</b>' +
      (it.m ? '<p class="gb-m">' + esc(it.m) + '</p>' : '') +
      (it.tip ? '<p class="gb-tip">💡 ' + esc(it.tip) + '</p>' : '') +
      '<div class="gbc-foot">' + gbFootHtml(it) + '</div></article>';
  }
  function renderGbook() {
    var list = $('#gbList');
    if (!list || !S.gbook) return;
    var cnt = gbCounts();
    if ($('#gbCount')) $('#gbCount').textContent = cnt.all + '개';
    if ($('#gbChips')) {
      var chips = [{ k: 'all', n: '전체' }].concat(GB_TYPES);
      $('#gbChips').innerHTML = chips.map(function (c) {
        return '<button class="gb-chip' + (GB.f === c.k ? ' on' : '') + '" data-f="' + c.k + '">' +
          esc(c.n) + '<i>' + (cnt[c.k] || 0) + '</i></button>';
      }).join('');
      $$('#gbChips [data-f]').forEach(function (b) {
        b.onclick = function () { GB.f = b.getAttribute('data-f'); renderGbook(); sfx('tap'); };
      });
    }
    var all = gbSorted();
    var items = all.filter(function (it) { return GB.f === 'all' || it.t === GB.f; });
    if (!items.length) {
      list.innerHTML = '<div class="gb-empty"><b>' + (all.length ? '이 유형은 아직 비었어요' : '암기장이 비었어요') + '</b>' +
        (all.length ? '다른 유형을 눌러 보거나 위의 ＋ 공식으로 한 줄 넣어 보세요.'
                    : '문제를 틀리면 그 문항의 핵심 공식이 자동으로 쌓여요.') + '</div>';
      return;
    }
    list.innerHTML = items.map(gbCardHtml).join('');
    $$('#gbList [data-del]').forEach(function (b) {
      b.onclick = function (ev) { if (ev) ev.stopPropagation(); gbDelete(b.getAttribute('data-del')); };
    });
  }
  function syncBookBadges() {
    var n = (S.gbook && S.gbook.items) ? S.gbook.items.length : 0;
    var a = $('#beN'); if (a) a.textContent = n;
    var b = $('#stBookN'); if (b) b.textContent = n;
  }
  function gbUndoHide() { var u = $('#gbUndo'); if (u) u.classList.add('hidden'); }
  function gbDelete(id) {
    if (!S.gbook) return;
    var idx = -1, i;
    for (i = 0; i < S.gbook.items.length; i++) if (S.gbook.items[i].id === id) { idx = i; break; }
    if (idx < 0) return;
    var it = S.gbook.items.splice(idx, 1)[0];
    S.gbook.del[id] = { at: Date.now(), it: it };
    GB.undo = id;
    save(); renderGbook(); syncBookBadges(); sfx('tap');
    var u = $('#gbUndo'), msg = $('#gbUndoMsg');
    if (u) {
      if (msg) msg.textContent = '“' + gbClip(it.f, 22) + '” 지웠어요';
      u.classList.remove('hidden');
      clearTimeout(GB.undoT);
      GB.undoT = setTimeout(gbUndoHide, 6000);
    }
    toast('외운 공식 1개를 지웠어요');
  }
  function gbUndo() {
    if (!GB.undo || !S.gbook) return;
    var rec = S.gbook.del[GB.undo];
    if (!rec) { GB.undo = null; gbUndoHide(); return; }
    S.gbook.items.push(rec.it);
    delete S.gbook.del[GB.undo];
    GB.undo = null; gbUndoHide();
    save(); renderGbook(); syncBookBadges(); sfx('tap');
    toast('되살렸어요');
  }
  function gbRenderTypes() {
    var box = $('#gbTypes');
    if (!box) return;
    box.innerHTML = GB_TYPES.map(function (t) {
      return '<button type="button" class="gb-tp' + (GB.formT === t.k ? ' on' : '') + '" data-t="' + t.k + '">' + esc(t.n) + '</button>';
    }).join('');
    $$('#gbTypes [data-t]').forEach(function (b) {
      b.onclick = function () { GB.formT = b.getAttribute('data-t'); gbRenderTypes(); sfx('tap'); };
    });
  }
  function gbToggleForm(force) {
    var f = $('#gbForm');
    if (!f) return;
    var on = force != null ? !!force : f.classList.contains('hidden');
    f.classList.toggle('hidden', !on);
    var a = $('#gbAddOpen'); if (a) a.classList.toggle('on', on);
    if (on) {
      gbRenderTypes();
      setTimeout(function () { var i = $('#gbF'); if (i) { try { i.focus(); } catch (e) {} } }, 60);
    }
  }
  function gbSaveForm() {
    var fEl = $('#gbF'), mEl = $('#gbM'), f, m;
    f = fEl ? String(fEl.value || '').trim() : '';
    m = mEl ? String(mEl.value || '').trim() : '';
    if (!f) { toast('공식을 한 줄 적어 주세요'); if (fEl) fEl.focus(); return; }
    S.gbook.items.push({
      id: 'u' + Date.now(), src: 'custom', t: GB.formT, f: gbClip(f, 60), m: gbClip(m, 120),
      tip: '', at: Date.now(), new: true, d: todayStr()
    });
    if (fEl) fEl.value = '';
    if (mEl) mEl.value = '';
    GB.f = 'all';
    gbToggleForm(false);
    save(); renderGbook(); syncBookBadges(); sfx('ok');
    toast('암기장에 추가했어요');
  }
  function openGbook() {
    var el = $('#gbook');
    if (!el) return;
    el.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    gbToggleForm(false);
    GB.undo = null; gbUndoHide();
    renderGbook();
    var sc = $('#gbList'); if (sc) sc.scrollTop = 0;
    sfx('tap');
  }
  function closeGbook() {
    var el = $('#gbook');
    if (!el) return;
    el.classList.add('hidden');
    document.body.style.overflow = '';
    var ch = false;
    (S.gbook.items || []).forEach(function (it) { if (it.new) { delete it.new; ch = true; } });
    if (ch) save();
    syncBookBadges();
    sfx('tap');
  }

  /* ---------- 📊 내 약점 한눈에 ---------- */
  function subOfCourse(c) { return (c && c.subj && c.subj.id) || (c && c.sub) || ''; }
  function weakRows() {
    var rows = [], k, p, j, q, cc, a, ok, w;
    ['crim', 'pol', 'cri'].forEach(function (sid) {
      var sj = SUBJ[sid];
      if (!sj) return;
      var aa = 0, oo = 0, ww = 0;
      for (var kk in S.unit) {
        cc = COURSE[String(kk).split(':')[0]];
        if (!cc || subOfCourse(cc) !== sid) continue;
        aa += S.unit[kk].a || 0; oo += S.unit[kk].ok || 0;
      }
      for (var jj = 0; jj < D.questions.length; jj++) {
        q = D.questions[jj];
        if (q.s === sid && S.wrong[q.i]) ww++;
      }
      rows.push({ k: sid, cid: null, u: null, s: sid, name: sj.name, cap: '형사법·경찰학·범죄학', a: aa, ok: oo, w: ww });
    });
    return rows;
  }
  function renderInsight() {
    var box = $('#icRows');
    if (!box) return;
    var rows = weakRows();
    var cap = '형사법·경찰학·범죄학';
    var ranked = rows.filter(function (r) { return r.a >= WEAK_MIN_N; })
      .sort(function (x, y) { return (x.ok / x.a) - (y.ok / y.a); });
    var top = {};
    ranked.slice(0, 2).forEach(function (r) { top[r.k] = 1; });
    var h = '<div class="ic-cap">' + esc(cap) + '</div>', any = false;
    rows.forEach(function (r) {
      if (r.a) any = true;
      var pct = r.a ? Math.round(r.ok / r.a * 100) : 0;
      var lv = pct < 70 ? 'red' : pct < 85 ? 'yel' : 'grn';
      var low = r.a > 0 && r.a < WEAK_MIN_N;
      var hot = !!top[r.k];
      h += '<button class="ic-row' + (hot ? ' hot' : '') + (r.a ? '' : ' na') + (low ? ' low' : '') + '" data-k="' + esc(r.k) + '">' +
        '<span class="ic-n">' + esc(r.name) + '</span>' +
        '<span class="ic-track"><i class="' + (r.a && !low ? lv : '') + '" style="width:' + (r.a && !low ? Math.max(4, pct) : 0) + '%"></i></span>' +
        (r.a ? (low ? '<b class="ic-p na">표본 부족</b><span class="ic-fr">(' + r.a + '문항)</span>' : '<b class="ic-p ' + lv + '">' + pct + '%</b><span class="ic-fr">(' + r.ok + '/' + r.a + ')</span>') + '<em class="ic-w">오답 ' + r.w + '</em>'
             : '<b class="ic-p na">미풀이</b>') +
        (hot ? '<span class="ic-fire">집중</span>' : '') +
        '</button>';
    });
    var wUnits = (typeof weakTopList === 'function') ? weakTopList(5) : [];
    if (wUnits.length) {
      h += '<div class="ic-wu-cap">많이 틀린 단원 TOP ' + wUnits.length + ' · 누르면 바로 풀기</div>';
      wUnits.forEach(function (w, idx) {
        var c = COURSE[w.cid];
        var sNm = c && SUBJ[c.sub] ? SUBJ[c.sub].name : '';
        var uNm = (c && c.units[w.ui]) ? c.units[w.ui].n : '';
        var uStat = S.unit && S.unit[w.cid + ':' + w.ui];
        var uN = (uStat && uStat.a) || 0;
        var uLow = uN > 0 && uN < WEAK_MIN_N;   /* 12/19: 약점 단원 화면과 같은 기준 — 10문항 미만은 % 대신 '표본 부족 (N문항)' */
        var uPct = uN ? Math.round(uStat.ok * 100 / uN) : null;
        h += '<button class="ic-row hot wu' + (uLow ? ' low' : '') + '" data-wcid="' + esc(w.cid) + '" data-wu="' + w.ui + '">' +
          '<span class="ic-n">' + (idx + 1) + '. ' + esc(sNm + ' · ' + uNm) + '</span>' +
          (uLow ? '<b class="ic-p na">표본 부족</b><span class="ic-fr">(' + uN + '문항)</span>'
                : (uPct !== null ? '<b class="ic-p ' + (uPct < 70 ? 'red' : 'yel') + '">' + uPct + '%</b>' : '')) +
          '<em class="ic-w">오답 ' + w.wrong + '</em>' +
          '<span class="ic-fire">풀기 ›</span>' +
          '</button>';
      });
    }
    box.innerHTML = h;
    $$('#icRows [data-wcid]').forEach(function (b) {
      b.onclick = function () { sfx('tap'); startSession('weakUnit', { cid: b.getAttribute('data-wcid'), u: Number(b.getAttribute('data-wu')) }); };
    });
    /* 📊 12/20 2순위: 학습 데이터 가시화 — 안 본 문항 · 하루 상한에 밀린 복습 · 확신 오답 많은 단원 TOP */
    var dst = insightDataSummary();
    if (dst.has) any = true;
    var dataEl = $('#icData');
    if (dataEl) {
      dataEl.innerHTML = insightDataHtml(dst);
      $$('#icData [data-cf]').forEach(function (b) {
        b.onclick = function () { sfx('tap'); startConfUnit(b.getAttribute('data-cf')); };
      });
    }
    /* v7.3.12 (수진 님 "불필요한 위젯이 시선을 빼앗지 않게") — 아직 한 문제도 안 풀었으면
       '미풀이 · 미풀이 · 미풀이' 세 줄짜리 빈 카드가 홈 맨 위를 차지한다. 내용이 없으면 카드째 숨깐다 */
    var card = $('#insightCard');
    if (card) card.classList.toggle('hidden', !any);
    var note = $('#icNote');
    if (note) note.textContent = any ? '정답률 낮은 순 · (맞힌/푼)' : '문제를 풀면 단원별 정답률이 쌓여요';
    $$('#icRows [data-k]').forEach(function (b) {
      b.onclick = function () { icTap(b.getAttribute('data-k')); };
    });
  }
  function icTap(key) {
    var row = null;
    weakRows().forEach(function (r) { if (r.k === key) row = r; });
    if (!row) return;
    sfx('tap');
    var nm = row.name.replace(/^(Unit\s*)?\d+\s*/, '');
    if (!row.a) { toast(nm + '은(는) 아직 푼 문제가 없어요 · 스테이지에서 그 단원을 체크하면 문제가 열려요'); return; }
    var pool = D.questions.filter(function (q) {
      if (q.s !== row.s) return false;
      if (row.cid) return q.c === row.cid && q.u === row.u;
      return true;
    });
    var ws = pool.filter(function (q) { return !!S.wrong[q.i]; });
    if (ws.length) {
      startSession('ids', { ids: ws.map(function (q) { return q.i; }), n: Math.min(ws.length, 20), noScope: true, title: '🔥 ' + nm + ' 오답 ' + ws.length + '문제' });
    } else {
      startSession('ids', { ids: pool.map(function (q) { return q.i; }), n: 15, noScope: true, title: '🔥 ' + nm + ' 집중 복습' });
    }
  }

  /* ---------- 📊 학습 데이터 가시화 (12/20 2순위) ----------
     · 안 본 문항: 배운 범위(체크한 진도 문제) 중 S.qok·S.wrong·S.qd 기록이 하나도 없는 문항
     · 밀린 복습: 오늘 복습일이 된 오답 중 하루 상한 RV_CAP(20)개를 넘어 오늘 묶음에서 밀린 수 (rvStatus)
     · 확신 오답(conf) 많은 단원 TOP: 😮 확신 오답으로 표시한 문항을 단원(주제)별로 묶어 많은 순 */
  function confTopList(limit) {
    var by = {};
    D.questions.forEach(function (q) {
      var w = S.wrong && S.wrong[q.i];
      if (!w || q.gp) return;
      var tk = qTopic(q), k = tk.cid + ':' + tk.ui;
      var e = by[k] || (by[k] = { k: k, n: 0, tot: 0 });
      e.tot++;
      if (w.conf) e.n++;
    });
    var out = [];
    Object.keys(by).forEach(function (k) {
      var e = by[k], pp = e.k.split(':'), c = COURSE[pp[0]], ui = Number(pp[1]);
      if (!c || !c.units || !c.units[ui]) return;
      e.name = (SUBJ[c.sub] ? SUBJ[c.sub].name + ' · ' : '') + c.units[ui].n;
      if (e.n) out.push(e);
    });
    out.sort(function (a, b) { return b.n - a.n; });
    return out.slice(0, limit || 3);
  }
  function insightDataSummary() {
    var pool = allScopePool().filter(function (q) { return q.s !== 'gtelp'; });
    var unseen = 0;
    pool.forEach(function (q) { if (!S.qok[q.i] && !S.wrong[q.i] && !(S.qd && S.qd[q.i])) unseen++; });
    var rs = rvStatus();
    var left = rs.left.length, over = rs.over.length;
    var conf = confTopList(3);
    var daysLeft = dayGap(todayStr(), S.dday || DTARGET);
    var has = pool.length > 0 || left > 0 || over > 0 || conf.length > 0;
    return { poolN: pool.length, unseen: unseen, left: left, over: over, conf: conf, daysLeft: daysLeft, has: has };
  }
  function insightDataHtml(st) {
    if (!st) return '';
    var h = '<div class="ic-cap">학습 데이터</div>';
    var unseenSub = st.poolN
      ? ('단원 범위 ' + st.poolN + '문항 중' + (st.daysLeft > 0 && st.unseen ? ' · D-' + st.daysLeft + '이면 하루 ' + Math.ceil(st.unseen / st.daysLeft) + '문항' : ''))
      : '강의를 체크하면 단원 범위가 잡혀요';
    var overSub = (st.over
      ? ('오늘 복습 남음 ' + st.left + ' · 오늘 상한 ' + RV_CAP + '개 초과')
      : (st.left ? ('오늘 복습 남음 ' + st.left + ' · 오늘 상한 ' + RV_CAP + '개')
        : ('오늘 상한 초과 없음 · 오늘 상한 ' + RV_CAP + '개')));
    h += '<div class="icd-grid">' +
      '<div class="icd-cell"><span class="icd-k">안 본 문항</span><b class="icd-v">' + st.unseen.toLocaleString('ko-KR') +
      (st.poolN ? '<small> / ' + st.poolN.toLocaleString('ko-KR') + '</small>' : '') + '</b><i class="icd-s">' + esc(unseenSub) + '</i></div>' +
      '<div class="icd-cell"><span class="icd-k">오늘 상한 초과</span><b class="icd-v">' + st.over + '<small>개</small></b><i class="icd-s">' + esc(overSub) + '</i></div>' +
      '</div>';
    h += '<div class="icd-conf"><span class="icd-k">확신 오답 많은 단원</span>';
    if (st.conf.length) {
      st.conf.forEach(function (c, i) {
        h += '<button class="icd-conf-row" type="button" data-cf="' + esc(c.k) + '"><span>' + (i + 1) + '. ' + esc(c.name) + '</span><b>' + c.n + '개 / 틀린 ' + c.tot + '문항 ›</b></button>';
      });
      h += '<i class="icd-s">누르면 그 단원의 확신 오답만 다시 풀어요</i>';
    } else {
      h += '<i class="icd-s">아직 없음 — 답하기 전 🎯 확신해요를 켜고 틀리거나 😮 확신 오답을 누르면 여기 쌓여요</i>';
    }
    h += '</div>';
    return h;
  }
  function startConfUnit(uk) {
    if (!uk) return;
    var ids = [];
    D.questions.forEach(function (q) {
      var w = S.wrong && S.wrong[q.i];
      if (!w || !w.conf || q.gp) return;
      var tk = qTopic(q);
      if (tk.cid + ':' + tk.ui === uk) ids.push(q.i);
    });
    if (!ids.length) { toast('이 단원에 확신 오답이 없어요'); return; }
    var p = uk.split(':'), c = COURSE[p[0]], u = Number(p[1]);
    var nm = c && SUBJ[c.sub] ? SUBJ[c.sub].name + ' · ' + unitName(p[0], u) : uk;
    startSession('ids', { ids: ids, n: Math.min(ids.length, 20), noScope: true, title: '😮 확신 오답 · ' + nm });
  }
  /* ============================================================
     🎯 지텔프 D-3 · 43점 안전빵 대시보드 (2026-11-26 신설)
     · 순경 합격선 = 3영역 합 129점(평균 43점). 문법 26문항은 100점 환산(1개≈3.85점)
     · 청취·독해는 한 줄 찍기(25+25=50)를 깔고 문법 몫으로 합격선을 넘긴다
     · 안전빵 = 문법 23개(88점), 24개(92점)면 찍기가 37점으로 떨어져도 43.0점
     ============================================================ */
  var GTN = 26, GTSAFE = 23, GTMIN = 21;
  function gtScore26(n) { return Math.round(n / GTN * 100); }
  function gtTotal(n, pick) { return Math.round((gtScore26(n) + pick) / 3 * 10) / 10; }
  /* 누적 문법 정답률 → 26문항 환산 */
  function gtPress() {
    var a = 0, ok = 0, w = 0;
    for (var k in S.unit) {
      var p = String(k).split(':');
      if (p[0] !== 'gtp33') continue;
      a += S.unit[k].a || 0; ok += S.unit[k].ok || 0;
    }
    D.questions.forEach(function (q) { if (q.s === 'gtelp' && S.wrong[q.i]) w++; });
    return { a: a, ok: ok, acc: a ? Math.round(ok / a * 100) : 0, est: a ? Math.round(ok / a * GTN) : 0, w: w };
  }
  function gtRecentMini() {
    var h = (S.miniHistory || []).filter(function (x) { return x && (x.id === 'gt26' || x.id === 'gt10'); });
    return h.length ? h[h.length - 1] : null;
  }
  function gtBestMini() {
    var b = S.miniBest || {};
    if (b.gt26) return { ok: b.gt26, tot: 26 };
    if (b.gt10) return { ok: b.gt10, tot: 10 };
    return null;
  }
  function gtWeakTargets() {
    return weakRows().filter(function (r) { return r.s === 'gtelp' && r.a >= 1; })
      .sort(function (x, y) { return (x.ok / x.a) - (y.ok / y.a); }).slice(0, 2);
  }
  function gtUnitShort(r) { return String(r.name || '').replace(/^(Unit\s*)?\d+\s*/, ''); }
  /* 미니 모의고사 채점 → 43점 안전빵 판정 (청취·독해 찍기 40~50점 가정) */
  function gtPassHtml(ok, tot) {
    var ok26 = tot === GTN ? ok : Math.round(ok / tot * GTN);
    var sc = gtScore26(ok26);
    var lo = (sc + 40) / 3, hi = (sc + 50) / 3, worst = (sc + 37) / 3;
    var gap = Math.max(0, GTSAFE - ok26);
    var lv = ok26 >= GTSAFE ? '' : ok26 >= GTMIN ? ' warn' : ' bad';
    var badge = ok26 >= 24 ? '✅ 43점 안전빵 합격'
      : ok26 === 23 ? '🟢 안전빵 23개 (찍기 41점+)'
        : '🟡 아슬아슬 · 23개까지 +' + gap + '개';
    if (ok26 < GTMIN) badge = '🔴 보완 필요 · 23개까지 +' + gap + '개';
    var note = ok26 >= 24 ? '찍기가 37점까지 떨어져도 ' + worst.toFixed(1) + '점 — 어떤 운이어도 합격선 위예요.'
      : ok26 === 23 ? '찍기 41점 이상이면 합격선(43점). 운이 나쁘면 ' + worst.toFixed(1) + '점이라 24개를 노려요.'
        : ok26 === 22 ? '한 개만 더 맞히면 안전빵(23개)이에요.'
          : '틀린 문항은 아래 해설 펼쳐서 ⚡ 3초 컷 공식만 다시 읽어요.';
    var strip = '';
    for (var i = 0; i < GTN; i++) strip += '<span class="' + (i < ok26 ? 'on' : i < GTSAFE ? 'need' : '') + '"></span>';
    return '<div class="gtpass' + lv + '">' +
      '<div class="gtp-h"><b>문법 ' + ok26 + '/' + GTN + '개 (' + sc + '점)</b><span class="gtp-badge">' + badge + '</span></div>' +
      '<p class="gtp-line">청취·독해 한 줄 찍기(40~50점) 시 예상 총점 <b>' + lo.toFixed(1) + '~' + hi.toFixed(1) + '점</b>' +
      (tot === GTN ? '' : ' · 26문항 환산') + '</p>' +
      '<div class="gtp-strip">' + strip + '</div>' +
      '<p class="gtp-note">🟩 맞힌 칸 · 🟨 안전빵(23개)까지 ' + gap + '칸 — ' + note + '</p>' +
      '</div>';
  }
  function renderGtDash() {
    var box = $('#gtDash');
    if (!box) return;
    var on = S.subj === 'gtelp';
    box.classList.toggle('hidden', !on);
    /* 지텔프 탭: 순경 D-266 큰 카드는 숨기고 1줄 요약만 / 경찰 3과목 탭: 순경 카드만 */
    var dc = $('#ddayCard'); if (dc) dc.classList.toggle('hidden', on);
    var mr = $('#gtMiniRow'); if (mr) mr.classList.toggle('hidden', !on);
    if (!on) return;
    var g = gtPress(), rec = gtRecentMini(), best = gtBestMini();
    if ($('#gtdDday')) $('#gtdDday').textContent = ddayLabel(GTELP);
    /* 기준이 되는 숫자: 최근 모의고사가 있으면 그것, 없으면 누적 문법 정답률 환산 */
    var base = rec ? (rec.tot === GTN ? rec.ok : Math.round(rec.ok / rec.tot * GTN)) : g.est;
    var gap = Math.max(0, GTSAFE - base);
    var lv = base >= GTSAFE ? '' : base >= GTMIN ? ' warn' : ' bad';
    var bd = $('#gtdBadge');
    if (bd) {
      bd.className = 'gtd-badge' + lv;
      bd.textContent = '총점 ' + gtTotal(base, 50).toFixed(1) + '점';
    }
    var sc = $('#gtdScore');
    if (sc) sc.textContent = base + ' / ' + GTN;
    var sn = $('#gtdScoreNote');
    if (sn) sn.textContent = gap ? '안전빵 23개까지 ' + gap + '개' : '안전빵 23개 도달';
    var fill = $('#gtdBarFill');
    if (fill) {
      fill.className = base >= GTSAFE ? 'ok' : base >= GTMIN ? '' : 'bad';
      fill.style.width = Math.min(100, base / GTN * 100) + '%';
    }
    var meta = $('#gtdMeta');
    if (meta) {
      var bits = [];
      if (rec) bits.push('최근 모의 ' + rec.ok + '/' + rec.tot);
      if (best) bits.push('최고 ' + best.ok + '/' + best.tot);
      bits.push(g.a ? '누적 문법 ' + g.acc + '%' : '문법 기록 없음');
      meta.textContent = bits.join(' · ');
    }
    var tbl = $('#gtdTable');
    if (tbl) {
      tbl.innerHTML =
        '<div class="gtd-tr"><span class="k">합격선</span><span class="v">총점 <b>43점</b>+ · 청취·문법·독해 합 129점+</span></div>' +
        '<div class="gtd-tr"><span class="k">찍기 50점</span><span class="v">문법 <b>21개</b>(81점) → 43.7점</span></div>' +
        '<div class="gtd-tr"><span class="k">찍기 37점</span><span class="v">문법 <b>24개</b>(92점) → 43.0점 · 23개(88점)는 찍기 41점+</span></div>' +
        '<div class="gtd-tr hi"><span class="k">안전빵</span><span class="v">문법 <b>23개</b>(88점) · 24개면 찍기 운 나빠도 넘어요</span></div>';
    }
    var ws = gtWeakTargets();
    var sub = $('#gtdWeakSub');
    if (sub) sub.textContent = ws.length ? ws.map(gtUnitShort).join(' · ') + ' 15문제' : '아직 기록 없음 · 바로 풀기';
    var bn = $('#gtdBookN');
    if (bn) bn.textContent = ((S.gbook && S.gbook.items) || []).length;
  }
  /* ① 약점 집중 15문제 — 정답률 낮은 하위 2단원의 현재 오답 → 한 번도 못 맞힌 문제 순 */
  function gtWeak15() {
    var targets = gtWeakTargets();
    if (!targets.length) {
      /* 기록이 없을 때: 배운 순서(Unit 01~)대로 첫 15문제로 기록을 만든다 */
      var first = D.questions.filter(function (q) { return q.s === 'gtelp'; }).slice(0, 15).map(function (q) { return q.i; });
      if (first.length) {
        toast('아직 지텔프 기록이 없어요 · 첫 15문제로 약점부터 잡아요');
        startSession('ids', { ids: first, n: first.length, noScope: true, title: '🎯 지텔프 첫 15문제' });
        return;
      }
      startSession('all', {});
      return;
    }
    var ids = [], seen = {};
    var add = function (q) { if (q && !seen[q.i]) { seen[q.i] = 1; ids.push(q.i); } };
    var inT = function (q) {
      return targets.some(function (r) { return q.c === r.cid && q.u === r.u; });
    };
    /* 1순위: 그 두 단원에서 지금 틀려 있는 문제 */
    D.questions.forEach(function (q) { if (q.s === 'gtelp' && S.wrong[q.i] && inT(q)) add(q); });
    /* 2순위: 한 번도 맞힌 적 없는(미숙지) 문제 */
    targets.forEach(function (r) {
      D.questions.forEach(function (q) {
        if (q.s === 'gtelp' && q.c === r.cid && q.u === r.u && !(S.qok[q.i] > 0)) add(q);
      });
    });
    /* 3순위: 모자라면 두 단원 문제로 채워 15문항 */
    targets.forEach(function (r) {
      D.questions.forEach(function (q) { if (q.s === 'gtelp' && q.c === r.cid && q.u === r.u) add(q); });
    });
    if (ids.length > 15) ids = ids.slice(0, 15);
    if (!ids.length) { toast('그 단원 문제가 아직 없어요'); return; }
    var nm = targets.map(gtUnitShort).join('·');
    startSession('ids', { ids: ids, n: ids.length, noScope: true, title: '🔥 약점 ' + nm + ' ' + ids.length + '문제' });
  }
  /* ③ 시험장 3초 컷 치트시트 */
  var GT_CHEAT = [
    { t: '01 가정법', gp: 'G-POINT 1~2', rows: [
      ['If + 주어 + 과거동사', 'would / could / might + 동사원형'],
      ['If + 주어 + had pp (= Had 주어 pp)', 'would / could / might + have pp']
    ], cue: '빈칸 앞이 if + 과거동사면 주절은 would + 원형, if + had pp면 would have pp',
      trap: 'if절·주절 시제가 섞이면 혼합가정법 / 동사 뒤 if는 "~인지"라 가정법이 아니에요' },
    { t: '02 should 생략', gp: 'G-POINT 3', rows: [
      ['that절 동사 자리가 빈칸', '주어 + 동사원형 (should 생략)']
    ], cue: 'suggest·demand·require·essential·imperative·It is necessary 등 뒤 that절이면 주어 + 동사원형',
      trap: 'that절 주어가 3인칭 단수여도 -s를 붙이지 않아요' },
    { t: '03 시제', gp: 'G-POINT 4~10', rows: [
      ['while·when + 과거', 'was / were ~ing'],
      ['now · right now · at the moment', 'am / are / is ~ing'],
      ['tomorrow · next · by + 미래', 'will be ~ing'],
      ['before·after·when·until·by the time + 현재동사', 'will be ~ing'],
      ['yesterday · ago · last · up until then(그때까지)', 'had been ~ing'],
      ['by + 과거 · before·until·by the time + 과거동사/과거시점', 'had been ~ing'],
      ['now · right now · at the moment + for(~동안) · since(~부터)', 'has / have been ~ing'],
      ['tomorrow · by + 미래 · by the time + 현재동사 + for · since', 'will have been ~ing']
    ], cue: '단서는 시간절 안의 동사 시제 — before·until·by the time 뒤가 현재동사면 미래(will), 과거동사면 과거(had been ~ing)',
      trap: 'before = 과거, by/by the time = 미래가 아니에요 — 뒤에 오는 동사가 현재면 미래, 과거면 과거!' },
    { t: '04 준동사', gp: 'G-POINT 11~20', rows: [
      ['전치사 뒤 · 주어 자리', '~ing (동명사)'],
      ['동사 뒤 목적어 (enjoy·avoid·finish·mind·keep)', '~ing'],
      ['동사 뒤 목적어 (decide·want·hope·plan·agree·refuse)', 'to 부정사'],
      ['부사(~하기 위하여) · 형용사(~할) 자리', 'to 부정사'],
      ['가주어 it + 진주어', 'to 부정사'],
      ['be pp + 빈칸 (be allowed/required/expected)', 'to 부정사']
    ], cue: '빈칸 바로 앞이 전치사면 ~ing, 동사 뒤면 그 동사의 짝(to / ~ing)을 외워서 고르기',
      trap: 'allow·advise·encourage·recommend·require는 「목적어 + to부정사」 (be caught 뒤는 ~ing)' },
    { t: '05 관계사', gp: 'G-POINT 21~26', rows: [
      ['사람 + 뒤에 주어 없음', 'who / that'],
      ['사람 + 뒤에 목적어 없음', 'whom / who / that'],
      ['사물 + 뒤에 주어나 목적어 없음', 'which / that'],
      ['뒤에 소유의 관계(그의·그것의)', 'whose'],
      ['뒷문장이 완전 + 선행사가 장소·때', 'where / when']
    ], cue: '빈칸 앞 명사가 사람인지 사물인지, 뒤에 주어·목적어가 빠졌는지 두 가지만 봐요',
      trap: ', 뒤에 빈칸이 있으면 that은 답에서 소거' },
    { t: '06 조동사', gp: 'G-POINT 27~31', rows: [
      ['능력·가능성·허락', 'can / could'],
      ['충고·권유·당위(~하는 게 좋다)', 'should'],
      ['무조건 해야 하는 의무', 'must'],
      ['미래의 확실한 일·의지·본능·습성', 'will / would'],
      ['약한 추측(~일지도)', 'may / might']
    ], cue: '해석으로 갈라요 — 권고·당위면 should, 강제면 must, 추측이면 may/might',
      trap: 'shall은 답이 아닐 가능성이 높아요 (권고 자리에 shall을 고르면 오답)' },
    { t: '07 연결어', gp: 'G-POINT 32~33', rows: [
      ['접속부사(however·therefore·moreover) 뒤', ', S + V (없어도 문법 오류 없음)'],
      ['접속사(because·although·while) 뒤', 'S + V (없으면 문법 오류)']
    ], cue: '빈칸 뒤에 ,가 있고 완전한 절이 오면 접속부사, 절이 그대로 이어지면 접속사',
      trap: '접속부사는 빠져도 문법 오류가 없고, 접속사는 S+V가 없으면 오류 — 이 차이로 갈라요' }
  ];
  function gtCheatHtml() {
    var h = '<div class="gtc-top">' +
      '<b>🎯 ' + ddayLabel(GTELP) + ' · 43점 안전빵 한 줄 요령</b>' +
      '<p>① 청취 26문항 — <b>모두 같은 번호</b> 하나로 (평균 25점)</p>' +
      '<p>② 독해·어휘 28문항 — <b>역시 같은 번호</b> 하나로 (평균 25점)</p>' +
      '<p>③ 문법 26문항에 <b>20분</b> 몰아주기 — <b>21개면 합격, 23개면 안전빵</b></p>' +
      '<p class="t">문법 1개 ≈ 3.8점 · 26문항이 100점 환산 · 합격선은 3영역 합 129점</p>' +
      '</div>';
    GT_CHEAT.forEach(function (u) {
      h += '<section class="gtc"><div class="gtc-h"><b>' + esc(u.t) + '</b><i>' + esc(u.gp) + '</i></div>';
      u.rows.forEach(function (r) {
        h += '<div class="gtc-r"><span class="c">' + esc(r[0]) + '</span><span class="a">' + esc(r[1]) + '</span></div>';
      });
      h += '<p class="gtc-cue">⚡ 3초 컷: ' + esc(u.cue) + '</p>' +
        '<p class="gtc-trap">❗ ' + esc(u.trap) + '</p></section>';
    });
    h += '<p class="gtc-end">여기까지 읽었으면 문법은 준비 끝이에요. 틀린 문제의 공식만 따로 보려면 아래 <b>📝 내 오답 공식 암기장</b>을 누르세요.</p>';
    return h;
  }
  function openGtCheat() {
    var el = $('#gtcs');
    if (!el) return;
    $('#gtcsBody').innerHTML = gtCheatHtml();
    el.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    $('#gtcsBody').scrollTop = 0;
    sfx('tap');
  }
  function closeGtCheat() {
    var el = $('#gtcs');
    if (!el || el.classList.contains('hidden')) return;
    el.classList.add('hidden');
    if ($('#gbook').classList.contains('hidden') && $('#quiz').classList.contains('hidden')) document.body.style.overflow = '';
  }

  /* ---------- header / tabs ---------- */
  function hexA(hex, a) {
    var c = String(hex).replace('#', '');
    if (c.length === 3) c = c[0] + c[0] + c[1] + c[1] + c[2] + c[2];
    var r = parseInt(c.substr(0, 2), 16), g = parseInt(c.substr(2, 2), 16), b = parseInt(c.substr(4, 2), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
  }
  function applyTheme() {
    var s = SUBJ[S.subj], rt = document.documentElement.style;
    rt.setProperty('--c', s.color);
    rt.setProperty('--c-soft', hexA(s.color, 0.16));
    rt.setProperty('--c-dark', shade(s.color, 0.22));
    rt.setProperty('--c-fill', fillOn(s.color));
  }
  /* 흰 글씨를 올리는 과목색 바탕: 글자 대비 4.5:1 이상이 되도록 같은 색을 조금씩 어둡게 */
  function fillOn(hex) {
    var lum = function (h) {
      var c = String(h).replace('#', '');
      return [0, 2, 4].map(function (i) { var v = parseInt(c.substr(i, 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); })
        .reduce(function (a, v, i) { return a + v * [0.2126, 0.7152, 0.0722][i]; }, 0);
    };
    var c = hex;
    for (var k = 0; k < 40 && 1.05 / (lum(c) + 0.05) < 4.6; k++) c = shade(hex, -0.01 * (k + 1));
    return c;
  }
  function shade(hex, amt) {
    var c = hex.replace('#', '');
    var r = parseInt(c.substr(0, 2), 16), g = parseInt(c.substr(2, 2), 16), b = parseInt(c.substr(4, 2), 16);
    var f = function (v) { v = Math.round(v + 255 * amt); return Math.max(0, Math.min(255, v)); };
    return '#' + [f(r), f(g), f(b)].map(function (v) { return ('0' + v.toString(16)).slice(-2); }).join('');
  }
  function rankOf(xp) {
    var r = RANKS[0], i = 0;
    for (var k = 0; k < RANKS.length; k++) if (xp >= RANKS[k].xp) { r = RANKS[k]; i = k; }
    return { r: r, i: i, next: RANKS[i + 1] || null };
  }
  function renderHud() {
    /* v7.3.15 — 상단 🔥 연속일 배지를 화면에서 뺐다(수진 님 12/12 "봐도 더 열심히 해야지 같은 생각 안 든다").
       기록(S.streak·S.days)은 그대로 두고 보이는 것만 끈다 */
    var sn = $('#streakN');
    if (sn) sn.textContent = S.streak.n || 0;
    $('#xpN').textContent = xpAvail();
    var chip = $('#xpN') && $('#xpN').parentNode;
    if (chip) chip.title = '쓸 수 있는 P ' + xpAvail() + ' · 누적 ' + (S.xp || 0) + ' P';
    $('#mute').textContent = S.muted ? '🔇' : '🔊';
    var rk = rankOf(S.xp || 0);
    $('#rankBadge').innerHTML = '<span>' + rk.r.e + '</span>' + rk.r.n;
    $('#rankBadge').title = rk.next ? (rk.next.n + '까지 ' + (rk.next.xp - (S.xp || 0)) + ' P') : '최고 계급';
  }
  function checkPromotion() {
    /* 🎮 2026-12-07: 포인트·계급·승진 팝업은 화면에서 뺀다 (수진 님 "포인트는 신경도 안 쓰이고 없어도 될 것 같아")
       · 점수·배지 같은 외적 보상은 학습 성취에 효과가 작고(Sailer & Homner 2020, Educ. Psychol. Review 32),
         문제를 푸는 도중 팝업은 해설을 읽을 주의만 뺏는다 → 기록(S.xp·rankIdx)은 남겨 두고 보이는 것만 끈다 */
    S.rankIdx = rankOf(S.xp || 0).i; return;
    var now = rankOf(S.xp || 0);
    if (S.rankIdx === undefined) { S.rankIdx = now.i; return; }
    if (now.i > S.rankIdx) {
      S.rankIdx = now.i; save();
      sfx('level'); confetti(80);
      openRankSheet(now.r, true);
    } else if (now.i < S.rankIdx) { S.rankIdx = now.i; save(); }
  }
  function rankSheetHtml(rank, promoted) {
    var rk = rankOf(S.xp || 0);
    var html = '<button class="sheet-close" data-close="1">✕</button>';
    if (promoted && rank) {
      html += '<div class="promo"><div class="promo-emoji">' + rank.e + '</div>' +
        '<h2>' + rank.n + ' 승진!</h2><p>축하합니다! ' + (S.xp || 0) + ' P로 <b>' + rank.n + '</b>이 되었어요.</p></div>';
    } else {
      html += '<div class="sheet-num">나의 계급</div><div class="sheet-title">' + rk.r.e + ' ' + rk.r.n + '</div>' +
        '<div class="sheet-meta">누적 ' + (S.xp || 0) + ' P' + (rk.next ? ' · 다음 계급 ' + rk.next.n + '까지 ' + (rk.next.xp - (S.xp || 0)) + ' P' : ' · 최고 계급') + '</div>';
    }
    html += '<div class="rank-list">';
    RANKS.forEach(function (r, i) {
      var cls = 'rank-item' + (i <= rk.i ? ' got' : '');
      html += '<div class="' + cls + '"><span>' + r.e + '</span><b>' + r.n + '</b><i>' + r.xp + ' P</i></div>';
    });
    html += '</div>' + xpSpendHtml();
    html += '<button class="btn primary" data-close="1" style="margin-top:12px">확인</button>';
    return html;
  }
  function openRankSheet(rank, promoted) {
    $('#sheetIn').innerHTML = rankSheetHtml(rank, promoted);
    $('#sheet').classList.remove('hidden');
  }
  /* 헤더 실제 높이를 CSS 변수로 넘겨 과목 탭이 그 아래에 정확히 붙게 한다(카드가 반쯤 비치는 겹침 방지) */
  function syncTopHeight() {
    var h = $('header.top');
    if (!h) return;
    document.documentElement.style.setProperty('--topH', Math.round(h.offsetHeight) + 'px');
  }
  function renderCurriTabs() {
    var el = $('#curriTabs');
    if (!el) return;
    if (S.subj === 'gtelp' || !TRACK_MAP[S.subj]) {
      el.classList.add('hidden');
      return;
    }
    el.classList.remove('hidden');
    var curC = S.course[S.subj] || (TRACK_MAP[S.subj] ? TRACK_MAP[S.subj].basic : '');
    var activeTrack = 'basic';
    if (TRACK_MAP[S.subj]) {
      Object.keys(TRACK_MAP[S.subj]).forEach(function (t) {
        if (TRACK_MAP[S.subj][t] === curC) activeTrack = t;
      });
    }
    el.innerHTML = CURRI_TRACKS.map(function (tr) {
      var on = tr.id === activeTrack ? ' on' : '';
      return '<button class="ctab' + on + '" data-track="' + tr.id + '">' + tr.n + '</button>';
    }).join('');
    $$('#curriTabs [data-track]').forEach(function (b) {
      b.onclick = function () {
        var tid = b.getAttribute('data-track');
        var cid = TRACK_MAP[S.subj] && TRACK_MAP[S.subj][tid];
        if (!cid) return;
        S.course[S.subj] = cid;
        var p = $('#path'); if (p) p._scrolled = false;
        save();
        sfx('tap');
        renderAll();
      };
    });
  }

  function renderSubtabs() {
    var el = $('#subtabs'); el.innerHTML = '';
    D.subjects.forEach(function (s) {
      var b = document.createElement('button');
      b.className = 'stab' + (s.id === S.subj ? ' on' : '');
      if (s.id === S.subj) b.style.background = '#2563eb';
      b.setAttribute('data-sub', s.id);
      b.setAttribute('aria-label', s.name + ' · ' + s.teacher);
      b.innerHTML = '<b>' + s.name + '</b>';
      b.onclick = function () {
        if (S.subj === s.id) return;
        S.subj = s.id; save(); sfx('tap');
        renderAll(); window.scrollTo({ top: 0, behavior: 'smooth' });
      };
      el.appendChild(b);
    });
    var onTab = el.querySelector('.stab.on');
    if (onTab && onTab.scrollIntoView) { try { onTab.scrollIntoView({ block: 'nearest', inline: 'center' }); } catch (e) {} }
    syncTopHeight();
  }

  /* ---------- 오늘의 목표 ---------- */
  function dayRec() {
    var t = todayStr();
    if (!S.days[t]) S.days[t] = { xp: 0, ans: 0, ok: 0 };
    return S.days[t];
  }
  function todayLectures(cid) {
    var m = ckMap(cid), t = todayStr(), out = [];
    Object.keys(m).forEach(function (n) { if (m[n] === t) out.push(Number(n)); });
    return out.sort(function (a, b) { return a - b; });
  }
  function todayLectureCount() {
    var n = 0;
    D.subjects.forEach(function (s) {
      s.courses.forEach(function (c) { n += todayLectures(c.id).length; });
    });
    return n;
  }
  /* 🎯 하루 문제 목표는 첫 화면 '오늘 목표' 막대의 S.dayGoal 하나만 쓴다 (2026-12-06)
     · 예전엔 오리 말풍선·오늘의 목표 카드·결과 화면이 옛 기본값 S.goal.q(10문제)를 따로 봐서
       막대는 11/30(37%)인데 오리는 '끝냈으면 쉬세요'라고 했다 */
  function qGoal() { return S.dayGoal || 30; }
  function renderQuest() {
    var d = dayRec();
    var pctXp = Math.min(100, Math.round((d.xp || 0) / S.goal.xp * 100));
    var pctQ = Math.min(100, Math.round((d.ans || 0) / qGoal() * 100));
    $('#goalXpBar').style.width = pctXp + '%';
    $('#goalQBar').style.width = pctQ + '%';
    $('#goalXpTxt').textContent = (d.xp || 0) + ' / ' + S.goal.xp + ' P';
    $('#goalQTxt').textContent = (d.ans || 0) + ' / ' + qGoal() + '문제';
    var lecN = todayLectureCount();
    $('#goalLecTxt').textContent = lecN + '강 (목표 1강)';
    $('#questLec').classList.toggle('done', lecN >= 1);
    $('#questXp').classList.toggle('done', (d.xp || 0) >= S.goal.xp);
    $('#questQ').classList.toggle('done', (d.ans || 0) >= qGoal());
    var qq = $('#questQ'); if (qq) qq.textContent = '✏️ ' + qGoal() + '문제';
    var all = lecN >= 1 && (d.xp || 0) >= S.goal.xp && (d.ans || 0) >= qGoal();
    var done = [lecN >= 1, (d.xp || 0) >= S.goal.xp, (d.ans || 0) >= qGoal()].filter(Boolean).length;
    $('#questPct').textContent = done + '/3 완료';
    $('#questCard').classList.toggle('all-done', all);
    renderGoalBar();
  }

  /* ---------- 오늘 목표 게이지 (문항·OX·빈칸 모두 포함) ---------- */
  function renderGoalBar() {
    var el = $('#goalBar');
    if (!el) return;
    var d = dayRec(), goal = S.dayGoal || 30, n = d.ans || 0;
    var pct = Math.min(100, Math.round(n / goal * 100));
    var done = n >= goal;
    var txt = $('#gbText'), pe = $('#gbPct'), fill = $('#gbFill');
    if (txt) txt.textContent = done ? (n + '문제 · 목표 ' + goal + ' 달성') : (n + ' / ' + goal + '문제');
    if (pe) pe.textContent = pct + '%';
    if (fill) fill.style.width = pct + '%';
    el.classList.toggle('done', done);
    var dn = $('#gbDone'); if (dn) dn.classList.toggle('hidden', !done);
    var st = $('#gbSet'); if (st) st.textContent = goal + '문제 ▾';
    var sg = $('#stGoalBtn'); if (sg) sg.textContent = '🎯 오늘 목표 문제 수 바꾸기 (' + goal + '문제)';
  }
  function openGoalSheet() {
    var opts = [10, 20, 30, 50], cur = S.dayGoal || 30;
    var h = '<button class="sheet-close" data-close="1">✕</button>' +
      '<div class="sheet-num">오늘 목표</div>' +
      '<div class="sheet-title">하루에 몇 문제 풀까요?</div>' +
      '<div class="sheet-meta">문항 풀이·OX 회독·빈칸 채우기가 모두 오늘 푼 문제로 집계돼요.</div><div class="goal-opts">';
    opts.forEach(function (n) {
      h += '<button class="goal-opt' + (n === cur ? ' on' : '') + '" data-n="' + n + '">' + n + '문제</button>';
    });
    h += '</div>';
    $('#sheetIn').innerHTML = h;
    $('#sheet').classList.remove('hidden');
    $$('#sheetIn .goal-opt').forEach(function (b) {
      b.onclick = function () {
        S.dayGoal = Number(b.getAttribute('data-n')); S.goal.q = S.dayGoal; save(); closeSheet(); renderGoalBar(); renderStageV2(); renderQuest(); renderMascot(); renderDash(); renderPassRoutine(); sfx('tap');
        toast('오늘 목표를 ' + S.dayGoal + '문제로 바꿨어요');
      };
    });
  }

  /* ---------- 오늘의 챌린지 ---------- */
  function todayChallenges() {
    var d = new Date();
    var seed = d.getFullYear() * 372 + (d.getMonth() + 1) * 31 + d.getDate();
    var a = CHALLENGES[seed % CHALLENGES.length];
    var b = CHALLENGES[(seed + 2) % CHALLENGES.length];
    if (b.id === a.id) b = CHALLENGES[(seed + 1) % CHALLENGES.length];
    return [a, b];
  }
  function challengeProgress(c) {
    var day = dayRec();
    if (c.id === 'c10') return { v: day.ans || 0, n: c.need };
    if (c.id === 'combo') return { v: Math.max(S.bestCombo || 0, (typeof QS !== 'undefined' && QS ? QS.maxCombo : 0)), n: c.need };
    if (c.id === 'xp') return { v: day.xp || 0, n: c.need };
    if (c.id === 'lec') return { v: todayLectureCount(), n: c.need };
    return { v: 0, n: 1 };
  }
  function renderChallenges() {
    var el = $('#challengeList');
    if (!el) return;
    var ch = todayChallenges(), html = '';
    ch.forEach(function (c) {
      var p = challengeProgress(c);
      var done = p.v >= p.n;
      html += '<div class="ch-item' + (done ? ' done' : '') + '"><span class="ch-ico">' + (done ? '✅' : '🎯') + '</span>' +
        '<span class="ch-t">' + c.t + '</span>' +
        '<span class="ch-n">' + Math.min(p.v, p.n) + '/' + p.n + '</span></div>';
    });
    el.innerHTML = html;
  }
  function passGauge() {
    var acc = S.ans ? S.ok / S.ans : 0;
    var gtelpAns = 0, gtelpOk = 0;
    Object.keys(S.unit).forEach(function (k) { });
    // 지텔프 문법 정답률 → 26문항 환산 (문법 몰빵 전략)
    var gt = S.ans ? Math.round(acc * 26) : 0;
    var score = Math.round(26 * 100 * acc / 26);
    var band = acc >= 0.9 ? '안정권' : acc >= 0.8 ? '합격선 근접' : acc >= 0.65 ? '조금 더' : '기초 다지기';
    return { acc: Math.round(acc * 100), gt: gt, band: band, ans: S.ans || 0 };
  }
  function renderPass() {
    var p = passGauge();
    $('#passBar').style.width = Math.min(100, p.acc) + '%';
    $('#passPct').textContent = p.ans ? p.acc + '%' : '-';
    var gt = S.subj === 'gtelp';
    var ttl = $('.pass-top b');
    if (ttl) ttl.textContent = gt ? '합격 예측' : '누적 정답률';
    if (!gt) {
      /* 과목별 정답률 + 과락(40% 미만) 경고 — 2026-12-03 클로드 제안 병합
         · 순경 공채는 과목마다 40% 미만이면 총점과 상관없이 과락이다
         · 목표는 기존대로 60%(수진 님 기준)로 두고 과락선만 함께 보여 준다 */
      var parts = [], fail = [];
      ['crim', 'pol', 'cri'].forEach(function (sid) {
        var r = subjAcc(sid); if (!r || r.a < 10) return;
        var pc = Math.round(r.ok / r.a * 100);
        parts.push(SUBJ[sid].name + ' ' + pc + '%' + (pc < 40 ? '⚠️' : ''));
        if (pc < 40) fail.push(SUBJ[sid].name);
      });
      $('#passTxt').textContent = p.ans < 10 ? '문제를 10개 이상 풀면 과목별 정답률을 함께 보여 드려요'
        : (parts.length ? parts.join(' · ') : '지금 정답률 ' + p.acc + '%') + ' · ' + p.band;
      $('#passNeed').textContent = fail.length
        ? '⚠️ 과락 위험: ' + fail.join('·') + ' (40% 미만이면 과목 과락)'
        : '목표: 정답률 60% 이상 · 과락선 40%';
      $('#passNeed').classList.toggle('warn', !!fail.length);
      return;
    }
    $('#passTxt').textContent = p.ans < 10 ? '문제를 10개 이상 풀면 예측이 정확해져요' : '문법 26문항 기준 ' + p.gt + '/26 · ' + p.band;
    $('#passNeed').textContent = p.ans ? (p.gt >= 22 ? '목표 22문항 달성!' : '목표 22문항까지 ' + (22 - p.gt) + '문항') : '목표: 문법 22/26';
  }

  /* 12/12 수진 님: "복습탭에 이번주불꽃은 봐도 더 열심히 해야지 같은 생각 안 드는데 왜 있는지 모르겠음"
     → '🔥 이번 주 불꽃' 위젯을 화면에서 걷어냈다 (홈 대시보드·복습·기록 세 곳에 같은 카드가 중복돼 있었다).
     학습 기록 자체(S.days·S.streak)는 그대로 남아 연속 불꽃·방패·보고서 계산에 쓰인다.
     화면에 그릴 곳이 없어졌으므로 renderWeek()는 아무것도 하지 않는 빈 함수로 둔다 (부르는 곳은 그대로). */
  function renderWeek() { }
  /* 🎯 합격 준비도 — 경찰 3과목 전 문항 중 '간격을 두고 다시 맞혀' 장기기억 단계(3회 이상)에 오른 비율 (2026-12-10)
     · S.qd 실제 기록 기반. 오늘 푼 수·정답률과 달리 '남은 것'을 보여 준다 */
  function passReady() {
    var tot = 0, mem = 0, learn = 0, seen = 0;
    D.questions.forEach(function (q) {
      if (String(q.s) === 'gtelp' || q.hide) return;
      tot++;
      var r = S.qd && S.qd[q.i];
      if (!r) return;
      seen++;
      var st = Number(r[4]) || 0;
      if (st >= MEM_ST) mem++;
      else if (st >= 1) learn++;
    });
    /* v7.3.99: 분모 분리 — 전체 대비 %(pct)와 함께 '지금까지 푼 문항 중 숙달 %'(pctSeen)를 따로 보여 준다 */
    return { tot: tot, mem: mem, learn: learn, seen: seen,
      pct: tot ? Math.round(mem / tot * 100) : 0,
      pctSeen: seen ? Math.round(mem / seen * 100) : 0 };
  }
  function paintPassReady() {
    var el = $('#passReady');
    if (!el) return;
    var p = passReady();
    var v = $('#prrVal'), bar = $('#prrBar'), sub = $('#prrSub');
    if (v) v.textContent = p.pct + '%';
    if (bar) bar.style.width = Math.max(1.5, p.pct) + '%';
    if (sub) {
      var seenTxt = p.seen
        ? ('지금 푼 ' + p.seen.toLocaleString() + '문항 중 숙달 ' + p.pctSeen + '% (' + p.mem.toLocaleString() + '/' + p.seen.toLocaleString() + ')')
        : '아직 푼 문항 없음 — 문제를 풀면 여기에 숙달 %가 따로 나와요';
      sub.textContent = '전체 ' + p.tot.toLocaleString() + '문항 대비 21일+ 간격 맞힘 ' + p.mem.toLocaleString() + ' · ' + seenTxt +
        (p.learn ? ' · 익히는 중 ' + p.learn.toLocaleString() : '');
    }
  }

  /* ---------- 첫 화면 컴팩트 대시보드 ---------- */
  function renderDash() {
    var d = dayRec();
    paintPassReady();
    var lecN = todayLectureCount();
    var done = [lecN >= 1, (d.xp || 0) >= S.goal.xp, (d.ans || 0) >= qGoal()].filter(Boolean).length;
    var p = passGauge();
    var cd = 0;
    todayChallenges().forEach(function (c) { var pp = challengeProgress(c); if (pp.v >= pp.n) cd++; });
    var q1 = $('#dashQuest'), q2 = $('#dashPass'), q3 = $('#dashChal');
    if (q1) q1.textContent = '목표 ' + done + '/3';
    if (q2) q2.textContent = p.ans ? '합격 ' + p.acc + '%' : '합격 -';
    if (q3) q3.textContent = '챌린지 ' + cd + '/2';
    var dash = $('#dash'), panel = $('#dashPanel'), bar = $('#dashBar');
    if (dash) dash.classList.toggle('done', done >= 3 && cd >= 2);
    if (panel) panel.classList.toggle('hidden', !S.dashOpen);
    if (dash) dash.classList.toggle('open', !!S.dashOpen);
    if (bar) bar.setAttribute('aria-expanded', S.dashOpen ? 'true' : 'false');
  }

  /* ---------- mascot ---------- */
  var MV = '202612051332';
  /* 순경 공채(2027-08-21) 목표에 맞춘 현실 자극 문구 */
  var MOT = {
    done: [
      '오늘 몫 끝. 이 페이스가 합격이에요.',
      '채웠어요. 안 한 사람과 하루 벌렸어요.',
      '오늘은 여기까지. 내일 또 {q}문제.',
      '{po}까지 이대로만 가면 돼요. 오늘은 끝.',
      '끝냈으면 쉬세요. 내일이 더 중요해요.'
    ],
    none: [
      '어제 외운 것, 오늘 안 풀면 날아가요.',
      '형사법 5문제만. 시작이 반이에요.',
      '0문제로 하루 넘기면 {po}만 줄어요.',
      '책 펴는 3분, 안 펴면 내일 30분.',
      '한 문제만. 시작이 제일 싸요.'
    ],
    mid: [
      '지금 잡은 오답이 시험장 1점이에요.',
      '범죄학 한 강만 더 듣고 마무리해요.',
      '여기서 끊으면 내일 처음부터예요.',
      '오답 다시 맞히는 게 진짜 실력이에요.',
      '{po}. 오늘 몫은 오늘 끝내는 게 싸요.'
    ]
  };
  function motLine(key, n) {
    var arr = MOT[key] || MOT.none;
    var pool = arr;
    /* 날짜 + 푼 문제 수(5문제 단위)에 따라 문구가 바뀜 */
    var s = pool[seedOf(todayStr() + key + '-' + Math.floor((n || 0) / 5)) % pool.length];
    return s.replace('{po}', ddayLabel(S.dday || DTARGET))
      .replace('{q}', String(qGoal()));
  }
  function renderMascot() {
    var d = dayRec();
    var lead = $('#homeBubble');
    if (lead) {
      /* '다 했다' 신호는 오늘 목표(N/30) 하나로 — 예전엔 10문제+50P 기준이라
         30문제 목표인데도 '끌냈으면 쉬세요'가 일찍 떴다 (수진 님 12/06) */
      var key = (d.ans || 0) >= qGoal() ? 'done' : (!(d.ans || 0) ? 'none' : 'mid');
      lead.textContent = motLine(key, d.ans || 0);
    }
    var memo = $('#bubMemo');
    if (memo) paintMemoLine();
  }

  /* ---------- stage ---------- */
  function curCourse() {
    var cid = S.course[S.subj];
    if ((!cid || !COURSE[cid]) && TRACK_MAP[S.subj]) {
      cid = TRACK_MAP[S.subj].basic;
      S.course[S.subj] = cid;
    }
    return COURSE[cid] || (SUBJ[S.subj] ? SUBJ[S.subj].courses[0] : null);
  }

  function latestLectures(cid) {
    var m = ckMap(cid), best = '', nums = [];
    Object.keys(m).forEach(function (n) { if (m[n] > best) best = m[n]; });
    if (!best) return { date: '', nums: [] };
    Object.keys(m).forEach(function (n) { if (m[n] === best) nums.push(Number(n)); });
    return { date: best, nums: nums.sort(function (a, b) { return a - b; }) };
  }

  var lastCourse = '';
  function renderStage() {
    var s = SUBJ[S.subj], c = curCourse();
    if (!c) return;
    if (lastCourse !== c.id) { if (lastCourse && subOfCourse(c) !== 'gtelp') $('#path')._scrolled = false; lastCourse = c.id; }
    var gp = isGP(c);
    $('#heroSub').textContent = s.subLabel || (s.name + ' · ' + s.teacher + ' 교수');
    $('#heroName').textContent = c.name;
    var done = checkedNums(c.id).length;
    $('#progBar').style.width = Math.min(100, (done / c.total) * 100) + '%';
    var tL = todayLectures(c.id);
    $('#progTxt').textContent = done + ' / ' + c.total + uw(c);
    // 강좌 메타 (개강일 · 최근 업로드 · 업로드된 회차)
    var meta = [];
    if (c.open) meta.push('개강 ' + c.open);
    if (c.last) meta.push('최근 업로드 ' + c.last);
    if (!gp) meta.push('업로드 ' + c.lec.filter(function (L) { return L.up; }).length + '/' + c.total + '강');
    $('#heroMeta').textContent = meta.join(' · ');
    var note = '', lecLbl = '';
    var btn = $('#ctaToday');
    if (done === 0) {
      btn.textContent = gp ? 'G-POINT 체크하고 시작하기' : '1강부터 체크하고 시작하기';
      btn.onclick = function () { openSheet(c.id, nextLecture(c.id)); };
      note = gp ? '1번 노드를 눌러 “이 G-POINT 들었어요 ✓”를 누르면 그 포인트 문제가 바로 열려요.'
                : '1번 노드를 눌러 “이 강의 들었어요 ✓”를 누르면 그 강의 문제가 바로 열려요.';
    } else if (tL.length) {
      lecLbl = '오늘 체크한 ' + fmtNums(tL, c);
      note = '오늘 체크한 ' + fmtNums(tL, c) + '에서 문제가 나옵니다.';
    } else {
      var lt = latestLectures(c.id);
      lecLbl = '최근 체크한 ' + (gp ? 'G-POINT' : '강의');
      note = '오늘은 아직 체크한 ' + (gp ? '포인트' : '강의') + '가 없어 ' + lt.date.slice(5).replace('-', '/') + '에 체크한 ' + fmtNums(lt.nums, c) + '(으)로 복습합니다.';
    }
    /* ▶ 오늘 공부 이어서 — 큰 버튼 하나로 ① 오답 복습 → ② 오늘 강의 문제 → ③ 누적 복습 (v7.3.37, 복습 탭 추천 순서와 같게)
       · 아래 '…문제만 바로 풀기'는 복습을 건너뛰고 오늘 강의 문제만 풀 때 (피클·수진 님 요청으로 남겨 둠) */
    btn.classList.toggle('flow', !!lecLbl);
    if (lecLbl) {
      var fsx = flowSteps(), nx = flowNext();
      btn.innerHTML = '<span class="ct-main">' + (nx ? '▶ 오늘 공부 이어서' : '✓ 오늘 공부 끝 · 누적 복습으로 더 풀기') + '</span>' +
        '<span class="ct-steps">' + fsx.map(function (x, i) {
          return '<i class="' + (x.done ? 'ok' : (nx && x.k === nx.k ? 'now' : '')) + '">' + (x.done ? '✓' : '①②③'.charAt(i)) + ' ' + esc(x.n) + '</i>';
        }).join('<em>›</em>') + '</span>';
      btn.onclick = function () { sfx('tap'); var n2 = flowNext(); flowGo(n2 ? n2.k : 'all'); };
    }
    var lecOnly = $('#ctaLecOnly');
    if (lecOnly) {
      lecOnly.classList.toggle('hidden', !lecLbl);
      if (lecLbl) lecOnly.textContent = lecLbl + ' 문제만 바로 풀기 ›';
      lecOnly.onclick = function () { sfx('tap'); startSession('today'); };
    }
    $('#heroNote').textContent = note;
    syncBookBadges();
    $('#ctaAll').onclick = function () { startSession('all'); };
    $('#ctaWrong').onclick = function () { startSession('wrong'); };
    var _tc = $('#ctaCards');
    if (_tc) _tc.onclick = function () { sfx('tap'); MEMO.seg = 'card'; cfStart(); openMemo('card'); };
    var _tb = $('#ctaBlank');
    if (_tb) _tb.onclick = function () { sfx('tap'); startBlank(); };
    var _bm = $('#bmNext');
    if (_bm) _bm.onclick = function () { MEMO_TURN++; MEMO_OPEN = false; paintMemoLine(); sfx('tap'); };
    $('#courseBtn').onclick = openCourseSheet;
    renderTiles();
    renderPath(c);
  }
  function fmtNums(a, c) {
    if (!a.length) return '';
    var gp = isGP(c);
    if (a.length <= 3) return (gp ? 'G-POINT ' : '') + a.join('·') + (gp ? '' : '강');
    return gp ? ('G-POINT ' + a[0] + ' 외 ' + (a.length - 1) + '개') : (a[0] + '강 외 ' + (a.length - 1) + '강');
  }
  function nextLecture(cid) {
    var m = ckMap(cid);
    for (var i = 1; i <= COURSE[cid].total; i++) if (!m[i]) return i;
    return COURSE[cid].total;
  }
  function nodePool(cid, n) { return poolForLecture(cid, n); }
  function isMastered(cid, n) {
    if (!isChecked(cid, n)) return false;
    var pool = nodePool(cid, n);
    if (!pool.length) return false;
    for (var i = 0; i < pool.length; i++) if (S.wrong[pool[i].i]) return false;
    // 그 노드 문제 중 한 개 이상을 실제로 맞혀야 왕관
    for (var j = 0; j < pool.length; j++) if (S.qok[pool[j].i]) return true;
    return false;
  }

  function shortLabel(t) {
    var s = String(t || '').replace(/\s+/g, ' ').trim();
    if (!s) return '';
    s = s.replace(/\s*\(.*\)\s*$/, '');                   // 끝 괄호 설명((will have pp) 등) 제거
    s = s.replace(/\s*\[.*\]\s*$/, '');                    // 끝 대괄호 설명 제거
    s = s.replace(/\s*p\.?\s*\d+(\s*[,~\-]\s*\d+)?\s*$/i, '');   // 끝 페이지 표기(p6~14, p24,20) 제거
    s = s.replace(/\s*\d+\s*번\s*$/, '');                 // 끝 문제 번호(12번) 제거
    s = s.replace(/^제\s*\d+\s*절\s+/, '');               // 앞머리 '제1절' 제거
    return s.trim();
  }

  function renderPath(c) {
    var path = $('#path'); path.innerHTML = '';
    var wrap = path.parentElement;
    var W = wrap.clientWidth || 360;
    var gp = isGP(c), today = todayStr(), doneSet = ckMap(c.id);
    var cur = nextLecture(c.id);
    var NODE = 52, R = NODE / 2, GAP = 72, BAND = 74;
    var list = [], y = 30, lastU = -2;
    c.lec.forEach(function (L) {
      var ui = unitIndex(c.id, L.n);
      if (ui !== lastU) { list.push({ kind: 'banner', ui: ui, y: y }); y += BAND; lastU = ui; }
      list.push({ kind: 'node', L: L, y: y, ui: ui });
      y += GAP;
    });
    var lastY = list.length ? list[list.length - 1].y : 30;
    var H = lastY + R + 26;
    path.style.height = H + 'px';

    var unitCnt = {};
    c.lec.forEach(function (L) {
      var ui = unitIndex(c.id, L.n);
      if (!unitCnt[ui]) unitCnt[ui] = [0, 0];
      unitCnt[ui][1]++;
      if (doneSet[L.n]) unitCnt[ui][0]++;
    });

    var mid = W / 2, amp = Math.min(58, W * 0.17), seq = 0, curY = 30, prevPt = null, segs = [];
    list.forEach(function (it) {
      if (it.kind === 'banner') {
        var u = c.units[it.ui];
        if (!u) return;
        var cnt = unitCnt[it.ui] || [0, 0];
        var el = document.createElement('div');
        el.className = 'unit-banner';
        el.style.top = it.y + 'px';
        el.style.setProperty('--ubc', SUBJ[S.subj].color);
        var uLecs = (c.lec || []).slice(u.a - 1, u.b).filter(function (l) { return l.d; });
        var dateSpan = '';
        if (uLecs.length) {
          var dStart = uLecs[0].d.slice(3).replace('.', '/');
          var dEnd = uLecs[uLecs.length - 1].d.slice(3).replace('.', '/');
          dateSpan = ' (' + (dStart === dEnd ? dStart : dStart + '~' + dEnd) + ')';
        }
        el.innerHTML = '<span class="ub-n">UNIT ' + (it.ui + 1) + '</span>' +
          '<span class="ub-t">' + esc(u.n) + '</span>' +
          '<span class="ub-p">' + (gp ? 'G-POINT ' + u.a + (u.b !== u.a ? '~' + u.b : '') : u.a + '~' + u.b + '강' + dateSpan) +
          ' · ' + cnt[0] + '/' + cnt[1] + '</span>';
        path.appendChild(el);
        prevPt = null;            // 유닛 경계에서는 연결 점선을 긋지 않는다
        return;
      }
      var L = it.L;
      var x = mid + Math.sin(seq * 1.15) * amp;
      seq++;
      var done = !!doneSet[L.n], mast = isMastered(c.id, L.n);
      var w = document.createElement('div');
      w.className = 'node-wrap';
      w.style.left = x + 'px'; w.style.top = it.y + 'px';
      var b = document.createElement('button');
      var cls = 'node';
      if (done) cls += ' done';
      if (!L.up) cls += ' plan';
      if (L.n === cur) cls += ' current';
      if (mast) cls += ' master';
      if (doneSet[L.n] === today) cls += ' today';
      b.className = cls;
      b.innerHTML = '<span class="num">' + L.n + '</span>' +
        (mast ? '<span class="nbadge star" aria-hidden="true">★</span>'
              : done ? '<span class="nbadge" aria-hidden="true">✓</span>' : '');
      b.setAttribute('aria-label', (gp ? 'G-POINT ' + L.n : L.n + '강') + (L.d ? ' · ' + L.d + ' 업로드' : '') +
        (mast ? ' · 마스터' : done ? ' · 완료' : ''));
      b.onclick = function () { sfx('tap'); openSheet(c.id, L.n); };
      w.appendChild(b);
      var lab = shortLabel(L.t);
      if (lab) {
        // 원이 오른쪽에 있으면 라벨은 왼쪽, 왼쪽에 있으면 라벨은 오른쪽 — 어느 쪽이든 화면 안에 들어온다
        var toLeft = x > mid;
        var sp = document.createElement('span');
        sp.className = 'nlabel' + (toLeft ? ' left' : '');
        var dTag = L.d ? '<b class="ndate">' + esc(L.d.slice(3).replace('.', '/')) + '</b> ' : '';
        sp.innerHTML = dTag + esc(lab);
        sp.style.maxWidth = Math.max(52, (toLeft ? x : W - x) - R - 14) + 'px';
        w.appendChild(sp);
      }
      path.appendChild(w);
      if (prevPt) {
        var dx = x - prevPt.x, dy = it.y - prevPt.y;
        var len = Math.sqrt(dx * dx + dy * dy), t = R + 9;
        if (len > t * 2 + 8) {
          var ux = dx / len, uy = dy / len;
          segs.push([prevPt.x + ux * t, prevPt.y + uy * t, x - ux * t, it.y - uy * t]);
        }
      }
      prevPt = { x: x, y: it.y };
      if (L.n === cur) curY = it.y;
    });

    var svg = $('#pathSvg');
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.setAttribute('width', W);
    if (segs.length) {
      svg.innerHTML = segs.map(function (s) {
        return '<path d="M' + s[0].toFixed(1) + ' ' + s[1].toFixed(1) + 'L' + s[2].toFixed(1) + ' ' + s[3].toFixed(1) +
          '" fill="none" stroke="#3a4457" stroke-width="4" stroke-linecap="round" stroke-dasharray="0.1 10"/>';
      }).join('');
    } else {
      svg.innerHTML = '';
    }

    if (!path._scrolled) {
      path._scrolled = true;
      var top = path.getBoundingClientRect().top + (window.scrollY || window.pageYOffset || 0);
      var target = top + curY - (window.innerHeight * 0.45);
      setTimeout(function () { window.scrollTo({ top: Math.max(0, target), behavior: 'auto' }); }, 60);
    }
  }

  /* ---------- sheet ---------- */
  function closeSheet() { $('#sheet').classList.add('hidden'); }
  function closeSheetIfBg(e) {
    if (e.target && e.target.getAttribute && e.target.getAttribute('data-close')) closeSheet();
  }
  function openSheet(cid, n) {
    var c = COURSE[cid], L = c.lec[n - 1];
    if (!L) return;
    var on = isChecked(cid, n);
    var pool = poolForLecture(cid, n);
    var gp = isGP(c), what = gp ? '이 포인트 문제' : (LM_COURSE[cid] ? '이 강의 문제' : '이 단원 문제');
    var st = pool.length ? '<span class="pill">' + what + ' ' + pool.length + '개</span>' : '<span class="pill plan">' + what + ' 준비 중</span>';
    var isCur = n === nextLecture(cid);
    var preN = (!on && !gp) ? pool.filter(function (q) { return !S.qok[q.i] && !S.wrong[q.i] && !(S.qd && S.qd[q.i]) && (q.o || []).length >= 2; }).length : 0;
    var datePill = L.d ? '<span class="pill date">📅 ' + L.d + ' 업로드</span>' : '';
    if (gp) {
      var cnt = pool.length;
      datePill = '<span class="pill date">📘 교재 G-POINT ' + n + '</span>' + (cnt ? '<span class="pill">문제 ' + cnt + '개</span>' : '');
    }
    $('#sheetIn').innerHTML =
      '<button class="sheet-close" data-close="1">✕</button>' +
      '<div class="sheet-num">' + (gp ? SUBJ[c.sub].name + ' · G-POINT ' + n : c.name + ' · ' + n + '강') + (L.up ? '' : ' <span class="pill plan">업로드 예정</span>') + (on ? ' <span class="pill done">체크됨</span>' : '') + '</div>' +
      '<div class="sheet-title">' + (gp ? 'G-POINT ' + n + (L.t ? ' · ' + esc(L.t) : '') : (L.t ? esc(L.t) : '아직 제목이 공개되지 않은 회차예요')) + '</div>' +
      '<div class="sheet-meta">' + (unitOf(cid, n) ? esc(unitOf(cid, n)) + ' · ' : '') + datePill + ' ' + st + '</div>' +
      (posOf(cid, n) ? '<div class="sheet-pos">' + posOf(cid, n) + '</div>' : '') +
      '<button class="btn ' + (on ? 'ghost' : 'primary') + '" id="shToggle">' + (on ? '체크 해제' : (gp ? '이 G-POINT 들었어요 ✓' : '이 강의 들었어요 ✓')) + '</button>' +
      '<button class="btn ghost" id="shQuiz" ' + (on && pool.length ? '' : 'disabled style="opacity:.45"') + '>' + what + ' 풀기</button>' +
      (preN ? '<button class="btn ghost sh-pre" id="shPre">🔮 강의 전 미리 ' + Math.min(3, preN) + '문제 <small>틀려도 기록 안 남아요</small></button>' : '') +
      (isCur ? '<button class="btn ghost" id="shNext">다음 ' + (gp ? 'G-POINT' : '강의') + ' 보기 →</button>' : '');
    $('#sheet').classList.remove('hidden');
    $('#shToggle').onclick = function () {
      var nm = gp ? 'G-POINT ' + n : n + '강';
      if (isChecked(cid, n)) { delete ckMap(cid)[n]; toast(nm + ' 체크를 해제했어요'); }
      else {
        ckMap(cid)[n] = todayStr(); touchDay(); toast(nm + ' 체크! 오늘의 복습에 들어갑니다'); sfx('ok');
        if (isMastered(cid, n)) { sfx('crown'); }
      }
      save(); closeSheet(); renderAll();
    };
    var qb = $('#shQuiz');
    if (qb) qb.onclick = function () { closeSheet(); startSession('lecture', { cid: cid, n: n }); };
    var prb = $('#shPre');
    if (prb) prb.onclick = function () { closeSheet(); startSession('pre', { cid: cid, n: n }); };
    var nb = $('#shNext');
    if (nb) nb.onclick = function () { openSheet(cid, Math.min(c.total, n + 1)); };
  }
  function posOf(cid, n) {
    var c = COURSE[cid];
    if (!c.open || !c.dates) return '';
    return '';
  }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function unitOf(cid, n) {
    var c = COURSE[cid], i = unitIndex(cid, n);
    return i >= 0 ? c.units[i].n : '';
  }
  function openCourseSheet() {
    var s = SUBJ[S.subj];
    var html = '<button class="sheet-close" data-close="1">✕</button>' +
      '<div class="sheet-num">' + (s.subLabel || s.name + ' · ' + s.teacher + ' 교수') + '</div>' +
      '<div class="sheet-title">강좌 선택 <span class="pill">' + s.courses.length + '개</span></div>' +
      '<div class="sheet-meta">2026년 개설 강좌를 최신순으로 모았어요. 지금 듣는 강좌를 고르면 진도가 그 강좌 기준으로 쌓입니다.</div>' +
      '<div class="course-list">';
    s.courses.forEach(function (c) {
      var d = checkedNums(c.id).length;
      var upN = c.lec.filter(function (L) { return L.up; }).length;
      var on = S.course[s.id] === c.id;
      var mt = /^\[([^\]]+)\]\s*(.*)$/.exec(c.name);
      var tag = mt ? mt[1] : '';
      var nm = (mt ? mt[2] : c.name).replace(/\s*\(26년\s*\d{1,2}월\)/, '');
      html += '<button class="course-item' + (on ? ' on' : '') + '" data-c="' + c.id + '">' +
        '<span class="ci-top"><b class="ci-mon">' + (c.mon || '') + '</b>' +
        '<b class="ci-name">' + esc(nm) + '</b>' +
        (on ? '<span class="ci-on">선택</span>' : '') + '</span>' +
        '<span class="ci-meta">' + (tag ? '<b class="ci-tag">' + esc(tag) + '</b> · ' : '') +
        (upN ? '업로드 ' + upN + '/' + c.total + uw(c) : '아직 업로드 전') +
        (c.last ? ' · 최근 ' + c.last : '') + (d ? ' · 내 진도 ' + d + uw(c) : '') + '</span>' +
        '</button>';
    });
    html += '</div>';
    $('#sheetIn').innerHTML = html;
    $('#sheet').classList.remove('hidden');
    $$('#sheetIn [data-c]').forEach(function (b) {
      b.onclick = function () {
        S.course[s.id] = b.getAttribute('data-c');
        $('#path')._scrolled = false; save(); closeSheet(); renderAll(); sfx('tap');
      };
    });
  }

  /* ---------- pools ---------- */
  /* 단원이 여는 문제은행 단원 = bs(기준 은행 연결) + 그 강좌 자기 단원 (v5: 자기 문제가 빠지던 것 수정) */
  function unitBanks(cid, ui) {
    var c = COURSE[cid], u = c.units[ui];
    if (!u) return [];
    if (!u.bs) return [[cid, ui]];
    for (var k = 0; k < u.bs.length; k++) if (u.bs[k][0] === cid && Number(u.bs[k][1]) === ui) return u.bs;
    return u.bs.concat([[cid, ui]]);
  }
  function poolForUnit(cid, ui) {
    var out = [];
    unitBanks(cid, ui).forEach(function (b) {
      var arr = TOPQ[b[0] + ':' + Number(b[1])];
      if (arr) out = out.concat(arr);
    });
    return out;
  }
  function lecQs(cid, n) { return (QL[cid] || {})[n] || []; }
  function addUniq(out, arr) { arr.forEach(function (q) { if (out.indexOf(q) < 0) out.push(q); }); return out; }
  function poolForLecture(cid, n) {
    var c = COURSE[cid], out = [], m = QBY[cid] || {};
    // 지텔프 G-POINT: 포인트 번호가 곧 문제 묶음 (없으면 단원 문제로 대체하지 않는다)
    Object.keys(m).forEach(function (u) {
      m[u].forEach(function (q) { if (q.gp === n) out.push(q); });
    });
    if (out.length || isGP(c)) return out;
    var ui = unitIndex(cid, n);
    /* 2026-12-22: 범죄학·형사법은 이 강의에 정확히 매핑된 문항(q.lm) + 그 강의 해설 문항(q.l)만 낸다.
       매핑이 0개인 강의는 단원 전체로 채우지 않고 빈 목록(준비 중)으로 둔다. */
    if (LM_COURSE[cid]) return addUniq(lmQs(cid, n).slice(), lecQs(cid, n));
    if (ui < 0) return lecQs(cid, n).slice();
    // 그 강의가 속한 단원의 문제 (강좌별 단원 구간이 회차 기준으로 나뉘어 있어도 문제은행은 기준 강좌에서 가져온다)
    // + 그 강의에서 해설하는 모의고사 문항(q.l)
    return addUniq(poolForUnit(cid, ui), lecQs(cid, n));
  }
  function poolForCourse(cid, nums) {
    var c = COURSE[cid], out = [];
    if (!nums.length) return out;
    if (isGP(c)) {
      Object.keys(QBY[cid] || {}).forEach(function (u) {
        QBY[cid][u].forEach(function (q) { if (q.gp && nums.indexOf(q.gp) >= 0) out.push(q); });
      });
      return out;
    }
    c.units.forEach(function (u, i) {
      var hit = nums.some(function (n) { return n >= u.a && n <= u.b; });
      if (hit) out = out.concat(poolForUnit(cid, i));
    });
    nums.forEach(function (n) { var lq = lecQs(cid, n); if (lq.length) addUniq(out, lq); });
    return out;
  }
  function poolForSubject(subjId, numsFilter) {
    var s = SUBJ[subjId], out = [];
    s.courses.forEach(function (c) {
      var nums = checkedNums(c.id);
      if (numsFilter === 'today') {
        var m = ckMap(c.id), t = todayStr();
        nums = Object.keys(m).filter(function (n) { return m[n] === t; }).map(Number);
        if (!nums.length) {
          var lt = latestLectures(c.id);
          nums = lt.nums;
        }
      }
      out = out.concat(poolForCourse(c.id, nums));
    });
    var seen = {};
    return out.filter(function (q) { if (seen[q.i]) return false; seen[q.i] = 1; return true; });
  }
  /* [끝까지] — 누적 랜덤 복습과 같은 풀(체크한 강의·G-POINT 안)에서 개수 상한만 없앤 것.
     안 들은 Unit·안 배운 G-POINT는 여전히 나오지 않는다(예: 지텔프 1~8·13만 체크면 52문제).
     2026년 2차 기출 100문항은 전용 메뉴가 있어 뺀다(체크 진도에 기출 강좌가 없어 자연히 빠진다). */
  function endlessPool() {
    return S.mix ? allScopePool() : scopeQPool(S.subj);
  }
  /* 2026-12-22: 오답노트 전체 목록(S.wrong)은 2026-12-06 처럼 진도와 상관없이 그대로 두고(오답노트 탭에 다 보임),
     '오늘 복습·오늘 오답' 세션(poolWrong)에는 체크한 강의 범위 안의 오답만 낸다.
     · 진도 기준: q.lm 이 있으면 그 매핑 강의(c:l)를 체크했는지, 없으면 예전처럼 inScope(q)
     · 진도 밖 오답은 오늘 오답에 내지 않고 건수만 따로 안내한다(poolWrongOutN) */
  function poolWrongAll() {
    var ids = Object.keys(S.wrong);
    if (!ids.length) return false;
    return D.questions.filter(function (q) {
      if (!S.wrong[q.i]) return false;
      if (S.mix) return true;
      return q.s === S.subj;
    });
  }
  function wrongInScope(q) {
    if (q && q.lm && LM_COURSE[q.lm.c]) return !!scopeKeys()['l:' + q.lm.c + ':' + Number(q.lm.l)];
    return inScope(q);
  }
  function poolWrong() {
    var all = poolWrongAll();
    if (!all || !all.length) return false;
    return all.filter(wrongInScope);
  }
  function poolWrongOutN() {
    var all = poolWrongAll() || [];
    return all.filter(function (q) { return !wrongInScope(q); }).length;
  }

  /* ---------- review view ---------- */
  function renderReview() {
    var c = curCourse(), s = SUBJ[S.subj];
    var tN = todayLectures(c.id).length;
    var allN = checkedNums(c.id).length;
    var wrongN = D.questions.filter(function (q) { return S.wrong[q.i] && (S.mix || q.s === S.subj); }).length;
    $('#reviewSub').textContent = (S.mix ? '전체 과목' : s.name) + ' · ' + (isGP(c) ? '체크한 G-POINT에서만' : '들은 강의에서만') + ' 문제가 나옵니다.';
    var mt = $('#mToday b'); if (mt) mt.textContent = isGP(c) ? '오늘 체크한 G-POINT' : '오늘 들은 강의';
    $('#mTodayTxt').textContent = tN ? (isGP(c) ? tN + uw(c) : '오늘 체크한 ' + tN + uw(c)) : (isGP(c) ? 'G-POINT 없음 (최근 것으로)' : '오늘 체크한 강의 없음 (최근 것으로)');
    $('#mAllTxt').textContent = '지금까지 체크한 ' + allN + uw(c) + ' 누적';
    var dueN = D.questions.filter(function (q) { return S.wrong[q.i] && (S.mix || q.s === S.subj) && wrongDue(S.wrong[q.i]); }).length;
    $('#mWrongTxt').textContent = wrongN ? rvText(true) : '오답 없음';
    /* 📄 v7.3: 자료실(프린트)에서 틀리거나 🔖 담은 문제 — 쌍둥이가 있는 건 위 🩹에도 들어가고, 여기서는 프린트 모양 그대로 다시 푼다 */
    var lw = $('#mLibWrong'), lwN = libWrongTotal();
    if (lw) {
      lw.classList.toggle('hidden', !lwN);
      var lwt = $('#mLibWrongTxt');
      if (lwt) lwt.textContent = lwN + '문제 · 자료실에서 틀리거나 🔖 담은 것 · 프린트 그대로';
    }
    $$('#lenChips .chip').forEach(function (b) {
      b.classList.toggle('on', Number(b.getAttribute('data-len')) === S.qlen);
    });
    $('#mixAll').checked = !!S.mix;
    var ox = $('#mOxTxt');
    if (ox) {
      var oxCnt = oxItems(S.subj === 'gtelp' ? null : S.subj, true).length;
      ox.textContent = oxCnt ? ('체크한 진도 내 ' + oxCnt + '문장 · 제한 없음') : '기출 선지 한 문장씩 O/X';
    }
    var mb = $('#mMiniTxt');
    if (mb) mb.textContent = S.miniRuns ? '지금까지 ' + S.miniRuns + '회 · 타이머 · OMR' : '타이머 · OMR · 제출 후 일괄 채점';
    var rgT = $('#mRangeTxt');
    if (rgT) {
      var rgN = rangePool(null).length;
      rgT.textContent = rgN ? ('단원 범위 ' + rgN + '문항 중 · 40문항 40분 · 미풀이 50% + 오래된 50%') : '진도 체크한 강의의 단원에서만 · 40문항 40분';
    }
    var eb = $('#mExamTxt');
    if (eb) { var exs = examSets(); eb.textContent = exs.length ? exs.map(exLabel).join(' · ') : '기출 데이터 확인 중'; }
    var isGp = S.subj === 'gtelp';
    var oxBtn = $('#mOx'); if (oxBtn) oxBtn.classList.toggle('hidden', isGp);
    var wHead = $('#weakTop') && $('#weakTop').previousElementSibling;
    if (wHead && wHead.classList && wHead.classList.contains('sec-title')) wHead.classList.toggle('hidden', isGp);
    if ($('#weakTop')) $('#weakTop').classList.toggle('hidden', isGp);
    renderWeakTop();
    var rvp = $('#rvPrints');
    if (rvp) {
      var ph = printRowsHtml('crim') + printRowsHtml('park');
      rvp.innerHTML = ph;
      bindParkRows(rvp);
    }
  }

  /* ---------- stats ---------- */
  /* v7.3.99: 푼 문항이 적은 단원은 0%·100%로 단정하지 않고 ‘표본 부족 (N문항)’으로 표시한다 */
  var WEAK_MIN_N = 10;
  function weakUnits() {
    var arr = [];
    Object.keys(S.unit).forEach(function (k) {
      var v = S.unit[k];
      if (!v || v.a < 1) return;
      var parts = k.split(':'), cid = parts[0], ui = Number(parts[1]);
      var c = COURSE[cid];
      if (!c || !c.units[ui]) return;
      arr.push({ k: k, cid: cid, ui: ui, acc: v.ok / v.a, a: v.a, low: v.a < WEAK_MIN_N, name: SUBJ[c.sub].name + ' · ' + c.units[ui].n });
    });
    /* 모수가 충분한 단원을 먼저(오답률 높은 순), 표본 부족 단원은 뒤에 */
    arr.sort(function (x, y) { return (x.low ? 1 : 0) - (y.low ? 1 : 0) || x.acc - y.acc; });
    return arr.slice(0, 3);
  }

  /* ============================================================
     🎯 약점 단원 집중 공략 — 오답 이력으로 TOP 3를 자동 집계
     · 오답이 없으면 지금 과목에서 기출이 많은 단원을 골라 바로 시작할 수 있게
     ============================================================ */
  function weakTopList(limit) {
    var by = {};
    D.questions.forEach(function (q) {
      var w = S.wrong[q.i];
      if (!w || q.gp) return;
      var tk = qTopic(q), k = tk.cid + ':' + tk.ui;
      var e = by[k] || (by[k] = { cid: tk.cid, ui: tk.ui, wrong: 0, cnt: 0 });
      e.wrong += (w.c || 1);
    });
    var out = [];
    Object.keys(by).forEach(function (k) {
      var e = by[k], c = COURSE[e.cid];
      if (!c || !c.units[e.ui]) return;
      var pool = poolForUnit(e.cid, e.ui);
      if (!pool.length) return;
      var fresh = pool.filter(function (q) { return !S.qok[q.i] && !S.wrong[q.i]; }).length;
      out.push({
        cid: e.cid, ui: e.ui, wrong: e.wrong, total: pool.length, fresh: fresh,
        name: (SUBJ[c.sub] ? SUBJ[c.sub].name + ' · ' : '') + c.units[e.ui].n
      });
    });
    out.sort(function (a, b) { return b.wrong - a.wrong || b.fresh - a.fresh; });
    return out.slice(0, limit || 3);
  }
  function unitSuggest(limit) {
    var c = curCourse(), s = SUBJ[S.subj];
    if (!c || isGP(c)) return [];
    var arr = [];
    (c.units || []).forEach(function (u, i) {
      var pool = poolForUnit(c.id, i);
      if (!pool.length) return;
      arr.push({ cid: c.id, ui: i, wrong: 0, total: pool.length, fresh: pool.length, name: s.name + ' · ' + u.n });
    });
    arr.sort(function (a, b) { return b.total - a.total; });
    return arr.slice(0, limit || 3);
  }
  function renderWeakTop() {
    var el = $('#weakTop');
    if (!el) return;
    var list = weakTopList(3), suggest = false;
    if (!list.length) { list = unitSuggest(3); suggest = true; }
    var hint = $('#weakHint');
    if (hint) hint.textContent = suggest ? '오답이 쌓이면 그 단원이 1순위로 올라와요' : '틀린 문제가 많은 단원부터';
    if (!list.length) {
      el.innerHTML = '<div class="empty">문제를 몇 개 풀면 약한 단원이 여기 자동으로 올라와요.</div>';
      return;
    }
    var h = '';
    list.forEach(function (w, i) {
      h += '<button class="weak-card" data-cid="' + w.cid + '" data-u="' + w.ui + '">' +
        '<span class="wc-rank' + (i === 0 ? ' hot' : '') + '">' + (i + 1) + '</span>' +
        '<span class="wc-body"><b>' + esc(w.name) + '</b>' +
        '<i>' + (w.wrong ? '틀린 ' + w.wrong + '문제 · ' : '') + '기출 ' + w.total + '문제' +
        (w.fresh ? ' · 안 푼 ' + w.fresh : '') + '</i></span>' +
        '<span class="wc-go">집중 풀이 ›</span></button>';
    });
    if (suggest) h += '<p class="lib-sub" style="margin:8px 0 0">아직 오답 기록이 없어서 ' + esc(SUBJ[S.subj].name) + ' 기출이 많은 단원을 골랐어요. 한 단원만 풀어도 기록이 쌓여요.</p>';
    el.innerHTML = h;
    $$('#weakTop .weak-card').forEach(function (b) {
      b.onclick = function () {
        sfx('tap');
        startSession('weakUnit', { cid: b.getAttribute('data-cid'), u: Number(b.getAttribute('data-u')) });
      };
    });
  }
  /* 🧠 기억 창고 (v5) — 배운 범위 문제를 기억 상태로 나눈다 (점수·포인트가 아니라 실제로 쌓인 기억량)
     🌳 뿌리내림: 두 번 이상 맞혔고 오답노트에 없음 · 🌿 자라는 중: 한 번 맞힘 · 🌱 흔들림: 오답노트에 있거나 풀었지만 아직 못 맞힘
     · 지난번(보통 어제)보다 🌳이 몇 개 늘었는지(S.memLog: 날짜 → 🌳 수, 60일)로 쌓이는 걸 보여 준다
       S.memLog 는 renderStats 가 돌 때마다(앱 열 때·세션 끝날 때 포함) 그날 값으로 갱신된다
     · 🌿 중 오늘 안 푼 것(하루 이상 간격)을 모아 '키우기'로 바로 풀 수 있다 */
  /* v7.3.3 (피클 검수 12/11): 🌳 = 합격 준비도와 같은 기준 — 간격을 두고(복습일에) 다시 맞혀 S.qd 단계 2 이상
     · 예전엔 총 정답 수(S.qok ≥ 2)만 봐서 같은 날 두 번 맞혀도(세션 끝 재도전 등) 🌳이 됐다
       → 화면 설명('다른 날 한 번 더')·합격 준비도(간격 두고 2번+)와 어긋났다
     · 간격 없이 몰아서 맞힌 횟수는 장기 보존을 예측하지 못한다 (Cepeda 외 2006·2008) */
  function memTier(q) {
    var w = S.wrong[q.i], ok = S.qok[q.i] || 0, r = S.qd && S.qd[q.i], st = r ? (Number(r[4]) || 0) : 0;
    if (w) return 1;
    if (st >= MEM_ST) return 3;   /* v7.3.97: 21일 이상 간격을 두고 맞힘 */
    if (ok >= 1 || st >= 1 || (r && r[2])) return 2;
    return r ? 1 : 0;
  }
  function memSubs() { return D.subjects.filter(function (s) { return s.id !== 'gtelp'; }); }
  function growIds() {
    var t = todayStr(), qd = S.qd || {};
    /* v7.3.3: 복습일(qd[3])이 안 된 🌿은 지금 맞혀도 🌳이 안 되므로(qdMark가 단계를 그대로 둔다) 복습일이 된 것만 */
    return allScopePool().filter(function (q) { return q.s !== 'gtelp' && memTier(q) === 2 && (!qd[q.i] || (qd[q.i][0] < t && (!qd[q.i][3] || qd[q.i][3] <= t))); })
      .sort(function (a, b) { var x = (qd[a.i] || [''])[0], y = (qd[b.i] || [''])[0]; return x < y ? -1 : x > y ? 1 : 0; })
      .map(function (q) { return q.i; });
  }
  function renderMem() {
    var el = $('#stMem');
    if (!el) return;
    var tot = [0, 0, 0, 0], rows = '';
    memSubs().forEach(function (s) {
      var p = scopeQPool(s.id), r = [0, 0, 0, 0];
      p.forEach(function (q) { r[memTier(q)]++; });
      for (var k = 0; k < 4; k++) tot[k] += r[k];
      if (!p.length) return;
      rows += '<div class="mem-row"><span class="mr-n">' + s.emoji + ' ' + esc(s.name) + '</span>' +
        '<span class="mr-bar">' + [3, 2, 1].map(function (k) { return r[k] ? '<i class="t' + k + '" style="width:' + (r[k] / p.length * 100).toFixed(1) + '%"></i>' : ''; }).join('') + '</span>' +
        '<b class="mr-v">🌳 ' + r[3] + '<small>/' + p.length + '</small></b></div>';
    });
    var t = todayStr();
    if (!S.memLog || typeof S.memLog !== 'object') S.memLog = {};
    /* v7.3.3: 🌳 기준이 '간격 두고 2번'으로 바뀌어 예전 기록과 비교하면 숫자가 크게 줄어 보인다 → 한 번만 비교 기록을 새로 시작 */
    if (S.memRule !== 3) { S.memLog = {}; S.memRule = 3; }   /* v7.3.97: 🌳 기준 상향(21일 간격)으로 비교 기록 새로 시작 */
    /* 비교 기준 = 오늘 전에 앱을 쓴 마지막 날의 🌳 수 (앱을 열거나 세션을 끝낼 때마다 그날 값이 갱신된다)
       그날이 어제가 아니면 '어제보다' 대신 날짜를 쓴다 (며칠 쉬었다 오면 '12/3보다 +N') */
    var prev = null, prevDay = '', days = Object.keys(S.memLog).sort();
    for (var i = days.length - 1; i >= 0; i--) if (days[i] < t) { prev = S.memLog[days[i]]; prevDay = days[i]; break; }
    var since = prevDay === addDays(t, -1) ? '어제' : (Number(prevDay.slice(5, 7)) + '/' + Number(prevDay.slice(8, 10)));
    if (S.memLog[t] !== tot[3]) {
      S.memLog[t] = tot[3];
      days = Object.keys(S.memLog).sort();
      while (days.length > 60) delete S.memLog[days.shift()];
      try { localStorage.setItem(SKEY, JSON.stringify(S)); } catch (e) {}
    }
    var delta = prev == null ? null : tot[3] - prev;
    var grow = growIds();
    var all = tot[0] + tot[1] + tot[2] + tot[3];
    if (!all) { el.innerHTML = '<div class="empty">강의를 체크하고 문제를 풀면 기억이 여기 쌓여요.</div>'; return; }
    el.innerHTML = '<div class="mem-top"><div class="mem-big"><b>🌳 ' + tot[3] + '</b><span>뿌리내린 기억</span></div>' +
      '<div class="mem-delta">' + (delta == null ? '내일부터 하루 변화가 보여요'
        : delta > 0 ? since + '보다 <b>+' + delta + '</b>'
        : delta < 0 ? since + '보다 ' + delta + ' · 틀린 문제는 🌱로 돌아가요'
        : (since === '어제' ? '어제와 같아요' : since + ' 이후 그대로예요') + ' · 🌿를 키워 보세요') + '</div></div>' +
      '<div class="mem-legend"><span><i class="t3"></i>🌳 ' + tot[3] + '</span><span><i class="t2"></i>🌿 ' + tot[2] + '</span>' +
      '<span><i class="t1"></i>🌱 ' + tot[1] + '</span><span><i class="t0"></i>안 만남 ' + tot[0] + '</span></div>' +
      rows +
      '<p class="mem-note">🌿 맞힌 문제를 <b>복습일</b>에 다시 맞혀 21일 이상 간격까지 가면 🌳 — 같은 날·복습일 전에 또 맞힌 건 세지 않아요. 🌱 틀린 문제는 1·3·7·21·45·90일 복습으로 다시 키워요.</p>' +
      (grow.length ? '<button class="btn primary wide" id="stGrow">🌿 → 🌳 키우기 ' + Math.min(grow.length, 15) + '문제</button>' : '');
    var gb = $('#stGrow');
    if (gb) gb.onclick = function () { sfx('tap'); startSession('ids', { ids: grow.slice(0, 15), title: '🌿 → 🌳 기억 키우기', n: 15 }); };
  }
  function renderStats() {
    renderMem();
    $('#stStreak').textContent = S.streak.n || 0;
    $('#stXp').textContent = S.xp || 0;
    $('#stAcc').textContent = S.ans ? Math.round((S.ok / S.ans) * 100) + '%' : '-';
    $('#stAns').textContent = S.ans || 0;
    $('#stToday').textContent = todayLectureCount();
    var el = $('#stProg'); el.innerHTML = '';
    D.subjects.forEach(function (s) {
      s.courses.forEach(function (c) {
        var d = checkedNums(c.id).length;
        if (!d && s.courses.length > 1 && S.course[s.id] !== c.id) return;
        var w = document.createElement('div');
        w.className = 'prog-item';
        w.innerHTML = '<div class="pi-top"><span>' + s.emoji + ' ' + s.name + ' · ' + esc(c.name) + '</span><i>' + d + '/' + c.total + uw(c) + '</i></div>' +
          '<div class="bar"><i style="width:' + Math.min(100, d / c.total * 100) + '%;background:' + s.color + '"></i></div>' +
          (c.last ? '<div class="pi-sub">최근 업로드 ' + c.last + (c.open ? ' · 개강 ' + c.open : '') + '</div>' : '');
        el.appendChild(w);
      });
    });
    if (!el.children.length) el.innerHTML = '<div class="empty">아직 체크한 강의가 없어요.</div>';
    /* 🎯 일주일前 본 문항을 오늘 다시 맞혔는가 — 암기 효과를 직접 보여 주는 유일한 수치 (2026-12-10) */
    var re = $('#stRet7');
    if (re) {
      var r7 = ret7Stats(30);
      var tPct = r7.today && r7.today[0] ? Math.round(r7.today[1] / r7.today[0] * 100) : -1;
      var aPct = r7.n ? Math.round(r7.ok / r7.n * 100) : -1;
      re.innerHTML = '<div class="ret-h">🎯 6~10일 지난 문항 재시험 정답률' +
        '<i>6~10일 전에 본 문항을 오늘 다시 풀었을 때 맞힌 비율이에요 — 오늘 푼 문항 수가 적으면 비율이 크게 흔들려요</i></div>' +
        '<div class="ret-rows">' +
        '<div class="ret-row"><span>오늘</span><b>' + (tPct >= 0 ? tPct + '%' : '–') + '</b><i>' + (r7.today ? r7.today[1] + '/' + r7.today[0] + '문항' : '아직 없음') + '</i></div>' +
        '<div class="ret-row"><span>최근 30일</span><b>' + (aPct >= 0 ? aPct + '%' : '–') + '</b><i>' + (r7.n ? r7.ok + '/' + r7.n + '문항' : '쓰는 중') + '</i></div>' +
        '</div>';
    }
    /* 🏷 오답 원인(why) 유형별 건수 — 오답노트·복습 순서 요약 (2026-12-25) */
    var wsy = $('#stWhy');
    if (wsy) {
      var wc = { unknown: 0, confused: 0, slip: 0, none: 0 }, wtot = 0;
      Object.keys(S.wrong || {}).forEach(function (kk) {
        var ww = S.wrong[kk]; if (!ww) return; wtot++;
        var k2 = (ww.why && wc[ww.why] != null) ? ww.why : 'none'; wc[k2]++;
      });
      var wh = '';
      if (wtot) {
        wh = WHY_OPTS.map(function (o) {
          return '<span class="wy-chip ' + o.k + '"><b>' + esc(o.l) + '</b>' + wc[o.k] + '건</span>';
        }).join('') + (wc.none ? '<span class="wy-chip none"><b>태그 없음</b>' + wc.none + '건</span>' : '');
      } else wh = '<span class="wy-empty">아직 오답이 없어요</span>';
      wsy.innerHTML = '<div class="ret-h">🏷 오답 원인 · 오답노트 ' + wtot + '개<i>몰라서 → 먼저, 헷갈려서 → 다음, 실수 → 뒤로 복습 순서에 반영돼요 · 해설 아래 ‘왜 틀렸나요?’에서 고쳐요</i></div>' +
        '<div class="wy-chips">' + wh + '</div>';
    }
    /* 🎯 확신 vs 보통 정답률 — 메타인지 보정 2줄 (2026-12-25) */
    var cal = $('#stCal');
    if (cal) {
      var cs = calStats(), g = cs.gap;
      var gTxt = g == null ? '확신·보통 두 종류를 각각 1문제 이상 풀면 차이가 보여요'
        : (g >= 15 ? '확신한 문제를 더 잘 맞혀요 — 확신 감각이 잘 맞아요'
        : (g < 0 ? '확신했는데 오히려 더 틀렸어요 — 확신을 조금 아껴 쓰고 근거를 한 번 더 확인해요'
        : '확신과 보통 정답률 차이가 작아요 — 확신 판단을 조금 더 신중히'));
      cal.innerHTML = '<div class="ret-h">🎯 확신 vs 보통 정답률<i>답하기 전 🎯 확신을 켜고 푼 문제와 그냥 푼 문제의 정답률 — 차이가 크면 자기 판단을 잘 아는 것(보정 좋음), 작거나 반대면 보정이 어긋난 것</i></div>' +
        '<div class="ret-rows">' +
        '<div class="ret-row"><span>🎯 확신</span><b>' + (cs.sPct >= 0 ? cs.sPct + '%' : '–') + '</b><i>' + (cs.sN ? cs.sO + '/' + cs.sN + '문항' : '아직 없음') + '</i></div>' +
        '<div class="ret-row"><span>보통</span><b>' + (cs.nPct >= 0 ? cs.nPct + '%' : '–') + '</b><i>' + (cs.nN ? cs.nO + '/' + cs.nN + '문항' : '아직 없음') + '</i></div>' +
        '</div><p class="cal-note">' + esc(gTxt) + (g != null ? ' · 차이 ' + (g > 0 ? '+' : '') + g + '%p' : '') + '</p>';
    }
    // 약점 단원
    var wk = $('#stWeak'); wk.innerHTML = '';
    var ws = weakUnits();
    if (!ws.length) wk.innerHTML = '<div class="empty">문제를 풀면 약한 단원이 여기 표시돼요 (10문항 미만은 표본 부족으로 표시).</div>';
    ws.forEach(function (w) {
      var d = document.createElement('div');
      d.className = 'weak-item' + (w.low ? ' low' : '');
      if (w.low) {
        d.innerHTML = '<span class="wk-name">' + esc(w.name) + '</span><b class="wk-low">표본 부족</b><i class="wk-n">(' + w.a + '문항)</i>';
      } else {
        d.innerHTML = '<span class="wk-name">' + esc(w.name) + '</span><span class="wk-bar"><i style="width:' + Math.round(w.acc * 100) + '%"></i></span><b>' + Math.round(w.acc * 100) + '%</b><i class="wk-n">' + w.a + '문제</i>';
      }
      wk.appendChild(d);
    });
    // 오답노트
    var wl = $('#stWrong'); wl.innerHTML = '';
    /* 프린트(자료실)에서 틀린 문제는 문항 은행 밖에 있어 따로 모아 보여 준다 */
    var libW = Object.keys(S.wrong || {}).filter(function (k) { return k.indexOf('lib:') === 0 && LIBITEM[k]; });
    if (libW.length) {
      var lh = document.createElement('div');
      lh.className = 'wi-libhead';
      lh.innerHTML = '<b>📄 프린트 오답 ' + libW.length + '문제</b>' +
        '<button class="wi-golib" type="button">모아서 풀기 ›</button>';
      wl.appendChild(lh);
      lh.querySelector('.wi-golib').onclick = function () { openLibWrong(); };
      libW.slice(0, 20).forEach(function (k) {
        var rec = LIBITEM[k], w = S.wrong[k] || {}, cN = w.c || 0;
        var tag = '<span class="wi-tag">📄 ' + esc(rec.p.t) + ' ' + esc(rec.it.n) + '번 · ' +
          (cN ? cN + '번 틀림' : '🤔 담아 둠') + '</span>';
        var qt = rec.it.k === 'q' ? (rec.it.q || [''])[0] : (rec.it.t || ['']).join(' ');
        var ansTxt = rec.it.k === 'q' ? ((rec.it.o || [])[libCorrectIdx(rec.it)] || rec.it.a || '')
          : ((rec.it.a && (rec.it.a === 'O' || rec.it.a === 'X')) ? rec.it.a
            : ((rec.it.s || []).join(' ') || 'O/X'));
        var d = document.createElement('div');
        d.className = 'wrong-item';
        d.innerHTML = '<div class="wi-head">' + tag +
          '<button class="wi-del" data-i="' + esc(k) + '" aria-label="오답노트에서 빼기">✕ 빼기</button></div>' +
          '<div class="wi-q">' + esc(String(qt).slice(0, 160)) + '</div>' +
          '<details class="wi-e"><summary>먼저 떠올려 보고 → 정답 보기</summary>정답: ' + esc(ansTxt) + '</details>';
        wl.appendChild(d);
      });
    }
    var arr = D.questions.filter(function (q) { return S.wrong[q.i]; })
      .sort(function (a, b) { return ((S.wrong[b.i] || {}).c || 1) - ((S.wrong[a.i] || {}).c || 1); });
    if (!arr.length && !libW.length) wl.innerHTML = '<div class="empty">틀린 문제는 여기 자동으로 쌓입니다. 맞힌 문제도 피드백에서 🔖 오답노트 담기를 누르면 헷갈린 문제로 담겨요.</div>';
    arr.slice(0, 40).forEach(function (q) {
      var w = S.wrong[q.i], cN = w.c || 0;
      /* 직접 담은 문제(mark)와 틀린 횟수(c)를 구분해서 보여 준다 */
      var tag = (w.mark && !cN)
        ? '<span class="wi-tag mk">' + esc(qLabel(q)) + ' · 🤔 헷갈려서 담음' + (w.guess ? ' · 🎲 찍음' : '') + '</span>'
        : (w.guess && !cN)
        ? '<span class="wi-tag mk">' + esc(qLabel(q)) + ' · 🎲 찍어서 맞힘' + srsTag(w) + '</span>'
        : '<span class="wi-tag">' + esc(qLabel(q)) + ' · ' + (cN || 1) + '번 틀림' + (w.conf ? ' · 😮 확신 오답' : '') + (w.mark ? ' · 🤔 헷갈림' : '') + srsTag(w) + (w.why ? ' · 🏷 ' + whyLabel(w.why) : '') + '</span>';
      var d = document.createElement('div');
      d.className = 'wrong-item';
      d.innerHTML = '<div class="wi-head">' + tag +
        '<button class="wi-del" data-i="' + esc(String(q.i)) + '" aria-label="오답노트에서 빼기">✕ 빼기</button></div>' +
        '<div class="wi-q">' + stemFlat(q.q) + '</div>' +
        '<details class="wi-e"><summary>먼저 떠올려 보고 → 정답 보기</summary>정답: ' + esc(q.o[q.a]) + '<br>' + esc(expShort(q)) + '</details>';
      wl.appendChild(d);
    });
    $$('#stWrong .wi-del').forEach(function (b) {
      b.onclick = function (ev) {
        if (ev) { ev.preventDefault(); ev.stopPropagation(); }
        var id = b.getAttribute('data-i');
        if (!id || !S.wrong[id]) return;
        delete S.wrong[id];
        save(); renderStats(); renderReview(); renderDash();
        sfx('tap'); toast('오답노트에서 뺐어요');
      };
    });
    var nW = D.questions.filter(function (q) { return S.wrong[q.i]; }).length;
    $('#stWrongGo').classList.toggle('hidden', !nW);
    $('#stWrongGo').textContent = '🩹 오답 ' + nW + '문제 바로 복습';
    syncBookBadges();
  }

  /* ---------- quiz ---------- */
  var QS = null;
  function startSession(mode, opt) {
    opt = opt || {};
    var pool = [], title = '';
    if (mode === 'lecture') {
      pool = poolForLecture(opt.cid, opt.n);
      title = COURSE[opt.cid].name + ' ' + opt.n + (isGP(COURSE[opt.cid]) ? ' 포인트' : '강');
    } else if (mode === 'ids') {
      pool = D.questions.filter(function (q) { return opt.ids.indexOf(q.i) >= 0 && (opt.noScope || inScope(q)); });
      /* 회차별 기출은 넘긴 순서(시험 문항 번호 순)를 그대로 지킨다 */
      if (opt.keepOrder) {
        var ord = {};
        opt.ids.forEach(function (id, k) { if (ord[id] == null) ord[id] = k; });
        pool.sort(function (a, b) { return (ord[a.i] == null ? 9e9 : ord[a.i]) - (ord[b.i] == null ? 9e9 : ord[b.i]); });
      }
      title = opt.title || '틀린 문제 다시 풀기';
    } else if (mode === 'gp') {
      pool = opt.ids && opt.ids.length
        ? D.questions.filter(function (q) { return opt.ids.indexOf(q.i) >= 0; })
        : gpQuestions(opt.n);
      if (opt.ids && opt.ids.length) {   /* 넘긴 순서(직전 문제 뒤로) 그대로 */
        var byId = {};
        pool.forEach(function (q) { byId[q.i] = q; });
        pool = opt.ids.map(function (i) { return byId[i]; }).filter(Boolean);
      }
      title = opt.title || '지텔프 문법 · G-POINT 기출';
    } else if (mode === 'wrong') {
      /* 🔁 하루 복습은 '오래된 순 20개'까지만 — 남은 건 내일로 (쌓여서 포기하는 일 방지) */
      pool = opt.cross ? D.questions.filter(function (q) { return !!S.wrong[q.i]; }) : poolWrong();
      title = '오답 집중 복습';
    } else if (mode === 'speed') {
      pool = S.mix ? allScopePool() : scopeQPool(S.subj);
      title = '⏱ 1분 스피드';
    } else if (mode === 'weakUnit') {
      pool = poolForUnit(opt.cid, opt.u);
      title = '🎯 약점 집중 · ' + unitName(opt.cid, opt.u);
    } else if (mode === 'pre') {
      /* 🔮 강의 전 미리 3문제 (예습 질문 효과) — 그 강의 문제 중 아직 한 번도 안 본 것에서만, 기록은 남기지 않는다 */
      pool = poolForLecture(opt.cid, opt.n).filter(function (q) { return !S.qok[q.i] && !S.wrong[q.i] && !(S.qd && S.qd[q.i]) && (q.o || []).length >= 2; });
      title = '🔮 ' + opt.n + '강 미리 풀기';
    } else if (mode === 'all' && S.qlen >= ENDLESS) {
      /* [끝까지]도 체크한 진도 범위는 그대로 — 개수 상한(99)만 없앤다 */
      pool = endlessPool();
      title = '누적 복습 · 끝까지 · 오래된 것부터';
    } else {
      pool = S.mix ? D.subjects.reduce(function (a, s) { return a.concat(poolForSubject(s.id, mode)); }, []) : poolForSubject(S.subj, mode);
      title = mode === 'today' ? '오늘 들은 강의' : '누적 복습 · 오래된 것부터';
    }
    /* 체크한 진도가 0인 과목은 미수강 단원을 섞지 않고 '1강 입문' 범위만 */
    if (!pool.length && (mode === 'all' || mode === 'speed' || mode === 'today')) {
      pool = beginnerPool(S.mix ? null : S.subj);
      if (pool.length) title = title + ' · 1강 입문';
    }
    if (!pool.length) {
      if (mode === 'wrong') {
        var outW = poolWrongOutN();
        toast(outW ? '오늘 낼 진도 안 오답은 없고, 진도 밖 오답 ' + outW + '건은 오답노트에 있어요' : '아직 오답이 없어요. 먼저 문제를 풀어 주세요.');
      }
      else if (mode === 'lecture') toast('이 강의 문제가 아직 없어요. 다른 강의를 체크해 보세요.');
      else if (mode === 'ids') toast('다시 풀 문제가 없어요.');
      else if (mode === 'gp') toast('이 포인트 기출이 아직 없어요.');
      else if (mode === 'weakUnit') toast('이 단원에 연결된 기출이 아직 없어요.');
      else if (mode === 'pre') toast('이 강의에서 미리 풀 새 문제가 없어요.');
      else toast('아직 체크한 진도가 없어요. 스테이지에서 1강부터 체크해 주세요.');
      return;
    }
    /* G-POINT를 누르면 그 포인트 기출을 한 문제씩이 아니라 전부 이어서 푼다 */
    var n = mode === 'lecture' ? Math.min(pool.length, 6) : mode === 'gp' ? pool.length : Math.min(pool.length, S.qlen);
    if (mode === 'ids') n = Math.min(pool.length, opt.n || 20);
    if (mode === 'speed') n = Math.min(pool.length, 60);
    if (mode === 'weakUnit') n = Math.min(pool.length, 20);
    if (mode === 'pre') n = Math.min(pool.length, 3);
    if (mode === 'wrong') n = Math.min(pool.length, opt.cap || Math.min(WRONG_CAP, S.qlen));   /* 2026-12-25: 한 세션은 S.qlen(기본 10)문항, 하루 묶음은 RV_CAP(20) — 끝나면 남은 묶음은 '지금 이어서' 버튼으로 */
    var pick;
    if (mode === 'gp') pick = pool.slice();
    else if (opt.keepOrder) pick = pool.slice(0, n);   /* 회차별 기출은 실제 시험 번호 순서 그대로 */
    else if (mode === 'weakUnit') {
      /* 틀린 문제 → 아직 안 푸문 같은 단원 문제 순서로 묶는다 */
      var ws = pool.filter(function (q) { return !!S.wrong[q.i]; })
        .sort(function (a, b) { return ((S.wrong[b.i] || {}).c || 1) - ((S.wrong[a.i] || {}).c || 1); });
      var rest = qs(pool.filter(function (q) { return !S.wrong[q.i]; }), n - ws.length);
      pick = ws.concat(rest).slice(0, n);
    } else if (mode === 'wrong') {
      var rs = rvStatus();
      if (rs.left.length) pick = rs.left.slice(0, n);
      else if (rs.over.length) { pick = rs.over.slice(0, n); toast('오늘 복습 묶음은 끝! 밀린 오답을 이어서 낼게요'); }
      else pick = shuffle(pool.filter(function (q) { return !wrongDue(S.wrong[q.i]); })).slice(0, n);
      if (!pick.length) pick = shuffle(pool).slice(0, n);
      var restN = Math.max(0, rs.left.length - pick.length);
      var outWN = poolWrongOutN();
      title = '🩹 오늘 오답 ' + pick.length + '개' + (restN ? ' · 오늘 남은 ' + restN + '개 더' : '') + (outWN ? ' · 진도 밖 ' + outWN + '건' : '');
    } else if (mode === 'all' || mode === 'today') pick = spacedPick(pool, n);   /* 🗓️ 안 푼 것·오래된 것 먼저 */
    else pick = qs(pool, n);
    var items = pick.map(function (q) {
      /* 회차별 기출은 보기 순서도 시험지 그대로 둔다 */
      var order = opt.keepOrder ? q.o.map(function (_, i) { return i; }) : optOrder(q);
      return { q: q, order: order };
    });
    QS = { items: items, i: 0, ok: 0, combo: 0, maxCombo: 0, xp: 0, mode: mode, title: title, locked: false, sel: -1, opt: opt, wrongIds: [] };
    QS.pre = mode === 'pre'; QS.rOk = 0; QS.rTot = 0; QS.grew = 0;
    // 👾 보스 문제: 이번 세션에 없는, 배운 범위의 어려운 문항
    QS.bossPool = [];   /* 🎮 12/07 보스 문제 끔 — 고른 순서(오래된 것부터·복습일 순)를 흐트러뜨리지 않게 */
    QS.bossDone = false;
    QS.pendingBoss = null;
    // 🩹 오답 복수전은 P 2배, ⏱ 스피드는 60초 제한
    QS.xpMult = mode === 'wrong' ? 2 : 1;
    if (mode === 'speed') { QS.speed = true; QS.end = Date.now() + 60000; }
    document.body.style.overflow = 'hidden';
    document.body.classList.remove('fever');
    $('#quiz').classList.remove('hidden');
    if (!QS.speed) swipeTip('-quiz');
    $('#qCombo').innerHTML = '🔥 0';
    setCombo(0, 0);
    $('#qTitle').innerHTML = esc(title);
    if (QS.speed) {
      $('#qTitle').innerHTML = esc(title) + '<span class="revenge-chip">60초</span>';
      speedStart();
    }
    renderQ();
  }

  /* ---------- ⏱ 1분 스피드 타임어택 ---------- */
  var speedTimer = null;
  function speedStart() {
    document.body.classList.add('speed');
    var el = $('#qTimer');
    if (el) el.textContent = '⏱ 60';
    clearInterval(speedTimer);
    speedTimer = setInterval(function () {
      if (!QS || !QS.speed) { speedStop(); return; }
      var left = Math.max(0, Math.ceil((QS.end - Date.now()) / 1000));
      var tel = $('#qTimer');
      if (tel) tel.textContent = '⏱ ' + left;
      var bar = $('#qBar');
      if (bar) bar.style.width = Math.min(100, (60 - left) / 60 * 100) + '%';
      if (left <= 0) { speedStop(); if (QS) finish(); }
    }, 200);
  }
  function speedStop() {
    clearInterval(speedTimer); speedTimer = null;
    document.body.classList.remove('speed', 'fever');
  }

  /* ============================================================
     ⭕ 5분 1줄 OX 회독
     · 기존 4지선다 기출의 선지를 '한 문장 O/X'로 옮긴다
     · 교재 단원별 OX처럼 처음부터 O/X 두 선지인 문항은 지문이 짧아도(12자~) 그대로 출제한다
     · 정답 방향은 원문 정답키로만 정한다
       - "옳지 않은 것을" → 정답 선지는 X, 나머지 세 선지는 O
       - "옳은 것을"     → 정답 선지는 O, 나머지 세 선지는 X
     · 문장이 불완전하거나(짧음) ①~④·"모두 고른 것" 같은 복합 선지는 뺀다
     ============================================================ */
  var OX = null;
  function oxOkText(t, lo, hi) {
    t = String(t || '').replace(/\s+/g, ' ').trim();
    if (t.length < lo || t.length > hi) return false;
    if (/[①-④]|모두\s*고른|위의\s*것|㉠|㉡/.test(t)) return false;
    if (!/(다|음|함|됨)[.)]?$/.test(t)) return false;
    return true;
  }
  /* '이름 : 뜻' 정리 (수진 님 12/05 "합의론적 관점 : 통합된 구조와 부분 간 영향을 강조 / 상호주의적 관점 : ...")
     · 해설 데이터에 '이름 : 뜻' 한 줄씩 적어 두면 이름만 굵게 해서 한 줄로 보여 준다
     · 같은 정리 줄끼리 붙여 한 카드로 묶는다 */
  var DEF_LINE = /^([가-힣A-Za-z0-9][^:：\n]{1,24})\s:\s(\S.{3,})$/;
  function defRow(name, mean) {
    return '<div class="fb-def-r"><b>' + esc(name) + '</b><i> : </i><span>' + mean + '</span></div>';
  }
  function defBlockHtml(title, rows) {
    if (!rows || !rows.length) return '';
    return '<div class="fb-def">' + (title ? '<div class="fb-def-k">' + esc(title) + '</div>' : '') + rows.join('') + '</div>';
  }
  function cmpBlockHtml(q) {
    if (!q || !q.cmp || !q.cmp.length) return '';
    var seen = {}, rows = [];
    q.cmp.forEach(function (r) {
      var k = String(r[1]).replace(/[\s·]/g, '').slice(0, 10);
      if (seen[k]) return;
      seen[k] = 1;
      if (rows.length < 4) rows.push(r);
    });
    return defBlockHtml('📌 개념 정리', rows.map(function (r) { return defRow(r[0], esc(r[1])); }));
  }
  function oxLineFor(q, idx, marked) {
    var circs = ['①', '②', '③', '④'];
    var mk = circs[idx];
    if (!mk || !q || !q.e) return '';
    /* marked: 해설 [[핵심구]] 표시가 남아 있는 원본(q.eh)에서 읽는다 — 1줄 OX 해설 형광펜용 (v7.2) */
    var lines = String(marked && q.eh ? q.eh : q.e).replace(/\r/g, '').split('\n');
    var re = new RegExp('^\\s*(?:해설\\s*[:：]\\s*)?' + mk + '\\s*(?:\\([OX]\\)\\s*)?([^\\n]+)');
    var out = '', hit = -1;
    /* v7.3.3: '②가 …'·'③은 …'처럼 번호 뒤에 조사가 바로 붙은 줄은 문항 전체 요약이다 — (O)/(X) 표시 없는 그런 줄은
       첫 바퀴에서 건너뛰고, 다른 줄이 없을 때만 쓴다 */
    var PRT = /^(?:가|는|은|이|과|와|도|의|를|을|만|번|에는|에서는|에서|에게|에|으로|로)(?:\s|[,.]|$)/;
    /* v7.3.4: '②에 따라 수집된 …'처럼 줄머리 번호가 조문의 항(②항)을 가리키는 줄은 선지 해설이 아니다 */
    var LAWREF = /^(?:에\s*따라|에\s*따른|에\s*의하여|에\s*의한|의\s*규정)/;
    for (var pass = 0; pass < 2 && hit < 0; pass++) {
      for (var i = 0; i < lines.length; i++) {
        var m = lines[i].match(re);
        if (!m) continue;
        if (LAWREF.test(m[1])) continue;
        /* v7.3.4: '③ 이 법이 …'처럼 번호 뒤에 띄어 쓴 '이'는 지시어다 — 조사로 보는 건 '③이 …'처럼 붙여 쓴 줄만 */
        var glued = !/^\s/.test(lines[i].slice(lines[i].indexOf(mk) + 1));
        if (!pass && glued && PRT.test(m[1]) && !/\([OX]\)/.test(lines[i].slice(0, 8))) continue;
        out = m[1]; hit = i; break;
      }
    }
    if (hit < 0) return '';
    /* 바로 뒤에 이어지는 '이름 : 뜻' 정리 줄만 해설에 붙인다 (수진 님 12/05)
       — 다른 문단까지 끌어오면 선지 해설이 엉뚱한 내용으로 길어지므로 정의 줄만 */
    for (var j = hit + 1; j < lines.length; j++) {
      var nx = lines[j].trim();
      if (!nx) continue;
      if (!DEF_LINE.test(nx)) break;
      out += '\n' + nx;
    }
    /* '①②③ … 맞아요'처럼 여러 번호를 묶은 줄은 앞의 번호를 걷어 낸다 */
    var res = out.replace(/^[①-④\s]+(?:\([OX]\)\s*)?/, '').trim();
    /* v7.3.4: 다른 줄이 없어 '④는 …' 요약 줄을 쓸 때는 번호를 떼면 '는 …'으로 시작한다 → 번호를 살려 둔다
       (보여 줄 때 fixHead 가 '이 보기는'·'이 문장은'으로 바꾼다) */
    var gl = hit >= 0 && !/^\s/.test(lines[hit].slice(lines[hit].indexOf(mk) + 1));
    return (gl && PRT.test(res)) ? mk + res : res;
  }
  /* OX 파생용: 문제 본문에서 주어(이론·관점·학자)를 뽑는다
     · 본문에만 주어가 있고 선지에는 없으면, 선지만 보면 맞는 말도 X가 되어 헷갈린다(수진 님 12/03)
     · 그래서 확인된 이론·관점·학자 이름만 뽑아 선지 앞에 [갈등론]처럼 붙이고,
       다른 이론을 말하는 선지는 OX에서 뺀다. 애매하면 손대지 않는다. */
  var OX_CANON = ['합의론', '갈등론', '상호작용론', '낙인이론', '낙인론', '사회해체이론', '긴장이론', '아노미이론',
    '차별접촉이론', '사회학습이론', '차별적 강화이론', '중화기술이론', '통제이론', '사회유대이론', '봉쇄이론',
    '자기통제이론', '일반긴장이론', '하위문화이론', '비판범죄학', '페미니스트 범죄학', '발전이론', '생애과정이론',
    '합리적 선택이론', '일상활동이론', '환경범죄학', '고전주의', '실증주의', '목적형주의', '응보형주의',
    '특별예방주의', '일반예방주의', '사회과정이론', '사회구조이론', '구조기능론', '기능주의', '갈등이론', '비판이론',
    '심리학적 범죄이론', '생물학적 범죄이론', '사회학적 범죄이론'];
  var OX_NAMES = ['뒤르켐', '머튼', '허쉬', '코헨', '클로워드', '올린', '서덜랜드', '베커', '레머트', '브레이스웨이트',
    '하이데', '리스트', '페리', '롬브로조', '가로팔로', '베카리아', '벤담', '쇼', '맥케이', '샘슨', '윌슨', '켈링',
    '자고스키', '아그뉴', '사이크스', '맛차', '글레이저', '버제스', '레클리스', '콘하우저', '에이커스'];
  var OX_GENERIC = /^(설명|문제|내용|다음|보기|관점|주장|견해|입장|특징|평가|비교|관계|사례|예시|질문|것|경우|학자|이론)$/;
  function oxTopicClean(c) {
    if (!c) return '';
    c = String(c).replace(/^[\s「『\[\('\"“]+|[\s」』\]\)'\"”]+$/g, '');
    for (var k = 0; k < 5; k++) {
      var before = c;
      c = c.replace(/^(다음은|다음|다음의|아래|중|상)\s+/, '').replace(/^제\s?\d+\s?조\s*/, '').trim();
      if (c === before) break;
    }
    c = c.replace(/^\s*(?:및|과|와|의|그|또는)\s+/, '').replace(/^\s*[가-힣]\s+(?=[가-힣])/, '').replace(/^\s*(?:가|이|은|는|을|를|도|만|에)\s+/, '').replace(/^\s*(?:제시한|주장한|말한|설명한|본|따른)\s+/, '');
    c = c.replace(/\s+([의가이은는와과을를에])(?=\s|$)/g, '$1').replace(/\s+/g, ' ').trim();
    if (c.length > 20) {
      /* '형식적 의미의 범죄 개념과 실질적 의미의 범죄 개념'처럼 길면 마지막 낱말 묶음만 남긴다 */
      var tail = c.split(/\s(?:과|와|및)\s/).pop();
      if (tail.length >= 4 && tail.length <= 20) c = tail;
      else if (c.lastIndexOf('의') > 1) c = c.slice(0, c.lastIndexOf('의')).trim();
    }
    if (c.length < 2 || c.length > 20) return '';
    if (!/[가-힣]/.test(c)) return '';
    if (OX_GENERIC.test(c)) return '';
    return c;
  }
  /* 이론·개념 이름이 더 긴 말의 일부일 때는 긴 쪽을 쓴다
     (수진 님 12/05: '신고전주의' 문항에 '고전주의'가 붙던 오태깅 → 신고전주의) */
  function oxWiden(raw, term) {
    var at = -1, out = '';
    while ((at = raw.indexOf(term, at + 1)) >= 0) {
      var pre = at > 0 ? /([가-힣]{1,4})$/.exec(raw.slice(0, at)) : null;
      if (pre && pre[1].length > out.length - term.length) out = pre[1] + term;
      if (at + term.length >= raw.length) break;
    }
    return out || term;
  }
  function oxSubjectOf(stem) {
    var raw = String(stem || ''), i;
    var best = '';
    for (i = 0; i < OX_CANON.length; i++) {
      if (raw.indexOf(OX_CANON[i]) >= 0 && OX_CANON[i].length > best.length) best = OX_CANON[i];
    }
    if (best) return oxWiden(raw, best);
    var name = '';
    for (i = 0; i < OX_NAMES.length; i++) if (raw.indexOf(OX_NAMES[i]) >= 0) { name = OX_NAMES[i]; break; }
    /* 주제어를 뽑을 때는 괄호 속 영문·조사·수식어를 걷어 낸 문장으로 본다
       ('클로워드(Cloward)와 올린(Ohlin)의 차별적 기회이론에 관한 …' → '클로워드와 올린의 차별적 기회이론') */
    var s = raw.replace(/\([^)]*\)/g, ' ')
      .replace(/[A-Za-z][A-Za-z\.\-]*(?:와|과|의|가|이|은|는)?/g, ' ')
      .replace(/\s+/g, ' ').trim();
    var m = s.match(/([가-힣0-9·\s]{2,60}?)\s*(?:에\s*관한|에\s*대한|의\s*설명|이란|이란\s*말은)/);
    var phrase = '';
    if (m) {
      /* 앞 낱말 중간에서 잘려 '[적 의미의 범죄 …]'처럼 토막 나지 않게 첫 낱말은 버린다 (수진 님 12/04) */
      var cut = s.indexOf(m[1]);
      if (cut > 0 && !/\s/.test(s.charAt(cut - 1))) {
        var sp = m[1].indexOf(' ');
        m = sp >= 0 ? [m[0], m[1].slice(sp + 1)] : null;
      }
      if (m) phrase = oxTopicClean(m[1]);
    }
    if (phrase && (!name || phrase.indexOf(name) < 0)) return phrase;
    if (name) return name;
    return phrase;
  }
  function oxHasOtherTheory(stmt, subj) {
    var t = String(stmt || ''), i;
    for (i = 0; i < OX_CANON.length; i++) {
      var c = OX_CANON[i];
      if (c !== subj && t.indexOf(c) >= 0 && t.indexOf(subj) < 0) return true;
    }
    for (i = 0; i < OX_NAMES.length; i++) {
      if (OX_NAMES[i] !== subj && t.indexOf(OX_NAMES[i]) >= 0) return true;
    }
    return false;
  }
  /* 문장 앞의 대명사('이들은'·'그는'·'이 이론은')는 주어를 붙일 때 걷어 낸다 */
  function oxStripPron(stmt) {
    return String(stmt).replace(/^(그들?은|그녀는|이들은|이들이|이들에\s*따르면|이들의|이는|이를|이것은|이 이론은|이 이론|위 이론은|이 관점은|이 견해는|해당 이론은)\s*/, '');
  }
  /* 1줄 OX 문장 — 앞에 붙은 [벤담] 주어는 밝은 색으로 (수진 님 12/05) */
  function oxStmtHtml(st) {
    return esc(st).replace(/^\[([^\]]{1,24})\]/, '<b class="ox-subj">[$1]</b>');
  }
  /* QA용: ?oxone=문항ID 로 들어오면 그 문항의 1줄 OX만 띄운다 (qa.html 미리보기용, 화면·동작에는 영향 없음) */
  var OX_ONE = (function () {
    var m = /[?&]oxone=([A-Za-z0-9\-_]+)/.exec(location.search);
    return m ? m[1] : '';
  })();
  /* ⚡ 1분 깨우기·1줄 OX 회독 — 체크한 진도가 있는 과목만 섞는다 (2026-12-10 · IMG_4636)
     · 경찰학 강의를 한 개도 체크하지 않았는데 경찰학 기출(2024년 2차 등)이 섞여 나오던 문제
     · 수강 체크한 과목이 1개라도 있으면 그 과목들만, 3과목 모두 0일 때만 각 과목 첫 단원(입문)으로 대신한다 */
  var OX_SIDS = ['crim', 'pol', 'cri'];
  function oxScopePools() {
    var have = OX_SIDS.filter(function (k) { return scopeQPool(k).length > 0; });
    if (!have.length) have = OX_SIDS.slice();
    var out = [];
    have.forEach(function (k) { out = out.concat(subjectPool(k).pool); });
    return out;
  }
  function oxItems(sid, poolOnly, poolList) {
    var out = [];
    var srcList;
    if (poolList) {
      srcList = poolList;
    } else if (poolOnly && sid) {
      srcList = subjectPool(sid).pool;
    } else if (poolOnly && !sid) {
      srcList = oxScopePools();
    } else {
      srcList = D.questions;
    }
    if (OX_ONE) {
      srcList = D.questions.filter(function (q) { return q.i === OX_ONE; });
      sid = null;
    }
    srcList.forEach(function (q) {
      if (q.s === 'gtelp' || (sid && q.s !== sid)) return;
      if ((q.o || []).length === 2) {
        var st = String(q.q || '').trim();
        /* 원래 O/X 문제는 판례 지문이 길어도(최대 300자) 그대로 낸다 — 자료실 OX 178장이 모두 1줄 OX에 들어가게 (v7.3) */
        if (!oxOkText(st, 12, 300)) return;
        out.push({ st: st, ans: Number(q.a) === 0 ? 'O' : 'X', q: q });
        return;
      }
      if ((q.o || []).length !== 4) return;
      var stem = String(q.q || '');
      /* '…설명으로 틀린 것은'과 '…설명 중 틀린 것은'은 같은 물음이다 — v7.3부터 둘 다 1줄 OX로 (수진 님 12/09 '자료실 문제도 OX 회독에')
         · '학자는 누구?'·'공통점은?' 같은 선지형은 여전히 제외 */
      if (!/설명\s*(?:으로|중)/.test(stem)) return;
      /* 12/13 v7.3.26: 출제 오류로 정답이 없는 문항(fx '-')은 1줄 OX로 내지 않는다 — 옳은 보기를 X로 외우게 된다 */
      if (q.fx === '-') return;
      var neg = /옳지\s*않은|적절하지\s*않은|틀린\s*것|아닌\s*것|옳지\s*못한/.test(stem);
      var pos = /옳은\s*것|적절한\s*것|맞는\s*것|타당한\s*것/.test(stem);
      if (neg === pos) return;
      var okAll = q.o.every(function (c) { return oxOkText(c, 25, 120); });
      if (!okAll) return;
      /* 수진 님 12/03: '갈등론적 관점에 대한 설명으로 …'처럼 주어(이론·학자)가 문제 본문에만 있고
         선지에는 없는 문항은, 선지만 떼어 O/X로 내면 맞는 말도 X가 되어 혼란스럽다.
         → 본문에서 주어를 뽑아 선지 앞에 [갈등론]처럼 붙이고, 다른 이론·학자를 말하는 선지는 아예 빼다. */
      var subj = q.oxTopic ? String(q.oxTopic) : oxSubjectOf(stem);
      q.o.forEach(function (c, i) {
        var isAns = i === Number(q.a);
        var optExp = fixHead(oxLineFor(q, i), '이 문장');
        if (!optExp) return;
        var stmt = String(c).replace(/\s+/g, ' ').trim();
        /* 선지별 주어를 손으로 지정했으면(q.oxSub · 예: {"0":"벤담"}) 그 주어를 붙인다.
           12/05 수진 님: "범죄자는 쾌락주의적 계산을 … 주장하였다" → 누가 한 말인지 알 수 없다
           · oxTopic(문항 전체 주제)보다 먼저 본다 — 선지마다 다른 인물일 수 있어서 */
        var oxs = (q.oxSub && q.oxSub[i] != null) ? String(q.oxSub[i]) : '';
        if (oxs) {
          stmt = oxStripPron(stmt).replace(/^\[[^\]]*\]\s*/, '');
          if (stmt.indexOf(oxs) !== 0) stmt = '[' + oxs + '] ' + stmt;
          out.push({ st: stmt, ans: neg ? (isAns ? 'X' : 'O') : (isAns ? 'O' : 'X'), q: q, srcAns: isAns, optExp: optExp, idx: i });
          return;
        }
        /* 손으로 지정한 주제(oxTopic)가 있으면 그대로 '[주제]'로 붙인다
           (12/05 수진 님: '두 연구 모두 …'가 뭔지 알 수 없다 → 쥬크·칼리카크 가문 연구) */
        if (q.oxTopic) {
          stmt = oxStripPron(stmt);
          if (stmt.indexOf('[') !== 0) stmt = '[' + String(q.oxTopic) + '] ' + stmt;
          /* 2026-12-25 Phase 3: oxSub 분기와 똑같이 neg(옳지 않은 것)를 반전한다 —
             부정문 oxTopic 문항이 '정답 선지 = O'로 뒤집혀 나오던 잠재 버그 (c4218-47-005 등) */
          out.push({ st: stmt, ans: neg ? (isAns ? 'X' : 'O') : (isAns ? 'O' : 'X'), q: q, srcAns: isAns, optExp: optExp, idx: i });
          return;
        }
        if (subj) {
          if (stmt.indexOf(subj) >= 0) { /* 이미 주어가 있으면 그대로 */ }
          else if (oxHasOtherTheory(stmt, subj)) { /* 선지가 다른 이론·학자를 말하면 그대로 (그 자체로 완결) */ }
          else if (/[가-힣]{2,6}\([A-Za-z]|[A-Z][a-z]{2,}/.test(stmt)) { /* 학자 이름이 있으면 그대로 */ }
          else {
            stmt = oxStripPron(stmt);
            stmt = '[' + subj + '] ' + stmt;
          }
        }
        out.push({
          st: stmt,
          ans: neg ? (isAns ? 'X' : 'O') : (isAns ? 'O' : 'X'),
          q: q, srcAns: isAns, optExp: optExp, idx: i   /* 원문 선지 번호 — 선지별 쉬운 예(oxEx)를 고를 때 쓴다 */
        });
      });
    });
    /* 12/23: 책 PART 5 체크 문항 중 기존 4지선다 파생 OX와 겹치는 문장은 부모의 oxSt[선지번호]에 무조건 암기 표시를 둔다
       (it.st = 문장이라 이름을 피해 it.must에 둔다) */
    out.forEach(function (it) {
      if (it.idx != null && it.q && it.q.oxSt && it.q.oxSt[it.idx]) it.must = it.q.oxSt[it.idx];
    });
    return out;
  }
  /* ⚡ 1분 깨우기 (v7.3 · 수진 님 12/09 "어플만 키면 졸려")
     · 켜자마자 읽기·스크롤부터 하면 머리가 '구경하는 모드'에 머문다. 짧은 시험을 끼워 넣으면
       딴생각이 줄고 다시 집중한다 — Szpunar·Khan·Schacter 2013, PNAS 110(16) (강의 중간 짧은 시험)
     · 그래서 홈 맨 위 버튼 하나로 OX 5문장만 바로 — 5개면 끝나는 작은 목표라 시작이 쉽다.
     · 체크한 진도 안에서 세 과목을 번갈아(섞어 풀기 · Kornell & Bjork 2008), 같은 문제는 한 번만. */
  var WAKE_N = 5;
  /* ⚡ 1분 깨우기 5문장 고르기 (v7.3.1 · 코코 검수 12/09 "매번 같은 단원 2문항, 오답·오늘 복습 반영 안 함")
     · 먼저 오늘 복습일이 된 오답(S.wrong, 복습일 ≤ 오늘)에서 최대 2문장 — 시험 효과는 잊을 무렵 다시 꺼낼 때 가장 크다
     · 나머지는 과목을 돌아가며 고르되, 한 번 고른 단원(과목+단원)·문항은 다시 고르지 않는다 (섞어서 풀기, interleaving)
     · 고를 게 모자랄 때만 단원 겹침을 허용한다 */
  var WAKE_DUE_MAX = 2;
  function wakeUnitKey(it) {
    var q = it.q || {};
    var u = '';
    try { u = q.gp ? 'gp' + q.gp : qUnitName(q); } catch (e) { u = ''; }
    return (q.s || '-') + '|' + (u || q.i || it.st);
  }
  function wakePick(all, n) {
    var seenQ = {}, seenU = {}, out = [];
    var take = function (it) {
      var id = (it.q && it.q.i) || it.st;
      seenQ[id] = 1; seenU[wakeUnitKey(it)] = 1; out.push(it);
    };
    var pool = shuffle(all.slice());
    /* 1) 오늘 복습일이 된 오답 — 단원이 겹치지 않게, 오래된 복습일 먼저 */
    var due = pool.filter(function (it) {
      var w = it.q && S.wrong && S.wrong[it.q.i];
      return !!w && wrongDue(w);
    }).sort(function (x, y) {
      var a = (S.wrong[x.q.i].due || S.wrong[x.q.i].d || ''), b = (S.wrong[y.q.i].due || S.wrong[y.q.i].d || '');
      return a < b ? -1 : (a > b ? 1 : 0);
    });
    for (var i = 0; i < due.length && out.length < Math.min(WAKE_DUE_MAX, n); i++) {
      var d = due[i], did = (d.q && d.q.i) || d.st;
      if (seenQ[did] || seenU[wakeUnitKey(d)]) continue;
      take(d);
    }
    /* 2) 과목을 돌아가며, 안 고른 단원에서 */
    var by = {}, order = [];
    pool.forEach(function (it) {
      var s = (it.q && it.q.s) || '-';
      if (!by[s]) { by[s] = []; order.push(s); }
      by[s].push(it);
    });
    var pass = function (allowSameUnit) {
      for (var round = 0; out.length < n && round < 60; round++) {
        var took = false;
        order.forEach(function (s) {
          if (out.length >= n) return;
          var list = by[s];
          for (var j = 0; j < list.length; j++) {
            var it = list[j], id = (it.q && it.q.i) || it.st;
            if (seenQ[id]) continue;
            if (!allowSameUnit && seenU[wakeUnitKey(it)]) continue;
            list.splice(j, 1); take(it); took = true; break;
          }
        });
        if (!took) break;
      }
    };
    pass(false);
    if (out.length < n) pass(true);
    /* 오답이 늘 맨 앞에 오지 않게 섞는다 */
    return shuffle(out);
  }
  /* 12/20 1순위: 같은 부모 문항에서 파생된 1줄 OX 선지가 한 회차 안에 겹치지 않게
     · 4지선다 문항 하나(q.i)에서 나온 OX 문장은 최대 4개 — 부모(q.i)마다 한 회차에 한 문장만 뽑는다
     · 서로 다른 부모만으로 개수가 모자랄 때만 남은 문장으로 채운다 (그래도 회차는 n개) */
  function pickOnePerParent(list, n, parentOf) {
    var seen = {}, out = [], rest = [];
    for (var i = 0; i < list.length; i++) {
      var it = list[i];
      var pid = parentOf ? parentOf(it) : ((it && it.q && it.q.i) || (it && it.st) || ('#' + i));
      if (seen[pid]) { rest.push(it); continue; }
      seen[pid] = 1;
      if (out.length < n) out.push(it);
    }
    /* 12/21 1순위: 부모가 모자랄 때 같은 부모 문장을 다시 채우지 않는다 — 회차 문장 수는 실제 뽑힌 만큼 */
    return out;
  }
  function startOx(wake, scope) {
    wake = wake === true;
    var sid = wake ? null : (S.mix ? null : (S.subj === 'gtelp' ? null : S.subj));
    /* OX 범위 선택 (수진 님 12/22): 'recent' = 최근 체크한 강의(오늘 없으면 가장 최근 날짜) 범위만, 그 밖 = 체크 진도 전체 섞어서 */
    var all;
    if (!wake && scope === 'must') {
      /* 12/23: ★ 무조건 암기 표시가 붙은 문장만 — 책 단원별 OX 체크분이라 진도 체크와 상관없이 문제은행 전체에서 찾는다 */
      var onlyMust = function (it) { return (it.must || (it.q && it.q.st)) > 0; };
      all = oxItems(null, false).filter(onlyMust);
      if (!all.length) { toast('★ 무조건 암기 표시된 문장이 아직 없어요'); return; }
      sid = null;
    } else if (!wake && scope === 'recent') {
      var rpool = sid ? poolForSubject(sid, 'today')
        : OX_SIDS.reduce(function (a, k) { return a.concat(poolForSubject(k, 'today')); }, []);
      all = oxItems(sid, true, rpool);
      if (!all.length) { toast('최근 체크한 강의 범위에 OX 문장이 없어요. 섞어서로 풀어 주세요'); return; }
    } else all = oxItems(sid, true);
    if (!all.length) {
      all = oxItems(sid, false);
      if (!all.length) all = oxItems(null, false);
      if (!all.length) { toast('OX로 바뀔 경찰 기출 선지가 아직 없어요'); return; }
      toast(wake ? '아직 체크한 진도가 없어 전체에서 5문장 골랐어요' : '체크한 진도에 OX가 없어 전체에서 불러왔어요');
    }
    var pick;
    if (wake) pick = wakePick(all, WAKE_N);
    else {
      /* 12/19 ⑤: 무작위 전체 대신 복습일 도래(due<=오늘) → 오래된 순 → 안 본 순으로 20문장(RV_CAP)씩 회차 */
      var ranked = shuffle(all.slice()).sort(oxQOrder);
      pick = pickOnePerParent(ranked, Math.min(RV_CAP, ranked.length));
    }
    OX = { items: pick, i: 0, ok: 0, done: 0, xp: 0, locked: false, timer: null, wake: wake, scope: scope };
    var oxT = $('#oxTitle');
    if (oxT) oxT.textContent = wake ? '⚡ 1분 깨우기' : (scope === 'must' ? '★ 무조건 암기 OX' : '⭕ 1줄 OX 회독');
    document.body.style.overflow = 'hidden';
    $('#oxq').classList.remove('hidden');
    clearInterval(OX.timer);
    renderOx();
  }
  /* 12/19 ⑤: 1줄 OX 문장 정렬 — 복습일 도래(due<=오늘) → 오래된(3일 넘게 안 본) 순 → 안 본 순 → 최근(3일 안) 본 순.
     (안 본 문장을 최근 본 문장 뒤에 두면 ‘다음 20문장 이어서’가 같은 문장만 다시 꺼낸다 → 안 본 문장을 최근 본 것보다 앞에 둔다) */
  function oxRankTuple(it) {
    var t = todayStr(), r = S.qd && S.qd[oxMemoKey(it)];
    if (!r || !r[0]) return [1, 2, ''];                 /* 안 본 문장 */
    if (r[3] && r[3] <= t) return [0, 0, r[0]];         /* 복습일 도래 — 먼저, 오래된 순 */
    return (dayGap(r[0], t) >= 3) ? [1, 1, r[0]] : [1, 3, r[0]];
  }
  function oxQOrder(a, b) {
    var ka = oxRankTuple(a), kb = oxRankTuple(b);
    for (var i = 0; i < 3; i++) {
      if (ka[i] === kb[i]) continue;
      return ka[i] < kb[i] ? -1 : 1;
    }
    return 0;
  }
  /* 12/23: 무조건 암기 별 배지 — st 1 = ★ 무조건 암기, st 2 = ★★ 최우선 암기 (책 별표 013·045·131) */
  function oxStarHtml(lv) {
    lv = Number(lv) || 0;
    if (lv >= 2) return '<span class="q-star st2">★★ 최우선 암기</span>';
    if (lv >= 1) return '<span class="q-star st1">★ 무조건 암기</span>';
    return '';
  }
  function renderOx() {
    if (!OX || OX.over) return;   /* 시간 종료·결과 화면 뒤에 늦게 도착한 타이머가 결과를 덮지 않게 */
    var it = OX.items[OX.i];
    if (!it) { finishOx(); return; }
    OX.locked = false;
    OX.sure = false;
    $('#oxCount').textContent = (OX.i + 1) + ' / ' + OX.items.length;
    var bar = $('#oxBar');
    if (bar) bar.style.width = Math.min(100, (OX.i + 1) / Math.max(1, OX.items.length) * 100) + '%';
    var oxPrev = $('#oxPrev');
    if (oxPrev) {
      oxPrev.disabled = OX.i <= 0;
      oxPrev.onclick = function () { if (OX && !OX.over && OX.i > 0) { OX.i--; renderOx(); } };
    }
    /* ← 이전 / 다음 → 는 헤더가 아니라 화면 아래 고정 바에 크게 (수진 님 12/05) */
    var oxFoot = $('#oxFoot');
    if (oxFoot) oxFoot.style.display = '';
    swipeTip('-ox');
    var oxNext2 = $('#oxNext2');
    if (oxNext2) {
      /* 12/25 (재검토 2/2 TOP 11): 답하기 전에는 '건너뛰기 →'로 흐리게 — 실수로 무경고 건너뛰지 않게 */
      oxNext2.classList.toggle('skip', !OX.locked);
      oxNext2.textContent = !OX.locked ? '건너뛰기 →' : ((OX.i + 1) >= OX.items.length ? '결과 보기 →' : '다음 문제 →');
      oxNext2.onclick = function () {
        if (!OX || OX.over) return;
        if (!OX.locked) {
          var nSkip = Date.now();
          if (!(OX._skipArm && nSkip - OX._skipArm < 2500)) {
            OX._skipArm = nSkip;
            toast('아직 안 풀었어요 · 한 번 더 누르면 건너뜁니다');
            return;
          }
        }
        OX._skipArm = 0;
        OX.i++;
        if (OX.i >= OX.items.length) finishOx(); else renderOx();
      };
    }
    /* 12/19 ②: 풀기 전에는 과목명만 — 단원명·강좌명은 답한 뒤에 보여 준다(스포일러 방지) */
    var subjNm = SUBJ[it.q.s] ? SUBJ[it.q.s].name : '';
    var tag = subjNm + ' · ' + (it.q.gp ? 'G-POINT ' + it.q.gp : qUnitName(it.q));
    var oxSk = srcKind(it.q);
    /* 12/15 ⑤: 출처 줄은 문장 위가 아니라 답한 뒤 피드백 맨 아래로 (문제은행 4지선다와 같은 기준) */
    $('#oxBody').innerHTML =
      '<div class="ox-tag">' + (((it.must || it.q.st) ? oxStarHtml(it.must || it.q.st) + ' ' : '')) +
      (oxSk ? '<span class="src-cls ' + oxSk.k + ' q-srcmini hidden" id="oxSrcCls">' + oxSk.t + '</span> ' : '') +
      '<span id="oxTagTxt" data-full="' + esc(tag) + '">' + esc(subjNm) + '</span>' +
      sureRowHtml('oxSure') + '</div>' +
      '<div class="ox-stmt">' + oxStmtHtml(it.st) + '</div>' +
      '<div class="ox-btns">' +
      '<button class="ox-choice o" data-ox="O"><b>O</b><i>옳은 문장</i></button>' +
      '<button class="ox-choice x" data-ox="X"><b>X</b><i>틀린 문장</i></button></div>' +
      '<button class="btn ghost ox-idk" id="oxIdk">🤷 잘 모르겠어요</button>' +
      '<div class="ox-fb" id="oxFb"></div>' +
      memoBlock(oxMemoKey(it));
    $$('#oxBody .ox-choice').forEach(function (b) {
      b.onclick = function () { answerOx(b.getAttribute('data-ox'), b); };
    });
    bindMemo($('#oxBody'));
    bindSureToggle('#oxSure', function (on) { OX.sure = on; });
    var idkBtn = $('#oxIdk');
    if (idkBtn) idkBtn.onclick = function () { answerOx('IDK', null); };
  }
  function syncOxMark(q) {
    var b = $('#oxMark');
    if (!b || !q) return;
    var on = !!S.wrong[q.i];
    b.classList.toggle('on', on);
    b.textContent = on ? '✅ 오답노트 담김' : '🔖 오답노트 담기';
  }
  /* OX 화면에서 '쉬운 예'를 붙일지 (수진 님 12/04: '표본조사방법' 선지에 '공식통계·암수범죄' 예시가 떠서 지적)
     · 4지선다에서 파생한 OX는 선지마다 다른 개념을 다룰 수 있다 → 예시가 이 선지 문장과
       같은 개념을 말할 때만 붙인다(이론·학자·통계 이름처럼 고유한 말이 겹치는지로 판단).
     · 선지별 예시(q.oxEx[idx])가 있으면 그쪽이 먼저다. */
  var OX_EX_STOP = (function () {
    var o = {};
    ('범죄 범죄자 범죄율 사회 사회적 이론 이론적 설명 내용 다음 문제 것은 것을 것 이 경우 때 사람 행위 대한 이다 있다 없다 한다 하지 않는 아니 아니다 ' +
     '그래서 그리고 하지만 또한 예를 들면 즉 이렇게 그런 이런 저런 하나 모두 관계 관련 의미 뜻 특징 주장 주장한 보았다 본다 봤어요 봐요 해요 한다고 하였다 ' +
     '이러한 그런데 따라서 때문 때문에 위해 위한 통해 통한 그 밖 등 및 또는 그러나 반면 이는 이를 이것 여러 가장 매우 아주 정말 실제 보통 일반 대표 예시 사례 ' +
     '있음 없음 필요 중요 종류 유형 형태 방법 방식 과정 결과 대상 기준 범위 부분 정도 상태 상황 문제점 장점 단점 의의 목적 기능 역할 의무 권리 책임 규정 조항 법률 법령 조문 ' +
     '원칙 제도 활동 작용 현상 사건 연구 분석 검토 판단 결정 행동 규제 관리 운영 조직 기관 단체 국가 공동체 개인 시민 국민 정부 행정 공무원 경찰 경찰관 수사 처벌 형벌 법원 판사 검사 범인 피해자 가해자 범죄자')
      .split(' ').forEach(function (w) { if (w) o[w] = 1; });
    return o;
  })();
  function oxExWords(t) {
    var out = [], m, re = /[가-힣]{2,}|[A-Za-z]{2,}/g, src = String(t || '');
    while ((m = re.exec(src))) {
      var w = m[0].replace(/(은|는|이|가|을|를|의|에서|에게|께서|으로|로|과|와|도|만|에는|에도|이라|라고|라는|이라는)$/, '');
      if (w.length >= 2 && !OX_EX_STOP[w]) out.push(w);
    }
    return out;
  }
  function oxExFits(stmt, ex, why) {
    var hay = String(stmt || '') + ' \n ' + String(why || '');
    var src = String(ex || '');
    var exW = oxExWords(ex), opW = oxExWords(stmt), seen = {}, score = 0, i, w;
    for (i = 0; i < exW.length; i++) {
      w = exW[i];
      if (seen[w]) continue;
      seen[w] = 1;
      if (w.length >= 3 && hay.indexOf(w) >= 0) score += 1;
      else if (w.length === 2 && hay.indexOf(w) >= 0) score += 0.5;
    }
    for (i = 0; i < opW.length; i++) {
      w = opW[i];
      if (w.length >= 3 && src.indexOf(w) >= 0) score += 0.5;
    }
    return score >= 0.5;
  }
  /* v7.2 (수진 님 12/08 "두 개 말 중복되는 것도 너무 많아") — 해설 첫머리 'X예요.'·'정답 O'·'(×)'는 머리글(정답은 X)과 같은 말이라 떼고,
     🔎 쉬운 예는 해설과 같은 말 문장을 빼고 새 내용만 남긴다(겹침 = 글자 2개 묶음 포함률. 전체 60%↑ 겹치면 상자째 숨김, 문장별 50%↑ 겹치면 그 문장만 뺌) */
  var OX_LEAD = /^\s*(?:\(\s*[×xX○oO]\s*\)\s*|(?:💡\s*)?정답(?:은)?\s*[OX](?:예요|입니다)?\s*[.)]?\s*(?:\/\s*)?|[OX]예요[.!]?\s*)/;
  function oxBigr(s) {
    s = String(s || '').replace(/\[\[|\]\]/g, '').replace(/[^가-힣A-Za-z0-9]/g, '');
    var o = {}, n = 0;
    for (var i = 0; i < s.length - 1; i++) { var k = s.slice(i, i + 2); if (!o[k]) { o[k] = 1; n++; } }
    return { set: o, n: n };
  }
  function oxContain(a, b) {
    var A = oxBigr(a), B = oxBigr(b);
    if (!A.n) return 1;
    var c = 0;
    for (var k in A.set) if (B.set[k]) c++;
    return c / A.n;
  }
  function oxExNovel(ex, why) {
    if (!ex) return '';
    if (oxContain(ex, why) >= 0.6) return '';
    var ss = String(ex).match(/[^.!?。]+(?:[.!?。]+|$)\)?/g) || [];
    var kept = [];
    ss.forEach(function (x) { x = x.trim(); if (!x) return; if (oxContain(x, why) >= 0.5) return; kept.push(x); });
    if (!kept.length) return '';
    if (kept.length < ss.length && /^(?:그래서|그건|그게|이건|즉|따라서|그러니|그러므로)/.test(kept[0])) kept.shift();
    var out = kept.join(' ').trim();
    return out.length < 12 ? '' : out;
  }
  function answerOx(val, btn) {
    if (!OX || OX.locked) return;
    OX.locked = true;
    var it = OX.items[OX.i];
    if (!it) return;
    var isIdk = val === 'IDK';
    var right = !isIdk && val === it.ans;
    var sureNow = !!OX.sure && !isIdk;
    if (!isIdk) calMark(sureNow, right);   /* 🎯 확신 보정 — 확신/보통 정답률 (12/25) */
    lockSureToggle('#oxSure', sureNow);
    $$('#oxBody .ox-choice').forEach(function (b) {
      b.disabled = true;
      if (b.getAttribute('data-ox') === it.ans) b.classList.add('right');
    });
    var idkBtn = $('#oxIdk');
    if (idkBtn) idkBtn.disabled = true;
    if (!right && btn) btn.classList.add('wrong');
    OX.done++;
    routineAdd('o');            /* 오늘 루틴 3단계: 1줄 OX */
    var q = it.q;
    var day = dayRec();
    S.ans++; day.ans = (day.ans || 0) + 1;
    if (q.s) S.lastSubj[q.s] = todayStr();
    /* 12/19 ①: 파생 1줄 OX는 ox:true로 OX 2연속 규칙을 적용하고, S.qd는 문장 단위 키(oxMemoKey)로 기록 */
    qdMark(q, right, { sure: sureNow, ox: true, key: oxMemoKey(it) });
    /* 12/19 ②: 답한 뒤에 단원명·분류 배지 공개 */
    var oxt = $('#oxTagTxt'); if (oxt) oxt.textContent = oxt.getAttribute('data-full') || oxt.textContent;
    var oxsc = $('#oxSrcCls'); if (oxsc) oxsc.classList.remove('hidden');
    var uk = qUnitKey(q);
    var u = S.unit[uk] || (S.unit[uk] = { a: 0, ok: 0 });
    u.a++;
    var gain, oxSrs = '';
    if (right) {
      OX.ok++; S.ok++; u.ok++; day.ok = (day.ok || 0) + 1;
      S.qok[q.i] = (S.qok[q.i] || 0) + 1; oxSrs = srsNote(q, clearWrongOnRight(q));
      gain = 4;
      sfx('ok');
    } else {
      var oxw = addWrong(q);
      if (isIdk && !oxw.why) oxw.why = 'unknown';   /* 🤷 잘 모르겠어요 = 몰라서 */
      if (sureNow) { oxw.conf = 1; toast('😮 확신 오답으로 저장했어요 · 복습 때 먼저 내요'); }
      gain = 1;
      sfx('no');
    }
    OX.xp += gain; S.xp += gain; day.xp = (day.xp || 0) + gain;
    var why = '';
    /* v7.2 (수진 님 12/08 "핵심단어 표시가 다 없어 왜 없어?") — 앱이 처음 뜰 때 [[핵심구]] 표시는 q.eh 로 옮기고 q.e 는 지운 글자로 둔다.
       1줄 OX는 그동안 q.e 를 읽어서 해설 형광펜·⭕/△이 하나도 안 그려졌다 → 표시가 남은 q.eh 에서 읽는다 */
    if (it.optExp) {
      why = it.optExp;
      if (q.eh && it.idx != null) {
        var whM = fixHead(oxLineFor(q, it.idx, true), '이 문장');
        if (whM && whM.replace(/\[\[|\]\]/g, '') === why) why = whM;
      }
    } else {
      var cleanE = String(q.eh || q.e || '')
        .replace(/^\[[^\]]*\]\s*\n?/, '')
        .replace(/^(?:💡\s*)?정답(?:은)?\s*[OX0-9①-④]+[.)번]*\s*\n?/i, '')
        .trim();
      why = cleanE;
    }
    why = String(why || '').replace(OX_LEAD, '').trim();
    if (!why) {
      why = (right ? '정답이에요. ' : '이 문장은 원문과 다듬어진 부분이 있는 선지예요. ') + '출처: ' + (q.src || qLabel(q));
    }
    var kwm = it.q.s !== 'gtelp' ? kwMap(q, it.idx) : null;   /* v7.2 핵심 단어 ⭕/△ */
    var whyPairBlk = hlBlockHasPair(kwm, String(why).split('\n'));
    var whyHtml = (it.q.s !== 'gtelp' ? hlBlkPair(whyPairBlk, function () { return pnWith({ a: q.oxs || '', key: pnKeyQ(q), s: q.s },   /* v7.3.86: 문항별 표(PN_OX)는 OX뿐 아니라 모든 문항 해설에 — 하나하나 대조한 결정이 규칙보다 먼저 */
      function () { return kwWith(kwm, function () { return hlText(why); }); }); }) : esc(String(why).replace(/\[\[|\]\]/g, ''))).replace(/\n/g, '<br>');
    /* '이름 : 뜻' 줄은 이름을 굵게 */
    whyHtml = whyHtml.split('<br>').map(function (ln) {
      var dm = ln.match(DEF_LINE);
      return dm ? ('<b class="def-k">' + dm[1] + '</b> : ' + dm[2]) : ln;
    }).join('<br>');
    /* 쉬운 예는 그 선지 전용 예시만 쓴다 — 문제 전체 예시(대표 q.ex)는 다른 선지 이야기라 섞이면 엉뚱한 예시가 뜬다
       (수진 님 12/04: IMG_4070 ③ 셀린·윌킨스 설명이 ①·②·④에 붙은 문제).
       · 4지선다에서 파생된 1줄 OX: q.oxEx[idx] 만 (없으면 예시를 비운다 — 대표 q.ex 로 절대 되돌아가지 않는다)
       · 원래 2지선다 OX 문항(it.idx 없음): 종전대로 대표 q.ex */
    var exTxt = '';
    if (it.idx != null) {
      if (q.oxEx && q.oxEx[it.idx]) exTxt = String(q.oxEx[it.idx]);
    } else if (q.ex) {
      exTxt = String(q.ex);
    }
    /* 1줄 OX의 쉬운 예도 앞의 '예) '는 떼고 보여준다(수진 님 12/05) */
    if (exTxt) exTxt = String(exTxt).replace(/^\s*예\s*\)\s*/, '');
    exTxt = oxExNovel(exTxt, why);   /* v7.2: 해설과 겹치는 말은 빼고 새 내용만 */
    var exHtml = exTxt ? ('<div class="ox-ex">🔎 ' + (it.q.s !== 'gtelp' ? hlBlkPair(whyPairBlk, function () { return pnWith({ a: q.oxs || '', key: pnKeyQ(q), s: q.s }, function () { return kwWith(kwm, function () { return hlText(exTxt); }); }); }) : esc(exTxt)) + '</div>') : '';
    if (it.q.s !== 'gtelp' && it.q.s !== 'pol') {   /* v7.3.87: 해설·쉬운 예를 한 해설로 보고 낱말당 도형 한 번 */
      var wx = hlShapeOnce(whyHtml + '\u0007' + exHtml).split('\u0007');
      if (wx.length === 2) { whyHtml = wx[0]; exHtml = wx[1]; }
    }
    /* 2026-12-23 (IMG_5838): 해설과 쉬운 예를 합쳐 같은 낱말은 한 가지 색으로 (첫 줄 보라 → 뒷줄 노랑 방지) */
    var ux = hlUnifyColors(hlContrastDemote(whyHtml + '\u0007' + exHtml)).split('\u0007');
    if (ux.length === 2) { whyHtml = ux[0]; exHtml = ux[1]; }
    var whyPlain = String(why || '').replace(/\[\[|\]\]/g, '');
    var oxScopeTxt = it.optExp ? (String(it.stmt || '') + ' ' + whyPlain) : '';
    var mns = mnFor(q, oxScopeTxt);
    var mnHtml = mns.length ? ('<div class="ox-mn">' + mns.map(function (m) {
      return '<div class="ox-mn-item"><b>🔤 ' + esc(m.k) + '</b> <span>' + esc(m.t) + '</span>' +
        (m.m ? '<div>' + esc(m.m) + '</div>' : '') + '</div>';
    }).join('') + '</div>') : '';
    var bar = $('#oxBar');
    if (bar) bar.style.width = Math.min(100, OX.done / Math.max(1, OX.items.length) * 100) + '%';
    var fbEl = $('#oxFb');
    if (fbEl) {
      var head = isIdk ? ('🤷 잘 모르겠어요 · 정답은 ' + it.ans) : (right ? ('✅ 맞았어요 · 정답은 ' + it.ans) : ('❌ 틀렸어요 · 정답은 ' + it.ans));
      fbEl.className = 'ox-fb on ' + (right ? 'ok' : 'no');
      fbEl.innerHTML = '<b>' + head + '</b>' +
        '<span>' + whyHtml + '</span>' +
        (q.s !== 'cri' ? pnTipHtml('ox:' + (q.i || ''), whyHtml + exHtml) : '') +
        lawNoteHtml(q, it.optExp ? (String(it.stmt || it.st || '') + ' ' + whyPlain) : '') +
        (oxSrs ? '<div class="fb-wrongprog' + (oxSrs.indexOf('🎓') === 0 ? ' done' : '') + '">' + esc(oxSrs) + '</div>' : '') +
        exHtml +
        (function () {
          if (!q.cmp || !q.cmp.length) return '';
          /* 지금 문장이 그 개념 이야기일 때만 비교표를 붙인다 */
          var st = String(it.st || '');
          var hit = q.cmp.some(function (r) { return st.indexOf(r[0]) >= 0; });
          return hit ? cmpBlockHtml(q) : '';
        })() +
        mnHtml +
        chkNoteHtml(q) +
        (it.q.src ? '<div class="ox-src">' + srcChipHtml(it.q) + '</div>' : '') +
        (!right ? whyBoxHtml(q) : '') +
        '<div class="ox-fb-actions">' +
        '<button class="fb-mark" id="oxMark" type="button"></button>' +
        '<button class="fb-mark self-chip hidden" id="oxSelf" type="button"></button>' +
        '</div>';
      fbEl.setAttribute('data-um', pnKeyQ(q));   /* v7.3.89 🖍 내가 칠한 표시 — 문제은행과 같은 키라 같은 문장이면 같이 보인다 */
      umPaintZone(fbEl);
      syncOxMark(q);
      var oxWhy = fbEl.querySelector('.why-box');
      if (oxWhy) bindWhy(oxWhy, q, function () { renderStats(); });
      /* 답한 뒤에는 문장의 핵심 단어에도 ⭕/△ (답하기 전엔 정답이 새므로 그리지 않는다) */
      var stEl = $('#oxBody .ox-stmt');
      /* v7.3.1: 틀린(X) 문장에는 칠하지 않는다 — 틀린 문장 속 낱말에 빨강 ⭕이 붙으면 그 틀린 문장을 '맞다'로 외울 수 있다
         (코코 검수 12/09 "틀린 선지에 빨간 동그라미"). 맞는 문장(O)만 칠하고,
         틀린 문장의 핵심 단어는 해설 아래 '핵심 단어' 줄에 ⭕/△로 따로 보여 준다 (해설에 이미 칠해진 단어는 빼고) */
      /* v7.3.11 (수진 님 12/12): 틀린(X) 지문에도 조건 낱말에 ⭕/△ — 색은 그 조건의 실제 결론 (kwPaintEl 설명) */
      var kwmS = kwm;
      if (kwm && q.s === 'cri') {   /* 12/23 (IMG_5767): 범죄학 OX 지문에도 파란(kw 'n'·'nu')은 칠하지 않는다 */
        kwmS = {}; for (var kk in kwm) if (kwm[kk] !== 'n' && kwm[kk] !== 'nu') kwmS[kk] = kwm[kk];
        if (!Object.keys(kwmS).length) kwmS = null;
      }
      if (stEl && kwmS) stEl.innerHTML = oxStmtKwHtml(it.st, kwmS);
      var mkBtn = $('#oxMark');
      if (mkBtn) mkBtn.onclick = function () {
        if (S.wrong[q.i]) {
          delete S.wrong[q.i];
          toast('오답노트에서 뺐어요');
        } else {
          S.wrong[q.i] = { c: 0, d: todayStr(), mark: true };
          toast('오답노트에 담았어요 · 헷갈린 문제는 맞혀도 다시 볼 수 있어요');
        }
        save(); syncOxMark(q); paintSelfChip($('#oxSelf'), q); renderStats(); renderReview(); renderDash(); sfx('tap');
      };
      setupSelfChip($('#oxSelf'), q, right, isIdk, function () { syncOxMark(q); });
      oxFbReveal(fbEl);
    }
    /* 12/25: 답한 뒤에는 건너뛰기 →를 다음 문제 →로 되돌린다 */
    var oxNextB = $('#oxNext2');
    if (oxNextB) { oxNextB.classList.remove('skip'); oxNextB.textContent = (OX.i + 1) >= OX.items.length ? '결과 보기 →' : '다음 문제 →'; }
    touchStreak(); save();
    renderHud(); renderQuest(); renderMascot(); renderDash(); renderPass();
  }
  /* v7.3.1 틀린 문장의 핵심 단어 → 해설 아래 '핵심 단어 ⭕흡수 · △계획만' (문장 속에 있고, 해설에 아직 안 칠해진 단어만) */
  function oxKwFixHtml(st, map, fbEl) {
    var shown = {};
    if (fbEl) [].forEach.call(fbEl.querySelectorAll('mark.kw'), function (m) { shown[m.textContent] = 1; });
    var words = kwWords(map).filter(function (w) {
      return (map[w] === 'p' || map[w] === 'n' || map[w] === 'pu' || map[w] === 'nu' || map[w] === 'st') && String(st || '').indexOf(w) >= 0 && !shown[w];
    });
    /* 긴 말 안에 든 짧은 말은 한 번만 */
    words = words.filter(function (w) { return !words.some(function (o) { return o !== w && o.indexOf(w) >= 0; }); });
    if (!words.length) return '';
    /* 단어 뒤에 '된다'를 붙이면 '실족 된다'처럼 어색해서, 모양(⭕ 된다 · △ 안 된다)만 둔다 — 뜻은 색 안내와 같다 */
    return '<div class="ox-kwfix"><b>핵심 단어</b> ' + words.map(function (w) {
      var cls = pnCls(map[w]);
      return '<mark class="' + cls + pnShape(cls, w, true, 'kw', '', map[w]) + ' kw">' + esc(w) + '</mark>';
    }).join(' · ') + '</div>';
  }
  /* v7.3.1: 긴 문장(최대 279자)이면 답한 뒤 정오 표시가 화면 아래로 밀려 안 보였다 (코코 검수 12/09).
     답하자마자 '맞았어요/틀렸어요' 줄이 보이게 OX 화면 안을 스크롤한다 — 이미 보이면 움직이지 않는다 */
  function oxFbReveal(fbEl) {
    var body = $('#oxBody');
    if (!body || !fbEl) return;
    var go = function () {
      var bt = body.getBoundingClientRect(), ft = fbEl.getBoundingClientRect();
      var head = fbEl.firstElementChild ? fbEl.firstElementChild.getBoundingClientRect() : ft;
      /* 정오 줄 아래 해설 첫 두 줄까지 보이면 그대로 둔다 */
      if (head.bottom + 48 <= bt.bottom) return;
      var to = body.scrollTop + (ft.top - bt.top) - 12;
      try { body.scrollTo({ top: Math.max(0, to), behavior: 'smooth' }); } catch (e) { body.scrollTop = Math.max(0, to); }
    };
    if (window.requestAnimationFrame) requestAnimationFrame(go); else go();
  }
  function finishOx() {
    if (!OX || OX.over) return;
    OX.over = true;
    clearInterval(OX.timer); OX.timer = null;
    clearTimeout(OX._h);
    var oxF = $('#oxFoot');
    if (oxF) oxF.style.display = 'none';   /* 결과 화면에서는 이전/다음 바를 감춘다 */
    var n = OX.done, ok = OX.ok;
    if (ok > (S.oxBest || 0)) { S.oxBest = ok; }
    S.oxRuns = (S.oxRuns || 0) + 1;
    save();
    var acc = n ? Math.round(ok / n * 100) : 0;
    $('#oxBody').innerHTML =
      '<div class="ox-result"><div class="oxr-emoji">' + (acc >= 80 ? '🎉' : acc >= 60 ? '💪' : '🌱') + '</div>' +
      '<div class="oxr-t">' + n + '문장 중 ' + ok + '개 정답</div>' +
      '<div class="oxr-s">정답률 ' + acc + '%' + (ok > 0 ? ' · 최고 기록 ' + Math.max(ok, 0) + '문장' : '') + '</div>' +
      '<p class="oxr-note">틀린 문장은 오답노트에 쌓여 약점 단원 TOP 3에 바로 반영돼요.</p>' +
      (OX.wake
        ? '<div class="oxr-btns"><button class="btn ghost" id="oxAgain">5문장 더</button>' +
          '<button class="btn primary" id="oxDone">오늘 공부 이어서 ›</button></div></div>'
        : '<div class="oxr-btns"><button class="btn primary" id="oxAgain">다음 20문장 이어서</button>' +
          '<button class="btn ghost" id="oxDone">닫기</button></div></div>');
    var wk = OX.wake, sc = OX.scope;
    $('#oxAgain').onclick = function () { closeOx(); startOx(wk, sc); };
    if (wk) {
      /* 깨우기가 끝나면 바로 '오늘 공부 이어서'로 — 깬 김에 다음 걸음까지 (버튼은 홈의 큰 버튼과 같은 길) */
      $('#oxDone').onclick = function () {
        closeOx(); renderAll();
        var cta = $('#ctaToday');   /* 홈의 큰 버튼을 그대로 누른다 — 다음 걸음을 고르는 규칙이 한 곳에만 있게 */
        if (cta) cta.click();
      };
      if (acc >= 80) sfx('done');
      return;
    }
    $('#oxDone').onclick = function () { closeOx(); renderAll(); };
    if (acc >= 80) sfx('done');
  }
  function closeOx() {
    if (OX) { clearInterval(OX.timer); clearTimeout(OX._h); OX = null; }
    $('#oxq').classList.add('hidden');
    document.body.style.overflow = '';
  }

  /* ============================================================
     문제 본문 가독성 — 질문 문장과 박스형 보기(ㄱㄴㄷㄹ · ㉠㉡㉢㉣ · 가나다라) 분리
     · 질문 문장은 읽기 편한 크기로, 보기는 어두운 카드 안에 한 줄씩 따로
     · 일반 문제·미니 모의고사·오답노트 어디서든 stemHtml() 하나로 같은 모양
     ============================================================ */
  var STEM_FAMS = [
    { m: ['㉠', '㉡', '㉢', '㉣', '㉤', '㉥', '㉦', '㉧', '㉨'], dot: false, min: 2, kind: '' },
    { m: ['ㄱ', 'ㄴ', 'ㄷ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅅ', 'ㅇ'], dot: true, min: 2, kind: 'jamo' },
    { m: ['가', '나', '다', '라', '마', '바', '사', '아'], dot: true, min: 3, kind: 'word' }
  ];
  /* v7.3.12 (수진 님 12/12 네 번째 사진) ㉠~㉣ 박스형이 안 되던 원인 두 가지를 고침
     ① brkText()가 ㉠ 앞에 넣는 줄바꿈 표시 \\u0002 — 앞 글자 목록에 없어서 ㉠을 하나도 못 찾았다(434문항 중 311문항)
     ② 마침표·물음표·따옴표 뒤에 바로 붙은 기호('…것은?㉠…' · '옮겼다.ㄱ. …')와 기호에 붙여 쓴 지문('㉠경찰관이 …')
        — 앞 글자에 문장부호를 더하고, 뒤에 조사가 붙은 것은 '지문'이 아니라 '가리키는 말'(㉠, ㉡에 해당하는 … / ㉠을 / ㉡의)로 보고 뺐다
     결과: 지문이 2개 이상인 문항 중 445문항이 박스형으로 그려지고, 남은 3문항은 모두 가리키는 말뿐인 문항이다 */
  var STEM_BEFORE = /[\s)\]}」』\u3000\u0002.·,:;?!\u3002"'’“”>]/;
  var STEM_REF_AFTER = /^(?:에|은|는|이|가|을|를|과|와|의|도|만|로|부터|까지|에서|에게|으로|이라고|라는|이라|이나|이랑|보다|처럼|,|·|[㉠-㉯ⓐ-ⓩ])/;
  var STEM_SPACE_AFTER = /[\s([\u3000"'‘’“”]/;
  function stemMarks(s, fam) {
    var out = [], from = 0;
    for (var k = 0; k < fam.m.length; k++) {
      var mk = fam.m[k], pos = -1, end = -1;
      for (var i = from; i + mk.length <= s.length; i++) {
        if (s.substr(i, mk.length) !== mk) continue;
        var before = i === 0 ? ' ' : s.charAt(i - 1);
        if (!STEM_BEFORE.test(before)) continue;                 /* 낱말 가운데 'ㄱ'·'다'는 제외 */
        var after = s.substr(i + mk.length, 4), len = mk.length;
        if (fam.dot) {
          var d = after.match(/^\s*\./);
          if (!d) continue;
          len += d[0].length;
        } else {
          var nx = after.charAt(0);
          if (nx && !STEM_SPACE_AFTER.test(nx) && STEM_REF_AFTER.test(s.substr(i + mk.length, 4))) continue;   /* '㉠, ㉡에 해당하는'·'㉠을'은 가리키는 말 */
        }
        pos = i; end = i + len; break;
      }
      if (pos < 0) break;
      out.push({ m: mk, start: pos, end: end });
      from = end;
    }
    return out;
  }
  function stemParts(txt) {
    var s = String(txt || '');
    var best = null;
    for (var f = 0; f < STEM_FAMS.length; f++) {
      var fam = STEM_FAMS[f], hits = stemMarks(s, fam);
      if (hits.length < fam.min) continue;
      var lead = s.slice(0, hits[0].start).trim();
      var items = [];
      for (var i = 0; i < hits.length; i++) {
        var t = s.slice(hits[i].end, i + 1 < hits.length ? hits[i + 1].start : s.length).trim();
        t = t.replace(/(\s*[㉠-㉨])+\s*$/, '').replace(/(\s*[ㄱ-ㅎ]\s*\.\s*)+$/, '').trim();  /* 끝에 붙은 '㉠ ㉡ ㉢' 표 머리줄 제거 */
        if (!t.length) continue;
        items.push({ m: hits[i].m + (fam.dot ? '.' : ''), t: t });
      }
      if (items.length < fam.min) continue;
      var cand = { lead: lead, items: items };
      if (!best || cand.items.length > best.items.length) best = cand;
    }
    return best;
  }
  /* 목록용 간단형: 오답노트처럼 좁은 카드에서는 박스 대신 한 줄짜리 항목으로 */
  function stemFlat(txt) {
    var s = String(txt || '');
    var p = stemParts(s);
    if (!p) return esc(s);
    var h = p.lead ? '<span class="wi-lead">' + esc(p.lead) + '</span>' : '';
    p.items.forEach(function (it) {
      h += '<span class="wi-ol"><b>' + esc(it.m) + '</b>' + esc(it.t) + '</span>';
    });
    return h;
  }
  /* 해설에서 '풀이:'·'해석:' 처럼 라벨이 붙은 줄만 꺼내기 (보강된 지텔프 해설용) */
  function expLine(q, label) {
    var lines = String((q && q.e) || '').replace(/\r/g, '').split(/\n/);
    var re = new RegExp('^' + label + '\\s*[:：]\\s*');
    for (var i = 0; i < lines.length; i++) {
      var t = lines[i].trim();
      if (re.test(t)) return t.replace(re, '').trim();
    }
    return '';
  }
  /* 해설 첫 줄(핵심)만 짧게 */
  function expShort(q) {
    var pick = expLine(q, '풀이') || expLine(q, '해석');
    if (pick) return pick;
    var raw = String((q && q.e) || '').split(/\n/)[0].replace(/^\[(핵심|정답|해설)\]\s*/, '').trim();
    return raw || ('정답: ' + (q && q.o && q.o[q.a] ? q.o[q.a] : ''));
  }

  /* 🖍️ 수진 님(11/25): 문제를 틀렸을 때 지문에서 '이 부분이 단서'인 곳에 형광펜을 칠해 달라
     · data.js의 q.hl = 그 문항의 단서 구절(영어 원문 그대로) → 대소문자 무시하고 찾아 <mark>로 감싼다
     · 맞혔을 때는 절대 칠하지 않는다(스포일러) — 오답·채점 결과의 틀린 문항에서만 */
  function hlRanges(s, marks) {
    var low = String(s).toLowerCase(), out = [];
    (marks || []).forEach(function (mk) {
      var t = String(mk || '').trim().toLowerCase();
      if (!t) return;
      var i = 0, k;
      while ((k = low.indexOf(t, i)) >= 0) { out.push([k, k + t.length]); i = k + t.length; }
    });
    out.sort(function (a, b) { return a[0] - b[0] || b[1] - a[1]; });
    var merged = [];
    out.forEach(function (r) {
      var last = merged[merged.length - 1];
      if (last && r[0] <= last[1]) { if (r[1] > last[1]) last[1] = r[1]; }
      else merged.push([r[0], r[1]]);
    });
    return merged;
  }
  /* ➕➖ 수진 님(11/25): "역접 순접 지문에 + - 표시해놔 틀려서해설볼때"
     · data.js의 q.sg = [[단서 구절, '+'|'-'], …] — 앞절/뒤절 방향. 같은 부호끼리는 순접·인과,
       부호가 엇갈리면 역접·대조·양보라는 뜻이라, 틀렸을 때 지문에서 방향이 한눈에 보인다
     · 형광펜(q.hl)과 같은 조건(오답일 때만)으로, 형광펜 위에 작은 + / − 뱃지만 얹는다 */
  function sgList(q) {
    var out = [];
    if (!q || !q.sg || !q.sg.length) return out;
    q.sg.forEach(function (e) {
      if (!e || !e.length) return;
      var t = String(e[0] || '').trim(), s = String(e[1] || '').trim();
      if (!t || (s !== '+' && s !== '-')) return;
      out.push([t, s]);
    });
    return out;
  }
  function sgRanges(s, sg) {
    var low = String(s).toLowerCase(), out = [];
    (sg || []).forEach(function (e) {
      var t = String(e[0] || '').trim().toLowerCase();
      if (!t) return;
      var i = 0, k;
      while ((k = low.indexOf(t, i)) >= 0) { out.push([k, k + t.length, e[1]]); i = k + t.length; }
    });
    return out;
  }
  /* 형광펜 구간 + 방향 구간을 한 번에 칠한다 (겹치면 방향 표시가 이긴다 — 뱃지가 붙을 자리가 분명해야 해서) */
  function markedHtml(s, marks, sg) {
    s = String(s == null ? '' : s);
    var hl = hlRanges(s, marks || []), sr = sgRanges(s, sg || []);
    if (!hl.length && !sr.length) return esc(s);
    var n = s.length, kind = new Array(n), i;
    for (var a = 0; a < hl.length; a++) for (i = hl[a][0]; i < hl[a][1]; i++) kind[i] = 'h';
    for (var b = 0; b < sr.length; b++) for (i = sr[b][0]; i < sr[b][1]; i++) kind[i] = sr[b][2] === '+' ? 'p' : 'm';
    var h = '', cur = null, start = 0;
    for (i = 0; i <= n; i++) {
      var k = i < n ? (kind[i] || '') : '\u0000';
      if (k === cur) continue;
      if (cur !== null) h += sgRun(s.slice(start, i), cur);
      cur = k; start = i;
    }
    return h;
  }
  function sgRun(txt, k) {
    if (!txt) return '';
    if (k === 'p' || k === 'm') {
      return '<mark class="stem-hl sg-' + k + '">' + esc(txt) +
        '<i class="sg-b sg-' + k + '" aria-label="' + (k === 'p' ? '플러스 방향' : '마이너스 방향') + '">' +
        (k === 'p' ? '+' : '−') + '</i></mark>';
    }
    if (k === 'h') return '<mark class="stem-hl">' + dirWordHtml(esc(txt)) + '</mark>';
    return dirWordHtml(esc(txt));
  }
  /* 🔧 2026-12-10 판례·법령 날짜 보호 — '2007. 6. 29.'의 마침표를 문장 끝으로 오인해
     해설이 '6.' '29.'처럼 숫자만 남은 문단으로 찢어지던 문제 (수진 님 IMG_4629 · boot008 등 18문항).
     연.월.일 3마디 날짜만 잠시 다른 글자(\u0001)로 바꿔 두고 문장을 나눈 뒤 공백으로 되돌린다.
     '1. … 2. …' 같은 번호 목록은 3마디가 아니라서 지금처럼 줄이 나뉜다 (cri-56-030 등 5문항 유지) */
  var DATE_CITE = /(\d{2,4})\.\s+(\d{1,2})\.\s+(\d{1,2})\.([ \t]?)/g;
  function splitSentDateSafe(line) {
    return String(line)
      .replace(DATE_CITE, function (m) { return m.replace(/\s+/g, '\u0001'); })
      .replace(/([.!?])\s+(?=[^\s])/g, '$1\n')
      .replace(/\u0001/g, ' ')
      .split(/\n+/);
  }
  /* 형광펜이 들어간 문장은 자르지 않고 통째로 보여 준다 (수진 님 11/25: "틀린문장 뒤에 … 안나오고 전체보이게") */
  function clueSentences(q) {
    var s = String((q && q.q) || '');
    if (!s || !q) return [];
    var sg = sgList(q);
    if (!(q.hl && q.hl.length) && !sg.length) return [];
    return splitSentDateSafe(s).map(function (x) { return x.trim(); }).filter(function (x) {
      return x && (hlRanges(x, q.hl || []).length || sgRanges(x, sg).length);
    });
  }

  /* 🧭 발문 방향어 강조 (2026-12-19) — 긴 지문을 스크롤해도 발문이 위에 붙어 있고,
     고르는 것이 '옳은 것'인지 '옳지 않은 것'인지 한눈에 들어오게 한다
     · 긍정(적절한 것·옳은 것·해당하는 것…) = 초록 계열, 부정(적절하지 않은 것·옳지 않은 것·틀린 것·해당하지 않는 것…) = 빨강·주황 계열
     · 바로 뒤에 '것·설명·지문·문장…'이 오는 방향어만 칠한다 (지문 속 "부적절한 청탁" 같은 말은 칠하지 않는다) */
  var DIR_NEG_SRC = '(?:적절\\s*하지\\s*않은|적절\\s*하지\\s*못한|적절치\\s*않은|부적절한|옳지\\s*않은|옳지\\s*못한|옳바르지\\s*않은|옮지\\s*않은|틀린|틀렸|바르지\\s*않은|바르지\\s*못한|해당\\s*하지\\s*않는|해당되지\\s*않는|잘못된|맞지\\s*않는|거리가\\s*먼|관련(?:이)?\\s*없는|관계\\s*없는|타당하지\\s*않은|적당하지\\s*않은|아닌|바르게\\s*연결되지\\s*않은|바르게\\s*짝지어지지\\s*않은|잘못\\s*(?:연결|짝지|설명|기술)(?:된|한|지은|어진|하여|해)|잘못\\s*연결되지\\s*않은)';
  var DIR_POS_SRC = '(?:적절한|옳은|옳바른|바른|해당하는|해당되는|맞는|타당한|적당한|(?:적절하게|옳게|올바르게|바르게|타당하게)\\s*(?:된|연결(?:된|한|하여|해|되었|되어)|짝지(?:어진|어|은|어지)|설명(?:한|하여|된)|기술(?:한|하고)|나열(?:한|된)|배열(?:한|된)|표시(?:한|된)|구분(?:한|된)|분류(?:한|된)))';
  var DIR_NEG_ADV_SRC = '(?:옳지|적절\\s*하지|타당하지)\\s*않게\\s*(?:연결|짝지|설명|기술|나열|배열|표시|구분|분류)[가-힣]*';
  var DIR_POST_SRC = '\\s*(?:은|는|을|를|이|가|에|으로|과|와)?\\s*(?:것|설명|지문|문장|경우|보기|내용|진술|서술|사례|답|선지|조합|모두|부분)';
  var DIR_RE = new RegExp('(?:' + DIR_NEG_SRC + '|' + DIR_POS_SRC + ')(?=' + DIR_POST_SRC + ')|' + DIR_NEG_ADV_SRC, 'g');
  var DIR_NEG_TEST = new RegExp('^(?:' + DIR_NEG_SRC + '|' + DIR_NEG_ADV_SRC + ')$');
  function dirWordHtml(escaped) {
    return String(escaped == null ? '' : escaped).replace(DIR_RE, function (m) {
      return '<mark class="dw ' + (DIR_NEG_TEST.test(m) ? 'neg' : 'pos') + '">' + m + '</mark>';
    });
  }

  function stemHtml(txt, q, hlOn) {
    var s = brkText(String(txt || ''));
    var marks = hlOn && q && q.hl && q.hl.length ? q.hl : null;
    var sgn = hlOn && q ? sgList(q) : [];
    var T = function (x) { return (marks || sgn.length) ? markedHtml(x, marks, sgn) : dirWordHtml(esc(x)); };
    /* 문제은행 지문도 내가 칠하는 표시 구역 (12/17 수진 님 IMG_5133) — 해설(.fb-text)과 키를 나눠 ':b' */
    var umB = (q && q.i) ? ' data-um="' + esc(pnKeyQ(q) + ':b') + '"' : '';
    var p = stemParts(s);
    if (!p) return ('<h2 class="q-text" id="qStem"' + umB + '>' + T(s) + '</h2>').replace(/\u0002/g, '<br>');
    var h = '';
    if (p.lead) h += '<h2 class="q-text"' + umB + '>' + T(p.lead) + '</h2>';
    h += '<div class="q-box"' + ((marks || sgn.length) ? ' id="qStem"' : '') + umB + '>';
    p.items.forEach(function (it) {
      h += '<div class="q-bi"><span class="q-bk">' + esc(it.m) + '</span>' +
        '<span class="q-bt">' + T(it.t) + '</span></div>';
    });
    return (h + '</div>').replace(/\u0002/g, '<br>');
  }

  /* 오답 직후: 이미 그려진 지문을 형광펜 버전으로 갈아 끼운다 */
  function markStemClue(q) {
    if (!q || !((q.hl && q.hl.length) || sgList(q).length)) return;
    var st = document.getElementById('qStem');
    if (!st || !st.parentNode) return;
    var tmp = document.createElement('div');
    tmp.innerHTML = stemHtml(q.q, q, true);
    var neu = tmp.querySelector('#qStem');
    if (neu) st.parentNode.replaceChild(neu, st);
    stemKwPaint(q);   /* 갈아 끼운 지문에도 조건 낱말 ⭕/△ 다시 */
  }

  /* 발문 고정 바(.q-stick-in) — 2026-12-25 (뇌과학 TOP 5 #1): 고정 높이로 ㉠㉡ 중간에서 잘리던 문제 해소
     · 기본은 높이 제한 없이 지문 전체를 보여 준다 (스크롤 0에서는 절대 잘리지 않는다)
     · 지문이 240px을 넘으면 스크롤을 내리기 시작할 때만 6줄쯤으로 압축해 위에 붙게 한다 → ‘지문 펼치기 ▾’로 다시 펼친다
     · 정말 초장문(550px 초과)은 펼쳐 두면 화면에 붙지 않고 그냥 스크롤되며, 늘 ‘지문 접기/펼치기’ 토글이 보인다 */
  var STEM_LONG = 240, STEM_XLONG = 550;
  function qStemLabel() {
    var s = $('#qStick'), t = $('#qStemTg');
    if (!s || !t) return;
    var cap = s.classList.contains('capped');
    t.classList.toggle('hidden', !(cap || s.classList.contains('xlong')));
    t.textContent = cap ? '지문 펼치기 ▾' : '지문 접기 ▴';
    t.setAttribute('aria-expanded', cap ? 'false' : 'true');
  }
  function qStemMask() {
    var el = $('#qStickIn');
    if (el) el.classList.toggle('ov', el.clientHeight > 0 && el.scrollHeight - el.scrollTop > el.clientHeight + 2);
  }
  function qStemCap(on, manual) {
    var s = $('#qStick');
    if (!s || !s.classList.contains('long')) return;
    s.classList.toggle('capped', !!on);
    if (manual != null) s._manual = manual;
    qStemLabel(); qStemMask();
  }
  function qStickFit() {
    var el = $('#qStickIn'), st = $('#qStick'), bd = $('#qBody');
    if (!el || !st) return;
    st.classList.remove('long', 'xlong', 'capped');
    st._manual = '';
    var h = el.scrollHeight;
    if (h > STEM_LONG) st.classList.add('long');
    if (h > STEM_XLONG) st.classList.add('xlong');
    qStemLabel(); qStemMask();
    if (bd && !bd._stemScroll) {
      bd._stemScroll = 1;
      bd.addEventListener('scroll', function () {
        var s2 = $('#qStick'), b2 = $('#qBody');
        if (MINI) return;   /* 미니 모의고사는 접기 버튼이 없으니 자동 압축하지 않는다 */
        if (!s2 || !b2 || !s2.classList.contains('long') || s2.classList.contains('xlong')) return;
        if (s2._manual === 'open') { qStemMask(); return; }
        if (b2.scrollTop > 24 && !s2.classList.contains('capped')) qStemCap(true, null);
      }, { passive: true });
    }
  }

  /* ============================================================
     🖍 내가 칠하는 표시 (v7.3.89 · 수진 님 12/15 "내가 수동으로 형광펜이나 동그라미·세모 칠할 수 있게 해,
        다음에 너나 피클이 볼 때 그거 보고 참고나 수정할 수 있게")
     · 해설(문제은행·오답노트·OX 카드·자료실·미니 모의고사 결과)에서 글자를 길게 눌러 고르면 화면 아래에 칠하기 막대가 뜬다
       빨강 ⭕ · 빨강 밑줄 · 파랑 △ · 파랑 밑줄 · 초록 형광 · 보라 형광 · 지우기
     · 저장: S.um[구역 키] = [{ t 고른 글자, pre·post 앞뒤 12글자(자리 찾기), c 'R'|'B'|'G'|'P'|'-'(지움), sh 'o'|'t'|'u', at 날짜, sent 보냈는지 }]
       - 구역 키는 PN_OX 문항 표와 같은 키: 문제은행 'q:<문항 id>' · 자료실 '<책 id>#<번호>' (예 'cr39#11', 쌍둥이 lib- 문항도 같은 키)
       - 기기(localStorage S)에 저장되고 💾 백업 파일에도 같이 들어간다
     · 그리기: 해설을 다 그린 뒤 그 구역 글자에서 pre+t+post 자리를 찾아 그 글자만 내 표시로 바꾼다.
       겹친 자동 표시는 그 글자만큼만 걷어 내고 바깥 부분은 남긴다 (남은 부분의 ⭕/△는 같은 색 밑줄로). 내 표시가 자동 표시를 이긴다
     · 보내기: 기록 탭 '🖍 내가 칠한 표시' → 슬랙 #업무로 공유(안 되면 복사). 클로드·피클은 그 글을 읽고
       PN_OX 표·q.kw·'낱말@문맥'에 반영하거나, 기준에 안 맞으면 이유를 적어 답한다 (ori/CLAUDE_HANDOVER.md '수동 표시')
     ============================================================ */
  var UM = { sel: null, hideT: null };
  var UM_CLS = { R: 'hl-pos', B: 'hl-neg', G: 'hl-key', P: 'hl-scholar' };
  var UM_NAME = { R: '빨강', B: '파랑', G: '초록', P: '보라' };
  var UM_SHN = { o: '⭕', t: '△', u: '밑줄' };
  var UM_BTNS = [
    ['R', 'o', '<mark class="hl-pos hl-o">가</mark>', '빨강⭕'],
    ['R', 'u', '<mark class="hl-pos hl-u">가</mark>', '빨강 밑줄'],
    ['B', 't', '<mark class="hl-neg hl-t">가</mark>', '파랑△'],
    ['B', 'u', '<mark class="hl-neg hl-u">가</mark>', '파랑 밑줄'],
    ['G', 'u', '<mark class="hl-key">가</mark>', '초록'],
    ['P', 'u', '<mark class="hl-scholar">가</mark>', '보라'],
    ['-', 'u', '🧽', '지우기']
  ];
  function umList(key) { return (S.um && key && S.um[key]) || []; }
  function umText(z) { return z.textContent || ''; }
  /* 저장된 표시가 지금 그 구역 글자의 어디인지 — 앞뒤 글자까지 맞는 자리 → 뒤만 → 앞만 → 바로 앞뒤 4글자.
     낱말만 같은 다른 자리(예: 반대 결론인 다른 보기 줄)에는 칠하지 않는다 — 앞뒤가 하나도 안 맞으면 -1 */
  function umFind(txt, r) {
    var i, pre = r.pre || '', post = r.post || '', p4 = pre.slice(-4), q4 = post.slice(0, 4);
    if (!r.t) return -1;
    if (!pre && !post) return txt.indexOf(r.t);
    i = txt.indexOf(pre + r.t + post); if (i >= 0) return i + pre.length;
    if (post) { i = txt.indexOf(r.t + post); if (i >= 0) return i; }
    if (pre) { i = txt.indexOf(pre + r.t); if (i >= 0) return i + pre.length; }
    if (q4) { i = txt.indexOf(r.t + q4); if (i >= 0) return i; }
    if (p4) { i = txt.indexOf(p4 + r.t); if (i >= 0) return i + p4.length; }
    return -1;
  }
  function umNodes(z) {
    var w = document.createTreeWalker(z, NodeFilter.SHOW_TEXT, null, false), out = [], pos = 0, n;
    while ((n = w.nextNode())) { out.push({ n: n, s: pos, e: pos + n.data.length }); pos += n.data.length; }
    return out;
  }
  /* [s,e) 글자를 cls 표시로 감싼다 — 글자 마디(굵은 글씨 등) 경계를 넘으면 마디마다 */
  function umWrap(z, s, e, cls) {
    if (e <= s) return;
    umNodes(z).forEach(function (x) {
      var a = Math.max(s, x.s), b = Math.min(e, x.e), node = x.n;
      if (a >= b) return;
      if (b < x.e) node.splitText(b - x.s);
      if (a > x.s) node = node.splitText(a - x.s);
      if (!node.data.trim()) return;
      var m = document.createElement('mark');
      m.className = cls;
      node.parentNode.insertBefore(m, node);
      m.appendChild(node);
    });
  }
  /* [s,e)와 겹친 표시를 걷어 낸다 — 겹치지 않은 바깥 부분은 같은 색으로 다시 감싼다 (⭕/△는 밑줄로) */
  function umClear(z, s, e) {
    var nodes = umNodes(z), redo = [];
    $$('mark', z).forEach(function (m) {
      var tn = nodes.filter(function (x) { return m.contains(x.n); });
      if (!tn.length || !m.parentNode) return;
      var ms = tn[0].s, me = tn[tn.length - 1].e;
      if (me <= s || ms >= e) return;
      var cls = String(m.className || '').replace(/\bhl-[ot]\b/, 'hl-u').replace(/\s*\bum\b/, '');
      if (ms < s) redo.push([ms, s, cls]);
      if (me > e) redo.push([e, me, cls]);
      while (m.firstChild) m.parentNode.insertBefore(m.firstChild, m);
      m.parentNode.removeChild(m);
    });
    z.normalize();
    redo.forEach(function (r) { if (r[2]) umWrap(z, r[0], r[1], r[2]); });
  }
  function umCls(r, nx) {
    var c = UM_CLS[r.c] || 'hl-key';
    if (r.c === 'R' || r.c === 'B') c += ' hl-' + (r.sh === 'o' || r.sh === 't' ? r.sh : 'u') + (r.sh === 'o' || r.sh === 't' ? kwSizeCls(r.t, nx) : '');
    return c + ' um';
  }
  function umPut(z, s, r) {
    var e = s + r.t.length;
    umClear(z, s, e);
    if (r.c !== '-') umWrap(z, s, e, umCls(r, umText(z).charAt(e)));
  }
  function umPaintZone(z) {
    if (!z || !z.getAttribute) return;
    var L = umList(z.getAttribute('data-um'));
    L.forEach(function (r) { var s = umFind(umText(z), r); if (s >= 0) umPut(z, s, r); });
  }
  function umPaintAll(root) {
    if (!root || !S.um) return;
    if (root.getAttribute && root.getAttribute('data-um')) umPaintZone(root);
    $$('[data-um]', root).forEach(umPaintZone);
  }
  /* 지금 고른 글자 — 표시할 수 있는 구역([data-um]) 안이고 1~120글자일 때만 */
  function umSelInfo() {
    var sel = window.getSelection && window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
    var rg = sel.getRangeAt(0), raw = rg.toString(), t = raw.trim();
    if (!t || t.length > 120 || /\n/.test(t)) return null;
    var c = rg.commonAncestorContainer, z = c && (c.nodeType === 1 ? c : c.parentNode);
    z = z && z.closest ? z.closest('[data-um]') : null;
    if (!z) return null;
    var pr = document.createRange();
    pr.setStart(z, 0);
    pr.setEnd(rg.startContainer, rg.startOffset);
    var txt = umText(z), s = pr.toString().length + (raw.length - raw.replace(/^\s+/, '').length);
    if (txt.substr(s, t.length) !== t) { s = txt.indexOf(t); if (s < 0) return null; }
    return { z: z, key: z.getAttribute('data-um'), s: s, e: s + t.length, t: t,
      pre: txt.slice(Math.max(0, s - 12), s), post: txt.slice(s + t.length, s + t.length + 12) };
  }
  function umBar() {
    var b = $('#umBar');
    if (b) return b;
    b = document.createElement('div');
    b.id = 'umBar';
    b.className = 'um-bar hidden';
    b.innerHTML = UM_BTNS.map(function (x) {
      return '<button type="button" class="um-b" data-umc="' + x[0] + '" data-umsh="' + x[1] + '"><span class="um-g">' + x[2] + '</span><i>' + x[3] + '</i></button>';
    }).join('') + '<button type="button" class="um-b um-send" data-umsend="1"><span class="um-g">📤</span><i>보내기</i></button>';
    document.body.appendChild(b);
    $$('.um-b', b).forEach(function (btn) {
      btn.onmousedown = function (ev) { ev.preventDefault(); };   /* 컴퓨터에서 누르는 순간 고른 글자가 풀리지 않게 */
      btn.onclick = function () {
        if (btn.getAttribute('data-umsend')) { umBarShow(false); umOpenSheet(); return; }
        umAct(btn.getAttribute('data-umc'), btn.getAttribute('data-umsh'));
      };
    });
    return b;
  }
  function umBarShow(on) {
    var b = umBar();
    b.classList.toggle('hidden', !on);
  }
  function umAct(c, sh) {
    var x = UM.sel;
    if (!x || !x.z || !document.body.contains(x.z)) { toast('칠할 글자를 다시 길게 눌러 골라 주세요'); return; }
    if (!S.um) S.um = {};
    var txt = umText(x.z), L = umList(x.key), had = 0, keep = [];
    /* 겹친 내 표시는 새것으로 바꾼다 — 겹치지 않은 바깥 부분은 따로 남긴다 (화면의 umClear와 똑같이 ⭕/△는 밑줄로) */
    function part(r, a, b) {
      while (a < b && /\s/.test(txt.charAt(a))) a++;
      while (b > a && /\s/.test(txt.charAt(b - 1))) b--;
      if (b <= a) return;
      keep.push({ t: txt.slice(a, b), pre: txt.slice(Math.max(0, a - 12), a), post: txt.slice(b, b + 12), c: r.c,
        sh: (r.sh === 'o' || r.sh === 't') ? 'u' : r.sh, at: r.at, sent: false });
    }
    L.forEach(function (r) {
      var s = umFind(txt, r), e = s + r.t.length;
      if (s < 0 || s >= x.e || e <= x.s) { keep.push(r); return; }
      had++;
      if (s < x.s) part(r, s, x.s);
      if (e > x.e) part(r, x.e, e);
    });
    L = keep;
    if (c === '-' && had) {
      umClear(x.z, x.s, x.e);
      toast('내 표시를 지웠어요 · 다시 열면 원래 표시로 보여요');
    } else {
      var r = { t: x.t, pre: x.pre, post: x.post, c: c, sh: (c === 'R' || c === 'B') ? sh : 'u', at: todayStr(), sent: false };
      L.push(r);
      umPut(x.z, x.s, r);
      toast(c === '-' ? '이 글자의 표시를 뺐어요 · 기록 탭 🖍에서 보내면 클로드·피클이 봐요' : '칠했어요 · 기록 탭 🖍에서 보내면 클로드·피클이 봐요');
    }
    if (L.length) S.um[x.key] = L; else delete S.um[x.key];
    save();
    try { window.getSelection().removeAllRanges(); } catch (e) {}
    UM.sel = null;
    umBarShow(false);
    umBadge();
  }
  function umRows(onlyNew) {
    var out = [], k;
    for (k in (S.um || {})) (S.um[k] || []).forEach(function (r, i) { if (!onlyNew || !r.sent) out.push({ k: k, i: i, r: r }); });
    return out;
  }
  function umWhere(k) {
    var body = /:b$/.test(k);
    if (body) k = k.slice(0, -2);
    return (/^q:/.test(k) ? '문제 ' + k.slice(2) : '자료실 ' + k) + (body ? ' 지문' : '');
  }
  function umDesc(r) { return r.c === '-' ? '표시 빼기' : (UM_NAME[r.c] || '') + ' ' + (r.c === 'R' || r.c === 'B' ? UM_SHN[r.sh] || '밑줄' : '형광'); }
  function umMsg(rows) {
    var lines = ['[수동 표시] ' + todayStr() + ' · ' + rows.length + '개 — 수진 님이 앱에서 직접 칠한 표시예요. 클로드·피클은 참고해서 반영하거나, 기준에 안 맞으면 이유를 적어 주세요.'];
    rows.forEach(function (x) {
      lines.push('• ' + umWhere(x.k) + ' | …' + x.r.pre + '［' + x.r.t + '］' + x.r.post + '… → ' + umDesc(x.r));
    });
    lines.push('```' + JSON.stringify(rows.map(function (x) { return { k: x.k, t: x.r.t, pre: x.r.pre, post: x.r.post, c: x.r.c, sh: x.r.sh, at: x.r.at }; })) + '```');
    return lines.join('\n');
  }
  function umBadge() {
    var n = umRows(false).length, b = $('#umOpen');
    if (b) b.textContent = '🖍 내가 칠한 표시 · ' + n + '개' + (umRows(true).length ? ' (안 보낸 것 ' + umRows(true).length + ')' : '');
  }
  function umCopy(text, done) {
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;left:-9999px;top:0';
      document.body.appendChild(ta); ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) {}
      ta.remove();
      done(ok);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { done(true); }, fallback);
    else fallback();
  }
  function umMarkSent(rows) { rows.forEach(function (x) { x.r.sent = true; }); save(); umBadge(); }
  function umOpenSheet() {
    var all = umRows(false), fresh = umRows(true);
    var h = '<button class="sheet-close" data-close="1">✕</button>' +
      '<div class="sheet-num">클로드·피클에게</div><div class="sheet-title">🖍 내가 칠한 표시</div>' +
      '<div class="sheet-meta">해설 글자를 <b>길게 눌러 고르면</b> 아래에 칠하기 막대가 떠요. 칠한 표시는 이 기기에 저장되고 백업 파일에도 들어가요. ' +
      '<b>슬랙 #업무</b>로 보내면 클로드·피클이 보고 앱 전체에 반영하거나, 기준과 다르면 이유를 알려 드려요.</div>';
    if (!all.length) h += '<p class="note-mini">아직 칠한 표시가 없어요.</p>';
    else {
      h += '<div class="um-list">' + all.map(function (x) {
        return '<div class="um-row' + (x.r.sent ? ' sent' : '') + '"><div class="um-rt"><b>' + esc(umWhere(x.k)) + '</b> · ' + esc(umDesc(x.r)) + (x.r.sent ? ' · 보냄' : '') +
          '<div class="um-ctx">…' + esc(x.r.pre) + '<u>' + esc(x.r.t) + '</u>' + esc(x.r.post) + '…</div></div>' +
          '<button class="um-del" data-umdel="' + esc(x.k) + '|' + x.i + '" aria-label="지우기">🗑</button></div>';
      }).join('') + '</div>' +
        '<div class="cta-row">' +
        '<button class="btn primary" id="umShare">📤 슬랙으로 보내기 · ' + (fresh.length ? '새 ' + fresh.length : '전체 ' + all.length) + '개</button>' +
        '<button class="btn ghost" id="umCopy">📋 복사</button></div>' +
        '<p class="tiny">보내기 화면에서 Slack → #업무를 고르세요. 공유가 안 되면 복사해서 #업무에 붙여 넣어 주세요.</p>' +
        '<button class="btn ghost wide" id="umClearSent">보낸 표시 지우기 (클로드·피클이 반영한 뒤)</button>';
    }
    $('#sheetIn').innerHTML = h;
    $('#sheet').classList.remove('hidden');
    var rows = fresh.length ? fresh : all, msg = umMsg(rows);
    var sh = $('#umShare');
    if (sh) sh.onclick = function () {
      if (navigator.share) {
        navigator.share({ text: msg }).then(function () { umMarkSent(rows); toast('보냈어요 · 클로드·피클이 다음 작업 때 봐요'); umOpenSheet(); }, function () {});
      } else umCopy(msg, function (ok) { if (ok) { umMarkSent(rows); umOpenSheet(); } toast(ok ? '복사했어요 · 슬랙 #업무에 붙여 넣어 주세요' : '복사에 실패했어요'); });
    };
    var cp = $('#umCopy');
    if (cp) cp.onclick = function () { umCopy(msg, function (ok) { if (ok) { umMarkSent(rows); umOpenSheet(); } toast(ok ? '복사했어요 · 슬랙 #업무에 붙여 넣어 주세요' : '복사에 실패했어요'); }); };
    var cs = $('#umClearSent');
    if (cs) cs.onclick = function () {
      if (!confirm('보낸 표시를 이 기기에서 지울까요? 클로드·피클이 앱에 반영한 것은 그대로 보여요.')) return;
      var k;
      for (k in (S.um || {})) { S.um[k] = S.um[k].filter(function (r) { return !r.sent; }); if (!S.um[k].length) delete S.um[k]; }
      save(); umBadge(); umOpenSheet();
    };
    $$('#sheetIn [data-umdel]').forEach(function (b) {
      b.onclick = function () {
        var p = b.getAttribute('data-umdel').split('|'), L = umList(p[0]);
        L.splice(Number(p[1]), 1);
        if (!L.length) delete S.um[p[0]];
        save(); umBadge(); umOpenSheet();
        toast('지웠어요 · 다시 열면 원래 표시로 보여요');
      };
    });
  }
  function umRescan() {
    var info = umSelInfo();
    if (info) { clearTimeout(UM.hideT); UM.sel = info; umBarShow(true); }
    else if (UM.sel) UM.hideT = setTimeout(function () { UM.sel = null; umBarShow(false); }, 1200);
  }
  function umInit() {
    umBar();
    document.addEventListener('selectionchange', function () {
      var info = umSelInfo();
      clearTimeout(UM.hideT);
      if (info) { UM.sel = info; umBarShow(true); }
      else UM.hideT = setTimeout(function () { UM.sel = null; umBarShow(false); }, 1200);
    });
    /* 아이폰: 길게 눌러 고르면 애플 메뉴('복사하기/찾아보기')가 뜨면서 selectionchange 가
       고른 글자가 잡히기 전·풀린 뒤에 오는 경우가 있다 → 손을 뗄 때·오른쪽 버튼·키를 뗄 때 한 번 더 확인한다
       (12/17 수진 님 IMG_5133 "지문을 골라도 칠하기 막대가 안 뜸") */
    ['touchend', 'mouseup', 'keyup'].forEach(function (ev) {
      document.addEventListener(ev, function () { setTimeout(umRescan, 60); }, { passive: true });
    });
    document.addEventListener('contextmenu', function () { setTimeout(umRescan, 0); });
    var ob = $('#umOpen');
    if (ob) ob.onclick = function () { sfx('tap'); umOpenSheet(); };
    umBadge();
  }

  /* ============================================================
     📝 내 메모 (수진 님 12/05 "문제마다 메모하게 해줘")
     · 모든 문제 풀이 화면(1줄 OX · 일반 4지선다 · 모의고사 · 오답 집중)에서 그 문제에만 붙는 메모
     · 키: 원문항 = q.i / 4지선다에서 파생한 1줄 OX = q.i + '#o' + 선지번호 (문장이 달라 메모도 따로)
       → 같은 문제를 어느 모드에서 다시 풀어도 그 모드의 메모가 그대로 불러와지고,
         원문항 메모와 OX 선지 메모가 섞이지 않는다
     · 타자를 치면 잠깐 뒤 기기에 자동 저장(localStorage S.memos)되고 백업 JSON에도 함께 담긴다
     ============================================================ */
  var MEMO_MAX = 600;
  var _memoT = null;
  function memoTxt(k) { var m = S.memos && S.memos[k]; return m ? String(m) : ''; }
  function memoSet(k, v, max) {
    if (!k) return;
    if (!S.memos) S.memos = {};
    v = String(v == null ? '' : v).slice(0, max || MEMO_MAX);
    if (v.trim()) S.memos[k] = v; else delete S.memos[k];
    clearTimeout(_memoT);
    _memoT = setTimeout(save, 300);      /* 타자마다 저장하지 않고 잠깐 쉬면 저장 */
    /* 12/25: 해설 시트 안 '내 메모'가 열려 있는 문제면 시트 안 미리보기도 같이 맞춘다 */
    if (_fbMemoKey && k === _fbMemoKey) { try { fbMemoPaint(); } catch (e) {} }
  }
  function oxMemoKey(it) { return (it && it.q) ? (it.idx != null ? it.q.i + '#o' + it.idx : it.q.i) : ''; }
  /* ---------- ↩ 메모 지우기 되돌리기 (수진 님 12/16 "지우기 잘못 눌러서 쓴 메모가 날아갔다")
     · 지우기 직전 글을 한 건만 보관하고, 그 메모 칸에만 '↩ 되돌리기'를 띄운다
     · 다른 메모를 열거나 그 칸에 새로 타자를 치면 저절로 사라진다 (되돌릴 것이 없을 때는 안 보인다)
     · 되돌리면 저장까지 같이 되고 버튼은 사라진다 */
  var MEMO_UNDO = { k: '', v: '' };
  function memoUndoClear(k) {
    if ((k && MEMO_UNDO.k !== k) || (!k && !MEMO_UNDO.k)) return;
    MEMO_UNDO = { k: '', v: '' };
    memoUndoPaint();
  }
  function memoUndoArm(k, v) {
    MEMO_UNDO = { k: k || '', v: String(v == null ? '' : v) };
    memoUndoPaint();
  }
  function memoUndoPaint() {
    $$('.memo-undo').forEach(function (b) {
      var k = b.getAttribute('data-mu');
      b.classList.toggle('hidden', !(k && MEMO_UNDO.k === k && MEMO_UNDO.v));
    });
    var sh = $('#lrMemoSheetUndo');
    if (sh) sh.classList.toggle('hidden', !(LMS.key && MEMO_UNDO.k === LMS.key && MEMO_UNDO.v));
  }
  function memoUndoPaintInputs(k, v) {
    $$('.qmemo').forEach(function (b) {
      if (b.getAttribute('data-mk') !== k) return;
      var ta = b.querySelector('.qmemo-in');
      if (ta) ta.value = v;
      var xl = b.querySelector('.qmemo-x'), on = !!String(v).trim();
      b.classList.toggle('has', on);
      if (xl) xl.textContent = on ? (b.getAttribute('data-pv') ? memoPreview(v, 34) : '메모 있음 · 고치기') : (b.getAttribute('data-empty') || '눌러서 쓰기');
      var st = b.querySelector('.qmemo-s');
      if (st) st.textContent = on ? '저장됨 ✓' : '자동 저장';
    });
    if (LMS.key === k) {
      var m = $('#lrMemoSheetIn');
      if (m) m.value = v;
      var s = $('#lrMemoSheetS');
      if (s) s.textContent = String(v).trim() ? '저장됨 ✓' : '자동 저장';
    }
    try { lrSolMemoPaint(k, v); } catch (e) { /* 자료실 밖 화면에는 없다 */ }
  }
  function memoUndoDo(k) {
    if (!k || MEMO_UNDO.k !== k || !MEMO_UNDO.v) return;
    var v = MEMO_UNDO.v;
    memoSet(k, v, 3000);
    save();
    memoUndoPaintInputs(k, v);
    MEMO_UNDO = { k: '', v: '' };
    memoUndoPaint();
    toast('메모를 되돌렸어요');
    sfx('ok');
  }
  function memoPreview(v, n) {
    v = String(v || '').replace(/\s+/g, ' ').trim();
    return v.length > n ? v.slice(0, n) + '…' : v;
  }
  function memoBlock(key, o) {
    o = o || {};
    var max = o.max || MEMO_MAX;
    var v = memoTxt(key), has = !!v, open = has && !o.closed;   /* o.closed: 메모가 있어도 접어 둔다 (오답 다시 풀기) */
    var xTxt = has ? (o.closed ? '메모 있음 · 눌러서 보기' : o.pv ? memoPreview(v, o.pv === true ? 34 : o.pv) : '메모 있음 · 고치기') : (o.empty || '눌러서 쓰기');
    return '<div class="qmemo' + (has ? ' has' : '') + (o.cls || '') + '"' + (o.pv ? ' data-pv="1"' : '') + (o.empty ? ' data-empty="' + esc(o.empty) + '"' : '') + ' data-mk="' + esc(key) + '">' +
      '<button class="qmemo-h" type="button" aria-expanded="' + (open ? 'true' : 'false') + '">' +
        '<span class="qmemo-t">📝 ' + (o.title || '내 메모') + '</span>' +
        '<span class="qmemo-x">' + esc(xTxt) + '</span>' +
      '</button>' +
      '<div class="qmemo-b' + (open ? '' : ' hidden') + '">' +
        '<textarea class="qmemo-in" rows="' + (o.rows || 3) + '" maxlength="' + max + '" placeholder="' + esc(o.ph || '이 문제에서 헷갈린 점·암기 팁을 적어 두면 다시 풀 때 그대로 나와요 (자동 저장)') + '">' + esc(v) + '</textarea>' +
        '<div class="qmemo-f"><span class="qmemo-s">' + (has ? '저장됨 ✓' : '자동 저장') + '</span>' +
        '<button class="qmemo-undo memo-undo hidden" type="button" data-mu="' + esc(key) + '" aria-label="지운 메모 되돌리기">↩ 되돌리기</button>' +
        '<button class="qmemo-clr" type="button">지우기</button></div>' +
      '</div></div>';
  }
  /* root 안의 메모 상자를 모두 연결한다 — 프린트 화면은 카드마다 메모가 하나씩 있다 */
  function bindMemo(rootEl) {
    if (!rootEl) return;
    var list;
    if (rootEl.classList && rootEl.classList.contains('qmemo')) list = [rootEl];
    else if (rootEl.querySelectorAll) list = [].slice.call(rootEl.querySelectorAll('.qmemo'));
    else return;
    list.forEach(function (b) { bindMemoBox(b); });
  }
  function bindMemoBox(box) {
    if (!box || box._bound) return;
    box._bound = true;
    var key = box.getAttribute('data-mk');
    var head = box.querySelector('.qmemo-h');
    var body = box.querySelector('.qmemo-b');
    var ta = box.querySelector('.qmemo-in');
    var st = box.querySelector('.qmemo-s');
    var xl = box.querySelector('.qmemo-x');
    var clr = box.querySelector('.qmemo-clr');
    if (!head || !body || !ta) return;
    function grow() { ta.style.height = 'auto'; ta.style.height = Math.max(56, Math.min(180, ta.scrollHeight || 56)) + 'px'; }
    function paint() {
      var on = !!ta.value.trim();
      box.classList.toggle('has', on);
      if (xl) xl.textContent = on ? (box.getAttribute('data-pv') ? memoPreview(ta.value, 34) : '메모 있음 · 고치기') : (box.getAttribute('data-empty') || '눌러서 쓰기');
    }
    head.onclick = function () {
      var willOpen = body.classList.contains('hidden');
      body.classList.toggle('hidden', !willOpen);
      head.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
      if (willOpen) { try { ta.focus(); } catch (e) {} grow(); }
      sfx('tap');
    };
    var memax = Number(ta.getAttribute('maxlength')) || MEMO_MAX;
    ta.addEventListener('input', function () {
      memoUndoClear(key);            /* 새로 타자를 치면 지운 글을 되살릴 자리는 없다 */
      memoSet(key, ta.value, memax);
      paint(); grow();
      if (st) st.textContent = '저장 중…';
      clearTimeout(ta._h);
      ta._h = setTimeout(function () { if (st) st.textContent = ta.value.trim() ? '저장됨 ✓' : '자동 저장'; }, 420);
    });
    ta.addEventListener('blur', function () {
      memoSet(key, ta.value, memax); save();
      if (st) st.textContent = ta.value.trim() ? '저장됨 ✓' : '자동 저장';
    });
    var undo = box.querySelector('.qmemo-undo');
    if (undo) undo.onclick = function (e) { e.preventDefault(); memoUndoDo(key); };
    if (clr) clr.onclick = function () {
      if (!ta.value) return;
      var was = ta.value;
      ta.value = '';
      memoSet(key, '', memax); save();
      paint(); grow();
      if (st) st.textContent = '지웠어요';
      memoUndoArm(key, was);        /* ↩ 되돌리기 — 지운 그 글 그대로 */
      toast('메모를 지웠어요 · ↩ 되돌리기로 복구할 수 있어요');
      sfx('tap');
    };
    grow();
  }

  /* 12/19 ②: 답한 뒤에만 단원명·강좌명·분류 배지 공개 (풀기 전엔 과목명만) */
  function revealQTag(q) {
    var t = $('#qTag');
    if (t) t.textContent = t.getAttribute('data-full') || qTag(q);
    var s = $('#qSrcCls'); if (s) s.classList.remove('hidden');
  }
  function renderQ() {
    closeAiSheet();   /* 12/19: 다른 문항으로 넘어가면 열려·접혀 있던 AI 질문 시트를 닫는다 (대화는 문항별로 저장돼 있음) */
    var it = QS.items[QS.i], q = it.q;
    QS.locked = false; QS.sel = -1; QS.hintUsed = !!it.hintUsed; QS.hintGone = -1; QS.sure = false; QS._skipArm = 0;
    document.body.classList.toggle('boss', !!it.boss);
    $('#qBar').style.width = (QS.i / QS.items.length * 100) + '%';
    $('#qCount').textContent = it.retry ? ('🔁 ' + (QS.i - QS.base + 1) + '/' + (QS.items.length - QS.base)) : ((QS.i + 1) + '/' + (QS.base || QS.items.length));
    var pb = $('#qProg');
    if (pb) { pb.classList.remove('pop'); void pb.offsetWidth; pb.classList.add('pop'); }
    var tag = qTag(q);
    var badge = srcBadge(q);
    var sk = srcKind(q);   /* 12/15 ⑤: 긴 출처 줄은 해설로 보내고, 문제 위에는 짧은 분류 배지만 */
    var subjNm = SUBJ[q.s] ? SUBJ[q.s].name : '';
    var keys = ['A', 'B', 'C', 'D'];
    var h = '';
    if (it.retry) h += '<div class="rq-head"><span class="rq-ico">🔁</span><span><b>아까 틀린 문제 · 다시 한 번</b><i>' + (it.shuf ? '보기 순서를 바꿨어요 — ' : '') + '왜 그게 답인지 떠올리고 골라 보세요</i></span></div>';
    if (QS.pre) h += '<div class="rq-head pre"><span class="rq-ico">🔮</span><span><b>강의 전 미리 풀기 · 틀려도 괜찮아요</b><i>기록에 안 남아요. 먼저 고민해 두면 강의에서 답이 더 잘 들어와요</i></span></div>';
    if (it.boss) h += '<div class="boss-head"><span class="bh-ico">👾</span><span><b>오늘의 보스 문제</b><i>3연속 정답 기념 · 맞히면 +' + BOSS_BONUS + ' P</i></span></div>';
    h += '<div class="q-tags">' + (q.st ? oxStarHtml(q.st) : '') +
      (sk ? '<span class="src-cls ' + sk.k + ' q-srcmini hidden" id="qSrcCls">' + sk.t + '</span>' : '') +
      '<span class="q-tag" id="qTag" data-full="' + esc(tag) + '">' + esc(subjNm) + '</span>' +
      sureRowHtml('qSure') + '</div>' +
      /* v7.3.101 (12/19 수진 님 IMG_5386·5387): 단원·출처 배지는 스크롤되면 올라가고
         문제 발문(과 힌트 버튼)만 위에 붙어 "가장 적절한 것은?"을 계속 보게 한다
         · 12/21 수진 님: 개수형(2개~5개 보기)은 지문을 넓게(q-stick.count-q) · 보기는 2×2(count-opts) */
      '<div class="q-stick' + (fixedOptKind(q) === 'count' ? ' count-q' : '') + '" id="qStick"><div class="q-stick-in" id="qStickIn">' + stemHtml(q.q, q) + '</div>' +
      '<div class="q-stick-btns"><button class="hint-btn q-stem-tg hidden" id="qStemTg" type="button" aria-expanded="true">지문 접기 ▴</button>' +
      '<button class="hint-btn" id="qHint" type="button">💡 힌트</button></div></div>' +
      '<div id="hintBox"></div><div class="opts' + (fixedOptKind(q) === 'count' ? ' count-opts' : '') + '">';
    it.order.forEach(function (oi, idx) {
      h += '<button class="opt" data-i="' + oi + '"><span class="k">' + keys[idx] + '</span><span>' + esc(q.o[oi]) + '</span></button>';
    });
    h += '</div>';
    /* 🤷 잘 모르겠어요 — 1줄 OX와 같은 자리(보기 바로 아래), 누르면 바로 해설 (수진 님 2026-12-05) */
    h += '<button class="btn ghost q-idk" id="qIdk" type="button">🤷 잘 모르겠어요</button>';
    h += memoBlock(q.i, { closed: true });   /* 12/19 ②: 풀기 전엔 메모 접힘('메모 있음 · 눌러서 보기') — 답하면 펼쳐 볼 수 있다 */
    $('#qBody').innerHTML = h;
    $('#qBody').scrollTop = 0;
    qStickFit();
    $('#qFb').classList.add('hidden');
    syncFbMark(q);                      /* 새 문제로 넘어가면 담기 버튼도 그 문제 상태로 */
    bindMemo($('#qBody'));
    $$('#qBody .opt').forEach(function (b) {
      b.onclick = function () { answer(Number(b.getAttribute('data-i')), b); };
    });
    var hb = $('#qHint');
    if (hb) hb.onclick = useHint;
    var stg = $('#qStemTg');
    if (stg) {
      stg.onclick = function (ev) {
        if (ev) { ev.stopPropagation(); ev.preventDefault(); }
        var s2 = $('#qStick'); if (!s2) return;
        if (s2.classList.contains('capped')) qStemCap(false, 'open');
        else qStemCap(true, 'close');
        sfx('tap');
      };
    }
    bindSureToggle('#qSure', function (on) { QS.sure = on; });
    var ib = $('#qIdk');
    if (ib) ib.onclick = answerIdk;
    if (it.hintHtml && it.hintUsed) {
      var hbx = $('#hintBox');
      if (hbx) { hbx.innerHTML = it.hintHtml; hbx.classList.add('show'); }
      if (hb) { hb.disabled = true; hb.textContent = '💡 힌트 확인함'; }
    }
    /* 이미 푼 문제로 돌아온 경우: 그때 고른 보기·정답·해설을 그대로 되살린다 (재채점·P 중복 지급 없음) */
    if (it.resp) restoreAnswer(it, q);
    syncQNav();
  }

  /* ============================================================
     ← 이전 / 다음 →
     · 지나간 문제를 다시 열어 내가 고른 보기·정답·해설을 그대로 본다
     · 되살리기만 하고 answer()를 다시 부르지 않으므로 P·통계가 두 번 쌓이지 않는다
     ============================================================ */
  /* v7.3.99: 🎯 확신해요 토글 — 답하기 전에 켜 두면 맞혔을 때 다음 간격 ×1.5, 틀리면 자동으로 😮 확신 오답(w.conf=1)
     · 매번 누를 필요 없이 기본은 꺼짐 — 선택형 토글이라 부담 없이 쓸 수 있다 */
  function sureRowHtml(id) {
    /* 12/21 수진 님: 매 문항 큰 줄로 뜨는 게 부담 → 태그 줄 오른쪽 작은 칩 하나로 (안내는 title) */
    return '<button class="sure-toggle sure-mini" id="' + id + '" type="button" aria-pressed="false" title="켜고 맞히면 다음 간격 ×1.5 · 틀리면 😮 확신 오답으로 저장">🎯 확신</button>';
  }
  function paintSure(b, on) {
    if (!b) return;
    b.classList.toggle('on', !!on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.textContent = on ? '🎯 확신 ✓' : '🎯 확신';
  }
  function bindSureToggle(sel, set) {
    var b = $(sel);
    if (!b) return;
    b.onclick = function () {
      if (b.disabled) return;
      var on = !b.classList.contains('on');
      paintSure(b, on);
      if (set) set(on);
      sfx('tap');
    };
  }
  function lockSureToggle(sel, on) {
    var b = $(sel);
    if (!b) return;
    b.disabled = true;
    paintSure(b, !!on);
  }
  function restoreAnswer(it, q) {
    var r = it.resp;
    QS.locked = true;
    revealQTag(q);
    var neg = negStmt(q);
    $$('#qBody .opt').forEach(function (b) {
      var i = Number(b.getAttribute('data-i'));
      b.disabled = true;
      if (i === q.a) { b.classList.add('ok'); if (neg) b.classList.add('neg'); }
      else if (i === r.oi) b.classList.add('no');
    });
    var ib = $('#qIdk');
    if (ib) ib.disabled = true;
    lockSureToggle('#qSure', !!r.sure);
    if (!QS.speed) fb(r.right, q, r.gain, r.bonus, !!r.idk, r.oi);
    QS.sel = r.oi;
  }

  /* 🤷 잘 모르겠어요 — 채점하지 않고 바로 해설을 펼친다 (1줄 OX의 '잘 모르겠어요'와 같은 동작)
     · 정답 보기는 초록으로 표시하고, 이 문제는 오답노트에 담아 둔다 */
  function answerIdk() {
    if (!QS || QS.locked) return;
    var it = QS.items[QS.i];
    if (!it || it.resp) return;
    sfx('tap');
    answer(-1, null, true);
  }

  /* ============================================================
     🔖 오답노트 담기 (수진 님 "맞은 문제는 오답노트에 안 들어가서 아쉽")
     · 틀린 문제: c(틀린 횟수)를 쌓는다
     · 맞혔지만 헷갈리는 문제: c:0 · mark:true로 담아 '틀린 횟수'와 구분한다
     · 직접 담은 표시(mark)는 나중에 그 문제를 또 맞혀도 지우지 않는다 — 사용자가 뺄 때만 뺀다
     ============================================================ */
  /* 🔁 오답 간격 반복 (2026-12-03 · 클로드 제안 병합)
     · 틀리면 st(졸업 단계)=0, 다음 복습일(due)=내일
     · 복습일이 된 뒤에 맞히면 한 단계 올라가고 다음 복습은 3일 → 7일 뒤
     · 서로 다른 날 4번(1일·3일·7일·21일 간격) 맞혀야 오답노트에서 '졸업' — 한 번 찍어 맞힌 걸로는 안 빠진다
     · 복습일 전에 맞힌 건 단계에 넣지 않는다(바로 다시 보면 기억이 아니라 잔상이라서)
     · 🤔 헷갈려서 직접 담은 문제(mark)는 졸업해도 목록에 남기고 단계만 처음으로 돌린다 */
  /* 2026-12-07: 21일 단계 추가 — 시험까지 8달이 남아 있어 7일 간격에서 졸업하면 너무 이르다
     (최적 복습 간격은 기억해야 할 기간의 10~20%: Cepeda 2008). 졸업한 뒤에는 누적 복습이 '오래된 것부터' 다시 꺼낸다 */
  /* v7.3.97: 45·90일 장기 단계 추가 — 졸업까지 1·3·7·21·45·90일(6단계). 기존 st 값은 그대로 이어받는다 */
  var SRS_GAP = [1, 3, 7, 21, 45, 90];   // st 0→1: 3일, 1→2: 7일, 2→3: 21일, 3→4: 45일, 4→5: 90일, 5→6: 졸업
  /* 🗓️ 문항별 다음 복습 간격 — 오답노트가 아닌 '맞힌 문제'도 이 간격으로 다시 꺼낸다 (2026-12-10) */
  var QD_GAP = [1, 3, 7, 21, 45, 90];
  /* 🌳·합격 준비도 기준: '간격 두고 2번'(st>=2) → '21일 이상 간격을 두고 맞힘'(st>=4) */
  var MEM_ST = 4;
  function dayGap(a, b) {
    var A = Date.parse(String(a) + 'T00:00:00'), B = Date.parse(String(b) + 'T00:00:00');
    if (isNaN(A) || isNaN(B)) return -1;
    return Math.round((B - A) / 86400000);
  }
  /* 🎯 7일 지연 재시험(리텐션) — '6~10일 전에 본 문항을 오늘 다시 맞혔는가'
     · 이 수치가 있어야 '외워진 것'을 확인할 수 있다. 정답률·연속일로는 암기 효과를 알 수 없다
     · S.qd에는 마지막으로 본 날 하나만 남으므로, 덮어쓰기 직전에 재고 오늘 날짜 칸에 쌓는다 */
  var RET_MIN = 6, RET_MAX = 10;
  function ret7Note(prev, right) {
    if (!prev || !prev[0]) return;
    var g = dayGap(prev[0], todayStr());
    if (g < RET_MIN || g > RET_MAX) return;
    if (!S.ret7 || typeof S.ret7 !== 'object') S.ret7 = {};
    var k = todayStr(), rec = S.ret7[k] || [0, 0];
    rec[0]++; if (right) rec[1]++;
    S.ret7[k] = rec;
    var ks = Object.keys(S.ret7).sort();
    while (ks.length > 90) { delete S.ret7[ks.shift()]; }
  }
  function ret7Stats(days) {
    var out = { n: 0, ok: 0, days: 0, today: null };
    var log = (S.ret7 && typeof S.ret7 === 'object') ? S.ret7 : {};
    var t = todayStr(), from = addDays(t, -(days || 30) + 1);
    Object.keys(log).forEach(function (d) {
      var r = log[d] || [0, 0];
      if (d === t) out.today = [r[0], r[1]];
      if (d < from) return;
      out.n += r[0] || 0; out.ok += r[1] || 0; if (r[0]) out.days++;
    });
    return out;
  }
  /* 🐞 2026-12-06: 예전엔 여기서 addDays(n)를 한 번 더 선언해서 학습 계획표의 addDays(iso, n)를 덮어썼다
     (같은 함수 이름은 뒤에 선언한 쪽만 남는다) → 계획표가 날짜를 못 세서 841강 전부 '못 넣는 강의',
     첫 화면 '오늘의 계획'은 늘 '오늘 몫을 다 했어요'였다. 오답 복습일은 이름을 따로 쓴다 */
  /* v7.3.97: 시험 30일 전부터는 간격을 시험일 앞으로 압축한다 — 모든 문항이 시험 전에 최소 한 번 나오도록 */
  function examCapOn() { var d = dayGap(todayStr(), S.dday || DTARGET); return d > 0 && d <= 30; }
  function examCapDate() { return addDays(S.dday || DTARGET, -1); }
  function srsDay(n) {
    var d = addDays(todayStr(), n);
    if (examCapOn() && d > examCapDate()) d = examCapDate();
    return d;
  }
  function wrongDue(w) {
    if (!w || !w.due) return true;
    if (w.due <= todayStr()) return true;
    if (examCapOn() && w.due > examCapDate()) return true;
    return false;
  }
  /* 📦 오답 복습 하루 상한 (2026-12-06 · 피클·수진 님 합의)
     · 복습일이 된 오답이 한꺼번에 65개씩 뜨면 손대기 싫어진다 → 과목마다 하루 RV_CAP(20)개만 '오늘 복습'으로 묶는다
     · 묶음은 그날 처음 셀 때 정하고 하루 동안 고정한다 (풀 때마다 뒤에서 새로 채워지면 끝이 안 보여서)
     · 고르는 순서: 😮 확신 오답 → 오래된 순(복습일, 없으면 담은 날) → 많이 틀린 순
     · 오늘 한 번이라도 답한 문제는 '푼 것'으로 친다(rvTouch) — 헷갈려서 담은 문제(mark)는 맞혀도 남아 있어서
     · 묶음을 다 풀어도 오답 집중을 다시 누르면 밀린 것부터 이어서 낸다 (더 하고 싶은 날은 막지 않는다) */
  var RV_CAP = 20;
  function rvKey() { return S.mix ? 'mix' : String(S.subj); }
  /* 🏷 오답 원인(why) 가중치 (2026-12-25): 몰라서 → 먼저, 헷갈려서 → 다음, 태그 없음 → 그 다음, 실수 → 뒤 */
  var WHY_W = { unknown: 0, confused: 1, slip: 3 };
  function whyWeight(w) { var k = w && w.why; return (k && WHY_W[k] != null) ? WHY_W[k] : 2; }
  /* 🎯 확신 보정 (2026-12-25): 🎯 확신을 켜고 푼 문제 / 보통으로 푼 문제의 [푼 수, 맞힌 수] */
  function calMark(sure, right) {
    if (!S.cal || typeof S.cal !== 'object') S.cal = { s: [0, 0], n: [0, 0] };
    var a = sure ? S.cal.s : S.cal.n;
    if (!Array.isArray(a)) { a = [0, 0]; if (sure) S.cal.s = a; else S.cal.n = a; }
    a[0]++; if (right) a[1]++;
  }
  function calStats() {
    var c = S.cal || {}, a = Array.isArray(c.s) ? c.s : [0, 0], b = Array.isArray(c.n) ? c.n : [0, 0];
    var sN = a[0] || 0, sO = a[1] || 0, nN = b[0] || 0, nO = b[1] || 0;
    var sPct = sN ? Math.round(sO / sN * 100) : -1, nPct = nN ? Math.round(nO / nN * 100) : -1;
    return { sN: sN, sO: sO, nN: nN, nO: nO, sPct: sPct, nPct: nPct, gap: (sN && nN) ? (sPct - nPct) : null };
  }
  function wrongOrder(a, b) {
    var wa = S.wrong[a.i] || {}, wb = S.wrong[b.i] || {};
    if (!!wb.conf !== !!wa.conf) return wb.conf ? 1 : -1;
    var qa = whyWeight(wa), qb = whyWeight(wb);
    if (qa !== qb) return qa - qb;
    var da = String(wa.due || wa.d || ''), db = String(wb.due || wb.d || '');
    if (da !== db) return da < db ? -1 : 1;
    /* 12/07: 졸업이 21일 단계까지 늘어서 — 같은 날이면 덜 익힌 단계(어제 틀린 것)부터 */
    if ((wa.st || 0) !== (wb.st || 0)) return (wa.st || 0) - (wb.st || 0);
    return (wb.c || 0) - (wa.c || 0);
  }
  function rvDayRec() {
    var t = todayStr();
    if (!S.rvDay || S.rvDay.d !== t) S.rvDay = { d: t, sets: {}, done: {} };
    if (!S.rvDay.sets) S.rvDay.sets = {};
    if (!S.rvDay.done) S.rvDay.done = {};
    return S.rvDay;
  }
  function rvTouch(q) { if (q && q.i != null) rvDayRec().done[q.i] = 1; }
  function rvStatus() {
    var pool = poolWrong() || [], rd = rvDayRec(), k = rvKey();
    var due = pool.filter(function (q) { return wrongDue(S.wrong[q.i]) && !rd.done[q.i]; }).sort(wrongOrder);
    if (!rd.sets[k]) rd.sets[k] = due.slice(0, RV_CAP).map(function (q) { return q.i; });
    var inSet = {};
    rd.sets[k].forEach(function (i) { inSet[i] = 1; });
    var byI = {};
    pool.forEach(function (q) { byI[q.i] = q; });
    var left = rd.sets[k].filter(function (i) { return byI[i] && !rd.done[i]; }).map(function (i) { return byI[i]; }).sort(wrongOrder);
    var over = due.filter(function (q) { return !inSet[q.i]; });
    return { left: left, over: over, total: pool.length, setN: rd.sets[k].length };
  }
  /* 첫 화면 타일·복습 탭 카드에 같은 문구를 쓴다 */
  function rvText(long) {
    var r = rvStatus(), outN = poolWrongOutN();
    var outNote = outN ? ' · 진도 밖 오답 ' + outN + '건' : '';
    if (!r.total) return outN ? ('진도 밖 오답 ' + outN + '건') : '오답 없음';
    var tail = long ? ' (1·3·7·21·45·90일 간격으로 6번 맞히면 졸업)' : '';
    if (r.left.length) return '오늘 복습 ' + r.left.length + (r.over.length ? ' · 오늘 상한 초과 ' + r.over.length : '') + ' · 전체 ' + r.total + outNote + tail;
    if (r.setN) return '오늘 복습 끝 ✓' + (r.over.length ? ' · 오늘 상한 초과 ' + r.over.length + '은 내일 묶음으로' : '') + ' · 전체 ' + r.total + outNote;
    return '오답 ' + r.total + '문제' + outNote + tail;
  }

  /* v7.3.37 (수진 님 12/14 "복습탭 추천순서로 가"): ③을 두문자 5장 → 누적 복습(오래된 것부터)으로 바꿨다.
     복습 탭 '추천 순서' 1·2·3번과 같은 길 — 세 묶음이면 오늘 목표 30문제가 찬다. 아래는 처음 만든 때의 설명
     ▶ 오늘 공부 이어서 (2026-12-06 · 피클·수진 님 합의)
     · 첫 화면 큰 버튼 하나가 ① 오늘 복습 묶음 → ② 오늘 강의 문제 → ③ 두문자 5장(가리고 맞히기) 순서로 이어 준다
       복습일이 된 것부터(간격 반복) → 새 내용 → 마지막에 짧은 인출 연습. 매번 '뭐부터 하지?'를 고르지 않게 한다
     · 기록은 S.flow에 날짜와 함께 — 자정이 지나면 새로 시작
       ①: 오늘 복습 묶음(rvStatus().left)이 비면 ✓ (오답이 없거나 오늘 복습할 게 없어도 ✓)
       ②: '오늘 들은 강의'·강의 문제 세션을 끝까지 풀면 ✓ (흐름 밖에서 풀어도 인정)
       ③: 가린 두문자를 5장 열어 보면 ✓ (두문자 탭에서 스스로 가리고 연 것도 인정)
     · 복습을 건너뛰고 오늘 강의 문제만 풀고 싶을 때를 위해 바로 아래 '…문제만 바로 풀기' 버튼은 그대로 둔다 */
  var FLOW_MN = 5;
  function flowRec() {
    var t = todayStr();
    if (!S.flow || S.flow.d !== t) S.flow = { d: t, s1: 0, s2: 0, s3: 0 };
    return S.flow;
  }
  /* ③ 두문자 흐름에서 지금 화면에 뜨는 카드 수 — 과목에 5장보다 적게 있으면
     그 수만큼만 열면 끝낸다 (5장을 못 채워 ③에서 멈춰 서지 않게 · 2026-12-07) */
  function mnFlowDeck() {
    var all = mnList();
    return MN.scope === 'progress' ? mnProgressItems(all) : all.filter(function (x) { return MN.f === 'all' || x.s === MN.f; });
  }
  function mnFlowNeed() { var n = mnFlowDeck().length; return n ? Math.min(FLOW_MN, n) : 0; }
  function mnFlowNote() {
    return '';   /* v7.3.37: 두문자는 '오늘 공부 이어서' 단계에서 빠졌다 */
    var need = mnFlowNeed(), n = Math.min(flowRec().mn || 0, need || FLOW_MN);
    if (!need || n >= need) return '';
    return '<div class="mn-flow">▶ 오늘 공부 ③ 두문자 <b>' + n + ' / ' + need + '장</b> — ' + need + '장을 떠올리고 열어 보면 오늘 몫 끝</div>';
  }
  function flowSteps() {
    var f = flowRec(), rs = rvStatus();
    /* ① 오답 복습 10문제(wrong 세션 1회)를 끝까지 풀면 ✓ — 남은 묶음은 복습 탭·오답 집중에서 이어 푼다 */
    var s1Done = !rs.left.length || !!f.s1;
    return [
      { k: 'rv', n: '오답 복습' + (!s1Done && rs.left.length ? ' ' + rs.left.length : ''), done: s1Done },
      { k: 'lec', n: '오늘 강의 문제', done: !!f.s2 },
      { k: 'all', n: '누적 복습', done: !!f.s3 }
    ];
  }
  function flowNext() { return flowSteps().filter(function (x) { return !x.done; })[0] || null; }
  function flowGo(k) {
    if (k === 'rv') return startSession('wrong', { flow: 1 });
    if (k === 'lec') return startSession('today', { flow: 1 });
    if (k === 'all') return startSession('all', { flow: 1 });
    if (k === 'mn') {
      /* 이번만 가리기 — 평소 설정(police-mn-hide)은 건드리지 않는다 */
      MN.hide = true; MN.shown = {}; MN.edit = ''; MN.form = false;
      openMemo('mn');
      /* 가린 카드가 바로 보이게 안내 줄까지 내려 준다 — 위에 붙는 헤더·과목 탭·강좌 탭 높이만큼은 띄운다 */
      setTimeout(function () {
        var n = $('.mn-flow'); if (!n) return;
        var top = 0;
        ['header.top', '#subtabs', '.curritabs'].forEach(function (sel) {
          var e = $(sel); if (e && e.offsetParent) top = Math.max(top, e.getBoundingClientRect().bottom);
        });
        window.scrollTo({ top: Math.max(0, n.getBoundingClientRect().top + window.scrollY - top - 8) });
      }, 80);
      return;
    }
    startSession('all');
  }
  function flowMnSeen() {
    return;   /* v7.3.37: 두문자 단계 없음 */
    var f = flowRec(), need = mnFlowNeed() || FLOW_MN;
    if ((f.mn || 0) >= need) return;
    f.mn = (f.mn || 0) + 1; save();
    if (f.mn >= need) { toast('🎉 오늘 공부 3단계 끝! 수고했어요'); confetti(50); }
  }

  function addWrong(q) {
    rvTouch(q);
    var w = S.wrong[q.i] || { c: 0 };
    var nextSt = Math.max(0, (w.st || 0) - 2);
    /* 12/19: 오답은 다음 날 바로 다시 — 단계를 내려도 복습일이 7~21일 뒤로 밀리지 않게 1일 고정 */
    var o = { c: (w.c || 0) + 1, d: todayStr(), st: nextSt, due: srsDay(1) };
    if (w.mark) o.mark = true;
    if (o.c >= 3) o.rep = 1;   /* v7.3.97: 같은 문항 3회 이상 오답 → 우선 복습·간격 절반 */
    if (w.conf) o.conf = 1;   /* 😮 확신 오답 표시는 졸업할 때까지 남긴다 */
    if (w.why) o.why = w.why;   /* 🏷 오답 원인 태그(몰라서·헷갈려서·실수)는 또 틀려도 남긴다 */
    S.wrong[q.i] = o;
    /* 🩹 지텔프 문항을 틀리면 그 문항의 💡 3초 컷 공식이 암기장 맨 위에 쌓인다 (미니 모의고사도 같은 길) */
    if (q.s === 'gtelp' && gbookAdd(q)) gbNotify();
    return o;
  }
  /* 맞혔을 때 — 'grad'(졸업) / 'step'(한 단계 올라감) / 'wait'(아직 복습일 전) / ''(직접 담은 문제) */
  function clearWrongOnRight(q, hint) {
    rvTouch(q);
    var w = S.wrong[q.i];
    if (!w) return '';
    if (w.mark && !w.c) return '';     /* 헷갈려서 직접 담은 문제는 맞혀도 남긴다 */
    if (!wrongDue(w) || w.okd === todayStr()) return 'wait';   /* 복습일 전·같은 날 두 번째 정답은 단계에 안 넣는다 */
    if (hint) {
      /* v7.3.97: 힌트 사용 후 정답 → 단계 상승 없음, 다음 간격 절반 */
      var hg = Math.max(1, Math.round(SRS_GAP[Math.min(w.st || 0, SRS_GAP.length - 1)] / 2));
      w.okd = todayStr(); w.due = srsDay(hg);
      return 'hint';
    }
    w.st = (w.st || 0) + 1;
    w.okd = todayStr();
    if (w.st >= SRS_GAP.length) {
      if (w.mark) { w.c = 0; w.st = 0; w.due = ''; return 'grad'; }
      delete S.wrong[q.i];
      return 'grad';
    }
    var gapN = SRS_GAP[w.st];
    if (w.conf || (w.c || 0) >= 3) gapN = Math.max(1, Math.round(gapN / 2));   /* 확신 오답·반복 오답은 간격 절반 */
    w.due = srsDay(gapN);
    return 'step';
  }
  function mmdd(s) { return s ? String(s).slice(5).replace('-', '/') : ''; }
  function srsNote(q, r) {
    if (r === 'grad') return '🎓 오답 졸업! 서로 다른 날 ' + SRS_GAP.length + '번 맞혔어요';
    var w = S.wrong[q.i];
    if (r === 'hint') return '💡 힌트를 본 뒤 맞혔어요 · 단계는 그대로, 다음 복습 ' + mmdd(w && w.due) + '예요';
    /* 수진 님 12/04: 복습일 전에 맞히면 왜 안 세는지 화면에서 바로 알려 준다 */
    if (r === 'wait') {
      var d0 = w && w.due ? mmdd(w.due) : '';
      return '📅 정복 횟수는 ' + (d0 ? d0 + ' 복습일' : '다음 복습일') + '부터 세요 (' + ((w && w.st) || 0) + '/' + SRS_GAP.length + ')';
    }
    if (r === 'step' && w) return '🩹 정복 ' + w.st + '/' + SRS_GAP.length + ' · 다음 복습 ' + mmdd(w.due) + ' · ' + (SRS_GAP.length - w.st) + '번 더 맞히면 졸업';
    return '';
  }
  /* 오답노트 목록의 단계 표시 — '🔁 복습 1/3' 또는 다음 복습 날짜 */
  function srsTag(w) {
    if (!w) return '';
    if (w.st) return ' · 🔁 복습 ' + Math.min(SRS_GAP.length, w.st) + '/' + SRS_GAP.length;
    if (w.due) return ' · 📅 ' + String(w.due).slice(5).replace('-', '/') + ' 복습';
    return '';
  }
  function syncFbMark(q) {
    var b = $('#fbMark');
    if (!b || !q) return;
    var on = !!S.wrong[q.i];
    b.classList.toggle('on', on);
    b.textContent = on ? '✅ 오답노트 담김' : '🔖 오답노트 담기';
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.setAttribute('data-i', String(q.i));
  }
  /* 🎲 찍어서 맞힘 · 😮 확신했는데 틀림 — 답한 뒤 한 번 눌러 '기억 상태'를 알려 주는 버튼 (2026-12-06 암기 재점검)
     · 찍어서 맞힌 문제: 맞힌 걸로 치지 않고 오답노트에 넣어 내일 다시 낸다 (운으로 맞힌 건 기억이 아니라서)
     · 확신했는데 틀린 문제: 오답 복습에서 맨 앞에 낸다. 확신 오답은 해설을 보면 바로는 잘 고쳐지지만
       며칠 지나면 원래 오답이 되살아나기 쉽다 (Butterfield·Metcalfe 2001 · Butler·Fazio·Marsh 2011)
     · 누른 걸 다시 누르면 처음 상태로 되돌린다 */
  function paintSelfChip(b, q) {
    if (!b || !q) return;
    var ok = b.getAttribute('data-ok') === '1', w = S.wrong[q.i];
    var on = ok ? !!(w && w.guess) : !!(w && w.conf);
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.textContent = ok ? (on ? '🎲 찍은 문제 · 내일 다시' : '🎲 찍어서 맞혔어요')
      : (on ? '😮 확신 오답 ✓' : '😮 확신 오답');
    b.setAttribute('aria-label', ok ? '찍어서 맞힌 문제로 표시' : '확신했는데 틀린 문제로 표시 — 오답 복습에서 먼저 내요');
  }
  function setupSelfChip(b, q, ok, idk, after) {
    if (!b) return;
    var par = b.parentNode;
    if (!q || idk || String(q.s) === 'gtelp' || (QS && (QS.pre || (QS.items && QS.items[QS.i] && QS.items[QS.i].retry)))) { b.classList.add('hidden'); b.onclick = null; if (par) par.classList.remove('has-self'); return; }
    b.classList.remove('hidden');
    if (par) par.classList.add('has-self');
    b.setAttribute('data-ok', ok ? '1' : '0');
    var snap = S.wrong[q.i] ? JSON.parse(JSON.stringify(S.wrong[q.i])) : null;
    paintSelfChip(b, q);
    b.onclick = function () {
      var w = S.wrong[q.i];
      if (ok) {
        if (w && w.guess) {
          if (snap && !snap.guess) S.wrong[q.i] = snap; else delete S.wrong[q.i];
          toast('찍은 문제 표시를 뺐어요');
        } else {
          var o = { c: (w && w.c) || 0, d: todayStr(), st: 0, due: srsDay(SRS_GAP[0]), guess: 1 };
          if (w && w.mark) o.mark = true;
          if (w && w.conf) o.conf = 1;
          if (w && w.why) o.why = w.why;
          S.wrong[q.i] = o;
          toast('🎲 운으로 맞힌 건 기억이 아니라서 내일 다시 낼게요');
        }
      } else {
        if (!w) { w = addWrong(q); }
        if (w.conf) { delete w.conf; toast('확신 오답 표시를 뺐어요'); }
        else { w.conf = 1; toast('😮 확신 오답은 며칠 뒤 되살아나기 쉬워요 · 복습 때 먼저 낼게요'); }
      }
      save();
      paintSelfChip(b, q);
      if (after) after();
      renderStats(); renderReview(); renderDash();
      sfx('tap');
    };
  }
  /* ============================================================
     🏷 오답 원인 태그 (12/20 2순위) — 몰라서 / 헷갈려서 / 실수
     · S.wrong[q.i].why 에 저장 (unknown / confused / slip)
     · 원인마다 처방이 달라 한 줄 안내를 같이 보여 준다
     · 오답 시트(fb)·1줄 OX 오답·범위 모의 결과에서 한 번 탭으로 붙인다
     ============================================================ */
  var WHY_OPTS = [
    { k: 'unknown', l: '몰라서', tip: '해설·강의 다시 보기' },
    { k: 'confused', l: '헷갈려서', tip: '비교·대비로 짚어 보기' },
    { k: 'slip', l: '실수', tip: '지문 꼼꼼히 읽기' }
  ];
  function whyOpt(k) { for (var i = 0; i < WHY_OPTS.length; i++) if (WHY_OPTS[i].k === k) return WHY_OPTS[i]; return null; }
  function whyLabel(k) { var o = whyOpt(k); return o ? o.l : ''; }
  function whyOf(q) { var w = q && S.wrong && S.wrong[q.i]; return (w && w.why) || ''; }
  function whyInnerHtml(q) {
    var cur = whyOf(q), op = whyOpt(cur);
    return '<span class="why-q">왜 틀렸나요?</span>' +
      '<div class="why-chips">' + WHY_OPTS.map(function (o) {
        var on = cur === o.k;
        return '<button type="button" class="why-chip' + (on ? ' on' : '') + '" data-why="' + o.k + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + esc(o.l) + '</button>';
      }).join('') + '</div>' +
      '<div class="why-tip' + (op ? '' : ' hidden') + '">' + (op ? esc(op.l + ' → ' + op.tip) : '') + '</div>';
  }
  function whyBoxHtml(q) { return '<div class="why-box" data-why-i="' + esc(q.i) + '">' + whyInnerHtml(q) + '</div>'; }
  function paintWhy(root, q) {
    if (!root || !q) return;
    var cur = whyOf(q), op = whyOpt(cur);
    $$('.why-chip', root).forEach(function (b) {
      var on = b.getAttribute('data-why') === cur;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var tip = root.querySelector('.why-tip');
    if (tip) { tip.textContent = op ? (op.l + ' → ' + op.tip) : ''; tip.classList.toggle('hidden', !op); }
  }
  function bindWhy(root, q, after) {
    if (!root || !q) return;
    $$('.why-chip', root).forEach(function (b) {
      b.onclick = function (ev) {
        if (ev) { ev.preventDefault(); ev.stopPropagation(); }
        var k = b.getAttribute('data-why'), w = S.wrong[q.i];
        if (!w) return;
        if (w.why === k) delete w.why; else w.why = k;
        save(); paintWhy(root, q); sfx('tap');
        if (after) after(k);
      };
    });
    paintWhy(root, q);
  }
  function bindWhyBoxes(root, resolve) {
    if (!root) return;
    $$('.why-box[data-why-i]', root).forEach(function (box) {
      var q = resolve ? resolve(box.getAttribute('data-why-i')) : null;
      if (q) bindWhy(box, q);
    });
  }
  function toggleFbMark() {
    if (!QS || !QS.items) return;
    var it = QS.items[QS.i], q = it && it.q;
    if (!q) return;
    if (S.wrong[q.i]) {
      delete S.wrong[q.i];
      toast('오답노트에서 뺐어요');
    } else {
      S.wrong[q.i] = { c: 0, d: todayStr(), mark: true };
      toast('오답노트에 담았어요 · 헷갈린 문제는 맞혀도 다시 볼 수 있어요');
    }
    save();
    syncFbMark(q);
    paintSelfChip($('#fbSelf'), q);
    renderStats(); renderReview(); renderDash();
    sfx('tap');
  }

  function syncQNav() {
    var p = $('#qPrev'), n = $('#qNext');
    if (MINI && !MINI.over) {
      if (p) p.disabled = MINI.i <= 0;
      if (n) n.disabled = MINI.i + 1 >= MINI.items.length;
    } else {
      if (p) p.disabled = !(QS && QS.i > 0 && !QS.finished && !QS.speed);
      if (n) n.disabled = !(QS && QS.i + 1 < QS.items.length && !QS.finished && !QS.speed);
    }
    /* 화면 맨 아래 2분할 이전/다음 — 1줄 OX와 같은 자리·같은 모양 */
    var p2 = $('#qPrev2'), n2 = $('#qNext2'), foot = $('#qFoot');
    var miniOn = !!(MINI && !MINI.over);
    if (foot) foot.style.display = miniOn ? 'none' : '';
    if (miniOn) {
      if (p2) p2.disabled = MINI.i <= 0;
      if (n2) { n2.disabled = MINI.i + 1 >= MINI.items.length; n2.textContent = '다음 문제 →'; n2.classList.remove('skip'); }
    } else {
      if (p2) p2.disabled = !(QS && QS.i > 0 && !QS.finished && !QS.speed);
      if (n2) {
        n2.disabled = !(QS && !QS.finished && !QS.speed);
        /* 12/25 (재검토 2/2 TOP 11): 답하기 전에는 '건너뛰기 →'로 흐리게 — 실수로 무경고 건너뛰지 않게 */
        var needAns = !!(QS && !QS.finished && !QS.speed && !QS.locked);
        n2.classList.toggle('skip', needAns);
        n2.textContent = needAns ? '건너뛰기 →' : ((QS && QS.i + 1 >= QS.items.length) ? (retryCands().length ? '🔁 틀린 문제 다시 →' : QS.pre ? '예습 끝 →' : '결과 보기 →') : '다음 문제 →');
      }
    }
    var f = $('#fbPrev');
    if (f) f.style.display = (QS && QS.i > 0 && !QS.speed) ? '' : 'none';
  }

  function goPrev() {
    if (MINI && !MINI.over) { miniGo(-1); return; }
    if (!QS || QS.finished || QS.speed || QS.i <= 0) return;
    clearTimeout(QS._t);
    $('#qFb').classList.add('hidden');
    QS.i--;
    renderQ();
    sfx('tap');
  }

  function goNext() {
    if (MINI && !MINI.over) { miniGo(1); return; }
    if (!QS || QS.finished || QS.speed || QS.i + 1 >= QS.items.length) return;
    clearTimeout(QS._t);
    $('#qFb').classList.add('hidden');
    QS.i++;
    renderQ();
    sfx('tap');
  }

  /* ============================================================
     💡 진짜 힌트권 (30 P)
     · 보기 지우기가 아니라 '어디를 봐야 하는지' 알려주는 힌트 카드를 띄운다
     · 지텔프: 문항의 G-POINT 번호 + 그 포인트의 조건·공식
     · 경찰 과목: data.js의 문항별 hint(쟁점 한 줄). 없으면 아래 생성기가
       단원·법조문·조문번호만 뽑아 정답은 노출하지 않고 쟁점을 짚어 준다
     · 한 문제당 1회 · 사용 시 차감은 한 번만
     ============================================================ */
  var HINT_SUBJ_ICO = { crim: '⚖️', pol: '🚔', cri: '🧠' };

  /* G-POINT 암기표에서 해당 번호의 [번호, 조건, 공식] 행 찾기 */
  function gpRow(n) {
    for (var i = 0; i < GP_TABLE.length; i++) {
      var rows = GP_TABLE[i].rows || [];
      for (var j = 0; j < rows.length; j++) if (Number(rows[j][0]) === Number(n)) return rows[j];
    }
    return null;
  }

  /* 문항 해설 첫머리 [최신 교재 G-POINT 19 · to부정사 암기 표현 (목적보어·be pp·그 외)]
     → 이 문항이 실제로 묻는 표현(base·spec)을 꺼낸다 */
  function gpSpec(q) {
    var m = String(q.e || '').match(/^\[([^\]]*)\]/);
    if (!m) return null;
    var s = m[1].replace(/^.*?G-POINT\s*\d+\s*·\s*/, '').replace(/^최신 교재\s*/, '');
    var parts = s.split(' · ');
    return { base: (parts[0] || '').trim(), spec: (parts[1] || '').trim() };
  }

  /* 지텔프 힌트: 이 문항의 G-POINT + 그 문항이 실제로 묻는 표현 + 짧은 구분점
     · 문항별 hint가 있으면 그것을 쓴다 (조건 목록이 문항과 어긋나 보이던 문제 해결)
     · 없으면 해설의 표현(spec) → G-POINT 암기표 행 순으로 떨어뜨린다 */
  function gpHint(q) {
    var c = COURSE[q.c];
    var sp = gpSpec(q) || {};
    var name = sp.base || ((c && c.lec && c.lec[q.gp - 1] && c.lec[q.gp - 1].t) ? c.lec[q.gp - 1].t : '');
    /* 문제 푸는 중에는 G-POINT 번호를 보여 주지 않는다(수진 님 규칙) — 포인트 이름만 */
    var kicker = '📘 문법 포인트' + (name ? ' · ' + name : '');
    var main = q.hint || '';
    if (!main && sp.spec) main = sp.spec + ' 구문이 이 문항의 포인트예요.';
    if (!main) {
      var row = gpRow(q.gp);
      main = row ? ('조건: ' + row[1] + ' → 공식: ' + row[2]) : '';
    }
    return { k: kicker, t: main, s: '' };
  }

  /* 힌트 필드가 없는 문항용 생성기: 단원 + 법조문·조문번호만 뽑아 쟁점을 짚는다 */
  function autoHint(q) {
    var text = String(q.q || '') + ' ' + (q.o || []).join(' ');
    var laws = [], arts = [];
    (text.match(/[「『][^」』]{2,26}[」』]/g) || []).forEach(function (x) {
      var v = x.replace(/[「」『』]/g, '');
      if (laws.indexOf(v) < 0) laws.push(v);
    });
    (text.match(/제\s?\d+조(?:의\s?\d+)?/g) || []).forEach(function (x) {
      var v = x.replace(/\s+/g, '');
      if (arts.indexOf(v) < 0) arts.push(v);
    });
    var unit = qUnitName(q) || '';
    var bits = [];
    if (laws.length) bits.push('「' + laws.slice(0, 2).join('」·「') + '」');
    if (arts.length) bits.push(arts.slice(0, 4).join('·'));
    var main = '';
    if (bits.length) main = bits.join(' ') + ' 조문의 요건·주체·숫자를 먼저 대조하세요.';
    var sub;
    if ((q.o || []).length === 2) sub = '문장에서 주체·수치·결론이 바뀐 부분을 찾아보세요.';
    else sub = '①~④ 중 법조문·판례의 결론과 어긋나는 진술 하나가 정답이에요. 숫자와 주체부터 확인하세요.';
    return { k: (HINT_SUBJ_ICO[q.s] || '🎯') + ' 쟁점 힌트' + (unit ? ' · ' + unit : ''), t: main, s: sub };
  }

  /* 문항에 맞는 힌트 카드 내용 만들기 */
  function hintFor(q) {
    var h;
    if (q.gp) h = gpHint(q);
    else if (q.hint) h = { k: (HINT_SUBJ_ICO[q.s] || '🎯') + ' 쟁점 힌트' + (qUnitName(q) ? ' · ' + qUnitName(q) : ''), t: q.hint, s: '' };
    else h = autoHint(q);
    if (!h.t) h = autoHint(q);
    return h;
  }

  function useHint() {
    if (!QS || QS.locked || QS.hintUsed) return;
    var it = QS.items[QS.i], q = it.q;
    QS.hintUsed = true;   /* 🎮 12/07 포인트를 없애면서 힌트는 무료 — 대신 한 문제에 한 번 */
    showHintCard(it, q);
  }

  /* 힌트 카드를 띄우고 그 문항에 사용 기록을 남긴다 — 일반 문제·미니 모의고사 공용 */
  function showHintCard(it, q) {
    it.hintUsed = true;
    var h = hintFor(q);
    var box = $('#hintBox');
    if (box) {
      box.innerHTML = '<div class="hint-card">' +
        '<div class="hint-top"><span class="hint-ico">💡</span><b>' + esc(h.k) + '</b></div>' +
        (h.t ? '<p class="hint-main">' + esc(h.t) + '</p>' : '') +
        (h.s ? '<p class="hint-sub">' + esc(h.s) + '</p>' : '') +
        '</div>';
      box.classList.add('show');
      it.hintHtml = box.innerHTML;
      /* 힌트를 열면 상단 배지가 반쯤 잘린 채로 남지 않게 스크롤을 정리한다 */
      var bd = $('#qBody');
      if (bd) {
        bd.scrollTop = 0;                       // 상단 배지가 반쯤 잘린 자리로 남지 않게 맨 위부터
        var br = bd.getBoundingClientRect(), cr = box.getBoundingClientRect();
        if (cr.top > br.bottom - 8) {           // 카드가 화면 아래로 완전히 밀렸으면 카드 위쪽부터 보이게
          var maxS = bd.scrollHeight - bd.clientHeight;
          bd.scrollTop = Math.min(maxS, bd.scrollTop + (cr.top - br.top) - 8);
        }
      }
    }
    toast('힌트를 확인했어요');
    sfx('tap');
    var hb = $('#qHint');
    if (hb) { hb.disabled = true; hb.textContent = '💡 힌트 확인함'; }
  }

  function setCombo(n, bonus) {
    var el = $('#qCombo'); if (!el) return;
    el.innerHTML = '🔥 <b>' + n + '</b> COMBO' + (bonus ? ' <i>+' + bonus + 'P</i>' : '');
    el.className = 'combo' + (n >= 5 ? ' lv3' : n >= 3 ? ' lv2' : n >= 2 ? ' lv1' : '');
    if (n > 1) {
      el.classList.add('hot');
      setTimeout(function () { el.classList.remove('hot'); }, 380);
    }
  }

  function comboBanner(txt, big) {
    var el = $('#comboBanner');
    el.textContent = txt;
    el.className = 'combo-banner' + (big ? ' big' : '');
    el.classList.remove('hidden');
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = '';
    clearTimeout(el._h);
    el._h = setTimeout(function () { el.classList.add('hidden'); }, 1400);
  }

  /* 🔁 다시 풀기 · 🔮 예습 문제 채점 — 화면(정답 표시·해설)만 보여 주고 기록은 남기지 않는다
     (오답노트·간격 복습·오늘 목표·정답률·단원 통계는 첫 답으로만 / 예습은 아예 안 남겨서 강의 뒤 새 문제로 다시 나온다) */
  function answerFree(oi, btn, idk) {
    var it = QS.items[QS.i], q = it.q;
    QS.locked = true;
    revealQTag(q);
    var right = !idk && oi === q.a, neg = negStmt(q);
    $$('#qBody .opt').forEach(function (b) {
      var i = Number(b.getAttribute('data-i'));
      b.disabled = true;
      if (i === q.a && q.fx !== '-') { b.classList.add('ok'); if (neg) b.classList.add('neg'); }
    });
    var idkBtn = $('#qIdk');
    if (idkBtn) idkBtn.disabled = true;
    if (!right && btn && q.fx !== '-') btn.classList.add('no');
    if (it.retry) { QS.rTot++; if (right) QS.rOk++; }
    if (right) { sfx('ok'); if (it.retry) confetti(18); }
    else { sfx('no'); if (!QS.pre) markStemClue(q); }
    stemKwPaint(q);
    it.resp = { oi: idk ? -1 : oi, right: right, gain: 0, bonus: 0, idk: !!idk };
    fb(right, q, 0, 0, !!idk, oi);
    syncQNav();
  }
  /* 🔁 세션 끝 '틀린 문제 다시 한 번' (v5 · 연속 재학습) — 끝내기 전에 이번에 틀린 문제를 보기 순서를 바꿔 한 번 더.
     · 스피드·G-POINT 묶음·시험지 순서 고정(회차 기출)·예습은 제외, 한 세션에 한 바퀴, 최대 10문제 */
  function retryOn() { return !!QS && !QS.retried && !QS.pre && !QS.speed && QS.mode !== 'gp' && !(QS.opt && QS.opt.keepOrder); }
  function retryCands() {
    if (!retryOn()) return [];
    var seen = {}, out = [];
    QS.items.forEach(function (it) {
      if (it.retry || seen[it.q.i] || QS.wrongIds.indexOf(it.q.i) < 0) return;
      if (it.resp && it.resp.idk) return;   /* v7.3.97: 잘 모르겠어요 → 같은 날 재출제하지 않고 다음 날 인출로 확인 */
      seen[it.q.i] = 1; out.push(it);
    });
    return out.slice(0, 10);
  }
  function addRetryRound() {
    var cs = retryCands();
    QS.retried = true;
    if (!cs.length) return false;
    QS.base = QS.items.length;
    cs.forEach(function (it) {
      var o = optOrder(it.q);
      for (var k = 0; k < 4 && o.join(',') === it.order.join(','); k++) o = optOrder(it.q);
      QS.items.push({ q: it.q, order: o, retry: true, shuf: o.join(',') !== it.order.join(',') });
    });
    toast('🔁 아까 틀린 ' + cs.length + '문제 — 끝내기 전에 한 번 더!');
    return true;
  }
  function answer(oi, btn, idk) {
    if (QS.locked) return;
    var it = QS.items[QS.i], q = it.q;
    if (it.resp) return;                 /* 이미 푼 문제는 다시 채점하지 않는다 */
    /* 12/14: 출제 오류·정답 없음 문항(fx '-')은 채점 기록을 남기지 않는다 — 오답노트·간격 복습에 넣으면
       외울 정답이 없는 문제를 1·3·7·21일마다 다시 풀게 된다. 예전에 담긴 것도 여기서 빼 준다(직접 담은 🤔는 둔다) */
    if (q.fx === '-') {
      var w0 = S.wrong && S.wrong[q.i];
      if (w0 && !w0.mark) delete S.wrong[q.i];
      if (S.qd && S.qd[q.i]) delete S.qd[q.i];
      save();
      return answerFree(oi, btn, idk);
    }
    if (it.retry || QS.pre) return answerFree(oi, btn, idk);
    QS.locked = true;
    revealQTag(q);
    var neg = negStmt(q);
    var right = !idk && oi === q.a;
    $$('#qBody .opt').forEach(function (b) {
      var i = Number(b.getAttribute('data-i'));
      b.disabled = true;
      if (i === q.a) {
        b.classList.add('ok');
        /* 부정문이면 '이게 정답이지만 틀린 문장'이라고 보기 자체에도 표시 (수진 님 IMG_4125) */
        if (neg) b.classList.add('neg');
      }
    });
    var idkBtn = $('#qIdk');
    if (idkBtn) idkBtn.disabled = true;
    if (!right && btn) btn.classList.add('no');
    stemKwPaint(q);   /* v7.3.11 답한 뒤 지문의 조건 낱말 ⭕/△ */
    /* 오늘 루틴: 오답 복습은 1단계, 진도 문제는 2단계로 센다 */
    routineAdd(QS.mode === 'wrong' ? 'w' : (QS.mode === 'all' || QS.mode === 'today' || QS.mode === 'lecture' || QS.mode === 'gp') ? 'p' : '');
    var day = dayRec();
    S.ans++; day.ans = (day.ans || 0) + 1;
    /* 🔥 과목별 마지막 학습일 — 한 과목만 파고들 때 다른 과목이 식는 걸 첫 화면에 보여 준다 */
    if (q.s) S.lastSubj[q.s] = todayStr();
    var treeBefore = memTier(q) === 3;   /* v7.3.3: 🌳 기준이 S.qd 단계라 qdMark 전에 본다 */
    var hintNow = !!(it.hintUsed || QS.hintUsed);
    var sureNow = !!QS.sure && !idk;
    if (!idk && !QS.speed) calMark(sureNow, right);   /* 🎯 확신 보정 — 확신/보통 정답률 (12/25) */
    lockSureToggle('#qSure', sureNow);
    qdMark(q, right, { hint: hintNow, sure: sureNow });
    // 단원별 정답 집계
    var uk = qUnitKey(q);
    var u = S.unit[uk] || (S.unit[uk] = { a: 0, ok: 0 });
    u.a++;
    var nk = q.gp ? (q.c + ':gp' + q.gp) : (q.c + ':u' + q.u);
    var nd = S.node[nk] || (S.node[nk] = { a: 0, ok: 0 });
    nd.a++;
    if (right) {
      S.ok++; day.ok = (day.ok || 0) + 1; u.ok++; nd.ok++;
      var wasTree = treeBefore;
      S.qok[q.i] = (S.qok[q.i] || 0) + 1;
      QS.ok++; QS.combo++; QS.maxCombo = Math.max(QS.maxCombo, QS.combo);
      var gain = 10 + Math.min(10, (QS.combo - 1) * 2);
      var bonus = 0;
      if (QS.combo === 2) bonus = 2;
      else if (QS.combo === 3) bonus = 5;
      else if (QS.combo === 5) bonus = 10;
      else if (QS.combo > 5 && QS.combo % 5 === 0) bonus = 10;
      var total = (gain + bonus) * (QS.xpMult || 1);
      QS.xp += total; S.xp += total; day.xp = (day.xp || 0) + total;
      var srsRes = clearWrongOnRight(q, hintNow);
      if (!wasTree && memTier(q) === 3) QS.grew = (QS.grew || 0) + 1;   /* 🌳 이번에 뿌리내린 기억 */
      /* 오답노트 문항이면 '졸업까지 몇 번 더 · 다음 복습 N일 뒤'를 피드백에 그대로 보여 준다 */
      if (srsRes) {
        it.wrongMsg = srsNote(q, srsRes);
        it.wrongMsgDone = (srsRes === 'grad');
      }
      /* 🎮 12/07 콤보·FEVER·보스 연출은 끈다 (포인트는 안에서만 쌓이고 화면엔 안 보인다) */
      sfx('ok');
      if (!QS.speed) confetti(22);
      if (!QS.speed) fb(true, q, total, 0, false, oi);
    } else {
      QS.combo = 0;
      var lossP = idk ? 1 : 3;
      QS.xp += lossP; S.xp += lossP; day.xp = (day.xp || 0) + lossP;
      var owNew = addWrong(q);
      if (idk && !owNew.why) owNew.why = 'unknown';   /* 🤷 잘 모르겠어요 = 몰라서 (결과 시트에서 바꿀 수 있어요) */
      if (sureNow) { owNew.conf = 1; toast('😮 확신 오답으로 저장했어요 · 복습 때 먼저 내요'); }
      if (QS.wrongIds.indexOf(q.i) < 0) QS.wrongIds.push(q.i);
      setCombo(0, 0);
      markStemClue(q);                 /* 🖍️ 틀렸으니 지문 단서에 형광펜 */
      document.body.classList.remove('fever');
      sfx('no');
      if (!QS.speed && !idk) { var qb = $('#quiz'); qb.classList.add('shake'); setTimeout(function () { qb.classList.remove('shake'); }, 320); }
      if (!QS.speed) fb(false, q, lossP, 0, !!idk, oi);
    }
    touchStreak();
    if (QS.speed) {
      $('#qFb').classList.add('hidden');
      clearTimeout(QS._t);
      QS._t = setTimeout(function () { if (QS && QS.speed) nextQ(); }, 420);
    }
    QS.best = Math.max(QS.best || 0, QS.combo);
    if (QS.combo > (S.bestCombo || 0)) { S.bestCombo = QS.combo; }
    it.resp = { oi: idk ? -1 : oi, right: right, gain: (right ? total : (idk ? 1 : 3)), bonus: (right ? bonus : 0), idk: !!idk, sure: sureNow };
    syncQNav();
    save();
    renderHud(); renderQuest(); renderMascot(); renderChallenges(); renderPass(); renderDash();
    checkPromotion();
  }

  var _fbDragInit = false;
  var _fbUpd = null, _fbRO = null;   /* v7.3.23: 패널 높이가 바뀌면 '아래에 더 있어요'를 다시 계산한다 */
  function initFbDrag() {
    if (_fbDragInit) return;
    var bar = $('#fbDrag'), el = $('#qFb');
    if (!bar || !el) return;
    _fbDragInit = true;
    var sy = 0, sh = 0, active = false;
    function start(y) {
      sy = y; sh = el.getBoundingClientRect().height; active = true;
      el.style.transition = 'none';
    }
    function move(y) {
      if (!active) return;
      var minH = 92, maxH = Math.round(window.innerHeight * 0.84);
      var nh = Math.max(minH, Math.min(maxH, sh + (sy - y)));
      el.style.height = nh + 'px';
      el.style.maxHeight = 'none';
    }
    function end() {
      if (!active) return;
      active = false;
      el.style.transition = '';
      /* v7.3.23 (수진 님 12/13 지적): 위로 끌어올려 한눈에 다 보이면 스크롤 이벤트가 없어
         '↓ 아래에 더 있어요'와 아래쪽 흐림이 그대로 남았다 — 끌기 끝날 때 다시 계산한다 */
      if (_fbUpd) requestAnimationFrame(function () { try { _fbUpd(); } catch (e) {} });
    }
    bar.addEventListener('touchstart', function (e) {
      if (e.touches && e.touches[0]) start(e.touches[0].clientY);
    }, { passive: true });
    window.addEventListener('touchmove', function (e) {
      if (!active || !e.touches || !e.touches[0]) return;
      e.preventDefault();
      move(e.touches[0].clientY);
    }, { passive: false });
    window.addEventListener('touchend', end);
    window.addEventListener('touchcancel', end);
    bar.addEventListener('mousedown', function (e) { e.preventDefault(); start(e.clientY); });
    window.addEventListener('mousemove', function (e) { if (active) move(e.clientY); });
    window.addEventListener('mouseup', end);
    /* 키보드가 올라와 화면이 줄면 끌어 둔 px 높이가 메모칸을 덮는다 — 그때는 자동 크기로 돌린다 (12/10) */
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', function () {
        if (!el || el.classList.contains('hidden') || active) return;
        el.style.height = '';
        el.style.maxHeight = '';
      });
    }
  }

  /* 🙈 키워드 가리고 다시 떠올리기 (2026-12-06 암기 재점검)
     · 해설을 다 읽은 뒤 형광펜 낱말만 가려 놓고, 하나씩 떠올린 다음 눌러서 확인한다 (인출 연습 — 다시 읽기보다 오래 남는다)
     · 처음 볼 때부터 가리면 모르는 걸 추측하게 되니 기본은 꺼 두고, 해설 맨 아래 버튼으로만 켠다
     · 범례 안 견본 글자는 가리지 않는다 */
  function hlQuizBtnHtml() {
    return '<div class="hlq-row"><button type="button" class="hlq-btn"></button>' +
      '<div class="hlq-rate hidden"><span>떠올렸나요?</span>' +
      '<button type="button" class="hlq-rb ok" data-hlr="1">😊 다 떠올렸어요</button>' +
      '<button type="button" class="hlq-rb no" data-hlr="0">😵 헷갈렸어요</button></div></div>';
  }
  function bindHlQuiz(root, scroller, q) {
    if (!root) return;
    var b = root.querySelector('.hlq-btn');
    if (!b) return;
    var rate = root.querySelector('.hlq-rate');
    var marks = $$('mark', root).filter(function (m) { return !m.closest('.fb-legend'); });
    if (marks.length < 2) { b.parentNode.style.display = 'none'; return; }
    var on = false, rated = false;
    function paint() {
      var left = marks.filter(function (m) { return m.classList.contains('hq'); }).length;
      b.textContent = !on ? ('🙈 키워드 ' + marks.length + '개 가리고 다시 떠올리기')
        : (left ? ('👀 ' + left + '개 남음 · 눌러서 모두 보기') : '✅ 다 떠올렸어요 · 가리기 끄기');
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      /* 12/10: 모든 키워드를 다시 드러냈을 때만 채점 — 채점하면 간격 반복에 들어간다 */
      if (rate) rate.classList.toggle('hidden', !(on && !left && q));
    }
    marks.forEach(function (m) {
      m.onclick = function () {
        if (!m.classList.contains('hq')) return;
        m.classList.toggle('hq', false); m.classList.add('hq-rv');
        paint();
      };
    });
    b.onclick = function () {
      on = !on;
      marks.forEach(function (m) { m.classList.toggle('hq', on); m.classList.toggle('hq-rv', false); });
      if (on && scroller) scroller.scrollTop = 0;
      paint(); sfx('tap');
    };
    if (rate) {
      $$('.hlq-rb', rate).forEach(function (rb) {
        rb.onclick = function () {
          if (!q || rated) { toast('이미 채점했어요'); return; }
          rated = true;
          var knew = rb.getAttribute('data-hlr') === '1';
          var note = rateRecall(q, knew, 'keyword');
          toast(knew ? ('😊 ' + (note || '다음 복습일에 또 내요')) : '😵 내일 오답 복습에 다시 나와요');
          rate.classList.add('done');
          sfx(knew ? 'ok' : 'tap');
        };
      });
    }
    paint();
  }

  /* 해설 시트 아래 '🎲/😮' 버튼 — index.html을 안 건드리고 오답노트 버튼 옆에 한 번만 만든다 */
  function ensureFbSelf() {
    var b = $('#fbSelf');
    if (b) return b;
    var foot = $('#qFb .fb-foot');
    if (!foot) return null;
    b = document.createElement('button');
    b.className = 'btn ghost self-chip hidden';
    b.id = 'fbSelf';
    b.type = 'button';
    foot.appendChild(b);
    return b;
  }
  /* v7.3.99: 3회 이상 틀린 문항 + 자료실 쌍둥이(tw)가 있으면 피드백 아래 ‘쌍둥이 지문으로 점검’ 버튼 */
  function ensureFbTwin() {
    var b = $('#fbTwin');
    if (b) return b;
    var foot = $('#qFb .fb-foot');
    if (!foot) return null;
    b = document.createElement('button');
    b.className = 'btn ghost twin-chip hidden';
    b.id = 'fbTwin';
    b.type = 'button';
    foot.appendChild(b);
    return b;
  }
  function setupFbTwin(q) {
    var b = ensureFbTwin();
    if (!b) return;
    var w = S.wrong && S.wrong[q.i];
    var rep = !!(w && ((w.c || 0) >= 3 || w.rep));
    var tws = rep ? twinLibFor(q.i) : [];
    if (!tws.length) { b.classList.add('hidden'); b.onclick = null; return; }
    b.classList.remove('hidden');
    b.textContent = '🔗 쌍둥이 지문으로 한 번 더 (' + tws.length + ')';
    var key = tws[0];
    b.onclick = function () { sfx('tap'); openLibItemKey(key); };
  }
  /* ============================================================
     📝 해설 시트 안 '내 메모' (2026-12-25 · 화면 녹화 frame_12~15)
     · 문제 풀기 전에 '내 메모'에 적어 둔 글이 해설 시트가 열리면 시트에 덮여 안 보였다
       (시트가 화면 아래를 차지해 보기 아래의 메모 칸이 가려짐)
     · 해설 시트 안, '내가 고른 선지' 바로 아래에 한 줄 미리보기로 바로 보여 주고
       누르면 메모 전체가 펼쳐진다 (고치기는 보기 아래 '내 메모' 칸에서 그대로)
     · 그 문제에 저장된 메모가 없으면 칸 자체를 숨겨 자리를 차지하지 않는다
     ============================================================ */
  var _fbMemoKey = null;
  function fbMemoPaint() {
    var el = $('#fbMemo');
    if (!el) return;
    var v = _fbMemoKey ? memoTxt(_fbMemoKey) : '';
    if (!String(v).trim()) { el.classList.add('hidden'); el.classList.remove('open'); el.innerHTML = ''; return; }
    var wasOpen = el.classList.contains('open');
    el.innerHTML = '<button class="fb-memo-h" type="button" aria-expanded="' + (wasOpen ? 'true' : 'false') + '">' +
        '<span class="fb-memo-t">📝 내 메모</span>' +
        '<span class="fb-memo-v">' + esc(memoPreview(v, 42)) + '</span>' +
        '<span class="fb-memo-tap">' + (wasOpen ? '접기 ▴' : '펼침 ▾') + '</span>' +
      '</button>' +
      '<div class="fb-memo-b' + (wasOpen ? '' : ' hidden') + '">' + esc(v) + '</div>';
    el.classList.remove('hidden');
    el.classList.toggle('open', wasOpen);
    el.querySelector('.fb-memo-h').onclick = function () {
      var on = el.classList.toggle('open');
      el.querySelector('.fb-memo-b').classList.toggle('hidden', !on);
      el.querySelector('.fb-memo-tap').textContent = on ? '접기 ▴' : '펼침 ▾';
      this.setAttribute('aria-expanded', on ? 'true' : 'false');
      if (_fbUpd) requestAnimationFrame(function () { try { _fbUpd(); } catch (e) {} });
    };
  }
  function fb(ok, q, gain, bonus, idk, oi) {
    initFbDrag();
    var el = $('#qFb');
    el.style.height = '';
    el.style.maxHeight = '';
    el.classList.remove('hidden', 'ok', 'no');
    el.classList.add(ok ? 'ok' : 'no');
    setTimeout(function () { var s0 = $('#qStick'); if (s0 && s0.classList.contains('long') && s0._manual !== 'open') qStemCap(true, null); else qStemMask(); }, 30);   /* 해설 시트가 열리면 긴 지문은 접어 해설 자리를 넓힌다 (‘지문 펼치기’로 다시 펼침) */
    var fbIt = QS && QS.items ? QS.items[QS.i] : null;
    var fbAi = Number(q.a) || 0;
    if (fbIt && fbIt.order && fbIt.order.indexOf) { var fk = fbIt.order.indexOf(q.a); if (fk >= 0) fbAi = fk; }
    /* 12/13 v7.3.26: 출제 오류로 정답이 없는 문항(fx '-')은 맞았다·틀렸다를 말하지 않는다 —
       어느 보기를 골라도 옳은 지문이라 '정답이에요'도 '아쉬워요'도 잘못 가르친다 */
    var headTxt = q.fx === '-'
      ? '⚠️ 출제 오류 · 정답 없음 — 네 보기가 모두 옳아요'
      : (ok
        ? ('정답이에요!' + (negStmt(q) ? ' (틀린 지문 고르기)' : '') + ' 🎉')
        : (idk ? ('🤷 잘 모르겠어요 · 정답은 ' + 'ABCD'.charAt(fbAi)) : '아쉬워요 😢'));
    el.querySelector('.fb-head').innerHTML = '<span>' + headTxt + '</span>';
    /* 12/19 ③: 오답이면 시트 맨 위(fbHead 바로 아래)에 '내가 고른 선지 ↔ 정답' 대조 — 스크롤 없이 바로 비교 */
    var cmpEl = el.querySelector('#fbCmp');
    var showCmp = false;
    if (cmpEl) {
      var pOi = (typeof oi === 'number') ? oi : -1;
      showCmp = !ok && !idk && q.fx !== '-' && pOi >= 0 && pOi !== q.a && q.o && q.o[pOi] != null;
      if (showCmp) {
        var pDisp = (fbIt && fbIt.order && fbIt.order.indexOf) ? fbIt.order.indexOf(pOi) : pOi;
        if (pDisp < 0) pDisp = pOi;
        /* 12/25 (재검토 2/2 TOP 1): 대조 박스를 슬림하게 — 긴 선지(형사법 41%)가 363px로 부풀어 해설 첫 줄을 가리던 문제.
           · '정답' 행은 뺀다(위 보기 카드의 초록 강조 + 아래 해설 첫 줄 '정답 B …'와 겹침) → '내가 고른 선지'만 남긴다
           · 선지 글은 CSS로 2줄 말줄임, 탭하면 펼침  → 오답 직후에도 해설 첫 줄이 스크롤 없이 보인다 */
        cmpEl.innerHTML = '<div class="farow no" role="button" tabindex="0" aria-expanded="false" title="탭하면 전체를 보여줘요"><span class="fa-k">내가 고른 선지</span><span class="fa-v"><i class="fa-l">' + ('ABCD'.charAt(pDisp) || '?') + '</i>' + esc(q.o[pOi]) + '</span><span class="fa-tap">펼침 ▾</span></div>';
        cmpEl.classList.remove('hidden');
        cmpEl.onclick = function () {
          var r = cmpEl.querySelector('.farow.no');
          if (!r) return;
          var on = r.classList.toggle('open');
          r.setAttribute('aria-expanded', on ? 'true' : 'false');
        };
      } else {
        cmpEl.classList.add('hidden');
        cmpEl.innerHTML = '';
      }
    }
    /* 12/25: 이 문제에 저장된 '내 메모'가 있으면 시트 안에도 바로 보여 준다 (없으면 숨김) */
    _fbMemoKey = q && q.i ? q.i : null;
    fbMemoPaint();
    var scReset = el.querySelector('.fb-scroll');
    if (scReset) scReset.scrollTop = 0;   /* 해설을 읽다 내린 스크롤이 남지 않게 — 대조 박스가 맨 위에 보이도록 */
    /* 12/20 (IMG_5463): 오답 대조 박스(#fbCmp)에 '정답 B X (틀리다)'가 이미 뜨면 해설 맨 위의 같은 '정답 B ...' 배지는 겹치므로 뺀다 */
    /* 12/25: 대조 박스가 '정답' 행을 빼고 '내가 고른 선지'만 보여 주므로, 해설 첫 줄 '정답 B …'는 그대로 둔다 */
    el.querySelector('.fb-text').innerHTML = expHtml(q, QS && QS.items[QS.i], !ok, { noAnsLine: false }) + hlQuizBtnHtml();
    el.querySelector('.fb-text').setAttribute('data-um', pnKeyQ(q));   /* v7.3.89 🖍 내가 칠한 표시 */
    umPaintZone(el.querySelector('.fb-text'));
    bindMnNo(el.querySelector('.fb-text'), q);
    bindHlQuiz(el.querySelector('.fb-text'), el.querySelector('.fb-scroll'), q);   /* 🙈 키워드 가리기 → 채점 */
    /* 오답노트 정복 진행도 — '1회 정복 (1번 더 맞히면 졸업)' / '졸업' */
    var wp = $('#fbWrongProg');
    if (wp) {
      var wm = (QS && QS.items[QS.i] && QS.items[QS.i].wrongMsg) || '';
      wp.textContent = wm;
      wp.classList.toggle('hidden', !wm);
      wp.classList.toggle('done', !!(QS && QS.items[QS.i] && QS.items[QS.i].wrongMsgDone));
    }
    /* 🏷 12/20 2순위: 오답이면 원인 태그(몰라서·헷갈려서·실수)를 한 번 탭으로 — 정답이면 숨긴다 */
    var whyEl = el.querySelector('#fbWhy');
    if (whyEl) {
      if (!ok) {
        whyEl.innerHTML = whyInnerHtml(q);
        whyEl.classList.remove('hidden');
        bindWhy(whyEl, q, function () { renderStats(); });
      } else {
        whyEl.classList.add('hidden');
        whyEl.innerHTML = '';
      }
    }
    var b = $('#fbNext');
    if (b) b.textContent = QS.i + 1 >= QS.items.length ? '결과 보기 →' : '다음 문제 →';
    syncFbMark(q);
    setupFbTwin(q);
    setupSelfChip(ensureFbSelf(), q, ok, idk, function () {
      syncFbMark(q);
      /* 찍은 문제로 표시하면 위의 '정복 1/3' 안내도 바로 바꾼다 */
      var wp2 = $('#fbWrongProg'), w2 = S.wrong[q.i];
      if (!wp2 || !ok) return;
      var wm2 = (QS && QS.items[QS.i] && QS.items[QS.i].wrongMsg) || '';
      if (w2 && w2.guess) wm2 = '🎲 찍은 문제라 정복 횟수에 안 넣었어요 · 내일 다시 나와요';
      wp2.textContent = wm2;
      wp2.classList.toggle('hidden', !wm2);
      wp2.classList.toggle('done', !(w2 && w2.guess) && !!(QS && QS.items[QS.i] && QS.items[QS.i].wrongMsgDone));
    });
    syncQNav();
    /* 해설이 패널에 다 안 들어가면 스크롤 안내(아래 흐림) 표시 */
    requestAnimationFrame(function () {
      var sc = $('#qFb .fb-scroll');
      if (!sc) return;
      /* 12/13: 흐림만으로는 '아래에 더 있다'가 안 보였다(피클 검수 — 암기 카드 아래쪽 잘림) → 글 안내를 붙이고,
         끝까지 내리면 흐림·안내를 같이 끈다 */
      var hint = el.querySelector('.fb-morehint');
      if (!hint) {
        hint = document.createElement('div');
        hint.className = 'fb-morehint hidden';
        hint.textContent = '↓ 아래에 더 있어요 · 밀어 올려 보기';
        sc.parentNode.insertBefore(hint, sc.nextSibling);
      }
      var upd = function () {
        var m = sc.scrollTop + sc.clientHeight < sc.scrollHeight - 6;
        el.classList.toggle('more', m);
        hint.classList.toggle('hidden', !m);
      };
      sc.onscroll = upd;
      _fbUpd = upd;
      upd();
      /* v7.3.23: 패널 높이·화면 크기가 바뀌어도(끌어 올리기·회전·키보드) 스크롤 가능 여부를 다시 계산 */
      if (window.ResizeObserver) {
        try { if (_fbRO) _fbRO.disconnect(); } catch (e) {}
        try {
          _fbRO = new ResizeObserver(function () { try { upd(); } catch (e) {} });
          _fbRO.observe(sc);
          _fbRO.observe(el);
        } catch (e) { _fbRO = null; }
      }
    });
    /* 해설 패널이 보기 아래를 덮지 않게 바뀌었으니, 정답 보기가 화면 안에 들어오도록만 맞춘다 */
    revealAnswerOpt();
    revealAnswerOpt(true);
    revealAnswerOpt(2);
  }

  /* ============================================================
     해설 읽기 좋게 정리 (수진 님 "지텔프 해설 가독성이 너무 안 좋아")
     · 맨 앞 [G-POINT …] 메타는 본문에서 빼서 위 칩으로
     · 첫 문장(핵심)은 굵게, 나머지는 문장 단위 단락으로
     · 괄호 속 우리말 해석과 출처는 따로 떼어 맨 아래로
     ============================================================ */
  /* 켈리 답지 원문 속 보기 기호 (a)~(d)
     · 원문은 카페 답지의 '원래 보기 순서'(a·b·c·d)로 적혀 있어서, 보기를 섞어 낸 화면에서는 알파벳이 어긋난다
     · it.order[i] = 화면 i번째 자리에 놓인 원래 보기 인덱스 → 원래 (a)가 지금 몇 번 알파벳인지 계산
     · 섞지 않았거나(order 정보 없음·원래 순서 그대로) 바꿀 게 없으면 원문을 그대로 둔다
     · (a)→(b) 뒤 (b)→(c)처럼 연쇄되지 않게, 반드시 한 번의 regex로 동시에 치환한다 */
  function origLetterMap(q, it) {
    if (!it || !it.order || !it.order.length) return null;
    var map = {}, diff = false, i, oi, from, to;
    for (i = 0; i < it.order.length && i < 4; i++) {
      oi = Number(it.order[i]);
      if (!(oi >= 0 && oi < 4)) continue;
      from = 'abcd'.charAt(oi); to = 'abcd'.charAt(i);
      map[from] = to;
      if (from !== to) diff = true;
    }
    return diff ? map : null;
  }
  function origTextFix(txt, map, mark) {
    var s = String(txt || '');
    if (!s || !map) return s;
    return s.replace(/\(([a-dA-D])\)/g, function (m0, ch) {
      var lo = ch.toLowerCase(), to = map[lo];
      if (!to || to === lo) return m0;
      if (mark) mark.on = true;
      return '(' + (ch === ch.toUpperCase() ? to.toUpperCase() : to) + ')';
    });
  }

  /* 💡 연결어 문제(지텔프 Unit 07 · G-POINT 32~33) 해석 카드 바로 밑에 붙는 '영포자용 3초 꿀팁'
     · 수진 님 "이거다모르겠어 해석이랑푸는꿀팁좀줘" → 뜻을 다 몰라도 자리·방향만으로 풀리게
     · 일반 문제 피드백과 미니 모의고사 채점 해설이 같은 expHtml을 쓰므로 한 곳에만 넣으면 둘 다 나온다 */
  function isConQ(q) {
    return !!q && q.s === 'gtelp' && (q.gp === 32 || q.gp === 33 || q.u === 6);
  }
  function conTipHtml() {
    var row = function (k, t) { return '<div class="fb-tip-c">' + k + '</div><div class="fb-tip-t">' + t + '</div>'; };
    return '<div class="fb-tip">' +
      '<div class="fb-tip-h">💡 연결어 3초 꿀팁<span>해석 안 하고 자리만 봐도 절반은 풀려요</span></div>' +
      '<div class="fb-tip-g">' +
        row(', 콤마', '<i>접속부사</i> <b>Nevertheless</b> 그럼에도 · <b>However</b> 하지만 · <b>In addition</b> 게다가 · <b>As a result</b> 그 결과 · <b>For example</b> 예를 들어<em>Despite · Although이 오면 이 자리에서는 탈락</em>') +
        row('명사만', '<i>전치사</i> <b>Despite</b> ~에도 불구하고<em>뒤에 주어+동사가 오면 탈락</em>') +
        row('주어+동사', '<i>접속사</i> <b>Although · Even though</b> 비록 ~일지라도 · <b>While</b> ~인 반면에 · <b>Supposing that</b> 만약 ~라면(=If)') +
      '</div>' +
      '<div class="fb-tip-sub">접속부사가 둘 이상이면 — 앞뒤 방향만</div>' +
      '<div class="fb-tip-g">' +
        row('반대', '<b>Nevertheless · However</b><em>not·no·never·don’t·didn’t·can’t·without 또는 + ↔ -</em>') +
        row('같은 방향', '<b>As a result · Therefore · In addition</b><em>- → - , + → + (하나 더 보탤 때 In addition)</em>') +
        row('A, B, C', '<b>For example</b><em>쉼표로 나열된 예시가 보이면</em>') +
      '</div>' +
      '<p class="fb-tip-note">시험장에서는 <b>① 자리 → ② 방향</b>만 보세요. 뜻을 다 몰라도 답이 나와요.</p>' +
      '</div>';
  }

  /* '풀이' 카드 안에서 '💡 3초 컷: …' 부분은 같은 카드 안의 강조 박스로 보여 준다
     (수진 님 11/25: 전체 해석 없이 단서만으로 고르는 공식은 해석이 아니라 풀이 칸에) */
  function secBodyHtml(txt, T) {
    var s = String(txt || '');
    var out = '';
    s.split(/(?=💡)/).forEach(function (p) {
      p = p.trim();
      if (!p) return;
      out += '<p class="' + (p.charAt(0) === '💡' ? 'fb-cut' : 'fb-sec-b') + '">' + T(p) + '</p>';
    });
    return out;
  }

  /* ============================================================
     O / X 지문 판정 (수진 님 2026-11-25 "경찰학·범죄학·형사법은 지문 틀렸을 때
     해석에 옳은 거 동그라미, 옳지 않은 거 세모 표시")
     · 12/15 ③ (수진 님 확정): 보기 옆 판정은 ⭕/🔺 대신 **O / X 글자 칩**.
       형광펜의 ⭕(된다)·△(안 된다)와 한 화면에서 뜻이 부딪치지 않게, 판정은 글자로만 말한다
     · ox  : 선지 4개가 각각 지문인 판단형 → 선지별 'O'(옳은 지문) / 'X'(옳지 않은 지문)
     · oxs : 선지가 O/X 두 개뿐인 단문형 → 그 지문 자체의 참값
     · oxc : '㉠(O) ㉡(X)' 조합형 → 정답 선지가 말하는 ㉠~㉧ 참값
     · oxm : 개수·조합형에서 해설이 짚어 준 ㉠~㉧ 참값
     판정값은 work-police-ox/audit.py 로 374문항 전수 대조해 data.js 에 심었다.
     ============================================================ */
  function judgeMark(v, cls) {
    if (!v) return '';
    return '<span class="fb-jmark ' + (v === 'O' ? 'o' : 'x') + (cls ? ' ' + cls : '') + '">' +
      (v === 'O' ? 'O' : 'X') + '</span>';
  }
  function judgeHead(t) {
    return '<div class="fb-judge-h"><span class="fb-jlegend"><i class="fb-jmark o">O</i> 옳은 지문</span>' +
      '<span class="fb-jlegend"><i class="fb-jmark x">X</i> 옳지 않은 지문</span><span>' + esc(t || '') + '</span></div>';
  }
  function judgeStr(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }
  /* 선지 4개가 정말 ‘지문’인지 확인 — 이름·연결·개수처럼 고르는 문항은 ⭕/🔺 를 붙이지 않는다
     (그런 문항의 오답 선지는 ’틀린 설명’이 아니라 ’답이 아닌 보기’라서 세모가 오해를 부른다) */
  var OX_SENT = /(다[.\s]?$|니다[.\s]?$|한다|된다|이다|음[.\s]?$|함[.\s]?$|있다|없다|않는다|아니다|것이다)/;
  function oxStmt(q) {
    if (!q || !q.ox || !q.ox.length) return null;
    /* oxq: 선지가 문장 형태가 아니어도(법 조문·판례 사안 나열) 지문 판정으로 확인해 표시하기로 한 문항 */
    if (q.oxq) return q.ox;
    var o = q.o || [], n = 0;
    for (var i = 0; i < o.length; i++) if (OX_SENT.test(String(o[i]))) n++;
    return n >= 3 ? q.ox : null;
  }
  function judgeHtml(q, wrong, it) {
    if (!wrong || !q || String(q.s) === 'gtelp') return '';
    var h = '', keys = ['A', 'B', 'C', 'D'];
    if (q.oxs) {
      /* 12/15 ③: 칩이 이미 O·X 글자를 말하므로 라벨에서는 글자를 뺀다 (전: ⭕ O · 옳은 지문 → 지금: O 칩 + '옳은 지문') */
      var lab = q.oxs === 'O' ? '옳은 지문' : '옳지 않은 지문';
      h += '<div class="fb-judge">' + judgeHead('이 문제는 지문 하나를 판단하는 문제예요') +
        '<div class="fb-jrows"><div class="fb-jrow ' + (q.oxs === 'O' ? 'o' : 'x') + ' ans">' +
        '<b>' + judgeMark(q.oxs) + ' ' + esc(lab) + '</b>' +
        '<span>' + esc(judgeStr(q.q, 96)) + '</span></div></div></div>';
    }
    if (q.ox && q.ox.length) {
      var ai = Number(q.a) || 0, rows = '', oo = oxStmt(q);
      var ord = (it && it.order && it.order.length === 4) ? it.order : [0, 1, 2, 3];
      /* 선지가 이름·연결 같은 ‘고르기’ 문항이면 지문 판정을 붙이지 않는다 */
      for (var pos = 0; oo && pos < ord.length; pos++) {
        var origIdx = ord[pos];
        var v = oo[origIdx];
        if (!v) continue;
        var isAns = (origIdx === ai);
        rows += '<div class="fb-jrow ' + (v === 'O' ? 'o' : 'x') + (isAns ? ' ans' : '') + '">' +
          '<b>' + judgeMark(v) + '<span class="fb-jkey">' + (keys[pos] || (pos + 1)) + '</span>' + (isAns ? ' 정답' : '') + '</b>' +
          '<span>' + esc(judgeStr(q.o && q.o[origIdx], 88)) + '</span></div>';
      }
      if (rows) {
        h += '<div class="fb-judge">' + judgeHead('선지마다 이 지문이 옳은지 옳지 않은지') +
          '<div class="fb-jrows">' + rows + '</div></div>';
      }
    }
    var chips = null, label = '';
    if (q.oxc && Object.keys(q.oxc).length) { chips = q.oxc; label = '정답 조합이 말하는 문장별 판정'; }
    else if (q.oxm && Object.keys(q.oxm).length) { chips = q.oxm; label = '해설이 짚어 준 문장별 판정'; }
    if (chips) {
      h += '<div class="fb-judge">' + judgeHead(label) + '<div class="fb-jchips">' +
        Object.keys(chips).map(function (k) {
          return '<span class="fb-jchip ' + (chips[k] === 'O' ? 'o' : 'x') + '">' +
            judgeMark(chips[k]) + ' ' + esc(k) + '</span>';
        }).join('') + '</div></div>';
    }
    return h;
  }

  /* ============================================================
     부정문(틀린 지문 고르기) 판별 — 수진 님 2026-12-05 IMG_4125
     "적절하지 않은 것은?" 같은 문제에서 정답 선지(틀린 문장)를 노란 큰 글씨로
     강조하면 맞는 문장처럼 외우게 된다 → 틀린 지문임을 따로 표시한다.
     · data.js 의 ox(선지별 참·거짓)가 있으면 그 값이 가장 정확하다
     · ox 가 없으면 발문 끝("?" 앞)의 "옳지 않은·틀린·아닌·거리가 먼" 같은 말로 판별
       (4지선다 기출은 모두 "?"로 끝나고, 그 앞 80자 안에 지시어가 온다 — 3,127문항 대조)
     ============================================================ */
  var NEG_STEM = /(옳지\s*않은|옳바르지\s*않은|적절하지\s*않은|부적절한|틀린|거리가\s*먼|거리가먼|아닌|잘못된|관련이\s*없는|관계없는|타당하지\s*않은|적당하지\s*않은|틀렸|해당하지\s*않는|해당되지\s*않는|바르지\s*(?:않은|못한)|옳지\s*못한|맞지\s*않는|적절치\s*않은)/;  /* 12/13: '바르지 못한'·'적절치 않은' 3문항 (cri-56-003 등) */
  function isNegQ(q) {
    if (!q || q.s === 'gtelp') return false;
    if (q.ox && q.ox.length >= 4 && q.o && q.o.length >= 4) {
      var v = q.ox[Number(q.a) || 0];
      if (v) return v === 'X';
    }
    if (q.oxs) return q.oxs === 'X';
    var t = String(q.q || '').replace(/\s+/g, ' ');
    var j = t.lastIndexOf('?');
    if (j < 0) return false;
    return NEG_STEM.test(t.slice(Math.max(0, j - 80), j + 1));
  }
  /* 정답이 '문장'일 때만 틀린 지문 표시를 한다 — 개수(2개)·조합(㉡㉣)·개념 이름이 정답인 문항은
     애초에 외울 문장이 아니므로 손대지 않는다 */
  var STMT_END = /(다|음|함|됨|임|이다|한다|된다|있다|없다)[.。]?\)?$/;
  function negStmt(q) {
    if (!isNegQ(q)) return false;
    var t = q && q.o && q.o[Number(q.a) || 0];
    return !!t && STMT_END.test(String(t).trim());
  }

  /* ⚖️ 법이 바뀐 주제 — 문제·보기·해설에 걸리면 해설 맨 위에 한 줄로 알려 준다 (2026-12-06 두문자 재점검)
     · 문항 원문은 출제 당시 법 기준이라 그대로 두고, 바뀐 점만 덧붙인다
     · 새 개정이 생기면 여기 한 줄만 추가하면 된다 { s: 과목, re: 찾을 말, t: 제목, b: 본문 } */
  var LAW_NOTES = [
    { s: 'crim', re: /친족상도례|친족\s?간의?\s?범행|제328조|§\s?328/,
      t: '2025.12 형법 개정',
      sh: '친족 간 재산범죄 → 고소가 있어야 공소제기(친고죄)로 바뀜 · ‘형 면제’ 삭제',
      b: '헌재 2024. 6. 27. 2020헌마468 헌법불합치에 따라 ‘형을 면제한다’가 없어지고, 친족 간 재산범죄는 모두 고소가 있어야 공소제기(친고죄)로 바뀌었어요. 적용 범죄(권리행사방해·절도·사기·공갈·횡령·배임·장물 / 강도·손괴 X)와 친족관계 판례는 그대로예요. ‘형 면제’ 보기·해설은 개정 전 기준이에요.' },
    { s: 'crim', re: /§\s?365|제365조|본범.{0,40}(?:감경|면제)|친족\s?장물/,
      t: '형법 §365② (현행)',
      sh: '본범과 친족관계면 형을 감경하거나 면제할 수 있다(임의적) — ‘반드시 감면’은 옛 문구',
      b: '장물범과 본범 사이에 §328①의 친족관계가 있으면 형을 ‘감경하거나 면제할 수 있다’(임의적)예요. ‘감경 또는 면제한다’(반드시 감면)는 개정 전 문구예요. §365① 친족 간 장물죄는 §328 준용이라 고소가 있어야 공소제기돼요.' },
    { s: 'crim', re: /재정\s?신청[^.]{0,80}(?:고등법원|지방법원\s?본원|합의부)|(?:고등법원|지방법원\s?본원\s?합의부)[^.]{0,80}재정/,
      t: '형사소송법 개정 — 재정신청 관할',
      sh: '2027. 2. 5. 시행 — 재정신청 관할이 지방법원 본원 합의부로 바뀔 예정(현행은 고등법원)',
      b: '개정 형사소송법 §260①은 재정신청을 지방공소청 소재지를 관할하는 ‘지방법원 본원 합의부’가 맡게 했어요(2027. 2. 5. 시행 예정). 그 전까지 현행은 ‘고등법원’이에요. 시험일에 어느 쪽이 시행 중인지 확인하세요.' }
  ];
  function lawNoteHtml(q, scopeTxt) {
    if (!q) return '';
    var txt = scopeTxt != null && scopeTxt !== ''
      ? String(scopeTxt)
      : [q.q, (q.o || []).join(' '), q.e || '', q.hint || ''].join(' ');
    var out = '';
    LAW_NOTES.forEach(function (n) {
      if (n.s && n.s !== q.s) return;
      /* 2026-12-25 (뇌과학 TOP 5 #2): 개정 안내는 오답 직후 1줄 요약 + 탭 펼침 — '바르게 고친 문장'이 바로 위로 올라온다 */
      if (n.re.test(txt)) out += '<details class="fb-law"><summary><b>⚖️ ' + esc(n.t) + '</b><span class="fb-law-s">' + esc(n.sh || '') + '</span></summary><div class="fb-law-b">' + esc(n.b) + '</div></details>';
    });
    return out;
  }

  /* ⚠️ 확인 필요 — 출제 정답이 의심되는 문항(q.chk)
     12/14 수진 님: "출처대로 X로 두고 하단에 정답 잘못된 거 같으니 확인 필요라고 적어 놔"
     · 정답·판정은 출처 그대로 두고, 해설 맨 아래에만 안내를 붙인다 (정답을 바꾸면 오답노트·정답률이 흔들린다)
     · q.fx '-' (정답 없음)와는 다른 경우다 — 그건 보기가 모두 옳아 정답 자체가 없는 문항이라 '정답표'로 낸다 */
  function chkNoteHtml(q) {
    if (!q || !q.chk) return '';
    return '<div class="fb-law fb-chk"><b>⚠️ 확인 필요</b>' + esc(String(q.chk)) + '</div>';
  }
  /* 🎨 형광펜 색 뜻 — v7.3(12/09 수진 님 "해설 밑에 진통 톡톡이 모든 해설에 다 써져 있어 보기 불편하고 다른 암기에 방해돼")
     · v7.2까지는 해설마다 범례 줄을 붙였다 → 같은 설명이 매번 반복되면 읽을 거리만 늘고 본문 기억을 방해한다
       (중복 효과 redundancy effect·외재적 인지 부하 — Sweller 2011, Mayer 2009 '군더더기 빼기')
     · 게다가 예시 낱말이 진짜 법률 낱말(진통·톡톡)이라 공부 내용과 섞였다
     → 해설에서는 뺐다. 색 뜻은 ① 색이 처음 보일 때 딱 한 번 짧은 줄(법률 낱말 없이 '된다/안 된다') ② 기록 탭 › 설정 › 🎨 색 뜻 */
  var PN_TIP_KEY = 'police-pn-tip73', PN_TIP_AT = null;
  function pnLegendInner() {
    return '<mark class="hl-pos hl-o">된다</mark> 빨강 동그라미 = 결론을 가르는 핵심 낱말이 된다·인정·성립 · <mark class="hl-neg hl-t">안 된다</mark> 파랑 세모 = 핵심 낱말이 안 된다·부정·불성립';
  }
  function legendBodyHtml() {
    return '<p>' + pnLegendInner() + '</p>' +
      '<p><mark class="hl-pos hl-u">빨강 밑줄</mark> · <mark class="hl-neg hl-u">파랑 밑줄</mark> = 낱말 하나로 말하기 어려운 곳 — 구·절·문장 전체가 된다/안 된다일 때, 뒤에 붙은 없어·아니다가 뜻을 정할 때</p>' +
      '<p><mark class="hl-stage hl-u">자주 밑줄</mark> = 기수·미수·실행의 착수를 가르는 조건</p>' +
      '<p><mark class="hl-major">이론·학파</mark> <mark class="hl-scholar">학자 이름</mark> <mark class="hl-key">시험 포인트</mark> <mark class="hl-num">숫자·조문</mark></p>';
  }
  function openLegendSheet() {
    $('#sheetIn').innerHTML = '<button class="sheet-close" data-close="1">✕</button>' +
      '<div class="sheet-title">🎨 형광펜 색 뜻</div><div class="fb-legend legend-sheet">' + legendBodyHtml() + '</div>' +
      '<p class="tiny">해설에는 이 표를 붙이지 않아요. 색은 늘 같은 뜻이라 몇 번 보면 표 없이 읽혀요.</p>' +
      '<button class="btn primary" data-close="1" style="margin-top:12px">확인</button>';
    $('#sheet').classList.remove('hidden');
  }
  /* 처음 한 번: 이 기기에서 빨강·파랑이 처음 보이는 해설 한 곳에만 (같은 해설을 다시 그려도 그 해설에는 계속 보임) */
  function pnTipHtml(key, html) {
    if (!/class="hl-(?:pos|neg)[ "]/.test(html || '')) return '';
    if (PN_TIP_AT === null) {
      var seen = false;
      try { seen = !!localStorage.getItem(PN_TIP_KEY); if (!seen) localStorage.setItem(PN_TIP_KEY, '1'); } catch (e) { seen = true; }
      PN_TIP_AT = seen ? '' : String(key || '-');
    }
    if (!PN_TIP_AT || PN_TIP_AT !== String(key || '-')) return '';
    return '<p class="pn-tip">처음 한 번만 알려 드려요 — ' + pnLegendInner() + ' <i>(다시 보기: 기록 › 설정 › 🎨 색 뜻)</i></p>';
  }
  /* OX 지문(q.oxs) 해설이면 긍정·부정 판정에 정답 O/X 문맥을 준다 (문장에 부정이 없으면 긍정으로 말한 것) */
  /* 해설에서 '시험에 나오는 결론 문장'을 고른다 (2026-12-10)
     · 이유 문장('…불명확해진다')이 아니라 판례 인용이 붙은 결론('…시기로 볼 수 없다(대법원 …)')을 먼저
     · 그다음은 부정·긍정 결론(…없다/아니다/않는다/…다)으로 끝나는 마지막 문장
     · 선지 줄·소제목·'이름 : 뜻' 줄·인용만 있는 줄은 뺌 */
  var CONCL_END = /(?:다|요|음|함|임)[.)]?\s*(?:\([^()]*\))?\.?$/;
  /* expHtml0 안의 지역 정규식과 같은 규칙 — conclSentence는 바깥 함수라 따로 둔다 */
  var CONCL_OPT = /^(?:[①-④]|[㉠-㉥]|[ㄱㄴㄷㄹ]\s*\.|[가나다라]\s*\.)/;
  var CONCL_SEC = /^(해석|풀이|오답|원문)\s*[:：]\s*([\s\S]*)$/;
  /* 12/22 (수진 님 cri-park-557 IMG_5755): fb-fix에 오른 "'교정기관 심리치료를 주요 방안으로 제시'가 틀렸어요."는
     바르게 고친 문장이 아니라 오답을 지적하는 메타 코멘트다.
     · '~가/이/은/는/게/부분이/점이 틀렸어요·틀렸다', '~라고 한 게 틀렸어요', '~는 설명이 틀렸다'처럼
       오답 지적만 하는 문장은 fb-fix 후보에서 건너뛰고, 같은 '풀이:'·본문의 실제 교정 문장을 고른다.
     · 한 덩어리에 "교정문. '오답'이 틀렸어요." / "교정문 — '오답'이 틀렸어요."가 붙어 있으면 메타 부분만 떼어 낸다.
     · 판례·이론의 실제 결론("성립하지 않는다"·"할 수 없다"·"인정되지 않는다"·"볼 수 없다")에는
       '틀렸·틀려·옳지 않' 표현이 없어 걸리지 않는다 — 건드리지 않는다 */
  var WRONG_META = /(?:틀렸|틀려|틀립|잘못됐|잘못되었|옳지\s*않)/;
  function stripWrongMeta(x) {
    var s = String(x == null ? '' : x).trim();
    if (!s || !WRONG_META.test(s)) return s;
    var keep = [];
    splitSentDateSafe(s).forEach(function (one) {
      String(one).split(/\s*[—–]\s*/).forEach(function (w) {
        var t = String(w).trim();
        if (t && !WRONG_META.test(t)) keep.push(t);
      });
    });
    if (!keep.length) return '';
    var out = keep.join(' ');
    if (!/[.!?…)\]]$/.test(out)) out += '.';     /* '— 메타'를 떼면 끝맺음이 빠지므로 */
    return out;
  }
  function conclSentence(list, skipFirst, preferCite) {
    var ss = (list || []).map(function (x) { return String(x).trim(); }).filter(Boolean);
    var from = skipFirst ? 1 : 0, cite = '', concl = '';
    /* 12/22 (cri-park-557 IMG_5755): '오답:' 아래 '· …' 줄은 다른 선지가 왜 옳은지 설명이라
       '바르게 고친 문장'으로 끌어오지 않는다. '오답:' 위(풀이·해석) 줄에서 결론을 찾는다 */
    var wrongFrom = -1, k;
    for (k = ss.length - 1; k >= 0; k--) if (/^오답\s*[:：]/.test(ss[k])) { wrongFrom = k; break; }
    var struct = wrongFrom >= 0;                    /* 해석·풀이·오답 구조 */
    if (struct) from = 0;                           /* 이 구조면 첫 줄(풀이:)도 결론 후보 */
    var metaSkipped = false, start = from;
    for (var pass = 0; pass < 2; pass++) {
      for (var i = ss.length - 1; i >= start; i--) {
        if (struct && i >= wrongFrom) continue;
        var raw = ss[i];
        if (/^[·•∙]/.test(raw)) continue;             /* 글머리표 줄은 항목 설명 */
        var sm = raw.match(CONCL_SEC);
        if (sm) {
          if (!/^(?:풀이|해석)$/.test(sm[1])) continue;
          raw = String(sm[2] || '').trim();
          if (!raw) continue;
        }
        var parts = struct ? splitSentDateSafe(raw) : [raw];   /* 해석·풀이·오답 구조의 '풀이: A. B.'는 문장마다 나눠 뒤 문장부터 본다 */
        for (var j = parts.length - 1; j >= 0; j--) {
          var x = String(parts[j] || '').trim();
          if (!x) continue;
          x = x.replace(/^정답\s*[①②③④0-9OX]+\s*(?:[①②③④OX])?\s*[:：]\s*/, '');   /* '정답 ③ X : …' 머리말은 뗀다 */
          if (!x) continue;
          if (struct ? /^\[(?!\[)/.test(x) : (CONCL_OPT.test(x) || DEF_LINE.test(x) || /^\[/.test(x))) continue;
          if (WRONG_META.test(x)) {                   /* 12/22: 오답 지적 메타 코멘트는 후보에서 건너뛴다 */
            x = stripWrongMeta(x);
            if (!x) { metaSkipped = true; continue; }
          }
          var p = x.replace(/\[\[|\]\]/g, '');
          if (p.length < 14) continue;
          if (/^\((?:대법원|헌재|대판)/.test(p)) continue;
          if (!CONCL_END.test(p)) continue;
          if (/\d{4}\.\s*\d{1,2}\.\s*\d{1,2}\.\s*선고/.test(p) || /대판\s*\d{4}/.test(p) || /\(\s*(?:대법원|헌재|헌법재판소)\s*\d{4}/.test(p)) {
            if (!cite) cite = x;
            continue;
          }
          if (!concl) concl = x;
        }
      }
      /* 메타 코멘트만 있어 후보가 비었으면 그때만 첫 줄(skipFirst로 건너뛴 줄)까지 본다 */
      if (concl || cite || !(skipFirst && metaSkipped) || from === 0) break;
      start = 0;
    }
    return preferCite ? (cite || concl) : (concl || cite);
  }
  /* 🔑 한 줄 핵심(fb-key) 자동 추출 (2026-12-25 Phase 3 · 뇌과학 TOP 2)
     · fb-key(시험에 나오는 문장)·fb-fix(바르게 고친 문장)가 없는 4지선다에서 e의 핵심 결론 1문장을 뽑는다
     · 순서 ① 정답 선지 줄(③ …)의 첫 결론 문장 ② 본문 첫 결론 문장 ③ 개수·조합형 — 틀린 항목(㉣ (X) …) 줄 ④ 마지막 — 정답 보기
     · 정답 선지를 그대로 복붙하지 않는다(autoKeyTxt === 정답 보기면 버림)
     · 길이 70자 내외(최대 78자): 문장 경계 → 쉼표·줄표 경계에서 끊고 [[강조]] 안은 자르지 않는다 */
  var KEY_OPT_RE = /^(?:[①-④]|[㉠-㉥]|[ㄱㄴㄷㄹ]\s*\.|[가나다라]\s*\.)/;
  var KEY_META_RE = /^\s*(?:[①-⑤]\s*(?:\(?[A-E]\)\s*)?|\(?[A-E]\)\s*)?[이가]\s*(?:가장\s*)?(?:적절하지|옳지|바르지|맞지|틀린|틀렸|적절|옳|바르|맞)[^.!?—]*?(?:요|다)(?:\([^)]{1,12}\))?\s*(?:[.!?]|—)\s*/;
  function keyPlain(s) { return String(s == null ? '' : s).replace(/\[\[|\]\]/g, '').trim(); }
  function keyClip(txt, lim) {
    lim = lim || 78;
    var t = String(txt || '').replace(/\s+/g, ' ').trim();
    if (keyPlain(t).length <= lim) return t;
    var plain = 0, cut = t.length, lastB = -1, br = 0, i, ch;
    for (i = 0; i < t.length; i++) {
      ch = t.charAt(i);
      if (ch === '[' && t.charAt(i + 1) === '[') { br++; i++; continue; }
      if (ch === ']' && t.charAt(i + 1) === ']' && br > 0) { br--; i++; continue; }
      plain++;
      if (plain > lim) { cut = i; break; }
      if (br === 0 && plain >= 16 && (ch === ',' || ch === '·' || ch === ';' || ch === '—')) lastB = i + 1;
      else if (br === 0 && plain >= 16 && /[.?]/.test(ch) && /^\s/.test(t.charAt(i + 1) || ' ')) lastB = i + 1;
    }
    if (lastB > 0 && keyPlain(t.slice(0, lastB)).length >= 20) cut = lastB;
    var out = t.slice(0, cut).replace(/[\s,·;—]+$/, '');
    var o1 = (out.match(/\[\[/g) || []).length, o2 = (out.match(/\]\]/g) || []).length;
    while (o2 < o1) { out += ']]'; o2++; }
    return out + (/[.!?…]$/.test(out) ? '' : '…');
  }
  function keyCleanBody(b) {
    var s = String(b || '').trim(), k;
    for (k = 0; k < 4; k++) {
      var before = s;
      s = s.replace(/^\(\s*[A-Ea-eOX×○]\s*\)\s*/, '').replace(/^[OX×○]\s+(?=[가-힣])/, '');
      s = s.replace(/^정답\s*[①-④0-9]?\s*[:：]?\s*/, '');
      var mm = s.match(KEY_META_RE);
      if (mm && keyPlain(s).length - keyPlain(mm[0]).length >= 12) s = s.slice(mm[0].length);
      s = s.replace(/^(?:이|이것은|이것|이 지문은|이 선지는|해당\s*지문은)?\s*(?:틀린|틀렸|옳지\s*않은)\s*(?:지문|문장|보기|설명)(?:이에요|이다|입니다)?\.?\s*/, '');
      s = s.trim();
      if (s === before) break;
    }
    return s;
  }
  function keyNorm(s) { return String(s == null ? '' : s).replace(/[\s.,·"'“”‘’(){}\[\]]/g, ''); }
  function keyIsAns(cand, q, ai) {
    var a = q && q.o && q.o[ai] != null ? String(q.o[ai]) : '';
    return !!a && keyNorm(keyPlain(cand)).replace(/…$/, '') === keyNorm(a);
  }
  function keyFromE(q, sents) {
    if (!q || !sents || !sents.length) return '';
    if ((q.o || []).length !== 4) return '';
    var ai = Number(q.a) || 0, sym = '①②③④'.charAt(ai), i, j, s, b, one, parts;
    var PART_START = /^(?:은|는|이|가|을|를|과|와|도|의)\s/;
    /* ① 정답 선지 줄 — '③ (X) …' · '①은 …' · '③이 가장 적절해요. …' · '③ 3개예요. …' */
    var ansLine = '';
    for (i = 0; i < sents.length; i++) { s = String(sents[i]).trim(); if (s.charAt(0) === sym) { ansLine = s; break; } }
    if (ansLine) {
      var rest = ansLine.slice(1);
      /* '①은 …'처럼 기호에 조사가 붙은 요약 줄은 기호째로, '③ (X) …'는 기호를 떼고(조사는 아래에서 처리) */
      b = (/^[은는이가]/.test(rest) && !/^[이가]\s*(?:가장\s*)?(?:적절|옳|바르|맞|틀린|틀렸)/.test(rest)) ? ansLine : rest;
      parts = splitSentDateSafe(b);
      var acc = '';
      for (j = 0; j < parts.length; j++) {
        one = keyCleanBody(String(parts[j]).trim());
        var pl = keyPlain(one).length;
        if (pl < 14) { if (one) acc = (acc ? acc + ' ' : '') + one; continue; }
        if (PART_START.test(one)) continue;
        var cand0 = keyClip(acc ? (acc + ' ' + one) : one);
        /* 정답 선지를 그대로 옮긴 꼴이면 이 후보는 버리고 다음 후보로 (복붙 금지) */
        if (!keyIsAns(cand0, q, ai)) return cand0;
      }
      if (keyPlain(acc).length >= 14) { var cand1 = keyClip(acc); if (!keyIsAns(cand1, q, ai)) return cand1; }
    }
    /* ② 본문 첫 결론 문장 (선지 줄·정의 줄·'정답 N' 줄은 뺀다) */
    for (i = 0; i < sents.length; i++) {
      s = String(sents[i]).trim();
      if (!s || KEY_OPT_RE.test(s) || DEF_LINE.test(s) || /^[가나다라]\s*\(/.test(s)) continue;
      if (/^정답\s*[①-④OX0-9]?\s*(?:\([^)]*\))?\s*$/.test(s)) continue;
      one = keyCleanBody(s);
      if (keyPlain(one).length >= 14 && !PART_START.test(one)) { var cand2 = keyClip(one); if (!keyIsAns(cand2, q, ai)) return cand2; }
    }
    /* ③ 틀린 항목 줄 — '㉣ (X) …' · '① (X) …' · '가 (X) …' */
    for (i = 0; i < sents.length; i++) {
      s = String(sents[i]).trim();
      var mx = s.match(/^([㉠-㉥]|[①-④]|[가나다라])\s*\(?\s*[X×]\s*\)?\s*(.+)$/);
      if (mx) { b = keyCleanBody(mx[2]); if (keyPlain(b).length >= 10 && !PART_START.test(b)) return keyClip(mx[1] + ' (X) ' + b); }
    }
    /* ③' 개수·조합형 — 해설 머리 '정답 ③ (㉠㉢㉤)'에서 정답 지문 묶음을 꺼낸다 */
    for (i = 0; i < sents.length; i++) {
      s = String(sents[i]).trim();
      var mh = s.match(/^정답\s*[①-④]?\s*\(([^)]{1,30})\)/);
      if (!mh) continue;
      var items = mh[1].trim(), ansOpt0 = q.o && q.o[ai] != null ? String(q.o[ai]).trim() : '';
      if (/모두\s*(?:틀|X)/.test(items)) return keyClip('정답 ' + (ansOpt0 || '0개') + ' — 모두 틀린 지문이에요.');
      if (/[㉠-㉦가-라]/.test(items)) return keyClip('정답 ' + (ansOpt0 ? ansOpt0 + ' — ' : '') + (isNegQ(q) ? '틀린' : '맞는') + ' 지문은 ' + items);
    }
    /* ④ 마지막 — 정답 보기 */
    var ansOpt = q.o && q.o[ai] != null ? String(q.o[ai]).trim() : '';
    if (ansOpt && keyPlain(ansOpt).length >= 2) {
      var hasEnd = /(?:다|요|음|함|됨)[.。]?$/.test(ansOpt);
      return keyClip('정답: ' + ansOpt + (hasEnd ? '' : '예요.'));
    }
    return '';
  }
  function expHtml(q, it, wrong, opt) {
    var kwm = q && q.s !== 'gtelp' ? kwMap(q) : null;   /* v7.2 핵심 단어 ⭕/△ */
    /* 12/26 (IMG_6326·6327): 이 문항 해설 블록에 짝 표시(hl-pair1~3)가 하나라도 있으면 자동 강조를 전부 끈다 */
    var out = hlBlkPair(hlBlockHasPair(kwm, String((q && (q.eh || q.e)) || '').split('\n')), function () {
      return pnWith(q ? { a: q.oxs || '', key: pnKeyQ(q), s: q.s } : null, function () { return kwWith(kwm, function () { return expHtml0(q, it, wrong, opt); }); });
    });
    out = (q && q.s !== 'pol') ? hlShapeOnce(out) : out;   /* v7.3.87: 낱말당 도형 한 번 (경찰학은 진도 전이라 그대로) */
    return hlUnifyColors(hlContrastDemote(out));
  }
  function expHtml0(q, it, wrong, opt) {
    var noAnsLine = !!(opt && opt.noAnsLine);   /* 12/20: #fbCmp 대조 박스가 '정답'을 이미 보여 주면 아래 '정답 B ...' 줄을 겹쳐 내지 않는다 */
    var raw = String(q.eh || q.e || '').replace(/\r/g, '').trim();
    /* 💡 정답은 N번. — 위에 '정답 A'가 이미 뜨므로 아래 해설에서는 지운다 (수진 님: 정답이 A인데 밑에 정답은 4번. 이 뜸) */
    raw = raw.replace(/(?:^|\n)[ \t]*[💡\s]*(?:정답은|정답)\s*[1-4]\s*번\s*[.)．]?[ \t]*/g, '\n').replace(/^\n+/, '');
    /* v7.3.1: 조합형 해설 45문항이 '㉠ (O) … / ㉡ (X) … / ㉢ (X) …' 한 줄이라 ㉠ 카드 하나에 ㉡~㉥ 판정이 다 들어갔다 — 기호마다 줄을 나눈다 */
    raw = raw.replace(/[ \t]+\/[ \t]+(?=[㉠-㉩]\s*\((?:O|X)\))/g, '\n');
    if (!raw) return '<span class="fb-empty">해설이 아직 없어요.</span>';
    var chip = '';
    var m = raw.match(/^\[(?!\[)([^\]]{2,90})\]\s*/);
    if (m) { chip = m[1].replace(/^최신 교재\s*/, ''); raw = raw.slice(m[0].length); }
    if (q.gp) {
      var c = COURSE[q.c];
      var tn = c && c.lec && c.lec[q.gp - 1] ? String(c.lec[q.gp - 1].t || '') : '';
      chip = 'G-POINT ' + q.gp + (tn ? ' · ' + tn.replace(/^.*?·\s*/, '') : '');
    }
    var src = '', sm = raw.match(/\(([^()]*(?:켈리 카페|난이도|합격의법학원|적중모의고사|해설|기출문제|순경|경행경채)[^()]*)\)\s*$/);
    if (sm) { src = sm[1].trim(); raw = raw.slice(0, sm.index).trim(); }
    /* 수진 님: 카페 답지 원문은 맨 아래 카드로 따로 (본문 해석·풀이·오답과 섞이지 않게 먼저 떼어 낸다) */
    var orig = '', om = raw.match(/(?:^|\n)\s*원문\s*[:：]\s*([\s\S]*)$/);
    if (om) { orig = String(om[1] || '').replace(/\s*\n\s*/g, ' ').trim(); raw = raw.slice(0, om.index).trim(); }
    var tr = '', tm = raw.match(/\(([^()]{12,})\)\s*$/);
    if (tm && /[가-힣]/.test(tm[1]) && /다[.)]?\s*$/.test(tm[1].trim())) { tr = tm[1].trim(); raw = raw.slice(0, tm.index).trim(); }
    /* 선지별 해설(①~④ · ㉠~㉣ · ㄱ.) 줄은 한 덩어리로 두고, 나머지는 문장 단위로 끊어 읽기 좋게 */
    var OPT_LINE = /^(?:[①-④]|[㉠-㉥]|[ㄱㄴㄷㄹ]\s*\.|[가나다라]\s*\.)/;   /* v7.3.1: ㉤·㉥(6지 조합형)도 카드로 */
    /* 지텔프 보강 해설: '해석:'·'풀이:'·'오답:'·'원문:' 라벨 줄과 그 아래 '· ' 목록은 통째로 한 덩어리 */
    var SEC_LINE = /^(해석|풀이|오답|원문)\s*[:：]\s*([\s\S]*)$/;
    var sents = [];
    raw = raw.replace(/^정답\s*[OX0-9①-④][.)]?\s*(?:\n+|$)/i, '');
    /* 12/13: '③(C)이 가장 적절하지 않아요'는 화면에서 'C (C)가…'로 기호가 두 번 보였다(130문항).
       화면 글자(A~D)는 보기를 섞은 순서로 다시 붙이므로 원래 순서의 '(C)'는 뗀다 */
    raw = raw.replace(/([①-④])\s*\(([A-D])\)(?=\s*[이가은는을를의와과도예입]|\s|$)/gm, '$1');
    /* v7.3.23: '④(D)예요.'가 '④예요.'로 남아 보기 카드가 'D (D)예요.'로 보이던 25문항(c4218-42-005 등)
       — 기호와 예요/입니다만 남은 안내 문장은 뜻이 없어 통째로 뗀다 */
    raw = raw.replace(/^[①-④]\s*(?:예요|이에요|입니다|이다)\s*[.。]?\s*/gm, '');
    /* 원문자 나열('㉠, ㉢, ㉡, ㉤, ㉣ 순이다')은 문장 중간의 목록이라 줄바꿈하지 않는다
       (수진 님 12/06 IMG_4157 — 쉼표 뒤 기호까지 끊겨 해설이 조각났다) */
    raw = raw.replace(/\s+([②③④㉡㉢㉣])/g, function (m0, sym, off, whole) {
      var before = whole.charAt(off - 1);
      if (before === ',' || before === '·' || before === '/') return m0;
      var after = whole.slice(off + m0.length, off + m0.length + 3);
      if (/^\s*[,·]/.test(after)) return m0;          /* '㉢, ㉡'처럼 기호가 이어지는 나열 */
      /* 🔧 12/06 (IMG_4218): 앞말이 문장을 닫았을 때만 새 줄로 끊는다.
         '…사회개혁의 내용은 ④ 외에도…'처럼 문장 중간에 온 기호를 끊으면
         해설이 'D 박스 / A 박스'로 반토막 나고 뒷문장이 사라진다 */
      var head = whole.slice(0, off).replace(/\s+$/, '');
      /* v7.3.94: '④ (X) ㉢이 틀렸어요'처럼 선지 판정 바로 뒤에 온 기호는 그 선지 해설의 첫 낱말이다.
         여기서 끊으면 'D (X)'만 혼자 남아 카드 모양이 깨졌다 (수진 님 12/15 IMG_5021) */
      if (/(?:^|\n)\s*[①-④]\s*\((?:O|X|○|×)\)$/.test(head)) return m0;
      /* v7.3.1: 기호 뒤에 (O)/(X) 판정이 붙어 있으면 선지 해설이 확실하니 앞말과 상관없이 새 줄로 */
      if (/^\s*\((?:O|X)\)/.test(whole.slice(off + m0.length))) return '\n' + sym;
      if (head && head.charAt(head.length - 1) !== '\n' && !/[.!?…\]\)\]"”’:]$/.test(head)) return m0;
      return '\n' + sym;
    });
    /* 🔧 12/06: 선지 기호(①~④·㉠~㉣) 줄은 '앞 문장이 끝났을 때'만 새 카드로 뗀다.
       앞 문장이 '…내용은'처럼 조사로 끝나 있으면 이어 붙여 다시 한 문장으로 만든다. */
    var closesSent = function (x) { return /[.!?…\]\)\]"”’:]$/.test(String(x).trim()); };
    /* v7.3.1: 이어 붙이는 건 앞 문장이 '…내용은 / …경우에'처럼 조사로 끊겼을 때만.
       앞 줄이 선지 줄(① (O) …장물이에요)이나 '이름 : 뜻' 정리 줄이면 마침표가 없어도 따로 둔다
       (코코 검수 12/09: 선지 해설 ①~④가 한 칸에 뭉쳐 보이던 114문항) */
    var contSent = function (x) {
      x = String(x).trim();
      if (/^(?:\[비교\]|비교\s*[:：])/.test(x)) return false;   /* 12/23: [비교] 줄은 다음 선지 해설과 합치지 않는다 (cri-park-422) */
      if (closesSent(x) || OPT_LINE.test(x) || DEF_LINE.test(x)) return false;
      return /(?:은|는|이|가|을|를|의|에|에서|와|과|로|으로|도|만|및|등|중|외|나|며|고)$/.test(x);
    };
    var pushSent = function (txt, isOpt) {
      var t = String(txt).trim();
      if (!t) return;
      /* 12/23: 선지 줄(①~④·㉠~㉥…)은 앞 줄 뒤에 붙이지 않는다 — 앞 줄이 조사로 끝났다는 이유로 [비교]·소제목이
         다음 선지 해설을 삼키던 버그(cri-park-422·101·658)를 막는다. 선지 해설은 언제나 자기 카드로 따로 그린다. */
      sents.push(t);
    };
    raw.split(/\n+/).forEach(function (line) {
      line = line.trim();
      if (!line) return;
      /* '㉠, ㉢, ㉡, ㉤, ㉣ 순이다'처럼 기호가 쉼표로 이어지는 줄은 보기 카드가 아니라 문장이다 */
      var symList = /^[㉠-㉩①-⑩][\s]*[,·]/.test(line) || /^[㉠-㉩①-⑩][\s]*[,·]\s*[㉠-㉩①-⑩]/.test(line);
      if (!symList && OPT_LINE.test(line)) { pushSent(line, true); return; }
      if (SEC_LINE.test(line) || /^[-·•]\s*\S/.test(line)) { pushSent(line, false); return; }
      splitSentDateSafe(line).forEach(function (x) {
        pushSent(x, false);
      });
    });
    var isPol = q.s !== 'gtelp';
    /* 해설 본문에 원문 보기 번호(①~④)가 붙어 있으면 지금 화면의 A·B·C·D로 바꾼다
       (보기를 섞어 내서 '④타당도'가 화면에서는 A인데 ④로 보이던 문제 — 수진 님 지적) */
    var revMap = { 0: 'A', 1: 'B', 2: 'C', 3: 'D' };
    if (it && it.order && it.order.length === 4) {
      var rm = {};
      it.order.forEach(function (o, p) {
        o = Number(o);
        if (!(o >= 0 && o < 4)) return;
        rm[o] = 'ABCD'.charAt(p);
      });
      if (Object.keys(rm).length === 4) revMap = rm;
    }
    function revChoiceTxt(s) {
      if (!revMap) return s;
      /* v7.3.94: '①이에요'의 '이'는 조사가 아니라 서술격 '이다'라서 A~D(모음 끝) 뒤에선 '예요·다·라'가 된다
         — 전에는 '이→가'로만 바꿔 '정답은 A가에요'로 보였다(18문항) */
      var PART = { '이': '가', '은': '는', '을': '를', '과': '와', '이에요': '예요', '이다': '다', '이라': '라', '이고': '고', '이며': '며', '이므로': '므로', '이지만': '지만', '이었': '였', '이니까': '니까' };
      return String(s).replace(/([①-④])(이에요|이다|이라|이고|이며|이므로|이지만|이었|이니까|이|은|을|과|는|가|를|와|도|의|에|에서|에게|으로)?/g, function (m0, ch, pa, off, whole) {
        var L = revMap['①②③④'.indexOf(ch)];
        if (!L) return m0;
        /* '§47③'·'제47조③'·'③항'은 조문의 항 번호라 A~D로 바꾸지 않는다 (2026-12-06: '§47C'로 보이던 문제) */
        var prev = whole.charAt(off - 1), prev2 = whole.slice(Math.max(0, off - 2), off);
        if (/[0-9조§]/.test(prev) || /[0-9조]\s$/.test(prev2) || whole.charAt(off + 1) === '항') return m0;
        if (pa) return L + (PART[pa] || pa);
        var end = off + m0.length;
        var nx = whole.charAt(end);
        return L + (/[가-힣A-Za-z]/.test(nx) ? ' ' : '');
      });
    }
    var T = function (s) { var x = isPol ? revChoiceTxt(s) : s; return isPol ? hlText(x) : esc(x); };
    /* 해설 한 개 안에서는 같은 낱말을 처음 한 번만 칠한다 (형광펜은 드물어야 튄다 — 폰 레스토프 효과) */
    HL_SEEN = null;   /* 같은 말은 나올 때마다 같은 색 — '처음 한 번만'은 들쭉날쭉해 보였다 (12/07 IMG_4278) */
    var tip = isConQ(q) ? conTipHtml() : '', tipDone = false;
    var h = '';
    if (chip) h += '<div class="fb-gp">📘 ' + esc(chip) + '</div>';
    h += lawNoteHtml(q);
    var ansTxt = q.o && q.o[q.a] ? String(q.o[q.a]) : '';
    /* 12/23 (IMG_5767): OX 문항의 '정답 선지'는 'X (옳지 않다)'라는 보기 이름이라 틀린 문장 자리에 쓸 수 없다 — 문제 지문(q.q)을 보여 준다 */
    var wrongStmtTxt = (q.oxs && q.q) ? String(q.q) : ansTxt;
    var hasAns = !!ansTxt;
    var norm = function (x) { return String(x).replace(/[\s.,·"'“”‘’(){}\[\]]/g, ''); };
    var ansN = norm(ansTxt);
    var ai = Number(q.a) || 0;
    if (it && it.order && it.order.indexOf) { var kk = it.order.indexOf(q.a); if (kk >= 0) ai = kk; }
    var letter = 'ABCD'.charAt(ai);
    var jh = judgeHtml(q, wrong, it);
    var neg = negStmt(q);
    /* ✅ 부정문 정답(틀린 지문)은 '바르게 고친 문장'을 먼저 크게, 틀린 원문은 아래에 작게 (2026-12-06 암기 리뷰)
       · 틀린 문장을 크게 여러 번 보면 익숙해져서 맞는 문장처럼 기억된다 (착각적 진실 효과)
       · 12/10: '해설 첫 문장'을 그냥 올리면 이유('…불명확해진다')가 고친 문장 자리에 들어간다.
         판례 인용이 붙은 문장 → 부정 결론 문장 순으로 **결론 문장**을 골라 올린다
         (boot008: '…시기를 사후에 골라 분만 시기로 볼 수 없다(대법원 2007. 6. 29. 선고 2005도3832).') */
    var fixTxt = '', fixFirst = false;
    /* 12/13: fx가 '-'면 정답이 의심되는 문항 — '바르게 고친 문장' 상자를 띄우지 않는다(틀린 교정문을 외우지 않게) */
    if (hasAns && neg && q.fx !== '-') {
      /* 12/13: 자동으로 고른 문장이 조각·이유 문장이면 데이터의 fx(손으로 쓴 '바르게 고친 문장')를 우선한다 */
      fixTxt = q.fx ? stripWrongMeta(String(q.fx)) : conclSentence(sents, 1, true);
      if (!fixTxt) {
        var fsym = '①②③④'.charAt(Number(q.a) || 0);
        for (var fi = 0; fi < sents.length; fi++) {
          var fx = String(sents[fi]).trim();
          if (fx.charAt(0) !== fsym) continue;
          var fb0 = stripWrongMeta(fx.slice(1).replace(/^\s*\((?:X|O)\)\s*/, '').trim());
          if (fb0.replace(/\[\[|\]\]/g, '').length >= 12) fixTxt = fb0;
          break;
        }
      }
    }
    /* 12/13: 경찰학·형사법 해설 209문항은 첫 줄이 '①(A)가 가장 적절하지 않아요. …'처럼 안내 문장으로 시작한다.
       그 안내 문장이 '바르게 고친 문장' 상자에 같이 올라가 외울 문장이 흐려졌다(c4218-48-031) — 안내 문장은 떼고 내용만 올린다 */
    var META_HEAD;
    if (fixTxt && !q.fx) {
      META_HEAD = /^\s*(?:[①-⑤]\s*(?:\(?[A-E]\)\s*)?|\(?[A-E]\)\s*)?[이가]\s*(?:가장\s*)?(?:적절하지|옳지|바르지|맞지|틀린|틀렸|적절|옳|바르|맞)[^.!?—]*?(?:요|다)(?:\([^)]{1,12}\))?\s*(?:[.!?]|—)\s*/;
      if (META_HEAD.test(fixTxt)) {
        var fRest = fixTxt.replace(META_HEAD, '').trim();
        fixTxt = fRest.replace(/\[\[|\]\]/g, '').length >= 12 ? fRest : '';
        if (!fixTxt) {
          var fsym2 = '①②③④'.charAt(Number(q.a) || 0);
          for (var fj = 0; fj < sents.length; fj++) {
            var fy = String(sents[fj]).trim();
            if (fy.charAt(0) !== fsym2 || META_HEAD.test(fy)) continue;
            var fb1 = stripWrongMeta(fy.slice(1).replace(/^\s*\((?:X|O)\)\s*/, '').trim());
            if (fb1.replace(/\[\[|\]\]/g, '').length >= 12) { fixTxt = fb1; break; }
          }
        }
      }
    }
    /* 12/13: '그래서·따라서·즉'으로 시작하면 앞 문장 없이는 어색하다 — 상자에는 접속어를 떼고 올린다 */
    if (fixTxt && !q.fx) fixTxt = String(fixTxt).replace(/^\s*(?:그래서|따라서|그러므로|즉|여기서)\s*,?\s*/, '');
    /* 12/23 (IMG_5768·5769): 범죄학 — '초점이 반대예요'·'뒤바뀌었어요' 같은 짧은 부정·메타 문장보다
       주어 + 구체적 예시가 있는 긍정 설명 문장(본 해설 첫 문장)을 '바르게 고친 문장'으로 올린다 (q.s==='cri'만) */
    if (fixTxt && !q.fx && q.s === 'cri') {
      var META_FIX = /^(?:[^.!?]{0,24}(?:반대(?:예요|다|입니다)|뒤바뀌|뒤집|거꾸로|틀렸|틀려|아니에요|아닙니다|아니지요))/;
      if (META_FIX.test(String(fixTxt).trim())) {
        var f0x = sents.length ? String(sents[0]).trim() : '';
        if (/^(?:풀이|해석|오답|원문)\s*[:：]/.test(f0x)) f0x = '';   /* 풀이·해석 라벨 카드는 구조가 달라 건드리지 않는다 */
        if (f0x && !/^[①-④💡🔑·∙\-*]/.test(f0x) && f0x.replace(/\[\[|\]\]/g, '').length >= 18 && !META_FIX.test(f0x)) fixTxt = f0x;
      }
    }
    /* 틀린 문제의 '핵심 박스'도 이유가 아니라 외울 결론 문장을 올린다 (핵심 박스 = 시험에 나오는 옳은 문장) */
    var coreTxt = '';
    if (wrong && !(hasAns && neg && fixTxt)) coreTxt = conclSentence(sents, 1, false);
    /* 위 '바르게 고친 문장' 상자가 이미 핵심 박스 몫을 하므로 이유 문장을 또 강조하지 않는다 (12/10) */
    var noFbKey = !!(hasAns && neg && fixTxt);
    if (hasAns && neg && fixTxt) {
      if (!noAnsLine) h += '<div class="fb-ansline neg"><span>정답 ' + letter + '</span>' +
        '<em class="fb-neg-badge">❌ 틀린 지문</em></div>';
      /* 2026-12-25 Phase 3: 부정문의 '바르게 고친 문장'을 fb-key(한 줄 핵심)로 통일 —
         다른 문항의 '한 줄 핵심'과 같은 자리·같은 클래스라 오답 첫 화면의 결론 블록이 하나가 된다 */
      h += '<p class="fb-key"><span class="fb-fix-k">✅ 바르게 고친 문장 — 이걸 외워요</span>' + T(fixTxt) + '</p>' +
        '<div class="fb-answrong sm"><span class="fb-answrong-k">시험지의 틀린 지문 · 그대로 외우지 마세요</span>' +
        '<div class="fb-answrong-t">' + esc(wrongStmtTxt) + '</div></div>';
    } else if (hasAns && neg && q.fx === '-') {
      /* 12/13 v7.3.26: 출제 오류로 정답이 없는 문항(fx '-') — 보기에 취소선을 긋거나 '외우지 마세요'라고 하지 않는다.
         네 보기가 모두 옳은 지문이라, 정답표가 고른 보기를 틀렸다고 외우게 되기 때문(47-005·46-005)
         안내는 머리말과 해설맨위 [출제 오류 · 정답 없음] 표로 두고, 정답표 글자와 빨간 배지는 겹치지 않게 뺀다 */
      if (!noAnsLine) h += '<div class="fb-ansline"><span>정답표 ' + letter + '</span></div>';
    } else if (hasAns && neg) {
      /* 부정문: 정답 = 틀린 지문 → 노란 큰 글씨 대신 '틀린 문장' 표시 + 취소선 */
      if (!noAnsLine) h += '<div class="fb-ansline neg"><span>정답 ' + letter + '</span>' +
        '<em class="fb-neg-badge">❌ 틀린 지문</em></div>';
      h += '<div class="fb-answrong"><span class="fb-answrong-k">이 선지는 틀린 문장이에요 — 그대로 외우면 안 돼요</span>' +
        '<div class="fb-answrong-t">' + esc(wrongStmtTxt) + '</div></div>';
    } else if (hasAns && !jh && !noAnsLine) h += '<div class="fb-ansline"><span>정답 ' + letter + '</span><b>' + esc(ansTxt) + '</b></div>';
    else if (hasAns && !noAnsLine) h += '<div class="fb-ansline"><span>정답 ' + letter + '</span></div>';
    /* 틀렸을 때만: 선지별 ⭕/🔺 판정을 해설 맨 위에 (수진 님 "틀렸을 때 옳은 거 동그라미 옳지 않은 거 세모") */
    var hPreJh = h;   /* Phase 3: 자동 '한 줄 핵심'은 판정표(jh)보다 위에 세운다 — 판정표가 길면 핵심이 첫 화면 밖으로 밀린다 */
    h += jh;
    /* 이 문제 주제의 암기 카드 — 두문자·주제·풀이·함정을 한 장만 (12/10)
       · k와 m만 그리던 예전과 달리 t(무엇에 대한 카드인지)와 d(함정)까지 보여 준다
       · 카드 종류 배지(초성·약어 / 문장 요약 / 공식·숫자)를 달아 '두문자'가 아닌 카드도 구분되게
       · 쟁점이 아닌 카드는 '이 카드 안 맞아요'로 이 문항에서 숨긴다(기기에 저장) */
    /* 12/13: 카드는 해설 문장 뒤로 옮긴다 — 틀린 직후엔 '정답·바로잡은 문장'(교정 피드백)을 먼저 봐야 오류가 고쳐진다.
       카드가 위에 있으면 바로잡은 문장이 화면 아래로 밀려 잘렸다(cri-56-003 화면). 카드는 고친 내용을 묶어 주는 보조 단서 */
    var mns = mnFor(q), mnHtml = '';
    if (mns.length) {
      var m0 = mns[0], mT = mnType(m0);
      mnHtml = '<div class="fb-mn"><span class="fb-mn-h">🔤 이 문제의 암기 카드' +
        '<b class="fb-mn-type ' + mT + '">' + (MN_TYPE_LABEL[mT] || '암기 카드') + '</b></span>' +
        '<div class="fb-mn-row"><b>' + esc(m0.k) + '</b>' +
        (m0.t ? '<i class="fb-mn-t">' + esc(m0.t) + '</i>' : '') +
        (m0.m ? '<i class="fb-mn-m">' + esc(m0.m) + '</i>' : '') +
        (m0.d ? '<div class="fb-mn-d">' + esc(clipKeep(m0.d, 220)) + '</div>' : '') +
        '</div>' +
        '<button type="button" class="fb-mn-no" data-mnno="' + escA(m0.id) + '">이 카드 안 맞아요</button></div>';
    }
    /* 🖍️ 틀린 문제만: 지문 단서를 같은 형광펜으로 패널 안에도 한 번 더 (위로 올려 보지 않아도 바로 보이게)
       · 연결어 문항은 ＋/－ 방향 뱃지까지 같이 — 앞뒤 부호가 엇갈리면 역접, 같으면 순접 */
    var sgs = sgList(q);
    if (wrong && ((q.hl && q.hl.length) || sgs.length)) {
      var cws = clueSentences(q);
      if (cws.length) {
        h += '<div class="fb-clue"><div class="fb-clue-h">🖍️ 지문 형광펜 단서' +
          (sgs.length ? '<span>＋ − 가 엇갈리면 역접, 같으면 순접이에요</span>' : '<span>이 부분만 보면 답이 보여요</span>') +
          '</div>' +
          cws.map(function (x) { return '<p class="fb-clue-p">' + markedHtml(x, q.hl, sgs) + '</p>'; }).join('') +
          '</div>';
      }
    }
    /* 12/10: 틀린 문제는 이유 문장이 아니라 '시험에 나오는 결론 문장'을 맨 위 핵심 박스로 올린다
       (v7.3.23: 보기 카드·본문과 같은 문장이면 박스를 빼야 해서 blocks 를 만든 뒤에 그린다) */
    /* '이름 : 뜻' 정리 줄은 붙여서 한 카드로 (수진 님 12/05) */
    var body = sents.filter(function (s) {
      return !(hasAns && (/^정답\s*[OX0-9①-④]?[.)]?$/.test(s.trim()) || /^[①-④]$/.test(s.trim())));
    });
    /* '해석:'·'풀이:'·'오답:' 라벨 묶음 → 작은 제목이 붙은 카드 하나로 (지텔프 보강 해설) */
    var blocks = [];
    body.forEach(function (s) {
      var dm = s.match(DEF_LINE);
      if (dm) {
        var lastD = blocks[blocks.length - 1];
        /* 선지 카드 바로 뒤에 오는 '이름 : 뜻' 줄은 그 선지 해설에 붙인다 */
        if (lastD && lastD.t && /^[①-④㉠-㉥]/.test(lastD.t)) { lastD.t += '\n' + s; return; }
        if (lastD && lastD.def) { lastD.def.push([dm[1], dm[2]]); return; }
        blocks.push({ def: [[dm[1], dm[2]]] });
        return;
      }
      var sm2 = s.match(SEC_LINE);
      if (sm2) { blocks.push({ k: sm2[1], b: (sm2[2] || '').trim(), li: [] }); return; }
      var last = blocks[blocks.length - 1];
      if (last && last.k && /^[-·•]\s*\S/.test(s)) { last.li.push(s.replace(/^[-·•]\s*/, '')); return; }
      blocks.push({ t: s });
    });
    /* v7.3.23: 핵심 박스 문장이 보기 카드·본문 문단에 그대로 또 나오면 박스를 비운다
       — 같은 문장을 두 번 그리면 새 정보가 없다 (cri-park-602·638·639·098·099 등) */
    if (coreTxt) {
      var coreN = norm(String(coreTxt).replace(/\[\[|\]\]/g, ''));
      var dupCore = blocks.some(function (bk) {
        if (!bk || !bk.t || bk.def) return false;
        var cX = String(bk.t).replace(/^[①-④㉠-㉥ㄱ-ㅎA-D]\s*\n?\s*(?:\((?:O|X)\)\s*)?/, '');
        return norm(cX.replace(/\[\[|\]\]/g, '')) === coreN;
      });
      /* '정답 B (㉠㉢㉤)'처럼 답만 다시 적은 줄은 위 정답 배지와 겹친다 (c4218-47-013) */
      if (/^\s*정답(?:\s|$|[^가-힣])/.test(String(coreTxt))) dupCore = true;   /* '정답 B (㉠㉢㉤)' 같은 답 요약 줄 */
      if (dupCore) coreTxt = '';
      else h += '<p class="fb-key"><span class="fb-tag">시험에 나오는 문장</span>' + T(coreTxt) + '</p>';
    }
    /* 🔑 2026-12-25 Phase 3: fb-key(시험에 나오는 문장)·fb-fix(바르게 고친 문장)가 모두 비어 있는 4지선다 —
       e에서 '한 줄 핵심' 1문장을 뽑아 오답 첫 화면 맨 위에 세운다 (keyFromE: 정답 선지 줄 → 본문 → ㉣(X) 줄 → 정답 보기) */
    var autoKeyTxt = '';
    if (!coreTxt && wrong && hasAns && !noFbKey && (q.o || []).length === 4 && !(q.fx === '-')) {
      autoKeyTxt = keyFromE(q, sents);
      /* 정답 선지를 그대로 복붙한 꼴이면 버린다 */
      if (autoKeyTxt && norm(keyPlain(autoKeyTxt)).replace(/…$/, '') === norm(ansTxt)) autoKeyTxt = '';
      if (autoKeyTxt) {
        var akHtml = '<p class="fb-key"><span class="fb-tag">한 줄 핵심</span>' + T(autoKeyTxt) + '</p>';
        /* 정답 선지 전체 문장(b)이 길면 핵심 박스가 첫 화면 밖으로 밀린다 — 위 '정답 C' 카드에 전체 문장이 이미 보이므로
           긴 정답 문장만 '정답 C' 칩으로 줄이고 한 줄 핵심을 위로 올린다 */
        var akAnsRe = new RegExp('<div class="fb-ansline"><span>정답 ' + letter + '</span><b>[\\s\\S]*?</b></div>');
        if (keyPlain(ansTxt).length > 55) {
          var akAnsRep = '<div class="fb-ansline"><span>정답 ' + letter + '</span></div>';
          if (akAnsRe.test(hPreJh)) hPreJh = hPreJh.replace(akAnsRe, akAnsRep);
          if (akAnsRe.test(h)) h = h.replace(akAnsRe, akAnsRep);
        }
        if (jh) h = hPreJh + akHtml + h.slice(hPreJh.length);   /* 선지별 O/X 판정표보다 위로 */
        else h += akHtml;
        /* 맨 위 핵심 박스와 같은 문장이 아래 해설 블록에 또 나오면 그 블록은 건너뛴다 (coreTxt 와 같은 규칙) */
        var akN = norm(keyPlain(autoKeyTxt)), akCore = akN.replace(/…$/, '');
        blocks.forEach(function (bk) {
          if (!bk || !bk.t || bk.def || bk.k) return;
          var cX = String(bk.t).replace(/^[①-④㉠-㉥ㄱ-ㅎA-D]\s*\n?\s*(?:\((?:O|X)\)\s*)?/, '');
          var bN = norm(cX.replace(/\[\[|\]\]/g, ''));
          if (bN && (bN === akN || bN === akCore || (akCore.length >= 18 && bN.indexOf(akCore) === 0))) bk.skip = 1;
        });
      }
    }
    /* 수진 님: 해설 카드는 '풀이 → 오답 → 해석' 순서로 읽히게. 라벨 블록만 있던 자리끼리 순서를 바꾸고
       일반 문단 자리는 그대로 둔다(경찰 기출 해설 등 라벨 없는 해설은 영향 없음) */
    var LAB_ORDER = { '풀이': 1, '오답': 2, '해석': 3, '원문': 4 };
    var labSlots = [];
    blocks.forEach(function (bk, i) { if (bk.k) labSlots.push(i); });
    if (labSlots.length > 1) {
      var labSorted = labSlots.map(function (i) { return blocks[i]; }).sort(function (a, b) {
        return (LAB_ORDER[a.k] || 9) - (LAB_ORDER[b.k] || 9);
      });
      labSlots.forEach(function (i, n) { blocks[i] = labSorted[n]; });
    }
    /* 원문 카드의 (a)~(d)를 지금 화면의 보기 알파벳으로 맞춘다 */
    var omap = origLetterMap(q, it);
    /* 해설 속 ①~④ 선지 카드도 위 보기 순서(it.order)와 똑같이 A·B·C·D로 맞춘다 */
    var ordMap = null;
    if (it && it.order && it.order.length === 4) {
      var opSlots = [], opItems = {};
      blocks.forEach(function (bk, idx) {
        if (!bk.k && bk.t) {
          var om1 = String(bk.t).match(/^([①-④])(?=[\s(\[])/);
          if (om1) {
            var oi0 = '①②③④'.indexOf(om1[1]);
            opSlots.push(idx);
            opItems[oi0] = bk;
          }
        }
      });
      if (opSlots.length === 4 && opItems[0] && opItems[1] && opItems[2] && opItems[3]) {
        ordMap = {};
        it.order.forEach(function (origIdx, pos) {
          var slotIdx = opSlots[pos];
          blocks[slotIdx] = opItems[origIdx];
          ordMap[slotIdx] = 'ABCD'.charAt(pos);
        });
      }
    }
    var rightDisplayKey = ordMap ? 'ABCD'.charAt(ai) : (revMap[Number(q.a) || 0] || '①②③④'.charAt(Number(q.a) || 0));
    if (q.cmp && q.cmp.length) h += cmpBlockHtml(q);
    if (neg && hasAns) h += '<div class="fb-whywrong">' + (q.fx === '-' ? '🔎 왜 정답이 없는지 — 아래 해설' : '🔎 왜 틀린 문장인지 — 아래 해설') + '</div>';
    if (fixFirst && blocks.length && blocks[0].t && String(blocks[0].t).trim() === String(sents[0]).trim()) blocks[0].skip = true;
    /* 12/13: 위 '바르게 고친 문장'과 글자가 똑같은 선지 해설 줄은 두 번 보이지 않게 뺀다 (같은 문장 반복 = 새 정보 없음, cri-park-515) */
    if (noFbKey) {
      var fixN = function (s) { return String(s).replace(/\[\[|\]\]/g, '').replace(/^\s*[①-④]\s*(?:\((?:X|O)\)\s*)?/, '').replace(/[\s.]+$/g, '').replace(/\s+/g, ' ').trim(); };
      var fixNorm = fixN(fixTxt);
      /* 12/13: 해설 첫 줄이 '③이 가장 적절하지 않아요. <고친 문장>'이면 안내 문장을 떼고 비교 — 같은 문장 두 번 반복 막기(130문항) */
      var fixNM = function (s) { return fixN((META_HEAD ? String(s).replace(META_HEAD, '') : String(s)).replace(/^\s*(?:그래서|따라서|그러므로|즉|여기서)\s*,?\s*/, '')); };
      blocks.forEach(function (bk) { if (bk.t && !bk.k && !bk.def && (fixN(bk.t) === fixNorm || fixNM(bk.t) === fixNorm)) bk.skip = true; });
      /* 12/23 (IMG_5766): fb-fix와 사실상 같은 첫 본 해설 줄은 생략하고, 정답 선지(A (X)) 해설이
         fb-fix와 같은 문장 + '~다고 한 게 틀렸어요.' 꼬리뿐이면 겹치는 문장은 빼고 꼬리만 그린다.
         글자 2개 묶음 Dice 유사도 — 다른 문장·B·C·D (O) 카드는 건드리지 않는다. */
      var fixSim = function (a, b) {
        var A = norm(fixN(a)), B = norm(fixN(b)), ma = {}, mb = {}, k = 0, i, tot;
        if (A.length < 8 || B.length < 8) return 0;
        for (i = 0; i < A.length - 1; i++) ma[A.substr(i, 2)] = (ma[A.substr(i, 2)] || 0) + 1;
        for (i = 0; i < B.length - 1; i++) mb[B.substr(i, 2)] = (mb[B.substr(i, 2)] || 0) + 1;
        for (i in ma) if (mb[i]) k += Math.min(ma[i], mb[i]);
        tot = A.length + B.length - 2;
        return tot > 0 ? 2 * k / tot : 0;
      };
      var firstPlain = -1;
      for (var bi0 = 0; bi0 < blocks.length; bi0++) {
        if (blocks[bi0].t && !blocks[bi0].k && !blocks[bi0].def && !/^[①-④]/.test(String(blocks[bi0].t).trim())) { firstPlain = bi0; break; }
      }
      blocks.forEach(function (bk, bi) {
        if (!bk.t || bk.k || bk.def) return;
        var sT = String(bk.t).trim();
        if (!/^[①-④]/.test(sT)) {
          if (bi === firstPlain && fixSim(sT, fixTxt) >= 0.68) bk.skip = true;
          return;
        }
        var oBody = sT.replace(/^[①-④]\s*(?:\(\s*[OX]\s*\))?\s*/, '');
        var oSep = oBody.match(/[.!?]\s+/);
        if (oSep) {
          var oFirst = oBody.slice(0, oSep.index + 1), oRest = oBody.slice(oSep.index + oSep[0].length).trim();
          if (oRest && oRest.length <= 90 && /틀렸|틀려|아니|않|못/.test(oRest) && fixSim(oFirst, fixTxt) >= 0.95) {
            bk.t = sT.replace(oBody, oRest);
          }
        }
      });
    }
    /* 📊 표·나열 접기 (2026-12-25 · 뇌과학 TOP 5 #2): 슈나이더 10분법 같은 긴 목록형 표(4줄 이상·140자 이상)는
       기본 <details>로 접어 핵심 해설이 맨 위에 바로 보이게 한다 — 탭하면 전체 표가 펼쳐진다 */
    var TBL_ROW = /^(?:【|❙|∙|•|·|구\s*분\s*[·|]|\|)/;
    (function () {
      var ti = 0;
      while (ti < blocks.length) {
        var b0 = blocks[ti];
        if (!b0 || b0.skip || b0.k || b0.def || !b0.t || !TBL_ROW.test(String(b0.t).trim())) { ti++; continue; }
        var tj = ti, tlen = 0;
        while (tj < blocks.length) {
          var bx = blocks[tj];
          if (!bx || bx.skip || bx.k || bx.def || !bx.t) break;
          var tx = String(bx.t).trim();
          if (!TBL_ROW.test(tx)) break;
          tlen += tx.length; tj++;
        }
        if (tj - ti >= 4 && tlen >= 140) {
          for (var tk = ti; tk < tj; tk++) blocks[tk].tbl = 1;
          blocks[ti].tblOpen = 1; blocks[ti].tblN = tj - ti;
          /* 표 제목은 【…】·'구분 ·'으로 시작할 때만 요약줄에 쓴다 — 첫 줄이 그냥 목록 항목이면 줄 수만 */
          blocks[ti].tblT = /^(?:【|구\s*분)/.test(String(b0.t).trim())
            ? String(b0.t).replace(/[【】❙]/g, '').replace(/\s+/g, ' ').trim().slice(0, 26) : '';
        }
        ti = (tj > ti) ? tj : ti + 1;
      }
    })();
    var tblOpen = false;
    blocks.forEach(function (bk, i) {
      if (bk.skip) return;
      if (tblOpen && !bk.tbl) { h += '</div></details>'; tblOpen = false; }
      if (bk.tblOpen) {
        h += '<details class="fb-tbl"><summary><span>📊 표 펼쳐 보기</span><i>' + esc(bk.tblT || '') + (bk.tblT ? ' · ' : '') + bk.tblN + '줄</i></summary><div class="fb-tbl-in">';
        tblOpen = true;
      }
      if (bk.def) {
        h += defBlockHtml('', bk.def.map(function (r) { return defRow(r[0], T(r[1])); }));
        return;
      }
      if (bk.k) {
        var cls = bk.k === '해석' ? 'tr' : (bk.k === '풀이' ? 'sol' : (bk.k === '원문' ? 'orig' : 'wrong'));
        var ohit = { on: false };
        var kb = bk.k === '원문' ? origTextFix(bk.b, omap, ohit) : bk.b;
        var kli = bk.k === '원문' ? bk.li.map(function (x) { return origTextFix(x, omap, ohit); }) : bk.li;
        h += '<div class="fb-sec ' + cls + '"><div class="fb-sec-k">' + esc(bk.k === '원문' ? (ohit.on ? '켈리 답지 원문 · 현재 보기 기준' : '켈리 답지 원문') : bk.k) + '</div>' +
          (kb ? secBodyHtml(kb, T) : '') +
          (kli.length ? '<ul class="fb-sec-ul">' + kli.map(function (x) { return '<li>' + T(x) + '</li>'; }).join('') + '</ul>' : '') +
          '</div>';
        /* 연결어 문항은 해석 카드 바로 밑에 꿀팁 (원문 카드보다 위) */
        if (tip && !tipDone && bk.k === '해석') { h += tip; tipDone = true; }
        return;
      }
      var s = bk.t;
      /* v7.3.23b: '정답 B (㉠㉢㉤)'처럼 답만 다시 적은 줄은 위 정답 배지와 겹친다 — 핵심 박스로도 올리지 않는다 */
      if (hasAns && /^정답\s*[A-D①-④]\s*[(\[]/.test(String(s).trim())) return;
      /* ①~④ 해설 카드도 지금 화면의 A·B·C·D 배지를 단다 (네 줄이 다 없어도) */
      var fbKey = '';
      if (!ordMap) { var omk = s.match(/^([①-④])/); if (omk) fbKey = revMap['①②③④'.indexOf(omk[1])] || ''; }
      var op = optLineHtml(s, T, rightDisplayKey, wrong ? oxStmt(q) : null, ordMap ? ordMap[i] : fbKey);
      if (op) { h += op; return; }
      /* 12/23: [비교] 줄 — 📌 개념 정리(q.cmp)가 이미 같은 내용을 그리면 숨기고, 없으면 ' / '로 이어진 항목을 줄바꿈으로 나눈다 */
      var cmpg = s.match(/^(?:\[비교\]|비교\s*[:：])\s*([\s\S]*)$/);
      if (cmpg && cmpg[1].trim()) {
        if (q.cmp && q.cmp.length) return;
        h += '<p class="fb-key"><span class="fb-tag">비교</span>' + cmpg[1].trim().split(/\s*\/\s*/).map(function (x) { return T(x); }).join('<br>') + '</p>';
        return;
      }
      var tg = s.match(/^\[(정답|핵심|해설|포인트|주의)\]\s*([\s\S]*)$/);
      if (tg && tg[2].trim()) { h += '<p class="fb-key"><span class="fb-tag">' + esc(tg[1]) + '</span>' + T(tg[2].trim()) + '</p>'; return; }
      /* 정답 줄과 거의 같은 문장을 핵심 박스로 또 보여주면 두 번 읽게 되니 일반 문단으로만 */
      var sN = norm(s);
      if (hasAns && blocks.length > 1 && sN.length > 10 && (sN === ansN || sN.indexOf(ansN) >= 0 || ansN.indexOf(sN) >= 0)) {
        h += '<p class="fb-p">' + T(s) + '</p>';
        return;
      }
      /* v7.3.23: 보기 기호(①②③④·㉠)·(O)/(X)를 떼고 견주어, 핵심 박스와 같은 문장이 보기 카드에 또 나오지 않게 */
      var sCmp = String(s).replace(/^[①-④㉠-㉥ㄱ-ㅎ]\s*(?:\((?:O|X)\)\s*)?/, '');
      var isCore = !!coreTxt && (norm(s) === norm(coreTxt) || norm(sCmp) === norm(coreTxt));
      if (isCore) return;                     /* 위 핵심 박스에서 이미 보여 줬다 */
      if (/^[①-④]/.test(s) || /^[-·•]/.test(s)) h += '<p class="fb-li">' + T(s) + '</p>';
      else if (i === 0 && !coreTxt && !noFbKey && !autoKeyTxt) h += '<p class="fb-key">' + T(s) + '</p>';
      else h += '<p class="fb-p">' + T(s) + '</p>';
    });
    if (tblOpen) h += '</div></details>';
    h += mnHtml;
    if (tr) {
      h += '<div class="fb-tr"><b>해석</b>' + esc(tr) + '</div>';
      if (tip && !tipDone) { h += tip; tipDone = true; }
    }
    if (orig) {
      var o2hit = { on: false };
      var origFixed = origTextFix(orig, omap, o2hit);
      h += '<div class="fb-sec orig"><div class="fb-sec-k">' + (o2hit.on ? '켈리 답지 원문 · 현재 보기 기준' : '켈리 답지 원문') + '</div>' +
        '<p class="fb-sec-b">' + esc(origFixed) + '</p></div>';
    }
    /* 해석 카드가 없는 연결어 문항은 피드백 맨 아래(출처 위)에 붙인다 */
    if (tip && !tipDone) { h += tip; tipDone = true; }
    if (q.ex) {
      /* 라벨이 이미 '쉬운 예'라 본문 앞의 '예) '는 떼고 보여준다(수진 님 12/05: '쉬운 예예)'로 겹쳐 보임) */
      var exBody = String(q.ex).replace(/^\s*예\s*\)\s*/, '');
      /* v7.2: 위 해설을 거의 그대로(글자묶음 80%↑) 되풀이하는 '쉬운 예'는 같은 말을 두 번 읽게 하니 숨긴다 */
      if (oxContain(exBody, q.e || '') < 0.8)
      h += '<div class="fb-ex"><span class="fb-ex-k">🔎 쉬운 예</span>' +
        (isPol ? hlText(revChoiceTxt(exBody)) : esc(exBody)) + '</div>';
    }
    if (src) h += '<div class="fb-src">' + esc(src) + '</div>';
    h += chkNoteHtml(q);   /* 해설 맨 아래 — 정답이 의심되는 문항 안내 (12/14) */
    if (q.s !== 'cri') h += pnTipHtml(q.i, h);
    /* 12/15 ⑤: 문제 위에 있던 긴 📌 출처 줄을 해설 맨 아래로 내렸다 (수진 님 5가지 개선안 ⑤)
       · 문제를 풀 때는 출처보다 지문이 먼저 보여야 한다. 출처는 해설을 읽으며 '어느 교재 몇 번'을 확인하는 정보다 */
    if (q.src) h += '<div class="fb-src-line">' + srcChipHtml(q) + '</div>';
    HL_SEEN = null;
    return h;
  }

  /* <div class="fb-op"> 선지 한 줄 카드 */
  function optLineHtml(s, T, rightKey, oxArr, dispKey) {
    /* 기호 뒤에 공백·괄호가 와야 선지 카드로 본다. '㉠은 …'처럼 조사가 바로 붙은 문장은 일반 문단으로 */
    /* '㉢, ㉡'처럼 기호가 쉼표로 이어지는 나열은 보기 카드로 만들지 않는다 (수진 님 12/06 IMG_4157) */
    if (/^[㉠-㉩①-⑩]\s*[,·]/.test(String(s))) return '';
    var mm = String(s).match(/^(?:([①-④])|([㉠-㉥])|([ㄱㄴㄷㄹ가나다라])\s*(\.))(?=[\s(\[])\s*(?:\(([OX])\))?\s*([\s\S]*)$/);
    if (!mm) return '';
    var origK = mm[1] || mm[2] || (mm[3] + '.');
    var k = dispKey || origK;
    var ox = mm[5] || '';
    var rest = (mm[6] || '').trim();
    if (!rest) return '';
    /* ①②③④ 지문 판정이 있으면 해설 속 작은 O/X 대신 O·X 글자 칩으로 (틀린 문제에서만 넘어온다) */
    var oi = oxArr && /^[①-④]$/.test(origK) ? '①②③④'.indexOf(origK) : -1;
    var jv = oi >= 0 ? oxArr[oi] : '';
    /* 선지 해설에 '이름 : 뜻' 정리 줄이 이어지면 한 카드 안에서 줄을 나눈다 (수진 님 12/05) */
    var restHtml = rest.split('\n').map(function (ln, ix) {
      var dm2 = ln.match(DEF_LINE);
      if (!dm2) return T(ln);
      return (ix ? '<br>' : '') + '<b class="def-k">' + esc(dm2[1]) + '</b> : ' + T(dm2[2]);
    }).join('');
    /* 선지 카드는 선지 문장 + '해설 : …' 두 줄이 한 칸에 묶여도 형광펜은 합쳐 2개까지만 (선지 하나 설명 = 2개 상한) */
    restHtml = hlCapHtml(restHtml, false, true);
    return '<div class="fb-op' + (rightKey && k === rightKey ? ' right' : '') + '">' +
      '<span class="fb-opk">' + esc(k) + '</span>' +
      (jv ? judgeMark(jv, 'big') : (ox ? '<span class="fb-ox ' + (ox === 'O' ? 'o' : 'x') + '">' + ox + '</span>' : '')) +
      '<span class="fb-ot">' + restHtml + '</span></div>';
  }

  /* 경찰 과목 해설 하이라이트 (수진 님: 중요한 부분만 빨간 밑줄)
     · 빨간 밑줄 = data.js 해설에 직접 넣어 둔 [[핵심구문]] (문맥상 진짜 핵심만 골라 표시)
     · 파란색 = 죄 안 됨(무죄·성립하지 않음·위법성 조각) — 판례 부정 ▲와 같은 색, 주황 점선 = 숫자·조문
     · 실제 색은 style.css 끝 '🎨 형광펜 색 사전' 한 곳에서만 정한다
     · 단어를 기계적으로 훑어 첫/끝 어절에 밑줄을 치던 규칙은 엉뚱한 곳에 찍혀서 걷어 냈다 */
  var TRAP_PATTERNS = [
    /* 1. 파란색 (죄 안 됨 / 무죄 / 조각됨) - 부정형을 먼저 매칭해 긍정형에 먹히지 않게 함 */
    [/(?:성립하지\s*(?:않(?:는다|습니다|음|고|아|요|은|을|았|었|기|게)?|아니한다)|성립할\s*수\s*없(?:다|습니다|음|어|었|던)?|불성립)/g, 'guilt'],
    [/(?:죄가\s*(?:되지\s*(?:않(?:는다|습니다|요|은|을|았|었|기|게)?|아니한다)|안\s*된다|성립하지\s*않(?:는다|습니다|요|은|을|았|었|기|게)?))/g, 'guilt'],
    [/(?:죄책을\s*지지\s*않(?:는다|습니다|요|은|을|았|었|기|게)?)/g, 'guilt'],
    [/(?:처벌되지\s*않(?:는다|습니다|요|은|을|았|었|기|게)?|처벌할\s*수\s*없(?:다|습니다|음|어|었|던)?|벌하지\s*(?:않(?:는다|습니다|아니한다|요|은|을)|아니한다))/g, 'guilt'],
    [/(?:불가벌적\s*사후행위|불가벌)/g, 'guilt'],
    [/(?:위법성(?:이|\s*자체가)?\s*조각된다|책임이\s*조각된다|고의가\s*조각된다)/g, 'guilt'],
    [/무죄/g, 'guilt'],

    /* 2. 주황 점선 (숫자·조문·기간) */
    [/제\s?\d+조(?:의\s?\d+)?/g, 'num'],
    [/\d+(?:\.\d+)?(?:년|개월|일|시간|분|초|%|퍼센트|회|명|개|cm|kg)/g, 'num']   /* v7.3.94: '0.4cm'가 '0.' 뒤 '4cm'만 칠해지던 것 — 소수점까지 한 덩어리로 */
  ];
  /* ---------- 판례 결론 색 (수진 님 12/06 IMG_4150) ----------
     "판례 부정은 파란색 세모, 긍정은 빨간색 동그라미, 그 외 중요한 건 노란색 형광펜"
     · 판례 문장에서 결론이 긍정(성립·인정·적법·가능·타당)이면 ⭕ 빨강
     · 결론이 부정(불성립·무죄·위법·해당 없음)이면 ▲ 파랑
     · 판례가 아닌 핵심 구문은 핵심 키워드 민트(.hl-key/.hl-pdf)로 통일한다 (12/06 형광펜 3계층 이후) */
  var CASE_SIG = /(판례|대법원|대판|전원합의체|선고\s*\d{4}[도다그]|\d{4}\s*[도다그]\s*\d+|결정\s*\d{4}|판결)/;
  var CASE_NEG = /(성립하지\s*않(?:는다|습니다|음|고|아요|아|요|은|을|았|었|기|게|도록)?|인정되지\s*않(?:는다|습니다|음|고|아요|아|요|은|을|았|었|기|게)?|해당(?:하지|되지)\s*않(?:는다|습니다|음|고|아요|아|요|은|을|았|었|기|게)?|되지\s*않(?:는다|습니다|음|고|아요|아|요|은|을|았|었|기|게)?|지\s*않(?:는다|습니다|음|고|아요|아|요|은|을|았|었|기|게)?|아니(?:다|된다|합니다|하다|함|에요|예요|고|었|었던)|없(?:다|습니다|음|는|을|어요|어|었|던|고|네|지|이|게|으면|어도|다는(?:\s?점)?)|불성립|무죄|위법(?:하다|이다|함)|불가(?:하다|능하다|함)|부정(?:된다|한다|함)|무효(?:이다|다|함)|배제(?:된다|한다|함)|허용되지\s*않|조각(?:된다|한다|함|될|되었|됨)?)/;
  var CASE_POS = /(성립(?:한다|됩니다|함|된다)|인정(?:된다|됩니다|함|한다)|적법(?:하다|이다|함)|가능(?:하다|함)|타당(?:하다|함)|해당(?:한다|됩니다|함)|정당(?:하다|함)|허용(?:된다|합니다|함)|유효(?:하다|함)|긍정(?:된다|한다|함))/;
  /* 문장 단위로 끊는다 — 마침표·물음표·느낌표 뒤에 띄어쓰기가 오면 문장 끝 */
  function splitSents(t) {
    var s = String(t || ''), out = [], cur = '';
    for (var i = 0; i < s.length; i++) {
      var c = s.charAt(i);
      cur += c;
      if ((c === '.' || c === '?' || c === '!') && (i + 1 >= s.length || s.charAt(i + 1) === ' ' || s.charAt(i + 1) === '\n')) {
        if (cur.trim()) out.push(cur.trim()); cur = '';
      } else if (c === '\n') {
        if (cur.trim()) out.push(cur.trim()); cur = '';
      }
    }
    if (cur.trim()) out.push(cur.trim());
    return out.length ? out : [s];
  }
  /* 판례 문장의 결론을 찾는다 — 마지막 절(쉼표·가운뎃점 뒤)에서 판정하고,
     긍정·부정이 둘 다 나오면 문장 끝에 가까운 쪽을 결론으로 본다 */
  var CASE_SUBCL = /^(?:으면|면|아도|어도|더라도|았더라도|었더라도|는데|으나|지만|으므로|므로|어서|아서|는(?!다|\s?(?:게|것|판례|취지))|은(?!\s?(?:게|취지))|을|음은|음을|음이)/;
  function caseHit(s) {
    if (!CASE_SIG.test(s)) return null;
    var cut = Math.max(s.lastIndexOf(','), s.lastIndexOf('·'));
    var tail = s.slice(cut + 1), seq = [], m;
    var re = new RegExp(CASE_NEG.source, 'g');
    while ((m = re.exec(tail))) seq.push({ v: 'neg', i: cut + 1 + m.index, len: m[0].length });
    re = new RegExp(CASE_POS.source, 'g');
    while ((m = re.exec(tail))) seq.push({ v: 'pos', i: cut + 1 + m.index, len: m[0].length });
    /* v7.3.35 (수진 님 12/14 '제대로 고쳐') — '반환·폐기하지 않으면 그때 기수가 돼요'의 '폐기하지 않'처럼
       조건(~으면)·양보(~아도·~더라도)·꾸밈(~는 행위·~은 공모자)·인용(~다는 게) 속 부정어는 그 문장의 결론이 아니다.
       결론이 아닌 말을 파랑으로 칠하면 '배임죄가 된다'는 판례가 '안 된다'로 읽힌다 (26문장) */
    seq = seq.filter(function (h) { return !CASE_SUBCL.test(s.slice(h.i + h.len, h.i + h.len + 6)); });
    if (!seq.length) return null;
    seq.sort(function (a, b) { return a.i - b.i; });
    var hit = seq[seq.length - 1];
    /* '지 않습니다'만 칠하면 동사가 떼어져 보인다 — 앞 단어('삼지 않습니다')까지 끌어온다 */
    if (/^지\s?않/.test(s.slice(hit.i, hit.i + hit.len))) {
      var k = hit.i;
      while (k > 0 && hit.i - k < 4 && !/[\s,·.()\[\]"'”’]/.test(s.charAt(k - 1))) k--;
      if (k < hit.i) { hit.len += hit.i - k; hit.i = k; }
    }
    /* v7.3.102 (2026-12-25 · L-02): '아니에요·없다·않는다'처럼 서술어 꼬리만 단독으로 칠하지 않는다
       — 바로 앞 명사구(최대 두 어절·14자)까지 끌어오고, 앞말이 없으면 결론색을 버린다 */
    var PURE_TAIL = /^(?:아니(?:다|된다|합니다|하다|함|에요|예요|고|었|었던|라)|아닌|없(?:다|습니다|음|는|을|어요|어|었|던|고|네|지|이|게|으면|어도|다는(?:\s?점)?)|않(?:는다|습니다|음|고|아요|아|요|은|을|았|었|기|게|도록)?)$/;
    if (PURE_TAIL.test(s.slice(hit.i, hit.i + hit.len))) {
      var k2 = hit.i, sp = 0;
      while (k2 > 0 && hit.i - k2 < 14) {
        var c2 = s.charAt(k2 - 1);
        if (/[,·.()\[\]"'”’\n]/.test(c2)) break;
        if (c2 === ' ') { if (sp >= 2) break; sp++; }
        k2--;
      }
      /* 14자에서 끊겨 낱말 중간이면 그 조각은 버리고 다음 어절부터 */
      if (k2 > 0 && !/[\s,·.()\[\]"'”’\n]/.test(s.charAt(k2 - 1))) {
        while (k2 < hit.i && s.charAt(k2) !== ' ') k2++;
      }
      while (k2 < hit.i && s.charAt(k2) === ' ') k2++;
      if (k2 < hit.i) { hit.len += hit.i - k2; hit.i = k2; }
      else return null;
    }
    return hit;
  }
  /* ---------- 🎨 형광펜 3계층 (수진 님 12/06 IMG_4187~4192) ----------
     한 가지 노란색으로 다 칠하니 대분류·학자·세부 키워드가 뒤섞여 보였다.
     · 대분류 / 학파·큰 이론 틀   → 금색   (.hl-major)
     · 학자명 (중분류)            → 보라색 (.hl-scholar) — 하늘색은 판례 부정 ▲와 겹쳐서 바꿈 (12/06 리뷰)
     · 세부 핵심 키워드·법률 용어 → 민트색 (.hl-key)
     색만으로 구분하지 않는다 — 범례와 title 속성에 분류 이름을 함께 적는다. */
  /* 학자명 — 범죄학·경찰학·형사법 교재에 나오는 사람 이름 (표기 흔들림까지 함께) */
  var HL_SCHOLAR = hlUniq([
    '베카리아', '벤담', '포이에르바흐', '로크', '홉스', '루소', '몽테스키외',
    '롬브로조', '롬브로소', '페리', '가로팔로', '고링', '후튼', '셀던', '셸던', '셀든', '쉘던',
    '크레취머', '글룩부부', '글룩', '글루에크', '랑게', '슐징어', '허칭스', '메드닉', '아이젠크', '아이젱크',
    '위트킨', '제이콥스', '모핏', '모피트', '볼비', '보울비', '파블로프', '스키너', '반두라', '손다이크',
    '밀그램', '짐바르도', '프로이드', '아들러', '애들러', '콜버그', '피아제', '매슬로우', '클렉클리', '클레클리',
    '라까사뉴', '라카사뉴', '타르드', '따르드', '뒤르켐', '뒤르껭', '뒤르껨', '뒤르케임', '듀르켐',
    '프린스', '하멜', '리스트', '케틀레', '게리', '콩트', '마르부르그', '폴락',
    '쇼우', '쇼', '쇼와 맥케이', '쇼·맥케이', '맥케이', '멕케이', '버제스', '버지스', '웹', '파크', '머튼', '코헨',
    '클로워드', '클라워드', '올린', '오린', '밀러', '펠슨', '펠손',
    '매츠', '맛차', '마차', '마짜', '사이크스', '서덜랜드', '수더랜드', '크레시',
    '글레이저', '글래저', '그레이저', '에이커스', '애커스', '터크', '퀴니',
    '레머트', '탄넨바움', '베커', '고프만', '레크리스', '레클리스', '렉클리스', '레클레스', '렉클레스',
    '허쉬', '허시', '갓프레드슨', '샘슨', '라웁', '엘리엇', '애그뉴', '에그뉴',
    '클라크', '클락', '코니쉬', '볼드', '클라이니히', '브랜팅햄', '윌슨', '켈링', '셔먼',
    '제프리', '뉴먼', '뉴만', '홈즈', '슈나이더', '린드', '슈툼플', '하워드',
    '멘델존', '멘델손', '레페토', '헤이건', '슈어', '슈벤딩거', '울프강', '티틀', '볼머',
    '나긴', '포가스키', '패터노스터', '이오반니', '페라쿠티', '폭스', '엑스너', '프라이', '위스타',
    '나이(Nye)',
    '마르크스', '보스탈', '골드슈타인', '골드스타인', '에릭슨', '오그번',
    '손베리', '숀베리', '쏜베리', '패터슨',
    /* 경찰학·행정학 */
    '아샤펜부르크', '테일러', '페이욜', '베버', '앨더퍼', '허즈버그', '허츠버그', '맥그리거',
    '브룸', '룩셈버그', '아지리스', '레윈', '레빈', '맥클랜드', '맥클리랜드', '파슨스',
    '사이먼', '사이몬', '무니', '워커', '헤일', '필딩', '하이덴하이머', '스피처', '콘하우저',
    '델라트르', '엘렌베르거', '칼리카크', '그린버그', '쉐이퍼', '섀퍼',
    /* 형사법 */
    '벨링', '마이어', '웰첼', '라드브루흐', '예링', '메츠거',
    '셀린', '프로이트', '펠드버그', '고다드', '체스니-린드', '메스너', '매스너', '헨티히', '버식', '니더호퍼', '윌킨스', '덕데일', '맛짜', '힌델링', '힌델랑', '크로이쯔베르크', '브레이스웨이트', '막스 베버', '로버트 필', '오거스트 볼머', '봉거', '마이호퍼', '챔블리스', '스차퍼', '달가드', '아바딘스키', '드버거', '로벅', '크로이츠베르크', '스펠만', '톤리', '피어슨', '지오다노', '엘더퍼', '헨리 필딩', '패링턴', '아담스', '존 하워드', '로렌츠', '크리스티안센', '슬로슨', '사이드만', '디니츠', '힌들랑', '클리너드', '스피처', '리켄', '바톨라스', '콜빈', '크링그렌', '블랑코', '파링턴', '레크레스', '로젠펠드', '사무엘 워커', '브라이어', '필리아빈', '크랜던', '하이덴 하이머', '오스카 뉴먼', '미할로프스키', '사익스', '포이에르바하', '매드닉', '워렌', '왈도', '머피', '체스니린드', '하더웨이', '맥킨리', '호프만', '블라우', '시겔', '에버딘스키', '에이버딘스키', '맥데빗', '카스피', '크레펠린', '스코건', '칼멘', '크링글렌', '슈푸르츠하임', '라바터', '월터스', '헌스타인', '미쓰', '메이어', '매케이', '펜로즈', '뢰버', '사빌', '클리블랜드', '셀러스', '아미르', '매셔르슈미트', '브론너', '머레이', '트렘블리', '엘리스', '맥드빗', '레들', '와인맨', '아이히호른', '린드스미스', '던햄', '클리나드', '트레비노', '그로브스', '파우스트', '페링턴', '크로우', '슈베딩거', '로렌츠와 위그', '에크·스펠만', '미스·마이어', '미쓰와 메이어', '로우·걸리', '버식·웹', '포터·롤러', '힐리·브론너',
    /* 12/23 verify 게이트 2번: 학자 사전·두문자 토큰 중 HL_SCHOLAR 누락 12개 — data·lib 문맥 확인(일반 낱말 오탐 0) 후 추가 */
    '마츠아', '마츠', '크래페린', '셸든', '브렌팅햄', '세이드만', '슐싱어', '아그뉴', '에크', '월튼', '타넨바움', '태넌바움', '토비', '호체', '히르시',
    /* 12/23 (IMG_5821): '힐리(W. Healy) · 글룩부부'처럼 ·로 이어진 복수 학자명 중 앞 이름이 빠져 있던 학자 —
       data·lib 문맥 확인(모두 학자명으로만 쓰임) 후 추가. '글륙부부' 오타 항목은 '글룩부부'로 교정하며 제거 */
    '힐리', '데일리', '로우', '웨스트', '쥬크',
    /* 12/24 (IMG_5886): '미스(Miethe)'가 빠져 '마이어'만 보라로 칠해지던 누락 + 범죄학 '학자명(영문성)' 전수 스캔에서
       HL_SCHOLAR에 없던 학자명 — data·lib 문맥 확인(일반 낱말 오탐 0) 후 추가. '리스'는 '리스(임대차)' 일반어와 겹쳐 제외 */
    '미스', '헤어', '그로스', '고든', '라이스', '에드워드', '스트롱', '깁스', '포스트', '파셀', '멀렌', '에이크혼',
    '버크', '알렌', '모리스', '포겔', '로빈슨', '폴리', '고프', '블랙', '글루에크', '롭',
  ]);
  /* 대분류·학파·큰 이론 틀 — 금색 */
  var HL_MAJOR = hlUniq([
    '고전주의', '신고전주의', '실증주의', '공리주의', '쾌락주의', '다원주의',
    '환경학파', '사회학파', '생물학파', '실증학파', '고전학파', '근대학파', '범죄인류학파',
    '형법이론', '형벌이론', '형사정책', '아노미',
    '생물학적 원인론', '심리학적 원인론', '사회학적 원인론', '범죄원인론',
    '낙인이론', '사회해체이론', '긴장이론', '일반긴장이론', '차별적 접촉이론', '차별적 기회구조이론',
    '하위문화이론', '중화기술이론', '사회통제이론', '사회유대이론', '자기통제이론',
    '일상활동이론', '합리적 선택이론', '상황적 범죄예방이론', '억제이론', '봉쇄이론',
    '사회과정이론', '사회구조이론', '생애과정이론', '발달이론', '통합이론', '일반이론',
    '문화갈등이론', '계급문화이론', '집단갈등이론', '권력통제이론', '체형이론',
    '상황적 범죄예방', '환경설계', '합리적 선택', '사회계약설',
    /* 12/22 (수진 님 cri-park-491): 맛차·마차의 표류(드리프트)·중화기술도 이론 낱말로 칠한다 */
    '중화기술', '표류', '표류이론', '드리프트', '드리프트이론',
    /* 12/23 (IMG_5822): '아노미'+'이론'이 두 색으로 쪼개지던 복합 이론·개념명 — 통째로 한 덩어리로 칠한다
       (띄어쓴 '아노미 이론'·'사회유대 이론'은 hlRe가 이론·학파 앞을 \s?로 받으므로 같은 항목 하나로 둘 다 잡힌다) */
    '아노미이론', '차별접촉이론', '사회학습이론', '제도적 아노미이론', '차별적 기회이론', '학습이론',
    '고전주의 범죄학파', '실증주의 범죄학파', '고전주의 범죄학이론', '고전주의 범죄이론', '고전학파 범죄이론', '다원주의 갈등이론',
    '행동주의 학습이론', '미시 학습이론',
    /* 12/24 (IMG_5845·5846·5851·5853): 띄어쓴 복합 이론·학파 이름이 뒤 조각('학습이론'·'하위문화이론'·'긴장이론')만
       칠해지고 앞 수식어(사회적·비행적·일반·폭력적…)는 떨어지던 문제 — hlRe가 빈칸을 \s?로 받으므로 전체 이름을 한 항목으로 넣어
       '… 이론'·'…이론' 둘 다 한 덩어리로 칠한다. '새로운·다른·대표적·주요·기존·이·그·어떤' 같은 일반 수식어는 넣지 않는다 */
    '사회적 학습이론', '비행적 하위문화이론', '비행 하위문화이론', '일반 긴장이론', '폭력적 하위문화이론', '폭력 하위문화이론', '폭력하위문화이론',
    '차별적 동일시이론', '차별적 강화이론', '차별 강화이론', '사회적 유대이론', '사회 유대이론', '일상 활동이론',
    '보수적 갈등이론', '급진적 갈등이론', '비판적 갈등이론', '구조적 선택이론', '동심원 이론', '재통합적 수치심 이론', '재통합적 수치이론',
    '발달범죄학 이론', '페미니스트 이론', '하류계층 하위문화이론', '깨진 유리창 이론', '깨어진 유리창 이론', '깨진유리창 이론',
    '성별 차이 이론', '사회갈등 이론', '차별적 교제 이론', '통합 갈등이론', '네트워크 이론', '심리학적 학습이론',
    '폭의 이론', '유일형 이론', '응보 이론', '전통적 억제이론', '문화일탈 이론', '기회구조이론', '갈등이론', '통제이론',
    '고전주의 학파', '실증주의 학파', '이탈리아 학파', '시카고 학파', '프로이드 학파',
    '고전주의 범죄학', '실증주의 범죄학', '신고전주의 범죄학', '신실증주의 범죄학', '평화구축 범죄학', '문화 범죄학',
    '페미니스트 범죄학', '갈등론적 범죄학', '급진적 범죄학', '마르크스주의 범죄학', '마르크스적 범죄학', '사회주의적 범죄학',
    '사회주의 범죄학', '페미니즘 범죄학', '환경 범죄학', '자유주의 범죄학', '계급주의 범죄학', '이탈리아 범죄학',
    '비판적 범죄학', '비판주의 범죄학', '생물학적 범죄학', '심리학적 범죄학', '통계학적 범죄학', '경험론적 범죄학',
    '실증주의적 범죄학', '이론적 범죄학',
    /* 12/25 (IMG_6213 · 반쪽 이론명 전수 스캔): 앞 수식어가 떨어지고 뒤 조각('문화이론'·'범죄원인론'·'실증학파'·'형벌이론'…)만
       칠해지던 띄어쓴 복합 이론·학파·범죄학 이름 — hlRe가 빈칸을 \s?로 받으므로 띄어쓴·붙여쓴 둘 다 한 덩어리로 잡힌다 */
    '하류계층 문화이론', '하층계급 문화이론',
    '생물학적 범죄원인론', '심리학적 범죄원인론', '사회학적 범죄원인론', '생물사회학적 범죄원인론',
    '이탈리아 실증학파', '이탈리아 범죄학파', '페미니스트 범죄이론', '페미니즘 범죄이론',
    '자기 통제 이론', '차별적 강제이론', '차별적 강압이론', '차별적 접촉강화이론', '차별적 동일화이론',
    '절대적 형벌이론', '상대적 형벌이론', '합일적 형벌이론', '사회적 상호작용이론', '피해자-가해자 상호작용이론',
    '제도적 아노미', '현대 사회생태이론', '사회생태이론', '물리적 환경설계', '1세대 환경설계', '2세대 환경설계', '심리학적 범죄이론',
    '상징적 상호작용이론'
  ]);
  /* 세부 핵심 키워드·법률 용어 — 민트색 */
  var HL_KEY = hlUniq([
    '죄형법정주의', '명확성의 원칙', '명확성원칙', '유추해석', '금지유추', '소급효', '영장주의',
    '위법수집증거', '전문법칙', '전문증거', '증거능력', '증명력', '특신상태', '자유심증', '공판조서', '보강증거',
    '친고죄', '반의사불벌죄', '공소기각', '기소유예', '구속적부심', '불심검문', '즉시강제',
    '행정대집행', '직접강제', '강제징수', '손실보상', '행정심판', '취소소송', '무효등확인소송',
    '부작위위법확인소송', '집행정지', '국가배상', '시보임용', '근속승진', '정보공개', '해산명령',
    '통고처분', '과태료', '질서위반행위', '비례의 원칙', '비례원칙', '법치주의',
    '위험방지', '외관적 위험', '오상 위험', '경찰권',
    '차별적 접촉', '사회통제', '중화기술', '일반예방', '특별예방', '암수범죄',
    '보호법익', '구성요건', '위법성', '책임조각', '미필적 고의', '인과관계', '정당방위', '긴급피난',
    '자구행위', '기대가능성', '공동정범', '간접정범', '상상적 경합', '실체적 경합', '법조경합',
    '신분범', '부작위', '포괄일죄', '합의론', '갈등론',
    '비교문화적', '통계적 접근', '종합과학성', '독립과학성', '규범과학', '경험과학', '사실학', '가치학문',
    '일탈', '해악학', '사회해악', '범죄통계', '자유의지', '생래적 범죄인', '격세유전', '범죄인류학',
    '내배엽', '중배엽', '외배엽', '세장형', '투사형', '비만형', '유전학적 열등성',
    '범죄포화', '자연범', '동심원', '문화전달', '기회구조', '하위문화', '사회유대', '자기통제',
    '범죄패턴', '핫스팟', '회복적 사법', '치료적 사법', '범죄예방', '쌍생아', '입양아', '우생학',
    '비행', '피해자', '피해자화', '재피해', '반복피해', '취약물품', '집합효율성', '무질서',
    '비공식적 사회통제', '깨진 유리창', '무관용', 'CPTED', '셉테드',
    '소질', '목적형주의자', '교육형주의자', '주관주의', '객관주의', '모방', '생리적 범죄인', '사회해체'
  ]);
  function hlUniq(a) {
    var o = {};
    return (a || []).filter(function (x) { return x && !o[x] && (o[x] = 1); });
  }
  function hlRe(list, extra) {
    var t = hlUniq(list).slice().sort(function (a, b) { return b.length - a.length; })
      .map(function (x) {
        var e = x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s?');
        /* 12/23 (IMG_5822): '아노미 이론'·'하위문화 이론'처럼 이론·학파 앞을 띄어 쓴 형태도 같은 이름으로 잡는다 */
        return e.replace(/(이론|학파|원인론)$/, '\\s?$1');
      });
    if (extra) t = t.concat(extra);
    return new RegExp('(?:' + t.join('|') + ')', 'g');
  }
  var HL_SCHOLAR_RE = hlRe(HL_SCHOLAR);
  var HL_MAJOR_RE = hlRe(HL_MAJOR);
  var HL_MAJOR_PAT = /[가-힣]{2,8}(?:이론|학파)(?![적화])|[가-힣]{2,6}원인론/g;
  /* '이론' 앞에 붙어도 이론 이름이 아닌 말 — 머리글·일반명사 */
  var HL_MAJOR_BAD = { '기본이론': 1, '기초이론': 1, '현대이론': 1, '주요이론': 1, '초기이론': 1,
    '인성이론': 1, '인성구조이론': 1, '성격특성이론': 1, '합성이론': 1, '만족이론': 1, '특질이론': 1,
    '학자이론': 1, '동기위생요인이론': 1, '위생이론': 1, '목표설정이론': 1, '조건형성이론': 1,
    '양육이론': 1, '본성이론': 1, '예방이론': 1, '하위이론': 1, '구조이론': 1, '목적이론': 1,
    '결정이론': 1, '경제이론': 1, '노출이론': 1, '기대이론': 1,
    /* 12/24 (IMG_5884): 지시어·일반 명사구 + '이론'은 학술 이론명이 아니다 */
    '이이론': 1, '그이론': 1, '저이론': 1, '이학파': 1, '그학파': 1, '전문법칙의예외이론': 1 };
  /* 지시어·수식어가붙은 일반 명사구(이 이론·그 이론·새로운 이론…)는 hl-major로 치지 않는다 — 12/24 IMG_5884 */
  var HL_MAJOR_GENERIC = /^(?:이|그|저|이런|그런|저런|어떤|다른|대표|대표적|주요|모든|각|여러|해당|하나의|특정|기존|새로운|새|옛|위|본|이와|그와|어느)/;
  var HL_KEY_RE = hlRe(HL_KEY);
  var HL_TIER_NAME = { 'hl-major': '이론·학파', 'hl-scholar': '학자명', 'hl-key': '시험 포인트',
    'hl-pos': '긍정 · 그렇다·된다', 'hl-neg': '부정 · 아니다·안 된다',
    'hl-pair1': '같은 색 짝 1', 'hl-pair2': '같은 색 짝 2', 'hl-pair3': '같은 색 짝 3' };
  var HL_KEY_AUTO = false;
  /* 해설 하나를 그리는 동안(expHtml)만 켜지는 '이미 칠한 낱말' 목록 — 같은 말은 처음 한 번만 칠한다.
     판례 결론(⭕/▲)은 문장마다 뜻이 달라서 이 목록과 상관없이 매번 칠한다. */
  var HL_SEEN = null;
  function hlSeen(w) {
    if (!HL_SEEN) return false;
    var k = String(w).replace(/\s+/g, '');
    if (!k) return false;
    if (HL_SEEN[k]) return true;
    HL_SEEN[k] = 1;
    return false;
  }
  /* ---------- ⭕ 빨강 = 긍정 / ▲ 파랑 = 부정 — 해설 [[핵심구]]에도 판례와 같은 색 (v7.1) ----------
     · 빨강 hl-pos ⭕ : 그 말의 내용이 '맞다·된다' (정답 쪽 사실)
     · 파랑 hl-neg ▲ : 그 말의 내용이 '아니다·안 된다' (함정 쪽), 또는 핵심구가 스스로 부정을 말함
     · 민트 hl-key   : 이유·조건·배경, 긍정·부정이 섞인 말, 규칙으로 확실히 모르는 말
     읽기 시험: "핵심구 — 그렇다(빨강) / 아니다(파랑)" 가 법적으로 참이어야 한다. 아니면 민트.
     판정 순서 (tools/pn_rules.py 와 똑같다 — 한쪽을 고치면 gen_pn_block.py 로 다시 만든다)
       1. PN_OX  OX 지문 해설(자료실 OX · 문제은행 OX)의 핵심구 584개(435문항)는 사람이 하나씩 읽고 정한 표를 따른다 ('' = 민트)
       2. R0 바로 뒤가 '…고 한 부분이 틀렸어요·…는 함정' (인용된 틀린 주장) → 파랑, 주장이 부정으로 끝나면 민트
          R1 핵심구가 부정으로 끝남 (…않아요·아니에요·없어요·안 돼요·틀렸어요)          → 파랑
          R2 핵심구 바로 뒤가 부정 (…가 아니라 / … 기준으로 볼 수 없어요 / (… X) / …하면 틀려요) → 파랑
          R3 바로 앞이 '…아니라' (그 대신 맞는 말)                                    → 빨강
          R4 핵심구가 긍정 결론으로 끝남 (…성립해요·인정돼요·해당해요)                  → 빨강
       3. 그 밖은 민트. (v7 의 'OX 해설 문장에 부정어가 없으면 빨강' 추측 규칙은 v7.1 에서 없앴다) */
  var PN_NEG_END = new RegExp("(?:않(?:다|는다|습니다|아요|았다|았어요|음|고|은|는|아|지만|아도)?|아니(?:다|에요|예요|라|고|며|어서|므로|었다|었어요|지만|어도|한다|하다|함|하고)?|아닙니다|아님|없(?:다|어요|습니다|음|고|어|었다|었어요|는|지만|어도)?|못(?:해요|한다|합니다|함|하고|해)|안\\s?(?:돼요|된다|됩니다|되고|돼)|어렵(?:다|습니다|고)|어려워요|틀(?:렸어요|렸다|렸습니다|립니다|린\\s?거예요)|불가(?:능)?(?:하다|해요|합니다|함)?|불성립|무죄|부정(?:돼요|된다|됩니다|됨|해요|한다))['’\"”)\\].]*$");
  var PN_FOLL_NEG = new RegExp("^(?:\\s?\\(?\\s?X\\s?\\)|\\s?하면\\s?틀려|(?:[이가은는을를의에도]|으로|로|에는|에서|이라는|라는|이라|라)?\\s?(?:(?:기준|것|대상|경우)(?:[이가은는을를에도]|으로|로)?\\s?)?(?:볼\\s?수\\s?없|아니|않|없)(?!으면|다면|이면|면))");
  var PN_DBL_NEG = /(?:않는\s?것은\s?아니|않을\s?수\s?없|없다고\s?(?:볼|단정할|할)\s?수\s?없|아닌\s?것은\s?아니|없지\s?않|아니라고\s?(?:볼|할)\s?수\s?없)[가-힣]*$/;
  var PN_PREV_REPL = new RegExp("(?:아니라|대신)\\s?$");
  var PN_POS_END = new RegExp("(?:성립(?:해요|한다|합니다|됩니다|돼요|된다|함|했어요)|인정(?:돼요|된다|됩니다|해요|한다|됨|했어요|했다)|해당(?:해요|한다|합니다|됨|돼요|된다)|적법(?:해요|하다|합니다|함)|유효(?:해요|하다|합니다|함)|허용(?:돼요|된다|됩니다|됨)|가능(?:해요|하다|합니다|함)|긍정(?:돼요|된다|됩니다|됨))['’\"”)\\].]*$");
  var PN_QUOTE_WRONG = new RegExp("^[’'\"”]?\\s?(?:(?:이?라|다|냐)?고\\s?(?:한|하는|본|보는|봤|했|하면|쓴|적은)?|[이가은는을를]|라는|이라는|다는|란)?\\s?(?:부분|것|말|건|지문|서술|표현|내용)?[이은는가을를도]?\\s?(?:틀|잘못|오답|함정|옳지\\s?않|맞지\\s?않)");
  var PN_OX = {"cr17#02": {"사후에 판단": "n", "언제부터 사람인지 불명확": "", "사후적으로 판단": "nu", "제왕절개": "nu"}, "cr17#03": {"목적이나 계획적 의도는 필요 없습니다": "nu", "불확정적(미필적 고의)": "pu", "미필적 고의": "pu", "살인의 범의가 인정돼요": "pu", "인식이 불확정적": "pu", "사망의 결과에 대한 예견": "pu"}, "cr17#04": {"순간적인 폭행": "nu", "폭행치사죄": "", "경찰관을 폭행하여 추락시켜 사망케 한 경우": "nu"}, "cr17#05": {"흡수되지 않습니다": "pu", "실체적 경합": "", "유기": "p"}, "cr17#08": {"객관적으로 살인 실현에 실질적으로 기여": "pu", "단순한 범행의 의사나 계획": "nu", "외적 행위": ""}, "cr17#10": {"객관적·일률적": "", "구체적·개별적": "", "치료 필요성": ""}, "cr17#11": {"치료 필요성과 일상생활 지장": "pu", "일상생활 지장": "", "그러한 정도를 넘는 상처": "pu", "폭행에 의하여 생긴 경우": "pu"}, "cr17#14": {"물리적 힘": "", "유형력의 행사가 아니어서": "nu", "전화하면서 고성을 내거나": "nu", "전화대화를 녹음 후 듣게 하는": "nu"}, "cr17#15": {"신체 접촉을 필요로 하지 않습니다": "nu", "위협적 유형력 행사": "pu", "때릴 듯이 손발을 휘두르거나": "pu", "반드시 피해자의 신체에 접촉함을 필요로": "nu", "물건을 던지는 행위": "pu"}, "cr17#16": {"특수폭행죄는 반의사불벌죄가 아닙니다": "nu", "반의사불벌죄": "", "특수폭행죄": "nu", "명시한 의사에 반하여 공소를 제기할 수 없다": "nu"}, "cr17#17": {"사용 방법": "", "위험한 물건을 휴대한": "nu", "톡톡": "n"}, "cr17#18": {"인과관계를 인정했습니다": "pu", "화장실 창문 밖으로 숨으려다가": "pu", "당구 큐대로 화장실 문을 내리쳐 부수자": "pu"}, "cr17#19": {"전체 범행을 종합": "pu", "상습존속폭행죄": "", "폭행 습벽": "", "반복하여 저지르는 습벽": "pu", "단순폭행, 존속폭행 범행": "pu"}, "cr17#20": {"확인할 주의의무": "pu", "주의의무": "pu"}, "cr17#21": {"주의의무가 면제되지 않습니다": "nu", "주의의무": "pu"}, "cr17#22": {"계속적·반복적으로 종사": "pu", "보통 과실치상죄": "", "업무성": "nu", "건물을 비정기적으로 수리": "nu", "계속성을 가지지는 않았지만": "nu", "건물의 일부분을 임대한 경우": "nu"}, "cr17#23": {"운행 중의 교통사고가 아닙니다": "nu", "업무상과실치상죄": "", "운행 중": "nu", "화물차를 주차하고": "pu", "적재된 상자 일부가 떨어지면서": "pu"}, "cr17#24": {"예견하기 어렵습니다": "nu", "예견": "nu", "직원 몰래 후문으로 나가": "nu", "술을 더 마신 다음 후문으로 다시 들어와": "nu"}, "cr17#26": {"계속범이 아닙니다": "nu", "일정 기간 지속": "", "계속범": ""}, "cr18#01": {"공포심을 느낄 수 있는 자연인": "", "법인": "n"}, "cr18#04": {"정당한 취재 활동": "nu", "사회상규": "nu"}, "cr18#05": {"감금죄에 흡수": "", "협박": ""}, "cr18#06": {"강요죄": "", "통지": "p"}, "cr18#07": {"법률상 의무 없는 일": "", "법률상 의무 있는 일": "nu", "법률상 의무있는 일": "nu"}, "cr18#12": {"보호법익이 달라": "pu", "별개의 죄": "", "보호법익": "", "계속하여 미성년자를 불법하게 감금": "pu", "미성년자를 유인한 자가 계속하여": "pu"}, "cr18#13": {"가혹한 행위를 가한": "pu", "결과적 가중범이 아니에요": "nu", "체포·감금치사상죄": "", "가혹한 행위": "p", "생명 또는 신체에 대한 위험": "nu", "중체포감금죄": "nu"}, "cr18#15": {"미성년자의 자유권": "", "친부모": "p"}, "cr18#16": {"불법적 수단 없이": "nu", "불법적 수단": "n", "힘을 행사함이 없이": "nu", "불법적인 사실상의 힘을 행사함이 없이": "nu", "자녀에 대한 보호·양육을 계속하였다면": "nu"}, "cr18#18": {"남편의 아내에 대한 강간도 강간죄": "pu", "혼인관계가 실질적으로 유지": "pu", "아내를 간음": "pu", "남편이 반항을 불가능하게": "pu"}, "cr18#19": {"먼저": "", "인과관계": "pu"}, "cr18#20": {"폭행·협박을 시작한 때": "pu", "폭행·협박": "", "실제로 피해자의 항거가 불가능하게 되거나": "nu", "현저히 곤란하게 되어야만": "nu"}, "cr18#22": {"불법한 유형력을 행사": "pu", "의사에 반하는 유형력 행사": "", "항거를 곤란하게 할 정도까지 요하지 않아요": "nu", "불법한 유형력": "pu", "폭행행위 자체가 곧바로 추행": "pu", "추행보다 시간적으로 앞서": "nu", "항거를 곤란하게 할 정도에 이르러야": "nu"}, "cr18#23": {"성적 수치심을 일으키는 추행": "pu", "성적 수치심": "p", "보복의 의미": "pu", "입술, 귀, 유두, 가슴 등을 입으로 깨무는": "pu"}, "cr18#24": {"정상적인 판단능력과 대응·조절능력을 행사할 수 없는 상태": "", "술·약물": "", "술･약물 등에 의해": "pu", "대응･조절능력을 행사할 수 없는 상태": "pu", "완전히 의식을 잃지 않았다면": "pu"}, "cr18#26": {"강간치상죄의 기수": "", "상해": ""}, "cr18#27": {"당연한 결과": "n", "수치심과 장래에 대한 절망감": "nu", "음독자살하기에 이른 원인": "nu"}, "cr18#28": {"간음행위 자체": "", "대가": "", "동기": ""}, "cr18#29": {"위력에 의한 추행": "pu", "위력": "pu"}, "cr19#03": {"불특정 또는 다수인이 인식할 수 있는 상태": "", "전파될 고도의 가능성": "", "공연성": "pu"}, "cr19#04": {"불특정 다수에게 전파될 가능성": "nu", "특정된 소수": "n", "甲의 이웃 乙 및 피고인의 일행 丙 등이 있는 자리": "nu"}, "cr19#05": {"기사가 작성·보도되는 시점": "", "기자": ""}, "cr19#06": {"전체적·객관적": "", "중요한 부분": "", "다소 과장": "n"}, "cr19#08": {"질문에 답하는 과정": "nu", "질문에 대답하는 과정": "nu", "명예훼손죄가 성립하지 않습니다": "nu"}, "cr19#09": {"대치되는 개념": "", "진실한 사실에 한정되지 않아요": "nu", "진실한 사실": ""}, "cr19#10": {"출판물에 의한 명예훼손죄": "pu"}, "cr19#12": {"진실한 사실로 믿었고 그렇게 믿을 상당한 이유": "nu", "상당한 이유": ""}, "cr19#13": {"경멸적 감정의 표현": "pu", "모욕죄": "", "경멸적 감정": "", "아무것도 아닌 똥꼬다리 같은 놈": "nu"}, "cr19#14": {"추상적 판단·경멸적 감정": "pu", "추상적 판단": "p"}, "cr19#15": {"사회상규에 위배되지 않아": "nu", "사회상규": "nu", "한심하고 불쌍한 인간": "nu", "운영상 불합리성을 비난하는 글을 게시": "nu"}, "cr19#16": {"위법성이 조각됩니다": "nu", "기레기": ""}, "cr19#17": {"업무방해죄": "", "업무 자체를 방해한": "", "손님을 잃게 한": "", "불친절": ""}, "cr19#18": {"의사진행 업무": "pu", "종중 정기총회를 주재하는": "pu", "종중 회장의 의사진행업무": "pu"}, "cr19#19": {"업무방해죄가 성립하지 않습니다": "nu", "발언권·의결권": "nu"}, "cr19#20": {"위법한 업무": "n", "의료인이나 의료법인이 아닌 자": "nu", "의료기관을 개설하여 운영하는 행위": "nu"}, "cr19#21": {"위계에 의한 업무방해죄": "pu", "연습시킨": "p"}, "cr19#22": {"광고주들에 대한": "pu", "신문사들에 대한 업무방해죄는 안 돼요": "nu", "신문사": "n"}, "cr19#23": {"심대한 혼란이나 막대한 손해": "", "언제나 '위력'인 것은 아니에요": "nu", "전격적으로": "", "쟁의행위로서의 파업": "nu", "집단적으로 노무 제공을 중단": "nu", "언제나 업무방해죄에서 말하는 ‘위력’": "nu"}, "cr19#24": {"결과가 실제로 발생": "", "위험": ""}, "cr19#25": {"정당행위": "nu", "동기·목적·수단·방법을 종합하면": "", "1년 이상 관리비를 체납한 고액체납자": "pu", "이사회의 결의 및 시장번영회의 관리규정에 따라": "pu"}, "cr19#26": {"흡수되지 않습니다": "pu", "실체적 경합": "", "폭행": "pu"}, "cr19#27": {"법률상 권한이 없어도": "", "사실상의 주거 평온": "pu", "주거 평온": "p", "사실상": ""}, "cr19#28": {"사람의 주거": "p", "엘리베이터·공용계단·복도": "pu"}, "cr19#29": {"현실적인 승낙": "nu"}, "cr19#30": {"주거에 침입하는 행위": "", "예비 단계": "nu", "가스배관을 타고 오르다가": "nu", "그냥 뛰어내렸다면": "nu"}, "cr19#32": {"분쟁이 계속 중이더라도": "pu", "점유·관리": "", "분쟁": ""}, "cr19#33": {"정당한 쟁의행위로 인정되지 않으면": "", "주거침입죄가 되지 않습니다": "nu", "평소 출입이 허용되는 사업장": "nu", "직장폐쇄가 정당한 쟁의행위로 인정되지": "nu"}, "cr19#34": {"새로운 주거침입죄": "pu", "판결 확정 후의 거주": "pu", "판결 확정 후에도": "pu", "계속하여 당해 주택에 거주": "pu", "퇴거하지 않은 채": "pu"}, "cr19#35": {"주간에 주거침입을": "", "흡수되지 않고": "pu"}, "cr20#02": {"상속": ""}, "cr20#03": {"거라 절도가 안 돼요": "nu", "스스로 놓은": "n", "임대계약 종료 후 퇴거하면서": "nu", "냉장고의 전원을 켜둔 채": "nu", "종전부터 사용하던 냉장고": "nu"}, "cr20#06": {"있어 절도죄가 성립해요": "pu", "허락 없이 가져가": "pu", "허락 없이 가지고 나와": "pu", "이를 이용하여 통화를 하고": "pu", "정문 옆 화분에 놓아두고 간": "pu"}, "cr20#07": {"규정된 게 맞아요": "", "손괴의 죄에는 준용되지 않아요": "nu", "손괴": ""}, "cr20#08": {"친족상도례가 적용된다고 봤어요": "pu", "특경법": "", "특정경제범죄 가중처벌": "pu", "가중처벌되는 사기죄": "pu", "친족상도례": "pu"}, "cr20#09": {"소유자·점유자 모두와 친족관계": "pu", "적용되지 않아요": "-", "소유자·점유자": "", "친족상도례가 적용돼요": "pu", "소유자나 점유자의 어느 일방": "nu", "어느 일방과 사이에서만": "nu", "어느 일방과 사이에서만 친족관계가 있는 경우": "nu"}, "cr20#10": {"친족이어야 하는 건 아니에요": "", "피해자": "", "피해자와의 친족관계만 봐요": "pu"}, "cr20#11": {"절도죄로 보지 않았어요": "nu", "권원 없이": "n"}, "cr20#14": {"물색행위를 시작하기 전": "nu", "실행의 착수": "pu"}, "cr20#15": {"행위라 착수가 인정돼요": "pu", "더듬은": "p"}, "cr20#16": {"예비행위": "-", "착수가 아니에요": "nu", "손전등으로 비춰 본 것만으로는": "nu", "손전등으로 비추어 보았다면": "nu", "유리창을 통하여 그 내부": "nu"}, "cr20#17": {"‘야간에 침입’한 경우예요": "", "낮": "n", "낮에": "n", "주간에 주거에 침입": "nu", "야간에 절취행위": "nu"}, "cr20#18": {"절도행위를 시작해야": "", "특수절도의 착수가 아니에요": "nu", "시정장치를 손괴한 것만으로는": "nu", "시정장치를 손괴하다가": "nu", "낮에 빈집의 출입문 시정장치를 손괴": "nu"}, "cr20#19": {"위법성 평가에 포함된다고 봤어요": "pu", "자동차": ""}, "cr20#21": {"각각 강도죄": "", "상상적 경합": "", "법률상 하나의 행위": "", "실체적 경합이 아니에요": "nu", "하나의 행위": "p", "같은 방에 밀어 넣은 후": ""}, "cr20#22": {"강도죄에 흡수되지 않고": "pu", "상상적 경합": "", "감금": "p"}, "cr20#26": {"가해도 성립해요": "pu", "따지지 않아요": "", "강도가 기수에 이르기 전": "pu", "강도의 수단인 폭행에 의하여 상해": "pu"}, "cr20#30": {"강도행위를 하면 강도강간죄예요": "pu", "강간": ""}, "cr20#31": {"‘강도’할 목적": "", "‘준강도’할 목적만으로는 처벌할 수 없어요": "nu", "‘강도’": "", "미필적으로라도 준강도할 목적": "nu"}, "cr21#01": {"기망행위가 인정되지 않아요": "nu", "처분행위가 아니에요": "nu", "애플리케이션을 통해": "nu", "전산상 자동으로 처리": "nu"}, "cr21#04": {"사기죄는 성립하지 않아요": "nu", "기망으로 볼 수 없어": "nu", "소유권이전등록에 필요한 일체의 서류를 교부": "nu"}, "cr21#07": {"‘성립하지 않는다’가 틀렸어요": "-", "사기죄가 성립해요": "pu", "조작해": "p", "출고현황표를 조작": "pu", "실제 출판 부수를 속여": "pu"}, "cr21#09": {"객체가 돼요": "p", "비트코인": "p"}, "cr21#10": {"그쪽 사기죄는 안 돼요": "nu", "국가": "n"}, "cr21#11": {"전체": "pu"}, "cr21#12": {"사기죄가 성립해요": "pu", "손해 발생을 요건으로 하지 않아요": "", "손해": ""}, "cr21#13": {"‘필요 없다’가 틀렸어요": "-", "인과관계가 있어야 성립해요": "pu", "인과관계": ""}, "cr21#14": {"보전받았다면 항목별로 쪼개지 않고 일죄예요": "", "청구서": ""}, "cr21#15": {"사기죄가 돼요": "pu", "갚을 의사·능력 없이": "pu", "지급할 의사나 능력이 없음에도": "pu", "변제기를 늦출 목적": "pu", "변제기를 늦출 목적에서 어음을 발행, 교부": "pu"}, "cr21#17": {"착수가 있어요": "pu", "권유": "p"}, "cr21#19": {"사기죄가 성립하지 않아요": "nu", "사망한 사람": "n", "사망한 자를 상대로 소송": "nu", "판결의 효력이 상속인에게 미치지 않지만": "nu"}, "cr21#20": {"가압류신청만 한 건 착수가 아니에요": "nu", "본안 소를 제기한 때": "", "가압류신청": "n"}, "cr21#21": {"실행 착수가 있어요": "pu", "유치권 경매를": "pu", "유치권에 의한 경매를": "pu", "부풀려": "p"}, "cr21#22": {"A 명의 등기가 말소될 뿐": "", "소송사기의 착수가 아니에요": "nu", "임야를 매수한 일이 없음에도": "nu"}, "cr21#23": {"별개 문제예요": "", "입금 처리가 완료됐다면 기수예요": "pu", "입금": ""}, "cr21#25": {"아직 기수가 아니에요": "nu", "승인": ""}, "cr21#26": {"부정사용죄에 흡수돼요": "", "매출표": ""}, "cr21#28": {"절도죄": "", "컴퓨터등사용사기죄": "", "사기죄 하나로": "nu", "타인의 명의를 모용하여": "nu", "현금자동지급기에서 현금을 인출": "nu", "ARS 전화 서비스 등으로 신용대출을 받은 행위": "nu"}, "cr21#29": {"강도죄와 별도로 절도죄": "pu", "따로 절도죄는 안 돼요": "nu", "포괄해 공갈죄 하나": "", "강취": "p"}, "cr21#30": {"컴퓨터등사용사기죄": "", "절도가 아니에요": "nu", "자신의 계좌로 돈을 이체": "nu", "자신의 신용카드나 현금카드": "nu", "타인의 계좌에서 자신의 계좌로 돈을 이체": "nu", "자신의 신용카드나 현금카드를 이용하여": "nu"}, "cr21#32": {"해악을 고지한 게 아니에요": "nu", "비판기사 및 사설을 보도": "nu", "높게 해달라고 요청한 사실만으로": "nu"}, "cr21#34": {"공갈죄가 성립하지 않아요": "nu", "여전히 乙의 소유": "nu", "乙의 소유": "", "乙의 지시로": "nu", "다른 금전과 섞거나 교환하지 않고": "nu"}, "cr21#35": {"단계는 미수예요": "pu", "서류": ""}, "cr21#36": {"직무집행의 의사 없이": "nu", "대가관계": "nu", "공갈죄의 피해자일 뿐이에요": ""}, "cr36#03": {"수밖에 없어요": "pu", "공모": ""}, "cr36#04": {"법률상 자격": "", "증명력": "", "증거의 실질적 가치": "nu", "법관의 자유심증에 의해 결정": "nu"}, "cr36#05": {"‘합리적 의심’을": "", "없앨 필요까지는 없어요": "nu", "‘합리적 의심’": "", "모든 가능한 의심을 배제": "nu", "합리적 의심의 여지가 없을 정도": "pu"}, "cr36#08": {"검사가 증명해요": "", "소명자료를 제시": "pu", "소명자료": "", "양심상의 이유로 예비군훈련 거부": "nu", "해당한다는 점을 증명하여야 한다": "nu"}, "cr36#09": {"구체적으로 주장·입증해야 해요": "", "특신상태": ""}, "cr36#11": {"증명을 해야 해요": "", "임의성": ""}, "cr36#12": {"의무": "nu"}, "cr36#13": {"적법해요": "pu", "약 2시간 후 집에 있던": "pu", "술에 취한 것으로 보이는": "pu", "운전을 목격한 피해자": "pu"}, "cr37#01": {"‘명문 규정이 없다’가 틀렸어요": "-", "명문 규정이 있어요": "pu", "위법수집증거(법을 어겨 모은 증거)배제법칙은": "", "명문 규정": "", "명문의 규정이 없지만": "pu"}, "cr37#02": {"늘 인정되는 건 아니에요": "nu", "부정될 수 있어요": "nu", "비진술증거인 압수물": "nu", "압수절차가 위법하다 하더라도": "nu", "증거가치에는 변함이 없으므로": "nu"}, "cr37#04": {"공조절차를": "", "되는 건 아니에요": "nu"}, "cr37#08": {"봐서 증거능력을 인정해요": "pu", "영향이 끊겼다면": "pu", "영향이 차단되거나 소멸": "pu", "영향이 차단되거나 소멸되었다고 볼 수 있는 상태": "pu"}, "cr37#14": {"법원의 직권 의무다": "", "삼을 수 없다": "n", "임의성이": "n", "임의성": "nu", "동의": "nu"}, "cr37#19": {"대상이면 전문증거가 아니라 본래증거예요": "pu", "본래증거": ""}, "cr38#14": {"쓸 수 있어요": "p", "과학적 분석": ""}, "cr39#01": {"제314조 요건": "", "제314조": ""}, "cr39#05": {"증거능력이 없어요": "nu", "진술할 수 없는 때": "", "법정에 출석하여 조사 당시의 진술을 부인": "nu", "행하여졌음’이 증명되면": "nu"}, "cr39#06": {"재전문진술": "n"}, "cr39#08": {"원본에서 편집 없이 그대로 복사했다는 점": "", "증거능력을 인정할 수 없어요": "nu", "녹취록의 기재와 일치": "nu", "테이프에 전사한 사본인 녹음테이프": "nu", "음성이 진술자의 음성임을 확인한 경우": "nu"}, "cr39#11": {"감청에 해당하지 않아요": "nu", "방송의 당사자": "", "알거나 알 수 있었음에도": "nu", "배제하지 않은 채 방송을 계속 진행하여": "nu"}, "cr39#12": {"원진술자": "", "촬영자의 진술로는 안 돼요": "", "수사기관이 아닌 사인": "nu", "대화 내용을 촬영한 비디오테이프": "nu", "작성자인 촬영자의 진술에 의하여": "nu"}, "cr39#19": {"첨부된 고발장에는 미치지 않아요": "", "첨부된 고발장": "nu", "고발장에 대하여 피고인 및 변호인이 부동의": "nu", "수사보고에 대하여는 증거동의를 하여": "nu"}, "cr40#01": {"진실성·신빙성": "", "임의성이 있어 그 증거능력이 부여된": "nu", "진실성과 신빙성까지도 당연히 인정": "nu"}, "cr40#11": {"탄핵증거로도 쓸 수 없어요": "nu", "전혀 증거조사가 이루어지지": "nu", "수사기록에만 편철되어": "nu", "피고인의 진술을 탄핵하는 증거": "nu"}, "cr40#19": {"법관의 자유심증": "", "자유심증": "", "서로 다른 내용이 기재된 공판조서": "pu", "법관의 자유로운 심증": "pu", "공판조서가 병존하는 경우": "pu"}, "cr44#04": {"사용대차·임대차·위임 같은 계약으로 정해져야 하는 건 아니에요": "nu", "위탁관계": ""}, "cr44#06": {"횡령죄가 성립해요": "pu", "윤락녀에게 남아 있어서": "pu", "보관 중인 화대": "pu"}, "cr44#07": {"사실상 처분하면 횡령죄가 성립해요": "pu", "등록명의자": "", "인도받아 보관": "pu", "사실상 처분": "pu", "등록이 필요한 타인 소유의 차량": "pu"}, "cr44#09": {"불법영득의사가 없어요": "nu", "불법영득의사": "nu", "소유자의 이익을 위하여 이를 처분한 경우": "nu"}, "cr44#10": {"조성행위 자체로도 불법영득의사가 인정돼요": "pu", "비자금": "p"}, "cr44#11": {"불법영득의사가 없다고 봐요": "nu", "변제받은 것이라": "nu", "개인적인 채권을 가지고 있는 대표이사": "nu", "자신의 채권 변제에 충당하는 행위": "nu", "이사회의 승인 등의 절차 없이": "nu"}, "cr44#12": {"횡령죄가 성립해요": "pu", "딴 데 썼으니": "p", "우수상인 유치비": "p", "용도와 무관하게": "pu"}, "cr44#13": {"불법영득의사가 없어요": "nu", "교비로 쓸 수 있는": "nu", "지출할 수 있는 항목": "nu"}, "cr44#15": {"새로운 법익 침해": "pu", "후행 처분": "", "부동산 명의수탁자": "pu", "근저당설정등기를 경료한 후에 다시": "pu", "같은 부동산에 별개의 근저당권을 설정": "pu"}, "cr44#18": {"계주 자신의 사무": "nu", "계원들에게서 계불입금을 징수하지 않은": "nu"}, "cr44#19": {"타인의 사무를 맡긴 게 아니라서": "nu", "채무담보": "nu", "근저당권": "nu"}, "cr44#20": {"타인의 사무를 처리하는 자가 아니라서": "nu", "동산담보": "nu"}, "cr44#21": {"인식": ""}, "cr44#22": {"회사에 손해를 주는 배임": "", "경영권을 지키려고": "pu", "경영권을 방어할 목적": "pu", "적대적 M&A로부터 경영권을 방어할 목적": "pu", "종업원의 자사주 매입에 회사자금을 지원": "pu"}, "cr44#28": {"사무를 처리하는 지위가 아니라서": "", "매도인": "n", "인쇄기": "n"}, "cr44#29": {"배임죄의 실행의 착수가 아니에요": "nu", "계약금만 주고받은 단계": "nu", "제2차 매수인": "nu", "계약금을 지급받으면": "nu"}, "cr44#33": {"이익을 받으면 바로 성립": "pu", "부정한 청탁": ""}, "cr45#01": {"장물범이 될 수 있어서": "pu", "교사자": "", "횡령 교사를 한 후": "pu", "횡령한 물건을 취득한 경우": "pu"}, "cr45#03": {"처분권을 넘겨받은 게 아니라서": "nu", "본범을 위하여 장물을 일시 사용": "nu", "사용할 목적으로 장물을 건네받은 경우": "nu"}, "cr45#04": {"받을 때 알아야": "pu", "받을 때": "", "인도받은 후 비로소": "nu", "장물이 아닌가 하는 의구심": "nu"}, "cr45#05": {"중개만 해도 성립": "pu", "중개": "p"}, "cr45#06": {"불가벌적 사후행위": "", "따로 죄가 되지 않아요": "nu"}, "cr45#07": {"불가벌적 사후행위": "", "횡령죄가 따로 안 돼요": "nu", "인도받아 보관하고 있다가 임의로 처분한": "nu"}, "cr45#08": {"감경하거나 면제할 수 있다": "", "친족": ""}, "cr45#09": {"타인의 문서": "", "이미 접수돼 있으면": "pu", "이미 타인(타기관)에 접수되어 있는 문서": "pu", "그 문서가 자기명의의 문서인 경우": "pu"}, "cr45#10": {"재물손괴죄가 성립해요": "pu", "자동으로 잠기지 못하게": "pu", "자동문을 수동으로만 개폐되도록 하여": "pu", "자동잠금장치로서 역할을 할 수 없게": "pu"}, "cr45#11": {"자기의 물건": "", "자기의 물건이 아니라서": "nu", "타인 명의로 등록되어 있는 경우": "nu", "보조키를 이용하여 이를 운전하여 간 경우": "nu"}, "cr45#13": {"방해될 우려": ""}, "cr45#14": {"공범이 될 수 있어요": "pu", "가담": "p"}, "cr45#16": {"강제집행면탈죄의 재산": "", "장래 청구권": ""}, "cr45#17": {"강제집행면탈죄의 객체가 되지 않아요": "nu", "가압류해방금": "nu"}, "cr45#18": {"강제집행면탈죄가 성립하지 않아요": "nu", "넘겨받은 사람": "nu", "허위의 채무": "nu", "가압류 후에 목적물의 소유권을 취득한 제3취득자": "nu", "근저당권설정등기 등을 경료한 경우": "nu"}, "q:boot002": {"현주건조물방화치사죄가 함께 성립한다": "pu"}, "q:boot003": {"그대로 쓴 행위다": "nu"}, "q:boot004": {"새로 침해한다": "pu"}, "q:boot005": {"새로운 법익 침해": "pu", "자동차관리법 위반죄": "pu"}, "q:boot007": {"실체적 경합(여러 행위를 각각 따로 처벌)이 된다": "", "절도죄에 흡수되지 않는다": "pu", "주거침입은": ""}, "q:boot008": {"‘수술이 가능·필요했던 시기’는": "", "시기로 볼 수 없다": "nu", "시점이 불명확해진다": ""}, "q:boot009": {"‘사망을 예견·인식하고도 용인했는가’로": "", "살인죄가 성립한다": "pu"}, "q:boot010": {"고의를 인정하지 않았다": "nu"}, "q:boot011": {"실체적 경합": "", "흡수되지 않고 따로 성립한다": "pu"}, "q:boot012": {"외적 준비행위가 있어야 한다": "pu", "의사나 계획만으로는 부족하다": "nu"}, "q:boot013": {"기준으로 개별 판단한다": "pu"}, "q:boot014": {"상해가 아니다": "nu", "상해에 해당한다": "pu"}, "q:boot015": {"유형력의 행사로 보기 어렵다": "nu", "폭행이 아니다": "nu"}, "q:boot016": {"신체 접촉이 반드시 필요하지 않다": ""}, "q:boot017": {"특수폭행죄는 반의사불벌죄가 아니에요": "nu", "폭행죄·존속폭행죄": "pu"}, "q:boot018": {"‘위험한 물건 휴대’에": "nu", "사용 방법이 아니다": "nu"}, "q:boot019": {"인과관계를 인정한다": "pu", "인과관계가 인정된다": "pu"}, "q:boot020": {"상습존속폭행죄": "pu", "폭행 습벽 전체": ""}, "q:boot021": {"검사 등이 인도받은 때부터 기산한다": "pu"}, "q:boot022": {"서면으로 통지해야 한다": "pu"}, "q:boot023": {"법원의 직권 의무다": "", "삼을 수 없다": "n", "임의성이": "n"}, "q:boot025": {"개념 변천을 함께 본다": "pu", "달라져서 하나로 정의하기 어렵다": "nu"}, "q:boot026": {"‘정치’를": "p"}, "q:boot027": {"의미로 사용되었다": "pu"}, "q:boot028": {"국정 전반을 의미하였다": "pu"}, "q:boot029": {"내무행정 전반을 뜻하게 되었다": "pu"}, "q:boot030": {"사법이 갈라졌다": "pu"}, "q:boot031": {"내무행정만을 의미": "pu"}, "q:boot032": {"개념에 포함되었다": "pu", "경찰국가시대가 아닌 법치국가시대이다": "pu"}, "q:boot033": {"최초로 인정한 판결": "pu", "크로이쯔베르크 판결": "pu"}, "q:boot034": {"책무로 규정했다": "pu"}, "q:boot035": {"임무로 규정했다": "pu"}, "q:boot037": {"｢경죄처벌법전｣": "nu"}, "q:boot038": {"경찰개념을 논의했다": "pu"}, "q:boot039": {"관계로 본다": "p", "기능 중심의 개념이다": "pu"}, "q:boot040": {"‘경찰은 무엇을 하는가’": "pu", "‘경찰은 무엇인가’라는": "pu"}, "q:boot041": {"영향을 받았어요": "pu"}, "q:boot043": {"경찰을 가른다": "pu", "수행하는 활동이다": "pu"}, "q:boot044": {"권력적 작용도 포함된다": "pu", "기준으로 본다": "pu"}, "q:boot045": {"자주적으로 운영되었다": "pu"}, "q:boot048": {"경감 이상에 도입되었다": "pu"}, "q:boot049": {"조직의 숙원이었다": "pu"}, "q:boot050": {"‘국’으로 격하되었다": "pu"}, "q:boot051": {"독립관청화 되었다": "pu", "치안국으로 축소되었다": "pu"}, "q:boot052": {"정부 조직을 모방했기 때문이다": "pu"}, "q:boot053": {"대륙법적": "n", "처음으로 반영": ""}, "q:boot054": {"경찰공무원법": "pu", "｢경찰법｣": "n"}, "q:boot055": {"배제되었다": "n"}, "q:boot056": {"법률은 ｢정부조직법｣": "pu", "｢경찰관 직무집행법｣": "nu"}, "q:boot057": {"유일한 행정관청이었어요": "pu", "행정관청은 '경찰서장'이에요": "pu"}, "q:boot058": {"내무부 치안국장": "nu", "행정관청으로 승격되었다": "pu"}, "q:boot060": {"위해 치안행정협의회를 두었다": "pu"}, "q:boot061": {"그대로 남았어요": "pu", "넘어가지 않았어요": "nu", "여전히 경찰이 담당해요": "pu"}, "q:boot062": {"법률｣로 전부 개정했다": "pu"}, "q:boot063": {"법통을 계승한다고 밝히고 있다": "pu"}, "q:boot064": {"‘법률의 법규창조력’": "pu", "‘법률의 지배’": "nu"}, "q:boot065": {"‘법률’은": ""}, "q:boot066": {"법률유보는": "", "자기 판단으로 행동할 수 없다": "nu"}, "q:boot067": {"‘법률’에는": "", "불문법원으로서의 관습법이나 판례법도 포함된다": "nu"}, "q:boot068": {"조직법적": "n", "행정의 작용법적": "pu"}, "q:boot069": {"‘법률에 근거한’": "pu", "‘법률에 의한’": ""}, "q:boot070": {"역시 법률유보원칙에 위배된다": "pu", "자유를 침해한다": "pu"}, "q:boot071": {"법률우위는": "", "법률의 근거가 필요하다": "pu"}, "q:boot073": {"위임이 있어야 한다": "pu", "조례를 제정할 수 있다": "pu"}, "q:boot074": {"법원·국가기관·지방자치단체를 기속한다": "pu"}, "q:boot076": {"형평에 반하지 아니한다": "pu", "반하지 않아": "p"}, "q:boot077": {"어긴 처분은 재량권 일탈·남용이다": "pu", "자기구속을 받는다": "pu"}, "q:boot078": {"자기구속을 당하지 않는다": "nu"}, "q:boot079": {"적어도 하나는 충족해야 한다": "nu"}, "q:boot080": {"'옳지 않다'고": "nu", "수단인지가 적합성이에요": "pu", "적절해야 한다는 원칙이에요": "pu"}, "q:boot081": {"‘필요성 원칙’이란": "", "협의의 비례원칙": "nu"}, "q:boot082": {"상당성": "p", "적합성": "n"}, "q:boot083": {"본격적으로 시작되었다": "pu"}, "q:boot084": {"엽관주의": "n", "정신을 구현할 수 있다": "pu"}, "q:boot085": {"나눠주는 제도다": "pu", "대통령 때 본격화되었다": "pu", "엽관주의는": ""}, "q:boot086": {"엽관주의": "n", "정신을 구현할 수 있다": "pu"}, "q:boot087": {"엽관주의는": "", "장점이 있다": "p"}, "q:boot088": {"관직 증설이 생기기 쉽다": "pu", "엽관주의는": ""}, "q:boot089": {"민주적 통제가 어렵다": "nu", "실적주의는": "", "전문성·독자성·계속성을 확보한다": "pu"}, "q:boot090": {"직업공무원제는": "", "짜고 운영하는 제도다": "pu"}, "q:boot091": {"직업공무원제도는": "", "행정통제 및 행정책임 확보가 용이하다": "nu"}, "q:boot092": {"기회균등을 해친다": "pu", "직업공무원제는": ""}, "q:boot093": {"공무원집단의 보수화를 예방": "nu"}, "q:boot094": {"곧 직업공무원제는 아니다": "nu", "실적주의는": ""}, "q:boot095": {"충원방식을 취하고 있다": "pu"}, "q:boot096": {"계급제는": "", "종합적·신축적 능력을 갖추게 된다": "pu"}, "q:boot097": {"'옳지 않다'고": "nu", "'직무'를": "p", "줘서 인사행정을 합리화해요": "pu"}, "q:boot098": {"양성에 적합한 방식이다": "pu", "특정 분야의 경찰전문가": "nu"}, "q:boot099": {"계급제가 유리하다": "pu", "직업공무원제가": ""}, "q:boot100": {"단점에 해당한다": "pu", "불명확하다": "n", "한계가 명확하다": "pu"}, "q:boot101": {"직위분류제는": ""}, "q:boot102": {"'옳지 않다'고": "nu", "수반하는 행위예요": "pu"}, "q:boot103": {"사실상 혼인관계": "pu"}, "q:boot104": {"있었던 사람은 가정구성원이다": "pu"}, "q:boot106": {"'가정구성원인 공범'을": "pu", "'옳지 않다'고": "nu"}, "q:boot107": {"“피해자”란": ""}, "q:boot108": {"법을 먼저 적용한다": "pu", "특례법｣을 먼저 적용한다": "pu"}, "q:boot109": {"고지하는 경우에는~": ""}, "q:boot110": {"가정폭력행위자를 고소할 수 있다": "pu", "친족이 고소할 수 있다": "pu"}, "q:boot111": {"경우에도 고소할 수 있다": "pu", "경우에도 또한 같다": "pu"}, "q:boot112": {"사람을 지정하여야 한다": "pu"}, "q:boot113": {"반대하지 않는 한 즉시 신고해야 한다": "pu"}, "q:boot114": {"의견을 제시할 수 있다": "pu"}, "q:boot116": {"의료기관이나 그 밖의 요양소에 위탁": "nu", "임시조치를 청구할 수 있다": "pu"}, "q:cri-ox-001": {"함께 움직인다": ""}, "q:cri-ox-002": {"범죄포화의 법칙": "", "샘슨과 라웁": ""}, "q:cri-ox-003": {"일탈이 아닐 수 있다": ""}, "q:cri-ox-004": {"스스로 합리화": ""}, "q:cri-ox-005": {"늘어난다": ""}, "q:cri-ox-006": {"법률이 정한 구성요건을 위반한 행위": ""}, "q:cri-ox-007": {"낙인이론": ""}, "q:cri-ox-008": {"법률의 제정과 적용과정": ""}, "q:cri-ox-009": {"형법이 처벌하는 것만": ""}, "q:cri-ox-010": {"범죄심리학 이론": ""}, "q:cri-ox-011": {"경험과학·총체적 학문": ""}, "q:cri-ox-012": {"죄형법정주의": ""}, "q:cri-ox-013": {"변할 수 있다": "", "임의적": ""}, "q:cri-ox-014": {"법률의 제정과 적용과정": ""}, "q:cri-ox-015": {"서덜랜드": ""}, "q:cri-ox-016": {"복수 학제": "", "종합과학": ""}, "q:cri-ox-017": {"종합학적 특성": ""}, "q:cri-ox-018": {"합의론": ""}, "q:cri-ox-020": {"상호작용론적": ""}, "q:cri-ox-021": {"임의적": ""}, "q:cri-ox-022": {"합리적 존재": ""}, "q:cri-ox-023": {"피해자에게 물어볼 수 없어": "nu"}, "q:cri-ox-024": {"암수범죄": ""}, "q:cri-ox-025": {"배경정보": ""}, "q:cri-ox-026": {"법무연수원": ""}, "q:cri-ox-027": {"직접 물어": ""}, "q:cri-ox-028": {"윤리성": ""}, "q:cri-ox-029": {"지역사회 중심": ""}, "q:cri-ox-030": {"10만 명당": ""}, "q:cri-ox-031": {"대규모 표본": "", "일반화하기 쉽다": ""}, "q:cri-ox-032": {"사례연구": ""}, "q:cri-ox-034": {"성실하게 답했는지": ""}, "q:cri-ox-035": {"범죄지도": ""}, "q:cri-ox-036": {"실험연구": ""}, "q:cri-ox-037": {"소수의 만성범죄자": ""}, "q:cri-ox-038": {"공식통계자료": ""}, "q:cri-ox-039": {"모두에게 평등하게 적용": ""}, "q:cri-ox-040": {"공간적 분포": ""}, "q:cri-ox-041": {"기초자료": ""}, "q:cri-ox-042": {"인위적으로 설정": ""}, "q:cri-ox-043": {"윤리적·인도적 문제": ""}, "q:cri-ox-044": {"추세연구": ""}, "q:cri-ox-045": {"공통점": ""}, "q:cri-ox-046": {"과대·과소 보고": ""}, "q:cri-ox-047": {"질적으로 깊은 연구": ""}, "q:cri-ox-049": {"대상 수가 많다": ""}, "q:cri-ox-050": {"계량적": ""}, "q:cri-ox-051": {"미리 알려 주는": ""}, "q:cri-ox-052": {"위법성이 조각": ""}, "q:cri-ox-053": {"개인의 인격과 환경": ""}, "q:cri-ox-055": {"소수의 만성범죄자": ""}, "q:cri-ox-056": {"낙인적 접근": ""}, "q:cri-ox-057": {"관대하게 처벌": ""}, "q:cri-ox-058": {"자아해손이론": ""}, "q:cri-ox-059": {"하이데의 권력통제이론": ""}, "q:cri-ox-060": {"여성의 낮은 사회적 지위": ""}, "q:cri-ox-061": {"범죄 발생의 일반적 경향": ""}, "q:cri-ox-062": {"숨은 범죄(암수)의 비율": ""}, "q:cri-ox-063": {"계급적 위치": "", "사회적 통제": ""}, "q:cri-ox-064": {"직업상 지위를 이용해": "", "침입절도": "n"}, "q:cri-ox-065": {"살인": ""}, "q:cri-ox-066": {"인격특성·가치관·환경": ""}, "q:cri-ox-067": {"모르는 경우(미인지)": "", "신고하지 않는 경우(미신고)": ""}, "q:cri-ox-068": {"범죄분석": ""}, "q:cri-ox-069": {"비공식 통계": ""}, "q:cri-ox-070": {"체포되지 않은 범죄자": ""}, "q:cri-ox-071": {"법집행기관이 집계한 자료": ""}, "q:cri-ox-072": {"점차 증가": ""}, "q:cri-ox-073": {"연령대": ""}, "q:cri-ox-074": {"재산범죄의 비중": ""}, "q:cri-ox-075": {"참고자료": ""}, "q:cri-ox-076": {"전혀 다른 개념": ""}, "q:cri-ox-077": {"사기": ""}, "q:cri-ox-078": {"대도시": ""}, "q:cri-ox-079": {"범죄적 성향": ""}, "q:cri-ox-080": {"발생빈도": ""}, "q:cri-ox-081": {"결측치": ""}, "q:cri-ox-082": {"비판점": ""}, "q:cri-ox-083": {"숨은 범죄(암수)를 반영하지 못해요": "nu"}, "q:cri-ox-084": {"매년 증가": ""}, "q:cri-ox-085": {"차별적 취급(선별적 형사소추)": ""}, "q:cri-ox-086": {"진실하게 응답했는지": ""}, "q:cri-ox-087": {"실험연구": ""}, "q:cri-ox-088": {"여러 방법": ""}, "q:cri-ox-089": {"범죄시계": ""}, "q:cri-ox-090": {"선별적 형사소추": ""}, "q:cri-ox-091": {"비교문화적 접근": ""}, "q:cri-ox-092": {"기억력의 한계": ""}, "q:cri-ox-093": {"다양한 해석": ""}, "q:cri-ox-094": {"남성 범죄율에 가까워진다": ""}, "q:cri-ox-095": {"일률적이지 않다": "nu"}, "q:cri-ox-096": {"과대보고 또는 과소보고": ""}, "q:cri-ox-097": {"태도·가치관": "nu"}, "q:cri-ox-098": {"통합": ""}, "q:cri-ox-099": {"일반적 동의": ""}, "q:cri-ox-100": {"정치적 개념": ""}, "q:cri-p3ox-001": {"XYY": ""}, "q:cri-p3ox-002": {"생래적 범죄인설": ""}, "q:cri-p3ox-003": {"범죄가계연구·쌍생아연구·입양아연구": ""}, "q:cri-p3ox-004": {"낮은 지능, 성적 충동의 조속, 자제력 결여": ""}, "q:cri-p3ox-005": {"중배엽형": ""}, "q:cri-p3ox-006": {"여위고 가냘픈": ""}, "q:cri-p3ox-007": {"타인의 감정에 무디고 행동·권력·지배를 중시": ""}, "q:cri-p3ox-008": {"중배엽형": ""}, "q:cri-p3ox-009": {"롬브로조·고링·셀던": ""}, "q:cri-p3ox-010": {"원시 인류의 형질로 되돌아간 존재": ""}, "q:cri-p3ox-011": {"랑게": ""}, "q:cri-p3ox-012": {"입양아연구": ""}, "q:cri-p3ox-013": {"모자녀(어머니–자녀) 사이": ""}, "q:cri-p3ox-014": {"범죄생물학적 관점": ""}, "q:cri-p3ox-015": {"감옥개혁": ""}, "q:cri-p3ox-016": {"잔혹한 누범자에게는 사형": ""}, "q:cri-p3ox-017": {"가로팔로": ""}, "q:cri-p3ox-018": {"범죄와 형벌의 비례성": ""}, "q:cri-p3ox-019": {"롬브로조": ""}, "q:cri-p3ox-020": {"범죄사회학": "", "범죄포화법칙": ""}, "q:cri-p3ox-021": {"쌍생아 연구": ""}, "q:cri-p3ox-022": {"개인의 소질": ""}, "q:cri-p3ox-023": {"신체 전반의 생물학적 열등성": ""}, "q:cri-p3ox-024": {"결정론": ""}, "q:cri-p3ox-025": {"편집증 연구": ""}, "q:cri-p3ox-026": {"개선 가능자와 개선 불가능자": ""}, "q:cri-p3ox-027": {"손해배상 또는 강제이주": ""}, "q:cri-p3ox-028": {"사형·종신형·해외추방": ""}, "q:cri-p3ox-029": {"정기구금": ""}, "q:cri-p3ox-030": {"1점~7점": ""}, "q:cri-p3ox-031": {"대응방안은 제시하지 못하고": "nu"}, "q:cri-p3ox-032": {"실증주의": ""}, "q:cri-p3ox-033": {"높을수록": ""}, "q:cri-p3ox-034": {"낮으면": ""}, "q:cri-p3ox-035": {"ADHD": ""}, "q:cri-p3ox-036": {"페리": ""}, "q:cri-p3ox-037": {"이탈리아 범죄학파": ""}, "q:cri-p3ox-038": {"시간적·공간적으로 종속되지 않는 자연범이 존재": ""}, "q:cri-p3ox-039": {"자연범은 생래적": ""}, "q:cri-p3ox-040": {"유전적 신체기능의 비정상이 유전된다는 연구": ""}, "q:cri-p3ox-041": {"모방": ""}, "q:cri-p3ox-042": {"범죄자가 많이 나온 집안을 골라": ""}, "q:cri-p3ox-043": {"인류학적 요소·물리적 요소·사회적 요소": ""}, "q:cri-p3ox-044": {"생부·양부 모두 범죄자 > 생부만 범죄자 > 양부만 범죄자 > 모두 비범죄자": ""}, "q:cri-p3ox-045": {"정상인과 정신박약자": ""}, "q:cri-p3ox-046": {"무작위 추출이 아니라": "nu"}, "q:cri-p3ox-047": {"X염색체가 증가": ""}, "q:cri-p3ox-048": {"벌금형": ""}, "q:cri-p3ox-049": {"기회범": ""}, "q:cri-p3ox-050": {"생산·분배 등 사회적 원인": ""}, "q:cri-p3ox-051": {"사형·종신형·해외추방": ""}, "q:cri-p3ox-052": {"국가의 생존을 개인의 권익보다 우선": ""}, "q:cri-p3ox-053": {"투사형(점착기질)": ""}, "q:cri-p3ox-054": {"심리학(정신분석)": ""}, "q:cri-p3ox-055": {"입양아": ""}, "q:cri-p3ox-056": {"범죄자인 어머니의 양자": ""}, "q:cri-p3ox-057": {"주위산만·기분이양·자발성 감퇴·충동성": ""}, "q:cri-p3ox-058": {"강도·폭행 같은 원시적 공격행위": ""}, "q:cri-p3ox-059": {"내배엽형": ""}, "q:cri-p3ox-060": {"두개골": ""}, "q:cri-p3ox-061": {"생물학적 원인론자": ""}, "q:cri-pbox-005": {"사회적 요소": ""}, "q:cri-pbox-068": {"혁신형": ""}, "q:cri-pbox-082": {"비공식적 간접통제": ""}, "cr17#07": {"살인죄": "", "범행 도구로 이용": "pu", "어린 자식": "p"}, "cr17#12": {"폭행의 인식": "", "필요하지 않습니다": "", "인식": "-"}, "cr17#13": {"살인의 고의": "n", "사망한 것으로 오인하고": "pu", "자살한 것처럼 가장": "pu"}, "cr17#25": {"법률·계약": "", "법률 / 계약": "pu"}, "cr17#01": {"진통": ""}, "cr17#06": {"생모": "p"}, "cr17#09": {"고용": "p"}, "cr20#05": {"영득할 의사": "n", "직불카드": "", "절도죄는 성립하지 않아요": "nu"}, "cr18#10": {"계속범": ""}, "cr18#11": {"수단": "", "협박하면서 乙녀를 자동차 뒷좌석에 강제로 밀어 넣고": "pu"}, "cr18#14": {"미수범": ""}, "cr18#17": {"안전한 장소": ""}, "cr18#21": {"자수범": ""}, "cr18#25": {"불능미수": "pu"}, "cr18#02": {"의도": ""}, "cr18#03": {"도달": ""}, "cr18#08": {"주된 범의": ""}, "cr18#09": {"영아": ""}, "cr19#11": {"진실·공공의 이익": "", "공공의 이익": "", "사실적시 명예훼손죄": "pu", "위법성조각에 관한 형법 제310조": "pu"}, "cr19#31": {"신체 일부": "", "신체의 일부가 집 안으로": "pu", "집 안으로 얼굴을 들이미는": "pu", "반드시 행위자의 신체의 전부가": "nu"}, "cr19#01": {"고소": "", "제308조의 사자명예훼손죄": "pu", "제311조의 모욕죄": "pu"}, "cr19#02": {"국가": "n"}, "cr19#07": {"미필적 고의": ""}, "cr20#12": {"처분행위가 없으므로": "nu", "절도죄": "pu"}, "cr20#13": {"처분권한": "pu", "사기죄": "pu"}, "cr20#20": {"수단이 아니어서": "nu", "폭행죄와 절도죄의 경합범": ""}, "cr20#23": {"재산상 이익": "nu"}, "cr20#24": {"절도행위": ""}, "cr20#25": {"흉기를 휴대해 썼다면": "pu", "체포를 면탈할 목적": "pu", "흉기를 휴대 사용하게 된 경우": "pu", "폭행 또는 협박을 가할 때에 비로소": "pu"}, "cr20#27": {"끌려가며": "p", "가방끈을 놓지 않은 채": "pu", "5m 가량 끌고 가면서": "pu", "바닥에 넘어진 상태로": "pu"}, "cr20#28": {"피해자별로": "p", "강도상해죄가 각각 성립": "pu"}, "cr20#29": {"재산상 이익이 넘어오지 않아": "nu", "채권의 존재를 확인할 방법": "nu", "丙의 상속인이 존재하고": "nu"}, "cr20#01": {"컴퓨터에 저장된 정보를 출력": "nu", "정보를 출력하여 생성한 문서": "nu"}, "cr20#04": {"소모됐다고 봐요": "pu", "예금 1,000만 원을 인출": "pu", "통장을 제자리에 가져다 놓은": "pu", "통장을 몰래 가지고 나와": "pu"}, "cr21#16": {"비의료인": "p"}, "cr21#18": {"공모자": "", "공동정범도 성립하지 않아요": "nu"}, "cr21#24": {"넘겨 인출": "p", "위임받은 금액을 초과하여 현금을 인출한": "pu", "인출을 위임받은 금액을 넘는 부분": "pu"}, "cr21#27": {"결제할 의사나 능력 없이": "pu", "대금결제의 의사나 능력이 없음에도": "pu", "카드회사를 기망하여": "pu", "현금을 인출하거나": "pu"}, "cr21#33": {"묵인하는 동안": "pu", "외포심을 일으켜": "pu", "묵인하고 있는 동안": "pu", "직접 재산상의 이익을 탈취": "pu"}, "cr21#02": {"기망을 알고 있었으면": "nu", "기망행위임을 알고 있었던 경우": "nu", "기망행위자와 동일인이거나": "nu", "기망행위자와 공모": "nu"}, "cr21#03": {"처분할 권능": "", "처분할 수 있는 권능": "pu", "같은 사람이 아닌 경우": "pu", "일치해야 하는 것은 아니며": "nu"}, "cr21#05": {"고지의무가 없어": "nu", "할부금 채무가 남아 있음을 매수인에게 고지하지": "nu"}, "cr21#06": {"초과금": "p", "부작위에 의한 사기죄": "", "점유이탈물횡령죄": ""}, "cr21#08": {"처분의사": ""}, "cr36#10": {"피고인": "", "진실한 사실로서 오로지 공공의 이익": "nu", "해당하지 않는다는 점에 대해서도": "nu"}, "cr36#14": {"혈액검사": ""}, "cr36#01": {"간접증거": ""}, "cr36#02": {"종합적": ""}, "cr36#06": {"엄격한 증명": ""}, "cr36#07": {"검사": ""}, "cr37#10": {"스스로": "nu"}, "cr37#11": {"예시사유": ""}, "cr37#12": {"30시간": "n"}, "cr37#13": {"약속": "n", "자백하면 피의사실 부분은 가볍게 처리하고": "nu", "보호감호의 청구를 하지 않겠다는 각서": "nu"}, "cr37#15": {"인과관계": ""}, "cr37#16": {"원진술": ""}, "cr37#17": {"자술서": ""}, "cr37#18": {"전문증거": ""}, "cr37#20": {"문자": "", "전문법칙(법정 밖에서 한 말은 증거로 못 씀)이 적용되지 않아요": "nu"}, "cr37#21": {"수표": "", "서류의 존재·상태 자체": ""}, "cr37#03": {"미리 알려주지 않고": "nu", "진술이 녹음된다는 사실을 미리 알려주지 아니한 채": "nu"}, "cr37#05": {"검사": ""}, "cr37#06": {"증거동의": "", "참여의 기회를 주지 아니한 경우": "pu", "증거로 할 수 있음에 동의": "pu"}, "cr37#07": {"독립한 증거": "p", "위법수집증거도 아닙니다": "nu", "그 전에 이미 범행 현장에서": "nu", "채취한 지문": "nu"}, "cr37#09": {"배제되지 않아요": "pu", "영장을 제시하지 않은 채": "pu", "공소제기 후에 이루어진 피고인의 법정진술": "pu"}, "cr38#10": {"디지털포렌식": ""}, "cr38#11": {"사법경찰관": ""}, "cr38#12": {"조사 과정을 기록하지 않았다면": "nu", "조사과정을 기록하지 아니한 경우": "nu", "피고인이 아닌 자가 수사과정에서": "nu", "수사과정에서 진술서를 작성하였지만": "nu"}, "cr38#13": {"검증조서로 볼 수 없어요": "nu", "내부적으로 보고하기 위하여": "nu", "검증의 결과와 관련한 기재": "nu"}, "cr38#01": {"검증조서": "", "공판준비 또는 공판기일": "pu", "검증의 결과를 기재한 조서": "pu", "피고인 아닌 자의 진술을 기재한 조서": "pu"}, "cr38#02": {"내용을 부인하면": "nu", "미국 범죄수사대(CID)": "nu", "내용을 부인하는 경우": "nu", "수사관들이 작성한 수사보고서": "nu"}, "cr38#03": {"기명날인·서명이 없으면": "nu", "자필로 기재되지 않거나": "nu", "기명날인 또는 서명이 되어 있지 않다면": "nu"}, "cr38#04": {"동석자": "", "피의자를 대신해 진술할 수 없고": "", "신뢰관계에 있는 자를 동석": "nu", "피의자를 대신하여 진술": "nu"}, "cr38#05": {"서명": ""}, "cr38#06": {"대신 서명날인하게 한": "nu", "화상으로인한 서명불능": "nu", "동생으로 하여금 서명날인": "nu"}, "cr38#07": {"특신상태": "", "특히 신빙할 수 있는 상태": "pu", "허위개입의 여지가 없고": "pu", "구체적이고 외부적인 정황": "pu"}, "cr38#08": {"독립 증거로도": "nu", "탄핵증거로도 쓸 수 없어요": "nu", "영상녹화물": "nu", "피고인 진술의 증명력을 다투기 위한": "nu"}, "cr38#09": {"동일성": ""}, "cr39#10": {"위법한 감청": "n", "압수된 휴대전화를 제공하여": "nu", "통화 내용을 녹음하게": "nu", "추가적인 증거를 확보할 목적으로": "nu"}, "cr39#13": {"동의": ""}, "cr39#14": {"피고인이 불출석한 상태": "nu", "증거로 함에 부동의": "nu", "변호인이 종전 의견을 번복하여": "nu"}, "cr39#15": {"변명": ""}, "cr39#16": {"진정성립": ""}, "cr39#17": {"효력이 있어요": "pu", "검사가 제시한 모든 증거": "pu", "개별적인 증거조사방식을 거치지 아니하고": "pu", "모든 증거에 대하여 증거로 함에 동의": "pu"}, "cr39#18": {"퇴정": ""}, "cr39#20": {"증거능력이 상실되지 않아요": "pu", "증거동의가 간주된 후": "pu", "2회 불출정": "pu", "증거조사를 완료한 경우": "pu", "간주된 증거동의를 철회": "pu"}, "cr39#02": {"질병": "", "법정에서 진술할 수 없고": "", "소재탐지가 불가능하게": "pu", "장기간 귀국할 수 없음을 통보": "pu", "노인성치매로 인하여 기억력에 장애": "pu"}, "cr39#03": {"진단서": ""}, "cr39#04": {"증언능력": ""}, "cr39#07": {"대체물": "", "범행의 직접적인 수단": "pu", "문자정보가 저장된 휴대전화기": "pu", "화면을 촬영한 사진": "pu"}, "cr39#09": {"감청": "pu", "당사자가 아닌 제3자": "pu", "통화 당사자": "n"}, "cr40#10": {"입증취지": ""}, "cr40#12": {"공범": "", "포함되지 않고": "nu"}, "cr40#13": {"보강증거가 필요해요": "pu", "각 행위별로": ""}, "cr40#14": {"보강증거도 될 수 없어요": "nu", "포함되지 않고": "nu", "피고인 아닌 자의 진술": "nu", "피고인이 범행을 자인하는 것을 들었다": "nu"}, "cr40#15": {"보강증거가 될 수 있어요": "pu", "구체적 호수가 특정되지 않은": "pu", "피고인의 집에서 해당 피해품을 압수한": "pu", "압수조서와 압수물 사진": "pu"}, "cr40#16": {"보강증거가 됩니다": "pu", "압수조서 중 압수경위란에": "pu", "피의자의 범행을 직접 목격한 사람의 진술": "pu", "임의제출절차가 적법하지 않다면": "nu"}, "cr40#17": {"소송절차": ""}, "cr40#18": {"증거목록": ""}, "cr40#20": {"무효": "nu"}, "cr40#02": {"자유심증": "", "할 수 없어요": "nu", "진술조서의 기재 중 일부분을 믿고": "pu", "다른 부분을 믿지 아니하는 것": "pu"}, "cr40#03": {"반대신문을 못 했다면": "nu", "반대신문이 이루어지지 못하였다면": "nu", "수사기관이 원진술자의 진술을 기재한 조서": "nu", "피고인이 이에 대해 증거 동의한 경우": "nu"}, "cr40#04": {"직접 증거가 되지 않아요": "nu", "상해죄의 진단서": "nu", "상해의 부위나 정도": "nu", "가해행위가 인정되는 경우": "pu"}, "cr40#05": {"법정진술": "", "할 수 없어요": "nu"}, "cr40#06": {"단독": ""}, "cr40#07": {"대부분 이루어졌다면": "pu", "탄핵 증거로서의 증거조사절차": "pu", "대부분 이루어졌다고": "pu", "탄핵증거라는 입증취지를 명시하지 아니하였지만": "pu"}, "cr40#08": {"간접사실": ""}, "cr40#09": {"탄핵증거로 볼 수 없어요": "nu", "공소사실 자체를 입증하기 위한": "nu", "구속인접견부 사본은 피고인의 부인 진술을 탄핵": "nu"}, "cr44#14": {"불가벌적 사후행위": ""}, "cr44#16": {"공범": ""}, "cr44#17": {"소비임치": "nu", "금융기관의 임직원": "nu", "보통예금계좌": "nu"}, "cr44#23": {"반환·폐기하지 않으면": "pu", "업무상배임죄의 기수": "pu"}, "cr44#24": {"경제적 관점": ""}, "cr44#25": {"적극 가담": ""}, "cr44#26": {"질권": ""}, "cr44#30": {"어음": "", "배임죄의 미수범": "pu"}, "cr44#32": {"현실적으로": "", "현실적인 취득": "pu", "단순한 요구 또는 약속만을 한 경우": "nu"}, "cr44#01": {"동업재산": "p", "지분비율에 관계없이": "pu"}, "cr44#02": {"내적 조합": "p", "익명 조합": "n"}, "cr44#03": {"주권": "p", "주식": "n"}, "cr44#05": {"착오": "pu"}, "cr44#08": {"횡령금": ""}, "cr45#12": {"명의자 甲": "", "乙에 대한 절도죄": "pu"}, "cr45#15": {"채권자": ""}, "cr45#19": {"은닉·허위양도": "", "채권자들에 의한 복수의 강제집행이 예상": "pu", "재산을 은닉 또는 허위양도함으로써": "pu"}, "cr45#02": {"형법": ""}, "cr17#27": {"인격": ""}, "cr21#31": {"상대방": ""}, "q:ex26b-crim-13": {"해당한다": "-", "완성되어 유죄를 선고할 수 없으면 함께 할 수 없다": "", "집행유예로 쪼개 선고할 수 없다": ""}, "q:crim-24b2-12": {"해당한다": "-"}, "q:crim-24ag-22": {"사기죄가 돼요": "pu", "사기죄가 성립하지 않고": "nu"}, "q:crim-24ag-28": {"필요적 공범에도 적용돼요": "", "준용되지 않아요": ""}, "q:crim_g-70-001": {"없다": "-", "위임입법의 한계나 죄형법정주의에 위반된 것이라고 볼 수는 없다": "nu"}, "q:crim_g-73-006": {"정당하다": "-", "강도음모를 인정하기에 부족하다": "nu", "목적범에 해당한다": ""}, "q:c4634-06-010": {"대우하지 않": "-", "강요죄의 협박이에요": "pu"}, "q:c4634-07-001": {"밝히지 않아": "-", "명예훼손죄가 돼요": "pu"}, "q:c4634-07-010": {"바뀌지 않아": "-", "추상적 위험범": ""}, "q:c4634-07-011": {"없다": "-", "법률상 권한이 있어야 하는 것이 아니다": "", "좌우하지 않는다": ""}, "q:c4634-08-012": {"없다": "-"}, "q:c4634-08-014": {"빌려주지 않": "-"}, "q:c4634-08-016": {"기망행위에 의한 재산이나 재산상 이익의 취득에 있는 것이고 상대방에게 현실적으로 재산상 손해가 발생할 필요는 없다": "", "그 자체로써 피해자의 재산침해가 되어 이로써 곧 사기죄가 성립하는 것이고": "pu", "보험금 전체": "p", "상당한 대가가 지급되었다거나 피해자의 전체 재산상에 손해가 없다 하여도 사기죄의 성립에는 그 영향이 없다": "pu"}, "q:crim_s-16-002": {"그치지 않고": "-", "아니에요": "-", "위법해지지 않아": "", "함정수사가 아니에요": "pu"}, "q:crim_s-16-010": {"위법하다": "-", "규정을 두고 있지 않다": "", "볼 수는 없다": ""}, "q:crim_e-22-002": {"주지 않": "-", "증거능력이 없어요": "nu"}, "q:crim_e-23-003": {"침해하지 않고": "-", "증거능력이 인정돼요": "pu"}, "q:c4566-24-007": {"생기지 않": "-"}, "q:c4566-24-008": {"만지지 않": "-", "법률상의 인과관계가 있다": "pu"}, "q:c4215-28-026": {"올린": "-"}, "q:c4215-29-035": {"없다": "-"}, "q:c4215-30-006": {"올린": "-", "정당행위가 아니에요": "pu", "정당행위가 되지 않아요": "pu", "허용되지 않아요": "pu", "정당행위로": "pu", "볼 수 없어요": "p"}, "cr41#09": {"참여시키지 않고": "-", "증거능력이 없어요": "nu", "범죄의 피해자인 검사": "nu", "그 사건의 수사에 관여하거나": "nu"}, "cr41#13": {"재우지 않고": "-", "없다": "-"}, "cr42#06": {"아니다": "-", "없다": "-"}, "q:ex26b-crim-06": {"죄가 되지 않는다": "-", "'벌하지 아니한다'": "", "착오에 해당하지 않는다": "pu"}, "q:ex25b-crim-14": {"1개": "-", "상속인이 대신할 수 없어요": ""}, "q:crim_g-73-004": {"죄가 되지 아니한다": "-", "벌하지 않아": "", "허용된다": ""}, "q:c4215-27-013": {"1개": "-", "법률상 존속관계": "", "존속살해죄가 성립해요": "pu", "살인죄(제250조)가 성립해요": "pu", "피해자별로 각각 별개의 상해죄가 성립해요": "pu", "위험한 물건에 해당하지 않아요": "nu", "법률상·계약상 의무": "", "유기에 준할 정도": ""}, "q:c4215-30-012": {"불가벌적 사후행위": "-", "별도로 사체유기죄가 성립해요": "pu", "상처에 해당해요": "pu", "유형력 행사라고 할 수 없어요": "nu", "생명에 대한 위험": "", "헌법불합치": "p", "2024. 2. 9. 시행 개정 형법으로 폐지": ""}, "q:ex26b-crim-05": {"인정 근거가 아니다": "", "책임을 진다": "p"}, "q:ex26b-crim-08": {"않았다면 심신장애로 볼 수 없다": "pu", "심신장애·심신미약에 해당한다고 볼 수 없다": "pu", "감경을 하지 않는다": ""}, "q:ex26b-crim-09": {"정범이 실행의 착수에 이르지 않으면 방조범이 성립하지 않는다": "nu", "중지범이 될 수 없다": "", "예비의 방조도 처벌하지 않는다": "nu"}, "q:ex26b-crim-10": {"공모관계에서 벗어나지 못한다": "pu", "성립할 수 있다": "pu", "물을 수 있다": "p"}, "q:ex26b-crim-12": {"사후적 경합범이 되지 않는다": "", "않으면 포괄일죄로 처단할 수 없다": ""}, "q:ex26b-crim-14": {"필요하지 않다": "", "필요로 하지 않는다": "", "고지로 볼 수 있다": "pu"}, "q:ex26b-crim-15": {"심리적·무형적 장애도 포함된다": "", "것임을 요하지 않는다": ""}, "q:ex26b-crim-16": {"경우에도 달리 보지 않는다": ""}, "q:ex26b-crim-17": {"책임을 진다": "p"}, "q:ex26b-crim-20": {"기망행위로 볼 수 있다": "pu"}, "q:ex26b-crim-21": {"처분행위로 인정될 수 있다": "pu", "처분행위가 된다": "pu", "효력을 가져야 성립한다": "", "이익이 없었다고 단정할 수 없다": "pu"}, "q:ex26b-crim-23": {"주거용일 필요는 없다": "", "상상적 경합(한 행위가 여러 죄에 걸림)으로 보지 않는다": ""}, "q:ex26b-crim-24": {"전자기록 '위작'에 포함된다": "pu"}, "q:ex26b-crim-26": {"경우는 포함하지 않는다": "", "형식적 수행은 포함하지 않는다": "", "영향을 미치지 않는다": "pu"}, "q:ex26b-crim-28": {"불가분 원칙이 적용되지 않는다": "", "영향이 없다": ""}, "q:ex26b-crim-30": {"구속기간에 산입하지 않는다": ""}, "q:ex26b-crim-31": {"필요가 없다": ""}, "q:ex26b-crim-33": {"자유로운 증명으로 족하다": ""}, "q:ex26b-crim-34": {"전문증거에 해당한다": ""}, "q:ex26b-crim-36": {"증거능력을 판단할 수 없다": "", "'피고인이 아닌 자의 진술을 기재한 조서'가": ""}, "q:ex26b-crim-37": {"예외가 인정된다": ""}, "q:ex26b-crim-38": {"영향이 없다": "", "하자가 있다고 할 수 없다": ""}, "q:ex26b-crim-39": {"권리가 인정된다": "", "주거침입죄와 절도죄의 실체적 경합이 된다": ""}, "q:crim-24ag-3": {"인식 대상도 아니에요": ""}, "q:crim-26bg-3": {"것이지 작위에 의한 게 아니에요": ""}, "q:crim-24ag-4": {"현재성이 인정돼요": "nu", "위난이면 긴급피난이 허용돼요": "nu"}, "q:crim-25a2-7": {"'일체의 법률적 수단이 존재하지 않을 것'이 아니에요": "", "'법률적 수단이 하나도 없을 것'이 아니에요": ""}, "q:crim-24b2-6": {"이유가 있다고 보기 어려워요": "pu"}, "q:crim-24ag-8": {"자의성이 인정되지 않아요": "pu"}, "q:crim-24ag-9": {"공동정범은 인정되지 않아요": "", "간접정범@발행인이 아닌": "nu", "될 수 없어요": "n"}, "q:crim-25a2-13": {"받지 않아요": ""}, "q:crim-26bg-14": {"해악 고지로 성립해요": ""}, "q:crim-24ag-17": {"객체가 아니에요": ""}, "q:crim-24ag-20": {"지장이 없어요": "pu"}, "q:crim-24b2-21": {"자체로 성립해요": "", "'일반 과실에 대한 가중'이 아니에요": ""}, "q:crim-24b2-25": {"영향이 없어요": "pu"}, "q:crim-25cg-28": {"제출됐으면 표시가 없었다고 단정할 수 없어요": "", "피고발자로 표시한 게 아니에요": ""}, "q:crim-26bg-29": {"참여·조력을 제한할 수 없어요": "", "재량이고": ""}, "q:crim-25a2-31": {"사후 영장도 필요 없어요": ""}, "q:crim-25a2-33": {"결정으로도 제한할 수 없어요": "", "접견교통권이 인정돼요": ""}, "q:crim-25cg-33": {"진행 여부를 정할 수 없어요": "", "이의신청을 할 수 없어요": ""}, "q:crim-24ag-35": {"증명 대상이 아니에요": ""}, "q:crim-24b2-38": {"'말할 수 없는 때'가": ""}, "q:crim_g-58-007": {"보지 않았어요": "pu"}, "q:crim_g-58-010": {"이뤄졌는지는 따지지 않아요": ""}, "q:crim_g-58-013": {"없다는 게 판례예요": "pu"}, "q:crim_g-59-010": {"미국에서 했다고 빠지지 않아요": ""}, "q:crim_g-59-011": {"국적은 상관없어요": ""}, "q:c4215-25-001": {"봐서 유추해석이 아니에요": "pu"}, "q:crim_g-59-014": {"정도는 안 돼요": ""}, "q:crim_g-60-003": {"처벌하는 이유일 뿐이에요": "", "생겼는지는 따지지 않아요": ""}, "q:crim_g-61-017": {"사이엔 인과관계가 없다고 봐요": "nu"}, "q:crim_g-61-021": {"책임이 없어지지 않아요": "pu"}, "q:crim_g-70-003": {"죄형법정주의에 관한 법리오해의 위법이 있다": "nu"}, "q:crim_g-62-011": {"주의의무를 다한 게 아니에요": "pu"}, "q:crim_g-63-003": {"기수를 요구하지 않아요": ""}, "q:crim_g-64-009": {"꼭 같지는 않아요": ""}, "q:crim_g-64-012": {"감면 규정을 적용하지 않아요": ""}, "q:crim_g-64-016": {"‘반대방향 착오’예요": ""}, "q:crim_g-72-001": {"가중적 구성요건이 아니다": ""}, "q:crim_g-72-002": {"과실책임을 면할 수 없다": "pu"}, "q:crim_g-72-004": {"확인하지 않고": "pu"}, "q:crim_g-72-005": {}, "q:crim_g-72-008": {"인정되지 않아": "pu"}, "q:crim_g-72-011": {"없는 한 벌하지 아니한다": "", "영향을 미치지 못한다": "pu"}, "q:crim_g-65-007": {"과실범으로 처벌해요": ""}, "q:crim_g-73-001": {"본능적·소극적 방어행위": ""}, "q:crim_g-73-002": {"행위는 벌하지 아니한다": "", "의사결정능 력은 고려하지 않는다": ""}, "q:crim_g-73-013": {"기수가 성립한다": ""}, "q:crim_g-66-001": {"틀에 일관되게 묶여 있지 않아요": "", "아니에요": ""}, "q:crim_g-67-004": {"규정이 아니에요": ""}, "q:crim_g-67-008": {"실행에 착수해야 성립해요": ""}, "q:crim_g-67-009": {"필요는 없어요": ""}, "q:crim_g-67-016": {"책임을 인정해요": ""}, "q:crim_g-67-024": {"공동정범이 될 수 있다": "pu"}, "q:crim_g-68-005": {"‘범죄로 생긴 물건’이": ""}, "q:crim_g-68-011": {"자수가 아니에요": "pu"}, "q:crim_g-68-012": {"관련성을 따지지 않아요": ""}, "q:crim_g-68-019": {"발표하게 하는 건 허용되지 않아요": ""}, "q:c4634-02-018": {"강간죄를 막지 못해요": "pu"}, "q:c4634-02-019": {"먼저일 필요는 없어요": ""}, "q:c4634-02-023": {"판단하지 않아요": ""}, "q:c4634-02-024": {"잃어야 하는 게 아니에요": ""}, "q:c4634-02-026": {"경합이 아니에요": ""}, "q:c4634-06-011": {"사람을 체포 또는 감금하여 가혹한 행위를 가한 경우": ""}, "q:c4634-06-013": {"의무가 내포되어 있다 고 할 수 없다": "pu"}, "q:c4634-03-014": {"모욕죄가 돼요": "pu"}, "q:c4634-03-015": {"모욕죄가 안 돼요": "nu"}, "q:c4634-03-018": {"보호되는 업무라": "pu"}, "q:c4634-03-021": {"위계에 의한 업무방해예요": "pu"}, "q:c4634-03-029": {"의사는 상관없어요": ""}, "q:c4634-07-009": {"업무의 적정성 내지 공정성이 방해된 경우에도": "", "업무방해죄가 성립한다": "", "업 무가 방해되지 않았다고 할 수 없다고 할 것이다": "pu", "위험이 발생하였다고 하지 아니할 수 없다": "pu"}, "q:c4634-04-009": {"적용되지 않아요": ""}, "q:c4634-04-010": {"친족이어야 하는 건 아니에요": ""}, "q:c4634-04-026": {"따지지 않아요": ""}, "q:c4634-05-009": {"객체가 돼요": "p"}, "q:c4634-05-012": {"손해 발생을 요건으로 하지 않아요": ""}, "q:c4634-05-015": {"사기죄가 돼요": "pu"}, "q:c4634-05-017": {"착수가 있어요": "pu"}, "q:c4634-05-021": {"실행 착수가 있어요": "pu"}, "q:c4634-05-025": {"아직 기수가 아니에요": ""}, "q:c4634-05-028": {"사기죄 하나로 포괄되지 않아요": ""}, "q:c4634-08-003": {"가리지 않아": ""}, "q:c4634-08-007": {"가리지 않아": ""}, "q:c4634-08-018": {"협박으로 평가될 수 없다": "nu"}, "q:crim_s-09-006": {"범행을 유발한 건 위법한 함정수사예요": "nu"}, "q:crim_s-09-010": {"의무가 아니에요": ""}, "q:crim_s-09-014": {"혐의가 필요 없어요": ""}, "q:crim_s-09-017": {"조력권 고지는 필요 없어요": ""}, "q:crim_s-09-019": {"수사 대상이에요": ""}, "q:crim_s-10-001": {"형식을 갖췄다고 보기 어려워요": "", "보지 않": ""}, "q:crim_s-10-014": {"효력이 없어요": ""}, "q:crim_s-10-015": {"주지 않았어도 철회할 수 없어요": ""}, "q:crim_s-10-016": {"것까지는 아니에요": ""}, "q:crim_s-10-017": {"고소는 유효해요": ""}, "q:crim_s-10-023": {"자수가 아니에요": "pu"}, "q:crim_s-10-024": {"아니라서 자수가 안 돼요": "pu"}, "q:crim_s-16-001": {"아니에요": ""}, "q:crim_s-16-004": {"수사의 단서에 불과 하므로 임의수사라고": ""}, "q:crim_s-16-007": {"아니에요": ""}, "q:crim_s-16-011": {"해당하지 않는다": "pu", "함정수사에 해당 하지 않는다": "pu"}, "q:crim_s-16-013": {"법정대리인에 해당한다": ""}, "q:crim_s-16-020": {"되지 않아": "", "미치지 않아": ""}, "q:crim_s-11-010": {"8시간을 넘으면 안 돼요": ""}, "q:crim_s-11-022": {"필요는 없어요": ""}, "q:crim_s-17-010": {"체포하는 자의 입장": ""}, "q:crim_s-12-002": {"권한까지 주지는 않아요": ""}, "q:crim_s-12-004": {"범죄사실로 다시 긴급체포할 수 없어요": ""}, "q:crim_s-12-008": {"죄증이 명백하지 않아 위법해요": "nu"}, "q:crim_s-13-006": {"구속취소 청구권자가 아니에요": ""}, "q:crim_s-13-015": {"수는 없어요": ""}, "q:crim_s-13-020": {"압수하는 건 포괄적 압수라 위법해요": "nu"}, "q:crim_s-14-002": {"사본 교부 의무": ""}, "q:crim_s-14-005": {"교부해야 하는 건 아니에요": ""}, "q:crim_s-14-008": {"사후 영장이 필요 없어요": ""}, "q:crim_s-14-010": {"의무까지는 없어요": ""}, "q:crim_s-14-017": {"사람에게만 참여권을 인정해요": ""}, "q:crim_s-14-024": {"해야 하는 거예요": ""}, "q:crim_s-15-008": {"‘타인간의 대화’가 아니에요": ""}, "q:crim_s-15-009": {"감청이 아니에요": ""}, "q:crim_s-15-012": {"재심청구 사건에서는 청구할 수 없어요": ""}, "q:crim_e-22-001": {"들어가지 않아": ""}, "q:crim_e-22-015": {"임의수사는 허용된다": ""}, "q:crim_e-19-005": {"없앨 필요까지는 없어요": ""}, "q:crim_e-23-015": {"해당하지 않아": ""}, "q:crim_e-23-020": {"않는다": ""}, "q:crim_e-21-002": {"늘 인정되는 건 아니에요": "nu", "부정될 수 있어요": "nu"}, "q:c4566-24-004": {"적용하지 않는다": "pu"}, "q:c4566-24-005": {"종료시기가 일치하지 않는다": "", "침해행위가 종료하기까지 가능하다": "", "정당방위가 가능하다": "", "아니고 진정신분범에 해당한다": ""}, "q:c4566-24-009": {"기수범이 성립한다": ""}, "q:c4566-24-010": {}, "q:c4566-24-012": {"우연방위에 해당한다": ""}, "q:c4566-24-013": {"아니에요": ""}, "q:c4566-24-015": {"금지착오에 해당한다": "", "벌하지 않는다": "", "없다": "p"}, "q:c4566-24-017": {"되지 않아": ""}, "q:c4215-25-005": {"따지지 않아요": ""}, "q:c4215-25-006": {"정당방위가 안 돼요": "pu"}, "q:c4215-25-008": {"판단하는 게 아니에요": ""}, "q:c4215-25-009": {"중지미수를 인정하지 않아요": ""}, "q:c4215-25-010": {"명시적일 필요가 없어요": "", "丙도 공동정범이 된다": "pu", "합동절도(특수절도)": "pu"}, "q:c4215-25-011": {"실행행위가 있어야 성립해요": "", "현실적으로 기여해야 성립해요": ""}, "q:c4215-25-014": {"필요하지 않아요": ""}, "q:c4215-25-018": {"이득에 한정되지 않아요": "", "제한은 없어요": ""}, "q:c4215-25-021": {"등록명의자일 필요는 없어요": "", "보지 않아요": ""}, "q:c4215-25-022": {"없어도 성립해요": ""}, "q:c4215-25-024": {"통솔체계가 필요 없어요": "", "실체적 경합(여러 행위를 각각 따로 처벌)이 아니에요": "", "미수범 처벌규정을 두지 않았어요": ""}, "q:c4215-25-027": {"청탁이나 의무위반이 필요 없어요": ""}, "q:c4215-25-029": {"사정이 없으면 위법하지 않아요": "", "혐의는 필요 없어요": "", "명문이 없어요": ""}, "q:c4215-25-030": {"효력이 없어요": "", "입법상 흠결이 아니에요": "", "확정적 인식을 말해요": ""}, "q:c4215-25-031": {"생기는 건 아니에요": "", "영장이 필요 없어요": ""}, "q:c4215-25-033": {"접견교통권이 인정돼요": "", "관찰하는 건 가능해요": ""}, "q:c4215-25-036": {"기본권 침해로 한정되지 않아요": ""}, "q:c4215-25-038": {"증거능력이 되살아나지 않아요": ""}, "q:c4215-25-039": {"조사가 필요 없어요": "", "탄핵증거가 될 수 없어요": ""}, "q:c4215-26-001": {"되지는 않아요": "", "사업주·행위자 관계는 포함되지 않아요": ""}, "q:c4215-26-003": {"발생을 요하지 않아요": ""}, "q:c4215-26-007": {"현재성이 인정돼요": "nu"}, "q:c4215-26-008": {"감정 의견에 반드시 기속되지 않아요": ""}, "q:c4215-26-012": {"누범 전과가 될 수 없어요": "", "선고유예 결격사유에 해당해요": "", "일부만 집행유예로 나눌 수 없어요": ""}, "q:c4215-26-013": {"상해가 될 수 있어요": "pu", "습벽을 말하고 다른 범죄까지 끌어오면 안 돼요": ""}, "q:c4215-26-029": {"경우로 넓혀 읽으면 안 돼요": "", "위법이 되지 않아요": "pu"}, "q:c4215-26-030": {"재고소 금지에 해당하지 않아요": "", "필요가 없어요": ""}, "q:c4215-26-031": {"항고·준항고 대상이 아니에요": ""}, "q:c4215-26-032": {"등으로 한정되지 않아요": "", "항고도 허용되지 않아요": "", "허용되는 건 아니에요": ""}, "q:c4215-26-033": {"때에만 예외적으로 허용돼요": "", "보장 대상이 아니에요": ""}, "q:c4215-26-035": {"‘타인간의 대화’가 아니에요": ""}, "q:c4215-26-036": {"요구하지 않아요": ""}, "q:c4215-26-040": {"성립하는 건 아니에요": ""}, "q:c4215-27-001": {"없이 쓸 수 없어요": ""}, "q:c4215-27-003": {"공범도 가능해요": ""}, "q:c4215-27-006": {"뜻은 아니에요": "", "인정되는 건 아니에요": "", "곧 위법해지지는 않아요": ""}, "q:c4215-27-008": {"공범 성립도 막지 않아요": "", "적용해 고의를 부정해요": "", "‘직접 적용’이 아니에요": ""}, "q:c4215-27-009": {"중지미수 문제가 아니에요": ""}, "q:c4215-27-015": {"되는 건 아니에요": ""}, "q:c4215-27-017": {"생길 필요는 없어요": ""}, "q:c4215-27-021": {"장물죄 쪽이 문제예요": ""}, "q:c4215-27-022": {"사기 등이 문제예요": ""}, "q:c4215-27-030": {"명문 규정은 없어요": "", "함정수사가 되지 않아요": "pu"}, "q:c4215-27-033": {"그 취지를 기재하는 거예요": "", "‘할 수 있다’가": "", "‘하게 하여야 한다’예요": ""}, "q:c4215-28-001": {"느껴야 하는 건 아니에요": ""}, "q:c4215-28-005": {"인식대상이 아니에요": "", "과실범 처벌도 가능해요": ""}, "q:c4215-28-007": {"필요는 없어요": "", "상습성 발현이 아니라고 단정할 수 없어요": "pu"}, "q:c4215-28-009": {"공모관계에서 이탈한 게 아니에요": "pu"}, "q:c4215-28-011": {"행위표준설을 취하지 않아요": ""}, "q:c4215-28-012": {"발각돼도 취소할 수 없어요": "", "‘고의 또는 과실’이": "", "‘고의로’": "", "뒤에는 취소할 수 없어요": ""}, "q:c4215-28-016": {"전파 가능성을 배제할 수 없어요": "pu"}, "q:c4215-28-023": {"자체로 성립해요": ""}, "q:c4215-28-024": {"것일 필요가 없어요": ""}, "q:c4215-28-033": {"영향을 미치지 않아요": ""}, "q:c4215-28-038": {"증명이 있어야 해요": ""}, "q:c4215-28-039": {"요구되지 않아요": ""}, "q:c4215-29-002": {"성적 동기·목적이 필요 없어요": ""}, "q:c4215-29-008": {"착수예요": "p"}, "q:c4215-29-022": {"불법영득의사(내 것으로 삼으려는 의사)는 필요 없어요": ""}, "q:c4215-29-032": {"동의가 필요한 건 아니에요": ""}, "q:c4215-29-040": {"고소취소 효력이 없어요": ""}, "q:c4215-30-004": {"고의를 인정해요": "", "내용까지 인식이 필요한 건 아니에요": "", "학설 결론이 갈리지 않아요": ""}, "q:c4215-30-005": {"의무가 없어지지 않아요": "pu"}, "q:c4215-30-007": {"이유가 없어요": "pu", "이유가 생기지 않아요": "pu", "이유를 인정하기 어려워요": "pu"}, "q:c4215-30-009": {"의사 억압이 필요 없어요": "", "경우에는 적용되지 않아요": "", "‘장기 또는 다액’이": "", "‘정범의 형’이": ""}, "q:c4215-30-017": {"횡령이고 절도죄가 안 돼요": ""}, "q:c4215-30-030": {"변사자가 아니에요": ""}, "q:c4215-30-034": {"심문이 가능해요": ""}, "q:c4215-31-003": {"전제가 아니에요": ""}, "q:c4215-31-009": {"사회적 평균인이 인식할 수 있었던 사정만 고려해요": ""}, "q:c4215-31-018": {"곧 부정되지는 않아요": ""}, "q:c4215-31-033": {"영향이 없어요": ""}, "q:c4215-31-034": {"무죄": ""}, "q:c4215-31-040": {"불요설이면 긴급피난이 성립해요": "", "재물손괴 기수가 안 돼요": ""}, "q:c4634-01-b01": {"시작된 때": ""}, "q:c4634-01-b07": {"들어가지 않아요": ""}, "q:c4634-02-b01": {"필요 없어요": ""}, "q:c4634-02-b02": {"기수가 성립해요": ""}, "q:c4634-02-b04": {"영아는 객체가 되지 못해요": ""}, "q:c4634-04-b05": {"사기죄": "pu"}, "q:c4634-04-b10": {"강도상해죄가 각각 성립": "pu"}, "q:crim_s-09-b06": {"아니에요": ""}, "q:crim_s-10-b01": {"고소의 내용": ""}, "q:crim_s-10-b11": {"적용되지 않아": ""}, "q:crim_s-14-b01": {"넓혀 해석할 수 없어요": ""}, "q:crim_e-20-b02": {"증거로 쓸 수 없어요": "nu"}, "q:crim_e-20-b04": {"피의자를 대신해 진술할 수는 없어요": ""}, "q:crim_e-20-b07": {"탄핵증거로도 쓸 수 없어요": "nu", "독립 증거로도": "nu"}, "q:crim_e-21-b12": {"전문법칙(법정 밖에서 한 말은 증거로 못 씀)이 적용되지 않아요": ""}, "q:crim_g-65-b03": {"요구하지 않고": ""}, "q:crim_g-68-b01": {"없어요": ""}, "q:c4215-32-003": {"작위": ""}, "q:c4215-32-006": {"미수는 처벌규정이 없어요": ""}, "q:c4215-32-007": {"추정할 수 없어요": "pu", "사문서위조": "pu"}, "q:c4215-32-013": {"신체 접촉이 필요 없어요": ""}, "q:c4215-32-016": {"비방 목적은 필요 없어요": ""}, "q:c4215-32-018": {"친족상도례가 적용되지 않아요": "pu"}, "q:c4215-32-020": {"쉽게 단정하면 안 돼요": ""}, "q:c4215-32-029": {"친족 특례는 없어요": ""}, "q:c4215-32-034": {"적법절차의 실질적 침해는 아니에요": "pu", "참여가 필요 없어요": ""}, "q:c4215-32-035": {"압수목록 교부를 미룰 수 없어요": "", "참여권이 보장되지 않아요": ""}, "q:c4215-32-038": {"원진술자의 진술": ""}, "q:c4215-33-002": {"따지지 않고": ""}, "q:c4215-33-003": {"공범관계와 같다고 볼 수 없어요": ""}, "q:c4215-33-005": {"정당행위가 아니에요": "pu"}, "q:c4215-33-006": {"목적의 정당성이 없어요": "pu"}, "q:c4215-33-007": {"정당한 이유가 없어요": "pu"}, "q:c4215-33-008": {"정당한 이유가 인정되지 않았어요": "pu", "정당한 이유 없음": "pu"}, "q:c4215-33-035": {"대화가 아니어서": "pu", "청취(실시간)에 포함되지 않아요": ""}, "q:c4215-33-037": {"신빙성을 부정하면 안 돼요": ""}, "q:c4215-34-005": {"불벌 규정(§21 제3항)이 준용되지 않아요": ""}, "q:c4215-34-006": {"정당행위가 아니에요": "pu", "보지 않아": "p"}, "q:c4215-34-007": {"위법성조각사유 전제사실의 착오가 아니에요": ""}, "q:c4215-34-019": {"구성요건해당성(절취)이 없어요": ""}, "q:c4215-34-020": {"수액을 명시하지 않아도": "", "아니에요": ""}, "q:c4215-34-035": {"위법이 되지 않아요": "pu"}, "q:c4215-34-038": {"함부로 뒤집으면 안 돼요": ""}, "q:ex25b-crim-02": {"주관적 동기나 목적이 필요 없다": ""}, "q:ex25b-crim-03": {"위법한 선행행위에 한정되지 않아요": ""}, "q:ex25b-crim-05": {"이중 평가할 수 없어요": ""}, "q:ex25b-crim-06": {"긴급피난(§22)": ""}, "q:ex25b-crim-07": {"'법률적 수단이 하나도 없을 것'이 아니에요": ""}, "q:ex25b-crim-10": {"명시적일 필요가 없어요": ""}, "q:ex25b-crim-13": {"받지 않아요": ""}, "q:ex25b-crim-16": {"거동": "", "공포심을 실제로 느낄 필요가 없어요": ""}, "q:ex25b-crim-18": {"비방의 목적은 필요 없어요": ""}, "q:ex25b-crim-22": {"불법영득의사(내 것으로 삼으려는 의사)가 필요 없어요": ""}, "q:ex25b-crim-23": {"미수범 처벌규정이 없어요": ""}, "q:ex25b-crim-28": {"성년후견인이 대신할 수 없어요": "", "적법한 고소로 보기 어려워요": "", "위법하지 않아요": ""}, "q:ex25b-crim-29": {"6시간 구금을 허용하는 것이 아니에요": "", "해당한다": ""}, "q:ex25b-crim-31": {"사후 영장도 필요 없어요": ""}, "q:ex25b-crim-32": {"구속영장의 적법성에 영향이 없어요": "", "속행만으로 영장 효력에 영향이 없어요": ""}, "q:ex25b-crim-33": {"결정으로도 제한할 수 없어요": "", "접견교통권이 인정돼요": ""}, "q:ex25b-crim-34": {"별도 영장": ""}, "q:ex25b-crim-39": {"전문증거가 아니에요": "", "진술이 있었다는 사실": "", "동일성·무결성": ""}, "cr41#10": {"40여 일이 지난 후": "pu", "변호인의 조력을 받으며 임의로 이루어진": "pu", "공개된 법정에서": "pu"}, "cr41#11": {"없어지지 않아": "pu", "보지 않아": "", "범죄사실의 존재를 추론": "nu", "우연히 피고인이 작성하였고": "nu", "일부 부합되는 사실의 기재": "nu"}, "cr41#16": {"따지지 않아": "", "사법경찰관 작성의 피의자신문조서": "nu", "내용을 부인하더라도": "nu", "공범관계에 있는 다른 피고인": "nu", "성립의 진정과 내용을 인정하면": "nu"}, "cr42#01": {"아니에요": "", "공범관계가 있는 다른 피의자": "nu", "검사 이외의 수사기관 작성의 피의자신문조서": "nu"}, "cr42#07": {"동의하지 않": "", "없어지지 않아": "pu", "항소심에 출석하여": "pu", "증거동의 간주 후 증거조사를 완료": "pu", "증거동의를 철회 또는 취소한다는 의사표시": "pu"}, "cr42#08": {"아니에요": "", "임의성이 있어 그 증거능력이 부여된다면": "nu", "자백의 진실성과 신빙성까지도 당연히 인정된다": "nu"}, "cr42#09": {"없다": "", "믿지 않아": ""}, "q:c4634-09-004": {"사용대차·임대차·위임 같은 계약으로 정해져야 하는 건 아니에요": ""}, "q:c4634-09-020": {"타인의 사무를 처리하는 자가 아니라서": ""}, "q:c4634-11-002": {"주권은 재물": "p"}, "q:crim_g-68-017": {"집행유예로 할 수 없어요": ""}, "q:c4566-24-016": {"살인미수죄가 성립하게 된다": "pu"}, "q:c4634-04-b04": {"절도죄": "pu"}, "q:crim_s-10-b08": {"미치지 않고": ""}, "q:c4215-28-032": {"반드시 심문해야 해요": "", "청구된 날의 다음날까지": "", "휴대전화 문자전송": "", "구속영장 청구가 기각되어 효력이 소멸한 경우를 제외하고": "", "다시 선정할 수 있어요": "", "피의자의 출석 없이 심문절차를 진행할 수 있어요": ""}, "q:c4215-31-032": {"제한해서는 안 돼요": "", "지정할 수 있어요": "", "승인 없이": "", "기재해야 해요": "", "허용되지 않아요": "nu", "취소·변경을 청구": ""}, "q:ex26b-crim-11": {"정범의 고의": "", "제31조 제1항": "", "신분자로서의 형": "", "정범의 범죄행위가 인정되는 것이 전제요건": "", "교사자와 피교사자 모두": ""}, "q:lib-cr40-11": {"탄핵증거로도 쓸 수 없어요": "nu"}, "q:c4634-09-011": {"불법영득의사가 없다고 봐요": "nu"}, "q:c4634-08-002": {"절도죄": "pu"}, "q:c4634-08-005": {"절도죄": "pu"}, "q:c4215-33-010": {"절도교사범": "pu"}, "q:c4634-08-015": {"사기죄가 성립하기 위해서는": "", "기망행위와 상대방의 착오 및 재물의 교부 또는 재산상의 이익의 공여와의 사이에 순차적인 인과관계가 있어야 하지만": "", "착오에 빠진 원인 중에 피기망자 측에 과실이 있는 경우에도 사기죄가 성립한다": "pu"}, "cr24#15": {"기망행위와 상대방의 착오 및 재물의 교부 또는 재산상의 이익의 공여와의 사이에 순차적인 인과관계가 있어야 하지만": "", "착오에 빠진 원인 중에 피기망자 측에 과실이 있는 경우에도 사기 죄가 성립한다": "pu"}, "cr24#16": {"기망행위에 의한 재산이나 재산상 이익의 취득에 있는 것이고": "", "상대방에게 현실적으로 재산상 손해가 발생함을 요건으로 하지 아니한 다": "", "그 자체로써 피해자의 재산침해가 되어 이로써 곧 사기죄가 성립하는 것이고": "pu", "상당한 대가가 지급되었다거나 피해자의 전체 재산상에 손해가 없다 하여도 사기죄의 성립에는 그 영향이 없으므로": "pu", "상대방에게 현실적으로 재산상 손해가 발생함을 요건으로 하지 아니한다": "", "상해를 과장하여": "pu", "보험금 전체": "pu", "경미한 상해를 입었다고 하더라도": "pu"}, "cr22#07": {"법인": "n", "협박죄의 객체가 될 수 없다": "nu", "공포심을 일으킬만한 것이라고 볼 수 없다": "nu"}, "q:c4634-06-007": {"법인": "n", "협박죄의 객체가 될 수 없다": "nu", "공포심을 일으킬만한 것이라고 볼 수 없다": "nu"}, "cr46#03": {"임차인 물건을 임의 매각하거나 반환을 거부하면 횡령죄": "pu", "임의로 매각": "pu", "임대인의 방해로 옮기지 못하고": "pu", "반환을 거부하였다면": "pu"}, "cr46#05": {"횡령죄를 구성해요": "pu", "윤락녀가 받은 화대": "pu", "포주가 보관하였다가 분배하기로 약정": "pu", "보관 중인 화대를 임의로 소비한 경우": "pu"}, "cr46#09": {"횡령이고": "p", "각 학교법인의 금원을 다른 학교법인을 위하여 사용": "pu", "전출한 금원보다 더 많은 금원을 유입": "pu"}, "q:cri-park-651": {"방법밖에는 없다": ""}, "cr44#27": {"상상적 경합": "pu", "신용협동조합의 전무": "pu", "조합의 담당직원을 기망하여": "pu", "금원을 교부 받은 행위": "pu"}, "park4#31": {"비판범죄학": "-", "낙인이론": "-"}, "q:cri-park-406": {"비판범죄학": "-", "낙인이론": "-"}, "park4#32": {"셀린": "-"}, "q:cri-park-264": {"셀린": "-"}};
  var HL_PN = null, HL_PNM = null;
  /* ---------- v7.2 ⭕/△ 핵심 '단어' 표시 (수진 님 12/08 "'톡톡'에 파란 세모, '진통'에 빨간 동그라미 … 문장 옆이 아니라 단어 위에") ----------
     · q.kw  = { 단어: 'p'|'n' } 그 문항 판례의 결론을 가르는 핵심 단어 (p 긍정 판례 → 빨강 ⭕ / n 부정 판례 → 파랑 △)
     · q.kwo = { 보기번호: { 단어: 'p'|'n' } } 4지선다 보기별 (1줄 OX로 쪼갤 때 그 보기 것만)
     · 해설·🔎 쉬운 예·(답한 뒤) 문장에서 그 단어를 찾아 단어를 둘러싸게 그린다. 답하기 전에는 그리지 않는다 (정답이 새지 않게)
     · 짧은 [[핵심구]]도 같은 규칙(⭕/△), 길게 읽어야 하는 구절·판례 결론은 빨강/파랑 밑줄 */
  var HL_KW = null;
  function kwMap(q, idx) {
    if (!q || (!q.kw && !q.kwo)) return null;
    var m = {}, n = 0, k, j;
    if (q.kw) for (k in q.kw) { m[k] = q.kw[k]; n++; }
    if (q.kwo) {
      /* 선지별 핵심 단어는 그 선지(1줄 OX)에서만 — 4지선다 해설 전체에 섞으면 다른 선지 단어·뜻이 겹친다 */
      if (idx != null) { var o = q.kwo[idx]; if (o) for (k in o) { m[k] = o[k]; n++; } }
    }
    /* 12/23 (IMG_5767): 범죄학은 틀린 문장을 표시하는 파란 판정(kw 'n'·'nu')을 칠하지 않는다 — data.kw 는 그대로 두고 여기서만 뺀다 */
    if (n && q.s === 'cri') {
      var cm = {};
      for (k in m) if (m[k] !== 'n' && m[k] !== 'nu') cm[k] = m[k];
      m = cm; n = Object.keys(m).length;
    }
    return n ? m : null;
  }
  /* 12/26: 자료실 책(q 문항) 해설에도 문제은행과 같은 조건 낱말(it.kw) 표시를 쓴다
     — 'pu'는 빨간 밑줄, 'p'는 빨간 동그라미. 범죄학 책(park…)은 'pu'/'p'만(형사법식 파랑 판정은 쓰지 않는다) */
  function libKwMap(it, bid) {
    var m = it && it.kw;
    if (!m || typeof m !== 'object') return null;
    var out = {}, n = 0, k, isPark = /^park/.test(String(bid || ''));
    for (k in m) {
      if (isPark && m[k] !== 'p' && m[k] !== 'pu' && !/^p[123][uh]$/.test(m[k])) continue;   /* 12/26: p1u·p1h… = 같은 색 짝(밑줄↔형광펜) */
      out[k] = m[k]; n++;
    }
    return n ? out : null;
  }
  /* 12/26: 자료실 박상민 범죄학 책(park…)은 문제은행 범죄학 문항과 같은 판정 규칙(s:'cri')을 쓴다
     — 형사법식 '…아니라 뒤=빨강'·판례 결론 색을 책 해설에 자동으로 긋지 않는다 */
  function libPnCtx(it, bid) {
    return { a: it.a, key: bid + '#' + it.n, s: /^park/.test(String(bid || '')) ? 'cri' : '' };
  }
  function kwWith(map, fn) {
    var prev = HL_KW;
    HL_KW = map;
    try { return fn(); } finally { HL_KW = prev; }
  }
  function kwRe(words) {
    return new RegExp(words.map(function (w) { return w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|'), 'g');
  }
  function kwWords(map) { return Object.keys(map || {}).filter(function (w) { return w && w.length >= 1; }).sort(function (a, b) { return b.length - a.length; }); }
  /* 해설 글에서 핵심 단어를 [[단어]]로 감싼다. 핵심 단어를 품은 긴 [[핵심구]]는 괄호를 풀어 단어 표시가 묻히지 않게 */
  /* 12/15: q.kw 낱말이 기존 [[핵심구]] 괄호를 걸쳐 있으면 그 괄호를 풀어 낱말이 통째로 칠해지게 한다
     (전에는 '특히 강제수사의 [[경우에 강조된다]]'에서 낱말 앞부분이 안 칠해지고 괄호 안만 초록으로 남았다) */
  function kwUnwrapKwBrackets(s, words) {
    var reB = /\[\[([^\[\]\n]{1,70})\]\]/g, m, pos = 0, out = '', brs = [];
    s = String(s || '');
    while ((m = reB.exec(s))) {
      out += s.slice(pos, m.index);
      var a = out.length;
      out += m[1];
      brs.push([a, out.length, m[1]]);
      pos = m.index + m[0].length;
    }
    out += s.slice(pos);
    if (!brs.length) return s;
    var keep = brs.map(function () { return true; });
    brs.forEach(function (b, i) {
      var inner = b[2], a = b[0], j, w, k;
      if (HL_KW[inner]) return;                                   /* 괄호 안이 그대로 q.kw 낱말 */
      for (j = 0; j < words.length; j++) if (inner.indexOf(words[j]) >= 0) { keep[i] = false; return; }
      for (j = 0; j < words.length; j++) {                        /* 낱말이 괄호를 걸쳐 있음 */
        w = words[j]; k = w.indexOf(inner);
        if (k < 0) continue;
        if (a - k >= 0 && out.substr(a - k, w.length) === w) { keep[i] = false; return; }
      }
      /* 괄호의 앞·뒤 경계가 낱말 한가운데를 자르는 경우 (…[[각 행위마다 보강증거]]가 필요해요) 도 괄호를 푼다 */
      for (j = 0; j < words.length; j++) {
        w = words[j];
        var from = 0, at;
        while ((at = out.indexOf(w, from)) >= 0) {
          if ((a > at && a < at + w.length) || (b[1] > at && b[1] < at + w.length)) { keep[i] = false; return; }
          from = at + 1;
        }
      }
    });
    var res = '', p = 0;
    brs.forEach(function (b, i) {
      res += out.slice(p, b[0]) + (keep[i] ? '[[' + out.slice(b[0], b[1]) + ']]' : out.slice(b[0], b[1]));
      p = b[1];
    });
    return res + out.slice(p);
  }
  function kwWrap(s) {
    /* 12/26: 같은 색 짝 코드(p1u·p1h…)는 [[ ]]로 사람이 직접 건 자리에만 칠한다 — 쉬운 예 같은 다른 글에서 자동으로 감싸지 않는다 */
    var words = kwWords(HL_KW).filter(function (w) { return !/^p[123][uh]$/.test(HL_KW[w]); });
    if (!words.length) return s;
    /* 🔧 2026-12-10 낱말 경계 — '제왕절개'가 '제왕절개수술' 안에서 걸려 글자 중간부터 칠해지던 문제
       (앞 글자가 한글이면 낱말 중간, 뒤 글자가 한글이면 조사로 시작할 때만 낱말 경계) */
    var alt = words.map(function (w) { return w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|');
    var re = new RegExp('(^|[^가-힣])(' + alt + ')', 'g');
    function mark(part) {
      re.lastIndex = 0;
      return part.replace(re, function (m0, pre, w, off, whole) {
        var end = off + m0.length;
        if (/[가-힣]/.test(whole.charAt(end)) && !kwEndOk(whole.slice(end, end + 4))) return m0;   /* 낱말 중간에서 끝남 */
        return pre + '[[' + w + ']]';
      });
    }
    s = kwUnwrapKwBrackets(s, words);
    return s.split(/(\[\[[^\[\]\n]{1,70}\]\])/g).map(function (part, i) {
      if (i % 2) return part;
      return mark(part);
    }).join('');
  }
  /* ---------- ⭕/△ 를 칠하는 자리 (수진 님 12/11 IMG_4695 확정 기준) ----------
     · ⭕빨강 / △파랑 = 결론을 가르는 ‘핵심 조건·전제 낱말’ 하나에만.
       - q.kw(사람이 고른 핵심 단어) · PN_OX 표(사람이 한 항목씩 읽고 정한 판정) · ‘…아니라’ 뒤에 온 맞는 낱말
       - 그리고 그 말이 ‘낱말’이어야 한다: 6글자 이하 · 띄어쓰기 1번 이하 · 서술형 어미 없음
     · 밑줄(hl-u)만 = 낱말 하나로 긍정·부정을 말하기 어려운 것
       - 구·절·문장 전체가 긍정·부정인 경우 (…성립하지 않습니다 · …필요가 없다 · …틀렸다)
       - 뒤에 붙은 ‘없어·아니다’가 뜻을 정하는 경우 ([[전파할 의사]]가 없어 → ‘전파할 의사’ 자체는 중립)
       - 6글자를 넘거나 서술형 어미가 붙은 구절
     애매하면 밑줄 쪽으로 — 엉뚜한 낱말에 동그라미·세모를 치는 것이 가장 나쁘다 (12/10 형광펜 교훈) */
  var PN_PART_END = /(?:에서|에게|에는|에도|으로|이라고|이라는|부터|까지|보다|처럼|이나|이며|이란|라는|라고|은|는|이|가|을|를|의|에|도|만|과|와|로|꾘|랑|야)$/;
  var PN_PRED_END = /(?:니다|해요|돼요|예요|이에요|네요|군요|지요|지만|는데|니까|므로|어서|아서|면서|려고|도록|거나|든지|는지|이다|아니다|않다|없다|있다|한다|된다|같다|싶다|하면|되면|으면|다면|라면|하여|되어|[다요죠네냐까어아세니야는은던며한할된될고지])$/;  /* 서·자·인·오·면·여는 명사(서면·피의자·법인·금지착오·수여·참여)와 겹쳐 뺐다 — 조건형은 하면·되면·하여·되어로 */
  /* v7.3.11 조건 낱말(q.kw) 낱말 경계 — 조사(HL_PART) 말고도 명사 뒤에 바로 붙는 '하·되·받·시키'(협력하여야·확정되면·발급받았다),
     서술격 '라'(친부모라도)·조사 '나'(국가나)·'관계'(실체적 경합관계)면 낱말이 거기서 끝난 것으로 본다.
     (12/12 전수 점검: 이 경계 때문에 조건 낱말 110곳이 지문에 아예 안 그려졌다) */
  var KW_FOLLOW = /^(?:하|한|할|함|해|했|되|된|될|됨|돼|됐|받|시키|시켜|당하|당한|라|나|관계)/;
  function kwEndOk(t) { return HL_PART.test(t) || KW_FOLLOW.test(t); }
  /* 지문 조건 낱말 모양 크기 — 5글자 이상 구절(kwl)은 모양을 늘이면 빗변·타원이 글자를 가로질러서 알약·윗변 자른 세모로,
     바로 뒤에 조사·'하다'가 붙으면(kwj) 오른쪽 틈을 줄여 '아닌 자 가'처럼 떨어져 보이지 않게 */
  function kwSizeCls(w, nx) {
    var t = String(w).replace(/[\s'‘’"“”·,.()「」｢｣\[\]…]/g, '');
    return (t.length > 4 ? ' kwl' : '') + (/[가-힣]/.test(nx || '') ? ' kwj' : '');
  }
  /* 조건 낱말은 사람이 고른 명사(구)라 '소지·아버지·냉장고·최대한·홈페이지'처럼 지·고·한으로 끝나도 명사다 —
     판정은 아래 pnUnitOk 한 곳으로 모았다 (v7.3.12) */
  /* 용언으로 끝나는 꼴 — 한 낱말짜리에서도 이것으로 끝나면 '단어'가 아니라 서술(…하여·…되어·…없이·…하는) → 색 밑줄만 */
  var PN_VERB_END = /(?:하여|되어|하여야|해야|하지|되지|하는|되는|되면|하면|없이|없는|않은|않고|않아|않았|있어|없어|받아|주어|보아|내어|시키|당하|하게|되게|이라|하고|하며|해서|입니다|습니다|예요|이에요|이에|이었다|였다|이죠|하죠|한다|된다|이다|있다|없다|같다|싶다)$/;
  /* v7.3.12 (수진 님 12/12 IMG_4797 — "내가 너무 긴 구절이나 문장은 세모나 동그라미 꼭 안 해도 되고 색만 부정 파랑·긍정 빨강해서 밑줄 치라고 했잖아,
     핵심 '단어'만 세모·동그라미라고 도대체 몇 번을 말해줘야 하는 거야") — ⭕/△는 핵심 '단어'에만, 구·절은 색 밑줄만.
     v7.3.11 은 q.kw 에 16글자·4어절까지 허용해서 '직접적인 접촉을 하지 아니하였고' 같은 문장 위에 큰 알약·사다리꼴을 그렸다(기준 위반).
     · 한 어절(띄어쓰기 없음): 10글자 이하 + 용언 어미로 끝나지 않을 때 — '미성년자유인죄'·'냉장고'·'홈페이지' 같은 명사는 통과
     · 두 어절: 6글자 이하 + 조사·서술 어미로 끝나지 않을 때 — '상사의 명령'·'발언권·의결권' 통과, '풀어 준'·'입회 없이' 제외
     · 세 어절 이상: 밑줄만 (사람이 확인한 명사구 PN_UNIT_OK 만 예외)
     · 애매하면 밑줄 쪽 — 엉뚱한 데 큰 표시를 치는 것이 가장 나쁘다 (12/10 형광펜 교훈) */
  var PN_UNIT_OK = { '의료인이나 의료법인이 아닌 자': 1, '의료인이 아닌 자': 1, '의료법인이 아닌 자': 1, '미필적 고의': 1, '살인의 고의': 1, '방송의 당사자': 1 };
  function pnUnitOk(w) {
    var w0 = String(w == null ? '' : w).trim();
    if (!w0) return false;
    if (PN_UNIT_OK[w0]) return true;
    var s = w0.replace(/[\s'‘’"“”·,.()「」｢｣\[\]…]/g, '');
    if (!s) return false;
    var sp = (w0.match(/\s/g) || []).length;
    if (!sp) return s.length <= 10 && !PN_VERB_END.test(s);
    if (sp > 1) return false;
    if (s.length > 6) return false;
    if (PN_VERB_END.test(s)) return false;
    var b = s.replace(PN_PART_END, '');
    if (!b || PN_PRED_END.test(b)) return false;
    var last = w0.replace(/['‘’"“”「」｢｣\[\]…·,.]/g, '').split(/\s+/).pop();
    return !PN_PHRASE_END.test(last.replace(PN_PART_END, ''));
  }
  /* 두 낱말짜리([[질문에 답]]처럼)는 마지막 낱말이 서술형이면 '구'로 본다 — '풀어 준', '입회 없이', '법인격 없는' */
  var PN_PHRASE_END = /(?:않|없|있|하|되|받|주|보|내|지|고|며|면|서|자|인|할|된|될|한|준|간|온|난|든|던|은|는|요|다|니|어|아|여|픈)$/;
  function pnWordLike(w) {
    var s = String(w).replace(/[\s'‘’"“”·,.()「」｢｣\[\]…]/g, '');
    if (!s || s.length > 6) return false;
    if ((String(w).match(/\s/g) || []).length > 1) return false;
    var b = s.replace(PN_PART_END, '');            /* 꼬리 조사('이·는·에'…)는 떼고 본다 */
    if (!b) return false;
    if (PN_PRED_END.test(b)) return false;
    if (/\s/.test(String(w).trim())) {
      var last = String(w).trim().replace(/['‘’"“”「」｢｣\[\]…·,.]/g, '').split(/\s+/).pop();
      if (PN_PHRASE_END.test(last.replace(PN_PART_END, ''))) return false;
    }
    return true;
  }
  /* 12/11 수진 님 — 조건절 속 중립 낱말은 동그라미·세모가 아니라 밑줄.
     '임의성'·'수박'·'지정'·'일정한 주거'는 뒤에 붙은 '없어·없으면'이 뜻을 정하는 말이라
     그 낱말 자체는 긍정도 부정도 아니다 (28곳 중 사람이 고른 5개 마킹).
     '범죄능력이 없어서'·'계속범이 아니에요'처럼 결론을 가르는 말은 그대로 둔다 */
  var PN_NEUTRAL_U = { '임의성이': 1, '수박': 1, '지정': 1, '일정한 주거': 1 };
  function pnShape(cls, w, isKw, reason, foll, v) {
    var pv = (v && typeof v === 'object') ? v.v : v;
    if (pv === 'p1u' || pv === 'p2u' || pv === 'p3u') return ' hl-u';   /* 12/26: 짝 색 밑줄만 (배경 없음) */
    if (pv === 'p1h' || pv === 'p2h' || pv === 'p3h') return '';        /* 12/26: 짝 색 형광펜 (배경 있음) */
    if (cls === 'hl-stage') return ' hl-u'; if (cls !== 'hl-pos' && cls !== 'hl-neg') return '';
    if (v === 'pu' || v === 'nu') return ' hl-u';
    /* 구·절·문장 전체가 긍정·부정인 경우(뒤에서 정해진 것)는 밑줄만 */
    if (reason !== 'kw' && reason !== 'table' && reason !== 'prev-repl') return ' hl-u';
    if (PN_NEUTRAL_U[w] && /^\s*(?:[이가]\s*)?없/.test(String(foll || ''))) return ' hl-u';   /* '임의성이 없어'·'지정이 없으면'·'수박이 없어지면' */
    if (!pnUnitOk(w)) return ' hl-u';
    /* v7.3.100 (12/17 · 수진 님 IMG_5134): 5글자를 넘는 구절에 도형을 늘이면 지문(조건 낱말)에서는
       윗변을 자른 사다리꼴, 해설에서는 큰 세모로 다르게 보였다 — 핵심 '단어'와 짧은 두 낱말만 도형을 두고,
       그보다 긴 말은 지문·해설 모두 같은 색 밑줄로 통일한다 (도형은 어느 화면에서나 같은 모양) */
    if (kwSizeCls(w, '').indexOf('kwl') >= 0) return ' hl-u';
    return cls === 'hl-pos' ? ' hl-o' : ' hl-t';
  }
  /* (v7.3.12) pnKwLike 는 없앴다 — ⭕/△ 모양은 pnUnitOk 하나로 정한다 (q.kw·PN_OX 표·'…아니라' 뒤 낱말 모두 같은 기준) */
  /* 1줄 OX 문장(답한 뒤)에 핵심 단어만 ⭕/△ — 다른 형광펜은 그대로 끈다 */
  function oxStmtKwHtml(st, map) {
    var h = oxStmtHtml(st), words = kwWords(map);
    if (!words.length) return h;
    var em = {};
    words.forEach(function (w) { em[esc(w)] = map[w]; });
    /* 🔧 2026-12-10 낱말 경계 — '제왕절개'가 '제왕절개수술' 안에서 걸려 단어 중간부터 칠해지던 문제 */
    var alt = Object.keys(em).sort(function (a, b) { return b.length - a.length; })
      .map(function (w) { return w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|');
    if (!alt) return h;
    var re = new RegExp('(^|[^가-힣])(' + alt + ')', 'g');
    return h.replace(re, function (m0, pre, w, off, whole) {
      var v = em[w];
      if (v !== 'p' && v !== 'n' && v !== 'pu' && v !== 'nu' && v !== 'st' && v !== '') return m0;   /* v7.3.12: '' = 죄가 되는 말은 아니지만 중요한 낱말 → 초록 형광펜 (수진 님 12/12 '협력') */
      var end = off + m0.length;
      if (/[가-힣]/.test(whole.charAt(end)) && !kwEndOk(whole.slice(end, end + 4))) return m0;
      var cls = pnCls(v);   /* 12/15: 'pu'/'nu' = 죄명·법적 결론어 — 도형 없이 빨강/파랑 밑줄 */
      var sp = pnShape(cls, w, true, 'kw', whole.slice(end, end + 16), v);
      if (sp === ' hl-o' || sp === ' hl-t') sp = ' hl-u';   /* 12/17: 문제 지문에는 도형 없이 밑줄만, 도형은 해설에만 */
      return pre + '<mark class="' + cls + sp + ' kw' + kwSizeCls(w, whole.charAt(end)) + '">' + w + '</mark>';
    });
  }   /* HL_PN = {a:'O'|'X', key} OX 지문 해설을 그리는 동안만 / HL_PNM = 한 줄의 판정 목록 */
  /* ---------- v7.3.11 지문(문제 문장)의 '결론을 가르는 조건 낱말'에 ⭕/△ (수진 님 12/12 IMG_4788·4789) ----------
     · 해설의 이유 낱말('위법한 업무')이 아니라 지문 속 조건 낱말('의료인이나 의료법인이 아닌 자'·'발언권·의결권'·'상사의 명령')
     · 색 = 그 조건이 실제로 가져오는 결론 — 된다·인정·성립 → 빨강 ⭕ / 안 된다·부정·불성립 → 파랑 △.
       지문이 맞든 틀리든(O·X) 같은 색: 색은 지문의 주장이 아니라 '진짜 결론'이라 틀린 지문에서는 함정 자리를 짚어 준다
       (v7.3.1 '틀린 문장에는 안 칠함'은 이 기준으로 바꿈 — 그때 걱정은 틀린 문장의 주장 쪽 낱말에 빨강이 붙는 것)
     · 답하기 전·해설을 펴기 전에는 그리지 않는다 (정답이 새지 않게)
     · 이미 그려진 화면의 글자 마디(text node)만 감싸므로 다른 형광펜·태그는 그대로 */
  /* 빈칸 선택지 괄호 '( A / B )' 안의 낱말은 지문에 칠하지 않는다 — 어느 보기가 정답인지 새지 않게 (수진 님 12/22 IMG_5685) */
  function kwInChoice(tn, a, b) {
    var par = tn && tn.parentNode;
    if (!par || !par.childNodes) return false;
    var full = '', off = -1, i, k, rs;
    for (i = 0; i < par.childNodes.length; i++) {
      var ch = par.childNodes[i];
      if (ch === tn) off = full.length;
      full += ch.textContent || '';
    }
    if (off < 0) return false;
    rs = hlChoiceRanges(full);
    for (k = 0; k < rs.length; k++) if (off + a < rs[k][1] && off + b > rs[k][0]) return true;
    return false;
  }
  function kwPaintEl(el, map, noShape, noChoice) {
    if (!el || !map || !el.ownerDocument) return 0;
    var words = kwWords(map).filter(function (w) { return map[w] === 'p' || map[w] === 'n' || map[w] === 'pu' || map[w] === 'nu' || map[w] === 'st' || map[w] === ''; });
    if (!words.length) return 0;
    var doc = el.ownerDocument, n = 0;
    var shapeW = {};
    if (!noShape) {
      words.forEach(function (w) {
        var c = pnCls(map[w]), sp = pnShape(c, w, true, 'kw', '', map[w]);
        if (sp === ' hl-o' || sp === ' hl-t') shapeW[w] = 1;
      });
    }
    function pass(shapesOnly) {
      var ws = words.filter(function (w) { return !!shapeW[w] === shapesOnly; });
      if (!ws.length) return;
      var alt = ws.map(function (w) { return w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|');
      var re = new RegExp('(^|[^가-힣])(' + alt + ')', 'g');
      var walker = doc.createTreeWalker(el, 4, null), nodes = [], t;
      var seen = {};
      while ((t = walker.nextNode())) {
        var pe = t.parentNode, mk = pe && pe.closest ? pe.closest('mark') : null;
        /* v7.3.14: 이미 형광펜이 칠해진 글자 안에는 다시 칠하지 않는다 (위·아래가 서로 겹쳐 색이 섞이던 문제)
           단 도형 낱말이 밑줄(hl-u) 친 글자 안에 들어 있으면 도형은 그 안에 따로 칠한다 */
        if (mk && !(shapesOnly && /\bhl-u\b/.test(mk.className || ''))) continue;
        nodes.push(t);
      }
      nodes.forEach(function (tn) {
        var s0 = tn.nodeValue || '', html = '', pos = 0, hit = false;
        s0.replace(re, function (m0, pre, w, off) {
          var a = off + pre.length, end = a + w.length;
          if (/[가-힣]/.test(s0.charAt(end)) && !kwEndOk(s0.slice(end, end + 4))) return m0;
          if (noChoice && kwInChoice(tn, a, end)) return m0;
          var cls = pnCls(map[w]);   /* v7.3.12 '' = 초록 형광펜 · 12/15 'pu'/'nu' = 밑줄 */
          var sp = pnShape(cls, w, true, 'kw', s0.slice(end, end + 16), map[w]);
          if (noShape && (sp === ' hl-o' || sp === ' hl-t')) sp = ' hl-u';
          html += esc(s0.slice(pos, a)) + '<mark class="' + cls + sp + ' kw' + kwSizeCls(w, s0.charAt(end)) + (w.length > 14 ? ' hl-l' : '') + '" data-kw="1">' + esc(w) + '</mark>';
          pos = end; hit = true; n++;
          return m0;
        });
        if (!hit) return;
        html += esc(s0.slice(pos));
        var box = doc.createElement('span'), frag = doc.createDocumentFragment();
        box.innerHTML = html;
        while (box.firstChild) frag.appendChild(box.firstChild);
        tn.parentNode.replaceChild(frag, tn);
      });
    }
    pass(false); pass(true);
    return n;
  }
  /* 문제 화면(문제은행·오답노트) — 답한 뒤 OX 문항 지문에 (q.kw) */
  function stemKwPaint(q) {
    if (!q || q.s === 'gtelp' || !q.kw) return;
    var map = kwMap(q);
    if (!map) return;
    if (q.s === 'cri') {   /* 12/23 (IMG_5767): 범죄학 지문에는 틀린 문장 파란 밑줄(kw 'n'·'nu')을 칠하지 않는다 */
      var fm = {}; for (var fk in map) if (map[fk] !== 'n' && map[fk] !== 'nu') fm[fk] = map[fk];
      if (!Object.keys(fm).length) return;
      map = fm;
    }
    $$('#quiz .q-text, #quiz .q-bt').forEach(function (el) {
      if (!el.querySelector('mark.kw')) kwPaintEl(el, map, true, true);
    });
  }
  /* 자료실 OX 카드 — 위 지문과 아래 해설을 같은 낱말·같은 색으로 (v7.3.14, 수진 님 12/12 "왜 위는 세모고 아래는 그린색형광밑줄이야")
     · 낱말은 두 곳에서만 고른다
       ① 사람이 그 지문에 직접 골라 넣은 it.kw — 위·아래 같은 낱말이면 같은 색·같은 모양으로 칠한다
       ② 아래 해설이 이미 ⭕/△로 판정해 둔 낱말 — 위 지문에도 같은 색으로 (해설의 판정을 그대로 옮기므로 엇갈릴 수 없다)
     · 전에는 쌍둥이 문제은행 문항의 q.kw 를 그대로 가져와 '냉장고·화분·기레기·캐디' 같은 사실명사에 ⭕/△가 붙었다 (251곳) → 없앰 */
  function lrStmtKwPaint(card) {
    if (!card) return;
    var key = card.getAttribute('data-item') || '', rec = LIBITEM[key];
    if (!rec || !rec.it || rec.it.k !== 's' || rec.it.sec) return;
    var body = card.querySelector('.lr-body'), sol = card.querySelector('.lr-solb');
    if (!body) return;
    /* v7.3.100 (12/17 수진 님 IMG_5134·5135·5136·5137·5139): 지문에 칠할 낱말도 사람이 정한 PN_OX 문항 표에서
       가져온다 — 전에는 '해설에 이미 칠해진 낱말'만 위로 복사해서, 해설에 없는 사실 낱말
       ('다소 과장'·'대답'·'기레기'·'불친절'·'직불카드'·'임야를 매수한 일이 없음에도')은 지문에 하나도 안 칠해졌다 */
    var tbl = PN_OX[rec.p.i + '#' + rec.it.n] || null;
    var own = (rec.it.kw && Object.keys(rec.it.kw).length) ? rec.it.kw : null;
    var map = {}, has = false, k;
    if (own) { for (k in own) { map[k] = own[k]; has = true; } }
    if (tbl) { for (k in tbl) { if (!Object.prototype.hasOwnProperty.call(map, k)) { map[k] = tbl[k]; has = true; } } }
    if (has && !body.querySelector('mark.kw')) {
      kwPaintEl(body, map, true, true);
      if (sol && own) kwPaintEl(sol, own);   /* 해설에는 도형 포함 그대로 */
    }
    if (sol && !body.querySelector('mark.kw') && !has) {
      var sm = {};
      $$('mark.hl-o, mark.hl-t, mark.hl-key', sol).forEach(function (m) {
        var w = (m.textContent || '').trim();
        if (!w || w.length < 2 || w.length > 24) return;
        sm[w] = m.classList.contains('hl-o') ? 'p' : (m.classList.contains('hl-t') ? 'n' : '');
      });
      if (Object.keys(sm).length) kwPaintEl(body, sm, true, true);
    }
  }
  function lrStmtKwPaintAll(root) {
    $$('.lr-item.qz', root || document).forEach(function (card) {
      var key = card.getAttribute('data-item') || '';
      if (LR.ans[key] !== undefined || LR.sol || LROPEN[key]) lrStmtKwPaint(card);
    });
  }
  function pnKeyQ(q) {
    var id = String((q && q.i) || ''), m = /^lib-([a-z]+\d+)-(.+)$/.exec(id);
    return m ? m[1] + '#' + m[2] : 'q:' + id;
  }
  /* v7.3.86: 형사법은 1,242문항을 하나하나 대조해 정했다 — 정한 표시(kw·문항 표)는 한 줄 2개 상한·첫 등장 규칙보다 먼저.
     범죄학·경찰학은 아직 대조 전이라 예전 그대로 둔다 */
  function pnPri() { return !!(HL_PN && (HL_PN.s === 'crim' || /^cr\d/.test(String(HL_PN.key || '')))); }
  function pnWith(ctx, fn) {
    var prev = HL_PN;
    HL_PN = ctx;
    try { return fn(); } finally { HL_PN = prev; }
  }
  function pnStrip(s) {
    var out = '', sp = [], pos = 0, re = /\[\[([^\[\]\n]{1,70})\]\]/g, m;
    s = String(s || '');
    while ((m = re.exec(s))) {
      out += s.slice(pos, m.index);
      var a = out.length;
      out += m[1];
      sp.push([a, out.length, m[1]]);
      pos = m.index + m[0].length;
    }
    return { raw: out + s.slice(pos), sp: sp };
  }
  /* 그 말의 긍정·부정이 ‘그 말 자체’에서 왔는지, 문맥(뒤에 붙는 ‘없어·아니다’)에서 왔는지 — 모양(⭕/△)을 정하는 기준이 다르다
     · 'kw'          q.kw 로 사람이 고른 핵심 단어
     · 'table'       PN_OX 표에서 사람이 정한 판정
     · 'prev-repl'   ‘…아니라’ 뒤에 온, 맞는 쪽 낱말
     · 'neg-end'     그 말이 부정 결론으로 끝남 (…않습니다·없다·아니다)
     · 'pos-end'     그 말이 긍정 결론으로 끝남 (…성립해요·해당한다)
     · 'foll-neg'    그 말 ‘뒤’에 ‘가 없어·이 아니다·못한다’가 붙어 부정이 됨
     · 'quote-wrong' 인용된 틀린 주장 뒤 (‘…고 한 부분이 틀렸어요’) — 뒤가 부정이면 '' */
  /* v7.3.97 (수진 님 12/16 IMG_5072 사기죄 기준): 성립요건·이론·원칙 자체는 초록, 유죄/성립 결론을 가르는 반전·결정적 조건은 빨강 */
  var PN_PRINCIPLE_RE = /(?:성립하기\s?위해서는|성립하려면|요건으로\s?하지\s?않|발생할\s?필요(?:는|가)\s?없|발생함을\s?요건으로\s?하지\s?않)/;
  var PN_DECISIVE_RE = /(?:하여도|하더라도|더라도|있어도)[^.]{0,40}(?:성립|영향이\s?없|해당|인정)/;
  function pnReason(raw, a, b, ph) {
    if (HL_PN && HL_PN.s === 'cri') return '';   /* 12/23: 범죄학은 형사법식 자동 결론 밑줄(죄가 된다/안 된다·성립한다)을 치지 않는다 (cri-ox-052) */
    if (PN_QUOTE_WRONG.test(raw.slice(b, b + 20))) return PN_NEG_END.test(ph) ? '' : 'quote-wrong';
    if (PN_PRINCIPLE_RE.test(ph)) return '';   /* 요건·원칙 문장은 결론이 부정형이어도 초록 */
    if (PN_DECISIVE_RE.test(ph)) return 'pos-end';   /* 결정적 조건 + 성립 결론은 빨강 */
    /* 12/15 수진 님 '결말 기준': 끝말이 이중부정(…없다고 볼 수 없다·…않을 수 없다)이면 긍정 결론 → 빨강 */
    if (PN_DBL_NEG.test(ph)) return 'pos-end';
    if (PN_NEG_END.test(ph) && !/(?:으면|면|다면)$/.test(ph) && !/수밖에\s?없/.test(ph)) return 'neg-end';
    if (PN_FOLL_NEG.test(raw.slice(b, b + 16))) return 'foll-neg';
    if (PN_PREV_REPL.test(raw.slice(Math.max(0, a - 8), a))) return 'prev-repl';
    if (PN_POS_END.test(ph)) return 'pos-end';
    return '';
  }
  function pnVal(r) {
    if (r === 'quote-wrong' || r === 'neg-end' || r === 'foll-neg') return 'n';
    if (r === 'prev-repl' || r === 'pos-end') return 'p';
    return '';
  }
  function pnRule(raw, a, b, ph) { return pnVal(pnReason(raw, a, b, ph)); }
  /* v7.3.88 (수진 님 12/15 '같은 낱말이 반대 결론 줄에 겹치면 자리마다 색을 다르게') — 낱말 색은 문항 하나에 하나지만,
     4지선다처럼 한 해설 안에 '성립' 줄과 '불성립' 줄이 같이 있으면 그 자리만 따로 정한다
     · PN_OX 문항 표에 '낱말@문맥' = 값 — 그 낱말이 '문맥' 글자가 들어 있는 줄에 나올 때만 이 값이 kw·표 값을 이긴다
     · 예: crim-24ag-9 '간접정범@발행인이 아닌' = 'n' → ③ 허위공문서 간접정범 성립 줄은 빨강 ⭕, ② 허위신고죄 줄은 파랑 △
     · 사람이 줄을 하나씩 읽고 정한 자리에만 쓴다 (규칙으로 자동 판정하지 않는다) */
  function pnAt(ph, ctx) {
    var tb = HL_PN && HL_PN.key ? PN_OX[HL_PN.key] : null, pre = ph + '@', k;
    if (!tb || !ctx) return null;
    for (k in tb) if (k.length > pre.length && k.lastIndexOf(pre, 0) === 0 && ctx.indexOf(k.slice(pre.length)) >= 0) return tb[k];
    return null;
  }
  function pnLine(raw, a, b) {
    var s = raw.lastIndexOf('\n', Math.max(0, a - 1)) + 1, e = raw.indexOf('\n', b);
    if (a === 0) s = 0;
    return raw.slice(s, e < 0 ? raw.length : e);
  }
  function pnDecideR(raw, a, b, ph) {
    var isKw = !!(HL_KW && Object.prototype.hasOwnProperty.call(HL_KW, ph)), at = pnAt(ph, pnLine(String(raw || ''), a, b));
    if (HL_PN && HL_PN.s === 'cri') {
      /* 12/23 (IMG_5767): 범죄학은 틀린 문장을 표시하는 파란 판정(n·nu·'-')을 칠하지 않는다 — data.kw·PN_OX 는 그대로 두고 렌더에서만 막는다 */
      var cv = at !== null ? at : (isKw ? HL_KW[ph] : null);
      if (cv === null && HL_PN && HL_PN.key) { var ctb = PN_OX[HL_PN.key]; if (ctb && Object.prototype.hasOwnProperty.call(ctb, ph)) cv = ctb[ph]; }
      if (cv === null) return { v: '', r: '' };
      return { v: (cv === 'n' || cv === 'nu' || cv === '-') ? '' : cv, r: isKw ? 'kw' : 'table' };
    }
    if (at !== null) return { v: at, r: isKw ? 'kw' : 'table' };
    if (isKw) return { v: HL_KW[ph], r: 'kw' };
    var tb = HL_PN && HL_PN.key ? PN_OX[HL_PN.key] : null;
    if (tb && Object.prototype.hasOwnProperty.call(tb, ph)) return { v: tb[ph], r: 'table' };
    var rs = pnReason(raw, a, b, ph);
    return { v: pnVal(rs), r: rs };
  }
  function pnFixed(ph, ctx) {
    var at = pnAt(ph, ctx);
    if (at !== null) return at;
    if (HL_KW && Object.prototype.hasOwnProperty.call(HL_KW, ph)) return HL_KW[ph];
    var tb = HL_PN && HL_PN.key ? PN_OX[HL_PN.key] : null;
    return (tb && Object.prototype.hasOwnProperty.call(tb, ph)) ? tb[ph] : null;
  }
  function pnDecide(raw, a, b, ph) { return pnDecideR(raw, a, b, ph).v; }
  function pnMap(s) {
    var r = pnStrip(s), m = {};
    r.sp.forEach(function (x) { (m[x[2]] = m[x[2]] || []).push(pnDecideR(r.raw, x[0], x[1], x[2])); });
    return m;
  }
  function pnTake(pm, ph) {
    return (pm && pm[ph] && pm[ph].length) ? pm[ph].shift() : '';
  }
  /* 12/26 (IMG_6317·6318): 같은 색 짝 — 'p1u/p2u/p3u'는 그 색 밑줄만(배경 없음), 'p1h/p2h/p3h'는 그 색 형광펜(배경 있음)
     짝 1 하늘/파랑 · 짝 2 노랑/앰버 · 짝 3 민트/초록 — 한 문항에 짝은 2개까지 */
  function pnCls(v) { var x = (v && typeof v === 'object') ? v.v : v;
    if (x === 'p1u' || x === 'p1h') return 'hl-pair1';
    if (x === 'p2u' || x === 'p2h') return 'hl-pair2';
    if (x === 'p3u' || x === 'p3h') return 'hl-pair3';
    return (x === 'st') ? 'hl-stage' : ((x === 'p' || x === 'pu') ? 'hl-pos' : ((x === 'n' || x === 'nu') ? 'hl-neg' : 'hl-key')); }
  /* 12/26 (IMG_6326·6327): 같은 색 짝(hl-pair1~3)이 하나라도 있는 문항/보충지문 블록(본문 t · 해설 e 전체)에서는
     다른 자동 강조(보라 학자명·노랑 이론명·민트 핵심 키워드·숫자)를 전부 끈다 — 한 화면 색을 짝 3색 이하로 묶어
     같은 사람·개념이 위는 라임, 아래는 보라처럼 두 색으로 쪼개지는 일을 막는다. 사람이 찍은 짝 표시만 남긴다. */
  var HL_BLK_PAIR = false;
  function hlPairKwOn(v) { return /^p[123][uh]$/.test(String(v || '')); }
  function hlBlockHasPair(kwMap, lines) {
    if (!kwMap) return false;
    var arr = Array.isArray(lines) ? lines : [lines];
    for (var bi = 0; bi < arr.length; bi++) {
      var bt = String(arr[bi] == null ? '' : arr[bi]), bre = /\[\[([^\[\]\n]{1,70})\]\]/g, bm;
      while ((bm = bre.exec(bt))) if (hlPairKwOn(kwMap[bm[1]])) return true;
    }
    return false;
  }
  function hlBlkPair(flag, fn) {
    var prev = HL_BLK_PAIR;
    HL_BLK_PAIR = (typeof flag === 'function') ? !!flag() : !!flag;
    try { return fn(); } finally { HL_BLK_PAIR = prev; }
  }
  function libItemPair(it) {
    if (!it || !it.kw) return false;
    var arr = [];
    if (it.t) arr = arr.concat(it.t);
    if (it.e) arr = arr.concat(it.e);
    if (it.s) arr = arr.concat(it.s);
    if (it.q) arr = arr.concat(it.q);
    if (it.ex) arr.push(String(it.ex));
    return hlBlockHasPair(it.kw, arr);
  }
  function hlBody(t, bid, plain) {
    var raw = String(t || ''), cands = [], nStrip = 0;
    /* 12/23 (IMG_5769): 범죄학 대비 표현 '[[오답]]보다 [[정답]]'·'[[오답]]이 아니라 [[정답]]'은 둘 다 초록이면 구분이 흐려진다 —
       오답 쪽 [[ ]]만 민짜로 두고 정답 핵심만 초록으로 강조한다 */
    if (!plain && HL_PN && HL_PN.s === 'cri') {
      raw = raw.replace(/\[\[([^\[\]\n]{1,40})\]\](\s*(?:이|가|은|는|도)?\s*(?:보다|아니라|아니고|아닌|아니면)\s*)(?=\[\[)/g, function (m0, a, tail) { return a + tail; });
    }
    /* [[핵심구문]] → 긍정 빨강(hl-pos) / 부정 파랑(hl-neg) / 그 밖은 핵심 키워드 민트. 대괄호는 화면에 남기지 않는다
       · 문제 지문(plain)은 참·거짓이 색으로 드러나면 안 되므로 늘 민트 */
    var pm = plain ? null : (HL_PNM || pnMap(raw));
    raw = raw.replace(/\[\[([^\[\]\n]{1,70})\]\]/g, function (m0, inner, off) {
      var d = plain ? '' : pnTake(pm, inner), at = off - 4 * nStrip, cls = plain ? 'hl-key' : pnCls(d);
      nStrip++;
      /* v7.3.86: 하나하나 대조해서 '표시 안 함'으로 정한 말 — v7.3.90: 자리를 막아 둔다 (전에는 안쪽 '성립하지 않는다'에 함정 규칙이 파랑을 다시 칠했다) */
      if (d && d.v === '-') { cands.push([at, at + inner.length, 'hl-no', 9]); return inner; }
      /* 긍정·부정 핵심구는 학자명·학파 낱말보다 먼저 — 색이 곧 뜻이라 중간이 끊기면 안 된다 */
      cands.push([at, at + inner.length, cls, /^hl-pair/.test(cls) ? 7 : (cls === 'hl-key' ? 1 : 6), !plain && !!(HL_KW && HL_KW[inner]), plain ? '' : (d && d.r), plain ? '' : (d && d.v)]);
      return inner;
    });
    /* 12/26 (IMG_6326·6327): 짝(hl-pair) 블록에서는 자동 강조를 하나도 치지 않는다 — 짝 표시만 남긴다 */
    if (!HL_BLK_PAIR) {
    /* 그 문항 PDF에서 굵게 찍힌 말 — 계층 분류에 걸리지 않으면 핵심 키워드로 */
    if (bid) pdfHlRanges(raw, bid).forEach(function (r) { if (!plain && pnFixed(raw.slice(r[0], r[1])) === '-') return; cands.push([r[0], r[1], 'hl-key', 1]); });
    /* 낱말 계층 — 우선순위가 높은 층이 낮은 층을 잘라 낸다 */
    function scan(re, cls, pr, ok, wok) {
      re.lastIndex = 0;
      var m;
      while ((m = re.exec(raw))) {
        if (ok && !ok(m[0], m.index, m.index + m[0].length)) continue;
        if (!(wok || hlWordOk)(raw, m.index, m[0].length)) continue;   /* 낱말 중간에서 걸리는 표시는 치지 않는다 (12/10) */
        if (!plain && pnFixed(m[0]) === '-') continue;      /* v7.3.86: 문항별로 '표시 안 함'(형사법 '올린' ≠ 학자 올린) */
        cands.push([m.index, m.index + m[0].length, cls, pr, null, null, null, 1]);
      }
    }
    scan(HL_MAJOR_PAT, 'hl-major', 2, function (s) { return !HL_MAJOR_BAD[s] && !HL_MAJOR_GENERIC.test(s); });
    /* '비행하다·비행기·비행장'은 범죄학의 비행이 아니다 */
    /* 민트(시험 포인트)는 해설 [[ ]]·PDF 굵은 글씨만 — 낱말 목록(일탈·비행·피해자…) 자동 칠하기는 끔.
       목록에 든 말만 칠해져 정작 중요한 말은 안 칠해지는 '있다 없다'의 원인이었다 (수진 님 12/07 IMG_4278) */
    if (HL_KEY_AUTO) scan(HL_KEY_RE, 'hl-key', 3, function (s, a, b) {
      return !(s === '비행' && /[가-힣]/.test(raw.charAt(b)) && /[기장하한했]/.test(raw.charAt(b)));
    });
    scan(HL_MAJOR_RE, 'hl-major', 4);
    /* '표류하며·표류한다·표류상태'는 꼬리말이 붙어 낱말 끝 검사에서 빠지므로 표류 계열만 따로 받는다 (뮤즈 12/22) */
    scan(/표류/g, 'hl-major', 4, null, function (s, a, len) {
      var b = a + len;
      if (a > 0 && /[가-힣]/.test(raw.charAt(a - 1))) return false;
      if (!/[가-힣]/.test(raw.charAt(b))) return true;
      return /^(?:하|해|했|상태)/.test(raw.slice(b, b + 2));
    });
    scan(HL_SCHOLAR_RE, 'hl-scholar', 5);
    /* 학자 '나이(Nye)' — '나이'는 연령 뜻으로도 쓰여 단독으로는 목록에 넣지 않는다 (뮤즈·수진 님 12/22).
       '나이(Nye)' 꼬리표는 HL_SCHOLAR 목록이 칠하고, 맨 '나이'는 한 문장 안에 '통제'가 있을 때만 학자명으로 친다 */
    scan(/나이/g, 'hl-scholar', 5, function (s, a, b) {
      if (a > 0 && raw.charAt(a - 1) === '[' && raw.charAt(b) === ']') return true;   /* [나이] 꼬리표 */
      var rest = raw.slice(b, b + 140);
      var cut = rest.search(/[.?!\n]/);
      if (cut >= 0) rest = rest.slice(0, cut);
      if (/^\s*\(\s*(?:19|20)\d{2}\s*\)/.test(rest)) return true;                      /* 나이(1958) */
      if (/^\s*에\s*따라/.test(rest)) return false;                                     /* '나이에 따라' = 연령 */
      return /통제/.test(rest);
    });
    }
    /* 12/23 (IMG_5822): '아노미이론'의 '아노미'처럼 더 긴 낱말 안에 통째로 들어 있는 짧은 낱말 후보는 버린다 —
       짧은 쪽이 먼저 자리를 차지해 '아노미'(보라) + '이론'(노랑)처럼 한 이론명이 두 조각·두 색으로 쪼개지던 원인.
       [[핵심구]]·PDF 굵은 글씨 후보(c[7] 없음)는 이 비교에서 건드리지 않는다 */
    (function () {
      var terms = cands.filter(function (c) { return c[7] === 1; });
      cands = cands.filter(function (c) {
        if (c[7] !== 1) return true;
        for (var k = 0; k < terms.length; k++) {
          var d = terms[k];
          if (d !== c && d[0] <= c[0] && d[1] >= c[1] && (d[1] - d[0]) > (c[1] - c[0])) return false;
        }
        return true;
      });
    })();
    cands.sort(function (a, b) { return b[3] - a[3] || a[0] - b[0] || (b[1] - b[0]) - (a[1] - a[0]); });
    var taken = [];
    function freeSegs(a, b) {
      var segs = [[a, b]];
      taken.forEach(function (r) {
        var out = [];
        segs.forEach(function (s) {
          if (r[1] <= s[0] || r[0] >= s[1]) { out.push(s); return; }
          if (r[0] > s[0]) out.push([s[0], r[0]]);
          if (r[1] < s[1]) out.push([r[1], s[1]]);
        });
        segs = out;
      });
      return segs;
    }
    cands.forEach(function (c) {
      /* 한 글자만 남는 자투리('목적형주의' + '자')는 칠하지 않는다 */
      /* v7.3.93: 판정 값(c[6] = p·n·pu·nu·'-')도 같이 넘긴다 — 전에는 여기서 빠져 pnShape 이 v 를 못 받아 'pu'(죄명 밑줄)가 도형으로 그려졌다 */
      freeSegs(c[0], c[1]).forEach(function (s) {
        /* 핵심구에서 학자명만 빠지고 조사('과')만 남은 자투리는 칠하지 않는다 (수진 님 12/22 cri-ox-002) */
        if (!c[4] && /^[과와및의은는이가을를에도로\s·]+$/.test(raw.slice(s[0], s[1]))) return;
        if (s[1] - s[0] >= 2 || c[4] || (c[7] === 1 && s[0] === c[0] && s[1] === c[1])) taken.push([s[0], s[1], c[2], c[4], c[5], c[6]]);   /* 12/26: '쇼'·'웹' 같은 1글자 학자 성이 통째로 걸린 자리는 칠한다 (자투리 한 글자만 빼는 기존 규칙 유지) */
      });
    });
    taken.sort(function (a, b) { return a[0] - b[0]; });
    var out = '', pos = 0;
    taken.forEach(function (r) {
      if (r[0] < pos) return;
      out += esc(raw.slice(pos, r[0]));
      var w = raw.slice(r[0], r[1]);
      if (r[2] === 'hl-no') { out += '<span class="hl-no">' + esc(w) + '</span>'; pos = r[1]; return; }
      var dcd = (r[4] === 'table' || r[4] === 'kw') && pnPri();
      out += (hlSeen(w) && !r[3] && !dcd) ? esc(w) : '<mark class="' + r[2] + pnShape(r[2], w, r[3], r[4], raw.slice(r[1], r[1] + 16), r[5]) + (r[3] ? ' kw' : '') + (dcd ? ' pnt' : '') + (w.length > 14 && !/^hl-pair/.test(r[2]) ? ' hl-l' : '') + '" title="' + HL_TIER_NAME[r[2]] + '">' + esc(w) + '</mark>';
      pos = r[1];
    });
    out += esc(raw.slice(pos));
    /* 문제 지문은 형광펜만 — 파란 '죄 안 됨'은 해설에서만 (지문의 참·거짓과 섞인다) */
    if (plain) return out;
    /* 함정(죄 안 됨·무죄)·숫자·조문은 형광펜 안쪽은 건드리지 않고 칠한다
       · 12/10: 숫자 패턴이 '제1명'의 '1명'처럼 한글 낱말 중간에서 걸리지 않게 앞 글자를 본다 */
    TRAP_PATTERNS.forEach(function (p) {
      if (HL_BLK_PAIR) return;   /* 12/26: 짝 블록에서는 숫자·조문 자동 강조도 끈다 */
      if (p[1] === 'guilt' && HL_PN && HL_PN.s === 'cri') return;   /* 12/23: 범죄학에는 '죄가 되지 않는·무죄' 파란 결론 밑줄을 긋지 않는다 (cri-ox-052) */
      out = out.split(/(<mark\b[^>]*>[\s\S]*?<\/mark>|<span class="hl-no">[\s\S]*?<\/span>)/g).map(function (seg, idx) {
        if (idx % 2 === 1) return seg;
        var re = new RegExp('(^|[^가-힣])(' + p[0].source + ')', 'g');
        return seg.replace(re, function (m0, pre, m2) {
          return (hlSeen(m2) || (pnPri() && pnFixed(m2) === '-')) ? m0 : pre + '<mark class="hl-' + p[1] + '">' + m2 + '</mark>';
        });
      }).join('');
    });
    return out;
  }
  /* ---------- 🖍️ 형광펜 개수 상한 (수진 님 12/11 — "형광펜 개수 상한하면 안 돼? 뇌과학적으로?" · "3개보다 2개가 나아?") ----------
     · 고립 효과/폰 레스토프 효과: 여럿이 튀면 아무것도 안 튄다. 한 해설 덩어리(줄)의 강조는 **최대 2개**
     · 아무거나 앞의 2개가 아니라 '결론을 뒤집는 단서'부터 남긴다
       핵심 단어 ⭕/△(q.kw) → 짧은 긍정·부정 결론어 → 판례 결론·긴 핵심구 → 죄 안 됨/무죄
       → 핵심구(민트) → 이론·학파 → 학자명 → 숫자·조문 순으로 지운다
     · 지운 표시는 글자를 그대로 남긴다 (강조만 뺀다) — 해설 내용은 한 글자도 줄이지 않는다 */
  var HL_MAX = 2;
  /* 결론을 뒤집는 말(부정·무죄)이 든 표시는 같은 층에서 먼저 남긴다 */
  var HL_CONCL = /(?:않|없|아니|안\s|못\s|불가|무죄|조각|틀렸|아님|아닙|성립|인정|해당)/;
  function hlMarkScore(cls, inner) {
    var c = ' ' + String(cls || '').replace(/\s+/g, ' ') + ' ';
    var base;
    if (c.indexOf(' kw ') >= 0) base = 100;                     /* q.kw 핵심 단어 — 판례 결론을 가르는 말 */
    else if (c.indexOf(' pnt ') >= 0) base = 98;                /* v7.3.86: 문항별로 하나하나 대조해 정한 표시 — 규칙이 자동으로 친 표시보다 먼저 남긴다 */
    else if (c.indexOf(' hl-o ') >= 0 || c.indexOf(' hl-t ') >= 0) base = 96;   /* 짧은 긍정·부정 결론어 (⭕/△) */
    else if ((c.indexOf(' hl-pos ') >= 0 || c.indexOf(' hl-neg ') >= 0) && c.indexOf(' hl-u ') >= 0) base = 90;   /* 판례 결론 밑줄·긴 핵심구 */
    else if (c.indexOf(' hl-guilt ') >= 0) base = 85;           /* 죄 안 됨·무죄 — 결론을 뒤집는 말 */
    else if (c.indexOf(' hl-key ') >= 0) base = 60;
    else if (c.indexOf(' hl-pdf ') >= 0) base = 50;
    else if (c.indexOf(' hl-major ') >= 0) base = 40;
    else if (c.indexOf(' hl-scholar ') >= 0) base = 35;
    else if (c.indexOf(' hl-num ') >= 0) base = 20;
    else base = 55;
    /* 같은 층 안에서는 '…않는다 / …아니다'처럼 결론을 뒤집는 말이 적힌 표시를 먼저 */
    if (HL_CONCL.test(String(inner || '').replace(/<[^>]*>/g, ''))) base += 7;
    return base;
  }
  /* 12/25 (IMG_6212): 공동학자 묶기 — '윌슨(Wilson)과 켈링(Kelling)'처럼 이름 사이에 영문·연도 괄호가 끼어도
     괄호를 뺀 나머지가 연결어(와·과···및)와 공백뿐이면 같은 짝으로 한 덩어리 묶는다 */
  function hlCoGap(gap) {
    var g = String(gap || '').replace(/\([^()]{1,40}\)/g, '');
    return g.length > 0 && /^[\s·와과및]+$/.test(g);
  }
  function hlCapHtml(html, noCap, noPair) {
    if (!html) return html;
    var s = String(html);
    if (HL_BLK_PAIR) {   /* 12/26 (IMG_6326·6327): 짝 블록은 사람이 찍은 짝 표시(hl-pair1~3)만 남기고 나머지 강조는 모두 벗긴다 (noCap 여부와 무관) */
      var pOut = '', pPos = 0, pRe = /<mark class="([^"]*)"[^>]*>([\s\S]*?)<\/mark>|<span class="hl-no">([\s\S]*?)<\/span>/g, pM;
      while ((pM = pRe.exec(s))) {
        pOut += s.slice(pPos, pM.index) + (pM[1] !== undefined && /\bhl-pair[123]\b/.test(pM[1]) ? pM[0] : (pM[3] !== undefined ? pM[3] : pM[2]));
        pPos = pM.index + pM[0].length;
      }
      return pOut + s.slice(pPos);
    }
    if (noCap) return html;
    if (s.indexOf('<mark') < 0) return html;
    var re = /<mark class="([^"]*)"[^>]*>([\s\S]*?)<\/mark>/g, list = [], m;
    while ((m = re.exec(s))) list.push({ i: m.index, len: m[0].length, inner: m[2], full: m[0], sc: hlMarkScore(m[1], m[2]) });
    /* 12/26 (IMG_6317·6318): 같은 색 짝 표시 — 문항별로 사람이 직접 정한 짝(kw 'p1u'·'p1h'·'p2u'·'p2h'…)이 있는 줄은
       전역 상한 HL_MAX(=2)와 상관없이 짝 표시만 그대로 남긴다 (짝 2개 = 밑줄+형광펜 4토막이 다 보이게).
       그 줄의 다른 자동 형광펜(학자·이론명 등)은 치지 않는다 — 조사·주변 말은 무색 그대로. HL_MAX 규칙 자체는 그대로 */
    if (list.some(function (x) { return /\bhl-pair[123]\b/.test(x.full); })) {
      var pOut = '', pPos = 0;
      list.forEach(function (x) {
        if (!/\bhl-pair[123]\b/.test(x.full) || x.i < pPos) return;
        pOut += s.slice(pPos, x.i) + x.full; pPos = x.i + x.len;
      });
      return pOut + s.slice(pPos);
    }
    var keep = {};
    if (list.length <= HL_MAX) {
      /* 12/23: 형광펜 상한(2개) 이하인 줄도 '학자↔이론 1짝 → 둘 다 보라' 규칙이 걸리도록 상한 계산만 건너뛴다 */
      list.forEach(function (x) { keep[x.i] = 1; });
    } else {
      /* v7.3.86 (형사법): 한 줄에 같은 말 표시가 둘 이상이면 마지막 하나만 점수를 지킨다 — 같은 ⭕ 두 개가 다른 핵심구 자리를 빼앗지 않게 */
      if (pnPri()) {
        var lastAt = {};
        list.forEach(function (x, k) { lastAt[x.inner.replace(/<[^>]*>/g, '')] = k; });
        list.forEach(function (x, k) { if (lastAt[x.inner.replace(/<[^>]*>/g, '')] !== k) x.sc -= 60; });
      }
      /* 짝 학자명(허칭스·메드닉처럼 ·/와/과로 붙은 학자명)은 한 덩어리로 센다 —
         상한 2개에 걸려 뒤 이름만 남으면 한 사람만 중요한 것처럼 보인다 (수진 님 12/22) */
      var units = [];
      list.forEach(function (x) {
        var prev = units.length ? units[units.length - 1] : null;
        var last = prev ? prev.items[prev.items.length - 1] : null;
        var gap = last ? s.slice(last.i + last.len, x.i).replace(/<[^>]*>/g, '') : '';
        if (prev && /hl-(?:scholar|pair\d)/.test(x.full) && /hl-(?:scholar|pair\d)/.test(last.full) && hlCoGap(gap)) {
          prev.items.push(x); prev.sc = Math.max(prev.sc, x.sc); prev.i = x.i;
        } else units.push({ items: [x], sc: x.sc, i: x.i });
      });
      /* 학자·이론명은 외울 짝이라 상한과 별도로 남긴다 (최대 4덩어리) — 결론 구절이 자리를 차지해
         윌슨·켈링=깨진 유리창 같은 짝이 지워지면 안 된다 (수진 님 12/22) */
      var smUnits = units.filter(function (u) { return u.items.some(function (x) { return /hl-(?:scholar|major|pair\d)/.test(x.full); }); });
      /* v7.3.102 (2026-12-25 · L-03): 상한 2덩어리 복원 — 학자↔이론 짝 1쌍만 한 덩어리로 우선 남긴다.
         전에는 학자 4덩어리 + 점수 2덩어리(최대 12개)까지 남아 경찰학 54·범죄학 692블록이 과밀했다 */
      var anchor = [], anchorUnits = 0;
      for (var ai = 0; ai < smUnits.length; ai++) {
        if (!smUnits[ai].items.some(function (x) { return /hl-scholar/.test(x.full); })) continue;
        anchor = [smUnits[ai]];
        anchorUnits = 1;
        var nxt = smUnits[ai + 1];
        if (nxt && nxt.items.some(function (x) { return /hl-major/.test(x.full); })) {
          var lx = smUnits[ai].items[smUnits[ai].items.length - 1], nx0 = nxt.items[0];
          var gg = s.slice(lx.i + lx.len, nx0.i).replace(/<[^>]*>/g, '');
          /* 12/25 (재검토 1/2 §3-C): 학자↔이론 1쌍은 한 덩어리로 센다 — 전에는 학자·이론을 각각 한 덩어리로
             계산해 남는 자리가 0이 되어, 머튼·아노미 뒤의 '긴장이론' 같은 핵심 이론이 잘렸다(52블록) */
          if (gg.length <= 30 && !/[.?!]/.test(gg)) anchor.push(nxt);   /* 학자↔이론 짝 1쌍 = 한 덩어리(anchorUnits 는 그대로 1) */
        }
        break;
      }
      if (!anchor.length && smUnits.length) { anchor = [smUnits[0]]; anchorUnits = 1; }
      anchor.forEach(function (u) { u.items.forEach(function (x) { keep[x.i] = 1; }); });
      /* 점수가 같으면 뒤에 온 표시 — 한국어 문장의 결론은 뒤에 온다 */
      units.filter(function (u) { return anchor.indexOf(u) < 0; })
        .sort(function (a, b) { return b.sc - a.sc || b.i - a.i; }).slice(0, Math.max(0, HL_MAX - anchorUnits))
        .forEach(function (u) { u.items.forEach(function (x) { keep[x.i] = 1; }); });
    }
    /* 짝 색 형광펜 (수진 님 제안·피클 승인 12/22): 학자·이론 짝이 2~3개 비교 해설이면
       짝마다 같은 색 하나로 묶는다. 짝 1개·4개 이상·학자 없는 단독 이론명은 기존 색 유지,
       결론 문장은 칠하지 않고 형광펜+밑줄 이중 표시를 쓰지 않는다. */
    if (!noPair) (function () {
      var seq = list.filter(function (x) { return keep[x.i] && /hl-scholar|hl-major/.test(x.full); });
      var pairs = [], cur = null;
      seq.forEach(function (x) {
        var isScholar = /hl-scholar/.test(x.full);
        if (isScholar) {
          if (!cur) { cur = { items: [x], done: false }; pairs.push(cur); }
          else if (cur.done) { cur = { items: [x], done: false }; pairs.push(cur); }
          else cur.items.push(x);
        } else if (cur && !cur.done) {
          var last = cur.items[cur.items.length - 1];
          var gap = s.slice(last.i + last.len, x.i).replace(/<[^>]*>/g, '');
          if (gap.length <= 30 && !/[.?!]/.test(gap)) { cur.items.push(x); cur.done = true; }
          cur = null;
        }
      });
      var done = pairs.filter(function (p) { return p.done; });
      /* 12/23 1단계(안 2, 뮤즈 최종 확정): 학자↔이론 짝이 1짝이면 학자·이론 둘 다 보라(hl-scholar)로 묶는다
         (함정 조건만 초록, 총 2색). 노랑(hl-major)은 학자 없는 단독 이론 전용. 2~3짝은 기존 짝 색, 4짝 이상은 기존 역할 색 유지. */
      if (done.length === 1) {
        done[0].items.forEach(function (x) { x.full = x.full.replace(/hl-major/, 'hl-scholar'); });
        return;
      }
      if (!done.length) {
        /* 사이 말이 길거나 이론→학자 순서라 짝 문턱(30자·학자 먼저)에 걸린 1짝도 보라로 묶는다 (cri-park-228 머튼·아노미) */
        var sU = [], mU = [], lk = '', le = -1;
        seq.forEach(function (x) {
          var kd = /hl-scholar/.test(x.full) ? 's' : 'm';
          var gp = le < 0 ? '' : s.slice(le, x.i).replace(/<[^>]*>/g, '');
          var ua = kd === 's' ? sU : mU;
          if (lk === kd && hlCoGap(gp) && ua.length) ua[ua.length - 1].push(x);
          else ua.push([x]);
          lk = kd; le = x.i + x.len;
        });
        if (sU.length === 1 && mU.length === 1) mU[0].forEach(function (x) { x.full = x.full.replace(/hl-major/, 'hl-scholar'); });
        return;
      }
      if (done.length > 3) return;
      done.forEach(function (p, k) {
        p.items.forEach(function (x) {
          x.full = x.full.replace(/hl-scholar|hl-major/, 'hl-pair' + (k + 1));
        });
      });
    })();
    var out = '', pos = 0;
    list.forEach(function (x) {
      out += s.slice(pos, x.i) + (keep[x.i] ? x.full : x.inner);
      pos = x.i + x.len;
    });
    return out + s.slice(pos);
  }

  /* ---------- 2026-12-23 (IMG_5838): 한 해설 안에서 같은 낱말은 한 가지 색 ----------
     짝 색(hl-pairN)·보라 승격·형광펜 상한이 부른(hlText 호출별) 한정으로 같은 이론명이
     첫 등장 보라 → 재등장 노랑처럼 색이 바뀌던 문제를 막는다. 최종 해설 HTML에서 같은 낱말(표시 안쪽 글자, 공백 정리)을
     한 색으로 통일한다. 우선순위: 긍정·부정 결론(빨강·파랑·자주) → 짝 색 → 핵심 키워드(민트) → 학자명(보라) → 이론(노랑) → 숫자(주황).
     같은 순위면 더 많이 나온 색, 그래도 같으면 먼저 나온 색. */
  var HL_COLOR_PRI = { 'hl-pos': 1, 'hl-neg': 1, 'hl-stage': 1,
    'hl-pair1': 2, 'hl-pair2': 2, 'hl-pair3': 2,
    'hl-key': 3, 'hl-scholar': 4, 'hl-major': 5, 'hl-num': 6 };
  var HL_COLOR_TOKENS = /^(hl-pair[123]|hl-pos|hl-neg|hl-guilt|hl-stage|hl-scholar|hl-major|hl-key|hl-pdf|hl-num)$/;
  function hlColorKey(cls) {
    var c = ' ' + String(cls || '') + ' ';
    if (/\bhl-pair1\b/.test(c)) return 'hl-pair1';
    if (/\bhl-pair2\b/.test(c)) return 'hl-pair2';
    if (/\bhl-pair3\b/.test(c)) return 'hl-pair3';
    if (/\bhl-pos\b/.test(c)) return 'hl-pos';
    if (/\bhl-neg\b|\bhl-guilt\b/.test(c)) return 'hl-neg';
    if (/\bhl-stage\b/.test(c)) return 'hl-stage';
    if (/\bhl-scholar\b/.test(c)) return 'hl-scholar';
    if (/\bhl-major\b/.test(c)) return 'hl-major';
    if (/\bhl-key\b|\bhl-pdf\b/.test(c)) return 'hl-key';
    if (/\bhl-num\b/.test(c)) return 'hl-num';
    return '';
  }
  function hlRecolorMark(cls, rest, target) {
    var toks = String(cls || '').split(/\s+/).filter(function (x) { return x && !HL_COLOR_TOKENS.test(x); });
    toks.unshift(target);
    var out = '<mark class="' + toks.join(' ') + '"' + (rest || '') + '>';
    var ti = HL_TIER_NAME[target];
    if (ti && !(target === 'hl-scholar' && /title="이론·학파"/.test(rest || ''))) out = out.replace(/title="[^"]*"/, 'title="' + ti + '"');
    return out;
  }
  /* ---------- 🎯 대조 문맥의 '비교 대상' 학자는 무색으로 (수진 님 12/24 IMG_5844 확정 — "주인공만 강조색 · 비교 대상은 무색으로 빼기") ----------
     '클로워드와 올린은 코헨과는 달리 …' 에서 주인공(클로워드·올린)은 보라 그대로 두고, 비교 대상(코헨)만 형광펜을 벗겨 평문으로 남긴다.
     · 적용 문맥은 확실한 둘만 — ① 학자(들) + 와/과(는)·의 ○○와(과) + 달리/다르게   ② 학자 + 이/가 + 아니라
     · '~지만'·'~와 비교하여'처럼 대등하게 견주는 설명은 건드리지 않는다.
     · '쇼와 맥케이와 달리'·'코헨·밀러와는 달리'처럼 와/과/·로 묶인 앞 비교 대상도 같이 벗기되, 그보다 앞의 주어(클로워드와 올린은)는 건드리지 않는다.
     · 지운 표시는 글자를 그대로 남긴다 (해설 내용은 한 글자도 줄이지 않는다) */
  var HL_SCHOLAR_NORM = null;
  function hlScholarNorm() {
    if (HL_SCHOLAR_NORM) return HL_SCHOLAR_NORM;
    HL_SCHOLAR_NORM = {};
    (HL_SCHOLAR || []).forEach(function (x) {
      var k = String(x).replace(/\s+/g, '').replace(/\([^)]*\)/g, '');
      if (k) HL_SCHOLAR_NORM[k] = 1;
    });
    return HL_SCHOLAR_NORM;
  }
  function hlContrastDemote(html) {
    var s = String(html == null ? '' : html);
    if (!s || s.indexOf('<mark') < 0) return s;
    var set = hlScholarNorm(), re = /<mark class="([^"]*)"([^>]*)>([\s\S]*?)<\/mark>/g, m;
    var PART = /(?:와는|과는|에서는|에는|에도|에게|한테|이랑|랑|으로|은|는|이|가|을|를|의|도|와|과|만|조차|마저|부터|까지|처럼|보다|에|께|이다|이에요|예요)$/;
    function stripT(x) { return String(x || '').replace(/<[^>]*>/g, ''); }
    function keyOf(t) { return String(t || '').replace(/\s+/g, '').replace(PART, '').replace(PART, ''); }
    var marks = [], plain = '', last = 0;
    while ((m = re.exec(s))) {
      plain += stripT(s.slice(last, m.index)).replace(/\s+/g, ' ');   /* 태그는 빈칸 하나로 */
      var inner = stripT(m[3]), ps = plain.length;
      plain += inner;
      marks.push({ i: m.index, len: m[0].length, inner: m[3], txt: inner, ps: ps, pe: plain.length });
      last = m.index + m[0].length;
    }
    if (!marks.length) return s;
    plain += stripT(s.slice(last)).replace(/\s+/g, ' ');
    function isSch(mk) {
      var t = mk.txt.replace(/\s+/g, '').trim();
      return !!(t && (set[t] || set[keyOf(mk.txt)]));
    }
    var D_CONTRAST = /^(?:와|과|이랑|랑|의)?\s?(?:는|은)?\s?(?:달리|다르게)(?![가-힣])/;
    var D_OF = /^의\s?(?:견해|주장|입장|관점|설명|이론|학설|생각|분류|연구|실험|모형|모델|개념|정의|기준)?\s?(?:와|과)?\s?(?:는|은)?\s?(?:달리|다르게)(?![가-힣])/;
    var D_ANIRA = /^(?:이|가)?\s?아니라(?![가-힣])/;
    var demote = {}, logs = [];
    function hitAfter(mk) {
      var after = plain.slice(mk.pe, mk.pe + 60).replace(/^\s+/, '');
      var tail = mk.txt.replace(/\s+$/, '');
      var hasPart = /(?:와는|과는|와|과|이랑|랑)$/.test(tail);
      if (D_CONTRAST.test(after)) return '달리';
      if (hasPart && /^(?:는|은)?\s?(?:달리|다르게)(?![가-힣])/.test(after)) return '달리';
      if (D_OF.test(after)) return '달리';
      if (D_ANIRA.test(after)) return '아니라';
      return '';
    }
    function linkPrev(prev, mk) {
      if (!isSch(prev)) return false;
      var gap = plain.slice(prev.pe, mk.ps);
      if (/^\s*$/.test(gap)) return /(?:와는|과는|와|과|이랑|랑|·|및)$/.test(prev.txt.replace(/\s+$/, ''));
      return /^\s*(?:와|과|·|및|하고|이랑|랑)\s*$/.test(gap);
    }
    marks.forEach(function (mk, k) {
      if (!isSch(mk)) return;
      var why = hitAfter(mk);
      if (!why) return;
      demote[k] = 1;
      if (window.HL_CONTRAST_CHECK) logs.push([plain.slice(Math.max(0, mk.ps - 24), Math.min(plain.length, mk.pe + 26)).replace(/\s+/g, ' '), why, mk.txt]);
      for (var p = k - 1; p >= 0; p--) {
        if (!linkPrev(marks[p], marks[p + 1])) break;
        demote[p] = 1;
        if (window.HL_CONTRAST_CHECK) logs.push([plain.slice(Math.max(0, marks[p].ps - 24), Math.min(plain.length, marks[p].pe + 26)).replace(/\s+/g, ' '), why + '-묶음', marks[p].txt]);
      }
    });
    if (window.HL_CONTRAST_CHECK && logs.length) logs.forEach(function (x) { try { console.log('[hlContrastDemote] ' + JSON.stringify(x)); } catch (e) {} });
    if (!Object.keys(demote).length) return s;
    var out = '', pos = 0;
    marks.forEach(function (mk, k) {
      if (!demote[k] || mk.i < pos) return;
      out += s.slice(pos, mk.i) + mk.inner;
      pos = mk.i + mk.len;
    });
    return out + s.slice(pos);
  }
  var HL_MAJOR_NORM = null;
  function hlMajorNorm() {
    if (HL_MAJOR_NORM) return HL_MAJOR_NORM;
    HL_MAJOR_NORM = {};
    (HL_MAJOR || []).forEach(function (x) { var k = String(x).replace(/\s+/g, ''); if (k) HL_MAJOR_NORM[k] = 1; });
    return HL_MAJOR_NORM;
  }
  function hlUnifyColors(html) {
    var s = String(html == null ? '' : html);
    if (!s || s.indexOf('<mark') < 0) return s;
    var re = /<mark class="([^"]*)"([^>]*)>([\s\S]*?)<\/mark>/g, m, list = [], groups = {};
    while ((m = re.exec(s))) {
      var txt = String(m[3]).replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
      var col = hlColorKey(m[1]);
      if (!txt || !col) continue;
      var it = { i: m.index, len: m[0].length, cls: m[1], rest: m[2], inner: m[3], col: col };
      list.push(it);
      var g = groups[txt] || (groups[txt] = { colors: {}, first: list.length });
      g.colors[col] = g.colors[col] || { n: 0, first: list.length, items: [] };
      g.colors[col].n++; g.items = g.items || [];
      g.colors[col].items.push(it);
      g.items.push(it);
    }
    var change = {};
    Object.keys(groups).forEach(function (k) {
      var g = groups[k], keys = Object.keys(g.colors);
      if (keys.length < 2) return;
      keys.sort(function (a, b) {
        var pa = HL_COLOR_PRI[a] || 9, pb = HL_COLOR_PRI[b] || 9;
        if (pa !== pb) return pa - pb;
        if (g.colors[a].n !== g.colors[b].n) return g.colors[b].n - g.colors[a].n;
        return g.colors[a].first - g.colors[b].first;
      });
      var win = keys[0];
      g.items.forEach(function (x) { if (x.col !== win) change[x.i] = win; });
    });
    /* 12/25 (IMG_6212): 한 해설(본문+쉬운 예) 안에서 이론명 색을 하나로 — 학자↔이론 1짝으로 이론명이 보라(hl-scholar)가 됐으면
       같은 해설의 노랑(hl-major) 이론명도 보라로 맞춘다 ('사회해체이론' 보라 vs '환경범죄학' 노랑 방지).
       짝 색(hl-pairN)·형광펜 상한(HL_MAX)·판정 색(빨강·파랑·민트)은 건드리지 않는다 */
    (function () {
      var mn = hlMajorNorm(), hasPurpleTheory = false, majors = [];
      list.forEach(function (x) {
        var col = change[x.i] || x.col;
        var tx = String(x.inner).replace(/<[^>]*>/g, '').replace(/\s+/g, '');
        var isTheory = /title="이론·학파"/.test(x.rest || '') || !!mn[tx] || /(?:이론|학파|범죄학|원인론)$/.test(tx);
        if (col === 'hl-scholar' && isTheory) hasPurpleTheory = true;
        if (col === 'hl-major' && isTheory) majors.push(x);
      });
      if (hasPurpleTheory) majors.forEach(function (x) { change[x.i] = 'hl-scholar'; });
    })();
    if (!Object.keys(change).length) return s;
    var out = '', pos = 0;
    list.forEach(function (x) {
      if (x.i < pos) return;
      out += s.slice(pos, x.i);
      out += change[x.i] ? hlRecolorMark(x.cls, x.rest, change[x.i]) + x.inner + '</mark>' : s.slice(x.i, x.i + x.len);
      pos = x.i + x.len;
    });
    return out + s.slice(pos);
  }
  /* ---------- ⭕/△ 해설마다 낱말당 한 번 (v7.3.87 · 수진 님 12/15 "처음 한 번보다 제일 핵심 되는 구절에 있는 단어로" → '진행해') ----------
     수진 님 기준: 파랑 = 핵심 단어 세모·나머지 밑줄 / 빨강 = 핵심 단어 동그라미·나머지 밑줄.
     같은 낱말이 한 해설에 여러 번 나오면 도형은 한 자리에만 두고, 나머지는 같은 색 밑줄로 바꾼다.
     도형을 둘 자리 순서 ① 바르게 고친 문장·시험에 나오는 문장 상자 ② 같은 문장에 빨강·파랑 결론 밑줄이 있는 곳 ③ 처음 나온 곳
     (도형이 여러 개면 어느 것도 튀지 않는다 — 고립 효과. 색은 그대로 두어 뜻은 매번 보인다) */
  function hlShapeOnce(html) {
    var s = String(html == null ? '' : html);
    if (!/class="[^"]*\bhl-[ot]\b/.test(s)) return s;
    var re = /<mark class="([^"]*)"([^>]*)>([\s\S]*?)<\/mark>/g, m, all = [];
    while ((m = re.exec(s))) all.push({ i: m.index, len: m[0].length, cls: m[1], rest: m[2], inner: m[3] });
    /* ① 결론 상자 범위 */
    var boxes = [], bre = /class="(fb-fix-t|fb-key)"/g, bm;
    while ((bm = bre.exec(s))) {
      var close = bm[1] === 'fb-key' ? '</p>' : '</div>', z = s.indexOf(close, bm.index);
      boxes.push([bm.index, z < 0 ? s.length : z]);
    }
    function inBox(x) { return boxes.some(function (b) { return x.i > b[0] && x.i < b[1]; }); }
    /* ② 문장 범위 — 줄바꿈·블록 태그·문장 끝(. ? !)에서 끊는다 */
    var cuts = [0], cre = /<br\s*\/?>|<\/?(?:div|p|li)\b[^>]*>|\n|[.?!](?=\s|<|$)/g, cm;
    while ((cm = cre.exec(s))) cuts.push(cm.index);
    cuts.push(s.length);
    function sentOf(i) { var a = 0, k; for (k = 0; k < cuts.length && cuts[k] <= i; k++) a = k; return a; }
    all.forEach(function (x) { x.sent = sentOf(x.i); x.shape = /\bhl-[ot]\b/.test(x.cls); x.concl = /\bhl-(?:pos|neg)\b/.test(x.cls) && /\bhl-u\b/.test(x.cls); });
    var groups = {};
    all.forEach(function (x, k) {
      if (!x.shape) return;
      var key = (/\bhl-pos\b/.test(x.cls) ? 'p' : 'n') + '\u0001' + x.inner.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
      (groups[key] = groups[key] || []).push(k);
    });
    var demote = {};
    Object.keys(groups).forEach(function (key) {
      var g = groups[key];
      if (g.length < 2) return;
      var pick = g.filter(function (k) { return inBox(all[k]); })[0];
      if (pick == null) pick = g.filter(function (k) {
        return all.some(function (y, j) { return j !== k && y.concl && y.sent === all[k].sent; });
      })[0];
      if (pick == null) pick = g[0];
      g.forEach(function (k) { if (k !== pick) demote[k] = 1; });
    });
    if (!Object.keys(demote).length) return s;
    var out = '', pos = 0;
    all.forEach(function (x, k) {
      out += s.slice(pos, x.i);
      out += demote[k] ? '<mark class="' + x.cls.replace(/\bhl-[ot]\b/, 'hl-u') + '"' + x.rest + '>' + x.inner + '</mark>' : s.slice(x.i, x.i + x.len);
      pos = x.i + x.len;
    });
    return out + s.slice(pos);
  }
  /* 한 줄의 긍정·부정 판정을 줄 전체 문맥으로 먼저 정해 둔다 — 판례 결론(⭕/▲)으로 문장이 쪼개져도 판정이 같게 */
  function hlText(s, bid, noCap) {
    if (HL_KW) s = kwWrap(s);
    var raw = String(s || '');
    if (!raw || HL_PNM) return hlText0(s, bid, noCap);
    HL_PNM = pnMap(raw);
    try { return hlText0(s, bid, noCap); } finally { HL_PNM = null; }
  }
  function hlText0(s, bid, noCap) {
    var raw = String(s || '');
    if (!raw) return '';
    if ((HL_PN && HL_PN.s === 'cri') || !CASE_SIG.test(raw)) return hlCapHtml(hlBody(raw, bid), noCap);   /* 12/23: 범죄학은 판례 결론 밑줄 규칙을 쓰지 않는다 */
    return hlCapHtml(splitSents(raw).map(function (one) {
      var hit = caseHit(one);
      if (!hit) return hlBody(one, bid);
      /* 결론 말('성립하지 않아요' 등)이 [[핵심구]] 안이나 걸쳐 있으면, 그 핵심구 전체를 결론 색으로 칠한다
         — 전에는 핵심구 가운데를 잘라 '[[사기죄는 ' · ']]' 처럼 대괄호가 화면에 그대로 남았다 (v7.1) */
      var ha = hit.i, hz = hit.i + hit.len, bre = /\[\[([^\[\]\n]{1,70})\]\]/g, bm, hv = hit.v, fx, fxAll = [], hDec = false, took = [];
      /* v7.3.90: 핵심구 판정을 꺼냈다가 hlBody로 넘길 때는 도로 넣는다 — 전에는 두 번 꺼내져 '사람이 정한 초록'이 정한 표시 대접(pnt)을 잃고 상한에 밀렸다 */
      function putBack() { for (var k = took.length - 1; k >= 0; k--) if (took[k][1] && HL_PNM) (HL_PNM[took[k][0]] = HL_PNM[took[k][0]] || []).unshift(took[k][1]); }
      while ((bm = bre.exec(one))) {
        if (ha < bm.index + bm[0].length && hz > bm.index) {
          ha = Math.min(ha, bm.index); hz = Math.max(hz, bm.index + bm[0].length);
          /* v7.3.35: 문항마다 정해 둔 색(핵심 단어 kw·PN_OX 표)이 있으면 그 색이 이긴다.
             전에는 '[[자수의 효력이 소멸하지 않아요]](대법 …)'처럼 판례 문장이면 '않아요'만 보고 파랑으로 덮었다
             — 이중부정(= 효력 그대로)을 '안 된다'로 보이게 하던 것 */
          fx = pnFixed(bm[1], one.replace(/\[\[|\]\]/g, '')); fxAll.push(fx); if (fx === 'p') hv = 'pos'; else if (fx === 'n') hv = 'neg';
          if ((fx === 'p' || fx === 'n') && pnPri()) hDec = true;
          took.push([bm[1], pnTake(HL_PNM, bm[1])]);   /* 이 핵심구의 긍정·부정 판정 차례를 하나 넘긴다 (뒤 같은 핵심구와 어긋나지 않게) */
        }
      }
      /* v7.3.86 (수진 님 12/15 '규칙으로 하면 계속 틀리니까 하나하나 대조해서') — 사람이 정한 색이 규칙(판례 문장 끝말)을 이긴다
         · 겹친 핵심구를 개념색('')으로 정했으면 판례 결론 색을 씌우지 않는다 (법조문·정의·요건은 초록)
         · 핵심구가 없는 자동 결론말도 문항 표에 '-'(표시 안 함)·''(초록)·p·n 으로 정해 두면 그대로 */
      if (!pnPri()) { /* 범죄학·경찰학은 예전 그대로 */ }
      else if (!fxAll.length) {
        var hf = pnFixed(one.slice(ha, hz), one.replace(/\[\[|\]\]/g, ''));
        if (hf === '-') return hlBody(one.slice(0, ha), bid) + '<span class="hl-no">' + esc(one.slice(ha, hz)) + '</span>' + hlBody(one.slice(hz), bid);
        if (hf === '') return hlBody(one, bid);
        if (hf === 'p') hv = 'pos'; else if (hf === 'n') hv = 'neg';
        if ((hf === 'p' || hf === 'n') && pnPri()) hDec = true;
      } else if (fxAll.indexOf('p') < 0 && fxAll.indexOf('n') < 0 && fxAll.some(function (v) { return v === '' || v === '-'; })) { putBack(); return hlBody(one, bid); }
      /* v7.2: 문장 옆 ⭕/▲ 아이콘은 뺐다 (수진 님 12/08 "문장 옆에 동그라미를 쓰라는 게 아니라") — 판례 결론은 빨강/파랑 밑줄 */
      return hlBody(one.slice(0, ha), bid) +
        '<mark class="hl-' + hv + ' hl-u' + (hDec ? ' pnt' : '') + '">' + esc(one.slice(ha, hz).replace(/\[\[|\]\]/g, '')) + '</mark>' +
        hlBody(one.slice(hz), bid);
    }).join(' '), noCap);
  }

  /* 해설이 뜰 때 정답 보기가 화면 안에 들어오고, 보기가 경계에서 반토막 나 보이지 않게 스크롤을 맞춘다
     (해설 패널은 flow라 보기를 덮지 않음 — 여기서는 보이는 위치만 정리)
     · 화면 좌표(getBoundingClientRect) 기준으로 재서 스크롤 컨테이너 안에서도 정확하게 맞춘다 */
  function revealAnswerOpt(pass) {
    setTimeout(function () {
      if (!QS) return;
      var bd = $('#qBody');
      if (!bd) return;
      var opts = $$('#qBody .opt');
      if (!opts.length) return;
      var ok = null;
      opts.forEach(function (o) { if (o.classList.contains('ok')) ok = o; });
      var stick = bd.querySelector('.q-stick');      /* v7.3.101: 위에 붙은 발문 바 */
      var bar = stick || bd.querySelector('.q-tags');
      for (var round = 0; round < 3; round++) {
        var br = bd.getBoundingClientRect();
        if (br.height < 80) return;
        var barH = stick ? stick.offsetHeight : (bar ? Math.max(0, bar.getBoundingClientRect().bottom - br.top) : 0);   /* 위에 붙은 발문·배지 줄 높이 */
        var maxS = Math.max(0, bd.scrollHeight - bd.clientHeight);
        var delta = 0;
        if (ok) {
          var r = ok.getBoundingClientRect();
          var avail = br.bottom - 10 - (br.top + barH + 6);
          if (r.height > avail) {
            /* 정답 보기가 남은 자리보다 길면(해설 시트가 열렸을 때) 보기 첫줄이 붙은 발문 바 아래에 오게 */
            var topGap = r.top - (br.top + barH + 6);
            if (Math.abs(topGap) > 1) delta = topGap;
          } else if (r.bottom > br.bottom - 10) delta = (ok === opts[opts.length - 1]) ? (maxS - bd.scrollTop) : (r.bottom - (br.bottom - 10));
          else if (r.top < br.top + barH + 6) delta = -((br.top + barH + 6) - r.top);
        }
        if (!delta) {
          for (var i = 0; i < opts.length; i++) {
            var q = opts[i].getBoundingClientRect();
            if (q.top < br.bottom - 0.5 && q.bottom > br.bottom + 0.5) { delta = q.bottom - br.bottom + 10; break; }
          }
          /* 반토막 난 보기를 마저 보여 주려다가 정답 보기를 발문 바 뒤로 밀어 넣지 않는다 (pinned 발문 바 12/19) */
          if (delta > 0 && ok && stick) {
            var okGap = ok.getBoundingClientRect().top - (br.top + barH + 6);
            if (okGap < delta) delta = Math.max(0, okGap);
          }
        }
        /* 정답 보기를 보여주려고 문제 지문의 첫 줄까지 화면 밖으로 밀지 않는다
           (수진 님: 긴 지문인데 마지막 한 문장만 보여 '한 문장짜리 문제'로 보임)
           → v7.3.101부터 발문은 .q-stick으로 위에 붙어 있어 사라지지 않으므로 이 제한은 발문이 고정되지 않았을 때만 */
        if (delta > 0 && !stick) {
          var stEl = bd.querySelector('.q-text') || bd.querySelector('.q-box');
          if (stEl) {
            var room = (stEl.getBoundingClientRect().top - br.top) - barH;
            if (room < delta) delta = Math.max(0, room);
          }
        }
        if (Math.abs(delta) < 1) break;
        var before = bd.scrollTop;
        bd.scrollTop = Math.min(maxS, Math.max(0, before + delta));
        if (bd.scrollTop === before) break;
      }
    }, pass === 2 ? 600 : pass ? 260 : 80);
  }

  function nextQ() {
    if (!QS) return;
    clearTimeout(QS._t);
    _fbMemoKey = null;
    $('#qFb').classList.add('hidden');
    document.body.classList.remove('boss');
    if (QS.pendingBoss && QS.pendingAt === QS.i) {
      var bq = QS.pendingBoss;
      QS.pendingBoss = null;
      QS.items.splice(QS.i + 1, 0, { q: bq, order: optOrder(bq), boss: true });
    }
    if (QS.i + 1 >= QS.items.length) {
      if (!QS.finished && addRetryRound()) { QS.i++; renderQ(); return; }
      if (!QS.finished) finish();
      return;
    }
    QS.i++; renderQ();
  }

  /* 🧠 1분 되짚기 (2026-12-06 암기 재점검) — 세션이 끝나면 방금 틀린·찍은 문제의 핵심 한 줄을
     가려 둔 채 보여 주고, 먼저 떠올린 다음 눌러서 확인하게 한다 (피드백 직후 한 번 더 꺼내 보기 = 기억 굳히기) */
  /* 🔧 2026-12-10 — 단서를 자르지 않는다.
     · 70자 하드컷이 '…공소를 제기할 수…'처럼 서술어를 날려 뜻을 뒤집었다 (boot017 등 951문항)
     · 자리가 좁으면 CSS line-clamp로 접고, 누르면 전체가 펼쳐진다
     · 4지선다는 발문('…설명으로 적절하지 않은 것은?') 대신 **정답 선지 문장**을 단서로 준다
     · 떠올린 뒤 스스로 채점(😊 기억남 / 😵 헷갈림)하면 S.qd·오답 SRS에 그대로 들어간다 */
  var RC_LIST = [];
  function recallRows(list) {
    var pool = (list || []).filter(function (q) { return q && String(q.s) !== 'gtelp'; });
    var uniq = [];
    pool.forEach(function (q) { if (uniq.indexOf(q) < 0) uniq.push(q); });
    /* 틀린·모른 문제 중 😮 확신 오답 → 많이 틀린 순 → 세션 순서 (앞 5개를 그냥 자르지 않는다) */
    uniq.sort(function (a, b) {
      var wa = S.wrong[a.i] || {}, wb = S.wrong[b.i] || {};
      if (!!wb.conf !== !!wa.conf) return wb.conf ? 1 : -1;
      return (wb.c || 0) - (wa.c || 0);
    });
    var rows = [];
    uniq.forEach(function (q) {
      if (rows.length >= 6) return;
      var r = recallRow(q);
      if (r) rows.push(r);
    });
    return rows;
  }
  /* v7.3.3 (피클 검수 12/11) — 1분 되짚기 한 줄
     · v7.3.2는 '옳지 않은 것' 문항(1,312건)에 ❌ 표시만 붙이고, 답 칸(💡)에 같은 틀린 문장을 다시 보여 줬다(613건)
       → "어디가 틀렸나요?"에 답이 없고, 틀린 문장을 두 번 보게 된다 (환상적 진실 효과·Roediger & Marsh 2005)
     · 이제: 답 칸 = 그 선지를 바로잡은 해설 줄(① (X) …) → 없으면 해설 첫 줄 → 없으면 선지별 쉬운 예.
       셋 다 없으면 그 문항은 되짚기에서 뺀다 (틀린 문장만 두 번 보여 줄 바에는 안 보여 준다)
     · ❌ '틀린 문장' 표시는 정답이 문장일 때만(negStmt). 개념·구절이 정답이면 '이 보기만 해당 안 돼요'
     · 정답이 개수(2개)·조합(㉡㉣)이면 그 기호는 떠올릴 거리가 아니다 → 발문을 단서로, 해설 첫 줄을 답으로 (232건 중 155건) */
  function rcTokAns(t) {
    t = String(t || '').trim();
    if (!t) return false;
    if (/^\d+\s*개$/.test(t)) return true;
    if (/^\d+(?:\.\d+)?\s*(?:일|년|월|개월|명|회|시간|세|%|원|만원|가지|번)$/.test(t)) return true;   /* v7.3.4: '57일' 같은 숫자 답 */
    if (/[가-힣]{2,}/.test(t) || /[A-Za-z]{2,}/.test(t)) return false;
    return t.length <= 40 && /[㉠-㉩ⓐ-ⓩㄱ-ㅎ①-⑳가나다라마바사아]/.test(t);
  }
  /* v7.3.4: 지문 목록이 시작하는 자리 — 발문 속 '㉠∼㉣'·'㉠~㉤' 범위 표기는 지문이 아니므로 건너뛴다
     (c4218-25-013 '…표상에 대한 내용과 ㉠∼㉣의 인물이 바르게 연결된 것은?'이 '내용과'에서 잘렸다) */
  function isItemMk(s, i) {   /* 기호 뒤에 조사(㉡에·㉠을·㉠부터)나 물결·쉼표+기호(㉠∼㉣·㉠, ㉡)가 오면 지문이 아니라 가리키는 말 */
    if (/[(（\[]/.test(s.charAt(i - 1))) return false;   /* '(㉠)'·'[㉠]'는 빈칸이지 지문 목록이 아니다 (c4215-27-035) */
    return !/^(?:\s*[∼~〜\-–,·]\s*[㉠-㉩]|(?:에서|으로|부터|까지|에게|에|의|은|는|이|가|과|와|을|를|도|만|로)(?:의|는|도|만)?[\s,.)])/.test(s.slice(i + 1, i + 6)) &&
           !/[㉠-㉩]\s*[∼~〜\-–,·]\s*$/.test(s.slice(Math.max(0, i - 4), i));
  }
  function itemCut(s, extra) {
    s = String(s || '');
    var re = /[㉠-㉩]/g, m, at = -1;
    while ((m = re.exec(s))) { if (isItemMk(s, m.index)) { at = m.index; break; } }
    if (extra) { var e = s.search(extra); if (e >= 0 && (at < 0 || e < at)) at = e; }
    return at;
  }
  /* 발문과 지문 나누기 — 묻는 말(?) 앞에 지문 기호가 없으면 '?'까지가 발문, 뒤가 지문·사례 (ex26b-cri-15·cri-24cg-12).
     그래서 '<보기 1>과 <보기 2>를가장 적절하게 연결한 것은?'(cri-park-103)·'사례(<보기 1>)와'(c4218-52-006)처럼 발문 속 태그에서 잘리지 않는다.
     '그랬니?'라고 처럼 따옴표 안의 물음표는 발문 끝이 아니다 */
  function rcSplitAsk(qq) {
    var s = String(qq || '').replace(/\s+/g, ' ').trim();
    var qm = s.search(/[?？](?![’”'"」』])/);
    if (qm > 0 && itemCut(s.slice(0, qm), /(?:\s|[.。])[ㄱ-ㅎ]\s*[.)]\s/) < 0) return { head: s.slice(0, qm + 1).trim(), body: s.slice(qm + 1).trim() };
    var cut = itemCut(s, /(?:\s|[.。])[ㄱ-ㅎ]\s*[.)]\s|(?:[<〈＜]\s*보\s*기\s*\d?\s*[>〉]|\[\s*보\s*기\s*\d?\s*\])(?!\s?\)|\s?(?:과|와|의|를|을|에서|에|중|는|은|로|이|가)(?:\s|$))/);
    return { head: cut > 0 ? s.slice(0, cut).trim() : s, body: cut > 0 ? s.slice(cut).trim() : '' };
  }
  function rcAskHead(qq) {
    var s = String(qq || '').replace(/\s+/g, ' ').trim(), sp = rcSplitAsk(s), cut = sp.body ? s.length - sp.body.length : 0;   /* body 는 s 의 끝부분 */
    var head = cut > 0 ? s.slice(0, cut).trim() : s;
    if (head.length < 12) head = s;
    head = noClip(head);   /* 12/11 — 110자 컷 제거 (발문이 잘려 무엇을 묻는지 안 보였다) */
    /* v7.3.7 — 발문 뒤 조건 괄호는 답을 가르는 조건이다: cri-park-594 '(단, 다음 각 경우는 1인을 전제로 한다)',
       pol-24b2-38 '(다만, … 일시정지하는 경우는 고려하지 않는다)'. rcItems 가 지문 앞 괄호를 떼므로 발문 끝에 붙인다.
       정답률 '(31.85%)'·'(다툼이 있는 경우 판례에 의함)'·'(… 밑줄을 참고)'는 뺀다 */
    if (cut > 0) {
      var cm = /^\s*((?:\([^)]{6,130}\)\s*)+)/.exec(sp.body);
      if (cm) (cm[1].match(/\([^)]{6,130}\)/g) || []).forEach(function (c) {
        if (/^\(\s*\d+(?:\.\d+)?\s*%\s*\)$/.test(c) || /다툼|판례에\s*의|판례에\s*따|밑줄|출제|기출/.test(c) || head.indexOf(c) >= 0) return;
        head += ' ' + c;
      });
    }
    return head;
  }
  /* v7.3.4: 개수·조합형 되짚기 — 발문 뒤 지문(㉠ … / ㄱ. … / <보기> …)을 한 줄씩 (한 줄 60자, 10줄까지) */
  function rcItems(qq) {
    var body = rcSplitAsk(qq).body;
    if (!body) return [];
    body = body.replace(/^[.。\s]+/, '').replace(/^(?:\s*\([^)]{6,130}\))+\s*/, '')   /* (다툼이 있는 경우 판례에 의함)·(㉠, ㉡의 밑줄을 참고) — '(1)'·'(A)' 같은 기호는 남긴다 */
      .replace(/^(?:\d{4}|\d{2})\s*년?\s*(?:경간|해간|경채|순경|경행|간부|승진|공채|채용)\s*/, '')   /* 출처 표시 '24년 경간'·'23해간'·'2023년경간' */
      .replace(/[<〈＜]\s*보\s*기\s*\d\s*[>〉]|\[\s*보\s*기\s*\d\s*\]/g, ' \u0001 ').replace(/[<〈＜]\s*보\s*기\s*[>〉]|\[\s*보\s*기\s*\]/g, ' ')   /* v7.3.7: <보기 2> 머리글('반사회적 행위의 발현 원인')이 앞 지문 (나)에 붙지 않게 경계로 남긴다 (cri-park-684) */.replace(/[<〈＜]\s*사\s*례\s*[>〉]\s*/g, '사례: ')
      .replace(/(?:\s*\(\s*[가-하]\s*\)){2,}\s*$/, '').replace(/(?:\s+[가나다라마A-H](?=\s|$)){2,}\s*$/, '')   /* 표 머리 '(가)(나)(다)'·'가 나 다'·'A B C D' */
      .replace(/([.。?])(?=[ㄱ-ㅎᄀ-ᄒ가나다라마바사아자차]\s*[.)]\s|\(\s*[가나다라마바사]\s*\))/g, '$1 ')
      .replace(/^[—–\-]\s*/, '').replace(/\s+/g, ' ').trim();
    /* ㄱ. ㄴ. / 가. 나. / A. B. / a. b. / Ⅰ. Ⅱ. / (가) (나) 목록 — 첫째·둘째 기호가 다 있을 때만 목록으로 본다 ('C. R. Jeffery' 같은 이름 보호) */
    var FAM = ['ㄱㄴㄷㄹㅁㅂㅅㅇㅈㅊ', 'ᄀᄂᄃᄅᄆᄇᄉᄋᄌᄎ', '가나다라마바사아자차', 'ABCDEFGH', 'abcdefgh', 'ⅠⅡⅢⅣⅤⅥⅦⅧ'], cuts = [], gk = false, mk = false;
    FAM.forEach(function (f, n) {
      var has = function (c) { return new RegExp('(^|\\s)' + c + '\\s*[.)]\\s').test(body); };
      if (!has(f[0]) || !has(f[1])) return;
      if (n < 2) gk = true;
      var re = new RegExp('\\s(?=[' + f + ']\\s*[.)]\\s)', 'g'), m;
      while ((m = re.exec(body))) cuts.push(m.index + 1);
    });
    var pHas = function (c) { return new RegExp('(^|\\s)\\(\\s*' + c + '\\s*\\)\\s').test(body); };
    if (pHas('가') && pHas('나')) { var rp = /\s(?=\(\s*[가나다라마바사아자차]\s*\)\s)/g, mp; while ((mp = rp.exec(body))) cuts.push(mp.index + 1); }   /* '(가)에서'처럼 붙은 말은 가리키는 말 */
    if ((body.match(/(^|\s)•\s/g) || []).length >= 2 || /^·\s/.test(body)) { var rb = /\s(?=[•·]\s)/g, mb; while ((mb = rb.exec(body))) cuts.push(mb.index + 1); }
    /* ㉠ 지문 — 'ㄱ. 만일 ㉠사망한 자가'처럼 ㄱ. 목록 안의 ㉠은 밑줄 표시라 자르지 않는다 (c4215-31-040).
       '㉡에 따라'·'㉠을 초과하지'·'㉠, ㉡'·'㉠∼㉣'처럼 앞 지문·빈칸을 가리키는 기호에서도 자르지 않는다 (c4218-44-036) */
    if (!gk) { var rk = /[㉠-㉩]/g, mk2; while ((mk2 = rk.exec(body))) if (mk2.index > 0 && isItemMk(body, mk2.index)) { cuts.push(mk2.index); mk = true; } }
    if (!mk && (body.match(/(^|\s)[ⓐ-ⓩ]\s/g) || []).length >= 2) { var ra = /\s(?=[ⓐ-ⓩ]\s)/g, ma; while ((ma = ra.exec(body))) cuts.push(ma.index + 1); }   /* ㉠ 지문 안의 ⓐⓑ는 하위 항목이라 자르지 않는다 (c4218-74-017) */
    for (var b1 = body.indexOf('\u0001'); b1 >= 0; b1 = body.indexOf('\u0001', b1 + 1)) cuts.push(b1);
    cuts.sort(function (x, y) { return x - y; });
    var parts = [], st = 0;
    cuts.forEach(function (c) { if (c > st) { parts.push(body.slice(st, c)); st = c; } });
    parts.push(body.slice(st));
    parts = parts.map(function (x) { return x.replace(/\u0001/g, ' ').replace(/\s+/g, ' ').trim(); }).filter(function (x) { return x.length > 1; });
    if (!parts.length) return [];
    if (parts.length === 1) {
      var p0 = parts[0];
      if (/[?？]\s*$/.test(p0)) return [];   /* 〈보기〉 내용이 자료에 없고 발문만 남은 경우 (cri-park-566) */
      var BLK = /[㉠-㉩]|\(\s*\)|\(\s*[A-D가나다라]\s*\)/;
      if (p0.length > 160 && BLK.test(p0)) {   /* 빈칸(㉠·( )·(A))이 든 긴 글 — 빈칸이 있는 구절만 (ex26b-cri-15·ex26b-cri-20) */
        var bl = p0.split(/[.。]\s+|,\s+(?![㉠-㉩])/).filter(function (c) { return BLK.test(c); }).map(function (c) {
          return c.trim();   /* 12/11 — 빈칸 앞뒤 90자만 남기던 창 자르기 제거. 빈칸이 든 절을 통째로 */
        }).filter(function (c) { return c.length > 1; });
        if (bl.length) return bl.slice(0, 20);
      }
      return [noClip(p0)];   /* 12/11 — 160자 컷 제거 */
    }
    var out = parts.slice(0, 20).map(noClip);   /* 12/11 — 60자 컷 제거. 줄 수만 20에서 자르고, 잘린 티는 '…' 줄로 낸다 */
    if (parts.length > 20) out.push('…');
    return out;
  }
  /* v7.3.4: 해설 줄이 '는 …'·'④에는 …'처럼 선지 번호(또는 조사)로 시작하면 → '이 보기는 …' / '이 문장에는 …'
     (선지 번호는 되짚기·1줄 OX 화면에 안 보이므로). 번호 없는 '이 …'·'가 …'는 '이 법'·'가(나)' 항목일 수 있어 건드리지 않는다 */
  function fixHead(s, noun) {
    s = String(s || '');
    var c = String(noun).charCodeAt(String(noun).length - 1) - 0xAC00, jong = (c >= 0 && c < 11172) ? c % 28 : 0;
    var P2 = { '은': ['은', '는'], '는': ['은', '는'], '이': ['이', '가'], '가': ['이', '가'], '을': ['을', '를'], '를': ['을', '를'],
               '과': ['과', '와'], '와': ['과', '와'], '으로': ['으로', '로'], '로': ['으로', '로'] };
    var J = function (p) { return P2[p] ? P2[p][jong ? 0 : 1] : p; };   /* 받침 있으면 은·이·을·과·으로, 없으면 는·가·를·와·로 */
    var m = /^[①-⑳]\s?(이|가|은|는|을|를|에는|에서는|에서|에게|에|과|와|의|도|만|으로|로)(?=[\s,])/.exec(s) ||
            /^(은|는|을|를|에는|에서는|에서|에게|과|와|의|으로|로)(?=\s)/.exec(s);
    if (!m) return s;
    return noun + J(m[1]) + s.slice(m[0].length);
  }
  function rcNorm(x) { return String(x || '').replace(/\[\[|\]\]/g, '').replace(/[\s.,·ㆍ‧'"“”‘’「」｢｣()（）]/g, ''); }
  function rcCiteOnly(s) {
    return /^(?:대법원|대판|헌재|헌법재판소)?\s*[\d.\s]*(?:선고)?\s*\d{2,4}\s*[가-힣]{1,3}\s*\d+[\d\-,\s]*(?:전원합의체|전합)?\s*(?:판결|결정)?[.)\s]*$/.test(String(s || '').trim());
  }
  /* 해설 첫 줄이 '는 자유형 단일화를…'·'은 여기에 해당하지 않는다'처럼 선지 번호가 빠진 채 조사로 시작하면
     → '이 보기는 …' (박상민 보충 7문항·범죄학 3문항, 데이터 원본 문제 — 피클 인수인계서 5절) */
  function rcFixHead(s) { return fixHead(s, '이 보기'); }
  /* v7.3.4: 정답 선지를 설명(옳지 않은 것 문항이면 바로잡는) 한 줄 — 선지 해설 줄 → 해설 첫 줄 → 쉬운 예 */
  function ansWhy(q) {
    var ans = String((q.o || [])[q.a] || '').replace(/\s+/g, ' ').trim();
    var w = rcFixHead(String(oxLineFor(q, Number(q.a)) || '').replace(/\[\[|\]\]/g, '').replace(/\s+/g, ' ').trim());
    if (w.length < 8 || rcNorm(w) === rcNorm(ans) || rcCiteOnly(w) || rcNorm(ans).indexOf(rcNorm(w)) >= 0) w = '';
    if (!w) {
      var bl = rcFixHead(backLine(q.eh || q.e));
      if (bl && rcNorm(bl) !== rcNorm(ans) && !rcCiteOnly(bl)) w = bl;
    }
    if (!w && q.oxEx && q.oxEx[q.a]) w = String(q.oxEx[q.a]).replace(/\s+/g, ' ').trim();
    return w;
  }
  function recallRow(q) {
    /* 12/13 v7.3.26: 출제 오류로 정답이 없는 문항(fx '-')은 되짚기에 내지 않는다 —
       '❌ 틀린 문장'으로 내면 옳은 보기를 틀렸다고 외운다(47-005·46-005) */
    if (q.fx === '-') return null;
    var bl = rcFixHead(backLine(q.eh || q.e));
    var four = (q.o || []).length >= 4 && q.o[q.a] != null;
    if (!four) {
      if (!bl) return null;
      return { q: q, clue: String(q.q || '').replace(/\s+/g, ' ').trim(), sub: '', key: noClip(bl), neg: 0 };
    }
    var ans = String(q.o[q.a]).replace(/\s+/g, ' ').trim();
    if (rcTokAns(ans) || (!isNegQ(q) && !STMT_END.test(ans) && rcItems(q.q).length >= 2)) {
      /* 해설 첫 줄이 '㉠ (O) …'처럼 지문 하나의 설명이면, 정작 어느 지문이 틀렸는지가 안 보인다
         → '(X)'가 붙은 지문 줄(바로잡은 내용)을 모아 보여 준다 */
      var k = bl;
      if (!k || /^[㉠-㉩ㄱ-ㅎ]\s*[(\[]?\s*[OX○×]/.test(k)) {
        var xs = String(q.e || '').replace(/\[\[|\]\]/g, '').split(/\n+/).map(function (x) { return x.replace(/\s+/g, ' ').trim(); })
          .filter(function (x) { return /^[㉠-㉩ㄱ-ㅎ]\s*[(\[]\s*[X×]\s*[)\]]/.test(x); })
          .map(function (x) { return x.replace(/^([㉠-㉩ㄱ-ㅎ])\s*[(\[]\s*[X×]\s*[)\]]\s*/, '$1 '); });
        if (xs.length) k = '틀린 지문 → ' + xs.join(' / ');
      }
      /* 해설이 '④ (O) 외부통근·귀휴…'처럼 선지 번호 형식이면 정답 선지 줄을 쓴다 */
      if (!k) { k = String(oxLineFor(q, Number(q.a)) || '').replace(/\[\[|\]\]/g, '').replace(/\s+/g, ' ').trim(); if (k.length < 8) k = ''; }
      if (!k) k = '정답 ' + ans;   /* v7.3.4: 해설 자료가 없어도 '발문·지문 → 정답'은 떠올릴 수 있다 */
      else if (k.replace(/\s/g, '').indexOf(ans.replace(/\s/g, '')) < 0) k = '정답 ' + ans + ' · ' + k;
      return { q: q, clue: rcAskHead(q.q), sub: '', items: rcItems(q.q), key: noClip(k), neg: 0 };
    }
    var sub = noClip(q.q);   /* 12/11 — 80자 컷 제거 (보조 발문도 끝까지) */
    if (!isNegQ(q)) {
      /* v7.3.4 (피클 12/11): 해설 첫 줄이 없거나 정답 선지와 같은 문장이면 단서와 💡가 똑같이 나왔다(279줄)
         → 정답 선지 해설 줄(② (O) …)을 쓰고, 그것도 없으면 '발문 → 정답 문장'을 떠올리게 한다 */
      var why = (bl && rcNorm(bl) !== rcNorm(ans) && !rcCiteOnly(bl)) ? bl : '';
      if (!why) {
        why = rcFixHead(String(oxLineFor(q, Number(q.a)) || '').replace(/\[\[|\]\]/g, '').replace(/\s+/g, ' ').trim());
        if (why.length < 8 || rcNorm(why) === rcNorm(ans) || rcCiteOnly(why) || rcNorm(ans).indexOf(rcNorm(why)) >= 0) why = '';
      }
      if (why) return { q: q, clue: ans, sub: sub, key: noClip(why), neg: 0 };
      return { q: q, clue: rcAskHead(q.q), sub: '', items: rcItems(q.q), key: noClip(ans), neg: 0 };
    }
    var fix = rcFixHead(String(oxLineFor(q, Number(q.a)) || '').replace(/\[\[|\]\]/g, '').replace(/\s+/g, ' ').trim());
    if (fix.length < 8 || rcNorm(fix) === rcNorm(ans) || rcCiteOnly(fix)) fix = '';
    if (!fix && bl && rcNorm(bl) !== rcNorm(ans) && !rcCiteOnly(bl)) fix = bl;
    if (!fix && q.oxEx && q.oxEx[q.a]) fix = String(q.oxEx[q.a]).replace(/\s+/g, ' ').trim();
    if (!fix) return null;
    return { q: q, clue: ans, sub: sub, key: noClip(fix), neg: negStmt(q) ? 1 : 2 };
  }
  function recallHtml(list) {
    RC_LIST = recallRows(list);
    if (!RC_LIST.length) return '';
    return '<div class="rc-box"><div class="rc-h">🧠 1분 되짚기<i>정답 문장을 먼저 소리 내어 떠올려 보고, 눌러 확인한 뒤 스스로 채점하세요</i></div>' +
      RC_LIST.map(function (r, k) {
        return '<details class="rc-item" data-rq="' + esc(r.q.i) + '">' +
          '<summary>' + (r.neg ? '<b class="rc-neg">' + (r.neg === 1 ? '❌ 틀린 문장 · 어디가 틀렸나요?' : '❌ 이 보기만 해당 안 돼요 · 왜일까요?') + '</b>' : '') +
          '<span class="rc-q' + (r.neg ? ' rc-qneg' : '') + '">' + esc(r.clue) + '</span>' +
          (r.sub ? '<i class="rc-sub">' + esc(r.sub) + '</i>' : '') +
          (r.items && r.items.length ? '<span class="rc-its">' + r.items.map(esc).join('<br>') + '</span>' : '') + '</summary>' +
          (r.neg ? '<div class="rc-a fix"><b class="rc-fixk">' + (r.neg === 1 ? '✅ 바로잡기' : '✅ 왜 아닌지') + '</b>' + esc(r.key) + '</div>'
                 : '<div class="rc-a">💡 ' + esc(r.key) + '</div>') +
          '<div class="rc-rate"><span>떠올렸나요?</span>' +
          '<button type="button" class="rc-b ok" data-rc="1" data-ri="' + k + '">😊 기억났어요</button>' +
          '<button type="button" class="rc-b no" data-rc="0" data-ri="' + k + '">😵 헷갈렸어요</button></div>' +
          '</details>';
      }).join('') + '</div>';
  }
  /* 자기 채점 → rateRecall (S.qd 다음 복습일 · 오답이면 내일 복습 큐) */
  function bindRecallRate() {
    $$('#qBody .rc-b').forEach(function (b) {
      b.onclick = function () {
        var r = RC_LIST[Number(b.getAttribute('data-ri'))];
        if (!r) return;
        var item = b.closest('.rc-item');
        if (item && item.getAttribute('data-rated')) { toast('이미 채점했어요'); return; }
        var knew = b.getAttribute('data-rc') === '1';
        if (item) { item.setAttribute('data-rated', knew ? '1' : '0'); item.classList.add(knew ? 'rated-ok' : 'rated-no'); }
        var note = rateRecall(r.q, knew, 'recap');
        toast(knew ? ('😊 ' + (note || '다음 복습일에 또 내요')) : '😵 내일 오답 복습에 다시 나와요');
        sfx(knew ? 'ok' : 'tap');
      };
    });
  }

  function finish() {
    if (!QS || QS.finished) return;
    QS.finished = true;
    closeAiSheet();   /* 12/19: 세션이 끝나 결과 화면으로 가면 AI 질문 시트도 닫는다 */
    syncQNav();
    if (QS.speed) return finishSpeed();
    if (QS.pre) return finishPre();
    document.body.classList.remove('fever');
    var tot = QS.base || QS.items.length, ok = QS.ok, acc = Math.round(ok / tot * 100);
    var bonus = acc === 100 ? 20 : 10;
    S.xp += bonus;
    if (S.days[todayStr()]) S.days[todayStr()].xp = (S.days[todayStr()].xp || 0) + bonus;
    /* ▶ 오늘 공부 ①: 오답 복습(wrong 세션)을 끝까지 풀었다 — 오늘 묶음이 아직 남았으면 ①은 끝나지 않은 것 */
    var rvLeftN = 0;
    if (QS.mode === 'wrong') { rvLeftN = rvStatus().left.length; if (!rvLeftN) flowRec().s1 = 1; }
    /* ▶ 오늘 공부 ②: 오늘 강의 문제를 끝까지 풀었다 */
    if (QS.mode === 'today' || QS.mode === 'lecture') flowRec().s2 = 1;
    /* ▶ 오늘 공부 ③: 누적 복습을 끝까지 풀었다 (흐름 밖에서 풀어도 인정) */
    if (QS.mode === 'all') flowRec().s3 = 1;
    var fromFlow = !!(QS.opt && QS.opt.flow), fnx = fromFlow ? flowNext() : null;
    save();
    sfx('done'); confetti(70);
    var msg = acc === 100 ? '완벽해요! 오늘 몫 끝!' : acc >= 80 ? '아주 좋아요!' : acc >= 50 ? '조금만 더!' : '틀린 문제는 오답노트에 담아뒀어요';
    $('#qBar').style.width = '100%';
    $('#qCount').textContent = tot + '/' + tot;
    $('#qBody').innerHTML =
      '<div class="summary">' +
      '<h2>' + ok + ' / ' + tot + ' 정답</h2><p>' + msg + '</p>' +
      '<div class="streak-pop"><span>🔥</span><b>' + (S.streak.n || 0) + '일 연속</b><i>최고 ' + (S.streak.best || 0) + '일</i></div>' +
      '<div class="rows"><div class="row"><span>정답률</span><i>' + acc + '%</i></div>' +
      '<div class="row"><span>오늘 목표</span><i>' + (dayRec().ans || 0) + '/' + qGoal() + '문제</i></div>' +
      (QS.mode === 'wrong' ? '<div class="row"><span>오늘 남은 오답</span><i>' + rvLeftN + '개</i></div>' : '') +
      (QS.rTot ? '<div class="row"><span>🔁 다시 풀어 바로잡음</span><i>' + QS.rOk + '/' + QS.rTot + '</i></div>' : '') +
      (QS.grew ? '<div class="row"><span>🌳 뿌리내린 기억</span><i>+' + QS.grew + '</i></div>' : '') + '</div>' +
      recallHtml(QS.items.map(function (x) { return x.q; }).filter(function (q, k, all) {
        if (all.indexOf(q) !== k) return false;
        var w = S.wrong[q.i];
        return QS.wrongIds.indexOf(q.i) >= 0 || !!(w && w.guess && w.d === todayStr());
      })) +
      (rvLeftN ? '<button class="btn primary wide" id="qRvNext">▶ 남은 ' + rvLeftN + '개 지금 이어서 →</button>' : '') +
      (fnx && !(rvLeftN && fnx.k === 'rv') ? '<button class="btn ' + (rvLeftN ? 'ghost' : 'primary') + ' wide" id="qFlowNext">' +
        (fnx.k === 'rv' ? '▶ 이어서 ① ' + esc(fnx.n) + '문제' : fnx.k === 'lec' ? '▶ 다음 ② 오늘 강의 문제' : '▶ 다음 ③ 누적 복습 · 오래된 것부터') + '</button>' : '') +
      (QS.wrongIds.length ? '<button class="btn ghost wide" id="qRetryWrong">🩹 틀린 ' + QS.wrongIds.length + '문제 바로 복습</button>' : '') +
      '<button class="btn ' + (fnx ? 'ghost' : 'primary') + ' wide" id="qAgain">한 번 더</button>' +
      '<button class="btn ghost wide" id="qHome">스테이지로</button></div>';
    $('#qFb').classList.add('hidden');
    var qFootEl = $('#qFoot'); if (qFootEl) qFootEl.style.display = 'none';
    bindRecallRate();          /* 🧠 1분 되짚기 자기 채점 버튼 */
    var modeNow = QS.mode, optNow = QS.opt || {}, wrongNow = QS.wrongIds.slice();
    var again = $('#qAgain');
    if (again) again.onclick = function () { closeQuiz(); startSession(modeNow, optNow); };
    var home = $('#qHome');
    if (home) home.onclick = function () { closeQuiz(); renderAll(); };
    var retry = $('#qRetryWrong');
    if (retry) retry.onclick = function () { closeQuiz(); startSession('ids', { ids: wrongNow, title: '틀린 문제 다시 풀기' }); };
    var fnb = $('#qFlowNext');
    if (fnb) fnb.onclick = function () { var k = fnx.k; closeQuiz(); renderAll(); flowGo(k); };
    var rvb = $('#qRvNext');
    if (rvb) rvb.onclick = function () { closeQuiz(); renderAll(); startSession('wrong', { flow: 1 }); };
    if (fromFlow && !fnx) toast('🎉 오늘 공부 3단계 끝! 수고했어요');
    renderHud(); renderReview(); renderStats(); renderQuest(); renderMascot(); renderChallenges(); renderPass(); renderDash();
    checkPromotion();
  }

  /* 🔮 예습 결과 — 강의 들으면서 답을 찾을 문제 목록 */
  function finishPre() {
    var items = QS.items;
    var okN = items.filter(function (it) { return it.resp && it.resp.right; }).length;
    $('#qBar').style.width = '100%';
    $('#qCount').textContent = items.length + '/' + items.length;
    $('#qBody').innerHTML = '<div class="summary pre-sum">' +
      '<h2>🔮 예습 끝</h2><p>' + (okN ? okN + '개는 벌써 감이 있네요. ' : '') + '강의를 들으면서 아래 문제의 답이 나오는 순간을 잡아 보세요.</p>' +
      '<ol class="pre-list">' + items.map(function (it) { return '<li>' + esc(String(it.q.q || '').replace(/\s+/g, ' ').trim()) + '</li>'; }).join('') + '</ol>' +
      '<p class="pre-note">기록에 안 남겨서, 강의를 체크하면 복습 때 새 문제로 다시 나와요.</p>' +
      '<button class="btn primary wide" id="qHome">강의 들으러 가기</button></div>';
    $('#qFb').classList.add('hidden');
    var qFootEl = $('#qFoot'); if (qFootEl) qFootEl.style.display = 'none';
    var home = $('#qHome'); if (home) home.onclick = function () { closeQuiz(); renderAll(); };
    sfx('done');
  }
  function finishSpeed() {
    speedStop();
    var ok = QS.ok, best = Math.max(S.speedBest || 0, ok);
    var isBest = ok > (S.speedBest || 0);
    S.speedBest = best; save();
    sfx('done'); confetti(60);
    $('#qBar').style.width = '100%';
    $('#qBody').innerHTML =
      '<div class="summary">' +
      '<h2>⚡ ' + ok + '문제!</h2><p>60초 동안 ' + ok + '문제를 맞혔어요' + (isBest ? ' — 최고 기록!' : '') + '</p>' +
      '<div class="speed-score">⏱ 60초 · 최고 ' + best + '문제</div>' +
      '<div class="rows"><div class="row"><span>최고 콤보</span><i>🔥 ' + QS.maxCombo + '연속</i></div>' +
      '<div class="row"><span>얻은 P</span><i>+' + QS.xp + ' P</i></div></div>' +
      '<button class="btn primary wide" id="qAgain">한 번 더</button>' +
      '<button class="btn ghost wide" id="qSpeedWrong">틀린 ' + QS.wrongIds.length + '문제 복습</button>' +
      '<button class="btn ghost wide" id="qHome">스테이지로</button></div>';
    $('#qFb').classList.add('hidden');
    var qFootEl2 = $('#qFoot'); if (qFootEl2) qFootEl2.style.display = 'none';
    var wrongNow = QS.wrongIds.slice();
    var again = $('#qAgain'); if (again) again.onclick = function () { closeQuiz(); startSession('speed', {}); };
    var sw = $('#qSpeedWrong'); if (sw) sw.onclick = function () { closeQuiz(); if (wrongNow.length) startSession('ids', { ids: wrongNow, title: '스피드 오답' }); };
    var home = $('#qHome'); if (home) home.onclick = function () { closeQuiz(); renderAll(); };
    renderHud(); renderReview(); renderStats(); renderQuest(); renderMascot(); renderChallenges(); renderPass(); renderDash();
    checkPromotion();
  }

  function closeQuiz() {
    closeAiSheet();   /* 12/19: 문제 풀이를 닫으면 AI 질문 시트도 함께 닫는다 */
    speedStop();
    if (MINI) { clearInterval(MINI.timer); MINI = null; }
    document.body.classList.remove('fever', 'boss', 'mini');
    var _qc = $('#qCombo'); if (_qc) _qc.classList.remove('hidden');
    var _qt = $('#qTimer'); if (_qt) { _qt.textContent = '⏱ 60'; _qt.classList.remove('warn'); }
    document.body.style.overflow = '';
    $('#quiz').classList.add('hidden');
    $('#qBody').innerHTML = '';
    $('#qFb').classList.add('hidden');
    QS = null;
  }

  function touchStreak() {
    var t = todayStr(), st = S.streak;
    if (st.last === t) return;
    var gap = st.last ? dayDiff(st.last, t) : 99;
    var bridged = !!(S.shields && S.shields[ydayStr()]);
    st.n = (gap === 1 || (gap === 2 && bridged)) ? (st.n || 0) + 1 : 1;
    st.last = t;
    st.best = Math.max(st.best || 0, st.n);
    renderShield();
  }
  function touchDay() { dayRec(); }

  /* ============================================================
     🔁 오늘 루틴 (오답 5 → 진도 5 → 1줄 OX 10)
     ⏱ 25/50분 순공 타이머 · 🚦 과목별 합격 신호등
     · 기록은 localStorage에 날짜와 함께 저장하고, 날짜가 바뀌면 자동으로 새로 시작한다
     ============================================================ */
  var RT_STEPS = [
    { k: 'w', n: '오답', t: 5, go: function () { startSession('wrong'); } },
    { k: 'p', n: '진도', t: 5, go: function () { startSession('today'); } },
    { k: 'o', n: '1줄 OX', t: 10, go: function () { startOx(); } }
  ];
  var RT_SUBJ = [{ id: 'crim', n: '형사법' }, { id: 'pol', n: '경찰학' }, { id: 'cri', n: '범죄학' }];

  function routineOf() {
    if (!S.routine || S.routine.d !== todayStr() || typeof S.routine.w !== 'number') {
      S.routine = { d: todayStr(), w: 0, p: 0, o: 0 };   /* 자정이 지나면 자동 리셋 */
    }
    return S.routine;
  }
  function routineAdd(k) {
    if (!k) return;
    var r = routineOf();
    var st = RT_STEPS.filter(function (x) { return x.k === k; })[0];
    if (st && (r[k] || 0) >= st.t) return;          /* 목표를 넘으면 더 세지 않는다 */
    r[k] = (r[k] || 0) + 1;
    renderRoutine();
  }
  /* 과목별 정답률 — 단원 기록(S.unit)을 과목으로 합산 */
  function subjAcc(sid) {
    var a = 0, ok = 0;
    Object.keys(S.unit || {}).forEach(function (k) {
      var c = COURSE[String(k).split(':')[0]];
      if (!c || !c.subj || c.subj.id !== sid) return;
      var u = S.unit[k] || {};
      a += u.a || 0; ok += u.ok || 0;
    });
    return a ? { a: a, ok: ok, acc: ok / a } : null;
  }
  function lightOf(r) {
    if (!r) return { t: '⚪', c: 'wait', p: '' };
    var pct = Math.round(r.acc * 100);
    if (pct < 60) return { t: '🔴', c: 'red', p: pct + '%' };
    if (pct < 80) return { t: '🟡', c: 'yel', p: pct + '%' };
    return { t: '🟢', c: 'grn', p: pct + '%' };
  }

  /* 순공 타이머 상태(저장하지 않는 실행 상태) */
  var FOCUS = { left: 0, running: false, timer: null, last: 0, acc: 0, hidden: false };
  function focusOf() {
    if (!S.focus || S.focus.d !== todayStr() || typeof S.focus.s !== 'number') {
      S.focus = { d: todayStr(), s: 0, len: (S.focus && S.focus.len) || 25 };   /* 오늘 누적은 날마다 새로 */
    }
    return S.focus;
  }
  function focusSecs() { return (focusOf().len || 25) * 60; }
  function focusPersist() { try { localStorage.setItem(SKEY, JSON.stringify(S)); } catch (e) {} }
  function focusSum() {
    var f = focusOf(), mins = Math.floor((f.s || 0) / 60), el = $('#rtFocus');
    if (!el) return;
    el.textContent = '⏱ 오늘 순공 ' + (mins >= 60 ? Math.floor(mins / 60) + '시간 ' + (mins % 60) + '분' : mins + '분');
  }
  function focusDraw() {
    var cl = $('#rtClock'), go = $('#rtGo'), left = Math.max(0, FOCUS.left || 0);
    if (cl) {
      cl.textContent = pad(Math.floor(left / 60)) + ':' + pad(left % 60);
      cl.classList.toggle('run', !!FOCUS.running);
    }
    if (go) {
      var fresh = left >= focusSecs();
      go.textContent = FOCUS.running ? '일시정지' : (fresh ? '시작' : '계속');
      go.classList.toggle('run', !!FOCUS.running);
    }
    $$('.rt-len').forEach(function (b) { b.classList.toggle('on', Number(b.getAttribute('data-min')) === (focusOf().len || 25)); });
  }
  function focusTick() {
    if (!FOCUS.running) return;
    var now = Date.now(), dt = Math.floor((now - FOCUS.last) / 1000);
    if (dt < 1) return;
    FOCUS.last += dt * 1000;
    var f = focusOf(), used = Math.min(dt, FOCUS.left);
    FOCUS.left -= used;
    f.s += used;
    FOCUS.acc += used;
    if (FOCUS.acc >= 15) { FOCUS.acc = 0; focusPersist(); }   /* 15초마다 저장(배지 깜박임 없이) */
    focusDraw(); focusSum();
    if (FOCUS.left <= 0) focusDone();
  }
  function focusStart() {
    if (FOCUS.running) return;
    if (!FOCUS.left) FOCUS.left = focusSecs();
    FOCUS.running = true; FOCUS.last = Date.now();
    clearInterval(FOCUS.timer);
    FOCUS.timer = setInterval(focusTick, 500);
    focusDraw();
  }
  function focusPause() {
    if (!FOCUS.running) return;
    clearInterval(FOCUS.timer); FOCUS.timer = null; FOCUS.running = false;
    save(); focusDraw();
  }
  function focusDone() {
    clearInterval(FOCUS.timer); FOCUS.timer = null; FOCUS.running = false;
    var len = focusOf().len || 25;
    FOCUS.left = focusSecs();        /* 다음 세트를 바로 시작할 수 있게 시계를 처음으로 */
    focusDraw(); focusSum();
    save();
    toast('⏱ ' + len + '분 순공 완료! 잠깐 쉬고 한 세트 더 갈까요');
    try { sfx('done'); confetti(28); } catch (e) {}
  }
  function focusSetLen(m) {
    clearInterval(FOCUS.timer); FOCUS.timer = null; FOCUS.running = false; FOCUS.acc = 0;
    focusOf().len = m;
    FOCUS.left = m * 60;
    save(); focusDraw();
  }
  function focusReset() {
    clearInterval(FOCUS.timer); FOCUS.timer = null; FOCUS.running = false; FOCUS.acc = 0;
    FOCUS.left = focusSecs();
    focusDraw();
  }

  function renderRoutine() {
    var box = $('#rtSteps');
    if (!box) return;
    var r = routineOf(), all = true, h = '';
    RT_STEPS.forEach(function (st, i) {
      var v = Math.min(r[st.k] || 0, st.t);
      if (v < st.t) all = false;
      h += '<button class="rt-step' + (v >= st.t ? ' done' : '') + '" data-step="' + st.k + '">' +
        '<span class="rs-n">' + (v >= st.t ? '✓' : (i + 1)) + '</span>' +
        '<span class="rs-b"><b>' + st.n + '</b><i>' + v + '/' + st.t + '</i></span></button>';
    });
    box.innerHTML = h;
    $$('#rtSteps .rt-step').forEach(function (b) {
      b.onclick = function () {
        sfx('tap');
        var k = b.getAttribute('data-step');
        RT_STEPS.forEach(function (st) { if (st.k === k) st.go(); });
      };
    });
    var card = $('#routine');
    if (card) card.classList.toggle('alldone', all);
    var lt = $('#rtLights');
    if (lt) {
      var lh = '';
      RT_SUBJ.forEach(function (s) {
        var acc = subjAcc(s.id), L = lightOf(acc);
        var lowRt = acc && acc.a < WEAK_MIN_N;
        lh += '<span class="rt-lt ' + L.c + '" title="' + esc(s.n) + ' ' +
          (acc ? acc.a + '문제 · ' + (lowRt ? '표본 부족 (' + acc.a + '문항)' : '정답률 ' + L.p) : '기록 없음') + '">' +
          '<span class="rt-ltn"><i>' + L.t + '</i>' + esc(s.n) + '</span>' +
          (L.p ? '<em>' + (lowRt ? '표본 부족' : L.p) + '</em>' : '') + '</span>';
      });
      lt.innerHTML = lh;
    }
    focusSum();
  }

  /* ============================================================
     ▶ 오늘 공부 이어서 — 첫 화면 큰 버튼 하나 (2026-12-06 · 피클·수진 님 합의)
     근거 — 효과 크기가 큰 순서대로:
       · 인출 연습(스스로 꺼내 보기)  Dunlosky·Rawson·Marsh·Nathan·Willingham 2013,
         Psychological Science in the Public Interest 14(1) — 재읽기·요약보다 훨씬 큰 효과
       · 시험 효과(Testing effect)  Roediger & Karpicke 2006, Psych. Science 17(3)
       · 간격 반복  Cepeda·Pashler·Vul·Wixted·Rohrer 2006, Psych. Bulletin 132(3)
       · 섞어 풀기(Interleaving)  Kornell & Bjork 2008, Psych. Science 19(6)
       · 바람직한 어려움  Bjork & Bjork 1994 (기억 강화는 '쉬울 때'가 아니라 '힘들게 꺼낼 때')
       · 망각 곡선  Ebbinghaus 1885 → 1·3·7·21일 간격(SRS_GAP)과 같은 설계
     · 흐름(① 오답 복습 → ② 오늘 강의 문제 → ③ 두문자 5장)은 위 flowSteps·flowNext·flowGo가 맡는다.
     · 2026-12-07: 첫 화면에 루틴 버튼이 둘로 갈라져 있지 않게, 예전 '🔥 오늘의 합격 루틴' 엔진은 걷어냈다.
       여기서는 큰 버튼 아래 한 줄 — 과목별 마지막 학습일만 그린다.
     ============================================================ */
  var WRONG_CAP = 20;          /* 하루 오답 복습 상한 — 쌓인 오답에 눌려 포기하지 않게 (Cepeda 2006의 간격 배분) */
  function renderPassRoutine() {
    /* 과목별 마지막 학습 — 한 과목만 파고 있을 때 다른 과목이 식는 걸 눈에 보이게 */
    var pl = $('#prLast');
    if (!pl) return;
    var t = todayStr(), parts = [];
    ['crim', 'pol', 'cri'].forEach(function (sid) {
      var d = (S.lastSubj || {})[sid] || '';
      var nm = (SUBJ[sid] && SUBJ[sid].name) || sid;
      if (!d) { parts.push('<b>' + esc(nm) + '</b> 기록 없음'); return; }
      var gap = dayDiff(d, t);
      parts.push('<b>' + esc(nm) + '</b> ' + (gap <= 0 ? '오늘' : gap + '일 전') + (gap >= 3 ? '<span class="stale"> ⚠️</span>' : ''));
    });
    pl.innerHTML = '마지막 학습 · ' + parts.join(' · ');
  }
  /* 🔀 가장 오래 안 본 과목 위주로 5문제 — 과목 간 망각 방지(interleaving) */
  function mixOtherSubject() {
    var subs = ['crim', 'pol', 'cri'].filter(function (s) { return s !== S.subj; });
    subs.sort(function (a, b) { return String((S.lastSubj || {})[a] || '') < String((S.lastSubj || {})[b] || '') ? -1 : 1; });
    var pool = [];
    subs.forEach(function (sid) { pool = pool.concat(scopeQPool(sid)); });
    if (!pool.length) { toast('아직 체크한 진도가 없어요. 스테이지에서 1강부터 체크해 주세요.'); return; }
    var ids = spacedPick(pool, 5).map(function (q) { return q.i; });
    sfx('tap');
    startSession('ids', { ids: ids, n: ids.length, title: '🔀 ' + ((SUBJ[subs[0]] && SUBJ[subs[0]].name) || '') + ' 등 섞어 5문제' });
  }

  /* ---------- render all ---------- */
  function renderAll() {
    applyTheme(); renderHud(); renderSubtabs(); renderCurriTabs(); renderDday(); renderQuest(); renderMascot();
    renderChallenges(); renderPass(); renderDash(); renderWeek(); renderStage(); renderReview(); renderStats();
    renderTodayPlan(); renderShield(); rebuildMemo(); renderRoutine(); focusDraw(); renderPassRoutine();
    renderInsight(); syncBookBadges();
    if (!$('#view-memo').classList.contains('hidden')) renderMemo();
    renderStageV2();
  }

  /* ---------- events ---------- */
  /* ▶ 오늘 공부 이어서 · 🔀 과목 섞기 · 🙈 오늘의 암기 펼치기 (2026-12-06) */
  var _pmx = $('#prMix');
  if (_pmx) _pmx.onclick = mixOtherSubject;
  var _bmGot = $('#bmGot'), _bmMiss = $('#bmMiss');
  if (_bmGot) _bmGot.onclick = function (e) { e.stopPropagation(); memoRate(true); };
  if (_bmMiss) _bmMiss.onclick = function (e) { e.stopPropagation(); memoRate(false); };
  var _bmEl = $('#bubMemo');
  if (_bmEl) {
    _bmEl.onclick = function () { MEMO_OPEN = !MEMO_OPEN; paintMemoLine(); sfx('tap'); };
    _bmEl.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); _bmEl.onclick(); } };
  }
  $('#mute').onclick = function () {
    S.muted = !S.muted; save(); renderHud();
    if (!S.muted) sfx('tap');
  };
  var _planBtn = $('#planBtn');
  if (_planBtn) _planBtn.onclick = function () { sfx('tap'); openPlanSheet(); };
  var _gpBtn = $('#gpBtn');
  if (_gpBtn) _gpBtn.onclick = function () { sfx('tap'); openGpSheet(); };
  var _dashBar = $('#dashBar');
  if (_dashBar) _dashBar.onclick = function () { S.dashOpen = !S.dashOpen; save(); sfx('tap'); renderDash(); };
  $('#rankBadge').onclick = function () { sfx('tap'); openRankSheet(rankOf(S.xp || 0).r, false); };
  $('#stWeakGo').onclick = function () {
    var ws = weakUnits();
    if (!ws.length) { toast('문제를 3개 이상 풀면 약점 단원이 잡혀요'); return; }
    var ids = [];
    ws.forEach(function (w) {
      poolForUnit(w.cid, w.ui).forEach(function (q) { if (ids.indexOf(q.i) < 0) ids.push(q.i); });
    });
    if (!ids.length) { toast('그 단원 문제가 아직 없어요'); return; }
    startSession('ids', { ids: ids, title: '약점 단원 집중 복습' });
  };
  $('#ddayEdit').onclick = function () { sfx('tap'); openDdaySheet(); };
  var _gtChip = $('#gtChip');
  if (_gtChip) _gtChip.onclick = function () { toast('지텔프 Level 2 · 2026-11-29 (일) · ' + ddayLabel(GTELP)); };
  $('#planChip').onclick = function () { openPlanSheet(); };
  var _tpRow = $('#todayPlanRow');
  if (_tpRow) _tpRow.onclick = function () { sfx('tap'); openPlanSheet(); };
  var _saveBadge = $('#saveBadge');
  if (_saveBadge) _saveBadge.onclick = function () {
    toast('체크·P·오답이 이 기기 브라우저에 자동 저장돼요 · 🗺️ 학습 계획에서 파일로 내보낼 수 있어요');
  };
  $$('.tab').forEach(function (b) {
    b.onclick = function () {
      var again = b.classList.contains('on');   /* 지금 보고 있는 탭을 한 번 더 눌렀는지 */
      $$('.tab').forEach(function (x) { x.classList.remove('on'); });
      b.classList.add('on');
      var v = b.getAttribute('data-view');
      ['stage', 'review', 'memo', 'stats'].forEach(function (k) {
        var el = $('#view-' + k);
        if (el) el.classList.toggle('hidden', k !== v);
      });
      window.scrollTo({ top: 0 });
      if (v === 'stage') {
        /* 🔧 12/11 (수진 님 #75509): 스테이지만 탭을 한 번 더 눌러도 맨 위로 안 갔다
           — renderStage 끝의 '지금 듣는 강의로 자동 스크롤'(setTimeout 60ms)이 방금 올린 맨 위를 다시 덮어썼다
           → 같은 탭 재클릭이면 그 자동 이동을 끄고(_scrolled=true) 맨 위를 유지한다 */
        var pth = $('#path');
        pth._scrolled = again ? true : false;
        renderStage();
        if (again) setTimeout(function () { window.scrollTo({ top: 0 }); }, 90);
      }
      if (v === 'review') renderReview();
      if (v === 'memo') renderMemo();
      if (v === 'stats') renderStats();
    };
  });
  $('#mToday').onclick = function () { startSession('today'); };
  $('#mAll').onclick = function () { startSession('all'); };
  $('#mWrong').onclick = function () { startSession('wrong'); };
  var _mLibWrong = $('#mLibWrong');
  if (_mLibWrong) _mLibWrong.onclick = function () { openLibWrong(); };
  $$('#lenChips .chip').forEach(function (b) {
    b.onclick = function () { S.qlen = Number(b.getAttribute('data-len')); save(); renderReview(); sfx('tap'); };
  });
  $('#mixAll').onchange = function () { S.mix = this.checked; save(); renderReview(); };
  var _mOx = $('#mOx');
  if (_mOx) _mOx.onclick = function () {
    sfx('tap');
    var row = $('#oxScopeRow');
    if (row) row.classList.toggle('hidden');
    else startOx();
  };
  var _oxRecent = $('#oxScopeRecent'), _oxMix = $('#oxScopeMix'), _oxMust = $('#oxScopeMust');
  if (_oxRecent) _oxRecent.onclick = function () { sfx('tap'); startOx(false, 'recent'); };
  if (_oxMix) _oxMix.onclick = function () { sfx('tap'); startOx(false, 'mix'); };
  if (_oxMust) _oxMust.onclick = function () { sfx('tap'); startOx(false, 'must'); };
  var _wake = $('#wakeBtn');
  if (_wake) _wake.onclick = function () { sfx('tap'); startOx(true); };
  /* 📝 오답 공식 암기장 · 📊 내 약점 한눈에 */
  /* 🎯 지텔프 D-3 안전빵 대시보드 */
  var _gtdWeak = $('#gtdWeak15');
  if (_gtdWeak) _gtdWeak.onclick = function () { gtWeak15(); };
  var _gtdMini = $('#gtdMini26');
  if (_gtdMini) _gtdMini.onclick = function () {
    sfx('tap');
    var cfg = miniCfgs().filter(function (x) { return x.id === 'gt26'; })[0];
    if (cfg) startMini(cfg);
  };
  var _gtdCheat = $('#gtdCheat');
  if (_gtdCheat) _gtdCheat.onclick = function () { openGtCheat(); };
  var _gtdBook = $('#gtdBook');
  if (_gtdBook) _gtdBook.onclick = function () { openGbook(); };
  /* 합격 기준 · 팁 보기 (기본 접힘) */
  var _gtdFold = $('#gtdFold');
  if (_gtdFold) _gtdFold.onclick = function () {
    var more = $('#gtdMore');
    var open = !!(more && more.classList.contains('hidden'));
    if (more) more.classList.toggle('hidden', !open);
    _gtdFold.setAttribute('aria-expanded', open ? 'true' : 'false');
    sfx('tap');
  };
  /* 지텔프 탭의 순경 1줄 요약 → 학습 계획 */
  var _gmRow = $('#gtMiniRow');
  if (_gmRow) _gmRow.onclick = function () { sfx('tap'); openPlanSheet(); };
  var _gtcsClose = $('#gtcsClose');
  if (_gtcsClose) _gtcsClose.onclick = function () { closeGtCheat(); };
  var _gtcsOk = $('#gtcsOk');
  if (_gtcsOk) _gtcsOk.onclick = function () { closeGtCheat(); };
  var _gtcsBook = $('#gtcsBook');
  if (_gtcsBook) _gtcsBook.onclick = function () { closeGtCheat(); openGbook(); };
  var _bookEntry = $('#bookEntry');
  if (_bookEntry) _bookEntry.onclick = function () { openGbook(); };
  var _stBookEntry = $('#stBookEntry');
  if (_stBookEntry) _stBookEntry.onclick = function () { openGbook(); };
  var _gbClose = $('#gbClose');
  if (_gbClose) _gbClose.onclick = function () { closeGbook(); };
  var _gbAddOpen = $('#gbAddOpen');
  if (_gbAddOpen) _gbAddOpen.onclick = function () { sfx('tap'); gbToggleForm(); };
  var _gbCancel = $('#gbCancel');
  if (_gbCancel) _gbCancel.onclick = function () { sfx('tap'); gbToggleForm(false); };
  var _gbFormEl = $('#gbForm');
  if (_gbFormEl) _gbFormEl.onsubmit = function (e) { e.preventDefault(); gbSaveForm(); };
  var _gbUndoBtn = $('#gbUndoBtn');
  if (_gbUndoBtn) _gbUndoBtn.onclick = function () { gbUndo(); };
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    var g = $('#gbook');
    if (g && !g.classList.contains('hidden')) closeGbook();
  });
  /* 오늘 루틴 타이머 */
  FOCUS.left = focusSecs();
  $$('.rt-len').forEach(function (b) {
    b.onclick = function () { sfx('tap'); focusSetLen(Number(b.getAttribute('data-min'))); };
  });
  var _rtGo = $('#rtGo');
  if (_rtGo) _rtGo.onclick = function () { sfx('tap'); if (FOCUS.running) focusPause(); else focusStart(); };
  var _rtRst = $('#rtReset');
  if (_rtRst) _rtRst.onclick = function () { sfx('tap'); focusReset(); };
  /* 화면을 벗어난 동안은 순공 시간으로 세지 않는다 */
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      if (FOCUS.running && FOCUS.timer) { clearInterval(FOCUS.timer); FOCUS.timer = null; FOCUS.hidden = true; }
    } else if (FOCUS.hidden) {
      FOCUS.hidden = false;
      if (FOCUS.running) { FOCUS.last = Date.now(); FOCUS.timer = setInterval(focusTick, 500); }
    }
  });
  var _gbSet = $('#gbSet');
  if (_gbSet) _gbSet.onclick = function () { sfx('tap'); openGoalSheet(); };
  var _gbBar = $('#goalBar');
  if (_gbBar) _gbBar.onclick = function (e) { if (e.target && (e.target.id === 'gbSet' || (e.target.closest && e.target.closest('#wakeBtn')))) return; sfx('tap'); openGoalSheet(); };
  var _oxClose = $('#oxClose');
  if (_oxClose) _oxClose.onclick = function () { sfx('tap'); closeOx(); renderAll(); };  
  window.addEventListener('resize', function () { syncTopHeight(); });
  window.addEventListener('load', function () { syncTopHeight(); });
  $('#qClose').onclick = function () {
    if (MINI) { closeMini(); renderAll(); return; }
    closeQuiz(); renderAll();
  };
  /* 화면 맨 아래 2분할 이전/다음 (1줄 OX와 같은 자리) */
  function goFootNext() {
    if (MINI && !MINI.over) { miniGo(1); return; }
    if (!QS || QS.finished || QS.speed) return;
    /* 12/25 (재검토 2/2 TOP 11): 답하기 전엔 '건너뛰기 →'. 눌러도 바로 넘어가지 않고 한 번 더 눌러야 넘어간다(2.5초 안) */
    if (!QS.locked) {
      var nowSkip = Date.now();
      if (!(QS._skipArm && nowSkip - QS._skipArm < 2500)) {
        QS._skipArm = nowSkip;
        toast('아직 안 풀었어요 · 한 번 더 누르면 건너뜁니다');
        return;
      }
    }
    QS._skipArm = 0;
    if (QS.i + 1 >= QS.items.length) {
      if (!QS.finished && addRetryRound()) { clearTimeout(QS._t); $('#qFb').classList.add('hidden'); QS.i++; renderQ(); sfx('tap'); return; }
      if (!QS.finished) finish();
      return;
    }
    goNext();
  }
  if ($('#qNext2')) $('#qNext2').onclick = goFootNext;
  if ($('#qPrev2')) $('#qPrev2').onclick = goPrev;
  /* 👆 문제 풀기 화면도 좌우로 밀면 이전·다음 — 자료실·1줄 OX와 같은 손동작 (v7.1, 피클 12/08)
     · 아래 ← 이전 / 다음 → 버튼을 눌러 주는 것과 똑같다 (안 푼 문제를 건너뛰는 것도 버튼과 같다)
     · 마지막 문제에서 왼쪽으로 밀면 넘어가지 않는다 — 실수로 밀어 세션이 끝나거나 재도전으로 넘어가지 않게
     · 스피드 퀴즈 · 미니 모의고사 · 결과 화면에서는 꺼 둔다 */
  bindSwipeNav($('#quiz'), function () {
    return !!QS && !QS.finished && !QS.speed && !(MINI && !MINI.over) && !$('#quiz').classList.contains('hidden');
  }, '#qPrev2', '#qNext2', '#qBody', function (next) {
    if (!next || (QS && QS.i + 1 < QS.items.length)) return true;
    toast('마지막 문제예요 · 끝내려면 아래 버튼을 눌러 주세요');
    return false;
  });
  var _fbNext = $('#fbNext'); if (_fbNext) _fbNext.onclick = nextQ;
  var _fbMarkBtn = $('#fbMark'); if (_fbMarkBtn) _fbMarkBtn.onclick = toggleFbMark;
  var _fbPrev = $('#fbPrev'); if (_fbPrev) _fbPrev.onclick = goPrev;
  var _qPrev = $('#qPrev'); if (_qPrev) _qPrev.onclick = goPrev;
  var _qNext = $('#qNext'); if (_qNext) _qNext.onclick = goNext;
  $('#stWrongGo').onclick = function () { startSession('wrong'); };
  $('#sheet').addEventListener('click', closeSheetIfBg);
  if ($('#reset')) $('#reset').onclick = function () {
    if (!confirm('학습 기록(진도·P·스트릭·오답)을 모두 지울까요?')) return;
    S = {
      xp: 0, streak: { n: 0, last: '', best: 0 }, checked: {}, wrong: {}, ans: 0, ok: 0,
      muted: S.muted, subj: S.subj, course: {}, qlen: 10, mix: false, days: {},
      dday: DTARGET, ddayNote: '예상일', unit: {}, node: {}, qok: {}, gpSeeded: true, goal: { xp: 50, q: 10 },
      planLog: {}, planSubj: 'done', xpSpent: 0, shields: {}, cards: {}, gpLast: {}, bossWins: 0,
      dayGoal: S.dayGoal || 30, oxBest: 0, oxRuns: 0, gbook: S.gbook,
      routine: { d: todayStr(), w: 0, p: 0, o: 0 }, focus: { d: todayStr(), s: 0, len: 25 }
    };
    FOCUS.left = 25 * 60; FOCUS.running = false;
    clearInterval(FOCUS.timer); FOCUS.timer = null;
    scopeCache = null;
    CF.deck = []; BQ = null;
    D.subjects.forEach(function (s) { S.course[s.id] = s.defaultCourse || s.courses[0].id; });
    save(); $('#path')._scrolled = false; renderAll(); toast('초기화했어요');
  };
  var _legendBtn = $('#legendBtn');
  if (_legendBtn) _legendBtn.onclick = function () { sfx('tap'); openLegendSheet(); };
  var _stGoal = $('#stGoalBtn');
  if (_stGoal) _stGoal.onclick = function () { sfx('tap'); openGoalSheet(); };
  $('#installTip').onclick = function () {
    toast('사파리 하단 공유(⬆️) → "홈 화면에 추가"');
  };
  /* 💾 기록 탭 상단 백업/복원 — 학습 계획표 시트 안의 버튼과 같은 기능 */
  var _stBackup = $('#stBackup');
  if (_stBackup) _stBackup.onclick = function () { sfx('tap'); exportState(); };
  var _stRestore = $('#stRestore');
  if (_stRestore) _stRestore.onclick = function () { sfx('tap'); var f = $('#stFile'); if (f) f.click(); };
  var _stFile = $('#stFile');
  if (_stFile) _stFile.onchange = function () { if (this.files && this.files[0]) importState(this.files[0]); this.value = ''; };
  renderBackupNote();
  backupNag();
  umInit();   /* v7.3.89 🖍 내가 칠하는 표시 */

  /* ---------- 새 기능 바인딩 ---------- */
  var _libBtn = $('#libBtn');
  if (_libBtn) _libBtn.onclick = function () { sfx('tap'); MEMO.seg = 'lib'; openMemo('lib'); };
  $$('#memoSeg .seg-b').forEach(function (b) {
    b.onclick = function () { sfx('tap'); MEMO.seg = b.getAttribute('data-seg'); CF.flipped = false; renderMemo(); };
  });
  var _fcard = $('#fcard');
  if (_fcard) {
    /* 12/22: 카드는 <div role=button>. iOS Safari에서 <button> 안의 overflow 스크롤이 막히던 문제를
       고치면서, 스크롤 드래그(손가락 이동 10px 초과) 뒤에는 카드가 뒤집히지 않게 막고
       단순 탭·키보드 Enter/Space만 뒤집는다 */
    var _fcDown = null, _fcMoved = false, _fcBlockClick = false, _fcTouchY = null, _fcTouchX = null, _fcTouchMoved = false;
    _fcard.addEventListener('pointerdown', function (e) {
      _fcDown = { x: e.clientX, y: e.clientY }; _fcMoved = false;
    });
    _fcard.addEventListener('pointermove', function (e) {
      if (!_fcDown) return;
      if (Math.abs(e.clientX - _fcDown.x) > 10 || Math.abs(e.clientY - _fcDown.y) > 10) _fcMoved = true;
    });
    _fcard.addEventListener('pointerup', function (e) {
      if (!_fcDown) return;
      if (_fcMoved || Math.abs(e.clientX - _fcDown.x) > 10 || Math.abs(e.clientY - _fcDown.y) > 10) {
        _fcBlockClick = true;
        setTimeout(function () { _fcBlockClick = false; }, 400);
      }
      _fcDown = null;
    });
    _fcard.addEventListener('pointercancel', function () {
      _fcDown = null; _fcMoved = true; _fcBlockClick = true;
      setTimeout(function () { _fcBlockClick = false; }, 400);
    });
    /* 구형 iOS용 터치 보강 — 터치가 움직였으면 탭이 아니다 */
    _fcard.addEventListener('touchstart', function (e) {
      if (e.touches && e.touches.length === 1) { _fcTouchX = e.touches[0].clientX; _fcTouchY = e.touches[0].clientY; _fcTouchMoved = false; }
    }, { passive: true });
    _fcard.addEventListener('touchmove', function (e) {
      if (_fcTouchX == null || !e.touches || !e.touches.length) return;
      if (Math.abs(e.touches[0].clientX - _fcTouchX) > 10 || Math.abs(e.touches[0].clientY - _fcTouchY) > 10) _fcTouchMoved = true;
    }, { passive: true });
    _fcard.addEventListener('touchend', function () {
      if (_fcTouchMoved) {
        _fcBlockClick = true;
        setTimeout(function () { _fcBlockClick = false; }, 400);
      }
      _fcTouchX = null; _fcTouchY = null;
    });
    _fcard.addEventListener('click', function () {
      if (_fcBlockClick || _fcMoved || _fcTouchMoved) { _fcBlockClick = false; _fcMoved = false; _fcTouchMoved = false; return; }
      CF.flipped = !CF.flipped; sfx('tap'); cfPaint();
    });
    _fcard.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
        e.preventDefault();
        CF.flipped = !CF.flipped; sfx('tap'); cfPaint();
      }
    });
  }
  var _fcKnown = $('#fcKnown');
  if (_fcKnown) _fcKnown.onclick = function () { cfAnswer(true); };
  var _fcHard = $('#fcHard');
  if (_fcHard) _fcHard.onclick = function () { cfAnswer(false); };
  var _cfRestart = $('#cfRestart');
  if (_cfRestart) _cfRestart.onclick = function () { sfx('tap'); CF.deck = []; cfStart(); toast('새 순서로 다시 시작해요'); };
  var _goBlank = $('#goBlank');
  if (_goBlank) _goBlank.onclick = function () { sfx('tap'); startBlank(); };
  var _shieldBar = $('#shieldBar');
  if (_shieldBar) _shieldBar.onclick = function () { buyShield(); };
  var _bClose = $('#bClose');
  if (_bClose) _bClose.onclick = function () { closeBlank(); renderAll(); };
  /* 미니 모의고사 · 2026년 2차 기출 · 키워드 검색 진입 */
  var _mMini = $('#mMini');
  if (_mMini) _mMini.onclick = function () { sfx('tap'); openMiniSheet(); };
  var _mRange = $('#mRange');
  if (_mRange) _mRange.onclick = function () { sfx('tap'); openRangeSheet(); };
  var _mExam = $('#mExamBank');
  if (_mExam) _mExam.onclick = function () { sfx('tap'); openExamBankSheet(); };
  var _sBtn = $('#searchBtn');
  if (_sBtn) _sBtn.onclick = function () { sfx('tap'); openSearch(); };
  $$('[data-search]').forEach(function (b) { b.onclick = function () { sfx('tap'); openSearch(); }; });
  var _sClose = $('#sClose');
  if (_sClose) _sClose.onclick = function () { closeSearch(); };
  var _sInput = $('#sInput');
  if (_sInput) {
    _sInput.addEventListener('input', function () {
      clearTimeout(SEARCH.t);
      var v = this.value;
      SEARCH.t = setTimeout(function () { renderSearch(v); }, 110);
    });
    _sInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); renderSearch(this.value); }
      if (e.key === 'Escape') { closeSearch(); }
    });
  }
  $$('#sTabs [data-f]').forEach(function (b) {
    b.onclick = function () {
      SEARCH.f = b.getAttribute('data-f');
      $$('#sTabs [data-f]').forEach(function (x) { x.classList.toggle('on', x === b); });
      renderSearch(); sfx('tap');
    };
  });
  window.addEventListener('resize', function () {
    if (!$('#view-stage').classList.contains('hidden')) renderStage();
  });


  /* ---------- 📂 미래인재경찰 자료실 (구글 드라이브 jinleeda1) ---------- */
  var LIB = [
    { sub: "공통 · 2026년 2차 기출 (헌법 제외)", rows: [
      { t: "2026년 2차 순경 문제", k: "기출", s: "헌법 1~20번 제거본 · 형사법 40 · 경찰학 40 · 범죄학 20", u: "https://drive.google.com/file/d/1pQhCmGnsticR4aYVTyJdHy4cG0_4rTNS/view" },
      { t: "2026년 2차 순경 가답안", k: "가답안", s: "헌법 열 제거본 · 형사법·경찰학·범죄학 정답", u: "https://drive.google.com/file/d/1bgG4O5g80qD-kbj4p7MxS6FoezSvqjaU/view" },
      { t: "2026년 2차 채용시험 해설지", k: "해설", s: "장정훈 경찰학 40문항 해설 (미래인재 자료실)", u: "https://drive.google.com/file/d/14xVzfFLogc8q0z3ARmtp8bzBgMye3Azf/view" },
    ] },
    { sub: "범죄학 · 박상민", rows: [
      { t: "1강 보충자료 01", k: "문제+해설", s: "26.11.12 · 박상민 범죄학 기본이론 1강", u: "https://drive.google.com/file/d/1WnoUATIwOrAXde-lKQ-lh6KApwA41MvS/view" },
      { t: "범죄학 일반", k: "문제", s: "초시생존 범죄학 일반론", u: "https://drive.google.com/file/d/1CPtZvY_FFZ43O5MJ8Ygrz3DLPDoKNjGe/view" },
      { t: "범죄학 일반", k: "해설", s: "초시생존 범죄학 일반론", u: "https://drive.google.com/file/d/1nWRJ-XL9nVJDMx9sj7AVXVGHYQBdOmYt/view" },
    ] },
    { sub: "형사법 · 신광은 초시생 기초다지기", rows: [
      { t: "각론", k: "문제", s: "신광은 초시생 기초다지기", u: "https://drive.google.com/file/d/1Nmje3RTBa7tikMel4k95rTvQFyaplTqC/view" },
      { t: "각론", k: "해설", s: "신광은 초시생 기초다지기", u: "https://drive.google.com/file/d/1qHuqa5inrYdCuonDc_dSmQlHVn8cc0Dr/view" },
      { t: "수사", k: "문제", s: "신광은 초시생 기초다지기", u: "https://drive.google.com/file/d/1DVYva1VgTArolrpe_7oeKeFQen4-ehuS/view" },
      { t: "수사", k: "해설", s: "신광은 초시생 기초다지기", u: "https://drive.google.com/file/d/1aAkstnzu1pvZcRVBtycIr83cuupcoJ-Q/view" },
      { t: "증거", k: "문제", s: "신광은 초시생 기초다지기", u: "https://drive.google.com/file/d/1RSC2dHtYuexYQ7K86ZNGmEoHYs-S-PSB/view" },
      { t: "증거", k: "해설", s: "신광은 초시생 기초다지기", u: "https://drive.google.com/file/d/1KHMy9osqJ66-_acFGfkj0SPkTakEa_Sj/view" },
      { t: "총론", k: "문제", s: "신광은 초시생 기초다지기", u: "https://drive.google.com/file/d/1gCkIXUjctQo0aS4PTEk1s_I7oDKhl0X/view" },
      { t: "총론", k: "해설", s: "신광은 초시생 기초다지기", u: "https://drive.google.com/file/d/1yIdhn2tB9dks8w_6Tqs9XOGa1nLlxMIZ/view" },
    ] },
    { sub: "경찰학 · 장정훈 초시생 기초다지기", rows: [
      { t: "경찰학의 기초이론", k: "문제", s: "장정훈 초시생 기초다지기", u: "https://drive.google.com/file/d/1Ah90hszEWxQeDv_NlWhAdq-Lof6XRqsM/view" },
      { t: "경찰학의 기초이론", k: "해설", s: "장정훈 초시생 기초다지기", u: "https://drive.google.com/file/d/1xVtaZsOkVJ-PnusRhKqudZgGZqQQhASZ/view" },
      { t: "경찰행정법", k: "문제", s: "장정훈 초시생 기초다지기", u: "https://drive.google.com/file/d/1Cj3-FzbtESgLyIUWrZhnbTPLXoHaF9bF/view" },
      { t: "경찰행정법", k: "해설", s: "장정훈 초시생 기초다지기", u: "https://drive.google.com/file/d/1ERVvHflVHrQh5KJ_cEm9LI5Z4augHZQT/view" },
      { t: "경찰행정학", k: "문제", s: "장정훈 초시생 기초다지기", u: "https://drive.google.com/file/d/18PyPuXb3_pMICOlHxRouOEa-aN7wuV2p/view" },
      { t: "경찰행정학", k: "해설", s: "장정훈 초시생 기초다지기", u: "https://drive.google.com/file/d/1tgjCGtqyVlA2dWWIqcbBLggRlwFQbsV3/view" },
      { t: "분야별 경찰활동", k: "문제", s: "장정훈 초시생 기초다지기", u: "https://drive.google.com/file/d/1rcmktHAaTTaBpuZQwEsVQxo_rbNjMXMm/view" },
      { t: "분야별 경찰활동", k: "해설", s: "장정훈 초시생 기초다지기", u: "https://drive.google.com/file/d/1VDBFCCyj5_EXd1ZMJ8xsYJZspOiyYq5-/view" },
      { t: "한국경찰의 역사와 비교경찰", k: "문제", s: "장정훈 초시생 기초다지기", u: "https://drive.google.com/file/d/1djNOYxe7ANZzZ7NMk9rNL_xvDvzpBXlO/view" },
      { t: "한국경찰의 역사와 비교경찰", k: "해설", s: "장정훈 초시생 기초다지기", u: "https://drive.google.com/file/d/1gl_-Bg1lBmbOpFyfqwHebQtbbXXcFs7a/view" },
    ] },
    { sub: "경찰학 · 장정훈 기출총정리", rows: [
      { t: "기출 모의고사 01회", k: "문제", s: "26.11.10 · 경찰학 기출 모의고사 01회(문제)", u: "https://drive.google.com/file/d/1pXms9WUmNRguM5jGIHw_36q6on2l9ALD/view" },
      { t: "기출 모의고사 02회", k: "문제", s: "26.11.16 · 경찰학 기출 모의고사 02회(문제)", u: "https://drive.google.com/file/d/1VoJNo2aZwhLLHjLqbY5rK-5DLAyMlunR/view" },
      { t: "기출 모의고사 03회", k: "문제", s: "26.11.17 · 경찰학 기출 모의고사 03회(문제)", u: "https://drive.google.com/file/d/1tAj16YYyMzdveQFlYDoSV5DI1M75HQMK/view" },
      { t: "제76기 경위공채 해설지", k: "해설", s: "26.11.09 · 경찰학 제76기 경위공채 해설지", u: "https://drive.google.com/file/d/17Iu1RtBMFKZxjiCptiqv1tYgQBg2D45F/view" },
      { t: "기출 모의고사 01회", k: "해설", s: "26.11.10 · 경찰학 기출 모의고사 01회(해설)", u: "https://drive.google.com/file/d/1LuKAprsqa-5TLkjgIPmPjYQsV19Nxctg/view" },
      { t: "기출 모의고사 02회", k: "해설", s: "26.11.16 · 경찰학 기출 모의고사 02회(해설)", u: "https://drive.google.com/file/d/1Njhy2DwvUHndb8KZYoSaf-uFf63l6z5x/view" },
      { t: "기출 모의고사 03회", k: "해설", s: "26.11.17 · 경찰학 기출 모의고사 03회(해설)", u: "https://drive.google.com/file/d/1mUBuiHsD1XtoR4VXD8l1cItrpNm5Adz3/view" },
      { t: "2026 최신기출문제집(추록)(구판)", k: "추록", s: "2026 최신기출문제집(추록)(구판)", u: "https://drive.google.com/file/d/1rNEja0HSvdWOBg330b57RFmNT1ldYCtD/view" },
      { t: "2027 최신기출문제집(추록)", k: "추록", s: "26.11.09 · 경찰학 2027 최신기출문제집(추록)", u: "https://drive.google.com/file/d/1WjYaLOt91-F9QGfxWu05zyy57M1fO8LH/view" },
      { t: "기출 총정리 추가자료", k: "추록", s: "26.11.16 · 경찰학 기출 총정리 추가자료", u: "https://drive.google.com/file/d/1sy4nA8wVzwM_47Z8ZD0w42248dCZenZG/view" },
      { t: "네친구 추가추록과 기출추록", k: "추록", s: "26.11.16 · 경찰학 네친구 추가추록과 기출추록", u: "https://drive.google.com/file/d/1fEpC8mT0ur41JYG9ow715XN2znyfN-nx/view" },
      { t: "기출총정리 수업자료", k: "기출", s: "26.11.10 · 경찰학 기출총정리 수업자료", u: "https://drive.google.com/file/d/1rQkc9aOb-tjMJ6jhxBjT9bTvdCFI3DVc/view" },
    ] },
    { sub: "경찰학 · 장정훈 올인원 9~11월", rows: [
      { t: "26년 2차 공채시험 등 문제", k: "문제", s: "26.11.13 · 경찰학 26년 2차 공채시험 등 문제", u: "https://drive.google.com/file/d/14tiAqRiGGNdxAKnHLWN9LaFIQbELu3J3/view" },
      { t: "모의고사 01회", k: "문제", s: "26.10.01 · 경찰학 올인원 모의고사 01회(문제)", u: "https://drive.google.com/file/d/1L0P2kq2NWsbMfXg8mhr_29C1lYocTny6/view" },
      { t: "모의고사 02회", k: "문제", s: "26.10.10 · 경찰학 올인원 모의고사 02회(문제)", u: "https://drive.google.com/file/d/1gYjbzda3TZP1dNn79DMRs3k0v5tR4t_u/view" },
      { t: "모의고사 03회", k: "문제", s: "26.10.23 · 경찰학 올인원 모의고사 03회(문제)", u: "https://drive.google.com/file/d/1P-Gk6-lUP8cM-3xkmkpPX1zoXxO_hZ-X/view" },
      { t: "모의고사 01회", k: "해설", s: "26.10.01 · 경찰학 올인원 모의고사 01회(해설)", u: "https://drive.google.com/file/d/1du9cW4Qb0zUHjgz3BkEalDRk8sgOz47A/view" },
      { t: "모의고사 02회", k: "해설", s: "26.10.10 · 경찰학 올인원 모의고사 02회(해설)", u: "https://drive.google.com/file/d/1dTYvqBdR0Tb-E5okT7KGQMcwyLzAnpRr/view" },
      { t: "모의고사 03회", k: "해설", s: "26.10.23 · 경찰학 올인원 모의고사 03회(해설)", u: "https://drive.google.com/file/d/1KvuyZ-pEjCKjl915Wl-97MPuK9HZlXNu/view" },
      { t: "OX 01회", k: "OX", s: "26.09.10 · 올인원 OX 복습자료 01회", u: "https://drive.google.com/file/d/1cRwcbtQEEW1q4_KvGML9C5O3JYA8OY9r/view" },
      { t: "OX 02회", k: "OX", s: "26.09.11 · 경찰학 올인원 OX 복습자료 02회", u: "https://drive.google.com/file/d/1VHIOVHtFnR9xYu8WjTY4s2ft_KUGNsBi/view" },
      { t: "OX 03회", k: "OX", s: "26.09.17 · 올인원 OX 복습자료 03회", u: "https://drive.google.com/file/d/1wIozMMa1YWGVqhsAPoL26h819UdoeK1b/view" },
      { t: "OX 04회", k: "OX", s: "26.09.18 · 경찰학 올인원 OX 복습자료 04회", u: "https://drive.google.com/file/d/1OjwHlohWT9K_Ac5pqiPwXLFBHio7plTr/view" },
      { t: "OX 05회", k: "OX", s: "26.10.01 · 경찰학 올인원 OX 복습자료 05회", u: "https://drive.google.com/file/d/1ThKNn-QJZN7AJJCCtxzkRM2jlhf66zp1/view" },
      { t: "OX 06회", k: "OX", s: "26.10.02 · 경찰학 올인원 OX 복습자료 06회", u: "https://drive.google.com/file/d/1oTdZU1qw8_zzrhrhV_075kapadPfBati/view" },
      { t: "OX 07회", k: "OX", s: "26.10.03 · 경찰학 올인원 OX 복습자료 07회", u: "https://drive.google.com/file/d/1AAUQXgINFdp7BwzTbCxPdhB95hdvwC1S/view" },
      { t: "OX 08회", k: "OX", s: "26.10.08 · 올인원 OX 복습자료 08회", u: "https://drive.google.com/file/d/13IvlwNVAmlFOAFpHXk6FtMQi42MMNded/view" },
      { t: "OX 09회", k: "OX", s: "26.10.09 · 올인원 OX 복습자료 09회", u: "https://drive.google.com/file/d/1CpdNVwzn5fq50GHlioNi3MJkfipk17PM/view" },
      { t: "OX 10회", k: "OX", s: "26.10.10 · 올인원 OX 복습자료 10회", u: "https://drive.google.com/file/d/1l-WmEXyDWiUquvGW9yjYi_9_7AvuFyUK/view" },
      { t: "OX 11회", k: "OX", s: "26.10.12 · 올인원 OX 복습자료 11회", u: "https://drive.google.com/file/d/1IlKZr-5FS_oAlpTv4Vgembs84lu_I2Au/view" },
      { t: "OX 12회", k: "OX", s: "26.10.13 · 올인원 OX 복습자료 12회", u: "https://drive.google.com/file/d/1-I1k2wNM_FcWhuLPqhMVeRcyQkEdpd02/view" },
      { t: "OX 13회", k: "OX", s: "26.10.22 · 경찰학 올인원 OX 복습자료 13회", u: "https://drive.google.com/file/d/1ejRLQ8-xUvdB3WuZb_jJtFxuzf0IWM1x/view" },
      { t: "OX 14회", k: "OX", s: "26.10.23 · 경찰학 올인원 OX 복습자료 14회", u: "https://drive.google.com/file/d/1DO0qy2R0BGPyvHCLJv_-4C4mZmFhjZuU/view" },
      { t: "OX 15회", k: "OX", s: "26.10.29 · 올인원 OX 복습자료 15회", u: "https://drive.google.com/file/d/16STY-51VStB-3OdKxmNea2iaCLK7Q8W_/view" },
      { t: "OX 16회", k: "OX", s: "26.10.30 · 경찰학 올인원 OX 복습자료 16회", u: "https://drive.google.com/file/d/1AGtJUIv9M3QdmWQGLzI4gzQqbwp38Ao8/view" },
      { t: "OX 17회", k: "OX", s: "26.11.12 · 경찰학 올인원 OX 복습자료 17회", u: "https://drive.google.com/file/d/1V2Jo-kZCAz2wq6jVe3aB0C35CwvARXKK/view" },
      { t: "OX 18회", k: "OX", s: "26.11.13 · 경찰학 올인원 OX 복습자료 18회", u: "https://drive.google.com/file/d/1JAKxoVu-jvsz7QCGKWl9GfaRn9CLdgTY/view" },
      { t: "빈칸자료 01회", k: "빈칸", s: "26.09.11 · 경찰학 올인원 빈칸자료 01회", u: "https://drive.google.com/file/d/1-VbGPnxNl2bE-aTf6FndGU1mHKe5okGV/view" },
      { t: "빈칸자료 02회", k: "빈칸", s: "26.09.17 · 올인원 빈칸자료 02회", u: "https://drive.google.com/file/d/14G6fMNncZbiHh9fTzwHeyAW1bav8M5ir/view" },
      { t: "빈칸자료 03회", k: "빈칸", s: "26.09.18 · 경찰학 올인원 빈칸자료 03회", u: "https://drive.google.com/file/d/1Vk6erLiOrIxaQui02HHEsQUsuELKGfkq/view" },
      { t: "빈칸자료 04회", k: "빈칸", s: "26.10.01 · 경찰학 올인원 빈칸자료 04회", u: "https://drive.google.com/file/d/1ViPwbaBbximHHXhLGCrMzGv_H_AHBc3B/view" },
      { t: "빈칸자료 05회", k: "빈칸", s: "26.10.02 · 경찰학 올인원 빈칸자료 05회", u: "https://drive.google.com/file/d/1rqak0n1GMMfJ4lzSDR9a15hoLXmTOxAs/view" },
      { t: "빈칸자료 06회", k: "빈칸", s: "26.10.03 · 경찰학 올인원 빈칸자료 06회", u: "https://drive.google.com/file/d/12ExPIRmCQshuPDH-30NTQ0nHreUZIbJp/view" },
      { t: "빈칸자료 07회", k: "빈칸", s: "26.10.08 · 올인원 빈칸자료 07회", u: "https://drive.google.com/file/d/14eI9HZ2Md3XBu3PXodxVMLtD3hW2bOVZ/view" },
      { t: "빈칸자료 08회", k: "빈칸", s: "26.10.09 · 올인원 빈칸자료 08회", u: "https://drive.google.com/file/d/1_b8Svdnb3gr3xKiKbaXmqEQe38FlZtwL/view" },
      { t: "빈칸자료 09회", k: "빈칸", s: "26.10.10 · 올인원 빈칸자료 09회", u: "https://drive.google.com/file/d/1_VuYQtvFp4cJuYlMjKtXskAk56q_iGBh/view" },
      { t: "빈칸자료 10회", k: "빈칸", s: "26.10.12 · 올인원 빈칸자료 10회", u: "https://drive.google.com/file/d/1NmguFNWB6niIdjx5rqFskVSCdxktk_NZ/view" },
      { t: "빈칸자료 11회", k: "빈칸", s: "26.10.13 · 올인원 빈칸자료 11회", u: "https://drive.google.com/file/d/1HUUM-ZY8X_pD9SqiGlKryYs2E-6Vx1_h/view" },
      { t: "빈칸자료 12회", k: "빈칸", s: "26.10.22 · 경찰학 올인원 빈칸자료 12회", u: "https://drive.google.com/file/d/1n6PAVR_hrf4tFBUHrJD4VpYj992Upwd3/view" },
      { t: "빈칸자료 13회", k: "빈칸", s: "26.10.23 · 경찰학 올인원 빈칸자료 13회", u: "https://drive.google.com/file/d/1kp4zdGcyusELz88pBEhPnUPZjvyBVAQE/view" },
      { t: "빈칸자료 14회", k: "빈칸", s: "26.10.29 · 올인원 빈칸자료 14회", u: "https://drive.google.com/file/d/1jmH_l5OEJLlgpL5p9NJ_GjKmN-_H6JQ1/view" },
      { t: "빈칸자료 15회", k: "빈칸", s: "26.10.30 · 경찰학 올인원 빈칸자료 15회", u: "https://drive.google.com/file/d/14QwpFXWbcrgUGXdBdMY-h82N2L7Azt1A/view" },
      { t: "빈칸자료 16회", k: "빈칸", s: "26.10.30 · 경찰학 올인원 빈칸자료 16회", u: "https://drive.google.com/file/d/1wKCZWFIXiSfDJPgx01pjXut8hWC4Ked4/view" },
      { t: "빈칸자료 17회", k: "빈칸", s: "26.11.13 · 경찰학 올인원 빈칸자료 17회", u: "https://drive.google.com/file/d/1ikTVCEas2vhkgOHYWcaAzb4lkFBuMaim/view" },
      { t: "개정사항", k: "추록", s: "26.10.22 · 경찰학 올인원 개정사항", u: "https://drive.google.com/file/d/1W7t45eKC52Oi_i2E05k__RGSaJbAidyP/view" },
      { t: "2027 경찰학[기본서] 추록", k: "추록", s: "26.11.12 · 경찰학 2027 경찰학[기본서] 추록", u: "https://drive.google.com/file/d/1GhKbVpQfvdaNJJGOkESEP1KlHtQq82Mt/view" },
      { t: "암기자료", k: "암기", s: "26.09.17 · 올인원 암기자료", u: "https://drive.google.com/file/d/1DZ6wl_KREk7E2RAJ9HRzNWZcUw7IcdkQ/view" },
      { t: "암기자료", k: "암기", s: "26.09.18 · 경찰학 올인원 암기자료", u: "https://drive.google.com/file/d/1sKZplaikmu5qZFv8V8IoY0V-1J9Gur7P/view" },
    ] },
    { sub: "경찰학 · 장정훈 올인원 7~8월", rows: [
      { t: "모의고사 05회", k: "문제", s: "26.07.20 · 경찰학 올인원 모의고사 05회(문제)", u: "https://drive.google.com/file/d/1SF1rBXJSwMlya5t-tO81Dcce2Qh5EV_t/view" },
      { t: "모의고사 06회", k: "문제", s: "26.08.03 · 경찰학 올인원 모의고사 06회(문제)", u: "https://drive.google.com/file/d/149b0CvDZtTN66V7UV-mOLIyWpyZfT479/view" },
      { t: "모의고사 07회", k: "문제", s: "26.08.17 · 경찰학 올인원 모의고사 07회(문제)", u: "https://drive.google.com/file/d/1Tb_9i5f0x8LtuqRvayGWv8_JMYDmTvxj/view" },
      { t: "모의고사 05회", k: "해설", s: "26.07.20 · 경찰학 올인원 모의고사 05회(해설)", u: "https://drive.google.com/file/d/1-D1STrMPVICo3mkKp0ul1NjPV4fJ0L_D/view" },
      { t: "모의고사 06회", k: "해설", s: "26.08.03 · 경찰학 올인원 모의고사 06회(해설)", u: "https://drive.google.com/file/d/1R9d5sN69rsAJ2Yhkh0bgHX0_tE7NzAvi/view" },
      { t: "모의고사 07회", k: "해설", s: "26.08.17 · 경찰학 올인원 모의고사 07회(해설)", u: "https://drive.google.com/file/d/14uL5-Ab1YSjPQKG140Go-xNSLwLOBgsw/view" },
      { t: "OX 19회", k: "OX", s: "26.07.13 · 경찰학 올인원 OX 복습자료 19회", u: "https://drive.google.com/file/d/1e7JC74FX9sGvWRbZLNLgiATbLX3RZbES/view" },
      { t: "OX 20회", k: "OX", s: "26.07.15 · 올인원 OX 복습자료 20회", u: "https://drive.google.com/file/d/1lNcWPYITqaTPtuH_TpCZpIkfqpRN9nqd/view" },
      { t: "OX 21회", k: "OX", s: "26.07.17 · 경찰학 올인원 OX 복습자료 21회", u: "https://drive.google.com/file/d/1pN-jPImFlJ3oGSQB2TClVDuC4pj9w0Yu/view" },
      { t: "OX 22회", k: "OX", s: "26.07.20 · 올인원 OX 복습자료 22회", u: "https://drive.google.com/file/d/1jAMSIvMPE2HZmfGk2LQX78iJC8dXOhdg/view" },
      { t: "OX 23회", k: "OX", s: "26.07.22 · 경찰학 올인원 OX 복습자료 23회", u: "https://drive.google.com/file/d/14sNOifJyMRq7x8WVHBwxavFO1gffIm6c/view" },
      { t: "OX 24회", k: "OX", s: "26.07.25 · 올인원 OX 복습자료 24회", u: "https://drive.google.com/file/d/1TzMgMvWiWp6F-D6F668EPay2pmBIdgPj/view" },
      { t: "OX 25회", k: "OX", s: "26.07.27 · 경찰학 올인원 OX 복습자료 25회", u: "https://drive.google.com/file/d/1U6dUiOxn_qNbmD5cxkMVwe9OqH2IgiuC/view" },
      { t: "OX 26회", k: "OX", s: "26.07.29 · 경찰학 올인원 OX 복습자료 26회", u: "https://drive.google.com/file/d/1NyoODMNKRXpLzFCZhX1V3Z5vw2xa8lsV/view" },
      { t: "OX 27회", k: "OX", s: "26.08.03 · 올인원 OX 복습자료 27회", u: "https://drive.google.com/file/d/1lEg51K8VPRELvk21o_S2fEfM0tT6_3KS/view" },
      { t: "OX 28회", k: "OX", s: "26.08.10 · 올인원 OX 복습자료 28회", u: "https://drive.google.com/file/d/1aMJj1Rc5h0mfUmKAzT491fvHBUDg4eQq/view" },
      { t: "OX 29회", k: "OX", s: "26.08.11 · 경찰학 OX 복습자료 29회", u: "https://drive.google.com/file/d/1m3xIpTCisQyOVD8yacfUgVnqE3iVuS82/view" },
      { t: "OX 30회", k: "OX", s: "26.08.15 · 경찰학 올인원 OX 복습자료 30회", u: "https://drive.google.com/file/d/1YR94ybdd1Vh_Mne3IA6cGPSqAhX7vos3/view" },
      { t: "OX 31회", k: "OX", s: "26.08.17 · 경찰학 올인원 OX 복습자료 31회", u: "https://drive.google.com/file/d/1W82tr8V0VhnfXZCpL57NAUUYPJH4cHt4/view" },
      { t: "빈칸자료 18회", k: "빈칸", s: "26.07.13 · 경찰학 올인원 빈칸자료 18회", u: "https://drive.google.com/file/d/1tKpw9ltxTqGLXBeICvzrp-QjeJuI-plo/view" },
      { t: "빈칸자료 19회", k: "빈칸", s: "26.07.15 · 올인원 빈칸자료 19회", u: "https://drive.google.com/file/d/1XFkoCw4CQz9dQ4-7CFRa7JQnQ6xTHhdn/view" },
      { t: "빈칸자료 20회", k: "빈칸", s: "26.07.17 · 경찰학 올인원 빈칸자료 20회", u: "https://drive.google.com/file/d/1kp3x9O_jEkmxQPyKYdw8McS2IOHoa8KK/view" },
      { t: "빈칸자료 21회", k: "빈칸", s: "26.07.20 · 올인원 빈칸자료 21회", u: "https://drive.google.com/file/d/1Z0TcTvOP7-AUaEeGd0lG54KzvhSegODF/view" },
      { t: "빈칸자료 22회", k: "빈칸", s: "26.07.22 · 경찰학 올인원 빈칸자료 22회", u: "https://drive.google.com/file/d/1RuZS-tQ4bgO3mWYBTyeZWGML0xIqXwTP/view" },
      { t: "빈칸자료 23회", k: "빈칸", s: "26.07.25 · 올인원 빈칸자료 23회", u: "https://drive.google.com/file/d/1m8dze90DCTyfmZ-KummwtiY5-kkHeMX2/view" },
      { t: "빈칸자료 24회", k: "빈칸", s: "26.07.27 · 경찰학 올인원 빈칸자료 24회", u: "https://drive.google.com/file/d/1_5uncIEFcZEApdnHMUgVlw3msiCXdwgx/view" },
      { t: "빈칸자료 25회", k: "빈칸", s: "26.07.29 · 경찰학 올인원 빈칸자료 25회", u: "https://drive.google.com/file/d/1aFyBYZCF7CBL3_lcmULHVDxHdAtfvV_j/view" },
      { t: "빈칸자료 26회", k: "빈칸", s: "26.08.03 · 올인원 빈칸자료 26회", u: "https://drive.google.com/file/d/1xz8IZlaU4qdd4UVqDqU6E9UQEvM4yZUw/view" },
      { t: "빈칸자료 27회", k: "빈칸", s: "26.08.10 · 올인원 빈칸자료 27회", u: "https://drive.google.com/file/d/16b2hGLSok1TzuEC9f6UsVcFnktNZSNsw/view" },
      { t: "빈칸자료 28회", k: "빈칸", s: "26.08.11 · 경찰학 올인원 빈칸자료 28회", u: "https://drive.google.com/file/d/1oA3nbDzAaBtdWj8_iI_92umYxLuL00D_/view" },
      { t: "빈칸자료 29회", k: "빈칸", s: "26.08.15 · 경찰학 올인원 빈칸자료 29회", u: "https://drive.google.com/file/d/1VIFn7sGBVz6F-zbv1Byd-LIX-OyFlbcM/view" },
      { t: "빈칸자료 30회", k: "빈칸", s: "26.08.17 · 경찰학 올인원 빈칸자료 30회", u: "https://drive.google.com/file/d/1-SUx7m6knr1dd6gHNnTm2xeTb3y2zee7/view" },
      { t: "자료(개정법령)", k: "추록", s: "26.07.22 · 올인원 자료(개정법령)", u: "https://drive.google.com/file/d/1zzBlsxvgXIGPz5Z88r8MRU-fnwJZbrsT/view" },
    ] },
    { sub: "형사법 · 신광은 기출OX·기출총정리", rows: [
      { t: "26년 2차대비 진도별 기출 OX 강의계획서 및 진도표(총론)", k: "계획서", s: "26.03.30 · 형사법 26년 2차대비 진도별 기출 OX 강의계획서 및 진도표(총론)", u: "https://drive.google.com/file/d/1KiguoFNmOXCcIRX3mRZmnXeiEfkIQ-b-/view" },
      { t: "26년 2차대비 기출 OX 각론 진도표", k: "계획서", s: "26.05.12 · 형사법 26년 2차대비 기출 OX 각론 진도표", u: "https://drive.google.com/file/d/1Io8WX5O716Bh_zhK4vOacyhvcXu_SH3n/view" },
      { t: "기출총정리 강의계획서(총론·각론·수사증거)", k: "계획서", s: "26.11.13 · 형사법 기출총정리 강의계획서(총론·각론·수사증거)", u: "https://drive.google.com/file/d/1aeOGSfqC2CiCdgtGThBFpsu9vl9MankC/view" },
    ] },
    { sub: "형사법 · 신광은 형법총론", rows: [
      { t: "OX 총론 1회 법률주의 유추해석금지원칙", k: "문제", s: "26.09.07 · 형사법 올인원 OX 총론 1회 법률주의 유추해석금지원칙 (문제)", u: "https://drive.google.com/file/d/1v0zpxq-QVG2sFW82oCFyDmbRE3BCBoAo/view" },
      { t: "OX 총론 2회 소급효금지원칙 보호주의에의한보충", k: "문제", s: "26.09.08 · 형사법 올인원 OX 총론 2회 소급효금지원칙 보호주의에의한보충 (문제)", u: "https://drive.google.com/file/d/1U59K-W4Z_MVYtHJ7uEH34qHvNrx4Dhg4/view" },
      { t: "OX 총론 3회 소추조건, 범죄의 종류, 법인의 범죄능력", k: "문제", s: "26.09.14 · 형사법 올인원 OX 총론 3회 소추조건, 범죄의 종류, 법인의 범죄능력 (문제)", u: "https://drive.google.com/file/d/1DHhfWtX14b6P-sCfPlOoTlw0e-hijXXm/view" },
      { t: "OX 총론 4회 부작위범, 인과관계, 구성요건적고의", k: "문제", s: "26.09.14 · 형사법 올인원 OX 총론 4회 부작위범, 인과관계, 구성요건적고의 (문제)", u: "https://drive.google.com/file/d/1aO9OvhYydzVwzIgwBKGxF_LYQ7Dnp21Y/view" },
      { t: "위클리 테스트 총론 1회 형법서론 범죄의 종류", k: "문제", s: "26.09.14 · 형사법 올인원 위클리 테스트 총론 1회 형법서론 범죄의 종류 (문제)", u: "https://drive.google.com/file/d/1Im_qRQl7RG5MqdcFgwvuvqwXxQb1aKCA/view" },
      { t: "OX 총론 5회 구성요건적 고의 결과적 가중범", k: "문제", s: "26.09.15 · 형사법 올인원 OX 총론 5회 구성요건적 고의 결과적 가중범 (문제)", u: "https://drive.google.com/file/d/1S4yDYqAXNRYOoU6HEROPYB84vxVeSV8z/view" },
      { t: "OX 총론 6회 진정 결과적 가중범 피해자의 승낙", k: "문제", s: "26.09.15 · 형사법 올인원 OX 총론 6회 진정 결과적 가중범 피해자의 승낙 (문제)", u: "https://drive.google.com/file/d/1G1pIL1EPWJ794U-dz9XKFm76nj_rZoV7/view" },
      { t: "위클리 테스트 총론 2회 범죄능력 구성요건적 착오", k: "문제", s: "26.09.15 · 형사법 올인원 위클리 테스트 총론 2회 범죄능력 구성요건적 착오 (문제)", u: "https://drive.google.com/file/d/1wUEjofGd-DWfOAhVuKy0bjljChoE0ihv/view" },
      { t: "OX 총론 7회 상당성 반무의식상태설", k: "문제", s: "26.09.21 · 형사법 올인원 OX 총론 7회 상당성 반무의식상태설 (문제)", u: "https://drive.google.com/file/d/1GlqQKXMPhZMbjitLT0L46JZx-bkkeDEx/view" },
      { t: "위클리 테스트 총론 3회 과실범 피해자의 승낙", k: "문제", s: "26.09.21 · 형사법 올인원 위클리 테스트 총론 3회 과실범 피해자의 승낙 (문제)", u: "https://drive.google.com/file/d/1WnqcgkUMhU1PairNJZXRRawozhaCWdDu/view" },
      { t: "OX 총론 8회 오인에정당한이유가있는때 장애미수", k: "문제", s: "26.09.28 · 형사법 올인원 OX 총론 8회 오인에정당한이유가있는때 장애미수 (문제)", u: "https://drive.google.com/file/d/16cy_sGPbs5KAyTldS7R1zq83Jsl-lHrR/view" },
      { t: "위클리 테스트 총론 4회 정당행위~공범과 신분", k: "문제", s: "26.09.28 · 형사법 올인원 위클리 테스트 총론 4회 정당행위~공범과 신분 (문제)", u: "https://drive.google.com/file/d/1HhtJnXW2R4eoHJUqsSQYquR6Am904kiI/view" },
      { t: "OX 총론 9회 불능미수 공동의 실행행위", k: "문제", s: "26.09.29 · 형사법 올인원 OX 총론 9회 불능미수 공동의 실행행위 (문제)", u: "https://drive.google.com/file/d/1RzVtQsT318yaCJIJS1c0qqEjlSca1aYk/view" },
      { t: "OX 총론 10회 합동범과 동시범 공범과 신분", k: "문제", s: "26.10.05 · 형사법 올인원 OX 총론 10회 합동범과 동시범 공범과 신분 (문제)", u: "https://drive.google.com/file/d/1hAVz0lvSNmAou0JnPQ4DSjHE1nW89waN/view" },
      { t: "OX 총론 11회 죄수론", k: "문제", s: "26.10.06 · 형사법 올인원 OX 총론 11회 죄수론(문제)", u: "https://drive.google.com/file/d/1LCg38l5NP5NXZwFF1ZU-lVjO69ecXRwg/view" },
      { t: "OX 총론 12회 형벌론", k: "문제", s: "26.10.05 · 형사법 올인원 OX 총론 12회 형벌론 (문제)", u: "https://drive.google.com/file/d/1GQ6d3D7rBQyerr9WlpECkQvv4LPw_XJ9/view" },
      { t: "OX 총론 1회 법률주의 유추해석금지원칙", k: "정답", s: "26.09.07 · 형사법 올인원 OX 총론 1회 법률주의 유추해석금지원칙 (정답)", u: "https://drive.google.com/file/d/1U_MzWQegkyZum4N--YCQJ5MNtWpZGvZk/view" },
      { t: "OX 총론 2회 소급효금지원칙 보호주의에의한보충", k: "정답", s: "26.09.08 · 형사법 올인원 OX 총론 2회 소급효금지원칙 보호주의에의한보충 (정답)", u: "https://drive.google.com/file/d/1rfvWnV_xXPw0S60p7M-KkOtx7Pts2Fjx/view" },
      { t: "OX 총론 3회 소추조건, 범죄의 종류, 법인의 범죄능력", k: "정답", s: "26.09.14 · 형사법 올인원 OX 총론 3회 소추조건, 범죄의 종류, 법인의 범죄능력 (정답)", u: "https://drive.google.com/file/d/1dpZTZ2ch201mGsnY4qzn82pV4_vSjpeO/view" },
      { t: "OX 총론 4회 부작위범, 인과관계, 구성요건적고의", k: "정답", s: "26.09.14 · 형사법 올인원 OX 총론 4회 부작위범, 인과관계, 구성요건적고의 (정답)", u: "https://drive.google.com/file/d/1x5449MGl2dxEL449_RXviWGdSsLzsaie/view" },
      { t: "OX 총론 5회 구성요건적 고의 결과적 가중범", k: "정답", s: "26.09.15 · 형사법 올인원 OX 총론 5회 구성요건적 고의 결과적 가중범 (정답)", u: "https://drive.google.com/file/d/1HUC0PZr9UUVmQ-r2-ILHmQ7I7ZbUmoWW/view" },
      { t: "OX 총론 6회 진정 결과적 가중범 피해자의 승낙", k: "정답", s: "26.09.15 · 형사법 올인원 OX 총론 6회 진정 결과적 가중범 피해자의 승낙 (정답)", u: "https://drive.google.com/file/d/1NCaLLXS3SUjFgh2OFNsq45mzuIPJNW_A/view" },
      { t: "OX 총론 7회 상당성 반무의식상태설", k: "정답", s: "26.09.21 · 형사법 올인원 OX 총론 7회 상당성 반무의식상태설 (정답)", u: "https://drive.google.com/file/d/1DnbN3RW_oLiesqGF9LCFxjxc0_qzx_Kg/view" },
      { t: "OX 총론 8회 오인에정당한이유가있는때 장애미수", k: "정답", s: "26.09.28 · 형사법 올인원 OX 총론 8회 오인에정당한이유가있는때 장애미수 (정답)", u: "https://drive.google.com/file/d/1feMji0TK-d_l2AqigfuQ-slVoqQMjmGt/view" },
      { t: "OX 총론 9회 불능미수 공동의 실행행위", k: "정답", s: "26.09.29 · 형사법 올인원 OX 총론 9회 불능미수 공동의 실행행위 (정답)", u: "https://drive.google.com/file/d/1SjP3ttR-QWw0RaikBFHTvUGLc22nGfe-/view" },
      { t: "OX 총론 10회 합동범과 동시범 공범과 신분", k: "정답", s: "26.10.05 · 형사법 올인원 OX 총론 10회 합동범과 동시범 공범과 신분 (정답)", u: "https://drive.google.com/file/d/1zNqS1RAdBeJOZfq8Kc1_JjxSeF7Qm5fi/view" },
      { t: "위클리 테스트 총론 1회 형법서론 범죄의 종류", k: "해설", s: "26.09.14 · 형사법 올인원 위클리 테스트 총론 1회 형법서론 범죄의 종류 (해설)", u: "https://drive.google.com/file/d/1KljpdXKR8gVCd1ID-JFQf5x63VPEDWtw/view" },
      { t: "위클리 테스트 총론 2회 범죄능력 구성요건적 착오", k: "해설", s: "26.09.15 · 형사법 올인원 위클리 테스트 총론 2회 범죄능력 구성요건적 착오 (해설)", u: "https://drive.google.com/file/d/18QORBZN10oinnwgdfYw_JdyCJ5Js62U_/view" },
      { t: "위클리 테스트 총론 3회 과실범 피해자의 승낙", k: "해설", s: "26.09.21 · 형사법 올인원 위클리 테스트 총론 3회 과실범 피해자의 승낙 (해설)", u: "https://drive.google.com/file/d/1FVrSo22LtHKsMk5MOcUsLRH-h6VwQosL/view" },
      { t: "위클리 테스트 총론 4회 정당행위~공범과 신분", k: "해설", s: "26.09.28 · 형사법 올인원 위클리 테스트 총론 4회 정당행위~공범과 신분 (해설)", u: "https://drive.google.com/file/d/1VUra8UpDuoCHuqM6Y7Pl8iOYb7uZy00U/view" },
      { t: "OX 총론 11회 죄수론", k: "해설", s: "26.10.06 · 형사법 올인원 OX 총론 11회 죄수론(해설)", u: "https://drive.google.com/file/d/1-B_zCobltN3DmX93ZpC4BPxGRRferVj7/view" },
      { t: "OX 총론 12회 형벌론", k: "해설", s: "26.10.05 · 형사법 올인원 OX 총론 12회 형벌론 (해설)", u: "https://drive.google.com/file/d/13eZ-jbFcP3tcgNveEjJ63GobRnnmvBXS/view" },
      { t: "2026 기본서 총론 개정판 교재 수정사항", k: "추록", s: "26.09.07 · 형사법 2026 기본서 총론 개정판 교재 수정사항", u: "https://drive.google.com/file/d/1LT3_jLTMQxRy29c_yfKJPzOLVCND4Snu/view" },
      { t: "26년 9월 형사법 올인원 강의계획서(총론, 수사증거)", k: "계획서", s: "26.09.07 · 형사법 26년 9월 형사법 올인원 강의계획서(총론, 수사증거)", u: "https://drive.google.com/file/d/1SvAFMQ9JEvsODWqzsArRwsZDArPHrEr9/view" },
      { t: "26년 9월 형사법 올인원 개강자료 - 구속영장 압수수색영장 수사과정확인서 피의", k: "계획서", s: "26.09.07 · 형사법 26년 9월 형사법 올인원 개강자료 - 구속영장 압수수색영장 수사과정확인서 피의자신문조서", u: "https://drive.google.com/file/d/1c1VZ7bbnMi48SLmYHfrtei2BW4IRi0TY/view" },
      { t: "26년 9월 형사법 올인원 개강자료 - 단권화요령 (칼라인쇄)", k: "계획서", s: "26.09.07 · 형사법 26년 9월 형사법 올인원 개강자료 - 단권화요령 (칼라인쇄)", u: "https://drive.google.com/file/d/1ne9hRDDAHVD103787-MOvN5xkM3F-3Au/view" },
    ] },
    { sub: "형사법 · 신광은 형법각론", rows: [
      { t: "OX 각론 1회(살인죄~학대죄)", k: "문제", s: "26.11.10 · 형사법 올인원 OX 각론 1회(살인죄~학대죄)(문제)", u: "https://drive.google.com/file/d/1dTbNce9XibVehyU22EKjlq0xD2CqA0Zc/view" },
      { t: "OX 각론 2회(협박죄~미성년자·심신미약자 간음·추행죄)", k: "문제", s: "26.11.10 · 형사법 올인원 OX 각론 2회(협박죄~미성년자·심신미약자 간음·추행죄)(문제)", u: "https://drive.google.com/file/d/178HNKpP56sCIYfeKBwBRM_YKjrbVgi9u/view" },
      { t: "위클리 테스트 각론 1회(살인죄~강간강제추행죄)", k: "문제", s: "26.11.10 · 형사법 올인원 위클리 테스트 각론 1회(살인죄~강간강제추행죄)(문제)", u: "https://drive.google.com/file/d/1UBMQ1wn_8uFRQsivEOmzYHsn84cWz0ot/view" },
      { t: "OX 각론 3회(명예에 관한 죄~주거침입죄)", k: "문제", s: "26.11.16 · 형사법 올인원 OX 각론 3회(명예에 관한 죄~주거침입죄)(문제)", u: "https://drive.google.com/file/d/10ItEV6q2onxIOZ7C55MX56hEUcehPGsF/view" },
      { t: "위클리 테스트 각론 2회(명예죄~퇴거불응죄)", k: "문제", s: "26.11.16 · 형사법 올인원 위클리 테스트 각론 2회(명예죄~퇴거불응죄)(문제)", u: "https://drive.google.com/file/d/1Cso3gDlt9Cn5w0x574FSxBQZBnPra6Hi/view" },
      { t: "OX 각론 1회(살인죄~학대죄)", k: "정답", s: "26.11.10 · 형사법 올인원 OX 각론 1회(살인죄~학대죄)(정답)", u: "https://drive.google.com/file/d/1Ulei5nCuL_qlyt9VX4_Fhqx1eA_E2xqI/view" },
      { t: "OX 각론 2회(협박죄~미성년자·심신미약자 간음·추행죄)", k: "정답", s: "26.11.10 · 형사법 올인원 OX 각론 2회(협박죄~미성년자·심신미약자 간음·추행죄)(정답)", u: "https://drive.google.com/file/d/19vpxZb1p-noWXSOKheZmwTpkh-Wy1aHu/view" },
      { t: "OX 각론 3회(명예에 관한 죄~주거침입죄)", k: "정답", s: "26.11.16 · 형사법 올인원 OX 각론 3회(명예에 관한 죄~주거침입죄)(정답)", u: "https://drive.google.com/file/d/1CEXD0GcFvr-SEF7hOY7v7GTgDntf_RNu/view" },
      { t: "위클리 테스트 각론 1회(살인죄~강간강제추행죄)", k: "해설", s: "26.11.10 · 형사법 올인원 위클리 테스트 각론 1회(살인죄~강간강제추행죄)(해설)", u: "https://drive.google.com/file/d/1teWWXJKUeoaldIQ8zpAgPH0mX9n_4LGO/view" },
      { t: "위클리 테스트 각론 2회(명예죄~퇴거불응죄)", k: "해설", s: "26.11.16 · 형사법 올인원 위클리 테스트 각론 2회(명예죄~퇴거불응죄)(해설)", u: "https://drive.google.com/file/d/1swbAiwdwV-7s_EhrWEl1l01QrZF-9xcK/view" },
      { t: "26년 11월 형사법 올인원 강의계획서 [형법 각론]", k: "계획서", s: "26.11.10 · 26년 11월 형사법 올인원 강의계획서 [형법 각론]", u: "https://drive.google.com/file/d/1v62oOHkoBAj_hTOhSY5PTAkfyxKeTcyx/view" },
    ] },
    { sub: "형사법 · 신광은 형소법·수사·증거", rows: [
      { t: "OX 수사 8회(불기소처분에 대한 불복~거증책임)", k: "문제", s: "26.02.03 · 형사법 올인원 OX 수사 8회(불기소처분에 대한 불복~거증책임)(문제)", u: "https://drive.google.com/file/d/1Sthmh6G7aZ2O8jkv0NvbHu0iqWDOu5Rl/view" },
      { t: "OX 증거 9회(증거능력관련문제~전문증거)", k: "문제", s: "26.02.05 · 형사법 올인원 OX 증거 9회(증거능력관련문제~전문증거)(문제)", u: "https://drive.google.com/file/d/1ScwlRZ0pA1INipJ1-0Yhaezo5FRlbdDL/view" },
      { t: "위클리 테스트 5회(경찰의수사종결~진술조서적용범위)", k: "문제", s: "26.02.10 · 형사법 올인원 위클리 테스트 5회(경찰의수사종결~진술조서적용범위)(문제)", u: "https://drive.google.com/file/d/1RNlTCEIjhkGHK3IYXxqbjmSaOjAdetLH/view" },
      { t: "위클리 테스트 6회(진술조서 증거능력 인정범위~증거 끝)", k: "문제", s: "26.02.18 · 형사법 올인원 위클리 테스트 6회(진술조서 증거능력 인정범위~증거 끝)(문제)", u: "https://drive.google.com/file/d/1IW8sh4v5hutrBZVc3mS26kCdxSZ_3My6/view" },
      { t: "OX 증거 10회(전문법칙의예외이론~참고하기)", k: "문제", s: "26.02.06 · 형사법 올인원 OX 증거 10회(전문법칙의예외이론~참고하기)(문제)", u: "https://drive.google.com/file/d/17SOtctg_g4giPCrnl3BPFKksZnLCo99s/view" },
      { t: "OX 증거 11회(314조~동의의주체와상대방)", k: "문제", s: "26.02.10 · 형사법 올인원 OX 증거 11회(314조~동의의주체와상대방)(문제)", u: "https://drive.google.com/file/d/1nx6SAo7ApoZ0K5t_PZRXH1J06SqnixCP/view" },
      { t: "OX 증거 12회(자유심증주의~공판조서의 증명력)", k: "문제", s: "26.02.12 · 형사법 올인원 OX 증거 12회(자유심증주의~공판조서의 증명력)(문제)", u: "https://drive.google.com/file/d/1bfjpDPC9nJja30-4opZKr3_wGC-9Vwhv/view" },
      { t: "OX 수사 8회(불기소처분에 대한 불복~거증책임)", k: "정답", s: "26.02.03 · 형사법 올인원 OX 수사 8회(불기소처분에 대한 불복~거증책임)(정답)", u: "https://drive.google.com/file/d/1w9dVlUMopsI-vD-KqLDq96Lx-nXnF-BO/view" },
      { t: "OX 증거 9회(증거능력관련문제~전문증거)", k: "정답", s: "26.02.05 · 형사법 올인원 OX 증거 9회(증거능력관련문제~전문증거)(정답)", u: "https://drive.google.com/file/d/1xAvaf2xqR1oJOLqJ4IGOAiXhNqsDN6KN/view" },
      { t: "OX 증거 10회(전문법칙의예외이론~참고하기)", k: "정답", s: "26.02.06 · 형사법 올인원 OX 증거 10회(전문법칙의예외이론~참고하기)(정답)", u: "https://drive.google.com/file/d/1gs3LXwxrBiJObDs7nP9HAJmv1aSk2KBa/view" },
      { t: "OX 증거 11회(314조~동의의주체와상대방)", k: "정답", s: "26.02.10 · 형사법 올인원 OX 증거 11회(314조~동의의주체와상대방)(정답)", u: "https://drive.google.com/file/d/1tnIQ36SMSlprI0Iu4HnFVExAPg-l0PSj/view" },
      { t: "OX 증거 12회(자유심증주의~공판조서의 증명력)", k: "정답", s: "26.02.12 · 형사법 올인원 OX 증거 12회(자유심증주의~공판조서의 증명력)(정답)", u: "https://drive.google.com/file/d/1DGaGUnGrbDJyQDEkC3am1erBo8M7Y2zT/view" },
      { t: "위클리 테스트 5회(경찰의수사종결~진술조서적용범위)", k: "해설", s: "26.02.10 · 형사법 올인원 위클리 테스트 5회(경찰의수사종결~진술조서적용범위)(해설)", u: "https://drive.google.com/file/d/1eXaCpGIubgkk8YUsxxKBrzCxVXUlx7PL/view" },
      { t: "위클리 테스트 6회(진술조서 증거능력 인정범위~증거 끝", k: "해설", s: "26.02.18 · 형사법 올인원 위클리 테스트 6회(진술조서 증거능력 인정범위~증거 끝(해설)", u: "https://drive.google.com/file/d/1_qQnF9fldNZo1byuIbRBj8LBy3E9gK0-/view" },
    ] },
  ];   /* 통합 시험지는 헌법 1~20번을 뺀 편집본 링크만 넣었다 · 자료실은 지금 고른 과목 것만 보여준다 */

  /* ============================================================
     2026-11-17 개편 모듈
     · P 사용처(힌트권·출석 방패·보상 게이지)
     · '내가 배운 진도까지만' 출제 필터 통일
     · 10초 암기 카드 · 핵심 빈칸 채우기 · 보스 문제
     · 암기·자료 탭 (카드 / G-POINT 표 / 자료실)
     ============================================================ */
  var HINT_COST = 30, SHIELD_COST = 80, BOSS_BONUS = 30;

  function xpAvail() { return Math.max(0, (S.xp || 0) - (S.xpSpent || 0)); }
  function spendXp(n) {
    if (xpAvail() < n) return false;
    S.xpSpent = (S.xpSpent || 0) + n;
    save(); renderHud();
    return true;
  }

  /* ---------- 진도 범위 판정: 체크한 강의·G-POINT가 덮는 문제은행만 ---------- */
  var scopeCache = null;
  function scopeKeys() {
    if (scopeCache) return scopeCache;
    var set = {};
    D.subjects.forEach(function (s) {
      s.courses.forEach(function (c) {
        var nums = checkedNums(c.id);
        if (!nums.length) return;
        if (isGP(c)) {
          nums.forEach(function (n) { set['g:' + c.id + ':' + n] = 1; });
          return;
        }
        nums.forEach(function (n) {
          set['l:' + c.id + ':' + n] = 1;            /* 모의고사 문항(q.l)은 해설 강의 체크로 연다 */
          var ui = unitIndex(c.id, n);
          if (ui < 0) return;
          unitBanks(c.id, ui).forEach(function (b) { set['b:' + b[0] + ':' + Number(b[1])] = 1; });
        });
      });
    });
    scopeCache = set;
    return set;
  }
  function inScope(q) {
    if (!q) return false;
    var set = scopeKeys();
    if (q.gp) return !!set['g:' + q.c + ':' + q.gp];
    if (q.l != null && set['l:' + q.c + ':' + q.l]) return true;
    if (q.tp) return !!set['b:' + q.tp];
    if (q.l != null) return false;
    return !!set['b:' + q.c + ':' + q.u];
  }
  function scopeQPool(sid) {
    return D.questions.filter(function (q) { return (!sid || q.s === sid) && inScope(q); });
  }
  function allScopePool() { return scopeQPool(null); }
  /* 체크한 진도가 0인 과목의 예외: 그 강좌 첫 단원(1강 입문) 문제만 */
  function beginnerPool(sid) {
    var out = [];
    (sid ? [SUBJ[sid]] : D.subjects).forEach(function (s) {
      var c = COURSE[S.course[s.id]] || s.courses[0];
      if (!c || isGP(c)) return;
      poolForUnit(c.id, 0).forEach(function (q) { if (q.s === s.id) out.push(q); });
    });
    return out;
  }
  function subjectPool(sid) {
    var p = scopeQPool(sid);
    if (p.length) return { pool: p, beginner: false };
    return { pool: beginnerPool(sid), beginner: true };
  }

  /* ---------- 오늘의 암기 한 줄 ---------- */
  function gpRowOf(n) {
    for (var i = 0; i < GP_TABLE.length; i++) {
      var rows = GP_TABLE[i].rows;
      for (var j = 0; j < rows.length; j++) if (Number(rows[j][0]) === n) return { g: GP_TABLE[i].g, r: rows[j] };
    }
    return null;
  }
  function clip(s, n) {
    s = String(s || '').replace(/\s+/g, ' ').trim();
    return s.length > n ? s.slice(0, n - 1) + '…' : s;
  }
  function seedOf(str) {
    var h = 7;
    for (var i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) % 99991;
    return h;
  }
  /* 오늘의 암기 한 줄 — 쉬운 예에서 '㉡이 틀렸어요' 같은 문제 풀이 잔여 지시어를 걷어 내고
     한 줄만 봐도 외울 수 있는 완결된 문장만 꺼낸다 (수진 님 12/06) */
  var MEMO_BAD_WORD = /(틀렸|틀린|틀려|정답|답은|선지|지문|오답|문항|보기\s*[①-④]|번이|아님)/;
  function memoCleanEx(ex) {
    var s = String(ex || '').replace(/^\s*(예|예를 들면)\s*[):]\s*/, '');
    var parts = s.match(/[^.!?]+[.!?]?/g) || [];
    var keep = [];
    parts.forEach(function (p) {
      var x = p.trim();
      if (!x) return;
      x = x.replace(/\([^)]*[㉠-㉩①-⑳][^)]*\)/g, ' ');       /* (㉠ X) 같은 괄호 표시만 지운다 */
      x = x.replace(/\s+([,.!?])/g, '$1').replace(/\s+/g, ' ').trim();
      if (x.length < 10) return;
      if (/^(나머지|이\s*경우|그\s*경우|이처럼|위와|아래와|따라서|그래서|또한|즉[, ])/.test(x)) return;
      if (/[㉠-㉩①-⑳]/.test(x)) return;                       /* 기호가 남은 문장은 버린다 */
      if (MEMO_BAD_WORD.test(x)) return;
      keep.push(x);
    });
    var out = keep[0] || '';
    if (out && out.length < 28 && keep[1]) out = out + ' ' + keep[1];
    /* 12/23: 쉬운 예의 [[핵심구]] 표시는 해설 화면 전용 — '오늘의 암기' 한 줄은 평문으로 그리므로 대괄호를 지운다 (cri-ox-052 등) */
    return out.replace(/\[\[|\]\]/g, '').replace(/\s+/g, ' ').trim();
  }
  /* 오늘의 암기 머리표: 4지선다는 발문의 주제('약취·유인의 죄에 대한 설명…' → 약취·유인의 죄)를 쓴다
     (v7.3: 위클리 테스트처럼 여러 단원이 섞인 회차는 단원 번호만으로는 '살인·상해'가 약취 문제에 붙었다) */
  function memoChip(q) {
    if (!q || !q.q || (q.o || []).length < 4) return '';
    var m = /^\s*(?:다음\s+)?([^?()甲乙丙]{2,18}?)(?:에\s*(?:대한|관한)|(?:과|와)\s*관련된)\s*(?:다음\s*)?(?:설명|내용|기술)/.exec(String(q.q).replace(/\s+/g, ' '));
    if (!m || /다음|설명|옳|틀|적절|경우|사례|관련 법령/.test(m[1]) || /^(아래|위|보기|중)(\s|$)/.test(m[1])) return '';
    if (/[｢「]/.test(m[1]) && !/[｣」]/.test(m[1])) return '';
    return m[1].replace(/[･ㆍ‧]/g, '·').replace(/^(?:형법상|대통령령인|경찰청 훈령인)\s*/, '').trim();
  }
  var MEMO_TURN = 0;
  var MEMO_SRC = null;   /* v7.3.1: 지금 오늘의 암기 줄을 꺼낸 문항 — '몰랐어요'를 누르면 이 문항이 오답 복습에 들어간다 */
  /* 12/19 ④: 오늘의 암기 후보 정렬 — 복습일 도래(due<=오늘) → 오답노트(약점) → 오래된 순 → 안 본 순 */
  function memoQOrder(a, b) {
    var t = todayStr();
    var ra = S.qd && S.qd[a.i], rb = S.qd && S.qd[b.i];
    var wa = S.wrong && S.wrong[a.i], wb = S.wrong && S.wrong[b.i];
    var da = (ra && ra[3] && ra[3] <= t) ? 0 : 1, db = (rb && rb[3] && rb[3] <= t) ? 0 : 1;
    if (da !== db) return da - db;
    var waR = wa ? 0 : 1, wbR = wb ? 0 : 1;
    if (waR !== wbR) return waR - wbR;
    var sa = (ra && ra[0]) ? ra[0] : '9999-99-99', sb = (rb && rb[0]) ? rb[0] : '9999-99-99';
    if (sa !== sb) return sa < sb ? -1 : 1;
    return 0;
  }
  function memoLine(turn) {
    MEMO_SRC = null;
    var t = todayStr(), sid = S.subj, s = SUBJ[sid];
    turn = turn || 0;
    if (!s) return '';
    if (sid === 'gtelp') {
      var rows = [];
      checkedNums('gtp33').sort(function (a, b) { return a - b; }).forEach(function (n) {
        var g = gpRowOf(n);
        if (g) rows.push('G-POINT ' + n + ' · ' + g.r[2]);
      });
      if (!rows.length) return 'G-POINT를 체크하면 오늘 외울 공식이 여기 나와요.';
      return rows[seedOf(t + sid) % rows.length];
    }
    var sp = subjectPool(sid);
    if (!sp.pool.length) return '강의를 체크하면 오늘 외울 한 줄이 여기 나와요.';
    /* 12/19 ④: 날짜 시드 단순 회전 대신 due<=오늘 → 약점/오래된 순 → 안 본 순 */
    var pool = sp.pool.slice().sort(memoQOrder);
    var n = pool.length, start = (turn * 3) % n, fallback = '', fbSrc = null;
    /* 단어만 띄우지 않고 실제로 외울 내용을 꺼낸다 (수진 님 12/03): 두문자 → 쉬운 예 → 해설 핵심 문장
       12/10: 단서가 10자 미만인 줄('셔먼은'·'조례는')은 인출이 아니라 백지 암기라 건너뛰고 다음 후보를 본다 */
    for (var k = 0; k < n && k < 16; k++) {
      var q = pool[(start + k) % n];
      var un = clip(memoChip(q) || qUnitName(q) || s.name, 12);
      var mn = null;
      try { mn = (mnFor(q) || [])[0]; } catch (e) { mn = null; }
      if (mn && (mn.m || mn.t)) {
        MEMO_SRC = q;
        return '『' + un + '』 🔤 ' + mn.k + (mn.t ? ' · ' + mn.t : '') + (mn.m ? ' → ' + mn.m : '');
      }
      var ex = memoCleanEx(q.ex);
      if (ex.length >= 12) {
        var ln1 = '『' + un + '』 🔎 ' + clipKeep(ex, 96);
        if (memoCueLen(ln1) >= 10) { MEMO_SRC = q; return ln1; }
        if (!fallback) { fallback = ln1; fbSrc = q; }
      }
      var ke = firstMeaningfulLine(q.e);
      if (ke) {
        var ln2 = '『' + un + '』 ' + clipKeep(ke, 96);
        if (memoCueLen(ln2) >= 10) { MEMO_SRC = q; return ln2; }
        if (!fallback) { fallback = ln2; fbSrc = q; }
      }
    }
    if (fallback) { MEMO_SRC = fbSrc; return fallback; }
    var q0 = pool[start];
    return '『' + clip(qUnitName(q0) || s.name, 12) + '』 복습해 보세요';
  }
  /* 오늘의 암기 줄에서 '보이는 단서' 글자 수 — 10자 미만이면 떠올릴 근거가 없다 */
  function memoCueLen(line) {
    var m = /^『(.*?)』\s*(🔤|🔎)?\s*([\s\S]*)$/.exec(String(line || ''));
    if (!m) return 99;
    if (m[2] === '🔤') return 99;
    var rest = m[3] || '', arrow = rest.indexOf('→');
    var head = arrow >= 0 ? rest.slice(0, arrow).trim() : rest.trim();
    var sp = memoSplit(head);
    return String((sp && sp.cue) || '').replace(/\s/g, '').length;
  }

  /* 오늘의 암기 — 두문자·주제·풀이를 나눠 칠해 한 줄만 봐도 눈에 들어오게 (수진 님 12/06 IMG_4154)
     · 12/06 추가: 답(풀이)을 처음부터 다 보여 주지 않는다. 두문자·주제만 먼저 보여 주고,
       누르면 펼친다 — 읽기만 하면 '아는 것 같은 느낌'만 남고, 꺼내 보는 연습(인출)이 기억을 만든다
       (Roediger & Karpicke 2006 · Dunlosky 2013) */
  /* 🧠 오늘의 암기 v7.3 — 앞의 사실(단서)은 보여 주고 결론(외울 답)만 가린다
     수진 님 12/09 "문장 뒷부분 전체를 지우는 게 맞아?" → 아니었다.
     · v7.2까지: 앞 22글자만 남기고 나머지를 다 가림 → '외조부가 키우던 아이를 친권자인…' 다음이 통째로 사라져
       무엇을 떠올려야 하는지(단서)까지 지워졌다. 단서 없이 맞히기 = 떠올리기가 아니라 찍기
     · 떠올리기 연습은 '단서 → 답' 꼴이어야 효과가 난다 (인출 단서: Tulving & Thomson 1973 부호화 특수성,
       Roediger & Karpicke 2006 · 빈칸은 핵심 정보 자리에: 무작위 빈칸보다 핵심어 빈칸이 기억에 남는다)
     · 그래서: 마지막 연결 어미(…해도 / …하면 / …라서 / …아니라 / 쉼표) 뒤의 결론, 없으면 주제어(…은/…는/…건) 뒤의 설명,
       그것도 없으면 끝의 두 어절만 가린다. 따옴표 안에서는 자르지 않는다. 3,360줄 전수 시험(v73/memo_split_out.json) */
  var MEMO_CONN = /(?:어도|아도|해도|여도|워도|와도|봐도|가도|려도|져도|쳐도|라도|더라도|었어도|았어도|했어도|돼도|되어도|있어도|없어도|이어도|여서|어서|아서|해서|라서|이라서|돼서|되어서|으면|면|으므로|므로|니까|으니|하니|이니|지만|는데|은데|인데|아니라|이라|라면|이면|거나|든지|면서|고서|보다|라기보다|기보다|할\s?때|한\s?때|된\s?때|인\s?때|경우|경우엔|경우에는|때는|때엔|땐|다면|한다면|이므로)[,]?$/;
  var MEMO_NOTCONN = /^(또는|및|그리고|그러나|하지만|그런데|정도|제도|속도|태도|한도|강도|용도|법도|각도|빈도|온도|장면|측면|전면|이면|내면|표면|외면|국면|방면|서면|화면|지면|대면|가면|이라|보다|무엇보다|하니|이니)$/;
  var MEMO_TOPIC = /(은|는|란|이란|건|것은|에선|에서는|에는|엔)$/;
  function memoHasBatchim(ch) { var c = ch.charCodeAt(0) - 0xAC00; return c >= 0 && c < 11172 && c % 28 !== 0; }
  function memoIsTopic(word) {
    var y = String(word || '').replace(/[)'"’”]+$/, '');
    if (y === '건') return true;
    if (y.length < 2 || !MEMO_TOPIC.test(y)) return false;
    if (/^(또는|그런데|한편|반면|그런|이런|저런)$/.test(y)) return false;
    if (/(하는|되는|내는|짜는|가는|오는|주는|보는|지는|다는|라는|하던|싶은|않은|같은|있은|없은|많은|적은|높은|낮은|좋은|나쁜|작은|큰|어린|늙은|젊은)$/.test(y)) return false;   /* 꾸미는 말(…하는 사람) */
    var last = y.charAt(y.length - 1), prev = y.charAt(y.length - 2);
    if (last === '는' && memoHasBatchim(prev)) return false;   /* 받침 뒤 '는'은 꾸미는 말(얻는·있는) */
    if (last === '은' && !memoHasBatchim(prev) && !/[\)'’”]/.test(prev)) return false;   /* 받침 없는 말 뒤 '은'은 조사가 아님 */
    return true;
  }
  function memoInQuote(words, cut) {
    var t = words.slice(0, cut).join(' '), n = (t.match(/['‘’]/g) || []).length;
    return n % 2 === 1;
  }
  var MEMO_LIGHT = /^(수\s(있|없)\S*|것\S*|거예요|거죠|건\s아니에요|때만\s돼요|해요|돼요|예요|이에요|있어요|없어요|했어요|봤어요|말해요|불러요|하지\s않아요|아니에요|않아요|돼요|된대요|모두\s필요해요)$/;
  var MEMO_SAY = /^(봐요|봤어요|했어요|말해요|불러요|주장해요|설명해요|해요)$/;
  function memoSplit(line) {
    var s = String(line || '').trim();
    var sents = s.match(/[^.!?]+[.!?]?/g) || [s];
    var lastS = sents[sents.length - 1].trim();
    if (sents.length > 1 && lastS.replace(/[.!?\s]/g, '').length < 6) lastS = (sents[sents.length - 2] + sents[sents.length - 1]).trim();
    var pre = s.slice(0, s.length - lastS.length).trim();
    var w = lastS.split(' ');
    var cut = -1, rule = '';
    /* ① 마지막 연결 어미(…도 / …면 / …라서 / …아니라 / 쉼표) 뒤가 결론 — 나열 쉼표·따옴표 안은 건너뜀 */
    for (var i = w.length - 2; i >= 1; i--) {
      var x = w[i].replace(/[)'"’”]+$/, '');
      if (MEMO_NOTCONN.test(x.replace(/,$/, ''))) continue;
      var comma = /,$/.test(w[i]);
      if (comma && ((i > 0 && /,$/.test(w[i - 1])) || (i + 1 < w.length && /,$/.test(w[i + 1])))) continue;   /* 아노미, 하위문화, 사회해체 — 나열 */
      if (!(comma || MEMO_CONN.test(x))) continue;
      if (memoInQuote(w, i + 1)) continue;
      if (w.length - (i + 1) > 8) break;
      cut = i + 1; rule = 'conn'; break;
    }
    /* ①-2 결론 쪽에 새 주제어가 있으면(…하고, 공용건조물방화죄는 ■■) 그 뒤만 가린다 */
    if (cut >= 0) {
      for (var t = cut; t <= cut + 1 && t < w.length - 2; t++) if (memoIsTopic(w[t]) && !memoInQuote(w, t + 1)) { cut = t + 1; rule = 'conn+topic'; break; }
    }
    /* ② 없으면 주제어(…은/…는/…란/…건) 뒤가 결론 — '○○는 ■■예요' */
    if (cut < 0) {
      for (var j = 0; j < w.length - 1; j++) {
        if (!memoIsTopic(w[j]) || memoInQuote(w, j + 1)) continue;
        if (w.length - (j + 1) <= 7) { cut = j + 1; rule = 'topic'; }
        break;
      }
    }
    /* ③ 그래도 없으면 끝의 두 어절(낱말+서술어) */
    if (cut < 0 || cut >= w.length) { cut = Math.max(1, w.length - 2); rule = 'last2'; }
    /* 따옴표 안에서 잘리면 따옴표 시작 앞으로 */
    var guard = 0, c0 = cut;
    while (cut > 1 && memoInQuote(w, cut) && guard++ < 8) cut--;
    /* 뒤로 물리니 단서가 거의 안 남으면(문장 전체가 인용) 인용이 끝난 뒤로 */
    if (cut !== c0 && w.slice(0, cut).join('').length < 6) {
      for (var f = c0 + 1; f < w.length; f++) if (!memoInQuote(w, f)) { cut = f; rule += '>q'; break; }
    }
    /* 가릴 게 서술어뿐('봐요'·'돼요')이면 주제어 뒤 전체를 답으로 — '표류이론은 ■■■(…고 봐요)' */
    if (MEMO_SAY.test(w.slice(cut).join(' ').replace(/[.!?]+$/, ''))) {
      for (var g = 0; g < cut - 1; g++) {
        if (!memoIsTopic(w[g]) || memoInQuote(w, g + 1)) continue;
        if (w.length - (g + 1) <= 12) { cut = g + 1; rule += '>t'; }
        break;
      }
    }
    /* '수 있어요'·'해요'처럼 가릴 게 서술어뿐이면 앞 어절을 더 가린다 */
    guard = 0;
    while (cut > 1 && MEMO_LIGHT.test(w.slice(cut).join(' ').replace(/[.!?]+$/, '')) && guard++ < 2) { cut--; rule += '+'; }
    var cue = (pre ? pre + ' ' : '') + w.slice(0, cut).join(' ');
    var ans = w.slice(cut).join(' ');
    return memoFocus({ cue: cue, ans: ans, rule: rule }, pre, lastS, w, cut);
  }
  /* v7.3.1 가운데 빈칸 (코코 검수 12/09: 홈 첫 줄이 "…반영된 ▭▭ ▭"처럼 꾸미는 말 뒤 빈말('결과라고 봐요')만 가림,
     단서 10글자 미만 15.6%) — 외울 '핵심 정보 자리'를 가린다. 가린 말이 빈말이면 떠올릴 게 없다
     ① 가린 말이 빈말(결과·것·경우…)이거나 꾸미는 말 뒤에서 잘렸거나 단서가 짧으면 → 문장 속 '따옴표 말'(대개 그 줄의 핵심 용어)을 가린다
     ② 따옴표가 없고 꾸미는 말 뒤 빈말이면 → 꾸미는 말까지 함께 가린다 ('방금 범인임이 ▭ ▭ ▭')
     ③ 단서가 짧으면(10글자 미만) → 끝 서술어('실시해요'·'수 있어요')는 보여 주고 그 앞 내용만 가린다
        ('대테러 훈련은 ▭ ▭ 실시해요') — 서술어에 내용이 붙은 말('독립분류예요')이면 그대로 둔다 */
  var MEMO_ADN = /(?:[된한던인운난진친린긴킨낸본준온간산쓴든른할될볼줄갈올낼]|있는|없는|하는|되는|대한|관한|의한|위한|따른|같은)$/;
  var MEMO_GENERIC = /^(?:결과|거|것|게|건|경우|때|셈|뜻|말|의미|수|적|점|쪽|편|바|정도)(?:[이가은는을를로도만]|라고|이라고|예요|이에요|이죠|입니다)?$/;
  var MEMO_TAILV = /^\S{0,4}(?:해요|했어요|돼요|됐어요|봐요|봤어요|있어요|없어요|이에요|예요|져요|줘요|와요|가요|나요|워요|려요|해야\s?해요|해야\s?돼요)[.!?]?$/;
  function memoFocus(r, pre, lastS, w, cut) {
    var ansW = w.slice(cut), first = String(ansW[0] || '').replace(/[.!?,'"’”]+$/, '');
    var lastCue = String(w[cut - 1] || '').replace(/[,'"’”]+$/, '');
    var cueLen = r.cue.replace(/\s/g, '').length;
    var generic = MEMO_GENERIC.test(first) || (ansW.length <= 2 && MEMO_LIGHT.test(ansW.join(' ').replace(/[.!?]+$/, '')));
    var adnCut = MEMO_ADN.test(lastCue) && ansW.length <= 2 && !memoIsTopic(lastCue);
    var shortCue = cueLen < 10 && ansW.length >= 3;
    if (!(generic || adnCut || shortCue)) return r;
    var head = pre ? pre + ' ' : '';
    /* ① 따옴표 말 — 마지막 문장 안의 마지막 따옴표 덩어리(2~32글자) */
    var qre = /(['‘"“])([^'‘’"“”]{2,32})(['’"”])/g, qm, qlast = null;
    while ((qm = qre.exec(lastS))) qlast = { at: qm.index + 1, inner: qm[2] };
    if (qlast && qlast.inner.replace(/\s/g, '').length >= 3 && qlast.inner.length < lastS.length - 6) {
      var b0 = qlast.at, b1 = qlast.at + qlast.inner.length;
      var c1 = head + lastS.slice(0, b0), p1 = lastS.slice(b1);
      if (c1.replace(/[\s'‘"“]/g, '').length >= 4) return { cue: c1, ans: qlast.inner, post: p1, j1: '', j2: '', rule: r.rule + '>quote' };
    }
    /* ② 꾸미는 말 + 빈말 → 꾸미는 말까지 */
    if ((generic || adnCut) && cut > 1 && MEMO_ADN.test(lastCue) && !memoInQuote(w, cut - 1)) {
      var cut2 = cut - 1;
      return { cue: head + w.slice(0, cut2).join(' '), ans: w.slice(cut2).join(' '), rule: r.rule + '>adn' };
    }
    /* ③ 짧은 단서 → 끝 서술어는 보이고 내용만 가린다 */
    if (shortCue) {
      var n = ansW.length, tail = 0;
      var t2 = n >= 3 ? ansW.slice(n - 2).join(' ') : '';
      if (t2 && /^(?:수|수는|수도|수가|적|적이|것|게|건|거|필요는|의무는)\s\S{1,5}[.!?]?$/.test(t2)) tail = 2;
      else if (MEMO_TAILV.test(ansW[n - 1]) && String(ansW[n - 1]).length <= 6) tail = 1;
      if (tail && n - tail >= 1) {
        var mid = ansW.slice(0, n - tail);
        if (mid.join('').replace(/[^가-힣A-Za-z0-9]/g, '').length >= 2) {
          return { cue: r.cue, ans: mid.join(' '), post: ansW.slice(n - tail).join(' '), rule: r.rule + '>mid' };
        }
      }
    }
    return r;
  }
  /* 가린 자리: 낱말 수만큼 칸 — 몇 단어짜리 답인지는 알려 줘서 떠올릴 범위를 좁힌다 */
  function memoBlank(ans) {
    return String(ans || '').replace(/[.!?]+$/, '').split(' ').map(function (x) {
      return '<i class="bm-gap" style="width:' + Math.min(5.2, Math.max(1.6, x.length * 0.62)).toFixed(1) + 'em"></i>';
    }).join(' ');
  }
  var MEMO_OPEN = false;
  function memoSpanHtml(txt, reveal) {
    var m = /^『(.*?)』\s*(🔤|🔎)?\s*([\s\S]*)$/.exec(String(txt || ''));
    if (!m) return esc(String(txt || ''));
    var rest = m[3] || '', arrow = rest.indexOf('→');
    var head = arrow >= 0 ? rest.slice(0, arrow).trim() : rest.trim();
    var tail = arrow >= 0 ? rest.slice(arrow + 1).trim() : '';
    var dot = head.indexOf(' · ');
    var key = dot >= 0 ? head.slice(0, dot) : head;
    var topic = dot >= 0 ? head.slice(dot + 3) : '';
    var h = '<i class="bm-un">' + esc(m[1]) + '</i>';
    if (m[2]) h += '<span class="bm-ic">' + m[2] + '</span>';
    if (m[2] === '🔤') {
      h += '<b class="bm-key">' + esc(key) + '</b>';
      if (topic) h += '<span class="bm-topic">' + esc(topic) + '</span>';
      if (tail) h += reveal
        ? '<span class="bm-ex">' + esc(tail) + '</span>'
        : '<span class="bm-ans bm-cover">■■■ ■■■</span><span class="bm-cue">눌러서 답</span>';
    } else {
      /* v7.3: 단서(앞의 사실)는 그대로, 결론만 가린다 — 펼치면 가렸던 자리가 색으로 드러난다 */
      var sp2 = memoSplit(head);
      if (!sp2.ans) { h += '<span class="bm-line">' + esc(head) + '</span>'; return h; }
      h += '<span class="bm-line">' + esc(sp2.cue) + (sp2.j1 != null ? sp2.j1 : ' ') +
        (reveal ? '<span class="bm-hit">' + esc(sp2.ans) + '</span>'
          : '<span class="bm-cover bm-gaps" aria-label="가린 답">' + memoBlank(sp2.ans) + '</span>') +
        (sp2.post ? (sp2.j2 != null ? sp2.j2 : ' ') + esc(sp2.post) : '') + '</span>';
      if (!reveal) h += '<span class="bm-cue">눌러서 답</span>';
      if (tail) h += '<span class="bm-ex">' + esc(tail) + '</span>';
    }
    return h;
  }
  function paintMemoLine() {
    var el = $('#bubMemo');
    if (!el) return;
    el.classList.toggle('open', !!MEMO_OPEN);
    el.setAttribute('aria-expanded', MEMO_OPEN ? 'true' : 'false');
    el.innerHTML = memoSpanHtml(memoLine(MEMO_TURN), !!MEMO_OPEN);
    var rate = $('#bmRate');
    if (rate) rate.classList.toggle('hidden', !(MEMO_OPEN && MEMO_SRC));
  }
  /* v7.3.1 오늘의 암기 채점 (코코 검수 12/09 "맞힘/틀림 기록이 없어 간격 반복에 못 들어감")
     · 펼친 뒤 스스로 매긴다: 😊 기억났어요 → 다음 줄 / 😵 몰랐어요 → 그 문항을 오답 복습(1·3·7·21일)에 담고 다음 줄
     · 떠올린 뒤 바로 맞았는지 확인하고, 못 떠올린 것만 다시 꺼내 보게 하는 것이 인출 연습의 핵심 (Roediger & Karpicke 2006 · Kornell & Bjork 2008) */
  function memoRate(knew) {
    var q = MEMO_SRC;
    if (!q) return;
    /* 12/10: 😊도 그냥 카운터만 올리지 않고 S.qd 다음 복습일을 늘린다 (😵는 오답노트 · 내일) */
    var note = rateRecall(q, knew, 'memo');
    if (knew) {
      S.memoGot = (S.memoGot || 0) + 1;
      toast('😊 좋아요 · ' + (note || '다음 복습일에 또 내요'));
    } else {
      S.memoMiss = (S.memoMiss || 0) + 1;
      toast('😵 담았어요 · 내일 🩹 오답 복습에 이 문제가 다시 나와요');
    }
    save();
    MEMO_TURN++; MEMO_OPEN = false; paintMemoLine(); renderDash();
    sfx(knew ? 'ok' : 'tap');
  }

  /* ---------- 카드/빈칸 재료 ---------- */
  /* 경찰 과목 암기카드: 15줄짜리 4지선다 지문을 통째로 넣지 않고
     OX 판례문장 · 조문·판례 핵심문장(빈칸) · ㄱㄴㄷㄹ 항목별 요지를 짧게 꺼낸다 */
  var MK_ALL = '㉠㉡㉢㉣㉤㉥㉦㉧㉨㉩';
  function isMk(ch) { return !!ch && MK_ALL.indexOf(ch) >= 0; }
  /* 기호가 새 지문의 시작인지 — '㉠㉡'처럼 붙어 있으면 참조, 낱말 안에 박혀 있으면 무시 */
  function mkStarts(s) {
    var idx = [], i;
    for (i = 0; i < s.length; i++) {
      if (!isMk(s.charAt(i))) continue;
      var pv = i ? s.charAt(i - 1) : '', nx = i + 1 < s.length ? s.charAt(i + 1) : '';
      if (isMk(pv) || isMk(nx)) continue;
      if (i > 0 && !/[\s:：·,.\-–—)\]\n?？]/.test(pv)) continue;   /* 12/11 — '몇 개인가?㉠…'처럼 발문에 기호가 붙어 시작하는 지문 */
      idx.push(i);
    }
    return idx;
  }
  /* 발문의 지문 항목(㉠ …㉡ …) — 기호는 ㉠→㉡ 순서로 올 때만 새 지문으로 본다 */
  function stemItems(txt) {
    var s = String(txt || '').replace(/\s+/g, ' ');
    var seq = [], last = -1;
    mkStarts(s).forEach(function (p) {
      var k = MK_ALL.indexOf(s.charAt(p));
      if (k > last) { seq.push(p); last = k; }
    });
    var out = [];
    seq.forEach(function (p, j) {
      var end = j + 1 < seq.length ? seq[j + 1] : s.length;
      var body = s.slice(p + 1, end).replace(/^\s*[.,:：·\-–—)\]]+\s*/, '').replace(/\s+/g, ' ').trim().replace(/(?:\s+[㉠-㉩]){2,}$/, '').trim();   /* v7.3.7 선지 표 머리 '㉠ ㉡ ㉢' */
      out.push({ m: s.charAt(p), t: body });
    });
    return out.filter(function (x) { return x.t.length > 12; });
  }
  /* 해설의 기호별 조각 — 기호가 줄머리에 올 때만 새 조각으로 본다
     ('(㉠)' 같은 문장 중간 참조를 조각으로 잘못 잡지 않기 위해서) */
  function expStarts(s) {
    var idx = [];
    mkStarts(s).forEach(function (p) {
      if (p === 0) { idx.push(p); return; }             /* 해설이 기호로 시작하는 경우 */
      var before = s.slice(Math.max(0, p - 12), p);
      if (/\n/.test(before)) { idx.push(p); return; }
      if (/(^|[.?!])\s+$/.test(before)) { idx.push(p); return; }
      /* 12/11 수진 님 — 해설이 한 줄에 '해설 : ㉠ … · ㉡ … · ㉢ …'처럼 이어져 있으면 ㉠ 하나만 조각으로 잡혀
         카드 뒷면에 ㉡㉢㉣ 설명이 빠졌다. 머리표(해설/풀이/정답 ②) 뒤와 가운뎃점 뒤의 기호도 새 조각으로 본다.
         단 '㉠·㉡'·'㉠ · ㉡'처럼 기호끼리 이어 가리키는 말은 조각이 아니다 */
      var ls = s.lastIndexOf('\n', p - 1) + 1;
      if (/^\s*[①-⑳]/.test(s.slice(ls, p))) return;   /* v7.3.7 — '① (X) ㉣이 …'처럼 선지 줄 속 기호는 그 선지 설명이다 */
      if (/(?:해설|풀이|정답\s*[①-⑩]?)\s*[:：]\s*$/.test(before)) { idx.push(p); return; }
      if (/\s[·ㆍ•\/]\s*$/.test(before) && !/[㉠-㉩]\s*[·ㆍ•\/]\s*$/.test(before)) { idx.push(p); return; }
      /* v7.3.7 — v7.3.5의 '띄어 쓴 기호마다 새 조각' 규칙은 뺐다. '틀린 것은 ㉣ 하나다'·'① (X) ㉣이 틀렸으니'·
         '옳은 건 ㉢·㉣·㉤ 셋이에요. ㉠ 보안업무 3대 원칙,'까지 지문 해설로 잡아 카드 뒷면이 엉뚱한 말로 바뀌었다
         (ex26b-cri-01·cri-24cg-13·ex26b-pol-34). 한 줄 목록 해설은 통합 카드가 해설 전문을 보여 주므로 쪼갤 필요가 없다 */
    });
    return idx;
  }
  function expSegments(e) {
    var s = String(e || '').replace(/\[\[|\]\]/g, ' ').replace(/\r/g, '');
    var idx = expStarts(s), map = {};
    idx.forEach(function (p, j) {
      var end = j + 1 < idx.length ? idx[j + 1] : s.length, body = s.slice(p + 1, end), v = '';
      var mo = /^\s*[\(（]?\s*([OX])\s*[\)）]?/.exec(body);
      if (mo) { v = mo[1]; body = body.slice(mo[0].length); }
      body = body.replace(/^\s*[:：\-–—\s]+/, '').replace(/^[OX]\s*[:：]\s*/, '').replace(/\s*[OX]\s*[:：]\s*$/, '').replace(/\s+/g, ' ').trim();
      body = body.split(/\s+[OX]\s*[:：]\s*/)[0].trim();      /* 중간에 낀 'O :' 'X :' 머리말은 잘라 낸다 */
      body = body.replace(/\s*[가-힣A-Za-z]{2,10}\s*=\s*$/, '').replace(/\s*[\/·ㆍ]\s*$/, '').trim();   /* '… / 실증주의 = ㉣'의 '실증주의 ='는 다음 지문의 머리말 */
      body = body.split(/\s*[①-⑩]\s*(?=[\(（])/)[0].trim();     /* 이어지는 선지별 풀이(① (X) …)는 조각에서 뺀다 */
      /* '정답 ② / ㉢ … / 해설 : ㉢ …'처럼 해설이 같은 말을 다시 시작하면 앞부분만 쓴다 (수진 님 12/07) */
      var hs = /\s*해설\s*[:：]\s*/.exec(body);
      if (hs && hs.index > 0) body = body.slice(0, hs.index).trim();
      if (body.length < 6) return;
      var m = s.charAt(p);
      if (!map[m] || map[m].t.length < body.length) map[m] = { v: v, t: body };
    });
    return map;
  }
  /* 선지가 기호 조합(㉠㉡ / ㉠, ㉡)인 문항은 정답 선지로 각 기호의 O/X를 정할 수 있다 */
  function comboJudge(q) {
    var opts = q.o || [];
    if (!opts.length) return null;
    var onlyMk = opts.every(function (o) { return /^[\s,·ㆍ㉠-㉩]+$/.test(String(o)); });
    if (!onlyMk) return null;
    var inOpt = {}, inAns = {};
    opts.forEach(function (o) { String(o).replace(/[^㉠-㉩]/g, '').split('').forEach(function (c) { inOpt[c] = 1; }); });
    var ans = String(opts[q.a] || '').replace(/[^㉠-㉩]/g, '');
    if (!ans) return null;
    ans.split('').forEach(function (c) { inAns[c] = 1; });
    var neg = /(옳지\s*않|틀린|아닌\s*것|적절하지\s*않|잘못된)/.test(String(q.q || ''));
    /* v7.3.3: 괄호·(A)(B) 빈칸에 이름을 순서대로 넣는 문항은 조합이 '맞는 지문 묶음'이 아니다 → 판정하지 않는다 */
    if (/괄호\s*안에\s*들어갈|\(\s*A\s*\)[^㉠-㉩]{0,200}\(\s*B\s*\)/.test(String(q.q || '').split(/[㉠-㉩]/)[0])) return null;
    return function (m) {
      if (!inOpt[m]) return '';
      var picked = !!inAns[m];
      return neg ? (picked ? 'X' : 'O') : (picked ? 'O' : 'X');
    };
  }
  /* v7.3.4: 지문별 ⭕/❌ 카드는 '옳은/옳지 않은 것' 같은 참·거짓 문항만 쪼갠다.
     · cri-park-607 '같은 학파에 해당하는 것만 묶인 것' → ㉣(실증주의 내용)이 '❌ X'로 나와 맞는 말을 틀렸다고 외우게 됐다
     · '해당하는 것을 모두 고른 것'(분류)·<보기2> 짝 맞추기는 O/X가 '참·거짓'이 아니라 '포함 여부'라 앞면만 보면 뜻이 없다
     → 이런 문항은 문항 하나 카드(정답 + 지문별 해설)로 낸다 */
  function cardSplitOk(q) {
    var s = String(q.q || ''), ic = itemCut(s), head = ic >= 0 ? s.slice(0, ic) : s;
    if (!/(옳|틀|적절|잘못|바르|맞는|타당|올바)/.test(head)) return false;
    if (/(같은|동일한)\s*학파|<\s*보\s*기\s*2\s*>/.test(s)) return false;
    if (/학파/.test(head) && !stemTopic(s)) return false;
    return true;
  }
  /* 발문 앞머리의 주어 (롬브로조의 범죄이론에 관한 … → 롬브로조) */
  function stemTopic(qq) {
    var q0 = String(qq || '');
    var head = q0.split(/[㉠-㉩]/)[0];
    var m = /^([가-힣A-Za-z甲-鿿]{2,14})의\s/.exec(head);
    if (!m) return '';
    var w = m[1];
    /* '고전주의'·'죄형법정주의'·'실증주의'처럼 낱말 자체가 '의'로 끝나는 말(…主義)은
       그 '의'를 조사로 떼면 '고전주'처럼 잘린다 — 낱말을 온전히 살린다 (수진 님 12/07 IMG_4223) */
    if (/주$/.test(w)) return w + '의';
    /* '강간죄에서의 태도' → '강간죄'처럼 조사가 붙은 꼬리는 뗀다 */
    var cut = w.replace(/(에서|에게|으로|께|에|로)$/, '');
    if (cut.length >= 2) w = cut;
    return w;
  }
  function withTopic(text, topic) {
    var t = String(text || '');
    if (!topic || !t) return t;
    if (t.indexOf(topic) >= 0) return t;                                  /* 지문에 이미 주어가 있음 */
    if (/^[가-힣A-Za-z]{2,8}(은|는|이|가)\s/.test(t)) return t;              /* 지문이 주어로 시작 */
    return '[' + topic + '] ' + t;
  }
  function stripBoiler(s) {
    return String(s || '').replace(/\(다툼이 있는 경우[^)]*\)/g, '').replace(/\s+/g, ' ').trim();
  }
  function clipSent(s, n) {
    s = stripBoiler(s);
    if (s.length <= n) return s;
    var cut = s.slice(0, n);
    var m = cut.match(/^[\s\S]*[.!?]\s*/);
    if (m && m[0].trim().length >= n * 0.45) return m[0].trim();
    /* 🔧 2026-12-10 결론 보존 — 앞만 잘라 '…공소를 제기할 수…'처럼 서술어를 날리면 뜻이 뒤집힌다.
       잘라야 할 때는 가운데를 줄이고 마지막 2~3어절(결론)은 그대로 남긴다 ('…없다'가 살아남게) */
    var words = String(s).split(' ');
    if (words.length >= 6) {
      var tailN = 3, tail = words.slice(-tailN).join(' ');
      if (tail.length > n * 0.42) { tailN = 2; tail = words.slice(-tailN).join(' '); }
      var headLen = n - tail.length - 3;
      if (headLen >= 10) {
        var head = s.slice(0, headLen).replace(/[\s,·ㆍ\-]+$/, '');
        return head + ' … ' + tail;
      }
    }
    return cut.replace(/[\s,·ㆍ.!?\-]+$/, '') + '…';
  }
  /* 같은 결론 보존 규칙을 한 줄 카드에도 (오늘의 암기·빈칸) — '…' 하나로 끊어도 서술어는 남긴다 */
  function clipKeep(s, n) {
    s = String(s || '').replace(/\s+/g, ' ').trim();
    if (s.length <= n) return s;
    return clipSent(s, n);
  }
  /* 12/11 수진 님 — 1분 되짚기의 지문·교정문은 자르지 않는다.
     60자·240자 컷이 문장 가운데를 '…'로 끊어 지문이 맞는지 틀린지 판정할 수 없게 만들었다.
     길어도 끝까지 보여 주고 화면은 스크롤된다 (자르기는 카드 앞면처럼 정말 안 되는 곳에만) */
  function noClip(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }
  /* 카드 앞면은 자르지 않는다 — OX 문장은 끝까지 읽어야 참·거짓을 가릴 수 있다 (수진 님 12/07 IMG_4276)
     머리말 '(다툼이 있는 경우 판례에 의함)'만 떼고 문장은 통째로. 긴 문장은 cfPaint 가 글씨를 줄인다 */
  function fullSent(s) { return stripBoiler(s); }
  function cardFront(s) { return String(s || '').replace(/^…\s*/, '').replace(/\s+/g, ' ').trim()
    .replace(/(?:\s*(?:[<〈]\s*보\s*기\s*\d?\s*[>〉]|\(\s*[가-하]\s*\)))+\s*$/, '').replace(/\s*[<〈]\s*표\s*[>〉].{0,12}$/, '').trim().replace(/[\s,·ㆍ:：.\-]+$/, '').replace(/[㉠-㉩]$/, '').replace(/[\s,·ㆍ:：.\-]+$/, ''); }
  /* v7.3.7 — 통합 카드 앞면: 발문(+조건 괄호) 한 줄 + 지문(㉠ …·ㄱ. …·<보기>) 한 줄씩. cfPaint 가 줄바꿈을 살린다(fc-list) */
  function comboFront(qq) {
    var its = rcItems(qq);
    if (!its.length) return cardFront(fullSent(cardAskHead(qq)));
    return cardFront(fullSent(rcAskHead(qq))) + '\n' + its.map(function (x) { return fullSent(x); }).join('\n');
  }
  /* v7.3.7 — 통합 카드 뒷면: 해설을 줄 그대로. 정답만 적은 머리줄('정답 ③ (㉠, ㉢, ㉣)'),
     개수만 부정하는 선지 줄('① (X) 2개가 아니에요.'), 자료 찌꺼기 줄('㉥：X /')만 뺀다 */
  function comboBack(q) {
    var keep = [];
    String(q.e || '').split(/\n+/).forEach(function (l) {
      var x = l.replace(/\s+/g, ' ').trim(), p = cfStripM(x).trim();
      if (!p) return;
      if (/^(?:정답|답)\s*[①-⑩0-9]?\s*[(（]?[\s㉠-㉩,·ㆍ]*[)）]?\s*[.。]?$/.test(p)) return;
      if (/^(?:정답|답)\s*[①-⑩]\s*\S/.test(p)) x = x.replace(/^(?:\[\[)?(?:정답|답)\s*[①-⑩]\s*/, '');
      p = cfStripM(x).trim();
      if (/^[①-⑩]\s*[(（]\s*[OX]\s*[)）]\s*(?:\d+\s*개|없음)\s*(?:가|도|는|이|은)?\s*아니에요\s*[.。]?$/.test(p)) return;
      if (/^[㉠-㉩]?\s*[:：]?\s*[OX]?\s*[:：\/]\s*(?:[OX]\s*[:：])?\s*$/.test(p) || p.length < 3) return;
      x = x.replace(/^(?:\[\[)?해설\s*[:：]\s*/, function (m) { return /^\[\[/.test(m) ? '[[' : ''; });
      keep.push(x);
    });
    /* 원문에서 '…해당하고,' 처럼 쉼표로 끝난 줄은 다음 줄과 한 문장 — ' · '로 끊지 않고 이어 붙인다 */
    var marked = keep.reduce(function (acc, x, i) { return i && /[,，]\s*$/.test(cfStripM(keep[i - 1])) ? acc + ' ' + x : (i ? acc + ' · ' + x : x); }, ''), plain = stripBoiler(cfStripM(marked));
    return { plain: plain, marked: (/\[\[/.test(marked) && cfStripM(marked) === plain) ? marked : '' };
  }
  /* 기호 1개짜리 짧은 조각(㉡이 틀렸어요)은 카드 재료가 아니다 */
  function cardAskHead(qq) {
    var q0 = String(qq || ''), ic = itemCut(q0);
    var head = (ic >= 0 ? q0.slice(0, ic) : q0).replace(/\s+/g, ' ').trim();
    if (head.length >= 12) return head;
    return String(qq || '').replace(/\s+/g, ' ').trim();
  }
  /* 카드 뒷면 해설에 남아 있는 [[ ]] 형광펜 위치를 살린 사본 (수진 님 12/07 IMG_4227)
     표시를 지운 글자가 화면에 나갈 본문(plain)과 한 글자도 다르지 않을 때만 쓴다 —
     다르면 버리고 형광펜 없이 그린다(본문이 바뀌지 않게). */
  function backHl(e, plain, prefix) {
    if (!plain) return '';
    var src = String(e || '').split(/\n+/);
    for (var i = 0; i < src.length; i++) {
      var x = src[i].replace(/\s+/g, ' ').trim();
      var cands = [x, x.replace(/^[OX]\s*[:：]\s*/, '').trim(), x.replace(/^(?:[OX]|해설)\s*[:：]\s*/, '').trim()];
      for (var j = 0; j < cands.length; j++) {
        var c = cands[j];
        if (c.indexOf('[[') < 0) continue;
        if (c.replace(/\[\[|\]\]/g, '') !== plain) continue;
        return (prefix ? prefix + ' · ' : '') + c;
      }
    }
    return '';
  }
  /* 카드 뒷면 해설 — 이 문장 몫의 해설 한 줄을 [[ ]] 형광펜째 돌려준다 (수진 님 12/07 IMG_4277)
     ① 선지 문장 카드: 해설에서 그 선지 번호로 시작하는 줄 (④ (X) 모피트가 … [[언어성 지능]] …)
     ② 없으면 해설 첫 줄 (정답·선지 번호 줄 제외 — backLine 과 같은 규칙)
     ③ 그래도 없으면 선지별 쉬운 해설(oxEx) → 힌트 → 예시 */
  /* 두 글(한글 두 글자 묶음)이 얼마나 겹치나 — 같으면 앞줄 */
  function whyBest(cands, opt) {
    var bg = function (s) { s = cfStripM(String(s || '')).replace(/[^가-힣]/g, ''); var r = {}, n = 0; for (var i = 0; i < s.length - 1; i++) { if (!r[s.substr(i, 2)]) { r[s.substr(i, 2)] = 1; n++; } } return { r: r, n: n }; };
    var o = bg(opt), best = cands[0], bs = -1;
    cands.forEach(function (c) { var b = bg(c), k = 0; Object.keys(b.r).forEach(function (g) { if (o.r[g]) k++; }); var sc = k / Math.max(1, Math.min(b.n, o.n)); if (sc > bs + 0.05) { bs = sc; best = c; } });
    return best;
  }
  function cardWhy(q, oi) {
    var lines = String(q.eh || q.e || '').replace(/\r/g, '').split(/\n+/), i, x, p;
    if (oi >= 0) {
      var sym = '①②③④⑤⑥⑦⑧⑨⑩'.charAt(oi);
      for (i = 0; i < lines.length; i++) {
        x = lines[i].replace(/\s+/g, ' ').trim();
        if (x.charAt(0) !== sym) continue;
        x = x.slice(1).replace(/^\s*[(（]\s*[OX]\s*[)）]\s*/, '').replace(/^[:：\-–—\s]+/, '').trim();
        if (cfStripM(x).length >= 8) return x;
      }
    }
    var oth = '', hd = [];
    for (i = 0; i < lines.length; i++) {
      x = lines[i].replace(/\s+/g, ' ').trim();
      p = cfStripM(x);
      if (p.length < 12 || /^(정답|답)\s*[0-9①-⑳]/.test(p)) continue;
      var x2 = x.replace(/^[OX]\s*[:：]\s*/, '').replace(/^해설\s*[:：]\s*/, '').trim();
      if (x2 !== x) { if (cfStripM(x2).length < 12) continue; x = x2; }
      /* 12/11 — 선지 번호로 시작하는 줄: 번호만 떼고 내용을 쓴다.
         단 정답이 아닌 다른 선지의 설명은 이 카드의 해설이 아니므로 건너뛴다 */
      var sy = /^[①-⑳]/.exec(cfStripM(x));
      if (sy) {
        var xo = x.replace(/^[①-⑳]\s*/, '').replace(/^[(\[]\s*[OX]\s*[)\]]\s*/, '').trim();
        if (cfStripM(xo).length < 12) continue;
        if (oi >= 0 && sy[0] !== sym) { if (!oth) oth = xo; continue; }   /* 다른 선지 설명은 마지막 대비책 */
        x = xo;
        if (!/^[·:：\-–—[]/.test(cfStripM(x))) return x;
        continue;
      }
      if (/^[·:：\-–—[]/.test(cfStripM(x))) continue;
      if (oi < 0) return x;
      hd.push(x);
    }
    /* v7.3.8 — 이 선지 몫 줄이 없을 때 예전엔 해설 첫 줄을 썼다. 첫 줄이 다른 말이면 뒷면이 앞면 문장을 설명하지 못한다
       (cri-park-396 '스키너는 고전적·도구적 조건형성을 구분' ↔ 앞면 '내적 요인을 강조했다는 비판') → 앞면 선지와 가장 많이 겹치는 줄 */
    if (hd.length) return hd.length === 1 ? hd[0] : whyBest(hd, (q.o || [])[oi]);
    var alt = (q.oxEx && oi >= 0 && q.oxEx[oi]) || q.hint || q.ex || '';
    alt = String(alt).replace(/^예\)\s*/, '').replace(/\s+/g, ' ').trim();
    if (!alt) alt = oth;   /* 이 선지 몫 설명도 쉬운 예도 없으면 다른 선지 설명이라도 (정답 글자만 남기지 않게) */
    return alt;
  }
  /* ㉠ 지문 카드 해설 찾기 (v6) — 해설 속 '㉢ …'을 다음 기호(㉣)·줄바꿈·'O :'·'정답' 앞까지 떼어 온다.
     '(㉠)'·'㉠㉡'처럼 묶어 말한 곳, '정답은 ㉢이에요', 조합 설명(들어가·빠졌·답이 될),
     앞면을 그대로 되풀이한 말, 표를 긁어 온 글(<…>·──)은 쓰지 않는다 */
  function itemLoose(e, mk, front) {
    var t = String(e || '').replace(/\r/g, ''), best = '', i = -1;
    while ((i = t.indexOf(mk, i + 1)) >= 0) {
      var pre = t.charAt(i - 1), nx = t.charAt(i + 1);
      if (pre === '(' || /[㉠-㉩,·)）]/.test(nx) || /[㉠-㉩]/.test(pre) || /답은\s*$/.test(t.slice(Math.max(0, i - 5), i))) continue;
      var seg = t.slice(i + 1).split(/[㉠-㉩\n➤]|\s[OX]\s*[:：]|정답/)[0];
      if (/^\s*(이에요|예요|이다|입니다)/.test(seg)) continue;
      var ss = seg.split(/(?<=[.])\s+/);
      seg = (ss[0].length < 40 && ss[1] ? ss[0] + ' ' + ss[1] : ss[0]).replace(/[\s,·;:：(（\-–—\/]+$/, '').trim();
      if (/[<>…]|──/.test(seg)) continue;
      if ((seg.split('[[').length) !== (seg.split(']]').length)) seg = cfStripM(seg);
      var p = cfStripM(seg).replace(/^(은|는|이|가|도)?\s*(틀렸어요|맞아요|옳아요|옳지 않아요|틀린 설명이에요|옳은 설명이에요)\.?\s*/, '');
      if (p.length < 10 || /조합|답이 될|들어가|빠졌|빠져|정답/.test(p)) continue;
      if (front && String(front).indexOf(p.replace(/[.\s]+$/, '')) >= 0) continue;
      var x = mk + (/^(은|는|이|가|을|를|과|와|도|만|에|의)[\s.]/.test(seg) ? '' : ' ') + seg;
      if (cfStripM(x).length > cfStripM(best).length) best = x;
    }
    return best;
  }
  /* 12/22: 해설(e)을 표·항목별로 줄 나눠 정리한 문항은 '첫 줄'만 떼어 쓰면 표 머리말만 남는다
     → 카드 뒷면은 그 문항 해설 전체를 줄 경계째 보여 준다 (cfBackParts 가 소제목·글머리표로 그린다) */
  function cfStructured(q) {
    return !!(q && q.cfb);
  }
  function policeCards(q) {
    var out = [], tag = SUBJ[q.s].name + ' · ' + clip(qUnitName(q) || SUBJ[q.s].name, 14);
    var ans = String(q.o[q.a] || '').trim();
    if (q.o.length === 2) {           /* OX 판례·조문 문장 */
      var v = /^O/.test(ans) ? '⭕ O (옳다)' : /^X/.test(ans) ? '❌ X (옳지 않다)' : '';
      var st = fullSent(q.q);
      var oxw = cardWhy(q, -1), ox = cfStripM(oxw);
      if (cfStructured(q)) { var cbO = comboBack(q); if (cbO.plain) { oxw = cbO.marked || cbO.plain; ox = cfStripM(oxw); } }
      var ob = (v || '') + (ox ? (v ? ' · ' : '') + ox : '') || fullSent(cfStripM(q.e));
      /* 정답이 의심되는 문항은 카드 뒷면에도 한 줄로 알린다 — X 판정을 그대로 외우지 않게 (12/14) */
      if (q.chk) { var ck = '⚠️ 확인 필요(정답이 의심되는 문항)'; ob += (ob ? ' · ' : '') + ck; if (oxw) oxw += ' · ' + ck; }
      if (st) out.push({ id: 'q-' + q.i, tag: tag, front: '⭕/❌ ' + cardFront(st), back: ob, bh: (v && oxw) ? v + ' · ' + oxw : '' });
      return out;
    }
    var items = stemItems(q.q);
    if (items.length >= 2) {          /* ㉠, ㉡ … 지문별 카드 — 앞뒤 짝이 1:1로 맞을 때만 쪼갠다 */
      var segs = expSegments(itemExplain(q.e)), judge = comboJudge(q), topic = stemTopic(q.q);
      var rows = [], allOk = true;
      items.forEach(function (it) {
        var sg = segs[it.m] || null;
        var v = (sg && sg.v) || (judge ? judge(it.m) : '');
        /* 판정(O/X)만 확실하면 쪼갠다 — 해설 조각은 그 지문 몫만 쓴다 (2026-12-06 리뷰:
           '옳은 설명으로만 짝지어진 것은?' 같은 머리말 앞면은 떠올릴 단서가 없다) */
        if (!v) allOk = false;
        rows.push({ m: it.m, v: v, t: sg ? sg.t : '', front: it.t });
      });
      if (allOk && cardSplitOk(q) && rows.every(function (r) { return /(다|요|음|함|됨|임|것|[.)])\s*$/.test(r.front) || /\s[-–－]\s*\S/.test(r.front); })) {
        var made = [];
        rows.forEach(function (r) {
          /* 뒷면은 이 지문의 판정 + 이 지문 몫의 해설만 — 다른 지문(Ⓐ·㉢…)의 해설을 끌어오면
             앞면(고전주의 지문)과 뒷면(실증주의 해설)이 어긋난다 (수진 님 12/07 IMG_4224)
             지문 전용 해설이 없을 때도 문항 전체 첫 줄이 이 지문을 콕 집어 말한 줄일 때만 쓴다 */
          var own = itemSeg(segs, r.m);
          if (!own) {
            var shared = backLine(q.e);
            if (shared && sharedMentions(shared, r.m)) own = shared;
          }
          /* 그래도 없으면 해설 속 '㉢ 촉법소년·우범소년이 있을 때에는 … 소년부에 송치하여야 한다'처럼
             이 지문 기호로 시작하는 설명만 떼어 온다 (다음 기호 앞에서 끊으니 다른 지문 해설은 안 섞인다) */
          var ownH = '';
          if (!own) { ownH = itemLoose(q.eh || q.e, r.m, r.front); own = cfStripM(ownH); }
          var rv = r.v === 'O' ? '⭕ O' : '❌ X';
          made.push({
            id: 'q-' + q.i + r.m, tag: tag,
            front: withTopic(cardFront(fullSent(r.front)), topic),
            back: rv + (own ? ' · ' + own : ''),
            bh: ownH ? rv + ' · ' + ownH : ''
          });
        });
        /* 12/11 — 한 지문이라도 해설이 없어 뒷면이 '⭕ O'뿐이면 쪼개지 않는다(아래 통합 카드로) */
        if (made.every(function (c) { return c.back.replace(/^[⭕❌] [OX]/, '').trim(); })) {
          made.forEach(function (c) { out.push(c); });
          return out;
        }
      }
      /* 짝을 맞출 수 없는 박스·조합 문항은 쪼개지 않고 문항 하나로 낸다 */
      var label = '①②③④⑤⑥⑦⑧⑨⑩'.charAt(q.a);
      /* v7.3.7 — 뒷면 = 해설 전문(줄 단위). v7.3.5는 지문 조각을 골라 붙이면서
         · 선지 줄 속 '㉣이 틀렸으니'·'틀린 것은 ㉣ 하나다'를 그 지문 해설로 잡고 (cri-24cg-13·ex26b-cri-01)
         · 해설 속 다른 기호('㉡에 따른')에서 문장을 끊고 (c4579-40-020 '시·도경찰청장(경찰서장 X)은')
         · '옳은 건 ㉢·㉣·㉤ 셋이에요' 같은 요약 줄을 버리고 (ex26b-pol-34)
         · '같은 학파끼리 묶은 것'처럼 O/X가 참·거짓이 아닌 문항에서 맞는 지문(실증주의 내용)에 ❌를 붙였다 (cri-park-607 ㉣·㉤)
         → 해설을 쓴 그대로 보여 주면 빠지는 말도, 잘못 붙는 판정도 없다.
         앞면은 발문 + 지문 목록 — 발문만 있으면 '모두 몇 개인가?'에 답할 단서가 없다 (205장 중 173장) */
      var cb = comboBack(q);
      var head0 = '정답 ' + (label || '') + (ans && !/^[OX]$/.test(ans) ? ' ' + ans : '');
      if (!cb.plain) { var aw = ansWhy(q); if (aw) cb = { plain: stripBoiler(cfStripM(aw)), marked: '' }; }
      out.push({
        id: 'q-' + q.i, tag: tag,
        front: comboFront(q.q),
        back: head0 + (cb.plain ? ' · ' + cb.plain : ''),
        bh: cb.marked ? head0 + ' · ' + cb.marked : ''
      });
      return out;
    }
    var b = cardBlankOf(q);          /* v7.3.8 — 해설 형광펜 핵심어 빈칸 카드 (못 찾으면 아래 ⭕/❌ 카드) */
    if (b) {
      /* 앞면에서 뺀 '(15일 X)' 같은 틀린 값은 뒷면 문장에서 보여 준다 */
      var bk0 = (b.key || '') + (b.contrast ? ' · ' + fullSent(b.full) : (b.note ? ' · ' + fullSent(b.note) : '')), bh0 = '';
      if (cfStructured(q)) { var cbB = comboBack(q); if (cbB.plain) { bk0 = (b.key ? b.key + ' · ' : '') + cbB.plain; if (cbB.marked && b.key) bh0 = b.key + ' · ' + cbB.marked; } }
      out.push({ id: 'q-' + q.i, tag: tag, front: cardFront(fullSent(b.text)), back: bk0, bh: bh0 });
      return out;
    }
    /* 4지선다인데 앞면이 '…가장 적절하지 않은 것은?' 머리말뿐이면 떠올릴 단서가 없고,
       뒷면에 정답(=틀린 지문)이 그대로 나와 틀린 문장을 외우게 된다 (2026-12-06 리뷰)
       → 정답 선지가 문장이면 그 문장을 ⭕/❌ 카드로: 부정문 문항이면 ❌ X + 바로잡은 해설 첫 줄 */
    /* v7.3.8 — 발문 끝 '(판례에 의함)'·'(40.00%)' 괄호 때문에 ⭕/❌ 카드가 안 되고 발문만 남던 230장 */
    var stq0 = stripBoiler(q.q);
    if (ans.length >= 12 && STMT_END.test(ans) && (/(것은|것인가|인가|은가)\s*\?\s*$/.test(stq0) || !/[㉠-㉩]/.test(ans) && /(것은|것인가|인가|은가)\s*\?\s*(?:[(（][^()（）]*[)）]\s*)+$/.test(stq0))) {
      /* 뒷면 = 그 선지 몫의 해설(④ (X) … 줄) — 해설이 선지별 줄로만 돼 있으면 예전엔 판정만 나왔다 (IMG_4277) */
      var isX = isNegQ(q), fw0 = cardWhy(q, Number(q.a) || 0), fl0 = cfStripM(fw0), vv0 = isX ? '❌ X (옳지 않다)' : '⭕ O (옳다)';
      if (cfStructured(q)) { var cbN = comboBack(q); if (cbN.plain) { fw0 = cbN.marked || cbN.plain; fl0 = cfStripM(fw0); } }
      out.push({
        id: 'q-' + q.i, tag: tag,
        front: '⭕/❌ ' + withTopic(cardFront(fullSent(ans)), stemTopic(q.q)),
        back: vv0 + (fl0 ? ' · ' + fl0 : ''),
        bh: fw0 ? vv0 + ' · ' + fw0 : ''
      });
      return out;
    }
    /* v7.3.4: 예전엔 뒷면이 정답 선지 글자뿐이었다(380장, 그중 '옳지 않은 것' 166장은 틀린 보기를 해설 없이 외우게 됨)
       → '정답 ③ 선지 · 그 선지 해설(바로잡는 줄)' */
    var lab0 = '①②③④⑤⑥⑦⑧⑨⑩'.charAt(q.a), why0 = (q.o || []).length >= 2 && ans ? ansWhy(q) : '';
    if (cfStructured(q)) { var cbD = comboBack(q); if (cbD.plain) why0 = cbD.plain; }
    var back0 = ans ? fullSent(cfStripM(ans)) : fullSent(cfStripM(q.e));
    if (ans && lab0 && (q.o || []).length >= 3) back0 = '정답 ' + lab0 + ' ' + back0 + (why0 ? ' · ' + stripBoiler(why0) : '');
    /* v7.3.8 — 앞면이 '…아닌 것은?' 발문뿐이면 떠올릴 단서가 없다 → 지문(㉠…)이 없으면 선지 ①~④를 같이 보여 준다 */
    var fr0 = cardFront(fullSent(q.q));
    if ((q.o || []).length >= 3 && !/[㉠-㉩]/.test(String(q.q || ''))) fr0 += '\n' + q.o.map(function (x, k) { return '①②③④⑤⑥⑦⑧⑨⑩'.charAt(k) + ' ' + cardFront(cfStripM(String(x))); }).join('\n');
    out.push({ id: 'q-' + q.i, tag: tag, front: fr0, back: back0 });
    return out;
  }
  function cardDeck() {
    var sid = S.subj, out = [], sp = subjectPool(sid);
    if (sid === 'gtelp') {
      var nums = checkedNums('gtp33').sort(function (a, b) { return a - b; });
      if (!nums.length) nums = [1];
      nums.forEach(function (n) {
        var g = gpRowOf(n);
        if (!g) return;
        out.push({ id: 'gp' + n, tag: '지텔프 · G-POINT ' + n, front: g.r[1], back: g.r[2], note: g.tip || '' });
      });
      return { cards: out, beginner: false };
    }
    var seen = {};
    sp.pool.forEach(function (q) {
      policeCards(q).forEach(function (c) {
        if (seen[c.front]) return;
        seen[c.front] = 1;
        out.push(c);
      });
    });
    return { cards: out, beginner: sp.beginner };
  }

  var BLANK_STOP = {
    '한다': 1, '된다': 1, '이다': 1, '있다': 1, '없다': 1, '하다': 1, '것이다': 1, '대한': 1, '위한': 1,
    '관한': 1, '따라': 1, '경우': 1, '때문': 1, '그리고': 1, '또는': 1, '및': 1, '등': 1, '수': 1,
    '것': 1, '자': 1, '바': 1, '때': 1, '위해': 1, '하여': 1, '되어': 1, '하지': 1, '있는': 1, '없는': 1,
    '같은': 1, '다른': 1, '모든': 1, '대하여': 1, '대해': 1, '그': 1, '이': 1, '저': 1, '더': 1
  };
  /* 빈칸 핵심어: '명사'로 끝나는 말만 채택 (동사·부사·조사형은 버린다) */
  var STRONG_END = /(성|권|죄|법|규|칙|관|계|원|청|부|처|소|장|론|책|임|벌|범|형|질|설|제|국|표|안|금|액|율|항|조|절|령|적|자|비|력|투|칙|령|원칙|주의|제도|행위|개념|의무|책임|관계|자유|평등|비례|신뢰|조서|증서|문서|규범|법령|질서)$/;
  var BAD_END2 = /(이다|한다|된다|있다|없다|하다|라고|하고자|고자|하면서|하며|하고|되고|되어|하여|으로서|로서|로써|에서|부터|까지|보다|처럼|대로|만큼)$/;
  /* 어미가 잘린 조각 (검증·신뢰할 / 적용하는 / 제시한 …) — 보기·핵심어로 쓰지 않는다 (수진 님 12/03) */
  var BAD_END3 = /(할|하는|되는|한|된|이며|하며|지만|는데|므로|면서|도록|하게|하여|해서|하고|하지|한다|된다|이다|있다|없다|같은|따라|대한|위한|관한|로서|로써|에서|부터|까지|보다|처럼|대로|만큼|이면|하면|되면|이고|이며|이므로|어서|아서|려면|다면|보면|지면)$/;
  function nounishKey(c) {
    c = String(c || '').trim();
    if (c.length < 3 || c.length > 14) return false;
    if (!/^[가-힣]/.test(c)) return false;
    if (/[\[\]【】「」『』(){}<>"'“”…=]/.test(c)) return false;
    if (BLANK_STOP[c]) return false;
    if (BAD_END2.test(c) || BAD_END3.test(c)) return false;
    if (/(은|는|이|가|을|를|의|에|로|와|과|도|만|서|써|께)$/.test(c)) return false;
    if (c.indexOf('·') >= 0) {
      var parts = c.split('·').filter(Boolean);
      if (parts.length < 2) return false;
      if (parts.length > 4) return false;
      return parts.every(function (p) { return p.length >= 3 && !BAD_END2.test(p) && !BAD_END3.test(p) && !/(은|는|이|가|을|를|의|에|로|와|과|도)$/.test(p); });
    }
    return true;
  }
  /* 해설에서 오늘 외울 핵심 한 줄 (문장을 자르지 않고 첫 문장 통째로) */
  function firstMeaningfulLine(e) {
    var lines = String(e || '').split(/\n+/).map(function (x) { return x.trim(); });
    for (var i = 0; i < lines.length; i++) {
      var x = lines[i].replace(/\[\[/g, '').replace(/\]\]/g, '').replace(/\s+/g, ' ').trim();
      if (x.length < 10) continue;
      if (/^(정답|답)\s*[0-9①-④]/.test(x)) continue;
      if (/^[①-⑳]/.test(x)) continue;
      if (/^[㉠-㉩]/.test(x)) continue;
      if (/^[·:：\-–—[]/.test(x)) continue;
      if (/[㉠-㉩①-⑳]/.test(x)) continue;
      if (MEMO_BAD_WORD.test(x)) continue;
      return x;
    }
    return '';
  }
  /* 지문별 카드에 쓸 해설 — '① (X) … ④ (O) …' 선지 평가줄은 이 지문(㉠㉡) 설명이 아니라
     선지 설명이므로, 기호별 해설이 따로 있을 때는 그 줄을 뺀다 (수진 님 12/07) */
  function itemExplain(e) {
    var lines = String(e || '').split(/\n+/);
    var isOpt = function (l) { return /^\s*[①-④]\s*[\(（]/.test(l); };
    var rest = lines.filter(function (l) { return !isOpt(l); });
    if (rest.some(function (l) { return /[㉠-㉩]/.test(l); })) return rest.join('\n');
    return String(e || '');
  }
  /* 이 지문(㉠…) 몫의 해설만 골라 낸다 — 다른 지문 해설은 끌어오지 않는다 (수진 님 12/07 IMG_4224)
     지문 전용 해설이 없으면 '㉠은 … , ㉡은 …'처럼 한 줄에 묶인 설명에서 이 지문 몫만 떼고,
     그것도 없으면 빈 값(뒷면은 판정만 나간다) */
  function tidyPart(s, mk) {
    s = String(s || '').replace(/^[\)）.,:：\-–—\s]+/, '').trim();
    s = s.replace(/^\((?:O|X|o|x)\)\s*/, '');
    s = s.replace(/[\s·,;:\-–—\/]+$/, '').trim();
    if (!s) return '';
    if (/^(은|는|이|가|을|를|과|와|도|만|에|의|께)\s/.test(s)) s = mk + s;
    return s.length >= 6 ? s : '';
  }
  function itemSeg(segs, mk) {
    var own = (segs[mk] && segs[mk].t) || '';
    if (own && own.indexOf(mk) < 0 && !/[㉠-㉩]/.test(own)) return tidyPart(own, mk);
    var best = own ? tidyPart(own.split(/[㉠-㉩]/)[0], mk) : '';
    Object.keys(segs).forEach(function (k) {
      if (k === mk) return;
      var at = segs[k].t.indexOf(mk);
      if (at < 0) return;
      var p = tidyPart(segs[k].t.slice(at + 1).split(/[㉠-㉩]/)[0], mk);
      if (p.length > best.length) best = p;
    });
    return best;
  }
  /* 문항 전체 설명 첫 줄이 이 지문까지 함께 말한 줄인지 — '(㉠)'·'㉠㉡'처럼 묶어 말한 목록만
     쓴다. '㉠ 범죄자로 …'처럼 다른 지문 설명으로 시작하는 줄은 쓰지 않는다 (수진 님 12/07) */
  function sharedMentions(line, mk) {
    var s = String(line || '');
    if (!s || /^[㉠-㉩]/.test(s)) return false;
    var at = s.indexOf(mk);
    if (at < 0) return false;
    var prev = at ? s.charAt(at - 1) : '';
    return prev === '(' || prev === '[' || prev === '（' || /[㉠-㉩]/.test(prev);
  }
  /* 카드 뒷면용 해설 첫 줄 — 기호를 가리키는 줄도 쓸 수 있다(문항 전체 카드) */
  function backLine(e) {
    var lines = String(e || '').replace(/\[\[|\]\]/g, '').split(/\n+/), ell = '';
    for (var i = 0; i < lines.length; i++) {
      var x = lines[i].replace(/\s+/g, ' ').trim();
      if (x.length < 12) continue;
      if (/^(정답|답)\s*[0-9①-④①-⑳]/.test(x)) continue;
      if (/^[①-⑳]/.test(x)) continue;
      var x2 = x.replace(/^[OX]\s*[:：]\s*/, '').replace(/^해설\s*[:：]\s*/, '').trim();   /* 'X : …' '해설 : …' 머리말만 떼고 내용은 쓴다 */
      if (x2 !== x) { if (x2.length < 12) continue; x = x2; }
      /* 12/11 — '해설 : ① 쇼와 맥케이는 …'처럼 선지 번호가 남은 줄은 번호·(O)/(X) 표시만 떼고 내용을 쓴다.
         번호는 화면에 안 보이므로 그대로 두면 '선지 ①'과 헷갈린다 */
      var x3 = x.replace(/^[①-⑳]\s*/, '').replace(/^[(\[]\s*[OX]\s*[)\]]\s*/, '').trim();
      if (x3 !== x) { if (x3.length < 12) continue; x = x3; }
      if (/^[·:：\-–—[]/.test(x)) continue;
      /* 12/11 — 자료에서 잘린 줄('…'로 끝남)은 뒤에 같은 말의 온전한 줄('해설 : …')이 또 있다.
         잘린 줄을 교정문으로 쓰면 문맥이 끊기므로 뒤 줄로 넘어가되, 뒤에 쓸 줄이 없으면 그 줄을 쓴다 */
      if (/…\s*$/.test(x)) { if (!ell) ell = x; continue; }
      return x;
    }
    return ell;
  }
  function keyTokenIdx(toks, explain) {
    var best = -1, bs = 0, ex = String(explain || '');
    toks.forEach(function (w, i) {
      var raw = String(w);
      /* 맨 앞 낱말은 빈칸으로 뚫지 않는다 — 앞뒤 문맥이 없으면 문제가 안 된다 (수진 님 12/03) */
      if (i === 0) return;
      /* 대괄호 조각·머리말은 빈칸 후보에서 제외 */
      if (/[\[\]【】「」『』]/.test(raw)) return;
      var c = raw.replace(/^[「『(\[]+/, '').replace(/[.,;:!?'"”’)\]}】]+$/g, '');
      if (!nounishKey(c)) return;
      if (/^(?:제?\d+조(?:의\d+)?|제\d+[항호]|§)/.test(c)) return;   /* v7.3.7 — '제70조'·'제17조' 같은 조문 번호는 시험이 묻는 내용이 아니다 */
      var strong = STRONG_END.test(c) || c.indexOf('·') >= 0;
      var inEx = ex && ex.indexOf(c) >= 0;
      if (!strong) return;
      var sc = c.length + (inEx ? 5 : 0) + (c.indexOf('·') >= 0 ? 2 : 0);
      if (sc > bs) { bs = sc; best = i; }
    });
    return bs >= 4 ? best : -1;
  }
  /* 빈칸 문장 다듬기 — 괄호 머리말·정답 표시·선지 번호를 걷어 낸다 (수진 님 12/03) */
  function blankClean(src) {
    var s = String(src || '');
    s = s.replace(/\[\[|\]\]/g, ' ');
    s = s.replace(/^\s*[\[【「『][^\]】」』]{0,60}[\]】」』]\s*/, ' ');   /* [관찰법 · 사례연구] 같은 머리말 */
    s = s.replace(/\s*[\[\]【】]\s*/g, ' ');                            /* 남은 대괄호 글자는 지우고 속말은 살린다 */
    s = s.replace(/^\s*(?:정답|답)\s*[0-9①-④]\s*[.)·:：-]?\s*/, ' ');
    s = s.replace(/^\s*[①-⑳]\s*/, ' ');
    s = s.replace(/\((?:O|X)\)/gi, ' ');
    s = s.replace(/^\s*(?:(?!\S*[가-힣])\S+\s+)+/, ' ');                /* 앞머리 기호·영문 찌꺼기(+ would have been …) */
    s = s.replace(/^\s*[·,.:;\-–—]+\s*/, ' ');
    return s.replace(/\s+/g, ' ').trim();
  }
  function blankFromText(src) {
    var clean = blankClean(src);
    if (!clean) return null;
    if (clean.indexOf('…') >= 0 || clean.indexOf('...') >= 0) return null;   /* 중간에 잘린 문장은 쓰지 않는다 */
    var toks = clean.split(/\s+/).filter(Boolean);
    if (toks.length < 4) return null;
    var bi = keyTokenIdx(toks, '');
    if (bi < 0) return null;
    var key = toks[bi].replace(/^[「『(\\[]+/, '').replace(/[.,;:!?'"”’)\]}】]+$/g, '');
    if (!nounishKey(key)) return null;
    /* 문장은 한 글자도 자르지 않고 끝까지 보여 준다 — 빈칸은 앞뒤 문맥으로 꾸는 것 */
    var text = toks.map(function (w, i) { return i === bi ? '( ____ )' : w; }).join(' ');
    return { text: text.trim(), key: key };
  }
  function expSentences(e) {
    var raw = String(e || '').replace(/\s+/g, ' ');
    raw = raw.replace(/다\.\s/g, '다.|').replace(/[.。]\s/g, '.|');
    return raw.split('|').map(function (x) { return x.trim(); }).filter(function (x) {
      if (x.length < 12 || x.length > 220) return false;
      if (/(적중모의고사|모의고사|난이도|켈리 카페|해설\s*:|출처|저작권)/.test(x)) return false;
      if (/^(해석|풀이|오답|원문)\s*[:：]/.test(x)) return false;   /* 보강 해설의 라벨 줄은 빈칸·카드 재료로 쓰지 않는다 */
      var digits = (x.match(/[0-9]/g) || []).length;
      if (digits / x.length > 0.22) return false;
      return true;
    });
  }
  /* 빈칸 카드 뒷면 — 빈칸에 들어간 말이 실제로 나오는 해설 문장만 붙인다 (수진 님 12/06) */
  function noteForKey(q, key) {
    if (!key) return '';
    var ss = expSentences(q.e);
    for (var i = 0; i < ss.length; i++) {
      if (ss[i].indexOf(key) < 0) continue;
      var x = ss[i].replace(/\[\[/g, '').replace(/\]\]/g, '').replace(/\s+/g, ' ').trim();
      x = x.replace(/^[①-⑩]\s*[\(（]?\s*[OX]?\s*[\)）]?\s*/, '').replace(/^[①-⑩]\s+/, '').trim();
      if (x.length >= 12) return x;
    }
    return '';
  }
  /* 빈칸 문장이 '그는·이는'으로 시작하면 주어가 사라져 무슨 말인지 알 수 없다 (수진 님 12/06 IMG_4155)
     → 원문항(q·보기·해설)에서 그 문장 앞에 나온 학자·이론 이름을 찾아 '[따르드]'처럼 붙인다 */
  var PRON_START = /^(그는|그가|그의|그녀는|이는|이를|이에|이것은|그것은|이러한|이런|그런|이 같은|이와|당시|여기서|이때|이는)\s/;
  var BLANK_NAME_SET = null;
  function blankNameSet() {
    if (BLANK_NAME_SET) return BLANK_NAME_SET;
    var set = {};
    try {
      (SCHOLARS || []).forEach(function (o) {
        [o.n, o.a || ''].forEach(function (v) {
          String(v).split('·').forEach(function (p) {
            p = p.replace(/\(.*$/, '').trim();
            if (p.length >= 2 && p.length <= 10) set[p] = 1;
          });
        });
      });
    } catch (e) {}
    ['타르드', '따르드', '서덜랜드', '리스트', '슈나이더', '크레취머', '셸던', '허쉬', '코헨', '머튼',
     '뒤르켐', '베카리아', '벤담', '롬브로조', '페리', '가로팔로', '케틀레', '게리', '콩트', '고링',
     '애그뉴', '레머트', '베커', '샘슨', '윌슨', '켈링', '클락', '브레이스웨이트', '헤이건', '폴락',
     '사이크스', '마차', '버지스', '에이커스', '글레이저', '나이', '토비', '갓프레드슨', '모핏', '패터슨'
    ].forEach(function (n) { set[n] = 1; });
    BLANK_NAME_SET = set;
    return set;
  }
  function blankSubjOf(q, sent) {
    var set = blankNameSet();
    var e = String((q && q.e) || ''), at = e.indexOf(String(sent || '').slice(0, 24));
    var pools = [];
    if (at > 0) pools.push(e.slice(0, at));
    pools.push(String((q && q.q) || ''));
    for (var p = 0; p < pools.length; p++) {
      var best = '', bestAt = -1;
      Object.keys(set).forEach(function (nm) {
        var i = pools[p].lastIndexOf(nm);
        if (i > bestAt) { bestAt = i; best = nm; }
      });
      if (best) return best;
    }
    return '';
  }
  function blankOf(q) {
    var tag = SUBJ[q.s].name + ' · ' + clip(qUnitName(q) || '', 14);
    var ans = String(q.o[q.a] || '');
    /* 부정문('…옳지 않은 것은?')의 정답 선지는 틀린 지문이다 — 그 문장으로 빈칸 카드를 만들면
       틀린 문장을 카드 앞면에 외우게 되므로 해설(바로잡은 문장)에서만 만든다 (2026-12-06) */
    var b = isNegQ(q) ? null : blankFromText(ans);
    if (b) {
      var bt = b.text;
      if (PRON_START.test(bt)) {
        var sb0 = blankSubjOf(q, ans);
        if (sb0) bt = '[' + sb0 + '] ' + bt;
      }
      return { id: q.i, key: b.key, text: bt, tag: tag, full: blankClean(ans), note: noteForKey(q, b.key), from: '정답 지문' };
    }
    var ss = expSentences(q.e);
    for (var i = 0; i < ss.length; i++) {
      var b2 = blankFromText(ss[i]);
      if (!b2) continue;
      var txt2 = b2.text;
      if (PRON_START.test(txt2)) {
        /* 주어를 찾지 못하면 대명사만 남은 문장은 빈칸으로 쓰지 않는다 */
        var sb = blankSubjOf(q, ss[i]);
        if (!sb) continue;
        txt2 = '[' + sb + '] ' + txt2;
      }
      var triv = /^[OX]\s*[(（]/.test(ans) || ans.length < 8;
      /* '정답 · 정답 선지' 메모는 긍정문에서만 — 부정문의 정답 선지는 틀린 지문이라 카드에 남기지 않는다.
         해설 문장에서 만든 빈칸은 그 문장이 정답 선지가 아닐 수 있으므로, 정답 선지가 정말 그 빈칸을
         답하는지(키가 들어 있는지) 확인된 때만 메모를 붙인다 (수진 님 12/07 — 앞뒤 주체 엇갈림) */
      var noteTxt = blankClean(ans);
      var noteOk = !triv && !isNegQ(q) && noteTxt.length >= 8 && noteTxt.indexOf(b2.key) >= 0;
      return { id: q.i, key: b2.key, text: txt2, tag: tag, full: blankClean(ss[i]), note: noteOk ? ('정답 · ' + noteTxt) : '', from: '해설' };
    }
    return null;
  }
  /* v7.3.8 — 빈칸 카드는 해설 [[형광펜]] 구절에서만 만든다 (수진 님 12/12 "형광펜 핵심 구절이 있으면 그걸 빈칸으로, 없으면 OX")
     · 형광펜 구절이 짧은 명사구('5명 이내'·'이중 방어선')면 구절째, 길면 그 안의 짧은 핵심어 하나만 뚫는다
     · 핵심어 = 숫자+단위 / 학자 이름 / '…성·…권·…주의'처럼 개념어로 끝나는 명사. '경우·규정·영향' 같은 일반어·서술어는 뚫지 않는다
     · 읽을 줄 = 해설 머리줄 + 정답 선지 줄 (다른 선지 줄은 이 문항의 답이 아니다)
     · 앞면 문장에 '(15일 X)'처럼 틀린 값이 붙어 있으면 앞면에서는 빼고 뒷면에 온전히 보여 준다 — 빈칸 옆 오답은 힌트가 된다 */
  var HLB_NUM = /^\d[\d,.]*\s*(?:년|개월|월|주|일|시간|분|초|명|인|회|개|배|%|퍼센트|만원|천만원|억원|원|세|미터|m|km|cm|kg|등급|급|단계|차|호봉|년간|일간|일분)$/;
  var HLB_PART = /(으로서|으로써|에게서|에서는|에서도|으로는|에게는|에서|에게|으로|부터|까지|보다|처럼|이나|이란|이라|은|는|이|가|을|를|의|에|와|과|도|만|로|나|란)$/;
  var HLB_COP = /(이에요|예요|이다|입니다|이고|이며|이라서|이므로|이지만|이었다|였다|이었어요|였어요|이라고|라고|이라는|라는|이니까요|이니까|니까요|이잖아요|이라면|이어야|이어서|인데|이면|임|이야)$/;
  var HLB_GENERIC = { '경우': 1, '규정': 1, '판례': 1, '증거': 1, '조치': 1, '영향': 1, '원인': 1, '능력': 1, '기능': 1, '성향': 1,
    '방향': 1, '주장': 1, '설명': 1, '내용': 1, '대상': 1, '의미': 1, '요소': 1, '사회': 1, '사람': 1, '행위': 1, '방법': 1,
    '결과': 1, '문제': 1, '관계': 1, '상태': 1, '정도': 1, '범위': 1, '요건': 1, '사유': 1, '목적': 1, '이유': 1, '사실': 1,
    '부분': 1, '기준': 1, '근거': 1, '처분': 1, '절차': 1, '이론': 1, '학자': 1, '범죄': 1, '처벌': 1, '법률': 1, '국가': 1,
    '다음': 1, '자체': 1, '주체': 1, '규정이': 1, '인정': 1, '해당': 1, '필요': 1, '가능': 1, '대표': 1, '특징': 1, '입장': 1,
    '견해': 1, '비판': 1, '강조': 1, '관점': 1, '측면': 1, '요인': 1, '현상': 1, '과정': 1, '경향': 1, '형태': 1, '유형': 1, '비교적': 1, '일반적': 1, '구체적': 1, '기본적': 1, '원칙적': 1, '직접적': 1, '전반적': 1, '대체적': 1 };
  var HLB_TAIL = /^(?:은|는|이|가|을|를|의|에|와|과|도|만|로|으로|에서|에게|부터|까지|보다|처럼|이나|나|란|이란|라는|이라는|라고|이라고|이에요|예요|이다|입니다|이며|이고|인|에는|에도|으로서|으로써|과의|와의|에서의|으로의|로의|이라|라|임|이야|이죠|죠|이었다|였다|이었어요|였어요|에게서|께|께서|들|들은|들이|들을|들의|이에|에의|으로부터|로부터|이니까요|이잖아요|이라면|이어야|이어서|인데|이면|이니|이며|이란|을|만으로|만이|과는|와는|에서도|에서는|으로는|에게는|로서|이므로|이지만)$/;
  function hlbStem(tok) {
    var core = String(tok || '').replace(/^["'‘“「『<〈(（\[]+/, '').replace(/[.,;:!?"'’”」』>〉)）\]]+$/, '');
    if (!core || /[()（）\[\]]/.test(core)) return null;
    var stem = core, tail = '';
    var m = stem.match(HLB_COP);
    if (m && stem.length - m[0].length >= 2) { tail = m[0]; stem = stem.slice(0, -m[0].length); }
    else {
      m = stem.match(HLB_PART);
      if (m && stem.length - m[0].length >= 2) { tail = m[0]; stem = stem.slice(0, -m[0].length); }
    }
    return { core: core, stem: stem, tail: tail };
  }
  function hlbScore(stem, tail) {
    if (!stem || /^제/.test(stem) && /\d/.test(stem)) return 0;
    if (HLB_NUM.test(stem)) return 11;
    var names = blankNameSet();
    if (names[stem]) return 11;
    if (HLB_GENERIC[stem] || !nounishKey(stem) || /[^가-힣·]/.test(stem) || /(요|다|까|죠|네)$/.test(stem)) return 0;
    if (/적$/.test(stem) && /^(으로|으로는|이다|인)$/.test(tail || '')) return 0;   /* '원천적으로·효율적으로' 같은 꾸밈말은 핵심어가 아니다 */
    var sc = Math.min(stem.length, 8) + (STRONG_END.test(stem) ? 3 : 0) + (stem.indexOf('·') >= 0 ? 2 : 0);
    return sc >= 6 ? sc : 0;
  }
  /* 짧은 명사구 형광펜이면 구절째 뚫는다: 3낱말·12글자 이하, 마지막 말 말고는 조사가 안 붙은 명사·숫자 */
  function hlbWhole(h) {
    var toks = h.split(/\s+/).filter(Boolean);
    if (!toks.length || toks.length > 3 || h.replace(/\s+/g, '').length > 12 || toks.length === 1 || /["'‘’“”「」『』()（）\[\]<>〈〉]/.test(h)) return null;
    var last = hlbStem(toks[toks.length - 1]);
    if (!last || HLB_COP.test(last.core) && !last.tail) return null;
    var lastOk = HLB_NUM.test(last.stem) || /^(이내|이상|이하|미만|초과|이전|이후)$/.test(last.stem) || nounishKey(last.stem) || last.stem.length >= 2 && /^[가-힣]+$/.test(last.stem) && !BAD_END2.test(last.stem) && !BAD_END3.test(last.stem);
    if (!lastOk || /(다|요|함|됨|음)$/.test(last.stem)) return null;
    for (var i = 0; i < toks.length - 1; i++) {
      var t = hlbStem(toks[i]);
      if (!t || t.tail || !(HLB_NUM.test(t.stem) || /^[가-힣·]{2,}$/.test(t.stem)) || BAD_END3.test(t.stem) || BAD_END2.test(t.stem)) return null;
    }
    var key = toks.slice(0, -1).concat([last.stem]).join(' ');
    var best = 0;
    toks.slice(0, -1).map(hlbStem).concat([last]).forEach(function (t) { best = Math.max(best, hlbScore(t.stem)); });
    if (!best) return null;
    return { key: key, tail: last.tail, score: best + 2 };
  }
  function hlBlankOf(q) {
    var eh = String((q && (q.eh || q.e)) || '');
    if (eh.indexOf('[[') < 0) return null;
    var lab = '①②③④⑤⑥⑦⑧⑨⑩'.charAt(q.a);
    var lines = eh.replace(/\r/g, '').split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
    var cand = lines.filter(function (l) { return !/^[①-⑳㉠-㉩]/.test(cfStripM(l).trim()) && !/^(?:정답|답)\s*[①-⑩0-9]/.test(cfStripM(l).trim()); });
    lines.forEach(function (l) { if (lab && cfStripM(l).trim().indexOf(lab) === 0) cand.push(l); });
    var best = null;
    cand.forEach(function (line, li) {
      var sents = line.replace(/([다요음함됨]\.|[.。])\s+/g, '$1\u0003').split('\u0003');
      sents.forEach(function (sent) {
        var re = /\[\[([^\]]+)\]\]/g, m;
        while ((m = re.exec(sent))) {
          var h = m[1], pick = null, w = hlbWhole(h);
          if (w) pick = { key: w.key, tail: w.tail, score: w.score, from: 0, to: h.length - w.tail.length, whole: true };
          var toks = h.split(/(\s+)/), pos = 0;
          toks.forEach(function (tk) {
            if (/^\s*$/.test(tk)) { pos += tk.length; return; }
            var st = hlbStem(tk);
            var sc = st ? hlbScore(st.stem, st.tail) : 0;
            if (sc && (!pick || sc > pick.score)) {
              var off = tk.indexOf(st.stem);
              pick = { key: st.stem, tail: st.tail, score: sc, from: pos + off, to: pos + off + st.stem.length, whole: false };
            }
            pos += tk.length;
          });
          if (!pick) continue;
          var at = m.index + 2;
          var raw = sent.slice(0, at + pick.from) + '\u0002' + sent.slice(at + pick.to);
          var plain = raw.replace(/\[\[|\]\]/g, '').replace(/^(?:해설|풀이|해석|[OX])\s*[:：]\s*/, '');
          var front = blankClean(plain.replace(/\s*[(（][^()（）]{1,40}?\s*X\s*[)）]/g, ''));
          var full = blankClean(plain.replace('\u0002', pick.key));
          if (front.indexOf('\u0002') < 0) continue;
          /* 빈칸이 낱말 가운데서 시작·끝나면 안 된다 ('생물학적 본질주[[…]]의라는') — 뒤에 붙는 말은 조사·서술격만 */
          var pi = plain.indexOf('\u0002'), before = plain.charAt(pi - 1), after = (plain.slice(pi + 1).match(/^[^\s.,;:!?)\]'"’”」』(（·]*/) || [''])[0];
          if (/[가-힣A-Za-z0-9]/.test(before) || after && !HLB_TAIL.test(after)) continue;
          /* '( ____ )이 아닌 5년 이상'처럼 빈칸이 틀린 쪽이면 거꾸로 외운다 */
          if (/\u0002\S{0,4}\s*(?:아니|아닌|X\b|×)/.test(front)) continue;
          if (!/(다|요|음|함|됨|임|것)[.)）]?\s*$|[.)）]\s*$/.test(front)) continue;
          var fr = front.replace('\u0002', '');
          if (fr.length < 12 || front.length > 220 || front.indexOf('…') >= 0 || /[㉠-㉩]/.test(fr) || /^[①-⑳]/.test(fr)) continue;
          if (front.split(/\s+/).length < 4 || /^\S*\u0002/.test(front)) continue;
          if (fr.indexOf(pick.key) >= 0) continue;                  /* 같은 말이 앞면에 또 있으면 답이 보인다 */
          if (/(적중모의고사|모의고사|난이도|출처|저작권|정답은|이 문제)/.test(fr)) continue;
          if (PRON_START.test(front)) {
            var sb = blankSubjOf(q, full);
            if (!sb) continue;
            front = '[' + sb + '] ' + front; full = '[' + sb + '] ' + full;
          }
          var sc2 = pick.score + (li === 0 ? 2 : 0);
          if (!best || sc2 > best.score) best = { score: sc2, key: pick.key, text: front.replace('\u0002', '( ____ )'), full: full, whole: pick.whole, contrast: front !== blankClean(plain).replace(/\s+/g, ' ') };
        }
      });
    });
    if (!best) return null;
    var tag = SUBJ[q.s].name + ' · ' + clip(qUnitName(q) || '', 14);
    return { id: q.i, key: best.key, text: best.text, tag: tag, full: best.full, note: '', from: '형광펜', whole: best.whole, contrast: best.contrast };
  }
  /* 카드·빈칸 탭 공용: 예전에 빈칸 카드가 되던 문항만 형광펜 빈칸으로 (없으면 null → ⭕/❌·문항 카드) */
  function cardBlankOf(q) { return blankOf(q) ? hlBlankOf(q) : null; }
  function blankDeck() {
    var sid = S.subj, out = [], sp = subjectPool(sid);
    if (sid === 'gtelp') {
      var nums = checkedNums('gtp33').sort(function (a, b) { return a - b; });
      if (!nums.length) nums = [1];
      nums.forEach(function (n) {
        var g = gpRowOf(n);
        if (!g) return;
        out.push({ id: 'gp' + n, key: g.r[2], text: 'G-POINT ' + n + ' · ' + g.r[1] + ' → ( ____ )', tag: '지텔프 · G-POINT ' + n, full: g.r[1] + ' → ' + g.r[2], note: g.tip || '' });
      });
      return { blanks: out, beginner: false };
    }
    var seen = {};
    sp.pool.forEach(function (q) {
      /* v7.3.8 — 빈칸 탭은 문항 수는 그대로 두고, 해설 형광펜에 핵심어가 있으면 그 말을 뚫는다 */
      var b0 = blankOf(q), b = b0 ? (hlBlankOf(q) || b0) : null;
      if (!b || seen[b.text]) return;
      seen[b.text] = 1;
      out.push(b);
    });
    return { blanks: out, beginner: sp.beginner };
  }

  /* ---------- 보스 문제 ---------- */
  function bossPool(excludeIds) {
    var p = scopeQPool(S.subj).filter(function (q) { return excludeIds.indexOf(q.i) < 0; });
    if (!p.length) p = beginnerPool(S.subj).filter(function (q) { return excludeIds.indexOf(q.i) < 0; });
    p.sort(function (a, b) {
      var wa = (S.wrong[a.i] || {}).c || 0, wb = (S.wrong[b.i] || {}).c || 0;
      var oa = S.qok[a.i] || 0, ob = S.qok[b.i] || 0;
      if (wb !== wa) return wb - wa;
      return oa - ob;
    });
    return p;
  }

  /* ---------- 자주 쓰는 라벨(이름 바꾸기 쉽게 상수화) ---------- */
  var XP_LABEL = 'P';

  /* ---------- G-POINT 표 (모달·탭 공용) ---------- */
  function gpTableHtml(inline) {
    var h = inline ? '<div class="gp-note">조건(힌트)은 <b class="gp-cond">파랑</b>, 정답 공식은 <b class="gp-ans">노랑</b>. 항목을 누르면 그 포인트 기출이 나와요.</div>' : '';
    if (!inline) {
      h += '<div class="gp-jump">';
      GP_TABLE.forEach(function (grp, gi) {
        h += '<button class="gp-jbtn" data-goto="' + gi + '">' + esc(grp.g) + '</button>';
      });
      h += '</div>';
    }
    GP_TABLE.forEach(function (grp, gi) {
      h += '<div class="gp-group" id="gp-g' + gi + '"><div class="gp-group-h">' + esc(grp.g) + '</div>';
      grp.rows.forEach(function (r) {
        var cnt = gpQuestions(Number(r[0])).length;
        h += '<button class="gp-row" data-gp="' + esc(r[0]) + '">' +
          '<span class="gp-no">' + esc(r[0]) + '</span>' +
          '<span class="gp-cnt' + (cnt ? '' : ' zero') + '">' + (cnt ? '기출 ' + cnt : '기출 없음') + '</span>' +
          '<span class="gp-body"><span class="gp-cond">' + esc(r[1]) + '</span>' +
          '<span class="gp-ans">👉 ' + esc(r[2]) + '</span></span>' +
          '<span class="gp-go">▶</span></button>';
      });
      if (grp.tip) h += '<div class="gp-tip">💡 ' + esc(grp.tip) + '</div>';
      h += '</div>';
    });
    return h;
  }
  function bindGpRows(root) {
    $$('.gp-row', root || document).forEach(function (b) {
      b.onclick = function () { sfx('tap'); startGp(Number(b.getAttribute('data-gp'))); };
    });
  }
  function gpQuestions(n) {
    return D.questions.filter(function (q) { return q.s === 'gtelp' && Number(q.gp) === Number(n); });
  }

  /* ============================================================
     ⚖️ 경찰 과목 조문·숫자·두문자 암기표
     · 2026. 11. 현행 법령 원문(국가법령정보센터)을 직접 확인해 적은 것만 넣는다
     · rows = [조건(파랑), 정답·숫자(노랑), 근거 조문, 두문자·주의]
     ============================================================ */
  /* ============================================================
     ⚖️ 경찰 3과목 핵심표 (2026-12-05 전면 개편 · 수진 님 요청)
     · 학자 이름은 경찰공무원 시험에 실제 나오는 한글 표기만 쓴다(영문 0개).
     · 👉 줄글 대신 '항목 : 핵심' · 낱말 묶음 · 짧은 줄로 끊어 한눈에 읽히게.
     · 대조 개념(1차/2차, 고전/실증, 기속/재량 …)은 좌우 비교 카드로.
     · rows 한 줄 = { k 항목, w 학자·근거, v 핵심 한 줄, c 낱말 묶음, b 줄 목록, t 암기 }
       또는 { cmp:{ h 제목, cols:[{h,d:[…]}] } }
     · u = 단원 이름(앱의 실제 단원 체계와 같게) → 화면 위 단원 필터
     ============================================================ */
  var LAW_TABLE = {
    cri: [
      { u: '범죄의 개념과 정의', g: '범죄란 무엇인가', tip: '형식은 법, 실질은 사회 — 둘을 바꿔 묻는 선지가 많다', rows: [
        { k: '형식적 의미의 범죄', w: '형법', v: '법률이 범죄로 정한 행위 = 구성요건 해당 + 위법 + 책임', t: '법이 정한 것만' },
        { k: '실질적 의미의 범죄', v: '사회에 해로운 반사회적 행위', b: ['기준 : 사회유해성·반사회성', '쓰임 : 입법·법 개정의 기준'], t: '법이 아니라 사회' },
        { cmp: { h: '형식적 의미 ↔ 실질적 의미', cols: [
          { h: '형식적 의미', d: ['법률이 범죄로 규정', '구성요건·위법·책임', '형사제재의 전제'] },
          { h: '실질적 의미', d: ['사회에 해로운 행위', '법 개정·입법의 기준'] }
        ] } },
        { k: '범죄와 비행', b: ['범죄소년 : 14세 이상 19세 미만', '촉법소년 : 10세 이상 14세 미만 — 형사책임 없음', '우범소년 : 10세 이상 14세 미만 — 비행의 우려'], t: '나이 10 · 14 · 19' },
        { k: '범죄학의 성격', c: ['경험적', '이론적', '통합적'], b: ['원인론 + 대책론을 함께 다룸'], t: '원인 + 대책' }
      ] },
      { u: '범죄학의 발전과 연구방법', g: '고전주의 ↔ 실증주의', tip: '행위 중심이면 고전, 행위자 중심이면 실증', rows: [
        { cmp: { h: '고전주의 ↔ 실증주의', cols: [
          { h: '고전주의', d: ['베카리아·벤담', '자유의지 = 선택', '행위 중심', '형벌의 억제·비례', '처벌로 예방'] },
          { h: '실증주의', d: ['롬브로조·페리·가로팔로', '결정론 = 원인', '행위자 중심', '원인 진단·치료', '교정으로 예방'] }
        ] } },
        { k: '베카리아', w: '1764', b: ['자유의지 : 이익과 고통을 계산해 범죄 선택', '형벌 : 범죄의 이익보다 커야 억제', '3요소 : 신속·확실·비례'], t: '『범죄와 형벌』 1764' },
        { k: '벤담', w: '공리주의', b: ['공리주의 : 최대 다수의 최대 행복', '파놉티콘 : 보이지 않는 감시', '형벌 : 쾌락보다 고통이 크게'], t: '공리주의·파놉티콘' },
        { k: '롬브로조', w: '1876', b: ['생래적 범죄인 : 태어날 때부터 범죄자', '근거 : 격세유전·안면 특징'], t: '『범죄인』 1876' },
        { k: '페리·가로팔로', w: '실증학파', b: ['페리 : 범죄포화의 법칙', '가로팔로 : 자연범 ↔ 법정범'], t: '이탈리아 실증학파 3인' }
      ] },
      { u: '범죄학의 발전과 연구방법', g: '연구방법', rows: [
        { cmp: { h: '횡단적 연구 ↔ 종단적 연구', cols: [
          { h: '횡단적', d: ['한 시점에 여러 집단 비교', '원인 추론이 약함'] },
          { h: '종단적', d: ['같은 집단을 장기 추적', '코호트 연구', '원인·발달 추론에 강함'] }
        ] } },
        { k: '주요 연구방법', c: ['실험', '준실험', '사례연구', '참여관찰', '면접·설문'], t: '원인 규명은 실험·종단' }
      ] },
      { u: '범죄의 측정과 암수범죄', g: '3대 측정도구', tip: '무엇을 세는지가 다르다 — 인지 / 자기보고 / 피해', rows: [
        { cmp: { h: '공식통계 · 자기보고 · 피해자조사', cols: [
          { h: '공식통계', d: ['경찰·검찰 인지 기준', '암수범죄 많음', '기관 통제에 좌우'] },
          { h: '자기보고', d: ['본인이 직접 응답', '청소년 비행 파악', '과소·과대 보고'] },
          { h: '피해자조사', d: ['피해 경험을 직접 조사', '암수 추정 가능', '기억 왜곡·무기억'] }
        ] } },
        { k: '암수범죄', w: '다크피겨', b: ['뜻 : 공식통계에 잡히지 않은 범죄', '원인 : 신고 회피 / 경찰 미인지 / 통계 조작', '보정 : 피해자조사로 추정'], t: '안 잡힌 범죄' },
        { k: '통계의 함정', b: ['건수와 피해자 수를 섞으면 안 됨', '범죄율 = 인구 10만 명당', '신고율이 오르면 통계도 오른다'], t: '신고↑ → 통계↑' }
      ] },
      { u: '고전주의·억제이론', g: '억제이론', tip: '확실성이 엄격성보다 강하다 — 이 한 줄이 핵심', rows: [
        { k: '베카리아 형벌 3요소', w: '베카리아 1764', c: ['신속성', '확실성', '비례성'], v: '셋 중 확실성이 가장 강한 억제력', t: '신·확·비' },
        { k: '벤담 형벌 3요소', w: '벤담 · 억제이론', c: ['확실성', '엄중성', '신속성'], v: '베카리아와 명칭이 다르다 — 엄중성(엄격성)', t: '확·엄·신' },
        { cmp: { h: '일반억제 ↔ 특별억제', cols: [
          { h: '일반억제', d: ['사회 전체에 경고', '처벌을 보여 본보기'] },
          { h: '특별억제', d: ['범죄자 개인 억제', '처벌 경험이 재범을 막음'] }
        ] } },
        { k: '처벌의 역설', b: ['엄격성만 높이면 억제력이 약해짐', '구금 경험은 낙인·학습으로 재범을 늘리기도'], t: '억제 ↔ 낙인' },
        { k: '합리적 선택이론', w: '코니시·클라크 1986', b: ['범죄 = 비용과 이익의 계산', '대책 : 상황을 바꿔 이익을 줄임'], t: '선택 → 상황' }
      ] },
      { u: '고전주의·억제이론', g: '일상활동이론', rows: [
        { k: '일상활동이론', w: '코헨·펠슨 1979', c: ['동기화된 범죄자', '적절한 대상', '보호자의 부재'], v: '3요소가 같은 시간·장소에 겹칠 때 범죄' , t: '동·대·보' },
        { k: '적절한 대상', c: ['가치', '이동성', '가시성', '접근성'], t: '값·옮김·보임·접근' },
        { k: '억제이론의 한계', b: ['이익 계산이 어려운 충동범을 설명 못 함', '구조·환경 문제를 개인 책임으로 돌림'] }
      ] },
      { u: '생물학적·심리학적 원인론', g: '생물학적 원인론', tip: '체형은 중배엽, 유전은 쌍생아 — 숫자보다 짝이 포인트', rows: [
        { k: '생래적 범죄인', w: '롬브로조', b: ['태어날 때부터 타고난 범죄자', '안면·두개골 특징으로 판별'], t: '격세유전' },
        { k: '체형이론', w: '셀던', c: ['내배엽', '중배엽', '외배엽'], b: ['내배엽 : 비만·온순', '중배엽 : 근육질·활동적 — 범죄 다발', '외배엽 : 마르고 예민'], t: '내중외' },
        { k: '가족·쌍생아 연구', b: ['일란성 쌍생아 : 범죄 일치율이 높음', '범죄자 가계 연구 : 유전 가능성'], t: '유전 ↔ 환경' },
        { k: '신경생리 연구', b: ['전두엽 손상 → 충동 통제 저하', '호르몬·신경전달물질의 영향'] }
      ] },
      { u: '생물학적·심리학적 원인론', g: '심리학적 원인론', rows: [
        { k: '정신분석', w: '프로이트', c: ['이드', '에고', '슈퍼에고'], b: ['이드 : 본능·쾌락', '에고 : 현실 조정', '슈퍼에고 : 도덕·양심'], t: '이드·에고·슈퍼에고' },
        { k: '정신분석의 범죄 설명', b: ['에고·슈퍼에고가 약하면 충동을 못 눌러 범죄', '지나친 억압은 신경증적 범죄로'], t: '통제 실패' },
        { k: '성격이론', w: '아이젠크', c: ['외향성', '신경증', '정신병질'], b: ['성격 차원의 조합으로 범죄 성향을 설명'] },
        { k: '애착이론', w: '볼비', b: ['초기 모자 애착이 결여되면 반사회적으로', '애착 결핍과 비행의 관계'] },
        { k: '사회학습이론', w: '반두라', b: ['관찰·모방으로 공격행동을 학습', '강화가 학습을 굳힘'], t: '보고 배운다' }
      ] },
      { u: '사회구조이론', g: '아노미·긴장이론', tip: '뒤르켐은 규범, 머튼은 목표와 수단 — 주어가 다르다', rows: [
        { k: '아노미이론', w: '뒤르켐 1897', b: ['급격한 사회변동 → 규범 약화 → 아노미', '범죄는 사회의 정상적 현상이라고 봄'], t: '『자살론』 1897' },
        { k: '긴장이론', w: '머튼 1938', b: ['문화적 목표(성공)와 제도적 수단의 괴리', '목표는 같은데 기회가 달라 긴장'], t: '목표 ↔ 수단' },
        { k: '머튼 적응양식 5', c: ['동조', '혁신', '의례', '도피', '반항'], t: '동·혁·의·도·반' },
        { k: '일반긴장이론', w: '애그뉴 1992', v: '긴장 3유형', c: ['목표달성의 실패', '긍정적 자극의 소멸(=제거·상실)', '부정적 자극의 발생(=제시·출현)'], t: '부정적 자극이 가장 큼 · 실·소·발' },
        { k: '혁신형', b: ['목표는 인정, 수단은 거부', '수단 대신 범죄로 성공을 추구'], t: '혁신 = 범죄' }
      ] },
      { u: '사회구조이론', g: '하위문화이론', rows: [
        { k: '비행하위문화', w: '코헨 1955', b: ['하층 소년의 지위좌절', '반동형성 : 중산층 가치를 뒤집음', '비공리적·악의적 비행'], t: '반동형성' },
        { k: '차별적 기회구조', w: '클로워드·올린 1960', c: ['범죄적', '갈등적', '도피적'], b: ['합법적 기회가 막히면 비합법적 기회로'], t: '3하위문화' },
        { k: '하위계층 문화 6관심사', w: '밀러 1958', c: ['말썽', '강인함', '영악함', '흥분추구', '운명주의', '자율성'], t: '말·강·영·흥·운·자' }
      ] },
      { u: '사회구조이론', g: '사회해체론', rows: [
        { k: '동심원 5지대', w: '파크·버지스', c: ['중심업무', '전이', '근로자주거', '주거', '통근'], v: '전이지대의 범죄율이 가장 높다 — 실증 확인은 쇼·맥케이', t: '파·버 5지대 / 전이는 쇼·맥' },
        { k: '해체 3요인', c: ['빈곤', '이질성', '이동성'], t: '빈·이·이' }
      ] },
      { u: '사회과정이론', g: '학습이론', tip: '접촉 → 동일시 → 강화 → 중화 순으로 확장됐다', rows: [
        { k: '차별적 접촉이론', w: '서덜랜드 1939', b: ['친밀한 집단과의 상호작용으로 범죄를 학습', '학습 내용 : 범죄 기술 + 동기·합리화', '9명제로 정리'], t: '9명제' },
        { k: '차별적 동일시', w: '글레이저', b: ['직접 접촉이 없어도 준거인물을 동일시하며 학습'] },
        { k: '차별적 강화', w: '버지스·에이커스', b: ['차별접촉 + 학습 + 강화', '보상과 처벌이 행동을 강화'] },
        { k: '중화기술 5', w: '사이크스·맛차 1957', c: ['책임부인', '가해부인', '피해부인', '비난자 비난', '상위가치 충성'], t: '책·가·피·비·상' },
        { k: '드리프트론', w: '맛차', b: ['비행은 자유와 통제 사이를 떠도는 상태', '중화로 죄책감을 잠시 끔'] }
      ] },
      { u: '사회과정이론', g: '통제이론', rows: [
        { k: '사회유대이론', w: '허쉬 1969', c: ['애착', '전념', '참여', '신념'], v: '사회와의 유대가 약할수록 비행', t: '애·전·참·신' },
        { k: '자기통제이론', w: '갓프레드슨·허쉬 1990', b: ['낮은 자기통제 + 범죄 기회 = 범죄', '자기통제는 어릴 때 양육으로 형성', '범죄는 청소년기에 몰리고 지속'], t: '통제 + 기회' },
        { k: '봉쇄이론', w: '레클리스', b: ['내적 봉쇄 : 자기통제·자아강도', '외적 봉쇄 : 가족·친구·사회 유대'] }
      ] },
      { u: '사회과정이론', g: '낙인이론', tip: '낙인은 사람을 바꾼다 — 1차는 원인, 2차는 결과', rows: [
        { k: '낙인론', w: '레머트', b: ['1차 이탈 : 원인과 무관한 최초의 일탈', '낙인 → 2차 이탈 : 정체성이 되어버림'] },
        { cmp: { h: '1차 이탈 ↔ 2차 이탈', cols: [
          { h: '1차 이탈', d: ['원인은 다양함', '아직 낙인 없음', '누구에게나 있을 수 있음'] },
          { h: '2차 이탈', d: ['낙인 뒤의 일탈', '주변인으로 재규정', '정체성화'] }
        ] } },
        { cmp: { h: '재통합적 수치 ↔ 낙인적 수치', cols: [
          { h: '재통합적 수치', d: ['브레이스웨이트 1989', '비행은 수치, 사람은 수용', '공동체로 복귀'] },
          { h: '낙인적 수치', d: ['사람 자체를 낙인', '하위문화로 밀어냄', '재범을 부름'] }
        ] } },
        { k: '악의 극화', w: '태넌바움', b: ['작은 일탈을 점점 크게 규정', '낙인의 시작점'] },
        { k: '낙인이론 비판', b: ['낙인 없이도 재범은 생긴다', '원인보다 과정 설명에 치우침'] }
      ] },
      { u: '갈등·발달·통합이론', g: '갈등이론', rows: [
        { k: '문화적 갈등', w: '셀린', b: ['서로 다른 규범의 충돌이 범죄를 만든다', '이주·식민지 상황에서 두드러짐'] },
        { k: '집단갈등', w: '볼드', b: ['집단 간 이해가 충돌', '준거집단과의 갈등에 주목'] },
        { k: '권력·정치경제', w: '터크·퀴니', b: ['터크 : 권력관계가 범죄를 규정', '퀴니 : 범죄는 권력자의 정의'] },
        { k: '마르크스주의', b: ['범죄는 계급 갈등의 산물', '자본주의 구조가 범죄를 만든다'] }
      ] },
      { u: '갈등·발달·통합이론', g: '발달·통합이론', rows: [
        { k: '발달이론', w: '모핏', b: ['생애지속형 : 신경심리 결함, 어릴 때 시작해 지속', '청소년기한정형 : 또래 영향, 성인이 되면 중단'], t: '지속형 ↔ 한정형' },
        { k: '연령등급이론', w: '샘슨·라웁', b: ['생애 과정의 사회유대·사회자본', '결혼·취업이 전환점'] },
        { k: '통합이론', b: ['여러 이론을 결합해 설명', '상호작용·잠재특질·공식-비공식 통제 등'] }
      ] },
      { u: '범죄예방과 CPTED', g: '예방의 단계', tip: '대상이 누구냐로 1·2·3차를 가른다', rows: [
        { cmp: { h: '1차 · 2차 · 3차 예방', cols: [
          { h: '1차', d: ['환경·사회조건', '일반 시민 대상'] },
          { h: '2차', d: ['잠재 범죄자', '위험지역·조기 개입'] },
          { h: '3차', d: ['재범 방지', '교정·치료'] }
        ] } },
        { k: '상황적 예방 3원리', w: '코니시·클라크', c: ['노력 증가', '위험 증가', '보상 감소'] },
        { k: '범죄전이', w: '레페토', c: ['공간', '시간', '전술', '목표물', '기능'], t: '공시전목기' }
      ] },
      { u: '범죄예방과 CPTED', g: 'CPTED·방어공간', rows: [
        { k: 'CPTED 5원칙', w: '환경설계', c: ['자연적 감시', '영역성 강화', '활동의 활성화', '접근통제', '유지관리'], t: '자·영·활·접·유' },
        { k: '방어공간', w: '뉴먼', c: ['영역성', '자연적 감시', '이미지', '환경'], t: '뉴먼 4원칙' },
        { k: '거리의 눈', w: '제이콥스', b: ['자연적 감시 = 사람들의 시선', '도시 설계로 감시를 높임'] }
      ] },
      { u: '교정·소년사법·피해자', g: '교정', rows: [
        { k: '교정 4이념', c: ['응보', '억제', '교화', '사회복귀'], t: '응·억·교·사' },
        { cmp: { h: '응보 ↔ 교화', cols: [
          { h: '응보', d: ['과거 범행에 상응하는 고통', '형벌 자체가 목적'] },
          { h: '교화', d: ['교육으로 개선', '재범 방지가 목적'] }
        ] } }
      ] },
      { u: '교정·소년사법·피해자', g: '소년사법', tip: '번호가 커질수록 무거운 처분 — 4~7호가 보호관찰 결합', rows: [
        { k: '보호처분', b: ['1호 감호위탁 · 2호 수강명령 · 3호 사회봉사명령', '4호 단기 보호관찰 · 5호 장기 보호관찰', '6호 아동복지시설 등 위탁 · 7호 병원·요양소·의료재활소년원 위탁', '8호 1개월 이내 소년원 · 9호 단기 소년원 · 10호 장기 소년원'], t: '1~10호(소년법§32①)' },
        { k: '소년법 나이', b: ['범죄소년 : 14세 이상 19세 미만', '촉법소년 : 10세 이상 14세 미만', '우범소년 : 10세 이상 14세 미만'] }
      ] },
      { u: '교정·소년사법·피해자', g: '피해자', rows: [
        { k: '피해자학', w: '한스 폰 헨티히', b: ['피해자 유발·촉진 등 피해자의 역할을 연구', '피해자와 가해자의 상호작용에 주목'] },
        { k: '회복적 사법', c: ['피해자', '가해자', '지역사회'], b: ['처벌보다 피해 회복·관계 회복', '대화·배상이 중심'] }
      ] }
    ],
    pol: [
      { u: '경찰의 개념과 임무', g: '경찰의 개념', tip: '대륙은 목적, 영미는 조직 — 이 한 줄로 갈린다', rows: [
        { cmp: { h: '대륙법계 ↔ 영미법계', cols: [
          { h: '대륙법계', d: ['목적·기능 중심', '경찰 = 내무행정 전반', '경찰국가의 경험', '광의의 경찰'] },
          { h: '영미법계', d: ['실정법·조직 중심', '경찰 = 집행기관', '시민 자치 전통', '협의의 경찰'] }
        ] } },
        { k: '실질적 의미의 경찰', b: ['권력적 명령·강제로 공공의 안녕·질서 유지', '목적 : 소극목적(위험방지)'], t: '권력적 · 소극목적' },
        { k: '경찰의 임무', w: '경찰관 직무집행법 §2', c: ['생명·신체·재산 보호', '범죄 예방·진압·수사', '교통 단속', '공공의 안녕·질서 유지'], t: '보호·수사·교통·질서' },
        { k: '경찰의 수단', c: ['명령', '강제', '비권력적 활동'], b: ['권력적 수단은 법률의 근거가 필요'] }
      ] },
      { u: '경찰의 사상·윤리·인권', g: '경찰 사상·윤리', tip: '필의 원칙과 부패이론은 매년 한 문제씩 나온다', rows: [
        { k: '필의 경찰 원칙', w: '로버트 필 1829', b: ['경찰의 기본 임무는 범죄 예방', '효율은 범죄·무질서의 부재로 판단', '무력 사용은 최후 수단', '경찰은 법 집행자이자 서비스 제공자'], t: '1829 런던 수도경찰' },
        { k: '부패이론', b: ['썩은 사과설 : 개인의 자질 문제', '전체사회가설(윌슨) : 조직·사회 구조 문제', '미끄러운 경사로(셔먼) : 작은 일탈이 큰 부패로'], t: '개인 ↔ 구조' },
        { k: '인권 기준', b: ['세계인권선언 1948', '경찰관 행동강령 1979', '국가인권위원회 : 경찰 인권 침해 진정'], t: '1948 · 1979' },
        { k: '윤리 확보 수단', b: ['내부 : 교육·감사·징계', '외부 : 인권위·소청·정보공개·언론'] },
        { k: '정치적 중립', w: '헌법 §7②', b: ['공무원은 정치적 중립을 지켜야 함', '정치운동 금지는 신분상 의무'] }
      ] },
      { u: '경찰의 역사', g: '한국 경찰의 연혁', tip: '1894 → 1900 → 1910, 숫자 세 개만 확실히', rows: [
        { k: '근대 경찰의 시작', b: ['1894 갑오개혁 : 경무청 설치 — 최초의 근대 경찰', '1900 경부 설치 : 경찰과 군부 분리', '1910 조선총독부 경무총감부'], t: '1894 경무청' },
        { k: '광복 이후', b: ['1945 미군정 : 경무국', '1946 경무부', '1948 정부 수립 : 내무부 치안국', '1974 치안본부', '1991 경찰청'], t: '45·46·48·74·91' },
        { k: '자치경찰', b: ['2006 제주 자치경찰 시범', '2021 전국 자치경찰제 시행', '2021 국가수사본부 출범'], t: '2006 제주 → 2021 전국' }
      ] },
      { u: '경찰행정법 총칙', g: '법원과 경찰권', tip: '법규명령은 국민을 묶고, 행정규칙은 조직을 묶는다', rows: [
        { cmp: { h: '법규명령 ↔ 행정규칙', cols: [
          { h: '법규명령', d: ['법규성 있음', '국민을 구속', '법률의 위임 필요'] },
          { h: '행정규칙', d: ['법규성 없음', '조직 내부를 구속', '법원 구속력 없음'] }
        ] } },
        { k: '경찰권의 근거', b: ['조직법적 근거 : 경찰의 사무·권한', '작용법적 근거 : 개별적 수권조항이 필요'], t: '작용법 근거 없으면 침해 금지' },
        { k: '경찰권의 한계', b: ['법규상 한계 : 법률·조약', '조리상 한계 : 소극목적·비례·평등·책임'] },
        { k: '비례원칙 3', c: ['적합성', '필요성', '상당성'], t: '적·필·상' },
        { k: '행정행위의 효력', c: ['공정력', '구성요건적 효력', '존속력', '강제력'], t: '공·구·존·강' },
        { cmp: { h: '무효 ↔ 취소', cols: [
          { h: '무효', d: ['중대하고 명백한 하자', '처음부터 효력 없음'] },
          { h: '취소', d: ['그 밖의 위법', '취소할 수 있는 행위'] }
        ] } }
      ] },
      { u: '경찰공무원법', g: '계급·임용', rows: [
        { k: '경찰 계급 11개', c: ['순경', '경장', '경사', '경위', '경감', '경정', '총경', '경무관', '치안감', '치안정감', '치안총감'], t: '순→경→사→위→감→정→총→무→감→정감→총감' },
        { k: '임용권자', b: ['총경 이상 : 경찰청장 추천 → 국무총리 → 대통령 임용', '경정 이하 : 경찰청장 임용'], t: '총경 이상 대통령' }
      ] },
      { u: '경찰공무원법', g: '징계·권익', tip: '중징계 4 + 경징계 2, 강등은 3개월', rows: [
        { k: '징계 6종', c: ['파면', '해임', '강등', '정직', '감봉', '견책'], t: '중징계 4 + 경징계 2' },
        { k: '강등의 효과', b: ['1계급 아래로 내림', '3개월 직무정지', '보수 전액 감'], t: '3개월 · 전액 감' },
        { k: '소청·고충', b: ['소청심사 : 처분사유 설명서를 받은 날부터 30일', '고충심사 : 30일 이내 청구'], t: '둘 다 30일' },
        { k: '신분상 의무', c: ['영예제한', '비밀엄수', '청렴', '정치운동 금지', '품위유지', '집단행위 금지'], t: '영·비·청·정·품·집' },
        { k: '직무상 의무', c: ['종교중립', '친절공정', '복종', '직무전념(성실)', '법령준수'], t: '종·친·복·직·법' }
      ] },
      { u: '경찰작용법', g: '기속과 재량', tip: '재량은 비례·평등·신뢰보호·부당결부로 통제', rows: [
        { cmp: { h: '기속행위 ↔ 재량행위', cols: [
          { h: '기속행위', d: ['법이 요건·내용을 정함', '선택의 여지 없음', '벗어나면 위법'] },
          { h: '재량행위', d: ['법이 선택의 여지', '일탈·남용하면 위법', '예 : 위험 발생 방지'] }
        ] } },
        { k: '재량 통제 원칙', c: ['비례', '평등', '신뢰보호', '부당결부금지'] },
        { k: '행정행위의 종류', c: ['명령적', '형성적', '확인적', '공증적'] },
        { k: '행정지도', b: ['비권력적 사실행위', '상대방의 임의 협력이 필요', '불이행에 불이익을 주면 위법'], t: '임의성·비강제성' },
        { cmp: { h: '즉시강제 ↔ 강제집행', cols: [
          { h: '즉시강제', d: ['의무 없이 급박하게 직접', '예 : 위험 발생 방지'] },
          { h: '강제집행', d: ['의무 불이행을 강제', '대집행·이행강제금'] }
        ] } }
      ] },
      { u: '경찰관직무집행법', g: '직무집행법 숫자', tip: '6 · 24 · 10 — 이 세 숫자만 확실히', rows: [
        { k: '불심검문', w: '§3', b: ['정지·질문 : 6시간을 넘겨 머물게 못 함', '동행 시 : 장소·목적·이유 설명, 가족·친지 통지', '증표 제시 + 소속·성명'], t: '6시간' },
        { k: '보호조치', w: '§4', b: ['경찰관서 보호 : 24시간 초과 금지', '임시영치 : 10일 초과 금지', '구호대상 3호 : 정신착란·술취한 자 / 자살 시도자 / 미아·병자·부상자'], t: '보호 24 · 영치 10' },
        { k: '위험 발생 방지', w: '§5', b: ['천재·사변·인공구조물의 위험 등', '경찰관의 판단으로 필요한 조치', '손실은 국가가 보상'], t: '경찰관 재량' },
        { k: '범죄의 예방과 제지', w: '§6', b: ['범죄행위가 목전에 행해지려 할 때 제지', '무기 사용은 위해를 수반할 때'], t: '목전 · 제지' },
        { k: '경찰장비 사용', b: ['위해성 장비 : 위원회 심의', '필요한 최소한으로 사용', '사용 결과를 보고'] }
      ] },
      { u: '행정절차·정보공개·행정강제', g: '기간 숫자', tip: '심판 90/180, 소송 90/1년 — 짝으로 외운다', rows: [
        { k: '정보공개', b: ['결정 : 청구를 받은 날부터 10일 이내', '연장 : 10일 이내 한 번 더', '이의신청 : 30일 이내'], t: '10 + 10' },
        { k: '행정심판', b: ['청구 : 안 날 90일 / 있은 날 180일', '재결 : 접수 후 90일 이내(30일 연장 가능)'], t: '90 · 180 · 90' },
        { k: '행정소송', b: ['제소 : 안 날 90일 / 있은 날 1년', '집행부정지가 원칙'], t: '90 · 1년' },
        { k: '국가배상', b: ['손해·가해자를 안 날 3년', '불법행위가 있은 날 10년'], t: '3년 · 10년' },
        { k: '행정절차', b: ['처분기준을 공표', '사전통지 + 의견제출 기회(10일 이상)', '이유를 제시'], t: '10일 이상' },
        { k: '행정강제의 종류', c: ['대집행', '이행강제금', '직접강제', '강제징수', '즉시강제'], t: '강제집행 4 + 즉시강제' }
      ] },
      { u: '각론·생활안전', g: '생활안전 법령', tip: '가정폭력·아동학대·스토킹은 경찰 조치와 법원 조치를 짝으로', rows: [
        { k: '경비업 5종', c: ['시설경비', '호송경비', '신변보호', '기계경비', '특수경비'] },
        { k: '즉결심판', b: ['대상 : 20만원 이하 벌금·구류·과료', '경찰서장이 청구'], t: '20만원 이하' },
        { cmp: { h: '가정폭력 — 경찰 ↔ 법원', cols: [
          { h: '긴급임시조치', d: ['경찰이 응급 시', '퇴거·접근금지'] },
          { h: '임시조치', d: ['법원이 결정', '검사가 청구'] }
        ] } },
        { k: '아동학대', b: ['응급조치 : 학대 현장에서 즉시', '긴급임시조치 : 검사 청구 → 법원'] },
        { cmp: { h: '스토킹 — 경찰 ↔ 법원', cols: [
          { h: '긴급응급조치', d: ['경찰이 즉시', '100m 이내 접근금지 등'] },
          { h: '잠정조치', d: ['법원이 결정', '유치·접근금지'] }
        ] } },
        { k: '실종아동', b: ['실종아동등 : 신고·수색', '지문 등 사전등록제', '실종경보 발령'] }
      ] },
      { u: '각론·수사·경비', g: '집회·시위', tip: '720 → 48 → 48 → 10 → 24 순서로 흐른다', rows: [
        { k: '신고', w: '집시법 §6①', v: '시작 720시간 전부터 48시간 전까지', t: '720 ~ 48' },
        { k: '금지통고', w: '§8①', v: '신고서를 접수한 때부터 48시간 이내', t: '48시간' },
        { k: '이의신청', w: '§9', b: ['통고를 받은 날부터 10일 이내', '재결은 접수 후 24시간 이내'], t: '10일 · 24시간' },
        { k: '다중범죄', b: ['다수인이 집단으로 법령을 위반', '공공기관 점거·불법 시위'] }
      ] },
      { u: '각론·수사·경비', g: '수사·경비', rows: [
        { k: '수사의 원칙', b: ['임의수사가 원칙', '강제수사는 법률의 근거 + 영장', '수사의 비례·적정'], t: '임의수사 원칙' },
        { k: '체포', b: ['현행범 : 범행 현장·추적 중', '긴급체포 : 사전영장을 받을 수 없을 때', '체포 후 48시간 안에 구속영장 청구'], t: '48시간' },
        { k: '구속기간', w: '§202·§203', b: ['사법경찰관 : 10일', '검사 : 10일', '각각 그 안에 인치·공소제기'], t: '10 + 10' },
        { k: '유치장', b: ['경찰서장이 관리', '피의자 접견·교통의 보장'] }
      ] }
    ],
    crim: [
      { u: '죄형법정주의·적용범위', g: '죄형법정주의', tip: '파생원칙 5개를 먼저 세고 문제로 들어간다', rows: [
        { k: '죄형법정주의 의의', w: '§1', v: '범죄와 형벌은 법률로 정한다', b: ['파생원칙 : 명확성·유추해석 금지·관습형법 금지', '절대적 불확정형벌 금지 · 소급효 금지'], t: '명·유·관·절·소' },
        { k: '시간적 적용', w: '§1①·②', b: ['행위시법이 원칙', '신법이 가벼우면 신법을 적용(경한법)'], t: '행위시법 원칙' },
        { k: '장소적 적용', w: '§2·§3', b: ['원칙 : 속지주의', '제한적 속지주의 : 선박·항공기(§3)', '예외 : 속인·보호·세계주의'], t: '속지 → 속인·보호·세계' }
      ] },
      { u: '위법성·책임', g: '위법성 조각사유', tip: '현·부·상 세 요건을 먼저 확인', rows: [
        { k: '정당방위', w: '§21', c: ['현재의 침해', '부당한 침해', '상당한 이유'], b: ['자기·타인의 법익을 방위', '과잉방위 : 감경 또는 면제'], t: '현·부·상' },
        { k: '긴급피난', w: '§22', b: ['자기·타인의 법익에 대한 현재의 위난', '상당한 이유 + 최소 침해'] },
        { k: '의무의 충돌', w: '§23', b: ['두 의무가 동시에 요구', '정당한 행위면 위법성 조각'] },
        { k: '자구행위', w: '§24', b: ['청구권 보전이 불가능할 때', '상당한 이유'] },
        { k: '정당행위', w: '§20', b: ['법령에 의한 행위·업무로 인한 행위', '사회상규에 위배되지 않는 행위'] }
      ] },
      { u: '미수·공범·죄수', g: '미수·공범', tip: '중지미수만 필요적 감면 — 나머지는 임의적', rows: [
        { k: '미수의 종류', c: ['장애미수', '중지미수', '불능미수'], b: ['장애미수 : 임의적 감경 (§25)', '중지미수 : 필요적 감면 (§26)', '불능미수 : 수단·대상의 착오 (§27)'], t: '중지만 필요적' },
        { k: '예비·음모', b: ['원칙적으로 처벌하지 않음', '각칙에 규정된 경우만 처벌'] },
        { k: '공동정범', w: '§30', b: ['공동의 의사 + 기능적 행위지배', '교사범·종범과 구별'], t: '공동의사 + 지배' },
        { k: '교사·종범', b: ['교사범 : 교사가 없으면 범죄도 없었을 것 (§31)', '종범 : 필요적 감경 (§32②)'], t: '종범은 필요적' },
        { k: '공범과 신분', w: '§33', b: ['신분 없는 자 : 보통 형으로 처벌', '신분 있는 자 : 신분범의 형'] }
      ] },
      { u: '미수·공범·죄수', g: '죄수', rows: [
        { k: '상상적 경합', w: '§40', v: '한 행위로 여러 죄 → 가장 무거운 죄의 형', t: '1행위 · 최중죄' },
        { k: '경합범', w: '§38①2', v: '가장 무거운 죄의 장기·다액의 1/2까지 가중', t: '1/2 가중' },
        { k: '법조경합', b: ['하나의 행위가 여러 법조에 해당하나 1죄', '택일·흡수·보충 관계'] }
      ] },
      { u: '형벌·유예', g: '형벌의 종류와 기간', tip: '숫자는 기간·벌금액·단위까지 함께 외운다', rows: [
        { k: '형벌 9종', w: '§41', c: ['사형', '징역', '금고', '자격상실', '자격정지', '벌금', '구류', '과료', '몰수'], t: '사·징·금·자·자·벌·구·과·몰' },
        { k: '징역·금고', w: '§42', b: ['1개월 이상 30년 이하', '가중하면 50년까지'], t: '1 · 30 · 50' },
        { k: '자격정지', w: '§44①', v: '1년 이상 15년 이하' },
        { k: '구류·과료', w: '§46·§47', b: ['구류 : 1일 이상 30일 미만', '과료 : 2천원 이상 5만원 미만'] },
        { k: '벌금', w: '§45', v: '5만원 이상 (감경하면 5만원 미만도 가능)' }
      ] },
      { u: '형벌·유예', g: '유예·가석방·시효', tip: '선고유예 2년, 집행유예 1~5년 — 여기서 갈린다', rows: [
        { k: '선고유예', w: '§59·§60', b: ['대상 : 1년 이하 징역·금고·자격정지·벌금', '기간 : 2년이 지나면 면소 간주', '보호관찰 : 1년'], t: '2년 → 면소' },
        { k: '집행유예', w: '§62', b: ['대상 : 3년 이하 징역·금고 또는 500만원 이하 벌금', '기간 : 1년 이상 5년 이하'], t: '1 ~ 5년' },
        { k: '가석방', w: '§72·§73의2', b: ['무기형 : 20년이 지나야', '유기형 : 형기의 1/3', '기간 중 : 보호관찰'], t: '20년 · 1/3' },
        { k: '형의 시효', w: '§78', b: ['무기 20년 · 10년 이상 15년', '3년 이상 10년 · 3년 미만 7년', '벌금·몰수 5년 · 구류·과료 1년'], t: '사형 시효는 폐지' },
        { k: '자수·자복', w: '§52', b: ['자수 : 발각 전에 스스로', '자복 : 발각 후에 자백', '임의적 감면'] }
      ] },
      { u: '각론 · 생명·신체·성', g: '생명·신체', tip: '상해는 생리적 기능 훼손, 폭행은 유형력 행사', rows: [
        { k: '살인', w: '§250', b: ['보통살인 : 5년 이상의 징역', '존속살해 : 가중 (§251)'] },
        { cmp: { h: '상해 ↔ 폭행', cols: [
          { h: '상해', d: ['생리적 기능 훼손', '상해죄 §257'] },
          { h: '폭행', d: ['유형력 행사만', '기능 훼손 없음'] }
        ] } },
        { k: '과실치사상', w: '§268', b: ['업무상 과실 : 가중', '중과실 : 가중'] },
        { k: '강간·추행', w: '§297·§298', b: ['강간 : 폭행·협박 + 간음', '추행 : 폭행·협박 + 추행'] }
      ] },
      { u: '각론 · 생명·신체·성', g: '명예·주거', rows: [
        { k: '명예훼손', w: '§307', b: ['사실 적시 : 허위가 아니어도 성립', '허위 사실 : 가중 (§307②)', '공연성이 필요'], t: '공연성' },
        { k: '주거침입', w: '§319', b: ['사람이 거주하는 건조물·선박·항공기', '침입 = 사실상 평온의 침해'] }
      ] },
      { u: '각론 · 재산죄', g: '재산죄 비교', tip: '점유가 넘어갔는지 — 절도와 횡령을 가르는 한 줄', rows: [
        { cmp: { h: '절도 ↔ 횡령', cols: [
          { h: '절도', d: ['타인 점유를 침탈', '점유가 넘어가지 않음'] },
          { h: '횡령', d: ['보관 중 자기 점유', '점유가 이미 넘어옴'] }
        ] } },
        { k: '사기 성립 5요소', w: '§347', c: ['기망', '착오', '처분행위', '재산상 이익·손해', '인과관계'], t: '기·착·처·이·인' },
        { cmp: { h: '사기 ↔ 공갈', cols: [
          { h: '사기', d: ['기망 → 착오', '임의 처분'] },
          { h: '공갈', d: ['폭행·협박 → 공포심', '임의 처분'] }
        ] } },
        { k: '강도', w: '§333', b: ['폭행·협박 + 재물 탈취', '준강도 : 절도 후 폭행·협박 (§335)'], t: '준강도' },
        { k: '배임', w: '§355②', b: ['타인의 사무를 처리하는 자', '임무 위배 + 재산상 손해'] },
        { k: '장물', w: '§362', b: ['재산범죄로 취득한 물건', '선의취득한 장물도 횡령죄'] }
      ] },
      { u: '각론 · 사회적 법익', g: '공무원범죄·공공', tip: '적법한 직무집행이어야 공무집행방해가 성립', rows: [
        { k: '공무집행방해', w: '§136', b: ['직무집행이 적법할 때 성립', '위법한 직무집행 방해는 불성립'] },
        { k: '뇌물', w: '§129·§130', b: ['수뢰 : 직무에 관한 부정한 청탁', '사전수뢰·제3자뇌물·수뢰후부정처사'] },
        { k: '직무유기', w: '§122', b: ['직무 수행을 거부', '묵인·유기'] },
        { k: '사문서위조', w: '§231', b: ['행사할 목적이 필요', '위조와 변조를 구별'] },
        { k: '방화', w: '§164', b: ['현주건조물 : 가중', '일반건조물·공용건조물 구별'] }
      ] },
      { u: '수사 절차', g: '수사의 기본', tip: '구속 10+10, 고소 6개월은 단골 숫자', rows: [
        { k: '수사의 원칙', b: ['임의수사가 원칙', '강제수사는 법률의 근거 + 영장', '수사의 비례·적정'] },
        { k: '구속기간', w: '§202·§203', b: ['사법경찰관 : 10일', '검사 : 10일', '각각 그 안에 인치·공소제기'], t: '10 + 10' },
        { k: '체포', b: ['현행범 : 현장·추적 중', '긴급체포 : 사전영장 불가 시', '체포 후 48시간 안에 영장 청구'], t: '48시간' },
        { k: '고소·고발', b: ['고소 : 피해자 등이 청구', '고소기간 : 범인을 안 날부터 6개월', '고발 : 제3자가'], t: '6개월' },
        { k: '공소시효', w: '§249', b: ['사형 25년 · 무기 15년', '장기 10년 이상 10년 · 10년 미만 7년', '장기 5년 미만 5년'] }
      ] },
      { u: '증거법', g: '증거능력', tip: '위법수집증거 배제와 전문법칙을 먼저', rows: [
        { k: '증거능력의 기본', b: ['위법수집증거 : 원칙적으로 배제', '전문법칙 : 원칙적으로 증거능력 없음', '자백 : 보강증거가 필요 (§310)'] },
        { k: '피의자신문조서', w: '§312③', v: '피고인 또는 변호인이 내용을 인정할 때에만 증거로 사용' },
        { k: '전문진술 예외', w: '§314', b: ['사망·질병·외국거주·소재불명 등', '특히 신빙할 수 있는 상태', '두 요건이 모두 필요'], t: '두 요건 모두' },
        { k: '자유심증', w: '§308', b: ['증거의 증명력은 법관의 자유 판단', '자백의 증명력은 제한'] }
      ] }
    ]
  };
  var LAW_UNIT_ORDER = {
    cri: ['범죄의 개념과 정의', '범죄학의 발전과 연구방법', '범죄의 측정과 암수범죄', '고전주의·억제이론', '생물학적·심리학적 원인론', '사회구조이론', '사회과정이론', '갈등·발달·통합이론', '범죄예방과 CPTED', '교정·소년사법·피해자'],
    pol: ['경찰의 개념과 임무', '경찰의 사상·윤리·인권', '경찰의 역사', '경찰행정법 총칙', '경찰공무원법', '경찰작용법', '경찰관직무집행법', '행정절차·정보공개·행정강제', '각론·생활안전', '각론·수사·경비'],
    crim: ['죄형법정주의·적용범위', '위법성·책임', '미수·공범·죄수', '형벌·유예', '각론 · 생명·신체·성', '각론 · 재산죄', '각론 · 사회적 법익', '수사 절차', '증거법']
  };
  /* ============================================================
     👤 범죄학 학자별 총정리 (2026-12-06 신설 · 수진 님 요청)
     · "학자별로 뭐 주장했고 뭐 했는지 싹 정리한 거" — 시대·학파 순서로 전 학자를 한 화면에서.
     · 카드 한 장 = ① 이름 + 소속 학파 ② 대표 저서·개념 ③ 핵심 주장(항목 : 내용) ④ 단골 함정 ⑤ 두문자 팁.
     · 내용 출처: 앱에 이미 들어 있는 범죄학 기출 1,035문항의 해설·보충지문(lib.js 박상민 프린트 포함)에서
       확인된 서술만 적었다. 영문 표기는 문제에 나온 그대로(한글 표기 우선).
     · 같은 이름 다른 사람: 제이콥스(XYY) ↔ 제이콥스(거리의 눈), 코헨(하위문화) ↔ 코헨·펠슨(일상활동),
       샘슨(집합효율성) ↔ 샘슨·라웁(연령등급) — 카드마다 구분 문구를 넣었다.
     ============================================================ */
  var SCH_GROUPS = [
    ['고전', '고전학파 · 초기 통계', '고전'],
    ['생물', '실증주의 · 생물학적 원인론', '생물학'],
    ['심리', '심리학적 원인론', '심리학'],
    ['구조', '사회구조 · 아노미 · 하위문화 · 해체', '사회구조'],
    ['학습', '사회과정 · 학습이론', '학습'],
    ['통제', '통제 · 발달 · 통합이론', '통제·발달'],
    ['낙인', '낙인론', '낙인'],
    ['갈등', '갈등 · 비판범죄학', '갈등'],
    ['환경', '환경범죄학 · 범죄예방', '환경·예방'],
    ['여성', '여성범죄', '여성'],
    ['피해', '피해자학', '피해자']
  ];
  var SCHOLARS = [
    /* ── 1. 고전학파 · 초기 통계 ── */
    { n: '베카리아', g: '고전', s: '이탈리아 · 고전학파', d: '1764 『범죄와 형벌』',
      k: [['인간관', '자유의지 — 이익과 고통을 계산해 범죄를 고른다'],
          ['형벌', '목적은 응보가 아니라 예방·억제 · 3요소는 신속·확실·비례'],
          ['양형', '판사의 자의적 양형재량 부정 → 죄의 확정·양형은 배심원 평결'],
          ['기타', '사형제도 반대']],
      x: '『감옥상태론』은 하워드(존 하워드)다. 파놉티콘은 벤담이 맞지만 책 이름은 아니다. 베카리아(이탈리아)와 벤담(영국)은 나라·책·업적을 서로 바꿔 낸다.',
      t: '신·확·비 — 형벌 3요소 신속·확실·비례 + 배심원 평결' },
    { n: '벤담', g: '고전', s: '영국 · 고전학파 · 공리주의', d: '공리주의 · 파놉티콘',
      k: [['공리', '최대 다수의 최대 행복'],
          ['3요소', '확실성·엄중성·신속성 — 베카리아의 신·확·비(신속·확실·비례)와 이름이 다르다'],
          ['형벌', '행복지수계산법으로 이득·고통·완화상황을 계량화 → 그 이득을 상쇄할 형벌'],
          ['감옥', '파놉티콘 — 보이지 않는 감시로 스스로를 통제하게 한다']],
      x: '파놉티콘=벤담(영국), 『감옥상태론』=하워드. 벤담(영국)과 베카리아(이탈리아)의 나라·책을 바꿔 내는 문제가 나온다.',
      t: '확·엄·신 — 형벌 3요소 확실·엄중·신속 + 공리·파놉티콘' },
    { n: '케틀레', g: '고전', s: '벨기에 · 지도학파 · 통계학파', d: '벨기에 수학자·천문학자',
      k: [['업적', '범죄통계표를 처음 고안해 범죄를 수치로 분석'],
          ['한 줄', '“사회는 범죄를 예비하고, 범죄자는 그것을 실천하는 도구에 불과하다”'],
          ['시각', '연령·성별이 범죄에 강하게 작용 → 사회 조건이 범죄를 만든다고 봄']],
      x: '순전한 자유의사론자로 서술하면 틀린다. “사회학의 아버지·사회물리학”은 콩트.',
      t: '케·통·예 — 범죄통계표 + “사회는 범죄를 예비”' },
    { n: '게리', g: '고전', s: '프랑스 · 지도학파', d: '프랑스 · 범죄지도',
      k: [['업적', '범죄 발생을 지도로 그려 지역별 차이를 보여 줌'],
          ['짝', '케틀레(벨기에)와 함께 범죄통계학파 = 지도학파 2인']],
      x: '지도학파 두 사람의 나라를 바꿔 낸다 — 게리 프랑스 · 케틀레 벨기에.',
      t: '게프·케벨 — 게리 프랑스, 케틀레 벨기에' },
    { n: '콩트', g: '고전', s: '프랑스 · 실증주의 철학', d: '‘사회학의 아버지’',
      k: [['업적', '사회현상을 자연과학처럼 객관적으로 연구 → ‘사회물리학’이라 이름 붙임'],
          ['영향', '실증주의 철학의 창시자 — 초기 실증주의 범죄학의 바탕']],
      x: '콩트는 철학자다. “사회는 범죄를 예비”=케틀레, 범죄학 정의(입·위·반)=서덜랜드.',
      t: '콩·사물 — 사회학의 아버지 + 사회물리학' },

    /* ── 2. 실증주의 · 생물학적 원인론 ── */
    { n: '롬브로조', g: '생물', s: '이탈리아 · 실증학파 · 범죄인류학', d: '1876 『범죄인』',
      k: [['주장', '생래적 범죄인 — 태어날 때부터 범죄자'],
          ['근거', '격세유전(야만적 기질의 되살아남) + 안면·두개골 특징'],
          ['여성', '여성범죄자 = 남성적 특성이 과도하게 나타난 경우(남성설)'],
          ['방법', '관찰·측정 등 자연과학 방법을 범죄 연구에 도입']],
      x: '여성범죄를 “여성적 특징이 과도”로 뒤집으면 틀린다. 격세유전을 “유전학적 열등성”으로 바꿔도 틀린다(그건 고링·영국). 이탈리아 실증학파 3인(롬브로조·페리·가로팔로)과 독일 리스트를 서로 바꿔 낸다.',
      t: '롬·격·안 — 생래적 범죄인 = 격세유전 + 안면 특징' },
    { n: '페리', g: '생물', s: '이탈리아 실증학파 3인', d: '범죄포화의 법칙',
      k: [['주장', '범죄포화의 법칙 — 범죄는 사회가 감당할 만큼만 생긴다'],
          ['처방', '생물학적 원인 + 사회적 원인을 함께 보고 환경 개선·교화 강조'],
          ['정책', '법률제도·사회제도의 근본적 개량이 필요']],
      x: '“교화 불가능·사형 불가피”는 페리(이탈리아)가 아니다 — 페리는 교화 가능성을 인정했다. 이탈리아 3인의 이름·주장(롬브로조=생래적, 페리=포화, 가로팔로=자연범)을 바꿔 낸다.',
      t: '페·포·개 — 범죄포화 + 사회제도 개량 + 교화' },
    { n: '가로팔로', g: '생물', s: '이탈리아 실증학파 3인', d: '자연범',
      k: [['주장', '자연범 — 이타적·도덕적 감정(연민)이 결여된 사람'],
          ['기준', '도덕 감정의 결핍 정도로 범죄자를 판단']],
      x: '자연범을 페리로, 범죄포화를 가로팔로로 바꿔 낸다. 셋 다 이탈리아 실증학파(롬브로조·페리·가로팔로)다.',
      t: '가·연민 — 가로팔로 = 자연범(연민 결여)' },
    { n: '고링', g: '생물', s: '영국 · 통계적 실증주의', d: '피어슨과 협업',
      k: [['업적', '대규모 통계로 롬브로조의 생래적 범죄인설·신체결함설을 반박'],
          ['주장', '범죄는 신체 변이가 아니라 유전학적 열등성 때문'],
          ['인정', '부모·자녀 범죄성의 상관은 인정']],
      x: '“신체적 변이 때문”이라고 하면 롬브로조 쪽이다. 고링은 유전학적 열등성.',
      t: '고유 — 유전학적 열등성(피어슨과 대규모 통계)' },
    { n: '후튼', g: '생물', s: '미국 · 생물학적 원인론', d: '17,000명 조사',
      k: [['업적', '17,000명을 조사해 범죄자가 신체적으로 열등하다고 주장'],
          ['결과', '생래적 범죄자설을 되살림'],
          ['원인', '신체적 열등성의 원인은 유전']],
      x: '고링의 반박을 받아들이지 않고 자기 주장을 밀었다 — “후튼이 물러섰다”는 틀린다.',
      t: '후7천 — 1만 7천 명 + 생래적 범죄인설 부활' },
    { n: '크레취머', g: '생물', s: '독일 · 체형이론', d: '세장형 · 투사형 · 비만형',
      k: [['세장형', '키 크고 마름 · 분열기질 · 조발성·절도'],
          ['투사형', '근육질(운동형) · 점착기질 · 대인범죄·성범죄'],
          ['비만형', '키 크고 뚱뚱 · 순환기질 · 누범성']],
      x: '셀던(미국)과 크레취머(독일)의 이름·나라·체형을 서로 바꿔 낸다 — 크레취머(독일)는 세장형·투사형·비만형, 셀던(미국)은 내배엽·중배엽·외배엽이고 범죄 다발은 셀던의 중배엽(비만=내배엽 vs 투사=중배엽).',
      t: '세투비 — 세장형·투사형·비만형' },
    { n: '셀던', g: '생물', s: '미국 · 체형이론', d: '내배엽 · 중배엽 · 외배엽', a: '셸던',
      k: [['기준', '소화기관·뼈·근육·신경·피부 조직의 발달 비율'],
          ['내배엽', '비만·온순'],
          ['중배엽', '근육질·활동적 — 범죄 다발'],
          ['외배엽', '마르고 예민']],
      x: '셀던(미국)과 크레취머(독일)의 이름·나라·체형을 서로 바꿔 낸다 — 셀던(미국)은 내배엽·중배엽·외배엽이고 범죄 다발은 중배엽, 비만은 내배엽(크레취머 독일의 투사형과 헷갈리게 낸다). 셸던으로도 표기.',
      t: '내중외 — 중배엽이 범죄' },
    { n: '덕데일', g: '생물', s: '미국 · 가계연구', d: '쥬크가 연구',
      k: [['연구', '쥬크가 — 범죄자 집안에서 범죄자·부랑자가 잇달아 나옴'],
          ['결론', '범죄는 유전된다(유전 긍정)'],
          ['주장', '공공정책으로 범죄를 줄이자']],
      x: '우생학·산아제한은 고다드. 덕데일은 공공정책.',
      t: '덕·쥬·긍 — 쥬크가 = 유전 긍정' },
    { n: '고다드', g: '생물', s: '미국 · 가계연구 · 우생학', d: '칼리카크가 연구',
      k: [['연구', '칼리카크가 — 정상 여성 계통과 정신지체 여성 계통의 후손 비교'],
          ['결론', '유전 긍정 + 우생학 지지'],
          ['주장', '우생학·산아제한으로 범죄 통제']],
      x: '“환경과 유전의 상호작용을 강조해 우생학에 반대했다”는 틀린다.',
      t: '고·칼·우 — 칼리카크가 + 우생학' },
    { n: '랑게', g: '생물', s: '독일 · 쌍생아 연구', d: '일란성 ↔ 이란성',
      k: [['연구', '쌍생아 연구'],
          ['결론', '일란성 쌍생아의 범죄 일치율이 이란성보다 높다 → 유전의 영향']],
      x: '이란성 일치율이 더 높다고 뒤집으면 틀린다.',
      t: '랑·일쌍 — 랑게 = 일란성 일치율 ↑' },
    { n: '슐징어', g: '생물', s: '덴마크 · 입양아 연구', d: '입양아로 유전 영향 확인', a: '슐싱어',
      k: [['연구', '덴마크 입양아 연구'],
          ['결론', '생물학적 부모의 범죄성이 양자의 범죄에 영향을 준다']],
      x: '체형이론과 연결하면 틀린다 — 체형은 크레취머·셀던.',
      t: '슐·덴입 — 덴마크 입양아' },
    { n: '허칭스·메드닉', g: '생물', s: '입양아 연구', d: '생부·양부 비교',
      k: [['연구', '입양아의 생부모·양부모 범죄성과 양자의 범죄를 비교'],
          ['순위', '생부·양부 모두 범죄자 > 생부만 > 양부만 > 둘 다 비범죄자']],
      x: '순위를 뒤집거나 “양부만 범죄자가 가장 높다”고 하면 틀린다.',
      t: '생생 > 생 > 양 > 없' },
    { n: '크로우', g: '생물', s: '입양아 연구', d: '어머니 기준 양자 연구',
      k: [['연구', '어머니가 범죄자인 양자와 정상적 어머니를 둔 양자를 비교'],
          ['결론', '범죄자인 어머니의 양자가 범죄율이 높다']],
      x: '아버지 기준으로 바꿔 낸다.',
      t: '크·모 — 크로우 = 어머니가 범죄자인 양자' },
    { n: '제이콥스(XYY)', g: '생물', s: '스코틀랜드 · 1965 염색체 연구', d: '스코틀랜드 특수보안병원',
      k: [['연구', '폭력적 성향 남성 환자의 XYY 염색체를 조사'],
          ['결론', '잠재적 공격성·폭력성과 연결'],
          ['한계', '표본 편향 비판 · 성염색체 이상은 유전 증거가 아니다']],
      x: '‘거리의 눈’ 제이콥스(제인 제이콥스)와 동명이인 — 문제의 영문 이름을 봐야 한다.',
      t: '제·XYY — 제이콥스 = XYY 1965' },

    /* ── 3. 심리학적 원인론 ── */
    { n: '프로이드', g: '심리', s: '오스트리아 · 정신분석학', d: '이드 · 에고 · 슈퍼에고',
      k: [['구조', '이드(리비도·쾌락·무의식) / 에고(현실 조정) / 슈퍼에고(양심·도덕)'],
          ['범죄', '에고가 이드와 슈퍼에고의 갈등을 조절하지 못하면 범죄 · 지나친 억압도 원인'],
          ['기제', '방어기제 — 전위(약한 대상에게 화풀이)·승화'],
          ['여성', '남성이 되려는 욕구 → 신경증 → 법규범 위반']],
      x: '“이드는 의식, 슈퍼에고는 무의식”으로 뒤집으면 틀린다. 이드만 통째로 무의식.',
      t: '이·에·슈 — 이드=무의식, 에고·슈퍼에고=의식/무의식' },
    { n: '아이젠크', g: '심리', s: '영국 · 성격이론', d: '성격 3차원',
      k: [['3차원', '외향성 · 신경증 · 정신병질'],
          ['위계', '4수준 — 구체적 반응 → 습관적 반응 → 특질 → 유형']],
      x: '3차원에 없는 것(지능 등)을 고르게 한다. 습관적 반응은 2수준.',
      t: '외·신·정 / 구·습·특·유' },
    { n: '반두라', g: '심리', s: '사회학습 · 사회인지', d: '관찰학습 · 대리강화',
      k: [['주장', '공격성은 타고나는 게 아니라 관찰·모방으로 배운다'],
          ['기제', '대리강화 — 타인이 받는 보상·처벌을 보고 배운다'],
          ['실험', '보보인형 실험']],
      x: '반두라 개념을 “외부 강화”라고 하면 틀린다 — 대리강화.',
      t: '반·관·대 — 관찰학습 + 대리강화 + 보보인형' },
    { n: '스키너', g: '심리', s: '행동주의', d: '조작적 조건형성',
      k: [['주장', '행동은 보상과 처벌로 강화된 조작적 조건화의 결과'],
          ['방법', '주로 동물실험으로 원리를 확인']],
      x: '보보인형·관찰학습을 스키너로 바꾸면 틀린다.',
      t: '스·조·동 — 조작적 조건화 + 동물실험' },
    { n: '볼비', g: '심리', s: '애착이론', d: '모성 애착', a: '보울비',
      k: [['주장', '어린 시절 어머니와의 애착이 결여되면 불균형한 인성 → 반사회적 행동'],
          ['강조', '모성의 영향']],
      x: '차별적 강화이론과 이름을 바꿔 낸다(보울비로도 표기).',
      t: '볼·모애 — 볼비 = 모성 애착 결핍' },
    { n: '콜버그', g: '심리', s: '도덕발달이론', d: '3수준 6단계',
      k: [['단계', '전관습 → 관습 → 후관습, 6단계'],
          ['범죄자', '1·2단계에 머무는 경향 / 비범죄자는 3·4단계'],
          ['비판', '도덕수준은 추론능력과 함께 자라고, 퇴보할 수도 있다']],
      x: '4단계를 “보편적 윤리원칙”이라 하면 틀린다 — 4단계는 법과 질서, 보편 원칙은 5·6단계.',
      t: '콜·3·6 — 3수준 6단계, 범죄자 1·2단계' },
    { n: '클레클리', g: '심리', s: '사이코패스', d: '『정상성의 가면』',
      k: [['특성', '표면적 매력 · 좋은 지능 · 병적 거짓말 · 병리적 자기중심성'],
          ['결핍', '수치심·반성이 부족']],
      x: '“수치심이 강하다”고 하면 틀린다. 부족이 핵심.',
      t: '클·가면 — 정상성의 가면 + 수치심 부족' },
    { n: '리켄', g: '심리', s: '사이코패스 · 소시오패스', d: '1차 ↔ 2차',
      k: [['1차', '사이코패스 — 타고난 기질·신경학적 차이, 부모가 훈육하기 어려움'],
          ['2차', '소시오패스 — 정상으로 태어났지만 트라우마 등 후천 요인']],
      x: '사이코패스를 후천, 소시오패스를 타고난 것으로 뒤집으면 틀린다.',
      t: '1사·2소 — 1차 사이코, 2차 소시오' },
    { n: '슈나이더', g: '심리', s: '독일 · 정신병질 유형론', d: '발양성 · 우울성 · 의지박약성',
      k: [['발양성', '낙관·경솔·허언 → 상습누범·사기·무전취식'],
          ['우울성', '염세·자책 → 자살·강박적 성범죄'],
          ['의지박약성', '환경에 저항하지 못함']],
      x: '유형 이름을 서로 바꿔 낸다. 독일 슈나이더(정신병질 유형)와 미국 셀던(체형)을 섞으면 틀린다.',
      t: '발·우·의' },

    /* ── 4. 사회구조 · 아노미 · 하위문화 · 해체 ── */
    { n: '뒤르켐', g: '구조', s: '프랑스 · 사회학 · 아노미', d: '1897 『자살론』',
      k: [['아노미', '급격한 사회변동으로 규범이 약해진 상태'],
          ['범죄', '모든 사회에 있는 정상적 현상 · 사회마다 규정이 다르다'],
          ['형벌', '보복이 아니라 집합의식을 유지·강화하는 제도'],
          ['변동', '산업화로 기계적 사회 → 유기적 사회']],
      x: '유기적 → 기계적으로 뒤집으면 틀린다. 이기적 자살(통합 부족)과 아노미적 자살(규제 약화)도 바꿔 낸다.',
      t: '아정·기유 / 이이아운 — 범죄는 정상·아노미, 자살 4유형' },
    { n: '머튼', g: '구조', s: '미국 · 아노미 · 긴장이론', d: '1938 문화적 목표 ↔ 제도적 수단',
      k: [['긴장', '성공이라는 목표는 같은데 수단(기회)이 달라 생기는 괴리'],
          ['적응 5', '동조 · 혁신 · 의례 · 도피 · 반항'],
          ['혁신', '목표는 인정, 수단은 거부 → 범죄로 성공을 추구']],
      x: '혁신을 “목표도 수단도 거부”로 바꾸면 틀린다.',
      t: '동혁의도반 — 동조·혁신·의례·도피·반항' },
    { n: '애그뉴', g: '구조', s: '일반긴장이론', d: '1992 · 긴장 3유형', a: '아그뉴',
      k: [['3유형', '목표달성의 실패 · 긍정적 자극의 소멸(=제거·상실) · 부정적 자극의 발생(=제시·출현)'],
          ['최대', '부정적 자극의 발생이 가장 큰 긴장'],
          ['초점', '청소년 비행']],
      x: '“긍정적 자극의 발생”으로 바꾸면 틀려요 — 소멸. 소멸 ↔ 발생 방향을 바꿔 낸 함정이다.',
      t: '실·소·발 — 실패·소멸·발생' },
    { n: '메스너·로젠펠드', g: '구조', s: '제도적 아노미', d: '아메리칸드림 4가치',
      k: [['주장', '경제 제도가 정치·학교·가족을 압도하면 경제 논리가 모든 제도를 지배 → 일탈'],
          ['가치', '성취지향 · 개인주의 · 보편주의 · 물질만능'],
          ['완화', '탈상품화(복지)가 커지면 경쟁이 줄어 살인율까지 낮아진다']],
      x: '애그뉴 이론으로 소개하면 틀린다. “관심의 초점”은 밀러 개념.',
      t: '성·개·보·물' },
    { n: '쇼·맥케이', g: '구조', s: '사회해체이론', d: '시카고 · 전이지대',
      k: [['발견', '전이지대의 범죄율이 가장 높다'],
          ['원인', '빠른 이동성 + 인종·민족적 이질성'],
          ['아님', '인종 자체와 범죄율의 상관은 낮다'],
          ['구분', '동심원 5지대는 버제스, 실증 확인은 쇼·맥케이']],
      x: '“특정 인종의 낮은 이동성”으로 바꾸면 틀린다 — 높은 이동성·이질성.',
      t: '쇼·맥·전이 — 전이지대 + 이동성·이질성' },
    { n: '파크·버제스', g: '구조', s: '인간생태학', d: '동심원 5지대',
      k: [['시각', '도시를 식물·동물 생태 관점에서 봄'],
          ['구조', '중심업무 · 전이 · 근로자주거 · 주거 · 통근 5지대']],
      x: '범죄율 실증은 쇼·맥케이. 파크·버제스는 지대 구분까지.',
      t: '파·버·생태 — 5지대' },
    { n: '콘하우저', g: '구조', s: '사회해체이론', d: '해체와 하위문화 분리',
      k: [['주장', '사회해체와 하위문화를 분리해 봐야 하고, 해체가 더 근본 원인'],
          ['요인', '빈곤 · 민족 다양성 · 주거 불안정 → 범죄율 ↑']],
      x: '“하위문화가 생겨야만 범죄가 생긴다”고 하면 틀린다 — 반대.',
      t: '콘·해체 — 해체만으로 범죄' },
    { n: '버식·웹', g: '구조', s: '사회해체이론', d: '지역사회 조직화',
      k: [['주장', '사회해체 = 지역사회의 조직화 능력 상실'],
          ['경로', '이웃 네트워크 부재 → 비공식 감시·주민 통제 약화 → 범죄']],
      x: '버식을 동심원이론과 연결하면 틀린다.',
      t: '버·웹·네트 — 이웃 네트워크 부재' },
    { n: '샘슨', g: '구조', s: '집합효율성', d: '신뢰 + 개입 의지',
      k: [['주장', '집합효율성(주민 신뢰 + 함께 나서려는 의지)이 낮을수록 범죄 ↑'],
          ['의미', '구조적 요인보다 더 직접적인 영향']],
      x: '집합효율성을 쇼·맥케이 것으로 바꾸면 틀린다. 발달 쪽은 아래 ‘샘슨·라웁’ 카드.',
      t: '샘·집효 — 집합효율성' },
    { n: '셀린', g: '구조', s: '문화갈등이론', d: '행위규범',
      k: [['주장', '집단마다 행위규범이 있고, 법과 어긋나면 갈등범죄가 생긴다'],
          ['접근', '비교문화적 접근의 대표']],
      x: '발생 빈도로 정상·일탈을 가르는 통계적 접근은 윌킨스.',
      t: '셀·문갈 — 문화갈등 = 행위규범' },
    { n: '밀러', g: '구조', s: '하위문화이론', d: '하류계층 문화 · 관심의 초점 6',
      k: [['6가지', '말썽 · 강인함 · 영악함 · 흥분추구 · 운명주의 · 자율성'],
          ['주장', '하류계층 소년은 이 가치에 따라 행동하다 비행으로']],
      x: '클로워드·올린의 차별적 기회구조와 뒤바꿔 낸다.',
      t: '말·강·영·흥·운·자' },
    { n: '코헨', g: '구조', s: '비행하위문화', d: '1955 · 반동형성',
      k: [['주장', '하층 소년의 지위좌절 → 중산층 가치를 뒤집는 반동형성'],
          ['비행', '비공리적·악의적 비행'],
          ['성격', '거시이론']],
      x: '미시이론으로 분류하면 틀린다. 일상활동이론의 코헨(L. Cohen)과 다른 사람.',
      t: '코·반동 — 지위좌절 + 반동형성' },
    { n: '클로워드·올린', g: '구조', s: '차별적 기회구조', d: '3하위문화', a: '클라워드·올린',
      k: [['주장', '합법적 기회가 막혀도 비합법적 기회가 있는지에 따라 갈린다'],
          ['3유형', '범죄적 · 갈등적 · 도피적'],
          ['도피적', '합법·비합법 모두 실패한 이중의 실패']],
      x: '하위문화를 2개로 줄이거나, 폭력·조직폭력 다툼(갈등적)을 범죄적으로 바꾸면 틀린다.',
      t: '범·갈·도 — 범죄적·갈등적·도피적' },
    { n: '콜빈', g: '구조', s: '차별적 강제이론', d: '잠재적 특질',
      k: [['주장', '강제적·비일관적인 통제가 잠재적 특질을 만들어 심각한 범죄로'],
          ['구분', '티틀의 통제균형이론과 다른 이론']],
      x: '“강제적·비일관적 통제”를 티틀로 바꾸면 틀린다.',
      t: '콜·강제 — 강제적·비일관적 통제' },

    /* ── 5. 사회과정 · 학습이론 ── */
    { n: '서덜랜드', g: '학습', s: '미국 · 차별적 접촉이론', d: '1939 · 9명제',
      k: [['주장', '친밀한 집단과의 상호작용으로 범죄를 학습(기술 + 동기·합리화)'],
          ['9명제', '차별적 접촉 9명제로 정리'],
          ['정의', '범죄학 = 입법 – 법위반 – 대응 과정을 다루는 지식체계'],
          ['가계', '에드워드가 연구 — 유전 부정']],
      x: '범죄학 정의(입·위·반)의 주인공을 롬브로조로 바꾸면 틀린다.',
      t: '서·9·입위반 / 덕고긍·서부정' },
    { n: '타르드', g: '학습', s: '프랑스 · 모방이론', d: '모방의 법칙',
      k: [['3법칙', '밀접접촉(거리에 반비례) · 방향(하류→상류) · 삽입(새 유행이 옛 유행을 대체)'],
          ['입장', '생래적 범죄인설 부정 — 모방으로 범죄를 설명']],
      x: '방향을 상류→하류로, 삽입을 “유행이 겹친다”로 바꾸면 틀린다.',
      t: '타·밀·방·삽' },
    { n: '글레이저', g: '학습', s: '차별적 동일시', d: '직접 접촉 없이도 학습',
      k: [['주장', '직접 만나지 않아도 준거인물을 동일시하며 배운다'],
          ['예', '영화 속 조직폭력배를 따라 함'],
          ['성격', '미시이론']],
      x: '에이커스의 사회학습과 뒤바꾸면 틀린다.',
      t: '글·동일 — 차별적 동일시' },
    { n: '버지스·에이커스', g: '학습', s: '사회학습이론', d: '차별적 강화',
      k: [['4요소', '차별적 접촉 · 정의 · 차별적 강화 · 모방'],
          ['주장', '보상과 처벌이 범죄 행동을 강화']],
      x: '4요소에 “중화”를 끼워 넣으면 틀린다.',
      t: '접·정·강·모' },
    { n: '사이크스·맛차', g: '학습', s: '중화이론 · 드리프트', d: '1957', a: '사익스·마츠아 · 마차',
      k: [['중화 5', '책임의 부정 · 가해의 부정 · 피해자의 부정 · 비난자에 대한 비난 · 고도의 충성심에 호소'],
          ['드리프트', '비행은 자유와 통제 사이를 떠도는 상태'],
          ['전제', '비행청소년도 죄책감·수치심을 느낀다']],
      x: '“피해가 없다”는 가해의 부정, “피해자가 나쁘다”는 피해자의 부정 — 사례를 바꿔 낸다.',
      t: '책가피비상 — 중화 5기법' },

    /* ── 6. 통제 · 발달 · 통합이론 ── */
    { n: '레클리스', g: '통제', s: '봉쇄이론', d: '내적 · 외적 봉쇄', a: '레크리스',
      k: [['내적', '자기통제력·자아의식·책임감'],
          ['외적', '가족·친구·사회와의 유대'],
          ['별칭', '범죄학 = 영토 없는 제왕의 학문'],
          ['피해자', '순수한 피해자 · 도발한 피해자로 분류']],
      x: '내적·외적을 뒤집으면 틀린다. 피해자 분류 기준을 유책성으로 바꿔도 틀린다.',
      t: '레·내·외' },
    { n: '나이', g: '통제', s: '통제이론', d: '가정의 비공식 간접통제',
      k: [['주장', '가정에서의 비공식적 간접통제가 가장 중요'],
          ['경로', '청소년의 욕구가 가정 안에서 충족될수록 밖에서의 일탈이 줄어든다']],
      x: '양심·죄의식으로 스스로 참는 내부적 통제는 나이 설명이 아니다.',
      t: '나·가정 — 가정 통제' },
    { n: '허쉬', g: '통제', s: '사회유대이론', d: '1969 · 4요소', a: '히르시',
      k: [['4요소', '애착 · 전념 · 참여 · 신념'],
          ['주장', '사회와의 유대가 약할수록 비행'],
          ['구분', '전념=장래 성취에 투자, 참여=통상 활동에 시간을 쏟음, 신념=규범의 정당성 수용']],
      x: '전념과 참여를 바꿔 낸다.',
      t: '애전참신 — 애착·전념·참여·신념' },
    { n: '갓프레드슨·허쉬', g: '통제', s: '자기통제이론', d: '1990',
      k: [['공식', '낮은 자기통제 + 범죄 기회 = 범죄'],
          ['형성', '자기통제는 어릴 때 양육으로 만들어진다'],
          ['양상', '범죄는 청소년기에 몰리고 연령 효과는 생물학적']],
      x: '“기회”를 빼고 자기통제만으로 설명하면 틀린다.',
      t: '자·통·기회' },
    { n: '티틀', g: '통제', s: '통제균형이론', d: '행사하는 통제 ÷ 받는 통제',
      k: [['주장', '받는 통제와 행사하는 통제의 비율이 일탈 확률을 정한다'],
          ['결손', '받는 통제가 더 크면 약탈·반항 같은 억압적 일탈'],
          ['극단', '억압이 극단이면 저항을 포기한 굴종']],
      x: '강제적·비일관적 통제는 콜빈. 약반굴은 티틀.',
      t: '약·반·굴' },
    { n: '토비', g: '통제', s: '사회통제이론', d: '순응 이해관계',
      k: [['주장', '순응 이해관계(stake in conformity)가 클수록 비행을 억제']],
      x: '레머트의 낙인효과 5가지에 끼워 넣으면 틀린다.',
      t: '토·이해 — 순응 이해관계' },
    { n: '손베리', g: '통제', s: '상호작용이론', d: '통제 + 학습',
      k: [['주장', '사회통제이론과 사회학습이론을 통합한 발달이론'],
          ['핵심', '비행은 행위자와 환경의 상호작용으로 발달']],
      x: '통제+긴장 조합으로 바꾸면 틀린다(그건 엘리엇).',
      t: '손·통학 — 통제+학습' },
    { n: '엘리엇', g: '통제', s: '통합이론', d: '긴장 + 통제 + 학습',
      k: [['조합', '긴장·통제·학습을 결합'],
          ['연결', '성공에 대한 열망 — 긴장에서는 범죄를 늘리고, 통제에서는 유대를 강화해 줄인다']],
      x: '사회유대이론만 넣으면 같은 축이라 틀린다.',
      t: '긴·통·학' },
    { n: '샘슨·라웁', g: '통제', s: '연령등급이론', d: '전환점',
      k: [['주장', '결혼·취업 같은 생애 전환점이 범죄 중단을 이끈다'],
          ['개념', '상태 의존성(생애 사건으로 변화) ↔ 모집단 이질성(타고난 성향으로 안정)']],
      x: '모집단 이질성과 상태 의존성을 뒤집으면 틀린다. 집합효율성의 샘슨과 같은 사람, 다른 이론.',
      t: '전환점·상태의존' },
    { n: '모핏', g: '통제', s: '발달이론', d: '생애지속형 ↔ 청소년기한정형',
      k: [['생애지속형', '신경심리 결함 + 불우한 환경, 아동기부터 시작해 지속'],
          ['청소년기한정형', '또래 영향, 성인이 되면 대부분 중단'],
          ['성숙격차', '성인처럼 성장했지만 사회적으로 대우받지 못해 생기는 긴장']],
      x: '“청소년기한정형이 생애지속형이 될 가능성이 더 크다”고 하면 틀린다 — 반대.',
      t: '지속 ↔ 한정 / 성숙격차=모핏' },
    { n: '패터슨', g: '통제', s: '강압이론', d: '조기개시',
      k: [['주장', '조기개시 비행의 결정적 원인은 영유아기 부모의 잘못된 양육'],
          ['경로', '양육 → 비행 또래 접촉 → 비행 발달']],
      x: '“비행 친구가 결정적 원인”이라고 하면 틀린다.',
      t: '패·부모 — 강압적 양육' },
    { n: '지오다노', g: '통제', s: '인지적 전환', d: '대체자아',
      k: [['4요소', '변화 수용 · 긍정적 상황 인식 · 대체자아 구체화 · 범죄와 무관한 삶']],
      x: '대체자아를 샘슨·라웁 것으로 바꾸면 틀린다.',
      t: '변·긍·대·범' },
    { n: '그린버그', g: '통제', s: '연령-범죄곡선', d: '10대 후반 정점',
      k: [['발견', '10대 후반 증가는 긴장이론, 20대 이후 감소는 통제이론으로 설명']],
      x: '범죄생활 곡선은 호체·호프만.',
      t: '그·곡선 — 연령-범죄 곡선' },
    { n: '호체·호프만', g: '통제', s: '범죄생활 곡선', d: '생애 궤적',
      k: [['업적', '범죄생활 곡선을 분석']],
      x: '연령-범죄 곡선(그린버그)과 이름을 바꿔 낸다.',
      t: '호·범생' },

    /* ── 7. 낙인론 ── */
    { n: '탄넨바움', g: '낙인', s: '낙인이론', d: '악의 극화', a: '타넨바움 · 태넌바움',
      k: [['주장', '작은 일탈을 점점 크게 규정하며 꼬리표가 자아를 바꾼다'],
          ['경로', '꼬리표 → 자아 이미지 변화 → 비행소년과의 접촉 촉진'],
          ['특징', '공식 개입이 없어도 생길 수 있다']],
      x: '“죄책감을 해소하는 심리 과정”이라고 하면 틀린다. 타넨바움·태넌바움으로도 표기.',
      t: '탄·악극' },
    { n: '레머트', g: '낙인', s: '낙인이론', d: '1차 → 2차 일탈',
      k: [['1차', '원인과 무관한 최초의 일탈, 자아개념에 거의 영향 없음'],
          ['2차', '낙인과 과잉 반응 뒤 정체성이 되어 버린 일탈'],
          ['효과', '공식적 반응의 5가지 낙인효과']],
      x: '1차와 2차의 뜻을 바꾸면 틀린다 — 2차가 낙인 뒤.',
      t: '1원2결 — 1차=원인 무관, 2차=낙인 결과' },
    { n: '베커', g: '낙인', s: '낙인이론', d: '순차적 모델',
      k: [['주장', '낙인이 단계적으로 쌓이며 일탈 경력이 자란다(순차적 모델)'],
          ['경로', '낙인 → 새 환경 → 다음 일탈'],
          ['접근', '낙인적 접근 — 낙인 붙은 사람이 일탈자로 취급']],
      x: '“동시적 모델”이라고 하면 틀린다. 자아낙인은 슈어.',
      t: '순차 — 순차적 모델' },
    { n: '슈어', g: '낙인', s: '낙인이론', d: '자아낙인 · 3차 일탈',
      k: [['자아낙인', '심리적 협상 실패로 스스로 낙인을 찍는다'],
          ['3차', '일탈적 자아개념의 표출']],
      x: '자아낙인을 베커 것으로 바꾸면 틀린다.',
      t: '슈·자·3' },
    { n: '브레이스웨이트', g: '낙인', s: '재통합적 수치이론', d: '1989',
      k: [['재통합적', '비행은 수치지만 사람은 다시 받아 줌 → 공동체 복귀'],
          ['해체적', '사람 자체를 낙인 → 하위문화로 밀어냄 → 재범'],
          ['조건', '상호의존적·공동체 지향 사회일수록 재통합적 수치가 효과적'],
          ['예방', '재통합적은 일반·특별예방 모두, 해체적은 일반예방만']],
      x: '“해체적 수치가 범죄율을 낮춘다”고 하면 틀린다 — 높인다.',
      t: '재통합/해체' },

    /* ── 8. 갈등 · 비판범죄학 ── */
    { n: '볼드', g: '갈등', s: '집단갈등이론', d: '보수적 갈등이론',
      k: [['주장', '집단 이익의 충돌이 범죄를 만든다'],
          ['영역', '갈등이 가장 첨예한 곳은 입법정책 부문'],
          ['근원', '상징적 상호작용이론 + 집합행동이론']],
      x: '터크의 권력갈등이론을 계승했다고 하면 틀린다.',
      t: '볼·입법' },
    { n: '터크', g: '갈등', s: '권력갈등이론', d: '조직화 × 교활',
      k: [['주장', '권력관계가 범죄를 규정한다'],
          ['확률', '조직화 X + 교활 O → 갈등 확률 최저 / 조직화 O + 교활 X → 최고']],
      x: '최고·최저를 뒤집으면 틀린다.',
      t: '조직O·교활X = 최고' },
    { n: '퀴니', g: '갈등', s: '경제계급론 · 마르크스주의', d: '적응 · 저항 · 지배억압',
      k: [['주장', '범죄는 자본주의 계급 모순의 산물'],
          ['적응', '생존을 위한 살인·강도 = 약탈적 적응범죄'],
          ['저항', '시위·파업·혁명'],
          ['지배', '기업·정부·통제범죄 = 지배와 억압의 범죄']],
      x: '“형벌 강화로 해결”이라고 하면 틀린다 — 자본주의 붕괴·새 사회 건설.',
      t: '적·저·지' },
    { n: '스피처', g: '갈등', s: '갈등이론', d: '문제 인구',
      k: [['주장', '후기자본주의에서 생산에서 밀려난 비숙련 노동자가 문제 인구'],
          ['경로', '자본주의가 통제 필요 때문에 범죄자를 생산']],
      x: '전기자본주의·성실한 임금노동자로 바꾸면 틀린다.',
      t: '스·문인 — 문제 인구 = 비숙련 노동자' },
    { n: '챔블리스·사이드만', g: '갈등', s: '도구적 마르크스주의', d: '합의론의 신화', a: '세이드만',
      k: [['주장', '법질서가 사회적 합의를 따른다는 생각은 신화'],
          ['발견', '법집행기관은 권력자보다 하류층을 우선 기소'],
          ['시각', '법집행기관 = 순수 규범조직이 아니라 관료적 조직']],
      x: '연구 대상을 영국으로 바꾸면 틀린다 — 미국.',
      t: '챔·신화' },
    { n: '테일러·월튼·영', g: '갈등', s: '영국 · 비판범죄학', d: '『신범죄학』',
      k: [['업적', '비판범죄학의 대표 저서 『신범죄학』'],
          ['시각', '범죄를 계급·권력 구조와 연결']],
      x: '저자 짝을 바꿔 낸다. 영국의 신범죄학 3인(테일러·월튼·영)이고, 좌파 현실주의(영)와 구분한다.',
      t: '테·월·영 = 신범죄학' },
    { n: '봉거', g: '갈등', s: '네덜란드 · 마르크스주의 범죄학', d: '최초 적용',
      k: [['업적', '마르크스주의 관점을 범죄학에 최초로 적용']],
      x: '“마르크스가 직접 범죄학 이론을 세웠다”고 하면 틀린다.',
      t: '봉·최초' },
    { n: '마르크스', g: '갈등', s: '독일 · 갈등이론의 뿌리', d: '계급 · 소외',
      k: [['주장', '계급 갈등과 자본주의 구조가 범죄를 만든다'],
          ['개념', '소외 · 잉여가치']],
      x: '마르크스 본인은 범죄학을 따로 세우지 않았다.',
      t: '마·계급' },

    /* ── 9. 환경범죄학 · 범죄예방 ── */
    { n: '제프리', g: '환경', s: '환경범죄학', d: 'CPTED 개념화',
      k: [['업적', '방어공간 등을 환경범죄학적 견지에서 발전시켜 CPTED로 개념화'],
          ['3모델', '범죄억제 · 사회복귀 · 환경개선(CPTED) — 상호보완']],
      x: '3단계 보건의료 모형은 브랜팅햄·파우스트.',
      t: '제·억복환' },
    { n: '뉴먼', g: '환경', s: '방어공간이론', d: '4원칙',
      k: [['4원칙', '영역성 · 자연적 감시 · 이미지 · 환경'],
          ['주장', '주택·도시 설계로 범죄 기회를 줄인다']],
      x: 'CPTED 개념화를 뉴먼으로 바꾸면 틀린다(제프리).',
      t: '영·감·이·환' },
    { n: '제이콥스(거리의 눈)', g: '환경', s: '환경범죄학', d: '거리의 눈',
      k: [['주장', '사람들의 시선(자연적 감시)이 범죄를 막는다'],
          ['처방', '도시 설계로 감시를 높인다']],
      x: 'XYY 연구의 제이콥스와 동명이인.',
      t: '제·거리 — 거리의 눈' },
    { n: '클라크', g: '환경', s: '영국 · 상황적 범죄예방', d: '합리적 선택 · CRAVED',
      k: [['합리적 선택', '범죄는 비용과 이익의 계산 — 코니쉬·클라크'],
          ['CRAVED', '도난당하기 쉬운 물건의 특성 모델'],
          ['상황적', '상황을 바꿔 범죄 기회를 줄인다']],
      x: '적절한 대상 VIVA는 코헨·펠슨의 일상활동이론.',
      t: '클·CRAVED / 대상은 VIVA' },
    { n: '코니쉬·클라크', g: '환경', s: '영국 · 상황적 범죄예방', d: '5원리 · 25기법',
      k: [['5원리', '노력 증가 · 위험 증가 · 보상 감소 · 자극 감소 · 변명 제거'],
          ['25기법', '규칙 명확화·양심 호소는 변명 제거'],
          ['아님', '조기 개입은 25기법에 없다']],
      x: '5원리에 “처벌 강화”를 끼워 넣으면 틀린다.',
      t: '노·위·보·자·변' },
    { n: '코헨·펠슨', g: '환경', s: '일상활동이론', d: '1979 · 3요소',
      k: [['3요소', '동기화된 범죄자 · 적절한 대상 · 보호자의 부재가 같은 시간·장소에 겹칠 때'],
          ['대상', 'VIVA — 가치·이동성·가시성·접근성']],
      x: '3요소에 “처벌의 확실성”을 넣으면 틀린다. 하위문화의 코헨과 다른 사람.',
      t: '동·대·보 / VIVA' },
    { n: '에크', g: '환경', s: '범죄삼각형', d: '통제인',
      k: [['삼각형', '동기화된 범죄자·적절한 대상·감시 부재에 통제인(handler)을 더함']],
      x: '통제인을 다른 학자로 바꾸면 틀린다.',
      t: '에·삼·통' },
    { n: '브랜팅햄', g: '환경', s: '범죄패턴이론', d: '장소 + 시간', a: '브렌팅햄',
      k: [['주장', '범죄는 장소와 시간 모두에서 패턴을 그린다'],
          ['예방', '브랜팅햄·파우스트 — 보건의료모형을 빌린 3단계 예방']],
      x: '“시간 패턴만 있다”고 좁히면 틀린다.',
      t: '브·장시' },
    { n: '윌슨·켈링', g: '환경', s: '깨진 유리창 이론', d: '무관용',
      k: [['주장', '사소한 무질서를 방치하면 큰 범죄로 번진다'],
          ['경로', '경찰의 공식적 통제가 주민의 비공식적 통제를 되살린다'],
          ['정책', '질서위반까지 엄중하게']],
      x: '비공식 통제가 공식 통제를 강화한다고 뒤집으면 틀린다.',
      t: '깨·공→비' },
    { n: '골드스타인', g: '환경', s: '문제지향 경찰활동', d: 'SARA',
      k: [['주장', '개별 사건 대응을 넘어 근본 문제를 푼다'],
          ['절차', 'SARA — 조사(scanning) · 분석 · 대응 · 평가']],
      x: '“원인·범위·효과 파악”은 분석 단계다.',
      t: '골·SARA — 조·분·대·평' },
    { n: '톤리·패링턴', g: '환경', s: '발달적 예방', d: '위험요인 · 보호요인',
      k: [['주장', '아동기·청소년기의 위험요인과 보호요인을 조절해 범죄를 예방']],
      x: '3단계 예방(브랜팅햄·파우스트)과 뒤바꾸면 틀린다.',
      t: '톤·발달' },

    /* ── 10. 여성범죄 ── */
    { n: '폴락', g: '여성', s: '여성범죄', d: '기사도정신',
      k: [['주장', '경찰·검찰·법원이 여성을 체포·기소·유죄판결 하기를 꺼린다'],
          ['결과', '여성 범죄율이 실제보다 낮게 잡힌다(암수)']],
      x: '“남자가 여자 대신 죄를 짓는다”고 하면 틀린다.',
      t: '폴·기사 — 기사도정신 = 관대한 처우' },
    { n: '애들러', g: '여성', s: '여성범죄', d: '신여성범죄자',
      k: [['주장', '여성의 사회적 역할이 남성과 비슷해지며 범죄도 닮아간다']],
      x: '사이먼과 뒤바꾸면 틀린다.',
      t: '애·신여' },
    { n: '사이먼', g: '여성', s: '여성범죄', d: '사회참여 → 재산범죄',
      k: [['주장', '여성의 사회참여 확대로 직업 관련 범죄 기회가 늘어 재산범죄가 증가']],
      x: '애들러와 뒤바꾸면 틀린다.',
      t: '사·참·재' },
    { n: '체스니-린드', g: '여성', s: '여성범죄', d: '지위비행의 이중 잣대',
      k: [['주장', '가출·무단결석 같은 지위비행에서 소년사법이 소녀에게 더 가혹'],
          ['주장2', '여성범죄자가 더 엄하게 처벌받는다']],
      x: '이 주장을 폴락으로 바꾸면 틀린다.',
      t: '체·소녀' },
    { n: '헤이건', g: '여성', s: '캐나다 · 권력통제이론', d: '가부장적 가정',
      k: [['주장', '계급과 가족구조가 남녀를 다르게 통제한다'],
          ['가부장', '남자는 위험 감수, 딸은 위험 회피하도록 더 엄격히 통제 → 남녀 비행 차이 확대'],
          ['균형', '균형 잡힌 가정은 차이를 줄인다']],
      x: '“범죄는 학습된다”는 서덜랜드로 바꿔 낸다.',
      t: '헤·가부' },

    /* ── 11. 피해자학 ── */
    { n: '헨티히', g: '피해', s: '독일 · 피해자학', d: '일반적 · 심리학적 피해자',
      k: [['기준', '피해자의 범죄 취약성'],
          ['유형', '일반적 피해자 · 심리학적 피해자'],
          ['저서', '『범죄자와 그의 피해자』']],
      x: '유책성 기준은 멘델존. 취약성 기준이 헨티히.',
      t: '헨·취약' },
    { n: '멘델존', g: '피해', s: '피해자학', d: '유책성 5단계 + 가상',
      k: [['기준', '범죄 발생에 대한 피해자의 책임(법적 유책성) 정도'],
          ['순서', '책임 없는 → 적은 → 가해자와 같은 → 가해자보다 큰 → 가장 큰'],
          ['추가', '허위로 꾸며 내는 가상의 피해자'],
          ['주의', '무자각의 피해자 = 책임이 적은 피해자']],
      x: '“무자각”을 책임 없는 피해자로 바꾸면 틀린다.',
      t: '없·적·같·크·가' },
    { n: '쉐이퍼', g: '피해', s: '피해자학', d: '1968 · 7유형',
      k: [['기준', '기능적 책임성 — 피해자가 범죄에서 어떤 기능·책임을 지는가'],
          ['저서', '1968 『피해자와 그의 범죄자』'],
          ['7유형', '마지막은 정치적 피해자']],
      x: '마지막 유형을 “윤리적 피해자”로 바꾸면 틀린다.',
      t: '쉐·7·기능' },
    { n: '엘렌베르거', g: '피해', s: '캐나다 · 피해자학', d: '잠재적 · 일반적',
      k: [['기준', '심리학적 기준'],
          ['유형', '잠재적 피해자 · 일반적 피해자']],
      x: '헨티히(취약성)와 기준·유형을 바꿔 낸다.',
      t: '엘·잠·일' },
    { n: '울프강', g: '피해', s: '피해자학 · 코호트', d: '피해자 촉진',
      k: [['주장', '살인 기록 분석 — 피해자가 범죄 유발 동기를 제공하기도 한다'],
          ['코호트', '필라델피아 코호트 — 소수 만성범죄자가 전체 범죄의 대부분']],
      x: '피해자 분류 기준을 유책성으로 바꾸면 틀린다(멘델존).',
      t: '울·촉진 / 소수 만성' },
    { n: '아미르', g: '피해', s: '이스라엘 · 피해자학', d: '강간 피해자 연구',
      k: [['연구', '필라델피아 강간범죄 피해자 연구 — 피해자 유발·마조히즘 등'],
          ['연결', '중화기법 사례(책임·가해·피해자 부정)와 자주 짝지어 출제']],
      x: '중화기법 종류와 사례를 서로 바꿔 낸다.',
      t: '아·강간' },
    { n: '힌델랑', g: '피해', s: '생활양식-노출이론', d: '노출 + 방어능력',
      k: [['주장', '생활양식이 범죄 노출과 방어능력을 좌우'],
          ['위험', '젊고 남자·미혼·소득과 학력이 낮을수록 피해 위험 ↑, 기혼자는 ↓'],
          ['확대', '대인범죄에서 대물범죄로 확대']],
      x: '미쓰·메이어(구조적 선택)와 뒤바꾸면 틀린다.',
      t: '힌·생노' },
    { n: '미쓰·메이어', g: '피해', s: '구조적-선택이론', d: '거시 구조 → 생활양식',
      k: [['주장', '사회의 구조적 조건이 생활양식 선택을 제한해 피해 위험을 만든다']],
      x: '생활양식-노출이론은 힌델랑. 구조적-선택이 미쓰·메이어.',
      t: '미·구조' }
  ];
  var SCH_MODE = {};      /* 과목별 마지막 화면: unit | sch */
  var SCHST = { q: '', g: '' };
  function schNorm(s) {
    return String(s == null ? '' : s).toLowerCase().replace(/\s+/g, '');
  }
  function schMatch(o, toks) {
    if (!toks.length) return true;
    var hay = schNorm([o.n, o.s, o.d, o.a || '', (o.k || []).map(function (x) { return x[0] + ' ' + x[1]; }).join(' '), o.x, o.t].join(' '));
    return toks.every(function (t) { return hay.indexOf(t) >= 0; });
  }
  function schCardHtml(o) {
    var h = '<article class="sch-c">';
    h += '<div class="sch-hd"><span class="sch-nm">' + esc(o.n) + '</span><span class="sch-sc">' + esc(o.s) + '</span></div>';
    if (o.d) h += '<div class="sch-d">' + lawFmt(o.d) + '</div>';
    if (o.a) h += '<div class="sch-a">다른 표기 · ' + esc(o.a) + '</div>';
    h += '<div class="sch-k">';
    (o.k || []).forEach(function (it) {
      h += '<div class="sch-r"><b>' + esc(it[0]) + '</b><span>' + lawFmt(it[1]) + '</span></div>';
    });
    h += '</div>';
    if (o.x) h += '<div class="sch-x"><i>함정</i><span>' + lawFmt(o.x) + '</span></div>';
    if (o.t) h += '<div class="sch-t"><i>암기</i><span>' + lawFmt(o.t) + '</span></div>';
    return h + '</article>';
  }
  function schListHtml() {
    var toks = schNorm(SCHST.q).split(' ').filter(Boolean);
    var g = SCHST.g || '', out = '', n = 0, gi = 0;
    SCH_GROUPS.forEach(function (gr) {
      if (g && g !== gr[0]) return;
      var items = SCHOLARS.filter(function (o) { return o.g === gr[0] && schMatch(o, toks); });
      if (!items.length) return;
      gi++;
      n += items.length;
      out += '<section class="sch-grp"><div class="sch-gh"><span class="sch-gi">' + (gi < 10 ? '0' + gi : gi) + '</span>' +
        esc(gr[1]) + '<b>' + items.length + '</b></div>';
      items.forEach(function (o) { out += schCardHtml(o); });
      out += '</section>';
    });
    if (!out) {
      out = '<div class="empty"><b>그 이름의 학자가 없어요</b><br>이름의 두 글자만 넣어 보세요. 예) 허쉬 · 중화 · 피해자</div>';
    }
    return { h: out, n: n };
  }
  function schToolsHtml() {
    var h = '<div class="sch-q"><span>🔎</span><input id="schQ" type="search" autocomplete="off" ' +
      'placeholder="학자 이름·이론으로 찾기 (예: 허쉬, 중화)" value="' + esc(SCHST.q) + '"></div>';
    h += '<div class="sch-fil" id="schFil">';
    h += '<button class="sch-f' + (SCHST.g ? '' : ' on') + '" data-sg="">전체<b>' + SCHOLARS.length + '</b></button>';
    SCH_GROUPS.forEach(function (gr) {
      var n = SCHOLARS.filter(function (o) { return o.g === gr[0]; }).length;
      h += '<button class="sch-f' + (SCHST.g === gr[0] ? ' on' : '') + '" data-sg="' + esc(gr[0]) + '">' +
        esc(gr[2] || gr[1]) + '<b>' + n + '</b></button>';
    });
    h += '</div><div class="sch-cnt" id="schCnt"></div><div id="schList"></div>';
    return h;
  }
  function schPaint(root) {
    root = root || $('#segLaw');
    if (!root) return;
    var list = $('#schList', root), cnt = $('#schCnt', root);
    if (!list) return;
    var r = schListHtml();
    list.innerHTML = r.h;
    if (cnt) {
      cnt.innerHTML = (SCHST.q || SCHST.g)
        ? '<b>' + r.n + '명</b> 찾음 · 전체 ' + SCHOLARS.length + '명'
        : '전체 <b>' + SCHOLARS.length + '</b>명 · 시대·학파 순서';
    }
  }
  function bindSch(root) {
    root = root || $('#segLaw');
    if (!root) return;
    var q = $('#schQ', root);
    if (q) {
      q.oninput = function () { SCHST.q = q.value; schPaint(root); };
      q.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); q.blur(); } };
    }
    $$('#schFil .sch-f', root).forEach(function (b) {
      b.onclick = function () {
        SCHST.g = b.getAttribute('data-sg') || '';
        $$('#schFil .sch-f', root).forEach(function (x) { x.classList.toggle('on', x === b); });
        schPaint(root);
        sfx('tap');
      };
    });
    schPaint(root);
  }
  function setLawMode(root, m) {
    root = root || $('#segLaw');
    if (!root) return;
    m = (m === 'sch') ? 'sch' : 'unit';
    SCH_MODE[S.subj] = m;
    $$('#pkMode .pk-m', root).forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-lm') === m); });
    var u = $('#pkUnitWrap', root), s = $('#pkSchWrap', root);
    if (u) u.classList.toggle('hidden', m === 'sch');
    if (s) {
      s.classList.toggle('hidden', m !== 'sch');
      if (m === 'sch') {
        if (!s._built) { s.innerHTML = schToolsHtml(); s._built = true; bindSch(s); }
        else schPaint(s);
      }
    }
  }
  function lawGroups() {
    return LAW_TABLE[S.subj] || null;
  }
  /* ---------- 핵심표 그리기 ---------- */
  var LAWPICK = {};   /* 과목별로 마지막에 고른 단원을 기억한다 */
  function lawFmt(s) {
    var h = esc(String(s == null ? '' : s));
    h = h.replace(/\*\*([^*]+)\*\*/g, '<b class="pk-hl">$1</b>');
    h = h.replace(/(\d+(?:\.\d+)?\s*\/\s*\d+(?:\.\d+)?|\d+(?:\.\d+)?\s*(?:%|년|개월|일|시간|분|초|만원|만|원(?!칙)|개|종|명|회|배|세|급|호|조|항|장|차|점|주)?)/g,
      '<b class="pk-num">$1</b>');
    return h;
  }
  function pkBullet(s) {
    var t = String(s), i = t.indexOf(' : ');
    if (i > 0) return '<b>' + lawFmt(t.slice(0, i)) + '</b>' + lawFmt(t.slice(i + 3));
    return lawFmt(t);
  }
  function lawRowText(r) {
    if (r.cmp) return [r.cmp.h].concat(r.cmp.cols.map(function (c) { return c.h + ' ' + (c.d || []).join(' '); })).join(' ');
    return [r.k, r.w, r.v, (r.c || []).join(' '), (r.b || []).join(' '), r.t].join(' ');
  }
  function lawRowCond(r) { return r.cmp ? r.cmp.h : (r.k || ''); }
  function lawRowAns(r) {
    if (r.cmp) return r.cmp.cols.map(function (c) { return c.h + ' : ' + ((c.d || [])[0] || ''); }).join(' / ');
    return r.v || (r.c || []).join('·') || (r.b || [])[0] || '';
  }
  function lawUnitsOf(groups) {
    var out = [], seen = {};
    (LAW_UNIT_ORDER[S.subj] || []).forEach(function (u) {
      groups.forEach(function (grp) { if (grp.u === u && !seen[u]) { seen[u] = 1; out.push(u); } });
    });
    groups.forEach(function (grp) { if (grp.u && !seen[grp.u]) { seen[grp.u] = 1; out.push(grp.u); } });
    return out;
  }
  function lawCount(groups, u) {
    var n = 0;
    groups.forEach(function (g) { if (!u || g.u === u) n += g.rows.length; });
    return n;
  }
  function lawRowHtml(r, n) {
    if (r.cmp) {
      var cls = 'pk-cc' + (r.cmp.cols.length > 2 ? ' pk-cc3' : '');
      var h = '<div class="pk-cmp"><div class="pk-cmp-h">' + lawFmt(r.cmp.h) + '</div><div class="' + cls + '">';
      r.cmp.cols.forEach(function (c) {
        h += '<div class="pk-cmp-c"><b>' + lawFmt(c.h) + '</b>';
        (c.d || []).forEach(function (d) { h += '<span>' + lawFmt(d) + '</span>'; });
        h += '</div>';
      });
      h += '</div>';
      if (r.t) h += '<div class="pk-t"><i>암기</i><span>' + lawFmt(r.t) + '</span></div>';
      return h + '</div>';
    }
    var h = '<div class="pk-row"><div class="pk-top"><span class="pk-no">' + n + '</span>' +
      '<span class="pk-k">' + lawFmt(r.k) + '</span>' +
      (r.w ? '<span class="pk-w">' + esc(r.w) + '</span>' : '') + '</div>';
    if (r.v) h += '<div class="pk-v">' + lawFmt(r.v) + '</div>';
    if (r.c && r.c.length) {
      h += '<div class="pk-c">';
      r.c.forEach(function (x) { h += '<i>' + lawFmt(x) + '</i>'; });
      h += '</div>';
    }
    if (r.b && r.b.length) {
      h += '<ul class="pk-b">';
      r.b.forEach(function (x) { h += '<li>' + pkBullet(x) + '</li>'; });
      h += '</ul>';
    }
    if (r.t) h += '<div class="pk-t"><i>암기</i><span>' + lawFmt(r.t) + '</span></div>';
    return h + '</div>';
  }
  function lawUnitHtml(groups) {
    var units = lawUnitsOf(groups), pick = LAWPICK[S.subj] || '';
    if (pick && units.indexOf(pick) < 0) pick = '';
    var h = '<div class="pk-note"><b class="pk-num">금색</b> = 시험에 그대로 나오는 숫자 · <b class="pk-hl">파란 글씨</b> = 바꿔 내는 낱말. 아래 <b>단원</b>을 누르면 그 부분만 봐요.</div>';
    h += '<div class="pk-unitbar" id="pkUnits">';
    h += '<button class="pk-unit' + (pick ? '' : ' on') + '" data-lu="">전체<b>' + lawCount(groups) + '</b></button>';
    units.forEach(function (u) {
      h += '<button class="pk-unit' + (pick === u ? ' on' : '') + '" data-lu="' + escA(u) + '">' + esc(u) + '<b>' + lawCount(groups, u) + '</b></button>';
    });
    h += '</div><div class="pk-fl" id="pkFl"></div><div id="pkList">';
    var n = 0, gi = 0;
    groups.forEach(function (grp) {
      gi++;
      var cnt = 0;
      h += '<section class="pk-group" id="law-g' + gi + '" data-u="' + escA(grp.u || '') + '">';
      h += '<div class="pk-gh"><span class="pk-gi">' + (gi < 10 ? '0' + gi : gi) + '</span>' + esc(grp.g) + '</div>';
      h += '<div class="pk-rows">';
      grp.rows.forEach(function (r) { if (!r.cmp) n++; cnt++; h += lawRowHtml(r, n); });
      h += '</div>';
      if (grp.tip) h += '<div class="pk-tip"><i>포인트</i><span>' + lawFmt(grp.tip) + '</span></div>';
      h += '</section>';
    });
    h += '</div>';
    h += '<p class="lib-sub" style="margin-top:8px">법령 숫자는 2026. 11. 현행 원문 확인분, 판례·이론은 표준 교재 기준이에요.</p>';
    return h;
  }
  /* 범죄학은 [단원별] ↔ [학자별 총정리] 두 화면을 오간다 (2026-12-06) */
  function lawHtml() {
    var groups = lawGroups(), s = SUBJ[S.subj];
    if (!groups) {
      return '<div class="empty">' + esc(s ? s.name : '이 과목') + '은(는) 핵심표를 아직 만들지 않았어요.<br>핵심표는 형사법·경찰학·범죄학 세 과목에 있어요.</div>';
    }
    var sch = S.subj === 'cri';
    var mode = (sch && SCH_MODE[S.subj] === 'sch') ? 'sch' : 'unit';
    var h = '';
    if (sch) {
      h += mmEntryHtml();
      h += '<div class="pk-mode" id="pkMode">' +
        '<button class="pk-m' + (mode === 'unit' ? ' on' : '') + '" data-lm="unit">📚 단원별</button>' +
        '<button class="pk-m' + (mode === 'sch' ? ' on' : '') + '" data-lm="sch">👤 학자별 총정리<b>' + SCHOLARS.length + '</b></button>' +
        '</div>';
    }
    h += '<div id="pkUnitWrap"' + (mode === 'sch' ? ' class="hidden"' : '') + '>' + lawUnitHtml(groups) + '</div>';
    if (sch) h += '<div id="pkSchWrap"' + (mode === 'sch' ? '' : ' class="hidden"') + '></div>';
    return h;
  }
  function applyLawFilter(root, u) {
    root = root || $('#segLaw');
    if (!root) return;
    u = u || '';
    LAWPICK[S.subj] = u;
    $$('.pk-unit', root).forEach(function (b) { b.classList.toggle('on', (b.getAttribute('data-lu') || '') === u); });
    var shown = 0;
    $$('.pk-group', root).forEach(function (g) {
      var ok = !u || g.getAttribute('data-u') === u;
      g.classList.toggle('hidden', !ok);
      if (ok) shown++;
    });
    var fl = $('#pkFl', root);
    if (fl) fl.innerHTML = u ? ('<b>' + esc(u) + '</b>만 보는 중 · ' + shown + '묶음') : ('전체 단원 · ' + shown + '묶음');
  }
  function bindLawRows(root) {
    root = root || $('#segLaw');
    if (!root) return;
    $$('.pk-unit', root).forEach(function (b) {
      b.onclick = function () {
        var u = b.getAttribute('data-lu') || '';
        applyLawFilter(root, u);
        sfx('tap');
      };
    });
    $$('#pkMode .pk-m', root).forEach(function (b) {
      b.onclick = function () { setLawMode(root, b.getAttribute('data-lm')); sfx('tap'); };
    });
    applyLawFilter(root, LAWPICK[S.subj] || '');
    if ($('#pkSchWrap', root)) setLawMode(root, SCH_MODE[S.subj] || 'unit');
    var mmb = $('#mmOpen', root);
    if (mmb) mmb.onclick = function () { sfx('tap'); mmOpen(this); };
  }
  /* 🧩 범죄학 학자 짝맞추기 — 98쌍 (2026-12-23 신설)
     출처: app.js SCHOLARS(학자별 총정리) 98명 카드의 n·s·d·k·t, LAW_TABLE 범죄학, 두문자, data.js 범죄학 문항.
     t = 이론·학설, f = 결정적 특징(한 줄), u = 단원 번호(0~10), l = 기본강의 번호, alt = 다른 표기 */
  var MM_PAIRS = [
    { id: "m001", n: "베카리아", g: "고전", t: "고전학파(억제이론)", f: "신속·확실·비례 3요소 · 배심원 평결", u: 3, l: 3, alt: "" },
    { id: "m002", n: "벤담", g: "고전", t: "공리주의(고전학파)", f: "확실·엄중·신속 3요소 · 파놉티콘", u: 3, l: 8, alt: "" },
    { id: "m003", n: "케틀레", g: "고전", t: "통계학파 · 벨기에", f: "“사회는 범죄를 예비” · 범죄통계표", u: 1, l: 4, alt: "" },
    { id: "m004", n: "게리", g: "고전", t: "지도학파 · 프랑스", f: "프랑스 · 범죄지도", u: 1, l: 4, alt: "" },
    { id: "m005", n: "콩트", g: "고전", t: "실증주의 철학", f: "‘사회학의 아버지’ · 사회물리학", u: 1, l: 4, alt: "" },
    { id: "m006", n: "롬브로조", g: "생물", t: "범죄인류학", f: "생래적 범죄인 · 격세유전", u: 4, l: 9, alt: "" },
    { id: "m007", n: "페리", g: "생물", t: "범죄포화의 법칙", f: "교화 가능 · 사회제도 개량", u: 4, l: 9, alt: "" },
    { id: "m008", n: "가로팔로", g: "생물", t: "자연범", f: "연민(도덕 감정) 결여", u: 4, l: 9, alt: "" },
    { id: "m009", n: "고링", g: "생물", t: "통계적 실증주의", f: "유전학적 열등성 · 피어슨과 통계", u: 4, l: 9, alt: "" },
    { id: "m010", n: "후튼", g: "생물", t: "생물학적 원인론", f: "17,000명 조사 · 생래적 범죄인설 부활", u: 4, l: 9, alt: "" },
    { id: "m011", n: "크레취머", g: "생물", t: "체형이론(독일)", f: "세장형·투사형·비만형", u: 4, l: 10, alt: "" },
    { id: "m012", n: "셀던", g: "생물", t: "체형이론(미국)", f: "내배엽·중배엽·외배엽 · 중배엽이 범죄", u: 4, l: 10, alt: "셸던" },
    { id: "m013", n: "덕데일", g: "생물", t: "가계연구 · 쥬크가", f: "쥬크가 · 유전 긍정", u: 4, l: 11, alt: "" },
    { id: "m014", n: "고다드", g: "생물", t: "가계연구 · 우생학", f: "칼리카크가 · 산아제한", u: 4, l: 11, alt: "" },
    { id: "m015", n: "랑게", g: "생물", t: "쌍생아 연구", f: "일란성 쌍생아 일치율 ↑", u: 4, l: 11, alt: "" },
    { id: "m016", n: "슐징어", g: "생물", t: "입양아 연구(덴마크)", f: "생물학적 부모의 범죄성 영향", u: 4, l: 11, alt: "슐싱어" },
    { id: "m017", n: "허칭스·메드닉", g: "생물", t: "입양아 연구(생부·양부)", f: "범죄율: 생부·양부 > 생부만 > 양부만 > 없음", u: 4, l: 11, alt: "" },
    { id: "m018", n: "크로우", g: "생물", t: "입양아 연구(어머니 기준)", f: "범죄자인 어머니의 양자", u: 4, l: 11, alt: "" },
    { id: "m019", n: "제이콥스", g: "생물", t: "염색체 연구(XYY)", f: "스코틀랜드 · XYY 1965", u: 4, l: 11, alt: "" },
    { id: "m020", n: "프로이드", g: "심리", t: "정신분석학", f: "이드·에고·슈퍼에고", u: 4, l: 14, alt: "" },
    { id: "m021", n: "아이젠크", g: "심리", t: "성격이론", f: "성격 3차원", u: 4, l: 15, alt: "" },
    { id: "m022", n: "반두라", g: "심리", t: "사회학습이론 · 관찰학습", f: "관찰학습 · 대리강화 · 보보인형", u: 4, l: 14, alt: "" },
    { id: "m023", n: "스키너", g: "심리", t: "행동주의", f: "조작적 조건형성 · 동물실험", u: 4, l: 14, alt: "" },
    { id: "m024", n: "볼비", g: "심리", t: "애착이론", f: "모성 애착 결핍", u: 4, l: 14, alt: "보울비" },
    { id: "m025", n: "콜버그", g: "심리", t: "도덕발달이론", f: "3수준 6단계 · 범죄자 1·2단계", u: 4, l: 15, alt: "" },
    { id: "m026", n: "클레클리", g: "심리", t: "사이코패스 · 정상성의 가면", f: "『정상성의 가면』 · 수치심 부족", u: 4, l: 14, alt: "" },
    { id: "m027", n: "리켄", g: "심리", t: "사이코패스 · 소시오패스", f: "1차: 타고난 기질 · 2차: 후천", u: 4, l: 14, alt: "" },
    { id: "m028", n: "슈나이더", g: "심리", t: "정신병질 유형론", f: "발양성·우울성·의지박약성", u: 4, l: 14, alt: "" },
    { id: "m029", n: "뒤르켐", g: "구조", t: "아노미이론", f: "『자살론』 · 범죄는 정상", u: 5, l: 18, alt: "" },
    { id: "m030", n: "머튼", g: "구조", t: "긴장이론(아노미)", f: "문화적 목표 ↔ 제도적 수단 · 적응 5", u: 5, l: 19, alt: "" },
    { id: "m031", n: "애그뉴", g: "구조", t: "일반긴장이론", f: "긴장 3유형 · 실패·소멸(=제거·상실)·발생(=제시·출현)", u: 5, l: 19, alt: "아그뉴" },
    { id: "m032", n: "메스너·로젠펠드", g: "구조", t: "제도적 아노미", f: "아메리칸드림 4가지", u: 5, l: 19, alt: "" },
    { id: "m033", n: "쇼·맥케이", g: "구조", t: "사회해체이론 · 전이지대", f: "빠른 이동성 + 인종·민족 이질성", u: 5, l: 18, alt: "쇼와 맥케이" },
    { id: "m034", n: "파크·버제스", g: "구조", t: "인간생태학", f: "동심원 5지대", u: 5, l: 20, alt: "" },
    { id: "m035", n: "콘하우저", g: "구조", t: "사회해체이론 · 해체와 하위문화 분리", f: "빈곤·민족 다양성·주거 불안정", u: 5, l: 18, alt: "" },
    { id: "m036", n: "버식·웹", g: "구조", t: "사회해체이론 · 지역사회 조직화", f: "이웃 네트워크 부재 → 비공식 감시 약화", u: 5, l: 18, alt: "" },
    { id: "m037", n: "샘슨", g: "구조", t: "집합효율성", f: "신뢰 + 개입 의지", u: 5, l: 18, alt: "" },
    { id: "m038", n: "셀린", g: "구조", t: "문화갈등이론", f: "집단별 행위규범과 법의 갈등", u: 5, l: 23, alt: "" },
    { id: "m039", n: "밀러", g: "구조", t: "하위문화이론", f: "관심의 초점 6가지", u: 5, l: 20, alt: "" },
    { id: "m040", n: "코헨", g: "구조", t: "비행하위문화", f: "지위좌절 · 반동형성", u: 5, l: 20, alt: "" },
    { id: "m041", n: "클로워드·올린", g: "구조", t: "차별적 기회구조", f: "범죄적·갈등적·도피적 3하위문화", u: 5, l: 20, alt: "클라워드·올린 / 클라워드와 올린" },
    { id: "m042", n: "콜빈", g: "구조", t: "차별적 강제이론", f: "잠재적 특질 · 강제적·비일관적 통제", u: 5, l: 21, alt: "" },
    { id: "m043", n: "서덜랜드", g: "학습", t: "차별적 접촉이론", f: "9명제 · 입법·위반·대응", u: 6, l: 20, alt: "" },
    { id: "m044", n: "타르드", g: "학습", t: "모방이론", f: "모방 3법칙", u: 6, l: 20, alt: "" },
    { id: "m045", n: "글레이저", g: "학습", t: "차별적 동일시", f: "직접 접촉 없이도 학습", u: 6, l: 20, alt: "" },
    { id: "m046", n: "버지스·에이커스", g: "학습", t: "사회학습이론 · 차별적 강화", f: "사회학습 4요소", u: 6, l: 20, alt: "" },
    { id: "m047", n: "사이크스·맛차", g: "학습", t: "중화이론 · 드리프트", f: "중화 5기법", u: 6, l: 20, alt: "사익스·마츠아 · 마차" },
    { id: "m048", n: "레클리스", g: "통제", t: "봉쇄이론", f: "내적·외적 봉쇄", u: 6, l: 21, alt: "레크리스" },
    { id: "m049", n: "나이", g: "통제", t: "통제이론 · 가정", f: "가정의 비공식 간접통제", u: 6, l: 21, alt: "나이(Nye)" },
    { id: "m050", n: "허쉬", g: "통제", t: "사회유대이론", f: "애착·전념·참여·신념", u: 6, l: 21, alt: "히르시" },
    { id: "m051", n: "갓프레드슨·허쉬", g: "통제", t: "자기통제이론", f: "낮은 자기통제 + 기회", u: 6, l: 21, alt: "" },
    { id: "m052", n: "티틀", g: "통제", t: "통제균형이론", f: "행사하는 통제 ÷ 받는 통제", u: 6, l: 21, alt: "" },
    { id: "m053", n: "토비", g: "통제", t: "사회통제이론", f: "순응 이해관계가 클수록 비행 억제", u: 6, l: 21, alt: "" },
    { id: "m054", n: "손베리", g: "통제", t: "상호작용이론", f: "통제 + 학습 통합", u: 7, l: 25, alt: "" },
    { id: "m055", n: "엘리엇", g: "통제", t: "통합이론", f: "긴장 + 통제 + 학습", u: 7, l: 26, alt: "" },
    { id: "m056", n: "샘슨·라웁", g: "통제", t: "연령등급이론", f: "전환점 · 상태의존", u: 7, l: 25, alt: "샘슨과 라웁" },
    { id: "m057", n: "모핏", g: "통제", t: "발달이론", f: "생애지속형 ↔ 청소년기한정형", u: 7, l: 25, alt: "" },
    { id: "m058", n: "패터슨", g: "통제", t: "강압이론", f: "강압적 양육 · 조기개시", u: 7, l: 25, alt: "" },
    { id: "m059", n: "지오다노", g: "통제", t: "인지적 전환", f: "대체자아 구체화 · 인지적 전환 4요소", u: 7, l: 25, alt: "" },
    { id: "m060", n: "그린버그", g: "통제", t: "연령-범죄곡선", f: "10대 후반 정점 · 20대 이후 감소", u: 7, l: 25, alt: "" },
    { id: "m061", n: "호체·호프만", g: "통제", t: "범죄생활 곡선", f: "범죄생활 곡선 · 생애 궤적", u: 7, l: 25, alt: "" },
    { id: "m062", n: "탄넨바움", g: "낙인", t: "낙인이론 · 악의 극화", f: "공식 개입이 없어도 낙인", u: 6, l: 22, alt: "타넨바움 · 태넌바움" },
    { id: "m063", n: "레머트", g: "낙인", t: "낙인이론 · 1차→2차 일탈", f: "2차 일탈은 낙인 뒤 정체성", u: 6, l: 22, alt: "" },
    { id: "m064", n: "베커", g: "낙인", t: "낙인이론 · 순차적 모델", f: "낙인 → 새 환경 → 다음 일탈", u: 6, l: 22, alt: "" },
    { id: "m065", n: "슈어", g: "낙인", t: "낙인이론 · 자아낙인·3차 일탈", f: "심리적 협상 실패로 스스로 낙인", u: 6, l: 22, alt: "" },
    { id: "m066", n: "브레이스웨이트", g: "낙인", t: "재통합적 수치이론", f: "비행은 수치, 사람은 다시 받아 줌", u: 6, l: 22, alt: "" },
    { id: "m067", n: "볼드", g: "갈등", t: "집단갈등이론", f: "집단 이익 충돌 · 입법정책", u: 7, l: 23, alt: "" },
    { id: "m068", n: "터크", g: "갈등", t: "권력갈등이론", f: "조직화 O·교활 X일 때 갈등 확률 최고", u: 7, l: 23, alt: "" },
    { id: "m069", n: "퀴니", g: "갈등", t: "경제계급론", f: "적응·저항·지배억압", u: 7, l: 23, alt: "" },
    { id: "m070", n: "스피처", g: "갈등", t: "갈등이론 · 문제 인구", f: "문제 인구는 비숙련 노동자", u: 7, l: 23, alt: "" },
    { id: "m071", n: "챔블리스·사이드만", g: "갈등", t: "도구적 마르크스주의", f: "합의론의 신화", u: 7, l: 23, alt: "세이드만" },
    { id: "m072", n: "테일러·월튼·영", g: "갈등", t: "비판범죄학", f: "『신범죄학』", u: 7, l: 23, alt: "" },
    { id: "m073", n: "봉거", g: "갈등", t: "마르크스주의 범죄학", f: "마르크스주의 최초 적용", u: 7, l: 23, alt: "" },
    { id: "m074", n: "마르크스", g: "갈등", t: "갈등이론의 뿌리", f: "계급 · 소외", u: 7, l: 23, alt: "" },
    { id: "m075", n: "제프리", g: "환경", t: "환경범죄학 · CPTED 개념화", f: "억제·복귀·환경개선 3모델", u: 8, l: 33, alt: "" },
    { id: "m076", n: "뉴먼", g: "환경", t: "방어공간이론", f: "영역성·자연적 감시·이미지·환경", u: 8, l: 33, alt: "" },
    { id: "m077", n: "제이콥스", g: "환경", t: "환경범죄학 · 거리의 눈", f: "사람들의 시선이 자연적 감시", u: 8, l: 33, alt: "" },
    { id: "m078", n: "클라크", g: "환경", t: "상황적 범죄예방 · CRAVED", f: "합리적 선택 · 비용과 이익 계산", u: 8, l: 33, alt: "" },
    { id: "m079", n: "코니쉬·클라크", g: "환경", t: "상황적 범죄예방 · 5원리", f: "5원리 · 25기법", u: 8, l: 35, alt: "" },
    { id: "m080", n: "코헨·펠슨", g: "환경", t: "일상활동이론", f: "동기화된 범죄자·적절한 대상·보호자 부재", u: 8, l: 35, alt: "" },
    { id: "m081", n: "에크", g: "환경", t: "범죄삼각형", f: "범죄삼각형 + 통제인(handler)", u: 8, l: 33, alt: "" },
    { id: "m082", n: "브랜팅햄", g: "환경", t: "범죄패턴이론", f: "장소 + 시간 패턴", u: 8, l: 33, alt: "브렌팅햄" },
    { id: "m083", n: "윌슨·켈링", g: "환경", t: "깨진 유리창 이론", f: "무질서 방치 → 비공식 통제 붕괴", u: 8, l: 33, alt: "" },
    { id: "m084", n: "골드스타인", g: "환경", t: "문제지향 경찰활동", f: "SARA 4단계", u: 8, l: 33, alt: "" },
    { id: "m085", n: "톤리·패링턴", g: "환경", t: "발달적 예방", f: "위험요인 · 보호요인", u: 8, l: 33, alt: "" },
    { id: "m086", n: "폴락", g: "여성", t: "여성범죄 · 기사도정신", f: "체포·기소·유죄판결 하기를 꺼린다 → 암수", u: 10, l: 6, alt: "" },
    { id: "m087", n: "애들러", g: "여성", t: "여성범죄 · 신여성범죄자", f: "여성의 사회적 역할 ↑ → 범죄도 닮아간다", u: 10, l: 6, alt: "" },
    { id: "m088", n: "사이먼", g: "여성", t: "여성범죄 · 사회참여→재산범죄", f: "직업 관련 범죄 기회 ↑", u: 10, l: 6, alt: "" },
    { id: "m089", n: "체스니-린드", g: "여성", t: "여성범죄 · 지위비행 이중 잣대", f: "소년사법이 소녀에게 더 가혹", u: 10, l: 6, alt: "" },
    { id: "m090", n: "헤이건", g: "여성", t: "권력통제이론", f: "계급·가족구조가 남녀를 다르게 통제", u: 10, l: 6, alt: "" },
    { id: "m091", n: "헨티히", g: "피해", t: "피해자학 · 취약성 기준", f: "취약성 기준 · 일반적/심리학적", u: 9, l: 44, alt: "" },
    { id: "m092", n: "멘델존", g: "피해", t: "피해자학 · 유책성 5단계", f: "책임 정도 순 · 가상의 피해자", u: 9, l: 44, alt: "" },
    { id: "m093", n: "쉐이퍼", g: "피해", t: "피해자학 · 기능적 책임성 7유형", f: "1968 · 정치적 피해자", u: 9, l: 44, alt: "" },
    { id: "m094", n: "엘렌베르거", g: "피해", t: "피해자학 · 심리학적 기준", f: "심리학적 기준 · 잠재적 피해자", u: 9, l: 44, alt: "" },
    { id: "m095", n: "울프강", g: "피해", t: "피해자학 · 피해자 촉진", f: "필라델피아 코호트 · 소수 만성범죄자", u: 9, l: 44, alt: "" },
    { id: "m096", n: "아미르", g: "피해", t: "피해자학 · 강간 피해자 연구", f: "피해자 유발 · 마조히즘", u: 9, l: 44, alt: "" },
    { id: "m097", n: "힌델랑", g: "피해", t: "생활양식-노출이론", f: "노출 + 방어능력 · 젊고 남자·미혼", u: 9, l: 44, alt: "" },
    { id: "m098", n: "미쓰·메이어", g: "피해", t: "구조적-선택이론", f: "거시 구조 → 생활양식 선택 제한", u: 9, l: 44, alt: "" },
  ];

  /* ── MM_PAIRS ↔ SCHOLARS 1:1 매칭 (2026-12-23)
     · SCHOLARS(학자별 총정리 98장)의 k(핵심 설명)·x(시험 함정)·t(두문자)를 짝맞추기 피드백과 완료 정리에 그대로 쓴다.
     · pair.n으로 찾고, 동명이인 '제이콥스'(m019 XYY ↔ m077 거리의 눈)는 카드 이름의 괄호 힌트와
       pair.t·pair.f 낱말이 s·d·k·x 중 어디에 더 겹치는지로 가른다. 없는 카드는 null. */
  var MM_TRAP_SHORT = {
    m001: '『감옥상태론』은 하워드, 파놉티콘은 벤담(영국)이에요. 베카리아(이탈리아)와 나라·책을 바꿔 적으면 틀려요.',
    m002: '파놉티콘(원형 감옥)은 벤담이에요. 베카리아는 『범죄와 형벌』에서 신속·확실·비례 3요소를 말했어요.',
    m006: '‘여성적 특징 과도’로 바꾸면 틀려요 — ‘유전학적 열등성’은 고링(영국)이에요.',
    m007: '‘교화 불가능·사형 불가피’는 페리가 아니에요. 이탈리아 3인(롬브로조·페리·가로팔로)의 주장을 서로 바꿔 적으면 틀려요.',
    m011: '이름·나라·체형을 바꿔 적으면 틀려요 — 크레취머=독일·세장·투사·비만형, 셀던=미국·내배엽·중배엽·외배엽.',
    m012: '이름·나라·체형을 바꿔 적으면 틀려요 — 셀던=미국·내배엽·중배엽·외배엽(범죄 다발 중배엽, 비만=내배엽).',
    /* SCHOLARS.x 원본의 '아래 카드' 같은 화면 밖 위치 안내를 짝맞추기 화면용 문장으로 대체 */
    m037: '집합효율성을 쇼·맥케이 것으로 바꾸면 틀려요 — 발달 쪽의 ‘샘슨·라웁’(연령등급이론)과 구분해요.',
    m003: '케틀레를 ‘순전한 자유의사론자’로 적으면 틀려요. ‘사회학의 아버지·사회물리학’은 콩트예요.',
    m004: '게리를 벨기에, 케틀레를 프랑스로 바꿔 내면 틀려요. (게리 = 프랑스 · 케틀레 = 벨기에)',
    m005: '콩트는 철학자예요. ‘사회는 범죄를 예비’는 케틀레, 범죄학 정의(입·위·반)는 서덜랜드예요.',
    m008: '자연범을 페리로, 범죄포화를 가로팔로로 바꾸면 틀려요. 셋 다 이탈리아 실증학파(롬브로조·페리·가로팔로)예요.',
    m009: '‘신체적 변이 때문’이라고 하면 롬브로조예요. 고링은 ‘유전학적 열등성’이에요.',
    m010: '고링의 반박을 받아들이지 않고 자기 주장을 밀었어요 — ‘후튼이 물러섰다’는 틀려요.',
    m013: '우생학·산아제한은 고다드이고, 덕데일은 공공정책을 주장했어요.',
    m018: '아버지 기준으로 바꾸면 틀려요 — 크로우는 범죄자인 ‘어머니’의 양자를 봤어요.',
    m024: '볼비를 ‘차별적 강화이론’과 바꿔 적으면 틀려요(보울비로도 표기).',
    m028: '유형 이름을 서로 바꾸면 틀려요. 독일 슈나이더(정신병질 유형)와 미국 셀던(체형)을 섞어도 틀려요.',
    m029: '유기적 → 기계적으로 뒤집으면 틀려요. 이기적 자살(통합 부족)과 아노미적 자살(규제 약화)도 서로 바꾸면 틀려요.',
    m039: '클로워드·올린의 차별적 기회구조와 뒤바꿔 적으면 틀려요.',
    m040: '미시이론으로 분류하면 틀려요. 일상활동이론의 코헨(L. Cohen)과는 다른 사람이에요.',
    m045: '에이커스의 사회학습과 뒤바꿔 적으면 틀려요.',
    m047: '‘피해가 없다’는 가해의 부정, ‘피해자가 나쁘다’는 피해자의 부정이에요 — 사례를 서로 바꾸면 틀려요.',
    m049: '양심·죄의식으로 스스로 참는 내부적 통제는 나이 설명이 아니에요.',
    m050: '전념과 참여를 서로 바꾸면 틀려요 — 전념=미래를 위한 투자, 참여=하는 일에 빠져 지내기.',
    m055: '사회유대이론만 넣으면 같은 축이라 틀려요(엘리엇은 긴장·통제·학습 통합).',
    m061: '연령-범죄 곡선(그린버그)과 이름을 바꿔 적으면 틀려요.',
    m072: '저자 짝을 바꾸면 틀려요. 영국의 신범죄학 3인(테일러·월튼·영)이고, 좌파 현실주의(영)와 구분해요.',
    m090: '가부장적 가정일수록 남녀 비행 차이가 커지고, 균형 잡힌 가정일수록 차이가 줄어요 — 이 방향을 뒤집으면 틀려요.',
    m091: '유책성 기준은 멘델존, 취약성 기준은 헨티히예요.',
    m094: '헨티히(취약성)와 기준·유형을 바꿔 적으면 틀려요.',
    m096: '피해자 유발·마조히즘 강간 피해자 연구를 헨티히(취약성 기준)나 멘델존(유책성 5단계)으로 바꾸면 틀려요.',
    m098: '생활양식-노출이론은 힌델랑, 구조적-선택이론은 미쓰·메이어예요.'
  };
  var MM_SCH_BY_BASE = null;
  function mmSchBaseName(n) { return String(n || '').replace(/\(.*?\)/g, '').replace(/\s+/g, ''); }
  function mmSchPlainText(sc) {
    var parts = [sc.n, sc.s, sc.d, sc.t, sc.x];
    (sc.k || []).forEach(function (kv) { parts.push(kv[0], kv[1]); });
    return parts.join(' ');
  }
  function mmSchWords(str) {
    return String(str || '').split(/[^0-9A-Za-z가-힣]+/).filter(function (w) { return w.length >= 2; });
  }
  function mmSchIndex() {
    if (MM_SCH_BY_BASE) return MM_SCH_BY_BASE;
    var idx = {};
    SCHOLARS.forEach(function (sc) {
      var b = mmSchBaseName(sc.n);
      if (!idx[b]) idx[b] = [];
      idx[b].push(sc);
    });
    MM_SCH_BY_BASE = idx;
    return idx;
  }
  function mmAltBaseNames(alt) {
    if (!alt) return [];
    var out = [];
    String(alt).split(/[\/·]/).forEach(function (part) {
      var b = mmSchBaseName(part.replace(/와|과/g, ''));
      if (b.length >= 2 && out.indexOf(b) < 0) out.push(b);
    });
    return out;
  }
  function mmScholarOf(pair) {
    if (!pair) return null;
    var i;
    /* 1) 이름이 글자 그대로 같은 학자 카드 */
    for (i = 0; i < SCHOLARS.length; i++) if (SCHOLARS[i].n === pair.n) return SCHOLARS[i];
    /* 2) 괄호를 뗀 이름(또는 다른 표기)으로 후보 찾기 */
    var idx = mmSchIndex(), cand = (idx[mmSchBaseName(pair.n)] || []).slice();
    if (!cand.length) {
      mmAltBaseNames(pair.alt).forEach(function (b) {
        (idx[b] || []).forEach(function (sc) { if (cand.indexOf(sc) < 0) cand.push(sc); });
      });
    }
    if (!cand.length) return null;
    if (cand.length === 1) return cand[0];
    /* 3) 동명이인 — 괄호 힌트(예: XYY)와 pair.t·pair.f 낱말이 겹치는 카드로 가른다 */
    var hintTxt = ' ' + pair.n + ' ' + pair.t + ' ' + pair.f + ' ';
    var words = mmSchWords(pair.t + ' ' + pair.f);
    var best = null, bestScore = -1;
    cand.forEach(function (sc) {
      var txt = mmSchPlainText(sc), score = 0;
      words.forEach(function (w) { if (txt.indexOf(w) >= 0) score++; });
      var hint = (String(sc.n).match(/\((.*?)\)/) || [])[1];
      if (hint && hintTxt.indexOf(hint) >= 0) score += 3;
      if (score > bestScore) { best = sc; bestScore = score; }
    });
    return best;
  }

  var MMKEY = 'police_scholar_match_v1';
  var MM_GAP = [1, 3, 7, 14, 30, 60];
  /* 일반 다음 5짝 전략 상수(2026-12-23 뮤즈 합의 ② 혼합·간격형)
     · 한 판 약한 짝 상한 2짝 · 약한 짝이 15개 이상 쌓이면 집중 복습 안내 */
  var MM_WEAK_CAP = 2;
  var MM_WEAK_PILE = 15;
  var MM_GROUPS = SCH_GROUPS.map(function (g) { return { k: g[0], t: g[2] || g[1] }; });
  var MM_UNITS = ['범죄의 개념과 정의', '범죄학의 발전과 연구방법', '범죄의 측정과 암수범죄', '고전주의·억제이론', '생물학적·심리학적 원인론', '사회구조이론', '사회과정이론', '갈등·발달·통합이론', '범죄예측·범죄예방·CPTED', '교정·소년사법·피해자', '범죄유형론 (특수·마약·조직)'];
  var MM_MODES = [
    { k: 'A', t: '학자 ↔ 이론', s: '기본 · 2단 짝맞추기' },
    { k: 'B', t: '특징 변별', s: '학자·이론 ↔ 한 줄 단서' },
    { k: 'C', t: '역방향', s: '이론·특징 → 학자' }
  ];
  /* 같은 판 동시 출제 금지 — 동명이인 '제이콥스'(XYY 연구 / 거리의 눈) */
  var MM_NO_PAIR = [['m019', 'm077']];
  var MM = {
    open: false, phase: 'home', mode: 'A', fam: '', onlyChecked: false,
    round: [], prevIds: [], left: [], right: [], sel: null, matched: {}, missed: {}, missRec: {},
    pass: 1, total: 0, firstTry: 0, elim: 0, wrongTaps: 0, fill: null,
    strip: null, shake: null, _shTok: 0, _stTok: 0, _t0: 0, _saveWarned: false
  };
  var MMS = null;

  function mmNum(v) { v = Number(v); return (isFinite(v) && v > 0) ? Math.floor(v) : 0; }
  function mmDayStr(v) {
    if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return '';
    var y = +v.slice(0, 4), m = +v.slice(5, 7), d = +v.slice(8, 10);
    var dt = new Date(y, m - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return '';
    return v;
  }
  function mmCleanStat(o) {
    if (!o || typeof o !== 'object') return { s: 0, r: 0, w: 0, k: 0, d: '', a: '', lk: '' };
    return {
      s: mmNum(o.s), r: mmNum(o.r), w: mmNum(o.w),
      k: Math.min(mmNum(o.k), MM_GAP.length),
      d: mmDayStr(o.d), a: mmDayStr(o.a), lk: mmDayStr(o.lk)
    };
  }
  /* 저장소를 읽을 때 필드별 타입을 검사하고(깨진 값·NaN 차단) 첫 저장부터 v:1을 남긴다 */
  function mmLoad() {
    if (MMS) return MMS;
    try { MMS = JSON.parse(localStorage.getItem(MMKEY) || 'null'); } catch (e) { MMS = null; }
    if (!MMS || typeof MMS !== 'object' || Array.isArray(MMS)) MMS = {};
    var clean = { v: 1, p: {}, recent: [] };
    if (MMS.p && typeof MMS.p === 'object' && !Array.isArray(MMS.p)) {
      Object.keys(MMS.p).forEach(function (id) {
        if (mmById(id)) clean.p[id] = mmCleanStat(MMS.p[id]);
      });
    }
    if (Array.isArray(MMS.recent)) {
      clean.recent = MMS.recent.filter(function (x) { return typeof x === 'string' && !!mmById(x); })
        .filter(function (x, i, a) { return a.indexOf(x) === i; }).slice(0, 18);
    }
    MMS = clean;
    return MMS;
  }
  function mmSaveStore() {
    try { localStorage.setItem(MMKEY, JSON.stringify(mmLoad())); }
    catch (e) {
      if (!MM._saveWarned) {
        MM._saveWarned = true;
        toast('이 브라우저에서는 기록을 저장하지 못해요 — 짝맞추기 기록이 남지 않아요');
      }
    }
  }
  function mmById(id) { for (var i = 0; i < MM_PAIRS.length; i++) if (MM_PAIRS[i].id === id) return MM_PAIRS[i]; return null; }
  function mmStat(id) { var m = mmLoad(); return m.p[id] || null; }
  function mmDayAdd(n) { var d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return dstr(d); }
  function mmIsWeak(id) { var s = mmStat(id); return !!(s && s.w > 0 && (s.k || 0) < 2); }
  function mmIsDue(id) { var s = mmStat(id); return !!(s && s.d && s.d <= todayStr()); }
  function mmScope(fam) { return MM_PAIRS.filter(function (p) { return !fam || p.g === fam; }); }
  function mmWeakCount(fam) { return mmScope(fam).filter(function (p) { return mmIsWeak(p.id); }).length; }
  function mmDueCount(fam) { return mmScope(fam).filter(function (p) { return mmIsDue(p.id); }).length; }
  function mmSeenCount() { var m = mmLoad(), n = 0; MM_PAIRS.forEach(function (p) { if (m.p[p.id] && m.p[p.id].s) n++; }); return n; }
  function mmStableCount() { var m = mmLoad(), n = 0; MM_PAIRS.forEach(function (p) { if (m.p[p.id] && (m.p[p.id].k || 0) >= 2) n++; }); return n; }
  function mmCheckedList() {
    var ck = (S.checked && S.checked['cri']) || {}, out = {};
    Object.keys(ck).forEach(function (n) { if (ck[n]) out[n] = 1; });
    return out;
  }
  function mmCheckedCount(fam) {
    var ck = mmCheckedList();
    return mmScope(fam).filter(function (p) { return !!ck[p.l]; }).length;
  }
  /* 체크한 강의 짝이 5개 미만이 된 갈래에서는 토글을 조용히 무시하지 않고 끄고 알린다 */
  function mmDropCheckedIfInvalid(notify) {
    if (MM.onlyChecked && mmCheckedCount(MM.fam) < 5) {
      MM.onlyChecked = false;
      if (notify) toast('이 갈래는 체크한 강의 짝이 5개 미만이라 ‘체크한 강의에서만’을 껐어요');
      return true;
    }
    return false;
  }
  function mmFamName() {
    if (!MM.fam) return '전체';
    for (var i = 0; i < MM_GROUPS.length; i++) if (MM_GROUPS[i].k === MM.fam) return MM_GROUPS[i].t;
    return MM.fam;
  }
  function mmShuffle(a) {
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function mmNoPairConflict(id, usedId) {
    for (var i = 0; i < MM_NO_PAIR.length; i++) {
      var pr = MM_NO_PAIR[i];
      if (pr[0] === id && usedId[pr[1]]) return true;
      if (pr[1] === id && usedId[pr[0]]) return true;
    }
    return false;
  }
  /* 직전 판 쿨다운 — 1) 새 판 시작 때 남긴 MM.prevIds 2) 진행 중인 직전 판 MM.round
     3) 페이지를 새로 열었으면 recent(최신순) 맨 앞 5개 = 직전 판 5짝 */
  function mmCooldownIds() {
    if (MM.prevIds && MM.prevIds.length) return MM.prevIds.slice(0, 5);
    if (MM.round && MM.round.length) return MM.round.slice(0, 5);
    return (mmLoad().recent || []).slice(0, 5);
  }
  /* 쿨다운이 지난 약한 짝끼리의 순서 — ① 오래 안 본 것(a 오름차순, 같으면 덜 본 s 오름차순)
     ② 틀린 횟수(w)가 많은 순 */
  function mmWeakCmp(a, b) {
    var sa = mmStat(a.id) || {}, sb = mmStat(b.id) || {};
    var la = sa.a || '', lb = sb.a || '';
    if (la !== lb) return la < lb ? -1 : 1;
    if ((sa.s || 0) !== (sb.s || 0)) return (sa.s || 0) - (sb.s || 0);
    return (sb.w || 0) - (sa.w || 0);
  }
  /* 0 약한 짝 · 1 밀린 복습 · 2 새 짝 · 3 외운 짝. recent(+10)는 같은 등급 안에서만 뒤로 보낸다.
     소거법으로 본 짝(s만 있고 r·w·k·d 없음)은 아직 풀어 보지 않은 짝이므로 '새 짝'으로 둔다 */
  function mmScoreOf(p, today, rec) {
    var s = mmStat(p.id), tier;
    if (!s || !s.s || (!s.r && !s.w && !s.k && !s.d)) tier = 2;
    else if (mmIsWeak(p.id)) tier = 0;
    else if (s.d && s.d <= today) tier = 1;
    else tier = 3;
    return tier * 100 + (rec.indexOf(p.id) >= 0 ? 10 : 0);
  }
  /* 한 판 고르기 — 약한 짝(0) → 밀린 복습(1) → 새 짝(2) → 외운 짝(3).
     같은 이론·같은 특징·MM_NO_PAIR(동명이인) 동시 출제를 막고 절대 중복 없이 고른다.
     weakKind: '' 일반 5짝 · 'weak' 약한 짝 먼저 · 'due' 오늘 복습 먼저.
     먼저 뽑을 짝이 5개 미만이면 같은 갈래의 다른 짝으로 5짝을 채운다(1짝 판이 소거법 정답이 되는 것 방지).
     일반 5짝(weakKind '')은 ② 혼합·간격형(2026-12-23 뮤즈 합의):
       · 직전 판 짝은 약한 짝이더라도 1판 쿨다운(제외) — 5짝을 못 채울 때만 예외로 뒤에 채운다
       · 약한 짝(tier 0)은 한 판 최대 MM_WEAK_CAP(2)짝, 오래 안 본 순 → 틀린 횟수 많은 순
       · 나머지는 밀린 복습(1) → 새 짝(2) → 외운 짝(3)
     집중 모드('weak'·'due')는 사용자가 의도해서 들어가는 판이라 기존 동작 그대로 둔다. */
  function mmPickRound(weakKind) {
    var pool = mmScope(MM.fam);
    if (MM.onlyChecked) {
      var ck = mmCheckedList();
      var cf = pool.filter(function (p) { return !!ck[p.l]; });
      if (cf.length >= 5) pool = cf;
      else { MM.onlyChecked = false; toast('체크한 강의 짝이 5개 미만이라 ‘체크한 강의에서만’을 껐어요'); }
    }
    var today = todayStr(), rec = mmLoad().recent || [];
    function ordered(list) {
      var c = list.slice();
      mmShuffle(c);
      c.sort(function (a, b) { return mmScoreOf(a, today, rec) - mmScoreOf(b, today, rec); });
      return c;
    }
    function weakOrdered(list) {
      var c = list.slice();
      mmShuffle(c);
      c.sort(mmWeakCmp);
      return c;
    }
    var out = [], usedT = {}, usedF = {}, usedId = {};
    function take(list) {
      for (var i = 0; i < list.length && out.length < 5; i++) {
        var p = list[i];
        if (usedT[p.t] || usedF[p.f] || usedId[p.id] || mmNoPairConflict(p.id, usedId)) continue;
        usedT[p.t] = 1; usedF[p.f] = 1; usedId[p.id] = 1; out.push(p);
      }
    }
    var kept = 0;
    if (weakKind) {
      var first = pool.filter(function (p) { return weakKind === 'due' ? mmIsDue(p.id) : mmIsWeak(p.id); });
      take(ordered(first));
      kept = out.length;
      if (out.length < 5) {
        var rest = pool.filter(function (p) { return first.indexOf(p) < 0; });
        take(ordered(rest));
      }
    } else {
      var cd = mmCooldownIds(), inCd = {};
      cd.forEach(function (id) { inCd[id] = 1; });
      var avail = pool.filter(function (p) { return !inCd[p.id]; });
      var cool = pool.filter(function (p) { return !!inCd[p.id]; });
      var weakAvail = weakOrdered(avail.filter(function (p) { return mmIsWeak(p.id); }));
      var weakMore = weakAvail.slice(MM_WEAK_CAP);
      take(weakAvail.slice(0, MM_WEAK_CAP));
      take(ordered(avail.filter(function (p) { return !mmIsWeak(p.id); })));
      if (out.length < 5) take(weakMore);                                                   /* 비약한 짝이 부족 → 상한 넘어 쿨다운 지난 약한 짝 */
      if (out.length < 5) take(weakOrdered(cool.filter(function (p) { return mmIsWeak(p.id); })));  /* 그래도 부족 → 쿨다운 중인 약한 짝 */
      if (out.length < 5) take(ordered(cool.filter(function (p) { return !mmIsWeak(p.id); })));     /* 마지막으로 쿨다운 중인 나머지 짝 */
    }
    MM.fill = (weakKind && kept > 0 && kept < out.length) ? { kind: weakKind, kept: kept, total: out.length } : null;
    return out;
  }
  function mmBuildSides(ids) {
    var L = [], R = [], arr = mmShuffle(ids.slice());
    var n = arr.length;
    /* 모드 C: 이론·특징 비율은 매판 무작위로 3:2 / 2:3 교차 */
    var tCount = Math.floor(n / 2);
    if (n % 2 === 1) tCount = Math.random() < 0.5 ? Math.ceil(n / 2) : Math.floor(n / 2);
    var tags = [];
    for (var ti = 0; ti < n; ti++) tags.push(ti < tCount ? 'theory' : 'feature');
    if (n > 1) mmShuffle(tags);
    arr.forEach(function (id, idx) {
      var p = mmById(id);
      if (!p) return;
      if (MM.mode === 'A') {
        L.push({ pid: id, text: p.n, kind: 'scholar' });
        R.push({ pid: id, text: p.t, kind: 'theory' });
      } else if (MM.mode === 'B') {
        L.push({ pid: id, text: p.n, sub: p.t, kind: 'scholar' });
        R.push({ pid: id, text: p.f, kind: 'feature' });
      } else {
        if (tags[idx] === 'theory') L.push({ pid: id, tag: '이론', text: p.t, kind: 'theory' });
        else L.push({ pid: id, tag: '특징', text: p.f, kind: 'feature' });
        R.push({ pid: id, text: p.n, kind: 'scholar' });
      }
    });
    mmShuffle(L); mmShuffle(R);
    MM.left = L; MM.right = R;
  }
  function mmStart(opts) {
    opts = opts || {};
    var kind = opts.weakOnly === 'due' ? 'due' : (opts.weakOnly ? 'weak' : '');
    mmDropCheckedIfInvalid(true);
    var list = mmPickRound(kind);
    if (!list.length) { toast('고를 짝이 부족해요'); return; }
    var ids = list.map(function (p) { return p.id; });
    var m = mmLoad();
    m.recent = ids.concat(m.recent || []).filter(function (x, i, a) { return a.indexOf(x) === i; }).slice(0, 18);
    mmSaveStore();
    MM.round = ids; MM.prevIds = ids.slice(); MM.total = ids.length; MM.firstTry = 0; MM.elim = 0; MM.wrongTaps = 0;
    MM.matched = {}; MM.missed = {}; MM.missRec = {}; MM.sel = null; MM.strip = null; MM.shake = null;
    MM.pass = 1; MM.phase = 'play'; MM._t0 = Date.now();
    mmBuildSides(ids);
    mmRender();
    var b = $('#match .mm-body'); if (b) b.scrollTop = 0;
  }
  function mmStartRetry() {
    var ids = Object.keys(MM.missed);
    MM.pass = 2; MM.matched = {}; MM.sel = null; MM.strip = null; MM.shake = null; MM.fill = null;
    mmBuildSides(ids);
    mmRender();
    var b = $('#match .mm-body'); if (b) b.scrollTop = 0;
  }
  /* 틀린 순간 양쪽 짝 모두 약한 짝으로 저장한다 — 판을 도중에 닫아도 기록이 남는다 */
  function mmRecordMiss(pid) {
    var m = mmLoad();
    var s = m.p[pid] || (m.p[pid] = { s: 0, r: 0, w: 0, k: 0, d: '', a: '', lk: '' });
    s.s = (s.s || 0) + 1;
    s.w = (s.w || 0) + 1;
    s.k = 0;
    s.d = todayStr();
    s.a = todayStr();
    mmSaveStore();
  }
  /* clean: k는 하루 1회만 올린다(같은 날 반복으로 간격표가 당일에 소진되지 않게) */
  function mmRecordClean(pid) {
    var m = mmLoad();
    var s = m.p[pid] || (m.p[pid] = { s: 0, r: 0, w: 0, k: 0, d: '', a: '', lk: '' });
    var today = todayStr();
    s.s = (s.s || 0) + 1;
    s.r = (s.r || 0) + 1;
    if (s.lk !== today) {
      s.k = (s.k || 0) + 1;
      s.lk = today;
      s.d = mmDayAdd(MM_GAP[Math.min(s.k, MM_GAP.length) - 1]);
    }
    s.a = today;
    mmSaveStore();
  }
  /* 판 끝 즉시 재도전은 단기기억 확인이므로 k를 올리지 않는다 */
  function mmRecordRetry(pid) {
    var m = mmLoad();
    var s = m.p[pid] || (m.p[pid] = { s: 0, r: 0, w: 0, k: 0, d: '', a: '', lk: '' });
    s.r = (s.r || 0) + 1;
    s.a = todayStr();
    mmSaveStore();
  }
  /* 소거법 정답 — clean·k·d·첫 시도는 빼고 '본 짝'(s)만 올린다 */
  function mmRecordSeen(pid) {
    var m = mmLoad();
    var s = m.p[pid] || (m.p[pid] = { s: 0, r: 0, w: 0, k: 0, d: '', a: '', lk: '' });
    s.s = (s.s || 0) + 1;
    mmSaveStore();
  }
  function mmSelect(side, pid) {
    if (MM.phase !== 'play') return;
    if (MM.matched[pid]) {
      /* 이미 맞힌 카드를 눌러도 열려 있는 정답 짝 설명 띠는 닫는다 */
      if (MM.strip) { MM._stTok++; MM.strip = null; mmRender(); }
      return;
    }
    /* 다음 카드를 누르면 정답 짝 설명 띠는 바로 닫는다 */
    if (MM.strip) { MM._stTok++; MM.strip = null; }
    if (!MM.sel) { MM.sel = { side: side, pid: pid }; sfx('tap'); mmRender(); return; }
    if (MM.sel.side === side) {
      MM.sel = (MM.sel.pid === pid) ? null : { side: side, pid: pid };
      sfx('tap'); mmRender(); return;
    }
    var lpid, rpid;
    if (MM.sel.side === 'L') { lpid = MM.sel.pid; rpid = pid; } else { lpid = pid; rpid = MM.sel.pid; }
    if (lpid === rpid) mmHit(lpid); else mmMiss(lpid, rpid);
  }
  function mmHit(pid) {
    MM.sel = null; MM.strip = null; MM.shake = null;
    var remain = 0;
    for (var k = 0; k < MM.left.length; k++) if (!MM.matched[MM.left[k].pid]) remain++;
    var lastOne = remain === 1;   /* 이번에 맞힌 짝이 판의 마지막 1짝 = 소거법 정답 */
    MM.matched[pid] = true;
    sfx('ok');
    if (MM.pass === 1) {
      if (!MM.missRec[pid]) {
        if (lastOne) { MM.elim++; mmRecordSeen(pid); }  /* 소거법 정답은 clean·k 증가에서 제외, 본 짝 s만 +1 */
        else { MM.firstTry++; mmRecordClean(pid); }
      }
    } else {
      mmRecordRetry(pid);
    }
    var done = true;
    for (var i = 0; i < MM.left.length; i++) if (!MM.matched[MM.left[i].pid]) { done = false; break; }
    if (!done) { mmRender(); return; }
    if (MM.pass === 1 && Object.keys(MM.missed).length) { mmStartRetry(); return; }
    MM.phase = 'done';
    sfx('done');
    mmRender();
    mmSyncCta();
  }
  function mmMiss(lpid, rpid) {
    /* 오답 직전 상태의 해설 노출 이력으로 초면/재오답을 가른다 — mmRecordMiss가 s를 올리기 전에 캡처
       (s === 0 또는 !s = 초면 · s > 0 또는 재오답 = 이미 본 짝) */
    var preSt = mmStat(lpid);
    var firstExp = !(preSt && (preSt.s || 0) > 0);
    /* 오답에 관여한 양쪽(왼쪽 짝·잘못 고른 오른쪽 짝) 모두 기록하고 그 판에서 clean 제외 */
    MM.missed[lpid] = true; MM.missed[rpid] = true;
    if (!MM.missRec[lpid]) { MM.missRec[lpid] = 1; mmRecordMiss(lpid); }
    if (!MM.missRec[rpid]) { MM.missRec[rpid] = 1; mmRecordMiss(rpid); }
    MM.wrongTaps++;
    MM.sel = null;
    MM.shake = { L: lpid, R: rpid };
    MM.strip = { pid: lpid, rpid: rpid, firstExp: firstExp };
    sfx('no');
    mmRender();
    mmShowStrip();
    var tk = ++MM._shTok;
    setTimeout(function () {
      if (MM._shTok !== tk || !MM.shake) return;
      MM.shake = null;
      if (MM.phase !== 'play') return;
      /* 📝 내 메모를 열고 있으면 다시 그리지 않는다 — 입력칸·포커스·연 글을 그대로 둔다(빨간 테두리만 정리) */
      if (mmMemoBusy()) {
        var bads = document.querySelectorAll('#match .mm-card.bad');
        for (var bi = 0; bi < bads.length; bi++) bads[bi].classList.remove('bad');
      } else mmRender();
    }, 460);
    /* 자동으로 닫히지 않음 — 사용자가 × 버튼·다음 카드·맞힌 카드 탭으로만 닫힘 */
    MM._stTok++;
  }
  /* 📝 내 메모 상자가 열려 있거나 입력 중이면 짝맞추기의 자동 다시 그리기(mmRender)를 미룬다 */
  function mmMemoBusy() {
    var a = document.activeElement;
    if (a && a.closest && a.closest('#match .qmemo')) return true;
    return !!document.querySelector('#match .qmemo-b:not(.hidden)');
  }
  /* 정답 짝 띠가 화면 밖이면 스크롤해서 보여 준다 */
  function mmShowStrip() {
    var b = document.querySelector('#match .mm-body'), s = document.querySelector('#match .mm-strip');
    if (!b || !s) return;
    var br = b.getBoundingClientRect(), sr = s.getBoundingClientRect();
    if (sr.bottom > br.bottom - 6) b.scrollTop += Math.ceil(sr.bottom - br.bottom + 12);
    else if (sr.top < br.top) b.scrollTop -= Math.ceil(br.top - sr.top + 8);
  }
  function mmEntryHtml() {
    var weak = mmWeakCount('');
    return '<button class="mm-cta" id="mmOpen" type="button">' +
      '<span class="mm-cta-ico" aria-hidden="true">🧩</span>' +
      '<span class="mm-cta-t"><b>학자 짝맞추기 · 한 판 5짝</b>' +
      '<i>학자 ↔ 이론·특징, 30초 · 약한 짝 <em id="mmCtaWeak">' + weak + '</em>개</i></span>' +
      '<span class="mm-cta-go" aria-hidden="true">›</span></button>';
  }
  function mmSyncCta() {
    var e = document.getElementById('mmCtaWeak');
    if (e) e.textContent = mmWeakCount('');
  }
  function mmMetaLine() {
    if (MM.phase === 'home') return '범죄학 · 학자별 총정리 98명 카드에서 뽑은 98쌍';
    var m = MM.mode === 'A' ? '학자 ↔ 이론' : (MM.mode === 'B' ? '특징 변별' : '역방향 · 단서 → 학자');
    return m + ' · ' + (MM.fam ? mmFamName() : '전체');
  }
  function mmCardHtml(c, side, i) {
    var pid = c.pid;
    var isM = !!MM.matched[pid];
    var isS = !!(MM.sel && MM.sel.side === side && MM.sel.pid === pid);
    var isW = !!(MM.shake && ((side === 'L' && MM.shake.L === pid) || (side === 'R' && MM.shake.R === pid)));
    var cls = 'mm-card mm-' + c.kind + (isM ? ' ok' : '') + (isS ? ' sel' : '') + (isW ? ' bad' : '');
    var aria = (c.tag ? c.tag + ' ' : '') + c.text + (c.sub ? ' · ' + c.sub : '');
    if (isM) aria += ' · 맞음'; else if (isS) aria += ' · 선택됨';
    var inner = '';
    if (c.tag) inner += '<em class="mm-tag">' + esc(c.tag) + '</em>';
    inner += '<b class="mm-txt">' + esc(c.text) + '</b>';
    if (c.sub) inner += '<span class="mm-sub">' + esc(c.sub) + '</span>';
    if (isM) inner += '<i class="mm-bd ok">맞음 ✓</i>';
    else if (isS) inner += '<i class="mm-bd sel">선택됨</i>';
    return '<button type="button" class="' + cls + '" data-mm-card="' + side + '" data-pid="' + pid + '" data-i="' + i + '"' +
      (isM ? ' tabindex="-1"' : '') +
      ' aria-pressed="' + (isS ? 'true' : 'false') + '"' +
      ' aria-label="' + escA(aria) + '">' + inner + '</button>';
  }
  /* SCHOLARS.k 항목을 라벨 칩 + 설명 줄로 — 피드백 띠는 2개, 완료 정리는 3개까지 */
  function mmKHtml(sc, limit) {
    if (!sc || !sc.k || !sc.k.length) return '';
    var h = '<ul class="mm-klist">';
    sc.k.slice(0, limit).forEach(function (kv) {
      h += '<li><span class="mm-kc">' + esc(kv[0]) + '</span><span class="mm-kt">' + esc(kv[1]) + '</span></li>';
    });
    return h + '</ul>';
  }
  /* 두문자 — 카드 f는 뜻이 바로 통하는 핵심 특징만(1~2줄) 싣고,
     '두문자 = 풀이' 전체 문구는 해설 띠(.mm-strip)·완료 화면(mmDoneHtml)에만 보여 준다(2026-12-23).
     아래 map은 예전 f에 있던 확장형 두문자를 그대로 옮긴 것 — 임의로 줄이거나 바꾸지 않는다.
     m017의 순위 구호('생생 > 생 > 양 > 없')는 앞글자 두문자가 아니라서 MM_MN_AMGI로 [암기] 라벨을 단다.
     나머지 쌍은 SCHOLARS.t의 원형 두문자(예: 고·칼·우 — 칼리카크가 + 우생학)를 쓴다 */
  var MM_MNEMONIC_FULL = {
    m017: '생생 > 생 > 양 > 없 = 생부·양부 모두 > 생부만 > 양부만 > 둘 다 없음',
    m021: '외·신·정 = 외향성·신경증·정신병질',
    m032: '성·개·보·물 = 성취지향·개인주의·보편주의·물질만능',
    m039: '말·강·영·흥·운·자 = 말썽·강인함·영악함·흥분추구·운명주의·자율성',
    m044: '밀·방·삽 = 밀접접촉·방향(하류→상류)·삽입(새 유행 대체)',
    m046: '접·정·강·모 = 차별적 접촉·정의·차별적 강화·모방',
    m047: '책가피비상 = 책임·가해·피해자 부정·비난자 비난·충성심 호소',
    m079: '노·위·보·자·변 = 노력 증가·위험 증가·보상 감소·자극 감소·변명 제거',
    m080: '동·대·보 3요소 = 동기화된 범죄자·적절한 대상·보호자 부재 · VIVA',
    m084: '조·분·대·평 = 조사(scanning)·분석·대응·평가'
  };
  /* pair.f의 '=' 구간이 두문자가 아니라 정의 문장인 4쌍 — SCHOLARS.t(진짜 두문자)를 쓴다 (m031은 12/23 동의어 괄호 병기로 '='가 생겨 두문자 '실·소·발' 유지) */
  var MM_MNEMONIC_T = { m031: 1, m063: 1, m070: 1, m077: 1 };
  /* 두문자 라벨 분류 — SCHOLARS.t(= mmMnemonicOf 결과) 98명 전수 점검(2026-12-23). 표시 전용, SCHOLARS·data.js 원본 무변경
     · 기본: 앞·중간 글자를 따서 축약한 진짜 두문자 구호 → [두문자] 박스
     · MM_MN_HIDE: 순위·비교·정의 문장이 위 k 설명 줄과 겹침 → 박스 자체를 숨김(중복 제거)
     · MM_MN_AMGI: 앞글자 두문자는 아니지만 k에 없는 유용한 암기 포인트 → [암기] 라벨
       (m017 '생생 > 생 > 양 > 없'은 순위 구호라 두문자가 아니라 [암기]로 보여 준다) */
  var MM_MN_HIDE = { m056: 1, m064: 1, m066: 1 };
  var MM_MN_AMGI = { m017: 1, m057: 1, m068: 1 };
  function mmMnemonicLabel(pair) {
    if (MM_MN_HIDE[pair.id]) return '';
    if (MM_MN_AMGI[pair.id]) return '암기';
    return '두문자';
  }
  function mmMnemonicOf(pair, sc) {
    if (MM_MNEMONIC_FULL[pair.id]) return MM_MNEMONIC_FULL[pair.id];
    if (MM_MNEMONIC_T[pair.id] && sc && sc.t) return String(sc.t);
    var segs = String(pair.f || '').split(' · ');
    for (var i = 0; i < segs.length; i++) {
      if (segs[i].indexOf('=') >= 0) return segs.slice(i).join(' · ');
    }
    if (sc && sc.t) return String(sc.t);
    return '';
  }
  /* 피드백 띠의 함정 줄 — 390px에서 3줄을 넘지 않게 다듬은 학자 32명은 아래 MM_TRAP_SHORT를 쓰고, 나머지는 SCHOLARS.x를 그대로 쓴다(2026-12-23) */
  function mmTrapShort(pair, sc) {
    if (MM_TRAP_SHORT[pair.id]) return MM_TRAP_SHORT[pair.id];
    return sc && sc.x ? String(sc.x) : '';
  }
  function mmStripHtml() {
    var p = mmById(MM.strip.pid);
    if (!p) return '';
    var p2 = MM.strip.rpid ? mmById(MM.strip.rpid) : null;
    var sc = mmScholarOf(p);
    var mn = mmMnemonicOf(p, sc);
    var trap = mmTrapShort(p, sc);
    var firstExp = !!MM.strip.firstExp;
    var trapHtml = trap ? '<div class="mm-trap"><b class="mm-trc">⚠ 함정</b><span>' + esc(trap) + '</span></div>' : '';
    var kHtml = mmKHtml(sc, 2);
    var h = '<div class="mm-strip" role="status" aria-live="polite">';
    h += '<div class="mm-sh">' +
      '<span class="mm-strip-k">정답 짝</span>' +
      '<div class="mm-snames"><b class="mm-strip-n">' + esc(p.n) + '</b>' +
      '<span class="mm-strip-ar" aria-hidden="true">→</span>' +
      '<em class="mm-strip-t">' + esc(p.t) + '</em></div>' +
      '<button type="button" class="mm-strip-x" data-mm-strip-close="1" aria-label="정답 짝 설명 닫기">×</button>' +
      '</div>';
    /* 2026-12-23 — 초면(오답 직전 s=0)은 핵심 설명을 먼저, 이미 본 짝(재오답)은 ⚠ 함정을 먼저 보여 준다 */
    if (firstExp) { h += kHtml + trapHtml; }
    else { h += trapHtml + kHtml; }
    var mnLabel = mmMnemonicLabel(p);
    if (!sc) h += '<div class="mm-mn"><b class="mm-mnc">특징</b><span>' + esc(p.f) + '</span></div>';
    else if (mn && mnLabel) h += '<div class="mm-mn"><b class="mm-mnc">' + mnLabel + '</b><span>' + esc(mn) + '</span></div>';
    if (p.alt || (p2 && p2.id !== p.id && p2.alt)) {
      h += '<div class="mm-alts">' +
        (p.alt ? '<em class="mm-alt">다른 표기 · ' + esc(p.alt) + '</em>' : '') +
        (p2 && p2.id !== p.id && p2.alt ? '<em class="mm-alt">잘못 고른 짝 다른 표기 · ' + esc(p2.alt) + '</em>' : '') +
        '</div>';
    }
    /* 가벼운 선택형 인출 단서 — 강제하지 않고 닫기·다음 카드 탭을 막지 않는다 */
    h += '<p class="mm-cue">닫기 전에, 이 학자·이론의 핵심 차이를 1초만 떠올려 보세요</p>';
    /* 📝 내 메모 — 문제 화면과 같은 qmemo·같은 저장 키(S.memos['mm:' + p.id]); 해설 띠 하단(메타 위)에서 접었다 편다 */
    h += memoBlock('mm:' + p.id, { cls: ' mm-memo', closed: true, title: '내 메모', empty: '눌러서 쓰기', rows: 2,
      ph: '이 학자·이론에서 헷갈린 점·암기 팁을 적어 두면 다시 틀렸을 때 그대로 나와요 (자동 저장)' });
    h += '<div class="mm-meta">' + esc(MM_UNITS[p.u] || '') + ' · 기본 ' + p.l + '강 · 이 짝은 판 끝에 한 번 더 나와요</div>';
    return h + '</div>';
  }
  function mmFillNoteHtml() {
    if (!MM.fill || !MM.fill.kept) return '';
    var k = MM.fill.kind === 'due' ? '오늘 복습할 짝' : '약한 짝';
    /* 실제로 5짝을 채운 풀 범위를 그대로 적는다 — 전체 / 갈래 / 체크한 강의 */
    var scope = MM.onlyChecked
      ? (MM.fam ? '체크한 강의 같은 갈래의 다른 짝' : '체크한 강의의 다른 짝')
      : (MM.fam ? '같은 갈래의 다른 짝' : '전체의 다른 짝');
    return '<p class="mm-retrybar mm-fillnote">' + k + ' ' + MM.fill.kept + '짝 + ' + scope + ' ' +
      (MM.fill.total - MM.fill.kept) + '짝을 섞었어요 · 짧은 판이 소거법 정답이 되지 않도록 5짝으로 채워요</p>';
  }
  function mmHomeHtml() {
    var fam = MM.fam;
    var due = mmDueCount(fam), weak = mmWeakCount(fam), seen = mmSeenCount(), stable = mmStableCount();
    var ckCnt = mmCheckedCount(fam);
    var ckDis = ckCnt < 5;
    var h = '';
    h += '<div class="mm-lead">한 판 <b>5짝</b> · 약 30초. 학자별 총정리 <b>98명</b> 카드에서만 뽑은 짝이에요.</div>';
    h += '<div class="mm-statrow">' +
      '<span>오늘 복습할 짝<b>' + due + '</b></span>' +
      '<span>약한 짝<b>' + weak + '</b></span>' +
      '<span>본 짝<b>' + seen + '/' + MM_PAIRS.length + '</b></span>' +
      '<span>안정 짝<b>' + stable + '/' + MM_PAIRS.length + '</b></span></div>';

    /* 약한 짝 병목 유도 신호 — 15개 이상 쌓이면 집중 복습(약한 짝 먼저)으로 바로 이어 준다 */
    if (weak >= MM_WEAK_PILE) {
      h += '<div class="mm-weakpile" role="status">' +
        '<p>약한 짝이 <b>' + weak + '</b>개 쌓였어요 · 집중 복습으로 한 번 털어내요</p>' +
        '<button type="button" class="btn ghost" data-mm-act="weak">약한 짝 먼저</button>' +
        '</div>';
    }

    h += '<div class="mm-sec">방식 <em>' + (MM.mode === 'A' ? '학자 → 이론' : (MM.mode === 'B' ? '학자·이론 → 특징' : '이론·특징 → 학자')) + '</em></div>';
    h += '<div class="mm-modes" role="group" aria-label="짝맞추기 방식">';
    MM_MODES.forEach(function (m) {
      var on = MM.mode === m.k;
      h += '<button type="button" class="mm-mode' + (on ? ' on' : '') + '" data-mm-mode="' + m.k + '" aria-pressed="' + on + '">' +
        '<b>' + esc(m.t) + '</b><i>' + esc(m.s) + '</i></button>';
    });
    h += '</div>';

    h += '<div class="mm-sec">갈래 <em>같은 갈래 학자를 섞어 대조</em></div>';
    h += '<div class="mm-fams" role="group" aria-label="갈래 고르기">';
    h += '<button type="button" class="mm-fam' + (MM.fam === '' ? ' on' : '') + '" data-mm-fam="">전체<b>' + MM_PAIRS.length + '</b></button>';
    MM_GROUPS.forEach(function (g) {
      var n = MM_PAIRS.filter(function (p) { return p.g === g.k; }).length;
      h += '<button type="button" class="mm-fam' + (MM.fam === g.k ? ' on' : '') + '" data-mm-fam="' + esc(g.k) + '">' +
        esc(g.t) + '<b>' + n + '</b></button>';
    });
    h += '</div>';

    h += '<button type="button" class="mm-chk' + (MM.onlyChecked ? ' on' : '') + (ckDis ? ' dis' : '') + '" data-mm-chk="1" aria-pressed="' + (!!MM.onlyChecked) + '"' +
      (ckDis ? ' disabled' : '') + '>' +
      '<span class="mm-chk-box" aria-hidden="true">' + (MM.onlyChecked ? '✓' : '') + '</span>' +
      '<span>체크한 강의 진도에서만 고르기<em>' + (ckCnt ? ('기본강의 체크 ' + ckCnt + '짝') : '체크한 강의 없음') + '</em></span></button>';

    h += '<div class="mm-acts">';
    h += '<button type="button" class="btn primary mm-start" data-mm-act="start">▶ 5짝 시작 · ' + esc(MM.fam ? mmFamName() : '전체') + '</button>';
    if (weak > 0) h += '<button type="button" class="btn ghost" data-mm-act="weak">🩹 약한 짝만 다시 · ' + weak + '짝</button>';
    if (due > 0) h += '<button type="button" class="btn ghost" data-mm-act="due">📅 오늘 복습할 짝 · ' + due + '짝</button>';
    h += '</div>';

    h += '<p class="mm-note">틀린 짝은 <b>정답 짝 해설</b>(핵심 설명·두문자·함정)을 바로 보여 주고, 잘못 붙인 조합은 남기지 않아요. 판이 끝나면 그 짝을 <b>한 번 더</b> 묻고 <b>약한 짝</b>으로 저장해요. <b>본 짝</b>은 한 번이라도 본 짝, <b>안정 짝</b>은 연속 정답 2회 이상으로 외운 짝이에요.</p>';
    h += '<button type="button" class="mm-reset" data-mm-act="reset">짝맞추기 기록 지우기</button>';
    return h;
  }
  function mmBoardHtml() {
    var n = MM.left.length, done = 0;
    MM.left.forEach(function (c) { if (MM.matched[c.pid]) done++; });
    var pct = n ? Math.round(done / n * 100) : 0;
    var h = '';
    h += '<div class="mm-btop">' +
      '<button type="button" class="mm-home" data-mm-act="home">← 설정</button>' +
      (MM.pass === 2 ? '<span class="mm-progress-txt">재도전</span>' : '') +
      '</div>';
    h += '<div class="mm-bar" role="progressbar" aria-valuemin="0" aria-valuemax="' + n + '" aria-valuenow="' + done + '" aria-label="맞힌 짝"><i style="width:' + pct + '%"></i></div>';
    var instr = MM.mode === 'A' ? '왼쪽 학자와 맞는 이론을 오른쪽에서 눌러요.'
      : MM.mode === 'B' ? '왼쪽 학자·이론의 결정적 특징을 오른쪽에서 찾아요.'
      : '왼쪽 단서(이론 또는 특징)와 맞는 학자를 오른쪽에서 눌러요.';
    h += '<p class="mm-instr">' + instr + '</p>';
    if (MM.pass === 2) h += '<p class="mm-retrybar">틀렸던 ' + n + '짝을 다시 물어요 — 바로 보고 다시 맞혀 보세요.</p>';
    if (MM.pass === 1) h += mmFillNoteHtml();
    h += '<p class="mm-foot">틀린 짝은 정답 짝 해설을 바로 보여 줘요 · 판의 마지막 1짝은 소거법이라 첫 시도·clean 기록에서 빼요</p>';
    var lh = MM.mode === 'A' ? '학자' : (MM.mode === 'B' ? '학자 · 이론' : '단서');
    var rh = MM.mode === 'A' ? '이론' : (MM.mode === 'B' ? '결정적 특징' : '학자');
    h += '<div class="mm-colh"><span>' + lh + '</span><span>' + rh + '</span></div>';
    h += '<div class="mm-board">';
    h += '<div class="mm-col" data-col="L">';
    MM.left.forEach(function (c, i) { h += mmCardHtml(c, 'L', i); });
    h += '</div><div class="mm-col" data-col="R">';
    MM.right.forEach(function (c, i) { h += mmCardHtml(c, 'R', i); });
    h += '</div></div>';
    if (MM.strip) h += mmStripHtml();
    return h;
  }
  function mmDoneHtml() {
    var total = MM.total || 0, ft = MM.firstTry || 0, elim = MM.elim || 0;
    var scored = Math.max(0, total - elim);   /* 소거법으로 맞힌 마지막 1짝은 정답률 분모에서 뺀다 */
    var pct = scored ? Math.round(ft / scored * 100) : 0;
    var missIds = Object.keys(MM.missed);
    var h = '';
    h += '<div class="mm-done-ico" aria-hidden="true">🎉</div>';
    h += '<h2 class="mm-done-t">' + total + '짝 완료!</h2>';
    h += '<p class="mm-done-sub">첫 시도 <b>' + ft + ' / ' + scored + '</b> · 정답률 <b>' + pct + '%</b>' +
      (elim ? ' (소거 ' + elim + '짝 제외)' : '') +
      (missIds.length ? ' · 다시 맞힌 짝 ' + missIds.length + '개' : (elim ? '' : ' · 전부 한 번에 맞혔어요')) + '</p>';
    if (elim) h += '<p class="mm-elimnote">마지막 남은 1짝은 소거법이라 첫 시도·정답률 계산에서 뺐어요(본 짝 기록에는 포함).</p>';
    h += '<div class="mm-done-bar" role="img" aria-label="정답률 ' + pct + '%"><i style="width:' + pct + '%"></i></div>';
    /* 완료 화면에서도 약한 짝이 15개 이상 쌓이면 집중 복습으로 바로 이어 준다 */
    var weakNow = mmWeakCount(MM.fam);
    if (weakNow >= MM_WEAK_PILE) {
      h += '<div class="mm-weakpile" role="status">' +
        '<p>약한 짝이 <b>' + weakNow + '</b>개 쌓였어요 · 집중 복습으로 한 번 털어내요</p>' +
        '<button type="button" class="btn ghost" data-mm-act="weak">약한 짝 먼저</button>' +
        '</div>';
    }
    if (missIds.length) {
      h += '<div class="mm-sec">틀린 짝 정리 <em>학자 · 이론 · 시험 함정 · 핵심 설명</em></div>';
      missIds.forEach(function (id) {
        var p = mmById(id); if (!p) return;
        var sc = mmScholarOf(p);
        var mn = mmMnemonicOf(p, sc);
        var mnLabel = mmMnemonicLabel(p);
        var trap = mmTrapShort(p, sc);
        /* 피드백 띠와 같은 위계 — 제목 바로 아래 ⚠ 시험 함정, 그 아래 핵심 설명·두문자 */
        h += '<div class="mm-sumcard">' +
          '<div class="mm-sum-h"><b>' + esc(p.n) + '</b>' +
          '<span class="mm-sum-ar" aria-hidden="true">→</span>' +
          '<em class="mm-sum-t">' + esc(p.t) + '</em></div>' +
          (trap ? '<div class="mm-trap"><b class="mm-trc">⚠ 시험 함정</b><span>' + esc(trap) + '</span></div>' : '') +
          mmKHtml(sc, 3) +
          (sc ? '' : '<p class="mm-scf">' + esc(p.f) + '</p>') +
          (mn && mnLabel ? '<div class="mm-mn"><b class="mm-mnc">' + mnLabel + '</b><span>' + esc(mn) + '</span></div>' : '') +
          (p.alt ? '<p class="mm-scalt">다른 표기 · ' + esc(p.alt) + '</p>' : '') +
          '<i class="mm-smeta">' + esc(MM_UNITS[p.u] || '') + ' · 기본 ' + p.l + '강 · ' + esc(p.g) + '</i>' +
          /* 📝 내 메모 — 해설 띠와 같은 키('mm:' + p.id)로 이어서 적고 본다 */
          memoBlock('mm:' + p.id, { cls: ' mm-memo', title: '내 메모', empty: '눌러서 쓰기', rows: 2,
            ph: '이 학자·이론에서 헷갈린 점·암기 팁을 적어 두면 다시 틀렸을 때 그대로 나와요 (자동 저장)' }) +
          '</div>';
      });
    }
    h += '<div class="mm-acts">';
    if (missIds.length) h += '<button type="button" class="btn primary" data-mm-act="weak">🩹 약한 짝 바로 재도전</button>';
    h += '<button type="button" class="btn ' + (missIds.length ? 'ghost' : 'primary') + '" data-mm-act="next">다음 5짝 →</button>';
    h += '<button type="button" class="btn ghost" data-mm-act="home">갈래·방식 바꾸기</button>';
    h += '</div>';
    h += '<button type="button" class="mm-reset" data-mm-act="close">닫기</button>';
    return h;
  }
  function mmFocusKey(el) {
    if (!el || !el.getAttribute) return null;
    if (el.hasAttribute('data-mm-card')) return 'card:' + el.getAttribute('data-mm-card') + ':' + el.getAttribute('data-pid');
    if (el.hasAttribute('data-mm-act')) return 'act:' + el.getAttribute('data-mm-act');
    if (el.hasAttribute('data-mm-mode')) return 'mode:' + el.getAttribute('data-mm-mode');
    if (el.hasAttribute('data-mm-fam')) return 'fam:' + el.getAttribute('data-mm-fam');
    if (el.hasAttribute('data-mm-chk')) return 'chk';
    return null;
  }
  function mmFocusTo(t) {
    if (!t || t.disabled) return false;
    try { t.focus({ preventScroll: true }); } catch (e) { try { t.focus(); } catch (e2) { return false; } }
    return true;
  }
  /* 포커스 트랩 — 다이얼로그(#match)가 열려 있는 동안 Tab/Shift+Tab이 그 안의 보이는
     활성(disabled 아님·tabindex -1 아님) 요소들 사이에서만 돈다 */
  function mmFocusableList() {
    var el = document.getElementById('match');
    if (!el) return [];
    var nodes = el.querySelectorAll('button, [href], input, select, textarea, [tabindex]');
    var out = [];
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      if (n.disabled) continue;
      if (n.getAttribute('tabindex') === '-1') continue;
      if (n.getAttribute('aria-hidden') === 'true') continue;
      if (!n.getClientRects().length) continue;
      var cs = window.getComputedStyle(n);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      out.push(n);
    }
    return out;
  }
  function mmTrapKey(e) {
    if (!MM.open || e.key !== 'Tab') return;
    var f = mmFocusableList();
    if (!f.length) { e.preventDefault(); return; }
    var first = f[0], last = f[f.length - 1], a = document.activeElement;
    var idx = f.indexOf(a);
    if (e.shiftKey) {
      if (idx <= 0) { e.preventDefault(); mmFocusTo(last); }
    } else if (idx < 0 || idx === f.length - 1) {
      e.preventDefault(); mmFocusTo(first);
    }
  }
  /* mmRender가 innerHTML을 다시 그려도 키보드 포커스가 사라지지 않게 복원한다 */
  function mmRestoreFocus(el, key) {
    var parts = key.split(':'), target = null;
    if (parts[0] === 'card') {
      var col = parts[1], pid = parts[2];
      target = el.querySelector('.mm-card[data-mm-card="' + col + '"][data-pid="' + pid + '"]');
      if (target && target.classList.contains('ok')) {
        var cards = Array.prototype.slice.call(el.querySelectorAll('.mm-card[data-mm-card="' + col + '"]'));
        var idx = cards.indexOf(target), alt = null, i;
        for (i = idx + 1; i < cards.length; i++) if (!cards[i].classList.contains('ok')) { alt = cards[i]; break; }
        if (!alt) for (i = idx - 1; i >= 0; i--) if (!cards[i].classList.contains('ok')) { alt = cards[i]; break; }
        target = alt;
      }
    } else if (parts[0] === 'act') {
      target = el.querySelector('[data-mm-act="' + parts[1] + '"]');
      if (!target && MM.phase === 'play') target = el.querySelector('.mm-card:not(.ok)');
    } else if (parts[0] === 'mode') {
      target = el.querySelector('[data-mm-mode="' + parts[1] + '"]');
    } else if (parts[0] === 'fam') {
      target = el.querySelector('[data-mm-fam="' + parts[1] + '"]');
    } else if (parts[0] === 'chk') {
      target = el.querySelector('[data-mm-chk]');
    }
    if (target) { mmFocusTo(target); return; }
    if (parts[0] === 'card') { try { el.focus({ preventScroll: true }); } catch (e) {} }
  }
  function mmRender() {
    var el = document.getElementById('match');
    if (!el) return;
    var prevFocus = (document.activeElement && el.contains(document.activeElement)) ? mmFocusKey(document.activeElement) : null;
    var body, cnt;
    if (MM.phase === 'home') { body = mmHomeHtml(); cnt = '5짝'; }
    else if (MM.phase === 'play') {
      body = mmBoardHtml();
      var d = 0; MM.left.forEach(function (c) { if (MM.matched[c.pid]) d++; });
      cnt = (MM.pass === 2 ? '재도전 ' : '') + d + ' / ' + MM.left.length;
    } else { body = mmDoneHtml(); cnt = '완료'; }
    el.innerHTML =
      '<div class="mm-in">' +
      '<div class="mm-top">' +
      '<button type="button" class="mm-x" data-mm-act="close" aria-label="짝맞추기 닫기">✕</button>' +
      '<div class="mm-head"><b id="mmTitle">🧩 범죄학 학자 짝맞추기</b><i>' + esc(mmMetaLine()) + '</i></div>' +
      '<span class="mm-cnt">' + cnt + '</span>' +
      '</div>' +
      '<div class="mm-body">' + body + '</div>' +
      '</div>';
    el.classList.toggle('hidden', !MM.open);
    document.body.classList.toggle('mm-on', MM.open);
    bindMemo(el);   /* 📝 내 메모 — 다시 그릴 때마다 새 메모 상자를 연결(입력·지우기·되돌리기·자동 저장) */
    if (prevFocus) mmRestoreFocus(el, prevFocus);
  }
  /* 닫을 때 포커스를 돌려놓을 버튼 — mmOpen()을 실제로 호출한 opener (#mmOpen 등) */
  var mmOpenerEl = null;
  function mmOpen(opener) {
    var matchEl = document.getElementById('match');
    var active = document.activeElement;
    if (opener && opener.focus) mmOpenerEl = opener;
    else if (active && active !== document.body && active !== document.documentElement && !(matchEl && matchEl.contains(active))) mmOpenerEl = active;
    else mmOpenerEl = null;
    MM.open = true; MM.phase = 'home'; MM.sel = null; MM.strip = null; MM.shake = null;
    document.removeEventListener('keydown', mmTrapKey, true);
    document.addEventListener('keydown', mmTrapKey, true);
    mmRender();
    var el = document.getElementById('match');
    if (el) { try { el.focus(); } catch (e) {} }
    var b = $('#match .mm-body'); if (b) b.scrollTop = 0;
  }
  function mmClose() {
    MM.open = false; MM.phase = 'home'; MM.strip = null; MM.shake = null; MM.sel = null; MM.fill = null;
    document.removeEventListener('keydown', mmTrapKey, true);
    var el = document.getElementById('match');
    if (el) el.classList.add('hidden');
    document.body.classList.remove('mm-on');
    mmSyncCta();
    /* 열었던 버튼이 아직 있고 화면에 보이면 그리로 포커스 복귀 */
    var op = mmOpenerEl; mmOpenerEl = null;
    if (op && document.contains(op) && op.getClientRects().length && getComputedStyle(op).visibility !== 'hidden') {
      try { op.focus(); } catch (e) {}
    }
  }
  function mmHome() { MM.phase = 'home'; MM.sel = null; MM.strip = null; MM.shake = null; MM.fill = null; mmRender(); }
  function mmClick(e) {
    var t = e.target && e.target.closest ? e.target.closest('[data-mm-strip-close],[data-mm-card],[data-mm-act],[data-mm-mode],[data-mm-fam],[data-mm-chk]') : null;
    if (!t) return;
    if (t.hasAttribute('data-mm-strip-close')) {
      /* 정답 짝 띠의 × 버튼 — 설명만 닫고 보드는 그대로 */
      MM._stTok++; MM.strip = null;
      if (MM.phase === 'play') {
        var mEl = document.getElementById('match');
        mmRender();
        if (mEl) { try { mEl.focus({ preventScroll: true }); } catch (x) {} }
      }
      return;
    }
    var card = t.getAttribute('data-mm-card');
    if (card) { mmSelect(card, t.getAttribute('data-pid')); return; }
    if (t.hasAttribute('data-mm-mode')) { MM.mode = t.getAttribute('data-mm-mode'); sfx('tap'); mmRender(); return; }
    if (t.hasAttribute('data-mm-fam')) { MM.fam = t.getAttribute('data-mm-fam') || ''; mmDropCheckedIfInvalid(true); sfx('tap'); mmRender(); return; }
    if (t.hasAttribute('data-mm-chk')) { if (t.disabled) return; MM.onlyChecked = !MM.onlyChecked; sfx('tap'); mmRender(); return; }
    var act = t.getAttribute('data-mm-act');
    if (act === 'close') mmClose();
    else if (act === 'home') { sfx('tap'); mmHome(); }
    else if (act === 'start') { sfx('tap'); mmStart(); }
    else if (act === 'weak') { sfx('tap'); mmStart({ weakOnly: 'weak' }); }
    else if (act === 'due') { sfx('tap'); mmStart({ weakOnly: 'due' }); }
    else if (act === 'next') { sfx('tap'); mmStart(); }
    else if (act === 'reset') {
      if (!confirm('짝맞추기 기록(약한 짝·복습 일정)을 지울까요?')) return;
      MMS = { v: 1, p: {}, recent: [] }; mmSaveStore(); toast('짝맞추기 기록을 지웠어요'); mmRender(); mmSyncCta();
    }
  }
  (function mmInit() {
    var el = document.getElementById('match');
    if (el) el.addEventListener('click', mmClick);
    document.addEventListener('keydown', function (e) {
      if (!MM.open || e.key !== 'Escape') return;
      /* 📝 내 메모 입력 중 Esc는 메모 칸만 빠져나온다 — 입력 중 다이얼로그가 통째로 닫히지 않게 */
      var et = e.target;
      if (et && et.closest && et.closest('#match .qmemo-in')) { e.preventDefault(); try { et.blur(); } catch (x) {} return; }
      e.preventDefault(); mmClose();
    });
    window.addEventListener('storage', function (e) {
      if (e.key !== MMKEY) return;
      MMS = null;
      if (MM.open) mmRender();
      mmSyncCta();
    });
  })();

  /* 표에서 G-POINT를 누르면 그 포인트 켈리 기출을 한 문제씩(직전 문제와 안 겹치게) */
  function startGp(n) {
    var pool = gpQuestions(n);
    if (!pool.length) {
      toast('G-POINT ' + n + '에 연결된 기출이 아직 없어요 · 같은 단원 문항으로 대신할 수는 있지만, 새 문제를 지어내지는 않아요');
      return;
    }
    var checkedGp = !!ckMap('gtp33')[n];
    if (!checkedGp && !confirm('G-POINT ' + n + '은 아직 체크하지 않은 진도예요.\n이 포인트 기출 ' + pool.length + '문제를 지금 볼까요?')) return;
    /* 직전에 푼 문제는 맨 뒤로 보내고, 나머지 문제를 이어서 전부 출제 */
    var last = (S.gpLast || {})[n];
    var order = pool.slice();
    if (last) {
      var li = -1;
      order.forEach(function (q, i) { if (q.i === last) li = i; });
      if (li >= 0) order = order.slice(li + 1).concat(order.slice(0, li + 1));
    } else {
      var st = seedOf(todayStr() + 'gp' + n) % pool.length;
      order = order.slice(st).concat(order.slice(0, st));
    }
    S.gpLast = S.gpLast || {};
    S.gpLast[n] = order[order.length - 1].i;
    save();
    if ($('#sheet') && !$('#sheet').classList.contains('hidden')) closeSheet();
    var ids = order.map(function (q) { return q.i; });
    startSession('gp', { n: n, ids: ids, title: '지텔프 문법 · G-POINT 기출 ' + ids.length + '문제' });
  }

  /* ============================================================
     🔤 경찰 두문자 암기장 (2026-11-25 신설 · 수진 님 요청)
     · 선생님마다 두문자가 달라서 임의로 만들거나 다른 선생님 것을 섞지 않는다.
       출처가 확인된 것만 기본으로 깔고, 강의에서 다른 버전을 보면 수진 님이 바로 수정·추가·삭제.
     · 확인된 출처: 신광은 카페 필기 사진(IMG_3319·IMG_3320) · 카페 형법 Q&A 답변
     ============================================================ */
  var MN_SEED = [
    { id: 'mn-crim-1', s: 'crim', k: '중자특', t: '형의 필요적 감면',
      m: '중지미수 · 자수 · 특례',
      d: '중지미수는 형을 감경하거나 면제(§26). 자수는 예비·음모 단계 자수(내란·외환·폭발물 등 각칙), 특례는 위증·무고의 자백·자수(§153·§157). §52 자수·자복은 임의적 감면이라 여기 섞으면 함정.',
      src: '신광은 카페 필기 사진 (IMG_3319)', hit: ['필요적 감면', '중지미수', '자수'] },
    { id: 'mn-crim-2', s: 'crim', k: '지구', t: '보증인 지위 (부작위범·이분설)',
      m: '지위 → 구성요건 / 의무 → 위법성',
      d: '보증인 지위는 구성요건요소, 작위의무는 위법성요소로 나누는 이분설. 카페 필기에서는 그 표의 ‘이분설’ 옆에 지구로 적혀 있어요.',
      src: '신광은 카페 필기 사진 (IMG_3319)', hit: ['보증인', '부작위'] },
    { id: 'mn-crim-3', s: 'crim', k: '주객태상 · 인과 · 구체적위험 · 가감신분', t: '객관적 구성요건 요소',
      m: '주체 · 객체 · 태양 · 상황 + 인과관계 + 구체적 위험 + 가감적 신분',
      d: '객관적 구성요건요소를 한 판으로 훑는 두문자. 주객태상(주체·객체·태양·상황) 뒤에 인과관계, 구체적 위험, 가감적 신분을 붙여 외운다.',
      src: '신광은 카페 필기 사진 (IMG_3320)', hit: ['객관적 구성요건'] },
    { id: 'mn-crim-4', s: 'crim', k: '위무감 · 확자자', t: '위증·무고 자백·자수 특례',
      m: '위증 · 무고 · 허위감정통역 → 확정 전 자수·자백',
      d: '형법각론 §153(위증) · §154(허위감정통역) · §157(무고). 확정 전에 자수·자백하면 형을 필요적으로 감면하는 ‘특례’.',
      src: '신광은 카페 형법 Q&A 답변 (2024.04.02) 인용', hit: ['위증', '무고'] },
    /* ── 경찰학 · 장정훈 : 올인원 빈칸자료에 강사가 직접 적어 둔 두문자만 ── */
    { id: 'mn-pol-1', s: 'pol', k: '적 · 필 · 상', t: '비례원칙 3원칙',
      m: '적합성 · 필요성(최소침해) · 상당성',
      d: '세 가지가 모두 충족되어야 적법하다. 필요성은 ‘최소침해’, 상당성은 ‘참새 잡는데 대포 쏘지 말라’는 협의의 비례.',
      src: '장정훈 올인원 빈칸자료 07회 (26.10.08)', hit: ['적합성', '필요성', '상당성'] },
    { id: 'mn-pol-2', s: 'pol', k: '영 · 비 · 청 · 정 · 품 · 집', t: '｢국가공무원법｣ 신분상 의무 6',
      m: '영예 제한 · 비밀엄수 · 청렴 · 정치운동 금지 · 품위유지 · 집단행위 금지',
      d: '신분상 의무는 ‘영·비·청·정·품·집’ 여섯. 종교중립·친절공정은 여기가 아니라 직무상 의무다.',
      src: '장정훈 올인원 빈칸자료 11회 (26.10.13)', hit: ['신분상 의무', '정치운동', '품위유지', '청렴'] },
    { id: 'mn-pol-3', s: 'pol', k: '종 · 친 · 복 · 직 · 법', t: '｢국가공무원법｣ 직무상 의무 5',
      m: '종교중립 · 친절공정 · 복종 · 직무전념(성실) · 법령준수',
      d: '직무상 의무는 ‘종·친·복·직·법’ 다섯. 복종의무와 구체적 사건 수사의 이견 제기(｢경찰공무원법｣)도 함께 묶어 외운다.',
      src: '장정훈 올인원 빈칸자료 11회 (26.10.13)', hit: ['직무상 의무', '종교중립', '복종', '친절공정'] },
    { id: 'mn-pol-4', s: 'pol', k: '휴 · 직 · 정 · 감', t: '시보기간에 산입하지 않는 기간',
      m: '휴직 · 직위해제 · 정직 · 감봉',
      d: '경정 이하 신규채용은 1년 시보인데, 이 네 가지 기간은 시보기간에 넣지 않는다.',
      src: '장정훈 올인원 빈칸자료 10회 (26.10.12)', hit: ['시보', '승진소요'] },
    { id: 'mn-pol-5', s: 'pol', k: '밀 · 이 · 경 · 지', t: '군중정리 원칙',
      m: '밀도의 희박화 · 이동의 일정화 · 경쟁적 사태의 해소 · 지시의 철저',
      d: '군중을 한곳에 몰리지 않게 나누고(밀), 한 방향으로 움직이게 하고(이), 먼저 가려는 경쟁을 없애고(경), 지시를 철저히 전달해(지) 사고를 막는다는 네 원칙.',
      src: '장정훈 올인원 빈칸자료 27회 (26.08.10)', hit: ['군중정리', '다중범죄'] },
    { id: 'mn-pol-6', s: 'pol', k: '하 · 자 · 담 · 보', t: '경호경비 4대원칙',
      m: '하나의 통제된 지점을 통한 접근 · 자기희생 · 자기담당구역 책임 · 목표물 보존',
      d: '경호대상자에게는 통제된 한 곳으로만 접근하게 하고(하), 경호원은 자신을 희생해서라도 대상자를 지키며(자), 맡은 구역은 끝까지 책임지고(담), 대상자를 위해 가능성이 있는 사람·장소로부터 떼어 놓고 노출을 줄인다(보). 경호의 일반원칙(3중경호·두뇌경호·방어경호·은밀경호)과 구별.',
      src: '장정훈 올인원 빈칸자료 27회 (26.08.10)', hit: ['경호경비', '4대원칙'] },
    { id: 'mn-pol-7', s: 'pol', k: '부 · 비 · 확 · 조', t: '다중범죄의 특성',
      m: '부화뇌동적 파급성 · 비이성적 단순성 · 확신적 행동성 · 조직적 연계성',
      d: '남을 따라 순식간에 번지고(부), 이성보다 감정으로 단순하게 움직이며(비), 자기 행동이 옳다고 확신하고(확), 배후 조직과 이어져 있다(조)는 네 특성.',
      src: '장정훈 올인원 빈칸자료 27회 (26.08.10)', hit: ['다중범죄', '특성'] },
    { id: 'mn-pol-8', s: 'pol', k: '찬 · 불 · 특 · 무', t: '｢국가보안법｣ 구속기간 연장 불가 4죄',
      m: '찬양고무 · 불고지 · 특수직무유기 · 무고날조',
      d: '국가보안법 사건도 구속기간 연장이 되지만 이 네 죄는 연장할 수 없다. 찬양고무죄·불고지죄·특수직무유기죄·무고날조죄.',
      src: '장정훈 올인원 빈칸자료 30회 (26.08.17) · OX 복습자료 30회', hit: ['국가보안법', '구속기간', '불고지죄'] },
    { id: 'mn-pol-9', s: 'pol', k: '반 · 목 · 자', t: '불고지죄의 대상범죄',
      m: '반국가단체구성 · 목적수행 · 자진지원',
      d: '｢국가보안법｣ §10 불고지죄는 이 세 죄를 알면서도 고지하지 않은 경우에 성립한다(반국가단체구성등죄 §3, 목적수행죄 §4, 자진지원죄 §5①).',
      src: '장정훈 올인원 빈칸자료 30회 (26.08.17) · OX 복습자료 30회', hit: ['불고지죄', '국가보안법'] },
    /* ── 수진 님 요청: 범죄학·형사법·경찰학 두문자 75건 추가 ── */
    {"id": "mn-cri-101", "s": "cri", "k": "사비통낙인무", "t": "실질적 의미의 범죄 — 6가지 접근", "m": "사회법률적 · 비교문화적 · 통계적 · 낙인적 · 인권적 · 무정부적", "d": "범죄를 법 조문이 아니라 사회 안에서 이해하려는 6가지 시선. 여섯 글자만 외우면 순서대로 튀어나온다. 시험은 하나를 빼고 '없다'고 하거나, 학자를 다른 접근에 붙여 놓는다.", "hit": ["실질적 의미의 범죄", "6가지 접근", "여섯 가지 접근"], "src": "수진 님 직접 정리"},
    {"id": "mn-cri-102", "s": "cri", "k": "ㅅㅅ · 셀문 · 통윌", "t": "접근별 대표 학자 (3쌍)", "m": "사회법률적=서덜랜드(ㅅㅅ) · 비교문화적=셀린(셀문) · 통계적=윌킨스(통윌)", "d": "세 쌍만 확실히 잡으면 나머지(낙인적=베커, 인권적=슈벤딩거 부부)는 소거법으로 정리된다. 셀린은 '문화갈등'과 함께 '행위규범'도 셀린 것이라 두 문제에 같이 쓴다.", "hit": ["비교문화적 접근", "사회법률적 접근", "통계적 접근"], "src": "수진 님 직접 정리"},
    {"id": "mn-cri-103", "s": "cri", "k": "덕고긍 · 서부정", "t": "범죄 가계연구 — 유전 긍정/부정", "m": "덕데일(쥬크가)·고다드(칼리카크가) = 유전 긍정 / 서덜랜드(에드워드가) = 유전 부정", "d": "가계연구는 이름이 낯설어 헷갈리는데, '부정은 서덜랜드 하나'만 기억하면 나머지는 긍정이다. 고링도 통계로 유전 소질을 인정한 쪽이고, 그가 비판한 것은 롬브로조의 신체형질론이다.", "hit": ["쥬크가", "칼리카크가", "에드워드가"], "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리"},
    {"id": "mn-cri-104", "s": "cri", "k": "범갈도", "t": "클로워드·올린 — 3가지 하위문화", "m": "범죄적 · 갈등적 · 도피적", "d": "범죄적=비합법 수단 있음(조직적 재산범죄), 갈등적=합법·비합법 다 막혀 폭력 수용, 도피적=둘 다 막혀 폭력도 거부(이중 실패). 순서대로 '수단이 있다 → 폭력뿐 → 아무것도 없다'로 외운다.", "hit": ["클로워드", "도피적 하위문화", "갈등적 하위문화"], "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리"},
    {"id": "mn-cri-105", "s": "cri", "k": "성개보물", "t": "메스너·로젠펠드 제도적 아노미 — 아메리칸 드림 4가지", "m": "성(취주의) 수단·방법 안 가리고 성공해야 한다는 압박 / 개(인주의) 규범적 통제 무시, 개인 목표면 어떤 수단도 OK / 보(편주의) 누구나 성공 열망·기회가 열려 있다는 믿음 / 물(신주의) 성공의 척도 = 경제적 성공, 돈 = 신", "d": "제도적 아노미 = 머튼 아노미(성공 목표 − 합법적 수단 불일치) + 파슨스 AGIL(가족·경제·정치·교육 제도의 균형). 경제 제도의 과도한 지배가 아메리카 범죄 문제의 핵심. 탈상품화 지수가 높을수록(가족·사랑 > 돈) 살인범죄율은 낮다.", "hit": ["제도적 아노미", "탈상품화", "메스너", "로젠펠드", "아메리칸 드림", "성취주의", "물신주의"], "src": "박상민 범죄학 교재 사진 · 수진 님 두문자"},
    {"id": "mn-cri-106", "s": "cri", "k": "약반굴", "t": "티틀 통제균형이론 — 일탈 3형태", "m": "약탈 · 반항 · 굴종", "d": "통제결손이면 약탈·반항이, 극단적 억압이면 굴종이 나온다. '강제적·비일관적 통제'는 콜빈의 차별적 강제이론이라 티틀 문제에 섞이면 함정.", "hit": ["티틀", "통제균형"], "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리"},
    {"id": "mn-cri-107", "s": "cri", "k": "접정강모", "t": "에이커스 사회학습이론 4개념", "m": "차별적 접촉 · 정의 · 차별적 강화 · 모방", "d": "차별적 '동일시'는 글레이저 것이라 여기 넣으면 틀린다. 글레이저는 준거집단·미디어와의 동일시로 배운다고 본 사람.", "hit": ["에이커스"], "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리"},
    {"id": "mn-cri-108", "s": "cri", "k": "긴통학", "t": "엘리엇의 통합이론 3축", "m": "긴장 · 통제 · 사회학습", "d": "'성공에 대한 열망'이 긴장이론에서는 범죄를 늘리고 통제이론에서는 유대를 강화해 줄이는 이중 연결고리. 손베리는 통제+학습 2개만 묶은 것이라 구별한다.", "hit": ["엘리엇", "통합이론"], "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리"},
    {"id": "mn-cri-109", "s": "cri", "k": "스방보사", "t": "증오범죄 4유형", "m": "스릴추구형 · 방어형 · 보복형 · 사명(임무)형", "d": "증오범죄는 개인적 원한이 아니라 피해자가 속한 집단에 대한 편견이 동기. '개인적 복수심'이라고 하면 틀린 지문.", "hit": ["증오범죄"], "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리"},
    {"id": "mn-cri-110", "s": "cri", "k": "도수 · 표감", "t": "도구적 범죄 / 표출적 범죄", "m": "도구적=목적을 위한 수단(절도·사기·횡령) · 표출적=감정 분출(격정범)", "d": "이름에 답이 있다. 도구는 '무엇을 하기 위한 도구', 표출은 '감정을 표출'.", "hit": ["표출적 범죄", "도구적 범죄"], "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리"},
    {"id": "mn-cri-111", "s": "cri", "k": "젊남미저저", "t": "생활양식노출이론 — 피해 위험 높은 사람", "m": "젊은 · 남성 · 미혼 · 저소득 · 저학력", "d": "기혼자는 가정 중심 생활로 위험이 낮다. '기혼자가 위험하다'가 나오면 바로 오답. 이 이론은 역할기대·구조적 제약 같은 거시 요소도 함께 본다.", "hit": ["생활양식노출", "힌델랑"], "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리"},
    {"id": "mn-cri-112", "s": "cri", "k": "무유촉 · 생사자정", "t": "쉐이퍼 피해자 7유형", "m": "무관 · 유발 · 촉진 / 생물학적 취약 · 사회적 취약 · 자기희생 · 정치적", "d": "앞 세 개(무유촉)와 뒤 네 개(생사자정)로 나눠 외운다. 마지막은 '정치적' 피해자이고 '윤리적'이 아니다.", "hit": ["쉐이퍼"], "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리"},
    {"id": "mn-cri-113", "s": "cri", "k": "인 · 밀 · 협", "t": "소년보호의 3원칙", "m": "인격주의 · 밀행주의(비공개) · 협력주의", "d": "심리 비공개는 밀행주의, 관계 기관 협력은 협력주의, 소년의 인격·환경 이해는 인격주의. 분류심사는 과학주의, 사회내처우는 보호·예방주의로 따로 묶는다.", "hit": ["소년보호", "밀행주의"], "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리"},
    {"id": "mn-cri-114", "s": "cri", "k": "객타단경", "t": "범죄예측의 4요소", "m": "객관성 · 타당성 · 단순성 · 경제성", "d": "객관성=누가 해도 같은 결과, 타당성=목적에 맞게, 단순성=이해하기 쉽게, 경제성=비용·시간이 과하지 않게. 설명을 서로 바꿔 놓는 문제가 많다.", "hit": ["범죄예측의 네 가지", "범죄예측"], "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리"},
    {"id": "mn-cri-115", "s": "cri", "k": "절모 · 상못", "t": "암수범죄 — 절대적 / 상대적", "m": "절대적=기관이 모름(미인지) · 상대적=알았는데 못 잡음(미검거·미확정)", "d": "절대는 '아예 모른다', 상대는 '알고도 못 잡는다'. 신고 안 된 범죄를 상대적이라고 하면 바로 오답.", "hit": ["암수범죄"], "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리"},
    {"id": "mn-cri-116", "s": "cri", "k": "신·확·비", "t": "베카리아 형벌 3요소 — 신속·확실·비례", "m": "신속성 · 확실성 · 비례성", "d": "베카리아의 형벌 3요소는 신속·확실·비례. 예방의 핵심은 형벌의 가혹성이 아니라 확실성이다. '확실성·엄중성·신속성'으로 적혀 있으면 벤담(확·엄·신)이라 학자와 함께 바꿔 내는 함정.", "hit": ["베카리아", "비례성", "형벌 3요소"], "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리"},
    {"id": "mn-cri-139", "s": "cri", "k": "확·엄·신", "t": "벤담·억제이론 형벌 3요소 — 확실·엄중·신속", "m": "확실성 · 엄중성(엄격성) · 신속성", "d": "고전주의 억제이론의 형벌 3요소는 확실성·엄중성·신속성. 셋 중 가장 강한 억제력은 확실성. 베카리아의 신·확·비(신속·확실·비례)와 이름을 서로 바꿔 내는 선지가 단골이라, 엄중성이 보이면 벤담 쪽으로 잡는다.", "hit": ["벤담", "엄중성", "억제이론"], "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리"},
    {"id": "mn-cri-117", "s": "cri", "k": "이이아운", "t": "뒤르켐의 자살 4유형", "m": "이기적 · 이타적 · 아노미적 · 운명적", "d": "이기적=사회에서 격리·지지 상실, 아노미적=규범 붕괴로 욕망 폭주, 이타적=과도한 통합(집단을 위해), 운명적=지나친 규제. 이기적과 아노미적을 바꿔 놓는 게 단골 함정.", "hit": ["자살 4유형", "자살론", "아노미적 자살", "이기적 자살", "이타적 자살", "운명적 자살"], "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리"},
    {"id": "mn-cri-118", "s": "cri", "k": "벌이 · 착법 · 계보", "t": "콜버그 도덕발달 3수준 6단계", "m": "전관습(벌회피·이익) · 관습(착한아이·법과질서) · 후관습(사회계약·보편원칙)", "d": "일반인은 3·4단계(착법)에 머물고 범죄자는 1·2단계에 머무는 경향. 보편적 윤리원칙은 5·6단계라 4단계 설명으로 나오면 오답.", "hit": ["콜버그", "도덕발달"], "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리"},
    {"id": "mn-cri-119", "s": "cri", "k": "빈기우강", "t": "차별접촉의 4요소", "m": "빈도 · 기간 · 우선성 · 강도", "d": "차별접촉이 얼마나 영향을 주는지는 이 넷으로 결정된다. 학습의 주요 부분은 친밀한 사적 집단이고 미디어는 비중이 작다.", "hit": ["차별접촉", "차별접촉이론"], "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리"},
    {"id": "mn-cri-120", "s": "cri", "k": "동혁의도반", "t": "머튼 긴장이론 — 적응방식 5유형", "m": "동조 · 혁신 · 의례 · 도피 · 반항", "d": "동조(+/+), 혁신(+/-), 의례(-/+), 도피(-/-), 반항(±/±). 혁신형은 수단만 거부, 반항형은 목표와 수단을 모두 새로 바꾸려는 것.", "hit": ["머튼", "적응방식"], "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리"},
    {"id": "mn-cri-121", "s": "cri", "k": "직간내", "t": "나이(Nye)의 사회통제 3유형", "m": "직접통제(감독·처벌) · 간접통제(애정·실망) · 내부통제(양심·죄의식)", "d": "부모가 옆에서 감시하면 직접, '부모를 실망시키기 싫어서' 참으면 간접, '내 양심이 아파서' 참으면 내부. 양심을 간접통제라고 하면 오답.", "hit": ["나이(Nye)", "간접통제", "내부적"], "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리"},
    {"id": "mn-cri-122", "s": "cri", "k": "애·전·참·신", "t": "허쉬 사회유대 4요소", "m": "애착 · 전념 · 참여 · 신념", "d": "애착=부모·친구와 정서적 유대, 전념=장래 성취를 위한 투자, 참여=통상적 활동에 시간을 쏟음, 신념=규범을 옳다고 믿음. 관여와 참여를 같이 넣으면 전념이 빠진 것이라 오답.", "hit": ["사회유대", "사회 유대"], "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리"},
    {"id": "mn-cri-140", "s": "cri", "k": "자·통·기회", "t": "갓프레드슨·허쉬 자기통제이론 — 낮은 자기통제 + 기회", "m": "낮은 자기통제 + 범죄 기회", "d": "자기통제는 어릴 때 부모의 감독·훈육으로 형성되어 평생 안정적. 기회가 없으면 범죄도 없다 — '기회'를 빼고 자기통제만으로 설명하면 오답. 허쉬의 사회유대이론(애·전·참·신)과 다른 이론이라 이름만 보고 섞으면 안 된다.", "hit": ["갓프레드슨", "자기통제이론", "자아통제"], "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리"},
    {"id": "mn-cri-123", "s": "cri", "k": "적·저·지", "t": "퀴니 경제계급론 — 범죄 3분류", "m": "적응범죄(약탈적: 생존 위한 강도·절도) · 저항범죄(시위·파업) · 지배범죄(기업·정부·통제)", "d": "자본주의 계급 모순이 범죄를 만든다. 생존을 위한 살인·강도는 적응범죄 '중' 약탈적 범죄이고, 저항범죄(시위·파업)와 지배범죄(기업·정부·통제범죄)는 따로 묶는다. 약탈을 저항으로 바꾸면 오답.", "hit": ["퀴니", "적응범죄", "저항범죄", "지배범죄"], "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리"},
    {"id": "mn-cri-124", "s": "cri", "k": "생 · 청", "t": "모핏 이원적 경로이론", "m": "생애지속형(신경심리 결함·아동기 시작) · 청소년기 한정형(비행친구·사춘기 시작)", "d": "생애지속형은 아동기부터, 청소년기 한정형은 사춘기부터. 한정형이 '생애지속형이 될 가능성이 크다'고 하면 반대 설명이라 오답.", "hit": ["모핏", "생애지속"], "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리"},
    {"id": "mn-cri-125", "s": "cri", "k": "거친무원포", "t": "멀렌의 스토킹 가해자 5유형", "m": "거부형 · 친밀형 · 무능형 · 원한형 · 포식(약탈)형", "d": "거부=이별 후 화해+복수, 친밀=사랑받고 싶어서, 무능=사회기술 부족, 원한=피해 보복, 포식=성폭력 준비 관찰. '이별 후 복수'가 나오면 거부형.", "hit": ["멀렌", "스토킹"], "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리"},
    {"id": "mn-cri-126", "s": "cri", "k": "노위보자변", "t": "상황적 범죄예방 5목표 (클락·코니쉬)", "m": "노력의 증가 · 위험의 증가 · 보상의 감소 · 자극의 감소 · 변명의 제거", "d": "규칙 명확화·지침 게시·양심 호소·준법 보조·약물 통제는 '변명의 제거'로 묶인다. 다섯 목표 중 어디에 들어가는지가 문제.", "hit": ["상황적 범죄예방", "클락"], "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리"},
    {"id": "mn-cri-127", "s": "cri", "k": "피무사", "t": "범죄두려움 설명 3모형", "m": "피해모형 · 무질서모형(깨진유리창) · 사회통제모형", "d": "피해=직·간접 피해 경험, 무질서=무질서한 환경·행위, 사회통제=주민 간 신뢰·유대 약화. 무질서와 사회통제를 바꿔 놓는 게 함정.", "hit": ["범죄두려움"], "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리"},
    {"id": "mn-cri-128", "s": "cri", "k": "발사상법", "t": "톤리·파링턴의 범죄예방 4모형", "m": "발달적 · 사회적(지역사회) · 상황적 · 법집행", "d": "발달적=조기개입(위험·보호요인), 사회적=지역사회 조건 개선, 상황적=기회 차단, 법집행=형사사법기관의 억제. '아동기·청소년기 개입'이 나오면 발달적.", "hit": ["톤리", "발달적 예방"], "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리"},
    {"id": "mn-cri-129", "s": "cri", "k": "조분대평", "t": "SARA 모델 4단계", "m": "조사(scanning) · 분석(analysis) · 대응(response) · 평가(assessment)", "d": "문제를 찾고(조사) → 원인·범위·효과를 따지고(분석) → 해결하고(대응) → 효과를 본다(평가). 원인·범위 파악을 '조사'라고 하면 오답.", "hit": ["SARA", "문제지향"], "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리"},
    {"id": "mn-cri-130", "s": "cri", "k": "비바(VIVA) · 크레이브드(CRAVED)", "t": "적절한 대상 모델 — 학자 구별", "m": "VIVA(가치·이동성·가시성·접근성)=코헨·펠슨 일상활동 / CRAVED=클락의 훔치기 쉬운 물건", "d": "둘 다 '범행 대상의 특징'이라 섞기 쉽다. CRAVED가 일상활동이론이라고 하면 오답. 에크는 여기에 통제인(handler)을 더해 범죄 삼각형을 만들었다.", "hit": ["VIVA", "CRAVED"], "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리"},
    {"id": "mn-cri-131", "s": "cri", "k": "공시전목기", "t": "레페토의 범죄전이 5유형", "m": "공간 · 시간 · 전술 · 목표물 · 기능", "d": "장소를 옮기면 공간, 시간대를 바꾸면 시간, 수법을 바꾸면 전술, 대상을 바꾸면 목표물, 범죄 종류 자체를 바꾸면 기능.", "hit": ["레페토", "범죄전이"], "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리"},
    {"id": "mn-cri-132", "s": "cri", "k": "합갈상", "t": "범죄를 보는 세 관점", "m": "합의론 · 갈등론 · 상호작용론", "d": "합의=법은 사회적 동의의 산물, 갈등=법은 지배집단의 이익 보호 도구, 상호작용=낙인으로 범죄가 만들어진다. 비판론(급진적 갈등론)은 자본주의 계급 모순을 본다.", "hit": ["합의론", "갈등론적 관점"], "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리"},
    {"id": "mn-cri-133", "s": "cri", "k": "입 · 위 · 반", "t": "서덜랜드의 범죄학 연구범주", "m": "입법과정 · 법의 위반과정 · 법 위반에 대한 반응(대응)과정", "d": "'범죄학은 사회현상으로서의 범죄에 대한 지식체계'라고 정의한 사람이 서덜랜드. 이 세 과정이 연구범주라는 문장이 나오면 서덜랜드로 찍는다.", "hit": ["범죄학이란 범죄를 사회적인 현상", "입법과정"], "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리"},
    {"id": "mn-cri-134", "s": "cri", "k": "패추코", "t": "종단적 연구 3종", "m": "패널 · 추세 · 코호트", "d": "패널=같은 사람 반복, 추세=전체 집단의 변화, 코호트=같은 경험 집단. 실태연구처럼 한 시점만 보는 것은 횡단연구라 종단이 아니다.", "hit": ["패널 연구", "코호트 연구"], "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리"},
    {"id": "mn-cri-135", "s": "cri", "k": "래85 · 성90 · 폴기사", "t": "암수범죄 학자별 주장", "m": "래디노비츠=전체 범죄의 85%(성범죄 90%) · 폴락=기사도정신(여성 범죄 은폐) · 존스=경찰 인지의 4배 · 셀린=경찰단계 암수가 가장 적음", "d": "폴락의 '기사도정신'은 남자가 여자 대신 죄를 짓는 것이 아니라, 경찰·검찰·법원이 여성을 체포·기소·유죄판결 하기를 꺼리는 태도다. 이걸 반대로 쓰면 오답.", "hit": ["폴락", "래디노비츠"], "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리"},
    {"id": "mn-cri-136", "s": "cri", "k": "그애로", "t": "연령-범죄율 연구자 3인", "m": "그린버그 · 애그뉴 · 로우와 티틀", "d": "그린버그=연령-범죄곡선(10대 후반 정점, 유형별 차이), 애그뉴=긴장이 청소년 비행을 낳음, 로우·티틀=범죄 성향이 나이 들며 감소. '연령과 범죄율을 연구한 학자'를 모두 고르라면 셋 다.", "hit": ["연령과 범죄", "연령-범죄"], "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리"},
    {"id": "mn-cri-137", "s": "cri", "k": "소반비", "t": "여성범죄의 특징", "m": "소규모 · 반복적 · 비신체적 수단(독살·학대)", "d": "대규모라고 하면 오답. 문명국·도시일수록 여성범죄율이 높고, 사회진출이 늘면 재산범죄도 는다(사이먼).", "hit": ["여성범죄의 특징", "독살"], "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리"},
    {"id": "mn-cri-138", "s": "cri", "k": "모성 · 손통 · 지대 · 샘전", "t": "발달범죄학 4학자 — 보기 짝 맞추기", "m": "모핏=성숙 격차 / 손베리=사회통제+사회학습 통합 / 지오다노=대체 자아 / 샘슨·라웁=전환점(turning-point)", "d": "보기 설명에 이름 대신 이 열쇠말이 나온다. '성숙 격차'는 모핏, '통제와 학습을 통합'은 손베리, '대체 자아'는 지오다노, '결혼·취업 같은 전환점'은 샘슨·라웁. 패터슨은 남는 선택지(조기·후기 개시).", "hit": ["성숙 격차", "대체 자아", "전환점", "발달범죄학"], "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리"},
    {"id": "mnadd-cri-201", "s": "cri", "k": "코비", "t": "코헨(Cohen) 비행하위문화이론 — 머튼 기반·거시이론", "m": "코(헨) + 비(행하위문화) / 하류계층 사회화(학교) + 중류계층 잣대(담임) → 하류계층의 실패 → 거부감·좌절감 → 동료집단 형성 → 반응형성 → 집단적·부정적 비행에 자신의 의미 부여", "d": "중산층 가치·규범 중심의 중심문화와 빈곤 소년들의 생활 사이 긴장·갈등을 풀려는 비행적 대체 문화(반문화). 반동적으로 문화를 이루어 악의적·부정적으로 범죄. ★물질적 성공의 좌절이 아니라 중산층 지위 성취에서의 좌절 — 돈 때문에 하는 게 아님.", "hit": ["비행하위문화", "지위좌절", "반동형성"], "src": "박상민 범죄학 교재 사진 · 수진 님 두문자"},
    {"id": "mnadd-cri-202", "s": "cri", "k": "비악부단집", "t": "코헨 비행하위문화의 성격 5가지", "m": "비(공리성) 물질적 이익보다 타인 피해·동료에게 얻는 명예와 지위 / 악(의성) 고통 주고 금기 파괴해 실추된 지위 회복 / 부(정성·어긋나기) 지배적 가치체계 무조건 거부, 가치 전도 / 단(기적 쾌락주의) 현재의 쾌락에 급급 / 집(단자율성) 갱 집단, 내부 결속력 + 외부 적대감", "d": "다섯 성격은 비악부단집. '공리성·장기적 계획·개인주의'처럼 반대로 바꿔 놓으면 오답.", "hit": ["비공리성", "악의성", "부정성", "단기적 쾌락주의", "집단자율성"], "src": "박상민 범죄학 교재 사진 · 수진 님 두문자"},
    {"id": "mnadd-cri-203", "s": "cri", "k": "애그뉴 = 머튼 확장", "t": "애그뉴 일반긴장이론 — 머튼과 달리 미시이론", "m": "머튼 긴장이론의 확장 / 개인의 긴장·스트레스 차이 → 범죄율 (모든 사회계층에 적용 가능)", "d": "머튼은 사회계층 차이로 범죄율을 보고 경제적 하위계층의 범죄율이 높다고 했다. 애그뉴는 긴장을 느끼는 개인적 차이를 보며, 긴장·스트레스가 많은 개인의 범죄율이 높다고 본다.", "hit": ["애그뉴", "일반긴장"], "src": "박상민 범죄학 교재 사진"},
    {"id": "mnadd-cri-204", "s": "cri", "k": "외신우성개", "t": "골드버그 성격의 5요인(초요인·super)", "m": "외(향성 E) 대인관계 상호작용 — 활동수준·자극에 대한 욕구 / 신(경증 N) 정서적 불안정 / 우(호성 A) 대인관계 지향성 — 타인 이해·공감 / 성(실성 C) 목표 지향·지속 — 동기부여·의지 / 개(방성 O) 새로운 지식·경험 추구 — 호기심·창의성", "d": "외신우성개 순서로 외운다. 외향적인 사람은 대뇌피질이 자극을 덜 받아들여 자극을 덜 느끼므로 채우려고 자극적인 것을 추구하고, 비범죄행위 학습이 덜 돼 범죄행위를 더 빈번하게 할 것으로 기대된다. 신경증이 높으면 불쾌한 자극에 강력히 반발하는 불안정한 자율신경계로 불안감이 커진다.", "hit": ["골드버그", "성격의 5요인", "초요인"], "src": "박상민 범죄학 교재 사진 · 수진 님 두문자"},
    {"id": "mn-crim-101", "s": "crim", "k": "속속보세", "t": "형법의 적용범위 4원칙", "m": "속지주의 · 속인주의 · 보호주의 · 세계주의", "d": "속지=우리 영역 안에서, 속인=우리 국민이 밖에서, 보호=우리 국가·국민을 겨눈 범죄, 세계=약취·유인 등 국제적 범죄. 몰수·추징은 형벌에 준하는 처분이라 소급효금지가 적용된다.", "hit": ["적용범위", "세계주의", "속인주의"], "src": "직접 만든 두문자 · 신광은 형사법 내용 정리"},
    {"id": "mn-crim-102", "s": "crim", "k": "의인가", "t": "고의의 본질 3학설", "m": "의지설 · 인식설 · 가능성설", "d": "가능성설은 가능성 인식만으로 고의를 인정해 '인식 있는 과실도 고의가 된다'는 비판을 받는다. 목적적 행위론은 고의를 주관적 구성요건요소로, 고전적 체계론은 책임요소로 본다.", "hit": ["고의의 본질", "가능성설"], "src": "직접 만든 두문자 · 신광은 형사법 내용 정리"},
    {"id": "mn-crim-103", "s": "crim", "k": "정긴자정피", "t": "위법성조각사유 5가지", "m": "정당방위 · 긴급피난 · 자구행위 · 정당행위 · 피해자승낙", "d": "무고죄는 피무고자의 승낙으로 위법성이 조각되지 않는다(보호법익이 국가의 형사사법권). 위난을 피하지 못할 책임이 있어도 직무상 감수 범위를 넘는 위난이면 긴급피난이 허용된다.", "hit": ["위법성조각사유", "긴급피난", "정당방위"], "src": "직접 만든 두문자 · 신광은 형사법 내용 정리"},
    {"id": "mn-crim-104", "s": "crim", "k": "도사규인예", "t": "책임의 근거 — 5학설", "m": "도의적 · 사회적 · 규범적 · 인격적 · 예방적 책임론", "d": "규범적=기대가능성·비난가능성, 인격적=인격 형성 과정까지, 사회적=반사회적 성격, 도의적=자유의사(형벌·보안처분 질적 구별), 예방적=예방 필요까지 고려. 규범적과 인격적을 바꿔 놓는 게 함정.", "hit": ["책임의 근거", "규범적 책임론", "인격적 책임론"], "src": "직접 만든 두문자 · 신광은 형사법 내용 정리"},
    {"id": "mn-crim-105", "s": "crim", "k": "자 · 금 · 금", "t": "선고유예·집행유예·가석방 실효 기준", "m": "선고유예=자격정지 이상 / 집행유예=금고 이상의 실형 / 가석방=금고 이상", "d": "'벌금 이상'(선고유예), '자격정지 이상'(집행유예·가석방)으로 바꿔 놓는 게 전형적인 함정. 가석방 중 보호관찰은 행정관청이 필요 없다고 인정하면 면제된다.", "hit": ["선고유예", "집행유예", "가석방"], "src": "직접 만든 두문자 · 신광은 형사법 내용 정리"},
    {"id": "mn-crim-106", "s": "crim", "k": "재 · 이 · 겸", "t": "재산죄 객체 3분류", "m": "재물죄(절도·횡령·손괴) · 이득죄(컴퓨터등사용사기) · 재물죄 겸 이득죄(강도·사기·공갈)", "d": "컴퓨터등사용사기죄는 '재산상 이익'만 객체라 재물죄가 아니다. 사기죄와 헷갈리게 만드는 게 함정. 친족상도례는 특경법 가중 사기죄에도 적용된다.", "hit": ["재산죄", "컴퓨터등사용사기"], "src": "직접 만든 두문자 · 신광은 형사법 내용 정리"},
    {"id": "mn-crim-107", "s": "crim", "k": "취운보알", "t": "장물죄의 4행위", "m": "취득 · 운반 · 보관 · 알선", "d": "장물알선은 알선 행위 자체로 성립(계약·점유 이전 불필요). 장물취득은 점유와 함께 사실상 처분권을 얻어야 하고, 보수받고 잠깐 쓰려고 받은 것은 취득이 아니다.", "hit": ["장물", "장물취득"], "src": "직접 만든 두문자 · 신광은 형사법 내용 정리"},
    {"id": "mn-crim-141", "s": "crim", "k": "모비업사", "t": "형법상 친고죄 4죄 — 모욕·비밀침해·업무상비밀누설·사자명예훼손", "m": "모욕 · 비밀침해 · 업무상비밀누설 · 사자명예훼손", "d": "형법상 친고죄는 이 4개(친족상도례의 상대적 친고죄는 제외). 모욕죄·비밀침해죄·업무상비밀누설죄·사자명예훼손죄를 하나 빼고 '3개'라고 하거나 다른 죄를 섞는 함정이 있다.", "hit": ["친고죄"], "src": "직접 만든 두문자 · 신광은 형사법 정리"},
    {"id": "mn-pol-101", "s": "pol", "k": "장보 · 관상", "t": "행동강령 — 강요·청탁을 받았을 때", "m": "보고=소속 기관의 장 / 상담=행동강령책임관", "d": "두 대상을 서로 바꿔 놓는 게 단골 함정. 별지 제9호 서식이나 전자우편으로 보고한다.", "hit": ["행동강령", "청탁을 받은 경우"], "src": "직접 만든 두문자 · 장정훈 경찰학 내용 정리"},
    {"id": "mn-pol-102", "s": "pol", "k": "전지문무", "t": "경찰활동 전략 4가지", "m": "전통적 · 지역사회 · 문제지향 · 무관용", "d": "전통=사후 진압(범죄 해결사), 지역사회=협력치안(업무 부담 증가), 문제지향=근본 문제 해결(형법은 수단 중 하나), 무관용=깨진 유리창(윌슨·켈링). 셔먼의 증거기반 경찰활동은 '범죄 예방·감소'가 목적.", "hit": ["경찰활동의 전략", "무관용 경찰활동"], "src": "직접 만든 두문자 · 장정훈 경찰학 내용 정리"},
    {"id": "mn-pol-103", "s": "pol", "k": "미치치경", "t": "한국경찰 연혁 4시대", "m": "미군정(1945~48) · 치안국(1948~74) · 치안본부(1974~91) · 경찰청(1991~)", "d": "최초 여성경찰관 채용(1946)은 미군정, 경찰서 1·2급 등급제 실시도 미군정(폐지는 1972), 소방업무 민방위본부 이관(1975)은 치안본부. 시대 경계를 넘는 항목이 함정.", "hit": ["미군정", "치안국"], "src": "직접 만든 두문자 · 장정훈 경찰학 내용 정리"},
    {"id": "mn-pol-104", "s": "pol", "k": "자단 · 기아니", "t": "조례 제정 범위", "m": "자치사무 + 단체위임사무 = O / 기관위임사무 = 원칙적으로 X", "d": "자치사무와 단체위임사무는 조례로 정할 수 있지만, 기관위임사무(국가사무를 지자체 장에게 위임한 것)는 원칙적으로 조례 범위 밖이다.", "hit": ["조례", "기관위임"], "src": "직접 만든 두문자 · 장정훈 경찰학 내용 정리"},
    {"id": "mn-pol-105", "s": "pol", "k": "60 · 20 · 10", "t": "손실보상 숫자 3개", "m": "60일 이내 결정 · 20일 범위 한 번 연장 · 10일 이내 통지", "d": "결정은 60일, 연장은 20일(한 차례만), 통지는 10일. '지체 없이 통지'로 바꿔 놓으면 오답. 같은 청구 원인 재신청은 각하(새 증거 소명 시 예외).", "hit": ["손실보상", "손실보상심의"], "src": "직접 만든 두문자 · 장정훈 경찰학 내용 정리"},
    {"id": "mn-pol-106", "s": "pol", "k": "취소급 · 철장래", "t": "행정기본법 — 취소와 철회", "m": "취소=소급하여 효력 상실 / 철회=장래를 향하여 효력 상실(신뢰보호 등 정당한 사유)", "d": "위법·부당한 처분을 없애는 게 취소(소급), 적법한 처분을 사정 변화·신뢰보호로 앞으로만 없애는 게 철회. '철회' 자리에 '취소'를 넣으면 오답.", "hit": ["철회", "소급하여 취소"], "src": "직접 만든 두문자 · 장정훈 경찰학 내용 정리"},
    {"id": "mn-pol-107", "s": "pol", "k": "30 · 7 · 3", "t": "정보공개 불복 숫자", "m": "30일 이내 이의신청 · 7일 이내 결정 · 3일 이내 제3자 비공개 요청", "d": "이의신청은 반드시 거쳐야 하는 절차가 아니라, 거치지 않고 바로 행정심판도 가능하다. '이의신청을 거쳐야 행정심판'이 나오면 오답.", "hit": ["이의신청", "비공개 결정"], "src": "직접 만든 두문자 · 장정훈 경찰학 내용 정리"},
    {"id": "mn-pol-108", "s": "pol", "k": "대·이·직·강", "t": "행정상 강제집행 4수단", "m": "행정대집행 · 이행강제금 · 직접강제 · 강제징수", "d": "강제집행 4수단은 의무 불이행이 전제. 즉시강제는 의무 불이행 없이 바로 힘을 쓰는 별도 수단이라 이 넷에 섞으면 오답(행정기본법 §2⑤는 즉시강제까지 행정상 강제로 묶음).", "hit": ["직접강제", "즉시강제", "행정대집행", "이행강제금"], "src": "직접 만든 두문자 · 장정훈 경찰학 내용 정리"},
    {"id": "mn-pol-109", "s": "pol", "k": "매앨허아", "t": "동기부여이론 4학자", "m": "매슬로우(5단계) · 앨더퍼(ERG) · 허츠버그(동기·위생) · 아지리스(성숙·미성숙)", "d": "ERG=존재(E)·관계(R)·성장(G). 권력·친교·성취는 맥클랜드의 성취동기이론이라 앨더퍼 자리에 섞이면 함정.", "hit": ["동기부여이론", "ERG"], "src": "직접 만든 두문자 · 장정훈 경찰학 내용 정리"},
    {"id": "mn-pol-110", "s": "pol", "k": "파해강정 · 감견", "t": "징계 3분류", "m": "중징계=파면·해임·강등·정직 / 경징계=감봉·견책 / 배제=파면·해임 / 교정=강등·정직·감봉·견책", "d": "네 분류를 겹쳐 물으면 '중징계+교정'은 강등·정직 둘뿐. 감봉·견책은 교정이지만 경징계라는 점이 함정.", "hit": ["중징계", "교정징계"], "src": "직접 만든 두문자 · 장정훈 경찰학 내용 정리"},
    {"id": "mn-pol-111", "s": "pol", "k": "부보알", "t": "보안업무의 3대 원칙", "m": "부분화의 원칙 · 보안과 효율의 조화 · 알 사람만 알아야 하는 원칙", "d": "'독립분류의 원칙'은 비밀분류원칙(과도·과소 분류 금지, 독립분류, 외국비밀 존중) 쪽이라 여기 섞이면 오답. I급비밀은 반드시 금고, II·III급은 금고 또는 잠금장치 용기.", "hit": ["보안업무"], "src": "직접 만든 두문자 · 장정훈 경찰학 내용 정리"},
    {"id": "mn-pol-112", "s": "pol", "k": "서분 · 청반", "t": "대테러 훈련 주기", "m": "경찰서장=분기 1회 이상(관할 취약시설 중 선정) / 시·도경찰청장=반기 1회 이상(권역별)", "d": "연 1회 이상은 관계기관 합동. '서장이 권역별' 또는 '청장이 분기'로 바꿔 놓는 게 함정.", "hit": ["대테러 훈련", "테러취약시설", "분기 1회"], "src": "직접 만든 두문자 · 장정훈 경찰학 내용 정리"},
    {"id": "mn-pol-113", "s": "pol", "k": "실작 · 형조", "t": "실질적 경찰 / 형식적 경찰", "m": "실질=작용의 성질(학문적 개념) · 형식=조직·실정법(보통경찰기관 임무)", "d": "보통경찰기관의 범죄예방·정보활동은 비권력적이라 실질적 경찰은 아니지만 형식적 경찰에는 해당한다. 협의의 행정경찰은 그 반대.", "hit": ["실질적 의미의 경찰", "형식적 의미의 경찰"], "src": "직접 만든 두문자 · 장정훈 경찰학 내용 정리"},
    {"id": "mn-pol-114", "s": "pol", "k": "국신능 / 자민개", "t": "국가경찰 vs 자치경찰 장단점", "m": "국가=신속·능률·통일(인권·민주성 취약) / 자치=지역실정·민주성·인권·개혁 용이(정실·협조 어려움)", "d": "지방 세력 간섭·정실, 다른 행정부문과 협조 곤란은 자치경찰의 단점. 광역범죄 대응·기관 협조가 어렵다는 것도 자치경찰 쪽.", "hit": ["정실", "광역 범죄", "조직 운영상의 개혁"], "src": "직접 만든 두문자 · 장정훈 경찰학 내용 정리"},
    {"id": "mn-pol-115", "s": "pol", "k": "크위험 · 블배상", "t": "경찰권 한정 두 판결", "m": "크로이츠베르크 판결=경찰권을 소극적 위험방지에 한정 / 블랑코 판결=국가배상(공역무) 출발", "d": "둘을 바꿔 놓는 게 함정. 블랑코는 프랑스 국가배상 사건이고, 경찰권 축소의 계기는 프로이센 크로이츠베르크 판결.", "hit": ["블랑코", "크로이츠베르크"], "src": "직접 만든 두문자 · 장정훈 경찰학 내용 정리"},
    {"id": "mn-pol-116", "s": "pol", "k": "진외오", "t": "위험의 인식 3분류", "m": "진정한 위험 · 외관적 위험 · 오상(추정적) 위험", "d": "외관적 위험은 사려 깊은 판단으로 개입했으나 실제 위험이 없던 경우(적법, 손실보상), 오상위험은 객관적 근거 없이 주관적으로 위험을 오인한 경우(위법, 국가배상).", "hit": ["위험의 인식", "오상위험", "외관적 위험"], "src": "직접 만든 두문자 · 장정훈 경찰학 내용 정리"},
    {"id": "mn-pol-117", "s": "pol", "k": "민법인", "t": "경찰의 기본이념 3가지", "m": "민주주의 · 법치주의 · 인권존중주의", "d": "자치경찰제·경찰위원회·정보공개는 민주주의의 장치, 경찰권의 법률 근거·한계는 법치주의, 기본권 보호는 인권존중주의로 연결한다.", "hit": ["기본이념", "인권존중"], "src": "직접 만든 두문자 · 장정훈 경찰학 내용 정리"},
    {"id": "mn-pol-118", "s": "pol", "k": "도최성", "t": "클라이니히 — 내부고발 정당화 요건", "m": "적절한 도덕적 동기 · 최후수단성(내부 채널 먼저) · 어느 정도의 성공 가능성", "d": "외부 공표 전에 내부 채널을 모두 써야 한다는 순서를 반대로 내는 게 함정. '성공 가능성은 요건이 아니다'도 오답.", "hit": ["내부고발", "클라이니히"], "src": "직접 만든 두문자 · 장정훈 경찰학 내용 정리"},
    {"id": "mn-pol-119", "s": "pol", "k": "백용 · 회갈 · 흑처", "t": "하이덴하이머 부패 3색", "m": "백색=다수가 용인 · 회색=평가가 갈림 · 흑색=모두가 처벌 원함", "d": "회색을 '모두가 심각한 해'라고 하면 흑색 설명이다. 업무 관련 대가성 뇌물은 흑색의 전형.", "hit": ["하이덴하이머", "백색부패", "회색부패"], "src": "직접 만든 두문자 · 장정훈 경찰학 내용 정리"},
    {"id": "mn-pol-120", "s": "pol", "k": "공생공협냉", "t": "코헨·펠드버그 — 경찰활동의 5기준", "m": "공공의 신뢰 · 생명과 재산의 안전 · 공정한 접근 보장 · 협동 · 냉정하고 객관적인 자세", "d": "강도범을 놓아주면 '공공의 신뢰', 동료를 봐주면 '공정한 접근 보장', 단독 검거는 '협동', 감정적 과잉·과소 개입은 '냉정하고 객관적인 자세' 실패.", "hit": ["코헨", "펠드버그"], "src": "직접 만든 두문자 · 장정훈 경찰학 내용 정리"},
    {"id": "mn-pol-121", "s": "pol", "k": "필보 · 마레 · FBI법무", "t": "외국경찰 인물·기관", "m": "영국 필딩=보우가의 주자 / 프랑스 마레쇼세 / 미국 FBI=법무부 소속 / 일본 경찰청=국가경찰", "d": "FBI를 재무부 소속이라고 하면 오답. 프랑스 국립경찰은 내무부 소속.", "hit": ["보우가", "연방범죄수사국"], "src": "직접 만든 두문자 · 장정훈 경찰학 내용 정리"},
    {"id": "mn-pol-122", "s": "pol", "k": "국 · 후 · 파 · 유", "t": "경찰공무원 임용 결격 단골 4가지", "m": "국적 없음 · 피성년·피한정후견 · 파산선고 후 미복권 · 자격정지 이상 형의 선고유예 중", "d": "선고유예는 '자격정지 이상'이면 결격이다. '금고 이상'만 결격이라고 좁히면 함정에 빠진다.", "hit": ["임용자격", "결격사유"], "src": "직접 만든 두문자 · 장정훈 경찰학 내용 정리"},
    {"id": "mn-pol-123", "s": "pol", "k": "협접저중고 · 순소적폭치", "t": "물리력 행사 5단계", "m": "경찰 대응=협조적 통제·접촉 통제·저위험·중위험·고위험 / 대상자 행위=순응·소극적 저항·적극적 저항·폭력적 공격·치명적 공격", "d": "'치사적 공격'·'치명적 물리력'은 규칙 용어가 아니다. 손·팔을 잡고 미는 접촉 통제는 소극적 저항 이상, 목 압박·관절 꺾기는 저위험 물리력이라 적극적 저항 이상.", "hit": ["물리력", "저위험 물리력"], "src": "직접 만든 두문자 · 장정훈 경찰학 내용 정리"},
    {"id": "mn-pol-124", "s": "pol", "k": "우 · 교 · 정", "t": "행정절차법 송달 3방법", "m": "우편 · 교부 · 정보통신망 이용", "d": "'우편 또는 정보통신망만'이라고 하면 '교부'가 빠진 오답. 의견제출 기한은 10일 이상, 처분을 구하는 신청은 문서가 원칙.", "hit": ["송달", "행정절차법"], "src": "직접 만든 두문자 · 장정훈 경찰학 내용 정리"},
    {"id": "mn-pol-125", "s": "pol", "k": "사감검완", "t": "수사실행의 원칙 4가지", "m": "사실판단 증명 · 수사자료 감식·검토 · 검증적 수사 · 수사자료 완전수집(수사의 제1원칙)", "d": "검증적 수사의 순서는 '수사사항의 결정 → 수사방법의 결정 → 수사실행'. '여러 추측을 모든 각도에서 검토'는 감식·검토가 아니라 검증적 수사다.", "hit": ["수사실행", "검증적 수사"], "src": "직접 만든 두문자 · 장정훈 경찰학 내용 정리"},
    {"id": "mn-pol-126", "s": "pol", "k": "1전쟁 · 2막대 · 3손해", "t": "비밀등급 3단계", "m": "I급=외교 단절·전쟁·방위계획 위태 / II급=막대한 지장 / III급=손해", "d": "'막대한 지장'을 I급으로 올려 놓는 게 함정. I급비밀은 반드시 금고, II·III급은 금고 또는 잠금장치 용기.", "hit": ["비밀등급", "Ⅰ급비밀"], "src": "직접 만든 두문자 · 장정훈 경찰학 내용 정리"},
    {"id": "mn-pol-127", "s": "pol", "k": "예 · 대비 · 대응 · 복", "t": "재난관리 4단계", "m": "예방 · 대비 · 대응 · 복구", "d": "응급조치는 대응, 피해 신고·조사와 특별재난지역 선포는 복구. 중앙안전관리위원회는 국무총리 소속, 재난·안전관리 총괄·조정은 행정안전부장관.", "hit": ["중앙안전관리위원회", "특별재난지역", "재난관리 단계"], "src": "직접 만든 두문자 · 장정훈 경찰학 내용 정리"},
    {"id": "mn-pol-128", "s": "pol", "k": "32 정주 · 33 주차만", "t": "도로교통법 정차·주차 금지 장소", "m": "§32(정차+주차 금지)=교차로 가장자리·모퉁이 5m, 어린이 보호구역, 교차로·횡단보도·건널목·보도 / §33(주차만 금지)=터널 안·다리 위, 도로공사 구역 5m", "d": "터널·다리 위와 도로공사 5m는 '정차는 되고 주차만 안 되는' 곳이라 §32 문제에 넣으면 오답.", "hit": ["정차 및 주차의 금지", "주차금지"], "src": "직접 만든 두문자 · 장정훈 경찰학 내용 정리"},
    {"id": "mn-pol-129", "s": "pol", "k": "란 → 죄 → 크 → 행", "t": "대륙법계 경찰개념 변천 4단계", "m": "프로이센 일반란트법(복지경찰 인정, 엄격히 지켜지지 않음) → 죄와 형벌법전(행정·사법경찰 구별) → 크로이츠베르크 판결(위험방지 한정) → 프로이센 경찰행정법(소극적 목적 확립)", "d": "일반란트법을 '엄격히 지켜져 복지경찰이 인정되지 않았다'고 하면 오답. 순서와 각 문서의 역할을 함께 외운다.", "hit": ["일반란트법", "크로이츠베르크"], "src": "직접 만든 두문자 · 장정훈 경찰학 내용 정리"},
    {"id": "mn-pol-130", "s": "pol", "k": "목 · 독 · 권 · 질 · 시", "t": "경찰의 분류 기준 5가지", "m": "목적·임무(행정/사법) · 업무의 독자성(보안/협의의 행정) · 권한·책임(국가/자치) · 활동의 질(질서/봉사) · 시점(예방/진압)", "d": "행정경찰=실질적, 사법경찰=형식적. 비경찰화 대상은 협의의 행정경찰. '질서/봉사'를 시점 분류라고 하면 오답.", "hit": ["경찰의 분류", "비경찰화"], "src": "직접 만든 두문자 · 장정훈 경찰학 내용 정리"},
    /* ── 신규 문항 두문자 40건 추가 ── */
    {"id": "mnadd-crim-201", "s": "crim", "k": "폭·공", "t": "강제추행의 ‘폭행·협박’ (2023 전원합의체)", "m": "불법한 유형력 행사(폭행) 또는 공포심을 일으킬 정도의 해악 고지(협박)", "d": "2023. 9. 21. 선고 2018도13877 전원합의체가 ‘항거를 곤란하게 할 정도’ 요건을 폐기했어요. 이제는 폭행이면 불법한 유형력 행사, 협박이면 공포심을 일으킬 정도면 충분해요. ‘항거 곤란’이 나오면 옛 법리예요.", "hit": ["강제추행"], "src": "신광은 형사법 각론 정리 · 직접 만든 두문자"},
    {"id": "mnadd-crim-202", "s": "crim", "k": "미·상 → 치상 기수", "t": "강간치상죄 — 강간이 미수여도 기수", "m": "강간 미수 + 상해 = 강간치상 기수 (중지미수·장애미수 안 가림)", "d": "강간이 미수에 그쳐도 그 과정의 폭행으로 상해가 생기면 강간치상죄의 기수가 돼요. ‘미수죄 + 과실치상 상상적 경합’으로 만들면 함정이에요.", "hit": ["강간치상"], "src": "신광은 형사법 각론 정리 · 직접 만든 두문자"},
    {"id": "mnadd-crim-203", "s": "crim", "k": "집·강·손·경계·중", "t": "친족상도례가 적용되지 않는 죄", "m": "집에서 강손으로 경계중 → 강제집행면탈죄 · 강도죄 · 손괴죄 · 경계침범죄(경계훼손죄) · 중권리행사방해죄는 적용 X", "d": "형법은 친족상도례를 권리행사방해죄(§328)에 규정하고 절도·사기·공갈·횡령·배임·장물(특수·상습절도 포함)에 준용하지만, 집(강제집행면탈)·강(강도)·손(손괴)·경계(경계침범)·중(중권리행사방해) 5가지는 적용되지 않아요(‘손괴’나 ‘강제집행면탈’을 적용된다고 내는 지문은 X). ⚖️ 2025.12 형법 개정: 헌재 2024.6.27. 2020헌마468 헌법불합치에 따라 ‘형을 면제한다’가 없어지고 친족 간 재산범죄는 모두 고소가 있어야 공소제기(친고죄)로 바뀌었어요. 특경법으로 가중된 사기에도 적용되고, 피기망자와 피해자가 다르면 피해자와의 관계를 봐요.", "hit": ["친족상도례"], "src": "신광은 형사법 각론 교재 필기 · 수진 님 두문자"},
    {"id": "mnadd-crim-204", "s": "crim", "k": "체포 48 · 인도 48", "t": "체포 후 구속영장 청구 시한", "m": "체포한 때부터 48시간, 다만 검사·사법경찰관이 아닌 자가 체포한 경우엔 인도받은 때부터", "d": "기산점을 ‘체포시’로만 외우면 함정. 비수사기관이 현행범을 체포해 인도하면 ‘인도받은 때’부터 48시간이에요.", "hit": ["48시간"], "src": "신광은 형사법 수사 정리 · 직접 만든 두문자"},
    {"id": "mnadd-crim-205", "s": "crim", "k": "3년 이상", "t": "긴급체포 대상 범죄", "m": "사형·무기 또는 장기 3년 이상의 징역에 해당하는 죄", "d": "도박·폭행처럼 가벼운 죄는 긴급체포 대상이 아니에요. 요건은 ‘상당한 이유 + 도망·증거인멸 염려 + 3년 이상 + 긴급성’ 네 가지예요.", "hit": ["긴급체포"], "src": "신광은 형사법 수사 정리 · 직접 만든 두문자"},
    {"id": "mnadd-crim-206", "s": "crim", "k": "영장 제시 + 피의자 사본", "t": "압수영장 집행 — 교부하는 것과 아닌 것", "m": "영장은 제시 + 처분받는 사람이 피의자(피고인)면 사본 교부(2022 개정) / 압수목록 교부(압수물 없으면 수색증명서)", "d": "2022. 2. 3. 형사소송법 개정(§118, 수사는 §219 준용)으로 처분받는 사람이 피의자(피고인)이면 영장 사본까지 줘야 해요. 참고인·제3자에게는 제시만 하면 되고 사본 교부 의무는 없어요. ‘피의자에게도 사본 교부 의무 없음’은 개정 전 기준이라 X. 압수했으면 목록을, 압수물이 없으면 수색증명서를 줘요.", "hit": ["압수목록"], "src": "신광은 형사소송법 정리 · 직접 만든 두문자"},
    {"id": "mnadd-crim-207", "s": "crim", "k": "308의2", "t": "위법수집증거배제법칙 근거 조문", "m": "형사소송법 §308의2 (적법절차 위반 → 증거능력 부정)", "d": "‘영미법 판례에서 생겨 우리 법에 명문 규정이 없다’는 지문은 틀린 거예요. 2007년 개정으로 명문이 생겼어요.", "hit": ["위법수집증거"], "src": "신광은 형사소송법 정리 · 직접 만든 두문자"},
    {"id": "mnadd-crim-208", "s": "crim", "k": "특신 = 증거능력", "t": "특신상태(특히 신빙할 수 있는 상태)", "m": "허위 개입 여지 없음 + 신빙성·임의성을 담보할 외부적 정황 → 증거능력 요건 = 검사가 입증", "d": "특신상태를 ‘증명력’ 문제로 보거나 입증책임을 피고인에게 돌리면 함정이에요.", "hit": ["특신상태"], "src": "신광은 형사소송법 정리 · 직접 만든 두문자"},
    {"id": "mnadd-crim-209", "s": "crim", "k": "본래 ↔ 전문", "t": "본래증거와 전문증거의 갈림길", "m": "진술 내용의 진실성을 다투면 전문증거 / 진술이 있었다는 사실 자체가 요증사실이면 본래증거", "d": "‘그런 말을 들었다’가 범죄사실의 구성요소면 전문증거가 아니라 본래증거예요. 예: 알선수재에서 사례비 요구 발언.", "hit": ["전문증거"], "src": "신광은 형사소송법 정리 · 직접 만든 두문자"},
    {"id": "mnadd-crim-210", "s": "crim", "k": "기·착·처·이·인", "t": "사기죄 성립 5요소", "m": "기망 → 착오 → 처분행위 → 재산상 이익 → 인과관계", "d": "다섯 고리가 다 이어져야 성립해요. 하나라도 빠지면(예: 대표자가 기망을 알고 있었다) 사기죄가 안 돼요.", "hit": ["사기죄"], "src": "신광은 형사법 각론 정리 · 직접 만든 두문자"},
    {"id": "mnadd-crim-211", "s": "crim", "k": "소 제기 → 고소장·답변서", "t": "소송사기의 실행의 착수", "m": "허위 주장으로 소를 제기한 때(가압류만·명의만 빌린 소송은 아직 예비)", "d": "가압류만 한 단계는 착수가 아니고, 사망자를 상대로 한 소송은 상속인에게 판결 효력이 미쳐 사기죄가 성립할 수 있어요.", "hit": ["소송사기"], "src": "신광은 형사법 각론 정리 · 직접 만든 두문자"},
    {"id": "mnadd-crim-212", "s": "crim", "k": "위계 = 사람 속이기", "t": "업무방해의 위계·위력", "m": "위계=담당자를 오인·착오에 빠뜨림 / 위력=사람의 자유의사를 제압할 만한 세력", "d": "업무방해는 결과 발생이나 업무 자체의 중단까지 필요 없고, 방해될 위험만 있으면 족해요. 정당한 파업은 ‘위력’이 아니에요.", "hit": ["업무방해"], "src": "신광은 형사법 각론 정리 · 직접 만든 두문자"},
    {"id": "mnadd-crim-213", "s": "crim", "k": "권한 X · 평온 O", "t": "주거침입죄의 보호법익", "m": "거주·간수할 법률상 권한이 아니라 ‘사실상 평온’을 지켜요", "d": "점유할 권리가 없어도 평온은 보호돼요. 공동주택의 엘리베이터·계단·복도도 주거에 들어가요.", "hit": ["주거침입"], "src": "신광은 형사법 각론 정리 · 직접 만든 두문자"},
    {"id": "mnadd-crim-214", "s": "crim", "k": "본문 진정 · 단서 부진정", "t": "형법 §33 신분범 공범", "m": "본문=진정신분범(신분 없어도 공범 성립) / 단서=부진정신분범(공범 성립하나 중한 형 X, 보통 형)", "d": "순서를 바꿔 놓는 게 함정이에요. 수뢰죄 교사(진정)는 본문, 존속살해 교사(부진정)는 단서로 보통살인 형으로 처벌해요.", "hit": ["신분범"], "src": "신광은 형사법 총론 정리 · 직접 만든 두문자"},
    {"id": "mnadd-crim-215", "s": "crim", "k": "예견가능성 = §15②", "t": "결과적 가중범의 요건", "m": "기본범죄 + 중한 결과 + 인과관계 + 예견가능성", "d": "§15②에 ‘그 결과에 대한 예견이 가능하였을 때’라고 문언에 직접 적혀 있어요. ‘예견가능성은 요구하지 않는다’는 지문은 틀려요.", "hit": ["결과적 가중범"], "src": "신광은 형사법 총론 정리 · 직접 만든 두문자"},
    {"id": "mnadd-pol-201", "s": "pol", "k": "5년 · 60개월 · 12/1000 · 10일 · 1년", "t": "질서위반행위규제법 숫자", "m": "부과제한 5년 / 중가산금 1천분의 12·60개월 / 의견제출 10일 / 징수유예 1년", "d": "과태료는 ‘행위 시’ 법률에 따르고, 행위 후 법이 바뀌어 가벼워지면 변경된 법을 적용해요. 이의제기 없이 기한이 지나면 확정돼 상속재산에 집행할 수 있어요.", "hit": ["질서위반행위"], "src": "장정훈 경찰학 정리 · 직접 만든 두문자"},
    {"id": "mnadd-pol-202", "s": "pol", "k": "군·군무·경·예 (전경 O, 공익 X)", "t": "이중배상 금지 대상", "m": "군인·군무원·경찰공무원·예비군대원 → 재해보상금 등 받을 수 있으면 국가배상 청구 불가", "d": "전투경찰순경은 경찰공무원으로 보아 제한되고, 공익근무요원은 대상이 아니에요. 순직이면 ‘일반 직무집행’까지 제한돼요.", "hit": ["이중배상", "재해보상금", "전투경찰순경", "공익근무요원"], "src": "장정훈 경찰학 정리 · 직접 만든 두문자"},
    {"id": "mnadd-pol-203", "s": "pol", "k": "90일 · 70명 · 4명", "t": "행정심판 숫자", "m": "청구기간 90일 / 중앙행정심판위원회 70명 이내 / 상임위원 4명 이내", "d": "위원장은 국민권익위원회 부위원장 중 1명. 행정심판은 위법뿐 아니라 부당도 다툴 수 있어요.", "hit": ["행정심판"], "src": "장정훈 경찰학 정리 · 직접 만든 두문자"},
    {"id": "mnadd-pol-204", "s": "pol", "k": "기·전·사 = 준용 X", "t": "무효등확인소송에 준용되지 않는 것", "m": "제소기간 · 행정심판 전치 · 사정판결", "d": "세 개만 빼고 취소소송 규정이 준용돼요. 사정판결은 취소소송에만 있어요.", "hit": ["무효등확인"], "src": "장정훈 경찰학 정리 · 직접 만든 두문자"},
    {"id": "mnadd-pol-205", "s": "pol", "k": "집행정지 · 임시처분 · 사정재결", "t": "행정심판·행정소송의 잠정 조치", "m": "집행정지=긴급한 필요(공공복리 중대 영향이면 불가) / 임시처분=위법·부당이 상당히 의심 / 사정재결=취소심판만", "d": "셋을 서로 바꿔 놓는 게 함정이에요. 무효등확인심판에는 사정재결이 없어요.", "hit": ["집행정지"], "src": "장정훈 경찰학 정리 · 직접 만든 두문자"},
    {"id": "mnadd-pol-206", "s": "pol", "k": "층·복·규 ↔ 반비례", "t": "통솔범위의 원리", "m": "계층 수·업무 복잡성·조직 규모가 클수록 통솔범위는 좁아짐", "d": "오래된 부서·가까운 부서·단순한 업무일수록 통솔범위는 넓어져요. 방향을 뒤집는 게 함정이에요.", "hit": ["통솔범위"], "src": "장정훈 경찰학 정리 · 직접 만든 두문자"},
    {"id": "mnadd-pol-207", "s": "pol", "k": "총경 = 실·능·태", "t": "총경의 근무성적평정", "m": "매년 평정, 근무실적·직무수행능력·직무수행태도로만", "d": "총경은 승진후보자 명부 작성을 위한 평정 대상이라 항목이 세 가지로 줄어 있어요.", "hit": ["근무성적평정"], "src": "경찰공무원 승진임용 규정 정리 · 직접 만든 두문자"},
    {"id": "mnadd-pol-208", "s": "pol", "k": "불심검문 = 정지+질문", "t": "불심검문의 요건과 한계", "m": "합리적 판단(체포·구속 수준 혐의 불필요) · 필요한 최소한도 · 흉기 소지 조사 가능", "d": "‘최대한의 범위’로 바꾸거나 ‘체포 수준의 혐의가 필요하다’고 하면 오답이에요. 신분증 제시는 상대가 이미 알고 있으면 생략될 수 있어요.", "hit": ["불심검문"], "src": "경찰관 직무집행법 정리 · 직접 만든 두문자"},
    {"id": "mnadd-pol-209", "s": "pol", "k": "고·중 = 구상 O / 경과실 = 구상 X", "t": "국가배상 뒤 공무원 구상", "m": "국가가 배상한 뒤 공무원에게 구상하려면 고의 또는 중과실이 필요", "d": "경과실 공무원이 피해자에게 직접 배상했다면 그 공무원이 국가에 구상할 수 있어요. 방향을 헷갈리지 마세요.", "hit": ["구상권"], "src": "국가배상법 정리 · 직접 만든 두문자"},
    {"id": "mnadd-pol-213", "s": "pol", "k": "칠이공·사팔", "t": "「집시법」 신고·통고 시간", "m": "신고는 720시간 전~48시간 전 / 보완통고 12시간 내·24시간 보완 / 금지통고는 신고서 접수 후 48시간 이내", "d": "시험에 나오는 숫자만 모았어요. ① 신고는 집회 720시간 전부터 48시간 전까지 ② 기재사항 보완 통고는 접수증 교부 때부터 12시간 이내에 하되 주최자에게 24시간을 기한으로 ③ 금지 통고는 신고서를 접수한 때부터 48시간 이내예요(집회일시 기준이 아님). 직접적 위험이 명백하면 48시간이 지나도 통고할 수 있어요(§8① 단서). 720·48·12·24 네 숫자를 구분하세요.", "src": "집시법 §6·§8 · 직접 만든 두문자", "hit": ["시위 신고", "금지통고"]},
    {"id": "mnadd-pol-214", "s": "pol", "k": "십(+십)·삼·삼십·칠(+칠)", "t": "「정보공개법」 처리 기간", "m": "공개 결정 10일(+10) / 제3자 통지 3일 / 이의신청 30일 / 이의결정 7일(+7)", "d": "헷갈리는 기간을 한 줄로 묶었어요. 청구를 받으면 10일 이내 결정(10일 연장), 제3자에게 통지하면 제3자는 3일 이내 비공개 요청, 청구인 이의신청은 30일 이내, 기관은 이의신청을 받으면 7일 이내 결정(7일 연장)이에요.", "src": "정보공개법 §9~§21 · 직접 만든 두문자", "hit": ["이의신청"]},
    {"id": "mnadd-pol-215", "s": "pol", "k": "구십·백팔십·십사·삼십", "t": "「행정심판법」 기간", "m": "90일(안 날) / 180일(있은 날) / 14일(불가항력, 국외 30일) / 30일(사정·보정)", "d": "처분이 있음을 안 날부터 90일, 있은 날부터 180일이 원칙이에요. 천재지변 등으로 못 했으면 그 사유가 없어진 날부터 14일(국외는 30일)이고, 무효등확인·부작위 의무이행심판에는 이 기간 규정이 적용되지 않아요.", "src": "행정심판법 §27 · 직접 만든 두문자", "hit": ["행정심판", "심판청구"]},
    {"id": "mnadd-pol-216", "s": "pol", "k": "구십·일년", "t": "「행정소송법」 제소기간", "m": "안 날 90일 / 있은 날 1년", "d": "취소소송은 처분이 있음을 안 날부터 90일, 있은 날부터 1년 안에 제기해야 해요. 행정심판을 거치면 재결서 정본을 받은 날부터 90일로 기산이 바뀌어요.", "src": "행정소송법 §20 · 직접 만든 두문자", "hit": ["취소소송", "제소기간"]},
    {"id": "mnadd-pol-217", "s": "pol", "k": "사·오·육반·팔", "t": "경찰공무원 근속승진 기간", "m": "순경→경장 4년 / 경장→경사 5년 / 경사→경위 6년6개월 / 경위→경감 8년", "d": "계급이 올라갈수록 기간이 길어져요. 4·5·6.5·8로 외우면 시험에서 숫자만 바꿔 함정을 만들어요.", "src": "경찰공무원법 §15② · 직접 만든 두문자", "hit": ["근속승진"]},
    {"id": "mnadd-pol-218", "s": "pol", "k": "시보 일 년", "t": "경찰공무원 시보임용 기간", "m": "경정 이하 신규채용은 1년 시보 (휴직·직위해제·정직·감봉 기간은 산입 X)", "d": "‘2년’으로 바꿔 내는 게 함정이에요. 경정 이하로 신규채용하면 1년간 시보로 임용하고, 시보기간이 끝난 다음 날 정규 경찰공무원이 돼요(‘끝난 날’로 바꾸면 X). 휴직·직위해제·징계(정직·감봉) 기간은 시보기간에 넣지 않아요(두문자 ‘휴·직·정·감’).", "src": "경찰공무원법 §13 · 직접 만든 두문자", "hit": ["시보임용", "시보임용기간"]},
    {"id": "mnadd-pol-219", "s": "pol", "k": "명부 이 년 플러스 일 년", "t": "채용후보자 명부 유효기간", "m": "2년(대통령령 범위) + 1년 범위 연장, 연장 시 공고", "d": "유효기간은 2년 범위에서 대통령령으로 정하고, 필요하면 1년 범위에서 연장할 수 있어요. 연장을 결정하면 그 사실을 공고해야 하고요.", "src": "경찰공무원법 §16 · 직접 만든 두문자", "hit": ["채용후보자 명부", "채용후보자"]},
    {"id": "mnadd-pol-220", "s": "pol", "k": "짧은 건 십오·삼십", "t": "경찰 징계 집행·의결 기간", "m": "경징계 집행 15일 이내 / 징계 의결 30일 이내(+30일) / 중징계는 지체없이 제청", "d": "경징계는 의결 통지를 받은 날부터 15일 이내에 집행하고, 징계위원회는 요구서를 받은 날부터 30일 이내에 의결해요(30일 범위 연장). 중징계는 15일이 아니라 지체없이 임용권자에게 제청하는 게 포인트예요.", "src": "경찰공무원 징계령 · 직접 만든 두문자", "hit": ["징계", "징계위원회"]},
    {"id": "mnadd-crim-216", "s": "crim", "k": "십·이십·사십팔", "t": "체포·구속 관련 숫자", "m": "체포 후 48시간 내 구속영장 청구 / 구속기간 사경 10일 → 검사 10일(+10일 1회) / 긴급체포 압수물 영장 48시간", "d": "체포하면 48시간 안에 구속영장을 청구해요. 구속기간은 사법경찰관 10일, 검사 10일이고 검사만 10일 한 번 더 연장할 수 있어요(최대 30일). 긴급체포한 사람에게서 압수한 물건을 계속 압수하려면 체포한 때부터 48시간 안에 영장을 청구해요.", "src": "형사소송법 §200의2·§202·§205·§217 · 직접 만든 두문자", "hit": ["체포", "구속영장"]},
    {"id": "mnadd-crim-217", "s": "crim", "k": "육 개월", "t": "친고죄 고소기간", "m": "범인을 안 날부터 6개월 (친고죄)", "d": "친고죄는 범인을 안 날부터 6개월이 지나면 고소할 수 없어요. 반의사불벌죄는 이 기간 제한이 없다는 점이 비교 포인트예요.", "src": "형사소송법 §230 · 직접 만든 두문자", "hit": ["고소장", "친고죄", "고소기간"]},
    {"id": "mnadd-crim-218", "s": "crim", "k": "칠 일", "t": "상소 제기기간", "m": "항소·상고는 판결 선고일부터 7일 (첫날은 빼고 셈)", "d": "항소와 상고 모두 7일이에요. 책임질 수 없는 사유로 기간을 놓쳤다면 그 사유가 없어진 날부터 상소 제기기간에 상당한 기간(7일) 안에 상소권 회복을 청구할 수 있어요(§346).", "src": "형사소송법 §358·§374 · 직접 만든 두문자", "hit": ["항소", "상소"]},
    {"id": "mnadd-crim-219", "s": "crim", "k": "반치상 · 존을 포박훼 · 외모를 포박훼", "t": "반의사불벌죄 (형법) — 특수·상습은 제외", "m": "반 = 반의사불벌죄 · 치상 = 과실치상(업무상·중과실 X) · 존을 = 존속폭행·존속협박(특수·상습 X) · 포박훼 = 폭행·협박·명예훼손(출판물 포함, 사자명예훼손·모욕 X) · 외모를 = 외국원수·외국사절 모욕 · 포박훼 = 외국원수·외국사절에 대한 폭행·협박·명예훼손 + 외국 국기·국장 모독", "d": "피해자의 명시한 의사에 반하여 공소를 제기할 수 없는 죄예요. ① 과실치상(§266②) — 고의가 붙거나 업무상·중과실(§268)이면 아니에요(교통사고는 교특법 별도). ② 폭행·존속폭행(§260③), 협박·존속협박(§283③) — 특수폭행·상습폭행·특수협박·상습협박은 반의사불벌죄가 아니에요. ③ 명예훼손(§307)·출판물에 의한 명예훼손(§309)(§312②) — 사자명예훼손(§308)과 모욕(§311)은 친고죄예요. ④ 외국원수·외국사절에 대한 폭행·협박·모욕·명예훼손(§107·§108)과 외국 국기·국장 모독(§109)은 그 외국정부의 명시한 의사에 반해 공소를 제기할 수 없어요(§110). 일반 모욕은 친고죄인데 외국원수·사절 모욕은 반의사불벌죄라는 게 함정이에요.", "src": "형법 §110·§260③·§266②·§283③·§312② · 신광은 형법각론 두문자", "hit": ["반의사불벌", "명시한 의사에 반하여 공소"]},
    {"id": "mnadd-crim-220", "s": "crim", "k": "교 · 카 · 위", "t": "실체적 경합 예외 — 동시에 저질러도 각각 따로 처벌", "m": "교통사고 vs 법규위반 · 카드사용 vs 사기·절도 · 위조행사 vs 사기", "d": "동시에 두 죄를 저지른 것처럼 보이는데도 판례가 상상적 경합으로 보지 않고 실체적 경합(각각 따로 처벌)으로 보는 예외예요 — 판사가 가중처벌하고 싶을 때 쓰는 통로라 ☆로 표시해 두었어요. ① 교통사고 vs 법규위반 ② 카드사용 vs 사기·절도 ③ 위조행사 vs 사기. 셋 다 보호법익과 행위 태양이 달라 따로 본다는 구조예요.", "src": "신광은 형법 필기 사진 (2026-12-17 수진 님)", "hit": ["실체적 경합", "상상적 경합", "카드사용", "위조행사"]},
    {"id": "mnadd-crim-221", "s": "crim", "k": "남의 카드로 대구가기", "t": "신용카드 부정사용죄 (여신전문금융업법 §70)", "m": "남의 카드로 대출 · 구매 (예금인출은 절도로 따로)", "d": "여신전문금융업법 §70의 신용카드 부정사용죄 — 남의 신용카드로 대출이나 구매를 하면 성립해요. 예금 인출은 이 죄만으로 끝나지 않고 절도죄가 따로 붙어 실체적 경합이 돼요(95도997). 직불카드는 신용카드에 포함(O), 현금카드는 포함되지 않아요(X). 성격은 재산적 가치가 있는 재물(O)이고 유가증권은 아니에요(X). 벌칙은 7년 이하 징역 또는 5천만 원 이하 벌금이고, 위조·변조·판매·사용(1·2호)은 미수범도 처벌해요.", "src": "신광은 형법 필기 사진 (2026-12-17 수진 님)", "hit": ["부정사용의", "여신전문금융업법", "직불카드", "현금카드", "예금을 인출"]},
    {"id": "mnadd-crim-222", "s": "crim", "k": "자카포 · 남카개", "t": "자기카드는 포괄일죄 · 남의카드는 개별 처리", "m": "자기카드 → 포괄일죄(사기, 피해자 신용카드회사) · 남의카드 → 현금인출 절도 / 구매 사기 / 계좌이체 컴퓨터등사용사기", "d": "남의 카드는 행위마다 죄가 갈려요 — 현금 인출은 절도(2006도3126), 가맹점 구매는 사기, 계좌이체는 컴퓨터등사용사기. 절취한 카드로 가맹점에서 사면 부정사용죄는 포괄일죄가 되고, 그 결과 생긴 각 사기죄와는 실체적 경합이에요. 부정사용해 현금을 인출하면 부정사용죄와 별도로 절도죄가 되어 실체적 경합이 돼요(95도997). 갈취한 카드처럼 하자 있는 승낙이 있으면 포괄해 공갈죄 하나가 돼요.", "src": "신광은 형법 필기 사진 (2026-12-17 수진 님)", "hit": ["포괄일죄", "현금인출", "계좌이체", "계좌로 돈을 이체", "컴퓨터등사용사기", "현금자동지급기", "카드가맹점"]},
    {"id": "mnadd-crim-223", "s": "crim", "k": "타·물·위·보·횡·위험", "t": "횡령죄 성립요건 6가지", "m": "타(인) 자기소유 X · 공동소유·1인회사·위탁매매 O(타인소유로 봄) / 물(재물) 권리 X · 주식 X · 주권 O / 위(탁) 신의칙 O(착오송금 등) · 보호가치 필요 / 보(관) 자기점유·예금 O · 부동산 등기는 유·단·자, 공동명의 X / 횡(령) 누구를 위하여 썼는지? / 위험 구체적 위험범 · 보호법익은 소유권 / cf. 배임 타·사·위·자·배·이·손·위험 — 물건 맡으면 횡령, 일 맡으면 배임", "d": "보호법익은 소유권이고, 침해범설과 위험범설이 대립하지만 판례는 위험범으로 봐요. 미수는 횡령·업무상횡령 O, 점유이탈물횡령 X이고 예비는 모두 X예요.", "src": "신광은 형법 필기 사진 (2026-12-17 수진 님 · IMG_5172) · 교재 사진 (2026-12-21)", "hit": ["위탁관계", "보관자", "타인의 재물", "불법원인급여", "공동소유"]},
    {"id": "mnadd-crim-224", "s": "crim", "k": "유 · 단 · 자", "t": "부동산 횡령죄 — 보관자 등기 요건", "m": "유효 · 단독 · 자기명의 등기여야 횡령죄 성립 (공동명의 X)", "d": "부동산을 보관하는 자라 하려면 유효한 단독 자기명의 등기가 있어야 해요. 공동명의 등기는 단독으로 처분할 수 없어 횡령죄 보관자가 아니에요.", "src": "신광은 형법 필기 사진 (2026-12-17 수진 님 · IMG_5172)", "hit": ["공동명의", "단독명의", "명의수탁자", "유효등기"]},
    {"id": "mnadd-crim-225", "s": "crim", "k": "타·사·위·자·배·이·손·위험", "t": "배임죄 성립요건 — 타사위자배이손위험", "m": "타(인) 자기사무 X · 같이 하는 사무(등기이전) O · 법인 대신(대표이사) O / 사(무) 본질적·핵심적 사무 O · 부수적 사무 X(담보) / 위(탁) 신의칙 O · 사실상 O · 보호가치 필요 / 자 공무원 O · 보조기관 O / 배(임)·이(익) 누구를 위하여 — 자기·제3자 이익 / 손(해)·위(험) 손해 발생 위험만 있으면 O · 구체적 위험범 / cf. 횡령 타·물·위·보·횡·위험 — 물건 맡으면 횡령, 일 맡으면 배임", "d": "★담보는 배임이 아니다 [No 담배] 채무자의 담보 의무는 자기 급부의무라 타인 사무가 아니에요. 반대로 부동산 중도금을 받은 뒤 제3자에게 처분하면 배임 O. 약속이행은 자기사무이므로 약속불이행은 배임죄가 될 수 없어요. 미수범도 처벌돼요(§359).", "src": "신광은 형법 필기 사진 (2026-12-21 수진 님)", "hit": ["배임죄", "타인의 사무", "담보", "중도금", "보조기관", "구체적 위험범", "부수적"]},
    {"id": "mnadd-crim-226", "s": "crim", "k": "타인 같대", "t": "배임죄 타인의 사무 — 같이 하거나 대신하는 거", "m": "타인 행위자 이외 자연인·법인·법인격 없는 단체 / 같 같이 하는 거 — 타인 재산 보전행위에 협력 / 대 대신하는 거 — 타인 재산관리 사무 대행 / 자기 사무면 타인을 위해 처리해도 X", "d": "가맹점 관리대행 대표이사가 임무를 어겨 가맹점을 경쟁업체로 전환하면 업무상배임 O(2010도3532). 1인 주주·대주주도 회사와 별개 법인격이라 회사에 손해 주는 임무위배면 배임 O(2008도4085).", "src": "신광은 형법 필기 사진 (2026-12-21 수진 님)", "hit": ["타인의 사무", "대행", "협력하는", "1인 주주", "가맹점", "법인격 없는 단체"]},
    {"id": "mnadd-pol-224", "s": "pol", "k": "삼 개월·일 개월", "t": "스토킹 잠정조치 기간", "m": "접근금지·전기통신 접근금지·전자장치 부착 3개월(두 번 연장, 각 3개월) / 유치 1개월(연장 X)", "d": "잠정조치 중 유치만 1개월이고 연장도 안 돼요. 접근금지 계열(2·3·3의2호)은 3개월이고 두 차례만 각 3개월 범위에서 연장할 수 있어요(최대 9개월). 긴급응급조치는 1개월 이내예요.", "src": "스토킹처벌법 §9 · 직접 만든 두문자", "hit": ["스토킹", "잠정조치"]},
    {"id": "mnadd-pol-225", "s": "pol", "k": "코드 영이 최우선", "t": "112 신고 코드 분류", "m": "코드0(최우선) → 코드1(긴급) → 코드2 → 코드3 → 코드4(출동 없이 종결·통보)", "d": "생명·신체에 대한 잠재적 위험이 있는 신고는 최우선 코드로 분류해요. 코드4는 출동 없이 자체 종결하거나 관계 기관에 통보하는 유형이라는 점을 기억하세요.", "src": "112신고 처리 규칙 · 직접 만든 두문자", "hit": ["112"]},
    {"id": "mnadd-pol-226", "s": "pol", "k": "십 분·오 분, 삼 회·이 회", "t": "집회 확성기 소음 측정", "m": "등가소음도 10분(주거·학교·병원·도서관 5분) / 최고소음도 초과 3회(주거지역 등 2회)", "d": "일반 지역은 10분 측정에 3회 초과, 주거지역·학교·종합병원·공공도서관은 5분 측정에 2회 초과면 기준 위반이에요. 시간과 횟수를 세트로 외우세요.", "src": "집시법 시행령 별표 2 · 직접 만든 두문자", "hit": ["소음", "확성기"]},
    {"id": "mnadd-pol-227", "s": "pol", "k": "십사 일", "t": "이해충돌방지법 신고 기간", "m": "금전 차용·부동산 거래 등 사전 안 날부터 14일 이내 서면 신고", "d": "이해충돌방지법의 신고 기간은 대부분 14일이에요. 고위공직자 민간활동 내역은 임용일부터 30일 이내라는 점만 따로 구분하면 됩니다.", "src": "이해충돌방지법 §5·§6 · 직접 만든 두문자", "hit": ["이해충돌", "신고하여야"]},
    {"id": "mnadd-pol-228", "s": "pol", "k": "60(+20) · 10 · 30", "t": "경찰 손실보상 결정·통지·지급 기간", "m": "청구서 받은 날부터 60일 이내 결정(+20일 연장) / 결정일부터 10일 이내 통지 / 지급 결정일부터 30일 이내 지급", "d": "2025년 개정 시행령 기준이에요. 결정은 60일(20일 연장 1회), 통지는 10일, 실제 입금(지급)은 30일이에요.", "src": "경찰관 직무집행법 시행령 §10 · 직접 만든 두문자", "hit": ["손실보상 지급", "보상금 지급"]},
    {"id": "mnpr-cri-001", "s": "cri", "k": "자합 / 실결", "t": "고전주의 vs 실증주의", "m": "고전=자유의지·합리적 존재·응보·억제 / 실증=결정론·범죄자 특성·개별 처우", "d": "고전은 '형법·형사사법 운영'에, 실증은 '개별 범죄인'에 초점. 둘을 바꿔 놓는 게 단골.", "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리", "hit": ["고전주의학파"]},
    {"id": "mnpr-cri-002", "s": "cri", "k": "롬 · 페 · 가", "t": "이탈리아 실증학파 3인", "m": "롬브로조(생래적 범죄인) · 페리(범죄포화) · 가로팔로(자연범)", "d": "이탈리아 학파는 범죄인 인류학에서 출발. 페리는 사회적 요소를 가장 중시했고 교화 가능성을 인정했다.", "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리", "hit": ["이탈리아학파"]},
    {"id": "mnpr-cri-003", "s": "cri", "k": "리스트 = 목적형", "t": "리스트의 목적형 사상", "m": "형벌은 범죄인의 위험성에 맞춘 목적적·교육적 처분", "d": "'응보'가 아니라 '목적'이 핵심. 범죄인을 개선가능·불가능으로 나눠 처우를 달리한다.", "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리", "hit": ["리스트"]},
    {"id": "mnpr-cri-004", "s": "cri", "k": "뒤르 = 아노미·통합", "t": "뒤르켐의 아노미 이론", "m": "사회적 통합력 저하 → 아노미 → 자살·일탈", "d": "범죄를 사회의 정상적 현상으로 봄. 형벌은 사회 발전에 따라 응보적→복원적으로 간다는 주장은 틀린 것.", "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리", "hit": ["뒤르켐", "뒤르껭"]},
    {"id": "mnpr-cri-005", "s": "cri", "k": "타르 = 모방 3법칙", "t": "타르드의 모방의 법칙", "m": "접촉·모방 → 사회학습. 모방은 내적→외적, 열등→우월, 이전→신규 순", "d": "범죄는 사회적 학습의 산물. '생래적 소질 때문'이라고 하면 타르드가 아니다.", "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리", "hit": ["타르드", "따르드"]},
    {"id": "mnpr-cri-006", "s": "cri", "k": "아샤 = 4유형", "t": "아샤펜부르크의 범죄인 분류", "m": "우발적 · 정서적 · 이기적 · 습벽적(상습)", "d": "'직업적'·'생래적'은 롬브로조·페리 쪽 분류라 아샤펜부르크에 넣으면 오답.", "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리", "hit": ["아샤펜부르크"]},
    {"id": "mnpr-cri-007", "s": "cri", "k": "크레취=독일 / 셀던=미국", "t": "체형이론 두 사람", "m": "크레취머(독일)=세장형·투사형·비만형 / 셀던(미국)=내배엽·중배엽·외배엽", "d": "이름·나라·체형 명칭을 서로 바꿔 낸다. 크레취머의 투사형(근육질)은 셀던의 중배엽과 같은 자리에 놓여 함정이 된다. 범죄 다발은 셀던 중배엽.", "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리", "hit": ["크레취머"]},
    {"id": "mnpr-cri-008", "s": "cri", "k": "생부>양부", "t": "허칭스·메드닉 입양아 연구", "m": "생부·양부 모두 범죄자 > 생부만 > 양부만 > 둘 다 비범죄자", "d": "'양부만 범죄자일 때 가장 높다'고 뒤집으면 오답. 유전(생부)의 영향을 보여 준 연구.", "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리", "hit": ["허칭스"]},
    {"id": "mnpr-cri-009", "s": "cri", "k": "지·성·정", "t": "심리학적 원인론 3요소 — 지능·성격·정서", "m": "지능 · 성격 · 정서", "d": "심리학적 원인론은 지능·성격·정서 같은 개인 내부의 특성에서 범죄 원인을 찾는다. 감각·의지는 심리학 일반의 3요소라 이 자리에 넣으면 오답.", "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리", "hit": ["심리학적 원인론", "프로이트"]},
    {"id": "mnpr-cri-010", "s": "cri", "k": "프로이드 = 이·에·슈", "t": "프로이트의 정신분석", "m": "이드(본능·무의식) · 에고(현실) · 슈퍼에고(양심)", "d": "이드는 쾌락 원칙, 에고는 현실 원칙, 슈퍼에고는 도덕 원칙. 자아·초자아로 표기한 교재도 있지만 같은 말이고, 슈퍼에고를 '본능'으로 바꾸면 오답.", "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리", "hit": ["정신분석"]},
    {"id": "mnpr-cri-011", "s": "cri", "k": "아이젠크 = 3차원", "t": "아이젠크의 성격이론", "m": "정신병적 성향 · 외향성 · 신경증적 성향", "d": "범죄자는 외향성·신경증 성향이 높다고 봄. IQ는 범죄와 큰 관련이 없다고 주장.", "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리", "hit": ["아이젠크"]},
    {"id": "mnpr-cri-012", "s": "cri", "k": "차접 = 빈기우강", "t": "차별적 접촉이론 (서덜랜드)", "m": "빈도 · 기간 · 우선성 · 강도로 학습량이 결정", "d": "범죄는 친밀한 집단과의 상호작용에서 학습. 매체의 영향은 작다고 봄.", "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리", "hit": ["차별적 접촉"]},
    {"id": "mnpr-cri-013", "s": "cri", "k": "머튼 = 동혁의도반", "t": "머튼의 긴장이론", "m": "동조 · 혁신 · 의례 · 도피 · 반항", "d": "혁신형=목표는 인정, 수단은 거부. '하위계층의 좌절'을 사회구조에서 설명.", "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리", "hit": ["머튼"]},
    {"id": "mnpr-cri-014", "s": "cri", "k": "허쉬 = 애·전·참·신", "t": "허시의 사회유대 4요소", "m": "애착 · 전념 · 참여 · 신념", "d": "유대가 약하면 비행. 애착·전념·참여·신념 네 요소를 서로 바꿔 내는 문제가 많다.", "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리", "hit": ["사회유대"]},
    {"id": "mnpr-cri-015", "s": "cri", "k": "낙인 = 1원2결", "t": "낙인이론 (베커·레머트)", "m": "1원2결 — 1차는 원인 무관, 2차는 낙인 결과 / 베커 = 순차적 모델", "d": "낙인은 사회의 반응이 범죄자를 만든다는 관점. 레머트는 1차·2차 이탈을 구분하고(2차가 낙인 뒤), 베커는 순차적 모델.", "src": "직접 만든 두문자 · 박상민 범죄학 내용 정리", "hit": ["낙인이론"]},
    {"id": "mnpr-crim-001", "s": "crim", "k": "진 · 분", "t": "사람의 시기(始期)", "m": "진통설·분만개시설 — 규칙적인 진통을 동반해 분만이 개시된 때", "d": "제왕절개는 의학적 가능성·규범적 필요성을 사후에 판단해 사람의 시기로 삼지 않는다(2005도3832). 제왕절개도 분만(수술)이 개시된 때가 기준.", "src": "직접 만든 두문자 · 신광은 형사법 각론 정리", "hit": ["사람의 시기", "제왕절개"]},
    {"id": "mnpr-crim-002", "s": "crim", "k": "살인 고의 = 예견이면 족", "t": "살인죄의 고의", "m": "목적·계획적 의도 필요 없음 · 사망 결과의 예견(인식)이면 충분 · 미필적 고의도 인정", "d": "'반드시 살해의 목적이나 계획이 있어야 한다'는 지문은 틀린 것. 불확정적(미필적) 예견이어도 살인의 범의가 인정된다.", "src": "직접 만든 두문자 · 신광은 형사법 각론 정리", "hit": ["살인죄에 있어 고의", "살인의 범의"]},
    {"id": "mnpr-crim-003", "s": "crim", "k": "예 · 음", "t": "살인예비·음모", "m": "예비=객관적 준비행위 / 음모=2인 이상의 범행 의사 합치", "d": "공범 사이에 범행을 모의했다는 사실만으로는 부족하고, 목적 달성에 실질적으로 기여하는 객관적 준비행위가 있어야 예비가 된다.", "src": "직접 만든 두문자 · 신광은 형사법 각론 정리", "hit": ["살인예비", "음모"]},
    {"id": "mnpr-crim-004", "s": "crim", "k": "촉승 = 진지한 청탁", "t": "촉탁·승낙에 의한 살인", "m": "위계·위력이 아닌 진지한 청탁·승낙 + 살해", "d": "피해자의 승낙이 있어도 생명은 처분할 수 없어 위법. 다만 형을 감경한다. 승낙이 없거나 무효면 보통살인죄.", "src": "직접 만든 두문자 · 신광은 형사법 각론 정리", "hit": ["촉탁", "승낙살인"]},
    {"id": "mnpr-crim-005", "s": "crim", "k": "교 = 결의 / 방 = 촉진", "t": "자살교사·자살방조", "m": "교사=자살 결의를 일으킴 / 방조=이미 생긴 결의를 촉진", "d": "자살을 결의한 사람에게 방법만 알려 준 것은 방조. 결의를 새로 일으켰으면 교사다.", "src": "직접 만든 두문자 · 신광은 형사법 각론 정리", "hit": ["자살교사", "자살방조"]},
    {"id": "mnpr-crim-006", "s": "crim", "k": "상해 = 생리기능 침해", "t": "상해와 폭행의 구별", "m": "상해=생리적 기능의 훼손 / 폭행=생리기능 침해 없이 유형력을 행사", "d": "때려서 멍이 들어도 생리기능 침해가 없으면 폭행. 상해에는 생리기능 침해가 있어야 한다.", "src": "직접 만든 두문자 · 신광은 형사법 각론 정리", "hit": ["상해죄", "폭행죄"]},
    {"id": "mnpr-crim-007", "s": "crim", "k": "순간폭행 + 예견", "t": "폭행치사죄", "m": "폭행 + 사망 + 인과관계 + 예견가능성", "d": "싸움 과정의 순간적 폭행으로 사망하면 폭행치사. 살인의 고의가 없으면 살인죄가 아니다.", "src": "직접 만든 두문자 · 신광은 형사법 각론 정리", "hit": ["폭행치사"]},
    {"id": "mnpr-crim-008", "s": "crim", "k": "강간 최협의 · 추행 폐기", "t": "강간 vs 강제추행 — 폭행·협박의 정도", "m": "강간: 항거를 불가능하게 하거나 현저히 곤란하게 할 정도 / 강제추행: 불법한 유형력 행사·공포심을 일으킬 해악 고지면 충분 (2023 전합)", "d": "대법원 2023.9.21. 2018도13877 전원합의체가 ‘항거 곤란’ 요건을 폐기한 건 강제추행죄예요. 강간죄는 그대로라서 ‘강간죄도 항거 곤란 요건이 폐기됐다’는 지문은 X.", "src": "직접 만든 두문자 · 신광은 형사법 각론 정리", "hit": ["강간죄", "항거"]},
    {"id": "mnpr-crim-009", "s": "crim", "k": "미수여도 치상은 기수", "t": "강간치상죄", "m": "강간이 미수여도 과정의 폭행으로 상해가 생기면 강간치상 기수", "d": "'강간 미수 + 과실치상 상상적 경합'으로 만들면 함정. 중지미수·장애미수를 가리지 않는다.", "src": "직접 만든 두문자 · 신광은 형사법 각론 정리", "hit": ["강간치상"]},
    {"id": "mnpr-crim-010", "s": "crim", "k": "13세 미만", "t": "미성년자 의제강간", "m": "13세 미만이면 폭행·협박 없이도 강간죄 성립", "d": "13세 이상 16세 미만 사람에게 19세 이상인 자가 간음·추행하면 폭행·협박·위계가 없어도 처벌해요(§305②, 2020.5.19. 신설). ‘위계·위력이 있어야 한다’는 지문은 X.", "src": "직접 만든 두문자 · 신광은 형사법 각론 정리", "hit": ["의제강간", "13세"]},
    {"id": "mnpr-crim-011", "s": "crim", "k": "공연성 + 특정성", "t": "명예훼손죄의 성립 요건", "m": "공연성(불특정·다수에게 전파 가능) + 특정성 + 사실의 적시", "d": "전파 가능성만 있으면 공연성 인정. 상대방이 듣고 있어도 전파 가능성이 없으면 공연성 X.", "src": "직접 만든 두문자 · 신광은 형사법 각론 정리", "hit": ["명예훼손죄"]},
    {"id": "mnpr-crim-012", "s": "crim", "k": "모욕 = 경멸적 표현", "t": "모욕죄", "m": "사실을 적시하지 않고 경멸적 감정을 표현", "d": "구체적 사실을 적시하지 않고 추상적 판단·경멸적 감정을 표현하면 모욕죄, 사실을 적시해 사회적 평가를 떨어뜨리면 명예훼손죄. 둘 다 공연성이 필요해요.", "src": "직접 만든 두문자 · 신광은 형사법 각론 정리", "hit": ["모욕죄"]},
    {"id": "mnpr-crim-013", "s": "crim", "k": "비방 목적", "t": "출판물에 의한 명예훼손", "m": "출판물·방송 등으로 사실을 적시 + 비방할 목적", "d": "비방 목적은 출판물 명예훼손(§309)의 요건이에요. §310 위법성 조각(진실 + 공공의 이익)은 §307① 사실적시 명예훼손에만 적용되고, 비방 목적이 있는 출판물 명예훼손에는 적용되지 않아요.", "src": "직접 만든 두문자 · 신광은 형사법 각론 정리", "hit": ["출판물", "비방"]},
    {"id": "mnpr-crim-014", "s": "crim", "k": "공익 + 진실", "t": "명예훼손 위법성 조각", "m": "진실한 사실 + 오로지 공공의 이익 (형법 §310)", "d": "§310은 §307① 사실적시 명예훼손에만 적용돼요. 허위사실 명예훼손(§307②)·출판물 명예훼손(§309)에는 적용 X. 공공의 이익이 주된 동기면 사적 이익이 조금 섞여도 돼요.", "src": "직접 만든 두문자 · 신광은 형사법 각론 정리", "hit": ["공공의 이익", "위법성이 조각"]},
    {"id": "mnpr-crim-015", "s": "crim", "k": "사실상 평온", "t": "주거침입죄의 보호법익", "m": "거주·간수할 법률상 권한이 아니라 사실상의 평온", "d": "권한이 없어도 평온은 보호된다. 공동주택의 엘리베이터·계단·복도도 주거에 포함.", "src": "직접 만든 두문자 · 신광은 형사법 각론 정리", "hit": ["주거침입"]},
    {"id": "mnpr-crim-016", "s": "crim", "k": "점유 침탈", "t": "절도죄", "m": "타인이 점유하는 재물을 점유자의 의사에 반해 자기 점유로 옮김", "d": "절도는 점유 침탈, 횡령은 보관물의 불법영득, 사기는 처분행위 필요. 셋을 바꿔 내는 게 단골.", "src": "직접 만든 두문자 · 신광은 형사법 각론 정리", "hit": ["절도죄"]},
    {"id": "mnpr-crim-017", "s": "crim", "k": "반항 억압", "t": "강도죄", "m": "폭행·협박으로 반항을 억압한 뒤 재물 탈취·이득", "d": "폭행·협박이 반항을 억압할 정도가 아니면 강도가 아니에요(재물을 받았다면 공갈이 문제). 준강도는 절도범(미수 포함)이 탈환 항거·체포 면탈·죄적 인멸을 위해 폭행·협박한 경우.", "src": "직접 만든 두문자 · 신광은 형사법 각론 정리", "hit": ["강도죄"]},
    {"id": "mnpr-crim-018", "s": "crim", "k": "절도 기수·미수 → 준강도 기수·미수", "t": "준강도죄", "m": "절도범이 재물 탈환 항거·체포 면탈·죄적 인멸 목적으로 폭행·협박 (절도 미수범도 주체)", "d": "절도 미수 상태에서 폭행·협박해도 준강도는 성립하고, 그때는 준강도 ‘미수’예요. 준강도의 기수·미수는 폭행·협박이 아니라 절도(재물 취득)의 기수·미수로 가른다(대법원 2004.11.18. 2004도5074 전원합의체).", "src": "직접 만든 두문자 · 신광은 형사법 각론 정리", "hit": ["준강도"]},
    {"id": "mnpr-crim-019", "s": "crim", "k": "보관물 + 불법영득", "t": "횡령죄", "m": "보관하고 있는 타인의 재물을 불법영득의사로 처분", "d": "보관 자체가 위탁관계에서 생겨야 한다. 점유가 없으면 횡령이 아니라 절도.", "src": "직접 만든 두문자 · 신광은 형사법 각론 정리", "hit": ["횡령죄", "보관물", "불법영득", "점유이탈물", "횡령죄가 성립", "업무상 횡령"]},
    {"id": "mnpr-crim-020", "s": "crim", "k": "임무위배 + 손해", "t": "배임죄", "m": "타인의 사무를 처리하는 자가 임무에 위배해 재산상 손해", "d": "배임은 재산상 손해(또는 손해 위험)까지 필요. '이득'만 보고 성립을 판단하면 함정.", "src": "직접 만든 두문자 · 신광은 형사법 각론 정리", "hit": ["배임죄"]},
    {"id": "mnpr-crim-021", "s": "crim", "k": "기 · 착 · 처 · 이 · 인", "t": "사기죄 성립 5요소", "m": "기망 → 착오 → 처분행위 → 재산상 이익 → 인과관계", "d": "다섯 고리가 다 이어져야 성립. 하나라도 끊기면(예: 대표자가 기망을 알고 있었다) 사기죄가 안 된다.", "src": "직접 만든 두문자 · 신광은 형사법 각론 정리", "hit": ["사기죄", "기망"]},
    {"id": "mnpr-crim-022", "s": "crim", "k": "공포심 + 처분", "t": "공갈죄", "m": "폭행·협박으로 공포심을 일으켜 재물·이익을 교부받음", "d": "공갈은 처분행위(피해자의 임의적 교부)가 필요. 협박만 있고 교부가 없으면 협박죄.", "src": "직접 만든 두문자 · 신광은 형사법 각론 정리", "hit": ["공갈죄"]},
    {"id": "mnpr-crim-023", "s": "crim", "k": "권 · 절 · 사 · 공 · 횡 · 배 · 장", "t": "친족상도례가 적용되는 죄", "m": "권리행사방해 · 절도 · 사기 · 공갈 · 횡령 · 배임 · 장물 (강도·손괴는 X)", "d": "근거는 ‘친족간의 범행’ 규정(§328)이고 §344(절도)·§354(사기·공갈)·§361(횡령·배임)·§365(장물)가 준용해요. 강도·손괴는 빠져 있다는 게 단골 함정이에요(‘손괴’를 넣은 지문은 X). ⚖️ 2025.12 형법 개정: 헌재 2024.6.27. 2020헌마468 헌법불합치에 따라 ‘형을 면제한다’가 없어지고 친족 간 재산범죄는 모두 고소가 있어야 공소제기(친고죄)로 바뀌었어요. 특경법으로 가중된 사기에도 적용되고, 피기망자와 피해자가 다르면 피해자와의 관계를 봐요.", "src": "직접 만든 두문자 · 신광은 형사법 각론 정리", "hit": ["친족상도례"]},
    {"id": "mnpr-crim-024", "s": "crim", "k": "위계 = 사람 속이기", "t": "업무방해죄의 위계·위력", "m": "위계=담당자를 오인·착오에 빠뜨림 / 위력=사람의 자유의사를 제압할 만한 세력", "d": "업무방해는 결과 발생이나 업무 중단까지 필요 없고 방해될 위험만 있으면 족하다. 정당한 파업은 위력이 아니다.", "src": "직접 만든 두문자 · 신광은 형사법 각론 정리", "hit": ["업무방해"]},
    {"id": "mnpr-crim-025", "s": "crim", "k": "308의2", "t": "위법수집증거배제법칙 근거", "m": "형사소송법 §308의2 — 적법절차 위반이면 증거능력 부정", "d": "'명문 규정이 없다'는 지문은 틀린 것. 2007년 개정으로 명문이 생겼다.", "src": "직접 만든 두문자 · 신광은 형사소송법 정리", "hit": ["위법수집증거"]},
    {"id": "mnpr-crim-026", "s": "crim", "k": "원진술자 반대신문", "t": "전문법칙", "m": "전문증거는 원칙적으로 증거능력 없음(원진술자의 반대신문권 보장)", "d": "전문법칙의 예외(§311~§316)에 해당해야 증거능력이 생긴다.", "src": "직접 만든 두문자 · 신광은 형사소송법 정리", "hit": ["전문법칙", "전문증거"]},
    {"id": "mnpr-crim-027", "s": "crim", "k": "허위개입 X + 신빙 담보", "t": "특신상태", "m": "허위 개입의 여지가 없고 신빙성·임의성을 담보할 외부적 정황 → 증거능력 요건, 검사가 입증", "d": "특신상태를 증명력 문제로 보거나 입증책임을 피고인에게 돌리면 함정.", "src": "직접 만든 두문자 · 신광은 형사소송법 정리", "hit": ["특신상태"]},
    {"id": "mnpr-crim-028", "s": "crim", "k": "진술불능 + 특신", "t": "제314조", "m": "전문증거의 예외 — 원진술자가 사망·질병·출국 등으로 진술할 수 없고 특신상태이면 증거능력", "d": "314조는 '진술할 수 없음'이 요건. 단순히 법정에 안 나오면 해당하지 않는다.", "src": "직접 만든 두문자 · 신광은 형사소송법 정리", "hit": ["314조"]},
    {"id": "mnpr-crim-029", "s": "crim", "k": "공판조서 = 자유심증", "t": "공판조서의 증명력", "m": "공판조서는 증거능력은 인정되고 증명력은 법관의 자유심증", "d": "공판조서에 기재된 진술의 증명력은 자유심증. '절대적 증명력'이라고 하면 오답.", "src": "직접 만든 두문자 · 신광은 형사소송법 정리", "hit": ["공판조서"]},
    {"id": "mnpr-crim-030", "s": "crim", "k": "증거능력 O + 자유심증", "t": "자유심증주의", "m": "증거능력 있는 증거만으로 사실인정, 증명력은 법관의 자유심증", "d": "자유심증에도 증거능력이라는 울타리가 있다. 위법수집증거는 판단 대상이 아니다.", "src": "직접 만든 두문자 · 신광은 형사소송법 정리", "hit": ["자유심증"]},
    {"id": "mnpr-crim-031", "s": "crim", "k": "검사가 입증", "t": "거증책임", "m": "범죄사실의 증명은 검사가 합리적 의심을 배제할 정도로", "d": "피고인에게 거증책임을 지우면 무죄추정 위반.", "src": "직접 만든 두문자 · 신광은 형사소송법 정리", "hit": ["거증책임"]},
    {"id": "mnpr-crim-032", "s": "crim", "k": "§184 증거보전", "t": "증거보전", "m": "미리 증거를 보전해 두는 절차 — 검사·피고인·피의자·변호인이 제1회 공판기일 전에 청구", "d": "보전된 증거도 증거능력 요건은 따로 갖춰야 해요. 청구 기각 결정에는 3일 이내 항고할 수 있어요.", "src": "직접 만든 두문자 · 신광은 형사소송법 정리", "hit": ["증거보전"]},
  ];
  var MN_SUB = { crim: '형사법 · 신광은', pol: '경찰학 · 장정훈', cri: '범죄학 · 박상민' };
  var MN = { f: 'all', edit: '', form: false, scope: 'progress', hide: false, shown: {} };
  try { MN.hide = localStorage.getItem('police-mn-hide') === '1'; } catch (e) { MN.hide = false; }
  /* 🛠 2026-12-06 법령·판례 대조로 바로잡은 두문자 (인수인계서 '두문자 정정표' 참고)
     · 값 1: 내용이 틀렸던 카드 → 예전에 '외웠음'을 눌렀어도 한 번 풀어서 다시 외우게 한다
     · 값 0: 설명만 다듬은 카드 → 표시만 */
  var MN_FIXED = {
    'mnadd-crim-203': 1, 'mnpr-crim-023': 1, 'mnadd-pol-218': 1, 'mnpr-crim-018': 1, 'mnpr-crim-008': 1,
    'mnpr-crim-010': 1, 'mnadd-crim-206': 1, 'mnadd-pol-213': 1, 'mnadd-pol-224': 1, 'mn-pol-5': 1,
    'mn-pol-6': 1, 'mn-pol-7': 1, 'mnpr-crim-013': 1, 'mnpr-crim-014': 1, 'mnadd-crim-216': 1, 'mnadd-crim-218': 1,
    'mnpr-crim-012': 0, 'mnpr-crim-017': 0, 'mnpr-crim-032': 0
  };
  function escA(s) { return esc(s).replace(/"/g, '&quot;'); }
  function mnState() {
    if (!S.mn || typeof S.mn !== 'object') S.mn = { done: {}, edit: {}, add: [], del: {} };
    if (!S.mn.done) S.mn.done = {};
    if (!S.mn.edit) S.mn.edit = {};
    if (!S.mn.del) S.mn.del = {};
    if (!Array.isArray(S.mn.add)) S.mn.add = [];
    if (!S.mn.fx1206 && MN_FIXED) {   /* 앱 시작 직후(아래 MN_FIXED 줄보다 먼저) 불리면 다음 호출 때 한다 */
      Object.keys(MN_FIXED).forEach(function (id) { if (MN_FIXED[id] && S.mn.done[id]) delete S.mn.done[id]; });
      S.mn.fx1206 = 1;
      save();   /* 한 번만 도는 정리라 바로 저장 (예전엔 계획표가 매번 저장해 줘서 우연히 저장됐다) */
    }
    return S.mn;
  }
  function mnList() {
    var st = mnState();
    var out = [];
    MN_SEED.forEach(function (b) {
      if (st.del[b.id]) return;
      var e = st.edit[b.id] || {};
      out.push({
        id: b.id, s: b.s, hit: b.hit, custom: false,
        k: e.k != null ? e.k : b.k, t: e.t != null ? e.t : b.t,
        m: e.m != null ? e.m : b.m, d: e.d != null ? e.d : b.d,
        src: e.src || b.src
      });
    });
    st.add.forEach(function (a) {
      out.push({ id: a.id, s: a.s, hit: [], custom: true, at: a.at || 0,
        k: a.k, t: a.t, m: a.m || '', d: a.d || '', src: a.src || '직접 추가' });
    });
    return out;
  }
  /* 카드별 제외 조건 — 이 낱말이 지문에 있으면 그 카드는 그 문제의 답이 아니다 (2026-12-10)
     · mnpr-crim-008(강간 vs 강제추행의 폭행·협박 정도)는 '실행의 착수'를 묻는 문항의 답이 아니다 */
  var MN_NO = {
    'mnpr-crim-008': /실행의\s*착수|착수의\s*시점|착수\s*시점/,
    /* 12/13 — 흔한 말이 겹쳐 다른 주제 문항에 붙던 카드 */
    'mn-crim-3': /보강증거|자백/,                 /* 객관적 구성요건 요소 ≠ 자백 보강증거 */
    'mnpr-crim-032': /증거보전을\s*위하여/,        /* '증거보전을 위하여 녹음' ≠ §184 증거보전 절차 */
    'mnadd-pol-203': /재심사|청문/,              /* 행정심판 숫자 ≠ 처분의 재심사·청문 */
    'mnadd-pol-215': /재심사|청문/,              /* 「행정심판법」 기간도 같은 이유 */
    /* 12/17 — 증거법 문항의 '신용카드 사용내역승인서'처럼 카드가 증거 목록에만 나오는 문항 */
    'mnadd-crim-221': /탄핵증거|증거능력|증거목록|증언/,
    'mnadd-crim-222': /탄핵증거|증거능력|증거목록|증언/,
    'mnpr-crim-019': /엄격한\s*증명|자유로운\s*증명|증거능력|보강증거|탄핵증거/,
    'mnadd-crim-222': /불법영득의사/          /* 카드 자체의 불법영득의사가 쟁점이면 자기/남의 카드 구분 카드가 아니다 (cr20#05) */
  };
  /* 카드별 필요 조건 — 지문이나 정답 선지에 이 주제어가 없으면 그 카드는 붙이지 않는다 (12/13)
     '신고하여야'·'위법성이 조각'·'이의신청'·'인권존중'처럼 여러 법에 두루 나오는 말이나
     힌트에만 나온 말로 다른 법·다른 죄 문항에 붙는 것을 막는다 (남북교류·화약류 → 이해충돌방지법 카드 등) */
  var MN_NEED = {
    'mnadd-cri-201': /비행하위문화|지위좌절|반동형성/,
    'mnadd-cri-202': /비공리성|악의성|부정성|단기적\s*쾌락|집단자율성/,
    'mnadd-cri-204': /골드버그|5요인|초요인/,
    'mnadd-crim-226': /배임|타인의\s*사무/,   /* 타인 같대 카드도 배임 쟁점에만 (12/21) */
    'mnadd-crim-225': /배임|타인의\s*사무/,   /* 배임 두문자는 배임·타인사무 쟁점 문항에만 (12/21 수진 님) */
    'mnadd-pol-227': /이해충돌/,
    'mnpr-crim-014': /명예|사실\s*적시|비방|310조/,
    'mn-pol-107': /정보공개|비공개/,
    'mnadd-pol-214': /정보공개|비공개/,
    'mn-pol-117': /기본이념|인권존중주의|민주주의|법치주의|민주적|민주성|정치적\s*중립/,
    'mnadd-crim-212': /업무방해/,
    'mnpr-crim-024': /업무방해/,
    'mn-crim-4': /위증|무고/,
    'mn-pol-130': /경찰의\s*분류|비경찰화/,
    'mn-pol-3': /직무상\s*의무|국가공무원법|복종|친절|종교중립|법령준수/,
    'mnpr-crim-010': /의제강간|13세|16세|미성년자/,
    /* 12/17 — 신용카드·경합 카드가 카드라는 말만 있는 다른 주제(증거법의 신용카드 사용내역서 등)에 붙지 않게 */
    'mnadd-crim-220': /카드|위조행사|교통사고|법규위반/,
    'mnadd-crim-221': /신용카드|현금카드|직불카드|여신전문/,
    'mnadd-crim-222': /카드/,
    'mnpr-crim-019': /횡령/
  };
  /* 카드 종류 — 화면 배지로 구분한다 (초성·약어 / 문장 요약 / 공식·숫자) */
  function mnType(it) {
    var k = String((it && it.k) || ''), m = String((it && it.m) || ''), t = String((it && it.t) || '');
    if (/[0-9]/.test(k)) return 'num';
    var toks = k.split(/[·,\/→↔=+\s]+/).filter(Boolean);
    var letters = k.replace(/[\s·,\/→↔()=+]/g, '');
    var shortAll = toks.length && toks.every(function (x) { return x.replace(/[^가-힣A-Za-z]/g, '').length <= 3; });
    if (shortAll && letters.length <= 14) return 'abbr';
    if (m.length > 40 || t.length > 26 || letters.length > 14) return 'sum';
    return toks.length <= 1 && letters.length <= 6 ? 'abbr' : 'sum';
  }
  var MN_TYPE_LABEL = { abbr: '초성·약어', sum: '문장 요약', num: '공식·숫자' };
  /* 매칭 정보 — 맞은 낱말 수·가장 긴 낱말·지문에서 맞았는지
     2026-12-10: 해설 문장은 매칭에서 뺐다(해설에 스치는 말로 엉뚱한 카드가 붙었다).
     한 낱말만 스친 카드(4자 미만)는 붙이지 않는다 — 단, boot008의 '제왕절개'(5자) 같은 정상 카드는 살아남는다 */
  function mnHitInfo(it, q, scopeTxt) {
    var opt = (q && q.o && q.o[q.a] != null) ? String(q.o[q.a]) : '';
    var h = mnHitCore(it, q, scopeTxt, opt);
    return h;
  }
  function mnHitCore(it, q, scopeTxt, ansTxt) {
    if (!q || it.s !== q.s) return null;
    if (MN_NO[it.id] && MN_NO[it.id].test(String(q.q || '') + ' ' + String((q.o && q.o[q.a] != null) ? q.o[q.a] : ''))) return null;
    if (MN_NEED[it.id] && !MN_NEED[it.id].test(String(q.q || '') + ' ' + String((q.o && q.o[q.a] != null) ? q.o[q.a] : ''))) return null;
    /* 같은 '형사법' 안이라도 형법 카드를 형사소송법 문항에 붙이지 않는다 (2026-12-10 · IMG_4633 '십·이십·사십팔') */
    if (it.s === 'crim') {
      var cf = mnField(it), qf = qField(q);
      if (cf && qf && cf !== qf) return null;   /* 자료실(qf='')은 분야를 모르니 이 검사를 건너뛴다 */
    }
    var stem = String(q.q || '') + ' ' + ansTxt + ' ' + String(q.hint || '');
    var txt = scopeTxt ? String(scopeTxt) : stem;
    var n = 0, best = '', inStem = 0;
    (it.hit || []).forEach(function (h) {
      h = String(h || '');
      if (!h || txt.indexOf(h) < 0) return;
      n++;
      if (h.length > best.length) best = h;
      if (stem.indexOf(h) >= 0) inStem++;
    });
    var kk = String(it.k || '').replace(/\s/g, '');
    if (kk && txt.indexOf(kk) >= 0) { n++; if (kk.length > best.length) best = kk; inStem++; }
    if (!n) return null;
    var minLen = (q && q._minHit) || 4;   /* 자료실은 3자 낱말 하나(‘상해죄’)도 그 문제의 두문자인 경우가 있다 — v7.3.101 */
    if (!(n >= 2 || best.replace(/\s/g, '').length >= minLen)) return null;
    return { n: n, best: best, inStem: inStem };
  }
  /* 카드·문항의 분야 — 형사법 안에서도 '형법'과 '형사소송법'을 섞지 않는다 (2026-12-10)
     · 카드: t·src에 적힌 말로 가른다 ('형사소송법 정리' → proc, '형법 각론 정리' → law)
     · 문항: 단원·강좌 이름으로 가른다 (수사·공소·증거·공판 → proc, 그 밖에는 law) */
  function mnField(it) {
    var s = String(it.t || '') + ' ' + String(it.src || '');
    if (/형사소송법|형소법/.test(s)) return 'proc';
    if (/형법/.test(s)) return 'law';
    return '';
  }
  function qField(q) {
    if (q && q._field != null) return q._field;   /* 자료실 카드는 분야 정보를 넘긴다(없으면 '') — v7.3.101 */
    var u = '';
    try { u = qUnitName(q) || ''; } catch (e) { u = ''; }
    var c = COURSE[q.c] || {};
    var s = String(u) + ' ' + String(c.name || '');
    if (/형사소송|수사|공소제기|증거|공판|상소|강제처분|압수|압수·수색|영장|피의자|변호인/.test(s)) return 'proc';
    return 'law';
  }
  function mnScore(it, q, scopeTxt) {
    var h = mnHitInfo(it, q, scopeTxt);
    if (!h) return -1;
    return h.n * 10 + h.inStem * 6 + h.best.replace(/\s/g, '').length;
  }
  function mnMatchesQ(it, q, scopeTxt) {
    /* 수진 님 피드백: 오답 선지 설명에 스친 단어 때문에 엉뚱한 두문자가 붙지 않게
       문제 지문(q.q), 정답 선지, 힌트에서만 매칭한다.
       1줄 OX 회독(4지선다 파생)은 현재 선지(scopeTxt) 안에서만 매칭한다. */
    return !!mnHitInfo(it, q, scopeTxt);
  }
  /* 같은 두문자를 두 카드가 같이 갖고 있으면(예: 사기 5요소가 mnadd·mnpr 양쪽에 있음)
     한 문제에 같은 두문자가 두 번 뜨지 않게 첫 카드만 남긴다 (수진 님 12/06 두문자 전수 점검) */
  function mnKey(it) {
    var k = String(it.k || '');
    var parts = k.split('=');
    if (parts.length > 1) k = parts[parts.length - 1];
    return k.replace(/[\s·,\/→↔()]/g, '');
  }
  function mnDedupe(list) {
    var seen = {};
    return list.filter(function (it) {
      var k = mnKey(it);
      if (!k || seen[k]) return !k;
      seen[k] = 1;
      return true;
    });
  }
  function mnFor(q, scopeTxt) {
    if (!q || String(q.s) === 'gtelp') return [];
    var no = (S.mnNo && typeof S.mnNo === 'object') ? S.mnNo : {};
    var cands = mnDedupe(mnList().filter(function (it) {
      if (no[q.i + '|' + it.id]) return false;      /* '이 카드 안 맞아요'로 숨긴 카드 */
      return mnMatchesQ(it, q, scopeTxt);
    }));
    /* 한 문항에 한 장만 — 둘이면 읽을 것이 두 배가 되고 둘 중 하나는 쟁점이 아니다 (12/10) */
    if (cands.length > 1) cands.sort(function (a, b) { return mnScore(b, q, scopeTxt) - mnScore(a, q, scopeTxt); });
    return cands.slice(0, 1);
  }
  /* '이 카드 안 맞아요' — 이 문항에서 그 카드를 다시 띄우지 않는다 (기기에 저장, 2026-12-10)
     카드 매칭은 결국 낱말 대조라서 사람이 한 번 손보는 것이 가장 정확하다 */
  function bindMnNo(rootEl, q) {
    if (!rootEl || !rootEl.querySelector || !q) return;
    var b = rootEl.querySelector('.fb-mn-no');
    if (!b) return;
    b.onclick = function () {
      var id = b.getAttribute('data-mnno');
      if (!id) return;
      if (!S.mnNo || typeof S.mnNo !== 'object') S.mnNo = {};
      S.mnNo[q.i + '|' + id] = 1;
      save();
      var box = b.closest('.fb-mn');
      if (box) { box.classList.add('gone'); setTimeout(function () { if (box.parentNode) box.parentNode.removeChild(box); }, 160); }
      toast('이 문제에서는 이 카드를 안 띄울게요');
      sfx('tap');
    };
  }
  function mnProgressItems(all) {
    if (S.subj === 'gtelp') return [];
    var sp = subjectPool(S.subj);
    var pool = sp.pool || [];
    return all.filter(function (it) {
      if (it.s !== S.subj) return false;
      if (it.custom) return true;
      for (var i = 0; i < pool.length; i++) {
        if (mnMatchesQ(it, pool[i])) return true;
      }
      return false;
    });
  }
  function mnCardHtml(it, done) {
    if (MN.edit === it.id) {
      return '<article class="mn-card editing">' +
        '<div class="mn-formrow"><span>두문자</span><input id="mnK" value="' + escA(it.k) + '"></div>' +
        '<div class="mn-formrow"><span>제목</span><input id="mnT" value="' + escA(it.t) + '"></div>' +
        '<div class="mn-formrow"><span>풀이</span><input id="mnM" value="' + escA(it.m) + '"></div>' +
        '<div class="mn-formrow"><span>설명</span><textarea id="mnD" rows="3">' + esc(it.d) + '</textarea></div>' +
        '<div class="mn-formbtns"><button class="btn ghost" data-mncancel="1">취소</button>' +
        '<button class="btn primary" data-mnsave="' + escA(it.id) + '">저장</button></div></article>';
    }
    return '<article class="mn-card' + (done ? ' done' : '') + '">' +
      '<div class="mn-top"><span class="mn-sub">' + esc(MN_SUB[it.s] || '') + '</span>' +
      '<span class="mn-type ' + mnType(it) + '">' + esc(MN_TYPE_LABEL[mnType(it)] || '') + '</span>' +
      (it.t ? '<span class="mn-topic">' + esc(it.t) + '</span>' : '') +
      (done ? '<span class="mn-ok">✓ 외웠어요</span>' : '') +
      ((MN_FIXED && MN_FIXED[it.id] != null) ? '<span class="mn-fix">🛠 12/06 정정</span>' : '') +
      '<span class="mn-tools"><button data-mnedit="' + escA(it.id) + '" aria-label="수정">✏️</button>' +
      '<button data-mndel="' + escA(it.id) + '" aria-label="삭제">🗑</button></span></div>' +
      '<div class="mn-k-row"><span class="mn-k-badge">' + esc(it.k) + '</span></div>' +
      ((MN_FIXED && MN_FIXED[it.id] != null) && mnState().edit[it.id]
        ? '<div class="mn-fixnote">⚠️ 이 카드의 기본 내용이 법령 대조로 바로잡혔는데, 내가 고친 내용이 보이는 중이에요. ' +
          '<button type="button" data-mnreset="' + escA(it.id) + '">바로잡힌 기본으로</button></div>' : '') +
      ((MN.hide && !MN.shown[it.id] && (it.m || it.d))
        ? '<button type="button" class="mn-cover" data-mnshow="' + escA(it.id) + '">🙈 <b>' + esc(it.k) + '</b> — 풀이를 먼저 소리 내어 떠올려 보세요<i>눌러서 확인</i></button>'
        : (it.m ? (function () {
        var lines = String(it.m).split(/\s*\/\s*/);
        if (lines.length > 1) {
          return '<div class="mn-m-box">' + lines.map(function (l) { return '<div class="mn-m-line">' + esc(l) + '</div>'; }).join('') + '</div>';
        }
        return '<div class="mn-m-box"><div class="mn-m-line">' + esc(it.m) + '</div></div>';
      })() : '') +
      (it.d ? '<div class="mn-d-box"><span class="mn-d-icon">💡</span><div class="mn-d">' + esc(it.d) + '</div></div>' : '')) +
      '<div class="mn-foot"><span>' + esc(it.src) + '</span>' +
      '<button class="mn-done' + (done ? ' on' : '') + '" data-mndone="' + escA(it.id) + '">' +
      (done ? '✓ 외웠음' : '외웠음') + '</button></div></article>';
  }
  function mnAddFormHtml() {
    var opt = ['crim', 'pol', 'cri'].map(function (k) {
      return '<option value="' + k + '">' + esc(MN_SUB[k]) + '</option>';
    }).join('');
    return '<article class="mn-card editing mn-new">' +
      '<div class="mn-formrow"><span>과목</span><select id="mnNewS">' + opt + '</select></div>' +
      '<div class="mn-formrow"><span>두문자</span><input id="mnNewK" placeholder="예: 중자특"></div>' +
      '<div class="mn-formrow"><span>제목</span><input id="mnNewT" placeholder="무엇을 외우는 두문자인지"></div>' +
      '<div class="mn-formrow"><span>풀이</span><input id="mnNewM" placeholder="중지미수 · 자수 · 특례"></div>' +
      '<div class="mn-formrow"><span>메모</span><input id="mnNewD" placeholder="강의에서 들은 주의점 (선택)"></div>' +
      '<div class="mn-formbtns"><button class="btn ghost" data-mncancel="1">취소</button>' +
      '<button class="btn primary" data-mnadd="1">추가</button></div></article>';
  }
  function mnHtml() {
    var st = mnState(), all = mnList();
    var progItems = mnProgressItems(all);
    var subjName = (SUBJ[S.subj] && SUBJ[S.subj].name) || '';
    var isProg = MN.scope === 'progress';
    var h = '<div class="mn-note">지금은 <b>' + (isProg ? esc(subjName) + ' 체크한 진도</b>에 나오는 두문자만' : '<b>전체 두문자</b>를') + ' 보여주고 있어요. ' +
      '강의에서 다른 버전을 보면 카드의 ✏️로 고치고, 새 두문자는 <b>＋ 추가</b>로 저장할 수 있어요.</div>';
    h += '<div class="mn-chips">' +
      '<button class="mn-chip' + (isProg ? ' on' : '') + '" data-mnscope="progress">📌 체크한 진도만<i>' + progItems.length + '</i></button>' +
      '<button class="mn-chip' + (!isProg ? ' on' : '') + '" data-mnscope="all">🌐 전체 두문자<i>' + all.length + '</i></button>' +
      '<button class="mn-chip mnq' + (MN.hide ? ' on' : '') + '" data-mnhide="1" aria-pressed="' + (MN.hide ? 'true' : 'false') + '">🙈 가리고 맞히기</button>' +
      '<button class="mn-chip add" data-mnopen="1">＋ 추가</button></div>' +
      (MN.hide ? '<div class="mn-note mnq">두문자만 보고 풀이를 먼저 떠올린 뒤 카드를 눌러 확인하세요. 읽기만 할 때보다 꺼내 보는 연습이 훨씬 오래 남아요.</div>' : '') +
      /* ▶ 오늘 공부 ③ 진행 표시 (5장 열면 끝) */
      (MN.hide ? mnFlowNote() : '');
    if (!isProg) {
      var cnt = { all: all.length, crim: 0, pol: 0, cri: 0 };
      all.forEach(function (i) { cnt[i.s] = (cnt[i.s] || 0) + 1; });
      h += '<div class="mn-chips">' +
        [['all', '전체', cnt.all], ['crim', '형사법', cnt.crim], ['pol', '경찰학', cnt.pol], ['cri', '범죄학', cnt.cri]]
          .map(function (c) {
            return '<button class="mn-chip' + (MN.f === c[0] ? ' on' : '') + '" data-mnf="' + c[0] + '">' +
              c[1] + '<i>' + c[2] + '</i></button>';
          }).join('') + '</div>';
    }
    if (MN.form) h += mnAddFormHtml();
    var items = isProg ? progItems.slice() : all.filter(function (it) { return MN.f === 'all' || it.s === MN.f; });
    items.sort(function (a, b) {
      var da = st.done[a.id] ? 1 : 0, db = st.done[b.id] ? 1 : 0;
      if (da !== db) return da - db;
      return (b.at || 0) - (a.at || 0);
    });
    if (!items.length) {
      var nm = isProg ? subjName : (MN_SUB[MN.f] || '');
      h += '<div class="mn-empty"><b>' + esc(isProg ? (subjName + ' 체크한 진도에 매칭된 두문자가 아직 없어요') : (nm ? nm + ' 두문자는 아직 없어요' : '두문자가 아직 없어요')) + '</b>' +
        '<p>' + (isProg
          ? '위에서 <b>🌐 전체 두문자</b>를 누르면 다른 단원 두문자도 볼 수 있고, <b>＋ 추가</b>로 직접 저장할 수도 있어요.'
          : (MN.f === 'pol' || MN.f === 'cri'
            ? '두문자는 강사 자료에서 확인된 것만 넣고 있어요. 강의 필기 사진을 보내 주시면 제가 확인해서 여기에 넣을게요. 지금 배운 두문자는 <b>＋ 추가</b>로 바로 저장해도 돼요.'
            : '카드의 ＋ 추가로 지금 외우는 두문자를 넣어 두세요.')) + '</p></div>';
      return h;
    }
    h += items.map(function (it) { return mnCardHtml(it, !!st.done[it.id]); }).join('');
    return h;
  }
  function mnSave(id, patch) {
    var st = mnState();
    var isSeed = MN_SEED.some(function (b) { return b.id === id; });
    if (isSeed) {
      st.edit[id] = st.edit[id] || {};
      Object.keys(patch).forEach(function (k) { st.edit[id][k] = patch[k]; });
    } else {
      st.add.forEach(function (a) { if (a.id === id) Object.keys(patch).forEach(function (k) { a[k] = patch[k]; }); });
    }
    save();
  }
  function mnDelete(id) {
    var st = mnState();
    var isSeed = MN_SEED.some(function (b) { return b.id === id; });
    if (isSeed) { st.del[id] = 1; delete st.done[id]; }
    else st.add = st.add.filter(function (a) { return a.id !== id; });
    save();
  }
  function bindMn(root) {
    var w = root || document;
    $$('.mn-chip[data-mnscope]', w).forEach(function (b) {
      b.onclick = function () { MN.scope = b.getAttribute('data-mnscope'); MN.edit = ''; MN.form = false; renderMn(); sfx('tap'); };
    });
    $$('.mn-chip[data-mnf]', w).forEach(function (b) {
      b.onclick = function () { MN.f = b.getAttribute('data-mnf'); MN.edit = ''; MN.form = false; renderMn(); sfx('tap'); };
    });
    var open = $('.mn-chip[data-mnopen]', w);
    if (open) open.onclick = function () { MN.form = !MN.form; MN.edit = ''; renderMn(); };
    var hideB = $('.mn-chip[data-mnhide]', w);
    if (hideB) hideB.onclick = function () {
      MN.hide = !MN.hide; MN.shown = {};
      try { localStorage.setItem('police-mn-hide', MN.hide ? '1' : '0'); } catch (e) {}
      renderMn(); sfx('tap');
    };
    $$('[data-mnshow]', w).forEach(function (b) {
      b.onclick = function () { MN.shown[b.getAttribute('data-mnshow')] = 1; flowMnSeen(); renderMn(); sfx('tap'); };
    });
    $$('[data-mnreset]', w).forEach(function (b) {
      b.onclick = function () {
        var st = mnState(), id = b.getAttribute('data-mnreset');
        delete st.edit[id];
        save(); renderMn(); toast('바로잡힌 기본 내용으로 돌렸어요');
      };
    });
    $$('[data-mnedit]', w).forEach(function (b) {
      b.onclick = function () { MN.edit = b.getAttribute('data-mnedit'); MN.form = false; renderMn(); };
    });
    $$('[data-mndel]', w).forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-mndel');
        if (!confirm('이 두문자를 암기장에서 지울까요?\n(직접 추가한 것은 완전히 지워져요)')) return;
        mnDelete(id); MN.edit = ''; renderMn(); toast('지웠어요');
      };
    });
    $$('[data-mndone]', w).forEach(function (b) {
      b.onclick = function () {
        var st = mnState(), id = b.getAttribute('data-mndone');
        if (st.done[id]) delete st.done[id]; else st.done[id] = 1;
        save(); renderMn(); sfx('ok');
      };
    });
    $$('[data-mncancel]', w).forEach(function (b) {
      b.onclick = function () { MN.edit = ''; MN.form = false; renderMn(); };
    });
    var sv = $('[data-mnsave]', w);
    if (sv) sv.onclick = function () {
      var id = sv.getAttribute('data-mnsave');
      mnSave(id, {
        k: ($('#mnK') || {}).value || '', t: ($('#mnT') || {}).value || '',
        m: ($('#mnM') || {}).value || '', d: ($('#mnD') || {}).value || ''
      });
      MN.edit = ''; renderMn(); toast('고쳤어요');
    };
    var ad = $('[data-mnadd]', w);
    if (ad) ad.onclick = function () {
      var k = (($('#mnNewK') || {}).value || '').trim();
      if (!k) { toast('두문자를 넣어 주세요'); return; }
      var st = mnState();
      st.add.push({
        id: 'mu' + Date.now(), s: (($('#mnNewS') || {}).value || 'crim'),
        k: k, t: (($('#mnNewT') || {}).value || '').trim(),
        m: (($('#mnNewM') || {}).value || '').trim(), d: (($('#mnNewD') || {}).value || '').trim(),
        src: '직접 추가', at: Date.now()
      });
      save(); MN.form = false; renderMn(); toast('두문자를 추가했어요');
    };
  }
  function renderMn() {
    var el = $('#segMn');
    if (!el) return;
    el.innerHTML = mnHtml();
    bindMn(el);
  }

  /* ---------- 📂 자료실 ---------- */
  var LIB_FOLDER = 'https://drive.google.com/drive/folders/1ZqFiCt3iMlGTnpZAA6pOQrAGL3-Ntatk';
  /* 고른 과목(형사법·경찰학·범죄학) 자료만 */
  function libGroups() {
    var nm = SUBJ[S.subj] ? SUBJ[S.subj].name : '';
    return LIB.filter(function (g) {
      if (!nm) return false;
      if (g.sub.indexOf(nm) === 0) return true;
      /* 공통(기출) 묶음은 형사법·경찰학·범죄학 모두에게 */
      return g.sub.indexOf('공통') === 0;
    });
  }
  function libRow(it) {
    var kc = it.k === '해설' ? 'a' : 'q';
    return '<a class="lib-row" href="' + it.u + '" target="_blank" rel="noopener">' +
      '<span class="lw-tag ' + kc + '">' + it.k + '</span>' +
      '<span class="lw-body"><b>' + esc(it.t) + '</b><i>' + esc(it.s) + '</i></span>' +
      '<span class="lw-go">↗</span></a>';
  }
  function libHtml() {
    var s = SUBJ[S.subj];
    var groups = libGroups();
    var h = '<a class="lib-all" href="' + LIB_FOLDER + '" target="_blank" rel="noopener">' +
      '<b>📂 구글 드라이브 폴더 전체 열기</b><i>미래인재경찰 자료실 ↗</i></a>' +
      '<p class="lib-sub">자료실 주인의 구글 드라이브에만 있는 파일이라, 폰에서 같은 구글 계정으로 로그인해야 바로 열려요. ' +
      '2026년 2차 통합 시험지는 <b>헌법 1~20번을 뺀 편집본</b>만 올렸어요.</p>' +
      '<button class="lib-move-box" type="button" id="libGoReview"><div><b>📄 인강 프린트 문제 (OX 지문 · 위클리 테스트)</b><i>문제 풀기는 복습 탭으로 옮겼어요</i></div><span>복습 탭 가기 ›</span></button>';
    if (!groups.length) {
      h += '<div class="lib-group"><div class="lib-gh">' + esc(s ? s.name : '') + ' <span>0개</span></div>' +
        '<p class="lib-sub">' + esc(s ? s.name : '지금 과목') + ' 자료는 아직 없어요. 자료실은 형사법·경찰학·범죄학 강의 자료를 모아 둬요.</p></div>';
      return h;
    }
    var tot = 0, openedSub = 0;
    groups.forEach(function (g) {
      tot += g.rows.length;
      var open = g.sub.indexOf('공통') === 0 || (g.sub.indexOf((s ? s.name : '') + ' · ') === 0 && openedSub++ === 0);
      h += '<details class="lib-group"' + (open ? ' open' : '') + '><summary class="lib-gh">' + esc(g.sub) +
        ' <span>' + g.rows.length + '개</span><i class="lib-chev">▾</i></summary>' +
        '<div class="lib-rows">';
      g.rows.forEach(function (r) { h += libRow(r); });
      h += '</div></details>';
    });
    h += '<p class="lib-sub" style="margin-top:10px">' + esc(s ? s.name : '') + ' 자료 ' + tot + '개 · 원본은 학원 교재 자료라 공개 저장소에는 올리지 않았어요.</p>';
    return h;
  }

  /* ---------- 📄 인강 프린트 — 앱에서 바로 읽고, 직접 풀고, 카드마다 메모 ----------
     수진 님 12/05: "강의에서 강의자료에 있는 프린트 설명해 주니까 그거 앱에 가져와줘 메모도 할 수 있게 해주고"
     수진 님 12/05(2): "각 문제마다 메모 넣어주고 형사법 프린트도 넣어줘"
     수진 님 12/05(3): "이것도 내가 직접 풀 수 있게 해 틀리면 오답노트 담아지고 그런 식으로"
     · 박상민 범죄학 11월 프린트 5권  (lib.js window.LIBPARK)
     · 신광은 형사법 프린트 54권     (lib.js window.LIBCRIM — 총론·각론·형소법 수사·증거·기출총정리·모의고사)
     · 카드를 누르면 그 자리에서 보기를 골라 풀 수 있고, 틀리면 오답노트에 자동으로 담긴다
     · 프린트 전체 메모 = S.memos['lib:<id>'] / 카드 메모 = S.memos['lib:<id>:q01']
     · 오답은 S.wrong['lib:<id>:q01'] 로 담겨 기록 탭 오답노트·백업 JSON(v3)에 함께 들어간다
     ------------------------------------------------------------ */
  var PARK = (window.LIBPARK || []).slice().sort(function (a, b) { return a.n - b.n; });
  var CRIM = (window.LIBCRIM || []);
  var PLIBS = [
    { id: 'crim', data: CRIM, subj: '형사법', name: '신광은 형사법 프린트',
      note: '11월 강좌 자료실 프린트예요 — 형법 각론(26.11) · 형소법 증거(26.11) · 기출총정리(26.11).' },
    { id: 'park', data: PARK, subj: '범죄학', name: '박상민 11월 프린트',
      note: '[올인원] 2027 박상민 범죄학 기본+심화(26년 11월) 강의자료 5권이에요.' }
  ];
  var PRINT_BY = {}, PRINT_LIB = {}, PLIB_BY = {}, LIBITEM = {};
  PLIBS.forEach(function (lib) {
    lib.byGroup = {};
    lib.data.forEach(function (p) {
      PRINT_BY[p.i] = p;
      PRINT_LIB[p.i] = lib;
      PLIB_BY[lib.id] = lib;
      var g = p.g || lib.name;
      (lib.byGroup[g] = lib.byGroup[g] || []).push(p);
      (p.x || []).forEach(function (it) {
        if (it.k !== 'q' && it.k !== 's') return;
        LIBITEM[itemKeyFor(p, it)] = { p: p, it: it, lib: lib };   /* v7.3: uid 문항(박상민 04 보충 1b…)도 오답·메모 키와 같게 */
      });
    });
  });
  function printKey(id) { return 'lib:' + id; }
  function printCount(p) {
    var n = { q: 0, s: 0 };
    (p.x || []).forEach(function (it) { if (it.k === 'q') n.q++; else if (it.k === 's') n.s++; });
    return n;
  }
  function itemKeyFor(p, it) {        /* uid: 같은 번호가 두 번 나오는 구역(박상민 04 보충정리)의 키 충돌 방지 */
    return 'lib:' + p.i + ':' + (it.k === 'q' ? 'q' : 's') + (it.uid || it.n);
  }
  function printMemoCount(id) {
    var pre = 'lib:' + id + ':', n = 0;
    Object.keys(S.memos || {}).forEach(function (k) { if (k.indexOf(pre) === 0) n++; });
    return n;
  }
  function printWrongCount(id) {
    var pre = 'lib:' + id + ':', n = 0;
    Object.keys(S.wrong || {}).forEach(function (k) { if (k.indexOf(pre) === 0) n++; });
    return n;
  }
  function libWrongTotal() {
    return Object.keys(S.wrong || {}).filter(function (k) { return k.indexOf('lib:') === 0 && LIBITEM[k]; }).length;
  }
  function libWrongIs(p, it) { return !!S.wrong[itemKeyFor(p, it)]; }
  /* 🔗 v7.3 자료실 ↔ 복습 탭 연결 (수진 님 12/09 "자료실 OX·문제가 복습 탭에 다 들어가 있는 거 맞지?")
     · 자료실 문항의 tw = 문제은행 속 같은 문제(쌍둥이) id — lib.js에 593개 (tools/fix73_data.py)
     · 자료실에서 틀리면 쌍둥이도 오답노트 간격 반복(1·3·7·21일)에 들어가고, 맞히면 쌍둥이 기록도 '맞힘'으로 남는다
       → 복습 탭의 오답 집중 복습·누적 복습·1줄 OX가 자료실에서 푼 것까지 안다
     · 🔖로 담고 빼는 것도 쌍둥이에 같이 (단, 실제로 틀린 기록이 있는 쌍둥이는 빼지 않는다) */
  var QBYID = null;
  /* 12/19 ④: 문항 ID로 바로 찾기 (카드·빈칸 간격 반복 후보 정렬·카드→문항 연결에 씀) */
  function qById(id) {
    if (!id) return null;
    if (!QBYID) { QBYID = {}; D.questions.forEach(function (q) { QBYID[q.i] = q; }); }
    return QBYID[id] || null;
  }
  function libTwin(it) {
    if (!it || !it.tw) return null;
    return qById(it.tw);
  }
  function libTwinAnswer(it, right) {
    var tq = libTwin(it);
    if (!tq) return '';
    qdMark(tq, right);
    if (right) { S.qok[tq.i] = (S.qok[tq.i] || 0) + 1; return clearWrongOnRight(tq); }
    addWrong(tq);
    return 'wrong';
  }
  /* v7.3.99: 문제은행 문항 → 자료실 쌍둥이 되찾기 (3회 이상 틀린 문항을 복습할 때 한 번 더 점검) */
  var TWINLIB_BY_Q = null;
  function twinLibFor(qid) {
    if (!TWINLIB_BY_Q) {
      TWINLIB_BY_Q = {};
      Object.keys(LIBITEM).forEach(function (k) {
        var r = LIBITEM[k];
        if (!r || !r.it || !r.it.tw) return;
        if (r.it.k !== 'q' && r.it.k !== 's') return;
        if ((r.it.a || '').trim() === '' && !r.it.f) return;
        (TWINLIB_BY_Q[r.it.tw] || (TWINLIB_BY_Q[r.it.tw] = [])).push(k);
      });
    }
    return TWINLIB_BY_Q[qid] || [];
  }
  function openLibItemKey(key) {
    var rec = LIBITEM[key];
    if (!rec) return;
    var id = rec.p.i;
    openLibRead(id);
    var p = PRINT_BY[id];
    if (!p) return;
    var list = lrTabList(lrFlat(p));
    var j = -1;
    for (var i = 0; i < list.length; i++) if (itemKeyFor(p, list[i].it) === key) { j = i; break; }
    if (j >= 0) { LR.tab = 'all'; LR.view = 'one'; LR.idx = j; lrRender(); }
  }
  function libTwinMark(it, on) {
    var tq = libTwin(it);
    if (!tq) return;
    var w = S.wrong[tq.i];
    if (on) { if (w) w.mark = true; else S.wrong[tq.i] = { c: 0, d: todayStr(), mark: true }; }
    else if (w) { if (!w.c) delete S.wrong[tq.i]; else delete w.mark; }
  }
  function libWrongAdd(p, it) {
    var k = itemKeyFor(p, it), w = S.wrong[k] || { c: 0 };
    w.c = (w.c || 0) + 1;
    w.d = todayStr();
    var nextLSt = Math.max(0, (w.st || 0) - 2);
    w.st = nextLSt;
    w.due = srsDay(1);   /* 12/19: 자료실 오답도 다음 날 바로 다시 (문제은행 addWrong과 같은 규칙) */
    delete w.okd;
    w.lib = 1; w.vol = p.i; w.no = it.n; w.kind = it.k;
    S.wrong[k] = w;
    save();
  }
  function libWrongStepOnRight(key) {
    if (!S.wrong || !S.wrong[key] || !S.wrong[key].c) return '';
    var lw = S.wrong[key];
    if (!wrongDue(lw) || lw.okd === todayStr()) return 'wait';
    lw.st = (lw.st || 0) + 1;
    lw.okd = todayStr();
    if (lw.st >= SRS_GAP.length) {
      delete S.wrong[key];
      return 'grad';
    }
    var gapN = SRS_GAP[lw.st];
    if ((lw.c || 0) >= 3) gapN = Math.max(1, Math.round(gapN / 2));
    lw.due = srsDay(gapN);
    delete lw.next;
    return 'step';
  }
  function libWrongToggle(p, it, force) {
    var k = itemKeyFor(p, it), on = !!S.wrong[k];
    if (on && force !== true) { delete S.wrong[k]; libTwinMark(it, false); toast('오답노트에서 뺐어요'); }
    else if (!on) { S.wrong[k] = { c: 0, d: todayStr(), mark: true, lib: 1, vol: p.i, no: it.n, kind: it.k }; libTwinMark(it, true); toast('오답노트에 담았어요' + (libTwin(it) ? ' · 복습 탭에도' : '')); }
    save();
    return !on;
  }
  function printRowHtml(lib, p) {
    var c = printCount(p), nmemo = printMemoCount(p.i), all = !!memoTxt(printKey(p.i)), nw = printWrongCount(p.i);
    var dots = '';
    if (all) dots += ' <span class="lr-dot">전체 메모</span>';
    if (nmemo) dots += ' <span class="lr-dot">카드 메모 ' + nmemo + '</span>';
    if (nw) dots += ' <span class="lr-dot wr">오답 ' + nw + '</span>';
    var sub = (p.dl ? p.dl.slice(5).replace('-', '.') + (p.w ? '(' + p.w + ')' : '') + ' · ' : '') + p.pg + '쪽' +
      (c.q ? ' · 문제 ' + c.q : '') + (c.s ? ' · 보충지문 ' + c.s : '');
    return '<button class="lib-row park-row" type="button" data-pk="' + esc(p.i) + '">' +
      '<span class="lw-tag p">' + esc(kindTag(p)) + '</span>' +
      '<span class="lw-body"><b>' + esc(rowT(p)) + dots + '</b><i>' + esc(sub) + '</i></span>' +
      '<span class="lw-go">읽기 ›</span></button>';
  }
  function shortTitle(p) {
    var m = /(\d+)회/.exec(p.t);
    if (/모의고사/.test(p.t) && !m) return '';
    return m ? m[1] + '회' : '';
  }
  /* 목록 제목: 왼쪽 배지(OX·위클리)와 겹치는 머리말은 뺀다 */
  function rowT(p) {
    if (p.k === 'ox') return String(p.t).replace(/^OX\s*/, '');
    if (p.k === 'wk') return String(p.t).replace(/^위클리 테스트\s*/, '테스트 ');
    return p.t;
  }
  /* 목록 왼쪽 배지: 종류만 (제목에 회차가 이미 있다) */
  function kindTag(p) {
    if (p.k === 'ox') return 'OX';
    if (p.k === 'wk') return '위클리';
    if (p.k === 'mo') return '모의';
    return shortTitle(p) || p.n;
  }
  var PR_KIND = 'all';   /* 'all' | 'ox' | 'test' — OX 지문과 위클리 테스트 분리 (2026-12-18) */
  function lrPrintKind(p) {
    return /테스트|모의고사/.test(String((p && p.t) || '')) ? 'test' : 'ox';
  }
  function printRowsHtml(which) {
    var lib = PLIB_BY[which];
    if (!lib || !lib.data.length) return '';
    var nm = SUBJ[S.subj] ? SUBJ[S.subj].name : '';
    if (nm !== lib.subj) return '';
    var nw = libWrongTotal();
    var nOx = 0, nTest = 0;
    lib.data.forEach(function (p) { if (lrPrintKind(p) === 'test') nTest++; else nOx++; });
    var h = '<div class="lib-group park-group"><div class="lib-gh">📄 ' + esc(lib.name) +
      ' <span>' + lib.data.length + '권</span></div>' +
      '<p class="lib-sub">' + esc(lib.note) + ' 카드를 눌러 <b>그 자리에서 풀 수 있고</b>, 틀리면 오답노트에 담겨요.</p>';
    if (nTest > 0) {
      h += '<div class="pr-kfilters">' +
        '<button type="button" class="pr-kf' + (PR_KIND === 'all' ? ' on' : '') + '" data-pkf="all">전체 ' + lib.data.length + '</button>' +
        '<button type="button" class="pr-kf' + (PR_KIND === 'ox' ? ' on' : '') + '" data-pkf="ox">⭕ OX 지문 ' + nOx + '</button>' +
        '<button type="button" class="pr-kf' + (PR_KIND === 'test' ? ' on' : '') + '" data-pkf="test">📝 위클리 테스트 ' + nTest + '</button>' +
      '</div>';
    }
    if (nw) h += '<button class="lib-row lib-wrong-row" type="button" id="libWrongGo"><span class="lw-tag w">🩹</span>' +
      '<span class="lw-body"><b>프린트 오답 ' + nw + '문제 다시 풀기</b><i>틀린 문제·담아 둔 문제를 여기서 바로 풀어요</i></span>' +
      '<span class="lw-go">풀기 ›</span></button>';
    function renderFilteredRows(rows) {
      var list = (PR_KIND === 'all') ? rows : rows.filter(function (p) { return lrPrintKind(p) === PR_KIND; });
      if (!list.length) return '';
      if (PR_KIND !== 'all') return list.map(function (p) { return printRowHtml(lib, p); }).join('');
      var oxList = list.filter(function (p) { return lrPrintKind(p) === 'ox'; });
      var testList = list.filter(function (p) { return lrPrintKind(p) === 'test'; });
      if (oxList.length && testList.length) {
        return '<div class="pr-subgrp-h">⭕ OX 지문 · 보충 (' + oxList.length + '권)</div>' +
          oxList.map(function (p) { return printRowHtml(lib, p); }).join('') +
          '<div class="pr-subgrp-h">📝 위클리 테스트 (' + testList.length + '권)</div>' +
          testList.map(function (p) { return printRowHtml(lib, p); }).join('');
      }
      return list.map(function (p) { return printRowHtml(lib, p); }).join('');
    }
    var groups = Object.keys(lib.byGroup);
    if (groups.length <= 1) {
      h += '<div class="lib-rows">' + renderFilteredRows(lib.data) + '</div></div>';
      return h;
    }
    groups.forEach(function (g, gi) {
      var rows = lib.byGroup[g];
      var body = renderFilteredRows(rows);
      if (!body) return;
      var cnt = (PR_KIND === 'all') ? rows.length : rows.filter(function (p) { return lrPrintKind(p) === PR_KIND; }).length;
      h += '<details class="pr-grp"' + (gi === 0 ? ' open' : '') + '><summary class="pr-gsum">' +
        esc(g) + ' <span>' + cnt + '권</span><i class="lib-chev">▾</i></summary>' +
        '<div class="lib-rows">' + body + '</div></details>';
    });
    h += '</div>';
    return h;
  }
  function lrOptHtml(o) {
    var m = /^([①-⑩])\s*(.*)$/.exec(o);
    if (m) return '<li><b>' + m[1] + '</b><span>' + esc(m[2]) + '</span></li>';
    return '<li><span>' + esc(o) + '</span></li>';
  }
  var ENDS_RE = /[.?!:;\uFF1B]$/;   /* 문장이 끝난 줄인지 */
  /* OX 지문 PDF는 단원 제목('Ⅱ. 명확성의 원칙')이 앞 지문 끝에 붙어 나온다 — 따로 한 줄로 떼어 준다 */
  var ROMAN_HEAD = /\s+(?=[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ]{1,2}\.\s)/;
  function lrSplitHeads(lines) {
    var out = [];
    (lines || []).forEach(function (l) {
      String(l).split(ROMAN_HEAD).forEach(function (x) { if (x.trim()) out.push(x.trim()); });
    });
    return out;
  }
  /* ---------- 원본 PDF 굵은 글씨 → 형광펜 (수진 님 12/06) ----------
     각 권 PDF에서 굵게(bold) 찍힌 말과 이론·관점 이름에 노란 형광펜을 친다.
     lib.js의 window.LIBHL[권id] 가 그 권에서 뽑은 굵은 글씨 목록이다. */
  var LIBHL = window.LIBHL || {};
  var HL_TERM = /[가-힣]{2,6}(?:론적 관점|적 관점)|[가-힣]{2,8}(?:이론|가설|학파)/g;
  /* 🔧 2026-12-10 한글 낱말 중간에서 밑줄·형광펜이 시작되거나 끝나면 글자가 잘려 보인다
     (예: '약[[취·유인죄]]', PDF 굵은 글씨 '입법'이 '위임입법' 안에서 걸리는 문제)
     · 앞 글자가 한글이면 낱말 중간 → 치지 않는다
     · 뒤 글자가 한글이면 조사(은·는·이·의…)로 시작할 때만 낱말 경계로 본다 ('입법형식'·'입법취지'는 제외) */
  /* 12/15: 서술격 '다'도 낱말 경계로 본다 — '본래증거다'·'위반된다'처럼 명사·어간 바로 뒤에 '다'가 붙으면
     그 앞까지가 낱말이다(전에는 '본래증거' 같은 핵심 낱말이 아예 칠해지지 않았다) */
  var HL_PART = /^(?:은|는|이|가|을|를|의|에|도|만|과|와|로|으로|에서|에게|께|까지|부터|보다|처럼|이나|며|고|서|요|다|임|함|됨|이다|인|란|이라는|라는|이란|에서는|에는|에도|예요|이에요|입니다|입니까|이었다|였다|이죠|죠|이지만|지만|이라고|라고)/;
  function hlWordOk(s, at, len) {
    if (at > 0 && /[가-힣]/.test(s.charAt(at - 1))) return false;
    if (/[가-힣]/.test(s.charAt(at + len)) && !HL_PART.test(s.slice(at + len, at + len + 4))) return false;
    return true;
  }
  /* 빈칸 선택지 괄호 '( A / B )' 안에는 자동 형광펜(HL_TERM·LIBHL)을 치지 않는다 (수진 님 12/22 IMG_5685)
     — cr44#24 '( 경제적 관점에서 / 법률적 관점에서 )' 에 HL_TERM 이 양쪽 다 걸려 오답 보기까지 초록 밑줄이 그어졌다 */
  function hlChoiceRanges(s) {
    var out = [], re = /[(\uFF08]([^()\uFF08\uFF09]{1,240})[)\uFF09]/g, m;
    while ((m = re.exec(s))) {
      if (m[1].indexOf('/') < 0) continue;
      if (m[1].split('/').filter(function (x) { return x.trim(); }).length < 2) continue;
      out.push([m.index, m.index + m[0].length]);
    }
    return out;
  }
  function pdfHlRanges(s, bid) {
    var marks = [], i, j;
    (LIBHL[bid] || []).forEach(function (p) {
      if (!p) return;
      var from = 0, at;
      while ((at = s.indexOf(p, from)) >= 0) {
        marks.push([at, at + p.length]);
        from = at + p.length;
      }
    });
    var terms = [];
    HL_TERM.lastIndex = 0;
    var m;
    while ((m = HL_TERM.exec(s))) terms.push([m.index, m.index + m[0].length]);
    marks = marks.concat(terms);
    marks = marks.filter(function (r) { return hlWordOk(s, r[0], r[1] - r[0]); });
    var skip = hlChoiceRanges(s);
    if (skip.length) marks = marks.filter(function (r) {
      for (var k = 0; k < skip.length; k++) if (r[0] < skip[k][1] && r[1] > skip[k][0]) return false;
      return true;
    });
    marks.sort(function (a, b) { return a[0] - b[0] || b[1] - a[1]; });
    var out = [];
    for (i = 0; i < marks.length && out.length < 4; i++) {
      var ok = true;
      for (j = 0; j < out.length; j++) if (marks[i][0] < out[j][1] && marks[i][1] > out[j][0]) { ok = false; break; }
      if (ok) out.push(marks[i]);
    }
    out.sort(function (a, b) { return a[0] - b[0]; });
    return out;
  }
  /* ---------- PDF 줄바꿈 정리 (수진 님 12/05 IMG_4147) ----------
     ① 원문자 보기(㉠~㉯, ⓐ~ⓩ)가 한 줄에 붙어 나온 발문은 항목별로 끊어 읽게 한다.
     ② 해설에서 "㉠" "㉡" "㉢은 …" 처럼 마커만 따로 떨어진 줄은 "㉠, ㉡, ㉢은 …"으로 잇는다.
     ③ 단어 중간에서 끊긴 줄("받" + "아 12세")은 띄어쓰기 없이 붙인다. */
  var MARK_ONLY = /^[㉠-㉯ⓐ-ⓩ]$/;
  var ITEM_START = /^[①-⑩㉠-㉯ⓐ-ⓩ➜➾◆※◇○●■□▲△▽▼★☆ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ\[]/;
  /* [보기1]·Ⅰ.Ⅱ.Ⅲ.·ⓐ~ⓔ 같은 구역표지는 앞에서 끊어 한 줄씩 보이게 한다 (수진 님 12/05 IMG_4149) */
  function brkText(t) {
    var s = String(t || ''), out = '', i = 0, cur = '', depth = 0;
    while (i < s.length) {
      var ch = s.charAt(i), rest = s.slice(i), brk = false;
      if (ch === '(' || ch === '（' || ch === '[' || ch === '｢') depth++;
      else if ((ch === ')' || ch === '）' || ch === ']' || ch === '｣') && depth > 0) depth--;
      if (ch === '[' && /^\[보기\s*\d+\]/.test(rest)) brk = true;
      else if (/[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ]/.test(ch) && /^[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ]{1,2}\.\s*[^\s]/.test(rest)) brk = true;
      /* v7.3.95 수진 님 12/16: "( ㉠ / ㉡ )"처럼 괄호 안에 놓인 보기 기호 앞에서는 줄을 끊지 않는다
         — 끊기면 괄호와 기호가 따로 떨어져 무슨 보기인지 읽을 수 없었다 (cr21#08) */
      else if (/[㉠-㉯ⓐ-ⓩ]/.test(ch) && depth <= 0 && !/[,·/]\s*$/.test(cur)) {
        var mm = /^[㉠-㉯ⓐ-ⓩ](\s*)([^\s]*)/.exec(rest);
        /* "㉠ 단어"처럼 띄어 쓴 보기만 끊는다. "㉠에/㉠과"처럼 조사가 붙은 참조는 그대로 둔다 */
        if (mm) {
          if (mm[1].length > 0) brk = true;
          else if (/^[가-힣A-Za-z]/.test(mm[2]) && mm[2].length >= 3 && !/^(에|은|는|이|가|을|를|과|와|의|도|만|로|부터|까지|에서|에게|으로|이라고|라는|이라|이나|이랑|보다|처럼)/.test(mm[2])) brk = true;
        }
      }
      if (brk && cur.trim()) { out += cur.replace(/\s+$/, '') + '\u0002'; cur = ''; }
      cur += ch; i++;
    }
    return out + cur;
  }
  function lrSplitInline(t) {
    var parts = brkText(t).split('\u0002').map(function (x) { return x.trim(); }).filter(Boolean);
    /* '㉠ ㉡ ㉢ ㉣' 처럼 기호만 늘어선 줄(보기 머리)은 쪼개지 않고 한 줄로 둔다 */
    if (parts.length > 1 && parts.every(function (x) { return /^[㉠-㉯ⓐ-ⓩ\s]+$/.test(x); })) {
      return [parts.join(' ').replace(/\s+/g, '\u00a0')];
    }
    return parts.length ? parts : [t];
  }
  /* 마커만 있는 줄 묶기: ㉠ / ㉡ / ㉢은 … → ㉠, ㉡, ㉢은 …  ·  "O :" 뒤에 붙은 마커 → "O : ㉠, ㉡" */
  function lrPrep(lines) {
    var src = (lines || []).map(function (x) { return String(x == null ? '' : x).trim(); });
    var out = [], i = 0;
    while (i < src.length) {
      var t = src[i];
      if (!t) { i++; continue; }
      if (!MARK_ONLY.test(t)) { out.push(t); i++; continue; }
      var marks = [t], j = i;
      while (j + 1 < src.length && MARK_ONLY.test(src[j + 1])) { j++; marks.push(src[j]); }
      var next = (j + 1 < src.length) ? src[j + 1] : '';
      var prev = out.length ? out[out.length - 1] : '';
      if (/[OX]\s*:\s*$/.test(prev)) {          /* ①③은 "O :" 옆에 모아 쓴다 */
        out[out.length - 1] = prev.replace(/\s+$/, '') + ' ' + marks.join(', ') + '\u0001';
        i = j + 1; continue;
      }
      if (!next) { out.push(marks.join(', ')); i = j + 1; continue; }
      if (/^[ⓐ-ⓩ]/.test(next)) { out.push(marks.join('') + next); i = j + 2; continue; }
      if (/^[㉠-㉯]/.test(next)) { out.push(marks.join(', ') + ', ' + next); i = j + 2; continue; }
      out.push(marks.join(', ') + ' ' + next); i = j + 2;
    }
    return out;
  }
  /* 두 줄을 이을 때 띄어쓰기 여부 — 단어 중간에서 끊긴 줄은 붙여 쓴다 */
  function lrJoinSep(a, b) {
    if (/[([\{]$/.test(a) || /^[)\]\}）】」』]/.test(b)) return '';
    if (/[가-힣]$/.test(a) && /^[가-힣](\s|$)/.test(b)) return '';
    if (/[가-힣]$/.test(a) && /^다\.(\s|$)/.test(b)) return '';
    return ' ';
  }
  function lrLinesHtml(lines, merge, bid, noCase, noCap) {
    if (merge !== false) merge = true;
    var groups = [], cur = null;
    function flush() { if (cur && cur.items.length) { groups.push(cur); } cur = null; }
    function add(t, box) {
      if (!cur || cur.box !== box) { flush(); cur = { box: box, items: [] }; }
      var last = cur.items.length ? cur.items[cur.items.length - 1] : '', tt = t.trim();
      if (!tt) return;
      var prevHard = /\u0001$/.test(last);
      var midWord = last && !prevHard && /[가-힣]$/.test(last) && (/^[가-힣](\s|$)/.test(tt) || /^다\.(\s|$)/.test(tt));
      if (merge && !box && last && !prevHard && (midWord || (!ENDS_RE.test(last.trim()) && !ITEM_START.test(tt) &&
          !(last.trim().length < 18 && tt.length < 18)))) {
        cur.items[cur.items.length - 1] = last + lrJoinSep(last, tt) + tt;
      } else {
        cur.items.push(tt);
      }
    }
    lrPrep(lines).forEach(function (l) {
      var parts = lrSplitInline(l);
      parts.forEach(function (one, idx) {
        if (/^[·•⦁∙]/.test(one)) {
          one.replace(/^[·•⦁∙]\s*/, '').split(/\s*[·•⦁∙]\s*/).forEach(function (x) { if (x.trim()) add('· ' + x, true); });
          return;
        }
        add(one, false);
      });
    });
    flush();
    return groups.map(function (g) {
      var inner = g.items.map(function (x) {
        var t0 = String(x).replace(/\u0001/g, '');
        /* 문제 지문에는 판례 ⭕/▲ 배지를 달지 않는다 — 지문 자체의 참·거짓과 판례 결론이 섞여 보인다 */
        return '<p' + (ORIG_NOTE.test(t0) ? ' class="lr-orig-note"' : '') + '>' +
          (noCase ? hlBody(t0, bid, true) : hlText(t0, bid, noCap)) + '</p>';
      }).join('');
      return g.box ? '<div class="lr-box">' + inner + '</div>' : inner;
    }).join('');
  }
  /* ---------- 박스 지문 (수진 님 12/06 IMG_4161·IMG_4163) ----------
     실제 시험지처럼 발문은 박스 밖에, ㉠~㉤ · ⓐ~ⓒ · [보기1]/[보기2] · Ⅰ~Ⅲ 지문 묶음은
     네모 테두리 박스(.print-bogi-box) 안에 한 줄씩 넣는다.
     · "범죄학의 발전과정은 ㉠, ㉢, ㉡ 순이다"처럼 문장 속에서 기호를 가리키는 줄은 박스로 묶지 않는다
     · PDF에서 끊긴 줄은 앞 지문에 이어 붙인다 */
  var PBB_LBL_ONLY = /^[<＜\[]\s*보기\s*\d*\s*[>＞\]]$/;
  var PBB_LBL_HEAD = /^([<＜\[]\s*보기\s*\d*\s*[>＞\]])\s+([\s\S]+)$/;
  var PBB_CIRC = '㉠㉡㉢㉣㉤㉥㉦㉧㉨㉩';
  var PBB_ALPHA = 'ⓐⓑⓒⓓⓔⓕⓖⓗⓘⓙⓚⓛⓜⓝⓞⓟⓠⓡⓢⓣⓤⓥⓦⓧⓨⓩ';
  var PBB_ROMAN = 'ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ';
  var PBB_PART = /^(은|는|이|가|을|를|과|와|의|도|만|로|에|께|에서|에게|으로|부터|까지|이라고|라는|이라|이나|이랑|보다|처럼|한테)/;
  function pbbItem(t) {
    var s = String(t || '').trim(), m, body;
    m = /^([㉠-㉩ⓐ-ⓩ])\s*([\s\S]+)$/.exec(s);
    if (m) {
      body = m[2].trim();
      if (!body || /^[,·、)\]'"”’]/.test(body) || /^[㉠-㉩ⓐ-ⓩ]/.test(body)) return null;   /* '㉠, ㉢ 순이다'·'㉠ ㉡ ㉢' 표 머리줄은 지문이 아니다 */
      if (s.charAt(1) !== ' ' && PBB_PART.test(body)) return null;                      /* '㉠은·㉠에'처럼 조사가 붙은 참조 */
      var circ = PBB_CIRC.indexOf(m[1]) >= 0;
      return { mk: m[1], body: body, fam: circ ? 'c' : 'a', ord: (circ ? PBB_CIRC : PBB_ALPHA).indexOf(m[1]) + 1 };
    }
    m = /^(Ⅰ|Ⅱ|Ⅲ|Ⅳ|Ⅴ|Ⅵ|Ⅶ|Ⅷ|Ⅸ|Ⅹ)\s*\.\s*([\s\S]+)$/.exec(s);
    if (m) return { mk: m[1] + '.', body: m[2].trim(), fam: 'r', ord: PBB_ROMAN.indexOf(m[1]) + 1 };
    return null;
  }
  function lrBogiSegs(lines) {
    var parts = [];
    lrPrep(lines).forEach(function (l) {
      lrSplitInline(l).forEach(function (one) { var t = String(one || '').trim(); if (t) parts.push(t); });
    });
    var segs = [], cur = null, last = null, stop = false;
    function stem(t) {
      if (!cur || cur.kind !== 'stem') { cur = { kind: 'stem', items: [] }; segs.push(cur); }
      cur.items.push(t);
    }
    function newBox(head) { cur = { kind: 'box', head: head || '', fam: '', items: [] }; segs.push(cur); last = null; }
    parts.forEach(function (t) {
      if (stop) return;
      /* A B C D 칸 표가 글자로 찌그러진 줄 — 같은 내용이 보기 버튼으로 이미 내려가므로
         그 줄과 뒤에 딸린 칸들(①②③④⑤ …)은 그리지 않는다 */
      if (/^A\s+B\s+C\s+D(\s+A\s+B\s+C\s+D)?/.test(t)) { stop = true; cur = null; return; }
      if (PBB_LBL_ONLY.test(t)) { newBox(t); return; }
      var lh = PBB_LBL_HEAD.exec(t);
      if (lh) { newBox(lh[1]); last = { body: lh[2].trim() }; cur.items.push(last); return; }
      var it = pbbItem(t);
      if (it) {
        var join = cur && cur.kind === 'box' && (!cur.fam || cur.fam === it.fam) &&
          (!last || last.ord === undefined || it.ord === last.ord + 1);
        if (!join) newBox('');
        cur.fam = it.fam; cur.items.push(it); last = it; return;
      }
      if (cur && cur.kind === 'box' && last && last.body !== undefined) {
        last.body = last.body + lrJoinSep(last.body, t) + t;   /* PDF에서 끊긴 지문 줄 잇기 */
        return;
      }
      cur = null; stem(t);
    });
    return segs;
  }
  function lrQBogiHtml(p, it) {
    var segs = lrBogiSegs(it.q);
    if (!segs.some(function (s) { return s.kind === 'box'; })) return lrLinesHtml(it.q, true, p.i, true);
    return segs.map(function (s) {
      if (s.kind === 'stem') return lrLinesHtml(s.items, true, p.i, true);
      var h = '<div class="print-bogi-box">' + (s.head ? '<span class="pbb-h">' + esc(s.head) + '</span>' : '');
      h += s.items.map(function (x) {
        if (!x.mk) return '<p class="pbb-p">' + hlBody(x.body, p.i, true) + '</p>';
        return '<div class="pbb-i"><b class="pbb-mk">' + esc(x.mk) + '</b><span>' + hlBody(x.body, p.i, true) + '</span></div>';
      }).join('');
      return h + '</div>';
    }).join('');
  }
  var LR = { id: '', sol: false, ans: {}, hist: {}, mode: 'print', back: null, tab: 'all', view: 'one', idx: 0 };
  var CIRC5 = '①②③④⑤⑥⑦⑧⑨⑩';
  /* ---------- 📄 자료실 빈칸(it.f) ----------
     · 자료실 빈칸 지문은 정답이 `it.s`에만 있어서, 전에는 직접 골라 풀 방법이 없고
       답안 표시에도 초록·빨강이 안 뜨었다 (수진 님 12/16 "빈칸 문제 선택버튼·답안 표시 초록") */
  /* 어느 빈칸은 직접 고르기가 어렵다(괄호가 여러 개) → 그때는 😊/😵 자기채점을 답안으로 친다 */
  var LRFILL_OK = '__ok__', LRFILL_NO = '__no__';
  function lrFillNorm(s) {
    return String(s == null ? '' : s)
      .replace(/^[\s(（\[]+|[\s)）\]]+$/g, '')
      .replace(/[\s]+/g, '')
      .replace(/[.。,·]+$/g, '');
  }
  /* 지문 속 '( A / B / C )' 괄호 보기 묶음을 모두 찾는다 */
  function lrFillGroups(t) {
    var s = String(t || ''), out = [], re = /\(([^()]{1,240})\)/g, m;
    while ((m = re.exec(s))) {
      if (m[1].indexOf('/') < 0) continue;
      var opts = m[1].split('/').map(function (x) { return x.trim(); }).filter(Boolean);
      if (opts.length >= 2) out.push(opts);
    }
    return out;
  }
  function lrFillAns(it) {
    var a = Array.isArray(it.s) ? it.s.slice() : (it.s ? [it.s] : []);
    a = a.filter(function (x) { return String(x || '').trim(); });
    return a.length === 1 ? String(a[0]) : '';
  }
  /* 정답 글의 앞머리(‘㉠’, ‘없다.’) — ‘㉠ — 설명’처럼 보기 기호만 적힌 정답도 고를 수 있게 */
  function lrFillAnsKeys(it) {
    var a = lrFillAns(it);
    if (!a) return [];
    var out = [lrFillNorm(a)], head = a.split(/\s*[—–-]\s*|\s+/)[0];
    if (head && lrFillNorm(head) !== out[0]) out.push(lrFillNorm(head));
    return out;
  }
  /* 버튼으로 바로 고를 수 있는 빈칸만 — 괄호 한 묶음 + 정답 한 덩어리 + 그 정답이 그 묶음 안에 그대로 있을 때 */
  function lrFillOpts(it) {
    if (!it || !it.f) return null;
    var gs = lrFillGroupsFor(it);
    if (!gs || gs.length !== 1) return null;
    var a = lrFillGroupAns(it, 0);
    return a ? gs[0] : null;
  }
  /* ---------- 📄 빈칸이 두 개 이상인 자료실 문항 (12/17 수진 님 IMG_5139·5145 "빈칸이 여러 개면 선택이 안 된다") ----------
     · 전에는 괄호 묶음이 2개 이상이면 lrFillOpts 가 null 을 돌려줘 **버튼이 하나도 안 생겼다**
     · 이제는 괄호 묶음마다 버튼 줄을 따로 두고(빈칸 1·빈칸 2 …) 고른 값을 LR.ans[key] = [값, 값] 로 둔다
     · 채점은 정답(it.s)에서 그 묶음의 답이 하나로 정해질 때만 한다 — '경우에 따라 다르다' 유형은
       억지로 틀렸다고 하지 않고 고른 값만 남긴 뒤 정답을 펼쳐 보여 준다 ('맞힘/틀림' 대신 '골랐어요') */
  function lrFillGroupsFor(it) {
    if (!it || !it.f) return null;
    var t = Array.isArray(it.t) ? it.t.join(' ') : String(it.t || '');
    var gs = lrFillGroups(t);
    return gs.length ? gs : null;
  }
  function lrFillAnsText(it) {
    var a = Array.isArray(it.s) ? it.s : (it.s ? [it.s] : []);
    return a.map(function (x) { return String(x == null ? '' : x); }).join(' ').trim();
  }
  /* 그 빈칸(묶음)의 정답 하나 — 정답 글 안에 그 보기가 그대로 들어 있을 때만. 정해지지 않으면 null */
  function lrFillGroupAns(it, gi) {
    var gs = lrFillGroupsFor(it);
    if (!gs || !gs[gi]) return null;
    var arr = Array.isArray(it.s) ? it.s : (it.s ? [it.s] : []);
    var txt = lrFillAnsText(it);
    if (!txt) return null;
    if (/→/.test(txt)) return null;
    /* 빈칸 개수와 같은 길이의 배열 정답 (예: cr44#02 ['내적 조합','익명 조합'], cr44#03 ['주권','주식']) */
    if (arr.length === gs.length && arr[gi] != null) {
      var sn = lrFillNorm(arr[gi]), sh = [];
      gs[gi].forEach(function (o) { if (sn.indexOf(lrFillNorm(o)) >= 0) sh.push(o); });
      if (sh.length === 1) return sh[0];
    }
    /* '(보기1) (보기2)'처럼 빈칸 순서대로 괄호로 적힌 정답 (예: '(전문증거) (원본증거)') */
    var pm = txt.match(/\([^()]+\)/g);
    if (pm && pm.length === gs.length) {
      var pn = lrFillNorm(pm[gi].slice(1, -1)), ph = [];
      gs[gi].forEach(function (o) { if (pn.indexOf(lrFillNorm(o)) >= 0) ph.push(o); });
      if (ph.length === 1) return ph[0];
    }
    var norm = lrFillNorm(txt), hits = [];
    gs[gi].forEach(function (o) { if (norm.indexOf(lrFillNorm(o)) >= 0) hits.push(o); });
    if (hits.length !== 1) return null;
    /* 같은 보기 묶음이 둘 이상인데 정답에 한 낱말만 적혀 있으면 어느 쪽인지 알 수 없다 (중복 카운트 방지) */
    var same = gs.filter(function (g) { return g.join('|') === gs[gi].join('|'); }).length;
    if (same > 1) {
      var uniq = {};
      gs[gi].forEach(function (o) { if (norm.indexOf(lrFillNorm(o)) >= 0) uniq[o] = 1; });
      if (Object.keys(uniq).length < same) return null;
    }
    return hits[0];
  }
  function lrFillAllAns(it) {
    var gs = lrFillGroupsFor(it), out = [];
    if (!gs) return out;
    gs.forEach(function (g, gi) { out.push(lrFillGroupAns(it, gi)); });
    return out;
  }
  /* 보기 기호(㉠·ⓐ)가 해설이 아니라 지문 줄로 정의된 빈칸 — '㉠ 단어' 줄을 버튼 이름으로 쓴다 */
  function lrFillDefs(it) {
    var lines = Array.isArray(it.t) ? it.t : (it.t ? [it.t] : []), map = {};
    lines.forEach(function (l) {
      var m = /^([㉠-㉯ⓐ-ⓩ])\s+(\S[\s\S]*)$/.exec(String(l || '').trim());
      if (m && !map[m[1]]) map[m[1]] = m[2].trim();
    });
    return map;
  }
  function lrFillBodyLines(it) {
    var lines = Array.isArray(it.t) ? it.t.slice() : [it.t];
    if (!lrFillGroupsFor(it)) return lines;
    /* 보기 정의 줄은 버튼으로 내려 보여 주므로 본문에서는 빼서 같은 글을 두 번 보이지 않는다 */
    return lines.filter(function (l) { return !/^[㉠-㉯ⓐ-ⓩ]\s+\S/.exec(String(l || '').trim()); });
  }
  function lrFillLabel(o, defs) {
    var w = String(o == null ? '' : o).trim(), d = defs[w];
    return d ? (w + ' ' + d) : w;
  }
  function lrFillRight(it, picked) {
    if (picked === undefined || picked === null) return false;
    if (Array.isArray(picked)) return lrFillMultiState(it, picked) === 'ok';
    if (picked === LRFILL_OK) return true;
    if (picked === LRFILL_NO) return false;
    var a = lrFillAns(it);
    return !!a && lrFillAnsKeys(it).indexOf(lrFillNorm(picked)) >= 0;
  }
  /* 빈칸 여러 개 — 고른 값 배열로 맞힘(ok)·틀림(no)·채점 못 함(pick)을 가린다 */
  function lrFillMultiState(it, arr) {
    var gs = lrFillGroupsFor(it);
    if (!gs || !Array.isArray(arr)) return '';
    var ans = lrFillAllAns(it), allDone = true, ok = true;
    for (var i = 0; i < gs.length; i++) {
      var cur = arr[i];
      if (cur === undefined || cur === null || cur === '') { allDone = false; continue; }
      if (ans[i] === null) { allDone = false; continue; }   /* 정답이 하나로 안 정해지는 묶음 → 채점하지 않는다 */
      if (lrFillNorm(cur) !== lrFillNorm(ans[i])) ok = false;
    }
    if (!allDone) return 'pick';
    return ok ? 'ok' : 'no';
  }
  /* 답 하나로 초록·빨강을 정한다 — OX·4지선다·빈칸 모두 이 자로 판정한다 */
  function lrPickState(it, picked) {
    if (picked === undefined || picked === null) return '';
    if (Array.isArray(picked)) return it.f ? lrFillMultiState(it, picked) : '';
    if (it.f) return lrFillRight(it, picked) ? 'ok' : 'no';
    var correct = it.k === 'q' ? libCorrectIdx(it) : ((it.a || '').trim());
    return String(picked) === String(correct) ? 'ok' : 'no';
  }
  function lrPickRight(it, picked) { return lrPickState(it, picked) === 'ok'; }
  /* ---------- 💾 자료실 풀이 기록 영구 저장 (수진 님 12/16 "닫았다 열면 초록·빨강이 다 사라진다")
     · 오답 다시 풀기(LR.mode === 'wrong')는 연습이라 기록을 남기지 않는다 — 프린트 풀이만 저장 */
  function lrAnsRemember(key, val) {
    if (!key || LR.mode === 'wrong') return;
    if (val === undefined) delete LR.hist[key]; else LR.hist[key] = val;
    if (!S.lans || typeof S.lans !== 'object') S.lans = {};
    if (val === undefined) delete S.lans[key]; else S.lans[key] = val;
    /* 다시 풀기 시작하면 초기화·억제 표시를 해제 */
    if (LR.id && S.lreset && S.lreset[LR.id]) delete S.lreset[LR.id];
    if (S.lsup && S.lsup[key]) delete S.lsup[key];
    save();
  }
  function lrSolRemember(key, open) {
    if (!key || LR.mode === 'wrong') return;
    if (!S.lopen || typeof S.lopen !== 'object') S.lopen = {};
    S.lopen[key] = !!open;
    save();
  }
  /* 😊/😵 자기채점으로 푼 빈칸 — 그 카드의 버튼 두 개에 지금 상태를 칠한다 */
  function lrFillBtnPaint(card, key) {
    if (!card) return;
    var box = card.querySelector('.lr-rate');
    if (!box) return;
    var v = LR.ans[key];
    $$('.lr-rb', box).forEach(function (b) {
      var on = (b.getAttribute('data-lrr') === '1') ? (v === LRFILL_OK) : (v === LRFILL_NO);
      b.classList.toggle('on', !!on);
    });
  }
  /* ↺ 풀이 초기화 — 그 프린트의 답안·열린 해설만 처음으로 (오답노트·복습 기록은 그대로) */
  function lrResetPrint() {
    var id = LR.id;
    if (!id) return;
    var pre = 'lib:' + id + ':', n = 0;
    Object.keys(S.lans || {}).forEach(function (k) { if (k.indexOf(pre) === 0) { delete S.lans[k]; n++; } });
    Object.keys(LROPEN || {}).forEach(function (k) { if (k.indexOf(pre) === 0) delete LROPEN[k]; });
    Object.keys(S.lopen || {}).forEach(function (k) { if (k.indexOf(pre) === 0) delete S.lopen[k]; });
    Object.keys(LR.ans || {}).forEach(function (k) { if (k.indexOf(pre) === 0) delete LR.ans[k]; });
    Object.keys(LR.hist || {}).forEach(function (k) { if (k.indexOf(pre) === 0) delete LR.hist[k]; });
    /* v7.3.99: 초기화한 프린트는 옛 쌍둥이 기록(S.qd)에서 다시 살아나지 않는다 */
    if (!S.lreset || typeof S.lreset !== 'object') S.lreset = {};
    if (!S.lsup || typeof S.lsup !== 'object') S.lsup = {};
    S.lreset[id] = 1;
    var p = PRINT_BY[id];
    if (p) (p.x || []).forEach(function (it) {
      if (it.k !== 'q' && it.k !== 's') return;
      var key = itemKeyFor(p, it);
      if (it.tw && S.qd && S.qd[it.tw]) S.lsup[key] = 1;
    });
    LR.sol = false;
    save();
    lrRender();
    toast(n ? ('이 프린트 풀이를 처음부터 다시 할 수 있어요 (' + n + '개 지움)') : '이 프린트에는 지울 풀이가 없어요');
    sfx('tap');
  }
  /* v7.3.99: 12/16 아침 이전에 푼 자료실 기록은 S.lans에 없다 — 연결된 쌍둥이 문제은행 기록(S.qd[tw]·S.qok[tw])이
     마지막에 맞힘이고 오답노트에 없으면, 그 칸을 정답으로 되살려 답안 표시 그리드에 초록색을 유지한다 */
  function lrCorrectToken(it) {
    if (it.k === 'q') { var ci = libCorrectIdx(it); return ci >= 0 ? String(ci) : ''; }
    if (it.f) return lrFillAns(it);
    return (it.a || '').trim();
  }
  function lrRestoreFromTwins(p) {
    if (!p) return 0;
    if (S.lreset && S.lreset[p.i]) return 0;
    var n = 0;
    (p.x || []).forEach(function (it) {
      if (it.k !== 'q' && it.k !== 's') return;
      var key = itemKeyFor(p, it);
      if (LR.hist[key] !== undefined) return;
      if (S.lsup && S.lsup[key]) return;
      if (!it.tw) return;
      var r = S.qd && S.qd[it.tw];
      var okTwin = r ? (Number(r[2]) === 1) : !!(S.qok && S.qok[it.tw] > 0);
      if (!okTwin) return;
      if (S.wrong && (S.wrong[key] || S.wrong[it.tw])) return;
      var tok = lrCorrectToken(it);
      if (tok === '') return;
      LR.hist[key] = tok; n++;
    });
    return n;
  }
  function libCorrectIdx(it) {
    var a = (it.a || '').trim();
    return a ? CIRC5.indexOf(a.charAt(0)) : -1;
  }
  function lrAnsState(p, it) {
    var k = itemKeyFor(p, it);
    var picked = LR.ans[k];
    var correct = it.k === 'q' ? libCorrectIdx(it) : ((it.a || '').trim() || '');
    var done = picked !== undefined || LR.sol;
    return { k: k, picked: picked, correct: correct, done: done, right: lrPickRight(it, picked) };
  }
  function lrBadgeHtml(p, it, st) {
    var a = (it.a || '').trim();
    if (it.k === 's' && !a && !it.f) return '';   /* 정답 없는 보충지문 목록은 배지를 두지 않는다 */
    if (it.f && !a) {
      /* 빈칸 지문 — 고르거나 자기채점하면 그 자리에서 맞힘·틀림이 보인다.
         빈칸이 여러 개인데 정답이 하나로 안 정해지는 문항은 '골랐어요'로만 (억지로 틀렸다고 하지 않는다) */
      if (st.picked === undefined) return '<span class="lr-ans fill">빈칸</span>';
      var fs = lrPickState(it, st.picked);
      if (fs === 'ok') return '<span class="lr-ans o">맞힘 ✓</span>';
      if (fs === 'no') return '<span class="lr-ans x">틀림 ✗</span>';
      return '<span class="lr-ans fill">골랐어요 ✓</span>';
    }
    if (!st.done) return '<span class="lr-ans todo">눌러서 풀기</span>';
    if (a === 'O' || a === 'X') return '<span class="lr-ans ' + (a === 'O' ? 'o' : 'x') + '">정답 ' + a + '</span>';
    if (it.k === 'q' && a) return '<span class="lr-ans">정답 ' + esc(a) + (it.an ? ' ' + esc(it.an) : '') + '</span>';
    if (it.f) return '<span class="lr-ans fill">빈칸</span>';
    return '';
  }
  function lrCardHead(p, it, st) {
    return '<div class="lr-hh"><span class="lr-n' + (it.k === 's' ? ' s' : '') + '">' + esc(it.n) + '</span>' +
      '<span class="lr-pg">p.' + it.p + '</span>' + lrBadgeHtml(p, it, st) + '</div>';
  }
  /* 문제 카드 — 보기를 직접 눌러 푼다 */
  /* 해설·빈칸 정답 토글 — 열림/닫힘 상태를 카드별로 기억하고, 라벨도 함께 바꾼다
     (수진 님 12/05: '한 번 더 클릭하면 해석 안 보이게 해줘') */
  var LROPEN = {};
  function lrSolIsOpen(key, done) { return !!(LR.sol || LROPEN[key] === true); }
  function lrSolLabel(it, open) {
    if (it.f) return open ? '정답·해설 접기' : '빈칸 정답 보기';
    return open ? '해설 접기' : '해설 보기';
  }
  function lrSumHtml(it, open) {
    var lc = lrSolLabel(it, false), lo = lrSolLabel(it, true);
    return '<summary data-lc="' + esc(lc) + '" data-lo="' + esc(lo) + '">' + esc(open ? lo : lc) + '</summary>';
  }
  /* 해설(it.e) — [[핵심구문]]과 PDF 굵은 글씨는 노란 형광펜, 판례 결론은 ⭕/▲ 구분 */
  function lrExpHtml(it, bid) {
    /* v7.3.23: 빈칸 지문(it.f)도 사람이 정한 ⭕/△ 표(PN_OX)를 쓴다 — 전에는 O/X 지문에만 표를 적용해
       빈칸 지문 해설이 기계 규칙('…아니라' 뒤 낱말은 빨강)으로 색이 붙었다 (cr17#07 '살인죄')
       v7.3.100 (12/17): 자료실 4지선다(위클리 테스트) 해설에도 같은 표를 쓴다 — 표가 있는데도 안 먹었다 (cr22#07 '법인') */
    var out = pnWith(libPnCtx(it, bid), function () { return kwWith(libKwMap(it, bid), function () { return lrExpHtml0(it, bid); }); });
    out = /^pol/.test(String(bid || '')) ? out : hlShapeOnce(out);   /* v7.3.87: 낱말당 도형 한 번 */
    return hlUnifyColors(hlContrastDemote(out));
  }
  function lrExpHtml0(it, bid) {
    var e = it.e;
    if (!e) return '';
    var oxHead = it.k === 's' && !it.sec && /^[OX]$/.test(String(it.a || '').trim());
    var lines = Array.isArray(e) ? e : String(e).split('\n');
    var h = '';
    lines.forEach(function (t) {
      var x = String(t || '').trim();
      if (x && oxHead) { x = x.replace(/^[OX]\s*예요\s*[.。]\s*/, ''); oxHead = false; }
      if (!x) return;
      /* 원문 교정 안내("원문 '일곱가지'는 '일곱 가지'로 띄어 썼어요.")는 해설 본문이 아니라
         작은 회색 주석으로 따로 — 본문과 같은 흰 글씨라 구분이 안 됐다 (수진 님 12/07 IMG_4300) */
      var cls = /^[💡⭐]/.test(x) ? ' class="lr-tip-p"' : (ORIG_NOTE.test(x) ? ' class="lr-orig-note"' : '');
      h += '<p' + cls + '>' + (cls ? hlText(x, bid) : lrSentBr(hlText(x, bid))) + '</p>';
    });
    return h;
  }
  /* 한 문장 한 줄: '…해요. 다음 문장' → 줄바꿈 (형광펜이 '…요'에서 끝나도). '(대법 …)' 인용 앞에서는 끊지 않는다 */
  function lrSentBr(html) { return String(html).replace(/([요다])((?:<\/(?:mark|span|b)>)*)\.\s+(?=[^\s(])/g, '$1$2.<br>'); }
  /* 해설 끝에 붙는 '원문 …' 교정 안내 줄 — 본문과 섞이지 않게 작은 회색 주석으로 그린다 */
  var ORIG_NOTE = /^원문\s*['‘"“]/;
  function lrHasExp(it) {
    var e = it.e;
    return !!(e && String(Array.isArray(e) ? e.join('') : e).trim());
  }
  /* ---------- 프린트 문제 해설 머리 (수진 님 12/06 IMG_4151) ----------
     "두문자도 하나도 없고 뭐가 답인지도 모르겠음 해설 봐도 이해가 안 됨"
     · 해설을 열면 맨 위에 `정답 N번` + 그 선지가 맞는/틀린 문장인지 한 줄 결론
     · 보기 버튼에도 ⭕(옳은 설명) / ▲(틀린 설명) 판정을 붙인다 */
  var POS_STEM = /(옳은\s*것|맞는\s*것|옳바른\s*것|적절한\s*것|바른\s*것|타당한\s*것|옳은\s*설명|맞는\s*설명)/;
  function prStem(it) { return String((it.q || []).join(' ')).replace(/\s+/g, ' '); }
  function prNegQ(it) {
    var t = prStem(it), j = t.lastIndexOf('?');
    if (j < 0) return false;
    return NEG_STEM.test(t.slice(Math.max(0, j - 80), j + 1));
  }
  function prPosQ(it) {
    var t = prStem(it), j = t.lastIndexOf('?');
    if (j < 0) return false;
    return POS_STEM.test(t.slice(Math.max(0, j - 80), j + 1));
  }
  /* 지문형(보기가 문장)인지 — 개념·학자 고르기 문제에는 ⭕/▲ 판정을 붙이지 않는다 */
  function prStmtOpts(it) {
    var o = it.o || [], n = 0;
    for (var i = 0; i < o.length; i++) if (OX_SENT.test(String(o[i]))) n++;
    return o.length >= 3 && n >= 3;
  }
  function lrAnsBox(it) {
    var ci = libCorrectIdx(it);
    if (ci < 0) return '';
    var letter = CIRC5.charAt(ci);
    var opt = String((it.o || [])[ci] || '').replace(/^[①-⑩]\s*/, '');
    var neg = prNegQ(it), pos = prPosQ(it);
    var stmt = prStmtOpts(it) && (neg || pos);
    var kind = '', t = '';
    if (stmt) {
      kind = neg ? 'neg' : 'pos';
      t = neg ? '이 선지가 <b>틀린 문장</b>이에요 — 나머지 보기는 옳아요'
              : '이 선지가 <b>맞는 문장</b>이에요 — 나머지 보기는 틀려요';
    } else {
      var short = opt.length > 42 ? opt.slice(0, 41) + '…' : opt;
      kind = 'pos';
      t = short ? '<b>' + esc(short) + '</b>' : '이 번호가 정답이에요';
    }
    return '<div class="lr-akey ' + kind + '"><span class="lr-akey-k">정답 ' + esc(letter) + '</span>' +
      '<span class="lr-akey-t">' + t + '</span></div>';
  }
  /* 프린트 카드의 두문자 — 문제은행 MN 목록에서 이 카드와 맞는 것을 찾는다
     v7.3.101 (수진 님 12/17): 전에는 해설(it.e)까지 통째로 뒤져 오매칭이 났다 — cr20#07 '친족상도례 손괴 제외'
     지문에는 장물이 없는데 해설의 준용 죄명 '장물(§365)'만 보고 '취운보알'이 함께 떴다.
     문제은행 mnFor와 같은 기준으로 지문·정답에서만 맞추고 1장만(점수 높은 것) 띄운다. */
  function printSubj(p) { return (p && String(p.i).indexOf('park') === 0) ? 'cri' : 'crim'; }
  /* 시험지 제목으로 형법/형사소송법을 가른다 — 자료실은 아직 믿을 만하게 못 가르므로(증거법 시험지 제목에 '증거'가 없기도 하다)
     분야 검사를 건너뛴다: 형소법 카드가 형법 지문에 붙을 수 있으나, 이는 종전과 같고 1장으로 좁힌 것이 더 크다 */
  /* 자료실 카드를 문제은행 문항 모양으로 — 매칭 대상은 지문·정답 (해설은 마지막 수단)
     · 4지선다(k==='q'): 지문 + 정답 선지
     · 빈칸(f)·OX: 지문 + 정답(it.s)
     withExp=true일 때만 해설(it.e)까지 넣는다 */
  function lrAsQ(p, it, withExp, minHit) {
    var o = [], a = 0, stem = '';
    if (it.k === 'q') {
      stem = [].concat(it.q || [], it.t || []).join(' ');
      o = it.o || [];
      var ci = libCorrectIdx(it);
      a = ci >= 0 ? ci : 0;
    } else if (it.f) {
      stem = [].concat(it.q || [], it.t || [], it.s || []).join(' ');
    } else {
      stem = [].concat(it.q || [], it.t || []).join(' ');
    }
    if (withExp) stem += ' ' + [].concat(it.e || [], it.s || []).join(' ');   /* 4지선다 해설은 it.s 에 있다 */
    return { i: 'lib:' + p.i + ':' + it.n, s: printSubj(p), q: stem, o: o, a: a, hint: '', c: p.i, u: 0, _field: '', _minHit: minHit || 3 };
  }
  /* 두문자를 띄울지 — '반항 억압'(강도 성립요건) 카드가 상상적 경합 문항에 '폭행·협박'만 보고 붙던 오매칭 (수진 님 12/17)
     · 여러 낱말이 맞으면 그대로 · 한 낱말만 맞았는데 그게 어느 죄에나 나오는 말(폭행·협박·상해…)이면 카드 이름에 그 말이 있어야 인정 */
  var MN_GENERIC = { '폭행': 1, '협박': 1, '상해': 1, '사기': 1, '절도': 1, '강도': 1, '횡령': 1, '배임': 1, '공갈': 1,
    '살인': 1, '체포': 1, '구속': 1, '증거': 1, '자백': 1, '명예': 1, '모욕': 1, '업무': 1, '주거': 1, '장물': 1,
    '미수': 1, '기수': 1, '고의': 1, '과실': 1, '공범': 1, '교사': 1, '방조': 1, '예비': 1, '음모': 1, '친족': 1,
    '재물': 1, '손괴': 1, '유형력': 1, '위력': 1, '기망': 1, '처분': 1, '점유': 1, '횡령죄': 1, '사기죄': 1, '절도죄': 1, '명예훼손': 1, '명예훼손죄': 1, '모욕죄': 1, '폭행죄': 1, '상해죄': 1, '협박죄': 1, '강간': 1, '강간죄': 1, '강제추행': 1, '주거침입': 1, '주거침입죄': 1, '업무방해': 1, '업무방해죄': 1, '배임죄': 1, '강도죄': 1, '살인죄': 1, '공갈죄': 1 };
  function mnGenericOnly(m, txt) {
    var hits = (m.hit || []).filter(function (h) { return h && txt.indexOf(h) >= 0; });
    if (!hits.length) return false;                              /* 두문자 이름(k)으로 걸린 카드는 건드리지 않는다 */
    if (hits.length >= 2) return false;
    var parts = String(hits[0]).replace(/\s/g, '').split(/[·,\/]/).filter(Boolean);
    var generic = parts.length > 0 && parts.every(function (x) { return MN_GENERIC[x] || MN_GENERIC[x.replace(/죄$/, '')]; });
    if (!generic) return false;
    var kk = String(m.k || '').replace(/\s/g, '');
    return !parts.some(function (x) { return kk.indexOf(x) >= 0; });
  }
  function mnPick(p, it, withExp, minHit, filterGeneric) {
    var q = lrAsQ(p, it, withExp, minHit), txt = String(q.q || '');
    var cands = mnDedupe(mnList().filter(function (m) {
      var no = (S.mnNo && typeof S.mnNo === 'object') ? S.mnNo : {};
      if (no[q.i + '|' + m.id]) return false;
      return mnMatchesQ(m, q) && !(filterGeneric && mnGenericOnly(m, txt));
    }));
    if (cands.length > 1) cands.sort(function (a, b) { return mnScore(b, q) - mnScore(a, q); });
    return cands.slice(0, 1);
  }
  /* 1장만 — 지문·정답에서 먼저 찾고, 거기서 못 찾았을 때만 해설까지 본다
     (해설만 보고 붙던 카드는 245건이라 아예 버리면 '두문자가 하나도 없다'가 된다 — 12/06 지적) */
  function mnForPrint(p, it) {
    if (!p || !it) return [];
    var hit = mnPick(p, it, false, 1, true);    /* 1차에서도 일반 죄명('사기죄' 등) 1개만으로 붙는 오매칭은 제외 (12/18) */
    if (hit.length) return hit;
    /* 해설까지 볼 때는 죄명 하나만 스친 카드(강도죄 → '반항 억압')를 뺀다 — cr20#21 상상적 경합 문항 (12/17) */
    return mnPick(p, it, true, 3, true);
  }
  /* 해설을 열었을 때 보기 버튼에 ⭕(옳은 설명)/▲(틀린 설명) 판정을 붙인다 */
  function lrPaintVerdicts(key) {
    if (!key) return;
    var rec = LIBITEM[key];
    if (!rec || !rec.it || rec.it.k !== 'q') return;
    var it = rec.it, vNeg = prNegQ(it);
    if (!(vNeg || prPosQ(it)) || !prStmtOpts(it)) return;
    var correct = libCorrectIdx(it), card = null;
    $$('.lr-item').forEach(function (c) { if (!card && c.getAttribute('data-item') === key) card = c; });
    if (!card) return;
    $$('.lr-opt', card).forEach(function (b) {
      if (b.querySelector('.lr-vv')) return;
      var i = Number(b.getAttribute('data-oi'));
      var isRight = (i === correct) ? !vNeg : vNeg;   /* 12/15 고침: 부정형이면 정답 보기가 '틀린 문장'(X), 나머지가 옳은 문장(O) — 12/07부터 거꾸로였음 */
      var wrap = document.createElement('span');
      wrap.className = 'lr-vw';   /* 12/15 ③: 판정 칩 + '정답' 배지를 한 덩어리로 묶어 줄바꿈 방지 */
      var span = document.createElement('span');
      span.className = 'lr-vv ' + (isRight ? 'o' : 'x');
      span.textContent = isRight ? 'O' : 'X';   /* 12/15 ③: ⭕/▲ → O/X 글자 칩 */
      wrap.appendChild(span);
      if (i === correct) {
        var em = document.createElement('em');
        em.className = 'lr-vans';
        em.textContent = '정답';
        wrap.appendChild(em);
      }
      b.appendChild(wrap);
    });
  }
  /* 🔎 쉬운 예 — 자료실 문항에는 없으니 쌍둥이(tw) 문제은행 문항의 ex를 가져온다 (수진 님 12/17)
     순서: it.ex → it.tw의 ex · 앞의 '예) '는 떼고, 해설과 같은 형광펜(pnWith + hlText + hlShapeOnce)을 쓴다 */
  function lrExText(it) {
    var t = (it && it.ex) ? String(it.ex) : '';
    if (!String(t).trim()) { var tw = libTwin(it); t = (tw && tw.ex) ? String(tw.ex) : ''; }
    return String(t || '').replace(/^(?:\s*예\s*\)\s*)+/, '').trim();
  }
  function lrExHtml(it, bid) {
    var txt = lrExText(it);
    if (!txt) return '';
    var out = pnWith(libPnCtx(it, bid), function () {
      return '<div class="lr-ex"><span class="lr-ex-k">🔎 쉬운 예</span>' + hlText(txt, bid) + '</div>';
    });
    return hlUnifyColors(hlContrastDemote(hlShapeOnce(out)));
  }
  function lrMnHtml(p, it) {
    var mns = mnForPrint(p, it);
    if (!mns.length) return '';
    return '<div class="lr-mn"><span class="lr-mn-h">🔤 암기 두문자</span>' +
      mns.map(function (m) {
        return '<div class="lr-mn-row"><b>' + esc(m.k) + '</b>' +
          (m.m ? '<i>' + esc(m.m) + '</i>' : '') + '</div>';
      }).join('') + '</div>';
  }
  /* 📄 자료실 빈칸 채점 줄 — 정답을 확인한 뒤 스스로 채점해 간격 반복에 넣는다 (2026-12-10) */
  function lrRateHtml(p, it) {
    var k = itemKeyFor(p, it), cur = LR.ans[k];
    /* 😊/😵로 답을 삼은 빈칸은 다시 열었을 때도 누른 쪽이 켜져 있고 또 누르지 않게 (12/16) */
    var rated = (cur === LRFILL_OK || cur === LRFILL_NO);
    return '<div class="lr-rate" data-lrk="' + esc(k) + '" data-lrs="' + esc((p && (p.sub || p.s)) || '') + '"' + (rated ? ' data-done="1"' : '') + '>' +
      '<span>떠올렸나요?</span>' +
      '<button type="button" class="lr-rb ok' + (cur === LRFILL_OK ? ' on' : '') + '" data-lrr="1">😊 맞혔어요</button>' +
      '<button type="button" class="lr-rb no' + (cur === LRFILL_NO ? ' on' : '') + '" data-lrr="0">😵 헷갈렸어요</button></div>';
  }
  /* 빈칸 정답 + 해설을 한 토글로 — 한 번 더 누르면 접힌다 */
  function lrSolBlock(p, it, st) {
    var ans = (it.s && it.s.length) ? it.s : null, hasExp = lrHasExp(it), hasEx = !!lrExText(it);
    if (!ans && !hasExp && !hasEx) return '';
    var open = lrSolIsOpen(st.k, st.done);
    var h = '<details class="lr-sol" data-lsol="' + esc(st.k) + '"' + (open ? ' open' : '') + '>' + lrSumHtml(it, open) +
      '<div class="lr-solb" data-um="' + esc(p.i + '#' + it.n) + '">';
    h += lrOxAnsBox(it);
    h += lrLawHtml(p, it);
    /* 정답·요약(it.s)도 같은 PN_OX 표로 색을 정한다 — 표가 없으면 기계 규칙 (12/17 cr22#07 '법인'이 초록으로만 나왔다) */
    var sumH = ans ? '<div class="lr-fill"><b>정답</b><div class="lr-ansbody">' + hlContrastDemote(pnWith(libPnCtx(it, p.i), function () { return kwWith(libKwMap(it, p.i), function () { return lrLinesHtml(ans, true, p.i); }); })) + '</div></div>' : '';
    var eh = lrExpHtml(it, p.i);
    var exH = lrExHtml(it, p.i);
    /* v7.3.102 (L-05): 한 카드 안 해설·정답요약·쉬운 예의 같은 낱말 색을 한 번에 통일한다 */
    if (eh || exH || sumH) {
      var up = hlUnifyColors(sumH + '\u0007' + eh + '\u0007' + exH).split('\u0007');
      sumH = up[0] || ''; eh = up[1] || ''; exH = up[2] || '';
    }
    h += sumH;
    h += eh;
    h += exH;
    h += lrEthHtml(it);
    h += lrMnHtml(p, it);
    /* 📄 정답·해설을 펼쳐 '정답을 확인'했으니 스스로 채점할 수 있게 (2026-12-10) */
    if (hasExp || ans || it.a || (it.o && it.o.length) || hasEx) h += lrRateHtml(p, it);
    h += lrSolMemoHtml(p, it);
    if (open && !/^park/.test(String(p.i || ''))) h += pnTipHtml(st.k, eh);   /* 접힌 해설에서 '처음 한 번'을 써 버리지 않게 */
    return h + '</div></details>';
  }
  /* ---------- 📝 해설을 펼치면 내 메모도 같이 (수진 님 12/08 "메모 써 놓은 거 해설 보기 할 때 펼쳐졌으면") ----------
     · 한 장씩 보기는 카드 안 메모칸을 감추고 하단 📝 버튼으로만 쓰므로, 해설 안에 읽기용으로 보여 준다
       (전체 보기는 카드 아래 메모칸이 이미 펼쳐져 있다)
     · 오답 다시 풀기(v7.1)도 같다 — 카드 아래 메모칸은 풀기 전에 접혀 있고, 풀고 나면 해설 안에 보인다
     · 해설이 닫혀 있을 때(풀기 전)는 보이지 않는다 — 내 메모가 정답 힌트가 되지 않게
     · 누르면 메모 시트가 열려 바로 고친다. 메모가 없으면 상자를 감춘다 */
  function lrSolMemoHtml(p, it) {
    if (LR.view !== 'one' && LR.mode !== 'wrong') return '';
    var k = itemKeyFor(p, it), v = String(memoTxt(k) || '').trim();
    return '<div class="lr-solmemo' + (v ? '' : ' hidden') + '" data-smk="' + esc(k) + '" role="button" tabindex="0">' +
      '<span class="lr-solmemo-h">📝 내 메모<i>눌러서 고치기</i></span>' +
      '<div class="lr-solmemo-t">' + esc(v) + '</div></div>';
  }
  function lrSolMemoPaint(key, val) {
    if (!key) return;
    var v = String(val != null ? val : (memoTxt(key) || '')).trim();
    $$('.lr-solmemo').forEach(function (b) {
      if (b.getAttribute('data-smk') !== key) return;
      b.classList.toggle('hidden', !v);
      var t = b.querySelector('.lr-solmemo-t');
      if (t) t.textContent = v;
    });
  }
  /* 오답 다시 풀기: 해설 속 메모 상자를 누르면 그 카드 아래 메모칸을 펼쳐 바로 고친다 */
  function lrInlineMemoOpen(key) {
    var box = null;
    $$('#lrBody .qmemo').forEach(function (b) { if (!box && b.getAttribute('data-mk') === key) box = b; });
    if (!box) return;
    var bd = box.querySelector('.qmemo-b'), hd = box.querySelector('.qmemo-h'), ta = box.querySelector('.qmemo-in');
    if (bd && hd && bd.classList.contains('hidden')) hd.click();
    else if (ta) { try { ta.focus(); } catch (e) { /* 초점 실패는 무시 */ } }
    /* 이어 쓰기: 글자 커서를 메모 끝에 (앞에 끼어 써지지 않게) */
    if (ta) { try { var L = ta.value.length; ta.setSelectionRange(L, L); ta.scrollTop = ta.scrollHeight; } catch (e) { /* 선택 불가 */ } }
    try { box.scrollIntoView({ block: 'center' }); } catch (e) { /* 오래된 브라우저 */ }
  }
  /* 자료실 형사법(cr…) 카드의 법 개정 안내 — 문제 풀기 해설과 같은 LAW_NOTES 를 카드 글 전체에 비춰 본다 */
  function lrLawHtml(p, it) {
    if (!p || !it || !/^cr\d/.test(String(p.i || ''))) return '';
    return lawNoteHtml({ s: 'crim' }, [].concat(it.q || [], it.o || [], it.t || [], it.s || [], it.e || []).join(' '));
  }
  /* OX 지문 해설 머리 — 정답 O/X와 한 줄 결론 */
  function lrOxAnsBox(it) {
    var a = (it.a || '').trim();
    if (a !== 'O' && a !== 'X') return '';
    return '<div class="lr-akey ' + (a === 'O' ? 'pos' : 'neg') + '">' +
      '<span class="lr-akey-k">정답 ' + a + '</span>' +
      '<span class="lr-akey-t">' + (a === 'O' ? '옳은 지문이에요' : '틀린 지문이에요') + ' — 아래 해설에서 왜인지 확인</span></div>';
  }
  /* 해설 속 정리 표 — 원본 PDF의 <...> 범죄인분류 표를 HTML 표로 (수진 님 12/06 IMG_4168·IMG_4169) */
  function lrEthHtml(it) {
    if (!it || !it.eth) return '';
    return '<div class="lr-tblwrap lr-etblwrap">' + it.eth + '</div>';
  }
  /* (A)(B)(C)(D) 칸 채우기 문제 — 보기가 4개 기호 묶음이면 어느 기호가 어느 칸인지 알려 준다 */
  function prABCDQ(it) {
    var t = (it.q || []).join(' ');
    if (!/\(\s*A\s*\)/.test(t) || !/\(\s*D\s*\)/.test(t)) return false;
    var o = it.o || [], n = 0;
    for (var i = 0; i < o.length; i++) {
      var b = String(o[i]).replace(/^[①-⑩]\s*/, '').trim();
      if (/^[㉠-㉩ⓐ-ⓩㄱ-ㅎ](\s*[,·]?\s*[㉠-㉩ⓐ-ⓩㄱ-ㅎ]){3}$/.test(b)) n++;
    }
    return n >= 3;
  }
  /* 지문도 내가 칠하는 표시 구역 — 해설(…'#n')과 키를 나눠 지문은 끝에 ':b'를 붙인다 (12/17 수진 님 IMG_5133:
     지문을 골라도 칠하기 막대가 안 떴다 — data-um 이 해설에만 있었다) */
  function umBodyKey(p, it) { return p.i + '#' + it.n + ':b'; }
  function lrQHtml(p, it) {
    var st = lrAnsState(p, it), correct = libCorrectIdx(it);
    var h = '<div class="lr-item qz" data-item="' + esc(st.k) + '">' + lrCardHead(p, it, st) +
      '<div class="lr-body" data-um="' + esc(umBodyKey(p, it)) + '">' + lrQBogiHtml(p, it) + '</div>';
    if (it.o && it.o.length) {
      /* 해설을 열면 보기마다 ⭕(옳은 설명) · ▲(틀린 설명) 판정을 붙인다 (수진 님 12/06 IMG_4151) */
      var vNeg = prNegQ(it), vPos = prPosQ(it);
      var showV = !!(LR.sol || st.picked !== undefined) && prStmtOpts(it) && (vNeg || vPos);
      h += '<div class="lr-btns">';
      if (prABCDQ(it)) h += '<p class="lr-abcd">보기 기호 순서 — <b>A B C D</b></p>';
      it.o.forEach(function (o, i) {
        var m = /^([①-⑩])\s*(.*)$/.exec(o);
        var mark = m ? m[1] : '', body = m ? m[2] : o;
        var cls = 'lr-opt';
        if (st.picked !== undefined) {
          if (i === st.picked) cls += (i === correct) ? ' ok' : ' no';
          else if (i === correct) cls += ' ans';
        } else if (LR.sol && i === correct) cls += ' ans';
        var vh = '';
        if (showV) {
          var isRight = (i === correct) ? !vNeg : vNeg;   /* 부정형 문제면 정답 보기가 '틀린 문장' (12/15 고침: 12/07부터 거꾸로였음) */
          /* 12/15: '정답' 배지는 칩 안이 아니라 칩 옆에 (다른 그리기 경로 lrPaintVerdicts 와 같게) */
          vh = '<span class="lr-vw"><span class="lr-vv ' + (isRight ? 'o' : 'x') + '">' + (isRight ? 'O' : 'X') + '</span>' +
            (i === correct ? '<em class="lr-vans">정답</em>' : '') + '</span>';
        }
        h += '<button class="' + cls + '" type="button" data-lopt="' + esc(st.k) + '" data-oi="' + i + '">' +
          '<b>' + esc(mark) + '</b><span>' + esc(body) + '</span>' + vh + '</button>';
      });
      h += '</div>';
    } else {
      h += '<p class="lr-tabn">이 문제는 보기가 표(A·B·C·D 칸)로 짜여 있어요. <b>원본 PDF p.' + it.p + '</b>에서 확인해 주세요.</p>';
    }
    if (it.s && it.s.length) {
      var qOpen = lrSolIsOpen(st.k, st.done);
      h += '<details class="lr-sol" data-lsol="' + esc(st.k) + '"' + (qOpen ? ' open' : '') + '>' + lrSumHtml(it, qOpen) +
        '<div class="lr-solb" data-um="' + esc(p.i + '#' + it.n) + '">' + lrAnsBox(it) + lrLawHtml(p, it) + hlContrastDemote(pnWith(libPnCtx(it, p.i), function () { return kwWith(libKwMap(it, p.i), function () { return lrLinesHtml(it.s, true, p.i); }); })) + lrEthHtml(it) + lrExHtml(it, p.i) + lrMnHtml(p, it) +
        lrRateHtml(p, it) + lrSolMemoHtml(p, it) + '</div></details>';
    } else if (LR.sol || st.picked !== undefined) {
      var qOpen2 = lrSolIsOpen(st.k, st.done);
      h += '<details class="lr-sol" data-lsol="' + esc(st.k) + '"' + (qOpen2 ? ' open' : '') + '>' + lrSumHtml(it, qOpen2) +
        '<div class="lr-solb lr-akeyonly" data-um="' + esc(p.i + '#' + it.n) + '">' + lrAnsBox(it) + lrLawHtml(p, it) + lrEthHtml(it) + lrExHtml(it, p.i) + lrMnHtml(p, it) + lrRateHtml(p, it) + lrSolMemoHtml(p, it) + '</div></details>';
    }
    h += '<div class="lr-tools">' + lrRedoBtn(p, it, st) + lrAiBtn(p, it) + lrWrongBtn(p, it) + '</div>';
    h += lrInlineMemo(p, it);
    return h + '</div>';
  }
  /* OX 지문 카드 — O/X를 직접 누른다 */
  function lrOxHtml(p, it) {
    var st = lrAnsState(p, it);
    var h = '<div class="lr-item s qz" data-item="' + esc(st.k) + '">' + lrCardHead(p, it, st) +
      '<div class="lr-body" data-um="' + esc(umBodyKey(p, it)) + '">' + lrLinesHtml(lrSplitHeads(lrFillBodyLines(it)), true, p.i, true) + '</div>';
    if (it.a === 'O' || it.a === 'X') {
      h += '<div class="lr-oxb">';
      ['O', 'X'].forEach(function (v) {
        var cls = 'lr-oxbtn ' + (v === 'O' ? 'o' : 'x');
        if (st.picked !== undefined) {
          if (st.picked === v) cls += (v === it.a) ? ' ok' : ' no';
          else if (v === it.a) cls += ' ans';
        } else if (LR.sol && v === it.a) cls += ' ans';
        h += '<button class="' + cls + '" type="button" data-lox="' + esc(st.k) + '" data-ov="' + v + '">' + v + '</button>';
      });
      h += '</div>';
    } else if (it.f) {
      /* 빈칸 지문 — 괄호 묶음마다 버튼 줄을 따로 굴려 직접 고른다 (수진 님 12/16·12/17) */
      var groups = lrFillGroupsFor(it);
      if (groups) {
        var defs = lrFillDefs(it), ansAll = lrFillAllAns(it);
        var picks = Array.isArray(st.picked) ? st.picked : [];
        var multi = groups.length > 1;
        h += '<div class="lr-fbts">';
        groups.forEach(function (g, gi) {
          var isAns = ansAll[gi] !== null && ansAll[gi] !== undefined;
          var cur = picks[gi];
          if (multi) h += '<div class="lr-fbg-n">빈칸 ' + (gi + 1) + '</div>';
          h += '<div class="lr-fbg" data-fg="' + gi + '">';
          g.forEach(function (o) {
            var mine = cur === o, right = isAns && lrFillNorm(o) === lrFillNorm(ansAll[gi]);
            var cls = 'lr-fbtn';
            if (mine) cls += right ? ' ok' : (isAns ? ' no' : ' pick');
            else if (st.picked !== undefined && right) cls += ' ans';
            else if (st.picked === undefined && LR.sol && right) cls += ' ans';
            h += '<button class="' + cls + '" type="button" data-lfb="' + esc(st.k) + '" data-fg="' + gi + '" data-fv="' + esc(o) + '">' +
              '<span>' + esc(lrFillLabel(o, defs)) + '</span>' + (right && st.picked !== undefined ? '<em class="lr-fans">정답</em>' : '') + '</button>';
          });
          h += '</div>';
        });
        h += '</div>';
      }
    }
    h += lrSolBlock(p, it, st);
    h += '<div class="lr-tools">' + lrRedoBtn(p, it, st) + lrAiBtn(p, it) + lrWrongBtn(p, it) + '</div>';
    h += lrInlineMemo(p, it);
    return h + '</div>';
  }
  function lrRedoBtn(p, it, st) {
    if (!st || st.picked === undefined) return '';
    return '<button class="lr-rbtn" type="button" data-lredo="' + esc(st.k) + '">↺ 다시 풀기</button>';
  }
  function lrAiBtn(p, it) {
    return '<button class="lr-aibtn" type="button" data-lai="' + esc(itemKeyFor(p, it)) + '">🤖 AI 질문</button>';
  }
  function lrWrongBtn(p, it, isSec) {
    var on = libWrongIs(p, it);
    var lbl = isSec ? (on ? '📖 담아둠' : '📖 담아두기') : (on ? '🔖 오답노트 담김' : '🔖 오답노트 담기');
    return '<button class="lr-wbtn' + (on ? ' on' : '') + '" type="button" data-lw="' + esc(itemKeyFor(p, it)) + '">' +
      lbl + '</button>';
  }
  /* 보충지문 카드 — 문제가 아니라 읽고 정리하는 카드다 (수진 님 12/05: "문제랑 구별해서 볼 수 있게") */
  function lrSecHtml(p, it, secName) {
    var h = '<div class="lr-item sec" data-item="' + esc(itemKeyFor(p, it)) + '">' +
      '<div class="lr-hh shd"><span class="lr-sbd">📖 보충지문</span><span class="lr-sno">' + esc(it.n) + '</span>' +
      (secName ? '<span class="lr-secname">' + esc(secName) + '</span>' : '') +
      '<span class="lr-pg">p.' + it.p + '</span></div>';
    if (it.h) h += '<div class="lr-stitle">' + esc(it.h) + '</div>';
    /* 보충지문 본문은 읽기 자료라 형광펜 상한을 두지 않는다 (해설만 2개 상한) */
    /* 12/26: 보충지문 본문(t)에도 문제은행 범죄학과 같은 판정 규칙(s:'cri' — 파란·빨간 판정 밑줄 없음)과 문항 kw(같은 색 짝 p1u·p1h… 포함)를 적용한다 */
    var bodyHtml = (it.t && it.t.length) ? '<div class="lr-body">' + pnWith(libPnCtx(it, p.i), function () { return kwWith(libKwMap(it, p.i), function () { return lrLinesHtml(it.t, true, p.i, false, true); }); }) + '</div>' : '';
    var tblHtml = it.th ? '<div class="lr-tblwrap">' + it.th + '</div>' : '';
    if (it.tb === 'after') { h += bodyHtml + tblHtml; } else { h += tblHtml + bodyHtml; }
    if (it.img) h += '<figure class="lr-fig"><img src="' + esc(it.img) + '" alt="' + esc(it.imc || '원본 PDF 표·도식') + '" loading="lazy" data-limg="1">' +
      (it.imc ? '<figcaption>' + esc(it.imc) + '</figcaption>' : '') + '</figure>';
    /* 보충지문에도 쉬운 해설을 붙인다 (수진 님 12/06 "보충지문은 해설이 비어 있다") */
    h += lrSolBlock(p, it, lrAnsState(p, it));
    h += '<div class="lr-tools">' + lrAiBtn(p, it) + lrWrongBtn(p, it, true) + '</div>';
    h += lrInlineMemo(p, it);
    return h + '</div>';
  }
  function lrCardHtml(p, it) {
    /* 12/26 (IMG_6326·6327): 짝 표시가 있는 카드(본문 t · 해설 e · 쉬운 예 전체)는 짝 색만 남기고 자동 강조(보라·노랑·민트)를 끈다 */
    return hlBlkPair(libItemPair(it), function () {
      if (it.k === 'q') return lrQHtml(p, it);
      if (it.sec) return lrSecHtml(p, it);
      return lrOxHtml(p, it);
    });
  }
  /* 카드 안 메모칸 — 한 장씩 보기에서는 하단 고정 📝 버튼(메모 시트)과 겹치지 않게 감춘다 */
  function lrInlineMemo(p, it) {
    if (LR.view === 'one' && LR.mode !== 'wrong') return '';
    /* 오답 다시 풀기는 다시 떠올리는 연습 — 내 메모가 답을 미리 보여 주지 않게 접어 둔다 (풀면 해설 안에 보인다) */
    var wr = LR.mode === 'wrong';
    return memoBlock(itemKeyFor(p, it), {
      max: 600, title: '메모', empty: '메모 작성', pv: wr ? 0 : 30, closed: wr, rows: 2, cls: ' imemo',
      ph: (it.sec ? '이 지문' : '이 문제') + '에서 헷갈린 점만 짧게 (자동 저장)'
    });
  }
  function libOwner(p) {
    return String(p.i).indexOf('park') === 0 ? '범죄학 · 박상민 인강 프린트' : '형사법 · 신광은 인강 프린트';
  }
  function itKindLabel(it) {
    if (it.sec) return '📖 보충지문 ' + it.n;
    return (it.k === 'q' ? '📝 문제 ' : 'OX 지문 ') + it.n;
  }
  function lrFlat(p) {           /* 읽기 화면 카드 순서 + 단원 제목 */
    var out = [], sec = '';
    (p.x || []).forEach(function (it) {
      if (it.k === 'h') { sec = it.t; return; }
      if (it.k !== 'q' && it.k !== 's') return;
      out.push({ it: it, sec: sec });
    });
    return out;
  }
  function lrIsProb(it) { return it.k === 'q' || (it.k === 's' && !it.sec); }
  function lrTabList(list) {
    if (LR.tab === 'q') return list.filter(function (x) { return lrIsProb(x.it); });
    if (LR.tab === 's') return list.filter(function (x) { return !!x.it.sec; });
    return list;
  }
  function lrCounts(p) {
    var c = { q: 0, s: 0 };
    (p.x || []).forEach(function (it) { if (lrIsProb(it)) c.q++; else if (it.sec) c.s++; });
    return c;
  }
  function lrChipsHtml(p) {
    var c = lrCounts(p);
    return '<div class="lr-chiprow">' +
      '<button class="lr-chip' + (LR.tab === 'all' ? ' on' : '') + '" type="button" data-ltab="all">전체 <b>' + (c.q + c.s) + '</b></button>' +
      '<button class="lr-chip q' + (LR.tab === 'q' ? ' on' : '') + '" type="button" data-ltab="q">📝 문제 <b>' + c.q + '</b></button>' +
      (c.s ? '<button class="lr-chip s' + (LR.tab === 's' ? ' on' : '') + '" type="button" data-ltab="s">📖 보충지문 <b>' + c.s + '</b></button>' : '') +
      '<span class="lr-vseg">' +
        '<button class="' + (LR.view === 'one' ? 'on' : '') + '" type="button" data-lview="one">한 장씩</button>' +
        '<button class="' + (LR.view === 'list' ? 'on' : '') + '" type="button" data-lview="list">전체</button>' +
      '</span></div>';
  }
  /* ---------- 답안 표시 그리드 + 진행바 (수진 님 12/06 IMG_4153 스타일) ----------
     모의고사 화면과 같은 번호 그리드로 풀었는지(초록·빨강)·오답 담김(금색)·현재 번호를
     한눈에 보고 번호를 눌러 바로 이동한다. */
  function lrOmrHtml(p, list) {
    var h = '';
    list.forEach(function (x, j) {
      var it = x.it, k = itemKeyFor(p, it);
      var picked = LR.ans[k] !== undefined ? LR.ans[k] : LR.hist[k], has = picked !== undefined, right = false;
      var pst = has ? lrPickState(it, picked) : '';
      if (has) right = pst === 'ok';
      var wr = !!((S.wrong || {})[k]);
      var cls = 'omr-b';
      if (j === LR.idx) cls += ' on';                       /* 지금 보는 번호 — 주황 채움 */
      if (has) cls += right ? ' okc' : (pst === 'no' ? ' noc' : ' pkc');
      if (wr) cls += ' wr';                                 /* 오답노트 담김 — 우상단 작은 점만 */
      if (it.sec) cls += ' sec';
      var stTxt = has ? (right ? ' · 맞음' : (pst === 'no' ? ' · 틀림' : ' · 채점 보류')) : '';
      var stGly = has ? (right ? '✓' : (pst === 'no' ? '✗' : '△')) : '';
      h += '<button class="' + cls + '" type="button" data-lj="' + j + '" aria-label="' + (j + 1) + '번' +
        (j === LR.idx ? ' · 지금 보는 번호' : '') + (wr ? ' · 오답노트에 담김' : '') + stTxt + '">' + (j + 1) +
        (stGly ? '<i class="omr-g" aria-hidden="true">' + stGly + '</i>' : '') + '</button>';
    });
    return h;
  }
  function lrNavPaint(list) {
    list = list || [];
    var total = list.length;
    var one = (LR.view === 'one' && total > 0 && LR.mode !== 'wrong');
    var nav = $('#lrNav');
    if (nav) nav.classList.toggle('hidden', !one);
    if (one) swipeTip('-lib');
    var omr = $('#lrOmr'), prog = $('#lrProg'), cnt = $('#lrCount');
    if (omr) omr.classList.toggle('hidden', !one);
    if (prog) prog.classList.toggle('hidden', !one);
    if (cnt) { cnt.classList.toggle('hidden', !one); cnt.textContent = (LR.idx + 1) + ' / ' + total; }
    var bar = $('#lrProgBar');
    if (bar) bar.style.width = (one && total) ? Math.round((LR.idx + 1) / total * 100) + '%' : '0%';
    if (!one) return;
    var no = $('#lrNavNo');
    if (no) no.textContent = (LR.idx + 1) + ' / ' + total;
    var pv = $('#lrPrev'), nx = $('#lrNext');
    if (pv) pv.disabled = LR.idx <= 0;
    if (nx) nx.disabled = LR.idx >= total - 1;
    var grid = $('#lrOmrGrid'), sub = $('#lrOmrSub');
    if (grid) {
      grid.innerHTML = lrOmrHtml(PRINT_BY[LR.id] || { i: '' }, list);
      /* v7.3: 10칸씩 여러 줄 격자 — 가로로 밀리지 않는다. 지금 번호가 보이는 줄 밖에 있을 때만 그 줄까지 살짝 내린다
         (예전에는 누를 때마다 가운데로 다시 맞추느라 줄 전체가 움찔했다 — 수진 님 12/09 녹화) */
      var onb = grid.querySelector('.omr-b.on');
      if (onb && grid.scrollHeight > grid.clientHeight + 1) {
        var gr = grid.getBoundingClientRect(), br = onb.getBoundingClientRect();
        if (br.top < gr.top) grid.scrollTop -= Math.ceil(gr.top - br.top) + 2;
        else if (br.bottom > gr.bottom) grid.scrollTop += Math.ceil(br.bottom - gr.bottom) + 2;
      }
    }
    if (sub) {
      var done = 0, wr = 0;
      list.forEach(function (x) {
        var it = x.it, k = itemKeyFor(PRINT_BY[LR.id] || { i: '' }, it);
        if (LR.ans[k] !== undefined || LR.hist[k] !== undefined) done++;
        if ((S.wrong || {})[k]) wr++;
      });
      sub.textContent = done + ' / ' + total + ' 확인' + (wr ? ' · 오답 ' + wr : '');
    }
  }
  function renderLibRead() {
    var p = PRINT_BY[LR.id], lib = PRINT_LIB[LR.id];
    if (!p) return;
    var c = lrCounts(p), ncard = printMemoCount(p.i), nw = printWrongCount(p.i);
    $('#lrTitle').textContent = p.t;
    $('#lrSub').textContent = (p.dl ? p.dl.replace(/-/g, '.') + (p.w ? '(' + p.w + ')' : '') + ' · ' : '') +
      p.pg + '쪽' + (c.q ? ' · 문제 ' + c.q : '') + (c.s ? ' · 보충 ' + c.s : '') +
      (ncard ? ' · 메모 ' + ncard : '') + (nw ? ' · 오답 ' + nw : '');
    var pch = $('#lrPchips');
    if (pch) {
      var curp = LR.view === 'one' ? lrTabList(lrFlat(p))[LR.idx] : null;
      pch.innerHTML = '<span class="lr-pc">' + esc(libOwner(p)) + '</span>' +
        (curp ? '<span class="lr-pc src">📄 p.' + curp.it.p + ' · ' + esc(itKindLabel(curp.it)) + '</span>' : '');
    }
    var tabs = $('#lrTabs');
    if (tabs) { tabs.innerHTML = lrChipsHtml(p); tabs.classList.remove('hidden'); }
    var pdf = $('#lrPdf');
    if (pdf) { pdf.classList.remove('hidden'); pdf.href = p.pdf ? 'https://drive.google.com/file/d/' + p.pdf + '/view' : LIB_FOLDER; }
    var btn = $('#lrSolBtn');
    if (btn) { btn.classList.remove('hidden'); btn.textContent = LR.sol ? '해설 접기' : '정답·해설 펼치기'; }
    var list = lrTabList(lrFlat(p));
    if (LR.idx >= list.length) LR.idx = Math.max(0, list.length - 1);
    var h = '';
    if (LR.view === 'one') {
      var cur = list[LR.idx];
      if (cur) {
        if (cur.sec && !/^\[?\s*보충지문\s*\]?$/.test(cur.sec)) h += '<p class="lr-sectiptr">' + esc(cur.sec) + '</p>';
        h += lrCardHtml(p, cur.it);
      } else h += '<p class="lr-end">이 탭에 볼 카드가 없어요.</p>';
    } else {
      h += memoBlock(printKey(p.i), {
        max: 3000, title: '이 프린트 전체 메모',
        ph: '이 프린트 전체에서 짚고 넘어갈 것·강의에서 강조한 흐름을 적어 두세요 (자동 저장)',
        cls: ' lr-memo'
      });
      h += '<p class="lr-tip">보기를 누르면 <b>그 자리에서 채점</b>되고, 틀리면 오답노트에 담겨요. 위 <b>한 장씩</b>을 누르면 카드 하나씩 넘겨 볼 수 있어요.</p>';
      (p.x || []).forEach(function (it) {
        if (it.k === 'h') { h += '<div class="lr-sec">' + esc(it.t) + '<i>p.' + it.p + '</i></div>'; return; }
        if (LR.tab === 'q' && !lrIsProb(it)) return;
        if (LR.tab === 's' && !it.sec) return;
        h += lrCardHtml(p, it);
      });
      h += '<p class="lr-end">— ' + esc(p.t) + ' 끝 —</p>';
    }
    var body = $('#lrBody');
    body.innerHTML = h;
    lrStmtKwPaintAll(body);   /* v7.3.11 답했거나 해설을 편 OX 카드의 지문에 조건 낱말 ⭕/△ */
    umPaintAll(body);   /* v7.3.89 🖍 내가 칠한 표시 */
    body.scrollTop = 0;
    body.classList.toggle('lr-onebody', LR.view === 'one');
    bindMemo(body);
    lrMemoPaint();
    lrNavPaint(list);
  }
  /* 오답 모아 풀기 — 틀린 프린트 문제만 모아서 다시 푼다 */
  function renderLibWrong() {
    var keys = Object.keys(S.wrong || {}).filter(function (k) { return k.indexOf('lib:') === 0 && LIBITEM[k]; });
    $('#lrTitle').textContent = '프린트 오답 ' + keys.length + '문제';
    $('#lrSub').textContent = '틀렸거나 담아 둔 프린트 카드만 모았어요 · 맞히면 그대로 두고, 다 봤으면 🔖를 눌러 빼세요';
    var tabs = $('#lrTabs');
    if (tabs) { tabs.innerHTML = ''; tabs.classList.add('hidden'); }
    var pch = $('#lrPchips');
    if (pch) pch.innerHTML = '<span class="lr-pc">🩹 프린트 오답 다시 풀기</span>';
    lrNavPaint([]);
    var pdf = $('#lrPdf');
    if (pdf) pdf.classList.add('hidden');
    var btn = $('#lrSolBtn');
    if (btn) btn.textContent = LR.sol ? '해설 접기' : '정답·해설 펼치기';
    var h = keys.length ? '' : '<p class="lr-end">오답이 없어요. 프린트 문제를 틀리면 여기 자동으로 쌓여요.</p>';
    keys.forEach(function (k) {
      var rec = LIBITEM[k];
      h += '<div class="lr-sec">' + esc(rec.p.t) + '<i>p.' + rec.it.p + '</i></div>';
      h += lrCardHtml(rec.p, rec.it);
    });
    var body = $('#lrBody');
    body.innerHTML = h;
    lrStmtKwPaintAll(body);   /* v7.3.11 답했거나 해설을 편 OX 카드의 지문에 조건 낱말 ⭕/△ */
    umPaintAll(body);   /* v7.3.89 🖍 내가 칠한 표시 */
    body.scrollTop = 0;
    bindMemo(body);
    lrMemoPaint();
  }
  function lrRender() {
    if (LR.mode === 'wrong') renderLibWrong(); else renderLibRead();
  }
  /* ---------- 한 장씩 보기 메모 시트 (수진 님 12/06 IMG_4164) ----------
     카드 맨 아래까지 스크롤하지 않아도, 하단 고정 📝 버튼 한 번으로 지금 카드의 메모를 바로 쓴다 */
  var LMS = { key: '', max: 600, kb: false };
  function lrSheetFit() {
    var sheet = $('#lrMemoSheet');
    if (!sheet) return;
    var vv = window.visualViewport;
    var kb = vv ? Math.max(0, Math.round(window.innerHeight - vv.height - (vv.offsetTop || 0))) : 0;
    sheet.style.paddingBottom = kb > 40 ? kb + 'px' : '';   /* 키보드가 올라오면 시트를 그 위로 올린다 */
  }
  function lrMemoSheetOpen(key, title, max, ph) {
    var sheet = $('#lrMemoSheet');
    if (!sheet || !key) return;
    LMS.key = key; LMS.max = max || 600;
    var t = $('#lrMemoSheetT'), ta = $('#lrMemoSheetIn'), st = $('#lrMemoSheetS');
    if (t) t.textContent = title;
    if (ta) {
      ta.maxLength = LMS.max;
      ta.value = memoTxt(key);
      ta.placeholder = ph || '이 문제에서 헷갈린 점만 짧게 (자동 저장)';
    }
    if (st) st.textContent = (ta && ta.value.trim()) ? '저장됨 ✓' : '자동 저장';
    sheet.classList.remove('hidden');
    memoUndoClear();          /* 다른 메모를 열면 되돌리기는 모래시계가 끝난 것으로 */
    memoUndoPaint();
    lrSheetFit();
    if (!LMS.kb && window.visualViewport) {
      LMS.kb = true;
      window.visualViewport.addEventListener('resize', lrSheetFit);
      window.visualViewport.addEventListener('scroll', lrSheetFit);
    }
    setTimeout(function () { try { if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); } } catch (e) {} }, 60);
    sfx('tap');
  }
  function lrMemoSheetSave() {
    var ta = $('#lrMemoSheetIn');
    if (!ta || !LMS.key) return;
    memoSet(LMS.key, ta.value, LMS.max);
    save();
  }
  function lrMemoSheetClose() {
    var sheet = $('#lrMemoSheet');
    if (!sheet || sheet.classList.contains('hidden')) return;
    lrMemoSheetSave();
    sheet.classList.add('hidden');
    sheet.style.paddingBottom = '';
    var ta = $('#lrMemoSheetIn');
    if (ta) ta.blur();
    lrSolMemoPaint(LMS.key);
    lrMemoPaint();
  }
  function lrMemoPaint() {
    var b = $('#lrMemoBtn');
    if (!b) return;
    if (LR.mode === 'wrong') {
      var n = libWrongTotal();
      b.classList.toggle('has', n > 0);
      b.innerHTML = '🩹 ' + n + '문제 모아 보기';
      return;
    }
    var p = PRINT_BY[LR.id];
    if (!p) return;
    if (LR.view === 'one') {
      var cur = lrTabList(lrFlat(p))[LR.idx];
      if (!cur || !cur.it) { b.classList.remove('has'); b.innerHTML = '📝 내 메모'; return; }
      var v = memoTxt(itemKeyFor(p, cur.it)).trim();
      var nm = cur.it.sec ? '보충지문 ' + cur.it.n : cur.it.n + '번';
      b.classList.toggle('has', !!v);
      b.innerHTML = '📝 ' + esc(nm) + (v ? ' 메모 ✓' : ' 메모');
      return;
    }
    var on = !!memoTxt(printKey(p.i)), cnt = printMemoCount(p.i);
    b.classList.toggle('has', on || cnt > 0);
    b.innerHTML = (on || cnt) ? '📝 메모 ' + (cnt ? cnt + '개' : '있음') + ' · 고치기' : '📝 프린트 전체 메모';
  }
  function lrOpenMemo() {
    if (LR.mode === 'wrong') { openLibWrong(); return; }
    var p = PRINT_BY[LR.id];
    if (!p) return;
    if (LR.view === 'one') {
      var cur = lrTabList(lrFlat(p))[LR.idx];
      if (!cur || !cur.it) return;
      lrMemoSheetOpen(itemKeyFor(p, cur.it),
        '📝 ' + (cur.it.sec ? '보충지문 ' + cur.it.n : cur.it.n + '번') + ' 메모', 600,
        (cur.it.sec ? '이 지문' : '이 문제') + '에서 헷갈린 점만 짧게 (자동 저장)');
      return;
    }
    lrMemoSheetOpen(printKey(p.i), '📝 이 프린트 전체 메모', 3000,
      '이 프린트 전체에서 짚고 넘어갈 것·강의에서 강조한 흐름을 적어 두세요 (자동 저장)');
  }
  function openLibRead(id) {
    if (!PRINT_BY[id]) return;
    closeAiSheet();   /* 12/19: 다른 프린트가 열리면 AI 질문 시트 닫기 */
    LR.id = id; LR.mode = 'print'; LR.ans = {}; LR.hist = {}; LR.tab = 'all'; LR.idx = 0; LR.view = 'one'; LR.sol = false; LROPEN = {};
    /* 들어갈 때마다 문제는 백지로 다시 풀 수 있게 두고, 아래 번호표(초록·오답 점)에만 지난 기록을 불러온다 */
    Object.keys(S.lans || {}).forEach(function (k) { if (k.indexOf('lib:' + id + ':') === 0) LR.hist[k] = S.lans[k]; });
    /* v7.3.99: S.lans 생기기 전(12/15 이전)에 푼 칸은 쌍둥이 기록에서 되살린다 */
    lrRestoreFromTwins(PRINT_BY[id]);
    var el = $('#libRead');
    if (!el) return;
    el.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    renderLibRead();
    sfx('tap');
  }
  function openLibWrong() {
    var el = $('#libRead');
    if (!el) return;
    closeAiSheet();   /* 12/19 */
    LR.mode = 'wrong';
    el.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    renderLibWrong();
    sfx('tap');
  }
  function closeLibRead() {
    closeAiSheet();   /* 12/19 */
    lrMemoSheetClose();
    var el = $('#libRead');
    if (el) el.classList.add('hidden');
    document.body.style.overflow = '';
    LR.mode = 'print'; LR.ans = {};
    var l = $('#segLib');
    if (l && !$('#view-memo').classList.contains('hidden')) { l.innerHTML = libHtml(); l._built = true; bindParkRows(l); }
    var vr = $('#view-review');
    if (vr && !vr.classList.contains('hidden')) renderReview();   /* 복습 탭에서 열었으면 📄·🩹 숫자 새로 */
    sfx('tap');
  }
  /* 빈칸 버튼 칠하기 — 지금 고른 값·정답 표시를 버튼에 바로 반영 */
  function lrFillPaint(card, it, key) {
    var groups = lrFillGroupsFor(it);
    if (!card || !groups) return;
    var picks = Array.isArray(LR.ans[key]) ? LR.ans[key] : [], ansAll = lrFillAllAns(it);
    $$('.lr-fbtn', card).forEach(function (b) {
      if (b.getAttribute('data-lfb') !== key) return;
      var gi = Number(b.getAttribute('data-fg'));
      if (!(gi >= 0)) return;
      var v = b.getAttribute('data-fv'), cur = picks[gi];
      var pickedThis = cur !== undefined && cur !== null && cur !== '';
      var isAns = ansAll[gi] !== null && ansAll[gi] !== undefined;
      var right = isAns && lrFillNorm(v) === lrFillNorm(ansAll[gi]);
      b.classList.remove('ok', 'no', 'ans', 'pick');
      if (cur === v) b.classList.add(right ? 'ok' : (isAns ? 'no' : 'pick'));
      else if (pickedThis && right) b.classList.add('ans');
      var em = b.querySelector('.lr-fans');
      if (pickedThis && right && !em) b.insertAdjacentHTML('beforeend', '<em class="lr-fans">정답</em>');
      else if ((!pickedThis || !right) && em) b.removeChild(em);
    });
  }
  /* 빈칸 하나를 골랐을 때 — 모든 빈칸을 고르면 채점하고 해설을 펴 준다 */
  function lrFillPick(p, it, key, btn, val) {
    var groups = lrFillGroupsFor(it);
    if (!groups) return;
    var gi = Number(btn.getAttribute('data-fg')) || 0;
    var arr = Array.isArray(LR.ans[key]) ? LR.ans[key].slice() : [];
    while (arr.length < groups.length) arr.push(undefined);
    arr[gi] = val;
    LR.ans[key] = arr;
    lrAnsRemember(key, arr);
    var card = btn.closest('.lr-item');
    sfx('tap');
    lrFillPaint(card, it, key);
    var done = true, i;
    for (i = 0; i < groups.length; i++) if (!arr[i]) done = false;
    if (!done) {
      var left = 0;
      for (i = 0; i < groups.length; i++) if (!arr[i]) left++;
      toast('빈칸 ' + (gi + 1) + '을(를) 골랐어요 · 남은 빈칸 ' + left + '개');
      return;
    }
    var stt = lrFillMultiState(it, arr), right = stt === 'ok';
    if (it.k !== 'q') lrStmtKwPaint(card);
    umPaintAll(card);
    var hh = card.querySelector('.lr-hh'), old = hh ? hh.querySelector('.lr-ans') : null;
    var tmp = document.createElement('div');
    tmp.innerHTML = lrBadgeHtml(p, it, { done: true, picked: arr, correct: '', right: right });
    if (old && tmp.firstChild) hh.replaceChild(tmp.firstChild, old);
    var tools = card.querySelector('.lr-tools');
    if (tools && !tools.querySelector('[data-lredo]')) {
      tools.insertAdjacentHTML('afterbegin', '<button class="lr-rbtn" type="button" data-lredo="' + esc(key) + '">↺ 다시 풀기</button>');
    }
    if (stt === 'pick') {
      save();
      toast('빈칸을 다 골랐어요 · 정답을 펼쳐 확인해 보세요');
    } else {
      var twr = libTwinAnswer(it, right);
      if (!right) {
        if (!twr) libWrongAdd(p, it); else save();
        toast('틀렸어요 · 오답노트에 담았어요' + (twr ? ' · 내일 복습 탭 🩹에 나와요' : ''));
        sfx('tap');
      } else {
        if (!twr) twr = libWrongStepOnRight(key);
        save();
        toast('정답이에요' + (twr === 'step' || twr === 'grad' ? ' · ' + (twr === 'grad' ? '🎓 오답 졸업' : '🩹 오답 복습 한 단계') : ''));
      }
    }
    var wb = card.querySelector('.lr-wbtn');
    if (wb) {
      var on = libWrongIs(p, it);
      wb.classList.toggle('on', on);
      wb.innerHTML = lrWrongBtn(p, it, !!it.sec).replace(/^<button[^>]*>/, '').replace(/<\/button>$/, '');
    }
    var det = card.querySelector('details.lr-sol');
    if (det) { det.open = true; LROPEN[key] = true; }
    if (LR.mode !== 'wrong' && PRINT_BY[LR.id]) lrNavPaint(lrTabList(lrFlat(PRINT_BY[LR.id])));
  }
  /* 보기·O/X 채점 */
  function lrAnswer(btn, val) {
    var key = btn.getAttribute('data-lopt') || btn.getAttribute('data-lox') || btn.getAttribute('data-lfb');
    var rec = LIBITEM[key];
    if (!rec) return;
    var p = rec.p, it = rec.it;
    if (it.f && btn.getAttribute('data-fg') !== null && btn.getAttribute('data-fg') !== undefined) { lrFillPick(p, it, key, btn, val); return; }
    LR.ans[key] = val;
    lrAnsRemember(key, val);            /* 창을 닫아도 답안 표시가 남게 (12/16) */
    var card = btn.closest('.lr-item');
    var correct = it.k === 'q' ? libCorrectIdx(it) : (it.a || '').trim();
    var right = lrPickRight(it, val);
    sfx(right ? 'ok' : 'no');   /* v7.3: 자료실도 다른 화면처럼 맞힘·틀림 소리 (🔊 끄면 안 남) + 20분 쉬기 셈 */
    if (it.k === 'q') {
      $$('.lr-opt', card).forEach(function (b) {
        var i = Number(b.getAttribute('data-oi'));
        b.classList.remove('ok', 'no', 'ans');
        if (i === val) b.classList.add(i === correct ? 'ok' : 'no');
        else if (i === correct) b.classList.add('ans');
      });
    } else if (it.f) {
      var fopts = lrFillOpts(it) || [], fkeys = lrFillAnsKeys(it);
      $$('.lr-fbtn', card).forEach(function (b) {
        var v = b.getAttribute('data-fv'), isAns = fkeys.indexOf(lrFillNorm(v)) >= 0;
        b.classList.remove('ok', 'no', 'ans');
        if (v === val) b.classList.add(isAns ? 'ok' : 'no');
        else if (isAns) b.classList.add('ans');
        var em = b.querySelector('.lr-fans');
        if (isAns && !em) b.insertAdjacentHTML('beforeend', '<em class="lr-fans">정답</em>');
        else if (!isAns && em) b.removeChild(em);
      });
      if (!fopts.length) lrFillBtnPaint(card, key);
    } else {
      $$('.lr-oxbtn', card).forEach(function (b) {
        var v = b.getAttribute('data-ov');
        b.classList.remove('ok', 'no', 'ans');
        if (v === val) b.classList.add(v === correct ? 'ok' : 'no');
        else if (v === correct) b.classList.add('ans');
      });
    }
    if (it.k !== 'q') lrStmtKwPaint(card);   /* v7.3.11 답하면 지문의 조건 낱말 ⭕/△ */
    umPaintAll(card);   /* v7.3.89 🖍 */
    var hh = card.querySelector('.lr-hh');
    var old = hh ? hh.querySelector('.lr-ans') : null;
    var tmp = document.createElement('div');
    tmp.innerHTML = lrBadgeHtml(p, it, { done: true, picked: val, correct: correct, right: right });
    if (old && tmp.firstChild) hh.replaceChild(tmp.firstChild, old);
    var tools = card.querySelector('.lr-tools');
    if (tools && !tools.querySelector('[data-lredo]')) {
      tools.insertAdjacentHTML('afterbegin', '<button class="lr-rbtn" type="button" data-lredo="' + esc(key) + '">↺ 다시 풀기</button>');
    }
    var twr = libTwinAnswer(it, right);   /* 🔗 문제은행 쌍둥이에도 같은 기록 */
    if (!right) {
      if (!twr) libWrongAdd(p, it);
      else save();
      toast('틀렸어요 · 오답노트에 담았어요' + (twr ? ' · 내일 복습 탭 🩹에 나와요' : ''));
      sfx('tap');
    } else {
      if (!twr) twr = libWrongStepOnRight(key);
      save();
      toast('정답이에요' + (twr === 'step' || twr === 'grad' ? ' · ' + (twr === 'grad' ? '🎓 오답 졸업' : '🩹 오답 복습 한 단계') : '') +
        (libWrongIs(p, it) ? ' · 오답노트에서 빼려면 🔖를 누르세요' : ''));
      sfx('tap');
    }
    var wb = card.querySelector('.lr-wbtn');
    if (wb) {
      var on = libWrongIs(p, it);
      wb.classList.toggle('on', on);
      wb.innerHTML = lrWrongBtn(p, it, !!it.sec).replace(/^<button[^>]*>/, '').replace(/<\/button>$/, '');
    }
    var det = card.querySelector('details.lr-sol');
    if (det) { det.open = true; LROPEN[key] = true; }
    /* 답안 표시 그리드에도 바로 반영 (모의고사와 같은 초록·빨강) */
    if (LR.mode !== 'wrong' && PRINT_BY[LR.id]) lrNavPaint(lrTabList(lrFlat(PRINT_BY[LR.id])));
  }
  /* ---------- 👆 좌우로 밀어 이전·다음 (수진 님 12/08 "손가락으로 화면 전체 오른쪽 왼쪽으로 쓸어 넘기면") ----------
     ← 이전 / 다음 → 버튼은 그대로 두고, 밀면 그 버튼을 눌러 준다 — 넘기는 규칙이 버튼 한 곳에만 있게.
     · 가로로 60px 넘게, 세로보다 1.8배 넘게, 0.8초 안에 민 것만 (세로 스크롤과 헷갈리지 않게)
     · 입력칸·메모 시트·가로로 스크롤되는 표/답안 표시 줄·확대한 그림·글자를 고르는 중에는 넘기지 않는다
     · 화면 가장자리 24px 안에서 시작하면 아이폰 '뒤로 가기' 몸짓이라 건드리지 않는다 */
  function bindSwipeNav(root, active, prevSel, nextSel, animSel, guard) {
    if (!root || root._swipe) return;
    root._swipe = true;
    var sx = 0, sy = 0, st = 0, on = false;
    function scrollsX(el) {
      for (var n = el; n && n !== root && n.nodeType === 1; n = n.parentNode) {
        if (n.scrollWidth > n.clientWidth + 4) {
          var ov = '';
          try { ov = getComputedStyle(n).overflowX; } catch (e) { ov = ''; }
          if (ov === 'auto' || ov === 'scroll') return true;
        }
      }
      return false;
    }
    root.addEventListener('touchstart', function (e) {
      on = false;
      if (!active() || !e.touches || e.touches.length !== 1) return;
      var t = e.target, x = e.touches[0].clientX, w = window.innerWidth || 375;
      if (x < 24 || x > w - 24) return;
      if (t && t.closest && t.closest('input,textarea,select,[contenteditable="true"],.lr-msheet,.omr-grid,.lr-tblwrap,.lr-fig.zoom,.fb-drag,.no-swipe')) return;
      if (scrollsX(t)) return;
      sx = x; sy = e.touches[0].clientY; st = Date.now(); on = true;
    }, { passive: true });
    root.addEventListener('touchcancel', function () { on = false; }, { passive: true });
    root.addEventListener('touchend', function (e) {
      if (!on) return;
      on = false;
      var c = e.changedTouches && e.changedTouches[0];
      if (!c) return;
      var dx = c.clientX - sx, dy = c.clientY - sy;
      if (Date.now() - st > 800 || Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.8) return;
      try { if (String((window.getSelection && window.getSelection()) || '').trim()) return; } catch (er) { /* 고르기 확인 실패는 무시 */ }
      var next = dx < 0, b = $(next ? nextSel : prevSel);
      if (!b || b.disabled || b.offsetParent === null) return;
      if (guard && !guard(next)) return;
      b.click();
      var a = animSel ? $(animSel) : null;
      if (a) {
        a.classList.remove('sw-l', 'sw-r');
        void a.offsetWidth;
        a.classList.add(next ? 'sw-l' : 'sw-r');
        setTimeout(function () { a.classList.remove('sw-l', 'sw-r'); }, 260);
      }
    }, { passive: true });
  }
  /* 처음 한 번만 — 밀어서 넘길 수 있다고 알려 준다 (터치 화면에서만)
     v7.3.15: 화면 아래에 떠서 ㉢~㉣ 긴 지문을 가리던 toast 를 없애고, 버튼 바 '안쪽'에 한 줄로 넣는다.
     버튼 바는 불투명한 판이라 지문을 하나도 가리지 않고, 3.5초 뒤에는 스스로 사라진다.
     k: '-quiz'(4지선다) / '-ox'(1줄 OX) / '-lib'(자료실 한 장씩) */
  function swipeTip(k) {
    if (!('ontouchstart' in window)) return;
    var sk = 'police-swipe-tip' + (k || '');
    try {
      if (localStorage.getItem(sk)) return;
      localStorage.setItem(sk, '1');
    } catch (e) { return; }
    setTimeout(function () {
      var foot = k === '-quiz' ? $('#qFoot') : (k === '-ox' ? $('#oxFoot') : $('#libRead .lr-foot'));
      if (!foot || foot.offsetParent === null) return;
      var old = $('.swipe-tip', foot);
      if (old) old.parentNode.removeChild(old);
      var tip = document.createElement('div');
      tip.className = 'swipe-tip';
      tip.innerHTML = '<span class="st-ico">👆</span>좌우로 밀면 이전·다음';
      foot.insertBefore(tip, foot.firstChild);
      void tip.offsetWidth;
      tip.classList.add('on');
      var gone = function () { tip.classList.remove('on'); setTimeout(function () { if (tip.parentNode) tip.parentNode.removeChild(tip); }, 320); };
      setTimeout(gone, 3500);
      tip.onclick = gone;
    }, 400);
  }
  function bindParkRows(root) {
    $$('[data-pk]', root || document).forEach(function (b) {
      if (b._pk) return;
      b._pk = true;
      b.onclick = function () { openLibRead(b.getAttribute('data-pk')); };
    });
    $$('[data-pkf]', root || document).forEach(function (b) {
      if (b._pkf) return;
      b._pkf = true;
      b.onclick = function () {
        PR_KIND = b.getAttribute('data-pkf') || 'all';
        var rvp = $('#rvPrints');
        if (rvp) { rvp.innerHTML = printRowsHtml('crim') + printRowsHtml('park'); bindParkRows(rvp); }
        sfx('tap');
      };
    });
    var g = $('#libWrongGo', root || document);
    if (g && !g._pk) { g._pk = true; g.onclick = function () { openLibWrong(); }; }
  }
  function lrRedoOne(key) {
    if (!key) return;
    delete LR.ans[key];
    delete LROPEN[key];
    if (S.lopen) delete S.lopen[key];
    save();
    var body = $('#lrBody'), top = body ? body.scrollTop : 0;
    lrRender();
    if (body) body.scrollTop = top;
    toast('이 문제만 다시 풀 수 있어요');
    sfx('tap');
  }
  (function bindLibRead() {
    var el = $('#libRead');
    if (!el) return;
    /* 2026-12-06 수진 님 IMG_4205 "한 화면에 문제가 다 담겼으면":
       정답·해설 버튼을 헤더 오른쪽(1 / 62 옆)으로 올리고, 프린트 이름만 되풀이하던
       출처 줄(.lr-subrow)은 CSS에서 통째로 접었다 — 위쪽 바 한 줄을 아끼는 자리 */
    (function moveSolBtn() {
      var sb = $('#lrSolBtn'), top = $('.lr-top'), cnt = $('#lrCount');
      if (sb && top && cnt && cnt.parentNode === top) top.insertBefore(sb, cnt);
    })();
    /* 답안 표시 번호를 누르면 그 카드로 바로 이동 */
    var omr = $('#lrOmr');
    if (omr) omr.onclick = function (e) {
      var t = e.target && e.target.closest ? e.target.closest('#lrOmrT') : null;
      if (t) {
        var full = omr.classList.toggle('full');
        t.textContent = full ? '접기' : '펼치기';
        return;
      }
      var b = e.target && e.target.closest ? e.target.closest('[data-lj]') : null;
      if (!b) return;
      closeAiSheet();   /* 12/19: 다른 카드로 이동하면 AI 질문 시트 닫기 */
      LR.idx = Number(b.getAttribute('data-lj')) || 0;
      lrRender();
      sfx('tap');
    };
    var close = $('#lrClose');
    if (close) close.onclick = closeLibRead;
    var sol = $('#lrSolBtn');
    if (sol) sol.onclick = function () {
      LR.sol = !LR.sol;
      /* 전체 펼치기/접기는 카드별 상태를 지우고 한꺼번에 맞춘다 (저장된 열림 상태도 같이 지움) */
      Object.keys(LROPEN).forEach(function (k) { delete LROPEN[k]; });
      Object.keys(S.lopen || {}).forEach(function (k) { delete S.lopen[k]; });
      save();
      var body = $('#lrBody'), top = body ? body.scrollTop : 0;
      lrRender();
      if (body) body.scrollTop = top;
      sfx('tap');
    };
    /* ↺ 풀이 초기화 — 두 번 눌러야 지운다 (한 번 잘못 눌러 풀이가 날아가지 않게) */
    var rst = $('#lrResetBtn');
    if (rst) {
      var rstT = 0;
      rst.onclick = function () {
        if (!rstT) {
          rst.classList.add('arm');
          rst.textContent = '정말 초기화?';
          rstT = setTimeout(function () { rstT = 0; rst.classList.remove('arm'); rst.textContent = '↺ 초기화'; }, 4000);
          sfx('tap');
          return;
        }
        clearTimeout(rstT); rstT = 0;
        rst.classList.remove('arm');
        rst.textContent = '↺ 초기화';
        lrResetPrint();
      };
    }
    var mb = $('#lrMemoBtn');
    if (mb) mb.onclick = lrOpenMemo;
    /* 메모 시트 — 열면 지금 카드 메모가 바로 뜨고, 타자를 치면 자동 저장된다 */
    var msheet = $('#lrMemoSheet');
    if (msheet) {
      var mtx = $('#lrMemoSheetIn');
      if (mtx) {
        mtx.addEventListener('input', function () {
          memoUndoClear(LMS.key);   /* 새로 쓰면 지운 글을 되살릴 자리는 없다 */
          memoSet(LMS.key, mtx.value, LMS.max);
          var st = $('#lrMemoSheetS');
          if (st) {
            st.textContent = '저장 중…';
            clearTimeout(mtx._h);
            mtx._h = setTimeout(function () { st.textContent = mtx.value.trim() ? '저장됨 ✓' : '자동 저장'; }, 420);
          }
        });
        mtx.addEventListener('blur', lrMemoSheetSave);
      }
      var mx = $('#lrMemoSheetX'), mbg = $('#lrMemoSheetBg'), mdel = $('#lrMemoSheetDel'), mund = $('#lrMemoSheetUndo');
      if (mx) mx.onclick = lrMemoSheetClose;
      if (mbg) mbg.onclick = lrMemoSheetClose;
      if (mund) mund.onclick = function () { memoUndoDo(LMS.key); };
      if (mdel) mdel.onclick = function () {
        var ta = $('#lrMemoSheetIn');
        if (!ta) return;
        var was = ta.value;
        ta.value = '';
        memoSet(LMS.key, '', LMS.max); save();
        var st = $('#lrMemoSheetS');
        if (st) st.textContent = '지웠어요';
        if (was.trim()) memoUndoArm(LMS.key, was);
        toast(was.trim() ? '메모를 지웠어요 · ↩ 되돌리기로 복구할 수 있어요' : '메모를 지웠어요');
        sfx('tap');
        try { ta.focus(); } catch (e) {}
      };
    }
    var body = $('#lrBody');
    if (!body) return;
    function lrChipClick(e) {
      var t = e.target;
      var chip = t.closest ? t.closest('[data-ltab]') : null;
      if (chip) {
        var tab = chip.getAttribute('data-ltab');
        if (tab !== LR.tab) { closeAiSheet(); LR.tab = tab; LR.idx = 0; lrRender(); }
        sfx('tap'); return true;
      }
      var vw = t.closest ? t.closest('[data-lview]') : null;
      if (vw) {
        var v = vw.getAttribute('data-lview');
        if (v !== LR.view) { closeAiSheet(); LR.view = v; lrRender(); }
        sfx('tap'); return true;
      }
      return false;
    }
    var tabsEl = $('#lrTabs');
    if (tabsEl) tabsEl.addEventListener('click', lrChipClick);
    body.addEventListener('click', function (e) {
      var t = e.target;
      if (lrChipClick(e)) return;
      var im = t.closest ? t.closest('[data-limg]') : null;
      if (im) { var fig = im.closest('.lr-fig'); if (fig) { fig.classList.toggle('zoom'); sfx('tap'); return; } }
      var op = t.closest ? t.closest('[data-lopt]') : null;
      if (op) { lrAnswer(op, Number(op.getAttribute('data-oi'))); return; }
      var fb = t.closest ? t.closest('[data-lfb]') : null;
      if (fb) { lrAnswer(fb, fb.getAttribute('data-fv')); return; }
      var ox = t.closest ? t.closest('[data-lox]') : null;
      if (ox) { lrAnswer(ox, ox.getAttribute('data-ov')); return; }
      var smm = t.closest ? t.closest('[data-smk]') : null;
      if (smm) { if (LR.mode === 'wrong') lrInlineMemoOpen(smm.getAttribute('data-smk')); else lrOpenMemo(); return; }
      var sh = t.closest ? t.closest('[data-lshow]') : null;
      if (sh) { return; }
      var rd = t.closest ? t.closest('[data-lredo]') : null;
      if (rd) { lrRedoOne(rd.getAttribute('data-lredo')); return; }
      var ai = t.closest ? t.closest('[data-lai]') : null;
      if (ai) { openAiFromLib(ai.getAttribute('data-lai')); return; }
      var w = t.closest ? t.closest('[data-lw]') : null;
      if (w) {
        var wk = w.getAttribute('data-lw'), wre = LIBITEM[wk];
        if (!wre) return;
        var nowOn = libWrongToggle(wre.p, wre.it);
        w.classList.toggle('on', nowOn);
        w.innerHTML = lrWrongBtn(wre.p, wre.it, !!wre.it.sec).replace(/^<button[^>]*>/, '').replace(/<\/button>$/, '');
        if (LR.mode !== 'wrong' && PRINT_BY[LR.id]) lrNavPaint(lrTabList(lrFlat(PRINT_BY[LR.id])));
        sfx('tap');
        return;
      }
    });
    body.addEventListener('input', function (e) {
      if (e.target && e.target.classList && e.target.classList.contains('qmemo-in')) {
        lrMemoPaint();
        var qb = e.target.closest ? e.target.closest('.qmemo') : null;
        if (qb) lrSolMemoPaint(qb.getAttribute('data-mk'), e.target.value);
      }
    });
    /* 해설·정답 토글: 열리면 '해설 접기', 다시 누르면 접히며 '해설 보기'로 돌아온다 */
    /* 📄 자료실 빈칸·정답 채점 ('😊 맞혔어요' / '😵 헷갈렸어요') → S.qd·오답 SRS (2026-12-10) */
    body.addEventListener('click', function (e) {
      var rb = e.target && e.target.closest ? e.target.closest('.lr-rb') : null;
      if (rb) {
        var box = rb.closest('.lr-rate');
        if (box && !box.getAttribute('data-done')) {
          box.setAttribute('data-done', '1');
          var rk = box.getAttribute('data-lrk'), knew = rb.getAttribute('data-lrr') === '1';
          var note = rateRecall({ i: rk, s: box.getAttribute('data-lrs') || S.subj }, knew, 'libblank');
          /* 빈칸 지문인데 고를 보기 버튼이 없는 카드(괄호가 여러 개)는 자기채점이 곧 답안이다 →
             답안 표시 그리드에도 바로 초록·빨강으로 뜨고 창을 닫아도 남는다 (12/16) */
          var rrec = LIBITEM[rk];
          if (rrec && rrec.it && rrec.it.f && LR.ans[rk] === undefined) {
            var tok = knew ? LRFILL_OK : LRFILL_NO;
            LR.ans[rk] = tok;
            lrAnsRemember(rk, tok);
            var rcard = rb.closest('.lr-item');
            var rhh = rcard ? rcard.querySelector('.lr-hh') : null, rold = rhh ? rhh.querySelector('.lr-ans') : null;
            var rtmp = document.createElement('div');
            rtmp.innerHTML = lrBadgeHtml(rrec.p, rrec.it, { done: true, picked: tok, right: knew });
            if (rold && rtmp.firstChild) rhh.replaceChild(rtmp.firstChild, rold);
            lrFillBtnPaint(rcard, rk);
            if (LR.mode !== 'wrong' && PRINT_BY[LR.id]) lrNavPaint(lrTabList(lrFlat(PRINT_BY[LR.id])));
          }
          toast(knew ? ('😊 ' + (note || '다음 복습일에 또 내요')) : '😵 오답에 담았어요 · 내일 다시 나와요');
          sfx(knew ? 'ok' : 'tap');
        }
        return;
      }
      var sm = e.target && e.target.closest ? e.target.closest('details.lr-sol > summary') : null;
      if (!sm) return;
      var d = sm.parentNode;
      e.preventDefault();
      d.open = !d.open;
      var key = d.getAttribute('data-lsol') || '';
      if (key) { LROPEN[key] = d.open; lrSolRemember(key, d.open); }
      var lc = sm.getAttribute('data-lc') || '해설 보기';
      var lo = sm.getAttribute('data-lo') || '해설 접기';
      sm.textContent = d.open ? lo : lc;
      if (d.open && key) lrPaintVerdicts(key);
      sfx('tap');
    });
    body.addEventListener('toggle', function (e) {
      var d = e.target;
      if (!d || !d.classList || !d.classList.contains('lr-sol')) return;
      var key = d.getAttribute('data-lsol') || '';
      if (key) { LROPEN[key] = d.open; lrSolRemember(key, d.open); }
      var sum = d.querySelector('summary');
      if (sum) {
        var lc = sum.getAttribute('data-lc') || '해설 보기';
        var lo = sum.getAttribute('data-lo') || '해설 접기';
        sum.textContent = d.open ? lo : lc;
      }
      if (d.open && key) lrPaintVerdicts(key);
      if (d.open && d.closest) lrStmtKwPaint(d.closest('.lr-item'));   /* v7.3.11 해설을 펴면 지문에도 */
      if (d.open) umPaintAll(d);   /* v7.3.89 🖍 */
      /* v7.3.1: 자료실 해설은 접힌 채 그려져 '처음 한 번' 색 안내가 한 번도 안 떴다 (코코 검수 12/09) — 펼칠 때 붙인다 */
      if (d.open && key && !d.querySelector('.pn-tip')) {
        var sb = d.querySelector('.lr-solb');
        var tip = (sb && !/park\d/.test(String(key || ''))) ? pnTipHtml(key, sb.innerHTML) : '';
        if (tip) sb.insertAdjacentHTML('beforeend', tip);
      }
    }, true);
    var pv = $('#lrPrev'), nx = $('#lrNext');
    if (pv) pv.onclick = function () { if (LR.idx > 0) { closeAiSheet(); LR.idx--; lrRender(); } };
    if (nx) nx.onclick = function () { var n = lrTabList(lrFlat(PRINT_BY[LR.id] || { x: [] })).length; if (LR.idx < n - 1) { closeAiSheet(); LR.idx++; lrRender(); } };
    /* 👆 자료실 한 장씩 보기 · 1줄 OX — 화면을 좌우로 밀면 이전·다음 (수진 님 12/08) */
    bindSwipeNav($('#libRead'), function () {
      var sh = $('#lrMemoSheet');
      return LR.view === 'one' && LR.mode !== 'wrong' && !$('#libRead').classList.contains('hidden') &&
        !(sh && !sh.classList.contains('hidden'));
    }, '#lrPrev', '#lrNext', '#lrBody');
    bindSwipeNav($('#oxq'), function () {
      return !!OX && !OX.over && !$('#oxq').classList.contains('hidden');
    }, '#oxPrev', '#oxNext2', '#oxBody');
    var seg = $('#segLib');
    if (seg) seg.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('[data-pk]') : null;
      if (t) openLibRead(t.getAttribute('data-pk'));
      var g = e.target.closest ? e.target.closest('#libWrongGo') : null;
      if (g) openLibWrong();
      var rv = e.target.closest ? e.target.closest('#libGoReview') : null;
      if (rv) {
        var rtab = $('.tab[data-view="review"]');
        if (rtab) rtab.click();
        var rvp = $('#rvPrints');
        if (rvp) setTimeout(function () { try { rvp.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (err) {} }, 80);
      }
    });
  })();


  /* ---------- 🎧 귀로 듣기 · 인출 라디오 (운전·육아용) ---------- */
  var AU = { mode: 'wrong', list: [], idx: 0, playing: false, gap: true, rates: [0.9, 1.0, 1.1, 1.25, 1.4], rIdx: 2, timer: 0, runId: 0 };
  function auClean(s) {
    return String(s || '').replace(/\[\[|\]\]/g, '').replace(/\n+/g, ' ').replace(/\s+/g, ' ').trim();
  }
  /* 글자 수로 뚝 자르지 않고 문장 끝에서 자른다 — 말이 중간에 끊기지 않게. */
  function auClip(s, max) {
    s = String(s || '').trim();
    if (s.length <= max) return s;
    var parts = s.match(/[^.!?。]+[.!?。]?/g) || [s];
    var out = '';
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (!out) {
        if (p.length > max) return p.trim();
        out = p;
      } else if ((out + p).length <= max) {
        out += p;
      } else {
        break;
      }
    }
    return (out || s.slice(0, max)).trim();
  }
  function auBuildList(mode) {
    var out = [];
    function addOxItems(pool, tag) {
      pool.forEach(function (x) {
        var q = auClean(x.q || x.t || '');
        if (!q) return;
        var a = (x.o && x.a !== undefined && x.o[x.a]) ? auClean(x.o[x.a]) : (x.ox ? (x.ox + '입니다.') : '');
        var exp = auClean(Array.isArray(x.e) ? x.e[0] : (x.e || x.exp || x.fx || ''));
        exp = auClip(exp, 180);
        out.push({ tag: tag, q: q, a: (a ? '정답은 ' + a + '. ' : '') + exp });
      });
    }
    if (mode === 'wrong' || mode === 'mix') {
      var wpool = [];
      (D.questions || []).forEach(function (q) { if (S.wrong && S.wrong[q.i]) wpool.push(q); });
      if (!wpool.length) wpool = scopeQPool(S.subj).slice(0, 20);
      addOxItems(wpool.slice(0, 40), '🩹 내 오답·약점');
    }
    if (mode === 'ox' || mode === 'mix') {
      var oxList = (typeof oxPool === 'function') ? oxPool() : [];
      if (!oxList.length && D.ox) oxList = D.ox.slice(0, 30);
      oxList.slice(0, 50).forEach(function (x) {
        var q = auClean(x.q || x.t || '');
        if (!q) return;
        var ans = x.a === 'O' ? 'O, 옳은 지문입니다.' : 'X, 틀린 지문입니다.';
        var exp = auClean(x.e || x.fx || '');
        exp = auClip(exp, 160);
        out.push({ tag: '⭕ 1줄 OX', q: q, a: ans + (exp ? ' ' + exp : '') });
      });
    }
    if (mode === 'mn' || mode === 'mix') {
      var mns = (typeof mnList === 'function') ? mnList() : [];
      mns.slice(0, 40).forEach(function (m) {
        var key = auClean(m.k || m.t || '');
        var mean = auClean(m.m || m.d || '');
        if (key && mean) out.push({ tag: '🔤 두문자 암기', q: '두문자, ' + key, a: mean });
      });
    }
    if (!out.length) {
      out.push({ tag: '안내', q: '체크한 진도나 오답이 아직 없어요.', a: '스테이지에서 1강을 체크하거나 문제를 몇 개 풀고 다시 눌러 주세요.' });
    }
    if (mode === 'mix') out = shuffle(out);
    return out;
  }
  function auPaint(showAns) {
    var cur = AU.list[AU.idx];
    $('#auCnt').textContent = AU.list.length ? ((AU.idx + 1) + ' / ' + AU.list.length) : '0 / 0';
    $('#auPlay').textContent = AU.playing ? '⏸ 일시정지' : '▶ 재생';
    if (!cur) return;
    $('#auMeta').textContent = cur.tag;
    $('#auQ').textContent = cur.q;
    var aEl = $('#auA');
    aEl.textContent = cur.a || '';
    aEl.classList.toggle('hidden', !showAns || !cur.a);
    try {
      if ('mediaSession' in navigator) {
        navigator.mediaSession.metadata = new MediaMetadata({ title: cur.tag, artist: '경찰 인출 라디오', album: cur.q.slice(0, 30) });
      }
    } catch (e) {}
  }
  function auStopSpeech() {
    AU.runId++;
    clearTimeout(AU.timer);
    try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) {}
  }
  function auSpeakText(txt, cb) {
    if (!window.speechSynthesis || !txt) { cb(); return; }
    var id = AU.runId;
    var u = new SpeechSynthesisUtterance(txt);
    u.lang = 'ko-KR';
    u.rate = AU.rates[AU.rIdx] || 1.1;
    var voices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
    for (var i = 0; i < voices.length; i++) {
      if (voices[i].lang && voices[i].lang.indexOf('ko') === 0) { u.voice = voices[i]; break; }
    }
    u.onend = function () { if (AU.runId === id && AU.playing) cb(); };
    u.onerror = function () { if (AU.runId === id && AU.playing) cb(); };
    window.speechSynthesis.speak(u);
  }
  function auPlayCur() {
    if (!AU.playing || !AU.list.length) return;
    auStopSpeech();
    var id = AU.runId;
    var cur = AU.list[AU.idx];
    auPaint(false);
    auSpeakText(cur.q, function () {
      if (AU.runId !== id || !AU.playing) return;
      var wait = AU.gap ? 2000 : 400;
      AU.timer = setTimeout(function () {
        if (AU.runId !== id || !AU.playing) return;
        auPaint(true);
        auSpeakText(cur.a, function () {
          if (AU.runId !== id || !AU.playing) return;
          AU.timer = setTimeout(function () {
            if (AU.runId !== id || !AU.playing) return;
            AU.idx = (AU.idx + 1) % AU.list.length;
            auPlayCur();
          }, 900);
        });
      }, wait);
    });
  }
  function openAudioSheet() {
    var sh = $('#audioSheet');
    if (!sh) return;
    AU.playing = false;
    auStopSpeech();
    AU.list = auBuildList(AU.mode);
    AU.idx = 0;
    auPaint(false);
    sh.classList.remove('hidden');
    sfx('tap');
  }
  (function bindAudioSheet() {
    var ma = $('#mAudio');
    if (ma) ma.onclick = openAudioSheet;
    var sh = $('#audioSheet');
    if (!sh) return;
    function closeAu() { AU.playing = false; auStopSpeech(); sh.classList.add('hidden'); }
    $('#audioSheetBg').onclick = closeAu;
    $('#audioSheetX').onclick = closeAu;
    $('#auTabs').addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('[data-aum]') : null;
      if (!b) return;
      AU.mode = b.getAttribute('data-aum');
      $$('#auTabs button').forEach(function (x) { x.classList.toggle('on', x === b); });
      AU.list = auBuildList(AU.mode);
      AU.idx = 0;
      if (AU.playing) auPlayCur(); else auPaint(false);
      sfx('tap');
    });
    $('#auGapBtn').onclick = function () {
      AU.gap = !AU.gap;
      $('#auGapBtn').classList.toggle('on', AU.gap);
      $('#auGapBtn').textContent = AU.gap ? '⏸ 2초 생각 텀 ON' : '⏸ 2초 생각 텀 OFF';
      sfx('tap');
    };
    $('#auRateBtn').onclick = function () {
      AU.rIdx = (AU.rIdx + 1) % AU.rates.length;
      $('#auRateBtn').textContent = '⚡ 속도 ' + AU.rates[AU.rIdx] + 'x';
      if (AU.playing) auPlayCur();
      sfx('tap');
    };
    $('#auPlay').onclick = function () {
      if (!window.speechSynthesis) { toast('이 브라우저는 음성 읽기를 지원하지 않아요'); return; }
      AU.playing = !AU.playing;
      if (AU.playing) auPlayCur(); else { auStopSpeech(); auPaint(true); }
    };
    $('#auPrev').onclick = function () {
      if (!AU.list.length) return;
      AU.idx = (AU.idx - 1 + AU.list.length) % AU.list.length;
      if (AU.playing) auPlayCur(); else auPaint(false);
    };
    $('#auNext').onclick = function () {
      if (!AU.list.length) return;
      AU.idx = (AU.idx + 1) % AU.list.length;
      if (AU.playing) auPlayCur(); else auPaint(false);
    };
    try {
      if ('mediaSession' in navigator) {
        navigator.mediaSession.setActionHandler('play', function () {
          if (podActive()) { var a = $('#auPod'); if (a) a.play(); return; }
          AU.playing = true; auPlayCur();
        });
        navigator.mediaSession.setActionHandler('pause', function () {
          if (podActive()) { var a = $('#auPod'); if (a) a.pause(); return; }
          AU.playing = false; auStopSpeech(); auPaint(true);
        });
        navigator.mediaSession.setActionHandler('previoustrack', function () {
          if (podActive()) { podPrev(); return; }
          $('#auPrev').click();
        });
        navigator.mediaSession.setActionHandler('nexttrack', function () {
          if (podActive()) { podNext(false); return; }
          $('#auNext').click();
        });
      }
    } catch (e) {}
  })();

  /* ---------- 🎙️ 사람 목소리 팟캐스트 5편 · 연속 재생 ---------- */
  var PD = {
    cur: 0, repeat: true, playing: false, ver: '202612180700',
    eps: [
      { t: 'Ep.1 형사법 횡령·신용카드', f: 'audio/ep01.mp3', d: '2분 15초' },
      { t: 'Ep.2 형사법 사기·배임·장물', f: 'audio/ep02.mp3', d: '6분 41초' },
      { t: 'Ep.3 형소법 증거', f: 'audio/ep03.mp3', d: '6분 37초' },
      { t: 'Ep.4 범죄학 이론·학자', f: 'audio/ep04.mp3', d: '6분 30초' },
      { t: 'Ep.5 범죄학 통계·유형', f: 'audio/ep05.mp3', d: '6분 12초' }
    ]
  };
  function podAudioEl() { return $('#auPod'); }
  function podActive() {
    var a = podAudioEl();
    if (!a) return false;
    return (PD.playing && !a.paused) || !!a.currentTime;
  }
  function podPaint() {
    var a = podAudioEl();
    var live = !!(a && PD.playing && !a.paused);
    $$('#auEps .au-ep').forEach(function (b, i) {
      var on = i === PD.cur;
      b.classList.toggle('on', on);
      var st = b.querySelector('.au-ep-st');
      if (st) st.textContent = on ? (live ? '▶ 재생 중' : '⏸ 여기서 멈춤') : '';
    });
    var now = $('#auPodNow');
    if (now) now.textContent = PD.eps[PD.cur].t + ' · ' + PD.eps[PD.cur].d + ' · ' + (PD.cur + 1) + '/5편';
    var rep = $('#auPodRep');
    if (rep) { rep.classList.toggle('on', PD.repeat); rep.textContent = PD.repeat ? '🔁 반복 ON' : '🔁 반복 OFF'; }
    try {
      if ('mediaSession' in navigator) {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: PD.eps[PD.cur].t,
          artist: '경찰 인출 라디오',
          album: '사람 목소리 팟캐스트 5편 · 총 28분'
        });
      }
    } catch (e) {}
  }
  function podLoad(i, play) {
    var a = podAudioEl(); if (!a) return;
    PD.cur = ((i % PD.eps.length) + PD.eps.length) % PD.eps.length;
    a.src = PD.eps[PD.cur].f + '?v=' + PD.ver;
    PD.playing = !!play;
    podPaint();
    if (play) {
      var p = a.play();
      if (p && p.catch) p.catch(function () { PD.playing = false; podPaint(); });
    }
  }
  function podNext(auto) {
    if (PD.cur === PD.eps.length - 1) {
      if (!PD.repeat) {
        PD.playing = false;
        var stopEl = podAudioEl();
        if (stopEl && !stopEl.paused) stopEl.pause();
        podPaint();
        return;
      }
      podLoad(0, true);
      return;
    }
    podLoad(PD.cur + 1, true);
  }
  function podPrev() { podLoad(PD.cur - 1, true); }
  (function bindPodcast() {
    var a = podAudioEl(); if (!a) return;
    var box = $('#auEps');
    if (box) {
      box.addEventListener('click', function (e) {
        var b = e.target && e.target.closest ? e.target.closest('[data-ep]') : null;
        if (!b) return;
        var i = parseInt(b.getAttribute('data-ep'), 10) || 0;
        if (i === PD.cur && !a.paused) { a.pause(); return; }
        if (typeof auStopSpeech === 'function') auStopSpeech();
        AU.playing = false;
        podLoad(i, true);
        sfx('tap');
      });
    }
    a.addEventListener('play', function () {
      PD.playing = true;
      if (typeof auStopSpeech === 'function') auStopSpeech();
      AU.playing = false;
      podPaint();
    });
    a.addEventListener('pause', function () { PD.playing = false; podPaint(); });
    a.addEventListener('ended', function () { podNext(true); });
    a.addEventListener('loadedmetadata', podPaint);
    if ($('#auPodPrev')) $('#auPodPrev').onclick = function () { podPrev(); sfx('tap'); };
    if ($('#auPodNext')) $('#auPodNext').onclick = function () { podNext(false); sfx('tap'); };
    if ($('#auPodRep')) $('#auPodRep').onclick = function () { PD.repeat = !PD.repeat; podPaint(); sfx('tap'); };
    podPaint();
  })();


  /* === 스테이지 토스/다크 미니멀 갱신 === */
  function renderStageV2() {
    var c = curCourse();
    var dEl = $('#topDday');
    if (dEl) {
      var ddayTxt = ($('#ddayNum') && $('#ddayNum').textContent && $('#ddayNum').textContent !== '0') ? ('D-' + $('#ddayNum').textContent) : '';
      var gb = ($('#gbText') && $('#gbText').textContent) ? $('#gbText').textContent.replace(/\s*문제$/, '').replace(/\s+/g, '') : '0/30';
      dEl.textContent = (ddayTxt ? ddayTxt + ' · ' : '') + '오늘 ' + gb;
    }
    var ic = $('#insightCard'), sqw = $('#sqWeak');
    if (ic && !(sqw && sqw.classList.contains('on'))) ic.classList.add('hidden');
    var pool = scopeQPool(S.subj);
    var learning = 0;
    pool.forEach(function (q) {
      var lv = (S.qd && S.qd[q.i]) ? (S.qd[q.i].lv || 0) : 0;
      if ((S.qok && S.qok[q.i]) || (S.wrong && S.wrong[q.i]) || lv > 0) learning++;
    });
    var mn = $('#stageMasterNum');
    if (mn) mn.textContent = String(learning);
    var mb = $('#stmBar');
    if (mb && c) {
      var dc = checkedNums(c.id).length;
      var pct = c.total ? Math.min(100, Math.round(dc * 100 / c.total)) : 0;
      mb.style.width = pct + '%';
      var ms = $('#stageMasterSub'), mm = $('#stageMasterMeta'), ml = $('#stageMasterLec');
      if (ms) ms.textContent = c.name;
      if (mm) mm.textContent = ($('#heroMeta') && $('#heroMeta').textContent) ? $('#heroMeta').textContent : '';
      if (ml) ml.textContent = dc + ' / ' + c.total + (isGP(c) ? ' 포인트' : '강') + ' 진행 중';
    }
  }
  (function bindStageV2() {
    var td = $('#topDday');
    if (td) td.onclick = function () { if ($('#ddayEdit')) $('#ddayEdit').click(); };
    var sqW = $('#sqWeak');
    if (sqW) sqW.onclick = function () {
      var ic = $('#insightCard');
      if (!ic) return;
      var open = ic.classList.toggle('hidden');
      sqW.classList.toggle('on', !open);
      if (!open) ic.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    };
    var sqM = $('#sqMemo');
    if (sqM) sqM.onclick = function () { sfx('tap'); openMemo('mn'); };
    var sqP = $('#sqPlan');
    if (sqP) sqP.onclick = function () { if ($('#planChip')) $('#planChip').click(); };
  })();

  /* ---------- 🤖 문제별 AI 질문 (Gemini 무료 API 키 폰 저장 + 이어서 대화 + 복사 지원) ---------- */
  var AI_KEY_LS = 'police_gemini_key';
  var AI_HIST_LS = 'police_ai_hist_v1';   /* 12/19 (수진 님 지시): 문항별 AI 대화 내역 — 닫았다 다시 열어도 이어서 */
  var AI_HIST_MAX = 40;                   /* localStorage에는 최근 40문항까지 */
  var AI_CTX = { title: '', promptText: '', key: '' };
  var AI_CHAT = [];
  var AI_COLLAPSED = false;
  var AI_HIST = (function () {
    try {
      var raw = localStorage.getItem(AI_HIST_LS);
      var o = raw ? JSON.parse(raw) : null;
      return (o && typeof o === 'object' && !Array.isArray(o)) ? o : {};
    } catch (e) { return {}; }
  })();
  var AI_WAIT_T = null;   /* 12/19: '답변 중…' → 5초 뒤 '조금 더 확인 중이에요…' 타이머 */
  function aiHistSave() {
    try {
      var ks = Object.keys(AI_HIST);
      if (ks.length > AI_HIST_MAX) {
        ks.sort(function (a, b) { return ((AI_HIST[b] && AI_HIST[b].t) || 0) - ((AI_HIST[a] && AI_HIST[a].t) || 0); });
        ks.slice(AI_HIST_MAX).forEach(function (k) { delete AI_HIST[k]; });
      }
      localStorage.setItem(AI_HIST_LS, JSON.stringify(AI_HIST));
    } catch (e) {
      /* 용량이 꽉 찼으면 오래된 대화부터 절반 비우고 한 번 더 시도 */
      try {
        var ks2 = Object.keys(AI_HIST).sort(function (a, b) { return ((AI_HIST[a] && AI_HIST[a].t) || 0) - ((AI_HIST[b] && AI_HIST[b].t) || 0); });
        ks2.slice(0, Math.max(1, Math.ceil(ks2.length / 2))).forEach(function (k) { delete AI_HIST[k]; });
        localStorage.setItem(AI_HIST_LS, JSON.stringify(AI_HIST));
      } catch (e2) {}
    }
  }
  function aiHistSync() {
    var k = AI_CTX.key;
    if (!k) return;
    if (!AI_CHAT.length) delete AI_HIST[k];
    else AI_HIST[k] = { t: Date.now(), title: AI_CTX.title, msgs: AI_CHAT.slice() };
    aiHistSave();
  }
  function aiHistFor(key) {
    var h = key ? AI_HIST[key] : null;
    return (h && h.msgs && h.msgs.length) ? h.msgs.slice() : [];
  }
  function aiTurnCount() {
    var n = 0;
    for (var i = 0; i < AI_CHAT.length; i++) if (AI_CHAT[i].role === 'user') n++;
    return n;
  }
  function updateAiBar() {
    var n = aiTurnCount();
    var c = $('#aiCount');
    if (c) { c.textContent = '대화 ' + n + '건'; c.classList.toggle('hidden', !n); }
    var cl = $('#aiClearBtn');
    if (cl) cl.classList.toggle('hidden', !AI_CHAT.length);
  }
  function setAiCollapsed(c) {
    var sh = $('#aiSheet');
    if (!sh) return;
    AI_COLLAPSED = !!c;
    sh.classList.toggle('collapsed', AI_COLLAPSED);
    var t = $('#aiToggle');
    if (t) { t.textContent = AI_COLLAPSED ? '펴기 ▴' : '접기 ▾'; t.setAttribute('aria-expanded', AI_COLLAPSED ? 'false' : 'true'); }
    sh.setAttribute('aria-modal', AI_COLLAPSED ? 'false' : 'true');
    /* 접힌 동안에는 하단 미니바가 문제 풀이·자료실의 이전·다음 버튼을 가리지 않게 자리를 비워 둔다 */
    document.body.classList.toggle('ai-mini', AI_COLLAPSED && !sh.classList.contains('hidden'));
  }
  function closeAiSheet() {
    var sh = $('#aiSheet');
    if (sh) {
      sh.classList.add('hidden');
      sh.classList.remove('collapsed');
    }
    AI_COLLAPSED = false;
    document.body.classList.remove('ai-mini');
    var t = $('#aiToggle');
    if (t) { t.textContent = '접기 ▾'; t.setAttribute('aria-expanded', 'true'); }
  }
  function cleanTxt(v) {
    return String(Array.isArray(v) ? v.join('\n') : (v || '')).replace(/\[\[|\]\]/g, '').trim();
  }
  function fmtAiHtml(txt) {
    var s = String(txt || '').replace(/^---+$/gm, '').replace(/^#{1,6}\s*/gm, '').replace(/\n{3,}/g, '\n\n').trim();
    return esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>');
  }
  function renderAiChat(pendingQ, errMsg) {
    var ansEl = $('#aiAns');
    if (!ansEl) return;
    if (AI_WAIT_T) { clearTimeout(AI_WAIT_T); AI_WAIT_T = null; }   /* 새 렌더 전에 이전 대기 타이머 정리 */
    updateAiBar();
    if (!AI_CHAT.length && !pendingQ) {
      var hasKey = !!(localStorage.getItem(AI_KEY_LS) || '').trim();
      ansEl.innerHTML = '<p class="ai-ph">' + (hasKey
        ? '위 빠른 질문 버튼을 누르거나 궁금한 점을 직접 적어 주세요. 답변 뒤에도 이어서 질문할 수 있어요.'
        : '위 안내에서 무료 Gemini API 키를 1회만 입력하거나, 아래 📋 복사로 바로 질문할 수 있어요.') + '</p>';
      return;
    }
    var html = '';
    for (var i = 0; i < AI_CHAT.length; i++) {
      var m = AI_CHAT[i];
      if (m.role === 'user') {
        html += '<div class="ai-turn"><div class="ai-turn-u">Q. ' + esc(m.text) + '</div>';
        var next = AI_CHAT[i + 1];
        if (next && next.role === 'model') {
          html += '<div class="ai-turn-m">' + fmtAiHtml(next.text) + '</div></div>';
          i++;
        } else {
          html += '</div>';
        }
      }
    }
    if (pendingQ) {
      html += '<div class="ai-turn"><div class="ai-turn-u">Q. ' + esc(pendingQ) + '</div>' +
        (errMsg ? '<p class="ai-err">오류: ' + esc(errMsg) + '</p>' : '<p class="ai-ph">답변 중…</p>') + '</div>';
    }
    ansEl.innerHTML = html;
    ansEl.scrollTop = ansEl.scrollHeight;
    /* 12/19: 5초를 넘기면 '조금 더 확인 중이에요…'로 바뀌어 멈춘 것처럼 보이지 않게 */
    if (pendingQ && !errMsg) {
      AI_WAIT_T = setTimeout(function () {
        AI_WAIT_T = null;
        var ph = ansEl.querySelector('.ai-ph');
        if (ph) ph.textContent = '조금 더 확인 중이에요…';
      }, 5000);
    }
  }
  function openAiSheet(title, promptText, cacheKey) {
    AI_CTX.title = title || '현재 문제';
    AI_CTX.promptText = promptText || '';
    AI_CTX.key = cacheKey || '';
    /* 12/19: 이 문항(cacheKey)에 저장해 둔 질문·답변을 그대로 되살린다 — 닫았다 다시 열어도 유지 */
    AI_CHAT = aiHistFor(AI_CTX.key);
    var sh = $('#aiSheet');
    if (!sh) return;
    $('#aiCtx').textContent = '포함됨: ' + AI_CTX.title;
    var hasKey = !!(localStorage.getItem(AI_KEY_LS) || '').trim();
    $('#aiKeyBox').classList.toggle('hidden', hasKey);
    $('#aiKeyIn').value = localStorage.getItem(AI_KEY_LS) || '';
    $('#aiIn').value = '';
    sh.classList.remove('hidden');
    setAiCollapsed(false);   /* 새로 열 때는 펼친 상태로 */
    renderAiChat();
    sfx('tap');
  }
  function openAiFromLib(key) {
    var rec = LIBITEM[key];
    if (!rec) return;
    var p = rec.p, it = rec.it;
    var lines = ['[출제 프린트] ' + p.t + ' (' + it.n + '번, p.' + it.p + ')'];
    var stem = cleanTxt(it.q || it.t || '');
    if (stem) lines.push('[지문/문제]\n' + stem);
    if (it.o && it.o.length) lines.push('[보기]\n' + it.o.map(cleanTxt).join('\n'));
    if (it.a) lines.push('[정답] ' + it.a);
    if (it.s && it.s.length) lines.push('[핵심 답안]\n' + cleanTxt(it.s));
    if (it.e && (Array.isArray(it.e) ? it.e.length : String(it.e).trim())) lines.push('[앱 해설]\n' + cleanTxt(it.e));
    var exLib = lrExText(it);   /* 12/19: 자료실 문항의 쉬운 예(it.ex → 쌍둥이 문제 ex)도 함께 넘겨 AI가 해설과 모순되는 말을 못 하게 */
    if (exLib) lines.push('[쉬운 예]\n' + cleanTxt(exLib));
    /* itemKeyFor가 이미 'lib:'로 시작하므로 두 번 붙지 않게 한다 */
    var cacheKey = key.indexOf('lib:') === 0 ? key : ('lib:' + key);
    openAiSheet(p.t + ' · ' + it.n + '번', lines.join('\n\n'), cacheKey);
  }
  function openAiFromQuiz() {
    if (!QS || !QS.items || !QS.items.length) return;
    var it = QS.items[QS.i];
    var q = it && it.q ? it.q : it;
    if (!q) return;
    var lines = ['[과목/문항] ' + (SUBJ[q.s] ? SUBJ[q.s].name : q.s) + ' (' + q.i + ')'];
    if (q.q) lines.push('[문제]\n' + cleanTxt(q.q));
    var ord = (it && it.order && q.o && it.order.length === q.o.length)
      ? it.order
      : (q.o || []).map(function (_, idx) { return idx; });
    var keys = ['A', 'B', 'C', 'D'];
    if (q.o && q.o.length) {
      lines.push('[보기]\n' + ord.map(function (oi, pos) {
        return (keys[pos] || (pos + 1)) + ') ' + cleanTxt(q.o[oi]);
      }).join('\n'));
    }
    if (q.a !== undefined && q.o && q.o[q.a]) {
      var ansPos = ord.indexOf(Number(q.a));
      var ansLbl = ansPos >= 0 ? (keys[ansPos] || (ansPos + 1)) : (Number(q.a) + 1);
      lines.push('[정답] ' + ansLbl + ') ' + cleanTxt(q.o[q.a]));
    }
    var expTxt = q.e || q.exp;
    if (expTxt) lines.push('[앱 해설]\n' + cleanTxt(expTxt));
    /* 12/19: 쉬운 예(q.ex · 1줄 OX 선지별 oxEx)도 함께 — AI가 쉬운 예와 다른 말을 하던 문제 */
    var exTxt = (it && it.idx != null && q.oxEx && q.oxEx[it.idx]) ? String(q.oxEx[it.idx]) : (q.ex ? String(q.ex) : '');
    if (exTxt) lines.push('[쉬운 예]\n' + cleanTxt(exTxt));
    /* 12/19: 문항 ID(+파생 1줄 OX 선지 번호)를 대화 보존 키로 */
    var cacheKey = q.i + (it && it.idx != null ? '#ox' + it.idx : '');
    openAiSheet(cleanTxt(q.q).slice(0, 34) + '…', lines.join('\n\n'), cacheKey);
  }
  function sendAiQuestion(qText) {
    var q = String(qText || $('#aiIn').value || '').trim();
    if (!q) { toast('질문을 입력해 주세요'); return; }
    var key = (localStorage.getItem(AI_KEY_LS) || '').trim();
    if (!key) {
      $('#aiKeyBox').classList.remove('hidden');
      toast('먼저 Gemini 무료 API 키를 입력하거나 📋 복사를 써 주세요');
      return;
    }
    var btn = $('#aiSendBtn');
    if (btn) btn.disabled = true;
    $('#aiIn').value = '';
    /* 12/19: 응답을 기다리는 사이 다른 문항의 AI 질문을 열어도 대화가 섞이지 않게, 보낼 때의 문항·대화를 기억해 둔다 */
    var reqKey = AI_CTX.key, reqTitle = AI_CTX.title;
    var reqChat = AI_CHAT.slice();
    renderAiChat(q);
    /* 12/19: AI가 틀린 지문(X)의 함정 문구를 실제 요건처럼 거꾸로 설명한 일(중체포·감금죄) 뒤 법리 정확성 지시를 넣었다 */
    var sysPrompt = '너는 한국 경찰공무원(형사법·범죄학·경찰학) 수험생을 돕는 정확한 튜터다. '
      + '절대 법조문 요건·판례 결론·조문 번호·판례 번호를 지어내거나 추측하지 마라. 확실하지 않으면 지어내지 말고 모른다고 말해라. '
      + '틀린 지문(X)의 함정 문구(예: 실제로는 없는 요건을 끼워 넣은 표현)를 그 죄의 실제 요건인 것처럼 거꾸로 설명하지 마라. 실제 조문/판례의 요건이 무엇인지(예: 무엇이 필요하고 무엇은 불필요한지)를 정확히 구분해 설명해라. '
      + '함께 제공된 정답·해설·쉬운 예와 모순되는 말을 절대 하지 마라. '
      + '인사말, 자기소개("안녕하세요", "튜터입니다"), 서론("질문해주신 내용...", "결론부터 말씀드리면"), 구분선(---), 마크다운 제목(###)은 절대 쓰지 마라. '
      + '첫 문장부터 바로 핵심 답과 이유를 쉬운 한국어로 짧고 정확하게 답해라.';
    var apiText = reqChat.length === 0 ? (AI_CTX.promptText + '\n\n[질문]\n' + q) : q;
    var contents = reqChat.map(function (m) {
      return { role: m.role, parts: [{ text: m.apiText || m.text }] };
    });
    contents.push({ role: 'user', parts: [{ text: apiText }] });
    /* 12/19 (수진 님 제보 IMG_5395): 12/18 무료 키에서 실제로 즉시 동작한 건 gemini-3.5-flash-lite였다.
       3.8-flash를 맨 앞에 둔 뒤부터 1분+ 지연·Load failed — 정확한 모델을 먼저, 나머지는 예비로 둔다. */
    var models = ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.1-flash-lite'];
    /* 12/19: 타임아웃 8초(기존 25초) · 전체 예산 20초 · 같은 모델 재시도 없이 곧바로(150ms 뒤) 다음 모델 폴백.
       request마다 8초 AbortController 타임아웃을 걸고, 응답은 text() 후 JSON.parse로 비JSON(게이트웨이 오류 페이지 등)도 처리한다. */
    var AI_TRY_MS = 8000, AI_TOTAL_MS = 20000, AI_T0 = Date.now();
    function callGem(idx) {
      var model = models[idx];
      var left = AI_TOTAL_MS - (Date.now() - AI_T0);
      if (left <= 500) {
        var te = new Error('AI timeout'); te.name = 'AbortError'; return Promise.reject(te);
      }
      var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
      var tid = ctrl ? setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, Math.min(AI_TRY_MS, left)) : null;
      var opts = {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: sysPrompt }] },
          contents: contents,
          generationConfig: { temperature: 0.2 }   /* 12/19: 환각(지어낸 요건·조문) 줄이려 낮춤 */
        })
      };
      if (ctrl) opts.signal = ctrl.signal;
      return fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent?key=' + encodeURIComponent(key), opts).then(function (res) {
        return res.text().then(function (t) {
          if (tid) clearTimeout(tid);
          var data = null;
          try { data = JSON.parse(t); } catch (e) { data = null; }
          return { ok: res.ok, status: res.status, data: data };
        });
      }).then(function (r) {
        var emsg = (r.data && r.data.error && r.data.error.message) || '';
        /* 12/19: 키 자체가 틀린 오류만 멈추고, 모델 미지원·권한 오류(PERMISSION_DENIED 포함)는 다음 모델로 넘어간다 */
        var badKey = /API key not valid|API_KEY_INVALID/i.test(emsg);
        if (!r.ok && !badKey && idx + 1 < models.length) return callGem(idx + 1);
        return r;
      }).catch(function (err) {
        if (tid) clearTimeout(tid);
        /* 12/19: 타임아웃·네트워크 오류는 같은 모델에서 기다리지 않고 곧바로 다음 모델로 폴백 */
        if (idx + 1 < models.length) {
          return new Promise(function (resolve) {
            setTimeout(function () { resolve(callGem(idx + 1)); }, 150);
          });
        }
        throw err;
      });
    }
    callGem(0).then(function (r) {
      if (btn) btn.disabled = false;
      if (!r.ok || !r.data || !r.data.candidates || !r.data.candidates[0]) {
        var msg = (r.data && r.data.error && r.data.error.message) ? r.data.error.message : '응답을 받지 못했어요';
        if (r.status === 429 || /quota|rate limit|RESOURCE_EXHAUSTED/i.test(msg)) {
          msg = '무료 API 호출 한도에 잠시 걸렸어요. 1분 뒤 다시 누르거나 아래 📋 복사를 써 주세요.';
        }
        if (reqKey === AI_CTX.key) {
          if ($('#aiIn') && !($('#aiIn').value || '').trim()) $('#aiIn').value = q;
          aiHistSync();   /* 12/19: 오류가 나도 지금까지의 대화는 그대로 저장 */
          renderAiChat(q, msg);
        }
        return;
      }
      var parts = (r.data.candidates[0].content && r.data.candidates[0].content.parts) || [];
      var txt = parts.filter(function (p) { return !p.thought; }).map(function (p) { return p.text || ''; }).join('').trim();
      var nextChat = reqChat.concat([{ role: 'user', text: q, apiText: apiText }, { role: 'model', text: txt }]);
      if (reqKey === AI_CTX.key) {
        AI_CHAT = nextChat;
        aiHistSync();   /* 12/19: 질문·답변을 문항별 AI_HIST와 localStorage에 저장 */
        renderAiChat();
      } else if (reqKey) {
        /* 기다리는 사이 다른 문항으로 넘어갔으면 그 문항의 저장 내역에만 넣는다 */
        AI_HIST[reqKey] = { t: Date.now(), title: reqTitle, msgs: nextChat };
        aiHistSave();
      }
    }).catch(function (err) {
      if (btn) btn.disabled = false;
      var em = String((err && err.message) || err || '');
      if ((err && err.name === 'AbortError') || /load failed|failed to fetch|networkerror|network request failed|network connection was lost|abort/i.test(em)) {
        em = "네트워크 연결이 잠깐 불안정해 응답을 받지 못했어요. '질문하기'를 한 번 더 눌러 주세요.";
      }
      if (reqKey === AI_CTX.key) {
        /* 실패한 질문을 입력칸이 비어 있을 때만 되돌려 넣어 바로 재전송할 수 있게 한다 */
        if ($('#aiIn') && !($('#aiIn').value || '').trim()) $('#aiIn').value = q;
        aiHistSync();   /* 12/19: 오류 시에도 현재 대화 저장 */
        renderAiChat(q, em);
      }
    });
  }
  (function bindAiSheet() {
    var fbAi = $('#fbAi');
    if (fbAi) fbAi.onclick = openAiFromQuiz;
    var sh = $('#aiSheet');
    if (!sh) return;
    $('#aiSheetBg').onclick = closeAiSheet;
    $('#aiSheetX').onclick = function (e) { if (e && e.stopPropagation) e.stopPropagation(); closeAiSheet(); sfx('tap'); };
    /* 12/19 (수진 님 지시): 상단바(또는 위 손잡이 바)를 탭하면 접기 ↔ 펴기 — 안쪽 버튼은 각자 처리 */
    var hd = sh.querySelector('.ai-sheet-h');
    if (hd) hd.addEventListener('click', function (e) {
      var t = e.target;
      if (t && t.closest && t.closest('button')) return;
      setAiCollapsed(!AI_COLLAPSED);
      sfx('tap');
    });
    var tg = $('#aiToggle');
    if (tg) tg.onclick = function (e) { if (e && e.stopPropagation) e.stopPropagation(); setAiCollapsed(!AI_COLLAPSED); sfx('tap'); };
    var gr = $('#aiGrab');
    if (gr) gr.onclick = function (e) { if (e && e.stopPropagation) e.stopPropagation(); setAiCollapsed(!AI_COLLAPSED); sfx('tap'); };
    var clr = $('#aiClearBtn');
    if (clr) clr.onclick = function () {
      if (!AI_CHAT.length) return;
      AI_CHAT = [];
      aiHistSync();
      renderAiChat();
      toast('이 문항의 AI 대화를 비웠어요');
      sfx('tap');
    };
    $('#aiKeyBtn').onclick = function (e) { if (e && e.stopPropagation) e.stopPropagation(); $('#aiKeyBox').classList.toggle('hidden'); sfx('tap'); };
    $('#aiKeySave').onclick = function () {
      var v = ($('#aiKeyIn').value || '').trim();
      if (!v) { localStorage.removeItem(AI_KEY_LS); toast('저장된 키를 지웠어요'); $('#aiKeyBox').classList.add('hidden'); return; }
      localStorage.setItem(AI_KEY_LS, v);
      $('#aiKeyBox').classList.add('hidden');
      toast('API 키를 이 기기에 저장했어요');
      renderAiChat();
      sfx('ok');
    };
    $('#aiChips').addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('[data-aiq]') : null;
      if (!b) return;
      var q = b.getAttribute('data-aiq');
      sendAiQuestion(q);
    });
    $('#aiSendBtn').onclick = function () { sendAiQuestion(); };
    $('#aiIn').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendAiQuestion(); }
    });
    $('#aiCopyBtn').onclick = function () {
      var q = ($('#aiIn').value || '').trim() || '이 문제가 왜 정답인지 쉽게 설명해 주세요.';
      var txt = AI_CTX.promptText + '\n\n[질문]\n' + q;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(function () { toast('문제+질문을 복사했어요! 원하는 AI에 붙여넣으세요'); }).catch(function () { toast('복사 실패'); });
      } else toast('복사 기능을 지원하지 않는 브라우저예요');
    };
  })();

  /* ---------- 암기·자료 탭 ---------- */
  var MEMO = { seg: 'card' };
  function openMemo(seg) {
    if (seg) MEMO.seg = seg;
    $$('.tab').forEach(function (x) { x.classList.toggle('on', x.getAttribute('data-view') === 'memo'); });
    ['stage', 'review', 'memo', 'stats'].forEach(function (k) {
      var el = $('#view-' + k);
      if (el) el.classList.toggle('hidden', k !== 'memo');
    });
    renderMemo();
    window.scrollTo({ top: 0 });
  }
  function renderMemo() {
    syncMemoSegs();
    $$('#memoSeg .seg-b').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-seg') === MEMO.seg); });
    ['Card', 'Gp', 'Law', 'Lib', 'Phys', 'Mn'].forEach(function (k) {
      var el = $('#seg' + k);
      if (el) el.classList.toggle('hidden', MEMO.seg !== k.toLowerCase());
    });
    var s = SUBJ[S.subj];
    var sp = subjectPool(S.subj);
    $('#memoSub').textContent = s.name + ' · ' + (sp.beginner ? '아직 체크한 진도가 없어 1강 입문 범위로 보여줘요' : '체크한 진도 ' + sp.pool.length + '문제 안에서만 나와요');
    if (MEMO.seg === 'gp') {
      var g = $('#segGp');
      if (g && !g._built) { g.innerHTML = gpTableHtml(true); g._built = true; bindGpRows(g); }
    }
    if (MEMO.seg === 'law') {
      var w = $('#segLaw');
      if (!w._built) { w.innerHTML = lawHtml(); w._built = true; bindLawRows(w); }
    }
    if (MEMO.seg === 'mn') renderMn();
    if (MEMO.seg === 'lib') {
      var l = $('#segLib');
      l.innerHTML = libHtml(); l._built = true;
    }
    if (MEMO.seg === 'phys') {
      var p = $('#segPhys');
      if (!p._built) { p.innerHTML = physHtml(); p._built = true; }
    }
    if (MEMO.seg === 'card') cfPaint();
  }
  /* 서브탭은 과목에 따라 보인다: 자료실은 과목별 */
  function syncMemoSegs() {
    var gp = S.subj === 'gtelp';
    $$('#memoSeg .seg-b').forEach(function (b) {
      var seg = b.getAttribute('data-seg');
      var show = (seg === 'gp') ? gp : true;
      b.classList.toggle('hidden', !show);
    });
    if (MEMO.seg === 'gp' && !gp) MEMO.seg = 'card';
    var gb = $('#gpBtn'), lb = $('#libBtn');
    if (gb) gb.classList.toggle('hidden', !gp);
    if (lb) lb.classList.remove('hidden');
    syncTopHeight();
  }
  function rebuildMemo() {
    var g = $('#segGp'), l = $('#segLib'), p = $('#segPhys'), w = $('#segLaw');
    if (g) { g._built = false; }
    if (l) { l._built = false; }
    if (p) { p._built = false; }
    if (w) { w._built = false; }
    syncMemoSegs();
    var key = S.subj + '|' + scopeQPool(S.subj).length;
    if (CF.key !== key) { CF.deck = []; CF.key = key; }
    if (!$('#view-memo').classList.contains('hidden')) renderMemo();
  }

  /* ---------- 🃏 10초 암기 카드 ---------- */
  var CF = { deck: [], i: 0, flipped: false, hard: [] };

  /* ---------- 🃏 카드 뒷면 그리기 (수진 님 12/07 IMG_4227) ----------
     card.back(문자열)은 예전 그대로 두고(QA·검증이 보는 값), 화면에서만
     ① 판정 배지(⭕ O / ❌ X / 정답 ④ / 빈칸 정답) ② 해설 본문 으로 나눠 그린다.
     · 판정과 본문을 '·'로 붙여 쓰지 않고 배지로 떼어 낸다(O 초록 / X 빨강)
     · 본문은 왼쪽 정렬 · 오프화이트(--ink) · 500 굵기 · 15.5px / 1.62 로 긴 문장도 편하게
     · 노란 글씨는 전체가 아니라 핵심 구절(카드의 [[ ]] 형광펜)에만 옅게 칠한다
     · ①②③ 번호·' / ' 목록·문장 경계는 줄을 나눠 한눈에 들어오게 */
  function cfStripM(s) { return String(s == null ? '' : s).replace(/\[\[|\]\]/g, ''); }
  /* [[ ]] 형광펜을 떼어 내며 위치를 글자 번호로 남긴다 */
  function cfMarks(s) {
    var src = String(s == null ? '' : s), out = '', rs = [], open = -1, i = 0;
    while (i < src.length) {
      if (src.substr(i, 2) === '[[') { open = out.length; i += 2; continue; }
      if (src.substr(i, 2) === ']]') {
        if (open >= 0 && out.length > open) rs.push([open, out.length]);
        open = -1; i += 2; continue;
      }
      out += src.charAt(i); i++;
    }
    return { plain: out, ranges: rs };
  }
  /* 형광펜이 없는 카드는 따옴표로 묶인 핵심어만 (최대 3군데) */
  function cfQuoteRanges(s) {
    var rs = [], re = /[‘「｢]([^’」｣]{2,26})[’」｣]/g, m;
    while ((m = re.exec(s)) && rs.length < 3) rs.push([m.index, m.index + m[0].length]);
    return rs;
  }
  /* 문장 경계에서 줄을 나눈다 — 숫자 뒤 마침표(2018. 7. 22.)는 자르지 않는다 */
  function cfSent(s, force) {
    s = String(s || '').trim();
    if (!s) return [];
    if (!force && s.length < 46) return [s];
    var out = [], cur = '', i, ch, prev, rest;
    for (i = 0; i < s.length; i++) {
      ch = s.charAt(i); cur += ch;
      if (ch === '.' || ch === '。' || ch === '?' || ch === '!') {
        prev = s.charAt(i - 1); rest = s.slice(i + 1);
        if (!/[0-9]/.test(prev) && /^\s+[가-힣A-Za-z0-9①-⑩㉠-㉯ⓐ-ⓩ‘’"'「｢(]/.test(rest)) { out.push(cur.trim()); cur = ''; }
      }
    }
    if (cur.trim()) out.push(cur.trim());
    return out.length ? out : [s];
  }
  /* ① ② ③ 이 둘 이상이면 번호마다 한 줄로 끊는다 */
  function cfEnum(s) {
    var idx = [], re = /[①-⑩]/g, m, out = [], i, seg, first;
    while ((m = re.exec(s))) idx.push(m.index);
    if (idx.length < 2) return null;
    if (idx[0] > 0) { first = s.slice(0, idx[0]).trim(); if (first) out = out.concat(cfSent(first)); }
    for (i = 0; i < idx.length; i++) {
      seg = s.slice(idx[i], i + 1 < idx.length ? idx[i + 1] : s.length).trim();
      out = out.concat(cfSent(seg, true));
    }
    return out;
  }
  function cfLines(s, d) {
    s = String(s || '').replace(/\r/g, '').trim();
    if (!s) return [];
    var out, i, lines, ln, sub;
    /* 12/22: 데이터에 넣은 줄바꿈은 그대로 줄 경계 — 표·항목이 한 덩어리 벽으로 다시 합쳐지지 않게 */
    if (s.indexOf('\n') >= 0) {
      lines = s.split(/\n+/); out = [];
      for (i = 0; i < lines.length; i++) { if (lines[i].trim()) out = out.concat(cfLines(lines[i].trim(), d || 0)); }
      return out;
    }
    /* 12/22: 한 줄에 붙어 있는 '∙·•' 글머리표도 항목마다 줄을 나눈다 (표를 긁어 온 해설) */
    if (/[∙•⦁]/.test(s)) {
      var lead = /^[∙•⦁]\s*/.test(s);
      var body0 = lead ? s.replace(/^[∙•⦁]\s*/, '') : s;
      var bp = body0.split(/\s*[∙•⦁]\s*/);
      if (lead || bp.length > 1) {
        out = [];
        for (i = 0; i < bp.length; i++) {
          ln = bp[i].trim(); if (!ln) continue;
          sub = cfLines(ln, d || 0);
          if (i === 0 && lead && sub.length) sub[0] = '∙ ' + sub[0];
          out = out.concat(sub);
        }
        return out;
      }
    }
    var parts = s.split(/\s+\/\s+/);
    if (parts.length > 1 && (d || 0) < 2) {
      out = [];
      for (i = 0; i < parts.length; i++) out = out.concat(cfLines(parts[i], (d || 0) + 1));
      return out;
    }
    var en = cfEnum(s);
    if (en) return en;
    return cfSent(s);
  }
  /* 빈칸 카드의 답처럼 짧은 낱말인가 (해설 문장과 구분) */
  function cfKeyish(s) {
    s = String(s || '').trim();
    if (!s || s.length > 28) return false;
    if (/[.?!。…]/.test(s)) return false;
    if (/(다|요|죠|니다|니까|는데|지만|면서|하며|하여)$/.test(s)) return false;
    return true;
  }
  function cfSubHtml(txt) {
    return '<p class="fcb-sub">' + esc(cfStripM(txt)) + '</p>';
  }
  /* 12/22: 표를 한 줄로 긁어 온 해설 — 【소제목】·❙소제목❙·<소제목>·[보충지문]·◆ 머리줄은
     본문과 구분되는 머리칸으로, 나머지 한 줄은 본문/글머리표/표 행 이름으로 그린다 */
  function cfRowHtml(t) {
    var raw = String(t == null ? '' : t), txt = cfStripM(raw).trim(), mm, rest;
    if ((mm = /^【\s*([^【】]+?)\s*】\s*([\s\S]*)$/.exec(txt))) {
      rest = mm[2].trim();
      return cfSubHtml(mm[1]) + (rest ? cfRowText(rest) : '');
    }
    if ((mm = /^❙\s*([^❙]+?)\s*❙\s*([\s\S]*)$/.exec(txt))) {
      rest = mm[2].trim();
      return cfSubHtml(mm[1]) + (rest ? cfRowText(rest) : '');
    }
    if (/^\[\s*보충지문\s*\]$/.test(txt)) return cfSubHtml('📖 보충지문');
    if ((mm = /^<([^<>\n]{1,45})>\s*([\s\S]*)$/.exec(txt))) {
      rest = mm[2].trim();
      return cfSubHtml(mm[1]) + (rest ? cfRowText(rest) : '');
    }
    if ((mm = /^[◆◈➤]\s*(.+)$/.exec(txt))) {
      rest = mm[1].trim();
      if (rest.length <= 40 && !/[.。]$/.test(rest) && !/[:：]/.test(rest)) return cfSubHtml('◆ ' + rest);
    }
    /* 표의 행 이름 — '발양성 (發揚性)'처럼 짧게 끝나는 꼬리표만 노랗게 */
    if (txt.length <= 26 && /^[가-힣A-Za-z][가-힣A-Za-z\s]{0,10}\([^()]{1,16}\)$/.test(txt))
      return '<p class="fcb-l fcb-lab">' + esc(txt) + '</p>';
    return cfRowText(raw);
  }
  /* 한 줄 본문 그리기 — 형광펜은 이 줄 안에서만 칠한다 */
  function cfRowText(t) {
    var mk = cfMarks(t), plain = mk.plain, rs = mk.ranges, i, pv = [];
    /* [[핵심구]]는 해설과 같은 긍정 빨강 / 부정 파랑 규칙 (따옴표로 고른 낱말은 그대로) */
    for (i = 0; i < rs.length; i++) pv.push(pnDecide(plain, rs[i][0], rs[i][1], plain.slice(rs[i][0], rs[i][1])));
    if (!rs.length) rs = cfQuoteRanges(plain);
    var m = /^([①-⑩])\s*/.exec(plain), bm = null, n = '', body = plain, h = '', p = 0, s, e, off = 0;
    if (m) { n = '<b class="fcb-n">' + esc(m[1]) + '</b>'; body = plain.slice(m[0].length); off = m[0].length; }
    else if ((bm = /^[∙•⦁]\s*/.exec(plain))) { n = '<span class="fcb-dot">•</span>'; body = plain.slice(bm[0].length); off = bm[0].length; }
    for (i = 0; i < rs.length; i++) {
      s = rs[i][0] - off; e = rs[i][1] - off;
      if (e <= Math.max(s, 0) || s >= body.length) continue;
      s = Math.max(s, 0); e = Math.min(e, body.length);
      if (s < p) s = p;
      h += esc(body.slice(p, s)) + '<em class="fcb-hl' + (pv[i] === 'p' ? ' pos' : (pv[i] === 'n' ? ' neg' : '')) + '">' +
        esc(body.slice(s, e)) + '</em>';
      p = e;
    }
    h += esc(body.slice(p));
    return '<p class="fcb-l' + (m ? ' fcb-li' : (bm ? ' fcb-bul' : '')) + '">' + n + h + '</p>';
  }
  /* back 문자열을 판정·정답·머리줄·본문으로 나눈다 (문자열은 건드리지 않음) */
  function cfBackParts(card) {
    var back = String((card && card.back) || '');
    var src = (card && card.bh && cfStripM(card.bh) === back) ? card.bh : back;
    var s = src.trim(), m;
    var P = { verdict: '', vsub: '', chip: '', key: '', head: '', body: [], note: '' };
    if ((m = /^([⭕❌])\s*([OX])\s*(?:[(（]([^)）]*)[)）])?\s*(?:·\s*)?([\s\S]*)$/.exec(s))) {
      P.verdict = m[2];
      P.vsub = m[3] || (m[2] === 'O' ? '옳다' : '옳지 않다');
      s = m[4] || '';
      /* 배지가 판정을 이미 말하므로 본문이 같은 말로 시작하면 지운다 */
      s = s.replace(/^정답\s*[OX]\s*[.。]\s*/, '').replace(/^[OX]\s*(?:이에요|예요|이다|입니다)\s*[.。]\s*/, '');
    } else if ((m = /^정답\s*([①-⑩])\s*([\s\S]*)$/.exec(s))) {
      P.chip = '정답 ' + m[1]; s = m[2];
    } else if ((m = /^(.+?)\s·\s정답\s·\s([\s\S]+)$/.exec(s))) {
      P.key = m[1].trim(); P.note = m[2].trim(); s = '';
    } else if ((m = /^(.+?)\s·\s([\s\S]+)$/.exec(s)) && cfKeyish(m[1])) {
      P.key = m[1].trim(); s = m[2];
    } else if (cfKeyish(s)) {
      P.key = s; s = '';
    }
    s = String(s || '').trim();
    /* '정답 ② <보기·풀이>' — 맨 앞 보기 문장은 굵은 머리줄로(정답이 무엇인지 한눈에),
       나머지 ' · ' 목록과 문장은 줄로 끊는다 */
    if (P.chip && s) {
      var pc = s.split(/\s·\s/), pl = [], p0 = (pc.shift() || '').trim();
      if (p0 && pc.length && p0.length <= 30 && !/[.。]$/.test(p0)) P.head = cfStripM(p0);
      else if (p0) pc.unshift(p0);
      for (var pi = 0; pi < pc.length; pi++) { if (pc[pi].trim()) pl = pl.concat(cfLines(pc[pi].trim())); }
      P.body = pl; s = '';
    }
    if (s) P.body = cfLines(s);
    /* 12/22: '해설 ㉡ 우울성 …'처럼 앞줄과 같은 말을 한 번 더 읊은 줄은 지운다 */
    if (P.body.length) {
      var bl = [], prev0 = null, k, cur;
      for (k = 0; k < P.body.length; k++) {
        cur = String(P.body[k] || '').trim();
        if (!cur) continue;
        cur = cur.replace(/^(?:\[\[)?해설\s*[:：]?\s*/, function (mm) { return /^\[\[/.test(mm) ? '[[' : ''; });
        if (prev0 !== null && cur === prev0) continue;
        bl.push(cur); prev0 = cur;
      }
      P.body = bl;
    }
    P.key = cfStripM(P.key);
    P.note = cfStripM(P.note);
    return P;
  }
  function cfBackHtml(card) {
    var P = cfBackParts(card), body = '', i, h = '';
    /* O/X 카드면 해설과 같은 정답 문맥으로 긍정·부정을 가린다 */
    var pcx = (P.verdict && card && /^q-/.test(String(card.id || ''))) ? { a: P.verdict, key: pnKeyQ({ i: String(card.id).slice(2) }), s: ((qById(String(card.id).slice(2)) || {}).s || '') } : null;
    pnWith(pcx, function () { for (i = 0; i < P.body.length; i++) body += cfRowHtml(P.body[i]); });
    /* 틀린 문장(X)은 '바로잡기'(바른 내용)를 외운다 — 틀린 문장을 여러 번 보면 맞는 말처럼 익숙해진다 */
    if (body) body = '<div class="fcb-body">' + (P.verdict === 'X' ? '<span class="fcb-fixk">✅ 바로잡기</span>' : '') + body + '</div>';
    if (!P.verdict && !P.chip && !P.key && !P.head && !body) return esc(cfStripM(card && card.back));
    /* 짧은 답 하나만 있는 카드만 가운데 — 해설·원문이 붙으면 왼쪽 정렬 */
    var cls = 'fcb' + (!body && !P.head && !P.note ? ' fcb-c' : '');
    if (P.verdict) {
      /* ✕ 기호와 X 글자가 같이 나와 X가 두 번 보였다 (수진 님 12/07 IMG_4277) → 글자 하나만 */
      h += '<span class="fcb-v ' + (P.verdict === 'O' ? 'o' : 'x') + '"><b class="fcb-t">' + P.verdict + '</b><i>' + esc(P.vsub) + '</i></span>';
    } else if (P.chip) {
      h += '<span class="fcb-v ans"><b class="fcb-t">' + esc(P.chip) + '</b></span>';
    } else if (P.key) {
      h += '<span class="fcb-v key">정답</span>';
    }
    if (P.key) h += '<div class="fcb-key' + (P.key.length > 14 ? ' sm' : '') + '">' + esc(P.key) + '</div>';
    if (P.head) h += '<p class="fcb-head">' + esc(P.head) + '</p>';
    h += body;
    if (P.note) h += '<p class="fcb-note">' + esc(P.note) + '</p>';
    if (card && card.note) h += '<span class="fc-note">' + esc(card.note) + '</span>';
    return '<div class="' + cls + '">' + h + '</div>';
  }
  /* 12/19 ④: 카드 id 'q-<문항ID>'는 원 문항으로 찾아 S.qd 간격 반복을 읽는다.
     hard → due<=오늘 → 오래된(3일 넘게 안 본) → 안 본 카드 → 최근(3일 안) 본 카드 */
  function cfCardRank(card) {
    var t = todayStr();
    var hard = (S.cards || {})[card.id] === 'hard' ? 0 : 1;
    var q = /^q-/.test(String(card.id || '')) ? qById(String(card.id).slice(2)) : null;
    var r = q && S.qd ? S.qd[q.i] : null;
    if (!r || !r[0]) return [hard, 1, 2, ''];
    if (r[3] && r[3] <= t) return [hard, 0, 0, r[0]];
    return (dayGap(r[0], t) >= 3) ? [hard, 1, 1, r[0]] : [hard, 1, 3, r[0]];
  }
  function cfStart(deck) {
    if (!deck) {
      var d = cardDeck();
      var cards = shuffle(d.cards.slice());
      /* 12/19 ④: 무순 추출 대신 hard → due<=오늘 → 오래된 순 → 안 본 순 (같은 순위는 섞인 순서 그대로) */
      cards.sort(function (a, b) {
        var ka = cfCardRank(a), kb = cfCardRank(b);
        for (var i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return ka[i] < kb[i] ? -1 : 1;
        return 0;
      });
      deck = cards;
    }
    CF.deck = deck; CF.i = 0; CF.flipped = false; CF.hard = [];
    cfPaint();
  }
  function cfPaint() {
    if (!$('#fcard')) return;
    if (!CF.deck.length) cfStart();
    if (!CF.deck.length) {
      $('#cfMeta').textContent = '카드 0장';
      $('#fcTag').textContent = '준비 중';
      $('#fcFront').textContent = '체크한 진도에 카드가 아직 없어요. 강의를 체크해 주세요.';
      $('#fcBack').textContent = '';
      $('#fcard').classList.remove('flipped');
      $('#fcKnown').disabled = true; $('#fcHard').disabled = true;
      return;
    }
    /* v7.3.37 (수진 님 12/14 확인): 카드를 뒤집어 답을 확인하기 전에는 '외웠음·헷갈림'을 누를 수 없게.
       떠올려 보지 않고 매긴 '외웠다'는 실제보다 부풀려져(Nelson & Dunlosky 1991) 못 외운 카드가 복습에서 빠진다 */
    $('#fcKnown').disabled = !CF.flipped; $('#fcHard').disabled = !CF.flipped;
    var card = CF.deck[CF.i];
    $('#cfMeta').textContent = (CF.i + 1) + ' / ' + CF.deck.length + '장';
    /* 12/19 ②: 뒤집기 전에는 과목명만 — 단원명은 카드를 뒤집은 뒤에 공개 */
    $('#fcTag').textContent = CF.flipped ? card.tag : String(card.tag || '').split(' · ')[0];
    $('#fcFront').textContent = card.front;
    var fLen = String(card.front || '').length;
    $('#fcFront').className = 'fc-face fc-front' + (fLen > 200 ? ' fc-xlong' : fLen > 110 ? ' fc-long' : '') + (/\n/.test(card.front || '') ? ' fc-list' : '');   /* v7.3.7 통합 카드 지문 목록 */
    $('#fcBack').innerHTML = cfBackHtml(card);
    $('#fcard').classList.toggle('flipped', CF.flipped);
    /* 12/22: 카드를 새로 그리면 맨 위부터 — 앞 카드에서 내린 스크롤 위치가 남지 않게 */
    var fcs = document.querySelector('#fcard .fc-scroll'); if (fcs) fcs.scrollTop = 0;
  }
  function cfAnswer(known) {
    var card = CF.deck[CF.i];
    if (!card || !CF.flipped) return;
    S.cards = S.cards || {};
    S.cards[card.id] = known ? 'ok' : 'hard';
    if (!known) CF.hard.push(card);
    /* 12/19 ④: 카드 id가 'q-<문항ID>'인 카드는 간격 반복(S.qd)에 그대로 기록 */
    if (/^q-/.test(String(card.id || ''))) {
      var cq = qById(String(card.id).slice(2));
      if (cq) rateRecall(cq, !!known, 'card');
    }
    save();
    if (known) brkTick();
    sfx(known ? 'tap' : 'no');
    CF.i++; CF.flipped = false;
    if (CF.i >= CF.deck.length) {
      if (CF.hard.length) {
        var again = CF.hard.slice();
        CF.deck = shuffle(again); CF.i = 0; CF.hard = [];
        toast('헷갈린 ' + again.length + '장만 다시 돌아와요');
      } else {
        CF.deck = []; cfStart();
        toast('한 바퀴 다 봤어요 · 새 순서로 다시!');
        return;
      }
    }
    cfPaint();
  }

  /* ---------- 🧩 핵심 빈칸 채우기 ---------- */
  var BQ = null;
  /* 12/19 ④: 빈칸 후보 정렬 — due<=오늘 → 오래된(3일 넘게 안 본) → 안 본 문장 → 최근(3일 안) 본 문장 */
  function blankRank(it) {
    var t = todayStr();
    var q = qById(it && it.id);
    var r = q && S.qd ? S.qd[q.i] : null;
    if (!r || !r[0]) return [1, 2, ''];
    if (r[3] && r[3] <= t) return [0, 0, r[0]];
    return (dayGap(r[0], t) >= 3) ? [1, 1, r[0]] : [1, 3, r[0]];
  }
  function startBlank() {
    var d = blankDeck(), items = d.blanks.slice();
    if (!items.length) {
      toast(d.beginner ? '아직 빈칸으로 만들 문항이 없어요. 강의를 체크해 주세요.' : '배운 진도에 빈칸 문항이 아직 없어요.');
      return;
    }
    var keys = [];
    var byUnit = {}, keyUnit = {};
    items.forEach(function (it) {
      if (keys.indexOf(it.key) < 0) keys.push(it.key);
      var q = qById(it.id);
      var uk = q ? qUnitKey(q) : ('x:' + it.id);
      keyUnit[it.key] = uk;
      if (!byUnit[uk]) byUnit[uk] = [];
      if (byUnit[uk].indexOf(it.key) < 0) byUnit[uk].push(it.key);
    });
    /* 12/19 ④: 단순 섞기 대신 due<=오늘·오래된 순·안 본 순으로 상위 8개 (같은 순위는 섞인 순서 그대로) */
    var ranked = shuffle(items.slice()).sort(function (a, b) {
      var ka = blankRank(a), kb = blankRank(b);
      for (var i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return ka[i] < kb[i] ? -1 : 1;
      return 0;
    });
    var deck = shuffle(ranked.slice(0, Math.min(8, ranked.length)));
    deck.forEach(function (it) {
      /* 12/19 ④: 오답 보기 3개는 같은 단원(qUnitKey)의 다른 key에서 먼저 — 부족할 때만 덱 전체에서 보충 */
      var uk = keyUnit[it.key] || '';
      var ch = shuffle((byUnit[uk] || []).filter(function (k) { return k !== it.key; })).slice(0, 3);
      if (ch.length < 3) {
        var rest = shuffle(keys.filter(function (k) { return k !== it.key && ch.indexOf(k) < 0; }));
        ch = ch.concat(rest.slice(0, 3 - ch.length));
      }
      it.choices = shuffle(ch.concat([it.key]));
    });
    BQ = { items: deck, i: 0, ok: 0, locked: false, xp: 0, answered: false };
    document.body.style.overflow = 'hidden';
    $('#blank').classList.remove('hidden');
    paintBlank();
  }
  function paintBlank() {
    var it = BQ.items[BQ.i];
    BQ.locked = false; BQ.answered = false;
    /* 12/19 ②: 풀기 전에는 과목명만 — 단원명은 답한 뒤에 보여 준다 */
    $('#bTitle').textContent = '🧩 빈칸 채우기 · ' + String(it.tag || '').split(' · ')[0];
    $('#bCount').textContent = (BQ.i + 1) + '/' + BQ.items.length;
    $('#bBar').style.width = (BQ.i / BQ.items.length * 100) + '%';
    var h = '<div class="q-tag">빈칸에 들어갈 말을 골라 주세요</div>';
    h += '<p class="blank-text">' + esc(it.text).replace('( ____ )', '<b class="blk">( ____ )</b>') + '</p>';
    h += '<div class="blank-choices">';
    it.choices.forEach(function (c, i) {
      h += '<button class="blank-c" data-c="' + i + '">' + esc(c) + '</button>';
    });
    h += '</div><div id="bFb" class="blank-fb hidden"></div>';
    /* 빈칸에서도 4지선다·1줄 OX와 똑같이 오답노트 담기 + 내 메모 (수진 님 12/06 IMG_4156) */
    h += '<div class="blank-tools"><button class="lr-wbtn b-wbtn" type="button" id="bWrong">🔖 오답노트 담기</button></div>';
    h += memoBlock(it.id, {
      max: 600, title: '내 메모', empty: '메모 작성', pv: 30, rows: 2, cls: ' imemo bmemo',
      ph: '이 빈칸에서 헷갈린 점만 짧게 (자동 저장)'
    });
    $('#bBody').innerHTML = h;
    $('#bBody').scrollTop = 0;
    $$('#bBody .blank-c').forEach(function (b) {
      b.onclick = function () { blankAnswer(b.getAttribute('data-c'), b); };
    });
    bindMemo($('#bBody'));
    var wb = $('#bWrong');
    if (wb) {
      paintBlankWrong(wb, it);
      wb.onclick = function () { toggleBlankWrong(wb, it); sfx('tap'); };
    }
  }
  function blankQ(it) { return qById(it && it.id); }
  function paintBlankWrong(btn, it) {
    var on = !!(S.wrong || {})[it.id];
    btn.classList.toggle('on', on);
    btn.textContent = on ? '🔖 오답노트 담김' : '🔖 오답노트 담기';
  }
  function toggleBlankWrong(btn, it) {
    var q = blankQ(it);
    if (!q) return;
    if (S.wrong[it.id]) { delete S.wrong[it.id]; toast('오답노트에서 뺐어요'); }
    else { addWrong(q); toast('오답노트에 담았어요'); }
    save();
    paintBlankWrong(btn, it);
    renderAll();
  }
  function blankAnswer(ci, btn) {
    if (!BQ || BQ.answered) return;
    BQ.answered = true;
    var it = BQ.items[BQ.i];
    var pick = it.choices[Number(ci)];
    var ok = pick === it.key;
    $$('#bBody .blank-c').forEach(function (b) {
      b.disabled = true;
      var v = it.choices[Number(b.getAttribute('data-c'))];
      if (v === it.key) b.classList.add('ok');
    });
    if (!ok) btn.classList.add('no');
    /* 12/10: 맞혀도 qd·SRS에 안 남던 빈칸 — 맞힘/틀림을 그대로 간격 반복에 넣는다 */
    var q0 = blankQ(it);
    if (q0) {
      rateRecall(q0, ok, 'blank');
      var wb0 = $('#bWrong'); if (wb0) paintBlankWrong(wb0, it);
    }
    touchStreak();
    var gain = ok ? 8 : 2;
    BQ.xp += gain; S.xp += gain;
    if (S.days[todayStr()]) S.days[todayStr()].xp = (S.days[todayStr()].xp || 0) + gain;
    if (ok) BQ.ok++;
    sfx(ok ? 'ok' : 'no');
    save(); renderHud(); renderQuest(); renderMascot(); renderChallenges(); renderDash();
    var fb = $('#bFb');
    fb.className = 'blank-fb ' + (ok ? 'ok' : 'no');
    $('#bTitle').textContent = '🧩 빈칸 채우기 · ' + it.tag;   /* 12/19 ②: 답한 뒤 단원명 공개 */
    var noteK = q0 ? noteForKey(q0, it.key) : '';
    fb.innerHTML = '<b>' + (ok ? '정답이에요!' : '아쉬워요 · 정답: ' + esc(it.key)) + '</b>' +
      '<i>원문 · ' + esc(it.full) + '</i>' +
      (noteK ? '<p class="blank-note"><span>💡 해설 발췌</span>' + esc(noteK) + '</p>' : (it.note ? '<em>' + esc(it.note) + '</em>' : '')) +
      (q0 ? '<button class="btn ghost wide" id="bOpenQ">원 문제/해설 보기</button>' : '') +
      '<button class="btn primary wide" id="bNext">' + (BQ.i + 1 >= BQ.items.length ? '결과 보기' : '다음') + '</button>';
    var bOpen = $('#bOpenQ');
    if (bOpen) bOpen.onclick = function () {
      if (!q0) return;
      closeBlank();
      startSession('ids', { ids: [q0.i], n: 1, noScope: true, title: '🧩 빈칸 원 문제 · 해설' });
    };
    $('#bNext').onclick = function () {
      if (BQ.i + 1 >= BQ.items.length) return finishBlank();
      BQ.i++; paintBlank();
    };
  }
  function finishBlank() {
    var tot = BQ.items.length, ok = BQ.ok, xp = BQ.xp;
    $('#bBar').style.width = '100%';
    $('#bBody').innerHTML = '<div class="summary"><div class="big">🧩</div>' +
      '<h2>' + ok + ' / ' + tot + ' 정답</h2><p>빈칸으로 꺼내 보면 훨씬 오래 남아요</p>' +
      '<button class="btn primary wide" id="bAgain">한 번 더</button>' +
      '<button class="btn ghost wide" id="bHome">닫기</button></div>';
    $('#bAgain').onclick = function () { closeBlank(); startBlank(); };
    $('#bHome').onclick = function () { closeBlank(); renderAll(); };
  }
  function closeBlank() {
    $('#blank').classList.add('hidden');
    $('#bBody').innerHTML = '';
    document.body.style.overflow = '';
    BQ = null;
  }

  /* ---------- 계급 시트: 포인트 쓰기 ---------- */
  function xpSpendHtml() {
    var xp = S.xp || 0;
    return '<div class="xp-sec">' +
      '<div class="xp-use"><span>🎟️ 힌트권 · ' + HINT_COST + ' ' + XP_LABEL + '</span><span>🛡️ 출석 방패 · ' + SHIELD_COST + ' ' + XP_LABEL + '</span></div>' +
      '<div class="sheet-note" style="margin-top:6px">힌트권은 보기를 지우지 않고, 그 문제의 쟁점(법조문·핵심 단어)을 알려줘요 · 한 문제당 1회</div>' +
      '<div class="sheet-note" style="margin-top:8px">쓸 수 있는 ' + XP_LABEL + ' ' + xpAvail() + ' · 누적 ' + xp + ' (계급은 누적으로 올라가요)</div></div>';
  }

  /* ---------- 첫 화면 타일 · 방패 ---------- */
  function renderTiles() {
    var sp = subjectPool(S.subj);
    var t1 = $('#tileAllSub');
    if (t1) {
      if (S.qlen >= ENDLESS) {
        /* [끝까지]도 체크한 진도 안에서만 — 숫자는 실제로 낼 문항 수 */
        var ep = endlessPool();
        t1.textContent = ep.length ? ('체크한 진도 전체 ' + ep.length + '문제')
                                   : ('1강 입문 ' + beginnerPool(S.mix ? null : S.subj).length + '문제');
      } else {
        t1.textContent = (sp.beginner ? '1강 입문 ' : '배운 진도 ') + sp.pool.length + '문제';
      }
    }
    var wn = poolWrong().length;
    var wdue = wn ? poolWrong().filter(function (q) { return wrongDue(S.wrong[q.i]); }).length : 0;
    var t2 = $('#tileWrongSub'); if (t2) t2.textContent = (wn || poolWrongOutN()) ? rvText(false) : '오답 없음';
    var cd = cardDeck().cards.length;
    var t3 = $('#tileCardSub'); if (t3) t3.textContent = cd ? '카드 ' + cd + '장' : '카드 준비 중';
    var bd = blankDeck().blanks.length;
    var t4 = $('#tileBlankSub'); if (t4) t4.textContent = bd ? '빈칸 ' + bd + '문제' : '빈칸 준비 중';
  }
  function shieldGap() {
    var st = S.streak || {}, t = todayStr();
    if (!st.last || st.last === t) return 0;
    return dayDiff(st.last, t);
  }
  function canShield() {
    if (shieldGap() !== 2) return false;
    return !((S.shields || {})[ydayStr()]);
  }
  function renderShield() {
    var el = $('#shieldBar');
    if (!el) return;
    el.classList.toggle('hidden', !canShield());
  }
  function buyShield() {
    if (!canShield()) return;
    if (xpAvail() < SHIELD_COST) { toast('🛡️ 아직 방패를 쓸 수 없어요 · 문제를 조금 더 풀면 쓸 수 있어요'); return; }   /* 12/07 포인트를 화면에서 빼서 P 숫자는 안내하지 않는다 */
    if (!spendXp(SHIELD_COST)) return;
    S.shields[ydayStr()] = 1;
    save(); sfx('crown'); confetti(40);
    toast('🛡️ 어제 불꽃을 지켰어요 · 오늘 한 문제만 풀면 연속이 이어져요');
    renderShield(); renderWeek(); renderHud();
  }

  /* ---------- 💪 경찰 순환식 체력검사 기준표 + 일상 대비 루틴 ---------- */
  function svgRun() {
    return '<svg viewBox="0 0 96 64" class="ex-svg ex-run" aria-hidden="true">' +
      '<line class="ex-ground" x1="4" y1="56" x2="92" y2="56"/>' +
      '<g class="ex-hurdle"><rect x="56" y="36" width="13" height="2.6" rx="1"/><line x1="58" y1="38" x2="58" y2="56"/><line x1="67" y1="38" x2="67" y2="56"/></g>' +
      '<g class="ex-runner"><circle cx="24" cy="21" r="4.6"/>' +
      '<line x1="24" y1="26" x2="24" y2="40"/>' +
      '<line class="ex-legA" x1="24" y1="40" x2="18" y2="53"/><line class="ex-legB" x1="24" y1="40" x2="31" y2="53"/>' +
      '<line class="ex-armA" x1="24" y1="30" x2="17" y2="36"/><line class="ex-armB" x1="24" y1="30" x2="31" y2="36"/></g>' +
      '</svg>';
  }
  function svgHurdle() {
    return '<svg viewBox="0 0 96 64" class="ex-svg ex-hurdle2" aria-hidden="true">' +
      '<line class="ex-ground" x1="4" y1="56" x2="92" y2="56"/>' +
      '<line class="ex-bar" x1="30" y1="34" x2="66" y2="34"/>' +
      '<line class="ex-bar" x1="32" y1="34" x2="32" y2="56"/><line class="ex-bar" x1="64" y1="34" x2="64" y2="56"/>' +
      '<g class="ex-jump"><g class="ex-figure"><circle cx="18" cy="20" r="4.4"/>' +
      '<line class="ex-torso" x1="18" y1="25" x2="18" y2="40"/>' +
      '<line class="ex-lim" x1="18" y1="29" x2="11" y2="34"/><line class="ex-lim" x1="18" y1="29" x2="25" y2="34"/>' +
      '<line class="ex-lim" x1="18" y1="40" x2="12" y2="52"/><line class="ex-lim" x1="18" y1="40" x2="24" y2="52"/></g></g>' +
      '</svg>';
  }
  function svgPull() {
    return '<svg viewBox="0 0 96 64" class="ex-svg ex-pull" aria-hidden="true">' +
      '<path class="ex-arc" d="M 26 50 A 22 22 0 0 1 70 50" fill="none"/>' +
      '<circle class="ex-pivot" cx="48" cy="50" r="2.6"/>' +
      '<g class="ex-lever"><line x1="48" y1="50" x2="48" y2="26"/>' +
      '<circle class="ex-knob" cx="48" cy="24" r="5"/></g>' +
      '<text class="ex-cap" x="16" y="62">당기기</text><text class="ex-cap" x="60" y="62">밀기</text>' +
      '</svg>';
  }
  function svgRescue() {
    return '<svg viewBox="0 0 96 64" class="ex-svg ex-rescue" aria-hidden="true">' +
      '<line class="ex-ground" x1="6" y1="52" x2="90" y2="52"/>' +
      '<line class="ex-dist" x1="18" y1="58" x2="78" y2="58"/>' +
      '<text class="ex-cap" x="34" y="63">10.7m</text>' +
      '<g class="ex-doll"><rect x="16" y="44" width="22" height="7" rx="3.5"/>' +
      '<circle cx="20" cy="47.5" r="3.6"/></g>' +
      '<g class="ex-puller"><circle cx="76" cy="28" r="4.2"/>' +
      '<line x1="76" y1="33" x2="72" y2="47"/><line x1="72" y1="47" x2="67" y2="52"/>' +
      '<line x1="72" y1="47" x2="78" y2="52"/><line x1="76" y1="36" x2="64" y2="42"/></g>' +
      '</svg>';
  }
  function svgTrigger() {
    return '<svg viewBox="0 0 96 64" class="ex-svg ex-trigger" aria-hidden="true">' +
      '<circle class="ex-ring" cx="48" cy="34" r="20"/>' +
      '<circle class="ex-dot" cx="48" cy="34" r="4"/>' +
      '<g class="ex-finger"><rect x="45" y="8" width="6" height="16" rx="3"/>' +
      '<line class="ex-armline" x1="48" y1="8" x2="48" y2="2"/></g>' +
      '<text class="ex-cap" x="30" y="62">16 + 15회</text>' +
      '</svg>';
  }
  /* ---- 일상 연습: 무엇을 잡고 어떻게 움직이는지 그림에 그대로 ---- */
  function svgStairs() {
    return '<svg viewBox="0 0 96 72" class="ex-svg ex-stairs" aria-hidden="true">' +
      '<path class="ex-step" d="M10 62 h20 v-13 h20 v-13 h20 v-13 h18" fill="none"/>' +
      '<text class="ex-cap" x="72" y="12">2칸씩</text>' +
      '<g class="ex-foot"><rect x="8" y="55" width="11" height="5" rx="2.5"/></g>' +
      '<g class="ex-uparrow"><line x1="31" y1="58" x2="31" y2="34"/><path d="M25 40 l6 -7 6 7" fill="none"/></g>' +
      '</svg>';
  }
  function svgBurpee() {
    return '<svg viewBox="0 0 96 72" class="ex-svg ex-burpee" aria-hidden="true">' +
      '<line class="ex-ground" x1="6" y1="64" x2="90" y2="64"/>' +
      /* 왼쪽: 선 자세 */
      '<g class="ex-stand"><circle cx="20" cy="22" r="5"/><line x1="20" y1="27" x2="20" y2="46"/>' +
      '<line x1="20" y1="46" x2="14" y2="62"/><line x1="20" y1="46" x2="26" y2="62"/>' +
      '<line x1="20" y1="32" x2="12" y2="24"/><line x1="20" y1="32" x2="28" y2="24"/></g>' +
      /* 오른쪽: 엎드린 자세 */
      '<g class="ex-plank"><circle cx="76" cy="50" r="5"/><line x1="71" y1="52" x2="50" y2="58"/>' +
      '<line x1="50" y1="58" x2="34" y2="60"/><line x1="71" y1="54" x2="74" y2="63"/>' +
      '<line x1="60" y1="55" x2="58" y2="63"/></g>' +
      '<path class="ex-arc" d="M26 34 Q44 14 60 44" fill="none"/>' +
      '<path class="ex-arrowhead" d="M54 40 l7 5 1 -8" fill="none"/>' +
      '<text class="ex-cap" x="44" y="70">엎드렸다 → 일어서기</text>' +
      '</svg>';
  }
  function svgBagWalk() {
    return '<svg viewBox="0 0 96 72" class="ex-svg ex-bagwalk" aria-hidden="true">' +
      '<line class="ex-ground" x1="6" y1="64" x2="90" y2="64"/>' +
      /* 뒤로 걸어가는 사람(몸은 오른쪽, 진행은 왼쪽) */
      '<g class="ex-walk"><circle cx="62" cy="18" r="5"/>' +
      '<line x1="62" y1="23" x2="58" y2="44"/><line x1="58" y1="44" x2="50" y2="62"/>' +
      '<line x1="58" y1="44" x2="66" y2="62"/><line x1="62" y1="28" x2="72" y2="36"/>' +
      '<line x1="62" y1="28" x2="52" y2="36"/></g>' +
      /* 무거운 가방 */
      '<g class="ex-bag"><rect x="66" y="24" width="18" height="20" rx="4"/><line x1="70" y1="24" x2="70" y2="19"/>' +
      '<line x1="80" y1="24" x2="80" y2="19"/></g>' +
      '<g class="ex-back"><line x1="46" y1="30" x2="18" y2="30"/><path d="M26 24 l-8 6 8 6" fill="none"/></g>' +
      '<text class="ex-cap" x="30" y="70">뒤로 걷기</text>' +
      '</svg>';
  }
  function svgBottleGrip() {
    return '<svg viewBox="0 0 96 72" class="ex-svg ex-bottle" aria-hidden="true">' +
      '<line class="ex-ground" x1="6" y1="64" x2="90" y2="64"/>' +
      '<g class="ex-hold"><circle cx="24" cy="18" r="5"/><line x1="24" y1="23" x2="24" y2="44"/>' +
      '<line x1="24" y1="44" x2="18" y2="62"/><line x1="24" y1="44" x2="30" y2="62"/></g>' +
      /* 앞으로 뻗은 팔 + 물병 */
      '<g class="ex-armf"><line x1="26" y1="28" x2="58" y2="28"/><rect x="58" y="18" width="11" height="22" rx="3"/>' +
      '<rect x="60" y="13" width="7" height="6" rx="2"/></g>' +
      '<circle class="ex-clock" cx="66" cy="50" r="11"/><line stroke-width="1.6" x1="66" y1="50" x2="66" y2="43"/>' +
      '<line stroke-width="1.6" x1="66" y1="50" x2="71" y2="52"/>' +
      '<text class="ex-cap" x="66" y="70">30초 버티기</text>' +
      '</svg>';
  }
  function svgDoorRow() {
    return '<svg viewBox="0 0 96 72" class="ex-svg ex-door" aria-hidden="true">' +
      '<line class="ex-ground" x1="6" y1="64" x2="90" y2="64"/>' +
      /* 문틀 */
      '<g class="ex-frame"><line x1="72" y1="6" x2="72" y2="64"/><line x1="90" y1="6" x2="90" y2="64"/>' +
      '<line x1="72" y1="6" x2="90" y2="6"/></g>' +
      /* 문틀을 잡고 뒤로 기대는 사람 */
      '<g class="ex-row"><circle cx="44" cy="20" r="5"/><line x1="46" y1="25" x2="40" y2="46"/>' +
      '<line x1="40" y1="46" x2="32" y2="64"/><line x1="40" y1="46" x2="46" y2="64"/>' +
      '<line x1="46" y1="29" x2="70" y2="26"/><line x1="45" y1="34" x2="70" y2="34"/></g>' +
      '<text class="ex-cap" x="26" y="16">등</text>' +
      '<g class="ex-pullarrow"><line x1="34" y1="28" x2="16" y2="28"/><path d="M22 23 l-7 5 7 5" fill="none"/></g>' +
      '<text class="ex-cap" x="83" y="70">문틀</text>' +
      '</svg>';
  }
  var PHYS_COURSES = [
    { n: 1, t: '장애물 달리기', s: '매트(1.5m) → 5단 계단 → 허들(0.6m) · 6바퀴', d: '2바퀴째에 1.5m 장벽 넘기 1회 포함', svg: svgRun },
    { n: 2, t: '장대 허들 넘기', s: '엎드려 넘기 ↔ 누워 넘기', d: '엎드려: 가슴·앞허벅지 닿기 / 누워: 등·엉덩이 닿기', svg: svgHurdle },
    { n: 3, t: '당기기·밀기', s: '32kg 저항 · 반원(180°) 각 3회', d: '당기며 반원 → 밀며 반원, 좌우 3회씩', svg: svgPull },
    { n: 4, t: '구조하기', s: '72kg 모형 인형 · 왕복 10.7m', d: '두 손으로 당겨 끌기', svg: svgRescue },
    { n: 5, t: '방아쇠 당기기', s: '지름 23cm 원 안 · 팔꿈치 편 채', d: '주손 16회 + 반대손 15회 격발', svg: svgTrigger }
  ];
  var PHYS_ROUTINE = [
    { t: '문틀·책상 잡고 등 당기기', part: '등·팔', rep: '10회 × 3세트', svg: svgDoorRow,
      how: '문틀(또는 튼튼한 책상 끝)을 두 손으로 잡고, 팔꿈치를 굽혀 가슴을 잡은 쪽으로 당겨요. 1초 멈췄다가 천천히 놓아요.' },
    { t: '엎드렸다 일어서기(버피)', part: '전신·심폐', rep: '10회 × 3세트', svg: svgBurpee,
      how: '선 자세에서 손을 바닥에 짚고 엎드렸다가(플랭크) 다시 두 발을 모아 일어서요. 뛰지 않아도 돼요.' },
    { t: '무거운 가방 메고 뒤로 걷기 + 앉았다 일어나기', part: '하체·등', rep: '10m × 3회 + 15회', svg: svgBagWalk,
      how: '책·물병 넣은 가방을 앞뒤로 메고 뒤로 10m 걸어요. 이어서 의자에 앉았다 일어나기를 15회 해요.' },
    { t: '물병 앞으로 들고 버티기 + 악력기 쥐기', part: '팔·어깨·악력', rep: '30초 × 3 + 20회', svg: svgBottleGrip,
      how: '물병을 들고 팔을 어깨 높이로 앞에 뻗어 30초 버티요. 악력기는 손이 아플 때까지 20회 쥐었다 펴요.' },
    { t: '계단 2칸씩 오르기', part: '하체·심폐', rep: '3세트', svg: svgStairs,
      how: '계단을 두 칸씩 오르내려요. 무릎이 아프면 한 칸씩, 10층 정도면 충분해요.' }
  ];
  function physHtml() {
    var h = '<div class="ph-top"><b>경찰 순환식 체력검사</b><i>2026년부터 전 채용 적용 · 남녀 동일 기준</i></div>';
    h += '<div class="ph-pass"><span class="pp-k">합격 기준</span>' +
      '<div class="pp-rows"><div><b>4.2kg</b><i>조끼 착용</i></div><div><b>5개 코스</b><i>연속 수행</i></div><div class="hot"><b>4분 40초</b><i>이하 완주</i></div></div></div>';
    h += '<div class="ph-list">';
    PHYS_COURSES.forEach(function (c) {
      h += '<div class="ph-item" data-ph="' + c.n + '">' +
        '<span class="ph-anim">' + c.svg() + '</span>' +
        '<span class="ph-body"><b>' + c.n + '. ' + esc(c.t) + '</b><i>' + esc(c.s) + '</i><em>' + esc(c.d) + '</em></span></div>';
    });
    h += '</div>';
    h += '<div class="ph-sub">🧍 일상에서 그대로 따라 하는 연습 <span>집에서 5분</span></div>' +
      '<p class="lib-sub ph-lead">그림에 나온 자세 그대로 하면 돼요. 한 동작 <b>10~15회 · 3세트</b>, 숨이 차면 30초 쉬어요.</p>';
    h += '<div class="ph-rt">';
    PHYS_ROUTINE.forEach(function (r, i) {
      h += '<div class="ph-rt-item"><span class="rt-anim">' + r.svg() + '</span>' +
        '<span class="rt-txt"><b>' + (i + 1) + '. ' + esc(r.t) + '</b>' +
        '<span class="rt-chips"><i class="rt-part">' + esc(r.part) + '</i><i class="rt-rep">' + esc(r.rep) + '</i></span>' +
        '<em>' + esc(r.how) + '</em></span></div>';
    });
    h += '</div><p class="lib-sub" style="margin-top:10px">· 기준(4분 40초·4.2kg·32kg·72kg·23cm·16/15회)은 경찰청 발표 자료 기준이고, 루틴은 그 코스를 겨냥한 연습 제안이에요.</p>';
    return h;
  }

  /* ============================================================
     🎯 미니 모의고사 — 타이머 · OMR · 제출 후 일괄 채점
     · 푸는 동안 정답·해설을 보여 주지 않는다
     · 제출하면 총점·소요 시간·오답 목록·문항별 해설을 한 번에
     · 틀린 문항은 오답노트(S.wrong)에 그대로 쌓인다
     ============================================================ */
  var MINI = null;
  /* 📝 회차별 기출 세트 (2026-12-03 · 클로드 제안 병합)
     · 문항의 exam 값(예: '2026-2')으로 묶고, 없으면 기출 전용 강좌(exam)의 course.ex 를 쓴다
     · q.ex 는 '쉬운 예' 필드라 시험 태그로 쓰지 않는다 (수진 님 12/03 확인)
     · 시험 순서(형사법 → 경찰학 → 범죄학, 문항 번호 순)로 정렬 */
  var EX_ORDER = { crim: 0, pol: 1, cri: 2 };
  function qExam(q) {
    if (q.exam) return q.exam;
    var c = COURSE[q.c];
    return c && c.exam ? (c.ex || '') : '';
  }
  function qNo(q) { var m = String(q.src || '').match(/(\d+)번/); return m ? Number(m[1]) : 0; }
  function examSets() {
    var seen = {};
    D.questions.forEach(function (q) { var e = qExam(q); if (e) seen[e] = (seen[e] || 0) + 1; });
    return Object.keys(seen).sort().reverse();
  }
  function exLabel(ex) { var m = String(ex).match(/^(\d{4})-(\d)$/); return m ? m[1] + '년 ' + m[2] + '차' : ex; }
  function examBank(sid, ex) {
    ex = ex || examSets()[0];
    return D.questions.filter(function (q) { return qExam(q) === ex && (!sid || q.s === sid); })
      .sort(function (a, b) { return (EX_ORDER[a.s] - EX_ORDER[b.s]) || (qNo(a) - qNo(b)); });
  }
  /* 지텔프 문법은 실제 시험 단원 출제 비율로 뽑는다 — Unit 01~07 = 6/2/6/6/2/2/2 (26문항) */
  var GT_MIX = [6, 2, 6, 6, 2, 2, 2];
  function gtMix(n) {
    var tot = GT_MIX.reduce(function (a, b) { return a + b; }, 0);
    if (n === tot) return GT_MIX.slice();
    /* 다른 개수는 같은 비율을 정수로 맞춰 축소한다(최대 잔여 방식) */
    var raw = GT_MIX.map(function (q) { return q * n / tot; });
    var out = raw.map(function (x) { return Math.floor(x); });
    var left = n - out.reduce(function (a, b) { return a + b; }, 0);
    raw.map(function (x, i) { return { i: i, r: x - out[i] }; })
      .sort(function (a, b) { return b.r - a.r; })
      .forEach(function (o, k) { if (k < left) out[o.i]++; });
    return out;
  }
  /* 미니 모의고사 중복 출제 방지 (수진 님 11/25: "미니모의고사왜자꾸나왔던문제가나와")
     · S.miniSeen[q.i] = { n: 모의고사 출제 횟수, t: 마지막 출제 시각 } → save()에 함께 저장된다
     · 우선순위 : ① 모의고사 미출제 + 아직 안 풀 문제 → ② 모의고사 미출제(일반 풀이에서 이미 푼 문제)
                  → ③ 한 바퀴 다 돌았으면 출제 횟수 적은 순·오래 전에 나온 순 (같은 순위끼리는 랜덤) */
  function miniSeen(q) { return (S.miniSeen || {})[q.i] || null; }
  function miniRank(pool, n) {
    var fresh = [], freshSeen = [], old = [];
    (pool || []).forEach(function (q) {
      if (miniSeen(q)) old.push(q);
      else if (S.qok[q.i] || S.wrong[q.i]) freshSeen.push(q);   /* 일반 풀이에서는 본 문제 */
      else fresh.push(q);
    });
    var out = qs(fresh, n);
    if (out.length < n) out = out.concat(qs(freshSeen, n - out.length));
    if (out.length < n) {
      old = shuffle(old);                                       /* 같은 조건끼리 순서를 먼저 섞고 → 안정 정렬 */
      old.sort(function (x, y) {
        var sx = miniSeen(x) || { n: 0, t: 0 }, sy = miniSeen(y) || { n: 0, t: 0 };
        return (sx.n - sy.n) || ((sx.t || 0) - (sy.t || 0));
      });
      out = out.concat(old.slice(0, n - out.length));
    }
    return out;
  }
  /* 출제 시점에 기록 — 시작만 하고 중간에 나가도 다음 모의고사에서 겹치지 않는다 */
  function miniMarkSeen(list) {
    if (!S.miniSeen) S.miniSeen = {};
    var now = Date.now();
    (list || []).forEach(function (q) {
      if (!q) return;
      var s = S.miniSeen[q.i] || (S.miniSeen[q.i] = { n: 0, t: 0 });
      s.n++; s.t = now;
    });
    save();
  }
  /* ---------- 🧭 범위 모의 (12/20 3순위) ----------
     · 진도 체크(스테이지 '이 강의 들었어요 ✓' → S.checked[cid][n], isChecked)한 강의가 여는 문제(poolForLecture) 안에서만 뽑는다
       (COURSE[cid].lec[i].d 는 업로드 날짜 문자열이라 진도가 아니다 — 실제 진도는 isChecked(cid,n))
     · 체크한 강의가 없는 과목(지금은 경찰학)은 자동으로 빠지고, 나중에 체크하면 자동으로 들어온다
     · 미풀이 50% + 오래된 문항 50%, 단원별 골고루(라운드로빈), 기본 40문항 40분(1문항 1분)
     · 같은 부모 문항 중복 방지 장치(pickOnePerParent)를 그대로 쓴다 */
  function rangePool(sids) {
    var out = [], seen = {};
    D.subjects.forEach(function (s) {
      if (s.id === 'gtelp') return;
      if (sids && sids.length && sids.indexOf(s.id) < 0) return;
      s.courses.forEach(function (c) {
        if (!c.lec || isGP(c)) return;
        checkedNums(c.id).forEach(function (n) {
          if (!isChecked(c.id, n)) return;
          poolForLecture(c.id, n).forEach(function (q) {
            if (q.s !== s.id || q.gp || (q.o || []).length !== 4) return;
            if (seen[q.i]) return;
            seen[q.i] = 1; out.push(q);
          });
        });
      });
    });
    return out;
  }
  function rangeLastSeen(q) { var r = S.qd && S.qd[q.i]; return (r && r[0]) || ''; }
  function rangeIsFresh(q) { return !S.qok[q.i] && !S.wrong[q.i] && !(S.qd && S.qd[q.i]); }
  function rangeBalanced(list, want) {
    if (want <= 0 || !list.length) return [];
    var by = {}, order = [];
    list.forEach(function (q) { var k = qUnitKey(q); if (!by[k]) { by[k] = []; order.push(k); } by[k].push(q); });
    order = shuffle(order);
    var out = [], round = 0;
    while (out.length < want && round < 100) {
      var took = false;
      for (var j = 0; j < order.length && out.length < want; j++) {
        var arr = by[order[j]];
        if (round < arr.length) { out.push(arr[round]); took = true; }
      }
      if (!took) break;
      round++;
    }
    return out;
  }
  function rangePick(pool, n) {
    n = Math.min(n, pool.length);
    var freshList = [], oldList = [];
    pool.forEach(function (q) { if (rangeIsFresh(q)) freshList.push(q); else oldList.push(q); });
    freshList = shuffle(freshList.slice());
    oldList = shuffle(oldList.slice()).sort(function (a, b) {
      var x = rangeLastSeen(a) || '', y = rangeLastSeen(b) || '';
      return x < y ? -1 : (x > y ? 1 : 0);
    });
    var wantNew = Math.round(n / 2), wantOld = n - wantNew;
    if (freshList.length < wantNew) { wantNew = freshList.length; wantOld = n - wantNew; }
    if (oldList.length < wantOld) { wantOld = oldList.length; wantNew = n - wantOld; }
    var pickedNew = rangeBalanced(freshList, wantNew);
    var pickedOld = rangeBalanced(oldList, wantOld);
    var kind = {};
    pickedNew.forEach(function (q) { kind[q.i] = 'new'; });
    pickedOld.forEach(function (q) { kind[q.i] = 'old'; });
    /* 같은 부모 문항 중복 방지 장치 재사용 — 4지선다는 q.i 가 곧 부모라서 겹치지 않게 한 번 더 거른다 */
    var merged = pickOnePerParent(shuffle(pickedNew.concat(pickedOld)), n, function (q) { return q.i; });
    return { picked: merged, kind: kind, nNew: pickedNew.length, nOld: pickedOld.length };
  }
  var RANGE_SID = '';
  function rangeCounts() {
    return [['crim', '형사법'], ['pol', '경찰학'], ['cri', '범죄학']].map(function (x) {
      return { sid: x[0], name: x[1], n: rangePool([x[0]]).length };
    });
  }
  function openRangeSheet() {
    var counts = rangeCounts();
    if (counts.every(function (x) { return !x.n; })) {
      toast('아직 진도 체크한 강의가 없어요 · 스테이지에서 강의를 체크하면 그 범위로 범위 모의가 열려요');
      return;
    }
    if (RANGE_SID && !rangePool([RANGE_SID]).length) RANGE_SID = '';
    var pool = rangePool(RANGE_SID ? [RANGE_SID] : null);
    var n = Math.min(40, pool.length);
    var sec = n;  /* 1문항 1분 → 40문항 40분 */
    var sNm = RANGE_SID ? ((counts.filter(function (x) { return x.sid === RANGE_SID; })[0] || {}).name || '') : '';
    var h = '<button class="sheet-close" data-close="1">✕</button>' +
      '<div class="sheet-num">단원 범위 점검</div><div class="sheet-title">🧭 범위 모의</div>' +
      '<div class="sheet-meta">체크한 강의가 속한 <b>단원 범위</b> 안에서만 뽑아요. 진도를 체크하지 않은 과목은 자동으로 빠지고, 나중에 체크하면 자동으로 들어와요.<br><b>미풀이 50% + 오래된 문항 50%</b> · 단원별 골고루 · 40문항 40분(1문항 1분)</div>' +
      '<div class="chip-row rg-sids">' +
      '<button class="chip' + (!RANGE_SID ? ' on' : '') + '" data-rgsid="">전체 ' + rangePool(null).length + '</button>' +
      counts.map(function (x) {
        return '<button class="chip' + (RANGE_SID === x.sid ? ' on' : '') + '" data-rgsid="' + x.sid + '"' + (x.n ? '' : ' disabled') + '>' + esc(x.name) + ' ' + x.n + '</button>';
      }).join('') + '</div>';
    if (!pool.length) {
      h += '<p class="note-mini">고른 과목에는 체크한 진도 문제가 없어요.</p>';
    } else {
      h += '<div class="mini-pick"><button class="mini-opt" data-rangestart="1">' +
        '<span class="mo-top"><b>' + esc('범위 모의 ' + n + '문항' + (sNm ? ' · ' + sNm : '')) + '</b>' +
        '<i>' + sec + '분 · 미풀이 50% + 오래된 문항 50% · 단원별 골고루</i></span>' +
        '<span class="mo-go">시작 ›</span></button></div>' +
        (pool.length < 40 ? '<p class="note-mini">단원 범위 문제가 ' + pool.length + '문항이라 ' + pool.length + '문항으로 진행해요. 강의를 더 체크하면 40문항으로 늘어나요.</p>' : '');
    }
    h += '<p class="note-mini">체크한 강의가 속한 단원 범위 안에서만 낸 <b>범위 모의</b>예요 — 실제 시험 점수·합격 예측이 아니에요. 결과는 과목·단원별, 미풀이/오래된 문항 정답률로 나눠 보여 주고, 틀린 문항은 오답노트에 담겨 내일 다시 나오며 원인 태그(몰라서·헷갈려서·실수)를 바로 붙일 수 있어요.</p>';
    $('#sheetIn').innerHTML = h;
    $('#sheet').classList.remove('hidden');
    $$('#sheetIn [data-rgsid]').forEach(function (b) {
      b.onclick = function () { sfx('tap'); RANGE_SID = b.getAttribute('data-rgsid') || ''; openRangeSheet(); };
    });
    var st = $('#sheetIn [data-rangestart]');
    if (st) st.onclick = function () {
      var cfg = { id: 'range' + n + (RANGE_SID || 'all'), name: '범위 모의 ' + n + '문항' + (sNm ? ' · ' + sNm : ''), n: n, sec: 60, kind: 'range', sids: RANGE_SID ? [RANGE_SID] : null };
      closeSheet(); sfx('tap'); startMini(cfg);
    };
  }
  function gtPick(n) {
    var pool = D.questions.filter(function (q) { return q.s === 'gtelp' && q.gp; });
    var byU = {};
    pool.forEach(function (q) { (byU[q.u] = byU[q.u] || []).push(q); });
    var picked = [];
    gtMix(n).forEach(function (k, u) { if (k > 0) picked = picked.concat(miniRank(byU[u] || [], k)); });
    /* 단원 보유 문항이 모자라면 다른 단원의 미선택 문항에서 보충해 개수를 정확히 맞춘다 */
    if (picked.length < n) {
      picked = picked.concat(miniRank(pool.filter(function (q) { return picked.indexOf(q) < 0; }), n - picked.length));
    }
    /* 단원 비율은 지키되, 늘 가정법→should 생략→시제 순으로만 나오지 않게 전체를 한 번 더 섞는다 */
    return shuffle(picked.slice(0, n));
  }
  function miniCfgs() {
    return [
      { id: 'pol10', grp: '경찰', name: '경찰 3과목 10문제', sub: '10문제 · 10분 · 형사법·경찰학·범죄학', n: 10, sec: 60, kind: 'pol' },
      { id: 'pol20', grp: '경찰', name: '경찰 3과목 20문제', sub: '20문제 · 20분 · 형사법·경찰학·범죄학', n: 20, sec: 60, kind: 'pol' },
      { id: 'ex100', grp: '경찰', name: exLabel(examSets()[0]) + ' 실전 100문항', sub: '형사법 40 · 경찰학 40 · 범죄학 20 · 100분', n: 100, sec: 60, kind: 'exam' }
    ];
  }
  function openMiniSheet() {
    var h = '<button class="sheet-close" data-close="1">✕</button>' +
      '<div class="sheet-num">실전 감각</div><div class="sheet-title">🎯 미니 모의고사</div>' +
      '<div class="sheet-meta">타이머가 돌아가고, 푸는 동안에는 정답·해설이 뜨지 않아요. 실제 시험처럼 힌트는 없어요. 끝나고 <b>제출 및 일괄 채점</b>을 누르면 총점·소요 시간·오답·문항별 해설을 한 번에 볼 수 있어요.</div>' +
      '<div class="mini-pick">';
    miniCfgs().forEach(function (c) {
      var best = (S.miniBest || {})[c.id];
      h += '<button class="mini-opt" data-mini="' + c.id + '">' +
        '<span class="mo-top"><b>' + esc(c.name) + '</b><i>' + esc(c.sub) + '</i></span>' +
        '<span class="mo-go">' + (best ? '최고 ' + best + '/' + c.n + ' ›' : '시작 ›') + '</span></button>';
    });
    h += '</div><p class="note-mini">경찰 10·20문제는 배운 진도에서 먼저 내고, 모자라면 기출 전체에서 채워요. <b>2026년 2차 100문항</b>은 실제 시험 순서(형사법 → 경찰학 → 범죄학) 그대로 나가요.<br>같은 문제가 또 나오지 않게 <b>모의고사에 아직 안 나온 문제부터</b> 내고, 한 바퀴 다 돌면 오래 전에 나온 것부터 다시 내요.</p>';
    $('#sheetIn').innerHTML = h;
    $('#sheet').classList.remove('hidden');
    $$('#sheetIn [data-mini]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-mini');
        var cfg = miniCfgs().filter(function (x) { return x.id === id; })[0];
        closeSheet();
        startMini(cfg);
      };
    });
  }
  function openExamBankSheet(ex) {
    var sets = examSets();
    ex = ex || S.exSet || sets[0];
    if (sets.indexOf(ex) < 0) ex = sets[0];
    S.exSet = ex;
    var bank = examBank(null, ex);
    var by = {};
    bank.forEach(function (q) { by[q.s] = (by[q.s] || 0) + 1; });
    var lab = exLabel(ex);
    var h = '<button class="sheet-close" data-close="1">✕</button>' +
      '<div class="sheet-num">경찰 순경 공채 · 경행경채</div>' +
      '<div class="sheet-title">📝 ' + lab + ' 기출 ' + bank.length + '문항</div>' +
      '<div class="chip-row ex-sets">' + sets.map(function (e) {
        return '<button class="chip' + (e === ex ? ' on' : '') + '" data-exset="' + e + '">' + exLabel(e) + '</button>';
      }).join('') + '</div>' +
      '<div class="sheet-meta">헌법은 빼고 형사법·경찰학·범죄학만 넣었어요. 문제는 실제 시험 순서(형사법 → 경찰학 → 범죄학)와 문항 번호 그대로 나가요.</div>' +
      '<div class="mini-pick">';
    [['crim', '형사법'], ['pol', '경찰학'], ['cri', '범죄학']].forEach(function (s) {
      if (!by[s[0]]) return;
      h += '<button class="mini-opt" data-exsub="' + s[0] + '">' +
        '<span class="mo-top"><b>' + s[1] + ' ' + by[s[0]] + '문항</b><i>한 문제씩 풀기 · 정답·해설 바로 보기</i></span>' +
        '<span class="mo-go">풀기 ›</span></button>';
    });
    h += '<button class="mini-opt" data-exall="1"><span class="mo-top"><b>전체 ' + bank.length + '문항 모의고사</b>' +
      '<i>형사법 → 경찰학 → 범죄학 · ' + bank.length + '분 · 제출 후 일괄 채점</i></span><span class="mo-go">시작 ›</span></button>';
    h += '</div><p class="note-mini">' + (ex === '2026-2'
      ? '형사법·범죄학 60문항은 공개 해설지가 없어 쟁점별 조문·판례·이론으로 직접 정리한 해설을, 경찰학 40문항은 장정훈 해설지 내용을 붙였어요.'
      : '문제는 경찰청 공개 문제지, 정답은 경찰청 가답안이고, 해설은 조문·판례·이론으로 직접 정리했어요.') +
      ' 해설은 선지별 ①②③④로 끊어 보여 줘요.</p>';
    $('#sheetIn').innerHTML = h;
    $('#sheet').classList.remove('hidden');
    $$('#sheetIn [data-exset]').forEach(function (b) {
      b.onclick = function () { sfx('tap'); openExamBankSheet(b.getAttribute('data-exset')); save(); };
    });
    $$('#sheetIn [data-exsub]').forEach(function (b) {
      b.onclick = function () {
        var sid = b.getAttribute('data-exsub');
        var ids = examBank(sid, ex).map(function (q) { return q.i; });
        closeSheet();
        startSession('ids', {
          ids: ids, n: ids.length, noScope: true, keepOrder: true,
          title: lab + ' 기출 · ' + (SUBJ[sid] ? SUBJ[sid].name : '') + ' ' + ids.length + '문항'
        });
      };
    });
    var all = $('#sheetIn [data-exall]');
    if (all) all.onclick = function () {
      closeSheet();
      var cfg = miniCfgs().filter(function (x) { return x.id === 'ex100'; })[0];
      cfg.ex = ex; cfg.n = bank.length; cfg.name = lab + ' 실전 ' + bank.length + '문항';
      startMini(cfg);
    };
  }
  function startMini(cfg) {
    if (!cfg) return;
    var picked = [], note = '', rkind = null;
    if (cfg.kind === 'gt') {
      picked = gtPick(cfg.n);
      note = '실전 단원 비율 ' + gtMix(cfg.n).join('·') + ' · 순서 랜덤';
    } else if (cfg.kind === 'exam') {
      picked = examBank(null, cfg.ex).slice(0, cfg.n);
      note = exLabel(cfg.ex || examSets()[0]) + ' 기출';
    } else if (cfg.kind === 'range') {
      var rp = rangePick(rangePool(cfg.sids), cfg.n);
      picked = rp.picked; rkind = rp.kind;
      note = '미풀이 ' + rp.nNew + ' + 오래된 ' + rp.nOld;
    } else {
      /* 실전 모의고사이므로 2지선다 OX 문항은 빼고 실제 시험형 4지선다만 낸다 */
      var is4 = function (q) { return (q.o || []).length === 4; };
      var ins = D.questions.filter(function (q) { return q.s !== 'gtelp' && !q.gp && is4(q) && inScope(q); });
      var all = D.questions.filter(function (q) { return q.s !== 'gtelp' && !q.gp && is4(q) && !(COURSE[q.c] && COURSE[q.c].exam); });
      if (ins.length >= cfg.n) { picked = miniRank(ins, cfg.n); note = '배운 진도'; }
      else {
        picked = miniRank(ins, ins.length);
        picked = picked.concat(miniRank(all.filter(function (q) { return picked.indexOf(q) < 0; }), cfg.n - picked.length));
        note = '배운 진도 + 기출';
      }
    }
    picked = picked.filter(Boolean);
    if (picked.length < 2) { toast('출제할 문제가 부족해요'); return; }
    var sec = cfg.sec * picked.length;
    document.body.style.overflow = 'hidden';
    document.body.classList.add('mini');
    document.body.classList.remove('fever', 'boss');
    $('#quiz').classList.remove('hidden');
    $('#qFb').classList.add('hidden');
    $('#qCombo').classList.add('hidden');
    $('#qTitle').innerHTML = (cfg.kind === 'range' ? '🧭 ' : '🎯 미니 모의고사 · ') + esc(cfg.name);
    $('#qBar').style.width = '0%';
    MINI = {
      cfg: cfg, items: picked.map(function (q) { return { q: q, pick: null, rkind: rkind ? (rkind[q.i] || 'new') : '' }; }),
      i: 0, note: note, over: false, confirm: false, sec: sec,
      startedAt: Date.now(), end: Date.now() + sec * 1000, timer: null, result: null
    };
    /* 기출 100문항(ex100)은 실제 시험 순서 고정이라 중복 판정에서 빼고, 미니 모의·범위 모의만 출제 기록 */
    if (cfg.kind !== 'exam' && cfg.kind !== 'range') miniMarkSeen(picked);
    clearInterval(MINI.timer);
    MINI.timer = setInterval(miniTick, 250);
    miniTick();
    renderMini();
    sfx('tap');
  }
  function fmtDur(s) {
    s = Math.max(0, Math.round(s));
    return Math.floor(s / 60) + ':' + pad(s % 60);
  }
  function cutTxt(s, n) {
    s = String(s || '').replace(/\s+/g, ' ').trim();
    return s.length > n ? s.slice(0, n - 1) + '…' : s;
  }
  function miniTick() {
    if (!MINI || MINI.over) return;
    var left = Math.max(0, Math.ceil((MINI.end - Date.now()) / 1000));
    var el = $('#qTimer');
    if (el) {
      el.textContent = '⏳ ' + Math.floor(left / 60) + ':' + pad(left % 60);
      el.classList.toggle('warn', left <= 60);
    }
    if (left <= 0) { toast('시간이 끝났어요 · 자동 제출'); miniSubmit(true); }
  }
  function miniGo(d) {
    if (!MINI || MINI.over) return;
    var n = MINI.i + d;
    if (n < 0 || n >= MINI.items.length) return;
    MINI.i = n; renderMini(); sfx('tap');
  }
  function miniUseHint() {
    if (!MINI || MINI.over) return;
    var it = MINI.items[MINI.i], q = it.q;
    if (it.hintUsed) return;
    return;   /* 🎯 12/07 모의고사는 실제 시험처럼 힌트 없이 (시험과 같은 조건에서 꺼내 봐야 실전에서 나온다) */
  }
  function miniPick(i) {
    if (!MINI || MINI.over) return;
    var cur = MINI.i;
    MINI.items[cur].pick = i;
    MINI.confirm = false;
    sfx('tap');
    renderMini();
    if (cur < MINI.items.length - 1) {
      setTimeout(function () {
        if (MINI && !MINI.over && MINI.i === cur && MINI.items[cur].pick === i) { MINI.i = cur + 1; renderMini(); }
      }, 170);
    }
  }
  function renderMini() {
    if (!MINI || MINI.over) return;
    var it = MINI.items[MINI.i], q = it.q, tot = MINI.items.length;
    $('#qCount').textContent = (MINI.i + 1) + '/' + tot;
    $('#qBar').style.width = (MINI.i / tot * 100) + '%';
    var badge = srcBadge(q), keys = ['A', 'B', 'C', 'D'];
    var done = MINI.items.filter(function (x) { return x.pick != null; }).length;
    var h = '<div class="q-tags"><span class="q-tag">' + esc(SUBJ[q.s] ? SUBJ[q.s].name : '') + '</span>' +
      '<span class="q-src ' + badge.k + '">' + esc(badge.t) + '</span>' +
      '<button class="hint-btn hidden" id="qHint" aria-hidden="true">힌트</button></div>' +
      '<div class="q-stick' + (fixedOptKind(q) === 'count' ? ' count-q' : '') + '" id="qStick"><div class="q-stick-in" id="qStickIn">' + stemHtml(q.q, q) + '</div></div>' +
      '<div id="hintBox"></div><div class="opts mini-opts' + (fixedOptKind(q) === 'count' ? ' count-opts' : '') + '">';
    q.o.forEach(function (o, i) {
      h += '<button class="opt' + (it.pick === i ? ' picked' : '') + '" data-i="' + i + '">' +
        '<span class="k">' + keys[i] + '</span><span>' + esc(o) + '</span></button>';
    });
    h += '</div>';
    h += '<div class="mini-omr"><div class="mo-head"><b>답안 표시</b><span>' + done + ' / ' + tot + ' 표시 · ' + esc(MINI.note) + '</span></div><div class="omr-grid">';
    MINI.items.forEach(function (x, j) {
      h += '<button class="omr-b' + (x.pick != null ? ' done' : '') + (j === MINI.i ? ' on' : '') + '" data-j="' + j + '">' + (j + 1) + '</button>';
    });
    h += '</div></div>';
    h += '<div class="mini-actions"><button class="btn ghost" id="mPrev"' + (MINI.i === 0 ? ' disabled' : '') + '>← 이전</button>' +
      '<button class="btn ghost" id="mNext"' + (MINI.i === tot - 1 ? ' disabled' : '') + '>다음 →</button></div>' +
      '<button class="btn primary wide" id="mSubmit">제출 및 일괄 채점</button>' +
      '<p class="mini-note">정답은 제출할 때 한꺼번에 채점해요. 표시하지 않은 문항은 제출 전에 알려 드려요.</p>' +
      memoBlock(q.i);
    $('#qBody').innerHTML = h;
    $('#qBody').scrollTop = 0;
    qStickFit();
    bindMemo($('#qBody'));
    $$('#qBody .opt').forEach(function (b) {
      b.onclick = function () { miniPick(Number(b.getAttribute('data-i'))); };
    });
    /* 모의고사 중에도 힌트권 사용 가능 — 한 문항당 1회, 돌아와도 카드가 남는다 */
    var mh = $('#qHint');
    if (mh) mh.onclick = miniUseHint;
    if (it.hintUsed && it.hintHtml) {
      var mhbx = $('#hintBox');
      if (mhbx) { mhbx.innerHTML = it.hintHtml; mhbx.classList.add('show'); }
      if (mh) { mh.disabled = true; mh.textContent = '💡 힌트 확인함'; }
    }
    $$('#qBody .omr-b').forEach(function (b) {
      b.onclick = function () { MINI.i = Number(b.getAttribute('data-j')); renderMini(); sfx('tap'); };
    });
    var pv = $('#mPrev'); if (pv) pv.onclick = function () { miniGo(-1); };
    var nx = $('#mNext'); if (nx) nx.onclick = function () { miniGo(1); };
    var sb = $('#mSubmit'); if (sb) sb.onclick = function () { miniSubmit(false); };
    var foot = $('#qFoot'); if (foot) foot.style.display = 'none';   /* 모의고사는 자체 이전/다음·OMR을 쓴다 */
  }
  function miniSubmit(force) {
    if (!MINI || MINI.over) return;
    var un = MINI.items.filter(function (x) { return x.pick == null; }).length;
    if (!force && un && !MINI.confirm) {
      MINI.confirm = true;
      var btn = $('#mSubmit');
      if (btn) btn.textContent = '그래도 제출 (' + un + '문항 비어 있음)';
      toast('아직 ' + un + '문항이 비어 있어요 · 한 번 더 누르면 제출');
      return;
    }
    MINI.over = true;
    clearInterval(MINI.timer); MINI.timer = null;
    var _toast = $('#toast'); if (_toast) _toast.classList.add('hidden');
    var timeUp = Date.now() >= MINI.end;
    var elapsed = Math.min(MINI.sec, Math.round((Date.now() - MINI.startedAt) / 1000));
    var day = dayRec(), ok = 0, wrongIds = [], tot = MINI.items.length, earned = 0;
    MINI.items.forEach(function (it) {
      var q = it.q;
      var uk = qUnitKey(q);
      var u = S.unit[uk] || (S.unit[uk] = { a: 0, ok: 0 });
      var nk = q.gp ? (q.c + ':gp' + q.gp) : (q.c + ':u' + q.u);
      var nd = S.node[nk] || (S.node[nk] = { a: 0, ok: 0 });
      if (it.pick == null) {
        S.ans++; day.ans = (day.ans || 0) + 1;
        u.a++; nd.a++;
        qdMark(q, false);
        addWrong(q);
        wrongIds.push(q.i);
        it.gain = 0;
        return;
      }
      var right = it.pick === q.a;
      S.ans++; day.ans = (day.ans || 0) + 1;
      qdMark(q, right, { hint: !!it.hintUsed });
      u.a++;
      nd.a++;
      if (right) {
        ok++; S.ok++; u.ok++; nd.ok++; day.ok = (day.ok || 0) + 1;
        S.qok[q.i] = (S.qok[q.i] || 0) + 1;
        clearWrongOnRight(q, !!it.hintUsed);
        S.xp += 10; day.xp = (day.xp || 0) + 10;
        earned += 10; it.gain = 10;
      } else {
        addWrong(q);
        wrongIds.push(q.i);
        S.xp += 3; day.xp = (day.xp || 0) + 3;
        earned += 3; it.gain = 3;
      }
    });
    var acc = tot ? Math.round(ok / tot * 100) : 0;
    var bonus = acc === 100 ? 20 : 10;
    S.xp += bonus; day.xp = (day.xp || 0) + bonus;
    if (MINI.cfg.kind !== 'range') S.miniRuns = (S.miniRuns || 0) + 1;   /* 범위 모의는 미니 모의 횟수에 안 섞는다 */
    S.miniBest = S.miniBest || {};
    var mk = MINI.cfg.id;
    var prevBest = S.miniBest[mk] || 0;
    if (ok > prevBest) S.miniBest[mk] = ok;
    /* 최근 결과 10건 — 지텔프 대시보드의 '최근 모의고사'에 연결 */
    if (MINI.cfg.kind === 'gt') {
      if (!Array.isArray(S.miniHistory)) S.miniHistory = [];
      S.miniHistory.push({ id: mk, ok: ok, tot: tot, at: Date.now() });
      if (S.miniHistory.length > 10) S.miniHistory = S.miniHistory.slice(-10);
    }
    touchStreak();
    save();
    MINI.result = { ok: ok, tot: tot, acc: acc, elapsed: elapsed, timeUp: timeUp, bonus: bonus, earned: earned + bonus, prevBest: prevBest, wrongIds: wrongIds };
    renderMiniResult();
    renderHud(); renderReview(); renderStats(); renderQuest(); renderMascot(); renderChallenges(); renderPass(); renderDash();
    renderInsight();
    checkPromotion();
    sfx(acc >= 80 ? 'done' : 'tap');
    if (acc >= 80) confetti(60);
  }
  /* 🧭 범위 모의 결과 — 과목·단원별 정답률 + 미풀이 / 오래된 문항 정답률 분리 (실전 점수·합격권 표현 금지) */
  function rangeResultHtml(r) {
    var items = MINI.items, nTot = 0, nOk = 0, oTot = 0, oOk = 0;
    var bySub = {}, byUnit = {};
    items.forEach(function (x) {
      var q = x.q, ok = x.pick != null && x.pick === q.a;
      if (x.rkind === 'old') { oTot++; if (ok) oOk++; } else { nTot++; if (ok) nOk++; }
      var sn = SUBJ[q.s] ? SUBJ[q.s].name : q.s;
      var sb = bySub[q.s] || (bySub[q.s] = { name: sn, ok: 0, tot: 0 });
      sb.tot++; if (ok) sb.ok++;
      var un = sn + ' · ' + (qUnitName(q) || '단원');
      var ub = byUnit[un] || (byUnit[un] = { name: un, ok: 0, tot: 0 });
      ub.tot++; if (ok) ub.ok++;
    });
    function pct(ok, tot) { return tot ? Math.round(ok / tot * 100) : 0; }
    function row(label, ok, tot) {
      return '<div class="rg-row"><span class="rg-l">' + esc(label) + '</span>' +
        '<span class="rg-bar"><i style="width:' + (tot ? Math.max(4, pct(ok, tot)) : 0) + '%"></i></span>' +
        '<b class="rg-v">' + ok + '/' + tot + ' · ' + pct(ok, tot) + '%</b></div>';
    }
    var h = '<div class="rg-break">';
    h += '<div class="rg-cap">미풀이 / 오래된 문항 정답률</div>';
    h += row('미풀이 (처음 보는 문항)', nOk, nTot);
    h += row('오래된 문항 (다시 보는 문항)', oOk, oTot);
    h += '<div class="rg-cap">과목별 정답률</div>';
    ['crim', 'pol', 'cri'].forEach(function (sid) { var b = bySub[sid]; if (b) h += row(b.name, b.ok, b.tot); });
    var us = Object.keys(byUnit).map(function (k) { return byUnit[k]; })
      .sort(function (a, b) { return (a.ok / a.tot) - (b.ok / b.tot) || b.tot - a.tot; });
    h += '<div class="rg-cap">단원별 정답률 <em>낮은 순</em></div>';
    us.forEach(function (u) { h += row(u.name, u.ok, u.tot); });
    h += '</div>';
    return h;
  }
  function renderMiniResult() {
    if (!MINI || !MINI.result) return;
    var r = MINI.result, tot = r.tot, ok = r.ok;
    var isRange = MINI.cfg.kind === 'range';
    var timer = $('#qTimer');
    if (timer) { timer.textContent = '⏱ ' + fmtDur(r.elapsed); timer.classList.remove('warn'); }
    $('#qCount').textContent = '채점 완료';
    $('#qBar').style.width = '100%';
    var msg = isRange
      ? (r.acc === 100 ? '단원 범위를 전부 맞혔어요!' : r.acc >= 80 ? '단원 범위는 잘 잡혔어요. 틀린 것만 확인해요' : r.acc >= 50 ? '조금만 더. 틀린 것부터 다시' : '괜찮아요 — 틀린 문항 해설부터 차근차근 봐요')
      : (r.acc === 100 ? '전부 맞혔어요! 실전 감각 최고예요' : r.acc >= 80 ? '이 범위는 잘 잡혔어요. 틀린 것만 확인해요' : r.acc >= 50 ? '조금만 더. 오답부터 다시' : '틀린 문제는 오답노트에 담아뒀어요');
    var avg = tot ? Math.round(r.elapsed / tot) : 0;
    var list = '';
    MINI.items.forEach(function (x, idx) {
      var q = x.q, right = x.pick === q.a;
      var pickTxt = x.pick == null ? '표시 없음' : String(q.o[x.pick]);
      list += '<details class="mi-item ' + (right ? 'ok' : 'no') + '"' + (right ? '' : ' open') + '>' +
        '<summary><span class="mi-no">' + (idx + 1) + '</span>' +
        '<span class="mi-st">' + esc(q.q) + '</span>' +
        '<span class="mi-res">' + (x.pick == null ? '–' : right ? 'O' : 'X') + '</span></summary>' +
        '<div class="mi-body" data-um="' + esc(pnKeyQ(q)) + '">' +
        '<div class="mi-row"><span>내 답</span><b class="' + (right ? 'ok' : 'no') + '">' + esc(pickTxt) + '</b></div>' +
        (right ? '' : '<div class="mi-stem">' + stemHtml(q.q, q, true) + '</div>') +
        (isRange && !right ? '<div class="mi-why">' + whyBoxHtml(q) + '</div>' : '') +
        expHtml(q, x, !right) +
        '<div class="mi-src">📌 ' + esc(q.src || qLabel(q)) + '</div>' +
        '</div></details>';
    });
    var h = '<div class="summary mini-sum">' +
      '<div class="sum-emoji">' + (r.acc >= 80 ? '🎉' : r.acc >= 50 ? '💪' : '🌱') + '</div>' +
      '<h2>' + ok + ' / ' + tot + ' 정답</h2>' +
      '<p>' + esc(MINI.cfg.name) + ' · ' + fmtDur(r.elapsed) + ' 사용' + (r.timeUp ? ' (시간 종료)' : '') + '</p>' +
      (isRange ? '<p class="rg-note">체크한 강의가 속한 단원 범위 안에서만 낸 <b>범위 모의</b>예요 — 실제 시험 점수나 합격 예측이 아니에요. 틀린 문항은 오답노트에 담겨 내일 다시 나와요.</p>' : '') +
      '<p class="mini-msg">' + esc(msg) + '</p>' +
      '<div class="mini-score"><b>' + r.acc + '%</b><span>정답률 · 1문항 평균 ' + avg + '초</span></div>' +
      (isRange ? rangeResultHtml(r) : '') +
      (MINI.cfg.kind === 'gt' ? gtPassHtml(ok, tot) : '') +
      '<div class="rows">' +
      '<div class="row"><span>소요 시간</span><i>' + fmtDur(r.elapsed) + ' / ' + fmtDur(MINI.sec) + '</i></div>' +
      '<div class="row"><span>틀린 문항</span><i>' + r.wrongIds.length + '개 (오답노트 저장)</i></div>' +
      '<div class="row"><span>이 조건 최고</span><i>' + Math.max(r.prevBest, ok) + ' / ' + tot + '</i></div>' +
      '</div>' +
      (r.wrongIds.length ? '<button class="btn ghost wide" id="mRetryWrong">🩹 틀린 ' + r.wrongIds.length + '문항 다시 풀기</button>' : '') +
      '<button class="btn primary wide" id="mAgain">같은 조건으로 한 번 더</button>' +
      '<button class="btn ghost wide" id="mHome">닫기</button>' +
      '</div>' +
      '<h3 class="mini-h">문항별 채점 · 해설 <span>틀린 문항은 펼쳐져 있어요</span></h3>' +
      '<div class="mini-breakdown">' + list + '</div>';
    $('#qBody').innerHTML = h;
    umPaintAll($('#qBody'));   /* v7.3.89 🖍 */
    if (isRange) {
      var qById = {};
      MINI.items.forEach(function (x) { qById[x.q.i] = x.q; });
      bindWhyBoxes($('#qBody'), function (id) { return qById[id]; });
    }
    $('#qBody').scrollTop = 0;
    $('#qFb').classList.add('hidden');
    var wrongNow = r.wrongIds.slice(), cfgNow = MINI.cfg;    var rw = $('#mRetryWrong');
    if (rw) rw.onclick = function () { closeMini(); startSession('ids', { ids: wrongNow, n: wrongNow.length, noScope: true, title: (cfgNow.kind === 'range' ? '범위 모의 오답 ' : '미니 모의고사 오답 ') + wrongNow.length + '문항' }); };
    var ag = $('#mAgain');
    if (ag) ag.onclick = function () { closeMini(); startMini(cfgNow); };
    var hm = $('#mHome');
    if (hm) hm.onclick = function () { closeMini(); renderAll(); };
  }
  function closeMini() {
    closeAiSheet();   /* 12/19: 미니 모의고사가 끝날 때도 AI 질문 시트를 닫는다 */
    if (MINI) { clearInterval(MINI.timer); MINI = null; }
    document.body.classList.remove('mini', 'fever', 'boss');
    document.body.style.overflow = '';
    $('#quiz').classList.add('hidden');
    $('#qBody').innerHTML = '';
    var qc = $('#qCombo'); if (qc) qc.classList.remove('hidden');
    var qt = $('#qTimer'); if (qt) { qt.textContent = '⏱ 60'; qt.classList.remove('warn'); }
    var qb = $('#qBar'); if (qb) qb.style.width = '0%';
  }

  /* ============================================================
     🔎 통합 키워드 검색 — 문제 · 암기표 · 자료실
     ============================================================ */
  var SEARCH = { f: 'all', t: null };
  function searchTokens(kw) {
    return String(kw || '').toLowerCase().replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  }
  function hlEsc(s, toks) {
    var e = esc(s);
    toks.forEach(function (t) {
      if (!t) return;
      var re = new RegExp('(' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi');
      e = e.replace(re, '<mark>$1</mark>');
    });
    return e;
  }
  /* 검색 결과 카드의 메타 줄: 과목 · 단원 · 출처 — 같은 말을 두 번 쓰지 않게 */
  function searchMeta(q) {
    var out = [SUBJ[q.s] ? SUBJ[q.s].name : ''];
    if (q.gp) out.push('G-POINT ' + q.gp);
    else {
      var u = qUnitName(q) || '', sn = SUBJ[q.s] ? SUBJ[q.s].name : '';
      if (sn && u.indexOf(sn + ' ') === 0) u = u.slice(sn.length + 1);   /* '형사법 형사법 40문항' 같은 겹침 제거 */
      if (u) out.push(u);
    }
    var src = String(q.src || '');
    var head = out.join(' · ');
    if (src && head.indexOf(src) < 0) out.push(src);
    return out.filter(Boolean).join(' · ');
  }
  function searchProblems(toks) {
    var out = [];
    D.questions.forEach(function (q) {
      var stem = String(q.q || '').toLowerCase();
      var optsRaw = (q.o || []).join(' ');
      var explRaw = String(q.e || '');
      var opts = optsRaw.toLowerCase();
      var expl = explRaw.toLowerCase();
      var meta = ((q.src || '') + ' ' + qLabel(q)).toLowerCase();
      var all = stem + ' ' + opts + ' ' + expl + ' ' + meta;
      if (!toks.every(function (t) { return all.indexOf(t) >= 0; })) return;
      var score = 0, why = '';
      toks.forEach(function (t) {
        if (stem.indexOf(t) >= 0) score += 3;
        else if (opts.indexOf(t) >= 0) score += 2;
        else if (expl.indexOf(t) >= 0) score += 1;
      });
      /* 본문에 없고 해설·보기에서만 걸린 경우, 왜 나왔는지 한 줄 보여준다 */
      if (!toks.every(function (t) { return stem.indexOf(t) >= 0; })) {
        var miss = toks.filter(function (t) { return stem.indexOf(t) < 0; })[0];
        var inExpl = expl.indexOf(miss) >= 0;
        var srcRaw = inExpl ? explRaw : optsRaw;
        var at = (inExpl ? expl : opts).indexOf(miss);
        if (at >= 0) why = (inExpl ? '해설: ' : '보기: ') + '…' + srcRaw.slice(Math.max(0, at - 24), at + 56).replace(/\s+/g, ' ').trim() + '…';
      }
      out.push({ q: q, score: score, why: why });
    });
    out.sort(function (a, b) { return b.score - a.score; });
    return out.slice(0, 40);
  }
  function searchMemos(toks) {
    var out = [];
    Object.keys(LAW_TABLE).forEach(function (sid) {
      LAW_TABLE[sid].forEach(function (grp, gi) {
        grp.rows.forEach(function (r) {
          var all = ((SUBJ[sid] ? SUBJ[sid].name : '') + ' ' + (grp.u || '') + ' ' + grp.g + ' ' + lawRowText(r)).toLowerCase();
          if (!toks.every(function (t) { return all.indexOf(t) >= 0; })) return;
          out.push({ kind: 'law', sub: sid, gi: gi, g: grp.u || grp.g, cond: lawRowCond(r), ans: lawRowAns(r), src: r.w || '' });
        });
      });
    });
    return out.slice(0, 30);
  }
  function searchLibs(toks) {
    var out = [];
    LIB.forEach(function (g) {
      g.rows.forEach(function (r) {
        var all = (g.sub + ' ' + r.t + ' ' + r.s + ' ' + r.k).toLowerCase();
        if (!toks.every(function (t) { return all.indexOf(t) >= 0; })) return;
        out.push({ g: g.sub, r: r });
      });
    });
    return out.slice(0, 30);
  }
  function openSearch() {
    var el = $('#search');
    if (!el) return;
    el.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    renderSearch($('#sInput') ? $('#sInput').value : '');
    var inp = $('#sInput');
    if (inp) setTimeout(function () { try { inp.focus(); } catch (e) {} }, 80);
  }
  function closeSearch() {
    var el = $('#search');
    if (el) el.classList.add('hidden');
    document.body.style.overflow = '';
  }
  function renderSearch(kw) {
    var inp = $('#sInput');
    if (kw != null && inp && inp.value !== kw) inp.value = kw;
    kw = inp ? inp.value : (kw || '');
    var toks = searchTokens(kw);
    var body = $('#sBody');
    if (!body) return;
    if (!toks.length) {
      body.innerHTML = '<div class="s-empty"><b>무엇을 찾을까요?</b>' +
        '<p>문제 본문·보기·해설, 조문·숫자·두문자 암기표, 자료실 PDF를 한 번에 뒤져요.</p>' +
        '<div class="s-chips">' + ['불심검문', '공소시효', '장정훈', '2026년 2차', '공무집행방해', '두문자'].map(function (k) {
          return '<button class="s-chip" data-kw="' + esc(k) + '">' + esc(k) + '</button>';
        }).join('') + '</div></div>';
      $$('#sBody [data-kw]').forEach(function (b) {
        b.onclick = function () { if (inp) { inp.value = b.getAttribute('data-kw'); } renderSearch(); sfx('tap'); };
      });
      return;
    }
    var qs_ = searchProblems(toks), ms = searchMemos(toks), ls = searchLibs(toks);
    var f = SEARCH.f;
    var h = '<div class="s-count">‘<b>' + esc(kw) + '</b>’ 결과 · 문제 ' + qs_.length + ' · 암기표 ' + ms.length + ' · 자료실 ' + ls.length + '</div>';
    if (!qs_.length && !ms.length && !ls.length) {
      body.innerHTML = h + '<div class="s-empty"><b>결과가 없어요</b><p>다른 낱말로 찾아보세요. 띄어쓰기로 여러 낱말을 함께 넣으면 그 말이 모두 든 것만 보여줘요.</p></div>';
      return;
    }
    if ((f === 'all' || f === 'q') && qs_.length) {
      h += '<div class="s-sec"><div class="s-head">① 문제 <b>' + qs_.length + '</b><i>누르면 바로 풀어요</i></div>';
      qs_.forEach(function (r) {
        var q = r.q;
        h += '<button class="s-item" data-qid="' + esc(q.i) + '"><span class="s-k">' + esc(SUBJ[q.s].name) + '</span>' +
          '<span class="s-b"><b>' + hlEsc(cutTxt(q.q, 90), toks) + '</b>' +
          '<i>' + esc(searchMeta(q)) + '</i>' +
          (r.why ? '<em class="s-why">' + hlEsc(r.why, toks) + '</em>' : '') + '</span><span class="s-go">›</span></button>';
      });
      h += '</div>';
    }
    if ((f === 'all' || f === 'memo') && ms.length) {
      h += '<div class="s-sec"><div class="s-head">② 암기표 <b>' + ms.length + '</b><i>누르면 문제·표로 이동</i></div>';
      ms.forEach(function (m) {
        h += '<button class="s-item" data-lawsub="' + m.sub + '" data-lawgi="' + m.gi + '"><span class="s-k law">' + esc(SUBJ[m.sub] ? SUBJ[m.sub].name : '') + '</span>' +
          '<span class="s-b"><b>' + hlEsc(m.cond, toks) + '</b><i>' + esc(m.g) + ' · ' + hlEsc(m.ans, toks) + (m.src ? ' · ' + esc(m.src) : '') + '</i></span><span class="s-go">›</span></button>';
      });
      h += '</div>';
    }
    if ((f === 'all' || f === 'lib') && ls.length) {
      h += '<div class="s-sec"><div class="s-head">③ 자료실 PDF <b>' + ls.length + '</b><i>누르면 드라이브로 열려요</i></div>';
      ls.forEach(function (x) {
        h += '<a class="s-item" href="' + esc(x.r.u) + '" target="_blank" rel="noopener"><span class="s-k lib">' + esc(x.r.k) + '</span>' +
          '<span class="s-b"><b>' + hlEsc(x.r.t, toks) + '</b><i>' + esc(x.g) + ' · ' + hlEsc(x.r.s, toks) + '</i></span><span class="s-go">↗</span></a>';
      });
      h += '</div>';
    }
    body.innerHTML = h;
    lrStmtKwPaintAll(body);   /* v7.3.11 답했거나 해설을 편 OX 카드의 지문에 조건 낱말 ⭕/△ */
    umPaintAll(body);   /* v7.3.89 🖍 내가 칠한 표시 */
    $$('#sBody [data-qid]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-qid');
        var q = D.questions.filter(function (x) { return x.i === id; })[0];
        if (!q) return;
        closeSearch();
        startSession('ids', { ids: [id], n: 1, noScope: true, title: '검색 · ' + qTag(q) });
      };
    });
    $$('#sBody [data-lawsub]').forEach(function (b) {
      b.onclick = function () {
        var sid = b.getAttribute('data-lawsub'), gi = b.getAttribute('data-lawgi');
        closeSearch();
        S.subj = sid; save();
        LAWPICK[sid] = '';
        openMemo('law');
        renderAll();
        setTimeout(function () {
          var t = $('#law-g' + gi);
          if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 120);
      };
    });
  }

  /* ---------- boot ---------- */
  /* 🛰 오프라인 대비 서비스워커 (police/sw.js)
     · 예전에는 sw.js를 등록하지 않아 /police/sw.js 요청이 404로 남았다
     · 앱 셸(index·app·data·style)·아이콘을 캐시하고, ?v= 버전 쿼리가 바뀌면 새 URL로 받아 자동 갱신된다 */
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js', { scope: './' }).catch(function () { /* 사파리 사설모드 등에서는 조용히 넘어간다 */ });
    });
  }
  /* 📝 메모를 쓰는 동안(키보드가 올라온 상태)에는 해설 시트를 접는다 (2026-12-10 · IMG_4632)
     · 시트가 메모칸 위로 올라와 글자를 덮고, 반투명 배경으로 뒤 글자가 비쳐 보이던 문제
     · 메모칸 포커스가 빠지거나 키보드가 내려가면 시트를 다시 보여 준다 */
  function initMemoKb() {
    var isMemo = function (t) {
      return !!(t && t.classList && (t.classList.contains('qmemo-in') || t.id === 'lrMemoSheetIn'));
    };
    /* 2026-12-25 (화면 녹화 frame_04): 메모 입력칸에 포커스가 가 키보드가 올라오면
       하단 고정 바(.q-foot·.ox-foot·.lr-foot)가 메모 입력칸 위를 덮었다
       → 키보드가 올라와 있는 동안(body.kbmemo) 그 바를 CSS로 숨기고,
         메모 칸이 '저장됨 ✓·지우기' 줄까지 온전히 보이도록 화면 가운데쯤으로 올린다
       · 자료실 메모 시트(#lrMemoSheetIn)는 시트가 스스로 키보드 높이를 맞추므로(lrSheetFit) 건드리지 않는다 */
    var revealMemo = function (t) {
      if (!t || t.id === 'lrMemoSheetIn' || !t.closest) return;
      var box = t.closest('.qmemo');
      if (!box) return;
      try { box.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
      catch (e) { try { box.scrollIntoView(); } catch (x) {} }
    };
    document.addEventListener('focusin', function (e) {
      if (!isMemo(e.target)) return;
      document.body.classList.add('kbmemo');
      var ta = e.target;
      setTimeout(function () { if (document.activeElement === ta) revealMemo(ta); }, 280);
    });
    document.addEventListener('focusout', function (e) {
      if (!isMemo(e.target)) return;
      setTimeout(function () {
        if (isMemo(document.activeElement)) return;
        document.body.classList.remove('kbmemo');
      }, 60);
    });
    /* iOS는 키보드 높이를 조금씩 알려 준다 — 키보드가 다 올라온 뒤 한 번 더 자리를 잡는다 */
    if (window.visualViewport) {
      var _mvT = null;
      window.visualViewport.addEventListener('resize', function () {
        if (!document.body.classList.contains('kbmemo')) return;
        var ae = document.activeElement;
        if (!isMemo(ae)) return;
        clearTimeout(_mvT);
        _mvT = setTimeout(function () { revealMemo(document.activeElement); }, 140);
      });
    }
  }

  /* 오답 공식 암기장 정리 — G-POINT 표가 준비된 뒤에 한 번(같은 공식 카드 병합) */
  try { if (gbMigrate()) save(); } catch (e) { try { console.error('[boot] gbMigrate', e); window.__policeErrors.push('boot:gbMigrate:' + (e && e.message)); } catch (x) {} }
  try { initMemoKb(); } catch (e) { try { console.error('[boot] initMemoKb', e); window.__policeErrors.push('boot:initMemoKb:' + (e && e.message)); } catch (x) {} }
  $('#path')._scrolled = true;   // 첫 화면에서 D-Day·히어로가 가려지지 않게 자동 스크롤 생략
  /* 🛟 부팅 완료 표시 (2026-12-23)
     · renderAll() 까지 끝나면 <html data-app-ready="1"> — index.html의 부팅 감시가 이 값을 본다
     · renderAll()이 예외로 중단되면 appReady를 남기지 않아 index.html이 정지 화면 대신 복구 배너를 띄운다 */
  try {
    renderAll();
    document.documentElement.dataset.appReady = '1';
  } catch (e) {
    try { console.error('[boot] renderAll', e); window.__policeErrors.push('boot:renderAll:' + (e && e.message)); } catch (x) {}
  }
  /* 🧪 화면 검수용(개발): 주소에 ?q=문항ID를 붙이면 그 문항 하나만 바로 연다
     — 수진 님 화면에는 영향이 없고, 해설·버튼 크기를 실제와 같이 확인할 때만 쓴다 */
  (function () {
    var mm = /[?&]q=([A-Za-z0-9\-_%]+)/.exec(location.search);
    if (!mm) return;
    var id = decodeURIComponent(mm[1]);
    if (!D.questions.some(function (q) { return q.i === id; })) return;
    startSession('ids', { ids: [id], n: 1, keepOrder: true, noScope: true, title: '검수 미리보기' });
  })();
  if (D.questions.length === 0) toast('문제 데이터를 불러오지 못했어요');
})();
