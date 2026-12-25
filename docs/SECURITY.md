# korea-archive-mcp — 위협 모델 (SECURITY.md)

> 위험을 재는 기준. 기능을 더할 때 **신뢰 경계**를 먼저 본다. 취약점 제보 경로 · 응답 기한 · 범위 밖 항목은 루트 [`SECURITY.md`](../SECURITY.md) 가 정본이다. 상세 감사는 `agent-guardrail-gate` 스킬을 쓴다.
> 최종 갱신: 2026-12-25

## 자산 (Assets)

- **기관 API 키** — `NARA_API_KEY` · `ARCHIVES_API_KEY` · `NLK_API_KEY` · `EUROPEANA_API_KEY` · `DNZ_API_KEY` · `DPLA_API_KEY` · `SI_API_KEY` · `KOREANWAR_API_TOKEN`. 응답 · 로그 · 오류 메시지 · 저장소 어디에도 값이 실리면 안 된다.
- **Upstash KV 자격 증명** — `KV_REST_API_URL` · `KV_REST_API_TOKEN`(또는 `UPSTASH_REDIS_REST_*`). 레이트리밋과 발견 누적 원장의 저장소다.
- **원장(ledger)의 개인정보 경계** — 발견 누적 원장(`docs/data/discovered.jsonl` · `/api/ledger/[day]`)에는 공개 기록의 발견 사실만 쌓고, 검색어 · IP · 사용자 식별자는 적재하지 않는다.
- **공개 엔드포인트의 가용성 · 비용** — MCP 20도구(`/api/mcp`), 43채널 상태 API(`/api/channels/*`), IIIF 브리지(`/iiif/*`), CSV 내보내기(`/export/csv/[tok]`), 에이전트 브리지(`/api/agentic/*`), 랜딩 · 콘솔 페이지.
- **배포 · 저장소 무결성** — Vercel 환경 변수(`deploy-prebuilt.yml` 시크릿 포함), `main` 브랜치, GitHub Pages 정적 문서(`docs/`), 골든 회귀 기준(`tests/golden.json`).

## 행위자 (Actors)

- **공개 방문자 · MCP 클라이언트(Claude · Cursor 등)** — 인증 없이 도구 20종을 호출한다. 입력 · 부하를 통제할 수 없는 상대다.
- **기관 API(업스트림)** — 응답 본문 · 문서 제목 · 메타데이터를 우리가 통제하지 못한다. 그 안에 지시문이나 큰 페이로드가 들어올 수 있다.
- **자동 점검 트래픽** — `golden.yml` · `health.yml` · `ledger.yml` 등이 `X-KA-Probe` 헤더로 표시된다. 상한이 높을 뿐(분당 400회) 무제한이 아니다.
- **악의적 공격자** — SSRF · 키 탈취 · 비용 소진 · 서비스 거부 · 원장 오염을 노린다.
- **잘못 움직이는 AI 에이전트** — 도구를 넓은 질의로 반복 호출하거나, 문서 메타데이터에 심긴 지시문을 따른다.
- **운영자(저장소 소유자)** — 환경 변수 · 배포 · 워크플로를 직접 다룬다. 단일 운영자다.

## 신뢰 경계 (Trust boundaries)

- **HTTP 요청 경계** — `/api/mcp` JSON-RPC 본문(도구 이름 · 인자), 질의 문자열(`query` · `keyword` · `url` 계열 인자), `/api/channels/search` · `/api/overseas` 의 쿼리, `/export/csv/[tok]` 의 압축 토큰, `/iiif/*` 의 경로 조각은 모두 **믿지 않는 입력**이다.
- **업스트림 경계** — 기관 API 응답의 제목 · 요약 · 메타데이터는 **데이터**이지 지시가 아니다. 도구 출력(인용 · 권리 판정 · 요약)을 바꾸는 데 쓰이면 안 된다.
- **비밀 경계** — 기관 키 · KV 토큰은 Vercel · 로컬 `.env.local` 환경 변수에만 있다. 저장소 · 문서 · 클라이언트 응답 · 브라우저로 건너가지 않는다.
- **클라이언트 경계** — 에이전트 웹(`/agentic-web`)의 AI 모델 키는 방문자 브라우저(localStorage)에만 있고 서버는 받지도 저장하지도 않는다. 바구니 · 내보내기 문서도 브라우저 안에서 만든다(외부 전송 0B).
- **배포 경계** — `github.com/changgi/korea-archive-mcp` → GitHub Actions(`verify.yml` · `deploy-prebuilt.yml`) → Vercel(icn1) · GitHub Pages(`docs/`). 워크플로 권한(`permissions: contents: read`) 밖의 쓰기는 없다.

