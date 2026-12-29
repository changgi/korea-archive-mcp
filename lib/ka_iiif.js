// IIIF 브리지 2 (v1.99) — IIIF를 내지 않는 기관의 기록을 IIIF Presentation 3 매니페스트로.
//   /iiif/heritage/{kdcd-asno-ctcd}/manifest.json  국가유산청 국가유산포털(종목·시대·소유·소재·해설 + 이미지 목록 API)
//   /iiif/much/{idnbr}/manifest.json               대한민국역사박물관 근현대사아카이브(재질·크기·공공누리 유형·설명 + 이미지)
//   /iiif/awm/{C-id}/manifest.json                 호주 전쟁기념관(제목·수장번호·저작권 만료 표시 + 공개 이미지)
//   /iiif/commons/{File:…}/manifest.json           위키미디어 공용(라이선스·작가·설명 + 1600px·원본)
//   /iiif/kw/{참조코드}/manifest.json               6·25전쟁 아카이브센터(v3.5.2 — 협약기관, 원본 우선·열람 및 이용조건 원문)
//   /iiif/seoul/{기록건 번호}/manifest.json         서울기록원(v3.10 — 상세 이미지 뷰어·기술 항목·상위 시리즈 계층)
//   /iiif/loc/{LCCN}/manifest.json                 미국 의회도서관 P&P(v3.93 — 기관 IIIF 이미지 서비스(tile.loc.gov) 연결, 권리·계열·매체 원문)
//   /iiif/dnz/{DigitalNZ id}/manifest.json           뉴질랜드 국립도서관(터너불 도서관 등 — v3.95, DigitalNZ 기록 API의 기관 이미지·권리 원문·소장 계층)
//   /iiif/naj/{JACAR A참조코드|NAJ 번호}/manifest.json  일본 국립공문서관(v3.96 — 기관 IIIF 이미지·공식 매니페스트 캔버스, PDF 자료는 표지+원본 PDF, 이용 조건·인용례 원문)
//   /iiif/ea/{사료ID}/manifest.json                  국편 전자사료관(v4.0 — 원문 PDF 화면용 파생본(원장 축적, 앞 6쪽)·원본 PDF rendering·기관 접근/복제 조건 코드)
//   /iiif/ktv/{photo|movie~…}/manifest.json        KTV e영상역사관(v3.5 — 공개 이미지 중 이 기록 제목의 것만, 공공누리 표시 원문)
// 원칙: 기관이 표시한 권리 문구를 원문 그대로 metadata에, 판독 시각·설명 지문(sha256-16)으로 증거성, 원 기관 페이지 homepage.
import { encodeEnv, buildRecManifest } from './rec_iiif.js';
import { createHash } from 'node:crypto';
import { imageSize } from './nara_iiif.js';

export const ORIGIN = 'https://korea-archive-mcp.vercel.app';
const UA = 'KoreaArchiveMCP/1.0 (+https://github.com/changgi/korea-archive-mcp; IIIF bridge)'; // 정직한 식별자 — 브라우저 위장 금지(CLAUDE.md). 자동 요청을 거부하는 기관은 '기술적 불능'으로 표시
const L = (s, lang = 'none') => ({ [lang]: [String(s ?? '').slice(0, 1500)] });
const MV = (k, v) => ({ label: { ko: [k] }, value: L(v) });
const fp16 = (s) => (s ? createHash('sha256').update(String(s)).digest('hex').slice(0, 16) : '');
const clean = (h) => String(h || '').replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&middot;/g, '·').replace(/\s+/g, ' ').trim();
const xtag = (b, t) => { const m = String(b).match(new RegExp(`<${t}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${t}>`)); return m ? m[1].trim() : ''; };
const get = async (u, t = 15000) => { const r = await fetch(u, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(t) }); if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); };
const navOf = (s) => { s = String(s || ''); let m = s.match(/(1[5-9]\d\d|20\d\d)[-./](\d{1,2})[-./](\d{1,2})/); if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}T00:00:00Z`;
  m = s.match(/(?<!\d)(1[5-9]\d\d|20\d\d)(?!\d)/); return m ? `${m[1]}-01-01T00:00:00Z` : ''; };
export const bridgeUrl = (src, id) => `${ORIGIN}/iiif/${src}/${encodeURIComponent(id)}/manifest.json`;
export const kvUrl = (m) => `https://changgi.github.io/korea-archive-mcp/kv.html?manifest=${encodeURIComponent(m)}`;

async function canvases(id, imgs) { // imgs: [{url, label, md?}] → 크기 판독(동시 6) 후 캔버스, 크기 미상은 rendering으로
  const sizes = [];
  for (let i = 0; i < imgs.length; i += 6) sizes.push(...await Promise.all(imgs.slice(i, i + 6).map((x) => x.sz || imageSize(x.url)))); // v3.10 이미 읽은 크기(x.sz)는 재요청하지 않음
  const items = []; const rest = [];
  imgs.forEach((x, i) => { const sz = sizes[i]; if (!sz || !sz.w || !sz.h) { rest.push({ id: x.url, type: 'Image', label: L(x.label || x.url), format: 'image/jpeg' }); return; }
    const cid = `${id}/canvas/${items.length + 1}`;
    items.push({ id: cid, type: 'Canvas', label: L(x.label || `이미지 ${items.length + 1}`), width: sz.w, height: sz.h, ...(x.md ? { metadata: x.md } : {}),
      items: [{ id: cid + '/p', type: 'AnnotationPage', items: [{ id: cid + '/p/a', type: 'Annotation', motivation: 'painting', target: cid, body: { id: x.url, type: 'Image', format: sz.f, width: sz.w, height: sz.h } }] }] }); });
  return { items, rest };
}
const shell = (src, id, o) => ({ '@context': 'http://iiif.io/api/presentation/3/context.json', id: bridgeUrl(src, id), type: 'Manifest', label: L(o.label, 'ko'),
  ...(o.summary ? { summary: L(o.summary, 'ko') } : {}),
  metadata: [...o.md.filter(Boolean), ...(o.summary ? [MV('설명 지문(sha256-16)', fp16(o.summary) + ' — 판독 시점 설명 전문 기준, 불일치=원문 개정')] : []), MV('판독 시각', new Date().toISOString()), MV('변환', `KOREA ARCHIVE 통합검색 IIIF 브리지 v1.99 (원 데이터: ${o.inst})`)],
  ...(o.nav ? { navDate: o.nav } : {}), ...(o.rights ? { rights: o.rights } : {}),
  requiredStatement: { label: { ko: ['출처'] }, value: L(o.credit, 'ko') },
  provider: [{ id: o.instUrl, type: 'Agent', label: L(o.inst, 'ko'), homepage: [{ id: o.instUrl, type: 'Text', label: L(o.inst, 'ko'), format: 'text/html' }] }],
  homepage: [{ id: o.page, type: 'Text', label: { ko: ['원 기관 기록'] }, format: 'text/html' }],
  ...(o.rendering && o.rendering.length ? { rendering: o.rendering } : {}), items: o.items });

async function heritage(id) {
  const m = String(id).match(/^(\d{2})-([0-9A-Za-z]+)-(\d{2})$/); if (!m) throw new Error('국가유산 id는 kdcd-asno-ctcd (nedb_search mode=heritage 목록의 id)');
  const [, kdcd, asno, ctcd] = m; const q = `ccbaKdcd=${kdcd}&ccbaAsno=${asno}&ccbaCtcd=${ctcd}`;
  const [d, im] = await Promise.all([get(`https://www.khs.go.kr/cha/SearchKindOpenapiDt.do?${q}`), get(`https://www.khs.go.kr/cha/SearchImageOpenapi.do?${q}`).catch(() => '')]);
  const g = (t) => clean(xtag(d, t)); const name = g('ccbaMnm1'); if (!name) return null;
  const https = (u) => u.replace(/^http:\/\/www\.khs\.go\.kr/, 'https://www.khs.go.kr');
  const urls = []; const main = xtag(d, 'imageUrl'); if (main) urls.push({ url: https(main), label: `${name} — 대표 이미지` });
  const iu = [...im.matchAll(/<imageUrl>(?:<!\[CDATA\[)?\s*([^<\]]+?)\s*(?:\]\]>)?<\/imageUrl>/g)].map((x) => https(x[1]));
  const ds = [...im.matchAll(/<ccimDesc>(?:<!\[CDATA\[)?\s*([^<\]]*?)\s*(?:\]\]>)?<\/ccimDesc>/g)].map((x) => x[1]);
  iu.forEach((u, i) => { if (!urls.some((x) => x.url === u)) urls.push({ url: u, label: ds[i] || `${name} ${i + 1}` }); });
  const { items, rest } = await canvases(bridgeUrl('heritage', id), urls.slice(0, 40));
  const cpno = g('ccbaCpno');
  return shell('heritage', id, { label: `${name}${g('ccbaMnm2') ? ` (${g('ccbaMnm2')})` : ''}`, summary: g('content').slice(0, 1500), inst: '국가유산청 국가유산포털', instUrl: 'https://www.heritage.go.kr/',
    page: cpno ? `https://www.heritage.go.kr/heri/cul/culSelectDetail.do?ccbaCpno=${cpno}` : 'https://www.heritage.go.kr/',
    md: [MV('종목', g('ccmaName')), MV('지정번호', cpno || id), g('ccceName') && MV('시대', g('ccceName')), g('ccbaPoss') && MV('소유', g('ccbaPoss')), g('ccbaAdmin') && MV('관리', g('ccbaAdmin')),
      g('ccbaLcad') && MV('소재', g('ccbaLcad')), g('ccbaAsdt') && MV('지정일', g('ccbaAsdt')), MV('이미지', `${urls.length}점(국가유산청 이미지 목록 API)`), MV('권리', '국가유산포털 사진 — 공공누리 유형은 포털 표시 확인 후 이용')],
    nav: navOf(g('ccbaAsdt')), credit: `국가유산청 국가유산포털 — ${name}`, items, rendering: rest });
}

