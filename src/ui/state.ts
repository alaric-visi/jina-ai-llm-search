/** Everything the app knows, in one place. Values are replaced through `update`, never mutated. */
import type { JinaError } from '../core/errors';
import { estimateTokens } from '../core/format';
import type { SavedAs } from '../core/history';
import { DEFAULT_INSTRUCTIONS, fillInstructions } from '../core/instructions';
import { buildOutput, BUDGETS, CAPS, DEFAULT_BUDGET, isOutputFormat, type OutputFormat, type OutputOptions } from '../core/output';
import type { Result, Source } from '../core/types';
import { asReadableUrl } from '../core/urls';
import { readFlag, readKey, readSetting } from './storage';
import { memo, notify } from './store';

export type Panels = 'split' | 'input' | 'output';
export type Tab = 'sources' | 'output';

export interface Action { kind: 'search' | 'quick' | 'read'; query: string }
export interface ActiveRequest { controller: AbortController; action: Action; startedAt: number }
export interface PageFetches { controller: AbortController; total: number; done: number; failed: number }

export interface State {
  /** Empty means locked: nothing but the key page is available. */
  jinaKey: string;
  /** The key page is also where an accepted key is changed or removed. */
  managingKey: boolean;
  gateMessage: string;

  // For the next search
  query: string;
  site: string;
  quickSearch: boolean;
  noCache: boolean;

  request: ActiveRequest | null;
  pageFetches: PageFetches | null;
  error: JinaError | null;

  result: Result | null;
  /** Numbers of the sources that go into Copy and Export. */
  included: ReadonlySet<number>;
  /** Numbers of the sources whose page content is expanded. */
  expanded: ReadonlySet<number>;
  savedAs: SavedAs | null;

  // Output settings
  format: OutputFormat;
  budget: number;
  cap: number;
  cleanup: boolean;
  instructionsOn: boolean;
  instructions: string;

  panels: Panels;
  tab: Tab;
  saveHistory: boolean;
  singleKeyShortcuts: boolean;
}

const oneOf = (allowed: readonly number[], name: string, fallback: number): number => {
  const stored = Number(readSetting(name) ?? NaN);
  return allowed.includes(stored) ? stored : fallback;
};

function initialState(): State {
  const format = readSetting('format');
  return {
    jinaKey: readKey(),
    managingKey: false,
    gateMessage: '',
    query: readSetting('query') ?? '',
    site: readSetting('site') ?? '',
    quickSearch: readFlag('quickSearch', false),
    noCache: readFlag('noCache', false),
    request: null,
    pageFetches: null,
    error: null,
    result: null,
    included: new Set(),
    expanded: new Set(),
    savedAs: null,
    format: isOutputFormat(format) ? format : 'markdown',
    budget: oneOf(BUDGETS, 'budget', DEFAULT_BUDGET),
    cap: oneOf(CAPS, 'cap', 0),
    cleanup: readFlag('cleanup', true),
    instructionsOn: readFlag('instructionsOn', false),
    instructions: readSetting('instructions') ?? DEFAULT_INSTRUCTIONS,
    panels: 'split',
    tab: 'sources',
    saveHistory: readFlag('saveHistory', true),
    singleKeyShortcuts: readFlag('singleKeyShortcuts', true),
  };
}

export const state: Readonly<State> = initialState();

export function update(patch: Partial<State>): void {
  Object.assign(state, patch);
  notify();
}

/** Starts again from what is saved, which after clearing it is the defaults. */
export function resetState(): void {
  const { panels, gateMessage } = state;
  update({ ...initialState(), panels, gateMessage });
}

// --- Derived values ----------------------------------------------------------------------------------
/** What the main button does with the current query. */
export function currentAction(): Action {
  const query = state.query.trim();
  const url = asReadableUrl(query);
  if (url) return { kind: 'read', query: url };
  return { kind: state.quickSearch ? 'quick' : 'search', query };
}

export const includedSources: () => readonly Source[] = memo(
  () => [state.result, state.included],
  () => state.result?.sources.filter((source) => state.included.has(source.n)) ?? [],
);

export function outputOptions(): OutputOptions {
  const { format, cap, cleanup, instructionsOn, instructions, result } = state;
  return { format, cap, cleanup, instructions: instructionsOn && result ? fillInstructions(instructions, result.query) : '' };
}

/** Exactly what Copy and Export produce. */
export const output: () => { text: string; tokens: number } = memo(
  () => [state.result, state.included, state.format, state.cap, state.cleanup, state.instructionsOn, state.instructions],
  () => {
    const text = state.result ? buildOutput(state.result, includedSources(), outputOptions()) : '';
    return { text, tokens: estimateTokens(text) };
  },
);
