/**
 * Standalone static Node server for Jina AI LLM Search.
 * Serves built static assets from ./dist. All requests to Jina are
 * sent directly from the browser with the user's own API key.
 *
 * Usage:
 *   npm run build
 *   npm start
 */
import http from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIST_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'dist');
const INDEX = path.join(DIST_DIR, 'index.html');
const PORT = Number(process.env.PORT || 8765);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

/** The same headers as netlify.toml. The page can only connect to Jina, so a key can't be sent elsewhere. */
const SECURITY_HEADERS = {
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self' data:; img-src 'self' data:; connect-src https://s.jina.ai https://r.jina.ai; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};

const isFile = (file) => stat(file).then((s) => s.isFile(), () => false);

/** The file inside dist that a request path names, or null when it is malformed or points outside. */
function resolvePath(url) {
  try {
    const pathname = decodeURIComponent(url.split('?')[0]);
    if (pathname.includes('\0')) return null;
    const file = path.join(DIST_DIR, pathname);
    return file === DIST_DIR || file.startsWith(DIST_DIR + path.sep) ? file : null;
  } catch {
    return null;
  }
}

function sendText(res, status, text) {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' }).end(text);
}

const server = http.createServer(async (req, res) => {
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) res.setHeader(name, value);

  if (req.method !== 'GET' && req.method !== 'HEAD') return sendText(res, 405, 'Method not allowed');

  const requested = resolvePath(req.url || '/');
  if (!requested) return sendText(res, 400, 'Bad request');

  const file = (await isFile(requested)) ? requested : INDEX;
  if (!(await isFile(file))) return sendText(res, 404, 'Not found. Run `npm run build` first.');

  // Vite puts a content hash in every name under assets/, so those never change.
  const isHashed = file.startsWith(path.join(DIST_DIR, 'assets') + path.sep);
  res.writeHead(200, {
    'Content-Type': MIME_TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
    'Cache-Control': isHashed ? 'public, max-age=31536000, immutable' : 'no-cache',
  });
  if (req.method === 'HEAD') return res.end();
  createReadStream(file).on('error', () => res.destroy()).pipe(res);
});

server.listen(PORT, () => {
  console.log(`Jina AI LLM Search listening on http://localhost:${PORT}`);
});
