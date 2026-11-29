import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {archiveRecords} from '../joseki-archive.js';
const record=archiveRecords.find(r=>r.sequence.slice(0,-1).some(p=>p[0]===r.sequence.at(-1)[0]&&p[1]===r.sequence.at(-1)[1]));
const browser=await chromium.launch({channel:'msedge',headless:true});
try{
 const page=await browser.newPage({viewport:{width:390,height:844}});
 await page.goto(process.env.QA_URL||'http://localhost:4187');
 await page.locator('nav [data-action="nav:joseki"]').click();await page.locator('[data-action="collection:archive"]').click();
 await page.locator('#archive-search').fill(record.id);await page.locator(`[data-action="open:${record.id}"]`).click();
 const first=page.locator('#board .point').first();const x=Number(await first.getAttribute('data-x'));
 await first.focus();await page.keyboard.press('ArrowRight');
 assert.equal(await page.evaluate(()=>Number(document.activeElement.dataset.x)),x+1);
 for(const move of record.sequence.slice(1))await page.locator('[data-action="next"]').click();
 const numbers=await page.locator('#board .stone text').allTextContents();
 assert.ok(numbers.includes(String(record.sequence.length-1)),'reoccupied point must show latest move number');
 await page.locator('[data-action="mode"]').click();await page.locator('#board .point').first().click();
 assert.match(await page.locator('.feedback').textContent(),/不是本变化/);
 assert.ok(await page.evaluate(id=>JSON.parse(localStorage.getItem('yimu-progress-v1')).review.includes(id),record.id));
 await page.locator('[data-action="hint"]').click();
 for(const [a,b] of record.sequence.slice(1))await page.locator(`#board [data-x="${a}"][data-y="${b}"]`).click();
 assert.equal(await page.locator('[data-action="complete"]').isEnabled(),true);
 assert.doesNotMatch(await page.locator('#mobile-task').textContent(),/理解检查/);
 await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:'qa-archive-detail-mobile.png'});
 await page.setViewportSize({width:1440,height:1000});await page.screenshot({path:'qa-archive-detail-desktop.png'});
 console.log('PASS recapture numbering, original-coordinate keyboard navigation, wrong-move review, hints and full recall');
}finally{await browser.close()}
