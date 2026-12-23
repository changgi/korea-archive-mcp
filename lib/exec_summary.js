// exec_summary.js — Code Execution 요약(서버 안 집계) 공통 헬퍼 — korea-archive-mcp
//   대용량 검색 결과(43채널 교차수집·기관 검색 목록)를 LLM 에 통째로 넘기지 않고,
//   서버 코드가 건수·분포·표본만 세어 돌려준다. cross_search 의 summary_only=true 와
//   wrapper 가 SUMMARY_CAPABLE 도구에 자동 주입하는 summary_only 경로가 쓴다(기본 false → 기존 응답 그대로).
//   토큰 추정은 bytes_div_4 = ceil(UTF-8 바이트 / 4). 외부 의존 0 · 순수 JS.

const ENC = new TextEncoder();

export const byteLen = (s) => ENC.encode(String(s ?? '')).length;
export const estTokens = (s) => Math.ceil(byteLen(s) / 4);

/** 정렬된 분포 — [{value, count, share}] · 건수 내림차순 · 동점은 값 오름차순 · top 넘으면 (기타) 한 줄 */
export function countBy(values, top = 6) {
  const m = new Map();
  for (const v of values) {
    const k = String(v ?? '(없음)').replace(/\s+/g, ' ').trim() || '(없음)';
    m.set(k, (m.get(k) || 0) + 1);
  }
  const n = values.length || 1;
  const arr = [...m.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  let head = arr; let rest = 0;
  if (top > 0 && arr.length > top) {
    head = arr.slice(0, Math.max(1, top - 1));
    rest = arr.slice(Math.max(1, top - 1)).reduce((s, [, c]) => s + c, 0);
  }
  const out = head.map(([value, count]) => ({ value, count, share: Math.round((count / n) * 1000) / 1000 }));
  if (rest) out.push({ value: '(기타)', count: rest, share: Math.round((rest / n) * 1000) / 1000 });
  return out.sort((a, b) => b.count - a.count || (a.value < b.value ? -1 : a.value > b.value ? 1 : 0));
}

export const distLine = (groups, max = 6) => groups.slice(0, max).map((x) => `${x.value} ${x.count}`).join(' · ');

export function oneLine(s, max = 150) {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim();
  return t.length <= max ? t : t.slice(0, max - 1) + '…';
}

/** 원문 대비 요약 절감 한 줄 — 두 텍스트의 bytes_div_4 토큰을 잰다 */
export function savingsLine(rawText, summaryText) {
  const rt = estTokens(rawText); const st = estTokens(summaryText);
  const saved = rt ? Math.round((1 - st / rt) * 1000) / 10 : 0;
  return `※ summary_only=true — 원문 대신 집계 요약. 원문 약 ${rt.toLocaleString('en-US')}토큰 → 요약 약 ${st.toLocaleString('en-US')}토큰 (${saved}% 절감 · bytes_div_4). 전체 목록은 summary_only=false 로 다시 호출.`;
}

export function sampleLines(lines, n = 3, max = 150) {
  return (lines || []).slice(0, n).map((x) => `  · ${oneLine(x, max)}`);
}

/**
 * 검색 목록 텍스트 요약 — 레코드 줄(`- [식별자] 제목 (연대) URL`)을 세어 레코드 수·연대 분포·URL 수·표본 n건.
 * 레코드 형식이 아니면 일반 텍스트 폴백(레코드 줄·태그 분포).
 */
export function summarizeSearchText(rawText, { title = '검색 결과 요약', sample = 3 } = {}) {
  const lines = String(rawText || '').split('\n');
  const rec = lines.filter((l) => /^\s*- \[[^\]]+\] /.test(l));
  if (!rec.length) return summarizeTextBlock(rawText, { title, sample });
  const years = rec.map((l) => (l.match(/\((\d{4})/) || [])[1] ? `${(l.match(/\((\d{4})/) || [])[1]}년대` : '연대 미상');
  const yearsRaw = rec.map((l) => (l.match(/\((\d{4})/) || [])[1] || '').filter(Boolean)
    .map((y) => `${Math.floor(Number(y) / 10) * 10}s`).concat(rec.filter((l) => !/\(\d{4}/.test(l)).map(() => '(연대 없음)'));
  const withUrl = rec.filter((l) => /https?:\/\//.test(l)).length;
  const tags = rec.map((l) => (l.match(/^\s*- \[([^\]]+)\]/) || [])[1]).filter((t) => t && /^[a-z]{2,10}$/i.test(t) && t === t.toLowerCase());
  const out = [
    `■ ${title} (summary_only)`,
    `레코드 ${rec.length}줄 · URL 포함 ${withUrl}건 · 전체 ${lines.length}줄`,
    `연대 분포: ${distLine(countBy(yearsRaw, 6))}`,
  ];
  if (tags.length) out.push(`출처 분포: ${distLine(countBy(tags, 6))}`);
  out.push('표본:', ...sampleLines(rec, sample));
  return out.join('\n');
}

/** 일반 텍스트 폴백 요약 — 레코드 줄 수·앞머리 태그 분포·표본 n건 */
export function summarizeTextBlock(rawText, { title = '요약', sample = 3 } = {}) {
  const lines = String(rawText || '').split('\n');
  const rec = lines.filter((l) => /^\s*(?:[-•] |\[\d+\]|\d+\)\s|\[[A-Za-z0-9가-힣_-]+\])/.test(l));
  const tagOf = (l) => (l.match(/^\s*(?:[-•] )?\[([A-Za-z0-9가-힣_]+)\]/) || [])[1] || null;
  const tags = rec.map(tagOf).filter(Boolean);
  const out = [`■ ${title} (summary_only)`, `레코드 줄 ${rec.length}건 · 전체 ${lines.length}줄`];
  if (tags.length) out.push(`출처 분포: ${distLine(countBy(tags, 6))}`);
  if (rec.length) out.push('표본:', ...sampleLines(rec, sample));
  return out.join('\n');
}
