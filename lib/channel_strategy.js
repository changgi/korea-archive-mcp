// 기관·주제별 채널 전략 + 「한국 기록물 연합검색 채널 전략 및 탐색 결과서(.doc)」 — 순수 함수 모음.
// 화면(/channels 전략 절)과 문서가 같은 계산을 쓴다. 다른 모듈을 import하지 않는다
// (scripts/ci-verify.mjs가 이 파일을 단독으로 import해 검사한다).
//
// 원칙
//   · 상태·응답시간·건수는 /api/channels/status(실호출)와 /api/channels/search(실호출) 응답에 있는 값만 쓴다.
//   · 응답하지 못한 채널은 0이 아니라 '점검 중'(—)이다 — '기록 없음'과 다르다.
//   · 지원 기능은 코드에 있는 사실만 적는다: IIIF = 자체 브리지(lib/ka_iiif.js BRIDGES + /iiif/nara·/iiif/tna + 갤러리),
//     인용 = 전 채널 3종 각주(lib/cite.js), 원문링크 = 기관이 준 기록마다 url 필드(회수 기록에서 확인).
//   · 문서는 UTF-8 BOM·A4·Word 호환 HTML(.doc)로 브라우저가 만들고 어디로도 보내지 않는다(외부 전송 0B).

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (ch) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
));
const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const avg = (xs) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);

// A4 판형 위에서 '지연'으로 부르는 기준 — lib/health_summary.js의 SLOW_MS와 같은 값(3초)
export const SLOW_MS = 3000;

// IIIF 매니페스트를 내는 채널 — 근거: lib/ka_iiif.js BRIDGES
// {heritage, much, awm, commons, nrich, ktv, kw(koreanwar), seoul, loc, dnz, naj, ea(earchive)}
// + /iiif/nara·/iiif/tna + 자체 IIIF 갤러리(gallery)
export const IIIF_KEYS = [
  'nara', 'tna', 'naj', 'earchive', 'heritage', 'much', 'awm',
  'commons', 'nrich', 'ktv', 'koreanwar', 'seoul', 'loc', 'dnz', 'gallery',
];

// 상태 접기 — 화면의 상태(green/amber/red/blocked/self/none)를 전략서의 네 가지로 접는다.
//   ok   = 정상(응답·기록 있음, 3초 이내)
//   slow = 지연(응답했지만 3초 초과 — 골든 질의 실측 ms)
//   zero = 응답·0건(연결은 되었으나 이번 질의에서 0건 — 부재가 아님)
//   down = 점검 중(조회 실패·기관 차단·미점검 — 응답하지 못함)
//   self = 자체 자산(원장·갤러리 — 상시 가동)
export const ST = { ok: '정상', slow: '지연', zero: '응답·0건', down: '점검 중', self: '자체' };

export function strategyStatus(st, { slowMs = SLOW_MS } = {}) {
  if (!st || !st.status || st.status === 'none') return 'down';
  if (st.status === 'self') return 'self';
  if (st.status === 'red' || st.status === 'blocked') return 'down';
  if (st.status === 'amber') return 'zero';
  const ms = num(st.ms);
  return ms != null && ms >= slowMs ? 'slow' : 'ok';
}

// 채널 한 줄 — 인벤토리(기관명·권역·대표질의) + 이번 상태 + 지원 기능
export function channelRows(channels = [], statusMap = {}, { slowMs = SLOW_MS, iiif = IIIF_KEYS } = {}) {
  const hasIiif = new Set(iiif);
  return (channels || []).filter((c) => c && c.key).map((c) => {
    const st = statusMap[c.key] || null;
    const s = strategyStatus(st, { slowMs });
    // 응답하지 못한 채널(점검 중)은 응답시간·건수를 비운다 — 시도 시간을 '응답'처럼 보이게 하지 않는다
    const responded = s === 'ok' || s === 'slow' || s === 'zero';
    return {
      key: c.key, name: c.name || c.key, kind: c.kind || 'intl', countryKo: c.countryKo || '',
      gold: c.gold || '', note: c.note || '', self: Boolean(c.self),
      status: st && st.status ? st.status : 'none',
      bucket: s, label: ST[s],
      ms: responded ? num(st && st.ms) : null, count: responded ? num(st && st.count) : null,
      message: (st && st.message) || '',
      iiif: hasIiif.has(c.key), link: true, cite: true, // 기록마다 url·3종 각주 — lib/cite.js
    };
  });
}

