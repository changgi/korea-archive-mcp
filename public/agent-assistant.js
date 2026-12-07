// Mounts the assistant on /agentic-web and drives the page's own search panel.
//
// The agent network (public/archive_agent.network.json) runs here, in the visitor's
// browser, on the visitor's own model and key: nothing is sent to a model by this site,
// and no key ever reaches this site's server. The same page functions the buttons call
// are the ones the agent calls (public/site-actions.js).
//
// Load with <script type="module" src="/agent-assistant.js"></script>.

const SITE_BASE = new URL('/', location.origin).href;
const BASKET_KEY = 'ka-agentic-basket-v1';
const GREETING = '43개 기록관(8개국)에 한 문장으로 물어보세요. 찾은 기록의 소장기관·생산연대·원문 링크와 각주를 함께 드립니다.\n게재 가능 여부도 물어보실 수 있어요. 아래 ⚙ AI 모델 설정에서 쓰시는 제공자와 키를 넣으면 대화가 시작됩니다 — 키는 이 브라우저에만 남습니다.';

/* ------------------------------------------------------------------ page state */

let lastSearch = null;

function readBasket() {
  try {
    const raw = JSON.parse(localStorage.getItem(BASKET_KEY) || '[]');
    return Array.isArray(raw) ? raw.filter((x) => x && x.title) : [];
  } catch {
    return [];
  }
}

function writeBasket(items) {
  try { localStorage.setItem(BASKET_KEY, JSON.stringify(items.slice(0, 50))); } catch { /* private mode */ }
  renderBasket();
}

function basketKey(record) {
  return `${record.channels && record.channels[0] || ''}|${record.id || ''}|${record.url || ''}|${record.title || ''}`;
}

/* ------------------------------------------------------------------ rendering */

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = String(text);
  return node;
};

function renderResults(payload) {
  const list = document.querySelector('#ka-results');
  const note = document.querySelector('#ka-result-note');
  if (!list || !note) return;
  list.replaceChildren();

  if (!payload || !payload.ok) {
    note.textContent = (payload && payload.reason) || '검색하지 못했습니다.';
    note.dataset.state = 'error';
    return;
  }
  const failed = Array.isArray(payload.failedChannels) && payload.failedChannels.length
    ? ` · 응답 없음 ${payload.failedChannels.length}곳(${payload.failedChannels.slice(0, 4).map((c) => c.name).join('·')}${payload.failedChannels.length > 4 ? ' 외' : ''})`
    : '';
  note.dataset.state = 'ok';
  note.textContent = `“${payload.query}” · ${payload.scopeLabel} · ${payload.total == null ? '건수 미확인' : `${payload.total}건`} · ${payload.sourcesRequested || 0}개 채널에 물음${failed}`;

  for (const record of payload.records || []) {
    const item = el('li', 'ka-record');
    const head = el('div', 'ka-record-head');
    head.append(el('span', 'ka-record-n', String(record.n)));
    const title = record.url ? el('a', 'ka-record-title', record.title) : el('span', 'ka-record-title', record.title);
    if (record.url) {
      title.href = record.url;
      title.rel = 'noopener noreferrer';
      title.target = '_blank';
    }
    head.append(title);
    item.append(head);

    const meta = el('p', 'ka-record-meta');
    meta.textContent = [record.institution, record.date || '생산연대 미상', record.id ? `식별번호 ${record.id}` : '']
      .filter(Boolean).join(' · ');
    item.append(meta);

    if (record.citation) {
      const cite = el('p', 'ka-record-cite', record.citation);
      item.append(cite);
    }

    const actions = el('div', 'ka-record-actions');
    const keep = el('button', 'ka-mini', '바구니 담기');
    keep.type = 'button';
    keep.addEventListener('click', () => {
      const result = addToBasket(record);
      keep.textContent = result.ok ? '담았습니다 ✓' : '담지 못했습니다';
      keep.disabled = true;
    });
    actions.append(keep);
    if (record.citation) {
      const copy = el('button', 'ka-mini', '각주 복사');
      copy.type = 'button';
      copy.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(record.citation);
          copy.textContent = '복사됨 ✓';
        } catch {
          copy.textContent = '복사 실패';
        }
      });
      actions.append(copy);
    }
    item.append(actions);
    list.append(item);
  }

  if (!(payload.records || []).length) {
    list.append(el('li', 'ka-empty', '이 질의로는 실물 기록이 돌아오지 않았습니다. 응답 없음 채널과 0건 채널은 위 줄에서 구분해 보여 드립니다.'));
  }
}

