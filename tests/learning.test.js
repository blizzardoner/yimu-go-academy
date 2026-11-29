import test from 'node:test';
import assert from 'node:assert/strict';

test('a joseki cannot be marked complete before replay and understanding check', async () => {
  const { canComplete } = await import('../learning.js');
  const item = { moves: [{x:2,y:2}], quiz: {correct:1} };
  assert.equal(canComplete(item, {step:0,quizCorrect:true}), false);
  assert.equal(canComplete(item, {step:1,quizCorrect:false}), false);
  assert.equal(canComplete(item, {step:1,quizCorrect:true}), true);
});

test('a combined move and understanding lesson requires both actions',async()=>{
 const {canComplete}=await import('../learning.js');
 const item={answer:[4,1],quiz:{correct:1}};
 assert.equal(canComplete(item,{solved:false,quizCorrect:true}),false);
 assert.equal(canComplete(item,{solved:true,quizCorrect:false}),false);
 assert.equal(canComplete(item,{solved:true,quizCorrect:true}),true);
 assert.equal(canComplete({answer:null,quiz:{correct:1}},{quizCorrect:true}),true);
 assert.equal(canComplete({answer:[1,1]},{solved:true}),true);
});

test('unannotated archive marks practice only after independent sequence recall',async()=>{
 const {canComplete}=await import('../learning.js');
 const item={archive:true,moves:[{x:1,y:1},{x:2,y:1}]};
 assert.equal(canComplete(item,{step:2,mode:'study'}),false);
 assert.equal(canComplete(item,{step:1,mode:'train'}),false);
 assert.equal(canComplete(item,{step:2,mode:'train'}),true);
});
