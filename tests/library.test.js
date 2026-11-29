import test from 'node:test';
import assert from 'node:assert/strict';
import {lessons,joseki} from '../content.js';
import {chapterSummary} from '../curriculum.js';
import {validateProgress,createGame,play,groupAt} from '../core.js';

test('expanded course offers sixty substantive lessons across six learning stages',()=>{
 assert.equal(lessons.length,60);
 assert.equal(chapterSummary(lessons).length,6);
 assert.equal(new Set(lessons.map(l=>l.title)).size,lessons.length);
 assert.ok(lessons.filter(l=>l.answer!==null).length>=31);
 for(const l of lessons){assert.ok(l.paragraphs.length>=2,l.id);assert.ok(l.paragraphs.join('').length>=100,l.id)}
});

test('expanded corner library covers twenty studies and multiple starting point families',()=>{
 assert.equal(joseki.length,20);
 assert.ok(joseki.filter(l=>l.moves.length>=6).length>=10);
 const starters=new Set(joseki.flatMap(l=>l.setup.filter(s=>s[2]===1&&s[0]>=2&&s[0]<=3&&s[1]>=2&&s[1]<=3).map(s=>`${Math.min(s[0],s[1])}-${Math.max(s[0],s[1])}`)));
 assert.ok(starters.has('2-2'),'3-3 family');assert.ok(starters.has('2-3'),'3-4 family');assert.ok(starters.has('3-3'),'4-4 family');
});

test('every expanded instructional move is legal on a live setup',()=>{
 for(const l of [...lessons,...joseki]){
  let g=createGame(l.size,l.setup,l.turn);
  for(const [x,y] of l.setup)assert.ok(groupAt(g.board,g.size,y*g.size+x).liberties.length,l.id);
  for(const m of l.moves||(l.answer===null?[]:[{x:l.answer[0],y:l.answer[1],color:l.turn}])){
   assert.equal(g.toPlay,m.color,l.id);
   const result=play(g,m.x,m.y);assert.equal(result.ok,true,`${l.id}: ${result.reason}`);g=result.game;
  }
 }
});

test('expanded curriculum preserves old learner progress without renaming IDs',()=>{
 const raw={version:1,completed:['intersection','two-eyes','invasion-wall'],review:['ko'],last:'invasion-wall'};
 assert.deepEqual(validateProgress(raw,[...lessons,...joseki].map(l=>l.id)),raw);
});
