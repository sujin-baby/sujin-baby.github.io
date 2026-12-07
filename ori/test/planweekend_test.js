// 일정 설정 cfg.weekend: 생성기가 보낸 주말 진행이 일정 탭에 저장되고, 다음 일차가 토·일을 건너뛰지 않는다 (12/7 피클 생성기 요청)
//  savePlan_(d)에서 d.weekend='1'이면 cfg.weekend=true — planWk_·makeDueDays_·planDue_가 읽는다
// 실행: node ori/test/planweekend_test.js ori/Main.js
const H = require('./harness'); const vm = require('vm');
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
const b64 = o => Buffer.from(JSON.stringify(o), 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_');
const PLAN = [
  { k: 5, date: '2026-12-05', n: 2, room: '#12.5 실 실버반석 전기면도기2', title: '#12.5 실 실버반석 전기면도기2 (뽀짝오리)', c: [[2]] },
  { k: 6, date: '2026-12-06', n: 5, room: '#12.6 실 실버반석 전기면도기5', title: '#12.6 실 실버반석 전기면도기5 (뽀짝오리)', c: [[5]] },
  { k: 7, date: '2026-12-07', n: 2, room: '#12.7 실 실버반석 전기면도기2', title: '#12.7 실 실버반석 전기면도기2 (뽀짝오리)', c: [[2]] }
];
function setup(weekend) {
  const env = H.makeEnv({ main: process.argv[2], props: { OUTBOX_SORTED: '1', OUTBOX_FMT2: '1' } });
  env.Utilities.base64DecodeWebSafe = b => Array.from(Buffer.from(String(b).replace(/-/g, '+').replace(/_/g, '/'), 'base64'));
  env.Utilities.newBlob = a => ({ getDataAsString: () => Buffer.from(a).toString('utf8') });
  const G = k => vm.runInContext(k, env);
  env.__ss.sheets['일정'] = new H.Sheet('일정', [G('PLAN_HEAD').slice()]);
  const d = { title: '#12.1 실 실버반석 전기면도기2', room: '#12.1 실 실버반석 전기면도기2', desc: '★★★자정 구매★★★\n가격',
    type: '입대', platform: '쿠팡', total: '17', n: 'n7llc331', day: '1', plan: b64(PLAN) };
  if (weekend) d.weekend = '1';
  G('savePlan_')(d);
  return { env, G, sh: env.__ss.sheets['일정'] };
}
const rowsOf = sh => sh.rows.slice(1).filter(x => x[0]);
const dayOf = d => d instanceof Date ? (d.getMonth() + 1) + '.' + d.getDate() : String(d);

// ① 생성기가 weekend를 보내면 일정 설정에 저장된다
{
  const { sh } = setup(true);
  const r = rowsOf(sh);
  ok(r.length === 3, '일정 3줄: ' + r.length);
  ok(r.every(x => { try { return JSON.parse(x[9]).weekend === true; } catch (e) { return false; } }), '설정 weekend=true: ' + JSON.stringify(r.map(x => x[9])));
  ok(r.map(x => dayOf(x[3])).join(',') === '12.5,12.6,12.7', '저장된 날짜 그대로: ' + r.map(x => dayOf(x[3])).join(','));
}
// ② weekend가 없으면 예전처럼 저장만 되고 cfg에 weekend 없음 (makeDueDays_가 평일로 미룸)
{
  const { sh } = setup(false);
  const r = rowsOf(sh);
  ok(r.every(x => { try { return !JSON.parse(x[9]).weekend; } catch (e) { return true; } }), 'weekend 없음: ' + JSON.stringify(r.map(x => x[9])));
}
// ③ makeDueDays_: weekend 계획은 토·일을 월요일로 안 미룬다 (생성기가 보낸 12.5·12.6 그대로)
{
  const { env, G, sh } = setup(true);
  env.Date = new Proxy(Date, { construct: (T, a) => a.length ? new T(...a) : new T(Date.UTC(2026, 11, 4, 0, 30)) });
  G("createRunInner_ = function () { return {}; };");
  try { G('makeDueDays_()'); } catch (e) {}
  const r = rowsOf(sh);
  ok(dayOf(r[0][3]) === '12.5' && dayOf(r[1][3]) === '12.6', '주말 그대로: ' + r.map(x => dayOf(x[3])).join(','));
  ok(/^#12\.5 /.test(String(r[0][4])) && /^#12\.6 /.test(String(r[1][4])), '방제 날짜도 그대로: ' + r.map(x => x[4]).join(' / '));
}
// ④ 대조군: 같은 날짜라도 weekend가 없으면 평일로 밀린다 (예전 동작 회귀)
{
  const { env, G, sh } = setup(false);
  env.Date = new Proxy(Date, { construct: (T, a) => a.length ? new T(...a) : new T(Date.UTC(2026, 11, 4, 0, 30)) });
  G("createRunInner_ = function () { return {}; };");
  try { G('makeDueDays_()'); } catch (e) {}
  const r = rowsOf(sh);
  ok(r.every(x => dayOf(x[3]) === '12.7'), 'weekend 없으면 12.7(월)로: ' + r.map(x => dayOf(x[3])).join(','));
}

console.log(fails.length ? 'XX 일정 weekend 시험 실패:\n- ' + fails.join('\n- ') : '✓ 일정 cfg.weekend(생성기 주말 진행 → 다음 일차 주말 그대로) 시험 통과');
process.exit(fails.length ? 1 : 0);
