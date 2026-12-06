// 국사편찬위 한국사DB(db.history.go.kr) 응답 판별 — 순수 함수만 둔다(실서비스·단위 시험·골든이 같은 표지를 쓴다).
//
// 2026-12-06 실측: 기관 WAF는 자동 요청을 403이 아니라 **200 + 에러페이지**(본문 1,751B · 선언 1,818B)로 돌려준다.
// 본문이 선언 길이보다 일찍 끊겨 undici에는 'terminated(UND_ERR_RES_CONTENT_LENGTH_MISMATCH)'로만 보이기 때문에
// '응답 끊김'과 '차단'이 구분되지 않았다. 또 잘리지 않고 완전히 오는 경우에는 아예 차단으로 보이지 않았다.
// 여기서 세 가지를 가른다 — ① 결과 페이지(총 N건) ② 기관이 밝힌 확정 0건 ③ 기관 WAF 차단.
// 차단은 우회하지 않는다(브라우저 위장 UA·프록시 금지). 대신 사실대로 표시하고 대체 경로를 안내한다.
export const WAF_RX = /this request was blocked by the web application firewall/i;
// 실서비스가 내는 차단 표지 — 골든(scripts/golden.py)이 이 문구로 '외부 차단'과 '코드 회귀'를 가른다.
export const WAF_MARK = '⛔ 기관 WAF 차단';
export const ZERO_RX = /검색결과\s*0\s*건|에\s*해당하는\s*자료를\s*찾을\s*수\s*없습니다/;
export const TOTAL_RX = /총\s*([\d,]+)\s*건/;

export const isWafPage = (text) => WAF_RX.test(String(text || ''));
export const isZeroPage = (text) => ZERO_RX.test(String(text || ''));

export function totalOf(text) {
  const m = String(text || '').match(TOTAL_RX);
  return m ? parseInt(m[1].replace(/,/g, ''), 10) : null;
}

// kind: results(건수 확인) | zero(기관이 밝힌 확정 0건) | waf(기관 차단) | unknown(건수 표기 없음 — 확인 불가)
export function classifyNedbPage(text) {
  const t = String(text || '');
  if (isWafPage(t)) return { kind: 'waf', total: null };
  const total = totalOf(t);
  if (total !== null) return { kind: 'results', total };
  if (isZeroPage(t)) return { kind: 'zero', total: 0 };
  return { kind: 'unknown', total: null };
}

export function stampKst(ms) {
  const d = new Date(Number(ms) || Date.now());
  const p = (n) => String(n).padStart(2, '0');
  // KST 고정(+9h) — 서버 리전과 무관하게 같은 표기를 쓴다
  const k = new Date(d.getTime() + 9 * 3600e3);
  return `${k.getUTCFullYear()}-${p(k.getUTCMonth() + 1)}-${p(k.getUTCDate())} ${p(k.getUTCHours())}:${p(k.getUTCMinutes())} KST`;
}

// 차단 시 안내 — 실서비스 출력과 단위 시험이 같은 문장을 쓴다(골든 waf_must가 이 표지를 검사).
export function wafSummary({ browse = '', staleAt = 0 } = {}) {
  const out = [`${WAF_MARK} — 국사편찬위 한국사DB가 이 서버의 자동 요청을 거부하고 있습니다(200 에러페이지 · 기록 부재가 아닙니다).`];
  if (staleAt) out.push(`↺ 마지막 정상 응답(${stampKst(staleAt)})을 재사용했습니다 — 오늘 조회한 결과가 아닙니다(원문에서 다시 확인).`);
  out.push('※ 차단은 우회하지 않습니다(위장 UA·프록시 금지) — 자동 재시도 쿨다운이 지나면 스스로 복구됩니다.');
  if (browse) out.push(`➤ 대체 경로(브라우저로 열기): ${browse}`);
  out.push('➤ 같은 질의를 다른 채널로: nedb_search mode=sjw(승정원일기)·kyujanggak(규장각)·jsg(장서각)·ktv(KTV) · cross_search(sources=oldnews,itkc)');
  return out.join('\n');
}
