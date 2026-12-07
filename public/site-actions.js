// Open Agentic Web — this site's operations, registered with the browser runtime.
//
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
//
// Every action wraps a function the site already has: the same /api/agentic/* endpoints
// the page itself calls, which in turn call this deployment's MCP server. No business
// rule lives here — the registry, the 43 channels and the rights grades come from the
// server, so the page and the agent can never disagree.
//
// Effects: "read" returns data and changes nothing; "write" changes what the visitor sees
// on this page (results panel, research basket) and can be undone there. Nothing here is
// irreversible: this archive has no accounts, orders or bookings.

const PRESETS = ['independence', 'documents', 'public', 'overseas', 'international'];
const SCOPES = ['all', 'kr', 'intl'];
const BASE = new URL('./', import.meta.url);

// The latest search result on this page, so a later action can name a record by its number.
let lastSearch = null;

function pageApi() {
  return (typeof window !== 'undefined' && window.__kaAgentic) ? window.__kaAgentic : null;
}

async function getJson(path, params = {}, { timeoutMs = 58000 } = {}) {
  const url = new URL(path, BASE);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
  }
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(timeoutMs),
  });
  let body = null;
  try { body = await response.json(); } catch { body = null; }
  if (!response.ok || !body || body.ok === false) {
    const reason = (body && body.error) || `This site's search endpoint answered HTTP ${response.status}.`;
    return { ok: false, reason, status: response.status };
  }
  return body;
}

function normaliseSearchArgs(args = {}) {
  const query = String(args.query == null ? '' : args.query).replace(/\s+/g, ' ').trim();
  if (!query) return { ok: false, field: 'query', reason: 'A search query is required (1 to 80 characters).' };
  if ([...query].length > 80) return { ok: false, field: 'query', reason: 'The query may be at most 80 characters.' };
  const scope = SCOPES.includes(args.scope) ? args.scope : 'all';
  const preset = PRESETS.includes(args.preset) ? args.preset : '';
  const limit = Math.min(12, Math.max(1, Number.isFinite(Number(args.limit)) ? Math.trunc(Number(args.limit)) : 6));
  return { ok: true, query, scope, preset, limit };
}

