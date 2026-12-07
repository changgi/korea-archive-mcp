// 실시간 가용성·응답속도 요약 — source_profile(institution='health') 실측 한 벌을
// '정상 / 주의 / 지연' 세 숫자와 유형별 요약으로 접는다. 값은 실측에서만 오고, 없으면 '미점검'으로 남긴다.
// 화면(/channels)과 단위 시험이 같은 계산을 쓴다.
export const SLOW_MS = 3000; // 이 시간을 넘긴 응답은 '지연'으로 표시한다(장식이 아니라 실측 ms 기준)

export const KIND_LABEL = { domestic: '국내', intl: '국외', aggregator: '집계', intlOrg: '국제기구', self: '자체' };
export const KIND_ORDER = ['domestic', 'intl', 'aggregator', 'intlOrg', 'self'];

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const avg = (xs) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);

// rows: [{ key, name, kind, status, ms }] — status: green|amber|red|blocked|self|none
export function summarizeHealth(rows = [], { slowMs = SLOW_MS } = {}) {
  const kinds = new Map();
  const slowest = [];
  const measured = [];
  let unmeasured = 0;
  let selfAssets = 0; // 자체 자산(원장 등) — 대표 질의가 없어 실측 대상이 아니지만 '미점검'도 아니다
  const breakDown = { zero: 0, blocked: 0, failed: 0 };
  for (const r of rows) {
    if (!r || !r.key) continue;
    const status = r.status || 'none';
    const kind = KIND_LABEL[r.kind] ? r.kind : 'intl';
    if (!kinds.has(kind)) kinds.set(kind, { kind, label: KIND_LABEL[kind], count: 0, normal: 0, caution: 0, slow: 0, ms: [] });
    const g = kinds.get(kind);
    g.count += 1;
    if (status === 'self') { selfAssets += 1; continue; } // 자체 자산은 감시(파이프라인)로 따로 확인한다
    if (status === 'none') { unmeasured += 1; continue; }
    measured.push(r);
    const ms = num(r.ms);
    if (ms != null) { g.ms.push(ms); slowest.push({ key: r.key, name: r.name || r.key, ms }); }
    if (status === 'green') { g.normal += 1; } else {
      g.caution += 1;
      if (status === 'amber') breakDown.zero += 1;
      else if (status === 'blocked') breakDown.blocked += 1;
      else breakDown.failed += 1;
    }
    if (ms != null && ms >= slowMs) g.slow += 1;
  }
  const slowRows = measured.filter((r) => { const ms = num(r.ms); return ms != null && ms >= slowMs; });
  const kindList = KIND_ORDER.filter((k) => kinds.has(k)).concat([...kinds.keys()].filter((k) => !KIND_ORDER.includes(k)))
    .map((k) => {
      const g = kinds.get(k);
      return { kind: g.kind, label: g.label, count: g.count, normal: g.normal, caution: g.caution, slow: g.slow, avgMs: avg(g.ms), maxMs: g.ms.length ? Math.max(...g.ms) : null };
    });
  const allMs = measured.map((r) => num(r.ms)).filter((x) => x != null);
  return {
    total: rows.filter((r) => r && r.key).length,
    measured: measured.length,
    unmeasured,
    self: selfAssets,
    normal: measured.filter((r) => r.status === 'green').length,
    caution: measured.filter((r) => r.status !== 'green').length,
    cautionBreak: breakDown,
    slow: slowRows.length,
    slowMs,
    avgMs: avg(allMs),
    maxMs: allMs.length ? Math.max(...allMs) : null,
    kinds: kindList,
    slowest: slowest.sort((a, b) => b.ms - a.ms).slice(0, 3),
  };
}
