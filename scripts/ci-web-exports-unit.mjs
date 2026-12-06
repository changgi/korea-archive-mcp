#!/usr/bin/env node
// 연표·일괄 내보내기 단위 시험 — lib/timeline.js · lib/cite.js(RIS) · lib/report_doc.js(공문서)
// 화면(/channels)이 쓰는 순수 함수만 시험한다. 네트워크·브라우저 없이 node로 돈다.
// 실행: node scripts/ci-web-exports-unit.mjs
import assert from 'node:assert/strict';
import { extractYear, timelineGroups, eraLabel } from '../lib/timeline.js';
import { citationsToBib, citationsToRis, citationBundle, buildCitations } from '../lib/cite.js';
import { buildSearchDoc, searchDocFileName, buildResearchReport, buildCompareCsv, compareCsvFileName, compareMatrix } from '../lib/report_doc.js';
import { distribution, distributionLabel, recordType, mediaType, sharePercent, TYPE_UNKNOWN } from '../lib/distribution.js';
import { basketKey, mergeBasket, removeFromBasket, basketStats, buildBasketDoc, basketDocFileName, basketMeta, BASKET_DOC_TITLE } from '../lib/basket.js';
import { buildRecordsCsv, recordsCsvFileName, RECORD_CSV_HEADER } from '../lib/record_export.js';
import { RECENT_MAX, recentEntry, recentKey, pushRecent, parseRecent, recentLabel } from '../lib/search_history.js';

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

// ── 3-1. 📋 1클릭 인용 복사 — 카드 한 장의 KCI · BibTeX · RIS
t('인용 1클릭: 세 형식이 한 문자열에 · 같은 값', () => {
  const rec = { node: 'x', sources: ['nlk'], inst: '국립중앙도서관', title: '조선왕조의궤', date: '1902', id: 'K1', url: 'https://example.org/a' };
  const at = '2026-12-05T04:34:08.000Z';
  const bundle = citationBundle(rec, { accessedAt: at });
  const c = buildCitations(rec, { accessedAt: at });
  assert.ok(bundle.includes('① KCI 학술 각주'), 'KCI 절');
  assert.ok(bundle.includes('② BibTeX'), 'BibTeX 절');
  assert.ok(bundle.includes('③ RIS'), 'RIS 절');
  assert.ok(bundle.includes('TY  - GEN') && bundle.includes('ER  - '), 'RIS 태그');
  assert.ok(bundle.includes('@misc{'), 'BibTeX 항목');
  assert.ok(bundle.includes('국립중앙도서관') && bundle.includes('https://example.org/a'), '소장기관·원문 URL');
  assert.ok(bundle.includes(c.kci) && bundle.includes(c.bibtex), 'KCI·BibTeX는 단일 카드 인용과 같다');
  assert.ok(bundle.includes(c.ris.replace(/\r\n/g, '\n').trim()), 'RIS도 같은 함수의 값(줄바꿈만 LF로 정돈)');
  assert.ok(c.ris.startsWith('TY  - GEN'), 'cite.ris를 카드 미리보기가 그대로 쓴다');
  // 복사 문자열은 줄바꿈만 있고 CRLF를 남기지 않는다(에디터에 붙여넣을 때 깨지지 않게)
  assert.ok(!bundle.includes('\r'));
});

