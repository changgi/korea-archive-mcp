// 검색 결과 분포 — 소장기관별·자료유형별 100% 누적 막대의 계산(순수 함수).
// 화면(/channels)은 이 함수가 센 값만 그린다: 세는 대상은 '이번 응답에 실제로 온 기록'뿐이고,
// 건너뛴 기록(실패 채널)은 분포에 넣지 않는다(0으로도 넣지 않는다).
//
// 자료유형 판정 순서 — 근거가 분명한 쪽에서 약한 쪽으로 내려간다:
//   ① 원문 미디어(media URL)의 파일 형식 — 기관이 준 파일 그대로 (근거 '원문 파일 형식')
//   ② 채널이 대표하는 자료 성격(CH_MEDIA) — 신문 아카이브·영상 아카이브처럼 그 채널이 공개하는 성격
//   ③ 판정 불가 → '미상' (문서로도 0으로도 바꾸지 않는다)
// ②는 채널 단위 분류라 기록마다 기관이 자료유형을 준 것이 아니다 — 화면은 그 사실을 함께 적는다.

export const TYPE_UNKNOWN = '미상';
export const TYPE_ORDER = ['문서', '사진', '신문', '영상', '음성', '유물', '미상'];

// ① 원문 파일 형식 — 확장자만 본다(내용 추정 없음)
export const MEDIA_EXT = {
  jpg: '사진', jpeg: '사진', png: '사진', gif: '사진', tif: '사진', tiff: '사진',
  webp: '사진', bmp: '사진', jp2: '사진', heic: '사진',
  mp4: '영상', webm: '영상', mov: '영상', m3u8: '영상', mpg: '영상', mpeg: '영상', ogv: '영상',
  mp3: '음성', wav: '음성', m4a: '음성', ogg: '음성',
  pdf: '문서', txt: '문서', xml: '문서', json: '문서',
};

// ② 채널 대표 매체 — 그 채널이 공개하는 자료 성격(사진 아카이브·영상 아카이브·판결문 DB 등).
// 여러 매체가 섞인 집계·통합 채널(ia·europeana·dpla·dnz·smithsonian·awm·ledger)은 넣지 않는다 → 미상.
export const CH_MEDIA = {
  // 문서고·도서관·판결문·공훈록·고문서·외교문서·공문서
  archives: '문서', nlk: '문서', nedb: '문서', koreanwar: '문서', jacar: '문서', earchive: '문서',
  i815: '문서', gonghun: '문서', indy: '문서', kyudb: '문서', jsg: '문서', itkc: '문서',
  frus: '문서', naj: '문서', nlna: '문서', nzarch: '문서', un: '문서', ndl: '문서',
  seoul: '문서', foia: '문서', aks: '문서', okchf: '문서', nrich: '문서',
  // 신문 아카이브
  oldnews: '신문', delpher: '신문',
  // 영상 아카이브
  ktv: '영상',
  // 사진·이미지 중심
  loc: '사진', artmus: '사진', wellcome: '사진', commons: '사진', gallery: '사진',
  // 유물·유적
  much: '유물', heritage: '유물',
};

export const TYPE_BASIS = {
  media: '원문 파일 형식',
  channel: '채널 대표 매체',
  none: '판정 불가',
};

