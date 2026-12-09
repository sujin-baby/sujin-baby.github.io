// 생성기: 진행 날짜 고르기 (12/9 사용자 "생성기에 날짜도 정할수있게만들어줘 대부분 자정이나 긴급건이긴함")
//  · 의뢰서 '14~18일까지 5일간 2건씩'(달 없음) → 12.14~12.18
//  · 날짜 칸을 직접 고르면 자정건·긴급건 버튼·같은 의뢰서 다시 분석에도 그대로, 다른 의뢰서를 넣으면 다시 저절로
// 실행: node ori/test/guide_datepick_test.js ori/Main.js
const src = require('fs').readFileSync(__dirname + '/guide_parser_test.js', 'utf8');
const pre = src.slice(0, src.indexOf('// Test 1'));
eval(pre + '\nglobalThis.__P = P; globalThis.__S = sandbox;');
const P = globalThis.__P;
const el = id => getElem(id);
const fire = (id, ev) => (el(id).listeners[ev] || []).forEach(fn => fn({ target: el(id), preventDefault: () => {} }));

const fails = [];
const ok = (c, m) => { if (!c) fails.push(m); };
const RN = Date.now;
const at = (y, m, d, h) => { Date.now = () => Date.UTC(y, m - 1, d, h - 9, 0); };   // 한국 시각

// 12/9 받은 의뢰서 (입금자명·링크는 가짜)
const NEW = `#입금대행 실배 35280 원고제공

https://www.coupang.com/vp/products/9800000001?itemId=1&vendorItemId=2

1. 검색 키워드(미노출시 저희가 키워드땁니다): 전기면도기
2. 키워드 검색 시 현재 순위 :모르시면 비워두세요
3. 총 결제하신 건수 : 10
4. 하루 구매하는건수 (어뷰징 피하기위해 조금씩 변동될수 있습니다 : 2
5. 구매옵션 : x
6. 포토제공 (몇명)  /포토없음  선택: 포토없음, 포토 2장
7. 리뷰 가이드 : 참고용 /원고제공 / 자율 택 : 원고제공
8. 입금하실 입금자명 : 테스트상회
10.택배대행 Y/N: N (로켓그로스)

14~18일까지 5일간 2건씩`;
const NODATE = NEW.replace('\n\n14~18일까지 5일간 2건씩', '');
const OTHER = NODATE.replace('전기면도기', '손톱깎이');
const load = text => { el('req').value = text; P.fill(P.parseAll(text)); };

