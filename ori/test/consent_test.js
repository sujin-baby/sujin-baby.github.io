// 실배송 폼 맨 끝 '콘텐츠 활용 동의' 체크박스 (수진 님 12/11, 팀룸 #124)
//  문항: 본인은 {제품명}과(와) 관련한 콘텐츠 자료(글, 사진, 영상)를 마케팅 및 상세페이지에 노출해도 되는 것에 동의합니다.
//  선택지 '동의합니다' 하나 · 필수 · 폼 맨 끝(새로 넣을 때는 addCheckboxItem = 맨 끝) · 2일차에 같은 폼이면 새로 안 넣고 제목만 맞춤
//  node consent_test.js <Main.js>
const H = require('./harness'); const vm = require('vm');
const fs = require('fs');
const env = H.makeEnv({ main: process.argv[2] }); const G = k => vm.runInContext(k, env);
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };

G("FormApp = { ItemType: { TEXT: 'TEXT', PARAGRAPH_TEXT: 'P', MULTIPLE_CHOICE: 'MC', CHECKBOX: 'CHECK', LIST: 'L', SECTION_HEADER: 'H', PAGE_BREAK: 'B', IMAGE: 'I', VIDEO: 'V' } };");

class Check {
  constructor(o) { this.title = (o && o.title) || ''; this.choices = (o && o.choices) || []; this.required = !!(o && o.required); this.help = (o && o.help) || ''; }
  getTitle() { return this.title; } setTitle(t) { this.title = t; return this; }
  getType() { return 'CHECK'; } asCheckboxItem() { return this; }
  getChoices() { return this.choices.map(v => ({ getValue: () => v })); }
  setChoiceValues(v) { this.choices = v.slice(); return this; }
  isRequired() { return this.required; } setRequired(b) { this.required = b; return this; }
  getHelpText() { return this.help; } setHelpText(t) { this.help = t; return this; }
  getIndex() { return 0; }
}
class Text {
  constructor(t) { this.title = t; }
  getTitle() { return this.title; } getType() { return 'TEXT'; } asTextItem() { return this; }
  setTitle(t) { this.title = t; return this; }
}
class Form {
  constructor(items) { this.items = (items || []).slice(); this.adds = []; }
  getItems() { return this.items.slice(); }
  addCheckboxItem() { const it = new Check({}); this.items.push(it); this.adds.push(it); return it; }
  deleteItem(it) { this.items = this.items.filter(x => x !== it); }
}
const run = (form, pname) => { env.__f = form; env.__n = pname; return G('ensureConsentQuestion_(__f, __n)'); };

// ① 새 폼: 맨 끝에 체크박스 하나, 문항·선택지·필수
{
  const f = new Form([new Text('닉네임'), new Check({ title: '옵션' })]);
  const added = run(f, '코코스무 악어이빨 침대시트 고정 집게');
  ok(added === true, '새 폼이면 넣었다고 알려야: ' + added);
  ok(f.adds.length === 1 && f.items.length === 3, '체크박스 하나만, 폼 맨 끝(마지막): ' + f.items.length);
  const q = f.items[2];
  ok(q.title === '본인은 코코스무 악어이빨 침대시트 고정 집게와 관련한 콘텐츠 자료(글, 사진, 영상)를 마케팅 및 상세페이지에 노출해도 되는 것에 동의합니다.', '문항 글: ' + q.title);
  ok(q.choices.length === 1 && q.choices[0] === '동의합니다', '선택지는 동의합니다 하나: ' + JSON.stringify(q.choices));
  ok(q.required === true, '필수 응답이어야 함');
  ok(/상세페이지/.test(q.help), '도움말 남김');
}

// ② 2일차(같은 폼 다시): 새로 안 넣고 제목만 그날 제품명으로
{
  const f = new Form([new Text('닉네임')]);
  run(f, '코코스무 악어이빨 침대시트 고정 집게');
  const added2 = run(f, '무선 청소기');
  ok(added2 === true, '제품명이 바뀌면 고쳤다고 알려야');
  ok(f.adds.length === 1 && f.items.length === 2, '같은 폼에 두 번 넣지 않음: ' + f.items.length);
  ok(/본인은 무선 청소기와 관련한/.test(f.items[1].title), '제목이 새 제품명으로: ' + f.items[1].title);
  ok(f.items[1].required === true && f.items[1].choices[0] === '동의합니다', '필수·선택지 유지');
  ok(run(f, '무선 청소기') === false, '그대로면 바꾼 것 없음(false)');
  f.items[1].setRequired(false);
  ok(run(f, '무선 청소기') === true && f.items[1].required === true, '누가 풀었으면 다시 필수로');
}

