// 인용 각주 자동 생성 — 검색 응답(cross_search CSV)의 '기관이 준 값'만으로 3종을 만든다.
//   ① KCI 학술 각주   ② 공문서 출처 표기   ③ BibTeX
// 원칙: 없는 값을 만들지 않는다(저자·연도·권호를 지어내지 않음). 값이 없으면 '연도 미상'처럼
// 사실대로 적거나 그 자리를 비운다. 브라우저·서버·시험(node)에서 같이 쓰는 순수 함수라
// Node API(fs·process·crypto)를 쓰지 않는다.
//
// 레코드 모양(lib/cross_csv.js parseCrossCsv 결과 + lib/channels.js 기관명):
//   { title, date, id, url, partOf, sources: ['gonghun'], inst: '국가보훈부 공훈전자사료관' }

const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();

// 기관이 준 날짜 표기를 그대로 살리되 표시만 정돈한다 (20190630 · 1909-11-09 · 1962 · 2019/1962)
export function displayDate(raw) {
  const s = clean(raw);
  if (!s) return { text: '연도 미상', year: '' };
  let m = s.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (m) return { text: `${m[1]}. ${Number(m[2])}. ${Number(m[3])}.`, year: m[1] };
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return { text: `${m[1]}. ${Number(m[2])}. ${Number(m[3])}.`, year: m[1] };
  const y = (s.match(/(1[5-9]\d{2}|20\d{2})/) || [])[1];
  return { text: s, year: y || '' };
}

// 검색일 — 인용에서 '언제 확인했는가'는 필수다(온라인 자료). 서버가 KST로 넘긴다.
export function accessDates(iso) {
  const d = iso ? new Date(iso) : new Date();
  const kst = new Date(d.getTime() + 9 * 3600e3); // UTC+9 고정(KST는 서머타임 없음)
  const p = (n) => String(n).padStart(2, '0');
  const y = kst.getUTCFullYear(), mo = kst.getUTCMonth() + 1, da = kst.getUTCDate();
  return { dot: `${y}. ${mo}. ${da}.`, dashed: `${y}-${p(mo)}-${p(da)}`, human: `${y}년 ${mo}월 ${da}일` };
}

const hostOf = (url) => {
  try { return new URL(url).host.replace(/^www\./, ''); } catch { return ''; }
};

// 식별자 없는 기록도 BibTeX 키가 겹치지 않게 — 제목 기반 FNV-1a(32bit) 고정 해시
const fnv = (s) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
};

export function citeKey(rec) {
  const src = clean((rec.sources && rec.sources[0]) || 'ka').replace(/[^a-z0-9]/gi, '').toLowerCase() || 'ka';
  const id = clean(rec.id).replace(/[^A-Za-z0-9]/g, '');
  const tail = id || fnv(`${rec.inst || ''}|${rec.title || ''}|${rec.date || ''}`);
  const key = `${src}${tail}`;
  return /^[A-Za-z]/.test(key) ? key : `ka${key}`;
}

