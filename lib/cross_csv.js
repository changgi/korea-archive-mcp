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

