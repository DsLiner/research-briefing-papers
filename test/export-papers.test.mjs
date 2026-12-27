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
  const run = (input, expected = 0) => {
    const result = spawnSync(process.execPath, [script], {
      cwd, encoding: 'utf8', input: typeof input === 'string' ? input : JSON.stringify(input),
    });
    assert.equal(result.status, expected, result.stderr);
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
