// 리뷰 사진 받는 곳(rvInboxSort_): (11/3) 리뷰가 아직 다 안 끝난 의뢰(실링팬, RVRPT_ 없음)도 명단이 끝났으면 받음. 캡처 속 상품 이름으로 압축 기다리는 의뢰를 찾아 그 의뢰 리뷰이미지/종류 폴더로, 못 찾으면 '어느 의뢰인지 모름' + 할 일  node rvinbox_test.js <Main.js>
const { makeEnv, Sheet } = require('./harness'); const vm = require('vm');
const env = makeEnv({ main: process.argv[2] }); const G = k => vm.runInContext(k, env);
const it = a => { let i = 0; const c = a.slice(); return { hasNext: () => i < c.length, next: () => c[i++] }; };
function Folder(name) { this.name = name; this.files = []; this.subs = []; this.id = 'D_' + name; }
Folder.prototype = { getName() { return this.name; }, setName(n) { this.name = n; }, getUrl() { return 'https://drive/' + this.name; }, getId() { return this.id; }, isTrashed() { return false; },
  getFiles() { return it(this.files); }, getFolders() { return it(this.subs); },
  getFoldersByName(n) { return it(this.subs.filter(s => s.name === n)); }, createFolder(n) { const f = new Folder(n); this.subs.push(f); return f; } };
let fid = 0;
function File(ans) { this.id = 'F' + (++fid); this.ans = ans; this.parent = null; this.desc = ''; }
File.prototype = { getId() { return this.id; }, getName() { return this.id + '.jpg'; }, getMimeType() { return 'image/jpeg'; }, setDescription(d) { this.desc = d; },
  getBlob() { const me = this; return { getContentType: () => 'image/jpeg', getBytes: () => Array.from(Buffer.from(me.id)) }; },
  moveTo(f) { const p = this.parent; p.files.splice(p.files.indexOf(this), 1); f.files.push(this); this.parent = f; } };
const root = new Folder('체험단'), inbox = root.createFolder('리뷰 사진 받는 곳');
const imgA = new Folder('리뷰이미지A'), imgB = new Folder('리뷰이미지B'), imgD = new Folder('리뷰이미지D');
const expF = new Folder('기대평'); expF.id = 'EXPFOLDER0000000000000000000';
const expBase = new Folder('기대평리뷰이미지BASE'); expBase.id = '1Ovb5gA-HCMlfhRwpvLou85fXuRTmpOYu';
const folders = { 'D_리뷰이미지A': imgA, 'D_리뷰이미지B': imgB, 'D_리뷰이미지D': imgD, 'D_리뷰 사진 받는 곳': inbox, 'EXPFOLDER0000000000000000000': expF, '1Ovb5gA-HCMlfhRwpvLou85fXuRTmpOYu': expBase };
env.DriveApp = { getFolderById: id => folders[id] };
G("rootFolder_ = function () { return globalThis.__root; }"); env.__root = root;
const R = (product, photo) => ({ kind: 'review', stars: 5, text: true, photo, product });
const add = ans => { const f = new File(ans); f.parent = inbox; inbox.files.push(f); env.__ans[Buffer.from(f.id).toString('base64')] = ans; return f; };
env.__ans = {};
add(R('[스마트스토어] 모두의농수산 엔케이 감홍사과 5kg', true));
add(R('모야무 실링팬 천장 선풍기 주방 식탁 조명', false));
add({ kind: 'purchase', stars: 0, text: false, photo: false, product: '엔케이 감홍사과 가정용 3kg' });
add(R('전혀 다른 상품 텀블러', false));
add(R('국산 대나무 효자손 등긁개', true));
add({ kind: 'review', stars: 5, text: true, photo: false, product: '짱 개념수학 3-1', site: '예스24' });
add({ kind: 'review', stars: 5, text: true, photo: false, product: '짱 개념연산 1-1', site: '알라딘' });
env.Utilities.base64Encode = b => Buffer.from(typeof b === 'string' ? b : b.map(x => x & 255)).toString('base64');
env.Utilities.sleep = () => {};
env.UrlFetchApp = { fetch: (u, o) => { const d = JSON.parse(o.payload).contents[0].parts[1].inline_data.data; return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(env.__ans[d]) }] } }] }) }; } };
const msgs = []; env.__msgs = msgs; G("queueMsg_ = function (room, msg, kind) { __msgs.push(room + ' | ' + kind + ' | ' + msg); }");
G("formDescRead_ = function (id) { return id === 'FA' ? '🐥상품명 : 엔케이 감홍사과 부사 5kg\\n🐥판매처 : 모두의농수산' : id === 'FB' ? '🐥상품명 : 모야무 실링팬 천장 선풍기' : ''; }");
const LH = G('LIST_HEADER'), mk = o => LH.map(h => o[h] !== undefined ? o[h] : ''), d0 = new Date(); d0.setHours(0, 0, 0, 0);
env.__ss.sheets['진행목록'] = new Sheet('진행목록', [LH.slice(),
  mk({ '진행일': new Date(d0 - 10 * 864e5), '명단 제목': '#택10.19 모두의농수산감홍사과 5 (뽀짝오리)', '시트ID': 'SA', '폼ID': 'FA', '진행 상태': '진행중', '마감 시각': new Date(d0 - 9 * 864e5) }),
  mk({ '진행일': new Date(d0 - 5 * 864e5), '명단 제목': '#10.26 실링팬 2 (뽀짝오리)', '시트ID': 'SB', '폼ID': 'FB', '진행 상태': '진행중', '마감 시각': new Date(d0 - 4 * 864e5) }),
  mk({ '진행일': new Date(d0 - 7 * 864e5), '명단 제목': '#10.28 실 효자손외 6 (뽀짝오리)', '시트ID': 'SD', '폼ID': 'FD', '진행 상태': '진행중', '마감 시각': new Date(d0 - 6 * 864e5) }),
  mk({ '진행일': new Date(d0 - 5 * 864e5), '명단 제목': '#10.26 텀블러 2 (뽀짝오리)', '시트ID': 'SC', '폼ID': 'FC', '진행 상태': '진행중', '마감 시각': new Date(d0 - 4 * 864e5) }),
  mk({ '진행일': new Date(d0), '명단 제목': '11.02 백발백중 도서 기대평 39', '플랫폼': '기대평', '시트ID': 'SE', '폼ID': 'FE', '진행 상태': '진행중', '폴더 링크': 'https://drive.google.com/drive/folders/EXPFOLDER0000000000000000000' })]);
