// 방제·글 날짜 표기: 앞 0 없이 (12/3 사용자 "그냥 01 02 03 말고 1 2 3으로 다 바꿔줘") — 서버 titleMd_와 생성기 shortDate가 같게  node datefmt_test.js <Main.js>
//  12/2 사용자: "왜 12.01, 12.1 이런식으로 다 왔다갔다해?" — 그때는 11/5 규칙(1·2·3일만 01·02·03)으로 맞췄다가 12/3에 0 없이로 바뀜
const H = require('./harness'); const vm = require('vm'); const fs = require('fs'); const path = require('path');
const env = H.makeEnv({ main: process.argv[2] }); const G = k => vm.runInContext(k, env);
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
const eq = (a, b, m) => ok(a === b, m + ': ' + JSON.stringify(a) + ' (기대 ' + JSON.stringify(b) + ')');
const tm = G('titleMd_');
eq(tm(12, 1), '12.1', '1일'); eq(tm(12, 2), '12.2', '2일'); eq(tm(12, 3), '12.3', '3일');
eq(tm(12, 4), '12.4', '4일'); eq(tm(12, 9), '12.9', '9일'); eq(tm(12, 10), '12.10', '10일'); eq(tm(12, 31), '12.31', '31일');
eq(tm('01', '02'), '1.2', '1월 2일(문자 입력)'); eq(tm(1, '04'), '1.4', '1월 4일(앞 0 붙은 입력)');
eq(G('titleMdTok_')('12.01'), '12.1', '예전 12.01 → 12.1'); eq(G('titleMdTok_')('12.15'), '12.15', '12.15 그대로'); eq(G('titleMdTok_')(''), '', '빈 값');
// 날짜 옮기기·주말 미루기·일정 날짜 바꾸기
const rt = (t, y, m, d) => G('retitleDate_')(t, new Date(y, m - 1, d));
eq(rt('#택11.28 과일쏙 사과 5 (뽀짝오리)', 2026, 12, 1), '#택12.1 과일쏙 사과 5 (뽀짝오리)', '11.28 → 12.1');
eq(rt('#12.03 실 로이시마켓 손톱깎이2', 2026, 12, 4), '#12.4 실 로이시마켓 손톱깎이2', '12.03 → 12.4');
eq(rt('#택12.01 김상사 케이블타이 5', 2026, 12, 2), '#택12.2 김상사 케이블타이 5', '예전 0 붙은 12.01 → 12.2');
eq(rt('#택12.9 과일 5', 2026, 12, 10), '#택12.10 과일 5', '12.9 → 12.10');
// 생성기가 보낸 다음 일차 계획 저장(1일차 방제 따라)
const pd = G('planDayTitle_');
eq(pd('#택12.01 김상사 케이블타이 5', '2026-12-02', '#택12.02 김상사 케이블타이 5'), '#택12.2 김상사 케이블타이 5', '2일차 12.2 (1일차가 예전 12.01이어도)');
eq(pd('#12.1 실 로이시마켓 손톱깎이 1', '2026-12-03', '#12.3 실 로이시마켓 손톱깎이 2'), '#12.3 실 로이시마켓 손톱깎이 2', '3일차 12.3 + 끝 숫자 그날 것');
eq(pd('#택11.30 프라임스토어 콜라비 3', '2026-12-04', '#택12.4 프라임스토어 콜라비 2'), '#택12.4 프라임스토어 콜라비 2', '4일 이후도 0 없이');
// 같은 날인지 비교는 표기와 상관없이
eq(G('dateTok_')('#택12.01 과일 5'), G('dateTok_')('#택12.1 과일 5'), '12.01과 12.1은 같은 날');
ok(G("sameRunTitle_('#택12.01 김상사 케이블타이 5', '#택12.1 김상사 케이블타이 5')") === true, '같은 진행으로 봄 (예전 12.01로 만든 진행도 그대로 찾음)');
// 사장님 리뷰 보고 날짜 범위
{
  const r = (d, t) => ({ '진행일': d, '명단 제목': t, '인원': 2, '총건수': 6 });
  const mine = [r(new Date(2026, 11, 1), '#택12.01 김상사 케이블타이 2 (뽀짝오리)'), r(new Date(2026, 11, 2), '#택12.2 김상사 케이블타이 2 (뽀짝오리)'), r(new Date(2026, 11, 4), '#택12.4 김상사 케이블타이 2 (뽀짝오리)')];
  env.__mine = mine;
  const msg = G("rvReportMsg_('https://drive/x', __mine, '김상사', null)");
  ok(/12\.1~12\.4 /.test(msg), '보고 글 날짜 범위 12.1~12.4 ' + JSON.stringify(msg.split('\n').slice(0, 3)));
}
// 예전 글(날짜에 0 붙음: 생성기 1일차·12/2~12/3 서버 글)도 날짜 글로 찾을 때 같은 글로 봄: '[업체 전달 못 함]' 할 일 닫기, 리뷰 보고 글 겹침 막기
eq(G('mdNorm_')('(11.28~12.01) 12.02 12.03 12.4 12.10 12.31'), '(11.28~12.1) 12.2 12.3 12.4 12.10 12.31', '앞 0만 뗌');
{
  const marked = [];
  G("outboxSheet_ = function () { return { getLastRow: function () { return __OB.length + 1; }, getRange: function () { return { getValues: function () { return __OB; } }; } }; }");
  G("markMsgSide_ = function (id, st) { __marked.push(id + ' ' + st); }"); env.__marked = marked;
  env.__OB = [
    ['t1', '2026-12-01', '할 일', '내 할 일', '[업체 전달 못 함] 김상사 케이블타이 (11.28~12.1) — 리뷰 확인 안 된 2명: 가 나', '대기'],
    ['t2', '2026-12-02', '할 일', '내 할 일', '[업체 전달 못 함] 김상사 케이블타이 (11.28~12.10) — 리뷰 확인 안 된 1명: 가', '대기'],
    ['t3', '2026-12-02', '할 일', '내 할 일', '[업체 전달 못 함] 김상사 케이블타이 (11.28~12.01) — 리뷰 확인 안 된 1명: 가', '대기']];
  env.__mine2 = [{ '명단 제목': '#택11.28 김상사 케이블타이 5', '인원': 5, '진행일': new Date(2026, 10, 28) }, { '명단 제목': '#택12.01 김상사 케이블타이 5', '인원': 5, '진행일': new Date(2026, 11, 1) }];
  const n = G('rvStuckTodoDone_(__mine2)');
  ok(n === 2 && JSON.stringify(marked) === '["t1 보냄","t3 보냄"]', '새(12.1)·예전(12.01) 할 일 둘 다 닫고 12.10은 안 건드림 ' + JSON.stringify(marked));
}
// 만드는 곳이 다 이 규칙을 씀 (앞 0을 붙이던 곳이 다시 생기지 않게)
{
  const src = fs.readFileSync(process.argv[2], 'utf8');
  const body = name => { const i = src.indexOf('function ' + name + '('); return i < 0 ? '' : src.slice(i, src.indexOf('\nfunction ', i + 10)); };
  ok(/titleMdOf_\(d\)/.test(body('retitleDate_')), 'retitleDate_가 규칙 사용');
  ok(/titleMd_\(m\[1\], m\[2\]\)/.test(body('planDayTitle_')), 'planDayTitle_가 규칙 사용');
  ok(/const md = titleMdOf_\(base\)/.test(body('addMoreRun_')) && /const room = fitRoom20_\(/.test(body('addMoreRun_')), '추가 모집·다음 날 진행 방제가 규칙 사용 + 20자 맞춤');
  ok(/mdNorm_\(v\[4\]\)\.indexOf\(mdNorm_\(tl\)\)/.test(body('rvZip_')), '리뷰 보고 글 찾기가 앞 0을 떼고 비교 (예전 보고 글이 있는데 또 넣지 않게)');
  ok(/titleMdOf_\(x\['진행일'\]\)/.test(body('listMsgText_')) && /titleMdOf_\(d\)/.test(body('priceChangeLines_')), '명단 전달 끝 날짜·가격변동 줄이 규칙 사용');
  ['retitleDate_', 'planDayTitle_', 'addMoreRun_', 'listMsgText_', 'priceChangeLines_', 'rvStuckText_', 'rvStuckShort_', 'expTitle_', 'titleMd_'].forEach(n => {
    const b = body(n);
    ok(b && !/padStart\(2, '0'\)/.test(b) && !/'0' \+/.test(b) && !/getMonth\(\) \+ 1\) \+ '\.' \+ [\w\[\]'.]*getDate\(\)/.test(b), n + '에 규칙 안 쓴 날짜 만들기 남음');
  });
}
// 생성기(guide/index.html) shortDate도 같은 규칙 (서버와 생성기가 다르면 1일차만 다른 표기가 됨)
{
  const gsrc = fs.readFileSync(path.join(path.dirname(path.resolve(process.argv[2])), '..', 'guide', 'index.html'), 'utf8');
  const i = gsrc.indexOf('function shortDate('), j = gsrc.indexOf('\n  }\n', i);
  ok(i > 0 && j > i, '생성기 shortDate 찾음');
  if (i > 0 && j > i) {
    const sd = new Function(gsrc.slice(i, j + 4) + '\nreturn shortDate;')();
    [['2026-12-01', '12.1'], ['2026-12-02', '12.2'], ['2026-12-03', '12.3'], ['2026-12-04', '12.4'], ['2026-12-10', '12.10'], ['2027-01-02', '1.2'], ['', '']].forEach(x => eq(sd(x[0]), x[1], '생성기 ' + x[0]));
    [[2026, 12, 1], [2026, 12, 3], [2026, 12, 9], [2026, 12, 31], [2027, 1, 5]].forEach(x => {
      const iso = x[0] + '-' + String(x[1]).padStart(2, '0') + '-' + String(x[2]).padStart(2, '0');
      eq(sd(iso), tm(x[1], x[2]), '생성기 = 서버 ' + iso);
    });
  }
}
console.log(fails.length ? 'XX 날짜 표기 시험 실패:\n- ' + fails.join('\n- ') : '✓ 날짜 표기 시험 통과 (앞 0 없이 12.1 … 12.31, 생성기와 서버 같음)');
process.exit(fails.length ? 1 : 0);
