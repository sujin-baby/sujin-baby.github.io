// 오리 팀룸(Room.js) 시험: 처음 열면 열쇠 만듦 → 보내기·읽기·@부르기·답 대기 → 키 같은 글 막기 → 15분 답 없으면 Gemini 받아 적기  node teamroom/room_test.js
const fs = require('fs'), vm = require('vm'), path = require('path');
const props = new Map(), cache = new Map();
function Sheet(name) { this.name = name; this.rows = []; }
Sheet.prototype = {
  setName(n) { this.name = n; return this; }, getLastRow() { return this.rows.length; },
  getRange(r, c, nr, nc) { const sh = this; nr = nr || 1; nc = nc || 1; const self = {
    setValues(v) { v.forEach((row, i) => { while (sh.rows.length < r + i) sh.rows.push([]); row.forEach((x, j) => { sh.rows[r - 1 + i][c - 1 + j] = x; }); }); return self; },
    getValues() { const out = []; for (let i = 0; i < nr; i++) { const row = sh.rows[r - 1 + i] || []; out.push(Array.from({ length: nc }, (_, j) => row[c - 1 + j] === undefined ? '' : row[c - 1 + j])); } return out; },
    getValue() { return self.getValues()[0][0]; }, setFontWeight() { return self; } }; return self; },
  appendRow(v) { this.rows.push(v); }, setFrozenRows() {}, setColumnWidth() {}
};
const sheets = {}; let created = 0;
const ss = { getSheets: () => [sheets['시트1']], getSheetByName: n => Object.values(sheets).find(s => s.name === n) || null, insertSheet: n => (sheets[n] = new Sheet(n)), getId: () => 'SS1', getUrl: () => 'https://sheet/SS1' };
let fetched = [], posted = [], gemPrompts = [], gemQueue = [], sleeps = [];
const USERS = { U1: { name: 'sujin', profile: { display_name: '수진' } }, UC: { name: 'claude', is_bot: true, profile: { real_name: '클로드' } }, UG: { name: 'gemini', is_bot: true, profile: { real_name: 'Gemini' } } };
function slackFake(u, o) {
  if (!/slack\.com\/api\//.test(u)) return null;
  const m = u.split('/api/')[1].split('?')[0];
  if (m === 'auth.test') return /xoxb-good/.test(o.headers.Authorization) ? { ok: true, team_id: 'T1', user_id: 'UG', team: '오리방 팀룸' } : { ok: false, error: 'invalid_auth' };
  if (m === 'users.info') { const id = decodeURIComponent(u.split('user=')[1]); return { ok: true, user: USERS[id] }; }
  if (m === 'conversations.history') return { ok: true, messages: [{ user: 'U1', text: '앞 글', ts: '1' }] };
  if (m === 'chat.postMessage') { posted.push(JSON.parse(o.payload)); return { ok: true }; }
  return { ok: true };
}
const env = {
  console, Date, JSON, Math, Object, Array, String, Number, RegExp, Error, Promise,
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => props.has(k) ? props.get(k) : null, setProperty: (k, v) => props.set(k, String(v)), deleteProperty: k => props.delete(k) }) },
  CacheService: { getScriptCache: () => ({ get: k => cache.has(k) ? cache.get(k) : null, put: (k, v) => cache.set(k, v), getAll: ks => { const o = {}; ks.forEach(k => { if (cache.has(k)) o[k] = cache.get(k); }); return o; } }) },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  DriveApp: (() => { const files = {}; let n = 0; return { files, createFile: (name, content) => { created++; const id = 'F' + (++n); const f = { name, content, isTrashed: () => false, getId: () => id, getUrl: () => 'https://drive/' + id, setContent(c) { this.content = c; }, getBlob() { const me = this; return { getDataAsString: () => me.content }; } }; files[id] = f; return f; }, getFileById: id => { if (!files[id]) throw new Error('없음'); return files[id]; } }; })(),
  Utilities: { getUuid: (() => { let n = 0; return () => 'uuid-' + (++n) + '-xxxx'; })(), sleep: ms => { sleeps.push(ms); } },
  ScriptApp: { getService: () => ({ getUrl: () => 'https://room/exec' }), getProjectTriggers: () => [], newTrigger: () => ({ timeBased: () => ({ everyMinutes: () => ({ create() {} }) }) }) },
  Session: { getEffectiveUser: () => ({ getEmail: () => 'jinleeda1@gmail.com' }) },
  HtmlService: { createHtmlOutput: h => ({ html: h, setTitle() { return this; } }), createTemplate: h => ({ evaluate: () => ({ setTitle() { return this; }, addMetaTag() { return this; }, setXFrameOptionsMode() { return this; } }) }), XFrameOptionsMode: {} },
  ContentService: { createTextOutput: t => ({ t, setMimeType() { return this; } }), MimeType: { JSON: 'json', TEXT: 'text' } },
  UrlFetchApp: { fetch: (u, o) => { fetched.push(u); const out = slackFake(u, o); if (/generativelanguage/.test(u) && o && o.payload) { gemPrompts.push(String(o.payload)); const q = gemQueue.shift(); if (q) return { getResponseCode: () => q.code || 429, getContentText: () => JSON.stringify(q.body) }; } if (/openai\.com/.test(u)) return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ choices: [{ message: { content: 'GPT 답변입니다' } }] }) }; return { getResponseCode: () => 200, getContentText: () => JSON.stringify(out || { candidates: [{ content: { parts: [{ text: '요청 정리: **쿠팡** 차단 확인' }] } }] }) }; } }
};
env.globalThis = env; vm.createContext(env);
vm.runInContext(fs.readFileSync(path.join(__dirname, 'Room.js'), 'utf8'), env);
const G = s => vm.runInContext(s, env);
const first = G('doGet({ parameter: {} })');
const keys = JSON.parse(props.get('ROOM_KEYS')), kOf = id => Object.keys(keys).find(k => keys[k] === id);
const api = (id, q) => JSON.parse(G('doGet(' + JSON.stringify({ parameter: Object.assign({ k: kOf(id) }, q) }) + ')').t);
const r1 = api('owner', { api: 'send', room: '업무', text: '@클로드 @피클 쿠팡 막히는 것 봐 줘' });
const pc = api('claude', { api: 'pending' });
api('claude', { api: 'send', room: '업무', text: '확인할게요' });
const pc2 = api('claude', { api: 'pending' }), pp = api('pickle', { api: 'pending' });
const bad = api('pickle', { api: 'send', room: '업무', text: '키 AIzaSyD_abcdefghijklmnopqrstuvwx' });
const wrong = JSON.parse(G('doGet({ parameter: { k: "nope", api: "read" } })').t);
const rd = api('pickle', { api: 'read', since: 0 });
// Gemini 키가 생기면 바로 답함: @피클만 부른 글 = 받아 적기, 아무도 안 부른 글 = Gemini가 답, AI끼리 대화 = 끼어들지 않음
props.set('GEMINI_KEY', 'AQ.test_key_xxxxxxxxxxxxxxxxxxxxxxxxxxxx');
const sr = api('owner', { api: 'send', room: '업무', text: '@피클 생성기 상세칸 줄여 줘' });
const msgsNow = () => JSON.parse(cache.get('ROOM_LAST'));
const last = msgsNow().slice(-1)[0];
const ppAfter = api('pickle', { api: 'pending' }).msgs.length;
const nf = fetched.length;
api('owner', { api: 'send', room: '잡담', text: '오늘 날씨 좋다', defer: 1 });
const deferLast = msgsNow().slice(-1)[0].from;
const ar = api('owner', { api: 'autoreply', id: msgsNow().slice(-1)[0].id });
const ar2 = api('owner', { api: 'autoreply', id: msgsNow().slice(-2)[0].id });
const chat = msgsNow().slice(-1)[0];
api('pickle', { api: 'send', room: '업무', text: '@클로드 이거 봐 주세요' });
const aiAi = msgsNow().slice(-1)[0].from;
const msgs = msgsNow(); msgs.forEach(m => { m.t -= 20 * 60000; }); cache.set('ROOM_LAST', JSON.stringify(msgs));
const before = msgsNow().length; G('roomTick()'); const tickAdded = msgsNow().length - before;
console.log('바로 답:', sr.reply, last.from, JSON.stringify(last.text), '/ 피클 답 대기', ppAfter, '/ 잡담:', deferLast, ar.reply, ar2.reply, chat.from, chat.room, '/ AI끼리:', aiAi, '/ 15분 중복:', tickAdded, '/ fetch', fetched.length - nf);
const ok3 = sr.reply === 'receipt' && last.from === 'gemini' && /@피클 들어오면 #\d+ 확인/.test(last.text) && last.to.length === 0 && ppAfter === 2 &&
  deferLast === 'owner' && ar.reply === 'answer' && ar2.reply === '' && chat.from === 'gemini' && chat.room === '잡담' && aiAi === 'pickle' && tickAdded === 0;
