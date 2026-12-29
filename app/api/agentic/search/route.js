// Open Agentic Web — 에이전트용 43채널 통합검색(압축 응답).
//
// 화면이 쓰는 /api/channels/search와 같은 계산(lib/cross_search_result.js)을 부르고,
// 모델에게 필요한 것만 남긴다: 제목·생산연대·소장기관·식별번호·원문 URL·채널·KCI 각주 한 줄.
// 인용 3종 원문과 RIS/BibTeX은 페이지가 이미 갖고 있으므로 모델에게 보내지 않는다.
// 건수·실패는 기관 응답 머리줄에서 읽은 값 그대로다 — 여기서 지어내지 않는다.
import { buildCrossSearch, sourcesFor } from '../../../../lib/cross_search_result.js';
import { presetById, pickKnown } from '../../../../lib/presets.js';
import { inventory } from '../../../../lib/channels.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const CORS = { 'Access-Control-Allow-Origin': '*' };  // nextsast:ignore ULTRA-FW-002 — 공개 읽기 전용 API(자격 증명·쿠키 없음)의 CORS 허용
const clamp = (n, lo, hi, fallback) => {
  const v = Number(n);
  return Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.trunc(v))) : fallback;
};

export async function GET(req) {
  const p = new URL(req.url).searchParams;
  const query = String(p.get('q') || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  const scope = ['all', 'kr', 'intl'].includes(p.get('scope')) ? p.get('scope') : 'all';
  const preset = presetById(p.get('preset') || '');
  const limit = clamp(p.get('limit'), 1, 12, 6);
  const max = clamp(p.get('max'), 1, 3, 2);

  if (!query) {
    return Response.json({ ok: false, error: '검색어가 필요합니다(1~80자).', query }, { status: 400, headers: { ...CORS, 'Cache-Control': 'no-store' } });
  }

  const known = new Set(inventory().groups.flatMap((g) => g.channels.map((c) => c.key)));
  const picked = preset ? pickKnown(preset.keys, known) : [];
  const keys = picked.length ? picked : sourcesFor(scope, '');
  if (!keys || !keys.length) {
    return Response.json({ ok: false, error: '검색 범위에 해당하는 채널이 없습니다.', query, scope }, { status: 400, headers: { ...CORS, 'Cache-Control': 'no-store' } });
  }

  let data;
  try {
    data = await buildCrossSearch({ query, keys, max, selectedOnly: picked.length > 0, probe: 'agentic-web' });
  } catch (error) {
    return Response.json(
      { ok: false, error: `통합검색이 응답하지 않았습니다: ${String(error && error.message || error).slice(0, 160)}`, query, scope },
      { status: 502, headers: { ...CORS, 'Cache-Control': 'no-store' } },
    );
  }

  const channels = Array.isArray(data.channels) ? data.channels : [];
  const failed = channels.filter((c) => c.status === 'red');
  const zero = channels.filter((c) => c.status === 'amber');
  const all = Array.isArray(data.records) ? data.records : [];
  const records = all.slice(0, limit).map((r, i) => ({
    n: i + 1,
    title: r.title || '(제목 없음)',
    date: r.date || '',
    institution: r.inst || '',
    id: String(r.id || ''),
    url: r.url || '',
    channels: Array.isArray(r.sources) ? r.sources : [],
    partOf: r.partOf || '',
    media: r.media || null,
    citation: (r.cite && r.cite.kci) || '',
    also_in: Array.isArray(r.sources) ? r.sources.slice(1) : [],
  }));

  const scopeLabel = picked.length ? preset.label : data.scopeLabel || (scope === 'kr' ? '국내' : scope === 'intl' ? '국외·국제기구' : '전체');

  return Response.json({
    ok: true,
    query,
    scope,
    scopeLabel,
    preset: picked.length ? { id: preset.id, label: preset.label } : null,
    total: data.total ?? null,
    sourcesRequested: data.sourcesRequested ?? channels.length,
    tally: data.tally || null,
    measuredAt: data.measuredAt || null,
    elapsedMs: data.elapsedMs ?? null,
    records,
    shown: records.length,
    failedChannels: failed.map((c) => ({ key: c.key, name: c.name })),
    zeroChannels: zero.map((c) => ({ key: c.key, name: c.name })),
    note: '건수는 기관 응답에서 온 값이다. failedChannels는 "응답 없음"이며 0건이 아니다. '
      + (all.length > records.length ? `결과 ${all.length}건 중 ${records.length}건만 보였다 — 더 보려면 limit을 올린다.` : ''),
  }, { headers: { ...CORS, 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=900' } });
}
