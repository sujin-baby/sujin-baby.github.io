// (12/9 한 번) 실버반석 전기면도기 다시 받은 의뢰서(12.14~18, 하루 2, 총 10)를 새 폼·명단 시트로 등록 + 일정 저장 방제 20자  node svb1214_test.js <Main.js>
const H = require('./harness'); const vm = require('vm');
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
const RN = Date.now;
const TPL = ['가격이 높으면 사지 마세요!', '▶ 리뷰는 배송완료 후 7일 이내 작성', '', '☆★☆★ 양식 작성 폼 ☆★☆★', '(구글폼 링크)', '', '링크타고 검색▼', 'https://coupa.ng/xxxx',
  '🐥판매처 : 실버반석', '🐥상품명 : 가짜 휴대용 전동 면도기 전기 면도기', '🐥상품번호 : 9818672333 - 2940***7585', '🐥★키워드 : 전기면도기', '🐥위치 : 1p', '🐥옵션 : x', '🐥가격 : 35,280', '🐥리뷰 : 원고대기 !!'].join('\n');
const CFG = { type: '입대', takdae: false, realship: true, platform: '쿠팡', prices: '35280', croom: '가짜업체방', shop: '실버반석', photo: '', opts: 'x', desc: TPL, slot2: '자정 ~ 오전 8시 20분 구매', total: 10, camp: '실 실버반석 전기면도기', base: 'i0yu0myd', weekend: false };
function setup(o) {
  o = o || {};
  const [y, m, d] = o.day || [2026, 12, 9];
  Date.now = () => new Date(y, m - 1, d, 17, 0).getTime();
  const env = H.makeEnv({ main: process.argv[2], props: Object.assign({ OUTBOX_SORTED: '1', OUTBOX_FMT2: '1', RV_S1: '{"kind":"photo","mix":"포토대기 10"}', PURL_S1: 'https://example.com/p', THUMB_S1: 'https://example.com/t.jpg' }, o.props || {}) });
  env.Date = new Proxy(Date, { construct: (T, a) => a.length ? new T(...a) : new T(Date.now()) });
  const G = k => vm.runInContext(k, env);
  const LH = G('LIST_HEADER'), mk = x => LH.map(h => x[h] !== undefined ? x[h] : '');
  const base = (k, dd, id, st) => mk({ '진행일': new Date(2026, 11, dd), '명단 제목': '#12.' + dd + ' 실 실버반석 전기면도기 2 (뽀짝오리)', '카톡방': '#12.' + dd + ' 실 실버반석 전기면도기 2', '시트ID': 'S1', '폼ID': 'F1', '폼 링크': 'https://forms.gle/OLD', '요청ID': id, '목표인원': 2, '인원': st === '진행예정' ? 0 : 2, '총건수': 10, '진행 상태': st, '일차': k, '캠페인': '실 실버반석 전기면도기', '업체': '실버반석', '실배송': 'Y' });
  env.__ss.sheets['진행목록'] = new H.Sheet('진행목록', [LH.slice(), base(3, 10, 'i0yu0myd-3', '진행예정'), base(2, 9, 'i0yu0myd-2', '진행중'), base(1, 8, 'i0yu0myd', '진행중')].concat(o.extraRuns ? o.extraRuns(mk) : []));
  const PH = G('PLAN_HEAD');
  const plans = [PH.slice(),
    ['i0yu0myd-4', '실 실버반석 전기면도기', 4, new Date(2026, 11, 11), '#12.11 실 실버반석 전기면도기 2', '#12.11 실 실버반석 전기면도기 2 (뽀짝오리)', 2, '[[2,[],"",null]]', '대기', JSON.stringify(CFG)]];
  if (!o.noP5) plans.push(['i0yu0myd-5', '실 실버반석 전기면도기', 5, new Date(2026, 11, 14), '#12.14 실 실버반석 전기면도기 2', '#12.14 실 실버반석 전기면도기 2 (뽀짝오리)', 2, o.cnt || '[[2,[],"",null]]', '대기', JSON.stringify(Object.assign({}, CFG, o.cfg || {}))]);
  env.__ss.sheets['일정'] = new H.Sheet('일정', plans);
  // 구글 함수 흉내: blob·base64(웹 안전)·파일
  G(`Utilities.newBlob = function (x) { return { getBytes: function () { return Array.from(Buffer.from(String(x), 'utf8')); }, getDataAsString: function () { return Buffer.from(x).toString('utf8'); } }; };
     Utilities.base64EncodeWebSafe = function (b) { return Buffer.from(b).toString('base64url'); };
     Utilities.base64DecodeWebSafe = function (s) { return Array.from(Buffer.from(s, 'base64url')); };
     globalThis.MimeType = { PLAIN_TEXT: 'text/plain' };
     globalThis.__FILES = [];
     rootFolder_ = function () { const fo = { getFilesByName: function () { return { hasNext: function () { return false; } }; }, createFile: function (n, t) { __FILES.push([n, t]); return { getId: function () { return 'FILE1'; } }; } };
       return { getFoldersByName: function () { return { hasNext: function () { return false; } }; }, createFolder: function () { return fo; } }; };
     reqRawOf_ = function (n) { return n === 'i0yu0myd' ? '#입금대행 실배 35280 원고제공\\n1. 검색 키워드 : 전기면도기\\n3. 총 결제하신 건수 : 10\\n' : ''; };`);
  env.Buffer = Buffer;
  // 진행 만들기: 받은 값을 적어 두고, 진행목록에 새 줄 + 일정 저장(진짜 savePlan_)
  G(`globalThis.__D = []; createRunInner_ = function (d) { __D.push(JSON.parse(JSON.stringify(d)));
       const LH = LIST_HEADER, rec = { '진행일': new Date(d.date + 'T00:00:00'), '명단 제목': d.title, '카톡방': d.room, '시트ID': ${o.attach ? "'S1'" : "'S2'"}, '폼ID': 'F2', '폼 링크': 'https://forms.gle/NEW', '요청ID': d.n, '목표인원': 2, '인원': 0, '총건수': d.total, '진행 상태': '진행예정', '일차': 1, '캠페인': d.camp };
       ensureListSheet_().appendRow(LH.map(function (h) { return rec[h] !== undefined ? rec[h] : ''; }));
       ${o.noPlan ? '' : 'if (d.plan) savePlan_(d);'} return { notice: d.desc }; };`);
  G("renameRunFiles_ = function () { return []; }; updatePay_ = function () {}; payRename_ = function () {};");
  return { env, G };
}
const plansOf = env => env.__ss.sheets['일정'].rows.slice(1);
try {
  // 1) 등록
  {
    const { env, G } = setup();
    let e = ''; try { G('svb1214_()'); } catch (x) { e = String(x.stack || x); }
    ok(!e, '오류 ' + e);
    const D = G('__D');
    ok(D.length === 1, '한 번 만듦 ' + D.length);
    const d = D[0] || {};
    ok(d.title === '#12.14 실 실버반석 전동면도기2 (뽀짝오리)' && d.room === '#12.14 실 실버반석 전동면도기2' && d.fname === d.room, '방제 ' + d.title + ' / ' + d.room);
    ok(d.n === 'svb1214a' && d.day === 1 && d.total === 10 && d.daily === '2' && d.date === '2026-12-14' && d.camp === '실 실버반석 전동면도기', '1일차 값 ' + JSON.stringify([d.n, d.day, d.total, d.daily, d.date, d.camp]));
    ok(d.realship === true && d.takdae === false && d.weekend === false && d.shop === '실버반석' && d.prices === '35280' && d.croom === '가짜업체방' && d.platform === '쿠팡' && d.type === '입대', '설정 그대로 ' + JSON.stringify(d).slice(0, 300));
    ok(!d.reuse && !d.sheetId, '새 폼·명단 시트 (앞 의뢰에 안 붙음)');
    ok(d.slot === '자정 ~ 오전 8시 20분 구매' && d.slot2 === d.slot, '구매 시간 ' + d.slot);
    ok(/\(구글폼 링크\)/.test(d.desc) && !/forms\.gle/.test(d.desc) && /9818672333/.test(d.desc) && /35,280/.test(d.desc), '공지 틀 ' + d.desc);
    ok(d.rv === '{"kind":"photo","mix":"포토대기 10"}' && d.urls === 'https://example.com/p' && d.thumb === 'https://example.com/t.jpg', '리뷰·상품 주소·썸네일 ' + [d.rv, d.urls, d.thumb]);
    // 일정 4일 (12.15~18), 방제 20자 안
    const P = plansOf(env), mine = P.filter(x => /^svb1214a-/.test(x[0]));
    ok(mine.length === 4, '일정 4줄 ' + mine.length);
    const want = [15, 16, 17, 18];
    mine.forEach((x, i) => {
      ok(x[0] === 'svb1214a-' + (i + 2) && x[2] === i + 2 && x[3].getDate() === want[i] && x[4] === '#12.' + want[i] + ' 실 실버반석 전동면도기2' && x[5] === '#12.' + want[i] + ' 실 실버반석 전동면도기2 (뽀짝오리)' && x[6] === 2 && x[7] === '[[2,[],"",null]]' && x[8] === '대기', '일정 ' + JSON.stringify(x.slice(0, 9)));
      const c = JSON.parse(x[9]);
      ok(c.base === 'svb1214a' && c.camp === '실 실버반석 전동면도기' && c.total === 10 && c.realship === true && !c.weekend && /\(구글폼 링크\)/.test(c.desc), '일정 설정 ' + x[9].slice(0, 200));
      ok(x[4].length <= 20, '방제 20자 ' + x[4]);
    });
    // 앞 의뢰 일정은 그대로
    const p5 = P.filter(x => x[0] === 'i0yu0myd-5')[0];
    ok(p5 && p5[4] === '#12.14 실 실버반석 전기면도기 2' && p5[8] === '대기' && JSON.parse(p5[9]).base === 'i0yu0myd', '앞 의뢰 12.14 일정 그대로');
    // 의뢰서 원문 (앞 의뢰 원문 + 이번 날짜)
    const F = G('__FILES');
    ok(F.length === 1 && F[0][0] === 'svb1214a.txt' && /9818672333|35280/.test(F[0][1]) && /14~18일까지 5일간 2건씩/.test(F[0][1]), '원문 ' + JSON.stringify(F));
    ok(env.__props.get('RQF_svb1214a') === 'FILE1', '원문 파일 기억');
    ok(/^✓ .*#12\.14 실 실버반석 전동면도기2 새 폼 https:\/\/forms\.gle\/NEW \+ 일정 12-15,12-16,12-17,12-18 · 원문$/.test(env.__props.get('SVB1214B') || ''), '기록 ' + env.__props.get('SVB1214B'));
    // 두 캠페인이 섞이지 않음: 같은 날이어도 캠페인 이름이 다름
    ok(!G("sameRunTitle_('#12.14 실 실버반석 전동면도기2', '#12.14 실 실버반석 전기면도기 2')") && G("campKey_('#12.14 실 실버반석 전동면도기2')") !== G("campKey_('#12.14 실 실버반석 전기면도기 2')"), '캠페인 이름 다름');
    // 두 번째는 안 함
    G('svb1214_()');
    ok(G('__D').length === 1 && plansOf(env).filter(x => /^svb1214a-/.test(x[0])).length === 4, '두 번째는 안 만듦');
    ok(/^✓/.test(env.__props.get('SVB1214B')), '두 번째 기록 ✓');
    // 다음 일차 만들기(12.14 전 금요일 0시)가 새 의뢰 2일차를 새 명단 시트로 (앞 의뢰와 안 섞임)
    Date.now = () => new Date(2026, 11, 15, 0, 5).getTime();
    G("setRun_(readRuns_().filter(function (y) { return y['요청ID'] === 'svb1214a'; })[0].row, '진행 상태', '진행중')");
    G('__D.length = 0');
    try { G('makeDueDays_()'); } catch (x) { ok(false, '다음 일차 오류 ' + (x.stack || x)); }
    const D2 = G('__D').filter(x => x.n === 'svb1214a-2')[0];
    ok(D2 && D2.title === '#12.15 실 실버반석 전동면도기2 (뽀짝오리)' && D2.reuse && D2.reuse['시트ID'] === 'S2' && D2.sheetId === 'S2', '2일차는 새 명단 시트 ' + JSON.stringify(D2 && [D2.title, D2.sheetId]));
  }
  // 2) 막는 경우: 앞 의뢰 12.14 일정 없음 / 12.14가 됨 / 일정 인원 칸이 다름 / 앞 의뢰 시트에 붙음 / 일정 저장 실패
  {
    const a = setup({ noP5: 1 }); a.G('svb1214_()');
    ok(a.G('__D').length === 0 && /실패\(앞 의뢰 12\.14 일정 없음\)/.test(a.env.__props.get('SVB1214B')), '일정 없으면 안 만듦 ' + a.env.__props.get('SVB1214B'));
    const b = setup({ day: [2026, 12, 14] }); b.G('svb1214_()');
    ok(b.G('__D').length === 0 && /12\.14가 됨/.test(b.env.__props.get('SVB1214B')), '12.14면 안 만듦');
    const c = setup({ cnt: '[[1,[],"",null]]' }); c.G('svb1214_()');
    ok(c.G('__D').length === 0 && /일정 인원 칸/.test(c.env.__props.get('SVB1214B')), '인원 칸 다르면 안 만듦');
    const c2 = setup({ cfg: { desc: TPL.replace('(구글폼 링크)', 'https://forms.gle/OLD') } }); c2.G('svb1214_()');
    ok(c2.G('__D').length === 0 && /폼 링크 자리/.test(c2.env.__props.get('SVB1214B')), '공지 틀에 옛 폼 링크면 안 만듦');
    const c3 = setup({ cfg: { base: 'zzz' } }); c3.G('svb1214_()');
    ok(c3.G('__D').length === 0 && /설정이 예상과 다름/.test(c3.env.__props.get('SVB1214B')), '다른 의뢰 설정이면 안 만듦');
    const e = setup({ attach: 1 }); e.G('svb1214_()');
    ok(/앞 의뢰 시트·폼에 붙음/.test(e.env.__props.get('SVB1214B')), '앞 의뢰 시트에 붙으면 실패 기록 ' + e.env.__props.get('SVB1214B'));
    const f = setup({ noPlan: 1 }); f.G('svb1214_()');
    ok(/일정 0개/.test(f.env.__props.get('SVB1214B')), '일정 저장 안 되면 실패 ' + f.env.__props.get('SVB1214B'));
    f.G('svb1214_()');
    ok(f.G('__D').length === 1 && /진행은 있는데 일정 0개/.test(f.env.__props.get('SVB1214B')), '다시 돌아도 또 안 만들고 실패만 ' + f.env.__props.get('SVB1214B'));
    const g = setup({ extraRuns: mk => [mk({ '진행일': new Date(2026, 11, 14), '명단 제목': '#12.14 실 실버반석 전동면도기2 (뽀짝오리)', '카톡방': '#12.14 실 실버반석 전동면도기2', '시트ID': 'S9', '요청ID': 'zz', '진행 상태': '진행예정', '일차': 1 })] });
    g.G('svb1214_()');
    ok(g.G('__D').length === 0 && /같은 이름 진행 있음/.test(g.env.__props.get('SVB1214B')), '같은 방제 진행 있으면 안 만듦');
    // 끝난 진행이어도 같은 캠페인 이름(날짜·끝 숫자만 다름)이면 안 만듦
    const g2 = setup({ extraRuns: mk => [mk({ '진행일': new Date(2026, 10, 20), '명단 제목': '#11.20 실 실버반석 전동면도기3 (뽀짝오리)', '카톡방': '#11.20 실 실버반석 전동면도기3', '시트ID': 'S8', '요청ID': 'yy', '진행 상태': '종료', '일차': 1, '캠페인': '실 실버반석 전동면도기' })] });
    g2.G('svb1214_()');
    ok(g2.G('__D').length === 0 && /같은 이름 진행 있음 #11\.20/.test(g2.env.__props.get('SVB1214B')), '끝난 같은 캠페인 있으면 안 만듦 ' + g2.env.__props.get('SVB1214B'));
    // 일정 탭에 같은 캠페인 이름이 있어도 안 만듦
    const g3 = setup(); g3.env.__ss.sheets['일정'].rows.push(['qq-2', '실 실버반석 전동면도기', 2, new Date(2026, 11, 21), '#12.21 실 실버반석 전동면도기2', '#12.21 실 실버반석 전동면도기2 (뽀짝오리)', 2, '[[2,[],"",null]]', '대기', '{}']);
    g3.G('svb1214_()');
    ok(g3.G('__D').length === 0 && /일정 탭에 같은 이름/.test(g3.env.__props.get('SVB1214B')), '일정 탭 같은 이름이면 안 만듦 ' + g3.env.__props.get('SVB1214B'));
    // 12/9 실제: 11.26~27 '실 실버반석 면도기'(다른 의뢰, 진행중)가 있어도 새 이름이라 만듦
    const g4 = setup({ extraRuns: mk => [mk({ '진행일': new Date(2026, 10, 27), '명단 제목': '#11.27 실 실버반석 면도기 2 (뽀짝오리)', '카톡방': '#11.27 실 실버반석 면도기 2', '시트ID': 'S7', '요청ID': 'cg06o4k8-5', '진행 상태': '진행중', '일차': 5, '캠페인': '실 실버반석 면도기' })] });
    g4.G('svb1214_()');
    ok(g4.G('__D').length === 1 && /^✓/.test(g4.env.__props.get('SVB1214B')), '면도기 다른 의뢰가 있어도 만듦 ' + g4.env.__props.get('SVB1214B'));
    // 세 번 실패하면 멈춤
    const h = setup({ noP5: 1 }); h.G('svb1214_()'); h.G('svb1214_()'); h.G('svb1214_()'); h.G('svb1214_()');
    ok((h.env.__props.get('SVB1214B').match(/실패/g) || []).length === 3, '세 번에서 멈춤 ' + h.env.__props.get('SVB1214B'));
  }
  // 3) 일정 저장: 1일차 방제(한 자리 날짜 20자)에서 날짜만 바꾸면 21자 → 카톡 20자로 줄임 (두 자리 날짜 생성기 이름과 같게)
  {
    const { env, G } = setup();
    G('__D.length = 0');
    const plan = JSON.stringify([{ k: 2, date: '2026-12-09', room: '#12.9 실 실버반석 전기면도기 2', title: '#12.9 실 실버반석 전기면도기 2 (뽀짝오리)', n: 2, c: [[2, [], '', null]] },
      { k: 3, date: '2026-12-10', room: '#12.10 실 실버반석 전기면도기2', title: '#12.10 실 실버반석 전기면도기2 (뽀짝오리)', n: 2, c: [[2, [], '', null]] }]);
    G(`savePlan_({ n: 'zz9', title: '#12.8 실 실버반석 전기면도기 2 (뽀짝오리)', room: '#12.8 실 실버반석 전기면도기 2', desc: 'x', total: 10, plan: Utilities.base64EncodeWebSafe(Utilities.newBlob(${JSON.stringify(plan)}).getBytes()) })`);
    const P = plansOf(env).filter(x => /^zz9-/.test(x[0]));
    ok(P.length === 2 && P[0][4] === '#12.9 실 실버반석 전기면도기 2' && P[0][5] === '#12.9 실 실버반석 전기면도기 2 (뽀짝오리)', '한 자리 날짜는 그대로 ' + JSON.stringify(P.map(x => x.slice(4, 6))));
    ok(P[1] && P[1][4] === '#12.10 실 실버반석 전기면도기2' && P[1][5] === '#12.10 실 실버반석 전기면도기2 (뽀짝오리)' && P[1][4].length === 20, '두 자리 날짜는 20자로 ' + JSON.stringify(P[1] && P[1].slice(4, 6)));
  }
} finally { Date.now = RN; }
if (fails.length) { console.log('FAIL svb1214_test\n - ' + fails.join('\n - ')); process.exit(1); }
console.log('ok svb1214_test');