if (!ok3) { console.log('XX Gemini 바로 답 실패'); process.exit(1); }
console.log('✓ Gemini 바로 답 통과');

// @gpt로 불러도 Gemini가 대신 바로 답함 시험
const gptSend = api('owner', { api: 'send', room: '잡담', text: '@gpt 점심 뭐 먹을까' });
const gptLast = msgsNow().slice(-1)[0];
const okGpt = gptLast.from === 'gemini' && /요청 정리/.test(gptLast.text);
console.log('GPT 호출 시 Gemini 대체 답:', okGpt, gptLast.from, JSON.stringify(gptLast.text));
if (!okGpt) { console.log('XX GPT 대체 답 실패'); process.exit(1); }
console.log('✓ GPT 대체 답 통과');
console.log('처음:', /준비 완료/.test(first.html), '/ 열쇠', Object.keys(keys).length, '/ 받는 이', r1.to.join(','), '/ claude 답 대기', pc.msgs.length, '→', pc2.msgs.length, '/ pickle', pp.msgs.length);
console.log('키 글 막음:', bad.ok === false, bad.error, '/ 틀린 열쇠:', wrong.error, '/ 읽기', rd.msgs.length, '개, 답 대기', JSON.stringify(rd.pending));
const ok = /준비 완료/.test(first.html) && Object.keys(keys).length === 4 && r1.to.join(',') === 'claude,pickle' && pc.msgs.length === 1 && pc2.msgs.length === 0 && pp.msgs.length === 1 &&
  bad.ok === false && wrong.ok === false && rd.msgs.length === 3 && rd.pending.pickle === 1 && rd.pending.claude === 0 && created === 2 && /오리 팀룸 열쇠/.test(Object.values(env.DriveApp.files).map(f => f.name).join()) && /수진 \(owner\)\n  링크: https:\/\/room\/exec\?k=/.test(Object.values(env.DriveApp.files).find(f => /열쇠/.test(f.name)).content);
