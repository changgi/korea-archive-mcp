#!/usr/bin/env node
// MCP 풀스펙 실측 — initialize → tools/list → prompts/list·get → resources/list·read.
// 사용:
//   로컬: npx next build && (npx next start -p 3999 &) ; node scripts/mcp-spec-test.mjs http://127.0.0.1:3999
//   운영: node scripts/mcp-spec-test.mjs https://korea.archives.ai.kr        (배포 후 확인)
//   + 도구 실호출: node scripts/mcp-spec-test.mjs https://korea.archives.ai.kr --health
// 실패 시 exit 1. 자동 검사 트래픽은 X-KA-Probe 로 표시해 원장 적재에서 제외한다.
const BASE = (process.argv[2] || process.env.BASE || 'http://127.0.0.1:3999').replace(/\/$/, '');
const WITH_HEALTH = process.argv.includes('--health');
const H = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'X-KA-Probe': 'spec' };

const PROBLEMS = [];
const bad = (m) => { PROBLEMS.push(m); console.error('✗', m); };
const ok = (m) => console.log('✓', m);
let id = 0, sid = null;

const parse = (t) => {
  const data = String(t).split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim());
  for (const p of (data.length ? data : [String(t).trim()])) { try { return JSON.parse(p); } catch { /* not json */ } }
  return null;
};
const rpc = async (method, params) => {
  const r = await fetch(`${BASE}/api/mcp`, {
    method: 'POST',
    headers: sid ? { ...H, 'mcp-session-id': sid } : H,
    body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }),
  });
  if (!sid) sid = r.headers.get('mcp-session-id');
  const body = await r.text();
  return { status: r.status, json: parse(body), body };
};

const EXPECT_PROMPTS = ['full-package', 'changgi-help', 'cross-archive-investigation', 'multi-archive-compare', 'source-of-record-check', 'citation-digest'];
const EXPECT_RESOURCES = ['ka://channels', 'ka://tools/index', 'ka://guide/cross-search'];
const ARGS = {
  'full-package': { topic: '장진호 전투' },
  'changgi-help': {},
  'cross-archive-investigation': { topic: '장진호 전투', period: '1950-1953', focus: 'all' },
  'multi-archive-compare': { subject: '대한민국 정부 수립식', lens: 'photo' },
  'source-of-record-check': { record: 'NAID 22344', concern: 'loss' },
  'citation-digest': { topic: '장진호 전투', audience: 'paper' },
};

