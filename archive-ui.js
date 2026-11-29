import {archivePage,boardViewport} from './archive-learning.js';
import {createGame,play,coordinate} from './core.js';
const archiveEscape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function archiveThumb(record) {
 const v=boardViewport({archiveRecord:record},19),gap=84/(v.n-1),p=i=>8+i*gap;
 const left=v.startX===0?8:0,right=v.startX+v.n===19?92:100,top=v.startY===0?8:0,bottom=v.startY+v.n===19?92:100;
 let lines='';for(let i=0;i<v.n;i++)lines+=`<path d="M ${left} ${p(i)} H ${right} M ${p(i)} ${top} V ${bottom}"/>`;
 let game=createGame(19);
 const initial=record.sequence.slice(0,7);
 for(const [x,y] of initial){const result=play(game,x,y);if(result.ok)game=result.game;}
 let stones='';for(let i=0;i<361;i++){const c=game.board[i];if(c){const x=i%19-v.startX,y=Math.floor(i/19)-v.startY;stones+=`<circle cx="${p(x)}" cy="${p(y)}" r="${gap*.44}" fill="${c===1?'#26372c':'#fffdf2'}" stroke="${c===1?'#1a281d':'#bca780'}" stroke-width=".5"/>`;}}
 return `<svg viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" rx="4" fill="#e8c891"/><g stroke="#997d53" stroke-width=".55">${lines}</g>${stones}</svg>`;
}
export function archiveResultsUI(records,state={}) {
 const result=archivePage(records,state),completed=new Set(state.progress?.completed||[]);
 const pager=`<div class="archive-pager"><button data-action="archive-page:${result.page-1}" class="secondary" ${result.page<=1?'disabled':''}>← 上一页</button><span>${result.pages?result.page:0} / ${result.pages} 页 · ${result.total} 条</span><button data-action="archive-page:${result.page+1}" class="secondary" ${result.page>=result.pages?'disabled':''}>下一页 →</button></div>`;
 const cards=result.items.map(r=>`<button class="archive-card" data-action="open:${archiveEscape(r.id)}" title="${archiveEscape(r.title)}">${archiveThumb(r)}<span class="archive-card-text"><small>${archiveEscape(r.family)} · ${archiveEscape(r.complexity)} · ${r.sequence.length} 手</small><strong>${archiveEscape(r.family)} · 分支 #${r.finalNodeId}</strong><span class="archive-path">${r.sequence.slice(0,4).map(([x,y])=>coordinate(19,x,y)).join(' → ')} …</span><em>${completed.has(r.id)?'✓ 已练习':'浏览 / 记忆练习 ↗'}</em></span></button>`).join('');
 return `<p class="result-count" role="status">匹配 ${result.total} 条分支 · 每页 ${result.pageSize} 条，不把棋谱节点数当作定式数量</p>`+(result.items.length?`<div class="archive-grid">${cards}</div>`:'<div class="empty">没有匹配分支。试试其他棋形、节点编号或学习状态。</div>')+pager;
}
export function archiveCatalogUI(records,meta,state={}) {
 const families=[...new Set(records.map(r=>r.family))];
 const chip=(kind,key,label,on)=>`<button class="filter-chip ${on?'selected':''}" aria-pressed="${!!on}" data-action="archive-${kind}:${archiveEscape(key)}">${archiveEscape(label)}</button>`;
 return `<div class="catalog-meta archive-meta"><strong>${records.length}<small>条去重资料分支</small></strong><span>真实来源 · 逐手校验 · ${families.length} 类棋形</span></div><p class="archive-intro">这是定式资料库，不是要求孩子背完的课程表。先学精选讲解，再按起始棋形查分支。来源为公开资料的历史快照；分支端点不等于完整定式结束。</p><section class="catalog-tools" aria-label="检索定式资料"><label for="archive-search">搜索棋形、分支名或来源节点编号</label><input id="archive-search" type="search" value="${archiveEscape(state.query||'')}" placeholder="例如：星位、小目、节点编号" autocomplete="off"><div class="filter-row">${chip('family','all','全部棋形',(state.family||'all')==='all')}${families.map(f=>chip('family',f,f+' · '+records.filter(r=>r.family===f).length,state.family===f)).join('')}</div><div class="filter-row">${[['all','全部长度'],['短变化','短变化'],['中等变化','中等变化'],['长变化','长变化']].map(([key,label])=>chip('length',key,label,(state.complexity||'all')===key)).join('')}</div><div class="filter-row status-row">${[['all','全部'],['todo','未练习'],['completed','已练习'],['review','待复习']].map(([key,label])=>chip('status',key,label,(state.status||'all')===key)).join('')}</div></section><div id="archive-results">${archiveResultsUI(records,state)}</div><details class="archive-provenance"><summary>来源、许可与资料边界</summary><p>来自 Josekle 项目保存的 OGS 定式资料快照。原采集器只沿 GOOD / IDEAL 分支，导入时另剔除不合法、虚着、重复与异常路径。快照并非今日数据库，也不保证所有末端均是已完成定式。</p><p>编号可跳转原站核对。本站保留走法与来源节点，不复制原站长篇评论；中文提示仅描述实际提子、连接和气。</p><p>源文件 SHA-256：<code>${archiveEscape(meta.sourceSha256||meta.sha256||'见项目来源记录')}</code></p><p><a href="https://github.com/okonomichiyaki/josekle" target="_blank" rel="noopener">来源项目与 MIT 许可 ↗</a></p><pre>${archiveEscape(meta.licenseText||'MIT License · Copyright (c) 2022 Michiaki Yamada and contributors. 完整许可保留于项目 references/Josekle-LICENSE.txt。')}</pre></details>`;
}
