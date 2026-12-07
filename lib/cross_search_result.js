// 43채널 통합검색의 본체 — 화면(/api/channels/search)과 에이전트(/api/agentic/search)가
// 같은 계산을 쓴다. 채널 정의는 lib/channels.js, 인용은 lib/cite.js 하나만 본다.
// 여기서 만드는 값은 없다: 건수·실패는 MCP cross_search 응답의 머리줄(채널별 [key:건수|—])에서만 읽는다.
import { inventory } from './channels.js';
import { callTool } from './mcp_client.js';
import { parseCrossCsv, parseChannelStats } from './cross_csv.js';
import { buildCitations } from './cite.js';

// 범위 → 채널 목록. 'all'은 등록된 43채널 전부 — 자체 발견 누적 원장(ledger)도 재발견 채널로 포함한다.
export const sourcesFor = (scope, override) => {
  const inv = inventory();
  const all = inv.groups.flatMap((g) => g.channels);
  const known = new Set(all.map((c) => c.key));
  if (override) {
    const picked = String(override).split(',').map((s) => s.trim().toLowerCase()).filter((k) => known.has(k));
    return picked.length ? [...new Set(picked)] : null;
  }
  if (scope === 'kr') return all.filter((c) => c.kind === 'domestic').map((c) => c.key);
  if (scope === 'intl') return all.filter((c) => c.kind !== 'domestic' && c.kind !== 'self').map((c) => c.key);
  if (scope === 'self') return all.filter((c) => c.kind === 'self').map((c) => c.key);
  return all.map((c) => c.key);
};

export const nameMap = () => {
  const m = {};
  for (const g of inventory().groups) for (const c of g.channels) m[c.key] = c.name;
  return m;
};

/**
 * 한 검색어를 지정한 채널들에 실제로 보내고, 결과 카드 + 채널별 응답 상태를 만든다.
 *
 * @param {object} args {query, keys, selectedOnly, probe}
 * @return {Promise<object>} /api/channels/search의 응답 본문(cached 플래그 제외)
 */
export async function buildCrossSearch({ query, keys, max = 2, selectedOnly = false, probe = 'web-search' }) {
  const t0 = Date.now();
  const text = await callTool('cross_search', {
    query, sources: keys.join(','), max_per_source: max, format: 'csv',
  }, { timeout: 52000, probe });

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

  return {
    ok: true, query, scope: null,
    scopeLabel: selectedOnly ? `선택 ${keys.length}채널` : null,
    selected: selectedOnly ? keys : null,
    sourcesRequested: keys.length,
    measuredAt: accessedAt, elapsedMs: Date.now() - t0,
    total: parsed.total, ledgerMerged, channels, tally,
    failed: channels.filter((c) => c.status === 'red').map((c) => c.key),
    zero: channels.filter((c) => c.status === 'amber').map((c) => c.key),
    records,
  };
}
