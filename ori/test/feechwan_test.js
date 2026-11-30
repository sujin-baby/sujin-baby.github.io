// 보낸 리뷰비 줄이라도 그 방 취완을 아직 안 보냈으면 리뷰비 탭에 남김 (11/30 사용자: 동대문청년 11.23 '취완 → 방'만 있고 날짜·진행명·건수가 없음)  node feechwan_test.js <Main.js>
const H = require('./harness'); const vm = require('vm');
const env = H.makeEnv({ main: process.argv[2], props: { OUTBOX_SORTED: '1', OUTBOX_FMT2: '1' } }); const G = k => vm.runInContext(k, env);
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
const LH = G('LIST_HEADER'), mk = o => LH.map(h => o[h] !== undefined ? o[h] : '');
const t0 = new Date(); t0.setHours(0, 0, 0, 0); const day = n => new Date(t0.getTime() + n * 86400000);
env.__ss.sheets['진행목록'] = new H.Sheet('진행목록', [LH.slice(),
  mk({ '진행일': day(-7), '명단 제목': '#택11.23동대 후리스4 (뽀짝오리)', '카톡방': '#택11.23동대 후리스4', '시트ID': 'S1', '인원': 4 }),
  mk({ '진행일': day(-10), '명단 제목': '#택11.20 끝난 3 (뽀짝오리)', '카톡방': '#택11.20 끝난 3', '시트ID': 'S2', '인원': 3 }),
  mk({ '진행일': day(-12), '명단 제목': '#택11.18 옛날 2 (뽀짝오리)', '카톡방': '#택11.18 옛날 2', '시트ID': 'S3', '인원': 2 }),
  mk({ '진행일': day(-1), '명단 제목': '#택11.29 새것 5 (뽀짝오리)', '카톡방': '#택11.29 새것 5', '시트ID': 'S4', '인원': 5 })]);
const rows = [
  ['f1', day(-7), '리뷰비 요청', '리뷰비시트', '11/23\t#택11.23동대 후리스4\t4건\thttps://x', '보냄'],   // 사흘 넘게 전에 보냄
  ['c1', day(-7), '취완', '#택11.23동대 후리스4', '취완', '대기'],                                    // 취완은 아직
  ['f2', day(-10), '리뷰비 요청', '리뷰비시트', '11/20\t#택11.20 끝난 3\t3건\thttps://y', '보냄'],
  ['c2', day(-10), '취완', '#택11.20 끝난 3', '취완', '보냄'],                                        // 둘 다 보냄 → 안 보임
  ['f3', day(-12), '리뷰비 요청', '리뷰비시트', '11/18\t#택11.18 옛날 2\t2건\thttps://z', '보냄'],    // 취완 글 없음 → 안 보임
  ['f4', day(-1), '리뷰비 요청', '리뷰비시트', '11/29\t#택11.29 새것 5\t5건\thttps://w', '대기'],
  ['c4', day(-1), '취완', '#택11.29 새것 5', '취완', '대기']];
env.__ROWS = rows;
// 서버 chwanOf와 같은 규칙 (그 의뢰 방들의 안 보낸 취완 전부, 다 보냈으면 마지막 것 sent)
G("globalThis.__CH = function (x) { if (!/^(리뷰비 요청|페이백 요청)$/.test(String(x[2]))) return null; const rooms = rvCollRunsOf_(x, readRuns_()).map(function (r) { return String(r['카톡방']); }); const cs = __ROWS.filter(function (y) { return y[2] === '취완' && rooms.indexOf(String(y[3])) >= 0; }); const pend = cs.filter(function (y) { return msgvPending_(y[5]); }), use = pend.length ? pend : cs.slice(-1); return use.length ? { id: String(use[0][0]), ids: use.map(function (y) { return String(y[0]); }), sent: !pend.length } : null; };");
const m = G('msgViewModel_')(rows, {}, null, null, G('__CH'));
const gp = G("MSGV_GROUPS.map(function (g) { return g.key; }).indexOf('pay')");
const L = m.groups[gp].lines.filter(l => l.type === 'msg'), ids = L.map(l => l.id);
const f1 = L.find(l => l.id === 'f1');
ok(f1 && f1.sent && f1.fee && f1.chwan && f1.chwan.id === 'c1' && !f1.chwan.sent, '보낸 리뷰비 줄이 취완 체크칸과 같이 남음 ' + JSON.stringify(f1 && [f1.sent, f1.chwan]));
ok(f1 && f1.fee && String(f1.fee[1]).indexOf('동대') >= 0, '진행명 칸 ' + JSON.stringify(f1 && f1.fee));
ok(ids.indexOf('c1') < 0, "'취완 → 방' 따로 한 줄은 없음 " + JSON.stringify(ids));
ok(ids.indexOf('f2') < 0 && ids.indexOf('c2') < 0, '둘 다 보낸 건 안 보임 ' + JSON.stringify(ids));
ok(ids.indexOf('f3') < 0, '취완 글 없는 옛 리뷰비는 안 보임 ' + JSON.stringify(ids));
ok(ids.indexOf('f4') >= 0 && ids.indexOf('c4') < 0, '안 보낸 리뷰비는 그대로(취완은 C칸) ' + JSON.stringify(ids));
console.log(fails.length ? 'XX 리뷰비 줄 취완 남김 시험 실패:\n- ' + fails.join('\n- ') : '✓ 보낸 리뷰비 줄도 취완이 남았으면 리뷰비 탭에 시험 통과');
process.exit(fails.length ? 1 : 0);
