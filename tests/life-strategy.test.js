import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, play, groupAt, areaScore, pass, coordinate} from '../core.js';

const loadLife = async () => (await import('../life.js')).lifeLessons;
const loadStrategy = async () => (await import('../strategy.js')).strategyLessons;
const checkBank = (bank, count) => {
  assert.equal(bank.length, count);
  assert.equal(new Set(bank.map(l => l.id)).size, count);
  assert.equal(new Set(bank.map(l => l.title)).size, count);
  for (const l of bank) {
    for (const k of ['id','title','kicker','description','task','explanation','hint','section']) {
      assert.ok(typeof l[k] === 'string' && l[k].trim(), `${l.id}: ${k}`);
    }
    assert.equal(l.size, 9);
    assert.ok([1,2].includes(l.turn));
    assert.ok(l.paragraphs.length >= 2 && l.paragraphs.length <= 3);
    for (const p of l.paragraphs) assert.ok(p.length >= 45, `${l.id}: substantial paragraph`);
    const g = createGame(l.size, l.setup, l.turn);
    for (const [x,y] of l.setup) assert.ok(groupAt(g.board,9,y*9+x).liberties.length, `${l.id}: live setup`);
    if (l.quiz) {
      assert.ok(l.quiz.question && l.quiz.explanation);
      assert.equal(new Set(l.quiz.choices).size, l.quiz.choices.length);
      assert.ok(l.quiz.choices.length >= 3);
      assert.ok(Number.isInteger(l.quiz.correct) && l.quiz.correct >= 0 && l.quiz.correct < l.quiz.choices.length);
    }
    if (l.answer === null) assert.ok(l.quiz,`${l.id}: concept question required`);
    else {
      assert.equal(l.answer.length,2);
      assert.equal(play(g,...l.answer).ok,true, `${l.id}: lawful answer`);
    }
  }
};
const find = (bank,id) => {const l=bank.find(l=>l.id===id); assert.ok(l,id); return l;};
const start = l => createGame(9,l.setup,l.turn);
const finish = l => play(start(l),...l.answer).game;

test('sixteen life lessons have complete, live and lawful exercises', async () => {
  const bank = await loadLife();
  checkBank(bank,16);
  assert.ok(bank.filter(l=>l.answer!==null).length>=8);
  assert.ok(find(bank,'life-external-air').quiz,'external-air understanding quiz');
  assert.ok(find(bank,'life-connection-boundary').quiz,'connection-boundary understanding quiz');
  assert.ok(bank.every(l=>l.section==='死活：眼形与急所'));
});

test('corner and edge completion make two separately unfillable true eyes', async () => {
  const bank=await loadLife();
  for (const [id,eyes,anchor] of [
    ['life-corner-completion',[[0,0],[2,0]],[0,1]],
    ['life-edge-completion',[[4,0],[6,0]],[3,0]],
  ]) {
    const l=find(bank,id), g=finish(l);
    for (const eye of eyes) {const result=play(g,...eye); assert.equal(result.ok,false); assert.match(result.reason,/自杀/);}
    assert.equal(groupAt(g.board,9,anchor[1]*9+anchor[0]).stones.length,l.setup.length+1);
  }
});

test('single eye can be captured, while straight-three occupation is only a local space fact',async()=>{
  const bank=await loadLife();
  const l=find(bank,'life-single-eye'), g=finish(l);
  assert.equal(g.captures[2],l.setup.filter(s=>s[2]===1).length);
  const three=finish(find(bank,'life-straight-three'));
  assert.equal(three.board[3*9+4],2);
  assert.deepEqual(groupAt(three.board,9,3*9+4).liberties.sort((a,b)=>a-b),[3*9+3,3*9+5]);
});

test('straight-four divider keeps a small eye while a two-point eye can capture an intruder',async()=>{
  const l=find(await loadLife(),'life-straight-four');
  let g=finish(l);
  assert.equal(play(g,3,3).ok,false);
  const intrusion=play(g,5,3); assert.equal(intrusion.ok,true);
  const capture=play(intrusion.game,6,3); assert.equal(capture.ok,true);
  g=capture.game; assert.equal(g.captures[1],1);
  assert.equal(play(g,3,3).ok,false);
  assert.equal(play(g,5,3).ok,false);
});

test('capture creates a second eye; filling the last liberty without capture is forbidden',async()=>{
  const bank=await loadLife();
  const g=finish(find(bank,'life-capture-eye'));
  assert.equal(g.captures[1],1);
  for(const eye of [[0,0],[2,0]]) assert.equal(play(g,...eye).ok,false);
  const suicide=play(start(find(bank,'life-last-liberty')),3,4);
  assert.equal(suicide.ok,false); assert.match(suicide.reason,/自杀/);
});

