#!/usr/bin/env node
// 공개 MCP 보호(레이트리밋) 단위 시험 — 오프라인(네트워크·KV 없음).
// 2026-12-07 감사 K-2: 인증 없는 공개 엔드포인트인데 cross_search 1회가 43개 기관으로 팬아웃한다.
//   상한이 ① 정상 발굴을 막지 않고 ② 자동 점검은 따로 세며 ③ 저장소가 죽으면 통과(fail-open)시키는지 본다.
import { RL, clientIp, costOf, checkRate } from '../lib/ratelimit.js';

let pass = 0, fail = 0;
const ok = (cond, label, extra = '') => { if (cond) pass++; else { fail++; console.error(`✗ ${label}${extra ? ` — ${extra}` : ''}`); } };
const req = (headers = {}) => ({ headers: new Headers(headers) });

// ── 1. IP 추출 — Vercel은 x-forwarded-for 첫 값 ─────────────────────
ok(clientIp(req({ 'x-forwarded-for': '203.0.113.7, 10.0.0.1' })) === '203.0.113.7', '여러 홉이면 첫 값이 클라이언트');
ok(clientIp(req({ 'x-vercel-forwarded-for': '192.0.2.5', 'x-forwarded-for': '10.0.0.9' })) === '192.0.2.5', 'Vercel 자신의 시야(x-vercel-forwarded-for)를 먼저 본다(앞단 프록시가 XFF를 덮어도 흔들리지 않게)');
ok(clientIp(req({ 'x-real-ip': '198.51.100.2' })) === '198.51.100.2', 'x-real-ip 폴백');
ok(clientIp(req({})) === '', 'IP 없음(로컬·내부)은 빈 값 — 제한하지 않는 근거');
ok(clientIp(req({ 'x-forwarded-for': 'x'.repeat(80) })) === '', '비정상으로 긴 IP는 무시');

// ── 2. 요청 무게 — 43채널 팬아웃은 3회로 ───────────────────────────
const call = (name, args) => JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } });
ok(costOf(call('cross_search', {})) === RL.heavyCost, 'cross_search 기본(all) = 무게 3');
ok(costOf(call('cross_search', { sources: 'all' })) === RL.heavyCost, 'sources=all = 무게 3');
ok(costOf(call('cross_search', { sources: Array.from({ length: 25 }, (_, i) => `s${i}`).join(',') })) === RL.heavyCost, '25개 기관 = 무게 3');
ok(costOf(call('cross_search', { sources: 'tna,ia,europeana' })) === 1, '3개 기관 = 무게 1(가벼운 조회는 그대로)');
ok(costOf(call('europeana_search', { query: 'Corea' })) === 1, '다른 도구 = 무게 1');
ok(costOf('not json') === 1 && costOf('') === 1, '본문을 못 읽으면 무게 1(차단보다 통과)');

// ── 3. 상한 — 같은 IP·같은 창에서 limit까지만 ──────────────────────
const T0 = 1_800_000_000_000; // 고정 시각(창 경계 아님)
const base = { ip: '203.0.113.7', now: T0, conf: null }; // conf=null → 메모리 저장소(오프라인)
let allowed = 0;
for (let i = 0; i < RL.limit + 1; i++) { const r = await checkRate({ ...base }); if (r.ok) allowed++; else allowed = allowed; }
ok(allowed === RL.limit, `${RL.limit}회까지 허용`, `허용 ${allowed}`);
const over = await checkRate({ ...base });
ok(!over.ok && over.retryAfter >= 1 && over.limit === RL.limit, '상한 초과는 429 근거(재시도 초·상한)를 돌려준다');

// 다른 IP는 따로 센다
const other = await checkRate({ ...base, ip: '198.51.100.2' });
ok(other.ok, '다른 IP는 영향 없음');

// 창이 바뀌면 다시 센다
const nextWin = await checkRate({ ...base, now: T0 + RL.windowSec * 1000 });
ok(nextWin.ok, '다음 창에서는 다시 허용');

// 무거운 호출은 3회로 세어진다 — 20회면 상한(60)에 닿는다
let heavyOk = 0;
for (let i = 0; i < 25; i++) { const r = await checkRate({ ip: '203.0.113.99', cost: RL.heavyCost, now: T0, conf: null }); if (r.ok) heavyOk++; }
ok(heavyOk === Math.floor(RL.limit / RL.heavyCost), `무거운 호출 ${Math.floor(RL.limit / RL.heavyCost)}회에서 상한`, `허용 ${heavyOk}`);

// ── 4. 자동 점검(X-KA-Probe) — 상한이 더 높되 무제한은 아니다 ───────
let probeOk = 0;
for (let i = 0; i < RL.probeLimit + 1; i++) { const r = await checkRate({ ip: '203.0.113.55', probe: true, now: T0, conf: null }); if (r.ok) probeOk++; }
ok(probeOk === RL.probeLimit && RL.probeLimit > RL.limit, `${RL.probeLimit}회까지 허용(일반보다 높고 무제한 아님)`, `허용 ${probeOk}`);
ok((await checkRate({ ip: '203.0.113.55', probe: true, now: T0, conf: null })).ok === false, '점검 표시도 상한을 넘으면 막힌다');

// ── 5. 저장소 장애 — 통과가 아니라 인스턴스 메모리로 계속 센다 ─────
const dead = { url: 'http://127.0.0.1:9', token: 'x' }; // 연결 거부 → fetch 실패
const fo = await checkRate({ ip: '203.0.113.9', now: T0, conf: dead });
ok(fo.ok && fo.via === 'memo', 'KV 장애 시 메모리로 계속 센다(검색을 막지 않는다)', JSON.stringify(fo));

// IP가 없으면 제한 대상 아님
ok((await checkRate({ ip: '', now: T0, conf: null })).ok, 'IP 없으면 통과(내부 호출)');

console.log(`레이트리밋 단위 시험 — ${pass}건 통과${fail ? ` · ${fail}건 실패` : ''}`);
process.exit(fail ? 1 : 0);
