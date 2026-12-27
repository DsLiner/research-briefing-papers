// Run from the repository root. Only pass verified publications on stdin.
// --feed accepts the live publication response, never the candidates endpoint.
// --feed --report adds sorted IDs and ranking dates, never the submitted text.
import { readFileSync, writeFileSync, readdirSync, mkdirSync, lstatSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';

const categories = new Set(['agents', 'rag', 'runtime', 'benchmark', 'rl', 'evolution', 'other']);
const unsafe = [
  /[^\S ]|[\p{Cc}\p{Cs}\u202a-\u202e\u2066-\u2069\ufffd]/u,
  /:\/\/|\/\/|\\|www\.|\b(?:https?|javascript|vbscript|file|mailto|ftp):|\bdata:\S|<[!/]|<[a-z][\w-]*(?:\s[^<>]*)?>|[\w.+-]+@[\w.-]+\.[a-z]+/i,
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

function isDay(value) {
  return typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}

function normalize(paper, blog = false) {
  const slug = blog ? /^vllm:(\d{4}-\d{2}-\d{2}-[a-z0-9-]+)$/.exec(paper?.id)?.[1] : null;
  check(blog ? slug && isDay(slug.slice(0, 10)) : paper && typeof paper.id === 'string' &&
    /^\d{2}(?:0[1-9]|1[0-2])\.\d{4,5}(?:v[1-9]\d*)?$/.test(paper.id), 'Invalid publication ID');
  const id = blog ? paper.id : paper.id.split('v')[0];
  const month = Number(id.slice(0, 4));
  check(blog || month >= 704 && Number(id.slice(5)) > 0 && id.length === (month < 1501 ? 9 : 10),
    'Invalid modern arXiv ID');
  const { category, publishedAt, steps, originalDate, source, guide } = paper;
  check(categories.has(category), 'Invalid category');
  const url = blog ? 'https://vllm.ai/blog/' + slug : 'https://arxiv.org/abs/' + id;
  if (blog) check(url === paper.url, 'Unverified blog URL');
  const result = { id, title: clean(paper.title, 600), category, url };
  if (source !== undefined) {
    check(blog ? source === 'vLLM 공식 블로그' : ['arXiv', 'Hugging Face Trending'].includes(source),
      'Unexpected source');
    result.source = source;
  }
  if (originalDate !== undefined) {
    check(isDay(originalDate), 'Invalid originalDate');
    result.originalDate = originalDate;
  }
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
  if (guide !== undefined) {
    const keys = ['question', 'answer', 'example', 'finding', 'limit'];
    result.guide = Object.fromEntries(keys.map(key => [key, clean(guide?.[key], 3000)]));
  }
  return result;
}

function indexOf(papers) {
  const rank = id => Number(id.slice(0, 4)) * 100000 + Number(id.slice(5));
  return [...papers.values()].sort((a, b) => rank(b.id) - rank(a.id) || b.id.localeCompare(a.id))
    .map(({ summary, steps, guide, ...entry }) => entry);
}

const stat = path => lstatSync(path, { throwIfNoEntry: false });
const read = path => JSON.parse(readFileSync(path, 'utf8'));
const encode = value => JSON.stringify(value, null, 2) + '\n';
const indexPath = 'data/index.json';
const directory = 'data/papers';
const pathFor = id => directory + '/' + id + '.json';

function ranking(day, published) {
  check(isDay(day.date) && Number.isInteger(day.total) && day.total >= 0 &&
    Array.isArray(day.entries), 'Invalid ranking');
  const ranks = new Set(), ids = new Set();
  const entries = day.entries.filter(e => published.has(e.id)).map(({ id, rank, kind }) => {
    check(Number.isInteger(rank) && rank > 0 && rank <= day.total && !ranks.has(rank) &&
      !ids.has(id) && ['new', 'continuing', 'returning', 'older'].includes(kind), 'Invalid ranking entry');
    ranks.add(rank);
    ids.add(id);
    return { id, rank, kind };
  });
  return { date: day.date, total: day.total, entries: entries.sort((a, b) => a.rank - b.rank) };
}

function main() {
  const withReport = process.argv.length === 4 && process.argv[3] === '--report';
  const feedMode = process.argv[2] === '--feed' && (process.argv.length === 3 || withReport);
  check(process.argv.length === 2 || feedMode, 'Pass a JSON array or --feed [--report] and a JSON object on stdin');
  const input = read(0);
  const rows = feedMode ? input.papers : input;
  check(Array.isArray(rows), 'Expected a JSON array');
  const incoming = rows.filter(p => !feedMode || p.reviewed === true).map(p => {
    if (!feedMode) return normalize(p);
    check(p.concept?.guide && Array.isArray(p.concept.steps), 'Missing reviewed guide or steps');
    return normalize({
      id: p.id, title: p.title, summary: p.summary, category: p.category,
      source: p.source, url: p.url, originalDate: p.date, publishedAt: p.briefDate || p.date,
      guide: p.concept?.guide, steps: p.concept?.steps,
    }, p.id?.startsWith('vllm:'));
  });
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

  const blogFile = 'data/technical-posts.json', daysFile = 'data/trending.json';
  for (const file of [blogFile, daysFile]) check(!stat(file) || stat(file).isFile(), 'Invalid data file');
  const posts = new Map(), days = new Map();
  for (const post of stat(blogFile) ? read(blogFile) : []) {
    check(!posts.has(post.id) && isDeepStrictEqual(post, normalize(post, true)), 'Invalid technical post');
    posts.set(post.id, post);
  }
  const changes = [];
  const report = withReport ? { added: [], updated: [], rankingDates: [], skippedRankingDates: [] } : null;
  for (const item of incoming) {
    const blog = item.id.startsWith('vllm:');
    const records = blog ? posts : papers;
    const prior = records.get(item.id);
    const next = normalize({ ...prior, ...item }, blog);
    if (!isDeepStrictEqual(next, prior)) {
      if (!blog) changes.push(next);
      if (report) (prior ? report.updated : report.added).push(next.id);
    }
    records.set(next.id, next);
  }
  const published = new Set([...papers.keys(), ...posts.keys()]);
  for (const day of stat(daysFile) ? read(daysFile) : []) {
    check(!days.has(day.date) && isDeepStrictEqual(day, ranking(day, published)), 'Invalid published ranking');
    days.set(day.date, day);
  }
  if (feedMode) {
    const seen = new Set();
    for (const day of input.trendingDays ?? []) {
      const next = ranking(day, published);
      check(!seen.has(day.date), 'Duplicate ranking date');
      seen.add(day.date);
      const old = days.get(day.date);
      if (old && next.entries.length < old.entries.length) {
        report?.skippedRankingDates.push(day.date);
      } else if (!isDeepStrictEqual(next, old)) {
        days.set(day.date, next);
        report?.rankingDates.push(day.date);
      }
    }
  }
  mkdirSync(directory, { recursive: true });
  for (const paper of changes) writeFileSync(pathFor(paper.id), encode(paper));
  const index = encode(indexOf(papers));
  if (!existing || readFileSync(indexPath, 'utf8') !== index) writeFileSync(indexPath, index);
  if (feedMode) {
    const writeIfDifferent = (file, items) => {
      const body = encode(items);
      if (!stat(file) || readFileSync(file, 'utf8') !== body) writeFileSync(file, body);
    };
    writeIfDifferent(blogFile, [...posts.values()].sort((a,b) => b.id.localeCompare(a.id)));
    writeIfDifferent(daysFile, [...days.values()].sort((a,b) => b.date.localeCompare(a.date)));
  }
  if (report) for (const list of Object.values(report)) list.sort();
  console.log(JSON.stringify({ changed: changes.length, total: papers.size,
    ...(feedMode ? { posts: posts.size, days: days.size } : {}), ...(report ? { report } : {}) }));
}

try {
  main();
} catch (error) {
  // Never echo input, including malformed JSON intercepted by the parser.
  console.error(error instanceof SyntaxError ? 'Invalid JSON' : error.message);
  process.exitCode = 1;
}
