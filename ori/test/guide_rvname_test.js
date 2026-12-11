// 리뷰 가이드 상품 이름 (12/11 클로드 요청): 상품마다 구별되는 짧은 이름
//  12/10 아텍스 핫팩외가 '15개'·'5p'·'아텍스'·'100p'로 넘어가, 서버가 이름 끝 두 글자로 사람을 가릴 때
//  칫솔 가이드('아텍스' → '텍스')에 네 상품 산 사람이 다 들어갔다. 수량·규격·브랜드 대신 손발핫팩·목핫팩·칫솔·코세척.
//  실행: TZ=Asia/Seoul node ori/test/guide_rvname_test.js  (guide_parser_test.js 준비부를 그대로 씀)
const src = require('fs').readFileSync(__dirname + '/guide_parser_test.js', 'utf8');
const pre = src.slice(0, src.indexOf('// Test 1'));
eval(pre + '\nglobalThis.__P = P;');
const P = globalThis.__P;
const fails = [];
const ok = (c, m) => { if (!c) fails.push(m); };

// 실제 의뢰서 원문 (12/10 실 아텍스 핫팩외, 드라이브 '의뢰서 원문.txt')
const REQ = `#입금대행 실배 9900 6900 9900 7900

1. 구매진행시 검색할 키워드 : 아텍스 밴드형 온가족 온열 손발 핫팩 18g x 2p x 15개
3. 총 구매 건수 : 20
4. 일 진행 건수 : 10
5. 상품주소(URL) : https://www.coupang.com/vp/products/9832832348
6. 구매옵션 : 9900원
7. 포토제공 유 무  : 유 10개, 무10개
8. 리뷰내용 가이드 :  6시간 온열지속, 손발 전용 핫팩, 가벼운 무게
9. 입금대행 Y/N : Y
10.택배대행 Y/N: N

1. 구매진행시 검색할 키워드 : 아텍스 온가족 목핫팩 32g x 5p
3. 총 구매 건수 : 20
4. 일 진행 건수 : 10
5. 상품주소(URL) : https://www.coupang.com/vp/products/9832832352
6. 구매옵션 : 6900원
7. 포토제공 유 무  : 유 10개, 무10개
8. 리뷰내용 가이드 :  6시간 온열지속, 목 전용 핫팩, 가벼운 무게
9. 입금대행 Y/N : Y
10.택배대행 Y/N: N

1. 구매진행시 검색할 키워드 : 아텍스 포켓몬스터 피규어 칫솔 3종 세트
3. 총 구매 건수 : 20
4. 일 진행 건수 : 10
5. 상품주소(URL) : https://www.coupang.com/vp/products/9825704466
6. 구매옵션 : 9900원
7. 포토제공 유 무  : 유 10개, 무10개
8. 리뷰내용 가이드 :  AR이중모(라운딩모+미세모), 아이들이 좋아하는 캐릭터
9. 입금대행 Y/N : Y
10.택배대행 Y/N: N

1. 구매진행시 검색할 키워드 : 아텍스 크리니코 브이 코세척 분말 2.7g x 100p, 1개
3. 총 구매 건수 : 20
4. 일 진행 건수 : 10
5. 상품주소(URL) : https://www.coupang.com/vp/products/9775318124
6. 구매옵션 : 7900원
7. 포토제공 유 무  : 유 10개, 무10개
8. 리뷰내용 가이드 :  코세정 전용 세정액, 간편 사용
9. 입금대행 Y/N : Y
10.택배대행 Y/N: N`;

