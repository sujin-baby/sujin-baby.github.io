#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""경찰 복습앱 밑줄(PN_OX) 누락·길이 자동 체크 (2027-01-01 신설)

새 자료실 파일(LIBCRIM)이 올라올 때 지문 밑줄(PN_OX)이 빠지거나, 기준(공백 제외 15자 미만)을
넘는 긴 밑줄이 섞여 들어오는 것을 커밋 전에 자동으로 잡는다.

검사 항목
  ① LIBCRIM 안 k:"s"(OX 지문·빈칸) 문항 중 PN_OX 표가 없는 문항 수 → 0이어야 통과 (실패 시 exit 1)
  ② PN_OX 구절 중 '지문 t 에 실제로 등장'하고 값이 nu/pu(밑줄)인 구절의 공백 제외 길이가 15자 이상인 것
     → 0이어야 통과 (실패 시 exit 1). 기준: 핵심 낱말만, 공백 제외 15자 미만.
  ③ PN_OX 구절이 해당 지문 t 에 실제로 등장하는지 → 참고 경고(WARN).
     · 지문 t 에 없음 = 해설 [[..]] 핵심구이거나 정답(s)에만 있는 말일 수 있다.
     · 지문 t·해설 [[..]]·정답 s 어디에도 없으면 화면에 아무것도 칠하지 못하는 유령 항목 → WARN.
  ④ (보조) LIBCRIM k:"s" 문항 수·PN_OX 키 수 요약 출력.

예외 allowlist (③ 관련, 실패로 세지 않음)
  · cr39#02 : 지문이 ⓐ~ⓘ 작은 문항으로 쪼개져 그려지는 문항(ax 유형 빈칸)이라 PN_OX 표시가
              그려질 자리가 없다. 표 값은 정상이고 화면은 예전부터 바뀌지 않는다(2027-01-01 확인).
              → 지문 일치·길이 검사는 그대로 하되 '표시 자리 없음' 경고에서만 뺀다.

실행: python3 police/scripts/check_pn_ox.py   (어느 디렉터리에서 실행해도 됨)
종료 코드: 0 = 통과(①·② 모두 0), 1 = 실패(누락 또는 15자 이상 밑줄 있음)
"""
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
POLICE = HERE.parent
LIB_JS = POLICE / 'lib.js'
APP_JS = POLICE / 'app.js'

MAX_STMT_PHRASE = 15          # 공백 제외 이 길이 이상이면 실패 (15자 이상 금지)
LONG_CODES = {'pu', 'nu'}     # 지문에 그려지는 '밑줄' 판정값

# ③ 참고 경고에서만 빼는 예외 (실패 아님)
NO_PAINT_SPOT_ALLOWLIST = {
    'cr39#02': '지문이 ⓐ~ⓘ 작은 문항으로 따로 그려져 PN_OX 표시가 나올 자리가 없음(2027-01-01 확인)',
}


def load_libcrim():
    raw = LIB_JS.read_text(encoding='utf-8')
    m = re.search(r'window\.LIBCRIM\s*=\s*', raw)
    if not m:
        raise SystemExit('lib.js 에서 window.LIBCRIM 을 찾지 못했습니다')
    obj, _ = json.JSONDecoder().raw_decode(raw[m.end():])
    return obj


def load_pn_ox():
    raw = APP_JS.read_text(encoding='utf-8')
    i = raw.find('var PN_OX = {')
    if i < 0:
        raise SystemExit('app.js 에서 PN_OX 표를 찾지 못했습니다')
    j = raw.find('\n', i)
    line = raw[i + len('var PN_OX = '):j].strip()
    if line.endswith(';'):
        line = line[:-1]
    return json.loads(line)


def spans_of(text):
    """해설 글의 [[핵심구]] 목록 (app.js pnStrip 과 같은 규칙)"""
    return re.findall(r'\[\[([^\[\]\n]{1,70})\]\]', text or '')


def main():
    lib = load_libcrim()
    pn = load_pn_ox()

    ox_items = []          # (key, item)
    for book in lib:
        for it in book.get('x', []):
            if it.get('k') == 's':
                ox_items.append((book['i'] + '#' + str(it.get('n')), it))

    # ① PN_OX 누락
    missing = [k for k, _ in ox_items if k not in pn]

    # ② 15자 이상 밑줄 + ③ 지문 미등장/유령 구절
    long_stmt = []         # (key, phrase, code, length)
    not_in_stmt = []       # (key, phrase, code)
    ghost = []             # (key, phrase, code)  지문·해설 [[..]]·정답 어디에도 없음
    for key, it in ox_items:
        tb = pn.get(key)
        if not isinstance(tb, dict):
            continue
        t = ' '.join(it.get('t') or [])
        e = ' '.join(it.get('e') or [])
        s = ' '.join(it.get('s') or [])
        sp = set(spans_of(e))
        for ph, code in tb.items():
            if ph in t:
                if code in LONG_CODES and len(ph.replace(' ', '')) >= MAX_STMT_PHRASE:
                    long_stmt.append((key, ph, code, len(ph.replace(' ', ''))))
            else:
                not_in_stmt.append((key, ph, code))
                if ph not in sp and ph not in s and ph not in e:
                    ghost.append((key, ph, code))

    # ---- 보고
    print('== PN_OX 자동 체크 (police/scripts/check_pn_ox.py) ==')
    print('LIBCRIM k:"s" 문항: %d  ·  PN_OX 항목(전체): %d' % (len(ox_items), len(pn)))
    print('① PN_OX 누락: %d %s' % (len(missing), 'PASS' if not missing else 'FAIL'))
    for k in missing[:200]:
        print('   - 누락 %s' % k)
    if len(missing) > 200:
        print('   ... 그 밖 %d건' % (len(missing) - 200))
    print('② 지문 등장 nu/pu 구절 중 공백 제외 %d자 이상: %d %s'
          % (MAX_STMT_PHRASE, len(long_stmt), 'PASS' if not long_stmt else 'FAIL'))
    for key, ph, code, n in long_stmt:
        print('   - %s  "%s" (%s, 공백 제외 %d자)' % (key, ph, code, n))
    print('③ 지문 t 에 없는 PN_OX 구절(해설 핵심구·정답 포함): %d  (참고 WARN)' % len(not_in_stmt))
    ghost_real = [g for g in ghost if g[0] not in NO_PAINT_SPOT_ALLOWLIST]
    print('   - 그중 지문·해설·정답 어디에도 없는 구절: %d  (참고 WARN)' % len(ghost_real))
    for key, ph, code in ghost_real[:30]:
        print('     · %s  "%s" (%s)' % (key, ph, code))
    if len(ghost_real) > 30:
        print('     ... 그 밖 %d건' % (len(ghost_real) - 30))
    for k, why in NO_PAINT_SPOT_ALLOWLIST.items():
        print('   - allowlist %s: %s' % (k, why))

    ok = (not missing) and (not long_stmt)
    print('RESULT: %s' % ('PASS' if ok else 'FAIL'))
    return 0 if ok else 1


if __name__ == '__main__':
    sys.exit(main())
