// 검색 결과 레코드 → CSV(UTF-8 BOM) — 화면(/channels)이 '체크한 카드'나 '이번 결과 전체'를
// 엑셀·구글 시트에서 바로 열 수 있게 만든다. 순수 함수다(다른 lib을 import하지 않는다 —
// scripts/ci-verify.mjs가 이 파일을 단독으로 불러 시험한다).
//
// 원칙: 값은 /api/channels/search 응답에 있는 것만 쓴다. 없는 값은 빈 칸으로 두고,
//       인용 각주는 서버가 붙인 r.cite(KCI·공문서)를 그대로 옮긴다 — 여기서 지어내지 않는다.
//       BOM은 파일 맨 앞에 붙여 엑셀이 '한글 깨짐' 없이 읽게 한다(줄바꿈은 CRLF, RFC4180 따옴표).

const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();

const csvCell = (v) => {
  const s = v == null ? '' : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

// KST 고정(서머타임 없음)
export function kstStamp(iso) {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return String(iso || '');
  const k = new Date(d.getTime() + 9 * 3600e3);
  const p = (n) => String(n).padStart(2, '0');
  return `${k.getUTCFullYear()}-${p(k.getUTCMonth() + 1)}-${p(k.getUTCDate())} ${p(k.getUTCHours())}:${p(k.getUTCMinutes())}:${p(k.getUTCSeconds())}`;
}

// 내려받기 파일 이름 — 검색어·KST. 브라우저가 파일 이름에 못 쓰는 문자는 _로 바꾼다.
// lang: 'en'이면 영어 이름(값은 그대로) — 같은 파일을 두 언어로 받을 때 구분된다.
export function recordsCsvFileName(query, iso, lang = 'ko') {
  const safe = clean(query).replace(/[^0-9A-Za-z가-힣_-]+/g, '_').slice(0, 40) || 'query';
  const stamp = kstStamp(iso).replace(/[-:]/g, '').replace(' ', '_');
  return lang === 'en'
    ? `KOREA_ARCHIVE_records_${safe}_${stamp}.csv`
    : `KOREA_ARCHIVE_검색결과_${safe}_${stamp}.csv`;
}

// CSV 열 — 화면 카드가 보여 주는 값과 같은 것만. 인용 각주는 서버(r.cite)가 준 문자열.
export const RECORD_CSV_HEADER = [
  'No.', '채널키', '소장기관', '자료명', '생산연대', '식별번호', '계열',
  '원문URL', '교차 소장', 'KCI 학술 각주', '공문서 출처 표기',
];
// EN 내려받기 — 열 이름만 영어로 바꾸고 값(기관 원문)은 그대로 둔다. 값을 번역하면 원문 대조가
// 안 되기 때문이다. 화면의 KO/EN 전환(lib/i18n.js)이 이 표를 쓴다.
export const RECORD_CSV_HEADER_EN = [
  'No.', 'Channel', 'Holding institution', 'Title', 'Date', 'Identifier', 'Series',
  'Source URL', 'Also held by', 'KCI citation', 'Official-document source',
];
export const recordCsvHeader = (lang) => (lang === 'en' ? RECORD_CSV_HEADER_EN : RECORD_CSV_HEADER);

const rowOf = (r, i, nameOf) => {
  const sources = (r && r.sources) || [];
  const inst = clean(r && r.inst) || clean((nameOf && nameOf[sources[0]]) || '') || clean(sources[0]) || '소장기관 미상';
  const others = sources.slice(1)
    .map((s) => clean((r && r.otherInst && r.otherInst[s]) || (nameOf && nameOf[s]) || s))
    .filter(Boolean);
  const cite = (r && r.cite) || {};
  return [
    String(i + 1),
    sources.join('+'),
    inst,
    clean(r && r.title) || '(제목 없음)',
    clean(r && r.date) || '연도 미상',
    clean(r && r.id),
    clean(r && r.partOf),
    /^https?:\/\//i.test(String((r && r.url) || '')) ? String(r.url) : '',
    others.join(' · '),
    clean(cite.kci),
    clean(cite.doc),
  ];
};

// records = 이번에 내보낼 레코드(전체 또는 체크한 카드), total = 응답이 병합했다고 밝힌 건수.
// 둘이 다르면 머리줄에 '응답 N건 중 M건 수록'이라고 사실대로 적는다(감추지 않는다).
export function buildRecordsCsv({
  query = '', scopeLabel = '전체', measuredAt = '', generatedAt = '', origin = '',
  records = [], total = null, nameOf = null, note = '', lang = 'ko',
} = {}) {
  const recs = Array.isArray(records) ? records : [];
  const at = kstStamp(generatedAt || measuredAt);
  const measured = measuredAt ? `${kstStamp(measuredAt)} KST` : '—';
  const totalN = typeof total === 'number' ? total : recs.length;
  const en = lang === 'en';
  const lines = [];
  lines.push(csvCell(en ? 'KOREA ARCHIVE — search results' : 'KOREA ARCHIVE — 통합검색 결과 목록'));
  lines.push(`${en ? 'Generated' : '생성'},${csvCell(`${at} KST`)}`);
  lines.push(`${en ? 'Query' : '검색어'},${csvCell(clean(query))}`);
  lines.push(`${en ? 'Scope' : '범위'},${csvCell(clean(scopeLabel) || (en ? 'All' : '전체'))}`);
  lines.push(`${en ? 'Searched at' : '검색 일시'},${csvCell(measured)}`);
  lines.push(`${en ? 'Included' : '수록'},${csvCell(totalN === recs.length
    ? (en ? `${recs.length} records` : `${recs.length}건`)
    : (en ? `${recs.length} of ${totalN} merged records` : `응답 병합 ${totalN}건 중 ${recs.length}건`))}`);
  lines.push('');
  lines.push(recordCsvHeader(lang).map(csvCell).join(','));
  recs.forEach((r, i) => lines.push(rowOf(r, i, nameOf).map(csvCell).join(',')));
  lines.push('');
  if (en) {
    lines.push(csvCell('* Values are the institutions\' original response text — missing values stay blank or "date unknown"; nothing is invented.'));
    lines.push(csvCell('* A blank Source URL means the institution gave no link for that record (check the institution\'s own page).'));
    if (note) lines.push(csvCell(`* ${note}`));
    if (origin) lines.push(csvCell(`* Reproduce: ${origin}/channels — the same query and scope issues the same call.`));
  } else {
    lines.push(csvCell('※ 값은 기관 응답 원문 그대로입니다 — 없는 값은 빈 칸·\'연도 미상\'이며 지어내지 않습니다.'));
    lines.push(csvCell('※ 원문URL이 빈 카드는 기관이 링크를 주지 않은 기록입니다(기관 안내 페이지에서 확인).'));
    if (note) lines.push(csvCell(`※ ${note}`));
    if (origin) lines.push(csvCell(`※ 재현: ${origin}/channels — 같은 검색어·범위로 다시 조회하면 같은 호출입니다.`));
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
