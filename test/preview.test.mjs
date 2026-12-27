import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startPreview } from '../scripts/preview.mjs';

const paper = {
  id: '2610.00042', title: 'Sample', category: 'agents', summary: '로컬 테스트',
  url: 'https://arxiv.org/abs/2610.00042', steps: ['A', 'B', 'C'], publishedAt: '2026-10-12',
};
const post = {
  id: 'vllm:sample', title: 'Fixture', url: 'https://blog.vllm.ai/post',
  category: 'runtime', summary: 'Fixture post', originalDate: '2026-08-02', publishedAt: '2026-09-15',
  concept: { steps: ['i', 'ii', 'iii'], guide: { question: 'Question?', answer: 'Answer.' } },
};

async function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'paper-preview-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const write = (file, data) => writeFileSync(join(dir, file),
    typeof data === 'string' ? data : JSON.stringify(data));
  mkdirSync(join(dir, 'site/archive-files'), { recursive: true });
  mkdirSync(join(dir, 'data/papers'), { recursive: true });
  write('site/index.html', '<h1>로컬</h1>');
  write('site/archive-files/fig-2.webp', 'webp fixture');
  write('site/archive-files/notes.txt', 'private');
  write('data/index.json', [{ id: paper.id, title: paper.title, category: paper.category, url: paper.url }]);
  write('data/papers/' + paper.id + '.json', paper);
  write('data/technical-posts.json', [post]);
  const server = startPreview(dir, 0);
  await once(server, 'listening');
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  const { address, port } = server.address();
  assert.equal(address, '127.0.0.1');
  const get = (path, options) => fetch('http://' + address + ':' + port + path, options);
  return { write, get };
}

test('serves the local SPA, WebP assets and read-only JSON', async t => {
  const { get } = await fixture(t);
  for (const route of ['/', '/index.html', '/paper/' + paper.id + '?view=detail',
    '/paper/vllm%3Asample', '/paper/arxiv:' + paper.id]) {
    assert.equal(await (await get(route)).text(), '<h1>로컬</h1>');
  }
  const img = await get('/archive-files/fig-2.webp');
  assert.equal(img.headers.get('content-type'), 'image/webp');
  assert.equal(await img.text(), 'webp fixture');
  const feed = await (await get('/api/feed?ts=123')).json();
  assert.equal(feed.papers[0].summary, paper.summary);
  assert.deepEqual(feed.papers[0].concept.steps, paper.steps);
  assert.equal(feed.papers[0].source, 'Hugging Face Trending');
  assert.equal(feed.papers[0].briefDate, paper.publishedAt);
  assert.equal(feed.papers[1].date, post.originalDate);
  assert.equal(feed.papers[1].source, 'vLLM');
  assert.deepEqual(feed.papers[1].concept, post.concept);
  assert.deepEqual(feed.trendingDays, []);
  assert.equal(feed.update, null);
  assert.deepEqual(await (await get('/api/archive')).json(), { archives: [] });
  assert.deepEqual(await (await get('/api/history')).json(), { tracks: [] });
  assert.equal(await (await get('/api/feed', { method: 'HEAD' })).text(), '');
});

test('returns rankings, guide and separate history and archive collections', async t => {
  const { get, write } = await fixture(t);
  const guide = { question: 'What?', answer: 'Answer.', example: 'Example.', finding: 'Result.', limit: 'Caveat.' };
  const entry = { id: paper.id, rank: 5, kind: 'new' };
  const day = { date: paper.publishedAt, total: 15, entries: [entry] };
  const tracks = [{ id: 'track', title: 'Track' }];
  const archives = [{ id: 'archive', title: 'Archive' }];
  write('data/papers/' + paper.id + '.json', { ...paper, guide, source: 'Test source' });
  write('data/trending.json', [{ ...day, extra: 1, entries: [{ ...entry, extra: 2 }] }]);
  write('data/collections.json', { tracks, archives, extra: 3 });
  const feed = await (await get('/api/feed')).json();
  assert.deepEqual(feed.trendingDays, [day]);
  assert.deepEqual(feed.papers[0].concept.guide, guide);
  assert.equal(feed.papers[0].source, 'Test source');
  assert.deepEqual(await (await get('/api/history')).json(), { tracks });
  assert.deepEqual(await (await get('/api/archive')).json(), { archives });
});

test('missing optional fields yield safe strings, empty steps and no unverified links', async t => {
  const { get, write } = await fixture(t);
  write('data/papers/' + paper.id + '.json', { id: paper.id, concept: { guide: { internal: true } } });
  write('data/technical-posts.json', [{ id: post.id, url: 'https://example.invalid/', steps: 1 }]);
  const { papers } = await (await get('/api/feed')).json();
  assert.equal(papers[0].title, paper.id);
  assert.equal(papers[0].date, '');
  assert.equal(papers[0].url, paper.url);
  assert.deepEqual(papers[0].concept, { steps: [] });
  assert.equal(papers[1].url, '');
  assert.deepEqual(papers[1].concept.steps, []);
});

test('blocks writes, nonpublic paths and unsafe data references', async t => {
  const { get, write } = await fixture(t);
  assert.equal((await get('/api/refresh', { method: 'POST' })).status, 405);
  for (const path of ['/data/index.json', '/.git/config', '/api/candidates', '/site/index.html',
    '/archive-files/notes.txt', '/archive-files/..%2fnotes.webp', '/archive-files/missing.webp']) {
    assert.equal((await get(path)).status, 404, path);
  }
  write('data/index.json', [{ id: '../technical-posts' }]);
  const error = await get('/api/feed');
  assert.equal(error.status, 500);
  assert.equal(await error.text(), 'Check local feed data');
});
