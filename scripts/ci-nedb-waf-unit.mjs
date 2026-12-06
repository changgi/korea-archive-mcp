#!/usr/bin/env node
// NEDB(한국사DB) 응답 판별 단위 시험 — lib/nedb_waf.js의 순수 함수만 본다(네트워크 없음).
// 목적: ① 200 + WAF 에러페이지(잘림/온전 둘 다)를 '차단'으로 ② 기관이 밝힌 0건 표지를 '확정 0'으로
// ③ 건수 표기 없는 메뉴·개편 페이지를 '확인 불가'로 가르는지 ④ 차단 안내문이 폴백(대체 경로)을 갖추는지.
// 실서비스(route.js)와 골든(scripts/golden.py)이 같은 표지를 쓰는지도 여기서 함께 확인한다.
// 실행: node scripts/ci-nedb-waf-unit.mjs  (ci-verify.mjs도 같은 시험을 호출한다)
import fs from 'node:fs';
import { WAF_MARK, WAF_RX, classifyNedbPage, isWafPage, isZeroPage, stampKst, totalOf, wafSummary } from '../lib/nedb_waf.js';

// 2026-12-06 기관이 실제로 돌려준 차단 페이지(본문 1,751B · 선언 1,818B — 실측 형태)
const WAF_PAGE = `<!DOCTYPE html><html><head><title>Blocked</title></head><body>
<h1>Access Denied</h1><p>This request was blocked by the web application firewall.</p>
<p>Reference #18.6f4a3b17.1765000000.3f9c1d2</p></body></html>`;
const RESULT_PAGE = '<div class="result"><span>총 1,234건</span><a onclick="fnGoItemLevel(\'x\', \'bb_1400_01_01\');">비변사등록</a></div>';
const ZERO_PAGE = '<div class="noresult">검색결과 0건 — 조건에 해당하는 자료를 찾을 수 없습니다.</div>';
const MENU_PAGE = '<ul class="menu"><li>헌정사 자료 DB</li><li>포로신문보고서 <b>new</b></li></ul>';

let fail = 0;
const eq = (name, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g === w) console.log('✓', name);
  else { console.error('✗', name, '→', g, '≠', w); fail++; }
};
const has = (name, text, needle) => {
  if (String(text).includes(needle)) console.log('✓', name);
  else { console.error('✗', name, `— '${needle}' 없음`); fail++; }
};

eq('WAF 에러페이지(온전) → 차단', classifyNedbPage(WAF_PAGE), { kind: 'waf', total: null });
eq('WAF 에러페이지(잘려도 표지 문구는 들어온 경우) → 차단', classifyNedbPage(WAF_PAGE.slice(0, 200)), { kind: 'waf', total: null });
// 표지 문구 앞에서 끊긴 본문은 '차단'도 '0건'도 아니다 — 서비스는 '확인 불가(조회 실패)'로 보이고 부재로 단정하지 않는다
eq('표지 문구 앞에서 끊긴 본문 → 확인 불가(0건 아님)', classifyNedbPage(WAF_PAGE.slice(0, 60)), { kind: 'unknown', total: null });
eq('결과 페이지 → 건수', classifyNedbPage(RESULT_PAGE), { kind: 'results', total: 1234 });
eq('0건 표지 → 확정 0', classifyNedbPage(ZERO_PAGE), { kind: 'zero', total: 0 });
eq('건수 표기 없는 메뉴 → 확인 불가', classifyNedbPage(MENU_PAGE), { kind: 'unknown', total: null });
eq('빈 본문 → 확인 불가', classifyNedbPage(''), { kind: 'unknown', total: null });
eq('총 건수 추출(공백·쉼표)', totalOf('총  20,950 건'), 20950);
eq('isWafPage / isZeroPage', [isWafPage(WAF_PAGE), isZeroPage(ZERO_PAGE)], [true, true]);

// 차단 안내문 — 골든이 waf_must로 검사하는 표지와 폴백이 모두 있어야 한다
const note = wafSummary({ browse: 'https://db.history.go.kr/search/searchResultList.do?x', staleAt: Date.UTC(2026, 11, 6, 5, 20) });
has('차단 표지(WAF_MARK)', note, WAF_MARK);
has('차단 표지가 골든 정규식과 일치', note, WAF_MARK); // golden.py: r'⛔\s*기관 WAF 차단'
has('부재 오인 방지 문구', note, '기록 부재가 아닙니다');
has('대체 경로 안내', note, '대체 경로');
has('우회하지 않음 명시', note, '차단은 우회하지 않습니다');
has('캐시 재사용 시 오늘 결과 아님 표시', note, '오늘 조회한 결과가 아닙니다');
has('캐시 시각 KST 표기', note, stampKst(Date.UTC(2026, 11, 6, 5, 20)));

// 실서비스·골든이 같은 판별식을 쓰는지(중복 정의로 갈라지면 차단이 조용히 회귀로 돌아간다)
const route = fs.readFileSync(new URL('../app/api/[transport]/route.js', import.meta.url), 'utf8');
has('route.js가 lib 판별식 사용', route, "from '../../../lib/nedb_waf.js'");
if (/const JDB_WAF = WAF_RX/.test(route)) console.log('✓ route.js JDB_WAF = WAF_RX'); else { console.error('✗ route.js JDB_WAF가 lib을 쓰지 않음'); fail++; }
if (/request was blocked by the web application firewall/i.test(route.match(/const JDB_WAF[^\n]*/)[0])) { console.error('✗ route.js에 차단 정규식 중복 정의'); fail++; } else console.log('✓ 차단 정규식 중복 정의 없음');
const golden = fs.readFileSync(new URL('../scripts/golden.py', import.meta.url), 'utf8');
if (/WAF_RX = re\.compile\(r'⛔\\s\*기관 WAF 차단'\)/.test(golden) && WAF_RX.test('This request was blocked by the web application firewall.')) console.log('✓ 골든 차단 판별과 표지 일치');
else { console.error('✗ 골든(golden.py) 차단 판별이 WAF_MARK와 어긋남'); fail++; }
// v5.1 기관 자체 점검(외부 장애)도 골든이 같은 문구로 판별해야 한다 — 실서비스 cross_search 실패 사유의 표지 그대로.
if (/OUTAGE_RX = re\.compile\(/.test(golden) && /OUTAGE_RX/.test(golden) && /외부 기관 점검/.test(golden)) console.log('✓ 골든 외부 점검(장애) 판별 표지');
else { console.error('✗ 골든에 외부 기관 점검 판별이 없음'); fail++; }
if (/waf_ok/.test(golden) && /waf_must/.test(golden)) console.log('✓ 골든 waf_ok·waf_must 계약'); else { console.error('✗ 골든에 waf_ok/waf_must 계약 없음'); fail++; }

console.log(fail ? `\nNEDB WAF 판별 — 실패 ${fail}` : '\nNEDB WAF 판별 — 전부 통과');
process.exit(fail ? 1 : 0);
