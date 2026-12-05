// 🧺 연구 바구니(다중 선택 큐레이션) — 여러 검색에 걸쳐 담은 기록만 모아 내보낸다.
//   · basketKey()          같은 기록을 두 번 담지 않기 위한 키(응답의 node, 없으면 기관+식별번호)
//   · mergeBasket()        담기/빼기 — 담은 순서를 지키고, 기존 항목은 새 값으로만 갱신
//   · basketStats()        검색어별·소장기관별 건수(화면과 문서가 같은 계산을 쓴다)
//   · buildBasketDoc()     Word 호환 HTML(.doc) — 메타·검색어별 건수·소장기관별 건수·항목 표·인용 각주
//   · basketDocFileName()  내려받기 파일 이름
// 원칙: 값은 검색 응답에 있던 것만. 없는 연도는 '연도 미상', 없는 식별번호는 '—'로 사실대로 남긴다.
// report_doc.js와 같이 다른 모듈을 import하지 않는 순수 함수다(node 단독 실행 가능).
// 담긴 항목 모양:
//   { key, title, date, id, url, partOf, sources: ['nlk'], inst, cite: { kci, doc, bibtex, host },
//     query: '유관순', scopeLabel: '전체', addedAt: '2026-12-05T...', measuredAt: '2026-12-05T...' }

const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (ch) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
));

// KST 고정(서머타임 없음) — 문서에 남는 시각은 언제나 한국 시각
export function kstStamp(iso) {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return String(iso || '');
  const k = new Date(d.getTime() + 9 * 3600e3);
  const p = (n) => String(n).padStart(2, '0');
  return `${k.getUTCFullYear()}-${p(k.getUTCMonth() + 1)}-${p(k.getUTCDate())} ${p(k.getUTCHours())}:${p(k.getUTCMinutes())}:${p(k.getUTCSeconds())}`;
}

// 같은 기록인가 — 응답이 준 node를 먼저 쓰고, 없으면 '첫 소장기관 + 식별번호(또는 제목)'
export function basketKey(rec) {
  if (!rec) return '';
  const node = clean(rec.node);
  if (node) return node;
  const src = clean((rec.sources && rec.sources[0]) || 'ka') || 'ka';
  return `${src}:${clean(rec.id) || clean(rec.title)}`;
}

// 담기 — 이미 담긴 기록이면 자리를 지키고 값만 갱신한다(중복 생성 금지)
export function mergeBasket(items, add) {
  const list = Array.isArray(items) ? items.slice() : [];
  const incoming = (Array.isArray(add) ? add : [add]).filter(Boolean);
  for (const rec of incoming) {
    const key = clean(rec.key) || basketKey(rec);
    if (!key) continue;
    const at = list.findIndex((x) => (clean(x.key) || basketKey(x)) === key);
    const next = { ...rec, key };
    if (at >= 0) list[at] = { ...list[at], ...next };
    else list.push(next);
  }
  return list;
}

export function removeFromBasket(items, keys) {
  const drop = new Set((Array.isArray(keys) ? keys : [keys]).map((k) => clean(k)).filter(Boolean));
  return (Array.isArray(items) ? items : []).filter((x) => !drop.has(clean(x.key) || basketKey(x)));
}

// 검색어별·소장기관별 건수 — 담은 순서에서 처음 나온 순서를 지킨다(문서 표가 회차마다 흔들리지 않게)
export function basketStats(items) {
  const list = Array.isArray(items) ? items : [];
  const queries = new Map();
  const insts = new Map();
  const channels = new Set();
  for (const it of list) {
    const q = clean(it.query) || '(검색어 미기록)';
    queries.set(q, (queries.get(q) || 0) + 1);
    const inst = clean(it.inst) || clean((it.sources && it.sources[0]) || '') || '소장기관 미상';
    insts.set(inst, (insts.get(inst) || 0) + 1);
    for (const s of it.sources || []) channels.add(clean(s));
  }
  return {
    total: list.length,
    queries: [...queries.entries()].map(([q, n]) => ({ q, n })),
    insts: [...insts.entries()].map(([name, n]) => ({ name, n })).sort((a, b) => (b.n - a.n) || a.name.localeCompare(b.name)),
    channelCount: channels.size,
    withUrl: list.filter((x) => /^https?:\/\//i.test(clean(x.url))).length,
  };
}

// 📌 내보내기 공문서 머리 정보 — 문서 제목·소속 기관명·작성자(선택). 빈 값은 기본값으로 돌아간다.
//   값은 입력한 그대로(공백 정리·길이 제한만)이고, .doc 머리에만 쓰인다 — 서버로 보내지 않는다.
export const BASKET_DOC_TITLE = 'KOREA ARCHIVE — 연구 바구니 큐레이션 조사 결과';
export function basketMeta(meta) {
  const m = meta && typeof meta === 'object' ? meta : {};
  const cut = (v, n) => clean(v).slice(0, n);
  return {
    title: cut(m.title, 120) || BASKET_DOC_TITLE,
    titleCustom: !!cut(m.title, 120),
    org: cut(m.org, 60),
    author: cut(m.author, 40),
  };
}

// 파일 이름에 쓸 수 없는 문자만 지운다(윈도우·맥·리눅스 공통) — 제목이 있으면 파일 이름 앞에 붙인다
export function basketDocFileName(iso, meta) {
  const stamp = kstStamp(iso).replace(/[-:]/g, '').replace(' ', '_');
  const m = basketMeta(meta);
  const head = m.titleCustom
    ? (m.title.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60) || 'KOREA_ARCHIVE_연구바구니_큐레이션')
    : 'KOREA_ARCHIVE_연구바구니_큐레이션';
  return `${head}_${stamp}.doc`;
}

