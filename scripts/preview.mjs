// Local adapter for the deployed client. No remote fetches, credentials or writes.
import { createServer } from 'node:http';
import { lstat, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const host = '127.0.0.1';

// Routes supply fixed directories and allowlisted basenames. Reject symlinks,
// including links in parent directories, before serving anything.
async function readLocal(base, path) {
  const parts = path.split('/');
  const name = parts.pop();
  for (const part of parts) {
    base = join(base, part);
    if (!(await lstat(base)).isDirectory()) throw new Error('Expected directory');
  }
  const file = join(base, name);
  if (!(await lstat(file)).isFile()) throw new Error('Expected regular file');
  return readFile(file);
}

async function readJson(base, path, fallback) {
  try {
    return JSON.parse((await readLocal(base, path)).toString('utf8'));
  } catch (error) {
    if (error.code === 'ENOENT' && fallback !== undefined) return fallback;
    throw error;
  }
}

function asArray(value) {
  if (!Array.isArray(value)) throw new Error('Expected array');
  return value;
}

async function collection(base, key) {
  const data = await readJson(base, 'data/collections.json', {});
  return { [key]: asArray(data[key] ?? []) };
}

const text = value => typeof value === 'string' ? value.trim() : '';
const day = value => text(value).match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? '';

function asFeedItem(item, source) {
  const { id } = item;
  const briefDate = day(item.publishedAt) || day(item.briefDate);
  const date = day(item.originalDate) || day(item.date) || briefDate;
  const steps = item.steps ?? item.concept?.steps;
  const concept = { steps: Array.isArray(steps) ? steps.map(text).filter(Boolean) : [] };
  const guide = item.concept?.guide ?? item.guide;
  const fields = ['answer', 'question', 'example', 'finding', 'limit'].filter(key => text(guide?.[key]));
  if (fields.length) concept.guide = Object.fromEntries(fields.map(key => [key, text(guide[key])]));
  if (text(item.concept?.note)) concept.note = text(item.concept.note);
  const blog = source === 'vLLM';
  const url = blog ? (/^https:\/\/(?:blog\.)?vllm\.ai\//i.test(text(item.url)) ? item.url : '')
    : 'https://arxiv.org/abs/' + id;
  return {
    archiveOnly: true, id, title: text(item.title) || id, source: text(item.source) || source, date, briefDate, url, concept,
    category: text(item.category) || (blog ? 'runtime' : 'other'), summary: text(item.summary),
    automatic: item.automatic === true,
  };
}

async function feed(base) {
  const index = asArray(await readJson(base, 'data/index.json'));
  const technicalPosts = asArray(await readJson(base, 'data/technical-posts.json'));
  const days = asArray(await readJson(base, 'data/trending.json', []));
  const trendingDays = days.map(({ date, total, entries }) => ({
    date, total, entries: asArray(entries).map(({ id, rank, kind }) => ({ id, rank, kind })),
  }));
  const papers = await Promise.all(index.map(async ({ id }) => {
    if (typeof id !== 'string' || !/^\d{4}\.\d{4,5}$/.test(id)) throw new Error('Invalid paper ID');
    const paper = await readJson(base, 'data/papers/' + id + '.json');
    if (paper.id !== id) throw new Error('Mismatched paper ID');
    return asFeedItem(paper, 'Hugging Face Trending');
  }));
  for (const post of technicalPosts) {
    if (!text(post?.id).startsWith('vllm:')) throw new Error('Invalid technical post ID');
    papers.push(asFeedItem(post, 'vLLM'));
  }
  papers.sort((a, b) => (b.briefDate || b.date).localeCompare(a.briefDate || a.date));
  return { papers, trendingDays, update: null };
}

export function startPreview(base = root, port = 4173) {
  return createServer(async (req, res) => {
    const send = (code, type, body) => {
      res.writeHead(code, {
        'Content-Type': type,
        'Content-Length': Buffer.byteLength(body),
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(req.method === 'HEAD' ? undefined : body);
    };
    const json = value => send(200, 'application/json; charset=utf-8', JSON.stringify(value));
    if (!/^(?:127\.0\.0\.1|localhost)(?::\d+)?$/i.test(req.headers.host ?? '')) {
      return send(403, 'text/plain', 'Local preview only');
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.setHeader('Allow', 'GET, HEAD');
      return send(405, 'text/plain', 'Read-only preview');
    }
    const path = req.url.split('?')[0];
    try {
      if (path === '/api/english') return json(await readJson(base, 'data/english.json', {}));
      if (path === '/archive-files/PretendardVariable.woff2') {
        return send(200, 'font/woff2', await readLocal(base, 'site' + path));
      }
      if (path === '/api/feed') return json(await feed(base));
      if (path === '/api/history') return json(await collection(base, 'tracks'));
      if (path === '/api/archive') return json(await collection(base, 'archives'));
      if (path === '/' || path === '/index.html' || /^\/paper\/(?:[\w.:-]|%[\da-f]{2})+\/?$/i.test(path)) {
        return send(200, 'text/html; charset=utf-8', await readLocal(base, 'site/index.html'));
      }
      if (/^\/archive-files\/[\w-][\w.-]*\.webp$/.test(path)) {
        return send(200, 'image/webp', await readLocal(base, 'site' + path));
      }
    } catch {
      if (path.startsWith('/api/')) return send(500, 'text/plain', 'Check local feed data');
    }
    send(404, 'text/plain', 'Not found');
  }).listen(port, host);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = startPreview(root, Number(process.env.PORT ?? 4173));
  server.on('listening', () => console.log('http://' + host + ':' + server.address().port + '/'));
}
