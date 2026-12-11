// #124 (12/11 수진 님) 세 가지 — 가이드 생성기 쪽 두 가지
//  ① 의뢰서 '화이트4 / 블랙1'처럼 슬래시로 나뉘고 끝에 인원만 붙은 옵션 → 옵션 2개(화이트 4·블랙 1)
//     · 상품 페이지에서 읽은 상품명 끝의 옵션 꼬리('…, 코코블랙' ↔ 옵션 '블랙')를 떼고 대표 상품명으로
//     · 옵션이 여럿이면 상품 페이지에서 읽힌 '아이템 번호'는 한 옵션 것뿐이라 공지에 안 쓰고 상품번호만
//  ② 로켓배송이 아닌 쿠팡 상품은 가격 줄 끝에 ⭐️로켓아니에요 일반상품으로구매!!⭐️
//  실행: TZ=Asia/Seoul node ori/test/guide_multiopt_test.js
const src = require('fs').readFileSync(__dirname + '/guide_parser_test.js', 'utf8');
const pre = src.slice(0, src.indexOf('// Test 1'));
eval(pre + '\nglobalThis.__P = P;');
const P = globalThis.__P;
const el = id => getElem(id);

const fails = [];
const ok = (c, m) => { if (!c) fails.push(m); };

// 실제 의뢰서 원문 (팀룸 #124)
const REQ = `#입금대행 실배 원고제공 15000

1. 검색 키워드(미노출시 저희가 키워드땁니다): 코코스무 악어이빨 침대시트 고정 집게
2. 키워드 검색 시 현재 순위 :
3. 총 결제하신 건수 : 5
4. 하루 진행 건수 : 5
5. 상품주소(URL) : https://www.coupang.com/vp/products/9869881392
6. 구매옵션 : 화이트4 /  블랙1
7. 포토제공 (몇명)  영상2/포토3 : 설치영상2(리프트를 활용한 설치장면 리프트로 설치하는 장면이 포인트입니다 꼭 부탁드립니다) 포토3 (설치된 이미지컷 부탁드립니다)
8. 리뷰 가이드 : 
9. 입금하실 입금자명 : 유종욱
10.택배대행 Y/N: n
11. 상품제공`;
const FULL = '코코스무 절대고정 악어이빨 침대시트 고정 집게 침대패드 이불 밀림방지 클립, 1세트, 코코블랙';

const boot = (req, url) => {
  el('req').value = req;
  el('date').value = '2026-12-11';
  el('slot').value = 'midnight';
  el('day').value = '1';
  const h = P.parseAll(req);
  P.fill(h);
  return h;
};
const read = o => P.fillCoupang(Object.assign({ site: 'coupang', mob: false, pid: '9869881392', item: '29565683583',
  pno: '9869881392 - 2956***5683', pname: FULL, seller: '유앤아이푸드', option: '단일옵션', price: '15,000', ship: -1,
  pageP: '1페이지', pageMo: '1페이지', thumb: 'https://thumbnail7.coupangcdn.com/a.jpg' }, o || {}));
const notice = () => el('o-notice').value.split('\n').filter(l => /🐥/.test(l)).join('\n');

// ① 옵션 두 개로 나뉘는지
{
  const h = P.parseAll(REQ), g = h.guides[0];
  ok((g.optBase || []).length === 2, '옵션 2개(화이트·블랙): ' + JSON.stringify(g.optBase));
  ok(g.optBase[0] && g.optBase[0].label === '화이트' && String(g.optBase[0].qty) === '4', '화이트 4: ' + JSON.stringify(g.optBase[0]));
  ok(g.optBase[1] && g.optBase[1].label === '블랙' && String(g.optBase[1].qty) === '1', '블랙 1: ' + JSON.stringify(g.optBase[1]));
  const opt = P.optionText(g, 1);
  ok(opt === '화이트 (4명)\n블랙 (1명)', '옵션 줄: ' + JSON.stringify(opt));
}
// 규격·사이즈·1+1은 예전 그대로 한 옵션 (v178 규칙 지키기)
{
  const eq = (s, want) => { const got = JSON.stringify(P.parseOptions(s)); if (got !== want) fails.push('parseOptions(' + s + ') = ' + got + ' 기대 ' + want); };
  eq('화이트 / 스몰 / 20개', '[{"label":"화이트 / 스몰 / 20개","qty":""}]');
  eq('500ml / 1L', '[{"label":"500ml","qty":""},{"label":"1L","qty":""}]');
  eq('1+1', '[{"label":"1+1","qty":""}]');
  eq('S / M / L', '[{"label":"S / M / L","qty":""}]');   // 짧은 사이즈는 예전처럼 한 옵션(이름 그대로)
  // 합이 총 건수와 다르면 안 나눔 (묶음 수량일 수 있어서)
  const h2 = P.parseAll(REQ.replace('3. 총 결제하신 건수 : 5', '3. 총 결제하신 건수 : 20'));
  ok((h2.guides[0].optBase || []).length === 1, '합(5) ≠ 총(20)이면 안 나눔: ' + JSON.stringify(h2.guides[0].optBase));
  // '화이트 4 / 블랙 1'처럼 띄어 쓴 표기도 같은 뜻
  const h3 = P.parseAll(REQ.replace('화이트4 /  블랙1', '화이트 4 / 블랙 1'));
  ok((h3.guides[0].optBase || []).length === 2, '띄어 쓴 화이트 4 / 블랙 1도 2개: ' + JSON.stringify(h3.guides[0].optBase));
}

