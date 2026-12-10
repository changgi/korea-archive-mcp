// 연구 목적별 채널 묶음 프리셋 — 화면(원클릭 선택)·/api/channels·단위 시험이 같은 정의를 본다.
// 키는 lib/channels.js의 ARCHIVE_META에 등록된 채널 키만 쓴다(단위 시험이 전 키를 대조한다).
// q는 그 묶음에서 '실제로 결과가 나오는' 대표 질의다 — 프리셋을 누르면 이 질의로 바로 조회한다.
// 묶음은 서로 채널이 겹칠 수 있다(한 기관이 여러 연구 목적에 걸친다) — 기관 수를 세는 값이 아니다.
export const RESEARCH_PRESETS = [
  {
    id: 'independence',
    label: '독립운동·근현대사', labelEn: 'Independence movement · modern history',
    q: '유관순',
    note: '독립기념관·보훈부 공훈록·판결문·당대 신문·대한뉴스·6·25 아카이브',
    noteEn: 'Independence Hall · roll of honour · court records · newspapers of the day · Korean Newsreel · Korean War Archive',
    keys: ['i815', 'gonghun', 'indy', 'oldnews', 'ktv', 'much', 'earchive', 'koreanwar'],
  },
  {
    id: 'documents',
    label: '고문서·족보·왕실', labelEn: 'Old documents · genealogies · royal court',
    q: '고문서',
    note: '규장각·장서각·한국고전종합DB·고문서자료관·국가유산포털',
    noteEn: 'Kyujanggak · Jangseogak · Korean Classics DB · Old Documents Archive · Heritage Portal',
    keys: ['kyudb', 'jsg', 'itkc', 'aks', 'heritage', 'nrich'],
  },
  {
    id: 'public',
    label: '공공기록·행정', labelEn: 'Public records · administration',
    q: '한국전쟁',
    note: '국가기록원 검색·개방데이터·서울기록원·정보공개포털·국립중앙도서관',
    noteEn: 'National Archives search · open data · Seoul Archives · disclosure portal · National Library of Korea',
    keys: ['archives', 'nedb', 'seoul', 'foia', 'nlk'],
  },
  {
    id: 'overseas',
    label: '해외 소재 한국학', labelEn: 'Korean studies abroad',
    q: 'Korea',
    note: 'NARA·영국 TNA·Gallica·Internet Archive·LoC·NDL·JACAR·FRUS·NAJ',
    keys: ['nara', 'tna', 'gallica', 'ia', 'loc', 'ndl', 'jacar', 'frus', 'naj'],
  },
  {
    id: 'international',
    label: '국제기구·정전·참전', labelEn: 'International bodies · armistice · allies',
    q: 'Korea armistice',
    note: 'UN 디지털도서관·Internet Archive·Wikimedia·DPLA·스미스소니언·호주전쟁기념관',
    noteEn: 'UN Digital Library · Internet Archive · Wikimedia · DPLA · Smithsonian · Australian War Memorial',
    keys: ['un', 'ia', 'commons', 'dpla', 'smithsonian', 'awm'],
  },
];

export const presetById = (id) => RESEARCH_PRESETS.find((p) => p.id === id) || null;
// 프리셋 키 묶음 — 없는 id면 빈 배열(화면은 '전체'로 남는다)
export const presetKeys = (id) => { const p = presetById(id); return p ? p.keys.slice() : []; };

// 선택 목록을 등록된 채널 키만 남긴다 — 순서는 사용자가 고른 순서 그대로, 중복은 한 번만
export const pickKnown = (list, known) => {
  const seen = new Set();
  const out = [];
  for (const raw of Array.isArray(list) ? list : []) {
    const k = String(raw || '').trim().toLowerCase();
    if (!k || seen.has(k)) continue;
    if (known && !known.has(k)) continue;
    seen.add(k);
    out.push(k);
  }
  return out;
};