// ③ 다른 모양(주관식)으로 이미 있으면 건드리지 않음
{
  const f = new Form([new Text('본인은 텀블러와 관련한 콘텐츠 자료(글, 사진, 영상)를 마케팅 및 상세페이지에 노출해도 되는 것에 동의합니다.')]);
  ok(run(f, '텀블러') === false && f.adds.length === 0, '주관식으로 있으면 체크박스를 또 넣지 않음');
}

// ④ 받침에 맞는 조사 (과/와)
{
  const t = n => G('consentTitle_(' + JSON.stringify(n) + ')');
  ok(/클립과 관련한/.test(t('악어이빨 클립')), '받침 있으면 과: ' + t('악어이빨 클립'));
  ok(/집게와 관련한/.test(t('침대시트 고정 집게')), '받침 없으면 와: ' + t('침대시트 고정 집게'));
  ok(/세트와 관련한/.test(t('4세트')), '세트 → 와');
  ok(/3\.0과\(와\) 관련한/.test(t('USB 3.0')), '숫자로 끝나면 과(와) 그대로: ' + t('USB 3.0'));
  ok(/^본인은 관련한/.test(t('')), '제품명이 비면 이름 없이');
  ok(/A, B과\(와\) 관련한/.test(t('A / B')), '제품이 여럿이면 쉼표로(영문 끝은 과(와)): ' + t('A / B'));
}

// ⑤ 공지에서 상품명 꺼내기
{
  const n = G("noticePname_('★★★자정★★★\\n링크타고 검색▼\\n썸네일\\n🐥판매처 : 유앤아이푸드\\n🐥상품명 : 코코스무 악어이빨 클립, 1세트\\n🐥상품번호 : 9869881392')");
  ok(n === '코코스무 악어이빨 클립, 1세트', '공지 🐥상품명 줄: ' + n);
  ok(G("noticePname_('공지 없음')") === '', '없으면 빈 글');
}

// ⑥ 진짜 길(createRunInner_)에서 실배송일 때만 부른다 · 기대평은 빼고 · 새로 만든 폼에만
{
  const src = fs.readFileSync(process.argv[2], 'utf8');
  const i = src.indexOf('function createRunInner_(d)');
  const j = src.indexOf('function setOptionChoices_', i);
  const body = src.slice(i, j);
  ok(/if \(consentNeeded_\(d, reuse\)\) \{[\s\S]{0,200}ensureConsentQuestion_\(form, d\.pname \|\| noticePname_\(notice\)/.test(body), 'createRunInner_에서 consentNeeded_(d, reuse)일 때만 동의 문항을 넣음');
  ok(body.indexOf('ensureConsentQuestion_') > body.indexOf('fixFormQuestions_'), '기존 질문 정리 뒤에 넣음(폼 맨 끝)');
  ok((body.match(/ensureConsentQuestion_\(/g) || []).length === 1, 'createRunInner_ 안에 부르는 곳은 한 곳');
  // reuse 는 2일차·추가 모집에서 그 의뢰의 첫 폼을 그대로 쓰는 값 — 이게 풀리면 기존 폼에 문항이 생긴다
  ok(/let reuse = d\.reuse \|\| null;/.test(body) && /if \(reuse\) \{/.test(body), 'createRunInner_의 reuse(같은 폼 다시 쓰기)를 그대로 넘김');
}

// ⑦ 새 폼일 때만 true(기존 폼 재사용·기대평·택대는 false) — 12/11 수진 님 "기존건냅둬 내가추가했잖아"
{
  const need = (d, reuse) => G('consentNeeded_(' + JSON.stringify(d) + ', ' + JSON.stringify(reuse) + ')');
  ok(G("typeof consentNeeded_") === 'function', 'consentNeeded_ 있어야 함');
  ok(need({ realship: true, platform: '쿠팡' }, null) === true, '새 폼 + 실배면 넣음');
  ok(need({ realship: true, platform: '토스' }, null) === true, '새 폼 + 실배(토스)도 넣음');
  ok(need({ realship: true, platform: '쿠팡' }, { '폼ID': 'F1', '시트ID': 'S1' }) === false, '기존 폼 다시 쓰는 다음 일차는 안 넣음');
  ok(need({ realship: true, platform: '기대평' }, null) === false, '기대평 폼은 안 넣음');
  ok(need({ realship: false, platform: '쿠팡' }, null) === false, '택대는 안 넣음');
  ok(need({}, null) === false && need(undefined, null) === false, '값이 없으면 안 넣음');
}

if (fails.length) { console.log('✗ consent_test 실패 ' + fails.length + '건'); fails.forEach(f => console.log('  - ' + f)); process.exit(1); }
console.log('✓ consent_test: 실배 폼 맨 끝 동의 체크박스(문항·조사·필수·중복 방지·실배만) 통과');
