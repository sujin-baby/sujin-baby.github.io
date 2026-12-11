// (12/11 한 번) 실 아텍스 핫팩외: 12.11 40→20 마감(명단방 글에 월요일로 옮김) · 12.14 17→20(10·10) · 12.15 일정 17(8·9)  node atx1211_test.js <Main.js>
const H = require('./harness'); const vm = require('vm');
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
const C = '실 아텍스 핫팩외';
const NOTICE = (a, b) => '★★★자정 ~ 오전 8시 20분 구매★★★\n안내\nhttps://forms.gle/X\n\n쿠팡 (' + a + '명)\n🐥상품명 : 가짜 밴드형 온열 손발 핫팩 15개\n🐥가격 : 9,900\n\n————————————————————————\n\n쿠팡 (' + b + '명)\n🐥상품명 : 가짜 온가족 목핫팩 5p\n🐥가격 : 6,900\n';
function setup(o) {
  o = o || {};
  const [y, m, d] = o.day || [2026, 12, 11];
  Date.now = () => new Date(y, m - 1, d, 15, 40).getTime();
  const env = H.makeEnv({ main: process.argv[2], props: Object.assign({ OUTBOX_SORTED: '1', OUTBOX_FMT2: '1' }, o.props || {}) });
  env.Date = new Proxy(Date, { construct: (T, a) => a.length ? new T(...a) : new T(Date.now()) });
  const G = k => vm.runInContext(k, env);
  const LH = G('LIST_HEADER'), mk = x => LH.map(h => x[h] !== undefined ? x[h] : '');
  const base = { '시트ID': 'S1', '폼ID': 'F1', '시트 링크': 'https://docs.google.com/spreadsheets/d/S1/edit', '총건수': 80, '캠페인': C };
  env.__ss.sheets['진행목록'] = new H.Sheet('진행목록', [LH.slice(),
    mk(Object.assign({}, base, { '진행일': new Date(2026, 11, 14), '명단 제목': '#12.14 ' + C + ' 17 (뽀짝오리)', '카톡방': '#12.14 ' + C + ' 17', '요청ID': 'q8l9qcq6-3', '목표인원': 17, '인원': o.got14 || 0, '진행 상태': '진행예정', '일차': 3 })),
    mk(Object.assign({}, base, { '진행일': new Date(2026, 11, 11), '명단 제목': '#12.11 ' + C + ' 40 (뽀짝오리)', '카톡방': '#12.11 ' + C + ' 40', '요청ID': 'q8l9qcq6-2', '목표인원': 40, '인원': o.got11 === undefined ? 20 : o.got11, '진행 상태': '진행중', '일차': 2 })),
    mk(Object.assign({}, base, { '진행일': new Date(2026, 11, 10), '명단 제목': '#12.10 ' + C + ' 23 (뽀짝오리)', '카톡방': '#12.10 ' + C + ' 23', '요청ID': 'q8l9qcq6', '목표인원': 23, '인원': 23, '진행 상태': '진행중', '일차': 1, '마감 시각': new Date(2026, 11, 10, 17, 51) }))]);
  const PH = G('PLAN_HEAD'), cfg = JSON.stringify({ base: 'q8l9qcq6', total: 80, camp: C, weekend: false, slot2: '자정 ~ 오전 8시 20분 구매' });
  env.__ss.sheets['일정'] = new H.Sheet('일정', [PH.slice(),
    ['q8l9qcq6-2', C, 2, new Date(2026, 11, 11), '#12.11 ' + C + ' 40', '#12.11 ' + C + ' 40 (뽀짝오리)', 40, '[]', '생성됨', cfg],
    ['q8l9qcq6-3', C, 3, new Date(2026, 11, 14), '#12.14 ' + C + ' 17', '#12.14 ' + C + ' 17 (뽀짝오리)', 17, '[[8,[8]],[9,[9]],[0],[0]]', '생성됨', o.cfg || cfg],
    ['other-2', '다른 상품', 2, new Date(2026, 11, 14), '#12.14 다른 상품1', '#12.14 다른 상품1 (뽀짝오리)', 1, '[[1,[1]]]', '대기', '{}']]);
  const form = { d: NOTICE(8, 9) };
  env.FormApp = { openById: () => ({ getDescription: () => form.d, setDescription: x => { form.d = x; } }) };
  G("renameRunFiles_ = function () { globalThis.__FILE_REN = (globalThis.__FILE_REN || 0) + 1; return []; }; updatePay_ = function () {}; payRename_ = function () {}; syncList_ = function () {}; listGot_ = function () { return 99; };");
  G('queueMsg_(' + JSON.stringify('#12.14 ' + C + ' 17') + ', ' + JSON.stringify(NOTICE(8, 9)) + ", '방 공지')");
  return { env, G, form };
}
const ob = G => G("(function () { const o = outboxSheet_(), l = o.getLastRow(); return l < 2 ? [] : o.getRange(2, 1, l - 1, 6).getValues(); })()");
const run = (G, id) => G("readRuns_().filter(function (y) { return y['요청ID'] === '" + id + "'; })[0]");
try {
  {
    const { env, G, form } = setup();
    let e = ''; try { G('atx1211_()'); } catch (x) { e = String(x.stack || x); }
    ok(!e, '오류 ' + e);
    ok(/^✓ /.test(env.__props.get('ATX1211') || ''), '기록 ' + env.__props.get('ATX1211'));
    ok(!G('globalThis.__FILE_REN'), '명단 시트·폼 이름은 안 바꿈');
    const r11 = run(G, 'q8l9qcq6-2'), r14 = run(G, 'q8l9qcq6-3'), r10 = run(G, 'q8l9qcq6');
    ok(r11['명단 제목'] === '#12.11 ' + C + ' 20 (뽀짝오리)' && r11['카톡방'] === '#12.11 ' + C + ' 20' && Number(r11['목표인원']) === 20, '12.11 ' + r11['명단 제목'] + ' ' + r11['목표인원']);
    ok(r11['마감 시각'] instanceof Date, '12.11 마감 시각');
    ok(r14['명단 제목'] === '#12.14 ' + C + ' 20 (뽀짝오리)' && r14['카톡방'] === '#12.14 ' + C + ' 20' && Number(r14['목표인원']) === 20, '12.14 ' + r14['명단 제목'] + ' ' + r14['목표인원']);
    ok(r10['명단 제목'] === '#12.10 ' + C + ' 23 (뽀짝오리)' && Number(r10['목표인원']) === 23, '12.10 그대로');
    const O = ob(G);
    const lm = O.filter(v => v[2] === '명단 전달');
    ok(lm.length === 1 && /#12\.11 실 아텍스 핫팩외 20 \(뽀짝오리\)/.test(lm[0][4]) && /구매요청40건 진행20건 잔여20건\n\[손발핫팩·목핫팩 품절 → 월요일\(12\.14\) 구매로 진행\]\n손발핫팩>잔여10건\n목핫팩>잔여10건$/.test(lm[0][4]), '명단 전달 글 ' + JSON.stringify(lm.map(v => v[4])));
    const nt = O.filter(v => v[2] === '방 공지');
    ok(nt.length === 1 && nt[0][3] === '#12.14 ' + C + ' 20' && nt[0][4] === NOTICE(10, 10), '12.14 공지 ' + JSON.stringify(nt.map(v => [v[3], v[4]])));
    ok(form.d === NOTICE(10, 10), '폼 설명 ' + form.d);
    const todo = O.filter(v => v[2] === '할 일').map(v => v[4]).join('\n');
    ok(/#12\.11 실 아텍스 핫팩외 40 → #12\.11 실 아텍스 핫팩외 20/.test(todo) && /#12\.14 실 아텍스 핫팩외 17 → #12\.14 실 아텍스 핫팩외 20/.test(todo), '카톡방 이름 할 일 ' + todo);
    const P = env.__ss.sheets['일정'].rows.slice(1);
    ok(P[1][4] === '#12.14 ' + C + ' 20' && P[1][5] === '#12.14 ' + C + ' 20 (뽀짝오리)' && P[1][6] === 20 && P[1][7] === '[[10,[10],"텍스트리뷰",null],[10,[10],"텍스트리뷰",null],[0,[],"텍스트리뷰",null],[0,[],"텍스트리뷰",null]]' && P[1][8] === '생성됨', '12.14 일정 ' + JSON.stringify(P[1]));
    const p4 = P.filter(x => x[0] === 'q8l9qcq6-4');
    ok(p4.length === 1 && p4[0][2] === 4 && +p4[0][3] === +new Date(2026, 11, 15) && p4[0][4] === '#12.15 ' + C + ' 17' && p4[0][5] === '#12.15 ' + C + ' 17 (뽀짝오리)' && p4[0][6] === 17 && p4[0][7] === '[[8,[8],"텍스트리뷰",null],[9,[9],"텍스트리뷰",null],[0,[],"텍스트리뷰",null],[0,[],"텍스트리뷰",null]]' && p4[0][8] === '대기' && p4[0][9] === P[1][9], '12.15 일정 ' + JSON.stringify(p4));
    ok(P[2][0] === 'other-2' && P[2][6] === 1, '다른 일정 그대로');
    // 12.15 일정은 12.14 0시에 만들어짐 (총 80 중 23+20+20 = 63 진행이라 건너뛰지 않음)
    const planDue = G("planDue_(new Date(2026, 11, 15), false)");
    ok(+planDue === +new Date(2026, 11, 14), '12.15 만드는 때 ' + planDue);
    const ch = G("chainsOf_(readRuns_()).filter(function (c) { return c.runs.some(function (r) { return r['요청ID'] === 'q8l9qcq6'; }); })[0]");
    ok(ch && ch.done < ch.total, '체인 done ' + (ch && ch.done) + '/' + (ch && ch.total));
    // 두 번 돌려도 그대로
    const n0 = ob(G).length, rows0 = env.__ss.sheets['일정'].rows.length;
    G('atx1211_()');
    ok(ob(G).length === n0 && env.__ss.sheets['일정'].rows.length === rows0, '두 번째는 안 함');
  }
  // 막는 경우: 아무것도 안 바꾸고 실패 기록
  const blocked = (o, re, name) => {
    const { env, G, form } = setup(o);
    G('atx1211_()');
    const r11 = run(G, 'q8l9qcq6-2');
    ok(new RegExp(re).test(env.__props.get('ATX1211') || '') && /40 \(뽀짝오리\)$/.test(r11['명단 제목']) && Number(r11['목표인원']) === 40 && form.d === NOTICE(8, 9) && env.__ss.sheets['일정'].rows.length === 4, name + ' ' + env.__props.get('ATX1211'));
  };
  blocked({ day: [2026, 12, 12] }, '12/11이 아님', '날짜 지남');
  blocked({ got11: 19 }, '12\\.11 응답 19명', '12.11 19명');
  blocked({ got14: 1 }, '12\\.14 응답이 벌써', '12.14 응답 있음');
  blocked({ cfg: JSON.stringify({ base: 'zzz', total: 80 }) }, '일정 설정', '일정 설정 다름');
  // 세 번 실패하면 그만
  {
    const { env, G } = setup({ props: { ATX1211: '실패(a) 실패(b) 실패(c)' } });
    G('atx1211_()');
    ok(Number(run(G, 'q8l9qcq6-2')['목표인원']) === 40, '세 번 실패 뒤 안 함');
  }
  // 공지 덩어리 인원 고치기
  {
    const { G } = setup();
    ok(G('atxNotice_(' + JSON.stringify(NOTICE(8, 9)) + ', 10, 10)') === NOTICE(10, 10), 'atxNotice_');
    ok(G("atxNotice_('쿠팡 (8명)\\n칫솔', 10, 10)") === null, '손발·목 없으면 null');
  }
} catch (e) { fails.push('예외 ' + (e.stack || e)); }
if (fails.length) { console.log('atx1211 실패:\n- ' + fails.join('\n- ')); process.exit(1); }
console.log('atx1211 OK');
process.exit(0);
