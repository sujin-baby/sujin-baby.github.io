// (12/22) 응답 탭에 손으로 옮겨 적은 응답도 인원에 셈 — 폼 응답(formTimes)과 응답 탭 줄을 시각(1.5초 안)으로 합쳐 중복 없이  node respmerge_test.js <Main.js>
const H = require('./harness'); const vm = require('vm');
const env = H.makeEnv({ main: process.argv[2] }); const G = k => vm.runInContext(k, env);
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
const FORM = '1tSDd6nJvPZNqaF-_fjO1ugMQ_I4lAaOQi7qd6U0bqFk';   // 새 전기면도기 폼 (응답 저장소 0건)
const OTHER = '100y90rEh6-eAAAAAAAAAAAAAAAAAAAAAA';            // 다른 날 폼
const url = f => 'https://docs.google.com/forms/d/' + f + '/edit';
const T = (h, m, s, ms) => new Date(2026, 11, 22, h, m, s, ms || 0).getTime();
const t1 = T(0, 30, 33, 656), t2 = T(0, 32, 8, 895), t3 = T(1, 2, 3, 400);
const tab = (name, formId, rows) => {
  const sh = new H.Sheet(name, [['타임스탬프', '계정명(수령인)', '전화번호']].concat(rows));
  sh.getFormUrl = () => formId ? url(formId) : null;
  return sh;
};
let sheets = [];
const setSheets = list => { sheets = list; };
env.__SS = { getSheets: () => sheets };
G("SpreadsheetApp.openById = function () { return globalThis.__SS; };");
const call = (sid, fid, ft) => G('allRespTimes_(' + JSON.stringify(sid) + ',' + JSON.stringify(fid) + ',' + (ft === undefined ? 'undefined' : JSON.stringify(ft)) + ')');
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

// 1) 폼 저장소는 0건인데 응답 탭에 손으로 옮겨 적은 2줄 → 2명 (예전엔 같은 폼 탭이라 통째로 건너뛰어 0명)
setSheets([tab('설문지 응답 시트1', FORM, [[new Date(t1), '이혜린', '010-7388-2085'], [new Date(t2), '이민규', '010-7641-8890']]),
  tab('명단', null, [])]);
let r = call('S1', FORM, []);
ok(same(r, [t1, t2]), '1) 수동 2줄만: ' + JSON.stringify(r));

// 2) 정상 진행: 폼 응답 2건과 같은 탭 2줄(시트 시각은 밀리초 반올림, 1ms 차이) → 2명 (이중 집계 없음)
r = call('S1', FORM, [t1 + 1, t2 + 1]);
ok(same(r, [t1 + 1, t2 + 1]), '2) 폼 2 + 탭 2 → 2명이어야 함: ' + JSON.stringify(r));

// 3) 폼 응답 1건 + 손으로 옮긴 줄 1줄 → 2명
r = call('S1', FORM, [t1 - 1]);
ok(same(r, [t1 - 1, t2]), '3) 폼 1 + 수동 1 → 2명: ' + JSON.stringify(r));

// 4) 같은 시트에 다른 폼의 응답 탭이 하나 더 → 그 탭 줄도 그대로 더함 (한 의뢰를 여러 폼으로 받던 예전 규칙)
setSheets([tab('설문지 응답 시트1', FORM, [[new Date(t1), '이혜린', '010'], [new Date(t2), '이민규', '010']]),
  tab('설문지 응답 시트2', OTHER, [[new Date(t3), '다른날', '010']])]);
r = call('S1', FORM, [t1 + 1, t2 + 1]);
ok(same(r, [t1 + 1, t2 + 1, t3]), '4) 다른 폼 탭도 그대로: ' + JSON.stringify(r));

// 5) formTimes 없이 부르면 예전처럼 모든 응답 탭 줄 (스킵·중복 제거 없음)
r = call('S1');
ok(same(r, [t1, t2, t3]), '5) formTimes 없음: ' + JSON.stringify(r));

// 6) 시각만 있고 답이 없는 줄은 안 셈 (10/21 규칙 유지)
setSheets([tab('설문지 응답 시트1', FORM, [[new Date(t1), '이혜린', '010'], [new Date(t2), '', ''], [new Date(t3), '', '']])]);
r = call('S1', FORM, []);
ok(same(r, [t1]), '6) 답 없는 줄 제외: ' + JSON.stringify(r));

// 7) runCount_ 날짜 창: 12.22 진행은 2명, 같은 시트의 다음 날(12.23) 진행은 0명
setSheets([tab('설문지 응답 시트1', FORM, [[new Date(t1), '이혜린', '010'], [new Date(t2), '이민규', '010']])]);
const runs = [
  { row: 9, '명단 제목': '#12.22 실 실버반석 전기면도기2', '시트ID': 'S1', '진행일': new Date(2026, 11, 22, 0, 0, 0) },
  { row: 3, '명단 제목': '#12.23 실 실버반석 전기면도기2', '시트ID': 'S1', '진행일': new Date(2026, 11, 23, 0, 0, 0) }
];
env.__runs = runs;
const times = call('S1', FORM, []);
const c22 = G('runCount_(globalThis.__runs, globalThis.__runs[0], ' + JSON.stringify(times) + ')');
const c23 = G('runCount_(globalThis.__runs, globalThis.__runs[1], ' + JSON.stringify(times) + ')');
ok(c22 === 2 && c23 === 0, '7) 날짜 창 인원 12.22=' + c22 + ' 12.23=' + c23);

// 8) 취소 응답(RESPX_) 빼기는 합쳐진 시각에도 그대로
env.__props.set('RESPX_S1', String(t1));
const c22x = G('runCount_(globalThis.__runs, globalThis.__runs[0], ' + JSON.stringify(times) + ')');
ok(c22x === 1, '8) 취소 응답 빼면 1명: ' + c22x);
env.__props.delete('RESPX_S1');

// 9) 다른 폼(응답 2건, 탭 없음)을 폼 응답으로 주면 폼 응답 그대로 (회귀)
setSheets([tab('명단', null, [])]);
r = call('S1', OTHER, [t3]);
ok(same(r, [t3]), '9) 응답 탭 없으면 formTimes 그대로: ' + JSON.stringify(r));

// 10) 같은 응답이 폼 응답과 탭 양쪽에 있는데 시각이 1.5초 안 → 한 번만, 1.5초 밖이면 다른 응답으로 셈
setSheets([tab('설문지 응답 시트1', FORM, [[new Date(t1), '이혜린', '010'], [new Date(t2), '이민규', '010']])]);
r = call('S1', FORM, [t1 + 1499, t2 - 1499]);
ok(same(r, [t1 + 1499, t2 - 1499]), '10) 1.5초 안은 같은 응답으로 한 번만: ' + JSON.stringify(r));
r = call('S1', FORM, [t1 + 1500, t2]);
ok(r.length === 3, '10b) 1.5초 밖은 다른 응답으로 셈: ' + r.length);

console.log(fails.length ? 'XX 응답 합치기 시험 실패:\n- ' + fails.join('\n- ') : '✓ 응답 합치기(수동 이관·중복 제거·날짜 창) 시험 통과');
process.exit(fails.length ? 1 : 0);
