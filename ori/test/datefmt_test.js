// (12/2) 방제·글 날짜 표기: 11/5 사용자 확정 규칙 '1·2·3일만 01·02·03, 4일부터 0 없이' (생성기 shortDate와 같게)  node datefmt_test.js <Main.js>
//  사용자: "왜 12.01, 12.1 이런식으로 다 왔다갔다해?" — 서버가 만드는 2일차·추가 모집·날짜 옮긴 방제는 12.1, 명단 전달 끝 날짜는 12.04로 나왔음
const H = require('./harness'); const vm = require('vm'); const fs = require('fs');
const env = H.makeEnv({ main: process.argv[2] }); const G = k => vm.runInContext(k, env);
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
const eq = (a, b, m) => ok(a === b, m + ': ' + JSON.stringify(a) + ' (기대 ' + JSON.stringify(b) + ')');
const tm = G('titleMd_');
eq(tm(12, 1), '12.01', '1일'); eq(tm(12, 2), '12.02', '2일'); eq(tm(12, 3), '12.03', '3일');
eq(tm(12, 4), '12.4', '4일'); eq(tm(12, 9), '12.9', '9일'); eq(tm(12, 10), '12.10', '10일'); eq(tm(12, 31), '12.31', '31일');
eq(tm('01', '02'), '1.02', '1월 2일(문자 입력)'); eq(tm(1, '04'), '1.4', '1월 4일(앞 0 붙은 입력)');
eq(G('titleMdTok_')('12.1'), '12.01', '비교용 12.1 → 글에는 12.01'); eq(G('titleMdTok_')('12.15'), '12.15', '12.15 그대로'); eq(G('titleMdTok_')(''), '', '빈 값');
// 날짜 옮기기·주말 미루기·일정 날짜 바꾸기
const rt = (t, y, m, d) => G('retitleDate_')(t, new Date(y, m - 1, d));
eq(rt('#택11.28 과일쏙 사과 5 (뽀짝오리)', 2026, 12, 1), '#택12.01 과일쏙 사과 5 (뽀짝오리)', '11.28 → 12.01');
eq(rt('#12.03 실 로이시마켓 손톱깎이2', 2026, 12, 4), '#12.4 실 로이시마켓 손톱깎이2', '12.03 → 12.4');
eq(rt('#택12.1 김상사 케이블타이 5', 2026, 12, 2), '#택12.02 김상사 케이블타이 5', '예전 0 뺀 12.1 → 12.02');
eq(rt('#택12.9 과일 5', 2026, 12, 10), '#택12.10 과일 5', '12.9 → 12.10');
// 생성기가 보낸 다음 일차 계획 저장(1일차 방제 따라)
const pd = G('planDayTitle_');
eq(pd('#택12.01 김상사 케이블타이 5', '2026-12-02', '#택12.02 김상사 케이블타이 5'), '#택12.02 김상사 케이블타이 5', '2일차 12.02');
eq(pd('#12.01 실 로이시마켓 손톱깎이 1', '2026-12-03', '#12.03 실 로이시마켓 손톱깎이 2'), '#12.03 실 로이시마켓 손톱깎이 2', '3일차 12.03 + 끝 숫자 그날 것');
eq(pd('#택11.30 프라임스토어 콜라비 3', '2026-12-04', '#택12.4 프라임스토어 콜라비 2'), '#택12.4 프라임스토어 콜라비 2', '4일 이후 0 없이');
// 같은 날인지 비교는 표기와 상관없이
eq(G('dateTok_')('#택12.01 과일 5'), G('dateTok_')('#택12.1 과일 5'), '12.01과 12.1은 같은 날');
ok(G("sameRunTitle_('#택12.01 김상사 케이블타이 5', '#택12.1 김상사 케이블타이 5')") === true, '같은 진행으로 봄 (이미 12.1로 만든 진행도 그대로 찾음)');
// 사장님 리뷰 보고 날짜 범위
{
  const r = (d, t) => ({ '진행일': d, '명단 제목': t, '인원': 2, '총건수': 6 });
  const mine = [r(new Date(2026, 11, 1), '#택12.1 김상사 케이블타이 2 (뽀짝오리)'), r(new Date(2026, 11, 2), '#택12.02 김상사 케이블타이 2 (뽀짝오리)'), r(new Date(2026, 11, 4), '#택12.4 김상사 케이블타이 2 (뽀짝오리)')];
  env.__mine = mine;
  const msg = G("rvReportMsg_('https://drive/x', __mine, '김상사', null)");
  ok(/12\.01~12\.4 /.test(msg), '보고 글 날짜 범위 12.01~12.4 ' + JSON.stringify(msg.split('\n').slice(0, 3)));
}
// 12/2 전에 넣은 글(날짜에 0 없음)도 날짜 글로 찾을 때 같은 글로 봄: '[업체 전달 못 함]' 할 일 닫기, 리뷰 보고 글 겹침 막기
eq(G('mdNorm_')('(11.28~12.01) 12.02 12.03 12.4 12.10 12.31'), '(11.28~12.1) 12.2 12.3 12.4 12.10 12.31', '앞 0만 뗌');
{
  const marked = [];
  G("outboxSheet_ = function () { return { getLastRow: function () { return __OB.length + 1; }, getRange: function () { return { getValues: function () { return __OB; } }; } }; }");
  G("markMsgSide_ = function (id, st) { __marked.push(id + ' ' + st); }"); env.__marked = marked;
  env.__OB = [
    ['t1', '2026-12-01', '할 일', '내 할 일', '[업체 전달 못 함] 김상사 케이블타이 (11.28~12.1) — 리뷰 확인 안 된 2명: 가 나', '대기'],
    ['t2', '2026-12-02', '할 일', '내 할 일', '[업체 전달 못 함] 김상사 케이블타이 (11.28~12.10) — 리뷰 확인 안 된 1명: 가', '대기'],
    ['t3', '2026-12-02', '할 일', '내 할 일', '[업체 전달 못 함] 김상사 케이블타이 (11.28~12.01) — 리뷰 확인 안 된 1명: 가', '대기']];
  env.__mine2 = [{ '명단 제목': '#택11.28 김상사 케이블타이 5', '인원': 5, '진행일': new Date(2026, 10, 28) }, { '명단 제목': '#택12.1 김상사 케이블타이 5', '인원': 5, '진행일': new Date(2026, 11, 1) }];
  const n = G('rvStuckTodoDone_(__mine2)');
  ok(n === 2 && JSON.stringify(marked) === '["t1 보냄","t3 보냄"]', '예전(12.1)·새(12.01) 할 일 둘 다 닫고 12.10은 안 건드림 ' + JSON.stringify(marked));
}
// 만드는 곳이 다 이 규칙을 씀 (앞 0을 늘 빼거나 늘 붙이던 곳이 다시 생기지 않게)
{
  const src = fs.readFileSync(process.argv[2], 'utf8');
  const body = name => { const i = src.indexOf('function ' + name + '('); return i < 0 ? '' : src.slice(i, src.indexOf('\nfunction ', i + 10)); };
  ok(/titleMdOf_\(d\)/.test(body('retitleDate_')), 'retitleDate_가 규칙 사용');
  ok(/titleMd_\(m\[1\], m\[2\]\)/.test(body('planDayTitle_')), 'planDayTitle_가 규칙 사용');
  ok(/const md = titleMdOf_\(base\)/.test(body('addMoreRun_')) && /const room = fitRoom20_\(/.test(body('addMoreRun_')), '추가 모집·다음 날 진행 방제가 규칙 사용 + 20자 맞춤');
  ok(/mdNorm_\(v\[4\]\)\.indexOf\(mdNorm_\(tl\)\)/.test(body('rvZip_')), '리뷰 보고 글 찾기가 앞 0을 떼고 비교 (예전 보고 글이 있는데 또 넣지 않게)');
  ok(/titleMdOf_\(x\['진행일'\]\)/.test(body('listMsgText_')) && /titleMdOf_\(d\)/.test(body('priceChangeLines_')), '명단 전달 끝 날짜·가격변동 줄이 규칙 사용');
  ['retitleDate_', 'planDayTitle_', 'addMoreRun_', 'listMsgText_', 'priceChangeLines_', 'rvStuckText_', 'rvStuckShort_', 'expTitle_'].forEach(n => {
    const b = body(n);
    ok(b && !/padStart\(2, '0'\)/.test(b) && !/getMonth\(\) \+ 1\) \+ '\.' \+ [\w\[\]'.]*getDate\(\)/.test(b), n + '에 규칙 안 쓴 날짜 만들기 남음');
  });
}
console.log(fails.length ? 'XX 날짜 표기 시험 실패:\n- ' + fails.join('\n- ') : '✓ 날짜 표기 시험 통과 (1·2·3일만 01·02·03, 4일부터 0 없이)');
process.exit(fails.length ? 1 : 0);