// 주제(연구 목적)별 추천 조합 — keys는 lib/channels.js ARCHIVE_META에 있는 채널만 쓴다.
// primary = 먼저 두드릴 곳, secondary = 결과가 얇거나 교차 확인이 필요할 때.
// q는 그 조합에서 실제로 결과가 나오는 대표 질의(프리셋·시연과 같은 질의).
export const STRATEGY_THEMES = [
  {
    id: 'independence', label: '독립운동·의열투쟁', labelEn: 'Independence movement', q: '유관순',
    primary: ['i815', 'gonghun', 'indy', 'oldnews', 'ktv'],
    secondary: ['much', 'earchive', 'nara', 'tna', 'frus'],
    strategy: '인물·공훈록·판결문으로 사실관계를 세우고, 당대 신문·대한뉴스로 그때의 보도를 붙인 뒤 해외 외교문서로 외부 시선을 대조합니다.',
    strategyEn: 'Build the facts from people, meritorious-service rolls and court rulings, add the reporting of the time from newspapers and Daehan News, then cross-check outside views against foreign diplomatic records.',
    tip: '판결문은 사건 단위, 공훈록은 인물 단위 — 같은 인물이라도 서훈 연도가 다르면 사건을 나눠 인용하세요.',
  },
  {
    id: 'documents', label: '고문서·왕실·족보', labelEn: 'Old documents · royal court · genealogies', q: '의궤',
    primary: ['kyudb', 'jsg', 'itkc', 'aks', 'heritage'],
    secondary: ['nrich', 'earchive', 'gallica', 'ndl', 'nlk'],
    strategy: '규장각·장서각에서 원문 계열을 확인하고, 한국고전종합DB에서 해제·번역을 붙인 뒤 국가유산포털에서 지정 문화유산과 대조합니다.',
    strategyEn: 'Check the original-document series at Gyujanggak and Jangseogak, add abstracts and translations from the Korean Classics DB, then compare with designated heritage at the National Heritage Portal.',
    tip: '한자 서명은 이체자·약자가 많습니다 — 검색은 한 글자씩 줄여 보고, 원문 이미지의 서명과 대조하세요.',
  },
  {
    id: 'public', label: '공공기록·행정', labelEn: 'Public records · administration', q: '한국전쟁',
    primary: ['archives', 'nedb', 'seoul', 'foia', 'nlk'],
    secondary: ['oldnews', 'much', 'un', 'koreanwar'],
    strategy: '국가기록원 검색·개방데이터로 중앙 기록을, 서울기록원·정보공개포털로 지방·청구 기록을 채운 뒤 신문·기념관으로 맥락을 보강합니다.',
    strategyEn: 'Fill central records from the National Archives search and open data and local and claim records from the Seoul Records Center and the information-disclosure portal, then add context from newspapers and museums.',
    tip: '정보공개포털은 본문 열람이 브라우저 전용입니다 — 원문 열람은 사람이 직접 열어 확인하고, 인용은 청구번호로 남기세요.',
  },
  {
    id: 'overseas', label: '해외 소재 한국학', labelEn: 'Korean studies abroad', q: 'Korea',
    primary: ['nara', 'tna', 'gallica', 'ia', 'loc'],
    secondary: ['ndl', 'jacar', 'naj', 'frus', 'nlna', 'europeana', 'dpla'],
    strategy: '영미권(NARA·TNA·LoC)과 프랑스(Gallica)를 먼저 보고, 일제 시기 기록은 JACAR·NAJ로 창구를 나눠 봅니다 — 표기는 기관의 언어 그대로.',
    strategyEn: 'Look first at the Anglophone archives (NARA, TNA, LoC) and France (Gallica); for the Japanese colonial period split the windows between JACAR and NAJ — spellings stay as the institutions give them.',
    tip: '외국 기관은 표기 차이가 큽니다(Seoul/Soul/Corea). 검색어를 기관 언어로 바꿔 한 번 더 두드리세요.',
  },
  {
    id: 'war-intl', label: '국제기구·정전·참전', labelEn: 'International bodies · armistice · allies', q: 'Korea armistice',
    primary: ['un', 'ia', 'commons', 'awm', 'koreanwar'],
    secondary: ['dpla', 'smithsonian', 'nara', 'tna', 'frus'],
    strategy: 'UN 정전 문서에서 공식 기록을 잡고, 참전국 기념관(호주 AWM 등)과 집계 채널(Commons·DPLA)로 부대·인물·사진을 확인합니다.',
    strategyEn: 'Anchor the official record in UN armistice documents, then confirm units, people and photographs through allied memorials (Australia’s AWM and others) and aggregators (Commons, DPLA).',
    tip: '집계 채널(Europeana·DPLA·DigitalNZ)은 원 소장처가 따로입니다 — 인용은 dataProvider·provider의 원 소장처로 하세요.',
  },
  {
    id: 'audiovisual', label: '사진·영상·시청각', labelEn: 'Photographs · film · audiovisual', q: '대한뉴스',
    primary: ['ktv', 'much', 'loc', 'awm', 'commons'],
    secondary: ['gallery', 'smithsonian', 'dpla', 'nara', 'okchf'],
    strategy: 'KTV e영상역사관에서 대한뉴스·영상을 찾고, 박물관·LoC 사진으로 장면을 보강한 뒤 IIIF 매니페스트로 원본 화질을 확인합니다.',
    strategyEn: 'Find Daehan News and films at KTV’s video archive, reinforce the scenes with museum and Library of Congress photographs, then check original resolution through IIIF manifests.',
    tip: '영상 인용은 매체·재생시간·배포 연도를 함께 적습니다 — IIIF 갤러리(30곳·100선)에는 원문 링크와 매니페스트가 함께 있습니다.',
  },
  {
    id: 'newspapers', label: '신문·잡지·기사', labelEn: 'Newspapers · magazines', q: '의병',
    primary: ['oldnews', 'nlk', 'delpher', 'gallica'],
    secondary: ['dnz', 'europeana', 'ndl', 'jacar'],
    strategy: '국내 신문(1883~1960)을 먼저 보고, 해외 신문 DB로 외신의 시선을 붙입니다 — 날짜·면 표기까지 함께 인용합니다.',
    strategyEn: 'Start with Korean newspapers (1883–1960), then attach foreign press coverage from overseas newspaper databases — cite dates and page numbers together with the record.',
    tip: '같은 사건도 신문마다 날짜가 하루씩 다릅니다 — 원문 지면의 날짜를 기준으로 삼고 검색일을 따로 적으세요.',
  },
  {
    id: 'heritage', label: '문화유산·미술', labelEn: 'Heritage · art', q: '숭례문',
    primary: ['heritage', 'much', 'nrich', 'okchf', 'artmus'],
    secondary: ['smithsonian', 'commons', 'dpla', 'gallery'],
    strategy: '국가유산청 지정정보에서 종목·시대를 확인하고, 연구DB·국외소재 문화유산으로 이동·훼손 이력을, 미술관 소장품으로 도상 자료를 봅니다.',
    strategyEn: 'Confirm the designation and period at the National Heritage Portal, trace movement and damage through research DBs and overseas Korean heritage, and look at iconography in museum collections.',
    tip: '미술관 소장품은 공공누리·PD 여부가 파일마다 다릅니다 — 재이용 조건은 레코드의 권리 문구를 그대로 남기세요.',
  },
  {
    id: 'genealogy', label: '인물·계보·문중', labelEn: 'People · lineages · clans', q: '문중',
    primary: ['aks', 'kyudb', 'jsg', 'itkc', 'gonghun'],
    secondary: ['nlk', 'earchive', 'heritage'],
    strategy: '문중·서원 고문서(172곳)에서 가문 기록을 찾고, 규장각·장서각 원문과 공훈록으로 인물 이력을 대조합니다.',
    strategyEn: 'Find family records among clan and academy old documents (172 holders), then cross-check lives against Gyujanggak and Jangseogak originals and meritorious-service rolls.',
    tip: '이름이 같은 인물이 여럿입니다 — 자손록·세거지·관직을 함께 확인해 동명이인을 가르세요.',
  },
  {
    id: 'verify', label: '원문·교차 확인(마무리)', labelEn: 'Original text · cross-check (wrap-up)', q: '흥남',
    primary: ['gallery', 'ledger', 'commons', 'ia'],
    secondary: ['europeana', 'dpla', 'dnz'],
    strategy: '앞 단계에서 찾은 기록의 원문 링크가 살아 있는지, 같은 원문이 여러 채널에서 나왔는지 마지막에 확인합니다.',
    strategyEn: 'Last, confirm that the source links found in earlier steps still open and that the same original appears in more than one channel.',
    tip: '자체 갤러리(30곳·100선)와 발견 누적 원장은 재발견 기록입니다 — 최초 소장처 인용은 원 기관으로 하세요.',
  },
];

