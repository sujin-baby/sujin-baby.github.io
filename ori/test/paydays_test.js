// (1/2) 월급시트 탭 날짜 칸이 30일까지만 있으면(11월 탭 복사) 31일 칸 채우기 — '#택12.31 … 캠핑랜턴5 월급시트 0명'  node paydays_test.js <Main.js>
const H = require('./harness'); const vm = require('vm');
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
H.Sheet.prototype.getMaxColumns = function () { return 120; };
// 수식: '='로 시작하는 값을 수식으로 봄 (이 시험만)
{ const RP = Object.getPrototypeOf(new H.Sheet('x', [['a']]).getRange(1, 1));
  RP.getFormulas = function () { return this.getValues().map(r => r.map(v => typeof v === 'string' && v[0] === '=' ? v : '')); };
  RP.getFormula = function () { return this.getFormulas()[0][0]; };
  RP.setFormulas = function (f) { this.sh.writes.push(['setFormulas', this.r, this.nr]); return this.setValues(f); };
  RP.setFormula = function (f) { return this.setValue(f); }; }
function tab(o) {
  o = o || {};
  const rows = [[], [], [], [], [], [], [], []];
  const set = (r, c, v) => { while (rows[r - 1].length < c) rows[r - 1].push(''); rows[r - 1][c - 1] = v; };
  set(4, 2, '진행일'); set(4, 3, '스토어'); set(4, 5, '캠페인명'); set(4, 7, '계약 수량'); set(4, 9, '총액'); set(4, 18, '수량');
  const days = o.days || 30, groups = o.groups || 31;
  for (let g = 0; g < groups; g++) { set(4, 21 + 3 * g, o.badLabel && g === 30 ? '메모' : '수량'); set(4, 22 + 3 * g, '진행비'); }
  for (let d = 1; d <= days; d++) set(3, 21 + 3 * (d - 1), o.text ? '12/' + d : new Date(o.y || 2026, (o.m || 12) - 1, d));
  set(5, 5, '#12.1 가짜 상품 5'); set(4, 19, '진행비');
  set(5, 19, '=SUMIF($U$4:$DF$4,$S$4,U5:DF5)'); set(6, 5, '합계'); set(6, 19, 1234); set(7, 5, '#12.2 가짜 6'); set(7, 19, '=SUMIF($U$4:$DF$4,$S$4,U7:DF7)'); set(8, 19, '=SUM(S5:S7)');
  return new H.Sheet(o.name || '12월', rows);
}
function env0() {
  Date.now = () => new Date(2027, 0, 2, 21, 0).getTime();
  const env = H.makeEnv({ main: process.argv[2] });
  env.Date = new Proxy(Date, { construct: (T, a) => a.length ? new T(...a) : new T(Date.now()) });
  return { env, G: k => vm.runInContext(k, env) };
}
try {
  {
    const { env, G } = env0(); env.__t = tab();
    const add = G('payFixDays_(globalThis.__t)');
    ok(JSON.stringify(add) === '[31]', '12월 31일 채움 ' + JSON.stringify(add));
    const v = env.__t.getRange(3, 111).getValue();
    ok(v instanceof Date && v.getFullYear() === 2026 && v.getMonth() === 11 && v.getDate() === 31, '날짜 2026-12-31 ' + v);
    ok(G('payLayout_(globalThis.__t).days["12-31"]') === 111, '31일 칸 = 111');
    ok(JSON.stringify(G('payFixDays_(globalThis.__t)')) === '[]', '두 번째는 안 함');
    ok(env.__t.getRange(5, 19).getValue() === '=SUMIF($U$4:$DI$4,$S$4,U5:DI5)', '진행비 합계 범위 DI까지 ' + env.__t.getRange(5, 19).getValue());
    ok(env.__t.getRange(7, 19).getValue() === '=SUMIF($U$4:$DI$4,$S$4,U7:DI7)', '7줄도 ' + env.__t.getRange(7, 19).getValue());
    ok(env.__t.getRange(6, 19).getValue() === 1234 && env.__t.getRange(8, 19).getValue() === '=SUM(S5:S7)', '값 칸·다른 수식은 그대로');
  }
  {
    // 31일 날짜가 이미 있는 탭(손으로 채움)도 진행비 합계 범위는 늘림
    const { env, G } = env0(); env.__t = tab({ days: 31 });
    ok(JSON.stringify(G('payFixDays_(globalThis.__t)')) === '[]' && env.__t.getRange(5, 19).getValue() === '=SUMIF($U$4:$DI$4,$S$4,U5:DI5)', '31일 있는 탭 진행비 합계 ' + env.__t.getRange(5, 19).getValue());
  }
  {
    const { env, G } = env0(); env.__t = tab({ name: '1월', m: 1, y: 2027 });
    ok(JSON.stringify(G('payFixDays_(globalThis.__t)')) === '[31]', '1월 31일');
  }
  {
    const { env, G } = env0(); env.__t = tab({ name: '11월', m: 11, y: 2026 });
    ok(JSON.stringify(G('payFixDays_(globalThis.__t)')) === '[]' && env.__t.getRange(3, 111).getValue() === '', '11월(30일)은 안 채움');
    ok(env.__t.getRange(5, 19).getValue() === '=SUMIF($U$4:$DF$4,$S$4,U5:DF5)', '11월은 진행비 합계 안 건드림');
  }
  {
    const { env, G } = env0(); env.__t = tab({ name: '3월', m: 3, y: 2027, days: 28 });
    ok(JSON.stringify(G('payFixDays_(globalThis.__t)')) === '[29,30,31]', '2월 복사한 3월은 29~31 ' + JSON.stringify(G('payFixDays_(globalThis.__t)')));
  }
  {
    const { env, G } = env0(); env.__t = tab({ badLabel: true });
    ok(JSON.stringify(G('payFixDays_(globalThis.__t)')) === '[]' && env.__t.getRange(3, 111).getValue() === '', '31일 자리 머리글이 수량이 아니면 안 씀');
  }
  {
    const { env, G } = env0(); env.__t = tab({ groups: 30 });
    ok(JSON.stringify(G('payFixDays_(globalThis.__t)')) === '[]', '날짜 칸 묶음이 30개뿐이면 안 만듦');
  }
  {
    const { env, G } = env0(); env.__t = tab({ text: true });
    ok(JSON.stringify(G('payFixDays_(globalThis.__t)')) === '[31]' && env.__t.getRange(3, 111).getValue() === '12/31', '글자 날짜 12/31 ' + env.__t.getRange(3, 111).getValue());
  }
  const src = require('fs').readFileSync(process.argv[2], 'utf8');
  ok(/try \{ payFixDays_\(sh\); \}/.test(src), '새 달 탭 만들 때 채움');
  ok(/const add = payFixDays_\(sh\);[\s\S]{0,600}delete rowSig\[payRid_\(r\)\]/.test(src), 'updatePay_: 채운 날 진행 줄 다시 씀');
} catch (x) { fails.push('예외 ' + (x.stack || x)); }
console.log(fails.length ? 'XX 월급시트 날짜 칸 시험 실패\n' + fails.join('\n') : '✓ 월급시트 날짜 칸(31일) 시험 통과');
process.exit(fails.length ? 1 : 0);
