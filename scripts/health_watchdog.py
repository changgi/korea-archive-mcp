#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""health 판정기 — source_profile(institution='health') 응답을 읽어 '우리 회귀'만 실패로 만든다.

health 워크플로(매일 06:23 KST)가 이 스크립트를 부른다. 판정 규칙은 lib/health_classify.js와 같은 표지를 쓴다.

  ⛔ / 차단 표지(WAF·403·접근 거부)   기관 측 접근 거부 — 우회하지 않고 표시. 경고만(고장 아님).
  🔴 + '일시 조회 불가·timebox·지연·HTTP 429'  기관이 잠깐 흔들린 것 — 20초 뒤 한 번 더 확인하고, 회복되면 경고만.
  🔴 + 그 밖                          파서·구조 회귀 또는 우리 쪽 키·주소 — 즉시 실패(auto-health 이슈).

2026-12-07: 한국사DB(nedb)가 WAF 차단을 내자 이 스크립트 이전의 워크플로는 그것을 🔴로 세어 매일 실패했다
(이슈 #537). 차단은 기관 사정이고(15:15Z 차단 → 15:47Z 회복 실측), 우리 회귀가 아니다. 반대로 표지 없이
구조가 틀어지면 그대로 실패해야 한다 — 그래서 '차단'과 '회귀'를 문구로 가른다.
2026-12-18: HTTP 429(기관 호출 한도·과부하)를 transient 표지에 넣어 lib/health_classify.js 와 같게 했다.
2026-12-31: 위키미디어 CirrusSearch 과부하('cirrussearch-too-busy-error')도 transient 표지에 넣었다 — 12-30 실측 commons.
  일반 5xx·파싱 오류는 여전히 failed 다 — 진짜 버그를 숨기지 않는다.

사용
  python3 scripts/health_watchdog.py --url https://korea-archive-mcp.vercel.app/api/mcp
  python3 scripts/health_watchdog.py --in /tmp/health.json --no-portal --no-reprobe   # 오프라인 시험
종료 코드: 0 정상(차단·회복 포함) · 1 우리 회귀 또는 기관 장애가 재확인에서도 지속
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request

# lib/health_classify.js BLOCKED_MARKERS와 같은 문자열(다르면 scripts/ci-health-watchdog-unit.py가 실패한다).
BLOCK_MARKERS = ('접근 차단', 'WAF 차단', '접근 거부', '접속 불가', 'HTTP 401', 'HTTP 403', 'Forbidden')
TRANSIENT_MARKERS = ('일시 조회 불가', 'timebox', '응답 지연', 'HTTP 429', 'cirrussearch-too-busy')
TRANSIENT_429_RX = re.compile(r'HTTP\s+429(?!\d)')  # 'HTTP 4290' 같은 다른 코드를 429로 읽지 않는다
# 외부 장애 원인(판정은 현행대로 failed — 정책 결정 전에는 기준을 바꾸지 않는다). 표시만 갈라 '우리 회귀'와 구분한다.
# lib/health_classify.js TLS_CERT_MARKERS와 같은 문자열(다르면 scripts/ci-health-watchdog-unit.py가 실패한다).
TLS_CERT_MARKERS = ('CERT_HAS_EXPIRED', 'CERT_NOT_YET_VALID', 'DEPTH_ZERO_SELF_SIGNED_CERT', 'SELF_SIGNED_CERT_IN_CHAIN', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'ERR_TLS_CERT_ALTNAME_INVALID')
HTTP_5XX_RX = re.compile(r'HTTP\s+5\d\d(?!\d)')
CH_LINE = re.compile(r'^(🟢|🟡|🔴|⛔)\s+([a-z0-9_]+):\s*(.+)$')
PORTAL = 'https://www.archives.go.kr/next/newsearch/listSubjectDescription.do?query=%ED%95%9C%EA%B5%AD%EC%A0%84%EC%9F%81'
DOWN_RX = re.compile(r'Service Failure|시스템 점검')
# 국가기록원 포털을 직접 열 수 없을 때의 대체 근거 — 실서비스가 기관 장애 코드 04와 '0건 아님'을 적은 경우만.
ARCH_CODE04_RX = re.compile(r'외부 기관 점검\s*\(코드 04\)[^\n]*0건 아님')
# v5.4 네트워크 단절 — 실서비스가 '연결 실패: 시간 초과'로 적은 채널은 기관이 데이터센터·해외 망의 접속을
#   받지 않는 경우가 많다(2026-12-08 실측: 같은 주소가 한국 일반 회선 브라우저에서는 정상, Vercel·러너 망·
#   Cloudflare 경유에서는 연결 자체가 안 됨). 그때는 **러너 망에서 같은 기관 호스트를 직접 열어 보고**,
#   러너에서도 안 열리면 '기관 측 접속 제한'(기지)으로 기록한다 — 우리 회귀가 아니기 때문이다.
#   반대로 러너에서는 열리고 실서비스만 못 열면 그대로 실패로 남긴다(우리 쪽 출구 문제는 고칠 몫이다).
NET_FAIL_RX = re.compile(r'연결 실패|연결 불가|시간 초과')
CH_HOST = {'foia': 'https://opengov.seoul.go.kr/', 'nrich': 'https://portal.nrich.go.kr/'}


def host_open(url: str, timeout: float = 10) -> bool:
    """러너 망에서 기관 호스트가 열리는지 1회 확인(HTTP 오류도 '닿았다'로 본다 — 거부는 접근 제한 표지다)."""
    try:
        urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'KoreaArchiveMCP/1.0 (ci-unreachable-check)'}), timeout=timeout)  # nextsast:ignore ULTRA-SSRF-001 — 헬스체크 — 상수 CH_HOST 목록의 기관 호스트만 확인
        return True
    except urllib.error.HTTPError:  # 403 등은 응답이 온 것 — 접근 거부는 blocked 표지가 따로 다룬다
        return True
    except Exception:  # noqa: BLE001 — 연결 실패·시간 초과·DNS 실패는 모두 '닿지 않음'
        return False