// 주제 하나의 실측 요약 — 정상/지연/응답·0건/점검 중/자체 + 평균 응답 + IIIF 보유
export function themeSummary(theme, rowsByKey, { slowMs = SLOW_MS } = {}) {
  const pick = (keys) => (keys || []).map((k) => rowsByKey[k]).filter(Boolean);
  const all = [...pick(theme.primary), ...pick(theme.secondary)];
  const uniq = [...new Map(all.map((r) => [r.key, r])).values()];
  const bucket = { ok: 0, slow: 0, zero: 0, down: 0, self: 0 };
  const ms = [];
  let iiif = 0;
  for (const r of uniq) {
    bucket[r.bucket] = (bucket[r.bucket] || 0) + 1;
    if (r.bucket !== 'down' && r.bucket !== 'self' && r.ms != null) ms.push(r.ms);
    if (r.iiif) iiif += 1;
  }
  return {
    id: theme.id, label: theme.label, labelEn: theme.labelEn, q: theme.q, strategy: theme.strategy, strategyEn: theme.strategyEn, tip: theme.tip,
    primary: pick(theme.primary), secondary: pick(theme.secondary),
    channels: uniq, count: uniq.length, ...bucket,
    measured: uniq.length - bucket.down - bucket.self,
    avgMs: avg(ms), iiif,
    // 이 조합을 한 번에 조회할 때 쓰는 선택 목록(1차 먼저, 교차는 뒤)
    keys: [...new Set([...(theme.primary || []), ...(theme.secondary || [])])],
  };
}

export function themeRows(rows = [], { slowMs = SLOW_MS } = {}) {
  const byKey = {};
  for (const r of rows) byKey[r.key] = r;
  return STRATEGY_THEMES.map((t) => themeSummary(t, byKey, { slowMs }));
}

// 채널 전체 실측 요약 — 43채널의 네 갈래 + 권역별 + 느린 곳
export function channelSummary(rows = [], { slowMs = SLOW_MS } = {}) {
  const bucket = { ok: 0, slow: 0, zero: 0, down: 0, self: 0 };
  const byKind = {};
  const ms = [];
  const slowest = [];
  for (const r of rows) {
    bucket[r.bucket] = (bucket[r.bucket] || 0) + 1;
    const k = r.kind || 'intl';
    if (!byKind[k]) byKind[k] = { kind: k, count: 0, ok: 0, slow: 0, zero: 0, down: 0, self: 0, ms: [] };
    const g = byKind[k];
    g.count += 1; g[r.bucket] += 1;
    if (r.ms != null && r.bucket !== 'down' && r.bucket !== 'self') {
      ms.push(r.ms); g.ms.push(r.ms);
      if (r.ms >= slowMs) slowest.push({ key: r.key, name: r.name, ms: r.ms });
    }
  }
  const kinds = Object.values(byKind).map((g) => ({
    kind: g.kind, count: g.count, ok: g.ok, slow: g.slow, zero: g.zero, down: g.down, self: g.self,
    measured: g.count - g.down - g.self, avgMs: avg(g.ms), maxMs: g.ms.length ? Math.max(...g.ms) : null,
  }));
  return {
    total: rows.length, ...bucket,
    measured: bucket.ok + bucket.slow + bucket.zero,
    slowMs, avgMs: avg(ms), maxMs: ms.length ? Math.max(...ms) : null,
    iiif: rows.filter((r) => r.iiif).length,
    kinds, slowest: slowest.sort((a, b) => b.ms - a.ms).slice(0, 5),
  };
}

