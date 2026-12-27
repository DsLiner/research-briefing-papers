import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const script = fileURLToPath(new URL('../scripts/export-papers.mjs', import.meta.url));
const sample = { id: '2610.00042', title: 'Sample', category: 'agents', summary: '검증한 내용입니다.' };
const index = 'data/index.json';
const path = 'data/papers/2610.00042.json';

function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'paper-export-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const read = file => readFileSync(join(cwd, file), 'utf8');
  const run = (input, expected = 0, ...args) => {
    const result = spawnSync(process.execPath, [script, ...args], {
      cwd, encoding: 'utf8', input: typeof input === 'string' ? input : JSON.stringify(input),
    });
    assert.equal(result.status, expected, result.stderr);
    if (expected) assert.equal(result.stdout, '');
    return expected ? result.stderr : JSON.parse(result.stdout);
  };
  return { cwd, read, run };
}

test('only public fields, deterministic order, partial updates and no-op reruns', t => {
  const { read, run } = fixture(t);
  const a = { ...sample, id: sample.id + 'v2', publishedAt: '2026-10-01', steps: ['a','b','c'],
    url: 'https://example.invalid', internal: 'private', author: 'omitted' };
  const b = { ...sample, id: '2611.00001', publishedAt: '2026-11-01T12:34:56Z' };
  assert.deepEqual(run([a, b]), { changed: 2, total: 2 });
  const original = read(index);
  const old = read(path);
  assert.deepEqual(JSON.parse(old), { ...sample, steps: a.steps, publishedAt: a.publishedAt,
    url: 'https://arxiv.org/abs/' + sample.id });
  assert.deepEqual(JSON.parse(original).map(p => p.id), [b.id, sample.id]);
  assert.ok(!original.includes('summary') && !original.includes('steps'));
  assert.deepEqual(run([b, a]), { changed: 0, total: 2 });
  assert.equal(read(index), original);
  assert.deepEqual(run([{ ...b, summary: 'New' }]), { changed: 1, total: 2 });
  assert.equal(read(path), old);
  run([{ ...sample, title: 'Updated' }]);
  assert.deepEqual(JSON.parse(read(path)).steps, a.steps);
  assert.equal(JSON.parse(read(index))[1].title, 'Updated');
  assert.deepEqual(run([]), { changed: 0, total: 2 });
});

test('validate the entire input before changing files', t => {
  const { cwd, run } = fixture(t);
  for (const invalid of [
    { id: '../p' }, { id: '2613.99999' }, { id: '2612.00000' }, { id: '2403.1234' },
    { id: '0603.1234' }, { category: 'test' }, { title: '  ' },
    { steps: ['1'] }, { summary: 'https://example.invalid' }, { title: 'javascript:alert(1)' },
    { publishedAt: '2026-02-29' }, { summary: 'token=forbidden' }, { title: 'foo@example.invalid' },
  ]) run([sample, { ...sample, id: '2611.00002', ...invalid }], 1);
  run([sample, { ...sample, id: sample.id + 'v1' }], 1);
  run({ papers: [sample] }, 1);
  assert.ok(!run('invalid private string', 1).includes('private'));
  assert.equal(existsSync(join(cwd, 'data')), false);
});

test('never replace incompatible indexes or paper records', t => {
  const { cwd, run, read } = fixture(t);
  run([sample]);
  for (const file of [index, path]) {
    const old = read(file);
    writeFileSync(join(cwd, file), '{}');
    run([{ ...sample, title: 'Changed' }], 1);
    assert.equal(read(file), '{}');
    writeFileSync(join(cwd, file), old);
  }
});

