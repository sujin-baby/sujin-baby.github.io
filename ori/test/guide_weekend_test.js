// 생성기: 의뢰서에 주말·공휴일 날짜가 있으면 그 날짜 그대로 (일정 weekend) (12/7 사용자 "주말 진행 응" · 클로드 요청)
//  · '12.1~7일까지 진행, 하루 2개, 6일(일) 하루만 골드박스로 5건' → 12.1~12.7 매일 (2·2·2·2·2·5·2)
//  · 날짜 없는 '총 10, 하루 2'는 예전처럼 평일만
// 실행: TZ=Asia/Seoul node ori/test/guide_weekend_test.js ori/Main.js
// 시계 고정: 의뢰서 사례가 12월이라 해가 바뀌면(1/2) 생성기가 '12.1'을 내년 12월로 읽음 → 사례 당시(2026-11-30)로 (1/2 클로드)
{ const RD = Date, T0 = new RD(2026, 10, 30, 12, 0).getTime(); globalThis.Date = class extends RD { constructor(...a) { if (a.length) super(...a); else super(T0); } static now() { return T0; } }; }
const src = require('fs').readFileSync(__dirname + '/guide_parser_test.js', 'utf8');
const pre = src.slice(0, src.indexOf('// Test 1'));
eval(pre + '\nglobalThis.__P = P; globalThis.__S = sandbox;');
const P = globalThis.__P;
const el = id => getElem(id);

const fails = [];
const ok = (c, m) => { if (!c) fails.push(m); };

// 실제 의뢰서 그대로 (실 실버반석 전기면도기, 11/30·12/4)
const SVB = `#입금대행 실배 원고제공35280

1. 검색 키워드(미노출시 저희가 키워드땁니다): 전기면도기
2. 키워드 검색 시 현재 순위 :모르시면 비워두세요
3. 총 결제하신 건수 : 17
4. 하루 구매하는건수 (어뷰징 피하기위해 
조금씩 변동될수 있습니다 : 2개 /6일(일) 하루만 오후 3시부터는 골드박스로 구매:5건
5. 상품주소(URL) : https://www.coupang.com/vp/products/9818672333?itemId=29406787585&vendorItemId=96317374164
6. 구매옵션 : x
7. 포토제공 (몇명)  /포토없음  선택: 포토
8. 리뷰 가이드 : 참고용 /원고제공 / 자율 택 :원고제공예정
9. 입금하실 입금자명 : 김샤론
10.택배대행 Y/N: N

자정건
12.1~7일까지 진행 
6일만 골드박스 페이지로 유입 (오후3시~)
전원 사진 3장 
골드박스는 사진 2개+동영상1개`;

function setCamp(head, g, date, extra) {
  el('req').value = (extra && extra.req) || SVB;
  el('day').value = '1';
  el('date').value = date;
  el('slot').value = 'midnight';
  el('o-room').value = '#12.1 실 실버반석 전기면도기2';
  P.setHead(head);
  P.setGuides([Object.assign({}, g, { keyword: g.keyword || '전기면도기', guide: g.keyword || '전기면도기',
    seller: '실버반석', pname: '전기면도기', price: '35280', platform: '쿠팡', pno: '9818672333 - 9631***4164', page: '1p',
    period: head.period || null })]);
}

