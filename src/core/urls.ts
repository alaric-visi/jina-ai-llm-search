/** Web addresses and site filters. */
const parseUrl = (text: string): URL | null => (URL.canParse(text) ? new URL(text) : null);

export const isHttpUrl = (value: unknown): value is string => typeof value === 'string' && /^https?:\/\//i.test(value.trim());

const withoutWww = (hostname: string): string => hostname.replace(/^www\./, '');

export const domainOf = (url: string): string => withoutWww(parseUrl(url)?.hostname ?? '');

/** A query that is just one web address is read with Jina Reader instead of searched for. */
export function asReadableUrl(text: string): string | null {
  const trimmed = text.trim();
  if (!/^https?:\/\/\S+$/i.test(trimmed)) return null;
  const url = parseUrl(trimmed);
  return url && (url.hostname.includes('.') || url.hostname === 'localhost') ? url.href : null;
}

/** Two addresses for the same page give the same key. */
export function dedupeKey(url: string): string {
  const parsed = parseUrl(url);
  return parsed ? `${withoutWww(parsed.hostname)}${parsed.pathname.replace(/\/+$/, '')}${parsed.search}` : url;
}

const HOSTNAME = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})$/i;

function hostnameFrom(raw: string): string {
  const text = raw.replace(/^site:/i, '');
  const host = /^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? parseUrl(text)?.hostname ?? '' : text;
  return host.split(/[/?#]/)[0]!.replace(/:\d+$/, '').replace(/\.$/, '').toLowerCase();
}

/** "https://arxiv.org/abs/1, github.com" gives { sites: ['arxiv.org', 'github.com'], invalid: [] } */
export function parseSites(input: string): { sites: string[]; invalid: string[] } {
  const sites = new Set<string>();
  const invalid: string[] = [];
  for (const raw of input.split(/[\s,;]+/).filter(Boolean)) {
    const host = hostnameFrom(raw);
    if (HOSTNAME.test(host)) sites.add(host);
    else invalid.push(raw);
  }
  return { sites: [...sites], invalid };
}
