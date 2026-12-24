#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""관련성 감사 시험 — 열이 모자란 CSV 행에도 죽지 않는지 본다(네트워크 없이 가짜 MCP 로컬 서버).

2026-12-10 07:44 실측(tna): 감사가 '호출 실패 TypeError: unsupported operand type(s) for +: "NoneType" and "str"'
로 실패했다. 서버가 준 CSV 의 한 행에 열이 모자라면 csv.DictReader 가 그 칸들을 None 으로 채우고,
`r.get("title", "")` 은 그때 '' 가 아니라 None 을 돌려준다 — 빈 칸 처리 하나 때문에 수집기 고장처럼 보였다(이슈 #546).
이 시험은 짧은 행 + 정상 행이 섞인 응답을 로컬 서버로 돌려 감사 스크립트를 **실제로 실행**한다.

2026-12-24 실측(tna·nzarch): 채널이 실패해 결과 행이 0건이면 CSV 표 뒤 각주(※ 같은 질의로 이전에 찾은 기록…,
조회 실패 채널 안내…)에 쉼표가 있어 csv.DictReader 가 각주를 결과 행으로 읽었다 — 감사는 0건이 아니라
'1건·2건 일치 0 — 파서 오인 의심'으로 적었다(이슈 #554). 각주가 붙은 실패 응답을 돌려 ⚠️ 0건으로 읽는지 본다.

사용: python3 scripts/ci-relevance-audit-unit.py   (종료 코드 0 통과)
"""
from __future__ import annotations

import http.server
import json
import pathlib
import socketserver
import subprocess
import sys
import threading

HERE = pathlib.Path(__file__).resolve().parent
SCRIPT = HERE / 'relevance_audit.py'

# 서버가 실제로 내는 CSV 머리줄(app/api/[transport]/route.js 의 format='csv') + 열이 모자란 행/정상 행.
#   머리줄 다음 1행은 'node,sources' 만 있다 — title·partOf 가 None 으로 채워지는 그 모양이다.
CSV = ('교차수집 \'Korea\' — 채널별 [tna:2] → 병합 2건:\n'
       'node,sources,title,date,id,url,partOf,media,sameAs,ledger_same,ledger_related,ledger_date_cross\n'
       '1,tna\n'
       '2,tna,Korea 1950 — war photographs,1950,ABC-1,https://example.org/1,Foreign Office files,,,,,\n')

# 2026-12-24 실패 응답 모양 — 결과 행 0건 + 각주(쉼표가 들어 있는 줄이 여럿).
FAIL_CSV = ('\uad50\ucc28\uc218\uc9d1 \'Korea\' CSV — 채널별 [tna:—] → 병합 0건 (45건 상한):\n'
            'node,sources,title,date,id,url,partOf,media,sameAs,ledger_same,ledger_related,ledger_date_cross\n'
            '\n'
            '※ 그대로 스프레드시트·KARDA 온톨로지(nodes/edges)·통계 분석에 투입 가능. 권리 초판정: judge_rights.\n'
            '※ 조회 실패 채널 1곳(tna) — 이번 응답에 없을 뿐 그 기관에 기록이 없다는 뜻이 아닙니다(시간 초과·차단·응답 끊김). 해당 수집처만 다시: sources=\'tna\'\n'
            '  · tna: Error: HTTP 503\n'
            '※ 같은 질의로 이전에 찾은 기록(원장 축적본 — 이번 응답의 기관 원문 아님, 인용 전 기관 재확인):\n'
            '  · tna: Proposal to send SAS force to Korea, 1950 — https://changgi.github.io/korea-archive-mcp/data/r/1.html | Report by Acting Vice-Consul Campbell, 1949 — https://changgi.github.io/korea-archive-mcp/data/r/2.html\n'
            '※ 질의·회신·발견 기록은 원문 그대로 공개 누적 원장에 영구 축적됩니다(가공·삭제 없음 — 공개를 원치 않는 본인 정보는 질의에 넣지 마십시오) — https://changgi.github.io/korea-archive-mcp/data/\n'
            '📥 CSV 파일 내려받기(엑셀 한글 BOM 포함): https://korea-archive-mcp.vercel.app/export/csv/abc.csv\n')

BODY = ''  # 응답 본문은 Handler 가 method 별로 만든다(initialize·tools/call)


class Handler(http.server.BaseHTTPRequestHandler):
    csv_text = CSV

    def do_POST(self):  # noqa: N802 — http.server 규약
        raw_in = self.rfile.read(int(self.headers.get('content-length') or 0))
        try:
            method = json.loads(raw_in or b'{}').get('method', '')
        except ValueError:
            method = ''
        if method == 'tools/call':
            data = {'jsonrpc': '2.0', 'id': 2, 'result': {'content': [{'type': 'text', 'text': self.csv_text}]}}
        elif method == 'initialize':
            data = {'jsonrpc': '2.0', 'id': 1, 'result': {'protocolVersion': '2025-03-26', 'capabilities': {}, 'serverInfo': {'name': 'fake', 'version': '1'}}}
        else:  # notifications/initialized — 응답 본문 없음
            self.send_response(202)
            self.send_header('Content-Length', '0')
            self.end_headers()
            return
        raw = ('event: message\ndata: ' + json.dumps(data, ensure_ascii=False) + '\n').encode('utf-8')
        self.send_response(200)
        self.send_header('Content-Type', 'text/event-stream')
        self.send_header('Content-Length', str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def log_message(self, *a):  # noqa: D401 — 시험 출력을 어지럽히지 않는다
        pass


class HandlerFail(Handler):
    """결과 행 0건 + 각주(2026-12-24 tna·nzarch 실패 응답)를 돌려주는 가짜 서버."""
    csv_text = FAIL_CSV


pass_n = fail_n = 0


def ok(cond, label, extra=''):
    global pass_n, fail_n
    if cond:
        pass_n += 1
    else:
        fail_n += 1
        print(f'✗ {label}' + (f' — {extra}' if extra else ''))


with socketserver.TCPServer(('127.0.0.1', 0), Handler) as srv:
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    try:
        r = subprocess.run([sys.executable, str(SCRIPT), '--url', f'http://127.0.0.1:{port}/api/mcp', '--only', 'tna'],
                           capture_output=True, text=True, timeout=120)
    finally:
        srv.shutdown()
out = r.stdout + r.stderr

ok('TypeError' not in out, '짧은 CSV 행이 TypeError로 죽지 않는다', out[-400:])
ok(r.returncode == 0, '정상 행의 일치를 세어 통과한다(rc=0)', out[-400:])
ok('일치 1' in out, '짧은 행(빈 칸)은 일치 0으로 세고 정상 행만 센다', out[-400:])
ok('호출 실패' not in out, '수집기 실패로 잘못 적지 않는다', out[-400:])

# 2026-12-24 실패 응답 — 각주 줄(쉼표 포함)을 결과 행으로 세면 ❌ '파서 오인 의심'으로 실패한다.
with socketserver.TCPServer(('127.0.0.1', 0), HandlerFail) as srv:
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    try:
        r2 = subprocess.run([sys.executable, str(SCRIPT), '--url', f'http://127.0.0.1:{port}/api/mcp', '--only', 'tna'],
                            capture_output=True, text=True, timeout=120)
    finally:
        srv.shutdown()
out2 = r2.stdout + r2.stderr

ok('⚠️ tna' in out2 and '0건' in out2, '실패 각주는 결과 행이 아니라 0건(⚠️ 채널 장애)으로 읽는다', out2[-400:])
ok('파서 오인' not in out2 and '1건' not in out2 and '2건' not in out2, '각주를 기록으로 세어 파서 오인으로 몰지 않는다', out2[-400:])
ok(r2.returncode == 0, '0건(채널 장애)은 관련성 실패로 세지 않는다(rc=0)', out2[-400:])

print(f'관련성 감사 시험 — {pass_n}항목 통과' + (f' · {fail_n}항목 실패' if fail_n else ''))
sys.exit(1 if fail_n else 0)
