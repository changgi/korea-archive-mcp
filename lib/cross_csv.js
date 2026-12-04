// cross_search(format='csv') 응답 파서 — 화면이 '실제 응답'을 기록 카드로 그대로 그린다.
// RFC4180 최소 파서(따옴표·쉼표·줄바꿈 포함 필드) + 머리줄의 채널별 건수 해석.
// RFC4180 최소 파서 — 따옴표·쉼표·줄바꿈 포함 필드
export function parseCsv(text) {
  const rows = [];
  let row = [], field = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; }
      else field += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else if (ch !== '\r') field += ch;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows;
}

const safeUrl = (u) => (/^https?:\/\//i.test(String(u || '')) ? u : null);

// 머리줄 '채널별 [i815:3 · gallica:— · …]' → 채널별 응답 상태. 0(확정 0건)과 —(조회 실패·시간 초과)를
// 구분해 돌려준다. 변형어 팬아웃('tna·Corea 1876:1')은 기본 키로 합산한다.
export function parseChannelStats(text) {
  const head = String(text || '').split('\n').find((l) => l.includes('채널별 [')) || '';
  const m = head.match(/채널별 \[([^\]]*)\]/);
  if (!m) return [];
  const acc = new Map(); // key → { count, failed, hits }
  for (const part of m[1].split('·')) {
    const s = part.trim();
    if (!s) continue;
    const i = s.indexOf(':');
    const key = (i < 0 ? s : s.slice(0, i)).trim().split('·')[0].trim();
    if (!/^[a-z0-9_]+$/.test(key)) continue; // 'nara원본확인'·'국외 교차확인 0건' 같은 부가 항목 제외
    const val = i < 0 ? '' : s.slice(i + 1).trim();
    const num = /^(\d+)/.test(val) ? Number(val.match(/^(\d+)/)[1]) : null;
    const cur = acc.get(key) || { count: null, failed: 0, hits: 0 };
    cur.hits += 1;
    if (num == null) cur.failed += 1; else cur.count = (cur.count || 0) + num;
    acc.set(key, cur);
  }
  return [...acc.entries()].map(([key, v]) => ({ key, count: v.count, failed: v.failed > 0 && v.count == null }));
}

export function parseCrossCsv(text) {
  const lines = String(text || '').split('\n');
  const head = lines.find((l) => l.startsWith('교차수집')) || '';
  const statsM = head.match(/채널별 \[([^\]]*)\]/);
  const channels = statsM
    ? statsM[1].split('·').map((s) => s.trim()).filter(Boolean).map((s) => {
      const [key, n] = s.split(':');
      return { key: key.trim(), count: /^\d+$/.test((n || '').trim()) ? Number(n) : null };
    })
    : [];
  const mergedM = head.match(/병합\s*(\d+)건/);
  const start = lines.findIndex((l) => l.replace(/^\uFEFF/, '').startsWith('node,'));
  if (start < 0) return { channels, total: mergedM ? Number(mergedM[1]) : 0, records: [] };
  const body = [];
  for (let i = start; i < lines.length; i++) {
    const l = lines[i];
    if (l.startsWith('※') || l.startsWith('📥')) break;
    body.push(l);
  }
  const rows = parseCsv(body.join('\n'));
  const cols = (rows.shift() || []).map((c) => c.replace(/^\uFEFF/, '').trim());
  const at = (r, name) => r[cols.indexOf(name)] ?? '';
  const records = rows
    .filter((r) => r.length && (at(r, 'title') || '').trim())
    .slice(0, 45)
    .map((r) => ({
      node: at(r, 'node'),
      sources: String(at(r, 'sources')).split('+').map((s) => s.trim()).filter(Boolean),
      title: String(at(r, 'title')).trim().replace(/\s+/g, ' ').slice(0, 220),
      date: String(at(r, 'date')).trim().replace(/T\d{2}:\d{2}(:\d{2}(\.\d+)?)?Z$/, '').slice(0, 40),
      id: String(at(r, 'id')).trim().slice(0, 80),
      url: safeUrl(at(r, 'url')),
      partOf: String(at(r, 'partOf')).trim().slice(0, 120),
      media: safeUrl(at(r, 'media')),
    }));
  return { channels, total: mergedM ? Number(mergedM[1]) : records.length, records };
}

