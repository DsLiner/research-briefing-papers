import { once } from 'node:events';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { startPreview } from './preview.mjs';
import { snapshotHTML } from './snapshot.mjs';

if (!process.argv[2]) throw new Error('Specify an output directory');
const destination=resolve(process.argv[2]);
const dir=join(destination,'archive-files');
const server=startPreview(undefined,0);
try {
  await once(server,'listening');
  const base='http://127.0.0.1:'+server.address().port;
  const endpoints={};
  for (const path of ['/api/feed','/api/english','/api/archive','/api/history']) {
    const response=await fetch(base+path);
    if (!response.ok) throw new Error('Check '+path);
    endpoints[path]=await response.json();
  }
  const template=await readFile(new URL('../site/index.html',import.meta.url),'utf8');
  const html=snapshotHTML(template,endpoints);
  await mkdir(dir,{recursive:true});
  for(const asset of ['editor.webp','topics.webp','topics-extra.webp','PretendardVariable.woff2','pretendard-OFL.txt']){
    await copyFile(new URL('../site/archive-files/'+asset,import.meta.url), join(dir,asset));
  }
  await writeFile(join(destination,'index.html'),html);
} finally {
  server.close();
  server.closeAllConnections();
}
