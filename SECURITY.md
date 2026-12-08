# 보안 정책 · 취약점 제보

`korea-archive-mcp`는 **공개 MCP 엔드포인트**(`https://korea.archives.ai.kr/api/mcp`)로 기록관
카탈로그를 대신 조회하는 서버입니다. 보안 문제는 공개 이슈 대신 아래 **비공개 경로**로 알려 주세요.

> **기록이 안 나오거나 판독이 틀린 것은 보안 문제가 아닙니다** — 그건 일반 이슈로 주세요
> (채널 이름 · 질의 · 응답 앞부분). 여기서 다루는 것은 서버·데이터 경계의 문제입니다.

## 제보하는 방법

| 경로 | 주소 |
|---|---|
| **GitHub 비공개 제보** (권장) | 저장소 → **Security** 탭 → **Report a vulnerability** |
| **메일** | **chgsong@naver.com** — 제목 앞에 `[SECURITY]` |

담아 주시면 좋은 것:

- 무엇이 문제인지 한 줄 요약, 영향받는 경로(예: `app/api/[transport]/route.js`, `lib/rights.js`,
  `app/api/channels/*`)
- 재현 방법(JSON-RPC 요청 본문 또는 질의) — **실제 기관 키·개인정보는 넣지 말고** 가짜 값으로
- 영향(정보 노출 · 위조 · 임의 요청(SSRF) · 비용 유발 · 서비스 거부)과 확인한 환경

## 다루는 범위

| 범위 안 | 범위 밖 |
|---|---|
| MCP 서버(도구 20종) — 입력 검증 · 업스트림 요청 · 응답 처리 | 기관 사이트 자체의 결함(해당 기관에) |
| IIIF 브리지(`/iiif/*`), CSV·문서 내보내기(`/export/*`) | MCP 클라이언트(Claude Desktop · Cursor 등) |
| 채널 상태판·인벤토리 API(`/api/channels/*`) | Vercel · Upstash 플랫폼 자체 |
| 원장(ledger) 적재 경계 — 검색어·사용자 정보를 남기지 않는가 | 기관 데이터의 내용 정확성(→ 일반 이슈) |

특히 관심 있게 보는 것:

- **SSRF·키 노출**: 사용자 입력이 업스트림 URL·헤더로 흘러 들어 내부 주소를 부르거나, 기관 API
  키가 응답·로그·오류 메시지에 실리는 경우
- **프롬프트 주입**: 기관 문서 제목·본문에 심긴 지시문이 도구 출력(요약·권리 판정·인용)을 바꾸는 경우
- **개인정보·민감 기록**: 포로·사망자·묘지·수형자 관련 기록이나 실명이 링크 이상으로 노출되는 경우
- **비용·한도 유발**: 한 요청이 과도한 업스트림 호출·캐시 우회를 만들어 기관 또는 Upstash 한도를
  소진시키는 경우
- **차단 우회**: 기관이 거부한 요청을 프록시·위장 UA 등으로 우회하는 경로가 생긴 경우
  (이 프로젝트는 우회하지 않는 것이 원칙입니다 — 그 원칙이 깨지면 그 자체가 결함입니다)

## 이 저장소에 있는 것 / 없는 것

- **기관 API 키는 저장소에 없습니다.** 환경 변수(Vercel · 로컬 `.env.local`)에만 둡니다.
- **검색어·사용자 정보를 원장에 적재하지 않습니다.** 자동 호출은 `X-KA-Probe` 헤더로 구분합니다.
  이 경계가 깨지는 경우를 발견하면 알려 주세요.
- 공개 엔드포인트에는 IP별 요청 상한이 있습니다(`KA_RATE_LIMIT` 등).

## 응답

| 단계 | 목표 |
|---|---|
| 접수 확인 | 3일 안 |
| 영향·심각도 1차 판단 | 7일 안 |
| 고침·배포 | 심각도에 따라 — 키 노출·SSRF·개인정보는 우선 |
| 공개 | 고침 배포 뒤, 제보자와 시점을 합의해 GitHub Security Advisory로 |

혼자 운영하는 저장소라 기간을 넘길 수 있습니다. 넘길 것 같으면 먼저 알려 드립니다.

## 신고자 보호

선의로 제보해 주신 분에게 법적 조치를 취하지 않습니다. 다만 **다른 사람의 정보를 열람·보관·공개하는
행위**, 서비스 중단, 기관 시스템에 대한 침해 시도는 포함되지 않습니다. 재현은 **본인이 만든 값과
로컬 환경**에서, `X-KA-Probe` 헤더를 붙여 부하를 주지 않는 선에서 해 주세요.

---

### English summary

Report vulnerabilities **privately** — GitHub **Security → Report a vulnerability**, or
**chgsong@naver.com** with `[SECURITY]`. In scope: the MCP server and its 20 tools, the IIIF
bridges, the export routes, the channel status APIs, and the ledger's privacy boundary. Highest
severity: SSRF or API-key leakage through tool inputs, prompt injection from document metadata
that changes a tool's output, personal data beyond links, requests that exhaust an institution's
or Upstash's quota, and any path that bypasses an institution's block. Institution API keys live
only in environment variables; automated calls carry `X-KA-Probe` and are not written to the
ledger. Acknowledgement within 3 days, initial assessment within 7. Working results that are
simply wrong or missing are ordinary issues, not security reports.