test('sealed straight-three center leaves two internal liberties; replies permit capture or atari',async()=>{
  const l=find(await loadLife(),'life-sealed-center'),g=finish(l);
  const blackAnchor=2*9+2;
  assert.deepEqual(groupAt(start(l).board,9,blackAnchor).liberties.sort((a,b)=>a-b),[30,31,32]);
  assert.deepEqual(groupAt(g.board,9,blackAnchor).liberties.sort((a,b)=>a-b),[30,32]);
  for(let i=-1;i<81;i++) {
    const reply=i===-1?{ok:true,game:pass(g)}:play(g,i%9,Math.floor(i/9));
    if(!reply.ok) continue;
    const candidates=[[3,3],[5,3]].map(p=>play(reply.game,...p));
    assert.ok(candidates.some(r=>r.ok && (r.game.board[blackAnchor]===0 || groupAt(r.game.board,9,blackAnchor).liberties.length===1)),`black reply ${i}: capture or atari exists`);
    if(i===30 || i===32) assert.ok(candidates.some(r=>r.ok && r.game.board[blackAnchor]===0));
  }
});

test('sealed-center line can capture its original shell within six replies against every legal black reply',async()=>{
  const l=find(await loadLife(),'life-sealed-center');
  const targets=l.setup.filter(s=>s[2]===1).map(([x,y])=>y*9+x);
  const memo=new Map();
  let visited=0;
  const canCapture=(g,depth)=>{
    visited++;
    if(targets.every(i=>g.board[i]!==1)) return true;
    if(depth===0) return false;
    const key=`${g.board.join('')}:${g.toPlay}:${g.previousBoard?.join('')}:${depth}`;
    if(memo.has(key)) return memo.get(key);
    let moves;
    if(g.toPlay===2) moves=[[3,3],[4,3],[5,3]].map(p=>play(g,...p)).filter(r=>r.ok).map(r=>r.game).sort((a,b)=>b.captures[2]-a.captures[2]);
    else {
      moves=[pass(g)];
      for(let i=0;i<81;i++) {const r=play(g,i%9,Math.floor(i/9)); if(r.ok) moves.push(r.game);}
    }
    const result=g.toPlay===2?moves.some(next=>canCapture(next,depth-1)):moves.every(next=>canCapture(next,depth-1));
    memo.set(key,result); return result;
  };
  assert.equal(canCapture(finish(l),6),true);
  assert.ok(visited>81,'enumerate real black alternatives, not just one cooperative line');
  let line=finish(l);
  for(const p of [[0,8],[3,3],[5,3],[4,3],[3,3],[4,3]]) {
    const r=play(line,...p); assert.equal(r.ok,true); line=r.game;
  }
  assert.equal(line.captures[1],3);
  assert.equal(line.captures[2],14);
  assert.ok(targets.every(i=>line.board[i]!==1));
});

test('external-air extension does not fill an eye; boundary connection really joins the weak string',async()=>{
  const bank=await loadLife(), air=finish(find(bank,'life-external-air'));
  assert.equal(air.board[1*9+4],1);
  assert.equal(air.board[3*9+3],0); assert.equal(air.board[3*9+5],0);
  const l=find(bank,'life-connection-boundary'),g=finish(l);
  assert.ok(groupAt(g.board,9,3*9+2).stones.includes(5*9+4));
  for(const p of [[3,3],[5,3]]) assert.equal(play(g,...p).ok,false);
});

test('sixteen strategy lessons split into eight opening and eight endgame lessons',async()=>{
  const bank=await loadStrategy(); checkBank(bank,16);
  const opening=bank.filter(l=>l.id.startsWith('opening-'));
  const endgame=bank.filter(l=>l.id.startsWith('endgame-'));
  assert.equal(opening.length,8); assert.equal(endgame.length,8);
  assert.ok(opening.every(l=>l.section==='布局：方向与全局'));
  assert.ok(endgame.every(l=>l.section==='官子与复盘'));
  assert.ok(bank.filter(l=>l.answer!==null).length>=3);
});

test('opening coordinates, outer approach and weak-group direction match their requested geometry',async()=>{
  const bank=await loadStrategy(), point=find(bank,'opening-three-four');
  assert.deepEqual(point.answer,[2,3]); assert.equal(coordinate(9,...point.answer),'C6');
  const approach=find(bank,'opening-approach-invasion');
  assert.deepEqual(approach.answer,[5,2]);
  const a=finish(approach); assert.equal(a.board[2*9+5],2); assert.equal(a.board[2*9+2],0);
  const extension=find(bank,'opening-extension-direction'),g=finish(extension);
  assert.deepEqual(extension.answer,[3,5]);
  const group=groupAt(g.board,9,3*9+3);
  assert.equal(group.stones.length,3);
  assert.ok(group.liberties.includes(6*9+3));
  assert.ok(group.liberties.length>groupAt(start(extension).board,9,3*9+3).liberties.length);
});

