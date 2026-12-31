/** Running a search or reading a page, and showing what comes back. */
import { readPage, searchWeb } from '../api/jina';
import { JinaError } from '../core/errors';
import { plural } from '../core/format';
import { newSavedAs, type SavedAs } from '../core/history';
import { makeSources, type ParsedResponse } from '../core/sources';
import type { Result } from '../core/types';
import { parseSites } from '../core/urls';
import { byId } from './dom';
import { lock } from './keys';
import { showPanel } from './layout';
import { currentAction, state, update, type Action } from './state';
import { showToast } from './toast';

/** A rejected key closes the studio. Anything else is shown beside the query. */
export function reportError(error: unknown): void {
  const known = error instanceof JinaError ? error : new JinaError('unknown', error instanceof Error ? error.message : 'Something went wrong.');
  if (known.kind === 'auth') return lock(known.message);
  update({ error: known });
  showPanel('input');
}

interface ShowOptions { included?: readonly number[]; savedAs?: SavedAs | null }

export function showResult(result: Result, { included, savedAs = null }: ShowOptions = {}): void {
  state.request?.controller.abort();
  state.pageFetches?.controller.abort();
  const [first] = result.sources;
  update({
    result,
    savedAs,
    included: new Set(included ?? result.sources.map((source) => source.n)),
    expanded: new Set(result.sources.length === 1 && first?.fetchState === 'loaded' ? [first.n] : []),
    request: null,
    pageFetches: null,
    error: null,
  });
  showPanel('output');
}

export const showNewResult = (result: Result): void => showResult(result, { savedAs: state.saveHistory ? newSavedAs() : null });

const DONE: Record<Action['kind'], (count: number) => string> = {
  read: () => 'Page read',
  quick: (count) => `${plural(count, 'result')}. Fetch the pages you want.`,
  search: (count) => `Found ${plural(count, 'source')}`,
};

function send(action: Action, sites: string[], signal: AbortSignal): Promise<ParsedResponse> {
  const request = { key: state.jinaKey, noCache: state.noCache, signal };
  return action.kind === 'read'
    ? readPage(action.query, request)
    : searchWeb({ ...request, query: action.query, sites, quick: action.kind === 'quick' });
}

export async function runQuery(): Promise<void> {
  if (state.request || !state.jinaKey) return;
  const action = currentAction();
  if (!action.query) {
    showToast('Type a query or paste a web address first', 'error');
    byId('query').focus();
    return;
  }
  const { sites, invalid } = action.kind === 'read' ? { sites: [], invalid: [] } : parseSites(state.site);
  if (invalid.length) {
    return reportError(new JinaError('bad_site', `These aren’t website addresses: ${invalid.join(', ')}. Use something like arxiv.org, separated by commas.`));
  }

  const controller = new AbortController();
  update({ request: { controller, action, startedAt: Date.now() }, error: null });
  showPanel('output');
  try {
    const parsed = await send(action, sites, controller.signal);
    if (controller.signal.aborted) return;
    showNewResult({
      ...parsed,
      query: action.query,
      label: null,
      engine: action.kind === 'read' ? 'reader' : 'search',
      quick: action.kind === 'quick',
      sites,
      isSample: false,
      fetchedAt: new Date().toISOString(),
      combinedFrom: null,
    });
    showToast(DONE[action.kind](parsed.sources.length));
  } catch (error) {
    if (controller.signal.aborted) return;
    update({ request: null });
    reportError(error);
  }
}

export function cancelQuery(): void {
  if (!state.request) return;
  state.request.controller.abort();
  update({ request: null });
  showToast('Cancelled');
}

export function clearResult(): void {
  state.pageFetches?.controller.abort();
  update({ result: null, savedAs: null, included: new Set(), expanded: new Set(), pageFetches: null, error: null });
  showToast('Results cleared');
}

export async function openSample(id: string): Promise<void> {
  const { SAMPLES } = await import('../core/samples');
  const sample = SAMPLES.find((candidate) => candidate.id === id);
  if (!sample || !state.jinaKey) return;
  update({ query: sample.query });
  showResult({
    query: sample.query, label: sample.label, engine: 'search', quick: false, sites: [], isSample: true, fetchedAt: null, billedTokens: null, combinedFrom: null, sources: makeSources(sample.sources),
  });
}
