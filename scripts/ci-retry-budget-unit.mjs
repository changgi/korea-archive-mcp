#!/usr/bin/env node
// 채널 실패 분류·재시도 예산 단위 시험 — 오프라인(네트워크 없음).
// 2026-12-07: 한국사DB WAF 차단이 health에서 🔴로 세어져 매일 실패했고(이슈 #537), NARA 재시도가 교차검색
//   타임박스에 잘려 사유가 'timebox'로 덮이던 문제를 같은 뿌리(규칙이 코드마다 따로)에서 고쳤다.
//   이 시험이 그 규칙이 다시 갈라지지 않게 지킨다.
// 2026-12-18: 'Error: HTTP 429'(기관 호출 한도)가 failed(우리 회귀)로 떨어지던 분류 불일치를 transient로 맞췄다.
//   HTTP 5xx·파싱 오류는 여전히 failed — 429와 섞어 진짜 회귀를 숨기지 않는다.
import fs from 'fs';
import { BLOCKED_RX, TRANSIENT_RX, classifyChannelError, healthChannels, externalCause, TLS_CERT_RX } from '../lib/health_classify.js';
import { SOURCE_TIMEBOX_MS, SOURCE_RETRY_BUDGET_MS, MIN_ATTEMPT_MS, deadlineOf, remainingOf, canAfford, attemptTimeout } from '../lib/retry_budget.js';

let pass = 0, fail = 0;
const ok = (cond, label, extra = '') => { if (cond) { pass++; } else { fail++; console.error(`✗ ${label}${extra ? ` — ${extra}` : ''}`); } };

// ── 1. 실패 사유 분류 ──────────────────────────────────────────────
const blocked = [
  '⛔ 기관 WAF 차단 — 한국사DB가 이 서버의 자동 요청을 차단 중(200 에러페이지 · 기록 부재 아님)',
  'HTTP 403 — 접근 거부(서버 API 키·기관 정책 확인, 우회하지 않음)',
  'LoC 접근 차단(HTTP 403 — 이 서버 망에 기관 보안 확인, 우회하지 않음)',
  '미술관 3곳 일부 조회 실패(Met 접근 거부(HTTP 403 — 기관이 이 서버 망 요청을 거부, 우회하지 않음)) — 0건 단정 불가',
  '서버 응답 Forbidden',
];
for (const m of blocked) ok(classifyChannelError(m) === 'blocked', `차단으로 분류: ${m.slice(0, 40)}`, classifyChannelError(m));
const transient = [
  'timebox 12s — 일시 조회 불가: 응답 지연(기관 혼잡 또는 외부 기관 점검) · 0건 아님 · 잠시 후 재시도',
  '미국 NARA 일시 조회 불가 — 외부 기관 점검·과부하(TimeoutError: ...) · 0건 아님 · 잠시 후 재시도',
  '국가기록원 일시 조회 불가 — 응답 지연(교차검색 예산 10.5s 소진) · 0건 아님',
  'Error: HTTP 429',
  'HTTP 429 · 응답 28B',
  '미국 NARA 일시 조회 불가 — 외부 기관 점검·과부하(HTTP 429) · 0건 아님 · 잠시 후 재시도',
  'Commons API 오류: cirrussearch-too-busy-error',
];
for (const m of transient) ok(classifyChannelError(m) === 'transient', `일시 지연으로 분류: ${m.slice(0, 40)}`, classifyChannelError(m));
const failed = [
  '한국사DB 주요 DB 전부 응답 이상(총 건수 표기 없음)',
  '응답 구조 판독 불가(hits 없음 · 452B — 기관 API 개편 의심)',
  'NARA_API_KEY 미설정 — 0건이 아니라 조회 불가',
  '결과 판독 불가 · 표지 후보: 등록된 문서가 없습니다',
  'Error: HTTP 500',
  'Error: HTTP 502',
  'Error: HTTP 503',
  'Error: HTTP 504',
  'HTTP 4290',
  'NARA→IIIF 실패(NARA HTTP 500) — 공개 URL로 재시도',
];
for (const m of failed) ok(classifyChannelError(m) === 'failed', `회귀로 분류: ${m.slice(0, 40)}`, classifyChannelError(m));
ok(BLOCKED_RX.test('⛔ 기관 WAF 차단') && !BLOCKED_RX.test('한국사DB 주요 DB 전부 응답 이상'), 'WAF 차단이 차단 표지에 들어 있다');
ok(TRANSIENT_RX.test('timebox') && !TRANSIENT_RX.test('판독 불가'), '일시 지연 표지에 timebox가 들어 있다');
ok(TRANSIENT_RX.test('HTTP 429') && !TRANSIENT_RX.test('HTTP 4290'), '429 표지는 숫자 경계를 지킨다');
ok(classifyChannelError('Error: HTTP 429') === 'transient', 'HTTP 429는 transient — /api/channels/status의 일시 조회 불가 표지와 같다', classifyChannelError('Error: HTTP 429'));
ok(classifyChannelError('Commons API 오류: cirrussearch-too-busy-error') === 'transient', '위키미디어 CirrusSearch 과부하(too-busy)는 transient — 12-30 commons 실측', classifyChannelError('Commons API 오류: cirrussearch-too-busy-error'));
ok(classifyChannelError('Error: HTTP 503') === 'failed' && classifyChannelError('Error: HTTP 500') === 'failed', '일반 5xx는 회귀로 남는다 — 429와 섞지 않는다', classifyChannelError('Error: HTTP 503'));
// 2027-01-01 실패(이슈 #552) — 외부 503·TLS 인증서 만료 안내도 현행 판정(failed)은 그대로다. 원인만 갈라 표시한다.
ok(classifyChannelError('독립기념관 검색 서버 장애(HTTP 503) — 0건 아님') === 'failed', 'i815 외부 503 안내도 failed 유지(정책 변경 아님)', classifyChannelError('독립기념관 검색 서버 장애(HTTP 503) — 0건 아님'));
ok(classifyChannelError('NDL 검색 서버 장애(HTTP 503) — 0건 아님') === 'failed', 'ndl 외부 503 안내도 failed 유지', classifyChannelError('NDL 검색 서버 장애(HTTP 503) — 0건 아님'));
ok(classifyChannelError('규장각 TLS 인증서 오류(CERT_HAS_EXPIRED) — 기관 서버 인증서 갱신·설정 대기 · 우회하지 않음 · 0건 아님') === 'failed', 'kyudb TLS 인증서 만료 안내도 failed 유지', classifyChannelError('규장각 TLS 인증서 오류(CERT_HAS_EXPIRED) — 우회하지 않음 · 0건 아님'));
ok(externalCause('Error: HTTP 503') === 'http-5xx' && externalCause('Error: HTTP 429') === '' && externalCause('응답 구조 판독 불가') === '' && externalCause('TypeError: fetch failed (CERT_HAS_EXPIRED)') === 'tls-cert', '외부 장애 원인 구분(5xx·TLS)은 failed 판정과 별개', externalCause('Error: HTTP 503'));
ok(TLS_CERT_RX.test('TypeError: fetch failed (CERT_HAS_EXPIRED)'), 'TLS 인증서 만료 표지를 읽는다');

