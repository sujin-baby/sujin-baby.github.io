// (12/2 한 번) 이미 만든 방제 중 날짜 표기가 11/5 규칙(1·2·3일만 01·02·03)과 다른 것을 규칙대로 (사용자 "다 바꿔놔 통일성이없잖아")
//  + renameRun_이 '이미 함' 표시(리뷰비·페이백 요청 RVDAYREQ_, 방 취완 RVROOMDONE_ 등)도 새 방제로 복사  node datefmtren_test.js <Main.js>
const H = require('./harness'); const vm = require('vm');
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
const ns = t => String(t).replace(/\s+/g, '');
function setup() {
  const env = H.makeEnv({ main: process.argv[2], props: { OUTBOX_SORTED: '1', OUTBOX_FMT2: '1' } }); const G = k => vm.runInContext(k, env);
  const LH = G('LIST_HEADER'), PH = G('PLAN_HEAD'), mk = o => LH.map(h => o[h] !== undefined ? o[h] : '');
  env.__ss.sheets['진행목록'] = new H.Sheet('진행목록', [LH.slice(),
    mk({ '진행일': new Date(2026, 11, 1), '명단 제목': '#12.1 실 가짜마켓 손톱깎이2 (뽀짝오리)', '카톡방': '#12.1 실 가짜마켓 손톱깎이2', '시트ID': 'S1', '요청ID': 'aa-2', '목표인원': 2, '인원': 2, '총건수': 5, '진행 상태': '진행중', '택대': '' }),
    mk({ '진행일': new Date(2026, 11, 2), '명단 제목': '#택12.2 가짜상사 케이블타이 5 (뽀짝오리)', '카톡방': '#택12.2 가짜상사 케이블타이 5', '시트ID': 'S2', '요청ID': 'bb-3', '목표인원': 5, '인원': 5, '총건수': 30, '진행 상태': '진행중', '택대': 'Y' }),
    mk({ '진행일': new Date(2026, 11, 3), '명단 제목': '#택12.3실/빈 가짜 안마기5 (뽀짝오리)', '카톡방': '#택12.3실/빈 가짜 안마기5', '시트ID': 'S3', '요청ID': 'cc-6', '목표인원': 5, '인원': 5, '총건수': 50, '진행 상태': '진행중', '택대': 'Y' }),
    mk({ '진행일': new Date(2026, 11, 1), '명단 제목': '#12.01 다른상품 3 (뽀짝오리)', '카톡방': '#12.01 다른상품 3', '시트ID': 'S4', '요청ID': 'dd', '목표인원': 3, '인원': 3, '진행 상태': '진행중' }),
    mk({ '진행일': new Date(2026, 10, 3), '명단 제목': '#택11.3 오래된과일 황금향외 40 (뽀짝오리)', '카톡방': '#택11.3 오래된과일 황금향외 40', '시트ID': 'S5', '요청ID': 'ee', '목표인원': 40, '인원': 40, '진행 상태': '종료', '택대': 'Y' }),
    mk({ '진행일': new Date(2026, 11, 4), '명단 제목': '#12.4 실 가짜마켓 손톱깎이2 (뽀짝오리)', '카톡방': '#12.4 실 가짜마켓 손톱깎이2', '시트ID': 'S1', '요청ID': 'aa-4', '목표인원': 2, '인원': 0, '진행 상태': '진행예정' }),
    mk({ '진행일': new Date(2026, 11, 2), '명단 제목': '#12.3 옮기는중 상품2 (뽀짝오리)', '카톡방': '#12.3 옮기는중 상품2', '시트ID': 'S6', '요청ID': 'ff', '목표인원': 2, '인원': 0, '진행 상태': '진행중' }),
    mk({ '진행일': new Date(2026, 11, 2), '명단 제목': '#12.2 끝난상품 3 (뽀짝오리)', '카톡방': '#12.2 끝난상품 3', '시트ID': 'S7', '요청ID': 'gg', '목표인원': 3, '인원': 3, '진행 상태': '종료' })]);
  env.__ss.sheets['일정'] = new H.Sheet('일정', [PH.slice(),
    ['aa-2', '실 가짜마켓 손톱깎이', 2, new Date(2026, 11, 1), '#12.1 실 가짜마켓 손톱깎이1', '#12.1 실 가짜마켓 손톱깎이1 (뽀짝오리)', 1, '[]', '생성됨', '{}'],
    ['bb-3', '가짜상사 케이블타이', 3, new Date(2026, 11, 2), '#택12.2 가짜상사 케이블타이 5', '#택12.2 가짜상사 케이블타이 5 (뽀짝오리)', 5, '[]', '생성됨', '{}'],
    ['aa-5', '실 가짜마켓 손톱깎이', 5, new Date(2026, 11, 7), '#12.7 실 가짜마켓 손톱깎이2', '#12.7 실 가짜마켓 손톱깎이2 (뽀짝오리)', 2, '[]', '대기', '{}']]);
  env.__ss.sheets['보낼메시지'] = new H.Sheet('보낼메시지', [['ID', '보낼 날짜', '종류', '카톡방', '메시지', '보냄 체크'],
    ['o1', new Date(2026, 10, 30), '방 공지', '#12.1 실 가짜마켓 손톱깎이2', '공지 글 https://forms.gle/abc', '대기'],
    ['o2', new Date(2026, 10, 30), '방 공지', '#12.1 실 가짜마켓 손톱깎이2', '보낸 공지 글', '보냄'],
    ['o3', new Date(2026, 11, 2), '리뷰비 요청', '리뷰비시트', '12/2\t#택12.2 가짜상사 케이블타이 5\t5건\thttps://docs.google.com/spreadsheets/d/S2', '보냄'],
    ['o4', new Date(2026, 11, 2), '페이백 요청', '오리명단방(뽀짝)', '[전원 리뷰완료] #12.1 실 가짜마켓 손톱깎이2 페이백 요청드립니다!\n\n명단시트: https://x', '대기'],
    ['o5', new Date(2026, 11, 2), '명단 전달', '오리명단방', 'https://docs.google.com/spreadsheets/d/S9\n\n#12.1 실 가짜마켓 손톱깎이20 (뽀짝오리)', '보냄'],
    ['o6', new Date(2026, 11, 2), '취완', '#택12.2 가짜상사 케이블타이 5', '취완', '보냄'],
    ['o7', new Date(2026, 11, 2), '명단 전달', '오리명단방', 'https://docs.google.com/spreadsheets/d/S3\n\n#택12.3실/빈 가짜 안마기5 (뽀짝오리)', '보냄']]);
  env.__ss.sheets['배정'] = new H.Sheet('배정', [G('ASSIGN_HEAD').slice(), ['#택12.2 가짜상사 케이블타이 5 (뽀짝오리)', '가', '', '']]);
  env.__ss.sheets['폼수정'] = new H.Sheet('폼수정', [['진행 선택 →', '#택12.3실/빈 가짜 안마기5 (뽀짝오리)', '12.03(목) 내일']]);
  const P = env.__props;
  P.set('EDIT_MARKS', '#택12.3실/빈 가짜 안마기5 (뽀짝오리)|');
  P.set('RVDAYREQ_' + ns('#택12.2 가짜상사 케이블타이 5 (뽀짝오리)'), '1');
  P.set('RVROOMDONE_' + ns('#택12.2 가짜상사 케이블타이 5'), '1');
  P.set('RVMSG2_' + ns('#12.1 실 가짜마켓 손톱깎이2 (뽀짝오리)'), '1');
  P.set('NOLISTMSG_' + ns('#택12.3실/빈 가짜 안마기5'), '1');
  env.__pay = [];
  G("renameRunFiles_ = function () { __files.push(1); return []; }; updatePay_ = function () {}; payRename_ = function (a, b) { __pay.push(a + ' → ' + b); };"); env.__files = [];
  return { env, G };
}
// 1) 처음부터 끝까지
{
  const { env, G } = setup();
  let e = ''; try { G('dateFmtRen1_()'); } catch (x) { e = String(x.stack || x); }
  ok(!e, '오류 ' + e);
  const st = env.__props.get('DATEFMT_REN1') || '';
  ok(/^✓ .*3개 바꿈 · 보낸 메시지 방 2 · 글 3 · 일정 2 · 폼수정 B1$/.test(st), '기록 ' + st);
  const runs = G('readRuns_()'), t = runs.map(r => r['명단 제목']), room = runs.map(r => r['카톡방']);
  ok(t[0] === '#12.01 실 가짜마켓 손톱깎이2 (뽀짝오리)' && room[0] === '#12.01 실 가짜마켓 손톱깎이2', '12.1 → 12.01 ' + t[0] + ' / ' + room[0]);
  ok(t[1] === '#택12.02 가짜상사 케이블타이 5 (뽀짝오리)' && room[1] === '#택12.02 가짜상사 케이블타이 5', '택12.2 → 택12.02 ' + t[1]);
  ok(t[2] === '#택12.03실/빈 가짜 안마기5 (뽀짝오리)', '택12.3실/빈 → 택12.03실/빈 ' + t[2]);
  ok(t[3] === '#12.01 다른상품 3 (뽀짝오리)' && t[4] === '#택11.3 오래된과일 황금향외 40 (뽀짝오리)' && t[5] === '#12.4 실 가짜마켓 손톱깎이2 (뽀짝오리)' && t[6] === '#12.3 옮기는중 상품2 (뽀짝오리)' && t[7] === '#12.2 끝난상품 3 (뽀짝오리)',
    '규칙대로인 것·끝난 11.3·끝난 12.2·12.4·방제 날짜가 진행일과 다른 것은 그대로 ' + JSON.stringify(t.slice(3)));
  ok(runs[1]['택대'] === 'Y' && runs[2]['택대'] === 'Y' && runs[0]['택대'] === '', '택대 그대로');
  ok(Number(runs[0]['목표인원']) === 2 && Number(runs[1]['목표인원']) === 5 && Number(runs[2]['목표인원']) === 5, '목표인원 그대로');
  ok(env.__files.length === 0, '명단 시트·폼·폴더 이름은 안 바꿈');
  ok(JSON.stringify(env.__pay) === JSON.stringify(['#12.1 실 가짜마켓 손톱깎이2 → #12.01 실 가짜마켓 손톱깎이2', '#택12.2 가짜상사 케이블타이 5 → #택12.02 가짜상사 케이블타이 5', '#택12.3실/빈 가짜 안마기5 → #택12.03실/빈 가짜 안마기5']), '월급시트 줄 이름 ' + JSON.stringify(env.__pay));
  const OB = {}; env.__ss.sheets['보낼메시지'].rows.slice(1).forEach(r => { OB[r[0]] = r; });
  ok(OB.o1[3] === '#12.01 실 가짜마켓 손톱깎이2' && OB.o1[5] === '대기', '안 보낸 공지 방 ' + OB.o1[3]);
  ok(OB.o2[3] === '#12.01 실 가짜마켓 손톱깎이2' && OB.o2[5] === '보냄' && OB.o2[4] === '보낸 공지 글', '보낸 공지도 방 이름만 ' + JSON.stringify(OB.o2));
  ok(OB.o3[4] === '12/2\t#택12.02 가짜상사 케이블타이 5\t5건\thttps://docs.google.com/spreadsheets/d/S2' && OB.o3[3] === '리뷰비시트', '리뷰비 요청 글 속 방제 ' + JSON.stringify(OB.o3[4]));
  ok(/^\[전원 리뷰완료\] #12\.01 실 가짜마켓 손톱깎이2 페이백 요청드립니다!/.test(OB.o4[4]), '페이백 요청 글 속 방제 ' + JSON.stringify(OB.o4[4]));
  ok(/#12\.1 실 가짜마켓 손톱깎이20 /.test(OB.o5[4]), '방제 뒤에 숫자가 이어지면(다른 방제) 안 바꿈 ' + JSON.stringify(OB.o5[4]));
  ok(OB.o6[3] === '#택12.02 가짜상사 케이블타이 5', '보낸 취완 방 ' + OB.o6[3]);
  ok(/\n#택12\.03실\/빈 가짜 안마기5 \(뽀짝오리\)$/.test(OB.o7[4]), '명단 전달 글 속 방제 ' + JSON.stringify(OB.o7[4]));
  // 바꾼 글로도 진행을 찾음 (리뷰비 요청 → 진행: '취완 먼저' 막기·리뷰 취합 날짜)
  env.__y = OB.o3;
  ok(G("rvCollRunsOf_(__y, readRuns_()).length") === 1, '리뷰비 요청 글로 진행 찾음');
  ok(G("rvCollRunsOf_(['x', '', '취완', '#택12.02 가짜상사 케이블타이 5', '취완', '대기'], readRuns_()).length") === 1, '취완 방으로 진행 찾음');
  // 할 일 하나: 카톡방 이름 바꾸기 (오늘)
  const todo = env.__ss.sheets['보낼메시지'].rows.slice(1).filter(r => r[2] === '할 일');
  ok(todo.length === 1 && /^\[방제 바뀜\] 날짜 표기만 규칙대로/.test(todo[0][4]) && /#12\.1 실 가짜마켓 손톱깎이2 → #12\.01 실 가짜마켓 손톱깎이2\n#택12\.2 가짜상사 케이블타이 5 → #택12\.02 가짜상사 케이블타이 5\n#택12\.3실\/빈 가짜 안마기5 → #택12\.03실\/빈 가짜 안마기5$/.test(todo[0][4]),
    '카톡방 이름 할 일 ' + JSON.stringify(todo.map(r => r[4])));
  ok(todo.length === 1 && todo[0][1] instanceof Date && G('dayStart_')(todo[0][1]) === G('today_()').getTime(), '할 일은 오늘 ' + (todo[0] && todo[0][1]));
  // 일정 탭: 그 진행 줄 날짜만 (줄의 끝 숫자는 그 줄 것 그대로), 대기 12.7은 그대로
  const PL = env.__ss.sheets['일정'].rows.slice(1);
  ok(PL[0][4] === '#12.01 실 가짜마켓 손톱깎이1' && PL[0][5] === '#12.01 실 가짜마켓 손톱깎이1 (뽀짝오리)', '일정 12.1 줄 ' + JSON.stringify(PL[0].slice(4, 6)));
  ok(PL[1][4] === '#택12.02 가짜상사 케이블타이 5' && PL[1][5] === '#택12.02 가짜상사 케이블타이 5 (뽀짝오리)', '일정 12.2 줄 ' + JSON.stringify(PL[1].slice(4, 6)));
  ok(PL[2][4] === '#12.7 실 가짜마켓 손톱깎이2' && PL[2][8] === '대기', '대기 12.7 그대로');
  // 배정 탭, 폼수정 B1·불러온 표시
  ok(env.__ss.sheets['배정'].rows[1][0] === '#택12.02 가짜상사 케이블타이 5 (뽀짝오리)', '배정 탭 ' + env.__ss.sheets['배정'].rows[1][0]);
  ok(env.__ss.sheets['폼수정'].rows[0][1] === '#택12.03실/빈 가짜 안마기5 (뽀짝오리)' && env.__props.get('EDIT_MARKS') === '#택12.03실/빈 가짜 안마기5 (뽀짝오리)|', '폼수정 B1 ' + env.__ss.sheets['폼수정'].rows[0][1] + ' / ' + env.__props.get('EDIT_MARKS'));
  ok(G("editRun_(adminSs_().getSheetByName(EDIT_TAB))['요청ID']") === 'cc-6', '폼수정 B1로 진행 찾음');
  // '이미 함' 표시가 새 방제로도 (옛 것도 남김)
  const P = env.__props;
  ok(P.get('RVDAYREQ_' + ns('#택12.02 가짜상사 케이블타이 5 (뽀짝오리)')) === '1' && P.get('RVDAYREQ_' + ns('#택12.2 가짜상사 케이블타이 5 (뽀짝오리)')) === '1', '리뷰비 요청 넣음 표시');
  ok(P.get('RVROOMDONE_' + ns('#택12.02 가짜상사 케이블타이 5')) === '1' && P.get('RVROOMDONE_' + ns('#택12.2 가짜상사 케이블타이 5')) === '1', '방 취완 넣음 표시');
  ok(P.get('RVMSG2_' + ns('#12.01 실 가짜마켓 손톱깎이2 (뽀짝오리)')) === '1', '리뷰 가이드 넣음 표시');
  ok(P.get('NOLISTMSG_' + ns('#택12.03실/빈 가짜 안마기5')) === '1', '명단 전달 안 넣음 표시');
  ok(P.get('RVDAYREQ_' + ns('#12.01 실 가짜마켓 손톱깎이2 (뽀짝오리)')) == null, '없던 표시는 안 만듦');
  // 한 번만
  const n0 = env.__ss.sheets['보낼메시지'].rows.length;
  G('dateFmtRen1_()');
  ok(env.__ss.sheets['보낼메시지'].rows.length === n0 && env.__props.get('DATEFMT_REN1') === st, '두 번 안 돎');
}
// 2) 시간이 모자라면 다음 확인에 이어서 (할 일은 다 끝난 뒤 한 번)
{
  const { env, G } = setup();
  G('__ORI_T0 = Date.now() - 300000');
  G('dateFmtRen1_()');
  const st1 = env.__props.get('DATEFMT_REN1') || '';
  ok(/\(이어서: 3개 남음, 0개 바꿈/.test(st1) && !/^✓/.test(st1), '시간 모자람 기록 ' + st1);
  ok(!env.__ss.sheets['보낼메시지'].rows.some(r => r[2] === '할 일'), '끝나기 전엔 할 일 없음');
  ok(G('readRuns_()')[0]['명단 제목'] === '#12.1 실 가짜마켓 손톱깎이2 (뽀짝오리)', '아직 안 바꿈');
  G('__ORI_T0 = Date.now()');
  G('dateFmtRen1_()');
  const st2 = env.__props.get('DATEFMT_REN1') || '';
  ok(/^✓ .*3개 바꿈 · 보낸 메시지 방 2 · 글 3/.test(st2) && !/이어서/.test(st2), '이어서 끝냄 ' + st2);
  ok(env.__ss.sheets['보낼메시지'].rows.filter(r => r[2] === '할 일').length === 1, '할 일 하나');
  // 앞에서 일부만 바꾼 뒤 이어서 해도 보낸 메시지 방·글은 다 바뀜
  const OB = {}; env.__ss.sheets['보낼메시지'].rows.slice(1).forEach(r => { OB[r[0]] = r; });
  ok(OB.o2[3] === '#12.01 실 가짜마켓 손톱깎이2' && OB.o6[3] === '#택12.02 가짜상사 케이블타이 5', '보낸 방 이름 ' + OB.o2[3] + ' / ' + OB.o6[3]);
}
// 2b) 폼 제출이 잠금을 기다리면(WANT_LOCK) 새로 바꾸기는 멈추고 넘김 — '실패'로 안 셈
{
  const { env, G } = setup();
  G('__ORI_T0 = Date.now()');
  env.__props.set('WANT_LOCK', String(Date.now()));
  let e = ''; try { G('dateFmtRen1_()'); } catch (x) { e = String(x && x.stack || JSON.stringify(x)); }
  const st1 = env.__props.get('DATEFMT_REN1') || '';
  ok(!e && /\(이어서: 3개 남음, 0개 바꿈/.test(st1) && !/실패/.test(st1), '잠금 기다림 → 넘김 ' + e + ' / ' + st1);
  env.__props.delete('WANT_LOCK');
  G('dateFmtRen1_()');
  ok(/^✓ .*3개 바꿈/.test(env.__props.get('DATEFMT_REN1') || ''), '다음에 끝냄 ' + env.__props.get('DATEFMT_REN1'));
}
// 3) renameRun_ 자체: 새 방제 표시가 이미 있으면 덮지 않음, 방 취완 표시는 카톡방 이름 기준
{
  const { env, G } = setup();
  env.__props.set('RVDAYREQ_' + ns('#택12.02 가짜상사 케이블타이 5 (뽀짝오리)'), 'keep');
  G("__r = readRuns_()[1]");
  ok(G("renameRun_(__r, '#택12.02 가짜상사 케이블타이 5', '시험')") === true, '바꿈');
  ok(env.__props.get('RVDAYREQ_' + ns('#택12.02 가짜상사 케이블타이 5 (뽀짝오리)')) === 'keep', '이미 있는 새 표시는 그대로');
  ok(env.__props.get('RVROOMDONE_' + ns('#택12.02 가짜상사 케이블타이 5')) === '1', '방 취완 표시 복사');
}
// 4) 실제 17개 방제: 바꾼 뒤에도 20자 안 (카톡방 이름 한도), fitRoom20_이 안 자름
{
  const { G } = setup();
  const real = [['#12.3 실 로이시마켓 손톱깎이2', 3], ['#12.3 실 실버반석 전기면도기2', 3], ['#택12.3 로이시마켓 줄눈보수펜3', 3], ['#택12.3 김상사 케이블타이 5', 3], ['#택12.3실/빈 제르넬 안마기5', 3],
    ['#12.2 실 로이시마켓 손톱깎이2', 2], ['#12.2 실 실버반석 전기면도기2', 2], ['#택12.2 로이시마켓 줄눈보수펜3', 2], ['#택12.2 김상사 케이블타이 5', 2], ['#택12.2실/빈 제르넬 안마기5', 2], ['#12.2 실 디어누베 아기풋워머3', 2],
    ['#12.1 모디앤 여성발가락양말 2', 1], ['#택12.1 로이시마켓 줄눈보수펜3', 1], ['#택12.1 김상사 케이블타이 5', 1], ['#12.1 실 올데이지 리프팅밴드4', 1], ['#택12.1실/빈 제르넬 안마기5', 1], ['#12.1 실 디어누베 아기풋워머3', 1]];
  const rows = real.map((x, i) => ({ row: i + 2, '명단 제목': x[0] + ' (뽀짝오리)', '카톡방': x[0], '진행일': new Date(2026, 11, x[1]), '진행 상태': '진행중' }));
  const vmEnv = G('this'); vmEnv.__rr = rows;
  const tg = G('dateFmtTargets_(__rr)');
  ok(tg.length === 17, '17개 다 고를 것 ' + tg.length);
  tg.forEach(t => { ok(t.nb.length <= 20 && G('fitRoom20_')(t.nb) === t.nb && /\.0[123][ 실]/.test(t.nb) && G('dateTok_')(t.nb) === G('dateTok_')(t.old), '방제 ' + t.old + ' → ' + t.nb); });
}
console.log(fails.length ? 'XX 방제 날짜 표기 통일 시험 실패:\n- ' + fails.join('\n- ') : '✓ 방제 날짜 표기 통일 시험 통과 (17개, 보낸 메시지 방·글 속 방제·일정·폼수정 B1·이미 함 표시)');
process.exit(fails.length ? 1 : 0);
