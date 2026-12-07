// The actions this site shares with other agent sites, through its action bridge.
// The build names this file in bridge/agent-manifest.json. When another site's assistant
// calls this site, the bridge loads it in a hidden frame on this site's origin, which has
// no page: only reads work here, and nothing here sees the visitor's page or basket.
//
// What is shared: the public registry and the 43-channel search. Both return only what
// this site's public pages already show — record titles, holding institutions, dates,
// identifiers, original links and citations — and no personal data at all. That is why
// every site may call them ("*"). Writes (show_results, add_to_basket) are never shared.
import { SiteActions } from '../site-actions.js';

const EVERY_SITE = ['*'];

class BridgeActions {
  static registerActions(actions) {
    actions.register(BridgeActions.stateAction());
    actions.register(BridgeActions.searchAction());
  }

  static stateAction() {
    return {
      name: 'get_archive_state',
      description: 'Read this archive\'s public registry: 43 channels by country, five research presets, today\'s date in KST, and the MCP bridge address. '
        + 'Call it before a search when you need a channel key, a preset or today\'s date. Changes nothing. It does not search — use website_search_records for records.',
      effect: 'read',
      availability: 'bridge',
      callerOrigins: EVERY_SITE,
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      execute: BridgeActions.state,
    };
  }

  static async state() {
    const data = await SiteActions.state();
    // The bridge frame has no page: drop the visit's own basket and last search.
    if (data && data.this_visit) delete data.this_visit;
    return data;
  }

  static searchAction() {
    return {
      name: 'search_records',
      description: 'Search the 43 publicly searchable archive channels in 8 countries with one query. Returns real records with title, production date, holding institution, identifier, original URL and a KCI-format citation, plus which channels did not answer. '
        + 'Changes nothing. A channel in failedChannels did not answer — that is not zero results.',
      effect: 'read',
      availability: 'bridge',
      callerOrigins: EVERY_SITE,
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string', minLength: 1, maxLength: 80, description: 'Search words, Korean or English.' },
          scope: { type: 'string', enum: ['all', 'kr', 'intl'], default: 'all', description: 'all, kr (Korean institutions) or intl.' },
          preset: { type: 'string', enum: ['independence', 'documents', 'public', 'overseas', 'international'], description: 'An optional research preset; overrides scope.' },
          limit: { type: 'integer', minimum: 1, maximum: 12, default: 6, description: 'How many records to return.' },
        },
        required: ['query'],
        additionalProperties: false,
      },
      execute: BridgeActions.search,
    };
  }

  static search(args) {
    return SiteActions.search(args);
  }
}

export const registerActions = BridgeActions.registerActions;
