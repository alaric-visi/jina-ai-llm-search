/** Everything that can go wrong with a request, in words that say what to do next. */
import { oneLine, truncate } from './format';

const TITLES = {
  auth: 'API key not accepted',
  credits: 'Out of Jina tokens',
  rate_limit: 'Too many requests',
  bad_request: 'Jina rejected the request',
  server: 'Jina returned an error',
  network: 'Couldn’t reach Jina',
  timeout: 'Request timed out',
  bad_site: 'Check the site filter',
  empty: 'No results returned',
  unknown: 'Request failed',
} as const;

export type ErrorKind = keyof typeof TITLES;
export type JinaService = 'search' | 'reader';

export class JinaError extends Error {
  constructor(readonly kind: ErrorKind, message: string, readonly detail = '') {
    super(message);
    this.name = 'JinaError';
  }

  get title(): string {
    return TITLES[this.kind];
  }
}

const REJECTED: Record<JinaService, string> = {
  search: 'Jina couldn’t run this search. If you set a site filter, check the sites are valid.',
  reader: 'Jina couldn’t read this page. Check the address; some sites also block automated reading.',
};

export function errorFromStatus(status: number, reason: string, service: JinaService, retryAfterSeconds: number | null = null): JinaError {
  const detail = `HTTP ${status}${reason && `. Jina said: ${reason}`}`;
  if (status === 401) return new JinaError('auth', 'Jina didn’t accept this API key. Check you copied all of it, or create a new one in the Jina dashboard.', detail);
  if (status === 402) return new JinaError('credits', 'This key has run out of tokens. Top up or create a new key in the Jina dashboard.', detail);
  if (status === 429) return new JinaError('rate_limit', `Jina is limiting how often this key can make requests. Wait ${retryAfterSeconds ? `${retryAfterSeconds} seconds` : 'a minute'}, then try again.`, detail);
  if (status >= 500) return new JinaError('server', 'The problem is on Jina’s side. Try again in a moment.', detail);
  if ([400, 403, 422, 451].includes(status)) return new JinaError('bad_request', REJECTED[service], detail);
  return new JinaError('unknown', 'Jina gave an answer this app doesn’t recognise. Try again.', detail);
}

const MAX_REASON_CHARS = 300;

/** The explanation in an error response, whether it came as JSON, HTML or plain text. */
export function errorReason(body: string): string {
  let reason: unknown;
  try {
    const json = JSON.parse(body) as Record<string, unknown> | null;
    reason = [json?.readableMessage, json?.message, json?.error].find((value) => typeof value === 'string' && value.trim());
  } catch {
    // Not JSON: use the text itself.
  }
  return truncate(oneLine(reason ?? body.replace(/<[^>]*>/g, ' ')), MAX_REASON_CHARS);
}