const init = await rpc('initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'ka-spec-test', version: '1.0' } });
init.status === 200 && init.json?.result ? ok(`initialize — ${init.json.result.serverInfo?.name || '?'} ${init.json.result.serverInfo?.version || ''}`) : bad(`initialize 실패 HTTP ${init.status}: ${init.body.slice(0, 200)}`);
const caps = init.json?.result?.capabilities || {};
caps.prompts ? ok('capabilities.prompts 선언') : bad('capabilities.prompts 없음 — 클라이언트가 prompts/list를 부르지 않는다');
caps.resources ? ok('capabilities.resources 선언') : bad('capabilities.resources 없음 — 클라이언트가 resources/list를 부르지 않는다');

const tl = await rpc('tools/list', {});
const tools = tl.json?.result?.tools || [];
tools.length === 20 ? ok(`tools/list ${tools.length}종`) : bad(`tools/list ${tools.length}종 ≠ 20`);
const noAnn = tools.filter((t) => !t.annotations || t.annotations.readOnlyHint !== true).map((t) => t.name);
noAnn.length ? bad(`annotations(readOnlyHint) 없는 도구: ${noAnn.join(',')}`) : ok('전 도구 annotations(readOnlyHint) 확인');

const pl = await rpc('prompts/list', {});
const prompts = pl.json?.result?.prompts || [];
pl.status === 200 ? ok(`prompts/list ${prompts.length}종 — ${prompts.map((p) => p.name).join(', ')}`) : bad(`prompts/list 실패 HTTP ${pl.status}`);
for (const n of EXPECT_PROMPTS) {
  const p = prompts.find((x) => x.name === n);
  if (!p) { bad(`프롬프트 누락: ${n}`); continue; }
  if (!p.description) bad(`프롬프트 ${n} description 없음`);
  for (const a of (p.arguments || [])) if (!a.description && a.required) bad(`프롬프트 ${n} 인자 ${a.name} 설명 없음`);
}
for (const n of EXPECT_PROMPTS) {
  const r = await rpc('prompts/get', { name: n, arguments: ARGS[n] || { topic: '장진호' } });
  const msg = r.json?.result?.messages?.[0];
  const txt = msg?.content?.text || '';
  if (r.status !== 200 || !txt) bad(`prompts/get ${n} 실패: ${r.json?.error ? JSON.stringify(r.json.error) : `HTTP ${r.status}`}`);
  else ok(`prompts/get ${n} — ${msg.role} ${[...txt].length}자`);
}

const rl = await rpc('resources/list', {});
const resources = rl.json?.result?.resources || [];
rl.status === 200 ? ok(`resources/list ${resources.length}종 — ${resources.map((x) => `${x.name}(${x.uri})`).join(', ')}`) : bad(`resources/list 실패 HTTP ${rl.status}`);
for (const u of EXPECT_RESOURCES) if (!resources.some((x) => x.uri === u)) bad(`리소스 누락: ${u}`);
const rt = await rpc('resources/templates/list', {});
rt.status === 200 ? ok(`resources/templates/list ${(rt.json?.result?.resourceTemplates || []).length}종`) : bad(`resources/templates/list 실패 HTTP ${rt.status}`);
for (const u of EXPECT_RESOURCES) {
  const r = await rpc('resources/read', { uri: u });
  const c = r.json?.result?.contents?.[0];
  const txt = c?.text || '';
  if (r.status !== 200 || !txt) bad(`resources/read ${u} 실패: ${r.json?.error ? JSON.stringify(r.json.error) : `HTTP ${r.status}`}`);
  else ok(`resources/read ${u} — ${c.mimeType} ${[...txt].length}자 (uri ${c.uri})`);
  if (u === 'ka://channels' && txt) {
    if (!/\d+채널/.test(txt)) bad('ka://channels 에 채널 수 없음');
    if (!/키 상태/.test(txt)) bad('ka://channels 에 키 상태 절 없음');
    const n = Number((txt.match(/(\d+)채널 =/) || [])[1] || 0);
    n >= 40 ? ok(`ka://channels — ${n}채널 집계`) : bad(`ka://channels 채널 수 이상: ${n}`);
  }
  if (u === 'ka://guide/cross-search' && txt) {
    for (const k of ['0건은 부재가 아니다', '24KB', '403']) if (!txt.includes(k)) bad(`가이드에 '${k}' 대응 없음`);
  }
}

if (WITH_HEALTH) {
  const t0 = Date.now();
  const r = await rpc('tools/call', { name: 'source_profile', arguments: { institution: 'health' } });
  const txt = r.json?.result?.content?.map((c) => c.text || '').join('\n') || '';
  const r1 = /(\d+)채널 헬스체크/.exec(txt);
  r.status === 200 && r1 ? ok(`source_profile(health) — ${r1[1]}채널, ${txt.length}자, ${((Date.now() - t0) / 1000).toFixed(1)}s`) : bad(`source_profile(health) 실패 HTTP ${r.status}: ${txt.slice(0, 200)}`);
  const rows = (txt.match(/[\u{1F7E2}\u{1F7E1}\u{1F534}\u26D4]/gu) || []).length;
  ok(`헬스 상태 표시 ${rows}개(🟢🟡🔴⛔)`);
}

if (sid) await fetch(`${BASE}/api/mcp`, { method: 'DELETE', headers: { ...H, 'mcp-session-id': sid } }).catch(() => {});  // nextsast:ignore KR-GOV-KISA-4-03-EXCEPT-001 — 시험 정리 DELETE 실패 무시
console.log(`\n${PROBLEMS.length ? `실패 ${PROBLEMS.length}건` : '전부 통과'} — ${BASE}`);
process.exit(PROBLEMS.length ? 1 : 0);
