/** Text, number and date formatting. */
export const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

export const oneLine = (text: unknown): string => String(text || '').replace(/\s+/g, ' ').trim();

export const truncate = (text: string, max: number): string => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

export const plural = (n: number, one: string, many = `${one}s`): string => `${n.toLocaleString()} ${n === 1 ? one : many}`;

// --- Tokens: a rough estimate. Jina's own counts are shown where it returns them. -----------------
export const CHARS_PER_TOKEN = 4;

export const estimateTokens = (text: string): number => Math.round(text.length / CHARS_PER_TOKEN);

export const formatTokensShort = (n: number): string => (n < 1000 ? String(n) : `${(n / 1000).toFixed(n < 10000 ? 1 : 0)}k`);

export const formatTokensRounded = (n: number): string => (n < 1000 ? n : Math.round(n / 100) * 100).toLocaleString();

export const formatBudget = (n: number): string => (n >= 1_000_000 ? `${n / 1_000_000}M` : `${n / 1000}k`);

// --- Dates: Jina returns them in whatever form the page used, so anything unreadable is kept as text
function parseDate(value: string | null): Date | null {
  const time = value ? Date.parse(value) : NaN;
  return Number.isNaN(time) ? null : new Date(time);
}

/** In the reader's locale, for the screen. */
export const formatDateForDisplay = (value: string): string => (
  parseDate(value)?.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) ?? truncate(oneLine(value), 40));

/** Unambiguous ISO date, for output that a model reads. */
export const formatDateForOutput = (value: string): string => parseDate(value)?.toISOString().slice(0, 10) ?? oneLine(value);

export function formatUtc(iso: string | null): string {
  const date = parseDate(iso);
  return date ? `${date.toISOString().slice(0, 16).replace('T', ' ')} UTC` : '';
}

export const formatSavedAt = (ms: number): string => (
  new Date(ms).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }));
