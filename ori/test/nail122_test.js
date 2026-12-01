// (12/1 한 번) 실 로이시마켓 손톱깎이 '하루 진행 건수 1.2.2' → 12.1 1 · 12.2 2 · 12.3 2, 12.4·12.7 취소, 12.2 방제 그대로  node nail122_test.js <Main.js>
const H = require('./harness'); const vm = require('vm');
const env = H.makeEnv({ main: process.argv[2], props: { OUTBOX_SORTED: '1', OUTBOX_FMT2: '1' } }); const G = k => vm.runInContext(k, env);
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
const LH = G('LIST_HEADER'), mk = o => LH.map(h => o[h] !== undefined ? o[h] : '');
env.__ss.sheets['진행목록'] = new H.Sheet('진행목록', [LH.slice(),
  mk({ '진행일': new Date(2026, 11, 2), '명단 제목': '#12.2 실 가짜마켓 손톱깎이1 (뽀짝오리)', '카톡방': '#12.2 실 가짜마켓 손톱깎이1', '시트ID': 'N1', '요청ID': '50qw5ltd-2', '목표인원': 1, '인원': 0, '총건수': 5 }),
  mk({ '진행일': new Date(2026, 11, 1), '명단 제목': '#12.01 실 가짜마켓 손톱깎이1 (뽀짝오리)', '카톡방': '#12.01 실 가짜마켓 손톱깎이1', '시트ID': 'N1', '요청ID': '50qw5ltd', '목표인원': 1, '인원': 1, '총건수': 5 })]);
const PH = G('PLAN_HEAD');
env.__ss.sheets['일정'] = new H.Sheet('일정', [PH.slice(),
  ['50qw5ltd-2', '실 가짜마켓 손톱깎이', 2, new Date(2026, 11, 2), '#12.2 실 가짜마켓 손톱깎이1', '#12.2 실 가짜마켓 손톱깎이1 (뽀짝오리)', 1, '[[1,[1]]]', '생성됨', '{}'],
  ['50qw5ltd-3', '실 가짜마켓 손톱깎이', 3, new Date(2026, 11, 3), '#12.3 실 가짜마켓 손톱깎이1', '#12.3 실 가짜마켓 손톱깎이1 (뽀짝오리)', 1, '[[1,[1]]]', '대기', '{}'],
  ['50qw5ltd-4', '실 가짜마켓 손톱깎이', 4, new Date(2026, 11, 4), '#12.4 실 가짜마켓 손톱깎이1', '#12.4 실 가짜마켓 손톱깎이1 (뽀짝오리)', 1, '[[1,[1]]]', '대기', '{}'],
  ['50qw5ltd-5', '실 가짜마켓 손톱깎이', 5, new Date(2026, 11, 7), '#12.7 실 가짜마켓 손톱깎이1', '#12.7 실 가짜마켓 손톱깎이1 (뽀짝오리)', 1, '[[1,[1]]]', '대기', '{}'],
  ['other-2', '다른 상품', 2, new Date(2026, 11, 4), '#12.4 다른 상품1', '#12.4 다른 상품1 (뽀짝오리)', 1, '[]', '대기', '{}']]);