// 확장자 → 유형. URL 경로의 마지막 마디만 본다(쿼리·해시 제외).
export function mediaType(url) {
  const s = String(url || '').trim();
  if (!/^https?:\/\//i.test(s)) return null;
  let path;
  try { path = new URL(s).pathname; } catch { path = s.split(/[?#]/)[0]; }
  const m = path.toLowerCase().match(/\.([a-z0-9]{2,5})$/);
  if (!m) return null;
  return MEDIA_EXT[m[1]] || null;
}

// 기록 한 건의 자료유형 — { label, basis, channel }
export function recordType(rec) {
  const r = rec || {};
  const byMedia = mediaType(r.media);
  if (byMedia) return { label: byMedia, basis: TYPE_BASIS.media, channel: (r.sources || [])[0] || '' };
  const ch = (r.sources || [])[0] || '';
  const byChannel = CH_MEDIA[ch];
  if (byChannel) return { label: byChannel, basis: TYPE_BASIS.channel, channel: ch };
  return { label: TYPE_UNKNOWN, basis: TYPE_BASIS.none, channel: ch };
}

// 소장기관 이름 — 기관이 준 inst, 없으면 첫 채널 키(이름표가 없을 때). 비면 '소장기관 미상'.
export function instOf(rec, nameOf) {
  const r = rec || {};
  const ch = (r.sources || [])[0] || '';
  return String(r.inst || (nameOf && nameOf[ch]) || ch || '소장기관 미상').trim() || '소장기관 미상';
}

// 100.0%를 정확히 나눠 갖는 백분율(최대잔여법) — 막대 폭과 표시 %가 어긋나지 않게.
// counts 합이 total과 다르면 counts를 그대로 쓰고 total을 넘긴다(total 인자는 표시용).
export function sharePercent(counts, total) {
  const sum = typeof total === 'number' && total > 0 ? total : counts.reduce((a, c) => a + (Number(c) || 0), 0);
  if (!sum || !counts.length) return counts.map(() => 0);
  const raw = counts.map((c) => ((Number(c) || 0) / sum) * 1000);
  const units = raw.map((v) => Math.floor(v));
  let left = 1000 - units.reduce((a, b) => a + b, 0);
  const order = raw.map((v, i) => ({ i, r: v - Math.floor(v) })).sort((a, b) => (b.r - a.r) || (a.i - b.i));
  for (let k = 0; k < left; k += 1) units[order[k % order.length].i] += 1;
  return units.map((u) => u / 10);
}

const byCount = (a, b) => (b.count - a.count) || String(a.label).localeCompare(String(b.label), 'ko');

// 분포 계산 — { total, inst: {kinds, buckets, top, others}, type: {buckets, judged, unknown}, ... }
// instTop: 칩으로 보여 줄 상위 기관 수(기본 6). 나머지는 '기타'(n곳)로 묶는다.
export function distribution(records, opts = {}) {
  const list = Array.isArray(records) ? records.filter(Boolean) : [];
  const nameOf = opts.nameOf || null;
  const instTop = Math.max(1, Number(opts.instTop) || 6);
  const total = list.length;

  const instMap = new Map();
  const typeMap = new Map();
  for (const r of list) {
    const inst = instOf(r, nameOf);
    const i = instMap.get(inst) || { label: inst, count: 0 };
    i.count += 1;
    instMap.set(inst, i);
    const t = recordType(r);
    const key = t.label;
    const cur = typeMap.get(key) || { label: key, count: 0, channels: new Set(), bases: new Set() };
    cur.count += 1;
    if (t.channel) cur.channels.add(t.channel);
    cur.bases.add(t.basis);
    typeMap.set(key, cur);
  }

  const instAll = [...instMap.values()].sort(byCount);
  const instPct = sharePercent(instAll.map((x) => x.count), total);
  const instRows = instAll.map((x, i) => ({ ...x, pct: instPct[i] }));
  const top = instRows.slice(0, instTop);
  const rest = instRows.slice(instTop);
  const others = {
    n: rest.length,
    count: rest.reduce((a, x) => a + x.count, 0),
    pct: Math.round(rest.reduce((a, x) => a + x.pct, 0) * 10) / 10,
  };

  const typeAll = [...typeMap.values()]
    .map((x) => ({ label: x.label, count: x.count, channels: [...x.channels].sort(), bases: [...x.bases] }))
    .sort((a, b) => (TYPE_ORDER.indexOf(a.label) - TYPE_ORDER.indexOf(b.label)) || byCount(a, b));
  const typePct = sharePercent(typeAll.map((x) => x.count), total);
  const typeRows = typeAll.map((x, i) => ({ ...x, pct: typePct[i] }));
  const unknown = typeRows.find((x) => x.label === TYPE_UNKNOWN);

  return {
    total,
    inst: {
      kinds: instAll.length,
      buckets: instRows,
      top,
      others,
      // 막대는 상위 기관 + 기타(있을 때) — 합이 곧 100%
      bar: others.count > 0 ? [...top, { label: `기타 ${others.n}곳`, count: others.count, pct: others.pct, other: true }] : top,
    },
    type: {
      buckets: typeRows,
      judged: total - (unknown ? unknown.count : 0),
      unknown: unknown ? unknown.count : 0,
    },
  };
}

// 화면·시험이 함께 쓰는 한 줄 요약(스크린리더 aria-label 겸용)
export function distributionLabel(dist) {
  const d = dist || {};
  if (!d.total) return '이번 응답에는 분포를 셀 기록이 없습니다.';
  const top = (d.inst.top || []).slice(0, 3).map((x) => `${x.label} ${x.count}건(${x.pct}%)`).join(' · ');
  const types = (d.type.buckets || []).map((x) => `${x.label} ${x.count}건(${x.pct}%)`).join(' · ');
  return `결과 카드 ${d.total}건 · 소장기관 ${d.inst.kinds}곳 — 상위 ${top}. 자료유형 — ${types}.`;
}
