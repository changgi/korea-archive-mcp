// 43개 채널 실시간 통합검색 — 사용자가 넣은 검색어 하나를 MCP cross_search(format='csv')로
// 전 채널(또는 국내·국외)에 실제로 보내고, 돌아온 CSV를 결과 카드 + 채널별 응답 상태로 돌려준다.
// 계산은 lib/cross_search_result.js 하나 — 에이전트용 /api/agentic/search도 같은 함수를 쓴다.
import { buildCrossSearch, sourcesFor } from '../../../../lib/cross_search_result.js';

export const maxDuration = 60;
export const dynamic = 'force-dynamic';

const TTL = 10 * 60e3; // 같은 질의·같은 범위는 10분 재사용(기관을 반복해서 두드리지 않는다)
const MAX_CACHE = 60;
const cache = new Map(); // key → { at, data }

export async function GET(req) {
  const p = new URL(req.url).searchParams;
  const query = String(p.get('q') || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  const scope = ['all', 'kr', 'intl', 'self'].includes(p.get('scope')) ? p.get('scope') : 'all';
  const max = Math.min(3, Math.max(1, Number(p.get('max')) || 2));
  // sources=채널,채널 — 화면의 연구 프리셋·채널 선택과 딥링크(?ch=…)가 같은 자리를 쓴다
  const override = (p.get('sources') || p.get('ch') || '').slice(0, 600);
  const headers = { 'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=1800', 'Access-Control-Allow-Origin': '*' }; // v3.102 공개 읽기 — 웹 콘솔(docs/console.html) 교차 출처 GET  // nextsast:ignore ULTRA-FW-002 — 공개 읽기 전용 API(자격 증명·쿠키 없음)의 CORS 허용

  if (query.length < 1) {
    return Response.json({ ok: false, error: '검색어를 입력해 주세요(1~80자).', query }, { headers: { 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' } });  // nextsast:ignore ULTRA-FW-002 — 로컬 관리자 대시보드·공개 읽기 API의 CORS 허용(자격 증명 없음) — 관리자 API는 ADMIN_API_TOKEN 게이트
  }
  const keys = sourcesFor(scope, override);
  const selectedOnly = Boolean(override.trim() && keys);
  if (!keys || !keys.length) {
    return Response.json({ ok: false, error: '검색 범위에 해당하는 채널이 없습니다.', query, scope }, { headers: { 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' } });  // nextsast:ignore ULTRA-FW-002 — 로컬 관리자 대시보드·공개 읽기 API의 CORS 허용(자격 증명 없음) — 관리자 API는 ADMIN_API_TOKEN 게이트
  }
  const cacheKey = `${scope}|${max}|${query.toLowerCase()}|${keys.join(',')}`;
  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.at < TTL) return Response.json({ ...hit.data, cached: true }, { headers });

  try {
    const data = await buildCrossSearch({ query, keys, max, selectedOnly });
    const scopeLabel = selectedOnly
      ? `선택 ${keys.length}채널`
      : scope === 'kr' ? '국내' : scope === 'intl' ? '국외·국제기구' : scope === 'self' ? '자체' : '전체';
    const body = { ...data, scope, scopeLabel };
    cache.set(cacheKey, { at: Date.now(), data: body });
    if (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value);
    return Response.json({ ...body, cached: false }, { headers });
  } catch (e) {
    const msg = String(e.message || e).slice(0, 200);
    // 실패는 '0건'이 아니다 — 직전 응답이 있으면 stale로 표시해 그대로 보여준다.
    if (hit) return Response.json({ ...hit.data, cached: true, stale: true, error: msg }, { headers });
    return Response.json({ ok: false, error: msg, query, scope }, { headers: { 'Cache-Control': 'no-store' } });
  }
}