// ① 의뢰서 기간과 그날만 다른 건수
{
  const h = P.parseAll(SVB), g = h.guides[0];
  ok(h.period && h.period.start === '2026-12-01' && h.period.end === '2026-12-07' && h.period.days === 7, '기간 12.1~12.7 (7일): ' + JSON.stringify(h.period));
  ok((g.days || []).map(d => d.n).join(',') === '2,2,2,2,2,5,2', '일차 인원 2·2·2·2·2·5·2: ' + JSON.stringify((g.days || []).map(d => d.n)));
  ok(g.daily === '2', '1일차(하루) 인원은 2: ' + g.daily);
  ok(g.dayFix && g.dayFix[6] === 5, '6일차만 5건: ' + JSON.stringify(g.dayFix));
  ok(g.dayCond && /골드박스/.test(g.dayCond[6] || ''), '6일차 조건에 골드박스: ' + JSON.stringify(g.dayCond));
  ok(String(g.total) === '17', '총건수 17: ' + g.total);
}
// ② 계획 날짜: 주말(12.5 토·12.6 일) 그대로, 건수도 의뢰서대로
{
  const h = P.parseAll(SVB);
  setCamp(h, h.guides[0], '2026-12-01');
  const info = P.planDaysInfo();
  ok(info.wk === true, '주말 진행으로 잡힘');
  ok(info.dates.join(',') === '2026-12-01,2026-12-02,2026-12-03,2026-12-04,2026-12-05,2026-12-06,2026-12-07', '날짜 12.1~12.7 매일: ' + info.dates.join(','));
  const plan = P.buildPlan();
  ok(plan.length === 6, '다음 일차 6개: ' + plan.length);
  const want = [['2026-12-02', 2], ['2026-12-03', 2], ['2026-12-04', 2], ['2026-12-05', 2], ['2026-12-06', 5], ['2026-12-07', 2]];
  want.forEach((w, i) => ok(plan[i] && plan[i].date === w[0] && plan[i].n === w[1], (i + 2) + '일차 ' + w[0] + ' ' + w[1] + '건: ' + JSON.stringify(plan[i] && { d: plan[i].date, n: plan[i].n })));
  ok(plan[4] && /전기면도기5$/.test(plan[4].room), '6일차 방제 끝 숫자 5: ' + (plan[4] && plan[4].room));
  // 새 진행 만들기 링크에도 weekend=1을 실어 보밈 (서버 savePlan_이 일정 설정에 넣음)
  let rerr = ''; try { P.render(); } catch (e) { rerr = String(e.message || e); }
  ok(!rerr, 'render 오류: ' + rerr);
  ok(/[?&]weekend=1(&|$)/.test(String(el('make-run').href || '')), '만들기 링크에 weekend=1: ' + String(el('make-run').href || '').slice(-80));
}

// ③ 날짜가 없는 '총 10, 하루 2'는 예전처럼 평일만 — 주말 건너뜀 (금요일 12/4 다음은 월요일 12/7)
{
  const REQ = `#입금대행 택대 9900

1. 검색 키워드 : 손톱깎이
3. 총 결제하신 건수 : 10
4. 하루 진행 건수 : 2
5. 상품주소(URL) : https://www.coupang.com/vp/products/9812345678
6. 구매옵션 : 블랙
9. 입금하실 입금자명 : 로이시마켓`;
  const h = P.parseAll(REQ);
  ok(!h.period, '기간 없음: ' + JSON.stringify(h.period));
  setCamp(h, h.guides[0], '2026-12-04', { req: REQ });
  const info = P.planDaysInfo();
  ok(info.wk === false, '주말 진행 아님');
  ok(info.dates.join(',') === '2026-12-04,2026-12-07,2026-12-08,2026-12-09,2026-12-10', '평일만: ' + info.dates.join(','));
  let rerr = ''; try { P.render(); } catch (e) { rerr = String(e.message || e); }
  ok(!rerr && !/[?&]weekend=1/.test(String(el('make-run').href || '')), '주말 아난 의뢰는 weekend 안 보냄: ' + rerr + ' ' + String(el('make-run').href || '').slice(-60));
}

// ④ 의뢰서 기간이 토요일부터면 1일차도 그대로 (12.5~12.7, 총 6, 하루 2)
{
  const REQ = `#입금대행 실배 12000

1. 검색 키워드 : 겨울 장갑
3. 총 결제하신 건수 : 6
4. 하루 진행 건수 : 2
5. 상품주소(URL) : https://www.coupang.com/vp/products/9812345679
6. 구매옵션 : 블랙
9. 입금하실 입금자명 : 테스트상회

12.5~12.7일까지 진행`;
  const h = P.parseAll(REQ);
  ok(h.period && h.period.start === '2026-12-05' && h.period.days === 3, '기간 12.5~12.7: ' + JSON.stringify(h.period));
  setCamp(h, h.guides[0], h.period.start, { req: REQ });
  const info = P.planDaysInfo();
  ok(info.wk === true, '토요일 시작 = 주말 진행');
  ok(info.dates.join(',') === '2026-12-05,2026-12-06,2026-12-07', '12.5(토)부터 12.7까지: ' + info.dates.join(','));
  const plan = P.buildPlan();
  ok(plan.length === 2 && plan[0].date === '2026-12-06' && plan[1].date === '2026-12-07', '2·3일차 12.6·12.7: ' + JSON.stringify(plan.map(x => x.date)));
}

