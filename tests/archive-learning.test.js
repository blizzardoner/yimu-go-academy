import test from 'node:test';
import assert from 'node:assert/strict';

const fixture={id:'archive-test',family:'星位',title:'测试分支',sequence:[[15,3,1],[13,2,2],[13,3,1],[12,3,2],[13,4,1],[14,2,2]],nodeIds:[1,2,3,4,5,6],finalNodeId:6,source:'https://online-go.com/joseki/6',complexity:'短变化'};
test('archive lesson preserves chronological source moves and explains only observable mechanics',async()=>{
 const {archiveLesson}=await import('../archive-learning.js');
 const item=archiveLesson(fixture);
 assert.deepEqual(item.setup,[[15,3,1]]);assert.equal(item.turn,2);
 assert.deepEqual(item.moves.map(({x,y,color})=>[x,y,color]),fixture.sequence.slice(1));
 assert.ok(item.moves.every(m=>m.note.length>10));
 assert.equal(item.id,fixture.id);
 assert.equal(item.source,fixture.source);
 assert.match(item.warning,/不代表/);
 assert.equal(item.archive,true);
 assert.equal(item.quiz,undefined,'no fabricated understanding quiz for unannotated source');
});

test('large archive paginates after combined search, family and review filtering',async()=>{
 const {archivePage}=await import('../archive-learning.js');
 const records=Array.from({length:55},(_,i)=>({...fixture,id:'archive-'+i,title:'星位 分支 '+i,finalNodeId:i,family:i<30?'星位':'小目',complexity:i%2?'长变化':'短变化'}));
 const page=archivePage(records,{family:'星位',page:2,pageSize:24});
 assert.equal(page.total,30);assert.equal(page.pages,2);assert.equal(page.items.length,6);assert.equal(page.page,2);
 assert.deepEqual(archivePage(records,{family:'小目',status:'review',progress:{review:['archive-30','archive-52']}}).items.map(r=>r.id),['archive-30','archive-52']);
 assert.equal(archivePage(records,{query:'分支 54'}).items[0].id,'archive-54');
 assert.equal(archivePage(records,{query:'missing',page:99}).items.length,0);
 assert.equal(archivePage(records,{page:999}).page,3);
 assert.equal(archivePage(records,{complexity:'长变化'}).total,27);
});

test('archive viewport includes every source point without moving the corner or inventing a border',async()=>{
 const {boardViewport}=await import('../archive-learning.js');
 assert.deepEqual(boardViewport(null,9),{startX:0,startY:0,n:9});
 assert.deepEqual(boardViewport({size:19},19),{startX:0,startY:0,n:10});
 const small=boardViewport({archiveRecord:fixture},19);
 assert.deepEqual(small,{startX:9,startY:0,n:10});
 const wide={...fixture,sequence:[...fixture.sequence,[8,12,1]]};
 const v=boardViewport({archiveRecord:wide},19);
 for(const [x,y] of wide.sequence)assert.ok(x>=v.startX&&x<v.startX+v.n&&y>=v.startY&&y<v.startY+v.n);
 assert.equal(v.n,13);
 const bottom={...fixture,sequence:fixture.sequence.map(([x,y,c])=>[x,18-y,c])};
 assert.deepEqual(boardViewport({archiveRecord:bottom},19),{startX:9,startY:9,n:10});
});

test('every real archive branch adapts chronologically with all points inside its true viewport',async()=>{
 const {archiveRecords}=await import('../joseki-archive.js');
 const {archiveLesson,boardViewport}=await import('../archive-learning.js');
 for(const record of archiveRecords){
  const l=archiveLesson(record),v=boardViewport(l,19);
  assert.deepEqual(l.moves.map(({x,y,color})=>[x,y,color]),record.sequence.slice(1),record.id);
  assert.ok(l.title.length<60,record.id);
  for(const [x,y] of record.sequence)assert.ok(x>=v.startX&&x<v.startX+v.n&&y>=v.startY&&y<v.startY+v.n,record.id);
 }
});
