import {mkdir,copyFile,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
const assets=['index.html','styles.css','app.js','core.js','content.js','tactics.js','life.js','strategy.js','joseki-expanded.js','joseki-archive.js','archive-learning.js','archive-ui.js','curriculum.js','learning.js','manifest.webmanifest','icon-192.png','icon-512.png','apple-touch-icon.png'];
await rm('dist',{recursive:true,force:true});
await mkdir('dist',{recursive:true});
const hash=createHash('sha256');
for(const name of assets){const data=await readFile(name);hash.update(data);await copyFile(name,`dist/${name}`);}
const version=hash.digest('hex').slice(0,12);
const sw=`const CACHE='go-academy-${version}';
const ASSETS=${JSON.stringify(['./',...assets.map(n=>'./'+n)])};
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('go-academy-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==self.location.origin)return;e.respondWith(fetch(e.request).then(r=>{if(r.ok){const copy=r.clone();caches.open(CACHE).then(c=>c.put(e.request,copy))}return r}).catch(()=>caches.match(e.request).then(r=>r||Promise.reject(new Error('Offline resource unavailable')))))});
`;
await writeFile('dist/sw.js',sw);
console.log(`Built ${assets.length+1} production assets; cache ${version}`);
