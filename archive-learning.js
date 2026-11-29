import {createGame,play,groupAt,coordinate} from './core.js';

function mechanicalNote(before,after,x,y,color) {
 const index=y*19+x;
 const own=groupAt(after.board,19,index);
 const neighbors=[[x-1,y],[x+1,y],[x,y-1],[x,y+1]].filter(([a,b])=>a>=0&&a<19&&b>=0&&b<19).map(([a,b])=>b*19+a);
 const friendly=new Set(neighbors.filter(i=>before.board[i]===color).map(i=>Math.min(...groupAt(before.board,19,i).stones)));
 const atari=new Set(neighbors.filter(i=>after.board[i]===3-color&&groupAt(after.board,19,i).liberties.length===1).map(i=>Math.min(...groupAt(after.board,19,i).stones)));
 const captured=after.captures[color]-before.captures[color];
 const facts=[`${color===1?'黑':'白'}落在 ${coordinate(19,x,y)}`];
 if(captured)facts.push(`提掉${captured}颗对方棋子`);
 if(friendly.size>1)facts.push(`连接${friendly.size}串己方棋`);
 else if(friendly.size===1)facts.push('与相邻己方棋实连接');
 if(atari.size)facts.push(`使相邻${atari.size}串对方棋只剩一气`);
 facts.push(`新棋串有${own.liberties.length}口气`);
 return facts.join('；')+'。这是规则层面的棋形观察，不是最佳手或交换优劣评估。';
}

export function archiveLesson(record) {
 const first=record.sequence[0];
 let game=createGame(19,[first],record.sequence[1][2]);
 const moves=record.sequence.slice(1).map(([x,y,color])=>{
  const result=play(game,x,y);
  if(!result.ok||game.toPlay!==color)throw new Error(`Invalid archived variation ${record.id}`);
  const note=mechanicalNote(game,result.game,x,y,color);
  game=result.game;
  return {x,y,color,note};
 });
 return {
  id:record.id,title:`${record.family} · ${coordinate(19,first[0],first[1])} 起手 / #${record.finalNodeId}`,kicker:`资料定式库 / ${record.family} · ${record.sequence.length} 手（含起始子）`,
  description:'从公开定式资料快照导入的真实分支。可以逐手浏览、记忆落子，并查看提子、连接与气的变化。',
  principle:'先认清起始角子与分支路径，再观察双方落子。自动提示只说明可验证的规则事实，完整取舍请结合精选讲解与原站资料。',
  when:'用于查找和比较定式应对；不是给初学者要求全部背诵的课程表。选择哪条变化仍取决于附近棋子、征子与全局。',
  warning:'资料分支的端点不代表完整定式已经结束，也不代表现代最优。来源是历史快照；没有原站评论或逐条专业中文评审，自动棋形提示不是 AI 教练。',
  size:19,setup:[first],turn:record.sequence[1][2],moves,
  summary:`本分支共${record.sequence.length}手，末尾来源节点 ${record.finalNodeId}。你已走到快照分支端点，不等于双方已活或局部全部解决。`,
  source:record.source,section:`资料库 · ${record.family}`,archive:true,archiveRecord:record,
 };
}

export function archivePage(records,{family='all',complexity='all',query='',status='all',progress={},page=1,pageSize=24}={}) {
 const search=query.trim().toLowerCase(),done=new Set(progress.completed||[]),review=new Set(progress.review||[]);
 const checks={all:()=>true,todo:r=>!done.has(r.id),completed:r=>done.has(r.id),review:r=>review.has(r.id)};
 const filtered=records.filter(r=>(family==='all'||r.family===family)&&(complexity==='all'||r.complexity===complexity)&&(checks[status]||checks.all)(r)&&(!search||[r.title,r.family,r.id,r.finalNodeId,r.complexity].join(' ').toLowerCase().includes(search)));
 const total=filtered.length,pages=Math.ceil(total/pageSize);
 const current=Math.max(1,Math.min(Number.isInteger(page)?page:1,pages||1));
 return {items:filtered.slice((current-1)*pageSize,current*pageSize),total,pages,page:current,pageSize};
}

export function boardViewport(item,size) {
 if(size!==19)return {startX:0,startY:0,n:size};
 if(!item?.archiveRecord)return {startX:0,startY:0,n:10};
 const points=item.archiveRecord.sequence;
 const right=points[0][0]>=9,bottom=points[0][1]>=9;
 const width=Math.max(...points.map(([x])=>right?19-x:x+1));
 const height=Math.max(...points.map(([,y])=>bottom?19-y:y+1));
 const n=Math.min(19,Math.max(10,width,height));
 return {startX:right?19-n:0,startY:bottom?19-n:0,n};
}
