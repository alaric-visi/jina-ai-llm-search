/** The Sources tab: one card per source. A card is rebuilt only when its source or the cleanup setting
    changes; ticking, limits and expanding update it in place, so focus and scroll stay put. */
import { estimateTokens, formatDateForDisplay, formatTokensShort } from '../core/format';
import { demoteHeadings } from '../core/fences';
import { buildSingleSource, FORMATS, sourceText } from '../core/output';
import type { Source } from '../core/types';
import { button, byId, el, outLink } from './dom';
import { renderMarkdown } from './markdown';
import { fetchPages } from './page-fetches';
import { outputOptions, state, update } from './state';
import { watch } from './store';
import { copyText } from './toast';

interface Card { source: Source; cleanup: boolean; node: HTMLElement; tokens: HTMLElement; include: HTMLInputElement; details: HTMLDetailsElement | null }

const list = byId('sources-list');
const cards = new Map<number, Card>();

const withMember = (set: ReadonlySet<number>, n: number, on: boolean): ReadonlySet<number> => {
  const next = new Set(set);
  if (on) next.add(n);
  else next.delete(n);
  return next;
};

function copySource(source: Source): void {
  void copyText(buildSingleSource(state.result!, source, outputOptions()), `Copied source ${source.n} as ${FORMATS[state.format].label}`);
}

function pageContent(source: Source): HTMLDetailsElement {
  const text = sourceText(source, state.cleanup);
  const details = el('details', { class: 'source-details' },
    el('summary', { data: { focus: '' } }, 'Page content'),
    // Page headings start at <h4>, under the source's own <h3>.
    el('div', { class: 'markdown', data: { find: '' } }, text ? renderMarkdown(demoteHeadings(text, 3)) : el('p', { class: 'field-note' }, 'Nothing is left once the clutter is removed.')),
    el('div', { class: 'action-row' }, button('Copy this source', () => copySource(source)), source.url && outLink(source.url, 'Open page', { class: 'btn btn-xs' })));
  details.addEventListener('toggle', () => {
    if (details.open !== state.expanded.has(source.n)) update({ expanded: withMember(state.expanded, source.n, details.open) });
  });
  return details;
}

/** Shown in place of page content until the page has been fetched. */
function fetchRow(source: Source): HTMLElement {
  if (!source.url) return el('p', { class: 'source-fetch' }, 'No page content was returned, and there is no address to fetch.');
  if (source.fetchState === 'loading') return el('p', { class: 'source-fetch', role: 'status' }, 'Fetching page…');
  const failed = source.fetchState === 'error';
  return el('div', { class: 'source-fetch' },
    el('p', { class: failed ? 'field-problem' : '', role: 'status' }, failed ? `Couldn’t fetch this page. ${source.fetchError}` : 'Only the title and description so far.'),
    button(failed ? 'Try again' : 'Fetch page', () => fetchPages([source]), { data: { focus: '' } }));
}

function buildCard(source: Source): Card {
  const { n, title, url, domain, date, description } = source;
  const include = el('input', { type: 'checkbox', class: 'checkbox', 'aria-label': `Include source ${n} in Copy and Export`, on: { change: () => update({ included: withMember(state.included, n, include.checked) }) } });
  const tokens = el('span');
  const details = source.fetchState === 'loaded' ? pageContent(source) : null;
  const node = el('article', { class: 'source' },
    el('span', { class: 'source-number', 'aria-hidden': 'true' }, n),
    el('div', { class: 'source-main' },
      el('h3', { class: 'source-title', data: { find: '' } }, el('span', { class: 'visually-hidden' }, `Source ${n}: `), url ? outLink(url, title) : title),
      el('p', { class: 'source-facts' }, domain && el('span', null, domain), el('span', null, date ? formatDateForDisplay(date) : 'No date'), tokens),
      description && el('p', { class: 'source-description', data: { find: '' } }, description),
      details ?? fetchRow(source)),
    el('label', { class: 'check-row source-include' }, include, el('span', { 'aria-hidden': 'true' }, 'Include')));
  return { source, cleanup: state.cleanup, node, tokens, include, details };
}

function tokenLabel(source: Source, tokens: number): string {
  if (source.fetchState !== 'loaded') return 'Not fetched';
  const label = `${formatTokensShort(tokens)} tokens`;
  return state.cap && tokens > state.cap ? `${label}, trimmed to ${formatTokensShort(state.cap)}` : label;
}

function syncCard(card: Card, tokens: number, largest: number): void {
  const { n } = card.source;
  const included = state.included.has(n);
  card.node.classList.toggle('is-excluded', !included);
  card.node.style.setProperty('--share', String(largest ? tokens / largest : 0));
  card.include.checked = included;
  card.tokens.textContent = tokenLabel(card.source, tokens);
  if (card.details) card.details.open = state.expanded.has(n);
}

function placeCard(card: Card, previous: Card | undefined): void {
  if (!previous) return list.append(card.node);
  const hadFocus = previous.node.contains(document.activeElement);
  previous.node.replaceWith(card.node);
  if (hadFocus) (card.node.querySelector<HTMLElement>('[data-focus]') ?? card.include).focus();
}

function render(): void {
  const sources = state.result?.sources ?? [];
  const sizes = sources.map((source) => estimateTokens(sourceText(source, state.cleanup)));
  const largest = Math.max(0, ...sizes);
  for (const [n, card] of cards) {
    if (n <= sources.length) continue;
    card.node.remove();
    cards.delete(n);
  }
  sources.forEach((source, i) => {
    let card = cards.get(source.n);
    if (card?.source !== source || card.cleanup !== state.cleanup) {
      const fresh = buildCard(source);
      placeCard(fresh, card);
      cards.set(source.n, fresh);
      card = fresh;
    }
    syncCard(card, sizes[i]!, largest);
  });
}

export function initSourcesView(): void {
  watch(() => [state.result, state.cleanup, state.included, state.cap, state.expanded], render);
}
