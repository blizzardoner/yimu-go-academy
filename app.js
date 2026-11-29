import {createGame,play,pass,groupAt,coordinate,areaScore,validateProgress} from './core.js';
import {lessons,joseki,sources} from './content.js';
import {canComplete as checkComplete} from './learning.js';
import {chapterSummary,filterLessons} from './curriculum.js';
import {archiveRecords,archiveMeta} from './joseki-archive.js';
import {archiveLesson,boardViewport} from './archive-learning.js';
import {archiveCatalogUI,archiveResultsUI} from './archive-ui.js';
const archiveById=new Map(archiveRecords.map(r=>[r.id,r]));
const ids=[...lessons,...joseki,...archiveRecords].map(l=>l.id);
const KEY='yimu-progress-v1';
let progress;
try{progress=validateProgress(JSON.parse(localStorage.getItem(KEY)),ids)}catch{progress=validateProgress(null,ids)}
let view='home',item=null,game=null,step=0,mode='study',solved=false,quizCorrect=false,choice=null,feedback='',tone='',hint=false,lastMove=null,history=[],score=null;
let storageWarning=false;
let catalogQuery='',catalogSection='all',catalogStatus='all';
let collection='guided',archiveState={page:1,family:'all',complexity:'all',status:'all',query:''};
const app=document.querySelector('#app');
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const button=(action,label,cls='',disabled=false)=>`<button data-action="${action}" class="${cls}" ${disabled?'disabled':''}>${label}</button>`;
function save(){try{localStorage.setItem(KEY,JSON.stringify(progress))}catch{storageWarning=true}}
function canComplete(l,s){return checkComplete(l,{...s,mode})}
function openLesson(id){item=archiveById.has(id)?archiveLesson(archiveById.get(id)):[...lessons,...joseki].find(l=>l.id===id);if(!item)return;view=item.moves?'joseki':'learn';if(item.archive)collection='archive';mode='study';reset();progress.last=id;save();render();window.scrollTo(0,0)}
function reset(){game=createGame(item?.size||9,item?.setup||[],item?.turn||1);step=0;solved=false;quizCorrect=false;choice=null;feedback='';tone='';hint=false;lastMove=null;history=[];score=null}
function board(){
 const size=game.size,{startX,startY,n}=boardViewport(item,size),pad=42,gap=556/(n-1),pos=v=>pad+v*gap;
 const left=startX===0?pad:0,right=startX+n===size?pos(n-1):639,top=startY===0?pad:0,bottom=startY+n===size?pos(n-1):639;
 let grid='';for(let i=0;i<n;i++){grid+=`<path d="M ${left} ${pos(i)} H ${right} M ${pos(i)} ${top} V ${bottom}"/>`;}
 let marks='';const stars=size===19?[3,9,15].flatMap(x=>[3,9,15].map(y=>[x,y])):[[2,2],[6,2],[4,4],[2,6],[6,6]];for(const [x,y] of stars)if(x>=startX&&x<startX+n&&y>=startY&&y<startY+n)marks+=`<circle cx="${pos(x-startX)}" cy="${pos(y-startY)}" r="4"/>`;
 let labels='';for(let i=0;i<n;i++){labels+=`<text x="${pos(i)}" y="23">${'ABCDEFGHJKLMNOPQRST'[startX+i]}</text><text x="20" y="${pos(i)+5}">${size-startY-i}</text>`;}
 if(startX>0)labels+='<text x="20" y="23">←</text>';
 if(startX+n<size)labels+='<text x="622" y="23">→</text>';
 if(startY+n<size)labels+='<text x="20" y="625">↓</text>';
 let stones='',hits='';for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const actualX=x+startX,actualY=y+startY,c=game.board[actualY*size+actualX];const radius=gap*.445;
  if(c){const isLast=lastMove?.x===actualX&&lastMove?.y===actualY;let number='';if(item?.moves){const ix=item.moves.slice(0,step).findLastIndex(m=>m.x===actualX&&m.y===actualY);if(ix>=0)number=ix+1;}
   stones+=`<g class="stone"><circle cx="${pos(x)+1.5}" cy="${pos(y)+3}" r="${radius}" fill="#3b241d" opacity=".27" filter="url(#shadow)"/><circle cx="${pos(x)}" cy="${pos(y)}" r="${radius}" fill="url(#${c===1?'black':'white'})" stroke="${c===1?'#191b1a':'#c8c7bd'}" stroke-width="1"/>${number?`<text x="${pos(x)}" y="${pos(y)+gap*.105}" fill="${c===1?'#faf8ef':'#242724'}" font-size="${gap*.32}">${number}</text>`:isLast?`<circle cx="${pos(x)}" cy="${pos(y)}" r="${gap*.09}" fill="${c===1?'#d5bd81':'#527b65'}"/>`:''}</g>`;
  }
  hits+=`<circle class="point" data-x="${actualX}" data-y="${actualY}" role="button" tabindex="${x===0&&y===0?'0':'-1'}" aria-label="${coordinate(size,actualX,actualY)}${c?'，'+(c===1?'黑子':'白子'):'，空点'}" cx="${pos(x)}" cy="${pos(y)}" r="${gap*.47}"/>`;
 }
 const next=item?.moves?.[step];let hintMark='';if(hint){const p=next||(item?.answer?{x:item.answer[0],y:item.answer[1]}:null);if(p)hintMark=`<circle cx="${pos(p.x-startX)}" cy="${pos(p.y-startY)}" r="${gap*.3}" fill="none" stroke="#245d50" stroke-width="3" stroke-dasharray="5 5"/>`;}
 return `<div class="board-frame"><svg id="board" viewBox="0 0 640 640" role="group" aria-label="${size}路围棋${size===19?'左上角局部':''}棋盘；点击交叉点落子，可用方向键与回车操作"><defs><radialGradient id="black" cx="32%" cy="23%" r="76%"><stop stop-color="#626461"/><stop offset=".4" stop-color="#272a28"/><stop offset="1" stop-color="#0c0f0d"/></radialGradient><radialGradient id="white" cx="30%" cy="20%" r="80%"><stop stop-color="#ffffff"/><stop offset=".65" stop-color="#f3f2e9"/><stop offset="1" stop-color="#c8c9bc"/></radialGradient><filter id="shadow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.5"/></filter></defs><g class="grid">${grid}</g><g fill="#645039">${marks}</g><g class="coordinates">${labels}</g>${stones}${hintMark}<g>${hits}</g></svg></div>`;
}
function nav(){return `<nav aria-label="主导航">${[['home','棋院'],['learn','基础课'],['joseki','定式'],['practice','练棋'],['progress','成长']].map(([key,label],i)=>`<button data-action="nav:${key}" class="${view===key?'active':''}"><span class="nav-symbol">${['◉','一','枰','＋','↗'][i]}</span><span>${label}</span></button>`).join('')}</nav>`}
function top(){return `<header><button class="brand" data-action="nav:home"><span class="brand-mark"><i></i><i></i></span><span>一目棋院<small>YIMU · GO ATELIER</small></span></button>${nav()}${button('help','使用说明','subtle help-button')}</header>`}
function list(items){return `<div class="lesson-list">${items.map((l,i)=>`<button class="lesson-card" data-action="open:${l.id}"><span class="lesson-number">${String(i+1).padStart(2,'0')}</span><span><small>${escape(l.kicker)}</small><strong>${escape(l.title)}</strong><p>${escape(l.description)}</p></span><span class="lesson-status">${progress.completed.includes(l.id)?'✓':'↗'}</span></button>`).join('')}</div>`}
function home(){
 const next=lessons.find(l=>!progress.completed.includes(l.id))||lessons[0];
 game=createGame(9,[[2,2,1],[3,2,1],[4,2,1],[2,3,2],[3,3,2],[4,3,2],[5,3,1],[5,4,2],[3,4,2],[4,4,1],[4,5,1],[5,5,2]],1);
 return `<main class="home"><section class="home-heading"><span class="eyebrow">给年轻棋手的一座小棋院</span><h1>先看懂，<br>再落子。</h1><p>围棋不是记住所有答案。<br>从一口气、一块棋开始，学会解释自己的每一手。</p><div class="hero-actions">${button('open:'+next.id,'开始学习','primary')}${button('nav:joseki','探索定式 <span>↗</span>','text-button')}</div><div class="daily-note"><span>学习建议</span><strong>每天一课，再练一个变化</strong><p>先理解规则，再接触定式。无需账号，进度留在这台设备。</p></div></section><section class="home-board">${board()}<div class="board-caption"><span>黑白之间，留一点思考的空间。</span><small>9 × 9 / 示意棋形</small></div></section><section class="path-strip"><div><span class="eyebrow">你的学习路线</span><h2>从第一手，到有理由的一手</h2></div><button data-action="nav:learn"><b>01</b><span>读懂棋盘<small>气、连接、吃子与两眼</small></span><em>→</em></button><button data-action="nav:joseki"><b>02</b><span>读懂交换<small>角地、外势与选择方向</small></span><em>→</em></button><button data-action="nav:practice"><b>03</b><span>在棋盘上试<small>9 路自由摆棋与双人练习</small></span><em>→</em></button></section></main>`;
}
function catalogResults(items){
 const visible=filterLessons(items,{query:catalogQuery,section:catalogSection,status:catalogStatus,progress});
 const groups=chapterSummary(visible,progress.completed);
 return `<p class="result-count" role="status">显示 ${visible.length} / ${items.length} 课</p>`+(groups.length?groups.map((c,i)=>`<section class="chapter-block"><div class="chapter-heading"><span class="chapter-index">${String(i+1).padStart(2,'0')}</span><h2>${escape(c.name)}</h2><span>${c.completed} / ${c.total} 已完成</span></div>${list(c.items)}</section>`).join(''):'<div class="empty">没有匹配的课程。试试其他关键词或切回“全部”。</div>');
}
function catalog(kind){
 const items=kind==='joseki'?joseki:lessons,groups=chapterSummary(items,progress.completed);
 const chip=(action,value,label,selected)=>`<button data-action="${action}:${escape(value)}" class="filter-chip ${selected?'selected':''}" aria-pressed="${selected}">${escape(label)}</button>`;
 return `<main class="catalog"><div class="section-heading"><span class="eyebrow">${kind==='joseki'?'02 / 读懂交换':'01 / 系统课程'}</span><h1>${kind==='joseki'?'定式，不是咒语。':'从会落子，到会判断。'}</h1><p>${kind==='joseki'?'按起始棋形研习不同应对。看懂每次交换、适用条件和留下的问题，再练习落子。':'从规则、战术和棋形，逐步走向死活、布局与官子。每课先理解，再做挑战；旧进度会保留。'}</p></div><div class="catalog-meta"><strong>${items.length}<small>${kind==='joseki'?'个角部研习':'节系统课程'}</small></strong><span>${groups.length} 个章节 · ${items.filter(l=>progress.completed.includes(l.id)).length} 已完成</span></div><section class="catalog-tools" aria-label="查找课程"><label for="catalog-search">搜索课程与概念</label><input id="catalog-search" type="search" value="${escape(catalogQuery)}" placeholder="例如：气、假眼、先手、三三" autocomplete="off"><div class="filter-row" aria-label="按章节筛选">${chip('section','all','全部章节',catalogSection==='all')}${groups.map(g=>chip('section',g.name,g.name+' · '+g.total,catalogSection===g.name)).join('')}</div><div class="filter-row status-row" aria-label="按学习状态筛选">${[['all','全部'],['todo','未完成'],['completed','已完成'],['review','待复习']].map(([value,label])=>chip('status',value,label,catalogStatus===value)).join('')}</div></section><div id="catalog-results">${catalogResults(items)}</div></main>`;
}
function courseSidebar(){
 if(item.archive){
  const related=archiveRecords.filter(r=>r.family===item.archiveRecord.family),index=related.findIndex(r=>r.id===item.id);
  const start=Math.max(0,index-4),nearby=related.slice(start,start+12);
  return `<button class="back" data-action="catalog">← 返回定式资料库</button><span class="eyebrow">${escape(item.archiveRecord.family)} · ${related.length} 条分支</span><p class="archive-sidebar-note">按原始棋谱手顺浏览。这里仅列附近分支，全部内容可在资料库筛选。</p>`+nearby.map(r=>`<button class="side-lesson ${r.id===item.id?'selected':''}" data-action="open:${r.id}">分支 #${r.finalNodeId} · ${r.sequence.length} 手</button>`).join('');
 }
 const items=item.moves?joseki:lessons;
 return `<button class="back" data-action="catalog">← ${item.moves?'定式目录':'课程目录'}</button>`+chapterSummary(items,progress.completed).map(c=>`<details class="side-chapter" ${c.items.some(l=>l.id===item.id)?'open':''}><summary>${escape(c.name)}<small>${c.completed}/${c.total}</small></summary>${c.items.map(l=>`<button data-action="open:${l.id}" class="side-lesson ${l.id===item.id?'selected':''}">${escape(l.title)}${progress.completed.includes(l.id)?'<b>✓</b>':''}</button>`).join('')}</details>`).join('');
}
function archiveCatalogPage(){
 return `<main class="catalog"><div class="section-heading"><span class="eyebrow">定式 / 真实棋谱资料库</span><h1>先认棋形，再查分支。</h1><p>五类起始棋形，逐手演示与记忆练习。分支不是节点计数，也不是镜像扩充。</p></div>${archiveCatalogUI(archiveRecords,archiveMeta,{...archiveState,progress})}</main>`;
}
function quiz(){if(!item.quiz)return '';const q=item.quiz;return `<section class="quiz"><span class="eyebrow">理解检查</span><h3>${escape(q.question)}</h3><div class="choices">${q.choices.map((c,i)=>`<button data-action="choice:${i}" class="${choice===i?(quizCorrect?'chosen correct':'chosen wrong'):''}" ${quizCorrect?'disabled':''}><span>${String.fromCharCode(65+i)}</span>${escape(c)}</button>`).join('')}</div>${choice!==null?`<p class="quiz-result ${quizCorrect?'success':'error'}">${quizCorrect?'✓ 答对了。'+escape(q.explanation):'再想一想：'+escape(q.explanation)}</p>`:''}</section>`}
function learning(){const isJoseki=!!item.moves,next=item.moves?.[step];return `<main class="workspace"><aside class="course-sidebar"><button class="back" data-action="catalog">← ${isJoseki?'全部定式':'课程目录'}</button><span class="eyebrow">${isJoseki?'定式研习':'基础课程'}</span>${(isJoseki?joseki:lessons).map((l,i)=>`<button data-action="open:${l.id}" class="side-lesson ${item.id===l.id?'selected':''}"><span>${String(i+1).padStart(2,'0')}</span>${escape(l.title)}${progress.completed.includes(l.id)?'<b>✓</b>':''}</button>`).join('')}<p class="sidebar-note">不急着下得快。<br>先问：这一手想解决什么？</p></aside><section class="board-column"><div class="board-toolbar"><span class="eyebrow">${isJoseki?'19 路 · 左上角局部':'9 路 · 互动课堂'}</span><span class="turn"><i class="${game.toPlay===1?'black':'white'}"></i>${game.toPlay===1?'黑':'白'}方${isJoseki?' · '+step+'/'+item.moves.length:'落子'}</span></div>${board()}<div class="board-controls">${isJoseki?`${button('previous','← 上一手','secondary',step===0||mode==='train')}${button('next','下一手 →','primary',step===item.moves.length||mode==='train')}${button('mode',mode==='study'?'切换记忆练习':'返回逐手讲解','secondary')}`:`${button('hint',hint?'收起提示':'给我提示','secondary')}${button('reset','重新试一遍','secondary')}`}</div><p class="board-footnote">${isJoseki?'显示 A–K / 19–10 的真实角部；右侧、下侧仍有棋盘，不是边线。':'点击交叉点落子。键盘可用方向键选择、回车落子。'}</p>${feedback?`<div role="status" class="feedback ${tone}">${escape(feedback)}</div>`:''}${isJoseki&&mode==='train'?`<div class="training-note">${next?`请为${next.color===1?'黑':'白'}方落第 ${step+1} 手。允许试错；只检验本变化，不判其他合法手为坏棋。`:'变化完成！接着回答理解检查。'}${button('hint',hint?'收起提示':'提示下一手','text-button')}</div>`:''}</section><article class="lesson-detail"><span class="eyebrow">${escape(item.kicker)}</span><h1 id="lesson-title">${escape(item.title)}</h1><p class="intro">${escape(item.description)}</p>${isJoseki?`<div class="mode-tabs"><span class="${mode==='study'?'on':''}">逐手讲解</span><span class="${mode==='train'?'on':''}">记忆练习</span></div><section class="move-note"><span class="eyebrow">${step?'第 '+step+' 手 · '+(item.moves[step-1].color===1?'黑':'白'):'开始之前'}</span><h3>${step?escape(coordinate(item.size,item.moves[step-1].x,item.moves[step-1].y)):'先看双方的目标'}</h3><p>${escape(step?item.moves[step-1].note:item.principle)}</p></section><h3>什么时候考虑它？</h3><p>${escape(item.when)}</p><div class="caution"><b>别机械套用</b><p>${escape(item.warning)}</p></div>${step===item.moves.length?`<h3>这个交换得到什么</h3><p>${escape(item.summary)}</p>${quiz()}`:''}`:`${item.paragraphs.map(p=>`<p>${escape(p)}</p>`).join('')}<section class="task"><span class="eyebrow">现在轮到你</span><h3>${escape(item.task)}</h3>${hint?`<p>${escape(item.hint)}</p>`:''}</section>${item.quiz?quiz():''}${solved?`<div class="explanation"><b>✓ 做到了</b><p>${escape(item.explanation)}</p></div>`:''}`}
<div class="lesson-footer">${button('complete',progress.completed.includes(item.id)?'✓ 已掌握 · 继续下一课':'完成本课 · 继续','primary',!canComplete(item,{step,quizCorrect,solved}))}${button('review',progress.review.includes(item.id)?'✓ 已加入复习':'加入复习','text-button')}<small>${isJoseki?'看完全部落子，并答对理解检查后才可完成。':'完成互动挑战后，才会记录学习进度。'}</small></div>${item.source?`<a class="source-link" href="${escape(item.source)}" target="_blank" rel="noopener">查看棋形参考 ↗</a>`:''}</article></main>`}
function practice(){return `<main class="practice workspace"><section class="board-column"><div class="board-toolbar"><span class="eyebrow">9 路 · 本地双人 / 自由练习</span><span class="turn"><i class="${game.toPlay===1?'black':'white'}"></i>${game.toPlay===1?'黑':'白'}方落子</span></div>${board()}<div class="board-controls">${button('undo','悔棋','secondary',history.length===0)}${button('pass','停一手','secondary')}${button('restart','清空棋盘','secondary')}${button('score','盘面估算','primary')}</div>${feedback?`<div class="feedback ${tone}" role="status">${escape(feedback)}</div>`:''}</section><article class="lesson-detail"><span class="eyebrow">03 / 在棋盘上试</span><h1>给想法一个落点。</h1><p class="intro">和家人轮流下，或者自己摆棋。这里没有伪装成老师的“随机 AI”。</p><h3>用刚学会的规则检查自己</h3><p>落子前数一数气；遇到打吃，先看能否连回自己的棋。吃子后观察棋盘改变。</p><div class="practice-stat"><span>黑提子 <b>${game.captures[1]}</b></span><span>白提子 <b>${game.captures[2]}</b></span></div><div class="caution"><b>练习规则的边界</b><p>支持提子、禁自杀与简单劫禁。连续两次停一手后可继续复盘；不包含完整超级劫、自动死活判定或比赛裁判。</p></div>${score?`<section class="score"><h3>盘面面积估算</h3><p>黑 ${score.black} · 白 ${score.white}（含贴目 7.5）</p><p>未归属空点 ${score.neutral}</p><small>只计算盘上棋子及仅接触一方的空区；未移除死子，也未判断双活。不是最终胜负，请先共同确认死活。</small></section>`:''}</article></main>`}
function growth(){const completed=progress.completed.length;return `<main class="catalog"><div class="section-heading"><span class="eyebrow">属于你自己的进步</span><h1>看得更懂，比下得更多重要。</h1><p>进度仅保存在当前浏览器。换设备、清除浏览器数据时不会自动同步。</p></div><div class="progress-summary"><div><strong>${completed}<span> / ${ids.length}</span></strong><p>已完成课程与变化</p></div><div class="progress-track"><span style="width:${completed/ids.length*100}%"></span></div></div><h2>待复习</h2>${progress.review.length?list([...lessons,...joseki].filter(l=>progress.review.includes(l.id))):'<div class="empty">还没有待复习内容。遇到卡住的概念或变化，可以加入这里。</div>'}<h2>已掌握</h2>${completed?list([...lessons,...joseki].filter(l=>progress.completed.includes(l.id))):'<p>完成第一课的小挑战，就会留下你的第一步。</p>'}${button('export','导出学习进度','secondary')}</main>`}
function help(){return `<main class="catalog help"><div class="section-heading"><span class="eyebrow">使用与学习建议</span><h1>每天一小步。</h1></div><h2>怎么学</h2><p>先做基础课程，再看定式。每次看懂双方目标，然后切换记忆练习。错了不扣分，只把需要再看的内容放进复习。</p><h2>安装到手机</h2><p>本机版可以在电脑上直接使用。部署到 HTTPS 网站后，用 iPhone Safari 打开，点“分享 → 添加到主屏幕”；Android 可在浏览器菜单里选择安装。第一次联网打开后支持离线学习。局域网普通 HTTP 地址不等于可安装的 iPhone App。</p><h2>你的数据</h2><p>不注册、不上传学习记录、不收集姓名。所有内容在本机运行。成长页可以导出进度 JSON；手机和电脑的进度不会自动同步。</p><h2>内容边界</h2><p>基础规则参考英国围棋协会，采用禁自杀和简单劫禁；面积估算与正式比赛计分不同。定式讲解是入门材料，不是 AI 最优手结论。部分条目标注为开局片段；全局配置、征子和先后手都会影响选择。</p><h2>规则与棋形参考</h2>${sources.map(s=>`<p><a href="${escape(s.url)}" target="_blank" rel="noopener">${escape(s.title)} ↗</a></p>`).join('')}${button('nav:home','返回棋院','primary')}</main>`}
function render(){
 let body;
 if(view==='home')body=home();
 else if(view==='learn'||view==='joseki')body=item?learning():(view==='joseki'&&collection==='archive'?archiveCatalogPage():catalog(view));
 else if(view==='practice')body=practice();
 else if(view==='progress')body=growth();
 else body=help();
 app.innerHTML=top()+body+`<footer class="site-footer"><span>一目棋院 · 把每一手下明白</span><span>${storageWarning?'浏览器无法保存进度，请允许本地存储。':'本地学习 · 无账号 · 无广告'}</span></footer>`;
 if(view==='home'){
  const summary=document.createElement('p');summary.className='course-count';
  summary.textContent=`${lessons.length} 节课程 · ${joseki.length} 个精选研习 · ${archiveRecords.length} 条资料定式分支`;
  app.querySelector('.daily-note').append(summary);
 }
 if(view==='joseki'&&!item){
  const tabs=document.createElement('div');tabs.className='collection-tabs';
  tabs.innerHTML=`<button data-action="collection:guided" class="${collection==='guided'?'selected':''}">中文精选 · ${joseki.length}</button><button data-action="collection:archive" class="${collection==='archive'?'selected':''}">定式资料库 · ${archiveRecords.length}</button>`;
  app.querySelector('.catalog-meta').before(tabs);
 }
 if(view==='progress'){
  const overview=document.createElement('section');overview.className='chapter-progress';
  overview.innerHTML='<h2>分阶段进度</h2>'+chapterSummary([...lessons,...joseki],progress.completed).map(c=>`<div><span>${escape(c.name)}</span><progress max="${c.total}" value="${c.completed}" aria-label="${escape(c.name)}进度"></progress><small>${c.completed}/${c.total}</small></div>`).join('');
  app.querySelector('.progress-summary').after(overview);
  const archiveProgress=document.createElement('section');archiveProgress.className='archive-detail-notice';
  archiveProgress.innerHTML=`<h3>资料定式练习</h3><p>${progress.completed.filter(id=>archiveById.has(id)).length} 条已练习，${progress.review.filter(id=>archiveById.has(id)).length} 条待复习。练习记录只代表完成本分支记忆落子，不代表棋力评级。</p><button data-action="collection:archive" class="secondary">打开定式资料库</button>`;
  overview.after(archiveProgress);
 }
 if(item){
  app.querySelector('.course-sidebar').innerHTML=courseSidebar();
  const context=document.createElement('section');
  context.className='mobile-context';
  const instruction=item.moves?(mode==='train'?(item.moves[step]?`请为${item.moves[step].color===1?'黑':'白'}方落第 ${step+1} 手。`:'变化已完成，请回答下方理解检查。'):(step?item.moves[step-1].note:item.principle)):item.task;
  context.innerHTML=`<h2>${escape(item.title)}</h2><p id="mobile-task">${escape(instruction)}</p>`;
  app.querySelector('.board-column').prepend(context);
  if(item.archive){
   if(mode==='train'&&step===item.moves.length){
    context.querySelector('#mobile-task').textContent='本分支记忆练习完成，可以记录已练习。';
    app.querySelector('.training-note').textContent='变化完成，可以记录本分支练习；这不表示全部局部问题都已解决。';
   }
   app.querySelector('#board').setAttribute('aria-label','19路真实角部棋盘，包含本分支所有落点；方向键选择、回车落子');
   app.querySelector('.board-toolbar .eyebrow').textContent='19 路 · 原始角部坐标';
   app.querySelector('.board-footnote').textContent='保留原始坐标；带箭头、网格延伸到切边的一侧不是物理边线。';
   const footer=app.querySelector('.lesson-footer');
   footer.querySelector('small').textContent='逐手浏览不记掌握；切换记忆练习，走完本分支后才能记录已练习。';
   footer.querySelector('[data-action="complete"]').textContent=progress.completed.includes(item.id)?'✓ 已练习 · 返回资料库':'记录本分支练习 · 返回资料库';
   const notice=document.createElement('p');notice.className='archive-detail-notice';
   notice.textContent='来源没有专业中文评注。每手提示由实际棋规计算，只描述提子、连接与气，不评判最佳着。';
   app.querySelector('.lesson-detail').append(notice);
  }
 }
}
function onPoint(x,y){if(view==='home')return;if(view==='practice'){const result=play(game,x,y);if(result.ok){history.push(game);game=result.game;lastMove={x,y};feedback='';score=null}else{feedback=result.reason;tone='error'}render();return}
 if(!item||(!item.moves&&!item.answer))return;
 if(item.moves){if(mode!=='train'){feedback='当前是逐手讲解，请点“下一手”；想自己落子可切换记忆练习。';tone='';render();return;}const expected=item.moves[step];if(!expected)return;if(x!==expected.x||y!==expected.y){feedback='这不是本变化的下一手。先看双方的目标，再试一次；其他落点不一定是坏棋。';tone='error';addReview();render();return;}advance();return;}
 if(solved)return;const result=play(game,x,y);if(!result.ok){feedback=result.reason;tone='error'}else if(item.answer?.[0]===x&&item.answer?.[1]===y){game=result.game;lastMove={x,y};solved=true;feedback='✓ 落点正确。看看右侧讲解，理解它为什么有效。';tone='success';hint=false}else{feedback='落子合法，但还没有完成这道挑战。'+item.hint;tone='error';addReview()}render();}
