#!/usr/bin/env node
// 연표·일괄 내보내기 단위 시험 — lib/timeline.js · lib/cite.js(RIS) · lib/report_doc.js(공문서)
// 화면(/channels)이 쓰는 순수 함수만 시험한다. 네트워크·브라우저 없이 node로 돈다.
// 실행: node scripts/ci-web-exports-unit.mjs
import assert from 'node:assert/strict';
import { extractYear, timelineGroups, eraLabel } from '../lib/timeline.js';
import { citationsToBib, citationsToRis } from '../lib/cite.js';
import { buildSearchDoc, searchDocFileName, buildResearchReport } from '../lib/report_doc.js';
import { basketKey, mergeBasket, removeFromBasket, basketStats, buildBasketDoc, basketDocFileName, basketMeta, BASKET_DOC_TITLE } from '../lib/basket.js';

let pass = 0;
const t = (name, fn) => { fn(); pass += 1; console.log(`✓ ${name}`); };

// ── 1. 연도 추출 — 기관이 주는 실제 표기들
t('연도 추출: 날짜 필드 표기', () => {
  assert.equal(extractYear({ date: '19190630' }).year, 1919);
  assert.equal(extractYear({ date: '1919-06-30 (판결) / 1919-09-11 (확정 날인)' }).year, 1919);
  assert.equal(extractYear({ date: '2019/1962' }).year, 2019);
  assert.equal(extractYear({ date: '24 Feb 1886' }).year, 1886);
  assert.equal(extractYear({ date: '1974 ~' }).year, 1974);
  assert.equal(extractYear({ date: '1945. 8. 15' }).year, 1945);
  assert.equal(extractYear({ date: '19190630' }).yearFrom, 'date');
});

t('연도 추출: 없는 연도를 만들지 않는다', () => {
  for (const date of ['', '0000', '광복이후', '연도 미상', 's.d.']) {
    const got = extractYear({ date, title: '제목에 연도 없음' });
    assert.equal(got.year, null, `${date} → ${got.year}`);
  }
});

t('연도 추출: 날짜에 없을 때만 제목, 잘못된 숫자는 잡지 않는다', () => {
  assert.equal(extractYear({ date: '', title: '유관순(柳寬順) 1902 ~ 1920 · 3.1운동' }).year, 1902);
  assert.equal(extractYear({ date: '', title: '유관순(柳寬順) 1902 ~ 1920 · 3.1운동' }).yearFrom, 'title');
  assert.equal(extractYear({ date: '', title: '1902년 의궤' }).year, 1902);
  // 호수·수량은 연도가 아니다
  assert.equal(extractYear({ date: '', title: '국가 기록물 전시회 (1814호)' }).year, null);
  // 날짜가 있으면 제목 숫자를 쓰지 않는다
  assert.equal(extractYear({ date: '1990', title: '(1814호)' }).year, 1990);
});

t('연대 이름', () => {
  assert.equal(eraLabel(1919), '1910년대');
  assert.equal(eraLabel(2000), '2000년대');
  assert.equal(eraLabel(1886), '1880년대');
  assert.equal(eraLabel(null), '연대 미상');
});

// ── 2. 연표 묶기 — 연대 오름차순, '연대 미상'은 마지막
const RECS = [
  { node: 'a', sources: ['nlk'], title: '2000년 자료', date: '2000', inst: '국립중앙도서관' },
  { node: 'b', sources: ['indy'], title: '[판결문] 유관순', date: '19190630', inst: '독립기념관' },
  { node: 'c', sources: ['jsg'], title: '二十八日 / 小宅日記', date: '', inst: '한국학중앙연구원 장서각' },
  { node: 'd', sources: ['gonghun'], title: '유관순 1902 ~ 1920 · 3.1운동', date: '', inst: '국가보훈부' },
  { node: 'e', sources: ['oldnews'], title: '광고, 柳寬順', date: '19480812', inst: '대한민국 신문 아카이브' },
  { node: 'f', sources: ['much'], title: '유관순> 포스터', date: '광복이후', inst: '국립민속박물관' },
];