const kid = props.get('ROOM_KEYFILE'); delete env.DriveApp.files[kid];
const lockPage = G('doGet({ parameter: {} })').html;
const ok2 = /오리 팀룸 열쇠\.txt/.test(lockPage) && props.get('ROOM_KEYFILE') !== kid;
console.log('열쇠 파일 다시 만듦:', ok2);
if (!ok2) process.exit(1);
console.log(ok ? '✓ 팀룸 시험 통과' : 'XX 팀룸 시험 실패');
if (!ok) process.exit(1);
// 화면 스크립트 문법
const html = vm.runInContext('ROOM_HTML', env).replace(/<\?!=[^?]*\?>/g, '"x"');
const js = (html.match(/<script>([\s\S]*?)<\/script>/) || [])[1] || '';
try { new vm.Script(js); console.log('✓ 팀룸 화면 스크립트 문법 OK'); } catch (e) { console.log('XX 팀룸 화면 스크립트 문법 오류: ' + e.message); process.exit(1); }
// 슬랙: 토큰 확인 → 주소 확인(challenge) → 수진 글에 Gemini 바로 답, @클로드만 부르면 받아 적기, 같은 이벤트 두 번 와도 한 번만, 남의 워크스페이스·봇 글 무시
const post = b => G('doPost(' + JSON.stringify({ parameter: { slack: '1' }, postData: { contents: JSON.stringify(b) } }) + ')').t;
const badTok = (() => { try { api('owner', { api: 'slack', token: 'xoxb-bad-aaaaaaaaaaaaaaaaaaaaaaaa' }); return 'no error'; } catch (e) { return 'err'; } })();
const badRes = api('owner', { api: 'slack', token: 'xoxb-bad-aaaaaaaaaaaaaaaaaaaaaaaa' });
const goodRes = api('owner', { api: 'slack', token: 'xoxb-good-aaaaaaaaaaaaaaaaaaaaaaaa' });
const ownerRead = api('owner', { api: 'read' }), gemRead = api('gemini', { api: 'read' });
const ch = post({ type: 'url_verification', challenge: 'abc123' });
const ev = (id, text, extra) => Object.assign({ type: 'event_callback', team_id: 'T1', event_id: id, authorizations: [{ user_id: 'UG' }], event: Object.assign({ type: 'message', channel: 'C1', user: 'U1', text, ts: id + '.1' }, extra || {}) });
post(ev('E1', '오늘 할 일 정리해 줘')); post(ev('E1', '오늘 할 일 정리해 줘'));
post(ev('E2', '<@UC> 시트 오류 봐 줘'));
post(ev('E3', '봇 글', { bot_id: 'B1' }));
post(Object.assign(ev('E4', '남의 워크스페이스'), { team_id: 'T9' }));
post(ev('E5', '스레드 질문', { thread_ts: '9.9' }));
post(ev('E6', '@gemini 슬랙에서도 답해 줘'));
console.log('슬랙:', badRes.ok, goodRes.slack.token, goodRes.slack.team, '/ 수진만 주소:', !!ownerRead.slack, gemRead.slack, '/ challenge', ch, '/ 올린 글', posted.length, posted.map(x => x.text.slice(0, 30)).join(' | '));
const okS = badRes.ok === false && goodRes.slack.token === true && /\?slack=1$/.test(ownerRead.slack.url) && gemRead.slack === null && ch === 'abc123' &&
  posted.length === 4 && posted[0].text === '요청 정리: *쿠팡* 차단 확인' && /📌 Claude 들어오면/.test(posted[1].text) && posted[2].thread_ts === '9.9' && /요청 정리/.test(posted[3].text) && posted.every(x => x.channel === 'C1') &&
  api('owner', { api: 'send', room: '업무', text: '토큰 xoxb-1234567890-abcdefghij' }).ok === false;
