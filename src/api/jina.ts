/** The Jina client: search (s.jina.ai) and Reader (r.jina.ai). Every request is made with the user's own
    key; there is no keyless path. */
import { errorFromStatus, errorReason, JinaError, type JinaService } from '../core/errors';
import { parseResponse, type ParsedResponse } from '../core/sources';

const ENDPOINTS: Record<JinaService, string> = { search: 'https://s.jina.ai/', reader: 'https://r.jina.ai/' };
const TIMEOUT_MS = 60_000;
/** A tiny, stable page, so checking a key costs next to nothing. */
const KEY_CHECK_URL = 'https://example.com';

export interface JinaRequest {
  key: string;
  signal: AbortSignal;
  noCache?: boolean;
}

export interface SearchRequest extends JinaRequest {
  query: string;
  sites: readonly string[];
  /** Titles and snippets only. */
  quick: boolean;
}

function parseRetryAfter(value: string | null): number | null {
  if (!value) return null;
  const seconds = Number.isNaN(Number(value)) ? (Date.parse(value) - Date.now()) / 1000 : Number(value);
  return Number.isNaN(seconds) ? null : Math.max(0, Math.round(seconds));
}

function connectionError(service: JinaService, timedOut: boolean): JinaError {
  if (timedOut) return new JinaError('timeout', `Jina didn’t respond within ${TIMEOUT_MS / 1000} seconds. Try again; turning off “Skip Jina’s cache” can make requests faster.`);
  if (!navigator.onLine) return new JinaError('network', 'Your device appears to be offline. Reconnect and try again.');
  return new JinaError('network', `Check your connection. If this keeps happening, an extension or network filter may be blocking ${new URL(ENDPOINTS[service]).host}.`);
}

/** Returns the response text. Throws a JinaError, or the abort reason if `signal` was aborted. */
async function send(service: JinaService, path: string, { key, signal, noCache }: JinaRequest, init: RequestInit = {}): Promise<string> {
  if (!key) throw new JinaError('auth', 'A Jina API key is required.');
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');
  headers.set('Authorization', `Bearer ${key}`);
  if (noCache) headers.set('X-No-Cache', 'true');

  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  let response: Response;
  let body: string;
  try {
    response = await fetch(ENDPOINTS[service] + path, { ...init, headers, signal: AbortSignal.any([signal, timeout]), credentials: 'omit', referrerPolicy: 'no-referrer' });
    body = await response.text();
  } catch {
    signal.throwIfAborted();
    throw connectionError(service, timeout.aborted);
  }
  if (!response.ok) throw errorFromStatus(response.status, errorReason(body), service, parseRetryAfter(response.headers.get('Retry-After')));
  return body;
}

export async function searchWeb(request: SearchRequest): Promise<ParsedResponse> {
  // Repeated `site` parameters are how Jina documents in-site search.
  const sites = new URLSearchParams(request.sites.map((site) => ['site', site]));
  const path = encodeURIComponent(request.query) + (sites.size ? `?${sites}` : '');
  const body = await send('search', path, request, { headers: request.quick ? { 'X-Respond-With': 'no-content' } : {} });
  return parseResponse(body, request.query);
}

export async function readPage(url: string, request: JinaRequest): Promise<ParsedResponse> {
  // In a POST body, addresses containing # or & arrive intact.
  const body = await send('reader', '', request, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url }) });
  return parseResponse(body, url, 'reader');
}

/** Checks a key with one small real request. Resolves with a note if the key works but has a problem
    worth knowing about; throws a JinaError if Jina rejects it or can't be reached. */
export async function checkKey(key: string, signal: AbortSignal): Promise<string> {
  try {
    await readPage(KEY_CHECK_URL, { key, signal });
    return '';
  } catch (error) {
    // Jina recognised the key, so let it in: these clear up without changing it.
    if (error instanceof JinaError && (error.kind === 'credits' || error.kind === 'rate_limit')) return error.title;
    throw error;
  }
}
