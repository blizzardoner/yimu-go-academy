import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {lessons,joseki} from '../content.js';
import {chapterSummary,filterLessons} from '../curriculum.js';
const browser=await chromium.launch({channel:'msedge',headless:true});
try{
 const page=await browser.newPage({viewport:{width:390,height:844}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(process.env.QA_URL||'http://localhost:4187');
 await page.locator('nav [data-action="nav:learn"]').click();
 await page.locator('#catalog-search').waitFor();
 assert.equal(await page.locator('.chapter-block').count(),chapterSummary(lessons).length);
 assert.equal(await page.locator('.lesson-card').count(),lessons.length);
 const firstChapter=chapterSummary(lessons)[0];
 await page.locator('[data-action="section:'+firstChapter.name+'"]').click();
 assert.equal(await page.locator('.lesson-card').count(),firstChapter.total);
 await page.locator('[data-action="section:all"]').click();
 await page.locator('#catalog-search').fill('三三');
 assert.equal(await page.locator('.lesson-card').count(),filterLessons(lessons,{query:'三三'}).length);
 assert.equal(await page.locator('#catalog-search').inputValue(),'三三');
 await page.locator('#catalog-search').fill('不存在的课程词');
 assert.equal(await page.locator('.lesson-card').count(),0);
 assert.match(await page.locator('#catalog-results').textContent(),/没有匹配/);
 await page.locator('#catalog-search').fill('');
 await page.locator('[data-action="status:completed"]').click();
 assert.equal(await page.locator('.lesson-card').count(),0);
 await page.locator('[data-action="status:all"]').click();
 assert.equal(await page.locator('.lesson-card').count(),lessons.length);
 for(const width of [360,390,768,1440]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)}
 await page.setViewportSize({width:390,height:844});
 await page.screenshot({path:'qa-curriculum-mobile.png'});
 await page.locator('nav [data-action="nav:joseki"]').click();
 assert.equal(await page.locator('.lesson-card').count(),joseki.length);
 assert.equal(await page.locator('.chapter-block').count(),chapterSummary(joseki).length);
 await page.setViewportSize({width:1440,height:1000});
 await page.screenshot({path:'qa-library-desktop.png'});
 assert.deepEqual(errors,[]);
 console.log(`PASS grouped ${lessons.length} lessons / ${joseki.length} corner studies, search, status and chapter filters, 360-1440px layout`);
}finally{await browser.close()}
