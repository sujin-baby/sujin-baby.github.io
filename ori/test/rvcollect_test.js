// '리뷰취합' 탭 (수진 님 12/21): 명단 시트 '명단' 바로 옆(2번째)에 리뷰이미지 구글드라이브 폴더 링크 탭 자동 생성.
//  양식은 명단 탭 1~3행과 같은 실무형(1행 헤더 bold 11pt #a4c2f4/#ffffff·테두리, 2행 열 머리글, 3행 값 10pt, 2행 고정, A 150·B 480)
//  청록 배너·'▶'·AI 안내 문구·링크 중복 행 없음.  node rvcollect_test.js <Main.js>
const { makeEnv } = require('./harness'); const vm = require('vm'); const fs = require('fs');
const env = makeEnv({ main: process.argv[2] }); const G = k => vm.runInContext(k, env);
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
const iter = a => { let i = 0; return { hasNext: () => i < a.length, next: () => a[i++] }; };

let fid = 0;
function Folder(name, id) { this.name = name; this.id = id || ('D' + (++fid)); this.subs = []; this.share = null; }
Folder.prototype = {
  getName() { return this.name; }, getId() { return this.id; }, getUrl() { return 'https://drive.google.com/drive/folders/' + this.id; },
  getFoldersByName(n) { return iter(this.subs.filter(x => x.name === n)); },
  createFolder(n) { const f = new Folder(n); this.subs.push(f); return f; },
  setSharing(a, p) { this.share = String(a) + '/' + String(p); }
};
const folders = {}, parents = {};
env.DriveApp = {
  Access: { ANYONE_WITH_LINK: 'ANYONE_WITH_LINK', PRIVATE: 'PRIVATE' }, Permission: { VIEW: 'VIEW' },
  getFolderById: id => folders[id] || null,
  getFileById: id => ({ getParents: () => iter(parents[id] ? [parents[id]] : []) })
};

function Rng(sh, r, c, nr, nc) { this.sh = sh; this.r = r; this.c = c; this.nr = nr; this.nc = nc; }
const RM = ['setValues', 'setValue', 'setFormula', 'setFontWeight', 'setFontSize', 'setHorizontalAlignment', 'setVerticalAlignment', 'setBackground', 'setWrap', 'setBorder', 'setRichTextValue', 'merge', 'setFontColor', 'setFontLine'];
RM.forEach(m => {
  Rng.prototype[m] = function () {
    const a = Array.prototype.slice.call(arguments);
    if (m === 'setValues') a[0].forEach((row, i) => row.forEach((x, j) => { while (this.sh.cells.length < this.r + i) this.sh.cells.push([]); this.sh.cells[this.r + i - 1][this.c + j - 1] = x; }));
    if (m === 'setValue') { while (this.sh.cells.length < this.r) this.sh.cells.push([]); this.sh.cells[this.r - 1][this.c - 1] = a[0]; }
    this.sh.log.push({ m: m, r: this.r, c: this.c, nr: this.nr, nc: this.nc, args: a });
    return this;
  };
});
function Sheet(name) { this.name = name; this.cells = []; this.log = []; this.heights = {}; this.widths = {}; this.frozen = 0; }
Sheet.prototype = {
  getName() { return this.name; },
  setRowHeight(r, h) { this.heights[r] = h; this.log.push({ m: 'setRowHeight', r: r, args: [h] }); return this; },
  setColumnWidth(c, w) { this.widths[c] = w; this.log.push({ m: 'setColumnWidth', c: c, args: [w] }); return this; },
  setFrozenRows(n) { this.frozen = n; this.log.push({ m: 'setFrozenRows', args: [n] }); return this; },
  setTabColor(x) { this.log.push({ m: 'setTabColor', args: [x] }); return this; },
  getRange(r, c, nr, nc) { return new Rng(this, r, c, nr || 1, nc || 1); },
  val(r, c) { return (this.cells[r - 1] || [])[c - 1]; }
};
function SS(id, name, sheets) { this.id = id; this.name = name; this.sheets = (sheets || []).map(s => typeof s === 'string' ? new Sheet(s) : s); this.active = null; }
SS.prototype = {
  getId() { return this.id; }, getName() { return this.name; }, getSheets() { return this.sheets.slice(); },
  getSheetByName(n) { return this.sheets.filter(s => s.getName() === n)[0] || null; },
  insertSheet(n, idx) { const sh = new Sheet(n); if (typeof idx === 'number') this.sheets.splice(idx, 0, sh); else this.sheets.push(sh); return sh; },
  setActiveSheet(sh) { this.active = sh; },
  moveActiveSheet(pos) { const i = this.sheets.indexOf(this.active); if (i >= 0) { this.sheets.splice(i, 1); this.sheets.splice(pos - 1, 0, this.active); } }
};
const props = env.PropertiesService.getScriptProperties();

