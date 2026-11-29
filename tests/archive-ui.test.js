import test from 'node:test';
import assert from 'node:assert/strict';

test('archive catalog renders only one page and escapes source labels',async()=>{
 const {archiveCatalogUI}=await import('../archive-ui.js');
 const records=Array.from({length:55},(_,i)=>({id:'archive-'+i,family:'星位',title:i===0?'<unsafe>':'分支 '+i,sequence:[[15,3,1],[13,2,2],[13,3,1],[12,3,2]],finalNodeId:i,complexity:'短变化'}));
 const html=archiveCatalogUI(records,{},{});
 assert.equal((html.match(/class="archive-card"/g)||[]).length,24);
 assert.match(html,/55/);assert.match(html,/&lt;unsafe&gt;/);assert.doesNotMatch(html,/<unsafe>/);
 assert.match(html,/archive-page:2/);assert.match(html,/历史快照/);
 const last=archiveCatalogUI(records,{}, {page:3});
 assert.equal((last.match(/class="archive-card"/g)||[]).length,7);
 assert.match(last,/archive-page:2/);
});