function renderBasket() {
  const list = document.querySelector('#ka-basket');
  const count = document.querySelector('#ka-basket-count');
  const actions = document.querySelector('#ka-basket-actions');
  if (!list) return;
  const items = readBasket();
  list.replaceChildren();
  if (count) count.textContent = String(items.length);
  if (actions) actions.hidden = items.length === 0;

  if (!items.length) {
    list.append(el('li', 'ka-empty', '아직 담은 기록이 없습니다. 결과 카드의 “바구니 담기”를 누르거나 대화에서 담아 달라고 하세요.'));
    return;
  }
  items.forEach((record, index) => {
    const item = el('li', 'ka-basket-item');
    const title = record.url ? el('a', 'ka-basket-title', record.title) : el('span', 'ka-basket-title', record.title);
    if (record.url) {
      title.href = record.url;
      title.rel = 'noopener noreferrer';
      title.target = '_blank';
    }
    item.append(title);
    item.append(el('p', 'ka-record-meta', [record.institution, record.date].filter(Boolean).join(' · ')));
    const remove = el('button', 'ka-mini', '빼기');
    remove.type = 'button';
    remove.addEventListener('click', () => {
      const next = readBasket();
      next.splice(index, 1);
      writeBasket(next);
    });
    item.append(remove);
    list.append(item);
  });
}

/* ------------------------------------------------------------------ page API (also used by site-actions.js) */

function rememberSearch(payload) {
  lastSearch = payload;
}

function showResults(payload) {
  rememberSearch(payload);
  renderResults(payload);
  const panel = document.querySelector('#ka-results-panel');
  if (panel && typeof panel.scrollIntoView === 'function') {
    panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function addToBasket(record) {
  if (!record || !record.title) return { ok: false, reason: 'No record to keep.' };
  const items = readBasket();
  const key = basketKey(record);
  if (items.some((x) => basketKey(x) === key)) {
    return { ok: true, already: true, count: items.length, note: 'This record is already in the basket.' };
  }
  items.push({
    title: record.title,
    institution: record.institution || '',
    date: record.date || '',
    id: record.id || '',
    url: record.url || '',
    citation: record.citation || '',
    query: (lastSearch && lastSearch.query) || '',
    savedAt: new Date().toISOString(),
  });
  writeBasket(items);
  return { ok: true, count: items.length, saved: record.title };
}

function getState() {
  const items = readBasket();
  return {
    basket: items.map((x) => ({ title: x.title, institution: x.institution, date: x.date })),
    basketCount: items.length,
    lastSearch: lastSearch ? { query: lastSearch.query, total: lastSearch.total, shown: lastSearch.shown, records: lastSearch.records } : null,
  };
}

window.__kaAgentic = { rememberSearch, showResults, addToBasket, getState };

/* ------------------------------------------------------------------ the page's own search form */

async function search({ query, scope, preset, limit = 8 }) {
  const params = new URLSearchParams({ q: query, limit: String(limit) });
  if (scope) params.set('scope', scope);
  if (preset) params.set('preset', preset);
  const response = await fetch(`/api/agentic/search?${params}`, { headers: { Accept: 'application/json' } });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body || body.ok === false) {
    return { ok: false, reason: (body && body.error) || `검색이 응답하지 않았습니다(HTTP ${response.status}).` };
  }
  return body;
}

function wireForm() {
  const form = document.querySelector('#ka-search-form');
  if (!form) return;
  const input = form.querySelector('#ka-q');
  const scope = form.querySelector('#ka-scope');
  const preset = form.querySelector('#ka-preset');
  const button = form.querySelector('button[type="submit"]');

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const query = String(input && input.value || '').replace(/\s+/g, ' ').trim();
    const note = document.querySelector('#ka-result-note');
    if (!query) {
      if (note) { note.dataset.state = 'error'; note.textContent = '검색어를 입력해 주세요(1~80자).'; }
      if (input) input.focus();
      return;
    }
    if (button) { button.disabled = true; button.textContent = '찾는 중…'; }
    if (note) { note.dataset.state = 'pending'; note.textContent = `“${query}” 로 기록관에 묻는 중입니다. 43곳 중 느린 곳은 20초까지 걸립니다.`; }
    try {
      const result = await search({
        query,
        scope: scope && scope.value,
        preset: preset && preset.value,
        limit: 8,
      });
      showResults(result);
    } catch (error) {
      showResults({ ok: false, reason: `검색이 닿지 않았습니다: ${String(error && error.message || error)}` });
    } finally {
      if (button) { button.disabled = false; button.textContent = '43개 채널에서 찾기'; }
    }
  });

  preset && preset.addEventListener('change', () => {
    if (preset.value && scope) scope.value = '';
  });

  const clear = document.querySelector('#ka-basket-clear');
  clear && clear.addEventListener('click', () => writeBasket([]));
}

