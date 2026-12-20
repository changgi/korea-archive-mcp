// 미 국무부 역사실 FRUS(history.state.gov) 검색 결과 HTML 판독 — 순수 함수만 둔다(실서비스·단위 시험이 같은 판독식을 쓴다).
//
// 2026-12-21 실측: history.state.gov 검색 결과가 개편됐다(건강검진 🔴 frus "결과 판독 불가(0건 표지 없음)"의 원인).
//   - 옛 결과 제목: <h3 class="hsg-search-result-heading"><a href="/historicaldocuments/{권}/{문서}">제목</a>
//   - 새 결과 제목: <li class="usa-collection__item"> … <h3 class="usa-collection__heading"><a href="/historicaldocuments/{권}/{문서}">제목</a>
//   - 새 결과에는 문서마다 <dl class="hsg-result__meta">의 Recorded Date·Recorded Location·Encoded Date가 붙는다(옛 판본엔 없음).
//   - 수록 권 제목은 Volumes 필터의 <label … for="volume-{권}" title="{권 제목}">에 실려 있다.
//   - 0건 표지는 개편 전후 같은 'No results were found.'
// 옛 머리글(hsg-search-result-heading)도 함께 받는다 — 개편이 되돌아가거나 페이지 일부가 옛 판본이어도 0건 오인·판독 불가로 죽지 않게.

const norm = (s) => (s == null ? '' : String(s)).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

// 기관이 밝힌 확정 0건의 표지(zeroOr가 이 문구가 있을 때만 0건으로 인정한다).
export const FRUS_ZERO_RX = /No results were found/;

// 결과 제목 머리글 — 옛 판본·새 판본 두 클래스를 모두 받는다.
export const FRUS_HEADING_RX = /<h3 class="(hsg-search-result-heading|usa-collection__heading)">\s*<a href="(\/historicaldocuments\/([^"]+))"[^>]*>([\s\S]*?)<\/a>/g;

// 결과에 붙는 사실 표기(실서비스 출력과 단위 시험이 같은 문장을 쓴다).
export const FRUS_NOTE = '날짜는 문서의 Recorded Date(원문 dateline으로 확인) · 미 정부 저작물(퍼블릭 도메인) · robots /search Disallow — 발굴 우선 원칙으로 질의당 1회';

// Volumes 필터 → { 권ID: 권 제목 }
export function frusVolumeTitles(html) {
  const map = {};
  for (const m of String(html || '').matchAll(/<label[^>]*for="volume-(frus[^"]+)"[^>]*\btitle="([^"]*)"/g)) map[m[1]] = norm(m[2]);
  return map;
}

// 권 제목이 필터에 없을 때의 표시 이름(frus1969-76v19p1 → 1969–76, Vol. 19 Part 1 — 호출부가 앞에 'FRUS '를 붙인다)
const volFallback = (vol) => {
  const m = String(vol || '').match(/^frus(\d{4})(?:-(\d{2,4}))?v(\d+)(?:p(\d+))?/);
  if (!m) return vol;
  const end = m[2] ? (m[2].length === 2 ? m[1].slice(0, 2) + m[2] : m[2]) : '';
  return `${m[1]}${end ? '–' + end : ''}, Vol. ${m[3]}${m[4] ? ' Part ' + m[4] : ''}`;
};

// 검색 결과 HTML → 항목 배열 [{title,date,id,series,url,note}]. 결과가 없으면 [] (0건 판정은 호출부의 zeroOr가 한다).
export function parseFrusResults(html, limit = 8) {
  const b = String(html || '');
  const n = Math.max(1, Number(limit) || 8);
  const volTitle = frusVolumeTitles(b);
  const volLabel = (vol) => volTitle[vol] || volFallback(vol);
  const out = [];
  const re = new RegExp(FRUS_HEADING_RX.source, 'g');
  let m;
  while ((m = re.exec(b)) && out.length < n) {
    const legacy = m[1] === 'hsg-search-result-heading';
    const href = m[2], path = m[3];
    const t = norm(m[4]);
    const vol = path.split('/')[0];
    // 옛 판본 제목 끝의 괄호는 수록 권 표기(예: "제목 (Foreign Relations…, Volume VII)") — 새 판본은 제목 자체에도 괄호가 있어 건드리지 않는다.
    const pm = legacy ? t.match(/^(.*?)\s*\(([^()]*(?:\([^()]*\)[^()]*)*)\)\s*$/) : null;
    const yr = vol.match(/^frus(\d{4})(?:-(\d{2,4}))?/) || [];
    const y2 = yr[2] ? (yr[2].length === 2 ? yr[1].slice(0, 2) + yr[2] : yr[2]) : '';
    const volYear = yr[1] ? (y2 ? `${yr[1]}~${y2}` : yr[1]) : '';
    // 이 항목의 메타 구역 — 다음 결과 항목(<li class="usa-collection__item">) 전까지로 자른다(옛 판본은 항목 표지가 없어 앞 3000자).
    const nextItem = b.indexOf('<li class="usa-collection__item"', m.index + m[0].length);
    const seg = b.slice(m.index, nextItem > 0 ? nextItem : Math.min(b.length, m.index + 3000));
    const rd = (seg.match(/<dt>\s*Recorded Date\s*<\/dt>\s*<dd>([\s\S]*?)<\/dd>/) || [])[1];
    const when = (seg.match(/<dt>\s*Encoded Date\s*<\/dt>[\s\S]*?when="([^"]+)"/) || [])[1];
    // 기관이 값 없는 항목을 '<dd>(None)</dd>'로 내는 경우가 있다(실측 2026-12-21 'Korea armistice' d508-a1) — 날짜 없음으로 보고 권 연도로 떨어진다.
    const rdTxt = rd ? norm(rd) : '';
    const date = rdTxt && !/^\(?(?:none|null)\)?$/i.test(rdTxt) ? rdTxt.slice(0, 40) : (when ? String(when).slice(0, 10) : volYear);
    out.push({
      title: ((pm ? pm[1] : t) || t).replace(/^No\.\s*(\d+)/, '$1.').slice(0, 160) + (/\/toc$/.test(path) ? ' [권 목차]' : ''),
      date,
      id: path,
      series: `FRUS ${(legacy && pm ? pm[2] : volLabel(vol)).slice(0, 90)}`,
      url: 'https://history.state.gov' + href,
      note: FRUS_NOTE,
    });
  }
  return out;
}
