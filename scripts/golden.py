#!/usr/bin/env python3
"""골든 회귀 실행기 — 프로덕션 MCP에 tests/golden.json 케이스를 호출해 출력 '모양'을 검사한다(표준 라이브러리만).
사용: python3 scripts/golden.py [--url URL] [--only id1,id2] [--md 요약.md]
종료 코드: error 레벨 실패가 있으면 1. warn 레벨은 경고만."""
import json, re, sys, time, argparse, pathlib, urllib.request

ap = argparse.ArgumentParser()
ap.add_argument('--url', default='https://korea-archive-mcp.vercel.app/api/mcp')
ap.add_argument('--only', default='')
ap.add_argument('--md', default='')
a = ap.parse_args()
G = json.loads((pathlib.Path(__file__).resolve().parent.parent / 'tests' / 'golden.json').read_text(encoding='utf-8'))
H = {'Content-Type': 'application/json', 'Accept': 'application/json, text/event-stream', 'X-KA-Probe': 'golden'}  # 누적 원장 활용 집계 제외
# v3.102 외부 기관 WAF 차단은 코드 회귀가 아니다 — 실서비스가 내는 차단 표지(lib/nedb_waf.js WAF_MARK)를 보고
# '차단'을 따로 센다. 단 '정직한 차단 + 폴백 안내'(waf_must)를 갖춘 경우만 인정하고, 응답 크기·JSON 절단·
# 금지 패턴 위반은 차단 중에도 그대로 실패로 본다(차단을 빙자한 퇴행을 막는다).
# v5.1 기관 자체 점검·장애로 응답할 수 없는 경우도 같은 원리로 '차단'에 넣는다 — 국가기록원 포털이
# '시스템 점검(Service Failure)'을 내는 동안(2026-11-28~12-07)은 파서 회귀를 검증할 수 없고,
# 실서비스는 '0건 아님'을 명시한다. 표지가 없는데 같은 케이스가 실패하면 그대로 회귀로 남는다.
WAF_RX = re.compile(r'⛔\s*기관 WAF 차단')
# v5.1 기관 자체 점검·장애로 응답할 수 없는 경우도 같은 원리로 '차단'에 넣는다 — 국가기록원 포털이
# '시스템 점검(Service Failure)'을 내는 동안(2026-11-28~12-07)은 파서 회귀를 검증할 수 없고,
# 실서비스는 '0건 아님'을 명시한다. 표지가 없는데 같은 케이스가 실패하면 그대로 회귀로 남는다.
OUTAGE_RX = re.compile(r'일시 조회 불가[^\n]*외부 기관 점검')
# v5.7 접속 불가 — 기관 호스트에 연결 자체가 안 되는 경우(데이터센터·해외 망 차단). 실서비스가 '⛔ … 접속 불가 … 0건 아님'으로
#   사실대로 표시하면 차단으로 센다(0건으로 지어내지 않고, 브라우저 확인 주소를 함께 준 경우만).
NET_RX = re.compile(r'⛔[^\n]*접속 불가')
BLOCK_RX = re.compile(WAF_RX.pattern + '|' + OUTAGE_RX.pattern + '|' + NET_RX.pattern)


def post(body, sid=None, t=120):
    h = dict(H)
    if sid:
        h['Mcp-Session-Id'] = sid
    r = urllib.request.urlopen(urllib.request.Request(a.url, json.dumps(body).encode(), h), timeout=t)  # nextsast:ignore ULTRA-SSRF-001 — 골든 시험 클라이언트 — 대상은 a.url(로컬/상수 서버)
    return r.headers.get('mcp-session-id'), r.read().decode('utf-8', 'replace')


# v5.2 외부 응답 변동 방어 — 실패한 케이스는 한 번 더 부른다(기관의 순간 지연·차단은 몇 초 뒤 풀린다).
#   같은 실패가 재시도에서도 나오면 그대로 회귀다. 채널 실패 표지(기관:—·조회 실패 채널·일시 조회 불가)가 보인 경우만 한 번 더(최대 2회).
#   2026-12-06 22:39Z 실행에서 NARA가 순간적으로 응답하지 않아 karda-same-record·csv-ledger-columns가 코드 회귀 없이 실패했다(실측).
CHFAIL_RX = re.compile(r'\b[a-z0-9_]+:—|조회 실패 채널|일시 조회 불가')
# v5.8 장서각(한국학중앙연구원) 간헐 403 — 2026-12-11 01:02Z golden 실측: jsg-ancient-doc이 101B로 두 번 연속 실패했고
#   1분 뒤 같은 요청은 정상 전문(청구기호·소장처)을 돌려줬다. 같은 실행의 jsg-uigwe-haeje도 첫 403 뒤 재시도로 통과.
#   기관이 수십 초 자동 요청을 거부하는 성격이라 '일시'로 보고 재시도한다. LoC·DNZ처럼 서버 망 상시 403은 여기 넣지 않는다(재시도해도 같다).
JSG_TRANSIENT_RX = re.compile(r'장서각 오류\(Error: HTTP (?:403|429|5\d\d)\)')