function advance(){const next=item.moves[step];if(!next)return;const result=play(game,next.x,next.y);if(!result.ok){feedback='棋形数据异常：'+result.reason;tone='error';render();return;}game=result.game;lastMove=next;step++;hint=false;feedback=mode==='train'?'✓ 正确。'+next.note:'';tone='success';render()}
function addReview(){if(!progress.review.includes(item.id))progress.review.push(item.id);save()}
app.addEventListener('click',event=>{const point=event.target.closest('[data-x]');if(point){onPoint(Number(point.dataset.x),Number(point.dataset.y));return;}const el=event.target.closest('[data-action]');if(!el||el.disabled)return;const action=el.dataset.action;
 if(action.startsWith('nav:')){view=action.slice(4);item=null;catalogQuery='';catalogSection='all';catalogStatus='all';collection='guided';if(view==='practice')reset();render();window.scrollTo(0,0);return}
 if(action.startsWith('collection:')){collection=action.slice('collection:'.length);view='joseki';item=null;archiveState.page=1;archiveState.query='';render();window.scrollTo(0,0);return}
 if(action.startsWith('archive-page:')){archiveState.page=Number(action.slice('archive-page:'.length));render();app.querySelector('#archive-results').scrollIntoView({block:'start'});return}
 const archiveFields={'archive-family:':'family','archive-length:':'complexity','archive-status:':'status'};
 const archivePrefix=Object.keys(archiveFields).find(prefix=>action.startsWith(prefix));
 if(archivePrefix){archiveState[archiveFields[archivePrefix]]=action.slice(archivePrefix.length);archiveState.page=1;render();return}
 if(action==='complete'&&item?.archive){
  if(!canComplete(item,{step,quizCorrect,solved}))return;
  if(!progress.completed.includes(item.id))progress.completed.push(item.id);
  progress.review=progress.review.filter(id=>id!==item.id);save();item=null;view='joseki';collection='archive';archiveState.query='';render();return;
 }
 if(action.startsWith('section:')){catalogSection=action.slice(8);render();return}
 if(action.startsWith('status:')){catalogStatus=action.slice(7);render();return}
 if(action.startsWith('open:')){openLesson(action.slice(5));return}
 if(action.startsWith('choice:')){choice=Number(action.slice(7));quizCorrect=choice===item.quiz.correct;if(!quizCorrect)addReview();render();return}
 const actions={help:()=>{view='help';item=null},catalog:()=>{item=null},hint:()=>{hint=!hint},reset,mode:()=>{mode=mode==='study'?'train':'study';reset()},next:advance,previous:()=>{const target=step-1;reset();for(let i=0;i<target;i++){const m=item.moves[i];const r=play(game,m.x,m.y);if(r.ok){game=r.game;lastMove=m;step++}}},review:addReview,complete:()=>{if(!canComplete(item,{step,quizCorrect,solved}))return;if(!progress.completed.includes(item.id))progress.completed.push(item.id);progress.review=progress.review.filter(id=>id!==item.id);save();const array=item.moves?joseki:lessons;const next=array[array.indexOf(item)+1];if(next){openLesson(next.id)}else{view='progress';item=null}},undo:()=>{if(history.length){game=history.pop();lastMove=null;score=null;feedback=''}},pass:()=>{history.push(game);game=pass(game);score=null;lastMove=null;feedback=game.passes>=2?'双方连续停一手。请共同确认死活；可以继续落子复盘。':'停一手，轮到对方。';tone=''},restart:()=>{if(confirm('清空当前练习棋盘？学习进度不会受影响。'))reset()},score:()=>{score=areaScore(game)},export:()=>{const blob=new Blob([JSON.stringify(progress,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download='yimu-progress.json';link.click();URL.revokeObjectURL(url)}};
 actions[action]?.();if(action!=='next')render();
});
app.addEventListener('input',event=>{
 if(event.target.id==='archive-search'){
  archiveState.query=event.target.value;archiveState.page=1;
  app.querySelector('#archive-results').innerHTML=archiveResultsUI(archiveRecords,{...archiveState,progress});return;
 }
 if(event.target.id!=='catalog-search')return;
 catalogQuery=event.target.value;
 app.querySelector('#catalog-results').innerHTML=catalogResults(view==='joseki'?joseki:lessons);
});
app.addEventListener('keydown',event=>{
 const p=event.target.closest('[data-x]');if(!p)return;
 let x=Number(p.dataset.x),y=Number(p.dataset.y);
 if(event.key==='Enter'||event.key===' '){event.preventDefault();onPoint(x,y);return;}
 const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];if(!delta)return;
 event.preventDefault();const {startX,startY,n}=boardViewport(item,game.size);
 x=Math.max(startX,Math.min(startX+n-1,x+delta[0]));y=Math.max(startY,Math.min(startY+n-1,y+delta[1]));
 const target=app.querySelector(`[data-x="${x}"][data-y="${y}"]`);
 p.setAttribute('tabindex','-1');target.setAttribute('tabindex','0');target.focus();
});
render();
if('serviceWorker' in navigator)fetch('./sw.js',{method:'HEAD'}).then(r=>{if(r.ok)return navigator.serviceWorker.register('./sw.js')}).catch(()=>{});
