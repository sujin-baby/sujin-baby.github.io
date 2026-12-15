// 한눈에 Q칸 '내일로 미룸' (12/14): 신청 0명인 오늘·앞으로의 진행을 다음 진행일로  node dashmove_test.js <Main.js>
const H = require('./harness'); const vm = require('vm');
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
const C = '실 가짜 핫팩외';
const NOTICE = (a, b) => '★★★자정 ~ 오전 8시 20분 구매★★★\n안내\nhttps://forms.gle/X\n\n쿠팡 (' + a + '명)\n🐥상품명 : 가짜 손발 핫팩\n\n————————————————————————\n\n쿠팡 (' + b + '명)\n🐥상품명 : 가짜 목핫팩\n';
function setup(o) {
  o = o || {};
  Date.now = () => new Date(2026, 11, 14, 17, 40).getTime();   // 12/14 월
  const env = H.makeEnv({ main: process.argv[2], props: Object.assign({ OUTBOX_SORTED: '1', OUTBOX_FMT2: '1', DASH_SIG: 'x' }, o.props || {}) });
  env.Date = new Proxy(Date, { construct: (T, a) => a.length ? new T(...a) : new T(Date.now()) });
  const G = k => vm.runInContext(k, env);
  const LH = G('LIST_HEADER'), mk = x => LH.map(h => x[h] !== undefined ? x[h] : '');
  const base = { '시트ID': 'S1', '폼ID': 'F1', '시트 링크': 'https://docs.google.com/spreadsheets/d/S1/edit', '총건수': 80, '캠페인': C };
  const R = (day, t, id, goal, got, stt, k) => mk(Object.assign({}, base, { '진행일': new Date(2026, 11, day), '명단 제목': t + ' (뽀짝오리)', '카톡방': t, '요청ID': id, '목표인원': goal, '인원': got, '진행 상태': stt, '일차': k }, (o.close14 && id === 'q-3') ? { '마감 시각': new Date(2026, 11, 14, 15, 0) } : {}));
  env.__ss.sheets['진행목록'] = new H.Sheet('진행목록', [LH.slice(),
    R(15, '#12.15 ' + C + ' 17', 'q-4', 17, 0, '진행예정', 4),
    R(14, '#12.14 ' + C + ' 20', 'q-3', 20, o.col14 || 0, o.end14 ? '종료' : '진행중', 3),
    R(11, '#12.11 ' + C + ' 20', 'q-2', 20, 0, '진행중', 2)]);
  const PH = G('PLAN_HEAD');
  env.__ss.sheets['일정'] = new H.Sheet('일정', [PH.slice(),
    ['q-3', C, 3, new Date(2026, 11, 14), '#12.14 ' + C + ' 20', '#12.14 ' + C + ' 20 (뽀짝오리)', 20, '[]', '생성됨', '{}'],
    ['q-4', C, 4, new Date(2026, 11, 15), '#12.15 ' + C + ' 17', '#12.15 ' + C + ' 17 (뽀짝오리)', 17, '[]', '생성됨', '{}']]);
  const form = { d: null };
  env.FormApp = { openById: () => ({ getDescription: () => form.d, setDescription: x => { form.d = x; } }) };
  env.__got = o.got || {};
  G("renameRunFiles_ = function () { globalThis.__FILE_REN = 1; return []; }; updatePay_ = function () {}; payRename_ = function () {}; payTabsNow_ = function () { return []; };" +
    "runCount_ = function (runs, r) { if (globalThis.__gotErr) throw new Error('읽기 실패'); return globalThis.__got[r['요청ID']] || 0; };");
  if (o.gotErr) G('globalThis.__gotErr = true');
  G('queueMsg_(' + JSON.stringify('#12.14 ' + C + ' 20') + ', ' + JSON.stringify(NOTICE(10, 10)) + ", '방 공지')");
  G('queueMsg_(' + JSON.stringify('#12.15 ' + C + ' 17') + ', ' + JSON.stringify(NOTICE(8, 9)) + ", '방 공지')");
  form.d = o.desc !== undefined ? o.desc : G('formDesc_(' + JSON.stringify(NOTICE(8, 9)) + ')');
  return { env, G, form };
}
const ob = G => G("(function () { const o = outboxSheet_(), l = o.getLastRow(); return l < 2 ? [] : o.getRange(2, 1, l - 1, 6).getValues(); })()");
const run = (G, id) => G("readRuns_().filter(function (y) { return y['요청ID'] === '" + id + "'; })[0]");
const T14 = '#12.14 ' + C + ' 20';
const unchanged = (G, form, d0, m) => {
  ok(run(G, 'q-3')['명단 제목'] === T14 + ' (뽀짝오리)' && run(G, 'q-4')['명단 제목'] === '#12.15 ' + C + ' 17 (뽀짝오리)', m + ': 방제 그대로여야 함');
  ok(form.d === d0, m + ': 폼 설명 그대로여야 함');
};
try {
  // 1) 정상: 12.14(0명) → 12.15, 뒤 12.15 → 12.16, 폼 설명은 새 12.15 공지(10·10)로
  {
    const { env, G, form } = setup();
    let m = ''; try { m = G('dashPostpone_(' + JSON.stringify(T14) + ')'); } catch (x) { m = 'ERR ' + (x.stack || x); }
    ok(/^✓ 진행일 바꿈/.test(m), '메시지 ' + m);
    const a = run(G, 'q-3'), b = run(G, 'q-4');
    ok(a['명단 제목'] === '#12.15 ' + C + ' 20 (뽀짝오리)' && a['진행일'].getDate() === 15, '12.14 → 12.15: ' + a['명단 제목']);
    ok(b['명단 제목'] === '#12.16 ' + C + ' 17 (뽀짝오리)' && b['진행일'].getDate() === 16, '12.15 → 12.16: ' + b['명단 제목']);
    ok(a['진행 상태'] === '진행예정', '상태 진행예정: ' + a['진행 상태']);
    ok(Number(a['목표인원']) === 20 && Number(b['목표인원']) === 17, '목표 그대로');
    ok(run(G, 'q-2')['명단 제목'] === '#12.11 ' + C + ' 20 (뽀짝오리)', '앞 진행 안 건드림');
    ok(!G('globalThis.__FILE_REN') && !G('globalThis.__NO_FILE_RENAME'), '명단 시트·폼 이름 안 바꿈, 깃발 풀림');
    ok(form.d === G('formDesc_(' + JSON.stringify(NOTICE(10, 10)) + ')'), '폼 설명 = 12.15(10·10) 공지: ' + String(form.d).slice(0, 80));
    const rooms = ob(G).filter(v => v[2] === '방 공지').map(v => String(v[3]));
    ok(rooms.indexOf('#12.15 ' + C + ' 20') >= 0 && rooms.indexOf('#12.16 ' + C + ' 17') >= 0 && rooms.indexOf(T14) < 0, '공지 방 ' + rooms.join('|'));
    const todo = ob(G).filter(v => String(v[4]).indexOf('방제 바뀜') >= 0).map(v => String(v[4])).join('\n');
    ok(todo.indexOf(T14) >= 0 && todo.indexOf('#12.15 ' + C + ' 17') >= 0, '카톡방 할 일 2개: ' + todo.slice(0, 200));
    const plans = env.__ss.sheets['일정'].rows.slice(1).map(x => x[4] + '@' + x[3].getDate());
    ok(plans.join(',') === '#12.15 ' + C + ' 20@15,#12.16 ' + C + ' 17@16', '일정 ' + plans.join(','));
    ok(env.__props.get('DASH_SIG') === undefined, '한눈에 다시 그리기');
  }
  // 2) 신청이 있으면 안 미룸 (폼에서 센 것 / 진행목록 인원 / 셀 수 없음)
  for (const [o, nm] of [[{ got: { 'q-3': 1 } }, '폼 1명'], [{ col14: 2 }, '진행목록 2명'], [{ gotErr: true }, '못 셈']]) {
    const { G, form } = setup(o), d0 = form.d;
    const m = G('dashPostpone_(' + JSON.stringify(T14) + ')');
    ok(/^⚠/.test(m), nm + ' 거절 메시지: ' + m);
    unchanged(G, form, d0, nm);
  }
  // 3) 지난 진행·종료·없는 방제는 안 미룸
  {
    const { G, form } = setup(), d0 = form.d;
    ok(/지난 진행/.test(G('dashPostpone_(' + JSON.stringify('#12.11 ' + C + ' 20') + ')')), '지난 진행 거절');
    ok(run(G, 'q-2')['명단 제목'] === '#12.11 ' + C + ' 20 (뽀짝오리)', '지난 진행 그대로');
    ok(/못 찾았/.test(G("dashPostpone_('#12.14 없는 진행 3')")), '없는 방제');
    ok(/진행 줄이 아니/.test(G("dashPostpone_('■ 명단')")), '덩어리 줄');
    unchanged(G, form, d0, '지난/없음');
  }
  {
    const { G, form } = setup({ end14: true }), d0 = form.d;
    ok(/종료/.test(G('dashPostpone_(' + JSON.stringify(T14) + ')')), '종료 거절');
    unchanged(G, form, d0, '종료');
  }
  // 4) 손으로 고친 폼 설명은 그대로 (날짜는 옮김)
  {
    const { G, form } = setup({ desc: '수진 님이 직접 쓴 설명' });
    const m = G('dashPostpone_(' + JSON.stringify(T14) + ')');
    ok(run(G, 'q-3')['명단 제목'] === '#12.15 ' + C + ' 20 (뽀짝오리)', '옮김');
    ok(form.d === '수진 님이 직접 쓴 설명' && /폼 설명은 그대로/.test(m), '손 설명 그대로: ' + m);
  }
  // 5) 한눈에 칸 체크(onAdminEditInner_) → 미루고 체크 풀기, 체크 해제는 아무것도 안 함
  {
    const { env, G } = setup();
    const dash = G('DASH_TAB'), sh = new H.Sheet(dash, [['진행일', '방제'], [new Date(2026, 11, 14), T14]]);
    env.__ss.sheets[dash] = sh;
    env.__ev = { value: 'FALSE', source: { toast: () => {} }, range: sh.getRange(2, 17) };
    sh.getRange(2, 17).setValue(false);
    G('onAdminEditInner_(globalThis.__ev)');
    ok(run(G, 'q-3')['명단 제목'] === T14 + ' (뽀짝오리)', '체크 해제는 안 옮김');
    sh.getRange(2, 17).setValue(true); env.__ev.value = 'TRUE';
    let toast = ''; env.__ev.source.toast = (x) => { toast = x; };
    G('onAdminEditInner_(globalThis.__ev)');
    ok(run(G, 'q-3')['명단 제목'] === '#12.15 ' + C + ' 20 (뽀짝오리)', '체크 → 옮김');
    ok(sh.getRange(2, 17).getValue() === false, '체크 풀림');
    ok(/^✓/.test(toast), '알림 ' + toast);
  }
  // 6) 한눈에 다시 그리기: Q칸 머리글, 오늘·앞으로 진행만 체크칸(false), 지난 진행은 빈칸
  {
    const { env, G } = setup();
    const dsh0 = new H.Sheet(G('DASH_TAB'), [[]]); env.__ss.sheets[G('DASH_TAB')] = dsh0;
    dsh0.getRange(13, 17).setValue('· 옛 확인 결과 글');   // 12/15 전 Q칸 확인 결과 자리
    let e = ''; try { G('buildDashboard_(true)'); } catch (x) { e = String(x.stack || x); }
    ok(!e, '한눈에 오류 ' + e);
    const sh = env.__ss.sheets[G('DASH_TAB')];
    ok(sh.getRange(1, 17).getValue() === '내일로 미룸', '머리글 ' + sh.getRange(1, 17).getValue());
    const got = {}; for (let i = 2; i <= 4; i++) got[String(sh.getRange(i, 2).getValue())] = sh.getRange(i, 17).getValue();
    ok(sh.getRange(13, 17).getValue() === '', '옛 확인 결과 글 지움: ' + sh.getRange(13, 17).getValue());
    // 15분 확인 결과는 R칸 (Q칸 체크칸을 안 덮음)
    G("report_('시험', true)");
    ok(/자동 확인|시험/.test(String(sh.getRange(1, 18).getValue())), '확인 결과 R1: ' + sh.getRange(1, 18).getValue());
    ok(sh.getRange(1, 17).getValue() === '내일로 미룸' && sh.getRange(2, 17).getValue() === false, '확인 결과가 Q칸을 안 덮음: ' + sh.getRange(1, 17).getValue() + '/' + sh.getRange(2, 17).getValue());
    ok(got[T14] === false && got['#12.15 ' + C + ' 17'] === false && got['#12.11 ' + C + ' 20'] === '', 'Q칸 ' + JSON.stringify(got));
  }
  // 7) 체크칸은 미룰 수 있는 줄만: 오늘 신청 있는 줄·마감한(진행완료) 줄은 빈칸
  for (const [o, nm] of [[{ col14: 3 }, '신청 3명'], [{ close14: true }, '마감함']]) {
    const { env, G } = setup(o);
    G('buildDashboard_(true)');
    const sh = env.__ss.sheets[G('DASH_TAB')], got = {};
    for (let i = 2; i <= 4; i++) got[String(sh.getRange(i, 2).getValue())] = sh.getRange(i, 17).getValue();
    ok(got[T14] === '' && got['#12.15 ' + C + ' 17'] === false, nm + ': Q칸 ' + JSON.stringify(got));
  }
} catch (x) { fails.push('예외 ' + (x.stack || x)); }
console.log(fails.length ? 'XX 내일로 미룸 시험 실패\n' + fails.join('\n') : '✓ 내일로 미룸 시험 통과');
process.exit(fails.length ? 1 : 0);
