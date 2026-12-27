import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { once } from 'node:events';
import { Script, runInNewContext } from 'node:vm';
import { startPreview } from '../scripts/preview.mjs';
import { snapshotHTML } from '../scripts/snapshot.mjs';

const html = await readFile(new URL('../site/index.html',import.meta.url),'utf8');
const client = html.split('<script>')[1].split('</script>')[0];
const pre = client.slice(client.indexOf('const requestedLanguage'),client.indexOf('function setupLanguage()'));
function reader(href, saved = 'ko', embedded = false) {
  const env = { URL, location:new URL(href), localStorage:{getItem:()=>saved},
    document: {getElementById: () => embedded ? {textContent:'{}'} : null} };
  return runInNewContext(pre + '\n({language, uiText, localizePaper, localLink, paperId, collectionText, hostedFigureLink})',env);
}

test('language preferences, deep links, and routing retain the same IDs', () => {
  const en = reader('https://example.test/paper/2508.03680?lang=en');
  assert.equal(en.language,'en');
  assert.equal(en.uiText('논문 검색'),'Search papers');
  assert.equal(en.paperId(),'2508.03680');
  assert.equal(en.localLink('/?scope=trending#history'),'https://example.test/?scope=trending&lang=en#history');
  assert.equal(reader('https://example.test/?lang=ko','en').uiText('논문 검색'),'논문 검색');
  assert.equal(reader('https://example.test/?lang=unknown','en').language,'en');
  assert.equal(reader('https://example.test/').language,'ko');
  const preview = reader('https://example.test/demo/?paper=2508.03680&lang=en','ko',true);
  assert.equal(preview.paperId(),en.paperId());
  assert.equal(preview.localLink('/paper/2508.03680'),'https://example.test/demo/?lang=en&paper=2508.03680');
  const p = {id:'new',summary:'original',concept:{steps:[]}};
  assert.equal(en.localizePaper(p,{}).untranslated,true);
  assert.equal(reader('https://example.test/').localizePaper(p,{}),p);
});

test('incomplete translations fall back and original illustrations survive language changes', () => {
  const en = reader('https://example.test/?lang=en');
  const ko = reader('https://example.test/?lang=ko');
  const mainFigure = {src:'illustration.png', caption:'Original caption', companion:{title:'Related result'}};
  const paper = {id:'2508.03680', summary:'해설', concept:{mainFigure, steps:['가','나','다']}};
  const entry = {question:'Why?', answer:'Answer', finding:'Result', example:'Example', limit:'Limit', steps:['a','b','c']};
  for (const bad of [{steps:[]}, {steps:['a','b',' ']}, {example:''}, {limit:undefined}]) {
    const result = en.localizePaper(paper,{[paper.id]:{...entry,...bad}});
    assert.equal(result.untranslated,true);
    assert.equal(result.concept.mainFigure,mainFigure);
  }
  for (const fig of [mainFigure, {drawingSrc:'/study-figure/2508.03680.svg', status:'reconstructed'}]) {
    const source = {...paper,concept:{...paper.concept,mainFigure:fig}};
    const result = en.localizePaper(source,{[paper.id]:entry});
    assert.equal(result.concept.mainFigure,fig);
    assert.equal(en.hostedFigureLink(result),'');
    assert.equal(ko.localizePaper(source,{}),source);
  }
  const local = {archiveOnly:true,id:paper.id};
  for (const view of [en,ko]) {
    assert.equal(view.hostedFigureLink(local),
      'https://research-briefing-papers.dsliner.chatgpt.site/paper/2508.03680?lang='+view.language+'#figure-guide');
    assert.equal(view.hostedFigureLink({...local,id:'../outside'}),'');
    assert.equal(view.hostedFigureLink({...local,archiveOnly:false}),'');
  }
});

test('English records, tracks, font and snapshot are readable without changing the Korean feed',async t=>{
  const server=startPreview(undefined,0);
  t.after(()=>{server.close();server.closeAllConnections()});
  await once(server,'listening');
  const base='http://127.0.0.1:'+server.address().port;
  const get=async path=>{const r=await fetch(base+path);assert.equal(r.status,200,path);return r};
  const font=await get('/archive-files/PretendardVariable.woff2');
  assert.equal(font.headers.get('content-type'),'font/woff2');
  assert.equal(Buffer.from(await font.arrayBuffer()).toString('ascii',0,4),'wOF2');
  const en=reader(base+'/?lang=en');
  const feed=await (await get('/api/feed')).json();
  const translations=await (await get('/api/english')).json();
  assert.ok(feed.papers.length);
  for(const item of feed.papers){
    const p=en.localizePaper(item,translations);
    assert.equal(p.id,item.id);
    assert.ok(en.hostedFigureLink(p).includes(encodeURIComponent(p.id)),p.id);
    assert.equal(p.url,item.url);
    assert.ok(!p.untranslated,p.id);
    assert.equal(p.concept.steps.length,3,p.id);
    for(const s of [...p.concept.steps,...['question','answer','example','finding','limit'].map(k=>p.concept.guide[k])]){
      assert.ok(typeof s==='string' && s.trim() && !/[가-힣]/.test(s),p.id);
    }
    assert.notEqual(item.concept.guide.question,p.concept.guide.question);
  }
  for(const section of ['history','archive']){
    const enSection=en.collectionText(await (await get('/api/'+section)).json());
    assert.doesNotMatch(JSON.stringify(enSection),/[가-힣]/);
  }
  const unsafe='</script><script>alert(1)</script>';
  const copy=snapshotHTML(html,{test:unsafe});
  assert.ok(!copy.includes(unsafe));
  assert.equal(JSON.parse(copy.match(/<script id="briefing-snapshot" type="application\/json">([\s\S]*?)<\/script>/)[1]).test,unsafe);
  assert.equal((copy.match(/<script>/g)||[]).length,2);
  for(const match of copy.matchAll(/<script>([\s\S]*?)<\/script>/g)) new Script(match[1]);
  t.diagnostic(feed.papers.length+' bilingual entries');
});
