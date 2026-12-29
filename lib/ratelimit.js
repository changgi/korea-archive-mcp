// 공개 MCP 보호 — IP별 요청 상한(v5.6, 2026-12-07 감사 K-2).
// 배경: app/api/[transport]는 인증 없는 공개 엔드포인트인데 cross_search 한 번이 최대 43개 기관으로 팬아웃하고
//   기관별 재시도(429/5xx 백오프)까지 한다. 한 클라이언트가 기관들을 잠그면 제품 전체가 '응답 없음'이 된다.
// 원칙
//   ① 정상 발굴은 막지 않는다 — 상한은 '분당 60회'(초당 1회 평균)이고, 기관 동시 조회(cross_search sources≥20)만 3회로 센다.
//   ② 저장소가 죽어도 막지 않는다 — 인스턴스 메모리로 계속 센다(통과 아님). 레이트리밋 장치의 고장이 검색 고장이 되면 안 된다.
//   ③ 자동 점검(X-KA-Probe: golden·health·ledger·spec…)은 자체 표시로 더 높은 상한(400회)을 쓴다. 무제한은 아니다 —
//      표시만으로 무한 통과하면 보호가 아니다(표시는 인증이 아니라 우리 자동화의 정직한 자기 신고다).
// 저장소: Upstash(ledger와 같은 KV)가 설정되면 전역 카운터, 없으면 인스턴스 메모리(서버리스 인스턴스별 상한).
//   IP는 sha256 앞 16자만 키에 쓴다(원문 IP를 저장소에 남기지 않는다).
import { createHash } from 'node:crypto';
import { ledgerConf } from './ledger.js';

const envInt = (name, d) => { const n = Number(process.env[name]); return Number.isFinite(n) && n > 0 ? Math.floor(n) : d; };
export const RL = {
  windowSec: Math.max(10, envInt('KA_RATE_WINDOW_SEC', 60)),
  limit: envInt('KA_RATE_LIMIT', 60),
  probeLimit: envInt('KA_RATE_PROBE_LIMIT', 400),
  heavyCost: 3, // 43채널 팬아웃 1회의 무게
  heavySources: 20,
  maxClients: 5000,
};

const memo = new Map(); // key → 시도 횟수(이 창)
const ipKey = (ip) => createHash('sha256').update(String(ip)).digest('hex').slice(0, 16);

// 요청자 IP — Vercel은 클라이언트가 보낸 X-Forwarded-For를 덮어써 위조를 막는다(문서: overwrite to prevent IP spoofing).
//   앞에 프록시(CDN)를 두면 x-forwarded-for가 그 프록시 값으로 바뀔 수 있어 Vercel 자신의 시야인 x-vercel-forwarded-for를 먼저 본다.
//   없으면 제한하지 않는다(로컬·내부 호출 — 제한 장치가 없는 환경에서 전부 막는 것보다 낫다).
export function clientIp(req) {
  const h = req.headers;
  const raw = String(h.get('x-vercel-forwarded-for') || h.get('x-forwarded-for') || h.get('x-real-ip') || '').split(',')[0].trim();
  return raw && raw.length <= 64 ? raw : '';
}

// 요청 무게 — tools/call cross_search가 20개 이상 기관(또는 all)을 동시에 부르면 heavyCost. 그 밖에는 1.
export function costOf(body) {
  try {
    const j = JSON.parse(body);
    if (!j || j.method !== 'tools/call') return 1;
    const p = j.params || {};
    if (p.name !== 'cross_search') return 1;
    const s = String((p.arguments || {}).sources == null ? 'all' : (p.arguments || {}).sources).trim().toLowerCase();
    const n = s === 'all' ? 99 : s.split(',').filter(Boolean).length;
    return n >= RL.heavySources ? RL.heavyCost : 1;
  } catch { return 1; }
}

// 본문은 무게 계산에만 쓴다 — 큰 본문은 읽지 않는다(비용·지연 방지).
export async function bodyForCost(req) {
  const cl = Number(req.headers.get('content-length') || 0);
  if (cl > 65536) return '';
  try { return await req.clone().text(); } catch { return ''; }
}

async function kvCmd(c, body) {
  const r = await fetch(c.url, { method: 'POST', headers: { Authorization: `Bearer ${c.token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(600) });
  if (!r.ok) throw new Error('rl HTTP ' + r.status);
  const j = await r.json();
  const n = Number(j && j.result);
  if (!Number.isFinite(n)) throw new Error('rl 결과 판독 불가');
  return n;
}

function memoBump(key, cost, cap, ms) {
  const w = Math.floor(ms / (RL.windowSec * 1000));
  if (memo.size > RL.maxClients) { // 오래된 창부터 버린다(무한 증가 방지)
    for (const k of memo.keys()) { if (!k.endsWith(`|${w}`)) memo.delete(k); if (memo.size <= RL.maxClients * 0.8) break; }
    while (memo.size > RL.maxClients) memo.delete(memo.keys().next().value);
  }
  const n = (memo.get(key) || 0) + cost;
  memo.set(key, n);
  return { n, cap };
}

// 결과: { ok, limit, remaining, retryAfter } — fail-open이면 ok=true, skipped 이유를 남긴다.
export async function checkRate({ ip, cost = 1, probe = false, now = Date.now(), conf } = {}) {
  if (!ip) return { ok: true, skipped: 'no-ip', limit: 0, remaining: 0, retryAfter: 0 };
  const cap = probe ? RL.probeLimit : RL.limit;
  const w = Math.floor(now / (RL.windowSec * 1000));
  const key = `ka:rl:${ipKey(ip)}:${probe ? 'p' : 'u'}:${w}`;
  let n = 0, via = 'memo';
  const c = conf === undefined ? ledgerConf() : conf;
  if (c) {
    try { n = await kvCmd(c, ['INCRBY', key, String(cost)]); via = 'kv';
      kvCmd(c, ['EXPIRE', key, String(RL.windowSec * 2)]).catch(() => {}); // 창 만료(실패해도 다음 창은 새 키)  // nextsast:ignore KR-GOV-KISA-4-03-EXCEPT-001 — EXPIRE 실패는 의도적으로 무시(다음 창은 새 키)
    } catch { n = 0; via = 'memo'; } // 저장소 장애 → 메모리로 계속 센다(무제한 통과 아님)
  }
  if (via === 'memo') n = memoBump(key, cost, cap, now).n;
  const retryAfter = Math.max(1, Math.ceil(((w + 1) * RL.windowSec * 1000 - now) / 1000));
  return { ok: n <= cap, n, via, limit: cap, remaining: Math.max(0, cap - n), retryAfter };
}