async function much(id) {
  if (!/^[A-Z]{2}[\w-]{6,}$/.test(id)) throw new Error('역사박물관 id는 idnbr (예: PS0100…)');
  const page = 'https://archive.much.go.kr/archive/nrms/view.do?idnbr=' + encodeURIComponent(id);
  const b = await get(page); const flat = clean(b); const pick = (re) => ((flat.match(re) || [])[1] || '').trim();
  const no = pick(/소장품번호\s*(\S{2,20})/); if (!no && !/소장품/.test(flat)) return null;
  const nm = pick(/명칭\s+(.{1,120}?)\s+다른 명칭/); const alt = clean(String((b.match(/id="bigImg"[^>]*alt="([^"]*)"/) || [])[1] || '').replace(/&lt;/g, '‹').replace(/&gt;/g, '›'));
  const title = (alt && (!nm || (alt.includes(nm) && alt.length > nm.length)) ? alt : nm) || id; // '명칭' 필드 — 꺾쇠(<…>)가 태그로 지워지면 이미지 alt(원문) 사용
  const km = flat.match(/제\s*(\d)\s*유형\s*:\s*(.{3,60}?)\s*본 저작물/);
  const di = flat.indexOf('이용할 수 있습니다.'); let desc = di >= 0 ? flat.slice(di + 11, di + 1600).trim() : '';
  desc = desc.split(/자료열람|활용정보|이전글|다음글|사이트맵|COPYRIGHT/i)[0].trim();
  // 원본 이미지 = 소장품 뷰어의 /rms/thumb.do?…path=… (bigImg·목록) — 사이트 공통 이미지(/images/…)는 제외
  const imgs = [...new Set([...b.matchAll(/["'](\/rms\/thumb\.do\?[^"']+)["']/gi)].map((x) => x[1].replace(/&amp;/g, '&')))].slice(0, 30).map((u) => 'https://archive.much.go.kr' + u);
  const { items, rest } = await canvases(bridgeUrl('much', id), imgs.map((u, i) => ({ url: u, label: `${title} ${i + 1}` })));
  const kogl = km ? `공공누리 제${km[1]}유형 — ${km[2].trim()}${km[1] === '4' ? ' (원형 그대로만 — 자르기·글씨·필터 금지)' : ''}` : '공공누리 표시 미확인 — 원 페이지 확인';
  return shell('much', id, { label: title, summary: desc, inst: '대한민국역사박물관 근현대사아카이브', instUrl: 'https://archive.much.go.kr/', page,
    md: [MV('소장품번호', no || id), pick(/다른 명칭\s+(.{1,80}?)\s+국적/) && MV('다른 명칭', pick(/다른 명칭\s+(.{1,80}?)\s+국적/)),
      pick(/국적\/시대\s+(.{1,40}?)\s+분류/) && MV('국적/시대', pick(/국적\/시대\s+(.{1,40}?)\s+분류/)), pick(/분류\s+(\S{2,60})\s+재질/) && MV('분류', pick(/분류\s+(\S{2,60})\s+재질/)), pick(/재질\s*(\S{1,14})\s*작가/) && MV('재질', pick(/재질\s*(\S{1,14})\s*작가/)), pick(/작가\s*(.{1,40}?)\s*크기/) && MV('작가', pick(/작가\s*(.{1,40}?)\s*크기/)),
      pick(/크기\s*(\S{1,50}?)\s*소장품번호/) && MV('크기', pick(/크기\s*(\S{1,50}?)\s*소장품번호/)), MV('권리(원문)', kogl)], nav: navOf(title + ' ' + desc.slice(0, 80)),
    credit: `대한민국역사박물관 — ${title} (${no || id})`, items, rendering: rest });
}

async function awm(id) {
  if (!/^C\d+$/.test(id)) throw new Error('AWM id는 C+숫자 (예: C326698)');
  const page = 'https://www.awm.gov.au/collection/' + encodeURIComponent(id); const d = await get(page); // v5.6 감사 K-4 — 다른 브리지와 같은 인코딩(형식 검사는 위에서 이미 하지만 한 곳만 원문 삽입이었다)
  const h1 = clean((d.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [])[1] || id);
  const acc = (d.match(/(?:Accession Number|ID number)[^A-Z0-9]{0,40}([A-Z0-9/.\-]{3,20})/) || [])[1] || '';
  const pd = /Copyright expired - public domain|publicdomain\/mark/.test(d);
  // v2.63 기관 상세 표(th/td) 전부 + 본문 Description — 'Place made'를 'Place'로만 찾아 장소가 비던 결함, og:description이 없으면 설명이 비던 결함(실측 HOBJ3143)
  const row = {}; for (const m of d.matchAll(/<th scope="row">\s*([\s\S]*?)\s*<\/th>\s*<td[^>]*>([\s\S]*?)<\/td>/g)) { const k = clean(m[1]); if (k && !row[k]) row[k] = clean(m[2].replace(/<br\s*\/?>/g, '; ')).replace(/;\s*$/, ''); }
  const body = clean((d.match(/<strong>Description<\/strong>[\s\S]*?<div class="entry-content">([\s\S]*?)<\/div>/) || [])[1] || '');
  const desc = body || clean((d.match(/<meta property="og:description" content="([^"]*)"/) || [])[1] || '');
  const place = row['Place made'] || row['Place'] || '';
  const date = row['Date made'] || '';
  const imgs = [...new Set([...d.matchAll(/https:\/\/s3-ap-southeast-2\.amazonaws\.com\/awm-media\/collection\/[^"' )]+\/screen\/[^"' )]+\.(?:jpe?g|JPG|png)/g)].map((x) => x[0]))].slice(0, 30);
  const { items, rest } = await canvases(bridgeUrl('awm', id), imgs.map((u, i) => ({ url: u, label: `${acc || id} ${i + 1}` })));
  return shell('awm', id, { label: h1, summary: desc, inst: 'Australian War Memorial', instUrl: 'https://www.awm.gov.au/', page,
    md: [MV('수장번호', acc || id), row['Collection type'] && MV('자료 유형', row['Collection type']), row['Object type'] && MV('매체 형태', row['Object type']), row['Maker'] && MV('제작자', row['Maker']),
      date && MV('생산일', date), place && MV('장소', place), row['Conflict'] && MV('분쟁', row['Conflict']), row['Unit'] && MV('부대', row['Unit']),
      MV('권리(원문)', row['Copyright'] || (pd ? 'Copyright expired - public domain' : '원 페이지 권리 표시 확인')), MV('이미지 크기', 'AWM 공개 화면용(screen) 이미지')].filter(Boolean),
    nav: navOf(date), rights: pd ? 'http://creativecommons.org/publicdomain/mark/1.0/' : '', credit: `Australian War Memorial ${acc || id}`, items, rendering: rest });
}

async function commons(id) {
  const title = String(id).replace(/^File:/i, '').replace(/_/g, ' ');
  const q = new URLSearchParams({ action: 'query', format: 'json', prop: 'imageinfo|categories', clshow: '!hidden', cllimit: '20', iiprop: 'size|url|extmetadata|mime', iiurlwidth: '2000', titles: 'File:' + title }); // v2.65 범주(숨김 제외)
  const j = JSON.parse(await get('https://commons.wikimedia.org/w/api.php?' + q));
  const pg = Object.values((j.query || {}).pages || {})[0]; const ii = pg && (pg.imageinfo || [])[0]; if (!ii) return null;
  const em = ii.extmetadata || {}; const v = (k) => clean((em[k] || {}).value || '');
  const w = ii.thumbwidth || ii.width, h = ii.thumbheight || ii.height; const mid = bridgeUrl('commons', 'File:' + title); const cid = mid + '/canvas/1';
  const lic = v('LicenseUrl'); const rights = /creativecommons\.org\/(licenses|publicdomain)\//.test(lic) ? lic.replace(/^https?:/, 'http:').replace(/\/?$/, '/').replace(/\/deed\.\w+\/$/, '/') : (/public domain/i.test(v('LicenseShortName')) ? 'http://creativecommons.org/publicdomain/mark/1.0/' : '');
  return shell('commons', 'File:' + title, { label: title, summary: v('ImageDescription'), inst: 'Wikimedia Commons', instUrl: 'https://commons.wikimedia.org/', page: ii.descriptionurl,
    md: [MV('라이선스(원문)', v('LicenseShortName') || '파일 페이지 확인'), v('Artist') && MV('작가', v('Artist')), v('DateTimeOriginal') && MV('생산일', v('DateTimeOriginal')), v('Credit') && MV('출처(업로더 기재)', v('Credit')),
      MV('원본', `${ii.width}×${ii.height} ${ii.mime || ''}`), (pg.categories || []).length && MV('범주(Commons)', pg.categories.map((c) => String(c.title || '').replace(/^Category:/, '')).slice(0, 12).join('; ')), MV('주의', '업로더 기재는 2차 정보 — 원 소장처 카탈로그로 확정(nedb_search mode=commons가 NARA 번호면 원본 자동 대조)')],
    nav: navOf(v('DateTimeOriginal')), rights, credit: `Wikimedia Commons — ${v('Artist') || title} · ${v('LicenseShortName')}`,
    items: [{ id: cid, type: 'Canvas', label: L(title), width: w, height: h, items: [{ id: cid + '/p', type: 'AnnotationPage', items: [{ id: cid + '/p/a', type: 'Annotation', motivation: 'painting', target: cid, body: { id: ii.thumburl || ii.url, type: 'Image', format: 'image/jpeg', width: w, height: h } }] }] }],
    rendering: [{ id: ii.url, type: 'Image', label: L(`원본 파일 ${ii.width}×${ii.height}`), format: ii.mime || 'image/jpeg' }] });
}

// v2.17 국립문화유산연구원 국가유산 지식이음 — id: ov-{mseq}(국외문화유산) · ksm-{n}(금석문) · portrait-{n}(국가지정 초상화) · gwaebul-{n}(괘불)
//   명칭·해설·권리 = 주간 정적 색인(docs/data/nrich/<키>.jsonl, 데이터셋별) · 이미지·상세 항목 = 원 페이지(file_link 원본, 공공누리 4유형은 원형 그대로 — 캔버스는 원본 이미지 그대로 연결)
const NR = 'https://portal.nrich.go.kr';
const NR_PAGE = { ksm: (n) => `http://portal.nrich.go.kr/kor/ksmUsrView.do?menuIdx=584&ksm_idx=${n}`, portrait: (n) => `${NR}/kor/portraitNdUsrView.do?menuIdx=1258&portrait_idx=${n}`,  // nextsast:ignore ULTRA-TLS-002 — 원 기관 안내 페이지 URL 문자열 — 요청 코드 아님
  gwaebul: (n) => `http://portal.nrich.go.kr/kor/buddhaNdUsrView.do?menuIdx=1086&buddha_idx=${n}`, ov: (n) => `${NR}/kor/overseasSearchView.do?menuIdx=840&mseq=${n}` };  // nextsast:ignore ULTRA-TLS-002 — 원 기관 안내 페이지 URL 문자열 — 요청 코드 아님
// v2.18 이미지가 있는 데이터셋 전부 — 원 페이지 주소는 색인(u)에서. 공공누리 기본값 = Open API 개방목록 표기(색인 k가 있으면 그것 우선)
const K1 = '공공누리 제1유형(출처표시)', K4 = '공공누리 제4유형(출처표시·상업적 이용금지·변경금지 — 원형 그대로)';
const NR_KOGL = { ksm: K1, portrait: K4, gwaebul: K1, diary: K4, mokgan: K1, jcphoto: K1, arch: K4, design: K1, pattern: K1, oldbook: K1, hyanggyo: K1, stone: K1, gaesong: K1, assay: K1 };
const NR_NAME = { ov: '국외문화유산 DB', ksm: '금석문', portrait: '초상화(국가지정)', gwaebul: '괘불(국가지정 불화)', diary: '조선시대 개인일기', mokgan: '목간', jcphoto: '조선고적도보', arch: '한국고고학저널(유적)',
  design: '공예도설', pattern: '한국의 전통문양', oldbook: '고문헌 조사목록', hyanggyo: '향교 건축', stone: '석조문화유산', gaesong: '개성 문화유적(북한)', assay: '보존과학연구(분석)' };
export const NR_IIIF_DS = Object.keys(NR_NAME).filter((k) => k !== 'ov');
const koglText = (k, ds) => (k ? (/^\d|유형/.test(k) ? k : `공공누리 — ${k}`) : '') || NR_KOGL[ds] || '이용조건 원 페이지 확인';
const isThumb = (p) => /\/thumb(nail)?\/|\/t_\d|thumb_/i.test(p);
const nrIdx = new Map();
async function nrRec(ds, n) {
  const hit = nrIdx.get(ds); let rows = hit && Date.now() - hit.t < 6 * 3600e3 ? hit.rows : null;
  if (!rows) { const t = await get(`https://changgi.github.io/korea-archive-mcp/data/nrich/${ds}.jsonl`, 30000); rows = new Map(t.split('\n').filter(Boolean).map((l) => { try { const o = JSON.parse(l); return [o.id, o]; } catch { return [null, null]; } })); nrIdx.set(ds, { t: Date.now(), rows }); }
  return rows.get(`${ds}:${n}`) || null;
}
async function nrich(id) {
  const m = String(id).match(/^([a-z]+)-(\d+)$/); if (!m || !NR_NAME[m[1]]) throw new Error('국립문화유산연구원 id는 {키}-{번호} — 키: ' + Object.keys(NR_NAME).join('·'));
  const [, ds, n] = m;
  const rec = ds === 'ov' ? null : await nrRec(ds, n).catch(() => null);
  const page = ds === 'ov' ? NR_PAGE.ov(n) : (rec && rec.u) || (NR_PAGE[ds] && NR_PAGE[ds](n)); if (!page) return null;
  const h0 = await get(page, 28000);
  const h = h0.replace(/<script[\s\S]*?<\/script>/gi, ' ');
  const F = {}; for (const x of h.matchAll(/<(?:th|dt)[^>]*>([\s\S]*?)<\/(?:th|dt)>\s*<(?:td|dd)[^>]*>([\s\S]*?)<\/(?:td|dd)>/g)) { const k = clean(x[1]); const v = clean(x[2]); if (k && v && k.length < 16 && !(k in F) && !/바로보기|다운로드|바로가기/.test(v)) F[k] = v.slice(0, 300); }
  const title = ds === 'ov' ? [F['한글명칭'], F['한자명칭']].filter(Boolean).join(' (') + (F['한자명칭'] ? ')' : '') || `ov-${n}` : rec ? `${rec.t}${rec.a ? ` (${rec.a})` : ''}` : `${ds}-${n}`;
  if (!Object.keys(F).length && !rec) return null;
  const paths = [...new Set([...h0.matchAll(/<img[^>]+src="((?:https?:\/\/portal\.nrich\.go\.kr)?\/?file_link\/[^"]+)"/g)].map((x) => '/' + x[1].replace(/^https?:\/\/portal\.nrich\.go\.kr/, '').replace(/^\/+/, '')))];
  const full = paths.filter((p) => !isThumb(p)); const pick = (full.length ? full : paths).slice(0, 24); // 원본·대형이 있으면 썸네일 제외
  const imgs = pick.map((p, i) => ({ url: NR + encodeURI(decodeURI(p)), label: `${title.split(' (')[0]} ${i + 1}` }));
  const { items, rest } = await canvases(bridgeUrl('nrich', id), imgs);
  if (!items.length) { // 캔버스 0 = 이미지 없는 기록 — 같은 주소에서 기록 카드(기록 봉투) 매니페스트로(연속 보기에서 빠지지 않게)
    if (!rec && ds !== 'ov') return null;
    const env = { s: ['nrich'], t: title.slice(0, 160), d: (rec && rec.d) || F['시대분류'] || '', i: `${ds}:${n}`, u: page, p: `국립문화유산연구원 › 연구DB › ${NR_NAME[ds]}`, n: '국립문화유산연구원 국가유산 지식이음', m: '', q: 'IIIF 브리지(이미지 없음)', at: new Date().toISOString().slice(0, 19) + 'Z' };
    const mf = await buildRecManifest(encodeEnv(env)); mf.id = bridgeUrl('nrich', id); return mf;
  }
  const rights = ds === 'ov' ? (F['이용범위'] || '이용범위 원 페이지 확인') : koglText(rec && rec.k, ds);
  const md = [MV('데이터셋', NR_NAME[ds]), MV('식별자', `${ds}:${n}`), paths.length > pick.length ? MV('이미지 총수', `${paths.length}점 중 ${pick.length}점 캔버스(나머지는 원 페이지)`) : null,
    ...Object.entries(F).filter(([k]) => !['한글명칭', '한자명칭', '이용범위'].includes(k)).slice(0, 14).map(([k, v]) => MV(k, v)),
    ...(rec ? Object.entries(rec.m || {}).filter(([k]) => !(k in F)).slice(0, 6).map(([k, v]) => MV(k, v)) : []), MV('권리(원문)', rights), MV('이미지', `${imgs.length}점(원 기관 원본 — 변경 없이 연결)`)];
  return shell('nrich', id, { label: title, summary: rec ? rec.x || '' : '', inst: '국립문화유산연구원 국가유산 지식이음', instUrl: `${NR}/kor/index.do`, page, md,
    nav: navOf(`${F['연대'] || F['제작시기'] || F['시대분류'] || (rec && rec.d) || ''}`), credit: `국립문화유산연구원 국가유산 지식이음 — ${title} (${rights.split('(')[0].trim()})`, items, rendering: rest });
}
// v3.5 KTV e영상역사관(ehistory.go.kr) — 사진·영상 상세 페이지의 공개 이미지(data-lazy /photo_pds·/movie_pds)를 캔버스로.
//   id = '{photo|movie}~{mediasrcgbn}~{mediaid}~{mediadtl}[~{mediagbn}]'. 영상 페이지는 같은 호의 다른 꼭지 프레임이 함께 나오므로
//   이미지 alt가 이 기록 제목과 같은 것만 쓴다(다른 꼭지 프레임 제외). 권리는 페이지의 공공누리 표시 원문 그대로 — 영상 무표시는 '나누리 신청'.
export const ktvId = (u) => { const m = String(u || '').match(/ehistory\.go\.kr\/view\/(photo|movie)\?(\S+)/); if (!m) return '';
  const q = new URLSearchParams(m[2].replace(/&amp;/g, '&')); const v = ['mediasrcgbn', 'mediaid', 'mediadtl'].map((k) => q.get(k) || '');
  return v.every(Boolean) ? [m[1], ...v, ...(q.get('mediagbn') ? [q.get('mediagbn')] : [])].join('~') : ''; };
async function ktv(id) {
  const p = String(id).split('~'); if (!/^(photo|movie)$/.test(p[0]) || p.length < 4 || !p.slice(1, 4).every((x) => /^[\w-]{1,20}$/.test(x))) throw new Error("KTV id는 'photo~PT~mediaid~mediadtl' 또는 'movie~KV~mediaid~mediadtl~mediagbn'");
  const page = `https://www.ehistory.go.kr/view/${p[0]}?mediasrcgbn=${p[1]}&mediaid=${p[2]}&mediadtl=${p[3]}${p[4] ? '&mediagbn=' + encodeURIComponent(p[4]) : ''}`;
  const b = await get(page); const pick = (re) => clean((b.match(re) || [])[1] || '');
  const title = pick(/board_header[\s\S]*?<h4>\s*<strong>([\s\S]*?)<\/strong>/); if (!title) return null;
  const pdate = pick(/<p class="date">[\s\S]*?<\/strong>([\s\S]*?)<\/p>/); const ptime = pick(/<p class="time">[\s\S]*?<\/strong>([\s\S]*?)<\/p>/); const origin = pick(/<p class="origin">[\s\S]*?<\/strong>([\s\S]*?)<\/p>/);
  const body = clean(((b.match(/<div class="txt">([\s\S]*?)<\/div>/) || [])[1] || '').replace(/<br\s*\/?>/gi, ' '));
  const kogl = (b.match(/공공누리\s*(?:제\s*)?([1-4])\s*유형/) || [])[1] || '';
  const norm = (t) => clean(t).replace(/\s+/g, '');
  const imgs = []; const seen = new Set();
  for (const m of b.matchAll(/<img\b[^>]*>/gi)) {
    const tag = m[0]; const src = (tag.match(/data-lazy="([^"]*\/(?:photo_pds|movie_pds)\/[^"]+\.(?:jpe?g|png))"/i) || [])[1]; if (!src) continue;
    const alt = clean((tag.match(/alt="([^"]*)"/) || [])[1] || '');
    if (norm(alt) !== norm(title) || seen.has(src)) continue; seen.add(src);
    imgs.push({ url: encodeURI((src.startsWith('http') ? '' : 'https://www.ehistory.go.kr') + src), label: `${title} ${imgs.length + 1}` });
    if (imgs.length >= 30) break;
  }
  const { items, rest } = await canvases(bridgeUrl('ktv', id), imgs);
  const rt = kogl ? `공공누리 제${kogl}유형(페이지 표시)${kogl === '4' ? ' — 출처표시·상업금지·변경금지(원형 그대로)' : ''}` : (p[0] === 'movie' ? '공공누리 표시 없음 — KTV 나누리(nanuri.ktv.go.kr) 이용 신청 대상' : '공공누리 표시 미검출 — 원 페이지 확인');
  return shell('ktv', id, { label: title, summary: body.slice(0, 1500), inst: 'KTV 국민방송 e영상역사관', instUrl: 'https://www.ehistory.go.kr/', page,
    md: [MV('자료 구분', p[0] === 'photo' ? '사진' : '영상'), MV('기관 식별자', `mediaid ${p[2]} · mediadtl ${p[3]}`), pdate && MV(p[0] === 'photo' ? '촬영/제작' : '제작연도', pdate), ptime && MV('상영시간', ptime), origin && MV('출처', origin),
      MV('권리(원문)', rt), MV('이미지', imgs.length ? `${imgs.length}장 — 페이지 공개 이미지 중 alt가 이 기록 제목과 같은 것만${p[0] === 'movie' ? '(같은 호 다른 꼭지 프레임 제외)' : ''}` : '이 기록 제목의 공개 이미지 없음')],
    nav: navOf(pdate), credit: `KTV 국민방송 e영상역사관 — ${title}`, items, rendering: rest });
}
// v3.5.2 KOREAN WAR ARCHIVES 6·25전쟁 아카이브센터(협약기관) — 상세 페이지의 기록 이미지(/upload/ 아래)를 캔버스로.
//   's_' 접두어는 축소본 — 원본(접두어 없는 같은 경로)을 먼저 시도하고, 열리지 않으면 축소본. 권리는 '열람 및 이용조건' 원문 그대로. 출처 표기 필수(협약).
const KW = 'https://www.koreanwar.or.kr:8443';
const KWUA = 'KoreaArchiveMCP/1.11 (+https://github.com/changgi/korea-archive-mcp; MOU partner integration)';
async function kw(id) {
  if (!/^\d{4}-[A-Z]{2}-\d{2}-[A-Z]{2}-[A-Z]-\d+$/.test(id)) throw new Error('6·25전쟁 아카이브센터 id는 참조코드 (예: 2022-KR-03-PF-A-00236)');
  const page = `${KW}/searchDetail.do?archRfcd=${encodeURIComponent(id)}`;
  const r = await fetch(page, { headers: { 'User-Agent': KWUA }, signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error('HTTP ' + r.status); const b = await r.text();
  const title = [...b.matchAll(/<h2[^>]*>([\s\S]{1,300}?)<\/h2>/g)].map((x) => clean(x[1])).filter((x) => x && !/KOREAN WAR ARCHIVE/i.test(x))[0];
  const rows = [...b.matchAll(/<dt[^>]*>\s*([\s\S]{1,60}?)\s*<\/dt>\s*<dd[^>]*>([\s\S]{0,400}?)<\/dd>/g)].map((m) => [clean(m[1]), clean(m[2])]).filter(([k, v]) => k && v && v !== '~');
  if (!title && !rows.length) return null;
  const R = Object.fromEntries(rows);
  const srcs = [...new Set([...b.matchAll(/<img\b[^>]*?(?:data-[\w-]+|src)="([^"]*\/upload\/[^"]+\.(?:jpe?g|png|gif))(?:\?[^"]*)?"/gi)].map((m) => (/^https?:/.test(m[1]) ? m[1] : KW + (m[1].startsWith('/') ? '' : '/') + m[1])))].slice(0, 24);
  const imgs = [];
  for (const u of srcs) { const orig = u.replace(/\/s_([^/]+)$/, '/$1'); const ok = orig !== u && (await imageSize(orig).catch(() => null)); imgs.push({ url: ok ? orig : u, label: `${title || id} ${imgs.length + 1}${ok ? '' : ' (축소본)'}` }); }
  const { items, rest } = await canvases(bridgeUrl('kw', id), imgs);
  const use = R['열람 및 이용조건'] || '원 페이지 확인';
  return shell('kw', id, { label: title || id, summary: (R['내용'] || R['해제'] || '').slice(0, 1500), inst: 'KOREAN WAR ARCHIVES 6·25전쟁 아카이브센터(전쟁기념사업회 — 협약기관)', instUrl: KW + '/', page,
    md: [MV('아카이브 참조코드', id), ...rows.filter(([k]) => !/내용|해제/.test(k)).slice(0, 10).map(([k, v]) => MV(k, v.slice(0, 300))), MV('권리(원문)', `열람 및 이용조건: ${use}`),
      MV('이미지', imgs.length ? `${imgs.length}장 — 상세 페이지 기록 이미지(/upload/), 원본 우선·없으면 축소본` : '상세 페이지에 기록 이미지 없음(목록열람 등)')],
    nav: navOf(R['생산시기'] || ''), credit: `KOREAN WAR ARCHIVES 6·25전쟁 아카이브센터 ${id} — 출처 표기 필수(협약기관)`, items, rendering: rest });
}
// v3.10 서울기록원 — 기록건(Item) 상세의 이미지 뷰어(itemViewer, 이 기록건 자신의 이미지)를 캔버스로. '/thumbnail/2000_' 축소본 → 원본(같은 폴더) 우선.
//   기술 항목(식별번호·기술계층·이용유형·이용주기…) 원문 그대로, 상위 시리즈(/aggregation/N)를 partOf·계층으로. robots: /item/ 허용(/catalog/·/search/만 Disallow).
const SE = 'https://archives.seoul.go.kr';
async function seoul(id) {
  if (!/^\d{1,9}$/.test(String(id))) throw new Error('서울기록원 id는 기록건 번호 (예: 7598 — archives.seoul.go.kr/item/7598)');
  const page = `${SE}/item/${id}`; const b = await get(page, 20000);
  const title = clean((b.match(/og:title" content="([^"]*?)(?:\s*\|\s*서울기록원)?"/) || [])[1] || '');
  const rows = [...b.matchAll(/class="leftH">([\s\S]{1,60}?)<\/[^>]+>\s*<[^>]+class="rightH">([\s\S]{0,600}?)<\/(?:dd|td|div|span|p)>/g)].map((m) => [clean(m[1]), clean(m[2])]).filter(([k, v]) => k && v);
  if (!title && !rows.length) return null;
  const R = Object.fromEntries(rows);
  const ser = (b.match(/href="\/aggregation\/(\d+)"[^>]*>([^<]{1,200})</) || []);
  const vw = (b.split('itemViewer')[1] || '').split('공개된 이미지 정보')[0];
  const th = [...new Set([...vw.matchAll(/<img\b[^>]*src="(https:\/\/archives-files\.seoul\.go\.kr\/[^"]+\.(?:jpe?g|png))"/gi)].map((m) => m[1]))].slice(0, 40);
  const imgs = [];
  for (const u of th) { // 순차(기관 서버 예의) — 원본 크기를 읽으면 원본, 아니면 축소본 크기
    const orig = u.replace(/\/thumbnail\/2000_([^/]+)$/, '/$1'); const so = orig !== u ? await imageSize(orig).catch(() => null) : null;
    const st = so ? null : await imageSize(u).catch(() => null);
    imgs.push({ url: so ? orig : u, sz: so || st || undefined, label: `${title || id} ${imgs.length + 1}${so ? '' : ' (축소본)'}` }); }
  const { items, rest } = await canvases(bridgeUrl('seoul', id), imgs);
  const use = [R['접근유형'] && `접근유형 ${R['접근유형']}`, R['이용유형'] && `이용유형 ${R['이용유형']}`, R['이용주기'] && `이용주기 ${R['이용주기']}`].filter(Boolean).join(' · ') || '원 페이지 확인';
  const m = shell('seoul', id, { label: title || id, inst: '서울기록원', instUrl: SE + '/', page,
    md: [MV('기관 식별자', `item ${id}${R['식별번호'] ? ' · ' + R['식별번호'] : ''}`), ser[1] && MV('계층(상위 시리즈)', `${clean(ser[2])} [aggregation ${ser[1]}] › 기록건 ${title}`),
      ...rows.filter(([k]) => !/관리번호|접근유형|이용유형|이용주기/.test(k)).slice(0, 10).map(([k, v]) => MV(k, v.slice(0, 300))), MV('권리(원문)', use),
      MV('이미지', imgs.length ? `${imgs.length}장 — 상세 이미지 뷰어(이 기록건)의 공개 이미지, 원본 우선·없으면 2000px 축소본` : '상세 페이지에 공개 이미지 없음')],
    nav: navOf(R['생산일자'] || R['생산년도'] || R['기간'] || ''), credit: `서울기록원 ${R['식별번호'] || 'item ' + id} — ${title}`, items, rendering: rest });
  if (ser[1]) m.partOf = [{ id: `${SE}/aggregation/${ser[1]}`, type: 'Collection', label: L(clean(ser[2]), 'ko') }];
  return m;
}
// v3.93 미국 의회도서관 Prints & Photographs — 기관이 IIIF 이미지 서비스(tile.loc.gov, Image API 2)는 내지만 P&P 카탈로그 기록엔 매니페스트가 없다
//   (www.loc.gov/item/…/manifest.json은 Cloudflare 확인 화면 403 — 우회하지 않음, 2026-12-01 실측). 카탈로그 항목 JSON(/pictures/item/{LCCN}/?fo=json, 무키)의
//   자원(resources) 경로 → IIIF 이미지 id(storage-services/{service|master}/pnp/…/stem → service:pnp:…:stem). 기관이 '큰 이미지는 LoC에서만'(restricted)이라 표시하면
//   공개 1024px 서비스(…v)만, 아니면 원본 마스터(largest)→공개본 순. info.json으로 실재·크기를 확인한 것만 캔버스로(추정 id 미기재).
const LOC_T = 'https://tile.loc.gov/image-services/iiif/';
async function locInfo(iid) { try { const j = JSON.parse(await get(LOC_T + iid + '/info.json', 12000)); return j && j.width && j.height ? { w: j.width, h: j.height } : null; } catch { return null; } }
async function loc(id) {
  if (!/^\d{8,12}$/.test(String(id))) throw new Error('LoC id는 LCCN 숫자 (예: 2024634555 — loc.gov/pictures/item/2024634555)');
  const page = `https://www.loc.gov/pictures/item/${id}/`;
  const d = JSON.parse(await get(page + '?fo=json', 20000).catch((e) => { if (/403/.test(String(e && e.message))) throw new Error(`LoC 접근 차단(HTTP 403 — 이 서버 망에 기관 보안 확인, 우회하지 않음) · 브라우저: ${page}`); throw e; }));
  const it = d.item || {}; if (!it.title) return null;
  const stemOf = (u) => { const m = String(u || '').match(/tile\.loc\.gov\/storage-services\/(service|master)\/(pnp\/[^?#]+?)(?:_\d+px)?\.(?:jpe?g|tiff?|gif|png)$/i); return m ? [m[1], m[2]] : null; };
  const imgs = [];
  for (const r of (d.resources || []).slice(0, 12)) {
    const any = [r.largest, r.larger, r.large, r.medium, r.small].map(stemOf).find(Boolean); if (!any) continue;
    const base = any[1].replace(/[a-z]$/, ''); const cands = [];
    if (!r.restricted) { const lg = stemOf(r.largest); if (lg) cands.push(`${lg[0]}:${lg[1].split('/').join(':')}`); }
    cands.push(`service:${base.split('/').join(':')}v`);
    for (const c of cands) { const sz = await locInfo(c); if (sz) { imgs.push({ iid: c, ...sz, note: r.note || '', restricted: r.restricted || '' }); break; } }
  }
  const mid = bridgeUrl('loc', id); const T = norm2(it.title);
  const items = imgs.map((x, i) => { const cid = `${mid}/canvas/${i + 1}`; const svc = LOC_T + x.iid; const k = Math.min(1, 1600 / Math.max(x.w, x.h));
    return { id: cid, type: 'Canvas', label: L(`${T} ${imgs.length > 1 ? i + 1 : ''}`.trim()), width: x.w, height: x.h,
      metadata: [MV('IIIF 이미지 id(기관)', svc), x.note && MV('기관 파일 주기', x.note), x.restricted && MV('기관 제한 표시', x.restricted)].filter(Boolean),
      items: [{ id: cid + '/p', type: 'AnnotationPage', items: [{ id: cid + '/p/a', type: 'Annotation', motivation: 'painting', target: cid,
        body: { id: `${svc}/full/${k < 1 ? `${Math.round(x.w * k)},` : 'full'}/0/default.jpg`, type: 'Image', format: 'image/jpeg', width: Math.round(x.w * k), height: Math.round(x.h * k),
          service: [{ '@id': svc, '@type': 'ImageService2', profile: 'http://iiif.io/api/image/2/level2.json' }] } }] }] }; });
  const notes = (it.notes || []).map((n) => norm2(n.note)).filter(Boolean);
  const subj = (it.subjects || []).map((x) => norm2(x.title).replace(/\.$/, '')).filter(Boolean);
  const m = shell('loc', id, { label: T, summary: norm2(it.summary || ''), inst: 'Library of Congress Prints & Photographs Division', instUrl: 'https://www.loc.gov/pictures/', page,
    md: [MV('기관 식별자', `LCCN ${id}${it.reproduction_number ? ' · ' + norm2(it.reproduction_number) : ''}`), it.call_number && MV('청구번호', norm2(it.call_number)),
      it.created_published && MV('생산·발행', norm2(it.created_published)), (it.creators || []).length && MV('생산자', it.creators.map((c) => `${norm2(c.title)}${c.role ? ` (${c.role})` : ''}`).join('; ')),
      (it.mediums || []).length && MV('매체', it.mediums.map((x) => norm2(x.medium)).join('; ')), it.part_of && MV('계층(소속 컬렉션)', `LoC P&P › ${norm2(it.part_of)}`),
      subj.length && MV('주제(LCSH·TGM)', subj.slice(0, 12).join('; ')), (it.place || []).length && MV('장소', it.place.map((x) => norm2(x.title)).join('; ')),
      notes.length && MV('주기(기관 원문)', notes.slice(0, 8).join(' / ').slice(0, 900)),
      MV('권리(원문)', norm2(it.rights_information || '') || '원 페이지 권리 표시 확인'),
      MV('이미지', imgs.length ? `${imgs.length}점 — 기관 IIIF 이미지 서비스(info.json 실측)${imgs.some((x) => x.restricted) ? ' · 큰 이미지는 기관 제한 표시에 따라 공개본(1024px)만' : ''}` : '디지털 이미지 없음(기관 미디지털화 또는 IIIF 이미지 미확인) — 원본은 LoC 열람실')].filter(Boolean),
    nav: navOf(it.created_published || it.date || ''), rights: /^No known restrictions/i.test(String(it.rights_information || '')) ? 'http://rightsstatements.org/vocab/NKC/1.0/' : '',
    credit: `Library of Congress, Prints & Photographs Division — ${it.reproduction_number ? norm2(it.reproduction_number) : 'LCCN ' + id}`, items, rendering: [] });
  if (it.part_of) m.partOf = [{ id: ((it.collections || [])[0] || {}).link || 'https://www.loc.gov/pictures/', type: 'Collection', label: L(norm2(it.part_of)) }];
  return m;
}
const norm2 = (s) => clean(s).replace(/\s+/g, ' ').trim();
// v3.95 DigitalNZ — natlib.govt.nz 기록 페이지는 Incapsula 차단(우회하지 않음, 2026-12-01 실측)이지만 DigitalNZ 기록 API(무키·서버는 DNZ_API_KEY)가
//   원 기관(국립도서관 NDHA) 이미지 주소(large_thumbnail_url)·권리(usage·copyright 원문)·소장 계층(is_part_of)·청구기호(shelf_location)를 준다. natlib 기록 번호 = DigitalNZ id.
//   이미지는 크기를 실측한 것만 캔버스(기관 화면용 대형 썸네일 — 원본 해상도는 기관 열람), 이미지 없는 범주(기사 등)는 빈 매니페스트.
const MON = { january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12 };
const dnzDate = (d) => { d = String(d || '').trim(); let m = d.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; // DD/MM/YYYY(DigitalNZ 관행)
  m = d.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/); if (m && MON[m[2].toLowerCase()]) return `${m[3]}-${String(MON[m[2].toLowerCase()]).padStart(2, '0')}-${m[1].padStart(2, '0')}`; return ''; };
async function dnz(id) {
  if (!/^\d{4,12}$/.test(String(id))) throw new Error('DigitalNZ id는 숫자 (예: 22867986 — natlib.govt.nz/records/22867986)');
  const dk = process.env.DNZ_API_KEY;
  const r0 = await fetch(`https://api.digitalnz.org/v3/records/${id}.json`, { headers: { 'User-Agent': UA, Accept: 'application/json', ...(dk ? { 'Authentication-Token': dk } : {}) }, signal: AbortSignal.timeout(15000) });
  if (r0.status === 404) return null; if (!r0.ok) throw new Error('DigitalNZ HTTP ' + r0.status + (r0.status === 403 ? (dk ? ' (키 거부)' : ' (서버 망 익명 차단 — DNZ_API_KEY 필요)') : ''));
  const r = (await r0.json()).record || {}; if (!r.id) return null;
  const J = (v) => (Array.isArray(v) ? v : [v]).filter((x) => x && x !== 'Unknown' && x !== 'Not specified').map((x) => norm2(x)).join('; ');
  const T = norm2(r.title || id); const img = r.large_thumbnail_url || '';
  const { items, rest } = img ? await canvases(bridgeUrl('dnz', id), [{ url: img, label: T }]) : { items: [], rest: [] };
  const part = (r.is_part_of || []).filter((x) => !/^\w+:\d+$/.test(x));
  const page = r.landing_url || `https://digitalnz.org/records/${id}`;
  const m = shell('dnz', id, { label: T, summary: norm2(r.description || ''), inst: r.display_content_partner || 'DigitalNZ', instUrl: 'https://digitalnz.org/', page,
    md: [MV('기관 식별자', `DigitalNZ ${id}${r.shelf_location ? ' · 청구기호 ' + r.shelf_location : ''}`), J(r.content_partner) && MV('제공 기관', J(r.content_partner)),
      J(r.collection_title) && MV('컬렉션', J(r.collection_title).slice(0, 300)), part.length && MV('소속(기관 is_part_of 원문)', part.join(' · ')),
      r.display_date && MV('날짜(기관 표기)', r.display_date), J(r.creator) && MV('생산자', J(r.creator)), J(r.format) && MV('매체', J(r.format)),
      J(r.subject) && MV('주제', J(r.subject).slice(0, 400)), J(r.category) && MV('범주', J(r.category)),
      MV('권리(원문)', [J(r.copyright) && `copyright: ${J(r.copyright)}`, J(r.usage) && `usage: ${J(r.usage)}`, (r.rights_url || []).length && r.rights_url.join(' ')].filter(Boolean).join(' · ') || "기관 표기 'Unknown' — 게재 전 제공 기관 확인"),
      MV('이미지', items.length ? '1점 — 원 기관 화면용 대형 이미지(DigitalNZ large_thumbnail_url, 크기 실측) · 원본 해상도는 제공 기관 열람' : (img ? '이미지 주소 크기 판독 실패 — rendering' : '원 기관 페이지에 이 기록의 공개 이미지 없음(DigitalNZ 이미지 주소 없음)'))].filter(Boolean),
    nav: navOf(dnzDate(r.display_date) || (r.date || [])[0] || ''),
    credit: `${r.display_content_partner || 'DigitalNZ'}${r.shelf_location ? ' ' + r.shelf_location : ''} — via DigitalNZ ${id}`, items, rendering: rest });
  return m; // partOf 미기재 — 소속 컬렉션의 공개 주소가 응답에 없음(기록 자신의 주소를 컬렉션으로 쓰지 않는다)
}
// v3.96 일본 국립공문서관 디지털아카이브 — JACAR(아시아역사자료센터) 'A' 참조코드 기록은 국립공문서관 소장이고 JACAR 목록에 원 기관 이미지 주소(/img/{번호})가 있다.
//   jp2 자료는 기관 공식 IIIF 매니페스트(Presentation 2, /api/iiif/{번호}/manifest.json — 캔버스 크기·이미지 서비스 포함)를 Presentation 3로 옮기고,
//   PDF 자료(공식 매니페스트 404)는 기관 뷰어 공개 데이터(najContentList, restricted:false)의 표지 이미지를 캔버스로·원본 PDF를 rendering으로.
//   robots: /contentDownload/*만 Disallow(콘텐츠·API 경로 허용), Crawl-delay 30 — 기록 1건 열람에 요청 2~3회(목록·공식 매니페스트·뷰어 페이지)로 제한.
const NAJ = 'https://www.digital.archives.go.jp';
async function naj(id) {
  id = String(id || '').trim(); let n = (id.match(/^\d{3,9}$/) || [])[0] || '';
  if (!n) { if (!/^A\d{11}$/.test(id)) throw new Error('NAJ id는 JACAR A참조코드(예: A03023677700) 또는 국립공문서관 번호(예: 2848930)');
    const j = await get(`https://www.jacar.archives.go.jp/das/meta/${id}`, 20000); n = (j.match(/digital\.archives\.go\.jp\/img\/(\d+)/) || [])[1] || '';
    if (!n) return null; }
  const page = await get(`${NAJ}/img/${n}`, 20000); const flat = clean(page);
  const pick = (k, stop) => ((flat.match(new RegExp(`${k}\\s+(.{1,200}?)\\s+(?:${stop})`)) || [])[1] || '').trim();
  const title = clean((page.match(/<title>\s*ビューア\s*\|\s*([^<]+)<\/title>/) || [])[1] || '') || id;
  const book = page.match(/<a href="\/img\/(\d+)" class="viewer-header__title-link">([^<]+)<\/a>/);
  const off = await get(`${NAJ}/api/iiif/${n}/manifest.json`, 20000).then((t) => JSON.parse(t)).catch(() => null);
  const mid = bridgeUrl('naj', id); let items = []; let rest = [];
  if (off && off.sequences) {
    items = ((off.sequences[0] || {}).canvases || []).slice(0, 200).map((c, i) => { const r = ((c.images || [])[0] || {}).resource || {}; const sv = r.service || {}; const cid = `${mid}/canvas/${i + 1}`;
      return { id: cid, type: 'Canvas', label: L(`${title} ${i + 1}`), width: c.width, height: c.height, metadata: [MV('기관 콘텐츠 번호', String(c.label || ''))],
        items: [{ id: cid + '/p', type: 'AnnotationPage', items: [{ id: cid + '/p/a', type: 'Annotation', motivation: 'painting', target: cid,
          body: { id: r['@id'], type: 'Image', format: r.format || 'image/jpeg', width: r.width || c.width, height: r.height || c.height,
            ...(sv['@id'] ? { service: [{ '@id': sv['@id'], '@type': 'ImageService2', profile: [].concat(sv.profile || 'http://iiif.io/api/image/2/level1.json')[0] }] } : {}) } }] }] }; }).filter((c) => c.width && c.height);
  } else {
    let lst = []; try { lst = JSON.parse((page.match(/var najContentList = (\[[\s\S]*?\]);/) || [])[1] || '[]'); } catch { lst = []; }
    lst = lst.filter((x) => !x.restricted).slice(0, 30);
    const imgs = lst.filter((x) => x.thumbPath).map((x, i) => ({ url: NAJ + x.thumbPath, label: `${title} ${i + 1} (표지 이미지 — 원본은 PDF)` }));
    ({ items, rest } = await canvases(mid, imgs));
    rest = [...rest, ...lst.filter((x) => x.type === 'pdf' && x.path).map((x) => ({ id: NAJ + x.path, type: 'Text', label: L(`원본 PDF ${x.contentName || ''} ${x.size || ''}`.trim()), format: 'application/pdf' }))];
  }
  const no = pick('請求番号', '件名番号|保存場所'); const ken = pick('件名番号', '保存場所|作成'); const who = pick('作成・取得者', '年月日'); const ymd = pick('年月日', '利用制限'); const lim = pick('利用制限の区分', '二次利用|関連'); const sec = pick('二次利用の可否', '引用例|翻刻');
  const cite = pick('引用例', '翻刻表示|コンテンツ');
  const m = shell('naj', id, { label: title, inst: '国立公文書館(National Archives of Japan) デジタルアーカイブ', instUrl: NAJ + '/', page: `${NAJ}/item/${n}`,
    md: [MV('기관 식별자', `国立公文書館 ${n}${/^A\d/.test(id) ? ' · JACAR ' + id : ''}`), no && MV('청구번호', `${no}${ken ? ' · 件名番号 ' + ken : ''}`), who && MV('작성·취득자', who), ymd && MV('연월일(기관 표기)', ymd),
      book && MV('계층(簿冊)', `国立公文書館 › ${clean(book[2])} › ${title}`), lim && MV('이용 제한 구분(원문)', lim),
      MV('권리(원문)', `二次利用の可否: ${sec || '표기 없음'} · 기관 2차 이용 안내 ${NAJ}/secondary-use${off && off.attribution ? ' · attribution: ' + off.attribution : ''}`), cite && MV('인용례(기관 원문)', cite.slice(0, 300)),
      MV('이미지', off ? `${items.length}장 — 기관 IIIF 이미지 서비스(공식 매니페스트 ${NAJ}/api/iiif/${n}/manifest.json 의 캔버스)` : (items.length ? `표지 이미지 ${items.length}장 + 원본 PDF(rendering) — 기관 공식 매니페스트 없음(PDF 자료)` : '공개 이미지 없음'))].filter(Boolean),
    nav: navOf(ymd.replace(/明治(\d+)年/, (_, y) => String(1867 + +y)).replace(/大正(\d+)年/, (_, y) => String(1911 + +y)).replace(/昭和(\d+)年/, (_, y) => String(1925 + +y)).replace(/(\d{4})(\d{2})月(\d{2})日/, '$1-$2-$3')),
    credit: `国立公文書館 ${no || n}${ken ? '-' + ken : ''} — ${title}`, items, rendering: rest });
  if (off) m.seeAlso = [{ id: `${NAJ}/api/iiif/${n}/manifest.json`, type: 'Dataset', label: L('원 기관 공식 IIIF 매니페스트(Presentation 2)', 'ko'), format: 'application/ld+json', profile: 'http://iiif.io/api/presentation/2/context.json' }];
  if (book) m.partOf = [{ id: `${NAJ}/img/${book[1]}`, type: 'Collection', label: L(clean(book[2])) }];
  return m;
}
// v4.0 국사편찬위원회 전자사료관 — 원문은 기관 PDF 뷰어(/image/viewer.do) 전용. 뷰어가 쓰는 PDF 경로(/proxy/pdf/list.do·get.do — 공개 API 아님, robots 전체 Disallow)를
//   사용자 승인(2026-12-01, 수집·발굴 최우선)에 따라 정직 UA로 읽는다. 브리지는 목록(list.do) 1회 + 원장이 축적한 화면용 파생본 색인(Pages eaprev/index.json)으로 캔버스를 세우고,
//   원본 PDF는 기관 주소 그대로 rendering. 파생본이 아직 없으면 캔버스 없이 원본 PDF·기록 정보만(다음 원장 실행에 축적).
const EA_PAGES = 6; const EA = 'https://archive.history.go.kr'; const EAP = 'https://changgi.github.io/korea-archive-mcp/data/';
// v4.0.3 원문 PDF 쪽 = 원본 JPEG 한 장(DCTDecode, 실측 3600×2400 등) — 렌더링 없이 원본 JPEG 바이트를 그대로 꺼낸다(서울 리전에서 요청 — 해외 러너는 빈 응답 잦음)
const eaPdf = async (id, vol, ch, pageNo, size) => { const r = await fetch(`${EA}/proxy/pdf/get.do?vol=${encodeURIComponent(vol)}&catalogId=${encodeURIComponent(id)}&chunk=${ch}&pageNo=${pageNo}&size=${size}`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error('전자사료관 PDF HTTP ' + r.status); const b = Buffer.from(await r.arrayBuffer()); if (b.subarray(0, 4).toString('latin1') !== '%PDF') throw new Error('PDF 아님'); return b; };
export function pdfJpegs(b) { // PDF 안의 DCTDecode 이미지 XObject → [{w,h,bytes}] (등장 순서)
  const s = b.toString('latin1'); const out = []; const re = /<<((?:(?!>>\s*stream)[\s\S]){0,800}?)>>\s*stream\r?\n/g; let m;
  while ((m = re.exec(s))) { const d = m[1]; if (!/\/Subtype\s*\/Image/.test(d) || !/\/DCTDecode/.test(d)) continue;
    const st = m.index + m[0].length; const ln = (d.match(/\/Length\s+(\d+)(?!\s+\d+\s+R)/) || [])[1]; const en = ln ? st + parseInt(ln, 10) : s.indexOf('endstream', st);
    const by = b.subarray(st, en); if (by[0] !== 0xff || by[1] !== 0xd8) continue;
    out.push({ w: parseInt((d.match(/\/Width\s+(\d+)/) || [])[1] || '0', 10), h: parseInt((d.match(/\/Height\s+(\d+)/) || [])[1] || '0', 10), bytes: by }); }
  return out; }
export async function eaPageJpeg(id, n) { // /iiif/ea/{id}/p/{n}.jpg — 그 쪽의 원본 JPEG
  if (!/^[A-Z]{2,4}\d{3}_[0-9A-Za-z_]+$/.test(id) || !(n >= 1 && n <= 2000)) return null;
  const l = JSON.parse(await get(`${EA}/proxy/pdf/list.do?catalogId=${encodeURIComponent(id)}`, 20000)).body || {}; if (!l.totalPages || n > l.totalPages) return null;
  const im = pdfJpegs(await eaPdf(id, l.vol, (l.chunk || ['001'])[0], n, 1)); return im[0] ? im[0].bytes : null; }
async function ea(id) {
  id = String(id || '').trim(); const bm = id.match(/^(.+?)~(\d{1,4}|col)$/); const bid = id; id = bm ? bm[1] : id; // v4.0.5 '~N'=N쪽부터 6쪽 묶음 · '~col'=묶음 컬렉션
  const start = bm && bm[2] !== 'col' ? Math.max(1, parseInt(bm[2], 10)) : 1;
  if (!/^[A-Z]{2,4}\d{3}_[0-9A-Za-z_]+$/.test(id)) throw new Error('전자사료관 id는 사료ID (예: AUS005_06_02V0000_696 — cross_search earchive 결과의 id)');
  const [lst, ix] = await Promise.all([get(`${EA}/proxy/pdf/list.do?catalogId=${encodeURIComponent(id)}`, 20000).then((t) => { try { return JSON.parse(t).body || null; } catch { return null; } }).catch(() => null),
    get(EAP + 'eaprev/index.json', 15000).then((t) => (JSON.parse(t).items || {})[id] || null).catch(() => null)]);
  const b = lst || ix; if (!b) return null;
  const title = clean((lst && lst.catalogTitle) || (ix && ix.title) || id); const tot = (lst && lst.totalPages) || (ix && ix.total) || 0;
  const vol = (lst && lst.vol) || (ix && ix.vol) || ''; const ch = ((lst && lst.chunk) || [])[0] || (ix && ix.chunk) || '001';
  const pdf = `${EA}/proxy/pdf/get.do?vol=${encodeURIComponent(vol)}&catalogId=${encodeURIComponent(id)}&chunk=${ch}&pageNo=1&size=${tot || 1}`;
  if (bm && bm[2] === 'col') { if (!tot) return null; const cm = bridgeUrl('ea', bid); const its = []; for (let s0 = 1; s0 <= Math.min(tot, 2000); s0 += EA_PAGES) its.push({ id: bridgeUrl('ea', `${id}~${s0}`), type: 'Manifest', label: L(`${title} — ${s0}~${Math.min(tot, s0 + EA_PAGES - 1)}쪽`) });
    return { '@context': 'http://iiif.io/api/presentation/3/context.json', id: cm, type: 'Collection', label: L(`${title} — 전체 ${tot}쪽(${EA_PAGES}쪽 묶음 ${its.length}개)`, 'ko'),
      summary: L(`국사편찬위원회 전자사료관 ${id} 원문 전체. 각 묶음은 기관 원문 PDF의 원본 JPEG를 그대로 캔버스로(재압축 없음).`, 'ko'), homepage: [{ id: `${EA}/image/viewer.do?catalogId=${encodeURIComponent(id)}`, type: 'Text', label: { ko: ['원 기관 원문 뷰어'] }, format: 'text/html' }], items: its }; }
  if (start > 1 && (!tot || start > tot)) return null;
  const mid = bridgeUrl('ea', bid); let orig = []; const nb = Math.min(EA_PAGES, Math.max(0, tot - start + 1));
  if (lst && tot) { try { const im = pdfJpegs(await eaPdf(id, vol, ch, start, nb)); if (im.length === nb && im.every((x) => x.w && x.h)) orig = im; } catch { orig = []; } } // 쪽=이미지 1장일 때만(아니면 원장 파생본)
  const pbase = bridgeUrl('ea', id).replace(/\/manifest\.json$/, '');
  const items = orig.length ? orig.map((x, i) => { const cid = `${mid}/canvas/${i + 1}`;
    return { id: cid, type: 'Canvas', label: L(`${title} — ${start + i}쪽`), width: x.w, height: x.h,
      items: [{ id: cid + '/p', type: 'AnnotationPage', items: [{ id: cid + '/p/a', type: 'Annotation', motivation: 'painting', target: cid, body: { id: `${pbase}/p/${start + i}.jpg`, type: 'Image', format: 'image/jpeg', width: x.w, height: x.h } }] }] }; })
    : (start > 1 ? [] : (ix && ix.pages || [])).filter((p) => p.px && p.px[0]).map((p, i) => { const cid = `${mid}/canvas/${i + 1}`;
    return { id: cid, type: 'Canvas', label: L(`${title} — ${i + 1}쪽`), width: p.px[0], height: p.px[1],
      items: [{ id: cid + '/p', type: 'AnnotationPage', items: [{ id: cid + '/p/a', type: 'Annotation', motivation: 'painting', target: cid, body: { id: EAP + p.f, type: 'Image', format: 'image/jpeg', width: p.px[0], height: p.px[1] } }] }] }; });
  const acc = (lst && lst.accessConditon) || (ix && ix.access) || ''; const cp = (lst && lst.copyCondition) || (ix && ix.copy) || '';
  const thp = (ix && ix.pages || []).find((p) => p.px && p.px[0]); // v4.0.4 썸네일은 원장 화면용 파생본(1600px) — 원본 JPEG(최대 1MB)를 목록 썸네일로 쓰지 않게
  const m = shell('ea', bid, { label: start > 1 ? `${title} (${start}쪽~)` : title, inst: '국사편찬위원회 전자사료관', instUrl: EA + '/', page: `${EA}/image/viewer.do?catalogId=${encodeURIComponent(id)}`,
    md: [MV('기관 식별자', `사료ID ${id}${(lst && lst.catalogLevel) ? ' · ' + lst.catalogLevel : ''}`), tot && MV('원문 쪽수', `${tot}쪽`),
      MV('기관 이용 조건 코드(원문)', [acc && `접근 ${acc}`, cp && `복제 ${cp}`].filter(Boolean).join(' · ') || '표기 없음'),
      MV('권리', '전자사료관 이용조건(기관 표기 — 예: 제한적 이용 가능: 출처 표기·비상업·원 소장처 권리 확인). 원 소장처가 해외 기관(NARA 등)이면 그 기관 권리도 확인'),
      MV('이미지', orig.length ? `원본 JPEG ${orig.length}쪽(전체 ${tot}쪽 중 ${start}~${start + orig.length - 1}쪽${tot > EA_PAGES ? ` — 전체는 컬렉션 ${bridgeUrl('ea', id + '~col')}` : ''}) — 기관 원문 PDF에 든 이미지 그대로(재압축·변환 없음, ${orig[0].w}×${orig[0].h} 등). 전체는 rendering PDF` : items.length ? `화면용 파생본 ${items.length}쪽(전체 ${tot}쪽 중 앞 ${items.length}쪽) — 원장이 기관 PDF에서 변환(${(ix && ix.how) || 'pdftoppm'} · 원본 sha256 ${(ix && ix.src_sha256 || '').slice(0, 16)} · ${(ix && ix.made) || ''}). 전체·원본은 rendering PDF`
        : (tot ? '화면용 파생본 미구축(다음 원장 실행에 축적) — 원본 PDF는 rendering' : '원문 PDF 없음')),
      MV('수집 경로', '기관 원문 뷰어의 PDF 경로(공개 API 아님 · robots 전체 Disallow — 사용자 승인 하에 정직 UA, 발굴 우선)')].filter(Boolean),
    credit: `국사편찬위원회 전자사료관 ${id} — ${title}`, items, rendering: tot ? [{ id: pdf, type: 'Text', label: L(`원본 PDF(전체 ${tot}쪽, 기관)`), format: 'application/pdf' }] : [] });
  if (tot > EA_PAGES) m.partOf = [{ id: bridgeUrl('ea', `${id}~col`), type: 'Collection', label: L(`${title} — 전체 ${tot}쪽(${EA_PAGES}쪽 묶음)`, 'ko') }]; // v4.0.5
  if (thp) m.thumbnail = [{ id: EAP + thp.f, type: 'Image', format: 'image/jpeg', width: thp.px[0], height: thp.px[1] }];
  return m;
}
export const BRIDGES = { heritage, much, awm, commons, nrich, ktv, kw, seoul, loc, dnz, naj, ea };
export async function buildBridgeManifest(src, id) { const f = BRIDGES[src]; if (!f) throw new Error('지원 기관: ' + Object.keys(BRIDGES).join(', ') + ' (NARA는 /iiif/nara/)'); return f(id); }
