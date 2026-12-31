/** Fetching full pages after a quick search, a few at a time. */
import { readPage } from '../api/jina';
import { JinaError } from '../core/errors';
import { plural } from '../core/format';
import { canFetch, mapSource, withoutLoading, withPage } from '../core/sources';
import type { Source } from '../core/types';
import { reportError } from './requests';
import { includedSources, state, update, type PageFetches } from './state';
import { showToast } from './toast';

const CONCURRENCY = 3;
let queue: Source[] = [];
let active = 0;

export const fetchableSources = (): Source[] => includedSources().filter(canFetch);

/** Joins the fetches already running, if there are any. */
export function fetchPages(sources: readonly Source[]): void {
  const wanted = sources.filter(canFetch);
  if (!wanted.length || !state.result || !state.jinaKey) return;
  if (!state.pageFetches) {
    queue = [];
    active = 0;
  }
  const running = state.pageFetches ?? { controller: new AbortController(), total: 0, done: 0, failed: 0 };
  queue.push(...wanted);
  const numbers = new Set(wanted.map((source) => source.n));
  update({
    pageFetches: { ...running, total: running.total + wanted.length },
    result: { ...state.result, sources: state.result.sources.map((source) => (numbers.has(source.n) ? { ...source, fetchState: 'loading', fetchError: '' } : source)) },
  });
  startNext(running.controller);
}

function startNext(controller: AbortController): void {
  while (active < CONCURRENCY && queue.length) {
    active++;
    void fetchOne(queue.shift()!, controller);
  }
}

async function fetchOne({ n, url }: Source, controller: AbortController): Promise<void> {
  let failed = false;
  try {
    const page = await readPage(url, { key: state.jinaKey, noCache: state.noCache, signal: controller.signal });
    if (controller.signal.aborted) return;
    if (state.result) {
      const billedTokens = page.billedTokens ? (state.result.billedTokens ?? 0) + page.billedTokens : state.result.billedTokens;
      update({ result: { ...mapSource(state.result, n, (source) => withPage(source, page)), billedTokens } });
    }
    failed = !page.sources[0]?.content.trim();
  } catch (error) {
    if (controller.signal.aborted) return;
    if (error instanceof JinaError && error.kind === 'auth') return reportError(error);
    failed = true;
    const fetchError = error instanceof Error ? error.message : 'Something went wrong.';
    if (state.result) update({ result: mapSource(state.result, n, (source) => ({ ...source, fetchState: 'error', fetchError })) });
  }
  active--;
  finishOne(state.pageFetches!, failed);
}

function finishOne(running: PageFetches, failed: boolean): void {
  const progress = { ...running, done: running.done + 1, failed: running.failed + Number(failed) };
  if (progress.done < progress.total) {
    update({ pageFetches: progress });
    return startNext(progress.controller);
  }
  update({ pageFetches: null });
  const fetched = progress.total - progress.failed;
  showToast(`Fetched ${progress.failed ? `${fetched} of ` : ''}${plural(progress.total, 'page')}`, progress.failed ? 'error' : 'ok');
}

export function stopPageFetches(): void {
  state.pageFetches?.controller.abort();
  update({ pageFetches: null, result: state.result && withoutLoading(state.result) });
}
