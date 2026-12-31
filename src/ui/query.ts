/** The query, its options, the main button and anything that went wrong. */
import type { ErrorKind } from '../core/errors';
import { parseSites } from '../core/urls';
import { button, byId, el, outLink, syncField } from './dom';
import { revealField } from './layout';
import { cancelQuery, runQuery } from './requests';
import { currentAction, state, update } from './state';
import { writeFlag, writeSetting } from './storage';
import { watch } from './store';
import { copyText, showToast } from './toast';

const query = byId('query', HTMLTextAreaElement);
const site = byId('site', HTMLInputElement);
const run = byId('btn-run', HTMLButtonElement);
const siteNote = byId('site-note');
const alert = byId('error');

const RUN_LABELS = { search: 'Search the web', quick: 'Quick search', read: 'Read this page' };

function renderRun(): void {
  const action = currentAction();
  run.textContent = state.request ? 'Cancel' : RUN_LABELS[action.kind];
  run.classList.toggle('is-cancel', Boolean(state.request));
  run.disabled = !state.request && !action.query;
}

function renderSites(): void {
  const { sites, invalid } = parseSites(state.site);
  site.setAttribute('aria-invalid', String(invalid.length > 0));
  siteNote.classList.toggle('field-problem', invalid.length > 0);
  if (invalid.length) siteNote.textContent = `Not a website address: ${invalid.join(', ')}`;
  else siteNote.textContent = sites.length ? `Searching only ${sites.join(', ')}` : 'Separate several with commas. Pasted links are cut down to their site.';
}

// --- What to offer for each kind of error; trying again is the default ------------------------------
const retry = () => button('Try again', () => void runQuery());
const editSites = () => button('Edit site filter', () => revealField(site));
const dashboard = () => outLink('https://jina.ai/api-dashboard/key-manager', 'Jina dashboard', { class: 'btn btn-xs' });
const RECOVERY: Partial<Record<ErrorKind, (() => HTMLElement)[]>> = {
  credits: [dashboard, () => button('Change key', () => update({ managingKey: true }))],
  bad_site: [editSites],
  bad_request: [editSites, retry],
};

function renderError(): void {
  const { error } = state;
  alert.hidden = !error;
  if (!error) return alert.replaceChildren();
  alert.replaceChildren(
    el('p', { class: 'notice-title' }, error.title),
    el('p', null, error.message),
    error.detail ? el('p', { class: 'field-note' }, error.detail) : '',
    el('div', { class: 'action-row' }, (RECOVERY[error.kind] ?? [retry]).map((make) => make())),
  );
}

// --- Links: the query and site filter go in the #fragment, which is never sent to a server ----------
function shareLink(): string {
  const { sites } = parseSites(state.site);
  const params = new URLSearchParams({ q: state.query.trim(), ...(sites.length && { site: sites.join(',') }) });
  return `${location.origin}${location.pathname}#${params}`;
}

/** Fills things in but never runs them, so opening a link can't spend anyone's tokens. */
function applyLink(): void {
  const params = new URLSearchParams(location.hash.slice(1));
  const linked = params.get('q');
  if (linked) update({ query: linked, site: params.get('site') ?? '' });
}

async function paste(): Promise<void> {
  try {
    update({ query: (await navigator.clipboard.readText()).trim() });
  } catch {
    showToast('Your browser blocked clipboard access. Paste with the keyboard instead.', 'error');
  }
}

export function initQuery(): void {
  applyLink();
  window.addEventListener('hashchange', applyLink);

  query.addEventListener('input', () => update({ query: query.value }));
  query.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    void runQuery();
  });
  run.addEventListener('click', () => (state.request ? cancelQuery() : void runQuery()));
  byId('btn-paste').addEventListener('click', () => void paste());
  byId('btn-copy-link').addEventListener('click', () => void copyText(shareLink(), 'Link copied. It holds the query and site filter, never your key.'));
  byId('btn-clear-query').addEventListener('click', () => {
    update({ query: '' });
    query.focus();
  });

  site.addEventListener('input', () => update({ site: site.value, error: state.error?.kind === 'bad_site' ? null : state.error }));
  const quick = byId('quick-search', HTMLInputElement);
  const noCache = byId('no-cache', HTMLInputElement);
  quick.addEventListener('change', () => update({ quickSearch: quick.checked }));
  noCache.addEventListener('change', () => update({ noCache: noCache.checked }));

  watch(() => [state.query], () => {
    if (query.value !== state.query) query.value = state.query;
    writeSetting('query', state.query);
    for (const id of ['btn-copy-link', 'btn-clear-query']) byId(id).hidden = !state.query.trim();
  });
  watch(() => [state.site], () => {
    syncField(site, state.site);
    writeSetting('site', state.site);
    renderSites();
  });
  watch(() => [state.quickSearch, state.noCache], () => {
    quick.checked = state.quickSearch;
    noCache.checked = state.noCache;
    writeFlag('quickSearch', state.quickSearch, false);
    writeFlag('noCache', state.noCache, false);
  });
  watch(() => [state.query, state.quickSearch, state.request], renderRun);
  watch(() => [state.error], renderError);
}
