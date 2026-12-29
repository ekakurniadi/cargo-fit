import { createHash, randomBytes } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { legacyContainerId, limits, resolveContainer } from './web/manifest.mjs';
import { openWorkspaceStore } from './lib/workspace-store.mjs';

const { SOCKET_PATH, APP_BASE_PATH = '' } = process.env;
const base = APP_BASE_PATH.replace(/\/$/, '');
const web = fileURLToPath(new URL('./web/', import.meta.url));
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};
if (!SOCKET_PATH) throw new Error('SOCKET_PATH is required.');
process.umask(0o007);
const store = await openWorkspaceStore().catch(error => {
  console.error('PostgreSQL startup failed', error.code ?? error.name);
  process.exit(1);
});
const bodyLimit = 32768;
const creations = [];

function validContent(value) {
  if (!Array.isArray(value?.types) || !Array.isArray(value.order) ||
      value.types.length > limits.types || value.order.length > value.types.length) return false;
  const ids = new Set();
  const codes = new Set();
  const colors = new Set();
  for (const item of value.types) {
    if (!item || typeof item.id !== 'string' || !/^[a-z0-9-]{1,48}$/.test(item.id) ||
        typeof item.code !== 'string' || !/^[A-Za-z0-9_-]{1,20}$/.test(item.code) ||
        typeof item.name !== 'string' || item.name.length > 64 || !item.name.trim() ||
        typeof item.color !== 'string' || !/^#[0-9A-Fa-f]{6}$/.test(item.color) ||
        !['length', 'width', 'height'].every(k => Number.isInteger(item[k]) &&
          item[k] >= limits.minSide && item[k] <= limits.maxSide)) return false;
    const code = item.code.toUpperCase();
    const color = item.color.toUpperCase();
    if (ids.has(item.id) || codes.has(code) || colors.has(color)) return false;
    ids.add(item.id);
    codes.add(code);
    colors.add(color);
  }
  let total = 0;
  for (const row of value.order) {
    if (!row || !ids.delete(row.id) || !Number.isInteger(row.quantity) || row.quantity < 1) return false;
    total += row.quantity;
  }
  return total <= limits.quantity;
}

function payload(value, container) {
  const { id, length, width, height } = container;
  return JSON.stringify({
    types: value.types.map(({ id, code, name, color, length, width, height }) =>
      ({ id, code, name, color, length, width, height })),
    order: value.order.map(({ id, quantity }) => ({ id, quantity })),
    container: id === 'custom' ? { length, width, height } : id,
  });
}

function json(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}

async function body(req) {
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] ?? '')) return null;
  let length = 0;
  const chunks = [];
  for await (const chunk of req) {
    length += chunk.length;
    if (length <= bodyLimit) chunks.push(chunk);
  }
  if (length > bodyLimit) return null;
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { return null; }
}

const digest = token => createHash('sha256').update(token).digest('hex');
const invalid = { error: 'Invalid box details or load quantities.' };
const invalidContainer = { error: 'Invalid container dimensions.' };

async function workspace(req, res) {
  if (req.method === 'POST') {
    const now = Date.now();
    while (creations.length && creations[0] <= now - 60_000) creations.shift();
    if (creations.length >= 45) return json(res, 429, { error: 'Too many workspaces created. Try again in a moment.' });
    const value = await body(req);
    if (!validContent(value)) return json(res, 400, invalid);
    const container = resolveContainer(value.container === undefined ? legacyContainerId : value.container);
    if (!container) return json(res, 400, invalidContainer);
    const token = randomBytes(32).toString('base64url');
    await store.insert(digest(token), payload(value, container));
    creations.push(now);
    return json(res, 201, { token, revision: 1 });
  }
  if (req.method !== 'GET' && req.method !== 'PUT') return json(res, 405, { error: 'Method not allowed.' });
  const token = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.headers.authorization ?? '')?.[1];
  const hash = token && digest(token);
  const row = hash && await store.read(hash);
  if (!row) return json(res, 404, { error: 'Workspace not found.' });
  const stored = row.content;
  const priorContainer = stored.container ?? legacyContainerId;
  if (req.method === 'GET') return json(res, 200, { ...stored, container: priorContainer, revision: row.revision });
  const value = await body(req);
  if (!validContent(value) || !Number.isSafeInteger(value.revision)) return json(res, 400, invalid);
  const container = resolveContainer(value.container === undefined ? priorContainer : value.container);
  if (!container) return json(res, 400, invalidContainer);
  const updated = await store.update(hash, value.revision, payload(value, container));
  if (!updated) return json(res, 409, { error: 'This workspace changed in another tab. Reload the page and try again.' });
  return json(res, 200, { revision: value.revision + 1 });
}

const server = createServer(async (req, res) => {
  try {
    const path = new URL(req.url, 'http://vso.local').pathname;
    if (path === base && base) {
      res.writeHead(308, { Location: base + '/' }).end();
      return;
    }
    if (!path.startsWith(base + '/')) return json(res, 404, { error: 'Page not found.' });
    const route = path.slice(base.length + 1);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    if (route === 'api/workspace') return await workspace(req, res);
    if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { error: 'Method not allowed.' });
    const relative = route || 'index.html';
    const file = resolve(web, relative);
    const contentType = types[extname(file)];
    if (!contentType || !file.startsWith(web.endsWith(sep) ? web : web + sep) ||
        !relative.split('/').every(segment => /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(segment))) {
      return json(res, 404, { error: 'Page not found.' });
    }
    const info = await stat(file).catch(() => null);
    if (!info?.isFile()) return json(res, 404, { error: 'Page not found.' });
    if (relative === 'index.html') {
      res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; worker-src 'none'; object-src 'none'; base-uri 'none'");
    }
    const data = req.method === 'HEAD' ? undefined : await readFile(file);
    res.writeHead(200, { 'Content-Type': contentType, 'Content-Length': info.size, 'Cache-Control': 'no-cache' });
    res.end(data);
  } catch (error) {
    console.error('Request failed', error.code ?? error.name);
    if (!res.headersSent) json(res, 500, { error: 'Something went wrong. Please try again.' });
    else res.end();
  }
});
server.listen(SOCKET_PATH);
process.once('SIGTERM', () => server.close(() => { void store.close(); }));
