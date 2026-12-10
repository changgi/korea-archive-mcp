// 1클릭 대표 질의 체험 3종 — MCP cross_search(format='csv')를 서버에서 실호출해 기록 카드로 돌려준다.
// 왜 CSV인가: cross_search의 CSV는 분석용 구조 출력(node,sources,title,date,id,url,partOf…)이라
// 화면이 '실제 응답'을 그대로 카드로 그릴 수 있다(가공 없음 — 링크는 기관 원문).
import { callTool } from '../../../../lib/mcp_client.js';
import { parseCrossCsv } from '../../../../lib/cross_csv.js';

export const maxDuration = 60;
export const dynamic = 'force-dynamic';

const THEMES = {
  independence: {
    title: '독립운동 기록',
    titleEn: 'Independence movement records',
    query: '유관순',
    sources: ['i815', 'gonghun', 'indy', 'oldnews', 'ktv', 'much'],
    blurb: '독립기념관 신문자료 · 공훈록 · 판결문 · 당대 신문 · 대한뉴스 · 역사박물관을 한 번에',
  },
  documents: {
    title: '고문서·왕실 기록',
    titleEn: 'Old documents & royal records',
    query: '의궤',
    sources: ['jsg', 'kyudb', 'itkc', 'heritage', 'aks'],
    blurb: '장서각 · 규장각 · 한국고전종합DB · 국가유산포털 · 고문서자료관 교차',
  },
  international: {
    title: '국제기구·정전 기록',
    titleEn: 'International organisations & the armistice',
    query: 'Korea armistice',
    sources: ['un', 'ia', 'commons', 'nara', 'koreanwar'],
    blurb: 'UN 디지털도서관 · Internet Archive · Wikimedia · NARA · 6·25 아카이브센터',
  },
};

const TTL = 10 * 60e3;
const cache = new Map(); // theme → { at, data }

export async function GET(req) {
  const qs = new URL(req.url).searchParams;
  const name = qs.get('theme') || 'independence';
  const lang = qs.get('lang') || 'ko';
  const theme = THEMES[name];
  const headers = { 'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=1800' };
  if (!theme) return Response.json({ ok: false, error: `theme: ${Object.keys(THEMES).join(' · ')}` }, { headers });
  const key = name + '|' + (lang === 'en' ? 'en' : 'ko');
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return Response.json({ ...hit.data, cached: true }, { headers });
  const t0 = Date.now();
  try {
    const text = await callTool('cross_search', {
      query: theme.query, sources: theme.sources.join(','), max_per_source: 4, format: 'csv',
    }, { timeout: 45000, probe: 'web-demo' });
    const parsed = parseCrossCsv(text);
    const data = {
      ok: true, theme: name, title: lang === 'en' && theme.titleEn ? theme.titleEn : theme.title,
      titleKo: theme.title, blurb: theme.blurb, query: theme.query,
      sources: theme.sources, measuredAt: new Date().toISOString(), elapsedMs: Date.now() - t0, ...parsed,
    };
    cache.set(key, { at: Date.now(), data });
    return Response.json({ ...data, cached: false }, { headers });
  } catch (e) {
    if (hit) return Response.json({ ...hit.data, cached: true, stale: true, error: String(e.message || e).slice(0, 160) }, { headers });
    return Response.json({ ok: false, theme: name, title: theme.title, error: String(e.message || e).slice(0, 160) }, { headers });
  }
}
