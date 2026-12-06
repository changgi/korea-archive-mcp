// 🕘 최근 검색 히스토리 — 검색어·범위·선택 채널 조합을 이 브라우저(localStorage)에만 남긴다.
// 서버 저장·외부 전송 0B. 값을 지어내지 않는다: 없는 항목은 버리고, 같은 조합은 하나로 접어
// 가장 최근 것만 남긴다(최대 RECENT_MAX건). 순수 함수라 화면·시험(node)이 같이 쓴다.
//
// 저장 모양: { v: 1, savedAt: ISO, items: [{ q, scope, channels, at }] } — 최근 것이 앞.

export const RECENT_MAX = 10;
export const RECENT_VERSION = 1;

const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, 80);

// 한 항목을 저장·비교 가능한 모양으로 정돈한다. 검색어가 없으면 null(저장하지 않는다).
export function recentEntry(entry) {
  const e = entry || {};
  const q = clean(e.q);
  if (!q) return null;
  const scope = ['all', 'kr', 'intl'].includes(e.scope) ? e.scope : 'all';
  const seen = new Set();
  const channels = [];
  for (const raw of Array.isArray(e.channels) ? e.channels : []) {
    const k = clean(raw);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    channels.push(k);
  }
  const at = typeof e.at === 'string' && !Number.isNaN(new Date(e.at).getTime()) ? e.at : '';
  return { q, scope, channels, at };
}

// 같은 조합 판정 — 검색어(대소문자 무시)·범위·채널 묶음(순서 무시)
export function recentKey(entry) {
  const e = recentEntry(entry) || { q: '', scope: 'all', channels: [] };
  return `${e.q.toLowerCase()}|${e.scope}|${e.channels.slice().sort().join(',')}`;
}

// 새 검색을 앞에 넣고, 같은 조합은 하나만 남긴다. 최대 max건.
export function pushRecent(list, entry, { max = RECENT_MAX, at = '' } = {}) {
  const seed = recentEntry(entry);
  const kept = (Array.isArray(list) ? list : []).map(recentEntry).filter(Boolean);
  if (!seed) return kept.slice(0, max);
  const key = recentKey(seed);
  const stamp = at || seed.at || new Date().toISOString();
  return [{ ...seed, at: stamp }, ...kept.filter((x) => recentKey(x) !== key)].slice(0, max);
}

// localStorage 문자열 → 항목 배열. 손상·사생활 모드·옛 모양이면 있는 것만 골라 돌려준다.
export function parseRecent(raw, { max = RECENT_MAX } = {}) {
  if (raw == null || raw === '') return [];
  let d;
  try { d = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { return []; }
  const items = Array.isArray(d) ? d : (d && Array.isArray(d.items) ? d.items : []);
  const out = [];
  const seen = new Set();
  for (const it of items) {
    const e = recentEntry(it);
    if (!e) continue;
    const key = recentKey(e);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(e);
    if (out.length >= max) break;
  }
  return out;
}

// 칩 문구 — '유관순 · 선택 6곳' / '유관순 · 전체'. 범위 이름은 화면이 준 것을 쓴다.
// lang: 'en'이면 '유관순 · 6 selected'처럼 영어로 — 값(검색어)은 그대로 둔다.
export function recentLabel(entry, scopeLabel = '전체', { lang = 'ko' } = {}) {
  const e = recentEntry(entry);
  if (!e) return '';
  if (e.channels.length) return lang === 'en' ? `${e.q} · ${e.channels.length} selected` : `${e.q} · 선택 ${e.channels.length}곳`;
  return `${e.q} · ${clean(scopeLabel) || (lang === 'en' ? 'All' : '전체')}`;
}

// 칩의 보조 설명 — 언제 검색했는지(있을 때만). 지어내지 않으려고 빈 값이면 ''.
export function recentWhen(entry, locale = 'ko-KR') {
  const at = entry && entry.at;
  if (!at || Number.isNaN(new Date(at).getTime())) return '';
  try {
    return new Date(at).toLocaleString(locale, { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
  } catch { return ''; }
}