// LaTeX(BibTeX) 특수문자 이스케이프 — 한글은 그대로 둔다(XeLaTeX·LuaLaTeX + kotex 전제)
// 한 번의 치환으로 처리한다: 역슬래시를 먼저 풀어쓰면 그 결과의 중괄호가 다시 이스케이프된다(실측).
const TEX_MAP = {
  '\\': '\\textbackslash{}', '&': '\\&', '%': '\\%', '$': '\\$', '#': '\\#', '_': '\\_',
  '{': '\\{', '}': '\\}', '~': '\\textasciitilde{}', '^': '\\textasciicircum{}',
};
export function texEscape(s) {
  return String(s == null ? '' : s).replace(/[\\&%$#_{}~^]/g, (ch) => TEX_MAP[ch]);
}

// 세 각주를 한 번에 — 서버가 레코드마다 붙여 보내고, 화면은 문자열을 복사만 한다.
export function buildCitations(rec, { accessedAt } = {}) {
  const inst = clean(rec.inst) || clean((rec.sources && rec.sources[0]) || '소장기관 미상');
  const title = clean(rec.title) || '(제목 없음)';
  const partOf = clean(rec.partOf);
  const id = clean(rec.id);
  const url = /^https?:\/\//i.test(clean(rec.url)) ? clean(rec.url) : '';
  const others = (rec.sources || []).slice(1).map((s) => clean(rec.otherInst && rec.otherInst[s] ? rec.otherInst[s] : '')).filter(Boolean);
  const d = displayDate(rec.date);
  const acc = accessDates(accessedAt);

  // ① KCI 학술 각주 — 기관(생산자), 〈자료명〉, 계열, 연도. 온라인 자료는 URL·접속일.
  //    문서 제목은 〈〉(국내 각주 표준 — 「」는 논문·기사, 『』는 서명), 기관이 준 partOf는 그대로 옮긴다.
  const kciBits = [inst, `〈${title}〉`];
  if (partOf) kciBits.push(partOf);
  kciBits.push(d.text);
  let kci = `${kciBits.join(', ').replace(/\.+$/, '')}.`; // 날짜가 '1919. 6. 30.'로 끝나도 마침표는 하나
  kci += url ? ` ${url} (${acc.dot} 접속).` : ' (온라인 원문 링크 미제공 — 기관 안내 페이지에서 확인).';
  if (others.length) kci += ` 교차 확인: ${others.join(' · ')}.`;

  // ② 공문서 출처 표기 — 「출처:」로 시작하고 소장기관·생산연도·식별번호·검색일을 한 줄에 남긴다.
  const docBits = [`출처: ${inst}`, `〈${title}〉`, d.text];
  if (id) docBits.push(`식별번호 ${id}`);
  docBits.push(`검색일 ${acc.dot}`);
  const doc = `${docBits.join(', ')}${url ? `, ${url}` : ''}`.replace(/\.+$/, '') + '.';

  // ③ BibTeX — year는 숫자 4자리일 때만(아니면 note에 '생산연도 미상'), URL은 \url{}
  const fields = [
    ['author', `{{${texEscape(inst)}}}`],
    ['title', `{{${texEscape(title)}}}`],
  ];
  if (d.year) fields.push(['year', `{${d.year}}`]);
  if (id) fields.push(['number', `{${texEscape(id)}}`]);
  if (url) fields.push(['howpublished', `{\\url{${url}}}`]);
  const noteBits = [];
  if (partOf) noteBits.push(texEscape(partOf));
  if (!d.year) noteBits.push('생산연도 미상');
  if (others.length) noteBits.push(`교차 확인: ${texEscape(others.join(' · '))}`);
  noteBits.push(`검색일 ${acc.dashed}`);
  fields.push(['note', `{${noteBits.join('; ')}}`]);
  const bibtex = `@misc{${citeKey(rec)},\n${fields.map(([k, v]) => `  ${k.padEnd(12)} = ${v}`).join(',\n')}\n}`;

  // ④ RIS — 카드에서 1클릭으로 함께 복사하고, 미리보기에도 같은 문자열을 쓴다.
  const ris = risEntry(rec, { accessedAt });

  return { key: citeKey(rec), kci, doc, bibtex, ris, inst, host: hostOf(url) };
}

// 「📋 인용 복사」 1클릭 — 카드 한 장의 3형식(KCI · BibTeX · RIS)을 한 번에 담는다.
// 화면은 이 문자열을 복사만 한다(서버·클라이언트가 같은 함수를 쓴다).
const BUNDLE_RULE = '─'.repeat(28);
export function citationBundle(rec, opts) {
  const c = buildCitations(rec, opts);
  const title = clean(rec.title) || '(제목 없음)';
  const d = displayDate(rec.date);
  const head = `${c.inst} 〈${title}〉${d.year ? ` · ${d.year}` : ''}${c.host ? ` · ${c.host}` : ''}`;
  return [
    `${head} — KCI · BibTeX · RIS`,
    '',
    BUNDLE_RULE,
    '① KCI 학술 각주',
    BUNDLE_RULE,
    c.kci,
    '',
    BUNDLE_RULE,
    '② BibTeX',
    BUNDLE_RULE,
    c.bibtex,
    '',
    BUNDLE_RULE,
    '③ RIS',
    BUNDLE_RULE,
    c.ris.replace(/\r\n/g, '\n').replace(/\n+$/, ''),
  ].join('\n');
}

// 화면 '전체 .bib 내려받기' — 레코드 배열 → 하나의 BibTeX 파일(키 중복은 a·b·c… 로 분리)
const suffix = (n) => {
  let s = '';
  for (let k = n; k >= 0; k = Math.floor(k / 26) - 1) s = String.fromCharCode(97 + (k % 26)) + s;
  return s;
};

export function citationsToBib(records, opts) {
  const seen = new Map();
  const entries = (records || []).map((r) => {
    const c = buildCitations(r, opts);
    const n = seen.get(c.key) || 0;
    seen.set(c.key, n + 1);
    return n ? c.bibtex.replace(`@misc{${c.key},`, `@misc{${c.key}${suffix(n - 1)},`) : c.bibtex;
  });
  return entries.join('\n\n') + (entries.length ? '\n' : '');
}

// RIS(EndNote·Zotero·RefWorks 호환) — 태그는 'XX  - 값' 두 칸. 레코드 사이는 빈 줄, ER로 끝낸다.
// 날짜는 YYYY/MM/DD까지만 알 때 적고, 연도만 알면 PY만 쓴다(모르는 월·일을 채우지 않는다).
const risDate = (raw) => {
  const s = clean(raw);
  let m = s.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (m) return `${m[1]}/${m[2]}/${m[3]}`;
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}/${m[2]}/${m[3]}`;
  return '';
};

const risLine = (tag, value) => `${tag}  - ${String(value == null ? '' : value).replace(/[\r\n]+/g, ' ').trim()}`;

// query는 문자열(모든 레코드 공통)이거나 함수(레코드별 검색어 — 연구 바구니처럼 여러 검색이 섞일 때)다.
// buildCitations(cite.ris)·citationBundle도 이 함수를 쓴다 — 화면 미리보기와 내려받기 파일이 어긋나지 않게.
function risEntry(rec, { accessedAt, query } = {}) {
  const acc = accessDates(accessedAt);
  const inst = clean(rec.inst) || clean((rec.sources && rec.sources[0]) || '소장기관 미상');
  const title = clean(rec.title) || '(제목 없음)';
  const partOf = clean(rec.partOf);
  const id = clean(rec.id);
  const url = /^https?:\/\//i.test(clean(rec.url)) ? clean(rec.url) : '';
  const others = (rec.sources || []).slice(1)
    .map((s) => clean(rec.otherInst && rec.otherInst[s] ? rec.otherInst[s] : '')).filter(Boolean);
  const d = displayDate(rec.date);
  const full = risDate(rec.date);

  const lines = [risLine('TY', 'GEN'), risLine('AU', inst), risLine('TI', title)];
  if (d.year) lines.push(risLine('PY', d.year));
  if (full) lines.push(risLine('DA', full));
  lines.push(risLine('PB', inst));
  if (id) lines.push(risLine('ID', id));
  if (url) lines.push(risLine('UR', url));
  const noteBits = [];
  if (partOf) noteBits.push(partOf);
  if (!d.year) noteBits.push('생산연도 미상');
  if (others.length) noteBits.push(`교차 확인: ${others.join(' · ')}`);
  noteBits.push(`검색일 ${acc.dashed}`);
  lines.push(risLine('N1', noteBits.join('; ')));
  const kw = typeof query === 'function' ? query(rec) : query;
  if (kw) lines.push(risLine('KW', clean(kw)));
  lines.push('ER  - ');
  return lines.join('\r\n');
}

export function citationsToRis(records, { accessedAt, query } = {}) {
  const entries = (records || []).map((rec) => risEntry(rec, { accessedAt, query }));
  return entries.join('\r\n\r\n') + (entries.length ? '\r\n' : '');
}