let e = ''; try { G('nail122_()'); } catch (x) { e = String(x.stack || x); }
ok(!e, '오류 ' + e);
const r2 = G("readRuns_().filter(function (y) { return y['요청ID'] === '50qw5ltd-2'; })[0]");
ok(Number(r2['목표인원']) === 2, '12.2 목표 2 ' + r2['목표인원']);
ok(G('bareTitle_')(r2['명단 제목']) === '#12.2 실 가짜마켓 손톱깎이1', '12.2 방제 그대로 ' + r2['명단 제목']);
const P = env.__ss.sheets['일정'].rows.slice(1);
ok(P[1][4] === '#12.3 실 가짜마켓 손톱깎이2' && P[1][5] === '#12.3 실 가짜마켓 손톱깎이2 (뽀짝오리)' && P[1][6] === 2 && P[1][7] === '[[2,[2]]]' && P[1][8] === '대기', '12.3 일정 2명 ' + JSON.stringify(P[1]));
ok(/^취소/.test(P[2][8]) && /^취소/.test(P[3][8]), '12.4·12.7 취소 ' + P[2][8] + ' / ' + P[3][8]);
ok(P[0][8] === '생성됨' && P[4][8] === '대기', '다른 줄은 그대로');
ok(/^✓ /.test(env.__props.get('NAIL122') || ''), '기록 ' + env.__props.get('NAIL122'));
// 12.2에 이미 3명이 들어왔으면 안 바꿈
const env2 = H.makeEnv({ main: process.argv[2] }); const G2 = k => vm.runInContext(k, env2);
env2.__ss.sheets['진행목록'] = new H.Sheet('진행목록', [LH.slice(),
  mk({ '진행일': new Date(2026, 11, 2), '명단 제목': '#12.2 실 가짜마켓 손톱깎이1 (뽀짝오리)', '시트ID': 'N1', '요청ID': '50qw5ltd-2', '목표인원': 1, '인원': 3, '총건수': 5 }),
  mk({ '진행일': new Date(2026, 11, 1), '명단 제목': '#12.01 실 가짜마켓 손톱깎이1 (뽀짝오리)', '시트ID': 'N1', '요청ID': '50qw5ltd', '목표인원': 1, '인원': 1, '총건수': 5 })]);
G2('nail122_()');
ok(/실패\(12\.2 응답 3명\)/.test(env2.__props.get('NAIL122') || ''), '응답 많으면 안 바꿈 ' + env2.__props.get('NAIL122'));
// 2) 방제 끝 숫자 = 목표인원이라 방제도 2로 (12/1 nail122b_: 이름이 1이면 진행목록 정리가 목표를 1로 되돌렸음)
{
  const env3 = H.makeEnv({ main: process.argv[2], props: { OUTBOX_SORTED: '1', OUTBOX_FMT2: '1' } }); const G3 = k => vm.runInContext(k, env3);
  env3.__ss.sheets['진행목록'] = new H.Sheet('진행목록', [LH.slice(),
    mk({ '진행일': new Date(2026, 11, 2), '명단 제목': '#12.2 실 가짜마켓 손톱깎이1 (뽀짝오리)', '카톡방': '#12.2 실 가짜마켓 손톱깎이1', '시트ID': 'N1', '요청ID': '50qw5ltd-2', '목표인원': 1, '인원': 0, '총건수': 5 })]);
  G3("renameRunFiles_ = function () { return []; }; updatePay_ = function () {}; payRename_ = function () {};");
  let e3 = ''; try { G3('nail122b_()'); } catch (x) { e3 = String(x.stack || x); }
  ok(!e3, '오류 ' + e3);
  const r = G3("readRuns_()[0]");
  ok(G3('bareTitle_')(r['명단 제목']) === '#12.2 실 가짜마켓 손톱깎이2' && Number(r['목표인원']) === 2, '방제 2·목표 2 ' + r['명단 제목'] + ' / ' + r['목표인원']);
  ok(/^✓ .*손톱깎이1 → .*손톱깎이2 · 목표 2/.test(env3.__props.get('NAIL122B') || ''), '기록 ' + env3.__props.get('NAIL122B'));
  // 진행목록 정리를 돌려도 2 그대로
  try { G3('normalizeRuns_()'); } catch (x) {}
  ok(Number(G3("readRuns_()[0]")['목표인원']) === 2, '정리 뒤에도 목표 2');
}
console.log(fails.length ? 'XX 손톱깎이 1·2·2 시험 실패:\n- ' + fails.join('\n- ') : '✓ 손톱깎이 하루 인원 1·2·2 시험 통과');
process.exit(fails.length ? 1 : 0);
