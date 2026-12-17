# korea-archive-mcp에 기여하기

이 저장소는 국내·국외 기록관 채널(8개국 40여 곳)을 **한 질의로 검색**하는 원격 MCP 서버입니다.
구조와 유지 절차는 [MAINTAINING.md](MAINTAINING.md), 개발 원칙은 [CLAUDE.md](CLAUDE.md)에 있고,
이 문서는 **처음 온 기여자**가 10분 안에 시험을 돌려 PR을 올릴 수 있게 하는 요약입니다.

> English summary at the bottom.

## 1. 무엇이 들어 있나

| 위치 | 무엇 |
|---|---|
| `app/api/[transport]/route.js` | **원본** MCP 서버 (Node · `mcp-handler`) — 도구 20종 · 프롬프트 · 리소스 |
| `lib/` | 권리 판정 · 채널 레지스트리(`channels.js`) · 배포 분포 · IIIF 브리지 |
| `lib/channels.js` | **채널 단일 원본** — 채널을 추가하면 여기와 `COLLECT`를 함께 고칩니다 |
| `docs/` | GitHub Pages (소개 · 탐방 · 100선 · IIIF 갤러리 · 발견 원장) |
| `public/` | Vercel 정적 파일 (도움말 · 채널 상태 스냅샷) |
| `scripts/` | 시험·검증 스크립트 (`ci-*.mjs`, `golden.py`, `health_watchdog.py`) |
| `tests/golden.json` | 골든 회귀 케이스 — 도구 출력의 **모양**(제목·해제·변형·IIIF·24KB 상한) |

## 2. 설치·실행

Node **24.x**, Python **3.10+**(검사 스크립트용).

```bash
git clone https://github.com/changgi/korea-archive-mcp.git
cd korea-archive-mcp
npm ci
npm run dev            # 로컬 Next 개발 서버
```

기관 API 키(`NARA_API_KEY` 등)는 **환경 변수로만** 넣습니다(`.env.local`, 커밋 금지).
키가 없어도 대부분의 채널은 동작하고, 키가 필요한 채널은 상태판에 `키 필요`로 표시됩니다.

## 3. 시험

```bash
npm test                             # 채널 프리셋 단위 시험
node scripts/ci-verify.mjs           # 정적 검증(도구 20종·설명 길이·24KB 가드)
node scripts/ci-parity.mjs           # Node ↔ Python 패리티(양쪽이 같은 동작인가)
node scripts/ci-web-exports-unit.mjs # 내보내기(CSV·manifest·IIIF) 단위 시험
python3 scripts/golden.py            # 골든 회귀 — 실제 프로덕션에 질의합니다
```

`golden.py`는 **실제 기관에 질의**합니다. 자동 호출에는 반드시 `X-KA-Probe` 헤더를 붙입니다
(발견 원장에 적재되지 않게 — MAINTAINING.md 참조).

### 초록불이 무엇을 뜻하나 (2026-12-08 정리)

기관이 응답하지 않는 것과 우리 코드가 깨진 것은 **다른 사건**입니다. 그래서 시험은 문구로 가릅니다.

| 표지 | 뜻 | 시험의 판정 |
|---|---|---|
| `⛔ 기관 WAF 차단` · `접근 거부(HTTP 403)` | 기관이 이 서버 망의 요청을 거부 | 차단 — 코드 회귀 아님(경고만) |
| `⛔ … 접속 불가` | 기관 호스트에 연결 자체가 안 됨(데이터센터·해외 망 차단, 연결 시간 초과) | 차단 — 브라우저 확인 주소를 함께 안내 |
| `일시 조회 불가 … · 0건 아님` · `HTTP 429` | 기관 점검·회선·연결 시간 초과 · 기관 호출 한도(429) | 차단 — 구조 검증을 건너뜀 |
| `결과 판독 불가` · `응답 구조 …` | 응답은 왔는데 파서가 못 읽음 | **실패** — 우리가 고칠 몫 |

