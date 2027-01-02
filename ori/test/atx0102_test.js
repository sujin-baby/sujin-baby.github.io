// (1/2 한 번) 아텍스 12.23(20)·12.24(17) 종료 + 월급시트 12월 두 줄 지움  node atx0102_test.js <Main.js>
const H = require('./harness'); const vm = require('vm');
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
function run(o) {
  o = o || {};
  const env = H.makeEnv({ main: process.argv[2] }); const G = k => vm.runInContext(k, env);
  const rows = [[], [], [], ['', '', '', '', '캠페인명', '', '계약 수량', '', '총액', '', '', '', '', '', '', '', '', '수량']];
  const add = (nm, q) => rows.push(['', '', '', '', nm, '', '', '', 80, '', '', '', '', '', '', '', '', q]);
  add('#12.10 실 아텍스 핫팩외 23', 23); add('#12.23 실 아텍스 핫팩외 20', o.q23 != null ? o.q23 : 0); add('#택12.31 가짜 5', 5); add('#12.24 실 아텍스 핫팩외 17', 0);
  if (o.dup) add('#12.24 실 아텍스 핫팩외 17', 0);
  env.__sh = new H.Sheet('12월', rows); env.__set = [];
  env.__runs = [
    { row: 26, '요청ID': 'q8l9qcq6-3', '명단 제목': '#12.23 실 아텍스 핫팩외 20 (뽀짝오리)', '인원': o.p23 || '', '진행 상태': '진행중' },
    { row: 20, '요청ID': 'q8l9qcq6-4', '명단 제목': '#12.24 실 아텍스 핫팩외 17 (뽀짝오리)', '인원': '', '진행 상태': '진행중' }];
  env.__cnt = o.cnt || 0;
  G("readRuns_ = function () { return __runs; }; runCount_ = function () { return __cnt; }; payTab_ = function (m) { return m === 12 ? __sh : null; }; setRun_ = function (r, k, v) { __set.push([r, k, v]); };");
  G('atx0102_()');
  return { env, G, names: env.__sh.rows.slice(4).map(r => r[4]), st: String(env.__props.get('ATX0102') || '') };
}
{
  const r = run();
  ok(/^✓/.test(r.st) && /6·8행 지움/.test(r.st), '성공 ' + r.st);
  ok(JSON.stringify(r.names) === JSON.stringify(['#12.10 실 아텍스 핫팩외 23', '#택12.31 가짜 5']), '두 줄만 지움 ' + JSON.stringify(r.names));
  ok(JSON.stringify(r.env.__set) === JSON.stringify([[26, '진행 상태', '종료'], [20, '진행 상태', '종료']]), '둘 다 종료 ' + JSON.stringify(r.env.__set));
  r.G('atx0102_()'); ok(r.env.__set.length === 2, '두 번째는 안 함');
}
for (const [o, m] of [[{ cnt: 1 }, '응답 있음'], [{ p23: 3 }, '인원 있음'], [{ q23: 2 }, '월급 수량 있음'], [{ dup: 1 }, '같은 이름 두 줄']]) {
  const r = run(o);
  ok(/실패/.test(r.st) && r.env.__set.length === 0 && r.names.length === (o.dup ? 5 : 4), m + ' → 아무것도 안 함 ' + r.st + ' ' + r.names.length);
}
console.log(fails.length ? 'XX 아텍스 1/2 종료 시험 실패:\n- ' + fails.join('\n- ') : '✓ 아텍스 12.23·12.24 종료·월급 줄 지움 시험 통과');
process.exit(fails.length ? 1 : 0);
