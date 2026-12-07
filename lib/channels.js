// 채널 레지스트리 — MCP 서버(app/api/[transport]/route.js)와 웹(채널 현황 API·페이지)이
// 같은 원본을 본다. "지식은 서버로, 실행은 환경별 경로로" 원칙: 채널 목록을 화면에 굳히지 않고
// 이 파일 하나에서 계산한다. 채널을 추가하면 ARCHIVE_META·CH_NOTE·GOLD에만 적으면 된다.
import { ledgerConf } from './ledger.js';
import { RESEARCH_PRESETS, pickKnown } from './presets.js';

// 소장기관 정식명·국가 — manifest heldBy·karda archive 노드에 주입(v1.71)
export const ARCHIVE_META = {
  tna: { n: 'The National Archives (영국 국립기록관)', c: 'GB' }, ia: { n: 'Internet Archive', c: 'INT' },
  gallica: { n: 'Gallica (프랑스 국립도서관 BnF)', c: 'FR' }, europeana: { n: 'Europeana', c: 'EU' },
  nara: { n: 'U.S. National Archives (NARA)', c: 'US' }, archives: { n: '국가기록원', c: 'KR' },
  nlk: { n: '국립중앙도서관', c: 'KR' }, nedb: { n: '국가기록원 개방데이터', c: 'KR' },
  koreanwar: { n: 'KOREAN WAR ARCHIVES 6·25전쟁 아카이브센터', c: 'KR' },
  jacar: { n: '아시아역사자료센터 JACAR', c: 'JP' }, earchive: { n: '국사편찬위원회 전자사료관', c: 'KR' },
  i815: { n: '독립기념관 한국독립운동정보시스템', c: 'KR' }, gonghun: { n: '국가보훈부 공훈전자사료관', c: 'KR' },
  ktv: { n: 'KTV e영상역사관', c: 'KR' }, oldnews: { n: '국립중앙도서관 대한민국 신문 아카이브', c: 'KR' },
  much: { n: '대한민국역사박물관', c: 'KR' }, indy: { n: '국가기록원 독립운동판결문', c: 'KR' },
  heritage: { n: '국가유산청 국가유산포털', c: 'KR' }, kyudb: { n: '서울대 규장각한국학연구원', c: 'KR' },
  jsg: { n: '한국학중앙연구원 장서각', c: 'KR' }, awm: { n: 'Australian War Memorial', c: 'AU' },
  smithsonian: { n: '스미스소니언 협회(Open Access)', c: 'US' }, dpla: { n: '미국 디지털공공도서관(DPLA)', c: 'US' },
  delpher: { n: '네덜란드 왕립도서관 Delpher(신문·ANP)', c: 'NL' }, artmus: { n: '미국 미술관 3곳(메트로폴리탄·시카고·클리블랜드)', c: 'US' },
  itkc: { n: '한국고전번역원 한국고전종합DB', c: 'KR' }, frus: { n: '미 국무부 외교문서(FRUS)', c: 'US' },
  wellcome: { n: '웰컴 컬렉션(Wellcome Collection, 영국)', c: 'GB' }, naj: { n: '일본 국립공문서관(NAJ) 디지털아카이브', c: 'JP' },
  loc: { n: '미국 의회도서관 사진·판화(LoC P&P)', c: 'US' }, nlna: { n: 'Nationaal Archief (네덜란드)', c: 'NL' },
  dnz: { n: 'DigitalNZ (뉴질랜드 집계)', c: 'NZ' }, nzarch: { n: 'Archives New Zealand Te Rua Mahara', c: 'NZ' },
  commons: { n: 'Wikimedia Commons', c: 'INT' }, un: { n: 'UN Digital Library', c: 'INT' },
  ndl: { n: '일본 국립국회도서관 NDL', c: 'JP' },
  seoul: { n: '서울기록원', c: 'KR' }, foia: { n: '정보공개포털·서울소통광장', c: 'KR' },
  aks: { n: '한국학중앙연구원 한국고문서자료관', c: 'KR' }, gallery: { n: 'KOREA ARCHIVE IIIF 갤러리(30곳 탐방·100선 실물 기록)', c: 'KR' },
  ledger: { n: 'KOREA ARCHIVE 발견 누적 원장(사용자 발굴 기록)', c: 'KR' }, okchf: { n: '국외소재문화유산재단 대국민 아카이브', c: 'KR' },
  nrich: { n: '국립문화유산연구원 국가유산 지식이음', c: 'KR' },
};