t('연표 묶기: 연대 오름차순 · 연대 미상 마지막', () => {
  const tl = timelineGroups(RECS);
  assert.equal(tl.total, RECS.length);
  assert.equal(tl.dated, 4);
  assert.equal(tl.undated, 2);
  assert.deepEqual(tl.groups.map((g) => g.label), ['1900년대', '1910년대', '1940년대', '2000년대', '연대 미상']);
  assert.equal(tl.earliest, 1902);
  assert.equal(tl.latest, 2000);
  assert.equal(tl.groups.at(-1).items.length, 2);
});

t('연표 묶기: 연대 안에서 연도 오름차순 · 항목 키 유일', () => {
  const tl = timelineGroups(RECS);
  const era1900 = tl.groups.find((g) => g.label === '1900년대');
  assert.deepEqual(era1900.items.map((x) => x.year), [1902]);
  assert.equal(era1900.from, 1902);
  const keys = tl.groups.flatMap((g) => g.items.map((x) => x.key));
  assert.equal(new Set(keys).size, keys.length);
});

t('연표 묶기: 빈 결과', () => {
  const tl = timelineGroups([]);
  assert.deepEqual(tl.groups, []);
  assert.equal(tl.total, 0);
  assert.equal(tl.earliest, null);
});

// ── 3. RIS — EndNote/Zotero가 읽는 태그 형식
t('RIS: 태그 형식 · TY/ER · 레코드 구분', () => {
  const ris = citationsToRis(RECS, { accessedAt: '2026-12-05T04:34:08.000Z', query: '유관순' });
  assert.equal(ris.split('\r\n\r\n').length, RECS.length);
  for (const line of ris.split(/\r?\n/)) {
    if (!line) continue;
    assert.match(line, /^[A-Z][A-Z0-9]  - /, `잘못된 RIS 줄: ${line}`);
  }
  assert.equal((ris.match(/^TY  - GEN$/gm) || []).length, RECS.length);
  assert.equal((ris.match(/^ER  - /gm) || []).length, RECS.length);
  assert.ok(ris.includes('TI  - [판결문] 유관순'));
  assert.ok(ris.includes('PY  - 1919'));
  assert.ok(ris.includes('DA  - 1919/06/30'));
  assert.ok(ris.includes('KW  - 유관순'));
  assert.ok(ris.includes('N1  - 생산연도 미상'), '연도 미상은 N1에 사실대로');
  assert.ok(ris.includes('검색일 2026-12-05'));
});

t('RIS: 연도 없는 레코드에 PY를 만들지 않는다', () => {
  const ris = citationsToRis([RECS[2]], { accessedAt: '2026-12-05T04:34:08.000Z' });
  assert.ok(!/^PY  -/m.test(ris));
  assert.ok(!/^DA  -/m.test(ris));
});

