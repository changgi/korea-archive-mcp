#!/usr/bin/env node
// 채널 수 표기 정합 시험 — 화면·문서·콘솔에 적힌 채널/국가 수를 등록 원본(lib/channels.js)과 대조한다.
// 배경(2026-12-06): 43채널로 늘린 뒤 정적 랜딩(docs/index.html)이 옛 문구 '9개국 30곳'을 계속 보여 주었다.
//   채널은 lib/channels.js에서 계산되지만 정적 HTML의 문장은 사람이 쓰므로, 숫자가 어긋나면 CI가 잡는다.
// 규칙: '30곳 탐방'·'30곳·100선'은 시리즈 이름이라 그대로 둔다(수집처 30곳을 다룬 콘텐츠). 서비스 범위를 말하는
//       '9개국·30곳·30개 문서고·30개 채널·42개 채널'은 금지어다.
import fs from 'fs';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const { inventory } = await import('../lib/channels.js');
const inv = inventory();

let fail = 0;
const bad = (m) => { console.error('✗', m); fail++; };
const ok = (m) => console.log('✓', m);

// 1) 기준값 — 등록 원본에서 계산
const total = inv.total;
const kr = inv.kr;
const self = inv.self;
const intl = inv.intl;
const countries = inv.countries;
if (total === 43 && kr === 20 && intl === 21 && self === 2 && countries === 8) {
  ok(`기준값 — ${total}채널 (국내 ${kr} · 국외 ${intl} · 자체 ${self}) · ${countries}개국`);
} else {
  bad(`기준값이 43채널 기준과 다름: ${total}/${kr}/${intl}/${self}/${countries}`);
}

// 2) 금지어 — 옛 서비스 범위 문구가 남아 있으면 실패
const FILES = [
  'docs/index.html', 'docs/examples.html', 'docs/series.html', 'docs/series100.html', 'docs/console.html',
  'docs/iiif.html', 'docs/kv.html', 'public/help.html', 'public/help-en.html',
  'README.md', 'MAINTAINING.md', 'lib/i18n.js', 'lib/channels.js', 'lib/channel_status.js',
  'app/page.jsx', 'app/channels/page.jsx',
];
const BANNED = [
  '9개국', '9 countries',
  '30개 문서고', '30개 수집 채널', '30개 채널', '30채널', '30소스', '30 sources',
  '42개 채널', '42개 기관', '42 channels', '42 institutions',
  '30 institutions at once', '30 archives at home',
];
for (const p of FILES) {
  const s = read(p);
  for (const b of BANNED) {
    const i = s.indexOf(b);
    if (i >= 0) bad(`${p}: 옛 표기 '${b}' — ${s.slice(Math.max(0, i - 40), i + 40).replace(/\n/g, ' ')}`);
  }
}
if (!fail) ok(`금지어 ${BANNED.length}종 — ${FILES.length}개 파일에 없음`);

// 2-b) 골든은 예외 — '9개국 30개'·'^30채널 헬스체크'는 옛 출력을 잡는 must_not이다(지우면 가드가 사라진다)
{
  const g = JSON.parse(read('tests/golden.json'));
  const mustNot = g.cases.flatMap((c) => c.must_not || []);
  mustNot.includes('9개국 30개') && mustNot.includes('^30채널 헬스체크')
    ? ok('골든 — 옛 채널 수 표기를 잡는 must_not 유지')
    : bad('골든 must_not에서 옛 채널 수 가드가 사라짐');
}

// 3) '30곳'은 시리즈 이름에서만 — 서비스 범위 문장에 남으면 실패
const SERIES = ['30곳 탐방', '30곳·100선', '30곳 문서고 탐방', '30곳 전부', '30곳 탐방 시리즈'];
for (const p of ['docs/index.html', 'docs/examples.html', 'docs/console.html']) {
  const s = read(p);
  let t = s;
  for (const a of SERIES) t = t.split(a).join('');
  if (t.includes('30곳')) bad(`${p}: 서비스 범위에 '30곳'이 남음`);
}