// ── 2. health 텍스트 파싱 — 채널 줄만 센다 ─────────────────────────
const sample = [
  '42채널 헬스체크 (골든 질의 실측):',
  '🟢 nara: 3건 · 2404ms (질의 \'Korea\')',
  '⛔ nedb: ⛔ 기관 WAF 차단 — 한국사DB가 이 서버의 자동 요청을 차단 중 · 1895ms',
  '🔴 archives: 국가기록원 일시 조회 불가 — 외부 기관 점검(코드 04) · 0건 아님 · 823ms',
  '',
  '자동 파이프라인 신선도:',
  '🔴 연구원 연구DB 색인(nrich-harvest, 주 1회): 2026-11-01 (30일 전, 기준 9일)',
  '※ 🟡=연결 정상이나 0건',
].join('\n');
const ch = healthChannels(sample);
ok(ch.nedb && ch.nedb.icon === '⛔', 'WAF 차단 채널은 ⛔로 읽는다');
ok(!('연구원' in ch) && Object.keys(ch).length === 3, '파이프라인 신선도 줄은 채널로 세지 않는다', Object.keys(ch).join(','));

// ── 3. 재시도 예산 — 타임박스 안에서 채널이 제 사유로 실패해야 한다 ──
ok(SOURCE_RETRY_BUDGET_MS < SOURCE_TIMEBOX_MS, '재시도 예산은 타임박스보다 짧다');
const dl = deadlineOf(SOURCE_RETRY_BUDGET_MS, 1000);
ok(remainingOf(dl, 1000) === SOURCE_RETRY_BUDGET_MS, '시작 시 남은 예산 = 예산 전체');
ok(canAfford(dl, 2000, 1000), '예산이 넉넉하면 재시도한다');
ok(!canAfford(dl, 2000, 1000 + SOURCE_RETRY_BUDGET_MS - 1500), '예산이 모자라면 재시도하지 않는다');
ok(remainingOf(dl, 1000 + SOURCE_RETRY_BUDGET_MS + 5000) === 0, '지난 뒤 남은 예산은 0(음수 아님)');
ok(attemptTimeout(dl, 6000, 1000) === 6000, '예산이 남으면 요청 상한은 원래 값');
ok(attemptTimeout(dl, 6000, 1000 + SOURCE_RETRY_BUDGET_MS - 3000) === 3000, '예산이 줄면 요청 상한도 줄인다');
ok(attemptTimeout(dl, 6000, 1000 + SOURCE_RETRY_BUDGET_MS) === MIN_ATTEMPT_MS, '예산이 없어도 시도 하한은 지킨다');