def kind(msg: str) -> str:
    """실패 사유의 성질 — blocked | transient | failed (lib/health_classify.js classifyChannelError와 같은 규칙)."""
    m = str(msg or '')
    if any(s in m for s in BLOCK_MARKERS):
        return 'blocked'
    if any(s in m for s in TRANSIENT_MARKERS if s != 'HTTP 429') or TRANSIENT_429_RX.search(m):
        return 'transient'
    return 'failed'


def cause(msg: str) -> str:
    """failed 채널의 외부 장애 원인 — tls-cert | http-5xx | '' (kind()의 failed 판정 자체는 바꾸지 않는다).

    2027-01-01 실측: kyudb TLS 인증서 만료(CERT_HAS_EXPIRED) · i815/ndl HTTP 503. 우리 파서·키 회귀와
    구분해 보고하되, 현행 원칙(HTTP 5xx·TLS 문제도 failed)은 정책 결정 전까지 그대로 둔다.
    """
    m = str(msg or '')
    if any(s in m for s in TLS_CERT_MARKERS):
        return 'tls-cert'
    if HTTP_5XX_RX.search(m):
        return 'http-5xx'
    return ''


def channels(text: str) -> dict:
    """채널 줄만 — 파이프라인 신선도 줄('🔴 연구원 연구DB 색인(…)')과 범례는 채널이 아니다."""
    out = {}
    for raw in str(text or '').splitlines():
        m = CH_LINE.match(raw.strip())
        if m:
            out[m.group(2)] = {'icon': m.group(1), 'msg': m.group(3).strip()}
    return out


def portal_maintenance(timeout: float = 12) -> bool:
    """기관 자기 포털을 1회 직접 열어 점검 안내를 확인한다(러너 망에서 안 열리면 False — 우회하지 않음)."""
    try:
        req = urllib.request.Request(PORTAL, headers={'User-Agent': 'KoreaArchiveMCP/1.0 (ci-health)'})
        return bool(DOWN_RX.search(urllib.request.urlopen(req, timeout=timeout).read(12000).decode('utf-8', 'replace')))
    except Exception:  # noqa: BLE001 — 포털 확인 실패는 판정 실패가 아니다(대체 근거로 넘어간다)
        return False


