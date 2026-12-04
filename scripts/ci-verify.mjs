#!/usr/bin/env node
// CI 정적 검증: 도구 20종·설명 길이(PlayMCP 1024자)·TOPICS 정규식 컴파일·24KB 가드 존재·
// MCP 풀스펙(prompts/list·resources/list 등록 — 이름·설명 길이·인자↔스키마 일치·URI·mimeType·텍스트 반환).
import fs from 'fs';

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

process.exit(fail ? 1 : 0);
