import test from 'node:test';
import assert from 'node:assert/strict';

const sample=[
 {id:'a',section:'规则入门',title:'学会数气',description:'只看正方向',paragraphs:['斜角不算气']},
 {id:'b',section:'规则入门',title:'一串棋',description:'共享气'},
 {id:'c',section:'死活',title:'两眼',description:'维持安全'}
];
test('chapter summaries count only their own completed lessons and preserve order',async()=>{
 const {chapterSummary}=await import('../curriculum.js');
 assert.deepEqual(chapterSummary(sample,['c','a','unknown']),[
  {name:'规则入门',items:sample.slice(0,2),total:2,completed:1},
  {name:'死活',items:sample.slice(2),total:1,completed:1}
 ]);
});

test('catalog search combines chapter, status and content without changing lessons',async()=>{
 const {filterLessons}=await import('../curriculum.js');
 const saved={completed:['a'],review:['c']};
 assert.deepEqual(filterLessons(sample,{query:'  斜角  ',section:'规则入门',status:'completed',progress:saved}),[sample[0]]);
 assert.deepEqual(filterLessons(sample,{section:'死活',status:'review',progress:saved}),[sample[2]]);
 assert.deepEqual(filterLessons(sample,{status:'todo',progress:saved}),sample.slice(1));
 assert.deepEqual(filterLessons(sample,{query:'不存在'}),[]);
 assert.deepEqual(filterLessons(sample,{section:'missing'}),[]);
 assert.deepEqual(filterLessons(sample,{}),sample);
 assert.equal(sample[0].title,'学会数气');
});