def call_case(c):
    probs, txt = [], ''
    try:
        _, raw = post({'jsonrpc': '2.0', 'id': 2, 'method': 'tools/call', 'params': {'name': c['tool'], 'arguments': c['args']}}, sid)
        line = next((ln[6:] if ln.startswith('data: ') else ln for ln in raw.splitlines() if ln.lstrip('data: ').startswith('{')), '{}')
        j = json.loads(line)
        if 'error' in j:
            probs.append('JSON-RPC 오류 ' + json.dumps(j['error'], ensure_ascii=False)[:120])
        txt = ((j.get('result') or {}).get('content') or [{}])[0].get('text', '')
    except Exception as e:
        probs.append(f'호출 실패 {type(e).__name__}: {str(e)[:100]}')
    return txt, probs

sid, _ = post({'jsonrpc': '2.0', 'id': 1, 'method': 'initialize', 'params': {'protocolVersion': '2025-03-26', 'capabilities': {}, 'clientInfo': {'name': 'golden', 'version': '1'}}})
post({'jsonrpc': '2.0', 'method': 'notifications/initialized'}, sid)
only = set(filter(None, a.only.split(',')))
rows, errs, warns, blocked = [], 0, 0, 0
retry_left = 10  # v5.2 전체 재시도 예산 — 회귀가 넓게 터진 날 재시도가 실행 시간(15분 상한)을 잡아먹지 않게
# v5.8 실행 시간 창 — 워크플로 job 상한이 15분이고(push 실행은 배포 대기 150초 뒤 시작) 181케이스 자체가 10~13분을 쓴다.
#   케이스별 재시도(장서각 403 등)가 그 상한을 넘기면 초록이어야 할 실행이 'cancelled'로 잘리므로, 스크립트가 시작한 뒤
#   RETRY_WINDOW_S 를 지나면 재시도를 하지 않고 그 사실을 표에 적는다(검사는 그대로 실패로 남는다 — 덮지 않음).
RETRY_WINDOW_S = 600
T_START = time.time()
for c in G['cases']:
    if only and c['id'] not in only:
        continue
    t0 = time.time(); probs = []; txt = ''; tries = 0
    while True:
        txt, probs = call_case(c)
        nb = len(txt.encode('utf-8'))
        if txt and nb > G['max_bytes']:
            probs.append(f'응답 {nb}B > {G["max_bytes"]}B(PlayMCP 24KB 상한)')
        for rx in c.get('must', []):
            if txt and not re.search(rx, txt):
                probs.append(f'없음: /{rx}/')
        for rx in c.get('must_not', []):
            if txt and re.search(rx, txt):
                probs.append(f'금지 패턴 출현: /{rx}/')
        if c.get('json_fence') and txt:  # v3.58 코드펜스 안 JSON이 실제로 파싱되는지 — 24KB 가드가 문자열을 자르면 json.loads가 실패한다(정규식만큼는 못 잡는 결함)
            m = re.search(r'```json\n([\s\S]*?)\n```', txt)
            if not m:
                probs.append('JSON 코드펜스 없음(절단 의심)')
            else:
                try:
                    json.loads(m.group(1))
                except Exception as e:  # noqa: BLE001
                    probs.append(f'JSON 파싱 실패: {str(e)[:80]}')
        if not txt and not probs:
            probs.append('빈 응답')
        # v5.2 재시도 — 외부 채널이 흔들려 실패했으면 몇 초 뒤 같은 요청을 다시 한다(재시도로 통과하면 그 사실을 표에 남긴다: 숨기지 않음)
        # 차단 표지(⛔ WAF/접속 불가·기관 점검)가 이미 보이면 몇 초 뒤 다시 불러도 같다 — 재시도로 실행 시간(15분 상한)을
        #   쓰지 않는다(2026-12-08 golden 이 13m58s 까지 차올랐다).
        chfail = bool(txt) and bool(CHFAIL_RX.search(txt) or JSG_TRANSIENT_RX.search(txt)) and not BLOCK_RX.search(txt)
        # v5.8 케이스별 재시도 — 장서각처럼 기관이 수십 초 거부하는 경우는 tests/golden.json 케이스에
        #   retries(재시도 횟수)·retry_delays(초 배열)로 적는다. 적지 않은 케이스의 기본 동작은 그대로(일시 표지 2회·그 외 1회).
        extra = c['retries'] if isinstance(c.get('retries'), int) and c.get('retries') > 0 else (2 if chfail else 1)
        delays = c.get('retry_delays') or []
        retry_window_open = (time.time() - T_START) < RETRY_WINDOW_S
        if probs and tries < extra and retry_left > 0 and retry_window_open:
            tries += 1; retry_left -= 1
            time.sleep(delays[tries - 1] if tries - 1 < len(delays) else (8 if chfail else 4))
            continue
        break
    # v5.1 "또는" 계약 — 기관 접근 거부(403)처럼 **둘 중 하나면 정상**인 경우를 한 케이스로 적는다(연 결된 기관에는 진짜 0, 막힌 기관에는 이름 붙은 접근 거부).
    #   alt: [[rx, rx], …] — 어느 한 묶음이 전부 맞으면 통과(하나도 안 맞으면 실패).
    alts = c.get('alt', [])
    if alts and txt and not any(all(re.search(rx, txt) for rx in grp) for grp in alts):
        probs.append('대안 불충족: ' + ' | '.join(' + '.join(f'/{x}/' for x in grp) for grp in alts))
    lv = c.get('level', 'error')
    is_blocked = bool(txt) and bool(c.get('waf_ok') or c.get('block_ok')) and bool(BLOCK_RX.search(txt))
    exempt_note = ''
    if is_blocked:  # 외부 차단 — 결과 기대(must) 불일치는 차단이 설명한다. 정직한 폴백·금지 패턴·크기는 그대로 검사
        # v5.3 차단 중에는 '차단을 사실대로 알리는 문구'가 must_not 과 부딪힌다 — 예: foia-no-false-result 의
        #   '조회 실패 채널'(실패한 채널을 숨기지 않고 알리는 줄)은 기관이 응답하지 않는 동안에는 반드시 나온다.
        #   케이스가 block_exempt_not 으로 지정한 패턴만 차단 중 면제하고, 면제한 사실은 표에 적는다(숨기지 않음).
        exempt = {f'금지 패턴 출현: /{rx}/' for rx in (c.get('block_exempt_not') or [])}
        hard = [p for p in probs if p.startswith(('금지 패턴', '응답 ', 'JSON', '호출 실패', '빈 응답')) and p not in exempt]
        cleared = [p for p in probs if p in exempt]
        if cleared:
            exempt_note = '차단 중 정직 표기 허용: ' + ', '.join(re.sub(r'^금지 패턴 출현: /(.*)/$', r'\1', p) for p in cleared)
        miss = [f'차단 폴백 표지 없음: /{rx}/' for rx in (c.get('waf_must') or c.get('block_must') or []) if not re.search(rx, txt)]
        probs = hard + miss
    ok = not probs
    if is_blocked and ok:
        blocked += 1
    elif not ok:
        if lv == 'error':
            errs += 1
        else:
            warns += 1
    mark = '⛔' if (is_blocked and ok) else ('✅' if ok else ('❌' if lv == 'error' else '⚠️'))
    retry_note = f'↻ 재시도 {tries}회 후 {"통과" if ok else "같은 실패"}' if tries else ''
    if probs and not tries and not retry_window_open:
        retry_note = f'↻ 재시도 생략(실행 {int(time.time() - T_START)}s > {RETRY_WINDOW_S}s 시간 창)'
    detail = '; '.join(filter(None, [retry_note, "; ".join(probs)[:300], exempt_note]))
    rows.append(f'| {mark} | `{c["id"]}` | {c["tool"]} | {nb}B | {time.time() - t0:.1f}s | {detail} |')
    print(f'{mark} {c["id"]:<20} {nb:>6}B {time.time() - t0:5.1f}s {detail[:200]}', flush=True)
    time.sleep(1)
md = f'## 골든 회귀 — error 실패 {errs} · 경고 {warns} · 외부 기관 차단 {blocked} · 전체 {len(rows)}\n\n' + (f'> ⛔ {blocked}건은 기관 WAF·자체 점검으로 응답할 수 없어 구조 검증을 건너뛴 경우입니다(코드 회귀 아님 — 실서비스가 사실대로 표시하고 대체 경로를 안내). 표지가 사라지면 같은 케이스가 다시 채점됩니다.\n\n' if blocked else '') + '| | 케이스 | 도구 | 크기 | 시간 | 문제 |\n|---|---|---|---|---|---|\n' + '\n'.join(rows) + '\n'
if a.md:
    pathlib.Path(a.md).write_text(md, encoding='utf-8')
sys.exit(1 if errs else 0)
