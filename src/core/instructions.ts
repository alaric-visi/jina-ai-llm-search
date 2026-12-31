/** Instructions for the model, placed after the sources because long inputs work better that way. */
import { oneLine } from './format';

export const INSTRUCTION_PRESETS = {
  answer: {
    label: 'Answer with citations',
    text: 'Using only the sources above, answer this question: {query}\n\n'
      + 'Cite the sources you rely on by number in square brackets, for example [1] or [2][3]. '
      + "If the sources don't answer the question, say so rather than guessing. If sources disagree, point out where.",
  },
  quotes: {
    label: 'Quote first, then answer',
    text: 'Question: {query}\n\n'
      + 'First, find the passages in the sources above that are relevant to the question and copy them word for word into <quotes> tags, '
      + 'each followed by its source number, for example [2]. Then answer the question using only those quotes, citing source numbers. '
      + "If no passages are relevant, say that the sources don't answer the question.",
  },
  summary: {
    label: 'Summarise the sources',
    text: 'Summarise what the sources above say about: {query}\n\n'
      + 'Group the points by theme rather than by source, cite source numbers in square brackets for each point, '
      + 'and note any places where the sources disagree or where information looks out of date.',
  },
} as const;

export const DEFAULT_INSTRUCTIONS: string = INSTRUCTION_PRESETS.answer.text;

export const presetFor = (text: string): string => (
  Object.entries(INSTRUCTION_PRESETS).find(([, preset]) => preset.text === text)?.[0] ?? 'custom');

export const fillInstructions = (template: string, query: string): string => template.replace(/\{query\}/g, () => oneLine(query)).trim();