try {
  // ① 실제 의뢰서: 네 상품 이름이 수량·브랜드가 아니라 상품을 가리키는 말
  const head = P.parseAll(REQ);
  ok((head.guides || []).length === 4, '상품 4개 ' + (head.guides || []).length);
  P.setGuides(head.guides);
  const names = P.rvProdNames(head.guides);
  ok(JSON.stringify(names) === JSON.stringify(['손발핫팩', '목핫팩', '칫솔', '코세척']), '상품 이름 ' + JSON.stringify(names));
  ok(!names.some(n => /\d/.test(n)), '이름에 수량·규격 숫자가 없어야: ' + JSON.stringify(names));
  ok(names.every(n => n.length <= 20), '이름은 20자까지(서버가 읽는 칸): ' + JSON.stringify(names));
  ok(new Set(names).size === names.length, '상품마다 달라야: ' + JSON.stringify(names));
  // 다른 상품 이름에 내 이름이 들어 있으면 서버가 못 가려냄 (12/10 '텍스' 사고)
  head.guides.forEach((g, i) => {
    const full = String(g.pname || g.keyword).replace(/\s+/g, '');
    head.guides.forEach((h, j) => {
      if (i === j) return;
      ok(String(h.pname || h.keyword).replace(/\s+/g, '').indexOf(names[i]) < 0, '다른 상품 이름에 겹침: ' + names[i] + ' ⊂ 상품' + (j + 1));
    });
    ok(full.indexOf(names[i]) >= 0, '이름은 그 상품 이름 안의 말이어야: ' + names[i]);
  });
  const txt = P.reviewGuideText();
  ok(new RegExp('^손발핫팩 : ').test(txt) && /^목핫팩 : /m.test(txt) && /^칫솔 : /m.test(txt) && /^코세척 : /m.test(txt), '가이드 글 머리 ' + JSON.stringify(txt.slice(0, 120)));
  ok(!/^(?:15개|5p|100p|아텍스) : /m.test(txt), '예전 이름(15개·5p·100p·아텍스)이 남아 있음: ' + txt.slice(0, 120));

  // ② 상품이 하나면 이름 없이 가이드 글만 (예전 그대로)
  P.setGuides([{ keyword: '아텍스 온가족 목핫팩 32g x 5p', pname: '아텍스 온가족 목핫팩 32g x 5p', review: '목 전용 핫팩' }]);
  ok(P.reviewGuideText() === '목 전용 핫팩', '한 상품이면 이름 없이: ' + P.reviewGuideText());

  // ③ 수식어로 갈리는 상품 (무선/유선 청소기) — 품목 이름이 겹치면 앞 수식어까지
  const two = [{ keyword: '무선 청소기', pname: '무선 청소기', review: '가볍게' }, { keyword: '유선 청소기', pname: '유선 청소기', review: '강하게' }];
  const n2 = P.rvProdNames(two);
  ok(JSON.stringify(n2) === JSON.stringify(['무선청소기', '유선청소기']), '무선·유선 청소기 ' + JSON.stringify(n2));

  // ④ 이름이 겹치는 정도(둘 다 모든 이름에 걸림)면 예전처럼 이름을 그대로 (지어내지 않음)
  const same = [{ keyword: '아텍스 핫팩', pname: '아텍스 핫팩', review: '가' }, { keyword: '아텍스 핫팩', pname: '아텍스 핫팩', review: '나' }];
  const n4 = P.rvProdNames(same);
  ok(n4[0] === n4[1] && /핫팩/.test(n4[0]), '같은 상품이면 같은 이름 ' + JSON.stringify(n4));

  // ⑤ 과일처럼 품목이 다르면 품목 이름 그대로
  const fruit = [{ keyword: '나주배 7.5kg', pname: '나주배 7.5kg', review: '달게' }, { keyword: '황금향 3kg', pname: '황금향 3kg', review: '새콤하게' }];
  const n5 = P.rvProdNames(fruit);
  ok(n5.every((n, i) => n && /배|황금향/.test(n)), '과일 이름 ' + JSON.stringify(n5));
} catch (e) { fails.push('예외 ' + (e.stack || e)); }

if (fails.length) { console.log('guide_rvname 실패:\n- ' + fails.join('\n- ')); process.exit(1); }
console.log('guide_rvname OK');
process.exit(0);
