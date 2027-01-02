// 생성기 '의뢰서 확인' 칸: 저장 전에 원문과 만든 것을 나란히 (12/7 사용자 "의뢰서 잘못읽을때가많으니 생성기에 체크도가능했음좋겠어")
//  총 건수·기간·일차·하루 건수·그날만의 조건·상품을 비교하고, 다르면 빨간 줄 + 만들기 전 한 번 더 묻는다
// 실행: TZ=Asia/Seoul node ori/test/guide_reqcheck_test.js ori/Main.js
// 시계 고정: 의뢰서 사례가 12월이라 해가 바뀌면(1/2) 생성기가 '12.1'을 내년 12월로 읽음 → 사례 당시(2026-11-30)로 (1/2 클로드)
{ const RD = Date, T0 = new RD(2026, 10, 30, 12, 0).getTime(); globalThis.Date = class extends RD { constructor(...a) { if (a.length) super(...a); else super(T0); } static now() { return T0; } }; }
const src = require('fs').readFileSync(__dirname + '/guide_parser_test.js', 'utf8');
const pre = src.slice(0, src.indexOf('// Test 1'));
eval(pre + '\nglobalThis.__P = P; globalThis.__S = sandbox;');
const P = globalThis.__P;
const el = id => getElem(id);

const fails = [];
const ok = (c, m) => { if (!c) fails.push(m); };
const row = (rows, label) => rows.filter(r => r.label === label)[0] || {};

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

function setup(req, date, gPatch) {
  const h = P.parseAll(req);
  el('req').value = req;
  el('day').value = '1';
  el('date').value = date;
  el('slot').value = 'midnight';
  el('option').value = '';
  el('o-notice').value = '';
  el('o-room').value = '#12.1 실 실버반석 전기면도기2';
  P.setHead(h);
  P.setGuides([Object.assign({}, h.guides[0], { keyword: '전기면도기', guide: '전기면도기', seller: '실버반석', pname: '전기면도기',
    price: '35280', platform: '쿠팡', pno: '9818672333 - 9631***4164', page: '1p', period: h.period || null }, gPatch || {})]);
  return h;
}

// ① 제보 그대로: 총·기간·하루 건수·상품은 맞고, 그날만 조건(골드박스)만 빨간 줄
{
  setup(SVB, '2026-12-01');
  const rows = P.reqCheckRows();
  ok(row(rows, '총 건수').ok === true && /17건/.test(row(rows, '총 건수').made), '총 건수 맞음 17건: ' + JSON.stringify(row(rows, '총 건수')));
  ok(row(rows, '기간·일차').ok === true && /12\.1~12\.7/.test(row(rows, '기간·일차').made), '기간 12.1~12.7 맞음: ' + JSON.stringify(row(rows, '기간·일차')));
  ok(row(rows, '하루 건수').ok === true && /12\.6 5건/.test(row(rows, '하루 건수').made), '6일 5건이 그날 인원에: ' + JSON.stringify(row(rows, '하루 건수')));
  ok(row(rows, '그날만의 조건').ok === false && /골드박스/.test(row(rows, '그날만의 조건').made), '그날만 조건 골드박스 빠짐 표시: ' + JSON.stringify(row(rows, '그날만의 조건')));
  ok(row(rows, '상품').ok === true, '상품 링크 1 = 상품 1: ' + JSON.stringify(row(rows, '상품')));
  const iss = P.reqCheckIssues();
  ok(iss.length === 1 && /그날만의 조건/.test(iss[0]), '빨간 줄 1개(그날만 조건): ' + JSON.stringify(iss));
  P.renderReqCheck();
  const html = el('reqchk-rows').innerHTML;
  ok(/✓ 총 건수/.test(html) && /원문/.test(html) && /만든 것/.test(html), '화면에 ✓와 원문/만든 것: ' + html.slice(0, 120));
  ok(/다른 것 1개/.test(el('reqchk-sum').innerHTML), '아래 줄에 빨간 것이 있다고 알림: ' + el('reqchk-sum').innerHTML);
}

