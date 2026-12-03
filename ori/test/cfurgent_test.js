// (11/24) 15분 확인: 밀린 단계가 여럿이면 폼 인원·명단 시트·명단 전달 먼저 (리뷰 확인이 가장 오래 밀렸어도)  node cfurgent_test.js <Main.js>
const H = require('./harness'); const vm = require('vm');
const env = H.makeEnv({ main: process.argv[2], props: { OUTBOX_SORTED: '1', OUTBOX_FMT2: '1' } }); const G = k => vm.runInContext(k, env);
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
G("globalThis.__ORDER = []; cfDo_ = function (S, name) { __ORDER.push(name); return true; }; cfFresh_ = function () { return false; }; soonCheck_ = function () {}; globalThis.__ORI_T0 = Date.now();");
const now = Date.now();
env.__S = { '리뷰 확인': { d: now - 300 * 60000 }, '폼 인원': { d: now - 60 * 60000 }, '명단 시트': { d: now - 50 * 60000 }, '알림': { d: now - 200 * 60000 }, '한눈에': { d: now - 5 * 60000 } };
const list = ['폼 인원', '명단 시트', '알림', '리뷰 확인', '한눈에'].map(n => '{ n: ' + JSON.stringify(n) + ', need: 1, run: function () {} }').join(',');
let e = ''; try { G('cfRun_(__S, [' + list + '])'); } catch (x) { e = String(x.stack || x); }
const o = G('__ORDER');
ok(!e, '오류 ' + e);
ok(o.slice(0, 2).join() === '폼 인원,명단 시트', '사람이 기다리는 단계 먼저 ' + o.join());
ok(o.indexOf('리뷰 확인') < o.indexOf('한눈에') && o.indexOf('알림') < o.indexOf('한눈에'), '그다음은 오래 밀린 순, 안 밀린 건 뒤 ' + o.join());
// (12/3) 리뷰 사진 AI 대기열이 10분 넘게 못 돈 단계(first)는 밀린 폼 인원·명단 시트 다음 맨 앞 (실버반석 사진 4장이 30분 넘게 그대로)
{
  const run = (S, names, firstOf) => {
    G('__ORDER.length = 0'); env.__S2 = S; env.__FIRST = firstOf;
    const l = names.map(n => '{ n: ' + JSON.stringify(n) + ', need: 1, first: function (st) { return __FIRST(' + JSON.stringify(n) + ', st); }, run: function () {} }').join(',');
    let er = ''; try { G('cfRun_(__S2, [' + l + '])'); } catch (x) { er = String(x.stack || x); }
    ok(!er, '오류 ' + er); return G('__ORDER').slice();
  };
  const fAI = (n) => n === '리뷰 사진';
  // 밀린 리뷰 확인·알림이 있어도 리뷰 사진(first)이 먼저, 밀린 폼 인원·명단 시트는 그보다 먼저
  let o2 = run({ '리뷰 확인': { d: now - 300 * 60000 }, '폼 인원': { d: now - 60 * 60000 }, '명단 시트': { d: now - 50 * 60000 }, '알림': { d: now - 200 * 60000 }, '리뷰 사진': { d: now - 12 * 60000 } },
    ['폼 인원', '명단 시트', '알림', '리뷰 확인', '리뷰 사진'], fAI);
  ok(o2.join() === '폼 인원,명단 시트,리뷰 사진,리뷰 확인,알림', '밀린 폼 인원·명단 시트 → 리뷰 사진 → 나머지 ' + o2.join());
  // 폼 인원·명단 시트가 안 밀렸으면 리뷰 사진이 맨 앞
  o2 = run({ '리뷰 확인': { d: now - 300 * 60000 }, '폼 인원': { d: now - 3 * 60000 }, '명단 시트': { d: now - 3 * 60000 }, '리뷰 사진': { d: now - 12 * 60000 } }, ['폼 인원', '명단 시트', '리뷰 확인', '리뷰 사진'], fAI);
  ok(o2[0] === '리뷰 사진' && o2.indexOf('리뷰 확인') === 1, '안 밀렸으면 리뷰 사진 맨 앞, 그다음 밀린 리뷰 확인 ' + o2.join());
  // first가 아니면 예전 순서 그대로
  o2 = run({ '리뷰 확인': { d: now - 300 * 60000 }, '폼 인원': { d: now - 60 * 60000 }, '리뷰 사진': { d: now - 12 * 60000 } }, ['폼 인원', '리뷰 확인', '리뷰 사진'], () => false);
  ok(o2.join() === '폼 인원,리뷰 확인,리뷰 사진', 'first 없으면 예전대로 ' + o2.join());
  // 실제 '리뷰 사진' 단계: first 조건(대기열·AI 키·쉬는 중 아님·다 한 지 10분) + 시간 때문에 AI를 못 보면 '중간까지'(cfCut)로 남김
  const src = require('fs').readFileSync(process.argv[2], 'utf8'), i = src.indexOf("{ n: '리뷰 사진', need: 30,"), stg = src.slice(i, src.indexOf("{ n: '마무리'", i));
  ok(/first: function \(st\) \{[^\n]*getProperty\('RVAI_Q'\) && !!geminiKey_\(\) && Number\(pp\.getProperty\('GEMINI_WAIT'\) \|\| 0\) <= Date\.now\(\) && Date\.now\(\) - Number\(st && st\.d \|\| 0\) >= 10 \* 60000/.test(stg), '리뷰 사진 first 조건');
  ok(/const aiLate = !!props\.getProperty\('RVAI_Q'\) && !!geminiKey_\(\) && late_\(150\);/.test(stg) && /if \(aiLate\) throw \{ cfCut: 1 \};\n    \} \},/.test(stg), 'AI 못 보면 중간까지로');
  // cfDo_: cfCut이면 다 한 때(d)는 그대로 → 10분 지나면 first
  G("cfDo_ = undefined");
}
{
  const H2 = require('./harness'), env2 = H2.makeEnv({ main: process.argv[2] }), G2 = k => vm.runInContext(k, env2);
  env2.__S = { '리뷰 사진': { d: 1000 } };
  let r = null; try { r = G2("cfDo_(__S, '리뷰 사진', function () { throw { cfCut: 1 }; }, 'sig')"); } catch (x) { fails.push('cfDo_ 오류 ' + (x.stack || x)); }
  ok(r === false && env2.__S['리뷰 사진'].d === 1000 && env2.__S['리뷰 사진'].a > 1000, '중간까지면 다 한 때 그대로 ' + JSON.stringify(env2.__S['리뷰 사진']));
  // 리뷰이미지 폴더 모르는 의뢰는 대기열에서 뺌
  env2.__props.set('RVAI_Q', 'S_none,S_none2'); env2.__props.set('GEMINI_KEY', 'k');
  try { G2('rvAiQueue_()'); } catch (x) { fails.push('rvAiQueue_ 오류 ' + (x.stack || x)); }
  ok(String(env2.__props.get('RVAI_Q') || '') === '', '폴더 모르는 의뢰 대기열에서 뺌 ' + env2.__props.get('RVAI_Q'));
}
console.log(fails.length ? 'XX 15분 확인 단계 순서 시험 실패:\n- ' + fails.join('\n- ') : '✓ 15분 확인: 밀렸을 때 폼 인원·명단 시트 먼저 시험 통과');
process.exit(fails.length ? 1 : 0);