def judge(text: str, portal=None, prober=None) -> dict:
    """한 번의 헬스 응답 판정. portal: () -> bool (국가기록원 점검 여부). None이면 확인하지 않는다.
    prober: (url) -> bool (러너 망에서 호스트가 열리는지). None이면 네트워크 단절 판정을 하지 않는다(오프라인 시험)."""
    rows = channels(text)
    res = {'channels': len(rows), 'blocked': [], 'known': {}, 'transient': [], 'unreachable': [], 'failed': [], 'external': {}, 'text': text}
    for key, row in rows.items():
        if row['icon'] == '⛔':
            res['blocked'].append(key)
            continue
        if row['icon'] != '🔴':
            continue
        k = kind(row['msg'])
        if k == 'blocked':  # v5.3 서버는 접근 거부를 ⛔로 내지만, 옛 배포·새 채널이 🔴로 내는 경우도 같은 뜻이다
            res['blocked'].append(key)
            res['known'][key] = '실서비스가 기관 거부(WAF·403 등)로 표시 — 접근 제한, 고장 아님'
        elif key == 'archives' and portal is not None and portal():
            res['known'][key] = '국가기록포털 자체 점검(Service Failure) — 이번 실행에서 포털 직접 확인'
        elif key == 'archives' and ARCH_CODE04_RX.search(text):
            res['known'][key] = '실서비스가 기관 장애 코드 04(HTTP_ERROR)로 표시 — 포털 확인은 러너 망에서 안 됨(우회 안 함)'
        elif k == 'transient':
            # v5.4 기관 호스트에 닿지 않는 경우 — 러너 망에서도 안 열릴 때만 '기관 측 접속 제한'으로 기록한다.
            host = CH_HOST.get(key)
            if prober is not None and host and NET_FAIL_RX.search(row['msg']) and not prober(host):
                res['unreachable'].append(key)
                res['known'][key] = f'기관 호스트 연결 불가(러너 망에서도 안 열림: {host}) — 데이터센터·해외 망 접속 제한 또는 기관 장애, 우리 회귀 아님'
            else:
                res['transient'].append(key)
        else:
            res['failed'].append(key)
            c = cause(row['msg'])
            if c:  # 판정은 failed 유지 — 보고서에서 외부 장애(5xx·TLS)와 우리 회귀를 갈라 보여 준다
                res['external'][key] = c
    res['exit'] = 1 if (res['failed'] or res['transient']) else 0
    return res


def merge_reprobe(first: dict, second: dict) -> dict:
    """재확인 결과 반영 — 처음에 흔들린 채널이 두 번째에 살아 있으면 '회복'으로 옮긴다(숨기지 않고 표에 남긴다)."""
    rows2 = channels(second['text'])
    alive = set(rows2) - set(second['transient']) - set(second['failed']) - set(second.get('unreachable') or [])
    recovered = sorted(k for k in first['transient'] if k in alive)
    missing = sorted(k for k in first['transient'] if k not in rows2)  # 두 번째 응답에서 아예 빠짐 — 회복으로 볼 수 없다
    out = dict(second)
    out['recovered'] = recovered
    # 두 번째에 여전히 없거나 실패면 그대로 실패 — 일시 장애가 계속되면 알린다.
    out['transient'] = sorted(set(second['transient']))
    out['failed'] = sorted(set(second['failed']) | set(missing))
    ext = {**(first.get('external') or {}), **(second.get('external') or {})}
    out['external'] = {k: v for k, v in ext.items() if k in out['failed']}
    out['blocked'] = sorted(set(first['blocked']) | set(second['blocked']))
    out['unreachable'] = sorted(set(first.get('unreachable') or []) | set(second.get('unreachable') or []))
    out['known'] = {**first['known'], **second['known']}
    out['exit'] = 1 if (out['failed'] or out['transient']) else 0
    return out


def _excerpt(o, n: int = 300) -> str:
    """응답·오류 본문의 앞부분 — 사유를 남기기 위한 것이라 길게 들고 있지 않는다."""
    if isinstance(o, (bytes, bytearray)):
        o = o.decode('utf-8', 'replace')
    return ' '.join(str(o or '').split())[:n]


def result_text(raw: str) -> str:
    """SSE·JSON 본문에서 tool 결과 텍스트를 고른다 — 첫 JSON 줄을 결과로 가정하지 않는다.

    2026-12-10 실측: 헬스 probe가 결과 없이 돌아왔을 때(step 61초 · Vercel 함수 상한 60s) 옛 코드는
    첫 JSON 줄을 결과로 읽다 `KeyError: 'result'`로 죽어 '왜 실패했는지'를 아무 데도 남기지 못했다.
    이제 줄을 모두 훑어 result가 있는 줄을 쓰고, 오류 봉투만 있으면 그 사유를 그대로 올린다.
    """
    err = None
    for line in raw.splitlines():
        s = (line[6:] if line.startswith('data: ') else line).strip()
        if not s.startswith('{'):
            continue
        try:
            j = json.loads(s)
        except ValueError:
            continue
        res = j.get('result')
        if isinstance(res, dict):
            for c in (res.get('content') or []):
                if isinstance(c, dict) and c.get('text'):
                    return c['text']
        if j.get('error'):
            err = j['error']
    if err is not None:
        raise RuntimeError(f"source_profile 응답이 오류입니다 — {_excerpt(json.dumps(err, ensure_ascii=False))}")
    raise RuntimeError(f"source_profile 응답에 결과(result)가 없습니다 — {_excerpt(raw) or '(빈 응답)'}")


