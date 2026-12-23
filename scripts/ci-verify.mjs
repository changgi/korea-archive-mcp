#!/usr/bin/env node
// CI 정적 검증: 도구 20종·설명 길이(PlayMCP 1024자)·TOPICS 정규식 컴파일·24KB 가드 존재·
// MCP 풀스펙(prompts/list·resources/list 등록 — 이름·설명 길이·인자↔스키마 일치·URI·mimeType·텍스트 반환).
import fs from 'fs';
import { execFileSync } from 'node:child_process';

const SRC = fs.readFileSync(new URL('../app/api/[transport]/route.js', import.meta.url), 'utf8');
let fail = 0;
const bad = (msg) => { console.error('✗', msg); fail++; };
const ok = (msg) => console.log('✓', msg);

// 1) 도구 정확히 20종
const tools = [...SRC.matchAll(/server\.tool\('([a-z_]+)'/g)].map((m) => m[1]);
tools.length === 20 ? ok(`도구 20종: ${tools.length}`) : bad(`도구 수 ${tools.length} ≠ 20: ${tools.join(',')}`);

// 2) 전 도구 description ≤ 1024자 (SVC 17자 부착 후)
const SVC_LEN = ' — KOREA ARCHIVE 통합검색'.length;
for (const m of SRC.matchAll(/server\.tool\('([a-z_]+)',\s*\n\s*(['"])((?:[^\n\\]|\\.)*?)\2,/g)) {
  const len = [...m[3].replace(/\\(['"])/g, '$1')].length + SVC_LEN;
  if (len > 1024) bad(`${m[1]} description ${len}자 > 1024`);
}
ok('description 길이 검사 완료');

// 3) TOPICS 전 패턴 컴파일
const tblock = SRC.match(/const TOPICS = \[([\s\S]*?)\n\];/);
if (!tblock) bad('TOPICS 블록 미발견');
else {
  let n = 0;
  for (const m of tblock[1].matchAll(/\{ p: '((?:[^'\\]|\\.)*)'/g)) { new RegExp(m[1].replace(/\\\\/g, '\\'), 'giu'); n++; }
  n >= 80 ? ok(`TOPICS ${n}패턴 컴파일`) : bad(`TOPICS 패턴 수 이상: ${n}`);
}

// 4) 24KB 가드·SVC 래퍼 존재
SRC.includes('guard24k') ? ok('24KB 가드 존재') : bad('24KB 가드(guard24k) 소실');
SRC.includes("const SVC = ' — KOREA ARCHIVE 통합검색'") ? ok('SVC 상수 존재') : bad('SVC 상수 소실');

// 5) MCP 프롬프트 — prompts/list 에 실릴 등록 (이름·설명 길이·인자 스키마 ↔ 콜백 인자 일치·messages 반환)
const pStart = [...SRC.matchAll(/server\.prompt\('/g)].map((m) => m.index);
const pNames = [...SRC.matchAll(/server\.prompt\('([a-z0-9-]+)'/g)].map((m) => m[1]);
if (pNames.length < 6) bad(`프롬프트 ${pNames.length}종 — 실무 프롬프트 4종(full-package·changgi-help 포함 6종) 미달`);
else ok(`프롬프트 ${pNames.length}종: ${pNames.join(', ')}`);
if (new Set(pNames).size !== pNames.length) bad('프롬프트 이름 중복 — prompts/list 에서 뒤 등록이 가려진다');
const rStart = [...SRC.matchAll(/server\.resource\(|server\.registerResource\(/g)].map((m) => m.index);
const bounds = [...pStart, ...rStart].sort((a, b) => a - b);
for (let i = 0; i < pStart.length; i++) {
  const start = pStart[i];
  const end = bounds.find((x) => x > start) ?? SRC.length;
  const blk = SRC.slice(start, end);
  const name = (blk.match(/server\.prompt\('([a-z0-9-]+)'/) || [])[1];
  if (!name || name.length > 64) bad(`프롬프트 이름 형식: ${name}`);
  const desc = (blk.match(/server\.prompt\('(?:[a-z0-9-]+)',\s*\n?\s*['"]([\s\S]*?)['"]\s*\+?\s*(?:SVC)?/) || [])[1] || '';
  const dlen = [...desc.replace(/\\(['"])/g, '$1')].length;
  if (dlen + SVC_LEN > 1024) bad(`프롬프트 ${name} description ${dlen + SVC_LEN}자 > 1024`);
  if (!/messages:\s*\[\{\s*role:/.test(blk)) bad(`프롬프트 ${name} — messages 반환 형태 없음`);
  // 인자 스키마(z.…)의 키가 콜백 인자 분해에 전부 있어야 한다(스키마에만 있고 쓰이지 않는 인자 = 조용히 무시되는 인자)
  const keys = [...blk.matchAll(/(?:^|[\s{,])([a-z_]+)\s*:\s*z\./g)].map((m) => m[1]);
  if (keys.length) {
    const destr = (blk.match(/\},\s*\n?\s*\(\{([^}]*)\}\)\s*=>/) || [])[1] || '';
    const missing = keys.filter((k) => !new RegExp(`(^|[\\s,{])${k}([\\s,}=]|$)`).test(destr));
    if (missing.length) bad(`프롬프트 ${name} — 스키마 인자 ${missing.join(',')} 가 콜백에서 쓰이지 않음`);
  }
}
if (!fail) ok('프롬프트 인자·설명·반환 형태 검사 완료');

// 6) MCP 리소스 — resources/list·read (이름·URI 중복 없음·ka:// 스킴·mimeType·contents text 반환)
const resBlocks = [];
for (const m of SRC.matchAll(/server\.(?:resource|registerResource)\(\s*'([a-z0-9-]+)',\s*\n?\s*'([a-z0-9+.-]+:\/\/[^']+)'/g)) {
  const start = m.index;
  const end = bounds.find((x) => x > start) ?? SRC.length;
  resBlocks.push({ name: m[1], uri: m[2], blk: SRC.slice(start, end) });
}
if (resBlocks.length < 2) bad(`리소스 ${resBlocks.length}종 — 2종(채널 인벤토리·연합 검색 가이드) 미달`);
else ok(`리소스 ${resBlocks.length}종: ${resBlocks.map((r) => `${r.name} ${r.uri}`).join(' · ')}`);
if (new Set(resBlocks.map((r) => r.uri)).size !== resBlocks.length) bad('리소스 URI 중복 — resources/list 에서 뒤 등록이 가려진다');
if (new Set(resBlocks.map((r) => r.name)).size !== resBlocks.length) bad('리소스 이름 중복');
for (const r of resBlocks) {
  if (!/^[a-z0-9+.-]+:\/\//.test(r.uri)) bad(`리소스 ${r.name} URI 스킴 없음: ${r.uri}`);
  if (!/mimeType:\s*'text\/(markdown|plain)'/.test(r.blk)) bad(`리소스 ${r.name} — mimeType(text/markdown·plain) 미선언`);
  if (!/contents:\s*\[/.test(r.blk)) bad(`리소스 ${r.name} — contents[] 반환 없음(클라이언트가 본문을 못 받는다)`);
  if (!/\btext:\s*[A-Za-z_]/.test(r.blk)) bad(`리소스 ${r.name} — text 본문 변수 미지정`);
  if (!/description:/.test(r.blk)) bad(`리소스 ${r.name} — description 없음(목록에서 설명이 비어 보인다)`);
}
// 리소스 본문 생성기 존재 — 목록을 상수로 굳히지 않고 등록 현황에서 계산하는지(채널이 늘어도 낡지 않게)
SRC.includes('const channelDoc = () =>') ? ok('채널 인벤토리 동적 생성기 존재') : bad('channelDoc() 소실 — 채널 현황이 정적 목록으로 굳는다');
SRC.includes('const CROSS_GUIDE = ') ? ok('연합 검색 가이드 본문 존재') : bad('CROSS_GUIDE 소실');
// 7) initialize instructions 가 프롬프트·리소스를 안내하는지(발견성)
/instructions:[\s\S]{0,2000}ka:\/\/channels/.test(SRC) ? ok('instructions 에 리소스 안내 포함') : bad('instructions 에 ka://channels 안내 없음 — 클라이언트가 리소스를 못 찾는다');

// 8) 인용 각주 3종(lib/cite.js) — 통합검색 카드가 복사하는 문자열. 값이 없을 때 지어내지 않는지까지 본다.
{
  const citeSrc = fs.readFileSync(new URL('../lib/cite.js', import.meta.url), 'utf8');
  const cite = await import('data:text/javascript;base64,' + Buffer.from(citeSrc).toString('base64'));
  const rec = { sources: ['gonghun'], inst: '국가보훈부 공훈전자사료관', title: '안중근(安重根)', date: '1962', id: '3150', partOf: '운열투쟁', url: 'https://e-gonghun.mpva.go.kr/x?a=1&b=2' };
  const c = cite.buildCitations(rec, { accessedAt: '2026-12-04T22:33:22Z' });
  c.kci.startsWith('국가보훈부 공훈전자사료관, 〈안중근(安重根)〉') ? ok('인용 각주 — KCI 형식') : bad(`인용 각주 KCI 형식 이상: ${c.kci}`);
  c.doc.startsWith('출처: ') && c.doc.includes('식별번호 3150') ? ok('인용 각주 — 공문서 출처 표기') : bad(`인용 각주 공문서 형식 이상: ${c.doc}`);
  /^@misc\{gonghun3150,/.test(c.bibtex) && c.bibtex.includes('year         = {1962}') ? ok('인용 각주 — BibTeX 키·연도') : bad(`BibTeX 이상: ${c.bibtex.slice(0, 80)}`);
  c.kci.includes('2026. 12. 5.') ? ok('인용 일자 — KST 변환') : bad('KST 검색일 변환 이상');
  const bare = cite.buildCitations({ sources: ['seoul'], inst: '서울기록원', title: '자료', date: '', id: '', url: '' }, { accessedAt: '2026-12-04T22:33:22Z' });
  bare.kci.includes('연도 미상') && !bare.bibtex.includes('year') ? ok('인용 각주 — 없는 값은 비운다(연도 미상)') : bad('없는 연도를 지어냄');
}

// 9) 다중 키워드 비교표·연구 보고서(.doc) — lib/report_doc.js. 표의 '—'(응답 없음)와 0(0건)을 섞지 않고,
//    제목의 HTML을 그대로 넣지 않는다(내려받은 파일이 깨지거나 스크립트가 섞이는 것을 막는다).
{
  const repSrc = fs.readFileSync(new URL('../lib/report_doc.js', import.meta.url), 'utf8');
  const rep = await import('data:text/javascript;base64,' + Buffer.from(repSrc).toString('base64'));
  const chans = [
    { key: 'gonghun', name: '국가보훈부 공훈전자사료관', count: 18, status: 'green' },
    { key: 'i815', name: '독립기념관', count: 0, status: 'amber' },
    { key: 'nara', name: '미국 국립기록청', count: null, status: 'red' },
  ];
  const rec = { sources: ['gonghun'], inst: '국가보훈부 공훈전자사료관', title: '유관순 <script>x</script>', date: '20190630', id: '3150', url: 'https://e-gonghun.mpva.go.kr/x', cite: { kci: 'KCI 각주', doc: '출처: 표기', bibtex: '@misc{gonghun3150,}' } };
  const res = (q, total, records) => ({ ok: true, query: q, scopeLabel: '전체', sourcesRequested: 43, total, elapsedMs: 13000, measuredAt: '2026-12-05T01:15:00Z', channels: chans, tally: { green: 2, amber: 1, red: 0 }, records });
  const mx = rep.compareMatrix(['유관순', '의궤'], [res('유관순', 36, [rec]), res('의궤', 3, [])]);
  const row = mx.rows.find((r) => r.key === 'nara');
  row && row.cells.every((c) => c.count === null) && row.responded === 0 ? ok('비교표 — 응답 없음은 0이 아니라 비움') : bad('비교표 응답 없음을 0으로 바꿈');
  mx.totals.join(',') === '36,3' ? ok('비교표 — 키워드별 병합 합계') : bad(`비교표 합계 이상: ${mx.totals}`);
  const html = rep.buildResearchReport({
    keywords: ['유관순', '의궤'], results: [res('유관순', 36, [rec]), { ok: false, query: '의궤', error: 'MCP HTTP 504' }],
    scopeLabel: '전체', origin: 'https://korea-archive-mcp.vercel.app', generatedAt: '2026-12-05T01:20:00Z',
  });
  html.startsWith('<!DOCTYPE html>') && html.includes('xmlns:w=') && html.includes('WordSection1') ? ok('보고서 — Word 호환 HTML(.doc)') : bad('보고서 머리말(Word 네임스페이스) 이상');
  html.includes('&lt;script&gt;') && !html.includes('<script>') ? ok('보고서 — 제목 HTML 이스케이프') : bad('보고서에 원문 HTML이 그대로 들어감');
  ['KCI 각주', '출처: 표기', '@misc{gonghun3150,}'].every((s) => html.includes(s)) ? ok('보고서 — 3종 인용 각주 포함') : bad('보고서에 인용 각주 누락');
  html.includes('조회 실패 — MCP HTTP 504') ? ok('보고서 — 실패 키워드를 실패로 적는다') : bad('보고서가 실패 키워드를 감춤');
  /KOREA_ARCHIVE_비교보고서_유관순-의궤_\d{8}_\d{6}\.doc/.test(rep.reportFileName(['유관순', '의궤'], '2026-12-05T01:20:00Z')) ? ok('보고서 — 파일 이름(키워드·KST)') : bad('보고서 파일 이름 이상');
}

// 10) 연표 보기·일괄 내보내기 — lib/timeline.js · RIS · 조사 결과 공문서(.doc)
//     연도는 날짜→제목 순으로만 뽑고, 확인할 수 없으면 '연대 미상'으로 남긴다(연도를 지어내지 않는다).
{
  const load = async (rel) => {
    const src = fs.readFileSync(new URL(`../lib/${rel}`, import.meta.url), 'utf8');
    return import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
  };
  const tl = await load('timeline.js');
  const cite = await load('cite.js');
  const rep = await load('report_doc.js');
  const recs = [
    { node: 'a', sources: ['nlk'], inst: '국립중앙도서관', title: '2000년 자료', date: '2000', id: '1', url: 'https://example.org/a' },
    { node: 'b', sources: ['indy'], inst: '독립기념관', title: '[판결문]', date: '19190630', id: '2', url: 'https://example.org/b' },
    { node: 'c', sources: ['jsg'], inst: '장서각', title: '小宅日記', date: '', id: '3', url: '' },
    { node: 'd', sources: ['gonghun'], inst: '국가보훈부', title: '유관순 1902 ~ 1920', date: '', id: '4', url: '' },
  ];
  const t = tl.timelineGroups(recs);
  JSON.stringify(t.groups.map((g) => g.label)) === JSON.stringify(['1900년대', '1910년대', '2000년대', '연대 미상'])
    ? ok('연표 — 연대 오름차순 · 연대 미상 마지막') : bad(`연표 연대 순서 이상: ${t.groups.map((g) => g.label)}`);
  t.dated === 3 && t.undated === 1 && t.earliest === 1902
    ? ok('연표 — 날짜 우선·제목 보조 · 없는 연도는 미상') : bad(`연표 연도 판정 이상: ${t.dated}/${t.undated}/${t.earliest}`);
  tl.extractYear({ date: '', title: '국가 기록물 전시회 (1814호)' }).year === null
    ? ok('연표 — 호수(1814호)를 연도로 오인하지 않는다') : bad('연표가 호수를 연도로 오인');

  const ris = cite.citationsToRis(recs, { accessedAt: '2026-12-05T04:30:00Z', query: '유관순' });
  (ris.match(/^TY  - GEN$/gm) || []).length === recs.length && (ris.match(/^ER  - /gm) || []).length === recs.length
    ? ok('RIS — 레코드마다 TY/ER') : bad('RIS 태그 구조 이상');
  ris.includes('DA  - 1919/06/30') && !/^PY  - /m.test(cite.citationsToRis([recs[2]], {})) && ris.includes('생산연도 미상')
    ? ok('RIS — 연도만/미상일 때 날짜를 지어내지 않는다') : bad('RIS 날짜 처리 이상');

  const withCite = recs.map((r) => ({ ...r, cite: { kci: `KCI ${r.id}`, doc: `출처: ${r.inst}` } }));
  const doc = rep.buildSearchDoc({
    query: '유관순', measuredAt: '2026-12-05T04:30:00Z', channels: [{ key: 'indy', name: '독립기념관', count: 1 }, { key: 'nara', name: 'NARA', count: null }],
    tally: { green: 1, amber: 0, red: 1 }, records: withCite, total: 4, sourcesRequested: 2, timeline: t,
  });
  doc.includes('<meta charset="utf-8">') && doc.includes('Word.Document') && doc.includes('검색 일시')
    ? ok('공문서 — UTF-8 Word 호환 HTML') : bad('공문서 머리말 이상');
  (doc.match(/① KCI 학술 각주/g) || []).length === withCite.length && doc.includes('<td class="ch">indy</td>')
    ? ok('공문서 — 항목별 KCI 각주·채널별 건수') : bad('공문서 각주/채널 표 누락');
  doc.includes('연대 분포') && doc.includes('연대 미상') && doc.includes('응답 없음')
    ? ok('공문서 — 연대 분포 · 응답 없음(—)을 0으로 바꾸지 않음') : bad('공문서 연대/상태 표기 이상');
  /KOREA_ARCHIVE_조사결과_유관순_\d{8}_\d{6}\.doc/.test(rep.searchDocFileName('유관순', '2026-12-05T04:30:00Z'))
    ? ok('공문서 — 파일 이름(검색어·KST)') : bad('공문서 파일 이름 이상');
}

// 12) 기관·주제별 채널 전략 + 전략·탐색 결과서(.doc) — lib/channel_strategy.js
//     주제 조합의 채널 키는 lib/channels.js 등록분만, 상태 접기는 0건/—를 섞지 않고,
//     문서는 A4·결재란·UTF-8을 갖추되 바깥으로 나가는 참조(script·img·link·@import)를 두지 않는다.
{
  const stratSrc = fs.readFileSync(new URL('../lib/channel_strategy.js', import.meta.url), 'utf8');
  const cs = await import('data:text/javascript;base64,' + Buffer.from(stratSrc).toString('base64'));
  const chSrc = fs.readFileSync(new URL('../lib/channels.js', import.meta.url), 'utf8');
  const meta = (chSrc.match(/export const ARCHIVE_META = \{([\s\S]*?)\n\};/) || [])[1] || '';
  const known = new Set([...meta.matchAll(/([a-z][a-z0-9_]*):\s*\{\s*n:/g)].map((m) => m[1]));
  const themeKeys = cs.STRATEGY_THEMES.flatMap((t) => [...t.primary, ...t.secondary]);
  const unknown = [...new Set(themeKeys.filter((k) => !known.has(k)))];
  known.size >= 43 && unknown.length === 0
    ? ok(`채널 전략 — 주제 ${cs.STRATEGY_THEMES.length}종 · 채널 키 ${themeKeys.length}개 모두 등록분`)
    : bad(`전략 주제에 미등록 채널 키: ${unknown.join(',')} (등록 ${known.size})`);
  const dup = cs.STRATEGY_THEMES.filter((t) => new Set([...t.primary, ...t.secondary]).size !== [...t.primary, ...t.secondary].length);
  dup.length === 0 ? ok('채널 전략 — 한 주제 안에 같은 채널이 두 번 없음') : bad(`전략 주제 중복 키: ${dup.map((t) => t.id).join(',')}`);
  const iiifBad = cs.IIIF_KEYS.filter((k) => !known.has(k));
  iiifBad.length === 0 ? ok(`채널 전략 — IIIF 브리지 ${cs.IIIF_KEYS.length}곳 모두 등록분`) : bad(`IIIF 목록에 미등록 키: ${iiifBad.join(',')}`);

  const S = (status, ms) => ({ status, ms: ms === undefined ? null : ms, count: null, message: '' });
  cs.strategyStatus(S('green', 1200)) === 'ok' && cs.strategyStatus(S('green', 4000)) === 'slow'
    ? ok('전략 상태 — 정상/지연을 3초 실측으로 가른다') : bad('전략 상태 정상/지연 판정 이상');
  cs.strategyStatus(S('amber', 900)) === 'zero' && cs.strategyStatus(S('red', 600)) === 'down'
    && cs.strategyStatus(S('blocked', 604)) === 'down' && cs.strategyStatus(null) === 'down' && cs.strategyStatus(S('self')) === 'self'
    ? ok('전략 상태 — 0건과 점검 중(차단·미점검)을 섞지 않는다') : bad('전략 상태 접기 이상');

  const rows = cs.channelRows(
    [
      { key: 'a', name: 'A관', kind: 'domestic', countryKo: '대한민국', gold: '유관순' },
      { key: 'b', name: 'B관', kind: 'intl', countryKo: '미국', gold: 'Korea' },
      { key: 'c', name: 'C관', kind: 'intl', countryKo: '영국', gold: 'Korea' },
    ],
    { a: { status: 'green', ms: 1200, count: 3 }, b: { status: 'amber', ms: 900, count: 0 }, c: { status: 'blocked', ms: 604, count: null } },
  );
  rows[2].ms === null && rows[2].count === null
    ? ok('전략 표 — 점검 중 채널의 시도 시간을 응답시간으로 쓰지 않는다') : bad('점검 중 채널에 응답시간이 남음');
  rows[0].iiif === false && rows[0].link === true && rows[0].cite === true
    ? ok('전략 표 — 지원 기능(IIIF·원문링크·인용) 표기') : bad('전략 표 지원 기능 표기 이상');
  const sum = cs.channelSummary(rows);
  sum.ok === 1 && sum.zero === 1 && sum.down === 1 && sum.measured === 2 && sum.iiif === 0
    ? ok('전략 요약 — 정상·0건·점검 중 합계') : bad(`전략 요약 합계 이상: ${JSON.stringify({ ok: sum.ok, zero: sum.zero, down: sum.down, measured: sum.measured })}`);

  const themes = cs.themeRows(rows);
  themes.length === cs.STRATEGY_THEMES.length && themes.every((t) => t.count >= 0)
    ? ok(`전략 주제 요약 ${themes.length}종 계산`) : bad('전략 주제 요약 계산 실패');

  const search = {
    ok: true, query: '유관순 <script>x</script>', scopeLabel: '전체', sourcesRequested: 3, total: 7, measuredAt: '2026-12-06T00:40:00Z',
    channels: [
      { key: 'a', name: 'A관', count: 5, status: 'green' },
      { key: 'b', name: 'B관', count: 0, status: 'amber' },
      { key: 'c', name: 'C관', count: null, status: 'red' },
    ],
    records: [
      { sources: ['a'], inst: 'A관', title: '유관순 <b>자료</b>', date: '1919', id: '1', url: 'https://example.org/a', cite: { kci: 'KCI', doc: '출처: A관', bibtex: '@misc{a1,}' } },
      { sources: ['a'], inst: 'A관', title: '링크 없는 자료', date: '', id: '2', url: '', cite: { kci: 'KCI2', doc: '출처: A관', bibtex: '@misc{a2,}' } },
    ],
  };
  const doc = cs.buildChannelStrategyDoc({
    channels: cs.channelRows([
      { key: 'a', name: 'A관', kind: 'domestic', countryKo: '대한민국', gold: '유관순' },
      { key: 'b', name: 'B관', kind: 'intl', countryKo: '미국', gold: 'Korea' },
      { key: 'c', name: 'C관', kind: 'intl', countryKo: '영국', gold: 'Korea' },
    ], { a: S('green', 1200), b: S('amber', 900), c: S('blocked', 604) }),
    themes, summary: sum, search, meta: { org: '기록관리교육센터', author: '송창기' },
    measuredAt: '2026-12-06T00:40:00Z', generatedAt: '2026-12-06T00:41:00Z', origin: 'https://korea-archive-mcp.vercel.app',
  });
  doc.startsWith('<!DOCTYPE html>') && doc.includes('WordSection1') && doc.includes('21.0cm 29.7cm')
    ? ok('전략서 — Word 호환 HTML(.doc) · A4 판형') : bad('전략서 머리말/A4 판형 이상');
  doc.includes('>담당</th>') && doc.includes('>검토</th>') && doc.includes('>승인</th>')
    ? ok('전략서 — 결재란(담당·검토·승인)') : bad('전략서 결재란 누락');
  doc.includes('&lt;script&gt;') && !doc.includes('<script>') && doc.includes('&lt;b&gt;')
    ? ok('전략서 — 제목·검색어 HTML 이스케이프') : bad('전략서에 원문 HTML이 그대로 들어감');
  !/<script|<img|<link|@import|url\(https?:/i.test(doc)
    ? ok('전략서 — 바깥을 부르는 참조 0(외부 전송 0B)') : bad('전략서에 외부 참조(script·img·link·@import)가 있음');
  doc.includes('병합 <b>7</b>건') && doc.includes('0건(확정)') && doc.includes('응답 없음')
    ? ok('전략서 — 탐색 결과: 병합 건수 · 0건 · 응답 없음 구분') : bad('전략서 탐색 결과 표기 이상');
  doc.includes('2</b>건 중 <b>1</b>건에 원문 링크') ? ok('전략서 — 원문 링크 보유 수를 실측대로 적는다') : bad('전략서 원문 링크 실측 문장 이상');
  doc.includes('@misc{a1,}') && doc.includes('출처: A관') ? ok('전략서 — 인용 예시 포함') : bad('전략서 인용 예시 누락');
  const noSearch = cs.buildChannelStrategyDoc({ channels: rows, themes, summary: sum, meta: {} });
  noSearch.includes('통합검색 결과가 없었습니다') ? ok('전략서 — 탐색 전에는 결과 절을 비우고 이유를 적는다') : bad('전략서 탐색 결과 없음 표기 이상');
  /KOREA_ARCHIVE_채널전략_탐색결과서_20261206_094000\.doc/.test(cs.strategyDocFileName('2026-12-06T00:40:00Z'))
    ? ok('전략서 — 파일 이름(KST)') : bad(`전략서 파일 이름 이상: ${cs.strategyDocFileName('2026-12-06T00:40:00Z')}`);
}

// 9) 연표·내보내기·연구 바구니 단위 시험 — 지금까지 CI가 돌리지 않아 손으로만 확인되던 시험(2026-12-05).
//    실패하면 이 정적 검증도 실패한다(웹 화면과 같은 lib 함수를 검사한다).
try {
  const out = execFileSync(process.execPath, [new URL('./ci-web-exports-unit.mjs', import.meta.url).pathname], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const line = (out.match(/연표·내보내기 단위 시험 \d+건 통과/) || [''])[0];
  line ? ok(line) : bad('연표·내보내기 단위 시험 출력 없음');
} catch (e) {
  bad('연표·내보내기 단위 시험 실패 — ' + String((e && e.stdout) || (e && e.message) || e).split('\n').filter(Boolean).slice(-3).join(' / ').slice(0, 300));
}

// 10) 통합 연구 패키지(.zip) — 화면이 만드는 바로 그 바이트를 파이썬 표준 zipfile로 검사한다(2026-12-06).
//     zipfile.testzip()이 None이어야 하고, 6개 파일 전부 UTF-8 플래그(0x0800)·store(0)여야 한다.
try {
  const { buildResearchPackage } = await import('../lib/research_package.js');
  const os = await import('node:os');
  const path = await import('node:path');
  const pkg = buildResearchPackage({
    query: '유관순', scope: 'all', measuredAt: '2026-12-06T06:00:00Z', generatedAt: '2026-12-06T06:10:00Z',
    origin: 'https://korea-archive-mcp.vercel.app', total: 1, sourcesRequested: 43, tally: { green: 1, amber: 0, red: 0 },
    records: [{ title: '유관순 3·1운동 기록', date: '19190630', id: 'X1', inst: '국가보훈부 공훈전자사료관', sources: ['gonghun'], url: 'https://e-gonghun.mpva.go.kr/', cite: { kci: 'k', doc: 'd' } }],
    channels: [{ key: 'gonghun', name: '공훈전자사료관', count: 1 }],
    channelRows: [{ key: 'gonghun', name: '공훈전자사료관', countryKo: '대한민국', countryEn: 'Republic of Korea', kind: 'domestic', status: 'green', statusLabel: '정상', count: 1, ms: 700, gold: '안중근', keyEnv: '', keyOn: false, message: '' }],
  });
  const zipPath = path.join(os.tmpdir(), 'ka-research-package.zip');
  fs.writeFileSync(zipPath, pkg.bytes);
  const py = execFileSync('python3', ['-c', [
    'import sys,zipfile',
    'z=zipfile.ZipFile(sys.argv[1])',
    'bad=z.testzip()',
    'names=[i.filename for i in z.infolist()]',
    'flags={i.filename:i.flag_bits for i in z.infolist()}',
    'methods={i.filename:i.compress_type for i in z.infolist()}',
    'assert bad is None, bad',
    'assert len(names)==6, names',
    'assert all(f & 0x800 for f in flags.values()), flags',
    'assert all(m==0 for m in methods.values()), methods',
    'print(len(names), names[0])',
  ].join('\n'), zipPath], { encoding: 'utf8' });
  ok(`통합 연구 패키지 — zipfile.testzip() None · ${py.trim()}`);
} catch (e) {
  bad('통합 연구 패키지 ZIP 검증 실패 — ' + String((e && e.stderr) || (e && e.message) || e).split('\n').filter(Boolean).slice(-2).join(' / ').slice(0, 300));
}

// v3.102 NEDB WAF 판별 — 기관이 200 + 에러페이지로 자동 요청을 거부할 때, 그 응답을 '0건'이나 '응답 끊김'으로 오인하지 않는지
// (외부 차단이 코드 회귀처럼 보이지 않게 하려면 판별식이 한 곳(lib/nedb_waf.js)에 있어야 한다 — 단위 시험이 그 계약을 본다)
try {
  const out = execFileSync(process.execPath, [new URL('./ci-nedb-waf-unit.mjs', import.meta.url).pathname], { encoding: 'utf8' });
  ok('NEDB WAF 판별 단위 시험 통과' + (/(\d+)건/.test(out) ? '' : ''));
} catch (e) {
  const said = String((e && e.stdout) || '') + String((e && e.stderr) || '');
  bad('NEDB WAF 판별 단위 시험 실패 — ' + said.split('\n').filter((l) => l.includes('✗')).join(' / ').slice(0, 300));
}

// v5.8 FRUS 결과 판독 — 기관 개편(2026-12-21 결과 머리글 hsg-search-result-heading → usa-collection__heading)으로
// 판독 불가로 죽지 않게, 옛·새 머리글과 새 메타(Recorded Date·Volumes 권 제목)를 lib/frus_parse.js 한 곳에서 읽는지(오프라인)
try {
  const out = execFileSync(process.execPath, [new URL('./ci-frus-parser-unit.mjs', import.meta.url).pathname], { encoding: 'utf8' });
  ok(out.trim().split('\n').pop());
} catch (e) {
  const said = String((e && e.stdout) || '') + String((e && e.stderr) || '');
  bad('FRUS 결과 판독 단위 시험 실패 — ' + said.split('\n').filter((l) => l.includes('✗')).join(' / ').slice(0, 300));
}

// 43채널 표기 정합 — 랜딩·콘솔·안내·README·i18n의 채널/국가 수를 등록 원본(lib/channels.js)과 대조한다.
// (2026-12-06: 43채널로 늘린 뒤 정적 랜딩이 '9개국 30곳'을 계속 보여 준 사고를 되풀이하지 않는다)
try {
  const out = execFileSync(process.execPath, [new URL('./ci-counts.mjs', import.meta.url).pathname], { encoding: 'utf8' });
  const n = (out.match(/✓/g) || []).length;
  ok(`채널 수 표기 정합 ${n}항목(등록 원본 대조)`);
} catch (e) {
  const said = String((e && e.stdout) || '') + String((e && e.stderr) || '');
  bad('채널 수 표기 정합 실패 — ' + said.split('\n').filter((l) => l.includes('✗')).join(' / ').slice(0, 300));
}

// v5.3 채널 실패 3분류·재시도 예산 — 기관 차단(⛔)과 우리 회귀(🔴)를 가르는 규칙, 타임박스 안에서 채널이 제 사유로 실패하는지
// (2026-12-07 한국사DB WAF 차단을 🔴로 세어 health가 매일 실패한 결함 — 이슈 #537)
try {
  const out = execFileSync(process.execPath, [new URL('./ci-retry-budget-unit.mjs', import.meta.url).pathname], { encoding: 'utf8' });
  ok(out.trim().split('\n').pop());
} catch (e) {
  const said = String((e && e.stdout) || '') + String((e && e.stderr) || '');
  bad('채널 실패 분류·재시도 예산 시험 실패 — ' + said.split('\n').filter((l) => l.includes('✗')).join(' / ').slice(0, 300));
}

// v5.3 health 판정기(스크립트) — 차단·기관 점검·회귀를 가르는 규칙이 lib와 어긋나지 않는지(오프라인)
try {
  const out = execFileSync('python3', [new URL('./ci-health-watchdog-unit.py', import.meta.url).pathname], { encoding: 'utf8' });
  ok(out.trim().split('\n').pop());
} catch (e) {
  const said = String((e && e.stdout) || '') + String((e && e.stderr) || '');
  bad('health 판정기 시험 실패 — ' + said.split('\n').filter((l) => l.includes('✗')).join(' / ').slice(0, 300));
}

// v6.1 관련성 감사 — 열이 모자란 CSV 행(None 채움)에 감사 스크립트가 죽지 않는지(2026-12-10 tna '호출 실패' — 이슈 #546)
try {
  const out = execFileSync('python3', [new URL('./ci-relevance-audit-unit.py', import.meta.url).pathname], { encoding: 'utf8' });
  ok(out.trim().split('\n').pop());
} catch (e) {
  const said = String((e && e.stdout) || '') + String((e && e.stderr) || '');
  bad('관련성 감사 시험 실패 — ' + said.split('\n').filter((l) => l.includes('✗')).join(' / ').slice(0, 300));
}

// Open Agentic Web 계층(2026-12-07) — 공개 규격 파일·에이전트 네트워크·사이트 도구·MCP 브리지.
// 네트워크는 브라우저 런타임 자신의 파서·검증기로 검사한다(우리 검증기가 아니라 실제 실행 코드로 통과해야 한다).
try {
  const out = execFileSync(process.execPath, [new URL('./ci-agentic-web-unit.mjs', import.meta.url).pathname], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  ok(out.trim().split('\n').pop().replace(/^✓\s*/, ''));
} catch (e) {
  const said = String((e && e.stdout) || '') + String((e && e.stderr) || '');
  bad('Open Agentic Web 계층 검증 실패 — ' + said.split('\n').filter((l) => l.includes('✗')).join(' / ').slice(0, 300));
}

// v5.6 공개 MCP 보호(2026-12-07 감사 K-2) — IP별 요청 상한. 정상 발굴을 막지 않고, 자동 점검은 따로 세며,
// 저장소가 죽으면 통과(fail-open)시키는지 오프라인으로 본다. 43채널 팬아웃(cross_search)의 무게 계산도 함께.
try {
  const out = execFileSync(process.execPath, [new URL('./ci-ratelimit-unit.mjs', import.meta.url).pathname], { encoding: 'utf8' });
  ok(out.trim().split('\n').pop());
} catch (e) {
  const said = String((e && e.stdout) || '') + String((e && e.stderr) || '');
  bad('레이트리밋 단위 시험 실패 — ' + said.split('\n').filter((l) => l.includes('✗')).join(' / ').slice(0, 300));
}

// v5.6 CSV 내려받기 토큰 팽창 상한(감사 K-1) — 정상 링크는 열리고 압축 폭탄·깨진 토큰은 400인지(오프라인).
try {
  const out = execFileSync(process.execPath, [new URL('./ci-export-guard-unit.mjs', import.meta.url).pathname], { encoding: 'utf8' });
  ok(out.trim().split('\n').pop());
} catch (e) {
  const said = String((e && e.stdout) || '') + String((e && e.stderr) || '');
  bad('CSV 토큰 상한 시험 실패 — ' + said.split('\n').filter((l) => l.includes('✗')).join(' / ').slice(0, 300));
}

// v6.x Tool Search(경량 도구 인덱스) + Code Execution 요약 헬퍼 — 20도구 상한을 지키며 source_profile(tools)·ka://tools/index 로 제공(오프라인).
try {
  const out = execFileSync(process.execPath, [new URL('./ci-tool-index-unit.mjs', import.meta.url).pathname], { encoding: 'utf8' });
  ok(out.trim().split('\n').pop());
} catch (e) {
  const said = String((e && e.stdout) || '') + String((e && e.stderr) || '');
  bad('Tool Search·요약 단위 시험 실패 — ' + said.split('\n').filter((l) => l.includes('✗')).join(' / ').slice(0, 300));
}

process.exit(fail ? 1 : 0);