// ── 1) rvCollectFolderUrl_: RVIMG_ 속성 → 의뢰 폴더 안 '리뷰이미지'(있으면 그대로, 없으면 만들고 링크 공유)
const fA = new Folder('리뷰이미지A', 'IMG_A'); folders['IMG_A'] = fA;
props.setProperty('RVIMG_S1', 'IMG_A');
const ss1 = new SS('S1', '백발백중', ['명단']);
ok(G('rvCollectFolderUrl_')(ss1, props) === 'https://drive.google.com/drive/folders/IMG_A', '1) RVIMG_ 속성 폴더 URL');

const par = new Folder('의뢰폴더', 'PAR'); const im = par.createFolder('리뷰이미지'); im.id = 'IMG_EXIST'; folders['IMG_EXIST'] = im;
parents['S2'] = par; const ss2 = new SS('S2', '캠페인2', ['명단']);
ok(G('rvCollectFolderUrl_')(ss2, props) === 'https://drive.google.com/drive/folders/IMG_EXIST', '2) 의뢰 폴더 안 기존 리뷰이미지 폴더 URL');
ok(par.subs.length === 1, '2) 기존 폴더 있으면 새로 안 만듦');

const par3 = new Folder('의뢰폴더3', 'PAR3'); parents['S3'] = par3; const ss3 = new SS('S3', '캠페인3', ['명단']);
const u3 = G('rvCollectFolderUrl_')(ss3, props);
const made = par3.subs[0];
ok(par3.subs.length === 1 && made && made.name === '리뷰이미지' && u3 === 'https://drive.google.com/drive/folders/' + made.id, '3) 없으면 리뷰이미지 폴더 만듦 ' + u3);
ok(made && made.share === 'ANYONE_WITH_LINK/VIEW', '3) 만든 폴더 링크 보기 공유 ' + (made && made.share));
ok(G('rvCollectFolderUrl_')(new SS('S4', '부모없음', ['명단']), props) === '', '4) 부모 폴더 없으면 빈 값');

// ── 2) ensureRvCollectTab_: 양식·자리·링크
props.deleteProperty('RVIMG_S2'); parents['S2'] = par; folders['IMG_EXIST'] = im; im.id = 'IMG_EXIST';
const ssB = new SS('S2', '캠페인2', ['명단', '설문지 응답 시트1']);
const tb = G('ensureRvCollectTab_')(ssB, { platform: '쿠팡' });
ok(tb && ssB.sheets.map(s => s.getName()).join(',') === '명단,리뷰취합,설문지 응답 시트1', '탭이 명단 바로 옆(2번째) ' + ssB.sheets.map(s => s.getName()).join(','));
ok(ssB.sheets[1] === tb, '만든 탭을 돌려줌');
ok(tb.val(1, 1) === '리뷰취합' && tb.val(1, 2) === '리뷰이미지 폴더', '1행 헤더 ' + [tb.val(1, 1), tb.val(1, 2)].join('|'));
ok(tb.val(2, 1) === '폴더명' && tb.val(2, 2) === '구글드라이브 링크', '2행 머리글 ' + [tb.val(2, 1), tb.val(2, 2)].join('|'));
ok(tb.val(3, 1) === '리뷰이미지' && tb.val(3, 2) === 'https://drive.google.com/drive/folders/IMG_EXIST', '3행 값 ' + [tb.val(3, 1), tb.val(3, 2)].join('|'));
ok(!tb.log.some(x => x.m === 'merge'), '병합 없음');
ok(!tb.log.some(x => x.m === 'setTabColor'), '탭 색(청록) 없음');
const rowText = [tb.val(1, 1), tb.val(1, 2), tb.val(2, 1), tb.val(2, 2), tb.val(3, 1), tb.val(3, 2)].join(' ');
ok(!/▶|모아서|올려 드립니다|인증 이미지/.test(rowText), '청록 배너·▶·AI 안내 문구 없음: ' + rowText);
ok(tb.heights[1] === 26, '1행 높이 26 ' + tb.heights[1]);
ok(tb.heights[2] >= 30 && tb.heights[2] <= 36, '2행 높이 30~36 ' + tb.heights[2]);
ok(tb.frozen === 2, '2행 고정 ' + tb.frozen);
ok(tb.widths[1] === 150 && tb.widths[2] === 480, '열 너비 A150 B480 ' + JSON.stringify(tb.widths));
// 1행: bold·11pt·가운데·가운데정렬·#ffffff(바깥) → A1만 #a4c2f4, 테두리
const r1 = tb.log.filter(x => (x.m === 'setValues' && x.r === 1) || (x.m === 'setFontWeight' && x.r === 1) || (x.m === 'setFontSize' && x.r === 1) || (x.m === 'setHorizontalAlignment' && x.r === 1) || (x.m === 'setBackground' && x.r === 1));
ok(r1.some(x => x.m === 'setFontWeight' && x.args[0] === 'bold' && x.nr === 1 && x.nc === 2), '1행 bold');
ok(r1.some(x => x.m === 'setFontSize' && x.args[0] === 11), '1행 11pt');
ok(r1.some(x => x.m === 'setHorizontalAlignment' && x.args[0] === 'center'), '1행 가운데 정렬');
ok(r1.some(x => x.m === 'setBackground' && x.args[0] === '#ffffff' && x.nc === 2), '1행 흰 배경');
ok(r1.some(x => x.m === 'setBackground' && x.args[0] === '#a4c2f4' && x.r === 1 && x.c === 1 && x.nc === 1), 'A1 #a4c2f4');
ok(tb.log.some(x => x.m === 'setBorder' && x.r === 1 && x.nc === 2) && tb.log.filter(x => x.m === 'setBorder' && x.r === 1).length === 2, '1행 테두리(얇게+바깥 중간굵게)');
// 2행: 보통 굵기·세로 가운데, 3행: 10pt·세로 가운데
ok(tb.log.some(x => x.m === 'setFontWeight' && x.r === 2 && x.args[0] === 'normal'), '2행 보통 굵기');
ok(tb.log.some(x => x.m === 'setVerticalAlignment' && x.r === 2 && x.args[0] === 'middle'), '2행 세로 가운데');
ok(tb.log.some(x => x.m === 'setFontSize' && x.r === 3 && x.args[0] === 10) && tb.log.some(x => x.m === 'setVerticalAlignment' && x.r === 3 && x.args[0] === 'middle'), '3행 10pt·세로 가운데');
// B3 링크: 글자 그대로 누를 수 있게 링크만 (HYPERLINK 식으로 글/행을 또 만들지 않음)
ok(tb.log.some(x => x.m === 'setRichTextValue' && x.r === 3 && x.c === 2), 'B3 링크(리치텍스트)');
ok(!tb.log.some(x => x.m === 'setFormula' && /HYPERLINK/.test(String(x.args[0]))), 'HYPERLINK 식 없음');