// ⑤ 일차 날짜가 주말로 적혀 있으면 그 날짜 그대로 (2026-12-05 토·12-06 일)
{
  const g = { keyword: '전기면도기', total: '6', daily: '2', price: '9900', platform: '쿠팡', url: 'https://www.coupang.com/vp/products/9812345670', option: '블랙', seller: '실버반석',
    days: [{ n: '2', br: [], date: '2026-12-04' }, { n: '2', br: [], date: '2026-12-05' }, { n: '2', br: [], date: '2026-12-06' }], period: null };
  setCamp({ period: null }, g, '2026-12-04');
  const info = P.planDaysInfo();
  ok(info.wk === true, '일차 날짜에 주말이 있으면 주말 진행');
  ok(info.dates.join(',') === '2026-12-04,2026-12-05,2026-12-06', '적힌 날짜 그대로: ' + info.dates.join(','));
}

// ⑥ 회귀: 점 표기 '1.2.2'는 그대로 일차 인원, 날짜는 평일만
{
  const src2 = `#입금대행 실배 8900

1. 검색 키워드 : 손톱깎이
3. 총 결제하신 건수 :5
4. 하루 진행 건수 : 1.2.2
5. 상품주소(URL) : https://www.coupang.com/vp/products/9812345678
6. 구매옵션 : 블랙
9. 입금하실 입금자명 : 로이시마켓`;
  const h = P.parseAll(src2);
  ok((h.guides[0].days || []).map(d => d.n).join(',') === '1,2,2', "1.2.2 그대로: " + JSON.stringify((h.guides[0].days || []).map(d => d.n)));
  ok(!h.guides[0].dayFix, '점 표기는 그날만 다른 건수 아님');
  setCamp(h, h.guides[0], '2026-12-04', { req: src2 });
  const info = P.planDaysInfo();
  ok(info.wk === false && info.dates.join(',') === '2026-12-04,2026-12-07,2026-12-08', '점 표기 계획은 평일: ' + info.dates.join(','));
}

// ⑦ 그날만 다른 건수 표기 여러 가지 — '3일만 진행 5건씩'같은 일수 표현은 안 읽음
{
  const mk = d => `#입금대행 택대 9900

1. 검색 키워드 : 손톱깎이
3. 총 결제하신 건수 : 15
4. 하루 진행 건수 : ${d}
5. 상품주소(URL) : https://www.coupang.com/vp/products/9812345678
6. 구매옵션 : 블랙
9. 입금하실 입금자명 : 로이시마켓

12.1~12.3일까지 진행`;
  ok(!(P.parseAll(mk('3일만 진행 5건씩')).guides[0].dayFix), "'3일만 진행'은 그날만 다른 건수가 아님");
  const a = P.parseAll(mk('2일에만 9건')).guides[0];
  ok(a.dayFix && a.dayFix[2] === 9 && (a.days || []).map(x => x.n).join(',') === '3,9,3', "'2일에만 9건' → 3·9·3: " + JSON.stringify((a.days || []).map(x => x.n)));
  const b = P.parseAll(mk('하루 2개, 3일(수)만 9건')).guides[0];
  ok(b.dayFix && b.dayFix[3] === 9 && (b.days || []).map(x => x.n).join(',') === '2,4,9', "'3일(수)만 9건' → 2·4·9: " + JSON.stringify((b.days || []).map(x => x.n)));
}

console.log(fails.length ? 'XX 주말 진행 시험 실패:\n- ' + fails.join('\n- ') : '✓ 주말 진행(의뢰서 날짜가 토·일·공휴일이면 그대로) 시험 통과');
process.exit(fails.length ? 1 : 0);