test('feed mode excludes nonpublic records, chapter notes, images and unknown metadata', t => {
  const { run, read } = fixture(t);
  const guide = { question: '왜?', answer: '해설', example: '예시', finding: '결과', limit: 'E<H 조건' };
  const paper = { ...sample, reviewed: true, source: 'arXiv', date: '2026-10-03', briefDate: '2026-11-02',
    concept: { steps: ['1','2','3'], guide: { ...guide, extra: 'not for export' },
      mainFigure: { caption: 'not for export' } } };
  const blog = { ...paper, source: 'vLLM 공식 블로그', id: 'vllm:2026-11-01-example',
    url: 'https://vllm.ai/blog/2026-11-01-example', category: 'runtime' };
  const item = { rank: 1, kind: 'new', id: sample.id };
  const day = { date: paper.briefDate, total: 2, entries: [item, { ...item, rank: 2, id: '2610.99999' }] };
  const feed = { papers: [paper, blog, { ...paper, reviewed: false, id: '2610.99999' }], trendingDays: [day] };
  assert.deepEqual(run(feed, 0, '--feed'), { changed: 1, total: 1, posts: 1, days: 1 });
  const stored = JSON.parse(read(path));
  assert.deepEqual(stored.guide, guide);
  assert.equal(stored.originalDate, paper.date);
  assert.equal(stored.publishedAt, paper.briefDate);
  assert.ok(!read(path).includes('not for export'));
  assert.deepEqual(JSON.parse(read('data/trending.json'))[0].entries, [item]);
  assert.equal(JSON.parse(read('data/technical-posts.json'))[0].url, blog.url);
  assert.equal(run(feed, 0, '--feed').changed, 0);
  run({ papers: [{ ...blog, url: 'https://example.invalid/' }] }, 1, '--feed');
  run({ papers: [{ ...paper, concept: {} }] }, 1, '--feed');
  run({ papers: [], trendingDays: [{ ...day, entries: [item,item] }] }, 1, '--feed');
  run([{ ...sample, summary: '<b>invalid</b>' }], 1);
  assert.deepEqual(JSON.parse(read(path)), stored);
});

test('feed report lists only normalized public IDs and changed or skipped ranking dates', t => {
  const { run, read } = fixture(t);
  const report = feed => run(feed, 0, '--feed', '--report');
  const empty = { added: [], updated: [], rankingDates: [], skippedRankingDates: [] };
  const guide = { question: 'Why?', answer: 'Explanation', example: 'Example', finding: 'Result', limit: 'Limit' };
  const paper = { ...sample, id: sample.id + 'v2', reviewed: true, date: '2026-10-03',
    concept: { steps: ['A', 'B', 'C'], guide }, privateNote: 'Keep out of output' };
  const post = { ...paper, id: 'vllm:2026-11-01-example', url: 'https://vllm.ai/blog/2026-11-01-example' };
  const pending = { ...paper, reviewed: false, id: '2610.99999' };
  const item = { id: sample.id, rank: 1, kind: 'new' };
  const day = { date: '2026-11-02', total: 3, entries: [item, { ...item, id: pending.id, rank: 3 }] };
  const feed = { papers: [post, pending, paper], trendingDays: [day] };
  const totals = { changed: 0, total: 1, posts: 1, days: 1 };
  assert.deepEqual(report(feed), { ...totals, changed: 1,
    report: { ...empty, added: [sample.id, post.id], rankingDates: [day.date] } });
  assert.deepEqual(report(feed), { ...totals, report: empty });
  assert.deepEqual(run(feed, 0, '--feed'), totals);

  const revision = { ...paper, id: sample.id + 'v3', privateNote: 'Untracked metadata' };
  assert.deepEqual(report({ papers: [revision] }).report, empty);
  const corrected = { ...revision, concept: { ...paper.concept, guide: { ...guide, finding: 'Correction' } } };
  const revisedPost = { ...post, summary: 'Updated post' };
  const moved = { ...day, entries: [{ ...item, rank: 2 }] };
  const correction = { papers: [revisedPost, corrected], trendingDays: [moved] };
  assert.deepEqual(report(correction), { ...totals, changed: 1,
    report: { ...empty, updated: [sample.id, post.id], rankingDates: [day.date] } });
  assert.deepEqual(report(correction).report, empty);
  assert.deepEqual(report({ papers: [post] }), { ...totals, report: { ...empty, updated: [post.id] } });

  const partial = { papers: [], trendingDays: [{ ...moved, entries: [] }] };
  assert.deepEqual(report(partial), { ...totals, report: { ...empty, skippedRankingDates: [day.date] } });
  assert.deepEqual(JSON.parse(read('data/trending.json')), [moved]);
  assert.deepEqual(report({ papers: [], trendingDays: [day] }),
    { ...totals, report: { ...empty, rankingDates: [day.date] } });
  run(feed, 1, '--report');
  run(feed, 1, '--feed', '--report', '--other');
  run({ papers: [{ ...paper, summary: 'https://example.invalid' }] }, 1, '--feed', '--report');
});
