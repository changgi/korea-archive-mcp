#!/usr/bin/env node
// 채널 프리셋·딥링크·상태 요약 단위 시험 — 화면이 기대는 순수 함수를 실제 인벤토리와 대조한다.
//   ① 프리셋 키가 전부 lib/channels.js에 등록돼 있는가(없는 채널을 조회하지 않는다)
//   ② 프리셋 정의(라벨·질의·채널 수·중복)의 모양
//   ③ 딥링크 build ↔ parse 왕복(한글·순서·중복·모르는 키·scope)
//   ④ 상태 요약(정상/주의/지연·유형별) 의 수
import { RESEARCH_PRESETS, pickKnown, presetKeys } from '../lib/presets.js';
import { buildLink, parseLink, linkLabel, MAX_Q } from '../lib/channel_link.js';
import { summarizeHealth, SLOW_MS } from '../lib/health_summary.js';
import { inventory } from '../lib/channels.js';

let fail = 0;
const ok = (m) => console.log('✓', m);
const bad = (m) => { console.error('✗', m); fail++; };
const eq = (a, b, m) => (JSON.stringify(a) === JSON.stringify(b) ? ok(m) : bad(`${m} — ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`));

const inv = inventory();
const known = new Set(inv.groups.flatMap((g) => g.channels.map((c) => c.key)));

// ① 프리셋 키 = 등록 채널
for (const p of RESEARCH_PRESETS) {
  const unknown = p.keys.filter((k) => !known.has(k));
  unknown.length ? bad(`프리셋 ${p.id}: 등록되지 않은 채널 ${unknown.join(',')}`) : ok(`프리셋 ${p.id} — ${p.keys.length}곳 모두 등록 채널`);
}
// ② 프리셋 모양
const ids = new Set();
for (const p of RESEARCH_PRESETS) {
  if (!p.id || ids.has(p.id)) bad(`프리셋 id 중복/공백: ${p.id}`);
  ids.add(p.id);
  if (!p.label || !p.q) bad(`프리셋 ${p.id}: 라벨/대표 질의 없음`);
  if (p.keys.length < 4 || p.keys.length > 12) bad(`프리셋 ${p.id}: 채널 ${p.keys.length}곳 — 4~12곳이어야 한다`);
  if (new Set(p.keys).size !== p.keys.length) bad(`프리셋 ${p.id}: 같은 채널 중복`);
  if ([...p.q].length > MAX_Q) bad(`프리셋 ${p.id}: 대표 질의가 ${MAX_Q}자를 넘음`);
}
RESEARCH_PRESETS.length >= 4 ? ok(`프리셋 ${RESEARCH_PRESETS.length}종`) : bad(`프리셋 ${RESEARCH_PRESETS.length}종 — 4종 이상 필요`);
// 인벤토리가 같은 정의를 낸다(API·MCP와 화면이 어긋나지 않게)
eq(inv.presets.map((p) => p.id), RESEARCH_PRESETS.map((p) => p.id), 'inventory.presets = lib/presets 정의');
inv.presets.every((p) => p.count === p.keys.length) ? ok('inventory.presets count = keys') : bad('inventory.presets count 불일치');
eq(presetKeys('nope'), [], '없는 프리셋 id → 빈 목록');
eq(pickKnown(['i815', 'i815', 'ZZZ', ' gonghun '], known), ['i815', 'gonghun'], 'pickKnown — 중복·모르는 키·공백 제거');

