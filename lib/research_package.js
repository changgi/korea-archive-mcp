// 통합 연구 패키지(.zip) — /channels 의 검색 결과 한 벌을 '연구자가 바로 쓰는 묶음'으로 만든다.
//   00-안내.txt      이 묶음이 무엇인지·어떻게 읽는지(UTF-8 BOM)
//   01-조사결과.csv  조사 결과 목록(UTF-8 BOM · lib/record_export.js)
//   02-서지.bib      BibTeX(lib/cite.js)
//   03-서지.ris      RIS(lib/cite.js)
//   04-연구-요약서.doc Word 호환 조사 결과서(UTF-8 BOM · lib/report_doc.js)
//   05-43채널-현황.csv 43개 채널 상태표(UTF-8 BOM · 이번 실측)
//
// 원칙
//   · 값은 기관 응답 원문 그대로 — 이 파일은 '옮기기'만 하고 지어내지 않는다.
//   · 파일 이름·안내문·열 이름은 KO/EN(lib/i18n.js와 같은 언어 값)으로 바꾸되, 값은 번역하지 않는다.
//   · 브라우저 안에서만 만든다 — 서버 저장·외부 전송 0B. ZIP은 무압축(store)·UTF-8 플래그(lib/zip.js).
import { buildRecordsCsv, kstStamp } from './record_export.js';
import { citationsToBib, citationsToRis } from './cite.js';
import { buildSearchDoc } from './report_doc.js';
import { zipStore } from './zip.js';
import { scopeLabel } from './i18n.js';

export const PACKAGE_VERSION = 1;

// ZIP 안 파일 이름 — KO가 원본, EN은 같은 뜻의 영어 이름
export const PACKAGE_FILES = {
  ko: {
    guide: '00-안내.txt',
    records: '01-조사결과.csv',
    bib: '02-서지.bib',
    ris: '03-서지.ris',
    doc: '04-연구-요약서.doc',
    channels: '05-43채널-현황.csv',
  },
  en: {
    guide: '00-README.txt',
    records: '01-records.csv',
    bib: '02-references.bib',
    ris: '03-references.ris',
    doc: '04-research-summary.doc',
    channels: '05-43-channels-status.csv',
  },
};

export const packageFileNames = (lang) => (lang === 'en' ? PACKAGE_FILES.en : PACKAGE_FILES.ko);

const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
const safePart = (s) => clean(s).replace(/[^0-9A-Za-z가-힣_-]+/g, '_').slice(0, 40) || 'query';
const stamp = (iso) => kstStamp(iso).replace(/[-:]/g, '').replace(' ', '_');

// 내려받기 이름 — KOREA_ARCHIVE_통합연구패키지_유관순_20261206_1530.zip
export function packageFileName({ query = '', iso = '', lang = 'ko' } = {}) {
  return lang === 'en'
    ? `KOREA_ARCHIVE_research-package_${safePart(query)}_${stamp(iso)}.zip`
    : `KOREA_ARCHIVE_통합연구패키지_${safePart(query)}_${stamp(iso)}.zip`;
}

// ── 43채널 현황 CSV ────────────────────────────────────────────────────────────
// rows: [{ key, name, countryKo, countryEn, kind, status, statusLabel, count, ms, gold, keyEnv, keyOn, message }]
export const CHANNEL_CSV_COLUMNS = {
  ko: [
    ['key', '채널키'], ['name', '기관명'], ['country', '국가·권역'], ['kind', '구분'],
    ['status', '상태'], ['count', '응답건수'], ['ms', '응답시간(ms)'], ['gold', '대표질의'],
    ['keyEnv', '키환경변수'], ['keyOn', '키설정'], ['message', '메시지'],
  ],
  en: [
    ['key', 'Channel key'], ['name', 'Institution'], ['country', 'Country / region'], ['kind', 'Type'],
    ['status', 'Status'], ['count', 'Hits'], ['ms', 'Response (ms)'], ['gold', 'Golden query'],
    ['keyEnv', 'Key env var'], ['keyOn', 'Key set'], ['message', 'Message'],
  ],
};

