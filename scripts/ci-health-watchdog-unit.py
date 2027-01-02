#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""health 판정기 오프라인 시험 — 네트워크 없이 판정 규칙과 배선(workflow·lib·golden)이 어긋나지 않는지 본다.

2026-12-07: 한국사DB(nedb) WAF 차단이 🔴로 세어져 헬스가 매일 실패(#537). 같은 날 국가기록원 포털은 자체 점검 중이었고,
foia는 복구되어 있었다 — '차단/점검/회귀'를 문구로 가르는 규칙이 없으면 자동 감시가 기관 사정에 흔들린다.
"""
from __future__ import annotations

import json
import pathlib
import re
import sys

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))
import health_watchdog as W  # noqa: E402

pass_n = fail_n = 0


def ok(cond, label, extra=''):
    global pass_n, fail_n
    if cond:
        pass_n += 1
    else:
        fail_n += 1
        print(f'✗ {label}' + (f' — {extra}' if extra else ''))


def health(*rows, freshness='🟢 발견 누적 원장(ledger, 매일): 2026-12-07T00:10 (0.1일 전, 기준 2.5일)'):
    return '42채널 헬스체크 (골든 질의 실측):\n' + '\n'.join(rows) + '\n\n자동 파이프라인 신선도:\n' + freshness + '\n\n※ 🟡=연결 정상이나 0건 · ⛔=기관 측 접근 거부'


NO = lambda: False  # noqa: E731 — 포털 확인 '안 됨'
YES = lambda: True  # noqa: E731 — 포털이 '시스템 점검'을 표시

# ── 1. 차단은 실패가 아니다 ─────────────────────────────────────────
r = W.judge(health('🟢 nara: 3건 · 2404ms (질의 \'Korea\')',
                   '⛔ nedb: ⛔ 기관 WAF 차단 — 한국사DB가 이 서버의 자동 요청을 차단 중 · 1895ms'), portal=NO)
ok(r['blocked'] == ['nedb'] and r['exit'] == 0, '⛔ WAF 차단은 차단으로 세고 실패로 만들지 않는다', r)

# 옛 배포가 같은 뜻을 🔴로 내도 차단으로 읽는다(배포 순서와 무관하게 감시가 흔들리지 않게).
r = W.judge(health('🔴 nedb: ⛔ 기관 WAF 차단 — 한국사DB가 이 서버의 자동 요청을 차단 중 · 1895ms'), portal=NO)
ok(r['blocked'] == ['nedb'] and r['exit'] == 0, '🔴 + WAF 표지도 차단으로 읽는다(옛 배포 방어)', r)

# 접근 거부(403)도 같다 — 우회하지 않고 표시하는 것이 원칙이라 실패 알림 대상이 아니다.
r = W.judge(health('🔴 artmus: 미술관 3곳 일부 조회 실패(AIC 접근 거부(HTTP 403 — 기관이 이 서버 망 요청을 거부)) — 0건 단정 불가'), portal=NO)
ok(r['blocked'] == ['artmus'] and r['exit'] == 0, '403 접근 거부는 차단으로 읽는다', r)

# ── 2. 표지 없는 구조 이상은 그대로 실패 ────────────────────────────
r = W.judge(health('🔴 nedb: 한국사DB 주요 DB 전부 응답 이상(총 건수 표기 없음)'), portal=NO)
ok(r['failed'] == ['nedb'] and r['exit'] == 1, '차단 표지 없는 nedb 실패는 회귀로 남는다', r)
r = W.judge(health('🔴 nara: 응답 구조 판독 불가(hits 없음 · 452B — 기관 API 개편 의심)'), portal=NO)
ok(r['failed'] == ['nara'] and r['exit'] == 1, 'NARA 판독 불가는 회귀로 남는다', r)

# ── 3. 국가기록원 — 포털 근거가 있을 때만 기지 ───────────────────────
CODE04 = '🔴 archives: 국가기록원 일시 조회 불가 — 외부 기관 점검(코드 04) · 0건 아님 · 기관 복구 후 재시도 · 823ms'
r = W.judge(health(CODE04), portal=NO)
ok(r['known'].get('archives') and r['exit'] == 0, '코드 04 + 0건 아님은 기지(포털 확인 불가 시 대체 근거)', r)
r = W.judge(health(CODE04), portal=YES)
ok(r['known'].get('archives', '').startswith('국가기록포털 자체 점검') and r['exit'] == 0, '포털 직접 확인이 1순위 근거', r)
r = W.judge(health('🔴 archives: 국가기록원 결과 판독 불가(표 구조 변경 의심)'), portal=NO)
ok(r['failed'] == ['archives'] and r['exit'] == 1, '국가기록원도 판독 회귀는 실패로 남는다(기지로 덮지 않음)', r)

# ── 4. 일시 지연 — 재확인에서 회복하면 경고만 ───────────────────────
TIMEBOX = "🔴 nara: timebox 12s — 일시 조회 불가: 응답 지연(기관 혼잡 또는 외부 기관 점검) · 0건 아님 · 잠시 후 재시도"
first = W.judge(health(TIMEBOX), portal=NO)
ok(first['transient'] == ['nara'] and first['exit'] == 1, '1차 일시 지연은 재확인 대상(아직 통과 아님)', first)
second = W.judge(health('🟢 nara: 3건 · 2404ms (질의 \'Korea\')'), portal=NO)
merged = W.merge_reprobe(first, second)
ok(merged['recovered'] == ['nara'] and merged['exit'] == 0, '재확인에서 살아나면 회복(실패 아님)', merged)
merged = W.merge_reprobe(first, W.judge(health(TIMEBOX), portal=NO))
ok(merged['transient'] == ['nara'] and merged['exit'] == 1, '재확인에서도 지연이면 실패', merged)
merged = W.merge_reprobe(first, W.judge(health('🟢 ia: 3건 · 1098ms'), portal=NO))
ok(merged['failed'] == ['nara'] and merged['exit'] == 1, '재확인 응답에 채널이 없으면 회복으로 보지 않는다', merged)

# ── 4a. HTTP 429 — 기관 호출 한도는 transient, 5xx·파싱은 회귀 ─────────
#   2026-12-15 실측: NARA가 429를 돌려주자 도구가 'Error: HTTP 429'를 냈고 classifyChannelError가 failed(우리 회귀)로 셌다.
#   /api/channels/status의 '일시 조회 불가 — 외부 기관 점검·과부하(HTTP 429)'와 같은 판정을 쓴다. 5xx·파싱은 failed 그대로.
N429 = '🔴 nara: 미국 NARA 일시 조회 불가 — 외부 기관 점검·과부하(HTTP 429 · 응답 28B) · 0건 아님 · 잠시 후 재시도 · 823ms'
r = W.judge(health(N429), portal=NO)
ok(r['transient'] == ['nara'] and r['exit'] == 1, 'HTTP 429 일시 조회 불가는 transient(재확인 대상)', r)
r = W.judge(health('🔴 nara: Error: HTTP 429'), portal=NO)
ok(r['transient'] == ['nara'] and r['exit'] == 1, 'Error: HTTP 429 만 있는 행도 transient', r)
ok(W.kind('Error: HTTP 429') == 'transient', 'Error: HTTP 429 는 transient 로 분류', W.kind('Error: HTTP 429'))
ok(W.kind('Error: HTTP 500') == 'failed' and W.kind('Error: HTTP 503') == 'failed', 'HTTP 5xx 는 failed 로 남는다', W.kind('Error: HTTP 503'))
ok(W.kind('응답 구조 판독 불가(hits 없음 · 452B — 기관 API 개편 의심)') == 'failed', '파싱 오류는 failed 로 남는다')
ok(W.kind('Error: HTTP 4290') == 'failed', '4290 은 429 로 읽지 않는다(숫자 경계)', W.kind('Error: HTTP 4290'))
first429 = W.judge(health(N429), portal=NO)
merged429 = W.merge_reprobe(first429, W.judge(health('🟢 nara: 3건 · 2404ms (질의 \'Korea\')'), portal=NO))
ok(merged429['recovered'] == ['nara'] and merged429['exit'] == 0, '429 재확인에서 회복하면 실패 아님', merged429)

# ── 4a-2. 위키미디어 CirrusSearch 과부하('too busy') — 외부 기관 일시 장애(transient) ──────
#   2026-12-30 health 실패(#552)에서 commons가 'cirrussearch-too-busy-error'로 떨어졌고 12-31 회복(🟢).
BUSY = '🔴 commons: Commons API 오류: cirrussearch-too-busy-error · 1794ms'
ok(W.kind('Commons API 오류: cirrussearch-too-busy-error') == 'transient', 'commons too-busy 는 transient 로 분류', W.kind('Commons API 오류: cirrussearch-too-busy-error'))
r = W.judge(health(BUSY), portal=NO)
ok(r['transient'] == ['commons'] and r['exit'] == 1, 'commons too-busy 는 재확인 대상(1차 통과 아님)', r)
merged_busy = W.merge_reprobe(r, W.judge(health('🟢 commons: 3건 · 800ms'), portal=NO))
ok(merged_busy['recovered'] == ['commons'] and merged_busy['exit'] == 0, 'too-busy 재확인에서 회복하면 실패 아님', merged_busy)

# ── 4a-3. 외부 5xx·TLS 인증서 만료 — 판정은 failed 유지, 원인만 갈라 표시(cause) ──────
#   2027-01-01 실패(이슈 #552): i815 HTTP 503 · ndl HTTP 503 · kyudb TLS 인증서 만료(CERT_HAS_EXPIRED).
#   현행 원칙(5xx·파싱은 failed, 기지 목록은 사람이 결정)을 바꾸지 않고 외부 장애임을 표시만 한다.
TLSROW = '🔴 kyudb: 규장각 TLS 인증서 오류(CERT_HAS_EXPIRED) — 기관 서버 인증서 갱신·설정 대기 · 우회하지 않음 · 0건 아님 · 2046ms'
r = W.judge(health(TLSROW), portal=NO)
ok(r['failed'] == ['kyudb'] and r['exit'] == 1 and r.get('external', {}).get('kyudb') == 'tls-cert', 'kyudb TLS 인증서 만료는 failed 유지 + 외부 원인 tls-cert', r)
I503 = '🔴 i815: 독립기념관 검색 서버 장애(HTTP 503) — 0건 아님 · 2104ms'
N503 = '🔴 ndl: NDL 검색 서버 장애(HTTP 503) — 0건 아님 · 2810ms'
r = W.judge(health(I503, N503), portal=NO)
ok(r['failed'] == ['i815', 'ndl'] and r['exit'] == 1 and r.get('external') == {'i815': 'http-5xx', 'ndl': 'http-5xx'},
   '외부 503은 failed 유지 + 외부 원인 http-5xx', r)
ok(W.cause('Error: HTTP 503') == 'http-5xx' and W.cause('Error: HTTP 429') == '' and W.cause('응답 구조 판독 불가') == '',
   '원인 구분: 503은 외부 5xx, 429·파싱 오류는 외부 5xx 아님', (W.cause('Error: HTTP 503'), W.cause('Error: HTTP 429')))
ok(W.kind('규장각 TLS 인증서 오류(CERT_HAS_EXPIRED) — 기관 서버 인증서 갱신·설정 대기 · 우회하지 않음 · 0건 아님') == 'failed',
   'TLS 인증서 만료 문구는 차단·일시 지연이 아니라 failed(현행 기준 유지)')
merged_503 = W.merge_reprobe(r, W.judge(health(I503, N503), portal=NO))
ok(merged_503.get('external') == {'i815': 'http-5xx', 'ndl': 'http-5xx'} and merged_503['exit'] == 1, '재확인 뒤에도 외부 원인 표시는 남는다', merged_503)

# ── 4b. 연결 불가 — 러너 망에서도 안 열릴 때만 '기관 측 접속 제한' ────────
#   2026-12-08: 서울정보소통광장이 데이터센터·해외 망 접속을 받지 않아(연결 시간 초과) foia가 매일 🔴이었다.
#   기관 사정인지 우리 출구 문제인지 가르는 근거는 '러너 망에서 같은 호스트가 열리는가' 하나다.
CONN = "🔴 foia: 서울정보소통광장 일시 조회 불가 — 외부 기관 점검·회선(연결 실패: 시간 초과) · 0건 아님 · 6141ms"
r = W.judge(health(CONN), portal=NO, prober=lambda u: False)
ok(r['unreachable'] == ['foia'] and r['exit'] == 0, '러너 망에서도 안 열리는 연결 실패는 기관 접속 제한(실패 아님)', r)
r = W.judge(health(CONN), portal=NO, prober=lambda u: True)
ok(r['transient'] == ['foia'] and r['exit'] == 1, '러너에서는 열리는데 실서비스만 못 열면 우리 쪽 문제로 실패', r)
r = W.judge(health(CONN), portal=NO)
ok(r['transient'] == ['foia'] and r['exit'] == 1, '네트워크 확인 없이는 연결 실패를 기지로 덮지 않는다', r)
r = W.judge(health('🔴 foia: 서울정보소통광장 결과 판독 불가(0건 표지 없음)'), portal=NO, prober=lambda u: False)
ok(r['failed'] == ['foia'] and r['exit'] == 1, '연결이 살아 있는데 판독이 깨지면 회귀로 남는다', r)
first = W.judge(health(CONN), portal=NO, prober=lambda u: False)
merged = W.merge_reprobe(first, W.judge(health('🟢 foia: 3건 · 900ms'), portal=NO))
ok(merged['unreachable'] == ['foia'] and merged['exit'] == 0, '연결 불가는 재확인에서도 실패로 만들지 않는다', merged)

# ── 5. 배선 드리프트 — 파이썬·자바스크립트·workflow·golden이 같은 규칙인가 ──
js = (ROOT / 'lib' / 'health_classify.js').read_text(encoding='utf-8')
js_block = re.search(r"BLOCKED_MARKERS = \[(.*?)\]", js, re.S)
js_trans = re.search(r"TRANSIENT_MARKERS = \[(.*?)\]", js, re.S)
ok(js_block is not None and js_trans is not None, 'lib/health_classify.js에서 표지 목록을 찾는다')
if js_block and js_trans:
    to_py = lambda s: tuple(re.findall(r"'([^']+)'", s))  # noqa: E731
    ok(to_py(js_block.group(1)) == W.BLOCK_MARKERS, '차단 표지가 파이썬과 같다', (to_py(js_block.group(1)), W.BLOCK_MARKERS))
    ok(to_py(js_trans.group(1)) == W.TRANSIENT_MARKERS, '일시 지연 표지가 파이썬과 같다', (to_py(js_trans.group(1)), W.TRANSIENT_MARKERS))
# 외부 장애 원인 표지(TLS 인증서)도 서버·감시가 같은 문자열을 쓴다 — 다르면 한쪽만 외부 원인으로 본다.
js_tls = re.search(r"TLS_CERT_MARKERS = \[(.*?)\]", js, re.S)
ok(js_tls is not None and tuple(re.findall(r"'([^']+)'", js_tls.group(1))) == W.TLS_CERT_MARKERS,
   'TLS 인증서 표지가 파이썬과 같다', (js_tls.group(1) if js_tls else None, W.TLS_CERT_MARKERS))

wf = (ROOT / '.github' / 'workflows' / 'health.yml').read_text(encoding='utf-8')
uses_cli = 'health_watchdog.py' in wf
if not uses_cli:  # 인라인 시절 — 워크플로가 직접 헬스 응답을 부른다
    ok('source_profile' in wf and re.search(r'institution\\?"\s*:\s*\\?"health', wf) is not None, 'health 워크플로가 같은 헬스 응답을 부른다')
if uses_cli:  # 워크플로가 판정기를 쓰게 되면(workflows 권한 확보 뒤) 인자·판정기 쪽 호출까지 본다
    ok('--url "$PV"' in wf and '--summary' in wf, '워크플로가 실제 헬스 URL·요약 파일을 넘긴다')
    ok("'institution': 'health'" in (ROOT / 'scripts' / 'health_watchdog.py').read_text(encoding='utf-8'), '판정기가 헬스 응답(source_profile health)을 부른다')
else:
    # 인라인 판정 시절 — 국가기록원 포털 근거는 워크플로도 알아야 한다(서버가 기지로 안 넣어도 감시가 덮지 않게).
    ok('archives.go.kr' in wf or '코드 04' in wf, '워크플로 인라인 판정이 국가기록원 포털 근거를 유지한다')

golden = json.loads((ROOT / 'tests' / 'golden.json').read_text(encoding='utf-8'))
case = next((c for c in golden['cases'] if c['id'] == 'health-waf-not-red'), None)
ok(case is not None, '골든에 health-waf-not-red 케이스가 있다')
if case:
    ok(case['tool'] == 'source_profile' and case['args'].get('institution') == 'health', '골든 케이스가 헬스 응답을 부른다')
    ok('🔴 nedb: ⛔' in (case.get('must_not') or []), '골든이 "채널 실패 아이콘 + 차단 사유" 조합을 금지한다', case.get('must_not'))

# ── 6. 응답 본문 읽기 — MCP JSON과 순수 텍스트 둘 다 ─────────────────
import tempfile  # noqa: E402
body = {'result': {'content': [{'text': '42채널 헬스체크'}]}}
with tempfile.NamedTemporaryFile('w', suffix='.json', delete=False, encoding='utf-8') as f:
    json.dump(body, f)
    p1 = f.name
ok(W.load_text(p1) == '42채널 헬스체크', 'MCP JSON 본문에서 텍스트를 꺼낸다')
with tempfile.NamedTemporaryFile('w', suffix='.txt', delete=False, encoding='utf-8') as f:
    f.write('42채널 헬스체크')
    p2 = f.name
ok(W.load_text(p2) == '42채널 헬스체크', '순수 텍스트도 읽는다')

# ── 7. 응답 파싱·재시도 — 첫 JSON 줄을 결과로 가정하지 않는다 ─────────
# 2026-12-10 09:50Z: 헬스 probe가 결과 없이 돌아와(step 61초 · Vercel 함수 상한 60s) CI가 KeyError 'result'로 죽었고,
#   사람이 이 CLI를 돌려도 같은 KeyError만 봤다. 원인을 남기고 다시 시도하는지 본다.
noti = {'jsonrpc': '2.0', 'method': 'notifications/message', 'params': {'level': 'info', 'data': 'probe'}}
res = {'jsonrpc': '2.0', 'id': 2, 'result': {'content': [{'type': 'text', 'text': '42채널 헬스체크'}]}}
sse = ('event: message\ndata: ' + json.dumps(noti, ensure_ascii=False) + '\n\n'
       + 'event: message\ndata: ' + json.dumps(res, ensure_ascii=False) + '\n')
ok(W.result_text(sse) == '42채널 헬스체크', '알림 줄이 먼저 와도 결과 줄을 찾는다', W.result_text(sse))
ok(W.result_text(json.dumps(res)) == '42채널 헬스체크', 'data: 접두 없는 순수 JSON도 읽는다')

bad = 'data: ' + json.dumps({'jsonrpc': '2.0', 'id': 2, 'error': {'code': -32000, 'message': '요청이 너무 잦습니다'}}, ensure_ascii=False)
try:
    W.result_text(bad)
    why_bad = '(예외 없음)'
except RuntimeError as e:
    why_bad = str(e)
ok('요청이 너무 잦습니다' in why_bad, '오류 봉투는 KeyError가 아니라 사유를 남긴다', why_bad)
try:
    W.result_text('')
    why_empty = '(예외 없음)'
except RuntimeError as e:
    why_empty = str(e)
ok('결과(result)가 없습니다' in why_empty, '빈·깨진 응답도 사유를 남긴다', why_empty)

calls = []


def flaky(_url):
    calls.append(_url)
    if len(calls) < 3:
        raise RuntimeError('HTTP 504 Gateway Timeout — FUNCTION_INVOCATION_TIMEOUT')
    return '42채널 헬스체크'


ok(W.probe_with_retry('http://x', attempts=3, wait=0, fn=flaky) == '42채널 헬스체크' and len(calls) == 3,  # nextsast:ignore ULTRA-TLS-002 — 시험용 가짜 URL 'http://x' 단정문 — 요청 아님
   '흔들린 호출은 재시도로 회복한다', calls)


def dead(_url):
    raise RuntimeError('HTTP 504 Gateway Timeout — FUNCTION_INVOCATION_TIMEOUT')


try:
    W.probe_with_retry('http://x', attempts=2, wait=0, fn=dead)  # nextsast:ignore ULTRA-TLS-002 — 시험용 가짜 URL 'http://x' — 요청 아님
    why_dead = '(예외 없음)'
except RuntimeError as e:
    why_dead = str(e)
ok('504' in why_dead, '재시도 뒤에도 실패하면 마지막 사유를 올린다', why_dead)
ok(W.main(['--in', p1, '--no-portal', '--no-reprobe']) == 0, '오프라인 본문(--in)으로 판정이 돈다')

print(f'health 판정기 시험 — {pass_n}항목 통과' + (f' · {fail_n}항목 실패' if fail_n else ''))
sys.exit(1 if fail_n else 0)
