/** The results panel around the sources: which state shows, the figures, tabs, copy and export. */
import { estimateTokens, formatBudget, formatTokensRounded, plural } from '../core/format';
import { FORMATS, removedTokens, sourceText } from '../core/output';
import { byId } from './dom';
import { fetchableSources, fetchPages, stopPageFetches } from './page-fetches';
import { cancelQuery, clearResult, openSample } from './requests';
import { includedSources, output, state, update, type Action, type Tab } from './state';
import { watch } from './store';
import { copyText, download } from './toast';

const tabs = [...document.querySelectorAll<HTMLButtonElement>('[data-tab]')];
const fetchAll = byId('btn-fetch-all', HTMLButtonElement);
const expandAll = byId('btn-expand-all', HTMLButtonElement);
const show = (id: string, visible: boolean): void => { byId(id).hidden = !visible; };

function renderVisibility(): void {
  const { request, result, tab } = state;
  const hasResult = !request && result !== null;
  show('loading', request !== null);
  show('empty', !request && !result);
  show('results-toolbar', hasResult);
  show('results', hasResult);
  show('find', hasResult);
  byId('btn-clear', HTMLButtonElement).disabled = !hasResult;
  tabs.forEach((node) => {
    const selected = node.dataset.tab === tab;
    node.setAttribute('aria-selected', String(selected));
    node.tabIndex = selected ? 0 : -1;
    show(`${node.dataset.tab}-view`, selected);
  });
}

// --- Figures -----------------------------------------------------------------------------------------
function renderBudget(): void {
  const { tokens } = output();
  const { budget } = state;
  const share = tokens / budget;
  const over = tokens > budget;
  byId('stat-tokens').textContent = tokens.toLocaleString();
  const note = over ? `Over ${formatBudget(budget)} by about ${formatTokensRounded(tokens - budget)}` : `${Math.round(share * 100)}% of ${formatBudget(budget)}`;
  byId('stat-tokens-note').textContent = note;
  show('btn-fit', over);
  const meter = byId('meter');
  meter.dataset.level = over ? 'over' : share >= 0.8 ? 'near' : 'ok';
  meter.style.setProperty('--used', String(Math.min(1, share)));
  meter.setAttribute('aria-valuemax', String(budget));
  meter.setAttribute('aria-valuenow', String(Math.min(tokens, budget)));
  meter.setAttribute('aria-valuetext', `About ${plural(tokens, 'token')}. ${note}.`);
}

function renderFigures(): void {
  const { result, cap, cleanup } = state;
  if (!result) return;
  const included = includedSources();
  const trimmed = cap ? included.filter((source) => estimateTokens(sourceText(source, cleanup)) > cap).length : 0;
  byId('stat-sources').textContent = `${included.length} of ${result.sources.length}`;
  byId('stat-sources-note').textContent = trimmed ? `${trimmed} trimmed to ${cap.toLocaleString()} tokens` : 'In Copy and Export';

  const removed = cleanup ? included.reduce((sum, source) => sum + removedTokens(source), 0) : 0;
  byId('stat-removed').textContent = cleanup ? formatTokensRounded(removed) : 'Off';
  byId('stat-removed-note').textContent = cleanup ? 'Tokens of menus, images and repeats' : 'Pages are as Jina returned them';

  byId('stat-billed').textContent = result.isSample ? '0' : result.billedTokens?.toLocaleString() ?? 'Unknown';
  byId('stat-billed-note').textContent = result.isSample ? 'Samples are free' : 'Tokens Jina charged your key';
  show('sample-notice', result.isSample);
  byId('sources-count').textContent = String(result.sources.length);
}

function renderOutput(): void {
  const { text } = output();
  const isEmpty = !includedSources().length;
  byId('output-text').textContent = text;
  for (const id of ['btn-copy', 'btn-export']) byId(id, HTMLButtonElement).disabled = isEmpty || Boolean(state.request);
  byId('footer-query').textContent = state.result ? state.result.label ?? state.result.query : 'No results yet';
  byId('footer-stats').textContent = text ? `${plural(text.length, 'character')} as ${FORMATS[state.format].label}` : '';
}