def probe(url: str, timeout: float = 150) -> str:
    """MCP initialize → tools/call source_profile(health). 자동 검사 표시(X-KA-Probe)로 적재하지 않는다."""
    H = {'Content-Type': 'application/json', 'Accept': 'application/json, text/event-stream',
         'X-KA-Probe': 'health', 'User-Agent': 'KoreaArchiveMCP/1.0 (ci-health)'}

    def post(body, sid=None):
        h = dict(H)
        if sid:
            h['Mcp-Session-Id'] = sid
        req = urllib.request.Request(url, json.dumps(body).encode(), h)
        try:
            r = urllib.request.urlopen(req, timeout=timeout)
        except urllib.error.HTTPError as e:  # 429(레이트리밋)·504(함수 시간 초과) — 사유가 본문에 있다
            raise RuntimeError(f'HTTP {e.code} {e.reason} — {_excerpt(e.read())}') from e
        return r.headers.get('mcp-session-id'), r.read().decode('utf-8', 'replace')

    sid, _ = post({'jsonrpc': '2.0', 'id': 1, 'method': 'initialize',
                   'params': {'protocolVersion': '2025-03-26', 'capabilities': {}, 'clientInfo': {'name': 'ci-health', 'version': '1.0'}}})
    post({'jsonrpc': '2.0', 'method': 'notifications/initialized'}, sid)
    _, raw = post({'jsonrpc': '2.0', 'id': 2, 'method': 'tools/call',
                   'params': {'name': 'source_profile', 'arguments': {'institution': 'health'}}})
    return result_text(raw)


def probe_with_retry(url: str, attempts: int = 3, wait: float = 8, fn=None) -> str:
    """호출 자체가 흔들리면 한 번으로 결론 내지 않는다 — 시도마다 사유를 남기고 마지막 것을 올린다.

    2026-12-10: 응답이 결과 없이 돌아왔다(61초 · 함수 상한 60s). 그 순간 사람이 이 CLI를 돌려도
    같은 KeyError만 봤다 — 원인이 남지 않으면 재시도도 판단도 할 수 없다.
    """
    fn = fn or probe
    last: Exception | None = None
    tries = max(1, int(attempts))
    for i in range(1, tries + 1):
        try:
            return fn(url)
        except Exception as e:  # noqa: BLE001 — 네트워크·HTTP·파싱 모두 '다시 시도'로 이어진다
            last = e
            print(f'::warning::헬스체크 호출 실패 {i}/{tries} — {type(e).__name__}: {_excerpt(e, 200)}')
            if i < tries:
                time.sleep(max(0.0, float(wait)))
    raise last if last is not None else RuntimeError('헬스체크 호출 실패')


def load_text(path: str) -> str:
    raw = open(path, encoding='utf-8').read()
    try:  # MCP 응답 본문(JSON)과 순수 텍스트 둘 다 받는다 — 시험용
        j = json.loads(raw)
        return j['result']['content'][0]['text']
    except Exception:  # noqa: BLE001
        return raw


