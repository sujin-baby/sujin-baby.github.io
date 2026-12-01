// (12/1) 의뢰서 원문을 그 의뢰 폴더에도 '의뢰서 원문.txt'로: 앞으로 만드는 진행 + 예전 진행(원문 남은 것)  node reqcopy_test.js <Main.js>
const H = require('./harness'); const vm = require('vm'); const fs = require('fs');
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
const mkEnv = () => {
  const env = H.makeEnv({ main: process.argv[2] }); const G = k => vm.runInContext(k, env);
  const store = new Map();
  env.CacheService.getScriptCache = () => ({ get: k => store.has(k) ? store.get(k) : null, put: (k, v) => store.set(k, v), getAll: ks => Object.fromEntries(ks.filter(k => store.has(k)).map(k => [k, store.get(k)])), remove: k => store.delete(k) });
  if (!env.MimeType) env.MimeType = { PLAIN_TEXT: 'text/plain' };
  // 드라이브: 폴더마다 파일 목록, 원문 파일(RQF_)은 '의뢰서 원문 (자동)' 폴더에
  const files = {}, folders = {}; let fid = 0, opens = 0;
  const mkFile = (name, t, parent) => { const id = 'F' + (++fid); const f = { name, t, parent, getId: () => id, getName: () => f.name, getBlob: () => ({ getDataAsString: () => f.t }) }; files[id] = f; return f; };
  const mkFolder = id => (folders[id] = { id, getFilesByName: n => { const l = Object.values(files).filter(x => x.parent === id && x.name === n); let i = 0; return { hasNext: () => i < l.length, next: () => l[i++] }; }, createFile: (n, t) => mkFile(n, t, id) });
  env.DriveApp.getFolderById = id => { opens++; if (!folders[id]) throw new Error('없는 폴더 ' + id); return folders[id]; };
  env.DriveApp.getFileById = id => { if (!files[id]) throw new Error('없는 파일'); return files[id]; };
  mkFolder('RAWDIR');
  const raw = (n, t) => { const f = mkFile(n + '.txt', t, 'RAWDIR'); env.__props.set('RQF_' + n, f.getId()); return f; };
  return { env, G, files, folders, mkFolder, raw, store, opens: () => opens };
};
const LONG = 'X'.repeat(25);
const FA = 'A' + LONG, FB = 'B' + LONG, FC = 'C' + LONG, FGONE = 'Z' + LONG;
const link = id => 'https://drive.google.com/drive/folders/' + id;
const inFolder = (files, id) => Object.values(files).filter(x => x.parent === id).map(x => x.name).sort();