// 서버 키가 필요한 채널 — 키 값은 어디에도 노출하지 않고 '설정 여부'만 쓴다
export const CH_KEY = {
  nara: { env: 'NARA_API_KEY', mode: '필수' }, archives: { env: 'ARCHIVES_API_KEY', mode: '필수' }, nlk: { env: 'NLK_API_KEY', mode: '필수' },
  smithsonian: { env: 'SI_API_KEY', mode: '필수' }, dpla: { env: 'DPLA_API_KEY', mode: '필수' },
  europeana: { env: 'EUROPEANA_API_KEY', mode: '조건부', note: '없으면 공용 demo 키로 동작(결과 제한)' },
  dnz: { env: 'DNZ_API_KEY', mode: '조건부', note: '없으면 익명 호출(서버 망에서 403 잦음)' },
  nedb: { env: 'NEDB_INDEX_URL', mode: '조건부', note: '없으면 한국사DB 라이브 통합검색으로 폴백' },
  koreanwar: { env: 'KOREANWAR_API_TOKEN', mode: '조건부', note: '없으면 페이지 파싱 채널만(OpenAPI 메타 제외)' },
  ledger: { env: 'LEDGER_REDIS', mode: '조건부', note: '원장(누적 발굴) 쓰기·조회 기능' },
};
// 같은 기관의 다른 창구·묶음 채널 — '기관 수'를 셀 때 중복으로 새지 않게 설명에 남긴다
export const CH_NOTE = {
  nedb: '설정 시 색인, 없으면 한국사DB 라이브 폴백',
  indy: '본체 점검 시 부분 대체 테마관',
  oldnews: '신문 1883~1960 — nlk와 같은 기관의 다른 창구',
  artmus: '메트로폴리탄·시카고·클리블랜드 3곳(한국 관련만)',
  europeana: '유럽 40여 개국 집계 — 원 소장처는 dataProvider',
  dpla: '미국 도서관·박물관·기록관 집계 — 원 소장처는 provider',
  dnz: '뉴질랜드 집계(30여 기관)',
  ia: 'NARA 재게시본(gov.archives.arc.NAID)은 원본과 병합',
  commons: 'PD 중심 — 재이용 조건은 파일별 라이선스',
  gallery: '자체 IIIF 갤러리(30곳 탐방·100선)',
  ledger: '자체 발견 누적 원장(사용자 발굴 기록)',
  koreanwar: '토큰 승인 시 OpenAPI 메타·KOGL 채널 추가',
  frus: '미 국무부 외교문서 정본 시리즈',
  aks: '문중·서원 고문서 172곳',
  nrich: '연구DB 정적 색인 포함',
  okchf: '조사보고서·발간자료',
  much: 'e뮤지엄 계열 소장품·공공누리 표기',
  heritage: '국보·보물·사적',
  foia: '본문 열람은 브라우저 전용',
  seoul: '국가기록원 점검 시 부분 대체 경로',
  archives: '본체 점검 시 개방데이터·판결문·서울기록원으로 대체',
};
export const CH_FLAG = { KR: '🇰🇷', US: '🇺🇸', GB: '🇬🇧', FR: '🇫🇷', EU: '🇪🇺', JP: '🇯🇵', AU: '🇦🇺', NL: '🇳🇱', NZ: '🇳🇿', INT: '🌐', SELF: '◆' };

// 자체 자산(외부 기관이 아닌 우리 저장소) — 국가 분류에서 분리
export const SELF_KEYS = ['gallery', 'ledger'];
export const SELF = new Set(SELF_KEYS);

export const COUNTRY = {
  KR: { ko: '대한민국', en: 'Republic of Korea', kind: 'domestic' },
  US: { ko: '미국', en: 'United States', kind: 'intl' },
  GB: { ko: '영국', en: 'United Kingdom', kind: 'intl' },
  FR: { ko: '프랑스', en: 'France', kind: 'intl' },
  NL: { ko: '네덜란드', en: 'Netherlands', kind: 'intl' },
  JP: { ko: '일본', en: 'Japan', kind: 'intl' },
  AU: { ko: '호주', en: 'Australia', kind: 'intl' },
  NZ: { ko: '뉴질랜드', en: 'New Zealand', kind: 'intl' },
  EU: { ko: '유럽연합 집계', en: 'European Union (aggregator)', kind: 'aggregator' },
  INT: { ko: '국제기구', en: 'International organisations', kind: 'intlOrg' },
  SELF: { ko: '자체 자산', en: 'Own assets', kind: 'self' },
};
export const GROUP_ORDER = ['KR', 'US', 'GB', 'FR', 'NL', 'JP', 'AU', 'NZ', 'EU', 'INT', 'SELF'];

