/** The key page. The studio stays hidden and inert until Jina has accepted a key. */
import { checkKey } from '../api/jina';
import { JinaError } from '../core/errors';
import { byId } from './dom';
import { lock, unlock } from './keys';
import { state, update } from './state';
import { dropUncheckedKey, isKeyRemembered } from './storage';
import { watch } from './store';
import { showToast } from './toast';

const gate = byId('key-gate');
const studio = byId('studio');
const input = byId('key-input', HTMLInputElement);
const remember = byId('key-remember', HTMLInputElement);
const submit = byId('key-submit', HTMLButtonElement);
const reveal = byId('key-reveal');
const problem = byId('key-problem');

let check: AbortController | null = null;

function showProblem(text: string): void {
  problem.textContent = text;
  problem.hidden = !text;
  input.setAttribute('aria-invalid', String(Boolean(text)));
}

function setChecking(controller: AbortController | null): void {
  check = controller;
  submit.disabled = Boolean(controller);
  input.readOnly = Boolean(controller);
  submit.textContent = controller ? 'Checking with Jina…' : 'Check key and start';
}

function setRevealed(revealed: boolean): void {
  input.type = revealed ? 'text' : 'password';
  reveal.textContent = revealed ? 'Hide' : 'Show';
}

function formatProblem(key: string): string {
  if (!key) return 'Enter your Jina API key to continue.';
  return /^[\x21-\x7e]+$/.test(key) ? '' : 'That doesn’t look like an API key. Copy it again from your Jina dashboard.';
}

async function submitKey(): Promise<void> {
  if (check) return;
  const key = input.value.trim();
  const invalid = formatProblem(key);
  showProblem(invalid);
  if (invalid) return input.focus();

  const controller = new AbortController();
  setChecking(controller);
  try {
    const note = await checkKey(key, controller.signal);
    if (controller.signal.aborted) return;
    unlock(key, remember.checked);
    showToast(note ? `Key accepted, but: ${note.toLowerCase()}` : 'Key accepted', note ? 'error' : 'ok');
  } catch (error) {
    if (controller.signal.aborted) return;
    showProblem(error instanceof JinaError ? error.message : 'Couldn’t check the key. Try again.');
    input.focus();
  } finally {
    if (check === controller) setChecking(null);
  }
}

function render(): void {
  const isOpen = !state.jinaKey || state.managingKey;
  const wasOpen = !gate.hidden;
  gate.hidden = !isOpen;
  studio.hidden = isOpen;
  studio.inert = isOpen;
  byId('key-manage').hidden = !state.jinaKey;
  byId('key-chip-label').textContent = `…${state.jinaKey.slice(-4)}`;

  check?.abort();
  setChecking(null);
  input.value = '';
  setRevealed(false);
  remember.checked = isKeyRemembered();
  showProblem(state.gateMessage);
  if (isOpen) {
    document.querySelectorAll<HTMLDialogElement>('dialog[open]').forEach((dialog) => dialog.close());
    input.focus();
  } else if (wasOpen) byId('query').focus({ preventScroll: true });
}

export function initGate(): void {
  dropUncheckedKey();
  byId('key-form').addEventListener('submit', (event) => {
    event.preventDefault();
    void submitKey();
  });
  input.addEventListener('input', () => showProblem(''));
  reveal.addEventListener('click', () => setRevealed(input.type === 'password'));
  byId('btn-key').addEventListener('click', () => update({ managingKey: true }));
  byId('key-keep').addEventListener('click', () => update({ managingKey: false }));
  byId('key-remove').addEventListener('click', () => lock());
  gate.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') update({ managingKey: false });
  });
  watch(() => [state.jinaKey, state.managingKey, state.gateMessage], render);
}
