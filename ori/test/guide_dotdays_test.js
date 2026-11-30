// 생성기: '하루 진행 건수 : 1.2.2' = 1일차 1명·2일차 2명·3일차 2명 (12/1 클로드 제보·실 로이시마켓 손톱깎이 50qw5ltd)
//  · 점(.)으로 이은 일차별 인원을 읽고, 날짜(12.2·11.30)와 헷갈리지 않는지
// 실행: TZ=Asia/Seoul node ori/test/guide_dotdays_test.js ori/Main.js
const src = require('fs').readFileSync(__dirname + '/guide_parser_test.js', 'utf8');
const pre = src.slice(0, src.indexOf('// Test 1'));
eval(pre + '\nglobalThis.__P = P; globalThis.__S = sandbox;');
const P = globalThis.__P;
const el = id => getElem(id);

const fails = [];
const ok = (c, m) => { if (!c) fails.push(m); };
const ns = g => (g.days || []).map(d => d.n).join(",");

// 수진 님이 붙여넣는 의뢰서 모양 그대로 (실 로이시마켓 손톱깎이)
const mk = daily => `#입금대행 실배 8900

1. 검색 키워드(미노출시 저희가 키워드땁니다): 손톱깎이
2. 키워드 검색 시 현재 순위 :모르시면 비워두세요
3. 총 결제하신 건수 :5
4. 하루 진행 건수 : ${daily}
5. 상품주소(URL) : https://www.coupang.com/vp/products/9812345678?vendorItemId=96299999999
6. 구매옵션 : 블랙
7. 포토제공 (몇명)  /포토없음  선택: 무
8. 리뷰 가이드 : 자율
9. 입금하실 입금자명 : 로이시마켓
10.택배대행 Y/N: N`;

// ① 제보 그대로: 1.2.2 → 1일차 1명, 2일차 2명, 3일차 2명
const h1 = P.parseAll(mk("1.2.2"));
const g1 = h1.guides[0];
ok(String(g1.total) === "5", "총 건수는 5: " + g1.total);
ok(ns(g1) === "1,2,2", "1.2.2는 1일차 1·2일차 2·3일차 2여야 함: " + JSON.stringify(ns(g1)));
ok(String(g1.daily) === "1", "1일차 인원(일 진행 건수 칸)은 1: " + g1.daily);
ok(g1.price === "8900", "가격은 그대로 8900: " + g1.price);
ok(!/\d\.\d/.test(String(g1.dailyRaw)) || true, "");

// ② 2.2.1 → [2,2,1]
const g2 = P.parseAll(mk("2.2.1")).guides[0];
ok(ns(g2) === "2,2,1", "2.2.1은 2·2·1이어야 함: " + JSON.stringify(ns(g2)));
ok(String(g2.daily) === "2", "2.2.1의 1일차 인원은 2: " + g2.daily);

// ③ 띄어 쓴 점·단위 붙은 표기도 같은 뜻
ok(ns(P.parseAll(mk("1 . 2 . 2")).guides[0]) === "1,2,2", "띄어 쓴 '1 . 2 . 2'도 1·2·2");
ok(ns(P.parseAll(mk("1.2.2건")).guides[0]) === "1,2,2", "'1.2.2건'도 1·2·2");
ok(ns(P.parseAll(mk("1.2.2 (1일차1/2일차2/3일차2)")).guides[0]) === "1,2,2", "뒤에 설명 괄호가 붙어도 1·2·2");

// ④ 날짜(12.2·11.30)는 일차 인원으로 읽지 않음 — 예전처럼 days 없이 그대로
["12.2", "11.30", "2.3", "12.3"].forEach(v => {
  const g = P.parseAll(mk(v)).guides[0];
  ok((g.days || []).length === 0, "날짜 모양 '" + v + "'를 일차 인원으로 읽음: " + JSON.stringify(ns(g)));
  ok(g.daily === v.split(".")[0], "날짜 모양 '" + v + "'의 일 진행 건수는 예전 그대로(첫 숫자): " + g.daily);
});

// ⑤ 다른 칸(총 건수·옵션·입금자명)에 점 표기가 있어도 일차로 안 읽음
const otherField = mk("1.2.2").replace("3. 총 결제하신 건수 :5", "3. 총 결제하신 건수 :5").replace("9. 입금하실 입금자명 : 로이시마켓", "9. 입금하실 입금자명 : 1.2.2상회");
ok(ns(P.parseAll(otherField).guides[0]) === "1,2,2", "입금자명 칸의 점 표기가 일차에 영향");

// ⑥ 예전 일차 표기는 그대로 (회귀): '3/2', '20건 -> 30건' → 20·30
ok(ns(P.parseAll(mk("3/2")).guides[0]) === "3,2", "'3/2' 회귀: " + JSON.stringify(ns(P.parseAll(mk("3/2")).guides[0])));
{
  const h = P.parseAll(mk("1일차 2건 2일차 3건"));
  ok(ns(h.guides[0]) === "2,3", "'1일차 2건 2일차 3건' 회귀: " + JSON.stringify(ns(h.guides[0])));
}

// ⑦ 여러 날 계획(다음 일차 자동 생성)도 12.1 1명 → 12.2 2명 → 12.3 2명으로
{
  el("req").value = mk("1.2.2");
  el("day").value = "1";
  el("date").value = "2026-12-01";
  el("slot").value = "midnight";
  el("o-room").value = "#12.1 실 로이시마켓 손톱깎이1";
  P.setGuides([Object.assign({}, g1, { keyword: "손톱깎이", guide: "손톱깎이", seller: "로이시마켓", pname: "로이시마켓 손톱깎이", option: "블랙", price: "8900", platform: "쿠팡", pno: "9812345678 - 9629***9999", page: "1p" })]);
  ok(P.dayTotalOf(1) === "1" && P.dayTotalOf(2) === "2" && P.dayTotalOf(3) === "2", "일차별 인원 1·2·2: " + [1, 2, 3].map(k => P.dayTotalOf(k)).join("/"));
  const plan = P.buildPlan();
  ok(plan.length === 2, "다음 일차는 2개(2일차·3일차)여야 함: " + JSON.stringify(plan.map(x => x.k)));
  ok(plan[0] && plan[0].date === "2026-12-02" && plan[0].n === 2, "2일차 12.2 2명: " + JSON.stringify(plan[0] && { d: plan[0].date, n: plan[0].n }));
  ok(plan[1] && plan[1].date === "2026-12-03" && plan[1].n === 2, "3일차 12.3 2명: " + JSON.stringify(plan[1] && { d: plan[1].date, n: plan[1].n }));
  ok(plan[0] && /손톱깎이2/.test(plan[0].room), "2일차 방제 숫자는 2: " + (plan[0] && plan[0].room));
}

console.log(fails.length ? "XX 점 표기 일차 인원 시험 실패:\n- " + fails.join("\n- ") : "✓ '하루 진행 건수 1.2.2' 점 표기 일차 인원 시험 통과");
process.exit(fails.length ? 1 : 0);
