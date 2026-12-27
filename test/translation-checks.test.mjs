import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkTranslations, completeEnglish, translationKey } from '../scripts/check-translations.mjs';

test('the bilingual review matches the current public text for every paper and post', () => {
  const { total, missing, needsReview } = checkTranslations();
  assert.ok(total > 0);
  assert.deepEqual(missing, [], 'Complete the missing English entries');
  assert.deepEqual(needsReview, [], 'Compare the edited pair and record its review with --reviewed ID');
});

test('same-ID corrections in either language invalidate the previous review', () => {
  const source = JSON.parse(readFileSync('data/technical-posts.json', 'utf8'))[0];
  const entry = JSON.parse(readFileSync('data/english.json', 'utf8'))[source.id];
  const key = translationKey(source, entry);
  for (const patch of [{summary:'Correction'}, {guide:{...source.guide,finding:'Correction'}},
    {steps:['a','b','c']}, {title:'New title'}, {category:'updated'}]) {
    assert.notEqual(translationKey({...source,...patch},entry),key);
  }
  assert.notEqual(translationKey(source,{...entry,limit:'Correction'}),key);
  assert.equal(translationKey({...source,publishedAt:'2026-01-01'},entry),key);
  for (const patch of [{steps:[]},{limit:' '},{privateNote:'omit'},{example:'한국어'}]) {
    assert.equal(completeEnglish({...entry,...patch}),false);
  }
});
