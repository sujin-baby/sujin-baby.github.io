// 취소된 응답은 인원·명단 진행건수에서 뺌 (11/30 사용자: 로이시 눈썹제모기 15건 — 취소 1 + 재구매 1로 16 '초과진행' 아님)  node respexcl_test.js <Main.js>
const H = require('./harness'); const vm = require('vm');
const env = H.makeEnv({ main: process.argv[2] }); const G = k => vm.runInContext(k, env);
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
// 명단 시트 가짜 (A1 표기·메모·수식)
const mkList = (times) => {
  const cells = {}, notes = {}, formulas = {};
  const rows = [['총건수', 15, '진행건수', 16, '잔여건수', -1], ['타임스탬프', '계정명']].concat(times.map((t, i) => [t, '사람' + i]));
  const rg = (r, c, nr, nc) => ({
    getValues: () => Array.from({ length: nr || 1 }, (_, i) => Array.from({ length: nc || 1 }, (_, j) => (rows[r - 1 + i] || [])[c - 1 + j] ?? '')),
    getValue: () => (rows[r - 1] || [])[c - 1] ?? '',
    setValue: (v) => { rows[r - 1][c - 1] = v; },
    setNote: (n) => { notes[r + ',' + c] = n; },
    getFormula: () => formulas[r + ',' + c] || '', setFormula: (f) => { formulas[r + ',' + c] = f; }
  });
  const sh = { getLastRow: () => rows.length, getRange: (a, b, c, d) => { if (typeof a === 'string') { const m = a.match(/^([A-Z])(\d+)$/); return rg(+m[2], m[1].charCodeAt(0) - 64, 1, 1); } return rg(a, b, c, d); } };
  return { ss: { getId: () => 'SID1', getName: () => '#택 로이시 눈썹제모기외', getSheetByName: n => (n === '명단' ? sh : null), getSheets: () => [] }, notes, formulas, rows };
};
const T = (d, h, m, s) => new Date(2026, 10, d, h, m, s);
const times = [T(23, 0, 57, 40), T(23, 3, 3, 50), new Date(T(23, 4, 42, 10).getTime() - 400), T(23, 7, 26, 1), T(27, 4, 46, 17)];   // 4:42:09.600 → 칸에는 4:42:10
const L = mkList(times); env.__L = L.ss;
G("SpreadsheetApp.openById = function () { return __L; }; allRespTimes_ = function () { return __TIMES; };");
env.__TIMES = times.map(t => t.getTime() + 123);   // 폼 응답 시각에는 밀리초가 붙음
const LH = G('LIST_HEADER'), mk = o => LH.map(h => o[h] !== undefined ? o[h] : '');
env.__ss.sheets['진행목록'] = new H.Sheet('진행목록', [LH.slice(),
  mk({ '진행일': T(23, 0, 0, 0), '명단 제목': '#택11.23 로이시 눈썹제모기외15 (뽀짝오리)', '시트ID': 'SID1', '인원': 5, '목표인원': 4, '총건수': 4 })]);
// 1) 빼기 전에는 5
ok(G("runCount_(readRuns_(), readRuns_()[0])") === 5, '빼기 전 5');
// 2) 한 번 고치기: 04:42:10 줄만 뺌 → 인원 4, 메모, 진행건수 수식 -1
G('roisiCx1_()');
const st = env.__props.get('ROISICX2') || '';
ok(/^✓ .*5행 뺌 · .*5→4/.test(st), '한 번 고치기 ' + st);
ok(String(env.__props.get('RESPX_SID1')) === String(T(23, 4, 42, 10).getTime() - 400), '뺄 응답 시각(그 줄 값 그대로) ' + env.__props.get('RESPX_SID1'));
ok(/취소된 주문/.test(L.notes['5,1'] || ''), '그 줄 메모 ' + JSON.stringify(L.notes));
ok(L.formulas['1,4'] === '=SUMPRODUCT(--(LEN(A3:A)>0))-1', '진행건수 수식 ' + L.formulas['1,4']);
ok(G("readRuns_()[0]['인원']") === 4, '진행목록 인원 4');
// 3) 다시 돌려도 그대로 (한 번만)
G('roisiCx1_()'); ok(String(env.__props.get('RESPX_SID1')).split(',').length === 1, '한 번만');
// 4) 뺄 게 없는 다른 시트는 그대로
ok(G("runCount_(readRuns_(), Object.assign({}, readRuns_()[0], { '시트ID': 'OTHER' }))") === 5, '다른 시트는 그대로');
// 5) 그 시각 줄이 없거나 둘이면 안 바꿈
const env2 = H.makeEnv({ main: process.argv[2] }); const G2 = k => vm.runInContext(k, env2);
const L2 = mkList([T(23, 0, 57, 40), T(23, 4, 42, 10), T(23, 4, 42, 10)]); env2.__L = L2.ss;
G2("SpreadsheetApp.openById = function () { return __L; };");
env2.__ss.sheets['진행목록'] = new H.Sheet('진행목록', [LH.slice(), mk({ '진행일': T(23, 0, 0, 0), '명단 제목': '#택11.23 로이시 눈썹제모기외15 (뽀짝오리)', '시트ID': 'SID1', '인원': 3 })]);
G2('roisiCx1_()');
ok(/실패\(그 시각 줄 2개/.test(env2.__props.get('ROISICX2') || '') && !env2.__props.get('RESPX_SID1'), '두 줄이면 안 바꿈 ' + env2.__props.get('ROISICX2'));
console.log(fails.length ? 'XX 취소된 응답 빼기 시험 실패:\n- ' + fails.join('\n- ') : '✓ 취소된 응답을 인원·진행건수에서 빼기 시험 통과');
process.exit(fails.length ? 1 : 0);