console.log(okS ? '✓ 슬랙 바로 답 통과' : 'XX 슬랙 시험 실패');
if (!okS) process.exit(1);

// 다른 봇(Pickle·뮤즈 등)이 Gemini를 직접 멘션한 글은 답함 (bot_id·subtype=bot_message여도 통과)
// 멘션 없는 봇 글·자기 글·시스템 서브타입(수정·입장)은 무시
const beforeBot = posted.length;
post(ev('E7', '봇 글 멘션 없음', { subtype: 'bot_message', bot_id: 'B1', user: undefined, bot_profile: { name: 'Pickle' } }));
const afterE7 = posted.length;
post(ev('E8', '<@UG> 판매글 3종 써 줘', { subtype: 'bot_message', bot_id: 'B1', user: undefined, bot_profile: { name: 'Pickle' } }));
const botNoUser = posted.slice(-1)[0] || {}, botNoUserPrompt = gemPrompts.slice(-1)[0] || '';
const afterE8 = posted.length;
post(ev('E9', '<@UG|Gemini> 뮤즈 검증 결과 정리해 줘', { bot_id: 'B2', user: undefined, username: 'muse' }));
const botLabeled = posted.slice(-1)[0] || {}, botLabeledPrompt = gemPrompts.slice(-1)[0] || '';
const afterE9 = posted.length;
post(ev('E10', '<@UG> 내가 쓴 글', { subtype: 'bot_message', bot_id: 'BG', user: 'UG' }));
post(ev('E11', '<@UG> 수정된 글', { subtype: 'message_changed', bot_id: 'B1' }));
post(ev('E12', '<@UG> 입장', { subtype: 'channel_join' }));
const ignoreAdded = posted.length - afterE9;
console.log('슬랙 봇 멘션: 멘션 없는 봇 무시', afterE7 === beforeBot, '/ 봇(user 없음) 답:', JSON.stringify(botNoUser.text), '/ 이름 Pickle:', /Pickle님 글/.test(botNoUserPrompt), '/ 라벨 멘션 답:', afterE9 - afterE8, '이름 muse:', /muse님 글/.test(botLabeledPrompt), '/ 자기·시스템 무시:', ignoreAdded);
const okB = afterE7 === beforeBot && afterE8 === afterE7 + 1 && afterE9 === afterE8 + 1 && ignoreAdded === 0 &&
  botNoUser.channel === 'C1' && /요청 정리/.test(botNoUser.text) && /Pickle님 글/.test(botNoUserPrompt) &&
  botLabeled.channel === 'C1' && /요청 정리/.test(botLabeled.text) && /muse님 글/.test(botLabeledPrompt);