{
  const { env, G, files, mkFolder, raw, store } = mkEnv();
  [FA, FB, FC].forEach(mkFolder);
  const LH = G('LIST_HEADER'), mk = o => LH.map(h => o[h] !== undefined ? o[h] : '');
  const textA = '#입금대행 시험 콜라비 10\n리뷰: 포토 5 / 텍스트 5\n키워드: 콜라비', textB = '#택 시험 사과 4\n하루 진행 건수: 1.2.2';
  raw('aaaa1111', textA); raw('bbbb2222', textB); raw('cccc3333', '진행 없는 원문');
  raw('dddd4444', textA);              // 같은 폴더에 같은 내용 원문이 또 (같은 의뢰를 다시 붙여넣음)
  raw('eeee5555', '같은 폴더 다른 의뢰서');
  raw('gggg7777', '폴더 없는 진행');
  env.__ss.sheets['진행목록'] = new H.Sheet('진행목록', [LH.slice(),
    mk({ '진행일': new Date(2026, 10, 30), '명단 제목': '#택11.30 시험 콜라비 10 (뽀짝오리)', '시트ID': 'S1', '요청ID': 'aaaa1111', '폴더 링크': link(FA) }),
    mk({ '진행일': new Date(2026, 11, 1), '명단 제목': '#택12.1 시험 콜라비 10 (뽀짝오리)', '시트ID': 'S1', '요청ID': 'next-S1-2026-12-01', '폴더 링크': link(FC) }),
    mk({ '진행일': new Date(2026, 11, 2), '명단 제목': '#택12.2 시험 사과 2 (뽀짝오리)', '시트ID': 'S2', '요청ID': 'bbbb2222-2', '폴더 링크': link(FB) }),
    mk({ '진행일': new Date(2026, 11, 3), '명단 제목': '#택12.3 시험 콜라비 5 (뽀짝오리)', '시트ID': 'S1', '요청ID': 'dddd4444', '폴더 링크': link(FA) }),
    mk({ '진행일': new Date(2026, 11, 4), '명단 제목': '#택12.4 시험 콜라비 5 (뽀짝오리)', '시트ID': 'S1', '요청ID': 'eeee5555', '폴더 링크': link(FA) }),
    mk({ '진행일': new Date(2026, 11, 5), '명단 제목': '#택12.5 폴더 없음 3 (뽀짝오리)', '시트ID': 'S9', '요청ID': 'gggg7777', '폴더 링크': '' })]);
  store.clear();
  const o = G('reqRawToFolders_(readRuns_())');
  ok(JSON.stringify(inFolder(files, FA)) === JSON.stringify(['의뢰서 원문 2.txt', '의뢰서 원문.txt']), '콜라비 폴더: 원문 + 다른 의뢰서는 2번 ' + JSON.stringify(inFolder(files, FA)));
  const fa1 = Object.values(files).find(x => x.parent === FA && x.name === '의뢰서 원문.txt'), fa2 = Object.values(files).find(x => x.parent === FA && x.name === '의뢰서 원문 2.txt');
  ok(fa1 && fa1.t === textA && fa2 && fa2.t === '같은 폴더 다른 의뢰서', '내용 그대로');
  ok(JSON.stringify(inFolder(files, FB)) === JSON.stringify(['의뢰서 원문.txt']) && Object.values(files).find(x => x.parent === FB).t === textB, '다음 날 진행(요청ID 뒤 -2)도 그 의뢰 폴더에');
  ok(inFolder(files, FC).length === 0, '자동 다음 일차(next-)는 안 봄');
  ok(o.put === 3 && o.same === 1 && o.wait === 2 && !o.err.length, '셈 ' + JSON.stringify(o));
  ['aaaa1111', 'bbbb2222', 'dddd4444', 'eeee5555'].forEach(n => ok(env.__props.get('RQCP_' + n) === '1', n + ' 넣음 표시'));
  ok(env.__props.get('RQCP_cccc3333') == null && env.__props.get('RQCP_gggg7777') == null, '진행·폴더 없으면 표시 없이 다음에 다시');
  ok(inFolder(files, 'RAWDIR').length === 6 && inFolder(files, 'RAWDIR').every(n => /^[a-z]{4}\d{4}\.txt$/.test(n)), '원본(의뢰서 원문 (자동))은 그대로');
  ok(/넣음 3 · 이미 있음 1 · 진행 없음 2/.test(env.__props.get('RQCP_LAST') || ''), '점검용 기록 ' + env.__props.get('RQCP_LAST'));
  ok(env.__notes().some(x => /의뢰서 원문 3개를 의뢰 폴더에 넣음/.test(x)), '기록 ' + JSON.stringify(env.__notes()));
  // 두 번째: 아무것도 안 늘어남
  const n0 = Object.keys(files).length, o2 = G('reqRawToFolders_(readRuns_())');
  ok(Object.keys(files).length === n0 && o2.put === 0 && o2.wait === 2, '두 번 돌아도 안 겹침 ' + JSON.stringify(o2));
  // 사용자가 폴더의 원문을 지워도 다시 안 만듦
  delete files[fa1.getId()];
  G('reqRawToFolders_(readRuns_())');
  ok(!inFolder(files, FA).includes('의뢰서 원문.txt'), '지운 건 안 되살림');
  // 나중에 진행이 생기면(생성기가 원문을 먼저 보냄) 그때 넣음
  const sh = env.__ss.sheets['진행목록'];
  sh.appendRow(mk({ '진행일': new Date(2026, 11, 6), '명단 제목': '#택12.6 늦게 3 (뽀짝오리)', '시트ID': 'S3', '요청ID': 'cccc3333', '폴더 링크': link(FC) }));
  const o3 = G('reqRawToFolders_(readRuns_())');
  ok(o3.put === 1 && inFolder(files, FC).join() === '의뢰서 원문.txt' && env.__props.get('RQCP_cccc3333') === '1', '늦게 생긴 진행도 ' + JSON.stringify(o3));
}