// ①-b 상품명 끝 옵션 꼬리 떼기
{
  const multi = { platform: '쿠팡', option: '화이트 (4명)\n블랙 (1명)' };
  ok(P.baseName(FULL, null, multi) === '코코스무 절대고정 악어이빨 침대시트 고정 집게 침대패드 이불 밀림방지 클립, 1세트', '옵션 2개면 꼬리 뗌: ' + P.baseName(FULL, null, multi));
  ok(P.baseName(FULL, null, { platform: '쿠팡', option: '블랙' }) === '코코스무 절대고정 악어이빨 침대시트 고정 집게 침대패드 이불 밀림방지 클립, 1세트', '옵션 이름과 같으면 뗌');
  ok(P.baseName(FULL, null, { platform: '쿠팡', option: '단일옵션' }).indexOf('코코블랙') > 0, '옵션을 모르면 원문 그대로');
  ok(P.baseName('코멧 홈 침대시트 고정 집게, 화이트, 8개', null, { platform: '쿠팡', option: '화이트' }) === '코멧 홈 침대시트 고정 집게, 화이트, 8개', '수량(8개)이 남으면 꼬리 안 뗌');
  ok(P.baseName('무선 청소기, 화이트, 1개', null, { platform: '쿠팡', option: '블랙' }) === '무선 청소기, 화이트, 1개', '다른 옵션 이름이면 안 뗌');
}

// ①-c 공지: 상품명은 꼬리 없이, 옵션이 여럿이면 아이템 번호는 안 씀
{
  boot(REQ); read();
  const n = notice();
  ok(n.indexOf('🐥상품명 : 코코스무 절대고정 악어이빨 침대시트 고정 집게 침대패드 이불 밀림방지 클립, 1세트\n') >= 0, '공지 상품명에서 코코블랙이 빠짐: ' + n);
  ok(n.indexOf('코코블랙') < 0, '공지 어디에도 코코블랙 없음');
  ok(n.indexOf('🐥상품번호 : 9869881392\n') >= 0, '옵션 2개면 상품번호만(블랙 아이템 번호 안 씀): ' + n);
  ok(n.indexOf('2956***5683') < 0, '아이템 번호가 공지에 없음');
  ok(el('o-notice').value.indexOf('🐥옵션 : 화이트 (4명)\n블랙 (1명)') >= 0, '옵션 줄 2개: ' + JSON.stringify(el('o-notice').value.split('\n').slice(-3)));
}
// 주소에 아이템 번호가 직접 적혀 있으면 그대로 (그 옵션을 콕 집은 링크)
{
  boot(REQ.replace('/products/9869881392', '/products/9869881392?itemId=29565683583&vendorItemId=96317374164'));
  read({ pname: '무선 청소기, 블랙' });
  const n = notice();
  ok(n.indexOf('🐥상품번호 : 9869881392 - 2956***5683') >= 0, '주소에 itemId가 있으면 아이템 번호 유지: ' + n);
}
// 옵션이 하나면 예전처럼 아이템 번호까지
{
  const one = REQ.replace('화이트4 /  블랙1', '화이트4');
  boot(one); read({ pname: '무선 청소기' });
  ok(notice().indexOf('🐥상품번호 : 9869881392 - 2956***5683') >= 0, '옵션 하나면 아이템 번호 유지: ' + notice());
}

// ② 로켓 아닌 쿠팡 상품: 가격 줄 끝에 새 안내 (로켓배송이면 안 붙음)
{
  boot(REQ); read({ rocket: false });
  const n = notice();
  ok(/🐥가격 : 15,000 ⭐️로켓아니에요 일반상품으로구매!!⭐️/.test(n), '로켓 아니면 가격 줄 끝에 안내: ' + n);
  ok(n.indexOf('로켓아니에요!!!!') < 0, '옛 문구는 안 남음');
  ok(/🐥판매처 : 유앤아이푸드 \(판매자변경 로켓xxxxxx\)/.test(n), '판매처 옆 판매자변경 표시도 그대로');
}
{
  boot(REQ); read({ rocket: true });
  ok(notice().indexOf('로켓아니에요') < 0, '로켓배송 상품에는 안내를 안 붙임: ' + notice());
}
{
  // 상품 페이지를 안 읽었으면(판매처·상품명 없음) 판단하지 않고 안 붙임
  boot(REQ);
  ok(notice().indexOf('로켓아니에요') < 0, '페이지를 안 읽었으면 안 붙임');
}
{
  // 네이버 등 다른 플랫폼은 쿠팡 로켓 안내 없음
  const NV = REQ.replace('https://www.coupang.com/vp/products/9869881392', 'https://smartstore.naver.com/main/products/1234567890');
  boot(NV); read({ site: 'naver', rocket: false, pno: '1234567890', thumb: 'https://shop-phinf.pstatic.net/a.jpg' });
  ok(notice().indexOf('로켓아니에요') < 0, '네이버 상품에는 로켓 안내 없음: ' + notice());
}

if (fails.length) { console.log('✗ guide_multiopt_test 실패 ' + fails.length + '건'); fails.forEach(f => console.log('  - ' + f)); process.exit(1); }
console.log('✓ guide_multiopt_test: 다중옵션 나누기·상품명 꼬리·상품번호·로켓 안내 통과');
process.exit(0);
