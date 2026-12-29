// Open Agentic Web — 사이트 상태(레지스트리·프리셋·오늘 날짜). 외부 호출 없음, 서버 저장 없음.
// 브라우저 에이전트의 첫 읽기 도구(website_get_archive_state)와 페이지가 같은 응답을 쓴다.
import { inventory } from '../../../../lib/channels.js';

export const dynamic = 'force-dynamic';

const KST_DAYS = ['일', '월', '화', '수', '목', '금', '토'];
const KST_EN_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const KST_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// 모델에게는 시계가 없다 — 오늘을 두 형식(기계용·사람용)으로 함께 준다(lib 규칙: site_actions.md 8).
export function kstToday(now = new Date()) {
  const kst = new Date(now.getTime() + 9 * 3600e3);
  const y = kst.getUTCFullYear();
  const m = kst.getUTCMonth() + 1;
  const d = kst.getUTCDate();
  const dow = kst.getUTCDay();
  const pad = (n) => String(n).padStart(2, '0');
  return {
    date: `${y}-${pad(m)}-${pad(d)}`,
    iso: `${y}-${pad(m)}-${pad(d)}`,
    weekday: KST_DAYS[dow],
    label: `${y}년 ${m}월 ${d}일 (${KST_DAYS[dow]})`,
    en: `${KST_EN_DAYS[dow]}, ${KST_MONTHS[m - 1]} ${d}, ${y}`,
    timezone: 'Asia/Seoul',
  };
}

export async function GET() {
  const inv = inventory();
  const body = {
    ok: true,
    service: 'KOREA ARCHIVE 통합검색',
    network: {
      name: 'archive_agent',
      front_agent: 'librarian',
      agents: ['librarian', 'registrar'],
      url: 'https://korea-archive-mcp.vercel.app/archive_agent',
    },
    today: kstToday(),
    channels: {
      total: inv.total,
      countries: inv.countries,
      domestic: inv.kr,
      international: inv.intl,
      self: inv.self,
      groups: inv.groups.map((g) => ({
        ko: g.ko, en: g.en, flag: g.flag, kind: g.kind, count: g.count,
        channels: g.channels.map((c) => ({ key: c.key, name: c.name, self: Boolean(c.self) })),
      })),
    },
    presets: inv.presets.map((p) => ({ id: p.id, label: p.label, example: p.q, channels: p.count })),
    scopes: [
      { id: 'all', label: '전체 43채널' },
      { id: 'kr', label: '국내 기록관' },
      { id: 'intl', label: '국외·국제기구' },
    ],
    mcp: {
      bridge: '/api/agentic/mcp',
      server: '/api/mcp',
      protocol: '2025-06-18',
      note: '브리지는 사이트의 MCP 서버를 그대로 중계한다. 공개 읽기 도구만 내준다.',
    },
    limits: {
      query_chars: 80,
      records_per_search: 12,
      note: '한 번의 검색은 실제 기관 응답에서만 나온다. 응답하지 못한 채널은 0건이 아니라 "응답 없음"으로 돌려준다.',
    },
  };
  return Response.json(body, {
    headers: {
      'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=3600',
      'Access-Control-Allow-Origin': '*',  // nextsast:ignore ULTRA-FW-002 — 공개 읽기 전용 API(자격 증명·쿠키 없음)의 CORS 허용
    },
  });
}
