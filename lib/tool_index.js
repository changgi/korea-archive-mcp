// tool_index.js — Tool Search 지연 스키마 로딩용 경량 도구 인덱스 (korea-archive-mcp)
//   PlayMCP 20도구 상한을 지키기 위해 21번째 search_tools 도구를 새로 만들지 않고,
//   source_profile(institution="tools", query=…) 와 MCP 리소스 ka://tools/index 로 같은 패턴을 제공한다.
//   전체 inputSchema 를 처음부터 올리지 않고, 질문에 맞는 도구 몇 개의 이름·분류·한 줄 요약·인자만 돌려준다.
//   ci-verify 가 route.js 의 server.tool 이름 집합(20종) == TOOL_INDEX 이름 집합을 검사한다.
//   외부 의존 0 · 결정론(같은 질의 → 같은 순위) · 순수 JS.

export const CATEGORIES = ['search', 'discovery', 'rights', 'report'];

export const TOOL_INDEX = [
  {
    name: 'tna_search', category: 'search',
    summary: '영국 국립기록관(The National Archives, Discovery)에서 한국 관련 기록을 찾는다. 한국어 질의는 영문 표기로 자동 변환.',
    keywords: ['tna', '영국', '국립기록관', 'discovery', '임진강', '거문도', '참조코드', 'fo 371', '영문', '자동 번역', '연대'],
    args: ['query', 'max_results', 'year_from', 'year_to', 'page'],
  },
  {
    name: 'tna_adjacent_mine', category: 'search',
    summary: 'TNA 참조코드(예: FO 371/84053) 주변의 피스 번호를 넓혀 미발굴 한국 관련 파일을 캐낸다(인접 확장 채굴).',
    keywords: ['tna', '인접', '채굴', '참조코드', '피스', '주변', 'radius', 'mine'],
    args: ['reference', 'radius'],
  },
  {
    name: 'nara_search', category: 'search',
    summary: '미국 국립문서기록관리청(NARA) 검색 — NAID 상세·같은 파일철 반경(radius) 확장과 디지털 복제본 확인.',
    keywords: ['nara', '미국', 'naid', '국립문서', '반경', 'rad', '파일철'],
    args: ['query', 'naid', 'radius', 'max_results'],
  },
  {
    name: 'ia_search', category: 'search',
    summary: 'archive.org(인터넷 아카이브) 검색과 항목 메타데이터 — 한국전쟁 관련 소장 자료.',
    keywords: ['archive.org', 'ia', '인터넷 아카이브', 'metadata', 'identifier', '미군', '전쟁'],
    args: ['query', 'identifier', 'radius', 'max_results'],
  },
  {
    name: 'gallica_search', category: 'search',
    summary: '프랑스 국립도서관 Gallica 검색 — 19세기 조선 관련 서양 간행물·지도·사진.',
    keywords: ['gallica', '프랑스', 'bnf', '국립도서관', '서양', '지도', '간행물'],
    args: ['query', 'max_results'],
  },
  {
    name: 'europeana_search', category: 'search',
    summary: 'Europeana 유럽 통합 문화유산 검색 — 유럽 각국 기관의 한국 관련 기록.',
    keywords: ['europeana', '유럽', '통합', '문화유산', '컬렉션'],
    args: ['query', 'max_results'],
  },
  {
    name: 'nedb_search', category: 'search',
    summary: '국사편찬위원회 한국사DB 검색 — 조선~대한제국 기록(mode=law·sibling·matrix·origin·record·sjw·kyujanggak·gonghun·i815·ktv·earchive·jacar·nrich 등).',
    keywords: ['한국사db', '국사편찬위원회', 'nedb', '조선', '대한제국', '공훈', '고문서', 'mode', '법전', '시가'],
    args: ['query', 'mode', 'max_results'],
  },
  {
    name: 'archives_search', category: 'search',
    summary: '국가기록원 나라기록물정보 검색 — 소장 기록물 제목·연대·식별자·링크.',
    keywords: ['국가기록원', '나라기록물', 'archives', 'korea', '국내', '기록물', '키 필요'],
    args: ['query', 'max_results'],
  },
  {
    name: 'nlk_search', category: 'search',
    summary: '국립중앙도서관 검색 — 고문헌·단행본·간행물.',
    keywords: ['국립중앙도서관', 'nlk', '도서관', '고문헌', '단행본'],
    args: ['query', 'max_results'],
  },
  {
    name: 'seoul_archives_search', category: 'search',
    summary: '서울기록원 검색 — 서울 관련 기록·상세URL.',
    keywords: ['서울기록원', '서울', 'seoul', '기록원'],
    args: ['query', 'max_results'],
  },
  {
    name: 'warmemo_search', category: 'search',
    summary: '전쟁기념관 아카이브 검색 — 6·25 관련 사진·자료.',
    keywords: ['전쟁기념관', 'warmemo', '전쟁', '사진', '군사'],
    args: ['query', 'max_results'],
  },
  {
    name: 'koreanwar_search', category: 'search',
    summary: 'KOREAN WAR ARCHIVES(6·25전쟁 아카이브센터) 검색 — 참조코드·사진·문서.',
    keywords: ['koreanwar', '6·25', '한국전쟁', '전쟁기념', '아카이브센터', '사진'],
    args: ['query', 'max_results'],
  },
  {
    name: 'koreanwar_item', category: 'search',
    summary: 'KOREAN WAR ARCHIVES 상세·인접 채굴 — 참조코드로 항목 전문과 주변 기록을 넓힌다.',
    keywords: ['koreanwar', '상세', '인접', '참조코드', 'item', 'ref_code'],
    args: ['ref_code', 'radius'],
  },
  {
    name: 'foia_search', category: 'search',
    summary: '정보공개포털·지방 정보공개 검색(open.go.kr) — 공개 문서 청구·공개 목록.',
    keywords: ['정보공개', 'foia', 'open.go.kr', '공개청구', '포털', '지방'],
    args: ['query', 'max_results'],
  },
  {
    name: 'cross_search', category: 'search',
    summary: '43채널 동시 교차수집 — 한 질의로 병합·중복제거, 표기 변형 자동 팬아웃, text·json·csv·karda·manifest·iiif 출력. summary_only=true면 집계 요약만.',
    keywords: ['연합', '교차', '교차수집', 'cross', '통합검색', 'all', '병합', '변형', 'variants', 'karda', 'json', 'csv', '요약', 'summary_only', '장진호', '흥남철수', '병인양요', '임진왜란', '독도', '안중근'],
    args: ['query', 'sources', 'max_per_source', 'variants', 'format', 'summary_only'],
  },
  {
    name: 'query_bank', category: 'discovery',
    summary: '검증 키워드 뱅크 — 주제별 표기 변형(열한 겹의 벽)·지식·기록 맥락(topic).',
    keywords: ['키워드', '뱅크', '표기', '변형', '지식', '주제', 'topic', 'query_bank'],
    args: ['topic', 'query'],
  },
  {
    name: 'source_profile', category: 'discovery',
    summary: '기관 구조 프로파일(자료·이용·활용구조) · health(43채널 헬스체크) · ★institution="tools" 로 도구 인덱스 검색(query=…).',
    keywords: ['프로파일', '기관', '구조', 'health', '헬스체크', '상태', '도구', '검색', 'tool search', '인덱스', 'tools', 'source_profile'],
    args: ['institution', 'query', 'category', 'limit'],
  },
  {
    name: 'scrape_plan', category: 'discovery',
    summary: 'robots 판정과 수집 계획 — 대상 URL을 어떻게 모을지(과도한 요청 금지).',
    keywords: ['robots', '수집', '계획', 'scrape', '크롤링', '판정', 'url'],
    args: ['url', 'resolver'],
  },
  {
    name: 'judge_rights', category: 'rights',
    summary: '권리 등급 초판 판정(A~D) — 참조코드·KOGL 등급·NAID로 게재·인용 가능성과 근거를 매긴다.',
    keywords: ['권리', '저작권', 'kogl', '등급', '초판', 'rights', '게재', '인용', '판정'],
    args: ['ref', 'naid', 'kogl'],
  },
  {
    name: 'report_template', category: 'report',
    summary: 'HTML 발굴 보고서 템플릿(19규칙) · 풀패키지 제작 순서 · 처음 사용자 도움말.',
    keywords: ['보고서', '템플릿', 'html', '풀패키지', 'full_package', '도움말', 'help', 'report'],
    args: ['kind', 'topic'],
  },
];