def report(res: dict, summary: str | None, text: str) -> None:
    print(text)
    lines = [f'- 채널 {res["channels"]}개 · 🔴 실패 {len(res["failed"])} · ⛔ 차단 {len(res["blocked"])}'
             f' · 연결 불가 {len(res.get("unreachable", []))} · 일시 지연 {len(res["transient"])} · 기지 {sorted(res["known"])}']
    ext = res.get('external') or {}
    if ext:
        lines.append('- 외부 장애 원인(판정은 failed 유지): ' + ', '.join(f'{k}={v}' for k, v in sorted(ext.items())))
    if res.get('recovered'):
        lines.append(f'- 다시 확인에서 회복: {res["recovered"]} (일시 지연 — 고장 아님)')
    for k, why in res['known'].items():
        print(f'::warning::기지 🔴 {k} — {why} (우리 회귀 아님 · 기관 복구 대기)')
    for k in res['blocked']:
        print(f'::warning::접근 제한 ⛔ {k} — 기관이 이 서버 망의 요청을 거부 (우회하지 않음 · 고장 아님)')
    for k in res.get('recovered', []):
        print(f'::warning::일시 지연 🔴 {k} — 다시 확인에서 회복(기관의 순간 지연)')
    for k in res.get('unreachable', []):
        print(f'::warning::연결 불가 🔴 {k} — 러너 망에서도 기관 호스트가 안 열린다(우리 회귀 아님 · 기관 접속 제한/장애)')
    for k in res['transient']:
        print(f'::warning::일시 지연 🔴 {k} — 다시 확인에서도 같은 지연')
    for k, c in sorted((res.get('external') or {}).items()):
        if c == 'tls-cert':
            print(f'::warning::외부 TLS 인증서 문제 🔴 {k} — 기관 서버 인증서 만료·불일치(우회하지 않음 · 우리 회귀 아님 후보)')
        elif c == 'http-5xx':
            print(f'::warning::외부 5xx 🔴 {k} — 기관 서버가 HTTP 5xx 응답(우리 회귀 아님 후보 · 판정 기준은 현행 failed 유지)')
    if res['failed']:
        print(f'::error::🔴 기지 외 채널 장애 {len(res["failed"])}곳({", ".join(res["failed"])}) — 기지 '
              f'{sorted(res["known"])}·차단 {sorted(res["blocked"])} 외 🔴는 즉시 점검'
              '(대표 기관이 죽은 채 심사에 들어가면 실행 완성도 점수 전체가 위험).')
    if summary:
        with open(summary, 'a', encoding='utf-8') as f:
            f.write('## 소스 헬스체크 판정\n' + '\n'.join(lines) + '\n\n```\n' + text + '\n```\n')


def main(argv=None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('--url', default='')
    ap.add_argument('--in', dest='inp', default='')
    ap.add_argument('--summary', default='')
    ap.add_argument('--json', dest='json_out', default='')
    ap.add_argument('--reprobe-seconds', type=int, default=20)
    ap.add_argument('--attempts', type=int, default=3, help='호출이 흔들릴 때 다시 시도할 횟수(기본 3)')
    ap.add_argument('--retry-wait', type=float, default=8, help='재시도 사이 대기 초(기본 8)')
    ap.add_argument('--no-retry', action='store_true', help='재시도 없이 1회만 호출(원인 확인용)')
    ap.add_argument('--no-reprobe', action='store_true')
    ap.add_argument('--no-portal', action='store_true')
    a = ap.parse_args(argv)
    if not a.url and not a.inp:
        ap.error('--url 또는 --in 이 필요합니다')
    portal = None if a.no_portal else portal_maintenance
    tries = 1 if a.no_retry else a.attempts
    try:
        text = probe_with_retry(a.url, attempts=tries, wait=a.retry_wait) if a.url else load_text(a.inp)
    except Exception as e:  # noqa: BLE001 — 호출 자체가 실패하면 그것이 곧 장애다
        print(f'::error::헬스체크 호출 실패(재시도 {tries}회) — {type(e).__name__}: {_excerpt(e)}'
              ' · 기관 포털이 러너에서 열리는지, 응답 시간이 Vercel 함수 상한(60s)에 닿았는지 확인')
        return 1
    res = judge(text, portal, prober=host_open)
    if res['transient'] and not res['failed'] and not a.no_reprobe:
        # 1차에서 흔들린 채널만 재확인 — 기관의 순간 지연을 회귀로 만들어 이슈를 열지 않는다(2026-12-06 NARA 실측).
        time.sleep(max(0, a.reprobe_seconds))
        try:
            text2 = probe_with_retry(a.url, attempts=min(2, tries), wait=a.retry_wait) if a.url else text
        except Exception as e:  # noqa: BLE001
            print(f'::error::재확인 호출 실패 — {type(e).__name__}: {_excerpt(e)}')
            return 1
        res = merge_reprobe(res, judge(text2, portal, prober=host_open))
    report(res, a.summary or None, text)
    if a.json_out:
        with open(a.json_out, 'w', encoding='utf-8') as f:
            json.dump({k: v for k, v in res.items() if k != 'text'}, f, ensure_ascii=False, indent=1)
    return res['exit']


if __name__ == '__main__':
    sys.exit(main())
