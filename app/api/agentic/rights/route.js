// Open Agentic Web — 기록 한 건의 재이용 권리 초판(A/B/C/D). MCP 도구 judge_rights를 서버에서 부른다.
// 판정 규칙은 서버(lib/rights.js · MCP 도구)에만 있다 — 이 라우트는 인자를 넘기고 답을 옮긴다.
import { callTool } from '../../../../lib/mcp_client.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const CORS = { 'Access-Control-Allow-Origin': '*' };  // nextsast:ignore ULTRA-FW-002 — 공개 읽기 전용 API(자격 증명·쿠키 없음)의 CORS 허용

export async function GET(req) {
  const p = new URL(req.url).searchParams;
  const title = String(p.get('title') || '').slice(0, 300);
  const archive = String(p.get('archive') || '').slice(0, 200);
  const record = String(p.get('record') || '').slice(0, 200);
  const naidRaw = String(p.get('naid') || '').replace(/[^0-9]/g, '').slice(0, 12);
  const naid = naidRaw ? Number(naidRaw) : undefined;

  if (!title && !record && !naid) {
    return Response.json(
      { ok: false, error: '기록을 하나 지정해 주세요 — title(제목)·record(원장 키)·naid(NARA 번호) 중 하나.' },
      { status: 400, headers: { ...CORS, 'Cache-Control': 'no-store' } },
    );
  }

  try {
    const text = await callTool('judge_rights', { title, archive, record, ...(naid ? { naid } : {}) }, { timeout: 45000, probe: 'agentic-web' });
    const grade = (text.match(/Class:\s*([ABCD])/) || [])[1] || null;
    return Response.json(
      { ok: true, grade, text: String(text).slice(0, 4000), source: 'MCP tool judge_rights', note: '초판입니다. 게재 전 최종 판단은 사람이 합니다.' },
      { headers: { ...CORS, 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return Response.json(
      { ok: false, error: `권리 판정 도구가 응답하지 않았습니다: ${String(error && error.message || error).slice(0, 160)}` },
      { status: 502, headers: { ...CORS, 'Cache-Control': 'no-store' } },
    );
  }
}
