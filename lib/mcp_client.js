// MCP 서버를 HTTP(Streamable HTTP)로 직접 부르는 최소 클라이언트 — 웹 API 라우트가
// 같은 배포의 MCP 도구를 실호출할 때 쓴다(도구 로직을 복제하지 않는다: 지식은 서버로).
// 브라우저는 /api/channels/* 를 부르고, 이 파일은 서버에서만 실행된다.
const DEFAULT_URL = process.env.KA_MCP_URL || 'https://korea-archive-mcp.vercel.app/api/mcp';

const parseBody = (raw) => {
  for (const line of raw.split('\n')) {
    const s = line.startsWith('data: ') ? line.slice(6) : line;
    const t = s.trim();
    if (t.startsWith('{')) {
      try { return JSON.parse(t); } catch { /* 다음 줄 */ }
    }
  }
  throw new Error('응답 판독 불가(JSON-RPC 본문 없음)');
};

// 한 세션으로 initialize → notifications/initialized 를 마치고, 요청마다 같은 헤더를 쓴다.
// mcp-handler는 세션을 주지 않을 수도 있으므로(무상태) 없으면 그대로 진행한다.
async function openSession(url, headers, timeout) {
  const init = await fetch(url, {
    method: 'POST', headers, cache: 'no-store',
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'ka-web', version: '1' } } }),
    signal: AbortSignal.timeout(Math.min(timeout, 20000)),
  });
  const sid = init.headers.get('mcp-session-id');
  await init.text();
  const h2 = { ...headers };
  if (sid) h2['Mcp-Session-Id'] = sid;
  await fetch(url, {
    method: 'POST', headers: h2, cache: 'no-store',
    body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }),
    signal: AbortSignal.timeout(10000),
  }).catch(() => {});  // nextsast:ignore KR-GOV-KISA-4-03-EXCEPT-001 — 의도적으로 무시하는 정리 경로 catch
  return h2;
}

// MCP 서버가 공개하는 도구 목록(tools/list). 브리지가 도구 스키마를 복제하지 않게 한다.
export async function listTools({ url = DEFAULT_URL, timeout = 20000, probe = 'web' } = {}) {
  const headers = {
    'Content-Type': 'application/json',
    Accept: 'application/json, text/event-stream',
    'X-KA-Probe': probe,
  };
  const h2 = await openSession(url, headers, timeout);
  const res = await fetch(url, {
    method: 'POST', headers: h2, cache: 'no-store',
    body: JSON.stringify({ jsonrpc: '2.0', id: 3, method: 'tools/list', params: {} }),
    signal: AbortSignal.timeout(timeout),
  });
  const raw = await res.text();
  if (!res.ok) throw new Error(`MCP HTTP ${res.status}`);
  const j = parseBody(raw);
  if (j.error) throw new Error(String(j.error.message || JSON.stringify(j.error)).slice(0, 200));
  return ((j.result || {}).tools || []);
}

export async function callTool(name, args, { url = DEFAULT_URL, timeout = 52000, probe = 'web' } = {}) {
  const headers = {
    'Content-Type': 'application/json',
    Accept: 'application/json, text/event-stream',
    'X-KA-Probe': probe, // 자동 점검 트래픽은 활용 집계에서 제외된다(서버 규칙)
  };
  const h2 = await openSession(url, headers, timeout);
  const res = await fetch(url, {
    method: 'POST', headers: h2, cache: 'no-store',
    body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name, arguments: args } }),
    signal: AbortSignal.timeout(timeout),
  });
  const raw = await res.text();
  if (!res.ok) throw new Error(`MCP HTTP ${res.status}`);
  const j = parseBody(raw);
  if (j.error) throw new Error(String(j.error.message || JSON.stringify(j.error)).slice(0, 200));
  return ((j.result || {}).content || [{}])[0].text || '';
}