// ── 4. 코드가 이 규칙을 실제로 쓰는가(드리프트 방지) ──────────────────
const route = fs.readFileSync(new URL('../app/api/[transport]/route.js', import.meta.url), 'utf8');
const classifySrc = fs.readFileSync(new URL('../lib/health_classify.js', import.meta.url), 'utf8');
ok(/CERT_HAS_EXPIRED/.test(classifySrc) && /TLS_CERT_RX/.test(route), 'route.js가 TLS 인증서 만료 표지(lib)를 실제로 쓴다');
ok(!/rejectUnauthorized\s*:\s*false|\bverify\s*=\s*False|NODE_TLS_REJECT_UNAUTHORIZED\s*=\s*['"]?0/.test(route + classifySrc), 'TLS 검증 우회(verify=False·rejectUnauthorized:false)가 없다');
ok(/const cert = \(one\.match\(TLS_CERT_RX\)/.test(route) && /규장각 TLS 인증서 오류/.test(route), 'kyudb는 인증서 만료를 원인 이름으로 적는다');
ok(/NDL 검색 서버 장애/.test(route) && /독립기념관 검색 서버 장애/.test(route), 'ndl·i815는 외부 5xx를 채널 이름과 0건 아님으로 적는다');
ok(!/^const BLOCKED_RX =/m.test(route), 'route.js가 차단 표지를 따로 정의하지 않는다(lib에서 가져온다)');
ok(/classifyChannelError\(m\)/.test(route), 'source_profile(health)가 공용 분류기를 쓴다');
// 2026-12-10 09:50Z: 헬스 probe가 채널 하나에 끌려 Vercel 함수 상한(60s)까지 가서 결과 없는 응답이 왔고 CI가 KeyError로 죽었다.
//   42채널을 동시에 두드리는 헬스도 채널마다 제 예산을 가져야 한 채널이 전체 응답을 끌고 가지 않는다.
const healthBudget = route.match(/const HEALTH_CH_BUDGET_MS = (\d+);/);
ok(healthBudget !== null, '헬스체크 채널 예산 상수가 있다(HEALTH_CH_BUDGET_MS)');
ok(healthBudget !== null && Number(healthBudget[1]) > 0 && Number(healthBudget[1]) < 60000,
  '헬스 채널 예산은 함수 상한(60s)보다 짧다', healthBudget && healthBudget[1]);
ok(/Promise\.race\(\[COLLECT\[k\]\(GOLD\[k\], 3\), sleep\(HEALTH_CH_BUDGET_MS\)/.test(route),
  'source_profile(health)가 채널 수집을 예산과 경주시킨다(한 채널이 응답 전체를 끌지 않게)');
ok(/deadlineOf\(SOURCE_RETRY_BUDGET_MS\)/.test(route), 'NARA·artmus가 예산 시계를 쓴다');
ok((route.match(/attemptTimeout\(/g) || []).length >= 2, '요청 상한을 예산에서 계산한다(NARA·artmus)');
ok(/국가기록원 일시 조회 불가 — 응답 지연\(교차검색 예산/.test(route), '국가기록원 지연도 제 사유로 실패한다');
// 2026-12-18: 429는 두 표면(도구 출력·현황판)이 같은 transient 표지를 쓴다 — NARA 4곳(검색·인접·IIIF·권리판정).
const nara429 = (route.match(/미국 NARA 일시 조회 불가 — 외부 기관 점검·과부하\(HTTP 429\)/g) || []).length;
ok(nara429 >= 4, 'NARA 429 출력이 4곳 모두 현황판과 같은 일시 조회 불가 표지를 쓴다', nara429);
ok(/const why = \/HTTP 5\\d\\d\|timeout/.test(route) && !/응답 지연·5xx/.test(route), 'NARA 5xx 안내는 일시 지연 표지를 쓰지 않는다(429와 구분)');
// WAF 차단 문구에는 반드시 갈 곳(대체 경로·원문 주소)을 붙인다 — 차단만 알리고 끝내면 사용자가 다음 단계를 모른다.
//   2026-12-07 골든 nedb-item-body-retry가 '차단 폴백 표지 없음' 경고를 냈다(쿨다운 문구에 주소가 없었다).
const wafLines = route.split('\n').filter((l) => l.includes('WAF_MARK') && !/^import|: WAF_MARK|WAF_MARK \}/.test(l.trim()));
const noExit = wafLines.filter((l) => !/wafSummary\(|대체 경로|원문에서 재확인|오늘 조회한 결과가 아닙니다/.test(l));
ok(wafLines.length >= 2 && noExit.length === 0, 'WAF 차단 문구마다 대체 경로가 붙어 있다', noExit.map((l) => l.trim().slice(0, 60)).join(' / '));

console.log(`채널 분류·재시도 예산 시험 — ${pass}항목 통과${fail ? ` · ${fail}항목 실패` : ''}`);
process.exit(fail ? 1 : 0);