// ② 총 건수가 다르면 빨간 줄 (원문 17 vs 일차 합 15)
{
  setup(SVB, '2026-12-01', { days: [{ n: '2', br: [] }, { n: '2', br: [] }, { n: '2', br: [] }, { n: '2', br: [] }, { n: '2', br: [] }, { n: '5', br: [] }] });
  const r0 = row(P.reqCheckRows(), '총 건수');
  ok(r0.ok === false && /17건/.test(r0.orig) && /15건/.test(r0.made), '총 17 ↔ 만든 15 빨간 줄: ' + JSON.stringify(r0));
  ok(P.reqCheckIssues().some(x => /총 건수/.test(x)), '이슈 목록에 총 건수');
}

// ③ 기간·일차가 밀리면 빠진 날을 짚는다 (일수가 7일인데 계획이 5일)
{
  setup(SVB, '2026-12-01', { days: [{ n: '2', br: [] }, { n: '2', br: [] }, { n: '2', br: [] }, { n: '2', br: [] }, { n: '2', br: [] }] });
  const r0 = row(P.reqCheckRows(), '기간·일차');
  ok(r0.ok === false && /일수/.test(r0.hint) && /빠짐/.test(r0.hint), '일수·빠진 날 표시: ' + JSON.stringify(r0));
}

// ④ 다 맞는 의뢰서는 전부 ✓ (빨간 줄 없음)
{
  const REQ = `#입금대행 실배 12000

1. 검색 키워드 : 겨울 장갑
3. 총 결제하신 건수 : 6
4. 하루 진행 건수 : 2
5. 상품주소(URL) : https://www.coupang.com/vp/products/9812345679
6. 구매옵션 : 블랙
9. 입금하실 입금자명 : 테스트상회

12.1~12.3일까지 진행`;
  setup(REQ, '2026-12-01', { keyword: '겨울 장갑', guide: '겨울장갑', seller: '테스트상회', price: '12000' });
  const iss = P.reqCheckIssues();
  ok(iss.length === 0, '다 맞으면 빨간 줄 없음: ' + JSON.stringify(iss));
  P.renderReqCheck();
  ok(/의뢰서와 만든 것이 같아요/.test(el('reqchk-sum').innerHTML), '초록 ✓ 줄: ' + el('reqchk-sum').innerHTML);
}

// ⑤ 가격 빈칸은 ❗가격 넣기로 (상품 줄)
{
  setup(SVB, '2026-12-01', { price: '' });
  const r0 = row(P.reqCheckRows(), '상품');
  ok(r0.ok === false && /가격 넣기/.test(r0.hint), '가격 빈칸 표시: ' + JSON.stringify(r0));
}

// ⑥ 마지막 날 남은 건수는 빨간 줄이 아님 · '2일에만 9건'은 조건 줄을 안 만듦
{
  const REQ = `#입금대행 택대 9900

1. 검색 키워드 : 손톱깍이
3. 총 결제하신 건수 : 15
4. 하루 진행 건수 : 2개 /2일에만 9건
5. 상품주소(URL) : https://www.coupang.com/vp/products/9812345678
6. 구매옵션 : 블랙
9. 입금하실 입금자명 : 로이시마켓

12.1~12.3일까지 진행`;
  setup(REQ, '2026-12-01', { keyword: '손톱깍이', guide: '손톱깍이', price: '9900' });
  const rows = P.reqCheckRows();
  ok(row(rows, '하루 건수').ok === true, '2·9·4에서 마지막 날 4건은 빨간 줄 아님: ' + JSON.stringify(row(rows, '하루 건수')));
  ok(row(rows, '그날만의 조건').ok === null, "'2일에만 9건'은 그날만 조건 없음: " + JSON.stringify(row(rows, '그날만의 조건')));
  ok(P.reqCheckIssues().length === 0, '다 맞으면 이슈 없음: ' + JSON.stringify(P.reqCheckIssues()));
}

console.log(fails.length ? 'XX 의뢰서 확인 칸 시험 실패:\n- ' + fails.join('\n- ') : "✓ '의뢰서 확인' 칸(원문 ↔ 만든 것) 시험 통과");
process.exit(fails.length ? 1 : 0);
