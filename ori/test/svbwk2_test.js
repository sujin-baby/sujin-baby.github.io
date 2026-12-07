// (12/4 한 번) 실 실버반석 전기면도기 n7llc331: 의뢰서대로 5일차 12.5(토)·6일차 12.6(일, 골드박스 오후 3시)로 되돌림 (주말 건너뛰기로 12.7에 셋)  node svbwk2_test.js <Main.js>
const H = require('./harness'); const vm = require('vm');
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
const RN = Date.now, at = (m, d, h) => { Date.now = () => new Date(2026, m - 1, d, h || 0, 0).getTime(); };
const BODY = '★★★자정 ~ 오전 8시 20분 구매★★★\n가격이 높으면 사지 마세요!\n★ 광고(AD) 상품으로 주문 절대 금지 ★\n☆★☆★ 양식 작성 폼 ☆★☆★\nhttps://forms.gle/AAA\n\n🐥★키워드 : 전기면도기\n🐥리뷰 : 원고제공 예정';
const SLOT = '★★★자정 ~ 오전 8시 20분 구매★★★';
function setup(o) {
  o = o || {};
  const env = H.makeEnv({ main: process.argv[2], props: { OUTBOX_SORTED: '1', OUTBOX_FMT2: '1' } }); const G = k => vm.runInContext(k, env);
  // 스크립트 안의 new Date()(인자 없음)도 가짜 시각(Date.now)을 보게 — 예전엔 Date.now만 바꿔 sendDate_·today_가 실제 오늘을 봐서 12/4에만 통과 (12/7 피클 제보)
  env.Date = new Proxy(Date, { construct: (T, a) => a.length ? new T(...a) : new T(Date.now()) });
  const LH = G('LIST_HEADER'), mk = x => LH.map(h => x[h] !== undefined ? x[h] : '');
  const run = (k, d, n, got) => mk({ '진행일': new Date(2026, 11, d), '명단 제목': '#12.' + d + ' 실 실버반석 전기면도기' + n + ' (뽀짝오리)', '카톡방': '#12.' + d + ' 실 실버반석 전기면도기' + n,
    '시트ID': 'SB', '폼ID': 'FB', '폼 링크': 'https://forms.gle/AAA', '요청ID': 'n7llc331' + (k > 1 ? '-' + k : ''), '목표인원': n, '인원': got || 0, '총건수': 17, '일차': k,
    '진행 상태': d >= 7 ? '진행예정' : '진행중', '구매시간': SLOT, '캠페인': '실 실버반석 전기면도기' });
  env.__ss.sheets['진행목록'] = new H.Sheet('진행목록', [LH.slice(),
    mk({ '진행일': new Date(2026, 11, 7), '명단 제목': '#택12.7 김상사 케이블타이 5 (뽀짝오리)', '카톡방': '#택12.7 김상사 케이블타이 5', '시트ID': 'K1', '폼ID': 'FK', '폼 링크': 'https://forms.gle/KKK', '요청ID': 'cab-9', '목표인원': 5, '인원': 0, '진행 상태': '진행예정', '택대': 'Y' }),
    run(7, 7, 2), run(6, 7, 5, o.got6), run(5, 7, 2, o.got5), run(4, 4, 2, 2)]);
  const PH = G('PLAN_HEAD');
  env.__ss.sheets['일정'] = new H.Sheet('일정', [PH.slice()].concat([[5, 2], [6, 5], [7, 2]].map(([k, n]) => ['n7llc331-' + k, '실 실버반석 전기면도기', k, new Date(2026, 11, 7), '#12.7 실 실버반석 전기면도기' + n, '#12.7 실 실버반석 전기면도기' + n + ' (뽀짝오리)', n, '[]', '생성됨', '{}'])));
  const ob = G('outboxSheet_()');
  ob.appendRow(['m6', new Date(2026, 11, 4), '방 공지', '#12.7 실 실버반석 전기면도기5', BODY, '대기']);
  ob.appendRow(['m7', new Date(2026, 11, 4), '방 공지', '#12.7 실 실버반석 전기면도기2', BODY, '대기']);
  ob.appendRow(['mk', new Date(2026, 11, 4), '방 공지', '#택12.7 김상사 케이블타이 5', 'KABLE https://forms.gle/KKK', '대기']);
  G("globalThis.__FILES = []; globalThis.__PR = []; renameRunFiles_ = function (r, a, b) { __FILES.push(a + '→' + b); return []; }; payRename_ = function (a, b) { __PR.push(a + '→' + b); };");
  return { env, G, ob };
}
const runsOf = G => { const R = G('readRuns_()'), b = G('bareTitle_'); const by = id => R.filter(r => r['요청ID'] === id)[0]; return { by, b }; };
const obRows = ob => ob.rows.slice(1).filter(x => x[0]);
const notices = (ob, room) => obRows(ob).filter(x => x[2] === '방 공지' && x[3] === room);
try {
  at(12, 4, 7);
  const { env, G, ob } = setup();
  let err = ''; try { G('svbWk2_()'); } catch (e) { err = String(e.stack || e); }
  ok(!err, '오류 ' + err);
  ok(/^✓ /.test(env.__props.get('SVBWK2') || ''), '결과 ' + env.__props.get('SVBWK2'));
  const { by, b } = runsOf(G), k5 = by('n7llc331-5'), k6 = by('n7llc331-6'), k7 = by('n7llc331-7');
  ok(k5['진행일'].getDate() === 5 && b(k5['명단 제목']) === '#12.5 실 실버반석 전기면도기2' && k5['카톡방'] === '#12.5 실 실버반석 전기면도기2' && Number(k5['목표인원']) === 2, '5일차 12.5 ' + k5['명단 제목'] + ' ' + k5['진행일']);
  ok(k6['진행일'].getDate() === 6 && b(k6['명단 제목']) === '#12.6 실 실버반석 전기면도기5' && Number(k6['목표인원']) === 5, '6일차 12.6 ' + k6['명단 제목'] + ' ' + k6['진행일']);
  ok(k6['구매시간'] === G('SVB_GOLD') && k5['구매시간'] === SLOT && k7['구매시간'] === SLOT, '구매시간: 6일차만 골드박스 ' + k6['구매시간']);
  ok(k7['진행일'].getDate() === 7 && b(k7['명단 제목']) === '#12.7 실 실버반석 전기면도기2' && k7['카톡방'] === '#12.7 실 실버반석 전기면도기2', '7일차 그대로 ' + k7['명단 제목']);
  const kab = G('readRuns_()').filter(r => r['요청ID'] === 'cab-9')[0];
  ok(b(kab['명단 제목']) === '#택12.7 김상사 케이블타이 5' && kab['진행일'].getDate() === 7, '다른 의뢰 그대로');
  // 방 공지: 날마다 하나씩, 6일차만 첫 줄 골드박스, 나머지 글은 그대로
  const n5 = notices(ob, '#12.5 실 실버반석 전기면도기2'), n6 = notices(ob, '#12.6 실 실버반석 전기면도기5'), n7 = notices(ob, '#12.7 실 실버반석 전기면도기2');
  ok(n5.length === 1 && n5[0][4] === BODY, '12.5 방 공지 하나·글 그대로 ' + n5.length);
  ok(n7.length === 1 && n7[0][4] === BODY && n7[0][5] === '대기', '12.7 방 공지 다시 하나 ' + n7.length);
  ok(n6.length === 1 && n6[0][4] === G('SVB_GOLD') + BODY.slice(SLOT.length), '12.6 방 공지 첫 줄만 골드박스 ' + (n6[0] && n6[0][4].split('\n')[0]));
  ok(notices(ob, '#12.7 실 실버반석 전기면도기5').length === 0, '옛 12.7 5 방 공지 없음');
  ok(notices(ob, '#택12.7 김상사 케이블타이 5').length === 1 && notices(ob, '#택12.7 김상사 케이블타이 5')[0][4] === 'KABLE https://forms.gle/KKK', '다른 방 공지 그대로');
  // 보낼 날짜: 셋 다 금요일 12/4 (토·일·월 진행의 전 진행일)
  [n5, n6, n7].forEach((n, i) => ok(n[0] && n[0][1] instanceof Date && n[0][1].getMonth() === 11 && n[0][1].getDate() === 4, '보낼 날짜 12/4 ' + i + ' ' + (n[0] && n[0][1])));
  // 할 일: 자동 [방제 바뀜] 대신 정확한 글 하나
  const todo = obRows(ob).filter(x => x[2] === '할 일');
  ok(todo.length === 1 && /^\[실버반석 전기면도기 의뢰서대로 날짜 고침\]/.test(todo[0][4]) && /#12\.5 실 실버반석 전기면도기2 — 12\/5\(토\) 2명/.test(todo[0][4]) && /#12\.6 실 실버반석 전기면도기5 — 12\/6\(일\) 5명, 오후 3시부터 골드박스/.test(todo[0][4]) && /#12\.7 실 실버반석 전기면도기2 — 12\/7\(월\) 2명 그대로/.test(todo[0][4]), '할 일 하나 ' + todo.map(x => x[4].split('\n')[0]).join(' / '));
  ok(!G('globalThis.__NO_RENAME_TODO') && !G('globalThis.__NO_FILE_RENAME'), '표시 되돌림');
  // 명단 시트·폼 이름은 안 바꿈, 월급시트 줄 이름은 바꿈
  ok(JSON.stringify(G('__FILES')) === '[]', '파일 이름 안 바꿈 ' + JSON.stringify(G('__FILES')));
  ok(JSON.stringify(G('__PR')) === JSON.stringify(['#12.7 실 실버반석 전기면도기5→#12.6 실 실버반석 전기면도기5', '#12.7 실 실버반석 전기면도기2→#12.5 실 실버반석 전기면도기2']), '월급시트 이름 ' + JSON.stringify(G('__PR')));
  // 일정 탭 생성됨 줄도 같은 날짜·방제
  const P = env.__ss.sheets['일정'].rows.slice(1).map(x => x[0] + ':' + x[3].getDate() + ':' + x[4]);
  ok(JSON.stringify(P) === JSON.stringify(['n7llc331-5:5:#12.5 실 실버반석 전기면도기2', 'n7llc331-6:6:#12.6 실 실버반석 전기면도기5', 'n7llc331-7:7:#12.7 실 실버반석 전기면도기2']), '일정 탭 ' + JSON.stringify(P));
  // 한 번만
  const once = env.__props.get('SVBWK2'), nOb = obRows(ob).length; G('svbWk2_()');
  ok(env.__props.get('SVBWK2') === once && obRows(ob).length === nOb, '한 번만');
  // 6일차 골드박스: 오후 3시 시작이라 아침 8:20에 '구매 끝'으로 안 봄, 7일차는 8:20 뒤 끝. 월급시트 진행시간은 '시간지정', 폼 설명엔 구매 시간 줄 없음
  at(12, 6, 10); ok(G("pastEnd_(readRuns_().filter(function (y) { return y['요청ID'] === 'n7llc331-6'; })[0])") === false, '12/6 10시 골드박스 진행은 안 끝남');
  at(12, 7, 9); ok(G("pastEnd_(readRuns_().filter(function (y) { return y['요청ID'] === 'n7llc331-7'; })[0])") === true, '12/7 9시 자정 진행은 끝남');
  ok(G('payTime_(SVB_GOLD)') === '시간지정' && G('isSlotLine_(SVB_GOLD)') === true && G("formDesc_(SVB_GOLD + '\\n가격')") === '가격', '시간지정·구매 시간 줄로 봄');
} finally { Date.now = RN; }
// 응답이 이미 있으면·그날이 이미 됐으면 안 옮김
try {
  at(12, 4, 7);
  const a = setup({ got5: 1 }); a.G('svbWk2_()');
  ok(/실패\(이미 응답 있음\)/.test(a.env.__props.get('SVBWK2') || '') && runsOf(a.G).by('n7llc331-5')['진행일'].getDate() === 7 && runsOf(a.G).by('n7llc331-6')['진행일'].getDate() === 7, '응답 있으면 안 옮김 ' + a.env.__props.get('SVBWK2'));
  at(12, 5, 1);
  const c = setup(); c.G('svbWk2_()');
  ok(/실패\(그날이 이미 됨\)/.test(c.env.__props.get('SVBWK2') || '') && runsOf(c.G).by('n7llc331-5')['진행일'].getDate() === 7 && notices(c.ob, '#12.7 실 실버반석 전기면도기2').length === 1, '12/5가 되면 안 옮김 ' + c.env.__props.get('SVBWK2'));
  // 실패는 세 번까지만
  c.G('svbWk2_()'); c.G('svbWk2_()'); const s3 = c.env.__props.get('SVBWK2'); c.G('svbWk2_()');
  ok((s3.match(/실패/g) || []).length === 3 && c.env.__props.get('SVBWK2') === s3, '실패 세 번까지 ' + s3);
} finally { Date.now = RN; }
// renameTodo_: 표시가 없으면 예전처럼 [방제 바뀜] 할 일
{
  const { G, ob } = setup();
  G("renameTodo_({}, '#12.7 가 2', '#12.5 가 2')");
  ok(obRows(ob).some(x => x[2] === '할 일' && /^\[방제 바뀜\] #12\.7 가 2 → #12\.5 가 2/.test(x[4])), '표시 없으면 [방제 바뀜] 그대로');
}
// svbWk2b_: 지난 날짜로 들어간 그 할 일만 오늘로 (다른 할 일·보낸 것은 그대로, 한 번만)
{
  const { env, G, ob } = setup();
  const old = new Date(2026, 11, 1), t0 = G('today_()');
  ob.appendRow(['h1', old, '할 일', '내 할 일', '[실버반석 전기면도기 의뢰서대로 날짜 고침] 의뢰서: 12.1~12.7', '대기']);
  ob.appendRow(['h2', old, '할 일', '내 할 일', '[결제금액 확인] #12.1 다른 상품', '대기']);
  ob.appendRow(['h3', old, '할 일', '내 할 일', '[실버반석 전기면도기 의뢰서대로 날짜 고침] 보낸 것', '보냄']);
  const fut = new Date(t0.getTime() + 3 * 86400000); ob.appendRow(['h4', fut, '할 일', '내 할 일', '[실버반석 전기면도기 의뢰서대로 날짜 고침] 앞날', '대기']);
  let err = ''; try { G('svbWk2b_()'); } catch (e) { err = String(e.stack || e); }
  const by = id => obRows(ob).filter(x => x[0] === id)[0];
  ok(!err && by('h1')[1].getTime() === t0.getTime() && by('h2')[1].getTime() === old.getTime() && by('h3')[1].getTime() === old.getTime(), '그 할 일만 오늘로 ' + err + ' ' + by('h1')[1]);
  ok(by('h4')[1].getTime() === fut.getTime(), '앞날은 그대로');
  ok(/^✓ .* 1개$/.test(env.__props.get('SVBWK2B') || ''), '결과 ' + env.__props.get('SVBWK2B'));
  by('h1')[1] = old; G('svbWk2b_()'); ok(by('h1')[1].getTime() === old.getTime(), '한 번만');
}
// 보낼메시지 날짜 맞추기(redateOutbox_)가 다시 계산해도 그 할 일은 오늘 (글 첫 날짜 12.1이 아니라)
{
  const { G } = setup();
  const sd = G('sendDate_')('내 할 일', '[실버반석 전기면도기 의뢰서대로 날짜 고침] 의뢰서: 12.1~12.7 매일 하루 2개', '할 일'), t0 = G('today_()');
  ok(sd.getTime() === t0.getTime(), '그 할 일 보낼 날짜 = 오늘 ' + sd);
  const sd2 = G('sendDate_')('내 할 일', '[결제금액 확인] #12.30 다른 상품5', '할 일');
  ok(sd2.getDate() === 30, '다른 할 일은 글 날짜 그대로 ' + sd2);
}
console.log(fails.length ? 'XX 실버반석 전기면도기 의뢰서대로 날짜 시험 실패:\n- ' + fails.join('\n- ') : '✓ 실버반석 전기면도기: 12.5·12.6(골드박스 오후 3시)로 되돌림·같은 방제 공지 나눔·할 일 하나·안전장치 시험 통과');
process.exit(fails.length ? 1 : 0);