const loadedNumbers = (): number[] => state.result?.sources.filter((source) => source.fetchState === 'loaded').map((source) => source.n) ?? [];
const allExpanded = (loaded: number[]): boolean => loaded.every((n) => state.expanded.has(n));

function renderTools(): void {
  const { pageFetches, tab } = state;
  const loaded = loadedNumbers();
  const pending = fetchableSources().length;
  expandAll.hidden = tab !== 'sources' || !loaded.length;
  expandAll.textContent = allExpanded(loaded) ? 'Collapse all' : 'Expand all';
  fetchAll.hidden = !pageFetches && !pending;
  fetchAll.textContent = pageFetches ? `Stop fetching (${pageFetches.done} of ${pageFetches.total})` : `Fetch ${plural(pending, 'page')}`;
}

function toggleAll(): void {
  const loaded = loadedNumbers();
  update({ expanded: new Set(allExpanded(loaded) ? [] : loaded) });
}

// --- Loading -----------------------------------------------------------------------------------------
const LOADING: Record<Action['kind'], [title: string, text: string]> = {
  search: ['Searching the web', 'Jina is running the search and converting the top results to Markdown. Large pages take longer.'],
  quick: ['Quick search', 'Getting titles and snippets only. You can fetch the pages you want afterwards.'],
  read: ['Reading the page', 'Jina Reader is fetching the page and converting it to Markdown.'],
};

let ticker: ReturnType<typeof setInterval> | undefined;
function renderLoading(): void {
  clearInterval(ticker);
  const { request } = state;
  if (!request) return;
  const [title, text] = LOADING[request.action.kind];
  byId('loading-title').textContent = title;
  byId('loading-text').textContent = text;
  const tick = () => { byId('loading-elapsed').textContent = `${Math.floor((Date.now() - request.startedAt) / 1000)} s so far`; };
  tick();
  ticker = setInterval(tick, 1000);
}

// --- Copy and export ---------------------------------------------------------------------------------
function copyOutput(): void {
  void copyText(output().text, `Copied ${plural(includedSources().length, 'source')} as ${FORMATS[state.format].label}`);
}

function exportOutput(): void {
  const { result, format } = state;
  if (!result) return;
  const slug = (result.label ?? result.query).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40).replace(/^-|-$/g, '') || 'llm-search';
  const { extension, mime } = FORMATS[format];
  download(`${result.isSample ? 'sample-' : ''}${slug}.${extension}`, output().text, mime);
}

function initTabs(): void {
  tabs.forEach((node, index) => {
    node.addEventListener('click', () => update({ tab: node.dataset.tab as Tab }));
    node.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
      event.preventDefault();
      const next = tabs.at((index + 1) % tabs.length)!; // there are two, so both arrows lead to the other
      next.click();
      next.focus();
    });
  });
}

export function initResults(): void {
  initTabs();
  byId('btn-cancel').addEventListener('click', cancelQuery);
  byId('btn-copy').addEventListener('click', copyOutput);
  byId('btn-export').addEventListener('click', exportOutput);
  byId('btn-clear').addEventListener('click', clearResult);
  expandAll.addEventListener('click', toggleAll);
  fetchAll.addEventListener('click', () => (state.pageFetches ? stopPageFetches() : fetchPages(fetchableSources())));
  document.querySelectorAll<HTMLElement>('[data-sample]').forEach((node) => node.addEventListener('click', () => void openSample(node.dataset.sample!)));

  watch(() => [state.request, state.result, state.tab], renderVisibility);
  watch(() => [output(), state.budget], renderBudget);
  watch(() => [state.result, state.included, state.cap, state.cleanup], renderFigures);
  watch(() => [output(), state.request], renderOutput);
  watch(() => [state.result, state.included, state.expanded, state.pageFetches, state.tab], renderTools);
  watch(() => [state.request], renderLoading);
}
