import crypto from 'node:crypto';

const DEFAULT_DAILY_LIMIT = 5;

interface SearchRequestBody {
  query?: string;
  sites?: string[];
  site?: string;
  noCache?: boolean;
  quick?: boolean;
  url?: string;
  apiKey?: string;
}

const memoryCounters = new Map<string, { count: number; expiresAt: number }>();

function cleanKey(key: string | undefined): string | undefined {
  if (!key) return undefined;
  let value = key.trim();
  if (value.toLowerCase().startsWith('bearer ')) value = value.slice(7).trim();
  return value.replace(/^["']|["']$/g, '') || undefined;
}

function resolveServerKey(env: Record<string, string | undefined>): string | undefined {
  return cleanKey(
    env.JINA_API_KEY ||
      env.VITE_JINA_API_KEY ||
      env.JINA_AI_API_KEY ||
      env.JINA_KEY ||
      env.JINA_TOKEN ||
      env.JINA_READER_API_KEY,
  );
}

function getDailyLimit(env: Record<string, string | undefined>): number {
  const parsed = Number(env.LLM_SEARCH_DAILY_LIMIT);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : DEFAULT_DAILY_LIMIT;
}

function getClientIp(req: Request): string {
  const forwarded =
    req.headers.get('x-nf-client-connection-ip') ||
    req.headers.get('x-forwarded-for') ||
    req.headers.get('x-real-ip') ||
    '';
  return forwarded.split(',')[0]?.trim() || '127.0.0.1';
}

function getDayStamp(): string {
  return new Date().toISOString().slice(0, 10);
}

function getMidnightEpochMs(): number {
  const next = new Date();
  next.setUTCHours(24, 0, 0, 0);
  return next.getTime();
}

function visitorHash(secret: string, ip: string): string {
  return crypto.createHmac('sha256', secret).update(ip).digest('hex').slice(0, 24);
}

function getCount(key: string): number {
  const entry = memoryCounters.get(key);
  if (!entry) return 0;
  if (Date.now() >= entry.expiresAt) {
    memoryCounters.delete(key);
    return 0;
  }
  return entry.count;
}

function incrementCount(key: string): number {
  const current = getCount(key);
  const next = current + 1;
  memoryCounters.set(key, { count: next, expiresAt: getMidnightEpochMs() });
  return next;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

export async function handleLlmSearchRequest(
  req: Request,
  env: Record<string, string | undefined> = process.env,
): Promise<Response> {
  const serverKey = resolveServerKey(env);
  const dailyLimit = getDailyLimit(env);
  const secret = serverKey || 'llm-search-secret-fallback';
  const counterKey = `llm-search:limit:${visitorHash(secret, getClientIp(req))}:${getDayStamp()}`;

  if (req.method === 'GET') {
    const used = getCount(counterKey);
    return jsonResponse({
      hasServerKey: Boolean(serverKey),
      used,
      remaining: Math.max(0, dailyLimit - used),
      totalAllowed: dailyLimit,
    });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  let body: SearchRequestBody;
  try {
    body = (await req.json()) as SearchRequestBody;
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body' }, 400);
  }

  const query = body.query?.trim();
  const targetUrl = body.url?.trim();
  if (!query && !targetUrl) {
    return jsonResponse({ error: 'Search query or URL is required' }, 400);
  }

  const userKey = cleanKey(body.apiKey);
  const apiKey = userKey || serverKey;

  if (!apiKey) {
    return jsonResponse(
      {
        error:
          'Shared demo search is not configured on this server. Enter your personal Jina API key in the studio to search.',
        remaining: 0,
        totalAllowed: dailyLimit,
      },
      503,
    );
  }

  let currentCount = 0;
  if (!userKey) {
    currentCount = incrementCount(counterKey);
    if (currentCount > dailyLimit) {
      return jsonResponse(
        {
          error: `Daily free search limit reached (${dailyLimit}/${dailyLimit}). Enter your personal Jina API key for unlimited searches.`,
          remaining: 0,
          totalAllowed: dailyLimit,
        },
        429,
      );
    }
  }

  const remaining = userKey ? null : Math.max(0, dailyLimit - currentCount);

  if (targetUrl) {
    try {
      const readerRes = await fetch('https://r.jina.ai/', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: 'application/json',
          'Content-Type': 'application/json',
          ...(body.noCache ? { 'X-No-Cache': 'true' } : {}),
        },
        body: JSON.stringify({ url: targetUrl }),
      });

      const text = await readerRes.text();
      if (!readerRes.ok) {
        return jsonResponse(
          {
            error: `Jina Reader error: ${readerRes.status} - ${text}`,
            remaining,
            totalAllowed: dailyLimit,
          },
          readerRes.status,
        );
      }

      return jsonResponse({
        result: text,
        remaining,
        totalAllowed: dailyLimit,
      });
    } catch (err) {
      return jsonResponse(
        {
          error: err instanceof Error ? err.message : 'Failed to query Jina Reader API',
          remaining,
          totalAllowed: dailyLimit,
        },
        502,
      );
    }
  }

  const searchUrl = new URL(`https://s.jina.ai/${encodeURIComponent(query!)}`);
  if (Array.isArray(body.sites)) {
    body.sites.forEach((site) => {
      if (typeof site === 'string' && site.trim()) {
        searchUrl.searchParams.append('site', site.trim());
      }
    });
  } else if (body.site?.trim()) {
    body.site.split(',').forEach((site) => {
      if (site.trim()) searchUrl.searchParams.append('site', site.trim());
    });
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    Accept: 'application/json',
  };
  if (body.noCache) headers['X-No-Cache'] = 'true';
  if (body.quick) headers['X-Respond-With'] = 'no-content';

  try {
    const jinaRes = await fetch(searchUrl.toString(), { method: 'GET', headers });
    const text = await jinaRes.text();

    if (!jinaRes.ok) {
      return jsonResponse(
        {
          error: `Jina Search error: ${jinaRes.status} - ${text}`,
          remaining,
          totalAllowed: dailyLimit,
        },
        jinaRes.status,
      );
    }

    return jsonResponse({
      result: text,
      remaining,
      totalAllowed: dailyLimit,
    });
  } catch (err) {
    return jsonResponse(
      {
        error: err instanceof Error ? err.message : 'Failed to query Jina Search API',
        remaining,
        totalAllowed: dailyLimit,
      },
      502,
    );
  }
}
