// 연표(타임라인) 보기 — 검색 결과의 '날짜'와 '제목'에서 연도를 뽑아 연대별로 묶는다.
// 원칙(lib/cite.js와 같음): 기관이 주지 않은 연도를 지어내지 않는다.
//   · 날짜 필드에서 4자리 연도를 먼저 찾고(19190630 · 1919-06-30 · 2019/1962 · 24 Feb 1886),
//   · 날짜에 연도가 없을 때만 제목의 '1902년'·'1902 ~ 1920' 표기를 쓴다.
//   · 그래도 없으면 '연대 미상' 그룹으로 따로 모은다(0년·임의 연도로 채우지 않는다).
// 브라우저·서버·시험(node)에서 같이 쓰는 순수 함수 — Node API를 쓰지 않는다.

const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();

// 4자리 연도 — 앞뒤가 숫자로 이어지면 연도가 아니다(19190630의 '1919'는 아래 8자리 규칙이 먼저 잡는다)
const YEAR_IN_TEXT = /(^|[^\d])(1[0-9]{3}|20[0-9]{2})(?!\d)/;

export function yearFromDate(raw) {
  const s = clean(raw);
  if (!s) return null;
  // 19190630 — 날짜만 있는 8자리(YYYYMMDD)
  let m = s.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (m) {
    const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
    if (y >= 1000 && y <= 2099 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31) return y;
  }
  // 1919-06-30 · 1919. 6. 30. · 2019/1962 · 1974 ~ · 24 Feb 1886 — 첫 연도
  m = s.match(YEAR_IN_TEXT);
  return m ? Number(m[2]) : null;
}

export function yearFromTitle(raw) {
  const s = clean(raw);
  if (!s) return null;
  let m = s.match(/(1[0-9]{3}|20[0-9]{2})\s*년/); // '1902년' · '1980년대'
  if (m) return Number(m[1]);
  m = s.match(/(1[0-9]{3}|20[0-9]{2})\s*[~～\-–—]\s*(1[0-9]{3}|20[0-9]{2})/); // '1902 ~ 1920'
  if (m) return Number(m[1]);
  return null;
}

// 화면·문서가 함께 쓰는 판정 — 어디서 연도를 얻었는지(yearFrom)까지 남긴다
export function extractYear(rec) {
  const date = clean(rec && rec.date);
  const fromDate = yearFromDate(date);
  if (fromDate != null) return { year: fromDate, yearFrom: 'date' };
  const fromTitle = yearFromTitle(rec && rec.title);
  if (fromTitle != null) return { year: fromTitle, yearFrom: 'title' };
  return { year: null, yearFrom: '' };
}

export function eraLabel(year) {
  if (year == null || !Number.isFinite(year)) return '연대 미상';
  return `${Math.floor(year / 10) * 10}년대`;
}

const itemKey = (it) => it.rec.node || `${(it.rec.sources || [])[0] || 'rec'}:${it.rec.title || ''}:${it.i}`;

// records → { groups, total, dated, undated, earliest, latest }
// groups: 연대 오름차순 + 마지막에 '연대 미상'. 각 항목은 { rec, year, yearFrom, key }.
export function timelineGroups(records) {
  const items = (records || []).map((rec, i) => {
    const { year, yearFrom } = extractYear(rec);
    return { rec, i, year, yearFrom, key: itemKey({ rec, i }) };
  });
  const byDecade = new Map();
  const undated = [];
  for (const it of items) {
    if (it.year == null) { undated.push(it); continue; }
    const dec = Math.floor(it.year / 10) * 10;
    if (!byDecade.has(dec)) byDecade.set(dec, []);
    byDecade.get(dec).push(it);
  }
  const byYearThenDate = (a, b) => (a.year - b.year)
    || clean(a.rec.date).localeCompare(clean(b.rec.date))
    || clean(a.rec.title).localeCompare(clean(b.rec.title), 'ko');
  const groups = [...byDecade.keys()].sort((a, b) => a - b).map((dec) => {
    const list = byDecade.get(dec).sort(byYearThenDate);
    const years = list.map((x) => x.year);
    return { id: `era-${dec}`, label: `${dec}년대`, from: Math.min(...years), to: Math.max(...years), items: list };
  });
  if (undated.length) groups.push({ id: 'era-unknown', label: '연대 미상', from: null, to: null, items: undated });

  const dated = items.filter((x) => x.year != null).map((x) => x.year);
  return {
    groups,
    total: items.length,
    dated: dated.length,
    undated: undated.length,
    earliest: dated.length ? Math.min(...dated) : null,
    latest: dated.length ? Math.max(...dated) : null,
  };
}

// 연대별 건수 — 화면 요약·.doc '연대 분포' 표가 같은 값을 쓴다
export function eraCounts(groups) {
  return (groups || []).map((g) => ({ label: g.label, from: g.from, to: g.to, count: (g.items || []).length, undated: g.from == null }));
}
