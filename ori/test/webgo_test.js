// 12/3 사용자 (아이폰 사파리, 진행 도우미 ?p=tools MODE='web'):
//  '배정·관리' 탭에서 진행을 고르면 "이 사이트에서 팝업 윈도우를 열려고 시도 중입니다" 경고 → 허용하면 40초 로딩·검은 화면, 명단이 안 뜸
//  원인: go()가 웹이면 google.script.run을 안 쓰고 늘 target='_top' 폼 제출 → 화면을 통째로 다시 열었음
//  → 웹도 google.script.run이 있으면 화면 안에서 바로 받기. 없을 때만 예전 폼 제출(비상용).
//  node webgo_test.js <Main.js>
const H = require('./harness'); const vm = require('vm');
const env = H.makeEnv({ main: process.argv[2] });
const G = k => vm.runInContext(k, env);
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };

const T = G('TOOLS_HTML');
const a = T.indexOf('function srvRun_()'), b = T.indexOf('function roomBits(');
ok(a > 0 && b > a, 'srvRun_·goWebLoad_·go 코드를 못 찾음');
const body = T.slice(a, b);
ok(/function goWebLoad_\(d\)/.test(body) && /function go\(d, label\)/.test(body), 'goWebLoad_·go 가 한 덩어리로 있지 않음');
// 웹이면 폼 제출보다 서버 부르기가 먼저 (예전엔 무조건 폼 제출)
const goBody = body.slice(body.indexOf('function go(d, label)'));
ok(goBody.indexOf('var srv = srvRun_();') > 0 && goBody.indexOf('goWebLoad_(d)') > goBody.indexOf('var srv = srvRun_();'), 'go()가 서버 부르기 전에 페이지를 다시 열려고 함');
ok(!/if \(MODE === 'web'\) \{\s*busy\(true, label \|\| '불러오는 중…'\);\s*var f = document\.createElement\('form'\)/.test(body), '웹이면 무조건 페이지를 다시 여는 예전 코드가 남아 있음');
ok(/MODE === 'web' && !srv/.test(body), "구글 스크립트가 없을 때만 페이지를 다시 여는 조건이 없음");

// go()만 가짜 화면에서 돌려 보기
function run(opts) {
  const calls = { submit: 0, fields: [], created: [], msgs: [], shown: null, created2: [] };
  const form = { method: '', action: '', target: '', appendChild(i) { calls.fields.push(i.name + '=' + i.value); }, submit() { calls.submit++; } };
  const document = {
    createElement(t) { return t === 'form' ? form : { type: '', name: '', value: '' }; },
    body: { appendChild() { } },
  };
  const ctx = {
    document, console, String, Number, Object, Array, Date, JSON,
    MODE: opts.mode, EXEC: 'https://script.google.com/exec', K: 'KEY123', PV: '5', running: false, JUST: false,
    $: () => ({ value: '고른 진행' }),
    say: t => calls.msgs.push(String(t)), busy: () => { }, show: o => { calls.shown = o; },
    localStorage: { setItem() { }, removeItem() { } },
  };
  const runner = {
    _ok: null, _fail: null,
    withSuccessHandler(f) { this._ok = f; return this; },
    withFailureHandler(f) { this._fail = f; return this; },
    createRun(d) {
      const copy = JSON.parse(JSON.stringify(d));
      const first = !calls.created.length;
      if (first) calls.created.push(copy); else calls.created2.push(copy);
      // 첫 부름에만 응답 (이어 부르는 보기는 빈 응답 → 다시 안 부름)
      if (!first) { if (this._ok) this._ok({ runs: [] }); return this; }
      if (opts.resp !== undefined && this._ok) this._ok(opts.resp);
      if (opts.err !== undefined && this._fail) this._fail(opts.err);
      return this;
    },
  };
  if (opts.google) ctx.google = { script: { run: runner } };
  vm.createContext(ctx);
  vm.runInContext(body, ctx, { filename: 'tools-go' });
  let err = '';
  try { vm.runInContext('go(' + JSON.stringify(opts.d) + (opts.label ? ",'" + opts.label + "'" : '') + ')', ctx); } catch (e) { err = String(e.stack || e); }
  return { calls, err };
}

// 1) 웹 + 구글 스크립트 있음: 페이지 다시 열지 않고 화면 안에서 바로 (팝업 경고·40초 재로딩 없음)
let x = run({ mode: 'web', google: true, d: { act: 'info' }, resp: { runs: [], msg: '' } });
ok(!x.err && x.calls.submit === 0, '웹인데 페이지를 다시 열었음 (팝업 경고 원인) ' + x.err);
ok(x.calls.created.length === 1 && x.calls.created[0].act === 'info' && x.calls.created[0].k === 'KEY123' && x.calls.created[0].pv === '5', '웹 info 요청에 k·pv·act가 안 실림 ' + JSON.stringify(x.calls.created));
ok(x.calls.created[0].title === '고른 진행', '진행 이름(title)이 안 실림 ' + JSON.stringify(x.calls.created[0]));
ok(!x.calls.created[0].full, '웹 info인데 full이 실려 현황·할 일을 또 읽게 됨 ' + JSON.stringify(x.calls.created[0]));
ok(x.calls.fields.length === 0, '폼 칸을 만들었음 ' + JSON.stringify(x.calls.fields));

// 2) 웹 + 구글 스크립트 없음: 비상용으로 예전 폼 제출 (act·title·pv 유지)
x = run({ mode: 'web', google: false, d: { act: 'info' } });
ok(x.calls.submit === 1, '구글 스크립트가 없을 때 비상 폼 제출이 안 됨 ' + x.err);
ok(x.calls.fields.indexOf('p=tools') >= 0 && x.calls.fields.indexOf('a=info') >= 0 && x.calls.fields.indexOf('t=고른 진행') >= 0 && x.calls.fields.indexOf('pv=5') >= 0, '비상 폼 값이 빠짐 ' + JSON.stringify(x.calls.fields));
ok(x.calls.created.length === 0, '구글 스크립트가 없는데 서버를 부르려 했음');

// 3) 웹 + 서버가 실패: 같은 일이 두 번 실행되지 않게 폼 제출은 안 하고 화면에 안내만
x = run({ mode: 'web', google: true, d: { act: 'delete', times: ['1'] }, err: new Error('권한이 없어요') });
ok(x.calls.submit === 0, '실패했다고 다시 보내 두 번 실행될 수 있게 함');
ok(/오류: 권한이 없어요/.test(x.calls.msgs.join('\n')), '실패 안내가 없음 ' + JSON.stringify(x.calls.msgs));

// 4) 웹 저장(assign) 성공: 이어서 부르는 info도 화면 안에서·가볍게 (full 없음)
x = run({ mode: 'web', google: true, d: { act: 'assign', text: '공지', title: '고른 진행' }, resp: { saved: true, title: '진행A', msg: '저장했어요.' } });
ok(x.calls.created.length === 1 && x.calls.created[0].act === 'assign' && !!x.calls.created[0].text, '저장 요청이 안 감 ' + JSON.stringify(x.calls.created));
ok(x.calls.created2.length === 1 && x.calls.created2[0].act === 'info' && x.calls.created2[0].title === '진행A' && !x.calls.created2[0].full, '저장 뒤 중복·인원 보기가 화면 안에서 가볍게 안 감 ' + JSON.stringify(x.calls.created2).slice(0, 300));
ok(x.calls.submit === 0, '저장 뒤 페이지를 다시 열었음');

// 5) 시트 옆 창(side)은 그대로: 서버 부르기로 바로, full 없음
x = run({ mode: 'side', google: true, d: { act: 'info' }, resp: { runs: [] } });
ok(x.calls.submit === 0 && x.calls.created.length === 1 && !x.calls.created[0].full, '옆 창 동작이 달라짐 ' + JSON.stringify(x.calls.created));

// 6) 화면 안에서 받은 응답은 그대로 그리기 (show)
x = run({ mode: 'web', google: true, d: { act: 'info' }, resp: { runs: [], msg: '중복 없어요' } });
ok(x.calls.shown && x.calls.shown.msg === '중복 없어요', '받은 응답을 화면에 안 그림 ' + JSON.stringify(x.calls.shown));

console.log(fails.length ? 'XX 진행 도우미 웹 모드 시험 실패:\n- ' + fails.join('\n- ') : '✓ 진행 도우미 웹 모드: 화면 안에서 바로 부르기(웹)·비상 폼 제출·실패 시 두 번 실행 방지·저장 뒤 가벼운 보기 시험 통과');
process.exit(fails.length ? 1 : 0);