try {
  at(2026, 12, 9, 17);
  // ① 달 없는 기간 읽기
  {
    const cases = [
      ['14~18일까지 5일간 2건씩', '2026-12-14', '2026-12-18', 5],
      ['14일부터 18일까지 하루 2개', '2026-12-14', '2026-12-18', 5],
      ['14일~18일 진행', '2026-12-14', '2026-12-18', 5],
      ['7~9일까지 진행', '2026-12-07', '2026-12-09', 3],          // 이틀 전 시작은 이번 달
      ['2~5일까지 진행', '2027-01-02', '2027-01-05', 4],          // 한참 지난 날이면 다음 달
      ['28~3일까지 진행', '2026-12-28', '2027-01-03', 7],         // 달을 넘김
      ['12.1~7일까지 진행', '2026-12-01', '2026-12-07', 7],       // 달 있는 건 예전 그대로
      ['12월 14일~18일 진행', '2026-12-14', '2026-12-18', 5]
    ];
    cases.forEach(([t, s, e, n]) => { const p = P.reqPeriodOf(t); ok(p && p.start === s && p.end === e && p.days === n, t + ' → ' + JSON.stringify(p)); });
    ['하루 2~3건씩 진행', '배송 1~2일 소요, 리뷰는 진행 후', '1~2일 이내 진행 부탁', '가격 9~12일 차이', '포토 2~3장 진행'].forEach(t => ok(!P.reqPeriodOf(t), '기간 아님: ' + t + ' → ' + JSON.stringify(P.reqPeriodOf(t))));
    at(2026, 12, 30, 10);
    const p = P.reqPeriodOf('2~6일까지 진행');
    ok(p && p.start === '2027-01-02' && p.end === '2027-01-06', '12/30에 2~6일 → 1월: ' + JSON.stringify(p));
    at(2026, 12, 9, 17);
  }
  // ② 의뢰서 날짜로 1일차 12.14, 일정 12.15~18 평일, 버튼을 눌러도 그대로
  {
    el('slot').value = 'midnight'; el('day').value = '1';
    load(NEW);
    ok(el('date').value === '2026-12-14', '1일차 12.14: ' + el('date').value);
    ok(P.dateState().dateFromReq === true, '의뢰서 날짜');
    el('o-room').value = '#12.14 실 실버반석 전기면도기 2';
    const info = P.planDaysInfo();
    ok(info.wk === false && info.dates.join(',') === '2026-12-14,2026-12-15,2026-12-16,2026-12-17,2026-12-18', '5일 평일: ' + JSON.stringify(info.dates));
    const plan = P.buildPlan();
    ok(plan.length === 4 && plan.every(x => x.n === 2) && plan.map(x => x.date).join(',') === '2026-12-15,2026-12-16,2026-12-17,2026-12-18', '일정 4개 2건씩: ' + JSON.stringify(plan.map(x => [x.date, x.n])));
    el('slot').value = 'urgent'; fire('slot', 'change');
    ok(el('date').value === '2026-12-14', '긴급건을 눌러도 의뢰서 날짜 그대로: ' + el('date').value);
    ok(/12\.14 \(월\)/.test(el('date-dow').textContent) && /의뢰서 날짜/.test(el('date-dow').textContent), '요일 안내: ' + el('date-dow').textContent);
  }
  // ③ 날짜 없는 의뢰서: 버튼대로 저절로 → 직접 고르면 버튼·다시 분석에도 그대로 → 다른 의뢰서면 다시 저절로
  {
    el('slot').value = 'midnight';
    load(NODATE);
    ok(el('date').value === '2026-12-10' && !P.dateState().dateFromReq, '자정건 = 다음 진행일 12.10: ' + el('date').value);
    el('slot').value = 'urgent'; fire('slot', 'change');
    ok(el('date').value === '2026-12-09', '긴급건 = 오늘 12.9: ' + el('date').value);
    el('date').value = '2026-12-15'; fire('date', 'change');
    ok(P.dateState().dateManual === true, '직접 고름');
    ok(/12\.15 \(화\).*직접 고름/.test(el('date-dow').textContent), '요일 안내: ' + el('date-dow').textContent);
    el('slot').value = 'midnight'; fire('slot', 'change');
    ok(el('date').value === '2026-12-15', '자정건을 눌러도 고른 날 그대로: ' + el('date').value);
    el('slot').value = 'urgent'; fire('slot', 'change');
    ok(el('date').value === '2026-12-15', '긴급건을 눌러도 고른 날 그대로: ' + el('date').value);
    load(NODATE);
    ok(el('date').value === '2026-12-15', '같은 의뢰서 다시 분석해도 그대로: ' + el('date').value);
    el('date').value = '2026-12-12'; fire('date', 'input');
    ok(/12\.12 \(토\) · 쉬는 날/.test(el('date-dow').textContent), '쉬는 날 알림: ' + el('date-dow').textContent);
    load(OTHER);
    ok(el('date').value === '2026-12-09' && P.dateState().dateManual === false, '다른 의뢰서는 다시 저절로(긴급건=오늘): ' + el('date').value);
    // 지우면 다시 저절로
    el('date').value = '2026-12-16'; fire('date', 'change');
    el('date').value = ''; fire('date', 'change');
    ok(el('date').value === '2026-12-09' && P.dateState().dateManual === false, '지우면 저절로: ' + el('date').value);
  }
  // ④ 빈 칸에서 먼저 고른 날: 날짜 없는 의뢰서면 그대로, 날짜 있는 의뢰서면 의뢰서 날짜
  {
    el('req').value = ''; P.fill(P.parseAll(''));
    el('date').value = '2026-12-16'; fire('date', 'change');
    load(NODATE);
    ok(el('date').value === '2026-12-16', '먼저 고른 날 그대로(날짜 없는 의뢰서): ' + el('date').value);
    el('req').value = ''; P.fill(P.parseAll(''));
    el('date').value = '2026-12-16'; fire('date', 'change');
    load(NEW);
    ok(el('date').value === '2026-12-14', '의뢰서에 날짜가 있으면 의뢰서 날짜: ' + el('date').value);
    // 의뢰서 날짜를 받은 뒤 직접 바꾸면 같은 의뢰서 다시 분석에도 고른 날
    el('date').value = '2026-12-15'; fire('date', 'change');
    load(NEW);
    ok(el('date').value === '2026-12-15', '의뢰서 날짜를 직접 바꾼 건 다시 분석해도 그대로: ' + el('date').value);
  }
} catch (e) { fails.push('오류 ' + (e.stack || e)); }
finally { Date.now = RN; }
if (fails.length) { console.log('FAIL guide_datepick_test\n - ' + fails.join('\n - ')); process.exit(1); }
console.log('ok guide_datepick_test');
process.exit(0);
