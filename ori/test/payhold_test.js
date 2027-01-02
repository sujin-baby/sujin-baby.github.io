// (1/2) 품절로 남은 진행을 종료해 둔 아텍스: 1월 탭 이월 줄(남은 37)이 지워지지 않고 남음  node payhold_test.js <Main.js>
const H = require('./harness'); const vm = require('vm');
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
function run(camp) {
  Date.now = () => new Date(2027, 0, 2, 23, 0).getTime();
  const env = H.makeEnv({ main: process.argv[2] }); const G = k => vm.runInContext(k, env);
  const rows = [[], [], [], ['', '', '스토어', '', '캠페인명', '특이사항', '계약 수량', '', '총액', '', '', '', '', '전월', '남은']];
  rows.push(['', '', '아텍스', '', camp, '이월 (12/24까지 43건)', '', '', 80, '', '', '', '', 43, '']);
  rows.push(['', '', '', '', '', '', '', '', '', '', '', '', '', '', '']);
  env.__sh = new H.Sheet('1월', rows);
  env.__props.set('PAYCARRY_1', '1');
  const mk = (row, d, k, n, st, id) => ({ row, '진행일': new Date(2026, 11, d), '명단 제목': '#12.' + d + ' ' + camp + ' ' + n + ' (뽀짝오리)', '캠페인': camp, '일차': k, '요청ID': id, '시트ID': 'S1', '총건수': 80, '인원': st === '종료' && n === 0 ? 0 : n, '목표인원': n, '진행 상태': st, '업체': '아텍스' });
  env.__all = [mk(10, 10, 1, 23, '종료', 'q-1'), mk(11, 11, 2, 20, '종료', 'q-2'), Object.assign(mk(26, 23, 3, 0, '종료', 'q-3'), { '인원': 0, '목표인원': 20 }), Object.assign(mk(20, 24, 4, 0, '종료', 'q-4'), { '인원': 0, '목표인원': 17 })];
  G("payTab_ = function (m) { return m === 1 ? __sh : null; }; putFileChip_ = function () { return true; };");
  let e = ''; try { G('payCarry_(__all, 1)'); } catch (x) { e = String(x.stack || x); }
  return { e, names: env.__sh.rows.slice(4).map(r => r[4]).filter(Boolean), row: env.__sh.rows[4] };
}
{
  const r = run('실 아텍스 핫팩외');
  ok(!r.e, '오류 ' + r.e);
  ok(r.names.length === 1 && r.names[0] === '실 아텍스 핫팩외', '아텍스 이월 줄 남음 ' + JSON.stringify(r.names));
  ok(r.row[13] === 43 && r.row[8] === 80, '전월 43·총액 80 (남은 37) ' + r.row[13] + '/' + r.row[8]);
}
{
  const r = run('실 가짜 상품외');
  ok(!r.e && r.names.length === 0, '기다림 목록에 없는 캠페인은 예전처럼 마지막 종료면 이월 줄 지움 ' + JSON.stringify(r.names));
}
console.log(fails.length ? 'XX 이월 기다림 시험 실패:\n- ' + fails.join('\n- ') : '✓ 품절 기다림 캠페인 이월 줄 유지 시험 통과');
process.exit(fails.length ? 1 : 0);
