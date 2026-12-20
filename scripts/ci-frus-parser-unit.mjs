#!/usr/bin/env node
// FRUS(history.state.gov) 검색 결과 판독 단위 시험 — 오프라인(네트워크 없음).
// 2026-12-21: 기관이 결과 머리글을 hsg-search-result-heading → usa-collection__heading으로 개편해
//   건강검진(frus)이 '결과 판독 불가(0건 표지 없음)'로 매일 🔴이 됐다(이슈 #552). 판독식을 lib/frus_parse.js 한 곳에 두고
//   옛·새 머리글과 새 메타(Recorded Date·Volumes 권 제목)를 이 시험이 지킨다.
// 실행: node scripts/ci-frus-parser-unit.mjs
import fs from 'node:fs';
import { parseFrusResults, frusVolumeTitles, FRUS_ZERO_RX, FRUS_NOTE } from '../lib/frus_parse.js';

let pass = 0, fail = 0;
const ok = (cond, label, extra = '') => { if (cond) pass++; else { fail++; console.error(`✗ ${label}${extra ? ` — ${extra}` : ''}`); } };
const eq = (got, want, label) => ok(JSON.stringify(got) === JSON.stringify(want), label, `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);

// ── 1. 새 판본(2026-12-21 실측 마크업 발췌) ─────────────────────────
const html = fs.readFileSync(new URL('../tests/fixtures/frus-search-2026-12-21.html', import.meta.url), 'utf8');
const vols = frusVolumeTitles(html);
ok(vols['frus1952-54v16'] && /Geneva Conference/.test(vols['frus1952-54v16']), 'Volumes 필터에서 권 제목을 읽는다', JSON.stringify(vols).slice(0, 120));
const items = parseFrusResults(html, 5);
eq(items.length, 2, '새 머리글(usa-collection__heading) 결과를 읽는다');
if (items.length === 2) {
  ok(items[0].title === 'The United States Delegation to the Department of State', '제목을 읽는다(괄호 제거 없음)', items[0].title);
  ok(items[0].url === 'https://history.state.gov/historicaldocuments/frus1952-54v16/d119', '문서 URL', items[0].url);
  ok(items[0].id === 'frus1952-54v16/d119', '식별자', items[0].id);
  ok(items[0].date === 'May 7, 1954—9 a.m.', 'Recorded Date를 날짜로 쓴다', items[0].date);
  ok(items[0].series === 'FRUS Foreign Relations of the United States, 1952–1954, The Geneva Conference, Volume XVI', 'Volumes 필터의 권 제목을 계열로', items[0].series);
  ok(items[1].title === '74. Telegram From the Department of State to the Embassy in Korea', '두 번째 결과 제목', items[1].title);
  ok(items[1].date === 'October 26, 1970, 2210Z', '두 번째 결과 날짜', items[1].date);
  ok(/Volume XIX, Part 1/.test(items[1].series), '두 번째 결과의 권 제목', items[1].series);
  ok(items.every((it) => it.note === FRUS_NOTE && /퍼블릭 도메인/.test(it.note)), '결과마다 사실 표기(note)가 붙는다');
}
ok(!FRUS_ZERO_RX.test(html), '결과가 있는 새 페이지를 0건으로 읽지 않는다');

// ── 2. 옛 판본 마크업도 함께 받는다(개편 되돌림·부분 판본 방어) ─────────
const legacy = `<h3 class="hsg-search-result-heading"><a href="/historicaldocuments/frus1950v07/d12">The Secretary of State to the Embassy in Korea (Foreign Relations of the United States, 1950, Korea, Volume VII)</a></h3>`;
const old = parseFrusResults(legacy, 3);
eq(old.length, 1, '옛 머리글(hsg-search-result-heading)도 읽는다');
if (old.length) {
  eq(old[0].title, 'The Secretary of State to the Embassy in Korea', '옛 판본의 괄호 속 권 표기는 제목에서 뺀다');
  eq(old[0].series, 'FRUS Foreign Relations of the United States, 1950, Korea, Volume VII', '옛 판본은 괄호 속 권 표기를 계열로');
  eq(old[0].date, '1950', '옛 판본 날짜는 수록 권 연도(Recorded Date 없음)');
}

// ── 3. 확정 0건 표지 · 권 제목이 없을 때의 표시 ─────────────────────
const zero = '<p class="usa-prose hsg-results-summary">No results were found for keyword “zqxjvwkpqzzz” within documents.</p><ul class="usa-collection hsg-results"></ul>';
eq(parseFrusResults(zero, 3), [], '0건 페이지는 빈 배열(0건 판정은 호출부 zeroOr)');
ok(FRUS_ZERO_RX.test(zero), "0건 표지 'No results were found'");
const nolabel = parseFrusResults('<h3 class="usa-collection__heading"><a href="/historicaldocuments/frus1969-76v19p1/d74">74. Telegram</a></h3>', 3);
ok(nolabel.length === 1 && nolabel[0].series === 'FRUS 1969–1976, Vol. 19 Part 1', '권 제목이 없으면 권 ID로 표시 이름을 만든다', nolabel[0] && nolabel[0].series);
ok(nolabel[0] && nolabel[0].date === '1969~1976', '새 판본에 날짜도 없으면 권 연도로 떨어진다', nolabel[0] && nolabel[0].date);
// 기관이 값 없는 항목을 '<dd>(None)</dd>'로 낸다(실측 2026-12-21 'Korea armistice' d508-a1) — 그 문자열을 날짜로 쓰지 않고 권 연도로 떨어진다.
const noneDate = '<li class="usa-collection__item"><div class="usa-collection__body"><h3 class="usa-collection__heading"><a href="/historicaldocuments/frus1952-54v15p1/d508#d508-a1">Comments on Points Raised</a></h3><dl class="hsg-result__meta"><dt>Recorded Date</dt><dd>(None)</dd><dt>Recorded Location</dt><dd>(None)</dd></dl></div></li>';
const noneItems = parseFrusResults(noneDate, 2);
ok(noneItems.length === 1 && noneItems[0].date === '1952~1954', 'Recorded Date가 (None)이면 날짜 없음으로 보고 권 연도로 떨어진다', noneItems[0] && noneItems[0].date);

// ── 4. 실서비스가 이 판독식을 쓰는가(드리프트 방지) ─────────────────────
const route = fs.readFileSync(new URL('../app/api/[transport]/route.js', import.meta.url), 'utf8');
ok(/from '\.\.\/\.\.\/\.\.\/lib\/frus_parse\.js'/.test(route), 'route.js가 lib/frus_parse.js를 가져온다');
ok(/zeroOr\(parseFrusResults\(b, n\), b, FRUS_ZERO_RX, 'FRUS'\)/.test(route), 'route.js frus 수집기가 parseFrusResults를 쓴다');
ok(!/<h3 class="hsg-search-result-heading">/.test(route), 'route.js에 옛 머리글 정규식이 남아 있지 않다');

console.log(fail ? `\nFRUS 결과 판독 — 실패 ${fail}/${pass + fail}` : `\nFRUS 결과 판독 — 전부 통과(${pass})`);
process.exit(fail ? 1 : 0);