// ③ 딥링크 왕복
const link = buildLink({ origin: 'https://korea.archives.ai.kr', q: '  유관순   판결문 ', channels: ['i815', 'gonghun', 'i815'] });
eq(link, 'https://korea.archives.ai.kr/channels?q=%EC%9C%A0%EA%B4%80%EC%88%9C+%ED%8C%90%EA%B2%B0%EB%AC%B8&ch=i815%2Cgonghun', 'buildLink — 공백 정리·중복 제거·인코딩');
eq(parseLink(link.split('/channels')[1]), { q: '유관순 판결문', channels: ['i815', 'gonghun'], scope: 'all' }, 'parseLink — buildLink 왕복');
eq(parseLink('?ch=nara,tna&scope=kr'), { q: '', channels: ['nara', 'tna'], scope: 'kr' }, 'parseLink — 검색어 없이 채널만');
eq(parseLink('?q=Korea+armistice&sources=un,ia'), { q: 'Korea armistice', channels: ['un', 'ia'], scope: 'all' }, 'parseLink — sources 별칭');
eq(parseLink('?q=%ED%95%9C%EA%B0%95&ch=BAD!,..,seoul').channels, ['seoul'], 'parseLink — 형식이 틀린 키 제거');
eq(parseLink('?scope=nope'), { q: '', channels: [], scope: 'all' }, 'parseLink — 모르는 scope → all');
eq(buildLink({ q: '한강', scope: 'kr' }), '/channels?q=%ED%95%9C%EA%B0%95&scope=kr', 'buildLink — 범위만');
eq(buildLink({ q: '한강', scope: 'kr', channels: ['seoul'] }), '/channels?q=%ED%95%9C%EA%B0%95&ch=seoul', 'buildLink — 선택이 범위를 이긴다');
eq(buildLink({}), '/channels', 'buildLink — 빈 조건');
eq(parseLink(buildLink({ q: 'x'.repeat(200) }).split('?')[1]).q.length, MAX_Q, `parseLink — 검색어 ${MAX_Q}자 상한`);
eq(linkLabel({ q: '유관순', channels: ['i815', 'gonghun'], scopeLabel: { all: '전체' } }), '‘유관순’ · 선택 2채널', 'linkLabel — 선택');
eq(linkLabel({ q: '유관순', scope: 'kr', scopeLabel: { kr: '국내' } }), '‘유관순’ · 국내', 'linkLabel — 범위');

// ④ 상태 요약
const rows = [
  { key: 'a', name: 'A', kind: 'domestic', status: 'green', ms: 800 },
  { key: 'b', name: 'B', kind: 'domestic', status: 'green', ms: 4200 },
  { key: 'c', name: 'C', kind: 'intl', status: 'amber', ms: 1200 },
  { key: 'd', name: 'D', kind: 'intl', status: 'red', ms: null },
  { key: 'e', name: 'E', kind: 'intl', status: 'blocked', ms: 3100 },
  { key: 'f', name: 'F', kind: 'self', status: 'none', ms: null },
];
const s = summarizeHealth(rows);
eq([s.total, s.measured, s.unmeasured], [6, 5, 1], '요약 — 전체/실측/미점검');
eq([s.normal, s.caution, s.slow], [2, 3, 2], '요약 — 정상/주의/지연');
eq(s.cautionBreak, { zero: 1, blocked: 1, failed: 1 }, '요약 — 주의 내역(0건·차단·실패)');
eq(s.slowest.map((x) => x.key), ['b', 'e', 'c'], '요약 — 가장 느린 3곳');
eq(s.kinds.map((k) => [k.label, k.count, k.normal, k.caution, k.slow]), [['국내', 2, 2, 0, 1], ['국외', 3, 0, 3, 1], ['자체', 1, 0, 0, 0]], '요약 — 유형별');
eq(s.avgMs, 2325, '요약 — 평균 ms(실측 4건)');
// 자체 자산(status 'self')은 대표 질의가 없어 실측 대상이 아니지만 '미점검'도 아니다 — 파이프라인(원장)으로 따로 본다
const sSelf = summarizeHealth([
  { key: 'ledger', name: 'Ledger', kind: 'self', status: 'self', ms: null },
  { key: 'g', name: 'G', kind: 'domestic', status: 'green', ms: 500 },
  { key: 'n', name: 'N', kind: 'intl', status: 'none', ms: null },
]);
eq([sSelf.unmeasured, sSelf.self, sSelf.measured], [1, 1, 1], '요약 — 자체 자산은 미점검과 따로 센다');
eq(summarizeHealth([]).measured, 0, '요약 — 빈 입력');
eq(summarizeHealth(rows, { slowMs: 5000 }).slow, 0, '요약 — 기준 시간 인자');
eq(summarizeHealth([{ key: 'x', status: 'green', ms: SLOW_MS }]).slow, 1, '요약 — 기준과 같은 ms도 지연');

if (fail) { console.error(`\n${fail}건 실패`); process.exit(1); }
console.log('\n채널 프리셋·딥링크·상태 요약 단위 시험 전부 통과');
