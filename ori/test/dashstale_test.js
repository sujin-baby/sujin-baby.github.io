// 한눈에 명단 칸이 명단 시트보다 적게 보이면 다시 불러오고 경고 (11/16 콜라비 10명인데 7명)  node dashstale_test.js <Main.js>
const H = require('./harness'); const vm = require('vm');
const env = H.makeEnv({ main: process.argv[2], props: { OUTBOX_SORTED: '1', OUTBOX_FMT2: '1' } }); const G = k => vm.runInContext(k, env);
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
const LH = G('LIST_HEADER'), mk = o => LH.map(h => o[h] !== undefined ? o[h] : '');
env.__ss.sheets['진행목록'] = new H.Sheet('진행목록', [LH.slice(), mk({ '진행일': new Date(), '명단 제목': '#택11.16 온드프레시 콜라비 10 (뽀짝오리)', '시트ID': 'S1', '인원': 10, '진행 상태': '진행중' })]);
const rows = []; for (let i = 0; i < 60; i++) rows.push(new Array(16).fill(''));
const D = new H.Sheet('한눈에', rows);
const RP = Object.getPrototypeOf(D.getRange(1, 1)); const F = {};
RP.getFormula = function () { return F[this.r + ',' + this.c] || ''; };
RP.setFormula = function (f) { F[this.r + ',' + this.c] = f; return this; };
env.__ss.sheets['한눈에'] = D;
const top = 42;
F[(top + 2) + ',1'] = '=IFERROR(LET(d,IMPORTRANGE("https://docs.google.com/spreadsheets/d/S1","\'명단\'!A3:N"),d),"")';
for (let i = 0; i < 7; i++) D.rows[top + 1 + i][0] = new Date(2026, 10, 16, 1 + i);
env.__props.set('DASH_LISTS', JSON.stringify([{ top: top, n: 10, row: 2, t: '#택11.16 온드프레시 콜라비 10', w: 12 }]));
let out = []; try { out = G('dashListStale_()'); } catch (e) { fails.push('오류 ' + e.stack); }
ok(out.length === 1 && /7\/10/.test(out[0]), '덜 보임 찾음 ' + JSON.stringify(out));
ok(/A3:N20000"/.test(F[(top + 2) + ',1']), '다시 불러오기(범위 바꿈) ' + F[(top + 2) + ',1']);
ok(/명단 시트는 10명인데 여기 7명/.test(D.rows[top - 1][13]), '제목 줄 경고 ' + D.rows[top - 1][13]);
G('dashListStale_()');
ok(/A3:N20001"/.test(F[(top + 2) + ',1']), '다음에 또 바꿈(늘 새 숫자, 12/1: 지우면 예전 캐시 주소로 돌아감) ' + F[(top + 2) + ',1']);
for (let i = 7; i < 10; i++) D.rows[top + 1 + i][0] = new Date(2026, 10, 16, 7, i);
out = G('dashListStale_()');
ok(out.length === 0 && !D.rows[top - 1][13], '다 보이면 경고 지움 ' + JSON.stringify(D.rows[top - 1][13]));
// 한눈에 덩어리 IMPORTRANGE 범위 끝 = 3000 + 그날 인원 (12/1: 다시 그려도 예전 캐시 값이 보이던 것)
{ const src = require('fs').readFileSync(process.argv[2], 'utf8'); ok(/colLetter_\(x\.cols\) \+ \(3000 \+ \(Number\(x\.count\) \|\| 0\)\)/.test(src), '범위 끝에 그날 인원'); }
// 12/3: 방제만 바뀐 같은 진행(#택12.03 → #택12.3)도 확인 (사용자: 김상사 케이블타이 5명인데 한눈에 4명, 이름이 달라 건너뜀)
{
  const LS = env.__ss.sheets['진행목록'];
  LS.rows.push(mk({ '진행일': new Date(), '명단 제목': '#택12.3 김상사 케이블타이 5 (뽀짝오리)', '시트ID': 'S2', '인원': 5, '진행 상태': '진행중' }));   // 3행
  LS.rows.push(mk({ '진행일': new Date(), '명단 제목': '#택12.3 다른상품 3 (뽀짝오리)', '시트ID': 'S3', '인원': 3, '진행 상태': '진행중' }));   // 4행
  const t2 = 2, t3 = 22, t4 = 32;   // 덩어리 머리 줄 (0부터 센 줄 번호가 아니라 시트 줄 번호)
  F[(t2 + 2) + ',1'] = '=IFERROR(LET(d,IMPORTRANGE("https://docs.google.com/spreadsheets/d/S2/edit","\'응답합본\'!A3:N3004"),d),"")';
  for (let i = 0; i < 4; i++) D.rows[t2 + 1 + i][0] = new Date(2026, 11, 3, 1 + i);
  F[(t3 + 2) + ',1'] = '=IFERROR(LET(d,IMPORTRANGE("https://docs.google.com/spreadsheets/d/S9/edit","\'응답합본\'!A3:N3004"),d),"")';   // 다른 명단 시트를 가져오는 칸
  F[(t4 + 2) + ',1'] = '=IFERROR(LET(d,IMPORTRANGE("https://docs.google.com/spreadsheets/d/S3/edit","\'응답합본\'!A3:N3002"),d),"")';
  env.__props.set('DASH_LISTS', JSON.stringify([
    { top: t2, n: 8, row: 3, t: '#택12.03 김상사 케이블타이 5', w: 12 },
    { top: t3, n: 8, row: 3, t: '#택12.03 김상사 케이블타이 5', w: 12 },   // 줄은 같은데 칸이 다른 시트 → 건너뜀
    { top: t4, n: 6, row: 4, t: '#택12.3 김상사 케이블타이 5', w: 12 }]));   // 줄이 다른 진행(다른 캠페인)이 됨 → 건너뜀
  let o2 = []; try { o2 = G('dashListStale_()'); } catch (e) { fails.push('오류 ' + e.stack); }
  ok(o2.length === 1 && /김상사 케이블타이 5 4\/5/.test(o2[0]), '방제만 바뀐 진행도 덜 보임 찾음 ' + JSON.stringify(o2));
  ok(/A3:N3005"/.test(F[(t2 + 2) + ',1']), '그 칸 다시 불러오기 ' + F[(t2 + 2) + ',1']);
  ok(/명단 시트는 5명인데 여기 4명/.test(D.rows[t2 - 1][13]), '그 칸 경고 ' + D.rows[t2 - 1][13]);
  ok(/A3:N3004"/.test(F[(t3 + 2) + ',1']) && !D.rows[t3 - 1][13], '다른 시트 칸은 안 건드림 ' + F[(t3 + 2) + ',1']);
  ok(/A3:N3002"/.test(F[(t4 + 2) + ',1']) && !D.rows[t4 - 1][13], '다른 캠페인 진행은 안 건드림 ' + F[(t4 + 2) + ',1']);
}
// 한눈에 칸 방제 → 진행 (택배 옮김 체크·택배시트 마감 칸): 똑같은 방제 먼저, 없으면 방제만 바뀐 같은 진행이 딱 하나일 때
{
  const R = (t, st) => ({ '명단 제목': t, '진행 상태': st || '진행중' });
  const of = (rs, t) => vm.runInContext('dashRunOf_', env)(rs, t);
  const a = R('#택12.3 김상사 케이블타이 5 (뽀짝오리)'), b = R('#택12.03 김상사 케이블타이 5 (뽀짝오리)'), c = R('#택12.4 김상사 케이블타이 5 (뽀짝오리)');
  ok(of([a, c], '#택12.03 김상사 케이블타이 5') === a, '방제만 바뀐 진행 찾음');
  ok(of([a, b], '#택12.03 김상사 케이블타이 5') === b, '똑같은 방제가 있으면 그것');
  ok(of([c], '#택12.03 김상사 케이블타이 5') === null, '다른 날은 못 찾음');
  ok(of([a, R('#택12.3 김상사 케이블타이 6 (뽀짝오리)')], '#택12.03 김상사 케이블타이 5') === null, '같은 날·캠페인이 둘이면 안 고름');
  ok(of([R('#택12.3 김상사 케이블타이 5 (뽀짝오리)', '종료')], '#택12.03 김상사 케이블타이 5') === null, '끝난 진행은 방제만 같다고 안 고름');
  // 실제 체크: 한눈에 B칸이 옛 방제(#택12.03)인 줄에서 택배 옮김 체크 → 진행목록 #택12.3 줄에 저장
  const LS = env.__ss.sheets['진행목록'];
  D.rows[6][1] = '#택12.03 김상사 케이블타이 5';
  env.__EV = { range: D.getRange(7, 13), value: 'TRUE', source: { toast: function () {} } };
  try { G('onAdminEditInner_(__EV)'); } catch (e) { fails.push('택배 옮김 체크 오류 ' + (e.stack || e)); }
  ok(LS.rows[2][LH.indexOf('택배 옮김')] === true, '옛 방제 줄 택배 옮김 체크가 진행에 저장 ' + JSON.stringify(LS.rows[2][LH.indexOf('택배 옮김')]));
}
// 한눈에 서명에 방제가 들어감 (방제만 바뀌어도 다시 그림)
{ const src = require('fs').readFileSync(process.argv[2], 'utf8'); ok(/const sigB = [^\n]*r\['택배 옮김'\] \+ ':' \+ bareTitle_\(r\['명단 제목'\]\)/.test(src), '서명에 방제'); }
console.log(fails.length ? 'XX 한눈에 명단 칸 늦게 불러옴 시험 실패:\n- ' + fails.join('\n- ') : '✓ 한눈에 명단 칸 덜 불러오면 다시 불러옴·경고 시험 통과');
process.exit(fails.length ? 1 : 0);
