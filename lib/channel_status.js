// source_profile(institution='health') 응답(텍스트)을 구조로 바꾼다 — 웹 페이지·스냅샷·CI가 같은 파서를 쓴다.
import { callTool } from './mcp_client.js';
import { inventory } from './channels.js';

// 채널 총계는 등록 원본(lib/channels.js)에서 계산한다 — 화면·스냅샷에 숫자를 굳히지 않는다
const CH_TOTAL = () => inventory().total;
const ICON = { '🟢': 'green', '🟡': 'amber', '🔴': 'red', '⛔': 'blocked' };

// "🟢 i815: 3건 · 3906ms (질의 '안중근')" / "🔴 archives: … · 911ms"
const CH_LINE = /^(🟢|🟡|🔴|⛔)\s+([a-z0-9_]+):\s*(.+)$/;
const PIPE_LINE = /^(🟢|🟡|🔴|⚪)\s+(.+?):\s*(.+)$/;

export function parseHealth(text) {
  const channels = {};
  const pipelines = [];
  const keys = [];
  const notes = [];
  let mode = '';
  for (const raw of String(text || '').split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('서버 키·설정')) {
      for (const m of line.matchAll(/([A-Z_]{4,})\s*=\s*([✓✗])/g)) keys.push({ env: m[1], on: m[2] === '✓' });
      mode = '';
      continue;
    }
    if (line.startsWith('자동 파이프라인 신선도')) { mode = 'pipe'; continue; }
    if (line.startsWith('접근 제한(')) { mode = 'note'; continue; }
    if (line.startsWith('※')) break;
    const ch = line.match(CH_LINE);
    if (ch) {
      const [, icon, key, rest] = ch;
      const ms = [...rest.matchAll(/(\d+)ms\b/g)].map((x) => Number(x[1])).pop() ?? null;
      const cnt = rest.match(/(\d+)건/);
      const q = rest.match(/\(질의 '([^']*)'\)/);
      const status = ICON[icon];
      channels[key] = {
        status, icon, key,
        count: status === 'green' || status === 'amber' ? (cnt ? Number(cnt[1]) : null) : null,
        ms,
        query: q ? q[1] : null,
        message: rest.replace(/\(질의 '[^']*'\)/, '').replace(/\s*·\s*\d+ms\b/, '').replace(/\s*·\s*\d+ms/g, '').trim(),
      };
      mode = '';
      continue;
    }
    const pipe = line.match(PIPE_LINE);
    if (pipe && mode === 'pipe') { pipelines.push({ status: ICON[pipe[1]] || 'off', icon: pipe[1], label: pipe[2].trim(), detail: pipe[3].trim() }); continue; }
    if (mode === 'note' && line.startsWith('⛔')) { notes.push(line.replace(/^⛔\s*/, '')); continue; }
  }
  const tot = { green: 0, amber: 0, red: 0, blocked: 0 };
  for (const c of Object.values(channels)) tot[c.status] = (tot[c.status] || 0) + 1;
  return { channels, pipelines, keys, blockedNotes: notes, totals: { ...tot, measured: Object.keys(channels).length } };
}

export async function fetchHealth({ timeout = 52000 } = {}) {
  const t0 = Date.now();
  const text = await callTool('source_profile', { institution: 'health' }, { timeout, probe: 'web-status' });
  const parsed = parseHealth(text);
  const measured = Object.keys(parsed.channels).length;
  const total = CH_TOTAL();
  const ms = Object.values(parsed.channels).map((c) => c.ms).filter((x) => typeof x === 'number');
  return {
    ok: true,
    source: measured < total
      ? `source_profile(institution='health') — 등록 ${total}개 채널 중 대표 질의가 있는 ${measured}개 실측(자체 원장은 사용자 발견 집계라 대표 질의 없음)`
      : `source_profile(institution='health') — ${total}개 채널 골든 질의 실측(각 채널 대표 질의로 실제 결과가 나오는지 확인)`,
    measuredChannels: measured,
    totalChannels: total,
    measuredAt: new Date().toISOString(),
    elapsedMs: Date.now() - t0,
    slowestMs: ms.length ? Math.max(...ms) : null,
    ...parsed,
  };
}
