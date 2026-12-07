// 해 바뀜(1월에 보는 11·12월 방제): 보낸 메시지 정리(pruneOutbox_)·포토 탭 전달 끝 숨김(photoTabRows_)이 방제 날짜를 올해로 봐서 안 지워지던 것 (12/7)  node yearwrap_test.js <Main.js>
const H = require('./harness'); const vm = require('vm');
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
const RN = Date.now;
function env(y, m, d) {
  Date.now = () => new Date(y, m - 1, d, 10, 0).getTime();
  const e = H.makeEnv({ main: process.argv[2], props: { OUTBOX_SORTED: '1', OUTBOX_FMT2: '1' } }); const G = k => vm.runInContext(k, e);
  e.Date = new Proxy(Date, { construct: (T, a) => a.length ? new T(...a) : new T(Date.now()) });   // 스크립트 안 new Date()도 가짜 시각
  return { e, G };
}
const ids = ob => ob.rows.slice(1).filter(x => x[0]).map(x => x[0]);
try {
  // 1) 2027-01-04: 12월 방 보낸 메시지(보낸 지 오래됨)는 지움, 1월 앞으로 할 방은 보냈어도 남김, 아직 대기는 남김
  {
    const { e, G } = env(2027, 1, 4), ob = G('outboxSheet_()');
    ob.appendRow(['d1', new Date(2026, 11, 20), '방 공지', '#12.21 가 5', '지난 공지', '보냄']);
    ob.appendRow(['d2', new Date(2026, 10, 27), '방 공지', '#택11.28 나 3', '지난 공지', '보냄']);
    ob.appendRow(['k1', new Date(2026, 11, 31), '방 공지', '#1.8 다 2', '앞으로 할 방', '보냄']);
    ob.appendRow(['k2', new Date(2026, 11, 20), '방 공지', '#12.21 라 2', '안 보냄', '대기']);
    ob.appendRow(['k3', new Date(2027, 0, 3), '할 일', '내 할 일', '[방제 바뀜] #12.30 마 → #1.5 마', '보냄']);
    G('pruneOutbox_()');
    const L = ids(ob);
    ok(L.indexOf('d1') < 0 && L.indexOf('d2') < 0, '1월에 11·12월 방 보낸 메시지 지움 ' + JSON.stringify(L));
    ok(L.indexOf('k1') >= 0 && L.indexOf('k2') >= 0 && L.indexOf('k3') >= 0, '앞으로 할 방·대기·이틀 안 된 것은 남김 ' + JSON.stringify(L));
  }
  // 2) 12월 안에서는 예전 그대로 (12/7: 12/1 보낸 12.2 방은 지움, 12.20 방은 남김)
  {
    const { G } = env(2026, 12, 7), ob = G('outboxSheet_()');
    ob.appendRow(['a1', new Date(2026, 11, 1), '방 공지', '#12.2 가 5', '지난 공지', '보냄']);
    ob.appendRow(['a2', new Date(2026, 11, 1), '방 공지', '#12.20 나 5', '앞으로 할 방', '보냄']);
    ob.appendRow(['a3', new Date(2026, 11, 1), '방 공지', '#1.3 다 5', '내년 1월 방', '보냄']);
    G('pruneOutbox_()');
    const L = ids(ob);
    ok(L.indexOf('a1') < 0 && L.indexOf('a2') >= 0 && L.indexOf('a3') >= 0, '12월 안: 지난 방 지움·12.20 방 남김·내년 1월 방도 남김 (예전엔 1월 방을 올해 1월로 봐서 지움) ' + JSON.stringify(L));
  }
  // 3) 포토 탭: 1/4에 12/30 전달 끝난 진행은 안 보임, 1/3 전달 끝은 보임
  {
    const { e, G } = env(2027, 1, 4);
    const run = (t, d) => ({ '명단 제목': t + ' (뽀짝오리)', '카톡방': t, '진행일': d, '인원': 2, '포토': '유', '시트ID': 'S' + t.length, '진행 상태': '진행중' });
    const r1 = run('#12.28 가 2', new Date(2026, 11, 28)), r2 = run('#12.29 나나 2', new Date(2026, 11, 29));
    e.__props.set('RVSENT_' + G('photoKey_')(r1), '12/30 10:00');
    e.__props.set('RVSENT_' + G('photoKey_')(r2), '01/03 10:00');
    const rows = G('photoTabRows_')([r1, r2]).map(x => x.room);
    ok(rows.indexOf('#12.28 가 2') < 0, '12/30 전달 끝(닷새 전)은 안 보임 ' + JSON.stringify(rows));
    ok(rows.indexOf('#12.29 나나 2') >= 0, '1/3 전달 끝(어제)은 보임 ' + JSON.stringify(rows));
  }
} finally { Date.now = RN; }
console.log(fails.length ? 'XX 해 바뀜 시험 실패:\n- ' + fails.join('\n- ') : '✓ 해 바뀜: 1월에 11·12월 방 보낸 메시지 정리·포토 탭 전달 끝 숨김 시험 통과');
process.exit(fails.length ? 1 : 0);