// 헬스체크 골든 질의 — 채널이 살아 있는지 '그 기관에서 실제로 결과가 나오는 질의'로 잰다
export const GOLD = {
  smithsonian: 'Korean War', dpla: 'Korean War', delpher: 'Korea', artmus: 'Korea Joseon', itkc: '임진왜란', frus: 'Korea',
  wellcome: 'Korea', naj: '朝鮮総督府', loc: 'Korea War', tna: 'Korea', ia: 'Korea', gallica: 'Corée', europeana: 'Korea', nara: 'Korea',
  archives: '한국전쟁', nlk: '한국전쟁', nedb: '한강', koreanwar: '장진호', jacar: 'Chosen', earchive: '제주도', i815: '안중근', gonghun: '안중근',
  ktv: '대한뉴스', oldnews: '의병', much: '판문점', indy: '유관순', heritage: '숭례문', kyudb: '절목', jsg: '의궤', awm: 'Kapyong',
  nlna: 'Korea', dnz: 'Korean War', nzarch: 'Korea', commons: 'Seoul 1950', un: 'Korea armistice', ndl: '조선총독부', seoul: '한강',
  foia: '회의', aks: '문중', gallery: '흥남', okchf: '불화', nrich: '미륵사',
};

export const keyOn = (k) => {
  const c = CH_KEY[k];
  return c ? (c.env === 'LEDGER_REDIS' ? !!ledgerConf() : !!process.env[c.env]) : null;
};

// 채널 한 건의 공개 정보 — 화면·API·MCP 리소스가 같은 모양을 쓴다
export const channelInfo = (k) => {
  const m = ARCHIVE_META[k] || { n: k, c: 'INT' };
  const c = SELF.has(k) ? 'SELF' : (m.c || 'INT');
  const key = CH_KEY[k] || null;
  return {
    key: k, name: m.n, country: c, flag: CH_FLAG[c] || '·',
    countryKo: (COUNTRY[c] || {}).ko || c, kind: (COUNTRY[c] || {}).kind || 'intl',
    keyEnv: key ? key.env : null, keyMode: key ? key.mode : '무키',
    keyOn: key ? keyOn(k) : null,
    note: CH_NOTE[k] || '', gold: GOLD[k] || null,
    self: SELF.has(k),
  };
};

// 43채널 = 국내 20 · 국외 21 · 자체 2 — 그룹·집계를 매 호출마다 계산(채널이 늘어도 낡지 않는다)
export const inventory = () => {
  const keys = Object.keys(ARCHIVE_META);
  const by = {};
  for (const k of keys) { const info = channelInfo(k); (by[info.country] ||= []).push(info); }
  const groups = [...GROUP_ORDER, ...Object.keys(by).filter((c) => !GROUP_ORDER.includes(c))]
    .filter((c) => by[c]).map((c) => ({
      code: c, ko: (COUNTRY[c] || {}).ko || c, en: (COUNTRY[c] || {}).en || c,
      kind: (COUNTRY[c] || {}).kind || 'intl', flag: CH_FLAG[c] || '·',
      count: by[c].length, channels: by[c],
    }));
  const known = new Set(keys);
  const presets = RESEARCH_PRESETS.map((p) => {
    const k = pickKnown(p.keys, known);
    return { id: p.id, label: p.label, q: p.q, note: p.note, keys: k, count: k.length };
  });
  const kr = by.KR.filter((x) => !x.self).length;
  const self = keys.filter((k) => SELF.has(k)).length;
  const intl = keys.length - kr - self;
  // 8개국 = 실제 국가만(집계 EU·국제기구 INT는 국가 수에서 뺀다) — '8개국 43개 채널 + EU·국제기구 3곳'
  const countries = new Set(keys.filter((k) => !SELF.has(k) && !['EU', 'INT'].includes(ARCHIVE_META[k].c)).map((k) => ARCHIVE_META[k].c)).size;
  return {
    generatedAt: new Date().toISOString(),
    total: keys.length, kr, intl, self, countries,
    groups,
    presets, // 연구 목적별 채널 묶음 — /channels의 원클릭 프리셋과 같은 정의(lib/presets.js)
    keys: Object.entries(CH_KEY).map(([k, v]) => ({ channel: k, env: v.env, mode: v.mode, note: v.note || '', on: keyOn(k) })),
    note: '채널 총계는 ARCHIVE_META 등록 현황에서 매 호출 계산한다 — MCP resource ka://channels와 같은 원본.',
  };
};
