// Run from the repository root. Only pass verified publications on stdin.
import { readFileSync, writeFileSync, readdirSync, mkdirSync, lstatSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';

const categories = new Set(['agents', 'rag', 'runtime', 'benchmark', 'rl', 'evolution', 'other']);
const unsafe = [
  /[^\S ]|[\p{Cc}\p{Cs}\u202a-\u202e\u2066-\u2069\ufffd]/u,
  /:\/\/|\/\/|\\|www\.|\b(?:https?|javascript|vbscript|file|mailto|ftp):|\bdata:\S|<[/!a-z]|[\w.+-]+@[\w.-]+\.[a-z]+/i,
  /(?:\b(?:token|password|passwd|secret|api[-_ ]?key|access[-_ ]?key|authorization|cookie)\s*[:=]|\bbearer\s+\S+|-----BEGIN .*KEY)/i,
  /(?:gh[pousr]_|github_pat_|sk-|xox[baprs]-|AKIA|ASIA)[\w-]{12,}|eyJ[\w-]+\.[\w-]+\.[\w-]+|[a-z0-9_-]{48,}/i,
];

function check(ok, message) {
  if (!ok) throw new Error(message);
}

function clean(value, max) {
  check(typeof value === 'string' && value.trim() && value.length <= max &&
    !unsafe.some(re => re.test(value)), 'Missing, oversized or unsafe public text');
  return value.trim();
}

function normalize(paper) {
  check(paper && typeof paper.id === 'string' &&
    /^\d{2}(?:0[1-9]|1[0-2])\.\d{4,5}(?:v[1-9]\d*)?$/.test(paper.id), 'Invalid arXiv ID');
  const id = paper.id.split('v')[0];
  const month = Number(id.slice(0, 4));
  check(month >= 704 && Number(id.slice(5)) > 0 && id.length === (month < 1501 ? 9 : 10),
    'Invalid modern arXiv ID');
  const { category, publishedAt, steps } = paper;
  check(categories.has(category), 'Invalid category');
  const result = { id, title: clean(paper.title, 600), category, url: 'https://arxiv.org/abs/' + id };
  if (publishedAt !== undefined) {
    check(typeof publishedAt === 'string' &&
      /^\d{4}-\d\d-\d\d(?:T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,9})?Z)?$/.test(publishedAt) &&
      Number.isFinite(Date.parse(publishedAt)) &&
      new Date(publishedAt).toISOString().slice(0, 10) === publishedAt.slice(0, 10), 'Invalid publishedAt');
    result.publishedAt = publishedAt;
  }
  result.summary = clean(paper.summary, 6000);
  if (steps !== undefined) {
    check(Array.isArray(steps) && steps.length === 3, 'Expected three steps');
    result.steps = steps.map(step => clean(step, 1500));
  }
  return result;
}

function indexOf(papers) {
  const rank = id => Number(id.slice(0, 4)) * 100000 + Number(id.slice(5));
  return [...papers.values()].sort((a, b) => rank(b.id) - rank(a.id) || b.id.localeCompare(a.id))
    .map(({ summary, steps, ...entry }) => entry);
}

const stat = path => lstatSync(path, { throwIfNoEntry: false });
const read = path => JSON.parse(readFileSync(path, 'utf8'));
const encode = value => JSON.stringify(value, null, 2) + '\n';
const indexPath = 'data/index.json';
const directory = 'data/papers';
const pathFor = id => directory + '/' + id + '.json';

function main() {
  check(process.argv.length === 2, 'Pass a JSON array on stdin only');
  const input = read(0);
  check(Array.isArray(input), 'Expected a JSON array');
  const incoming = input.map(normalize);
  check(new Set(incoming.map(p => p.id)).size === incoming.length, 'Duplicate arXiv ID');
  const papers = new Map();
  for (const dir of ['data', directory]) {
    check(!stat(dir) || stat(dir).isDirectory(), 'Invalid data directory');
  }
  for (const file of stat(directory) ? readdirSync(directory) : []) {
    const path = directory + '/' + file;
    check(stat(path)?.isFile(), 'Unexpected entry in papers');
    const raw = read(path);
    const paper = normalize(raw);
    check(path === pathFor(paper.id) && isDeepStrictEqual(raw, paper), 'Incompatible paper record');
    papers.set(paper.id, paper);
  }
  const existing = stat(indexPath);
  check(existing ? existing.isFile() && isDeepStrictEqual(read(indexPath), indexOf(papers)) :
    !papers.size, 'Missing or incompatible index');

  const changes = [];
  for (const item of incoming) {
    const prior = papers.get(item.id);
    const next = normalize({ ...prior, ...item });
    if (!isDeepStrictEqual(next, prior)) changes.push(next);
    papers.set(next.id, next);
  }
  mkdirSync(directory, { recursive: true });
  for (const paper of changes) writeFileSync(pathFor(paper.id), encode(paper));
  const index = encode(indexOf(papers));
  if (!existing || readFileSync(indexPath, 'utf8') !== index) writeFileSync(indexPath, index);
  console.log(JSON.stringify({ changed: changes.length, total: papers.size }));
}

try {
  main();
} catch (error) {
  // Never echo input, including malformed JSON intercepted by the parser.
  console.error(error instanceof SyntaxError ? 'Invalid JSON' : error.message);
  process.exitCode = 1;
}
