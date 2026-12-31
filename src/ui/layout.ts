/** The two panels: which are visible, and how wide they are. */
import { clamp } from '../core/format';
import { byId, setPressed } from './dom';
import { state, update, type Panels } from './state';
import { readSetting, writeSetting } from './storage';
import { watch } from './store';

const DEFAULT_SPLIT = 36;
const MIN_SPLIT = 20;
const MAX_SPLIT = 80;

const workspace = byId('workspace');
const resizer = byId('resizer');
const onePanel = window.matchMedia('(max-width: 900px)');
let split = DEFAULT_SPLIT;

function setSplit(percent: number): void {
  split = clamp(percent || DEFAULT_SPLIT, MIN_SPLIT, MAX_SPLIT);
  workspace.style.setProperty('--split', `${split}%`);
  resizer.setAttribute('aria-valuenow', String(Math.round(split)));
}

function saveSplit(): void {
  writeSetting('splitPercent', split === DEFAULT_SPLIT ? null : split.toFixed(1));
}

/** On small screens, where only one panel fits, brings up the one that matters now. */
export function showPanel(panel: 'input' | 'output'): void {
  if (onePanel.matches) update({ panels: panel });
  else if (state.panels !== panel) update({ panels: 'split' });
}

/** Opens the settings group a field is in, then focuses the field. */
export function revealField(field: HTMLElement): void {
  showPanel('input');
  const group = field.closest('details');
  if (group) group.open = true;
  field.focus();
}

function initResizer(): void {
  resizer.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    resizer.setPointerCapture(event.pointerId);
    workspace.classList.add('is-resizing');
  });
  resizer.addEventListener('pointermove', (event) => {
    if (!resizer.hasPointerCapture(event.pointerId)) return;
    const { left, width } = workspace.getBoundingClientRect();
    setSplit(((event.clientX - left) / width) * 100);
  });
  resizer.addEventListener('lostpointercapture', () => {
    workspace.classList.remove('is-resizing');
    saveSplit();
  });
  const resize = (percent: number) => {
    setSplit(percent);
    saveSplit();
  };
  resizer.addEventListener('dblclick', () => resize(DEFAULT_SPLIT));
  resizer.addEventListener('keydown', (event) => {
    const step = event.shiftKey ? 10 : 2;
    const target = { ArrowLeft: split - step, ArrowRight: split + step, Home: MIN_SPLIT, End: MAX_SPLIT }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    resize(target);
  });
}

export function initLayout(): void {
  setSplit(Number(readSetting('splitPercent')));
  initResizer();

  const buttons = document.querySelectorAll<HTMLElement>('[data-panels]');
  buttons.forEach((node) => node.addEventListener('click', () => update({ panels: node.dataset.panels as Panels })));
  watch(() => [state.panels], () => {
    workspace.dataset.view = state.panels;
    setPressed(buttons, 'panels', state.panels);
  });

  const fitPanels = () => update({ panels: !onePanel.matches ? 'split' : state.result ? 'output' : 'input' });
  onePanel.addEventListener('change', fitPanels);
  fitPanels();
}
