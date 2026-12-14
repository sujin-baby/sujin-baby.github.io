// (12/14 한 번) 아텍스 핫팩외 12.14(20, 0명) → 12.15, 12.15(17) → 12.16  node atx1214_test.js <Main.js>
const H = require('./harness'); const vm = require('vm');
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
const C = '실 아텍스 핫팩외';
const NOTICE = (a, b) => '★★★자정 ~ 오전 8시 20분 구매★★★\n안내\nhttps://forms.gle/X\n\n쿠팡 (' + a + '명)\n🐥상품명 : 가짜 손발 핫팩\n\n————————————————————————\n\n쿠팡 (' + b + '명)\n🐥상품명 : 가짜 목핫팩\n';
function setup(o) {
  o = o || {};
  const [y, m, d] = o.day || [2026, 12, 14];
  Date.now = () => new Date(y, m - 1, d, 17, 40).getTime();
  const env = H.makeEnv({ main: process.argv[2], props: Object.assign({ OUTBOX_SORTED: '1', OUTBOX_FMT2: '1' }, o.props || {}) });
  env.Date = new Proxy(Date, { construct: (T, a) => a.length ? new T(...a) : new T(Date.now()) });
  const G = k => vm.runInContext(k, env);
  const LH = G('LIST_HEADER'), mk = x => LH.map(h => x[h] !== undefined ? x[h] : '');
  const base = { '시트ID': 'S1', '폼ID': 'F1', '시트 링크': 'https://docs.google.com/spreadsheets/d/S1/edit', '총건수': 80, '캠페인': C };
  const R = (day, t, id, goal, got, stt, k, ex) => mk(Object.assign({}, base, { '진행일': new Date(2026, 11, day), '명단 제목': t + ' (뽀짝오리)', '카톡방': t, '요청ID': id, '목표인원': goal, '인원': got, '진행 상태': stt, '일차': k }, ex || {}));
  env.__ss.sheets['진행목록'] = new H.Sheet('진행목록', [LH.slice(),
    R(15, '#12.15 ' + C + ' 17', 'q8l9qcq6-4', 17, o.got15 || 0, '진행예정', 4),
    R(14, '#12.14 ' + C + ' 20', 'q8l9qcq6-3', 20, o.got14 || 0, '진행중', 3),
    R(11, '#12.11 ' + C + ' 20', 'q8l9qcq6-2', 20, 20, '진행중', 2, { '마감 시각': new Date(2026, 11, 11, 15, 49) }),
    R(10, '#12.10 ' + C + ' 23', 'q8l9qcq6', 23, 23, '진행중', 1, { '마감 시각': new Date(2026, 11, 10, 17, 51) })]);
  const PH = G('PLAN_HEAD');
  env.__ss.sheets['일정'] = new H.Sheet('일정', [PH.slice(),
    ['q8l9qcq6-3', C, 3, new Date(2026, 11, 14), '#12.14 ' + C + ' 20', '#12.14 ' + C + ' 20 (뽀짝오리)', 20, '[]', '생성됨', '{}'],
    ['q8l9qcq6-4', C, 4, new Date(2026, 11, 15), '#12.15 ' + C + ' 17', '#12.15 ' + C + ' 17 (뽀짝오리)', 17, '[]', '생성됨', '{}']]);
  const form = { d: 'OLD' };
  env.FormApp = { openById: () => ({ getDescription: () => form.d, setDescription: x => { form.d = x; } }) };
  G("renameRunFiles_ = function () { globalThis.__FILE_REN = 1; return []; }; updatePay_ = function () {}; payRename_ = function () {}; payTabsNow_ = function () { return []; };");
  G('queueMsg_(' + JSON.stringify('#12.14 ' + C + ' 20') + ', ' + JSON.stringify(NOTICE(10, 10)) + ", '방 공지')");
  G('queueMsg_(' + JSON.stringify('#12.15 ' + C + ' 17') + ', ' + JSON.stringify(NOTICE(8, 9)) + ", '방 공지')");
  return { env, G, form };
}
const ob = G => G("(function () { const o = outboxSheet_(), l = o.getLastRow(); return l < 2 ? [] : o.getRange(2, 1, l - 1, 6).getValues(); })()");
const run = (G, id) => G("readRuns_().filter(function (y) { return y['요청ID'] === '" + id + "'; })[0]");
try {
  {
    const { env, G, form } = setup();
    let e = ''; try { G('atx1214_()'); } catch (x) { e = String(x.stack || x); }
    ok(!e, '오류 ' + e);
    ok(/^✓ .*폼 설명 12\.15 공지로/.test(env.__props.get('ATX1214') || ''), '기록 ' + env.__props.get('ATX1214'));
    ok(!G('globalThis.__FILE_REN'), '명단 시트·폼 이름 안 바꿈');
    const a = run(G, 'q8l9qcq6-3'), b = run(G, 'q8l9qcq6-4');
    ok(a['명단 제목'] === '#12.15 ' + C + ' 20 (뽀짝오리)' && a['카톡방'] === '#12.15 ' + C + ' 20' && +a['진행일'] === +new Date(2026, 11, 15) && Number(a['목표인원']) === 20 && a['진행 상태'] === '진행예정', '12.14→12.15 ' + a['명단 제목'] + ' ' + a['진행일'] + ' ' + a['진행 상태']);
    ok(b['명단 제목'] === '#12.16 ' + C + ' 17 (뽀짝오리)' && +b['진행일'] === +new Date(2026, 11, 16) && Number(b['목표인원']) === 17, '12.15→12.16 ' + b['명단 제목'] + ' ' + b['진행일']);
    const O = ob(G).filter(v => v[2] === '방 공지');
    const n15 = O.filter(v => v[3] === '#12.15 ' + C + ' 20'), n16 = O.filter(v => v[3] === '#12.16 ' + C + ' 17');
    ok(n15.length === 1 && n15[0][4] === NOTICE(10, 10) && n16.length === 1 && n16[0][4] === NOTICE(8, 9), '공지 방 옮김 ' + JSON.stringify(O.map(v => v[3])));
    ok(form.d === G('formDesc_(' + JSON.stringify(NOTICE(10, 10)) + ')'), '폼 설명 ' + form.d);
    const P = env.__ss.sheets['일정'].rows.slice(1);
    ok(+P[0][3] === +new Date(2026, 11, 15) && P[0][4] === '#12.15 ' + C + ' 20' && +P[1][3] === +new Date(2026, 11, 16) && P[1][4] === '#12.16 ' + C + ' 17', '일정 줄 ' + JSON.stringify(P.map(x => [x[3], x[4]])));
    const todo = ob(G).filter(v => v[2] === '할 일').map(v => v[4]).join('\n');
    ok(/#12\.14 실 아텍스 핫팩외 20 → #12\.15 실 아텍스 핫팩외 20/.test(todo) && /#12\.15 실 아텍스 핫팩외 17 → #12\.16 실 아텍스 핫팩외 17/.test(todo), '카톡방 이름 할 일 ' + todo);
    ok(run(G, 'q8l9qcq6-2')['명단 제목'] === '#12.11 ' + C + ' 20 (뽀짝오리)', '12.11 그대로');
    const n0 = ob(G).length; G('atx1214_()'); ok(ob(G).length === n0 && run(G, 'q8l9qcq6-3')['명단 제목'] === '#12.15 ' + C + ' 20 (뽀짝오리)', '두 번째는 안 함');
  }
  const blocked = (o, re, name) => {
    const { env, G, form } = setup(o);
    G('atx1214_()');
    ok(new RegExp(re).test(env.__props.get('ATX1214') || '') && run(G, 'q8l9qcq6-3')['명단 제목'] === '#12.14 ' + C + ' 20 (뽀짝오리)' && form.d === 'OLD', name + ' ' + env.__props.get('ATX1214'));
  };
  blocked({ day: [2026, 12, 15] }, '12/14가 아님', '날짜 지남');
  blocked({ got14: 1 }, '응답이 있음', '12.14 응답 있음');
  blocked({ got15: 2 }, '응답이 있음', '12.15 응답 있음');
} catch (e) { fails.push('예외 ' + (e.stack || e)); }
if (fails.length) { console.log('atx1214 실패:\n- ' + fails.join('\n- ')); process.exit(1); }
console.log('atx1214 OK');
process.exit(0);
