#!/usr/bin/env node
// ci-tool-index-unit.mjs — Tool Search(경량 도구 인덱스) + Code Execution 요약 헬퍼 단위 시험 (오프라인)
//   node scripts/ci-tool-index-unit.mjs
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TOOL_INDEX, CATEGORIES, searchTools, formatToolSearch, renderToolIndexDoc, SAMPLE_QUERIES } from '../lib/tool_index.js';
import { countBy, estTokens, savingsLine, summarizeSearchText, summarizeTextBlock, oneLine } from '../lib/exec_summary.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const route = readFileSync(join(ROOT, 'app/api/[transport]/route.js'), 'utf8');

let fail = 0; let pass = 0;
const ok = (label, cond, detail = '') => { if (cond) pass++; else { fail++; console.log(`  ✗ ${label}${detail ? ` — ${detail}` : ''}`); } };

// ── 인덱스 계약 ──
ok('TOOL_INDEX 20종', TOOL_INDEX.length === 20, String(TOOL_INDEX.length));
const idxNames = TOOL_INDEX.map((e) => e.name);
const routeNames = [...route.matchAll(/server\.tool\('([a-z_]+)'/g)].map((m) => m[1]);
ok('TOOL_INDEX 이름 == route server.tool 이름(20종)', JSON.stringify([...idxNames].sort()) === JSON.stringify([...routeNames].sort()),
  `index만: ${idxNames.filter((n) => !routeNames.includes(n))} · route만: ${routeNames.filter((n) => !idxNames.includes(n))}`);
ok('이름 고유', new Set(idxNames).size === idxNames.length);
ok('분류가 CATEGORIES 안', TOOL_INDEX.every((e) => CATEGORIES.includes(e.category)));
ok('엔트리마다 summary(10~160자)·keywords(3~32)·args 배열',
  TOOL_INDEX.every((e) => typeof e.summary === 'string' && e.summary.length >= 10 && e.summary.length <= 160
    && Array.isArray(e.keywords) && e.keywords.length >= 3 && e.keywords.length <= 32
    && new Set(e.keywords.map((k) => String(k).toLowerCase())).size === e.keywords.length && Array.isArray(e.args)));

// ── 검색 계약 ──
const exact = searchTools('tna_search', { limit: 3 });
ok('이름 정확 일치 1순위', exact.hits[0] && exact.hits[0].name === 'tna_search' && exact.hits[0].score >= 5);
ok('히트에 inputSchema 없음·schema_loaded=false', exact.schema_loaded === false
  && exact.hits.every((h) => !('inputSchema' in h) && !('input_schema' in h) && !('parameters' in h)));
ok('한국어 키워드 검색(국사편찬위 → nedb_search)', searchTools('국사편찬위').hits.some((h) => h.name === 'nedb_search'));
ok('장진호 → cross_search', searchTools('장진호').hits.some((h) => h.name === 'cross_search'));
const cat = searchTools('', { category: 'rights', limit: 10 });
ok('분류 필터(rights 1종)', cat.hits.length === 1 && cat.hits[0].name === 'judge_rights', String(cat.hits.length));
ok('빈 질의는 이름순', JSON.stringify(cat.hits.map((h) => h.name)) === JSON.stringify([...cat.hits.map((h) => h.name)].sort()));
ok('limit 상한', searchTools('', { limit: 2 }).hits.length === 2);
const clamped = searchTools('', { limit: 999 });
ok('limit 999 → 20 로 자름', clamped.limit === 20 && clamped.hits.length === 20, String(clamped.limit));
ok('모르는 분류는 오류 안내', !!searchTools('', { category: 'nope' }).error);
ok('없는 낱말 → 0 히트', searchTools('존재하지않는낱말xyz').hits.length === 0);
const a = searchTools('교차 검색 요약', { limit: 5 });
ok('결정론 — 같은 질의 같은 순위', JSON.stringify(a.hits) === JSON.stringify(searchTools('교차 검색 요약', { limit: 5 }).hits));
ok('점수 비증가·동점 이름순', a.hits.every((h, i) => i === 0 || a.hits[i - 1].score > h.score || (a.hits[i - 1].score === h.score && a.hits[i - 1].name < h.name)));
ok('대표 질의가 모두 1건 이상 찾음', SAMPLE_QUERIES.every((q) => searchTools(q).hits.length > 0),
  SAMPLE_QUERIES.filter((q) => !searchTools(q).hits.length).join(','));
const ftxt = formatToolSearch('빈칸 추정');
ok('formatToolSearch 0히트 안내', ftxt.includes('일치하는 도구가 없습니다') && ftxt.includes('ka://tools/index'));
const ftxt2 = formatToolSearch('권리', 'rights');
ok('formatToolSearch 카드 + 활성화 안내', ftxt2.includes('judge_rights') && ftxt2.includes('schema_loaded=false') && ftxt2.includes('summary_only=true'));
const doc = renderToolIndexDoc();
ok('renderToolIndexDoc — 20종 전부·표 형식', TOOL_INDEX.every((e) => doc.includes(`\`${e.name}\``)) && doc.includes('| # | 도구 | 분류 | 하는 일 | 인자 |'), String(doc.length));

// ── exec_summary ──
const g = countBy(['b', 'a', 'b', 'c', 'b', 'a', 'd', 'e', 'f', 'g'], 4);
ok('countBy — 건수 내림차순·(기타)', g.some((x) => x.value === 'b' && x.count === 3) && g.some((x) => x.value === '(기타)' && x.count === 4)
  && g.every((x, i) => i === 0 || g[i - 1].count >= x.count));
ok('countBy 합 == 입력 수', g.reduce((s, x) => s + x.count, 0) === 10);
ok('estTokens = ceil(byte/4)', estTokens('가나다') === Math.ceil(Buffer.byteLength('가나다', 'utf8') / 4));
ok('savingsLine 절감률 표기', /원문 약 [\d,]+토큰 → 요약 약 \d+토큰 \(\d+(\.\d+)?% 절감/.test(savingsLine('x'.repeat(4000), 'short')));
const st = summarizeSearchText('TNA x — total 2:\n- [A-1] 하나 (1950-01-01) https://x/1\n- [B-2] 둘 (Date unknown) https://x/2\n※ 안내', { title: '시험' });
ok('summarizeSearchText — 레코드·연대·URL', st.includes('레코드 2줄') && st.includes('URL 포함 2건') && st.includes('1950s 1') && st.includes('표본'), st);
ok('summarizeTextBlock 폴백', summarizeTextBlock('- [tna] 하나\n- [nara] 둘', { title: '시험' }).includes('레코드 줄 2건'));
ok('oneLine 길이 제한', oneLine('가'.repeat(300), 50).length === 50);

// ── route.js 배선 ──
ok('source_profile(tools) 분기', route.includes("if (t === 'tools') return text(formatToolSearch(query, category, limit));"));
ok('source_profile 스키마에 query·category·limit', route.includes("{ institution: z.string().default('list'), query: z.string().default(''), category: z.string().default('all'), limit: z.number().int().min(1).max(20).default(5) }"));
ok('리소스 ka://tools/index 등록', route.includes("'ka://tools/index'") && route.includes('renderToolIndexDoc()'));
ok('SUMMARY_CAPABLE 14종 — route 도구에 있고 summary_only 자동 주입', (() => {
  const m = route.match(/const SUMMARY_CAPABLE = new Set\(\[([^\]]+)\]\)/);
  if (!m) return false;
  const names = [...m[1].matchAll(/'([a-z_]+)'/g)].map((x) => x[1]);
  return names.length === 14 && names.every((n) => routeNames.includes(n));
})());
ok('wrapper 가 summary_only=true 일 때 summarizeToolResult 호출', route.includes('if (summable && args && args.summary_only === true) summarizeToolResult(name, args, res);'));
ok('cross_search 에 summary_only 파라미터·요약 분기', /async \(\{ query, sources, max_per_source, variants, format, summary_only \}\) => \{/.test(route) && route.includes('if (!summary_only) return text(rawText);'));
ok('cross_search 요약 분기 — 출처·교차확인·연대·표본', route.includes('교차확인: 복수 출처 ${multi}건 · 단일 출처 ${items.length - multi}건 · 연대 상위:'));

console.log(`tool-index unit — ${fail ? 'FAIL' : 'PASS'} (${pass}/${pass + fail})`);
process.exit(fail ? 1 : 0);