const csvCell = (v) => {
  const s = v == null ? '' : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const KIND_LABEL = {
  ko: { domestic: '국내', intl: '국외', aggregator: '집계', intlOrg: '국제기구', self: '자체' },
  en: { domestic: 'Domestic', intl: 'Overseas', aggregator: 'Aggregator', intlOrg: 'International org.', self: 'Own' },
};

export function buildChannelsStatusCsv({
  rows = [], lang = 'ko', measuredAt = '', generatedAt = '', source = '', basis = '', total = 0,
} = {}) {
  const en = lang === 'en';
  const cols = CHANNEL_CSV_COLUMNS[en ? 'en' : 'ko'];
  const kind = KIND_LABEL[en ? 'en' : 'ko'];
  const lines = [];
  lines.push(csvCell(en ? 'KOREA ARCHIVE — channel status (live health check)' : 'KOREA ARCHIVE — 43개 채널 상태표(실측)'));
  lines.push(`${en ? 'Generated' : '생성'},${csvCell(`${kstStamp(generatedAt || measuredAt)} KST`)}`);
  lines.push(`${en ? 'Measured at' : '측정 시각'},${csvCell(measuredAt ? `${kstStamp(measuredAt)} KST` : '—')}`);
  if (source) lines.push(`${en ? 'Source' : '출처'},${csvCell(source)}`);
  if (basis) lines.push(`${en ? 'Basis' : '기준'},${csvCell(basis)}`);
  lines.push(`${en ? 'Channels' : '채널'},${csvCell(typeof total === 'number' && total ? total : (rows || []).length)}`);
  lines.push('');
  lines.push(cols.map(([, h]) => csvCell(h)).join(','));
  for (const r of rows || []) {
    const on = r.keyEnv ? (r.keyOn ? (en ? 'set' : '설정') : (en ? 'not set' : '미설정')) : (en ? 'no key' : '무키');
    const vals = {
      key: r.key, name: r.name, country: (en ? r.countryEn || r.countryKo : r.countryKo) || '', kind: kind[r.kind] || r.kind,
      status: r.statusLabel || r.status, count: r.count == null ? '' : r.count, ms: r.ms == null ? '' : r.ms,
      gold: r.gold, keyEnv: r.keyEnv, keyOn: on, message: r.message,
    };
    lines.push(cols.map(([k]) => csvCell(vals[k])).join(','));
  }
  lines.push('');
  if (en) {
    lines.push(csvCell('* Status is exactly what source_profile(health) returned — a missing key reads "not set", never 0 hits.'));
    lines.push(csvCell('* A blank response time means no measurement; blank hits means the channel did not answer.'));
  } else {
    lines.push(csvCell('※ 상태는 source_profile(health) 실호출 결과 그대로입니다 — 키 미설정은 0건이 아니라 \'조회 불가\'입니다.'));
    lines.push(csvCell('※ 응답시간이 빈 칸이면 미측정, 건수가 빈 칸이면 응답하지 못한 채널입니다.'));
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

// ── 00-안내.txt ────────────────────────────────────────────────────────────────
// 연구자가 압축을 풀고 처음 여는 파일 — 무엇이 들었고 어떻게 읽는지, 무엇을 하지 않았는지(불변 원칙)를 적는다.
export function buildPackageGuide({
  lang = 'ko', query = '', scope = 'all', scopeText = '', measuredAt = '', generatedAt = '',
  origin = '', records = 0, total = null, channels = 0, channelsIncluded = false, note = '',
} = {}) {
  const en = lang === 'en';
  const names = packageFileNames(lang);
  const at = `${kstStamp(generatedAt || measuredAt)} KST`;
  const measured = measuredAt ? `${kstStamp(measuredAt)} KST` : '—';
  const totalN = typeof total === 'number' ? total : records;
  const scopeName = clean(scopeText) || scopeLabel(lang, scope);
  const L = [];
  const rule = '='.repeat(64);
  if (en) {
    L.push('KOREA ARCHIVE — research package');
    L.push(rule);
    L.push(`Generated: ${at}`);
    L.push(`Query: ${clean(query) || '—'}`);
    L.push(`Scope: ${scopeName}`);
    L.push(`Searched at: ${measured}`);
    L.push(`Included: ${totalN === records ? `${records} records` : `${records} of ${totalN} merged records`}`);
    if (origin) L.push(`Reproduce: ${origin}/channels — same query and scope issue the same call.`);
    L.push('');
    L.push('Files');
    L.push(`  ${names.records.padEnd(24)} records as CSV (UTF-8 BOM — opens straight in Excel/Sheets)`);
    L.push(`  ${names.bib.padEnd(24)} BibTeX (Zotero, JabRef, papers)`);
    L.push(`  ${names.ris.padEnd(24)} RIS (EndNote, Zotero, RefWorks)`);
    L.push(`  ${names.doc.padEnd(24)} Word-compatible research summary (UTF-8 BOM, A4)`);
    L.push(`  ${names.channels.padEnd(24)} ${channelsIncluded ? `status of ${channels} channels as measured` : 'channel status — not included (inventory unavailable)'}`);
    L.push('');
    L.push('Reading');
    L.push('  · CSV files carry a UTF-8 BOM so Korean does not garble in Excel or Google Sheets.');
    L.push('  · The .doc is HTML-based Word; it opens in Word and Hangul (HWP). Its report template is Korean.');
    L.push('  · Korean fields in BibTeX read best with XeLaTeX/LuaLaTeX + kotex (or BibLaTeX).');
    L.push('  · RIS: use File → Import in EndNote or Zotero.');
    L.push('  · Record titles, dates, holding institutions and messages are the institutions\' original text — only column names and this guide are translated.');
    L.push('');
    L.push('Principles');
    L.push('  · Values are the institutions\' original responses; missing values stay blank or "date unknown" — nothing is invented.');
    L.push('  · 0 hits does not mean the institution holds nothing: no answer, a block and a different spelling are shown separately.');
    L.push('  · Every file was assembled inside the browser: 0 bytes were sent anywhere.');
    if (note) { L.push(''); L.push(`Note: ${clean(note)}`); }
  } else {
    L.push('KOREA ARCHIVE — 통합 연구 패키지');
    L.push(rule);
    L.push(`만든 시각: ${at}`);
    L.push(`검색어: ${clean(query) || '—'}`);
    L.push(`범위: ${scopeName}`);
    L.push(`검색 일시: ${measured}`);
    L.push(`수록: ${totalN === records ? `${records}건` : `응답 병합 ${totalN}건 중 ${records}건`}`);
    if (origin) L.push(`재현: ${origin}/channels — 같은 검색어·범위로 다시 조회하면 같은 호출입니다.`);
    L.push('');
    L.push('파일 6종');
    L.push(`  ${names.records.padEnd(24)} 조사 결과 목록(UTF-8 BOM — 엑셀·구글 시트에서 바로 열림)`);
    L.push(`  ${names.bib.padEnd(24)} BibTeX(인용 관리·논문)`);
    L.push(`  ${names.ris.padEnd(24)} RIS(EndNote·Zotero·RefWorks)`);
    L.push(`  ${names.doc.padEnd(24)} Word 호환 연구 요약서(UTF-8 BOM · A4)`);
    L.push(`  ${names.channels.padEnd(24)} ${channelsIncluded ? `43개 채널 상태표 — 이번 실측 ${channels}곳` : '43개 채널 상태표 — 넣지 못했습니다(인벤토리 미수신)'}`);
    L.push('');
    L.push('읽는 법');
    L.push('  · CSV는 UTF-8 BOM으로 저장되어 엑셀·구글 시트에서 한글이 깨지지 않습니다.');
    L.push('  · .doc은 HTML 기반 Word 문서로 Word·한글에서 바로 열립니다.');
    L.push('  · BibTeX의 한글 필드는 XeLaTeX/LuaLaTeX + kotex(또는 BibLaTeX)에서 읽습니다.');
    L.push('  · RIS는 EndNote·Zotero에서 File → Import로 불러옵니다.');
    L.push('  · 레코드의 제목·연대·소장기관·메시지는 기관 응답 원문 그대로이며, 열 이름과 이 안내문만 영어로 바뀝니다.');
    L.push('');
    L.push('원칙');
    L.push('  · 값은 기관 응답 원문 그대로입니다 — 없는 값은 빈 칸·\'연도 미상\'이고 지어내지 않습니다.');
    L.push('  · 0건은 \'그 기관에 기록이 없다\'는 뜻이 아닙니다(응답 없음·차단·표기 차이를 따로 표시).');
    L.push('  · 모든 파일은 브라우저 안에서 만들어졌습니다 — 외부 전송 0B.');
    if (note) { L.push(''); L.push(`참고: ${clean(note)}`); }
  }
  L.push('');
  return `\uFEFF${L.join('\r\n')}\r\n`;
}

// ── 패키지 전체 ────────────────────────────────────────────────────────────────
// search: /api/channels/search 응답(화면이 받은 그대로). records: 이번에 내보낼 레코드(전체/체크).
export function buildResearchPackage({
  lang = 'ko', query = '', scope = 'all', scopeText = '', measuredAt = '', generatedAt = '', origin = '',
  records = [], total = null, nameOf = null, channels = [], tally = {}, sourcesRequested = 0,
  timeline = null, selection = '', channelRows = [], channelMeta = {}, note = '',
} = {}) {
  if (!Array.isArray(records) || !records.length) {
    throw new Error('통합 연구 패키지: 내보낼 기록이 없습니다');
  }
  const en = lang === 'en';
  const names = packageFileNames(lang);
  const iso = generatedAt || new Date().toISOString();
  const scopeName = clean(scopeText) || scopeLabel(lang, scope);

  const csv = buildRecordsCsv({
    query, scopeLabel: scopeName, measuredAt, generatedAt: iso, origin,
    records, total, nameOf, lang, note: selection,
  });

  const bibHead = en
    ? `% KOREA ARCHIVE — search results '${clean(query)}' — ${records.length} records${selection ? ` (${selection})` : ''} · ${kstStamp(measuredAt || iso)} KST\n`
      + `% Reproduce: cross_search(query='${clean(query)}', sources=${sourcesRequested} channels, max_per_source=2, format='csv') → ${origin}/api/channels/search\n`
      + '% Korean fields are read by XeLaTeX/LuaLaTeX + kotex (or BibLaTeX).\n\n'
    : `% KOREA ARCHIVE 통합검색 '${clean(query)}' — ${records.length}건${selection ? ` (${selection})` : ''} · ${kstStamp(measuredAt || iso)} KST\n`
      + `% 재현: cross_search(query='${clean(query)}', sources=${sourcesRequested}채널, max_per_source=2, format='csv') → ${origin}/api/channels/search\n`
      + '% 한글 필드는 XeLaTeX/LuaLaTeX + kotex(또는 BibLaTeX)에서 읽습니다.\n\n';
  const bib = bibHead + citationsToBib(records, { accessedAt: measuredAt || iso });
  const ris = citationsToRis(records, { accessedAt: measuredAt || iso, query });

  const docHtml = buildSearchDoc({
    query, scopeLabel: scopeName, measuredAt, generatedAt: iso, origin,
    channels, tally, records, total: typeof total === 'number' ? total : records.length,
    sourcesRequested, timeline, selection,
  });
  const doc = `\uFEFF${docHtml}`;

  const channelsIncluded = Array.isArray(channelRows) && channelRows.length > 0;
  const channelsCsv = channelsIncluded ? buildChannelsStatusCsv({
    rows: channelRows, lang, measuredAt, generatedAt: iso,
    source: channelMeta.source || '', basis: channelMeta.basis || '',
    total: channelMeta.total || channelRows.length,
  }) : '';

  const guide = buildPackageGuide({
    lang, query, scope, scopeText: scopeName, measuredAt, generatedAt: iso, origin,
    records: records.length, total, channels: channelRows.length, channelsIncluded, note,
  });

  const files = [
    { name: names.guide, data: guide },
    { name: names.records, data: csv },
    { name: names.bib, data: bib },
    { name: names.ris, data: ris },
    { name: names.doc, data: doc },
  ];
  if (channelsIncluded) files.push({ name: names.channels, data: channelsCsv });

  const bytes = zipStore(files, { date: iso });
  return {
    name: packageFileName({ query, iso, lang }),
    bytes,
    files: files.map((f) => ({ name: f.name, size: new TextEncoder().encode(String(f.data)).length })),
    channelsIncluded,
    guide,
    csv,
    bib,
    ris,
    doc,
  };
}