## 위협 (Threats · STRIDE)

- **S · 스푸핑** — 레이트리밋 헤더 위조(`X-Forwarded-For` 등)로 IP별 상한을 피하거나, `X-KA-Probe` 를 사칭해 상한을 우회하는 경우. 자동 점검은 자기 표시로 상한만 높이고 무제한은 두지 않는다.
- **T · 변조** — 원장(`discovered.jsonl`) 항목을 임의로 덮어쓰거나, 골든 회귀 기준 · 문서 수치를 느슨하게 바꾸는 커밋. 원장은 지우지 않고 갱신만 하며 등록부 사슬(`records_register.py --verify`)로 검사한다.
- **R · 부인** — 자동 점검과 사람 호출이 섞여 활용 집계가 오염되는 경우. `X-KA-Probe` 요청은 집계에서 제외한다.
- **I · 정보 노출** — 기관 키가 오류 메시지 · 응답 본문 · 로그 · 저장소에 실리거나, 검색어 · IP 가 원장 · 이슈 초안에 남거나, 포로 · 사망자 등 민감 기록의 실명이 링크 이상으로 노출되는 경우.
- **D · 서비스 거부 · 비용** — 한 요청이 과도한 업스트림 호출을 만들거나(채널 동시 조회 20곳 이상은 3회로 계산), CSV 압축 토큰을 팽창시켜(770배 실측 사례) 함수 자원을 소진하거나, 업스트림 한도(HTTP 429)를 유발하는 경우. CSV 는 토큰 100,000자 · 결과 1MB 상한, 공개 호출은 IP별 분당 60회(`KA_RATE_LIMIT` · `KA_RATE_WINDOW_SEC`).
- **E · 권한 상승** — 사용자 입력이 업스트림 URL · 헤더로 흘러 내부 주소를 부르는 SSRF, 문서 메타데이터 프롬프트 주입으로 도구 출력(권리 판정 · 요약 · 인용)을 바꾸는 경우, 기관 차단을 프록시 · 위장 UA 로 우회하는 경로.
- **공통 원칙** — 기관이 막은 접근은 우회하지 않고 차단으로 표시한다. 조회 실패를 0건(부재)으로 단정하지 않는다. 이 두 원칙이 깨지는 것 자체가 결함이다.

## 비밀 관리 (Secrets)

- 모든 키 · 토큰은 환경 변수(Vercel 프로덕션/프리뷰 · 로컬 `.env.local`)에만 둔다. 저장소 · `docs/` · `public/` · 문서 · 테스트 픽스처에 값을 적지 않는다.
- 코드는 `process.env.ARCHIVES_API_KEY` 처럼 **이름**만 읽는다. 값이 비면 그 채널은 조회 불가로 표시하고 지어내지 않는다.
- 새 비밀은 `.env*`(gitignore) · GitHub Actions Secret · Vercel 환경 변수에 등록하고, 커밋 전에 `git diff` 에 `API_KEY` · `TOKEN` · `PASSWORD` 값이 섞였는지 확인한다.
- 키가 노출됐다고 판단되면 먼저 해당 기관 · Upstash 에서 키를 회전하고, 공개 이력이 남았으면 이력 정리 · 노출 범위 기록을 남긴다. `SECURITY.md` 의 제보 경로로 들어온 키 노출은 최우선으로 다룬다.
- 워크플로 시크릿(`VERCEL_TOKEN` · `VERCEL_ORG_ID` · `VERCEL_PROJECT_ID`)은 `deploy-prebuilt.yml` 에서만 읽고 로그에 출력하지 않는다.

## 취약점 신고 (Reporting)

- **경로** — GitHub 저장소 **Security → Report a vulnerability**(비공개 제보, 권장) 또는 루트 `SECURITY.md` 에 적힌 메일(`[SECURITY]` 제목). 공개 이슈에 재현 · 키 · 개인정보를 올리지 않는다.
- **응답 기한** — 접수 확인 3일 안 · 영향 · 심각도 1차 판단 7일 안 · 공개는 고침 배포 뒤 제보자와 시점 합의.
- **우선순위** — 키 노출 · SSRF · 개인정보 · 차단 우회가 가장 높다.
- **범위 밖** — 기록 검색 결과가 틀리거나 비어 있는 일반 결함은 보안 문제가 아니라 일반 이슈다. 기관 사이트 자체의 결함은 해당 기관에 알린다. 자세한 범위표는 루트 [`SECURITY.md`](../SECURITY.md).
