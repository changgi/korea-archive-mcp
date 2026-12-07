// Open Agentic Web — 43개 기록원 MCP 브리지 (브라우저에서 바로 부를 수 있는 MCP 엔드포인트).
//
// 다른 에이전트 사이트·브라우저 에이전트가 이 주소로 MCP(JSON-RPC 2.0 / Streamable HTTP)를
// 말한다. 도구 목록·스키마는 사이트의 MCP 서버(/api/mcp)에서 실시간으로 받아 오고,
// 호출은 그대로 중계한다(lib/agentic_mcp.js). 서버 저장·개인정보 없음 — 공개 읽기만.
import { CORS_HEADERS, handleRpc, serverDeps } from '../../../../lib/agentic_mcp.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const jsonHeaders = { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

// MCP Streamable HTTP의 서버→클라이언트 스트림은 이 브리지가 쓰지 않는다(도구 응답은 요청/응답).
export async function GET() {
  return Response.json(
    { ok: false, error: 'POST JSON-RPC 2.0 messages to this endpoint (initialize, tools/list, tools/call).' },
    { status: 405, headers: { ...jsonHeaders, Allow: 'POST, OPTIONS' } },
  );
}

export async function POST(req) {
  let body;
  try {
    body = await req.json();
  } catch {
    return Response.json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, { status: 400, headers: jsonHeaders });
  }
  const deps = serverDeps();

  // 배치(배열)도 JSON-RPC가 허용한다 — 알림만 있으면 202, 응답이 하나라도 있으면 200.
  if (Array.isArray(body)) {
    const replies = [];
    for (const message of body) {
      const reply = await handleRpc(message, deps);
      if (reply) replies.push(reply);
    }
    return replies.length
      ? Response.json(replies, { headers: jsonHeaders })
      : new Response(null, { status: 202, headers: CORS_HEADERS });
  }

  const reply = await handleRpc(body, deps);
  if (!reply) return new Response(null, { status: 202, headers: CORS_HEADERS });
  return Response.json(reply, { headers: jsonHeaders });
}
