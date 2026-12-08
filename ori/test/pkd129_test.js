// (12/8 한 번) 실 피커드 쁘띠스카프 12.9 2명 → 1명(방제 '…2' 그대로, 목표만 + TARGET_KEEP), 12.10 일정 1명 → 2명  node pkd129_test.js <Main.js>
const H = require('./harness'); const vm = require('vm');
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
const RN = Date.now;
const T9 = '#12.9 실 가짜상점 피커드 쁘띠스카프 2', T8 = '#12.8 실 가짜상점 피커드 쁘띠스카프 2';
function setup(o) {
  o = o || {};
  const [y, m, d] = o.day || [2026, 12, 8];
  Date.now = () => new Date(y, m - 1, d, 14, 0).getTime();
  const env = H.makeEnv({ main: process.argv[2], props: Object.assign({ OUTBOX_SORTED: '1', OUTBOX_FMT2: '1' }, o.props || {}) });
  env.Date = new Proxy(Date, { construct: (T, a) => a.length ? new T(...a) : new T(Date.now()) });
  const G = k => vm.runInContext(k, env);
  const LH = G('LIST_HEADER'), mk = x => LH.map(h => x[h] !== undefined ? x[h] : '');
  const rows = [LH.slice(),
    mk({ '진행일': new Date(2026, 11, 9), '명단 제목': T9 + ' (뽀짝오리)', '카톡방': T9, '시트ID': 'P1', '요청ID': 'o7oayzhg-2', '목표인원': 2, '인원': o.got9 || 0, '총건수': 5, '진행 상태': '진행예정', '일차': 2, '캠페인': '실 가짜상점 피커드 쁘띠스카프' }),
    mk({ '진행일': new Date(2026, 11, 8), '명단 제목': T8 + ' (뽀짝오리)', '카톡방': T8, '시트ID': 'P1', '요청ID': 'o7oayzhg', '목표인원': 2, '인원': 2, '총건수': 5, '진행 상태': '진행중', '일차': 1, '캠페인': '실 가짜상점 피커드 쁘띠스카프', '마감 시각': new Date(2026, 11, 8, 1, 24) })];
  if (o.run10) rows.push(mk({ '진행일': new Date(2026, 11, 10), '명단 제목': '#12.10 실 가짜상점 피커드 쁘띠스카프 1 (뽀짝오리)', '카톡방': '#12.10 실 가짜상점 피커드 쁘띠스카프 1', '시트ID': 'P1', '요청ID': 'o7oayzhg-3', '목표인원': 1, '인원': 0, '총건수': 5, '진행 상태': '진행예정', '일차': 3 }));
  env.__ss.sheets['진행목록'] = new H.Sheet('진행목록', rows);
  const PH = G('PLAN_HEAD');
  env.__ss.sheets['일정'] = new H.Sheet('일정', [PH.slice(),
    ['o7oayzhg-2', '실 가짜상점 피커드 쁘띠스카프', 2, new Date(2026, 11, 9), T9, T9 + ' (뽀짝오리)', 2, '[[2,[2]]]', '생성됨', '{}'],
    ['o7oayzhg-3', '실 가짜상점 피커드 쁘띠스카프', 3, new Date(2026, 11, 10), '#12.10 실 가짜상점 피커드 쁘띠스카프 1', '#12.10 실 가짜상점 피커드 쁘띠스카프 1 (뽀짝오리)', 1, o.cnt10 || '[[1,[],"텍스트리뷰",null]]', o.run10 ? '생성됨' : '대기', '{}'],
    ['other-2', '다른 상품', 2, new Date(2026, 11, 10), '#12.10 다른 상품1', '#12.10 다른 상품1 (뽀짝오리)', 1, '[[1,[1]]]', '대기', '{}']]);
  G("renameRunFiles_ = function () { return []; }; updatePay_ = function () {}; payRename_ = function () {};");
  return { env, G };
}
try {
  // 1) 바꿈
  {
    const { env, G } = setup();
    let e = ''; try { G('pkd129_()'); } catch (x) { e = String(x.stack || x); }
    ok(!e, '오류 ' + e);
    const r9 = () => G("readRuns_().filter(function (y) { return y['요청ID'] === 'o7oayzhg-2'; })[0]");
    ok(Number(r9()['목표인원']) === 1, '12.9 목표 1 ' + r9()['목표인원']);
    ok(r9()['명단 제목'] === T9 + ' (뽀짝오리)' && r9()['카톡방'] === T9, '12.9 방제 그대로 ' + r9()['명단 제목']);
    ok(env.__props.get('TARGET_KEEP') === '["o7oayzhg-2"]', 'TARGET_KEEP ' + env.__props.get('TARGET_KEEP'));
    const P = env.__ss.sheets['일정'].rows.slice(1);
    ok(P[1][4] === '#12.10 실 가짜상점 피커드 쁘띠스카프 2' && P[1][5] === '#12.10 실 가짜상점 피커드 쁘띠스카프 2 (뽀짝오리)' && P[1][6] === 2 && P[1][7] === '[[2,[],"텍스트리뷰",null]]' && P[1][8] === '대기', '12.10 일정 2명 ' + JSON.stringify(P[1]));
    ok(JSON.stringify(P[0]) === JSON.stringify(['o7oayzhg-2', '실 가짜상점 피커드 쁘띠스카프', 2, new Date(2026, 11, 9), T9, T9 + ' (뽀짝오리)', 2, '[[2,[2]]]', '생성됨', '{}']) && P[2][6] === 1 && P[2][4] === '#12.10 다른 상품1', '다른 줄 그대로');
    ok(/^✓ .*12\.9 목표 2→1 \(방제 .*쁘띠스카프 2 그대로\).*12\.10 .*쁘띠스카프 2 2명/.test(env.__props.get('PKD129') || ''), '기록 ' + env.__props.get('PKD129'));
    // 진행목록 정리(방제 끝 숫자 = 목표)를 돌려도 1 그대로
    G('globalThis.__TKEEP = null'); try { G('normalizeRuns_()'); } catch (x) {}
    ok(Number(r9()['목표인원']) === 1, '정리 뒤에도 목표 1 ' + r9()['목표인원']);
    ok(Number(G("readRuns_().filter(function (y) { return y['요청ID'] === 'o7oayzhg'; })[0]")['목표인원']) === 2, '12.8은 그대로 2');
    // 새벽 점검: 방제 숫자≠목표 알림 안 뜸
    const sc = JSON.stringify(G('selfCheck_(readRuns_(), today_().getTime())'));
    ok(!/쁘띠스카프/.test(sc), '새벽 점검 안 알림 ' + sc);
    // 방제 바꿈(날짜 옮김 등)이 있어도 목표를 방제 숫자로 안 되돌림
    G("renameRun_(readRuns_().filter(function (y) { return y['요청ID'] === 'o7oayzhg-2'; })[0], '#12.9 실 가짜상점 피커드 쁘띠스카프 3', '시험')");
    ok(/쁘띠스카프 3 \(뽀짝오리\)$/.test(r9()['명단 제목']), '시험용 방제 바꿈 됨 ' + r9()['명단 제목']);
    ok(Number(r9()['목표인원']) === 1, '방제 바꿈 뒤에도 목표 1 ' + r9()['목표인원']);
    // 두 번 돌려도 그대로
    G('pkd129_()');
    ok(Number(r9()['목표인원']) === 1 && env.__ss.sheets['일정'].rows[2][6] === 2, '두 번째는 안 함');
  }
  // 2) TARGET_KEEP이 없으면 정리가 방제 숫자로 되돌림 (지키는 게 필요하다는 확인) · 새벽 점검도 알림
  {
    const { G } = setup();
    G("setRun_(readRuns_().filter(function (y) { return y['요청ID'] === 'o7oayzhg-2'; })[0].row, '목표인원', 1)");
    const sc = JSON.stringify(G('selfCheck_(readRuns_(), today_().getTime())'));
    ok(/쁘띠스카프 2 \(목표인원 1\)/.test(sc), 'KEEP 없으면 새벽 점검이 알림 ' + sc);
    try { G('normalizeRuns_()'); } catch (x) {}
    ok(Number(G("readRuns_().filter(function (y) { return y['요청ID'] === 'o7oayzhg-2'; })[0]")['목표인원']) === 2, 'KEEP 없으면 2로 되돌아감(대조)');
  }
  // 3) 12.10 진행이 이미 만들어졌으면 이름 그대로 목표만 2 + KEEP
  {
    const { env, G } = setup({ run10: 1 });
    G('pkd129_()');
    const r10 = G("readRuns_().filter(function (y) { return y['요청ID'] === 'o7oayzhg-3'; })[0]");
    ok(Number(r10['목표인원']) === 2 && /쁘띠스카프 1 \(뽀짝오리\)$/.test(r10['명단 제목']), '12.10 진행 목표 2·방제 그대로 ' + r10['목표인원'] + ' ' + r10['명단 제목']);
    ok(env.__props.get('TARGET_KEEP') === '["o7oayzhg-2","o7oayzhg-3"]', 'KEEP 둘 ' + env.__props.get('TARGET_KEEP'));
    ok(env.__ss.sheets['일정'].rows[2][4] === '#12.10 실 가짜상점 피커드 쁘띠스카프 1', '만들어진 일정 줄은 안 건드림');
  }
  // 3-2) 옵션 인원이 하나([1])면 [2]로
  {
    const { env, G } = setup({ cnt10: '[[1,[1]]]' });
    G('pkd129_()');
    ok(env.__ss.sheets['일정'].rows[2][7] === '[[2,[2]]]' && env.__ss.sheets['일정'].rows[2][6] === 2, '옵션 하나 ' + env.__ss.sheets['일정'].rows[2][7]);
  }
  // 3-3) 실제처럼 앞에서 한 번 실패(옛 코드) 기록이 있어도 다시 해서 됨
  {
    const { env, G } = setup({ props: { PKD129: '실패(12.10 일정 상품·옵션 인원이 예상과 다름 ([[1,[],"텍스트리뷰",null]]))' } });
    G('pkd129_()');
    ok(/^✓ /.test(env.__props.get('PKD129') || '') && env.__ss.sheets['일정'].rows[2][6] === 2, '한 번 실패 뒤 다시 됨 ' + env.__props.get('PKD129'));
  }
  // 5) (12/8 사용자 '방제끝숫자도1로바꿔야지') pkd129b_: 방제 끝 숫자도 1, 명단 시트 파일 이름 그대로, KEEP 뺌, 카톡방 이름 할 일
  {
    const { env, G } = setup();
    const OBH = ['ID', '보낼 날짜', '종류', '카톡방', '메시지', '보냄 체크'];
    env.__ss.sheets['보낼메시지'] = new H.Sheet('보낼메시지', [OBH, ['n9', new Date(2026, 11, 8), '방 공지', T9, '공지 https://forms.gle/x', '대기'], ['n8', new Date(2026, 11, 8), '방 공지', T8, '공지8', '대기']]);
    const files = []; env.__FILES = files; G("renameRunFiles_ = function () { __FILES.push([].slice.call(arguments).join('|')); return []; };");
    G('pkd129b_()');
    ok(!env.__props.get('PKD129B'), 'pkd129_ 전에는 안 함 ' + env.__props.get('PKD129B'));
    G('pkd129_()'); G('pkd129b_()');
    const r9 = () => G("readRuns_().filter(function (y) { return y['요청ID'] === 'o7oayzhg-2'; })[0]");
    const T1 = '#12.9 실 가짜상점 피커드 쁘띠스카프 1';
    ok(r9()['명단 제목'] === T1 + ' (뽀짝오리)' && r9()['카톡방'] === T1 && Number(r9()['목표인원']) === 1, '방제 1·목표 1 ' + r9()['명단 제목'] + ' / ' + r9()['카톡방'] + ' / ' + r9()['목표인원']);
    ok(!files.length, '명단 시트·폼 파일 이름 안 바꿈 ' + files.join(','));
    ok(!env.__props.get('TARGET_KEEP'), 'KEEP 뺌 ' + env.__props.get('TARGET_KEEP'));
    const ob = env.__ss.sheets['보낼메시지'].rows.slice(1);
    ok(ob.some(r => r[0] === 'n9' && r[3] === T1) && ob.some(r => r[0] === 'n8' && r[3] === T8), '대기 방 공지 방 이름 1로 (12.8은 그대로) ' + JSON.stringify(ob.map(r => r[3])));
    ok(ob.some(r => /^\[방제 바뀜\] #12\.9 실 가짜상점 피커드 쁘띠스카프 2 → #12\.9 실 가짜상점 피커드 쁘띠스카프 1\n1\. 카톡방 이름을/.test(String(r[4]))), '카톡방 이름 바꾸기 할 일');
    ok(/^✓ .*쁘띠스카프 2 → .*쁘띠스카프 1 · 목표 1/.test(env.__props.get('PKD129B') || ''), '기록 ' + env.__props.get('PKD129B'));
    G('globalThis.__TKEEP = null'); try { G('normalizeRuns_()'); } catch (x) {}
    ok(Number(r9()['목표인원']) === 1, '정리 뒤에도 1');
    ok(!/쁘띠스카프/.test(JSON.stringify(G('selfCheck_(readRuns_(), today_().getTime())'))), '새벽 점검 안 알림');
    const n = env.__ss.sheets['보낼메시지'].rows.length; G('pkd129b_()');
    ok(env.__ss.sheets['보낼메시지'].rows.length === n, '두 번째는 안 함');
    // 12.9에 응답 2명이면 안 바꿈
    const b = setup(); b.G('pkd129_()'); b.G("setRun_(readRuns_().filter(function (y) { return y['요청ID'] === 'o7oayzhg-2'; })[0].row, '인원', 2)"); b.G('pkd129b_()');
    ok(/실패\(12\.9 응답 2/.test(b.env.__props.get('PKD129B') || ''), '응답 2명이면 안 함 ' + b.env.__props.get('PKD129B'));
  }
  // 4) 안 바꾸는 경우: 12.9 응답 2명 · 12.9 지남 · 12.10 옵션 인원이 여러 개
  {
    const a = setup({ got9: 2 }); a.G('pkd129_()');
    ok(/실패\(12\.9 응답 2명\)/.test(a.env.__props.get('PKD129') || '') && !a.env.__props.get('TARGET_KEEP'), '응답 2명이면 안 함 ' + a.env.__props.get('PKD129'));
    const b = setup({ day: [2026, 12, 10] }); b.G('pkd129_()');
    ok(/실패\(12\.9가 지남\)/.test(b.env.__props.get('PKD129') || ''), '지나면 안 함 ' + b.env.__props.get('PKD129'));
    const c = setup({ cnt10: '[[1,[1,0]]]' }); c.G('pkd129_()');
    ok(/실패\(12\.10 일정 상품·옵션 인원이 예상과 다름/.test(c.env.__props.get('PKD129') || '') && !c.env.__props.get('TARGET_KEEP') && Number(c.G("readRuns_()[0]")['목표인원']) === 2, '옵션 여러 개면 아무것도 안 바꿈 ' + c.env.__props.get('PKD129'));
    c.G('pkd129_()'); c.G('pkd129_()'); c.G('pkd129_()');
    ok(((c.env.__props.get('PKD129') || '').match(/실패/g) || []).length === 3, '세 번 실패하면 멈춤');
  }
} finally { Date.now = RN; }
console.log(fails.length ? 'XX 피커드 12.9 1명·12.10 2명 시험 실패:\n- ' + fails.join('\n- ') : '✓ 피커드 쁘띠스카프 12.9 1명·12.10 2명 시험 통과');
process.exit(fails.length ? 1 : 0);
