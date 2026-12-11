// 리뷰 가이드 상품별 명단: 상품 이름 끝말이 모든 옵션에 다 들어 있는 상품(12/10 아텍스 핫팩외 칫솔 가이드 '아텍스')은 다른 상품에 안 걸린 사람만  node guidebroad_test.js <Main.js>
const H = require('./harness'); const vm = require('vm');
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
const env = H.makeEnv({ main: process.argv[2] });
const G = k => vm.runInContext(k, env);
const O1 = '아텍스 밴드형 온가족 온열 손발 핫팩 18g x 2p x 15개 9900원', O2 = '아텍스 온가족 목핫팩 32g x 5p 6900원', O3 = '아텍스 포켓몬스터 피규어 칫솔 3종 세트 9900원', O4 = '아텍스 크리니코 브이 코세척 분말 2.7g x 100p 7900원';
const rv = { kind: 'mix', mix: '손발 핫팩 : 포토리뷰 2, 텍스트리뷰 2 / 목핫팩 : 포토리뷰 2, 텍스트리뷰 2', guide: '15개 : 손발 전용\n5p : 목 전용\n아텍스 : 캐릭터 칫솔\n100p : 코세정' };
const ppl = [{ nm: '가손', n: 1, opt: O1 }, { nm: '나목', n: 1, opt: O2 }, { nm: '다칫', n: 1, opt: O3 }, { nm: '라칫', n: 1, opt: O3 }, { nm: '마코', n: 1, opt: O4 }];
const block = (msg, head) => { const m = msg.split(head + ' 리뷰내용 가이드 : \n')[1]; return m ? m.split('\n')[0] : null; };
try {
  const res = G('reviewGuideMsg_(' + JSON.stringify(rv) + ', ' + JSON.stringify(ppl) + ', [5], 0)');
  const msg = res.msg || '';
  ok(block(msg, '🐥15개') === '[가손]', '15개 ' + block(msg, '🐥15개'));
  ok(block(msg, '🐥5p') === '[나목]', '5p ' + block(msg, '🐥5p'));
  ok(block(msg, '🐥아텍스') === '[다칫 라칫]', '아텍스(칫솔) ' + block(msg, '🐥아텍스'));
  ok(block(msg, '🐥100p') === '[마코]', '100p ' + block(msg, '🐥100p'));
  // 상품 이름이 다 가려내지 못해도(둘 다 모든 옵션에 걸림) 예전처럼 다 넣음
  const rv2 = { kind: 'mix', mix: '가 : 텍스트리뷰 2 / 나 : 텍스트리뷰 1', guide: '아텍스 : 가 가이드\n아텍스2 : 나 가이드' };
  const m2 = G('reviewGuideMsg_(' + JSON.stringify(rv2) + ', ' + JSON.stringify([{ nm: '가손', n: 1, opt: '아텍스 가' }, { nm: '나목', n: 1, opt: '아텍스 나' }]) + ', [2], 0)').msg || '';
  ok(block(m2, '🐥아텍스') === '[가손 나목]', '둘 다 넓으면 그대로 ' + block(m2, '🐥아텍스') + ' / ' + m2.slice(0, 300));
  // atxGuide1_: 12.11 가이드가 옛 코드로 만들어졌으면(칫솔에 10명 넘게) 서명을 비워 다시 쓰게, 맞으면 그대로
  for (const [n, want] of [[20, ''], [10, 'x']]) {
    Date.now = () => new Date(2026, 11, 11, 16, 0).getTime();
    const e2 = H.makeEnv({ main: process.argv[2], props: { RVTXT_RVMSGD_S1_20261211: '🐥아텍스 리뷰내용 가이드 : \n[' + Array.from({ length: n }, (_, i) => '사람' + i).join(' ') + ']\n가이드', RVSIG_RVMSGD_S1_20261211: 'x' } });
    e2.Date = new Proxy(Date, { construct: (T, a) => a.length ? new T(...a) : new T(Date.now()) });
    const G2 = k => vm.runInContext(k, e2), LH = G2('LIST_HEADER');
    e2.__ss.sheets['진행목록'] = new H.Sheet('진행목록', [LH.slice(), LH.map(h => ({ '진행일': new Date(2026, 11, 11), '명단 제목': '#12.11 실 아텍스 핫팩외 20 (뽀짝오리)', '시트ID': 'S1', '요청ID': 'q8l9qcq6-2', '목표인원': 20, '인원': 20 })[h] ?? '')]);
    G2('atxGuide1_()');
    ok(e2.__props.get('RVSIG_RVMSGD_S1_20261211') === want && /^✓ /.test(e2.__props.get('ATXGUIDE1') || ''), 'atxGuide1_ ' + n + '명 → 서명 ' + JSON.stringify(e2.__props.get('RVSIG_RVMSGD_S1_20261211')) + ' ' + e2.__props.get('ATXGUIDE1'));
  }
} catch (e) { fails.push('예외 ' + (e.stack || e)); }
if (fails.length) { console.log('guidebroad 실패:\n- ' + fails.join('\n- ')); process.exit(1); }
console.log('guidebroad OK');
process.exit(0);