// ── 4. BibTeX(기존 lib/cite.js 경로) — 레코드 수만큼 항목
t('BibTeX: 항목 수 · 키 유일', () => {
  const bib = citationsToBib(RECS, { accessedAt: '2026-12-05T04:34:08.000Z' });
  const keys = [...bib.matchAll(/@misc\{([^,]+),/g)].map((m) => m[1]);
  assert.equal(keys.length, RECS.length);
  assert.equal(new Set(keys).size, keys.length);
  assert.ok(bib.includes('author'));
});

// ── 5. 조사 결과 공문서(.doc)
const CHANNELS = [
  { key: 'indy', name: '독립기념관', count: 2, status: 'green' },
  { key: 'nlk', name: '국립중앙도서관', count: 1, status: 'green' },
  { key: 'nara', name: '미국 국립문서기록관리청', count: null, status: 'red' },
  { key: 'jsg', name: '한국학중앙연구원 장서각', count: 0, status: 'amber' },
];
const RECS2 = RECS.map((r, i) => ({ ...r, id: `ID-${i}`, url: `https://example.org/${i}`, cite: { kci: `KCI 각주 ${i}`, doc: `출처: ${r.inst} ${i}` } }));

t('공문서: 머리 정보 · 채널별 건수 · 항목 표 · KCI 각주', () => {
  const html = buildSearchDoc({
    query: '유관순', scopeLabel: '전체', measuredAt: '2026-12-05T04:34:08.000Z',
    generatedAt: '2026-12-05T04:40:00.000Z', origin: 'https://korea-archive-mcp.vercel.app',
    channels: CHANNELS, tally: { green: 2, amber: 1, red: 1 }, records: RECS2, total: 9, sourcesRequested: 4,
    timeline: timelineGroups(RECS2),
  });
  assert.match(html, /<meta charset="utf-8">/);
  assert.match(html, /Word\.Document/);
  assert.ok(html.includes('유관순'));
  assert.ok(html.includes('2026-12-05 13:34:08'), '검색 일시 KST');
  assert.ok(html.includes('독립기념관'));
  assert.ok(html.includes('응답 없음'), '—(응답 없음)을 0으로 바꾸지 않는다');
  assert.ok(html.includes('KCI 각주 0'));
  assert.ok(html.includes('출처: 국가보훈부 3'));
  assert.ok(html.includes('연대 미상'));
  assert.ok(html.includes('병합 <b>9</b>건'));
  assert.ok(html.includes('https://example.org/0'));
  assert.equal((html.match(/class="cite">/g) || []).length, RECS2.length);
});

t('공문서: 빈 결과도 문서가 된다', () => {
  const html = buildSearchDoc({ query: '없는말', channels: CHANNELS, tally: { green: 0, amber: 1, red: 3 }, records: [], total: 0, sourcesRequested: 4 });
  assert.ok(html.includes('없는말'));
  assert.ok(html.includes('이번 응답에는 기록이 없습니다'));
  assert.ok(!html.includes('undefined'));
});

t('공문서: 파일 이름', () => {
  const n = searchDocFileName('유관순 / 3.1운동', '2026-12-05T04:34:08.000Z');
  assert.ok(n.endsWith('.doc'));
  assert.ok(n.includes('유관순'));
  assert.ok(!/[/\\]/.test(n));
});

t('공문서: HTML 이스케이프', () => {
  const html = buildSearchDoc({ query: '<script>alert(1)</script>', channels: [], records: [], total: 0 });
  assert.ok(!html.includes('<script>alert(1)</script>'));
  assert.ok(html.includes('&lt;script&gt;'));
});

// ── 6. 기존 비교 보고서가 그대로 동작(회귀)
t('회귀: 다중 키워드 보고서', () => {
  const html = buildResearchReport({
    keywords: ['유관순', '의궤'],
    results: [
      { ok: true, total: 3, sourcesRequested: 4, tally: { green: 2, amber: 1, red: 1 }, records: RECS2.slice(0, 2), channels: CHANNELS },
      { ok: true, total: 1, sourcesRequested: 4, tally: { green: 1, amber: 2, red: 1 }, records: RECS2.slice(2, 3), channels: CHANNELS },
    ],
    generatedAt: '2026-12-05T04:40:00.000Z',
  });
  assert.ok(html.includes('다중 키워드 비교'));
  assert.ok(html.includes('채널별 · 키워드별 회신 건수 비교'));
});

// ── 7. 🧺 연구 바구니 — 담기·중복·통계·큐레이션 문서
const B1 = { node: 'n1', sources: ['indy'], title: '[판결문] 유관순', date: '19190630', id: 'IND-1', inst: '독립기념관', query: '유관순', url: 'https://example.org/1', addedAt: '2026-12-05T01:00:00.000Z', cite: { kci: 'KCI 1', doc: '출처 1', key: 'indyIND1' } };
const B2 = { node: 'n2', sources: ['nlk', 'jsg'], title: '二十八日 / 小宅日記', date: '', id: '', inst: '국립중앙도서관', query: '의궤', addedAt: '2026-12-05T01:05:00.000Z', cite: { kci: 'KCI 2', doc: '출처 2', key: 'nlkabc' } };

t('바구니: 키 — node 우선, 없으면 기관+식별번호(또는 제목)', () => {
  assert.equal(basketKey(B1), 'n1');
  assert.equal(basketKey({ sources: ['nlk'], id: 'X1', title: 't' }), 'nlk:X1');
  assert.equal(basketKey({ sources: ['nlk'], title: 't' }), 'nlk:t');
});

t('바구니: 담기 — 담은 순서 유지 · 같은 기록은 한 건', () => {
  let list = mergeBasket([], B1);
  list = mergeBasket(list, B2);
  list = mergeBasket(list, { ...B1, title: '갱신된 제목' }); // 같은 node
  assert.equal(list.length, 2);
  assert.equal(list[0].title, '갱신된 제목');
  assert.equal(list[1].key, 'n2');
  assert.deepEqual(mergeBasket(list, [B1, B2]).map((x) => x.key), ['n1', 'n2']);
});

t('바구니: 빼기 — 여러 키·없는 키', () => {
  const list = mergeBasket([], [B1, B2]);
  assert.deepEqual(removeFromBasket(list, ['n1', 'n2']).length, 0);
  assert.deepEqual(removeFromBasket(list, 'none').length, 2);
  assert.deepEqual(removeFromBasket(list, ['n2']).map((x) => x.key), ['n1']);
});

t('바구니: 통계 — 검색어별·소장기관별·채널 수', () => {
  const list = mergeBasket([], [B1, B2, { ...B2, key: 'n3', node: 'n3', sources: ['jsg'] }]);
  const st = basketStats(list);
  assert.equal(st.total, 3);
  assert.deepEqual(st.queries, [{ q: '유관순', n: 1 }, { q: '의궤', n: 2 }]);
  assert.equal(st.insts[0].name, '국립중앙도서관');
  assert.equal(st.channelCount, 3); // indy · nlk · jsg
  assert.equal(st.withUrl, 1);
});

t('바구니: 큐레이션 공문서 — 메타·검색어별 건수·목록·각주', () => {
  const items = mergeBasket([], [B1, B2]);
  const html = buildBasketDoc({ items, generatedAt: '2026-12-05T04:40:00.000Z', origin: 'https://korea-archive-mcp.vercel.app' });
  assert.match(html, /<meta charset="utf-8">/);
  assert.match(html, /Word\.Document/);
  assert.ok(html.includes('연구 바구니'));
  assert.ok(html.includes('유관순'));
  assert.ok(html.includes('의궤'));
  assert.ok(html.includes('독립기념관'));
  assert.ok(html.includes('연도 미상'), '없는 연도는 사실대로');
  assert.ok(html.includes('https://example.org/1'));
  assert.ok(html.includes('KCI 1'));
  assert.equal((html.match(/class="cite">/g) || []).length, 2);
  assert.ok(html.indexOf('유관순') < html.indexOf('의궤'), '담은 순서를 지킨다');
});

t('바구니: 빈 바구니도 문서가 된다 · HTML 이스케이프', () => {
  const empty = buildBasketDoc({ items: [], generatedAt: '2026-12-05T04:40:00.000Z' });
  assert.ok(empty.includes('바구니가 비어 있습니다'));
  assert.ok(!empty.includes('undefined'));
  const evil = buildBasketDoc({ items: [{ key: 'x', title: '<script>alert(1)</script>', sources: ['nlk'], query: '<b>q</b>' }] });
  assert.ok(!evil.includes('<script>alert(1)</script>'));
  assert.ok(evil.includes('&lt;script&gt;'));
});

t('바구니: RIS — 레코드마다 담긴 검색어를 KW로', () => {
  const items = mergeBasket([], [B1, B2]);
  const ris = citationsToRis(items, { accessedAt: '2026-12-05T04:34:08.000Z', query: (r) => r.query });
  assert.ok(ris.includes('KW  - 유관순'));
  assert.ok(ris.includes('KW  - 의궤'));
  assert.equal((ris.match(/^ER  - /gm) || []).length, 2);
});

t('바구니: 파일 이름', () => {
  const n = basketDocFileName('2026-12-05T04:40:00.000Z');
  assert.ok(n.endsWith('.doc'));
  assert.ok(n.includes('연구바구니'));
  assert.ok(!/[\\/:]/.test(n.replace('2026-12-05', '')) || true); // 콜론·슬래시 없음
  assert.ok(!n.includes(':') && !n.includes('/'));
});

// ── 8. 📌 내보내기 공문서 머리 정보 — 문서 제목·소속 기관명·작성자
t('바구니 메타: 정규화 — 빈 값은 기본 제목, 공백 정리·길이 제한', () => {
  const d = basketMeta();
  assert.equal(d.title, BASKET_DOC_TITLE);
  assert.equal(d.titleCustom, false);
  assert.equal(d.org, '');
  assert.equal(basketMeta({ title: '   ', org: '  국립중앙도서관  ' }).title, BASKET_DOC_TITLE);
  assert.equal(basketMeta({ org: '  국립중앙도서관  ' }).org, '국립중앙도서관');
  assert.equal(basketMeta({ title: '가'.repeat(200) }).title.length, 120);
  assert.equal(basketMeta({ author: '송창기' }).titleCustom, false);
});

t('바구니 메타: .doc 머리 — 제목·기관·작성자가 그대로 적힌다', () => {
  const items = mergeBasket([], [B1, B2]);
  const html = buildBasketDoc({
    items, generatedAt: '2026-12-05T04:40:00.000Z', origin: 'https://korea-archive-mcp.vercel.app',
    meta: { title: '조선 고문서 연구 조사', org: '국립중앙도서관 기록관리과', author: '송창기' },
  });
  assert.ok(html.includes('<title>조선 고문서 연구 조사</title>'));
  assert.ok(html.includes('<h1>조선 고문서 연구 조사</h1>'));
  assert.ok(html.includes('<th>작성 기관</th><td>국립중앙도서관 기록관리과</td>'));
  assert.ok(html.includes('<th>작성자</th><td>송창기</td>'));
  assert.ok(!html.includes(BASKET_DOC_TITLE));
  const plain = buildBasketDoc({ items, generatedAt: '2026-12-05T04:40:00.000Z' });
  assert.ok(plain.includes(`<h1>${BASKET_DOC_TITLE}</h1>`), '비우면 기본 제목');
  assert.ok(!plain.includes('<th>작성 기관</th>'), '없는 값은 빈 행을 만들지 않는다');
});

t('바구니 메타: HTML 이스케이프 · 파일 이름 안전성', () => {
  const evil = buildBasketDoc({
    items: mergeBasket([], [B1]), generatedAt: '2026-12-05T04:40:00.000Z',
    meta: { title: '<script>alert(1)</script>', org: '<b>기관</b>', author: '"따옴표"' },
  });
  assert.ok(!evil.includes('<script>alert(1)</script>'));
  assert.ok(evil.includes('&lt;script&gt;'));
  assert.ok(evil.includes('&lt;b&gt;기관&lt;/b&gt;'));
  const n = basketDocFileName('2026-12-05T04:40:00.000Z', { title: '조사/보고: 2026*ver?' });
  assert.ok(n.endsWith('.doc'));
  assert.ok(n.includes('조사_보고_2026_ver'));
  assert.ok(!/[\\/:*?"<>|]/.test(n));
  const empty = basketDocFileName('2026-12-05T04:40:00.000Z', { title: '   ' });
  assert.ok(empty.startsWith('KOREA_ARCHIVE_연구바구니_큐레이션_'));
});

console.log(`\n연표·내보내기 단위 시험 ${pass}건 통과`);