test('closing the specific boundary isolates four empty corner points in the provisional area estimator',async()=>{
  const l=find(await loadStrategy(),'endgame-close-boundary'),before=start(l),after=finish(l);
  assert.deepEqual(l.answer,[0,2]);
  assert.equal(areaScore(after,0).black-areaScore(before,0).black,5);
  assert.equal(areaScore(before,0).neutral-areaScore(after,0).neutral,5);
  for(const p of [[0,0],[1,0],[0,1],[1,1]]) assert.equal(after.board[p[1]*9+p[0]],0);
});

test('dying-stone example cannot extend; simple-ko and neutral-point examples match core rules',async()=>{
  const bank=await loadStrategy(),dying=find(bank,'endgame-dying-value');
  assert.equal(play({...start(dying),toPlay:2},0,2).ok,false);
  assert.equal(play(start(dying),0,2).game.captures[1],1);
  const ko=find(await loadLife(),'life-ko-conditional'),taken=play(start(ko),0,2);
  assert.equal(taken.ok,true); assert.equal(taken.game.captures[1],1);
  const recapture=play(taken.game,0,1); assert.equal(recapture.ok,false); assert.match(recapture.reason,/劫/);
  const neutral=start(find(bank,'endgame-neutral-territory'));
  assert.equal(areaScore(neutral,0).neutral,79);
  const ended=pass(pass(neutral));
  assert.equal(ended.passes,2); assert.deepEqual(ended.captures,neutral.captures);
  assert.deepEqual(areaScore(ended,0),areaScore(neutral,0));
});

test('false-eye and bulky-five quizzes expose their stated geometry, not assumed survival',async()=>{
  const bank=await loadLife();
  const diagonal=start(find(bank,'life-false-diagonal'));
  assert.equal(diagonal.board[3*9+3],2); assert.equal(diagonal.board[3*9+5],2);
  assert.equal(groupAt(diagonal.board,9,3*9+4).stones.length,1);
  const shell=start(find(bank,'life-false-shell'));
  assert.equal(groupAt(shell.board,9,1).stones.length,2);
  assert.equal(groupAt(shell.board,9,9).stones.length,2);
  const bulky=start(find(bank,'life-bulky-five'));
  for(const i of [4*9+4,3*9+4,5*9+4,4*9+3,4*9+5]) assert.equal(bulky.board[i],0);
  assert.equal(groupAt(bulky.board,9,2*9+3).stones.length,16);
  const seki=start(find(bank,'life-seki-conditions'));
  for(const i of [3*9+3,3*9+5]) assert.ok(groupAt(seki.board,9,i).liberties.length>2);
});

test('strategy quiz boards support their concrete examples and do not double-count prisoners',async()=>{
  const bank=await loadStrategy();
  const urgent=start(find(bank,'opening-big-urgent'));
  assert.deepEqual(groupAt(urgent.board,9,3*9+6).liberties,[5*9+6]);
  const strong=start(find(bank,'opening-no-strong-chase'));
  for(const p of [[0,0],[2,0]]) assert.equal(play(strong,...p).ok,false);
  const scoring=start(find(bank,'endgame-scoring-consistency'));
  assert.deepEqual(areaScore({...scoring,captures:{1:3,2:8}},7.5),areaScore(scoring,7.5));
  const before=start(find(bank,'endgame-pass-not-resign')),passed=pass(before);
  assert.deepEqual(passed.board,before.board); assert.deepEqual(passed.captures,before.captures);
  assert.equal(passed.toPlay,2); assert.equal(passed.passes,1);
  const continued=play(passed,6,6); assert.equal(continued.ok,true);
  assert.equal(continued.game.captures[2],2); assert.equal(continued.game.passes,0);
});

test('new banks do not reuse original identifiers, titles or paragraph content',async()=>{
  const [{lessons},life,strategy]=await Promise.all([import('../content.js'),loadLife(),loadStrategy()]);
  const newIds=new Set([...life,...strategy].map(l=>l.id));
  const all=[...lessons.filter(l=>!newIds.has(l.id)),...life,...strategy];
  for(const key of ['id','title']) assert.equal(new Set(all.map(l=>l[key])).size,all.length);
  const paragraphs=all.flatMap(l=>l.paragraphs);
  assert.equal(new Set(paragraphs).size,paragraphs.length);
});
