// 채널 인벤토리 — 43채널(국내 20·국외 21·자체 2)의 공개 정보. 외부 호출 없음.
// 원본은 lib/channels.js 하나 — MCP resource ka://channels와 같은 계산을 쓴다.
import { inventory } from '../../../lib/channels.js';

export const dynamic = 'force-dynamic';

export async function GET() {
  return Response.json(inventory(), {
    headers: {
      'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=3600',
      'Access-Control-Allow-Origin': '*',  // nextsast:ignore ULTRA-FW-002 — 공개 읽기 전용 API(자격 증명·쿠키 없음)의 CORS 허용
    },
  });
}
