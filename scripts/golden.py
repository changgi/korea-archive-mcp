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
BLOCK_RX = re.compile(WAF_RX.pattern + '|' + OUTAGE_RX.pattern)


def post(body, sid=None, t=120):
    h = dict(H)
    if sid:
        h['Mcp-Session-Id'] = sid
    r = urllib.request.urlopen(urllib.request.Request(a.url, json.dumps(body).encode(), h), timeout=t)
    return r.headers.get('mcp-session-id'), r.read().decode('utf-8', 'replace')


sid, _ = post({'jsonrpc': '2.0', 'id': 1, 'method': 'initialize', 'params': {'protocolVersion': '2025-03-26', 'capabilities': {}, 'clientInfo': {'name': 'golden', 'version': '1'}}})
post({'jsonrpc': '2.0', 'method': 'notifications/initialized'}, sid)
only = set(filter(None, a.only.split(',')))
rows, errs, warns, blocked = [], 0, 0, 0
for c in G['cases']:
    if only and c['id'] not in only:
        continue
    t0 = time.time(); probs = []; txt = ''
    try:
        _, raw = post({'jsonrpc': '2.0', 'id': 2, 'method': 'tools/call', 'params': {'name': c['tool'], 'arguments': c['args']}}, sid)
        line = next((ln[6:] if ln.startswith('data: ') else ln for ln in raw.splitlines() if ln.lstrip('data: ').startswith('{')), '{}')
        j = json.loads(line)
        if 'error' in j:
            probs.append('JSON-RPC 오류 ' + json.dumps(j['error'], ensure_ascii=False)[:120])
        txt = ((j.get('result') or {}).get('content') or [{}])[0].get('text', '')
    except Exception as e:
        probs.append(f'호출 실패 {type(e).__name__}: {str(e)[:100]}')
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
    # v5.1 "또는" 계약 — 기관 접근 거부(403)처럼 **둘 중 하나면 정상**인 경우를 한 케이스로 적는다(연 결된 기관에는 진짜 0, 막힌 기관에는 이름 붙은 접근 거부).
    #   alt: [[rx, rx], …] — 어느 한 묶음이 전부 맞으면 통과(하나도 안 맞으면 실패).
    alts = c.get('alt', [])
    if alts and txt and not any(all(re.search(rx, txt) for rx in grp) for grp in alts):
        probs.append('대안 불충족: ' + ' | '.join(' + '.join(f'/{x}/' for x in grp) for grp in alts))
    lv = c.get('level', 'error')
    is_blocked = bool(txt) and bool(c.get('waf_ok') or c.get('block_ok')) and bool(BLOCK_RX.search(txt))
    if is_blocked:  # 외부 차단 — 결과 기대(must) 불일치는 차단이 설명한다. 정직한 폴백·금지 패턴·크기는 그대로 검사
        hard = [p for p in probs if p.startswith(('금지 패턴', '응답 ', 'JSON', '호출 실패', '빈 응답'))]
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
    rows.append(f'| {mark} | `{c["id"]}` | {c["tool"]} | {nb}B | {time.time() - t0:.1f}s | {"; ".join(probs)[:300]} |')
    print(f'{mark} {c["id"]:<20} {nb:>6}B {time.time() - t0:5.1f}s {"; ".join(probs)[:200]}')
    time.sleep(1)
md = f'## 골든 회귀 — error 실패 {errs} · 경고 {warns} · 외부 기관 차단 {blocked} · 전체 {len(rows)}\n\n' + (f'> ⛔ {blocked}건은 기관 WAF·자체 점검으로 응답할 수 없어 구조 검증을 건너뛴 경우입니다(코드 회귀 아님 — 실서비스가 사실대로 표시하고 대체 경로를 안내). 표지가 사라지면 같은 케이스가 다시 채점됩니다.\n\n' if blocked else '') + '| | 케이스 | 도구 | 크기 | 시간 | 문제 |\n|---|---|---|---|---|---|\n' + '\n'.join(rows) + '\n'
if a.md:
    pathlib.Path(a.md).write_text(md, encoding='utf-8')
sys.exit(1 if errs else 0)