const WORD_RE = /[0-9A-Za-z가-힣]+/g;
const tokensOf = (s) => (String(s || '').toLowerCase().match(WORD_RE) || []).filter(Boolean);

function scoreEntry(entry, qs) {
  let score = 0; const hits = [];
  const name = entry.name.toLowerCase();
  const parts = name.split('_').filter(Boolean);
  const kws = (entry.keywords || []).map((k) => String(k).toLowerCase());
  const summary = String(entry.summary || '').toLowerCase();
  const cat = String(entry.category || '').toLowerCase();
  for (const q of qs) {
    let hit = false;
    if (q === name || parts.includes(q)) { score += 5; hit = true; }
    else if (name.includes(q)) { score += 3; hit = true; }
    if (kws.includes(q)) { score += 4; hit = true; }
    else if (kws.some((k) => k.length >= 2 && (k.includes(q) || q.includes(k)))) { score += 2; hit = true; }
    if (summary.includes(q)) { score += 1; hit = true; }
    if (q === cat || (q.length >= 2 && cat.includes(q))) { score += 2; hit = true; }
    if (hit) hits.push(q);
  }
  return { score, hits };
}

/** searchTools(query, { category, limit }) → { query, category, limit, total, matched, hits, schema_loaded:false } */
export function searchTools(query, { category = 'all', limit = 5 } = {}) {
  const lim = Number.isInteger(limit) ? Math.min(20, Math.max(1, limit)) : 5;
  const cat = String(category || 'all').trim().toLowerCase();
  if (cat !== 'all' && !CATEGORIES.includes(cat)) {
    return { error: `category '${category}' 가 인덱스에 없습니다 — 있는 분류: ${CATEGORIES.join(', ')} · all` };
  }
  const pool = TOOL_INDEX.filter((e) => cat === 'all' || e.category === cat);
  const qs = tokensOf(query);
  const scored = [];
  for (const e of pool) {
    if (!qs.length) { scored.push({ e, score: 0, hits: [] }); continue; }
    const { score, hits } = scoreEntry(e, qs);
    if (score > 0) scored.push({ e, score, hits });
  }
  scored.sort((a, b) => b.score - a.score || (a.e.name < b.e.name ? -1 : a.e.name > b.e.name ? 1 : 0));
  const picked = scored.slice(0, lim);
  return {
    query: String(query || ''), category: cat, limit: lim,
    total: TOOL_INDEX.length, matched: scored.length,
    hits: picked.map(({ e, score, hits }) => ({
      name: e.name, category: e.category, summary: e.summary,
      required_args: e.args || [], score: Math.round(score * 100) / 100, matched: hits,
    })),
    schema_loaded: false,
  };
}

