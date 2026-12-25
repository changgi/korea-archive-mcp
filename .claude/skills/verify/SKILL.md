---
name: verify
description: "korea-archive-mcp 변경이 실제로 동작하는지 E2E로 확인한다 — 정적 게이트 → 개발 서버 실행 → /llms.txt 실제 요청 → 단위·게이트·원장·문서 무결성 시험을 실제로 실행해 확인한다. 단위 테스트만으로 통과라고 말하지 않는다."
---

# verify — 실제로 돌려서 확인한다

변경을 끝냈다고 말하기 전에 이 스킬을 쓴다. 절차와 수치는 같은 폴더의 `verify.recipe.json` 에 있다.

## 규칙

1. 레시피의 `build` → `launch` → `checks` 순서대로 **실제로 실행**한다. 코드를 읽거나 단위 테스트만 돌리고 "됐다"고 하지 않는다.
2. 한 번에 돌리려면: `python3 <툴킷>/skills/agentic-repo-standard/scripts/repo_standard.py run --project . --out .verify`
   (툴킷 예: `work/ai-dev-toolkit/skills/agentic-repo-standard/scripts/repo_standard.py`)
3. **건너뜀(skip)은 통과가 아니다.** 서버가 안 떴거나 확인을 못 했으면 FAIL 로 보고한다. 못 잰 목표는 `unmeasured_budgets` 에 남고 통과로 세지 않는다.
4. `budgets` 의 숫자 목표를 넘으면 FAIL 이다 — `ready_ms` 는 실행 → `/llms.txt` 준비까지 잰 ms. `ci_p90_minutes` 처럼 직접 재지 못하는 목표는 «못 쟀다(N/A)» 고 적는다.
5. 실패하면 고치고 `checks` 를 다시 돌린다. 결과는 `verify-report.json` · `verify-report.md` 에 남는다.

## 이 저장소의 레시피가 하는 일

| 단계 | 명령 | 무엇을 확인하나 |
|---|---|---|
| build | `node scripts/ci-verify.mjs` | 도구 20종 · 설명 1024자 · TOPICS 컴파일 · 24KB 가드 · 인용/연표/내보내기 단위 시험 |
| build | `python3 scripts/verify_doc_sync.py --gate` | README · 랜딩 숫자가 코드 실물과 맞나 (옛 채널 수 · 옛 골든 수가 남으면 FAIL) |
| launch | `npx next dev --port 3000` → `http://127.0.0.1:3000/llms.txt` | 서버가 실제로 떠서 응답하나 (`ready_ms` 측정) |
| checks | HTTP `/llms.txt` · `npm test` · `gate_selftest` · `ledger-unit` · `ledger-offline` · `check-docs` · `iiif_check` · 골든 형식 | 실제 응답 · 게이트 자기시험 4/4 · 원장 읽기/쓰기 왕복 · docs 무결성 · IIIF 구조 · 골든 182케이스 정규식 |

## 이 환경에서 못 재는 것 (정직 표기)

- **프로덕션 빌드(`npm run build`)** — `next build` 는 `verify.yml` 의 `build` 잡이 `npm ci` → `next build` 로 확인한다. 2GB 메모리 상한(RLIMIT_DATA)인 샌드박스에서는 V8 OOM 으로 돌 수 없으니, 로컬에서는 통과라고 적지 말고 «CI `build` 잡 확인» 으로 적는다.
- **무거운 라우트 HTTP 확인** — `/` · `/api/mcp` 를 개발 서버에서 컴파일하면 같은 메모리 상한에 걸린다. 배포 주소 왕복은 `python3 scripts/e2e_gate.py`(네트워크 필요 · 건너뜀은 통과로 세지 않음)와 `deploy-prebuilt.yml` 의 배포 후 `initialize` 확인이 맡는다.
- **`ci_p90_minutes`** — CI 실행 시간은 워크플로가 잰다(`gh run list`). 레시피는 이 값을 못 잰 목표로 남긴다.

## 수치 목표

`budgets` 는 레시피를 고칠 때만 바꾼다. 바꾸면 이유를 한 줄 적는다.
- `ready_ms`: 15000 — 개발 서버 기동(약 1.6초) + `/llms.txt` 첫 컴파일(약 1.1초)을 포함한 실측 4.6~5.1초에 여유를 둔 값.
- `ci_p90_minutes`: 6 — `verify.yml` 두 잡(verify · build)의 통상 소요. 직접 재지 못하는 목표(unmeasured)로 남는다.
