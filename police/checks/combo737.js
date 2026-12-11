// v7.3.7 점검 — 플래시카드·1분 되짚기에서 다시 생기기 쉬운 4가지를 한 번에 센다
//   1) cut      : clipSent(가운데 자르기·첫 문장만)가 실제로 글을 줄인 곳 (0이어야 함)
//   2) noItems  : '몇 개인가?·모두 고른 것은?' 통합 카드 앞면에 ㉠~ 지문이 없는 카드 (0이어야 함)
//   3) midCut   : 통합 카드 뒷면이 '…은 / …(경찰서장 X)은'처럼 조사·쉼표에서 끊긴 곳 (0이어야 함, '…주의'는 낱말이라 제외)
//   4) artBlank : 빈칸 카드의 빈칸이 '제70조·제3항·§' 같은 조문 번호인 곳 (0이어야 함)
//   5) stemOnly : (v7.3.8) 문항 카드 앞면이 '…아닌 것은?' 발문뿐이라 떠올릴 단서(지문·선지)가 없는 카드 (0이어야 함)
//   6) blankNotHl: (v7.3.8) 빈칸 카드의 빈칸이 해설 [[형광펜]] 구절 밖의 말인 곳 (0이어야 함)
// 사용: node checks/combo737.js <police 폴더>   (playwright 필요)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(process.argv[2] || '.');
const MT = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css' };
const HOOK = `
;(function(){var __cs=clipSent;window.__CUT=[];
clipSent=function(s,n){var full=stripBoiler(s),r=__cs(s,n);if(full.length>n)window.__CUT.push(1);return r;};
window.__C={D:D,recallRow:recallRow,policeCards:policeCards,oxLineFor:oxLineFor,blankOf:(typeof cardBlankOf==='function'?cardBlankOf:blankOf)};})();
`;
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext();
  await ctx.route('http://app.test/**', r => {
    const u = new URL(r.request().url()); const f = path.join(ROOT, decodeURIComponent(u.pathname));
    if (fs.existsSync(f) && fs.statSync(f).isFile()) {
      let body = fs.readFileSync(f);
      if (path.basename(f) === 'app.js') { let s = body.toString(); const k = s.lastIndexOf('\n})();'); s = s.slice(0, k) + HOOK + s.slice(k); body = Buffer.from(s); }
      r.fulfill({ status: 200, body, contentType: MT[path.extname(f)] || 'application/octet-stream' });
    } else r.fulfill({ status: 404, body: '' });
  });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://app.test/index.html'); await p.waitForTimeout(1200);
  const o = await p.evaluate(() => {
    const C = window.__C, res = { cards: 0, cut: 0, combo: 0, noItems: [], midCut: [], artBlank: [], stemOnly: [], blankNotHl: [] };
    C.D.questions.filter(q => q.s !== 'gtelp').forEach(q => {
      window.__CUT = [];
      let r = null; try { r = C.recallRow(q); } catch (e) {}
      let cs = []; try { cs = C.policeCards(q); } catch (e) {}
      if ((q.o || []).length >= 4) for (let k = 0; k < q.o.length; k++) { try { C.oxLineFor(q, k); } catch (e) {} }
      res.cut += window.__CUT.length; res.cards += cs.length;
      const its = (r && r.items) || [];
      if (cs.length === 1 && /^정답 /.test(cs[0].back) && its.length >= 2 && its.some(x => /^[㉠-㉩]/.test(x))) {
        const c = cs[0]; res.combo++;
        if (!/[㉠-㉩]/.test(c.front)) res.noItems.push(q.i);
        const body = c.back.replace(/^정답 \S+(?: [^·]*)? · /, '');
        if (body.split(/ · | \/ /).some(x => /^[㉠-㉩]/.test(x) && !/주의\s*$/.test(x.trim()) && /(?:[은는이가을를의와과에도]|,|및|또는|\(|에서)\s*$/.test(x.trim()))) res.midCut.push(q.i);
      }
      if (cs.length === 1 && /^정답 /.test(cs[0].back) && !/\n/.test(cs[0].front) && !/[㉠-㉩]/.test(cs[0].front) && /(것은|것인가|인가|은가|고르시오|고른 것은)\s*\??\s*(?:[(（][^()（）]*[)）]\s*)*$/.test(cs[0].front.trim()) && (q.o || []).length >= 3) res.stemOnly.push(q.i);
      let bl = null; try { bl = C.blankOf(q); } catch (e) {}
      if (bl && cs.length === 1 && /\( ____ \)/.test(cs[0].front)) { const hs = (String(q.eh || '').match(/\[\[[^\]]+\]\]/g) || []).join(' '); if (hs.indexOf(String(bl.key).split(' ')[0]) < 0) res.blankNotHl.push(q.i + ':' + bl.key); }
      if (bl && /^(?:제?\d+조(?:의\d+)?|제\d+[항호]|§)/.test(String(bl.key))) res.artBlank.push(q.i + ':' + bl.key);
    });
    return res;
  });
  const out = { errs, cards: o.cards, cut: o.cut, combo: o.combo, noItems: o.noItems.length, midCut: o.midCut.length, artBlank: o.artBlank.length, stemOnly: o.stemOnly.length, blankNotHl: o.blankNotHl.length };
  console.log(JSON.stringify(out));
  ['noItems', 'midCut', 'artBlank', 'stemOnly', 'blankNotHl'].forEach(k => o[k].slice(0, 8).forEach(x => console.log('  ' + k, x)));
  await b.close();
  process.exit(errs.length || o.cut || o.noItems.length || o.midCut.length || o.artBlank.length || o.stemOnly.length || o.blankNotHl.length ? 1 : 0);
})();
