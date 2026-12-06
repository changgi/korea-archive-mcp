// 다중 키워드 비교표 + 연구 조사 보고서(.doc) 생성 — lib/cite.js와 같이 순수 함수다.
// 브라우저가 /api/channels/search 응답(실호출)만 모아 여기서 문서를 만든다: 서버 저장·외부 전송 없음.
//   · compareMatrix()      화면 표·보고서 표가 같은 계산을 쓴다(채널 × 키워드 건수)
//   · buildResearchReport() Word 호환 HTML(.doc) — 표·검색 결과·3종 인용 각주를 한 문서로
//   · reportFileName()      내려받기 파일 이름
//   · buildSearchDoc()      통합검색 1회 결과의 '조사 결과 공문서'(.doc) — 검색어·일시·채널별 건수·항목 표·KCI 각주
//   · searchDocFileName()   그 문서의 파일 이름
// 원칙: 값은 응답에 있는 것만. 없는 건수를 0으로 바꾸지 않는다(응답 없음 = '—').
// 연표(연대 분포)는 호출하는 쪽이 lib/timeline.js로 계산해 timeline으로 넘긴다 —
// 이 파일은 다른 모듈을 import하지 않는 순수 함수여야 한다(scripts/ci-verify.mjs가 단독 실행한다).

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (ch) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
));

const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();

// KST 고정(서머타임 없음) — 문서에 남는 시각은 언제나 한국 시각
export function kstStamp(iso) {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return String(iso || '');
  const k = new Date(d.getTime() + 9 * 3600e3);
  const p = (n) => String(n).padStart(2, '0');
  return `${k.getUTCFullYear()}-${p(k.getUTCMonth() + 1)}-${p(k.getUTCDate())} ${p(k.getUTCHours())}:${p(k.getUTCMinutes())}:${p(k.getUTCSeconds())}`;
}

export function reportFileName(keywords, iso) {
  const safe = (keywords || []).map((k) => clean(k)).filter(Boolean).join('-')
    .replace(/[^0-9A-Za-z가-힣_-]+/g, '_').slice(0, 48) || 'keywords';
  const stamp = kstStamp(iso).replace(/[-:]/g, '').replace(' ', '_');
  return `KOREA_ARCHIVE_비교보고서_${safe}_${stamp}.doc`;
}

// 채널 × 키워드 행렬. 결과 배열의 순서 = 키워드 순서.
// 채널 순서는 응답에 처음 나온 순서(인벤토리 순서)를 지킨다 — 표가 회차마다 흔들리지 않게.
export function compareMatrix(keywords, results) {
  const keys = [];
  const names = {};
  for (const r of results || []) {
    for (const c of (r && r.channels) || []) {
      if (!(c.key in names)) { names[c.key] = c.name || c.key; keys.push(c.key); }
    }
  }
  const rows = keys.map((key) => {
    const cells = (results || []).map((r) => {
      if (!r || !r.ok) return { count: null, status: 'none' };
      const c = (r.channels || []).find((x) => x.key === key);
      if (!c) return { count: null, status: 'none' };
      return { count: typeof c.count === 'number' ? c.count : null, status: c.status || (typeof c.count === 'number' ? (c.count > 0 ? 'green' : 'amber') : 'red') };
    });
    const sum = cells.reduce((a, c) => a + (typeof c.count === 'number' ? c.count : 0), 0);
    const responded = cells.filter((c) => typeof c.count === 'number').length;
    return { key, name: names[key], cells, sum, responded };
  });
  const totals = (results || []).map((r) => (r && r.ok ? r.total : null));
  const maxByKeyword = (results || []).map((r, i) => rows.reduce((m, row) => {
    const v = row.cells[i] && typeof row.cells[i].count === 'number' ? row.cells[i].count : 0;
    return v > m ? v : m;
  }, 0));
  return { rows, totals, maxByKeyword, keywords: (keywords || []).slice() };
}

