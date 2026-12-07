// 리뷰비 탭 주문 날짜: 리뷰비 시트(ko_KR)에 붙이면 보이는 글자가 들어가므로, 한국 시트가 날짜로 읽는 '2026. 12. 3' 모양 (요일 '.목'이 붙으면 글자 → '유효한 날짜' 빨간 표시, 12/7)  node feedate_test.js <Main.js>
const H = require('./harness'); const vm = require('vm');
const env = H.makeEnv({ main: process.argv[2], props: { OUTBOX_SORTED: '1', OUTBOX_FMT2: '1' } }); const G = k => vm.runInContext(k, env);
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
let idc = 100; H.Sheet.prototype.getSheetId = function () { return this.__id || (this.__id = ++idc); };
// 칸 서식 기록 (harness는 서식을 안 남김)
const RP = Object.getPrototypeOf(new H.Sheet('x', [['a']]).getRange(1, 1)), fmts = [];
RP.setNumberFormat = function (f) { fmts.push([this.sh.name, this.r, this.c, this.nr, this.nc, f]); return this; };
// 시트 숫자 서식 흉내: 따옴표 글자·yyyy·mm/m·dd/d·ddd (리뷰비 시트에 붙을 보이는 글자)
const render = (f, d) => f.match(/"[^"]*"|yyyy|ddd|dd|d|mm|m|./g).map(t => t[0] === '"' ? t.slice(1, -1) : t === 'yyyy' ? d.getFullYear() : t === 'ddd' ? '일월화수목금토'[d.getDay()] : t === 'dd' ? String(d.getDate()).padStart(2, '0') : t === 'd' ? d.getDate() : t === 'mm' ? String(d.getMonth() + 1).padStart(2, '0') : t === 'm' ? d.getMonth() + 1 : t).join('');
const t0 = new Date(2026, 11, 7);
env.__ss.sheets['보낼메시지'] = new H.Sheet('보낼메시지', [['ID', '보낼 날짜', '종류', '카톡방', '메시지', '보냄 체크'],
  ['f1', new Date(2026, 11, 6), '리뷰비 요청', '리뷰비시트', '11/30\t#택11.30 로이시마켓 줄눈보수펜 3\t3건\thttps://docs.google.com/spreadsheets/d/AAA/edit', '대기'],
  ['f2', new Date(2026, 11, 6), '리뷰비 요청', '리뷰비시트', '12/3\t#12.3 더호컴퍼니 목쿠션외 6\t6건\thttps://docs.google.com/spreadsheets/d/BBB/edit', '대기']]);
const LH = G('LIST_HEADER'), mk = o => LH.map(h => o[h] !== undefined ? o[h] : '');
env.__ss.sheets['진행목록'] = new H.Sheet('진행목록', [LH.slice(),
  mk({ '진행일': new Date(2026, 10, 30), '명단 제목': '#택11.30 로이시마켓 줄눈보수펜 3 (뽀짝오리)', '카톡방': '#택11.30 로이시마켓 줄눈보수펜 3', '시트ID': 'S1', '인원': 3 }),
  mk({ '진행일': new Date(2026, 11, 3), '명단 제목': '#12.3 더호컴퍼니 목쿠션외 6 (뽀짝오리)', '카톡방': '#12.3 더호컴퍼니 목쿠션외 6', '시트ID': 'S2', '인원': 6 })]);
// 1) 값은 날짜
const c1 = G('msgvFeeCells_')(env.__ss.sheets['보낼메시지'].rows[1]), c2 = G('msgvFeeCells_')(env.__ss.sheets['보낼메시지'].rows[2]);
ok(c1[0] instanceof Date && c1[0].getFullYear() === 2026 && c1[0].getMonth() === 10 && c1[0].getDate() === 30, '주문 날짜 값은 날짜 ' + c1[0]);
// 2) 보이는 글자 = 한국 시트가 날짜로 읽는 모양 (수식 줄에 보이는 '2026. 11. 30'), 요일 없음
const F = G('MSGV_FEE_DATE_FMT');
ok(render(F, c1[0]) === '2026. 11. 30' && render(F, c2[0]) === '2026. 12. 3', '보이는 글자 ' + render(F, c1[0]) + ' / ' + render(F, c2[0]));
ok(!/ddd/.test(F), '요일이 붙으면 붙여넣을 때 글자가 됨 ' + F);
// 3) 탭을 그리면 리뷰비 줄 E칸(주문 날짜)에 날짜 값과 그 서식
let err = ''; try { G('msgViewBuild_(true)'); } catch (e) { err = String(e.stack || e); }
ok(!err, '그리기 오류 ' + err);
const tab = Object.values(env.__ss.sheets).find(s => /^💰리뷰비/.test(s.name));
ok(!!tab, '리뷰비 탭 없음 ' + Object.keys(env.__ss.sheets).join(','));
if (tab) {
  const rows = tab.rows.map((r, i) => [i + 1, r]).filter(([, r]) => r[4] instanceof Date);
  ok(rows.length === 2, '날짜 값 E칸 두 줄 ' + rows.length);
  rows.forEach(([n, r]) => ok(fmts.some(x => x[0] === tab.name && x[1] === n && x[2] === 5 && x[3] === 1 && x[5] === F), n + '행 E칸 서식 ' + JSON.stringify(fmts.filter(x => x[0] === tab.name && x[1] === n))));
  ok(rows.some(([, r]) => render(F, r[4]) === '2026. 11. 30') && rows.some(([, r]) => render(F, r[4]) === '2026. 12. 3'), 'E칸 보이는 글자');
}
console.log(fails.length ? 'XX 리뷰비 탭 주문 날짜 시험 실패:\n- ' + fails.join('\n- ') : "✓ 리뷰비 탭 주문 날짜: 값은 날짜·보이는 글자 '2026. 12. 3'(요일 없음, 리뷰비 시트에 붙여도 날짜) 시험 통과");
process.exit(fails.length ? 1 : 0);
