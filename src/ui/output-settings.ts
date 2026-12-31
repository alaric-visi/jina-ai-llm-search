/** What goes to the model: format, budget, limit per source, cleanup and instructions. */
import { formatBudget } from '../core/format';
import { DEFAULT_INSTRUCTIONS, INSTRUCTION_PRESETS, presetFor } from '../core/instructions';
import { BUDGETS, capThatFits, CAPS, DEFAULT_BUDGET, type OutputFormat } from '../core/output';
import { byId, el, setPressed } from './dom';
import { includedSources, outputOptions, state, update } from './state';
import { writeFlag, writeSetting } from './storage';
import { watch } from './store';
import { showToast } from './toast';

const budget = byId('budget', HTMLSelectElement);
const cap = byId('cap', HTMLSelectElement);
const cleanup = byId('cleanup', HTMLInputElement);
const instructionsOn = byId('instructions-on', HTMLInputElement);
const preset = byId('instructions-preset', HTMLSelectElement);
const instructions = byId('instructions', HTMLTextAreaElement);
const formats = document.querySelectorAll<HTMLElement>('[data-format]');

function fitToBudget(): void {
  if (!state.result) return;
  const fits = capThatFits(state.result, includedSources(), outputOptions(), state.budget);
  if (fits === null) return showToast('Still over budget at the lowest limit. Leave out some sources or raise the budget.', 'error');
  const isChange = fits !== state.cap;
  update({ cap: fits });
  if (!isChange) showToast(fits ? 'This is already the largest limit that fits' : 'Everything already fits');
  else showToast(fits ? `Limited to ${fits.toLocaleString()} tokens per source, which fits` : 'Limit removed: everything fits');
}

function fillSelects(): void {
  budget.append(...BUDGETS.map((tokens) => el('option', { value: tokens }, `${formatBudget(tokens)} tokens`)));
  cap.append(...CAPS.map((tokens) => el('option', { value: tokens }, tokens ? `${tokens.toLocaleString()} tokens` : 'No limit')));
  preset.append(
    ...Object.entries(INSTRUCTION_PRESETS).map(([id, { label }]) => el('option', { value: id }, label)),
    el('option', { value: 'custom', disabled: true }, 'Your own'),
  );
}

export function initOutputSettings(): void {
  fillSelects();
  formats.forEach((node) => node.addEventListener('click', () => update({ format: node.dataset.format as OutputFormat })));
  budget.addEventListener('change', () => update({ budget: Number(budget.value) }));
  cap.addEventListener('change', () => update({ cap: Number(cap.value) }));
  cleanup.addEventListener('change', () => update({ cleanup: cleanup.checked }));
  instructionsOn.addEventListener('change', () => update({ instructionsOn: instructionsOn.checked }));
  instructions.addEventListener('input', () => update({ instructions: instructions.value }));
  preset.addEventListener('change', () => update({ instructions: INSTRUCTION_PRESETS[preset.value as keyof typeof INSTRUCTION_PRESETS].text }));
  byId('btn-fit').addEventListener('click', fitToBudget);

  watch(() => [state.format], () => {
    setPressed(formats, 'format', state.format);
    writeSetting('format', state.format === 'markdown' ? null : state.format);
  });
  watch(() => [state.budget, state.cap, state.cleanup], () => {
    budget.value = String(state.budget);
    cap.value = String(state.cap);
    cleanup.checked = state.cleanup;
    writeSetting('budget', state.budget === DEFAULT_BUDGET ? null : String(state.budget));
    writeSetting('cap', state.cap ? String(state.cap) : null);
    writeFlag('cleanup', state.cleanup, true);
  });
  watch(() => [state.instructionsOn, state.instructions], () => {
    instructionsOn.checked = state.instructionsOn;
    byId('instructions-editor').hidden = !state.instructionsOn;
    preset.value = presetFor(state.instructions);
    if (instructions.value !== state.instructions) instructions.value = state.instructions;
    writeFlag('instructionsOn', state.instructionsOn, false);
    writeSetting('instructions', state.instructions === DEFAULT_INSTRUCTIONS ? null : state.instructions);
  });
}
