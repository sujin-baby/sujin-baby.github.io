// 리뷰비 탭: C칸(취완)을 누르고 바로 B칸(보냄)을 누르면, C칸 처리가 보낼메시지에 아직 안 적어서 B칸이 풀리던 것 (12/8 사용자)
//  → B칸 처리에서 그 줄 C칸이 체크돼 있고 남은 취완이 그 줄 M칸 번호면 같이 보냄으로 적고 막지 않음   node chwanrace_test.js <Main.js>
const H = require('./harness'); const vm = require('vm');
const env = H.makeEnv({ main: process.argv[2], props: { OUTBOX_SORTED: '1', OUTBOX_FMT2: '1' } }); const G = k => vm.runInContext(k, env);
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
const LH = G('LIST_HEADER'), mk = o => LH.map(h => o[h] !== undefined ? o[h] : '');
env.__ss.sheets['진행목록'] = new H.Sheet('진행목록', [LH.slice(),
  mk({ '진행일': new Date(2026, 10, 30), '명단 제목': '#택11.30 줄눈펜3 (뽀짝오리)', '카톡방': '#택11.30 줄눈펜3', '시트ID': 'S1', '인원': 3 }),
  mk({ '진행일': new Date(2026, 11, 1), '명단 제목': '#택12.1 수세미 2 (뽀짝오리)', '카톡방': '#택12.1 수세미 2', '시트ID': 'S2', '인원': 2 }),
  mk({ '진행일': new Date(2026, 11, 2), '명단 제목': '#택12.2 수세미 2 (뽀짝오리)', '카톡방': '#택12.2 수세미 2', '시트ID': 'S3', '인원': 2 }),
  // 여러 날 의뢰 하나(명단 제목 같음)가 카톡방 두 개
  mk({ '진행일': new Date(2026, 11, 3), '명단 제목': '#택12.3 행주 4 (뽀짝오리)', '카톡방': '#택12.3 행주 2', '시트ID': 'S4', '인원': 2 }),
  mk({ '진행일': new Date(2026, 11, 4), '명단 제목': '#택12.3 행주 4 (뽀짝오리)', '카톡방': '#택12.4 행주 2', '시트ID': 'S4', '인원': 2 })]);
const OBH = ['ID', '보낼 날짜', '종류', '카톡방', '메시지', '보냄 체크'];
const ob = [OBH,
  ['f1', new Date(2026, 10, 30), '리뷰비 요청', '리뷰비시트', '11/30\t#택11.30 줄눈펜3\t3건\thttps://x', '대기'],
  ['c1', new Date(2026, 10, 30), '취완', '#택11.30 줄눈펜3', '취완', '대기'],
  ['f2', new Date(2026, 11, 1), '리뷰비 요청', '리뷰비시트', '12/1\t#택12.1 수세미 2\t2건\thttps://y', '대기'],
  ['c2', new Date(2026, 11, 1), '취완', '#택12.1 수세미 2', '취완', '대기'],
  ['f3', new Date(2026, 11, 2), '리뷰비 요청', '리뷰비시트', '12/2\t#택12.2 수세미 2\t2건\thttps://z', '대기'],
  ['c3', new Date(2026, 11, 2), '취완', '#택12.2 수세미 2', '취완', '대기']];
env.__ss.sheets['보낼메시지'] = new H.Sheet('보낼메시지', ob.map(r => r.slice()));
const st = () => Object.fromEntries(env.__ss.sheets['보낼메시지'].rows.slice(1).map(r => [r[0], r[5]]));
const coll = [];
G('msgViewBuild_ = function () {};');
env.__COLL = coll; G('rvSetColl_ = function (y, on) { __COLL.push(String(y[0]) + ":" + on); return 0; };');
const gi = G("MSGV_GROUPS.map(function (g) { return g.key; }).indexOf('pay')");
// 줄2: C칸 체크됨(사용자가 방금 누름), M칸 c1 — 보낼메시지 c1은 아직 대기 (C칸 처리가 안 끝남)
// 줄3: C칸 안 체크, M칸 c2 → 그대로 막음
// 줄4: C칸 체크됨인데 M칸이 비어 있음(다른 취완) → 막음
const tab = new H.Sheet('💰리뷰비 2', [['', '보냄', '취완'],
  ['f1', true, true, '', '', '', '', '', '', '', '', '', 'c1'],
  ['f2', true, false, '', '', '', '', '', '', '', '', '', 'c2'],
  ['f3', true, true, '', '', '', '', '', '', '', '', '', '']]);
