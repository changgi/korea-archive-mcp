// llms.txt — AI가 클릭 없이 먼저 읽는 안내 (2026-12-15)
//   next.config.mjs 의 rewrites 로 /llms.txt → 이 라우트가 응답한다.
const BODY = `# korea-archive-mcp — KOREA ARCHIVE 통합검색

> 8개국 43개 기록 채널을 한국어 한 문장으로 동시 검색하고, 기록마다 출처·이용 권리·인용 형식을 붙여 주는 원격 MCP 서버. 부재(없음)는 기관이 0건을 명시할 때만 말한다.

- 사이트: https://korea.archives.ai.kr/
- MCP 엔드포인트(Streamable HTTP, 공개·무인증·읽기): https://korea.archives.ai.kr/api/mcp
- 저장소: https://github.com/changgi/korea-archive-mcp
- 사람이 읽는 안내: https://korea.archives.ai.kr/help.html · https://github.com/changgi/korea-archive-mcp/blob/main/README.md
- 신뢰 표기: https://github.com/changgi/korea-archive-mcp/blob/main/docs/fact-label/fact-label.md · https://github.com/changgi/korea-archive-mcp/blob/main/docs/retracted/retracted.md · https://github.com/changgi/korea-archive-mcp/blob/main/docs/readiness/readiness.md

## 무엇을 하는가

- 43개 채널(미국·영국·프랑스·일본·호주·뉴질랜드·네덜란드·한국 + EU·국제기구)을 한 번에 조회
- 기록마다 소장처·식별자·날짜·원문 링크·이용 권리·KCI 각주·BibTeX
- 같은 기록의 다른 소장처(sameAs)와 날짜 교차 확인
- 발견 누적 원장 1,434건(지우지 않음) — 재확인·신규를 구분해 보여 줌
- 브라우저에서 비교표 CSV·연구 요약서(.doc)·통합 패키지(.zip) — 외부 전송 0바이트

## 도구 20종

| 도구 | 한 줄 설명 |
|---|---|
| \`cross_search\` | 여러 채널 교차 검색(핵심 도구) |
| \`tna_search\` · \`nara_search\` · \`ia_search\` | 영국·미국·Internet Archive 단독 검색 |
| \`gallica_search\` · \`europeana_search\` | 프랑스·유럽 단독 검색 |
| \`archives_search\` · \`nlk_search\` · \`seoul_archives_search\` | 국가기록원·국립중앙도서관·서울기록원 |
| \`nedb_search\` · \`warmemo_search\` · \`koreanwar_search\` · \`koreanwar_item\` | 한국사DB·전쟁기념관·6·25 아카이브센터 |
| \`foia_search\` | 서울정보소통광장 결재문서 |
| \`judge_rights\` | 이용 권리 판정(공공누리 유형 인식) |
| \`query_bank\` | 원장 현황·기록 맥락·검증 대기열 |
| \`report_template\` | 보고서·공문서 서식 |
| \`scrape_plan\` | 수집 계획 |
| \`tna_adjacent_mine\` | 인접 기록 발굴 |
| \`source_profile\` | 수집처 프로파일 |

## 한도와 규칙

- 부재는 «확정 0»일 때만: 기관 응답이 0건을 명시했을 때만 「없다」고 말한다. 조회 실패·응답 끊김은 확인 불가(-1)로 두고 부재로 단정하지 않는다.
- 조회 실패는 0건과 구분해 «0건 아님 · 잠시 후 재시도»로 표시하고, 과거 관측·원장 축적본은 «기관 원문 아님 · 인용 전 재확인»으로만 붙인다.
- 전송: 검색 조건·바구니·내보내기 문서는 브라우저 안에서 만든다 — 외부 전송 0바이트. 밖으로 나가는 것은 기관 공개 검색 질의뿐.
- 강등 경로: 모델 없음 → 규칙 기반 질의 확장·권리 등급 → 사람이 원 기관 확인(종료 상태).
- 인증: 공개·무인증(읽기).

## 복붙 예제

\`\`\`bash
curl -sS https://korea.archives.ai.kr/api/mcp \\
  -H 'Content-Type: application/json' \\
  -H 'Accept: application/json, text/event-stream' \\
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call",
       "params":{"name":"cross_search","arguments":{"query":"장진호","limit":5}}}'
\`\`\`

## 이 도구를 믿을 때 알아야 할 것

- 정밀도·재현율은 측정하지 않았다 — 사람이 만든 정답 기록 목록 표본이 없다.
- 채널 상태는 기관 서버·해외망에 따라 매일 달라진다(2026-12-14 실측 성공률 90.5%).
- 철회·수정 3건 공개: 부재 단정(2026-11-24) · foia 거짓 결과 단정(v3.60.1) · 날짜 거짓 불일치(v3.87.1).
`;

export const dynamic = 'force-static';

export function GET() {
  return new Response(BODY, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
  });
}
