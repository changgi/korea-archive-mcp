#!/usr/bin/env node
// Open Agentic Web 계층 정적 검증 — 공개 규격 파일·에이전트 네트워크·사이트 도구·MCP 브리지.
//
// 이 배포가 규격(Worldwide Agentic Web MVP 0.3)을 실제로 따르는지, 그리고 규격 파일과
// 화면·도구가 서로 어긋나지 않는지를 본다. 네트워크는 런타임 자신의 파서·검증기로 검사한다
// (우리가 만든 검증기가 아니라 브라우저가 쓸 그 코드로 통과해야 한다).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = new URL('..', import.meta.url).pathname;
const src = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
let fail = 0;
const ok = (msg) => console.log('✓', msg);
const bad = (msg) => { console.error('✗', msg); fail += 1; };
const check = (cond, good, wrong) => { if (cond) ok(good); else bad(wrong || good); };

// 브라우저 모듈(.mjs 확장자만 ESM으로 읽힌다)을 임시 폴더에 복사해 그대로 import한다.
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ka-agentic-'));
const copyAsModule = (rel, asName) => {
  const target = path.join(TMP, asName);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(path.join(ROOT, rel), target);
  return pathToFileURL(target).href;
};

// ── 1. 매니페스트와 네트워크 파일 ─────────────────────────────────────────────
const manifest = JSON.parse(src('public/agent-manifest.json'));
const net0 = manifest.networks?.[0] || {};
const networkName = net0.name;
check(Boolean(networkName) && net0.hocon === `./${networkName}.network.json`, `매니페스트 네트워크: ${networkName} → ${net0.hocon}`, '매니페스트 networks[0]의 name·hocon이 어긋남');
check(net0.front_man === 'librarian', `front agent: ${net0.front_man}`, `front agent 이상: ${net0.front_man}`);
check(manifest.deployment?.mode === 'static', 'deployment.mode = static', `deployment.mode: ${manifest.deployment?.mode}`);
check(manifest.actions?.module === './site-actions.js', `actions.module: ${manifest.actions?.module}`, 'actions.module 누락');
check(fs.existsSync(path.join(ROOT, 'public', net0.hocon.replace(/^\.\//, ''))), `${net0.hocon} 존재`, `${net0.hocon} 없음`);

const hoconName = networkName ? `${networkName}.hocon` : '';
const hoconText = hoconName ? src(`public/${hoconName}`) : '';
check(hoconName && fs.existsSync(path.join(ROOT, 'public', hoconName)), `원본 HOCON 존재: public/${hoconName}`, `HOCON 없음: public/${hoconName}`);
for (const marker of ['TODO', '<network_name>', '<front_agent_name>', '<Site name>']) {
  if (hoconText.includes(marker)) bad(`HOCON에 채우지 않은 표시: ${marker}`);
}
if (!/TODO|<network_name>|<Site name>/.test(hoconText) && hoconText) ok('HOCON에 TODO·미채움 표시 없음');

// ── 2. 런타임 자신의 파서·검증기로 공개 네트워크를 검사 ───────────────────────
const kernel = await import(pathToFileURL(path.join(ROOT, 'public/runtime/kernel.js')).href);
const hocon = await import(pathToFileURL(path.join(ROOT, 'public/runtime/hocon.js')).href);
let network = null;
try {
  const config = hocon.parseHocon(src(`public/${networkName}.network.json`));
  network = new kernel.AgentNetwork(config, networkName);
  const v = kernel.validateNetwork(network);
  if (v.errors.length) bad(`런타임 검증 오류: ${v.errors.join('; ')}`);
  else ok(`런타임 검증 통과 (경고 ${v.warnings.length})`);
  const agents = (network.config.tools || []).map((a) => a.name);
  check(agents.join(',') === 'librarian,registrar', `에이전트 ${agents.length}명: ${agents.join(', ')}`, `에이전트 구성 이상: ${agents.join(',')}`);
  check(network.findFrontMan() === net0.front_man, `런타임이 찾은 front agent = ${net0.front_man}`, `front agent 불일치: ${network.findFrontMan()}`);
  const librarian = network.getAgentSpec('librarian');
  const registrar = network.getAgentSpec('registrar');
  check((librarian.tools || []).includes('registrar'), 'librarian → registrar 위임 선언', 'librarian이 registrar를 부르지 않음');
  for (const agent of [librarian, registrar]) {
    const len = (agent.instructions || '').length;
    check(len > 200 && len <= 5000, `${agent.name} 지시문 ${len}자 (≤5000)`, `${agent.name} 지시문 ${len}자 — 상한 초과`);
    if (/\{[a-z_]+\}/.test(agent.instructions)) bad(`${agent.name} 지시문에 치환되지 않은 {placeholder}가 남음`);
    if (/demo_mode|aaosa/i.test(JSON.stringify(agent))) bad(`${agent.name}에 demo_mode/AAOSA 흔적`);
  }
  check(!/\{[a-z_]+\}/.test(`${librarian.instructions}${registrar.instructions}`), '치환 문자열이 지시문에 모두 전개됨', '치환되지 않은 {placeholder}가 남음');
  const samples = (network.metadata().sample_queries || []);
  check(samples.length >= 4 && JSON.stringify(samples) === JSON.stringify(net0.sample_queries), `표본 질의 ${samples.length}개가 매니페스트와 일치`, '표본 질의가 매니페스트와 다름');
} catch (error) {
  bad(`공개 네트워크를 런타임이 읽지 못함: ${String(error.message || error).slice(0, 200)}`);
}

// 공개 네트워크는 JSON이어야 다른 출처가 그대로 읽는다(주석·include 없음)
try { JSON.parse(src(`public/${networkName}.network.json`)); ok('공개 네트워크가 순수 JSON으로 읽힘'); } catch { bad('공개 네트워크가 JSON으로 읽히지 않음'); }

// ── 3. 발견 파일이 매니페스트의 부분과 같아야 한다(빌드 산출물 손편집 감지) ─────
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const agentMcp = JSON.parse(src('public/agent-mcp.json'));
const wkLink = JSON.parse(src('public/.well-known/nsdeploy.json'));
const wkAgent = JSON.parse(src('public/.well-known/nsdeploy-agent.json'));
const links = JSON.parse(src('public/links.json'));
const bridgeManifest = JSON.parse(src('public/bridge/agent-manifest.json'));
const bridgePage = src('public/bridge/action-bridge.html');
check(same(agentMcp, manifest.agent_mcp), 'agent-mcp.json = 매니페스트 agent_mcp', 'agent-mcp.json이 매니페스트와 다름(빌드 산출물 손편집?)');
check(same(wkLink, manifest.linking), '.well-known/nsdeploy.json = 매니페스트 linking', '.well-known/nsdeploy.json이 linking과 다름');
check(same(wkAgent, manifest.agent_mcp), '.well-known/nsdeploy-agent.json = agent_mcp', '.well-known/nsdeploy-agent.json이 agent_mcp와 다름');
check(links.version === 1 && Object.hasOwn(links.networks || {}, networkName), `links.json에 ${networkName} 항목`, 'links.json 형식 이상');
check(bridgeManifest.actions?.module === './bridge-actions.js', 'bridge/agent-manifest.json이 bridge-actions.js를 지목', 'bridge manifest에 공유 모듈 없음');
check(bridgePage.includes('../runtime/action-bridge.js') && /lang="en"/.test(bridgePage), 'bridge/action-bridge.html이 런타임 다리를 로드', 'bridge 페이지 이상');

// 브리지가 공유하는 것은 읽기뿐이어야 한다 — 쓰기가 새면 남의 사이트가 이 페이지를 바꾼다.
const bridgeActions = src('public/bridge/bridge-actions.js');
check(/name: 'get_archive_state'/.test(bridgeActions) && /name: 'search_records'/.test(bridgeActions), '브리지가 읽기 2종을 공유', '브리지 공유 읽기 누락');
check(!/name: 'show_results'|name: 'add_to_basket'/.test(bridgeActions), '브리지는 쓰기를 공유하지 않음', '브리지가 쓰기까지 공유함');
check(/callerOrigins: EVERY_SITE/.test(bridgeActions) && !/CALLERS = \[/.test(bridgeActions.replace(/EVERY_SITE/g, '')), '브리지 읽기는 공개(모든 출처) — 공개 기록만 돌려줌', '브리지 callerOrigins 표기가 애매함');

// ── 4. 사이트 도구 — 등록 목록·계약·동작(네트워크 없이 fetch 대역으로) ──────────
const SITE_ACTIONS = await import(copyAsModule('public/site-actions.js', 'site-actions.mjs'));
const registered = [];
SITE_ACTIONS.registerActions({ register: (def) => registered.push(def) });
const names = registered.map((d) => d.name);
check(same(names, manifest.actions.agentTools), `사이트 도구 ${names.length}개가 agentTools와 일치: ${names.join(', ')}`, `도구 등록이 agentTools와 다름: ${names.join(',')}`);
const ALLOWED_SCHEMA = new Set(['type', 'properties', 'required', 'additionalProperties', 'items', 'enum', 'minimum', 'maximum', 'minLength', 'maxLength', 'minItems', 'maxItems', 'format', 'title', 'description', 'default', '$schema']);
const walkSchema = (node, where) => {
  if (!node || typeof node !== 'object' || Array.isArray(node)) return;
  for (const [k, v] of Object.entries(node)) {
    if (k === 'properties') {
      // 속성 이름은 스키마 키가 아니다 — 각 속성의 값이 다시 스키마다.
      for (const [prop, sub] of Object.entries(v || {})) walkSchema(sub, `${where}.${prop}`);
      continue;
    }
    if (!ALLOWED_SCHEMA.has(k) && !k.startsWith('x-')) bad(`${where}: 스키마 키 '${k}'는 런타임이 거부한다`);
    if (v && typeof v === 'object') walkSchema(v, where);
  }
};
for (const def of registered) {
  check(['read', 'write', 'irreversible'].includes(def.effect), `${def.name} 효과 = ${def.effect}`, `${def.name} 효과 이상: ${def.effect}`);
  check(def.availability === undefined, `${def.name} availability 없음(local-only)`, `${def.name}에 availability가 붙음 — website_* 도구가 되지 않는다`);
  check(typeof def.execute === 'function', `${def.name} execute 있음`, `${def.name} execute 없음`);
  check((def.description || '').length > 80 && def.description.length <= 1000, `${def.name} 설명 ${def.description.length}자`, `${def.name} 설명 길이 이상`);
  walkSchema(def.inputSchema, def.name);
  if (def.inputSchema?.additionalProperties !== false) bad(`${def.name} inputSchema.additionalProperties !== false`);
}
if (!registered.some((d) => d.effect === 'irreversible')) ok('되돌릴 수 없는 동작 없음(계정·주문·예약이 없다) — 확인 대화상자 불필요');

// fetch 대역: 실제 기관을 두드리지 않고 응답 형태만 검사한다.
const realFetch = globalThis.fetch;
const calls = [];
const stubFetch = (payload, { status = 200 } = {}) => {
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    const body = typeof payload === 'function' ? payload(String(url)) : payload;
    return { ok: status >= 200 && status < 300, status, json: async () => body };
  };
};
const SEARCH_FIXTURE = {
  ok: true, query: '유관순', scope: 'kr', scopeLabel: '국내', total: 23, sourcesRequested: 20,
  tally: { green: 13, amber: 5, red: 2 }, measuredAt: '2026-12-07T05:20:00.000Z', elapsedMs: 4001,
  records: Array.from({ length: 9 }, (_, i) => ({
    n: i + 1, title: `기록 ${i + 1}`, date: i === 0 ? '1919' : '', institution: '국가보훈부 공훈전자사료관',
    id: `ID-${i + 1}`, url: `https://example.org/${i + 1}`, channels: ['gonghun', 'earchive'], partOf: '운열투쟁',
    citation: `국가보훈부 공훈전자사료관, 〈기록 ${i + 1}〉, 1919. https://example.org/${i + 1}`,
  })),
  failedChannels: [{ key: 'archives', name: '국가기록원' }],
  zeroChannels: [{ key: 'kyudb', name: '규장각' }],
  note: '건수는 기관 응답에서 온 값이다. 결과 9건 중 3건만 보였다 — 더 보려면 limit을 올린다.',
};
const searchAction = registered.find((d) => d.name === 'search_records');

stubFetch(SEARCH_FIXTURE);
calls.length = 0;
const empty = await searchAction.execute({ query: '  ' }, {});
check(empty.ok === false && empty.field === 'query' && calls.length === 0, '빈 검색어는 사이트가 거절하고 아무것도 부르지 않는다', '빈 검색어 처리 이상');
const searched = await searchAction.execute({ query: ' 유관순 ', limit: 3 }, {});
check(searched.ok === true && searched.records[0].n === 1 && calls[0].url.includes('limit=3'), '검색이 기관 응답을 번호 붙은 카드로 돌려주고 limit을 서버에 넘긴다', `검색 결과 이상: ${JSON.stringify(searched).slice(0, 160)}`);
check(calls[0] && calls[0].url.includes('/api/agentic/search') && calls[0].url.includes('q=%EC%9C%A0%EA%B4%80%EC%88%9C'), '검색은 사이트 자신의 /api/agentic/search를 부른다', `검색 URL 이상: ${calls[0]?.url}`);
check(searched.failedChannels?.[0]?.name === '국가기록원' && searched.zeroChannels?.[0]?.name === '규장각', '응답 없음과 0건을 이름과 함께 구분해 돌려준다', '응답 없음/0건 구분 이상');
check(/더 보려면 limit/.test(searched.note || ''), '잘린 결과를 note로 알린다', '결과 잘림 안내 없음');
const clamped = await searchAction.execute({ query: '유관순', limit: 99 }, {});
check(clamped.records.length === 9 && calls[calls.length - 1].url.includes('limit=12'), 'limit 상한(12)으로 깎아 서버에 넘긴다', `limit 처리 이상: ${calls[calls.length - 1]?.url}`);
stubFetch({ ok: false, error: '통합검색이 응답하지 않았습니다: MCP HTTP 504' }, { status: 502 });
const failed = await searchAction.execute({ query: '유관순' }, {});
check(failed.ok === false && /504/.test(failed.reason), '기관 장애는 0건이 아니라 실패로 돌아온다', `실패 처리 이상: ${JSON.stringify(failed)}`);
globalThis.fetch = async () => { throw new Error('network down'); };
const thrown = await searchAction.execute({ query: '유관순' }, {});
check(thrown.ok === false && /network down/.test(thrown.reason), '연결 실패도 throw가 아니라 거절로 돌려준다(unknown 오판 방지)', `연결 실패 처리 이상: ${JSON.stringify(thrown)}`);

// 페이지 밖(브리지 프레임·테스트)에서는 쓰기가 명확히 거절돼야 한다.
stubFetch(SEARCH_FIXTURE);
const showWithoutPage = await registered.find((d) => d.name === 'show_results').execute({ query: '유관순' }, {});
check(showWithoutPage.ok === false && /results panel/.test(showWithoutPage.reason), '결과판이 없는 곳에서는 보여주기를 거절', `보여주기 거절 이상: ${JSON.stringify(showWithoutPage)}`);
const basketWithoutPage = await registered.find((d) => d.name === 'add_to_basket').execute({ record: 1 }, {});
check(basketWithoutPage.ok === false && /basket/.test(basketWithoutPage.reason), '바구니가 없는 곳에서는 담기를 거절', `담기 거절 이상: ${JSON.stringify(basketWithoutPage)}`);

// 페이지가 있으면 바구니는 페이지의 함수가 한다(같은 규칙).
globalThis.window = { __kaAgentic: {
  getState: () => ({ basket: [], basketCount: 0, lastSearch: null }),
  addToBasket: (record) => ({ ok: true, count: 1, saved: record.title }),
  rememberSearch: () => {},
} };
const basket = await registered.find((d) => d.name === 'add_to_basket').execute({ record: 1 }, {});
check(basket.ok === true && basket.saved === '기록 1', '바구니 담기는 페이지 함수로 넘어간다', `바구니 위임 이상: ${JSON.stringify(basket)}`);
const basketBad = await registered.find((d) => d.name === 'add_to_basket').execute({ record: 99 }, {});
check(basketBad.ok === false && /1 to 9/.test(basketBad.reason), '없는 번호는 가능한 번호를 알려 주며 거절', `번호 거절 이상: ${JSON.stringify(basketBad)}`);
const stateAction = registered.find((d) => d.name === 'get_archive_state');
stubFetch({ ok: true, service: 'KOREA ARCHIVE 통합검색', channels: { total: 43 }, today: { date: '2026-12-07' } });
const state = await stateAction.execute({}, {});
check(state.ok === true && state.this_visit && state.channels.total === 43, '상태 읽기가 등록부와 이 방문 상태를 함께 준다', `상태 읽기 이상: ${JSON.stringify(state).slice(0, 160)}`);
const rightsEmpty = await registered.find((d) => d.name === 'check_reuse_rights').execute({ title: ' ' }, {});
check(rightsEmpty.ok === false && rightsEmpty.field === 'title', '권리 확인은 제목 없이 거절', '권리 확인 제목 검사 이상');
stubFetch({ ok: true, grade: 'A', text: 'Class: A — 이용 제한 없음' });
const rights = await registered.find((d) => d.name === 'check_reuse_rights').execute({ title: '유관순 판결문', institution: '국가기록원' }, {});
check(rights.ok === true && rights.grade === 'A', '권리 확인이 등급을 돌려준다', `권리 확인 이상: ${JSON.stringify(rights)}`);
delete globalThis.window;
globalThis.fetch = realFetch;

// ── 5. MCP 브리지 — JSON-RPC 계약 ─────────────────────────────────────────────
const bridgeModuleTarget = copyAsModule('lib/agentic_mcp.js', 'agentic_mcp.mjs');
fs.copyFileSync(path.join(ROOT, 'lib/mcp_client.js'), path.join(TMP, 'mcp_client.js'));
const bridge = await import(bridgeModuleTarget);
const deps = {
  listTools: async () => ([
    { name: 'cross_search', description: 'search', inputSchema: { type: 'object', properties: { query: { type: 'string' } } } },
    { name: 'judge_rights', description: 'rights', inputSchema: { type: 'object', properties: {} } },
    { name: 'scrape_plan', description: 'not shared', inputSchema: { type: 'object', properties: {} } },
  ]),
  callTool: async (name, args) => (name === 'boom' ? Promise.reject(new Error('upstream 500')) : `result for ${name} ${JSON.stringify(args)}`.repeat(600)),
};
const init = await bridge.handleRpc({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }, deps);
check(init.result?.protocolVersion === bridge.PROTOCOL_VERSION && init.result?.serverInfo?.name.includes('bridge'), `initialize — ${init.result?.serverInfo?.name} · ${init.result?.protocolVersion}`, 'initialize 응답 이상');
check((await bridge.handleRpc({ jsonrpc: '2.0', method: 'notifications/initialized' }, deps)) === null, '알림에는 본문을 돌려주지 않는다(202)', '알림에 응답 본문을 만듦');
const listed = await bridge.handleRpc({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, deps);
const listedNames = listed.result.tools.map((t) => t.name);
check(listedNames.join(',') === 'cross_search,judge_rights', `tools/list가 화이트리스트만 내준다: ${listedNames.join(',')}`, `tools/list 필터 이상: ${listedNames.join(',')}`);
check(listed.result.tools[0].inputSchema.properties.query.type === 'string', '도구 스키마는 MCP 서버 것을 그대로 옮긴다', '스키마 누락');
const fallback = await bridge.handleRpc({ jsonrpc: '2.0', id: 3, method: 'tools/list' }, { listTools: async () => { throw new Error('down'); }, callTool: deps.callTool });
check(fallback.result.tools.length >= 2 && /failed/.test(fallback.result.note || ''), '서버가 목록을 못 주면 최소 목록 + 이유', '목록 실패 시 빈 목록');
const denied = await bridge.handleRpc({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'scrape_plan', arguments: {} } }, deps);
check(denied.error?.code === -32602, '공유하지 않은 도구 호출은 -32602로 거절', `미공유 도구 처리 이상: ${JSON.stringify(denied).slice(0, 120)}`);
const called = await bridge.handleRpc({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'cross_search', arguments: { query: '유관순' } } }, deps);
const calledText = called.result.content[0].text;
check(called.result.isError === false && calledText.length <= bridge.MAX_RESULT_CHARS + 200 && /characters omitted/.test(calledText), `tools/call 결과를 ${bridge.MAX_RESULT_CHARS}자로 자른다(${calledText.length}자)`, '결과 상한 이상');
const boom = await bridge.handleRpc({ jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'cross_search', arguments: {} } }, { listTools: deps.listTools, callTool: async () => { throw new Error('upstream 500'); } });
check(boom.result.isError === true && /upstream 500/.test(boom.result.content[0].text), '도구 실패를 성공으로 돌려주지 않는다(fail closed)', '도구 실패 처리 이상');
check((await bridge.handleRpc({ jsonrpc: '2.0', id: 7, method: 'nope' }, deps)).error?.code === -32601, '모르는 메서드는 -32601', '모르는 메서드 처리 이상');
check(bridge.CORS_HEADERS['Access-Control-Allow-Origin'] === '*', '브리지 응답은 CORS를 허용한다', 'CORS 헤더 없음');  // nextsast:ignore ULTRA-FW-002 — 시험 단정문 — 브리지 응답 CORS 허용 확인
check(bridge.SHARED_TOOLS.every((t) => !/delete|write|send|order/i.test(t)), '브리지 공유 도구는 읽기뿐', '브리지에 쓰기 성격 도구가 섞임');

// 라우트가 그 모듈을 쓰고, OPTIONS/POST/GET을 갖추는지
const mcpRoute = src('app/api/agentic/mcp/route.js');
check(/export async function POST/.test(mcpRoute) && /export async function OPTIONS/.test(mcpRoute) && /CORS_HEADERS/.test(mcpRoute), 'MCP 라우트가 POST·OPTIONS에 CORS를 붙인다', 'MCP 라우트 구성 이상');

// ── 6. 화면과 호스팅 설정 ─────────────────────────────────────────────────────
const page = src('app/agentic-web/page.jsx');
check((page.match(/<h1/g) || []).length === 1, '에이전트 페이지에 h1이 정확히 1개', `h1 개수: ${(page.match(/<h1/g) || []).length}`);
check(page.includes('id="agent-app"') && page.includes('id="assistant-status"'), '페이지에 어시스턴트 마운트(#agent-app)·상태줄이 있다', '마운트 요소 누락');
for (const slot of ['header', 'chat', 'agents', 'settings']) {
  if (!page.includes(`data-ns-slot="${slot}"`)) bad(`마운트에 data-ns-slot="${slot}" 없음`);
}
if (!/data-ns-slot="settings"/.test(page)) bad('설정 슬롯 없음 — 설정이 대화 상자 안에 열린다');
else ok('마운트 슬롯 4종(header·chat·agents·settings)');
check(page.includes('id="ka-search-form"') && page.includes('id="ka-results"') && page.includes('id="ka-basket"'), '페이지 자체 검색·결과·바구니가 있다(어시스턴트 없이도 동작)', '직접 검색 패널 누락');
check(page.includes('/agentic-assistant.css'), '페이지가 어시스턴트 스타일시트를 불러온다', '스타일시트 링크 없음');

const nextConfig = src('next.config.mjs');
for (const artifact of ['/agent-manifest.json', '/archive_agent.network.json', '/links.json', '/agent-mcp.json', '/.well-known/nsdeploy.json', '/.well-known/nsdeploy-agent.json']) {
  if (!nextConfig.includes(`'${artifact}'`)) bad(`next.config.mjs에 ${artifact}의 CORS 항목 없음`);
}
if (!nextConfig.includes('Access-Control-Allow-Origin')) bad('next.config.mjs에 CORS 헤더 없음');
else ok('공개 규격 파일 6종에 CORS 헤더(로컬·배포 동일)');
check(nextConfig.includes("script-src blob:") && nextConfig.includes('sandbox-worker.js'), 'sandbox-worker.js에 CSP(default-src none)', '샌드박스 워커 CSP 없음');

// 배포 매니페스트는 비밀을 담지 않는다
const published = [src('public/agent-manifest.json'), src(`public/${networkName}.network.json`)].join('\n');
check(!/(sk-[A-Za-z0-9]{8,}|otk_|AIza[0-9A-Za-z_-]{10,}|Bearer\s)/.test(published), '공개 파일에 키·토큰이 없다', '공개 파일에 키로 보이는 문자열');

console.log(fail ? `\n✗ Open Agentic Web 계층 검증 실패 ${fail}건` : '\n✓ Open Agentic Web 계층 검증 통과 — 규격 파일·네트워크·도구·브리지 일치');
process.exit(fail ? 1 : 0);
