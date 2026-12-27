import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';
import { startPreview } from '../scripts/preview.mjs';

test('the checked-in browser client and its public data are consistent', async t => {
  const server = startPreview(undefined, 0);
  t.after(() => { server.close(); server.closeAllConnections(); });
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  const request = async path => {
    const res = await fetch(base + path);
    assert.equal(res.status, 200, path);
    return res;
  };
  const html = await (await request('/')).text();
  const scripts = Array.from(html.matchAll(/<script>([\s\S]*?)<\/script>/g), m => m[1]);
  assert.ok(scripts.length);
  for (const js of scripts) new Script(js);
  assert.doesNotMatch(html, /appgprj_|sites-widget\.js|__NEXT_DATA__|account_id=/);
  const { papers, trendingDays } = await (await request('/api/feed')).json();
  const ids = new Set(papers.map(p => p.id));
  const load = async path => JSON.parse(await readFile(new URL('../data/' + path, import.meta.url)));
  assert.equal(ids.size, (await load('index.json')).length + (await load('technical-posts.json')).length);
  assert.equal(papers.length, ids.size);
  assert.ok(ids.size > 0);
  for (const p of papers) {
    assert.ok(p.title && p.date && p.summary && p.url, p.id);
    assert.equal(p.concept.steps.length, 3, p.id);
    for (const k of ['question','answer','example','finding','limit']) assert.ok(p.concept.guide?.[k], p.id);
  }
  for (const d of trendingDays) {
    for (const e of d.entries) assert.ok(ids.has(e.id), e.id);
  }
  assert.equal(await (await request('/paper/' + encodeURIComponent(papers[0].id))).text(), html);
  for (const name of ['editor','topics','topics-extra']) {
    const res = await request('/archive-files/' + name + '.webp');
    assert.equal(Buffer.from(await res.arrayBuffer()).toString('ascii', 8, 12), 'WEBP');
  }
  const { tracks } = await (await request('/api/history')).json();
  const { archives } = await (await request('/api/archive')).json();
  assert.ok(tracks.length && archives.length);
  t.diagnostic(`${ids.size} briefings, ${trendingDays.length} days of rankings, ${tracks.length} tracks`);
});