차단 중에도 **금지 패턴(거짓 0·거짓 결과 링크·24KB 초과)** 은 그대로 실패입니다. 다만 실패한
채널을 사실대로 알리는 줄(`조회 실패 채널 N곳`)은 차단 중에는 반드시 나오므로, 해당 케이스는
`block_exempt_not`으로 그 한 줄만 면제하고 **면제했다는 사실을 표에 적습니다**(숨기지 않음).

## 4. 고칠 때 지킬 것

- **Node와 Python 두 곳을 함께.** `route.js`를 고치면 Python 플러그인 서버
  (`korea-archive-marketplace/.../server.py`)도 같은 동작이어야 합니다(`ci-parity.mjs`가 잡습니다).
  사본은 스크립트로만 갱신하고 손으로 양쪽을 고치지 않습니다.
- **채널을 추가하면** `lib/channels.js` + `COLLECT` + (필요하면) `CH_MEDIA`·`OV_ALIAS` +
  대표 질의를 함께 넣고, 골든 케이스도 한 건 붙입니다.
- **정직한 실패를 지킵니다.** 기관이 막히면 "조회 실패 채널"로 사실대로 표시하고 대체 경로를
  안내합니다 — 빈 결과를 결과처럼 보이게 만들지 않습니다. 차단을 우회하지 않습니다(프록시·위장 UA 금지).
- **원장에 적재하지 않아야 하는 호출**에는 `X-KA-Probe` 헤더를 붙입니다.
- **개인정보·민감 기록**은 링크만 싣습니다(포로·사망자·묘지·수형자 관련은 `SENSITIVE` 규칙).
- **`.github/workflows/`·`vercel.json`**은 원칙적으로 기능 PR에서 고치지 않습니다(따로 알려 주세요).
- 파일은 UTF-8, 한국어 문구는 기존 표기(존댓말·띄어쓰기)를 따릅니다.

## 5. PR · 이슈

| 무엇 | 어떻게 |
|---|---|
| **기관 사이트가 바뀌었습니다** (HTML 구조·WAF·API 변경) | 이슈 — 채널 이름 · 실패한 도구 · 응답(앞 300자) · 시각 |
| **검색 결과가 틀렸습니다** | 이슈 — 질의 · 기대 결과 · 실제 결과(가능하면 골든 케이스 형태로) |
| **코드·문서 고침** | `main`에서 브랜치를 따서 PR. 본문에 ① 무엇을 ② 왜 ③ 어떻게 확인했는지(시험 결과) |
| **보안 문제** | 공개 이슈 대신 [SECURITY.md](SECURITY.md) |

커밋 메시지는 `fix(channel): …`, `feat(iiif): …`, `docs(readme): …`처럼 **종류(범위): 무엇을**.
PR은 작게 하나씩 주세요. PR 본문 체크리스트는 템플릿이 자동으로 붙습니다.

## 6. 라이선스

기여하신 코드는 **MIT**로, 문서는 **CC BY 4.0**으로 배포되는 것에 동의하는 것으로 봅니다
(자세한 구분과 기관 기록의 권리는 [NOTICE.md](NOTICE.md)).

## 7. 연락

- 메일: **chgsong@naver.com**
- 저장소: https://github.com/changgi/korea-archive-mcp
- 서비스: https://korea.archives.ai.kr · https://korea-archive-mcp.vercel.app

---

### English summary

`korea-archive-mcp` is the remote MCP server behind `https://korea.archives.ai.kr/api/mcp`:
20 tools, archival channels across 8 countries, one Korean sentence per query. Node 24 —
`npm ci`, then `npm test`, `node scripts/ci-verify.mjs`, `node scripts/ci-parity.mjs` (the Node
server and the Python plugin server must behave identically) and `python3 scripts/golden.py`
(live golden cases; an upstream channel blocked by a WAF is reported, never hidden). Adding a
channel means `lib/channels.js` + `COLLECT` (+ `CH_MEDIA`, `OV_ALIAS`, a golden case). Keep
failures honest — never turn an empty upstream reply into a result, and never bypass an
institution's block. Tag automated calls with `X-KA-Probe` so they are not written to the
discovery ledger. Security reports: see [SECURITY.md](SECURITY.md). Contributions are accepted
under MIT (docs under CC BY 4.0) — see [NOTICE.md](NOTICE.md). Contact: **chgsong@naver.com**.
