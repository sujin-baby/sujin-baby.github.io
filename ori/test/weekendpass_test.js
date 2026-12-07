// 생성기 주말 진행(weekend=1)이 '새 진행 만들기' 창을 지나 createRun → savePlan_ cfg.weekend까지 가는지 (12/7: 창 go()가 정해진 칸만 넘겨 weekend가 빠졌음)  node weekendpass_test.js <Main.js>
const H = require('./harness'); const vm = require('vm');
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
const PLAN64 = Buffer.from(JSON.stringify([{ k: 5, date: '2026-12-05', n: 2, room: '#12.5 실 실버반석 전기면도기2', title: '#12.5 실 실버반석 전기면도기2 (뽀짝오리)', c: [[2]] }])).toString('base64').replace(/\+/g, '-').replace(/\//g, '_');
// 창이 넘긴 값 그대로 savePlan_ → 일정 탭 cfg.weekend
const cfgFrom = (G, env, sent) => { G('savePlan_')(Object.assign({}, sent, { desc: '★★★자정 구매★★★\n가격' })); const r = env.__ss.sheets['일정'].rows.slice(1).filter(x => x[0])[0]; return r ? JSON.parse(r[9] || '{}') : {}; };
function dialogPayload(extra) {
  const env = H.makeEnv({ main: process.argv[2], props: { OUTBOX_SORTED: '1', OUTBOX_FMT2: '1' } }); const G = k => vm.runInContext(k, env);
  env.Utilities.base64DecodeWebSafe = b => Array.from(Buffer.from(String(b).replace(/-/g, '+').replace(/_/g, '/'), 'base64'));
  env.Utilities.newBlob = a => ({ getDataAsString: () => Buffer.from(a).toString('utf8') });
  env.__ss.sheets['일정'] = new H.Sheet('일정', [G('PLAN_HEAD').slice()]);
  let html = ''; env.HtmlService = { createHtmlOutput: h => { html = h; const o = { setTitle: () => o, addMetaTag: () => o }; return o; } };
  const p = Object.assign({ k: G('CONFIG.KEY'), auto: '1', title: '#12.1 실 실버반석 전기면도기2 (뽀짝오리)', plan: PLAN64, day: '1', total: '17', date: '2026-12-01', n: 'req1' }, extra);
  G('doGet')({ parameter: p });
  // 창의 스크립트를 실제처럼 돌림 (가짜 화면·google.script.run)
  const els = {}, el = id => els[id] || (els[id] = { id, value: '', checked: false, textContent: '', disabled: false, style: {}, select() {}, addEventListener() {} });
  let sent = null; const run = { withSuccessHandler() { return run; }, withFailureHandler() { return run; } };
  run.createRun = d => { sent = d; };
  const sb = { document: { getElementById: el, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} }, google: { script: { run } }, navigator: {}, setInterval: () => 0, clearInterval() {}, setTimeout: () => 0, console, JSON, Date, Math, String, Number, Object, Array, RegExp, encodeURIComponent };
  sb.window = sb; vm.createContext(sb);
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  let err = ''; scripts.forEach(sc => { try { vm.runInContext(sc, sb); } catch (e) { err += String(e) + ' '; } });
  return { sent, err, html, G, env };
}
// 1) weekend=1 → 창이 createRun에 weekend '1'을 넘김 → 그대로 savePlan_ → 일정 cfg.weekend true
{
  const { sent, err, G, env } = dialogPayload({ weekend: '1' });
  ok(sent && sent.weekend === '1' && sent.plan === PLAN64 && sent.title === '#12.1 실 실버반석 전기면도기2 (뽀짝오리)', '주말 진행이 창을 지나감 ' + JSON.stringify(sent && { weekend: sent.weekend, title: sent.title }) + ' ' + err);
  ok(sent && cfgFrom(G, env, sent).weekend === true, '일정 cfg weekend true');
}
// 2) weekend 없으면 '' → cfg.weekend false (예전처럼 평일만)
{
  const { sent, G, env } = dialogPayload({});
  ok(sent && sent.weekend === '', '주말 아님은 빈 값 ' + JSON.stringify(sent && sent.weekend));
  ok(sent && cfgFrom(G, env, sent).weekend === false, '일정 cfg weekend false');
}
// 3) '1' 말고 다른 값(따옴표·스크립트)은 넘기지 않음
{
  const { sent, html } = dialogPayload({ weekend: '"</script><script>alert(1)</script>' });
  ok(sent && sent.weekend === '' && html.indexOf('__WEEKEND=""') >= 0, '이상한 값은 빈 값 ' + JSON.stringify(sent && sent.weekend));
}
console.log(fails.length ? 'XX 생성기 주말 진행 전달 시험 실패:\n- ' + fails.join('\n- ') : "✓ 생성기 주말 진행: weekend=1이 '새 진행 만들기' 창을 지나 일정 cfg까지 (없으면 평일만) 시험 통과");
process.exit(fails.length ? 1 : 0);
