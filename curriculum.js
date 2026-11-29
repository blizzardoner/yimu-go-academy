export function chapterSummary(items, completed=[]) {
 const groups=new Map();
 const done=new Set(completed);
 for(const item of items){
  const name=item.section||(item.moves?'星位基础':'规则入门');
  if(!groups.has(name))groups.set(name,{name,items:[],total:0,completed:0});
  const chapter=groups.get(name);
  chapter.items.push(item);chapter.total++;
  if(done.has(item.id))chapter.completed++;
 }
 return [...groups.values()];
}

export function filterLessons(items, {query='',section='all',status='all',progress={}}={}) {
 const text=query.trim().toLocaleLowerCase();
 const done=new Set(progress.completed||[]),review=new Set(progress.review||[]);
 const statusChecks={all:()=>true,completed:l=>done.has(l.id),todo:l=>!done.has(l.id),review:l=>review.has(l.id)};
 return items.filter(l=>{
  const chapter=l.section||(l.moves?'星位基础':'规则入门');
  const searchable=[l.title,l.description,l.kicker,l.task,...(l.paragraphs||[]),l.principle,l.when,l.summary].join(' ').toLocaleLowerCase();
  return (section==='all'||chapter===section)&&(statusChecks[status]||statusChecks.all)(l)&&(!text||searchable.includes(text));
 });
}
