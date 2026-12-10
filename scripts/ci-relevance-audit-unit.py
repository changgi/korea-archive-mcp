#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""관련성 감사 시험 — 열이 모자란 CSV 행에도 죽지 않는지 본다(네트워크 없이 가짜 MCP 로컬 서버).

2026-12-10 07:44 실측(tna): 감사가 '호출 실패 TypeError: unsupported operand type(s) for +: "NoneType" and "str"'
로 실패했다. 서버가 준 CSV 의 한 행에 열이 모자라면 csv.DictReader 가 그 칸들을 None 으로 채우고,
`r.get("title", "")` 은 그때 '' 가 아니라 None 을 돌려준다 — 빈 칸 처리 하나 때문에 수집기 고장처럼 보였다(이슈 #546).
이 시험은 짧은 행 + 정상 행이 섞인 응답을 로컬 서버로 돌려 감사 스크립트를 **실제로 실행**한다.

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

BODY = ''  # 응답 본문은 Handler 가 method 별로 만든다(initialize·tools/call)


class Handler(http.server.BaseHTTPRequestHandler):
    def do_POST(self):  # noqa: N802 — http.server 규약
        raw_in = self.rfile.read(int(self.headers.get('content-length') or 0))
        try:
            method = json.loads(raw_in or b'{}').get('method', '')
        except ValueError:
            method = ''
        if method == 'tools/call':
            data = {'jsonrpc': '2.0', 'id': 2, 'result': {'content': [{'type': 'text', 'text': CSV}]}}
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

print(f'관련성 감사 시험 — {pass_n}항목 통과' + (f' · {fail_n}항목 실패' if fail_n else ''))
sys.exit(1 if fail_n else 0)
