/** History: keeps the open result saved, and the drawer that lists, reopens and combines saved ones. */
import { formatSavedAt, formatTokensShort, plural, truncate } from '../core/format';
import { combineEntries, entryKind, entryTitle, fromEntry, matchesFilter, newestFirst, toEntry, UNPINNED_LIMIT, type HistoryEntry } from '../core/history';
import { clearEntries, deleteEntries, loadEntries, saveEntry } from '../core/history-store';
import { confirmOnSecondClick, initDialog } from './dialogs';
import { button, byId, el, replaceKeepingFocus } from './dom';
import { showNewResult, showResult } from './requests';
import { state, update } from './state';
import { writeFlag } from './storage';
import { watch } from './store';
import { showToast } from './toast';

const drawer = byId('history', HTMLDialogElement);
const filter = byId('history-filter', HTMLInputElement);
const enabled = byId('history-enabled', HTMLInputElement);
const status = byId('history-status');
const list = byId('history-list');
const combine = byId('btn-combine', HTMLButtonElement);
const clear = byId('btn-clear-history', HTMLButtonElement);

let entries: HistoryEntry[] = [];
let selected = new Set<string>();

// --- Saving: at once for a new result, then shortly after each change to it ---------------------------
let unsaved: HistoryEntry | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

function saveNow(): void {
  clearTimeout(timer);
  const entry = unsaved;
  unsaved = null;
  if (entry) saveEntry(entry).catch((error) => console.warn('Could not save to History:', error));
}

function scheduleSave(): void {
  const { result, savedAs, included, saveHistory } = state;
  if (unsaved && unsaved.id !== savedAs?.id) saveNow();
  if (!result || !savedAs || !saveHistory) return;
  unsaved = toEntry(result, included, savedAs);
  clearTimeout(timer);
  timer = setTimeout(saveNow, 400);
}

/** Drops the open result's link to an entry that no longer exists, so it isn't saved again. */
function forget(ids: readonly string[] | 'all'): void {
  if (!state.savedAs || (ids !== 'all' && !ids.includes(state.savedAs.id))) return;
  unsaved = null;
  update({ savedAs: null });
}

// --- Drawer ------------------------------------------------------------------------------------------
async function refresh(): Promise<void> {
  saveNow();
  try {
    entries = newestFirst(await loadEntries());
  } catch {
    status.textContent = 'History isn’t available in this browser, for example in some private windows.';
    [filter, enabled, clear, combine].forEach((control) => { control.disabled = true; });
    return;
  }
  selected = new Set([...selected].filter((id) => entries.some((entry) => entry.id === id)));
  render();
}

function open(entry: HistoryEntry): void {
  drawer.close();
  if (entry.engine !== 'combined') update({ query: entry.query });
  const { id, savedAt, pinned } = entry;
  showResult(fromEntry(entry), { included: entry.included, savedAs: { id, savedAt, pinned } });
}

async function togglePin(entry: HistoryEntry): Promise<void> {
  const pinned = !entry.pinned;
  await saveEntry({ ...entry, pinned });
  if (state.savedAs?.id === entry.id) update({ savedAs: { ...state.savedAs, pinned } });
  await refresh();
}

async function remove(entry: HistoryEntry): Promise<void> {
  forget([entry.id]);
  await deleteEntries([entry.id]);
  await refresh();
  filter.focus();
  showToast('Deleted from History');
}

export async function clearHistory(): Promise<void> {
  forget('all');
  await clearEntries();
  await refresh();
}

function combineSelected(): void {
  const chosen = entries.filter((entry) => selected.has(entry.id));
  const { result, duplicates } = combineEntries(chosen, new Date().toISOString());
  selected.clear();
  drawer.close();
  showNewResult(result);
  showToast(`Combined into ${plural(result.sources.length, 'source')}${duplicates ? `, with ${plural(duplicates, 'duplicate')} left out` : ''}`);
}

function row(entry: HistoryEntry): HTMLElement {
  const { id, pinned } = entry;
  const title = entryTitle(entry);
  const name = truncate(title, 60);
  const facts = [entryKind(entry), plural(entry.sourceCount, 'source'), `${formatTokensShort(entry.approxTokens)} tokens`, formatSavedAt(entry.savedAt)];
  const box = el('input', { type: 'checkbox', class: 'checkbox', 'aria-label': `Select “${name}” to combine`, data: { focus: `select-${id}` }, on: { change: () => {
    if (box.checked) selected.add(id);
    else selected.delete(id);
    renderCombine();
  } } });
  box.checked = selected.has(id);
  return el('li', { class: 'history-item', 'aria-current': state.savedAs?.id === id && 'true' },
    box,
    el('button', { type: 'button', class: 'history-open', data: { focus: `open-${id}` }, on: { click: () => open(entry) } },
      el('span', { class: 'history-title' }, title),
      el('span', { class: 'history-meta' }, facts.join(' · '))),
    el('div', { class: 'history-actions' },
      button(pinned ? 'Pinned' : 'Pin', () => void togglePin(entry), { 'aria-pressed': String(pinned), 'aria-label': `Pin “${name}”`, data: { focus: `pin-${id}` } }),
      button('Delete', () => void remove(entry), { class: 'btn btn-xs btn-ghost', 'aria-label': `Delete “${name}”` })));
}

function renderCombine(): void {
  combine.disabled = selected.size < 2;
  combine.textContent = selected.size < 2 ? 'Combine selected' : `Combine ${selected.size} results`;
}

function describeList(shown: number): string {
  const saving = state.saveHistory ? '' : 'Saving is off. ';
  if (!entries.length) return `${saving}Nothing saved yet. Searches and pages appear here once they finish.`;
  if (filter.value.trim()) return `${saving}${shown} of ${plural(entries.length, 'saved result')}`;
  return `${saving}${plural(entries.length, 'saved result')}. The latest ${UNPINNED_LIMIT} are kept, plus any you pin.`;
}

function render(): void {
  const shown = entries.filter((entry) => matchesFilter(entry, filter.value));
  replaceKeepingFocus(list, ...shown.map(row));
  status.textContent = describeList(shown.length);
  clear.disabled = !entries.length;
  renderCombine();
}

export function initHistory(): void {
  initDialog('history', 'btn-history', () => void refresh());
  filter.addEventListener('input', render);
  combine.addEventListener('click', combineSelected);
  enabled.addEventListener('change', () => {
    update({ saveHistory: enabled.checked });
    render();
  });
  confirmOnSecondClick(clear, 'Click again to clear', () => void clearHistory().then(() => showToast('History cleared')));
  window.addEventListener('pagehide', saveNow);
  watch(() => [state.result, state.included, state.savedAs], scheduleSave);
  watch(() => [state.saveHistory], () => {
    enabled.checked = state.saveHistory;
    writeFlag('saveHistory', state.saveHistory, true);
  });
}