console.log(okB ? '✓ 슬랙 봇 멘션 시험 통과' : 'XX 슬랙 봇 멘션 시험 실패');
if (!okB) process.exit(1);

// 429(분당 한도): 검색 호출이 429면 도구 빼고 같은 모델 1회 재시도 → 또 429면 1.5초 쉬고 다음 일반 flash 모델로 (lite보다 일반 flash 먼저, 옛 모델명 3.5-flash·3-flash는 안 씀)
props.set('GEMINI_MODEL', 'gemini-2.5-flash');
const q429 = { code: 429, body: { error: { code: 429, status: 'RESOURCE_EXHAUSTED', message: 'You exceeded your current quota' } } };
gemQueue.push(q429, q429);
const f429 = fetched.length, s429 = sleeps.length;
const t429 = G('geminiAsk_("429 시험")');
const tried429 = fetched.slice(f429).filter(u => /:generateContent/.test(u)).map(u => (u.match(/models\/([^:]+):generateContent/) || [])[1]);
const slept429 = sleeps.slice(s429);
const pay429 = gemPrompts.slice(-3).map(x => JSON.parse(x));
const ok429 = t429 === '요청 정리: **쿠팡** 차단 확인' && tried429.length === 3 && tried429[0] === 'gemini-2.5-flash' && tried429[1] === 'gemini-2.5-flash' && tried429[2] === 'gemini-flash-latest' &&
  pay429[0].tools && !pay429[1].tools && pay429[2].tools &&
  slept429.length === 2 && slept429[0] === 1500 && slept429[1] === 1500 && !tried429.some(m => /^gemini-3(\.[35])?-flash$/.test(m)) && props.get('GEMINI_MODEL') === 'gemini-flash-latest';
console.log('429 후 다음 모델:', ok429, tried429.join(' → '), JSON.stringify(slept429), 'GEMINI_MODEL', props.get('GEMINI_MODEL'));
if (!ok429) { console.log('XX 429 다음 모델 시험 실패'); process.exit(1); }
console.log('✓ 429 후 다음 모델 시험 통과');

// lite 모델이 GEMINI_MODEL에 저장돼 있어도 일반 flash를 먼저 시도 (한 번 lite로 내려가면 lite만 쓰게 되는 것 방지)
props.set('GEMINI_MODEL', 'gemini-2.5-flash-lite');
const cand = G('gemCandidates_("order-test")');
const okOrd = cand[0] === 'gemini-2.5-flash' && cand.indexOf('gemini-2.0-flash') >= 0 && cand.indexOf('gemini-2.5-flash-lite') > cand.indexOf('gemini-2.0-flash');
console.log('lite 저장돼도 일반 flash 우선:', okOrd, cand.join(' → '));
if (!okOrd) { console.log('XX 모델 순서 시험 실패'); process.exit(1); }
console.log('✓ 모델 순서(일반 flash 우선) 시험 통과');

// 프롬프트 규칙: Gemini·GPT·15분 대타 3곳 모두 '오리컴퍼니 체험단'을 지우고 공개물 규칙(오리컴퍼니 금지·내부 지시/확인 문구 금지·모아애드/모리마케팅)을 넣음
const roomSrc = fs.readFileSync(path.join(__dirname, 'Room.js'), 'utf8');
const gBase = G('gemBase_("방","#1","수진","대화")'), pBase = G('gptBase_("방","#1","수진","대화")'), cr = G('COPY_RULES');
const okRule = /공개물/.test(cr) && /오리컴퍼니/.test(cr) && /모아애드/.test(cr) && /모리마케팅/.test(cr) && /금지 표현을 철저히 배제/.test(cr) &&
  gBase.indexOf(cr) >= 0 && pBase.indexOf(cr) >= 0 && (roomSrc.match(/COPY_RULES \+/g) || []).length === 3 &&
  (roomSrc.match(/오리컴퍼니/g) || []).length === 1 && !/오리컴퍼니 체험단/.test(roomSrc) && /모아애드/.test(gBase) && /모리마케팅/.test(gBase);