/* ------------------------------------------------------------------ the agent network */

function setStatus(text) {
  const status = document.querySelector('#assistant-status');
  if (status) status.textContent = text;
}

function greet() {
  const first = document.querySelector('#ns-msgs .ns-msg.bot');
  if (first) first.textContent = GREETING;
}
async function registerWebMcpTools() {
  // WebMCP lets a browser agent call the same page actions. Optional: only where the
  // browser exposes it, and only reads plus this page's own writes.
  const registry = typeof navigator !== 'undefined' ? navigator.modelContext : null;
  if (!registry || typeof registry.registerTool !== 'function') return 0;
  try {
    const { SiteActions } = await import('/site-actions.js');
    const defs = [];
    const fake = { register: (def) => defs.push(def) };
    SiteActions.registerActions(fake);
    let count = 0;
    for (const def of defs) {
      try {
        await registry.registerTool({
          name: def.name,
          description: def.description,
          inputSchema: def.inputSchema,
          execute: (args) => def.execute(args || {}, {}),
        });
        count += 1;
      } catch { /* one tool unavailable must not stop the others */ }
    }
    return count;
  } catch {
    return 0;
  }
}

async function start() {
  wireForm();
  renderBasket();

  // Without the runtime the page still works: the form and the basket are plain DOM.
  try {
    const { boot } = await import('/runtime/index.js');
    const booted = await boot('#agent-app', {
      originUrl: SITE_BASE,
      sandboxWorkerUrl: '/runtime/sandbox-worker.js',
    });
    const needsKey = !booted.engine.mockLLM && (!booted.engine.byokKey || booted.engine.byokKey === 'demo');
    setStatus(needsKey
      ? '어시스턴트 준비됨 — ⚙ AI 모델 설정에서 키를 넣으면 대화가 시작됩니다.'
      : '이 페이지의 기록관에 연결되었습니다.');
    // The runtime writes its own English first message; replace it with the site's Korean one.
    greet();
    setTimeout(greet, 400);
    const webmcp = await registerWebMcpTools();
    if (webmcp) {
      setStatus((needsKey
        ? '어시스턴트 준비됨 — ⚙ AI 모델 설정에서 키를 넣으면 대화가 시작됩니다.'
        : '이 페이지의 기록관에 연결되었습니다.') + ` 이 브라우저의 에이전트에는 도구 ${webmcp}개를 등록했습니다(WebMCP).`);
    }
  } catch (error) {
    setStatus('어시스턴트를 불러오지 못했습니다. 위의 검색 창은 그대로 쓸 수 있습니다.');
    console.error('Assistant startup failed', error);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', start, { once: true });
} else {
  start();
}
