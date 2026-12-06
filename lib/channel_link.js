// /channels 검색 조건 딥링크 — 주소창의 ?q=검색어&ch=채널,채널 로 검색어와 선택 채널을 그대로 되살린다.
// 링크를 만드는 것도 읽는 것도 브라우저 안에서 끝난다(서버 저장·외부 전송 0B).
// ch는 lib/channels.js의 채널 키를 순서 그대로 담는다 — 없는 키는 화면이 인벤토리로 걸러 낸다.
export const LINK_PATH = '/channels';
export const MAX_Q = 80;
export const MAX_CH = 43;
const SCOPES = ['all', 'kr', 'intl', 'self'];

const normQ = (q) => String(q == null ? '' : q).replace(/\s+/g, ' ').trim().slice(0, MAX_Q);
const normCh = (list) => {
  const seen = new Set();
  const out = [];
  for (const raw of Array.isArray(list) ? list : String(list || '').split(',')) {
    const k = String(raw || '').trim().toLowerCase();
    if (!k || seen.has(k) || !/^[a-z0-9_]{2,32}$/.test(k)) continue;
    seen.add(k);
    out.push(k);
    if (out.length >= MAX_CH) break;
  }
  return out;
};

// '?q=유관순&ch=i815,gonghun' → { q, channels, scope }
export function parseLink(search) {
  let p;
  try { p = new URLSearchParams(String(search || '').replace(/^\?/, '')); } catch { return { q: '', channels: [], scope: 'all' }; }
  const scope = SCOPES.includes(p.get('scope')) ? p.get('scope') : 'all';
  return { q: normQ(p.get('q')), channels: normCh(p.get('ch') || p.get('sources')), scope };
}

// { origin, q, channels, scope } → 'https://…/channels?q=…&ch=…'
// 채널이 있으면 scope는 싣지 않는다(선택이 범위를 이긴다 — 주소가 두 말을 하지 않게).
// lang: 'en'이면 주소에 ?lang=en 을 싣는다 — 링크를 열어도 표시 언어가 같은 채로 되살아난다.
export function buildLink({ origin = '', path = LINK_PATH, q = '', channels = [], scope = 'all', lang = '' } = {}) {
  const sp = new URLSearchParams();
  const query = normQ(q);
  if (query) sp.set('q', query);
  const ch = normCh(channels);
  if (ch.length) sp.set('ch', ch.join(','));
  else if (SCOPES.includes(scope) && scope !== 'all') sp.set('scope', scope);
  if (lang === 'en') sp.set('lang', 'en');
  const qs = sp.toString();
  return `${origin}${path}${qs ? `?${qs}` : ''}`;
}

// 화면 상태 → 사람이 읽는 한 줄(링크 복사 피드백·접근성 이름에 쓴다)
export function linkLabel({ q = '', channels = [], scope = 'all', scopeLabel = {}, lang = 'ko' } = {}) {
  const ch = normCh(channels);
  const query = normQ(q);
  const en = lang === 'en';
  const where = ch.length
    ? (en ? `${ch.length} selected channel${ch.length === 1 ? '' : 's'}` : `선택 ${ch.length}채널`)
    : (scopeLabel[scope] || (en ? 'All' : '전체'));
  return query ? `‘${query}’ · ${where}` : where;
}