[['GEMINI_KEY', 'AQ.testkey_zzzzzzzzzzzzzzzzzzzzzzzzzz'], ['RVRPT_SA', '1'], ['RVIMG_SA', 'D_리뷰이미지A'], ['RVIMG_SB', 'D_리뷰이미지B'], ['RVIMG_SD', 'D_리뷰이미지D'], ['RVINBOX_ID', 'D_리뷰 사진 받는 곳']].forEach(([k, v]) => env.__props.set(k, v));
G('rvInboxSort_(null)');
const cnt = (f, n) => { const s = f.subs.find(x => x.name === n || x.name.indexOf(n + ' (') === 0); return s ? s.files.length : 0; };
const res = 'A 포토 ' + cnt(imgA, '포토') + ', A 구매인증 ' + cnt(imgA, '구매인증 (압축 제외)') + ', B 텍스트 ' + cnt(imgB, '텍스트') + ', D 포토 ' + cnt(imgD, '포토') + ', 모름 ' + cnt(inbox, '어느 의뢰인지 모름') + ', 남음 ' + inbox.files.length;
console.log(res); console.log(msgs.join('\n'));
const bday = expBase.subs[0] || { subs: [] }, bookRes = bday.subs.map(f => f.name + ' ' + f.files.length).sort().join(', ');
console.log('기대평:', bday.name, bookRes, '| 진행 폴더 안 리뷰이미지 새로 만듦:', expF.subs.length);
// (2차) 진행 폴더 안에 이미 '리뷰이미지' 폴더가 있으면 그쪽을 먼저 쓰고 EXP_RVIMG_ID 폴백은 안 씀
const existImg = expF.createFolder('리뷰이미지');
add({ kind: 'review', stars: 5, text: true, photo: false, product: '짱 개념수학 3-2', site: '예스24' });
G('rvInboxSort_(null)');
const eday = existImg.subs[0] || { subs: [] }, existRes = eday.subs.map(f => f.name + ' ' + f.files.length).sort().join(', ');
console.log('기대평(진행 폴더 안 기존 리뷰이미지):', eday.name, existRes, '| 폴백 폴더 날짜 수:', expBase.subs.length);
const ok = bookRes === '알라딘 1, 예스24 1' && res === 'A 포토 1, A 구매인증 1, B 텍스트 1, D 포토 1, 모름 1, 남음 0' && msgs.length === 1 && /모르는 사진이 있어요 \(1장\)/.test(msgs[0]) && /모두의농수산감홍사과, 실링팬/.test(msgs[0])
  && expBase.subs.length === 1   // 폴백으로 1차 기대평(2장)만 가고, 진행 폴더에 리뷰이미지가 없을 때 새 폴더를 만들지 않음
  && existRes === '예스24 1' && expBase.subs.length === 1;   // 두 번째 사진은 진행 폴더 안 기존 리뷰이미지로 가고 폴백은 안 늘어남
console.log(ok ? '✓ 리뷰 사진 받는 곳 시험 통과' : 'XX 리뷰 사진 받는 곳 시험 실패');
process.exit(ok ? 0 : 1);
