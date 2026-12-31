/** About and privacy, keyboard shortcuts, and clearing everything this app has saved. */
import { confirmOnSecondClick, initDialog, isDialogOpen } from './dialogs';
import { byId } from './dom';
import { focusFind } from './find';
import { clearHistory } from './history';
import { lock } from './keys';
import { revealField, showPanel } from './layout';
import { cancelQuery, runQuery } from './requests';
import { resetState, state, update } from './state';
import { clearSettings, writeFlag } from './storage';
import { watch } from './store';

const isMac = /Mac|iPhone|iPad/.test(navigator.userAgent);
const singleKey = byId('single-key', HTMLInputElement);

const isTyping = (target: EventTarget | null): boolean => target instanceof HTMLElement && target.matches('input, textarea, select');

function goToQuery(): void {
  const query = byId('query', HTMLTextAreaElement);
  revealField(query);
  query.select();
}

function withModifier(key: string): (() => void) | undefined {
  return { k: goToQuery, enter: () => void runQuery() }[key];
}

/** These can be switched off, since they can clash with speech input (WCAG 2.1.4). */
function onItsOwn(key: string): (() => void) | undefined {
  if (key === 'escape' && state.request) return cancelQuery;
  if (!state.singleKeyShortcuts) return undefined;
  if (key === '?') return () => byId('shortcuts', HTMLDialogElement).showModal();
  if (key === '/' && state.result) {
    return () => {
      showPanel('output');
      focusFind();
    };
  }
  return undefined;
}

function onKeydown(event: KeyboardEvent): void {
  if (event.defaultPrevented || byId('studio').hidden || isDialogOpen()) return;
  const key = event.key.toLowerCase();
  const modified = isMac ? event.metaKey : event.ctrlKey;
  const anyModifier = event.metaKey || event.ctrlKey || event.altKey;
  let run: (() => void) | undefined;
  if (modified) run = withModifier(key);
  else if (!anyModifier && (key === 'escape' || !isTyping(event.target))) run = onItsOwn(key);
  if (!run) return;
  event.preventDefault();
  run();
}

async function clearEverything(): Promise<void> {
  await clearHistory().catch(() => undefined); // nothing to clear where History isn't available
  lock('Everything this app had saved in your browser is gone, including your key.');
  clearSettings();
  resetState();
}

export function initHelp(): void {
  initDialog('about', 'btn-about');
  initDialog('shortcuts', 'btn-shortcuts');
  document.querySelectorAll('.key-modifier').forEach((node) => { node.textContent = isMac ? '⌘' : 'Ctrl'; });
  document.addEventListener('keydown', onKeydown);
  confirmOnSecondClick(byId('btn-clear-data', HTMLButtonElement), 'Click again to clear everything', () => void clearEverything());
  singleKey.addEventListener('change', () => update({ singleKeyShortcuts: singleKey.checked }));
  watch(() => [state.singleKeyShortcuts], () => {
    singleKey.checked = state.singleKeyShortcuts;
    writeFlag('singleKeyShortcuts', state.singleKeyShortcuts, true);
  });
}