const KIND_KO = { domestic: '국내', intl: '국외', aggregator: '집계', intlOrg: '국제기구', self: '자체 자산' };
export const kindKo = (k) => KIND_KO[k] || '국외';

// KST 고정(서머타임 없음) — 문서에 남는 시각은 언제나 한국 시각
export function kstStamp(iso) {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return String(iso || '');
  const k = new Date(d.getTime() + 9 * 3600e3);
  const p = (n) => String(n).padStart(2, '0');
  return `${k.getUTCFullYear()}-${p(k.getUTCMonth() + 1)}-${p(k.getUTCDate())} ${p(k.getUTCHours())}:${p(k.getUTCMinutes())}:${p(k.getUTCSeconds())}`;
}
const kstDate = (iso) => {
  const s = kstStamp(iso);
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10).replace(/-/g, '. ') + '.' : s;
};

export function strategyDocFileName(iso) {
  const stamp = kstStamp(iso).replace(/[-:]/g, '').replace(' ', '_');
  return `KOREA_ARCHIVE_채널전략_탐색결과서_${stamp}.doc`;
}

const msTxt = (ms) => (num(ms) == null ? '—' : ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${ms}ms`);
const pct = (n, total) => (total ? `${((n / total) * 100).toFixed(0)}%` : '—');
const dotCls = (b) => (b === 'ok' ? 'green' : b === 'slow' ? 'amber' : b === 'zero' ? 'amber' : b === 'self' ? 'self' : 'red');

// ── 문서 본문 ───────────────────────────────────────────────────────────────
// channels : channelRows() 결과(43줄)
// themes   : themeRows() 결과(주제 10)
// summary  : channelSummary() 결과
// search   : /api/channels/search 응답(화면의 이번 탐색) 또는 null
// meta     : { org, author } — 결재란·작성란에만 쓴다(빈 값이면 빈 줄)
export function buildChannelStrategyDoc({
  channels = [], themes = [], summary = null, search = null, meta = {},
  measuredAt = '', generatedAt = '', origin = '', sourceLabel = '',
} = {}) {
  const at = kstStamp(generatedAt);
  const measured = measuredAt ? kstStamp(measuredAt) : '—';
  const sum = summary || channelSummary(channels);
  const total = channels.length;

  const statusRows = [
    ['ok', '정상', '골든 질의에 기록으로 응답(3초 이내)'],
    ['slow', '지연', `응답했지만 ${Math.round(SLOW_MS / 1000)}초 초과 — 같은 조회를 한 번 더`],
    ['zero', '응답·0건', '연결은 되었으나 이번 질의에서 0건 — 부재가 아님'],
    ['down', '점검 중', '조회 실패·기관 차단·미점검 — 기록 없음과 다름'],
    ['self', '자체', '원장·갤러리(상시 가동)'],
  ].map(([k, label, why]) => `<tr><td>${esc(label)}</td><td class="n">${esc(sum[k] || 0)}</td><td class="n">${esc(pct(sum[k] || 0, total))}</td><td>${esc(why)}</td></tr>`).join('');

  const kindRows = (sum.kinds || []).map((g) => `<tr><td>${esc(kindKo(g.kind))}</td><td class="n">${esc(g.count)}</td>`
    + `<td class="n">${esc(g.ok)}</td><td class="n">${esc(g.slow)}</td><td class="n">${esc(g.zero)}</td><td class="n">${esc(g.down)}</td>`
    + `<td class="n">${g.avgMs != null ? esc(msTxt(g.avgMs)) : '—'}</td><td class="n">${g.maxMs != null ? esc(msTxt(g.maxMs)) : '—'}</td></tr>`).join('');

  const slowRows = (sum.slowest || []).length
    ? sum.slowest.map((s, i) => `<tr><td class="n">${i + 1}</td><td class="ch">${esc(s.key)}</td><td>${esc(s.name)}</td><td class="n">${esc(s.ms.toLocaleString('ko-KR'))}ms</td></tr>`).join('')
    : '<tr><td colspan="4">이번 실측에서 지연으로 접힌 채널이 없습니다.</td></tr>';

  const chip = (r) => `<span class="chip"><i class="dot ${dotCls(r.bucket)}"></i>${esc(r.key)}${r.ms != null ? ` <em>${esc(msTxt(r.ms))}</em>` : ''}</span>`;

  // 4절 — 주제별 추천 조합
  const themeBlocks = (themes || []).map((t, i) => {
    const p = t.primary.map(chip).join(' ');
    const s = t.secondary.map(chip).join(' ');
    return `<table class="theme">
<thead><tr><th colspan="2">${i + 1}. ${esc(t.label)} <span class="q">대표 질의 ‘${esc(t.q)}’</span></th></tr></thead>
<tbody>
<tr><th class="w">1차</th><td>${p || '—'}</td></tr>
<tr><th class="w">교차</th><td>${s || '—'}</td></tr>
<tr><th class="w">전략</th><td>${esc(t.strategy)}</td></tr>
<tr><th class="w">요약</th><td>조합 ${esc(t.count)}곳 · 정상 ${esc(t.ok)} · 지연 ${esc(t.slow)} · 응답·0건 ${esc(t.zero)} · 점검 중 ${esc(t.down)}${t.self ? ` · 자체 ${esc(t.self)}` : ''}${t.avgMs != null ? ` · 평균 ${esc(msTxt(t.avgMs))}` : ''} · IIIF ${esc(t.iiif)}곳</td></tr>
<tr><th class="w">요령</th><td class="fine">${esc(t.tip)}</td></tr>
</tbody></table>`;
  }).join('');

  // 5절 — 채널별 실측 상세(인벤토리 순서 = 화면의 권역 순서)
  const channelTable = (channels || []).map((r, i) => `<tr>
<td class="n">${i + 1}</td><td class="ch">${esc(r.key)}</td><td>${esc(r.name)}</td><td>${esc(r.countryKo || kindKo(r.kind))}</td>
<td class="st-${esc(r.bucket)}">${esc(r.label)}</td><td class="n">${r.ms != null ? esc(r.ms.toLocaleString('ko-KR')) : '—'}</td>
<td class="n">${r.count != null ? esc(r.count) : '—'}</td><td class="yn">${r.link ? '✓' : '—'}</td><td class="yn">${r.iiif ? '✓' : '—'}</td><td class="yn">✓</td>
<td>${esc(r.gold || (r.self ? '상시 가동' : ''))}</td></tr>`).join('');

  // 원문 링크 실측 — 이번 탐색에서 회수한 기록에 URL이 붙어 있었는지(0건과 조회 불가 구분과 같은 원칙)
  const gotRecs = (search && search.ok && search.records) || [];
  const gotUrl = gotRecs.filter((r) => /^https?:\/\//i.test(String((r && r.url) || ''))).length;
  const urlNote = gotRecs.length
    ? `이번 탐색에서 회수한 기록 <b>${esc(gotRecs.length)}</b>건 중 <b>${esc(gotUrl)}</b>건에 원문 링크가 있었습니다${gotUrl === gotRecs.length ? ' (전부)' : ' — 링크가 없는 기록은 기관 안내 페이지로 표시합니다'}.`
    : '이번 탐색에서 회수된 기록이 없어 원문 링크 제공을 실측으로 확인하지는 못했습니다(기관이 응답하면 기록마다 원문 URL을 함께 표시합니다).';

  // 6절 — 이번 탐색 결과
  let searchBlock;
  if (search && search.ok) {
    const chs = (search.channels || []);
    const recs = (search.records || []);
    const responded = chs.filter((c) => num(c.count) != null);
    const hits = responded.filter((c) => c.count > 0).sort((a, b) => b.count - a.count);
    const zeros = responded.filter((c) => c.count === 0);
    const reds = chs.filter((c) => num(c.count) == null);
    const chRows = chs.map((c) => {
      const responded2 = num(c.count) != null;
      return `<tr><td class="ch">${esc(c.key)}</td><td>${esc(c.name || c.key)}</td>`
        + `<td class="n">${responded2 ? esc(c.count) : '—'}</td><td>${responded2 ? (c.count > 0 ? '응답' : '0건(확정)') : '응답 없음'}</td></tr>`;
    }).join('');
    const recRows = recs.slice(0, 40).map((r, i) => {
      const url = /^https?:\/\//i.test(String(r.url || '')) ? r.url : '';
      return `<tr><td class="n">${i + 1}</td>`
        + `<td>${url ? `<a href="${esc(url)}">${esc(r.title || '(제목 없음)')}</a>` : esc(r.title || '(제목 없음)')}</td>`
        + `<td>${esc(r.inst || (r.sources || [])[0] || '')}</td><td>${esc(r.date || '연도 미상')}</td><td class="id">${esc(r.id || '—')}</td></tr>`;
    }).join('');
    const first = recs.find((r) => r && r.cite) || null;
    const citeBlock = first ? `<div class="cite"><p class="cn">인용 예시 — ${esc(first.title || '(제목 없음)')}</p>
<p><b>① KCI 학술 각주</b> ${esc(first.cite.kci || '—')}</p>
<p><b>② 공문서 출처 표기</b> ${esc(first.cite.doc || '—')}</p>
<p><b>③ BibTeX</b></p><pre>${esc(first.cite.bibtex || '—')}</pre></div>` : '';
    searchBlock = `<table class="meta-t">
<tr><th>검색어</th><td><b>${esc(clean(search.query))}</b></td></tr>
<tr><th>검색 일시</th><td>${esc(kstStamp(search.measuredAt))} KST${search.cached ? ' (서버 10분 캐시)' : ''}</td></tr>
<tr><th>검색 범위</th><td>${esc(search.scopeLabel || '전체')} · 채널 <b>${esc(search.sourcesRequested != null ? search.sourcesRequested : chs.length)}</b>곳 실호출</td></tr>
<tr><th>결과</th><td>병합 <b>${esc(search.total != null ? search.total : 0)}</b>건 · 문서 수록 <b>${esc(recs.length)}</b>건 · 응답 ${esc(hits.length)} · 0건(확정) ${esc(zeros.length)} · 응답 없음 ${esc(reds.length)}</td></tr>
</table>
<p class="cap">표. 채널별 회신 건수 (— 는 응답하지 못한 채널 — 0건과 다름)</p>
<table class="ch-t"><thead><tr><th class="ch">채널</th><th>기관</th><th class="n">건수</th><th>상태</th></tr></thead><tbody>${chRows}</tbody></table>
${recs.length ? `<p class="cap">표. 이번 탐색에서 회수한 기록 ${esc(recs.length)}건${(search.total || 0) > recs.length ? ` (병합 ${esc(search.total)}건 중 앞 ${esc(recs.length)}건 — 도구 응답 24KB 상한)` : ''}</p>
<table class="rec-t"><thead><tr><th class="n">No.</th><th>자료명</th><th>소장기관</th><th>생산연대</th><th class="id">식별번호</th></tr></thead><tbody>${recRows}</tbody></table>
${citeBlock}` : '<p class="warn">이번 탐색에서는 회수된 기록이 없습니다. 기관 점검·표기 차이일 수 있으니 다른 표기로 다시 확인해 주세요(0건은 부재가 아닙니다).</p>'}`;
  } else {
    searchBlock = '<p class="warn">이 문서에는 채널 현황·전략만 실렸습니다 — 이번 문서 생성 시점에 통합검색 결과가 없었습니다. 화면에서 통합검색을 한 번 실행한 뒤 다시 내려받으면 그 결과(검색어·건수·기록·인용)가 6절에 함께 실립니다.</p>';
  }

  const org = clean(meta.org);
  const author = clean(meta.author);
  const title = clean(meta.title) || '한국 기록물 연합검색 채널 전략 및 탐색 결과서';

  return `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40" lang="ko">
<head>
<meta charset="utf-8">
<meta name="ProgId" content="Word.Document">
<meta name="Generator" content="KOREA ARCHIVE 채널 전략서">
<title>${esc(title)}</title>
<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom><w:DoNotOptimizeForBrowser/></w:WordDocument></xml><![endif]-->
<style>
@page WordSection1 { size:21.0cm 29.7cm; margin:1.8cm 1.5cm 1.8cm 1.5cm; }
div.WordSection1 { page:WordSection1; }
body { font-family:'맑은 고딕','Malgun Gothic','Apple SD Gothic Neo',sans-serif; font-size:10pt; color:#1a1611; line-height:1.55; }
h1 { font-size:20pt; margin:0 0 3pt; letter-spacing:-.5pt; }
h2 { font-size:13pt; margin:16pt 0 6pt; padding-bottom:3pt; border-bottom:1.2pt solid #1a1611; page-break-after:avoid; }
h3 { font-size:11pt; margin:11pt 0 4pt; }
p { margin:3pt 0; }
.sub { color:#6f6557; font-size:9.5pt; }
.cap { color:#3d352b; font-size:8.5pt; margin:6pt 0 2pt; }
.meta-t { border-collapse:collapse; width:100%; margin:4pt 0 10pt; font-size:9.5pt; }
.meta-t th { width:20%; text-align:left; background:#efe7d6; border:0.5pt solid #b7ab95; padding:3pt 5pt; }
.meta-t td { border:0.5pt solid #b7ab95; padding:3pt 5pt; }
table { border-collapse:collapse; width:100%; margin:5pt 0 8pt; font-size:8.6pt; }
th, td { border:0.5pt solid #b7ab95; padding:2.6pt 3.6pt; vertical-align:top; word-break:break-all; }
th { background:#efe7d6; font-weight:bold; text-align:left; }
th.n, td.n { text-align:right; white-space:nowrap; }
td.ch { font-family:Consolas,'Courier New',monospace; font-size:8pt; white-space:nowrap; }
td.id { font-size:8pt; }
td.yn { text-align:center; white-space:nowrap; }
td.st-ok { color:#255f3e; font-weight:bold; }
td.st-slow { color:#8a6218; font-weight:bold; }
td.st-zero { color:#8a6218; }
td.st-down { color:#8a2f2b; font-weight:bold; }
td.st-self { color:#4a5d73; }
.theme { page-break-inside:avoid; }
.slow-t th:nth-child(1), .slow-t td:nth-child(1) { width:8%; }
.slow-t th:nth-child(2), .slow-t td:nth-child(2) { width:13%; }
.slow-t th:nth-child(4), .slow-t td:nth-child(4) { width:14%; }
.theme th.w { width:12%; background:#f6f1e6; white-space:nowrap; }
.theme thead th { background:#e6dbc4; font-size:9.6pt; }
.theme .q { font-weight:normal; color:#6d2427; font-size:9pt; margin-left:6pt; }
.chip { display:inline-block; border:0.5pt solid #cfc3ab; border-radius:8pt; padding:1pt 6pt; margin:1pt 2pt 1pt 0; font-size:8.2pt; background:#faf6ec; }
.chip em { font-style:normal; color:#6f6557; font-size:7.6pt; }
.dot { display:inline-block; width:5pt; height:5pt; border-radius:50%; margin-right:3.5pt; vertical-align:1pt; }
.dot.green { background:#2f7d4f; } .dot.amber { background:#a9771b; } .dot.red { background:#a5322f; } .dot.self { background:#5a6b7a; }
.warn { color:#8a2f2b; background:#fbeeec; border:0.5pt solid #e8c7c3; padding:5pt 7pt; }
.fine { color:#5b5346; font-size:8.6pt; }
.cite { border-left:2pt solid #cfc3ab; padding:2pt 0 2pt 7pt; margin:6pt 0; page-break-inside:avoid; }
.cite p { margin:2pt 0; font-size:9pt; }
.cite p.cn { font-weight:bold; color:#6d2427; }
.cite pre { font-family:Consolas,'Courier New',monospace; font-size:8pt; background:#faf6ec; border:0.5pt solid #e2d9c7; padding:4pt 6pt; margin:2pt 0 4pt; white-space:pre-wrap; word-break:break-all; }
ol, ul { margin:3pt 0 6pt 16pt; padding:0; }
li { margin:2pt 0; }
.hr { border-top:0.8pt solid #cfc3ab; margin:14pt 0 8pt; }
.ap { width:62%; margin:10pt 0 0 auto; font-size:9.5pt; }
.ap th { text-align:center; width:33%; background:#efe7d6; }
.ap td { height:44pt; }
.ap td.dt { height:auto; text-align:center; font-size:8.6pt; color:#3d352b; }
.sign-t { width:100%; margin-top:14pt; font-size:9.5pt; page-break-inside:avoid; }
.sign-t th { width:16%; background:#efe7d6; }
.ap { page-break-inside:avoid; }
.approval-block { page-break-inside:avoid; }
a { color:#1a4f8a; }
</style>
</head>
<body>
<div class="WordSection1">

<h1>${esc(title)}</h1>
<p class="sub">국내·국외 기록관 ${esc(total)}개 채널 실측 현황 · 기관·주제별 검색 전략 · 탐색 결과 · 생성 ${esc(at)} KST</p>

<table class="meta-t">
<tr><th>문서 성격</th><td>채널 가용성 실측 + 기관·주제별 검색 전략 + 이번 탐색 결과를 한 장에 묶은 <b>내부 검토용 전략서</b></td></tr>
<tr><th>기준 실측</th><td>${esc(measured)} KST · source_profile(&apos;health&apos;) 골든 질의 실호출${sourceLabel ? ` · ${esc(sourceLabel)}` : ''}</td></tr>
<tr><th>대상 채널</th><td>${esc(total)}곳 = 국내 ${esc(channels.filter((r) => r.kind === 'domestic').length)} · 국외 ${esc(channels.filter((r) => r.kind !== 'domestic' && r.kind !== 'self').length)} · 자체 ${esc(channels.filter((r) => r.kind === 'self').length)} (같은 기관의 다른 창구는 따로 셈)</td></tr>
<tr><th>가용성</th><td>정상 <b>${esc(sum.ok)}</b> · 지연 <b>${esc(sum.slow)}</b> · 응답·0건 <b>${esc(sum.zero)}</b> · 점검 중 <b>${esc(sum.down)}</b>${sum.self ? ` · 자체 <b>${esc(sum.self)}</b>` : ''} · 평균 응답 <b>${sum.avgMs != null ? esc(msTxt(sum.avgMs)) : '—'}</b></td></tr>
<tr><th>재현 주소</th><td>${esc(origin ? `${origin}/channels` : '/channels')} · MCP ${esc(origin ? `${origin}/api/mcp` : '/api/mcp')}</td></tr>
</table>

<h2>1. 목적과 범위</h2>
<p>이 문서는 <b>어느 기관에 어떤 주제의 기록이 있고, 지금 그 기관이 응답하는지</b>를 한눈에 보고 검색 순서를 정하기 위한 전략서입니다. 화면(/channels)의 실시간 상태판·통합검색과 같은 값을 쓰며, 순위·평가가 아니라 <b>실측 사실과 검색 순서</b>를 적습니다.</p>
<ul>
<li>값의 출처: 상태·응답시간은 <code>source_profile(institution=&apos;health&apos;)</code> 실호출(채널별 골든 질의), 건수·기록은 <code>cross_search(format=&apos;csv&apos;)</code> 실호출 응답 머리줄과 본문.</li>
<li>화면·문서가 만든 수치는 없습니다 — 기관이 준 제목·연대·소장 계열·원문 링크 그대로입니다.</li>
<li><b>0</b>은 응답했지만 0건, <b>—</b>는 응답하지 못함(점검 중)입니다 — 0건과 조회 불가는 다릅니다.</li>
<li>이 문서는 브라우저가 만들고 <b>어디로도 전송하지 않습니다</b>(외부 전송 0B). 저장·업로드는 사용자가 정합니다.</li>
</ul>

<h2>2. 실측 기준과 방법</h2>
<ul>
<li><b>정상</b> = 골든 질의에 기록으로 응답(3초 이내) · <b>지연</b> = 응답했지만 ${esc(Math.round(SLOW_MS / 1000))}초 초과 · <b>응답·0건</b> = 연결은 되었으나 0건 · <b>점검 중</b> = 조회 실패·기관 차단·미점검.</li>
<li>상태는 &lsquo;핑이 살아 있나&rsquo;가 아니라 <b>그 기관에서 실제 기록이 나오나</b>로 잽니다(채널별 대표 질의 — 5절 표의 ‘대표 질의’).</li>
<li>기관이 접근을 거부하면 위장·프록시로 우회하지 않고 <b>기관 차단</b>으로 그대로 적습니다(우회는 기록의 신뢰를 깨뜨립니다).</li>
<li>한 번의 조회에서 기관당 회신은 최대 2건을 요청하므로, 표의 2는 &lsquo;2건 이상&rsquo;일 수 있습니다. 도구 응답은 24KB 상한이 있어 목록 일부가 잘릴 수 있습니다(건수는 머리줄 그대로).</li>
<li>같은 원문이 여러 채널에서 나오면 한 건으로 병합하고, 인용은 첫 소장처를 기준으로 합니다.</li>
</ul>

<h2>3. 가용성 요약</h2>
<p class="cap">표. 상태별 채널 수 (${esc(total)}곳 기준)</p>
<table><thead><tr><th>상태</th><th class="n">채널</th><th class="n">비율</th><th>뜻</th></tr></thead><tbody>${statusRows}</tbody></table>
<p class="cap">표. 권역별 가용성·응답시간</p>
<table><thead><tr><th>권역</th><th class="n">채널</th><th class="n">정상</th><th class="n">지연</th><th class="n">0건</th><th class="n">점검 중</th><th class="n">평균</th><th class="n">최대</th></tr></thead><tbody>${kindRows}</tbody></table>
<p class="cap">표. 응답이 느린 채널 (이번 실측 상위 ${esc((sum.slowest || []).length)}곳)</p>
<table class="slow-t"><thead><tr><th class="n">순위</th><th class="ch">채널</th><th>기관</th><th class="n">응답</th></tr></thead><tbody>${slowRows}</tbody></table>

<h2>4. 기관·주제별 추천 채널 조합</h2>
<p class="fine">1차 = 먼저 두드릴 곳, 교차 = 결과가 얇거나 사실관계를 확인해야 할 때. 채널 옆 <b>회색 숫자</b>는 이번 실측 응답시간, 점은 상태(초록 정상 · 주황 지연·0건 · 빨강 점검 중 · 회색 자체)입니다. 같은 채널이 여러 주제에 나오는 것은 정상입니다(한 기관이 여러 주제에 걸칩니다).</p>
${themeBlocks}

<h2>5. 채널별 실측 상세</h2>
<p class="fine">원문링크 = 기관이 준 기록마다 원문 URL(회수 기록에서 확인) · IIIF = 자체 IIIF 매니페스트 브리지(/iiif/…) · 인용 = 카드마다 1클릭 3종 각주(KCI·공문서·BibTeX). 점검 중인 채널은 응답시간·건수를 비웁니다(응답이 아니므로). 상태·응답은 3절과 같은 실측입니다. ${urlNote}</p>
<p class="cap">표. ${esc(total)}개 채널 — 상태 · 응답시간 · 지원 기능</p>
<table><thead><tr><th class="n">No.</th><th class="ch">채널</th><th>기관</th><th>권역</th><th>상태</th><th class="n">응답(ms)</th><th class="n">건수</th><th class="n">원문링크</th><th class="n">IIIF</th><th class="n">인용</th><th>대표 질의</th></tr></thead>
<tbody>${channelTable}</tbody></table>

<h2>6. 탐색 결과</h2>
${searchBlock}

<h2>7. 활용 절차</h2>
<ol>
<li><b>주제를 고른다</b> — 4절에서 연구 목적에 맞는 조합을 집는다(예: 독립운동 → i815·gonghun·indy·oldnews·ktv).</li>
<li><b>1차 채널만 먼저 조회한다</b> — 화면의 통합검색에서 채널을 선택해 같은 질의를 보낸다(빠르고, 기관 부담이 적다).</li>
<li><b>결과가 얇으면 교차 채널로 넓힌다</b> — 0건·점검 중인 채널은 다른 창구(같은 기관의 다른 채널·집계 채널)로 대체한다.</li>
<li><b>원문을 확인한다</b> — 원문 링크·IIIF로 기관 원문의 서지·연대·식별번호를 대조한다(문서의 값은 기관 응답 그대로이므로 개정될 수 있다).</li>
<li><b>인용은 3종 중 하나를 골라 그대로 쓴다</b> — KCI 학술 각주·공문서 출처 표기·BibTeX. 저자·연도를 지어내지 않는다(없으면 ‘연도 미상’).</li>
</ol>

<h2>8. 결재</h2>
<div class="approval-block">
<table class="sign-t">
<tr><th>작성</th><td>${org ? esc(org) : '&nbsp;'} ${author ? `· ${esc(author)}` : ''}</td><th>작성일</th><td>${esc(kstDate(generatedAt))}</td></tr>
</table>
<table class="ap">
<tr><th>담당</th><th>검토</th><th>승인</th></tr>
<tr><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td></tr>
<tr><td class="dt">${esc(kstDate(generatedAt))}</td><td class="dt">&nbsp;</td><td class="dt">&nbsp;</td></tr>
</table>
</div>

<div class="hr"></div>
<p class="fine">KOREA ARCHIVE 통합검색 (korea-archive-mcp) · ${esc(at)} KST 생성 · A4 · UTF-8 BOM · 실물 기록만 · 원문 대조 · 출처 명시 · 정정 공개.<br>
값은 도구 호출 원문에서만 가져왔고, 이 파일은 브라우저에서 생성되어 어디로도 전송되지 않았습니다(외부 전송 0B).<br>
Methodology: Song, Chang-Gi (2026), National Archives of Korea · MIT</p>

</div>
</body>
</html>`;
}