console.log('프롬프트 공개물 규칙:', okRule, 'COPY_RULES 사용', (roomSrc.match(/COPY_RULES \+/g) || []).length, '곳 / 오리컴퍼니 언급', (roomSrc.match(/오리컴퍼니/g) || []).length);
if (!okRule) { console.log('XX 프롬프트 공개물 규칙 시험 실패'); process.exit(1); }
console.log('✓ 프롬프트 공개물 규칙 시험 통과');

// 모두 429면 '몰려서 숨 고르는 중' 문구로 답하고, 잠깐 대기는 합쳐 6초를 넘지 않음
props.set('GEMINI_MODEL', 'gemini-2.5-flash');
for (let k = 0; k < 10; k++) gemQueue.push({ code: 429, body: { error: { code: 429, status: 'RESOURCE_EXHAUSTED', message: 'You exceeded your current quota' } } });
const sAll = sleeps.length;
api('owner', { api: 'send', room: '잡담', text: '오늘 날씨 어때', defer: 1 });
api('owner', { api: 'autoreply', id: msgsNow().slice(-1)[0].id });
const busyMsg = msgsNow().slice(-1)[0];
const sleptAll = sleeps.slice(sAll).reduce((a, b) => a + b, 0);
gemQueue.length = 0;
const okBusy = busyMsg.from === 'gemini' && busyMsg.text === '지금 질문이 한꺼번에 몰려서 잠깐 숨 고르는 중이에요. 10초 뒤 다시 불러 주세요!' && sleptAll === 6000 && /RESOURCE_EXHAUSTED/.test(props.get('GEMINI_ERR') || '');
console.log('모두 429:', okBusy, JSON.stringify(busyMsg.text), '잠깐 대기 합', sleptAll, 'ERR', (props.get('GEMINI_ERR') || '').slice(0, 40));
if (!okBusy) { console.log('XX 모두 429 시험 실패'); process.exit(1); }
console.log('✓ 모두 429 숨 고르기 문구 시험 통과');

// 503(과부하)은 1.5초 쉬고 같은 모델을 한 번 더 시도
props.set('GEMINI_MODEL', 'gemini-2.5-flash');
gemQueue.push({ code: 503, body: { error: { code: 503, status: 'UNAVAILABLE', message: 'The model is overloaded' } } });
const f503 = fetched.length, s503 = sleeps.length;
const t503 = G('geminiAsk_("503 시험")');
const tried503 = fetched.slice(f503).filter(u => /:generateContent/.test(u)).map(u => (u.match(/models\/([^:]+):generateContent/) || [])[1]);
const ok503 = t503 === '요청 정리: **쿠팡** 차단 확인' && tried503.length === 2 && tried503[0] === 'gemini-2.5-flash' && tried503[1] === 'gemini-2.5-flash' && sleeps.length - s503 === 1 && sleeps[s503] === 1500;
console.log('503 같은 모델 재시도:', ok503, tried503.join(' → '), JSON.stringify(sleeps.slice(s503)));
if (!ok503) { console.log('XX 503 재시도 시험 실패'); process.exit(1); }
console.log('✓ 503 재시도 시험 통과');

// 열쇠 교체(rotate): owner만 가능, 모든 열쇠와 열쇠 파일이 새 값으로 바뀌고 옛 열쇠는 거절됨
const rotDenied = api('pickle', { api: 'rotate' });
const oldOwnerKey = kOf('owner');
const rotOk = api('owner', { api: 'rotate' });
const newKeys = JSON.parse(props.get('ROOM_KEYS'));
const newOwnerKey = Object.keys(newKeys).find(k => newKeys[k] === 'owner');
const oldRejected = JSON.parse(G('doGet(' + JSON.stringify({ parameter: { k: oldOwnerKey, api: 'read' } }) + ')').t);
const newAccepted = JSON.parse(G('doGet(' + JSON.stringify({ parameter: { k: newOwnerKey, api: 'read' } }) + ')').t);
const okRot = rotDenied.ok === false && rotOk.ok === true && newOwnerKey && newOwnerKey !== oldOwnerKey &&
  oldRejected.ok === false && newAccepted.ok === true &&
  Object.values(env.DriveApp.files).find(f => /열쇠/.test(f.name)).content.indexOf(newOwnerKey) >= 0;
console.log(okRot ? '✓ 열쇠 교체 시험 통과' : 'XX 열쇠 교체 시험 실패');
if (!okRot) process.exit(1);

