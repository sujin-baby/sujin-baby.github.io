// 포토 없는 의뢰(섞임 mix 포함)의 '별점·글 없음·사진 있음' AI 판정은 별점으로 (12/1 사용자: 남성용 기모 타이즈 '별점 65, 텍스트리뷰 35'인데 포토로 감)  node starfix2_test.js <Main.js>
const H = require('./harness'); const vm = require('vm');
const env = H.makeEnv({ main: process.argv[2] }); const G = k => vm.runInContext(k, env);
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
const LH = G('LIST_HEADER'), mk = o => LH.map(h => o[h] !== undefined ? o[h] : '');
const d = new Date(); d.setDate(d.getDate() - 2);
env.__ss.sheets['진행목록'] = new H.Sheet('진행목록', [LH.slice(),
  mk({ '진행일': d, '명단 제목': '#택11.29 가짜 타이즈10 (뽀짝오리)', '시트ID': 'TZ', '인원': 10 }),
  mk({ '진행일': d, '명단 제목': '#11.29 실 가짜 실배송10 (뽀짝오리)', '시트ID': 'SB', '인원': 10, '실배송': 'Y' }),
  mk({ '진행일': d, '명단 제목': '#택11.29 가짜 포토있음10 (뽀짝오리)', '시트ID': 'PH', '인원': 10 })]);
env.__props.set('RV_TZ', JSON.stringify({ kind: 'mix', mix: '별점 65, 텍스트리뷰 35', guide: '별점 65 텍스트 35' }));
env.__props.set('RV_SB', JSON.stringify({ kind: 'mix', mix: '별점 5, 텍스트리뷰 5' }));
env.__props.set('RV_PH', JSON.stringify({ kind: 'mix', mix: '포토리뷰 5, 텍스트리뷰 5' }));
// 1) 섞임(mix)도 포토가 없으면 '포토 없는 의뢰'
ok(G("rvNoPhoto_('TZ')") === true, '별점+텍스트 섞임 → 포토 없음');
ok(G("rvNoPhoto_('SB')") === false, '실배송은 제외');
ok(G("rvNoPhoto_('PH')") === false, '포토 있는 섞임은 아님');
// 2) AI 나누기: 글 없는 별점 + '사진 있음' → 별점 (다시 묻지 않음), 글 있는 포토는 다시 물어봄
const it = a => { let i = 0; return { hasNext: () => i < a.length, next: () => a[i++] }; };
const moved = [], asked = [];
const lf = (n) => Array.from({ length: n }, (_, i) => ({ getId: () => 'L' + i, getName: () => 'l' + i + '.jpg', getMimeType: () => 'image/jpeg', getSize: () => 100 + i, getBlob: () => ({ i }), setDescription: () => {}, moveTo: (dir) => moved.push(dir.n) }));
G("geminiKey_ = function () { return 'k'; }; rvNoStar_ = function () { return false; }; rvCountDirs_ = function () {}; ensureAiQueueTrigger_ = function () {}; Utilities.sleep = function () {}; rvSubDir_ = function (img, name) { return { n: name }; };");
env.__answers = [{ kind: 'review', stars: 5, text: false, photo: true }, { kind: 'review', stars: 5, text: true, photo: true }];
G("geminiReadCapture_ = function () { return Object.assign({}, __answers.shift()); }; geminiPhotoAgain_ = function (b) { __asked.push(1); return true; };"); env.__asked = asked;
env.__fo = { img: { getName: () => '리뷰이미지', getFiles: () => it(lf(2)), getFolders: () => it([]) }, parent: { getFolders: () => it([]) } };
G("rvAiSort_(__fo, 'TZ', PropertiesService.getScriptProperties())");
ok(moved[0] === '별점', '글 없는 별점 + 사진 있음 → 별점 ' + JSON.stringify(moved));
ok(moved[1] === '포토' && asked.length === 1, '글 있는 포토는 한 번 더 물어봄 ' + JSON.stringify([moved, asked.length]));
// 3) 한 번 고치기: 안 보낸 포토 없는 의뢰의 포토 폴더에서 AI '별점·글 없음·사진 있음'만 별점으로, 손으로 넣은 사진은 그대로
const mv2 = [], desc = {};
const file = (id, d0) => ({ getDescription: () => d0, moveTo: (dir) => mv2.push(id + '→' + dir.n), setDescription: (v) => { desc[id] = v; } });
const photoDir = { getName: () => '포토 (2개)', getFiles: () => it([file('a', 'AI {"kind":"review","stars":5,"text":false,"photo":true}'), file('b', ''), file('c', 'AI {"kind":"review","stars":5,"text":true,"photo":true}')]) };
env.__img = { getFolders: () => it([photoDir, { getName: () => '별점 (3개)', getFiles: () => it([]) }]) };
env.__props.set('RVIMG_TZ', 'IMGTZ'); env.__props.set('RVIMG_SB', 'IMGSB'); env.__props.set('RVIMG_PH', 'IMGPH');
G("DriveApp.getFolderById = function (id) { if (id !== 'IMGTZ') throw new Error('다른 의뢰 열면 안 됨 ' + id); return __img; };");
G('rvStarFix2_()');
ok(JSON.stringify(mv2) === '["a→별점"]', '별점·글 없음·사진 있음만 옮김 ' + JSON.stringify(mv2));
ok(/별점/.test(desc.a || ''), '설명에 남김');
ok(/^✓ .*가짜 타이즈 1장/.test(env.__props.get('RVSTARFIX2') || ''), '기록 ' + env.__props.get('RVSTARFIX2'));
ok(env.__props.get('RVZIPSOON_TZ'), '보고 글 곧 다시 보기');
console.log(fails.length ? 'XX 포토 없는 의뢰 별점 시험 실패:\n- ' + fails.join('\n- ') : '✓ 포토 없는 의뢰의 별점 캡처는 별점으로 시험 통과');
process.exit(fails.length ? 1 : 0);
