// Open Agentic Web — 브라우저가 부를 수 있는 MCP 브리지 (JSON-RPC 2.0 / Streamable HTTP).
//
// 왜 필요한가: 사이트의 MCP 서버(/api/mcp)는 브라우저에서 바로 부를 수 없다(CORS 없음,
// 세션 핸드셰이크 필요). 이 브리지는 그 서버를 그대로 중계한다 — 도구 목록과 스키마는
// MCP 서버의 tools/list에서 실시간으로 받아 오고, 호출은 tools/call로 넘긴다.
// 그래서 이 파일에는 채널 목록·검색 로직·권리 판정이 없다(지식은 서버 하나에만 둔다).
//
// 규격 근거: Worldwide Agentic Web MVP 0.3 §3.1("Support MCP as the baseline interface"),
// §3.3(공개 파일은 CORS로 읽을 수 있어야 한다), §5(실패는 fail closed로 알린다).
import { listTools as listServerTools, callTool as callServerTool } from './mcp_client.js';

export const PROTOCOL_VERSION = '2025-06-18';
export const SERVER_INFO = { name: 'korea-archive-mcp-bridge', title: 'Korea Archive MCP bridge', version: '1.0.0' };

// 다른 에이전트에게 내주는 도구 — 사이트의 공개 읽기 도구만. 쓰기·개인정보 도구는 없다.
export const SHARED_TOOLS = [
  'cross_search',
  'archives_search',
  'nara_search',
  'tna_search',
  'gallica_search',
  'europeana_search',
  'ia_search',
  'koreanwar_search',
  'judge_rights',
  'source_profile',
];

// 모델에게 넘기는 한 응답의 상한. MCP 서버의 24KB 가드와 별개로, 브라우저의 한 턴을 가볍게 둔다.
export const MAX_RESULT_CHARS = 12000;

export const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',  // nextsast:ignore ULTRA-FW-002 — 공개 MCP 브리지 응답의 CORS 허용 — 쿠키·자격 증명 없음
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept, Mcp-Protocol-Version, Mcp-Session-Id',
  'Access-Control-Max-Age': '600',
};

// MCP 서버가 tools/list에 응답하지 못할 때 쓰는 최소 목록 — 브리지가 조용히 비지 않게.
// (스키마는 MCP 서버의 실제 스키마보다 느슨하다. 정상 경로에서는 쓰이지 않는다.)
export const FALLBACK_TOOLS = [
  {
    name: 'cross_search',
    description: 'Federated search across 43 Korean-archive channels in 8 countries. One query, merged and de-duplicated results.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search words, Korean or English.' },
        sources: { type: 'string', description: 'Channel keys separated by commas, or "all".' },
        max_per_source: { type: 'integer', minimum: 1, maximum: 30 },
      },
      required: ['query'],
    },
  },
  {
    name: 'judge_rights',
    description: 'First-pass reuse-rights triage for a discovered record: A/B publishable, C permission needed, D unknown.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        archive: { type: 'string' },
        naid: { type: 'integer' },
        record: { type: 'string' },
      },
    },
  },
];

const text = (value, max = 400) => String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, max);

/**
 * 이 브리지가 내주는 도구만 남긴다(이름 기준). 서버가 새 도구를 추가해도 화이트리스트 밖이면 빠진다.
 *
 * @param {Array} tools MCP 서버의 tools/list 결과
 * @return {Array} 내줄 도구 정의
 */
export function filterTools(tools) {
  const kept = [];
  for (const tool of Array.isArray(tools) ? tools : []) {
    const name = text(tool && tool.name, 80);
    if (!SHARED_TOOLS.includes(name)) continue;
    kept.push({
      name,
      description: text(tool.description, 1200),
      inputSchema: (tool && tool.inputSchema) || { type: 'object', properties: {} },
    });
  }
  // 서버가 이름을 바꾸거나 목록을 못 주면 빈 목록을 내주지 않는다(호출자가 이유를 알 수 있게).
  return kept.length ? kept : FALLBACK_TOOLS;
}

/**
 * JSON-RPC 한 건을 처리한다. 알림(notifications/*)은 null을 돌려준다(응답 본문 없음).
 *
 * @param {object} message {jsonrpc, id, method, params}
 * @param {object} deps {listTools(), callTool(name, args)}
 * @return {Promise<object|null>} JSON-RPC 응답 또는 null
 */
export async function handleRpc(message, deps) {
  const id = message && Object.hasOwn(message, 'id') ? message.id : null;
  const method = text(message && message.method, 120);
  const params = (message && message.params) || {};
  const reply = (result) => ({ jsonrpc: '2.0', id, result });
  const fail = (code, errorMessage) => ({ jsonrpc: '2.0', id, error: { code, message: errorMessage } });

  if (!method) return fail(-32600, 'Invalid Request: method is missing.');
  if (method.startsWith('notifications/')) return null;

  if (method === 'initialize') {
    return reply({
      protocolVersion: PROTOCOL_VERSION,
      capabilities: { tools: { listChanged: false } },
      serverInfo: SERVER_INFO,
      instructions: 'Korea Archive MCP bridge. Shared read-only tools over 43 Korean-archive channels (8 countries). '
        + 'Every result carries the holding institution and the original record URL. There is no evidence: say so.',
    });
  }
  if (method === 'ping') return reply({});

  if (method === 'tools/list') {
    try {
      const tools = await deps.listTools();
      return reply({ tools: filterTools(tools) });
    } catch (error) {
      // 목록을 못 받아도 브리지는 살아 있어야 한다 — 최소 목록으로 답하고 이유를 남긴다.
      return reply({ tools: FALLBACK_TOOLS, note: `Upstream tools/list failed: ${text(error && error.message, 200)}` });
    }
  }

  if (method === 'tools/call') {
    const name = text(params.name, 80);
    if (!SHARED_TOOLS.includes(name)) {
      return fail(-32602, `Unknown tool "${name}". Shared tools: ${SHARED_TOOLS.join(', ')}.`);
    }
    const args = (params.arguments && typeof params.arguments === 'object') ? params.arguments : {};
    try {
      const body = await deps.callTool(name, args);
      const raw = String(body == null ? '' : body);
      const clipped = raw.length > MAX_RESULT_CHARS
        ? `${raw.slice(0, MAX_RESULT_CHARS)}\n… (${raw.length - MAX_RESULT_CHARS} characters omitted; ask a narrower question to see more)`
        : raw;
      return reply({ content: [{ type: 'text', text: clipped }], isError: false });
    } catch (error) {
      // 실패를 성공처럼 돌려주지 않는다(규격 §5 fail closed). isError로 알린다.
      return reply({ content: [{ type: 'text', text: `MCP tool failed: ${text(error && error.message, 300)}` }], isError: true });
    }
  }

  return fail(-32601, `Method not found: ${method}`);
}

/**
 * 실제 의존성 — 사이트의 MCP 서버를 부른다. 라우트가 이것을 쓴다.
 *
 * @return {{listTools: Function, callTool: Function}}
 */
export function serverDeps() {
  return {
    listTools: () => listServerTools({ probe: 'agentic-web' }),
    callTool: (name, args) => callServerTool(name, args, { probe: 'agentic-web', timeout: 52000 }),
  };
}