let toast = '';
const ev = r => ({ range: tab.getRange(r, 2), source: { toast: t => { toast = t; } } });
let err = ''; try { G('msgViewEdit_')(ev(2), gi); } catch (e) { err = String(e.stack || e); }
ok(!err, '오류 ' + err);
ok(st().f1 === '보냄' && tab.rows[1][1] === true, 'C칸 체크된 줄은 리뷰비 보냄 됨 ' + JSON.stringify([st().f1, tab.rows[1][1]]));
ok(st().c1 === '보냄', '그 줄 취완도 보냄으로 적음 ' + st().c1);
ok(!!env.__props.get('MSGV_S_c1') && !!env.__props.get('MSGV_S_f1'), '체크 시각 둘 다');
ok(coll.indexOf('c1:true') >= 0 && coll.indexOf('f1:true') >= 0, '리뷰 취합 날짜 ' + coll.join(','));
ok(!/취완을 아직 안 보냈어요/.test(toast), '막는 알림 안 뜸 ' + toast);
toast = '';
G('msgViewEdit_')(ev(3), gi);
ok(st().f2 === '대기' && st().c2 === '대기' && tab.rows[2][1] === false, 'C칸 안 체크면 그대로 막음 ' + JSON.stringify([st().f2, st().c2, tab.rows[2][1]]));
ok(/3행은 취완을 아직 안 보냈어요/.test(toast), '알림 ' + toast);
toast = '';
G('msgViewEdit_')(ev(4), gi);
ok(st().f3 === '대기' && st().c3 === '대기' && tab.rows[3][1] === false, 'M칸에 없는 취완이 남으면 막음 ' + JSON.stringify([st().f3, st().c3, tab.rows[3][1]]));
// C칸 처리가 나중에 돌아도(이미 보냄) 그대로 보냄 — 두 번 적어도 같은 값
env.__EV = { range: tab.getRange(2, 3), source: { toast: () => {} } };
G('msgViewEdit_')(G('__EV'), gi);
ok(st().c1 === '보냄' && st().f1 === '보냄', 'C칸 처리 늦게 돌아도 그대로 ' + JSON.stringify(st()));
// 여러 방 의뢰(남은 취완 2개): 둘 다 그 줄 M칸이면 같이 보냄, 하나만 M칸이면 막음
const ob2 = [OBH,
  ['g1', new Date(2026, 11, 3), '리뷰비 요청', '리뷰비시트', '12/3\t#택12.3 행주 4\t4건\thttps://w', '대기'],
  ['d1', new Date(2026, 11, 3), '취완', '#택12.3 행주 2', '취완', '대기'],
  ['d2', new Date(2026, 11, 4), '취완', '#택12.4 행주 2', '취완', '대기']];
env.__ss.sheets['보낼메시지'] = new H.Sheet('보낼메시지', ob2.map(r => r.slice()));
env.__R = env.__ss.sheets['보낼메시지'].rows.slice(1);
ok(JSON.stringify(G('feeChwanPend_(__R[0], __R, readRuns_())')) === '["d1","d2"]', '여러 방 남은 취완 ' + JSON.stringify(G('feeChwanPend_(__R[0], __R, readRuns_())')));
const tab3 = new H.Sheet('💰리뷰비 2', [['', '보냄', '취완'], ['g1', true, true, '', '', '', '', '', '', '', '', '', 'd1']]);
G('msgViewEdit_')({ range: tab3.getRange(2, 2), source: { toast: () => {} } }, gi);
ok(st().g1 === '대기' && st().d1 === '대기' && st().d2 === '대기' && tab3.rows[1][1] === false, '하나만 M칸이면 막고 아무것도 안 적음 ' + JSON.stringify(st()));
const tab2 = new H.Sheet('💰리뷰비 2', [['', '보냄', '취완'], ['g1', true, true, '', '', '', '', '', '', '', '', '', 'd1, d2']]);
G('msgViewEdit_')({ range: tab2.getRange(2, 2), source: { toast: () => {} } }, gi);
ok(st().g1 === '보냄' && st().d1 === '보냄' && st().d2 === '보냄' && tab2.rows[1][1] === true, '둘 다 M칸이면 같이 ' + JSON.stringify(st()));
console.log(fails.length ? 'XX 취완 바로 보냄 시험 실패:\n- ' + fails.join('\n- ') : '✓ 취완 누르고 바로 보냄 시험 통과');
process.exit(fails.length ? 1 : 0);
