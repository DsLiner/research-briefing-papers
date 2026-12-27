// Track the exact text used for each bilingual review. Run from the repository root.
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ledger = 'data/translation-checks.json';
const fields = ['question', 'answer', 'example', 'finding', 'limit'];
const read = path => JSON.parse(readFileSync(path, 'utf8'));
const validID = id => /^(?:\d{4}\.\d{4,5}|vllm:\d{4}-\d\d-\d\d-[a-z0-9-]+)$/.test(id);
const guide = entry => fields.map(key => entry?.[key]);

export function translationKey(source, english) {
  const pair = [source.id, source.title, source.category, source.summary,
    guide(source.guide), source.steps, guide(english), english.steps];
  return createHash('sha256').update(JSON.stringify(pair)).digest('hex');
}

export function completeEnglish(entry) {
  return Array.isArray(entry?.steps) && entry.steps.length === 3 &&
    Object.keys(entry).length === fields.length + 1 &&
    [...guide(entry), ...entry.steps].every(s =>
      typeof s === 'string' && s.trim() && !/[가-힣]|:\/\/|<\/?[a-z][^>]*>/i.test(s));
}

export function checkTranslations(reviewed = []) {
  if (!lstatSync('data').isDirectory() || !lstatSync('data/papers').isDirectory() ||
      (existsSync(ledger) && !lstatSync(ledger).isFile())) throw Error('Invalid translation input');
  const before = existsSync(ledger) ? read(ledger) : {};
  const english = read('data/english.json');
  const sources = new Map();
  function add(row) {
    if (!validID(row.id) || sources.has(row.id)) throw Error('Invalid or duplicate publication ID');
    sources.set(row.id, row);
  }
  for (const file of readdirSync('data/papers')) {
    const paper = read('data/papers/' + file);
    if (file !== paper.id + '.json') throw Error('Unexpected paper file');
    add(paper);
  }
  for (const post of read('data/technical-posts.json')) add(post);
  const checks = new Map(Object.entries(before));
  const ids = [...sources.keys()].sort();
  const extra = [...new Set([...checks.keys(), ...Object.keys(english)])].filter(id => !sources.has(id));
  if (extra.length) throw Error('Unmatched translation or check. Verify the publication list before making changes.');
  if (reviewed.some(id => !sources.has(id) || !completeEnglish(english[id]))) {
    throw Error('Each reviewed ID needs a published source and a complete translation');
  }
  for (const id of reviewed) checks.set(id, translationKey(sources.get(id), english[id]));
  const missing = [], needsReview = [];
  for (const id of ids) {
    if (!completeEnglish(english[id])) missing.push(id);
    else if (checks.get(id) !== translationKey(sources.get(id), english[id])) needsReview.push(id);
  }
  if (reviewed.length) {
    const entries = ids.filter(id => checks.has(id)).map(id => [id, checks.get(id)]);
    writeFileSync(ledger, JSON.stringify(Object.fromEntries(entries), null, 2) + '\n');
  }
  return { total: ids.length, missing, needsReview };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [, , flag, ...reviewed] = process.argv;
    if (flag !== undefined && (flag !== '--reviewed' || !reviewed.length)) {
      throw Error('Usage: node scripts/check-translations.mjs [--reviewed ID ...]');
    }
    const result = checkTranslations(reviewed);
    console.log(JSON.stringify(result));
    if (result.missing.length || result.needsReview.length) process.exitCode = 1;
  } catch (error) {
    console.error(error instanceof SyntaxError ? 'Invalid JSON' : error.message);
    process.exitCode = 1;
  }
}
