import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {lessons,joseki} from '../content.js';
const base=process.env.QA_URL||'http://localhost:4187';
const browser=await chromium.launch({channel:'msedge',headless:true});
try{
 const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base);
 await page.getByRole('button',{name:'开始学习'}).click();
 await page.locator('#board').waitFor();
 assert.equal(await page.locator('#lesson-title').count(),1);
 assert.equal(await page.locator('#mobile-task').textContent(),lessons[0].task);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 console.log('PASS mobile lesson launches, no overflow');
 await page.screenshot({path:'qa-mobile.png'});
 const clickPoint=async(x,y)=>page.locator(`#board [data-x="${x}"][data-y="${y}"]`).click();
 const open=async(kind,id)=>{await page.locator(`nav [data-action="nav:${kind}"]`).click();await page.locator(`[data-action="open:${id}"]`).first().click()};
 const complete=page.locator('[data-action="complete"]');
 for(const lesson of lessons){
  await open('learn',lesson.id);
  assert.equal(await complete.isDisabled(),true);
  if(lesson.quiz){await page.locator(`[data-action="choice:${lesson.quiz.correct}"]`).click()}
  if(lesson.quiz&&lesson.answer!==null)assert.equal(await complete.isDisabled(),true,'quiz cannot bypass '+lesson.id+' move');
  if(lesson.answer!==null){await clickPoint(...lesson.answer)}
  assert.equal(await complete.isEnabled(),true,lesson.id);
  await complete.click();
 }
 console.log(`PASS all ${lessons.length} lesson challenges and completion gates`);
 for(const lesson of lessons.filter(l=>l.answer!==null&&l.quiz)){
  await open('learn',lesson.id);
  await clickPoint(...lesson.answer);
  assert.equal(await complete.isDisabled(),true,'move cannot bypass '+lesson.id+' quiz');
  await page.locator(`[data-action="choice:${lesson.quiz.correct}"]`).click();
  assert.equal(await complete.isEnabled(),true);
 }
 console.log('PASS combined move/quiz lessons in both action orders');
 for(const variation of joseki){
  await open('joseki',variation.id);
  assert.equal(await complete.isDisabled(),true);
  for(const move of variation.moves)await page.locator('[data-action="next"]').click();
  assert.equal(await complete.isDisabled(),true);
  await page.locator(`[data-action="choice:${(variation.quiz.correct+1)%variation.quiz.choices.length}"]`).click();
  assert.equal(await complete.isDisabled(),true);
  await page.locator(`[data-action="choice:${variation.quiz.correct}"]`).click();
  assert.equal(await complete.isEnabled(),true);
  await page.locator('[data-action="mode"]').click();
  assert.equal(await complete.isDisabled(),true);
  for(const move of variation.moves)await clickPoint(move.x,move.y);
  await page.locator(`[data-action="choice:${variation.quiz.correct}"]`).click();
  await complete.click();
 }
 console.log(`PASS all ${joseki.length} corner studies replay, quiz and interactive training`);
 const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('yimu-progress-v1')));
 assert.equal(saved.completed.length,lessons.length+joseki.length);
 await page.reload();
 assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('yimu-progress-v1'))),saved);
 await page.locator('nav [data-action="nav:practice"]').click();
 await clickPoint(4,4);
 assert.equal(await page.locator('#board [data-x="4"][data-y="4"]').getAttribute('aria-label'),'E5，黑子');
 await page.locator('[data-action="undo"]').click();
 assert.equal(await page.locator('#board [data-x="4"][data-y="4"]').getAttribute('aria-label'),'E5，空点');
 await page.locator('[data-action="pass"]').click();await page.locator('[data-action="pass"]').click();
 assert.match(await page.locator('[role="status"]').textContent(),/双方连续/);
 await page.locator('[data-action="score"]').click();
 assert.match(await page.locator('.score').textContent(),/不是最终胜负/);
 console.log('PASS persistence, undo, passes and explicitly non-final scoring');
 await open('learn',lessons[0].id);
 const tiny=await page.locator('button:not([disabled])').evaluateAll(buttons=>buttons.map(b=>({text:b.textContent.trim(),r:b.getBoundingClientRect()})).filter(b=>b.r.width>0&&b.r.height>0&&(b.r.width<44||b.r.height<44)).map(b=>({text:b.text,width:b.r.width,height:b.r.height})));
 assert.deepEqual(tiny,[]);
 for(const width of [360,390,768,1440]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,`width ${width}`)}
 console.log('PASS 44px controls and overflow checks at 360/390/768/1440px');
 await page.setViewportSize({width:1440,height:1000});
 await page.locator('nav [data-action="nav:home"]').click();
 await page.screenshot({path:'qa-desktop.png'});
 await page.setViewportSize({width:390,height:844});
 await open('joseki',joseki[0].id);
 for(const move of joseki[0].moves)await page.locator('[data-action="next"]').click();
 await page.screenshot({path:'qa-joseki.png'});
 for(const asset of ['manifest.webmanifest','sw.js','icon-192.png','icon-512.png','apple-touch-icon.png'])assert.equal((await page.request.get(`${base}/${asset}`)).status(),200,asset);
 await page.evaluate(async()=>{await navigator.serviceWorker.ready;if(!navigator.serviceWorker.controller)await new Promise(resolve=>navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true}))});
 await page.context().setOffline(true);
 await page.reload();
 await page.getByRole('button',{name:'开始学习'}).waitFor();
 await page.getByRole('button',{name:'开始学习'}).click();
 await page.locator('#board').waitFor();
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('yimu-progress-v1')).completed.length),saved.completed.length);
 console.log('PASS production PWA assets and service-worker-controlled offline reload');
 assert.deepEqual(errors,[]);
}finally{await browser.close()}