/** source_profile(institution="tools") 응답 — 도구 카드 목록 + 활성화 안내 (PlayMCP 20도구 상한 때문에 별도 도구 대신 이 경로) */
export function formatToolSearch(query, category = 'all', limit = 5) {
  const r = searchTools(query, { category, limit });
  if (r.error) return `source_profile(tools) — ${r.error}`;
  const head = `source_profile(institution="tools"${r.query ? `, query="${r.query}"` : ''}${r.category !== 'all' ? `, category="${r.category}"` : ''}, limit=${r.limit})`;
  if (!r.hits.length) {
    return `${head} — 일치하는 도구가 없습니다(전체 ${r.total}종).\n`
      + '· 낱말을 줄이거나 다른 표현으로 다시 검색하세요(예: 국립기록관 · 국사편찬 · 권리 · 보고서 · 교차).\n'
      + `· 분류로 좁히기: ${CATEGORIES.join(' · ')} — query 없이 category 만 넣으면 그 분류 전체를 보여 줍니다.\n`
      + '· 전체 도구 이름·요약은 리소스 ka://tools/index 에 있습니다.';
  }
  const lines = [`${head} — ${r.matched}종 중 ${r.hits.length}종 표시(전체 ${r.total}종 · Tool Search 지연 로딩)`];
  r.hits.forEach((h, i) => {
    lines.push(`${i + 1}. ${h.name} [${h.category}] — ${h.summary}  (인자: ${(h.required_args || []).join(', ') || '없음'})`);
  });
  lines.push('→ 고른 도구만 활성화: 이 도구를 바로 호출하세요. 전체 스키마는 미리 올리지 않습니다(schema_loaded=false).');
  lines.push('※ 대용량 검색 결과는 summary_only=true 로 집계 요약만 받을 수 있습니다(원문 대신 분포·표본).');
  return lines.join('\n');
}

/** 리소스 ka://tools/index 본문 — 20종 전체의 한 줄 요약과 인자(스키마 아님) */
export function renderToolIndexDoc() {
  const lines = [
    '# korea-archive-mcp 도구 인덱스 (ka://tools/index)',
    '',
    `도구 ${TOOL_INDEX.length}종의 경량 인덱스 — 전체 inputSchema 대신 이름·분류·한 줄 요약·인자만. 질문에 맞는 도구만 활성화하세요.`,
    '검색: source_profile(institution="tools", query="…", category="…", limit=5)',
    `분류: ${CATEGORIES.join(' · ')}`,
    '',
    '| # | 도구 | 분류 | 하는 일 | 인자 |',
    '|---|---|---|---|---|',
  ];
  TOOL_INDEX.forEach((e, i) => {
    lines.push(`| ${i + 1} | \`${e.name}\` | ${e.category} | ${e.summary} | ${(e.args || []).join(', ') || '—'} |`);
  });
  lines.push('', '※ 대용량 결과는 도구 인자 summary_only=true 로 집계 요약(건수·분포·표본·절감률)만 받을 수 있습니다.');
  return lines.join('\n');
}

/** 대표 질의 — 테스트·실측용. 같은 질의 → 항상 같은 히트. */
export const SAMPLE_QUERIES = ['장진호', '국사편찬위', '권리 등급', '보고서 템플릿', '교차 검색 요약'];
