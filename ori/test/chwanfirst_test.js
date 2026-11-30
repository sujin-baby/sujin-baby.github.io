// 취완 전에 리뷰비·페이백 보냄 못 누르게 (11/30 사용자: 동대문청년 11.23 리뷰비를 취완 전에 잘못 눌러 리뷰비 시트에 안 들어감)  node chwanfirst_test.js <Main.js>
const H = require('./harness'); const vm = require('vm');
const env = H.makeEnv({ main: process.argv[2], props: { OUTBOX_SORTED: '1', OUTBOX_FMT2: '1' } }); const G = k => vm.runInContext(k, env);
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
const LH = G('LIST_HEADER'), mk = o => LH.map(h => o[h] !== undefined ? o[h] : '');
env.__ss.sheets['진행목록'] = new H.Sheet('진행목록', [LH.slice(),
  mk({ '진행일': new Date(2026, 10, 23), '명단 제목': '#택11.23동대 후리스4 (뽀짝오리)', '카톡방': '#택11.23동대 후리스4', '시트ID': 'S1', '인원': 4 }),
  mk({ '진행일': new Date(2026, 10, 24), '명단 제목': '#택11.24 귤 2 (뽀짝오리)', '카톡방': '#택11.24 귤 2', '시트ID': 'S2', '인원': 2 })]);
const OBH = ['ID', '보낼 날짜', '종류', '카톡방', '메시지', '보냄 체크'];
const ob = [OBH,
  ['f1', new Date(2026, 10, 23), '리뷰비 요청', '리뷰비시트', '11/23\t#택11.23동대 후리스4\t4건\thttps://x', '대기'],
  ['c1', new Date(2026, 10, 23), '취완', '#택11.23동대 후리스4', '취완', '대기'],
  ['f2', new Date(2026, 10, 24), '리뷰비 요청', '리뷰비시트', '11/24\t#택11.24 귤 2\t2건\thttps://y', '대기'],
  ['c2', new Date(2026, 10, 24), '취완', '#택11.24 귤 2', '취완', '보냄'],
  ['n1', new Date(2026, 10, 24), '방 공지', '#택11.24 귤 2', '공지', '대기']];
env.__ss.sheets['보낼메시지'] = new H.Sheet('보낼메시지', ob.map(r => r.slice()));
const st = () => Object.fromEntries(env.__ss.sheets['보낼메시지'].rows.slice(1).map(r => [r[0], r[5]]));
// 1) 그 방 안 보낸 취완
const rows = env.__ss.sheets['보낼메시지'].rows.slice(1); env.__R = rows;
ok(JSON.stringify(G('feeChwanPend_(__R[0], __R, readRuns_())')) === '["c1"]', '취완 아직 → c1');
ok(JSON.stringify(G('feeChwanPend_(__R[2], __R, readRuns_())')) === '[]', '취완 보냄 → 없음');
ok(JSON.stringify(G('feeChwanPend_(__R[4], __R, readRuns_())')) === '[]', '리뷰비·페이백 아닌 건 상관없음');
// 2) 리뷰비 탭 B칸 체크: 취완 아직이면 되돌림, 보냈으면 보냄
G('msgViewBuild_ = function () {}; rvSetColl_ = function () { return 0; };');
const gi = G("MSGV_GROUPS.map(function (g) { return g.key; }).indexOf('pay')");
const tab = new H.Sheet('💰리뷰비 2', [['', '보냄', '취완'], ['f1', true, false, '', '', '', '', '', '', '', '', '', 'c1'], ['f2', true, true, '', '', '', '', '', '', '', '', '', 'c2']]);
let toast = '';
env.__EV = { range: tab.getRange(2, 2), source: { toast: t => { toast = t; } } };
let err = ''; try { G('msgViewEdit_')(G('__EV'), gi); } catch (e) { err = String(e.stack || e); }
ok(!err, '오류 ' + err);
ok(st().f1 === '대기' && tab.rows[1][1] === false, '취완 전 리뷰비 보냄 막음 ' + JSON.stringify([st().f1, tab.rows[1][1]]));
ok(/취완을 아직 안 보냈어요/.test(toast), '알림 ' + toast);
env.__EV = { range: tab.getRange(3, 2), source: { toast: t => { toast = t; } } };
G('msgViewEdit_')(G('__EV'), gi);
ok(st().f2 === '보냄', '취완 보낸 방은 리뷰비 보냄 됨 ' + st().f2);
// 3) 진행 도우미 보냄 버튼(서버): 취완 아직이면 false
ok(G("markMsgSide_('f1', '보냄')") === false && st().f1 === '대기', '페이지 보냄도 막음');
let pe = ''; try { G("markSentFromPage(CONFIG.KEY, 'f1')"); } catch (e) { pe = String(e.message || e); }
ok(/취완을 아직 안 보냈어요/.test(pe), '페이지에 알림 ' + pe);
G("markMsgSide_('c1', '보냄')");
G("markMsgSide_('f1', '보냄')");
ok(st().c1 === '보냄' && st().f1 === '보냄', '취완 보낸 뒤엔 리뷰비 보냄 됨 ' + JSON.stringify(st()));
// 4) 화면: 이 화면에서 그 방 취완을 보내야 리뷰비 보냄 버튼이 됨
const src = require('fs').readFileSync(process.argv[2], 'utf8');
ok(/x\.chwanIds && x\.chwanIds\.some\(function \(id\) \{ return !TODO_SENT\[id\]; \}\)/.test(src) && /TODO_SENT\[x\.id\] = 1/.test(src), '화면 취완 먼저');
// 5) 한 번 고치기: 동대문청년 11.23 리뷰비 보냄 → 대기, 체크 시각 기록
const ob2 = [OBH, ['m1', new Date(2026, 10, 23), '리뷰비 요청', '리뷰비시트', '11/23\t#택11.23동대문청년 롱패딩후리스4\t4건\thttps://x', '보냄'],
  ['m2', new Date(2026, 10, 24), '리뷰비 요청', '리뷰비시트', '11/24\t#택11.24동대문청년 롱패딩후리스4\t4건\thttps://x', '보냄']];
env.__ss.sheets['보낼메시지'] = new H.Sheet('보낼메시지', ob2.map(r => r.slice()));
env.__props.set('MSGV_S_m1', String(new Date(2026, 10, 26, 14, 5).getTime()));
G('ddmFee1_()');
ok(st().m1 === '대기' && st().m2 === '보냄', '11.23만 대기로 ' + JSON.stringify(st()));
ok(/^✓ .*m1 보냄 체크 11-26 14:05/.test(env.__props.get('DDMFEE1') || ''), '체크 시각 기록 ' + env.__props.get('DDMFEE1'));
ok(!env.__props.get('MSGV_S_m1'), '체크 시각 표시 지움');
console.log(fails.length ? 'XX 취완 먼저 시험 실패:\n- ' + fails.join('\n- ') : '✓ 취완 전에 리뷰비 보냄 막기 시험 통과');
process.exit(fails.length ? 1 : 0);