// 4) 랜딩 — 8개국 43개 채널 문장 + 기관 카드의 국가별 수가 등록 원본과 일치
{
  const s = read('docs/index.html');
  s.includes('8개국 43개 채널') ? ok('랜딩 — "8개국 43개 채널" 문장') : bad('랜딩에 "8개국 43개 채널" 문장 없음');
  const cnt = [...s.matchAll(/class="cnt">(\d+)개 채널/g)].map((m) => Number(m[1]));
  const want = inv.groups.map((g) => g.count).sort((a, b) => a - b);
  const got = [...cnt].sort((a, b) => a - b);
  cnt.length === inv.groups.length && JSON.stringify(got) === JSON.stringify(want)
    ? ok(`랜딩 — 기관 카드 ${cnt.length}국, 국가별 수 ${got.join('/')} = 등록 원본`)
    : bad(`랜딩 기관 카드 수 불일치: 화면 ${got.join('/')} ≠ 원본 ${want.join('/')}`);
  cnt.reduce((a, b) => a + b, 0) === total ? ok(`랜딩 — 카드 합계 ${total}채널`) : bad(`랜딩 카드 합계 ${cnt.reduce((a, b) => a + b, 0)} ≠ ${total}`);
}

// 5) 콘솔 — 범위 선택지 세 수가 국내·국외·전체와 일치
{
  const s = read('docs/console.html');
  const check = [
    [`전체 ${total}채널`, '전체'],
    [`국내 ${kr}채널`, '국내'],
    [`국외 ${intl}채널`, '국외'],
  ];
  for (const [needle, name] of check) (s.includes(needle) ? ok(`콘솔 — ${name} ${needle}`) : bad(`콘솔 범위 선택지에 '${needle}' 없음`));
  const n = [...s.matchAll(/scope === 'all' \? (\d+) : scope === 'kr' \? (\d+) : (\d+)/g)][0];
  n && Number(n[1]) === total && Number(n[2]) === kr && Number(n[3]) === intl
    ? ok('콘솔 — 진행 표시의 채널 수(all·kr·intl)')
    : bad(`콘솔 진행 표시 채널 수가 기준값과 다름: ${n ? n.slice(1).join('/') : '패턴 없음'}`);
}

// 6) 안내 페이지 — 국문·영문이 같은 수(43)를 말하는지
for (const [p, needle] of [['public/help.html', '43개 채널'], ['public/help-en.html', '43 channels']]) {
  read(p).includes(needle) ? ok(`${p} — ${needle}`) : bad(`${p}에 '${needle}' 없음`);
}

// 7) 스냅샷 — 첫 화면·콘솔 폴백이 등록 원본과 같은 총계를 말하는지(측정 수는 42일 수 있다: 자체 원장은 대표 질의 없음)
for (const p of ['docs/channels-inventory.json', 'public/channels-status-snapshot.json', 'docs/channels-health-snapshot.json']) {
  const d = JSON.parse(read(p));
  if (p.endsWith('inventory.json')) {
    d.total === total && d.countries === countries ? ok(`스냅샷 — ${p} ${d.total}채널·${d.countries}개국`) : bad(`${p}: ${d.total}채널/${d.countries}개국 ≠ 기준`);
  } else {
    const m = (d.source || '').match(/등록 (\d+)개 채널 중 대표 질의가 있는 (\d+)개/);
    const chN = Object.keys(d.channels || {}).length;
    m && Number(m[1]) === total && Number(m[2]) === chN
      ? ok(`스냅샷 — ${p} 등록 ${total} · 실측 ${chN}`)
      : bad(`${p}: source '${String(d.source).slice(0, 60)}' · 채널 ${chN}`);
  }
}

// 8) KO/EN — 사전 키 누락 0, 채널 전략 주제·프리셋마다 영문 이름이 있는지(영어 화면에 한글 제목이 남지 않게)
{
  const { STR } = await import('../lib/i18n.js');
  const { STRATEGY_THEMES } = await import('../lib/channel_strategy.js');
  const { RESEARCH_PRESETS } = await import('../lib/presets.js');
  const miss = Object.keys(STR.ko).filter((k) => !(k in STR.en));
  miss.length === 0 ? ok(`KO/EN 사전 — ${Object.keys(STR.ko).length}키 모두 영문 있음`) : bad(`영문 누락 키 ${miss.length}: ${miss.slice(0, 6).join(',')}`);
  const noEn = STRATEGY_THEMES.filter((t) => !t.labelEn || !t.strategyEn).map((t) => t.id);
  noEn.length === 0 ? ok(`전략 주제 ${STRATEGY_THEMES.length}종 — 영문 이름·설명 있음`) : bad(`전략 주제 영문 없음: ${noEn.join(',')}`);
  const pNo = RESEARCH_PRESETS.filter((p) => !p.labelEn).map((p) => p.id);
  pNo.length === 0 ? ok(`프리셋 ${RESEARCH_PRESETS.length}종 — 영문 이름 있음`) : bad(`프리셋 영문 없음: ${pNo.join(',')}`);
}

process.exit(fail ? 1 : 0);
