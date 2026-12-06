// 43개 채널 실시간 통합검색 — 사용자가 넣은 검색어 하나를 MCP cross_search(format='csv')로
// 전 채널(또는 국내·국외)에 실제로 보내고, 돌아온 CSV를 결과 카드 + 채널별 응답 상태로 돌려준다.
// 화면이 만드는 값은 없다: 건수·실패는 서버 응답 머리줄(채널별 [key:건수|—])에서만 읽는다.
// 각 결과에는 인용 각주 3종(KCI·공문서·BibTeX)을 서버에서 붙인다 — lib/cite.js(순수 함수).
import { inventory } from '../../../../lib/channels.js';
import { callTool } from '../../../../lib/mcp_client.js';
import { parseCrossCsv, parseChannelStats } from '../../../../lib/cross_csv.js';
import { buildCitations } from '../../../../lib/cite.js';

export const maxDuration = 60;
export const dynamic = 'force-dynamic';

const TTL = 10 * 60e3; // 같은 질의·같은 범위는 10분 재사용(기관을 반복해서 두드리지 않는다)
const MAX_CACHE = 60;
const cache = new Map(); // key → { at, data }

// 범위 → 채널 목록. 채널 정의는 lib/channels.js 하나에서 계산한다(여기에 키를 굳히지 않는다).
// 'all'은 등록된 43채널 전부 — 자체 발견 누적 원장(ledger)도 재발견 채널로 포함한다.
const sourcesFor = (scope, override) => {
  const inv = inventory();
  const all = inv.groups.flatMap((g) => g.channels);
  const known = new Set(all.map((c) => c.key));
  if (override) {
    const picked = override.split(',').map((s) => s.trim().toLowerCase()).filter((s) => known.has(s));
    return picked.length ? [...new Set(picked)] : null;
  }
  if (scope === 'kr') return all.filter((c) => c.kind === 'domestic').map((c) => c.key);
  if (scope === 'intl') return all.filter((c) => c.kind !== 'domestic' && c.kind !== 'self').map((c) => c.key);
  if (scope === 'self') return all.filter((c) => c.kind === 'self').map((c) => c.key);
  return all.map((c) => c.key);
};

const nameMap = () => {
  const m = {};
  for (const g of inventory().groups) for (const c of g.channels) m[c.key] = c.name;
  return m;
};

export async function GET(req) {
  const p = new URL(req.url).searchParams;
  const query = String(p.get('q') || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  const scope = ['all', 'kr', 'intl', 'self'].includes(p.get('scope')) ? p.get('scope') : 'all';
  const max = Math.min(3, Math.max(1, Number(p.get('max')) || 2));
  // sources=채널,채널 — 화면의 연구 프리셋·채널 선택과 딥링크(?ch=…)가 같은 자리를 쓴다
  const override = (p.get('sources') || p.get('ch') || '').slice(0, 600);
  const headers = { 'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=1800', 'Access-Control-Allow-Origin': '*' }; // v3.102 공개 읽기 — 웹 콘솔(docs/console.html) 교차 출처 GET

  if (query.length < 1) {
    return Response.json({ ok: false, error: '검색어를 입력해 주세요(1~80자).', query }, { headers: { 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' } });
  }
  const keys = sourcesFor(scope, override);
  const selectedOnly = Boolean(override.trim() && keys);
  if (!keys || !keys.length) {
    return Response.json({ ok: false, error: '검색 범위에 해당하는 채널이 없습니다.', query, scope }, { headers: { 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' } });
  }
  const cacheKey = `${scope}|${max}|${query.toLowerCase()}|${keys.join(',')}`;
  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.at < TTL) return Response.json({ ...hit.data, cached: true }, { headers });

  const t0 = Date.now();
  try {
    const text = await callTool('cross_search', {
      query, sources: keys.join(','), max_per_source: max, format: 'csv',
    }, { timeout: 52000, probe: 'web-search' });

    const parsed = parseCrossCsv(text);
    const stats = parseChannelStats(text);
    const names = nameMap();
    const countOf = new Map(stats.map((s) => [s.key, s.count]));
    const channels = keys.map((k) => {
      const count = countOf.has(k) ? countOf.get(k) : null;
      return { key: k, name: names[k] || k, count, status: count > 0 ? 'green' : count === 0 ? 'amber' : 'red' };
    });
    // 원장(ledger)은 이미 발견된 기록을 '다시 확인한' 채널이다 — 같은 원문 URL이 다른 채널에서
    // 나왔으면 카드를 두 번 그리지 않고 합친다(비원장 카드를 먼저 살린다).
    const normUrl = (u) => String(u || '').replace(/^http:/, 'https:').split(/[#?]/)[0].replace(/\/+$/, '');
    const seenUrl = new Set();
    const primary = [], ledgerOnly = [];
    for (const r of parsed.records) {
      const u = normUrl(r.url);
      if ((r.sources || [])[0] === 'ledger') ledgerOnly.push(r);
      else { primary.push(r); if (u) seenUrl.add(u); }
    }
    let ledgerMerged = 0;
    const keptRecords = [...primary];
    for (const r of ledgerOnly) {
      const u = normUrl(r.url);
      if (u && seenUrl.has(u)) { ledgerMerged += 1; continue; }
      if (u) seenUrl.add(u);
      keptRecords.push(r);
    }
    const accessedAt = new Date().toISOString();
    const otherInstOf = (rec) => {
      const o = {};
      for (const s of rec.sources || []) if (names[s] && s !== rec.sources[0]) o[s] = names[s];
      return o;
    };
    // 결과 카드 — 기관이 준 제목·연대·계열·원문 링크 그대로 + 인용 3종
    const records = keptRecords.map((r) => {
      const inst = names[(r.sources || [])[0]] || '';
      return { ...r, inst, cite: buildCitations({ ...r, inst, otherInst: otherInstOf(r) }, { accessedAt }) };
    });
    const tally = { green: 0, amber: 0, red: 0 };
    for (const c of channels) tally[c.status] += 1;

    const data = {
      ok: true, query, scope,
      scopeLabel: selectedOnly
        ? `선택 ${keys.length}채널`
        : scope === 'kr' ? '국내' : scope === 'intl' ? '국외·국제기구' : scope === 'self' ? '자체' : '전체',
      selected: selectedOnly ? keys : null, // 선택 조회일 때만 — 다시 검색·링크 복사가 같은 목록을 쓴다
      sourcesRequested: keys.length,
      measuredAt: accessedAt, elapsedMs: Date.now() - t0,
      total: parsed.total, ledgerMerged, channels, tally,
      failed: channels.filter((c) => c.status === 'red').map((c) => c.key),
      zero: channels.filter((c) => c.status === 'amber').map((c) => c.key),
      records,
    };
    cache.set(cacheKey, { at: Date.now(), data });
    if (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value);
    return Response.json({ ...data, cached: false }, { headers });
  } catch (e) {
    const msg = String(e.message || e).slice(0, 200);
    // 실패는 '0건'이 아니다 — 직전 응답이 있으면 stale로 표시해 그대로 보여준다.
    if (hit) return Response.json({ ...hit.data, cached: true, stale: true, error: msg }, { headers });
    return Response.json({ ok: false, error: msg, query, scope }, { headers: { 'Cache-Control': 'no-store' } });
  }
}