t('인용 1클릭: 없는 연도·URL을 지어내지 않는다', () => {
  const rec = { sources: ['jsg'], inst: '장서각', title: '小宅日記', date: '' };
  const bundle = citationBundle(rec, { accessedAt: '2026-12-05T04:34:08.000Z' });
  assert.ok(bundle.includes('생산연도 미상'));
  assert.ok(bundle.includes('연도 미상'));
  assert.ok(!/howpublished/.test(bundle), 'URL이 없으면 howpublished를 만들지 않는다');
  assert.ok(!/https?:\/\//.test(bundle), 'URL이 없으면 주소를 지어내지 않는다');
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

// ── 9. 📊 검색 결과 분포 — 소장기관 · 자료유형 100% 누적 막대
const DRECS = [
  { node: 'd1', sources: ['indy'], inst: '독립기념관', media: null },
  { node: 'd2', sources: ['indy'], inst: '독립기념관', media: 'https://example.org/img/a.JPG?x=1' },
  { node: 'd3', sources: ['nlk'], inst: '국립중앙도서관', media: '' },
  { node: 'd4', sources: ['oldnews'], inst: '국립중앙도서관 대한민국 신문 아카이브', media: null },
  { node: 'd5', sources: ['ktv'], inst: 'KTV e영상역사관', media: 'https://example.org/v/clip.mp4' },
  { node: 'd6', sources: ['ia'], inst: '', media: null },
  { node: 'd7', sources: ['heritage'], inst: '국가유산청 국가유산포털', media: null },
  { node: 'd8', sources: ['commons'], inst: 'Wikimedia Commons', media: null },
];

t('분포: 원문 파일 형식이 채널 성격보다 먼저다', () => {
  assert.equal(mediaType('https://example.org/a/b.PNG?x=1#y'), '사진');
  assert.equal(mediaType('https://example.org/a/b.pdf'), '문서');
  assert.equal(mediaType('https://example.org/a/b.mp4'), '영상');
  assert.equal(mediaType('https://example.org/a/b'), null);
  assert.equal(mediaType(''), null);
  // indy는 대표 매체가 '문서'지만, 원문이 JPG면 사진으로 센다
  assert.equal(recordType(DRECS[0]).label, '문서');
  assert.equal(recordType(DRECS[1]).label, '사진');
  assert.equal(recordType(DRECS[1]).basis, '원문 파일 형식');
  assert.equal(recordType(DRECS[2]).basis, '채널 대표 매체');
  assert.equal(recordType(DRECS[5]).label, TYPE_UNKNOWN, '판정 불가(집계 채널)는 미상');
  assert.equal(recordType(DRECS[5]).basis, '판정 불가');
});

t('분포: 소장기관별 — 많은 순 · 상위 6곳 + 기타 · 합이 전체', () => {
  const d = distribution(DRECS);
  assert.equal(d.total, 8);
  assert.equal(d.inst.kinds, 7);
  assert.equal(d.inst.top[0].label, '독립기념관');
  assert.equal(d.inst.top[0].count, 2);
  assert.equal(d.inst.buckets.reduce((a, x) => a + x.count, 0), 8);
  const bar = d.inst.bar;
  assert.equal(bar.reduce((a, x) => a + x.count, 0), 8, '막대 조각 합 = 기록 수');
  assert.ok(Math.abs(bar.reduce((a, x) => a + x.pct, 0) - 100) < 0.05, '표시 %의 합은 100');
  assert.deepEqual(d.inst.others, { n: 1, count: 1, pct: bar.at(-1).pct });
  assert.equal(bar.at(-1).other, true);
  // 이름이 비면 첫 채널 키, 그도 없으면 '소장기관 미상'
  assert.equal(d.inst.buckets.find((x) => x.label === 'ia').count, 1);
  const d2 = distribution([{ sources: [], title: 'x' }]);
  assert.equal(d2.inst.top[0].label, '소장기관 미상');
});

t('분포: 자료유형별 — 문서·사진·신문·영상·유물·미상 · 판정/미상 구분', () => {
  const d = distribution(DRECS);
  const by = Object.fromEntries(d.type.buckets.map((x) => [x.label, x.count]));
  assert.deepEqual(by, { 문서: 2, 사진: 2, 신문: 1, 영상: 1, 유물: 1, 미상: 1 });
  assert.equal(d.type.buckets.reduce((a, x) => a + x.count, 0), 8);
  assert.equal(d.type.judged, 7);
  assert.equal(d.type.unknown, 1);
  assert.ok(d.type.buckets.find((x) => x.label === '미상').channels.includes('ia'));
  assert.ok(d.type.buckets.find((x) => x.label === '문서').channels.includes('indy'));
});

t('분포: 빈 결과·0으로 나누지 않는다', () => {
  const d = distribution([]);
  assert.equal(d.total, 0);
  assert.deepEqual(d.inst.top, []);
  assert.deepEqual(d.type.buckets, []);
  assert.equal(d.inst.kinds, 0);
  assert.equal(distribution(null).total, 0);
  assert.ok(distributionLabel(d).includes('없습니다'));
  assert.deepEqual(sharePercent([1, 1, 1], 3), [33.4, 33.3, 33.3]);
  assert.deepEqual(sharePercent([], 0), []);
});

t('분포: 한 줄 요약 — 상위 기관과 유형을 숨기지 않는다', () => {
  const s = distributionLabel(distribution(DRECS));
  assert.ok(s.includes('카드 8건'));
  assert.ok(s.includes('소장기관 7곳'));
  assert.ok(s.includes('독립기념관 2건(25%)'));
  assert.ok(s.includes('미상 1건'));
});

// ── 10. 📥 다중 키워드 비교표 CSV (UTF-8 BOM)
const CMP_RESULTS = [
  {
    ok: true, total: 5, sourcesRequested: 4, elapsedMs: 12000,
    tally: { green: 2, amber: 1, red: 1 },
    channels: [
      { key: 'indy', name: '독립기념관', count: 3, status: 'green' },
      { key: 'nlk', name: '국립중앙도서관, 기록관리과', count: 0, status: 'amber' },
      { key: 'nara', name: '미국 국립문서기록관리청', count: null, status: 'red' },
      { key: 'jsg', name: '한국학중앙연구원 장서각', count: 2, status: 'green' },
    ],
  },
  {
    ok: true, total: 2, sourcesRequested: 4,
    tally: { green: 1, amber: 2, red: 1 },
    channels: [
      { key: 'indy', name: '독립기념관', count: 1, status: 'green' },
      { key: 'nlk', name: '국립중앙도서관, 기록관리과', count: 1, status: 'green' },
      { key: 'nara', name: '미국 국립문서기록관리청', count: null, status: 'red' },
      { key: 'jsg', name: '한국학중앙연구원 장서각', count: 0, status: 'amber' },
    ],
  },
];

t('비교표 CSV: BOM · 머리줄 · 채널 행 · 0과 —를 바꾸지 않는다', () => {
  const csv = buildCompareCsv({
    keywords: ['유관순', '의궤'], results: CMP_RESULTS,
    scopeLabel: '전체', scopeCount: 43, generatedAt: '2026-12-05T10:00:00.000Z',
    channelMeta: { indy: { countryKo: '대한민국' }, nlk: { countryKo: '대한민국' } },
    origin: 'https://korea-archive-mcp.vercel.app',
  });
  assert.equal(csv.charCodeAt(0), 0xFEFF, '엑셀이 한글을 읽도록 UTF-8 BOM으로 시작');
  assert.ok(csv.indexOf('\r\n') > 0, '줄바꿈은 CRLF');
  const lines = csv.slice(1).split('\r\n');
  assert.ok(lines[0].includes('다중 키워드 비교표'));
  assert.ok(lines.some((l) => l.startsWith('생성,2026-12-05 19:00:00 KST')));
  assert.ok(lines.some((l) => l === '범위,전체 · 채널 43곳'));
  assert.ok(lines.some((l) => l === '키워드,유관순,의궤'));
  assert.ok(lines.some((l) => l === '병합 건수,5,2'));
  const head = lines.find((l) => l.startsWith('채널키,'));
  assert.equal(head, '채널키,기관명,국가·권역,유관순,의궤,합계');
  const indy = lines.find((l) => l.startsWith('indy,'));
  assert.equal(indy, 'indy,독립기념관,대한민국,3,1,4');
  const nara = lines.find((l) => l.startsWith('nara,'));
  assert.equal(nara, 'nara,미국 국립문서기록관리청,,—,—,—', '응답 없음은 0이 아니라 —');
  const nlk = lines.find((l) => l.startsWith('nlk,'));
  assert.ok(nlk.includes('"국립중앙도서관, 기록관리과"'), '쉼표가 든 값은 따옴표로 감싼다');
  assert.ok(nlk.endsWith(',0,1,1'), '0건(응답함)은 0으로 남긴다');
  assert.ok(lines.some((l) => l.startsWith('합계 (중복 제거 후 병합),,,5,2,7')));
  assert.ok(lines.some((l) => l.includes('— = 응답하지 못함')));
  assert.ok(!csv.includes('undefined'));
});

t('비교표 CSV: 화면 정렬(rows)을 지키고 실패 키워드도 적는다', () => {
  const matrix = compareMatrix(['유관순', '의궤'], CMP_RESULTS);
  const rows = matrix.rows.slice().reverse();
  const csv = buildCompareCsv({
    keywords: ['유관순', '의궤'], results: CMP_RESULTS, matrix, rows,
    generatedAt: '2026-12-05T10:00:00.000Z',
  });
  const keys = csv.split('\r\n').filter((l) => /^(indy|nlk|nara|jsg),/.test(l)).map((l) => l.split(',')[0]);
  assert.deepEqual(keys, rows.map((r) => r.key));
  const failed = buildCompareCsv({
    keywords: ['유관순', '없는말'],
    results: [CMP_RESULTS[0], { ok: false, error: '시간 초과' }],
    generatedAt: '2026-12-05T10:00:00.000Z',
  });
  assert.ok(failed.split('\r\n').some((l) => l === '병합 건수,5,—'));
  assert.ok(failed.split('\r\n').some((l) => l === '실호출 채널,4,—'));
  assert.ok(!failed.includes('undefined'));
});

t('비교표 CSV: 파일 이름 — 키워드·KST·안전한 문자', () => {
  const n = compareCsvFileName(['유관순', '의궤 / 3.1운동'], '2026-12-05T10:00:00.000Z');
  assert.ok(n.endsWith('.csv'));
  assert.ok(n.startsWith('KOREA_ARCHIVE_비교표_유관순-의궤_3_1운동_'));
  assert.ok(n.includes('20261205_1900'));
  assert.ok(!/[\\/:*?"<>|]/.test(n));
  assert.equal(compareCsvFileName([], '2026-12-05T10:00:00.000Z').startsWith('KOREA_ARCHIVE_비교표_keywords_'), true);
});

// ── 11. 검색 결과 CSV — 화면 '일괄 내보내기' 4종 중 하나(UTF-8 BOM)
const CSV_RECS = [
  { node: 'a', sources: ['gonghun'], inst: '국가보훈부 공훈전자사료관', title: '안중근(安重根), 거사 기록', date: '1962', id: '3150', url: 'https://example.org/a', partOf: '운열투쟁', cite: { kci: '국가보훈부, 〈안중근〉, 1962. 1. 1. 접속.', doc: '출처: 국가보훈부, 식별번호 3150' } },
  { node: 'b', sources: ['indy', 'nlk'], inst: '', title: '링크 없는 자료', date: '', id: '', url: '', cite: {} },
];

t('검색결과 CSV: UTF-8 BOM · RFC4180 따옴표 · 열 순서', () => {
  const csv = buildRecordsCsv({
    query: '유관순', scopeLabel: '전체', measuredAt: '2026-12-05T10:00:00.000Z', generatedAt: '2026-12-05T10:01:00.000Z',
    origin: 'https://korea-archive-mcp.vercel.app', records: CSV_RECS, total: 12,
  });
  assert.ok(csv.startsWith('\uFEFF'), 'BOM — 엑셀 한글');
  assert.ok(csv.includes('\r\n'), 'CRLF');
  const lines = csv.replace(/^\uFEFF/, '').split('\r\n');
  assert.equal(lines[0], 'KOREA ARCHIVE — 통합검색 결과 목록');
  assert.ok(lines.includes('검색어,유관순'));
  assert.ok(lines.includes('생성,2026-12-05 19:01:00 KST'), 'KST 생성 시각');
  assert.ok(lines.includes('수록,응답 병합 12건 중 2건'), '전체와 다르면 병합 건수를 사실대로');
  assert.equal(lines[7], RECORD_CSV_HEADER.join(','));
  assert.ok(lines.some((l) => l.startsWith('1,gonghun,국가보훈부 공훈전자사료관,"안중근(安重根), 거사 기록",1962,3150,운열투쟁,https://example.org/a,')), '쉼표는 따옴표로 감싸고 원문 URL을 남긴다');
  assert.ok(csv.includes('식별번호 3150'), 'KCI·공문서 각주를 서버 값 그대로');
  assert.ok(lines.some((l) => l.startsWith('2,indy+nlk,')), '교차 소장은 채널키를 +로 잇는다');
  assert.ok(lines.some((l) => l.includes('연도 미상')), '없는 연도를 지어내지 않는다');
  assert.ok(csv.includes('외부 전송') === false && !csv.includes('undefined'), 'undefined가 새지 않는다');
  const subset = buildRecordsCsv({ query: '유관순', records: [CSV_RECS[0]], total: 12, note: '카드에서 체크한 1건만 수록했습니다(응답 병합 12건).' });
  assert.ok(subset.includes('체크한 1건만'), '체크 내보내기는 이유를 문서에 남긴다');
  assert.equal(buildRecordsCsv({ query: '', records: [] }).replace(/^\uFEFF/, '').split('\r\n')[7], RECORD_CSV_HEADER.join(','), '빈 결과도 머리줄이 성립한다');
});

t('검색결과 CSV: 파일 이름(검색어·KST·금지 문자)', () => {
  const n = recordsCsvFileName('유관순 / 3.1운동', '2026-12-05T10:00:00.000Z');
  assert.ok(n.startsWith('KOREA_ARCHIVE_검색결과_유관순_3_1운동_'));
  assert.ok(n.endsWith('_20261205_190000.csv'));
  assert.ok(!/[\\/:*?"<>|]/.test(n));
  assert.equal(recordsCsvFileName('', '2026-12-05T10:00:00.000Z').startsWith('KOREA_ARCHIVE_검색결과_query_'), true);
});

// ── 12. 최근 검색 히스토리 — 검색어·범위·선택 채널 조합(이 브라우저에만, 최대 10건)
const H = (q, scope = 'all', channels = []) => ({ q, scope, channels });

t('검색 히스토리: 새 검색이 앞 · 같은 조합은 하나로', () => {
  let list = [];
  list = pushRecent(list, H('유관순'), { at: '2026-12-05T01:00:00.000Z' });
  list = pushRecent(list, H('의궤', 'kr'), { at: '2026-12-05T02:00:00.000Z' });
  list = pushRecent(list, H('유관순'), { at: '2026-12-05T03:00:00.000Z' });
  assert.equal(list.length, 2);
  assert.equal(list[0].q, '유관순');
  assert.equal(list[0].at, '2026-12-05T03:00:00.000Z', '다시 찾으면 시각만 새로');
  assert.equal(recentKey(list[0]) === recentKey(list[1]), false);
});

t('검색 히스토리: 조합이 다르면 따로 — 채널 순서는 무시', () => {
  let list = pushRecent([], H('유관순', 'all', ['a', 'b']));
  list = pushRecent(list, H('유관순', 'all', ['b', 'a', 'a']));
  assert.equal(list.length, 1, '같은 채널 묶음(순서·중복 무시)은 하나');
  assert.deepEqual(list[0].channels, ['b', 'a']);
  list = pushRecent(list, H('유관순', 'kr', ['a', 'b']));
  list = pushRecent(list, H('유관순', 'all'));
  assert.equal(list.length, 3, '범위·채널 조합이 다르면 각각 남는다');
});

t('검색 히스토리: 최대 10건 · 빈 검색어는 버린다', () => {
  let list = [];
  for (let i = 0; i < 14; i++) list = pushRecent(list, H(`질의${i}`));
  assert.equal(list.length, RECENT_MAX);
  assert.equal(list[0].q, '질의13');
  assert.equal(list.at(-1).q, '질의4');
  const kept = pushRecent(list, H('   '));
  assert.deepEqual(kept, list, '빈 검색어는 목록을 바꾸지 않는다');
});

t('검색 히스토리: localStorage 손상·옛 모양은 있는 것만', () => {
  assert.deepEqual(parseRecent('{망가진'), []);
  assert.deepEqual(parseRecent('null'), []);
  const old = parseRecent(JSON.stringify([{ q: '유관순', scope: '??' }, { q: '' }, { q: '의궤', channels: ['x', 'x'] }]));
  assert.equal(old.length, 2);
  assert.equal(old[0].scope, 'all', '모르는 범위는 전체로');
  assert.deepEqual(old[1].channels, ['x']);
  const capped = parseRecent(JSON.stringify(Array.from({ length: 20 }, (_, i) => ({ q: `q${i}` }))));
  assert.equal(capped.length, RECENT_MAX);
  assert.equal(parseRecent(JSON.stringify({ items: [{ q: '유관순', at: 'not-a-date' }] }))[0].at, '', '잘못된 시각은 비운다');
});

t('검색 히스토리: 칩 문구', () => {
  assert.equal(recentLabel({ q: '유관순', channels: [] }, '전체'), '유관순 · 전체');
  assert.equal(recentLabel({ q: 'Korea armistice', channels: ['a', 'b'] }, '국내'), 'Korea armistice · 선택 2곳');
  assert.equal(recentLabel(null), '');
  assert.equal(recentEntry({ q: '  유관순  ', scope: 'intl' }).q, '유관순');
});

console.log(`\n연표·내보내기 단위 시험 ${pass}건 통과`);