// 📥 다중 키워드 비교표 CSV — 화면 표를 그대로 엑셀이 읽는 형식으로(UTF-8 BOM · CRLF · RFC4180 따옴표).
// 0(응답했지만 0건)과 —(응답 없음)를 바꾸지 않는다. 셀 값은 compareMatrix가 센 값뿐이다.
const csvCell = (v) => {
  const s = v == null ? '' : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const csvCount = (v) => (typeof v === 'number' ? String(v) : '—');

export function compareCsvFileName(keywords, iso) {
  const safe = (keywords || []).map((k) => clean(k)).filter(Boolean).join('-')
    .replace(/[^0-9A-Za-z가-힣_-]+/g, '_').slice(0, 48) || 'keywords';
  const stamp = kstStamp(iso).replace(/[-:]/g, '').replace(' ', '_');
  return `KOREA_ARCHIVE_비교표_${safe}_${stamp}.csv`;
}

// rows를 주면 그 순서(화면이 보여 주는 정렬)를 지킨다. 없으면 합계 순.
// channelMeta = { 키: { countryKo } } — 인벤토리에서 온 값(없으면 빈 칸).
export function buildCompareCsv({
  keywords = [], results = [], matrix = null, rows = null,
  scopeLabel = '전체', scopeCount = null, channelMeta = null, origin = '', generatedAt = '',
} = {}) {
  const kws = (keywords || []).map((k) => clean(k)).filter(Boolean);
  const mx = matrix || compareMatrix(kws, results);
  const list = (rows || mx.rows.slice().sort((a, b) => (b.sum - a.sum) || (b.responded - a.responded) || a.key.localeCompare(b.key)));
  const lines = [];
  lines.push(csvCell('KOREA ARCHIVE — 다중 키워드 비교표'));
  lines.push(`생성,${csvCell(`${kstStamp(generatedAt)} KST`)}`);
  lines.push(`범위,${csvCell(`${scopeLabel}${scopeCount ? ` · 채널 ${scopeCount}곳` : ''}`)}`);
  lines.push(`키워드,${kws.map(csvCell).join(',')}`);
  lines.push(`병합 건수,${mx.totals.map(csvCount).join(',')}`);
  lines.push(`실호출 채널,${(results || []).map((r) => csvCell(r && r.ok && typeof r.sourcesRequested === 'number' ? r.sourcesRequested : '—')).join(',')}`);
  lines.push(`응답 있음,${(results || []).map((r) => csvCell(r && r.ok && r.tally ? (r.tally.green || 0) : '—')).join(',')}`);
  lines.push(`0건(응답),${(results || []).map((r) => csvCell(r && r.ok && r.tally ? (r.tally.amber || 0) : '—')).join(',')}`);
  lines.push(`응답 없음,${(results || []).map((r) => csvCell(r && r.ok && r.tally ? (r.tally.red || 0) : '—')).join(',')}`);
  lines.push('');
  lines.push(['채널키', '기관명', '국가·권역', ...kws, '합계'].map(csvCell).join(','));
  for (const row of list) {
    const country = (channelMeta && channelMeta[row.key] && channelMeta[row.key].countryKo) || '';
    lines.push([
      row.key, row.name || row.key, country,
      ...row.cells.map((c) => csvCount(c && typeof c.count === 'number' ? c.count : null)),
      row.responded ? String(row.sum) : '—',
    ].map(csvCell).join(','));
  }
  lines.push(['합계 (중복 제거 후 병합)', '', '', ...mx.totals.map(csvCount), mx.totals.every((t) => t == null) ? '—' : String(mx.totals.reduce((a, t) => a + (t || 0), 0))].map(csvCell).join(','));
  lines.push('');
  lines.push(csvCell('※ 셀 = 그 기관이 돌려준 회신 건수입니다(기관당 최대 2건 요청 — 2는 2건 이상일 수 있음).'));
  lines.push(csvCell('※ 0 = 응답했지만 0건 · — = 응답하지 못함(기록 없음과 다름). 행의 합계는 회신 건수의 합, 위의 병합 건수는 같은 원문을 한 건으로 합친 값입니다.'));
  if (origin) lines.push(csvCell(`※ 원문 확인: ${origin}/channels — 기관이 준 제목·연대·소장 계열·원문 링크 그대로.`));
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export function searchDocFileName(query, iso, lang = 'ko') {
  const safe = clean(query).replace(/[^0-9A-Za-z가-힣_-]+/g, '_').slice(0, 40) || 'query';
  const stamp = kstStamp(iso).replace(/[-:]/g, '').replace(' ', '_');
  return lang === 'en'
    ? `KOREA_ARCHIVE_search-summary_${safe}_${stamp}.doc`
    : `KOREA_ARCHIVE_조사결과_${safe}_${stamp}.doc`;
}

const cellText = (c) => {
  if (!c || typeof c.count !== 'number') return '—';
  return String(c.count);
};

const kwTitle = (keywords) => (keywords || []).map((k) => `‘${clean(k)}’`).join(' · ');

// 문서 전체 — Word가 읽는 HTML(.doc). 스타일은 A4·표·각주 위주로 최소한만.
export function buildResearchReport({ keywords = [], results = [], scopeLabel = '전체', origin = '', generatedAt = '', note = '' } = {}) {
  const kws = (keywords || []).map((k) => clean(k)).filter(Boolean);
  const at = kstStamp(generatedAt);
  const matrix = compareMatrix(kws, results);
  const totalRecords = (results || []).reduce((a, r) => a + (r && r.ok ? (r.records || []).length : 0), 0);
  const okCount = (results || []).filter((r) => r && r.ok).length;
  const failedKw = (results || []).filter((r) => !r || !r.ok);

  const summaryRows = kws.map((k, i) => {
    const r = (results || [])[i];
    if (!r || !r.ok) {
      return `<tr><td>${esc(k)}</td><td colspan="5" style="color:#8a2f2b">조회 실패 — ${esc((r && r.error) || '응답을 읽지 못했습니다')}</td></tr>`;
    }
    const t = r.tally || {};
    return `<tr><td>${esc(k)}</td><td class="n">${esc(r.total)}</td><td class="n">${esc(r.sourcesRequested)}</td>`
      + `<td class="n">${esc(t.green || 0)}</td><td class="n">${esc(t.amber || 0)}</td><td class="n">${esc(t.red || 0)}</td></tr>`;
  }).join('');

  const tidyRows = matrix.rows.slice().sort((a, b) => (b.sum - a.sum) || (b.responded - a.responded) || a.key.localeCompare(b.key));
  const matrixHead = `<tr><th class="ch">채널</th><th class="nm">기관명</th>${kws.map((k) => `<th class="n">${esc(k)}</th>`).join('')}<th class="n">합계</th></tr>`;
  const matrixBody = tidyRows.map((row) => `<tr><td class="ch">${esc(row.key)}</td><td class="nm">${esc(row.name)}</td>`
    + row.cells.map((c) => `<td class="n${typeof c.count === 'number' && c.count > 0 ? ' hit' : (typeof c.count === 'number' ? ' zero' : ' na')}">${esc(cellText(c))}</td>`).join('')
    + `<td class="n sum">${row.responded ? esc(row.sum) : '—'}</td></tr>`).join('');
  // 키워드별 결과 + 3종 각주
  const sections = kws.map((k, i) => {
    const r = (results || [])[i];
    if (!r || !r.ok) {
      return `<h2>4.${i + 1} ‘${esc(k)}’ — 조회 실패</h2>`
        + `<p class="warn">이 키워드는 응답을 받지 못했습니다: ${esc((r && r.error) || '알 수 없는 오류')}. `
        + '기관 점검·시간 초과일 수 있으며, ‘이 키워드의 기록이 없다’는 뜻이 아닙니다. 잠시 후 다시 시도해 주세요.</p>';
    }
    const recs = r.records || [];
    const truncated = typeof r.total === 'number' && recs.length < r.total;
    const rowsList = recs.map((rec, j) => {
      const cite = rec.cite || {};
      const url = /^https?:\/\//i.test(String(rec.url || '')) ? rec.url : '';
      return `<tr><td class="n">${j + 1}</td><td>${url ? `<a href="${esc(url)}">${esc(rec.title || '(제목 없음)')}</a>` : esc(rec.title || '(제목 없음)')}</td>`
        + `<td>${esc(rec.inst || (rec.sources || [])[0] || '')}</td><td>${esc(rec.date || '연도 미상')}</td>`
        + `<td class="id">${esc(rec.id || '—')}</td></tr>`;
    }).join('');
    const cites = recs.map((rec, j) => {
      const c = rec.cite || {};
      return `<div class="cite"><p class="cn">${j + 1}. ${esc(rec.title || '(제목 없음)')}</p>`
        + `<p><b>① KCI 학술 각주</b> ${esc(c.kci || '—')}</p>`
        + `<p><b>② 공문서 출처 표기</b> ${esc(c.doc || '—')}</p>`
        + `<p><b>③ BibTeX</b></p><pre>${esc(c.bibtex || '—')}</pre></div>`;
    }).join('');
    return `<h2>4.${i + 1} ‘${esc(k)}’ — 병합 ${esc(r.total)}건</h2>`
      + `<p class="meta">${esc(r.scopeLabel || scopeLabel)} 채널 <b>${esc(r.sourcesRequested)}</b>곳 실호출 · `
      + `응답 ${esc((r.tally || {}).green || 0)} · 0건 ${esc((r.tally || {}).amber || 0)} · 응답 없음 ${esc((r.tally || {}).red || 0)}`
      + `${r.elapsedMs ? ` · ${(r.elapsedMs / 1000).toFixed(1)}초` : ''}${r.cached ? ' · 서버 캐시' : ''} · ${esc(kstStamp(r.measuredAt))} KST</p>`
      + (truncated
        ? `<p class="meta">이 키워드는 병합 <b>${esc(r.total)}</b>건 중 <b>${esc(recs.length)}</b>건을 문서에 수록했습니다 — 도구 응답의 24KB 상한으로 목록 일부가 잘립니다. 건수는 응답 머리줄의 병합 수 그대로입니다.</p>`
        : '')
      + (recs.length
        ? `<table class="recs"><thead><tr><th class="n">No.</th><th>자료명</th><th>소장기관</th><th>생산연대</th><th>식별번호</th></tr></thead><tbody>${rowsList}</tbody></table>`
          + `<h3 class="cites-h">인용 각주 — ① KCI · ② 공문서 · ③ BibTeX</h3>${cites}`
        : '<p class="warn">이번 응답에는 기록이 없습니다. 기관 점검·표기 차이일 수 있으니 다른 표기로도 확인해 주세요(0건은 부재가 아닙니다).</p>');
  }).join('');

  const methodBits = [
    '각 키워드를 등록된 채널 전체에 MCP 도구 <code>cross_search(query, sources, max_per_source=2, format=\'csv\')</code>로 실제 호출했습니다.',
    '기관당 회신은 <b>max_per_source=2</b>로 요청했습니다 — 표의 셀 값 2는 ‘2건 이상’일 수 있고, 0은 그 기관이 응답했지만 0건이라는 뜻입니다.',
    '채널별 건수는 기관 응답 머리줄의 채널별 집계에서만 읽었습니다(화면·문서가 만든 수치 없음).',
    '‘0’은 그 기관이 응답했지만 0건이라는 뜻이고, ‘—’는 응답하지 못했다는 뜻입니다 — 0건과 조회 불가는 다릅니다.',
    '같은 원문이 여러 채널에서 나오면 한 건으로 병합하고, 카드의 첫 소장처를 기준으로 인용했습니다.',
    '4절의 기록 목록은 도구가 돌려준 순서(복수 출처 우선 정렬) 그대로이며, 도구의 45건 상한을 넘으면 뒤쪽이 생략됩니다(키워드별 ‘병합 N건 중 M건 수록’ 표기).',
  ];

  return `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40" lang="ko">
<head>
<meta charset="utf-8">
<meta name="ProgId" content="Word.Document">
<meta name="Generator" content="KOREA ARCHIVE 통합검색">
<title>KOREA ARCHIVE — 다중 키워드 비교·연구 조사 보고서</title>
<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom><w:DoNotOptimizeForBrowser/></w:WordDocument></xml><![endif]-->
<style>
@page WordSection1 { size:21.0cm 29.7cm; margin:1.8cm 1.5cm 1.8cm 1.5cm; }
div.WordSection1 { page:WordSection1; }
body { font-family:'맑은 고딕','Malgun Gothic','Apple SD Gothic Neo',sans-serif; font-size:10pt; color:#1a1611; line-height:1.55; }
h1 { font-size:20pt; margin:0 0 4pt; letter-spacing:-.5pt; }
h2 { font-size:13pt; margin:18pt 0 6pt; padding-bottom:3pt; border-bottom:1.2pt solid #1a1611; }
h3 { font-size:11pt; margin:12pt 0 4pt; }
h3.cites-h { margin-top:14pt; color:#6d2427; }
p { margin:3pt 0; }
.sub { color:#6f6557; font-size:9.5pt; }
.kw { font-size:11pt; color:#8a3033; font-weight:bold; }
.meta { color:#3d352b; font-size:9pt; background:#f6f1e6; border:0.5pt solid #e2d9c7; padding:4pt 6pt; }
.warn { color:#8a2f2b; background:#fbeeec; border:0.5pt solid #e8c7c3; padding:5pt 7pt; }
table { border-collapse:collapse; width:100%; margin:5pt 0 8pt; font-size:8.5pt; }
th, td { border:0.5pt solid #b7ab95; padding:2.6pt 3.6pt; vertical-align:top; word-break:break-all; }
th { background:#efe7d6; font-weight:bold; text-align:left; }
th.n, td.n { text-align:right; white-space:nowrap; }
td.hit { font-weight:bold; background:#eef6f0; }
td.zero { color:#a9771b; }
td.na { color:#8b8172; }
td.sum { font-weight:bold; background:#f8f3e7; }
tr.foot td { background:#efe7d6; font-weight:bold; }
td.ch { font-family:Consolas,'Courier New',monospace; font-size:8pt; white-space:nowrap; }
td.nm { width:30%; }
td.id { font-size:8pt; }
.cite { border-left:2pt solid #cfc3ab; padding:2pt 0 2pt 7pt; margin:6pt 0; page-break-inside:avoid; }
.cite p { margin:2pt 0; font-size:9pt; }
.cite p.cn { font-weight:bold; color:#6d2427; }
.cite pre { font-family:Consolas,'Courier New',monospace; font-size:8pt; background:#faf6ec; border:0.5pt solid #e2d9c7; padding:4pt 6pt; margin:2pt 0 6pt; white-space:pre-wrap; word-break:break-all; }
ol, ul { margin:3pt 0 6pt 16pt; padding:0; }
li { margin:2pt 0; }
.hr { border-top:0.8pt solid #cfc3ab; margin:16pt 0 8pt; }
.fine { color:#6f6557; font-size:8.5pt; }
a { color:#1a4f8a; }
</style>
</head>
<body>
<div class="WordSection1">

<h1>KOREA ARCHIVE — 다중 키워드 비교·연구 조사 보고서</h1>
<p class="sub">국내·국외 기록관 43개 채널 통합검색 실호출 결과 · 생성 ${esc(at)} KST</p>

<table>
<tr><th style="width:22%">조사 키워드</th><td><span class="kw">${kws.map((k) => esc(k)).join(' · ')}</span> (${kws.length}개)</td></tr>
<tr><th>검색 범위</th><td>${esc(scopeLabel)} · 조회 성공 ${okCount}/${kws.length}개 키워드${failedKw.length ? ` · 실패 ${failedKw.length}개` : ''}</td></tr>
<tr><th>수록 자료</th><td>키워드별 병합 ${(results || []).map((r) => (r && r.ok ? esc(r.total) : '—')).join(' · ')}건 · 문서 목록 수록 ${totalRecords}건${totalRecords < (results || []).reduce((a, r) => a + (r && r.ok ? (Number(r.total) || 0) : 0), 0) ? ' (도구 응답 24KB 상한으로 일부 목록 생략 — 건수는 머리줄 그대로)' : ''}</td></tr>
<tr><th>재현 주소</th><td>${esc(origin ? `${origin}/channels#compare` : '/channels#compare')} · MCP ${esc(origin ? `${origin}/api/mcp` : '/api/mcp')}</td></tr>
</table>

<h2>1. 조사 개요</h2>
<p>이 문서는 같은 시점에 여러 키워드로 통합검색을 차례로 실행해 <b>채널별·키워드별 건수를 비교</b>하고, 돌아온 기록과 인용 각주를 한 파일로 묶은 것입니다. 순위·평가가 아니라 <b>어느 기관에 어느 키워드의 자료가 실재하는지</b>를 보여 주는 조사표입니다.</p>
<ul>${methodBits.map((m) => `<li>${m}</li>`).join('')}</ul>
${note ? `<p class="meta">${esc(note)}</p>` : ''}

<h2>2. 키워드별 요약</h2>
<table>
<tr><th>키워드</th><th class="n">병합 건수</th><th class="n">실호출 채널</th><th class="n">응답</th><th class="n">0건(확정)</th><th class="n">응답 없음</th></tr>
${summaryRows}
</table>

<h2>3. 채널별 · 키워드별 회신 건수 비교</h2>
<p class="meta">셀 = 그 기관이 돌려준 회신 건수(기관당 최대 2건 요청) · 0 = 응답했으나 0건 · — = 이번에 응답하지 못함(시간 초과·차단·기관 점검). ‘기록 없음’과 다릅니다. 합계 순 정렬.</p>
<table>
<thead>${matrixHead}</thead>
<tbody>${matrixBody}<tr class="foot"><td class="ch">합계</td><td class="nm">병합 건수(중복 제거 후)</td>${matrix.totals.map((t) => `<td class="n">${t == null ? '—' : esc(t)}</td>`).join('')}<td class="n">${matrix.totals.every((t) => t == null) ? '—' : esc(matrix.totals.reduce((a, t) => a + (t || 0), 0))}</td></tr></tbody>
</table>

<h2>4. 키워드별 검색 결과와 인용 각주</h2>
${sections}

<h2>5. 인용 각주 표기 규칙</h2>
<ul>
<li><b>① KCI 학술 각주</b> — 기관(생산자), 〈자료명〉, 계열, 연도. 온라인 자료는 URL과 접속일(KST)을 붙입니다.</li>
<li><b>② 공문서 출처 표기</b> — ‘출처:’로 시작해 소장기관·자료명·생산연도·식별번호·검색일을 한 줄에 남깁니다.</li>
<li><b>③ BibTeX</b> — 기관을 author, 자료명을 title로. 한글은 XeLaTeX/LuaLaTeX + kotex(또는 BibLaTeX)에서 읽습니다.</li>
<li>저자·연도를 지어내지 않습니다. 기관이 주지 않은 값은 ‘연도 미상’으로 두거나 그 자리를 비웁니다.</li>
<li>여러 소장처에 있는 기록은 첫 소장처를 기준으로 인용하고 나머지는 ‘교차 확인’으로 적었습니다 — 원 소장처·사본 관계는 원문 링크에서 확인하세요.</li>
<li><b>인용 전 원문에서 서지사항을 대조하세요.</b> 이 문서의 값은 기관 응답을 그대로 옮긴 것이며, 기관이 기술을 고치면 달라질 수 있습니다.</li>
</ul>

<h2>6. 재현 방법</h2>
<p class="fine">화면: ${esc(origin ? `${origin}/channels#compare` : '/channels#compare')} 에서 같은 키워드·범위로 다시 실행하면 같은 호출이 재현됩니다(서버 10분 캐시).</p>
<p class="fine">API: <code>${esc(origin ? `${origin}/api/channels/search` : '/api/channels/search')}?q=&lt;키워드&gt;&amp;scope=all&amp;max=2</code> — 키워드마다 1회, 순서대로 호출합니다.</p>
<p class="fine">MCP: <code>cross_search(query='&lt;키워드&gt;', sources=&lt;채널 목록&gt;, max_per_source=2, format='csv')</code>. 채널 목록은 <code>ka://channels</code> 리소스와 <code>lib/channels.js</code>가 단일 원본입니다.</p>

<div class="hr"></div>
<p class="fine">KOREA ARCHIVE 통합검색 (korea-archive-mcp) · ${esc(at)} KST 생성 · 실물 기록만 · 원문 대조 · 출처 명시 · 정정 공개.<br>
기관이 접근을 거부하면 위장·프록시로 우회하지 않고 그대로 표시합니다. 상태·건수는 도구 호출 원문에서만 가져옵니다.<br>
Methodology: Song, Chang-Gi (2026), National Archives of Korea · MIT</p>

</div>
</body>
</html>`;
}

// ── 통합검색 1회 결과의 '조사 결과 공문서' ──────────────────────────────────────
// 검색어·검색 일시·채널별 건수·항목별 표·KCI 각주를 한 장의 Word 호환 HTML(.doc)로 묶는다.
// 값은 /api/channels/search 응답 그대로 — 없는 건수는 0이 아니라 '—'(응답 없음)다.
const STATUS_KO = { green: '응답', amber: '0건(확정)', red: '응답 없음' };

export function buildSearchDoc({
  query = '', scopeLabel = '전체', measuredAt = '', generatedAt = '', origin = '',
  channels = [], tally = {}, records = [], total = 0, sourcesRequested = 0, timeline = null, selection = '',
} = {}) {
  const at = kstStamp(generatedAt || measuredAt);
  const measured = kstStamp(measuredAt);
  const recs = records || [];
  const tl = timeline || { groups: [], dated: 0, undated: recs.length, earliest: null, latest: null };
  const responded = (channels || []).filter((c) => typeof c.count === 'number').length;
  const green = tally.green || 0, amber = tally.amber || 0, red = tally.red || 0;

  const channelRows = (channels || []).map((c) => {
    const st = typeof c.count === 'number' ? (c.count > 0 ? 'green' : 'amber') : 'red';
    return `<tr><td class="ch">${esc(c.key)}</td><td class="nm">${esc(c.name || c.key)}</td>`
      + `<td class="n${st === 'green' ? ' hit' : st === 'amber' ? ' zero' : ' na'}">${typeof c.count === 'number' ? esc(c.count) : '—'}</td>`
      + `<td class="n st-${st}">${esc(STATUS_KO[st] || st)}</td></tr>`;
  }).join('');

  const recRows = recs.map((r, i) => {
    const url = /^https?:\/\//i.test(String(r.url || '')) ? r.url : '';
    return `<tr><td class="n">${i + 1}</td><td>${url ? `<a href="${esc(url)}">${esc(r.title || '(제목 없음)')}</a>` : esc(r.title || '(제목 없음)')}</td>`
      + `<td>${esc(r.inst || (r.sources || [])[0] || '')}</td><td>${esc(r.date || '연도 미상')}</td>`
      + `<td class="id">${esc(r.id || '—')}</td></tr>`;
  }).join('');

  const cites = recs.map((r, i) => {
    const c = r.cite || {};
    return `<div class="cite"><p class="cn">${i + 1}. ${esc(r.title || '(제목 없음)')}</p>`
      + `<p><b>① KCI 학술 각주</b> ${esc(c.kci || '—')}</p>`
      + `<p><b>② 공문서 출처 표기</b> ${esc(c.doc || '—')}</p></div>`;
  }).join('');

  const eraRows = tl.groups.map((g) => `<tr><td>${esc(g.label)}</td>`
    + `<td class="n">${esc(g.items.length)}</td>`
    + `<td>${g.from == null ? '날짜·제목에서 연도를 확인할 수 없음' : (g.from === g.to ? `${esc(g.from)}년` : `${esc(g.from)}–${esc(g.to)}년`)}</td></tr>`).join('');

  return `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40" lang="ko">
<head>
<meta charset="utf-8">
<meta name="ProgId" content="Word.Document">
<meta name="Generator" content="KOREA ARCHIVE 통합검색">
<title>KOREA ARCHIVE — 조사 결과 — ${esc(clean(query))}</title>
<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom><w:DoNotOptimizeForBrowser/></w:WordDocument></xml><![endif]-->
<style>
@page WordSection1 { size:21.0cm 29.7cm; margin:1.8cm 1.5cm 1.8cm 1.5cm; }
div.WordSection1 { page:WordSection1; }
body { font-family:'바른 고딕','Malgun Gothic','Apple SD Gothic Neo',sans-serif; font-size:10pt; color:#1a1611; line-height:1.55; }
h1 { font-size:19pt; margin:0 0 4pt; letter-spacing:-.5pt; }
h2 { font-size:13pt; margin:18pt 0 6pt; padding-bottom:3pt; border-bottom:1.2pt solid #1a1611; }
p { margin:3pt 0; }
.sub { color:#6f6557; font-size:9.5pt; }
.meta { color:#3d352b; font-size:9pt; background:#f6f1e6; border:0.5pt solid #e2d9c7; padding:4pt 6pt; }
TABLE.meta-t { border-collapse:collapse; width:100%; margin:4pt 0 10pt; font-size:9.5pt; }
TABLE.meta-t TH { width:19%; text-align:left; background:#efe7d6; border:0.5pt solid #b7ab95; padding:3pt 5pt; }
TABLE.meta-t TD { border:0.5pt solid #b7ab95; padding:3pt 5pt; }
TABLE { border-collapse:collapse; width:100%; margin:5pt 0 8pt; font-size:8.5pt; }
TH, TD { border:0.5pt solid #b7ab95; padding:2.6pt 3.6pt; vertical-align:top; word-break:break-all; }
TH { background:#efe7d6; font-weight:bold; text-align:left; }
TH.n, TD.n { text-align:right; white-space:nowrap; }
TD.hit { font-weight:bold; background:#eef6f0; }
TD.zero { color:#a9771b; }
TD.na, TD.st-red { color:#8a2f2b; }
TD.st-amber { color:#a9771b; }
TD.ch { font-family:Consolas,'Courier New',monospace; font-size:8pt; white-space:nowrap; }
TD.nm { width:34%; }
TD.id { font-size:8pt; }
.cite { border-left:2pt solid #cfc3ab; padding:2pt 0 2pt 7pt; margin:5pt 0; page-break-inside:avoid; }
.cite p { margin:2pt 0; font-size:9pt; }
.cite p.cn { font-weight:bold; color:#6d2427; }
.warn { color:#8a2f2b; background:#fbeeec; border:0.5pt solid #e8c7c3; padding:5pt 7pt; }
.hr { border-top:0.8pt solid #cfc3ab; margin:16pt 0 8pt; }
.fine { color:#6f6557; font-size:8.5pt; }
a { color:#1a4f8a; }
</style>
</head>
<body>
<div class="WordSection1">

<h1>KOREA ARCHIVE — 조사 결과 보고서</h1>
<p class="sub">국내·국외 기록관 43개 채널 통합검색 실호출 결과 · 문서 생성 ${esc(at)} KST</p>

<table class="meta-t">
<tr><th>검색어</th><td><b>${esc(clean(query))}</b></td></tr>
<tr><th>검색 일시</th><td>${esc(measured)} KST</td></tr>
<tr><th>검색 범위</th><td>${esc(scopeLabel)} · 채널 <b>${esc(sourcesRequested)}</b>곳 실호출</td></tr>
${selection ? `<tr><th>수록 범위</th><td><b>${esc(selection)}</b> — 화면 카드의 ☑ 체크로 고른 항목만 담았습니다</td></tr>` : ''}
<tr><th>결과</th><td>병합 <b>${esc(total)}</b>건 · 문서 수록 <b>${esc(recs.length)}</b>건 · 응답 ${esc(green)} · 0건(확정) ${esc(amber)} · 응답 없음 ${esc(red)}</td></tr>
<tr><th>재현 주소</th><td>${esc(origin ? `${origin}/channels#search` : '/channels#search')} · MCP ${esc(origin ? `${origin}/api/mcp` : '/api/mcp')}</td></tr>
</table>

<h2>1. 조사 개요</h2>
<p>검색어 &lsquo;${esc(clean(query))}&rsquo;를 등록된 채널 ${esc(sourcesRequested)}곳에 MCP 도구 <code>cross_search(query, sources, max_per_source=2, format='csv')</code>로 실제 호출한 결과를 정리한 문서입니다. 순위·평가가 아니라 <b>어느 기관에 해당 자료가 실재하는지</b>를 확인한 조사 기록입니다.</p>
<ul>
<li>기관당 회신은 max_per_source=2로 요청했습니다 — 표의 값 2는 ‘2건 이상’일 수 있습니다.</li>
<li>채널별 건수는 기관 응답 머리줄의 집계에서만 읽었고, 화면·문서가 만든 수치는 없습니다.</li>
<li><b>0</b>은 그 기관이 응답했지만 0건, <b>—</b>는 응답하지 못한 경우입니다 — ‘기록 없음’과 다릅니다.</li>
<li>연표의 연도는 기관이 준 날짜에서 먼저 찾고, 없을 때만 제목의 ‘1902년’·‘1902 ~ 1920’ 표기를 썼습니다. 확인할 수 없는 자료는 ‘연대 미상’으로 남겼습니다.</li>
<li>인용 각주는 기관이 준 값만으로 만들었습니다 — 저자·연도를 지어내지 않습니다.</li>
</ul>

<h2>2. 채널별 회신 건수</h2>
<table>
<thead><tr><th class="ch">채널</th><th class="nm">기관명</th><th class="n">건수</th><th class="n">상태</th></tr></thead>
<tbody>${channelRows}</tbody>
</table>
<p class="fine">응답한 채널 ${esc(responded)}곳 / 실호출 ${esc((channels || []).length)}곳 · 응답 ${esc(green)} · 0건(확정) ${esc(amber)} · 응답 없음 ${esc(red)}</p>

<h2>3. 연대 분포(연표 보기 기준)</h2>
${tl.groups.length
    ? `<table>
<thead><tr><th>연대</th><th class="n">건수</th><th>실제 연도 범위</th></tr></thead>
<tbody>${eraRows}</tbody>
</table>
<p class="fine">연도 확인 ${esc(tl.dated)}건 · 연대 미상 ${esc(tl.undated)}건${tl.earliest != null ? ` · 가장 이른 자료 ${esc(tl.earliest)}년 · 가장 늦은 자료 ${esc(tl.latest)}년` : ''}</p>`
    : '<p class="fine">연대 정보가 없습니다.</p>'}

<h2>4. 항목별 목록</h2>
${recs.length
    ? `<table><thead><tr><th class="n">No.</th><th>자료명</th><th>소장기관</th><th>생산연대</th><th>식별번호</th></tr></thead><tbody>${recRows}</tbody></table>`
    : '<p class="warn">이번 응답에는 기록이 없습니다. 기관 점검·표기 차이일 수 있으니 다른 표기로도 확인해 주세요(0건은 부재가 아닙니다).</p>'}
${typeof total === 'number' && recs.length < total
    ? `<p class="fine">병합 ${esc(total)}건 중 ${esc(recs.length)}건을 문서에 수록했습니다 — 도구 응답의 24KB 상한으로 목록 일부가 잘립니다. 건수는 응답 머리줄의 병합 수 그대로입니다.</p>` : ''}

<h2>5. 인용 각주(KCI · 공문서 출처)</h2>
${cites || '<p class="fine">수록된 자료가 없어 각주가 없습니다.</p>'}

<h2>6. 재현 방법</h2>
<p class="fine">화면: ${esc(origin ? `${origin}/channels#search` : '/channels#search')} 에서 같은 검색어·범위로 다시 실행하면 같은 호출이 재현됩니다(서버 10분 캐시).</p>
<p class="fine">API: <code>${esc(origin ? `${origin}/api/channels/search` : '/api/channels/search')}?q=&lt;검색어&gt;&amp;scope=all&amp;max=2</code></p>
<p class="fine">MCP: <code>cross_search(query='&lt;검색어&gt;', sources=&lt;채널 목록&gt;, max_per_source=2, format='csv')</code>. 채널 목록은 <code>ka://channels</code> 리소스와 <code>lib/channels.js</code>가 단일 원본입니다.</p>

<div class="hr"></div>
<p class="fine">KOREA ARCHIVE 통합검색 (korea-archive-mcp) · ${esc(at)} KST 생성 · 실물 기록만 · 원문 대조 · 출처 명시 · 정정 공개.<br>
기관이 접근을 거부하면 위장·프록시로 우회하지 않고 그대로 표시합니다. 상태·건수는 도구 호출 원문에서만 가져옵니다.<br>
Methodology: Song, Chang-Gi (2026), National Archives of Korea · MIT</p>

</div>
</body>
</html>`;
}
