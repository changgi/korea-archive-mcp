## 무엇을 바꿨나요

<!-- 한두 줄로. 관련 이슈가 있으면 #번호 -->

## 왜

<!-- 기관 사이트·API가 바뀌었거나, 결과가 틀렸거나, 기능을 더하는 이유. 채널이면 채널 이름. 또는 링크 -->

## 어떻게 확인했나요

- [ ] `npm test`
- [ ] `node scripts/ci-verify.mjs`
- [ ] `node scripts/ci-parity.mjs` (Node ↔ Python 양쪽을 고쳤다면)
- [ ] `node scripts/ci-web-exports-unit.mjs` (내보내기를 건드렸다면)
- [ ] `python3 scripts/golden.py` (기관이 막은 케이스는 `⛔ 차단`으로 표시되고 코드 회귀 아님)
- [ ] 채널을 추가했다면 `lib/channels.js` + `COLLECT`(+ `CH_MEDIA`·`OV_ALIAS`) + 골든 케이스 한 건
- [ ] 자동 호출에 `X-KA-Probe` 헤더를 붙였다(원장 미적재)

## 기억해 주세요

- 기관이 막히면 **사실대로** “조회 실패 채널”로 표시하고 대체 경로를 안내합니다 — 빈 결과를 결과처럼
  보이게 하지 않고, **차단을 우회하지 않습니다**(프록시·위장 UA 금지).
- 개인정보·민감 기록(포로·사망자·묘지·수형자)은 **링크만** 싣습니다.
- `.github/workflows/`·`vercel.json`은 원칙적으로 기능 PR에서 고치지 않습니다.
- 보안 문제는 이 PR이 아니라 [SECURITY.md](../SECURITY.md)로 알려 주세요.
