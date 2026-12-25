# 주간 유지보수 (WEEKLY_MAINTENANCE.md) — korea-archive-mcp

> 매주 한 번, 사람이 아니라 **에이전트가 돌려도 되는** 점검 목록. 결과는 숫자로 적는다(예: "골든 182 → 182").
> 규칙: 읽고 재는 것만 자동으로 한다. **커밋 · 푸시 · 배포 · 삭제는 사람의 승인 뒤에** 한다.
> 최종 갱신: 2026-12-25

## 체크리스트

- [ ] **죽은 코드(dead code)** — `lib/*.js` 가운데 `app/` · `lib/` · `scripts/` 어디서도 import 되지 않는 모듈과 내보내기 수·줄 수 (`grep -L "lib/<name>.js" app lib scripts`로 확인)
- [ ] **안 쓰는 의존성** — `package.json` dependencies(`mcp-handler` · `zod` · `next` · `react` · `react-dom`) 중 import 0인 패키지와 `node_modules` 밖에서 참조 없는 항목
- [ ] **불안정 테스트(flaky)** — 같은 시험을 3번 돌려 결과가 바뀌는 것을 표시하고 원인 한 줄: `npm test` · `node scripts/ci-verify.mjs` · `python3 scripts/gate_selftest.py` · `node scripts/ci-ledger-unit.mjs`
- [ ] **CI 시간** — 가장 느린 단계 3개의 소요 시간과 지난주 대비 증감: `gh run list -R changgi/korea-archive-mcp --workflow=verify.yml --limit 10` · `deploy-prebuilt.yml` · `golden.yml`
- [ ] **번들 · 용량** — `.next` 빌드 산출물 합계와 `docs/` 큰 파일 TOP 5 (`du -sh .next docs; find docs -type f -size +5M | head`). `docs/` 는 GitHub Pages 공개 배포라 용량이 곧 방문자 비용이다
- [ ] **문서 최신화** — `node scripts/measure-facts.mjs` 의 채널 43 · 도구 20 · 프롬프트 6 · 골든 182 가 README · `docs/PRODUCT.md` · 랜딩 숫자와 맞나. `python3 scripts/verify_doc_sync.py --gate` 어긋남 0 · `node scripts/ci-counts.mjs` 통과
- [ ] **의존성 · 보안** — 열린 Dependabot 경고 수(`gh api repos/changgi/korea-archive-mcp/dependabot/alerts?state=open --jq length`), 메이저 1개 이상 뒤진 패키지, 새 커밋에 비밀 키 · 환경변수 값이 섞이지 않았나(`git log -p -1 | grep -nE 'API_KEY=|TOKEN=|PASSWORD='`)
- [ ] **남겨 둔 표시** — 코드 · 스크립트의 TODO · FIXME 개수와 지난주보다 늘어난 것 (`grep -rnE "TODO|FIXME" app lib scripts | wc -l`)
- [ ] **크래시 · 오류 로그** — `python3 scripts/pages_health.py` · `health.yml` 이 연 `auto-health` 이슈 수와 지난주 반복 오류 상위 3개
- [ ] **자동 수집 · 감시 워크플로** — `health.yml`(매일 06:23 KST) · `golden.yml`(배포 직후 · 매주) · `ledger.yml` · `fixity-watch.yml` · `nrich-harvest.yml` · `nz-harvest.yml` 이 지난주 모두 성공했나, 열린 이슈(`#552` · `#555` 등)의 상태가 바뀌었나

## 보고 형식

| 항목 | 지난주 | 이번 주 | 조치(했나 / 사람이 정할 것) |
|---|---|---|---|
| 예: 골든 오류 | 0 | 0 | 없음 |
| 예: `.next` 용량 | — | 186 MB | 측정만 |

- 측정 명령과 출력은 `verify-report.json` 이나 작업 로그에 남긴다.
- 자동으로 고쳐도 되는 것은 아무것도 없다 — 발견은 적고, 바꾸는 일은 사람이 정한다.