// 폴더를 못 열면 세 번까지만, 시간 넘으면 다음에, 15분 확인이 기다리면 비켜 줌
{
  const { env, G, files, mkFolder, raw, opens } = mkEnv();
  mkFolder(FA);
  const LH = G('LIST_HEADER'), mk = o => LH.map(h => o[h] !== undefined ? o[h] : '');
  raw('hhhh8888', '사라진 폴더'); raw('iiii9999', '시간 시험');
  env.__ss.sheets['진행목록'] = new H.Sheet('진행목록', [LH.slice(),
    mk({ '진행일': new Date(2026, 11, 1), '명단 제목': '#택12.1 사라짐 2 (뽀짝오리)', '시트ID': 'S1', '요청ID': 'hhhh8888', '폴더 링크': link(FGONE) }),
    mk({ '진행일': new Date(2026, 11, 1), '명단 제목': '#택12.1 시간 2 (뽀짝오리)', '시트ID': 'S2', '요청ID': 'iiii9999', '폴더 링크': link(FA) })]);
  const oT = G('reqRawToFolders_(readRuns_(), -1)');
  ok(oT.left === 2 && oT.put === 0 && inFolder(files, FA).length === 0 && opens() === 0, '시간 넘으면 드라이브 안 열고 다음에 ' + JSON.stringify(oT));
  ok(env.__props.get('RQCP_MORE') === '1', '남은 게 있으면 RQCP_MORE (5분 실행이 이어서)');
  ok(G("BG_TASKS.filter(function (t) { return t.k === 'rqcp'; }).length") === 1 && G("BG_TASKS.filter(function (t) { return t.k === 'rqcp'; })[0].due(PropertiesService.getScriptProperties())") === true, '5분 실행 rqcp는 RQCP_MORE 있을 때만');
  G('reqRawToFolders_(readRuns_())');
  ok(env.__props.get('RQCP_hhhh8888') === 'e1' && env.__props.get('RQCP_iiii9999') === '1', '못 연 폴더 e1, 다른 건 넣음');
  ok(env.__props.get('RQCP_MORE') == null, '다 넣으면 RQCP_MORE 지움');
  G('reqRawToFolders_(readRuns_())'); G('reqRawToFolders_(readRuns_())');
  ok(env.__props.get('RQCP_hhhh8888') === 'e3', '세 번 실패 → e3 ' + env.__props.get('RQCP_hhhh8888'));
  env.__props.set('RQCP_MORE', '1');
  const before = opens(); G('reqRawToFolders_(readRuns_())');
  ok(env.__props.get('RQCP_MORE') == null && G("BG_TASKS.filter(function (t) { return t.k === 'rqcp'; })[0].due(PropertiesService.getScriptProperties())") === false, '넣을 게 없으면 RQCP_MORE 지워 5분 실행 안 함');
  ok(opens() === before, 'e3 뒤로는 안 엶');
  // 15분 확인이 잠금을 기다리면 멈춤(던짐)
  raw('jjjj0000', '비켜 주기');
  env.__ss.sheets['진행목록'].appendRow(mk({ '진행일': new Date(2026, 11, 2), '명단 제목': '#택12.2 비켜 2 (뽀짝오리)', '시트ID': 'S4', '요청ID': 'jjjj0000', '폴더 링크': link(FA) }));
  env.__BG_LANE = 1; env.__props.set('CF_WANT', String(Date.now()));
  let thrown = null; try { G('reqRawToFolders_(readRuns_())'); } catch (e) { thrown = e; }
  ok(thrown && thrown.yieldLock, '15분 확인이 기다리면 비켜 줌');
  ok(env.__props.get('RQCP_jjjj0000') == null, '비켜 준 건 다음에');
  env.__BG_LANE = 0;
}

// 30분 정리에 들어 있음 + 비켜 줄 때 이 단계부터 다시 + 점검에 보임
{
  const src = fs.readFileSync(process.argv[2], 'utf8');
  const st = src.slice(src.indexOf('function slowTasks_('), src.indexOf("sp.deleteProperty('SLOW_I');"));
  ok(st.includes("if (go()) try { subTime_('정리: 의뢰서 원문 → 의뢰 폴더', function () { reqRawToFolders_(rr); });"), '30분 정리(slowTasks_)에서 돎');
  ok(/reqRawToFolders_\(rr\); \}\); \} catch \(e\) \{ if \(e && \(e\.yieldLock \|\| e\.bgLate\)\) \{ sp\.setProperty\('SLOW_I', String\(k\)\); throw e; \}/.test(st), '비켜 줄 때 SLOW_I를 이 단계로');
  ok(/'RQCP_LAST'/.test(src) && /keep\.rqcp = /.test(src), '점검(diag)에 RQCP_LAST·rqcp');
  ok(!/RQCP_/.test(src.slice(src.indexOf('function propsCleanup_('), src.indexOf('function propsCleanup_(') + 6000)), '속성 정리가 넣음 표시를 안 지움');
}

console.log(fails.length ? 'XX 의뢰서 원문 → 의뢰 폴더 시험 실패:\n- ' + fails.join('\n- ') : '✓ 의뢰서 원문 → 의뢰 폴더 시험 통과 (넣기·겹침 없음·늦은 진행·실패 세 번·비켜 주기)');
process.exit(fails.length ? 1 : 0);
