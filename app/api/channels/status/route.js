// 43개 채널 라이브 상태 — 실제 MCP 도구 source_profile('health')를 서버에서 호출해 42개 채널의
// 골든 질의 응답(🟢🟡🔴⛔·응답 ms)을 받아 JSON으로 돌려준다. 도구 로직은 복제하지 않는다.
// 캐시: 웜 인스턴스 2분 + CDN 2분(stale-while-revalidate 10분) — 방문마다 42개 기관을 두드리지 않는다.
import { fetchHealth } from '../../../../lib/channel_status.js';

export const maxDuration = 60;
export const dynamic = 'force-dynamic';

const TTL = 120e3;
const MIN_RETRY = 30e3; // fresh 재요청이라도 30초 안에는 다시 재지 않는다
let cache = null; // { at, data }

export async function GET(req) {
  const fresh = new URL(req.url).searchParams.get('fresh') === '1';
  const now = Date.now();
  const headers = { 'Cache-Control': fresh ? 'no-store' : 'public, s-maxage=120, stale-while-revalidate=600', 'Access-Control-Allow-Origin': '*' }; // v3.102 공개 읽기 — 웹 콘솔(docs/console.html)이 다른 출처에서 바로 읽는다(개인정보 없음: 기관 공개 상태만)  // nextsast:ignore ULTRA-FW-002 — 공개 읽기 전용 API(자격 증명·쿠키 없음)의 CORS 허용

  if (cache && now - cache.at < (fresh ? MIN_RETRY : TTL)) {
    return Response.json({ ...cache.data, cached: true, cacheAgeMs: now - cache.at }, { headers });
  }
  try {
    const data = await fetchHealth();
    cache = { at: Date.now(), data };
    return Response.json({ ...data, cached: false }, { headers });
  } catch (e) {
    // 점검 실패 = 채널 0건이 아니다 — 직전 실측을 stale로 표시해 그대로 보여준다
    if (cache) return Response.json({ ...cache.data, cached: true, stale: true, error: String(e.message || e).slice(0, 200) }, { headers });
    return Response.json({ ok: false, error: String(e.message || e).slice(0, 200), measuredAt: new Date().toISOString() }, { headers });
  }
}
