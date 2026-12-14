# AI 신뢰성 사실 라벨 — korea-archive-mcp KOREA ARCHIVE 통합검색 · MCP 도구 20종

- 종합 등급 **B** (최저 E) · claim 8 × TCM 6
- L1 1 · L2 7 · L3 0 · 실측 7 · 측정불가 3
- 전송 **0바이트 무전송** · 승인 게이트 P0 읽기(검색·조회) / P1 사람이 원문·권리를 확인한 뒤 인용 / P2 외부 쓰기 없음 · 강등 채널 조회 실패 → «0건 아님 · 조회 실패» 표시 + 과거 관측·원장 축적본(인용 전 재확인) → 사람이 원 기관 확인

| claim | 값 | 등급 | 근거 |
|---|---|---|---|
| 8개국 43개 기록 채널 동시 검색 (L2/measured) | 43 채널 | B | https://github.com/changgi/korea-archive-mcp/blob/main/lib/channels.js |
| 채널 상태 점검 성공률 90.5%(정상 38 · 실패 2 · 차단 2) (L2/measured) | 90.5 % | B | https://github.com/changgi/korea-archive-mcp/blob/main/README.md |
| 42채널 전체 상태 응답 8.0초(채널별 중앙값 2.6초) (L2/measured) | 8.0 초 | B | https://github.com/changgi/korea-archive-mcp/blob/main/README.md |
| 교차검색 응답 10.28~13.05초(질의 «장진호» 3회) (L2/measured) | 10.28 초 | B | https://github.com/changgi/korea-archive-mcp/blob/main/README.md |
| 발견 누적 원장 1,434건(지우지 않고 중복만 묶음) (L2/measured) | 1434 건 | B | https://korea.archives.ai.kr/api/mcp |
| 원격 MCP 도구 20종 (L2/measured) | 20 종 | B | https://korea.archives.ai.kr/api/mcp |
| 바구니·비교표·내보내기 문서는 브라우저에서 만들어 외부 전송 0바이트 (L2/measured) | 0 바이트 | B | https://github.com/changgi/korea-archive-mcp/blob/main/README.md |
| 로컬 sLLM은 질의 확장·요약·권리 판단 초안만 맡고 확정하지 않음 (L1/ai) | — | E | — |

## 측정불가 (감점 없음)
- 검색 정밀도·재현율 — 사람이 만든 «정답 기록 목록» 표본이 아직 없다 — 미측정을 100%로 적지 않는다
- 기관별 응답 시간의 대표값 — 기관 서버 상태·해외망에 따라 매번 달라져 고정값을 주장하지 않는다
- 동시 사용자 처리량 — 부하 시험 표본이 없다