async function runSearch(args) {
  const clean = normaliseSearchArgs(args);
  if (!clean.ok) return clean;
  try {
    const data = await getJson('/api/agentic/search', {
      q: clean.query, scope: clean.scope, preset: clean.preset, limit: clean.limit,
    });
    if (!data.ok) return { ok: false, reason: data.reason || data.error || 'The search did not answer.' };
    lastSearch = data;
    const api = pageApi();
    if (api && typeof api.rememberSearch === 'function') api.rememberSearch(data);
    return data;
  } catch (error) {
    // A thrown error is reported to the agent as "unknown", so every expected failure is a return.
    return { ok: false, reason: `The search could not reach this site: ${String(error && error.message || error).slice(0, 160)}` };
  }
}

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.stateAction());
    actions.register(SiteActions.searchAction());
    actions.register(SiteActions.showAction());
    actions.register(SiteActions.basketAction());
    actions.register(SiteActions.rightsAction());
  }

  // ---- read: the public registry, the presets and today's date -------------------------

  static stateAction() {
    return {
      name: 'get_archive_state',
      description: 'Read this archive\'s public registry: all 43 channels by country, the five research presets, today\'s date in KST, the MCP bridge address, and what this visit has saved. '
        + 'Call it before a search when you need a channel key, a preset, or today\'s date, and again in any turn that needs them. It changes nothing. '
        + 'It does not search — use website_search_records for records.',
      effect: 'read',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      execute: SiteActions.state,
    };
  }

  static async state() {
    let data;
    try {
      data = await getJson('/api/agentic/state', {}, { timeoutMs: 20000 });
    } catch (error) {
      return { ok: false, reason: `The registry could not be read: ${String(error && error.message || error).slice(0, 160)}` };
    }
    if (!data.ok) return { ok: false, reason: data.reason || 'The registry did not answer.' };
    const api = pageApi();
    const page = api && typeof api.getState === 'function' ? api.getState() : null;
    return {
      ...data,
      this_visit: page || { basket: [], lastSearch: null, note: 'No page state is available here (this action is running outside the page).' },
    };
  }

  // ---- read: one query across 43 channels ---------------------------------------------

  static searchAction() {
    return {
      name: 'search_records',
      description: 'Search the 43 publicly searchable archive channels in 8 countries with one query. Returns real records, each with its title, production date, holding institution, identifier, original URL and a KCI-format citation, plus which channels did not answer. '
        + 'Use it for every question about what records exist or what an institution holds; it changes nothing on the page. '
        + 'A channel listed under failedChannels did not answer — that is not zero results. '
        + 'Before searching, read website_get_archive_state in the same reply when you need a channel key, a preset or today\'s date.',
      effect: 'read',
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string', minLength: 1, maxLength: 80, description: 'The question\'s search words, in Korean or English. The site translates them into each archive\'s own language and period spelling (장진호 → Chosin Reservoir, 서울 → Keijo).' },
          scope: { type: 'string', enum: SCOPES, default: 'all', description: 'all = all 43 channels; kr = Korean institutions only; intl = institutions outside Korea and international bodies.' },
          preset: { type: 'string', enum: PRESETS, description: 'A research preset from website_get_archive_state (independence, documents, public, overseas, international). Overrides scope.' },
          limit: { type: 'integer', minimum: 1, maximum: 12, default: 6, description: 'How many records to return. Default 6.' },
        },
        required: ['query'],
        additionalProperties: false,
      },
      execute: SiteActions.search,
    };
  }

  static search(args) {
    return runSearch(args);
  }

  // ---- write: put results on the page --------------------------------------------------

  static showAction() {
    return {
      name: 'show_results',
      description: 'Run the same search and put the records on this page\'s results panel, where the visitor can read them, open the originals and add them to the research basket. '
        + 'Call it only when the visitor asks to see results on the page ("보여줘", "show me"); answering a question needs only website_search_records. '
        + 'Undoable: the next search replaces the panel. Returns the same summary as website_search_records.',
      effect: 'write',
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string', minLength: 1, maxLength: 80, description: 'The search words.' },
          scope: { type: 'string', enum: SCOPES, default: 'all', description: 'all, kr or intl.' },
          preset: { type: 'string', enum: PRESETS, description: 'An optional research preset; overrides scope.' },
          limit: { type: 'integer', minimum: 1, maximum: 12, default: 8, description: 'How many records to show. Default 8.' },
        },
        required: ['query'],
        additionalProperties: false,
      },
      execute: SiteActions.show,
    };
  }

  static async show(args) {
    const result = await runSearch({ limit: 8, ...args });
    if (!result.ok) return result;
    const api = pageApi();
    if (!api || typeof api.showResults !== 'function') {
      return { ok: false, reason: 'This page has no results panel to show records in. Answer from the search result instead.' };
    }
    api.showResults(result);
    return { ok: true, shown: result.shown, total: result.total, query: result.query, note: 'The records are now on the page\'s results panel.' };
  }

  // ---- write: keep one record on the page ----------------------------------------------

  static basketAction() {
    return {
      name: 'add_to_basket',
      description: 'Save one record from the latest search results into this page\'s research basket, where the visitor can export or remove it. '
        + 'Call it only when the visitor asks to keep a record, and only with a number from the latest search on this page. '
        + 'Undoable on the page. Refuses an unknown number and says which numbers exist.',
      effect: 'write',
      inputSchema: {
        type: 'object',
        properties: {
          record: { type: 'integer', minimum: 1, maximum: 12, description: 'The n of a record in the latest search result (1 is the first record).' },
        },
        required: ['record'],
        additionalProperties: false,
      },
      execute: SiteActions.addToBasket,
    };
  }

  static async addToBasket(args) {
    const n = Number(args && args.record);
    const api = pageApi();
    if (!api || typeof api.addToBasket !== 'function') {
      return { ok: false, reason: 'This page has no research basket available here.' };
    }
    const known = lastSearch || (typeof api.getState === 'function' ? api.getState().lastSearch : null);
    if (!known || !Array.isArray(known.records) || !known.records.length) {
      return { ok: false, field: 'record', reason: 'There is no search result on this page yet. Search first, then name a record number.' };
    }
    if (!Number.isInteger(n) || n < 1 || n > known.records.length) {
      return { ok: false, field: 'record', reason: `Record ${args && args.record} is not in the latest result. Use a number from 1 to ${known.records.length}.` };
    }
    const record = known.records[n - 1];
    if (!record || !record.title) {
      return { ok: false, field: 'record', reason: `Record ${n} has no title to keep.` };
    }
    return api.addToBasket(record);
  }

  // ---- read: first-pass reuse rights ---------------------------------------------------

  static rightsAction() {
    return {
      name: 'check_reuse_rights',
      description: 'First-pass reuse-rights triage for one record, from this archive\'s own judge_rights tool: grade A or B (publishable), C (permission needed), D (unknown — do not publish), with the reason. '
        + 'Call it whenever the visitor asks whether a record may be published, quoted at length or reused. It reads no page and changes nothing. '
        + 'It is a first pass only: the visitor makes the final call, and a partner archive\'s own terms still apply.',
      effect: 'read',
      inputSchema: {
        type: 'object',
        properties: {
          title: { type: 'string', minLength: 1, maxLength: 300, description: 'The record\'s title, exactly as the search result gave it.' },
          institution: { type: 'string', maxLength: 200, description: 'The holding institution from the same search result.' },
          record: { type: 'string', maxLength: 200, description: 'The identifier from the search result, if it has one.' },
          naid: { type: 'integer', minimum: 1, maximum: 999999999, description: 'The NARA NAID, when the record is from the US National Archives.' },
        },
        required: ['title'],
        additionalProperties: false,
      },
      execute: SiteActions.rights,
    };
  }

  static async rights(args) {
    const title = String(args && args.title || '').trim();
    if (!title) return { ok: false, field: 'title', reason: 'The record title is required.' };
    try {
      const data = await getJson('/api/agentic/rights', {
        title,
        archive: args && args.institution,
        record: args && args.record,
        naid: args && args.naid,
      }, { timeoutMs: 50000 });
      if (!data.ok) return { ok: false, reason: data.reason || 'The rights tool did not answer.' };
      return data;
    } catch (error) {
      return { ok: false, reason: `The rights tool could not be reached: ${String(error && error.message || error).slice(0, 160)}` };
    }
  }
}

// The runtime calls this module's registerActions export.
export const registerActions = SiteActions.registerActions;
export { SiteActions };