export function buildBasketDoc({ items = [], generatedAt = '', origin = '', meta } = {}) {
  const list = (items || []).filter(Boolean);
  const at = kstStamp(generatedAt);
  const st = basketStats(list);
  const m = basketMeta(meta);
  const firstAt = list.length ? kstStamp(list[0].addedAt) : '';
  const byline = [m.org ? `작성 기관 ${m.org}` : '', m.author ? `작성자 ${m.author}` : ''].filter(Boolean).join(' · ');

  const queryRows = st.queries.map((r) => `<tr><td>${esc(r.q)}</td><td class="n">${esc(r.n)}</td></tr>`).join('');
  const instRows = st.insts.map((r) => `<tr><td>${esc(r.name)}</td><td class="n">${esc(r.n)}</td></tr>`).join('');

  const itemRows = list.map((r, i) => {
    const url = /^https?:\/\//i.test(clean(r.url)) ? clean(r.url) : '';
    const title = clean(r.title) || '(제목 없음)';
    return `<tr><td class="n">${i + 1}</td><td>${url ? `<a href="${esc(url)}">${esc(title)}</a>` : esc(title)}</td>`
      + `<td>${esc(clean(r.inst) || (r.sources || [])[0] || '')}</td><td>${esc(clean(r.date) || '연도 미상')}</td>`
      + `<td class="id">${esc(clean(r.id) || '—')}</td><td>${esc(clean(r.query) || '—')}</td>`
      + `<td class="stamp">${esc(kstStamp(r.addedAt))}</td></tr>`;
  }).join('');

  const cites = list.map((r, i) => {
    const c = r.cite || {};
    return `<div class="cite"><p class="cn">${i + 1}. ${esc(clean(r.title) || '(제목 없음)')}</p>`
      + `<p><b>① KCI 학술 각주</b> ${esc(c.kci || '—')}</p>`
      + `<p><b>② 공문서 출처 표기</b> ${esc(c.doc || '—')}</p>`
      + `<p><b>③ BibTeX 키</b> <code>${esc(c.key || '—')}</code></p></div>`;
  }).join('');

  return `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40" lang="ko">
<head>
<meta charset="utf-8">
<meta name="ProgId" content="Word.Document">
<meta name="Generator" content="KOREA ARCHIVE 통합검색 — 연구 바구니">
<title>${esc(m.title)}</title>
<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom><w:DoNotOptimizeForBrowser/></w:WordDocument></xml><![endif]-->
<style>
@page WordSection1 { size:21.0cm 29.7cm; margin:1.8cm 1.5cm 1.8cm 1.5cm; }
div.WordSection1 { page:WordSection1; }
body { font-family:'바른 고딕','Malgun Gothic','Apple SD Gothic Neo',sans-serif; font-size:10pt; color:#1a1611; line-height:1.55; }
h1 { font-size:19pt; margin:0 0 4pt; letter-spacing:-.5pt; }
h2 { font-size:13pt; margin:18pt 0 6pt; padding-bottom:3pt; border-bottom:1.2pt solid #1a1611; }
p { margin:3pt 0; }
.sub { color:#6f6557; font-size:9.5pt; }
TABLE.meta-t { border-collapse:collapse; width:100%; margin:4pt 0 10pt; font-size:9.5pt; }
TABLE.meta-t TH { width:19%; text-align:left; background:#efe7d6; border:0.5pt solid #b7ab95; padding:3pt 5pt; }
TABLE.meta-t TD { border:0.5pt solid #b7ab95; padding:3pt 5pt; }
TABLE { border-collapse:collapse; width:100%; margin:5pt 0 8pt; font-size:8.5pt; }
TH, TD { border:0.5pt solid #b7ab95; padding:2.6pt 3.6pt; vertical-align:top; word-break:break-all; }
TH { background:#efe7d6; font-weight:bold; text-align:left; }
TH.n, TD.n { text-align:right; white-space:nowrap; }
TD.id { font-size:8pt; }
TD.stamp { font-size:8pt; white-space:nowrap; }
.cite { border-left:2pt solid #cfc3ab; padding:2pt 0 2pt 7pt; margin:5pt 0; page-break-inside:avoid; }
.cite p { margin:2pt 0; font-size:9pt; }
.cite p.cn { font-weight:bold; color:#6d2427; }
.warn { color:#8a2f2b; background:#fbeeec; border:0.5pt solid #e8c7c3; padding:5pt 7pt; }
.hr { border-top:0.8pt solid #cfc3ab; margin:16pt 0 8pt; }
.fine { color:#6f6557; font-size:8.5pt; }
a { color:#1a4f8a; }
code { font-family:Consolas,'Courier New',monospace; font-size:8.5pt; }
</style>
</head>
<body>
<div class="WordSection1">

<h1>${esc(m.title)}</h1>
<p class="sub">여러 검색에 걸쳐 고른 기록만 모은 문서 · 국내·국외 기록관 43개 채널 통합검색 실호출 결과 · 문서 생성 ${esc(at)} KST</p>
${byline ? `<p class="sub">${esc(byline)}</p>\n` : ''}
<table class="meta-t">
${m.org ? `<tr><th>작성 기관</th><td>${esc(m.org)}</td></tr>\n` : ''}${m.author ? `<tr><th>작성자</th><td>${esc(m.author)}</td></tr>\n` : ''}<tr><th>담은 기록</th><td><b>${esc(st.total)}</b>건 · 소장기관 <b>${esc(st.insts.length)}</b>곳 · 응답 채널 <b>${esc(st.channelCount)}</b>곳 · 원문 링크 있음 <b>${esc(st.withUrl)}</b>건</td></tr>
<tr><th>검색어</th><td>${st.queries.length ? st.queries.map((q) => `${esc(q.q)} <b>${esc(q.n)}</b>건`).join(' · ') : '—'}</td></tr>
<tr><th>첫 담은 시각</th><td>${esc(firstAt || '—')} KST</td></tr>
<tr><th>문서 생성</th><td>${esc(at)} KST</td></tr>
<tr><th>재현 주소</th><td>${esc(origin ? `${origin}/channels#search` : '/channels#search')} · MCP ${esc(origin ? `${origin}/api/mcp` : '/api/mcp')}</td></tr>
</table>

<h2>1. 조사 개요</h2>
<p>이 문서는 <b>연구 바구니</b>에 담아 둔 기록만 정리한 것입니다. 검색어 하나의 결과 전체가 아니라, 연구자가 <b>여러 번의 통합검색에 걸쳐 직접 고른</b> 기록이며 번호는 담은 순서입니다. 같은 기록(응답의 <code>node</code>)은 다시 담아도 한 건으로 남깁니다 — 2번째 검색에서 같은 자료를 만나면 담긴 검색어가 갱신됩니다.</p>
<ul>
<li>표·각주의 값은 검색 응답에 있던 값 그대로입니다 — 없는 연도·저자를 만들지 않습니다.</li>
<li>한 문서에 <b>${esc(st.total)}건</b>이 담겼고, 검색어 ${esc(st.queries.length)}개에 걸쳐 있습니다.</li>
<li>기관이 응답하지 못한 채널은 담기지 않습니다(0건과 응답 없음은 다릅니다) — 빠진 기관은 통합검색 화면의 빨간 칩에서 확인하세요.</li>
<li>이 바구니는 <b>그 브라우저의 localStorage</b>에만 있었습니다. 서버로 전송·저장되지 않았고, 문서도 브라우저가 만들었습니다.</li>
</ul>

<h2>2. 검색어별 담긴 건수</h2>
${st.queries.length
    ? `<table><thead><tr><th>담은 검색어</th><th class="n">건수</th></tr></thead><tbody>${queryRows}</tbody></table>`
    : '<p class="fine">검색어 기록이 없습니다.</p>'}

<h2>3. 소장기관별 건수</h2>
${st.insts.length
    ? `<table><thead><tr><th>소장기관</th><th class="n">건수</th></tr></thead><tbody>${instRows}</tbody></table>`
    : '<p class="fine">소장기관 기록이 없습니다.</p>'}

<h2>4. 담은 항목 목록(담은 순서)</h2>
${list.length
    ? `<table><thead><tr><th class="n">No.</th><th>자료명</th><th>소장기관</th><th>생산연대</th><th>식별번호</th><th>담은 검색어</th><th>담은 시각(KST)</th></tr></thead><tbody>${itemRows}</tbody></table>`
    : '<p class="warn">바구니가 비어 있습니다 — 통합검색 결과 카드의 &lsquo;🧺 바구니 담기&rsquo;를 눌러 기록을 담은 뒤 다시 내려받으세요.</p>'}

<h2>5. 인용 각주(KCI · 공문서 출처)</h2>
${cites || '<p class="fine">담긴 자료가 없어 각주가 없습니다.</p>'}

<h2>6. 재현 방법</h2>
<p class="fine">화면: ${esc(origin ? `${origin}/channels#search` : '/channels#search')} 에서 같은 검색어로 다시 검색하면 같은 호출이 재현됩니다(서버 10분 캐시). 바구니는 그 브라우저에 남아 있습니다.</p>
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