// ── 3) 이미 있는 탭: 내용 안 건드리고, 자리가 틀리면 명단 옆으로
const ssC = new SS('S5', '기존', ['명단', '리뷰취합', '설문지 응답 시트1']); const oldC = ssC.sheets[1];
const rc = G('ensureRvCollectTab_')(ssC, {});
ok(rc === oldC && ssC.sheets.length === 3 && oldC.cells.length === 0 && oldC.log.length === 0, '이미 있는 탭은 그대로');
const ssD = new SS('S6', '자리틀림', ['명단', '설문지 응답 시트1', '리뷰취합']);
const dl = ssD.sheets[2]; G('ensureRvCollectTab_')(ssD, {});
ok(ssD.sheets.map(s => s.getName()).join(',') === '명단,리뷰취합,설문지 응답 시트1', '자리 틀린 탭 명단 옆으로 이동 ' + ssD.sheets.map(s => s.getName()).join(','));
const ssE = new SS('S7', '부모없음', ['명단']);
ok(G('ensureRvCollectTab_')(ssE, {}) === null && ssE.sheets.length === 1, '폴더 없으면 탭 안 만듦');

// ── 4) formatResponseSheet_ 연결(명단 탭 만들기 전·LISTV_ 빠른 반환 전에 부름) + 기대평 사진 경로
const src = fs.readFileSync(process.argv[2], 'utf8');
const fr = src.slice(src.indexOf('function formatResponseSheet_(ss, opts) {'));
const body = fr.slice(0, fr.indexOf('\nfunction ') > 0 ? fr.indexOf('\nfunction ') : fr.length);
const iCall = body.indexOf('ensureRvCollectTab_(ss, opts)'), iListv = body.indexOf("vprops.getProperty('LISTV_'");
ok(iCall > 0 && iListv > 0 && iCall < iListv, 'formatResponseSheet_ 가 LISTV_ 빠른 반환 전에 ensureRvCollectTab_(ss, opts) 부름 (' + iCall + ' < ' + iListv + ')');
const ib = src.indexOf('function rvInboxSort_(runs) {');
const bs = src.slice(ib, ib + 12000);
const iRunImg = bs.indexOf('sub(DriveApp.getFolderById(fid), RV_IMG_FOLDER)');
const iExp = bs.indexOf('DriveApp.getFolderById(EXP_RVIMG_ID)');
ok(iRunImg > 0 && iExp > iRunImg, '기대평 사진은 그 진행 폴더의 리뷰이미지를 먼저(없으면 EXP_RVIMG_ID)');

console.log(fails.length ? 'XX 리뷰취합 탭 시험 실패:\n- ' + fails.join('\n- ') : '✓ 리뷰취합 탭 시험 통과 (명단 옆 자동 생성·명단 탭 양식·B3 링크·기대평 리뷰이미지 경로)');
process.exit(fails.length ? 1 : 0);
