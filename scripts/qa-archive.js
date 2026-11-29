import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {archiveRecords,archiveMeta} from '../joseki-archive.js';
const browser=await chromium.launch({channel:'msedge',headless:true});
try{
 const page=await browser.newPage({viewport:{width:390,height:844}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(process.env.QA_URL||'http://localhost:4187');
 await page.locator('nav [data-action="nav:joseki"]').click();
 await page.locator('[data-action="collection:archive"]').click();
 await page.locator('#archive-search').waitFor();
 assert.match(await page.locator('.archive-meta').textContent(),new RegExp(String(archiveRecords.length)));
 assert.equal(await page.locator('.archive-card').count(),24);
 const ids=new Set();
 const pages=Math.ceil(archiveRecords.length/24);
 for(let n=1;n<=pages;n++){
  const actions=await page.locator('.archive-card').evaluateAll(cards=>cards.map(c=>c.dataset.action));
  for(const action of actions){const id=action.slice(5);assert.ok(!ids.has(id));ids.add(id)}
  if(n<pages)await page.locator(`[data-action="archive-page:${n+1}"]`).click();
 }
 assert.equal(ids.size,archiveRecords.length);
 console.log(`PASS all ${ids.size} archive cards reachable across ${pages} pages`);
 await page.locator('[data-action="archive-family:星位"]').click();
 assert.match(await page.locator('#archive-results [role="status"]').textContent(),new RegExp(String(archiveMeta.familyCounts['星位'])));
 await page.locator('[data-action="archive-family:all"]').click();
 await page.locator('[data-action="archive-length:长变化"]').click();
 assert.match(await page.locator('#archive-results [role="status"]').textContent(),new RegExp(String(archiveMeta.complexityCounts['长变化'])));
 await page.locator('[data-action="archive-length:all"]').click();
 await page.locator('#archive-search').fill('not-a-real-joseki-xyz');
 assert.equal(await page.locator('.archive-card').count(),0);
 await page.locator('#archive-search').fill('');
 await page.screenshot({path:'qa-archive-mobile.png'});
 const samples=[...new Map([
  ...['星位','小目','三三','高目','目外'].map(f=>archiveRecords.find(r=>r.family===f)),
  archiveRecords.find(r=>r.captureCount>0),
  archiveRecords.find(r=>r.sequence.some(([x,y])=>x<9||y>9)),
  archiveRecords.find(r=>r.complexity==='长变化'),
  archiveRecords.at(-1)
 ].map(r=>[r.id,r])).values()];
 for(const record of samples){
  await page.locator('#archive-search').fill(record.id);
  await page.locator(`[data-action="open:${record.id}"]`).click();
  const complete=page.locator('[data-action="complete"]');
  assert.equal(await complete.isDisabled(),true);
  for(const [x,y] of record.sequence)assert.equal(await page.locator(`#board [data-x="${x}"][data-y="${y}"]`).count(),1,'visible source coordinate');
  for(const move of record.sequence.slice(1))await page.locator('[data-action="next"]').click();
  assert.equal(await complete.isDisabled(),true,'watching is not recall');
  await page.locator('[data-action="mode"]').click();
  for(const [x,y] of record.sequence.slice(1))await page.locator(`#board [data-x="${x}"][data-y="${y}"]`).click();
  assert.equal(await complete.isEnabled(),true,record.id);
  await complete.click();
  assert.ok(await page.evaluate(id=>JSON.parse(localStorage.getItem('yimu-progress-v1')).completed.includes(id),record.id));
  await page.locator('nav [data-action="nav:joseki"]').click();
  await page.locator('[data-action="collection:archive"]').click();
 }
 console.log(`PASS ${samples.length} representative full replay and recall paths, including all families, captures and wide corner view`);
 const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('yimu-progress-v1')));
 await page.reload();
 assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('yimu-progress-v1'))),saved);
 await page.locator('nav [data-action="nav:joseki"]').click();await page.locator('[data-action="collection:archive"]').click();
 await page.locator('[data-action="archive-status:completed"]').click();
 assert.match(await page.locator('#archive-results [role="status"]').textContent(),new RegExp(String(samples.length)));
 await page.locator('[data-action="archive-status:all"]').click();
 for(const width of [360,390,768,1440]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)}
 await page.setViewportSize({width:1440,height:1000});await page.screenshot({path:'qa-archive-desktop.png'});
 await page.evaluate(async()=>{await navigator.serviceWorker.ready});
 await page.context().setOffline(true);await page.reload();
 await page.locator('nav [data-action="nav:joseki"]').click();await page.locator('[data-action="collection:archive"]').click();
 assert.equal(await page.locator('.archive-card').count(),24);
 await page.locator('#archive-search').fill(archiveRecords.at(-1).id);
 await page.locator(`[data-action="open:${archiveRecords.at(-1).id}"]`).click();
 await page.locator('#board').waitFor();
 assert.deepEqual(errors,[]);
 console.log('PASS archive persistence, filters, 360-1440px layouts and offline last-branch loading');
}finally{await browser.close()}
