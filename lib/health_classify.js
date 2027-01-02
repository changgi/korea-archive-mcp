// 채널 실패 사유의 '성질'을 가른다 — 서버(route.js·source_profile health)와 자동 감시(scripts/health_watchdog.py)가
// 같은 규칙을 쓰게 한 곳에 둔다. 세 가지를 섞으면 안 된다.
//
//   blocked    기관이 우리 요청을 거부(403·401·WAF 차단) — 접근 제한. 우회하지 않고 표시한다(고장 아님).
//   transient  기관이 잠깐 응답하지 못함(일시 조회 불가·타임박스·응답 지연·HTTP 429) — 시간이 지나면 풀릴 수 있다.
//   failed     그 밖 — 파서·구조 회귀, 우리 쪽 키·주소 문제, 일반 5xx. 이것만 '우리가 고칠 몫'으로 즉시 알린다.
//
// 2026-12-07 실측: 한국사DB(nedb)가 WAF 차단을 내자 health가 그것을 🔴(채널 실패)로 세어 매일 실패했다.
// 반면 같은 실패를 ⛔(접근 제한)로 표시하던 loc는 문제가 되지 않았다 — 표시 규칙이 두 곳에 따로 있었기 때문이다.
// 그래서 표지 정규식을 여기로 모으고, 감시 스크립트(health_watchdog.py)의 표지와 같은 문자열을 쓴다.
//
// 2026-12-18 정합화: 2026-12-15 실측에서 NARA가 HTTP 429를 돌려주자 nara_search 도구는 'Error: HTTP 429'만 냈고
// classifyChannelError 는 그것을 failed(우리 회귀)로 셌다. 같은 서버의 /api/channels/status 는 같은 실패를
// '일시 조회 불가 — 외부 기관 점검·과부하(HTTP 429)'로 적는다 — 두 표면의 판정을 맞춘다.
// HTTP 429(기관 호출 한도·과부하)만 transient 이고, HTTP 5xx·파싱 오류는 여전히 failed 다(진짜 버그를 숨기지 않는다).
// 2026-12-31: 위키미디어 CirrusSearch 과부하('cirrussearch-too-busy-error')도 transient 표지로 — 12-30 commons 실측(일시). 5xx·파싱은 failed 그대로.
import { WAF_MARK } from './nedb_waf.js';

// 기관 측 거부 — health 행의 ⛔ 판정. WAF_MARK('⛔ 기관 WAF 차단')를 포함해야 nedb 차단이 🔴로 새지 않는다.
// '접속 불가'는 v5.7 추가 — 기관 호스트에 연결 자체가 안 되는 경우(연결 시간 초과). 2026-12-08 서울정보소통광장
//   실측: 일반 회선 브라우저는 정상, 데이터센터·해외 망은 TCP 연결이 안 됨. 거부 응답(403)과 원인은 달라도
//   '이 서버 망에서 기관에 닿지 않음 · 우리 회귀 아님'이라는 판정은 같다.
export const BLOCKED_MARKERS = ['접근 차단', 'WAF 차단', '접근 거부', '접속 불가', 'HTTP 401', 'HTTP 403', 'Forbidden'];
export const BLOCKED_RX = new RegExp(BLOCKED_MARKERS.map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'));

// 기관의 순간 실패 — 실패가 아니라 '지금은 확인 불가'. 감시는 이 경우 한 번 더 확인한 뒤에 알린다.
export const TRANSIENT_MARKERS = ['일시 조회 불가', 'timebox', '응답 지연', 'HTTP 429', 'cirrussearch-too-busy'];
// 429는 숫자 경계까지 본다 — 'HTTP 4290' 같은 다른 코드를 429로 읽지 않는다.
export const TRANSIENT_RX = new RegExp(TRANSIENT_MARKERS.map((s) => (s === 'HTTP 429' ? 'HTTP\\s+429(?!\\d)' : s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('|'));

// 외부 장애 원인(판정은 현행 그대로 failed) — '우리 회귀(파서·키)'와 구분해 표시만 하려고 성질을 따로 적는다.
// TLS_CERT: 기관 서버 인증서 만료·불일치(CERT_HAS_EXPIRED 등). 절대 우회하지 않는다(인증서 검증 해제·http 폴백 금지) —
//   2027-01-01 실측: 규장각 kyudb.snu.ac.kr(CN=*.snu.ac.kr) 인증서가 2026-12-31 09:46:33Z에 만료됐고 서버는 HTTP 503을 돌려줬다.
// HTTP_5XX: 기관 서버가 5xx 응답 — 2027-01-01 i815(독립기념관 검색)·ndl(NDL OpenSearch) HTTP 503 실측. 429(일시 지연)와 섞지 않는다.
export const TLS_CERT_MARKERS = ['CERT_HAS_EXPIRED', 'CERT_NOT_YET_VALID', 'DEPTH_ZERO_SELF_SIGNED_CERT', 'SELF_SIGNED_CERT_IN_CHAIN', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'ERR_TLS_CERT_ALTNAME_INVALID'];
export const TLS_CERT_RX = new RegExp(TLS_CERT_MARKERS.join('|'));
export const HTTP_5XX_RX = /HTTP\s+5\d\d(?!\d)/;
export const externalCause = (msg) => {
  const m = String(msg || '');
  if (TLS_CERT_RX.test(m)) return 'tls-cert';
  if (HTTP_5XX_RX.test(m)) return 'http-5xx';
  return '';
};

// '⛔ arch: …' 형태의 health 행 — 감시 스크립트(파이썬)와 같은 정규식 모양을 유지한다.
export const HEALTH_CH_LINE = /^(🟢|🟡|🔴|⛔)\s+([a-z0-9_]+):\s*(.+)$/;

export const classifyChannelError = (msg) => {
  const m = String(msg || '');
  if (m.includes(WAF_MARK) || BLOCKED_RX.test(m)) return 'blocked';
  if (TRANSIENT_RX.test(m)) return 'transient';
  return 'failed';
};

// source_profile(health) 텍스트 → 채널별 {icon,key,message}. 파이프라인 신선도 줄(🔴 연구원 …)은 채널이 아니다.
export function healthChannels(text) {
  const out = {};
  for (const raw of String(text || '').split('\n')) {
    const m = raw.trim().match(HEALTH_CH_LINE);
    if (m) out[m[2]] = { icon: m[1], key: m[2], message: m[3].trim() };
  }
  return out;
}
